/* ============================================
   pages/focus.js
   Focus Mode page: Pomodoro timer with
   start/pause/resume/reset, custom durations,
   task/project linking, session history, stats.

   Timer accuracy: uses wall-clock timestamps
   (endTime - now), not tick counting, so the
   timer stays accurate even if ticks are delayed.
   Running state persists across page navigation
   via Storage (a snapshot of endTime etc.).
   ============================================ */

const FocusPage = {
  title: "Focus Mode",
  _tickHandle: null,

  /* ---------- Running-state persistence ---------- */
  _stateKey: "focusRunning",

  _loadRunning() {
    return Storage.load(this._stateKey, null);
  },

  _saveRunning(state) {
    if (state) Storage.save(this._stateKey, state);
    else Storage.remove(this._stateKey);
  },

  render(container) {
    const settings = Focus.getSettings();
    const running = this._loadRunning();
    const stats = Focus.stats();

    container.innerHTML = `
      <div class="page-heading">
        <div>
          <h1>Focus Mode</h1>
          <p class="page-heading__subtitle">Pomodoro timer — stay in the zone.</p>
        </div>
      </div>

      <div class="grid-2">
        <section class="card panel focus-panel" aria-label="Pomodoro timer">
          <div class="focus-modes" role="tablist" aria-label="Timer mode">
            ${Object.entries(Focus.MODES)
              .map(
                ([key, m]) => `
              <button class="focus-mode-btn ${m.color === "blue" ? "focus-mode-btn--active" : ""}" data-mode="${key}">
                ${m.label} <span class="focus-mode-btn__min">${settings[key + "Min"]}m</span>
              </button>`
              )
              .join("")}
          </div>

          <div class="focus-timer">
            <span class="focus-timer__time" id="focusTime">25:00</span>
            <span class="focus-timer__hint" id="focusHint">Ready to focus</span>
          </div>

          <div class="focus-controls">
            <button class="btn focus-start" id="focusStartBtn">Start</button>
            <button class="btn btn--ghost" id="focusResetBtn">Reset</button>
          </div>

          <details class="focus-settings">
            <summary>Custom durations</summary>
            <div class="focus-settings__grid">
              <div class="form-field">
                <label for="focusFocusMin">Focus (min)</label>
                <input type="number" id="focusFocusMin" min="1" max="180" value="${settings.focusMin}" />
              </div>
              <div class="form-field">
                <label for="focusShortMin">Short break (min)</label>
                <input type="number" id="focusShortMin" min="1" max="180" value="${settings.shortMin}" />
              </div>
              <div class="form-field">
                <label for="focusLongMin">Long break (min)</label>
                <input type="number" id="focusLongMin" min="1" max="180" value="${settings.longMin}" />
              </div>
              <div class="form-field">
                <label for="focusLongEvery">Long break every N sessions</label>
                <input type="number" id="focusLongEvery" min="2" max="10" value="${settings.longBreakEvery}" />
              </div>
            </div>
            <button class="btn btn--ghost" id="focusSaveSettings">Save durations</button>
          </details>
        </section>

        <div class="dash-col">
          <section class="card panel" aria-label="Focus statistics">
            <header class="panel__header">
              <h2>Focus Stats</h2>
              <span class="panel__note">today · this week</span>
            </header>
            <div class="focus-stats">
              <div class="focus-stat">
                <span class="focus-stat__value">${stats.todaySessions}</span>
                <span class="focus-stat__label">sessions today</span>
              </div>
              <div class="focus-stat">
                <span class="focus-stat__value">${Focus.fmtMinutes(stats.todayMinutes)}</span>
                <span class="focus-stat__label">focus time today</span>
              </div>
              <div class="focus-stat">
                <span class="focus-stat__value">${stats.weekSessions}</span>
                <span class="focus-stat__label">sessions this week</span>
              </div>
              <div class="focus-stat">
                <span class="focus-stat__value">${Focus.fmtMinutes(stats.weekMinutes)}</span>
                <span class="focus-stat__label">focus time this week</span>
              </div>
            </div>
            <div class="focus-week-bars">
              ${stats.byDay
                .map((d) => {
                  const max = Math.max(...stats.byDay.map((x) => x.minutes), 30);
                  const pct = Math.round((d.minutes / max) * 100);
                  const dayLabel = new Date(d.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" });
                  return `
                  <div class="focus-week-bar" title="${UI.esc(d.date)}: ${Focus.fmtMinutes(d.minutes)}">
                    <div class="focus-week-bar__fill" style="height:${pct}%"></div>
                    <span class="focus-week-bar__day">${dayLabel}</span>
                  </div>`;
                })
                .join("")}
            </div>
          </section>

          <section class="card panel" aria-label="Session history">
            <header class="panel__header">
              <h2>Session History</h2>
            </header>
            <ul class="task-list" id="focusHistory"></ul>
            <p class="task-list__empty" id="focusHistoryEmpty" hidden>No sessions recorded yet.</p>
          </section>
        </div>
      </div>`;

    this._mode = "focus";
    this._renderHistory();
    this.bindEvents(container);

    // Restore a running timer after navigation
    if (running && running.endAt > Date.now()) {
      this._mode = running.mode;
      this._applyModeUI();
      this._resumeFromSnapshot(running);
    }
    this._startTicking();
  },

  /* ---------- Timer core ---------- */
  _secondsLeft(mode) {
    const settings = Focus.getSettings();
    return (settings[mode + "Min"] || 25) * 60;
  },

  _isRunning: false,
  _endAt: 0,
  _mode: "focus",
  _completedInCycle: 0,

  bindEvents(container) {
    container.querySelectorAll(".focus-mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this._isRunning) {
          UI.toast("Pause or reset the timer before switching modes.", "warning");
          return;
        }
        this._mode = btn.dataset.mode;
        this._applyModeUI();
      });
    });
    container.querySelector("#focusStartBtn").addEventListener("click", () => this.onPrimary());
    container.querySelector("#focusResetBtn").addEventListener("click", () => this.reset());
    container.querySelector("#focusSaveSettings").addEventListener("click", () => {
      const next = Focus.saveSettings({
        focusMin: document.getElementById("focusFocusMin").value,
        shortMin: document.getElementById("focusShortMin").value,
        longMin: document.getElementById("focusLongMin").value,
        longBreakEvery: document.getElementById("focusLongEvery").value,
      });
      if (!this._isRunning) this._applyModeUI();
      UI.toast(`Durations saved: ${next.focusMin}m focus / ${next.shortMin}m short / ${next.longMin}m long.`, "success");
    });
  },

  _applyModeUI() {
    const mode = Focus.MODES[this._mode];
    const btn = document.querySelector(`.focus-mode-btn[data-mode="${this._mode}"]`);
    document.querySelectorAll(".focus-mode-btn").forEach((b) => b.classList.remove("focus-mode-btn--active"));
    if (btn) btn.classList.add("focus-mode-btn--active");
    document.getElementById("focusTime").textContent = this._fmt(this._secondsLeft(this._mode));
    document.getElementById("focusHint").textContent = `${mode.label} — ready`;
  },

  _fmt(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  },

  onPrimary() {
    const startBtn = document.getElementById("focusStartBtn");
    if (this._isRunning) {
      // Pause: keep the remaining time in the running snapshot
      const remaining = Math.max(0, Math.round((this._endAt - Date.now()) / 1000));
      this._isRunning = false;
      clearInterval(this._tickHandle);
      this._saveRunning({ mode: this._mode, remainingSeconds: remaining, pausedAt: Date.now(), endAt: null });
      startBtn.textContent = "Resume";
      document.getElementById("focusHint").textContent = "Paused";
    } else {
      const snapshot = this._loadRunning();
      let seconds;
      if (snapshot && snapshot.remainingSeconds != null && snapshot.mode === this._mode) {
        seconds = snapshot.remainingSeconds; // resume
      } else {
        seconds = this._secondsLeft(this._mode);
      }
      this._endAt = Date.now() + seconds * 1000;
      this._isRunning = true;
      this._saveRunning({ mode: this._mode, endAt: this._endAt, remainingSeconds: null });
      startBtn.textContent = "Pause";
      document.getElementById("focusHint").textContent = `${Focus.MODES[this._mode].label} in progress…`;
    }
  },

  _resumeFromSnapshot(snapshot) {
    if (snapshot.remainingSeconds != null) {
      // was paused
      document.getElementById("focusTime").textContent = this._fmt(snapshot.remainingSeconds);
      document.getElementById("focusStartBtn").textContent = "Resume";
      document.getElementById("focusHint").textContent = "Paused";
      return;
    }
    // was running: recompute end time from persisted endAt
    this._isRunning = true;
    this._endAt = snapshot.endAt;
    document.getElementById("focusStartBtn").textContent = "Pause";
    document.getElementById("focusHint").textContent = `${Focus.MODES[this._mode].label} in progress…`;
  },

  reset() {
    this._isRunning = false;
    clearInterval(this._tickHandle);
    this._saveRunning(null);
    document.getElementById("focusStartBtn").textContent = "Start";
    this._applyModeUI();
  },

  _startTicking() {
    clearInterval(this._tickHandle);
    this._tickHandle = setInterval(() => this._tick(), 500);
    this._tick();
  },

  _tick() {
    const timeEl = document.getElementById("focusTime");
    if (!timeEl) return; // navigated away; ticking continues harmlessly

    if (!this._isRunning) {
      // If paused, show remaining from snapshot
      const snapshot = this._loadRunning();
      if (snapshot && snapshot.remainingSeconds != null && !timeEl.textContent.startsWith(this._fmt(snapshot.remainingSeconds))) {
        timeEl.textContent = this._fmt(snapshot.remainingSeconds);
      }
      return;
    }
    const remaining = Math.max(0, Math.round((this._endAt - Date.now()) / 1000));
    timeEl.textContent = this._fmt(remaining);
    document.title = `${this._fmt(remaining)} — Focus — ProdDash`;
    if (remaining <= 0) this._complete();
  },

  _complete() {
    const finishedMode = this._mode;
    this._isRunning = false;
    this._saveRunning(null);
    clearInterval(this._tickHandle);

    if (finishedMode === "focus") {
      const minutes = Focus.getSettings().focusMin;
      try {
        Focus.record({ mode: "focus", minutes, endedAt: new Date().toISOString() });
        this._completedInCycle += 1;
        UI.toast(`Focus session complete — ${minutes} minutes recorded. Nice work!`, "success", 4500);
        // Auto-switch to break
        const settings = Focus.getSettings();
        this._mode = this._completedInCycle % settings.longBreakEvery === 0 ? "long" : "short";
      } catch (err) {
        UI.toast(err.message, "error");
      }
    } else {
      UI.toast("Break finished — ready for the next focus session?", "info", 4000);
      this._mode = "focus";
    }

    // Re-render the page if it's still visible to refresh stats/history
    if (Router.current === "focus") Router.handle(true);
    else {
      document.title = "ProdDash";
      UI.toast(`${Focus.MODES[finishedMode].label} timer finished.`, "info");
    }
  },

  _renderHistory() {
    const list = document.getElementById("focusHistory");
    if (!list) return;
    const sessions = Focus.getAll().slice(0, 10);
    list.innerHTML = sessions
      .map((s) => {
        const task = s.taskId ? Tasks.getById(s.taskId) : null;
        const when = new Date(s.endedAt);
        return `
        <li class="task-item">
          <div class="task-item__body">
            <span class="task-item__title">${Focus.MODES[s.mode].label} — ${s.minutes} min</span>
            <span class="task-item__meta">${when.toLocaleDateString()} ${when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}${task ? " · 📋 " + UI.esc(task.title) : ""}</span>
          </div>
          <span class="badge badge--low">done</span>
        </li>`;
      })
      .join("");
    document.getElementById("focusHistoryEmpty").hidden = sessions.length > 0;
  },
};
