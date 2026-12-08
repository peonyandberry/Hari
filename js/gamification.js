/* ============================================
   gamification.js
   XP and achievement engine.

   Integrity rules:
   - XP is awarded ONLY from persisted completion
     events (task completedAt, focus sessions,
     habits completions, goal/resource completions).
   - Deduplication: every award stores a unique
     source key (e.g. "task:<id>") — re-completing
     the same task never double-pays.
   - Healthy-balance guard: a soft daily XP cap
     discourages overworking; extra activity still
     records but caps bonus celebration.
   ============================================ */

const Gamification = {
  COLLECTION: "xpAwards",

  /** XP values per verified activity */
  XP: {
    task: 10,
    focusSession: 15,
    habitCompletion: 5,
    goalCompleted: 50,
    resourceCompleted: 40,
  },

  /** Soft daily XP cap (healthy balance) */
  DAILY_XP_CAP: 300,

  /** Level thresholds: level N needs N*100 XP total */
  level(xp) {
    return Math.max(1, Math.floor(xp / 100) + 1);
  },

  levelProgress(xp) {
    const level = this.level(xp);
    const floor = (level - 1) * 100;
    return {
      level,
      intoLevel: xp - floor,
      needed: 100,
      percent: Math.min(100, Math.round(((xp - floor) / 100) * 100)),
    };
  },

  getAll() {
    return Db.list(this.COLLECTION);
  },

  /**
   * Award XP for a source event. Idempotent per source key.
   * @param {string} sourceKey - unique key, e.g. "task:<id>"
   * @param {string} type - one of XP keys
   * @param {string} label
   * @returns {object|null} the award record, or null if already awarded
   */
  award(sourceKey, type, label, date = Planner.dayKey()) {
    const existing = this.getAll().find((a) => a.sourceKey === sourceKey);
    if (existing) return null; // duplicate protection
    const points = this.XP[type] || 0;
    if (!points) return null;
    return Db.create(this.COLLECTION, { sourceKey, type, points, label, date });
  },

  hasAward(sourceKey) {
    return this.getAll().some((a) => a.sourceKey === sourceKey);
  },

  totalXP() {
    return this.getAll().reduce((sum, a) => sum + a.points, 0);
  },

  todayXP(date = Planner.dayKey()) {
    return this.getAll().filter((a) => a.date === date).reduce((sum, a) => sum + a.points, 0);
  },

  /** True if today's XP hit the soft cap */
  dailyCapReached(date = Planner.dayKey()) {
    return this.todayXP(date) >= this.DAILY_XP_CAP;
  },

  /** Consecutive-day XP-earning streak */
  dayStreak() {
    const dates = new Set(this.getAll().map((a) => a.date));
    if (!dates.size) return 0;
    let streak = 0;
    const cursor = new Date();
    if (!dates.has(Planner.dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    for (let i = 0; i < 730; i++) {
      if (dates.has(Planner.dayKey(cursor))) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else break;
    }
    return streak;
  },

  /**
   * Badge definitions, evaluated against live stats.
   * Each badge: { id, icon, name, description, earned }
   */
  badges() {
    const xp = this.totalXP();
    const level = this.level(xp);
    const streak = this.dayStreak();
    const tasksDone = Tasks.stats().completed;
    const projectsDone = Projects.stats().completed;
    const goalsDone = Goals.getAll().filter((g) => Goals.isComplete(g)).length;
    const resourcesDone = Learning.getAll().filter((r) => r.status === "completed").length;
    const sessions = Focus.getAll().filter((s) => s.mode === "focus").length;
    const habits = Habits.getAll();
    const bestHabitStreak = habits.reduce((max, h) => Math.max(max, Habits.streak(h)), 0);

    const defs = [
      { id: "first-task", icon: "✓", name: "First Step", desc: "Complete your first task", earned: tasksDone >= 1 },
      { id: "ten-tasks", icon: "⚡", name: "Task Machine", desc: "Complete 10 tasks", earned: tasksDone >= 10 },
      { id: "first-focus", icon: "⏱", name: "Deep Diver", desc: "Finish a focus session", earned: sessions >= 1 },
      { id: "five-focus", icon: "🌊", name: "Flow Rider", desc: "Finish 5 focus sessions", earned: sessions >= 5 },
      { id: "habit-week", icon: "🔥", name: "Consistency", desc: "7-day habit streak", earned: bestHabitStreak >= 7 },
      { id: "xp-100", icon: "⭐", name: "Level 2", desc: "Reach 100 XP", earned: xp >= 100 },
      { id: "xp-300", icon: "🌟", name: "Level 4", desc: "Reach 300 XP", earned: xp >= 300 },
      { id: "streak-3", icon: "📅", name: "Momentum", desc: "Earn XP 3 days in a row", earned: streak >= 3 },
      { id: "streak-7", icon: "🏆", name: "Unstoppable", desc: "Earn XP 7 days in a row", earned: streak >= 7 },
      { id: "project-done", icon: "📁", name: "Shipped It", desc: "Complete a project", earned: projectsDone >= 1 },
      { id: "goal-done", icon: "🎯", name: "Goal Getter", desc: "Achieve a goal", earned: goalsDone >= 1 },
      { id: "learn-done", icon: "🎓", name: "Scholar", desc: "Complete a learning resource", earned: resourcesDone >= 1 },
    ];
    return defs;
  },

  /**
   * Sync XP with verified completion events.
   * Called on app boot and after data changes.
   * Records new awards for anything completed that
   * hasn't been paid yet.
   * @returns {Array<object>} newly awarded records
   */
  sync() {
    const fresh = [];
    // Tasks with completedAt
    Tasks.getAll().forEach((t) => {
      if (t.completedAt && !this.hasAward(`task:${t.id}`)) {
        const a = this.award(`task:${t.id}`, "task", t.title, t.completedAt.slice(0, 10));
        if (a) fresh.push(a);
      }
    });
    // Focus sessions
    Focus.getAll().forEach((s) => {
      if (s.mode === "focus" && !this.hasAward(`focus:${s.id}`)) {
        const a = this.award(`focus:${s.id}`, "focusSession", `Focus session — ${s.minutes} min`, s.date);
        if (a) fresh.push(a);
      }
    });
    // Habit completions (habit:date pairs)
    Habits.getAll().forEach((h) => {
      (h.completions || []).forEach((c) => {
        const key = `habit:${h.id}:${c.date}`;
        if (!this.hasAward(key)) {
          const a = this.award(key, "habitCompletion", h.title, c.date);
          if (a) fresh.push(a);
        }
      });
    });
    // Goals achieved (current >= target, once)
    Goals.getAll().forEach((g) => {
      if (Goals.isComplete(g) && !this.hasAward(`goal:${g.id}`)) {
        const a = this.award(`goal:${g.id}`, "goalCompleted", g.title, Planner.dayKey());
        if (a) fresh.push(a);
      }
    });
    // Learning resources completed
    Learning.getAll().forEach((r) => {
      if (r.status === "completed" && !this.hasAward(`resource:${r.id}`)) {
        const a = this.award(`resource:${r.id}`, "resourceCompleted", r.title, Planner.dayKey());
        if (a) fresh.push(a);
      }
    });
    return fresh;
  },

  history(limit = 15) {
    return this.getAll()
      .sort((a, b) => (b.date + (b.createdAt || "")).localeCompare(a.date + (a.createdAt || "")))
      .slice(0, limit);
  },
};
