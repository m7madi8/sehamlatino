(function (global) {
  "use strict";

  var FALLBACK_OFFERINGS = {
    ar: [
      { slug: "lady-style-single", title: "درس ليدي ستايل — درس واحد", sessionCount: 1 },
      { slug: "lady-style-pack-5", title: "رزمة 5 دروس — ليدي ستايل", sessionCount: 5 },
      { slug: "lady-style-pack-10", title: "رزمة 10 دروس — ليدي ستايل", sessionCount: 10 },
      { slug: "friends-workshop", title: "ورشة لصديقتين", sessionCount: 1 },
    ],
    en: [
      { slug: "lady-style-single", title: "Lady Style — single lesson", sessionCount: 1 },
      { slug: "lady-style-pack-5", title: "Lady Style — 5-lesson package", sessionCount: 5 },
      { slug: "lady-style-pack-10", title: "Lady Style — 10-lesson package", sessionCount: 10 },
      { slug: "friends-workshop", title: "Workshop for two friends", sessionCount: 1 },
    ],
  };

  function locale() {
    var lang = (document.documentElement.lang || "ar").toLowerCase();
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

  function fillOfferings(select, list, loc) {
    select.innerHTML = "";
    var placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = loc === "en" ? "Choose a package…" : "اختاري الرزمة…";
    select.appendChild(placeholder);
    list.forEach(function (o) {
      var opt = document.createElement("option");
      opt.value = o.slug;
      opt.textContent = o.title + (o.sessionCount ? " (" + o.sessionCount + ")" : "");
      select.appendChild(opt);
    });
  }

  function syncOfferSelection(slug) {
    document.querySelectorAll("[data-offering-slug]").forEach(function (el) {
      el.classList.toggle("is-selected", el.getAttribute("data-offering-slug") === slug);
    });
  }

  function selectOffering(select, slug, scrollToForm) {
    if (!slug || !select) return;
    var hasOption = Array.prototype.some.call(select.options, function (opt) {
      return opt.value === slug;
    });
    if (!hasOption) return;
    select.value = slug;
    syncOfferSelection(slug);
    select.dispatchEvent(new Event("change", { bubbles: true }));
    if (scrollToForm) {
      var form = document.getElementById("form") || document.getElementById("coachingForm");
      if (form && form.scrollIntoView) {
        form.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      window.setTimeout(function () {
        try {
          select.focus({ preventScroll: true });
        } catch (e) {
          select.focus();
        }
      }, 350);
    }
  }

  function wirePackagePicks(select) {
    document.querySelectorAll("[data-offering-slug]").forEach(function (el) {
      el.addEventListener("click", function (e) {
        if (e.target && e.target.closest && e.target.closest("a[href]")) return;
        selectOffering(select, el.getAttribute("data-offering-slug"), true);
      });
    });

    select.addEventListener("change", function () {
      syncOfferSelection(select.value);
    });
  }

  function init() {
    var form = document.getElementById("coachingForm");
    var offeringSelect = document.getElementById("offeringSlug");
    var statusEl = document.getElementById("coachingFormStatus");
    var api = global.SehamAcademyApi;
    if (!form || !offeringSelect) return;

    var loc = locale();
    fillOfferings(offeringSelect, FALLBACK_OFFERINGS[loc], loc);
    wirePackagePicks(offeringSelect);

    if (api && typeof api.getPrivateLessonOfferings === "function") {
      api
        .getPrivateLessonOfferings(loc)
        .then(function (data) {
          var list = ((data && data.offerings) || []).filter(function (o) {
            var slug = String((o && o.slug) || "");
            return slug && slug.indexOf("couples") === -1;
          });
          if (!list.length) return;
          var current = offeringSelect.value;
          fillOfferings(offeringSelect, list, loc);
          if (current) selectOffering(offeringSelect, current, false);
        })
        .catch(function () {
          /* fallback already loaded */
        });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (document.getElementById("coach_hp") && document.getElementById("coach_hp").value) return;
      if (!api || typeof api.submitPrivateLessonRequest !== "function") {
        showStatus(
          statusEl,
          loc === "en" ? "Could not send the form." : "تعذّر إرسال الاستمارة.",
          true,
        );
        return;
      }

      var fd = new FormData(form);
      var body = {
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
          syncOfferSelection("");
          showStatus(statusEl, res.message || (loc === "en" ? "Request received." : "تم استلام الطلب."), false);
        })
        .catch(function (err) {
          var msg =
            err && err.message
              ? err.message
              : loc === "en"
                ? "Could not send the form."
                : "تعذّر إرسال الاستمارة.";
          showStatus(statusEl, msg, true);
        });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(window);
