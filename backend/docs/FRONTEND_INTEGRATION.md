# Frontend integration strategy (Phase 02 — design only)

The approved static site remains in `seham-studio/` on Vercel. **No visual changes** in this phase.

## Preferred production shape

| Host | Role |
|------|------|
| `sehamlatino.com` (or `www`) | Static marketing + student UI |
| `api.sehamlatino.com` | Payload + academy APIs |
| `api.sehamlatino.com/admin` | Seham Academy OS (Payload admin) |

## Alternative: same-origin proxy

Vercel (or CDN) can proxy `/api/*` to the backend origin so cookies use one site. Trade-off: simpler cookies, tighter coupling of deploy pipelines.

## Implications

| Concern | Approach |
|---------|----------|
| **CORS** | `FRONTEND_URL` and `SERVER_URL` in Payload `cors` / `csrf` allowlists |
| **Cookies** | HttpOnly session cookies on API host; `SameSite=Lax` unless cross-site OAuth requires `None` + `Secure` |
| **CSRF** | Payload CSRF tokens for credentialed mutations from the static origin |
| **OAuth (Phase 03)** | Redirect URIs on API host; static site receives tokens via secure redirect flow |
| **Video** | Bunny embed tokens from `/api/academy/v1/...`, never from static HTML |

## API namespace

- Payload core: `/api/users`, `/api/graphql` (no media uploads — catalog covers are static under `public/`)
- Operations: `/api/health`, `/api/ready`
- Academy business (future): `/api/academy/v1/*`

Do not deploy DNS or backend hosting until the client approves (post–Phase 02).