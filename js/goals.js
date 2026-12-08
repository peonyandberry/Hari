/* ============================================
   goals.js
   Goal business logic. Persistence through Db.
   Progress = current / target (clamped 0-100).
   ============================================ */

const Goals = {
  COLLECTION: "goals",

  TYPES: ["daily", "weekly", "monthly", "yearly"],
  TYPE_LABELS: { daily: "Daily", weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" },
  CATEGORIES: ["Work", "Personal", "Learning", "Health", "Finance"],

  getAll() {
    return Db.list(this.COLLECTION);
  },

  getById(id) {
    return Db.get(this.COLLECTION, id);
  },

  /**
   * Create a goal.
   * @param {object} data - { title, description?, type, category, target, current?, unit?, deadline, milestones? }
   * @returns {object}
   */
  add(data) {
    const title = (data.title || "").trim();
    if (!title) throw new Error("Goal title is required");
    const target = Number(data.target);
    if (!Number.isFinite(target) || target <= 0) throw new Error("Target must be a positive number");
    return Db.create(this.COLLECTION, {
      title,
      description: (data.description || "").trim(),
      type: data.type || "monthly",
      category: data.category || "Personal",
      target,
      current: Math.max(0, Number(data.current) || 0),
      unit: (data.unit || "").trim(),
      deadline: data.deadline || "",
      milestones: [],
    });
  },

  /**
   * Update a goal. Accepts progress bumps via `current`.
   * @param {string} id
   * @param {object} changes
   * @returns {object|null}
   */
  update(id, changes) {
    const goal = this.getById(id);
    if (!goal) return null;
    const patch = { ...changes };
    if (patch.title !== undefined) {
      patch.title = patch.title.trim();
      if (!patch.title) throw new Error("Goal title is required");
    }
    if (patch.description !== undefined) patch.description = patch.description.trim();
    if (patch.target !== undefined) {
      const t = Number(patch.target);
      if (!Number.isFinite(t) || t <= 0) throw new Error("Target must be a positive number");
      patch.target = t;
    }
    if (patch.current !== undefined) {
      let c = Number(patch.current) || 0;
      // Clamp between 0 and target (target after patch, if given)
      const t = patch.target !== undefined ? Number(patch.target) : goal.target;
      c = Math.min(Math.max(0, c), t);
      patch.current = c;
    }
    return Db.update(this.COLLECTION, id, patch);
  },

  delete(id) {
    return Db.remove(this.COLLECTION, id);
  },

  /**
   * Progress percent, clamped to 100.
   * @param {object} goal
   * @returns {number}
   */
  percent(goal) {
    if (!goal.target) return 0;
    return Math.min(100, Math.round((goal.current / goal.target) * 100));
  },

  isComplete(goal) {
    return goal.current >= goal.target;
  },

  isOverdue(goal) {
    return goal.deadline && goal.deadline < new Date().toISOString().slice(0, 10) && !this.isComplete(goal);
  },

  stats() {
    const goals = this.getAll();
    const withPct = goals.map((g) => this.percent(g));
    return {
      total: goals.length,
      completed: goals.filter((g) => this.isComplete(g)).length,
      overdue: goals.filter((g) => this.isOverdue(g)).length,
      avgPercent: withPct.length ? Math.round(withPct.reduce((a, b) => a + b, 0) / withPct.length) : 0,
    };
  },

  /* ---------- Milestones ---------- */
  addMilestone(id, title) {
    const clean = (title || "").trim();
    if (!clean) throw new Error("Milestone title is required");
    const goal = this.getById(id);
    if (!goal) return null;
    const milestones = [...(goal.milestones || []), { id: Db._uid(), title: clean, done: false, createdAt: new Date().toISOString() }];
    return Db.update(this.COLLECTION, id, { milestones });
  },

  toggleMilestone(id, milestoneId) {
    const goal = this.getById(id);
    if (!goal) return null;
    const milestones = (goal.milestones || []).map((m) => (m.id === milestoneId ? { ...m, done: !m.done } : m));
    return Db.update(this.COLLECTION, id, { milestones });
  },

  removeMilestone(id, milestoneId) {
    const goal = this.getById(id);
    if (!goal) return null;
    const milestones = (goal.milestones || []).filter((m) => m.id !== milestoneId);
    return Db.update(this.COLLECTION, id, { milestones });
  },

  /**
   * Seed sample goals on first run.
   */
  seedIfEmpty() {
    if (this.getAll().length > 0) return;
    const today = new Date();
    const day = (offset) => {
      const d = new Date(today);
      d.setDate(d.getDate() + offset);
      return d.toISOString().slice(0, 10);
    };
    const g1 = this.add({ title: "Ship portfolio website", type: "monthly", category: "Work", target: 10, current: 6, unit: "tasks", deadline: day(12), description: "Complete the redesign and publish." });
    this.addMilestone(g1.id, "All pages drafted");
    const g2 = this.add({ title: "Read 4 books", type: "yearly", category: "Learning", target: 4, current: 1, unit: "books", deadline: day(120) });
    const g3 = this.add({ title: "Exercise 5 times this week", type: "weekly", category: "Health", target: 5, current: 5, unit: "sessions" });
    const g4 = this.add({ title: "Save for new laptop", type: "yearly", category: "Finance", target: 1000, current: 400, unit: "USD", deadline: day(90) });
  },
};
