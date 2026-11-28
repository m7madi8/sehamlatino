# SEHAM Academy OS — Phase 02 Backend Foundation Report

**Date:** 2026-11-28  
**Phase:** 02 — Backend foundation & database infrastructure  
**Verdict:** **READY** (foundation criteria met on this machine after Docker PostgreSQL on port 55432)

---

## 1. Executive summary

Phase 02 delivers a **working Payload CMS 3 + Next.js 16 + PostgreSQL** foundation for **Seham Academy OS**, without changing the approved `seham-studio/` frontend or Vercel static deploy.

Completed:

- PostgreSQL-only Docker Compose (MongoDB template removed)
- Validated environment configuration (`APP_ENV`, `DATABASE_URL`, `PAYLOAD_SECRET`, `SERVER_URL`, `FRONTEND_URL`)
- Secure **Users** and **Media** access policies
- Operational **`/api/health`** and **`/api/ready`** endpoints
- Academy API namespace stub **`/api/academy/v1`**
- Migration workflow commands and `src/migrations/` directory
- Admin branding (Seham palette in `custom.scss`)
- Documentation under `backend/docs/`

The public marketing site was **not modified**.

---

## 2. Verified framework versions

| Package | Version | Evidence |
|---------|---------|----------|
| `payload` | 3.94.2 | `backend/package.json` |
| `@payloadcms/next` | 3.94.2 | same |
| `@payloadcms/db-postgres` | 3.94.2 | same |
| `next` | 16.4.6 | same |
| `react` / `react-dom` | 19.2.9 | same |
| Node (runtime) | v24.20.0 | local verification |
| Package manager | **npm** (`package-lock.json`); pnpm optional | engines allow pnpm |

---

## 3. Problems resolved

| Issue | Resolution |
|-------|------------|
| Postgres adapter vs Mongo `docker-compose.yml` | Compose now runs **PostgreSQL 16** only |
| Empty `PAYLOAD_SECRET` fallback | `src/lib/env.ts` rejects missing/short secrets |
| Public media mutations | Create/update/delete require authenticated user |
| Public user enumeration | `users` **read** requires auth; unauthenticated `GET /api/users` → **403** (verified) |
| Template `my-route` | Removed |
| Stale Mongo README | Replaced with Seham-focused `backend/README.md` |

---

## 4. Backend directory structure (high level)

```
backend/
├── docs/                    DEVELOPMENT, FRONTEND_INTEGRATION, OPERATIONS
├── src/
│   ├── access/              users.ts, media.ts
│   ├── app/api/
│   │   ├── health/
│   │   ├── ready/
│   │   └── academy/v1/
│   ├── collections/         Users, Media
│   ├── integrations/        placeholder
│   ├── lib/                 env.ts, db-health.ts
│   ├── migrations/          README + Payload migration dir
│   ├── services/            placeholder
│   └── payload.config.ts
├── tests/int/               health, access, api
├── docker-compose.yml       PostgreSQL only
├── .env.example
└── test.env                 integration test env (no secrets)
```

---

## 5. PostgreSQL setup

- **Image:** `postgres:16-alpine`
- **Persistence:** Docker volume `pgdata`
- **Health check:** `pg_isready`
- **Default host port:** `55432` → container `5432` (avoids common local PostgreSQL binds on 5432/5433/5434)

PowerShell:

```powershell
cd backend
docker compose up -d postgres
docker compose ps
```

---

## 6. Environment configuration

Required variables (validated at boot via `getEnv()`):

| Variable | Purpose |
|----------|---------|
| `APP_ENV` | `development` \| `test` \| `production` |
| `DATABASE_URL` | PostgreSQL connection string |
| `PAYLOAD_SECRET` | ≥ 32 characters |
| `SERVER_URL` | Backend public URL (CORS/CSRF) |
| `FRONTEND_URL` | Static site origin (CORS/CSRF) |

Optional placeholders (commented in `.env.example`): Google, Bunny, payment, email.

`.env` remains **gitignored**. Never use `NEXT_PUBLIC_` for secrets.

---

## 7. Migration architecture

- Payload migration directory: `backend/src/migrations`
- Commands: `npm run migrate`, `migrate:create`, `migrate:status`
- **Runtime verification:** `migrate` and `migrate:status` succeeded against Docker Postgres; no SQL files yet (schema pushed on dev connect — expected for template stage)
- Production: use explicit `migrate:create` before deploy (see `src/migrations/README.md`)

---

## 8. Payload configuration

- `serverURL`, `cors`, and `csrf` from `SERVER_URL` + `FRONTEND_URL`
- `postgresAdapter` with `migrationDir`
- Admin title suffix: **Seham Academy OS**
- Collections: **Users** (CMS admins), **Media** (marketing uploads only — not lesson video)

---

## 9. Administrator bootstrap procedure

1. Ensure Postgres is running and `.env` is configured.
2. `npm run dev` or `npm run start`
3. Open `http://localhost:3000/admin`
4. If no users exist, Payload shows **first-user registration** (one-time).
5. Use a **strong password** chosen by the client — no seeded credentials in the repository.

---

## 10. Security baseline

