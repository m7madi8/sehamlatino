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
  const reveal = (top) => {
    if (top < innerHeight * 0.55 || section.matches(":focus-within, :target") ||
        matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    section.classList.add("ap-js");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        section.classList.add("ap-in");
        setTimeout(() => section.classList.add("ap-done"), 1600);
      })
    );
  };

  const top = section.getBoundingClientRect().top;
  if (top < innerHeight * 0.96) {
    reveal(top);
    return;
  }

  const io = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      reveal(entry.boundingClientRect.top);
    },
    { rootMargin: "0px 0px 24px" }
  );
  io.observe(section);
})();
