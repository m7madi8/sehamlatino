/* Public pages — subtle section scroll fades (GSAP ScrollTrigger) */
(function () {
  if (window.__sehamSectionReveal) return;

  const html = document.documentElement;
  const body = document.body;
  const motionQuery = new URLSearchParams(location.search).get("motion");
  if (motionQuery === "legacy" || motionQuery === "full" || motionQuery === "gsap") return;

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const START = (window.__sehamReveal && window.__sehamReveal.START) || "top 85%";
  const REVEAL_RATIO = (window.__sehamReveal && window.__sehamReveal.RATIO) || 0.85;
  const DURATION = 0.5;
  const TRAVEL = 16;
  const EASE = "power2.out";

  let gsapCtx = null;
  let bootFailTimer = 0;

  function failOpen() {
    html.classList.remove("js-seham-reveal-pending");
    html.classList.add("js-seham-reveal-fallback");
    if (gsapCtx) {
      gsapCtx.revert();
      gsapCtx = null;
    }
    document.querySelectorAll("[data-seham-reveal]").forEach(function (el) {
      el.classList.add("is-seham-reveal-done");
      if (window.gsap) window.gsap.set(el, { clearProps: "opacity,transform" });
    });
    window.clearTimeout(bootFailTimer);
  }

  function pageUsesDedicatedMotion() {
    if (
      body.classList.contains("page-about") ||
      body.classList.contains("page-checkout") ||
      body.classList.contains("page-register") ||
      body.classList.contains("page-lesson") ||
      body.classList.contains("page-library") ||
      body.classList.contains("page-account") ||
      body.classList.contains("page-contact")
    ) {
      return true;
    }
    if (html.classList.contains("js-program-motion-pending")) return true;
    if (html.classList.contains("js-course-motion-pending")) return true;
    if (html.classList.contains("js-program-motion-ready")) return true;
    if (html.classList.contains("js-course-motion-ready")) return true;
    return false;
  }

  if (reduceMotion || pageUsesDedicatedMotion()) {
    failOpen();
    return;
  }

  if (!html.classList.contains("js-seham-reveal-pending")) {
    html.classList.add("js-seham-reveal-pending");
  }

  function siteRoot() {
    const self = Array.prototype.find.call(document.scripts, function (s) {
      return /section-reveal\.js/.test(s.src || "");
    });
    return self && self.src ? self.src.replace(/js\/section-reveal\.js.*$/, "") : "";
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

  function isAboveRevealLine(el) {
    if (window.__sehamReveal) {
      const z = window.__sehamReveal.zone(el);
      return z === "above" || z === "in";
    }
    const rect = el.getBoundingClientRect();
    return rect.top < window.innerHeight * REVEAL_RATIO && rect.bottom > 0;
  }

  function sectionSkipped(section) {
    if (!(section instanceof HTMLElement)) return true;
    if (section.closest("header, footer, form, dialog, .site-header, .sl-footer")) return true;
    if (section.closest("[data-seham-reveal-skip], [data-checkout], .checkout-window")) return true;
    if (section.matches(
      ".home-hero, .academy, .seham-first-step, .freedom, .about-portrait, .closing-canvas, .final-cta, .ho, .editorial-story, .contact-form-section"
    )) return true;
    if (section.closest(".seham-first-step, .freedom, .about-portrait, .closing-canvas, .sip, .sl-course-v2")) {
      return true;
    }
    if (html.classList.contains("philosophy-motion-pending") && section.closest(".seham-first-step")) {
      return true;
    }
    if (html.classList.contains("freedom-motion-pending") && section.closest(".freedom")) return true;
    if (html.classList.contains("slc-motion-pending") && section.closest(".slc")) return true;
    if (html.classList.contains("couple-motion-pending") && section.closest(".couple, .chapter.couple")) {
      return true;
    }
    if (html.classList.contains("academy-motion-pending") && section.closest(".academy")) return true;
    if (section.querySelector("[data-reveal], [data-story]")) return true;
    if (section.querySelector("[data-seham-reveal]")) return true;
    return false;
  }

  function isDecorativeChild(el) {
    if (!(el instanceof HTMLElement)) return true;
    if (el.getAttribute("aria-hidden") === "true") return true;
    const cls = typeof el.className === "string" ? el.className : "";
    if (/__(media|bg)|hero-art|hero-stage|hero-picture|read-progress|flagship-media|soon-media|coach-hero__media/i.test(cls)) {
      return true;
    }
    if (el.matches("picture, video, img")) return true;
    return false;
  }

  function contentNodes(section) {
    const preferred = section.querySelector(
      ':scope > [class*="__copy"], :scope > .hero-words, :scope > .shell, :scope > .contact-doors-wrap, :scope > .opening-grid, :scope > .contact-doors'
    );
    if (preferred) return [preferred];

    return Array.prototype.filter.call(section.children, function (child) {
      return !isDecorativeChild(child);
    });
  }

  function settleNodes(gsap, nodes) {
    nodes.forEach(function (node) {
      node.classList.add("is-seham-reveal-done");
      node.removeAttribute("data-seham-reveal");
      if (gsap) gsap.set(node, { opacity: 1, y: 0, clearProps: "transform" });
    });
  }

  function armNodes(gsap, nodes) {
    const armed = [];
    nodes.forEach(function (node) {
      if (node.querySelector("[data-seham-reveal]")) return;
      if (isAboveRevealLine(node)) {
        settleNodes(gsap, [node]);
        return;
      }
      node.dataset.sehamReveal = "1";
      node.setAttribute("data-seham-reveal", "");
      node.classList.add("is-seham-reveal-armed");
      gsap.set(node, { opacity: 0, y: TRAVEL });
      armed.push(node);
    });
    return armed;
  }

  function mount(gsap, ScrollTrigger) {
    if (gsapCtx) {
      gsapCtx.revert();
      gsapCtx = null;
    }
    window.__sehamSectionReveal = true;

    gsapCtx = gsap.context(function () {
      if (body.classList.contains("page-privacy")) {
        document.querySelectorAll("[data-privacy-intro]").forEach(function (el) {
          gsap.fromTo(
            el,
            { opacity: 0 },
            { opacity: 1, duration: DURATION, ease: EASE, overwrite: "auto" },
          );
        });
      }

      if (body.classList.contains("page-index")) {
        const hero = document.querySelector(".home-hero[data-cinematic-hero]");
        const heroContent = hero && hero.querySelector(".hero-content");
        if (hero && heroContent) {
          gsap.to(heroContent, {
            opacity: 0,
            ease: "none",
            scrollTrigger: {
              trigger: hero,
              start: "top top",
              end: "bottom top",
              scrub: true,
              invalidateOnRefresh: true,
            },
          });
        }
      }

      const sections = document.querySelectorAll("main section, main.sl-programs > section");
      const allArmed = [];

      function revealBatch(batch) {
        gsap.to(batch, {
          opacity: 1,
          y: 0,
          duration: DURATION,
          ease: EASE,
          stagger: 0,
          overwrite: "auto",
          onComplete: function () {
            batch.forEach(function (node) {
              gsap.set(node, { clearProps: "transform", willChange: "auto" });
              node.classList.remove("is-seham-reveal-armed");
              node.classList.add("is-seham-reveal-done");
              node.removeAttribute("data-seham-reveal");
            });
          },
        });
      }

      sections.forEach(function (section) {
        if (sectionSkipped(section)) return;
        const nodes = contentNodes(section);
        if (!nodes.length) return;
        const armed = armNodes(gsap, nodes);
        if (!armed.length) return;
        allArmed.push.apply(allArmed, armed);
        ScrollTrigger.batch(armed, {
          start: START,
          once: true,
          onEnter: revealBatch,
        });
      });

      requestAnimationFrame(function () {
        ScrollTrigger.refresh();
        allArmed.forEach(function (node) {
          if (node.classList.contains("is-seham-reveal-done")) return;
          if (isAboveRevealLine(node)) revealBatch([node]);
        });
      });

      window.addEventListener("pageshow", function (event) {
        if (!event.persisted) return;
        ScrollTrigger.refresh();
        allArmed.forEach(function (node) {
          if (node.classList.contains("is-seham-reveal-done")) return;
          if (isAboveRevealLine(node)) revealBatch([node]);
        });
      });

      if (window.__sehamReveal) {
        window.__sehamReveal.bindScrollTriggerRefresh(ScrollTrigger, function () {
          allArmed.forEach(function (node) {
            if (node.classList.contains("is-seham-reveal-done")) return;
            if (isAboveRevealLine(node)) revealBatch([node]);
          });
        });
      } else {
        window.addEventListener("load", function () {
          ScrollTrigger.refresh();
        });
        if (document.fonts && document.fonts.ready) {
          document.fonts.ready.then(function () {
            ScrollTrigger.refresh();
          });
        }
      }
    });

    window.__sehamSectionRevealCleanup = function () {
      if (gsapCtx) {
        gsapCtx.revert();
        gsapCtx = null;
      }
      delete window.__sehamSectionReveal;
    };

    html.classList.remove("js-seham-reveal-pending");
    html.classList.add("js-seham-reveal-ready");
    window.clearTimeout(bootFailTimer);
  }

  function boot() {
    const root = siteRoot();
    bootFailTimer = window.setTimeout(failOpen, 8000);
    Promise.resolve()
      .then(function () {
        return window.gsap || loadScript(root + "vendor/gsap.min.js?v=3.12.7");
      })
      .then(function () {
        return window.ScrollTrigger || loadScript(root + "vendor/ScrollTrigger.min.js?v=3.12.7");
      })
      .then(function () {
        const gsap = window.gsap;
        const ScrollTrigger = window.ScrollTrigger;
        if (!gsap || !ScrollTrigger) {
          failOpen();
          return;
        }
        gsap.registerPlugin(ScrollTrigger);
        const go = function () {
          mount(gsap, ScrollTrigger);
        };
        if (html.classList.contains("is-preloading")) {
          document.addEventListener("seham:preload-done", go, { once: true });
        } else {
          go();
        }
      })
      .catch(failOpen);
  }

  window.__sehamSectionRevealBoot = boot;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();