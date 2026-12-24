# Local database isolation

## Default rule

- **`backend/.env`**: may contain remote Neon URLs (never commit).
- **`backend/.env.local`**: copy from `.env.local.example` — **gitignored**, points at Docker Postgres on `127.0.0.1:55432`.

`src/lib/load-env.ts` loads `.env` then `.env.local` (override). When the active URL is local, all `DATABASE_*` aliases are pinned to the same URL so a stale `DATABASE_URI` cannot reconnect to Neon.

## Guarded commands

These refuse **remote** hosts unless `ALLOW_REMOTE_DATABASE_OPS=true` (never set on production deploy):

- `npm run migrate`
- `npm run seed:catalog`
- `npm run seed:gifts`
- `npm run seed:registration-catalog`
- `npm run seed:private-lesson-offerings` (if present)

Integration tests use `test.env` only (`vitest.setup.ts`); load-env skips `.env` when a disposable test DB is already pinned.

## Local catalog bootstrap

```bash
docker compose up -d postgres
cp .env.local.example .env.local   # once
npm run migrate                    # uses .env.local
npm run seed:catalog               # creates bachata-lady-style + lessons
npm run seed:registration-catalog  # PLR + studio offerings + course flags
```

## Read-only Neon inspection (no writes)

To see what `.env` points at (without `.env.local`):

```bash
set ALLOW_NEON_READONLY_INSPECT=true
npx tsx scripts/ops/inspect-dotenv-database-readonly.mts
```

Compare the printed **host** with Vercel → Project → Settings → Environment Variables per environment.