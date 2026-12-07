#!/usr/bin/env node
// Builds site/data/projects.json from the PUBLIC GitHub API.
// Pinned repos first, then most-active repos, de-duplicated by repo (the repo is the source of truth).
// Uses GITHUB_TOKEN if present (for GraphQL pinned items + rate limits). Never writes the token anywhere.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const qrcode = require('./qrcode.cjs');
import { scrub, buildHours, composeFeatures, LOCALPATH } from './lib.mjs';
const SETTINGS = JSON.parse(await readFile(new URL('../config/settings.json', import.meta.url), 'utf8'));

const OWNER = process.env.SHOWCASE_OWNER || process.env.GITHUB_REPOSITORY_OWNER || 'maximusmaximus';
const SELF = (process.env.GITHUB_REPOSITORY || '').split('/')[1] || 'top-projects-showcase';
const MAX = Number(process.env.SHOWCASE_MAX || SETTINGS.selection?.max || 10);
const WINDOW_DAYS = 30;
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
// Repos whose names suggest credentials/secrets tooling are never featured, even though they are public.
const SENSITIVE_NAME = /(key|secret|token|wallet|private|password|cred|seed)/i;
const EXCLUDE = new Set([SELF, OWNER, `${OWNER}.github.io`, '.github']);

// Durable hide-rule: infrastructure + workflow/tooling never appear in the deck.
const HIDE_CFG = JSON.parse(await readFile(new URL('../config/exclude.json', import.meta.url), 'utf8'));
const HIDE_EXPLICIT = new Set((HIDE_CFG.exclude || []).map(String));
const HIDE_INCLUDE = new Set((HIDE_CFG.include || []).map(String));
const HIDE_TOKENS = new Set((HIDE_CFG.nameTokens || []).map((t) => String(t).toLowerCase()));
const HIDE_TEXT = (HIDE_CFG.textPatterns || []).map((p) => new RegExp(p, 'i'));
const ALWAYS = (HIDE_CFG.always || []).map(String);
const EMOJI = JSON.parse(await readFile(new URL('../config/emoji.json', import.meta.url), 'utf8'));
function pickEmoji(names, text, seed) {
  let list = Array.isArray(names) && names.length ? names : null;
  if (!list) {
    const hit = EMOJI.rules.find((r) => new RegExp(r.match, 'i').test(text));
    list = hit ? hit.emoji : EMOJI.default;
  }
  return list.filter((n) => EMOJI.codes[n]).map((n) => ({ name: n, code: EMOJI.codes[n] }));
}

function hideReason(repo) {
  const name = repo.name;
  if (HIDE_EXPLICIT.has(name)) return 'explicit exclude: infrastructure or workflow/tooling';
  if (HIDE_INCLUDE.has(name)) return null;
  const tokens = String(name).toLowerCase().split(/[-_./]+/).filter(Boolean);
  const hit = tokens.find((t) => HIDE_TOKENS.has(t));
  if (hit) return `name token "${hit}"`;
  const lower = String(name).toLowerCase();
  for (const t of HIDE_TOKENS) {
    if (t.includes('-') && lower.includes(t)) return `name contains "${t}"`;
  }
  const text = [repo.description, ...(repo.topics || [])].filter(Boolean).join(' · ');
  for (const re of HIDE_TEXT) {
    if (re.test(text)) return `description/topics matched /${re.source}/`;
  }
  return null;
}

