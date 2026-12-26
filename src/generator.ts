import os from "node:os";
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

// Kosongkan folder tapi pertahankan .git (kalau folder itu sudah repo)
async function emptyDirKeepGit(dir: string) {
  for (const entry of await fs.readdir(dir)) {
    if (entry === ".git") continue;
    await fs.remove(path.join(dir, entry));
  }
}

function tail(text: string, lines = 8) {
  return text.trim().split("\n").slice(-lines).join("\n");
}

export async function generate(opts: Options): Promise<GenerateResult> {
  const step = opts.onStep ?? (() => {});
  const dir = opts.dir ?? opts.name;
  const target = path.resolve(process.cwd(), dir);
  const all = await loadAddons();
  const selected = withRequired(opts.addons, all);

  // 1. Validasi (belum menyentuh disk)
  const existed = await fs.pathExists(target);
  if (existed) {
    if (!(await fs.stat(target)).isDirectory())
      throw new Error(`"${dir}" already exists and is not a folder`);
    const entries = await fs.readdir(target);
    if (entries.length > 0) {
      if (!opts.overwrite)
        throw new Error(`Folder "${dir}" already exists and is not empty`);
      if (target === os.homedir() || target === path.parse(target).root)
        throw new Error(`Refusing to empty "${target}"`);
    }
  }
  const baseDir = path.join(templatesDir, "base", opts.base);
  if (!(await fs.pathExists(baseDir)))
    throw new Error(`Template for base "${opts.base}" not found`);
  const errors = validate(opts.base, selected, all);
  if (errors.length) throw new Error(errors.join("\n"));

  const added: Record<string, string[]> = {};
  const skippedScripts: string[] = [];

  // 2-5. Generate file. Kalau gagal di tengah jalan, rollback supaya tidak ada folder setengah jadi
  try {
    if (existed && opts.overwrite) await emptyDirKeepGit(target);

    step("Copying template...");
    await fs.copy(baseDir, target);

    // 3. Apply addon satu per satu
    step("Applying addons...");
    const pkgPath = path.join(target, "package.json");
    const pkg = await fs.readJson(pkgPath);
    pkg.name = opts.name;
    pkg.scripts ??= {};
    const envLines: string[] = [];

    for (const id of selected) {
      const addon = all.find((a) => a.id === id)!;
      const files: string[] = [];
      const overlay = selected
        .filter((o) => o != id)
        .map((o) => `${opts.base}+${o}`);
      for (const sub of ["shared", opts.base, ...overlay]) {
        const addonDir = path.join(templatesDir, "addons", id, sub);
        if (await fs.pathExists(addonDir)) {
          files.push(...(await listFiles(addonDir)));
          await fs.copy(addonDir, target, { overwrite: true });
        }
      }
      added[id] = files;

      Object.assign((pkg.dependencies ??= {}), addon.deps);
      Object.assign((pkg.devDependencies ??= {}), addon.devDeps);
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
      await fs.move(gi, path.join(target, ".gitignore"), { overwrite: true });

    // 5. Replace token nama project
    await replaceTokens(target, opts.name);
  } catch (e) {
    const cleanup = existed ? emptyDirKeepGit(target) : fs.remove(target);
    await cleanup.catch(() => {});
    throw e;
  }

  // 6. Install + git: project sudah jadi, jadi kegagalan di sini tidak fatal
  let installFailed = false;
  let installError: string | undefined;
  let gitFailed = false;

  if (opts.install) {
    step("Installing dependencies...");
    try {
      await execa("npm", ["install"], { cwd: target, stdio: "pipe" });
    } catch (e) {
      installFailed = true;
      const err = e as { stderr?: string; shortMessage?: string; message?: string };
      installError = tail(err.stderr || err.shortMessage || err.message || "");
    }
  }

  if (opts.git) {
    step("Initializing git...");
    try {
      await execa("git", ["init"], { cwd: target, stdio: "pipe" });
    } catch {
      gitFailed = true;
    }
  }

  return {
    target,
    added,
    skippedScripts,
    installFailed,
    installError,
    gitFailed,
  };
}
