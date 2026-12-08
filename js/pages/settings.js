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

    const lastBackup = DataManager.lastBackupAt();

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

      </div>

      <!-- ===== Data Management ===== -->
      <section class="card panel" aria-label="Data management">
        <header class="panel__header">
          <h2>Data Management</h2>
          <span class="panel__note">Last backup: <strong id="lastBackupLabel">${lastBackup ? new Date(lastBackup).toLocaleString() : "never"}</strong></span>
        </header>

        <div class="data-mgmt-grid">
          <div>
            <h4 class="project-detail__section">Your data</h4>
            <ul class="data-list" id="dataInspectList"></ul>
            <p class="panel__note" id="dataTotals" style="margin-top: var(--space-2)"></p>
          </div>

          <div>
            <h4 class="project-detail__section">Backup &amp; restore</h4>
            <div class="data-mgmt-actions">
              <button class="btn" id="exportDataBtn">Export JSON backup</button>
              <button class="btn btn--ghost" id="importDataBtn">Import backup file</button>
              <input type="file" id="importFileInput" accept="application/json,.json" hidden />
            </div>
            <p class="panel__note" style="margin-top: var(--space-3)">
              Export downloads a timestamped JSON file containing all collections and preferences.
              Import validates the file, shows a preview, and asks before touching anything.
            </p>

            <!-- Import preview dialog -->
            <div id="importPreviewRoot"></div>
          </div>
        </div>

        <h4 class="project-detail__section" style="color: var(--red)">Danger zone</h4>
        <p class="panel__note" style="margin-bottom: var(--space-3)">
          Clearing removes every record and preference from this browser. Export a backup first —
          this cannot be undone.
        </p>
        <button class="btn btn--danger" id="clearDataBtn">Clear all application data</button>
      </section>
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

    this.bindDataManagement(container);
  },

  /* ---------- Data management ---------- */

  renderDataInspection() {
    const list = document.getElementById("dataInspectList");
    if (!list) return;
    const inspect = DataManager.inspect();
    list.innerHTML = inspect
      .map(
        (c) => `
        <li class="data-list__item">
          <span>${UI.esc(c.label)}${c.issues ? ` <span class="data-issue">warning: ${c.issues} integrity issue(s)</span>` : ""}</span>
          <strong>${c.count}</strong>
        </li>`
      )
      .join("");
    const total = DataManager.totalRecords();
    const bytes = Db.bytesUsed();
    document.getElementById("dataTotals").textContent =
      `${total} records total / ${(bytes / 1024).toFixed(1)} KB used in this browser`;
  },

  bindDataManagement(container) {
    this.renderDataInspection();

    // Export
    container.querySelector("#exportDataBtn").addEventListener("click", () => {
      try {
        const result = DataManager.exportToFile();
        UI.toast(`Backup saved as ${result.filename} (${result.total} records).`, "success", 4500);
        document.getElementById("lastBackupLabel").textContent = new Date().toLocaleString();
        this.renderDataInspection();
      } catch (err) {
        UI.toast("Export failed: " + err.message, "error");
      }
    });

    // Import: open file picker
    const fileInput = container.querySelector("#importFileInput");
    container.querySelector("#importDataBtn").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
      const file = fileInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => this.showImportPreview(String(reader.result));
      reader.onerror = () => UI.toast("Could not read the file.", "error");
      reader.readAsText(file);
      fileInput.value = ""; // allow re-selecting the same file
    });

    // Clear all — explicit double confirmation
    container.querySelector("#clearDataBtn").addEventListener("click", async () => {
      const first = await UI.confirm(
        "This permanently deletes ALL data in this browser (tasks, projects, goals, habits, notes, sessions...).",
        { title: "Clear all data", confirmLabel: "Continue", danger: true }
      );
      if (!first) return;
      const second = await UI.confirm(
        "Are you absolutely sure? There is no undo. Consider exporting a backup first.",
        { title: "Final confirmation", confirmLabel: "Delete everything", danger: true }
      );
      if (!second) return;
      DataManager.clearAll();
      UI.toast("All application data cleared.", "warning", 4500);
      Router.handle(true);
    });
  },

  /**
   * Preview dialog for a validated backup file.
   */
  showImportPreview(text) {
    const result = DataManager.parseBackup(text);
    const root = document.getElementById("importPreviewRoot");
    if (!result.ok) {
      UI.toast(result.error, "error", 6000);
      return;
    }
    const backup = result.backup;
    const preview = result.preview;
    const exportedAt = backup.exportedAt ? new Date(backup.exportedAt).toLocaleString() : "unknown";
    const dupInFileNote = preview.duplicateIdsInFile
      ? `<p class="panel__note">The file contains ${preview.duplicateIdsInFile} duplicate id(s); duplicates are skipped.</p>`
      : "";

    root.innerHTML = `
      <div class="modal" style="z-index: 60">
        <div class="modal__backdrop" data-close-preview></div>
        <div class="modal__dialog card modal__dialog--wide" role="dialog" aria-modal="true" aria-label="Import preview">
          <header class="modal__header">
            <h2>Import Preview</h2>
            <button class="modal__close" data-close-preview aria-label="Close">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </header>
          <p class="panel__note" style="margin-bottom: var(--space-3)">
            Backup exported ${UI.esc(exportedAt)} / version ${backup.version}
          </p>
          <ul class="data-list">
            ${preview.collections
              .map(
                (c) => `
              <li class="data-list__item">
                <span>${UI.esc((DataManager.COLLECTIONS.find((x) => x.key === c.key) || {}).label || c.key)}</span>
                <span><strong>${c.incoming}</strong> incoming / ${c.existing} existing</span>
              </li>`
              )
              .join("")}
          </ul>
          ${preview.unknownKeys.length ? `<p class="panel__note">Skipping unknown section(s): ${UI.esc(preview.unknownKeys.join(", "))}</p>` : ""}
          ${dupInFileNote}
          <div class="import-modes">
            <label class="settings-toggle">
              <input type="radio" name="importMode" value="merge" checked />
              <span><strong>Merge</strong> — keep current data, add records not already present (recommended)</span>
            </label>
            <label class="settings-toggle">
              <input type="radio" name="importMode" value="replace" />
              <span><strong>Replace</strong> — delete current data and use the backup instead</span>
            </label>
          </div>
          <div class="modal__actions">
            <button class="btn btn--ghost" data-close-preview>Cancel</button>
            <button class="btn" id="confirmImportBtn">Import backup</button>
          </div>
        </div>
      </div>`;

    const dlg = root.querySelector(".modal");
    dlg.addEventListener("click", async (e) => {
      if (e.target.closest("[data-close-preview]")) {
        root.innerHTML = "";
        return;
      }
      if (e.target.closest("#confirmImportBtn")) {
        const mode = dlg.querySelector('input[name="importMode"]:checked').value;
        if (mode === "replace") {
          const ok = await UI.confirm(
            "Replace mode deletes ALL current records before restoring the backup.",
            { title: "Replace current data?", confirmLabel: "Replace everything", danger: true }
          );
          if (!ok) return;
        }
        const res = DataManager.restore(backup, mode);
        root.innerHTML = "";
        UI.toast(
          `Import complete — ${res.added} record(s) added${res.kept ? `, ${res.kept} duplicate(s) skipped` : ""}.`,
          "success",
          5000
        );
        this.renderDataInspection();
        const lbl = document.getElementById("lastBackupLabel");
        if (lbl && DataManager.lastBackupAt()) {
          lbl.textContent = new Date(DataManager.lastBackupAt()).toLocaleString();
        }
      }
    });
  },
};
