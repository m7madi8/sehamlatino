/* Seham Latino — handwritten signature preloader (CSS-driven, no GSAP). */
(function () {
  "use strict";

  var PRELOADER_ENABLED = true;
  var intro = document.getElementById("intro");
  var timer = null;
  var skipLangToggle = false;

  try {
    skipLangToggle = sessionStorage.getItem("seham-lang-toggle") === "1";
    if (skipLangToggle) sessionStorage.removeItem("seham-lang-toggle");
  } catch (e) {
    skipLangToggle = false;
  }

  function finish() {
    if (!intro || intro.hidden) return;
    intro.classList.remove("run");
    intro.hidden = true;
    intro.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("is-preloading");
    document.body.classList.remove("is-preloading");
    try {
      document.dispatchEvent(new CustomEvent("seham:preload-done"));
    } catch (e) {
      /* ignore */
    }
  }

  if (!PRELOADER_ENABLED || !intro || skipLangToggle) {
    document.documentElement.classList.remove("is-preloading");
    document.body.classList.remove("is-preloading");
    if (intro) intro.hidden = true;
    try {
      document.dispatchEvent(new CustomEvent("seham:preload-done"));
    } catch (e2) {
      /* ignore */
    }
    return;
  }

  var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var duration = reduced ? 170 : 2660;

  function play() {
    clearTimeout(timer);
    intro.hidden = false;
    intro.removeAttribute("hidden");
    intro.setAttribute("aria-hidden", "true");
    document.documentElement.classList.add("is-preloading");
    document.body.classList.add("is-preloading");

    intro.classList.remove("run");
    void intro.offsetWidth;
    intro.classList.add("run");

    intro.addEventListener(
      "animationend",
      function onCurtainEnd(event) {
        if (event.target !== intro || event.animationName !== "curtain") return;
        intro.removeEventListener("animationend", onCurtainEnd);
        clearTimeout(timer);
        finish();
      }
    );

    timer = setTimeout(finish, duration + 120);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", play, { once: true });
  } else {
    play();
  }
})();