(function (global) {
  "use strict";

  var TOPICS = {
    online: {
      kind: "online_course",
      slug: "bachata-lady-style",
      titleAr: "كورس ليدي ستايل أونلاين",
      titleEn: "Lady Style online course",
    },
    inPerson: {
      kind: "studio_offering",
      slug: "bachata-lady-style-in-person",
      titleAr: "حصص ليدي ستايل وجاهية",
      titleEn: "In-person Lady Style classes",
    },
    coaching: {
      kind: "private_lesson_offering",
      slug: "lady-style-single",
      titleAr: "دروس أونلاين فردية",
      titleEn: "Online private lessons",
    },
    selfDev: {
      kind: "studio_offering",
      slug: "self-development",
      titleAr: "التنمية الذاتية",
      titleEn: "Self-development coaching",
    },
    celebration: {
      kind: "studio_offering",
      slug: "bachata-lady-style-in-person",
      titleAr: "رقص الأزواج أو رقصة احتفال",
      titleEn: "Couples or celebration choreography",
    },
  };

  function isEn() {
    return (document.documentElement.lang || "ar").toLowerCase().startsWith("en");
  }

  function copy() {
    return isEn()
      ? {
          pickTopic: "Choose a topic first.",
          technicalHint: "For account, payment, or library help, email support@sehamlatino.co",
        }
      : {
          pickTopic: "اختاري موضوع الطلب أولاً.",
          technicalHint:
            "للمساعدة في الحساب أو الدفع أو مكتبتي، راسلينا على support@sehamlatino.co",
        };
  }

  function wire() {
    var select = document.getElementById("contactTopic");
    var trigger = document.getElementById("contactFormOpen");
    var status = document.getElementById("contactFormStatus");
    if (!select || !trigger) return;

    function showStatus(message) {
      if (!status) return;
      if (!message) {
        status.hidden = true;
        status.textContent = "";
        return;
      }
      status.hidden = false;
      status.textContent = message;
    }

    function applyTopic() {
      var key = select.value;
      showStatus("");
      trigger.removeAttribute("data-seham-registration-open");
      trigger.removeAttribute("data-service-kind");
      trigger.removeAttribute("data-service-slug");
      trigger.removeAttribute("data-service-title");
      trigger.disabled = false;

      if (!key) {
        trigger.disabled = true;
        return;
      }

      if (key === "support") {
        trigger.disabled = false;
        return;
      }

      var topic = TOPICS[key];
      if (!topic) return;
      var title = isEn() ? topic.titleEn : topic.titleAr;
      trigger.setAttribute("data-seham-registration-open", "");
      trigger.setAttribute("data-service-kind", topic.kind);
      trigger.setAttribute("data-service-slug", topic.slug);
      trigger.setAttribute("data-service-title", title);
      trigger.setAttribute("aria-haspopup", "dialog");
      trigger.setAttribute("aria-controls", "seham-registration-modal");
    }

    select.addEventListener("change", applyTopic);

    trigger.addEventListener("click", function (e) {
      var key = select.value;
      if (!key) {
        e.preventDefault();
        e.stopImmediatePropagation();
        showStatus(copy().pickTopic);
        select.focus();
        return;
      }
      if (key === "support") {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.location.href = "mailto:support@sehamlatino.co?subject=" + encodeURIComponent(isEn() ? "Technical support" : "دعم تقني");
        return;
      }
      if (!TOPICS[key]) {
        e.preventDefault();
        e.stopImmediatePropagation();
        showStatus(copy().pickTopic);
      }
    });

    applyTopic();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wire);
  } else {
    wire();
  }

  global.SehamContactPage = { topics: TOPICS };
})(window);