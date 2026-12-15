(function (global) {
  "use strict";

  function locale() {
    const lang = (document.documentElement.lang || "ar").toLowerCase();
    return lang.startsWith("en") ? "en" : "ar";
  }

  function idempotencyKey() {
  if (global.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "plr-" + Date.now() + "-" + Math.random().toString(36).slice(2);
  }

  function showStatus(el, message, isError) {
    if (!el) return;
    el.hidden = false;
    el.textContent = message;
    el.classList.toggle("coach-form-status--error", !!isError);
    el.classList.toggle("coach-form-status--ok", !isError);
  }

  function init() {
    const form = document.getElementById("coachingForm");
    const offeringSelect = document.getElementById("offeringSlug");
    const statusEl = document.getElementById("coachingFormStatus");
    const api = global.SehamAcademyApi;
    if (!form || !api || !offeringSelect) return;

    api
      .getPrivateLessonOfferings(locale())
      .then(function (data) {
        const list = (data && data.offerings) || [];
        offeringSelect.innerHTML = "";
        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = locale() === "en" ? "Choose a package…" : "اختاري الرزمة…";
        offeringSelect.appendChild(placeholder);
        list.forEach(function (o) {
          const opt = document.createElement("option");
          opt.value = o.slug;
          opt.textContent = o.title + (o.sessionCount ? " (" + o.sessionCount + ")" : "");
          offeringSelect.appendChild(opt);
        });
      })
      .catch(function () {
        showStatus(
          statusEl,
          locale() === "en" ? "Could not load packages. Try again later." : "تعذّر تحميل الرزم. جرّبي لاحقًا.",
          true,
        );
      });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (document.getElementById("coach_hp") && document.getElementById("coach_hp").value) return;

      const fd = new FormData(form);
      const body = {
        fullName: String(fd.get("fullName") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        whatsappCountryCode: String(fd.get("whatsappCountryCode") || "").trim(),
        whatsappNationalNumber: String(fd.get("whatsappNationalNumber") || "").trim(),
        offeringSlug: String(fd.get("offeringSlug") || "").trim(),
        customerNotes: String(fd.get("customerNotes") || "").trim() || undefined,
        honeypot: String(fd.get("honeypot") || ""),
      };

      api
        .submitPrivateLessonRequest(body, idempotencyKey())
        .then(function (res) {
          form.reset();
          offeringSelect.selectedIndex = 0;
          showStatus(statusEl, res.message || (locale() === "en" ? "Request received." : "تم استلام الطلب."), false);
        })
        .catch(function (err) {
          const msg =
            err && err.message
              ? err.message
              : locale() === "en"
                ? "Could not send the form."
                : "تعذّر إرسال الاستمارة.";
          showStatus(statusEl, msg, true);
        });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(window);