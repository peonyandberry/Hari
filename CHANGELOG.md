# Changelog

All notable changes to the Personal Productivity Dashboard are documented here.
This project follows semantic versioning.

## [1.0.0] — 2026-12-08

First stable public release. Built across seven development phases.

### Added

**Core modules**
- Overview dashboard with live stats (tasks, projects, goal completion), today's schedule,
  upcoming deadlines, project progress and a 7-day activity chart
- Task management: full CRUD, Urgent priority, On Hold status, descriptions, due dates with
  overdue detection, categories, project linking, search/filter/sort, list + Kanban board views
  (drag-and-drop status changes), task detail dialog
- Project management: CRUD, milestones, linked-task progress calculation, delete-with-unlink
- Goal management: daily/weekly/monthly/yearly goals, measurable targets with units, clamped
  progress, milestones, deadline tracking
- Daily planner: time-blocking day grid, activity CRUD with overlap and time-order validation,
  day checklist, upcoming list, date navigation, task linking
- Calendar: month and week views aggregating tasks, project deadlines, goal deadlines and
  planner activities with color coding and overdue states

**Advanced modules**
- Focus Mode: wall-clock-accurate Pomodoro (customizable 25/5/15), pause/resume that survives
  navigation, auto long-break cycles, session history, daily/weekly statistics
- Habit tracker: daily/weekly habits, unique completion records per habit+date, streaks,
  weekly percentage, 28-day history grid
- Notes: quick capture, pinning, tag search, categories, task/project links
- Learning tracker: courses/books/tutorials/articles with clamped progress, auto-completed
  status, study session log
- Gamification: XP awarded only from persisted completion events with source-key dedup
  (no double-pay on toggles), levels, 12 achievement badges, XP streak, soft daily cap
- Smart reminders: notification center with live unread badge, read/unread persistence,
  click-to-navigate, per-type preferences, optional opt-in browser push (default off)
- AI Productivity Assistant: conversational interface running local rule-based analyzers
  over real data (task prioritization, daily planning with conflict detection, task
  breakdown, deadline analysis, productivity summary, goal recommendations, workload
  analysis). Responses are labeled with their source; recommendation cards use approval
  workflows before touching data. Optional remote-AI seam prepared (no keys in frontend)

**Platform**
- Dark theme by default with a persistent light/dark toggle (CSS variables)
- Hash-based client routing across 13 pages with per-route titles and active states
- Responsive layout for desktop, tablet and mobile (collapsible sidebar drawer)
- Data management: versioned JSON export, import with validation and preview, merge/replace
  restore with duplicate detection, clear-all with double confirmation
- Accessibility: skip link, focus-visible outlines, aria landmarks/labels, reduced-motion support
- LocalStorage persistence through a service abstraction (`Db`) prepared for future cloud backends

### Fixed
- Notification item clicks were closed by the global click-to-close handler before navigating
- Missing `learnStats` definition crashed the AI productivity summary
- Task priority/status/date values are now validated at the data layer (defense in depth)
- `overflow-wrap` on long task titles prevented layout overflow (pre-release QA)

### Security
- All user-generated content HTML-escaped before rendering (`UI.esc`)
- Import validation: app id, schema version, per-record id checks, duplicate detection
- No secrets, API keys or credentials in the codebase or Git history
- Browser push notifications are opt-in only and default off

## [Unreleased]
- Cloud synchronization (Firebase/Supabase) — architecture prepared, see
  `docs/CLOUD_INTEGRATION.md`
- Remote AI provider integration (backend-backed; not implemented)
