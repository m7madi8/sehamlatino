/* Reusable CTA arrow markup (RTL ArrowUpLeft / LTR ArrowUpRight) — color via currentColor */
(function (global) {
  global.sehamCtaArrowMarkup =
    '<svg class="cta-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><g class="cta-arrow__ltr"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></g><g class="cta-arrow__rtl"><path d="M17 7H7v10"/><path d="m17 17-10-10"/></g></svg>';
})(typeof window !== "undefined" ? window : globalThis);