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

## Limitations

- Point-in-time recovery requires managed PostgreSQL PITR (not scripted here).
- Email outbox after restore may duplicate sends if worker runs — pause worker during restore.