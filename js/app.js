/* ============================================
   app.js
   Application bootstrap. Registers routes, wires
   global events (modal, search, mobile nav),
   subscribes to data changes, and starts the
   router. Page-specific UI lives in js/pages/.
   ============================================ */

document.addEventListener("DOMContentLoaded", () => {
  /* ---------- Global error handling ---------- */
  window.addEventListener("error", (e) => {
    console.error("Unhandled error:", e.error || e.message);
    UI.toast("Something went wrong. See console for details.", "error");
  });
  window.addEventListener("unhandledrejection", (e) => {
    console.error("Unhandled promise rejection:", e.reason);
    UI.toast("Something went wrong. See console for details.", "error");
  });

  /* ---------- Register routes ---------- */
  Router.register("dashboard", DashboardPage);
  Router.register("tasks", TasksPage);
  Router.register("projects", ProjectsPage);
  Router.register("goals", GoalsPage);
  Router.register("planner", PlannerPage);
  Router.register("calendar", CalendarPage);
  Router.register("focus", FocusPage);
  Router.register("habits", HabitsPage);
  Router.register("notes", NotesPage);
  Router.register("learning", LearningPage);
  Router.register("analytics", AnalyticsPage);
  Router.register("settings", SettingsPage);
  Router.register("assistant", AssistantPage);


  /* ---------- Theme toggle (persisted) ---------- */
  const themeToggle = document.getElementById("themeToggle");
  const THEME_KEY = "proddash.theme";
  const applyTheme = (theme) => {
    document.body.dataset.theme = theme;
    const sun = themeToggle.querySelector(".icon-sun");
    const moon = themeToggle.querySelector(".icon-moon");
    // In dark mode show the sun (switch to light); in light mode show the moon
    if (sun && moon) {
      sun.hidden = theme !== "dark";
      moon.hidden = theme === "dark";
    }
  };
  const savedTheme = Storage.load(THEME_KEY, "dark");
  applyTheme(savedTheme === "light" ? "light" : "dark");
  themeToggle.addEventListener("click", () => {
    const next = document.body.dataset.theme === "light" ? "dark" : "light";
    applyTheme(next);
    Storage.save(THEME_KEY, next);
    UI.toast(`${next === "light" ? "Light" : "Dark"} theme enabled.`, "info", 1800);
  });

  /* ---------- Dropdown menus (notifications, quick add, profile) ---------- */
  const closeAllDropdowns = (except = null) => {
    document.querySelectorAll(".dropdown").forEach((d) => {
      if (d !== except) d.hidden = true;
    });
  };
  const wireDropdown = (btnId, menuId) => {
    const btn = document.getElementById(btnId);
    const menu = document.getElementById(menuId);
    if (!btn || !menu) return;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = menu.hidden;
      closeAllDropdowns();
      menu.hidden = !willOpen;
    });
    menu.addEventListener("click", (e) => e.stopPropagation());
  };
  wireDropdown("notifBtn", "notifMenu");
  // Notification center: render list on open
  function renderNotifMenu() {
    const list = document.getElementById("notifList");
    const empty = document.getElementById("notifEmpty");
    if (!list || !empty) return;
    const items = Reminders.collectFiltered();
    const read = new Set(Reminders._readKeys());
    list.innerHTML = items
      .map(
        (n) => `
      <li class="notif-item ${read.has(n.key) ? "" : "notif-item--unread"}" data-key="${UI.esc(n.key)}" data-route="${n.route}">
        <span class="notif-item__icon">${n.icon}</span>
        <div class="notif-item__body">
          <span class="notif-item__title">${UI.esc(n.title)}</span>
          <span class="notif-item__sub">${UI.esc(n.body)}</span>
        </div>
        <span class="notif-item__dot" aria-hidden="true"></span>
      </li>`
      )
      .join("");
    empty.hidden = items.length > 0;
    // Badge
    const badge = document.getElementById("notifBadge");
    const unread = Reminders.unreadCount();
    badge.hidden = unread === 0;
    badge.textContent = unread;
    // item clicks: mark read + navigate
    list.querySelectorAll(".notif-item").forEach((el) => {
      el.addEventListener("click", () => {
        const route = el.dataset.route;
        Reminders.markRead(el.dataset.key);
        closeAllDropdowns();
        Router.go(route); // navigate LAST so re-renders don't race
      });
    });
  }
  document.getElementById("notifBtn").addEventListener("click", () => {
    // refresh the list each time the menu opens
    setTimeout(renderNotifMenu, 0);
  });
  document.getElementById("notifMarkAll").addEventListener("click", () => {
    Reminders.markAllRead();
    renderNotifMenu();
  });
  wireDropdown("quickAddWrap", "quickAddMenu"); // wrap = the button sits before the menu
  // Quick Add button is outside the wrap; open the menu relative to it
  document.getElementById("quickAddBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    const menu = document.getElementById("quickAddMenu");
    const willOpen = menu.hidden;
    closeAllDropdowns();
    menu.hidden = !willOpen;
  });
  wireDropdown("profileBtn", "profileMenu");
  document.addEventListener("click", (e) => {
    // Don't close when clicking inside the notification list (items navigate + mark read)
    if (e.target.closest(".notif-item")) return;
    closeAllDropdowns();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAllDropdowns();
  });
  // Quick Add actions
  document.getElementById("quickAddMenu").addEventListener("click", (e) => {
    const item = e.target.closest("[data-quickadd]");
    if (!item) return;
    closeAllDropdowns();
    if (item.dataset.quickadd === "task") openTaskModal();
  });
  // Profile menu navigation
  document.getElementById("profileMenu").addEventListener("click", (e) => {
    const item = e.target.closest("[data-nav]");
    if (!item) return;
    closeAllDropdowns();
    Router.go(item.dataset.nav);
  });

  /* ---------- Task modal (global) ---------- */
  const modal = document.getElementById("taskModal");
  const modalTitle = document.getElementById("taskModalTitle");
  const taskForm = document.getElementById("taskForm");
  const fields = {
    title: document.getElementById("taskTitle"),
    description: document.getElementById("taskDescription"),
    category: document.getElementById("taskCategory"),
    priority: document.getElementById("taskPriority"),
    status: document.getElementById("taskStatus"),
    due: document.getElementById("taskDue"),
    project: document.getElementById("taskProject"),
  };

  let editingId = null;

  /** Populate the project dropdown in the task modal */
  function refreshTaskProjectOptions(selectedId = "") {
    fields.project.innerHTML =
      `<option value="">No project</option>` +
      Projects.getAll()
        .map((p) => `<option value="${p.id}" ${p.id === selectedId ? "selected" : ""}>${UI.esc(p.name)}</option>`)
        .join("");
  }

  window.openTaskModal = function (task = null) {
    editingId = task ? task.id : null;
    modalTitle.textContent = task ? "Edit Task" : "New Task";
    refreshTaskProjectOptions(task ? task.projectId || "" : "");
    fields.title.value = task ? task.title : "";
    fields.description.value = task ? task.description || "" : "";
    fields.category.value = task ? task.category : "Work";
    fields.priority.value = task ? task.priority : "Medium";
    fields.status.value = task ? task.status : "todo";
    fields.due.value = task ? task.due : "";
    modal.hidden = false;
    fields.title.focus();
  };

  function closeModal() {
    modal.hidden = true;
    editingId = null;
    taskForm.reset();
  }

  modal.addEventListener("click", (e) => {
    if (e.target.closest("[data-close-modal]")) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) closeModal();
  });

  taskForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = fields.title.value.trim();
    if (!title) {
      UI.toast("Please enter a task title.", "warning");
      fields.title.focus();
      return;
    }
    const data = {
      title,
      description: fields.description.value,
      category: fields.category.value,
      priority: fields.priority.value,
      status: fields.status.value,
      due: fields.due.value,
      projectId: fields.project.value || null,
    };
    try {
      if (editingId) {
        Tasks.update(editingId, data);
        UI.toast("Task updated.", "success");
      } else {
        Tasks.add(data);
        UI.toast("Task created.", "success");
      }
      closeModal();
    } catch (err) {
      UI.toast(err.message || "Could not save the task.", "error");
    }
  });

  /* ---------- Data → UI subscriptions ---------- */
  // Any data change re-renders the visible page. The router's
  // render functions always read the latest data from services,
  // so a single forced re-render is enough — pages should NOT
  // additionally call their own renderList() on state events.
  let rerenderQueued = false;
  const collections = ["tasks", "projects", "goals", "events", "habits", "notes", "resources"];
  State.on("tasks:changed", () => Gamification.sync());
  collections.forEach((col) => {
    State.on(`${col}:changed`, () => {
      if (rerenderQueued) return;
      rerenderQueued = true;
      requestAnimationFrame(() => {
        rerenderQueued = false;
        // Preserve open modals/details: skip re-render only if a modal is
        // actually VISIBLE (page templates keep hidden .modal elements in DOM)
        const visibleModal = document.querySelector(".modal:not([hidden])");
        if (visibleModal) return; // modal flows re-render themselves on close
        if (Router.current) Router.handle(true);
      });
    });
  });

  // Global search box filters tasks on the dashboard
  const searchInput = document.getElementById("searchInput");
  searchInput.addEventListener("input", () => {
    if (Router.current === "dashboard") {
      const list = document.getElementById("taskList");
      if (list) renderTaskList();
    }
  });

  // Note: the topbar's "+ Quick Add" button handles task creation via the
  // Quick Add menu; the dashboard's "+ Add task" opens the modal directly.

  /* ---------- Mobile sidebar ---------- */
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("overlay");
  document.getElementById("menuBtn").addEventListener("click", () => sidebar.classList.add("sidebar--open"));
  overlay.addEventListener("click", () => sidebar.classList.remove("sidebar--open"));

  /* ---------- Init ---------- */
  Tasks.seedIfEmpty();
  Projects.seedIfEmpty();
  Goals.seedIfEmpty();
  Planner.seedIfEmpty();
  Habits.seedIfEmpty();
  Notes.seedIfEmpty();
  Learning.seedIfEmpty();
  Gamification.sync();
  Router.start();
  UI.refreshIcons();
});

