/* In-person programs window — same language as gift/membership.
   Opened from the studio + couple chapter CTAs. Explain only. */
(function () {
  if (window.SehamInPerson && window.SehamInPerson.open) return;

  const lang = (document.documentElement.lang || "ar").toLowerCase().startsWith("en") ? "en" : "ar";
  const isEn = lang === "en";

  function siteRoot() {
    if (window.__sehamSiteRoot) return window.__sehamSiteRoot;
    const src = [...document.scripts].map((s) => s.src).find((u) => /in-person-modal\.js/.test(u));
    return src ? src.replace(/js\/in-person-modal\.js.*$/, "") : "";
  }

  const copy = isEn
    ? {
        close: "Close the in-person programs window",
        kicker: "In person · Haifa",
        title: "Group programs in the studio",
        lede: "Three ways to meet the movement face to face — in Haifa.",
        promise:
          "Bachata Lady Style for beginners, company workshops, and a couples group course — shared space, no prior experience needed.",
        perksLabel: "Programs included",
        perks: [
          ["Beginners course", "8 Friday sessions in Haifa — foundations, style, and full dances."],
          ["Company workshop", "90 minutes for teams: hi-tech, factories, and workplaces."],
          ["Couples group", "8 sessions together — trust, harmony, and a dance that tells your story."],
        ],
        note: "Full details on the in-person page. Private lessons live on a separate page.",
        cta: "Open the in-person page",
        ctaHref: "en/classes.html",
      }
    : {
        close: "إغلاق نافذة البرامج الوجاهية",
        kicker: "وجاهي · حيفا",
        title: "برامج جماعية في الاستوديو",
        lede: "ثلاث طرق نلتقي فيها بالحركة وجهاً لوجه — في حيفا.",
        promise:
          "دورة باتشاتا ليدي ستايل للمبتدئات، ورشة للشركات، ودورة أزواج جماعية — مساحة مشتركة، بدون خبرة مسبقة.",
        perksLabel: "البرامج المتوفرة",
        perks: [
          ["دورة المبتدئات", "٨ لقاءات يوم الجمعة في حيفا — أساسيات، ستايل، ورقصات كاملة."],
          ["ورشة الشركات", "ساعة ونصف للفرق: هايتك، مصانع، وأماكن العمل."],
          ["دورة الأزواج", "٨ لقاءات سوا — ثقة، انسجام، ورقصة بتحكي قصتكم."],
        ],
        note: "التفاصيل الكاملة بصفحة الوجاهي. الدروس الخصوصية بصفحة منفصلة.",
        cta: "صفحة البرامج الوجاهية",
        ctaHref: "classes.html",
      };

  const root = siteRoot();
  const photo = root + "img/in-person/studio.webp";
  const perks = copy.perks
    .map(function (perk, index) {
      const num = String(index + 1).padStart(2, "0");
      return (
        '<li class="sipm-perk"><span class="sipm-number" dir="ltr">' +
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
  dialog.className = "seham-inperson-modal";
  dialog.id = "seham-inperson-modal";
  dialog.lang = isEn ? "en" : "ar";
  dialog.dir = isEn ? "ltr" : "rtl";
  dialog.setAttribute("aria-labelledby", "seham-inperson-title");
  dialog.setAttribute("aria-describedby", "seham-inperson-desc");
  dialog.setAttribute("data-lenis-prevent", "");
  dialog.innerHTML =
    '<div class="sipm-layout">' +
    '<button class="sipm-close" type="button" aria-label="' +
    copy.close +
    '" data-seham-inperson-close>' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>' +
    "</button>" +
    '<aside class="sipm-story">' +
    '<img class="sipm-photo" alt="" width="1200" height="1200" decoding="async">' +
    '<div class="sipm-story-surface">' +
    '<span class="sipm-edition" dir="ltr">SEHAM LATINO / IN PERSON</span>' +
    '<span class="sipm-motto" dir="ltr">DANCE · LOVE · GROW</span>' +
    "</div></aside>" +
    '<div class="sipm-panel">' +
    '<header class="sipm-heading">' +
    '<p class="sipm-kicker">' +
    copy.kicker +
    "</p>" +
    '<h3 id="seham-inperson-title">' +
    copy.title +
    "</h3>" +
    '<span class="sipm-lede" id="seham-inperson-desc">' +
    copy.lede +
    "</span>" +
    "</header>" +
    '<p class="sipm-promise">' +
    copy.promise +
    "</p>" +
    '<ul class="sipm-perks" aria-label="' +
    copy.perksLabel +
    '">' +
    perks +
    "</ul>" +
    '<p class="sipm-note">' +
    copy.note +
    "</p>" +
    '<a class="sipm-cta" href="' +
    root +
    copy.ctaHref +
    '">' +
    copy.cta +
    "</a>" +
    "</div></div>";

  document.body.appendChild(dialog);

  const closeBtn = dialog.querySelector("[data-seham-inperson-close]");
  const html = document.documentElement;
  const supportsStableGutter =
    typeof CSS !== "undefined" && CSS.supports && CSS.supports("scrollbar-gutter", "stable");

  let opener = null;
  let lockedByInPerson = false;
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
    lockedByInPerson = true;
  }

  function unlockScroll() {
    if (!lockedByInPerson) return;
    lockedByInPerson = false;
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
    const css = document.getElementById("seham-inperson-css");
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
    const photoEl = dialog.querySelector(".sipm-photo");
    if (photoEl && !photoEl.getAttribute("src")) photoEl.src = photo;
    lockScroll();
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    dialog.scrollTop = 0;
    const panel = dialog.querySelector(".sipm-panel");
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

  window.SehamInPerson = { open: openFrom };

  document.addEventListener(
    "click",
    function (event) {
      const trigger = event.target.closest("[data-seham-inperson-open]");
      if (!trigger) return;
      event.preventDefault();
      openFrom(trigger);
    },
    true
  );

  const queued = window.__sehamInPersonQueue || [];
  window.__sehamInPersonQueue = [];
  queued.forEach(function (trigger) {
    openFrom(trigger);
  });
})();
