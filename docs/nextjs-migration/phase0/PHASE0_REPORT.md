# Phase 0 — Next.js migration prep (Seham Latino Studio)

**Date:** 2026-12-12  
**Scope:** Protection + baseline + documentation only. **No page migration, no HTML/CSS edits, no Vercel/DB changes.**

## 1. Git / rollback

- **Branch:** `main` (was up to date with `origin/main` before this commit).
- **Commit:** `pre-nextjs-migration` — full snapshot of working tree (Studio HTML/CSS/JS, backend commerce/OS work, Phase 0 artifacts).
- **Rollback:** `git checkout pre-nextjs-migration` or `git reset --hard <commit-sha>` on a safety branch.

**Note:** The snapshot includes substantial in-progress backend work (Hyp commerce, invoices, private lessons, email) alongside Studio changes. It is a **migration checkpoint**, not a statement that every change is production-deployed.

## 2. Routes documented

| Metric | Count |
|--------|------:|
| Logical routes (slug × locale pairs) | 21 |
| Baseline URL targets (AR + EN pages) | 41 |
| SEO marketing pairs | 13 indexable × 2 locales |
| Private / app shells | account, library, lesson, register, checkout, gift, redeem-gift, membership |
| 404 | `404.html` (AR-only file; no `/en/404.html`) |

Full machine-readable map: [`URL_ROUTE_MAP.json`](./URL_ROUTE_MAP.json).

**Out of scope for baseline URLs:** `seham-studio/ar/*` redirect stubs, `dev/*`, one-off `seham-*-edition.html` references, `seham-my-story-editorial/` (separate micro-site).

## 3. Screenshots (Playwright)

| Metric | Value |
|--------|------:|
| Viewports | 375, 768, 1280, 1440 px width |
| PNG files | 164 (41 pages × 4 widths) |
| Failures | 0 — see [`screenshot-failures.json`](./screenshot-failures.json) |

**Path pattern:** `screenshots/{locale}/{slug}/{width}px.png`  
**Host:** local static server [`static-server.mts`](./static-server.mts) on `127.0.0.1:3333` (mirrors Vercel rewrite to `seham-studio/`).

**Baseline caveats (documented, not failures):**

- `/api/academy/v1` returns **502** on the Phase 0 host — pages show **guest / logged-out shell** (auth gate, empty catalog hooks). Re-run against `dev:fullstack-proxy` + backend for authenticated/API-rich baselines in a later phase.
- No Hyp redirect or Bunny signed playback in this run — checkout/lesson **layout** captured, not live payment/player streams.

**Re-run:**

```powershell
cd backend
$env:NODE_OPTIONS="--no-deprecation --import=tsx/esm"
npx playwright test --config=playwright.studio-baseline.config.ts
```

Uses system **Google Chrome** (`channel: 'chrome'`) because Playwright-bundled Chromium download failed TLS in this environment.

## 4. Design & asset inventory

| Artifact | Description |
|----------|-------------|
| [`PAGE_ASSET_MAP.json`](./PAGE_ASSET_MAP.json) | Per-page `<link>` CSS + `<script src>` (+ inline academy loader URLs) |
| [`DESIGN_INVENTORY.json`](./DESIGN_INVENTORY.json) | Shared chrome, motion stack, fonts, breakpoints summary |
| [`SEO_AUDIT_SNAPSHOT.json`](../../../SEO_AUDIT_SNAPSHOT.json) | Prior SEO metadata audit (13 marketing pages × 2 locales) |

### CSS bundles (`seham-studio/css/` — 22 files)

Core: `studio.css` (design tokens + layout), `sl-menu.css`, `footer-signature.css`.  
Page/feature: `course-v2.css`, `coaching-v2.css`, `library.css`, `membership-page.css`, `gift-experience.css`, `about-portrait.css`, …  
Integrations: `academy-integration.css`, `auth-gate.css`, `preloader.css`, `seham-motion.css`.

### JavaScript (`seham-studio/js/` — 17 files)

- **Chrome:** `studio.js` (header, menu, Lenis, lazy video, scroll), `preloader.js`, `seham-numerals.js`
- **Motion:** `seham-motion.js` + vendors `vendor/gsap.min.js`, `vendor/lenis.min.js`; profiles via `?perf=` / `?motion=` (`seham-perf-diag.js`)
- **Academy:** `academy-api.js`, `academy-messages.js`, `academy-integration.js`, `academy-player.js`, `academy-gift-redeem.js`, `hyp-checkout.js`
- **Modals / pages:** `membership-modal.js`, `in-person-modal.js`, `gift-experience.js`, `coaching-request.js`, `about-portrait.js`

### Fonts & media

- **Fonts:** `Alegre Script Pro` (woff2), `Afeesh` (ttf) in `seham-studio/css/fonts/`; additional faces injected from `studio.js`
- **Images / video:** `seham-studio/img/`, `assets/video/`, `assets/decorative/` (see HTML preloads per page in asset map)

### Shared chrome

- **Header:** inline markup + `dialog#sl-menu` (not a fetched partial on live pages)
- **Footer:** signature footer block; `footer-signature.css` on marketing pages
- **Breakouts:** see `studio.css` (`761px`, `1100px`, `1367px`, `1440px`, …) + Phase 0 capture widths

## 5. Next.js structure (proposal only)

See [`NEXTJS_STRUCTURE_PROPOSAL.md`](./NEXTJS_STRUCTURE_PROPOSAL.md) — new `(studio)` route group under `backend/src/app/`, URL parity for `*.html`, untouched `(academy-os)` / `(payload)` / `api/academy/v1`.

## 6. Risks & conflicts

| Risk | Mitigation |
|------|------------|
| Vercel today serves static `seham-studio/` via root `vercel.json` | Plan cutover rewrites to Next; until then static deploy unchanged |
| Production CSP/security headers on `/:path*` | Studio routes must inherit equivalent policy |
| Literal `.html` URLs | Next must expose same paths, not `/about` redirects |
| Cookie/session same-origin | Keep Studio + API on one host |
| Large PNG baseline in git | Accept for regression parity; optional LFS later |
| `en/self-training.html` | SEO audit shows AR `dir` on EN file — migration must not “fix” visually |

## 7. Files created / touched in Phase 0

**Created (documentation & tooling):**

- `docs/nextjs-migration/phase0/*` (this report, maps, screenshots, scripts)
- `backend/playwright.studio-baseline.config.ts`
- `backend/tests/studio-baseline/studio-baseline.spec.ts`

**Not modified:** `seham-studio/**` HTML/CSS/JS content, `backend/src` Academy OS/Payload/API routes, `vercel.json`, database.

---

**STOP:** Phase 0 complete. Awaiting approval before any page migration (Phase 1).