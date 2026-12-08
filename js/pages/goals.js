/* ============================================
   pages/goals.js
   Goals page: goal cards with progress rings/bars,
   type + category filters, quick progress update,
   milestone management.
   ============================================ */

const GoalsPage = {
  title: "Goals",
  filterType: "",
  filterCategory: "",

  render(container) {
    container.innerHTML = `
      <div class="page-heading page-heading--row">
        <div>
          <h1>Goals</h1>
          <p class="page-heading__subtitle">Set measurable targets and track your progress.</p>
        </div>
        <button class="btn" id="addGoalBtn">+ New Goal</button>
      </div>

      <div class="toolbar card">
        <select id="goalFilterType" class="task-filters__select" aria-label="Filter by goal type">
          <option value="">All types</option>
          ${Goals.TYPES.map((t) => `<option value="${t}">${Goals.TYPE_LABELS[t]}</option>`).join("")}
        </select>
        <select id="goalFilterCategory" class="task-filters__select" aria-label="Filter by goal category">
          <option value="">All categories</option>
          ${Goals.CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("")}
        </select>
        <span class="toolbar__stat" id="goalSummary"></span>
      </div>

      <div id="goalsRoot"></div>

      <!-- Goal create/edit modal -->
      <div class="modal" id="goalModal" hidden>
        <div class="modal__backdrop" data-close-goal-modal></div>
        <div class="modal__dialog card" role="dialog" aria-modal="true" aria-labelledby="goalModalTitle">
          <header class="modal__header">
            <h2 id="goalModalTitle">New Goal</h2>
            <button class="modal__close" data-close-goal-modal aria-label="Close">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
          <form id="goalForm">
            <div class="form-field">
              <label for="goalTitle">Title</label>
              <input type="text" id="goalTitle" required maxlength="100" placeholder="e.g. Read 4 books this year" />
            </div>
            <div class="form-field">
              <label for="goalDescription">Description <span class="form-optional">(optional)</span></label>
              <textarea id="goalDescription" rows="2" maxlength="400" placeholder="Why does this goal matter?"></textarea>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label for="goalType">Type</label>
                <select id="goalType">
                  ${Goals.TYPES.map((t) => `<option value="${t}" ${t === "monthly" ? "selected" : ""}>${Goals.TYPE_LABELS[t]}</option>`).join("")}
                </select>
              </div>
              <div class="form-field">
                <label for="goalCategory">Category</label>
                <select id="goalCategory">
                  ${Goals.CATEGORIES.map((c) => `<option value="${c}" ${c === "Personal" ? "selected" : ""}>${c}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label for="goalTarget">Target</label>
                <input type="number" id="goalTarget" required min="1" step="any" placeholder="10" />
              </div>
              <div class="form-field">
                <label for="goalCurrent">Current progress</label>
                <input type="number" id="goalCurrent" min="0" step="any" placeholder="0" />
              </div>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label for="goalUnit">Unit <span class="form-optional">(e.g. books, km)</span></label>
                <input type="text" id="goalUnit" maxlength="20" placeholder="unit" />
              </div>
              <div class="form-field">
                <label for="goalDeadline">Deadline <span class="form-optional">(optional)</span></label>
                <input type="date" id="goalDeadline" />
              </div>
            </div>
            <div class="modal__actions">
              <button type="button" class="btn btn--ghost" data-close-goal-modal>Cancel</button>
              <button type="submit" class="btn">Save goal</button>
            </div>
          </form>
        </div>
      </div>

      <div id="goalDetailRoot"></div>
    `;

    container.querySelector("#addGoalBtn").addEventListener("click", () => this.openModal());
    container.querySelector("#goalForm").addEventListener("submit", (e) => this.onSubmit(e));
    container.querySelector("#goalModal").addEventListener("click", (e) => {
      if (e.target.closest("[data-close-goal-modal]")) this.closeModal();
    });
    container.querySelector("#goalFilterType").addEventListener("change", (e) => {
      this.filterType = e.target.value;
      this.renderList();
    });
    container.querySelector("#goalFilterCategory").addEventListener("change", (e) => {
      this.filterCategory = e.target.value;
      this.renderList();
    });

    this.renderList();
  },

  renderList() {
    const root = document.getElementById("goalsRoot");
    if (!root) return;
    let goals = Goals.getAll();
    if (this.filterType) goals = goals.filter((g) => g.type === this.filterType);
    if (this.filterCategory) goals = goals.filter((g) => g.category === this.filterCategory);
    goals = [...goals].sort((a, b) => Goals.percent(b) - Goals.percent(a));

    const stats = Goals.stats();
    document.getElementById("goalSummary").textContent =
      `${stats.total} goals · ${stats.completed} completed · avg ${stats.avgPercent}%`;

    if (goals.length === 0) {
      root.innerHTML = "";
      root.appendChild(
        UI.emptyState({
          title: "No goals yet",
          message: "Create a measurable goal to track progress over time.",
          icon: "target",
          actionLabel: "+ New Goal",
          onAction: () => this.openModal(),
        })
      );
      return;
    }

    root.innerHTML = `<div class="projects-grid">${goals.map((g) => this.card(g)).join("")}</div>`;
    this.bindCardEvents(root);
    UI.refreshIcons();
  },

  card(goal) {
    const pct = Goals.percent(goal);
    const complete = Goals.isComplete(goal);
    const overdue = Goals.isOverdue(goal);
    return `
      <article class="card project-card goal-card" data-id="${goal.id}">
        <header class="project-card__header">
          <h3>${UI.esc(goal.title)}</h3>
          <span class="status-chip status-chip--${complete ? "completed" : overdue ? "on-hold" : "active"}">${complete ? "Achieved" : overdue ? "Overdue" : "In Progress"}</span>
        </header>
        <div class="goal-card__meta-row">
          <span class="task-detail__chip">${Goals.TYPE_LABELS[goal.type]}</span>
          <span class="task-detail__chip">${UI.esc(goal.category)}</span>
          ${goal.deadline ? `<span class="task-detail__chip">${UI.esc(formatDate(goal.deadline))}</span>` : ""}
        </div>
        <div class="project-card__progress">
          <div class="project-item__top">
            <span class="project-item__percent">${pct}%</span>
            <span class="goal-card__numbers">${goal.current} / ${goal.target}${goal.unit ? " " + UI.esc(goal.unit) : ""}</span>
          </div>
          <div class="progress-bar">
            <div class="progress-bar__fill ${complete ? "progress-bar__fill--green" : "progress-bar__fill--blue"}" style="width:${pct}%"></div>
          </div>
          <span class="project-item__meta">${goal.milestones ? goal.milestones.filter((m) => m.done).length : 0}/${goal.milestones ? goal.milestones.length : 0} milestones</span>
        </div>
        <div class="goal-card__quick-update">
          <button class="btn btn--ghost" data-action="dec" aria-label="Decrease progress">−1</button>
          <button class="btn btn--ghost" data-action="inc" aria-label="Increase progress">+1</button>
          <span class="goal-card__spacer"></span>
          <button class="btn btn--ghost" data-action="detail">Open</button>
          <button class="btn btn--ghost" data-action="edit">Edit</button>
          <button class="btn btn--ghost btn--danger-ghost" data-action="delete">Delete</button>
        </div>
      </article>`;
  },

  bindCardEvents(root) {
    root.addEventListener("click", (e) => {
      const cardEl = e.target.closest(".goal-card");
      if (!cardEl) return;
      const id = cardEl.dataset.id;
      const goal = Goals.getById(id);
      const actionEl = e.target.closest("[data-action]");
      const action = actionEl ? actionEl.dataset.action : null;
      if (action === "inc" || action === "dec") {
        const step = action === "inc" ? 1 : -1;
        Goals.update(id, { current: goal.current + step });
        UI.toast(`Progress: ${Goals.update ? "" : ""}${goal.current + step} / ${goal.target}`, "info", 1400);
      } else if (action === "detail") this.showDetail(id);
      else if (action === "edit") this.openModal(goal);
      else if (action === "delete") {
        UI.confirm("Delete this goal? This cannot be undone.", { title: "Delete goal", confirmLabel: "Delete", danger: true })
          .then((ok) => ok && Goals.delete(id));
      }
    });
  },

  /* ---------- Detail with milestones ---------- */
  showDetail(id) {
    const goal = Goals.getById(id);
    const root = document.getElementById("goalDetailRoot");
    if (!goal || !root) return;
    const pct = Goals.percent(goal);
    root.innerHTML = `
      <div class="modal" style="z-index: 60">
        <div class="modal__backdrop" data-close-gd></div>
        <div class="modal__dialog card modal__dialog--wide" role="dialog" aria-modal="true" aria-label="Goal details">
          <header class="modal__header">
            <h2>${UI.esc(goal.title)}</h2>
            <button class="modal__close" data-close-gd aria-label="Close">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
          <div class="project-detail">
            <div class="project-detail__summary">
              <span class="status-chip status-chip--active">${Goals.TYPE_LABELS[goal.type]}</span>
              <span class="task-detail__chip">${UI.esc(goal.category)}</span>
              ${goal.deadline ? `<span class="task-detail__chip">Deadline ${UI.esc(formatDate(goal.deadline))}</span>` : ""}
              <span class="task-detail__chip">${pct}% complete</span>
            </div>
            <div class="project-card__progress" style="margin-bottom: var(--space-4)">
              <div class="progress-bar">
                <div class="progress-bar__fill progress-bar__fill--blue" style="width:${pct}%"></div>
              </div>
              <span class="project-item__meta">${goal.current} / ${goal.target}${goal.unit ? " " + UI.esc(goal.unit) : ""}</span>
            </div>
            <div class="goal-detail__set-progress">
              <label for="goalProgressInput" class="form-optional">Set current progress</label>
              <div class="milestone-add">
                <input type="number" id="goalProgressInput" min="0" max="${goal.target}" step="any" value="${goal.current}" />
                <button type="button" class="btn" data-set-progress>Update</button>
              </div>
            </div>
            ${goal.description ? `<p class="task-detail__desc">${UI.esc(goal.description)}</p>` : ""}
            <h4 class="project-detail__section">Milestones</h4>
            <ul class="milestone-list">
              ${(goal.milestones || [])
                .map(
                  (m) => `
                <li class="milestone-item" data-ms-id="${m.id}">
                  <button class="task-item__check ${m.done ? "task-item__check--done" : ""}" data-ms-toggle aria-pressed="${m.done}" aria-label="Toggle milestone: ${UI.esc(m.title)}">
                    ${m.done ? '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : ""}
                  </button>
                  <span class="milestone-item__title ${m.done ? "task-item__title--done" : ""}">${UI.esc(m.title)}</span>
                  <button class="task-item__delete" data-ms-remove aria-label="Remove milestone: ${UI.esc(m.title)}">×</button>
                </li>`
                )
                .join("")}
              ${(goal.milestones || []).length === 0 ? '<li class="milestone-empty">No milestones yet.</li>' : ""}
            </ul>
            <form class="milestone-add" data-ms-form>
              <input type="text" placeholder="Add a milestone…" maxlength="80" aria-label="New milestone title" />
              <button type="submit" class="btn">Add</button>
            </form>
          </div>
          <div class="modal__actions">
            <button class="btn btn--ghost" data-close-gd>Close</button>
          </div>
        </div>
      </div>`;

    const dlg = root.querySelector(".modal");
    dlg.addEventListener("click", (e) => {
      if (e.target.closest("[data-close-gd]")) {
        root.innerHTML = "";
        this.renderList();
        return;
      }
      if (e.target.closest("[data-set-progress]")) {
        const val = dlg.querySelector("#goalProgressInput").value;
        try {
          Goals.update(id, { current: val });
          UI.toast("Progress updated.", "success");
          this.showDetail(id);
        } catch (err) {
          UI.toast(err.message, "error");
        }
        return;
      }
      const msItem = e.target.closest(".milestone-item");
      if (msItem && e.target.closest("[data-ms-toggle]")) {
        Goals.toggleMilestone(id, msItem.dataset.msId);
        this.showDetail(id);
      } else if (msItem && e.target.closest("[data-ms-remove]")) {
        Goals.removeMilestone(id, msItem.dataset.msId);
        this.showDetail(id);
      }
    });
    dlg.querySelector("[data-ms-form]").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = e.target.querySelector("input");
      try {
        Goals.addMilestone(id, input.value);
        input.value = "";
        this.showDetail(id);
      } catch (err) {
        UI.toast(err.message, "warning");
      }
    });
  },

  /* ---------- Modal ---------- */
  openModal(goal = null) {
    const modal = document.getElementById("goalModal");
    document.getElementById("goalModalTitle").textContent = goal ? "Edit Goal" : "New Goal";
    document.getElementById("goalTitle").value = goal ? goal.title : "";
    document.getElementById("goalDescription").value = goal ? goal.description || "" : "";
    document.getElementById("goalType").value = goal ? goal.type : "monthly";
    document.getElementById("goalCategory").value = goal ? goal.category : "Personal";
    document.getElementById("goalTarget").value = goal ? goal.target : "";
    document.getElementById("goalCurrent").value = goal ? goal.current : 0;
    document.getElementById("goalUnit").value = goal ? goal.unit || "" : "";
    document.getElementById("goalDeadline").value = goal ? goal.deadline || "" : "";
    this._editingId = goal ? goal.id : null;
    modal.hidden = false;
    document.getElementById("goalTitle").focus();
  },

  closeModal() {
    document.getElementById("goalModal").hidden = true;
    this._editingId = null;
    document.getElementById("goalForm").reset();
  },

  onSubmit(e) {
    e.preventDefault();
    const data = {
      title: document.getElementById("goalTitle").value,
      description: document.getElementById("goalDescription").value,
      type: document.getElementById("goalType").value,
      category: document.getElementById("goalCategory").value,
      target: document.getElementById("goalTarget").value,
      current: document.getElementById("goalCurrent").value,
      unit: document.getElementById("goalUnit").value,
      deadline: document.getElementById("goalDeadline").value,
    };
    try {
      if (this._editingId) {
        Goals.update(this._editingId, data);
        UI.toast("Goal updated.", "success");
      } else {
        Goals.add(data);
        UI.toast("Goal created.", "success");
      }
      this.closeModal();
    } catch (err) {
      UI.toast(err.message || "Could not save the goal.", "error");
    }
  },
};
