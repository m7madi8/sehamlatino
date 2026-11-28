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

1. Take a PostgreSQL backup.
2. Run `npm run migrate:status`.
3. Run `npm run migrate` against the target database.
4. Start the application only after migrations succeed.

Do **not** run destructive resets against production data without client approval.