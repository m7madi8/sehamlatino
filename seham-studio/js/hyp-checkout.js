/**
 * Hyp Pay checkout redirect helpers (trusted hosted page hosts only).
 */
(function (global) {
  "use strict";

  var TRUSTED_HYP_HOSTS = Object.freeze(["pay.hyp.co.il"]);

  function isTrustedHypCheckoutUrl(url) {
    try {
      var u = new URL(String(url || ""));
      if (u.protocol !== "https:") return false;
      if (TRUSTED_HYP_HOSTS.indexOf(u.hostname.toLowerCase()) === -1) return false;
      var path = u.pathname.replace(/\/+$/, "") || "/";
      return path === "/p";
    } catch (_err) {
      return false;
    }
  }

  function assignTrustedHypCheckoutUrl(url) {
    if (!isTrustedHypCheckoutUrl(url)) return false;
    global.location.assign(String(url));
    return true;
  }

  global.SehamHypCheckout = {
    isTrustedHypCheckoutUrl: isTrustedHypCheckoutUrl,
    assignTrustedHypCheckoutUrl: assignTrustedHypCheckoutUrl,
  };
})(window);