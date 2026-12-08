/* ============================================
   pages/assistant.js
   AI Productivity Assistant page.

   Conversational interface over the real app data.
   Every response is labeled with its source:
   - "local analysis"  → rule-based, no AI API
   - "remote AI"       → user-configured backend
   - "local fallback"  → remote failed, local used
   Recommendation cards support approval workflows:
   - daily plan → "Apply to Planner" (user picks)
   - task breakdown → edit subtasks → create them
   ============================================ */

const AssistantPage = {
  title: "AI Assistant",

  render(container) {
    container.innerHTML = `
      <div class="page-heading">
        <div>
          <h1>AI Assistant</h1>
          <p class="page-heading__subtitle">
            Rule-based recommendations computed from your real data.
            <span class="ai-source-pill" id="aiModePill">Local analysis mode — no AI API connected</span>
          </p>
        </div>
      </div>

      <div class="grid-2">
        <!-- Chat column -->
        <section class="card panel assistant-panel" aria-label="AI assistant chat">
          <div class="assistant-chat" id="assistantChat" aria-live="polite">
            <div class="chat-msg chat-msg--ai">
              <span class="chat-msg__avatar">AI</span>
              <div class="chat-msg__bubble">
                Hi! I analyze your real dashboard data locally — no AI API is connected, and I'll never
                pretend otherwise. Ask me to <strong>prioritize tasks</strong>, <strong>plan your day</strong>,
                <strong>break down a big task</strong>, <strong>check deadlines</strong>, <strong>summarize
                productivity</strong>, <strong>review goals</strong> or <strong>analyze workload</strong>.
              </div>
            </div>
          </div>

          <div class="assistant-prompts" id="assistantPrompts" aria-label="Suggested prompts">
            ${AiService.SUGGESTED_PROMPTS.map((p) => `<button class="prompt-chip" data-prompt="${UI.esc(p)}">${UI.esc(p)}</button>`).join("")}
          </div>

          <form class="assistant-input" id="assistantForm">
            <input type="text" id="assistantInput" placeholder="Ask about your tasks, schedule, goals…" maxlength="200" aria-label="Message the assistant" />
            <button type="submit" class="btn" id="assistantSend">Send</button>
          </form>
        </section>

        <!-- Recommendation cards column -->
        <div class="dash-col" id="assistantCards">
          <section class="card panel" aria-label="Daily plan recommendations">
            <header class="panel__header">
              <h2>Daily Plan</h2>
              <button class="panel__link panel__link--btn" data-ask="Plan my day for me">Analyze</button>
            </header>
            <div id="planCards"><p class="task-list__empty">Run "Plan my day" to see proposed focus blocks.</p></div>
          </section>

          <section class="card panel" aria-label="Task breakdown recommendations">
            <header class="panel__header">
              <h2>Task Breakdown</h2>
              <button class="panel__link panel__link--btn" data-ask="Break down a big task">Analyze</button>
            </header>
            <div id="breakdownCards"><p class="task-list__empty">Run "Break down a big task" to see suggestions.</p></div>
          </section>
        </div>
      </div>
    `;

    // Suggested prompts
    container.querySelectorAll(".prompt-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const input = document.getElementById("assistantInput");
        input.value = chip.dataset.prompt;
        document.getElementById("assistantForm").requestSubmit();
      });
    });

    // Quick analyze buttons on cards
    container.querySelectorAll("[data-ask]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const input = document.getElementById("assistantInput");
        input.value = btn.dataset.ask;
        document.getElementById("assistantForm").requestSubmit();
      });
    });

    // Chat form
    container.querySelector("#assistantForm").addEventListener("submit", (e) => this.onAsk(e));

    this._busy = false;
  },

  /* ---------- Chat ---------- */
  addMessage(kind, html) {
    const chat = document.getElementById("assistantChat");
    const el = document.createElement("div");
    el.className = `chat-msg chat-msg--${kind}`;
    el.innerHTML =
      kind === "ai"
        ? `<span class="chat-msg__avatar">AI</span><div class="chat-msg__bubble">${html}</div>`
        : `<div class="chat-msg__bubble chat-msg__bubble--user">${UI.esc(html)}</div>`;
    chat.appendChild(el);
    chat.scrollTop = chat.scrollHeight;
    return el;
  },

  async onAsk(e) {
    e.preventDefault();
    if (this._busy) return;
    const input = document.getElementById("assistantInput");
    const message = input.value.trim();
    if (!message) return;
    input.value = "";
    this.addMessage("user", message);

    // Loading state
    this._busy = true;
    const loadingEl = this.addMessage(
      "ai",
      `<span class="chat-loading"><span></span><span></span><span></span></span>`
    );
    try {
      const result = await AiService.ask(message);
      loadingEl.remove();
      this.renderReply(result, message);
    } catch (err) {
      loadingEl.remove();
      this.addMessage(
        "ai",
        `Something went wrong while analyzing: ${UI.esc(err.message)}. Your data is unaffected.`
      );
    } finally {
      this._busy = false;
    }
  },

  renderReply(result, originalMessage) {
    const sourceLabel =
      result.source === "remote" ? "remote AI" :
      result.source === "local-fallback" ? "local fallback (remote failed)" :
      "local analysis";

    const html = `
      ${UI.esc(result.reply).replace(/\n/g, "<br>")}
      <span class="chat-source" title="Every response is computed from your real data">${sourceLabel}</span>`;
    this.addMessage("ai", html);

    // Card updates based on what was asked
    if (result.plan) this.renderPlanCards(result.plan);
    if (result.breakdown) this.renderBreakdownCards(result.breakdown);
  },

  /* ---------- Daily plan cards (approval workflow) ---------- */
  renderPlanCards(plan) {
    const root = document.getElementById("planCards");
    if (!root) return;
    const today = Planner.dayKey();
    if (plan.conflicts.length) {
      root.innerHTML = `
        <div class="rec-card rec-card--warn">
          <strong>${plan.conflicts.length} scheduling conflict(s)</strong>
          ${plan.conflicts.map((c) => `<p>${UI.esc(c)}</p>`).join("")}
        </div>`;
      return;
    }
    if (!plan.proposals.length) {
      root.innerHTML = `<p class="task-list__empty">${plan.existing.length ? "Day is full — no free 09:00–17:00 slots." : "No pending tasks to schedule."}</p>`;
      return;
    }
    root.innerHTML = plan.proposals
      .map(
        (p, i) => `
        <div class="rec-card" data-idx="${i}">
          <div class="rec-card__time">${p.start}–${p.end}</div>
          <div class="rec-card__body">
            <strong>${UI.esc(p.task.title)}</strong>
            <span class="rec-card__meta">${UI.esc(p.task.priority)} priority${p.task.due ? ` · due ${UI.esc(formatDate(p.task.due))}` : ""}</span>
          </div>
          <label class="rec-card__check"><input type="checkbox" checked /> add</label>
        </div>`
      )
      .join("") + `
      <button class="btn btn--ghost" id="applyPlanBtn" style="width:100%;margin-top:var(--space-2)">
        Apply selected to today's planner
      </button>`;

    root.querySelector("#applyPlanBtn").addEventListener("click", () => {
      const selected = [...root.querySelectorAll(".rec-card input:checked")].map(
        (cb) => plan.proposals[parseInt(cb.closest(".rec-card").dataset.idx, 10)]
      );
      if (!selected.length) {
        UI.toast("Nothing selected.", "warning");
        return;
      }
      let added = 0;
      selected.forEach((p) => {
        try {
          Planner.add({
            title: `Focus: ${p.task.title}`,
            date: today,
            start: p.start,
            end: p.end,
            category: "Focus",
            taskId: p.task.id,
          });
          added += 1;
        } catch (err) {
          UI.toast(`Skipped ${p.start}: ${err.message}`, "warning");
        }
      });
      UI.toast(`${added} focus block(s) added to today's planner.`, "success");
      this.renderPlanCards({ ...plan, proposals: [] }); // clear applied proposals
    });
  },

  /* ---------- Breakdown cards (approval workflow) ---------- */
  renderBreakdownCards(candidates) {
    const root = document.getElementById("breakdownCards");
    if (!root) return;
    if (!candidates.length) {
      root.innerHTML = `<p class="task-list__empty">No big tasks detected right now.</p>`;
      return;
    }
    root.innerHTML = candidates
      .map((c, i) => {
        const subs = AiService.generateSubtasks(c.task);
        return `
        <div class="rec-card rec-card--wide" data-idx="${i}">
          <div class="rec-card__body">
            <strong>${UI.esc(c.task.title)}</strong>
            <div class="breakdown-edit">
              ${subs.map((s, j) => `<input type="text" value="${UI.esc(s)}" data-sub-idx="${j}" aria-label="Subtask ${j + 1} for ${UI.esc(c.task.title)}" />`).join("")}
            </div>
          </div>
          <button class="btn btn--ghost" data-create-subs="${c.task.id}">Create subtasks</button>
        </div>`;
      })
      .join("");

    root.querySelectorAll("[data-create-subs]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const taskId = btn.dataset.createSubs;
        const parent = Tasks.getById(taskId);
        const card = btn.closest(".rec-card");
        const subTexts = [...card.querySelectorAll("[data-sub-idx]")]
          .map((inp) => inp.value.trim())
          .filter(Boolean);
        if (!subTexts.length) {
          UI.toast("No subtasks to create.", "warning");
          return;
        }
        const ok = await UI.confirm(
          `Create ${subTexts.length} subtask(s) under "${parent.title}"?`,
          { title: "Create subtasks", confirmLabel: "Create" }
        );
        if (!ok) return;
        let created = 0;
        subTexts.forEach((sub) => {
          try {
            Tasks.add({
              title: sub.slice(0, 120),
              description: `Subtask of: ${parent.title}`,
              category: parent.category,
              priority: parent.priority,
              status: "todo",
              due: parent.due,
              projectId: parent.projectId,
            });
            created += 1;
          } catch (err) {
            UI.toast(err.message, "error");
          }
        });
        UI.toast(`${created} subtask(s) created in Task Management.`, "success");
        card.remove();
        if (!root.querySelectorAll(".rec-card").length) {
          root.innerHTML = `<p class="task-list__empty">All breakdowns handled.</p>`;
        }
      });
    });
  },
};
