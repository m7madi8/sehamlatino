# Production deployment guide (Phase 12B)

## Topology

| Surface | Host | Role |
|---------|------|------|
| Public site | `sehamlatino.com` | Static `seham-studio/` on Vercel + same-origin `/api/*` proxy |
| Academy OS | `admin.sehamlatino.com` | Next.js + Payload on Railway/Render/Docker |
| API (student) | `https://sehamlatino.com/api/academy/v1/*` | Proxied to backend |

**Do not enable Vercel API rewrites until `ACADEMY_API_UPSTREAM` points at a live backend.**

## Vercel static + API proxy

1. Deploy backend; confirm `GET /api/ready` = 200.
2. Set `ACADEMY_API_UPSTREAM=https://<backend-host>` (no trailing slash).
3. Run from repo root:

```powershell
$env:ACADEMY_API_UPSTREAM="https://your-backend.example.com"
npx tsx scripts/prepare-vercel-production.mts
```

4. Review diff to `vercel.json` — API rewrites must precede the static fallback.
5. Reference: `vercel.production.example.json` (placeholder only).

Proxied paths: `/api/academy/*`, `/api/media/*`, `/api/health`, `/api/ready`.

## Local production-like stack

```powershell
cd backend
$env:FRONTEND_URL="http://127.0.0.1:3200"
npm run dev          # terminal 1 — backend :3000
npm run dev:fullstack-proxy  # terminal 2 — static + /api proxy :3200
npm run test:e2e:fullstack
```

## Neon PostgreSQL on Vercel

Use a Vercel project whose Root Directory is `backend`. Do not put the production `DATABASE_URI` on the static marketing project.

| Setting | Value |
|---------|--------|
| Framework | Next.js |
| Root directory | `backend` |
| Node.js | 22.x, 24.x, or 26.x, matching `package.json` `engines` |
| Build command | `npm run build` |
| Install command | `npm ci` |
| Migrations | Not part of the build. Run `npm run migrate` once from a trusted machine after a backup and explicit approval. |

Production environment: `APP_ENV=production`, pooled `DATABASE_URI` (`sslmode=require`), existing `PAYLOAD_SECRET`, plus the staging/production variables in `PRODUCTION_ENVIRONMENT.md`. Scope the production database to the Production environment only. Point Preview at a Neon branch and set `ALLOW_PREVIEW_DATABASE=true` there. Schema push stays off, so an empty database must be migrated before the first build that connects to it.

## Backend hosting (Railway / Render)

| Step | Value |
|------|-------|
| Root directory | `backend` |
| Build | `npm ci && npm run build` |
| Start | `npm run start` |
| Health check | `GET /api/health` |
| Readiness | `GET /api/ready` |
| Migrations | `npm run migrate` (one-off job before traffic) |

### Docker

Set `NEXT_OUTPUT_STANDALONE=true` during `npm run build`. Use `backend/Dockerfile`.

## Worker / cron

| Mode | Command |
|------|---------|
| CLI | `npm run worker:notifications` |
| HTTP | `POST /api/internal/workers/notifications` with `Authorization: Bearer $NOTIFICATION_WORKER_SECRET` |

Schedule every 1–5 minutes on the same network as PostgreSQL.

## Pre-launch checklist

- [ ] Managed PostgreSQL + `sslmode=require` if provider requires SSL
- [ ] `APP_ENV=production`, `TRUSTED_ORIGINS` includes www + admin hosts
- [ ] Static catalog covers under `public/img/course/` (see `static-marketing-assets.ts`)
- [ ] `EMAIL_PROVIDER=resend` + verified domain
- [ ] `NOTIFICATION_WORKER_SECRET` + cron
- [ ] Vercel rewrites merged with verified upstream
- [ ] Google OAuth callback: `{SERVER_URL}/api/academy/v1/auth/google/callback`
- [ ] Payment gateway still **disabled** until approved phase