# Vercel staging preparation (no deploy)

**Date:** 2026-12-12  
**Target domain:** `https://www.sehamlatino.co` (unified Next.js: studio + `/api` + `/admin` + `/os`)

---

## Files changed and why

| File | Change |
|------|--------|
| `vercel.json` (repo root) | **Removed** `rewrites` → `/seham-studio/$1` (conflicted with Next). Kept apex redirect + cache **headers** as legacy fallback if someone deploys from repo root by mistake. |
| `backend/vercel.json` | **New** — apex `sehamlatino.co` → `www`, cache headers for css/js/img/video (active when **Root Directory = `backend`**). No API/static rewrites (app is self-contained). |
| `backend/package.json` | `build` → **`npm run studio:sync-public && next build`** so Vercel always syncs assets + HTML mirror before compile. |
| `backend/scripts/sync-studio-public.mts` | Copies `css/js/vendor/img/assets`, `robots.txt`, `sitemap.xml` → `public/`; mirrors all `.html` from `seham-studio/` → `backend/studio-html-mirror/` (for serverless bundle inside `backend/`). |
| `backend/src/studio/create-studio-route.ts` | Resolve HTML via `process.cwd()/studio-html-mirror` (serverless); fallback `../seham-studio` for local dev; read files on each `GET` (not module init). |
| `backend/next.config.ts` | `outputFileTracingIncludes: { '/**': ['./studio-html-mirror/**/*'] }` so Lambda traces ship mirrored HTML. |
| `backend/scripts/verify-vercel-studio-bundle.mts` | Post-build gate: mirror + `public/` + NFT trace audit (`npm run verify:vercel-studio`). |
| `backend/.gitignore` | Ignore generated `studio-html-mirror/`. |

**Not changed:** `seham-studio/**`, auth/payment logic, production env values, `vercel.production.example.json` (legacy split-host proxy template — **do not** merge its `/seham-studio` rewrite into the unified app).

---

## Vercel project settings

| Setting | Value |
|---------|--------|
| **Root Directory** | `backend` |
| **Framework** | Next.js (also set in `backend/vercel.json`) |
| **Install Command** | `npm ci` (default) |
| **Build Command** | `npm run build` → sync + `next build` |
| **Output** | Next default (not static export) |
| **Node.js** | 22.x / 24.x / 26.x per `package.json` `engines` |

**Repository:** Vercel must receive the **full monorepo** (including sibling `seham-studio/`) so `studio:sync-public` can read `../../seham-studio` (resolved from `backend/scripts/` → repo root). Standard “Root Directory = backend” still clones the whole git tree.

**Include source files outside of the Root Directory:** **Enable** (Vercel project setting). Required so the build step can read `../seham-studio` while the app root remains `backend/`. **Runtime does not read `seham-studio`** — only `backend/studio-html-mirror/` (created during build) plus static files under `public/`.

---

## Route / conflict check (post-migration)

| Prefix | Handler | Conflict with studio? |
|--------|---------|------------------------|
| `/`, `/*.html`, `/en/*` | Studio route handlers + middleware (unknown `.html` → 404) | None |
| `/api/academy/v1/*` | Next API routes | None (same origin) |
| `/admin` | Payload | None |
| `/os/*` | Academy OS | None |
| `/api/health`, `/api/ready` | Ops | None |

**404:** `/404.html` → **404** + verbatim HTML; unknown `*.html` → middleware rewrite to that route. Non-`.html` unknown URLs → Next default not-found.

**Membership:** `/membership.html`, `/en/membership.html` → **307** to home with `?membership=open`.

---

## Public assets

`studio:sync-public` (runs on every build):

- `public/css`, `js`, `vendor`, `img`, `assets` ← `seham-studio`
- `public/robots.txt`, `public/sitemap.xml` ← `seham-studio`
- `studio-html-mirror/*.html` ← build-time only (served via route handlers)

Fonts: Google Fonts in studio JS (no local font bundle required beyond `vendor/` if present).

