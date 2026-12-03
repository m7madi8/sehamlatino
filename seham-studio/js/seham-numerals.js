/**
 * Seham Latino — champagne gold numerals in mixed text (AR + EN).
 * Wraps digit runs only; skips inputs, buttons, auth, and payment UI.
 */
(function () {
  "use strict";

  /* Keep decimals as one run so RTL never flips 3.5 into 5.3. */
  const DIGIT_CHUNK = /[\d\u0660-\u0669\u06F0-\u06F9]+(?:[.\u066B][\d\u0660-\u0669\u06F0-\u06F9]+)?/g;
  const HAS_DIGIT = /[\d\u0660-\u0669\u06F0-\u06F9]/;
  const WHOLE_NUMBER = /^[\d\u0660-\u0669\u06F0-\u06F9]+(?:[.\u066B][\d\u0660-\u0669\u06F0-\u06F9]+)?$/;

  const SKIP_ANCESTOR =
    "script,style,noscript,svg,textarea,input,select,option,button," +
    "#intro,.read-progress,[data-sl-num-skip]," +
    ".academy-auth-panel,[data-academy-auth-built]," +
    "[data-gift-redeem-form],.academy-checkout-payment,.academy-player__scrub";

  function scriptRoot() {
    const s = [...document.scripts].find((n) => /seham-numerals\.js/.test(n.src));
    if (!s || !s.src) return "";
    return s.src.replace(/js\/seham-numerals\.js.*$/, "");
  }

  function shouldEnhanceTextNode(node) {
    const parent = node.parentElement;
    if (!parent || parent.classList.contains("sl-num")) return false;
    if (parent.closest(SKIP_ANCESTOR)) return false;
    const root = parent.closest("[data-sl-num-scope]");
    if (root && root.getAttribute("data-sl-num-scope") === "off") return false;
    return HAS_DIGIT.test(node.nodeValue || "");
  }

  function wrapTextNode(node) {
    const text = node.nodeValue;
    if (!text || !HAS_DIGIT.test(text)) return;

    if (WHOLE_NUMBER.test(text)) {
      const host = node.parentElement;
      if (host && host.childNodes.length === 1 && !host.classList.contains("sl-num")) {
        host.classList.add("sl-num");
        host.setAttribute("dir", "ltr");
        return;
      }
    }

    const parts = [];
    let last = 0;
    let match;
    DIGIT_CHUNK.lastIndex = 0;
    while ((match = DIGIT_CHUNK.exec(text)) !== null) {
      if (match.index > last) {
        parts.push(document.createTextNode(text.slice(last, match.index)));
      }
      const span = document.createElement("span");
      span.className = "sl-num";
      span.dir = "ltr";
      span.textContent = match[0];
      parts.push(span);
      last = match.index + match[0].length;
    }
    if (last === 0) return;
    if (last < text.length) parts.push(document.createTextNode(text.slice(last)));

    const parent = node.parentNode;
    if (!parent) return;
    const frag = document.createDocumentFragment();
    parts.forEach((p) => frag.appendChild(p));
    parent.replaceChild(frag, node);
  }

  function walk(root) {
    if (!root || !root.nodeType) return;
    const start = root.nodeType === Node.DOCUMENT_NODE ? root.body || root.documentElement : root;
    if (!start || !start.ownerDocument) return;

    const pending = [];
    const walker = document.createTreeWalker(start, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return shouldEnhanceTextNode(node)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      },
    });

    while (walker.nextNode()) pending.push(walker.currentNode);
    pending.forEach(wrapTextNode);
  }

  let moTimer = 0;
  function scheduleWalk(root) {
    clearTimeout(moTimer);
    moTimer = window.setTimeout(() => walk(root || document.body), 48);
  }

  function init() {
    walk(document.body);

    if (!("MutationObserver" in window) || !document.body) return;

    const mo = new MutationObserver((records) => {
      let touched = false;
      for (const rec of records) {
        if (rec.type === "characterData") {
          if (shouldEnhanceTextNode(rec.target)) touched = true;
          continue;
        }
        if (rec.type === "childList" && (rec.addedNodes.length || rec.removedNodes.length)) {
          touched = true;
        }
      }
      if (touched) scheduleWalk(document.body);
    });

    mo.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  window.SehamNumerals = { enhance: walk, root: scriptRoot };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();