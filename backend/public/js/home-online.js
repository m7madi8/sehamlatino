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

  if (section.getBoundingClientRect().top < window.innerHeight * 0.92) {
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
    { threshold: 0.18, rootMargin: "0px 0px -8% 0px" }
  );
  io.observe(section);
})();
