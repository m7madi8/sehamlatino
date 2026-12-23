"""Sync Arabic and English sl-menu nav blocks across studio HTML pages."""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

CANONICAL_NAV_AR = """    <nav class="sl-menu__nav" aria-label="التنقل">
      <a class="sl-menu__link" href="index.html#home"><span>الرئيسية</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-8h6v8"/></svg></a>
      <a class="sl-menu__link" href="online-course.html"><span>دورة الباتشاتا</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 18l9 5 9-5"/></svg></a>
      <a class="sl-menu__link" href="about.html"><span>قصتي</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M4 21c0-9 16-9 16 0"/></svg></a>
      <a class="sl-menu__link" href="classes.html"><span>دروس الوجاهي</span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5M17 3v5M3 11h18"/></svg></a>
      <a class="sl-menu__link" href="coaching.html"><span>دروس الأونلاين</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v10H4z"/><path d="M8 20h8"/><path d="M12 16v4"/></svg></a>
      <a class="sl-menu__link" href="classes-couples.html"><span>رقص الأزواج</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M4 21v-1a5 5 0 0 1 5-5h0"/><path d="M15 15a5 5 0 0 1 5 5v1"/></svg></a>
      <a class="sl-menu__link" href="self-training.html"><span>التنمية الذاتية</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21S3 15 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 12-9 12Z"/></svg></a>
      <a class="sl-menu__link" href="index.html#gift"><span>الهدايا</span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8V21"/><path d="M3 12h18"/><path d="M8 8c0-2 2-3 4-3s4 1 4 3"/></svg></a>
    </nav>"""

CANONICAL_NAV_EN = """    <nav class="sl-menu__nav" aria-label="Navigation">
      <a class="sl-menu__link" href="index.html#home"><span>Home</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-8h6v8"/></svg></a>
      <a class="sl-menu__link" href="online-course.html"><span>Bachata course</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 18l9 5 9-5"/></svg></a>
      <a class="sl-menu__link" href="about.html"><span>My story</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M4 21c0-9 16-9 16 0"/></svg></a>
      <a class="sl-menu__link" href="classes.html"><span>In-person classes</span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5M17 3v5M3 11h18"/></svg></a>
      <a class="sl-menu__link" href="coaching.html"><span>Online lessons</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v10H4z"/><path d="M8 20h8"/><path d="M12 16v4"/></svg></a>
      <a class="sl-menu__link" href="classes-couples.html"><span>Couples dance</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M4 21v-1a5 5 0 0 1 5-5h0"/><path d="M15 15a5 5 0 0 1 5 5v1"/></svg></a>
      <a class="sl-menu__link" href="self-training.html"><span>Self development</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21S3 15 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 12-9 12Z"/></svg></a>
      <a class="sl-menu__link" href="index.html#gift"><span>Gifts</span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8V21"/><path d="M3 12h18"/><path d="M8 8c0-2 2-3 4-3s4 1 4 3"/></svg></a>
    </nav>"""

PAGE_CURRENT_HREF: dict[str, str] = {
    "classes.html": "classes.html",
    "classes-individual.html": "classes.html",
    "classes-groups.html": "classes.html",
    "classes-couples.html": "classes-couples.html",
    "coaching.html": "coaching.html",
    "online-course.html": "online-course.html",
    "about.html": "about.html",
    "self-training.html": "self-training.html",
    "gift.html": "index.html#gift",
}

CURRENT_HREF_RE = re.compile(
    r'<a class="sl-menu__link[^"]*"[^>]*href="([^"]+)"[^>]*aria-current="page"'
)
CURRENT_HREF_RE_ALT = re.compile(
    r'<a class="sl-menu__link[^"]*"[^>]*aria-current="page"[^>]*href="([^"]+)"'
)


def current_hrefs(old_nav: str, filename: str) -> set[str]:
    hrefs = set(CURRENT_HREF_RE.findall(old_nav))
    hrefs.update(CURRENT_HREF_RE_ALT.findall(old_nav))
    mapped = PAGE_CURRENT_HREF.get(filename)
    if mapped:
        hrefs.add(mapped)
    return hrefs


def apply_current(nav: str, hrefs: set[str]) -> str:
    out = nav
    for href in hrefs:
        needle = f'href="{href}"'
        if needle in out and f'{needle} aria-current="page"' not in out:
            out = out.replace(needle, f'{needle} aria-current="page"', 1)
    return out


def sync_nav(pattern: re.Pattern[str], canonical: str, paths: list[Path]) -> list[str]:
    updated: list[str] = []
    for path in paths:
        raw = path.read_text(encoding="utf-8")
        match = pattern.search(raw)
        if not match:
            continue
        hrefs = current_hrefs(match.group(0), path.name)
        new_nav = apply_current(canonical, hrefs)
        if new_nav == match.group(0):
            continue
        raw = pattern.sub(new_nav, raw, count=1)
        path.write_text(raw, encoding="utf-8", newline="\r\n")
        updated.append(str(path.relative_to(ROOT)))
    return updated


def main() -> None:
    ar_re = re.compile(
        r'<nav class="sl-menu__nav" aria-label="التنقل">.*?</nav>',
        re.DOTALL,
    )
    en_re = re.compile(
        r'<nav class="sl-menu__nav" aria-label="Navigation">.*?</nav>',
        re.DOTALL,
    )
    ar_paths = sorted(ROOT.glob("*.html"))
    en_paths = sorted((ROOT / "en").glob("*.html"))

    ar_updated = sync_nav(ar_re, CANONICAL_NAV_AR, ar_paths)
    en_updated = sync_nav(en_re, CANONICAL_NAV_EN, en_paths)

    print(f"Arabic nav updated: {len(ar_updated)}")
    for name in ar_updated:
        print(f"  - {name}")
    print(f"English nav updated: {len(en_updated)}")
    for name in en_updated:
        print(f"  - {name}")


if __name__ == "__main__":
    main()