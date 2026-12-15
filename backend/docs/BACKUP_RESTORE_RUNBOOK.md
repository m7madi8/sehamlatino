# Backup and restore runbook

## PostgreSQL backup

Requires local `pg_dump` on PATH.

```bash
cd backend
npm run ops:pg-backup
```

Output: `backend/backups/seham-academy-<timestamp>.dump` (gitignored).

Credentials are read from `DATABASE_URL` only — never logged.

## PostgreSQL restore (isolated DB only)

```bash
# Use a dedicated restore database name, e.g. seham_latino_restore
export DATABASE_URL=postgresql://user:pass@host:5432/seham_latino_restore
npm run ops:pg-restore -- ./backups/seham-academy-....dump
```

Safety gate: refuses databases without `restore` or `test` in the name unless `--force`.

**Never restore against production without maintenance window + verified backup.**

## Media backup

- **S3/R2**: provider versioning + periodic bucket export
- **Local dev**: copy `backend/media/` before migration

## Migration recovery

1. Stop traffic (`/api/ready` failing or maintenance mode).
2. Restore DB to pre-migration snapshot.
3. Redeploy previous application image if schema incompatible.
4. Run `npm run migrate:status` before re-attempting.

## Isolated restore verification procedure (safe drill)

**Documented capability ≠ tested capability.** Only claim a restore was verified after completing this drill against a disposable database.

1. Provision disposable local Postgres (`backend/docker-compose.yml`) — never Neon:
   ```bash
   docker compose -f backend/docker-compose.yml up -d postgres
   npx tsx scripts/ops/provision-test-db.mts
   ```
2. Create a dedicated restore target DB name containing `restore` (example: `seham_latino_restore`) on **127.0.0.1** only.
3. Take a dump from the intended source using a **local/direct** URL pointed at a disposable copy, or from Neon only after cloning into a throwaway Neon branch dedicated to drills — never restore into the live development/production branch.
4. Point `DATABASE_URL` at the disposable restore DB and run:
   ```bash
   npm run ops:pg-restore -- ./backups/<dump>.dump
   ```
5. Verify: table count, `payload_migrations` rows, sample enrollment/order counts, app `migrate:status`.
6. Drop the disposable restore database when finished.

Hard refusals:

- Do not restore into Neon development/production branches.
- Do not use `--force` against shared environments.
- Do not run write/integration tests against Neon.

## Limitations

- Point-in-time recovery requires managed PostgreSQL PITR (not scripted here).
- Email outbox after restore may duplicate sends if worker runs — pause worker during restore.
- Backup/restore scripts are inspected and safety-gated; a successful dump→restore drill must be recorded separately before calling restore “verified”.