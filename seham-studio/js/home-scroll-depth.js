/* Homepage — subtle scroll depth + section flow (native scroll, no Lenis). */
(function () {
  if (!document.body.classList.contains("page-index")) return;
  if (window.__sehamHomeScrollDepth) return;

  const motionQuery = new URLSearchParams(location.search).get("motion");
  if (motionQuery === "legacy" || motionQuery === "full" || motionQuery === "gsap") return;

  const html = document.documentElement;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const perfDiag = window.__sehamPerfDiag;
  if (reduceMotion || (perfDiag && perfDiag.gsap === false)) return;
  if (!html.classList.contains("motion-native")) return;

  const mobileMq = matchMedia("(max-width: 760px)");
  const desktopSilkMq = matchMedia("(min-width: 1200px)");

  function siteRoot() {
    const self = Array.prototype.find.call(document.scripts, function (s) {
      return /home-scroll-depth\.js/.test(s.src || "");
    });
    return self && self.src ? self.src.replace(/js\/home-scroll-depth\.js.*$/, "") : "";
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const hit = document.querySelector('script[src="' + src + '"]');
      if (hit) {
        if (hit.dataset.loaded === "1") return resolve();
        hit.addEventListener("load", resolve, { once: true });
        hit.addEventListener("error", reject, { once: true });
        return;
      }
      const el = document.createElement("script");
      el.src = src;
      el.async = false;
      el.onload = function () {
        el.dataset.loaded = "1";
        resolve();
      };
      el.onerror = reject;
      document.head.appendChild(el);
    });
  }

  function addDepthParallax(gsap, ScrollTrigger, opts) {
    const el = opts.target;
    const trigger = opts.trigger;
    if (!el || !trigger) return;
    const travel = opts.travel;
    gsap.fromTo(
      el,
      { y: -travel, force3D: true },
      {
        y: travel,
        ease: "none",
        force3D: true,
        scrollTrigger: {
          trigger: trigger,
          start: opts.start || "top bottom",
          end: opts.end || "bottom top",
          scrub: opts.scrub != null ? opts.scrub : 0.28,
          invalidateOnRefresh: true,
        },
      }
    );
  }

  function whenEntrancesSettled() {
    return new Promise(function (resolve) {
      function ready() {
        return (
          html.classList.contains("freedom-motion-settled") &&
          html.classList.contains("slc-motion-settled")
        );
      }
      if (ready()) return resolve();
      const obs = new MutationObserver(function () {
        if (ready()) {
          obs.disconnect();
          resolve();
        }
      });
      obs.observe(html, { attributes: true, attributeFilter: ["class"] });
      window.setTimeout(function () {
        obs.disconnect();
        resolve();
      }, 9000);
    });
  }

  function init(gsap, ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    window.__sehamHomeScrollDepth = true;
    html.classList.add("home-scroll-depth-active");

    const travelPortrait = mobileMq.matches ? 7 : 14;

    if (!mobileMq.matches) {
      const freedom = document.querySelector(".freedom[data-freedom-portrait]");
      const freedomImg = freedom && freedom.querySelector(".freedom-portrait-img");
      if (freedomImg) {
        addDepthParallax(gsap, ScrollTrigger, {
          target: freedomImg,
          trigger: freedom,
          travel: travelPortrait,
          scrub: 0.32,
        });
      }

      const slc = document.querySelector("section.slc");
      const slcImg = slc && slc.querySelector(".slc-portrait img");
      if (slcImg) {
        addDepthParallax(gsap, ScrollTrigger, {
          target: slcImg,
          trigger: slc,
          travel: 12,
          scrub: 0.3,
        });
      }
    }

    if (desktopSilkMq.matches) {
      const editorial = document.querySelector(".editorial-story");
      const bridge = document.querySelector(".editorial-silk--bridge");
      const hem = document.querySelector(".editorial-silk--hem");
      if (editorial && bridge) {
        gsap.fromTo(
          bridge,
          { opacity: 0.88, force3D: true },
          {
            opacity: 1,
            ease: "none",
            force3D: true,
            scrollTrigger: {
              trigger: editorial,
              start: "top 75%",
              end: "top 35%",
              scrub: 0.32,
            },
          }
        );
      }
      if (editorial && hem) {
        gsap.fromTo(
          hem,
          { opacity: 0.9 },
          {
            opacity: 1,
            ease: "none",
            scrollTrigger: {
              trigger: editorial,
              start: "40% top",
              end: "85% top",
              scrub: 0.3,
            },
          }
        );
      }

      const closing = document.querySelector(".closing-canvas");
      const silkUpper = closing && closing.querySelector(".closing-silk-upper");
      if (closing && silkUpper) {
        gsap.fromTo(
          silkUpper,
          { y: -8, force3D: true },
          {
            y: 8,
            ease: "none",
            force3D: true,
            scrollTrigger: {
              trigger: closing,
              start: "top bottom",
              end: "bottom top",
              scrub: 0.32,
            },
          }
        );
      }
    }

    window.addEventListener(
      "resize",
      function () {
        if (window.__sehamScheduleStRefresh) window.__sehamScheduleStRefresh();
        else ScrollTrigger.refresh();
      },
      { passive: true }
    );

    if (window.__sehamScheduleStRefresh) window.__sehamScheduleStRefresh();
    else ScrollTrigger.refresh();
  }

  function boot() {
    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    if (!gsap || !ScrollTrigger) return;
    whenEntrancesSettled().then(function () {
      init(gsap, ScrollTrigger);
    });
  }

  const root = siteRoot();

  function start() {
    Promise.resolve()
      .then(function () {
        if (window.gsap) return;
        return loadScript(root + "vendor/gsap.min.js?v=3.12.7");
      })
      .then(function () {
        if (window.ScrollTrigger) return;
        return loadScript(root + "vendor/ScrollTrigger.min.js?v=3.12.7");
      })
      .then(boot)
      .catch(function () {
        /* depth is decorative — fail open */
      });
  }

  if (html.classList.contains("is-preloading")) {
    document.addEventListener("seham:preload-done", start, { once: true });
  } else {
    start();
  }
})();