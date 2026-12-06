// Shared helpers for build-data.mjs and merge-site.mjs (no network here).

// ---- privacy scrubbing --------------------------------------------------------------
export function scrub(s) {
  return String(s ?? '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{16,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,})\b/g, '[redacted]')
    .replace(/\b0x[a-fA-F0-9]{16,}\b/g, '[address]')
    .replace(/\bpoa1[1-9A-HJ-NP-Za-km-z]{20,}\b/g, '[address]')
    .replace(/\b[a-fA-F0-9]{40,}\b/g, '[hash]')
    .replace(/\b(bc1|[13])[a-km-zA-HJ-NP-Z1-9]{25,60}\b/g, '[address]')
    .replace(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g, (m) => (/\d/.test(m) && /[a-z]/.test(m) && /[A-Z]/.test(m) ? '[address]' : m))
    .replace(/\b[A-Za-z0-9+/_-]{40,}={0,2}/g, (m) => (/^https?:/.test(m) ? m : '[redacted]'))
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[ip]')
    .replace(/(api[_-]?key|secret|token|password|passphrase|mnemonic)\s*[:=]\s*\S+/gi, '$1=[redacted]');
}
export const RISKY = /(\[email\]|\[redacted\]|\[address\]|\[hash\]|\[ip\]|private key|seed phrase|mnemonic|secret|password|passphrase|credential|wallet|api[_ -]?key|\bkey\b|token|pairing|login|\?key=|chmod|\.env)/i;
const tidy = (s) => scrub(String(s ?? '').replace(/\s+/g, ' ').trim());

// ---- build hours from commit history ---------------------------------------------------
// commits: [{ t: epochMs, a: authorKey }]
export function buildHours(commits, { gapMinutes = 120, sessionAllowanceMinutes = 30 } = {}) {
  const gap = gapMinutes * 60e3, allow = sessionAllowanceMinutes * 60e3;
  const byAuthor = new Map();
  for (const c of commits) {
    if (!Number.isFinite(c.t)) continue;
    if (!byAuthor.has(c.a)) byAuthor.set(c.a, []);
    byAuthor.get(c.a).push(c.t);
  }
  let ms = 0, sessions = 0;
  const monthly = new Map();
  for (const ts of byAuthor.values()) {
    ts.sort((x, y) => x - y);
    let start = ts[0], last = ts[0];
    const close = () => {
      const span = last - start + allow;
      ms += span; sessions++;
      const k = new Date(start).toISOString().slice(0, 7);
      monthly.set(k, (monthly.get(k) || 0) + span);
    };
    for (let i = 1; i < ts.length; i++) {
      if (ts[i] - last <= gap) last = ts[i];
      else { close(); start = last = ts[i]; }
    }
    if (ts.length) close();
  }
  const all = commits.map((c) => c.t).filter(Number.isFinite).sort((x, y) => x - y);
  return {
    hours: Math.round((ms / 36e5) * 10) / 10,
    sessions,
    commitsCounted: all.length,
    authors: byAuthor.size,
    first: all.length ? new Date(all[0]).toISOString() : null,
    last: all.length ? new Date(all[all.length - 1]).toISOString() : null,
    monthly: [...monthly.entries()].sort().map(([month, v]) => ({ month, hours: Math.round((v / 36e5) * 10) / 10 })),
    gapMinutes, sessionAllowanceMinutes,
  };
}

// ---- core items: curated override + README + live site + releases + topics -------------
export const LOCALPATH = /(\/mnt\/|\b[A-Z]:[\\/]|\/home\/|~\/|\/Users\/)/;
const OPSY = /\b(copyright|licens|hosting|deploy|static assets|cache|git history|ports?|data|install|setup|environment|health|backup|average play time|quick start|troubleshoot|contributing|changelog|requirements|architecture|startup|container|chain mode|waiting on)\b/i;
const overlap = (a, b) => { const A = new Set(a.split(' ').filter((w) => w.length > 2)), B = new Set(b.split(' ').filter((w) => w.length > 2)); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.min(A.size, B.size); };
export function composeFeatures(p, override = {}, siteInfo = null) {
  const out = [];
  const seen = [];
  const drop = (override.drop || []).map((d) => new RegExp(d, 'i'));
  const norm = (t) => String(t).toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const push = (title, text, source) => {
    title = tidy(title).replace(/[:.]$/, ''); text = tidy(text);
    if (!title || title.length > 60 || !text || text.length < 12) return;
    if (RISKY.test(title + ' ' + text) || LOCALPATH.test(text) || /poa1/i.test(title + text)) return;
    if (source !== 'curated' && (OPSY.test(title) || drop.some((r) => r.test(title)))) return;
    const k = norm(title), tk = norm(text).slice(0, 48);
    if (!k || seen.some((s) => s.k === k || s.k.includes(k) || k.includes(s.k) || s.tk === tk || (s.words && overlap(s.words, k) >= 0.6))) return;
    seen.push({ k, tk, words: k }); out.push({ title, text: text.slice(0, 200), source });
  };
  for (const it of override.coreItems || []) push(it.title, it.text, 'curated');
  if (!override.replaceCoreItems) {
    for (const it of p.readmeFeatures || []) push(it.title, it.text, 'readme');
    if (siteInfo) {
      for (const s of siteInfo.sections || []) if (s.heading && s.text) push(s.heading, s.text, 'live site');
      if (siteInfo.description && out.length < 6) push('On the live site', siteInfo.description, 'live site');
    }
    if (p.latestRelease && out.length < 8) push(`Latest release ${p.latestRelease.tag}`, `${p.latestRelease.name || p.latestRelease.tag} · ${p.latestRelease.date.slice(0, 10)} · ${p.releases} release${p.releases === 1 ? '' : 's'} published`, 'releases');
    if (p.topics?.length && out.length < 8) push('Topics', p.topics.join(', '), 'topics');
  }
  return out.slice(0, 8);
}
