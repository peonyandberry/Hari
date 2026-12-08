/* ============================================
   pages/notes.js
   Notes & Quick Capture: masonry-style card grid,
   pin/unpin, search, category filter, create/edit
   modal with tags and task/project links.
   ============================================ */

const NotesPage = {
  title: "Notes",
  search: "",
  category: "",

  render(container) {
    container.innerHTML = `
      <div class="page-heading page-heading--row">
        <div>
          <h1>Notes</h1>
          <p class="page-heading__subtitle">Capture ideas before they escape.</p>
        </div>
        <button class="btn" id="addNoteBtn">+ New Note</button>
      </div>

      <div class="toolbar card">
        <div class="toolbar__search">
          <input type="search" id="noteSearch" placeholder="Search notes and tags…" aria-label="Search notes" />
        </div>
        <select id="noteCategory" class="task-filters__select" aria-label="Filter notes by category">
          <option value="">All categories</option>
          ${Notes.CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("")}
        </select>
      </div>

      <div id="notesRoot"></div>

      <!-- Note modal -->
      <div class="modal" id="noteModal" hidden>
        <div class="modal__backdrop" data-close-note-modal></div>
        <div class="modal__dialog card" role="dialog" aria-modal="true" aria-labelledby="noteModalTitle">
          <header class="modal__header">
            <h2 id="noteModalTitle">New Note</h2>
            <button class="modal__close" data-close-note-modal aria-label="Close">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
          <form id="noteForm">
            <div class="form-field">
              <label for="noteTitle">Title</label>
              <input type="text" id="noteTitle" required maxlength="100" placeholder="Note title" />
            </div>
            <div class="form-field">
              <label for="noteBody">Note</label>
              <textarea id="noteBody" rows="6" maxlength="2000" placeholder="Write anything…"></textarea>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label for="noteCategory">Category</label>
                <select id="noteCategorySel">
                  ${Notes.CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("")}
                </select>
              </div>
              <div class="form-field">
                <label for="noteTags">Tags <span class="form-optional">(comma separated)</span></label>
                <input type="text" id="noteTags" maxlength="120" placeholder="ideas, work" />
              </div>
            </div>
            <div class="form-field">
              <label for="noteLinkTask">Linked task <span class="form-optional">(optional)</span></label>
              <select id="noteLinkTask"><option value="">No task</option></select>
            </div>
            <div class="form-field">
              <label for="noteLinkProject">Linked project <span class="form-optional">(optional)</span></label>
              <select id="noteLinkProject"><option value="">No project</option></select>
            </div>
            <div class="modal__actions">
              <button type="button" class="btn btn--ghost" data-close-note-modal>Cancel</button>
              <button type="submit" class="btn">Save note</button>
            </div>
          </form>
        </div>
      </div>
    `;

    container.querySelector("#addNoteBtn").addEventListener("click", () => this.openModal());
    container.querySelector("#noteForm").addEventListener("submit", (e) => this.onSubmit(e));
    container.querySelector("#noteModal").addEventListener("click", (e) => {
      if (e.target.closest("[data-close-note-modal]")) this.closeModal();
    });
    container.querySelector("#noteSearch").addEventListener("input", (e) => {
      this.search = e.target.value;
      this.renderList();
    });
    container.querySelector("#noteCategory").addEventListener("change", (e) => {
      this.category = e.target.value;
      this.renderList();
    });

    this.renderList();
  },

  renderList() {
    const root = document.getElementById("notesRoot");
    if (!root) return;
    const notes = Notes.filter(this.search, this.category);

    if (notes.length === 0) {
      root.innerHTML = "";
      root.appendChild(
        UI.emptyState({
          title: this.search ? "No matching notes" : "No notes yet",
          message: this.search ? "Try a different search or clear the filter." : "Capture a thought before it slips away.",
          icon: "sticky-note",
          actionLabel: this.search ? null : "+ New Note",
          onAction: this.search ? null : () => this.openModal(),
        })
      );
      return;
    }

    root.innerHTML = `<div class="notes-grid">${notes.map((n) => this.card(n)).join("")}</div>`;
    this.bindCardEvents(root);
  },

  card(note) {
    const task = note.taskId ? Tasks.getById(note.taskId) : null;
    const project = note.projectId ? Projects.getById(note.projectId) : null;
    return `
      <article class="card note-card ${note.pinned ? "note-card--pinned" : ""}" data-id="${note.id}">
        <header class="note-card__header">
          <h3>${UI.esc(note.title)}</h3>
          <button class="note-pin ${note.pinned ? "note-pin--active" : ""}" data-action="pin"
                  aria-pressed="${note.pinned}" aria-label="${note.pinned ? "Unpin" : "Pin"} note: ${UI.esc(note.title)}">
            📌
          </button>
        </header>
        ${note.body ? `<p class="note-card__body">${UI.esc(note.body)}</p>` : ""}
        ${note.tags && note.tags.length ? `<div class="note-card__tags">${note.tags.map((t) => `<span class="note-tag">#${UI.esc(t)}</span>`).join("")}</div>` : ""}
        <div class="note-card__meta">
          <span class="task-detail__chip">${UI.esc(note.category)}</span>
          ${task ? `<span class="task-detail__chip">📋 ${UI.esc(task.title.slice(0, 20))}</span>` : ""}
          ${project ? `<span class="task-detail__chip">📁 ${UI.esc(project.name.slice(0, 20))}</span>` : ""}
          <span class="note-card__date">${new Date(note.updatedAt).toLocaleDateString()}</span>
        </div>
        <footer class="project-card__actions">
          <button class="btn btn--ghost" data-action="edit">Edit</button>
          <button class="btn btn--ghost btn--danger-ghost" data-action="delete">Delete</button>
        </footer>
      </article>`;
  },

  bindCardEvents(root) {
    root.addEventListener("click", (e) => {
      const cardEl = e.target.closest(".note-card");
      if (!cardEl) return;
      const id = cardEl.dataset.id;
      const actionEl = e.target.closest("[data-action]");
      const action = actionEl ? actionEl.dataset.action : null;
      if (action === "pin") {
        Notes.togglePin(id);
      } else if (action === "edit") {
        this.openModal(Notes.getById(id));
      } else if (action === "delete") {
        UI.confirm("Delete this note? This cannot be undone.", { title: "Delete note", confirmLabel: "Delete", danger: true })
          .then((ok) => ok && Notes.delete(id));
      }
    });
  },

  openModal(note = null) {
    document.getElementById("noteModalTitle").textContent = note ? "Edit Note" : "New Note";
    // Link dropdowns
    const taskSel = document.getElementById("noteLinkTask");
    taskSel.innerHTML =
      `<option value="">No task</option>` +
      Tasks.getAll()
        .filter((t) => t.status !== "done")
        .map((t) => `<option value="${t.id}" ${note && note.taskId === t.id ? "selected" : ""}>${UI.esc(t.title)}</option>`)
        .join("");
    const projSel = document.getElementById("noteLinkProject");
    projSel.innerHTML =
      `<option value="">No project</option>` +
      Projects.getAll()
        .map((p) => `<option value="${p.id}" ${note && note.projectId === p.id ? "selected" : ""}>${UI.esc(p.name)}</option>`)
        .join("");
    document.getElementById("noteTitle").value = note ? note.title : "";
    document.getElementById("noteBody").value = note ? note.body : "";
    document.getElementById("noteCategorySel").value = note ? note.category : "General";
    document.getElementById("noteTags").value = note ? (note.tags || []).join(", ") : "";
    this._editingId = note ? note.id : null;
    document.getElementById("noteModal").hidden = false;
    document.getElementById("noteTitle").focus();
  },

  closeModal() {
    document.getElementById("noteModal").hidden = true;
    this._editingId = null;
    document.getElementById("noteForm").reset();
  },

  onSubmit(e) {
    e.preventDefault();
    const data = {
      title: document.getElementById("noteTitle").value,
      body: document.getElementById("noteBody").value,
      category: document.getElementById("noteCategorySel").value,
      tags: document.getElementById("noteTags").value,
      taskId: document.getElementById("noteLinkTask").value || null,
      projectId: document.getElementById("noteLinkProject").value || null,
    };
    try {
      if (this._editingId) {
        Notes.update(this._editingId, data);
        UI.toast("Note updated.", "success");
      } else {
        Notes.add(data);
        UI.toast("Note captured.", "success");
      }
      this.closeModal();
    } catch (err) {
      UI.toast(err.message || "Could not save the note.", "error");
    }
  },
};
