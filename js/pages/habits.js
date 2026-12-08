/* ============================================
   pages/habits.js
   Habit Tracker page: habit cards with today's
   check, streaks, weekly %, 28-day history grid,
   CRUD modal.
   ============================================ */

const HabitsPage = {
  title: "Habits",

  render(container) {
    container.innerHTML = `
      <div class="page-heading page-heading--row">
        <div>
          <h1>Habits</h1>
          <p class="page-heading__subtitle" id="habitSummary"></p>
        </div>
        <button class="btn" id="addHabitBtn">+ New Habit</button>
      </div>

      <div id="habitsRoot"></div>

      <!-- Habit modal -->
      <div class="modal" id="habitModal" hidden>
        <div class="modal__backdrop" data-close-habit-modal></div>
        <div class="modal__dialog card" role="dialog" aria-modal="true" aria-labelledby="habitModalTitle">
          <header class="modal__header">
            <h2 id="habitModalTitle">New Habit</h2>
            <button class="modal__close" data-close-habit-modal aria-label="Close">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
          <form id="habitForm">
            <div class="form-field">
              <label for="habitTitle">Title</label>
              <input type="text" id="habitTitle" required maxlength="80" placeholder="e.g. Meditate 10 minutes" />
            </div>
            <div class="form-field">
              <label for="habitDescription">Description <span class="form-optional">(optional)</span></label>
              <textarea id="habitDescription" rows="2" maxlength="300" placeholder="Details…"></textarea>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label for="habitFrequency">Frequency</label>
                <select id="habitFrequency">
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
              <div class="form-field">
                <label for="habitCategory">Category</label>
                <select id="habitCategory">
                  ${Habits.CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="modal__actions">
              <button type="button" class="btn btn--ghost" data-close-habit-modal>Cancel</button>
              <button type="submit" class="btn">Save habit</button>
            </div>
          </form>
        </div>
      </div>
    `;

    container.querySelector("#addHabitBtn").addEventListener("click", () => this.openModal());
    container.querySelector("#habitForm").addEventListener("submit", (e) => this.onSubmit(e));
    container.querySelector("#habitModal").addEventListener("click", (e) => {
      if (e.target.closest("[data-close-habit-modal]")) this.closeModal();
    });
    this.renderList();
  },

  renderList() {
    const root = document.getElementById("habitsRoot");
    if (!root) return;
    const habits = Habits.getAll();
    const stats = Habits.stats();
    document.getElementById("habitSummary").textContent =
      `${stats.doneToday}/${stats.total} done today · best streak ${stats.bestStreak} days`;

    if (habits.length === 0) {
      root.innerHTML = "";
      root.appendChild(
        UI.emptyState({
          title: "No habits yet",
          message: "Build consistency by tracking daily or weekly habits.",
          icon: "calendar-check",
          actionLabel: "+ New Habit",
          onAction: () => this.openModal(),
        })
      );
      return;
    }

    root.innerHTML = `<div class="habits-grid">${habits.map((h) => this.card(h)).join("")}</div>`;
    this.bindCardEvents(root);
  },

  card(habit) {
    const streak = Habits.streak(habit);
    const week = Habits.weeklyPercent(habit);
    const doneToday = Habits.isDone(habit);
    const history = Habits.history(habit, 28);
    return `
      <article class="card project-card habit-card" data-id="${habit.id}">
        <header class="project-card__header">
          <h3>${UI.esc(habit.title)}</h3>
          <span class="habit-streak">🔥 ${streak}d</span>
        </header>
        ${habit.description ? `<p class="project-card__desc">${UI.esc(habit.description)}</p>` : ""}
        <div class="habit-card__meta">
          <span class="task-detail__chip">${habit.frequency === "daily" ? "Daily" : "Weekly"}</span>
          <span class="task-detail__chip">${UI.esc(habit.category)}</span>
          <span class="task-detail__chip">${week.percent}% this week</span>
        </div>
        <button class="btn habit-check-btn ${doneToday ? "habit-check-btn--done" : ""}" data-action="toggle" aria-pressed="${doneToday}">
          ${doneToday ? "✓ Done today" : habit.frequency === "daily" ? "Mark done today" : "Mark done this week"}
        </button>
        <div class="habit-history">
          ${history
            .map((d) => {
              const dObj = new Date(d.date + "T00:00:00");
              return `<span class="habit-day ${d.done ? "habit-day--done" : ""}" title="${UI.esc(d.date)}"
                style="${dObj.getDay() === 1 ? "margin-left:2px" : ""}"></span>`;
            })
            .join("")}
        </div>
        <footer class="project-card__actions">
          <button class="btn btn--ghost" data-action="edit">Edit</button>
          <button class="btn btn--ghost btn--danger-ghost" data-action="delete">Delete</button>
        </footer>
      </article>`;
  },

  bindCardEvents(root) {
    root.addEventListener("click", (e) => {
      const cardEl = e.target.closest(".habit-card");
      if (!cardEl) return;
      const id = cardEl.dataset.id;
      const actionEl = e.target.closest("[data-action]");
      const action = actionEl ? actionEl.dataset.action : null;
      if (action === "toggle") {
        const { done } = Habits.toggleCompletion(id);
        UI.toast(done ? "Habit completed — streak kept alive!" : "Completion removed.", done ? "success" : "info", 1600);
      } else if (action === "edit") {
        this.openModal(Habits.getById(id));
      } else if (action === "delete") {
        UI.confirm("Delete this habit and its history?", { title: "Delete habit", confirmLabel: "Delete", danger: true })
          .then((ok) => ok && Habits.delete(id));
      }
    });
  },

  openModal(habit = null) {
    document.getElementById("habitModalTitle").textContent = habit ? "Edit Habit" : "New Habit";
    document.getElementById("habitTitle").value = habit ? habit.title : "";
    document.getElementById("habitDescription").value = habit ? habit.description || "" : "";
    document.getElementById("habitFrequency").value = habit ? habit.frequency : "daily";
    document.getElementById("habitCategory").value = habit ? habit.category : "Personal";
    this._editingId = habit ? habit.id : null;
    document.getElementById("habitModal").hidden = false;
    document.getElementById("habitTitle").focus();
  },

  closeModal() {
    document.getElementById("habitModal").hidden = true;
    this._editingId = null;
    document.getElementById("habitForm").reset();
  },

  onSubmit(e) {
    e.preventDefault();
    const data = {
      title: document.getElementById("habitTitle").value,
      description: document.getElementById("habitDescription").value,
      frequency: document.getElementById("habitFrequency").value,
      category: document.getElementById("habitCategory").value,
    };
    try {
      if (this._editingId) {
        Habits.update(this._editingId, data);
        UI.toast("Habit updated.", "success");
      } else {
        Habits.add(data);
        UI.toast("Habit created.", "success");
      }
      this.closeModal();
    } catch (err) {
      UI.toast(err.message || "Could not save the habit.", "error");
    }
  },
};
