/* ============================================
   pages/analytics.js
   Analytics page — combines Chart.js charts of
   real data with the gamification panel (XP,
   level, badges, XP history).
   ============================================ */

const AnalyticsPage = {
  title: "Analytics",

  render(container) {
    // Sync XP with verified completion events
    const freshAwards = Gamification.sync();
    if (freshAwards.length) {
      UI.toast(`+${freshAwards.reduce((s, a) => s + a.points, 0)} XP earned!`, "success", 3500);
    }

    const xp = Gamification.totalXP();
    const lvl = Gamification.levelProgress(xp);
    const badges = Gamification.badges();
    const earnedCount = badges.filter((b) => b.earned).length;
    const taskStats = Tasks.stats();
    const goalStats = Goals.stats();
    const projectStats = Projects.stats();
    const learnStats = Learning.stats();

    container.innerHTML = `
      <div class="page-heading">
        <div>
          <h1>Analytics</h1>
          <p class="page-heading__subtitle">Insights from your real data — nothing fake.</p>
        </div>
      </div>

      <!-- ===== Gamification: level + XP ===== -->
      <section class="card panel" aria-label="Level and XP">
        <div class="xp-panel">
          <div class="xp-panel__level">
            <span class="xp-panel__badge">Lv ${lvl.level}</span>
            <div class="xp-panel__info">
              <strong>${xp} XP total</strong>
              <span>${lvl.intoLevel}/${lvl.needed} to level ${lvl.level + 1} · ${Gamification.dayStreak()}-day XP streak</span>
            </div>
          </div>
          <div class="progress-bar xp-panel__bar">
            <div class="progress-bar__fill progress-bar__fill--purple" style="width:${lvl.percent}%"></div>
          </div>
          <span class="panel__note">Today: ${Gamification.todayXP()} XP${Gamification.dailyCapReached() ? " — daily cap reached, great work — take a rest!" : ""}</span>
        </div>

        <div class="badge-grid">
          ${badges
            .map(
              (b) => `
            <div class="badge-card ${b.earned ? "badge-card--earned" : ""}" title="${UI.esc(b.desc)}">
              <span class="badge-card__icon">${b.icon}</span>
              <span class="badge-card__name">${UI.esc(b.name)}</span>
              <span class="badge-card__desc">${UI.esc(b.desc)}</span>
            </div>`
            )
            .join("")}
        </div>
        <p class="panel__note" style="margin-top: var(--space-3)">${earnedCount}/${badges.length} badges earned</p>
      </section>

      <div class="grid-2">
        <section class="card panel" aria-label="Weekly completion chart">
          <header class="panel__header"><h2>Tasks Completed — Last 7 Days</h2></header>
          <div class="activity-chart-wrap"><canvas id="chartWeekly" role="img" aria-label="Bar chart of tasks completed per day"></canvas></div>
        </section>

        <section class="card panel" aria-label="Priority distribution chart">
          <header class="panel__header"><h2>Tasks by Priority</h2></header>
          <div class="activity-chart-wrap"><canvas id="chartPriority" role="img" aria-label="Doughnut chart of tasks by priority"></canvas></div>
        </section>

        <section class="card panel" aria-label="Status distribution chart">
          <header class="panel__header"><h2>Tasks by Status</h2></header>
          <div class="activity-chart-wrap"><canvas id="chartStatus" role="img" aria-label="Doughnut chart of tasks by status"></canvas></div>
        </section>

        <section class="card panel" aria-label="Focus minutes chart">
          <header class="panel__header"><h2>Focus Minutes — Last 7 Days</h2></header>
          <div class="activity-chart-wrap"><canvas id="chartFocus" role="img" aria-label="Bar chart of focus minutes per day"></canvas></div>
        </section>

        <section class="card panel" aria-label="Category distribution chart">
          <header class="panel__header"><h2>Tasks by Category</h2></header>
          <div class="activity-chart-wrap"><canvas id="chartCategory" role="img" aria-label="Doughnut chart of tasks by category"></canvas></div>
        </section>

        <section class="card panel" aria-label="Goal progress chart">
          <header class="panel__header"><h2>Goal Progress</h2></header>
          <div class="activity-chart-wrap"><canvas id="chartGoals" role="img" aria-label="Bar chart of goal progress percentages"></canvas></div>
        </section>
      </div>

      <section class="card panel" aria-label="XP history">
        <header class="panel__header"><h2>XP History</h2></header>
        <ul class="task-list" id="xpHistory"></ul>
        <p class="task-list__empty" id="xpHistoryEmpty" hidden>No XP earned yet — complete tasks, habits and focus sessions to start.</p>
      </section>
    `;

    this.renderXPHistory();
    this.renderCharts(taskStats, goalStats);
  },

  renderXPHistory() {
    const list = document.getElementById("xpHistory");
    const empty = document.getElementById("xpHistoryEmpty");
    const history = Gamification.history(15);
    const icons = { task: "✓", focusSession: "⏱", habitCompletion: "🔁", goalCompleted: "🎯", resourceCompleted: "🎓" };
    list.innerHTML = history
      .map(
        (a) => `
      <li class="task-item">
        <span class="xp-history__icon">${icons[a.type] || "★"}</span>
        <div class="task-item__body">
          <span class="task-item__title">${UI.esc(a.label)}</span>
          <span class="task-item__meta">${a.date}</span>
        </div>
        <span class="badge badge--low">+${a.points} XP</span>
      </li>`
      )
      .join("");
    empty.hidden = history.length > 0;
  },

  renderCharts(taskStats, goalStats) {
    if (typeof Chart === "undefined") return;
    const css = getComputedStyle(document.body);
    const textColor = css.getPropertyValue("--text-muted").trim() || "#8b93a5";
    const gridColor = "rgba(38, 43, 54, 0.6)";
    const tooltipStyle = {
      backgroundColor: "#171a21",
      borderColor: "#262b36",
      borderWidth: 1,
      titleColor: "#e6e9ef",
      bodyColor: "#8b93a5",
    };
    const baseTicks = { color: textColor, font: { family: "Segoe UI, system-ui, sans-serif" } };

    // Weekly completions
    Charts.render(document.getElementById("chartWeekly"), {
      type: "bar",
      data: {
        labels: Tasks.completionsPerDay(7).labels,
        datasets: [{
          label: "Tasks",
          data: Tasks.completionsPerDay(7).counts,
          backgroundColor: "rgba(59, 130, 246, 0.55)",
          hoverBackgroundColor: "#3b82f6",
          borderRadius: 6,
          maxBarThickness: 40,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: tooltipStyle },
        scales: {
          x: { grid: { display: false }, border: { color: gridColor }, ticks: baseTicks },
          y: { beginAtZero: true, ticks: { ...baseTicks, precision: 0, stepSize: 1 }, grid: { color: gridColor }, border: { display: false } },
        },
      },
    });

    // Priority doughnut
    const priorities = ["Urgent", "High", "Medium", "Low"];
    const tasks = Tasks.getAll();
    Charts.render(document.getElementById("chartPriority"), {
      type: "doughnut",
      data: {
        labels: priorities,
        datasets: [{
          data: priorities.map((p) => tasks.filter((t) => t.priority === p).length),
          backgroundColor: ["#a855f7", "#ef4444", "#f59e0b", "#10b981"],
          borderColor: "#171a21",
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "right", labels: { color: textColor, font: baseTicks.font } }, tooltip: tooltipStyle },
      },
    });

    // Status doughnut
    const statuses = Tasks.STATUSES;
    Charts.render(document.getElementById("chartStatus"), {
      type: "doughnut",
      data: {
        labels: statuses.map((s) => Tasks.STATUS_LABELS[s]),
        datasets: [{
          data: statuses.map((s) => tasks.filter((t) => t.status === s).length),
          backgroundColor: ["#3b82f6", "#f59e0b", "#10b981", "#6b7280"],
          borderColor: "#171a21",
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "right", labels: { color: textColor, font: baseTicks.font } }, tooltip: tooltipStyle },
      },
    });

    // Focus minutes
    const focusStats = Focus.stats();
    Charts.render(document.getElementById("chartFocus"), {
      type: "bar",
      data: {
        labels: focusStats.byDay.map((d) => new Date(d.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" })),
        datasets: [{
          label: "Minutes",
          data: focusStats.byDay.map((d) => d.minutes),
          backgroundColor: "rgba(16, 185, 129, 0.55)",
          hoverBackgroundColor: "#10b981",
          borderRadius: 6,
          maxBarThickness: 40,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: tooltipStyle },
        scales: {
          x: { grid: { display: false }, border: { color: gridColor }, ticks: baseTicks },
          y: { beginAtZero: true, ticks: { ...baseTicks, precision: 0 }, grid: { color: gridColor }, border: { display: false } },
        },
      },
    });

    // Category doughnut
    const categories = Tasks.CATEGORIES;
    Charts.render(document.getElementById("chartCategory"), {
      type: "doughnut",
      data: {
        labels: categories,
        datasets: [{
          data: categories.map((c) => tasks.filter((t) => t.category === c).length),
          backgroundColor: ["#3b82f6", "#10b981", "#f59e0b"],
          borderColor: "#171a21",
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "right", labels: { color: textColor, font: baseTicks.font } }, tooltip: tooltipStyle },
      },
    });

    // Goals progress bar chart
    const goals = Goals.getAll();
    Charts.render(document.getElementById("chartGoals"), {
      type: "bar",
      data: {
        labels: goals.map((g) => (g.title.length > 14 ? g.title.slice(0, 13) + "…" : g.title)),
        datasets: [{
          label: "% complete",
          data: goals.map((g) => Goals.percent(g)),
          backgroundColor: "rgba(139, 92, 246, 0.55)",
          hoverBackgroundColor: "#8b5cf6",
          borderRadius: 6,
          maxBarThickness: 40,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: tooltipStyle },
        scales: {
          x: { grid: { display: false }, border: { color: gridColor }, ticks: baseTicks },
          y: { beginAtZero: true, max: 100, ticks: { ...baseTicks, precision: 0 }, grid: { color: gridColor }, border: { display: false } },
        },
      },
    });
  },
};
