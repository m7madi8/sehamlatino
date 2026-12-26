/**
 * Unifies registration / application CTAs → unified modal (data-seham-registration-open).
 */
(function (global) {
  "use strict";

  var CATALOG = {
    onlineLadyStyle: {
      kind: "online_course",
      slug: "bachata-lady-style",
      titleAr: "كورس ليدي ستايل أونلاين",
      titleEn: "Lady Style online course",
    },
    inPersonLadyStyle: {
      kind: "studio_offering",
      slug: "bachata-lady-style-in-person",
      titleAr: "دورة ليدي ستايل — وجاهي حيفا",
      titleEn: "Lady Style in-person — Haifa",
    },
    selfDevelopment: {
      kind: "studio_offering",
      slug: "self-development",
      titleAr: "التنمية الذاتية",
      titleEn: "Self-development",
    },
    coachingSingle: {
      kind: "private_lesson_offering",
      slug: "lady-style-single",
      titleAr: "درس ليدي ستايل — درس واحد",
      titleEn: "Lady Style — single lesson",
    },
  };

  function isEn() {
    return (document.documentElement.lang || "ar").toLowerCase().startsWith("en");
  }

  function pickTitle(entry) {
    if (!entry) return "";
    return isEn() ? entry.titleEn : entry.titleAr;
  }

  function pathnameOf(href) {
    if (!href || href.charAt(0) === "#") return "";
    try {
      return new URL(href, location.href).pathname || "";
    } catch (_) {
      return "";
    }
  }

  function onlineCourseSlug(link) {
    var explicit = link && link.getAttribute("data-seham-course-slug");
    if (explicit) return explicit;
    var bodySlug = document.body && document.body.getAttribute("data-seham-course-slug");
    if (bodySlug) return bodySlug;
    return CATALOG.onlineLadyStyle.slug;
  }

  function pageContext() {
    var body = document.body;
    var kind = body.getAttribute("data-seham-registration-service-kind");
    var slug = body.getAttribute("data-seham-registration-service-slug");
    var title = body.getAttribute("data-seham-registration-service-title");
    if (kind && slug) {
      return { kind: kind, slug: slug, title: title || slug };
    }

    var path = (location.pathname || "").toLowerCase();
    if (path.indexOf("self-training") !== -1) {
      var sd = CATALOG.selfDevelopment;
      return { kind: sd.kind, slug: sd.slug, title: pickTitle(sd) };
    }
    if (path.indexOf("coaching") !== -1) {
      var c = CATALOG.coachingSingle;
      return { kind: c.kind, slug: c.slug, title: pickTitle(c) };
    }
    if (path.indexOf("register") !== -1 || path.indexOf("classes") !== -1) {
      var ip = CATALOG.inPersonLadyStyle;
      return { kind: ip.kind, slug: ip.slug, title: pickTitle(ip) };
    }
    var on = CATALOG.onlineLadyStyle;
    return { kind: on.kind, slug: on.slug, title: pickTitle(on) };
  }

  function shouldSkipLink(link) {
    if (!link || link.hasAttribute("data-seham-registration-skip")) return true;
    if (link.classList.contains("language")) return true;
    if (link.closest("footer") && link.textContent && /register\s*&/i.test(link.textContent)) {
      return true;
    }
    var href = (link.getAttribute("href") || "").trim();
    if (/^mailto:|^tel:|^javascript:/i.test(href)) return true;
    return false;
  }

  function markPackagePickerTrigger(el) {
    if (!el || shouldSkipLink(el)) return;
    if (isHeaderAuthCta(el)) return;
    if (isDirectCoursePurchaseLink(el) || el.hasAttribute("data-seham-course-purchase")) return;
    var picker = el.getAttribute("data-registration-package-picker") || "lady-style";
    el.setAttribute("data-seham-registration-open", "");
    el.setAttribute("data-registration-package-picker", picker);
    if (picker === "lady-style") {
      el.setAttribute("data-service-kind", "private_lesson_offering");
    } else if (picker === "in-person-lady") {
      el.setAttribute("data-service-kind", "studio_offering");
    }
    el.setAttribute("aria-haspopup", "dialog");
    el.setAttribute("aria-controls", "seham-registration-modal");
    if (el.classList.contains("is-display")) {
      el.classList.remove("is-display");
      el.removeAttribute("aria-disabled");
      if (el.getAttribute("role") === "button" || el.classList.contains("btn")) {
        el.tabIndex = 0;
      }
    }
  }

  function isHeaderAuthCta(el) {
    return Boolean(el && el.classList && el.classList.contains("head-cta"));
  }

  function clearHeaderAuthCta(el) {
    if (!isHeaderAuthCta(el)) return;
    el.removeAttribute("data-seham-registration-open");
    el.removeAttribute("data-registration-package-picker");
    el.removeAttribute("data-service-kind");
    el.removeAttribute("data-service-slug");
    el.removeAttribute("data-service-title");
    el.removeAttribute("aria-haspopup");
    el.removeAttribute("aria-controls");
    if (el.getAttribute("role") === "button" && el.tagName === "A") {
      el.removeAttribute("role");
    }
  }

  /** Academy catalog course → Hyp checkout (not unified registration form). */
  function isDirectCoursePurchaseLink(link) {
    if (!link || shouldSkipLink(link)) return false;
    var href = link.getAttribute("href") || "";
    var path = pathnameOf(href);
    if (!/\/checkout\.html$/i.test(path)) return false;
    if (link.classList.contains("btn--library")) return false;
    if (link.closest("[data-mlib-owned]")) return false;
    return true;
  }

  function clearDirectCoursePurchaseCta(el) {
    if (!el) return;
    el.removeAttribute("data-seham-registration-open");
    el.removeAttribute("data-registration-package-picker");
    el.removeAttribute("data-service-kind");
    el.removeAttribute("data-service-slug");
    el.removeAttribute("data-service-title");
    el.removeAttribute("aria-haspopup");
    el.removeAttribute("aria-controls");
    if (el.getAttribute("role") === "button" && el.tagName === "A") {
      el.removeAttribute("role");
    }
    el.setAttribute("data-seham-course-purchase", "");
    var slug = onlineCourseSlug(el);
    if (slug) el.setAttribute("data-seham-course-slug", slug);
  }

  function markOpenTrigger(el, ctx) {
    if (!el || shouldSkipLink(el)) return;
    if (isHeaderAuthCta(el)) return;
    if (isDirectCoursePurchaseLink(el) || el.hasAttribute("data-seham-course-purchase")) return;
    if (el.hasAttribute("data-registration-package-picker")) {
      markPackagePickerTrigger(el);
      return;
    }
    var kind = el.getAttribute("data-service-kind") || (ctx && ctx.kind) || "";
    var slug = el.getAttribute("data-service-slug") || (ctx && ctx.slug) || "";
    var title = el.getAttribute("data-service-title") || (ctx && ctx.title) || "";
    if (!kind || !slug) return;

    el.setAttribute("data-seham-registration-open", "");
    el.setAttribute("data-service-kind", kind);
    el.setAttribute("data-service-slug", slug);
    if (title) el.setAttribute("data-service-title", title);
    el.setAttribute("aria-haspopup", "dialog");
    el.setAttribute("aria-controls", "seham-registration-modal");

    if (el.tagName === "A") {
      el.setAttribute("href", "#seham-registration");
      el.setAttribute("role", "button");
    }
    if (el.classList.contains("is-display")) {
      el.classList.remove("is-display");
      el.removeAttribute("aria-disabled");
      if (el.getAttribute("role") === "button" || el.classList.contains("btn")) {
        el.tabIndex = 0;
      }
    }
  }

  function decorateAll() {
    var ctx = pageContext();
    var online = {
      kind: CATALOG.onlineLadyStyle.kind,
      slug: CATALOG.onlineLadyStyle.slug,
      title: pickTitle(CATALOG.onlineLadyStyle),
    };

    document.querySelectorAll("a[href]").forEach(function (link) {
      if (shouldSkipLink(link)) return;
      if (isDirectCoursePurchaseLink(link)) {
        clearDirectCoursePurchaseCta(link);
        return;
      }
      if (/\/register\.html$/i.test(pathnameOf(link.getAttribute("href") || ""))) {
        var ip = CATALOG.inPersonLadyStyle;
        markOpenTrigger(link, { kind: ip.kind, slug: ip.slug, title: pickTitle(ip) });
        return;
      }
    });

    document.querySelectorAll(".head-cta").forEach(clearHeaderAuthCta);

    document.querySelectorAll(".sl-menu__cta").forEach(function (el) {
      if (shouldSkipLink(el)) return;
      if (isDirectCoursePurchaseLink(el)) {
        clearDirectCoursePurchaseCta(el);
        return;
      }
    });

    document.querySelectorAll('a[href="#form"], a.btn[href="#form"]').forEach(function (el) {
      markOpenTrigger(el, ctx);
    });

    document.querySelectorAll(".coach-packages-register, .lsp-packages-register, [data-registration-package-picker]").forEach(function (el) {
      markPackagePickerTrigger(el);
    });

    var pathNow = (location.pathname || "").toLowerCase();
    if (pathNow.indexOf("coaching") !== -1) {
      document.querySelectorAll(".registration-modal-cta, a[href='#form'], a.btn[href='#form']").forEach(function (el) {
        if (shouldSkipLink(el)) return;
        markPackagePickerTrigger(el);
      });
    }

    document.querySelectorAll(".btn.is-display, .whatsapp-submit-btn.is-display").forEach(function (el) {
      if (el.classList.contains("coach-packages-register") || el.classList.contains("lsp-packages-register")) return;
      if (el.hasAttribute("data-seham-registration-open")) return;
      markOpenTrigger(el, ctx);
    });

    document.querySelectorAll(".registration-modal-cta").forEach(function (el) {
      markOpenTrigger(el, ctx);
    });

    document
      .querySelectorAll('a.academy-btn--solid[href*="checkout"], a.course-cta[href*="checkout"]')
      .forEach(clearDirectCoursePurchaseCta);
  }

  function boot() {
    decorateAll();
    document.addEventListener("DOMContentLoaded", decorateAll);
  }

  global.SehamRegistrationCta = { decorateAll: decorateAll, pageContext: pageContext };
  boot();
})(window);