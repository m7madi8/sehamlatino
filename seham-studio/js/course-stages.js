/* Course syllabus stages: animated open/close, one panel at a time. */
(function () {
  const root = document.querySelector("[data-course-stages]");
  if (!root || root.dataset.bound === "1") return;
  root.dataset.bound = "1";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const duration = reduceMotion ? 0 : 460;
  const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
  const stages = Array.prototype.slice.call(root.querySelectorAll("details.course-stage"));

  function panelOf(stage) {
    return stage.querySelector(".course-stage__lessons");
  }

  function syncToggle(stage) {
    const mark = stage.querySelector(".course-stage__toggle");
    if (!mark) return;
    mark.textContent = stage.open ? "−" : "+";
    mark.setAttribute("data-open", stage.open ? "1" : "0");
  }

  function setBusy(stage, busy) {
    stage.dataset.animating = busy ? "1" : "0";
  }

  function clearInline(panel) {
    panel.style.height = "";
    panel.style.opacity = "";
    panel.style.transform = "";
    panel.style.transition = "";
    panel.style.overflow = "";
  }

  function animateOpen(stage) {
    const panel = panelOf(stage);
    if (!panel) {
      stage.open = true;
      syncToggle(stage);
      return Promise.resolve();
    }

    setBusy(stage, true);
    stage.open = true;
    syncToggle(stage);
    stage.classList.add("is-opening");

    if (reduceMotion) {
      stage.classList.remove("is-opening");
      stage.classList.add("is-open");
      setBusy(stage, false);
      return Promise.resolve();
    }

    panel.style.overflow = "hidden";
    panel.style.height = "0px";
    panel.style.opacity = "0";
    panel.style.transform = "translateY(-6px)";

    const items = Array.prototype.slice.call(panel.querySelectorAll(":scope > li"));
    items.forEach(function (item, i) {
      item.style.opacity = "0";
      item.style.transform = "translateY(10px)";
      item.style.transition = "none";
    });

    return new Promise(function (resolve) {
      requestAnimationFrame(function () {
        const target = panel.scrollHeight;
        panel.style.transition =
          "height " + duration + "ms " + ease + ", opacity " + duration + "ms " + ease + ", transform " + duration + "ms " + ease;
        panel.style.height = target + "px";
        panel.style.opacity = "1";
        panel.style.transform = "translateY(0)";

        items.forEach(function (item, i) {
          item.style.transition =
            "opacity 320ms " + ease + " " + (90 + i * 55) + "ms, transform 320ms " + ease + " " + (90 + i * 55) + "ms";
          item.style.opacity = "1";
          item.style.transform = "translateY(0)";
        });

        window.setTimeout(function () {
          clearInline(panel);
          items.forEach(function (item) {
            item.style.opacity = "";
            item.style.transform = "";
            item.style.transition = "";
          });
          stage.classList.remove("is-opening");
          stage.classList.add("is-open");
          setBusy(stage, false);
          resolve();
        }, duration + 80);
      });
    });
  }

  function animateClose(stage) {
    const panel = panelOf(stage);
    if (!panel || !stage.open) {
      stage.open = false;
      syncToggle(stage);
      stage.classList.remove("is-open", "is-opening");
      return Promise.resolve();
    }

    setBusy(stage, true);
    stage.classList.remove("is-open");
    stage.classList.add("is-closing");

    if (reduceMotion) {
      stage.open = false;
      syncToggle(stage);
      stage.classList.remove("is-closing");
      setBusy(stage, false);
      return Promise.resolve();
    }

    const start = panel.scrollHeight;
    panel.style.overflow = "hidden";
    panel.style.height = start + "px";
    panel.style.opacity = "1";
    panel.style.transform = "translateY(0)";

    return new Promise(function (resolve) {
      requestAnimationFrame(function () {
        panel.style.transition =
          "height " + duration + "ms " + ease + ", opacity " + Math.round(duration * 0.75) + "ms " + ease + ", transform " + duration + "ms " + ease;
        panel.style.height = "0px";
        panel.style.opacity = "0";
        panel.style.transform = "translateY(-4px)";

        window.setTimeout(function () {
          stage.open = false;
          syncToggle(stage);
          clearInline(panel);
          stage.classList.remove("is-closing");
          setBusy(stage, false);
          resolve();
        }, duration);
      });
    });
  }

  stages.forEach(function (stage) {
    if (stage.open) stage.classList.add("is-open");
    syncToggle(stage);

    const summary = stage.querySelector("summary");
    if (!summary) return;

    summary.addEventListener("click", function (event) {
      event.preventDefault();
      if (stage.dataset.animating === "1") return;

      if (stage.open) {
        animateClose(stage);
        return;
      }

      const closers = stages
        .filter(function (other) {
          return other !== stage && other.open;
        })
        .map(function (other) {
          return animateClose(other);
        });

      Promise.all(closers).then(function () {
        animateOpen(stage);
      });
    });
  });
})();
