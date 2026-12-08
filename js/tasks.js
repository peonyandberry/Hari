/* ============================================
   tasks.js
   Task business logic. All persistence goes
   through the Db service (core/db.js) — this file
   never touches LocalStorage directly. Storage key
   ("proddash.tasks") is unchanged, so existing
   saved data stays fully compatible.
   ============================================ */

const Tasks = {
  COLLECTION: "tasks",

  CATEGORIES: ["Work", "Personal", "Learning"],
  PRIORITIES: ["Low", "Medium", "High", "Urgent"],
  STATUSES: ["todo", "in-progress", "done", "on-hold"],
  STATUS_LABELS: { "todo": "To Do", "in-progress": "In Progress", "done": "Completed", "on-hold": "On Hold" },

  /**
   * Load all tasks.
   * @returns {Array<object>}
   */
  getAll() {
    return Db.list(this.COLLECTION);
  },

  getById(id) {
    return Db.get(this.COLLECTION, id);
  },

  /**
   * Create a task.
   * @param {object} data - { title, description?, category, priority, status, due, projectId? }
   * @returns {object} the created task
   */
  add(data) {
    const title = (data.title || "").trim();
    if (!title) throw new Error("Task title is required");
    if (data.due && !/^\d{4}-\d{2}-\d{2}$/.test(data.due)) {
      throw new Error("Due date must be YYYY-MM-DD");
    }
    return Db.create(this.COLLECTION, {
      title,
      description: (data.description || "").trim(),
      category: this.CATEGORIES.includes(data.category) ? data.category : "Work",
      priority: this.PRIORITIES.includes(data.priority) ? data.priority : "Medium",
      status: this.STATUSES.includes(data.status) ? data.status : "todo",
      due: data.due || "",
      projectId: data.projectId || null,
    });
  },

  /**
   * Update a task (partial patch).
   * Tracks completedAt when the status changes,
   * used by the activity chart.
   * @param {string} id
   * @param {object} changes
   * @returns {object|null}
   */
  update(id, changes) {
    const task = this.getById(id);
    if (!task) return null;
    const patch = { ...changes };
    if (patch.title !== undefined) {
      patch.title = patch.title.trim();
      if (!patch.title) throw new Error("Task title is required");
    }
    if (patch.description !== undefined) patch.description = patch.description.trim();
    if (patch.priority !== undefined && !this.PRIORITIES.includes(patch.priority)) {
      throw new Error("Invalid priority");
    }
    if (patch.status !== undefined && !this.STATUSES.includes(patch.status)) {
      throw new Error("Invalid status");
    }
    if (patch.due !== undefined && patch.due && !/^\d{4}-\d{2}-\d{2}$/.test(patch.due)) {
      throw new Error("Due date must be YYYY-MM-DD");
    }
    if (patch.status && patch.status !== task.status) {
      patch.completedAt = patch.status === "done" ? new Date().toISOString() : null;
    }
    return Db.update(this.COLLECTION, id, patch);
  },

  /**
   * Clear a project reference from all tasks
   * (called when a project is deleted).
   * @param {string} projectId
   */
  detachProject(projectId) {
    const affected = this.getAll().filter((t) => t.projectId === projectId);
    affected.forEach((t) => Db.update(this.COLLECTION, t.id, { projectId: null }));
    return affected.length;
  },

  /**
   * Sort tasks. priority = Urgent first; due = soonest first (no-date last).
   * @param {Array<object>} tasks
   * @param {"priority"|"due"|"created"} sortBy
   * @returns {Array<object>} new sorted array
   */
  sort(tasks, sortBy = "priority") {
    const copy = [...tasks];
    if (sortBy === "priority") {
      const rank = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
      copy.sort((a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9));
    } else if (sortBy === "due") {
      copy.sort((a, b) => {
        if (!a.due && !b.due) return 0;
        if (!a.due) return 1;
        if (!b.due) return -1;
        return a.due.localeCompare(b.due);
      });
    } else if (sortBy === "created") {
      copy.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    }
    return copy;
  },

  /**
   * Tasks linked to a project, with progress numbers.
   * @param {string} projectId
   * @returns {{total: number, done: number, percent: number, tasks: Array<object>}}
   */
  byProject(projectId) {
    const tasks = this.getAll().filter((t) => t.projectId === projectId);
    const done = tasks.filter((t) => t.status === "done").length;
    return {
      total: tasks.length,
      done,
      percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
      tasks,
    };
  },

  /**
   * Toggle a task between "done" and "todo".
   * @param {string} id
   * @returns {object|null}
   */
  toggleDone(id) {
    const task = this.getById(id);
    if (!task) return null;
    return this.update(id, { status: task.status === "done" ? "todo" : "done" });
  },

  /**
   * Delete a task.
   * @param {string} id
   * @returns {boolean}
   */
  delete(id) {
    return Db.remove(this.COLLECTION, id);
  },

  /**
   * Filter tasks by search text, category and status.
   * @param {{search?: string, category?: string, status?: string}} filters
   * @returns {Array<object>}
   */
  filter(filters = {}) {
    const search = (filters.search || "").toLowerCase().trim();
    return this.getAll().filter((task) => {
      const matchesSearch = !search || task.title.toLowerCase().includes(search);
      const matchesCategory = !filters.category || task.category === filters.category;
      const matchesStatus = !filters.status || task.status === filters.status;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  },

  /**
   * Summary numbers for the dashboard cards.
   * @returns {{completed: number, pending: number, total: number, overdue: number}}
   */
  stats() {
    const tasks = this.getAll();
    const today = new Date().toISOString().slice(0, 10);
    return {
      total: tasks.length,
      completed: tasks.filter((t) => t.status === "done").length,
      pending: tasks.filter((t) => t.status !== "done").length,
      overdue: tasks.filter((t) => t.status !== "done" && t.due && t.due < today).length,
    };
  },

  /**
   * Count tasks completed per day over the last `days` days,
   * oldest first. Used by the activity chart.
   * @param {number} days
   * @returns {{labels: string[], counts: number[]}}
   */
  completionsPerDay(days = 7) {
    const labels = [];
    const counts = [];
    const tasks = this.getAll();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      labels.push(d.toLocaleDateString(undefined, { weekday: "short" }));
      counts.push(tasks.filter((t) => t.completedAt && t.completedAt.slice(0, 10) === key).length);
    }
    return { labels, counts };
  },

  /**
   * Seed sample tasks on first run so the dashboard
   * doesn't look empty.
   */
  seedIfEmpty() {
    if (this.getAll().length > 0) return;
    const today = new Date();
    const day = (offset) => {
      const d = new Date(today);
      d.setDate(d.getDate() + offset);
      return d.toISOString().slice(0, 10);
    };
    [
      { title: "Write weekly review notes", category: "Personal", priority: "Low", status: "done", due: day(0) },
      { title: "Finish landing page hero section", category: "Work", priority: "High", status: "in-progress", due: day(0) },
      { title: "Review pull requests", category: "Work", priority: "Medium", status: "todo", due: day(1) },
      { title: "Read 30 minutes — Deep Work", category: "Learning", priority: "Low", status: "todo", due: day(1) },
      { title: "Prepare portfolio update", category: "Personal", priority: "Medium", status: "todo", due: day(4) },
      { title: "Submit expense report", category: "Work", priority: "High", status: "todo", due: day(-1) },
    ].forEach((task) => {
      // Create as "todo" first, then flip to "done" so the completion
      // timestamp (completedAt) is recorded for the activity chart
      const created = this.add({ ...task, status: task.status === "done" ? "todo" : task.status });
      if (task.status === "done") {
        this.update(created.id, { status: "done" });
      }
    });
  },
};
