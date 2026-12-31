(function (global) {
  "use strict";

  function failOpenContactVisibility() {
    var html = document.documentElement;
    var body = document.body;
    if (!body || !body.classList.contains("page-contact")) return;
    html.classList.remove("sl-leaving", "js-seham-reveal-pending");
    html.classList.add("js-seham-reveal-fallback");
    body.style.opacity = "1";
    body.style.animation = "none";
  }

  function releaseContactScrollTrap() {
    var body = document.body;
    if (!body || !body.classList.contains("page-contact")) return;
    var dialog = document.getElementById("seham-registration-modal");
    if (dialog && dialog.open && typeof dialog.close === "function") {
      try {
        dialog.close();
      } catch (_) {
        /* ignore */
      }
    }
    body.style.position = "";
    body.style.top = "";
    body.style.left = "";
    body.style.right = "";
    body.style.width = "";
    document.documentElement.classList.remove("is-scroll-locked");
    delete document.documentElement.dataset.scrollY;
  }

  function ensureContactChromeVisible() {
    failOpenContactVisibility();
    releaseContactScrollTrap();
    var main = document.querySelector("main.contact-salon");
    var header = document.querySelector(".site-header");
    if (main) {
      main.style.opacity = "1";
      main.style.visibility = "visible";
    }
    if (header) {
      header.style.opacity = "1";
      header.style.visibility = "visible";
    }
    document.querySelectorAll("[data-seham-reveal].is-seham-reveal-armed").forEach(function (el) {
      el.classList.remove("is-seham-reveal-armed");
      el.classList.add("is-seham-reveal-done");
      el.removeAttribute("data-seham-reveal");
      if (global.gsap) global.gsap.set(el, { opacity: 1, y: 0, clearProps: "opacity,transform" });
    });
  }

  ensureContactChromeVisible();
  document.addEventListener("DOMContentLoaded", ensureContactChromeVisible, { once: true });
  window.addEventListener("pageshow", ensureContactChromeVisible);
  window.setTimeout(ensureContactChromeVisible, 900);

  var TOPICS = {
    online: {
      kind: "online_course",
      slug: "bachata-lady-style",
      titleAr: "كورس ليدي ستايل أونلاين",
      titleEn: "Lady Style online course",
    },
    inPerson: {
      kind: "studio_offering",
      slug: "bachata-lady-style-in-person",
      titleAr: "حصص ليدي ستايل وجاهية",
      titleEn: "In-person Lady Style classes",
    },
    coaching: {
      kind: "private_lesson_offering",
      slug: "lady-style-single",
      titleAr: "دروس أونلاين فردية",
      titleEn: "Online private lessons",
    },
    selfDev: {
      kind: "studio_offering",
      slug: "self-development",
      titleAr: "التنمية الذاتية",
      titleEn: "Self-development coaching",
    },
    celebration: {
      kind: "studio_offering",
      slug: "bachata-lady-style-in-person",
      titleAr: "رقص الأزواج أو رقصة احتفال",
      titleEn: "Couples or celebration choreography",
    },
  };

  function isEn() {
    return (document.documentElement.lang || "ar").toLowerCase().startsWith("en");
  }

  function copy() {
    return isEn()
      ? {
          pickTopic: "Choose a topic first.",
          pickCategory: "Choose a support category.",
          invalidFields: "Please check the required fields and try again.",
          sending: "Sending…",
          sendFailed: "We could not send your request. Please try again.",
          sendingLabel: "Sending…",
          serviceIntro:
            "Open the unified request form below with your contact details. We will review your application and reach out by email.",
          serviceCta: "Continue to request form",
          supportCta: "Send support request",
          defaultCta: "Send request",
          modalUnavailable: "The request form could not be loaded. Refresh the page and try again.",
        }
      : {
          pickTopic: "اختاري موضوع الطلب أولاً.",
          pickCategory: "اختاري تصنيف الدعم.",
          invalidFields: "يرجى التحقق من الحقول المطلوبة والمحاولة مرة أخرى.",
          sending: "جاري الإرسال…",
          sendFailed: "تعذّر إرسال الطلب. حاولي مرة أخرى.",
          sendingLabel: "جاري الإرسال…",
          serviceIntro:
            "تابعي إلى الاستمارة الموحّدة وأدخلي بياناتك. سنراجع الطلب ونتواصل معكِ بالبريد.",
          serviceCta: "متابعة إلى الاستمارة",
          supportCta: "إرسال طلب الدعم",
          defaultCta: "إرسال الطلب",
          modalUnavailable: "تعذّر تحميل استمارة الطلب. حدّثي الصفحة وحاولي مرة أخرى.",
        };
  }

  function newIdempotencyKey() {
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return global.crypto.randomUUID();
    }
    return "sup-" + Date.now() + "-" + Math.random().toString(36).slice(2);
  }

  function ensureAcademyApi(cb, onTimeout) {
    if (global.SehamAcademyApi && typeof global.SehamAcademyApi.submitSupportRequest === "function") {
      cb(global.SehamAcademyApi);
      return;
    }
    var waited = 0;
    var tick = setInterval(function () {
      waited += 50;
      if (global.SehamAcademyApi && typeof global.SehamAcademyApi.submitSupportRequest === "function") {
        clearInterval(tick);
        cb(global.SehamAcademyApi);
        return;
      }
      if (waited >= 12000) {
        clearInterval(tick);
        if (onTimeout) onTimeout();
      }
    }, 50);
  }

  function ensureRegistration(cb, onTimeout) {
    if (global.SehamRegistration && typeof global.SehamRegistration.open === "function") {
      cb();
      return;
    }
    var waited = 0;
    var tick = setInterval(function () {
      waited += 50;
      if (global.SehamRegistration && typeof global.SehamRegistration.open === "function") {
        clearInterval(tick);
        cb();
        return;
      }
      if (waited >= 12000) {
        clearInterval(tick);
        if (onTimeout) onTimeout();
      }
    }, 50);
  }

  function wire() {
    var select = document.getElementById("contactTopic");
    var trigger = document.getElementById("contactFormOpen");
    var status = document.getElementById("contactFormStatus");
    var supportForm = document.getElementById("supportRequestForm");
    var servicePanel = document.getElementById("contactServicePanel");
    var serviceTitle = document.getElementById("contactServiceTitle");
    var serviceIntro = document.getElementById("contactServiceIntro");
    var supportCategory = document.getElementById("supportCategory");
    var supportFullName = document.getElementById("supportFullName");
    var supportEmail = document.getElementById("supportEmail");
    var supportMessage = document.getElementById("supportMessage");
    var supportWebsite = document.getElementById("supportWebsite");
    var supportShortcut = document.getElementById("contactJumpSupport");
    if (!select || !trigger) return;

    var submitting = false;
    var defaultBtnLabel = (trigger.textContent || "").trim() || copy().defaultCta;

    function showStatus(message, isSuccess) {
      if (!status) return;
      if (!message) {
        status.hidden = true;
        status.textContent = "";
        status.classList.remove("is-success", "is-error");
        return;
      }
      status.hidden = false;
      status.textContent = message;
      status.classList.toggle("is-success", Boolean(isSuccess));
      status.classList.toggle("is-error", !isSuccess);
    }

    function currentMode() {
      var key = select.value;
      if (key === "support") return "support";
      if (key && TOPICS[key]) return "service";
      return "none";
    }

    function updateButtonLabel() {
      var mode = currentMode();
      if (submitting) {
        trigger.textContent = copy().sendingLabel;
        return;
      }
      if (mode === "support") trigger.textContent = copy().supportCta;
      else if (mode === "service") trigger.textContent = copy().serviceCta;
      else trigger.textContent = defaultBtnLabel;
    }

    function setSubmitting(active) {
      submitting = active;
      if (!active && currentMode() === "support" && status && status.classList.contains("is-success")) {
        trigger.disabled = true;
      } else {
        trigger.disabled = active;
      }
      trigger.setAttribute("aria-busy", active ? "true" : "false");
      updateButtonLabel();
    }

    function digitsOnly(value) {
      return String(value || "").replace(/\D/g, "");
    }

    function supportFieldValid() {
      if (!supportCategory || !supportCategory.value) {
        showStatus(copy().pickCategory, false);
        if (supportCategory) supportCategory.focus();
        return false;
      }
      var name = (supportFullName && supportFullName.value) || "";
      var email = (supportEmail && supportEmail.value) || "";
      var message = (supportMessage && supportMessage.value) || "";
      var ccEl = document.getElementById("supportWhatsappCountryCode");
      var phoneEl = document.getElementById("supportWhatsappNationalNumber");
      var cc = (ccEl && ccEl.value) || "";
      var phone = digitsOnly(phoneEl && phoneEl.value);
      if (name.trim().length < 2 || !email.trim() || message.trim().length < 10) {
        showStatus(copy().invalidFields, false);
        return false;
      }
      if (!cc.trim() || !phone || !/^\d{6,14}$/.test(phone)) {
        showStatus(copy().invalidFields, false);
        if (phoneEl) phoneEl.focus();
        return false;
      }
      return true;
    }

    function submitSupport() {
      if (!supportForm || !supportFieldValid() || submitting) return;
      setSubmitting(true);
      showStatus(copy().sending, false);

      var fd = new FormData(supportForm);
      var payload = {
        category: String(fd.get("category") || "").trim(),
        fullName: String(fd.get("fullName") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        whatsappCountryCode: String(fd.get("whatsappCountryCode") || "").trim(),
        whatsappNationalNumber: String(fd.get("whatsappNationalNumber") || "").trim(),
        message: String(fd.get("message") || "").trim(),
        honeypot: String(fd.get("honeypot") || ""),
      };
      var idem = newIdempotencyKey();

      ensureAcademyApi(
        function (api) {
          api
            .submitSupportRequest(payload, idem)
            .then(function (res) {
              var msg =
                res && typeof res.message === "string" && res.message.trim()
                  ? res.message.trim()
                  : isEn()
                    ? "Thank you. We received your support request."
                    : "شكرًا لك. استلمنا طلب الدعم.";
              showStatus(msg, true);
              if (supportForm.reset) supportForm.reset();
              trigger.disabled = true;
              setSubmitting(false);
            })
            .catch(function (err) {
              var text =
                err && typeof err.message === "string" && err.message.trim()
                  ? err.message.trim()
                  : copy().sendFailed;
              showStatus(text, false);
              setSubmitting(false);
            });
        },
        function () {
          showStatus(copy().sendFailed, false);
          setSubmitting(false);
        },
      );
    }

    function openServiceForm() {
      var key = select.value;
      var topic = TOPICS[key];
      if (!topic) return;
      showStatus("");
      ensureRegistration(
        function () {
          global.SehamRegistration.open(trigger);
        },
        function () {
          showStatus(copy().modalUnavailable, false);
        },
      );
    }

    function applyTopic() {
      var key = (select.value || "").trim();
      releaseContactScrollTrap();
      showStatus("");
      trigger.removeAttribute("data-seham-registration-open");
      trigger.removeAttribute("data-service-kind");
      trigger.removeAttribute("data-service-slug");
      trigger.removeAttribute("data-service-title");
      trigger.disabled = false;
      trigger.removeAttribute("aria-haspopup");
      trigger.removeAttribute("aria-controls");

      var isSupport = key === "support";
      var topic = key && TOPICS[key];
      var showServicePanel = Boolean(topic);

      if (supportForm) {
        supportForm.hidden = !isSupport;
        if (supportCategory) supportCategory.required = isSupport;
        if (supportFullName) supportFullName.required = isSupport;
        if (supportEmail) supportEmail.required = isSupport;
        if (supportMessage) supportMessage.required = isSupport;
      }

      if (servicePanel) {
        servicePanel.hidden = !showServicePanel;
        if (showServicePanel && topic) {
          var title = isEn() ? topic.titleEn : topic.titleAr;
          if (serviceTitle) serviceTitle.textContent = title;
          if (serviceIntro) serviceIntro.textContent = copy().serviceIntro;
        }
      }

      if (isSupport) {
        trigger.setAttribute("data-seham-registration-skip", "");
      } else {
        trigger.removeAttribute("data-seham-registration-skip");
      }

      if (topic) {
        var serviceLabel = isEn() ? topic.titleEn : topic.titleAr;
        trigger.setAttribute("data-seham-registration-open", "");
        trigger.setAttribute("data-service-kind", topic.kind);
        trigger.setAttribute("data-service-slug", topic.slug);
        trigger.setAttribute("data-service-title", serviceLabel);
        trigger.setAttribute("aria-haspopup", "dialog");
        trigger.setAttribute("aria-controls", "seham-registration-modal");
      }

      updateButtonLabel();
      ensureContactChromeVisible();
    }

    function onTopicChange() {
      applyTopic();
    }

    select.addEventListener("change", onTopicChange);
    select.addEventListener("input", onTopicChange);

    trigger.addEventListener("click", function (e) {
      var key = (select.value || "").trim();
      if (!key) {
        e.preventDefault();
        e.stopImmediatePropagation();
        showStatus(copy().pickTopic, false);
        select.focus();
        return;
      }
      if (key === "support") {
        e.preventDefault();
        e.stopImmediatePropagation();
        submitSupport();
        return;
      }
      if (TOPICS[key]) {
        e.preventDefault();
        e.stopImmediatePropagation();
        openServiceForm();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      showStatus(copy().pickTopic, false);
    });

    if (supportShortcut) {
      supportShortcut.addEventListener("click", function (e) {
        e.preventDefault();
        select.value = "support";
        applyTopic();
        showStatus("");
        var formSection = document.getElementById("form");
        if (formSection && formSection.scrollIntoView) {
          formSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        if (supportCategory) supportCategory.focus();
        else select.focus();
      });
    }

    document.addEventListener("seham-registration-submitted", function (ev) {
      if (currentMode() !== "service") return;
      var msg =
        ev && ev.detail && typeof ev.detail.message === "string" && ev.detail.message.trim()
          ? ev.detail.message.trim()
          : isEn()
            ? "Thank you. We received your request."
            : "شكرًا لك. استلمنا طلبك.";
      showStatus(msg, true);
    });

    applyTopic();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wire);
  } else {
    wire();
  }

  global.SehamContactPage = { topics: TOPICS };
})(window);