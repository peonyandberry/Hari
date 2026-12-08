/* ============================================
   reminders.js
   Smart reminders: evaluates live data to build
   the notification list (deadlines, overdue,
   activities), tracks read/unread state, and
   supports optional browser notifications.
   In-app notifications always work; browser push
   only when the user grants permission.
   ============================================ */

const Reminders = {
  READ_KEY: "remindersRead", // array of read notification keys

  /* ---------- Notification model ---------- */

  /**
   * Build the current notification list from live data.
   * Each item: { key, icon, title, body, date, urgent, route }
   */
  collect() {
    const items = [];
    const today = Planner.dayKey();

    // Overdue tasks
    Tasks.getAll()
      .filter((t) => t.status !== "done" && t.due && t.due < today)
      .forEach((t) => {
        items.push({
          key: `overdue-task:${t.id}:${t.due}`,
          icon: "⚠️",
          title: `Overdue task: ${t.title}`,
          body: `Was due ${formatDate(t.due)} — still open.`,
          date: t.due,
          urgent: true,
          route: "tasks",
        });
      });

    // Tasks due today / tomorrow
    Tasks.getAll()
      .filter((t) => t.status !== "done" && (t.due === today || t.due === Planner.dayKey(new Date(Date.now() + 86400000))))
      .forEach((t) => {
        const due = t.due === today ? "today" : "tomorrow";
        items.push({
          key: `due-task:${t.id}:${t.due}`,
          icon: "📋",
          title: `Task due ${due}: ${t.title}`,
          body: `${t.category} · ${t.priority} priority`,
          date: t.due,
          urgent: t.due === today,
          route: "tasks",
        });
      });

    // Project deadlines within 7 days or overdue
    Projects.getAll()
      .filter((p) => p.end && p.status !== "completed" && p.end <= Planner.dayKey(new Date(Date.now() + 7 * 86400000)))
      .forEach((p) => {
        const overdue = p.end < today;
        items.push({
          key: `project:${p.id}:${p.end}`,
          icon: "📁",
          title: `${overdue ? "Project deadline passed" : "Project deadline near"}: ${p.name}`,
          body: `${overdue ? "Was" : "Due"} ${formatDate(p.end)} · ${Projects.STATUS_LABELS[p.status]}`,
          date: p.end,
          urgent: overdue,
          route: "projects",
        });
      });

    // Goal deadlines within 7 days or overdue
    Goals.getAll()
      .filter((g) => g.deadline && !Goals.isComplete(g) && g.deadline <= Planner.dayKey(new Date(Date.now() + 7 * 86400000)))
      .forEach((g) => {
        const overdue = Goals.isOverdue(g);
        items.push({
          key: `goal:${g.id}:${g.deadline}`,
          icon: "🎯",
          title: `${overdue ? "Goal deadline passed" : "Goal deadline near"}: ${g.title}`,
          body: `${Goals.percent(g)}% complete · ${Goals.TYPE_LABELS[g.type]}`,
          date: g.deadline,
          urgent: overdue,
          route: "goals",
        });
      });

    // Today's planner activities (upcoming reminders)
    Planner.forDay(today)
      .filter((ev) => !ev.done)
      .forEach((ev) => {
        items.push({
          key: `activity:${ev.id}:${ev.date}`,
          icon: "🕐",
          title: `Scheduled today: ${ev.title}`,
          body: ev.start ? `${ev.start}${ev.end ? "–" + ev.end : ""} · ${ev.category}` : ev.category,
          date: ev.date,
          urgent: false,
          route: "planner",
        });
      });

    return items.sort((a, b) => a.date.localeCompare(b.date) || (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0));
  },

  /* ---------- Read/unread ---------- */

  _readKeys() {
    return Storage.load(this.READ_KEY, []);
  },

  markRead(key) {
    const read = this._readKeys();
    if (!read.includes(key)) {
      read.push(key);
      Storage.save(this.READ_KEY, read.slice(-500)); // cap the list
    }
  },

  markAllRead() {
    const keys = this.collect().map((n) => n.key);
    Storage.save(this.READ_KEY, keys);
  },

  unreadCount() {
    const read = new Set(this._readKeys());
    return this.collect().filter((n) => !read.has(n.key)).length;
  },

  /* ---------- Preferences ---------- */

  PREFS_KEY: "reminderPrefs",

  getPrefs() {
    const p = Storage.load(this.PREFS_KEY, {});
    return {
      tasks: p.tasks !== false,
      projects: p.projects !== false,
      goals: p.goals !== false,
      activities: p.activities !== false,
      browserPush: p.browserPush === true, // default OFF
    };
  },

  savePrefs(patch) {
    const next = { ...this.getPrefs(), ...patch };
    Storage.save(this.PREFS_KEY, next);
    return next;
  },

  /**
   * Filtered by user preferences.
   */
  collectFiltered() {
    const prefs = this.getPrefs();
    return this.collect().filter((n) => {
      if (n.key.startsWith("overdue-task") || n.key.startsWith("due-task")) return prefs.tasks;
      if (n.key.startsWith("project")) return prefs.projects;
      if (n.key.startsWith("goal")) return prefs.goals;
      if (n.key.startsWith("activity")) return prefs.activities;
      return true;
    });
  },

  /* ---------- Browser push (permission-aware) ---------- */

  pushSupported() {
    return typeof Notification !== "undefined";
  },

  pushPermission() {
    return this.pushSupported() ? Notification.permission : "unsupported";
  },

  /**
   * Request browser notification permission.
   * @returns {Promise<string>} the resulting permission state
   */
  async requestPermission() {
    if (!this.pushSupported()) return "unsupported";
    if (Notification.permission === "granted" || Notification.permission === "denied") {
      return Notification.permission; // can't re-request after denial
    }
    return await Notification.requestPermission();
  },

  /**
   * Send a browser push notification if permission is granted
   * AND the user enabled browser notifications.
   */
  push(title, body) {
    if (!this.getPrefs().browserPush) return false;
    if (this.pushPermission() !== "granted") return false;
    try {
      new Notification(title, { body, silent: true });
      return true;
    } catch {
      return false;
    }
  },
};
