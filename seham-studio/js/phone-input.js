/* Shared gift PhoneInput. Country list comes from libphonenumber-js; names from Intl.DisplayNames. */
(function (global) {
  const PINNED = ["PS", "IL", "JO"];
  const DEFAULT_COUNTRY = "IL";
  const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
  const EASTERN_ARABIC = "۰۱۲۳۴۵۶۷۸۹";
  const PALESTINIAN_MOBILE = /^(56|59)\d{7}$/;

  function lib() {
    return global.libphonenumber || null;
  }

  function toWesternDigits(value) {
    return String(value || "").replace(/[٠-٩۰-۹]/g, function (char) {
      const arabic = ARABIC_INDIC.indexOf(char);
      if (arabic >= 0) return String(arabic);
      const eastern = EASTERN_ARABIC.indexOf(char);
      return eastern >= 0 ? String(eastern) : char;
    });
  }

  function flagSrc(iso) {
    const code = String(iso || "").toLowerCase();
    const file = code === "ac" || code === "ta" ? "sh" : code;
    return "/img/flags/" + file + ".png";
  }

  function flagMarkup(iso) {
    return '<img class="slg-phone-flag" alt="" src="' + flagSrc(iso) + '" width="20" height="15" decoding="async" />';
  }

  function localeOf(node) {
    const lang = (
      (node && (node.getAttribute("lang") || (node.closest("[lang]") && node.closest("[lang]").getAttribute("lang")))) ||
      document.documentElement.lang ||
      "ar"
    ).toLowerCase();
    return lang.startsWith("en") ? "en" : "ar";
  }

  function countryName(iso, locale) {
    try {
      const names = new Intl.DisplayNames([locale], { type: "region" });
      return names.of(iso) || iso;
    } catch (err) {
      return iso;
    }
  }

  function callingCode(iso) {
    const phoneLib = lib();
    if (!phoneLib) return "";
    return String(phoneLib.getCountryCallingCode(iso) || "");
  }

  function uniqueCountryForCallingCode(code) {
    const phoneLib = lib();
    if (!phoneLib) return "";
    const matches = phoneLib.getCountries().filter(function (country) {
      return String(phoneLib.getCountryCallingCode(country)) === code;
    });
    return matches.length === 1 ? matches[0] : "";
  }

  function palestinianDualE164(calling, national) {
    const phoneLib = lib();
    if (!phoneLib) return "";
    if (calling !== "970" && calling !== "972") return "";
    if (!PALESTINIAN_MOBILE.test(national)) return "";
    const palestine = phoneLib.parsePhoneNumberFromString("+970" + national);
    const israel = phoneLib.parsePhoneNumberFromString("+972" + national);
    if ((palestine && palestine.isValid()) || (israel && israel.isValid())) {
      return "+" + calling + national;
    }
    return "";
  }

  function parseGiftPhone(countryCode, nationalNumber, countryIso) {
    const phoneLib = lib();
    if (!phoneLib) return { ok: false };
    const selectedCode = toWesternDigits(countryCode).replace(/[^\d]/g, "");
    if (!selectedCode || selectedCode.length > 4) return { ok: false };

    let raw = toWesternDigits(nationalNumber).trim();
    if (!raw) return { ok: false };
    raw = raw.replace(/[\s\-().]/g, "");
    if (raw.indexOf("00") === 0) raw = "+" + raw.slice(2);

    const iso = String(countryIso || "").trim().toUpperCase();
    const countries = phoneLib.getCountries();
    const selectedCountry = countries.indexOf(iso) >= 0 ? iso : uniqueCountryForCallingCode(selectedCode);

    function ok(e164, code, national, country) {
      return { ok: true, e164: e164, code: "+" + code, national: national, country: country || "" };
    }

    if (raw.charAt(0) === "+") {
      const international = phoneLib.parsePhoneNumberFromString(raw);
      const intlNational = international && international.nationalNumber ? String(international.nationalNumber) : "";
      const dual = palestinianDualE164(selectedCode, intlNational);
      if (dual && international && String(international.countryCallingCode) === selectedCode) {
        return ok(dual, selectedCode, intlNational, selectedCountry);
      }
      if (international && international.isValid() && String(international.countryCallingCode) === selectedCode) {
        return ok(
          "+" + selectedCode + international.nationalNumber,
          selectedCode,
          String(international.nationalNumber),
          international.country || selectedCountry,
        );
      }
      if (international && international.isValid() && international.number) {
        return ok(
          international.number,
          String(international.countryCallingCode),
          String(international.nationalNumber),
          international.country,
        );
      }
      return { ok: false };
    }

    let national = raw.replace(/\D/g, "");
    if (national.indexOf(selectedCode) === 0 && national.length > selectedCode.length + 5) {
      national = national.slice(selectedCode.length);
    }
    national = national.replace(/^0+/, "");
    if (!national) return { ok: false };

    const dual = palestinianDualE164(selectedCode, national);
    if (dual) return ok(dual, selectedCode, national, selectedCountry);

    const parsed = selectedCountry
      ? phoneLib.parsePhoneNumberFromString(national, selectedCountry)
      : phoneLib.parsePhoneNumberFromString("+" + selectedCode + national);
    if (!parsed || !parsed.isValid() || !parsed.nationalNumber) return { ok: false };
    if (String(parsed.countryCallingCode) !== selectedCode) return { ok: false };
    return ok(
      "+" + selectedCode + parsed.nationalNumber,
      selectedCode,
      String(parsed.nationalNumber),
      parsed.country || selectedCountry,
    );
  }

  function buildCountries(locale) {
    const phoneLib = lib();
    if (!phoneLib) return [];
    const english = {};
    const arabic = {};
    phoneLib.getCountries().forEach(function (iso) {
      english[iso] = countryName(iso, "en");
      arabic[iso] = countryName(iso, "ar");
    });
    const rest = phoneLib
      .getCountries()
      .filter(function (iso) {
        return PINNED.indexOf(iso) < 0;
      })
      .sort(function (a, b) {
        return countryName(a, locale).localeCompare(countryName(b, locale), locale, { sensitivity: "base" });
      });
    return PINNED.concat(rest).map(function (iso) {
      const code = callingCode(iso);
      return {
        iso: iso,
        code: code,
        flag: flagSrc(iso),
        name: locale === "en" ? english[iso] : arabic[iso],
        nameEn: english[iso],
        nameAr: arabic[iso],
      };
    });
  }

  function matchesQuery(country, query) {
    if (!query) return true;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const digits = q.replace(/[^\d]/g, "");
    return (
      country.name.toLowerCase().indexOf(q) >= 0 ||
      country.nameEn.toLowerCase().indexOf(q) >= 0 ||
      country.nameAr.indexOf(query.trim()) >= 0 ||
      country.iso.toLowerCase().indexOf(q) >= 0 ||
      country.code.indexOf(digits || q.replace("+", "")) >= 0 ||
      ("+" + country.code).indexOf(q) >= 0
    );
  }

  function mount(root) {
    if (!root || root.dataset.phoneBound === "1") return root && root._phoneApi;
    if (!lib()) return null;
    root.dataset.phoneBound = "1";

    const locale = localeOf(root);
    const required = root.getAttribute("data-required") === "true";
    const countryField = root.getAttribute("data-country-name") || "";
    const nationalField = root.getAttribute("data-national-name") || "";
    const isoField = root.getAttribute("data-iso-name") || "";
    const labelText = root.getAttribute("data-label") || (locale === "en" ? "Phone" : "الهاتف");
    const searchLabel = locale === "en" ? "Search country or code" : "ابحثي باسم الدولة أو الرمز";
    const countries = buildCountries(locale);
    let selected = countries.find(function (row) { return row.iso === DEFAULT_COUNTRY; }) || countries[0];
    let open = false;
    let activeIndex = 0;
    let filtered = countries.slice();
    let suppressTriggerClick = false;

    root.classList.add("slg-phone");
    root.innerHTML =
      '<span class="slg-phone-label">' + labelText + "</span>" +
      '<div class="slg-phone-row">' +
      '<button type="button" class="slg-phone-country" aria-haspopup="listbox" aria-expanded="false">' +
      '<img class="slg-phone-flag" alt="" width="20" height="15" decoding="async" />' +
      '<span class="slg-phone-country-text"></span>' +
      "</button>" +
      '<input class="slg-phone-national" type="tel" inputmode="tel" autocomplete="tel-national" dir="ltr" />' +
      "</div>" +
      '<div class="slg-phone-panel" hidden>' +
      '<input class="slg-phone-search" type="search" autocomplete="off" />' +
      '<ul class="slg-phone-list" role="listbox"></ul>' +
      "</div>" +
      '<input type="hidden" />' +
      '<input type="hidden" />';

    const label = root.querySelector(".slg-phone-label");
    const trigger = root.querySelector(".slg-phone-country");
    const flag = root.querySelector(".slg-phone-flag");
    const countryText = root.querySelector(".slg-phone-country-text");
    const national = root.querySelector(".slg-phone-national");
    const panel = root.querySelector(".slg-phone-panel");
    const search = root.querySelector(".slg-phone-search");
    const list = root.querySelector(".slg-phone-list");
    const hidden = root.querySelectorAll('input[type="hidden"]');
    const codeInput = hidden[0];
    const isoInput = hidden[1];

    const uid = "slg-phone-" + Math.random().toString(36).slice(2, 8);
    trigger.id = uid + "-country";
    national.id = uid + "-national";
    search.id = uid + "-search";
    list.id = uid + "-list";
    label.setAttribute("for", national.id);
    trigger.setAttribute("aria-controls", list.id);
    trigger.setAttribute("aria-label", locale === "en" ? "Country code" : "رمز الدولة");
    national.setAttribute("aria-label", labelText);
    national.name = nationalField;
    national.required = required;
    national.placeholder = locale === "en" ? "Phone number" : "رقم الهاتف";
    search.placeholder = searchLabel;
    search.setAttribute("aria-label", searchLabel);
    codeInput.name = countryField;
    isoInput.name = isoField || countryField + "Iso";

    function syncHidden() {
      codeInput.value = "+" + selected.code;
      isoInput.value = selected.iso;
    }

    function renderTrigger() {
      flag.src = selected.flag;
      flag.alt = "";
      countryText.innerHTML =
        '<span class="slg-phone-name">' + selected.name + '</span> <span class="slg-phone-dial" dir="ltr">+' + selected.code + "</span>";
      trigger.setAttribute("aria-expanded", open ? "true" : "false");
      syncHidden();
    }

    function renderList() {
      list.innerHTML = filtered
        .map(function (country, index) {
          const selectedAttr = country.iso === selected.iso ? ' aria-selected="true"' : ' aria-selected="false"';
          const active = index === activeIndex ? " is-active" : "";
          return (
            '<li class="slg-phone-option' + active + '" role="option" id="' + uid + "-opt-" + index + '" data-iso="' + country.iso + '"' + selectedAttr + ">" +
            flagMarkup(country.iso) +
            '<span class="slg-phone-name">' + country.name + "</span>" +
            '<span class="slg-phone-dial" dir="ltr">+' + country.code + "</span>" +
            "</li>"
          );
        })
        .join("");
      const active = list.querySelector(".is-active");
      if (active) {
        trigger.setAttribute("aria-activedescendant", active.id);
        search.setAttribute("aria-activedescendant", active.id);
        active.scrollIntoView({ block: "nearest" });
      }
    }

    function setOpen(next) {
      open = next;
      panel.hidden = !open;
      root.classList.toggle("is-open", open);
      trigger.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        filtered = countries.slice();
        search.value = "";
        activeIndex = Math.max(0, filtered.findIndex(function (row) { return row.iso === selected.iso; }));
        renderList();
        search.focus();
      }
    }

    function choose(iso) {
      const next = countries.find(function (row) { return row.iso === iso; });
      if (!next) return;
      selected = next;
      renderTrigger();
      setOpen(false);
      suppressTriggerClick = true;
      window.setTimeout(function () {
        suppressTriggerClick = false;
      }, 350);
      national.focus();
      root.dispatchEvent(new Event("input", { bubbles: true }));
      root.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function read() {
      return parseGiftPhone("+" + selected.code, national.value, selected.iso);
    }

    trigger.addEventListener("click", function (event) {
      if (suppressTriggerClick) {
        suppressTriggerClick = false;
        event.preventDefault();
        return;
      }
      setOpen(!open);
    });
    trigger.addEventListener("keydown", function (event) {
      if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        setOpen(true);
      }
    });
    search.addEventListener("input", function () {
      filtered = countries.filter(function (country) {
        return matchesQuery(country, search.value);
      });
      activeIndex = 0;
      renderList();
    });
    search.addEventListener("keydown", function (event) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        activeIndex = Math.min(filtered.length - 1, activeIndex + 1);
        renderList();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        activeIndex = Math.max(0, activeIndex - 1);
        renderList();
      } else if (event.key === "Enter") {
        event.preventDefault();
        if (filtered[activeIndex]) choose(filtered[activeIndex].iso);
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        trigger.focus();
      } else if (event.key === "Home") {
        event.preventDefault();
        activeIndex = 0;
        renderList();
      } else if (event.key === "End") {
        event.preventDefault();
        activeIndex = Math.max(0, filtered.length - 1);
        renderList();
      }
    });
    list.addEventListener("mousedown", function (event) {
      const option = event.target.closest("[data-iso]");
      if (!option) return;
      event.preventDefault();
      choose(option.getAttribute("data-iso"));
    });
    national.addEventListener("input", function () {
      root.dispatchEvent(new Event("input", { bubbles: true }));
    });
    document.addEventListener("click", function (event) {
      if (!open) return;
      if (!root.contains(event.target)) setOpen(false);
    });
    root.addEventListener("keydown", function (event) {
      if (event.key !== "Escape" || !open) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.focus();
    });

    renderTrigger();
    const api = {
      read: read,
      isValid: function () {
        if (!required && !String(national.value || "").trim()) return true;
        return read().ok === true;
      },
      getCountry: function () {
        return selected;
      },
      setCountry: function (iso) {
        choose(iso);
      },
    };
    root._phoneApi = api;
    return api;
  }

  function mountAll(scope) {
    const nodes = (scope || document).querySelectorAll("[data-phone-input]");
    const apis = [];
    nodes.forEach(function (node) {
      const api = mount(node);
      if (api) apis.push(api);
    });
    return apis;
  }

  global.SehamPhoneInput = {
    mount: mount,
    mountAll: mountAll,
    parse: parseGiftPhone,
    toWesternDigits: toWesternDigits,
  };
})(window);
