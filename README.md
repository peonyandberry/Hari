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
- 🎯 **Focus Mode** — Pomodoro timer (customizable 25/5/15), session history, daily & weekly stats
- 🔥 **Habit tracker** — daily/weekly habits, streaks, 28-day history grid
- 📝 **Notes** — quick capture with pinning, tags, search, task/project links
- 📚 **Learning tracker** — courses/books/tutorials with progress and study sessions
- 🏆 **Gamification** — XP, levels, achievement badges (earned only from real activity)
- 🔔 **Notification center** — deadline & overdue alerts, read/unread, preferences
- 💾 **Data management** — JSON export/import, backup validation, safe restore, clear-all with double confirmation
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
├── docs/
│   └── CLOUD_INTEGRATION.md  # Firebase/Supabase preparation (architecture, schema, security)
└── js/
    ├── core/
    │   ├── state.js     # Pub/sub event bus
    │   ├── router.js    # Hash-based page router
    │   ├── ui.js        # Toasts, confirm dialogs, empty states, escaping, icons
    │   └── db.js        # Data-service abstraction (the future cloud-sync seam)
    ├── storage.js       # LocalStorage helper (save/load/remove)
    ├── tasks.js         # Task business logic
    ├── projects.js      # Project business logic + milestones
    ├── goals.js         # Goal business logic
    ├── planner.js       # Daily planner business logic
    ├── focus.js         # Focus session business logic + settings
    ├── habits.js        # Habit business logic + streaks
    ├── notes.js         # Notes business logic
    ├── learning.js      # Learning resources + study sessions
    ├── gamification.js  # XP engine, badges, dedup rules
    ├── reminders.js     # Notification collector, read state, prefs
    ├── dataManager.js   # Export/import/validate/restore/clear-all
    ├── charts.js        # Chart.js wrapper
    └── app.js           # Bootstrap: routes, global events, error handling
    └── pages/           # One renderer per route (dashboard, tasks, projects,
                          #  goals, planner, calendar, focus, habits, notes,
                          #  learning, analytics, settings)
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

## Data Management & Backup

All data lives in your browser's LocalStorage. **Settings → Data Management** provides:

- **Export** — downloads `proddash-backup-<timestamp>.json` containing every collection plus your preferences.
- **Import** — validates the file (app id, backup version, per-record ids), shows a preview of incoming vs. existing counts, then restores in **Merge** mode (adds records you don't have, skips duplicates by id) or **Replace** mode (wipes current data first, double-confirmed).
- **Clear all** — removes everything from this browser; requires two explicit confirmations.

Backups are versioned (`version: 1`). See [docs/CLOUD_INTEGRATION.md](docs/CLOUD_INTEGRATION.md)
for how Firebase/Supabase can later replace LocalStorage behind the same `Db` interface.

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

✅ All 12 modules implemented and browser-tested (Tasks, Projects, Goals, Planner, Calendar,
Focus Mode, Habits, Notes, Learning, Analytics, Reminders, Settings/Data Management).
Cloud sync is **prepared but intentionally not implemented** — see docs/CLOUD_INTEGRATION.md.
