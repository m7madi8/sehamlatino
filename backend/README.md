# Seham Academy OS — backend

**Payload CMS 3** + **Next.js 16** + **PostgreSQL** for the Seham Latino digital academy.

The public marketing site lives in `../seham-studio/` and is **not** modified by this application.

## Quick start

See [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) for Windows/PowerShell commands.

## API surface (Phase 02)

| Route | Purpose |
|-------|---------|
| `/admin` | Payload administration |
| `/api/health` | Process liveness |
| `/api/ready` | PostgreSQL readiness |
| `/api/academy/v1` | Academy API namespace info |
| `/api/*` | Payload REST (collections) |

## Documentation

- [Development workflow](./docs/DEVELOPMENT.md)
- [Frontend integration (strategy)](./docs/FRONTEND_INTEGRATION.md)
- [Operations & backups](./docs/OPERATIONS.md)
- [Migrations](./src/migrations/README.md)

## Phase status

- **Phase 02:** Foundation (this stack) — complete when runtime verification passes.
- **Phase 03:** Student authentication, sessions, RBAC — next.