/**
 * Private-lesson package metadata for in-modal selection (coaching page).
 */
(function (global) {
  "use strict";

  var PACKAGE_SLUG_ORDER = ["lady-style-single", "lady-style-pack-5", "lady-style-pack-10"];

  function sortPackages(list) {
    return (list || []).slice().sort(function (a, b) {
      var ai = PACKAGE_SLUG_ORDER.indexOf(a.slug);
      var bi = PACKAGE_SLUG_ORDER.indexOf(b.slug);
      return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
    });
  }

  function cardFromDom(slug) {
    var card = document.querySelector('[data-offering-slug="' + slug + '"]');
    if (!card) return null;
    var titleEl = card.querySelector(".coach-pack__title");
    var descEl = card.querySelector(".coach-pack__desc");
    var ilsSum = card.querySelector(".coach-pack__sum--ils");
    var usdSum = card.querySelector(".coach-pack__sum--usd");
    var ilsUnit = card.querySelector(".coach-pack__rate--ils .coach-pack__unit");
    var usdUnit = card.querySelector(".coach-pack__rate--usd .coach-pack__unit");
    return {
      slug: slug,
      title: titleEl ? titleEl.textContent.trim() : slug,
      description: descEl ? descEl.textContent.trim() : "",
      marketingPrices: {
        ilsTotal: ilsSum ? ilsSum.textContent.trim() : "",
        usdTotal: usdSum ? usdSum.textContent.trim() : "",
        ilsUnit: ilsUnit ? ilsUnit.textContent.trim() : "",
        usdUnit: usdUnit ? usdUnit.textContent.trim() : "",
      },
    };
  }

  function mergeOfferingWithDom(offering) {
    var dom = cardFromDom(offering.slug);
    var merged = {
      slug: offering.slug,
      title: offering.title || (dom && dom.title) || offering.slug,
      description: offering.description || (dom && dom.description) || "",
      sessionCount: offering.sessionCount || 1,
      pricingMode: offering.pricingMode || "quote_required",
      displayPrice: offering.displayPrice || null,
      marketingPrices: dom ? dom.marketingPrices : null,
    };
    return merged;
  }

  function domFallbackPackages() {
    return sortPackages(
      PACKAGE_SLUG_ORDER.map(function (slug) {
        var dom = cardFromDom(slug);
        if (!dom) return null;
        return {
          slug: dom.slug,
          title: dom.title,
          description: dom.description,
          sessionCount: slug === "lady-style-single" ? 1 : slug === "lady-style-pack-5" ? 5 : 10,
          pricingMode: "quote_required",
          displayPrice: null,
          marketingPrices: dom.marketingPrices,
        };
      }).filter(Boolean),
    );
  }

  function domInPersonPackages(scopeSelector) {
    var root = scopeSelector ? document.querySelector(scopeSelector) : document;
    if (!root) return [];
    var nodes = root.querySelectorAll(".lsp-price[data-in-person-package], .couples-pack[data-in-person-package]");
    var list = [];
    nodes.forEach(function (el) {
      var slug = el.getAttribute("data-in-person-package");
      if (!slug) return;
      var titleEl = el.querySelector("strong") || el.querySelector(".couples-pack__name");
      var descEl = el.querySelector(".lsp-price > div > span") || el.querySelector(".couples-pack__teaser");
      var priceEl = el.querySelector("b");
      list.push({
        slug: slug,
        title: titleEl ? titleEl.textContent.trim() : slug,
        description: descEl ? descEl.textContent.trim() : "",
        sessionCount: 1,
        serviceKind: "studio_offering",
        registrationSlug: el.getAttribute("data-registration-slug") || "bachata-lady-style-in-person",
        pricingMode: "quote_required",
        displayPrice: null,
        marketingPrices: {
          ilsTotal: priceEl ? priceEl.textContent.trim() : "",
        },
      });
    });
    return list;
  }

  function fetchPackages(pickerKey, scopeSelector) {
    if (pickerKey === "in-person-lady") {
      return Promise.resolve(domInPersonPackages(scopeSelector));
    }
    return fetchLadyStylePackages();
  }

  function fetchLadyStylePackages() {
    var api = global.SehamAcademyApi;
    if (!api || !api.getPrivateLessonOfferings) {
      return Promise.resolve(domFallbackPackages());
    }
    return api
      .getPrivateLessonOfferings()
      .then(function (res) {
        var list = (res && res.offerings) || [];
        var filtered = list.filter(function (o) {
          return PACKAGE_SLUG_ORDER.indexOf(o.slug) !== -1;
        });
        if (!filtered.length) {
          return domFallbackPackages();
        }
        return sortPackages(filtered.map(mergeOfferingWithDom));
      })
      .catch(function () {
        return domFallbackPackages();
      });
  }

  function formatPackagePriceLine(pkg, isEn) {
    if (pkg.displayPrice && pkg.displayPrice.displayAmount) {
      var per =
        pkg.sessionCount > 1
          ? " · " +
            (isEn ? pkg.sessionCount + " sessions" : pkg.sessionCount + " دروس")
          : "";
      return pkg.displayPrice.displayAmount + per;
    }
    var m = pkg.marketingPrices;
    if (m && (m.ilsTotal || m.usdTotal)) {
      var parts = [];
      if (m.ilsTotal) parts.push(m.ilsTotal);
      if (m.usdTotal) parts.push(m.usdTotal);
      if (m.ilsUnit && pkg.sessionCount > 1) parts.push(m.ilsUnit);
      return parts.join(" · ");
    }
    return isEn ? "Price confirmed after approval" : "السعر يُؤكَّد بعد موافقة سهام";
  }

  global.SehamRegistrationPackages = {
    PACKAGE_SLUG_ORDER: PACKAGE_SLUG_ORDER,
    fetchLadyStylePackages: fetchLadyStylePackages,
    fetchPackages: fetchPackages,
    domInPersonPackages: domInPersonPackages,
    formatPackagePriceLine: formatPackagePriceLine,
    sortPackages: sortPackages,
  };
})(window);