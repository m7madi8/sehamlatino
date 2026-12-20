# Remaining Studio Pages — Final Migration Report

**Date:** 2026-12-12  
**Source map:** `docs/nextjs-migration/phase0/URL_ROUTE_MAP.json` (same routes as `URL_ROUTE_MAP.json` in phase0)

## Routes migrated (10 URLs)

| Group | slug | Arabic | English | Source |
|-------|------|--------|---------|--------|
| Library & Lesson | `library` | `/library.html` | `/en/library.html` | `library.html`, `en/library.html` |
| Library & Lesson | `lesson` | `/lesson.html` | `/en/lesson.html` | `lesson.html`, `en/lesson.html` |
| Checkout | `checkout` | `/checkout.html` | `/en/checkout.html` | `checkout.html`, `en/checkout.html` |
| Gifts | `gift` | `/gift.html` | `/en/gift.html` | `gift.html`, `en/gift.html` |
| Gifts | `redeem-gift` | `/redeem-gift.html` | `/en/redeem-gift.html` | `redeem-gift.html`, `en/redeem-gift.html` |

**Implementation:** `createStudioHtmlGet()` — verbatim `seham-studio` bytes (SHA-256 verified).

## Build & typecheck

| Check | Result |
|-------|--------|
| `npm run typecheck` | pass |
| `npm run build` | pass — all 10 `ƒ` routes registered |

## Tests — **54 / 54** pass

```powershell
cd backend
$env:STUDIO_VISUAL_PORT="3066"
npm run test:studio-remaining-visual
```

(Verified in splits: **10** `remaining-final-verify`, **40** fair-design, **4** platform-smoke.)

### Functional highlights (guest, no real pay/email)

- **HTTP 200** + **SHA-256** = source for all 10 paths
- `noindex` + canonical on all; **AR/EN** via language link (checkout: href + alternate URL **200**; others: navigation)
- **library:** `GET /me/library` → **401**; nav badge hidden
- **lesson:** `[data-academy-player]` present; `GET .../playback` → **401**; no successful playback without session
- **checkout:** `hyp-checkout.js` shell; `POST /checkout/sessions` with probe headers → **not 200**, `<500` (no hosted pay)
- **redeem-gift:** form present; `POST /me/gifts/redeem` → **401** without session
- **gift:** marketing shell + header/menu
- **Platform:** `/api/academy/v1/courses`, `/gifts`, `/admin`, `/os/login` OK

### Fair design (static :3333 vs Next, JS off)

40 cells in `fair-design-compare-report.json` — **all 0 px** (static vs Next, JS off).

### Not tested / documented limits

- **Logged-in** library hydrate, lesson **Bunny** signed playback URL, full **Hyp** redirect — require real student session + provider (not run; no backend changes)
- **Gift purchase** checkout flow (`/gifts/checkout`) — not clicked in UI
- **redeem-gift** has no `hreflang` tags in source (canonical only)

## Files touched

**Routes (10):** `(studio-rtl)/*.html`, `(studio-ltr)/en/*.html` for the five slugs

**Content:** `studio/content/{library,lesson,checkout,gift,redeem-gift}.{ar,en}.json` + `studio-extract-bodies.mts`

**Tests:** `playwright.studio-remaining-visual.config.ts`, `tests/studio-remaining-visual/*`, `package.json` (`test:studio-remaining-visual`)

**Not modified:** `seham-studio/**` markup, Backend/API/DB/Hyp/Bunny/Resend, `vercel.json`, deploy

## Studio URLs still not on Next (out of this batch)

| slug | Path | Note |
|------|------|------|
| `membership` | `/membership.html`, `/en/membership.html` | Redirect stub → `index.html?membership=open` |
| `not-found` | `/404.html` | AR-only file in map |

## Pre-launch checklist (short)

1. Migrate **membership** redirect + **404.html** (or Next `notFound` policy) if production must match static host exactly  
2. **vercel.json** / deploy routing when approved  
3. Optional: pixel baseline on **Next + live API** for library/lesson/checkout (not Phase 0 static 502 PNGs)  
4. Smoke **Hyp staging** return URL and **Bunny** playback with a test student in staging (manual/ops)

---

**Remaining scoped pages: complete.** Awaiting deploy approval separate from this migration batch.