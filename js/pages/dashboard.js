/* ============================================
   pages/dashboard.js
   Overview dashboard page. Renders the stat
   cards, task overview, project progress, and
   activity chart. Registered with the Router by
   app.js (or self-registers here if app.js has
   not loaded yet — script order guarantees it has).
   ============================================ */

const DashboardPage = {
  title: "Dashboard",

  render(container) {
    const stats = Tasks.stats();

    container.innerHTML = `
      <div class="page-heading">
        <div>
          <h1>Good morning, Ilham 👋</h1>
          <p class="page-heading__subtitle">Here's what's happening with your productivity today.</p>
        </div>
      </div>

      <section class="stats-grid" aria-label="Overview">
        <article class="card stat-card">
          <div class="stat-card__icon stat-card__icon--blue">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
          </div>
          <div class="stat-card__body">
            <span class="stat-card__value" id="statCompleted">${stats.completed}</span>
            <span class="stat-card__label">Tasks completed</span>
          </div>
        </article>

        <article class="card stat-card">
          <div class="stat-card__icon stat-card__icon--amber">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          </div>
          <div class="stat-card__body">
            <span class="stat-card__value" id="statPending">${stats.pending}</span>
            <span class="stat-card__label">Pending tasks</span>
          </div>
          <span class="stat-card__trend stat-card__trend--down" id="statOverdue" ${stats.overdue === 0 ? "hidden" : ""}>${stats.overdue} overdue</span>
        </article>

        <article class="card stat-card">
          <div class="stat-card__icon stat-card__icon--green">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          </div>
          <div class="stat-card__body">
            <span class="stat-card__value" id="statProjects">—</span>
            <span class="stat-card__label">Active projects</span>
          </div>
          <span class="stat-card__trend stat-card__trend--up">soon</span>
        </article>

        <article class="card stat-card">
          <div class="stat-card__icon stat-card__icon--purple">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          </div>
          <div class="stat-card__body">
            <span class="stat-card__value">—</span>
            <span class="stat-card__label">Focus time today</span>
          </div>
          <span class="stat-card__trend stat-card__trend--up">soon</span>
        </article>
      </section>

      <div class="grid-2">
        <section class="card panel" aria-label="Task overview">
          <header class="panel__header">
            <h2>Task Overview</h2>
            <button class="panel__link panel__link--btn" id="newTaskBtn2">+ Add task</button>
          </header>

          <div class="task-filters">
            <select id="filterCategory" class="task-filters__select" aria-label="Filter by category">
              <option value="">All categories</option>
              <option value="Work">Work</option>
              <option value="Personal">Personal</option>
              <option value="Learning">Learning</option>
            </select>
            <select id="filterStatus" class="task-filters__select" aria-label="Filter by status">
              <option value="">All statuses</option>
              <option value="todo">To do</option>
              <option value="in-progress">In progress</option>
              <option value="done">Done</option>
            </select>
          </div>

          <ul class="task-list" id="taskList"></ul>
          <p class="task-list__empty" id="taskEmpty" hidden>No tasks match your filters.</p>
        </section>

        <section class="card panel" aria-label="Project progress">
          <header class="panel__header">
            <h2>Project Progress</h2>
            <span class="panel__note">coming in Phase 4</span>
          </header>
          <div class="empty-state empty-state--inline" id="projectsPreview"></div>
        </section>
      </div>

      <section class="card panel" aria-label="Daily activity">
        <header class="panel__header">
          <h2>Daily Activity — Last 7 Days</h2>
          <div class="legend">
            <span class="legend__item"><span class="legend__dot legend__dot--green"></span> Tasks completed</span>
          </div>
        </header>
        <div class="activity-chart-wrap">
          <canvas id="activityChart" role="img" aria-label="Bar chart of tasks completed per day over the last 7 days"></canvas>
        </div>
      </section>
    `;

    this.bindTaskOverview(container);
    this.renderProjectsPreview(container.querySelector("#projectsPreview"));
    renderTaskList();
    renderActivityChart();
  },

  bindTaskOverview(container) {
    container.querySelector("#newTaskBtn2").addEventListener("click", () => openTaskModal());
    container.querySelector("#filterCategory").addEventListener("change", renderTaskList);
    container.querySelector("#filterStatus").addEventListener("change", renderTaskList);

    const taskList = container.querySelector("#taskList");
    taskList.addEventListener("click", (e) => {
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
      } else if (action === "edit") {
        openTaskModal(Tasks.getById(id));
      }
    });
    taskList.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches(".task-item__body")) {
        e.preventDefault();
        openTaskModal(Tasks.getById(e.target.closest(".task-item").dataset.id));
      }
    });
  },

  /**
   * Temporary preview until the real Projects module (Phase 4).
   * Shows live task counts grouped by category so the panel
   * is data-driven even before the module exists.
   */
  renderProjectsPreview(el) {
    const tasks = Tasks.getAll();
    const categories = Tasks.CATEGORIES.map((cat) => {
      const catTasks = tasks.filter((t) => t.category === cat);
      const done = catTasks.filter((t) => t.status === "done").length;
      return { cat, total: catTasks.length, done, pct: catTasks.length ? Math.round((done / catTasks.length) * 100) : 0 };
    });
    el.innerHTML = categories
      .map(
        (c) => `
        <div class="project-item">
          <div class="project-item__top">
            <span class="project-item__name">${UI.esc(c.cat)}</span>
            <span class="project-item__percent">${c.pct}%</span>
          </div>
          <div class="progress-bar">
            <div class="progress-bar__fill progress-bar__fill--blue" style="width:${c.pct}%"></div>
          </div>
          <span class="project-item__meta">${c.done} of ${c.total} tasks done</span>
        </div>`
      )
      .join("");
  },
};
