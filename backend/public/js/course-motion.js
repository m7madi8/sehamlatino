/* Seham Latino | Online course page motion — GSAP + ScrollTrigger + Lenis */
(function () {
  if (!document.body || !document.body.classList.contains("page-online-course")) return;

  const html = document.documentElement;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const desktopScroll = finePointer && matchMedia("(min-width: 900px)").matches;

  html.classList.add("js-course-motion");

  const failSafe = window.setTimeout(function () {
    html.classList.remove("js-course-motion");
    html.classList.add("js-course-motion-ready");
  }, 2600);

  function siteRoot() {
    const scripts = Array.prototype.slice.call(document.scripts);
    const self = scripts.find(function (s) {
      return /course-motion\.js/.test(s.src || "");
    });
    if (!self || !self.src) return "";
    return self.src.replace(/js\/course-motion\.js.*$/, "");
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const existing = document.querySelector('script[src="' + src + '"]');
      if (existing) {
        if (existing.dataset.loaded === "1") return resolve();
        existing.addEventListener("load", function () {
          resolve();
        });
        existing.addEventListener("error", reject);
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

  function unlock() {
    window.clearTimeout(failSafe);
    html.classList.remove("js-course-motion");
    html.classList.add("js-course-motion-ready");
  }

  if (reduceMotion) {
    unlock();
    return;
  }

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
      if (!desktopScroll || window.__sehamLenis || typeof Lenis === "function") return;
      return loadScript(root + "vendor/lenis.min.js");
    })
    .then(runMotion)
    .catch(function () {
      unlock();
    });

  function ensureLenis(gsap, ScrollTrigger) {
    if (!desktopScroll) return null;
    if (window.__sehamLenis) {
      window.__sehamLenis.on("scroll", ScrollTrigger.update);
      return window.__sehamLenis;
    }
    if (typeof Lenis !== "function") return null;

    document.querySelectorAll("dialog").forEach(function (dialog) {
      dialog.setAttribute("data-lenis-prevent", "");
    });

    const lenis = new Lenis({
      lerp: 0.09,
      smoothWheel: true,
      syncTouch: false,
      wheelMultiplier: 0.9,
      touchMultiplier: 1,
      autoRaf: false,
      anchors: false,
    });
    window.__sehamLenis = lenis;
    lenis.on("scroll", ScrollTrigger.update);

    gsap.ticker.add(function (time) {
      lenis.raf(time * 1000);
    });
    gsap.ticker.lagSmoothing(0);

    const syncLock = function () {
      if (html.classList.contains("is-scroll-locked")) lenis.stop();
      else if (lenis.isStopped) lenis.start();
    };
    new MutationObserver(syncLock).observe(html, {
      attributes: true,
      attributeFilter: ["class"],
    });
    syncLock();
    return lenis;
  }

  function runMotion() {
    const gsap = window.gsap;
    if (!gsap || !window.ScrollTrigger) {
      unlock();
      return;
    }

    gsap.registerPlugin(window.ScrollTrigger);
    const ScrollTrigger = window.ScrollTrigger;

    gsap.defaults({ ease: "power3.out", duration: 0.8 });
    ScrollTrigger.defaults({ start: "top 85%", once: true });

    const lenis = ensureLenis(gsap, ScrollTrigger);
    const navOffset = function () {
      const header = document.querySelector(".site-header");
      return (header ? Math.ceil(header.getBoundingClientRect().height) : 72) + 16;
    };

    const revealTargets = gsap.utils.toArray(
      [
        ".course-hero__media",
        ".course-hero__copy > *",
        ".course-about__mast",
        ".course-about__body .course-prose > p",
        ".course-audience__layout",
        ".course-highlights > li",
        ".course-method__tips",
        ".course-outcomes",
        ".course-outcome-list > li",
        ".course-syllabus-block > .sl-section-index",
        ".course-syllabus-block > h3",
        ".course-stage",
        ".course-includes > li",
        ".course-enroll__panel > *",
      ].join(",")
    );

    gsap.set(revealTargets, { opacity: 0, y: finePointer ? 28 : 18 });
    gsap.set(".course-hero__media", { scale: 1.045, transformOrigin: "center center" });
    unlock();

    /* In-page anchors */
    document.querySelectorAll('.sl-course-nav a[href^="#"]').forEach(function (link) {
      link.addEventListener("click", function (event) {
        const target = document.querySelector(link.getAttribute("href"));
        if (!target) return;
        event.preventDefault();
        if (lenis && typeof lenis.scrollTo === "function") {
          lenis.scrollTo(target, { offset: -navOffset(), duration: 1.15 });
        } else {
          const top = target.getBoundingClientRect().top + window.scrollY - navOffset();
          window.scrollTo({ top: top, behavior: "smooth" });
        }
      });
    });

    /* Active section underline */
    const navLinks = gsap.utils.toArray(".sl-course-nav a[href^='#']");
    navLinks.forEach(function (link) {
      const section = document.querySelector(link.getAttribute("href"));
      if (!section) return;
      ScrollTrigger.create({
        trigger: section,
        start: "top 42%",
        end: "bottom 42%",
        onToggle: function (self) {
          if (self.isActive) {
            navLinks.forEach(function (l) {
              l.classList.toggle("is-active", l === link);
            });
          }
        },
      });
    });

    const dur = finePointer ? 0.85 : 0.65;
    const stagger = finePointer ? 0.08 : 0.05;

    function batchReveal(selector, opts) {
      const nodes = gsap.utils.toArray(selector);
      if (!nodes.length) return;
      const o = opts || {};
      ScrollTrigger.batch(nodes, {
        start: o.start || "top 88%",
        once: true,
        onEnter: function (batch) {
          gsap.to(batch, {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: o.duration || dur,
            stagger: o.stagger == null ? stagger : o.stagger,
            ease: "power3.out",
            overwrite: "auto",
          });
        },
      });
    }

    /* Hero */
    const heroMedia = document.querySelector(".course-hero__media");
    const heroCopy = gsap.utils.toArray(".course-hero__copy > *");
    const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });
    if (heroMedia) {
      heroTl.to(heroMedia, { opacity: 1, scale: 1, duration: 1.2, ease: "power2.out" }, 0);
    }
    if (heroCopy.length) {
      heroTl.to(
        heroCopy,
        { opacity: 1, y: 0, duration: 0.72, stagger: 0.075 },
        heroMedia ? "-=0.8" : 0
      );
    }

    batchReveal(".course-about__mast", { duration: 0.9 });
    batchReveal(".course-about__body .course-prose > p", { stagger: 0.1, start: "top 82%" });
    batchReveal(".course-audience__layout", { duration: 0.95 });
    batchReveal(".course-highlights > li", { stagger: 0.09 });
    batchReveal(".course-method__tips", { duration: 0.7 });
    batchReveal(".course-outcomes", { duration: 0.8 });
    batchReveal(".course-outcome-list > li", { stagger: 0.09, start: "top 86%" });
    batchReveal(".course-syllabus-block > .sl-section-index, .course-syllabus-block > h3", {
      stagger: 0.06,
    });
    batchReveal(".course-stage", { stagger: 0.07, start: "top 90%" });
    batchReveal(".course-includes > li", { stagger: 0.05, duration: 0.65 });
    batchReveal(".course-enroll__panel > *", { stagger: 0.08, duration: 0.85 });

    const stagesRoot = document.querySelector("[data-course-stages]");
    if (stagesRoot) {
      let t = 0;
      stagesRoot.addEventListener(
        "toggle",
        function () {
          window.clearTimeout(t);
          t = window.setTimeout(function () {
            ScrollTrigger.refresh();
          }, 520);
        },
        true
      );
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        ScrollTrigger.refresh();
      });
    }
    window.addEventListener(
      "load",
      function () {
        ScrollTrigger.refresh();
      },
      { once: true }
    );
  }
})();
