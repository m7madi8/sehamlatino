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
      return TRUSTED_HYP_HOSTS.indexOf(u.hostname.toLowerCase()) !== -1;
    } catch (_err) {
      return false;
    }
  }

  global.SehamHypCheckout = {
    isTrustedHypCheckoutUrl: isTrustedHypCheckoutUrl,
  };
})(window);