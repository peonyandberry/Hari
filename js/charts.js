/* ============================================
   charts.js
   Central place for all Chart.js charts.
   Keeping chart logic here keeps app.js clean
   and makes charts easy to update later.
   ============================================ */

const Charts = {
  /**
   * Render (or update) a chart on a canvas element.
   * @param {HTMLCanvasElement} canvas
   * @param {object} config - a standard Chart.js config object
   * @returns {Chart}
   */
  render(canvas, config) {
    const existing = Chart.getChart(canvas);
    if (existing) {
      existing.destroy();
    }
    return new Chart(canvas, config);
  },

  /**
   * Tasks-completed-per-day bar chart, styled for the dark theme.
   * @param {HTMLCanvasElement} canvas
   * @param {{labels: string[], counts: number[]}} data
   * @returns {Chart}
   */
  activityChart(canvas, data) {
    return this.render(canvas, {
      type: "bar",
      data: {
        labels: data.labels,
        datasets: [
          {
            label: "Tasks completed",
            data: data.counts,
            backgroundColor: "rgba(16, 185, 129, 0.55)",
            hoverBackgroundColor: "#10b981",
            borderRadius: 6,
            maxBarThickness: 48,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#171a21",
            borderColor: "#262b36",
            borderWidth: 1,
            titleColor: "#e6e9ef",
            bodyColor: "#8b93a5",
            displayColors: false,
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { color: "#262b36" },
            ticks: { color: "#8b93a5", font: { family: "Segoe UI, system-ui, sans-serif" } },
          },
          y: {
            beginAtZero: true,
            ticks: { color: "#8b93a5", precision: 0, stepSize: 1 },
            grid: { color: "rgba(38, 43, 54, 0.6)" },
            border: { display: false },
          },
        },
      },
    });
  },
};
