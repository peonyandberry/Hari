/* ============================================
   pages/projects.js
   Projects page: project cards with derived
   progress, create/edit modal, milestone
   management, task linking.
   ============================================ */

const ProjectsPage = {
  title: "Projects",

  render(container) {
    container.innerHTML = `
      <div class="page-heading page-heading--row">
        <div>
          <h1>Projects</h1>
          <p class="page-heading__subtitle">Group related tasks and track overall progress.</p>
        </div>
        <button class="btn" id="addProjectBtn">+ New Project</button>
      </div>
      <div id="projectsRoot"></div>

      <!-- Project create/edit modal -->
      <div class="modal" id="projectModal" hidden>
        <div class="modal__backdrop" data-close-project-modal></div>
        <div class="modal__dialog card" role="dialog" aria-modal="true" aria-labelledby="projectModalTitle">
          <header class="modal__header">
            <h2 id="projectModalTitle">New Project</h2>
            <button class="modal__close" data-close-project-modal aria-label="Close">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
          <form id="projectForm">
            <div class="form-field">
              <label for="projectName">Name</label>
              <input type="text" id="projectName" required maxlength="80" placeholder="Project name" />
            </div>
            <div class="form-field">
              <label for="projectDescription">Description <span class="form-optional">(optional)</span></label>
              <textarea id="projectDescription" rows="3" maxlength="500" placeholder="What is this project about?"></textarea>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label for="projectStatus">Status</label>
                <select id="projectStatus">
                  ${Projects.STATUSES.map((s) => `<option value="${s}">${Projects.STATUS_LABELS[s]}</option>`).join("")}
                </select>
              </div>
              <div class="form-field">
                <label for="projectPriority">Priority</label>
                <select id="projectPriority">
                  ${Projects.PRIORITIES.map((p) => `<option value="${p}" ${p === "Medium" ? "selected" : ""}>${p}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label for="projectStart">Start date</label>
                <input type="date" id="projectStart" />
              </div>
              <div class="form-field">
                <label for="projectEnd">End date</label>
                <input type="date" id="projectEnd" />
              </div>
            </div>
            <div class="modal__actions">
              <button type="button" class="btn btn--ghost" data-close-project-modal>Cancel</button>
              <button type="submit" class="btn">Save project</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Project detail (milestones + linked tasks) -->
      <div id="projectDetailRoot"></div>
    `;

    container.querySelector("#addProjectBtn").addEventListener("click", () => this.openModal());
    container.querySelector("#projectForm").addEventListener("submit", (e) => this.onSubmit(e));
    container.querySelector("#projectModal").addEventListener("click", (e) => {
      if (e.target.closest("[data-close-project-modal]")) this.closeModal();
    });

    this.renderList();
  },

  /* ---------- List ---------- */
  renderList() {
    const root = document.getElementById("projectsRoot");
    if (!root) return;
    const projects = Projects.getAll();

    if (projects.length === 0) {
      root.innerHTML = "";
      root.appendChild(
        UI.emptyState({
          title: "No projects yet",
          message: "Create a project to group related tasks and track progress.",
          icon: "folder",
          actionLabel: "+ New Project",
          onAction: () => this.openModal(),
        })
      );
      return;
    }

    root.innerHTML = `<div class="projects-grid">${projects.map((p) => this.card(p)).join("")}</div>`;
    this.bindCardEvents(root);
    UI.refreshIcons();
  },

  card(project) {
    const prog = Projects.progress(project);
    return `
      <article class="card project-card" data-id="${project.id}">
        <header class="project-card__header">
          <h3>${UI.esc(project.name)}</h3>
          <span class="status-chip status-chip--${project.status}">${Projects.STATUS_LABELS[project.status]}</span>
        </header>
        ${project.description ? `<p class="project-card__desc">${UI.esc(project.description)}</p>` : ""}
        <div class="project-card__progress">
          <div class="project-item__top">
            <span class="project-item__percent">${prog.percent}%</span>
          </div>
          <div class="progress-bar">
            <div class="progress-bar__fill progress-bar__fill--blue" style="width:${prog.percent}%"></div>
          </div>
          <span class="project-item__meta">${prog.taskDone} of ${prog.taskTotal} tasks · ${prog.milestoneDone}/${prog.milestoneTotal} milestones</span>
        </div>
        <div class="project-card__meta">
          <span class="badge badge--${project.priority.toLowerCase()}">${UI.esc(project.priority)}</span>
          ${project.end ? `<span class="project-card__dates">${UI.esc(formatDate(project.start))} → ${UI.esc(formatDate(project.end))}</span>` : ""}
        </div>
        <footer class="project-card__actions">
          <button class="btn btn--ghost" data-action="detail">Open</button>
          <button class="btn btn--ghost" data-action="edit">Edit</button>
          <button class="btn btn--ghost btn--danger-ghost" data-action="delete">Delete</button>
        </footer>
      </article>`;
  },

  bindCardEvents(root) {
    root.addEventListener("click", (e) => {
      const cardEl = e.target.closest(".project-card");
      if (!cardEl) return;
      const id = cardEl.dataset.id;
      const actionEl = e.target.closest("[data-action]");
      const action = actionEl ? actionEl.dataset.action : null;
      if (action === "detail") this.showDetail(id);
      else if (action === "edit") this.openModal(Projects.getById(id));
      else if (action === "delete") {
        const linked = Tasks.byProject(id).total;
        UI.confirm(
          linked
            ? `Delete this project? ${linked} linked task(s) will be kept but unlinked.`
            : "Delete this project? This cannot be undone.",
          { title: "Delete project", confirmLabel: "Delete", danger: true }
        ).then((ok) => ok && Projects.delete(id));
      }
    });
  },

  /* ---------- Create/Edit modal ---------- */
  openModal(project = null) {
    const modal = document.getElementById("projectModal");
    document.getElementById("projectModalTitle").textContent = project ? "Edit Project" : "New Project";
    document.getElementById("projectName").value = project ? project.name : "";
    document.getElementById("projectDescription").value = project ? project.description || "" : "";
    document.getElementById("projectStatus").value = project ? project.status : "planning";
    document.getElementById("projectPriority").value = project ? project.priority : "Medium";
    document.getElementById("projectStart").value = project ? project.start || "" : "";
    document.getElementById("projectEnd").value = project ? project.end || "" : "";
    this._editingId = project ? project.id : null;
    modal.hidden = false;
    document.getElementById("projectName").focus();
  },

  closeModal() {
    document.getElementById("projectModal").hidden = true;
    this._editingId = null;
    document.getElementById("projectForm").reset();
  },

  onSubmit(e) {
    e.preventDefault();
    const data = {
      name: document.getElementById("projectName").value,
      description: document.getElementById("projectDescription").value,
      status: document.getElementById("projectStatus").value,
      priority: document.getElementById("projectPriority").value,
      start: document.getElementById("projectStart").value,
      end: document.getElementById("projectEnd").value,
    };
    try {
      if (this._editingId) {
        Projects.update(this._editingId, data);
        UI.toast("Project updated.", "success");
      } else {
        Projects.add(data);
        UI.toast("Project created.", "success");
      }
      this.closeModal();
    } catch (err) {
      UI.toast(err.message || "Could not save the project.", "error");
    }
  },

  /* ---------- Detail: milestones + linked tasks ---------- */
  showDetail(id) {
    const project = Projects.getById(id);
    const root = document.getElementById("projectDetailRoot");
    if (!project || !root) return;
    const prog = Projects.progress(project);
    const linked = Tasks.byProject(id).tasks;

    root.innerHTML = `
      <div class="modal" style="z-index: 60">
        <div class="modal__backdrop" data-close-pd></div>
        <div class="modal__dialog card modal__dialog--wide" role="dialog" aria-modal="true" aria-label="Project details">
          <header class="modal__header">
            <h2>${UI.esc(project.name)}</h2>
            <button class="modal__close" data-close-pd aria-label="Close">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
          <div class="project-detail">
            <div class="project-detail__summary">
              <span class="status-chip status-chip--${project.status}">${Projects.STATUS_LABELS[project.status]}</span>
              <span class="badge badge--${project.priority.toLowerCase()}">${UI.esc(project.priority)}</span>
              ${project.end ? `<span class="task-detail__chip">${UI.esc(formatDate(project.start))} → ${UI.esc(formatDate(project.end))}</span>` : ""}
              <span class="task-detail__chip">${prog.percent}% complete</span>
            </div>
            ${project.description ? `<p class="task-detail__desc">${UI.esc(project.description)}</p>` : ""}

            <h4 class="project-detail__section">Milestones</h4>
            <ul class="milestone-list">
              ${(project.milestones || [])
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
              ${(project.milestones || []).length === 0 ? '<li class="milestone-empty">No milestones yet.</li>' : ""}
            </ul>
            <form class="milestone-add" data-ms-form>
              <input type="text" placeholder="Add a milestone…" maxlength="80" aria-label="New milestone title" />
              <button type="submit" class="btn">Add</button>
            </form>

            <h4 class="project-detail__section">Linked Tasks (${prog.taskDone}/${prog.taskTotal} done)</h4>
            ${linked.length
              ? `<ul class="task-list">${linked
                  .map(
                    (t) => `
                    <li class="task-item">
                      <span class="badge badge--${t.priority.toLowerCase()}">${UI.esc(t.priority)}</span>
                      <span class="task-item__title ${t.status === "done" ? "task-item__title--done" : ""}">${UI.esc(t.title)}</span>
                      <span class="status-chip status-chip--${t.status}">${Tasks.STATUS_LABELS[t.status]}</span>
                    </li>`
                  )
                  .join("")}</ul>`
              : '<p class="milestone-empty">No tasks linked. Edit a task and pick this project to link it.</p>'}
          </div>
          <div class="modal__actions">
            <button class="btn btn--ghost" data-close-pd>Close</button>
          </div>
        </div>
      </div>`;

    // Events
    const dlg = root.querySelector(".modal");
    dlg.addEventListener("click", (e) => {
      if (e.target.closest("[data-close-pd]")) {
        root.innerHTML = "";
        this.renderList(); // refresh progress on cards
        return;
      }
      const msItem = e.target.closest(".milestone-item");
      if (msItem && e.target.closest("[data-ms-toggle]")) {
        Projects.toggleMilestone(id, msItem.dataset.msId);
        this.showDetail(id); // re-render detail
      } else if (msItem && e.target.closest("[data-ms-remove]")) {
        Projects.removeMilestone(id, msItem.dataset.msId);
        this.showDetail(id);
      }
    });
    dlg.querySelector("[data-ms-form]").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = e.target.querySelector("input");
      try {
        Projects.addMilestone(id, input.value);
        input.value = "";
        this.showDetail(id);
      } catch (err) {
        UI.toast(err.message, "warning");
      }
    });
    UI.refreshIcons();
  },
};
