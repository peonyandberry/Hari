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
    const projectStats = Projects.stats();
    const goalStats = Goals.stats();
    const todayKey = Planner.dayKey();
    const todayEvents = Planner.forDay(todayKey);
    // Upcoming deadlines: nearest task due dates + project ends
    const today = todayKey;
    const deadlines = [
      ...Tasks.getAll()
        .filter((t) => t.due && t.due >= today && t.status !== "done")
        .sort((a, b) => a.due.localeCompare(b.due))
        .slice(0, 4)
        .map((t) => ({ label: t.title, date: t.due, kind: "task" })),
      ...Projects.getAll()
        .filter((p) => p.end && p.end >= today && p.status !== "completed")
        .sort((a, b) => a.end.localeCompare(b.end))
        .slice(0, 2)
        .map((p) => ({ label: p.name, date: p.end, kind: "project" })),
    ]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);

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
          <span class="stat-card__trend stat-card__trend--up">${stats.total} total</span>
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
            <span class="stat-card__value" id="statProjects">${projectStats.active}</span>
            <span class="stat-card__label">Active projects</span>
          </div>
          <span class="stat-card__trend stat-card__trend--up">${projectStats.total} total</span>
        </article>

        <article class="card stat-card">
          <div class="stat-card__icon stat-card__icon--purple">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
          </div>
          <div class="stat-card__body">
            <span class="stat-card__value">${goalStats.avgPercent}%</span>
            <span class="stat-card__label">Goal completion</span>
          </div>
          <span class="stat-card__trend stat-card__trend--up">${goalStats.completed}/${goalStats.total} achieved</span>
        </article>
      </section>

      <div class="grid-2">
        <section class="card panel" aria-label="Task overview">
          <header class="panel__header">
            <h2>Task Overview</h2>
            <button class="panel__link panel__link--btn" data-nav="tasks">View all</button>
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
              ${Tasks.STATUSES.map((s) => `<option value="${s}">${Tasks.STATUS_LABELS[s]}</option>`).join("")}
            </select>
          </div>

          <ul class="task-list" id="taskList"></ul>
          <p class="task-list__empty" id="taskEmpty" hidden>No tasks match your filters.</p>
        </section>

        <div class="dash-col">
          <section class="card panel" aria-label="Project progress">
            <header class="panel__header">
              <h2>Project Progress</h2>
              <button class="panel__link panel__link--btn" data-nav="projects">View all</button>
            </header>
            <ul class="project-list" id="dashProjects"></ul>
          </section>

          <section class="card panel" aria-label="Today's schedule">
            <header class="panel__header">
              <h2>Today's Schedule</h2>
              <button class="panel__link panel__link--btn" data-nav="planner">Open planner</button>
            </header>
            <ul class="task-list" id="dashSchedule"></ul>
            <p class="task-list__empty" id="dashScheduleEmpty" ${todayEvents.length ? "hidden" : ""}>Nothing planned for today.</p>
          </section>

          <section class="card panel" aria-label="Upcoming deadlines">
            <header class="panel__header">
              <h2>Upcoming Deadlines</h2>
              <button class="panel__link panel__link--btn" data-nav="calendar">Calendar</button>
            </header>
            <ul class="task-list" id="dashDeadlines"></ul>
            <p class="task-list__empty" id="dashDeadlinesEmpty" ${deadlines.length ? "hidden" : ""}>No upcoming deadlines.</p>
          </section>
        </div>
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

    // Panel "View all" navigation
    container.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => Router.go(btn.dataset.nav));
    });

    this.bindTaskOverview(container);
    this.renderProjectList(container.querySelector("#dashProjects"));
    this.renderSchedule(container.querySelector("#dashSchedule"), todayEvents);
    this.renderDeadlines(container.querySelector("#dashDeadlines"), deadlines);
    renderTaskList();
    renderActivityChart();
  },

  renderProjectList(el) {
    const projects = Projects.getAll().filter((p) => p.status !== "completed").slice(0, 4);
    el.innerHTML = projects
      .map((p) => {
        const prog = Projects.progress(p);
        return `
        <li class="project-item">
          <div class="project-item__top">
            <span class="project-item__name">${UI.esc(p.name)}</span>
            <span class="project-item__percent">${prog.percent}%</span>
          </div>
          <div class="progress-bar">
            <div class="progress-bar__fill progress-bar__fill--blue" style="width:${prog.percent}%"></div>
          </div>
          <span class="project-item__meta">${prog.taskDone} of ${prog.taskTotal} tasks · ${prog.milestoneDone}/${prog.milestoneTotal} milestones</span>
        </li>`;
      })
      .join("");
    if (!projects.length) el.innerHTML = '<li class="task-list__empty">No active projects yet.</li>';
  },

  renderSchedule(el, events) {
    el.innerHTML = events
      .map(
        (ev) => `
      <li class="task-item">
        <span class="task-item__check ${ev.done ? "task-item__check--done" : ""}" aria-hidden="true">
          ${ev.done ? '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : ""}
        </span>
        <div class="task-item__body">
          <span class="task-item__title ${ev.done ? "task-item__title--done" : ""}">${UI.esc(ev.title)}</span>
          <span class="task-item__meta">${ev.start ? UI.esc(ev.start) + (ev.end ? "–" + UI.esc(ev.end) : "") : "Anytime"} · ${UI.esc(ev.category)}</span>
        </div>
      </li>`
      )
      .join("");
  },

  renderDeadlines(el, deadlines) {
    el.innerHTML = deadlines
      .map((d) => {
        const dateObj = new Date(d.date + "T00:00:00");
        const days = Math.round((dateObj - new Date(Planner.dayKey() + "T00:00:00")) / 86400000);
        const when = days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`;
        return `
        <li class="task-item">
          <div class="task-item__body">
            <span class="task-item__title">${UI.esc(d.label)}</span>
            <span class="task-item__meta">${d.kind === "project" ? "📁 Project" : "✓ Task"} · ${UI.esc(formatDate(d.date))} · ${when}</span>
          </div>
        </li>`;
      })
      .join("");
  },

  bindTaskOverview(container) {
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
};
