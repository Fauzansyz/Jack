import os from "node:os";
import path from "node:path";
import fs from "fs-extra";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { generate } from "../src/generator.js";
import { bases, loadAddons } from "../src/registry.js";
import { readTextFiles, validCombos } from "./helpers.js";

let tmp: string;
const originalCwd = process.cwd();
const fast = { install: false, git: false } as const;

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "jack-"));
  process.chdir(tmp);
});

afterEach(async () => {
  process.chdir(originalCwd);
  await fs.remove(tmp);
});

describe("generate: errors", () => {
  it("fails when the folder already exists", async () => {
    await fs.ensureDir(path.join(tmp, "app"));
    await expect(
      generate({ name: "app", base: "next", addons: [], ...fast }),
    ).rejects.toThrow("already");
  });

  it("rejects a Next-only addon on react", async () => {
    await expect(
      generate({ name: "app", base: "react", addons: ["authjs"], ...fast }),
    ).rejects.toThrow("does not support");
  });

  it("rejects conflicting addons", async () => {
    await expect(
      generate({ name: "app", base: "next", addons: ["better-auth", "authjs"], ...fast }),
    ).rejects.toThrow("conflicts");
  });

  it("adds required addons automatically", async () => {
    const { target, added } = await generate({
      name: "app",
      base: "next",
      addons: ["better-auth"],
      ...fast,
    });
    expect(Object.keys(added)).toContain("drizzle");
    const pkg = await fs.readJson(path.join(target, "package.json"));
    expect(pkg.dependencies["drizzle-orm"]).toBeDefined();
  });
});

describe("generate: package configuration", () => {
  it("preserves base scripts and adds non-conflicting addon scripts", async () => {
    const { target } = await generate({
      name: "app",
      base: "react",
      addons: ["eslint"],
      ...fast,
    });
    const pkg = await fs.readJson(path.join(target, "package.json"));

    expect(pkg.scripts).toMatchObject({
      dev: "vite",
      build: "tsc --noEmit && vite build",
      preview: "vite preview",
      lint: "eslint .",
      "lint:format": "eslint .",
    });
  });

  it("writes the environment variables declared by selected addons", async () => {
    const addons = await loadAddons();
    const selected = ["better-auth"];
    const { target } = await generate({
      name: "app",
      base: "next",
      addons: selected,
      ...fast,
    });
    const expectedLines = ["drizzle", ...selected]
      .flatMap((id) => addons.find((addon) => addon.id === id)?.env ?? []);
    const envExample = await fs.readFile(
      path.join(target, ".env.example"),
      "utf8",
    );

    expect(envExample.trim().split("\n")).toEqual(expectedLines);
  });
});

// Matrix: setiap kombinasi valid per base
for (const { id: base } of bases) {
  const combos = await validCombos(base);

  describe(`generate matrix: ${base}`, () => {
    it.each(combos.map((c) => [c.join(" + ") || "plain", c] as const))(
      "%s",
      async (_label, combo) => {
        const all = await loadAddons();
        const { target, added } = await generate({
          name: "my-app",
          base,
          addons: [...combo],
          ...fast,
        });

        // package.json: nama project + dependency semua addon ter-merge
        const pkg = await fs.readJson(path.join(target, "package.json"));
        expect(pkg.name).toBe("my-app");
        for (const id of combo) {
          const addon = all.find((a) => a.id === id)!;
          for (const dep of Object.keys(addon.deps))
            expect(pkg.dependencies?.[dep], `${id}: ${dep}`).toBeDefined();
          for (const dep of Object.keys(addon.devDeps))
            expect(pkg.devDependencies?.[dep], `${id}: ${dep}`).toBeDefined();
        }

        // .gitignore ter-rename, token nama tidak tersisa
        expect(await fs.pathExists(path.join(target, ".gitignore"))).toBe(true);
        expect(await fs.pathExists(path.join(target, "_gitignore"))).toBe(false);
        const leftovers = (await readTextFiles(target))
          .filter((f) => f.text.includes("__NAME__"))
          .map((f) => path.relative(target, f.file));
        expect(leftovers).toEqual([]);

        // .env.example ada kalau dan hanya kalau ada addon yang butuh env
        const needsEnv = combo.some((id) => all.find((a) => a.id === id)?.env?.length);
        expect(await fs.pathExists(path.join(target, ".env.example"))).toBe(Boolean(needsEnv));

        // ringkasan cocok dengan file yang benar-benar ada
        expect(Object.keys(added).sort()).toEqual([...combo].sort());
        for (const files of Object.values(added))
          for (const f of files)
            expect(await fs.pathExists(path.join(target, f)), f).toBe(true);
      },
    );
  });
}
