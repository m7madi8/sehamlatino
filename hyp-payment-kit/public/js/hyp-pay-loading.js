/**
 * Immediate full-screen feedback while Hyp checkout session is prepared.
 * Keep visible through redirect; hide only on error / cancel.
 */
(function (global) {
  if (global.nawalHypPayLoading) return;

  var ROOT_ID = 'ny-hyp-loading';
  var COPY = {
    en: {
      saving: {
        title: 'Preparing your booking…',
        body: 'Saving your details securely.',
        hint: 'This usually takes a few seconds',
      },
      opening: {
        title: 'Opening secure payment…',
        body: 'Connecting to Hyp — card, Apple Pay, Google Pay, bit.',
        hint: 'Please keep this page open',
      },
      redirect: {
        title: 'Almost there…',
        body: 'Taking you to the payment page now.',
        hint: 'Do not close or refresh',
      },
    },
    ar: {
      saving: {
        title: 'عم نحضّر حجزكِ…',
        body: 'نحفظ بياناتك بأمان.',
        hint: 'عادةً بياخذ ثواني قليلة',
      },
      opening: {
        title: 'عم نفتح الدفع الآمن…',
        body: 'اتصال مع Hyp — بطاقة، Apple Pay، Google Pay، bit.',
        hint: 'خلي الصفحة مفتوحة',
      },
      redirect: {
        title: 'خلصت تقريباً…',
        body: 'عم نحوّلكِ لصفحة الدفع الآن.',
        hint: 'لا تسكري أو تحدّثي الصفحة',
      },
    },
  };

  var root = null;
  var titleEl = null;
  var bodyEl = null;
  var hintEl = null;
  var phase = 'opening';
  var open = false;

  function lang() {
    return document.documentElement.getAttribute('lang') === 'en' ? 'en' : 'ar';
  }

  function ensure() {
    if (root && document.body.contains(root)) return root;
    root = document.getElementById(ROOT_ID);
    if (!root) {
      root = document.createElement('div');
      root.id = ROOT_ID;
      root.className = 'ny-hyp-loading';
      root.hidden = true;
      root.setAttribute('role', 'status');
      root.setAttribute('aria-live', 'assertive');
      root.innerHTML =
        '<div class="ny-hyp-loading__card">' +
        '<div class="ny-hyp-loading__spinner" aria-hidden="true"></div>' +
        '<p class="ny-hyp-loading__title"></p>' +
        '<p class="ny-hyp-loading__body"></p>' +
        '<p class="ny-hyp-loading__hint"></p>' +
        '</div>';
      document.body.appendChild(root);
    }
    titleEl = root.querySelector('.ny-hyp-loading__title');
    bodyEl = root.querySelector('.ny-hyp-loading__body');
    hintEl = root.querySelector('.ny-hyp-loading__hint');
    return root;
  }

  function paint(nextPhase) {
    phase = nextPhase || phase || 'opening';
    var pack = (COPY[lang()] || COPY.ar)[phase] || COPY.ar.opening;
    ensure();
    if (titleEl) titleEl.textContent = pack.title;
    if (bodyEl) bodyEl.textContent = pack.body;
    if (hintEl) hintEl.textContent = pack.hint;
  }

  function show(nextPhase) {
    paint(typeof nextPhase === 'string' ? nextPhase : (nextPhase && nextPhase.phase) || 'opening');
    ensure();
    root.hidden = false;
    open = true;
    document.documentElement.classList.add('ny-hyp-loading-active');
    window.requestAnimationFrame(function () {
      if (root) root.classList.add('is-open');
    });
  }

  function hide() {
    if (!root) return;
    open = false;
    root.classList.remove('is-open');
    document.documentElement.classList.remove('ny-hyp-loading-active');
    window.setTimeout(function () {
      if (!open && root) root.hidden = true;
    }, 220);
  }

  document.addEventListener('nawal:langchange', function () {
    if (open) paint(phase);
  });

  global.nawalHypPayLoading = {
    show: show,
    hide: hide,
    setPhase: paint,
    isOpen: function () {
      return open;
    },
  };
})(window);
