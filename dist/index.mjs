#!usr/bin/env node

// src/index.ts
import * as p from "@clack/prompts";

// src/registry.ts
import pc from "picocolors";
var bases = [
  { id: "react", label: pc.blueBright("React (Vite)") },
  { id: "next", label: pc.gray("Next.js") }
];
var addons = [
  {
    id: "better-auth",
    label: "Better Auth",
    category: "auth",
    requires: ["drizzle"],
    deps: { "better-auth": "^1.0.0" },
    env: ["BETTER_AUTH_SECRET=", "BETTER_AUTH_URL="]
  },
  {
    id: "authjs",
    label: "Auth.js",
    category: "auth",
    bases: ["next"],
    deps: { "next-auth": "^5.0.0" },
    env: ["AUTH_SECRET="]
  },
  {
    id: "drizzle",
    label: "Drizzle + Postgres",
    category: "database",
    deps: { "drizzle-orm": "^0.36.0", postgres: "^3.4.0" },
    devDeps: { "drizzle-kit": "^0.28.0" },
    env: ["DATABASE_URL="]
  },
  {
    id: "tailwind",
    label: pc.blue("Tailwind CSS"),
    category: "styling",
    deps: {},
    devDeps: { tailwindcss: "^4.0.0" }
  }
];
function availableAddons(base, category) {
  return addons.filter(
    (a) => a.category === category && (!a.bases || a.bases.includes(base))
  );
}
function validate(base, selected) {
  const errors = [];
  for (const id of selected) {
    const addon = addons.find((a) => a.id === id);
    if (!addon) {
      errors.push(`Unknown "${id}" addon`);
      continue;
    }
    if (addon.bases && !addon.bases.includes(base))
      errors.push(`${addon.label} does not support base ${base}`);
    for (const req of addon.requires ?? [])
      if (!selected.includes(req))
        errors.push(`${addon.label} need addon "${req}"`);
  }
  return errors;
}

// src/generator.ts
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs-extra";
import { execa } from "execa";
var templatesDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../templates"
);
async function generate(opts) {
  const target = path.resolve(process.cwd(), opts.name);
  if (await fs.pathExists(target))
    throw new Error(`Folder "${opts.name}" already exists`);
  const errors = validate(opts.base, opts.addons);
  if (errors.length) throw new Error(errors.join("\n"));
  await fs.copy(path.join(templatesDir, "base", opts.base), target);
  const pkgPath = path.join(target, "package.json");
  const pkg = await fs.readJson(pkgPath);
  pkg.name = opts.name;
  const envLines = [];
  for (const id of opts.addons) {
    const addon = addons.find((a) => a.id === id);
    for (const sub of ["shared", opts.base]) {
      const dir = path.join(templatesDir, "addons", id, sub);
      if (await fs.pathExists(dir)) await fs.copy(dir, target, { overwrite: true });
    }
    Object.assign(pkg.dependencies ??= {}, addon.deps);
    Object.assign(pkg.devDependencies ??= {}, addon.devDeps ?? {});
    envLines.push(...addon.env ?? []);
  }
  await fs.writeJson(pkgPath, pkg, { spaces: 2 });
  if (envLines.length)
    await fs.writeFile(path.join(target, ".env.example"), envLines.join("\n") + "\n");
  if (opts.install) await execa("npm", ["install"], { cwd: target, stdio: "inherit" });
  if (opts.git) await execa("git", ["init"], { cwd: target });
  return target;
}

// src/index.ts
async function main() {
  p.intro("create-jack");
  const name = await p.text({
    message: "Project name?",
    defaultValue: "my-app",
    placeholder: "my-app"
  });
  if (p.isCancel(name)) return p.cancel("Canceled");
  const base = await p.select({
    message: "Select base",
    options: bases.map((b) => ({ value: b.id, label: b.label }))
  });
  if (p.isCancel(base)) return p.cancel("Canceled");
  const picked = [];
  for (const category of ["auth", "database", "styling"]) {
    const choice = await p.select({
      message: `Select ${category}`,
      options: [
        { value: "none", label: "No" },
        ...availableAddons(base, category).map((a) => ({
          value: a.id,
          label: a.label
        }))
      ]
    });
    if (p.isCancel(choice)) return p.cancel("Canceled");
    if (choice !== "none") picked.push(choice);
  }
  const shouldProccess = await p.confirm({
    message: "Are you sure you want to create a project?",
    active: "Yes",
    inactive: "No"
  });
  if (p.isCancel(shouldProccess)) {
    p.cancel("Canceled");
    process.exit(0);
  } else if (shouldProccess) {
    const s = p.spinner();
    s.start("Generating project...");
    try {
      await generate({
        name,
        base,
        addons: picked,
        install: true,
        git: true
      });
      s.stop("Done");
      p.outro(`cd ${name} && npm run dev`);
    } catch (e) {
      s.stop("Failed");
      p.log.error(e.message);
      process.exit(1);
    }
  } else {
    p.cancel("Canceled");
    process.exit(0);
  }
}
main();
