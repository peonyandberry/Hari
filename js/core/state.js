/* ============================================
   core/state.js
   Centralized application state bus.
   Modules publish data-change events here and
   any UI piece can subscribe. Keeps pages in
   sync without direct coupling.
   ============================================ */

const State = {
  _listeners: {},

  /**
   * Subscribe to an event.
   * @param {string} event - e.g. "tasks:changed"
   * @param {Function} handler - receives the event payload
   * @returns {Function} unsubscribe function
   */
  on(event, handler) {
    (this._listeners[event] = this._listeners[event] || []).push(handler);
    return () => this.off(event, handler);
  },

  off(event, handler) {
    const list = this._listeners[event];
    if (!list) return;
    const index = list.indexOf(handler);
    if (index !== -1) list.splice(index, 1);
  },

  /**
   * Publish an event to all subscribers.
   * Handler errors are caught and reported via UI.toast
   * so one bad subscriber can't break the rest.
   * @param {string} event
   * @param {any} [payload]
   */
  emit(event, payload) {
    const list = this._listeners[event] || [];
    for (const handler of [...list]) {
      try {
        handler(payload);
      } catch (err) {
        console.error(`State listener for "${event}" failed`, err);
        if (typeof UI !== "undefined") {
          UI.toast("A UI update failed. See console for details.", "error");
        }
      }
    }
  },
};
