/* ============================================
   aiService.js
   AI Productivity Assistant service layer.

   IMPORTANT — transparency:
   - Currently runs in LOCAL RECOMMENDATION MODE:
     every response is produced by deterministic
     rule-based analyzers over the app's real
     LocalStorage data. No AI API is connected and
     nothing here pretends to be one. Responses are
     labeled "local analysis" in the UI.
   - A remote provider CAN be plugged in later:
     configure AiService.remote = { endpoint, headers }
     at runtime (e.g. fetched from user settings).
     Never hardcode API keys — the endpoint config is
     expected to come from a user-provided backend,
     not from this bundle. When .remote is set, ask()
     tries it first and transparently falls back to
     local analysis on any failure.

   All analyzers read live data through the module
   services (Tasks, Projects, Goals, Planner, Focus,
   Habits) — nothing is cached or fabricated.
   ============================================ */

const AiService = {
  /**
   * Optional remote provider config. Leave null for local mode.
   * Shape: { endpoint: "https://your-backend/ai", headers: {...} }
   * The backend is expected to accept { messages } and reply
   * { reply: "text" }. Keys belong on YOUR backend, never here.
   */
  remote: null,

  /** Suggested prompts shown in the assistant UI */
  SUGGESTED_PROMPTS: [
    "What should I do first today?",
    "Plan my day for me",
    "Break down a big task",
    "Which deadlines need attention?",
    "Summarize my productivity",
    "How are my goals going?",
    "Is my workload balanced?",
  ],

  /**
   * Main entry. Returns { reply, source, actions? }.
   * @param {string} message
   */
  async ask(message) {
    const text = (message || "").toLowerCase().trim();
    if (!text) {
      return { reply: "Ask me anything about your tasks, schedule, goals or workload.", source: "local" };
    }

    // Remote attempt (only if configured) — transparent fallback
    if (this.remote && this.remote.endpoint) {
      try {
        const res = await fetch(this.remote.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(this.remote.headers || {}) },
          body: JSON.stringify({
            messages: [{ role: "user", content: message }],
            context: this._contextSnapshot(),
          }),
        });
        if (!res.ok) throw new Error(`API responded ${res.status}`);
        const json = await res.json();
        if (json && json.reply) {
          return { reply: json.reply, source: "remote" };
        }
        throw new Error("Malformed API response");
      } catch (err) {
        // fall through to local analysis, and be honest about it
        const local = this._route(text);
        return {
          reply: `Remote AI call failed (${err.message}). Here's a local analysis instead:\n\n${local.reply}`,
          source: "local-fallback",
        };
      }
    }

    return this._route(text);
  },

  /** Intent routing for local mode */
  _route(text) {
    const has = (...words) => words.some((w) => text.includes(w));

    if (has("priorit", "first", "do first", "what should i do")) {
      return { reply: this.analyzePriorities(), source: "local" };
    }
    if (has("plan my day", "daily plan", "schedule", "plan today")) {
      return { reply: this.analyzeDailyPlan(), source: "local", plan: this.buildDailyPlan() };
    }
    if (has("break down", "breakdown", "subtask", "split")) {
      return { reply: this.analyzeBreakdown(), source: "local", breakdown: this.suggestBreakdown() };
    }
    if (has("deadline", "overdue", "due", "approaching")) {
      return { reply: this.analyzeDeadlines(), source: "local" };
    }
    if (has("summar", "productivity", "progress", "how am i doing")) {
      return { reply: this.analyzeProductivity(), source: "local" };
    }
    if (has("goal", "goals")) {
      return { reply: this.analyzeGoals(), source: "local" };
    }
    if (has("workload", "balance", "overloaded", "overwhelm")) {
      return { reply: this.analyzeWorkload(), source: "local" };
    }
    if (has("hello", "hi ", "hey", "help", "what can you")) {
      return {
        reply:
          "Hi! I analyze your real dashboard data and give local rule-based recommendations (no AI API is connected). I can help with:\n" +
          "• Prioritizing pending tasks\n• Planning your day\n• Breaking down big tasks\n• Deadline analysis\n• Productivity summaries\n• Goal progress\n• Workload balance",
        source: "local",
      };
    }
    // Fallback: give the most useful default (priorities)
    return {
      reply:
        "I didn't match a specific analysis, so here's your current priority picture. You can ask me to \"plan my day\", \"break down a big task\", \"analyze deadlines\", \"summarize my productivity\", \"check my goals\" or \"analyze my workload\".\n\n" +
        this.analyzePriorities(),
      source: "local",
    };
  },

  /* =========================================================
     Analyzer 1: Task prioritization
     Score = priority weight + deadline urgency + age.
     ========================================================= */
  analyzePriorities() {
    const pending = Tasks.getAll().filter((t) => t.status !== "done");
    if (pending.length === 0) {
      return "🎉 No pending tasks — everything is done. Consider planning ahead or taking a real break.";
    }
    const rank = { Urgent: 40, High: 25, Medium: 12, Low: 0 };
    const today = Planner.dayKey();
    const scored = pending
      .map((t) => {
        let score = rank[t.priority] ?? 0;
        let reason = `${t.priority} priority`;
        if (t.due) {
          const days = Math.round((new Date(t.due + "T00:00:00") - new Date(today + "T00:00:00")) / 86400000);
          if (days < 0) {
            score += 50 + Math.min(20, -days * 2);
            reason = `OVERDUE by ${-days} day(s), ${reason}`;
          } else if (days === 0) {
            score += 35;
            reason = `due today, ${reason}`;
          } else if (days === 1) {
            score += 25;
            reason = `due tomorrow, ${reason}`;
          } else if (days <= 3) {
            score += 15;
            reason = `due in ${days} days, ${reason}`;
          } else {
            reason = `due ${formatDate(t.due)}, ${reason}`;
          }
        } else {
          score += 5;
          reason = `no due date, ${reason}`;
        }
        if (t.status === "in-progress") {
          score += 10;
          reason += `, already in progress`;
        }
        const project = t.projectId ? Projects.getById(t.projectId) : null;
        return { task: t, score, reason, project };
      })
      .sort((a, b) => b.score - a.score);

    const top = scored.slice(0, 5);
    let out = `You have ${pending.length} pending task(s). Recommended order:\n`;
    top.forEach((s, i) => {
      out += `\n${i + 1}. ${s.task.title}\n   → ${s.reason}${s.project ? ` · project: ${s.project.name}` : ""}`;
    });
    if (scored.length > top.length) {
      out += `\n\n(+${scored.length - top.length} more — start with these five and re-ask when done.)`;
    }
    out += `\n\nTip: complete tasks in this order and mark them done as you go — I re-evaluate from your live data.`;
    return out;
  },

  /* =========================================================
     Analyzer 2: Smart daily planner
     Proposes a time-blocked schedule around existing
     activities; flags conflicts (overlaps).
     ========================================================= */
  buildDailyPlan() {
    const today = Planner.dayKey();
    const existing = Planner.forDay(today);
    const pending = Tasks.getAll()
      .filter((t) => t.status !== "done")
      .sort((a, b) => {
        const rank = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
        const dueA = a.due || "9999";
        const dueB = b.due || "9999";
        return (rank[a.priority] - rank[b.priority]) || dueA.localeCompare(dueB);
      });

    // Detect conflicts in existing schedule
    const conflicts = [];
    for (let i = 0; i < existing.length; i++) {
      for (let j = i + 1; j < existing.length; j++) {
        const a = existing[i];
        const b = existing[j];
        if (a.start && a.end && b.start && b.end && a.start < b.end && b.start < a.end) {
          conflicts.push(`"${a.title}" overlaps "${b.title}" (${a.start}–${a.end} vs ${b.start}–${b.end})`);
        }
      }
    }

    // Propose blocks 09:00–17:00 in 60-min chunks, skipping taken slots
    const taken = existing
      .filter((ev) => ev.start && ev.end)
      .map((ev) => [parseInt(ev.start, 10), parseInt(ev.end, 10)]);
    const proposals = [];
    let hour = 9;
    let idx = 0;
    while (hour < 17 && idx < Math.min(pending.length, 4)) {
      const overlaps = taken.some(([s, e]) => hour < e && hour + 1 > s);
      if (!overlaps) {
        proposals.push({
          start: `${String(hour).padStart(2, "0")}:00`,
          end: `${String(hour + 1).padStart(2, "0")}:00`,
          task: pending[idx],
        });
        idx += 1;
      }
      hour += 1;
    }
    return { conflicts, proposals, existing, remaining: pending.length - idx };
  },

  analyzeDailyPlan() {
    const { conflicts, proposals, existing, remaining } = this.buildDailyPlan();
    let out = "";
    if (existing.length === 0) {
      out += "You have no activities scheduled for today yet.\n";
    } else {
      out += `Today's existing schedule (${existing.length} activities):\n`;
      existing.forEach((ev) => {
        out += `• ${ev.start ? ev.start + (ev.end ? "–" + ev.end : "") : "anytime"} — ${ev.title}${ev.done ? " ✓" : ""}\n`;
      });
    }
    if (conflicts.length) {
      out += `\n⚠ Scheduling conflicts detected:\n${conflicts.map((c) => "• " + c).join("\n")}\n`;
    } else if (existing.length > 1) {
      out += `\n✓ No overlaps in your current schedule.\n`;
    }
    if (proposals.length) {
      out += `\nSuggested focus blocks (from your pending tasks, highest priority first):\n`;
      proposals.forEach((p) => {
        out += `• ${p.start}–${p.end}: work on "${p.task.title}" (${p.task.priority})\n`;
      });
      out += `\nReview these above and apply the ones you like — they're added as planner activities only when you approve.`;
    } else if (remaining > 0) {
      out += `\nYour day is already fully booked 09:00–17:00. ${remaining} pending task(s) didn't fit — consider a shorter block or moving something.`;
    } else {
      out += `\nNo pending tasks to schedule — your list is clear.`;
    }
    return out;
  },

  /* =========================================================
     Analyzer 3: Task breakdown
     Finds long/complex tasks and proposes subtasks.
     ========================================================= */
  suggestBreakdown() {
    // Candidates: pending tasks with long titles, descriptions, or project links
    const candidates = Tasks.getAll()
      .filter((t) => t.status !== "done")
      .map((t) => {
        let score = 0;
        if (t.description && t.description.length > 60) score += 2;
        if (t.title.split(/\s+/).length >= 5) score += 1;
        if (t.projectId) score += 1;
        if (t.priority === "Urgent" || t.priority === "High") score += 1;
        return { task: t, score };
      })
      .filter((c) => c.score >= 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    return candidates;
  },

  /**
   * Rule-based subtask templates by keyword matching on the title.
   * Deterministic and editable by the user before applying.
   */
  generateSubtasks(task) {
    const title = task.title.toLowerCase();
    const t = task.title;
    const subs = [];
    if (has(title, "design", "mockup", "layout")) {
      subs.push(`Collect references and inspiration for "${t}"`, `Sketch wireframe(s)`, `Build the first draft`, `Review and refine`);
    } else if (has(title, "write", "blog", "article", "report", "document")) {
      subs.push(`Outline the structure for "${t}"`, `Write the first draft`, `Edit and fact-check`, `Final review and publish`);
    } else if (has(title, "launch", "ship", "release", "deploy")) {
      subs.push(`Final QA checklist for "${t}"`, `Prepare release notes`, `Deploy to production`, `Post-launch verification`);
    } else if (has(title, "learn", "study", "course", "read")) {
      subs.push(`Skim the material and set a goal for "${t}"`, `Work through the core content`, `Take notes and summarize`, `Apply with a small exercise`);
    } else if (has(title, "plan", "organize", "prepare")) {
      subs.push(`Define the outcome of "${t}"`, `List required steps and resources`, `Schedule time blocks`, `Execute step 1`);
    } else if (task.projectId) {
      const project = Projects.getById(task.projectId);
      subs.push(`Review what's already done in "${project ? project.name : "the project"}"`, `Do the core work for "${t}"`, `Verify the result`, `Update the project progress`);
    } else {
      subs.push(`Clarify what "done" means for "${t}"`, `Gather what you need`, `Do the core work`, `Review and wrap up`);
    }
    // Trim to 4, always non-empty
    return subs.filter(Boolean).slice(0, 4);
  },

  analyzeBreakdown() {
    const candidates = this.suggestBreakdown();
    if (candidates.length === 0) {
      return "None of your pending tasks look big enough to need breaking down. Tasks with descriptions, project links or complex titles show up here.";
    }
    let out = `${candidates.length} task(s) look substantial. Here are suggested breakdowns — review and edit them before applying:\n`;
    candidates.forEach((c) => {
      out += `\n▸ ${c.task.title}\n   Suggested subtasks: ${this.generateSubtasks(c.task).map((s) => `"${s}"`).join(", ")}`;
    });
    out += `\n\nPick a task above (or ask me to break down a specific one by name) and approve the subtasks you want to create.`;
    return out;
  },

  /* =========================================================
     Analyzer 4: Deadline analysis
     ========================================================= */
  analyzeDeadlines() {
    const today = Planner.dayKey();
    const lines = { overdue: [], today: [], soon: [], week: [] };
    Tasks.getAll()
      .filter((t) => t.status !== "done" && t.due)
      .forEach((t) => {
        const days = Math.round((new Date(t.due + "T00:00:00") - new Date(today + "T00:00:00")) / 86400000);
        if (days < 0) lines.overdue.push(`• "${t.title}" — ${-days} day(s) overdue (${t.priority})`);
        else if (days === 0) lines.today.push(`• "${t.title}" — due today (${t.priority})`);
        else if (days <= 2) lines.soon.push(`• "${t.title}" — due ${formatDate(t.due)} (${t.priority})`);
        else if (days <= 7) lines.week.push(`• "${t.title}" — due ${formatDate(t.due)} (${t.priority})`);
      });
    Projects.getAll()
      .filter((p) => p.end && p.status !== "completed")
      .forEach((p) => {
        const days = Math.round((new Date(p.end + "T00:00:00") - new Date(today + "T00:00:00")) / 86400000);
        if (days < 0) lines.overdue.push(`• Project "${p.name}" deadline passed ${-days} day(s) ago`);
        else if (days <= 7) lines.week.push(`• Project "${p.name}" ends ${formatDate(p.end)}`);
      });
    Goals.getAll()
      .filter((g) => g.deadline && !Goals.isComplete(g))
      .forEach((g) => {
        const days = Math.round((new Date(g.deadline + "T00:00:00") - new Date(today + "T00:00:00")) / 86400000);
        if (days < 0) lines.overdue.push(`• Goal "${g.title}" deadline passed ${-days} day(s) ago (${Goals.percent(g)}% done)`);
        else if (days <= 7) lines.week.push(`• Goal "${g.title}" deadline ${formatDate(g.deadline)} (${Goals.percent(g)}% done)`);
      });

    if (!lines.overdue.length && !lines.today.length && !lines.soon.length && !lines.week.length) {
      return "✓ No overdue tasks, approaching deadlines or near project/goal deadlines. You have breathing room.";
    }
    let out = "";
    if (lines.overdue.length) {
      out += `🔴 Overdue (${lines.overdue.length}) — handle these first:\n${lines.overdue.join("\n")}\n\n`;
    }
    if (lines.today.length) {
      out += `🟠 Due today:\n${lines.today.join("\n")}\n\n`;
    }
    if (lines.soon.length) {
      out += `🟡 Due within 2 days:\n${lines.soon.join("\n")}\n\n`;
    }
    if (lines.week.length) {
      out += `🔵 Within a week:\n${lines.week.join("\n")}\n\n`;
    }
    // Overloaded days: count tasks due per upcoming day
    const perDay = {};
    Tasks.getAll()
      .filter((t) => t.status !== "done" && t.due >= today)
      .forEach((t) => {
        perDay[t.due] = (perDay[t.due] || 0) + 1;
      });
    const heavy = Object.entries(perDay).filter(([d, n]) => n >= 3).sort((a, b) => a[0].localeCompare(b[0]));
    if (heavy.length) {
      out += `⚠ Potentially overloaded days (3+ tasks due):\n`;
      heavy.forEach(([d, n]) => {
        out += `• ${formatDate(d)} — ${n} tasks due. Consider moving some forward.\n`;
      });
    }
    return out;
  },

  /* =========================================================
     Analyzer 5: Productivity summary
     ========================================================= */
  analyzeProductivity() {
    const taskStats = Tasks.stats();
    const focusStats = Focus.stats();
    const completions = Tasks.completionsPerDay(7);
    const habitStats = Habits.stats();
    const learnStats = Learning.stats();
    const xp = Gamification.totalXP();

    const total7 = completions.counts.reduce((a, b) => a + b, 0);
    const bestDay = completions.counts.indexOf(Math.max(...completions.counts));
    const bestDayName = completions.labels[bestDay];

    let out = `📊 Productivity summary\n\n`;
    out += `**Last 7 days**\n`;
    out += `• Tasks completed: ${total7} (best day: ${bestDayName} with ${completions.counts[bestDay]})\n`;
    out += `• Focus sessions: ${focusStats.weekSessions} (${Focus.fmtMinutes(focusStats.weekMinutes)})\n`;
    if (focusStats.byDay.some((d) => d.minutes > 0)) {
      const avg = Math.round(focusStats.weekMinutes / 7);
      out += `• Average focus: ~${avg} min/day\n`;
    }
    out += `• Habits done today: ${habitStats.doneToday}/${habitStats.total}\n`;
    out += `• Total XP: ${xp} (level ${Gamification.level(xp)}, ${Gamification.dayStreak()}-day streak)\n\n`;
    out += `**All time**\n`;
    out += `• Tasks: ${taskStats.completed}/${taskStats.total} completed, ${taskStats.overdue} overdue\n`;
    if (learnStats.totalMinutes) {
      out += `• Study time logged: ${Focus.fmtMinutes(learnStats.totalMinutes)}\n`;
    }
    // Patterns
    out += `\n**Patterns**\n`;
    const zeroDays = completions.counts.filter((c) => c === 0).length;
    if (total7 === 0) {
      out += `• No completions this week yet — start with one small task today.\n`;
    } else if (zeroDays >= 4) {
      out += `• Completion is spiky (${zeroDays} of 7 days with nothing done) — try scheduling one must-do task per quiet day.\n`;
    } else {
      out += `• Steady output: completions on ${7 - zeroDays} of the last 7 days. Keep the rhythm.\n`;
    }
    if (focusStats.weekMinutes === 0 && taskStats.pending > 0) {
      out += `• No focus sessions this week — a 25-minute Pomodoro on your top task is a good restart.\n`;
    } else if (focusStats.weekMinutes >= 120) {
      out += `• Strong focus time this week (${Focus.fmtMinutes(focusStats.weekMinutes)}) — make sure breaks are happening too.\n`;
    }
    const goals = Goals.getAll();
    if (goals.length) {
      const avg = Math.round(goals.reduce((s, g) => s + Goals.percent(g), 0) / goals.length);
      out += `• Goal progress averages ${avg}% across ${goals.length} goal(s).\n`;
    }
    return out;
  },

  /* =========================================================
     Analyzer 6: Goal recommendations
     ========================================================= */
  analyzeGoals() {
    const goals = Goals.getAll();
    if (goals.length === 0) {
      return "You haven't created any goals yet. Goals with measurable targets give the dashboard something meaningful to track.";
    }
    let out = `🎯 Goal analysis (${goals.length} goal(s))\n`;
    const attention = [];
    const doingWell = [];
    goals.forEach((g) => {
      const pct = Goals.percent(g);
      const overdue = Goals.isOverdue(g);
      const complete = Goals.isComplete(g);
      const remaining = g.target - g.current;
      let step = "";
      if (complete) {
        step = "Achieved — consider setting the next target.";
        doingWell.push(g.title);
      } else if (overdue) {
        step = `Overdue and ${pct}% done — either renegotiate the deadline or do a focused sprint this week.`;
        attention.push(g.title);
      } else if (g.deadline) {
        const days = Math.round((new Date(g.deadline + "T00:00:00") - new Date(Planner.dayKey() + "T00:00:00")) / 86400000);
        const perDay = days > 0 ? (remaining / days).toFixed(1) : remaining;
        step = `${pct}% done, ${remaining} ${g.unit || "units"} left${days > 0 ? `, ${days} day(s) left → ~${perDay}/day needed` : ""}.`;
        if (days <= 7 && pct < 60) attention.push(g.title);
      } else {
        step = `${pct}% done, ${remaining} ${g.unit || "units"} to go. Steady daily progress beats bursts.`;
      }
      out += `\n▸ ${g.title} (${Goals.TYPE_LABELS[g.type]}, ${g.category})\n   → ${step}`;
    });
    if (attention.length) {
      out += `\n\n⚠ Needs attention: ${attention.join(", ")}.`;
    }
    if (doingWell.length) {
      out += `\n✅ Achieved: ${doingWell.join(", ")}. 🎉`;
    }
    return out;
  },

  /* =========================================================
     Analyzer 7: Workload analysis
     ========================================================= */
  analyzeWorkload() {
    const pending = Tasks.getAll().filter((t) => t.status !== "done");
    if (pending.length === 0) {
      return "No pending tasks — your workload is currently zero. Enjoy it or plan the next project.";
    }
    const byCategory = {};
    const byPriority = { Urgent: 0, High: 0, Medium: 0, Low: 0 };
    const withProject = pending.filter((t) => t.projectId).length;
    const overdue = pending.filter((t) => t.due && t.due < Planner.dayKey()).length;
    pending.forEach((t) => {
      byCategory[t.category] = (byCategory[t.category] || 0) + 1;
      byPriority[t.priority] += 1;
    });
    let out = `⚖ Workload analysis — ${pending.length} pending task(s)\n\n`;
    out += `**By category**\n`;
    Object.entries(byCategory)
      .sort((a, b) => b[1] - a[1])
      .forEach(([cat, n]) => {
        out += `• ${cat}: ${n} task(s)\n`;
      });
    out += `\n**By priority**\n`;
    Object.entries(byPriority).forEach(([p, n]) => {
      if (n) out += `• ${p}: ${n}\n`;
    });
    if (withProject) out += `\n• ${withProject} linked to projects, ${pending.length - withProject} standalone\n`;
    if (overdue) out += `• ${overdue} already overdue\n`;

    // Recommendations
    out += `\n**Recommendations**\n`;
    const cats = Object.entries(byCategory);
    if (cats.length > 1) {
      const [topCat, topN] = cats.sort((a, b) => b[1] - a[1])[0];
      const share = Math.round((topN / pending.length) * 100);
      if (share >= 60) {
        out += `• ${share}% of your open work is "${topCat}" — heavily skewed. Consider rebalancing or scheduling the other categories deliberately.\n`;
      } else {
        out += `• Work is reasonably spread across categories (largest: ${topCat} at ${share}%).\n`;
      }
    }
    if (byPriority.Urgent + byPriority.High >= Math.ceil(pending.length * 0.5) && pending.length >= 4) {
      out += `• More than half your open tasks are Urgent/High — that's a triage signal. Check if deadlines are real or negotiable.\n`;
    }
    if (overdue >= 3) {
      out += `• ${overdue} overdue tasks — batch-reschedule them to realistic dates rather than carrying them forward.\n`;
    }
    if (pending.length > 15) {
      out += `• ${pending.length} open tasks is a lot to hold in your head — consider archiving anything that can wait a month.\n`;
    }
    if (!out.includes("• ") || out.split("**Recommendations**\n")[1]?.trim() === "") {
      out += `• Your workload looks balanced. Keep going at a sustainable pace.`;
    }
    return out;
  },

  /* =========================================================
     Helpers
     ========================================================= */

  /** Compact data snapshot for a future remote provider (no fabrication) */
  _contextSnapshot() {
    return {
      taskStats: Tasks.stats(),
      pendingCount: Tasks.getAll().filter((t) => t.status !== "done").length,
      projectCount: Projects.getAll().length,
      goalCount: Goals.getAll().length,
      todayActivities: Planner.forDay(Planner.dayKey()).length,
      focusTodayMin: Focus.stats().todayMinutes,
    };
  },
};

// Small helper local to this module (keyword matcher)
function has(text, ...words) {
  return words.some((w) => text.includes(w));
}
