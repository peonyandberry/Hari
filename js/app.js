/* ============================================
   app.js
   Main entry point. Handles UI state, events,
   and ties storage.js + tasks.js together.
   ============================================ */

document.addEventListener("DOMContentLoaded", () => {
  // ---------- Element references ----------
  const taskList = document.getElementById("taskList");
  const taskEmpty = document.getElementById("taskEmpty");
  const searchInput = document.getElementById("searchInput");
  const filterCategory = document.getElementById("filterCategory");
  const filterStatus = document.getElementById("filterStatus");

  const modal = document.getElementById("taskModal");
  const modalTitle = document.getElementById("taskModalTitle");
  const taskForm = document.getElementById("taskForm");
  const fields = {
    title: document.getElementById("taskTitle"),
    category: document.getElementById("taskCategory"),
    priority: document.getElementById("taskPriority"),
    status: document.getElementById("taskStatus"),
    due: document.getElementById("taskDue"),
  };

  const statsEls = {
    completed: document.getElementById("statCompleted"),
    pending: document.getElementById("statPending"),
    overdue: document.getElementById("statOverdue"),
  };

  const activityCanvas = document.getElementById("activityChart");

  let editingId = null; // task being edited in the modal, if any

  // ---------- Modal helpers ----------
  function openModal(task = null) {
    editingId = task ? task.id : null;
    modalTitle.textContent = task ? "Edit Task" : "New Task";
    fields.title.value = task ? task.title : "";
    fields.category.value = task ? task.category : "Work";
    fields.priority.value = task ? task.priority : "Medium";
    fields.status.value = task ? task.status : "todo";
    fields.due.value = task ? task.due : "";
    modal.hidden = false;
    fields.title.focus();
  }

  function closeModal() {
    modal.hidden = true;
    editingId = null;
    taskForm.reset();
  }

  // ---------- Rendering ----------
  function getFilters() {
    return {
      search: searchInput.value,
      category: filterCategory.value,
      status: filterStatus.value,
    };
  }

  function dueLabel(task) {
    if (!task.due) return "No due date";
    const today = new Date().toISOString().slice(0, 10);
    if (task.due < today && task.status !== "done") {
      return `Overdue · due ${formatDate(task.due)}`;
    }
    if (task.due === today) return "Due today";
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    if (task.due === tomorrow) return "Due tomorrow";
    return `Due ${formatDate(task.due)}`;
  }

  function formatDate(iso) {
    return new Date(iso + "T00:00:00").toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  }

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  function render() {
    const tasks = Tasks.filter(getFilters());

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
                 aria-label="Edit task: ${escapeHtml(task.title)}">
              <span class="task-item__title ${done ? "task-item__title--done" : ""}">${escapeHtml(task.title)}</span>
              <span class="task-item__meta">${escapeHtml(meta)}</span>
            </div>
            <span class="badge ${priorityClass}">${task.priority}</span>
            <button class="task-item__delete" data-action="delete" aria-label="Delete task: ${escapeHtml(task.title)}">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </li>`;
      })
      .join("");

    taskEmpty.hidden = tasks.length > 0;
    renderStats();
    renderActivityChart();
  }

  function renderStats() {
    const stats = Tasks.stats();
    statsEls.completed.textContent = stats.completed;
    statsEls.pending.textContent = stats.pending;
    statsEls.overdue.hidden = stats.overdue === 0;
    statsEls.overdue.textContent = `${stats.overdue} overdue`;
  }

  function renderActivityChart() {
    if (!activityCanvas || typeof Chart === "undefined") return;
    Charts.activityChart(activityCanvas, Tasks.completionsPerDay(7));
  }

  // ---------- Events: modal ----------
  document.getElementById("newTaskBtn").addEventListener("click", () => openModal());
  document.getElementById("newTaskBtn2").addEventListener("click", () => openModal());
  modal.addEventListener("click", (e) => {
    if (e.target.closest("[data-close-modal]")) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) closeModal();
  });

  taskForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = {
      title: fields.title.value,
      category: fields.category.value,
      priority: fields.priority.value,
      status: fields.status.value,
      due: fields.due.value,
    };
    if (editingId) {
      Tasks.update(editingId, data);
    } else {
      Tasks.add(data);
    }
    closeModal();
    render();
  });

  // ---------- Events: task list (toggle / edit / delete) ----------
  taskList.addEventListener("click", (e) => {
    const item = e.target.closest(".task-item");
    if (!item) return;
    const id = item.dataset.id;
    const actionEl = e.target.closest("[data-action]");
    const action = actionEl ? actionEl.dataset.action : null;

    if (action === "toggle") {
      Tasks.toggleDone(id);
      render();
    } else if (action === "delete") {
      if (confirm("Delete this task?")) {
        Tasks.delete(id);
        render();
      }
    } else if (action === "edit") {
      openModal(Tasks.getById(id));
    }
  });

  // Keyboard: Enter/Space on the task body opens edit
  taskList.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches(".task-item__body")) {
      e.preventDefault();
      openModal(Tasks.getById(e.target.closest(".task-item").dataset.id));
    }
  });

  // ---------- Events: filters ----------
  searchInput.addEventListener("input", render);
  filterCategory.addEventListener("change", render);
  filterStatus.addEventListener("change", render);

  // ---------- Events: mobile sidebar ----------
  const sidebar = document.getElementById("sidebar");
  const menuBtn = document.getElementById("menuBtn");
  const overlay = document.getElementById("overlay");
  if (menuBtn && sidebar && overlay) {
    menuBtn.addEventListener("click", () => sidebar.classList.add("sidebar--open"));
    overlay.addEventListener("click", () => sidebar.classList.remove("sidebar--open"));
  }

  // ---------- Init ----------
  Tasks.seedIfEmpty();
  render();
});
