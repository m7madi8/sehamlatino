(function (global) {
  "use strict";

  if (global.SehamRegistration && global.SehamRegistration.open) return;

  var lang = (document.documentElement.lang || "ar").toLowerCase().startsWith("en") ? "en" : "ar";
  var isEn = lang === "en";

  function idempotencyKey() {
    if (global.crypto && global.crypto.randomUUID) return global.crypto.randomUUID();
    return "reg-" + Date.now();
  }

  var copy = isEn
    ? {
        title: "Register",
        kicker: "Seham Latino",
        submit: "Send request",
        submitting: "Sending your request...",
        success: "Thank you! We received your request. We will review the details and contact you soon.",
        thanksTitle: "Thank you!",
        thanksClose: "Close",
        service: "Service",
        fullName: "Full name",
        email: "Email",
        phone: "Phone",
        country: "Country code *",
        national: "Phone number *",
        location: "Location / city",
        gender: "Gender",
        genderFemale: "Female",
        genderMale: "Male",
        genderOther: "Other",
        genderPrefer: "Prefer not to say",
        notes: "Notes (optional)",
        close: "Close",
        apiUnavailable:
          "We could not send your request right now. Please try again.",
        genericError: "We could not send your request right now. Please try again.",
        missingService: "This registration link is not fully configured. Please refresh or contact support.",
        packageLabel: "Choose your package",
        packageRequired: "Please choose a package before sending your request.",
        packageLoading: "Loading packages…",
        packageLoadError: "Could not load packages. Refresh the page or try again later.",
        promoLabel: "Promo code (optional)",
        promoPlaceholder: "Enter code",
        promoApply: "Apply",
        promoSubtotal: "Price",
        promoDiscount: "Discount",
        promoDue: "Amount due",
        promoChecking: "Checking code…",
        promoAcceptedNoPrice:
          "Code accepted. The final amount will be shown when you pay after approval.",
        next: "Next",
        back: "Back",
        stepPickHeading: "Choose your package",
        step1Heading: "Your contact details",
        step2Heading: "Request details",
        validationError: "Please make sure all required details are entered correctly.",
        fieldRequired: "This field is required.",
        fieldEmail: "Please enter a valid email address.",
        fieldPhone: "Please enter a valid phone number.",
        fieldCountry: "Please enter a valid country code, such as +972.",
      }
    : {
        title: "طلب تسجيل",
        kicker: "سهام لاتينو",
        submit: "إرسال الطلب",
        submitting: "جارٍ إرسال الطلب...",
        success: "شكراً لك! تم استلام طلبك بنجاح. ستتم مراجعة التفاصيل والتواصل معك قريباً.",
        thanksTitle: "شكراً لك!",
        thanksClose: "إغلاق",
        service: "الخدمة",
        fullName: "الاسم الكامل",
        email: "البريد الإلكتروني",
        phone: "الهاتف",
        country: "رمز الدولة *",
        national: "رقم الهاتف *",
        location: "المكان / المدينة",
        gender: "الجنس",
        genderFemale: "أنثى",
        genderMale: "ذكر",
        genderOther: "آخر",
        genderPrefer: "أفضل عدم الذكر",
        notes: "ملاحظات (اختياري)",
        close: "إغلاق",
        apiUnavailable: "لم نتمكن من إرسال طلبك حالياً. يرجى المحاولة مرة أخرى.",
        genericError: "لم نتمكن من إرسال طلبك حالياً. يرجى المحاولة مرة أخرى.",
        missingService: "رابط التسجيل غير مكتمل الإعداد. حدّثي الصفحة أو تواصلي مع الدعم.",
        packageLabel: "اختاري الرزمة",
        packageRequired: "اختاري رزمة قبل إرسال الطلب.",
        packageLoading: "جاري تحميل الرزم…",
        packageLoadError: "تعذّر تحميل الرزم. حدّثي الصفحة أو حاولي لاحقًا.",
        promoLabel: "كود الخصم (اختياري)",
        promoPlaceholder: "أدخلي الكود",
        promoApply: "تطبيق",
        promoSubtotal: "السعر",
        promoDiscount: "الخصم",
        promoDue: "المبلغ المستحق",
        promoChecking: "جاري التحقق من الرمز…",
        promoAcceptedNoPrice: "تم قبول الرمز. سيظهر المبلغ النهائي عند الدفع بعد الموافقة.",
        next: "التالي",
        back: "رجوع",
        stepPickHeading: "اختاري الرزمة",
        step1Heading: "بيانات التواصل",
        step2Heading: "تفاصيل الطلب",
        validationError: "يرجى التأكد من إدخال جميع البيانات المطلوبة بشكل صحيح.",
        fieldRequired: "هذا الحقل مطلوب.",
        fieldEmail: "يرجى إدخال بريد إلكتروني صحيح.",
        fieldPhone: "يرجى إدخال رقم هاتف صحيح.",
        fieldCountry: "يرجى إدخال رمز دولة صحيح، مثل ‎+972.",
      };

  function userFacingError(err) {
    var api = global.SehamAcademyApi;
    var base = copy.genericError;
    if (api && typeof api.registrationSubmitErrorMessage === "function") {
      base = api.registrationSubmitErrorMessage(err) || copy.genericError;
    } else if (err && (err.code === "network_error" || err.status === 0)) {
      base = copy.apiUnavailable;
    }
    return base;
  }

  function canSubmit() {
    var api = global.SehamAcademyApi;
    return Boolean(api && typeof api.submitRegistrationRequest === "function");
  }

  function omitProfileFields() {
    return Boolean(document.body && document.body.classList.contains("page-contact"));
  }

  function isConfirmedCreate(res) {
    if (!res || typeof res !== "object") return false;
    if (res.requestReference) return true;
    if (res.status === "new") return true;
    return false;
  }

  var dialog = document.createElement("dialog");
  dialog.className = "seham-registration-modal";
  dialog.id = "seham-registration-modal";
  dialog.lang = isEn ? "en" : "ar";
  dialog.dir = isEn ? "ltr" : "rtl";
  dialog.setAttribute("data-lenis-prevent", "");
  dialog.innerHTML =
    '<form class="srm-inner" novalidate autocomplete="on">' +
    '<button type="button" class="srm-close" data-srm-close aria-label="' + copy.close + '">×</button>' +
    '<p class="srm-kicker">' + copy.kicker + "</p>" +
    '<h2 class="srm-title" id="srm-title">' + copy.title + "</h2>" +
    '<p class="srm-step-label" id="srm-step-label" data-srm-step-label>' + copy.step1Heading + "</p>" +
    '<p class="srm-service" id="srm-service" hidden></p>' +
    '<span class="srm-hp" aria-hidden="true"><input type="text" name="srm_hp" id="srm-hp" autocomplete="off" tabindex="-1" /></span>' +
    '<div class="srm-body" id="srm-body" data-lenis-prevent="">' +
    '<div class="srm-step" data-srm-panel="pick" hidden>' +
    '<div class="srm-packages" id="srm-packages" hidden>' +
    '<p class="srm-packages__label" id="srm-packages-label"></p>' +
    '<div class="srm-packages__list" id="srm-packages-list" role="radiogroup" aria-labelledby="srm-packages-label"></div>' +
    "</div></div>" +
    '<div class="srm-step" data-srm-panel="1">' +
    '<label class="srm-field"><span>' + copy.fullName + '</span><input name="fullName" required autocomplete="name" /><span class="srm-field-error" data-srm-error-for="fullName" hidden></span></label>' +
    '<label class="srm-field"><span>' + copy.email + '</span><input name="email" type="email" required autocomplete="email" /><span class="srm-field-error" data-srm-error-for="email" hidden></span></label>' +
    '<div class="srm-row">' +
    '<label class="srm-field"><span>' + copy.country + '</span><input name="cc" inputmode="tel" value="+972" required /><span class="srm-field-error" data-srm-error-for="cc" hidden></span></label>' +
    '<label class="srm-field"><span>' + copy.national + '</span><input name="phone" inputmode="tel" required autocomplete="tel-national" /><span class="srm-field-error" data-srm-error-for="phone" hidden></span></label>' +
    "</div>" +
    '<label class="srm-field" data-srm-profile="location"><span>' + copy.location + '</span><input name="location" required /><span class="srm-field-error" data-srm-error-for="location" hidden></span></label>' +
    '<label class="srm-field" data-srm-profile="gender"><span>' + copy.gender + '</span><select name="gender" required>' +
    '<option value="">' + (isEn ? "Select…" : "اختاري…") + "</option>" +
    '<option value="female">' + copy.genderFemale + "</option>" +
    '<option value="male">' + copy.genderMale + "</option>" +
    '<option value="other">' + copy.genderOther + "</option>" +
    '<option value="prefer_not_say">' + copy.genderPrefer + "</option>" +
    '</select><span class="srm-field-error" data-srm-error-for="gender" hidden></span></label>' +
    "</div>" +
    '<div class="srm-step" data-srm-panel="2" hidden>' +
    '<p class="srm-eligibility" id="srm-eligibility" role="status" hidden></p>' +
    '<div class="srm-promo" data-srm-promo-wrap>' +
    '<label class="srm-field srm-field--promo"><span>' + copy.promoLabel + '</span>' +
    '<div class="srm-promo-row">' +
    '<input name="promoCode" type="text" data-srm-promo-code placeholder="' +
    copy.promoPlaceholder +
    '" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" />' +
    '<button type="button" class="srm-promo-apply" data-srm-promo-apply>' +
    copy.promoApply +
    "</button></div></label>" +
    '<div class="srm-order-pricing" data-srm-order-pricing hidden>' +
    '<div class="srm-order-line" data-srm-subtotal-row><span>' +
    copy.promoSubtotal +
    '</span><strong dir="ltr" data-srm-subtotal></strong></div>' +
    '<div class="srm-order-line" data-srm-discount-row hidden><span>' +
    copy.promoDiscount +
    '</span><strong dir="ltr" data-srm-discount></strong></div>' +
    '<div class="srm-order-line srm-order-line--due"><span>' +
    copy.promoDue +
    '</span><strong dir="ltr" data-srm-total></strong></div></div>' +
    '<p class="srm-promo-hint" data-srm-promo-hint hidden></p>' +
    "</div>" +
    '<label class="srm-field"><span>' + copy.notes + '</span><textarea name="notes" rows="2"></textarea></label>' +
    "</div>" +
    "</div>" +
    '<div class="srm-thanks" id="srm-thanks" hidden>' +
    '<p class="srm-thanks__title" id="srm-thanks-title">' + copy.thanksTitle + "</p>" +
    '<p class="srm-thanks__body" id="srm-thanks-body">' + copy.success + "</p>" +
    '<button type="button" class="srm-submit" data-srm-thanks-close>' + copy.thanksClose + "</button>" +
    "</div>" +
    '<div class="srm-foot">' +
    '<button class="srm-submit-hidden" type="submit" tabindex="-1" aria-hidden="true" hidden></button>' +
    '<div class="srm-actions">' +
    '<button type="button" class="srm-back" data-srm-back hidden>' +
    copy.back +
    "</button>" +
    '<button type="button" class="srm-next" data-srm-next>' +
    copy.next +
    "</button>" +
    '<button type="button" class="srm-submit" id="srm-submit-btn" hidden>' +
    copy.submit +
    "</button></div>" +
    '<p class="srm-status" id="srm-status" role="status" aria-live="polite" hidden></p>' +
    "</div>" +
    "</form>";

  document.body.appendChild(dialog);

  var lockedScrollY = 0;
  var lockedByRegistration = false;

  var bodyPanel = dialog.querySelector("#srm-body");
  var stepLabel = dialog.querySelector("[data-srm-step-label]");

  function lockPageScroll() {
    if (lockedByRegistration) return;
    lockedScrollY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.classList.add("is-scroll-locked");
    document.documentElement.dataset.scrollY = String(lockedScrollY);
    document.body.style.position = "fixed";
    document.body.style.top = "-" + lockedScrollY + "px";
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    if (window.__sehamLenis && typeof window.__sehamLenis.stop === "function") {
      window.__sehamLenis.stop();
    }
    lockedByRegistration = true;
  }

  function unlockPageScroll() {
    if (!lockedByRegistration) return;
    lockedByRegistration = false;
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.width = "";
    var menu = document.getElementById("sl-menu");
    if (!(menu && menu.open)) {
      document.documentElement.classList.remove("is-scroll-locked");
      delete document.documentElement.dataset.scrollY;
    }
    if (window.__sehamLenis && window.__sehamLenis.isStopped && typeof window.__sehamLenis.start === "function") {
      window.__sehamLenis.start();
    }
    window.scrollTo(0, lockedScrollY);
  }

  dialog.addEventListener("touchmove", function (e) {
    if (e.target === dialog) e.preventDefault();
  });

  dialog.addEventListener("focusin", function (e) {
    var target = e.target;
    if (!target || !target.closest || !target.closest("#srm-body")) return;
    if (target.tagName !== "INPUT" && target.tagName !== "SELECT" && target.tagName !== "TEXTAREA") return;
    global.setTimeout(function () {
      try {
        target.scrollIntoView({ block: "nearest", behavior: "smooth" });
      } catch (_) {
        target.scrollIntoView(true);
      }
    }, 320);
  });

  function applyProfileFieldVisibility() {
    var hide = omitProfileFields();
    var fields = dialog.querySelectorAll("[data-srm-profile]");
    fields.forEach(function (label) {
      label.hidden = hide;
      var input = label.querySelector("input, select");
      if (!input) return;
      if (hide) {
        input.removeAttribute("required");
        input.disabled = true;
      } else {
        input.setAttribute("required", "");
        input.disabled = false;
      }
    });
  }

  applyProfileFieldVisibility();

  var state = {
    serviceKind: "",
    serviceSlug: "",
    serviceTitle: "",
    pickerMode: false,
    pickerKey: "",
    packageScope: "",
    packageLabel: "",
    packageSlug: "",
    packagesLoaded: false,
  };
  var submitting = false;
  var packagesCache = [];

  var formStep = 1;
  var submitBtn = dialog.querySelector("#srm-submit-btn");
  var nextBtn = dialog.querySelector("[data-srm-next]");
  var backBtn = dialog.querySelector("[data-srm-back]");
  var stepPanelPick = dialog.querySelector('[data-srm-panel="pick"]');
  var stepPanel1 = dialog.querySelector('[data-srm-panel="1"]');
  var stepPanel2 = dialog.querySelector('[data-srm-panel="2"]');
  var promoInput = dialog.querySelector("[data-srm-promo-code]");
  var promoApplyBtn = dialog.querySelector("[data-srm-promo-apply]");
  var promoPricing = dialog.querySelector("[data-srm-order-pricing]");
  var promoHint = dialog.querySelector("[data-srm-promo-hint]");
  var appliedPromo = "";

  function resetPromoPricing() {
    appliedPromo = "";
    if (promoPricing) promoPricing.hidden = true;
    if (promoHint) {
      promoHint.hidden = true;
      promoHint.textContent = "";
    }
    var discRow = dialog.querySelector("[data-srm-discount-row]");
    if (discRow) discRow.hidden = true;
  }

  function paintPromoPreview(preview) {
    if (!promoPricing) return;
    if (!preview || !preview.pricingAvailable) {
      promoPricing.hidden = true;
      if (promoHint) {
        promoHint.hidden = false;
        promoHint.textContent = copy.promoAcceptedNoPrice;
      }
      return;
    }
    if (promoHint) promoHint.hidden = true;
    promoPricing.hidden = false;
    var subEl = dialog.querySelector("[data-srm-subtotal]");
    var discEl = dialog.querySelector("[data-srm-discount]");
    var totalEl = dialog.querySelector("[data-srm-total]");
    var discRow = dialog.querySelector("[data-srm-discount-row]");
    if (subEl) subEl.textContent = preview.subtotalDisplay || "";
    if (discEl) discEl.textContent = preview.discountDisplay ? "-" + preview.discountDisplay : "";
    if (totalEl) totalEl.textContent = preview.totalDisplay || "";
    if (discRow) discRow.hidden = !(preview.discountMinor > 0);
    appliedPromo = String((promoInput && promoInput.value) || "").trim();
  }

  function applyRegistrationPromo() {
    var api = global.SehamAcademyApi;
    var code = String((promoInput && promoInput.value) || "").trim();
    if (!code) {
      resetPromoPricing();
      return;
    }
    if (!state.serviceSlug || !state.serviceKind) {
      showStatus(state.pickerMode ? copy.packageRequired : copy.missingService, true);
      return;
    }
    if (!formEl || !api || typeof api.previewRegistrationPromo !== "function") return;
    var email = String((formEl.email && formEl.email.value) || "").trim();
    if (!email) {
      setFieldError("email", copy.fieldRequired);
      showStatus(copy.validationError, true);
      return;
    }
    if (promoApplyBtn) promoApplyBtn.disabled = true;
    showStatus(copy.promoChecking, false);
    api
      .previewRegistrationPromo({
        serviceKind: state.serviceKind,
        serviceSlug: state.serviceSlug,
        packageSlug: state.packageSlug || undefined,
        promoCode: code,
        email: email,
      })
      .then(function (preview) {
        if (!preview || preview.promoValid === false) {
          resetPromoPricing();
          showStatus(
            isEn ? "This promo code is not valid." : "رمز الخصم غير صالح.",
            true,
          );
          return;
        }
        paintPromoPreview(preview);
        clearStatus();
      })
      .catch(function (err) {
        resetPromoPricing();
        showStatus(userFacingError(err), true);
      })
      .finally(function () {
        if (promoApplyBtn) promoApplyBtn.disabled = false;
      });
  }

  if (promoApplyBtn) {
    promoApplyBtn.addEventListener("click", function (e) {
      e.preventDefault();
      applyRegistrationPromo();
    });
  }
  var packagesWrap = dialog.querySelector("#srm-packages");
  var packagesList = dialog.querySelector("#srm-packages-list");
  var packagesLabel = dialog.querySelector("#srm-packages-label");
  var thanksPanel = dialog.querySelector("#srm-thanks");
  var formFoot = dialog.querySelector(".srm-foot");

  function showStatus(message, isError) {
    var status = document.getElementById("srm-status");
    if (!status) return;
    status.hidden = false;
    status.textContent = message;
    status.classList.toggle("srm-status--error", !!isError);
    status.classList.toggle("srm-status--ok", !isError);
  }

  function clearStatus() {
    var status = document.getElementById("srm-status");
    if (!status) return;
    status.hidden = true;
    status.textContent = "";
    status.classList.remove("srm-status--error");
    status.classList.remove("srm-status--ok");
  }

  function clearFieldErrors() {
    dialog.querySelectorAll(".srm-field-error").forEach(function (el) {
      el.hidden = true;
      el.textContent = "";
    });
    dialog.querySelectorAll(".srm-field.is-invalid").forEach(function (el) {
      el.classList.remove("is-invalid");
    });
  }

  function setFieldError(name, message) {
    var field = dialog.querySelector('[name="' + name + '"]');
    var error = dialog.querySelector('[data-srm-error-for="' + name + '"]');
    if (field && field.closest(".srm-field")) field.closest(".srm-field").classList.add("is-invalid");
    if (!error) return;
    error.hidden = false;
    error.textContent = message;
  }

  function setSubmitting(active) {
    submitting = active;
    if (submitBtn) {
      submitBtn.disabled = active;
      submitBtn.textContent = active ? copy.submitting : copy.submit;
    }
    if (nextBtn) nextBtn.disabled = active;
    if (backBtn) backBtn.disabled = active;
    dialog.setAttribute("aria-busy", active ? "true" : "false");
  }

  function focusFirstInStep(panel) {
    if (!panel) return;
    var el = panel.querySelector(
      "input:not([disabled]):not([type='hidden']), select:not([disabled]), textarea:not([disabled]), button.srm-package",
    );
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
    } catch (_) {
      el.focus();
    }
  }

  function setFormStep(nextStep) {
    formStep = nextStep;
    if (formEl) formEl.dataset.srmStep = String(nextStep);
    var onPick = nextStep === 0;
    if (stepPanelPick) stepPanelPick.hidden = !onPick;
    if (stepPanel1) stepPanel1.hidden = nextStep !== 1;
    if (stepPanel2) stepPanel2.hidden = nextStep !== 2;
    if (packagesWrap) packagesWrap.hidden = !onPick || !state.pickerMode;
    if (backBtn) {
      backBtn.hidden = onPick || (nextStep === 1 && !state.pickerMode);
    }
    if (nextBtn) nextBtn.hidden = nextStep === 2;
    if (submitBtn) submitBtn.hidden = nextStep !== 2;
    if (stepLabel) {
      if (onPick) stepLabel.textContent = copy.stepPickHeading;
      else stepLabel.textContent = nextStep === 1 ? copy.step1Heading : copy.step2Heading;
    }
    if (nextStep === 2) {
      refreshEligibility();
      focusFirstInStep(stepPanel2);
    } else if (onPick) {
      focusFirstInStep(stepPanelPick);
    } else {
      focusFirstInStep(stepPanel1);
    }
  }

  function validatePickStep() {
    if (!state.pickerMode) return null;
    if (state.serviceSlug) return null;
    var first = packagesList ? packagesList.querySelector(".srm-package") : null;
    if (first) {
      try {
        first.focus({ preventScroll: false });
      } catch (_) {
        first.focus();
      }
    }
    showStatus(copy.packageRequired, true);
    return first || document.getElementById("srm-packages-list");
  }

  function goToNextStep() {
    if (submitting) return;
    if (formStep === 0) {
      var pickInvalid = validatePickStep();
      if (pickInvalid) return;
      clearStatus();
      setFormStep(1);
      if (bodyPanel) bodyPanel.scrollTop = 0;
      return;
    }
    goToStep2();
  }

  function validateStep1() {
    clearFieldErrors();
    var firstInvalid = null;

    function fail(name, message) {
      setFieldError(name, message);
      if (!firstInvalid) firstInvalid = formEl.querySelector('[name="' + name + '"]');
    }

    var fullName = String((formEl.fullName && formEl.fullName.value) || "").trim();
    var email = String((formEl.email && formEl.email.value) || "").trim();
    var cc = String((formEl.cc && formEl.cc.value) || "").trim();
    var phone = digitsOnly(formEl.phone && formEl.phone.value);
    var location = String((formEl.location && formEl.location.value) || "").trim();
    var gender = String((formEl.gender && formEl.gender.value) || "").trim();

    if (!fullName) fail("fullName", copy.fieldRequired);
    if (!email) fail("email", copy.fieldRequired);
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("email", copy.fieldEmail);
    if (!cc) fail("cc", copy.fieldRequired);
    else if (!/^\+\d{1,4}$/.test(cc.replace(/\s/g, ""))) fail("cc", copy.fieldCountry);
    if (!phone) fail("phone", copy.fieldRequired);
    else if (!/^\d{6,14}$/.test(phone)) fail("phone", copy.fieldPhone);

    if (!omitProfileFields()) {
      if (!location) fail("location", copy.fieldRequired);
      if (!gender) fail("gender", copy.fieldRequired);
    }

    return firstInvalid;
  }

  function goToStep2() {
    if (submitting) return;
    var invalid = validateStep1();
    if (invalid) {
      setFormStep(1);
      showStatus(copy.validationError, true);
      try {
        invalid.focus({ preventScroll: false });
      } catch (_) {
        invalid.focus();
      }
      return;
    }
    clearStatus();
    setFormStep(2);
    if (bodyPanel) bodyPanel.scrollTop = 0;
  }

  function hideThankYou() {
    dialog.classList.remove("is-thanks");
    if (thanksPanel) thanksPanel.hidden = true;
    if (bodyPanel) bodyPanel.hidden = false;
    if (formFoot) formFoot.hidden = false;
    if (packagesWrap && state.pickerMode) packagesWrap.hidden = false;
    var serviceEl = document.getElementById("srm-service");
    if (serviceEl && state.serviceTitle) serviceEl.hidden = false;
  }

  function showThankYou() {
    dialog.classList.add("is-thanks");
    if (bodyPanel) bodyPanel.hidden = true;
    if (formFoot) formFoot.hidden = true;
    if (packagesWrap) packagesWrap.hidden = true;
    var serviceEl = document.getElementById("srm-service");
    if (serviceEl) serviceEl.hidden = true;
    var eligibility = document.getElementById("srm-eligibility");
    if (eligibility) eligibility.hidden = true;
    if (thanksPanel) {
      thanksPanel.hidden = false;
      var closeBtn = thanksPanel.querySelector("[data-srm-thanks-close]");
      if (closeBtn) closeBtn.focus();
    }
    try {
      document.dispatchEvent(
        new CustomEvent("seham-registration-submitted", {
          bubbles: true,
          detail: { message: copy.success },
        }),
      );
    } catch (_) {
      /* custom events unavailable */
    }
  }

  function resetFormAfterSuccess() {
    if (!formEl) return;
    formEl.reset();
    var cc = formEl.querySelector('input[name="cc"]');
    if (cc) cc.value = "+972";
    var hp = formEl.querySelector("#srm-hp");
    if (hp) hp.value = "";
    clearFieldErrors();
    clearStatus();
    resetPromoPricing();
    setFormStep(state.pickerMode ? 0 : 1);
  }

  function refreshEligibility() {
    var banner = document.getElementById("srm-eligibility");
    if (!banner) return;
    banner.hidden = true;
    banner.textContent = "";
    if (document.body.classList.contains("page-couples")) return;
    var api = global.SehamAcademyApi;
    if (!api || !api.fetchRegistrationEligibility || !state.serviceSlug) return;
    api
      .fetchRegistrationEligibility(state.serviceKind, state.serviceSlug)
      .then(function (policy) {
        var text = api.eligibilityBannerText ? api.eligibilityBannerText(policy) : "";
        if (text) {
          banner.hidden = false;
          banner.textContent = text;
        }
      })
      .catch(function () {
        /* eligibility is optional; never block registration UI */
      });
  }

  function setService(kind, slug, title) {
    state.serviceKind = kind || "";
    state.serviceSlug = slug || "";
    state.serviceTitle = title || slug || "";
    var el = document.getElementById("srm-service");
    if (el) {
      if (state.serviceTitle) {
        el.hidden = false;
        el.textContent = copy.service + ": " + state.serviceTitle;
      } else {
        el.hidden = true;
      }
    }
    refreshEligibility();
  }

  function hidePackagePicker() {
    state.pickerMode = false;
    state.pickerKey = "";
    state.packageScope = "";
    state.packageLabel = "";
    state.packageSlug = "";
    if (packagesWrap) packagesWrap.hidden = true;
    if (packagesList) packagesList.innerHTML = "";
  }

  function showPackagePicker() {
    state.pickerMode = true;
    if (packagesWrap) packagesWrap.hidden = false;
    if (packagesLabel) packagesLabel.textContent = copy.packageLabel;
  }

  function packageBySlug(slug) {
    for (var i = 0; i < packagesCache.length; i++) {
      if (packagesCache[i].slug === slug) return packagesCache[i];
    }
    return null;
  }

  function selectPackage(slug, title) {
    if (!slug) return;
    var pkg = packageBySlug(slug);
    var kind = (pkg && pkg.serviceKind) || "private_lesson_offering";
    var regSlug = (pkg && (pkg.registrationSlug || pkg.slug)) || slug;
    var label = title || (pkg && pkg.title) || slug;
    state.serviceKind = kind;
    state.serviceSlug = regSlug;
    state.serviceTitle = label;
    state.packageLabel = label;
    state.packageSlug = slug;
    var buttons = packagesList ? packagesList.querySelectorAll(".srm-package") : [];
    buttons.forEach(function (btn) {
      var on = btn.getAttribute("data-slug") === slug;
      btn.classList.toggle("is-selected", on);
      btn.setAttribute("aria-checked", on ? "true" : "false");
    });
    setService(kind, regSlug, label);
    clearStatus();
    resetPromoPricing();
    if (formStep === 2 && promoInput && String(promoInput.value || "").trim()) {
      applyRegistrationPromo();
    }
  }

  function renderPackageList(packages, initialSlug) {
    if (!packagesList) return;
    packagesCache = packages || [];
    packagesList.innerHTML = "";
    var pkgs = global.SehamRegistrationPackages;
    packages.forEach(function (pkg) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "srm-package";
      btn.setAttribute("role", "radio");
      btn.setAttribute("data-slug", pkg.slug);
      btn.setAttribute("aria-checked", "false");
      var priceLine =
        pkgs && pkgs.formatPackagePriceLine ? pkgs.formatPackagePriceLine(pkg, isEn) : "";
      btn.innerHTML =
        '<span class="srm-package__title">' +
        (pkg.title || pkg.slug) +
        "</span>" +
        (pkg.description ? '<span class="srm-package__desc">' + pkg.description + "</span>" : "") +
        '<span class="srm-package__price">' +
        priceLine +
        "</span>";
      btn.addEventListener("click", function () {
        selectPackage(pkg.slug, pkg.title || pkg.slug);
      });
      packagesList.appendChild(btn);
    });
    state.packagesLoaded = true;
    if (initialSlug) {
      var row = packages.filter(function (p) {
        return p.slug === initialSlug;
      })[0];
      selectPackage(initialSlug, row ? row.title : initialSlug);
    } else {
      state.serviceKind = state.pickerKey === "in-person-lady" ? "studio_offering" : "private_lesson_offering";
      state.serviceSlug = "";
      state.serviceTitle = "";
      state.packageLabel = "";
      state.packageSlug = "";
      var el = document.getElementById("srm-service");
      if (el) el.hidden = true;
    }
  }

  function loadPackagePicker(initialSlug, pickerKey, scopeSelector) {
    var pkgs = global.SehamRegistrationPackages;
    if (!pkgs || !pkgs.fetchPackages) {
      showStatus(copy.packageLoadError, true);
      return;
    }
    if (packagesList) {
      packagesList.innerHTML =
        '<p class="srm-packages__loading">' + copy.packageLoading + "</p>";
    }
    pkgs
      .fetchPackages(pickerKey || "lady-style", scopeSelector || "")
      .then(function (list) {
        if (!list || !list.length) {
          showStatus(copy.packageLoadError, true);
          if (packagesList) packagesList.innerHTML = "";
          return;
        }
        renderPackageList(list, initialSlug);
      })
      .catch(function () {
        showStatus(copy.packageLoadError, true);
      });
  }

  function openModal(trigger) {
    if (!trigger) return;
    hideThankYou();
    resetPromoPricing();
    if (promoInput) promoInput.value = "";
    applyProfileFieldVisibility();
    hidePackagePicker();
    clearFieldErrors();
    var hp = dialog.querySelector("#srm-hp");
    if (hp) hp.value = "";
    var pickerOn = trigger.hasAttribute("data-registration-package-picker");
    if (pickerOn) {
      showPackagePicker();
      clearStatus();
      state.pickerKey = trigger.getAttribute("data-registration-package-picker") || "lady-style";
      state.packageScope = trigger.getAttribute("data-package-scope") || "";
      var preSlug = trigger.getAttribute("data-service-slug") || "";
      var preKind = state.pickerKey === "in-person-lady" ? "studio_offering" : "private_lesson_offering";
      setService(preKind, "", "");
      loadPackagePicker(preSlug, state.pickerKey, state.packageScope);
      setFormStep(0);
    } else {
      setFormStep(1);
      var kind = trigger.getAttribute("data-service-kind");
      var slug = trigger.getAttribute("data-service-slug");
      var title = trigger.getAttribute("data-service-title");
      if (!kind || !slug) {
        showStatus(copy.missingService, true);
      } else {
        setService(kind, slug, title);
        clearStatus();
      }
    }
    setSubmitting(false);
    if (typeof dialog.showModal === "function") {
      try {
        dialog.showModal();
      } catch (_) {
        /* already open */
      }
    }
    lockPageScroll();
    if (bodyPanel) bodyPanel.scrollTop = 0;
    if (!canSubmit()) {
      showStatus(copy.apiUnavailable, true);
    }
  }

  dialog.querySelector("[data-srm-close]")?.addEventListener("click", function () {
    dialog.close();
  });

  dialog.querySelector("[data-srm-thanks-close]")?.addEventListener("click", function () {
    dialog.close();
  });

  dialog.addEventListener("click", function (e) {
    if (e.target === dialog) dialog.close();
  });

  var formEl = dialog.querySelector("form.srm-inner");

  function digitsOnly(value) {
    return String(value || "").replace(/[\s\-()]/g, "");
  }

  function validateForm() {
    var firstInvalid = validateStep1();
    if (firstInvalid) return firstInvalid;
    return null;
  }

  function runSubmit() {
    if (submitting) return;
    if (!formEl) return;
    if (dialog.classList.contains("is-thanks")) return;
    if (formStep !== 2) {
      goToNextStep();
      return;
    }

    var invalid = validateForm();
    if (invalid) {
      showStatus(copy.validationError, true);
      try {
        invalid.focus({ preventScroll: false });
      } catch (_) {
        invalid.focus();
      }
      return;
    }

    if (state.pickerMode && !state.serviceSlug) {
      showStatus(copy.packageRequired, true);
      return;
    }

    if (!state.serviceKind || !state.serviceSlug) {
      showStatus(state.pickerMode ? copy.packageRequired : copy.missingService, true);
      return;
    }

    if (!canSubmit()) {
      showStatus(copy.apiUnavailable, true);
      return;
    }

    var fd = new FormData(formEl);
    var honeypot = String(fd.get("srm_hp") || "").trim();
    if (honeypot) {
      showStatus(copy.genericError, true);
      return;
    }

    var api = global.SehamAcademyApi;
    setSubmitting(true);
    clearStatus();

    var notes = String(fd.get("notes") || "");
    if (state.packageLabel && state.packageSlug) {
      var tag = isEn ? "Selected package: " : "الرزمة المختارة: ";
      var slugTag = " [" + state.packageSlug + "]";
      notes = notes
        ? tag + state.packageLabel + slugTag + "\n" + notes
        : tag + state.packageLabel + slugTag;
    }

    var payload = {
      serviceKind: state.serviceKind,
      serviceSlug: state.serviceSlug,
      packageSlug: state.packageSlug || undefined,
      fullName: String(fd.get("fullName") || ""),
      email: String(fd.get("email") || ""),
      whatsappCountryCode: String(fd.get("cc") || ""),
      whatsappNationalNumber: String(fd.get("phone") || ""),
      location: omitProfileFields() ? "" : String(fd.get("location") || ""),
      gender: omitProfileFields() ? "" : String(fd.get("gender") || ""),
      customerNotes: notes || undefined,
      honeypot: honeypot,
    };

    var promoRaw = String(fd.get("promoCode") || "").trim();
    if (promoRaw) payload.promoCode = promoRaw;

    api
      .submitRegistrationRequest(payload, idempotencyKey())
      .then(function (res) {
        if (!isConfirmedCreate(res)) {
          var unconfirmed = new Error("unconfirmed_create");
          unconfirmed.code = "unconfirmed_create";
          unconfirmed.status = 502;
          throw unconfirmed;
        }
        setSubmitting(false);
        resetFormAfterSuccess();
        showThankYou();
      })
      .catch(function (err) {
        setSubmitting(false);
        showStatus(userFacingError(err), true);
      });
  }

  dialog.addEventListener("close", function () {
    if (submitting) return;
    setSubmitting(false);
    hidePackagePicker();
    hideThankYou();
    setFormStep(1);
    unlockPageScroll();
  });

  dialog.addEventListener("cancel", function (e) {
    if (submitting) e.preventDefault();
  });

  if (formEl) {
    formEl.addEventListener("submit", function (e) {
      e.preventDefault();
      runSubmit();
    });
    formEl.addEventListener("input", function (e) {
      var t = e.target;
      if (!t || !t.name) return;
      var error = dialog.querySelector('[data-srm-error-for="' + t.name + '"]');
      if (error) {
        error.hidden = true;
        error.textContent = "";
      }
      if (t.closest && t.closest(".srm-field")) t.closest(".srm-field").classList.remove("is-invalid");
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      goToNextStep();
    });
  }

  if (backBtn) {
    backBtn.addEventListener("click", function (e) {
      e.preventDefault();
      clearStatus();
      if (formStep === 2) setFormStep(1);
      else if (formStep === 1 && state.pickerMode) setFormStep(0);
      if (bodyPanel) bodyPanel.scrollTop = 0;
    });
  }

  if (submitBtn) {
    submitBtn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      runSubmit();
    });
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-seham-registration-open]");
    if (!t) return;
    if (t.tagName === "A") e.preventDefault();
    e.stopPropagation();
    openModal(t);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var t = e.target.closest("[data-seham-registration-open]");
    if (!t || t.tagName === "A") return;
    e.preventDefault();
    openModal(t);
  });

  global.SehamRegistration = { open: openModal, setService: setService };
})(window);
