(() => {
  const MQ = window.matchMedia("(max-width: 768px)");

  function initForm(form) {
    if (!form || form.dataset.stepsReady === "1") return;
    form.dataset.stepsReady = "1";

    const panels = [...form.querySelectorAll(".coach-form-step")];
    if (panels.length < 2) return;

    form.querySelectorAll("[required]").forEach((el) => {
      el.setAttribute("data-req", "");
    });

    let step = Number(form.dataset.step || 1) || 1;

    function isMobile() {
      return MQ.matches;
    }

    function panel(n) {
      return form.querySelector(`.coach-form-step[data-step="${n}"]`);
    }

    function syncRequired() {
      panels.forEach((p) => {
        const n = Number(p.dataset.step);
        const active = !isMobile() || n === step;
        p.querySelectorAll("[data-req]").forEach((el) => {
          if (active) el.setAttribute("required", "");
          else el.removeAttribute("required");
        });
      });
    }

    function updateProgress() {
      const label = form.querySelector("[data-coach-progress-label]");
      if (label) {
        label.textContent = isMobile()
          ? label.dataset.labelTpl.replace("{n}", String(step)).replace("{t}", "2")
          : "";
      }
      form.querySelectorAll("[data-coach-progress-seg]").forEach((seg) => {
        const n = Number(seg.dataset.coachProgressSeg);
        seg.classList.toggle("is-on", n <= step);
      });
    }

    function go(n, opts) {
      step = n;
      form.dataset.step = String(n);
      syncRequired();
      updateProgress();

      if (!opts || opts.focus !== false) {
        const first = panel(n)?.querySelector(
          "input:not(.coach-hp), textarea, select, button",
        );
        first?.focus({ preventScroll: true });
      }

      if (opts && opts.scroll !== false && isMobile()) {
        form.closest("#form")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    function validatePanel(n) {
      const fields = panel(n)?.querySelectorAll("input, textarea, select");
      if (!fields) return true;
      for (const field of fields) {
        if (field.classList.contains("coach-hp")) continue;
        if (!field.checkValidity()) {
          field.reportValidity();
          return false;
        }
      }
      return true;
    }

    form.querySelector("[data-coach-next]")?.addEventListener("click", () => {
      if (!isMobile()) return;
      if (!validatePanel(1)) return;
      go(2);
    });

    form.querySelector("[data-coach-back]")?.addEventListener("click", () => {
      if (!isMobile()) return;
      go(1);
    });

    form.addEventListener("keydown", (e) => {
      if (!isMobile() || e.key !== "Enter") return;
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.tagName === "TEXTAREA") return;
      if (step !== 1) return;
      if (!panel(1)?.contains(target)) return;
      e.preventDefault();
      if (!validatePanel(1)) return;
      go(2);
    });

    function onModeChange() {
      if (!isMobile()) {
        step = 1;
        form.dataset.step = "1";
      }
      syncRequired();
      updateProgress();
    }

    if (typeof MQ.addEventListener === "function") {
      MQ.addEventListener("change", onModeChange);
    } else if (typeof MQ.addListener === "function") {
      MQ.addListener(onModeChange);
    }

    go(step, { focus: false, scroll: false });
  }

  document.querySelectorAll("form.coach-form--steps").forEach(initForm);
})();
