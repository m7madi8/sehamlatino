/**
 * Seham Academy OS — lightweight API client (cookie sessions, no localStorage tokens).
 */
(function (global) {
  "use strict";

  const metaBase = document.querySelector('meta[name="seham-api-base"]');
  const API_BASE = (metaBase && metaBase.content.trim()) || "/api/academy/v1";
  const metaBackend = document.querySelector('meta[name="seham-backend-origin"]');

  function pageLocale() {
    const lang = (document.documentElement.lang || "ar").toLowerCase();
    return lang.startsWith("en") ? "en" : "ar";
  }

  function pageOrigin() {
    return global.location.origin;
  }

  /** Hosts that serve static HTML only (no /api proxy). OAuth must hit Next backend. */
  function isFileProtocolPreview() {
    return global.location.protocol === "file:";
  }

  function isLocalStaticPreviewHost() {
    const host = global.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return false;
    const port = global.location.port;
    return port === "4173" || port === "3333" || port === "8080" || port === "5500";
  }

  /**
   * Local Google OAuth redirect_uri is tied to SERVER_URL (localhost:3000 in .env).
   * Starting OAuth on 127.0.0.1 drops state cookies on the wrong host → auth_error.
   */
  function localOAuthBackendOrigin() {
    const host = global.location.hostname;
  const port = global.location.port || (global.location.protocol === "https:" ? "443" : "80");
    if (isFileProtocolPreview()) return "http://localhost:3000";
    if (host !== "localhost" && host !== "127.0.0.1") return null;
    if (isLocalStaticPreviewHost() || port === "3000") return "http://localhost:3000";
    return null;
  }

  /** Production + Next dev: API is same host — use relative /api paths (avoids apex/www absolute URL SSL edge cases). */
  function usesRelativeApiOnPage() {
    if (isFileProtocolPreview()) return false;
    const host = global.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return !isLocalStaticPreviewHost();
    }
    return true;
  }

  function apiPathBase() {
    const raw = (API_BASE || "/api/academy/v1").trim();
    if (/^https?:\/\//i.test(raw)) return raw.replace(/\/$/, "");
    return `${raw.startsWith("/") ? raw : `/${raw}`}`.replace(/\/$/, "");
  }

  function academyBackendOrigin() {
    const fromMeta = metaBackend && metaBackend.content.trim();
    if (fromMeta && !usesRelativeApiOnPage()) return fromMeta.replace(/\/$/, "");
    if (isFileProtocolPreview()) return "http://localhost:3000";
    const oauthLocal = localOAuthBackendOrigin();
    if (oauthLocal) return oauthLocal;
    return pageOrigin();
  }

  function resolveApiRoot() {
    const pathBase = apiPathBase();
    if (/^https?:\/\//i.test(pathBase)) return pathBase;
    if (usesRelativeApiOnPage()) return pathBase;
    return `${academyBackendOrigin()}${pathBase}`;
  }

  function buildRequestUrl(apiRoot, relPath) {
    const path = relPath.startsWith("/") ? relPath : `/${relPath}`;
    return `${apiRoot}${path}`;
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

    const apiRoot = resolveApiRoot();
    const relPath = path.startsWith("/") ? path : `/${path}`;

    let res;
    try {
      res = await fetch(buildRequestUrl(apiRoot, relPath), {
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
    getMySyllabus(slug, locale) {
      return request(
        `/me/courses/${encodeURIComponent(slug)}/syllabus${qs({ locale: locale || pageLocale() })}`,
      );
    },
    async resolveSyllabus(slug, locale) {
      const loc = locale || pageLocale();
      try {
        return await api.getSyllabus(slug, loc);
      } catch (err) {
        if (err && err.isSehamApi && err.status === 404 && err.code === "not_found") {
          return await api.getMySyllabus(slug, loc);
        }
        throw err;
      }
    },
    getMe() {
      return request("/auth/me");
    },
    patchMe(body) {
      return request("/auth/me", { method: "PATCH", body: JSON.stringify(body) });
    },
    changePassword(body) {
      return request("/auth/me/password", { method: "POST", body: JSON.stringify(body) });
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
    /** Absolute URL when HTML is served without /api (local static preview). */
    googleStartNavigateUrl(next) {
      const base = `${API_BASE}/auth/google`;
      const rel = next
        ? `${base}?next=${encodeURIComponent(String(next))}`
        : base;
      if (/^https?:\/\//i.test(rel)) return rel;
      if (academyBackendOrigin() === pageOrigin()) return rel;
      const path = rel.startsWith("/") ? rel : `/${rel}`;
      return `${academyBackendOrigin()}${path}`;
    },
    pageOrigin,
    academyBackendOrigin,
    resolveApiRoot,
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
    previewGiftPromo(body) {
      return request("/gifts/checkout", {
        method: "POST",
        body: JSON.stringify(Object.assign({ intent: "promo_preview" }, body || {})),
      });
    },
    previewRegistrationPromo(body) {
      return request("/registration-requests", {
        method: "POST",
        body: JSON.stringify(Object.assign({ intent: "promo_preview" }, body || {})),
      });
    },
    redeemGift(code) {
      return request("/me/gifts/redeem", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
    },
    /** Probe for a gift bound to this browser by the landing page (HttpOnly cookie; no code exposed). */
    getGiftRedeemSession(locale) {
      return request(`/me/gifts/redeem-session${qs({ locale: locale || pageLocale() })}`);
    },
    redeemGiftSession() {
      return request(`/me/gifts/redeem-session${qs({ locale: pageLocale() })}`, {
        method: "POST",
        body: "{}",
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
    getServiceOfferings(locale) {
      return request(`/service-offerings${qs({ locale: locale || pageLocale() })}`);
    },
    submitRegistrationRequest(body, idempotencyKey) {
      const payload = Object.assign({ preferredLocale: pageLocale() }, body || {});
      return request("/registration-requests", {
        method: "POST",
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
        body: JSON.stringify(payload),
      });
    },
    submitSupportRequest(body, idempotencyKey) {
      return request("/support-requests", {
        method: "POST",
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
        body: JSON.stringify(body || {}),
      });
    },
    fetchRegistrationEligibility(serviceKind, serviceSlug) {
      const loc = pageLocale();
      const kind = serviceKind || "";
      const slug = serviceSlug || "";
      if (!slug) return Promise.resolve("all");
      if (kind === "online_course") {
        return request(`/courses/${encodeURIComponent(slug)}${qs({ locale: loc })}`)
          .then(function (res) {
            return (res && res.course && res.course.audienceEligibility) || "all";
          })
          .catch(function () {
            return "all";
          });
      }
      if (kind === "private_lesson_offering") {
        return request(`/private-lesson-offerings${qs({ locale: loc })}`)
          .then(function (res) {
            const list = (res && res.offerings) || [];
            const row = list.find(function (o) {
              return o.slug === slug;
            });
            return (row && row.audienceEligibility) || "all";
          })
          .catch(function () {
            return "all";
          });
      }
      if (kind === "studio_offering") {
        return request(`/service-offerings${qs({ locale: loc })}`)
          .then(function (res) {
            const list = (res && res.offerings) || [];
            const row = list.find(function (o) {
              return o.slug === slug;
            });
            return (row && row.audienceEligibility) || "all";
          })
          .catch(function () {
            return "all";
          });
      }
      return Promise.resolve("all");
    },
    eligibilityBannerText(policy) {
      const en = pageLocale() === "en";
      if (policy === "female_only") {
        return en
          ? "This program is for women. The studio will verify eligibility before approval."
          : "هذا البرنامج مخصّص للنساء. سيتم التحقق من الأهلية قبل الموافقة.";
      }
      if (policy === "male_only") {
        return en
          ? "This program is for men. The studio will verify eligibility before approval."
          : "هذا البرنامج مخصّص للرجال. سيتم التحقق من الأهلية قبل الموافقة.";
      }
      return "";
    },
    registrationSubmitErrorMessage(err) {
      const en = pageLocale() === "en";
      const fallback = en
        ? "We could not send your request right now. Please try again."
        : "لم نتمكن من إرسال طلبك حالياً. يرجى المحاولة مرة أخرى.";
      if (!err) return fallback;
      if (err.code === "network_error" || err.status === 0) return fallback;
      if (err.status >= 500) {
        return en
          ? "We could not send your request right now. Please try again in a few minutes."
          : "لم نتمكن من إرسال طلبك حالياً. يرجى المحاولة مرة أخرى بعد قليل.";
      }
      if (err.code === "rate_limited") {
        return en
          ? "Too many attempts. Please wait a few minutes and try again."
          : "محاولات كثيرة. يرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.";
      }
      if (err.code === "eligibility_blocked") {
        return en
          ? "This service is not available for the selected profile."
          : "هذه الخدمة غير متاحة للملف المختار.";
      }
      if (err.code === "validation_error") {
        return en
          ? "Please make sure all required details are entered correctly."
          : "يرجى التأكد من إدخال جميع البيانات المطلوبة بشكل صحيح.";
      }
      if (err.code === "promo_invalid") {
        return en ? "This promo code is not valid." : "رمز الخصم غير صالح.";
      }
      if (err.code === "promo_disabled") {
        return en ? "This promo code is no longer available." : "رمز الخصم غير متاح حالياً.";
      }
      if (err.code === "promo_unsupported") {
        return en ? "This promo code cannot be used here." : "لا يمكن استخدام رمز الخصم هنا.";
      }
      if (err.code === "promo_course_mismatch") {
        return en
          ? "This promo code does not apply to this service."
          : "رمز الخصم لا ينطبق على هذه الخدمة.";
      }
      if (err.code === "promo_already_used") {
        return en ? "You have already used this promo code." : "هذا الرمز مستخدم من قبل.";
      }
      if (err.code === "promo_exhausted") {
        return en ? "This promo code has reached its usage limit." : "وصل رمز الخصم إلى حد الاستخدام.";
      }
      if (err.code === "promo_gift_excluded") {
        return en ? "Promo codes do not apply here." : "لا يمكن استخدام رمز الخصم هنا.";
      }
      const serverText = typeof err.message === "string" ? err.message.trim() : "";
      const looksTechnical =
        !serverText ||
        /^[a-z0-9_]+$/i.test(serverText) ||
        /exception|stack|sql|internal|undefined|null/i.test(serverText);
      if (!looksTechnical && serverText.length <= 180) {
        return fallback + " " + serverText;
      }
      return fallback;
    },
  };

  global.SehamAcademyApi = api;
})(window);