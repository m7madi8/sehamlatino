/* Seham Latino | Couples dance — GSAP entrance (native motion) */
(function () {
  if (!document.body.classList.contains("page-index")) return;

  const section = document.querySelector("section.chapter.couple");
  if (!section || window.__sehamCoupleMotionBoot) return;
  window.__sehamCoupleMotionBoot = true;

  const motionQuery = new URLSearchParams(location.search).get("motion");
  if (motionQuery === "legacy" || motionQuery === "full" || motionQuery === "gsap") return;

  const html = document.documentElement;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const perfDiag = window.__sehamPerfDiag;
  const mobileMq = matchMedia("(max-width: 760px)");
  const rtl = html.getAttribute("dir") === "rtl";

  let entrancePlayed = false;
  let settled = false;

  function failOpen() {
    if (settled) return;
    settled = true;
    html.classList.remove("couple-motion-pending", "couple-motion-active");
    html.classList.add("couple-motion-fallback");
    window.__sehamCoupleMotion = true;
  }

  if (reduceMotion || (perfDiag && perfDiag.gsap === false)) {
    failOpen();
    return;
  }

  if (!html.classList.contains("couple-motion-pending")) {
    html.classList.add("couple-motion-pending");
  }

  function siteRoot() {
    const self = Array.prototype.find.call(document.scripts, function (s) {
      return /couple-motion\.js/.test(s.src || "");
    });
    return self && self.src ? self.src.replace(/js\/couple-motion\.js.*$/, "") : "";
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
    const intro = section.querySelector(".intro");
    const gesture = section.querySelector(".gold-gesture");
    return {
      title: intro ? intro.querySelector("h2") : null,
      sub: intro ? intro.querySelector(".sub") : null,
      body: intro ? intro.querySelector(".bodycopy") : null,
      cta: intro ? intro.querySelector(".cta") : null,
      photo: section.querySelector(".couple-photo"),
      shadow: section.querySelector(".couple-shadow"),
      gesture: gesture,
      gesturePaths: gesture
        ? Array.prototype.slice.call(gesture.querySelectorAll("path"))
        : [],
    };
  }

  function strip(nodes) {
    nodes.filter(Boolean).forEach(function (node) {
      gsap.set(node, { clearProps: "all" });
    });
  }

  function runEntrance(gsap) {
    if (entrancePlayed || settled) return;
    entrancePlayed = true;
    html.classList.add("couple-motion-active");

    const t = collect();
    const lift = mobileMq.matches ? 7 : 11;
    const photoDur = mobileMq.matches ? 0.58 : 0.68;
    const photoRise = mobileMq.matches ? 16 : 22;
    /* Toward copy column: art is col 1, intro col 2 — drift follows reading direction. */
    const photoDrift = mobileMq.matches ? (rtl ? -12 : 12) : rtl ? -16 : 16;
    const photoEase = "power2.out";

    const animated = [t.title, t.sub, t.body, t.cta, t.photo, t.shadow, t.gesture].concat(
      t.gesturePaths
    );

    Promise.all([whenDecoded(t.photo), whenDecoded(t.shadow)]).then(function () {
      const tl = gsap.timeline({
        defaults: { ease: photoEase },
        onComplete: function () {
          settled = true;
          html.classList.remove("couple-motion-pending", "couple-motion-active");
          html.classList.add("couple-motion-settled");
          strip(animated);
          window.__sehamCoupleMotion = true;
        },
      });

      if (t.shadow) {
        tl.fromTo(
          t.shadow,
          { autoAlpha: 0, scale: 0.99 },
          { autoAlpha: 1, scale: 1, duration: 0.34, ease: photoEase },
          0
        );
      }

      if (t.photo) {
        gsap.set(t.photo, { transformOrigin: "50% 92%", force3D: true });
        tl.fromTo(
          t.photo,
          {
            autoAlpha: 0,
            y: photoRise,
            x: photoDrift,
            scale: 1.038,
            force3D: true,
          },
          {
            autoAlpha: 1,
            y: 0,
            x: 0,
            scale: 1,
            duration: photoDur,
            ease: photoEase,
          },
          0
        );
      }

      if (t.gesturePaths.length) {
        const strokeDur = mobileMq.matches ? 0.52 : 0.62;
        t.gesturePaths.forEach(function (path, i) {
          const len = path.getTotalLength ? path.getTotalLength() : 1;
          gsap.set(path, {
            strokeDasharray: len,
            strokeDashoffset: len,
            autoAlpha: 1,
          });
          tl.to(
            path,
            {
              strokeDashoffset: 0,
              duration: strokeDur,
              ease: "power2.out",
            },
            0.14 + i * 0.05
          );
        });
      } else if (t.gesture) {
        tl.fromTo(t.gesture, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.42 }, 0.16);
      }

      if (t.title) {
        tl.fromTo(
          t.title,
          { autoAlpha: 0, y: lift * 0.9 },
          {
            autoAlpha: 1,
            y: 0,
            duration: mobileMq.matches ? 0.44 : 0.5,
            ease: photoEase,
          },
          0.08
        );
      }

      if (t.sub) {
        tl.fromTo(
          t.sub,
          { autoAlpha: 0, y: lift * 0.85 },
          {
            autoAlpha: 1,
            y: 0,
            duration: mobileMq.matches ? 0.38 : 0.44,
            ease: photoEase,
          },
          0.12
        );
      }

      if (t.body) {
        tl.fromTo(
          t.body,
          { autoAlpha: 0, y: lift * 0.65 },
          { autoAlpha: 1, y: 0, duration: mobileMq.matches ? 0.36 : 0.42 },
          0.2
        );
      }

      if (t.cta) {
        tl.fromTo(
          t.cta,
          { autoAlpha: 0, y: lift * 0.5, scale: 0.98 },
          { autoAlpha: 1, y: 0, scale: 1, duration: mobileMq.matches ? 0.34 : 0.4, ease: photoEase },
          0.28
        );
      }
    });
  }

  function bindTrigger(gsap, ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);

    const fire = function () {
      runEntrance(gsap);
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