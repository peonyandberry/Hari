/* ============================================
   core/ui.js
   Shared UI toolkit: toasts, confirm dialogs,
   empty states, HTML escaping, and icons.

   Icons: uses Lucide (loaded via CDN in
   index.html). Falls back to a plain dot if the
   library is unavailable so layouts never break.
   ============================================ */

const UI = {
  /* ---------- Safety ---------- */

  /**
   * Escape user-generated text before inserting into HTML.
   * @param {string} text
   * @returns {string}
   */
  esc(text) {
    const div = document.createElement("div");
    div.textContent = String(text ?? "");
    return div.innerHTML;
  },

  /* ---------- Icons ---------- */

  /**
   * Render a Lucide icon.
   * Note: lucide.icons uses PascalCase keys, but createIcons() converts
   * the kebab-case data-lucide attribute itself — so we always emit the
   * element when the library is present and let it resolve the name.
   * @param {string} name - lucide icon name, e.g. "inbox"
   * @param {number} [size=18]
   * @returns {string} HTML string
   */
  icon(name, size = 18) {
    if (window.lucide) {
      return `<i data-lucide="${name}" style="width:${size}px;height:${size}px"></i>`;
    }
    return `<span aria-hidden="true" style="display:inline-block;width:${size}px;height:${size}px;background:currentColor;border-radius:2px;opacity:.5"></span>`;
  },

  /**
   * Scan the DOM for [data-lucide] elements and render them.
   * Call after injecting HTML that contains UI.icon() output.
   */
  refreshIcons() {
    if (window.lucide && typeof lucide.createIcons === "function") {
      lucide.createIcons();
    }
  },

  /* ---------- Toast notifications ---------- */

  _toastContainer: null,

  _ensureToasts() {
    if (this._toastContainer) return this._toastContainer;
    const container = document.createElement("div");
    container.className = "toast-container";
    container.setAttribute("role", "status");
    container.setAttribute("aria-live", "polite");
    document.body.appendChild(container);
    this._toastContainer = container;
    return container;
  },

  /**
   * Show a toast notification.
   * @param {string} message
   * @param {"success"|"error"|"warning"|"info"} [type="info"]
   * @param {number} [duration=3200] ms before auto-dismiss
   */
  toast(message, type = "info", duration = 3200) {
    const container = this._ensureToasts();
    const icons = { success: "check-circle-2", error: "alert-circle", warning: "alert-triangle", info: "info" };
    const el = document.createElement("div");
    el.className = `toast toast--${type}`;
    el.innerHTML = `
      <span class="toast__icon">${this.icon(icons[type] || "info", 16)}</span>
      <span class="toast__msg">${this.esc(message)}</span>
      <button class="toast__close" aria-label="Dismiss">×</button>`;
    el.querySelector(".toast__close").addEventListener("click", () => el.remove());
    container.appendChild(el);
    this.refreshIcons();
    if (duration > 0) setTimeout(() => el.remove(), duration);
  },

  /* ---------- Confirm dialog ---------- */

  /**
   * Promise-based confirmation dialog (styled, non-blocking).
   * @param {string} message
   * @param {{title?: string, confirmLabel?: string, danger?: boolean}} [options]
   * @returns {Promise<boolean>} true if confirmed
   */
  confirm(message, options = {}) {
    const { title = "Are you sure?", confirmLabel = "Confirm", danger = false } = options;
    return new Promise((resolve) => {
      const overlay = document.createElement("div");
      overlay.className = "modal";
      overlay.innerHTML = `
        <div class="modal__backdrop" data-cancel></div>
        <div class="modal__dialog card confirm-dialog" role="alertdialog" aria-modal="true" aria-label="${this.esc(title)}">
          <header class="modal__header">
            <h2>${this.esc(title)}</h2>
          </header>
          <p class="confirm-dialog__msg">${this.esc(message)}</p>
          <div class="modal__actions">
            <button type="button" class="btn btn--ghost" data-cancel>Cancel</button>
            <button type="button" class="btn ${danger ? "btn--danger" : ""}" data-ok>${this.esc(confirmLabel)}</button>
          </div>
        </div>`;
      const close = (result) => {
        overlay.remove();
        document.removeEventListener("keydown", onKey);
        resolve(result);
      };
      const onKey = (e) => {
        if (e.key === "Escape") close(false);
      };
      overlay.addEventListener("click", (e) => {
        if (e.target.closest("[data-ok]")) close(true);
        if (e.target.closest("[data-cancel]") || e.target === overlay.querySelector(".modal__backdrop")) close(false);
      });
      document.addEventListener("keydown", onKey);
      document.body.appendChild(overlay);
      overlay.querySelector("[data-ok]").focus();
    });
  },

  /* ---------- Empty & loading states ---------- */

  /**
   * Empty-state block with optional action button.
   * @param {{title: string, message?: string, icon?: string, actionLabel?: string, onAction?: Function}} opts
   * @returns {HTMLElement}
   */
  emptyState(opts) {
    const el = document.createElement("div");
    el.className = "card empty-state";
    el.innerHTML = `
      <div class="empty-state__icon">${this.icon(opts.icon || "inbox", 28)}</div>
      <h2>${this.esc(opts.title)}</h2>
      ${opts.message ? `<p>${this.esc(opts.message)}</p>` : ""}
      ${opts.actionLabel ? `<button class="btn">${this.esc(opts.actionLabel)}</button>` : ""}`;
    if (opts.onAction && opts.actionLabel) {
      el.querySelector("button").addEventListener("click", opts.onAction);
    }
    this.refreshIcons();
    return el;
  },

  /**
   * Skeleton loading placeholder (for future async data sources).
   * @param {number} [rows=3]
   * @returns {HTMLElement}
   */
  loading(rows = 3) {
    const el = document.createElement("div");
    el.className = "card loading-state";
    el.innerHTML = Array.from({ length: rows })
      .map(() => `<div class="skeleton"></div>`)
      .join("");
    return el;
  },
};
