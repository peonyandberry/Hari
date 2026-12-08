/* ============================================
   pages/tasks.js
   Tasks page: list view + Kanban board view,
   search/filter/sort toolbar, detail editor.
   Uses the shared task modal in app.js for
   create/edit.
   ============================================ */

const TasksPage = {
  title: "Tasks",
  view: "list", // or "board"
  sortBy: "priority",

  render(container) {
    container.innerHTML = `
      <div class="page-heading page-heading--row">
        <div>
          <h1>Tasks</h1>
          <p class="page-heading__subtitle">Plan, track and complete your work.</p>
        </div>
        <div class="view-switch" role="tablist" aria-label="Task view">
          <button class="view-switch__btn view-switch__btn--active" data-view="list" role="tab" aria-selected="true">List</button>
          <button class="view-switch__btn" data-view="board" role="tab" aria-selected="false">Board</button>
        </div>
      </div>

      <div class="toolbar card">
        <div class="toolbar__search">
          <input type="search" id="taskSearch" placeholder="Search tasks…" aria-label="Search tasks" />
        </div>
        <select id="taskFilterCategory" class="task-filters__select" aria-label="Filter by category">
          <option value="">All categories</option>
          <option value="Work">Work</option>
          <option value="Personal">Personal</option>
          <option value="Learning">Learning</option>
        </select>
        <select id="taskFilterStatus" class="task-filters__select" aria-label="Filter by status">
          <option value="">All statuses</option>
          ${Tasks.STATUSES.map((s) => `<option value="${s}">${Tasks.STATUS_LABELS[s]}</option>`).join("")}
        </select>
        <select id="taskFilterProject" class="task-filters__select" aria-label="Filter by project">
          <option value="">All projects</option>
          ${Projects.getAll().map((p) => `<option value="${p.id}">${UI.esc(p.name)}</option>`).join("")}
        </select>
        <select id="taskSort" class="task-filters__select" aria-label="Sort tasks">
          <option value="priority">Sort: Priority</option>
          <option value="due">Sort: Deadline</option>
          <option value="created">Sort: Newest</option>
        </select>
        <button class="btn" id="addTaskBtn">+ New Task</button>
      </div>

      <div id="tasksViewRoot"></div>
      <div id="taskDetailRoot"></div>
    `;

    // Toolbar events
    container.querySelector("#taskSearch").addEventListener("input", () => this.renderView());
    container.querySelector("#taskFilterCategory").addEventListener("change", () => this.renderView());
    container.querySelector("#taskFilterStatus").addEventListener("change", () => this.renderView());
    container.querySelector("#taskFilterProject").addEventListener("change", () => this.renderView());
    container.querySelector("#taskSort").addEventListener("change", (e) => {
      this.sortBy = e.target.value;
      this.renderView();
    });
    container.querySelector("#addTaskBtn").addEventListener("click", () => openTaskModal());
    container.querySelectorAll(".view-switch__btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.view = btn.dataset.view;
        container.querySelectorAll(".view-switch__btn").forEach((b) => {
          const active = b === btn;
          b.classList.toggle("view-switch__btn--active", active);
          b.setAttribute("aria-selected", String(active));
        });
        this.renderView();
      });
    });

    this.renderView();
  },

  /** Currently selected filters from the toolbar */
  _filters() {
    const root = document.getElementById("pageContent");
    return {
      search: root.querySelector("#taskSearch").value,
      category: root.querySelector("#taskFilterCategory").value,
      status: root.querySelector("#taskFilterStatus").value,
      project: root.querySelector("#taskFilterProject").value,
    };
  },

  /**
   * Apply the module filters + sorting.
   * Extends Tasks.filter with the project dimension.
   */
  _filteredTasks() {
    const f = this._filters();
    const search = f.search.toLowerCase().trim();
    let tasks = Tasks.filter({ search: f.search, category: f.category, status: f.status });
    if (f.project) tasks = tasks.filter((t) => t.projectId === f.project);
    tasks = Tasks.sort(tasks, this.sortBy);
    return tasks;
  },

  renderView() {
    const root = document.getElementById("tasksViewRoot");
    if (!root) return;
    const tasks = this._filteredTasks();

    if (tasks.length === 0) {
      root.innerHTML = "";
      root.appendChild(
        UI.emptyState({
          title: "No tasks found",
          message: "Try changing the filters, or create your first task.",
          icon: "circle-check",
          actionLabel: "+ New Task",
          onAction: () => openTaskModal(),
        })
      );
      return;
    }

    if (this.view === "list") this.renderList(root, tasks);
    else this.renderBoard(root, tasks);
    UI.refreshIcons();
  },

  /* ---------- List view ---------- */
  renderList(root, tasks) {
    root.innerHTML = `
      <section class="card panel">
        <ul class="task-list task-list--detailed">
          ${tasks.map((task) => this.taskRow(task)).join("")}
        </ul>
      </section>`;
    this.bindTaskEvents(root);
  },

  taskRow(task) {
    const done = task.status === "done";
    const project = task.projectId ? Projects.getById(task.projectId) : null;
    const desc = task.description
      ? `<span class="task-item__desc">${UI.esc(task.description.length > 90 ? task.description.slice(0, 90) + "…" : task.description)}</span>`
      : "";
    return `
      <li class="task-item" data-id="${task.id}">
        <button class="task-item__check ${done ? "task-item__check--done" : ""}"
                data-action="toggle" aria-label="${done ? "Mark as not done" : "Mark as done"}"
                aria-pressed="${done}">
          ${done ? '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : ""}
        </button>
        <div class="task-item__body" data-action="detail" role="button" tabindex="0"
             aria-label="Open task: ${UI.esc(task.title)}">
          <span class="task-item__title ${done ? "task-item__title--done" : ""}">${UI.esc(task.title)}</span>
          ${desc}
          <span class="task-item__meta">${UI.esc(task.category)} · ${UI.esc(dueLabel(task))}${project ? ` · ${UI.esc(project.name)}` : ""}</span>
        </div>
        <span class="badge badge--${task.priority.toLowerCase()}">${UI.esc(task.priority)}</span>
        <span class="status-chip status-chip--${task.status}">${Tasks.STATUS_LABELS[task.status]}</span>
        <button class="task-item__delete" data-action="delete" aria-label="Delete task: ${UI.esc(task.title)}">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </li>`;
  },

  /* ---------- Kanban board view ---------- */
  renderBoard(root, tasks) {
    const columns = Tasks.STATUSES.filter((s) => s !== "on-hold").concat("on-hold");
    root.innerHTML = `
      <div class="kanban">
        ${columns
          .map((status) => {
            const colTasks = tasks.filter((t) => t.status === status);
            return `
            <section class="kanban__col" data-status="${status}" aria-label="${Tasks.STATUS_LABELS[status]} column">
              <header class="kanban__col-header">
                <span class="status-chip status-chip--${status}">${Tasks.STATUS_LABELS[status]}</span>
                <span class="kanban__count">${colTasks.length}</span>
              </header>
              <div class="kanban__cards" data-dropzone="${status}">
                ${colTasks
                  .map(
                    (task) => `
                  <article class="kanban__card" data-id="${task.id}" draggable="true" tabindex="0">
                    <span class="badge badge--${task.priority.toLowerCase()}">${UI.esc(task.priority)}</span>
                    <span class="kanban__card-title">${UI.esc(task.title)}</span>
                    <span class="kanban__card-meta">${UI.esc(task.category)}${task.due ? ` · ${UI.esc(dueLabel(task))}` : ""}</span>
                  </article>`
                  )
                  .join("")}
              </div>
            </section>`;
          })
          .join("")}
      </div>`;
    this.bindBoardEvents(root);
  },

  bindBoardEvents(root) {
    let draggedId = null;
    root.querySelectorAll(".kanban__card").forEach((card) => {
      card.addEventListener("dragstart", () => {
        draggedId = card.dataset.id;
        card.classList.add("kanban__card--dragging");
      });
      card.addEventListener("dragend", () => card.classList.remove("kanban__card--dragging"));
      // Click opens detail
      card.addEventListener("click", () => this.showDetail(card.dataset.id));
    });
    root.querySelectorAll("[data-dropzone]").forEach((zone) => {
      zone.addEventListener("dragover", (e) => {
        e.preventDefault();
        zone.classList.add("kanban__cards--over");
      });
      zone.addEventListener("dragleave", () => zone.classList.remove("kanban__cards--over"));
      zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.classList.remove("kanban__cards--over");
        if (!draggedId) return;
        const status = zone.dataset.dropzone;
        try {
          Tasks.update(draggedId, { status });
          UI.toast(`Task moved to ${Tasks.STATUS_LABELS[status]}.`, "success", 1600);
        } catch (err) {
          UI.toast(err.message, "error");
        }
        draggedId = null;
      });
    });
  },

  /* ---------- Task detail panel ---------- */
  showDetail(id) {
    const task = Tasks.getById(id);
    const root = document.getElementById("taskDetailRoot");
    if (!task || !root) return;
    const project = task.projectId ? Projects.getById(task.projectId) : null;
    root.innerHTML = `
      <div class="modal" style="z-index: 60">
        <div class="modal__backdrop" data-close-detail></div>
        <div class="modal__dialog card" role="dialog" aria-modal="true" aria-label="Task details">
          <header class="modal__header">
            <h2>Task Details</h2>
            <button class="modal__close" data-close-detail aria-label="Close">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
          <div class="task-detail">
            <h3 class="task-detail__title ${task.status === "done" ? "task-item__title--done" : ""}">${UI.esc(task.title)}</h3>
            <div class="task-detail__chips">
              <span class="badge badge--${task.priority.toLowerCase()}">${UI.esc(task.priority)}</span>
              <span class="status-chip status-chip--${task.status}">${Tasks.STATUS_LABELS[task.status]}</span>
              <span class="task-detail__chip">${UI.esc(task.category)}</span>
              <span class="task-detail__chip">${UI.esc(dueLabel(task))}</span>
              ${project ? `<span class="task-detail__chip">📁 ${UI.esc(project.name)}</span>` : ""}
            </div>
            ${task.description ? `<p class="task-detail__desc">${UI.esc(task.description)}</p>` : '<p class="task-detail__desc task-detail__desc--empty">No description added.</p>'}
            <p class="task-detail__dates">Created ${task.createdAt ? new Date(task.createdAt).toLocaleDateString() : "—"}${task.completedAt ? ` · Completed ${new Date(task.completedAt).toLocaleDateString()}` : ""}</p>
            <div class="modal__actions">
              <button class="btn btn--ghost" data-close-detail>Close</button>
              <button class="btn" data-edit-task="${task.id}">Edit Task</button>
            </div>
          </div>
        </div>
      </div>`;

    root.querySelector(".modal").addEventListener("click", (e) => {
      if (e.target.closest("[data-close-detail]")) root.innerHTML = "";
      if (e.target.closest("[data-edit-task]")) {
        root.innerHTML = "";
        openTaskModal(Tasks.getById(id));
      }
    });
  },

  /* ---------- Shared row events ---------- */
  bindTaskEvents(root) {
    root.addEventListener("click", (e) => {
      const item = e.target.closest(".task-item");
      if (!item) return;
      const id = item.dataset.id;
      const actionEl = e.target.closest("[data-action]");
      const action = actionEl ? actionEl.dataset.action : null;
      if (action === "toggle") {
        Tasks.toggleDone(id);
      } else if (action === "delete") {
        UI.confirm("Delete this task? This cannot be undone.", { title: "Delete task", confirmLabel: "Delete", danger: true })
          .then((ok) => ok && Tasks.delete(id));
      } else if (action === "detail") {
        this.showDetail(id);
      }
    });
    root.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches(".task-item__body")) {
        e.preventDefault();
        this.showDetail(e.target.closest(".task-item").dataset.id);
      }
    });
  },
};
