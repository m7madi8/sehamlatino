# Database migrations (Payload + PostgreSQL)

Payload tracks applied migrations in the `payload-migrations` table.

## Development

- Schema changes from collection config usually apply on `npm run dev` via the adapter push workflow.
- For reviewable SQL, create a named migration before production deploys.

## Commands (from `backend/`)

```powershell
npm run migrate:create
npm run migrate
npm run migrate:status
```

## Production

1. Take a PostgreSQL backup with `npm run ops:pg-backup` (uses the direct connection).
2. Run `npm run migrate:status` once. Do not run it from Vercel build or from more than one machine.
3. Run `npm run migrate` once. The command takes a Postgres advisory lock and uses the direct Neon host, not the `-pooler` host.
4. Start the application only after migrations succeed.

`npm run migrate` applies pending upward migrations only. It does not reset or delete data.

Do **not** run `migrate:fresh`, `migrate:reset`, or `migrate:refresh` against a database that contains data.

Automatic schema push is disabled for staging, production, and every non-local database, including Neon. Vercel must not run migrations during `next build`. Preview deployments need a separate Neon branch and `ALLOW_PREVIEW_DATABASE=true`.