const H = { 'User-Agent': 'top-projects-showcase', Accept: 'application/vnd.github+json', ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(path, { retries = 0 } = {}) {
  for (let i = 0; i <= retries; i++) {
    const r = await fetch(`https://api.github.com${path}`, { headers: H });
    if (r.status === 202) { await sleep(2000); continue; }
    if (!r.ok) return null;
    return r.json();
  }
  return null;
}
async function countVia(path) {
  // Count items cheaply: request per_page=1 and read the last page number from the Link header.
  const sep = path.includes('?') ? '&' : '?';
  const r = await fetch(`https://api.github.com${path}${sep}per_page=1`, { headers: H });
  if (!r.ok) return null;
  const link = r.headers.get('link') || '';
  const m = link.match(/[?&]page=(\d+)>;\s*rel="last"/);
  if (m) return Number(m[1]);
  const j = await r.json();
  return Array.isArray(j) ? j.length : null;
}
async function commitHistory(name) {
  const cfg = SETTINGS.buildHours || {};
  const ignore = new Set((cfg.ignoreAuthors || []).map((x) => x.toLowerCase()));
  const out = [];
  let truncated = false;
  for (let page = 1; ; page++) {
    if (page > (cfg.maxCommitPages || 60)) { truncated = true; break; }
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${name}/commits?per_page=100&page=${page}`, { headers: H });
    if (!r.ok) break;
    const arr = await r.json();
    if (!Array.isArray(arr) || !arr.length) break;
    for (const c of arr) {
      const login = (c.author?.login || '').toLowerCase();
      const nm = (c.commit?.author?.name || '').toLowerCase();
      if (ignore.has(login) || /\[bot\]$/.test(login) || /\[bot\]$/.test(nm)) continue;
      // Author key stays in memory only; no names or emails are written out.
      out.push({ t: Date.parse(c.commit?.author?.date || c.commit?.committer?.date), a: login || nm || 'unknown' });
    }
    if (arr.length < 100) break;
  }
  return { commits: out, truncated };
}
function readmeAssets(md, name, branch) {
  const raw = (u) => (/^https?:\/\//.test(u) ? u : `https://raw.githubusercontent.com/${OWNER}/${name}/${branch}/${u.replace(/^\.?\//, '')}`);
  const imgs = [];
  for (const m of md.matchAll(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)|<img[^>]+src="([^"]+)"[^>]*?(?:alt="([^"]*)")?/g)) {
    const src = m[2] || m[3]; const alt = m[1] || m[4] || '';
    if (!src || /shields\.io|badge|zenodo\.org\/badge|\/actions\/workflows\//i.test(src) || /\.svg(\?|$)/i.test(src)) continue;
    if (!/\.(png|jpe?g|webp|gif)(\?|$)/i.test(src)) continue;
    imgs.push({ url: raw(src), alt: scrub(alt).slice(0, 80) });
  }
  const links = [];
  for (const m of md.matchAll(/https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s)"'<>`*]*)?/gi)) {
    const u = m[0].replace(/[.,;:!]+$/, '');
    if (/github\.com|githubusercontent|shields\.io|example\.com|localhost|api\.|\/api\/|\.(json|txt|md|pdf|xml|png|jpe?g|svg|zip)(\?|$)|llms|well-known|openapi|mcp/i.test(u)) continue;
    if (!links.includes(u)) links.push(u);
  }
  return { images: imgs.slice(0, 6), links: links.slice(0, 12) };
}
async function pinned() {
  if (!TOKEN) return [];
  const q = `{ user(login:"${OWNER}") { pinnedItems(first:10, types:REPOSITORY) { nodes { ... on Repository { name isPrivate } } } } }`;
  const r = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q }) });
  if (!r.ok) return [];
  const j = await r.json();
  return (j.data?.user?.pinnedItems?.nodes || []).filter((n) => n && !n.isPrivate).map((n) => n.name);
}

