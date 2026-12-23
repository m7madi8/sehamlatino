/* Seham Latino | Philosophy / first-step — GSAP + ScrollTrigger (native motion profile) */
(function () {
  if (!document.body.classList.contains("page-index")) return;

  const section = document.querySelector(".seham-first-step");
  if (!section || window.__sehamPhilosophyMotion) return;

  const motionQuery = new URLSearchParams(location.search).get("motion");
  const legacyStack =
    motionQuery === "legacy" || motionQuery === "full" || motionQuery === "gsap";
  if (legacyStack) return;

  const html = document.documentElement;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const perfDiag = window.__sehamPerfDiag;
  const mobileMq = matchMedia("(max-width: 760px)");
  const tabletMq = matchMedia("(max-width: 1100px)");

  let played = false;
  let aborted = false;

  function failOpen() {
    if (aborted) return;
    aborted = true;
    html.classList.remove("philosophy-motion-pending");
    html.classList.add("philosophy-motion-fallback");
    section.querySelectorAll(".motion-ready").forEach(function (node) {
      node.classList.add("is-visible");
    });
  }

  if (reduceMotion || (perfDiag && perfDiag.gsap === false)) {
    failOpen();
    return;
  }

  if (!html.classList.contains("philosophy-motion-pending")) {
    html.classList.add("philosophy-motion-pending");
  }

  function siteRoot() {
    const scripts = Array.prototype.slice.call(document.scripts);
    const self = scripts.find(function (s) {
      return /philosophy-motion\.js/.test(s.src || "");
    });
    if (!self || !self.src) return "";
    return self.src.replace(/js\/philosophy-motion\.js.*$/, "");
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

  function targets() {
    return {
      edition: section.querySelector(".seham-first-step__edition"),
      title: section.querySelector(".seham-first-step__title"),
      lede: section.querySelector(".seham-first-step__lede"),
      caption: section.querySelector(".seham-first-step__caption"),
      steps: Array.prototype.slice.call(
        section.querySelectorAll(".seham-first-step__step")
      ),
    };
  }

  function stripInline(nodes) {
    nodes.filter(Boolean).forEach(function (node) {
      gsap.set(node, { clearProps: "all" });
      node.style.removeProperty("transform");
      node.style.removeProperty("translate");
      node.style.removeProperty("opacity");
      node.style.removeProperty("visibility");
      node.style.removeProperty("clip-path");
    });
  }

  function runSequence(gsap, ScrollTrigger) {
    if (played || aborted) return;
    played = true;
    window.__sehamPhilosophyMotion = true;
    html.classList.add("philosophy-motion-active");

    const t = targets();
    const lift = mobileMq.matches ? 8 : tabletMq.matches ? 11 : 14;
    const clipAxis = html.getAttribute("dir") === "rtl" ? "right" : "left";

    const titleClipFrom =
      clipAxis === "right"
        ? "inset(0 100% 0 0)"
        : "inset(0 0 0 100%)";
    const titleClipMid = "inset(0 0 0 0)";

    const allAnimated = [
      t.edition,
      t.title,
      t.lede,
      t.caption,
    ].concat(
      t.steps.reduce(function (acc, step) {
        return acc.concat([
          step.querySelector(".seham-first-step__num"),
          step.querySelector(".seham-first-step__step-title"),
          step.querySelector(".seham-first-step__step-text"),
        ]);
      }, [])
    );

    const tl = gsap.timeline({
      defaults: { ease: "power3.out" },
      onComplete: function () {
        if (aborted) return;
        aborted = true;
        html.classList.remove("philosophy-motion-pending");
        html.classList.add("philosophy-motion-settled");
        stripInline(allAnimated);
        t.steps.forEach(function (step) {
          step.classList.add("is-visible");
        });
        section.querySelector(".seham-first-step__intro")?.classList.add("is-visible");
      },
    });

    if (t.edition) {
      tl.fromTo(
        t.edition,
        { autoAlpha: 0, y: lift * 0.35 },
        { autoAlpha: 0.65, y: 0, duration: mobileMq.matches ? 0.42 : 0.55 },
        0
      );
    }

    if (t.title) {
      tl.fromTo(
        t.title,
        {
          autoAlpha: 0,
          y: lift,
          clipPath: titleClipFrom,
        },
        {
          autoAlpha: 1,
          y: 0,
          clipPath: titleClipMid,
          duration: mobileMq.matches ? 0.72 : 0.95,
          ease: "power4.out",
        },
        0.08
      );
    }

    if (t.lede) {
      tl.fromTo(
        t.lede,
        { autoAlpha: 0, y: lift * 0.7 },
        { autoAlpha: 1, y: 0, duration: mobileMq.matches ? 0.5 : 0.68 },
        mobileMq.matches ? "-=0.38" : "-=0.52"
      );
    }

    const stepGap = mobileMq.matches ? 0.22 : tabletMq.matches ? 0.28 : 0.34;
    const numDur = mobileMq.matches ? 0.42 : 0.52;
    const titleDur = mobileMq.matches ? 0.48 : 0.58;
    const textDur = mobileMq.matches ? 0.4 : 0.48;
    const stepsStart = mobileMq.matches ? 0.42 : 0.48;

    t.steps.forEach(function (step, index) {
      const num = step.querySelector(".seham-first-step__num");
      const title = step.querySelector(".seham-first-step__step-title");
      const text = step.querySelector(".seham-first-step__step-text");
      const at = stepsStart + index * stepGap;

      if (num) {
        tl.fromTo(
          num,
          { autoAlpha: 0, scale: 0.9, transformOrigin: "50% 100%" },
          { autoAlpha: 1, scale: 1, duration: numDur, ease: "power2.out" },
          at
        );
      }
      if (title) {
        tl.fromTo(
          title,
          {
            autoAlpha: 0,
            y: lift * 0.55,
            clipPath: "inset(100% 0 0 0)",
          },
          {
            autoAlpha: 1,
            y: 0,
            clipPath: "inset(0% 0 0 0)",
            duration: titleDur,
            ease: "power3.out",
          },
          at + 0.1
        );
      }
      if (text) {
        tl.fromTo(
          text,
          { autoAlpha: 0, y: lift * 0.45 },
          { autoAlpha: 1, y: 0, duration: textDur },
          at + 0.2
        );
      }
    });

    if (t.caption) {
      tl.fromTo(
        t.caption,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.45 },
        "-=0.2"
      );
    }
  }

  function bindTrigger(gsap, ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);

    const start = mobileMq.matches ? "top 88%" : tabletMq.matches ? "top 82%" : "top 78%";

    const fire = function () {
      if (played || aborted) return;
      runSequence(gsap, ScrollTrigger);
    };

    ScrollTrigger.create({
      trigger: section,
      start: start,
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
    if (!played) failOpen();
  }, 8000);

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
      if (document.documentElement.classList.contains("is-preloading")) {
        document.addEventListener(
          "seham:preload-done",
          function () {
            bindTrigger(gsap, ScrollTrigger);
          },
          { once: true }
        );
      } else {
        bindTrigger(gsap, ScrollTrigger);
      }
    })
    .catch(function () {
      window.clearTimeout(failSafe);
      failOpen();
    });
})();