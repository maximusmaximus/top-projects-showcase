# Top Projects Showcase

An interactive, click-through slideshow of a GitHub user's **pinned** and **most active** public repositories. Each project gets one slide with real screenshots, a few plain-language highlights, hours spent building, and a link **plus QR code to the actual product** (not the repo). Copy is kept short and non-technical.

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


## Look and copy (round 3)

- **Fonts:** headers use Max's own Xerographer fonts, self-hosted and subset in `site/fonts/` (**Train Station** for big headings and numbers, **Modernism Bold** for small labels; see `site/fonts/README.md`). Body text stays a clean system font.
- **Xero Emoji:** `config/emoji.json` maps each project (by name or theme) to a palette of emoji. They are used as per-project mascots, bullet markers, floating background decoration and a confetti burst between slides. Images are WebP from the `xeroemoji` repo (CC BY 4.0), downloaded by `scripts/emoji-assets.mjs` into `site/emoji/`.
- **Plain labels:** stat tiles use everyday names ("Hours spent building", "Updates made"). Any tile, button or step whose value is 0 or empty is hidden for that slide.
- **Links:** only the live product gets a link and QR. No product site? The best public product page (Mcmusic -> VOIDRIDE on SoundCloud), and the repo only if nothing else exists. Every external link opens in a new tab.
- **One-liner + theme:** `scripts/summarize.mjs` writes `site/data/summaries.json` at build time. Each project gets a short plain line (about 8 words, based only on README, description and live-site meta), and the deck gets a theme made from those lines. Results are cached by a content hash, so a line only changes when the project does. Provider order: optional OpenAI-compatible endpoint (`SUMMARY_API_URL`, `SUMMARY_API_KEY`, `SUMMARY_MODEL`) -> GitHub Models with the Actions `GITHUB_TOKEN` (`models: read`) -> built-in heuristic. Overrides in `config/features/<repo>.json` (`oneLiner`) always win. Every line is checked (word count, buzzwords, jargon, invented numbers) and goes through the privacy check. **Note:** GitHub retired GitHub Models on 2026-07-30; the endpoint now returns a stub, which the script detects and skips, so the heuristic or an override is used instead.

## Live-only projects (private or unreleased work)

`config/live-only.json` lists projects that are featured **from their public live site only** (`name`, `title`, `liveUrl`, `emoji`, optional `oneLiner`, `views`, `coreItems`). The build treats each one as a normal slide, but it never reads the project's repo: no code, README, commits, stats or build hours (those tiles stay hidden), and no repo link. The link and QR are the live URL; screenshots come from the live site's public pages (the same privacy blur and skip rules apply, plus device-pairing pop-ups are never captured); the one-liner comes from the config or the live site's own public text. `scripts/privacy-check.mjs` fails the build if a live-only entry contains any repo reference or repo data, or if its link is not the one in the config. Currently: Drawing and Art Show.

## Share links

Every slide has a stable link: `#<slug>`, for example `…/top-projects-showcase/#graffiland`. The step inside a slide can be added: `#graffiland/highlights` or `#graffiland/screens`. The slug is `slug` in the project's feature config, else the lowercase repo name (live-only projects: `slug` in `config/live-only.json`), and is written into `site/data/projects.json` at build time. The intro slide has no hash (or `#intro`); the closing slide is `#end`. Hash links need no server support, so they work on GitHub Pages as they are. Moving between slides updates the address bar (back and forward work) and the page title and link-preview tags. The **Share** button at the top right uses the phone or desktop share sheet when there is one, and otherwise copies the link and shows "Link copied". Old `#/3` style links still work.

## Round 4 notes

- **Hidden:** Conjure (`config/exclude.json`). The most-active slots are now `selection.max` in `config/settings.json` (9), so hiding one project does not pull an unreviewed repo in as its replacement.
- **Always shown:** `xerographer-publishing` (the books site, live Pages link and QR).
- **Home stats:** `data.totals` is computed on every build in `scripts/merge-site.mjs` (projects shown, hours spent building summed from the commit-based hours, updates made, screenshots). Live-only projects have no commit data and add nothing to hours or updates. Zero values are hidden.
- **Screenshot order:** enforced in code for every slide, not by hand. `scripts/merge-site.mjs` sorts the views (working live app first, desktop before mobile, then the repo cover last) and `scripts/privacy-check.mjs` fails the build if a repo cover ever comes before a live view or appears on a live-only project. The capture adds the repo cover after the live views: the first README image, else GitHub's preview card, else a screenshot of the public repo page.
- **Wordmark:** the top-left logo is `MAX’S PROJECTS` in one of 10 Xerographer fonts (`site/fonts/logo/`, built by `scripts/subset-logo-fonts.py`, glyph-subset WOFF2 with the font metadata cut to IDs 1, 2, 4 and 6 so no email is embedded). A random one is picked on load (never the same as last time, kept in `sessionStorage`). Clicking the logo goes home and swaps to a new one with a quick flip; reduced motion swaps instantly.
- **Headers:** slightly 3D (stacked drop-shadows with a moving shine inside the letters). No motion with reduced-motion on.

## Controls

Every project slide has three steps, shown by the 1 / 2 / 3 dots under the title:

| Input | Action |
| --- | --- |
| click a slide, `Space`, `Enter` | 1st: highlights · 2nd: screenshots · 3rd: next slide (steps with nothing to show are skipped) |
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
