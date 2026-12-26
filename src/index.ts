#!/usr/bin/env node
import path from "node:path";
import fs from "fs-extra";
import * as p from "@clack/prompts";
import {
  bases,
  availableAddons,
  loadAddons,
  withRequired,
} from "./registry.js";
import { generate } from "./generator.js";
import type { Base } from "./types/addon.interface.js";

const NAME_RE = /^[a-z0-9][a-z0-9._-]*$/;
const NAME_HINT = "Use lowercase letters, numbers, '.', '-' or '_' only";

function validateName(v?: string) {
  if (!v || v === ".") return undefined; // kosong = defaultValue, "." = folder saat ini
  return NAME_RE.test(v) ? undefined : NAME_HINT;
}

function toValidName(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[^a-z0-9]+/, "")
    .replace(/-+$/, "");
}

async function isNonEmptyDir(target: string) {
  if (!(await fs.pathExists(target))) return false;
  if (!(await fs.stat(target)).isDirectory()) return true;
  return (await fs.readdir(target)).length > 0;
}

interface Project {
  name: string; // nama package
  dir: string; // folder tujuan ("." = folder saat ini)
  overwrite: boolean;
}

// Tentukan nama + folder tujuan, dan tangani folder yang sudah ada.
async function chooseProject(initial?: string): Promise<Project | null> {
  let input = initial;

  for (;;) {
    if (input === undefined) {
      const answer = await p.text({
        message: "Project name?  (. = current folder)",
        defaultValue: "my-app",
        placeholder: "my-app",
        validate: validateName,
      });
      if (p.isCancel(answer)) return null;
      input = answer;
    }

    const dir = input;
    const name = dir === "." ? toValidName(path.basename(process.cwd())) : dir;
    if (!NAME_RE.test(name)) {
      p.log.error(
        `Can't use "${path.basename(process.cwd())}" as a project name. Pick a name instead.`,
      );
      input = undefined;
      continue;
    }

    const target = path.resolve(process.cwd(), dir);
    if (!(await isNonEmptyDir(target))) return { name, dir, overwrite: false };

    const action = await p.select({
      message: `"${dir === "." ? target : dir}" is not empty`,
      options: [
        { value: "rename", label: "Choose another name" },
        {
          value: "overwrite",
          label: "Empty it and continue (deletes its files, keeps .git)",
        },
        { value: "cancel", label: "Cancel" },
      ],
    });
    if (p.isCancel(action) || action === "cancel") return null;
    if (action === "overwrite") return { name, dir, overwrite: true };
    input = undefined; // minta nama baru
  }
}

async function main() {
  p.intro("create-jack");

  // npx create-jack my-app  ->  nama project dari argumen, skip prompt
  const arg = process.argv[2];
  let initial: string | undefined;
  if (arg && !arg.startsWith("-")) {
    if (validateName(arg)) {
      p.log.error(`Invalid project name "${arg}". ${NAME_HINT}`);
      process.exit(1);
    }
    p.log.info(arg === "." ? "Using the current folder" : `Project name: ${arg}`);
    initial = arg;
  }

  const project = await chooseProject(initial);
  if (!project) return p.cancel("Canceled");

  const base = await p.select({
    message: "Select base",
    options: bases.map((b) => ({ value: b.id, label: b.label })),
  });
  if (p.isCancel(base)) return p.cancel("Canceled");

  const picked: string[] = [];
  for (const category of ["auth", "database", "styling", "routing", "tooling"] as const) {
    const options = await availableAddons(base as Base, category);
    if (options.length === 0) continue; // tidak ada addon untuk base ini

    const choice = await p.select({
      message: `Select ${category}`,
      options: [
        { value: "none", label: "No" },
        ...options.map((a) => ({ value: a.id, label: a.label })),
      ],
    });
    if (p.isCancel(choice)) return p.cancel("Canceled");
    if (choice !== "none") picked.push(choice as string);
  }

  const all = await loadAddons();
  const finalPicked = withRequired(picked, all);
  const extra = finalPicked.filter((id) => !picked.includes(id));
  if (extra.length) p.log.info(`Also adding required addon: ${extra.join(", ")}`);

  const shouldProccess = await p.confirm({
    message: "Are you sure you want to create a project?",
    active: "Yes",
    inactive: "No",
  });

  if (p.isCancel(shouldProccess)) {
    p.cancel("Canceled");
    process.exit(0);
  } else if (shouldProccess) {
    const s = p.spinner();
    s.start("Generating project...");
    try {
      const result = await generate({
        name: project.name,
        dir: project.dir,
        overwrite: project.overwrite,
        base: base as Base,
        addons: finalPicked,
        install: true,
        git: true,
        onStep: (message) => s.message(message),
      });
      s.stop("Done");

      // Ringkasan: apa saja yang ditambahkan addon
      const lines = Object.entries(result.added).map(([id, files]) => {
        const label = all.find((a) => a.id === id)?.label ?? id;
        if (files.length === 0) return `+ ${label}  (dependencies only)`;
        const shown = files.slice(0, 4).join(", ");
        const more = files.length > 4 ? ` (+${files.length - 4} more)` : "";
        return `+ ${label}  → ${shown}${more}`;
      });
      if (lines.length) p.note(lines.join("\n"), "Added");

      if (result.skippedScripts.length)
        p.log.warn(
          `Skipped scripts (name already used by the base): ${result.skippedScripts.join(", ")}`,
        );
      if (result.installFailed)
        p.log.warn(
          `Dependency install failed, your project is still created.\n${result.installError ?? ""}`.trim(),
        );
      if (result.gitFailed) p.log.warn("git init failed (is git installed?)");

      const steps: string[] = [];
      if (project.dir !== ".") steps.push(`cd ${project.dir}`);
      if (result.installFailed) steps.push("npm install");
      steps.push("npm run dev");
      p.outro(steps.join(" && "));
    } catch (e) {
      s.stop("Failed");
      p.log.error((e as Error).message);
      process.exit(1);
    }
  } else {
    p.cancel("Canceled");
    process.exit(0);
  }
}

main();
