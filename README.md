# Top Projects Showcase

An interactive, click-through slideshow of a GitHub user's **pinned** and **most active** public repositories — one slide per project, with generative visuals, language charts, activity sparklines, and a link **plus QR code on every slide**.

**Live demo:** https://maximusmaximus.github.io/top-projects-showcase/

## How it works

1. `scripts/build-data.mjs` reads the **public** GitHub API (REST + GraphQL pinned items) and writes `site/data/projects.json`.
   - Pinned repos come first, then the most active repos (commits in the last 30 days).
   - Pinned and active lists are **de-duplicated by repository** — the GitHub repo is the single source of truth (description, topics, languages, README highlights, homepage, stars, last push).
   - Forks, archived repos, private repos and repos whose names suggest credential tooling are skipped.
   - Optional per-project featured extensions live in `config/features/<RepoName>.json` (VOIDRIDE on McMusic). `build-data.mjs` refreshes public SoundCloud profile counts at build time and falls back to the committed `asOf` snapshot. Total plays and likes are omitted when SoundCloud does not publish them. Covers are committed as optimized WebP; audio uses lazy-loaded official SoundCloud embed players (no audio files in the repo).
   - **Infrastructure and workflow/tooling projects are always hidden.** The rule lives in `config/exclude.json` (explicit names, plus name-token and description/topic heuristics) and is applied in `scripts/build-data.mjs`. The list is then backfilled to 10 with the next most active public art, products, apps, fonts, collections and sites.
   - README text is scrubbed (emails, token/key/address-like strings, IPs) and risky bullet points are dropped.
   - QR codes are pre-generated as inline SVG at build time (bundled MIT-licensed [`qrcode-generator`](https://github.com/kazuhikoarase/qrcode-generator)).
2. `site/` is a static, dependency-free app (`index.html`, `style.css`, `app.js`).
3. `.github/workflows/pages.yml` regenerates the data on every push and daily, runs `scripts/privacy-check.mjs`, then deploys `site/` to GitHub Pages using only the built-in `GITHUB_TOKEN`.

## Controls

| Input | Action |
| --- | --- |
| `←` / `→`, swipe, side buttons | previous / next slide |
| click a slide, `Space`, `Enter`, `↓` | reveal its core items (click again / `↑` / `Esc` to close) |
| click a core item | spotlight it |
| `G` / `T` / `F` / `?` | overview grid / thumbnails / fullscreen / help |
| `1`–`9`, `Home`, `End` | jump |

## Run locally

```bash
export SHOWCASE_OWNER=your-github-login   # defaults to maximusmaximus
export GITHUB_TOKEN=...                   # optional locally; needed for pinned items
npm run build
npm run serve   # http://localhost:8080
```

## Use for your own account

Fork, set `SHOWCASE_OWNER` (or just let the workflow use the repository owner), enable **Settings → Pages → Source: GitHub Actions**.

## Privacy

Only public repository metadata is used. No secrets are stored; the workflow uses the built-in `GITHUB_TOKEN`. Nothing is sent to third parties — the page makes no external requests.
