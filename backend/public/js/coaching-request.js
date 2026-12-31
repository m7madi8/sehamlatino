(function (global) {
  "use strict";

  var FALLBACK_OFFERINGS = {
    ar: [
      { slug: "lady-style-single", title: "درس ليدي ستايل — درس واحد", sessionCount: 1 },
      { slug: "lady-style-pack-5", title: "رزمة 5 دروس — ليدي ستايل", sessionCount: 5 },
      { slug: "lady-style-pack-10", title: "رزمة 10 دروس — ليدي ستايل", sessionCount: 10 },
    ],
    en: [
      { slug: "lady-style-single", title: "Lady Style — single lesson", sessionCount: 1 },
      { slug: "lady-style-pack-5", title: "Lady Style — 5-lesson package", sessionCount: 5 },
      { slug: "lady-style-pack-10", title: "Lady Style — 10-lesson package", sessionCount: 10 },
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

  function digitsOnly(value) {
    return String(value || "").replace(/\D/g, "");
  }

  function validateWhatsAppFields(fd, loc) {
    var cc = String(fd.get("whatsappCountryCode") || "").trim();
    var national = digitsOnly(fd.get("whatsappNationalNumber"));
    if (!cc || !/^\+\d{1,4}$/.test(cc.replace(/\s/g, ""))) {
      return loc === "en" ? "Country code is required." : "رمز الدولة مطلوب.";
    }
    if (!national || !/^\d{6,14}$/.test(national)) {
      return loc === "en" ? "Please enter a valid phone number." : "يرجى إدخال رقم هاتف صالح.";
    }
    return null;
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

  function refreshCoachEligibility(select, api) {
    var banner = document.getElementById("coachingEligibility");
    if (!banner || !api || !api.fetchRegistrationEligibility) return;
    var slug = select.value;
    if (!slug) {
      banner.hidden = true;
      banner.textContent = "";
      return;
    }
    api.fetchRegistrationEligibility("private_lesson_offering", slug).then(function (policy) {
      var text = api.eligibilityBannerText ? api.eligibilityBannerText(policy) : "";
      if (text) {
        banner.hidden = false;
        banner.textContent = text;
      } else {
        banner.hidden = true;
        banner.textContent = "";
      }
    });
  }

  function wirePackagePicks(select, api) {
    document.querySelectorAll("[data-offering-slug]").forEach(function (el) {
      el.addEventListener("click", function (e) {
        if (e.target && e.target.closest && e.target.closest("a[href]")) return;
        selectOffering(select, el.getAttribute("data-offering-slug"), true);
      });
    });

    select.addEventListener("change", function () {
      syncOfferSelection(select.value);
      refreshCoachEligibility(select, api);
    });
  }

  function init() {
    var form = document.getElementById("coachingForm");
    var offeringSelect = document.getElementById("offeringSlug");
    var statusEl = document.getElementById("coachingFormStatus");
    var api = global.SehamAcademyApi;
    if (!form || !offeringSelect) return;

    if (form.hasAttribute("data-display-only")) return;

    var loc = locale();
    fillOfferings(offeringSelect, FALLBACK_OFFERINGS[loc], loc);
    wirePackagePicks(offeringSelect, api);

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
          refreshCoachEligibility(offeringSelect, api);
        })
        .catch(function () {
          /* fallback already loaded */
        });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (document.getElementById("coach_hp") && document.getElementById("coach_hp").value) {
        showStatus(
          statusEl,
          loc === "en"
            ? "We could not send your request right now. Please try again."
            : "لم نتمكن من إرسال طلبك حالياً. يرجى المحاولة مرة أخرى.",
          true,
        );
        return;
      }
      if (!api || typeof api.submitRegistrationRequest !== "function") {
        showStatus(
          statusEl,
          loc === "en" ? "Could not send the form." : "تعذّر إرسال الاستمارة.",
          true,
        );
        return;
      }

      var fd = new FormData(form);
      var phoneError = validateWhatsAppFields(fd, loc);
      if (phoneError) {
        showStatus(statusEl, phoneError, true);
        return;
      }
      var offeringSlug = String(fd.get("offeringSlug") || "").trim();
      var body = {
        serviceKind: "private_lesson_offering",
        serviceSlug: offeringSlug,
        packageSlug: offeringSlug,
        fullName: String(fd.get("fullName") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        whatsappCountryCode: String(fd.get("whatsappCountryCode") || "").trim(),
        whatsappNationalNumber: String(fd.get("whatsappNationalNumber") || "").trim(),
        gender: String(fd.get("gender") || "").trim(),
        location: String(fd.get("location") || "").trim() || "Online",
        customerNotes: String(fd.get("customerNotes") || "").trim() || undefined,
        honeypot: String(fd.get("honeypot") || ""),
      };

      api
        .submitRegistrationRequest(body, idempotencyKey())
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
