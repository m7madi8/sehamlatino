(function () {
  "use strict";

  var metaBase = document.querySelector('meta[name="seham-api-base"]');
  var API_BASE = (metaBase && metaBase.content.trim()) || "/api/academy/v1";

  function isEn() {
    return (document.documentElement.lang || "ar").toLowerCase().startsWith("en");
  }

  function qs(name) {
    return new URLSearchParams(window.location.search || "").get(name) || "";
  }

  function t(ar, en) {
    return isEn() ? en : ar;
  }

  function toneFromView(view, paymentHint) {
    if (view.paymentSettled) return "success";
    if (paymentHint === "pending" || paymentHint === "error") return "pending";
    if (paymentHint === "failed" || paymentHint === "invalid") return paymentHint;
    if (view.paymentVerificationStatus === "failed") return "failed";
    if (view.paymentVerificationStatus === "unverified") return "pending";
    return "pending";
  }

  function titleFor(journey, tone) {
    if (journey === "registration") {
      if (tone === "success") return t("تم استلام دفعتك", "Payment received");
      if (tone === "pending") return t("جاري تأكيد الدفع", "Confirming payment");
      if (tone === "failed") return t("لم يكتمل الدفع", "Payment not completed");
      return t("حالة الدفع", "Payment status");
    }
    if (journey === "gift") {
      if (tone === "success") return t("تم استلام دفعتك للهدية", "Gift payment received");
      return t("حالة دفع الهدية", "Gift payment status");
    }
    return t("حالة الدفع", "Payment status");
  }

  function bodyFor(journey, tone, view) {
    if (journey === "registration") {
      if (tone === "success") {
        return t(
          "شكراً لكِ. سنراجع الطلب ونتواصل معكِ قريباً عبر الواتساب أو البريد. لا حاجة لأي دفع إضافي على هذه الصفحة.",
          "Thank you. We will review your request and contact you soon via WhatsApp or email. You do not need to pay again on this page.",
        );
      }
      if (tone === "pending") {
        return t(
          "استلمنا العودة من بوابة الدفع وما زال التأكيد قيد المعالجة. إذا تم الخصم من حسابكِ، سنحدّث الطلب تلقائياً خلال دقائق.",
          "We received the return from the payment gateway and confirmation is still processing. If your account was charged, we will update the request automatically within minutes.",
        );
      }
      if (tone === "failed") {
        return t(
          "لم يُقبلت العملية من البوابة. يمكنكِ استخدام رابط الدفع المرسل إليكِ للمحاولة مرة أخرى، أو التواصل معنا للمساعدة.",
          "The gateway did not accept the transaction. You may use the payment link we sent you to try again, or contact us for help.",
        );
      }
      return t(
        "تعذّر عرض تفاصيل الدفع. إذا احتجتِ مساعدة، تواصلي معنا مع رقم الطلب أدناه.",
        "We could not show payment details. Contact us with your request reference below if you need help.",
      );
    }
    if (journey === "gift") {
      if (tone === "success") {
        return t(
          "تم تأكيد دفع الهدية. سنكمل إرسال التفاصيل للمستلمة قريباً.",
          "Gift payment is confirmed. We will finish delivery details for the recipient shortly.",
        );
      }
      return t("يرجى الانتظار أو التواصل معنا إذا احتجتِ مساعدة.", "Please wait or contact us if you need help.");
    }
    return t(
      "إذا كان لديكِ استفسار حول دفعة، تواصلي معنا مع مرجع الطلب.",
      "If you have a question about a payment, contact us with your order reference.",
    );
  }

  function render(view, paymentHint) {
    var root = document.querySelector("[data-payment-return-root]");
    if (!root) return;
    var journey = view.journey || "unknown";
    var tone = toneFromView(view, paymentHint);
    root.classList.remove("payment-return-loading");
    root.innerHTML =
      '<div class="payment-return-status" data-tone="' +
      tone +
      '">' +
      titleFor(journey, tone) +
      "</div>" +
      '<p class="payment-return-lead">' +
      bodyFor(journey, tone, view) +
      "</p>" +
      (view.serviceTitle
        ? '<p class="payment-return-meta">' + t("الخدمة:", "Service:") + " " + view.serviceTitle + "</p>"
        : "") +
      (view.requestReference
        ? '<p class="payment-return-meta">' + t("رقم الطلب:", "Request:") + " " + view.requestReference + "</p>"
        : "") +
      (view.orderReference
        ? '<p class="payment-return-meta">' + t("مرجع الدفع:", "Payment ref:") + " " + view.orderReference + "</p>"
        : "") +
      '<div class="payment-return-actions">' +
      '<a class="is-primary" href="' +
      (isEn() ? "contact.html" : "contact.html") +
      '">' +
      t("تواصلي معنا", "Contact us") +
      "</a>" +
      '<a href="' +
      (isEn() ? "index.html" : "index.html") +
      '">' +
      t("العودة للرئيسية", "Back home") +
      "</a>" +
      "</div>";
  }

  function renderGeneric(paymentHint) {
    var root = document.querySelector("[data-payment-return-root]");
    if (!root) return;
    root.classList.remove("payment-return-loading");
    var tone =
      paymentHint === "success"
        ? "success"
        : paymentHint === "failed" || paymentHint === "invalid"
          ? "failed"
          : "pending";
    root.innerHTML =
      '<div class="payment-return-status" data-tone="' +
      tone +
      '">' +
      t("حالة الدفع", "Payment status") +
      "</div>" +
      '<p class="payment-return-lead">' +
      t(
        "تعذّر تحميل تفاصيل الطلب. إذا تم الخصم من حسابكِ، تواصلي معنا وسنساعدكِ.",
        "We could not load order details. If you were charged, contact us and we will help.",
      ) +
      "</p>";
  }

  function parseViewBody(body) {
    if (!body || typeof body !== "object") return null;
    if (body.view && typeof body.view === "object") return body.view;
    if (body.data && body.data.view && typeof body.data.view === "object") return body.data.view;
    return null;
  }

  function fetchReturnView(orderRef) {
    var url = API_BASE.replace(/\/$/, "") + "/payment/hyp/return-view?order=" + encodeURIComponent(orderRef);
    return fetch(url, { credentials: "omit", headers: { Accept: "application/json" } }).then(function (res) {
      return res.json().then(function (body) {
        return { ok: res.ok, body: body };
      });
    });
  }

  function pollReturnView(orderRef, paymentHint, attempt) {
    var delays = [1000, 2000, 4000, 8000, 12000, 18000];
    fetchReturnView(orderRef)
      .then(function (pack) {
        var view = parseViewBody(pack.body);
        if (!pack.ok || !view) {
          if (attempt < delays.length) {
            window.setTimeout(function () {
              pollReturnView(orderRef, paymentHint, attempt + 1);
            }, delays[attempt]);
            return;
          }
          renderGeneric(paymentHint);
          return;
        }
        if (view.journey === "recorded_course") {
          var checkout = isEn() ? "/en/checkout.html" : "/checkout.html";
          var next = checkout + window.location.search;
          window.location.replace(next);
          return;
        }
        var tone = toneFromView(view, paymentHint);
        render(view, paymentHint);
        var stillPending =
          !view.paymentSettled &&
          (paymentHint === "pending" ||
            paymentHint === "success" ||
            paymentHint === "invalid" ||
            view.paymentVerificationStatus === "unverified");
        if (stillPending && attempt < delays.length) {
          window.setTimeout(function () {
            pollReturnView(orderRef, paymentHint, attempt + 1);
          }, delays[attempt]);
        }
        if (stillPending && tone === "pending") {
          var lead = document.querySelector(".payment-return-lead");
          if (lead) {
            lead.textContent = t(
              "نؤكّد الدفع مع Hyp. إذا تم الخصم، لا تدفعي مجدداً — انتظري قليلاً بينما نكمل التحقق.",
              "We are confirming your payment with Hyp. If you were charged, do not pay again — please wait while verification finishes.",
            );
          }
        }
      })
      .catch(function () {
        if (attempt < delays.length) {
          window.setTimeout(function () {
            pollReturnView(orderRef, paymentHint, attempt + 1);
          }, delays[attempt]);
          return;
        }
        renderGeneric(paymentHint);
      });
  }

  function boot() {
    var orderRef = qs("order");
    var paymentHint = qs("payment");
    if (!orderRef) {
      renderGeneric(paymentHint);
      return;
    }
    pollReturnView(orderRef, paymentHint, 0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();