<div align="center">

# create-jack ⚡

**Pick your stack. Get a project that looks like you set it up by hand.**

React or Next.js, plus auth, database and styling, all chosen from one interactive CLI.

```bash
npx create-jack my-app
```

</div>

---

## Why Jack?

Most starters either give you one fixed stack or bury you in config. Jack takes a different route:

- **Familiar output.** Bases come straight from the official `create-vite` and `create-next-app`, so the folder structure, scripts and config are what you already know. No wrapper scripts, no magic.
- **Mix and match.** Pick a base, then add only the pieces you want. Everything is an addon, nothing is forced.
- **Smart about compatibility.** Options that don't work with your base are hidden, required addons are added for you, and conflicts are caught before anything is written.
- **Zero lock-in.** The generated project has no dependency on Jack. Delete the CLI and nothing breaks.

## Quick start

```bash
npx create-jack my-app
# or
npm create jack@latest my-app
```

Skip the name to be prompted for it. You'll need Node.js 18.18 or newer.

```
┌  create-jack
◇  Project name: my-app
◆  Select base
│  ○ React (Vite)
│  ● Next.js
◆  Select auth
│  ○ No
│  ● Better Auth
│  ○ Auth.js
◆  Select database
│  ○ No
│  ● Drizzle + Postgres
◆  Select styling
│  ○ No
│  ○ Tailwind CSS
│  ● shadcn/ui
●  Also adding required addon: tailwind
└  Done

◇  Added
│  + Drizzle + Postgres  → drizzle.config.ts, src/db/index.ts, src/db/schema.ts
│  + Better Auth  → src/lib/auth.ts, src/app/api/auth/[...all]/route.ts
│  + Tailwind CSS  → postcss.config.mjs, src/app/globals.css
│  + shadcn/ui  → components.json, src/lib/utils.ts, src/app/globals.css

└  cd my-app && npm run dev
```

After generating, Jack installs dependencies and runs `git init` for you. A summary shows exactly which files each addon added.

## What's included

### Bases

| Base | Based on |
| --- | --- |
| React (Vite) | `npm create vite@latest -- --template react-ts` |
| Next.js | `create-next-app` (App Router, TypeScript, `src/` dir, ESLint) |

### Addons

| Addon | Category | Works with | Notes |
| --- | --- | --- | --- |
| Drizzle + Postgres | database | Next.js | Adds `DATABASE_URL` to `.env.example` |
| Better Auth | auth | Next.js | Needs Drizzle, added automatically |
| Auth.js | auth | Next.js | Can't be combined with Better Auth |
| Tailwind CSS (v4) | styling | React, Next.js | Configured through PostCSS |
| shadcn/ui | styling | Next.js | Needs Tailwind, added automatically |

The React (Vite) base is a client-side app with no server, so database and auth addons are only offered for Next.js. shadcn/ui is Next.js-only for now.

## After you generate

**Drizzle + Postgres**

1. Copy `.env.example` to `.env` and set `DATABASE_URL`.
2. Edit `src/db/schema.ts`.
3. Push your schema with `npx drizzle-kit push`.

**Better Auth**

1. Set `BETTER_AUTH_SECRET` (and `BETTER_AUTH_URL` if you're not on `localhost:3000`).
2. Generate the auth tables for your schema with the Better Auth CLI (see their docs), then migrate.

**Auth.js**

1. Set `AUTH_SECRET`.
2. Add your providers in `src/auth.ts`. It ships with an empty list.

**shadcn/ui**

Jack sets up `components.json`, the `cn()` helper in `src/lib/utils.ts` and the theme variables. Add components as you need them:

```bash
npx shadcn@latest add button
```

## How it works

```
templates/
  base/
    react/            # synced from create-vite
    next/             # synced from create-next-app
  addons/
    drizzle/
      addon.json      # manifest: label, category, bases, requires, conflicts, env
      package.json    # the addon's dependencies
      shared/         # files copied for every base
      next/           # files copied only for the Next.js base
    ...
```

1. Copy the chosen base.
2. For each addon, copy `shared/` then `<base>/`, and merge its dependencies into `package.json`. Required addons are applied first, so an addon can build on (or override) the files of the one it requires.
3. Collect `.env.example` entries, restore `.gitignore`, replace the project name.
4. Install dependencies and `git init`.

Addons are discovered by scanning `templates/addons/*/addon.json`, so the CLI code never needs to know about a specific addon.

## Adding an addon

Create a folder in `templates/addons/`. No code changes needed.

```
templates/addons/my-addon/
  addon.json
  package.json
  shared/...
  next/...
```

`addon.json`:

```json
{
  "label": "My Addon",
  "category": "database",
  "bases": ["next"],
  "requires": ["drizzle"],
  "conflicts": ["other-addon"],
  "env": ["MY_ADDON_KEY="]
}
```

| Field | Meaning |
| --- | --- |
| `label` | Name shown in the prompt |
| `category` | `auth`, `database` or `styling` |
| `bases` | Bases it supports. Omit for all |
| `requires` | Addons that get added automatically, and applied before this one |
| `conflicts` | Addons that can't be selected together |
| `env` | Lines appended to `.env.example` |

Put the addon's dependencies in its own `package.json` (`dependencies` / `devDependencies`). Use `__NAME__` anywhere you want the project name inserted. Use real files at real paths; they're copied as-is.

## Updating the bases

Bases are regenerated from the official CLIs, so they never drift:

```bash
bash scripts/sync-base.sh          # both
bash scripts/sync-base.sh next     # just one
```

Review the diff before committing.

## Development

```bash
npm install
npm run build
npm link              # makes `create-jack` available locally
```

```bash
npx vitest run                                          # fast: generates every valid combination
E2E=1 npx vitest run tests/e2e.test.ts                  # slow: npm install + type check
E2E=1 E2E_BASE=next npx vitest run tests/e2e.test.ts    # one base only
```

The fast suite checks every valid base and addon combination: merged dependencies, restored `.gitignore`, no leftover tokens, correct `.env.example`. The e2e suite installs real projects and type-checks them, which is what catches version drift in addon dependencies.

## License

ISC
