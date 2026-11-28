# Transactional email setup (Phase 11)

## Architecture

- Central `transactional-email.ts` with `enqueueNotification` → `notification-outbox` collection.
- Idempotency via unique `eventReference`.
- Provider boundary: `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM` in environment.
- Without credentials, status is `not_configured` — the backend does not claim delivery.

## Templates

Bilingual HTML + plain text under `src/email/templates/` using Seham brand colors.

## Operations

Academy OS `/os/gifts` includes a communications table (queued / sent / failed / not_configured).