/* Auth gate — phone entrance (GSAP), transform / opacity / mask only */
(function () {
  var PHONE_MQ = "(max-width: 767px)";
  var REDUCE_MQ = "(prefers-reduced-motion: reduce)";

  function siteRoot() {
    var self = Array.prototype.find.call(document.scripts, function (s) {
      return /auth-gate-motion\.js/.test(s.src || "");
    });
    return self && self.src ? self.src.replace(/js\/auth-gate-motion\.js.*$/, "") : "";
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var hit = document.querySelector('script[src="' + src + '"]');
      if (hit) {
        if (hit.dataset.loaded === "1") return resolve();
        hit.addEventListener(
          "load",
          function () {
            hit.dataset.loaded = "1";
            resolve();
          },
          { once: true },
        );
        hit.addEventListener("error", reject, { once: true });
        return;
      }
      var tag = document.createElement("script");
      tag.src = src;
      tag.defer = true;
      tag.addEventListener(
        "load",
        function () {
          tag.dataset.loaded = "1";
          resolve();
        },
        { once: true },
      );
      tag.addEventListener("error", reject, { once: true });
      document.head.appendChild(tag);
    });
  }

  var gsapPromise = null;
  function loadGsap() {
    if (window.gsap) return Promise.resolve(window.gsap);
    if (gsapPromise) return gsapPromise;
    var base = siteRoot() || "/";
    gsapPromise = loadScript(base + "vendor/gsap.min.js?v=3.12.7").then(function () {
      return window.gsap;
    });
    return gsapPromise;
  }

  var state = {
    entranceTl: null,
    breatheTl: null,
    dialog: null,
  };

  function failOpen(dialog) {
    if (!dialog) return;
    dialog.classList.remove("sag-motion-pending");
    dialog.classList.add("sag-motion-done", "sag-motion-static");
  }

  function killMotion() {
    if (state.entranceTl) {
      state.entranceTl.kill();
      state.entranceTl = null;
    }
    if (state.breatheTl) {
      state.breatheTl.kill();
      state.breatheTl = null;
    }
    var stage = state.dialog && state.dialog.querySelector(".sag-photo-stage");
    var photo = state.dialog && state.dialog.querySelector(".sag-photo");
    var title = state.dialog && state.dialog.querySelector(".sag-title-clip h2");
    if (stage && window.gsap) {
      gsap.set(stage, { clearProps: "--sag-sweep,webkitMaskImage,maskImage" });
    }
    if (photo && window.gsap) {
      gsap.set(photo, { clearProps: "transform,opacity" });
    }
    if (title && window.gsap) {
      gsap.set(title, { clearProps: "clipPath,WebkitClipPath" });
    }
  }

  function play(dialog) {
    if (!dialog || !window.matchMedia(PHONE_MQ).matches) return Promise.resolve();
    state.dialog = dialog;

    if (window.matchMedia(REDUCE_MQ).matches) {
      failOpen(dialog);
      return Promise.resolve();
    }

    killMotion();
    dialog.classList.remove("sag-motion-done", "sag-motion-static");
    dialog.classList.add("sag-motion-pending");

    return loadGsap()
      .then(function (gsap) {
        if (!dialog.isConnected || !dialog.open && !dialog.hasAttribute("open")) {
          failOpen(dialog);
          return;
        }

        var stage = dialog.querySelector(".sag-photo-stage");
        var photo = dialog.querySelector(".sag-photo");
        var title = dialog.querySelector(".sag-title-clip h2");
        var brand = dialog.querySelector(".sag-brand");
        var subtitle = dialog.querySelector(".sag-intro p");
        var button = dialog.querySelector(".sag-google");
        var note = dialog.querySelector(".sag-note");
        var rtl = dialog.getAttribute("dir") === "rtl";

        gsap.set(stage, { "--sag-sweep": "-18%" });
        gsap.set(photo, { scale: 1.12, force3D: true });
        if (title) {
          gsap.set(title, {
            clipPath: rtl ? "inset(0 100% 0 0)" : "inset(0 0 0 100%)",
            WebkitClipPath: rtl ? "inset(0 100% 0 0)" : "inset(0 0 0 100%)",
          });
        }
        gsap.set([brand, subtitle, button, note].filter(Boolean), {
          autoAlpha: 0,
          y: 14,
          force3D: true,
        });

        var tl = gsap.timeline({
          defaults: { ease: "power2.out" },
          onComplete: function () {
            dialog.classList.remove("sag-motion-pending");
            dialog.classList.add("sag-motion-done");
            if (title) {
              gsap.set(title, { clearProps: "clipPath,WebkitClipPath" });
            }
            startBreathing(gsap, photo);
          },
        });

        tl.to(
          stage,
          {
            "--sag-sweep": "118%",
            duration: 0.82,
            ease: "power3.inOut",
          },
          0,
        ).to(
          photo,
          {
            scale: 1,
            duration: 0.88,
            ease: "power2.out",
          },
          0,
        );

        if (title) {
          tl.to(
            title,
            {
              clipPath: "inset(0 0% 0 0)",
              WebkitClipPath: "inset(0 0% 0 0)",
              duration: 0.62,
              ease: "power3.out",
            },
            0.28,
          );
        }

        tl.to(
          [brand, subtitle, button, note].filter(Boolean),
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.48,
            stagger: 0.08,
            ease: "power2.out",
          },
          0.62,
        );

        state.entranceTl = tl;
      })
      .catch(function () {
        failOpen(dialog);
      });
  }

  function startBreathing(gsap, photo) {
    if (!photo || window.matchMedia(REDUCE_MQ).matches) return;
    if (state.breatheTl) state.breatheTl.kill();
    gsap.set(photo, { scale: 1 });
    state.breatheTl = gsap.to(photo, {
      scale: 1.03,
      duration: 10,
      ease: "sine.inOut",
      yoyo: true,
      repeat: -1,
      force3D: true,
    });
  }

  window.__sehamAuthGateMotion = {
    load: loadGsap,
    play: play,
    stop: killMotion,
  };
})();