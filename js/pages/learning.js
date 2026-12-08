/* ============================================
   pages/learning.js
   Learning tracker page: resource cards with
   progress, study session logging, detail view
   with notes and session history.
   ============================================ */

const LearningPage = {
  title: "Learning",

  render(container) {
    container.innerHTML = `
      <div class="page-heading page-heading--row">
        <div>
          <h1>Learning</h1>
          <p class="page-heading__subtitle" id="learningSummary"></p>
        </div>
        <button class="btn" id="addResourceBtn">+ New Resource</button>
      </div>

      <div id="resourcesRoot"></div>

      <!-- Resource modal -->
      <div class="modal" id="resourceModal" hidden>
        <div class="modal__backdrop" data-close-res-modal></div>
        <div class="modal__dialog card" role="dialog" aria-modal="true" aria-labelledby="resourceModalTitle">
          <header class="modal__header">
            <h2 id="resourceModalTitle">New Resource</h2>
            <button class="modal__close" data-close-res-modal aria-label="Close">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
          <form id="resourceForm">
            <div class="form-field">
              <label for="resTitle">Title</label>
              <input type="text" id="resTitle" required maxlength="100" placeholder="e.g. TypeScript Deep Dive" />
            </div>
            <div class="form-row">
              <div class="form-field">
                <label for="resType">Type</label>
                <select id="resType">
                  ${Learning.TYPES.map((t) => `<option value="${t}">${Learning.TYPE_LABELS[t]}</option>`).join("")}
                </select>
              </div>
              <div class="form-field">
                <label for="resCategory">Category</label>
                <select id="resCategory">
                  ${Learning.CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label for="resTotal">Total ${"units"}</label>
                <input type="number" id="resTotal" required min="1" value="10" />
              </div>
              <div class="form-field">
                <label for="resUnitLabel">Unit label <span class="form-optional">(lessons, chapters…)</span></label>
                <input type="text" id="resUnitLabel" maxlength="20" value="lessons" />
              </div>
            </div>
            <div class="form-field">
              <label for="resUrl">URL <span class="form-optional">(optional)</span></label>
              <input type="url" id="resUrl" placeholder="https://…" />
            </div>
            <div class="form-field">
              <label for="resNotes">Notes <span class="form-optional">(optional)</span></label>
              <textarea id="resNotes" rows="2" maxlength="400" placeholder="Why this resource?"></textarea>
            </div>
            <div class="modal__actions">
              <button type="button" class="btn btn--ghost" data-close-res-modal>Cancel</button>
              <button type="submit" class="btn">Save resource</button>
            </div>
          </form>
        </div>
      </div>

      <div id="resourceDetailRoot"></div>
    `;

    container.querySelector("#addResourceBtn").addEventListener("click", () => this.openModal());
    container.querySelector("#resourceForm").addEventListener("submit", (e) => this.onSubmit(e));
    container.querySelector("#resourceModal").addEventListener("click", (e) => {
      if (e.target.closest("[data-close-res-modal]")) this.closeModal();
    });
    this.renderList();
  },

  renderList() {
    const root = document.getElementById("resourcesRoot");
    if (!root) return;
    const resources = Learning.getAll();
    const stats = Learning.stats();
    document.getElementById("learningSummary").textContent =
      `${stats.inProgress} in progress · ${stats.completed} completed · ${Focus.fmtMinutes(stats.totalMinutes)} studied`;

    if (resources.length === 0) {
      root.innerHTML = "";
      root.appendChild(
        UI.emptyState({
          title: "No learning resources yet",
          message: "Track courses, books and tutorials with progress and study sessions.",
          icon: "book-open",
          actionLabel: "+ New Resource",
          onAction: () => this.openModal(),
        })
      );
      return;
    }

    root.innerHTML = `<div class="habits-grid">${resources.map((r) => this.card(r)).join("")}</div>`;
    this.bindCardEvents(root);
  },

  card(res) {
    const pct = Learning.percent(res);
    const statusChip = res.status === "completed" ? "completed" : res.status === "paused" ? "on-hold" : "active";
    const statusLabel = res.status === "completed" ? "Completed" : res.status === "paused" ? "Paused" : "In Progress";
    return `
      <article class="card project-card learning-card" data-id="${res.id}">
        <header class="project-card__header">
          <h3>${UI.esc(res.title)}</h3>
          <span class="status-chip status-chip--${statusChip}">${statusLabel}</span>
        </header>
        <div class="habit-card__meta">
          <span class="task-detail__chip">${Learning.TYPE_LABELS[res.type]}</span>
          <span class="task-detail__chip">${UI.esc(res.category)}</span>
        </div>
        <div class="project-card__progress">
          <div class="project-item__top">
            <span class="project-item__percent">${pct}%</span>
            <span class="goal-card__numbers">${res.completedUnits} / ${res.totalUnits} ${UI.esc(res.unitLabel)}</span>
          </div>
          <div class="progress-bar">
            <div class="progress-bar__fill ${res.status === "completed" ? "progress-bar__fill--green" : "progress-bar__fill--blue"}" style="width:${pct}%"></div>
          </div>
        </div>
        <div class="learning-progress-controls">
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
      const cardEl = e.target.closest(".learning-card");
      if (!cardEl) return;
      const id = cardEl.dataset.id;
      const res = Learning.getById(id);
      const actionEl = e.target.closest("[data-action]");
      const action = actionEl ? actionEl.dataset.action : null;
      if (action === "inc" || action === "dec") {
        const next = res.completedUnits + (action === "inc" ? 1 : -1);
        Learning.update(id, { completedUnits: next });
        if (Learning.percent(Learning.getById(id)) === 100 && res.status !== "completed") {
          UI.toast(`"${res.title}" completed! 🎓`, "success", 4000);
        }
      } else if (action === "detail") this.showDetail(id);
      else if (action === "edit") this.openModal(res);
      else if (action === "delete") {
        UI.confirm(
          "Delete this resource? Its study sessions will also be removed.",
          { title: "Delete resource", confirmLabel: "Delete", danger: true }
        ).then((ok) => {
          if (!ok) return;
          Learning.sessionsFor(id).forEach((s) => Learning.deleteSession(s.id));
          Learning.delete(id);
        });
      }
    });
  },

  /* ---------- Detail: sessions + notes ---------- */
  showDetail(id) {
    const res = Learning.getById(id);
    const root = document.getElementById("resourceDetailRoot");
    if (!res || !root) return;
    const pct = Learning.percent(res);
    const sessions = Learning.sessionsFor(id);
    root.innerHTML = `
      <div class="modal" style="z-index: 60">
        <div class="modal__backdrop" data-close-ld></div>
        <div class="modal__dialog card modal__dialog--wide" role="dialog" aria-modal="true" aria-label="Resource details">
          <header class="modal__header">
            <h2>${UI.esc(res.title)}</h2>
            <button class="modal__close" data-close-ld aria-label="Close">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
          <div class="project-detail">
            <div class="project-detail__summary">
              <span class="task-detail__chip">${Learning.TYPE_LABELS[res.type]}</span>
              <span class="task-detail__chip">${UI.esc(res.category)}</span>
              <span class="task-detail__chip">${pct}%</span>
              ${res.url ? `<a class="task-detail__chip" href="${UI.esc(res.url)}" target="_blank" rel="noopener">🔗 Open link</a>` : ""}
            </div>
            <div class="project-card__progress" style="margin-bottom: var(--space-4)">
              <div class="progress-bar">
                <div class="progress-bar__fill progress-bar__fill--blue" style="width:${pct}%"></div>
              </div>
              <span class="project-item__meta">${res.completedUnits} / ${res.totalUnits} ${UI.esc(res.unitLabel)}</span>
            </div>
            ${res.notes ? `<p class="task-detail__desc">${UI.esc(res.notes)}</p>` : ""}
            <h4 class="project-detail__section">Log study session</h4>
            <form class="milestone-add" data-session-form>
              <input type="number" min="1" max="600" placeholder="Minutes" aria-label="Session minutes" style="max-width:110px" />
              <input type="text" placeholder="Session note (optional)" maxlength="200" aria-label="Session note" />
              <button type="submit" class="btn">Log</button>
            </form>
            <h4 class="project-detail__section">Study History</h4>
            <ul class="task-list">
              ${sessions
                .map(
                  (s) => `
                <li class="task-item" data-session-id="${s.id}">
                  <div class="task-item__body">
                    <span class="task-item__title">${s.minutes} min</span>
                    <span class="task-item__meta">${s.date}${s.note ? " · " + UI.esc(s.note) : ""}</span>
                  </div>
                  <button class="task-item__delete" data-session-delete aria-label="Delete session">×</button>
                </li>`
                )
                .join("")}
              ${sessions.length === 0 ? '<li class="milestone-empty">No study sessions logged yet.</li>' : ""}
            </ul>
          </div>
          <div class="modal__actions">
            <button class="btn btn--ghost" data-close-ld>Close</button>
          </div>
        </div>
      </div>`;

    const dlg = root.querySelector(".modal");
    dlg.addEventListener("click", (e) => {
      if (e.target.closest("[data-close-ld]")) {
        root.innerHTML = "";
        this.renderList();
        return;
      }
      const item = e.target.closest("[data-session-id]");
      if (item && e.target.closest("[data-session-delete]")) {
        Learning.deleteSession(item.dataset.sessionId);
        this.showDetail(id);
      }
    });
    dlg.querySelector("[data-session-form]").addEventListener("submit", (e) => {
      e.preventDefault();
      const inputs = e.target.querySelectorAll("input");
      try {
        Learning.addSession(id, inputs[0].value, inputs[1].value);
        UI.toast("Study session logged.", "success");
        this.showDetail(id);
      } catch (err) {
        UI.toast(err.message, "warning");
      }
    });
  },

  openModal(res = null) {
    document.getElementById("resourceModalTitle").textContent = res ? "Edit Resource" : "New Resource";
    document.getElementById("resTitle").value = res ? res.title : "";
    document.getElementById("resType").value = res ? res.type : "course";
    document.getElementById("resCategory").value = res ? res.category : "Programming";
    document.getElementById("resTotal").value = res ? res.totalUnits : 10;
    document.getElementById("resUnitLabel").value = res ? res.unitLabel : "lessons";
    document.getElementById("resUrl").value = res ? res.url || "" : "";
    document.getElementById("resNotes").value = res ? res.notes || "" : "";
    this._editingId = res ? res.id : null;
    document.getElementById("resourceModal").hidden = false;
    document.getElementById("resTitle").focus();
  },

  closeModal() {
    document.getElementById("resourceModal").hidden = true;
    this._editingId = null;
    document.getElementById("resourceForm").reset();
  },

  onSubmit(e) {
    e.preventDefault();
    const data = {
      title: document.getElementById("resTitle").value,
      type: document.getElementById("resType").value,
      category: document.getElementById("resCategory").value,
      totalUnits: document.getElementById("resTotal").value,
      unitLabel: document.getElementById("resUnitLabel").value,
      url: document.getElementById("resUrl").value,
      notes: document.getElementById("resNotes").value,
    };
    try {
      if (this._editingId) {
        Learning.update(this._editingId, data);
        UI.toast("Resource updated.", "success");
      } else {
        Learning.add(data);
        UI.toast("Resource added.", "success");
      }
      this.closeModal();
    } catch (err) {
      UI.toast(err.message || "Could not save the resource.", "error");
    }
  },
};
