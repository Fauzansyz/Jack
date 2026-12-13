import pc from "picocolors"
export type Base = "react" | "next";

export interface Addon {
  id: string;
  label: string;
  category: "auth" | "database" | "styling";
  bases?: Base[]; // kosong = semua base
  requires?: string[]; // id addon lain
  deps: Record<string, string>;
  devDeps?: Record<string, string>;
  env?: string[]; // masuk ke .env.example
}

export const bases = [
  { id: "react", label: pc.blueBright("React (Vite)") },
  { id: "next", label: pc.gray("Next.js") },
] as const;

export const addons: Addon[] = [
  {
    id: "better-auth",
    label: "Better Auth",
    category: "auth",
    requires: ["drizzle"],
    deps: { "better-auth": "^1.0.0" },
    env: ["BETTER_AUTH_SECRET=", "BETTER_AUTH_URL="],
  },
  {
    id: "authjs",
    label: "Auth.js",
    category: "auth",
    bases: ["next"],
    deps: { "next-auth": "^5.0.0" },
    env: ["AUTH_SECRET="],
  },
  {
    id: "drizzle",
    label: "Drizzle + Postgres",
    category: "database",
    deps: { "drizzle-orm": "^0.36.0", postgres: "^3.4.0" },
    devDeps: { "drizzle-kit": "^0.28.0" },
    env: ["DATABASE_URL="],
  },
  {
    id: "tailwind",
    label: pc.blue("Tailwind CSS"),
    category: "styling",
    deps: {},
    devDeps: { tailwindcss: "^4.0.0" },
  },
];

export function availableAddons(base: Base, category: Addon["category"]) {
  return addons.filter(
    (a) => a.category === category && (!a.bases || a.bases.includes(base)),
  );
}

// Ganti "project check null" di flowchart lo dengan ini
export function validate(base: Base, selected: string[]): string[] {
  const errors: string[] = [];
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
