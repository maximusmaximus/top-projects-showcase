#!/usr/bin/env node
// Builds site/data/projects.json from the PUBLIC GitHub API.
// Pinned repos first, then most-active repos, de-duplicated by repo (the repo is the source of truth).
// Uses GITHUB_TOKEN if present (for GraphQL pinned items + rate limits). Never writes the token anywhere.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const qrcode = require('./qrcode.cjs');

const OWNER = process.env.SHOWCASE_OWNER || process.env.GITHUB_REPOSITORY_OWNER || 'maximusmaximus';
const SELF = (process.env.GITHUB_REPOSITORY || '').split('/')[1] || 'top-projects-showcase';
const MAX = Number(process.env.SHOWCASE_MAX || 10);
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
async function pinned() {
  if (!TOKEN) return [];
  const q = `{ user(login:"${OWNER}") { pinnedItems(first:10, types:REPOSITORY) { nodes { ... on Repository { name isPrivate } } } } }`;
  const r = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q }) });
  if (!r.ok) return [];
  const j = await r.json();
  return (j.data?.user?.pinnedItems?.nodes || []).filter((n) => n && !n.isPrivate).map((n) => n.name);
}

// ---- privacy scrubbing for README text -------------------------------------------------
export function scrub(s) {
  return String(s)
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{16,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,})\b/g, '[redacted]')
    .replace(/\b0x[a-fA-F0-9]{16,}\b/g, '[address]')
    .replace(/\b[a-fA-F0-9]{40,}\b/g, '[hash]')
    .replace(/\b(bc1|[13])[a-km-zA-HJ-NP-Z1-9]{25,60}\b/g, '[address]')
    .replace(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g, (m) => (/\d/.test(m) && /[a-z]/.test(m) && /[A-Z]/.test(m) ? '[address]' : m))
    .replace(/\b[A-Za-z0-9+/_-]{40,}={0,2}/g, (m) => (/^https?:/.test(m) ? m : '[redacted]'))
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[ip]')
    .replace(/(api[_-]?key|secret|token|password|passphrase|mnemonic)\s*[:=]\s*\S+/gi, '$1=[redacted]');
}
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

function parseHydration(html) {
  const at = html.indexOf('window.__sc_hydration');
  if (at < 0) throw new Error('SoundCloud hydration not found');
  const eq = html.indexOf('=', at);
  let i = eq + 1;
  while (html[i] && /\s/.test(html[i])) i++;
  if (html[i] !== '[') throw new Error('SoundCloud hydration is not an array');
  let depth = 0, inStr = false, esc = false;
  for (let j = i; j < html.length; j++) {
    const c = html[j];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '[') depth++;
    else if (c === ']') {
      depth--;
      if (depth === 0) return JSON.parse(html.slice(i, j + 1));
    }
  }
  throw new Error('SoundCloud hydration truncated');
}

