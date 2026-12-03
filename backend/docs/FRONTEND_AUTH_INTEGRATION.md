# Frontend authentication integration (planned — no HTML wiring yet)

The approved static pages remain unchanged in this phase.

## Pages reviewed

| Page | Current UX | Future API |
|------|------------|------------|
| `account.html` | Login/create CTAs, no password fields | `/api/academy/v1/auth/login`, `/api/academy/v1/me` |
| `register.html` | **In-person Haifa waitlist** (mailto) | Keep as in-person flow — **separate** from online student register |
| `library.html` | Placeholder copy | `/api/academy/v1/me` + enrollments (Phase 05) |
| `lesson.html` | Preview lock | Playback API (Phase 06) |
| `checkout.html` | Static prices | Checkout API (Phase 07) |

## New online student registration UI (future)

When approved, add a **new** page or modal (not replacing `register.html`) that POSTs:

```http
POST /api/academy/v1/auth/register
Content-Type: application/json
```

## Session model

- HttpOnly cookie: `seham-student-token` (Payload-generated JWT).
- Do **not** use `localStorage` for tokens.
- All academy calls: `fetch(..., { credentials: 'include' })`.
- API host must match `FRONTEND_URL` CORS allow-list (or same-origin proxy).

## Google sign-in

```http
GET /api/academy/v1/auth/google
```

Redirects to Google when configured; **503** when `GOOGLE_CLIENT_*` is missing.

Callback redirects to `{FRONTEND_URL}/account.html` with session cookie set.

Account linking: Google will not silently attach to an existing email/password student.
Sign in with email/password first, then start Google while that session is active to link
`googleSubject` securely. Google student OAuth never creates or elevates CMS admin users.

## Logout

```http
POST /api/academy/v1/auth/logout
```

## Error states

| Code | Meaning |
|------|---------|
| 401 | Not authenticated / bad credentials |
| 403 | Suspended account or forbidden origin |
| 409 | Duplicate email or OAuth linking conflict |
| 429 | Rate limited |
| 503 | Google OAuth unavailable |