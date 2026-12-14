#!/usr/bin/env node
import * as p from "@clack/prompts";
import {
  bases,
  availableAddons,
  loadAddons,
  withRequired,
  type Base,
} from "./registry.js";
import { generate } from "./generator.js";

async function main() {
  p.intro("create-jack");

  const name = await p.text({
    message: "Project name?",
    defaultValue: "my-app",
    placeholder: "my-app",
  });
  if (p.isCancel(name)) return p.cancel("Canceled");

  const base = await p.select({
    message: "Select base",
    options: bases.map((b) => ({ value: b.id, label: b.label })),
  });
  if (p.isCancel(base)) return p.cancel("Canceled");

  const picked: string[] = [];
  for (const category of ["auth", "database", "styling"] as const) {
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

  const finalPicked = withRequired(picked, await loadAddons());
  const added = finalPicked.filter((id) => !picked.includes(id));
  if (added.length) p.log.info(`Also adding required addon: ${added.join(", ")}`);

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
      await generate({
        name: name as string,
        base: base as Base,
        addons: finalPicked,
        install: true,
        git: true,
      });
      s.stop("Done");
      p.outro(`cd ${name} && npm run dev`);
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
