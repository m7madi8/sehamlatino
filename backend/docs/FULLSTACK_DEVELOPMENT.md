# Full-stack local development (static `seham-studio` + Academy backend)

Phase **08A** connects the approved static site in `seham-studio/` to the live Academy API through a **same-origin** reverse proxy. Cookies, CSRF, and CORS rules match production: the browser talks only to one origin; `/api/*` is forwarded to the backend.

## Architecture

```
Browser  →  http://127.0.0.1:3200  (fullstack-static-proxy.mts)
              ├─ /*     → files from ../seham-studio/
              └─ /api/* → BACKEND_URL (default http://127.0.0.1:3000)
```

Integration scripts load from each wired HTML page:

- `js/academy-api.js` — HTTP client (`credentials: 'include'`, CSRF header, JSON errors)
- `js/academy-messages.js` — AR/EN UI strings
- `js/academy-integration.js` — page hooks (account, library, lesson, checkout, homepage)

Configure the API path with:

```html
<meta name="seham-api-base" content="/api/academy/v1"/>
```

Do **not** hardcode `localhost` API URLs in static assets.

## Prerequisites (Windows PowerShell)

1. PostgreSQL with the dev database (see `backend/docs/DEVELOPMENT.md`).
2. Backend dependencies: `cd backend; pnpm install`
3. E2E database (for Playwright full-stack): `pnpm run e2e:prepare`

## Option A — Manual two-process workflow

**Terminal 1 — backend**

```powershell
cd backend
$env:FRONTEND_URL="http://127.0.0.1:3200"
$env:PORT="3000"
pnpm run dev
```

**Terminal 2 — static proxy**

```powershell
cd backend
$env:BACKEND_URL="http://127.0.0.1:3000"
$env:FULLSTACK_PORT="3200"
pnpm run dev:fullstack-proxy
```

Open: [http://127.0.0.1:3200](http://127.0.0.1:3200) (Arabic) or [http://127.0.0.1:3200/en/](http://127.0.0.1:3200/en/).

## Option B — Playwright full-stack (isolated E2E DB)

Starts production backend on **3199** and the proxy on **3200** automatically:

```powershell
cd backend
pnpm run test:e2e:fullstack
```

Backend URL for admin during these tests: `http://127.0.0.1:3199/admin`  
Student site URL: `http://127.0.0.1:3200`

## Environment variables

| Variable | Purpose |
|----------|---------|
| `FRONTEND_URL` | Allowed browser origin for auth POSTs (set to proxy URL when using the proxy) |
| `BACKEND_URL` | Proxy upstream (default `http://127.0.0.1:3000`) |
| `FULLSTACK_PORT` | Static proxy listen port (default `3200`) |
| `E2E_PORT` / `SERVER_URL` | Playwright backend port (default `3199`) |

## Wired pages (08A)

| Page | AR | EN |
|------|----|----|
| Account | `account.html` | `en/account.html` |
| Library | `library.html` | `en/library.html` |
| Lesson studio | `lesson.html` | `en/lesson.html` |
| Online course | `online-course.html` | `en/online-course.html` |
| Checkout | `checkout.html` | `en/checkout.html` |
| Homepage featured price | `index.html` | `en/index.html` |

## Quality gates

From `backend/`:

```powershell
pnpm run typecheck
pnpm run lint
pnpm run test:int
pnpm run test:migrations:fresh
pnpm run build
pnpm run test:e2e
pnpm run test:e2e:fullstack
```

## Security notes

- Student sessions use **HttpOnly** cookies only (no `localStorage` tokens).
- Checkout calls the real API but **does not** enable a payment provider; expect `payment_provider_unavailable` / commerce guard responses.
- Bunny playback returns **503** when stream credentials are not configured — the UI shows an accurate unavailable state, not a fake player.