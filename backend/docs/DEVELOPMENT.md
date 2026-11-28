# Seham Academy OS — local development (Windows)

Package manager: **npm** works (`package-lock.json`). **pnpm** is optional (`engines.pnpm` in `package.json`).

## Prerequisites

- Node.js `^22.23.5`, `^24.22.3`, or `>=26.13.1` (verified with v24.20.0)
- Docker Desktop (optional but recommended for PostgreSQL)
- PowerShell

## 1. PostgreSQL (Docker)

From `backend/`:

```powershell
docker compose up -d postgres
docker compose ps
```

Wait until `postgres` is **healthy**.

Defaults match `.env.example` (`seham` / `seham_dev_change_me` / `seham_latino` on host port **55432** to reduce clashes with other PostgreSQL instances on Windows).

### Without Docker

Install PostgreSQL locally, create database `seham_latino`, and set `DATABASE_URL` in `.env`.

## 2. Environment

```powershell
Copy-Item .env.example .env
```

Edit `.env`:

- Set `PAYLOAD_SECRET` to at least 32 random characters (`openssl rand -base64 48`).
- Confirm `DATABASE_URL` matches your Postgres instance.
- Set `FRONTEND_URL` to the static site origin used in CORS tests (e.g. production `https://www.sehamlatino.com` or a local static server URL).

## 3. Install and run

```powershell
npm install
npm run dev
```

Admin UI: `http://localhost:3000/admin`  
Health: `http://localhost:3000/api/health`  
Readiness: `http://localhost:3000/api/ready`

## 4. First administrator

1. Open `/admin` when **no** users exist.
2. Complete Payload's **first-user** registration (email + strong password).
3. Do not share credentials; do not commit them.

No hardcoded admin account is created by this repository.

## 5. Catalog seed (optional)

After migrations, import approved static-site copy (idempotent):

```powershell
npm run seed:catalog
```

## 6. Migrations and types

```powershell
npm run migrate:status
npm run migrate
npm run generate:types
```

## 7. Quality gates

```powershell
npm run typecheck
npm run lint
npm run test:int
npm run build
```

E2E (`npm run test:e2e`) starts `npm run dev` and requires Playwright + Chromium.

## 8. Media uploads

Uploaded files are stored under `backend/media/` (gitignored). Suitable for **development** and small marketing assets. Production should use persistent disk or object storage; **lesson video** stays on **Bunny Stream**.