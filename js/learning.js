/* ============================================
   learning.js
   Learning resources business logic: courses,
   books, tutorials with progress tracking,
   study sessions and notes.
   ============================================ */

const Learning = {
  COLLECTION: "resources",
  SESSIONS: "studySessions",

  TYPES: ["course", "book", "tutorial", "article"],
  TYPE_LABELS: { course: "Course", book: "Book", tutorial: "Tutorial", article: "Article" },
  CATEGORIES: ["Programming", "Design", "Languages", "Business", "Personal"],

  getAll() {
    return Db.list(this.COLLECTION);
  },

  getById(id) {
    return Db.get(this.COLLECTION, id);
  },

  /**
   * Create a resource.
   * @param {object} data - { title, type, category, totalUnits?, unitLabel?, url?, notes? }
   * @returns {object}
   */
  add(data) {
    const title = (data.title || "").trim();
    if (!title) throw new Error("Resource title is required");
    return Db.create(this.COLLECTION, {
      title,
      type: this.TYPES.includes(data.type) ? data.type : "course",
      category: data.category || "Programming",
      totalUnits: Math.max(1, Math.round(Number(data.totalUnits) || 10)),
      unitLabel: (data.unitLabel || "lessons").trim().slice(0, 20),
      completedUnits: 0,
      url: (data.url || "").trim(),
      notes: (data.notes || "").trim(),
      status: "in-progress", // or "completed" or "paused"
    });
  },

  /**
   * Update a resource (partial patch).
   * Auto-sets status to completed when progress hits the target.
   */
  update(id, changes) {
    const res = this.getById(id);
    if (!res) return null;
    const patch = { ...changes };
    if (patch.title !== undefined) {
      patch.title = patch.title.trim();
      if (!patch.title) throw new Error("Resource title is required");
    }
    if (patch.notes !== undefined) patch.notes = patch.notes.trim();
    if (patch.totalUnits !== undefined) {
      patch.totalUnits = Math.max(1, Math.round(Number(patch.totalUnits) || 10));
    }
    if (patch.completedUnits !== undefined) {
      let c = Math.round(Number(patch.completedUnits) || 0);
      const total = patch.totalUnits !== undefined ? patch.totalUnits : res.totalUnits;
      c = Math.min(Math.max(0, c), total);
      patch.completedUnits = c;
      // Auto status
      if (c >= total) patch.status = "completed";
      else if (res.status === "completed") patch.status = "in-progress";
    }
    if (patch.status && !["in-progress", "paused", "completed"].includes(patch.status)) {
      patch.status = "in-progress";
    }
    return Db.update(this.COLLECTION, id, patch);
  },

  delete(id) {
    return Db.remove(this.COLLECTION, id);
  },

  percent(res) {
    if (!res.totalUnits) return 0;
    return Math.min(100, Math.round((res.completedUnits / res.totalUnits) * 100));
  },

  /* ---------- Study sessions ---------- */
  addSession(resourceId, minutes, note = "") {
    const clean = Math.max(1, Math.round(Number(minutes) || 0));
    if (!clean) throw new Error("Session minutes are required");
    return Db.create(this.SESSIONS, {
      resourceId,
      minutes: clean,
      note: String(note || "").trim().slice(0, 200),
      date: Planner.dayKey(),
    });
  },

  deleteSession(sessionId) {
    return Db.remove(this.SESSIONS, sessionId);
  },

  sessionsFor(resourceId) {
    return Db.list(this.SESSIONS)
      .filter((s) => s.resourceId === resourceId)
      .sort((a, b) => (b.date + (b.createdAt || "")).localeCompare(a.date + (a.createdAt || "")));
  },

  allSessions() {
    return Db.list(this.SESSIONS).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  },

  stats() {
    const resources = this.getAll();
    const sessions = Db.list(this.SESSIONS);
    const weekKeys = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      weekKeys.push(Planner.dayKey(d));
    }
    const weekSessions = sessions.filter((s) => weekKeys.includes(s.date));
    return {
      total: resources.length,
      completed: resources.filter((r) => r.status === "completed").length,
      inProgress: resources.filter((r) => r.status === "in-progress").length,
      totalMinutes: sessions.reduce((sum, s) => sum + s.minutes, 0),
      weekMinutes: weekSessions.reduce((sum, s) => sum + s.minutes, 0),
    };
  },

  seedIfEmpty() {
    if (this.getAll().length > 0) return;
    const r1 = this.add({ title: "TypeScript Deep Dive", type: "book", category: "Programming", totalUnits: 20, unitLabel: "chapters", notes: "Free online book by Basarat Ali Syed." });
    const r2 = this.add({ title: "Figma for Developers", type: "course", category: "Design", totalUnits: 12, unitLabel: "lessons" });
    const r3 = this.add({ title: "CSS Grid Guide", type: "tutorial", category: "Programming", totalUnits: 5, unitLabel: "parts" });
    // Give some progress (via update() so the auto-completed status applies)
    this.update(r1.id, { completedUnits: 7 });
    this.update(r2.id, { completedUnits: 3 });
    this.update(r3.id, { completedUnits: 5 }); // auto-set to completed
    this.addSession(r2.id, 45, "Module 3: auto-layout");
    this.addSession(r3.id, 30, "Finished the last part");
  },
};
