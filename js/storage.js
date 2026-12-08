/* ============================================
   storage.js
   Small helper module for reading/writing to
   LocalStorage. All persistence goes through
   this file so the rest of the app stays simple.
   ============================================ */

const Storage = {
  /**
   * Save data under a key.
   * @param {string} key
   * @param {any} value - any JSON-serializable value
   */
  save(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  },

  /**
   * Load data for a key.
   * @param {string} key
   * @param {any} fallback - returned when nothing is stored
   * @returns {any}
   */
  load(key, fallback = null) {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw);
    } catch (err) {
      console.warn(`Could not parse stored data for "${key}"`, err);
      return fallback;
    }
  },

  /**
   * Remove data for a key.
   * @param {string} key
   */
  remove(key) {
    localStorage.removeItem(key);
  },
};
