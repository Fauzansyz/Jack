import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "fs-extra";
import { execa } from "execa";
import { addons, validate, type Base } from "./registry.js";

const templatesDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../templates",
);

export interface Options {
  name: string;
  base: Base;
  addons: string[];
  install: boolean;
  git: boolean;
}

export async function generate(opts: Options) {
  const target = path.resolve(process.cwd(), opts.name);

  // 1. Validasi
  if (await fs.pathExists(target))
    throw new Error(`Folder "${opts.name}" already existst`);
  const errors = validate(opts.base, opts.addons);
  if (errors.length) throw new Error(errors.join("\n"));

  // 2. Copy base
  await fs.copy(path.join(templatesDir, "base", opts.base), target);

  // 3. Apply addon satu per satu
  const pkgPath = path.join(target, "package.json");
  const pkg = await fs.readJson(pkgPath);
  pkg.name = opts.name;
  const envLines: string[] = [];

  for (const id of opts.addons) {
    const addon = addons.find((a) => a.id === id)!;

    // file addon: templates/addons/<id>/<base>/ lalu fallback ke /shared
    for (const sub of ["shared", opts.base]) {
      const dir = path.join(templatesDir, "addons", id, sub);
      if (await fs.pathExists(dir)) await fs.copy(dir, target, { overwrite: true });
    }

    Object.assign((pkg.dependencies ??= {}), addon.deps);
    Object.assign((pkg.devDependencies ??= {}), addon.devDeps ?? {});
    envLines.push(...(addon.env ?? []));
  }

  await fs.writeJson(pkgPath, pkg, { spaces: 2 });
  if (envLines.length)
    await fs.writeFile(path.join(target, ".env.example"), envLines.join("\n") + "\n");

  // 4. Rename _gitignore (npm membuang .gitignore saat publish)
  const gi = path.join(target, "_gitignore");
  if (await fs.pathExists(gi)) await fs.move(gi, path.join(target, ".gitignore"));

  // 5. Replace token nama project
  for (const file of ["package.json", "app/layout.tsx", "app/page.tsx"]) {
    const p = path.join(target, file);
    if (await fs.pathExists(p)) {
      const text = await fs.readFile(p, "utf8");
      await fs.writeFile(p, text.replaceAll("__NAME__", opts.name));
    }
  }

  // 6. Install + git
  if (opts.install) await execa("npm", ["install"], { cwd: target, stdio: "inherit" });
  if (opts.git) await execa("git", ["init"], { cwd: target });

  return target;
}
