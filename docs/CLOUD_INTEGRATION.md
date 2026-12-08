# Cloud Integration Preparation (Not Yet Implemented)

> **Status: architecture and documentation only.** The application currently stores all
> data in the browser's LocalStorage. No cloud service, authentication, or synchronization
> is implemented — and nothing in the app pretends otherwise. This document describes how
> Firebase or Supabase can be added later without rewriting the application.

---

## 1. Current Architecture (the seam)

The app already separates storage from business logic:

```
UI (pages/*)  →  business services (tasks.js, projects.js, …)  →  Db (core/db.js)  →  storage.js  →  LocalStorage
```

- **UI never touches LocalStorage.** All reads/writes go through module services.
- **All services use one API**: `Db.list / get / create / update / remove / setAll(collection)`.
- **Every record** has a unique `id`, `createdAt`, and `updatedAt` (injected by `Db.create`/`Db.update`).
- **State bus** (`core/state.js`) broadcasts `<collection>:changed` events after every write —
  the UI re-renders itself; a cloud layer can hook in at exactly the same point.

This means the entire persistence backend can be swapped by replacing the *inside* of `Db`
while its public API stays identical.

## 2. Service Interface to Implement

A cloud adapter must satisfy the same contract `Db` exposes today:

```js
const CloudDb = {
  // All methods return Promises (cloud is async; LocalStorage is sync).
  async list(collection)            // → Array<record>
  async get(collection, id)         // → record | null
  async create(collection, data)    // → record (server assigns id/timestamps if preferred)
  async update(collection, id, patch) // → record | null
  async remove(collection, id)      // → boolean
  async setAll(collection, records) // bulk write (used by restore)

  // Sync-specific extensions:
  async pullSince(timestamp)        // → changes since last sync
  async push(changes)               // → upload local pending changes
  onRemoteChange(callback)          // real-time subscription (Firebase onSnapshot /
                                    // Supabase Realtime) → triggers State.emit
}
```

`core/db.js` would gain a small strategy switch (e.g. `Db.backend = "local" | "cloud"`) and
either await the adapter or keep the synchronous fast-path. Services stay untouched.

## 3. Proposed Database Schema

Collections map naturally to tables/collections. Suggested shape:

| App collection  | Table name      | Key fields                                                     |
|-----------------|-----------------|----------------------------------------------------------------|
| tasks           | `tasks`         | id, userId, title, description, category, priority, status, due, projectId, completedAt, createdAt, updatedAt |
| projects        | `projects`      | id, userId, name, description, status, priority, start, end, milestones (JSONB/array), createdAt, updatedAt |
| goals           | `goals`         | id, userId, title, type, category, target, current, unit, deadline, milestones, createdAt, updatedAt |
| events          | `events`        | id, userId, title, date, start, end, category, taskId, notes, done, createdAt, updatedAt |
| focusSessions   | `focus_sessions`| id, userId, mode, minutes, taskId, projectId, endedAt, date    |
| habits          | `habits`        | id, userId, title, frequency, category, completions (array of dates), createdAt, updatedAt |
| notes           | `notes`         | id, userId, title, body, category, tags (array), taskId, projectId, pinned, createdAt, updatedAt |
| resources       | `resources`     | id, userId, title, type, category, totalUnits, completedUnits, unitLabel, url, notes, status |
| studySessions   | `study_sessions`| id, userId, resourceId, minutes, note, date                    |
| xpAwards        | `xp_awards`     | id, userId, sourceKey, type, points, label, date               |

**Multi-user rules**

- Every table is scoped by `userId` (row-level security: users can only read/write their own rows).
- `id`: Firebase — auto document ids; Supabase — `uuid` primary key (app ids are already UUIDs,
  so **keep the client-generated ids** to make migration and offline-first merging trivial).
- `milestones` / `completions` / `tags` are stored as JSONB (Supabase) or subarrays (Firestore).
  If heavy querying is needed later, promote them to subcollections/child tables.