/* ---------- Shared render helpers (used by dashboard page) ---------- */

function taskFilters() {
  const searchInput = document.getElementById("searchInput");
  const cat = document.getElementById("filterCategory");
  const status = document.getElementById("filterStatus");
  return {
    search: searchInput ? searchInput.value : "",
    category: cat ? cat.value : "",
    status: status ? status.value : "",
  };
}

function dueLabel(task) {
  if (!task.due) return "No due date";
  const today = new Date().toISOString().slice(0, 10);
  if (task.due < today && task.status !== "done") return `Overdue · due ${formatDate(task.due)}`;
  if (task.due === today) return "Due today";
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  if (task.due === tomorrow) return "Due tomorrow";
  return `Due ${formatDate(task.due)}`;
}

function formatDate(iso) {
  return new Date(iso + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function renderTaskList() {
  const taskList = document.getElementById("taskList");
  const taskEmpty = document.getElementById("taskEmpty");
  if (!taskList) return;

  const tasks = Tasks.filter(taskFilters());
  taskList.innerHTML = tasks
    .map((task) => {
      const done = task.status === "done";
      const priorityClass = `badge--${task.priority.toLowerCase()}`;
      const meta = `${task.category} · ${dueLabel(task)}`;
      return `
        <li class="task-item" data-id="${task.id}">
          <button class="task-item__check ${done ? "task-item__check--done" : ""}"
                  data-action="toggle" aria-label="${done ? "Mark as not done" : "Mark as done"}"
                  aria-pressed="${done}">
            ${done ? '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : ""}
          </button>
          <div class="task-item__body" data-action="edit" role="button" tabindex="0"
               aria-label="Edit task: ${UI.esc(task.title)}">
            <span class="task-item__title ${done ? "task-item__title--done" : ""}">${UI.esc(task.title)}</span>
            <span class="task-item__meta">${UI.esc(meta)}</span>
          </div>
          <span class="badge ${priorityClass}">${UI.esc(task.priority)}</span>
          <button class="task-item__delete" data-action="delete" aria-label="Delete task: ${UI.esc(task.title)}">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </li>`;
    })
    .join("");

  if (taskEmpty) taskEmpty.hidden = tasks.length > 0;
  const stats = Tasks.stats();
  const completedEl = document.getElementById("statCompleted");
  const pendingEl = document.getElementById("statPending");
  const overdueEl = document.getElementById("statOverdue");
  if (completedEl) completedEl.textContent = stats.completed;
  if (pendingEl) pendingEl.textContent = stats.pending;
  if (overdueEl) {
    overdueEl.hidden = stats.overdue === 0;
    overdueEl.textContent = `${stats.overdue} overdue`;
  }
}

function renderActivityChart() {
  const canvas = document.getElementById("activityChart");
  if (!canvas || typeof Chart === "undefined") return;
  Charts.activityChart(canvas, Tasks.completionsPerDay(7));
}
