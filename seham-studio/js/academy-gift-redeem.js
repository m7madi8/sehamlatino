(function () {
  "use strict";
  const api = window.SehamAcademyApi;
  const msg = window.SehamAcademyMessages;
  if (!api) return;

  const t = msg.t;
  const form = document.querySelector("[data-gift-redeem-form]");
  const status = document.querySelector("[data-gift-redeem-status]");
  if (!form) return;

  function setStatus(text, err) {
    if (!status) return;
    status.hidden = !text;
    status.textContent = text || "";
    status.classList.toggle("is-error", Boolean(err));
  }

  form.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    const code = new FormData(form).get("code");
    if (!code) return;
    setStatus(t("libraryLoading") || "…", false);
    try {
      await api.getMe();
    } catch {
      setStatus(t("librarySignIn"), true);
      return;
    }
    try {
      const data = await api.redeemGift(String(code).trim());
      setStatus(data.redemption?.message || "OK", false);
    } catch (err) {
      const map = {
        invalid_code: document.documentElement.lang === "en" ? "Invalid gift code." : "رمز غير صالح.",
        expired: document.documentElement.lang === "en" ? "This gift has expired." : "انتهت صلاحية الهدية.",
        already_redeemed:
          document.documentElement.lang === "en" ? "Already redeemed." : "تم استخدام الهدية مسبقاً.",
        already_enrolled:
          document.documentElement.lang === "en" ? "You already own this course." : "لديكِ وصول للدورة.",
      };
      setStatus(map[err.code] || t("network"), true);
    }
  });
})();