/* Seham Latino | Homepage hero — GSAP + ScrollTrigger (native motion profile only) */
(function () {
  if (!document.body.classList.contains("page-index")) return;

  const hero = document.querySelector(".home-hero[data-cinematic-hero]");
  if (!hero || window.__sehamHeroCinema) return;

  const html = document.documentElement;

  function consumeHeroInstant() {
    try {
      if (sessionStorage.getItem("seham-hero-instant") === "1") {
        sessionStorage.removeItem("seham-hero-instant");
        return true;
      }
    } catch (e) {
      return false;
    }
    return false;
  }

  const motionQuery = new URLSearchParams(location.search).get("motion");
  const legacyStack =
    motionQuery === "legacy" || motionQuery === "full" || motionQuery === "gsap";
  if (legacyStack) return;

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const heroLangInstant =
    consumeHeroInstant() ||
    (html.classList.contains("hero-cinema-settled") &&
      !html.classList.contains("hero-cinema-pending"));
  const perfDiag = window.__sehamPerfDiag;
  const mobileMq = matchMedia("(max-width: 760px)");
  const desktopCampaignMq = matchMedia("(min-width: 1100px)");

  function campaignStillFlipX() {
    if (mobileMq.matches) return 1;
    if (html.getAttribute("dir") === "rtl") return 1;
    if (html.getAttribute("lang") === "en") return 1;
    return -1;
  }

  function showHeroCopyPlain(nodes) {
    nodes.filter(Boolean).forEach(function (node) {
      node.style.opacity = "1";
      node.style.visibility = "visible";
      node.style.transform = "none";
    });
  }

  function lockCampaignStillFlip(gsap, still) {
    if (!still) return;
    const flip = campaignStillFlipX();
    if (flip === 1) {
      if (gsap) {
        gsap.set(still, { scaleX: 1, scaleY: 1, clearProps: "scaleX,scaleY" });
      } else {
        still.style.removeProperty("transform");
      }
      return;
    }
    if (gsap) {
      gsap.set(still, {
        scaleX: flip,
        scaleY: 1,
        transformOrigin: "50% 50%",
        force3D: true,
      });
    } else {
      still.style.transform = "scaleX(-1)";
    }
  }

  let aborted = false;
  let activeTimeline = null;
  let settled = false;
  let failSafe = 0;

  function failOpen() {
    if (aborted) return;
    aborted = true;
    if (failSafe) {
      window.clearTimeout(failSafe);
      failSafe = 0;
    }
    activeTimeline?.kill();
    activeTimeline = null;
    html.classList.remove("hero-cinema-pending", "hero-cinema-active");
    html.classList.add("hero-cinema-fallback", "hero-cinema-settled", "hero-lang-skip");
    hero.classList.add("is-cinema-entered", "hero-cinema-copy-ready");
    showHeroCopyPlain([
      hero.querySelector(".hero-enter--2"),
      hero.querySelector(".hero-enter--3"),
      hero.querySelector(".hero-enter--4"),
    ]);
    lockHeroBackgroundStatic(null);
  }

  window.addEventListener("pageshow", function (event) {
    if (!event.persisted) return;
    html.classList.remove("hero-cinema-pending", "hero-cinema-active");
    html.classList.add("hero-cinema-settled", "hero-cinema-fallback");
    hero.classList.add("is-cinema-entered", "hero-cinema-copy-ready");
    showHeroCopyPlain([
      hero.querySelector(".hero-enter--2"),
      hero.querySelector(".hero-enter--3"),
      hero.querySelector(".hero-enter--4"),
    ]);
    lockHeroBackgroundStatic(window.gsap || null);
    if (window.ScrollTrigger) window.ScrollTrigger.refresh();
  });

  if (reduceMotion || (perfDiag && perfDiag.gsap === false) || heroLangInstant) {
    failOpen();
    return;
  }

  if (!html.classList.contains("hero-cinema-pending")) {
    html.classList.add("hero-cinema-pending");
  }

  if (document.fonts && document.fonts.load) {
    ["400 3.5rem \"Aref Ruqaa\"", "400 3.5rem \"Artistic Ruqaa\""].forEach(function (spec) {
      document.fonts.load(spec).catch(function () {});
    });
  }

  failSafe = window.setTimeout(function () {
    failSafe = 0;
    if (!settled) failOpen();
  }, 4500);

  function siteRoot() {
    const scripts = Array.prototype.slice.call(document.scripts);
    const self = scripts.find(function (s) {
      return /hero-cinema\.js/.test(s.src || "");
    });
    if (!self || !self.src) return "";
    return self.src.replace(/js\/hero-cinema\.js.*$/, "");
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const existing = document.querySelector('script[src="' + src + '"]');
      if (existing) {
        if (existing.dataset.loaded === "1") return resolve();
        existing.addEventListener("load", resolve);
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

  function waitHeroFonts() {
    if (!document.fonts || !document.fonts.load) {
      return Promise.resolve();
    }
    const specs = ['400 3.5rem "Aref Ruqaa"', '400 3.5rem "Artistic Ruqaa"'];
    return Promise.race([
      Promise.all(
        specs.map(function (spec) {
          return document.fonts.load(spec).catch(function () {});
        })
      ),
      new Promise(function (resolve) {
        window.setTimeout(resolve, 480);
      }),
    ]);
  }

  function waitHeroCue() {
    return new Promise(function (resolve) {
      if (!html.classList.contains("is-preloading")) {
        resolve();
        return;
      }
      document.addEventListener("seham:preload-done", resolve, { once: true });
    });
  }

  function lockHeroBackgroundStatic(gsap) {
    const still = hero.querySelector(".hero-still");
    const picture = hero.querySelector(".hero-picture");
    lockCampaignStillFlip(gsap, still);
    if (still && gsap) {
      gsap.set(still, {
        opacity: 1,
        y: 0,
        scaleY: 1,
        clearProps: "clip-path,filter",
        force3D: false,
      });
    } else if (still) {
      still.style.opacity = "1";
      still.style.removeProperty("transform");
      still.style.removeProperty("filter");
    }
    if (picture && gsap) {
      gsap.set(picture, { opacity: 1, y: 0, scale: 1, clearProps: "transform,clip-path", force3D: false });
    } else if (picture) {
      picture.style.opacity = "1";
      picture.style.transform = "none";
    }
    if (still && !gsap) lockCampaignStillFlip(null, still);
  }

  function lockCopyVisible(gsap, nodes) {
    nodes.filter(Boolean).forEach(function (node) {
      gsap.set(node, {
        opacity: 1,
        visibility: "visible",
        clearProps: "transform,x,y,scale",
      });
    });
  }

  function finishHero(gsap) {
    if (settled) return;
    settled = true;
    aborted = true;
    window.clearTimeout(failSafe);

    const still = hero.querySelector(".hero-still");
    const picture = hero.querySelector(".hero-picture");
    const h1 = hero.querySelector(".hero-enter--2");
    const lede = hero.querySelector(".hero-enter--3");
    const actions = hero.querySelector(".hero-enter--4");

    html.classList.remove("hero-cinema-pending", "hero-cinema-active", "hero-cinema-fallback");
    html.classList.add("hero-cinema-settled");
    hero.classList.add("is-cinema-entered", "hero-cinema-copy-ready");

    showHeroCopyPlain([h1, lede, actions]);
    if (gsap) {
      lockCopyVisible(gsap, [h1, lede, actions]);
      lockHeroBackgroundStatic(gsap);
    } else {
      lockHeroBackgroundStatic(null);
    }
  }

  function runSequence(gsap, ScrollTrigger) {
    if (aborted || settled) return;
    gsap.registerPlugin(ScrollTrigger);
    window.__sehamHeroCinema = true;
    html.classList.add("hero-cinema-active");
    html.classList.remove("hero-cinema-fallback");

    const rtl = html.getAttribute("dir") === "rtl";
    const stage = hero.querySelector(".hero-stage");
    const picture = hero.querySelector(".hero-picture");
    const still = hero.querySelector(".hero-still");
    const h1 = hero.querySelector(".hero-enter--2");
    const lede = hero.querySelector(".hero-enter--3");
    const actions = hero.querySelector(".hero-enter--4");
    const copyTargets = [h1, lede, actions].filter(Boolean);

    const driftY = mobileMq.matches ? 10 : 16;
    const driftX = rtl ? -10 : 10;

    lockHeroBackgroundStatic(gsap);

    const copyFrom = desktopCampaignMq.matches
      ? { autoAlpha: 0, force3D: true }
      : { autoAlpha: 0, y: driftY * 0.65, x: driftX * 0.35, force3D: true };

    if (copyTargets.length) {
      gsap.set(copyTargets, copyFrom);
    }

    const easeSilk = "power2.out";

    const tl = gsap.timeline({
      defaults: { ease: easeSilk },
      onComplete: function () {
        finishHero(gsap);
        ScrollTrigger.refresh();
      },
    });
    activeTimeline = tl;

    if (h1) {
      tl.to(
        h1,
        {
          autoAlpha: 1,
          y: 0,
          x: 0,
          duration: 0.74,
          ease: "power3.out",
        },
        0.05
      );
    }

    if (lede) {
      tl.to(
        lede,
        {
          autoAlpha: 1,
          y: 0,
          x: 0,
          duration: 0.62,
          ease: "power2.out",
        },
        h1 ? "-=0.38" : 0.2
      );
    }

    if (actions) {
      tl.to(
        actions,
        {
          autoAlpha: 1,
          y: 0,
          x: 0,
          duration: 0.54,
          ease: "power2.out",
        },
        lede ? "-=0.42" : 0.35
      );
    }
  }

  function boot() {
    Promise.all([waitHeroCue(), waitHeroFonts()])
      .then(function () {
        const gsap = window.gsap;
        const ScrollTrigger = window.ScrollTrigger;
        if (!gsap || !ScrollTrigger) {
          failOpen();
          return;
        }
        runSequence(gsap, ScrollTrigger);
      })
      .catch(failOpen);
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
    .then(boot)
    .catch(failOpen);
})();