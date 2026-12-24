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
        submitting: "Sending…",
        success: "We received your request. Seham will review it and send a payment link.",
        service: "Service",
        fullName: "Full name",
        email: "Email",
        phone: "Phone",
        country: "Country code",
        national: "Number",
        location: "Location / city",
        gender: "Gender",
        genderFemale: "Female",
        genderMale: "Male",
        genderOther: "Other",
        genderPrefer: "Prefer not to say",
        notes: "Notes (optional)",
        close: "Close",
        apiUnavailable:
          "Registration is temporarily unavailable. Make sure the academy app is running locally, or try again later. You can also email support@sehamlatino.co.",
        genericError: "Could not send your request. Please check the form and try again.",
        missingService: "This registration link is not fully configured. Please refresh or contact support.",
        packageLabel: "Choose your package",
        packageRequired: "Please choose a package before sending your request.",
        packageLoading: "Loading packages…",
        packageLoadError: "Could not load packages. Refresh the page or try again later.",
        promoLabel: "Promo code (optional)",
        promoPlaceholder: "Enter code",
        validationError: "Please complete the required fields correctly.",
      }
    : {
        title: "طلب تسجيل",
        kicker: "سهام لاتينو",
        submit: "إرسال الطلب",
        submitting: "جاري الإرسال…",
        success: "استلمنا طلبك. سهام ستراجعه وترسل رابط الدفع.",
        service: "الخدمة",
        fullName: "الاسم الكامل",
        email: "البريد الإلكتروني",
        phone: "الهاتف",
        country: "رمز الدولة",
        national: "رقم الهاتف",
        location: "المكان / المدينة",
        gender: "الجنس",
        genderFemale: "أنثى",
        genderMale: "ذكر",
        genderOther: "آخر",
        genderPrefer: "أفضل عدم الذكر",
        notes: "ملاحظات (اختياري)",
        close: "إغلاق",
        apiUnavailable:
          "التسجيل غير متاح مؤقتًا. تأكدي أن تطبيق الأكاديمية يعمل محليًا، أو حاولي لاحقًا. يمكنك أيضًا مراسلة support@sehamlatino.co.",
        genericError: "تعذّر إرسال الطلب. تأكدي من البيانات وحاولي مجددًا.",
        missingService: "رابط التسجيل غير مكتمل الإعداد. حدّثي الصفحة أو تواصلي مع الدعم.",
        packageLabel: "اختاري الرزمة",
        packageRequired: "اختاري رزمة قبل إرسال الطلب.",
        packageLoading: "جاري تحميل الرزم…",
        packageLoadError: "تعذّر تحميل الرزم. حدّثي الصفحة أو حاولي لاحقًا.",
        promoLabel: "كود الخصم (اختياري)",
        promoPlaceholder: "أدخلي الكود",
        validationError: "أكملي الحقول المطلوبة بشكل صحيح.",
      };

  function normalizePromoInput(raw) {
    return String(raw || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "");
  }

  function userFacingError(err) {
    var api = global.SehamAcademyApi;
    if (api && typeof api.registrationSubmitErrorMessage === "function") {
      return api.registrationSubmitErrorMessage(err);
    }
    if (!err) return copy.genericError;
    if (err.code === "network_error" || err.status === 0) return copy.apiUnavailable;
    return copy.genericError;
  }

  function canSubmit() {
    var api = global.SehamAcademyApi;
    return Boolean(api && typeof api.submitRegistrationRequest === "function");
  }

  function omitProfileFields() {
    return Boolean(document.body && document.body.classList.contains("page-contact"));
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
    '<p class="srm-service" id="srm-service" hidden></p>' +
    '<div class="srm-packages" id="srm-packages" hidden>' +
    '<p class="srm-packages__label" id="srm-packages-label"></p>' +
    '<div class="srm-packages__list" id="srm-packages-list" role="radiogroup" aria-labelledby="srm-packages-label"></div>' +
    "</div>" +
    '<p class="srm-eligibility" id="srm-eligibility" role="status" hidden></p>' +
    '<span class="srm-hp" aria-hidden="true"><input type="text" name="company" autocomplete="off" tabindex="-1" /></span>' +
    '<div class="srm-scroll" id="srm-scroll" data-lenis-prevent="">' +
    '<label class="srm-field"><span>' + copy.fullName + '</span><input name="fullName" required autocomplete="name" /></label>' +
    '<label class="srm-field"><span>' + copy.email + '</span><input name="email" type="email" required autocomplete="email" /></label>' +
    '<div class="srm-row">' +
    '<label class="srm-field"><span>' + copy.country + '</span><input name="cc" inputmode="tel" value="+972" required /></label>' +
    '<label class="srm-field"><span>' + copy.national + '</span><input name="phone" inputmode="tel" required autocomplete="tel-national" /></label>' +
    '</div>' +
    '<label class="srm-field" data-srm-profile="location"><span>' + copy.location + '</span><input name="location" required /></label>' +
    '<label class="srm-field" data-srm-profile="gender"><span>' + copy.gender + '</span><select name="gender" required>' +
    '<option value="">' + (isEn ? "Select…" : "اختاري…") + "</option>" +
    '<option value="female">' + copy.genderFemale + "</option>" +
    '<option value="male">' + copy.genderMale + "</option>" +
    '<option value="other">' + copy.genderOther + "</option>" +
    '<option value="prefer_not_say">' + copy.genderPrefer + "</option>" +
    "</select></label>" +
    '<label class="srm-field"><span>' + copy.notes + '</span><textarea name="notes" rows="2"></textarea></label>' +
    '<div class="srm-promo">' +
    '<label class="srm-field srm-field--promo" for="srm-promo-code"><span>' +
    copy.promoLabel +
    '</span><input id="srm-promo-code" name="promoCode" type="text" maxlength="64" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="' +
    copy.promoPlaceholder +
    '" data-srm-promo-code /></label></div>' +
    "</div>" +
    '<div class="srm-foot">' +
    '<button class="srm-submit-hidden" type="submit" tabindex="-1" aria-hidden="true" hidden></button>' +
    '<div class="srm-actions"><button type="button" class="srm-submit" id="srm-submit-btn">' + copy.submit + "</button></div>" +
    '<p class="srm-status" id="srm-status" role="status" aria-live="polite" hidden></p>' +
    "</div>" +
    "</form>";

  document.body.appendChild(dialog);

  var lockedScrollY = 0;
  var lockedByRegistration = false;

  var scrollPanel = dialog.querySelector("#srm-scroll");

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
    if (!target || !target.closest || !target.closest("#srm-scroll")) return;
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

  var submitBtn = dialog.querySelector(".srm-submit");
  var packagesWrap = dialog.querySelector("#srm-packages");
  var packagesList = dialog.querySelector("#srm-packages-list");
  var packagesLabel = dialog.querySelector("#srm-packages-label");

  function showStatus(message, isError) {
    var status = document.getElementById("srm-status");
    if (!status) return;
    status.hidden = false;
    status.textContent = message;
    status.classList.toggle("srm-status--error", !!isError);
  }

  function clearStatus() {
    var status = document.getElementById("srm-status");
    if (!status) return;
    status.hidden = true;
    status.textContent = "";
    status.classList.remove("srm-status--error");
  }

  function setSubmitting(active) {
    submitting = active;
    if (!submitBtn) return;
    submitBtn.disabled = active;
    submitBtn.textContent = active ? copy.submitting : copy.submit;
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
    applyProfileFieldVisibility();
    hidePackagePicker();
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
    } else {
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
    if (scrollPanel) scrollPanel.scrollTop = 0;
    if (!canSubmit()) {
      showStatus(copy.apiUnavailable, true);
    }
  }

  dialog.querySelector("[data-srm-close]")?.addEventListener("click", function () {
    dialog.close();
  });

  dialog.addEventListener("click", function (e) {
    if (e.target === dialog) dialog.close();
  });

  var formEl = dialog.querySelector("form.srm-inner");

  function firstInvalidField(form) {
    if (!form || typeof form.querySelector !== "function") return null;
    var fields = form.querySelectorAll("input, select, textarea");
    for (var i = 0; i < fields.length; i++) {
      var el = fields[i];
      if (el.disabled || el.closest(".srm-hp")) continue;
      if (!el.checkValidity()) return el;
    }
    return null;
  }

  function runSubmit() {
    if (submitting) return;
    if (!formEl) return;

    var invalid = firstInvalidField(formEl);
    if (invalid) {
      showStatus(copy.validationError, true);
      try {
        invalid.focus({ preventScroll: false });
      } catch (_) {
        invalid.focus();
      }
      if (typeof formEl.reportValidity === "function") formEl.reportValidity();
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
    if (fd.get("company")) return;

    var api = global.SehamAcademyApi;
    var savedPromo = normalizePromoInput(fd.get("promoCode"));
    setSubmitting(true);
    clearStatus();

    var notes = String(fd.get("notes") || "");
    if (state.packageLabel && state.pickerKey === "in-person-lady") {
      var tag = isEn ? "Selected package: " : "الرزمة المختارة: ";
      var slugTag = state.packageSlug ? " [" + state.packageSlug + "]" : "";
      notes = notes
        ? tag + state.packageLabel + slugTag + "\n" + notes
        : tag + state.packageLabel + slugTag;
    }

    var payload = {
      serviceKind: state.serviceKind,
      serviceSlug: state.serviceSlug,
      fullName: String(fd.get("fullName") || ""),
      email: String(fd.get("email") || ""),
      whatsappCountryCode: String(fd.get("cc") || ""),
      whatsappNationalNumber: String(fd.get("phone") || ""),
      location: omitProfileFields() ? "" : String(fd.get("location") || ""),
      gender: omitProfileFields() ? "" : String(fd.get("gender") || ""),
      customerNotes: notes || undefined,
    };
    if (savedPromo) payload.promoCode = savedPromo;

    api
      .submitRegistrationRequest(payload, idempotencyKey())
      .then(function () {
        setSubmitting(false);
        showStatus(copy.success, false);
        formEl.reset();
        var cc = formEl.querySelector('input[name="cc"]');
        if (cc) cc.value = "+972";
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