/* ============================================
   focus.js
   Focus Mode business logic: pomodoro sessions,
   settings, and statistics.

   Timer state itself lives in pages/focus.js
   (in-memory + persisted running-state so it
   survives navigation). Sessions are stored via Db.
   ============================================ */

const Focus = {
  COLLECTION: "focusSessions",
  SETTINGS_KEY: "focusSettings",

  MODES: {
    focus: { label: "Focus", defaultMin: 25, color: "blue" },
    short: { label: "Short Break", defaultMin: 5, color: "green" },
    long: { label: "Long Break", defaultMin: 15, color: "purple" },
  },

  /* ---------- Settings (persisted via storage.js) ---------- */
  getSettings() {
    const s = Storage.load(this.SETTINGS_KEY, {});
    return {
      focusMin: Number(s.focusMin) || 25,
      shortMin: Number(s.shortMin) || 5,
      longMin: Number(s.longMin) || 15,
      longBreakEvery: Number(s.longBreakEvery) || 4,
    };
  },

  saveSettings(patch) {
    const next = { ...this.getSettings(), ...patch };
    Object.keys(next).forEach((k) => {
      next[k] = Math.max(1, Math.min(180, Number(next[k]) || 1));
    });
    Storage.save(this.SETTINGS_KEY, next);
    return next;
  },

  /* ---------- Sessions ---------- */
  getAll() {
    return Db.list(this.COLLECTION);
  },

  getById(id) {
    return Db.get(this.COLLECTION, id);
  },

  /**
   * Record a completed session.
   * @param {object} data - { mode, minutes, taskId?, projectId?, endedAt }
   * @returns {object}
   */
  record(data) {
    const minutes = Math.max(1, Math.round(Number(data.minutes) || 0));
    if (!minutes) throw new Error("Session length is required");
    return Db.create(this.COLLECTION, {
      mode: this.MODES[data.mode] ? data.mode : "focus",
      minutes,
      taskId: data.taskId || null,
      projectId: data.projectId || null,
      endedAt: data.endedAt || new Date().toISOString(),
      date: (data.endedAt || new Date().toISOString()).slice(0, 10),
    });
  },

  delete(id) {
    return Db.remove(this.COLLECTION, id);
  },

  /**
   * Sessions completed on a given day key (local).
   */
  forDay(day) {
    return this.getAll().filter((s) => s.date === day && s.mode === "focus");
  },

  /**
   * Daily + weekly stats (local time).
   */
  stats() {
    const sessions = this.getAll().filter((s) => s.mode === "focus");
    const today = Planner.dayKey();
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - 6);
    const weekKeys = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      weekKeys.push(Planner.dayKey(d));
    }
    const weekSessions = sessions.filter((s) => weekKeys.includes(s.date));
    const focusMinutesToday = this.forDay(today).reduce((sum, s) => sum + s.minutes, 0);
    const focusMinutesWeek = weekSessions.reduce((sum, s) => sum + s.minutes, 0);
    const byDay = weekKeys.map((key) => ({
      date: key,
      minutes: sessions.filter((s) => s.date === key).reduce((sum, s) => sum + s.minutes, 0),
    }));
    return {
      todaySessions: this.forDay(today).length,
      todayMinutes: focusMinutesToday,
      weekSessions: weekSessions.length,
      weekMinutes: focusMinutesWeek,
      byDay,
    };
  },

  /**
   * Human label "2h 25m" / "45m"
   */
  fmtMinutes(total) {
    const h = Math.floor(total / 60);
    const m = total % 60;
    return h ? `${h}h ${m}m` : `${m}m`;
  },
};
