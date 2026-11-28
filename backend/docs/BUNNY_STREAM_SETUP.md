# Bunny Stream setup — Seham Academy OS (Phase 06)

This guide is for the **client-owned** Bunny Stream account. The academy backend never stores videos in PostgreSQL or Vercel; Bunny remains the delivery authority.

## Mechanism in use

**Embed View Token Authentication** (Bunny Stream), *not* CDN path token auth.

- Official docs:
  - [Stream token authentication](https://docs.bunny.net/docs/stream-token-authentication)
  - [Signed embeds / player](https://docs.bunny.net/docs/stream/player/signed-embeds)
- Signing: `token = SHA256_HEX(token_security_key + video_id + expires_unix_seconds)` (string concatenation, hex digest)
- Embed URL: `https://player.mediadelivery.net/embed/{libraryId}/{videoId}?token=…&expires=…`

CDN/HLS direct URL tokens use different rules. Do not interchange algorithms.

## Dashboard access required

1. Bunny dashboard → **Stream** → your **video library**
2. Note **Library ID** (numeric)
3. **Security** → enable **Embed view token authentication** and copy the **token authentication key**
4. (Optional) Create an **API key** with Stream read access for metadata sync from the academy admin API

## Allowed domains (client configuration)

Restrict embedding/delivery per Bunny’s UI for your selected security mode. Typical production allowlist:

- `sehamlatino.com`
- `www.sehamlatino.com`

Authorize `localhost` or specific preview hosts only when needed for development. Avoid wildcard `*.vercel.app` in production.

Domain allowlists reduce casual embedding; they are **not** a substitute for backend entitlement checks.

## Environment variables (server only)

Set in `backend/.env` (never commit, never `NEXT_PUBLIC_*`):

| Variable | Required | Purpose |
|----------|----------|---------|
| `BUNNY_LIBRARY_ID` | For playback | Default Stream library ID |
| `BUNNY_TOKEN_AUTH_KEY` | For playback | Embed signing key from library security |
| `BUNNY_PLAYBACK_TOKEN_TTL` | Optional | Embed token TTL seconds (default 3600, max 14400) |
| `BUNNY_API_KEY` | Optional | REST API for admin metadata sync only |

If playback variables are missing, `GET /api/academy/v1/me/lessons/:id/playback` returns `503` with code `bunny_unavailable` — the rest of the backend keeps running.

## Mapping lessons to videos

In Payload admin → **Lessons** → **Bunny Stream**:

1. Set **bunnyVideoId** to the Bunny video GUID
2. Optionally set **bunnyLibraryId** if the lesson uses a non-default library
3. **videoConfigurationStatus** updates automatically when a reference is saved
4. Run **POST** `/api/academy/v1/admin/lessons/:id/bunny-sync` (owner/admin session) to verify existence/duration when `BUNNY_API_KEY` is set

## Testing authorized playback

1. Configure env vars above
2. Ensure the video is **finished processing** in Bunny
3. Grant a test student enrollment to the course
4. As the student, call:

   `GET /api/academy/v1/me/lessons/{lessonId}/playback`

   with the `seham-student-token` session cookie
5. Load the returned `embedUrl` in an iframe on an **allowed domain**

## Credential rotation

1. Generate a new token authentication key in Bunny (or rotate API key)
2. Update `backend/.env` on the server
3. Redeploy/restart the Node process (env is cached at startup)
4. Old embed tokens expire naturally at their `expires` timestamp; no DB migration required

## Troubleshooting

| Symptom | Likely cause |
|---------|----------------|
| `bunny_unavailable` | Missing `BUNNY_LIBRARY_ID` or `BUNNY_TOKEN_AUTH_KEY` |
| `video_unconfigured` | Lesson missing `bunnyVideoId` |
| Player 403 / invalid token | Wrong signing key, clock skew, or expired `expires` |
| Player blocked on domain | Domain not allowlisted in Bunny |
| Sync returns 503 | `BUNNY_API_KEY` not set |

Do not paste signing keys or full signed URLs into support tickets or logs.