# Registration catalog — site slugs

| User-facing service | `serviceKind` | Slug | Studio source |
| --- | --- | --- | --- |
| Online course (Lady Style) | `online_course` | `bachata-lady-style` | `checkout.html`, `online-course.html` body attr |
| In-person studio course | `studio_offering` | `bachata-lady-style-in-person` | `register.html` |
| Self development | `studio_offering` | `self-development` | `self-training.html` |
| Private lesson (single) | `private_lesson_offering` | `lady-style-single` | `coaching.html` |
| Private pack (5) | `private_lesson_offering` | `lady-style-pack-5` | `coaching.html` |
| Private pack (10) | `private_lesson_offering` | `lady-style-pack-10` | `coaching.html` |

Local seed (idempotent, non-production):

```bash
cd backend
npm run seed:registration-catalog
```

Requires local `DATABASE_URL` (see `docs/LOCAL_DEVELOPMENT_DATABASE.md`) unless `ALLOW_REMOTE_DATABASE_OPS=true`.

For online course registration flags, run `npm run seed:catalog` first (creates `bachata-lady-style`), then `npm run seed:registration-catalog`.