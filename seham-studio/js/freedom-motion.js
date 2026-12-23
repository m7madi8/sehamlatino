/* Seham Latino | Testimonials / Freedom — GSAP entrance + carousel choreography */
(function () {
  if (!document.body.classList.contains("page-index")) return;

  const section = document.querySelector(".freedom[data-freedom-portrait]");
  if (!section || window.__sehamFreedomMotionBoot) return;
  window.__sehamFreedomMotionBoot = true;

  const motionQuery = new URLSearchParams(location.search).get("motion");
  if (motionQuery === "legacy" || motionQuery === "full" || motionQuery === "gsap") return;

  const html = document.documentElement;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const perfDiag = window.__sehamPerfDiag;
  const mobileMq = matchMedia("(max-width: 760px)");
  const rtl = html.getAttribute("dir") === "rtl";

  let entrancePlayed = false;
  let settled = false;
  let slideTl = null;
  let pendingSlideDone = null;

  function flushSlideDone() {
    if (typeof pendingSlideDone === "function") {
      const fn = pendingSlideDone;
      pendingSlideDone = null;
      fn();
    }
  }

  function portraitNode() {
    return section.querySelector(".freedom-portrait-img");
  }

  function voicesRoot() {
    return section.querySelector("[data-freedom-voices]");
  }

  window.__sehamFreedomGsap = {
    enabled: false,
    runTransition(ctx) {
      if (!window.gsap || !this.enabled || reduceMotion) return false;

      const gsap = window.gsap;
      const current = ctx.current;
      const incoming = ctx.incoming;
      const dir = ctx.dir >= 0 ? 1 : -1;
      const portrait = portraitNode();

      flushSlideDone();
      if (slideTl) {
        slideTl.kill();
        slideTl = null;
      }

      pendingSlideDone = ctx.onComplete;

      gsap.set(incoming, { clearProps: "opacity,transform,visibility" });
      gsap.set(current, { clearProps: "opacity,transform" });

      const yOut = dir * -9;
      const yIn = dir * 11;
      const portraitShift = rtl ? dir * 10 : dir * -10;

      slideTl = gsap.timeline({
        defaults: { ease: "power2.out" },
        onComplete() {
          slideTl = null;
          const portraitFinal = portraitNode();
          if (portraitFinal) {
            gsap.set(portraitFinal, { clearProps: "opacity,transform,scale" });
          }
          gsap.set([current, incoming], { clearProps: "opacity,transform,visibility" });
          flushSlideDone();
        },
      });

      slideTl.to(
        current,
        { autoAlpha: 0, y: yOut, duration: 0.28, ease: "power2.in" },
        0
      );

      gsap.set(incoming, { autoAlpha: 0, y: yIn });

      slideTl.to(
        incoming,
        { autoAlpha: 1, y: 0, duration: 0.38, ease: "power3.out" },
        0.1
      );

      if (portrait) {
        slideTl.fromTo(
          portrait,
          { autoAlpha: 1, scale: 1, x: 0 },
          {
            autoAlpha: 0.9,
            scale: 1.01,
            x: portraitShift * 0.35,
            duration: 0.2,
            ease: "power1.inOut",
          },
          0
        );
        slideTl.to(
          portrait,
          {
            autoAlpha: 1,
            scale: 1,
            x: 0,
            duration: 0.36,
            ease: "power2.out",
          },
          0.16
        );
      }

      return true;
    },
  };

  function failOpen() {
    if (settled) return;
    settled = true;
    html.classList.remove("freedom-motion-pending", "freedom-motion-active");
    html.classList.add("freedom-motion-fallback");
    section.classList.add("is-portrait-in");
    section.querySelector(".freedom-inner")?.classList.add("is-visible");
    window.__sehamFreedomGsap.enabled = false;
    flushSlideDone();
    if (slideTl) {
      slideTl.kill();
      slideTl = null;
    }
  }

  if (reduceMotion || (perfDiag && perfDiag.gsap === false)) {
    failOpen();
    return;
  }

  if (!html.classList.contains("freedom-motion-pending")) {
    html.classList.add("freedom-motion-pending");
  }

  function siteRoot() {
    const self = Array.prototype.find.call(document.scripts, function (s) {
      return /freedom-motion\.js/.test(s.src || "");
    });
    return self && self.src ? self.src.replace(/js\/freedom-motion\.js.*$/, "") : "";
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

  function whenDecoded(img) {
    if (!img || img.tagName !== "IMG") return Promise.resolve();
    const done = function () {
      if (img.decode) return img.decode().catch(function () {});
      return Promise.resolve();
    };
    if (img.complete && img.naturalWidth > 0) return done();
    return new Promise(function (resolve) {
      img.addEventListener(
        "load",
        function () {
          done().finally(resolve);
        },
        { once: true }
      );
      img.addEventListener("error", resolve, { once: true });
    });
  }

  function collect() {
    const root = voicesRoot();
    const activeQuote = root
      ? root.querySelector(".freedom-quote.is-active")
      : null;
    return {
      portrait: portraitNode(),
      title: section.querySelector(".freedom-title-quiet--solo"),
      quote: activeQuote,
      prev: root ? root.querySelector("[data-freedom-prev]") : null,
      next: root ? root.querySelector("[data-freedom-next]") : null,
      meter: root ? root.querySelector(".freedom-meter") : null,
    };
  }

  function strip(nodes) {
    nodes.filter(Boolean).forEach(function (node) {
      gsap.set(node, { clearProps: "all" });
    });
  }

  function finishEntrance(nodes) {
    settled = true;
    html.classList.remove("freedom-motion-pending");
    html.classList.add("freedom-motion-settled");
    section.classList.add("is-portrait-in");
    section.querySelector(".freedom-inner")?.classList.add("is-visible");
    strip(nodes);
    window.__sehamFreedomGsap.enabled = true;
    window.__sehamFreedomMotion = true;
  }

  function runEntrance(gsap, ScrollTrigger) {
    if (entrancePlayed || settled) return;
    entrancePlayed = true;
    html.classList.add("freedom-motion-active");

    const t = collect();
    const lift = mobileMq.matches ? 11 : 14;
    /* Screen-right entry (toward portrait side in RTL + LTR editorial layouts) */
    const portraitFromX = mobileMq.matches ? 36 : 52;
    const portraitDur = mobileMq.matches ? 0.58 : 0.68;
    const textFade = mobileMq.matches ? 0.44 : 0.5;

    const quoteP = t.quote ? t.quote.querySelector("p") : null;
    const quoteAttr = t.quote ? t.quote.querySelector(".freedom-attr") : null;

    const animated = [t.portrait, t.title, t.quote, quoteP, quoteAttr, t.prev, t.next, t.meter];

    whenDecoded(t.portrait).then(function () {
    const tl = gsap.timeline({
      defaults: { ease: "power2.out" },
      onComplete() {
        finishEntrance(animated);
        html.classList.remove("freedom-motion-active");
      },
    });

    if (t.portrait) {
      gsap.set(t.portrait, { force3D: true });
      tl.fromTo(
        t.portrait,
        {
          autoAlpha: 0,
          x: portraitFromX,
          scale: 1.025,
          force3D: true,
        },
        {
          autoAlpha: 1,
          x: 0,
          scale: 1,
          duration: portraitDur,
          ease: "power2.out",
        },
        0
      );
    }

    if (t.title) {
      tl.fromTo(
        t.title,
        { autoAlpha: 0, y: lift },
        { autoAlpha: 1, y: 0, duration: textFade },
        0.14
      );
    }

    if (t.quote && quoteP) {
      gsap.set(t.quote, { autoAlpha: 1 });
      gsap.set(quoteP, { autoAlpha: 0, y: lift * 0.75 });
      if (quoteAttr) gsap.set(quoteAttr, { autoAlpha: 0, y: lift * 0.45 });

      tl.to(
        quoteP,
        { autoAlpha: 1, y: 0, duration: textFade, ease: "power2.out" },
        0.28
      );

      if (quoteAttr) {
        tl.to(
          quoteAttr,
          { autoAlpha: 1, y: 0, duration: textFade * 0.88, ease: "power2.out" },
          0.38
        );
      }
    } else if (t.quote) {
      tl.fromTo(
        t.quote,
        { autoAlpha: 0, y: lift * 0.65 },
        { autoAlpha: 1, y: 0, duration: textFade },
        0.28
      );
    }

    const chromeStart = mobileMq.matches ? 0.48 : 0.52;
    if (t.prev) {
      tl.fromTo(
        t.prev,
        { autoAlpha: 0, scale: 0.96 },
        { autoAlpha: 1, scale: 1, duration: 0.34, ease: "power2.out" },
        chromeStart
      );
    }
    if (t.next) {
      tl.fromTo(
        t.next,
        { autoAlpha: 0, scale: 0.96 },
        { autoAlpha: 1, scale: 1, duration: 0.34, ease: "power2.out" },
        chromeStart + 0.05
      );
    }
    if (t.meter) {
      tl.fromTo(
        t.meter,
        { autoAlpha: 0, y: 8 },
        { autoAlpha: 1, y: 0, duration: 0.36, ease: "power2.out" },
        chromeStart + 0.1
      );
    }
    });
  }

  function bindTrigger(gsap, ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);

    const fire = function () {
      runEntrance(gsap, ScrollTrigger);
    };

    ScrollTrigger.create({
      trigger: section,
      start: "top 82%",
      once: true,
      onEnter: fire,
    });

    requestAnimationFrame(function () {
      ScrollTrigger.refresh();
      const rect = section.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.82 && rect.bottom > 0) {
        fire();
      }
    });
  }

  const failSafe = window.setTimeout(function () {
    if (!entrancePlayed && !settled) failOpen();
  }, 9000);

  const root = siteRoot();

  Promise.resolve()
    .then(function () {
      if (window.gsap) return;
      return loadScript(root + "vendor/gsap.min.js?v=3.12.7");
    })
    .then(function () {
      if (window.ScrollTrigger) return;
      return loadScript(root + "vendor/ScrollTrigger.min.js?v=3.12.7");
    })
    .then(function () {
      const gsap = window.gsap;
      const ScrollTrigger = window.ScrollTrigger;
      if (!gsap || !ScrollTrigger) {
        failOpen();
        return;
      }
      window.clearTimeout(failSafe);
      const start = function () {
        bindTrigger(gsap, ScrollTrigger);
      };
      if (html.classList.contains("is-preloading")) {
        document.addEventListener("seham:preload-done", start, { once: true });
      } else {
        start();
      }
    })
    .catch(function () {
      window.clearTimeout(failSafe);
      failOpen();
    });
})();