/* ============================================
   dataManager.js
   Centralized data management: inspection,
   JSON export/import, validation, safe restore,
   and destructive operations.

   Every record in every collection has:
   - a unique id (Db-injected)
   - createdAt / updatedAt timestamps

   Backup format:
   {
     app: "proddash",
     version: 1,             // backup schema version
     exportedAt: ISO string,
     counts: { collection: n, ... },
     data: { collection: [...records], ... }
   }

   Restore modes:
   - "merge": keeps existing records, adds new ones
     (deduped by id — existing ids win)
   - "replace": wipes all collections first
   Both require explicit user confirmation (handled
   by the Settings UI).
   ============================================ */

const DataManager = {
  BACKUP_VERSION: 1,
  APP_ID: "proddash",

  /** Collections owned by modules (module → collection name) */
  COLLECTIONS: [
    { key: "tasks", label: "Tasks", service: "Tasks" },
    { key: "projects", label: "Projects", service: "Projects" },
    { key: "goals", label: "Goals", service: "Goals" },
    { key: "events", label: "Planner activities", service: "Planner" },
    { key: "focusSessions", label: "Focus sessions", service: "Focus" },
    { key: "habits", label: "Habits", service: "Habits" },
    { key: "notes", label: "Notes", service: "Notes" },
    { key: "resources", label: "Learning resources", service: "Learning" },
    { key: "studySessions", label: "Study sessions", service: "Learning" },
    { key: "xpAwards", label: "XP awards", service: "Gamification" },
  ],

  /** Non-array settings stored separately */
  SETTINGS_KEYS: [
    "proddash.theme",
    "proddash.focusSettings",
    "proddash.reminderPrefs",
    "proddash.remindersRead",
  ],

  /* ---------- Inspection ---------- */

  /**
   * Record counts + integrity summary per collection.
   * Flags records missing id or timestamps.
   */
  inspect() {
    return this.COLLECTIONS.map(({ key, label }) => {
      const records = Db.list(key);
      const issues = records.filter((r) => !r.id || !r.createdAt).length;
      return {
        key,
        label,
        count: records.length,
        issues,
        lastUpdated: records.reduce(
          (max, r) => (r.updatedAt && r.updatedAt > max ? r.updatedAt : max),
          ""
        ),
      };
    });
  },

  totalRecords() {
    return this.inspect().reduce((sum, c) => sum + c.count, 0);
  },

  /* ---------- Export ---------- */

  /**
   * Build a full backup object of all application data.
   * @returns {object}
   */
  buildBackup() {
    const data = {};
    const counts = {};
    for (const { key } of this.COLLECTIONS) {
      const records = Db.list(key);
      data[key] = records;
      counts[key] = records.length;
    }
    data.preferences = {};
    for (const settingsKey of this.SETTINGS_KEYS) {
      const value = Storage.load(settingsKey, null);
      if (value !== null) data.preferences[settingsKey] = value;
    }
    return {
      app: this.APP_ID,
      version: this.BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      counts,
      data,
    };
  },

  /**
   * Download the backup as a timestamped JSON file.
   * @returns {{filename: string, counts: object, total: number}}
   */
  exportToFile() {
    const backup = this.buildBackup();
    const total = Object.values(backup.counts).reduce((a, b) => a + b, 0);
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-")
      .slice(0, 19);
    const filename = `proddash-backup-${stamp}.json`;
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    // Remember last backup time
    Storage.save("proddash.lastBackup", new Date().toISOString());
    return { filename, counts: backup.counts, total };
  },

  /* ---------- Import validation ---------- */

  /**
   * Validate a parsed backup object.
   * @param {any} parsed - the JSON.parse result
   * @returns {{ok: boolean, error?: string, backup?: object, preview?: object}}
   */
  validate(parsed) {
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "File is not a JSON object." };
    }
    if (parsed.app !== this.APP_ID) {
      return {
        ok: false,
        error: `Not a ProdDash backup (found app: "${parsed.app ?? "missing"}").`,
      };
    }
    if (typeof parsed.version !== "number" || parsed.version > this.BACKUP_VERSION) {
      return {
        ok: false,
        error: `Unsupported backup version (${parsed.version ?? "missing"}). This app supports v${this.BACKUP_VERSION}.`,
      };
    }
    if (!parsed.data || typeof parsed.data !== "object") {
      return { ok: false, error: "Backup is missing its data section." };
    }

    // Per-collection validation: must be arrays, records must be objects with ids
    const preview = { collections: [], unknownKeys: [], invalidRecords: 0, duplicateIdsInFile: 0 };
    for (const [key, value] of Object.entries(parsed.data)) {
      if (key === "preferences") continue; // object of settings
      if (!Array.isArray(value)) {
        return { ok: false, error: `Collection "${key}" is not an array.` };
      }
      const known = this.COLLECTIONS.some((c) => c.key === key);
      if (!known) {
        preview.unknownKeys.push(key);
        continue;
      }
      let invalid = 0;
      const ids = new Set();
      let dupInFile = 0;
      for (const rec of value) {
        if (!rec || typeof rec !== "object" || !rec.id) invalid += 1;
        else {
          if (ids.has(rec.id)) dupInFile += 1;
          ids.add(rec.id);
        }
      }
      preview.invalidRecords += invalid;
      preview.duplicateIdsInFile += dupInFile;
      preview.collections.push({
        key,
        incoming: value.length,
        existing: Db.list(key).length,
        invalid,
      });
    }
    if (preview.invalidRecords > 0) {
      return {
        ok: false,
        error: `${preview.invalidRecords} record(s) are missing an id and cannot be imported.`,
      };
    }
    return { ok: true, backup: parsed, preview };
  },

  /**
   * Parse + validate an imported file's text.
   * @param {string} text
   */
  parseBackup(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      return { ok: false, error: "File is not valid JSON." };
    }
    return this.validate(parsed);
  },

  /* ---------- Restore ---------- */

  /**
   * Restore from a validated backup.
   * @param {object} backup - validated backup object
   * @param {"merge"|"replace"} mode
   * @returns {{added: number, kept: number, replaced: boolean}}
   */
  restore(backup, mode = "merge") {
    let added = 0;
    let kept = 0;
    const replaced = mode === "replace";

    for (const { key } of this.COLLECTIONS) {
      const incoming = backup.data[key];
      if (!Array.isArray(incoming)) continue;

      if (replaced) {
        Db.setAll(key, incoming);
        added += incoming.length;
      } else {
        // Merge: keep existing, add only records whose id isn't present
        const existing = Db.list(key);
        const existingIds = new Set(existing.map((r) => r.id));
        const toAdd = incoming.filter((r) => !existingIds.has(r.id));
        // Preserve existing order, append new at the front (matches Db.create convention)
        Db.setAll(key, [...toAdd, ...existing]);
        added += toAdd.length;
        kept += incoming.length - toAdd.length;
      }
    }

    // Preferences: merge keys that don't currently exist (never clobber live settings)
    const prefs = backup.data.preferences;
    if (prefs && typeof prefs === "object") {
      for (const [settingsKey, value] of Object.entries(prefs)) {
        if (replaced || Storage.load(settingsKey, null) === null) {
          Storage.save(settingsKey, value);
        }
      }
    }

    // Notify all modules so the UI re-renders
    for (const { key } of this.COLLECTIONS) {
      State.emit(`${key}:changed`, { type: "restore" });
    }
    return { added, kept, replaced };
  },

  /* ---------- Destructive operations ---------- */

  /**
   * Clear all application data (collections + settings).
   * The caller MUST have confirmed with the user first.
   */
  clearAll() {
    for (const { key } of this.COLLECTIONS) {
      Db.setAll(key, []);
    }
    for (const settingsKey of this.SETTINGS_KEYS) {
      Storage.remove(settingsKey);
    }
    Storage.remove("proddash.lastBackup");
    for (const { key } of this.COLLECTIONS) {
      State.emit(`${key}:changed`, { type: "clear" });
    }
  },

  /**
   * Last backup timestamp, if any.
   */
  lastBackupAt() {
    return Storage.load("proddash.lastBackup", null);
  },
};
