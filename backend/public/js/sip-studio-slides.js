/* Homepage in-person studio cover — rotate slides every 5s */
(function () {
  var REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var INTERVAL_MS = 5000;

  function init(root) {
    var slides = root.querySelectorAll(".sip-slide");
    if (slides.length < 2) return;

    var i = 0;
    slides.forEach(function (el, idx) {
      el.classList.toggle("is-active", idx === 0);
      el.setAttribute("aria-hidden", idx === 0 ? "false" : "true");
    });

    if (REDUCE) return;

    window.setInterval(function () {
      slides[i].classList.remove("is-active");
      slides[i].setAttribute("aria-hidden", "true");
      i = (i + 1) % slides.length;
      slides[i].classList.add("is-active");
      slides[i].setAttribute("aria-hidden", "false");
    }, INTERVAL_MS);
  }

  function boot() {
    document.querySelectorAll("[data-sip-slides]").forEach(init);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
