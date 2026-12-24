import path from "node:path";
import fs from "fs-extra";
import { execa } from "execa";
import {
  loadAddons,
  templatesDir,
  validate,
  withRequired,
} from "./registry.js";
import type { GenerateResult } from "./types/generate.result.interface.js";
import type { Options } from "./types/options.interface.js";
import type { Base } from "./types/addon.interface.js";

const TEXT_FILE = /\.(json|ts|tsx|html|md|mjs|css)$/;

async function replaceTokens(dir: string, name: string) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") await replaceTokens(full, name);
    } else if (TEXT_FILE.test(entry.name)) {
      const text = await fs.readFile(full, "utf8");
      if (text.includes("__NAME__"))
        await fs.writeFile(full, text.replaceAll("__NAME__", name));
    }
  }
}

async function listFiles(dir: string, rel = ""): Promise<string[]> {
  const out: string[] = [];
  for (const e of await fs.readdir(path.join(dir, rel), {
    withFileTypes: true,
  })) {
    const r = path.join(rel, e.name);
    if (e.isDirectory()) out.push(...(await listFiles(dir, r)));
    else out.push(r.split(path.sep).join("/"));
  }
  return out;
}

export async function generate(opts: Options): Promise<GenerateResult> {
  const target = path.resolve(process.cwd(), opts.name);
  const all = await loadAddons();
  const selected = withRequired(opts.addons, all);

  // 1. Validasi
  if (await fs.pathExists(target))
    throw new Error(`Folder "${opts.name}" already existst`);
  const baseDir = path.join(templatesDir, "base", opts.base);
  if (!(await fs.pathExists(baseDir)))
    throw new Error(`Template for base "${opts.base}" not found`);
  const errors = validate(opts.base, selected, all);
  if (errors.length) throw new Error(errors.join("\n"));

  // 2. Copy base
  await fs.copy(baseDir, target);

  // 3. Apply addon satu per satu
  const pkgPath = path.join(target, "package.json");
  const pkg = await fs.readJson(pkgPath);
  pkg.name = opts.name;
  const skippedScripts: string[] = [];
  const envLines: string[] = [];
  const added: Record<string, string[]> = {};

  for (const id of selected) {
    const addon = all.find((a) => a.id === id)!;
    const files: string[] = [];
    const overlay = selected
      .filter((o) => o != id)
      .map((o) => `${opts.base}+${o}`);
    for (const sub of ["shared", opts.base, ...overlay]) {
      const dir = path.join(templatesDir, "addons", id, sub);
      if (await fs.pathExists(dir)) {
        files.push(...(await listFiles(dir)));
        await fs.copy(dir, target, { overwrite: true });
      }
    }
    added[id] = files;

    Object.assign((pkg.dependencies ??= {}), addon.deps);
    Object.assign((pkg.devDependencies ??= {}), addon.devDeps);
    pkg.scripts = {};
    for (const [name, cmd] of Object.entries(addon.scripts)) {
      if (name in pkg.scripts) skippedScripts.push(`${id}: ${name}`);
      else pkg.scripts[name] = cmd;
    }
    envLines.push(...(addon.env ?? []));
  }

  await fs.writeJson(pkgPath, pkg, { spaces: 2 });
  if (envLines.length)
    await fs.writeFile(
      path.join(target, ".env.example"),
      envLines.join("\n") + "\n",
    );

  // 4. Rename _gitignore (npm membuang .gitignore saat publish)
  const gi = path.join(target, "_gitignore");
  if (await fs.pathExists(gi))
    await fs.move(gi, path.join(target, ".gitignore"));

  // 5. Replace token nama project
  await replaceTokens(target, opts.name);

  // 6. Install + git
  if (opts.install)
    await execa("npm", ["install"], { cwd: target, stdio: "inherit" });
  if (opts.git) await execa("git", ["init"], { cwd: target });

  return { target, added };
}
