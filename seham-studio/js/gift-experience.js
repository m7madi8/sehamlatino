/* Gift experience modal.
   Selection is finished in the interface. Gift checkout is not connected.
   Listen on the dialog for `seham:gift-selected`:
     detail.programId = "private-lesson" | "in-person-course" | "online-course"
   preventDefault() on that event to replace the pending-checkout status. */
(function () {
  const dialog = document.getElementById("seham-gift-modal");
  if (!dialog || dialog.dataset.bound === "1") return;
  dialog.dataset.bound = "1";

  const form = dialog.querySelector("form");
  const next = dialog.querySelector(".slg-next");
  const status = dialog.querySelector(".slg-status");
  const closeBtn = dialog.querySelector("[data-seham-gift-close]");
  const root = document.documentElement;
  const drawer = document.getElementById("drawer");
  const idle = dialog.dataset.statusIdle || "";
  const selectedCopy = dialog.dataset.statusSelected || "";
  const pendingCopy = dialog.dataset.statusPending || "";
  const supportsStableGutter =
    typeof CSS !== "undefined" && CSS.supports && CSS.supports("scrollbar-gutter", "stable");

  let opener = null;
  let lockedByGift = false;
  let lockedScrollY = 0;
  let suppressClose = false;

  function measureScrollbarWidth() {
    return Math.max(0, window.innerWidth - root.clientWidth);
  }

  function lockScroll() {
    if (root.classList.contains("is-scroll-locked")) return;
    lockedScrollY = window.scrollY || window.pageYOffset || 0;
    const sbw = measureScrollbarWidth();
    root.dataset.scrollY = String(lockedScrollY);
    root.style.setProperty("--scroll-lock-offset", sbw + "px");
    if (sbw > 0 && !supportsStableGutter) root.setAttribute("data-sb-comp", "1");
    else root.removeAttribute("data-sb-comp");
    root.style.scrollBehavior = "auto";
    root.classList.add("is-scroll-locked");
    window.scrollTo(0, lockedScrollY);
    lockedByGift = true;
  }

  function unlockScroll() {
    if (!lockedByGift) return;
    lockedByGift = false;
    if (drawer && drawer.open) return;
    const y = Number(root.dataset.scrollY || lockedScrollY || 0);
    root.classList.remove("is-scroll-locked");
    root.removeAttribute("data-sb-comp");
    root.style.removeProperty("--scroll-lock-offset");
    delete root.dataset.scrollY;
    window.scrollTo(0, y);
    requestAnimationFrame(function () {
      root.style.scrollBehavior = "";
      if (Math.abs((window.scrollY || 0) - y) > 1) window.scrollTo(0, y);
    });
  }

  function syncSelection() {
    const chosen = form.querySelector("input:checked");
    next.disabled = !chosen;
    if (!status) return;
    status.textContent = chosen ? selectedCopy : idle;
  }

  function focusClose() {
    const focusTarget = closeBtn || dialog;
    try {
      focusTarget.focus({ preventScroll: true });
    } catch (err) {
      focusTarget.focus();
    }
  }

  function armGiftArt() {
    const img = dialog.querySelector(".slg-gift-bg img[data-src]");
    if (!img) return;
    const picture = img.closest("picture");
    if (picture) {
      picture.querySelectorAll("source[data-srcset]").forEach(function (source) {
        if (!source.getAttribute("srcset")) source.srcset = source.getAttribute("data-srcset");
      });
    }
    if (!img.getAttribute("src")) img.src = img.getAttribute("data-src");
  }

  function reveal() {
    armGiftArt();
    if (dialog.open && !dialog.matches(":modal")) {
      suppressClose = true;
      dialog.close();
      suppressClose = false;
    }
    if (!dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    dialog.scrollTop = 0;
    syncSelection();
    focusClose();
  }

  function openFrom(trigger) {
    opener = trigger || null;
    lockScroll();
    // Defer so the opening click cannot fall through onto the backdrop.
    window.setTimeout(reveal, 0);
  }

  document.addEventListener("click", function (event) {
    const trigger = event.target.closest("[data-seham-gift-open]");
    if (!trigger) return;
    event.preventDefault();
    openFrom(trigger);
  });

  if (closeBtn) closeBtn.addEventListener("click", function () { dialog.close(); });

  dialog.addEventListener("click", function (event) {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;
    if (outside) dialog.close();
  });

  dialog.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !dialog.open) return;
    event.preventDefault();
    dialog.close();
  });

  dialog.addEventListener("close", function () {
    if (suppressClose) return;
    unlockScroll();
    if (!opener || typeof opener.focus !== "function") return;
    try {
      opener.focus({ preventScroll: true });
    } catch (err) {
      opener.focus();
    }
  });

  form.addEventListener("change", syncSelection);

  let catalogByProgram = null;

  function loadGiftCatalog() {
    const api = window.SehamAcademyApi;
    if (!api || catalogByProgram) return;
    api
      .getGifts()
      .then(function (data) {
        catalogByProgram = {};
        (data.gifts || []).forEach(function (g) {
          if (g.modalProgramValue) catalogByProgram[g.modalProgramValue] = g;
        });
      })
      .catch(function () {
        /* static modal remains authoritative */
      });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    const chosen = form.querySelector("input:checked");
    if (!chosen) return;
    const programId = chosen.value;
    const meta = catalogByProgram && catalogByProgram[programId];
    const giftEvent = new CustomEvent("seham:gift-selected", {
      bubbles: true,
      cancelable: true,
      detail: {
        programId: programId,
        giftSlug: meta ? meta.slug : null,
        checkoutAvailable: meta ? meta.checkoutAvailable === true : false,
      },
    });
    if (dialog.dispatchEvent(giftEvent) && status) status.textContent = pendingCopy;

    const api = window.SehamAcademyApi;
    if (!api || !meta || !meta.slug) return;
    const key = `gift-${meta.slug}-${Date.now()}`;
    api
      .giftCheckout({ giftSlug: meta.slug, currency: "ILS" }, key)
      .catch(function () {
        /* expected while payments are disabled — pending copy already shown */
      });
  });

  if (document.querySelector('meta[name="seham-api-base"]')) loadGiftCatalog();
  syncSelection();
})();
