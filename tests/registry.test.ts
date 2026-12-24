import path from "node:path";
import fs from "fs-extra";
import { describe, expect, it } from "vitest";
import {
  bases,
  loadAddons,
  templatesDir,
  validate,
  withRequired,
} from "../src/registry.js";

const CATEGORIES = ["auth", "database", "styling", "routing", "tooling"];
const baseIds: string[] = bases.map((b) => b.id);

describe("templates", () => {
  it.each(baseIds)("base %s has a package.json", async (id) => {
    expect(await fs.pathExists(path.join(templatesDir, "base", id, "package.json"))).toBe(true);
  });
});

describe("loadAddons", () => {
  it("discovers addons from templates/addons", async () => {
    const ids = (await loadAddons()).map((a) => a.id);
    expect(ids).toEqual(
      expect.arrayContaining(["drizzle", "better-auth", "authjs", "tailwind", "shadcn-ui", "react-router"]),
    );
  });

  it("every manifest is consistent", async () => {
    const all = await loadAddons();
    const ids = all.map((a) => a.id);
    for (const a of all) {
      expect(a.label, `${a.id} label`).toBeTruthy();
      expect(CATEGORIES, `${a.id} category`).toContain(a.category);
      for (const r of a.requires ?? []) expect(ids, `${a.id} requires`).toContain(r);
      for (const c of a.conflicts ?? []) expect(ids, `${a.id} conflicts`).toContain(c);
      for (const b of a.bases ?? []) expect(baseIds, `${a.id} bases`).toContain(b);
    }
  });

  it("every supported base has template files", async () => {
    const all = await loadAddons();
    for (const a of all) {
      const dir = path.join(templatesDir, "addons", a.id);
      for (const b of a.bases ?? baseIds) {
        const has =
          (await fs.pathExists(path.join(dir, "shared"))) ||
          (await fs.pathExists(path.join(dir, b)));
        expect(has, `${a.id} ships no files for base ${b}`).toBe(true);
      }
    }
  });

  it("a dependent addon supports no base that its requirements don't", async () => {
    const all = await loadAddons();
    for (const a of all) {
      for (const reqId of a.requires ?? []) {
        const req = all.find((x) => x.id === reqId)!;
        for (const b of a.bases ?? baseIds)
          expect(
            !req.bases || req.bases.includes(b as never),
            `${a.id} supports ${b} but requires ${reqId}, which does not`,
          ).toBe(true);
      }
    }
  });
});

describe("validate", () => {
  it("accepts a valid combination", async () => {
    const all = await loadAddons();
    expect(validate("next", ["authjs"], all)).toEqual([]);
  });

  it("rejects a Next-only addon on react", async () => {
    const all = await loadAddons();
    expect(validate("react", ["authjs"], all)).toHaveLength(1);
  });

  it("rejects a missing required addon", async () => {
    const all = await loadAddons();
    expect(validate("next", ["better-auth"], all)[0]).toContain("drizzle");
  });

  it("rejects conflicting addons", async () => {
    const all = await loadAddons();
    const errors = validate("next", ["better-auth", "authjs", "drizzle"], all);
    expect(errors.some((e) => e.includes("conflicts"))).toBe(true);
  });

  it("rejects an unknown addon", async () => {
    const all = await loadAddons();
    expect(validate("next", ["nope"], all)).toHaveLength(1);
  });
});

describe("withRequired", () => {
  it("puts required addons before the ones that need them, once", async () => {
    const all = await loadAddons();
    expect(withRequired(["better-auth"], all)).toEqual(["drizzle", "better-auth"]);
    expect(withRequired(["better-auth", "drizzle"], all)).toEqual(["drizzle", "better-auth"]);
    expect(withRequired(["react-router"], all)).toEqual(["react-router"])
    expect(withRequired(["shadcn-ui"], all)).toEqual(["tailwind", "shadcn-ui"]);
  });

  it("does not loop on circular requirements", () => {
    const all = [
      { id: "a", requires: ["b"] },
      { id: "b", requires: ["a"] },
    ] as never;
    expect(withRequired(["a"], all).sort()).toEqual(["a", "b"]);
  });
});
