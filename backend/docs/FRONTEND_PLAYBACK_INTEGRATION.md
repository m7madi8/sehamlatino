# Frontend playback integration contract (Phase 06+)

**Scope:** Backend contract only. The approved static learning studio (`seham-studio/lesson.html`, `seham-studio/en/lesson.html`, `seham-studio/js/studio.js`) is **not** modified in Phase 06.

## Flow

1. Student opens an owned course from **My Library** (future API wiring).
2. Student selects one lesson (single active player — do not preload all lessons).
3. Frontend calls the protected playback endpoint with credentials (`fetch`, `credentials: 'include'`).
4. Backend validates student session + enrollment + lesson video configuration.
5. Frontend receives a short-lived Bunny **embed URL** and mounts the official iframe player.
6. Before playback data arrives, show the existing loading / locked UI patterns.
7. On expiry during long lessons, re-request playback (same endpoint) — **no polling on player events**.

## Endpoint

```
GET /api/academy/v1/me/lessons/:id/playback
```

- **Auth:** `seham-student-token` HTTP-only cookie (student session)
- **Dynamic:** never statically generated; responses must not be CDN-cached

### Success `200`

```json
{
  "lessonId": 1,
  "provider": "bunny",
  "embedUrl": "https://player.mediadelivery.net/embed/{libraryId}/{videoId}?token=…&expires=…",
  "expiresAt": "2026-11-28T18:00:00.000Z",
  "refreshable": true
}
```

### Error examples

| Status | `code` | Meaning |
|--------|--------|---------|
| 401 | — | Not logged in as student |
| 403 | `enrollment_inactive`, etc. | No entitlement |
| 403 | — | Suspended account |
| 503 | `video_unconfigured` | Lesson has no Bunny reference |
| 503 | `bunny_unavailable` | Server signing not configured |

Frontend must not infer ownership from catalog data; only this endpoint (or future progress APIs) gates video.

## Player initialization

```html
<iframe
  src="{embedUrl}"
  loading="lazy"
  allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
  allowfullscreen
></iframe>
```

- Load **one** iframe when the lesson is selected; destroy or hide when switching lessons.
- Do not embed unsigned `mediadelivery.net` URLs from lesson JSON.
- Do not store `embedUrl` in `localStorage` or share it between users.

## Token refresh

- `refreshable: true` indicates the client may call the endpoint again before `expiresAt` if playback fails or the lesson outlives the token.
- Each refresh re-runs entitlement checks; revoked enrollments receive 403 on new requests.
- Already-playing embeds may continue until Bunny token expiry — revocation does not guarantee mid-play kill.

## Lesson detail API (existing)

`GET /api/academy/v1/me/lessons/:id` returns metadata with **no** `bunnyVideoId`. `playable` mirrors asset readiness (`videoConfigured`) and does **not** grant a stream URL — signed embeds come only from the playback route after enrollment checks.

## Security

- Use `credentials: 'include'` and the academy API origin.
- Handle 401 → redirect to student login.
- Handle 403 → show locked state (match current lesson preview UX).
- Never log full `embedUrl` in client analytics.

## Future (out of Phase 06)

- Watch progress persistence (throttled, not per `timeupdate`)
- Public preview lessons (`previewAllowed`) remain separate from paid embed auth