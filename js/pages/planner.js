/* ============================================
   pages/planner.js
   Daily planner: time-blocking day view with
   hour grid, activity CRUD, day checklist,
   upcoming activities.
   ============================================ */

const PlannerPage = {
  title: "Daily Planner",
  day: null, // YYYY-MM-DD, set in render()

  render(container) {
    this.day = this.day || Planner.dayKey();
    container.innerHTML = `
      <div class="page-heading page-heading--row">
        <div>
          <h1>Daily Planner</h1>
          <p class="page-heading__subtitle" id="plannerDayLabel"></p>
        </div>
        <div class="planner-nav">
          <button class="topbar__icon-btn" id="plannerPrev" aria-label="Previous day">‹</button>
          <input type="date" id="plannerDate" value="${this.day}" aria-label="Planner date" />
          <button class="topbar__icon-btn" id="plannerNext" aria-label="Next day">›</button>
          <button class="topbar__icon-btn" id="plannerToday" aria-label="Go to today">Today</button>
          <button class="btn" id="addEventBtn">+ Activity</button>
        </div>
      </div>

      <div class="grid-2">
        <section class="card panel" aria-label="Daily checklist">
          <header class="panel__header">
            <h2>Day Checklist</h2>
            <span class="panel__note" id="plannerDoneCount"></span>
          </header>
          <ul class="task-list" id="plannerChecklist"></ul>
          <p class="task-list__empty" id="plannerChecklistEmpty" hidden>No activities planned for this day.</p>
        </section>

        <section class="card panel" aria-label="Upcoming activities">
          <header class="panel__header">
            <h2>Upcoming</h2>
          </header>
          <ul class="task-list" id="plannerUpcoming"></ul>
          <p class="task-list__empty" id="plannerUpcomingEmpty" hidden>Nothing scheduled ahead.</p>
        </section>
      </div>

      <section class="card panel" aria-label="Time blocks">
        <header class="panel__header">
          <h2>Time Blocks</h2>
          <span class="panel__note">Click an hour to add an activity</span>
        </header>
        <div class="timegrid" id="plannerTimegrid"></div>
      </section>

      <!-- Activity modal -->
      <div class="modal" id="eventModal" hidden>
        <div class="modal__backdrop" data-close-event-modal></div>
        <div class="modal__dialog card" role="dialog" aria-modal="true" aria-labelledby="eventModalTitle">
          <header class="modal__header">
            <h2 id="eventModalTitle">New Activity</h2>
            <button class="modal__close" data-close-event-modal aria-label="Close">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
          <form id="eventForm">
            <div class="form-field">
              <label for="eventTitle">Title</label>
              <input type="text" id="eventTitle" required maxlength="100" placeholder="What are you doing?" />
            </div>
            <div class="form-row">
              <div class="form-field">
                <label for="eventDate">Date</label>
                <input type="date" id="eventDate" required />
              </div>
              <div class="form-field">
                <label for="eventCategory">Category</label>
                <select id="eventCategory">
                  ${Planner.CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label for="eventStart">Start</label>
                <input type="time" id="eventStart" />
              </div>
              <div class="form-field">
                <label for="eventEnd">End</label>
                <input type="time" id="eventEnd" />
              </div>
            </div>
            <div class="form-field">
              <label for="eventTask">Linked task <span class="form-optional">(optional)</span></label>
              <select id="eventTask"><option value="">No task</option></select>
            </div>
            <div class="form-field">
              <label for="eventNotes">Notes <span class="form-optional">(optional)</span></label>
              <textarea id="eventNotes" rows="2" maxlength="300" placeholder="Details…"></textarea>
            </div>
            <p class="form-error" id="eventFormError" hidden></p>
            <div class="modal__actions">
              <button type="button" class="btn btn--ghost" data-close-event-modal>Cancel</button>
              <button type="submit" class="btn">Save activity</button>
            </div>
          </form>
        </div>
      </div>
    `;

    this._editingId = null;
    this.bindEvents(container);
    this.renderAll();
  },

  bindEvents(container) {
    container.querySelector("#plannerDate").addEventListener("change", (e) => {
      this.day = e.target.value || Planner.dayKey();
      this.renderAll();
    });
    container.querySelector("#plannerPrev").addEventListener("click", () => this.shiftDay(-1));
    container.querySelector("#plannerNext").addEventListener("click", () => this.shiftDay(1));
    container.querySelector("#plannerToday").addEventListener("click", () => {
      this.day = Planner.dayKey();
      this.renderAll();
    });
    container.querySelector("#addEventBtn").addEventListener("click", () => this.openModal());

    container.querySelector("#eventForm").addEventListener("submit", (e) => this.onSubmit(e));
    container.querySelector("#eventModal").addEventListener("click", (e) => {
      if (e.target.closest("[data-close-event-modal]")) this.closeModal();
    });

    // Checklist + timegrid clicks
    container.querySelector("#plannerChecklist").addEventListener("click", (e) => this.onListClick(e, "checklist"));
    container.querySelector("#plannerTimegrid").addEventListener("click", (e) => this.onGridClick(e));
    container.querySelector("#plannerUpcoming").addEventListener("click", (e) => this.onListClick(e, "upcoming"));
  },

  shiftDay(offset) {
    const d = new Date(this.day + "T00:00:00");
    d.setDate(d.getDate() + offset);
    this.day = Planner.dayKey(d);
    document.getElementById("plannerDate").value = this.day;
    this.renderAll();
  },

  renderAll() {
    const label = document.getElementById("plannerDayLabel");
    const dateObj = new Date(this.day + "T00:00:00");
    const today = Planner.dayKey();
    label.textContent = dateObj.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })
      + (this.day === today ? " — Today" : this.day === Planner.dayKey(new Date(Date.now() + 86400000)) ? " — Tomorrow" : "");

    this.renderChecklist();
    this.renderUpcoming();
    this.renderTimegrid();
  },

  renderChecklist() {
    const list = document.getElementById("plannerChecklist");
    const empty = document.getElementById("plannerChecklistEmpty");
    const events = Planner.forDay(this.day);
    list.innerHTML = events
      .map((ev) => {
        const task = ev.taskId ? Tasks.getById(ev.taskId) : null;
        return `
        <li class="task-item planner-item" data-id="${ev.id}">
          <button class="task-item__check ${ev.done ? "task-item__check--done" : ""}" data-action="toggle"
                  aria-pressed="${ev.done}" aria-label="Mark ${UI.esc(ev.title)} as ${ev.done ? "not done" : "done"}">
            ${ev.done ? '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' : ""}
          </button>
          <div class="task-item__body" data-action="edit" role="button" tabindex="0">
            <span class="task-item__title ${ev.done ? "task-item__title--done" : ""}">${UI.esc(ev.title)}</span>
            <span class="task-item__meta">${ev.start ? UI.esc(ev.start) + (ev.end ? "–" + UI.esc(ev.end) : "") : "Anytime"}${ev.category ? " · " + UI.esc(ev.category) : ""}${task ? " · 📋 " + UI.esc(task.title) : ""}</span>
          </div>
          <span class="planner-cat planner-cat--${ev.category.toLowerCase()}">${UI.esc(ev.category)}</span>
          <button class="task-item__delete" data-action="delete" aria-label="Delete ${UI.esc(ev.title)}">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </li>`;
      })
      .join("");
    empty.hidden = events.length > 0;
    const done = events.filter((ev) => ev.done).length;
    document.getElementById("plannerDoneCount").textContent = events.length ? `${done}/${events.length} done` : "";
  },

  renderUpcoming() {
    const list = document.getElementById("plannerUpcoming");
    const empty = document.getElementById("plannerUpcomingEmpty");
    const events = Planner.upcoming(this.day, 5);
    list.innerHTML = events
      .map((ev) => {
        const d = new Date(ev.date + "T00:00:00");
        const dayLabel = d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
        return `
        <li class="task-item planner-item" data-id="${ev.id}">
          <div class="task-item__body" data-action="edit" role="button" tabindex="0">
            <span class="task-item__title">${UI.esc(ev.title)}</span>
            <span class="task-item__meta">${dayLabel}${ev.start ? " · " + UI.esc(ev.start) : ""} · ${UI.esc(ev.category)}</span>
          </div>
        </li>`;
      })
      .join("");
    empty.hidden = events.length > 0;
  },

  renderTimegrid() {
    const grid = document.getElementById("plannerTimegrid");
    const events = Planner.forDay(this.day);
    const hours = [];
    for (let h = 6; h <= 23; h++) hours.push(h);

    grid.innerHTML = hours
      .map((h) => {
        const hourLabel = `${String(h).padStart(2, "0")}:00`;
        const blocks = events.filter((ev) => ev.start && ev.end && parseInt(ev.start, 10) === h);
        return `
        <div class="timegrid__row" data-hour="${h}">
          <span class="timegrid__hour">${hourLabel}</span>
          <div class="timegrid__cell" data-add-hour="${h}">
            ${blocks
              .map(
                (ev) => `
              <button class="timegrid__block timegrid__block--${ev.category.toLowerCase()} ${ev.done ? "timegrid__block--done" : ""}"
                      data-action="edit" data-id="${ev.id}" style="${this.blockStyle(ev)}">
                ${UI.esc(ev.title)} <span class="timegrid__block-time">${UI.esc(ev.start)}–${UI.esc(ev.end)}</span>
              </button>`
              )
              .join("")}
          </div>
        </div>`;
      })
      .join("");
  },

  blockStyle(ev) {
    // Position within the hour based on minutes, height by duration (capped display)
    const startMin = parseInt(ev.start.slice(3, 5), 10);
    const [sh, sm] = [parseInt(ev.start, 10), startMin];
    const [eh, em] = [parseInt(ev.end, 10), parseInt(ev.end.slice(3, 5), 10)];
    const durationMin = (eh * 60 + em) - (sh * 60 + sm);
    const top = (startMin / 60) * 100;
    const height = Math.min(100, Math.max(20, (durationMin / 60) * 100));
    return `top:${top}%;height:${height}%;`;
  },

  onListClick(e, scope) {
    const item = e.target.closest(".planner-item");
    if (!item) return;
    const id = item.dataset.id;
    const actionEl = e.target.closest("[data-action]");
    const action = actionEl ? actionEl.dataset.action : null;
    if (action === "toggle") {
      Planner.toggleDone(id);
    } else if (action === "delete") {
      UI.confirm("Delete this activity?", { title: "Delete activity", confirmLabel: "Delete", danger: true })
        .then((ok) => ok && Planner.delete(id));
    } else if (action === "edit") {
      this.openModal(Planner.getById(id));
    }
  },

  onGridClick(e) {
    const block = e.target.closest(".timegrid__block");
    if (block) {
      this.openModal(Planner.getById(block.dataset.id));
      return;
    }
    const cell = e.target.closest("[data-add-hour]");
    if (cell) {
      const hour = parseInt(cell.dataset.addHour, 10);
      this.openModal(null, { date: this.day, start: `${String(hour).padStart(2, "0")}:00`, end: `${String(hour + 1).padStart(2, "0")}:00` });
    }
  },

  /* ---------- Modal ---------- */
  openModal(ev = null, presets = {}) {
    const modal = document.getElementById("eventModal");
    document.getElementById("eventModalTitle").textContent = ev ? "Edit Activity" : "New Activity";
    // Task links
    const taskSelect = document.getElementById("eventTask");
    taskSelect.innerHTML =
      `<option value="">No task</option>` +
      Tasks.getAll()
        .filter((t) => t.status !== "done")
        .map((t) => `<option value="${t.id}" ${ev && ev.taskId === t.id ? "selected" : ""}>${UI.esc(t.title)}</option>`)
        .join("");
    document.getElementById("eventTitle").value = ev ? ev.title : "";
    document.getElementById("eventDate").value = ev ? ev.date : presets.date || this.day;
    document.getElementById("eventCategory").value = ev ? ev.category : "Focus";
    document.getElementById("eventStart").value = ev ? ev.start : presets.start || "";
    document.getElementById("eventEnd").value = ev ? ev.end : presets.end || "";
    document.getElementById("eventNotes").value = ev ? ev.notes || "" : "";
    document.getElementById("eventFormError").hidden = true;
    this._editingId = ev ? ev.id : null;
    modal.hidden = false;
    document.getElementById("eventTitle").focus();
  },

  closeModal() {
    document.getElementById("eventModal").hidden = true;
    this._editingId = null;
    document.getElementById("eventForm").reset();
  },

  onSubmit(e) {
    e.preventDefault();
    const errEl = document.getElementById("eventFormError");
    errEl.hidden = true;
    const data = {
      title: document.getElementById("eventTitle").value,
      date: document.getElementById("eventDate").value,
      category: document.getElementById("eventCategory").value,
      start: document.getElementById("eventStart").value,
      end: document.getElementById("eventEnd").value,
      taskId: document.getElementById("eventTask").value || null,
      notes: document.getElementById("eventNotes").value,
    };
    try {
      // Overlap validation (only warns, user can keep or adjust)
      if (Planner.hasOverlap(data.date, data.start, data.end, this._editingId)) {
        errEl.textContent = "Heads up: this overlaps another activity on the same day. Save anyway by adjusting the times.";
        errEl.hidden = false;
        return;
      }
      if (this._editingId) {
        Planner.update(this._editingId, data);
        UI.toast("Activity updated.", "success");
      } else {
        Planner.add(data);
        UI.toast("Activity added.", "success");
      }
      this.closeModal();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  },
};
