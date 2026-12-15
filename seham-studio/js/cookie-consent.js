/**
 * Seham Latino — first-party cookie consent.
 * Audit (Dec 2026): no Google Analytics, Meta Pixel, GTM, Hotjar, or ad pixels in studio.
 * Essential: Google OAuth / student session (HttpOnly), CSRF, checkout, Bunny Stream, Payload.
 * Optional categories are gated; vendor list is empty until a tracker is actually added.
 */
(() => {
  const POLICY_VERSION = 1;
  const STORAGE_KEY = "seham-consent-v1";
  const COOKIE_NAME = "seham_cc";
  const EVENT = "seham:consent";
  const CATEGORIES = ["essential", "analytics", "marketing", "functional"];

  /**
   * Register third-party scripts here when they exist.
   * Never add a tracker that is not in the codebase.
   * @type {Record<string, Array<{ id: string, src: string }>>}
   */
  const VENDORS = {
    analytics: [],
    marketing: [],
    functional: [],
  };

  const COPY = {
    ar: {
      kicker: "ملفات الارتباط",
      title: "تجربتكِ، اختياركِ",
      body: "نستخدم ملفات تعريف الارتباط لتحسين تجربتك، وفهم كيفية استخدام الموقع، وتطوير خدماتنا. أنت من يقرر ما يناسبك.",
      accept: "قبول الكل",
      essential: "الضرورية فقط",
      customize: "تخصيص",
      back: "رجوع",
      prefsTitle: "تفضيلاتكِ",
      save: "حفظ تفضيلاتي",
      footer: "ملفات الارتباط",
      privacy: "سياسة الخصوصية",
      note: "الكوكيز الضرورية للدخول والدفع والفيديو تعمل دائماً. لا نحمّل أدوات تتبّع غير موجودة في الموقع.",
      cats: {
        essential: {
          title: "الكوكيز الضرورية",
          desc: "تشغيل الموقع، تسجيل الدخول عبر Google، أمان الجلسة، إتمام الشراء، وتشغيل دروس الفيديو. لا يمكن إيقافها.",
          lock: "دائماً مفعّلة",
        },
        analytics: {
          title: "كوكيز التحليل",
          desc: "قياس الزيارات وتحسين التجربة. حالياً لا نستخدم أدوات تحليل خارجية؛ يبقى هذا الخيار جاهزاً إن أُضيفت لاحقاً.",
        },
        marketing: {
          title: "كوكيز التسويق",
          desc: "تتبّع وإعلانات من أطراف ثالثة. غير مستخدمة حالياً في الموقع، ولن تُحمَّل أي أداة قبل موافقتكِ.",
        },
        functional: {
          title: "الكوكيز الوظيفية",
          desc: "تذكّر التفضيلات غير الأساسية وتحسين بعض الوظائف داخل المتصفح.",
        },
      },
    },
    en: {
      kicker: "Cookies",
      title: "Your experience, your choice.",
      body: "We use cookies to keep your experience seamless, understand how our website is used, and improve our services. You decide what you're comfortable sharing.",
      accept: "Accept All",
      essential: "Essential Only",
      customize: "Customize",
      back: "Back",
      prefsTitle: "Your preferences",
      save: "Save My Preferences",
      footer: "Cookie settings",
      privacy: "Privacy policy",
      note: "Essential cookies for sign-in, checkout, and lesson video always run. We do not load tracking tools that are not on this site.",
      cats: {
        essential: {
          title: "Essential cookies",
          desc: "Keep the site working: Google sign-in, session security, checkout, and Bunny lesson playback. Always on.",
          lock: "Always on",
        },
        analytics: {
          title: "Analytics cookies",
          desc: "Help us understand visits and improve the experience. No analytics vendor is active today; this stays off until you allow it.",
        },
        marketing: {
          title: "Marketing cookies",
          desc: "Advertising and tracking pixels, if we ever add them. None are used on this site today.",
        },
        functional: {
          title: "Functional cookies",
          desc: "Remember non-essential preferences and refine in-browser features.",
        },
      },
    },
  };

  function pageLocale() {
    const lang = (document.documentElement.lang || document.body?.lang || "").toLowerCase();
    if (lang.startsWith("en")) return "en";
    if (lang.startsWith("ar")) return "ar";
    const dir = document.documentElement.dir || document.body?.dir || "";
    if (dir === "ltr") return "en";
    return "ar";
  }

  function copy() {
    return COPY[pageLocale()] || COPY.ar;
  }

  function readStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.v !== POLICY_VERSION || typeof data.ts !== "string") return null;
      return {
        v: POLICY_VERSION,
        ts: data.ts,
        essential: true,
        analytics: Boolean(data.analytics),
        marketing: Boolean(data.marketing),
        functional: Boolean(data.functional),
      };
    } catch {
      return null;
    }
  }

  function writeCookie(record) {
    const value = [
      "v" + record.v,
      record.analytics ? "a1" : "a0",
      record.marketing ? "m1" : "m0",
      record.functional ? "f1" : "f0",
    ].join(".");
    document.cookie =
      COOKIE_NAME +
      "=" +
      encodeURIComponent(value) +
      "; Path=/; Max-Age=31536000; SameSite=Lax";
  }

  function persist(partial) {
    const prev = readStore();
    const record = {
      v: POLICY_VERSION,
      ts: new Date().toISOString(),
      essential: true,
      analytics: Boolean(partial.analytics),
      marketing: Boolean(partial.marketing),
      functional: Boolean(partial.functional),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch {
      /* private mode */
    }
    writeCookie(record);
    applyVendors(prev, record);
    document.documentElement.dataset.sehamConsent = "ready";
    window.dispatchEvent(new CustomEvent(EVENT, { detail: record }));
    return record;
  }

  function allowed(category) {
    if (category === "essential") return true;
    const rec = readStore();
    if (!rec) return false;
    return Boolean(rec[category]);
  }

  function syncVendor(category, enable) {
    const list = VENDORS[category] || [];
    list.forEach((vendor) => {
      const existing = document.getElementById(vendor.id);
      if (enable) {
        if (existing || !vendor.src) return;
        const script = document.createElement("script");
        script.id = vendor.id;
        script.src = vendor.src;
        script.async = true;
        script.setAttribute("data-seham-consent", category);
        document.head.appendChild(script);
      } else if (existing) {
        existing.remove();
      }
    });
  }

  function applyVendors(prev, next) {
    ["analytics", "marketing", "functional"].forEach((cat) => {
      const was = Boolean(prev && prev[cat]);
      const now = Boolean(next && next[cat]);
      if (now) syncVendor(cat, true);
      else if (was || document.querySelector('[data-seham-consent="' + cat + '"]')) {
        syncVendor(cat, false);
      }
    });
  }

  function loadWhen(category, fn) {
    if (typeof fn !== "function") return;
    if (allowed(category)) {
      fn();
      return;
    }
    window.addEventListener(EVENT, function onConsent(ev) {
      if (ev.detail && ev.detail[category]) {
        window.removeEventListener(EVENT, onConsent);
        fn();
      }
    });
  }

  window.SehamConsent = {
    version: POLICY_VERSION,
    allowed,
    get: readStore,
    loadWhen,
    open: () => openPanel({ force: true }),
    EVENT,
    CATEGORIES,
  };

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([key, val]) => {
      if (val == null || val === false) return;
      if (key === "className") node.className = val;
      else if (key === "text") node.textContent = val;
      else node.setAttribute(key, val === true ? "" : String(val));
    });
    (children || []).forEach((child) => {
      if (child) node.appendChild(child);
    });
    return node;
  }

  function privacyHref() {
    return pageLocale() === "en" ? "privacy.html" : "privacy.html";
  }

  let root;
  let view = "main";
  let draft = { analytics: false, marketing: false, functional: false };

  function currentDraft() {
    const rec = readStore();
    return {
      analytics: Boolean(rec && rec.analytics),
      marketing: Boolean(rec && rec.marketing),
      functional: Boolean(rec && rec.functional),
    };
  }

  function hidePanel() {
    if (!root) return;
    root.hidden = true;
    root.classList.remove("is-enter");
  }

  function showPanel() {
    if (!root) mount();
    root.hidden = false;
    root.classList.remove("is-enter");
    void root.offsetWidth;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.classList.add("is-enter");
    }
    const focusable = root.querySelector("button");
    if (focusable) focusable.focus({ preventScroll: true });
  }

  function openPanel(opts) {
    view = opts && opts.prefs ? "prefs" : "main";
    draft = currentDraft();
    render();
    showPanel();
  }

  function choose(partial) {
    persist(partial);
    hidePanel();
  }

  function switchBtn(cat, locked) {
    const on = locked ? true : Boolean(draft[cat]);
    const btn = el("button", {
      type: "button",
      className: "sl-cc__switch",
      role: "switch",
      "aria-checked": on ? "true" : "false",
      "aria-disabled": locked ? "true" : "false",
      disabled: locked ? "" : null,
      "aria-label": copy().cats[cat].title,
    });
    if (!locked) {
      btn.addEventListener("click", () => {
        draft[cat] = !draft[cat];
        btn.setAttribute("aria-checked", draft[cat] ? "true" : "false");
      });
    }
    return btn;
  }

  function renderMain(t) {
    const actions = el("div", { className: "sl-cc__actions" }, [
      el("button", { type: "button", className: "sl-cc__btn sl-cc__btn--accept", text: t.accept }),
      el("button", { type: "button", className: "sl-cc__btn sl-cc__btn--essential", text: t.essential }),
      el("button", { type: "button", className: "sl-cc__customize", text: t.customize }),
    ]);
    actions.children[0].addEventListener("click", () =>
      choose({ analytics: true, marketing: true, functional: true }),
    );
    actions.children[1].addEventListener("click", () =>
      choose({ analytics: false, marketing: false, functional: false }),
    );
    actions.children[2].addEventListener("click", () => {
      view = "prefs";
      draft = currentDraft();
      render();
    });
    return [
      el("p", { className: "sl-cc__kicker", text: t.kicker }),
      el("h2", { className: "sl-cc__title", id: "sl-cc-title", text: t.title }),
      el("p", { className: "sl-cc__copy", id: "sl-cc-desc", text: t.body }),
      actions,
    ];
  }

  function prefRow(cat, locked) {
    const t = copy();
    const meta = t.cats[cat];
    const copyCol = el("div", {}, [
      el("h3", { text: meta.title }),
      locked ? el("span", { className: "sl-cc__lock", text: meta.lock }) : null,
    ]);
    return el("div", { className: "sl-cc__row" }, [
      copyCol,
      switchBtn(cat, locked),
      el("p", { text: meta.desc }),
    ]);
  }

  function renderPrefs(t) {
    const back = el("button", { type: "button", className: "sl-cc__back", text: t.back });
    back.addEventListener("click", () => {
      view = "main";
      render();
    });
    const save = el("button", {
      type: "button",
      className: "sl-cc__btn sl-cc__btn--accept sl-cc__save",
      text: t.save,
    });
    save.addEventListener("click", () => choose(draft));
    const note = el("p", { className: "sl-cc__note" });
    note.append(t.note + " ");
    const link = el("a", { href: privacyHref(), text: t.privacy });
    note.appendChild(link);
    return [
      back,
      el("h2", { className: "sl-cc__title", id: "sl-cc-title", text: t.prefsTitle }),
      el("div", { className: "sl-cc__prefs" }, [
        prefRow("essential", true),
        prefRow("analytics", false),
        prefRow("marketing", false),
        prefRow("functional", false),
      ]),
      save,
      note,
    ];
  }

  function render() {
    if (!root) return;
    const t = copy();
    const locale = pageLocale();
    root.lang = locale;
    root.dir = locale === "en" ? "ltr" : "rtl";
    root.setAttribute("aria-labelledby", "sl-cc-title");
    root.setAttribute("aria-describedby", view === "main" ? "sl-cc-desc" : "sl-cc-title");
    const inner = root.querySelector(".sl-cc__inner");
    inner.replaceChildren(...(view === "prefs" ? renderPrefs(t) : renderMain(t)));
  }

  function mount() {
    if (root) return;
    root = el("aside", {
      className: "sl-cc",
      id: "seham-cookie-consent",
      hidden: "",
      role: "dialog",
      "aria-modal": "false",
    });
    root.appendChild(el("div", { className: "sl-cc__inner" }));
    document.body.appendChild(root);
  }

  function injectFooterLink() {
    const t = copy();
    document.querySelectorAll(".sl-footer__legal").forEach((legal) => {
      if (legal.querySelector("[data-seham-consent-open]")) return;
      const btn = el("button", {
        type: "button",
        className: "sl-cc-open",
        "data-seham-consent-open": "",
        text: t.footer,
      });
      legal.appendChild(btn);
    });
  }

  document.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-seham-consent-open]");
    if (!btn) return;
    event.preventDefault();
    openPanel({ force: true, prefs: Boolean(readStore()) });
  });

  function boot() {
    injectFooterLink();
    const rec = readStore();
    if (rec) {
      applyVendors(null, rec);
      document.documentElement.dataset.sehamConsent = "ready";
      return;
    }
    document.documentElement.dataset.sehamConsent = "pending";
    mount();
    view = "main";
    render();
    showPanel();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
