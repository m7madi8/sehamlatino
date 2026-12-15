# Staging Hyp — environment checklist (no secrets)

Copy to your secrets manager / Vercel env UI. **Do not commit filled values.**

## Required variables

| Variable | Purpose |
|----------|---------|
| `APP_ENV` | `staging` (or `production` only when intentional) |
| `PAYMENT_PROVIDER` | `hyp` |
| `HYP_PAYMENTS_ENABLED` | `true` |
| `HYP_TERMINAL_ID` | Hyp Masof; **test** terminals typically `00100…` |
| `HYP_API_KEY` | Hyp Pay API key |
| `HYP_API_PASSP` | Hyp Pay passphrase |
| `HYP_RETURN_URL` | `{SERVER_URL}/api/academy/v1/payment/hyp/return` |
| `HYP_ENVIRONMENT` | `test` for staging smoke |
| `SERVER_URL` | Public API base (browser or server) |
| `FRONTEND_URL` | Student-facing site origin |
| `TRUSTED_ORIGINS` | Comma list including `FRONTEND_URL` and www alias if used |
| `DATABASE_URL` / `DATABASE_URI` | Staging Postgres |
| `PAYLOAD_SECRET` | ≥32 chars |

## Optional but recommended

| Variable | Purpose |
|----------|---------|
| `HYP_PAGE_LANG` | Hyp hosted page language |
| `SEHAM_DEPLOYMENT_MODE` | `staging` — aligns payment guards |
| `COOKIE_DOMAIN` | Only if sharing cookies across subdomains |

## Hyp merchant portal (your action)

- [ ] Success / return URL matches `HYP_RETURN_URL` exactly (HTTPS, path included).
- [ ] Terminal matches `HYP_TERMINAL_ID`.
- [ ] Test mode / test terminal for staging smoke.

## Vercel / hosting (your action)

- [ ] `/api/*` rewrites to backend before static fallback.
- [ ] Staging env vars set for **Preview** or dedicated Staging project.
- [ ] `FRONTEND_URL` matches the URL students open in the browser.

## Verify locally before deploy

```bash
cd backend
npm run ops:verify-hyp-staging-env
```

Reads `.env` only on the machine where you run it; output omits secret values.