- Explicit CORS/CSRF allowlist (no wildcard credentialed CORS)
- HttpOnly session cookies; `secure` when `APP_ENV=production`
- Users: no public listing; create allowed only for first user or authenticated admin
- Media: public read; mutations authenticated only
- Health/ready responses exclude connection strings and stack traces
- Removed sample diagnostic route

---

## 11. API namespace

| Route | Role |
|-------|------|
| `/api/*` | Payload REST (collections) |
| `/api/graphql` | Payload GraphQL |
| `/api/health` | Liveness |
| `/api/ready` | Readiness (DB) |
| `/api/academy/v1` | Future business API (Phase 03+) |

Convention: new academy endpoints under **`/api/academy/v1/`** to avoid colliding with Payload slug routes.

---

## 12. Health and readiness endpoints

| Endpoint | Verified response |
|----------|-------------------|
| `GET /api/health` | `200` — `status: ok`, service name, `APP_ENV` |
| `GET /api/ready` | `200` — `checks.database: ok`, latency ms |
| `GET /api/users` (no auth) | **403** |

---

## 13. Local development commands (PowerShell)

```powershell
cd backend
Copy-Item .env.example .env
# Edit PAYLOAD_SECRET and URLs
docker compose up -d postgres
npm install
npm run dev
```

Also: `npm run typecheck`, `npm run generate:types`, `npm run migrate:status`, `npm run test:int`, `npm run build`, `npm run start`

Full detail: `backend/docs/DEVELOPMENT.md`

---

## 14. Actual runtime verification

| Check | Result |
|-------|--------|
| Docker PostgreSQL healthy | **Pass** (port 55432) |
| `npm run migrate` | **Pass** |
| `npm run generate:types` | **Pass** |
| `npm run build` | **Pass** |
| `npm run start` + `/api/health` | **Pass** |
| `npm run start` + `/api/ready` | **Pass** |
| Admin UI build includes `/admin` | **Pass** (route in build output) |
| Unauthorized `/api/users` | **403** |

---

## 15. Test results

| Suite | Result |
|-------|--------|
| `npm run typecheck` | **Pass** |
| `npm run lint` | **Fail** — pre-existing ESLint 9 / `eslint-config-next` circular config error (not introduced in Phase 02) |
| `npm run test:int` | **Pass** (5 tests; `fileParallelism: false` avoids parallel schema push races) |
| `npm run test:e2e` | **Not run** (requires Playwright + dev server; optional for Phase 02) |

---

## 16. Production build results

```
Route (app)
├ ƒ /admin/[[...segments]]
├ ƒ /api/[...slug]
├ ƒ /api/academy/v1
├ ƒ /api/health
└ ƒ /api/ready
```

Build completed successfully with `.env` loaded (no empty `PAYLOAD_SECRET`).

---

## 17. Modified files (Phase 02)

**Configuration & infra**

- `backend/docker-compose.yml`
- `backend/.env.example`
- `backend/package.json`
- `backend/test.env`
- `backend/vitest.config.mts`
- `backend/vitest.setup.ts`

**Application**

- `backend/src/payload.config.ts`
- `backend/src/payload-types.ts` (generated)
- `backend/src/collections/Users.ts`
- `backend/src/collections/Media.ts`
- `backend/src/access/users.ts` (new)
- `backend/src/access/media.ts` (new)
- `backend/src/lib/env.ts` (new)
- `backend/src/lib/db-health.ts` (new)
- `backend/src/app/api/health/route.ts` (new)
- `backend/src/app/api/ready/route.ts` (new)
- `backend/src/app/api/academy/v1/route.ts` (new)
- `backend/src/app/(payload)/custom.scss`
- `backend/src/app/my-route/route.ts` (deleted)

**Docs & tests**

- `backend/README.md`
- `backend/docs/*.md` (new)
- `backend/src/migrations/README.md`
- `backend/src/services/README.md`, `integrations/README.md`
- `backend/tests/int/*.int.spec.ts`

**Deliverable**

- `SEHAM_BACKEND_FOUNDATION_REPORT.md` (this file)

**Not modified:** `seham-studio/`, root `vercel.json`

---

## 18. Remaining blockers

| Blocker | Impact | Mitigation |
|---------|--------|------------|
| ESLint config failure | `npm run lint` unusable until `eslint-config-next` fixed | Track in Phase 12 or ad-hoc tooling fix |
| Local Postgres port conflicts | Developers may need to change `POSTGRES_PORT` | Documented; default `55432` |
| No production deploy | API not live at `api.sehamlatino.com` | Await client approval (Phase 12) |
| First admin account | Not created in repo | Client completes `/admin` first-user flow |

---

## 19. Phase 03 readiness verdict

**GO for Phase 03 — Student authentication, sessions, and RBAC**

Prerequisites in place:

- PostgreSQL connectivity and schema bootstrap
- Environment validation and CORS/CSRF foundation
- Secure CMS user collection baseline
- Health/readiness for hosting checks
- API namespace reserved for student/auth routes under `/api/academy/v1`

Phase 03 should add student identity separate from CMS `users`, session strategy for the static frontend, and role enforcement on new collections — without reopening the Mongo/Postgres split.

---

*Frontend integration strategy (no implementation yet): `backend/docs/FRONTEND_INTEGRATION.md`*