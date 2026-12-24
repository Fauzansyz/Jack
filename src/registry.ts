import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "fs-extra";
import pc from "picocolors";
import { Addon, Base, Category } from "./types/addon.interface.js";

export const templatesDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../templates",
);

export const bases = [
  { id: "react", label: pc.blueBright("React (Vite)") },
  { id: "next", label: pc.gray("Next.js") },
] as const;

let cache: Addon[] | null = null;

export async function loadAddons(): Promise<Addon[]> {
  if (cache) return cache;

  const root = path.join(templatesDir, "addons");
  const dirs = (await fs.readdir(root, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  const list: Addon[] = [];
  for (const id of dirs) {
    const manifestPath = path.join(root, id, "addon.json");
    if (!(await fs.pathExists(manifestPath))) continue;

    const manifest = await fs.readJson(manifestPath);
    const pkgPath = path.join(root, id, "package.json");
    const pkg = (await fs.pathExists(pkgPath))
      ? await fs.readJson(pkgPath)
      : {};

    list.push({
      ...manifest,
      id,
      deps: pkg.dependencies ?? {},
      devDeps: pkg.devDependencies ?? {},
      scripts: pkg.scripts ?? {},
    });
  }

  cache = list.sort((a, b) => a.label.localeCompare(b.label));
  return cache;
}

export async function availableAddons(base: Base, category: Category) {
  const all = await loadAddons();
  return all.filter(
    (a) => a.category === category && (!a.bases || a.bases.includes(base)),
  );
}

export function withRequired(selected: string[], all: Addon[]): string[] {
  const out: string[] = [];
  const visiting = new Set<string>();

  const visit = (id: string) => {
    if (out.includes(id) || visiting.has(id)) return;
    visiting.add(id);
    const addon = all.find((a) => a.id === id);
    for (const req of addon?.requires ?? []) visit(req);
    visiting.delete(id);
    out.push(id);
  };

  selected.forEach(visit);
  return out;
}

export function validate(
  base: Base,
  selected: string[],
  all: Addon[],
): string[] {
  const errors: string[] = [];
  for (const id of selected) {
    const addon = all.find((a) => a.id === id);
    if (!addon) {
      errors.push(`Unknown "${id}" addon`);
      continue;
    }
    if (addon.bases && !addon.bases.includes(base))
      errors.push(`${addon.label} does not support base ${base}`);
    for (const req of addon.requires ?? [])
      if (!selected.includes(req))
        errors.push(`${addon.label} need addon "${req}"`);
    for (const c of addon.conflicts ?? [])
      if (selected.includes(c))
        errors.push(`${addon.label} conflicts with "${c}"`);
  }
  return errors;
}
