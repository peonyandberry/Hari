/* ============================================
   habits.js
   Habit business logic: daily/weekly habits,
   completion records (unique per habit+date),
   streak calculation, weekly percentage.
   ============================================ */

const Habits = {
  COLLECTION: "habits",

  FREQUENCIES: ["daily", "weekly"],
  CATEGORIES: ["Health", "Learning", "Personal", "Work"],

  getAll() {
    return Db.list(this.COLLECTION);
  },

  getById(id) {
    return Db.get(this.COLLECTION, id);
  },

  /**
   * Create a habit.
   * @param {object} data - { title, frequency, category, description? }
   * @returns {object}
   */
  add(data) {
    const title = (data.title || "").trim();
    if (!title) throw new Error("Habit title is required");
    return Db.create(this.COLLECTION, {
      title,
      description: (data.description || "").trim(),
      frequency: data.frequency === "weekly" ? "weekly" : "daily",
      category: data.category || "Personal",
      completions: [], // [{ date: "YYYY-MM-DD" }] — unique per date
    });
  },

  /**
   * Update habit fields (title/frequency/category/description).
   * Completion history is preserved.
   */
  update(id, changes) {
    const habit = this.getById(id);
    if (!habit) return null;
    const patch = { ...changes };
    if (patch.title !== undefined) {
      patch.title = patch.title.trim();
      if (!patch.title) throw new Error("Habit title is required");
    }
    if (patch.description !== undefined) patch.description = patch.description.trim();
    if (patch.frequency && !this.FREQUENCIES.includes(patch.frequency)) patch.frequency = "daily";
    return Db.update(this.COLLECTION, id, patch);
  },

  delete(id) {
    return Db.remove(this.COLLECTION, id);
  },

  /**
   * Toggle completion for a habit on a date.
   * Uniqueness is enforced: a habit+date pair appears at most once.
   * @param {string} id
   * @param {string} [date] defaults to today (local)
   * @returns {{habit: object, done: boolean}}
   */
  toggleCompletion(id, date = Planner.dayKey()) {
    const habit = this.getById(id);
    if (!habit) return { habit: null, done: false };
    const completions = (habit.completions || []).filter((c) => c.date !== date);
    const nowDone = !(habit.completions || []).some((c) => c.date === date);
    if (nowDone) completions.push({ date });
    const updated = Db.update(this.COLLECTION, id, { completions });
    return { habit: updated, done: nowDone };
  },

  isDone(habit, date = Planner.dayKey()) {
    return (habit.completions || []).some((c) => c.date === date);
  },

  /**
   * Consecutive-day streak ending today (or yesterday, so today's
   * pending habit doesn't reset the count). Only meaningful for
   * daily habits; weekly habits return their best weekly run * 1.
   * @param {object} habit
   * @returns {number}
   */
  streak(habit) {
    const dates = new Set((habit.completions || []).map((c) => c.date));
    if (!dates.size) return 0;
    let streak = 0;
    const cursor = new Date();
    // If today isn't done, start checking from yesterday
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
   * Completion percentage over the last 7 days (daily habits),
   * or count of completions this ISO week (weekly habits).
   */
  weeklyPercent(habit) {
    const keys = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      keys.push(Planner.dayKey(d));
    }
    const done = keys.filter((k) => this.isDone(habit, k)).length;
    if (habit.frequency === "weekly") {
      return { done, possible: 1, percent: done > 0 ? 100 : 0 };
    }
    return { done, possible: 7, percent: Math.round((done / 7) * 100) };
  },

  /**
   * Last 28 days as a mini calendar grid: [{ date, done }]
   */
  history(habit, days = 28) {
    const out = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = Planner.dayKey(d);
      out.push({ date: key, done: this.isDone(habit, key) });
    }
    return out;
  },

  stats() {
    const habits = this.getAll();
    const today = Planner.dayKey();
    return {
      total: habits.length,
      doneToday: habits.filter((h) => this.isDone(h, today)).length,
      bestStreak: habits.reduce((max, h) => Math.max(max, this.streak(h)), 0),
    };
  },

  seedIfEmpty() {
    if (this.getAll().length > 0) return;
    const h1 = this.add({ title: "Drink 2L water", frequency: "daily", category: "Health", description: "Stay hydrated throughout the day." });
    const h2 = this.add({ title: "Read 20 minutes", frequency: "daily", category: "Learning" });
    const h3 = this.add({ title: "Weekly review", frequency: "weekly", category: "Personal" });
    // Give h2 a 3-day history (today + previous 2 days)
    for (let i = 0; i < 3; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      if (!this.isDone(h2, Planner.dayKey(d))) this.toggleCompletion(h2.id, Planner.dayKey(d));
      h2 = this.getById(h2.id);
    }
    // h1: done yesterday, not today
    const yest = new Date();
    yest.setDate(yest.getDate() - 1);
    this.toggleCompletion(h1.id, Planner.dayKey(yest));
    this.toggleCompletion(h3.id);
  },
};
