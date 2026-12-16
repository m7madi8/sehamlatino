# Static marketing assets (no object storage)

Course and gift cover images for the academy catalog are **not uploaded** through Payload or Academy OS.

- **Site sections and backgrounds:** files under `backend/public/` (synced at build via `studio:sync-public`).
- **Catalog course covers:** resolved in `src/lib/static-marketing-assets.ts` (default: `/img/course/course-hero-burgundy.png`).
- **Lesson video:** Bunny Stream only (`bunnyVideoId` on lessons).

To add a dedicated cover for a course slug, extend `COURSE_COVER_BY_SLUG` and place the file under `public/img/course/`.

**Phase B (deferred):** optional migration to drop unused `media` table and `*_cover_image_id` columns in PostgreSQL when approved.