async function refreshSoundCloudFeature(feat) {
  const fallback = feat.statsFallback || {};
  const base = {
    name: feat.name,
    role: feat.role || '',
    bio: scrub(feat.bio || ''),
    profile: feat.profile,
    avatar: feat.avatar || '',
    covers: (feat.covers || []).filter((c) => SC_OK.test(c.url)),
    samples: (feat.samples || []).filter((c) => SC_OK.test(c.url)),
    stats: {
      tracks: fallback.tracks,
      playlists: fallback.playlists,
      followers: fallback.followers,
      following: fallback.following,
    },
    asOf: fallback.asOf,
    statsSource: 'fallback',
  };
  if (!feat.profile || !SC_OK.test(feat.profile)) return base;
  try {
    const r = await fetch(feat.profile, { headers: { 'User-Agent': 'top-projects-showcase', Accept: 'text/html' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const html = await r.text();
    const hydra = parseHydration(html);
    const user = (hydra.find((x) => x && x.hydratable === 'user') || {}).data;
    if (!user || typeof user.track_count !== 'number') throw new Error('no public user counts');
    // Only copy counts that SoundCloud shows on the public profile.
    // Do not estimate or invent plays / likes received — those are not public totals.
    base.stats = {
      tracks: user.track_count,
      playlists: user.playlist_count,
      followers: user.followers_count,
      following: user.followings_count,
    };
    base.asOf = new Date().toISOString();
    base.statsSource = 'live';
    if (user.username) base.name = String(user.username);
    console.log('  featured SoundCloud', feat.profile, JSON.stringify(base.stats), base.statsSource);
  } catch (e) {
    console.log('  featured SoundCloud fallback:', e.message);
  }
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

  const projects = [];
  for (const name of picked) {
    const r = byName.get(name);
    const [langs, topics, readme, weeks] = await Promise.all([
      api(`/repos/${OWNER}/${name}/languages`),
      api(`/repos/${OWNER}/${name}/topics`),
      fetch(`https://api.github.com/repos/${OWNER}/${name}/readme`, { headers: { ...H, Accept: 'application/vnd.github.raw+json' } }).then((x) => (x.ok ? x.text() : '')),
      api(`/repos/${OWNER}/${name}/stats/commit_activity`, { retries: 4 }),
    ]);
    const total = Object.values(langs || {}).reduce((a, b) => a + b, 0) || 1;
    const languages = Object.entries(langs || {}).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([lang, bytes]) => ({ name: lang, pct: Math.round((bytes / total) * 1000) / 10 }));
    const rd = parseReadme(readme);
    const url = r.html_url;
    const home = r.homepage && /^https?:\/\//.test(r.homepage) ? r.homepage : '';
    projects.push({
      name: r.name,
      url,
      homepage: home,
      qr: qrSvg(url),
      homepageQr: home ? qrSvg(home) : '',
      description: (scrub(r.description || '').replace(/[\s,.;]*(?:commercial licensing|contact|email)?:?\s*\[email\]\.?/gi, '').trim()) || rd.summary.slice(0, 140),
      summary: rd.summary,
      features: rd.features,
      topics: (topics?.names || []).slice(0, 8),
      languages,
      stars: r.stargazers_count,
      forks: r.forks_count,
      watchers: r.subscribers_count ?? r.watchers_count,
      openIssues: r.open_issues_count,
      sizeKb: r.size,
      license: r.license?.spdx_id && r.license.spdx_id !== 'NOASSERTION' ? r.license.spdx_id : '',
      created: r.created_at,
      pushed: r.pushed_at,
      commits30d: commitsBy[name] ?? 0,
      weekly: Array.isArray(weeks) ? weeks.map((w) => w.total) : [],
      sources: sources[name],
    });
    const featCfg = await loadFeatureConfig(name);
    if (featCfg && featCfg.featured) {
      const featured = featCfg.featured.source === 'soundcloud'
        ? await refreshSoundCloudFeature(featCfg.featured)
        : { ...featCfg.featured, bio: scrub(featCfg.featured.bio || ''), qr: featCfg.featured.profile ? qrSvg(featCfg.featured.profile) : '', statsSource: 'fallback', asOf: featCfg.featured.statsFallback?.asOf, stats: featCfg.featured.statsFallback };
      projects[projects.length - 1].featured = featured;
    }
    console.log('  +', name, sources[name].join('+'), `${commitsBy[name]} commits/30d`);
  }

  const profileUrl = user.html_url;
  const out = {
    generatedAt: new Date().toISOString(),
    owner: { login: user.login, name: user.name || user.login, url: profileUrl, avatar: user.avatar_url, publicRepos: user.public_repos, qr: qrSvg(profileUrl) },
    selection: { pinnedFound: pins, windowDays: WINDOW_DAYS, deduped: dupes, hidden, note: 'Pinned repos first, then most active public art, products, apps, fonts, collections and sites. Infrastructure and workflow/tooling are hidden (config/exclude.json + heuristics). The GitHub repo is the single source of truth.' },
    projects,
  };
  await mkdir(new URL('../site/data/', import.meta.url), { recursive: true });
  await writeFile(new URL('../site/data/projects.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
  console.log(`Wrote ${projects.length} projects`);
}
main().catch((e) => { console.error(e); process.exit(1); });
