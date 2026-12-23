/* Seham Latino | Program pages (coaching, classes, self-training) — same rhythm as online course */
(function initProgramMotion() {
  const body = document.body;
  if (!body) return;
  if (body.classList.contains("page-online-course")) return;
  if (!body.classList.contains("page-coaching") && !body.classList.contains("page-classes")) return;
  if (window.__sehamProgramMotionBoot) return;
  window.__sehamProgramMotionBoot = true;

  const scope = document.querySelector(".sl-programs");
  if (!scope) return;

  const html = document.documentElement;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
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
    html.classList.remove("js-program-motion-pending", "js-program-motion-active");
    html.classList.add("js-program-motion-ready", "js-program-motion-fallback");
    if (gsapCtx) gsapCtx.revert();
  }

  if (reduceMotion) {
    failOpen();
    return;
  }

  if (!html.classList.contains("js-program-motion-pending")) {
    html.classList.add("js-program-motion-pending");
  }

  const failSafe = window.setTimeout(failOpen, 2800);

  function siteRoot() {
    const self = Array.prototype.find.call(document.scripts, function (s) {
      return /program-motion\.js/.test(s.src || "");
    });
    return self && self.src ? self.src.replace(/js\/program-motion\.js.*$/, "") : "";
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

  function wrapHeroTitleLines(h1) {
    if (!h1 || h1.dataset.cmWrapped === "1") return [];
    h1.dataset.cmWrapped = "1";
    const inners = [];
    const parts = [];
    h1.childNodes.forEach(function (node) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent || "";
        text.split(/\n/).forEach(function (line, i, arr) {
          if (line) parts.push({ type: "text", value: line });
          if (i < arr.length - 1) parts.push({ type: "br" });
        });
        return;
      }
      if (node.nodeType === Node.ELEMENT_NODE && node.tagName === "BR") {
        parts.push({ type: "br" });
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

  function markRevealTargets() {
    const map = [
      [".sl-section-index, .lsp-path__head, .coach-what__mast, .coach-offer__mast", "label"],
      [
        ".lsp-path h2, .coach-section h2, .coach-what h2, .coach-band > h2, .coach-form-section > h2",
        "heading",
      ],
      [
        ".coach-prose > p, .lsp-policy > p, .lsp-note, .coach-what__lede, .coach-form-intro",
        "para",
      ],
      [
        ".lsp-offer, .lsp-path-card, .coach-what__rows, .coach-topics, .coach-meet, .coach-quote",
        "block",
      ],
      [
        ".coach-pack, .lsp-facts, .coach-path-grid .coach-stat, .coach-what__row, .couples-pack",
        "card",
      ],
      [".lsp-path, .coach-path", "rule-band"],
      [".coach-section, .coach-band, .coach-path, .coach-form-section", "section"],
    ];
    map.forEach(function (pair) {
      scope.querySelectorAll(pair[0]).forEach(function (el) {
        if (!el.hasAttribute("data-reveal")) el.setAttribute("data-reveal", pair[1]);
      });
    });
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
      lenis.scrollTo(target, { offset: offset, duration: 1.1 });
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
        x: rtl ? -x : x,
        width: linkRect.width,
        duration: 0.55,
        ease: EASE,
        overwrite: true,
      });
    }

    moveTo(links.find(function (a) { return a.getAttribute("aria-current") === "page"; }) || links[0]);

    links.forEach(function (link) {
      const hash = link.getAttribute("href");
      if (!hash || hash === "#") return;
      const section = document.querySelector(hash);
      if (!section) return;
      window.ScrollTrigger.create({
        trigger: section,
        start: "top 42%",
        end: "bottom 42%",
        onToggle: function (self) {
          if (self.isActive) moveTo(link);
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
      return;
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        ScrollTrigger.refresh();
        bumpInView();
      });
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
    html.classList.add("js-program-motion-active");

    const lenis = bindLenis(ScrollTrigger);
    gsap.defaults({ ease: EASE, duration: DURATION });
    ScrollTrigger.defaults({ start: START, once: true });

    gsapCtx = gsap.context(function () {
      const lift = mobile ? 14 : 22;
      const coachHero = scope.querySelector(".coach-hero");
      const lspHero = scope.querySelector(".lsp-hero");

      if (coachHero) {
        const heroCopy = coachHero.querySelector(".coach-hero__copy");
        const heroMedia = coachHero.querySelector(".coach-hero__media");
        const h1 = coachHero.querySelector("h1");
        const titleLines = wrapHeroTitleLines(h1);
        const parts = {
          edition: heroCopy && heroCopy.querySelector(".sl-edition"),
          kicker: heroCopy && heroCopy.querySelector(".coach-hero__kicker"),
          lede: heroCopy && heroCopy.querySelector(".coach-hero__lede"),
          pills: heroCopy && heroCopy.querySelector(".coach-pills"),
          actions: heroCopy && heroCopy.querySelector(".coach-hero__actions"),
        };

        const heroTl = gsap.timeline({ defaults: { ease: EASE } });
        if (heroCopy) gsap.set(heroCopy, { opacity: 0, y: TRAVEL });
        if (heroMedia) {
          gsap.set(heroMedia, {
            clipPath: "inset(10% 6% 10% 6% round 16px)",
            scale: 1.06,
            transformOrigin: "center center",
          });
        }
        if (titleLines.length) gsap.set(titleLines, { yPercent: 110, opacity: 0 });
        gsap.set(
          [parts.edition, parts.kicker, parts.lede, parts.pills, parts.actions].filter(Boolean),
          { opacity: 0, y: lift }
        );

        if (heroCopy) heroTl.to(heroCopy, { opacity: 1, y: 0, duration: 1.05 }, 0);
        if (titleLines.length) {
          heroTl.to(titleLines, { yPercent: 0, opacity: 1, duration: 0.95, stagger: 0.1 }, 0.1);
        }
        heroTl.to(
          [parts.edition, parts.kicker, parts.lede].filter(Boolean),
          { opacity: 1, y: 0, duration: 0.9, stagger: 0.08 },
          titleLines.length ? "-=0.5" : 0.15
        );
        heroTl.to([parts.pills, parts.actions].filter(Boolean), { opacity: 1, y: 0, duration: 0.85, stagger: 0.08 }, "-=0.55");
        if (heroMedia) {
          heroTl.to(
            heroMedia,
            { clipPath: "inset(0% 0% 0% 0% round 16px)", scale: 1, duration: 1.1 },
            0.05
          );
        }
      } else if (lspHero) {
        const h1 = lspHero.querySelector("h1");
        const titleLines = wrapHeroTitleLines(h1);
        const edition = lspHero.querySelector(".lsp-hero__edition");
        const ledes = gsap.utils.toArray(".lsp-hero__lede", lspHero);

        const heroTl = gsap.timeline({ defaults: { ease: EASE } });
        gsap.set(lspHero, { opacity: 0, y: TRAVEL * 0.75 });
        if (titleLines.length) gsap.set(titleLines, { yPercent: 110, opacity: 0 });
        gsap.set([edition].concat(ledes).filter(Boolean), { opacity: 0, y: lift });

        heroTl.to(lspHero, { opacity: 1, y: 0, duration: 1 }, 0);
        if (titleLines.length) {
          heroTl.to(titleLines, { yPercent: 0, opacity: 1, duration: 0.95, stagger: 0.09 }, 0.12);
        }
        heroTl.to([edition].concat(ledes).filter(Boolean), { opacity: 1, y: 0, duration: 0.9, stagger: 0.08 }, "-=0.45");
      }

      const nav = scope.querySelector(".sl-coaching-nav") || document.querySelector(".sl-coaching-nav");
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
      revealUp('[data-reveal="block"]', { duration: 1 });
      revealUp('[data-reveal="card"]', { stagger: 0.09 });
      revealUp('[data-reveal="para"]', { stagger: 0.08 });
      revealUp('[data-reveal="section"]', { stagger: 0.05, start: START });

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
              duration: 1.02,
              ease: EASE,
            });
          },
        });
      });

      gsap.utils.toArray('[data-reveal="rule-band"]').forEach(function (band, index) {
        if (index === 0) return;
        band.setAttribute("data-reveal-rule", "1");
        band.style.setProperty("--cm-rule-scale", "0");
        ScrollTrigger.create({
          trigger: band,
          start: START,
          once: true,
          onEnter: function () {
            gsap.to(band, {
              "--cm-rule-scale": 1,
              duration: 0.95,
              ease: EASE,
            });
          },
        });
      });
    }, scope);

    window.clearTimeout(failSafe);
    settled = true;
    html.classList.remove("js-program-motion-pending");
    html.classList.add("js-program-motion-ready");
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