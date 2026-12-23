# Deprecated — do not edit for production

`home.ar.json` and `home.en.json` are **legacy extracts** from `studio-extract-bodies.mts`.

**Source of truth:** `seham-studio/index.html` and `seham-studio/en/index.html` only.

Next.js home routes read HTML via `load-studio-home-page.ts`. CI must not import these JSON files for rendering.