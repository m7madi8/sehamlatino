# Media storage setup

## Modes

| `MEDIA_STORAGE_MODE` | Use |
|----------------------|-----|
| `local` | Development / test only (`backend/media/`) |
| `s3` | Staging / production (Cloudflare R2 or S3-compatible) |

Payload plugin: `@payloadcms/storage-s3` (see `buildPayloadStoragePlugins()`).

## R2 (recommended) variables

```
MEDIA_STORAGE_MODE=s3
S3_BUCKET=seham-academy-media
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_ENDPOINT=https://<accountid>.r2.cloudflarestorage.com
S3_REGION=auto
S3_PUBLIC_BASE_URL=https://cdn.sehamlatino.com
S3_MEDIA_PREFIX=academy/media
```

## Upload policy

Implemented in `hooks/media-upload-guard.ts`:

- Max 12MB
- Images only (jpeg, png, webp, gif, svg)
- Authenticated staff create/update/delete
- Public read for marketing assets
- **No lesson video** — Bunny Stream only

## Migration from local media

Dry-run planner (no uploads in Phase 12B):

```bash
npm run media:migrate:plan
# Future: npm run media:migrate:plan -- --execute  (after bucket authorization)
```

Rules:

1. Never delete local files before object verification.
2. Preserve DB `filename` + metadata.
3. Support idempotent re-runs.
4. Rollback: switch `MEDIA_STORAGE_MODE=local` only on dev; production rollback requires restoring objects + DB backup.

## Client account requirements

- R2 bucket + API token (object read/write)
- Optional public custom domain for `S3_PUBLIC_BASE_URL`