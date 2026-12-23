/* Homepage Online — Living Dissolve reveal */
(function () {
  const section = document.querySelector(".ho");
  if (!section) return;

  const reduce =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function enter() {
    section.classList.add("is-in");
  }

  if (reduce || !("IntersectionObserver" in window)) {
    enter();
    return;
  }

  const ioOpts = (window.__sehamReveal && window.__sehamReveal.IO_OPTS) || {
    threshold: 0,
    rootMargin: "0px 0px -15% 0px",
  };
  const z =
    window.__sehamReveal && window.__sehamReveal.zone
      ? window.__sehamReveal.zone(section)
      : section.getBoundingClientRect().top < window.innerHeight * 0.85
        ? "in"
        : "below";
  if (z === "above" || z === "in") {
    enter();
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          enter();
          io.unobserve(e.target);
        }
      });
    },
    ioOpts
  );
  io.observe(section);
})();
