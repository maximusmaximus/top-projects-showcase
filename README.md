# Top Projects Showcase

An interactive, click-through slideshow of a GitHub user's **pinned** and **most active** public repositories. Each project gets one slide with real screenshots, key features, estimated build hours, repo stats, and a link **plus QR code on every slide**.

**Live demo:** https://maximusmaximus.github.io/top-projects-showcase/

## How it works

The workflow `.github/workflows/pages.yml` runs on every push to `main`, daily at 09:17 UTC, and on demand (`workflow_dispatch`). It uses only the built-in `GITHUB_TOKEN`. Every step after `npm ci` falls back to the last good data, so one slow site or API cannot fail the deploy.

1. **`scripts/soundcloud-stats.mjs`** pulls VOIDRIDE stats for McMusic. It sums the public play, like, repost, comment and download counts over every public VOIDRIDE track through SoundCloud's public api-v2, with no login. The Tracks and Albums tiles use the sizes of those public collections (the same listing the sums walk), not the profile's summary counts, which can lag. It uses the anonymous web client id that soundcloud.com's own player uses. That id is read at runtime, kept in memory only, and never written, committed or logged. Results go to `site/data/voidride.json`. On failure the last good snapshot is kept: the cached copy, then the committed one, then `statsFallback` in `config/features/Mcmusic.json`. Nothing is estimated.
2. **`scripts/build-data.mjs`** reads the public GitHub API and writes `site/data/projects.json`.
   - **Selection:** pinned repos come first, then the most active repos (commits in the last 30 days). The two lists are de-duplicated by repository; the repo is the single source of truth. Repos listed in `always` in `config/exclude.json` are always added (currently `lumen-bath`).
   - **Hidden repos:** forks, archived repos, private repos and credential-tooling names are skipped. **Infrastructure and workflow/tooling projects are always hidden**, using explicit names plus name-token and text heuristics in `config/exclude.json`. The list is then backfilled to 10.
   - **Stats:** stars, forks, watchers, open issues, contributors, total commits, commits in the last 30 days, releases and the latest release, created date, last push, repo size, GitHub Pages status, deployments, and README word count.
   - **Estimated build hours** is the headline stat. It is computed from the **full paginated commit history**. Each author's commits are grouped into sessions: a gap of 2 h or less means the same session. Session spans are summed, plus a 30 min allowance per session. Both values can be changed in `config/settings.json` (`buildHours`). Bot authors are ignored. This is an estimate, not a timesheet: squash-merged repos read low.
   - **Live URL:** `live` in `config/features/<repo>.json`, then the repo homepage field, then the Pages URL, then a deployed-looking link in the README.
3. **`scripts/capture-screenshots.mjs`** captures real screenshots with Playwright (headless Chromium).
   - **Sources:** the live site first. It captures the landing page plus key routes, which come from `views` in `config/features/<repo>.json` or from the site's own nav links, on desktop plus a mobile view. If the live site fails, it uses README images. If those fail, it uses the GitHub repo page.
   - **During capture:** it waits for network idle (capped), closes cookie and consent banners, and has a per-page timeout and a per-project time budget.
   - **Never logs in:** paths like login, account or wallet are skipped, and so are pages with a password field or a redirect to one.
   - **Private data:** text that looks like an email or a wallet, hex or base58 address is blurred before capture. Pages with a lot of visible address-like text are skipped.
   - **Output:** images are optimized to WebP in `site/shots/<repo>/`, with a manifest in `site/data/shots.json`. If a project captures nothing, its previous screenshots are kept.
4. **`scripts/merge-site.mjs`** embeds the screenshots and re-composes **key features**. Sources, in order:
   - curated `coreItems` in `config/features/<repo>.json`, written from the README and live site, with no invented claims
   - README feature sections
   - live-site headings and meta description
   - latest release
   - topics

   Items are de-duplicated and risky or ops-only items are dropped. `drop` and `replaceCoreItems` give per-project control.
5. **`scripts/privacy-check.mjs`** fails the build on emails, tokens, keys, wallet addresses, IPs, API credential parameters, unexpected URLs, or screenshot paths outside `shots/`.
6. `site/` is a static app (`index.html`, `style.css`, `app.js`), deployed to GitHub Pages.

## Controls

Every project slide has three steps, shown by the 1 / 2 / 3 dots under the title:

| Input | Action |
| --- | --- |
| click a slide, `Space`, `Enter` | 1st: core items · 2nd: screenshot gallery · 3rd: next slide |
| `↓` / `↑`, click a step dot | next / previous step, or jump to that step |
| `Esc` | back to step 1 |
| `←` / `→`, swipe, side buttons | previous / next slide |
| click a core item / gallery thumbnail | spotlight it / show that screenshot (does not count as a slide click) |
| links, QR codes, SoundCloud players | work normally and never count as slide clicks |
| `G` / `T` / `F` / `?` | overview grid / thumbnails / fullscreen / help |
| `1`–`9`, `Home`, `End` | jump |

## Run locally

```bash
npm ci
npx playwright install chromium            # or: export CHROME_PATH=/usr/bin/google-chrome
export GITHUB_TOKEN=...                    # optional locally; needed for pinned items
npm run build                              # stats -> data -> screenshots -> merge -> privacy check
npm run serve                              # http://localhost:8080
SHOTS_ONLY=lumen-bath npm run shots        # re-capture one project
```

## Use for your own account

Fork the repo. Set `SHOWCASE_OWNER`, or let the workflow use the repository owner. Then enable **Settings → Pages → Source: GitHub Actions**.

## Privacy

- Only public repository metadata, public websites and public SoundCloud counts are used. No secrets are stored, and the workflow uses the built-in `GITHUB_TOKEN`.
- Screenshots are never taken behind a login. Address-like text is blurred or the view is skipped.
- The deployed page loads SoundCloud players only when you press play.
