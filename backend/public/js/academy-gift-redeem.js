(function () {
  "use strict";
  const api = window.SehamAcademyApi;
  const msg = window.SehamAcademyMessages;
  if (!api) return;

  const t = msg.t;
  const isEn = document.documentElement.lang === "en";
  const form = document.querySelector("[data-gift-redeem-form]");
  const status = document.querySelector("[data-gift-redeem-status]");
  if (!form) return;

  const codeInput = form.querySelector('input[name="code"]');
  const summary = document.querySelector("[data-gift-redeem-summary]");
  const titleEl = document.querySelector("[data-gift-redeem-title]");
  const priceEl = document.querySelector("[data-gift-redeem-price]");
  const peopleEl = document.querySelector("[data-gift-redeem-people]");
  const nextEl = document.querySelector("[data-gift-redeem-next]");
  const nextTitleEl = document.querySelector("[data-gift-redeem-next-title]");
  const nextBodyEl = document.querySelector("[data-gift-redeem-next-body]");
  const nextLinkEl = document.querySelector("[data-gift-redeem-next-link]");
  const badgeEl = document.querySelector("[data-gift-redeem-badge]");
  const leadEl = document.querySelector("[data-gift-redeem-lead]");
  const submitBtn = form.querySelector('button[type="submit"]');
  const INTENT_KEY = "seham.purchase.intent";
  /** True when the landing page bound a gift to this browser (HttpOnly cookie, code stays server-side). */
  let hasGiftSession = false;
  let sessionMode = "";

  function setStatus(text, err) {
    if (!status) return;
    status.hidden = !text;
    status.textContent = text || "";
    status.classList.toggle("is-error", Boolean(err));
  }

  function redeemPath() {
    return isEn ? "/en/redeem-gift.html" : "/redeem-gift.html";
  }

  function accountPath() {
    return isEn ? "/en/account.html" : "/account.html";
  }

  function rememberReturn() {
    const path = redeemPath();
    if (window.SehamAcademyIntegration && typeof window.SehamAcademyIntegration.openAuthGate === "function") {
      window.SehamAcademyIntegration.openAuthGate({ nextPath: path });
      return;
    }
    try {
      sessionStorage.setItem(
        INTENT_KEY,
        JSON.stringify({
          next: path,
          courseSlug: "",
          locale: isEn ? "en" : "ar",
          at: Date.now(),
        }),
      );
    } catch {
      /* private mode: ?next= is the fallback */
    }
    window.location.assign(accountPath() + "?next=" + encodeURIComponent(path));
  }

  function formatPrice(gift) {
    if (!gift) return "—";
    if (gift.displayPrice) return gift.displayPrice;
    if (typeof gift.amountMinor === "number" && gift.currency === "ILS") {
      const major = gift.amountMinor / 100;
      return "₪" + (Number.isInteger(major) ? major : major.toFixed(2));
    }
    if (typeof gift.amountMinor === "number") {
      return (gift.amountMinor / 100).toFixed(2) + " " + (gift.currency || "");
    }
    return "—";
  }

  function peopleLine(gift) {
    if (!gift) return "";
    const to = gift.recipientName ? (isEn ? "For " : "إلى ") + gift.recipientName : "";
    const from = gift.senderName ? (isEn ? "From " : "من ") + gift.senderName : "";
    return [to, from].filter(Boolean).join(isEn ? " · " : " · ");
  }

  function isManual(mode) {
    return mode === "manual_private" || mode === "manual_studio";
  }

  function confirmCopy(mode) {
    if (mode === "manual_private") {
      return isEn
        ? "Confirm to receive the private lesson. Seham will coordinate the appointment with you."
        : "بعد التأكيد يُستلم الدرس الخاص، ثم يتم تنسيق الموعد.";
    }
    if (mode === "manual_studio") {
      return isEn
        ? "Confirm to receive the in-person course. Seham will coordinate the appointment with you."
        : "بعد التأكيد يُستلم الكورس الحضوري، ثم يتم تنسيق الموعد.";
    }
    return isEn
      ? "Your gift is ready. Confirm to add the course to your library at ₪0."
      : "الهدية جاهزة. التأكيد يضيف الكورس إلى المكتبة بمبلغ 0 ₪.";
  }

  function nextStepCopy(mode) {
    if (mode === "manual_private") {
      return {
        title: isEn ? "Next step" : "الخطوة التالية",
        body: isEn
          ? "Your private lesson is reserved. Seham will contact you to set the appointment. Keep this page — no further payment is due."
          : "الدرس الخاص محجوز. ستتواصل سهام لتنسيق الموعد. لا يوجد أي مبلغ متبقٍ.",
      };
    }
    if (mode === "manual_studio") {
      return {
        title: isEn ? "Next step" : "الخطوة التالية",
        body: isEn
          ? "Your in-person course is reserved. Seham will contact you to set the appointment. Keep this page — no further payment is due."
          : "الكورس الحضوري محجوز. ستتواصل سهام لتنسيق الموعد. لا يوجد أي مبلغ متبقٍ.",
      };
    }
    return null;
  }

  function showNextStep(mode) {
    const copy = nextStepCopy(mode);
    if (!copy || !nextEl) return;
    if (nextTitleEl) nextTitleEl.textContent = copy.title;
    if (nextBodyEl) nextBodyEl.textContent = copy.body;
    if (nextLinkEl) {
      nextLinkEl.hidden = false;
      nextLinkEl.href = mode === "manual_studio"
        ? (isEn ? "classes.html#beginners" : "classes.html#beginners")
        : (isEn ? "classes.html#lady-private" : "classes.html#lady-private");
      nextLinkEl.textContent = isEn ? "Continue scheduling" : "متابعة تنسيق الموعد";
    }
    nextEl.hidden = false;
  }

  function showCourseStep(href) {
    if (!nextEl || !href) return;
    if (nextTitleEl) nextTitleEl.textContent = isEn ? "Your gift is active" : "تم تفعيل هديتك";
    if (nextBodyEl) nextBodyEl.textContent = isEn
      ? "The course is unlocked in your library. You can open it now or return to it later."
      : "أصبحت الدورة متاحة في مكتبتك. يمكنك فتحها الآن أو العودة إليها لاحقًا.";
    if (nextLinkEl) {
      nextLinkEl.hidden = false;
      nextLinkEl.href = href;
      nextLinkEl.textContent = isEn ? "Open the course" : "افتحي الدورة";
    }
    nextEl.hidden = false;
  }

  function destinationFor(redemption) {
    const mode = redemption && redemption.fulfillmentMode;
    if (mode === "digital_course") {
      const slug = redemption.courseSlug;
      if (slug) return "lesson.html?course=" + encodeURIComponent(slug);
      return "library.html";
    }
    if (isManual(mode)) return null;
    return "library.html";
  }

  function enableSessionMode(gift) {
    hasGiftSession = true;
    sessionMode = (gift && gift.fulfillmentMode) || "";
    if (codeInput) {
      codeInput.required = false;
      codeInput.value = "";
      const label = codeInput.closest("label");
      if (label) label.hidden = true;
    }
    if (summary) summary.hidden = false;
    if (titleEl) titleEl.textContent = (gift && gift.title) || (isEn ? "Your gift" : "هديتك");
    if (priceEl) priceEl.textContent = formatPrice(gift);
    if (peopleEl) {
      const line = peopleLine(gift);
      peopleEl.hidden = !line;
      peopleEl.textContent = line;
    }
    if (badgeEl) {
      badgeEl.textContent = isEn ? "Your gift is ready to confirm" : "الهدية جاهزة للتأكيد";
    }
    if (leadEl) {
      leadEl.textContent = isManual(sessionMode)
        ? isEn
          ? "Confirm to receive this gift. Scheduling is arranged after confirmation — no appointment is created automatically."
          : "أكّد الاستلام. تنسيق الموعد يتم بعد التأكيد، ولا يُنشأ موعد تلقائياً."
        : isEn
          ? "Confirm to add the online course to your library. The code is not used until you confirm."
          : "أكّد لإضافة الكورس الأونلاين إلى مكتبتك. لا يُستهلك الرمز قبل التأكيد.";
    }
    setStatus(confirmCopy(sessionMode), false);
  }

  api
    .getGiftRedeemSession()
    .then(async function (data) {
      if (!(data && data.session)) return;
      enableSessionMode(data.gift);
      try {
        await api.getMe();
      } catch {
        rememberReturn();
      }
    })
    .catch(function () {
      /* manual code entry remains available for older gifts */
    });

  const errorMap = {
    invalid_code: isEn ? "Invalid gift code." : "رمز غير صالح.",
    expired: isEn ? "This gift has expired." : "انتهت صلاحية الهدية.",
    already_redeemed: isEn ? "Already redeemed." : "تم استخدام الهدية مسبقاً.",
    already_enrolled: isEn ? "You already own this course." : "الوصول إلى الدورة موجود مسبقاً.",
    redeem_session_invalid: isEn
      ? "This gift link is no longer valid. Enter your gift code instead."
      : "رابط الهدية لم يعد صالحاً. يمكن إدخال رمز الهدية يدوياً.",
    revoked: isEn ? "This gift is no longer available." : "هذه الهدية لم تعد متاحة.",
  };

  form.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const code = new FormData(form).get("code");
    if (!hasGiftSession && !code) return;
    setStatus(t("libraryLoading") || "…", false);
    try {
      await api.getMe();
    } catch {
      setStatus(t("librarySignIn"), true);
      if (window.SehamAcademyIntegration && typeof window.SehamAcademyIntegration.openAuthGate === "function") {
        window.SehamAcademyIntegration.openAuthGate({ nextPath: redeemPath() });
      } else {
        rememberReturn();
      }
      return;
    }
    try {
      const data = hasGiftSession
        ? await api.redeemGiftSession()
        : await api.redeemGift(String(code).trim());
      const redemption = data.redemption || {};
      const mode = redemption.fulfillmentMode || sessionMode;
      const successCopy = isManual(mode)
        ? isEn
          ? "Gift received. Scheduling is arranged next — no appointment is created automatically."
          : "تم استلام الهدية. تنسيق الموعد يتم بعد ذلك، ولا يُنشأ موعد تلقائياً."
        : isEn
          ? "The course was added to your library."
          : "تمت إضافة الكورس إلى مكتبتك.";
      setStatus(successCopy, false);
      if (badgeEl) {
        badgeEl.textContent = isEn ? "Your gift was applied successfully" : "تم تطبيق هديتك بنجاح";
      }
      if (hasGiftSession) {
        hasGiftSession = false;
        if (codeInput) {
          codeInput.required = false;
          const label = codeInput.closest("label");
          if (label) label.hidden = true;
        }
      }
      if (isManual(mode)) {
        if (submitBtn) submitBtn.hidden = true;
        showNextStep(mode);
        return;
      }
      const href = destinationFor(redemption);
      if (submitBtn) submitBtn.hidden = true;
      showCourseStep(href);
    } catch (err) {
      if (hasGiftSession && (err.code === "redeem_session_invalid" || err.code === "already_redeemed")) {
        hasGiftSession = false;
        if (codeInput) {
          codeInput.required = true;
          const label = codeInput.closest("label");
          if (label) label.hidden = false;
        }
      }
      setStatus(errorMap[err.code] || t("network"), true);
    }
  });
})();
