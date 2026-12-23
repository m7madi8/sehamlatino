(function () {
  if (!document.body.classList.contains("page-checkout")) return;
  var board = document.querySelector(".checkout-board");
  if (!board) return;

  function ready() {
    board.classList.add("is-motion-ready");
  }

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      window.requestAnimationFrame(ready);
    }, { once: true });
  } else {
    window.requestAnimationFrame(ready);
  }
})();