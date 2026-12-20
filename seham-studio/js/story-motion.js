/* Seham Latino — My Story. Quiet scroll reveals. No scroll hijacking. */
(function () {
  if (!document.body || !document.body.classList.contains("page-about")) return;
  if (window.__sehamStoryMotion) return;
  window.__sehamStoryMotion = true;

  var visionVideo = document.querySelector(".vision-video");
  if (visionVideo) {
    var reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      visionVideo.pause();
    } else if ("IntersectionObserver" in window) {
      var visionObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              var play = visionVideo.play();
              if (play && typeof play.catch === "function") play.catch(function () {});
            } else {
              visionVideo.pause();
            }
          });
        },
        { threshold: 0.35 },
      );
      visionObserver.observe(visionVideo);
    } else {
      var playNow = visionVideo.play();
      if (playNow && typeof playNow.catch === "function") playNow.catch(function () {});
    }
  }

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  function siteRoot() {
    var scripts = Array.prototype.slice.call(document.scripts);
    var self = scripts.find(function (script) {
      return /story-motion\.js/.test(script.src || "");
    });
    return self && self.src ? self.src.replace(/js\/story-motion\.js.*$/, "") : "";
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      if (document.querySelector('script[src="' + src + '"]')) {
        resolve();
        return;
      }
      var el = document.createElement("script");
      el.src = src;
      el.onload = function () {
        resolve();
      };
      el.onerror = reject;
      document.head.appendChild(el);
    });
  }

  var base = siteRoot();
  Promise.resolve()
    .then(function () {
      return window.gsap ? null : loadScript(base + "vendor/gsap.min.js?v=3.12.7");
    })
    .then(function () {
      return window.ScrollTrigger
        ? null
        : loadScript(base + "vendor/ScrollTrigger.min.js?v=3.12.7");
    })
    .then(function () {
      var gsap = window.gsap;
      var ScrollTrigger = window.ScrollTrigger;
      if (!gsap || !ScrollTrigger) return;
      gsap.registerPlugin(ScrollTrigger);
      var ctx = gsap.context(function () {
        gsap.utils.toArray(".sms-editorial [data-story]").forEach(function (el) {
          gsap.from(el, {
            autoAlpha: 0,
            y: 22,
            duration: 0.85,
            ease: "power3.out",
            immediateRender: false,
            scrollTrigger: { trigger: el, start: "top 88%", once: true },
          });
        });
      });
      window.addEventListener(
        "pagehide",
        function () {
          ctx.revert();
        },
        { once: true },
      );
    })
    .catch(function () {});
})();