// ---- privacy scrubbing for README text -------------------------------------------------
function clean(md) {
  return scrub(md
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[`*_~]/g, '')
    .replace(/^[>\s]+/, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .trim());
}
// Things never worth featuring on a slide (secrets handling, credentials, pairing, raw endpoints).
const RISKY = /(\[email\]|\[redacted\]|\[address\]|\[hash\]|\[ip\]|private key|seed|mnemonic|secret|password|passphrase|credential|wallet|api[_ -]?key|\bkey\b|token|pairing|login|\?key=|chmod|\.env)/i;
const CODEY = /(^|\s)(GET|POST|PUT|DELETE)\s|\/v\d\/|\.(sh|ps1|py|mjs|json|yml|md)\b|--\w|\bnpm\b|:\/\//;
function parseReadme(md) {
  if (!md) return { summary: '', features: [] };
  const noCode = md.replace(/```[\s\S]*?```/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const lines = noCode.split(/\r?\n/);
  const skipSec = /(licen[cs]e|contribut|install|clone|setup|set up|requirement|prereq|test|credit|acknowledg|table of contents|security|donat|sponsor|changelog|quick ?start|usage|getting started|configur|environment|deploy|troubleshoot|faq|api|endpoint|route|reference|command|cli\b|env|how to|run\b|build\b)/i;
  let summary = '';
  const secs = []; // { title, text }
  const bullets = []; // bold-lead bullets
  let cur = null, para = [];
  const flush = () => {
    if (para.length) {
      const t = clean(para.join(' '));
      if (!summary && t.length > 40 && !RISKY.test(t)) summary = t;
      if (cur && !cur.text && t.length >= 30 && !RISKY.test(t) && !CODEY.test(t)) cur.text = t;
    }
    para = [];
  };
  for (const raw of lines) {
    const l = raw.trim();
    const h = l.match(/^(#{2,3})\s+(.*)/);
    if (h) { flush(); const title = clean(h[2]).replace(/^[^\p{L}\p{N}]+/u, (m) => m); cur = { title, text: '' }; if (title.length >= 3 && title.length <= 48 && !skipSec.test(title) && !RISKY.test(title) && !CODEY.test(title)) secs.push(cur); else cur = null; continue; }
    if (/^#\s/.test(l)) { flush(); cur = null; continue; }
    if (!l) { flush(); continue; }
    if (/^(\||---|===|\[!\[|<img|<p|<a|<div|!\[)/.test(l)) continue;
    const b = l.match(/^(?:[-*+]|\d+\.)\s+\*\*([^*]{3,44}?)\*\*[\s:—–-]+(.{15,})/);
    if (b) {
      const title = clean(b[1]).replace(/[:.]$/, ''), text = clean(b[2]);
      if (text.length >= 20 && !RISKY.test(title + ' ' + text) && !CODEY.test(text) && !text.endsWith(':')) bullets.push({ title, text: text.slice(0, 170) });
      continue;
    }
    if (/^(?:[-*+]|\d+\.)\s/.test(l)) { if (cur && !cur.text) { const t = clean(l.replace(/^(?:[-*+]|\d+\.)\s+/, '')); if (t.length >= 30 && !RISKY.test(t) && !CODEY.test(t)) cur.text = t; } continue; }
    para.push(l);
  }
  flush();
  const fromSecs = secs.filter((x) => x.text).map((x) => ({ title: x.title, text: x.text.slice(0, 170) }));
  const seenT = new Set();
  const okFeat = (f) => /^[\p{L}]/u.test(f.title.replace(/^[^\p{L}\p{N}]+/u, '')) && /^[\p{L}]/u.test(f.title) === true || /^\p{Extended_Pictographic}/u.test(f.title);
  const sane = (f) => !/^(US\$|\d|\.|\()/.test(f.title) && !/^[(\[.]/.test(f.text) && !/\d{4}-\d{2}-\d{2}/.test(f.title) && !/[(\[]$/.test(f.text.trim()) && !f.text.endsWith(':');
  const all = [...bullets, ...fromSecs].filter(sane).filter((f) => !seenT.has(f.title.toLowerCase()) && seenT.add(f.title.toLowerCase()));
  return { summary: summary.replace(/^[>\s]+/, '').slice(0, 420), features: all.slice(0, 8) };
}
function qrSvg(url) {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
  const s = n + 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges" role="img" aria-label="QR code for ${url}"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#0b0f1a"/></svg>`;
}


const FEATURE_DIR = new URL('../config/features/', import.meta.url);
const SC_OK = /^https:\/\/(soundcloud\.com|w\.soundcloud\.com|i1\.sndcdn\.com|api\.soundcloud\.com)\//i;

async function loadFeatureConfig(repoName) {
  try {
    return JSON.parse(await readFile(new URL(`${repoName}.json`, FEATURE_DIR), 'utf8'));
  } catch (e) {
    if (e && e.code === 'ENOENT') return null;
    throw e;
  }
}

async function readJson(url) {
  try { return JSON.parse(await readFile(url, 'utf8')); } catch { return null; }
}

// VOIDRIDE stats come from scripts/soundcloud-stats.mjs (run just before this script in CI), which sums
// public counts over every public track and keeps the last good snapshot on failure. The committed
// statsFallback in config/features/Mcmusic.json is the floor. Nothing here is estimated.
async function refreshSoundCloudFeature(feat) {
  const fallback = feat.statsFallback || {};
  const snap = await readJson(new URL('../site/data/voidride.json', import.meta.url));
  const newest = snap && snap.asOf && Date.parse(snap.asOf) >= Date.parse(fallback.asOf || 0) ? snap : fallback;
  const num = (v) => (Number.isFinite(v) ? v : null);
  const topTracks = (newest.topTracks || []).filter((t) => SC_OK.test(t.url)).slice(0, 5)
    .map((t) => ({ title: scrub(String(t.title || '')), url: t.url, plays: num(t.plays), art: t.art && SC_OK.test(t.art) ? t.art : '' }));
  const cfgSamples = (feat.samples || []).filter((c) => SC_OK.test(c.url));
  const samples = [
    ...topTracks.slice(0, 2).map((t) => ({ title: t.title, url: t.url, image: t.art, plays: t.plays, top: true })),
    ...cfgSamples,
  ].filter((c, i, arr) => arr.findIndex((x) => x.url === c.url) === i).slice(0, 4);
  const stats = {};
  for (const k of ['plays', 'likes', 'reposts', 'comments', 'downloads', 'followers', 'following', 'tracks', 'playlists']) stats[k] = num(newest[k]);
  const base = {
    name: feat.name,
    role: feat.role || '',
    bio: scrub(feat.bio || ''),
    profile: feat.profile,
    avatar: feat.avatar || '',
    covers: (feat.covers || []).filter((c) => SC_OK.test(c.url)),
    samples,
    topTracks,
    stats,
    tracksSummed: num(newest.tracksSummed),
    method: newest.method || '',
    asOf: newest.asOf,
    statsSource: newest === snap ? 'build' : 'fallback',
  };
  console.log('  featured SoundCloud', JSON.stringify(stats), base.statsSource, base.asOf);
  base.qr = qrSvg(feat.profile);
  return base;
}

async function main() {
  const user = await api(`/users/${OWNER}`);
  if (!user) throw new Error(`Cannot read user ${OWNER}`);
  const repos = [];
  for (let p = 1; p <= 5; p++) {
    const page = await api(`/users/${OWNER}/repos?type=owner&per_page=100&page=${p}&sort=pushed`);
    if (!page || !page.length) break;
    repos.push(...page);
    if (page.length < 100) break;
  }
  const hidden = [];
  const eligible = repos.filter((r) => {
    if (r.private || r.fork || r.archived || r.disabled || EXCLUDE.has(r.name) || SENSITIVE_NAME.test(r.name)) return false;
    const why = hideReason(r);
    if (why) { hidden.push({ name: r.name, reason: why }); return false; }
    return true;
  });
  const byName = new Map(eligible.map((r) => [r.name, r]));
  if (hidden.length) {
    console.log('Hidden infrastructure / workflow / tooling:');
    for (const h of hidden) console.log('  -', h.name, '·', h.reason);
  }
  const since = new Date(Date.now() - WINDOW_DAYS * 864e5).toISOString();

  const pins = (await pinned()).filter((n) => byName.has(n));
  // activity score = commits in window (capped by API page size) – fall back to push recency
  const scored = [];
  for (const r of eligible.slice(0, 30)) {
    const c = await api(`/repos/${OWNER}/${r.name}/commits?since=${since}&per_page=100`);
    scored.push({ name: r.name, commits: Array.isArray(c) ? c.length : 0, pushed: r.pushed_at });
  }
  scored.sort((a, b) => b.commits - a.commits || (a.pushed < b.pushed ? 1 : -1));
  const commitsBy = Object.fromEntries(scored.map((s) => [s.name, s.commits]));

  const order = [];
  const sources = {};
  for (const n of pins) if (!order.includes(n)) { order.push(n); sources[n] = ['pinned']; }
  const dupes = [];
  for (const s of scored) {
    if (sources[s.name]) { sources[s.name].push('active'); dupes.push(s.name); continue; }
    if (order.length >= MAX) continue;
    order.push(s.name); sources[s.name] = ['active'];
  }
  const picked = order.slice(0, MAX);
  for (const n of ALWAYS) {
    if (!byName.has(n) || picked.includes(n)) continue;
    picked.push(n); sources[n] = [...(sources[n] || []), 'always'];
    if (commitsBy[n] == null) {
      const c = await api(`/repos/${OWNER}/${n}/commits?since=${since}&per_page=100`);
      commitsBy[n] = Array.isArray(c) ? c.length : 0;
    }
  }

  // Keep the previous live-site info (from the last screenshot run) so core items can use it.
  let shotsPrev = {};
  try { shotsPrev = JSON.parse(await readFile(new URL('../site/data/shots.json', import.meta.url), 'utf8')).projects || {}; } catch {}

  const projects = [];
  for (const name of picked) {
    const r0 = byName.get(name);
    const [r, langs, topics, readme, releasesArr, contributors, totalCommits, deployments, history, pages] = await Promise.all([
      api(`/repos/${OWNER}/${name}`),
      api(`/repos/${OWNER}/${name}/languages`),
      api(`/repos/${OWNER}/${name}/topics`),
      fetch(`https://api.github.com/repos/${OWNER}/${name}/readme`, { headers: { ...H, Accept: 'application/vnd.github.raw+json' } }).then((x) => (x.ok ? x.text() : '')),
      api(`/repos/${OWNER}/${name}/releases?per_page=100`),
      countVia(`/repos/${OWNER}/${name}/contributors?anon=1`),
      countVia(`/repos/${OWNER}/${name}/commits`),
      countVia(`/repos/${OWNER}/${name}/deployments`),
      commitHistory(name),
      r0.has_pages ? api(`/repos/${OWNER}/${name}/pages`) : Promise.resolve(null),
    ]);
    const repo = r || r0;
    const total = Object.values(langs || {}).reduce((x, y) => x + y, 0) || 1;
    const languages = Object.entries(langs || {}).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([lang, bytes]) => ({ name: lang, pct: Math.round((bytes / total) * 1000) / 10 }));
    const rd = parseReadme(readme);
    const assets = readmeAssets(readme || '', name, repo.default_branch || 'main');
    const featCfg = (await loadFeatureConfig(name)) || {};
    const url = repo.html_url;
    const pagesUrl = repo.has_pages ? (pages?.html_url || `https://${OWNER.toLowerCase()}.github.io/${name}/`) : '';
    const home = featCfg.live || (repo.homepage && /^https?:\/\//.test(repo.homepage) ? repo.homepage : '') || pagesUrl || '';
    const product = home
      ? { url: home, kind: /soundcloud\.com/.test(home) ? 'music' : 'live', label: featCfg.productLabel || '' }
      : { url, kind: 'repo', label: featCfg.productLabel || '' };
    const rels = (Array.isArray(releasesArr) ? releasesArr : []).filter((x) => !x.draft);
    const latest = rels.find((x) => !x.prerelease) || rels[0];
    const hours = buildHours(history.commits, SETTINGS.buildHours || {});
    hours.truncated = history.truncated;
    const readmeText = (readme || '').replace(/```[\s\S]*?```/g, ' ').replace(/<[^>]+>/g, ' ').replace(/[#>*_`|\[\]()!-]/g, ' ');
    const p = {
      name: repo.name,
      title: scrub(featCfg.title || ''),
      url,
      homepage: home,
      homepageSource: featCfg.live ? 'config' : repo.homepage ? 'repo homepage' : pagesUrl ? 'GitHub Pages' : '',
      pagesUrl,
      pagesStatus: repo.has_pages ? (pages?.status || 'enabled') : 'off',
      product,
      productQr: qrSvg(product.url),
      emoji: pickEmoji(featCfg.emoji, `${repo.name} ${repo.description || ''} ${(topics?.names || []).join(' ')} ${featCfg.tagline || ''}`),
      description: scrub(featCfg.tagline || '') || (scrub(repo.description || '').replace(/[\s,.;]*(?:commercial licensing|contact|email)?:?\s*\[email\]\.?/gi, '').trim()) || rd.summary.slice(0, 140),
      summary: scrub(featCfg.summary || ''),
      readmeFeatures: rd.features.filter((f) => !LOCALPATH.test(`${f.title} ${f.text}`)),
      topics: (topics?.names || []).slice(0, 8),
      languages,
      stars: repo.stargazers_count,
      forks: repo.forks_count,
      watchers: repo.subscribers_count ?? 0,
      openIssues: repo.open_issues_count,
      contributors: contributors ?? 0,
      totalCommits: totalCommits ?? history.commits.length,
      deployments: deployments ?? 0,
      releases: rels.length,
      latestRelease: latest ? { tag: scrub(latest.tag_name), name: scrub(latest.name || ''), date: latest.published_at || latest.created_at, url: latest.html_url } : null,
      sizeKb: repo.size,
      license: repo.license?.spdx_id && repo.license.spdx_id !== 'NOASSERTION' ? repo.license.spdx_id : '',
      created: repo.created_at,
      pushed: repo.pushed_at,
      commits30d: commitsBy[name] ?? 0,
      readmeWords: readmeText.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length,
      buildHours: hours,
      readmeImages: assets.images,
      readmeLinks: featCfg.noReadmeLinks ? [] : assets.links,
      views: featCfg.views || null,
      dismiss: featCfg.dismiss || [],
      sources: sources[name],
    };
    p.features = composeFeatures(p, featCfg, shotsPrev[name]?.siteInfo || null);
    if (featCfg.featured) {
      p.featured = featCfg.featured.source === 'soundcloud'
        ? await refreshSoundCloudFeature(featCfg.featured)
        : { ...featCfg.featured, bio: scrub(featCfg.featured.bio || ''), qr: featCfg.featured.profile ? qrSvg(featCfg.featured.profile) : '', statsSource: 'fallback', asOf: featCfg.featured.statsFallback?.asOf, stats: featCfg.featured.statsFallback };
    }
    projects.push(p);
    console.log('  +', name, sources[name].join('+'), `${commitsBy[name]} commits/30d`, `${hours.hours}h/${hours.sessions} sessions`, `${p.totalCommits} commits`, home || '(no live site)');
  }

  // Live-only projects (config/live-only.json): built from the public live URL and config alone.
  // Nothing is requested from their repository, so there are no stats, build hours or repo links.
  const LIVE_ONLY = JSON.parse(await readFile(new URL('../config/live-only.json', import.meta.url), 'utf8')).projects || [];
  for (const e of LIVE_ONLY) {
    if (!e.name || !/^https:\/\//.test(e.liveUrl || '') || projects.some((x) => x.name === e.name)) { console.log('  ! skipped live-only entry', e.name); continue; }
    const p = {
      name: e.name,
      title: scrub(e.title || ''),
      liveOnly: true,
      url: '',
      homepage: e.liveUrl,
      homepageSource: 'live-only config',
      pagesUrl: '',
      product: { url: e.liveUrl, kind: 'live', label: e.productLabel || '' },
      productQr: qrSvg(e.liveUrl),
      emoji: pickEmoji(e.emoji, `${e.name} ${e.tagline || ''}`),
      description: scrub(e.tagline || ''),
      oneLinerOverride: e.oneLiner ? scrub(e.oneLiner) : '',
      summary: '', readmeFeatures: [], topics: [], languages: [],
      stars: 0, forks: 0, watchers: 0, openIssues: 0, contributors: 0, totalCommits: 0, deployments: 0, releases: 0,
      latestRelease: null, sizeKb: 0, license: '', created: null, pushed: null, commits30d: 0, readmeWords: 0,
      buildHours: null, readmeImages: [], readmeLinks: [],
      views: e.views || null, dismiss: e.dismiss || [], gpu: !!e.gpu, sources: ['live-only'],
    };
    p.features = composeFeatures(p, { coreItems: e.coreItems, replaceCoreItems: !!(e.coreItems && e.coreItems.length) }, shotsPrev[e.name]?.siteInfo || null);
    projects.push(p);
    console.log('  +', e.name, 'live-only', e.liveUrl);
  }

  // Stable share slugs: config slug, else the lowercase repo name. Unique, URL-safe, never derived from changing data.
  const RESERVED = new Set(['intro', 'end', '']);
  const slugify = (x) => String(x).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const usedSlugs = new Set(RESERVED);
  for (const p of projects) {
    const cfgSlug = p.liveOnly ? (LIVE_ONLY.find((x) => x.name === p.name) || {}).slug : (await loadFeatureConfig(p.name) || {}).slug;
    let sl = slugify(cfgSlug || p.name) || 'project', n = 2; const base = sl;
    while (usedSlugs.has(sl)) sl = `${base}-${n++}`;
    usedSlugs.add(sl); p.slug = sl;
  }

  const profileUrl = user.html_url;
  const slug = (process.env.GITHUB_REPOSITORY || '').split('/');
  const deckUrl = slug.length === 2 ? `https://${slug[0].toLowerCase()}.github.io/${slug[1]}/` : SETTINGS.deck.pagesUrl;
  const out = {
    generatedAt: new Date().toISOString(),
    owner: { login: user.login, name: user.name || user.login, url: profileUrl, avatar: user.avatar_url, publicRepos: user.public_repos },
    deck: { share: pickEmoji(['link'])[0] || null, url: deckUrl, qr: qrSvg(deckUrl), homeUrl: SETTINGS.deck.homeUrl, homeLabel: SETTINGS.deck.homeLabel, homeQr: qrSvg(SETTINGS.deck.homeUrl), emoji: EMOJI.deck.filter((n) => EMOJI.codes[n]).map((n) => ({ name: n, code: EMOJI.codes[n] })), attribution: EMOJI.attribution },
    selection: { pinnedFound: pins, windowDays: WINDOW_DAYS, deduped: dupes, hiddenCount: hidden.length, buildHours: SETTINGS.buildHours, note: 'Pinned repos first, then most active public art, products, apps, fonts, collections and sites. Infrastructure and workflow/tooling are hidden (config/exclude.json + heuristics). The GitHub repo is the single source of truth.' },
    projects,
  };
  await mkdir(new URL('../site/data/', import.meta.url), { recursive: true });
  await writeFile(new URL('../site/data/projects.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
  console.log(`Wrote ${projects.length} projects`);
}
main().catch((e) => { console.error(e); process.exit(1); });
