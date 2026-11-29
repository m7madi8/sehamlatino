/**
 * Seham Academy OS — page-specific wiring (Phase 08A).
 * Requires academy-api.js + academy-messages.js; uses HttpOnly cookies only.
 */
(function () {
  "use strict";

  const api = window.SehamAcademyApi;
  const msg = window.SehamAcademyMessages;
  if (!api || !msg) return;

  const t = msg.t;

  let navStudent = null;
  let activeSubmit = false;
  let activeLessonPlayer = null;
  let courseProgressMap = new Map();

  function courseSlug() {
    return document.body.dataset.sehamCourseSlug || "bachata-lady-style";
  }

  function setStatus(el, text, isError) {
    if (!el) return;
    if (!text) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.hidden = false;
    el.textContent = text;
    el.classList.toggle("is-error", Boolean(isError));
    el.setAttribute("role", isError ? "alert" : "status");
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function mapAuthError(err) {
    if (!err || !err.isSehamApi) return t("network");
    if (err.status === 429) return t("rateLimited");
    if (err.code === "account_suspended" || err.code === "suspended") return t("suspended");
    if (err.status === 409) return t("duplicateEmail");
    if (err.code === "weak_password") return t("weakPassword");
    if (err.status === 401) return t("authFailed");
    if (err.status === 400) return t("validation");
    return err.message || t("network");
  }

  async function refreshNav() {
    const actions = document.querySelector(".head-actions");
    if (!actions) return;
    let chip = actions.querySelector("[data-academy-nav]");
    if (!chip) {
      chip = el("span", "academy-nav-badge");
      chip.dataset.academyNav = "1";
      chip.hidden = true;
      const lib = actions.querySelector(".lib-btn");
      if (lib) actions.insertBefore(chip, lib);
      else actions.appendChild(chip);
    }
    try {
      const me = await api.getMe();
      navStudent = me.student;
      chip.textContent = me.student.firstName ? `${me.student.firstName}` : t("account");
      chip.hidden = false;
    } catch {
      navStudent = null;
      chip.textContent = "";
      chip.hidden = true;
    }
  }

  function buildAuthForms(root) {
    if (root.querySelector("[data-academy-auth-built]")) return root.querySelector("[data-academy-auth-built]");
    const host = el("div", "academy-auth-panel");
    host.dataset.academyAuthBuilt = "1";
    const status = el("p", "academy-status");
    status.hidden = true;

    const modeTabs = el("div", "academy-auth-actions");
    const showLogin = el("button", "text-link");
    showLogin.type = "button";
    showLogin.textContent = t("signIn");
    const showRegister = el("button", "text-link");
    showRegister.type = "button";
    showRegister.textContent = t("register");

    const loginForm = el("form", "");
    loginForm.append(
      el("label", "", `${t("email")}`),
      Object.assign(el("input", ""), { type: "email", name: "email", required: true, autocomplete: "email" }),
      el("label", "", `${t("password")}`),
      Object.assign(el("input", ""), { type: "password", name: "password", required: true, autocomplete: "current-password" }),
    );
    const loginBtn = el("button", "btn", t("signIn"));
    loginBtn.type = "submit";
    loginForm.appendChild(loginBtn);

    const registerForm = el("form", "");
    registerForm.hidden = true;
    registerForm.append(
      el("label", "", t("firstName")),
      Object.assign(el("input", ""), { type: "text", name: "firstName", required: true }),
      el("label", "", t("lastName")),
      Object.assign(el("input", ""), { type: "text", name: "lastName", required: true }),
      el("label", "", t("email")),
      Object.assign(el("input", ""), { type: "email", name: "email", required: true }),
      el("label", "", t("password")),
      Object.assign(el("input", ""), { type: "password", name: "password", required: true, autocomplete: "new-password" }),
    );
    const registerBtn = el("button", "btn", t("register"));
    registerBtn.type = "submit";
    registerForm.appendChild(registerBtn);

    const google = el("a", "text-link", t("google"));
    google.href = api.googleStartUrl();
    google.rel = "noopener";

    const forgot = el("button", "text-link", t("forgotPassword"));
    forgot.type = "button";

    const profile = el("div", "");
    profile.hidden = true;
    const profileStatus = el("p", "academy-status");
    profileStatus.hidden = true;
    const profileForm = el("form", "");
    profileForm.append(
      el("label", "", t("firstName")),
      Object.assign(el("input", ""), { type: "text", name: "firstName", required: true }),
      el("label", "", t("lastName")),
      Object.assign(el("input", ""), { type: "text", name: "lastName", required: true }),
      el("label", "", t("email")),
      Object.assign(el("input", ""), { type: "email", name: "email", disabled: true }),
    );
    const saveBtn = el("button", "btn", t("saveProfile"));
    saveBtn.type = "submit";
    const logoutBtn = el("button", "text-link", t("signOut"));
    logoutBtn.type = "button";
    profileForm.append(saveBtn, logoutBtn);
    profile.append(profileStatus, profileForm);

    const ordersHost = el("div", "");
    ordersHost.dataset.academyOrders = "1";
    const ordersTitle = el("h2", "", t("orderLoading"));
    ordersTitle.style.fontSize = "1.1rem";
    const ordersList = el("div", "");
    ordersHost.append(ordersTitle, ordersList);

    modeTabs.append(showLogin, showRegister);
    host.append(status, modeTabs, loginForm, registerForm, google, forgot, profile, ordersHost);
    root.appendChild(host);

    showLogin.addEventListener("click", () => {
      loginForm.hidden = false;
      registerForm.hidden = true;
    });
    showRegister.addEventListener("click", () => {
      loginForm.hidden = true;
      registerForm.hidden = false;
    });

    async function submitLocked(form, btn, fn) {
      if (activeSubmit) return;
      activeSubmit = true;
      btn.disabled = true;
      setStatus(status, btn === loginBtn ? t("signingIn") : t("signingUp"), false);
      try {
        await fn();
        setStatus(status, "", false);
        await paintSession();
      } catch (err) {
        if (err.status === 503 && err.code === "google_unavailable") setStatus(status, t("googleUnavailable"), true);
        else setStatus(status, mapAuthError(err), true);
      } finally {
        activeSubmit = false;
        btn.disabled = false;
      }
    }

    loginForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const fd = new FormData(loginForm);
      submitLocked(loginForm, loginBtn, () =>
        api.login({ email: fd.get("email"), password: fd.get("password") }),
      );
    });

    registerForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const fd = new FormData(registerForm);
      submitLocked(registerForm, registerBtn, () =>
        api.register({
          firstName: fd.get("firstName"),
          lastName: fd.get("lastName"),
          email: fd.get("email"),
          password: fd.get("password"),
          preferredLanguage: api.locale(),
        }),
      );
    });

    forgot.addEventListener("click", async () => {
      const emailInput = loginForm.querySelector('input[name="email"]');
      const email = emailInput && emailInput.value;
      if (!email) {
        setStatus(status, t("validation"), true);
        return;
      }
      try {
        await api.forgotPassword(email);
        setStatus(status, t("forgotSent"), false);
      } catch (err) {
        if (err.status === 503) setStatus(status, t("forgotUnavailable"), true);
        else setStatus(status, mapAuthError(err), true);
      }
    });

    google.addEventListener("click", async (ev) => {
      try {
        const res = await fetch(google.href, { method: "GET", redirect: "manual", credentials: "include" });
        if (res.status === 503) {
          ev.preventDefault();
          setStatus(status, t("googleUnavailable"), true);
        }
      } catch {
        ev.preventDefault();
        setStatus(status, t("googleUnavailable"), true);
      }
    });

    profileForm.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (activeSubmit) return;
      activeSubmit = true;
      saveBtn.disabled = true;
      try {
        const fd = new FormData(profileForm);
        await api.patchMe({ firstName: fd.get("firstName"), lastName: fd.get("lastName") });
        setStatus(profileStatus, t("saveProfile"), false);
        await refreshNav();
      } catch (err) {
        setStatus(profileStatus, mapAuthError(err), true);
      } finally {
        activeSubmit = false;
        saveBtn.disabled = false;
      }
    });

    logoutBtn.addEventListener("click", async () => {
      if (activeSubmit) return;
      activeSubmit = true;
      setStatus(profileStatus, t("signingOut"), false);
      try {
        await api.logout();
        navStudent = null;
        await paintSession();
        await refreshNav();
      } catch (err) {
        setStatus(profileStatus, mapAuthError(err), true);
      } finally {
        activeSubmit = false;
      }
    });

    async function loadOrders() {
      ordersList.textContent = "";
      try {
        const data = await api.getOrders();
        const orders = data.orders || [];
        if (!orders.length) {
          ordersTitle.textContent = t("ordersEmpty");
          return;
        }
        ordersTitle.textContent = orders.length > 1 ? `${orders.length}` : "";
        orders.forEach((order) => {
          const row = el("p", "fine", `${order.reference} · ${order.paymentStatus || order.orderStatus}`);
          ordersList.appendChild(row);
        });
      } catch (err) {
        if (err.status === 401) ordersTitle.textContent = t("librarySignIn");
        else ordersTitle.textContent = t("network");
      }
    }

    async function paintSession() {
      const staticCtas = root.querySelectorAll(".account-copy > .btn, .account-copy > .text-link, .account-copy > .fine");
      try {
        const me = await api.getMe();
        navStudent = me.student;
        staticCtas.forEach((n) => {
          n.classList.add("academy-hidden-fallback");
          n.hidden = true;
        });
        loginForm.hidden = true;
        registerForm.hidden = true;
        google.hidden = true;
        modeTabs.hidden = true;
        forgot.hidden = true;
        profile.hidden = false;
        const fn = profileForm.querySelector('input[name="firstName"]');
        const ln = profileForm.querySelector('input[name="lastName"]');
        const em = profileForm.querySelector('input[name="email"]');
        if (fn) fn.value = me.student.firstName;
        if (ln) ln.value = me.student.lastName;
        if (em) em.value = me.student.email;
        const h1 = root.querySelector("h1");
        if (h1) {
          h1.textContent = "";
          h1.append(t("hello") + " ");
          const emEl = document.createElement("em");
          emEl.textContent = me.student.firstName;
          h1.appendChild(emEl);
        }
        await loadOrders();
      } catch (err) {
        if (err.status === 401) {
          navStudent = null;
          staticCtas.forEach((n) => {
            n.hidden = false;
          });
          profile.hidden = true;
          loginForm.hidden = false;
          registerForm.hidden = true;
          return;
        }
        setStatus(status, err.status ? mapAuthError(err) : t("network"), true);
      }
    }

    paintSession();
    return host;
  }

  function lessonProgressGlyph(status) {
    if (status === "completed") return "✓";
    if (status === "in_progress") return "▶";
    return "⌑";
  }

  function formatPercent(value) {
    if (value == null || !Number.isFinite(value)) return "";
    return `${value}%`;
  }

  function formatDuration(seconds) {
    if (!seconds || seconds <= 0) return "";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
  }

  async function hydrateLibrary() {
    let grid = document.querySelector("[data-academy-library-owned]");
    let status = document.querySelector("[data-academy-library-status]");
    const comingGrid = document.querySelector("[data-academy-library-soon]");
    if (!grid) {
      const host = document.querySelector("#main-content, .course-library-main, main");
      if (!host) return;
      if (!status) {
        status = el("p", "academy-status");
        status.dataset.academyLibraryStatus = "1";
        status.hidden = true;
        host.insertBefore(status, host.firstChild);
      }
      grid = el("div", "course-library-grid");
      grid.dataset.academyLibraryOwned = "1";
      host.insertBefore(grid, host.children[1] || null);
    }
    setStatus(status, t("libraryLoading"), false);
    try {
      const me = await api.getMe();
      navStudent = me.student;
    } catch {
      setStatus(status, t("librarySignIn"), false);
      return;
    }
    try {
      const data = await api.getLibrary();
      const owned = data.library || [];
      const cardTemplate =
        grid.querySelector(".library-card") || document.querySelector(".library-card.featured");
      while (grid.firstChild) grid.removeChild(grid.firstChild);
      const catalog = await api.getCourses();
      const courses = catalog.courses || [];
      if (!owned.length) {
        setStatus(status, t("libraryEmpty"), false);
      } else {
        setStatus(status, "", false);
        owned.forEach((row) => {
          const c = row.course;
          const clone = cardTemplate
            ? cardTemplate.cloneNode(true)
            : el("article", "library-card featured is-owned");
          clone.classList.add("is-owned");
          const title = clone.querySelector(".library-card-title");
          if (title) title.textContent = c.title || "";
          const badge = clone.querySelector(".library-card-badge");
          if (badge) badge.textContent = `${t("active")} · ${row.effectiveStatus}`;
          const meta = clone.querySelector(".library-card-meta");
          if (meta) {
            meta.textContent = "";
            const li1 = el("li", "", `${c.lessonCount || "—"} ${t("lessons")}`);
            const dur = formatDuration(c.totalDurationSeconds);
            if (dur) meta.appendChild(el("li", "", dur));
            meta.appendChild(li1);
          }
          const learn = clone.querySelector('.course-cta:not(.course-cta--cart)');
          const progress = row.progress;
          const lessonHref = `lesson.html?course=${encodeURIComponent(c.slug)}`;
          if (learn) {
            if (row.learningAccessAvailable && progress && progress.continueWatching) {
              learn.href = `${lessonHref}&lesson=${encodeURIComponent(String(progress.continueWatching.lessonId))}`;
              learn.textContent = `${t("continueWatching")} · ${progress.continueWatching.title}`;
            } else {
              learn.href = lessonHref;
            }
          }
          const cart = clone.querySelector(".course-cta--cart");
          if (cart) cart.hidden = row.learningAccessAvailable;
          if (meta && progress && row.learningAccessAvailable) {
            if (progress.eligibleLessonCount > 0) {
              meta.appendChild(
                el(
                  "li",
                  "",
                  `${progress.completedLessonCount}/${progress.eligibleLessonCount} ${t("lessons")} · ${formatPercent(progress.percentComplete) || t("progressNotStarted")}`,
                ),
              );
            }
            if (progress.lastWatchedLesson && progress.lastWatchedLesson.title) {
              meta.appendChild(el("li", "", progress.lastWatchedLesson.title));
            }
          }
          if (learn && !row.learningAccessAvailable) {
            learn.hidden = true;
          }
          grid.appendChild(clone);
        });
      }
      if (comingGrid) {
        const soon = courses.filter((c) => c.status === "coming_soon");
        const tpl = comingGrid.querySelector(".library-card.is-locked");
        comingGrid.textContent = "";
        soon.forEach((c) => {
          const node = tpl ? tpl.cloneNode(true) : el("article", "library-card is-locked");
          const h3 = node.querySelector(".library-card-title");
          if (h3) h3.textContent = c.title || "";
          const b = node.querySelector(".library-card-badge");
          if (b) b.textContent = t("comingSoon");
          comingGrid.appendChild(node);
        });
      }
    } catch (err) {
      setStatus(status, err.status === 401 ? t("librarySignIn") : t("libraryError"), true);
    }
  }

  async function hydrateCatalogCourse() {
    const slug = courseSlug();
    const status = document.querySelector("[data-academy-catalog-status]");
    try {
      const { course } = await api.getCourse(slug);
      const priceEls = document.querySelectorAll("[data-academy-price]");
      priceEls.forEach((node) => {
        const cur = node.dataset.academyCurrency;
        const row = (course.displayPrices || []).find((p) => p.currency === cur);
        if (row) node.textContent = row.displayAmount;
      });
      const title = document.querySelector("[data-academy-course-title]");
      if (title && course.title) title.textContent = course.title;
      setStatus(status, "", false);
    } catch (err) {
      if (status) setStatus(status, err.code === "not_found" ? "" : t("network"), err.code !== "not_found");
    }
  }

  async function hydrateLessonStudio() {
    const slug = new URLSearchParams(location.search).get("course") || courseSlug();
    const status = document.querySelector("[data-academy-lesson-status]");
    const sidebar = document.querySelector(".lesson-buttons");
    const playerHost = document.querySelector("[data-academy-player]");
    const locked = document.querySelector(".locked-layer");
    let entitlement = null;
    let lessons = [];
    let courseProgress = null;

    const paintSidebarProgress = () => {
      const sub = document.querySelector(".lesson-sidebar p");
      if (!sub || !courseProgress) return;
      const p = courseProgress.percentComplete;
      const label =
        p == null
          ? `${courseProgress.eligibleLessonCount} ${t("lessons")}`
          : `${formatPercent(p)} ${t("percentComplete")} · ${courseProgress.completedLessonCount}/${courseProgress.eligibleLessonCount}`;
      sub.textContent = label;
    };

    const paintLessonIndicators = () => {
      if (!sidebar) return;
      sidebar.querySelectorAll(".lesson-select").forEach((btn) => {
        const id = Number(btn.dataset.lessonId);
        const status = courseProgressMap.get(id) || "not_started";
        btn.classList.toggle("is-completed", status === "completed");
        btn.classList.toggle("is-in-progress", status === "in_progress");
        const glyph = btn.querySelector("span:last-child");
        if (glyph) glyph.textContent = lessonProgressGlyph(status);
      });
    };

    const paintPublicSyllabus = async () => {
      try {
        const data = await api.getSyllabus(slug);
        lessons = data.lessons || data.syllabus || [];
      } catch {
        return;
      }
      if (!sidebar || !lessons.length) return;
      sidebar.textContent = "";
      lessons.forEach((lesson, idx) => {
        const btn = el("button", "lesson-select");
        btn.type = "button";
        btn.dataset.lessonId = String(lesson.id);
        btn.setAttribute("aria-pressed", idx === 0 ? "true" : "false");
        btn.append(el("span", "", String(lesson.sortOrder || idx + 1).padStart(2, "0")));
        btn.append(el("span", "", lesson.title || ""));
        btn.append(el("span", "", "⌑"));
        btn.addEventListener("click", () => selectLesson(lesson.id, btn));
        sidebar.appendChild(btn);
      });
      if (lessons[0]) selectLesson(lessons[0].id, sidebar.querySelector(".lesson-select"));
    };

    const selectLesson = async (lessonId, btn) => {
      sidebar.querySelectorAll(".lesson-select").forEach((b) => {
        b.setAttribute("aria-pressed", String(b === btn));
      });
      const num = document.querySelector("#lesson-number");
      const title = document.querySelector("#lesson-title");
      const desc = document.querySelector("#lesson-description");
      if (!entitlement) {
        if (title && btn) title.textContent = btn.children[1] ? btn.children[1].textContent : "";
        return;
      }
      try {
        const { lesson } = await api.getMyLesson(lessonId);
        if (num) num.textContent = String(lesson.sortOrder || "").padStart(2, "0");
        if (title) title.textContent = lesson.title || "";
        if (desc) desc.textContent = lesson.description || "";
        await requestPlayback(lessonId);
      } catch (err) {
        setStatus(status, err.status === 403 ? t("accessDenied") : t("network"), true);
      }
    };

    const ensureRestartControl = (lessonId, progress) => {
      let bar = document.querySelector("[data-academy-lesson-restart]");
      if (!bar) {
        bar = el("div", "academy-lesson-restart");
        bar.dataset.academyLessonRestart = "1";
        const copy = document.querySelector(".lesson-preview-copy");
        if (copy) copy.appendChild(bar);
      }
      bar.textContent = "";
      if (!progress || progress.completionStatus !== "completed") {
        bar.hidden = true;
        return;
      }
      bar.hidden = false;
      const btn = el("button", "text-link", t("restartLesson"));
      btn.type = "button";
      btn.addEventListener("click", async () => {
        try {
          await api.putLessonProgress(lessonId, {
            lastPositionSeconds: 0,
            watchedDeltaSeconds: 0,
            clientReportedAt: new Date().toISOString(),
            reason: "seeked",
          });
          selectLesson(lessonId, sidebar.querySelector(`[data-lesson-id="${lessonId}"]`));
        } catch {
          /* ignore */
        }
      });
      bar.appendChild(btn);
    };

    const requestPlayback = async (lessonId) => {
      if (!playerHost) return;
      if (activeLessonPlayer) {
        activeLessonPlayer.destroy();
        activeLessonPlayer = null;
      }
      playerHost.textContent = "";
      playerHost.classList.add("is-loading");
      playerHost.hidden = false;
      if (locked) locked.hidden = true;
      let lessonProgress = null;
      try {
        const prog = await api.getLessonProgress(lessonId);
        lessonProgress = prog.progress;
        ensureRestartControl(lessonId, lessonProgress);
      } catch {
        /* progress optional until entitled */
      }
      try {
        const data = await api.getPlayback(lessonId);
        playerHost.classList.remove("is-loading");
        const PlayerCtor = window.SehamLessonPlayer;
        if (PlayerCtor) {
          activeLessonPlayer = new PlayerCtor(playerHost, {
            lessonId,
            api,
            initialProgress: lessonProgress,
            onStatus: () => {},
          });
          await activeLessonPlayer.mount(data.embedUrl);
        } else {
          const iframe = document.createElement("iframe");
          iframe.src = data.embedUrl;
          iframe.loading = "lazy";
          iframe.allow =
            "accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;";
          iframe.allowFullscreen = true;
          playerHost.appendChild(iframe);
        }
      } catch (err) {
        playerHost.classList.remove("is-loading");
        if (locked) locked.hidden = false;
        playerHost.hidden = true;
        if (err.code === "bunny_unavailable" || err.code === "video_unconfigured") {
          setStatus(status, t("bunnyUnavailable"), false);
        } else if (err.status === 403) {
          setStatus(status, t("accessDenied"), true);
        } else if (err.status === 401) {
          setStatus(status, t("sessionExpired"), true);
        } else {
          setStatus(status, t("playbackUnavailable"), true);
        }
      }
    };

    await paintPublicSyllabus();

    try {
      await api.getMe();
    } catch {
      setStatus(status, t("accessDenied"), false);
      return;
    }

    try {
      const mine = await api.getMyCourse(slug);
      entitlement = mine;
      courseProgressMap = new Map();
      (mine.lessons || []).forEach((lesson) => {
        courseProgressMap.set(lesson.id, lesson.completionStatus || "not_started");
      });
      if (mine.courseProgress) {
        courseProgress = mine.courseProgress;
        paintSidebarProgress();
      }
      try {
        const detailed = await api.getCourseProgress(slug);
        courseProgress = detailed.progress;
        (detailed.progress.lessons || []).forEach((row) => {
          courseProgressMap.set(row.lessonId, row.completionStatus);
        });
        paintSidebarProgress();
      } catch {
        /* fallback to syllabus progress flags */
      }
      if (locked) locked.hidden = true;
      const head = document.querySelector(".lesson-sidebar h2");
      if (head && mine.course) head.textContent = mine.course.title || head.textContent;
      lessons = mine.lessons || lessons;
      const initialLessonParam = new URLSearchParams(location.search).get("lesson");
      const initialLessonId = initialLessonParam ? Number(initialLessonParam) : null;
      if (sidebar && lessons.length) {
        sidebar.textContent = "";
        lessons.forEach((lesson, idx) => {
          const btn = el("button", "lesson-select");
          btn.type = "button";
          btn.dataset.lessonId = String(lesson.id);
          const activeId =
            initialLessonId && lessons.some((l) => l.id === initialLessonId)
              ? initialLessonId
              : lessons[0].id;
          btn.setAttribute("aria-pressed", lesson.id === activeId ? "true" : "false");
          btn.append(el("span", "", String(lesson.sortOrder || idx + 1).padStart(2, "0")));
          btn.append(el("span", "", lesson.title || ""));
          btn.append(
            el("span", "", lessonProgressGlyph(courseProgressMap.get(lesson.id) || "not_started")),
          );
          btn.addEventListener("click", () => selectLesson(lesson.id, btn));
          sidebar.appendChild(btn);
        });
        paintLessonIndicators();
        const pick =
          initialLessonId && lessons.some((l) => l.id === initialLessonId)
            ? initialLessonId
            : lessons[0].id;
        selectLesson(
          pick,
          sidebar.querySelector(`.lesson-select[data-lesson-id="${pick}"]`),
        );
      }
    } catch (err) {
      setStatus(status, err.status === 403 || err.status === 401 ? t("accessDenied") : t("network"), err.status !== 403);
      if (locked) locked.hidden = false;
    }
  }

  async function hydrateCheckout() {
    const slug = courseSlug();
    const status = document.querySelector("[data-academy-checkout-status]");
    const price = document.querySelector("#order-price");
    const submit = document.querySelector("[data-academy-checkout-submit]");
    try {
      const { course } = await api.getCourse(slug);
      const updatePrice = () => {
        const picked = document.querySelector('input[name="currency"]:checked');
        const cur = picked ? picked.value : "ILS";
        const row = (course.displayPrices || []).find((p) => p.currency === cur);
        if (price && row) price.textContent = row.displayAmount;
      };
      document.querySelectorAll('input[name="currency"]').forEach((x) => {
        x.addEventListener("change", updatePrice);
      });
      updatePrice();
    } catch {
      /* keep static fallback */
    }
    if (submit) {
      submit.addEventListener("click", async (ev) => {
        ev.preventDefault();
        if (activeSubmit) return;
        activeSubmit = true;
        submit.disabled = true;
        setStatus(status, t("paymentSoon"), false);
        try {
          await api.getMe();
        } catch {
          setStatus(status, t("librarySignIn"), true);
          activeSubmit = false;
          submit.disabled = false;
          return;
        }
        const picked = document.querySelector('input[name="currency"]:checked');
        const currency = picked ? picked.value : "ILS";
        const key = `checkout-${slug}-${currency}-${Date.now()}`;
        try {
          await api.checkoutSession({ courseSlug: slug, currency }, key);
        } catch (err) {
          if (err.code === "payment_provider_unavailable") setStatus(status, t("checkoutUnavailable"), false);
          else if (err.code === "already_enrolled") setStatus(status, t("alreadyEnrolled"), false);
          else if (err.code === "commerce_not_ready" || err.code === "commerce_disabled")
            setStatus(status, t("commerceNotReady"), false);
          else setStatus(status, mapAuthError(err), true);
        } finally {
          activeSubmit = false;
          submit.disabled = false;
        }
      });
    }
  }

  function courseDetailHref(slug) {
    if (slug === "bachata-lady-style") return "online-course.html";
    return `online-course.html?course=${encodeURIComponent(slug)}`;
  }

  function formatPricePair(displayPrices) {
    const ils = (displayPrices || []).find((p) => p.currency === "ILS");
    const usd = (displayPrices || []).find((p) => p.currency === "USD");
    if (ils && usd) return `${ils.displayAmount} / ${usd.displayAmount}`;
    if (ils) return ils.displayAmount;
    if (usd) return usd.displayAmount;
    return "";
  }

  function formatHours(course) {
    if (course.durationCompleteness === "unknown" || course.totalDurationSeconds == null) return null;
    const h = course.totalDurationSeconds / 3600;
    return (Math.round(h * 10) / 10).toFixed(1).replace(/\.0$/, "");
  }

  function accessMonths(course) {
    const ad = course.accessDuration;
    if (ad && ad.kind === "calendar_months" && ad.value) return String(ad.value);
    return null;
  }

  function makeFact(num, label) {
    const span = el("span");
    span.append(el("b", "", num), document.createTextNode(` ${label}`));
    return span;
  }

  function paintProductEditorial(node, course, index) {
    const cap = node.querySelector(".product-caption");
    if (cap) cap.textContent = t("availableNow").toUpperCase();
    const eyebrow = node.querySelector(".product-body .eyebrow, .product-body > .eyebrow");
    if (eyebrow) eyebrow.textContent = `${t("availableNow")} · ${course.level || ""}`.replace(/ · $/, "");
    const h3 = node.querySelector(".product-body h3");
    if (h3) h3.textContent = course.title || "";
    const desc = node.querySelector(".product-body > p:not(.eyebrow)");
    if (desc && course.shortDescription) desc.textContent = course.shortDescription;
    const facts = node.querySelector(".facts");
    if (facts) {
      facts.textContent = "";
      if (course.lessonCount != null) facts.appendChild(makeFact(String(course.lessonCount), t("lessons")));
      const hours = formatHours(course);
      if (hours) facts.appendChild(makeFact(hours, t("hours")));
      const months = accessMonths(course);
      if (months) facts.appendChild(makeFact(months, t("monthsAccess")));
    }
    const priceStrong = node.querySelector(".purchase strong");
    const priceFmt = formatPricePair(course.displayPrices);
    if (priceStrong && priceFmt) {
      priceStrong.textContent = "";
      priceStrong.setAttribute("dir", "ltr");
      const parts = priceFmt.split(" / ");
      priceStrong.append(document.createTextNode(parts[0]));
      if (parts[1]) {
        const i = el("i", "", ` / ${parts[1]}`);
        priceStrong.appendChild(i);
      }
    }
    const cta = node.querySelector(".purchase .btn");
    if (cta) {
      cta.href = courseDetailHref(course.slug);
      const label = cta.querySelector("svg") ? t("discoverCourse") : t("exploreCourse");
      const svg = cta.querySelector("svg");
      cta.textContent = "";
      cta.append(document.createTextNode(`${label} `));
      if (svg) cta.appendChild(svg);
    }
    if (course.coverImage && course.coverImage.url) {
      const img = node.querySelector(".product-media img");
      if (img) {
        img.src = course.coverImage.url;
        if (course.coverImage.alt) img.alt = course.coverImage.alt;
      }
    }
    node.dataset.academyCourseSlug = course.slug;
    node.dataset.academyCatalogIndex = String(index);
  }

  function paintComingCard(node, course, index) {
    const issue = node.querySelector(".issue");
    if (issue) issue.textContent = `${String(index + 1).padStart(2, "0")} / ${course.level || "—"}`;
    const h3 = node.querySelector("h3");
    if (h3) {
      h3.textContent = course.title || "";
      h3.removeAttribute("dir");
    }
    const p = node.querySelector("p");
    if (p) p.textContent = t("enrollNotOpen");
    const link = node.querySelector(".text-link");
    if (link) {
      link.href = "contact.html";
      link.dataset.academyCourseSlug = course.slug;
    }
    node.dataset.academyCourseSlug = course.slug;
  }

  async function hydrateCoursesListing() {
    const status = document.querySelector("[data-academy-courses-status]");
    const publishedHost = document.querySelector("[data-academy-courses-published]");
    const soonHost = document.querySelector("[data-academy-courses-soon]");
    if (!publishedHost && !soonHost) return;

    setStatus(status, t("catalogLoading"), false);

    let publishedTpl = null;
    let soonTpl = null;
    if (publishedHost) {
      const live = publishedHost.querySelector(".product-editorial");
      if (live) publishedTpl = live.cloneNode(true);
    }
    if (soonHost) {
      const liveSoon = soonHost.querySelector("article");
      if (liveSoon) soonTpl = liveSoon.cloneNode(true);
    }

    try {
      const data = await api.getCourses();
      const courses = (data.courses || []).slice().sort((a, b) => {
        const fa = a.featured ? 1 : 0;
        const fb = b.featured ? 1 : 0;
        if (fa !== fb) return fb - fa;
        return String(a.slug).localeCompare(String(b.slug));
      });
      const published = courses.filter((c) => c.status === "published");
      const soon = courses.filter((c) => c.status === "coming_soon");

      if (publishedHost && publishedTpl) {
        publishedHost.textContent = "";
        if (!published.length) {
          setStatus(status, courses.length ? "" : t("catalogEmpty"), !courses.length);
        } else {
          published.forEach((course, idx) => {
            const clone = publishedTpl.cloneNode(true);
            clone.classList.add("reveal-media");
            paintProductEditorial(clone, course, idx + 1);
            publishedHost.appendChild(clone);
          });
          setStatus(status, "", false);
        }
      }

      if (soonHost && soonTpl) {
        soonHost.textContent = "";
        soon.forEach((course, idx) => {
          const clone = soonTpl.cloneNode(true);
          paintComingCard(clone, course, idx + 1);
          soonHost.appendChild(clone);
        });
      }

      if (!courses.length) setStatus(status, t("catalogEmpty"), false);
    } catch {
      setStatus(status, t("catalogError"), true);
    }
  }

  async function hydrateHomeFeatured() {
    const host = document.querySelector("[data-academy-featured]");
    if (!host) return;
    try {
      const data = await api.getCourses();
      const featured = (data.courses || []).filter((c) => c.featured && c.status === "published")[0];
      if (!featured) return;
      const title = host.querySelector("[data-academy-featured-title], .academy-course-title");
      const link = host.querySelector("[data-academy-featured-link], .academy-btn--ghost");
      const priceRow = (featured.displayPrices || []).find((p) => p.currency === "ILS");
      const priceEl = host.querySelector("[data-academy-price-ils]");
      const priceUsd = host.querySelector("[data-academy-price-usd]");
      const usdRow = (featured.displayPrices || []).find((p) => p.currency === "USD");
      if (title) title.textContent = featured.title;
      if (priceEl && priceRow) priceEl.textContent = priceRow.displayAmount;
      if (priceUsd && usdRow) priceUsd.textContent = usdRow.displayAmount;
      if (link) link.href = featured.slug === "bachata-lady-style" ? "online-course.html" : `online-course.html?course=${featured.slug}`;
    } catch {
      /* marketing fallback */
    }
  }

  function initPage() {
    const body = document.body;
    refreshNav();
    if (body.classList.contains("page-account")) {
      const copy = document.querySelector(".account-copy");
      if (copy) buildAuthForms(copy);
    }
    if (body.classList.contains("page-library")) hydrateLibrary();
    if (body.classList.contains("page-lesson")) hydrateLessonStudio();
    if (body.classList.contains("page-online-course") || body.classList.contains("page-checkout")) hydrateCatalogCourse();
    if (body.classList.contains("page-checkout")) hydrateCheckout();
    if (body.classList.contains("page-index")) hydrateHomeFeatured();
    if (body.classList.contains("page-courses")) hydrateCoursesListing();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPage);
  } else {
    initPage();
  }
})();