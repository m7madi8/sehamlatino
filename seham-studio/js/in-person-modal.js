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
        kicker: "In person",
        title: "In-person programs",
        lede: "Four ways to meet the movement face to face.",
        promise:
          "In-person dance lives in shared space — for you alone, for teams, for couples, and by the sea.",
        perksLabel: "Programs included",
        perks: [
          ["Private sessions", "One-to-one time with Seham — your pace, your movement."],
          ["Groups & companies", "Shared programs for teams, gatherings, and workplaces."],
          ["Couples groups", "Move together — closeness, harmony, and a language without words."],
          ["By the sea", "Sessions on the beach — movement, air, and open space."],
        ],
        note: "Details and booking open soon. There is no payment or commitment now.",
      }
    : {
        close: "إغلاق نافذة البرامج الوجاهية",
        kicker: "وجاهي",
        title: "البرامج الوجاهية",
        lede: "أربع طرق نلتقي فيها بالحركة وجهاً لوجه.",
        promise: "الرقص الوجاهي يعيش في مساحة مشتركة — لكِ وحدكِ، للمجموعات، للكبلز، وعلى البحر.",
        perksLabel: "البرامج المتوفرة",
        perks: [
          ["فردية", "جلسات خاصة مع سهام — على إيقاعكِ وحركتكِ."],
          ["للمجموعات والشركات", "برامج مشتركة للفرق والتجمعات وأماكن العمل."],
          ["مجموعات كبلز", "تحركان معاً — قرب، انسجام، ولغة بلا كلمات."],
          ["على البحر", "جلسات على الشاطئ — حركة، هواء، ومساحة مفتوحة."],
        ],
        note: "التفاصيل والحجز يفتحان قريباً. ما في أي دفع أو التزام الآن.",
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