---

## Environment variables (Vercel)

**Production** (`APP_ENV=production`, branch **Production** only):

| Variable | Required | Notes for `www.sehamlatino.co` |
|----------|----------|--------------------------------|
| `APP_ENV` | yes | `production` |
| `SERVER_URL` | yes | `https://www.sehamlatino.co` |
| `FRONTEND_URL` | yes | `https://www.sehamlatino.co` (same-origin studio + API) |
| `TRUSTED_ORIGINS` | recommended | `https://www.sehamlatino.co,https://sehamlatino.co` (apex redirects; both in allowlist for OAuth/CORS) |
| `PAYLOAD_SECRET` | yes | ≥32 chars, not placeholder |
| `DATABASE_URI` or `DATABASE_URL` | yes | Neon **pooled** host, `sslmode=require` |
| `DATABASE_URL_UNPOOLED` | recommended | Migrations / backups |
| `GIFT_CODE_PEPPER` | yes (stg/prod) | min 16 chars |
| `MEDIA_STORAGE_MODE` | yes | `s3` + bucket keys |
| `EMAIL_PROVIDER` | yes | `resend` + `RESEND_API_KEY`, `EMAIL_FROM` (per `production-validation`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | for OAuth | Google console redirect: **`https://www.sehamlatino.co/api/academy/v1/auth/google/callback`** |
| `COOKIE_DOMAIN` | optional | `.sehamlatino.co` if sharing cookies apex ↔ www; omit if only `www` serves traffic |
| `BUNNY_*` | if playback | Library/lesson |
| `PAYMENT_*` / `HYP_*` | if Hyp enabled | Checkout |
| `NOTIFICATION_WORKER_SECRET` | if cron worker | Internal worker |
| `ALLOW_PREVIEW_DATABASE` | **no** on Production | Preview only |

**Preview** (each PR):

| Variable | Value |
|----------|--------|
| `APP_ENV` | `staging` (not `production` — blocked on Preview) |
| `SERVER_URL` / `FRONTEND_URL` | `https://<preview-host>.vercel.app` |
| `TRUSTED_ORIGINS` | Same preview URL (+ localhost if needed) |
| `DATABASE_URI` | **Isolated Neon branch** only |
| `ALLOW_PREVIEW_DATABASE` | `true` |
| Google OAuth | Separate redirect URI per preview host **or** disable on Preview |

**Not needed for unified deploy:** `ACADEMY_API_UPSTREAM` (old static-site → remote API proxy).

**Local `.env`:** Compare against `backend/.env.example`; do not commit. This task did **not** read or change production secrets.

---

## OAuth / cookies / origins checklist (`www.sehamlatino.co`)

1. `SERVER_URL` = public browser origin (drives Google **redirect URI**).
2. `TRUSTED_ORIGINS` includes every origin that sends `Origin` on POST (checkout, auth).
3. Google Cloud Console: authorized redirect URI = `{SERVER_URL}/api/academy/v1/auth/google/callback`.
4. Student cookies: `seham-student-token` prefix; OAuth helper cookies `SameSite=Lax`, `Secure` in staging/production.
5. Apex redirect (`sehamlatino.co` → `www`) in `backend/vercel.json` aligns with canonical URLs in HTML.

---

## Vercel-oriented verification (2026-12-12)

Simulates what must work on Vercel: **build from `backend/`**, mirror at runtime, traced serverless files — not dev-only paths under `.next/server/chunks/`.

### 1. Build can read `seham-studio` (Root Directory = `backend`)

| Check | Result |
|-------|--------|
| `sync-studio-public.mts` source path | `path.resolve(backend/scripts, '../..', 'seham-studio')` → repo sibling |
| `npm run build` (sync + `next build`) | **Pass** — mirror reports **29** AR + **20** EN HTML files |
| Depends on files outside root at **build** only | **Yes** — enable Vercel **Include source files outside of the Root Directory** |

### 2. `studio:sync-public` on build

| Artifact | Result |
|----------|--------|
| `public/css`, `js`, `vendor`, `img`, `assets` | **Present** after build |
| `public/robots.txt`, `sitemap.xml` | **Present** |
| `studio-html-mirror/**/*.html` | **Present** (gitignored; created every build) |

### 3. Output File Tracing (HTML mirror in Lambda bundle)

| Check | Result |
|-------|--------|
| Before fix | **0** `.nft.json` files referenced `studio-html-mirror` → **would break** on Vercel |
| After `outputFileTracingIncludes` | **119/119** route NFT manifests include `studio-html-mirror` |
| Command | `npm run verify:vercel-studio` after `npm run build` |

### 4. Route handlers at runtime (`next start`, bytes vs **mirror** not `seham-studio/`)

| URL | HTTP | Body SHA256 = `studio-html-mirror` |
|-----|------|-------------------------------------|
| `/` (AR home) | 200 | **Match** |
| `/en/index.html` | 200 | **Match** |
| `/404.html` | 404 | **Match** (verbatim 404 page; client must accept 404 status) |

Resolution order at runtime: `process.cwd()/studio-html-mirror` first — production does **not** use `import.meta.url` → `.next/studio-html-mirror` (previous bug).

### 5. Answers (staging deploy)

| Question | Answer |
|----------|--------|
| Can Vercel access `seham-studio`? | **At build:** yes, with full git checkout + **Include source files outside of the Root Directory**. **At runtime:** no dependency on sibling folder. |
| Is HTML mirror in the deployment bundle? | **Yes** (verified via NFT audit after fix). |
| Will every route handler find its file after deploy? | **Yes**, for all routes served from `createStudioHtmlGet` / `createStudioFileGet`, assuming build ran `studio:sync-public`. JSON fallback remains for `createStudioHtmlGet` only if a mirror file were missing (should not happen when build passes). |
| Technical blockers for first staging deploy? | **None** for studio HTML/static tracing after this fix. Remaining: Vercel project settings (root + outside-root include), env vars, DB migrate — unchanged from below. |

---

## Build verification (local)

- `npm run build` in `backend`: **pass** (sync + Next build).
- `npm run verify:vercel-studio`: **pass** (mirror, public, NFT tracing).
- `npm run test:studio-prelaunch`: run before first staging deploy.

---

## Is Vercel config ready?

| Item | Status |
|------|--------|
| Remove `seham-studio` rewrite | **Done** (root) |
| Next app root = `backend` | **Documented** + `backend/vercel.json` |
| Build syncs public + HTML mirror | **Done** |
| Mirror traced into serverless output | **Done** + verified (`verify:vercel-studio`) |
| Runtime reads `cwd/studio-html-mirror` | **Done** |
| Unified same-origin API | **Ready** (no proxy rewrites) |
| Legacy `vercel.production.example.json` | **Obsolete** for unified deploy — keep for reference only |

**Staging-ready (studio/Vercel runtime):** **Yes**, after Vercel project uses Root Directory **`backend`**, **Include source files outside of the Root Directory** is on, and env/DB steps below are done.

---

## Remaining before production launch

1. Create/update Vercel project: Root Directory **`backend`**, domains `www.sehamlatino.co` + `sehamlatino.co`.
2. Set **Production** env (table); scope DB secrets to Production only.
3. Run **`npm run migrate`** against production DB (manual, post-backup).
4. Configure **Google OAuth** redirect for `www`.
5. First **staging** deploy → smoke: home AR/EN, `/api/ready`, login shell, `/admin`, checkout page load (no live pay).
6. Optional: cron for `NOTIFICATION_WORKER_SECRET` endpoint.
7. Hyp staging return URL test on staging host.

## Risks / not executed

- **No deploy** in this task.
- **Preview Google OAuth** per-URL registration.
- **Live** Hyp / Bunny / email on production.
- **Migrations** on production DB.
- **`scripts/prepare-vercel-production.mts`** not run (split-host topology).