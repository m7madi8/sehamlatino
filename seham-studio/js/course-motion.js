/* Seham Latino | Lady Style Online (course page) — GSAP + ScrollTrigger, single Lenis */
(function initCourseMotion() {
  if (!document.body || !document.body.classList.contains("page-online-course")) return;
  if (window.__sehamCourseMotionBoot) return;
  window.__sehamCourseMotionBoot = true;

  const html = document.documentElement;
  const scope = document.querySelector(".sl-course-v2");
  if (!scope) return;

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const mobile = matchMedia("(max-width: 760px)").matches;
  const rtl = html.getAttribute("dir") === "rtl";

  const DURATION = mobile ? 0.9 : 1.05;
  const TRAVEL = mobile ? 18 : 28;
  const STAGGER = mobile ? 0.08 : 0.1;
  const EASE = "power3.out";
  const START = "top 85%";

  let settled = false;
  let gsapCtx = null;

  function failOpen() {
    if (settled) return;
    settled = true;
    html.classList.remove("js-course-motion-pending", "js-course-motion-active");
    html.classList.add("js-course-motion-ready", "js-course-motion-fallback");
    if (gsapCtx) gsapCtx.revert();
  }

  if (reduceMotion) {
    failOpen();
    return;
  }

  if (!html.classList.contains("js-course-motion-pending")) {
    html.classList.add("js-course-motion-pending");
  }

  const failSafe = window.setTimeout(failOpen, 2800);

  function siteRoot() {
    const self = Array.prototype.find.call(document.scripts, function (s) {
      return /course-motion\.js/.test(s.src || "");
    });
    return self && self.src ? self.src.replace(/js\/course-motion\.js.*$/, "") : "";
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

  function markRevealTargets() {
    const map = [
      [".sl-section-index", "label"],
      [".course-about__mast h2, .course-method--highlights h2, .course-enroll__mast h2", "heading"],
      [".course-about__body .course-prose > p", "para"],
      ["#audience .course-about__layout", "block"],
      [".course-highlights > li", "feature"],
      [".course-method__tips", "accordion"],
      [".course-syllabus-block > .sl-section-index", "label"],
      [".course-syllabus-block > h3", "heading"],
      [".course-stage", "stage"],
      [".course-stage__lessons > li", "lesson"],
      [".course-includes > li", "include"],
      [".course-enroll__panel", "enroll"],
      [".course-band.course-about, .course-band.course-audience, .course-band.course-curriculum, .course-band.course-enroll", "rule-band"],
    ];
    map.forEach(function (pair) {
      scope.querySelectorAll(pair[0]).forEach(function (el) {
        if (!el.hasAttribute("data-reveal")) el.setAttribute("data-reveal", pair[1]);
      });
    });
    const heroCopy = scope.querySelector(".course-hero__copy");
    const heroMedia = scope.querySelector(".course-hero__media");
    if (heroCopy) heroCopy.setAttribute("data-reveal", "hero-copy");
    if (heroMedia) heroMedia.setAttribute("data-reveal", "hero-media");
  }

  function wrapHeroTitleLines(h1) {
    if (!h1 || h1.dataset.cmWrapped === "1") return [];
    h1.dataset.cmWrapped = "1";
    const inners = [];
    const parts = [];
    h1.childNodes.forEach(function (node) {
      if (node.nodeName === "BR") {
        parts.push({ type: "br" });
        return;
      }
      if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
        parts.push({ type: "text", value: node.textContent });
        return;
      }
      if (node.nodeType === Node.ELEMENT_NODE) {
        parts.push({ type: "el", el: node });
      }
    });

    h1.textContent = "";
    parts.forEach(function (part) {
      if (part.type === "br") {
        h1.appendChild(document.createElement("br"));
        return;
      }
      const line = document.createElement("span");
      line.className = "cm-hero-line";
      const inner = document.createElement("span");
      inner.className = "cm-hero-line__inner";
      if (part.type === "text") inner.textContent = part.value;
      else inner.appendChild(part.el);
      line.appendChild(inner);
      h1.appendChild(line);
      inners.push(inner);
    });
    return inners;
  }

  function bindLenis(ScrollTrigger) {
    const lenis = window.__sehamLenis;
    if (lenis) {
      lenis.on("scroll", ScrollTrigger.update);
      return lenis;
    }
    window.addEventListener("scroll", ScrollTrigger.update, { passive: true });
    return null;
  }

  function scrollToSection(target, offset) {
    const lenis = window.__sehamLenis;
    if (lenis && typeof lenis.scrollTo === "function") {
      lenis.scrollTo(target, { offset: offset, duration: 1.15 });
      return;
    }
    const y = window.scrollY + target.getBoundingClientRect().top + offset;
    window.scrollTo({ top: y, behavior: "smooth" });
  }

  function navOffset() {
    const header = document.querySelector(".site-header");
    return (header ? Math.ceil(header.getBoundingClientRect().height) : 72) + 16;
  }

  function initNavIndicator(gsap, nav) {
    if (!nav) return;
    let indicator = nav.querySelector(".sl-course-nav__indicator");
    if (!indicator) {
      indicator = document.createElement("span");
      indicator.className = "sl-course-nav__indicator";
      indicator.setAttribute("aria-hidden", "true");
      nav.appendChild(indicator);
    }
    const links = gsap.utils.toArray('a[href^="#"]', nav);
    if (!links.length) return;

    function moveTo(link) {
      if (!link) return;
      const navRect = nav.getBoundingClientRect();
      const linkRect = link.getBoundingClientRect();
      const x = linkRect.left - navRect.left + nav.scrollLeft;
      gsap.to(indicator, {
        x: x,
        width: linkRect.width,
        duration: 0.55,
        ease: EASE,
        overwrite: "auto",
      });
    }

    let active = links.find(function (l) {
      return l.classList.contains("is-active");
    });
    if (active) moveTo(active);
    else {
      gsap.set(indicator, { width: 0, opacity: 0 });
    }

    links.forEach(function (link) {
      const section = document.querySelector(link.getAttribute("href"));
      if (!section) return;
      window.ScrollTrigger.create({
        trigger: section,
        start: "top 42%",
        end: "bottom 42%",
        onToggle: function (self) {
          if (!self.isActive) return;
          links.forEach(function (l) {
            l.classList.toggle("is-active", l === link);
          });
          gsap.to(indicator, { opacity: 1, duration: 0.35, ease: EASE });
          moveTo(link);
        },
      });
    });
  }

  function refreshLater(ScrollTrigger, gsap, scopeEl) {
    const bumpInView = function () {
      if (window.__sehamReveal && gsap) {
        window.__sehamReveal.gsapSettleInView(gsap, "[data-reveal]", scopeEl);
      }
    };
    if (window.__sehamReveal) {
      window.__sehamReveal.bindScrollTriggerRefresh(ScrollTrigger, bumpInView);
    } else if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        ScrollTrigger.refresh();
        bumpInView();
      });
    }
    const video = scopeEl.querySelector(".course-hero__media video");
    if (video) {
      const bump = function () {
        ScrollTrigger.refresh();
        bumpInView();
      };
      video.addEventListener("loadeddata", bump, { once: true });
      video.addEventListener("loadedmetadata", bump, { once: true });
    }
    window.addEventListener(
      "load",
      function () {
        ScrollTrigger.refresh();
        bumpInView();
      },
      { once: true }
    );
  }

  function runMotion() {
    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    if (!gsap || !ScrollTrigger) {
      failOpen();
      return;
    }

    gsap.registerPlugin(ScrollTrigger);
    markRevealTargets();
    html.classList.add("js-course-motion-active");

    const lenis = bindLenis(ScrollTrigger);
    gsap.defaults({ ease: EASE, duration: DURATION });
    ScrollTrigger.defaults({ start: START, once: true });

    gsapCtx = gsap.context(function () {
      /* —— Hero load —— */
      const hero = scope.querySelector(".course-hero");
      const heroMedia = scope.querySelector(".course-hero__media");
      const heroCopy = scope.querySelector(".course-hero__copy");
      const h1 = scope.querySelector(".course-hero h1");
      const titleLines = wrapHeroTitleLines(h1);

      const heroParts = {
        edition: heroCopy && heroCopy.querySelector(".sl-edition"),
        eyebrow: heroCopy && heroCopy.querySelector(".eyebrow"),
        lede: heroCopy && heroCopy.querySelector(".course-hero__lede"),
        facts: heroCopy && heroCopy.querySelector(".course-facts"),
        price: heroCopy && heroCopy.querySelector(".course-price"),
        actions: heroCopy && heroCopy.querySelector(".course-hero__actions"),
        fine: heroCopy && heroCopy.querySelector(".fine"),
      };

      const heroTl = gsap.timeline({ defaults: { ease: EASE } });

      if (heroCopy) {
        gsap.set(heroCopy, { opacity: 0, y: TRAVEL });
      }
      if (heroMedia) {
        gsap.set(heroMedia, {
          clipPath: "inset(12% 8% 12% 8% round 18px)",
          scale: 1.08,
          transformOrigin: "center center",
          opacity: 1,
        });
      }
      if (titleLines.length) {
        gsap.set(titleLines, { yPercent: 110, opacity: 0 });
      }
      gsap.set(
        [heroParts.edition, heroParts.eyebrow, heroParts.lede, heroParts.facts, heroParts.price, heroParts.actions, heroParts.fine].filter(
          Boolean
        ),
        { opacity: 0, y: mobile ? 14 : 22 }
      );

      if (heroCopy) {
        heroTl.to(heroCopy, { opacity: 1, y: 0, duration: 1.1 }, 0);
      }
      if (titleLines.length) {
        heroTl.to(
          titleLines,
          { yPercent: 0, opacity: 1, duration: 1, stagger: 0.11 },
          0.12
        );
      }
      heroTl.to(
        [heroParts.eyebrow, heroParts.lede].filter(Boolean),
        { opacity: 1, y: 0, duration: 0.95, stagger: 0.09 },
        titleLines.length ? "-=0.55" : 0.2
      );
      heroTl.to(
        heroParts.facts,
        { opacity: 1, y: 0, duration: 0.9 },
        "-=0.65"
      );
      heroTl.to(
        [heroParts.price, heroParts.actions, heroParts.fine].filter(Boolean),
        { opacity: 1, y: 0, duration: 0.95, stagger: 0.08 },
        "-=0.7"
      );
      if (heroMedia) {
        heroTl.to(
          heroMedia,
          {
            clipPath: "inset(0% 0% 0% 0% round 18px)",
            scale: 1,
            duration: 1.2,
            ease: EASE,
          },
          0.05
        );
      }

      function runFactCountUp() {
        const facts = scope.querySelector(".course-facts");
        if (!facts) return;
        const items = gsap.utils.toArray("b", facts);
        const specs = [
          { end: 10, decimals: 0 },
          { end: 3.5, decimals: 1 },
          { end: 12, decimals: 0 },
        ];
        items.forEach(function (b, i) {
          const spec = specs[i];
          if (!spec) return;
          const proxy = { val: 0 };
          gsap.to(proxy, {
            val: spec.end,
            duration: 1.15,
            ease: EASE,
            delay: i * 0.08,
            onUpdate: function () {
              b.textContent =
                spec.decimals > 0 ? proxy.val.toFixed(1) : String(Math.round(proxy.val));
            },
          });
        });
      }

      if (heroParts.facts) {
        heroTl.add(runFactCountUp, "-=0.35");
      }

      /* —— In-page nav —— */
      const nav = document.querySelector(".sl-course-nav");
      initNavIndicator(gsap, nav);
      if (nav) {
        nav.querySelectorAll('a[href^="#"]').forEach(function (link) {
          link.addEventListener("click", function (e) {
            const target = document.querySelector(link.getAttribute("href"));
            if (!target) return;
            e.preventDefault();
            scrollToSection(target, -navOffset());
          });
        });
      }

      function revealUp(nodes, opts) {
        const list = gsap.utils.toArray(nodes);
        if (!list.length) return;
        const o = opts || {};
        gsap.set(list, { opacity: 0, y: o.y == null ? TRAVEL : o.y });
        ScrollTrigger.batch(list, {
          start: o.start || START,
          once: true,
          onEnter: function (batch) {
            gsap.to(batch, {
              opacity: 1,
              y: 0,
              duration: o.duration || DURATION,
              stagger: o.stagger == null ? STAGGER : o.stagger,
              ease: EASE,
              overwrite: "auto",
            });
          },
        });
      }

      revealUp('[data-reveal="label"]', { y: mobile ? 12 : 18, stagger: 0.06, duration: 0.85 });

      gsap.utils.toArray('[data-reveal="heading"]').forEach(function (heading) {
        gsap.set(heading, { clipPath: "inset(100% 0% 0% 0%)", y: mobile ? 10 : 16, opacity: 0 });
        ScrollTrigger.create({
          trigger: heading,
          start: START,
          once: true,
          onEnter: function () {
            gsap.to(heading, {
              clipPath: "inset(0% 0% 0% 0%)",
              y: 0,
              opacity: 1,
              duration: 1.05,
              ease: EASE,
            });
          },
        });
      });

      revealUp('[data-reveal="para"]', { stagger: 0.1 });
      revealUp('[data-reveal="block"]', { duration: 1.05 });
      revealUp('[data-reveal="feature"]', { stagger: 0.1, duration: 0.95 });
      revealUp('[data-reveal="stage"]', { stagger: 0.09 });
      revealUp('[data-reveal="lesson"]', { stagger: 0.07, start: START });
      revealUp('[data-reveal="include"]', { stagger: 0.08 });

      gsap.utils.toArray('[data-reveal="rule-band"]').forEach(function (band, index) {
        if (index === 0) return;
        band.setAttribute("data-reveal-rule", "1");
        gsap.set(band, { "--cm-rule-scale": 0 });
        band.style.setProperty("--cm-rule-scale", "0");
        ScrollTrigger.create({
          trigger: band,
          start: START,
          once: true,
          onEnter: function () {
            gsap.to(band, {
              "--cm-rule-scale": 1,
              duration: 1,
              ease: EASE,
            });
          },
        });
      });

      const enroll = scope.querySelector('[data-reveal="enroll"]');
      if (enroll) {
        gsap.set(enroll, { opacity: 0, y: TRAVEL });
        ScrollTrigger.create({
          trigger: enroll,
          start: START,
          once: true,
          onEnter: function () {
            gsap.to(enroll, {
              opacity: 1,
              y: 0,
              duration: 1.1,
              ease: EASE,
            });
          },
        });
      }

      /* Accordion icon rotate (tips) */
      scope.querySelectorAll(".course-method__tips").forEach(function (details) {
        const summary = details.querySelector("summary");
        const mark = summary && summary.querySelector("span[aria-hidden='true']");
        if (!mark) return;
        const spin = function () {
          gsap.to(mark, { rotate: details.open ? 45 : 0, duration: 0.45, ease: EASE });
        };
        details.addEventListener("toggle", spin);
        spin();
      });

      scope.querySelectorAll(".course-stage").forEach(function (details) {
        const icon = details.querySelector(".course-stage__icon");
        if (!icon) return;
        const spin = function () {
          gsap.to(icon, { rotate: details.open ? 6 : 0, scale: details.open ? 1.04 : 1, duration: 0.5, ease: EASE });
        };
        details.addEventListener("toggle", spin);
        spin();
      });
    }, scope);

    window.clearTimeout(failSafe);
    settled = true;
    html.classList.remove("js-course-motion-pending");
    html.classList.add("js-course-motion-ready");
    refreshLater(ScrollTrigger, gsap, scope);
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
    .then(runMotion)
    .catch(failOpen);
})();