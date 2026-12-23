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
  let sequenceStarted = false;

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
      intro: section.querySelector(".seham-first-step__intro"),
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

  function allAnimatedNodes(t) {
    return [t.edition, t.title, t.lede, t.caption].concat(
      t.steps.reduce(function (acc, step) {
        return acc.concat([
          step.querySelector(".seham-first-step__num"),
          step.querySelector(".seham-first-step__step-title"),
          step.querySelector(".seham-first-step__step-text"),
        ]);
      }, [])
    );
  }

  function motionParams() {
    const lift = mobileMq.matches ? 8 : tabletMq.matches ? 11 : 14;
    const clipAxis = html.getAttribute("dir") === "rtl" ? "right" : "left";
    const titleClipFrom =
      clipAxis === "right" ? "inset(0 100% 0 0)" : "inset(0 0 0 100%)";
    const numDur = mobileMq.matches ? 0.42 : 0.52;
    const titleDur = mobileMq.matches ? 0.48 : 0.58;
    const textDur = mobileMq.matches ? 0.4 : 0.48;
    const stepGap = mobileMq.matches ? 0.22 : tabletMq.matches ? 0.28 : 0.34;
    const stepsStart = mobileMq.matches ? 0.42 : 0.48;
    return {
      lift,
      titleClipFrom,
      titleClipMid: "inset(0 0 0 0)",
      numDur,
      titleDur,
      textDur,
      stepGap,
      stepsStart,
    };
  }

  function markSequenceStarted() {
    if (sequenceStarted || aborted) return;
    sequenceStarted = true;
    played = true;
    window.__sehamPhilosophyMotion = true;
    html.classList.add("philosophy-motion-active");
    window.clearTimeout(failSafe);
  }

  function settleSection(gsap, t) {
    if (aborted) return;
    aborted = true;
    html.classList.remove("philosophy-motion-pending");
    html.classList.add("philosophy-motion-settled");
    stripInline(allAnimatedNodes(t));
    t.steps.forEach(function (step) {
      step.classList.add("is-visible");
    });
    t.intro?.classList.add("is-visible");
  }

  function appendIntroTimeline(tl, t, p, at) {
    if (t.edition) {
      tl.fromTo(
        t.edition,
        { autoAlpha: 0, y: p.lift * 0.35 },
        {
          autoAlpha: 0.65,
          y: 0,
          duration: mobileMq.matches ? 0.42 : 0.55,
        },
        at
      );
    }
    if (t.title) {
      tl.fromTo(
        t.title,
        {
          autoAlpha: 0,
          y: p.lift,
          clipPath: p.titleClipFrom,
        },
        {
          autoAlpha: 1,
          y: 0,
          clipPath: p.titleClipMid,
          duration: mobileMq.matches ? 0.72 : 0.95,
          ease: "power4.out",
        },
        at + 0.08
      );
    }
    if (t.lede) {
      const ledeAt =
        at === 0
          ? mobileMq.matches
            ? "-=0.38"
            : "-=0.52"
          : mobileMq.matches
            ? at + 0.34
            : at + 0.43;
      tl.fromTo(
        t.lede,
        { autoAlpha: 0, y: p.lift * 0.7 },
        { autoAlpha: 1, y: 0, duration: mobileMq.matches ? 0.5 : 0.68 },
        ledeAt
      );
    }
  }

  function appendStepTimeline(tl, step, p, at) {
    const num = step.querySelector(".seham-first-step__num");
    const title = step.querySelector(".seham-first-step__step-title");
    const text = step.querySelector(".seham-first-step__step-text");

    if (num) {
      tl.fromTo(
        num,
        { autoAlpha: 0, scale: 0.9, transformOrigin: "50% 100%" },
        { autoAlpha: 1, scale: 1, duration: p.numDur, ease: "power2.out" },
        at
      );
    }
    if (title) {
      tl.fromTo(
        title,
        {
          autoAlpha: 0,
          y: p.lift * 0.55,
          clipPath: "inset(100% 0 0 0)",
        },
        {
          autoAlpha: 1,
          y: 0,
          clipPath: "inset(0% 0 0 0)",
          duration: p.titleDur,
          ease: "power3.out",
        },
        at + 0.1
      );
    }
    if (text) {
      tl.fromTo(
        text,
        { autoAlpha: 0, y: p.lift * 0.45 },
        { autoAlpha: 1, y: 0, duration: p.textDur },
        at + 0.2
      );
    }
  }

  function runSequence(gsap) {
    if (played || aborted) return;
    markSequenceStarted();

    const t = targets();
    const p = motionParams();

    const tl = gsap.timeline({
      defaults: { ease: "power3.out" },
      onComplete: function () {
        settleSection(gsap, t);
      },
    });

    appendIntroTimeline(tl, t, p, 0);

    t.steps.forEach(function (step, index) {
      appendStepTimeline(tl, step, p, p.stepsStart + index * p.stepGap);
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

  function bindMobileTriggers(gsap, ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);

    const t = targets();
    const p = motionParams();
    const startIntro = "top 85%";
    const startStep = "top 85%";
    const startCaption = "top 85%";
    const viewRatio = 0.85;

    let introDone = !t.intro;
    let stepsDone = 0;
    let captionDone = !t.caption;
    const stepAnimated = new WeakSet();

    function maybeSettle() {
      if (introDone && stepsDone >= t.steps.length && captionDone) {
        settleSection(gsap, t);
      }
    }

    function playIntro() {
      if (introDone || aborted) return;
      introDone = true;
      markSequenceStarted();
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      appendIntroTimeline(tl, t, p, 0);
      tl.eventCallback("onComplete", maybeSettle);
      t.intro?.classList.add("is-visible");
    }

    function playStep(step) {
      if (stepAnimated.has(step) || aborted) return;
      stepAnimated.add(step);
      stepsDone += 1;
      markSequenceStarted();
      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: function () {
          step.classList.add("is-visible");
          maybeSettle();
        },
      });
      appendStepTimeline(tl, step, p, 0);
    }

    function playCaption() {
      if (captionDone || aborted || !t.caption) return;
      captionDone = true;
      markSequenceStarted();
      gsap.fromTo(
        t.caption,
        { autoAlpha: 0 },
        {
          autoAlpha: 1,
          duration: 0.45,
          ease: "power3.out",
          onComplete: maybeSettle,
        }
      );
    }

    function bindOne(triggerEl, start, fire) {
      if (!triggerEl) return;
      ScrollTrigger.create({
        trigger: triggerEl,
        start: start,
        once: true,
        onEnter: fire,
      });
    }

    bindOne(t.intro, startIntro, playIntro);
    t.steps.forEach(function (step) {
      bindOne(step, startStep, function () {
        playStep(step);
      });
    });
    bindOne(t.caption, startCaption, playCaption);

    function revealIfInView() {
      if (aborted || html.classList.contains("philosophy-motion-settled")) return;
      if (t.intro && !introDone && isElementInView(t.intro, viewRatio)) playIntro();
      t.steps.forEach(function (step) {
        if (!stepAnimated.has(step) && isElementInView(step, viewRatio)) playStep(step);
      });
      if (t.caption && !captionDone && isElementInView(t.caption, viewRatio)) playCaption();
    }

    function isElementInView(el, ratio) {
      const rect = el.getBoundingClientRect();
      return rect.top < window.innerHeight * ratio && rect.bottom > 0;
    }

    requestAnimationFrame(function () {
      ScrollTrigger.refresh();
      revealIfInView();
    });

    mobileMq.addEventListener("change", function () {
      ScrollTrigger.refresh();
      revealIfInView();
    });
    window.addEventListener("pageshow", function (event) {
      if (!event.persisted) return;
      ScrollTrigger.refresh();
      revealIfInView();
    });

    if (window.__sehamReveal) {
      window.__sehamReveal.bindScrollTriggerRefresh(ScrollTrigger, revealIfInView);
    }
  }

  function bindTrigger(gsap, ScrollTrigger) {
    if (mobileMq.matches) {
      bindMobileTriggers(gsap, ScrollTrigger);
      return;
    }

    gsap.registerPlugin(ScrollTrigger);

    const start = "top 85%";

    const fire = function () {
      if (played || aborted) return;
      runSequence(gsap);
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
      if (rect.top < window.innerHeight * 0.85 && rect.bottom > 0) {
        fire();
      }
    });

    if (window.__sehamReveal) {
      window.__sehamReveal.bindScrollTriggerRefresh(ScrollTrigger, function () {
        const rect = section.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.85 && rect.bottom > 0) {
          fire();
        }
      });
    }
  }

  const failSafe = window.setTimeout(function () {
    if (
      !html.classList.contains("philosophy-motion-settled") &&
      !html.classList.contains("philosophy-motion-fallback")
    ) {
      failOpen();
    }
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
      failOpen();
    });
})();