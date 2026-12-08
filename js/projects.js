/* ============================================
   projects.js
   Project business logic. Persistence goes
   through the Db service. Progress is always
   derived from linked tasks (Tasks.byProject).
   ============================================ */

const Projects = {
  COLLECTION: "projects",

  STATUSES: ["planning", "active", "on-hold", "completed"],
  STATUS_LABELS: { "planning": "Planning", "active": "Active", "on-hold": "On Hold", "completed": "Completed" },
  PRIORITIES: ["Low", "Medium", "High", "Urgent"],

  getAll() {
    return Db.list(this.COLLECTION);
  },

  getById(id) {
    return Db.get(this.COLLECTION, id);
  },

  /**
   * Create a project.
   * @param {object} data - { name, description?, status, priority, start, end }
   * @returns {object}
   */
  add(data) {
    const name = (data.name || "").trim();
    if (!name) throw new Error("Project name is required");
    if (data.end && data.start && data.end < data.start) {
      throw new Error("End date must be after the start date");
    }
    return Db.create(this.COLLECTION, {
      name,
      description: (data.description || "").trim(),
      status: data.status || "planning",
      priority: data.priority || "Medium",
      start: data.start || "",
      end: data.end || "",
      milestones: [],
    });
  },

  /**
   * Update a project (partial patch).
   * @param {string} id
   * @param {object} changes
   * @returns {object|null}
   */
  update(id, changes) {
    const project = this.getById(id);
    if (!project) return null;
    const patch = { ...changes };
    if (patch.name !== undefined) {
      patch.name = patch.name.trim();
      if (!patch.name) throw new Error("Project name is required");
    }
    if (patch.description !== undefined) patch.description = patch.description.trim();
    // Date-order validation whenever both dates are known after the patch
    const start = patch.start !== undefined ? patch.start : project.start;
    const end = patch.end !== undefined ? patch.end : project.end;
    if (start && end && end < start) throw new Error("End date must be after the start date");
    return Db.update(this.COLLECTION, id, patch);
  },

  /**
   * Delete a project and detach it from its linked tasks.
   * @param {string} id
   * @returns {boolean}
   */
  delete(id) {
    Tasks.detachProject(id);
    return Db.remove(this.COLLECTION, id);
  },

  /**
   * Milestone helpers — milestones live inside the project record:
   * [{ id, title, done, createdAt }]
   */
  addMilestone(projectId, title) {
    const clean = (title || "").trim();
    if (!clean) throw new Error("Milestone title is required");
    const project = this.getById(projectId);
    if (!project) return null;
    const milestones = [...(project.milestones || []), { id: Db._uid(), title: clean, done: false, createdAt: new Date().toISOString() }];
    return Db.update(this.COLLECTION, projectId, { milestones });
  },

  toggleMilestone(projectId, milestoneId) {
    const project = this.getById(projectId);
    if (!project) return null;
    const milestones = (project.milestones || []).map((m) =>
      m.id === milestoneId ? { ...m, done: !m.done } : m
    );
    return Db.update(this.COLLECTION, projectId, { milestones });
  },

  removeMilestone(projectId, milestoneId) {
    const project = this.getById(projectId);
    if (!project) return null;
    const milestones = (project.milestones || []).filter((m) => m.id !== milestoneId);
    return Db.update(this.COLLECTION, projectId, { milestones });
  },

  /**
   * Derived progress for a project: linked tasks + milestones.
   * Progress = average of task completion % and milestone completion %,
   * counting only dimensions that have data (so an empty project shows 0%,
   * not a fake 100%).
   * @param {object} project
   * @returns {{taskTotal, taskDone, taskPercent, milestoneTotal, milestoneDone, milestonePercent, percent}}
   */
  progress(project) {
    const linked = Tasks.byProject(project.id);
    const milestones = project.milestones || [];
    const milestoneDone = milestones.filter((m) => m.done).length;
    const milestonePercent = milestones.length ? Math.round((milestoneDone / milestones.length) * 100) : 0;

    const parts = [];
    if (linked.total > 0) parts.push(linked.percent);
    if (milestones.length > 0) parts.push(milestonePercent);
    const percent = parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : 0;

    return {
      taskTotal: linked.total,
      taskDone: linked.done,
      taskPercent: linked.percent,
      milestoneTotal: milestones.length,
      milestoneDone,
      milestonePercent,
      percent,
    };
  },

  stats() {
    const projects = this.getAll();
    return {
      total: projects.length,
      active: projects.filter((p) => p.status === "active").length,
      completed: projects.filter((p) => p.status === "completed").length,
    };
  },

  /**
   * Seed a few sample projects on first run.
   */
  seedIfEmpty() {
    if (this.getAll().length > 0) return;
    const today = new Date();
    const day = (offset) => {
      const d = new Date(today);
      d.setDate(d.getDate() + offset);
      return d.toISOString().slice(0, 10);
    };
    const p1 = this.add({ name: "Website Redesign", description: "Refresh the personal site with a modern design.", status: "active", priority: "High", start: day(-14), end: day(21) });
    const p2 = this.add({ name: "Mobile App Prototype", description: "Clickable prototype for the fitness app idea.", status: "active", priority: "Medium", start: day(-7), end: day(30) });
    this.add({ name: "Blog Content Plan", description: "Plan a 10-article series for next quarter.", status: "planning", priority: "Low", start: day(0), end: day(45) });
    this.addMilestone(p1.id, "Design system decided");
    this.addMilestone(p1.id, "Homepage shipped");
    this.addMilestone(p2.id, "Wireframes approved");
  },
};
