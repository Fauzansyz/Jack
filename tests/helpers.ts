import path from "node:path";
import fs from "fs-extra";
import {
  availableAddons,
  loadAddons,
  validate,
  withRequired,
  type Base,
  type Category,
} from "../src/registry.js";

const CATEGORIES: Category[] = ["auth", "database", "styling"];
const key = (ids: string[]) => [...ids].sort().join("+");

// Semua kombinasi addon yang valid untuk sebuah base (requires sudah ditambahkan, tanpa duplikat)
export async function validCombos(base: Base): Promise<string[][]> {
  const all = await loadAddons();

  let combos: string[][] = [[]];
  for (const category of CATEGORIES) {
    const options = (await availableAddons(base, category)).map((a) => a.id);
    combos = combos.flatMap((c) => [c, ...options.map((id) => [...c, id])]);
  }

  const seen = new Set<string>();
  return combos
    .map((c) => withRequired(c, all))
    .filter((c) => validate(base, c, all).length === 0)
    .filter((c) => {
      const k = key(c);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

// Sampel kecil untuk test lambat: plain, tiap addon sendirian, dan kombinasi terbesar
export async function representativeCombos(base: Base): Promise<string[][]> {
  const all = await loadAddons();
  const valid = await validCombos(base);
  const picks = new Map<string, string[]>();
  const add = (c: string[]) => picks.set(key(c), c);

  add([]);
  for (const id of new Set(valid.flat())) {
    const single = withRequired([id], all);
    if (valid.some((c) => key(c) === key(single))) add(single);
  }
  add([...valid].sort((a, b) => b.length - a.length)[0]);

  return [...picks.values()];
}

const TEXT_FILE = /\.(json|ts|tsx|html|md|mjs|css)$/;

export async function readTextFiles(
  dir: string,
): Promise<{ file: string; text: string }[]> {
  const out: { file: string; text: string }[] = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== "node_modules") out.push(...(await readTextFiles(full)));
    } else if (TEXT_FILE.test(e.name)) {
      out.push({ file: full, text: await fs.readFile(full, "utf8") });
    }
  }
  return out;
}
