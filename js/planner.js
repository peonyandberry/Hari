/* ============================================
   planner.js
   Daily planner business logic: time-blocked
   activities for a specific date, optional link
   to tasks.
   ============================================ */

const Planner = {
  COLLECTION: "events",

  CATEGORIES: ["Focus", "Meeting", "Break", "Personal", "Learning"],

  /**
   * Local date key (YYYY-MM-DD) — uses local time, not UTC,
   * so "today" matches what the user sees.
   * @param {Date} [date]
   * @returns {string}
   */
  dayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  },

  getAll() {
    return Db.list(this.COLLECTION);
  },

  getById(id) {
    return Db.get(this.COLLECTION, id);
  },

  forDay(day) {
    return this.getAll()
      .filter((ev) => ev.date === day)
      .sort((a, b) => (a.start || "").localeCompare(b.start || ""));
  },

  upcoming(day, limit = 5) {
    return this.getAll()
      .filter((ev) => ev.date >= day && ev.date !== day) // after today, excluding today
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
      .slice(0, limit);
  },

  /**
   * Create an activity.
   * @param {object} data - { title, date, start, end, category, taskId?, notes? }
   * @returns {object}
   */
  add(data) {
    const title = (data.title || "").trim();
    if (!title) throw new Error("Activity title is required");
    if (!data.date) throw new Error("Activity date is required");
    if (data.start && data.end && data.end <= data.start) {
      throw new Error("End time must be after the start time");
    }
    return Db.create(this.COLLECTION, {
      title,
      date: data.date,
      start: data.start || "",
      end: data.end || "",
      category: data.category || "Focus",
      taskId: data.taskId || null,
      notes: (data.notes || "").trim(),
      done: false,
    });
  },

  update(id, changes) {
    const ev = this.getById(id);
    if (!ev) return null;
    const patch = { ...changes };
    if (patch.title !== undefined) {
      patch.title = patch.title.trim();
      if (!patch.title) throw new Error("Activity title is required");
    }
    if (patch.notes !== undefined) patch.notes = patch.notes.trim();
    const start = patch.start !== undefined ? patch.start : ev.start;
    const end = patch.end !== undefined ? patch.end : ev.end;
    if (start && end && end <= start) throw new Error("End time must be after the start time");
    return Db.update(this.COLLECTION, id, patch);
  },

  delete(id) {
    return Db.remove(this.COLLECTION, id);
  },

  toggleDone(id) {
    const ev = this.getById(id);
    if (!ev) return null;
    return this.update(id, { done: !ev.done });
  },

  /**
   * Validate that an activity doesn't overlap another one on
   * the same day (excluding itself when editing).
   * @returns {boolean} true if overlapping
   */
  hasOverlap(date, start, end, excludeId = null) {
    if (!start || !end) return false;
    return this.forDay(date).some(
      (ev) =>
        ev.id !== excludeId &&
        ev.start && ev.end &&
        start < ev.end && end > ev.start
    );
  },

  /**
   * Seed a few sample activities for today.
   */
  seedIfEmpty() {
    if (this.getAll().length > 0) return;
    const today = this.dayKey();
    this.add({ title: "Morning planning", date: today, start: "08:30", end: "09:00", category: "Personal" });
    this.add({ title: "Deep work — landing page", date: today, start: "09:00", end: "11:00", category: "Focus" });
    this.add({ title: "Lunch break", date: today, start: "12:00", end: "13:00", category: "Break" });
    this.add({ title: "TypeScript lesson", date: today, start: "19:00", end: "20:00", category: "Learning" });
  },
};
