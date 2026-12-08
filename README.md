# Personal Productivity Dashboard

A modern, dark-themed productivity dashboard for tracking tasks — built with plain HTML, CSS, and JavaScript. All data stays in your browser via LocalStorage. No backend, no account.

**Live demo:** _coming soon via GitHub Pages — see [Deployment](#deployment)_

## Features

- ✅ **Task management (CRUD)** — create, edit, complete, and delete tasks via a modal form
- 🏷️ **Priority & status** — Low / Medium / High priority badges, To do / In progress / Done statuses
- 📅 **Due dates** — with automatic "Due today", "Due tomorrow", and "Overdue" labels
- 🔎 **Search & filters** — live text search plus category and status dropdown filters
- 📊 **Dashboard statistics** — completed, pending, and overdue counts update instantly
- 📈 **Daily activity chart** — Chart.js bar chart of tasks completed over the last 7 days, updating live as you complete tasks
- 💾 **LocalStorage persistence** — data survives page reloads; sample tasks are seeded on first visit
- 📱 **Responsive** — sidebar collapses to a drawer on mobile; layouts adapt for tablet and desktop

## Tech Stack

- **HTML5** — semantic, accessible markup
- **CSS3** — custom properties, flexbox/grid, responsive media queries
- **Vanilla JavaScript** — no frameworks; small modules with clear responsibilities
- **Chart.js 4** (CDN) — activity chart
- **LocalStorage** — data persistence (no backend, no account)

## Project Structure

```
Personal Productivity Dashboard/
├── index.html        # Single-page UI: sidebar, topbar, panels, task modal
├── README.md
├── .gitignore
├── css/
│   └── style.css     # Dark theme, layout, components (theme variables at top)
└── js/
    ├── storage.js    # LocalStorage helper (save/load/remove)
    ├── tasks.js      # Task data layer: CRUD, filtering, stats, seeding
    ├── charts.js     # Chart.js wrapper for the activity chart
    └── app.js        # UI rendering, events, stats + chart wiring
```

## How It Works

- `index.html` loads Chart.js from a CDN, then the scripts in order: `storage.js` → `tasks.js` → `charts.js` → `app.js`.
- **storage.js** — thin wrapper around LocalStorage with JSON handling and parse-error safety.
- **tasks.js** — the only place that touches task data: `add`, `update`, `toggleDone`, `delete`, `filter`, `stats`, and `completionsPerDay` (chart data). Sample tasks are seeded on first run.
- **charts.js** — `Charts.render` manages Chart.js instances (destroying stale ones), and `Charts.activityChart` defines the themed bar chart.
- **app.js** — renders the task list, handles the modal, filters, and events; re-renders stats and the chart after every data change. All user input is HTML-escaped before rendering.

## Getting Started

Open `index.html` directly in a browser, or serve the folder locally:

```bash
# Python 3
python -m http.server 8000
# then visit http://localhost:8000
```

> Tip: your tasks live in your browser's LocalStorage under the key `proddash.tasks`. Clearing site data resets the dashboard (sample tasks return).

## Deployment (GitHub Pages)

The site is a fully static build — no build step — so it deploys to GitHub Pages as-is:

1. Create a new repository on GitHub (e.g. `productivity-dashboard`).
2. Push this project to it:

   ```bash
   git remote add origin https://github.com/<your-username>/<repo-name>.git
   git push -u origin main
   ```

3. In the repository: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, choose `main` / `/ (root)`, and save.
4. Your dashboard will be live at `https://<your-username>.github.io/<repo-name>/`.

## Status

✅ Task management implemented and tested. Projects section and focus-time tracking are planned next.
