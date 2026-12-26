/* Gift experience modal — pick program, then purchaser contact, then recipient/checkout.
   If gift checkout is available, step 2 posts to the API.
   Otherwise it shows that checkout is not available yet.
   Listen on the dialog for `seham:gift-selected`:
     detail.programId = "private-lesson" | "in-person-course" | "online-course"
   preventDefault() on that event to replace the default completion path. */
(function () {
  const dialog = document.getElementById("seham-gift-modal");
  if (!dialog) {
    const fillPagePrices = function () {
      const api = window.SehamAcademyApi;
      if (!api) {
        window.setTimeout(fillPagePrices, 200);
        return;
      }
      const isEn = (document.documentElement.lang || "").toLowerCase().startsWith("en");
      api.getGifts().then(function (data) {
        const byProgram = {};
        (data.gifts || []).forEach(function (g) {
          if (g.modalProgramValue) byProgram[g.modalProgramValue] = g;
        });
        document.querySelectorAll("[data-gift-page-price]").forEach(function (node) {
          const meta = byProgram[node.getAttribute("data-gift-page-price")];
          const amounts = ((meta && meta.displayPrices) || []).map(function (row) { return row.displayAmount; }).filter(Boolean);
          node.textContent = amounts.length ? amounts.join(" / ") : (isEn ? "Price unavailable" : "السعر غير متاح");
        });
      }).catch(function () {});
    };
    if (document.querySelector("[data-gift-page-price]")) fillPagePrices();
    return;
  }
  if (dialog.dataset.bound === "1") return;
  dialog.dataset.bound = "1";

  const form = dialog.querySelector("form");
  const next = dialog.querySelector(".slg-next");
  const back = dialog.querySelector(".slg-back");
  const status = dialog.querySelector(".slg-status");
  const title = dialog.querySelector("#seham-gift-title");
  const desc = dialog.querySelector("#seham-gift-desc");
  const closeBtn = dialog.querySelector("[data-seham-gift-close]");
  const panelPick = dialog.querySelector('[data-slg-panel="pick"]');
  const panel1 = dialog.querySelector('[data-slg-panel="1"]');
  const panel2 = dialog.querySelector('[data-slg-panel="2"]');
  const pickSummary = dialog.querySelector("[data-slg-pick-summary]");
  const root = document.documentElement;
  const drawer = document.getElementById("drawer");
  const idle = dialog.dataset.statusIdle || "";
  const selectedCopy = dialog.dataset.statusSelected || "";
  const detailsCopy = dialog.dataset.statusDetails || "";
  const pendingCopy = dialog.dataset.statusPending || "";
  const sentCopy = dialog.dataset.statusSent || "";
  const giftMail = dialog.dataset.giftMail || "seham@sehamlatino.co";
  const step0Title = dialog.dataset.step0Title || "";
  const step0Desc = dialog.dataset.step0Desc || "";
  const step1Title = dialog.dataset.step1Title || "";
  const step1Desc = dialog.dataset.step1Desc || "";
  const step2Title = dialog.dataset.step2Title || "";
  const step2Desc = dialog.dataset.step2Desc || "";
  const nextLabel = dialog.dataset.nextLabel || "";
  const finishLabel = dialog.dataset.finishLabel || "";
  const backLabel = dialog.dataset.backLabel || "";
  const isEn = (dialog.getAttribute("lang") || "").toLowerCase().startsWith("en");
  if (isEn) {
    const baseGiftCss = document.querySelector('link[href*="gift-experience.css"]');
    if (baseGiftCss && !document.querySelector('link[href*="gift-experience-en.css"]')) {
      const enCss = document.createElement("link");
      enCss.id = "seham-gift-css-en";
      enCss.rel = "stylesheet";
      enCss.href = baseGiftCss.href.replace(/gift-experience\.css/, "gift-experience-en.css");
      document.head.appendChild(enCss);
    }
  }
  const ctaArrowMarkup =
    '<svg class="cta-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><g class="cta-arrow__ltr"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></g><g class="cta-arrow__rtl"><path d="M17 7H7v10"/><path d="m17 17-10-10"/></g></svg>';
  const supportsStableGutter =
    typeof CSS !== "undefined" && CSS.supports && CSS.supports("scrollbar-gutter", "stable");

  let opener = null;
  let lockedByGift = false;
  let lockedScrollY = 0;
  let suppressClose = false;
  let step = "pick";
  let catalogByProgram = null;
  const promoInput = dialog.querySelector("[data-slg-promo-code]");
  const promoApplyBtn = dialog.querySelector("[data-slg-promo-apply]");
  const promoPricing = dialog.querySelector("[data-slg-order-pricing]");
  const promoStatus = dialog.querySelector("[data-slg-promo-status]");
  let appliedGiftPromo = "";

  function resetGiftPromoPricing() {
    appliedGiftPromo = "";
    if (promoPricing) promoPricing.hidden = true;
    if (promoStatus) {
      promoStatus.hidden = true;
      promoStatus.textContent = "";
    }
    const discRow = dialog.querySelector("[data-slg-discount-row]");
    if (discRow) discRow.hidden = true;
  }

  function paintGiftPromoPreview(preview) {
    if (!promoPricing || !preview || !preview.pricingAvailable) {
      resetGiftPromoPricing();
      return;
    }
    promoPricing.hidden = false;
    const subEl = dialog.querySelector("[data-slg-subtotal]");
    const discEl = dialog.querySelector("[data-slg-discount]");
    const totalEl = dialog.querySelector("[data-slg-total]");
    const discRow = dialog.querySelector("[data-slg-discount-row]");
    if (subEl) subEl.textContent = preview.subtotalDisplay || "";
    if (discEl) discEl.textContent = preview.discountDisplay ? "-" + preview.discountDisplay : "";
    if (totalEl) totalEl.textContent = preview.totalDisplay || "";
    if (discRow) discRow.hidden = !(preview.discountMinor > 0);
    appliedGiftPromo = String((promoInput && promoInput.value) || "").trim();
    if (promoStatus) promoStatus.hidden = true;
  }

  function giftPromoErrorMessage(err) {
    const api = window.SehamAcademyApi;
    if (api && typeof api.registrationSubmitErrorMessage === "function") {
      return api.registrationSubmitErrorMessage(err);
    }
    return (err && err.message) || (isEn ? "This promo code is not valid." : "رمز الخصم غير صالح.");
  }

  function applyGiftPromo() {
    const api = window.SehamAcademyApi;
    const code = String((promoInput && promoInput.value) || "").trim();
    if (!code) {
      resetGiftPromoPricing();
      return;
    }
    const chosen = form.querySelector('input[name="giftProgram"]:checked');
    if (!chosen || !catalogByProgram) return;
    const meta = catalogByProgram[chosen.value];
    if (!meta || !meta.slug) return;
    if (!api || typeof api.previewGiftPromo !== "function") return;
    if (promoApplyBtn) promoApplyBtn.disabled = true;
    if (promoStatus) {
      promoStatus.hidden = false;
      promoStatus.textContent = isEn ? "Checking code…" : "جاري التحقق من الرمز…";
    }
    api
      .previewGiftPromo({ giftSlug: meta.slug, currency: "ILS", promoCode: code })
      .then(function (preview) {
        paintGiftPromoPreview(preview);
      })
      .catch(function (err) {
        resetGiftPromoPricing();
        if (promoStatus) {
          promoStatus.hidden = false;
          promoStatus.textContent = giftPromoErrorMessage(err);
        }
      })
      .finally(function () {
        if (promoApplyBtn) promoApplyBtn.disabled = false;
      });
  }

  if (promoApplyBtn) {
    promoApplyBtn.addEventListener("click", function (e) {
      e.preventDefault();
      applyGiftPromo();
    });
  }

  const programLabels = {
    "private-lesson": isEn ? "One private lesson" : "درس برايفت واحد",
    "in-person-course": isEn ? "A complete in-person course" : "كورس حضوري كامل",
    "online-course": isEn ? "A complete online course" : "كورس أونلاين كامل",
  };

  function measureScrollbarWidth() {
    return Math.max(0, window.innerWidth - root.clientWidth);
  }

  function lockScroll() {
    if (root.classList.contains("is-scroll-locked")) return;
    lockedScrollY = window.scrollY || window.pageYOffset || 0;
    const sbw = measureScrollbarWidth();
    root.dataset.scrollY = String(lockedScrollY);
    root.style.setProperty("--scroll-lock-offset", sbw + "px");
    if (sbw > 0 && !supportsStableGutter) root.setAttribute("data-sb-comp", "1");
    else root.removeAttribute("data-sb-comp");
    root.style.scrollBehavior = "auto";
    root.classList.add("is-scroll-locked");
    window.scrollTo(0, lockedScrollY);
    lockedByGift = true;
  }

  function unlockScroll() {
    if (!lockedByGift) return;
    lockedByGift = false;
    if (drawer && drawer.open) return;
    const y = Number(root.dataset.scrollY || lockedScrollY || 0);
    root.classList.remove("is-scroll-locked");
    root.removeAttribute("data-sb-comp");
    root.style.removeProperty("--scroll-lock-offset");
    delete root.dataset.scrollY;
    window.scrollTo(0, y);
    requestAnimationFrame(function () {
      root.style.scrollBehavior = "";
      if (Math.abs((window.scrollY || 0) - y) > 1) window.scrollTo(0, y);
    });
  }

  function setNextLabel(label) {
    if (!next) return;
    next.innerHTML = label + " " + ctaArrowMarkup;
  }

  function chosenProgram() {
    return form.querySelector('input[name="giftProgram"]:checked');
  }

  function paintPickSummary() {
    if (!pickSummary) return;
    const chosen = chosenProgram();
    if (!chosen || step !== 2) {
      pickSummary.hidden = true;
      pickSummary.textContent = "";
      return;
    }
    const meta = catalogByProgram && catalogByProgram[chosen.value];
    const amounts = ((meta && meta.displayPrices) || []).map(function (row) { return row.displayAmount; }).filter(Boolean);
    const price = amounts.length ? amounts.join(" / ") : "";
    const label = programLabel(chosen.value);
    pickSummary.hidden = false;
    pickSummary.textContent = isEn
      ? "Gift: " + label + (price ? " · " + price : "")
      : "الهدية: " + label + (price ? " · " + price : "");
  }

  function syncPick() {
    if (step !== "pick") return;
    const chosen = chosenProgram();
    if (next) next.disabled = !chosen;
    if (status) status.textContent = chosen ? selectedCopy : idle;
  }

  function syncStep1() {
    if (step !== 1) return;
    const senderName = String((form.elements.senderName && form.elements.senderName.value) || "").trim();
    const senderEmail = String((form.elements.senderEmail && form.elements.senderEmail.value) || "").trim();
    const senderOk = Boolean(senderName) && emailLooksValid(senderEmail) && phoneLooksValid("sender");
    if (next) next.disabled = !senderOk;
    if (status) {
      status.textContent = senderOk
        ? isEn
          ? "Tap Continue for recipient details and payment."
          : "اضغطي متابعة لبيانات المستلم والدفع."
        : idle;
    }
  }

  function syncSelection() {
    if (step !== 2) return;
    paintPickSummary();
    syncDetails();
    if (!status) return;
  }

  function phoneField(role) {
    return form.querySelector('[data-phone-role="' + role + '"]');
  }

  function readPhone(role) {
    const field = phoneField(role);
    if (!field || !window.SehamPhoneInput) return { ok: false };
    if (field._phoneApi) return field._phoneApi.read();
    const api = window.SehamPhoneInput.mount(field);
    return api ? api.read() : { ok: false };
  }

  function phoneLooksValid(role) {
    const field = phoneField(role);
    if (!field) return false;
    if (field._phoneApi) return field._phoneApi.isValid();
    if (!window.SehamPhoneInput) return false;
    const api = window.SehamPhoneInput.mount(field);
    return Boolean(api && api.isValid());
  }

  function emailLooksValid(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
  }

  function selectedChannel() {
    return "email";
  }

  function syncChannelFields() {
    const emailBlock = form.querySelector("[data-recipient-email]");
    const phoneBlock = form.querySelector("[data-recipient-phone]");
    const channelChoice = form.querySelector('input[name="deliveryChannel"][value="whatsapp"]');
    if (channelChoice) {
      const row = channelChoice.closest("label") || channelChoice.closest("fieldset");
      if (row && channelChoice.closest("fieldset")) channelChoice.closest("fieldset").hidden = true;
      else if (row) row.hidden = true;
    }
    const emailChoice = form.querySelector('input[name="deliveryChannel"][value="email"]');
    if (emailChoice) emailChoice.checked = true;
    if (emailBlock) emailBlock.hidden = false;
    if (phoneBlock) phoneBlock.hidden = true;
    const email = form.elements.recipientEmail;
    if (email) email.required = true;
  }

  function syncDetails() {
    if (step !== 2) return;
    syncChannelFields();
    const recipientName = String((form.elements.recipientName && form.elements.recipientName.value) || "").trim();
    const message = String((form.elements.giftMessage && form.elements.giftMessage.value) || "");
    const channelOk = emailLooksValid(form.elements.recipientEmail && form.elements.recipientEmail.value);
    if (next) {
      next.disabled = !(recipientName && channelOk && message.length <= 500);
    }
    if (status) status.textContent = detailsCopy;
  }

  function validateGiftPick() {
    syncPick();
    const chosen = chosenProgram();
    if (chosen) return true;
    const focusTarget = form.querySelector('input[name="giftProgram"]');
    if (focusTarget && typeof focusTarget.focus === "function") {
      try {
        focusTarget.focus({ preventScroll: false });
      } catch (err) {
        focusTarget.focus();
      }
    }
    return false;
  }

  function validateGiftStep1() {
    syncStep1();
    const senderName = String((form.elements.senderName && form.elements.senderName.value) || "").trim();
    const senderEmail = String((form.elements.senderEmail && form.elements.senderEmail.value) || "").trim();
    if (!senderName || !emailLooksValid(senderEmail) || !phoneLooksValid("sender")) {
      const focusTarget =
        !senderName
          ? form.elements.senderName
          : !emailLooksValid(senderEmail)
            ? form.elements.senderEmail
            : phoneField("sender") && phoneField("sender").querySelector("input");
      if (focusTarget && typeof focusTarget.focus === "function") {
        try {
          focusTarget.focus({ preventScroll: false });
        } catch (err) {
          focusTarget.focus();
        }
      }
      return false;
    }
    return true;
  }

  function setStep(nextStep) {
    step = nextStep;
    form.dataset.slgStep = String(step);
    if (panelPick) panelPick.hidden = step !== "pick";
    if (panel1) panel1.hidden = step !== 1;
    if (panel2) panel2.hidden = step !== 2;
    if (back) {
      back.hidden = step === "pick";
      back.textContent = backLabel || back.textContent;
    }
    if (title) {
      title.textContent =
        step === "pick" ? step0Title : step === 1 ? step1Title : step2Title;
    }
    if (desc) {
      desc.textContent = step === "pick" ? step0Desc : step === 1 ? step1Desc : step2Desc;
    }
    setNextLabel(step === 2 ? finishLabel : nextLabel);
    if (step === "pick") {
      syncPick();
      const focusTarget = chosenProgram() || form.querySelector('input[name="giftProgram"]');
      if (focusTarget && typeof focusTarget.focus === "function") {
        try {
          focusTarget.focus({ preventScroll: true });
        } catch (err) {
          focusTarget.focus();
        }
      }
    } else if (step === 1) {
      syncStep1();
      const name = form.elements.senderName;
      if (name) {
        try {
          name.focus({ preventScroll: true });
        } catch (err) {
          name.focus();
        }
      }
    } else {
      paintPickSummary();
      syncSelection();
      const focusTarget = form.elements.recipientName;
      if (focusTarget && typeof focusTarget.focus === "function") {
        try {
          focusTarget.focus({ preventScroll: true });
        } catch (err) {
          focusTarget.focus();
        }
      }
    }
  }

  function focusClose() {
    const focusTarget = closeBtn || dialog;
    try {
      focusTarget.focus({ preventScroll: true });
    } catch (err) {
      focusTarget.focus();
    }
  }

  function armGiftArt() {
    const img = dialog.querySelector(".slg-gift-bg img[data-src]");
    if (!img) return;
    const picture = img.closest("picture");
    if (picture) {
      picture.querySelectorAll("source[data-srcset]").forEach(function (source) {
        if (!source.getAttribute("srcset")) source.srcset = source.getAttribute("data-srcset");
      });
    }
    if (!img.getAttribute("src")) img.src = img.getAttribute("data-src");
  }

  function reveal() {
    armGiftArt();
    if (dialog.open && !dialog.matches(":modal")) {
      suppressClose = true;
      dialog.close();
      suppressClose = false;
    }
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    dialog.scrollTop = 0;
    setStep("pick");
    resetGiftPromoPricing();
    if (promoInput) promoInput.value = "";
    focusClose();
  }

  function openFrom(trigger) {
    opener = trigger || null;
    lockScroll();
    window.setTimeout(reveal, 0);
  }

  function programLabel(programId) {
    return programLabels[programId] || programId;
  }

  function openGiftMailto(programId, detail) {
    const label = programLabel(programId);
    const subject = isEn
      ? "Gift request — " + label
      : "طلب إهداء — " + label;
    const lines = isEn
      ? [
          "I would like to gift:",
          label,
          "",
          "Sender: " + detail.senderName,
          "Sender email: " + detail.senderEmail,
          "Sender phone: " + (detail.senderPhoneE164 || (detail.senderWhatsAppCountryCode + " " + detail.senderWhatsAppNationalNumber)),
          "Recipient name: " + detail.recipientName,
          "Delivery: " + detail.deliveryChannel,
          detail.deliveryChannel === "whatsapp"
            ? "Recipient WhatsApp: " +
              (detail.recipientPhoneE164 ||
                detail.recipientWhatsAppCountryCode + " " + detail.recipientWhatsAppNationalNumber)
            : "",
          detail.deliveryChannel === "email" ? "Recipient email: " + detail.recipientEmail : "",
          detail.giftMessage ? "Message: " + detail.giftMessage : "",
        ]
      : [
          "أود إهداء:",
          label,
          "",
          "المُهدي: " + detail.senderName,
          "بريد المُهدي: " + detail.senderEmail,
          "هاتف المُهدي: " + (detail.senderPhoneE164 || (detail.senderWhatsAppCountryCode + " " + detail.senderWhatsAppNationalNumber)),
          "اسم المستلم: " + detail.recipientName,
          "طريقة التسليم: " + detail.deliveryChannel,
          detail.deliveryChannel === "whatsapp"
            ? "واتساب المستلم: " +
              (detail.recipientPhoneE164 ||
                detail.recipientWhatsAppCountryCode + " " + detail.recipientWhatsAppNationalNumber)
            : "",
          detail.deliveryChannel === "email" ? "بريد المستلم: " + detail.recipientEmail : "",
          detail.giftMessage ? "الرسالة: " + detail.giftMessage : "",
        ];
    const body = lines.filter(Boolean).join("\n");
    window.location.href =
      "mailto:" +
      encodeURIComponent(giftMail) +
      "?subject=" +
      encodeURIComponent(subject) +
      "&body=" +
      encodeURIComponent(body);
  }

  document.addEventListener("click", function (event) {
    const trigger = event.target.closest("[data-seham-gift-open]");
    if (!trigger) return;
    event.preventDefault();
    openFrom(trigger);
  });

  if (closeBtn) closeBtn.addEventListener("click", function () { dialog.close(); });
  if (back) {
    back.addEventListener("click", function () {
      if (step === 2) setStep(1);
      else if (step === 1) setStep("pick");
    });
  }

  dialog.addEventListener("click", function (event) {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;
    if (outside) dialog.close();
  });

  dialog.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !dialog.open) return;
    if (dialog.querySelector(".slg-phone.is-open")) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    dialog.close();
  });

  dialog.addEventListener("close", function () {
    if (suppressClose) return;
    unlockScroll();
    setStep("pick");
    if (!opener || typeof opener.focus !== "function") return;
    try {
      opener.focus({ preventScroll: true });
    } catch (err) {
      opener.focus();
    }
  });

  form.addEventListener("focusin", function (e) {
    const target = e.target;
    if (!target || !target.closest || !target.closest(".slg-form")) return;
    if (target.tagName !== "INPUT" && target.tagName !== "SELECT" && target.tagName !== "TEXTAREA") return;
    window.setTimeout(function () {
      try {
        target.scrollIntoView({ block: "center", behavior: "smooth" });
      } catch (_) {
        target.scrollIntoView(true);
      }
    }, 280);
  });

  form.addEventListener("change", function (event) {
    if (event.target && event.target.name === "giftProgram") {
      resetGiftPromoPricing();
      if (promoInput && String(promoInput.value || "").trim() && step === 2) {
        applyGiftPromo();
      } else {
        paintPickSummary();
      }
    }
    syncPick();
    syncStep1();
    syncSelection();
    syncDetails();
  });
  form.addEventListener("input", function () {
    syncPick();
    syncStep1();
    syncDetails();
  });

  let catalogPromise = null;

  function applyCatalogPrices() {
    form.querySelectorAll('input[name="giftProgram"]').forEach(function (input) {
      const meta = catalogByProgram && catalogByProgram[input.value];
      const price = input.closest(".slg-option") && input.closest(".slg-option").querySelector("[data-gift-price]");
      if (!price) return;
      const amounts = ((meta && meta.displayPrices) || []).map(function (row) { return row.displayAmount; }).filter(Boolean);
      price.textContent = amounts.length ? amounts.join(" / ") : (isEn ? "Price unavailable" : "السعر غير متاح");
    });
    document.querySelectorAll("[data-gift-page-price]").forEach(function (node) {
      const meta = catalogByProgram && catalogByProgram[node.getAttribute("data-gift-page-price")];
      const amounts = ((meta && meta.displayPrices) || []).map(function (row) { return row.displayAmount; }).filter(Boolean);
      node.textContent = amounts.length ? amounts.join(" / ") : (isEn ? "Price unavailable" : "السعر غير متاح");
    });
  }

  function loadGiftCatalog() {
    if (catalogByProgram) return Promise.resolve(catalogByProgram);
    if (catalogPromise) return catalogPromise;
    catalogPromise = new Promise(function (resolve) {
      function waitForApi() {
        const api = window.SehamAcademyApi;
        if (!api) {
          window.setTimeout(waitForApi, 200);
          return;
        }
        api
          .getGifts()
          .then(function (data) {
            catalogByProgram = {};
            (data.gifts || []).forEach(function (g) {
              if (g.modalProgramValue) catalogByProgram[g.modalProgramValue] = g;
            });
            applyCatalogPrices();
            resolve(catalogByProgram);
          })
          .catch(function () {
            catalogPromise = null;
            resolve(null);
          });
      }
      waitForApi();
    });
    return catalogPromise;
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();

    if (step === "pick") {
      if (!validateGiftPick()) return;
      setStep(1);
      return;
    }

    if (step === 1) {
      if (!validateGiftStep1()) return;
      setStep(2);
      if (promoInput && String(promoInput.value || "").trim()) applyGiftPromo();
      return;
    }

    const chosen = chosenProgram();
    if (!chosen) {
      setStep("pick");
      return;
    }

    const senderName = String((form.elements.senderName && form.elements.senderName.value) || "").trim();
    const senderEmail = String((form.elements.senderEmail && form.elements.senderEmail.value) || "").trim();
    const senderPhone = readPhone("sender");
    const senderWhatsAppCountryCode = senderPhone.code || "+972";
    const senderWhatsAppNationalNumber = senderPhone.national || "";
    const recipientName = String(form.elements.recipientName.value || "").trim();
    const deliveryChannel = selectedChannel();
    const recipientPhone = deliveryChannel === "whatsapp" ? readPhone("recipient") : { ok: true };
    const recipientWhatsAppCountryCode = recipientPhone.code || "";
    const recipientWhatsAppNationalNumber = recipientPhone.national || "";
    const recipientEmail = String((form.elements.recipientEmail && form.elements.recipientEmail.value) || "").trim();
    const giftMessage = String((form.elements.giftMessage && form.elements.giftMessage.value) || "").trim();
    const promoCode = String((promoInput && promoInput.value) || appliedGiftPromo || "").trim();

    if (
      !senderName ||
      !emailLooksValid(senderEmail) ||
      !senderPhone.ok ||
      !recipientName ||
      giftMessage.length > 500 ||
      (deliveryChannel !== "email" && deliveryChannel !== "whatsapp") ||
      (deliveryChannel === "email" && !emailLooksValid(recipientEmail)) ||
      (deliveryChannel === "whatsapp" && !recipientPhone.ok)
    ) {
      syncDetails();
      return;
    }

    const programId = chosen.value;
    next.disabled = true;
    if (status) status.textContent = pendingCopy;

    Promise.resolve(loadGiftCatalog()).then(function () {
      const meta = catalogByProgram && catalogByProgram[programId];
      const detail = {
        programId: programId,
        giftSlug: meta ? meta.slug : null,
        checkoutAvailable: meta ? meta.checkoutAvailable === true : false,
        deliveryChannel: deliveryChannel,
        senderName: senderName,
        senderEmail: senderEmail,
        senderWhatsAppCountryCode: senderWhatsAppCountryCode || "+972",
        senderWhatsAppNationalNumber: senderWhatsAppNationalNumber,
        senderWhatsAppCountry: senderPhone.country || undefined,
        senderPhoneE164: senderPhone.e164,
        recipientName: recipientName,
        recipientWhatsAppCountryCode:
          deliveryChannel === "whatsapp" ? recipientWhatsAppCountryCode || "+972" : undefined,
        recipientWhatsAppNationalNumber:
          deliveryChannel === "whatsapp" ? recipientWhatsAppNationalNumber : undefined,
        recipientWhatsAppCountry: deliveryChannel === "whatsapp" ? recipientPhone.country : undefined,
        recipientPhoneE164: deliveryChannel === "whatsapp" ? recipientPhone.e164 : undefined,
        recipientEmail: deliveryChannel === "email" ? recipientEmail : undefined,
        giftMessage: giftMessage || undefined,
      };
      const giftEvent = new CustomEvent("seham:gift-selected", {
        bubbles: true,
        cancelable: true,
        detail: detail,
      });

      if (!dialog.dispatchEvent(giftEvent)) {
        next.disabled = false;
        return;
      }

      const api = window.SehamAcademyApi;
      if (api && meta && meta.slug && meta.checkoutAvailable === true) {
        const key =
          "gift-" +
          meta.slug +
          "-" +
          (promoCode ? promoCode.toLowerCase() + "-" : "") +
          Date.now();
        api
          .giftCheckout(
            {
              giftSlug: meta.slug,
              currency: "ILS",
              deliveryChannel: detail.deliveryChannel,
              senderName: detail.senderName,
              senderEmail: detail.senderEmail,
              senderWhatsAppCountryCode: detail.senderWhatsAppCountryCode,
              senderWhatsAppNationalNumber: detail.senderWhatsAppNationalNumber,
              senderWhatsAppCountry: detail.senderWhatsAppCountry,
              recipientName: detail.recipientName,
              recipientWhatsAppCountryCode: detail.recipientWhatsAppCountryCode,
              recipientWhatsAppNationalNumber: detail.recipientWhatsAppNationalNumber,
              recipientWhatsAppCountry: detail.recipientWhatsAppCountry,
              recipientEmail: detail.recipientEmail,
              giftMessage: detail.giftMessage,
              promoCode: promoCode || undefined,
              returnLocale: isEn ? "en" : "ar",
            },
            key,
          )
          .then(function (res) {
            if (res && (res.url || res.checkoutUrl)) {
              if (status) {
                status.textContent = isEn
                  ? "Redirecting to secure payment…"
                  : "جاري التحويل إلى الدفع الآمن…";
              }
              window.location.href = res.url || res.checkoutUrl;
              return;
            }
            if (status) status.textContent = isEn ? "Checkout could not be started." : "تعذّر بدء الدفع.";
            next.disabled = false;
          })
          .catch(function (err) {
            next.disabled = false;
            if (status) {
              const code = err && err.code;
              if (
                code &&
                /^promo_/.test(code) &&
                window.SehamAcademyApi &&
                typeof window.SehamAcademyApi.registrationSubmitErrorMessage === "function"
              ) {
                status.textContent = window.SehamAcademyApi.registrationSubmitErrorMessage(err);
              } else if (code === "hyp_live_terminal_forbidden" || code === "payment_provider_unavailable" || code === "hyp_disabled" || code === "hyp_not_configured") {
                status.textContent = isEn
                  ? "Online payment is not available in this environment yet."
                  : "الدفع الإلكتروني غير متاح في هذه البيئة بعد.";
              } else {
                status.textContent = (err && err.message) || (isEn ? "Checkout could not be started." : "تعذّر بدء الدفع.");
              }
            }
          });
        return;
      }

      next.disabled = false;
      if (status) {
        status.textContent = isEn
          ? "This gift is not available for purchase yet."
          : "هذه الهدية غير متاحة للشراء بعد.";
      }
    });
  });

  if (window.SehamPhoneInput) window.SehamPhoneInput.mountAll(form);
  if (document.querySelector('meta[name="seham-api-base"]')) loadGiftCatalog();
  setStep("pick");
  if (new URLSearchParams(location.search).get("gift") === "open") openFrom(null);
})();
