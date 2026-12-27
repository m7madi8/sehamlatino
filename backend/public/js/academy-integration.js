/**
 * Seham Academy OS — page-specific wiring (Phase 08A).
 * Requires academy-api.js + academy-messages.js; uses HttpOnly cookies only.
 */
(function () {
  "use strict";

  const api = window.SehamAcademyApi;
  const msg = window.SehamAcademyMessages;
  const hypCheckout = window.SehamHypCheckout;
  if (!api || !msg) return;

  const t = msg.t;

  let navStudent = null;
  let activeSubmit = false;
  let activeLessonPlayer = null;
  let courseProgressMap = new Map();
  function courseSlug() {
    return document.body.dataset.sehamCourseSlug || "bachata-lady-style";
  }

  function setStatus(el, text, isError) {
    if (!el) return;
    if (!text) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.hidden = false;
    el.textContent = text;
    el.classList.toggle("is-error", Boolean(isError));
    el.setAttribute("role", isError ? "alert" : "status");
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function mapPromoError(err) {
    if (!err || !err.code) return null;
    if (err.code === "promo_invalid") return t("promoInvalid");
    if (err.code === "promo_disabled") return t("promoDisabled");
    if (err.code === "promo_unsupported") return t("promoUnsupported");
    if (err.code === "promo_course_mismatch") return t("promoCourseMismatch");
    if (err.code === "promo_already_used") return t("promoAlreadyUsed");
    if (err.code === "promo_exhausted") return t("promoExhausted");
    if (err.code === "promo_settle_failed") return t("promoSettleFailed");
    return null;
  }

  function mapAuthError(err) {
    if (!err || !err.isSehamApi) return t("network");
    const promo = mapPromoError(err);
    if (promo) return promo;
    if (err.status === 429) return t("rateLimited");
    if (err.code === "account_suspended" || err.code === "suspended") return t("suspended");
    if (err.code === "oauth_link_required") return t("googleLinkRequired");
    if (err.code === "oauth_link_denied") return t("googleLinkDenied");
    if (err.status === 409) return t("duplicateEmail");
    if (err.code === "weak_password") return t("weakPassword");
    if (err.status === 401) return t("authFailed");
    if (err.status === 400) return t("validation");
    return err.message || t("network");
  }

  function mapLogoutError(err) {
    if (!err || !err.isSehamApi) return t("signOutFailed");
    if (err.code === "session_still_active") return t("signOutVerifyFailed");
    if (err.code === "cors_forbidden" || err.status === 403) return t("signOutForbidden");
    return t("signOutFailed");
  }

  async function verifySessionSignedOut() {
    try {
      await api.getMe();
      const still = new Error("session_still_active");
      still.code = "session_still_active";
      still.isSehamApi = true;
      throw still;
    } catch (err) {
      if (err && err.isSehamApi && err.status === 401) return;
      throw err;
    }
  }

  async function runStudentLogout(opts) {
    const options = opts || {};
    const buttons = options.buttons ? [].concat(options.buttons) : [];
    const onError = typeof options.onError === "function" ? options.onError : function () {};
    const previous = buttons.map(function (btn) {
      return { text: btn.textContent, disabled: btn.disabled };
    });
    buttons.forEach(function (btn) {
      btn.disabled = true;
      btn.classList.add("is-loading");
      btn.textContent = t("signingOut");
    });
    try {
      await api.logout();
      await verifySessionSignedOut();
      applySessionStudent(null);
      window.location.assign(options.redirect || "index.html");
    } catch (err) {
      buttons.forEach(function (btn, index) {
        btn.disabled = previous[index].disabled;
        btn.classList.remove("is-loading");
        btn.textContent = previous[index].text;
      });
      onError(mapLogoutError(err), err);
    }
  }

  function mapAuthErrorCode(code) {
    if (code === "oauth_link_required") return t("googleLinkRequired");
    if (code === "oauth_link_denied") return t("googleLinkDenied");
    if (code === "account_suspended") return t("suspended");
    if (code === "oauth_unavailable" || code === "google_unavailable") return t("googleUnavailable");
    if (code === "oauth_canceled") return t("authCanceled");
    if (code === "oauth_state_invalid") return t("oauthStateInvalid");
    if (code === "oauth_failed") return t("oauthFailed");
    if (code === "rate_limited") return t("rateLimited");
    return t("network");
  }

  function isTrustedHypCheckoutUrl(url) {
    if (hypCheckout && typeof hypCheckout.isTrustedHypCheckoutUrl === "function") {
      return hypCheckout.isTrustedHypCheckoutUrl(url);
    }
    try {
      const u = new URL(String(url || ""));
      const path = u.pathname.replace(/\/+$/, "") || "/";
      return u.protocol === "https:" && u.hostname.toLowerCase() === "pay.hyp.co.il" && path === "/p";
    } catch {
      return false;
    }
  }

  function consumePaymentReturnParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const payment = params.get("payment");
      const order = params.get("order");
      if (!payment && !order) return null;
      params.delete("payment");
      params.delete("order");
      const next =
        window.location.pathname +
        (params.toString() ? `?${params}` : "") +
        window.location.hash;
      window.history.replaceState({}, "", next);
      return { payment: payment || "", order: order || "" };
    } catch {
      return null;
    }
  }

  function mapOrderPaymentReturnMessage(order, urlHint) {
    if (order.orderStatus === "cancelled" && !order.paymentSettled) {
      return { text: t("paymentReturnCancelled"), isError: true, state: "cancelled" };
    }
    if (order.orderExpired && !order.paymentSettled) {
      return { text: t("paymentReturnExpired"), isError: true, state: "expired" };
    }
    if (order.paymentSettled && order.fulfillmentStatus === "fulfilled") {
      return { text: t("paymentReturnConfirmed"), isError: false, state: "success" };
    }
    if (order.paymentSettled) {
      return { text: t("paymentReturnPending"), isError: false, state: "processing" };
    }
    if (
      !order.paymentSettled &&
      (urlHint === "invalid" || urlHint === "pending") &&
      order.paymentVerificationStatus === "failed"
    ) {
      return { text: t("paymentReturnPending"), isError: false, state: "processing" };
    }
    if (order.paymentStatus === "failed" || urlHint === "failed") {
      return { text: t("paymentReturnFailed"), isError: true, state: "declined" };
    }
    if (urlHint === "invalid") {
      if (!order.paymentSettled && order.paymentStatus === "processing") {
        return { text: t("paymentReturnPending"), isError: false, state: "processing" };
      }
      return { text: t("paymentReturnInvalid"), isError: true, state: "error" };
    }
    if (urlHint === "success" && !order.paymentSettled) {
      return { text: t("paymentReturnPending"), isError: false, state: "processing" };
    }
    if (urlHint === "pending" || order.paymentStatus === "processing") {
      return { text: t("paymentReturnPending"), isError: false, state: "processing" };
    }
    return { text: t("paymentReturnUnknown"), isError: true, state: "error" };
  }

  function setPaymentExperience(stateKey, options) {
    const banner = document.querySelector("[data-academy-payment-banner]");
    const bannerText = document.querySelector("[data-academy-payment-banner-text]");
    const libraryLink = document.querySelector("[data-academy-payment-library-link]");
    const retryBtn = document.querySelector("[data-academy-payment-retry]");
    const submitBtn = document.querySelector("[data-academy-checkout-submit]");
    const checkoutStatus = document.querySelector("[data-academy-checkout-status]");
    const state = stateKey || "idle";

    const text =
      options && Object.prototype.hasOwnProperty.call(options, "text")
        ? options.text
        : {
            preparing: t("checkoutCreating"),
            loading: t("paymentRedirecting"),
            processing: t("paymentPendingNoDoublePay"),
            success: t("paymentReturnConfirmed"),
            declined: t("paymentReturnFailed"),
            cancelled: t("paymentReturnCancelled"),
            expired: t("paymentReturnExpired"),
            error: t("paymentConnectionError"),
          }[state] || "";

    const showRetry = ["declined", "cancelled", "expired", "error"].includes(state);
    const showBanner = ["success", "declined", "cancelled", "expired", "error"].includes(state);
    if (banner && bannerText) {
      banner.hidden = !showBanner;
      if (showBanner) {
        bannerText.textContent = text;
        banner.classList.toggle("is-success", state === "success");
        banner.classList.toggle("is-error", state !== "success");
      } else {
        banner.classList.remove("is-success", "is-error");
      }
    }

    if (retryBtn) {
      retryBtn.hidden = !showRetry;
    }
    if (libraryLink) {
      libraryLink.hidden = state !== "success";
      if (state === "success") libraryLink.href = courseLessonHref(courseSlug());
    }
    if (submitBtn) {
      const blockPay = showRetry || state === "processing";
      submitBtn.hidden = showRetry;
      submitBtn.disabled = blockPay;
      if (blockPay) {
        submitBtn.setAttribute("aria-disabled", "true");
      } else {
        submitBtn.removeAttribute("aria-disabled");
      }
    }
    if (showRetry && text) {
      if (checkoutStatus) {
        setStatus(checkoutStatus, text, true);
      }
    }

    if (document.body.classList.contains("page-checkout")) {
      document.body.classList.toggle(
        "checkout-window-paying",
        ["preparing", "loading", "processing"].includes(state),
      );
    }
  }

  function paintCheckoutCustomer(student) {
    const block = document.querySelector("[data-academy-checkout-customer]");
    const nameEl = document.querySelector("[data-academy-checkout-customer-name]");
    const emailEl = document.querySelector("[data-academy-checkout-customer-email]");
    if (!block) return;
    if (!student) {
      block.hidden = true;
      return;
    }
    const name = [student.firstName, student.lastName].filter(Boolean).join(" ");
    if (nameEl) {
      nameEl.textContent = name || (isEnLocale() ? "Signed in" : "مسجّلة الدخول");
    }
    if (emailEl) emailEl.textContent = student.email || "";
    block.hidden = !name && !student.email;
  }

  var checkoutCatalogCourse = null;

  function paintCheckoutCatalogPricing(course, currency) {
    const subRow = document.querySelector("[data-academy-order-subtotal-row]");
    const discRow = document.querySelector("[data-academy-order-discount-row]");
    const subEl = document.querySelector("#order-subtotal");
    const discEl = document.querySelector("#order-discount");
    const priceEl = document.querySelector("#order-price");
    const cur = currency || "ILS";
    const row = course && (course.displayPrices || []).find((p) => p.currency === cur);
    if (subRow && subEl) {
      if (row && row.displayAmount) {
        subRow.hidden = false;
        subEl.textContent = row.displayAmount;
      } else {
        subRow.hidden = true;
        subEl.textContent = "";
      }
    }
    if (discRow) {
      discRow.hidden = true;
    }
    if (discEl) discEl.textContent = "";
    if (priceEl && row && row.displayAmount) {
      priceEl.textContent = row.displayAmount;
    }
  }

  function paintOrderPricingFromSession(session, promoCode) {
    const subRow = document.querySelector("[data-academy-order-subtotal-row]");
    const discRow = document.querySelector("[data-academy-order-discount-row]");
    const subEl = document.querySelector("#order-subtotal");
    const discEl = document.querySelector("#order-discount");
    const priceEl = document.querySelector("#order-price");
    const promoStatus = document.querySelector("[data-academy-promo-status]");
    if (!session || !priceEl) return;
    const currency = session.currency || "ILS";
    const total = Number(session.totalMinor || 0);
    const discount = Number(session.discountMinor || 0);
    const subtotal = total + (Number.isFinite(discount) ? discount : 0);
    if (subRow && subEl) {
      subRow.hidden = false;
      subEl.textContent = formatCheckoutMinor(subtotal, currency);
    }
    if (discount > 0 && discRow && discEl) {
      discRow.hidden = false;
      discEl.textContent = "−" + formatCheckoutMinor(discount, currency);
    } else if (discRow) {
      discRow.hidden = true;
      if (discEl) discEl.textContent = "";
    }
    priceEl.textContent = formatCheckoutMinor(total, currency);
    const code = promoCode || session.promoCode || "";
    if (promoStatus) {
      if (code && discount > 0) {
        promoStatus.hidden = false;
        promoStatus.textContent = isEnLocale()
          ? `Promo code ${code} applied`
          : `تم تطبيق رمز الخصم ${code}`;
      } else {
        promoStatus.hidden = true;
        promoStatus.textContent = "";
      }
    }
  }

  function resetOrderPricingDisplay() {
    const promoStatus = document.querySelector("[data-academy-promo-status]");
    if (promoStatus) {
      promoStatus.hidden = true;
      promoStatus.textContent = "";
    }
    const picked = document.querySelector('input[name="currency"]:checked');
    const cur = picked ? picked.value : "ILS";
    if (checkoutCatalogCourse) {
      paintCheckoutCatalogPricing(checkoutCatalogCourse, cur);
    }
  }

  async function resolvePaymentReturnStatus(returnParams, statusEl, submit) {
    if (!returnParams) return;
    if (submit) {
      submit.disabled = true;
      submit.setAttribute("aria-disabled", "true");
    }
    setStatus(statusEl, t("paymentReturnVerifying"), false);
    setPaymentExperience("processing");

    if (!returnParams.order) {
      if (returnParams.payment === "failed") {
        setStatus(statusEl, t("paymentReturnFailed"), true);
        setPaymentExperience("declined");
      } else if (returnParams.payment === "invalid") {
        setStatus(statusEl, t("paymentReturnInvalid"), true);
        setPaymentExperience("error");
      } else if (returnParams.payment === "pending") {
        setStatus(statusEl, t("paymentReturnPending"), false);
        setPaymentExperience("processing");
      } else if (returnParams.payment === "success") {
        setStatus(statusEl, t("paymentReturnPending"), false);
        setPaymentExperience("processing");
      } else {
        setStatus(statusEl, t("paymentReturnUnknown"), true);
        setPaymentExperience("error");
      }
      return;
    }

    let settled = false;
    try {
      const pollable =
        returnParams.payment === "success" ||
        returnParams.payment === "pending" ||
        returnParams.payment === "invalid";
      const pollDelays = [800, 1200, 2000, 3000, 5000, 8000, 12000];
      for (let attempt = 0; attempt <= pollDelays.length; attempt += 1) {
        const data = await api.getOrder(returnParams.order);
        const order = data.order || {};
        const ui = mapOrderPaymentReturnMessage(order, returnParams.payment);
        const accessReady = Boolean(order.paymentSettled && order.fulfillmentStatus === "fulfilled");
        const terminal = Boolean(
          order.orderStatus === "cancelled" || order.orderExpired || order.paymentStatus === "failed",
        );
        if (!pollable || accessReady || terminal || attempt === pollDelays.length) {
          settled = accessReady;
          setStatus(statusEl, ui.text, ui.isError);
          if (ui.state) setPaymentExperience(ui.state, { text: ui.text });
          break;
        }
        setStatus(statusEl, ui.text, ui.isError);
        if (ui.state) setPaymentExperience(ui.state, { text: ui.text });
        await new Promise((resolve) => window.setTimeout(resolve, pollDelays[attempt]));
      }
    } catch (err) {
      if (returnParams.payment === "success") {
        setStatus(statusEl, t("paymentReturnPending"), false);
        setPaymentExperience("processing");
      } else if (returnParams.payment === "failed") {
        setStatus(statusEl, t("paymentReturnFailed"), true);
        setPaymentExperience("declined");
      } else if (returnParams.payment === "invalid") {
        setStatus(statusEl, t("paymentReturnInvalid"), true);
        setPaymentExperience("error");
      } else if (err && err.status === 401) {
        setStatus(statusEl, t("sessionExpired"), true);
        setPaymentExperience("expired");
      } else {
        setStatus(statusEl, t("paymentReturnUnknown"), true);
        setPaymentExperience("error");
      }
    }

    if (settled) {
      window.setTimeout(() => {
        void redirectToCourseLearning(courseSlug());
      }, 700);
      return;
    }

    const unresolvedHypReturn =
      Boolean(returnParams.order) &&
      (returnParams.payment === "success" ||
        returnParams.payment === "pending" ||
        returnParams.payment === "invalid");

    if (submit && !settled) {
      if (unresolvedHypReturn) {
        submit.disabled = true;
        submit.setAttribute("aria-disabled", "true");
        setPaymentExperience("processing");
        return;
      }
      const retryBtn = document.querySelector("[data-academy-payment-retry]");
      if (!retryBtn || retryBtn.hidden) {
        submit.disabled = false;
        submit.removeAttribute("aria-disabled");
        submit.hidden = false;
      }
    }
  }

  function setCheckoutRecoverableError(statusEl, message) {
    setStatus(statusEl, message, true);
    setPaymentExperience("error", { text: message });
  }

  function formatCheckoutMinor(minor, currency) {
    const value = Number(minor);
    if (!Number.isFinite(value)) return "";
    const major = value / 100;
    try {
      return new Intl.NumberFormat(isEnLocale() ? "en" : "ar", {
        style: "currency",
        currency: currency || "ILS",
        maximumFractionDigits: Number.isInteger(major) ? 0 : 2,
      }).format(major);
    } catch {
      return String(major) + " " + (currency || "");
    }
  }

  /**
   * Full-page redirect to Hyp’s hosted payment URL (trusted host/path only).
   */
  function redirectToHypHostedCheckout(checkoutUrl) {
    if (
      hypCheckout &&
      typeof hypCheckout.assignTrustedHypCheckoutUrl === "function" &&
      hypCheckout.assignTrustedHypCheckoutUrl(checkoutUrl)
    ) {
      return true;
    }
    if (!isTrustedHypCheckoutUrl(checkoutUrl)) return false;
    window.location.assign(String(checkoutUrl));
    return true;
  }

  /** Google OAuth redirect_uri in dev uses localhost — 127.0.0.1 breaks state cookies. */
  function normalizeLocalDevOrigin() {
    try {
      if (window.location.hostname === "127.0.0.1" && window.location.port === "3000") {
        window.location.replace(
          "http://localhost:3000" +
            window.location.pathname +
            window.location.search +
            window.location.hash,
        );
        return true;
      }
    } catch {
      /* ignore */
    }
    return false;
  }

  function consumeAuthErrorParam() {
    try {
      const params = new URLSearchParams(window.location.search);
      const authError = params.get("auth_error");
      if (!authError) return null;
      if (
        typeof console !== "undefined" &&
        console.warn &&
        (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
      ) {
        console.warn(
          "[Seham auth] sign-in returned auth_error=" + authError + ". See the Next.js terminal for details.",
        );
      }
      params.delete("auth_error");
      const next = window.location.pathname + (params.toString() ? `?${params}` : "") + window.location.hash;
      window.history.replaceState({}, "", next);
      return authError;
    } catch {
      return null;
    }
  }

  const INTENT_KEY = "seham.purchase.intent";
  let authGateDialog = null;
  let authGateBusy = false;

  function isEnLocale() {
    return api.locale() === "en";
  }

  function libraryHref() {
    return isEnLocale() ? "library.html" : "library.html";
  }

  function courseLessonHref(slug) {
    const s = slug || courseSlug();
    return `lesson.html?course=${encodeURIComponent(s)}`;
  }

  async function redirectToCourseLearning(slug) {
    const s = slug || courseSlug();
    try {
      const data = await api.getMyCourse(s);
      const progress = data && data.progress;
      const cw = progress && progress.continueWatching;
      if (cw && cw.lessonId != null) {
        window.location.assign(
          `${courseLessonHref(s)}&lesson=${encodeURIComponent(String(cw.lessonId))}`,
        );
        return;
      }
    } catch {
      /* fall through */
    }
    window.location.assign(courseLessonHref(s));
  }

  function purchaseSlugFromLink(link) {
    if (!link) return courseSlug();
    const fromLink = link.getAttribute("data-seham-course-slug");
    if (fromLink) return fromLink;
    return courseSlug();
  }

  function checkoutHref() {
    return isEnLocale() ? "checkout.html" : "checkout.html";
  }

  function toSitePath(href) {
    try {
      const url = new URL(href, window.location.href);
      if (url.origin !== window.location.origin) return null;
      const path = url.pathname || "/";
      // Normalize to filename path used by static site.
      const parts = path.split("/").filter(Boolean);
      const file = parts[parts.length - 1] || "index.html";
      const underEn = parts.includes("en");
      if (underEn && !file.startsWith("en/")) return `/en/${file}`;
      return `/${file}`;
    } catch {
      return null;
    }
  }

  function isCheckoutHref(href) {
    const path = toSitePath(href);
    return path === "/checkout.html" || path === "/en/checkout.html";
  }

  function saveIntent(nextPath, slug) {
    try {
      sessionStorage.setItem(
        INTENT_KEY,
        JSON.stringify({
          next: nextPath,
          courseSlug: slug == null ? courseSlug() : slug,
          locale: api.locale(),
          at: Date.now(),
        }),
      );
    } catch {
      /* private mode */
    }
  }

  function readIntent() {
    try {
      const raw = sessionStorage.getItem(INTENT_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !data.next) return null;
      if (Date.now() - (data.at || 0) > 30 * 60 * 1000) {
        sessionStorage.removeItem(INTENT_KEY);
        return null;
      }
      return data;
    } catch {
      return null;
    }
  }

  function clearIntent() {
    try {
      sessionStorage.removeItem(INTENT_KEY);
    } catch {
      /* ignore */
    }
  }

  /** Gift continue returns here with an allow-listed path only — never a code or gift token. */
  function captureRedeemReturnQuery() {
    try {
      const params = new URLSearchParams(window.location.search);
      const next = params.get("next");
      if (next !== "/redeem-gift.html" && next !== "/en/redeem-gift.html") return;
      saveIntent(next, "");
      params.delete("next");
      const cleaned =
        window.location.pathname +
        (params.toString() ? "?" + params.toString() : "") +
        window.location.hash;
      window.history.replaceState({}, "", cleaned);
    } catch {
      /* ignore */
    }
  }
  captureRedeemReturnQuery();

  function closeMobileMenu() {
    const menu = document.getElementById("sl-menu");
    if (menu && typeof menu.close === "function" && menu.open) menu.close();
  }

  function authAsset(file) {
    const path = window.location.pathname || "";
    const underEn = /(?:^|\/)en(?:\/|$)/.test(path);
    return (underEn ? "../" : "") + "assets/auth/" + file;
  }

  /**
   * Start real Google OAuth. Only navigates on authorize redirect.
   * Never sends the student to a Vercel/static 404 page when the API proxy is missing.
   */
  async function launchGoogleOAuth(nextPath, reportStatus) {
    const navigateUrl =
      typeof api.googleStartNavigateUrl === "function"
        ? api.googleStartNavigateUrl(nextPath)
        : api.googleStartUrl(nextPath);

  // Static preview (e.g. port 4173): no /api on this host — full navigation to Next backend.
    try {
      if (/^https?:\/\//i.test(navigateUrl)) {
        const target = new URL(navigateUrl);
        if (target.origin !== window.location.origin) {
          window.location.assign(navigateUrl);
          return true;
        }
      }
    } catch {
      /* continue with probe */
    }

    const probeHref = navigateUrl.startsWith("http") ? navigateUrl : api.googleStartUrl(nextPath);
    const res = await fetch(probeHref, {
      method: "GET",
      redirect: "manual",
      credentials: "include",
    });

    if (res.status === 503) {
      reportStatus(t("googleUnavailable"), true);
      return false;
    }

    const location = res.headers.get("Location");
    if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) {
      window.location.assign(location || probeHref);
      return true;
    }

    // Last resort: direct navigation (e.g. opaque redirect edge cases).
    if (probeHref.startsWith("http")) {
      window.location.assign(probeHref);
      return true;
    }

    reportStatus(t("googleUnavailable"), true);
    return false;
  }

  var AUTH_GATE_CSS = "/css/auth-gate.css?v=auth-gate-17";
  var AUTH_GATE_MOTION_JS = "js/auth-gate-motion.js?v=auth-gate-17";

  function ensureAuthGateMotionScript() {
    if (window.__sehamAuthGateMotion) return Promise.resolve();
    var hit = document.querySelector('script[data-seham-auth-gate-motion="1"]');
    if (hit) {
      return new Promise(function (resolve) {
        if (window.__sehamAuthGateMotion) return resolve();
        hit.addEventListener("load", resolve, { once: true });
        hit.addEventListener("error", resolve, { once: true });
      });
    }
    return new Promise(function (resolve) {
      var root = (function () {
        var self = Array.prototype.find.call(document.scripts, function (s) {
          return /academy-integration\.js/.test(s.src || "");
        });
        return self && self.src ? self.src.replace(/js\/academy-integration\.js.*$/, "") : "";
      })();
      var tag = document.createElement("script");
      tag.src = root + AUTH_GATE_MOTION_JS;
      tag.defer = true;
      tag.setAttribute("data-seham-auth-gate-motion", "1");
      tag.addEventListener("load", resolve, { once: true });
      tag.addEventListener("error", resolve, { once: true });
      document.head.appendChild(tag);
    });
  }

  function runAuthGatePhoneMotion(dialog) {
    if (!dialog || !window.matchMedia("(max-width: 767px)").matches) return;
    dialog.classList.add("sag-motion-pending");
    ensureAuthGateMotionScript().then(function () {
      if (window.__sehamAuthGateMotion && typeof window.__sehamAuthGateMotion.play === "function") {
        window.__sehamAuthGateMotion.play(dialog);
      }
    });
  }

  function authGateStyleReady(link) {
    if (!link || !link.href || link.href.indexOf("auth-gate.css") === -1) return false;
    var media = (link.media || "").toLowerCase();
    if (media && media !== "all" && media !== "screen") return false;
    return Boolean(link.sheet);
  }

  function ensureAuthGateStyles() {
    var links = document.querySelectorAll('link[rel="stylesheet"]');
    for (var i = 0; i < links.length; i += 1) {
      if (authGateStyleReady(links[i])) return Promise.resolve();
    }
    var link = document.getElementById("seham-auth-gate-css");
    if (!link) {
      link = document.createElement("link");
      link.id = "seham-auth-gate-css";
      link.rel = "stylesheet";
      link.href = AUTH_GATE_CSS;
      document.head.appendChild(link);
    } else if (!authGateStyleReady(link)) {
      link.media = "all";
      if (link.getAttribute("href") !== AUTH_GATE_CSS) link.href = AUTH_GATE_CSS;
    }
    if (authGateStyleReady(link)) return Promise.resolve();
    return new Promise(function (resolve) {
      var done = function () {
        resolve();
      };
      link.addEventListener("load", done, { once: true });
      link.addEventListener("error", done, { once: true });
    });
  }

  function ensureAuthGate() {
    if (authGateDialog) return authGateDialog;
    const dialog = document.createElement("dialog");
    dialog.className = "seham-auth-gate";
    dialog.id = "seham-auth-gate";
    dialog.lang = isEnLocale() ? "en" : "ar";
    dialog.dir = isEnLocale() ? "ltr" : "rtl";
    dialog.setAttribute("aria-labelledby", "seham-auth-gate-title");
    const photoSrc = authAsset("seham-auth-official-photo.webp");
    const brandSrc = authAsset("seham-auth-brand.png");
    const brandAlt = isEnLocale() ? "Seham Latino" : "سهام لاتينو";
    dialog.innerHTML =
      '<div class="sag-scene">' +
      '<div class="sag-bg" aria-hidden="true">' +
      '<div class="sag-photo-stage">' +
      '<img class="sag-photo" src="' +
      photoSrc +
      '" alt="" width="2048" height="877" decoding="async" fetchpriority="high" loading="eager" sizes="100vw"/>' +
      "</div></div>" +
      '<div class="sag-panel">' +
      '<div class="sag-panel-inner">' +
      '<img class="sag-brand" src="' +
      brandSrc +
      '" alt="' +
      brandAlt +
      '" width="155" height="64" decoding="async"/>' +
      '<header class="sag-intro">' +
      '<div class="sag-title-clip"><h2 id="seham-auth-gate-title">' +
      t("authGateTitle") +
      "</h2></div>" +
      "<p>" +
      t("authGateDesc") +
      "</p>" +
      "</header>" +
      '<div class="sag-actions">' +
      '<button class="sag-google" type="button" data-sag-google>' +
      '<span class="sag-google-progress" aria-hidden="true"></span>' +
      '<svg class="sag-google-icon" width="22" height="22" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h10.6a9 9 0 0 1-3.9 5.9v5h6.3c3.7-3.4 6-8.4 6-14.6Z"/><path fill="#34A853" d="M24 44c5.3 0 9.8-1.8 13-4.9l-6.3-5A12 12 0 0 1 12.8 27H6.2v5.2A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.8 27a12 12 0 0 1 0-6v-5.2H6.2a20 20 0 0 0 0 16.4Z"/><path fill="#EA4335" d="M24 12c3 0 5.6 1 7.7 3l5.8-5.8A19 19 0 0 0 24 4 20 20 0 0 0 6.2 15.8l6.6 5.2A12 12 0 0 1 24 12Z"/></svg>' +
      "<span>" +
      t("authGateGoogle") +
      "</span></button>" +
      '<p class="sag-status" data-sag-status hidden></p>' +
      "</div>" +
      '<p class="sag-note">' +
      t("authGateNote") +
      "</p>" +
      "</div></div></div>";
    document.body.appendChild(dialog);
    authGateDialog = dialog;

    dialog.addEventListener("close", () => {
      if (window.__sehamAuthGateMotion && typeof window.__sehamAuthGateMotion.stop === "function") {
        window.__sehamAuthGateMotion.stop();
      }
    });
    dialog.addEventListener("cancel", (event) => {
      if (document.body.classList.contains("page-checkout")) event.preventDefault();
    });
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      if (document.body.classList.contains("page-checkout")) return;
      dialog.close();
    });
    dialog.querySelector("[data-sag-google]").addEventListener("click", async () => {
      if (authGateBusy) return;
      authGateBusy = true;
      const btn = dialog.querySelector("[data-sag-google]");
      const status = dialog.querySelector("[data-sag-status]");
      btn.disabled = true;
      btn.classList.add("is-loading");
      btn.setAttribute("aria-busy", "true");
      setStatus(status, t("googleStarting"), false);
      const intent = readIntent();
      const fallback = isEnLocale() ? "/en/checkout.html" : "/checkout.html";
      const nextPath = intent && intent.next ? intent.next : fallback;
      try {
        await launchGoogleOAuth(nextPath, (text, isError) => setStatus(status, text, isError));
      } catch {
        setStatus(status, t("googleUnavailable"), true);
      } finally {
        authGateBusy = false;
        btn.disabled = false;
        btn.classList.remove("is-loading");
        btn.removeAttribute("aria-busy");
      }
    });
    return dialog;
  }

  function currentSitePath() {
    return window.location.pathname || (isEnLocale() ? "/en/index.html" : "/index.html");
  }

  function librarySitePath() {
    return isEnLocale() ? "/en/library.html" : "/library.html";
  }

  /** Single official sign-in UI — Google auth gate modal. */
  function promptSignIn(options) {
    const opts = options || {};
    const nextPath = opts.nextPath || currentSitePath();
    openAuthGate({
      nextPath,
      courseSlug: opts.courseSlug,
      statusMessage: opts.statusMessage || "",
      statusError: Boolean(opts.statusError),
    });
  }

  function openAuthGate(options) {
    if (document.body.classList.contains("page-checkout") && isCheckoutLayoutPreview()) {
      return;
    }
    const opts = options || {};
    const nextPath = opts.nextPath || (isEnLocale() ? "/en/checkout.html" : "/checkout.html");
    saveIntent(nextPath, opts.courseSlug || courseSlug());
    closeMobileMenu();
    const dialog = ensureAuthGate();
    const status = dialog.querySelector("[data-sag-status]");
    const message = opts.statusMessage || "";
    setStatus(status, message, Boolean(opts.statusError));
    ensureAuthGateStyles().then(function () {
      if (dialog.open) {
        runAuthGatePhoneMotion(dialog);
        return;
      }
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
      runAuthGatePhoneMotion(dialog);
      const googleBtn = dialog.querySelector("[data-sag-google]");
      if (googleBtn) {
        try {
          googleBtn.focus({ preventScroll: true });
        } catch {
          googleBtn.focus();
        }
      }
    });
  }

  async function studentOwnsCourse(slug) {
    try {
      await api.getMyCourse(slug);
      return true;
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403 || err.status === 404)) return false;
      return false;
    }
  }

  function ladyStylePath() {
    return isEnLocale() ? "/en/online-course.html" : "/online-course.html";
  }

  function toRelativeHref(path) {
    if (!path) return checkoutHref();
    return path.startsWith("/") ? path.slice(1) : path;
  }

  async function continueAuthenticatedPurchase(nextPath, slug) {
    const course = slug || courseSlug();
    const owns = await studentOwnsCourse(course);
    if (owns) {
      clearIntent();
      await redirectToCourseLearning(course);
      return;
    }
    clearIntent();
    window.location.assign(toRelativeHref(nextPath) || checkoutHref());
  }

  async function continueAfterAuth(nextPath, slug) {
    if (isCheckoutHref(nextPath) || isCheckoutHref(toRelativeHref(nextPath))) {
      await continueAuthenticatedPurchase(nextPath, slug);
      return;
    }
    clearIntent();
    window.location.assign(toRelativeHref(nextPath) || toRelativeHref(ladyStylePath()));
  }

  async function beginPurchaseJourney(rawHref, slug) {
    const path = toSitePath(rawHref) || (isEnLocale() ? "/en/checkout.html" : "/checkout.html");
    const course = slug || courseSlug();
    try {
      await api.getMe();
      await continueAuthenticatedPurchase(path, course);
    } catch {
      openAuthGate({ nextPath: path, courseSlug: course });
    }
  }

  /** Header "التسجيل" / Register Now — sign-in gate, then Lady Style course or library. */
  async function beginHeaderRegisterJourney() {
    const path = ladyStylePath();
    const course = "bachata-lady-style";
    try {
      await api.getMe();
      await continueAuthenticatedPurchase(path, course);
    } catch {
      openAuthGate({ nextPath: path, courseSlug: course });
    }
  }

  function bindSignInLinks() {
    document.addEventListener(
      "click",
      (event) => {
        if (navStudent) return;
        const link = event.target.closest("a[href]");
        if (!link || link.hasAttribute("data-seham-auth-skip")) return;
        const href = link.getAttribute("href") || "";
        const toAccount = /(^|\/|\.\.\/|\.\/)account\.html/i.test(href);
        const inGuestCta = Boolean(link.closest("[data-mlib-guest]") || link.closest(".locked-layer"));
        const libraryBtn = link.classList.contains("lib-btn");
        if (!toAccount && !inGuestCta && !libraryBtn) return;
        event.preventDefault();
        const nextPath = libraryBtn ? librarySitePath() : toSitePath(href) || currentSitePath();
        promptSignIn({ nextPath });
      },
      true,
    );
  }

  function bindPurchaseGates() {
    document.addEventListener(
      "click",
      (event) => {
        const link = event.target.closest("a[href]");
        if (!link || link.hasAttribute("data-seham-auth-skip")) return;
        if (link.hasAttribute("data-seham-registration-open")) return;

        // Desktop header CTA only — login, then Lady Style (not mobile menu CTA).
        if (link.classList.contains("head-cta")) {
          event.preventDefault();
          beginHeaderRegisterJourney();
          return;
        }

        if (!isCheckoutHref(link.getAttribute("href"))) return;
        event.preventDefault();
        beginPurchaseJourney(link.href, purchaseSlugFromLink(link));
      },
      true,
    );
  }

  function markCheckoutLayoutPreview() {
    try {
      sessionStorage.setItem("seham-checkout-preview", "1");
    } catch {
      /* ignore */
    }
    if (document.body && document.body.classList.contains("page-checkout")) {
      document.body.classList.remove("is-auth-pending", "is-auth-blocked");
      document.body.classList.add("is-auth-ready", "checkout-layout-preview");
    }
  }

  function isCheckoutLayoutPreview() {
    try {
      if (document.body && document.body.classList.contains("checkout-layout-preview")) return true;
      if (sessionStorage.getItem("seham-checkout-preview") === "1") return true;
      var params = new URLSearchParams(window.location.search);
      if (params.get("preview") === "checkout") {
        markCheckoutLayoutPreview();
        return true;
      }
      if ((window.location.hash || "").replace(/^#/, "") === "preview") {
        markCheckoutLayoutPreview();
        return true;
      }
    } catch {
      /* ignore */
    }
    return false;
  }

  async function guardCheckoutPage() {
    if (!document.body.classList.contains("page-checkout")) return;
    if (isCheckoutLayoutPreview()) {
      document.body.classList.remove("is-auth-pending", "is-auth-blocked");
      document.body.classList.add("is-auth-ready");
      return;
    }
    document.body.classList.add("is-auth-pending");
    const intent = readIntent();
    const nextPath = isEnLocale() ? "/en/checkout.html" : "/checkout.html";
    if (!intent) saveIntent(nextPath, courseSlug());
    const authError = consumeAuthErrorParam();

    try {
      await api.getMe();
    } catch {
      document.body.classList.remove("is-auth-pending");
      document.body.classList.add("is-auth-blocked");
      openAuthGate({
        nextPath,
        courseSlug: courseSlug(),
        statusMessage: authError ? mapAuthErrorCode(authError) : "",
        statusError: Boolean(authError),
      });
      return;
    }

    const owns = await studentOwnsCourse(courseSlug());
    if (owns) {
      clearIntent();
      await redirectToCourseLearning(courseSlug());
      return;
    }

    clearIntent();
    document.body.classList.remove("is-auth-pending", "is-auth-blocked");
    document.body.classList.add("is-auth-ready");
  }

  function accountHref() {
    return "account.html";
  }

  function studentNames(student) {
    if (!student) {
      return { first: "", last: "", displayFirst: "", needsName: true, email: "", phone: "", googleLinked: false };
    }
    const first = String(student.firstName || "").trim();
    const last = String(student.lastName || "").trim();
    const displayFirst = first;
    return {
      first,
      last,
      displayFirst,
      needsName: Boolean(student.needsProfileName) || !first,
      email: student.email || "",
      phone: student.phone || "",
      googleLinked: Boolean(student.googleLinked),
    };
  }

  function isSafeAvatarUrl(raw) {
    try {
      const url = new URL(String(raw || "").trim());
      if (url.protocol !== "https:") return false;
      const host = url.hostname.toLowerCase();
      return (
        host === "www.gravatar.com" ||
        host === "secure.gravatar.com" ||
        host === "gravatar.com" ||
        host === "lh3.googleusercontent.com" ||
        host.endsWith(".googleusercontent.com") ||
        host.endsWith(".ggpht.com")
      );
    } catch {
      return false;
    }
  }

  function avatarDisplaySrc(raw, student) {
    try {
      const url = new URL(raw);
      const stamp = String((student && student.updatedAt) || Date.now()).replace(/[^\w.-]/g, "").slice(0, 24);
      url.searchParams.set("v", stamp || String(Date.now()));
      return url.toString();
    } catch {
      return raw;
    }
  }

  function paintStudentAvatar(host, student, sizeClass) {
    if (!host) return;
    host.textContent = "";
    const names = studentNames(student);
    const url = student && student.avatarUrl;
    const initial = (names.displayFirst || names.email || "S").trim().charAt(0);
    const paintInitial = () => {
      host.textContent = "";
      const fallback = el("span", (sizeClass || "academy-avatar") + " academy-avatar--initial");
      fallback.textContent = initial.toUpperCase();
      host.appendChild(fallback);
    };
    if (url && isSafeAvatarUrl(url)) {
      const img = el("img", sizeClass || "academy-avatar");
      img.src = avatarDisplaySrc(url, student);
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      img.decoding = "async";
      img.width = 40;
      img.height = 40;
      img.addEventListener("error", paintInitial, { once: true });
      host.appendChild(img);
      return;
    }
    paintInitial();
  }

  function applySessionStudent(student) {
    navStudent = student || null;
    document.body.classList.toggle("is-signed-in", Boolean(navStudent));
    document.body.classList.toggle("is-signed-out", !navStudent);
    paintNav();
  }

  async function loadSession() {
    document.body.classList.add("is-session-loading");
    try {
      const me = await api.getMe();
      applySessionStudent(me.student);
    } catch {
      applySessionStudent(null);
    } finally {
      document.body.classList.remove("is-session-loading");
      document.body.classList.add("is-session-ready");
    }
    return navStudent;
  }

  function closeAcctSheet() {
    const sheet = document.querySelector("[data-acct-sheet]");
    const btn = document.querySelector("[data-acct-menu-btn]");
    if (!sheet || sheet.hidden) {
      if (btn) btn.setAttribute("aria-expanded", "false");
      return;
    }
    sheet.classList.remove("is-open");
    document.body.classList.remove("acct-sheet-open");
    if (btn) btn.setAttribute("aria-expanded", "false");
    window.setTimeout(() => {
      if (!sheet.classList.contains("is-open")) sheet.hidden = true;
    }, 380);
  }

  function openAcctSheet() {
    const sheet = document.querySelector("[data-acct-sheet]");
    const btn = document.querySelector("[data-acct-menu-btn]");
    if (!sheet) return;
    sheet.hidden = false;
    document.body.classList.add("acct-sheet-open");
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => sheet.classList.add("is-open"));
    });
    if (btn) btn.setAttribute("aria-expanded", "true");
  }

  function paintNav() {
    const actions = document.querySelector(".head-actions");
    if (!actions) return;
    let menu = actions.querySelector("[data-acct-menu]");
    if (!menu) {
      menu = el("div", "acct-menu");
      menu.dataset.acctMenu = "1";
      menu.hidden = true;
      const btn = el("button", "acct-menu-btn");
      btn.type = "button";
      btn.dataset.acctMenuBtn = "1";
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-haspopup", "dialog");
      btn.setAttribute("aria-label", t("account"));
      btn.innerHTML =
        '<svg class="acct-menu-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.15"/><path d="M5.35 19.1c1.45-3.15 3.7-4.75 6.65-4.75s5.2 1.6 6.65 4.75"/></svg>';

      const sheet = el("div", "acct-sheet");
      sheet.dataset.acctSheet = "1";
      sheet.hidden = true;
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-label", t("account"));
      const backdrop = el("button", "acct-sheet-backdrop");
      backdrop.type = "button";
      backdrop.setAttribute("aria-label", t("accountSheetClose"));
      const panel = el("div", "acct-sheet-panel");
      panel.appendChild(el("div", "acct-sheet-handle"));
      const acc = el("a", "acct-sheet-btn", t("accountProfile"));
      acc.href = accountHref();
      const lib = el("a", "acct-sheet-btn", t("myLibrary"));
      lib.href = "library.html";
      const out = el("button", "acct-sheet-btn acct-sheet-out", t("signOut"));
      out.type = "button";
      out.dataset.acctLogout = "1";
      const sheetStatus = el("p", "academy-status");
      sheetStatus.hidden = true;
      sheetStatus.dataset.acctSheetStatus = "1";
      panel.append(acc, lib, out, sheetStatus);
      sheet.append(backdrop, panel);
      document.body.appendChild(sheet);

      menu.appendChild(btn);
      const trigger = actions.querySelector(".menu-trigger");
      if (trigger) actions.insertBefore(menu, trigger);
      else actions.appendChild(menu);

      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (sheet.hidden || !sheet.classList.contains("is-open")) openAcctSheet();
        else closeAcctSheet();
      });
      backdrop.addEventListener("click", () => closeAcctSheet());
      out.addEventListener("click", () => {
        closeAcctSheet();
        void runStudentLogout({
          buttons: out,
          onError: function (message) {
            setStatus(sheetStatus, message, true);
            openAcctSheet();
          },
        });
      });
      document.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") closeAcctSheet();
      });
    }
    if (!navStudent) {
      menu.hidden = true;
      closeAcctSheet();
      return;
    }
    menu.hidden = false;
    const btn = menu.querySelector("[data-acct-menu-btn]");
    if (btn) {
      const wrap = el("span", "academy-nav-photo");
      paintStudentAvatar(wrap, navStudent, "academy-avatar");
      btn.replaceChildren(wrap);
    }
  }

  async function refreshNav() {
    await loadSession();
  }

  function formatOrderAmount(order) {
    if (order == null || order.totalMinor == null) return "";
    const value = Number(order.totalMinor) / 100;
    if (!Number.isFinite(value)) return "";
    const currency = order.currency || "";
    return currency ? `${value.toFixed(2)} ${currency}` : value.toFixed(2);
  }

  function formatOrderDate(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString(isEnLocale() ? "en-GB" : "ar", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function buildAccountPage() {
    const skel = document.querySelector("[data-acct-skel]");
    const guest = document.querySelector("[data-acct-guest]");
    const member = document.querySelector("[data-acct-member]");
    const stage = document.querySelector("[data-acct-stage]");
    if (!guest || !member || !stage) return;

    if (!stage.querySelector("[data-academy-auth-built]")) {
      buildGuestAuth(stage);
    }
    stage.hidden = true;
    if (!member.querySelector("[data-acct-member-built]")) {
      buildMemberShell(member);
    }

    showAccountState(navStudent);
  }

  function showAccountState(student) {
    const skel = document.querySelector("[data-acct-skel]");
    const guest = document.querySelector("[data-acct-guest]");
    const member = document.querySelector("[data-acct-member]");
    if (skel) skel.hidden = true;
    if (!student) {
      if (guest) guest.hidden = true;
      if (member) member.hidden = true;
      return;
    }
    if (guest) guest.hidden = true;
    if (member) member.hidden = false;
    paintMember(student);
    refreshGoogleAvatarOnce(student);
  }

  function refreshGoogleAvatarOnce(student) {
    if (!student || !student.googleLinked) return;
    const key = "seham-google-avatar-sync-latest-1";
    try {
      if (sessionStorage.getItem(key) === "1") return;
    } catch {
      return;
    }
    const nextPath = window.location.pathname.split("/").pop() || "account.html";
    void launchGoogleOAuth(nextPath, () => {}).then((started) => {
      if (!started) return;
      try {
        sessionStorage.setItem(key, "1");
      } catch {
        /* ignore */
      }
    });
  }

  function buildGuestAuth(root) {
    const host = el("div", "academy-auth-panel");
    host.dataset.academyAuthBuilt = "1";
    host.hidden = true;
    root.appendChild(host);
  }

  function buildMemberShell(root) {
    root.dataset.acctMemberBuilt = "1";
    root.textContent = "";

    const hello = el("header", "acct-hello");
    const photo = el("div", "acct-avatar");
    photo.dataset.acctAvatar = "1";
    const copy = el("div", "");
    const title = el("h1", "");
    title.dataset.acctHello = "1";
    const mail = el("p", "acct-hello-mail");
    mail.dataset.acctEmail = "1";
    copy.append(title, mail);
    hello.append(photo, copy);

    const layout = el("div", "acct-layout");
    const tabs = el("nav", "acct-tabs");
    tabs.setAttribute("aria-label", t("account"));
    const panels = el("div", "acct-panels");

    const tabDefs = [
      { id: "library", label: t("tabLibrary") },
      { id: "profile", label: t("tabProfile") },
      { id: "orders", label: t("tabOrders") },
      { id: "security", label: t("tabSecurity") },
    ];

    tabDefs.forEach((tab, index) => {
      const btn = el("button", "acct-tab" + (index === 0 ? " is-active" : ""), tab.label);
      btn.type = "button";
      btn.dataset.acctTab = tab.id;
      btn.setAttribute("aria-selected", index === 0 ? "true" : "false");
      tabs.appendChild(btn);
      const panel = el("section", "acct-panel");
      panel.dataset.acctPanel = tab.id;
      panel.hidden = index !== 0;
      panels.appendChild(panel);
    });

    layout.append(tabs, panels);

    const libraryPanel = panels.querySelector('[data-acct-panel="library"]');
    const libStatus = el("p", "academy-status");
    libStatus.hidden = true;
    libStatus.dataset.acctLibStatus = "1";
    const libEmpty = el("div", "acct-empty");
    libEmpty.dataset.acctLibEmpty = "1";
    libEmpty.hidden = true;
    libEmpty.append(el("p", "", t("libraryEmptyLead")));
    const explore = el("a", "btn", t("libraryEmptyCta"));
    explore.href = "courses.html";
    libEmpty.appendChild(explore);
    const libList = el("div", "");
    libList.dataset.acctLibList = "1";
    libraryPanel.append(libStatus, libEmpty, libList);

    const profilePanel = panels.querySelector('[data-acct-panel="profile"]');
    const nameHint = el("p", "acct-hint");
    nameHint.dataset.acctNameHint = "1";
    nameHint.hidden = true;
    nameHint.textContent = t("completeName");
    const profileStatus = el("p", "academy-status");
    profileStatus.hidden = true;
    profileStatus.dataset.acctProfileStatus = "1";
    const profileForm = el("form", "acct-form");
    profileForm.dataset.acctProfileForm = "1";
    profileForm.append(
      el("label", "", t("firstName")),
      Object.assign(el("input", ""), { type: "text", name: "firstName", required: true, autocomplete: "given-name" }),
      el("label", "", t("lastName")),
      Object.assign(el("input", ""), { type: "text", name: "lastName", required: true, autocomplete: "family-name" }),
      el("label", "", t("phone")),
      Object.assign(el("input", ""), { type: "tel", name: "phone", autocomplete: "tel" }),
      el("label", "", t("email")),
      Object.assign(el("input", ""), { type: "email", name: "email", disabled: true, autocomplete: "email" }),
    );
    const saveBtn = el("button", "btn", t("saveProfile"));
    saveBtn.type = "submit";
    profileForm.appendChild(saveBtn);
    profilePanel.append(nameHint, profileStatus, profileForm);

    const ordersPanel = panels.querySelector('[data-acct-panel="orders"]');
    const ordersStatus = el("p", "academy-status");
    ordersStatus.hidden = true;
    ordersStatus.dataset.acctOrdersStatus = "1";
    const ordersList = el("div", "");
    ordersList.dataset.acctOrdersList = "1";
    ordersPanel.append(ordersStatus, ordersList);

    const securityPanel = panels.querySelector('[data-acct-panel="security"]');
    const googleNote = el("p", "acct-empty");
    googleNote.dataset.acctGoogleNote = "1";
    googleNote.hidden = true;
    googleNote.textContent = t("googlePasswordNote");
    const passStatus = el("p", "academy-status");
    passStatus.hidden = true;
    passStatus.dataset.acctPassStatus = "1";
    const passForm = el("form", "acct-form");
    passForm.dataset.acctPassForm = "1";
    passForm.append(
      el("label", "", t("currentPassword")),
      Object.assign(el("input", ""), {
        type: "password",
        name: "currentPassword",
        required: true,
        autocomplete: "current-password",
      }),
      el("label", "", t("newPassword")),
      Object.assign(el("input", ""), {
        type: "password",
        name: "newPassword",
        required: true,
        autocomplete: "new-password",
      }),
    );
    const passBtn = el("button", "btn", t("changePassword"));
    passBtn.type = "submit";
    passForm.appendChild(passBtn);
    securityPanel.append(googleNote, passStatus, passForm);

    const logout = el("button", "acct-logout", t("signOut"));
    logout.type = "button";
    logout.dataset.acctPageLogout = "1";
    const logoutStatus = el("p", "academy-status");
    logoutStatus.hidden = true;
    logoutStatus.dataset.acctLogoutStatus = "1";

    root.append(hello, layout, logoutStatus, logout);

    tabs.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-acct-tab]");
      if (!btn) return;
      const id = btn.dataset.acctTab;
      tabs.querySelectorAll("[data-acct-tab]").forEach((node) => {
        node.classList.toggle("is-active", node === btn);
        node.setAttribute("aria-selected", node === btn ? "true" : "false");
      });
      panels.querySelectorAll("[data-acct-panel]").forEach((panel) => {
        panel.hidden = panel.dataset.acctPanel !== id;
      });
    });

    profileForm.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (activeSubmit) return;
      activeSubmit = true;
      saveBtn.disabled = true;
      saveBtn.classList.add("is-loading");
      try {
        const fd = new FormData(profileForm);
        const data = await api.patchMe({
          firstName: fd.get("firstName"),
          lastName: fd.get("lastName"),
          phone: fd.get("phone"),
        });
        applySessionStudent(data.student);
        paintMember(data.student);
        setStatus(profileStatus, t("profileSaved"), false);
      } catch (err) {
        setStatus(profileStatus, mapAuthError(err), true);
      } finally {
        activeSubmit = false;
        saveBtn.disabled = false;
        saveBtn.classList.remove("is-loading");
      }
    });

    passForm.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (activeSubmit) return;
      activeSubmit = true;
      passBtn.disabled = true;
      passBtn.classList.add("is-loading");
      try {
        const fd = new FormData(passForm);
        await api.changePassword({
          currentPassword: fd.get("currentPassword"),
          newPassword: fd.get("newPassword"),
        });
        passForm.reset();
        setStatus(passStatus, t("passwordChanged"), false);
      } catch (err) {
        setStatus(passStatus, mapAuthError(err), true);
      } finally {
        activeSubmit = false;
        passBtn.disabled = false;
        passBtn.classList.remove("is-loading");
      }
    });

    logout.addEventListener("click", () => {
      setStatus(logoutStatus, "", false);
      void runStudentLogout({
        buttons: logout,
        onError: function (message) {
          setStatus(logoutStatus, message, true);
        },
      });
    });
  }

  function paintMember(student) {
    const names = studentNames(student);
    const hello = document.querySelector("[data-acct-hello]");
    const mail = document.querySelector("[data-acct-email]");
    const photo = document.querySelector("[data-acct-avatar]");
    if (hello) {
      hello.textContent = "";
      hello.append(t("hello") + (isEnLocale() ? ", " : "، "));
      const nameEl = el("span", "acct-hello-name", names.displayFirst || t("account"));
      hello.appendChild(nameEl);
    }
    if (mail) mail.textContent = names.email;
    paintStudentAvatar(photo, student, "academy-avatar academy-avatar--lg");

    const hint = document.querySelector("[data-acct-name-hint]");
    if (hint) hint.hidden = !names.needsName;

    const form = document.querySelector("[data-acct-profile-form]");
    if (form) {
      const fn = form.querySelector('input[name="firstName"]');
      const ln = form.querySelector('input[name="lastName"]');
      const ph = form.querySelector('input[name="phone"]');
      const em = form.querySelector('input[name="email"]');
      if (fn) fn.value = names.first;
      if (ln) ln.value = names.last;
      if (ph) {
        ph.value = names.phone;
        ph.closest("label") ? null : null;
        const phoneLabel = ph.previousElementSibling;
        void phoneLabel;
      }
      if (em) em.value = names.email;
    }

    const googleNote = document.querySelector("[data-acct-google-note]");
    const passForm = document.querySelector("[data-acct-pass-form]");
    if (names.googleLinked) {
      if (googleNote) googleNote.hidden = false;
      if (passForm) passForm.hidden = true;
    } else {
      if (googleNote) googleNote.hidden = true;
      if (passForm) passForm.hidden = false;
    }

    loadMemberLibrary();
    loadMemberOrders();
  }

  async function loadMemberLibrary() {
    const list = document.querySelector("[data-acct-lib-list]");
    const empty = document.querySelector("[data-acct-lib-empty]");
    const status = document.querySelector("[data-acct-lib-status]");
    if (!list) return;
    setStatus(status, t("libraryLoading"), false);
    try {
      const data = await api.getLibrary();
      const owned = data.library || [];
      list.textContent = "";
      if (!owned.length) {
        setStatus(status, "", false);
        if (empty) empty.hidden = false;
        return;
      }
      if (empty) empty.hidden = true;
      setStatus(status, "", false);
      owned.forEach((row) => {
        const course = row.course || {};
        const card = el("article", "acct-lib-card");
        const img = el("img", "acct-lib-cover");
        img.alt = "";
        if (course.coverImage && course.coverImage.url) img.src = course.coverImage.url;
        else img.hidden = true;
        const body = el("div", "");
        body.appendChild(el("h2", "acct-lib-title", course.title || ""));
        const bits = [];
        if (course.lessonCount != null) bits.push(`${course.lessonCount} ${t("lessons")}`);
        const progress = row.progress;
        if (progress && progress.eligibleLessonCount > 0) {
          bits.push(
            `${progress.completedLessonCount}/${progress.eligibleLessonCount} · ${formatPercent(progress.percentComplete) || t("progressNotStarted")}`,
          );
        }
        if (bits.length) body.appendChild(el("p", "acct-lib-meta", bits.join(" · ")));
        if (row.learningAccessAvailable) {
          const href = `lesson.html?course=${encodeURIComponent(course.slug || "")}`;
          const cta = el("a", "btn", t("continueWatching"));
          const lessonId = progress && progress.continueWatching && progress.continueWatching.lessonId;
          cta.href = lessonId ? `${href}&lesson=${encodeURIComponent(String(lessonId))}` : href;
          body.appendChild(cta);
        }
        card.append(img, body);
        list.appendChild(card);
      });
    } catch (err) {
      setStatus(status, err.status === 401 ? t("librarySignIn") : t("libraryError"), true);
    }
  }

  async function loadMemberOrders() {
    const list = document.querySelector("[data-acct-orders-list]");
    const status = document.querySelector("[data-acct-orders-status]");
    if (!list) return;
    setStatus(status, t("orderLoading"), false);
    try {
      const data = await api.getOrders();
      const orders = data.orders || [];
      list.textContent = "";
      if (!orders.length) {
        setStatus(status, t("ordersEmpty"), false);
        return;
      }
      setStatus(status, "", false);
      orders.forEach((order) => {
        const row = el("div", "acct-order");
        const when = formatOrderDate(order.createdAt);
        const title = (order.course && order.course.title) || order.orderReference || "";
        const amount = formatOrderAmount(order);
        const pay = order.paymentStatus || order.orderStatus || "";
        if (when) row.appendChild(el("div", "", when));
        if (title) row.appendChild(el("strong", "", title));
        if (amount) row.appendChild(el("div", "", amount));
        if (pay) row.appendChild(el("div", "", pay));
        list.appendChild(row);
      });
    } catch (err) {
      setStatus(status, err.status === 401 ? t("librarySignIn") : t("network"), true);
    }
  }

  function lessonProgressGlyph(status) {
    if (status === "completed") return "✓";
    if (status === "in_progress") return "▶";
    return "⌑";
  }

  function buildLessonActionButton(label, iconPathD) {
    const btn = el("button", "btn outline btn-lesson-action");
    btn.type = "button";
    btn.appendChild(el("span", "btn-lesson-action__label", label));
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("class", "btn-lesson-action__ico");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    icon.setAttribute("focusable", "false");
    icon.setAttribute("fill", "none");
    icon.setAttribute("stroke", "currentColor");
    icon.setAttribute("stroke-width", "1.75");
    icon.setAttribute("stroke-linecap", "round");
    icon.setAttribute("stroke-linejoin", "round");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", iconPathD);
    icon.appendChild(path);
    btn.appendChild(icon);
    return btn;
  }

  function formatPercent(value) {
    if (value == null || !Number.isFinite(value)) return "";
    return `${value}%`;
  }

  const LIB_PROGRESS_CACHE_PREFIX = "seham.libProgress.";

  function readLibProgressCache(slug) {
    if (!slug) return null;
    try {
      const raw = sessionStorage.getItem(LIB_PROGRESS_CACHE_PREFIX + slug);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function writeLibProgressCache(slug, slice) {
    if (!slug || !slice) return;
    try {
      sessionStorage.setItem(
        LIB_PROGRESS_CACHE_PREFIX + slug,
        JSON.stringify({ ...slice, cachedAt: Date.now() }),
      );
    } catch {
      /* quota */
    }
  }

  function mergeLibProgressIntoOwned(owned) {
    if (!owned || !owned.length) return owned;
    return owned.map((row) => {
      const slug = row.course && row.course.slug;
      if (!slug) return row;
      const cached = readLibProgressCache(slug);
      if (!cached) return row;
      const api = row.progress || {};
      const apiDone = api.completedLessonCount || 0;
      const cachedDone = cached.completedLessonCount || 0;
      if (cachedDone <= apiDone && typeof api.percentComplete === "number") return row;
      return {
        ...row,
        progress: {
          ...api,
          completedLessonCount: Math.max(apiDone, cachedDone),
          eligibleLessonCount: api.eligibleLessonCount || cached.eligibleLessonCount || 0,
          percentComplete:
            cachedDone > apiDone && typeof cached.percentComplete === "number"
              ? cached.percentComplete
              : api.percentComplete,
          continueWatching: api.continueWatching || cached.continueWatching || null,
          lastWatchedLesson: api.lastWatchedLesson || cached.lastWatchedLesson || null,
        },
      };
    });
  }

  function formatDuration(seconds) {
    if (!seconds || seconds <= 0) return "";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
  }

  function entitlementAccessMessage(err) {
    if (err && err.code === "enrollment_inactive") return t("courseAccessExpired");
    if (err && err.status === 403) return t("accessDenied");
    return t("network");
  }

  function accessLabel(status) {
    if (status === "expired") return t("expired");
    if (status === "revoked") return t("revoked");
    if (status === "scheduled") return t("scheduled");
    if (status === "active") return t("active");
    return "";
  }

  function formatAccessDate(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    if (date.getFullYear() > 2035) return "";
    const locale = document.documentElement.lang === "en" ? "en" : "ar";
    return date.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
  }

  function courseMonogram(course) {
    const title = String((course && course.title) || "").trim();
    if (!title) return "SL";
    const words = title.split(/\s+/).filter(Boolean);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return title.slice(0, 2).toUpperCase();
  }

  const LIBRARY_COVER_FALLBACK = {
    "bachata-lady-style": "img/course/course-hero-burgundy.png",
  };

  function studioAssetPath(relativePath) {
    const clean = String(relativePath || "").replace(/^\//, "");
    if (!clean) return "";
    if (/^https?:\/\//i.test(clean)) return clean;
    const inEn = /(?:^|\/)en(?:\/|$)/i.test(window.location.pathname);
    return inEn ? `../${clean}` : clean;
  }

  function courseCoverUrl(course) {
    if (!course) return "";
    const cover = course.coverImage;
    if (cover && cover.url) {
      const url = String(cover.url);
      if (/^https?:\/\//i.test(url)) return url;
      if (url.startsWith("/")) return url;
      return studioAssetPath(url);
    }
    const slug = String(course.slug || "").toLowerCase();
    if (slug && LIBRARY_COVER_FALLBACK[slug]) return studioAssetPath(LIBRARY_COVER_FALLBACK[slug]);
    return "";
  }

  function meaningfulProgress(progress) {
    if (!progress) return false;
    if (progress.continueWatching && progress.continueWatching.title) return true;
    if (progress.lastWatchedLesson && progress.lastWatchedLesson.title) return true;
    return typeof progress.percentComplete === "number" && progress.percentComplete > 0;
  }

  function setCollectionClass(list, count) {
    if (!list) return;
    list.classList.toggle("is-single", count <= 1);
    list.classList.toggle("is-pair", count === 2);
    list.classList.toggle("is-grid", count >= 3);
  }

  function paintCover(node, course) {
    const img = node.querySelector(
      ".library-card-media img, .mlib-media img, [data-mlib-resume-img]",
    );
    const fallback = node.querySelector(".mlib-media-fallback, [data-mlib-resume-fallback]");
    const coverUrl = courseCoverUrl(course);
    const coverAlt =
      (course && course.coverImage && course.coverImage.alt) || (course && course.title) || "";
    const branded =
      node.classList.contains("is-locked") ||
      node.classList.contains("is-owned") ||
      node.hasAttribute("data-mlib-continue") ||
      Boolean(node.closest("[data-mlib-continue]"));
    if (img && coverUrl) {
      img.hidden = false;
      img.src = coverUrl;
      img.alt = coverAlt;
      img.loading = node.closest("[data-mlib-continue]") ? "eager" : "lazy";
      img.decoding = "async";
      if (fallback) fallback.hidden = true;
      return;
    }
    if (img) {
      img.hidden = true;
      img.removeAttribute("src");
    }
    if (fallback && branded) {
      fallback.hidden = false;
      fallback.textContent = courseMonogram(course);
      fallback.setAttribute("aria-hidden", "true");
    } else if (fallback) {
      fallback.hidden = true;
    }
  }

  function paintGreeting(student) {
    const guest = document.querySelector("[data-mlib-guest]");
    const greet = document.querySelector("[data-mlib-greet]");
    if (!student) {
      if (guest) guest.hidden = false;
      if (greet) greet.hidden = true;
      return;
    }
    if (guest) guest.hidden = true;
    const name = studentNames(student).first;
    if (greet) {
      if (!name) {
        greet.hidden = true;
        greet.textContent = "";
        return;
      }
      greet.hidden = false;
      greet.textContent = isEnLocale() ? `Welcome, ${name}` : `أهلاً بكِ، ${name}`;
    }
  }

  function paintResume(row, options) {
    const section = document.querySelector("[data-mlib-continue]");
    if (!section) return;
    const allowWelcome = Boolean(options && options.allowWelcome);
    if (!row || !row.learningAccessAvailable) {
      section.hidden = true;
      return;
    }
    const progress = row.progress || {};
    if (!allowWelcome && !meaningfulProgress(progress)) {
      section.hidden = true;
      return;
    }
    const course = row.course || {};
    const lesson =
      (progress.continueWatching && progress.continueWatching.title) ||
      (progress.lastWatchedLesson && progress.lastWatchedLesson.title) ||
      (allowWelcome && course.tagline) ||
      (allowWelcome && course.subtitle) ||
      "";
    const courseEl = section.querySelector("[data-mlib-resume-course]");
    const lessonEl = section.querySelector("[data-mlib-resume-lesson]");
    const meter = section.querySelector("[data-mlib-resume-meter]");
    const bar = section.querySelector("[data-mlib-resume-bar]");
    const label = section.querySelector("[data-mlib-resume-label]");
    const cta = section.querySelector("[data-mlib-resume-cta]");
    if (courseEl) courseEl.textContent = course.title || "";
    if (lessonEl) {
      lessonEl.hidden = !lesson;
      lessonEl.textContent = lesson;
    }
      const cached = course.slug ? readLibProgressCache(course.slug) : null;
      const percent =
        typeof progress.percentComplete === "number" && Number.isFinite(progress.percentComplete)
          ? progress.percentComplete
          : cached && typeof cached.percentComplete === "number"
            ? cached.percentComplete
            : progress.percentComplete;
      const completedForLabel =
        (progress.completedLessonCount || 0) > 0
          ? progress.completedLessonCount
          : cached && cached.completedLessonCount
            ? cached.completedLessonCount
            : progress.completedLessonCount || 0;
      const hasPercent = typeof percent === "number" && Number.isFinite(percent);
    if (meter) meter.hidden = !hasPercent;
    if (bar && hasPercent) bar.style.setProperty("--p", `${Math.max(0, Math.min(100, percent))}%`);
    if (label) {
      const totalLessons =
        progress.eligibleLessonCount > 0
          ? progress.eligibleLessonCount
          : typeof course.lessonCount === "number"
            ? course.lessonCount
            : 0;
      const completed = completedForLabel || 0;
      label.hidden = !(hasPercent || totalLessons > 0);
      const count = totalLessons > 0 ? `${completed}/${totalLessons} ${t("lessons")}` : "";
      const pct = hasPercent
        ? `${formatPercent(percent)} ${t("percentComplete")}`
        : allowWelcome && totalLessons && completed === 0
          ? `0% ${t("percentComplete")}`
          : "";
      label.textContent = [pct, count].filter(Boolean).join(" · ");
    }
    if (meter && allowWelcome && !hasPercent) {
      meter.hidden = false;
      if (bar) bar.style.setProperty("--p", "0%");
    }
    if (cta) {
      const lessonId = progress.continueWatching && progress.continueWatching.lessonId;
      const href = `lesson.html?course=${encodeURIComponent(course.slug || "")}`;
      cta.href = lessonId ? `${href}&lesson=${encodeURIComponent(String(lessonId))}` : href;
      cta.textContent = t("continueWatching");
    }
    paintCover(section, course);
    section.hidden = false;
  }

  function paintOwnedLead(count) {
    const lead = document.querySelector("[data-mlib-owned-lead]");
    if (!lead) return;
    if (!count) {
      lead.hidden = true;
      lead.textContent = "";
      return;
    }
    lead.hidden = false;
    lead.textContent = isEnLocale()
      ? count === 1
        ? "1 course in your collection"
        : `${count} courses in your collection`
      : count === 1
        ? "دورة واحدة في مجموعتك"
        : `${count} دورات في مجموعتك`;
  }

  function paintOwned(grid, owned, options) {
    const section = document.querySelector("[data-mlib-owned]");
    if (!grid) return;
    const skipSlug = options && options.skipSlug ? String(options.skipSlug) : "";
    const rows = skipSlug
      ? owned.filter((row) => String((row.course && row.course.slug) || "") !== skipSlug)
      : owned;
    const templateRoot = document.getElementById("mlib-owned-template");
    const templateCard =
      (templateRoot && templateRoot.content.querySelector(".library-card")) ||
      grid.querySelector(".library-card");
    grid.textContent = "";
    if (!rows.length) {
      paintOwnedLead(0);
      if (section) section.hidden = true;
      return;
    }
    if (section) section.hidden = false;
    paintOwnedLead(rows.length);
    setCollectionClass(grid, rows.length);
    rows.forEach((row) => {
      const course = row.course || {};
      const clone = templateCard
        ? templateCard.cloneNode(true)
        : el("article", "library-card featured is-owned");
      clone.classList.add("is-owned");
      clone.classList.toggle("is-expired", row.effectiveStatus === "expired");
      clone.classList.toggle("is-revoked", row.effectiveStatus === "revoked");
      clone.classList.toggle("is-scheduled", row.effectiveStatus === "scheduled");
      const title = clone.querySelector(".library-card-title");
      if (title) title.textContent = course.title || "";
      const desc = clone.querySelector(".library-card-desc, .mlib-desc");
      if (desc) {
        const text = String(course.shortDescription || "").trim();
        desc.hidden = !text;
        desc.textContent = text;
      }
      const badge = clone.querySelector(".library-card-badge");
      if (badge) {
        const statusLabel = accessLabel(row.effectiveStatus);
        if (statusLabel && row.effectiveStatus !== "active") {
          badge.hidden = false;
          badge.textContent = statusLabel;
        } else {
          badge.hidden = true;
          badge.textContent = "";
        }
      }
      const meta = clone.querySelector(".library-card-meta");
      if (meta) {
        meta.textContent = "";
        if (course.lessonCount != null) meta.appendChild(el("li", "", `${course.lessonCount} ${t("lessons")}`));
        const hours = formatHours(course);
        if (hours) meta.appendChild(el("li", "", `${hours} ${t("hours")}`));
        const months = accessMonths(course);
        if (months) meta.appendChild(el("li", "", `${months} ${t("monthsAccess")}`));
        const when = formatAccessDate(row.expiresAt);
        if (when) {
          const expiryLabel = row.effectiveStatus === "expired" ? t("expiredOn") : t("accessExpires");
          meta.appendChild(el("li", "", `${expiryLabel} ${when}`));
        }
      }
      const progress = row.progress;
      const cardMeter = clone.querySelector(".library-card-meter");
      const cardBar = clone.querySelector(".library-card-meter-bar");
      if (cardMeter && cardBar) {
        const pct = progress && progress.percentComplete;
        const hasPct = typeof pct === "number" && Number.isFinite(pct);
        if (row.learningAccessAvailable && (hasPct || course.lessonCount)) {
          cardMeter.hidden = false;
          cardBar.style.setProperty("--p", `${Math.max(0, Math.min(100, hasPct ? pct : 0))}%`);
        } else {
          cardMeter.hidden = true;
        }
      }
      const lessonHref = `lesson.html?course=${encodeURIComponent(course.slug || "")}`;
      const learn = clone.querySelector(".course-cta:not(.course-cta--cart)");
      if (learn) {
        if (row.learningAccessAvailable && progress && progress.continueWatching) {
          learn.href = `${lessonHref}&lesson=${encodeURIComponent(String(progress.continueWatching.lessonId))}`;
          learn.textContent = t("continueWatching");
        } else {
          learn.href = lessonHref;
        }
        learn.hidden = !row.learningAccessAvailable;
      }
      const cart = clone.querySelector(".course-cta--cart");
      if (cart) cart.hidden = Boolean(row.learningAccessAvailable);
      const progressTotal =
        progress && progress.eligibleLessonCount > 0
          ? progress.eligibleLessonCount
          : typeof course.lessonCount === "number"
            ? course.lessonCount
            : 0;
      if (meta && progress && row.learningAccessAvailable && progressTotal > 0) {
        const done = progress.completedLessonCount || 0;
        const pctLabel =
          typeof progress.percentComplete === "number" && Number.isFinite(progress.percentComplete)
            ? formatPercent(progress.percentComplete)
            : t("progressNotStarted");
        const line = el(
          "li",
          "",
          `${pctLabel} ${t("percentComplete")} · ${done}/${progressTotal} ${t("lessons")}`,
        );
        line.dataset.progressLine = "1";
        meta.appendChild(line);
      }
      paintCover(clone, course);
      grid.appendChild(clone);
    });
  }

  function paintDiscover(courses, ownedSlugs) {
    const section = document.querySelector("[data-mlib-discover]");
    const list = document.querySelector("[data-mlib-discover-list]");
    if (!section || !list || !courses) return;
    const seed = list.querySelector(".mlib-feature");
    if (!seed) return;
    const stamp = seed.cloneNode(true);
    const published = courses.filter((course) => course.status === "published" && !ownedSlugs.has(course.slug));
    list.textContent = "";
    if (!published.length) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    published.forEach((course) => {
      const node = stamp.cloneNode(true);
      const title = node.querySelector(".mlib-feature-title");
      if (title) title.textContent = course.title || "";
      const desc = node.querySelector(".mlib-feature-desc");
      if (desc) {
        if (course.shortDescription) desc.textContent = course.shortDescription;
        else desc.hidden = true;
      }
      const kicker = node.querySelector(".mlib-feature-kicker");
      if (kicker) kicker.textContent = t("availableNow");
      const lessons = node.querySelector('[data-fact="lessons"]');
      const hours = node.querySelector('[data-fact="hours"]');
      const access = node.querySelector('[data-fact="access"]');
      if (lessons) {
        lessons.hidden = course.lessonCount == null;
        if (course.lessonCount != null) lessons.textContent = `${course.lessonCount} ${t("lessons")}`;
      }
      const hourValue = formatHours(course);
      if (hours) {
        hours.hidden = !hourValue;
        if (hourValue) hours.textContent = `${hourValue} ${t("hours")}`;
      }
      const months = accessMonths(course);
      if (access) {
        access.hidden = !months;
        if (months) access.textContent = `${months} ${t("monthsAccess")}`;
      }
      const ils = (course.displayPrices || []).find((price) => price.currency === "ILS");
      const usd = (course.displayPrices || []).find((price) => price.currency === "USD");
      const priceIls = node.querySelector('[data-price="ILS"]');
      const priceUsd = node.querySelector('[data-price="USD"]');
      const priceWrap = node.querySelector(".mlib-price");
      if (priceIls) {
        priceIls.hidden = !ils;
        priceIls.textContent = ils ? ils.displayAmount : "";
      }
      if (priceUsd) {
        priceUsd.hidden = !usd;
        priceUsd.textContent = usd ? usd.displayAmount : "";
      }
      if (priceWrap) priceWrap.hidden = !ils && !usd;
      const primary = node.querySelector(".mlib-feature-primary");
      if (primary) primary.href = courseDetailHref(course.slug);
      if (course.coverImage && course.coverImage.url) {
        paintCover(node, course);
      } else {
        const img = node.querySelector(".mlib-media img");
        const fallback = node.querySelector(".mlib-media-fallback");
        if (img) {
          img.hidden = true;
          img.removeAttribute("src");
        }
        if (fallback) {
          fallback.hidden = false;
          fallback.textContent = course.title || "";
        }
      }
      list.appendChild(node);
    });
  }

  function paintSoon(courses) {
    const section = document.querySelector("[data-mlib-soon-section]");
    const comingGrid = document.querySelector("[data-academy-library-soon]");
    if (!comingGrid || !courses) return;
    const seed = comingGrid.querySelector(".library-card.is-locked");
    const stamp = seed ? seed.cloneNode(true) : null;
    const soon = courses.filter((course) => course.status === "coming_soon");
    comingGrid.textContent = "";
    if (!soon.length) {
      if (section) section.hidden = true;
      return;
    }
    if (section) section.hidden = false;
    setCollectionClass(comingGrid, soon.length);
    soon.forEach((course) => {
      const node = stamp ? stamp.cloneNode(true) : el("article", "mlib-soon library-card is-locked");
      const title = node.querySelector(".library-card-title");
      if (title) title.textContent = course.title || "";
      const badge = node.querySelector(".library-card-badge");
      if (badge) badge.textContent = t("comingSoon");
      const mark = node.querySelector(".mlib-soon-mark");
      if (mark) mark.textContent = t("comingSoon");
      const meta = node.querySelector(".library-card-meta");
      if (meta) {
        meta.textContent = "";
        meta.appendChild(el("li", "", t("enrollNotOpen")));
      }
      paintCover(node, course);
      comingGrid.appendChild(node);
    });
  }

  async function hydrateLibrary() {
    const grid = document.querySelector("[data-academy-library-owned]");
    const status = document.querySelector("[data-academy-library-status]");
    const resume = document.querySelector("[data-mlib-continue]");
    const ownedSection = document.querySelector("[data-mlib-owned]");
    const empty = document.querySelector("[data-mlib-empty]");
    if (!grid) return;

    document.body.classList.add("is-library-pending");
    setStatus(status, "", false);
    if (resume) resume.hidden = true;
    if (ownedSection) ownedSection.hidden = true;
    if (empty) empty.hidden = true;

    let student = navStudent;
    if (!student) {
      try {
        const me = await api.getMe();
        student = me.student;
        applySessionStudent(student);
      } catch {
        student = null;
        applySessionStudent(null);
      }
    }
    paintGreeting(student);

    if (!student) {
      document.body.classList.remove("is-library-pending");
      document.body.classList.add("is-library-guest");
      setStatus(status, "", false);
      promptSignIn({ nextPath: librarySitePath() });
      return;
    }

    try {
      const data = await api.getLibrary();
      const owned = mergeLibProgressIntoOwned(data.library || []);
      setStatus(status, "", false);
      if (!owned.length) {
        if (empty) empty.hidden = false;
      } else {
        if (empty) empty.hidden = true;
        const progressRow =
          owned.find((row) => row.learningAccessAvailable && row.progress && row.progress.continueWatching) ||
          owned.find((row) => row.learningAccessAvailable && meaningfulProgress(row.progress));
        const singleRow = owned.length === 1 && owned[0].learningAccessAvailable ? owned[0] : null;
        const spotlightRow = progressRow || singleRow;
        const allowWelcome = Boolean(spotlightRow && !progressRow && singleRow);
        paintResume(spotlightRow, { allowWelcome });
        const skipSlug =
          spotlightRow && spotlightRow.course && spotlightRow.course.slug
            ? String(spotlightRow.course.slug)
            : "";
        const hideSpotlightDuplicate = Boolean(skipSlug && (progressRow || allowWelcome));
        paintOwned(grid, owned, { skipSlug: hideSpotlightDuplicate ? skipSlug : "" });
      }
    } catch (err) {
      if (err.status === 401) {
        paintGreeting(null);
        promptSignIn({ nextPath: librarySitePath() });
      } else {
        setStatus(status, t("libraryError"), true);
      }
    } finally {
      document.body.classList.remove("is-library-pending");
    }
  }

  async function paintEntitledCourseSyllabus(slug) {
    if (!document.querySelector("[data-academy-course-syllabus]")) return;
    try {
      const data = await api.resolveSyllabus(slug);
      const lessons = data.lessons || [];
      if (!lessons.length) return;
      document.querySelectorAll("[data-academy-course-syllabus]").forEach((list) => {
        if (!(list instanceof HTMLElement) || list.dataset.academySyllabusStatic === "1") return;
        list.textContent = "";
        lessons.forEach((lesson, idx) => {
          const li = el("li", "");
          const num = el("span", "sl-num", String(lesson.sortOrder || idx + 1).padStart(2, "0"));
          const body = el("div", "");
          body.append(el("strong", "", lesson.title || ""));
          if (lesson.description) body.append(el("em", "", lesson.description));
          li.append(num, body);
          list.appendChild(li);
        });
      });
    } catch {
      /* static marketing fallback */
    }
  }

  async function hydrateCatalogCourse() {
    const slug = courseSlug();
    const status = document.querySelector("[data-academy-catalog-status]");
    try {
      const { course } = await api.getCourse(slug);
      const priceEls = document.querySelectorAll("[data-academy-price]");
      priceEls.forEach((node) => {
        const cur = node.dataset.academyCurrency;
        const row = (course.displayPrices || []).find((p) => p.currency === cur);
        if (row) node.textContent = row.displayAmount;
      });
      const title = document.querySelector("[data-academy-course-title]");
      if (title && course.title) title.textContent = course.title;
      setStatus(status, "", false);
    } catch (err) {
      if (status) setStatus(status, err.code === "not_found" ? "" : t("network"), err.code !== "not_found");
    }
    await paintEntitledCourseSyllabus(slug);
  }

  async function hydrateLessonStudio(options) {
    const slug = new URLSearchParams(location.search).get("course") || courseSlug();
    const status = document.querySelector("[data-academy-lesson-status]");
    const sidebar = document.querySelector(".lesson-buttons");
    const playerHost = document.querySelector("[data-academy-player]");
    const locked = document.querySelector(".locked-layer");
    let entitlement = null;
    let lessons = [];
    let courseProgress = null;
    const mediaFrame = document.querySelector(".lesson-preview-media");
    const signedIn = document.body.classList.contains("is-signed-in");
    document.body.classList.add("is-lesson-resolving");

    const endResolving = () => {
      document.body.classList.remove("is-lesson-resolving");
    };

    const beginEntitledLoading = () => {
      if (locked) locked.hidden = true;
      if (mediaFrame) mediaFrame.classList.add("is-lesson-loading");
      if (playerHost) {
        playerHost.hidden = false;
        playerHost.classList.add("is-loading");
      }
      setStatus(status, t("lessonPreparing"), false);
    };

    const showSignInGate = () => {
      if (mediaFrame) mediaFrame.classList.remove("is-lesson-loading");
      if (playerHost) {
        playerHost.classList.remove("is-loading");
        playerHost.hidden = true;
      }
      setStatus(status, "", false);
      if (locked) locked.hidden = true;
      promptSignIn({ nextPath: currentSitePath(), courseSlug: slug });
    };

    if (signedIn) beginEntitledLoading();

    const paintSidebarProgress = () => {
      const sub = document.querySelector(".lesson-sidebar p");
      if (!sub || !courseProgress) return;
      const p = courseProgress.percentComplete;
      const label =
        p == null
          ? `${courseProgress.eligibleLessonCount} ${t("lessons")}`
          : `${formatPercent(p)} ${t("percentComplete")} · ${courseProgress.completedLessonCount}/${courseProgress.eligibleLessonCount}`;
      sub.textContent = label;
    };

    const paintLessonIndicators = () => {
      if (!sidebar) return;
      sidebar.querySelectorAll(".lesson-select").forEach((btn) => {
        const id = Number(btn.dataset.lessonId);
        const status = courseProgressMap.get(id) || "not_started";
        btn.classList.toggle("is-completed", status === "completed");
        btn.classList.toggle("is-in-progress", status === "in_progress");
        const glyph = btn.querySelector("span:last-child");
        if (glyph) glyph.textContent = lessonProgressGlyph(status);
      });
    };

    const paintPublicSyllabus = async () => {
      try {
        const data = await api.resolveSyllabus(slug);
        lessons = data.lessons || data.syllabus || [];
      } catch {
        return;
      }
      if (!sidebar || !lessons.length) return;
      sidebar.textContent = "";
      lessons.forEach((lesson, idx) => {
        const btn = el("button", "lesson-select");
        btn.type = "button";
        btn.dataset.lessonId = String(lesson.id);
        btn.setAttribute("aria-pressed", idx === 0 ? "true" : "false");
        btn.append(el("span", "", String(lesson.sortOrder || idx + 1).padStart(2, "0")));
        btn.append(el("span", "", lesson.title || ""));
        btn.append(el("span", "", "⌑"));
        btn.addEventListener("click", () => selectLesson(lesson.id, btn));
        sidebar.appendChild(btn);
      });
      if (lessons[0]) selectLesson(lessons[0].id, sidebar.querySelector(".lesson-select"));
    };

    const applyLessonCopy = (lessonId) => {
      const meta = lessons.find((l) => l.id === lessonId);
      if (!meta) return;
      const num = document.querySelector("#lesson-number");
      const title = document.querySelector("#lesson-title");
      const desc = document.querySelector("#lesson-description");
      if (num) num.textContent = String(meta.sortOrder || "").padStart(2, "0");
      if (title) title.textContent = meta.title || "";
      if (desc) desc.textContent = meta.description || "";
    };

    const pickInitialLessonId = (list) => {
      const param = new URLSearchParams(location.search).get("lesson");
      const fromUrl = param ? Number(param) : null;
      if (fromUrl && list.some((l) => l.id === fromUrl)) return fromUrl;
      return list[0] ? list[0].id : null;
    };

    const selectLesson = async (lessonId, btn) => {
      if (sidebar) {
        sidebar.querySelectorAll(".lesson-select").forEach((b) => {
          b.setAttribute("aria-pressed", String(b === btn));
        });
      }
      if (!entitlement) {
        const title = document.querySelector("#lesson-title");
        if (title && btn && btn.children[1]) title.textContent = btn.children[1].textContent;
        return;
      }
      applyLessonCopy(lessonId);
      try {
        await requestPlayback(lessonId);
      } catch (err) {
        setStatus(status, entitlementAccessMessage(err), true);
      }
    };

    const refreshAggregatedProgress = async () => {
      try {
        const detailed = await api.getCourseProgress(slug);
        if (!detailed || !detailed.progress) return;
        courseProgress = detailed.progress;
        (detailed.progress.lessons || []).forEach((row) => {
          courseProgressMap.set(row.lessonId, row.completionStatus);
        });
        writeLibProgressCache(slug, {
          completedLessonCount: detailed.progress.completedLessonCount,
          eligibleLessonCount: detailed.progress.eligibleLessonCount,
          percentComplete: detailed.progress.percentComplete,
          continueWatching: detailed.progress.continueWatching,
          lastWatchedLesson: detailed.progress.lastWatchedLesson,
        });
        paintSidebarProgress();
        paintLessonIndicators();
      } catch {
        /* keep local indicators */
      }
    };

    const onLessonProgressSaved = (lessonId, progress) => {
      if (!progress) return;
      courseProgressMap.set(lessonId, progress.completionStatus || "not_started");
      paintLessonIndicators();
      ensureRestartControl(lessonId, progress);
      ensureMarkCompleteControl(lessonId, progress);
      if (progress.completionStatus === "completed") void refreshAggregatedProgress();
    };

    const ensureMarkCompleteControl = (lessonId, progress) => {
      let bar = document.querySelector("[data-academy-lesson-mark-complete]");
      if (!bar) {
        bar = el("div", "academy-lesson-mark-complete");
        bar.dataset.academyLessonMarkComplete = "1";
        const copy = document.querySelector(".lesson-preview-copy");
        if (copy) copy.appendChild(bar);
      }
      bar.textContent = "";
      if (!progress || progress.completionStatus === "completed") {
        bar.hidden = true;
        return;
      }
      bar.hidden = false;
      const btn = buildLessonActionButton(t("markLessonComplete"), "M5 13l4 4L19 7");
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          const res = await api.putLessonProgress(lessonId, {
            clientReportedAt: new Date().toISOString(),
            markCompleted: true,
          });
          if (res && res.progress) onLessonProgressSaved(lessonId, res.progress);
        } catch {
          btn.disabled = false;
        }
      });
      bar.appendChild(btn);
    };

    const ensureRestartControl = (lessonId, progress) => {
      let bar = document.querySelector("[data-academy-lesson-restart]");
      if (!bar) {
        bar = el("div", "academy-lesson-restart");
        bar.dataset.academyLessonRestart = "1";
        const copy = document.querySelector(".lesson-preview-copy");
        if (copy) copy.appendChild(bar);
      }
      bar.textContent = "";
      if (!progress || progress.completionStatus !== "completed") {
        bar.hidden = true;
        return;
      }
      bar.hidden = false;
      const btn = buildLessonActionButton(
        t("restartLesson"),
        "M21 12a9 9 0 1 1-2.6-6.36M21 3v6h-6",
      );
      btn.addEventListener("click", async () => {
        try {
          await api.putLessonProgress(lessonId, {
            lastPositionSeconds: 0,
            watchedDeltaSeconds: 0,
            clientReportedAt: new Date().toISOString(),
            reason: "seeked",
          });
          selectLesson(lessonId, sidebar.querySelector(`[data-lesson-id="${lessonId}"]`));
        } catch {
          /* ignore */
        }
      });
      bar.appendChild(btn);
    };

    const requestPlayback = async (lessonId) => {
      if (!playerHost) return;
      if (activeLessonPlayer) {
        activeLessonPlayer.destroy();
        activeLessonPlayer = null;
      }
      playerHost.textContent = "";
      playerHost.classList.add("is-loading");
      playerHost.hidden = false;
      if (locked) locked.hidden = true;
      if (mediaFrame) mediaFrame.classList.add("is-lesson-loading");
      setStatus(status, t("lessonPreparing"), false);
      let lessonProgress = null;
      try {
        const [prog, data] = await Promise.all([
          api.getLessonProgress(lessonId).catch(() => null),
          api.getPlayback(lessonId),
        ]);
        if (prog && prog.progress) {
          lessonProgress = prog.progress;
          ensureRestartControl(lessonId, lessonProgress);
          ensureMarkCompleteControl(lessonId, lessonProgress);
        }
        let frameRevealed = false;
        const revealFrame = () => {
          if (frameRevealed) return;
          frameRevealed = true;
          playerHost.classList.remove("is-loading");
          if (mediaFrame) mediaFrame.classList.remove("is-lesson-loading");
          setStatus(status, "", false);
        };
        const PlayerCtor = window.SehamLessonPlayer;
        if (PlayerCtor) {
          activeLessonPlayer = new PlayerCtor(playerHost, {
            lessonId,
            api,
            initialProgress: lessonProgress,
            onStatus: () => {},
            onProgress: (saved) => onLessonProgressSaved(lessonId, saved),
          });
          activeLessonPlayer.mount(data.embedUrl, { onFrameLoad: revealFrame });
          window.setTimeout(revealFrame, 12000);
        } else {
          const iframe = document.createElement("iframe");
          iframe.src = data.embedUrl;
          iframe.loading = "eager";
          iframe.allow =
            "accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;";
          iframe.allowFullscreen = true;
          iframe.addEventListener("load", revealFrame, { once: true });
          playerHost.appendChild(iframe);
          window.setTimeout(revealFrame, 12000);
        }
      } catch (err) {
        playerHost.classList.remove("is-loading");
        if (mediaFrame) mediaFrame.classList.remove("is-lesson-loading");
        playerHost.hidden = true;
        if (locked) locked.hidden = true;
        if (err.code === "bunny_unavailable" || err.code === "video_unconfigured") {
          setStatus(status, t("bunnyUnavailable"), false);
        } else if (err.status === 403) {
          setStatus(status, entitlementAccessMessage(err), true);
        } else if (err.status === 401) {
          setStatus(status, "", false);
          showSignInGate();
        } else {
          setStatus(status, t("playbackUnavailable"), true);
        }
      }
    };

    if (!signedIn) {
      await paintPublicSyllabus();
      endResolving();
      showSignInGate();
      return;
    }

    try {
      const boot = options && options.courseBoot;
      const mine = boot ? await boot : await api.getMyCourse(slug);
      entitlement = mine;
      endResolving();
      courseProgressMap = new Map();
      (mine.lessons || []).forEach((lesson) => {
        courseProgressMap.set(lesson.id, lesson.completionStatus || "not_started");
      });
      if (mine.courseProgress) {
        courseProgress = mine.courseProgress;
        writeLibProgressCache(slug, mine.courseProgress);
        paintSidebarProgress();
      }
      if (locked) locked.hidden = true;
      const lessonHead = document.querySelector(".lesson-head");
      if (lessonHead) {
        const eyebrow = lessonHead.querySelector(".eyebrow");
        const lead = lessonHead.querySelector("p:not(.eyebrow)");
        if (eyebrow) eyebrow.textContent = isEnLocale() ? "My library / Your course" : "مكتبتي / كورسك";
        if (lead) {
          lead.textContent = isEnLocale()
            ? "Your course is open. Watch the lessons from this page."
            : "الكورس مفتوح. يمكن مشاهدة الدروس من هذه الصفحة.";
        }
      }
      const head = document.querySelector(".lesson-sidebar h2");
      if (head && mine.course) head.textContent = mine.course.title || head.textContent;
      lessons = mine.lessons || lessons;

      const pick = pickInitialLessonId(lessons);
      if (pick) {
        applyLessonCopy(pick);
        void requestPlayback(pick);
      }

      void api
        .getCourseProgress(slug)
        .then((detailed) => {
          if (!detailed || !detailed.progress) return;
          courseProgress = detailed.progress;
          writeLibProgressCache(slug, detailed.progress);
          (detailed.progress.lessons || []).forEach((row) => {
            courseProgressMap.set(row.lessonId, row.completionStatus);
          });
          paintSidebarProgress();
          paintLessonIndicators();
        })
        .catch(() => {});

      if (sidebar && lessons.length) {
        const activeId = pick || lessons[0].id;
        sidebar.textContent = "";
        lessons.forEach((lesson, idx) => {
          const btn = el("button", "lesson-select");
          btn.type = "button";
          btn.dataset.lessonId = String(lesson.id);
          btn.setAttribute("aria-pressed", lesson.id === activeId ? "true" : "false");
          btn.append(el("span", "", String(lesson.sortOrder || idx + 1).padStart(2, "0")));
          btn.append(el("span", "", lesson.title || ""));
          btn.append(
            el("span", "", lessonProgressGlyph(courseProgressMap.get(lesson.id) || "not_started")),
          );
          btn.addEventListener("click", () => selectLesson(lesson.id, btn));
          sidebar.appendChild(btn);
        });
        paintLessonIndicators();
      }
    } catch (err) {
      endResolving();
      if (mediaFrame) mediaFrame.classList.remove("is-lesson-loading");
      if (playerHost) {
        playerHost.classList.remove("is-loading");
        playerHost.hidden = true;
      }
      await paintPublicSyllabus();
      if (err.status === 403) {
        setStatus(status, entitlementAccessMessage(err), true);
        if (locked) locked.hidden = true;
      } else if (err.status === 401) {
        setStatus(status, t("sessionExpired"), true);
        showSignInGate();
      } else {
        setStatus(status, t("network"), true);
        showSignInGate();
      }
    }
  }

  const CHECKOUT_UI_STATE_KEY = "seham-checkout-ui-state";

  function readCheckoutUiState() {
    try {
      const raw = sessionStorage.getItem(CHECKOUT_UI_STATE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function persistCheckoutUiState() {
    try {
      const picked = document.querySelector('input[name="currency"]:checked');
      const promoInput = document.querySelector("[data-academy-promo-code]");
      const payload = {
        currency: picked ? picked.value : "ILS",
        promoCode: promoInput && promoInput.value ? String(promoInput.value).trim() : "",
        courseSlug: courseSlug(),
      };
      sessionStorage.setItem(CHECKOUT_UI_STATE_KEY, JSON.stringify(payload));
    } catch {
      /* ignore */
    }
  }

  function checkoutLocaleSwitchHref() {
    const search = window.location.search || "";
    let hash = window.location.hash || "";
    try {
      if (!hash && sessionStorage.getItem("seham-checkout-preview") === "1") hash = "#preview";
    } catch {
      /* ignore */
    }
    if (isEnLocale()) {
      return `../checkout${search}${hash}`;
    }
    return `en/checkout${search}${hash}`;
  }

  function restoreCheckoutUiState(options) {
    const opts = options || {};
    const st = readCheckoutUiState();
    if (st.currency) {
      const radio = document.querySelector(`input[name="currency"][value="${st.currency}"]`);
      if (radio) radio.checked = true;
    }
    if (st.promoCode) {
      const promoInput = document.querySelector("[data-academy-promo-code]");
      if (promoInput) promoInput.value = st.promoCode;
    }
    if (opts.repaintPricing && checkoutCatalogCourse) {
      const picked = document.querySelector('input[name="currency"]:checked');
      const cur = picked ? picked.value : "ILS";
      paintCheckoutCatalogPricing(checkoutCatalogCourse, cur);
    }
  }

  function bindCheckoutLanguageSwitch() {
    const link = document.querySelector("[data-academy-checkout-locale]");
    if (!link || link.dataset.academyLocaleBound === "1" || link.dataset.checkoutLocaleInline === "1") {
      return;
    }
    link.dataset.academyLocaleBound = "1";
    link.setAttribute("href", checkoutLocaleSwitchHref());
    link.addEventListener("click", (ev) => {
      ev.preventDefault();
      persistCheckoutUiState();
      window.location.assign(checkoutLocaleSwitchHref());
    });
  }

  function bindCheckoutBackNavigation() {
    const back = document.querySelector("[data-academy-checkout-back]");
    if (!back || back.dataset.academyBackBound === "1") return;
    back.dataset.academyBackBound = "1";
    const coursePage = isEnLocale() ? "online-course.html" : "online-course.html";
    back.addEventListener("click", () => {
      let sameOriginReferrer = false;
      try {
        sameOriginReferrer =
          Boolean(document.referrer) && new URL(document.referrer).origin === window.location.origin;
      } catch {
        sameOriginReferrer = false;
      }
      if (sameOriginReferrer) {
        window.history.back();
        return;
      }
      window.location.assign(coursePage);
    });
  }

  async function hydrateCheckout() {
    const slug = courseSlug();
    const status = document.querySelector("[data-academy-checkout-status]");
    const price = document.querySelector("#order-price");
    const submit = document.querySelector("[data-academy-checkout-submit]");
    if (!document.body.classList.contains("is-auth-ready")) return;

    const paymentReturn = consumePaymentReturnParams();
    await resolvePaymentReturnStatus(paymentReturn, status, submit);

    try {
      const me = await api.getMe();
      paintCheckoutCustomer(me && me.student ? me.student : null);
    } catch {
      paintCheckoutCustomer(null);
    }

    try {
      const { course } = await api.getCourse(slug);
      checkoutCatalogCourse = course;
      const updatePrice = () => {
        const picked = document.querySelector('input[name="currency"]:checked');
        const cur = picked ? picked.value : "ILS";
        paintCheckoutCatalogPricing(course, cur);
      };
      document.querySelectorAll('input[name="currency"]').forEach((x) => {
        x.addEventListener("change", () => {
          persistCheckoutUiState();
          resetOrderPricingDisplay();
        });
      });
      restoreCheckoutUiState({ repaintPricing: true });
      updatePrice();
      const promoInput = document.querySelector("[data-academy-promo-code]");
      if (promoInput) {
        promoInput.addEventListener("change", persistCheckoutUiState);
        promoInput.addEventListener("blur", persistCheckoutUiState);
      }
      if (course.status === "coming_soon") {
        if (submit) {
          submit.disabled = true;
          submit.setAttribute("aria-disabled", "true");
        }
        setStatus(status, t("commerceNotReady"), false);
      }
    } catch {
      const subRow = document.querySelector("[data-academy-order-subtotal-row]");
      const subEl = document.querySelector("#order-subtotal");
      if (subRow && subEl && price && price.textContent && !subEl.textContent.trim()) {
        subRow.hidden = false;
        subEl.textContent = price.textContent.trim();
      }
    }
    const retryPayment = document.querySelector("[data-academy-payment-retry]");
    const resumeCheckout = () => {
      resetOrderPricingDisplay();
      activeSubmit = false;
      setPaymentExperience("idle");
      if (submit) {
        submit.hidden = false;
        submit.disabled = false;
        submit.removeAttribute("aria-disabled");
      }
      setStatus(status, t("paymentRetryReady"), false);
    };
    if (retryPayment) {
      retryPayment.addEventListener("click", resumeCheckout);
    }
    const promoApply = document.querySelector("[data-academy-promo-apply]");
    if (promoApply) {
      promoApply.addEventListener("click", async () => {
        const promoInput = document.querySelector("[data-academy-promo-code]");
        const promoCode = promoInput && promoInput.value ? String(promoInput.value).trim() : "";
        if (!promoCode) {
          setStatus(
            status,
            isEnLocale() ? "Enter a promo code first." : "أدخلي رمز الخصم أولاً.",
            false,
          );
          return;
        }
        promoApply.disabled = true;
        try {
          await api.getMe();
        } catch {
          if (isCheckoutLayoutPreview()) {
            setStatus(
              status,
              isEnLocale()
                ? "Preview mode: sign in to validate promo codes."
                : "وضع المعاينة: سجّلي الدخول لتجربة رمز الخصم.",
              false,
            );
            promoApply.disabled = false;
            return;
          }
          openAuthGate({
            nextPath: isEnLocale() ? "/en/checkout.html" : "/checkout.html",
            courseSlug: slug,
          });
          promoApply.disabled = false;
          return;
        }
        const owns = await studentOwnsCourse(slug);
        if (owns) {
          await redirectToCourseLearning(slug);
          return;
        }
        const picked = document.querySelector('input[name="currency"]:checked');
        const currency = picked ? picked.value : "ILS";
        const key = `promo-quote-${slug}-${currency}-${promoCode.toLowerCase()}`;
        try {
          setStatus(status, isEnLocale() ? "Checking code…" : "جاري التحقق من الرمز…", false);
          const session = await api.checkoutSession(
            {
              courseSlug: slug,
              currency,
              returnLocale: api.locale(),
              promoCode,
            },
            key,
          );
          if (session && session.paymentSettled) {
            setStatus(status, t("promoRedeemed"), false);
            await redirectToCourseLearning(slug);
            return;
          }
          if (!session || session.checkoutAvailable === false) {
            setStatus(status, t("paymentReturnNoUrl"), true);
            resetOrderPricingDisplay();
            return;
          }
          paintOrderPricingFromSession(session, promoCode);
          persistCheckoutUiState();
          setStatus(status, "", false);
          if (status) status.hidden = true;
        } catch (err) {
          resetOrderPricingDisplay();
          const promo = mapPromoError(err);
          setStatus(status, promo || mapAuthError(err), true);
        } finally {
          promoApply.disabled = false;
        }
      });
    }
    if (submit) {
      submit.addEventListener("click", async (ev) => {
        ev.preventDefault();
        if (activeSubmit) return;
        activeSubmit = true;
        submit.disabled = true;
        submit.setAttribute("aria-disabled", "true");
        let redirectingToHyp = false;
        setStatus(status, t("checkoutCreating"), false);
        setPaymentExperience("preparing");
        let meStudent = null;
        try {
          const me = await api.getMe();
          meStudent = me && me.student ? me.student : null;
          paintCheckoutCustomer(meStudent);
        } catch {
          if (isCheckoutLayoutPreview()) {
            setStatus(
              status,
              isEnLocale()
                ? "Preview mode: sign-in is skipped; payment needs a real session."
                : "وضع المعاينة: تم تخطي تسجيل الدخول؛ الدفع الحقيقي يحتاج حساباً.",
              false,
            );
            activeSubmit = false;
            submit.disabled = false;
            submit.removeAttribute("aria-disabled");
            setPaymentExperience("idle");
            return;
          }
          openAuthGate({
            nextPath: isEnLocale() ? "/en/checkout.html" : "/checkout.html",
            courseSlug: slug,
          });
          activeSubmit = false;
          submit.disabled = false;
          submit.removeAttribute("aria-disabled");
          return;
        }
        const owns = await studentOwnsCourse(slug);
        if (owns) {
          await redirectToCourseLearning(slug);
          return;
        }
        const picked = document.querySelector('input[name="currency"]:checked');
        const currency = picked ? picked.value : "ILS";
        const promoInput = document.querySelector("[data-academy-promo-code]");
        const promoCode = promoInput && promoInput.value ? String(promoInput.value).trim() : "";
        const key = promoCode
          ? `promo-quote-${slug}-${currency}-${promoCode.toLowerCase()}`
          : `checkout-${slug}-${currency}-${Date.now()}`;
        let recoverableCheckoutError = false;
        try {
          const session = await api.checkoutSession(
            {
              courseSlug: slug,
              currency,
              returnLocale: api.locale(),
              ...(promoCode ? { promoCode } : {}),
            },
            key,
          );
          if (session && session.paymentSettled) {
            redirectingToHyp = true;
            setStatus(status, t("promoRedeemed"), false);
            await redirectToCourseLearning(slug);
            return;
          }
          const checkoutUrl = session && session.checkoutUrl;
          if (!session || session.checkoutAvailable === false || !checkoutUrl) {
            setCheckoutRecoverableError(status, t("paymentReturnNoUrl"));
            recoverableCheckoutError = true;
            return;
          }
          paintOrderPricingFromSession(session, promoCode);
          if (!redirectToHypHostedCheckout(checkoutUrl)) {
            setCheckoutRecoverableError(status, t("paymentRedirectBlocked"));
            recoverableCheckoutError = true;
            return;
          }
          redirectingToHyp = true;
          setStatus(status, t("paymentRedirecting"), false);
        } catch (err) {
          if (err.code === "payment_provider_unavailable") {
            setCheckoutRecoverableError(status, t("checkoutUnavailable"));
            recoverableCheckoutError = true;
          } else if (err.code === "already_enrolled") {
            setStatus(status, t("alreadyEnrolled"), false);
            window.setTimeout(() => {
              void redirectToCourseLearning(slug);
            }, 900);
          } else if (err.code === "pending_order_exists" || err.code === "payment_pending_confirmation") {
            setStatus(status, t("paymentPendingNoDoublePay"), false);
            setPaymentExperience("processing");
          } else if (err.code === "commerce_not_ready" || err.code === "commerce_disabled") {
            setStatus(status, t("commerceNotReady"), false);
          } else if (err.status === 401) {
            openAuthGate({
              nextPath: isEnLocale() ? "/en/checkout.html" : "/checkout.html",
              courseSlug: slug,
            });
          } else {
            const msg = mapAuthError(err);
            setStatus(status, msg, true);
            if (
              err &&
              (err.status >= 500 ||
                err.code === "network_error" ||
                err.status === 0 ||
                !err.status)
            ) {
              setCheckoutRecoverableError(status, msg);
              recoverableCheckoutError = true;
            }
          }
        } finally {
          if (!redirectingToHyp && !recoverableCheckoutError) {
            setPaymentExperience("idle");
            activeSubmit = false;
            if (submit && !submit.hidden) {
              submit.disabled = false;
              submit.removeAttribute("aria-disabled");
            }
          } else if (!redirectingToHyp) {
            activeSubmit = false;
          }
        }
      });
    }
  }

  function courseDetailHref(slug) {
    if (slug === "bachata-lady-style") return "online-course.html";
    return `online-course.html?course=${encodeURIComponent(slug)}`;
  }

  function formatPricePair(displayPrices) {
    const ils = (displayPrices || []).find((p) => p.currency === "ILS");
    const usd = (displayPrices || []).find((p) => p.currency === "USD");
    if (ils && usd) return `${ils.displayAmount} / ${usd.displayAmount}`;
    if (ils) return ils.displayAmount;
    if (usd) return usd.displayAmount;
    return "";
  }

  function formatHours(course) {
    if (course.durationCompleteness === "unknown" || course.totalDurationSeconds == null) return null;
    const h = course.totalDurationSeconds / 3600;
    return (Math.round(h * 10) / 10).toFixed(1).replace(/\.0$/, "");
  }

  function accessMonths(course) {
    const ad = course.accessDuration;
    if (ad && ad.kind === "calendar_months" && ad.value) return String(ad.value);
    return null;
  }

  function makeFact(num, label) {
    const span = el("span");
    span.append(el("b", "", num), document.createTextNode(` ${label}`));
    return span;
  }

  function paintProductEditorial(node, course, index) {
    const cap = node.querySelector(".product-caption");
    if (cap) cap.textContent = t("availableNow").toUpperCase();
    const eyebrow = node.querySelector(".product-body .eyebrow, .product-body > .eyebrow");
    if (eyebrow) eyebrow.textContent = `${t("availableNow")} · ${course.level || ""}`.replace(/ · $/, "");
    const h3 = node.querySelector(".product-body h3");
    if (h3) h3.textContent = course.title || "";
    const desc = node.querySelector(".product-body > p:not(.eyebrow)");
    if (desc && course.shortDescription) desc.textContent = course.shortDescription;
    const facts = node.querySelector(".facts");
    if (facts) {
      facts.textContent = "";
      if (course.lessonCount != null) facts.appendChild(makeFact(String(course.lessonCount), t("lessons")));
      const hours = formatHours(course);
      if (hours) facts.appendChild(makeFact(hours, t("hours")));
      const months = accessMonths(course);
      if (months) facts.appendChild(makeFact(months, t("monthsAccess")));
    }
    const priceStrong = node.querySelector(".purchase strong");
    const priceFmt = formatPricePair(course.displayPrices);
    if (priceStrong && priceFmt) {
      priceStrong.textContent = "";
      priceStrong.setAttribute("dir", "ltr");
      const parts = priceFmt.split(" / ");
      priceStrong.append(document.createTextNode(parts[0]));
      if (parts[1]) {
        const i = el("i", "", ` / ${parts[1]}`);
        priceStrong.appendChild(i);
      }
    }
    const cta = node.querySelector(".purchase .btn");
    if (cta) {
      cta.href = courseDetailHref(course.slug);
      const label = cta.querySelector("svg") ? t("discoverCourse") : t("exploreCourse");
      const svg = cta.querySelector("svg");
      cta.textContent = "";
      cta.append(document.createTextNode(`${label} `));
      if (svg) cta.appendChild(svg);
    }
    if (course.coverImage && course.coverImage.url) {
      const img = node.querySelector(".product-media img");
      if (img) {
        img.src = course.coverImage.url;
        if (course.coverImage.alt) img.alt = course.coverImage.alt;
      }
    }
    node.dataset.academyCourseSlug = course.slug;
    node.dataset.academyCatalogIndex = String(index);
  }

  function paintComingCard(node, course, index) {
    const issue = node.querySelector(".issue");
    if (issue) issue.textContent = `${String(index + 1).padStart(2, "0")} / ${course.level || "—"}`;
    const h3 = node.querySelector("h3");
    if (h3) {
      h3.textContent = course.title || "";
      h3.removeAttribute("dir");
    }
    const p = node.querySelector("p");
    if (p) p.textContent = t("enrollNotOpen");
    const link = node.querySelector(".text-link");
    if (link) {
      link.href = "contact.html";
      link.dataset.academyCourseSlug = course.slug;
    }
    node.dataset.academyCourseSlug = course.slug;
  }

  async function hydrateCoursesListing() {
    const status = document.querySelector("[data-academy-courses-status]");
    const publishedHost = document.querySelector("[data-academy-courses-published]");
    const soonHost = document.querySelector("[data-academy-courses-soon]");
    if (!publishedHost && !soonHost) return;

    setStatus(status, t("catalogLoading"), false);

    let publishedTpl = null;
    let soonTpl = null;
    if (publishedHost) {
      const live = publishedHost.querySelector(".product-editorial");
      if (live) publishedTpl = live.cloneNode(true);
    }
    if (soonHost) {
      const liveSoon = soonHost.querySelector("article");
      if (liveSoon) soonTpl = liveSoon.cloneNode(true);
    }

    try {
      const data = await api.getCourses();
      const courses = (data.courses || []).slice().sort((a, b) => {
        const fa = a.featured ? 1 : 0;
        const fb = b.featured ? 1 : 0;
        if (fa !== fb) return fb - fa;
        return String(a.slug).localeCompare(String(b.slug));
      });
      const published = courses.filter((c) => c.status === "published");
      const soon = courses.filter((c) => c.status === "coming_soon");

      if (publishedHost && publishedTpl) {
        publishedHost.textContent = "";
        if (!published.length) {
          setStatus(status, courses.length ? "" : t("catalogEmpty"), !courses.length);
        } else {
          published.forEach((course, idx) => {
            const clone = publishedTpl.cloneNode(true);
            clone.classList.add("reveal-media");
            paintProductEditorial(clone, course, idx + 1);
            publishedHost.appendChild(clone);
          });
          setStatus(status, "", false);
        }
      }

      if (soonHost && soonTpl) {
        soonHost.textContent = "";
        soon.forEach((course, idx) => {
          const clone = soonTpl.cloneNode(true);
          paintComingCard(clone, course, idx + 1);
          soonHost.appendChild(clone);
        });
      }

      if (!courses.length) setStatus(status, t("catalogEmpty"), false);
    } catch {
      setStatus(status, t("catalogError"), true);
    }
  }

  async function hydrateHomeFeatured() {
    const host = document.querySelector("[data-academy-featured]");
    if (!host) return;
    try {
      const data = await api.getCourses();
      const featured = (data.courses || []).filter((c) => c.featured && c.status === "published")[0];
      if (!featured) return;
      const title = host.querySelector("[data-academy-featured-title], .academy-course-title");
      const link = host.querySelector("[data-academy-featured-link], .academy-btn--ghost");
      const priceRow = (featured.displayPrices || []).find((p) => p.currency === "ILS");
      const priceEl = host.querySelector("[data-academy-price-ils]");
      const priceUsd = host.querySelector("[data-academy-price-usd]");
      const usdRow = (featured.displayPrices || []).find((p) => p.currency === "USD");
      if (title) title.textContent = featured.title;
      if (priceEl && priceRow) priceEl.textContent = priceRow.displayAmount;
      if (priceUsd && usdRow) priceUsd.textContent = usdRow.displayAmount;
      if (link) link.href = featured.slug === "bachata-lady-style" ? "online-course.html" : `online-course.html?course=${featured.slug}`;
    } catch {
      /* marketing fallback */
    }
  }

  function prefetchLessonPlaybackAssets() {
    if (!document.body.classList.contains("page-lesson")) return;
    const origins = ["https://iframe.mediadelivery.net", "https://assets.mediadelivery.net"];
    origins.forEach((href) => {
      if (document.querySelector(`link[rel="preconnect"][href="${href}"]`)) return;
      const link = document.createElement("link");
      link.rel = "preconnect";
      link.href = href;
      link.crossOrigin = "anonymous";
      document.head.appendChild(link);
    });
    if (!document.querySelector('link[data-seham-playerjs-preload="1"]')) {
      const preload = document.createElement("link");
      preload.rel = "preload";
      preload.as = "script";
      preload.href = "https://assets.mediadelivery.net/playerjs/player-0.1.0.min.js";
      preload.dataset.sehamPlayerjsPreload = "1";
      document.head.appendChild(preload);
    }
    void loadPlayerJsEarly();
  }

  function loadPlayerJsEarly() {
    if (window.playerjs && window.playerjs.Player) return Promise.resolve();
    if (document.querySelector('script[data-seham-playerjs]')) return Promise.resolve();
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://assets.mediadelivery.net/playerjs/player-0.1.0.min.js";
      script.async = true;
      script.dataset.sehamPlayerjs = "1";
      script.onload = () => resolve();
      script.onerror = () => resolve();
      document.head.appendChild(script);
    });
  }

  window.SehamAcademyIntegration = {
    openAuthGate(opts) {
      openAuthGate(opts || {});
    },
    promptSignIn(opts) {
      promptSignIn(opts || {});
    },
  };

  async function initPage() {
    if (normalizeLocalDevOrigin()) return;
    const body = document.body;
    if (body.classList.contains("page-checkout")) {
      bindCheckoutBackNavigation();
      bindCheckoutLanguageSwitch();
      restoreCheckoutUiState();
    }
    bindSignInLinks();
    bindPurchaseGates();
    prefetchLessonPlaybackAssets();
    let lessonCourseBoot = null;
    if (body.classList.contains("page-lesson")) {
      const slug = new URLSearchParams(location.search).get("course") || courseSlug();
      lessonCourseBoot = api.getMyCourse(slug);
    }
    await loadSession();
    if (body.classList.contains("page-account")) {
      buildAccountPage();
      const intent = readIntent();
      if (navStudent && intent && intent.next) {
        await continueAfterAuth(intent.next, intent.courseSlug);
        return;
      }
      if (!navStudent) {
        const authError = consumeAuthErrorParam();
        promptSignIn({
          nextPath: (intent && intent.next) || currentSitePath(),
          statusMessage: authError ? mapAuthErrorCode(authError) : "",
          statusError: Boolean(authError),
        });
      }
    }
    if (body.classList.contains("page-library")) hydrateLibrary();
    if (body.classList.contains("page-lesson")) {
      hydrateLessonStudio({ courseBoot: lessonCourseBoot });
    }
    if (body.classList.contains("page-online-course")) {
      hydrateCatalogCourse();
      if (!navStudent) {
        const authError = consumeAuthErrorParam();
        if (authError) {
          const intent = readIntent();
          openAuthGate({
            nextPath: (intent && intent.next) || ladyStylePath(),
            courseSlug: (intent && intent.courseSlug) || courseSlug(),
            statusMessage: mapAuthErrorCode(authError),
            statusError: true,
          });
        }
      }
    }
    if (body.classList.contains("page-checkout")) hydrateCatalogCourse();
    if (body.classList.contains("page-checkout")) {
      await guardCheckoutPage();
      if (body.classList.contains("is-auth-ready")) {
        hydrateCheckout();
      }
    }
    if (body.classList.contains("page-index")) hydrateHomeFeatured();
    if (body.classList.contains("page-courses")) hydrateCoursesListing();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPage);
  } else {
    initPage();
  }
})();
