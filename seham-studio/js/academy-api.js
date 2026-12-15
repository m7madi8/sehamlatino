/**
 * Seham Academy OS — lightweight API client (cookie sessions, no localStorage tokens).
 */
(function (global) {
  "use strict";

  const metaBase = document.querySelector('meta[name="seham-api-base"]');
  const API_BASE = (metaBase && metaBase.content.trim()) || "/api/academy/v1";

  function pageLocale() {
    const lang = (document.documentElement.lang || "ar").toLowerCase();
    return lang.startsWith("en") ? "en" : "ar";
  }

  function pageOrigin() {
    return global.location.origin;
  }

  function qs(params) {
    const q = new URLSearchParams();
    Object.keys(params || {}).forEach((k) => {
      if (params[k] != null) q.set(k, String(params[k]));
    });
    const s = q.toString();
    return s ? `?${s}` : "";
  }

  function normalizeError(err, fallback) {
    if (err && err.isSehamApi) return err;
    const e = new Error(fallback || "network_error");
    e.code = "network_error";
    e.status = 0;
    e.isSehamApi = true;
    return e;
  }

  async function request(path, options) {
    const opt = options || {};
    const controller = opt.signal ? null : new AbortController();
    const signal = opt.signal || (controller && controller.signal);
    const headers = Object.assign(
      {
        Accept: "application/json",
        Origin: pageOrigin(),
      },
      opt.headers || {},
    );
    if (opt.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    let res;
    try {
      res = await fetch(`${API_BASE}${path}`, {
        method: opt.method || "GET",
        credentials: "include",
        cache: "no-store",
        headers,
        body: opt.body,
        signal,
      });
    } catch (netErr) {
      throw normalizeError(netErr, "network_error");
    }

    const raw = await res.text();
    let data = {};
    if (raw) {
      try {
        data = JSON.parse(raw);
      } catch {
        data = { error: "invalid_response" };
      }
    }

    if (!res.ok) {
      const err = new Error(data.error || res.statusText || "request_failed");
      err.status = res.status;
      err.code = data.code;
      err.details = data.details;
      err.isSehamApi = true;
      throw err;
    }
    return data;
  }

  const api = {
    base: API_BASE,
    locale: pageLocale,
    request,
    getCourses(locale) {
      return request(`/courses${qs({ locale: locale || pageLocale() })}`);
    },
    getCourse(slug, locale) {
      return request(`/courses/${encodeURIComponent(slug)}${qs({ locale: locale || pageLocale() })}`);
    },
    getSyllabus(slug, locale) {
      return request(`/courses/${encodeURIComponent(slug)}/syllabus${qs({ locale: locale || pageLocale() })}`);
    },
    getMe() {
      return request("/auth/me");
    },
    patchMe(body) {
      return request("/auth/me", { method: "PATCH", body: JSON.stringify(body) });
    },
    register(body) {
      return request("/auth/register", { method: "POST", body: JSON.stringify(body) });
    },
    login(body) {
      return request("/auth/login", { method: "POST", body: JSON.stringify(body) });
    },
    logout() {
      return request("/auth/logout", { method: "POST", body: "{}" });
    },
    forgotPassword(email) {
      return request("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
    },
    resetPassword(body) {
      return request("/auth/reset-password", { method: "POST", body: JSON.stringify(body) });
    },
    googleStartUrl(next) {
      const base = `${API_BASE}/auth/google`;
      if (!next) return base;
      return `${base}?next=${encodeURIComponent(String(next))}`;
    },
    getLibrary(locale) {
      return request(`/me/library${qs({ locale: locale || pageLocale() })}`);
    },
    getMyCourse(slug, locale) {
      return request(`/me/courses/${encodeURIComponent(slug)}${qs({ locale: locale || pageLocale() })}`);
    },
    getMyLesson(id, locale) {
      return request(`/me/lessons/${encodeURIComponent(String(id))}${qs({ locale: locale || pageLocale() })}`);
    },
    getPlayback(id) {
      return request(`/me/lessons/${encodeURIComponent(String(id))}/playback`);
    },
    getLessonProgress(id) {
      return request(`/me/lessons/${encodeURIComponent(String(id))}/progress`);
    },
    putLessonProgress(id, body) {
      return request(`/me/lessons/${encodeURIComponent(String(id))}/progress`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
    },
    getCourseProgress(slug, locale) {
      return request(
        `/me/courses/${encodeURIComponent(slug)}/progress${qs({ locale: locale || pageLocale() })}`,
      );
    },
    getGifts(locale) {
      return request(`/gifts${qs({ locale: locale || pageLocale() })}`);
    },
    getGift(slug, locale) {
      return request(`/gifts/${encodeURIComponent(slug)}${qs({ locale: locale || pageLocale() })}`);
    },
    giftCheckout(body, idempotencyKey) {
      return request("/gifts/checkout", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: JSON.stringify(body),
      });
    },
    redeemGift(code) {
      return request("/me/gifts/redeem", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
    },
    getOrders() {
      return request("/me/orders");
    },
    getOrder(reference) {
      return request(`/me/orders/${encodeURIComponent(reference)}`);
    },
    getPrivateLessonOfferings(locale) {
      return request(`/private-lesson-offerings${qs({ locale: locale || pageLocale() })}`);
    },
    submitPrivateLessonRequest(body, idempotencyKey) {
      return request("/private-lesson-requests", {
        method: "POST",
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
        body: JSON.stringify(body),
      });
    },
    checkoutSession(body, idempotencyKey) {
      const payload = Object.assign({}, body || {});
      if (!payload.returnLocale) payload.returnLocale = pageLocale();
      return request("/checkout/sessions", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: JSON.stringify(payload),
      });
    },
  };

  global.SehamAcademyApi = api;
})(window);