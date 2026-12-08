# Personal Productivity Dashboard

A complete, private productivity command center — tasks, projects, goals, daily planning,
habits, notes, learning, focus sessions, analytics and a rule-based AI assistant — in a single
static web app. No account, no backend, no build step: your data never leaves your browser.

**Live demo:** deploy it yourself in two minutes — see [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

---

## Overview

ProdDash is a dark, minimalist productivity dashboard built with plain HTML, CSS and
JavaScript. It grew through seven development phases into a full application: a foundation
with routing and a data-service abstraction, core productivity modules, advanced tracking
features, data backup/restore, and an AI assistant that analyzes your actual stored data.

**Everything runs client-side.** All data is stored in your browser's LocalStorage, so the
app works offline, needs no account, and never sends your data anywhere.

## Main Features

| Module | Highlights |
|---|---|
| 🏠 **Overview Dashboard** | Live stat cards (tasks, projects, goal completion), today's schedule, upcoming deadlines, project progress, 7-day activity chart |
| ✅ **Task Management** | Full CRUD, Urgent priority, On Hold status, descriptions, due dates with overdue detection, categories, project links, search/filter/sort, **List + Kanban board** (drag-and-drop), detail dialog |
| 📁 **Project Management** | CRUD, milestones, linked-task progress calculation, delete-with-unlink protection |
| 🎯 **Goal Management** | Daily/weekly/monthly/yearly goals, measurable targets with units, milestones, deadline tracking, pace analysis |
| 🗓 **Daily Planner** | Time-blocking day grid (click an hour), activity CRUD with overlap & time validation, day checklist, upcoming list, task links |
| 📅 **Calendar** | Month + week views aggregating tasks, project deadlines, goal deadlines and activities, color-coded with overdue states |
| ⏱ **Focus Mode** | Accurate Pomodoro timer (custom 25/5/15), pause/resume that survives navigation, auto long-break cycles, session history, daily/weekly stats |
| 🔥 **Habit Tracker** | Daily/weekly habits, streaks, weekly %, 28-day history grid, duplicate-proof completions |
| 📝 **Notes** | Quick capture, pinning, tag search, categories, task/project links |
| 📚 **Learning Tracker** | Courses/books/tutorials/articles, clamped progress, auto-complete status, study session log |
| 🏆 **Gamification** | XP, levels, 12 achievement badges, streaks — earned only from real activity, dedup-safe |
| 🔔 **Smart Reminders** | Notification center with unread badge, deadline/overdue/activity alerts, read states, per-type preferences, optional browser push |
| 🤖 **AI Assistant** | Conversational interface with 7 analyzers (priorities, daily planning, task breakdown, deadlines, summaries, goals, workload) — clearly labeled local rule-based mode |
| 💾 **Data Management** | Versioned JSON export, validated import with preview, merge/replace restore, clear-all with double confirmation |

## Screenshots

> Add your screenshots here (recommended: dark desktop dashboard, Kanban board, AI
> assistant, mobile drawer). Files can live in `docs/`.

## Technology Stack

- **HTML5** — semantic, accessible markup (skip link, aria landmarks, focus-visible)
- **CSS3** — custom properties, grid/flexbox, dark theme + persistent light toggle, responsive breakpoints
- **Vanilla JavaScript (ES6+)** — no frameworks, no build step
- **[Chart.js 4.4.7](https://www.chartjs.org/)** (CDN, pinned) — analytics charts
- **[Lucide 0.469.0](https://lucide.dev/)** (CDN, pinned) — interface icons
- **LocalStorage** — all persistence, behind a swappable service abstraction

## Project Structure

```
Personal Productivity Dashboard/
├── index.html                     # App shell: sidebar, topbar, router outlet, task modal
├── README.md
├── CHANGELOG.md
├── TESTING_REPORT.md
├── TECHNICAL_DOCUMENTATION.md
├── DEPLOYMENT_GUIDE.md
├── docs/
│   └── CLOUD_INTEGRATION.md       # Firebase/Supabase preparation (architecture only)
├── css/
│   └── style.css                  # Theme variables, components, responsive rules
└── js/
    ├── core/
    │   ├── state.js               # Pub/sub event bus
    │   ├── router.js              # Hash-based routing
    │   ├── ui.js                  # Toasts, confirms, empty states, escaping, icons
    │   └── db.js                  # Data-service abstraction (cloud-sync seam)
    ├── storage.js                 # LocalStorage JSON wrapper
    ├── tasks.js                   # Task business logic
    ├── projects.js                # Project logic + milestones
    ├── goals.js                   # Goal logic
    ├── planner.js                 # Planner logic
    ├── focus.js                   # Focus session logic + settings
    ├── habits.js                  # Habit logic + streaks
    ├── notes.js                   # Notes logic
    ├── learning.js                # Learning resources + sessions
    ├── gamification.js            # XP engine, badges, dedup rules
    ├── reminders.js               # Notification collector + read state
    ├── dataManager.js             # Export/import/validate/restore/clear
    ├── aiService.js               # AI assistant service layer (local mode)
    ├── charts.js                  # Chart.js wrapper
    ├── app.js                     # Bootstrap: routes, global events, error handling
    └── pages/                     # One renderer per route (13 pages)
        ├── dashboard.js  tasks.js  projects.js  goals.js  planner.js
        ├── calendar.js   focus.js  habits.js    notes.js  learning.js
        └── analytics.js  settings.js  assistant.js
```

## Installation

No installation required — it's static files. Clone or download the repository:

```bash
git clone https://github.com/<your-username>/productivity-dashboard.git
cd productivity-dashboard
```

## Running Locally

Open `index.html` directly in any modern browser, or serve it locally (recommended):

```bash
python -m http.server 8000
# then visit http://localhost:8000
```

Any static server works (`npx serve`, VS Code Live Server, nginx…). On first visit the app
seeds realistic sample data so nothing looks empty; delete any record and it stays deleted.

## Data Storage & Privacy

- All data is stored in your browser's LocalStorage under the `proddash.*` namespace.
- **Nothing leaves your browser.** No analytics, no network calls except the two pinned CDN
  libraries.
- Data is scoped per origin — a local server and a deployed site keep separate data.
- **Settings → Data Management** is your backup tool:
  - **Export** downloads `proddash-backup-<timestamp>.json` (all collections + preferences,
    versioned format).
  - **Import** validates the file, previews incoming vs. existing counts, and restores in
    **Merge** (adds what you're missing, skips duplicates) or **Replace** mode.
  - **Clear all** wipes everything — double-confirmed, so export first.

## AI Assistant

The assistant provides seven analyzers — task prioritization, daily planning (with conflict
detection), task breakdown, deadline analysis, productivity summaries, goal recommendations,
and workload analysis — all computed **locally, in your browser, from your real data**.

- Every response is labeled **"local analysis"**. No AI API is connected and none is claimed.
- Recommendation cards require your approval before anything changes: proposed focus blocks
  are only added to the planner when you select and apply them; suggested subtasks are
  editable and confirmed before they're created as tasks.
- **Optional remote mode:** you can point `AiService.remote` at your own backend endpoint
  (your API key lives on *your* backend, never in this code). On failure it says so and falls
  back to local analysis. See `TECHNICAL_DOCUMENTATION.md`.

## Backup and Restore

1. **Settings → Data Management → Export JSON backup** — downloads a timestamped file.
2. To restore on the same or another browser: **Import backup file**, review the preview
   (per-collection incoming/existing counts), choose **Merge** (recommended) or **Replace**,
   confirm.
3. Imports are validated (app id, schema version, per-record ids); invalid or foreign files
   are rejected with a clear message.

## Known Limitations

- **LocalStorage limits (~5 MB)** — plenty for personal data; heavy use is unlikely to approach it.
- **Per-browser data** — no built-in device sync; use export/import to move data.
- **Browser push notifications** are optional and depend on browser permission (in-app
  reminders always work).
- **AI Assistant** is rule-based. It never calls an AI API unless you configure your own
  backend endpoint.
- **Cloud sync is not implemented** — the architecture is prepared and documented
  (`docs/CLOUD_INTEGRATION.md`) but nothing is uploaded anywhere.
- **No user accounts** — single-user by design; multi-user arrives with cloud integration.
- **Pomodoro accuracy** — the timer is wall-clock based and stays accurate while the tab is
  open; heavily throttled background tabs may delay the completion toast.

## Deployment

Static hosting ready — GitHub Pages, Netlify, Vercel, or any web server. Full instructions,
routing/refresh notes, dependency pinning and the optional AI backend setup are in
**[DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)**.

## Future Development Roadmap

- ☁️ **Cloud synchronization** (Firebase/Supabase) with authentication — architecture and
  schema documented in `docs/CLOUD_INTEGRATION.md`
- 🤖 **Remote AI providers** behind a personal backend endpoint
- 📤 **Additional export formats** (CSV, Markdown)
- ⌨️ **Keyboard shortcuts** and a command palette
- 🌍 **Localization** (i18n)
- 📱 **PWA support** — offline install, manifest, service worker
- 📊 **More analytics** — trend comparisons, custom ranges

## License

Not yet selected — the project currently has **no license**, which means all rights are
reserved by default. Choose one before publishing publicly (MIT or Apache-2.0 are common
for this kind of project), then add a `LICENSE` file.
