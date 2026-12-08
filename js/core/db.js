/* ============================================
   core/db.js
   Data-service abstraction layer.

   All modules read/write their data ONLY through
   this service — never directly through LocalStorage.
   Today the service is backed by LocalStorage via
   storage.js; later a cloud adapter (Firebase /
   Supabase) can replace the implementation behind
   the same API without touching UI code.

   Design notes:
   - Collections are plain arrays of records.
   - Every record gets an id + createdAt/updatedAt
     timestamps automatically.
   - All operations are synchronous (LocalStorage
     is sync). The API is deliberately shaped like
     typical async data services so a future cloud
     adapter can return Promises with minimal churn.
   ============================================ */

const Db = {
  _namespace: "proddash",

  _key(collection) {
    return `${this._namespace}.${collection}`;
  },

  _now() {
    return new Date().toISOString();
  },

  _uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    // Fallback for older browsers / non-secure contexts
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  },

  /**
   * Read every record in a collection.
   * Corrupted payloads are quarantined, not thrown,
   * so one bad collection can't break the app.
   * @param {string} collection - e.g. "tasks"
   * @returns {Array<object>}
   */
  list(collection) {
    const raw = Storage.load(this._key(collection), []);
    if (!Array.isArray(raw)) {
      console.warn(`Db: stored "${collection}" is not an array — quarantining.`);
      const backupKey = `${this._namespace}.corrupted.${collection}`;
      Storage.save(backupKey, raw);
      Storage.save(this._key(collection), []);
      UI.toast(`Stored "${collection}" data was corrupted and has been reset. A backup was kept.`, "warning");
      return [];
    }
    return raw;
  },

  /**
   * Find one record by id.
   * @param {string} collection
   * @param {string} id
   * @returns {object|null}
   */
  get(collection, id) {
    return this.list(collection).find((r) => r.id === id) || null;
  },

  /**
   * Create a record. Injects id + timestamps.
   * @param {string} collection
   * @param {object} data - fields for the new record
   * @returns {object} the stored record
   */
  create(collection, data) {
    const records = this.list(collection);
    const record = {
      id: this._uid(),
      createdAt: this._now(),
      updatedAt: this._now(),
      ...data,
    };
    records.unshift(record);
    Storage.save(this._key(collection), records);
    State.emit(`${collection}:changed`, { type: "create", record });
    return record;
  },

  /**
   * Update a record (partial patch).
   * @param {string} collection
   * @param {string} id
   * @param {object} changes
   * @returns {object|null} the updated record
   */
  update(collection, id, changes) {
    const records = this.list(collection);
    const index = records.findIndex((r) => r.id === id);
    if (index === -1) return null;
    records[index] = { ...records[index], ...changes, updatedAt: this._now() };
    Storage.save(this._key(collection), records);
    State.emit(`${collection}:changed`, { type: "update", record: records[index] });
    return records[index];
  },

  /**
   * Delete a record by id.
   * @param {string} collection
   * @param {string} id
   * @returns {boolean} true if a record was removed
   */
  remove(collection, id) {
    const records = this.list(collection);
    const next = records.filter((r) => r.id !== id);
    if (next.length === records.length) return false;
    Storage.save(this._key(collection), next);
    State.emit(`${collection}:changed`, { type: "delete", id });
    return true;
  },

  /**
   * Replace a whole collection (used by import/backup restore).
   * @param {string} collection
   * @param {Array<object>} records - must be an array
   */
  setAll(collection, records) {
    if (!Array.isArray(records)) {
      throw new Error(`Db.setAll: "${collection}" expects an array`);
    }
    Storage.save(this._key(collection), records);
    State.emit(`${collection}:changed`, { type: "replaceAll" });
  },

  /**
   * Collection names + record counts (used by storage info UI).
   * @returns {Array<{name: string, count: number}>}
   */
  collections() {
    const names = new Set();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith(`${this._namespace}.`) && !key.startsWith(`${this._namespace}.corrupted.`)) {
        const name = key.slice(this._namespace.length + 1);
        if (Array.isArray(Storage.load(key, null))) names.add(name);
      }
    }
    return [...names].map((name) => ({ name, count: this.list(name).length }));
  },

  /**
   * Bytes used by the app namespace (approximate, like storage UIs do).
   * @returns {number}
   */
  bytesUsed() {
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith(`${this._namespace}.`)) {
        total += key.length + (localStorage.getItem(key) || "").length;
      }
    }
    return total * 2; // UTF-16 ≈ 2 bytes/char
  },
};
