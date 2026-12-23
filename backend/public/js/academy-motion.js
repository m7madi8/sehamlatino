/* Seham Latino | Academy course cards — scroll reveal (wrapper only) */
(function () {
  if (!document.body.classList.contains("page-index")) return;

  const section = document.querySelector(".academy");
  if (!section || window.__sehamAcademyMotion) return;

  const motionQuery = new URLSearchParams(location.search).get("motion");
  if (motionQuery === "legacy" || motionQuery === "full" || motionQuery === "gsap") return;

  const html = document.documentElement;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const perfDiag = window.__sehamPerfDiag;
  const mobileMq = matchMedia("(max-width: 760px)");
  const START = "top 85%";
  const DURATION = 0.8;
  const EASE = "power3.out";
  const TRAVEL = 48;
  const STAGGER = 0.15;

  let finished = false;
  let scrollKill = null;

  function cards() {
    const flagship = section.querySelector(".academy-flagship");
    const soon = Array.prototype.slice.call(
      section.querySelectorAll(".academy-upcoming-grid .academy-soon")
    );
    return [flagship].concat(soon).filter(Boolean);
  }

  function settleCard(node) {
    if (!node) return;
    node.dataset.academyCardRevealed = "1";
    node.classList.add("academy-card--revealed");
    if (window.gsap) {
      window.gsap.set(node, { opacity: 1, y: 0, clearProps: "transform" });
    }
  }

  function failOpen() {
    if (finished) return;
    finished = true;
    html.classList.remove("academy-motion-pending", "academy-motion-active");
    html.classList.add("academy-motion-fallback");
    section.classList.add("is-in");
    cards().forEach(settleCard);
    scrollKill?.();
    scrollKill = null;
  }

  if (reduceMotion || (perfDiag && perfDiag.gsap === false)) {
    failOpen();
    return;
  }

  if (!html.classList.contains("academy-motion-pending")) {
    html.classList.add("academy-motion-pending");
  }

  function siteRoot() {
    const self = Array.prototype.find.call(document.scripts, function (s) {
      return /academy-motion\.js/.test(s.src || "");
    });
    return self && self.src ? self.src.replace(/js\/academy-motion\.js.*$/, "") : "";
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

  function bindLenis(ScrollTrigger) {
    const lenis = window.__sehamLenis;
    if (!lenis) return null;
    const onScroll = function () {
      ScrollTrigger.update();
    };
    lenis.on("scroll", onScroll);
    return function () {
      lenis.off("scroll", onScroll);
    };
  }

  function revealNodes(gsap, nodes, stagger) {
    gsap.to(nodes, {
      opacity: 1,
      y: 0,
      duration: DURATION,
      ease: EASE,
      stagger: stagger || 0,
      overwrite: "auto",
      onComplete: function () {
        nodes.forEach(function (node) {
          gsap.set(node, { clearProps: "transform" });
          settleCard(node);
        });
        if (cards().every(function (c) {
          return c.dataset.academyCardRevealed === "1";
        })) {
          html.classList.remove("academy-motion-pending", "academy-motion-active");
          html.classList.add("academy-motion-settled");
          finished = true;
        }
      },
    });
  }

  function mount(gsap, ScrollTrigger) {
    if (window.__sehamAcademyMotion) return;
    window.__sehamAcademyMotion = true;
    html.classList.add("academy-motion-active");
    section.classList.add("is-in");

    const list = cards();
    gsap.set(list, { opacity: 0, y: TRAVEL });

    const unbindLenis = bindLenis(ScrollTrigger);

    function revealInstant(node) {
      if (!node || node.dataset.academyCardRevealed === "1") return;
      gsap.killTweensOf(node);
      gsap.set(node, { opacity: 1, y: 0, clearProps: "transform" });
      settleCard(node);
    }

    function revealIfInView() {
      list.forEach(function (node) {
        if (node.dataset.academyCardRevealed === "1") return;
        const rect = node.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.85 && rect.bottom > 0) {
          revealInstant(node);
        }
      });
      if (
        list.every(function (c) {
          return c.dataset.academyCardRevealed === "1";
        })
      ) {
        html.classList.remove("academy-motion-pending", "academy-motion-active");
        html.classList.add("academy-motion-settled");
        finished = true;
      }
    }

    if (mobileMq.matches) {
      list.forEach(function (node) {
        ScrollTrigger.create({
          trigger: node,
          start: START,
          once: true,
          onEnter: function () {
            revealNodes(gsap, [node], 0);
          },
        });
      });
    } else {
      const flagship = list[0];
      const soon = list.slice(1);
      if (flagship) {
        ScrollTrigger.create({
          trigger: flagship,
          start: START,
          once: true,
          onEnter: function () {
            revealNodes(gsap, [flagship], 0);
          },
        });
      }
      if (soon.length) {
        ScrollTrigger.batch(soon, {
          start: START,
          once: true,
          onEnter: function (batch) {
            revealNodes(gsap, batch, STAGGER);
          },
        });
      }
    }

    requestAnimationFrame(function () {
      ScrollTrigger.refresh();
      revealIfInView();
    });

    const onResize = function () {
      ScrollTrigger.refresh();
      revealIfInView();
    };
    mobileMq.addEventListener("change", onResize);
    window.addEventListener("pageshow", function (event) {
      if (!event.persisted) return;
      ScrollTrigger.refresh();
      revealIfInView();
    });

    if (window.__sehamReveal) {
      window.__sehamReveal.bindScrollTriggerRefresh(ScrollTrigger, revealIfInView);
    }

    scrollKill = function () {
      ScrollTrigger.getAll().forEach(function (st) {
        const tr = st.trigger;
        if (tr && list.indexOf(tr) !== -1) st.kill();
      });
      unbindLenis?.();
      mobileMq.removeEventListener("change", onResize);
    };
  }

  const bootFail = window.setTimeout(function () {
    if (!finished) failOpen();
  }, 8000);

  const root = siteRoot();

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
      window.clearTimeout(bootFail);
      const go = function () {
        mount(gsap, ScrollTrigger);
      };
      if (html.classList.contains("is-preloading")) {
        document.addEventListener("seham:preload-done", go, { once: true });
      } else {
        go();
      }
    })
    .catch(function () {
      window.clearTimeout(bootFail);
      failOpen();
    });
})();