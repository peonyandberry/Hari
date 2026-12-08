# Deployment Guide — Personal Productivity Dashboard v1.0.0

The app is a **fully static site** (HTML + CSS + vanilla JS, no build step), so any static
host works. GitHub Pages instructions below; the same files deploy unchanged to Netlify,
Vercel, Cloudflare Pages, or any web server.

---

## 1. Pre-deployment checklist

- [x] No build step required — plain static files
- [x] All asset paths are relative (`css/style.css?v=…`, `js/…`) — works under any base path
- [x] External libraries are pinned CDN versions with local fallbacks (Lucide icon helper
      degrades gracefully if the CDN is blocked)
- [x] Client routing is hash-based (`#/tasks`) — deep links and refreshes work on static hosts
      because the server always serves `index.html`
- [x] No secrets in the bundle; no backend required for any current feature
- [x] LocalStorage works from any origin (data is per-origin; see §5)

## 2. Deploy to GitHub Pages

1. Create a repository on GitHub (e.g. `productivity-dashboard`).
2. Push the project:

   ```bash
   git remote add origin https://github.com/<your-username>/<repo-name>.git
   git push -u origin main
   ```

3. In the repository: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   choose `main` / `/ (root)`, save.
4. The site goes live at `https://<your-username>.github.io/<repo-name>/`.

No GitHub Actions workflow is needed — the repository root *is* the site.

## 3. Deploy anywhere else

Upload the folder as-is (excluding `docs/` if you prefer, though it's harmless). Examples:

```bash
# Netlify (drag & drop the folder at app.netlify.com/drop, or):
npx netlify-cli deploy --dir .

# Vercel
npx vercel --prod

# Any web server (nginx, Apache, IIS): point the docroot at this folder.
```

## 4. Routing & refresh behaviour

Routing uses URL hashes (`index.html#/tasks`). Refreshing, deep-linking, or sharing
`…/#/goals` works on all static hosts because the server only ever serves `index.html`
and the router reads the hash client-side. If you later switch to the History API
(path-based routes), configure host rewrites to `index.html` — not required today.

## 5. Data storage implications

- All user data lives in the browser's LocalStorage, keyed by **origin**.
  `https://user.github.io/repo/` and a local server are different origins with separate data.
- Users can move data between origins/machines with **Settings → Data Management → Export**,
  then **Import** on the target (validated, merge or replace).
- Clearing browser site data deletes the data — the export feature is the backup mechanism.

## 6. AI Assistant configuration (optional, not enabled by default)

The AI Assistant runs in **local rule-based mode** out of the box: all recommendations are
computed in the browser from the user's real data, and the UI labels them as such. No API
key is shipped, and none is needed.

If you later want remote LLM responses:

1. **Stand up your own backend endpoint** (e.g. a small serverless function) that accepts
   `POST { messages, context }` and returns `{ reply }`. Your API key lives on that backend —
   **never in this frontend bundle**.
2. Point the app at it at runtime:

   ```js
   AiService.remote = { endpoint: "https://your-backend.example.com/ai" };
   ```

   (e.g. from an authenticated settings fetch). When configured, the assistant tries the
   remote endpoint first; on any failure it says so and falls back to local analysis,
   labeled `local fallback`.

> Do not deploy with a key pasted into `aiService.js` or any client file — that publishes it.

## 7. Updating dependencies

Two CDN dependencies, both pinned:

```html
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/lucide@0.469.0/dist/umd/lucide.min.js"></script>
```

To upgrade, bump the pinned versions and re-test (the Lucide icon-name surface changed
between majors before — see CHANGELOG). For full offline capability, download both files
into `js/vendor/` and reference them locally.

## 8. Version tagging

```bash
git tag -a v1.0.0 -m "Personal Productivity Dashboard v1.0.0"
git push origin v1.0.0
```

(Already prepared locally in this repository — see the release notes in `CHANGELOG.md`.)
