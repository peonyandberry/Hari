/* ============================================
   tasks.js
   Task data layer. All task CRUD and filtering
   goes through this module. Data is persisted
   to LocalStorage via storage.js.
   ============================================ */

const Tasks = {
  STORAGE_KEY: "proddash.tasks",

  CATEGORIES: ["Work", "Personal", "Learning"],
  PRIORITIES: ["Low", "Medium", "High"],
  STATUSES: ["todo", "in-progress", "done"],

  /**
   * Load all tasks from LocalStorage.
   * @returns {Array<object>}
   */
  getAll() {
    return Storage.load(this.STORAGE_KEY, []);
  },

  /**
   * Save the full task list.
   * @param {Array<object>} tasks
   */
  _saveAll(tasks) {
    Storage.save(this.STORAGE_KEY, tasks);
  },

  /**
   * Find one task by id.
   * @param {string} id
   * @returns {object|null}
   */
  getById(id) {
    return this.getAll().find((task) => task.id === id) || null;
  },

  /**
   * Create a new task.
   * @param {object} data - { title, category, priority, status, due }
   * @returns {object} the created task
   */
  add(data) {
    const tasks = this.getAll();
    const task = {
      id: crypto.randomUUID(),
      title: data.title.trim(),
      category: data.category,
      priority: data.priority,
      status: data.status,
      due: data.due || "",
      createdAt: new Date().toISOString(),
    };
    tasks.unshift(task);
    this._saveAll(tasks);
    return task;
  },

  /**
   * Update an existing task.
   * @param {string} id
   * @param {object} changes - fields to overwrite
   * @returns {object|null} the updated task
   */
  update(id, changes) {
    const tasks = this.getAll();
    const index = tasks.findIndex((task) => task.id === id);
    if (index === -1) return null;
    // Track when a task was completed (used by the activity chart)
    if (changes.status && changes.status !== tasks[index].status) {
      changes.completedAt =
        changes.status === "done" ? new Date().toISOString() : null;
    }
    tasks[index] = { ...tasks[index], ...changes };
    this._saveAll(tasks);
    return tasks[index];
  },

  /**
   * Toggle a task between "done" and "todo".
   * @param {string} id
   * @returns {object|null} the updated task
   */
  toggleDone(id) {
    const task = this.getById(id);
    if (!task) return null;
    return this.update(id, { status: task.status === "done" ? "todo" : "done" });
  },

  /**
   * Delete a task by id.
   * @param {string} id
   */
  delete(id) {
    this._saveAll(this.getAll().filter((task) => task.id !== id));
  },

  /**
   * Filter tasks by search text, category and status.
   * @param {object} filters - { search, category, status }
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
      overdue: tasks.filter(
        (t) => t.status !== "done" && t.due && t.due < today
      ).length,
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
      labels.push(
        d.toLocaleDateString(undefined, { weekday: "short" })
      );
      counts.push(
        tasks.filter(
          (t) => t.completedAt && t.completedAt.slice(0, 10) === key
        ).length
      );
    }
    return { labels, counts };
  },

  /**
   * Seed a few realistic sample tasks on first run
   * so the dashboard doesn't look empty.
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
