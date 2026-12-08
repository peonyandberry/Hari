/* ============================================
   core/router.js
   Hash-based page router.

   Pages register themselves with a route name and
   a render function. Navigation uses URL hashes
   (#/tasks) so links are shareable and the browser
   back button works. The router renders into a
   single #pageContent container and keeps the
   sidebar link states in sync.
   ============================================ */

const Router = {
  routes: {},
  current: null,

  /**
   * Register a page.
   * @param {string} name - route name, e.g. "dashboard"
   * @param {{title: string, render: Function}} def
   */
  register(name, def) {
    this.routes[name] = { title: name, render: () => {}, ...def };
  },

  /**
   * Navigate to a route (updates the URL hash).
   * @param {string} name
   */
  go(name) {
    if (this.routes[name] && `#${name}` !== location.hash) {
      location.hash = `#/${name}`;
    } else if (!this.routes[name]) {
      console.warn(`Router: unknown route "${name}"`);
    }
  },

  /**
   * Resolve the route from the current hash.
   * @returns {string} route name, defaults to "dashboard"
   */
  _routeFromHash() {
    const name = location.hash.replace(/^#\//, "").replace(/^#/, "").trim();
    return name && this.routes[name] ? name : "dashboard";
  },

  /**
   * Render the active route. Called on hashchange.
   * @param {boolean} [force=false] re-render even if the route didn't change
   */
  handle(force = false) {
    const name = this._routeFromHash();
    if (name === this.current && this._rendered && !force) return;
    const route = this.routes[name];
    const container = document.getElementById("pageContent");
    if (!route || !container) return;

    this.current = name;
    this._rendered = true;
    document.title = `${route.title} — ProdDash`;

    // Sync sidebar active state
    document.querySelectorAll("[data-route]").forEach((link) => {
      const active = link.dataset.route === name;
      link.classList.toggle("sidebar__link--active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });

    try {
      container.innerHTML = "";
      route.render(container);
    } catch (err) {
      console.error(`Router: page "${name}" failed to render`, err);
      container.innerHTML = `
        <div class="card empty-state">
          <h2>Something went wrong</h2>
          <p>This page failed to load. The error was logged to the console.</p>
          <button class="btn" onclick="location.reload()">Reload app</button>
        </div>`;
      UI.toast("Page failed to render. See console for details.", "error");
    }

    // Close the mobile drawer after navigation
    const sidebar = document.getElementById("sidebar");
    if (sidebar) sidebar.classList.remove("sidebar--open");
    window.scrollTo(0, 0);
  },

  /**
   * Start listening. Renders the current route once.
   */
  start() {
    window.addEventListener("hashchange", () => this.handle());
    if (!location.hash) location.replace("#/dashboard");
    this.handle();
  },
};
