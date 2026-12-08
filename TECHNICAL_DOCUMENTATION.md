# Technical Documentation — Personal Productivity Dashboard v1.0.0

Architecture, data model, module responsibilities, and extension points.

---

## 1. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│  index.html — shell: sidebar, topbar, router outlet, modals     │
└──────────────┬──────────────────────────────────────────────────┘
               │
┌──────────────▼───────────────┐
│  js/core/router.js           │  hash routing → page renderers
├──────────────────────────────┤
│  js/pages/*.js (13 pages)    │  per-route render + events
└──────────────┬───────────────┘
               │ calls
┌──────────────▼──────────────────────────────────────────────────┐
│  Business services (js/*.js): tasks, projects, goals, planner,  │
│  focus, habits, notes, learning, gamification, reminders        │
└──────────────┬──────────────────────────────────────────────────┘
               │ only persistence path
┌──────────────▼───────────────┐
│  js/core/db.js (Db)          │  collection CRUD + timestamps
├──────────────────────────────┤
│  js/storage.js (Storage)     │  LocalStorage JSON wrapper
└──────────────────────────────┘
               ⇄
┌──────────────────────────────┐
│  js/core/state.js (State)    │  pub/sub: "<collection>:changed"
└──────────────────────────────┘
```

Key invariant: **UI never touches LocalStorage.** All persistence flows through `Db`, so the
storage backend is swappable (see `docs/CLOUD_INTEGRATION.md`).

### Load order (script tags in index.html)

`core/state.js → core/router.js → core/ui.js → storage.js → core/db.js → charts.js →
services (tasks, projects, goals, planner, focus, habits, notes, learning, gamification,
reminders, dataManager, aiService) → pages/* → app.js`

Plain `<script>` globals (no modules, no bundler) chosen deliberately: zero build step and
GitHub-Pages compatibility. Order matters; each file declares a single global.

## 2. Core Modules

| Module | Global | Responsibility |
|---|---|---|
| `core/state.js` | `State` | Pub/sub event bus. `State.on(event, fn)` / `State.emit(event, payload)`. Listener errors are caught and toasted. |
| `core/router.js` | `Router` | `Router.register(name, {title, render})`, `Router.go(name)`, hashchange handling, active-link sync, `handle(force)` for live re-render after data changes. |
| `core/ui.js` | `UI` | `esc()` (HTML escaping), `icon()` (Lucide), `toast()`, promise-based `confirm()`, `emptyState()`, skeleton `loading()`. |
| `core/db.js` | `Db` | `list/get/create/update/remove/setAll(collection)`. Injects `id` (crypto.randomUUID with fallback), `createdAt`, `updatedAt`. Emits `<collection>:changed`. Quarantines corrupted collections to `proddash.corrupted.<name>`. Exposes `collections()` and `bytesUsed()`. |
| `storage.js` | `Storage` | Thin JSON-safe LocalStorage wrapper with fallbacks. |

## 3. Data Model

All collections live under the `proddash.` LocalStorage namespace. Every record:

```
{ id, createdAt, updatedAt, ...domain fields }
```

| Collection | Domain fields (abridged) |
|---|---|
| `tasks` | title, description, category (enum), priority (Low/Medium/High/Urgent), status (todo/in-progress/done/on-hold), due (YYYY-MM-DD), projectId, completedAt |
| `projects` | name, description, status (planning/active/on-hold/completed), priority, start, end, milestones[{id,title,done,createdAt}] |
| `goals` | title, type (daily/weekly/monthly/yearly), category, target, current, unit, deadline, milestones[] |
| `events` | title, date, start, end, category (Focus/Meeting/Break/Personal/Learning), taskId, notes, done |
| `focusSessions` | mode (focus/short/long), minutes, taskId, projectId, endedAt, date |
| `habits` | title, frequency (daily/weekly), category, completions[{date}] — unique per date |
| `notes` | title, body, category, tags[], taskId, projectId, pinned |
| `resources` | title, type (course/book/tutorial/article), category, totalUnits, completedUnits, unitLabel, url, notes, status |
| `studySessions` | resourceId, minutes, note, date |
| `xpAwards` | sourceKey (unique — dedup key), type, points, label, date |

Settings (separate keys, included in backups):
`proddash.theme`, `proddash.focusSettings`, `proddash.reminderPrefs`,
`proddash.remindersRead`, `proddash.lastBackup`, `proddash.focusRunning` (ephemeral timer snapshot).

## 4. Derived Data (never stored)

- Task stats (completed/pending/overdue), completions-per-day (7-day chart) — computed in `Tasks`
- Project progress — average of task% and milestone% over dimensions that have data (`Projects.progress`)
- Goal percent — `current/target` clamped to 100 (`Goals.percent`)
- Habit streak — consecutive days ending today-or-yesterday (`Habits.streak`)
- XP — awarded by `Gamification.sync()` only from persisted completion events, keyed by
  `sourceKey` (e.g. `task:<id>`, `habit:<id>:<date>`) making it idempotent
- Reminders — recomputed from live data on each open (`Reminders.collect`), read state persisted

## 5. Page Layer Contract

Each page registers with the router:

```js
Router.register("tasks", {
  title: "Tasks",
  render(container) { /* build DOM, bind events, read services */ }
});
```

- Pages re-read services on every render — no stale caches.
- After any service write, `State.emit` triggers `Router.handle(true)` (requestAnimationFrame
  batched, skipped when a modal is visibly open) so all open views refresh.
- All dynamic text passes through `UI.esc()` before insertion into `innerHTML`.

## 6. AI Assistant Layer

- `AiService.ask(message)` routes intents to 7 analyzers. Local mode is deterministic and
  reads only live services.
- Optional remote mode: `AiService.remote = { endpoint, headers }` — POSTs `{messages, context}`,
  expects `{reply}`. On any failure it reports the failure and returns a local analysis labeled
  `local fallback`. No credentials ship with the app.
- Approval workflows: plan proposals and breakdown subtasks render as cards; nothing touches
  Planner/Tasks until the user selects/confirms (`UI.confirm` for destructive/bulk actions).

## 7. Data Management (`dataManager.js`)

- `buildBackup()` → `{app:"proddash", version:1, exportedAt, counts, data}` (collections + preferences)
- `exportToFile()` → timestamped download; records `proddash.lastBackup`
- `parseBackup(text)` / `validate()` → app-id, version gate, per-collection array + per-record id
  validation, duplicate-id and unknown-section detection
- `restore(backup, "merge"|"replace")` → merge dedupes by id and never overwrites existing
  preferences; replace wipes first. Emits change events for all collections
- `clearAll()` → removes all collections + settings (UI requires two confirmations)

## 8. Security Model

- **XSS**: single escape helper (`UI.esc`) used on every interpolated user field; audited per
  release (see TESTING_REPORT.md §security).
- **Injection**: data-layer validation of enums and date formats in `Tasks`; all writes go through `Db`.
- **Secrets**: none. Chart.js and Lucide load from versioned CDN URLs (pinned, SRI could be added).
- **Privacy**: all data stays in the user's browser; export/delete give the user full control.

## 9. Performance Notes

- No build step; total app payload is ~120 KB of uncompressed source plus pinned CDN libs.
- Rendering is per-page and event-driven; charts are destroyed before re-render to avoid leaks.
- LocalStorage reads are synchronous and small (KB-scale); the settings page surfaces usage.
- `prefers-reduced-motion` disables animations; timer uses wall-clock math (immune to tick throttling).

## 10. Extension Points

1. **Cloud sync**: implement the `CloudDb` contract in `docs/CLOUD_INTEGRATION.md` behind `Db`.
2. **Remote AI**: set `AiService.remote` from a user-configured backend.
3. **New modules**: add a service file (CRUD via `Db`), a page file (router registration), a
   sidebar link, and optionally a collection entry in `DataManager.COLLECTIONS` for backups.