## 4. Authentication Requirements

- **Providers**: email/password + at least one OAuth provider (Google recommended).
- **Anonymous auth** is recommended so a first-time user can try the app without signing up,
  then link the account later.
- **Session handling**: Firebase `onAuthStateChanged` / Supabase `onAuthStateChange` drive the UI
  (sign-in view vs. app view). The app shell already renders per-route, so a simple auth gate
  component fits.
- **Never in frontend code**: API keys in a web app are public by design (Firebase config /
  Supabase anon key are safe to expose **only** because security comes from row-level security
  and auth rules, not key secrecy). Any admin/service keys must stay on a server. No such keys
  exist in this project today.

### Security rules (row-level security)

```sql
-- Supabase RLS example
alter table tasks enable row level security;
create policy "own rows" on tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- repeat per table
```

Firestore equivalent: rules per collection checking `request.auth.uid == resource.data.userId`.

## 5. Data Migration (LocalStorage → Cloud)

One-time, user-triggered (never automatic):

1. User signs in.
2. App detects local records exist (`DataManager.totalRecords() > 0`) and offers "Upload my data".
3. App calls the cloud adapter's bulk create for every collection (batched: 500 docs/write batch
   for Firestore, chunked inserts for Supabase).
4. `xpAwards.sourceKey` uniqueness is preserved so XP integrity survives migration.
5. On success, LocalStorage data is **kept as an offline cache** (not deleted) — the app is
   usable offline and re-syncs when connectivity returns.

`DataManager.buildBackup()` is already the exact payload a migration routine would upload.

## 6. Synchronization & Conflict Handling

**Strategy: last-write-wins per record, with `updatedAt` as the arbiter.**

- Every write sets `updatedAt` (already implemented).
- Local offline changes queue as a pending ops log; on reconnect:
  1. Push pending local ops (create/update/remove with `updatedAt`).
  2. Pull remote changes since the last sync cursor.
  3. On conflict (same id, both changed): the newer `updatedAt` wins; the losing version is kept
     in a `conflicts` list the user can inspect rather than silently destroyed.
- Real-time subscriptions (`onRemoteChange`) apply remote changes into the local cache and emit
  `<collection>:changed` so the UI updates exactly like a local write does today.
- **Deletes** are tombstoned (`deletedAt` field) for a grace period so an offline edit to a
  deleted record can be detected instead of resurrecting or crashing.

**Out of scope for the first cloud release** (documented honestly): field-level merge, CRDT,
multi-device cursor sync. Per-record last-write-wins is correct for a single-user productivity app.

## 7. Security Considerations

- Row-level security / Firestore rules scoped to `auth.uid()` — the only real enforcement layer.
- Validate everything server-side too (Firebase Cloud Functions / Supabase constraints):
  the client-side validation in `dataManager.js` is UX, not security.
- No secrets in the frontend bundle. Only publishable/anon keys belong in the client.
- Sanitization: the app already HTML-escapes all user content before rendering (`UI.esc`);
  keep this as the standard even for cloud-synced data (a malicious record must not execute).
- Rate limiting and abuse: use provider defaults; consider Cloud Functions/Appwrite-style
  guards for bulk import endpoints.
- Privacy: data belongs to the user; export/delete must remain possible in the cloud era
  (the existing export + clear-all features satisfy this; a cloud "delete account" flow should
  remove all rows for the user id).

## 8. Implementation Checklist (for when it's approved)

1. Add `firebase` or `@supabase/supabase-js` (the first external runtime dependency).
2. Implement `CloudDb` adapter per section 2; add backend switch in `core/db.js`.
3. Add auth gate + profile menu sign-in/out (profile menu already has a placeholder slot).
4. Add migration flow per section 5.
5. Add sync engine + conflict list per section 6.
6. Write security rules per section 4.
7. Test offline mode, conflict cases, and migration against a copy of real data.
