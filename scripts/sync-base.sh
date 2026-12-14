#!/usr/bin/env bash
# Regenerate templates/base/* from the official CLIs (create-vite, create-next-app).
# Usage: bash scripts/sync-base.sh [react|next|all]   (default: all)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
NAME="jack-tmp-app"
TARGET="${1:-all}"
trap 'rm -rf "$TMP"' EXIT

# Bersihin hasil generate jadi template: buang artefak, rename .gitignore, ganti nama project jadi token
clean() {
  local dir="$1"
  rm -rf "$dir/node_modules" "$dir/package-lock.json" "$dir/.git" "$dir/.next" "$dir/dist" "$dir/next-env.d.ts"
  [ -f "$dir/.gitignore" ] && mv "$dir/.gitignore" "$dir/_gitignore"
  { grep -rlI "$NAME" "$dir" || true; } | while read -r f; do
    sed -i.bak "s/$NAME/__NAME__/g" "$f"
  done
  find "$dir" -name '*.bak' -delete
}

install_base() {
  local id="$1" src="$2" dest="$ROOT/templates/base/$1"
  clean "$src"
  rm -rf "$dest"
  mkdir -p "$dest"
  cp -R "$src/." "$dest/"
  echo "✔ templates/base/$id updated"
}

if [ "$TARGET" = "all" ] || [ "$TARGET" = "react" ]; then
  echo "→ React (Vite)"
  mkdir -p "$TMP/react"
  (cd "$TMP/react" && npm create vite@latest "$NAME" -- --template react-ts)
  install_base react "$TMP/react/$NAME"
fi

if [ "$TARGET" = "all" ] || [ "$TARGET" = "next" ]; then
  echo "→ Next.js"
  mkdir -p "$TMP/next"
  (cd "$TMP/next" && npx create-next-app@latest "$NAME" \
    --ts --app --src-dir --eslint --no-tailwind \
    --import-alias "@/*" --use-npm --skip-install --yes)
  install_base next "$TMP/next/$NAME"
fi

echo "Done. Review with: git status && git diff --stat"
