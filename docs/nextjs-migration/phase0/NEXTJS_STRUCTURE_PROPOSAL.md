# Proposed Next.js structure for Studio (Phase 0 — not implemented)

Current `backend/` hosts Payload CMS (`(payload)`), Academy OS (`(academy-os)/os`), placeholder `(frontend)`, and `app/api/academy/v1/*`. Studio HTML is deployed separately via root `vercel.json` → `seham-studio/`.

## Goals

- Preserve every public URL literally (`/about.html`, `/en/checkout.html`, …).
- Keep Academy OS, Payload admin, and existing API routes untouched.
- Colocate Studio UI in a dedicated route group with no shared layout coupling to OS.

## Proposed layout

```text
backend/src/app/
  (payload)/…                    # unchanged
  (academy-os)/os/…              # unchanged
  api/academy/v1/…               # unchanged
  (studio)/                      # NEW — Seham Latino marketing + student shell
    layout.tsx                   # imports legacy CSS once; html lang/dir per segment
    page.tsx                     # AR home (was index.html)
    about/page.tsx               # or [[...studio]] catch-all mapping to .html parity
    …
    en/
      layout.tsx
      page.tsx
      about/page.tsx
      …
```

## Recommended routing strategy

1. **URL parity layer** — Next.js `rewrites` or parallel routes map `/foo.html` → `/(studio)/foo` without redirecting (same pathname in browser).
2. **Static asset phase** — Continue serving `img/`, `css/`, `assets/` from `public/studio/` (copied verbatim from `seham-studio/`) until CSS is modularized.
3. **Client islands** — Keep `academy-api.js` behavior as client modules (`useAcademySession`, checkout, player) calling existing `/api/academy/v1`.
4. **No `(frontend)` reuse** — Replace default Payload welcome page later; do not merge Studio into it.

## Config touchpoints (future phases only)

- `backend/next.config.ts` — static rewrites for `.html` paths, `images.localPatterns` for studio media.
- Root `vercel.json` — eventually route studio host to Next.js instead of static folder (out of scope for Phase 0).

## Conflicts to watch

| Area | Risk |
|------|------|
| Same-origin cookies | Studio + API must stay one origin (already true on production). |
| CSP / security headers | Production headers in `next.config.ts` apply to `/:path*` — studio routes will inherit; must match current static policy. |
| `FRONTEND_URL` / Hyp return URLs | Checkout return paths must remain `/checkout.html` until cutover. |
| Bunny playback | Lesson pages depend on signed URLs from API — player module must stay equivalent. |