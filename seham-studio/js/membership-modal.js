/* Membership explanation window.
   Opened from any عضوية / Membership link. No dedicated page. */
(function () {
  if (window.SehamMembership && window.SehamMembership.open) return;

  const lang = (document.documentElement.lang || "ar").toLowerCase().startsWith("en") ? "en" : "ar";
  const isEn = lang === "en";

  function siteRoot() {
    if (window.__sehamSiteRoot) return window.__sehamSiteRoot;
    const src = [...document.scripts].map((s) => s.src).find((u) => /membership-modal\.js/.test(u));
    return src ? src.replace(/js\/membership-modal\.js.*$/, "") : "";
  }

  const copy = isEn
    ? {
        close: "Close the membership window",
        kicker: "Coming soon",
        title: "Membership",
        lede: "All dance and growth courses in one place.",
        promise:
          "One monthly subscription opens the full course library — and every new course that joins becomes yours too.",
        perksLabel: "What membership includes",
        perks: [
          ["Recorded content in Arabic", "Lessons in your language, ready whenever you return."],
          ["New courses, added regularly", "Every course that joins the library becomes part of your membership."],
          ["Learn on your time, from home", "From your own space, at your own pace."],
          ["Cancel anytime", "No commitment beyond the month."],
        ],
        note: "Membership is not open yet. There is no payment or commitment.",
      }
    : {
        close: "إغلاق نافذة العضوية",
        kicker: "قريباً",
        title: "العضوية",
        lede: "كل دورات الرقص والتطوير بمكان واحد.",
        promise: "اشتراك شهري واحد يفتح مكتبة الدورات كاملة، ومع كل دورة جديدة تُضاف بتصير جزء من العضوية.",
        perksLabel: "ماذا تشمل العضوية",
        perks: [
          ["محتوى مسجّل بالعربي", "دروس بالعربي، والرجوع إلها بأي وقت."],
          ["دورات جديدة باستمرار", "كل دورة تنضم للمكتبة بتصير جزء من العضوية."],
          ["التعلّم بالوقت المناسب ومن البيت", "من المساحة الخاصة، وعلى الإيقاع المناسب."],
          ["إلغاء الاشتراك بأي وقت", "من دون التزام يزيد عن الشهر."],
        ],
        note: "العضوية الآن غير مفتوحة. ما في أي دفع أو التزام.",
      };

  const root = siteRoot();
  const photo = root + "img/content/seham-editorial-burgundy.jpeg";
  const perks = copy.perks
    .map(function (perk, index) {
      const num = String(index + 1).padStart(2, "0");
      return (
        '<li class="slm-perk"><span class="slm-number" dir="ltr">' +
        num +
        "</span><p><strong>" +
        perk[0] +
        "</strong><span>" +
        perk[1] +
        "</span></p></li>"
      );
    })
    .join("");

  const dialog = document.createElement("dialog");
  dialog.className = "seham-membership-modal";
  dialog.id = "seham-membership-modal";
  dialog.lang = isEn ? "en" : "ar";
  dialog.dir = isEn ? "ltr" : "rtl";
  dialog.setAttribute("aria-labelledby", "seham-membership-title");
  dialog.setAttribute("aria-describedby", "seham-membership-desc");
  dialog.setAttribute("data-lenis-prevent", "");
  dialog.innerHTML =
    '<div class="slm-layout">' +
    '<button class="slm-close" type="button" aria-label="' +
    copy.close +
    '" data-seham-membership-close>' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>' +
    "</button>" +
    '<aside class="slm-story">' +
    '<img class="slm-photo" alt="" width="1600" height="900" decoding="async">' +
    '<div class="slm-story-surface">' +
    '<span class="slm-edition" dir="ltr">SEHAM LATINO / MEMBERSHIP</span>' +
    '<span class="slm-motto" dir="ltr">DANCE · LOVE · GROW</span>' +
    "</div></aside>" +
    '<div class="slm-panel">' +
    '<header class="slm-heading">' +
    '<p class="slm-kicker">' +
    copy.kicker +
    "</p>" +
    '<h3 id="seham-membership-title">' +
    copy.title +
    "</h3>" +
    '<span class="slm-lede" id="seham-membership-desc">' +
    copy.lede +
    "</span>" +
    "</header>" +
    '<p class="slm-promise">' +
    copy.promise +
    "</p>" +
    '<ul class="slm-perks" aria-label="' +
    copy.perksLabel +
    '">' +
    perks +
    "</ul>" +
    '<p class="slm-note">' +
    copy.note +
    "</p>" +
    "</div></div>";

  document.body.appendChild(dialog);

  const closeBtn = dialog.querySelector("[data-seham-membership-close]");
  const html = document.documentElement;
  const supportsStableGutter =
    typeof CSS !== "undefined" && CSS.supports && CSS.supports("scrollbar-gutter", "stable");

  let opener = null;
  let lockedByMembership = false;
  let lockedScrollY = 0;
  let stoppedLenis = false;
  let opening = false;
  let suppressClose = false;

  function measureScrollbarWidth() {
    return Math.max(0, window.innerWidth - html.clientWidth);
  }

  function lockScroll() {
    if (html.classList.contains("is-scroll-locked")) return;
    lockedScrollY = window.scrollY || window.pageYOffset || 0;
    const sbw = measureScrollbarWidth();
    html.dataset.scrollY = String(lockedScrollY);
    html.style.setProperty("--scroll-lock-offset", sbw + "px");
    if (sbw > 0 && !supportsStableGutter) html.setAttribute("data-sb-comp", "1");
    else html.removeAttribute("data-sb-comp");
    html.style.scrollBehavior = "auto";
    html.classList.add("is-scroll-locked");
    if (window.__sehamLenis && typeof window.__sehamLenis.stop === "function") {
      window.__sehamLenis.stop();
      stoppedLenis = true;
    }
    window.scrollTo(0, lockedScrollY);
    lockedByMembership = true;
  }

  function unlockScroll() {
    if (!lockedByMembership) return;
    lockedByMembership = false;
    const menu = document.getElementById("sl-menu");
    if (menu && menu.open) return;
    const y = Number(html.dataset.scrollY || lockedScrollY || 0);
    html.classList.remove("is-scroll-locked");
    html.removeAttribute("data-sb-comp");
    html.style.removeProperty("--scroll-lock-offset");
    delete html.dataset.scrollY;
    if (stoppedLenis && window.__sehamLenis && window.__sehamLenis.isStopped && typeof window.__sehamLenis.start === "function") {
      window.__sehamLenis.start();
    }
    stoppedLenis = false;
    window.scrollTo(0, y);
    requestAnimationFrame(function () {
      html.style.scrollBehavior = "";
      if (Math.abs((window.scrollY || 0) - y) > 1) window.scrollTo(0, y);
    });
  }

  function focusClose() {
    const focusTarget = closeBtn || dialog;
    try {
      focusTarget.focus({ preventScroll: true });
    } catch (err) {
      focusTarget.focus();
    }
  }

  function reveal() {
    const css = document.getElementById("seham-membership-css");
    if (css && !css.sheet) {
      css.addEventListener("load", reveal, { once: true });
      css.addEventListener("error", reveal, { once: true });
      return;
    }
    opening = false;
    if (dialog.open && !dialog.matches(":modal")) {
      suppressClose = true;
      dialog.close();
      suppressClose = false;
    }
    const photoEl = dialog.querySelector(".slm-photo");
    if (photoEl && !photoEl.getAttribute("src")) photoEl.src = photo;
    lockScroll();
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    dialog.scrollTop = 0;
    const panel = dialog.querySelector(".slm-panel");
    if (panel) panel.scrollTop = 0;
    focusClose();
  }

  function openFrom(trigger) {
    if (trigger) opener = trigger;
    if (dialog.open || opening) return;
    const menu = document.getElementById("sl-menu");
    if (menu && (menu.open || menu.classList.contains("is-closing"))) {
      opening = true;
      menu.addEventListener(
        "close",
        function () {
          window.setTimeout(reveal, 0);
        },
        { once: true }
      );
      return;
    }
    opening = true;
    window.setTimeout(reveal, 0);
  }

  if (closeBtn) {
    closeBtn.addEventListener("click", function () {
      dialog.close();
    });
  }

  dialog.addEventListener("click", function (event) {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;
    if (outside) dialog.close();
  });

  dialog.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !dialog.open) return;
    event.preventDefault();
    dialog.close();
  });

  dialog.addEventListener("close", function () {
    if (suppressClose) return;
    opening = false;
    unlockScroll();
    const menu = document.getElementById("sl-menu");
    const menuTrigger = document.querySelector(".menu-trigger");
    const returnTarget =
      opener && menu && menuTrigger && menu.contains(opener) && !menu.open ? menuTrigger : opener;
    if (!returnTarget || typeof returnTarget.focus !== "function") return;
    try {
      returnTarget.focus({ preventScroll: true });
    } catch (err) {
      returnTarget.focus();
    }
  });

  window.SehamMembership = { open: openFrom };

  const queued = window.__sehamMembershipQueue || [];
  window.__sehamMembershipQueue = [];
  queued.forEach(function (trigger) {
    openFrom(trigger);
  });

  const params = new URLSearchParams(location.search);
  if (params.get("membership") === "open") {
    params.delete("membership");
    const next = location.pathname + (params.toString() ? "?" + params.toString() : "") + location.hash;
    try {
      history.replaceState(null, "", next);
    } catch (err) {
      /* keep the query if history is unavailable */
    }
    openFrom(null);
  }
})();
