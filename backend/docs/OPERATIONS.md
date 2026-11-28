# Operations (initial scale)

## Backups

- **PostgreSQL:** daily logical backup (`pg_dump`) for starter traffic; retain 7–30 days.
- **Media:** include `backend/media/` if relying on local uploads; prefer object storage in production.
- **Secrets:** store in host secret manager; rotate `PAYLOAD_SECRET` only with a planned session invalidation.

## Restore

1. Restore PostgreSQL dump to a new instance.
2. Point `DATABASE_URL` at restored DB.
3. Run `npm run migrate:status` before serving traffic.

## Logs

- Application: host provider logs (stdout).
- Avoid logging connection strings, tokens, or payment payloads.

## Environments

| Variable | Development | Production |
|----------|-------------|------------|
| `APP_ENV` | `development` | `production` |
| `SERVER_URL` | `http://localhost:3000` | `https://api.sehamlatino.com` |
| Cookie `secure` | `false` | `true` |

## Admin recovery

Use Payload password reset once email is configured (Phase 11+), or manual DB/admin procedure documented by the hosting provider.

## Cost control

Single small Node instance + managed Postgres matches one course and modest concurrency. Avoid Redis/Kubernetes until metrics justify them.