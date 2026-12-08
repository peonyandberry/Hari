/* ============================================
   notes.js
   Notes business logic: pinned notes first,
   search across title/body, category tags,
   optional links to tasks/projects.
   ============================================ */

const Notes = {
  COLLECTION: "notes",

  CATEGORIES: ["General", "Ideas", "Work", "Personal", "Learning"],

  getAll() {
    return Db.list(this.COLLECTION);
  },

  getById(id) {
    return Db.get(this.COLLECTION, id);
  },

  /**
   * Create a note.
   * @param {object} data - { title, body, category, tags?, taskId?, projectId?, pinned? }
   * @returns {object}
   */
  add(data) {
    const title = (data.title || "").trim();
    if (!title) throw new Error("Note title is required");
    const tags = Array.isArray(data.tags)
      ? data.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)
      : String(data.tags || "")
          .split(",")
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
    return Db.create(this.COLLECTION, {
      title,
      body: (data.body || "").trim(),
      category: data.category || "General",
      tags: [...new Set(tags)].slice(0, 8),
      taskId: data.taskId || null,
      projectId: data.projectId || null,
      pinned: Boolean(data.pinned),
    });
  },

  update(id, changes) {
    const note = this.getById(id);
    if (!note) return null;
    const patch = { ...changes };
    if (patch.title !== undefined) {
      patch.title = patch.title.trim();
      if (!patch.title) throw new Error("Note title is required");
    }
    if (patch.body !== undefined) patch.body = patch.body.trim();
    if (patch.tags !== undefined) {
      patch.tags = Array.isArray(patch.tags)
        ? patch.tags
        : String(patch.tags || "")
            .split(",")
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean);
      patch.tags = [...new Set(patch.tags)].slice(0, 8);
    }
    return Db.update(this.COLLECTION, id, patch);
  },

  delete(id) {
    return Db.remove(this.COLLECTION, id);
  },

  togglePin(id) {
    const note = this.getById(id);
    if (!note) return null;
    return Db.update(this.COLLECTION, id, { pinned: !note.pinned });
  },

  /**
   * Pinned-first, then newest-updated ordering.
   * @param {string} [search]
   * @param {string} [category]
   * @returns {Array<object>}
   */
  filter(search = "", category = "") {
    const q = search.toLowerCase().trim();
    let notes = this.getAll();
    if (category) notes = notes.filter((n) => n.category === category);
    if (q) {
      notes = notes.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q) ||
          (n.tags || []).some((t) => t.includes(q))
      );
    }
    return notes.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return (b.updatedAt || "").localeCompare(a.updatedAt || "");
    });
  },

  seedIfEmpty() {
    if (this.getAll().length > 0) return;
    this.add({
      title: "App ideas backlog",
      body: "• Habit heatmap widget\n• Weekly review template generator\n• Focus mode ambient sounds",
      category: "Ideas",
      tags: "ideas, product",
      pinned: true,
    });
    this.add({
      title: "Deep Work — key takeaways",
      body: "Schedule focus blocks in the morning. Ritualize the start. Don't work with distractions open.",
      category: "Learning",
      tags: "books, productivity",
    });
    this.add({
      title: "Grocery list",
      body: "Oat milk, eggs, spinach, coffee beans",
      category: "Personal",
    });
  },
};
