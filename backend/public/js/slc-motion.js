/* Seham Latino | Self development (.slc) — GSAP entrance (native motion) */
(function () {
  if (!document.body.classList.contains("page-index")) return;

  const section = document.querySelector("section.slc");
  if (!section || window.__sehamSlcMotionBoot) return;
  window.__sehamSlcMotionBoot = true;

  const motionQuery = new URLSearchParams(location.search).get("motion");
  if (motionQuery === "legacy" || motionQuery === "full" || motionQuery === "gsap") return;

  const html = document.documentElement;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const perfDiag = window.__sehamPerfDiag;
  const mobileMq = matchMedia("(max-width: 760px)");
  const rtl = section.getAttribute("dir") === "rtl";

  let entrancePlayed = false;
  let settled = false;

  function failOpen() {
    if (settled) return;
    settled = true;
    html.classList.remove("slc-motion-pending", "slc-motion-active");
    html.classList.add("slc-motion-fallback");
    window.__sehamSlcMotion = true;
  }

  if (reduceMotion || (perfDiag && perfDiag.gsap === false)) {
    failOpen();
    return;
  }

  if (!html.classList.contains("slc-motion-pending")) {
    html.classList.add("slc-motion-pending");
  }

  function siteRoot() {
    const self = Array.prototype.find.call(document.scripts, function (s) {
      return /slc-motion\.js/.test(s.src || "");
    });
    return self && self.src ? self.src.replace(/js\/slc-motion\.js.*$/, "") : "";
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
    const details = section.querySelector(".slc-details");
    return {
      portrait: section.querySelector(".slc-portrait img"),
      eyebrow: section.querySelector(".slc-eyebrow"),
      latin: section.querySelector(".slc-latin"),
      title: section.querySelector(".slc h2"),
      titleEm: section.querySelector(".slc h2 em"),
      lead: section.querySelector(".slc-lead"),
      details: details,
      sessionNum: details ? details.querySelector(".slc-number") : null,
      sessionMeta: details ? details.querySelector("div") : null,
      sessionFree: details ? details.querySelector(".slc-free") : null,
      cta: section.querySelector(".slc-cta"),
    };
  }

  function strip(nodes) {
    nodes.filter(Boolean).forEach(function (node) {
      gsap.set(node, { clearProps: "all" });
    });
  }

  function runEntrance(gsap, ScrollTrigger) {
    if (entrancePlayed || settled) return;
    entrancePlayed = true;
    html.classList.add("slc-motion-active");

    const t = collect();
    const lift = mobileMq.matches ? 8 : 12;
    const portraitDur = mobileMq.matches ? 0.82 : 0.98;
    const portraitOrigin = rtl ? "0% 100%" : "100% 100%";
    const portraitScaleXFrom = mobileMq.matches ? 0.72 : 0.66;
    const cutout = Boolean(section.querySelector(".slc-portrait.is-cutout"));

    const animated = [
      t.portrait,
      t.eyebrow,
      t.latin,
      t.title,
      t.titleEm,
      t.lead,
      t.sessionNum,
      t.sessionMeta,
      t.sessionFree,
      t.cta,
    ];

    whenDecoded(t.portrait).then(function () {
      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: function () {
          settled = true;
          html.classList.remove("slc-motion-pending", "slc-motion-active");
          html.classList.add("slc-motion-settled");
          strip(animated);
          window.__sehamSlcMotion = true;
        },
      });

      if (t.portrait) {
        gsap.set(t.portrait, {
          transformOrigin: cutout ? "50% 100%" : portraitOrigin,
          force3D: true,
        });
        if (cutout) {
          tl.fromTo(
            t.portrait,
            {
              autoAlpha: 0,
              scale: mobileMq.matches ? 1.02 : 1.03,
              force3D: true,
            },
            {
              autoAlpha: 1,
              scale: 1,
              duration: portraitDur,
              ease: "power3.out",
            },
            0
          );
        } else {
          tl.fromTo(
            t.portrait,
            {
              autoAlpha: 0,
              scaleX: portraitScaleXFrom,
              scaleY: mobileMq.matches ? 1.03 : 1.04,
              force3D: true,
            },
            {
              autoAlpha: 1,
              scaleX: 1,
              scaleY: 1,
              duration: portraitDur,
              ease: "power3.out",
            },
            0
          );
        }
      }

      if (t.latin) {
        tl.fromTo(
          t.latin,
          { autoAlpha: 0, y: lift * 0.55 },
          { autoAlpha: 1, y: 0, duration: mobileMq.matches ? 0.42 : 0.48 },
          0.14
        );
      }

      if (t.eyebrow) {
        tl.fromTo(
          t.eyebrow,
          { autoAlpha: 0, y: lift * 0.4 },
          { autoAlpha: 1, y: 0, duration: mobileMq.matches ? 0.38 : 0.44 },
          0.1
        );
      }

      if (t.title) {
        gsap.set(t.title, { autoAlpha: 1 });
        if (t.titleEm) gsap.set(t.titleEm, { autoAlpha: 0 });
        const titleLift = lift * 0.85;
        tl.fromTo(
          t.title,
          {
            clipPath: "inset(0 0 100% 0)",
            y: titleLift,
          },
          {
            clipPath: "inset(0 0 0 0)",
            y: 0,
            duration: mobileMq.matches ? 0.58 : 0.68,
            ease: "power4.out",
          },
          0.24
        );
        if (t.titleEm) {
          tl.fromTo(
            t.titleEm,
            { autoAlpha: 0, y: lift * 0.5 },
            { autoAlpha: 1, y: 0, duration: mobileMq.matches ? 0.45 : 0.52, ease: "power2.out" },
            0.36
          );
        }
      }

      if (t.lead) {
        tl.fromTo(
          t.lead,
          { autoAlpha: 0, y: lift * 0.65 },
          { autoAlpha: 1, y: 0, duration: mobileMq.matches ? 0.4 : 0.48 },
          0.4
        );
      }

      const detailStart = 0.5;
      if (t.sessionNum) {
        tl.fromTo(
          t.sessionNum,
          { autoAlpha: 0, y: lift * 0.35, scale: 0.96 },
          { autoAlpha: 1, y: 0, scale: 1, duration: 0.38, ease: "power2.out" },
          detailStart
        );
      }
      if (t.sessionMeta) {
        tl.fromTo(
          t.sessionMeta,
          { autoAlpha: 0, y: lift * 0.45 },
          { autoAlpha: 1, y: 0, duration: 0.4, ease: "power2.out" },
          detailStart + 0.07
        );
      }
      if (t.sessionFree) {
        tl.fromTo(
          t.sessionFree,
          { autoAlpha: 0, y: lift * 0.4, scale: 0.98 },
          { autoAlpha: 1, y: 0, scale: 1, duration: 0.42, ease: "power2.out" },
          detailStart + 0.16
        );
      }

      if (t.cta) {
        tl.fromTo(
          t.cta,
          { autoAlpha: 0, y: lift * 0.55, scale: 0.97 },
          { autoAlpha: 1, y: 0, scale: 1, duration: mobileMq.matches ? 0.4 : 0.46, ease: "power2.out" },
          detailStart + 0.28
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
      start: "top 85%",
      once: true,
      onEnter: fire,
    });

    requestAnimationFrame(function () {
      ScrollTrigger.refresh();
      const rect = section.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.85 && rect.bottom > 0) {
        fire();
      }
    });

    if (window.__sehamReveal) {
      window.__sehamReveal.bindScrollTriggerRefresh(ScrollTrigger);
    }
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