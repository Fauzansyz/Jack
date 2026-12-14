// Test lambat (opt-in): generate project sungguhan, npm install, lalu type check.
//   E2E=1 npx vitest run tests/e2e.test.ts
//   E2E=1 E2E_BASE=next npx vitest run tests/e2e.test.ts   (satu base saja)
import os from "node:os";
import path from "node:path";
import { execa } from "execa";
import fs from "fs-extra";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generate } from "../src/generator.js";
import { bases } from "../src/registry.js";
import { representativeCombos } from "./helpers.js";

const RUN = Boolean(process.env.E2E);
const only = process.env.E2E_BASE;

const cases: { base: (typeof bases)[number]["id"]; combo: string[] }[] = [];
if (RUN) {
  for (const { id } of bases) {
    if (only && id !== only) continue;
    for (const combo of await representativeCombos(id)) cases.push({ base: id, combo });
  }
}

describe.skipIf(!RUN)("e2e: install + typecheck", () => {
  let tmp: string;
  const originalCwd = process.cwd();

  beforeAll(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), "jack-e2e-"));
    process.chdir(tmp);
  });

  afterAll(async () => {
    process.chdir(originalCwd);
    await fs.remove(tmp);
  });

  it.each(
    cases.map((c, i) => [`${c.base}: ${c.combo.join(" + ") || "plain"}`, c, i] as const),
  )(
    "%s",
    async (_label, { base, combo }, i) => {
      const { target } = await generate({
        name: `app-${i}`,
        base,
        addons: combo,
        install: false,
        git: false,
      });

      await execa("npm", ["install", "--no-audit", "--no-fund"], { cwd: target });

      // Vite (create-vite) memakai project references, jadi harus tsc -b
      const args = base === "react" ? ["-b"] : ["--noEmit"];
      const { exitCode } = await execa("npx", ["tsc", ...args], { cwd: target });
      expect(exitCode).toBe(0);
    },
    600_000,
  );
});
