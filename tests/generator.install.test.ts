// Install/git yang gagal tidak boleh membatalkan project yang sudah jadi.
// execa di-mock supaya tidak menjalankan npm sungguhan.
import os from "node:os";
import path from "node:path";
import fs from "fs-extra";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("execa", () => ({ execa: vi.fn() }));

import { execa } from "execa";
import { generate } from "../src/generator.js";

const run = vi.mocked(execa);
let tmp: string;
const originalCwd = process.cwd();

function fail(stderr: string) {
  return Object.assign(new Error("Command failed"), { stderr });
}

beforeEach(async () => {
  run.mockReset();
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "jack-install-"));
  process.chdir(tmp);
});

afterEach(async () => {
  process.chdir(originalCwd);
  await fs.remove(tmp);
});

describe("generate: install and git are not fatal", () => {
  it("keeps the project when npm install fails", async () => {
    run.mockImplementation((async (cmd: string) => {
      if (cmd === "npm") throw fail("npm ERR! first\nnpm ERR! boom");
      return {};
    }) as never);

    const result = await generate({
      name: "app",
      base: "next",
      addons: [],
      install: true,
      git: true,
    });

    expect(result.installFailed).toBe(true);
    expect(result.installError).toContain("boom");
    expect(result.gitFailed).toBe(false);
    expect(await fs.pathExists(path.join(result.target, "package.json"))).toBe(true);
  });

  it("flags a failed git init", async () => {
    run.mockImplementation((async (cmd: string) => {
      if (cmd === "git") throw fail("git: command not found");
      return {};
    }) as never);

    const result = await generate({
      name: "app",
      base: "next",
      addons: [],
      install: true,
      git: true,
    });

    expect(result.installFailed).toBe(false);
    expect(result.gitFailed).toBe(true);
  });

  it("reports progress steps", async () => {
    run.mockResolvedValue({} as never);
    const steps: string[] = [];
    await generate({
      name: "app",
      base: "next",
      addons: [],
      install: true,
      git: true,
      onStep: (m) => steps.push(m),
    });
    expect(steps).toEqual([
      "Copying template...",
      "Applying addons...",
      "Installing dependencies...",
      "Initializing git...",
    ]);
  });
});
