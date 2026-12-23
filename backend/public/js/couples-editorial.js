/* Couples page — gentle scroll reveals (fail-open) */
(function () {
  if (!document.body.classList.contains("page-couples")) return;

  const html = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const body = document.body;
  body.classList.add("js-couples-ready");

  if (!reduce) {
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        body.classList.add("js-couples-hero-in");
      });
    });
  } else {
    body.classList.add("js-couples-hero-in");
  }

  if (reduce) return;

  const nodes = document.querySelectorAll(
    ".page-couples .couples-chapter, .page-couples .couples-prose, .page-couples .couples-packs, .page-couples .couples-facts, .page-couples .couples-cta"
  );

  nodes.forEach(function (el) {
    el.classList.add("couples-reveal");
  });

  const io = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
  );

  nodes.forEach(function (el) {
    if (!el.closest(".couples-hero")) io.observe(el);
  });
})();