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
  /** True when the landing page bound a gift to this browser (HttpOnly cookie, code stays server-side). */
  let hasGiftSession = false;

  function setStatus(text, err) {
    if (!status) return;
    status.hidden = !text;
    status.textContent = text || "";
    status.classList.toggle("is-error", Boolean(err));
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

  function enableSessionMode(gift) {
    hasGiftSession = true;
    if (codeInput) {
      codeInput.required = false;
      codeInput.value = "";
      const label = codeInput.closest("label");
      if (label) label.hidden = true;
    }
    if (summary) summary.hidden = false;
    if (titleEl) titleEl.textContent = (gift && gift.title) || (isEn ? "Your gift" : "هديتك");
    if (priceEl) priceEl.textContent = formatPrice(gift);
    setStatus(
      isEn
        ? "Your gift discount is ready. Confirm to add it to your library at ₪0."
        : "خصم هديتك جاهز. أكّدي الإضافة إلى مكتبتك بمبلغ 0 ₪.",
      false,
    );
  }

  api
    .getGiftRedeemSession()
    .then(function (data) {
      if (data && data.session) enableSessionMode(data.gift);
    })
    .catch(function () {
      /* manual code entry remains available */
    });

  const errorMap = {
    invalid_code: isEn ? "Invalid gift code." : "رمز غير صالح.",
    expired: isEn ? "This gift has expired." : "انتهت صلاحية الهدية.",
    already_redeemed: isEn ? "Already redeemed." : "تم استخدام الهدية مسبقاً.",
    already_enrolled: isEn ? "You already own this course." : "لديكِ وصول للدورة.",
    redeem_session_invalid: isEn
      ? "This gift link is no longer valid. Enter your gift code instead."
      : "رابط الهدية لم يعد صالحاً. أدخلي رمز الهدية يدوياً.",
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
      const next = encodeURIComponent(
        window.location.pathname + window.location.search,
      );
      if (window.SehamAcademyIntegration && typeof window.SehamAcademyIntegration.openAuthGate === "function") {
        window.SehamAcademyIntegration.openAuthGate({ nextPath: window.location.pathname });
      } else {
        window.location.href = (isEn ? "account.html" : "account.html") + "?next=" + next;
      }
      return;
    }
    try {
      const data = hasGiftSession
        ? await api.redeemGiftSession()
        : await api.redeemGift(String(code).trim());
      setStatus((data.redemption && data.redemption.message) || "OK", false);
      if (hasGiftSession) {
        hasGiftSession = false;
        if (codeInput) {
          codeInput.required = true;
          const label = codeInput.closest("label");
          if (label) label.hidden = false;
        }
      }
      window.setTimeout(function () {
        window.location.href = isEn ? "library.html" : "library.html";
      }, 900);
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
