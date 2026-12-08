/* ============================================
   pages/calendar.js
   Calendar page: month + week views aggregating
   tasks (due dates), project deadlines, goal
   deadlines, and planner activities. Click any
   item to jump to its module.
   ============================================ */

const CalendarPage = {
  title: "Calendar",
  view: "month", // or "week"
  cursor: null, // Date — the month/week being shown

  render(container) {
    this.cursor = this.cursor || new Date();
    container.innerHTML = `
      <div class="page-heading page-heading--row">
        <div>
          <h1>Calendar</h1>
          <p class="page-heading__subtitle" id="calLabel"></p>
        </div>
        <div class="planner-nav">
          <button class="topbar__icon-btn" id="calPrev" aria-label="Previous">‹</button>
          <button class="topbar__icon-btn" id="calToday" aria-label="Go to today">Today</button>
          <button class="topbar__icon-btn" id="calNext" aria-label="Next">›</button>
          <div class="view-switch">
            <button class="view-switch__btn view-switch__btn--active" data-calview="month">Month</button>
            <button class="view-switch__btn" data-calview="week">Week</button>
          </div>
        </div>
      </div>

      <div class="legend cal-legend">
        <span class="legend__item"><span class="legend__dot legend__dot--blue"></span> Task due</span>
        <span class="legend__item"><span class="legend__dot legend__dot--purple"></span> Project deadline</span>
        <span class="legend__item"><span class="legend__dot legend__dot--amber"></span> Goal deadline</span>
        <span class="legend__item"><span class="legend__dot legend__dot--green"></span> Planned activity</span>
      </div>

      <section class="card panel" aria-label="Calendar">
        <div id="calRoot"></div>
      </section>
    `;

    container.querySelector("#calPrev").addEventListener("click", () => this.shift(-1));
    container.querySelector("#calNext").addEventListener("click", () => this.shift(1));
    container.querySelector("#calToday").addEventListener("click", () => {
      this.cursor = new Date();
      this.renderCal();
    });
    container.querySelectorAll("[data-calview]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.view = btn.dataset.calview;
        container.querySelectorAll("[data-calview]").forEach((b) => {
          b.classList.toggle("view-switch__btn--active", b === btn);
        });
        this.renderCal();
      });
    });

    this.renderCal();
  },

  shift(dir) {
    if (this.view === "month") {
      this.cursor = new Date(this.cursor.getFullYear(), this.cursor.getMonth() + dir, 1);
    } else {
      this.cursor.setDate(this.cursor.getDate() + dir * 7);
    }
    this.renderCal();
  },

  /** All dated items keyed by YYYY-MM-DD */
  collect() {
    const byDate = {};
    const push = (date, item) => {
      if (!date) return;
      (byDate[date] = byDate[date] || []).push(item);
    };
    const today = Planner.dayKey();

    Tasks.getAll().forEach((t) => {
      if (!t.due) return;
      push(t.due, {
        label: t.title,
        kind: "task",
        done: t.status === "done",
        overdue: t.due < today && t.status !== "done",
        tooltip: `Task · ${t.category} · ${t.status === "done" ? "Completed" : Tasks.STATUS_LABELS[t.status]}`,
        route: "tasks",
      });
    });
    Projects.getAll().forEach((p) => {
      if (!p.end) return;
      push(p.end, {
        label: p.name,
        kind: "project",
        done: p.status === "completed",
        overdue: p.end < today && p.status !== "completed",
        tooltip: `Project deadline · ${Projects.STATUS_LABELS[p.status]}`,
        route: "projects",
      });
    });
    Goals.getAll().forEach((g) => {
      if (!g.deadline) return;
      push(g.deadline, {
        label: g.title,
        kind: "goal",
        done: Goals.isComplete(g),
        overdue: Goals.isOverdue(g),
        tooltip: `Goal deadline · ${Goals.TYPE_LABELS[g.type]}`,
        route: "goals",
      });
    });
    Planner.getAll().forEach((ev) => {
      push(ev.date, {
        label: ev.title,
        kind: "event",
        done: ev.done,
        tooltip: `Activity${ev.start ? " · " + ev.start : ""} · ${ev.category}`,
        route: "planner",
      });
    });
    return byDate;
  },

  renderCal() {
    const label = document.getElementById("calLabel");
    const root = document.getElementById("calRoot");
    const data = this.collect();
    if (this.view === "month") this.renderMonth(root, label, data);
    else this.renderWeek(root, label, data);
    this.bindItems(root);
    UI.refreshIcons();
  },

  renderMonth(root, label, data) {
    const y = this.cursor.getFullYear();
    const m = this.cursor.getMonth();
    label.textContent = this.cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const todayKey = Planner.dayKey();
    const first = new Date(y, m, 1);
    const startOffset = first.getDay(); // 0=Sun
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const cells = [];
    // Leading blanks
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(y, m, d));
    while (cells.length % 7 !== 0) cells.push(null);

    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    root.innerHTML = `
      <div class="calendar">
        <div class="calendar__weekdays">${weekdays.map((w) => `<span class="calendar__weekday">${w}</span>`).join("")}</div>
        <div class="calendar__grid">
          ${cells
            .map((d) => {
              if (!d) return '<div class="calendar__cell calendar__cell--blank"></div>';
              const key = Planner.dayKey(d);
              const items = (data[key] || []).slice(0, 4);
              const isToday = key === todayKey;
              return `
              <div class="calendar__cell ${isToday ? "calendar__cell--today" : ""}">
                <span class="calendar__daynum">${d.getDate()}</span>
                ${items
                  .map(
                    (it) => `
                  <button class="cal-item cal-item--${it.kind} ${it.overdue ? "cal-item--overdue" : ""} ${it.done ? "cal-item--done" : ""}"
                          data-route="${it.route}" title="${UI.esc(it.tooltip)}">
                    ${UI.esc(it.label.length > 18 ? it.label.slice(0, 17) + "…" : it.label)}
                  </button>`
                  )
                  .join("")}
                ${(data[key] || []).length > 4 ? `<span class="cal-item__more">+${data[key].length - 4} more</span>` : ""}
              </div>`;
            })
            .join("")}
        </div>
      </div>`;
  },

  renderWeek(root, label, data) {
    const todayKey = Planner.dayKey();
    // Week starts Monday
    const cursor = new Date(this.cursor);
    const dayOfWeek = (cursor.getDay() + 6) % 7;
    const monday = new Date(cursor);
    monday.setDate(cursor.getDate() - dayOfWeek);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      days.push(d);
    }
    const range = `${days[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${days[6].toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
    label.textContent = `Week of ${range}`;

    root.innerHTML = `
      <div class="calendar-week">
        ${days
          .map((d) => {
            const key = Planner.dayKey(d);
            const items = data[key] || [];
            const isToday = key === todayKey;
            return `
            <div class="calendar-week__day ${isToday ? "calendar-week__day--today" : ""}">
              <header class="calendar-week__header">
                <span class="calendar-week__name">${d.toLocaleDateString(undefined, { weekday: "short" })}</span>
                <span class="calendar-week__num">${d.getDate()}</span>
              </header>
              <div class="calendar-week__items">
                ${items
                  .map(
                    (it) => `
                  <button class="cal-item cal-item--${it.kind} ${it.overdue ? "cal-item--overdue" : ""} ${it.done ? "cal-item--done" : ""}"
                          data-route="${it.route}" title="${UI.esc(it.tooltip)}">
                    ${it.kind === "event" && it.tooltip.includes("·") ? UI.esc(it.tooltip.split("·")[1].trim()) + " · " : ""}${UI.esc(it.label)}
                  </button>`
                  )
                  .join("")}
                ${items.length === 0 ? '<span class="calendar-week__empty">—</span>' : ""}
              </div>
            </div>`;
          })
          .join("")}
      </div>`;
  },

  bindItems(root) {
    root.querySelectorAll(".cal-item[data-route]").forEach((el) => {
      el.addEventListener("click", () => Router.go(el.dataset.route));
    });
  },
};
