# Studio → Next.js workflow

1. Edit pages and assets only under **`seham-studio/`**.
2. From `backend/`, run **`npm run dev`** or **`npm run build`** — both run **`studio:sync-public`** (copies `css`, `js`, `img`, `vendor` → `backend/public` and HTML → `studio-html-mirror`).
3. In development, Next reads marketing HTML from the sibling **`seham-studio/`** folder directly (`STUDIO_HTML_SOURCE` / `NODE_ENV=development`).
4. Before merge: **`npm run studio:sync-verify`** and **`npm run studio:alignment-verify`** (with production `next start` when checking parity).

Do not hand-edit `backend/public` or `studio-html-mirror` — changes will be overwritten.