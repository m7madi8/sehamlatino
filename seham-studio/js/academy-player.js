/**
 * Bunny Stream player.js integration + throttled progress persistence.
 * Uses official player.js events (ready, play, pause, timeupdate, seeked, ended, error).
 * Fixture mode: data-seham-player-fixture on [data-academy-player] for E2E without live Bunny.
 */
(function (global) {
  "use strict";

  const PERSIST_INTERVAL_MS = 25000
  const WATCH_SAMPLE_CAP_SECONDS = 5

  /** Fixture player is allowed only on loopback with server-injected test meta — never via public query params. */
  function isPlayerFixtureAllowed(host) {
    if (!host || typeof global.location === "undefined") return false;
    const hn = global.location.hostname || "";
    if (hn !== "127.0.0.1" && hn !== "localhost") return false;
    const meta = document.querySelector('meta[name="seham-internal-test-fixtures"]');
    if (!meta || meta.getAttribute("content") !== "isolated-e2e-only") return false;
    return host.getAttribute("data-seham-player-fixture-internal") === "1";
  }

  function loadPlayerJs() {
    return new Promise((resolve, reject) => {
      if (global.playerjs && global.playerjs.Player) {
        resolve(global.playerjs)
        return
      }
      const existing = document.querySelector('script[data-seham-playerjs]')
      if (existing) {
        existing.addEventListener("load", () => resolve(global.playerjs))
        existing.addEventListener("error", reject)
        return
      }
      const script = document.createElement("script")
      script.src = "https://assets.mediadelivery.net/playerjs/player-0.1.0.min.js"
      script.async = true
      script.dataset.sehamPlayerjs = "1"
      script.onload = () => resolve(global.playerjs)
      script.onerror = () => reject(new Error("playerjs_load_failed"))
      document.head.appendChild(script)
    })
  }

  function SehamLessonPlayer(host, options) {
    this.host = host
    this.lessonId = options.lessonId
    this.api = options.api
    this.onStatus = options.onStatus || function () {}
    this.iframe = null
    this.player = null
    this.destroyed = false
    this.playing = false
    this.lastPosition = 0
    this.lastDuration = null
    this.watchedPending = 0
    this.lastSamplePosition = 0
    this.lastSampleAt = 0
    this.persistTimer = null
    this.inFlight = false
    this.resumeApplied = false
    this.savedProgress = options.initialProgress || null
    this.fixture = isPlayerFixtureAllowed(host)
    if (host.hasAttribute("data-seham-player-fixture")) {
      host.removeAttribute("data-seham-player-fixture")
    }
  }

  SehamLessonPlayer.prototype.mount = async function (embedUrl) {
    const self = this
    this.host.textContent = ""
    this.iframe = document.createElement("iframe")
    const bust = `${embedUrl}${embedUrl.includes("?") ? "&" : "?"}_seham=${Date.now()}`
    this.iframe.src = bust
    this.iframe.loading = "lazy"
    this.iframe.title = "Lesson video"
    this.iframe.allow = "accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
    this.iframe.allowFullscreen = true
    this.host.appendChild(this.iframe)

    if (this.fixture) {
      this._wireFixture()
      return
    }

    try {
      const playerjs = await loadPlayerJs()
      this.player = new playerjs.Player(this.iframe)
      this.player.on("ready", function () {
        self._maybeResume()
      })
      this.player.on("play", function () {
        self.playing = true
        self.lastSampleAt = Date.now()
        self.lastSamplePosition = self.lastPosition
        self._armPersistTimer()
      })
      this.player.on("pause", function () {
        self.playing = false
        self._sampleWatch()
        self.persist("pause")
      })
      this.player.on("timeupdate", function (data) {
        const timing = typeof data === "string" ? JSON.parse(data) : data
        if (!timing || typeof timing.seconds !== "number") return
        self.lastPosition = timing.seconds
        if (typeof timing.duration === "number" && timing.duration > 0) {
          self.lastDuration = timing.duration
        }
        self._sampleWatch()
      })
      this.player.on("seeked", function () {
        self._sampleWatch()
        self.persist("seeked")
      })
      this.player.on("ended", function () {
        self.playing = false
        self._sampleWatch()
        self.persist("ended")
      })
      this.player.on("error", function () {
        self.onStatus("playback_error", true)
      })
    } catch {
      this.onStatus("player_unavailable", true)
    }

    document.addEventListener("visibilitychange", this._onVisibility = () => {
      if (document.visibilityState === "hidden") this.persist("visibility")
    })
    global.addEventListener("pagehide", this._onPageHide = () => {
      this.persist("unload")
    })
  }

  SehamLessonPlayer.prototype._wireFixture = function () {
    const self = this
    const panel = document.createElement("div")
    panel.className = "academy-player-fixture"
    panel.dataset.sehamFixture = "1"
    panel.innerHTML =
      '<p data-fixture-label>Fixture player</p><button type="button" data-fixture-play>Play</button>'
    this.host.appendChild(panel)
    let tick = null
    panel.querySelector("[data-fixture-play]").addEventListener("click", function () {
      self.playing = true
      self.lastDuration = self.lastDuration || 120
      self._armPersistTimer()
      if (tick) return
      tick = setInterval(function () {
        if (!self.playing) return
        self.lastPosition = Math.min((self.lastPosition || 0) + 1, self.lastDuration)
        self._sampleWatch()
        if (self.lastPosition >= self.lastDuration) {
          clearInterval(tick)
          tick = null
          self.playing = false
          self.persist("ended")
        }
      }, 1000)
    })
    self._maybeResume()
  }

  SehamLessonPlayer.prototype._maybeResume = function () {
    if (this.resumeApplied || !this.savedProgress) return
    const resume = this.savedProgress.resumePositionSeconds
    if (resume == null || resume <= 0) {
      this.resumeApplied = true
      return
    }
    if (this.savedProgress.completionStatus === "completed") {
      this.resumeApplied = true
      return
    }
    this.resumeApplied = true
    if (this.fixture) {
      this.lastPosition = resume
      return
    }
    if (this.player && this.player.setCurrentTime) {
      try {
        this.player.setCurrentTime(resume)
      } catch {
        /* best effort */
      }
    }
  }

  SehamLessonPlayer.prototype._armPersistTimer = function () {
    const self = this
    if (this.persistTimer) return
    this.persistTimer = setInterval(function () {
      if (self.playing) self.persist("heartbeat")
    }, PERSIST_INTERVAL_MS)
  }

  SehamLessonPlayer.prototype._sampleWatch = function () {
    if (!this.playing) return
    const now = Date.now()
    if (!this.lastSampleAt) {
      this.lastSampleAt = now
      this.lastSamplePosition = this.lastPosition
      return
    }
    const elapsed = (now - this.lastSampleAt) / 1000
    if (elapsed < 0.5) return
  const moved = Math.abs(this.lastPosition - this.lastSamplePosition)
    if (moved < 0.4 && elapsed <= WATCH_SAMPLE_CAP_SECONDS + 2) {
      this.watchedPending += Math.min(elapsed, WATCH_SAMPLE_CAP_SECONDS)
    }
    this.lastSampleAt = now
    this.lastSamplePosition = this.lastPosition
  }

  SehamLessonPlayer.prototype.persist = function (reason) {
    if (this.destroyed || !this.api || !this.lessonId) return
    if (this.inFlight) return
    const delta = this.watchedPending
    this.watchedPending = 0
    const body = {
      lastPositionSeconds: Math.max(0, this.lastPosition || 0),
      durationSeconds: this.lastDuration,
      watchedDeltaSeconds: delta > 0 ? delta : undefined,
      clientReportedAt: new Date().toISOString(),
      playing: this.playing,
      reason: reason,
    }
    this.inFlight = true
    const self = this
    this.api
      .putLessonProgress(this.lessonId, body)
      .then(function (res) {
        if (res && res.progress) self.savedProgress = res.progress
      })
      .catch(function () {
        /* keep local playback; server remains authoritative on next read */
      })
      .finally(function () {
        self.inFlight = false
      })
  }

  SehamLessonPlayer.prototype.destroy = function () {
    this.destroyed = true
    this.persist("pause")
    if (this.persistTimer) clearInterval(this.persistTimer)
    if (this._onVisibility) document.removeEventListener("visibilitychange", this._onVisibility)
    if (this._onPageHide) global.removeEventListener("pagehide", this._onPageHide)
    if (this.host) this.host.textContent = ""
    this.player = null
    this.iframe = null
  }

  global.SehamLessonPlayer = SehamLessonPlayer
})(window)