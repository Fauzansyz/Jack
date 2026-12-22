#!/usr/bin/env node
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
  if (!v) return undefined; // kosong = pakai defaultValue
  return NAME_RE.test(v) ? undefined : NAME_HINT;
}

async function main() {
  p.intro("create-jack");

  // npx create-jack my-app  ->  nama project dari argumen, skip prompt
  const arg = process.argv[2];
  let name: string | symbol;
  if (arg && !arg.startsWith("-")) {
    if (validateName(arg)) {
      p.log.error(`Invalid project name "${arg}". ${NAME_HINT}`);
      process.exit(1);
    }
    p.log.info(`Project name: ${arg}`);
    name = arg;
  } else {
    name = await p.text({
      message: "Project name?",
      defaultValue: "my-app",
      placeholder: "my-app",
      validate: validateName,
    });
    if (p.isCancel(name)) return p.cancel("Canceled");
  }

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
        name: name as string,
        base: base as Base,
        addons: finalPicked,
        install: true,
        git: true,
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

      p.outro(`cd ${name.toString()} && npm run dev`);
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
