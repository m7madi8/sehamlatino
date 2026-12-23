/* Shared scroll-reveal zone (85% viewport) + ScrollTrigger refresh hooks */
(function () {
  if (window.__sehamReveal) return;

  const RATIO = 0.85;
  const START = "top 85%";
  const IO_OPTS = { threshold: 0, rootMargin: "0px 0px -15% 0px" };

  function zone(el) {
    if (!(el instanceof Element)) return "below";
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight || 1;
    if (r.bottom <= 0) return "above";
    if (r.top < vh * RATIO && r.bottom > 0) return "in";
    return "below";
  }

  function inRevealZone(el) {
    return zone(el) === "in";
  }

  function shouldSettleVisible(el) {
    const z = zone(el);
    return z === "above" || z === "in";
  }

  function observeRevealOnce(el, onReveal, options) {
    if (!(el instanceof Element) || typeof onReveal !== "function") return null;
    const z = zone(el);
    if (z === "above") {
      onReveal("settle");
      return null;
    }
    if (z === "in") {
      onReveal("animate");
      return null;
    }
    if (!("IntersectionObserver" in window)) {
      onReveal("animate");
      return null;
    }
    const io = new IntersectionObserver(
      function (entries) {
        if (!entries.some(function (e) {
          return e.isIntersecting;
        })) {
          return;
        }
        io.disconnect();
        onReveal("animate");
      },
      Object.assign({}, IO_OPTS, options || {})
    );
    io.observe(el);
    return io;
  }

  function bindScrollTriggerRefresh(ScrollTrigger, afterRefresh) {
    if (!ScrollTrigger || typeof ScrollTrigger.refresh !== "function") {
      return function () {};
    }
    let raf = 0;
    const run = function () {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () {
        raf = 0;
        ScrollTrigger.refresh();
        if (typeof afterRefresh === "function") afterRefresh();
      });
    };
    window.addEventListener("load", run, { once: true });
    document.addEventListener("seham:preload-done", run);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(run).catch(function () {});
    }
    const imgs = document.querySelectorAll("main img, section img, .home-hero img");
    imgs.forEach(function (img) {
      if (img.complete) return;
      img.addEventListener("load", run, { once: true });
      img.addEventListener("error", run, { once: true });
    });
    return run;
  }

  function gsapSettleInView(gsap, selector, scope) {
    if (!gsap) return;
    const root = scope && scope.querySelectorAll ? scope : document;
    const list =
      typeof selector === "string"
        ? root.querySelectorAll(selector)
        : gsap.utils.toArray(selector);
    list.forEach(function (el) {
      if (zone(el) !== "above") return;
      gsap.killTweensOf(el);
      gsap.set(el, { opacity: 1, y: 0, clearProps: "transform,opacity,clip-path" });
    });
  }

  window.__sehamReveal = {
    RATIO: RATIO,
    START: START,
    IO_OPTS: IO_OPTS,
    zone: zone,
    inRevealZone: inRevealZone,
    shouldSettleVisible: shouldSettleVisible,
    observeRevealOnce: observeRevealOnce,
    bindScrollTriggerRefresh: bindScrollTriggerRefresh,
    gsapSettleInView: gsapSettleInView,
  };
})();