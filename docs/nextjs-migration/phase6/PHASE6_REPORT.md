# Phase 6 Report — Authentication & Account (AR + EN)

**Date:** 2026-12-12

## Scope (from `URL_ROUTE_MAP.json` / `PAGE_ASSET_MAP.json`)

| slug | Arabic path | English path | Source | `requiresAuth` | Auth notes |
|------|-------------|--------------|--------|----------------|------------|
| **account** | `/account.html` | `/en/account.html` | `account.html`, `en/account.html` | client gate | Academy login / register / Google OAuth / forgot password via `academy-integration.js` on this page |
| **register** | `/register.html` | `/en/register.html` | `register.html`, `en/register.html` | false | **In-person class inquiry** form (`#registrationForm`, `studio.js`) — not Academy email/password signup |

**Explicitly out of scope (Phase 6):** `library`, `lesson`, `checkout`, `gift`, `redeem-gift`, `membership.html` (redirect stub → `index.html?membership=open`; modal handled on migrated home).

**No separate HTML** for login / OAuth callback — flows stay on `account.html` + existing `/api/academy/v1/auth/*` (unchanged).

## Routes migrated

`createStudioHtmlGet()` + Route Handlers:

- `(studio-rtl)/account.html`, `register.html`
- `(studio-ltr)/en/account.html`, `en/register.html`

## Build & typecheck

| Check | Result |
|-------|--------|
| `npm run typecheck` | pass |
| `npm run build` | pass — `ƒ /account.html`, `/register.html`, `/en/account.html`, `/en/register.html` |

## HTML parity

**SHA-256(response) === SHA-256(seham-studio source)** for all four URLs — **pass** (`phase6-final-verify.spec.ts`).

## Functional / auth tests — **4 / 4** pages

- HTTP **200**, `noindex`, `dir` rtl/ltr, language switch
- **Guest account:** `[data-academy-auth-built]`, login email visible, profile email **hidden**, nav badge hidden
- **Auth API (no real accounts):** `GET /auth/me` → **401**; bogus `login` / `register` → 4xx, not 5xx
- **Google OAuth (links only):** `SehamAcademyApi.googleStartUrl()` and panel link → `/api/academy/v1/auth/google` (+ `next=`); no live OAuth run
- **register pages:** `#registrationForm` present; no Academy auth panel

## Platform smoke — **3 / 3**

- `GET /api/academy/v1/courses` — OK  
- `GET /admin` — not 404  
- `GET /os/login` — **200**

## Visual comparison

### Fair design (static :3333 vs Next, JS off) — 16 cells, all **0 px**

`fair-design-compare-report.json`

### Phase 0 baseline (hydrated Next vs static PNG) — record only

| page | Typical drift |
|------|----------------|
| **register** | **0 px** all widths |
| **account** | **Dimension mismatch** vs Phase 0 PNGs (hydrated auth panel changes page height); `apiNote`: `401 /auth/me` — **not** a markup defect |

## Test suite — **39 / 39** pass

```powershell
cd backend
$env:STUDIO_VISUAL_PORT="3054"
npm run test:studio-phase6-visual
```

## Files added / changed

**Routes (4):** `account.html`, `register.html` under `(studio-rtl)` / `(studio-ltr)/en`

**Content:** `studio/content/account.{ar,en}.json`, `register.{ar,en}.json` (+ `studio-extract-bodies.mts`)

**Tests:** `playwright.studio-phase6-visual.config.ts`, `tests/studio-phase6-visual/*`, `package.json` (`test:studio-phase6-visual`)

**Not modified:** `seham-studio/**`, Backend auth/API/DB, cookies/CSRF, `vercel.json`, deploy

## Remaining / follow-up

1. **Phase 0 PNGs for `account`** are poor pixel gates (height + API 502 vs live auth UI) — use fair JS-off compare or a Next+API baseline if CI pixels are required.
2. **`register.html` naming:** marketing class form; Academy signup remains on **account** page JS — document for QA.
3. First full-suite run had flaky `waitForResponse(/auth/me)` on EN account under load — tests now anchor on `[data-academy-auth-built]` first.

---

**Phase 6 complete.** Phase 7 **not** started; awaiting approval.