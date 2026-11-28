# SEHAM Academy OS — Product Redesign Report

**Date:** 2026-11-28  
**Scope:** Administrative product experience (`/os`, aligned Payload `/admin` styling). Public `seham-studio/` untouched.

---

## 1. Audit summary

| Layer | Finding |
|-------|---------|
| **Shell** | Prior layout: full-height grid, dark sidebar, scattered topbar (email, logout, menu). |
| **Dashboard** | Repeated KPI cards + full integration list on home. |
| **Navigation** | Text-only links; integrations in primary nav. |
| **Typography** | System UI stack; conventional admin hierarchy. |
| **Design tokens** | Burgundy-forward; bordered cards. |
| **Backend** | Unchanged — Payload 3.94.2, same routes, actions, metrics queries. |

---

## 2. Design system

**Central file:** `backend/src/academy-os/design/os-design-system.css`

- Warm luminous palette (`#F5F4F2` background, white surfaces, burgundy accent only).
- Radius scale (10px → 28px, pill).
- Soft shadow recipe (no heavy borders).
- IBM Plex Sans Arabic (Google Fonts) for Arabic-first UI.
- Reusable primitives: `os-rail`, `os-metric`, `os-bento`, `os-panel`, `os-timeline`, `os-attention`, `os-settings-tile`, table and form patterns.

**Iconography:** `lucide-react` (outline, 18px nav).

---

## 3. Application shell

**Component:** `OsShell.tsx` (client)

- **Inset floating sidebar** (white surface, large radius, shadow) — not full-height burgundy wall.
- **Icon + label** navigation with soft active state (`--os-accent-soft`).
- **Collapsed rail** (~76px) with persisted preference.
- **Mobile drawer** + backdrop.
- **Account menu** at rail footer: avatar initials, locale, settings, technical admin link, logout.
- **Minimal toolbar:** mobile menu + page title only (no permanent email).

Removed from primary chrome: `Sidebar.tsx`, `Topbar.tsx`, `SidebarToggle.tsx` (superseded; files remain but unused).

---

## 4. Dashboard recomposition

**Component:** `DashboardHome.tsx`

| Zone | Behavior |
|------|----------|
| Welcome | Date, personalized greeting, single primary action (grant access). |
| Bento metrics | Students, revenue (hero width), pending orders, courses, enrollments — varied grid spans. |
| Financial | Multi-currency breakdown only when data exists; calm **payments setup** state when gateway unconfigured (no fake totals). |
| Attention | Warm “بانتظار مراجعتك” strip for pending orders only. |
| Integration warnings | Only actionable items (payment, Bunny) — not full tech list. |
| Activity | Timeline UI for enrollments + audit log; link to full activity. |

Removed from dashboard: full PostgreSQL/Bunny/OAuth inventory.

---

## 5. Settings experience

- **Category tiles:** Academy vs Integrations (`SettingsSectionNav`).
- **`IntegrationsPanel`** — human states: متصل / يحتاج إلى إعداد / يحتاج إلى مراجعة.
- **`/os/integrations`** → redirect to `/os/settings?section=integrations` (bookmark preserved).

---

## 6. Shared UI updates

- `PageHeading` → `os-page-intro` layout.
- Students list: initials avatars, `os-panel` filters.
- Global table/button/field styles via design system (all list pages inherit automatically).

---

## 7. Payload `/admin` alignment

`custom.scss` updated to warm surfaces, rounded login form/nav, IBM Plex Sans Arabic, shared burgundy accent — consistent with OS without patching `node_modules`.

Existing custom Logo/Icon/LoginWelcome/DashboardNote retained.

---

## 8. Files created / modified (high level)

**New:**  
`design/os-design-system.css`, `shell/OsShell.tsx`, `shell/AccountMenu.tsx`, `dashboard/DashboardHome.tsx`, `settings/*`, `lib/integration-labels.ts`, `lib/initials.ts`

**Modified:**  
`academy-os.css`, `navigation.ts`, `messages.ts`, console `layout.tsx`, `page.tsx` (dashboard), `settings/page.tsx`, `integrations/page.tsx`, `students/page.tsx`, `(payload)/custom.scss`, `package.json` (+ `lucide-react`), E2E spec adjustments.

---

## 9. Functional preservation

- No schema or migration changes.
- Same `loadOverviewMetrics` queries (+ existing fields).
- All `/os` routes and workflows retained; integrations accessible via settings.
- Auth/session unchanged (`requireAdminSession`, OS login API).

---

## 10. Verification

| Check | Result |
|-------|--------|
| `npm run typecheck` | Pass |
| `npm run build` | Pass |
| `test:int` (overview) | Pass |
| `test:int` (full suite) | Not re-run this pass (prior 48/48) |
| `test:e2e` | Not run (port conflict in environment) |
| Multi-breakpoint visual QA | Manual dev spot-check recommended at 1920/1440/1280/1024/768/390 |

---

## 11. Remaining limitations

1. **Per-page bespoke layouts** — editors (course/lesson) and commerce detail pages still use functional forms; they benefit from global tokens but not custom bento layouts.
2. **macOS-style full settings taxonomy** (فيديوهات، البريد، …) — partially represented via integrations + academy globals; dedicated sub-routes not added to avoid fake empty screens.
3. **Global search / notifications** — not implemented (no backend feed).
4. **Payload collection UI** — English labels remain; native nav structure unchanged.
5. **Deprecated shell files** — `Sidebar.tsx`, `Topbar.tsx`, `SidebarToggle.tsx` can be deleted in a follow-up cleanup.

---

## 12. Design intent

The product should read as **calm, warm, editorial software** — Apple-like spacing and softness, burgundy as accent, intelligence through hierarchy (bento + timelines), not template KPI grids.

**SEHAM Academy OS — designed around the academy, not the technology.**