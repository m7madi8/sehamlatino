# Seham Academy OS — Administrator Guide

## What this is

**Academy OS** (`/os`) is Seham Latino’s branded operations console. It reuses the existing Payload admin session (`seham-admin-token`) and PostgreSQL data. Advanced collection editing remains in native Payload at `/admin`.

## Sign in

1. Open `/os/login`.
2. Enter the **academy staff password** — no email is required in the console form.
3. The server signs in only `ACADEMY_OS_LOGIN_EMAIL`. A browser-supplied email is ignored. If that variable is unset, sign-in is refused. There is no fallback to the trial account.
4. The same account is the only one accepted by `/admin` and Payload staff APIs outside the automated test process. Student accounts, including Google sign-in, stay on the student collection and cannot open the console.
5. The staff password is entered in an interactive terminal when `scripts/ensure-os-staff.mts` runs. It is not stored in the repository, `.env`, or logs.

## Navigation

| Route | Purpose |
|-------|---------|
| `/os` | Overview KPIs, verified revenue by currency, integrations snapshot, recent audit |
| `/os/students` | Search/filter students; open profiles |
| `/os/courses` | Course directory; readiness flags; link to Payload editor |
| `/os/lessons` | Lesson list, video configuration status |
| `/os/enrollments` | Manual grant/revoke (privileged staff only) |
| `/os/orders` | Read-only order inspection |
| `/os/payments` | Payment records (no live gateway) |
| `/os/refunds` | Refund history (read-only) |
| `/os/reports` | Verified revenue per currency (not combined) |
| `/os/integrations` | Environment configuration signals — no secrets |
| `/os/settings` | Academy global (edit in Payload) |
| `/os/admins` | Owner/admin directory |
| `/os/activity` | Security audit log (sanitized) |

## Language

Arabic is default (RTL). Use the top-bar control to switch English (LTR). Preference is stored in `aos-locale` cookie.

## Common workflows

### Grant course access

1. Go to **Enrollments**.
2. Select student + course → **Confirm**.
3. Only **manual** source is enabled in this phase.

### Suspend a student

1. Open **Students** → student profile.
2. **Suspend account** / **Reactivate** (audit logged).

### Edit catalog copy or prices

Use **Open in Payload** on courses/lessons or open `/admin` for full Lexical fields and media.

## What is not available yet

- Live payment checkout and provider refunds
- Gift commerce
- Lesson progress tracking in OS UI
- Fictional revenue or manual “mark paid” in OS

## Security notes

- OS visibility is not authorization — all mutations go through Payload access + hooks.
- Financial orders are not editable from Academy OS.
- Integration page never shows API keys or connection strings.