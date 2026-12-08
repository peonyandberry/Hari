/* ============================================
   pages/settings.js
   Settings page: reminder preferences, browser
   notification permission status, data overview.
   ============================================ */

const SettingsPage = {
  title: "Settings",

  render(container) {
    const prefs = Reminders.getPrefs();
    const perm = Reminders.pushPermission();
    const permLabel =
      perm === "granted" ? "Granted" :
      perm === "denied" ? "Denied" :
      perm === "unsupported" ? "Not supported in this browser" : "Not requested";

    const collections = Db.collections();
    const bytes = Db.bytesUsed();

    container.innerHTML = `
      <div class="page-heading">
        <div>
          <h1>Settings</h1>
          <p class="page-heading__subtitle">Preferences and data overview.</p>
        </div>
      </div>

      <div class="grid-2">
        <section class="card panel" aria-label="Reminder preferences">
          <header class="panel__header">
            <h2>Reminder Preferences</h2>
          </header>
          <p class="panel__note" style="margin-bottom: var(--space-4)">
            Controls which events appear in the in-app notification center.
          </p>
          <label class="settings-toggle">
            <input type="checkbox" id="prefTasks" ${prefs.tasks ? "checked" : ""} />
            <span>Task deadlines &amp; overdue alerts</span>
          </label>
          <label class="settings-toggle">
            <input type="checkbox" id="prefProjects" ${prefs.projects ? "checked" : ""} />
            <span>Project deadline reminders</span>
          </label>
          <label class="settings-toggle">
            <input type="checkbox" id="prefGoals" ${prefs.goals ? "checked" : ""} />
            <span>Goal deadline reminders</span>
          </label>
          <label class="settings-toggle">
            <input type="checkbox" id="prefActivities" ${prefs.activities ? "checked" : ""} />
            <span>Today's planner activities</span>
          </label>

          <h4 class="project-detail__section">Browser notifications</h4>
          <p class="panel__note" style="margin-bottom: var(--space-3)">
            In-app reminders always work. Browser push notifications are optional and depend on
            your browser's permission — current status: <strong>${permLabel}</strong>.
          </p>
          <label class="settings-toggle">
            <input type="checkbox" id="prefBrowser" ${prefs.browserPush ? "checked" : ""} ${perm === "granted" ? "" : "disabled"} />
            <span>Also show browser push notifications</span>
          </label>
          ${perm !== "granted" && perm !== "denied" ? '<button class="btn btn--ghost" id="requestPermBtn" style="margin-top: var(--space-2)">Enable browser notifications</button>' : ""}
          ${perm === "denied" ? '<p class="panel__note">Permission was denied — enable it in your browser settings if you change your mind.</p>' : ""}
        </section>

        <section class="card panel" aria-label="Data overview">
          <header class="panel__header">
            <h2>Data Overview</h2>
          </header>
          <ul class="data-list">
            ${collections.map((c) => `<li class="data-list__item"><span>${UI.esc(c.name)}</span><strong>${c.count}</strong></li>`).join("")}
            <li class="data-list__item"><span>Storage used</span><strong>${(bytes / 1024).toFixed(1)} KB</strong></li>
          </ul>
          <p class="panel__note" style="margin-top: var(--space-4)">
            Data lives in your browser's LocalStorage. JSON export/import arrives with the
            Data Management module.
          </p>
        </section>
      </div>
    `;

    // Preference handlers
    const save = () => {
      Reminders.savePrefs({
        tasks: document.getElementById("prefTasks").checked,
        projects: document.getElementById("prefProjects").checked,
        goals: document.getElementById("prefGoals").checked,
        activities: document.getElementById("prefActivities").checked,
        browserPush: document.getElementById("prefBrowser").checked,
      });
      UI.toast("Preferences saved.", "success", 1800);
      renderNotifMenu();
    };
    ["prefTasks", "prefProjects", "prefGoals", "prefActivities", "prefBrowser"].forEach((id) => {
      container.querySelector(`#${id}`).addEventListener("change", save);
    });
    const permBtn = container.querySelector("#requestPermBtn");
    if (permBtn) {
      permBtn.addEventListener("click", async () => {
        const result = await Reminders.requestPermission();
        if (result === "granted") {
          UI.toast("Browser notifications enabled.", "success");
          Router.handle(true);
        } else if (result === "denied") {
          UI.toast("Permission denied — browser notifications stay off.", "warning");
        } else {
          UI.toast("Browser notifications not available.", "warning");
        }
      });
    }
  },
};
