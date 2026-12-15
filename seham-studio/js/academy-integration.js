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

  function mapAuthError(err) {
    if (!err || !err.isSehamApi) return t("network");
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

  function mapAuthErrorCode(code) {
    if (code === "oauth_link_required") return t("googleLinkRequired");
    if (code === "oauth_link_denied") return t("googleLinkDenied");
    if (code === "account_suspended") return t("suspended");
    if (code === "oauth_unavailable" || code === "google_unavailable") return t("googleUnavailable");
    if (code === "oauth_canceled") return t("authCanceled");
    if (code === "oauth_state_invalid" || code === "oauth_failed") return t("authFailed");
    if (code === "rate_limited") return t("rateLimited");
    return t("network");
  }

  function isTrustedHypCheckoutUrl(url) {
    if (hypCheckout && typeof hypCheckout.isTrustedHypCheckoutUrl === "function") {
      return hypCheckout.isTrustedHypCheckoutUrl(url);
    }
    try {
      const u = new URL(String(url || ""));
      return u.protocol === "https:" && u.hostname.toLowerCase() === "pay.hyp.co.il";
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
    if (order.orderExpired && !order.paymentSettled) {
      return { text: t("paymentReturnExpired"), isError: true };
    }
    if (order.paymentSettled) {
      return { text: t("paymentReturnConfirmed"), isError: false };
    }
    if (order.paymentStatus === "failed" || urlHint === "failed") {
      return { text: t("paymentReturnFailed"), isError: true };
    }
    if (urlHint === "invalid") {
      return { text: t("paymentReturnInvalid"), isError: true };
    }
    if (urlHint === "success" && !order.paymentSettled) {
      return { text: t("paymentReturnPending"), isError: false };
    }
    if (urlHint === "pending" || order.paymentStatus === "processing") {
      return { text: t("paymentReturnPending"), isError: false };
    }
    return { text: t("paymentReturnUnknown"), isError: true };
  }

  async function resolvePaymentReturnStatus(returnParams, statusEl, submit) {
    if (!returnParams) return;
    if (submit) {
      submit.disabled = true;
      submit.setAttribute("aria-disabled", "true");
    }
    setStatus(statusEl, t("paymentReturnVerifying"), false);

    if (!returnParams.order) {
      if (returnParams.payment === "failed") setStatus(statusEl, t("paymentReturnFailed"), true);
      else if (returnParams.payment === "invalid") setStatus(statusEl, t("paymentReturnInvalid"), true);
      else if (returnParams.payment === "pending") setStatus(statusEl, t("paymentReturnPending"), false);
      else if (returnParams.payment === "success") setStatus(statusEl, t("paymentReturnPending"), false);
      else setStatus(statusEl, t("paymentReturnUnknown"), true);
      if (submit) {
        submit.disabled = false;
        submit.removeAttribute("aria-disabled");
      }
      return;
    }

    let settled = false;
    try {
      const data = await api.getOrder(returnParams.order);
      const ui = mapOrderPaymentReturnMessage(data.order, returnParams.payment);
      settled = Boolean(data.order && data.order.paymentSettled);
      setStatus(statusEl, ui.text, ui.isError);
    } catch (err) {
      if (returnParams.payment === "success") {
        setStatus(statusEl, t("paymentReturnPending"), false);
      } else if (returnParams.payment === "failed") {
        setStatus(statusEl, t("paymentReturnFailed"), true);
      } else if (returnParams.payment === "invalid") {
        setStatus(statusEl, t("paymentReturnInvalid"), true);
      } else if (err && err.status === 401) {
        setStatus(statusEl, t("sessionExpired"), true);
      } else {
        setStatus(statusEl, t("paymentReturnUnknown"), true);
      }
    }

    if (submit && !settled) {
      submit.disabled = false;
      submit.removeAttribute("aria-disabled");
    }
  }

  function consumeAuthErrorParam() {
    try {
      const params = new URLSearchParams(window.location.search);
      const authError = params.get("auth_error");
      if (!authError) return null;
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
          courseSlug: slug || courseSlug(),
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
    const href = api.googleStartUrl(nextPath);
    const res = await fetch(href, {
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
      window.location.assign(location || href);
      return true;
    }

    // Missing /api proxy, wrong host, or unexpected payload — stay in the modal.
    reportStatus(t("googleUnavailable"), true);
    return false;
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
      '<div class="sag-visual" aria-hidden="true">' +
      '<img class="sag-photo" src="' +
      photoSrc +
      '" alt="" width="1200" height="1500" decoding="async"/>' +
      "</div>" +
      '<div class="sag-panel">' +
      '<button class="sag-close" type="button" data-sag-close aria-label="' +
      t("authGateClose") +
      '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>' +
      '<img class="sag-brand" src="' +
      brandSrc +
      '" alt="' +
      brandAlt +
      '" width="155" height="64" decoding="async"/>' +
      '<header class="sag-intro">' +
      '<h2 id="seham-auth-gate-title">' +
      t("authGateTitle") +
      "</h2>" +
      "<p>" +
      t("authGateDesc") +
      "</p>" +
      "</header>" +
      '<button class="sag-google" type="button" data-sag-google>' +
      '<svg class="sag-google-icon" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h10.6a9 9 0 0 1-3.9 5.9v5h6.3c3.7-3.4 6-8.4 6-14.6Z"/><path fill="#34A853" d="M24 44c5.3 0 9.8-1.8 13-4.9l-6.3-5A12 12 0 0 1 12.8 27H6.2v5.2A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.8 27a12 12 0 0 1 0-6v-5.2H6.2a20 20 0 0 0 0 16.4Z"/><path fill="#EA4335" d="M24 12c3 0 5.6 1 7.7 3l5.8-5.8A19 19 0 0 0 24 4 20 20 0 0 0 6.2 15.8l6.6 5.2A12 12 0 0 1 24 12Z"/></svg>' +
      "<span>" +
      t("authGateGoogle") +
      "</span></button>" +
      '<p class="sag-note">' +
      t("authGateNote") +
      "</p>" +
      '<p class="sag-status" data-sag-status hidden></p>' +
      "</div></div>";
    document.body.appendChild(dialog);
    authGateDialog = dialog;

    dialog.querySelector("[data-sag-close]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.querySelector("[data-sag-google]").addEventListener("click", async () => {
      if (authGateBusy) return;
      authGateBusy = true;
      const btn = dialog.querySelector("[data-sag-google]");
      const status = dialog.querySelector("[data-sag-status]");
      btn.disabled = true;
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
      }
    });
    return dialog;
  }

  function openAuthGate(options) {
    const opts = options || {};
    const nextPath = opts.nextPath || (isEnLocale() ? "/en/checkout.html" : "/checkout.html");
    saveIntent(nextPath, opts.courseSlug || courseSlug());
    closeMobileMenu();
    const dialog = ensureAuthGate();
    const status = dialog.querySelector("[data-sag-status]");
    const message = opts.statusMessage || "";
    setStatus(status, message, Boolean(opts.statusError));
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    const closeBtn = dialog.querySelector("[data-sag-close]");
    try {
      closeBtn.focus({ preventScroll: true });
    } catch {
      closeBtn.focus();
    }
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
    const owns = await studentOwnsCourse(slug || courseSlug());
    if (owns) {
      clearIntent();
      window.location.assign(libraryHref());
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

  /** Header "سجلي الآن" only: auth gate, then Lady Style course page. */
  async function beginHeaderRegisterJourney() {
    const path = ladyStylePath();
    const course = "bachata-lady-style";
    try {
      await api.getMe();
      clearIntent();
      window.location.assign(toRelativeHref(path));
    } catch {
      openAuthGate({ nextPath: path, courseSlug: course });
    }
  }

  function bindPurchaseGates() {
    document.addEventListener(
      "click",
      (event) => {
        const link = event.target.closest("a[href]");
        if (!link || link.hasAttribute("data-seham-auth-skip")) return;

        // Desktop header CTA only — login, then Lady Style (not mobile menu CTA).
        if (link.classList.contains("head-cta")) {
          event.preventDefault();
          beginHeaderRegisterJourney();
          return;
        }

        if (!isCheckoutHref(link.getAttribute("href"))) return;
        event.preventDefault();
        beginPurchaseJourney(link.href, courseSlug());
      },
      true,
    );
  }

  async function guardCheckoutPage() {
    if (!document.body.classList.contains("page-checkout")) return;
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
      window.location.replace(libraryHref());
      return;
    }

    clearIntent();
    document.body.classList.remove("is-auth-pending", "is-auth-blocked");
    document.body.classList.add("is-auth-ready");
  }

  async function refreshNav() {
    const actions = document.querySelector(".head-actions");
    if (!actions) return;
    let chip = actions.querySelector("[data-academy-nav]");
    if (!chip) {
      chip = el("span", "academy-nav-badge");
      chip.dataset.academyNav = "1";
      chip.hidden = true;
      const lib = actions.querySelector(".lib-btn");
      if (lib) actions.insertBefore(chip, lib);
      else actions.appendChild(chip);
    }
    try {
      const me = await api.getMe();
      navStudent = me.student;
      chip.textContent = me.student.firstName ? `${me.student.firstName}` : t("account");
      chip.hidden = false;
    } catch {
      navStudent = null;
      chip.textContent = "";
      chip.hidden = true;
    }
  }

  function buildAuthForms(root) {
    if (root.querySelector("[data-academy-auth-built]")) return root.querySelector("[data-academy-auth-built]");
    const host = el("div", "academy-auth-panel");
    host.dataset.academyAuthBuilt = "1";
    const status = el("p", "academy-status");
    status.hidden = true;

    const modeTabs = el("div", "academy-auth-actions");
    const showLogin = el("button", "text-link");
    showLogin.type = "button";
    showLogin.textContent = t("signIn");
    const showRegister = el("button", "text-link");
    showRegister.type = "button";
    showRegister.textContent = t("register");

    const loginForm = el("form", "");
    loginForm.append(
      el("label", "", `${t("email")}`),
      Object.assign(el("input", ""), { type: "email", name: "email", required: true, autocomplete: "email" }),
      el("label", "", `${t("password")}`),
      Object.assign(el("input", ""), { type: "password", name: "password", required: true, autocomplete: "current-password" }),
    );
    const loginBtn = el("button", "btn", t("signIn"));
    loginBtn.type = "submit";
    loginForm.appendChild(loginBtn);

    const registerForm = el("form", "");
    registerForm.hidden = true;
    registerForm.append(
      el("label", "", t("firstName")),
      Object.assign(el("input", ""), { type: "text", name: "firstName", required: true }),
      el("label", "", t("lastName")),
      Object.assign(el("input", ""), { type: "text", name: "lastName", required: true }),
      el("label", "", t("email")),
      Object.assign(el("input", ""), { type: "email", name: "email", required: true }),
      el("label", "", t("password")),
      Object.assign(el("input", ""), { type: "password", name: "password", required: true, autocomplete: "new-password" }),
    );
    const registerBtn = el("button", "btn", t("register"));
    registerBtn.type = "submit";
    registerForm.appendChild(registerBtn);

    const google = el("a", "text-link", t("google"));
    google.href = api.googleStartUrl();
    google.rel = "noopener";

    const forgot = el("button", "text-link", t("forgotPassword"));
    forgot.type = "button";

    const profile = el("div", "");
    profile.hidden = true;
    const profileStatus = el("p", "academy-status");
    profileStatus.hidden = true;
    const profileForm = el("form", "");
    profileForm.append(
      el("label", "", t("firstName")),
      Object.assign(el("input", ""), { type: "text", name: "firstName", required: true }),
      el("label", "", t("lastName")),
      Object.assign(el("input", ""), { type: "text", name: "lastName", required: true }),
      el("label", "", t("email")),
      Object.assign(el("input", ""), { type: "email", name: "email", disabled: true }),
    );
    const saveBtn = el("button", "btn", t("saveProfile"));
    saveBtn.type = "submit";
    const logoutBtn = el("button", "text-link", t("signOut"));
    logoutBtn.type = "button";
    profileForm.append(saveBtn, logoutBtn);
    profile.append(profileStatus, profileForm);

    const ordersHost = el("div", "");
    ordersHost.dataset.academyOrders = "1";
    const ordersTitle = el("h2", "", t("orderLoading"));
    ordersTitle.style.fontSize = "1.1rem";
    const ordersList = el("div", "");
    ordersHost.append(ordersTitle, ordersList);

    modeTabs.append(showLogin, showRegister);
    host.append(status, modeTabs, loginForm, registerForm, google, forgot, profile, ordersHost);
    root.appendChild(host);

    showLogin.addEventListener("click", () => {
      loginForm.hidden = false;
      registerForm.hidden = true;
    });
    showRegister.addEventListener("click", () => {
      loginForm.hidden = true;
      registerForm.hidden = false;
    });

    async function submitLocked(form, btn, fn) {
      if (activeSubmit) return;
      activeSubmit = true;
      btn.disabled = true;
      setStatus(status, btn === loginBtn ? t("signingIn") : t("signingUp"), false);
      try {
        await fn();
        setStatus(status, "", false);
        const intent = readIntent();
        if (intent && intent.next) {
          await continueAfterAuth(intent.next, intent.courseSlug);
          return;
        }
        await paintSession();
      } catch (err) {
        if (err.status === 503 && err.code === "google_unavailable") setStatus(status, t("googleUnavailable"), true);
        else setStatus(status, mapAuthError(err), true);
      } finally {
        activeSubmit = false;
        btn.disabled = false;
      }
    }

    loginForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const fd = new FormData(loginForm);
      submitLocked(loginForm, loginBtn, () =>
        api.login({ email: fd.get("email"), password: fd.get("password") }),
      );
    });

    registerForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const fd = new FormData(registerForm);
      submitLocked(registerForm, registerBtn, () =>
        api.register({
          firstName: fd.get("firstName"),
          lastName: fd.get("lastName"),
          email: fd.get("email"),
          password: fd.get("password"),
          preferredLanguage: api.locale(),
        }),
      );
    });

    forgot.addEventListener("click", async () => {
      const emailInput = loginForm.querySelector('input[name="email"]');
      const email = emailInput && emailInput.value;
      if (!email) {
        setStatus(status, t("validation"), true);
        return;
      }
      try {
        await api.forgotPassword(email);
        setStatus(status, t("forgotSent"), false);
      } catch (err) {
        if (err.status === 503) setStatus(status, t("forgotUnavailable"), true);
        else setStatus(status, mapAuthError(err), true);
      }
    });

    google.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (activeSubmit) return;
      activeSubmit = true;
      setStatus(status, t("googleStarting"), false);
      const intent = readIntent();
      const nextPath = intent && intent.next ? intent.next : undefined;
      google.href = api.googleStartUrl(nextPath);
      try {
        await launchGoogleOAuth(nextPath, (text, isError) => setStatus(status, text, isError));
      } catch {
        setStatus(status, t("googleUnavailable"), true);
      } finally {
        activeSubmit = false;
      }
    });

    profileForm.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (activeSubmit) return;
      activeSubmit = true;
      saveBtn.disabled = true;
      try {
        const fd = new FormData(profileForm);
        await api.patchMe({ firstName: fd.get("firstName"), lastName: fd.get("lastName") });
        setStatus(profileStatus, t("saveProfile"), false);
        await refreshNav();
      } catch (err) {
        setStatus(profileStatus, mapAuthError(err), true);
      } finally {
        activeSubmit = false;
        saveBtn.disabled = false;
      }
    });

    logoutBtn.addEventListener("click", async () => {
      if (activeSubmit) return;
      activeSubmit = true;
      setStatus(profileStatus, t("signingOut"), false);
      try {
        await api.logout();
        navStudent = null;
        await paintSession();
        await refreshNav();
      } catch (err) {
        setStatus(profileStatus, mapAuthError(err), true);
      } finally {
        activeSubmit = false;
      }
    });

    async function loadOrders() {
      ordersList.textContent = "";
      try {
        const data = await api.getOrders();
        const orders = data.orders || [];
        if (!orders.length) {
          ordersTitle.textContent = t("ordersEmpty");
          return;
        }
        ordersTitle.textContent = orders.length > 1 ? `${orders.length}` : "";
        orders.forEach((order) => {
          const row = el("p", "fine", `${order.reference} · ${order.paymentStatus || order.orderStatus}`);
          ordersList.appendChild(row);
        });
      } catch (err) {
        if (err.status === 401) ordersTitle.textContent = t("librarySignIn");
        else ordersTitle.textContent = t("network");
      }
    }

    async function paintSession() {
      const staticCtas = root.querySelectorAll(".account-copy > .btn, .account-copy > .text-link, .account-copy > .fine");
      try {
        const me = await api.getMe();
        navStudent = me.student;
        staticCtas.forEach((n) => {
          n.classList.add("academy-hidden-fallback");
          n.hidden = true;
        });
        loginForm.hidden = true;
        registerForm.hidden = true;
        google.hidden = true;
        modeTabs.hidden = true;
        forgot.hidden = true;
        profile.hidden = false;
        const fn = profileForm.querySelector('input[name="firstName"]');
        const ln = profileForm.querySelector('input[name="lastName"]');
        const em = profileForm.querySelector('input[name="email"]');
        if (fn) fn.value = me.student.firstName;
        if (ln) ln.value = me.student.lastName;
        if (em) em.value = me.student.email;
        const h1 = root.querySelector("h1");
        if (h1) {
          h1.textContent = "";
          h1.append(t("hello") + " ");
          const emEl = document.createElement("em");
          emEl.textContent = me.student.firstName;
          h1.appendChild(emEl);
        }
        await loadOrders();
      } catch (err) {
        if (err.status === 401) {
          navStudent = null;
          staticCtas.forEach((n) => {
            n.classList.add("academy-hidden-fallback");
            n.hidden = true;
          });
          profile.hidden = true;
          loginForm.hidden = false;
          registerForm.hidden = true;
          modeTabs.hidden = false;
          google.hidden = false;
          forgot.hidden = false;
          const authError = consumeAuthErrorParam();
          if (authError) setStatus(status, mapAuthErrorCode(authError), true);
          return;
        }
        setStatus(status, err.status ? mapAuthError(err) : t("network"), true);
      }
    }

    paintSession();
    return host;
  }

  function lessonProgressGlyph(status) {
    if (status === "completed") return "✓";
    if (status === "in_progress") return "▶";
    return "⌑";
  }

  function formatPercent(value) {
    if (value == null || !Number.isFinite(value)) return "";
    return `${value}%`;
  }

  function formatDuration(seconds) {
    if (!seconds || seconds <= 0) return "";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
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
    const locale = document.documentElement.lang === "en" ? "en" : "ar";
    return date.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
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
    const img = node.querySelector(".library-card-media img, .mlib-media img");
    const fallback = node.querySelector(".mlib-media-fallback");
    const cover = course && course.coverImage;
    if (img && cover && cover.url) {
      img.hidden = false;
      img.src = cover.url;
      img.alt = cover.alt || (course && course.title) || "";
      if (fallback) fallback.hidden = true;
      return;
    }
    if (img && (node.classList.contains("is-locked") || node.classList.contains("is-owned") || node.hasAttribute("data-mlib-continue"))) {
      img.hidden = true;
      img.removeAttribute("src");
    }
    if (fallback && (node.classList.contains("is-locked") || node.classList.contains("is-owned") || node.hasAttribute("data-mlib-continue"))) {
      fallback.hidden = true;
    }
  }

  function paintGreeting(student) {
    const guest = document.querySelector("[data-mlib-guest]");
    const greet = document.querySelector("[data-mlib-greet]");
    const lead = document.querySelector("[data-mlib-lead]");
    const enPage = document.documentElement.lang === "en";
    if (!student) {
      if (guest) guest.hidden = false;
      if (greet) greet.hidden = true;
      return;
    }
    if (guest) guest.hidden = true;
    const name = String(student.firstName || "").trim();
    if (!name) {
      if (greet) greet.hidden = true;
      return;
    }
    if (greet) {
      greet.hidden = false;
      greet.textContent = enPage ? `Welcome, ${name}` : `أهلاً بكِ، ${name}`;
    }
    if (lead) {
      lead.textContent = enPage
        ? "Your space, your rhythm, your journey."
        : "مساحتكِ، إيقاعكِ، رحلتكِ.";
    }
  }

  function paintResume(row) {
    const section = document.querySelector("[data-mlib-continue]");
    if (!section) return;
    if (!row || !meaningfulProgress(row.progress)) {
      section.hidden = true;
      return;
    }
    const progress = row.progress;
    const course = row.course || {};
    const lesson =
      (progress.continueWatching && progress.continueWatching.title) ||
      (progress.lastWatchedLesson && progress.lastWatchedLesson.title) ||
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
    const percent = progress.percentComplete;
    const hasPercent = typeof percent === "number" && Number.isFinite(percent);
    if (meter) meter.hidden = !hasPercent;
    if (bar && hasPercent) bar.style.setProperty("--p", `${Math.max(0, Math.min(100, percent))}%`);
    if (label) {
      label.hidden = !(hasPercent || progress.eligibleLessonCount > 0);
      const count =
        progress.eligibleLessonCount > 0
          ? `${progress.completedLessonCount}/${progress.eligibleLessonCount} ${t("lessons")}`
          : "";
      const pct = hasPercent ? `${formatPercent(percent)} ${t("percentComplete")}` : "";
      label.textContent = [pct, count].filter(Boolean).join(" · ");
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

  function paintOwned(grid, owned) {
    const section = document.querySelector("[data-mlib-owned]");
    if (!grid) return;
    const templateRoot = document.getElementById("mlib-owned-template");
    const templateCard =
      (templateRoot && templateRoot.content.querySelector(".library-card")) ||
      grid.querySelector(".library-card");
    grid.textContent = "";
    if (!owned.length) {
      if (section) section.hidden = true;
      return;
    }
    if (section) section.hidden = false;
    setCollectionClass(grid, owned.length);
    owned.forEach((row) => {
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
      const badge = clone.querySelector(".library-card-badge");
      if (badge) badge.textContent = accessLabel(row.effectiveStatus);
      const meta = clone.querySelector(".library-card-meta");
      if (meta) {
        meta.textContent = "";
        if (course.lessonCount != null) meta.appendChild(el("li", "", `${course.lessonCount} ${t("lessons")}`));
        const hours = formatHours(course);
        if (hours) meta.appendChild(el("li", "", `${hours} ${t("hours")}`));
        const when = formatAccessDate(row.expiresAt);
        if (when && (row.effectiveStatus === "active" || row.effectiveStatus === "expired")) {
          meta.appendChild(el("li", "", when));
        }
      }
      const progress = row.progress;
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
      if (meta && progress && row.learningAccessAvailable && progress.eligibleLessonCount > 0) {
        meta.appendChild(
          el(
            "li",
            "",
            `${progress.completedLessonCount}/${progress.eligibleLessonCount} ${t("lessons")} · ${formatPercent(progress.percentComplete) || t("progressNotStarted")}`,
          ),
        );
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
    let grid = document.querySelector("[data-academy-library-owned]");
    let status = document.querySelector("[data-academy-library-status]");
    if (!grid) {
      const host = document.querySelector("#main-content, .course-library-main, main");
      if (!host) return;
      if (!status) {
        status = el("p", "academy-status");
        status.dataset.academyLibraryStatus = "1";
        status.hidden = true;
        host.insertBefore(status, host.firstChild);
      }
      grid = el("div", "course-library-grid");
      grid.dataset.academyLibraryOwned = "1";
      host.insertBefore(grid, host.children[1] || null);
    }
    setStatus(status, t("libraryLoading"), false);
    const catalogPromise = api
      .getCourses()
      .then((data) => data.courses || [])
      .catch(() => null);

    let student = null;
    try {
      const me = await api.getMe();
      student = me.student;
      navStudent = student;
    } catch {
      student = null;
    }
    paintGreeting(student);

    if (!student) {
      const resume = document.querySelector("[data-mlib-continue]");
      const ownedSection = document.querySelector("[data-mlib-owned]");
      if (resume) resume.hidden = true;
      if (ownedSection) ownedSection.hidden = true;
      setStatus(status, t("librarySignIn"), false);
      const courses = await catalogPromise;
      paintDiscover(courses, new Set());
      paintSoon(courses);
      return;
    }

    try {
      const data = await api.getLibrary();
      const owned = data.library || [];
      const courses = await catalogPromise;
      const ownedSlugs = new Set(owned.map((row) => row.course && row.course.slug).filter(Boolean));
      if (!owned.length) setStatus(status, t("libraryEmpty"), false);
      else setStatus(status, "", false);
      paintOwned(grid, owned);
      const resumeRow =
        owned.find((row) => row.learningAccessAvailable && row.progress && row.progress.continueWatching) ||
        owned.find((row) => row.learningAccessAvailable && meaningfulProgress(row.progress));
      paintResume(resumeRow);
      paintDiscover(courses, ownedSlugs);
      paintSoon(courses);
    } catch (err) {
      setStatus(status, err.status === 401 ? t("librarySignIn") : t("libraryError"), err.status !== 401);
      const courses = await catalogPromise;
      paintDiscover(courses, new Set());
      paintSoon(courses);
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
  }

  async function hydrateLessonStudio() {
    const slug = new URLSearchParams(location.search).get("course") || courseSlug();
    const status = document.querySelector("[data-academy-lesson-status]");
    const sidebar = document.querySelector(".lesson-buttons");
    const playerHost = document.querySelector("[data-academy-player]");
    const locked = document.querySelector(".locked-layer");
    let entitlement = null;
    let lessons = [];
    let courseProgress = null;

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
        const data = await api.getSyllabus(slug);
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

    const selectLesson = async (lessonId, btn) => {
      sidebar.querySelectorAll(".lesson-select").forEach((b) => {
        b.setAttribute("aria-pressed", String(b === btn));
      });
      const num = document.querySelector("#lesson-number");
      const title = document.querySelector("#lesson-title");
      const desc = document.querySelector("#lesson-description");
      if (!entitlement) {
        if (title && btn) title.textContent = btn.children[1] ? btn.children[1].textContent : "";
        return;
      }
      try {
        const { lesson } = await api.getMyLesson(lessonId);
        if (num) num.textContent = String(lesson.sortOrder || "").padStart(2, "0");
        if (title) title.textContent = lesson.title || "";
        if (desc) desc.textContent = lesson.description || "";
        await requestPlayback(lessonId);
      } catch (err) {
        setStatus(status, err.status === 403 ? t("accessDenied") : t("network"), true);
      }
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
      const btn = el("button", "text-link", t("restartLesson"));
      btn.type = "button";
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
      let lessonProgress = null;
      try {
        const prog = await api.getLessonProgress(lessonId);
        lessonProgress = prog.progress;
        ensureRestartControl(lessonId, lessonProgress);
      } catch {
        /* progress optional until entitled */
      }
      try {
        const data = await api.getPlayback(lessonId);
        playerHost.classList.remove("is-loading");
        const PlayerCtor = window.SehamLessonPlayer;
        if (PlayerCtor) {
          activeLessonPlayer = new PlayerCtor(playerHost, {
            lessonId,
            api,
            initialProgress: lessonProgress,
            onStatus: () => {},
          });
          await activeLessonPlayer.mount(data.embedUrl);
        } else {
          const iframe = document.createElement("iframe");
          iframe.src = data.embedUrl;
          iframe.loading = "lazy";
          iframe.allow =
            "accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;";
          iframe.allowFullscreen = true;
          playerHost.appendChild(iframe);
        }
      } catch (err) {
        playerHost.classList.remove("is-loading");
        if (locked) locked.hidden = false;
        playerHost.hidden = true;
        if (err.code === "bunny_unavailable" || err.code === "video_unconfigured") {
          setStatus(status, t("bunnyUnavailable"), false);
        } else if (err.status === 403) {
          setStatus(status, t("accessDenied"), true);
        } else if (err.status === 401) {
          setStatus(status, t("sessionExpired"), true);
        } else {
          setStatus(status, t("playbackUnavailable"), true);
        }
      }
    };

    await paintPublicSyllabus();

    try {
      await api.getMe();
    } catch {
      setStatus(status, t("accessDenied"), false);
      return;
    }

    try {
      const mine = await api.getMyCourse(slug);
      entitlement = mine;
      courseProgressMap = new Map();
      (mine.lessons || []).forEach((lesson) => {
        courseProgressMap.set(lesson.id, lesson.completionStatus || "not_started");
      });
      if (mine.courseProgress) {
        courseProgress = mine.courseProgress;
        paintSidebarProgress();
      }
      try {
        const detailed = await api.getCourseProgress(slug);
        courseProgress = detailed.progress;
        (detailed.progress.lessons || []).forEach((row) => {
          courseProgressMap.set(row.lessonId, row.completionStatus);
        });
        paintSidebarProgress();
      } catch {
        /* fallback to syllabus progress flags */
      }
      if (locked) locked.hidden = true;
      const head = document.querySelector(".lesson-sidebar h2");
      if (head && mine.course) head.textContent = mine.course.title || head.textContent;
      lessons = mine.lessons || lessons;
      const initialLessonParam = new URLSearchParams(location.search).get("lesson");
      const initialLessonId = initialLessonParam ? Number(initialLessonParam) : null;
      if (sidebar && lessons.length) {
        sidebar.textContent = "";
        lessons.forEach((lesson, idx) => {
          const btn = el("button", "lesson-select");
          btn.type = "button";
          btn.dataset.lessonId = String(lesson.id);
          const activeId =
            initialLessonId && lessons.some((l) => l.id === initialLessonId)
              ? initialLessonId
              : lessons[0].id;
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
        const pick =
          initialLessonId && lessons.some((l) => l.id === initialLessonId)
            ? initialLessonId
            : lessons[0].id;
        selectLesson(
          pick,
          sidebar.querySelector(`.lesson-select[data-lesson-id="${pick}"]`),
        );
      }
    } catch (err) {
      setStatus(status, err.status === 403 || err.status === 401 ? t("accessDenied") : t("network"), err.status !== 403);
      if (locked) locked.hidden = false;
    }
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
      const { course } = await api.getCourse(slug);
      const updatePrice = () => {
        const picked = document.querySelector('input[name="currency"]:checked');
        const cur = picked ? picked.value : "ILS";
        const row = (course.displayPrices || []).find((p) => p.currency === cur);
        if (price && row) price.textContent = row.displayAmount;
      };
      document.querySelectorAll('input[name="currency"]').forEach((x) => {
        x.addEventListener("change", updatePrice);
      });
      updatePrice();
      if (course.status === "coming_soon") {
        if (submit) {
          submit.disabled = true;
          submit.setAttribute("aria-disabled", "true");
        }
        setStatus(status, t("commerceNotReady"), false);
      }
    } catch {
      /* keep static fallback */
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
        try {
          await api.getMe();
        } catch {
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
          window.location.assign(libraryHref());
          return;
        }
        const picked = document.querySelector('input[name="currency"]:checked');
        const currency = picked ? picked.value : "ILS";
        const key = `checkout-${slug}-${currency}-${Date.now()}`;
        try {
          const session = await api.checkoutSession(
            { courseSlug: slug, currency, returnLocale: api.locale() },
            key,
          );
          const checkoutUrl = session && session.checkoutUrl;
          if (!session || session.checkoutAvailable === false || !checkoutUrl) {
            setStatus(status, t("paymentReturnNoUrl"), true);
            return;
          }
          if (!isTrustedHypCheckoutUrl(checkoutUrl)) {
            setStatus(status, t("paymentReturnUntrusted"), true);
            return;
          }
          redirectingToHyp = true;
          setStatus(status, t("paymentRedirecting"), false);
          window.location.assign(checkoutUrl);
        } catch (err) {
          if (err.code === "payment_provider_unavailable")
            setStatus(status, t("checkoutUnavailable"), false);
          else if (err.code === "already_enrolled") {
            setStatus(status, t("alreadyEnrolled"), false);
            window.setTimeout(() => window.location.assign(libraryHref()), 900);
          } else if (err.code === "pending_order_exists")
            setStatus(status, t("paymentReturnPending"), false);
          else if (err.code === "commerce_not_ready" || err.code === "commerce_disabled")
            setStatus(status, t("commerceNotReady"), false);
          else if (err.status === 401) {
            openAuthGate({
              nextPath: isEnLocale() ? "/en/checkout.html" : "/checkout.html",
              courseSlug: slug,
            });
          } else setStatus(status, mapAuthError(err), true);
        } finally {
          if (!redirectingToHyp) {
            activeSubmit = false;
            submit.disabled = false;
            submit.removeAttribute("aria-disabled");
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

  async function initPage() {
    const body = document.body;
    bindPurchaseGates();
    refreshNav();
    if (body.classList.contains("page-account")) {
      const copy = document.querySelector(".account-copy");
      if (copy) buildAuthForms(copy);
      const intent = readIntent();
      if (intent && intent.next) {
        try {
          await api.getMe();
          await continueAfterAuth(intent.next, intent.courseSlug);
          return;
        } catch {
          /* stay on account auth UI */
        }
      }
    }
    if (body.classList.contains("page-library")) hydrateLibrary();
    if (body.classList.contains("page-lesson")) hydrateLessonStudio();
    if (body.classList.contains("page-online-course") || body.classList.contains("page-checkout")) hydrateCatalogCourse();
    if (body.classList.contains("page-checkout")) {
      await guardCheckoutPage();
      if (body.classList.contains("is-auth-ready")) hydrateCheckout();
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