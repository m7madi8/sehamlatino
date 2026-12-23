/* About Seham — sculptural entrance only. Scoped to .about-portrait. */
(() => {
  const section = document.querySelector(".about-portrait");
  if (!section) return;

  const DESKTOP_CHOREO =
    "(min-width: 761px) and (prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)";
  if (DESKTOP_CHOREO && matchMedia(DESKTOP_CHOREO).matches && document.querySelector("script[data-seham-motion]")) {
    return;
  }

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) return;

  // Don't hide the portrait while waiting for the visitor to scroll. Arm its
  // existing contour and line transitions just before it crosses the viewport.
  const reveal = () => {
    if (section.classList.contains("ap-in")) return;
    if (section.matches(":focus-within, :target")) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      section.classList.add("ap-js", "ap-in", "ap-done");
      return;
    }
    section.classList.add("ap-js");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        section.classList.add("ap-in");
        setTimeout(() => section.classList.add("ap-done"), 2400);
      })
    );
  };

  const ioOpts = (window.__sehamReveal && window.__sehamReveal.IO_OPTS) || {
    threshold: 0,
    rootMargin: "0px 0px -15% 0px",
  };
  const z =
    window.__sehamReveal && window.__sehamReveal.zone
      ? window.__sehamReveal.zone(section)
      : section.getBoundingClientRect().top < innerHeight * 0.85
        ? "in"
        : "below";
  if (z === "above") {
    section.classList.add("ap-js", "ap-in", "ap-done");
    return;
  }
  if (z === "in") {
    reveal();
    return;
  }

  const io = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      reveal();
    },
    ioOpts
  );
  io.observe(section);
})();
