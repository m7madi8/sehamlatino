/* Gift experience modal — two steps: choose program, then recipient details.
   If gift checkout is available, step 2 posts to the API.
   Otherwise it opens a mailto to arrange the gift (current studio path).
   Listen on the dialog for `seham:gift-selected`:
     detail.programId = "private-lesson" | "in-person-course" | "online-course"
   preventDefault() on that event to replace the default completion path. */
(function () {
  const dialog = document.getElementById("seham-gift-modal");
  if (!dialog || dialog.dataset.bound === "1") return;
  dialog.dataset.bound = "1";

  const form = dialog.querySelector("form");
  const next = dialog.querySelector(".slg-next");
  const back = dialog.querySelector(".slg-back");
  const status = dialog.querySelector(".slg-status");
  const title = dialog.querySelector("#seham-gift-title");
  const desc = dialog.querySelector("#seham-gift-desc");
  const closeBtn = dialog.querySelector("[data-seham-gift-close]");
  const panel1 = dialog.querySelector('[data-slg-panel="1"]');
  const panel2 = dialog.querySelector('[data-slg-panel="2"]');
  const root = document.documentElement;
  const drawer = document.getElementById("drawer");
  const idle = dialog.dataset.statusIdle || "";
  const selectedCopy = dialog.dataset.statusSelected || "";
  const detailsCopy = dialog.dataset.statusDetails || "";
  const pendingCopy = dialog.dataset.statusPending || "";
  const sentCopy = dialog.dataset.statusSent || "";
  const authCopy = dialog.dataset.statusAuth || "";
  const giftMail = dialog.dataset.giftMail || "seham@sehamlatino.co";
  const step1Title = dialog.dataset.step1Title || "";
  const step1Desc = dialog.dataset.step1Desc || "";
  const step2Title = dialog.dataset.step2Title || "";
  const step2Desc = dialog.dataset.step2Desc || "";
  const nextLabel = dialog.dataset.nextLabel || "";
  const finishLabel = dialog.dataset.finishLabel || "";
  const backLabel = dialog.dataset.backLabel || "";
  const isEn = (dialog.getAttribute("lang") || "").toLowerCase().startsWith("en");
  const arrow = isEn ? "↗" : "↖";
  const supportsStableGutter =
    typeof CSS !== "undefined" && CSS.supports && CSS.supports("scrollbar-gutter", "stable");

  let opener = null;
  let lockedByGift = false;
  let lockedScrollY = 0;
  let suppressClose = false;
  let step = 1;
  let catalogByProgram = null;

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
    next.innerHTML = label + ' <span aria-hidden="true">' + arrow + "</span>";
  }

  function syncSelection() {
    if (step !== 1) return;
    const chosen = form.querySelector('input[name="giftProgram"]:checked');
    next.disabled = !chosen;
    if (!status) return;
    status.textContent = chosen ? selectedCopy : idle;
  }

  function phoneLooksValid(national) {
    return /^\d{6,14}$/.test(String(national || "").replace(/[\s\-()]/g, ""));
  }

  function syncDetails() {
    if (step !== 2) return;
    const name = form.elements.recipientName;
    const phone = form.elements.recipientWhatsAppNationalNumber;
    const email = form.elements.recipientEmail;
    const nameOk = name && String(name.value || "").trim();
    const phoneOk = phone && phoneLooksValid(phone.value);
    const emailOk = !email || !String(email.value || "").trim() || email.checkValidity();
    next.disabled = !(nameOk && phoneOk && emailOk);
    if (status) status.textContent = detailsCopy;
  }

  function setStep(nextStep) {
    step = nextStep;
    form.dataset.slgStep = String(step);
    if (panel1) panel1.hidden = step !== 1;
    if (panel2) panel2.hidden = step !== 2;
    if (back) {
      back.hidden = step !== 2;
      back.textContent = backLabel || back.textContent;
    }
    if (title) title.textContent = step === 1 ? step1Title : step2Title;
    if (desc) desc.textContent = step === 1 ? step1Desc : step2Desc;
    setNextLabel(step === 1 ? nextLabel : finishLabel);
    if (step === 1) syncSelection();
    else {
      syncDetails();
      const name = form.elements.recipientName;
      if (name) {
        try {
          name.focus({ preventScroll: true });
        } catch (err) {
          name.focus();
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
    setStep(1);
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
          detail.senderName ? "Sender: " + detail.senderName : "",
          "Recipient name: " + detail.recipientName,
          "Recipient WhatsApp: " +
            detail.recipientWhatsAppCountryCode +
            " " +
            detail.recipientWhatsAppNationalNumber,
          detail.recipientEmail ? "Recipient email: " + detail.recipientEmail : "",
          detail.giftMessage ? "Message: " + detail.giftMessage : "",
        ]
      : [
          "أود إهداء:",
          label,
          "",
          detail.senderName ? "المُهدي: " + detail.senderName : "",
          "اسم المستفيدة: " + detail.recipientName,
          "واتساب المستفيدة: " +
            detail.recipientWhatsAppCountryCode +
            " " +
            detail.recipientWhatsAppNationalNumber,
          detail.recipientEmail ? "بريد المستفيدة: " + detail.recipientEmail : "",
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

  function openAuthForGift() {
    if (status) status.textContent = authCopy || detailsCopy;
    if (window.SehamAcademyIntegration && typeof window.SehamAcademyIntegration.openAuthGate === "function") {
      window.SehamAcademyIntegration.openAuthGate({
        nextPath: (isEn ? "/en/index.html" : "/index.html") + "#gift",
      });
      return;
    }
    window.location.href = isEn ? "account.html" : "account.html";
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
      setStep(1);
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
    event.preventDefault();
    dialog.close();
  });

  dialog.addEventListener("close", function () {
    if (suppressClose) return;
    unlockScroll();
    setStep(1);
    if (!opener || typeof opener.focus !== "function") return;
    try {
      opener.focus({ preventScroll: true });
    } catch (err) {
      opener.focus();
    }
  });

  form.addEventListener("change", syncSelection);
  form.addEventListener("input", syncDetails);

  function loadGiftCatalog() {
    const api = window.SehamAcademyApi;
    if (!api || catalogByProgram) return;
    api
      .getGifts()
      .then(function (data) {
        catalogByProgram = {};
        (data.gifts || []).forEach(function (g) {
          if (g.modalProgramValue) catalogByProgram[g.modalProgramValue] = g;
        });
      })
      .catch(function () {
        /* static modal remains authoritative */
      });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    const chosen = form.querySelector('input[name="giftProgram"]:checked');
    if (!chosen) {
      setStep(1);
      return;
    }

    if (step === 1) {
      setStep(2);
      return;
    }

    const senderName = String((form.elements.senderName && form.elements.senderName.value) || "").trim();
    const recipientName = String(form.elements.recipientName.value || "").trim();
    const recipientWhatsAppCountryCode = String(
      (form.elements.recipientWhatsAppCountryCode && form.elements.recipientWhatsAppCountryCode.value) || "",
    ).trim();
    const recipientWhatsAppNationalNumber = String(
      (form.elements.recipientWhatsAppNationalNumber &&
        form.elements.recipientWhatsAppNationalNumber.value) ||
        "",
    )
      .trim()
      .replace(/[\s\-()]/g, "");
    const recipientEmail = String((form.elements.recipientEmail && form.elements.recipientEmail.value) || "").trim();
    const giftMessage = String((form.elements.giftMessage && form.elements.giftMessage.value) || "").trim();

    if (!recipientName || !phoneLooksValid(recipientWhatsAppNationalNumber)) {
      syncDetails();
      if (form.elements.recipientWhatsAppNationalNumber) {
        form.elements.recipientWhatsAppNationalNumber.reportValidity();
      }
      return;
    }
    if (recipientEmail && form.elements.recipientEmail && !form.elements.recipientEmail.checkValidity()) {
      form.elements.recipientEmail.reportValidity();
      return;
    }

    const programId = chosen.value;
    const meta = catalogByProgram && catalogByProgram[programId];
    const detail = {
      programId: programId,
      giftSlug: meta ? meta.slug : null,
      checkoutAvailable: meta ? meta.checkoutAvailable === true : false,
      senderName: senderName || undefined,
      recipientName: recipientName,
      recipientWhatsAppCountryCode: recipientWhatsAppCountryCode || "+972",
      recipientWhatsAppNationalNumber: recipientWhatsAppNationalNumber,
      recipientEmail: recipientEmail || undefined,
      giftMessage: giftMessage || undefined,
    };
    const giftEvent = new CustomEvent("seham:gift-selected", {
      bubbles: true,
      cancelable: true,
      detail: detail,
    });

    if (!dialog.dispatchEvent(giftEvent)) return;
    if (status) status.textContent = pendingCopy;

    const api = window.SehamAcademyApi;
    if (api && meta && meta.slug && meta.checkoutAvailable === true) {
      const key = "gift-" + meta.slug + "-" + Date.now();
      next.disabled = true;
      api
        .getMe()
        .then(function () {
          return api.giftCheckout(
            {
              giftSlug: meta.slug,
              currency: "ILS",
              senderName: detail.senderName,
              recipientName: detail.recipientName,
              recipientWhatsAppCountryCode: detail.recipientWhatsAppCountryCode,
              recipientWhatsAppNationalNumber: detail.recipientWhatsAppNationalNumber,
              recipientEmail: detail.recipientEmail,
              giftMessage: detail.giftMessage,
              returnLocale: isEn ? "en" : "ar",
            },
            key,
          );
        })
        .then(function (res) {
          if (res && (res.url || res.checkoutUrl)) {
            window.location.href = res.url || res.checkoutUrl;
            return;
          }
          openGiftMailto(programId, detail);
          if (status) status.textContent = sentCopy;
          next.disabled = false;
        })
        .catch(function (err) {
          next.disabled = false;
          if (err && (err.status === 401 || err.code === "unauthorized" || err.code === "unauthenticated")) {
            openAuthForGift();
            return;
          }
          if (err && err.code === "gift_checkout_disabled") {
            openGiftMailto(programId, detail);
            if (status) status.textContent = sentCopy;
            return;
          }
          openGiftMailto(programId, detail);
          if (status) status.textContent = sentCopy;
        });
      return;
    }

    openGiftMailto(programId, detail);
    if (status) status.textContent = sentCopy;
  });

  if (document.querySelector('meta[name="seham-api-base"]')) loadGiftCatalog();
  setStep(1);
})();
