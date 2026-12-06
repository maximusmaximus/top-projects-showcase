// Top Projects Showcase — click-through slideshow. Pure static JS, data comes from data/projects.json
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hueOf = (name) => hash(name) % 360;
const fmt = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(n));
const ago = (iso) => { const d = (Date.now() - new Date(iso)) / 864e5; return d < 1 ? 'today' : d < 2 ? 'yesterday' : d < 60 ? `${Math.floor(d)}d ago` : `${Math.floor(d / 30)}mo ago`; };
const host = (u) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');

/* ---------- generative emblem (SVG) – unique per repo name ---------- */
function emblem(name, w = 600, h = 300, detail = 1) {
  const r = rng(hash(name)); const h0 = hueOf(name);
  const c1 = `hsl(${h0} 90% 60%)`, c2 = `hsl(${(h0 + 150) % 360} 90% 66%)`, c3 = `hsl(${(h0 + 60) % 360} 90% 55%)`;
  const id = 'g' + hash(name + w);
  let s = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}" stop-opacity=".55"/><stop offset="1" stop-color="${c2}" stop-opacity=".15"/></linearGradient><radialGradient id="${id}r"><stop offset="0" stop-color="${c2}" stop-opacity=".7"/><stop offset="1" stop-color="${c2}" stop-opacity="0"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#${id})"/>`;
  const kind = hash(name) % 4;
  const cx = w * (0.55 + r() * 0.3), cy = h * (0.35 + r() * 0.3);
  s += `<circle cx="${cx}" cy="${cy}" r="${h * 0.8}" fill="url(#${id}r)"/>`;
  if (kind === 0) { // concentric polygons
    const sides = 3 + Math.floor(r() * 5);
    for (let i = 0; i < 12 * detail; i++) { const rad = 14 + i * (h / 14); const rot = i * 0.18 + r(); const pts = Array.from({ length: sides }, (_, k) => { const a = rot + (k / sides) * Math.PI * 2; return `${(cx + Math.cos(a) * rad).toFixed(1)},${(cy + Math.sin(a) * rad).toFixed(1)}`; }).join(' '); s += `<polygon points="${pts}" fill="none" stroke="${i % 2 ? c1 : c3}" stroke-opacity="${(0.65 - i * 0.04).toFixed(2)}" stroke-width="1.4"/>`; }
  } else if (kind === 1) { // rose / spiro
    for (let j = 0; j < 3; j++) { const k = 2 + Math.floor(r() * 6), rad = h * (0.3 + j * 0.12); let d = ''; for (let t = 0; t <= 360; t += 3) { const a = t * Math.PI / 180, rr = rad * (0.55 + 0.45 * Math.cos(k * a)); d += `${t ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`; } s += `<path d="${d}Z" fill="none" stroke="${[c1, c2, c3][j]}" stroke-width="1.6" stroke-opacity=".8"/>`; }
  } else if (kind === 2) { // isometric blocks
    const n = 9 * detail; for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, sz = 14 + r() * 40; const col = [c1, c2, c3][i % 3]; s += `<g opacity="${(0.25 + r() * 0.5).toFixed(2)}"><polygon points="${x},${y} ${x + sz},${y - sz / 2} ${x + sz * 2},${y} ${x + sz},${y + sz / 2}" fill="${col}"/><polygon points="${x},${y} ${x + sz},${y + sz / 2} ${x + sz},${y + sz * 1.5} ${x},${y + sz}" fill="${col}" opacity=".6"/><polygon points="${x + sz * 2},${y} ${x + sz},${y + sz / 2} ${x + sz},${y + sz * 1.5} ${x + sz * 2},${y + sz}" fill="${col}" opacity=".35"/></g>`; }
  } else { // waves + nodes
    for (let i = 0; i < 7; i++) { let d = `M0 ${h * (0.3 + i * 0.07)}`; const amp = 12 + r() * 30, f = 1 + r() * 3, ph = r() * 6; for (let x = 0; x <= w; x += 12) d += `L${x} ${(h * (0.3 + i * 0.07) + Math.sin(x / w * f * Math.PI * 2 + ph) * amp).toFixed(1)}`; s += `<path d="${d}" fill="none" stroke="${[c1, c2, c3][i % 3]}" stroke-width="1.5" stroke-opacity=".6"/>`; }
    for (let i = 0; i < 18 * detail; i++) s += `<circle cx="${(r() * w).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="${(1.5 + r() * 4).toFixed(1)}" fill="${c2}" opacity=".7"/>`;
  }
  return s + '</svg>';
}

/* ---------- background canvas ---------- */
const cv = $('#bg'), cx = cv.getContext('2d');
let W = 0, Hh = 0, DPR = 1;
const bgState = { hue: 165, tHue: 165, mode: 0, t: 0, parts: [] };
function resize() { DPR = Math.min(devicePixelRatio || 1, 2); W = innerWidth; Hh = innerHeight; cv.width = W * DPR; cv.height = Hh * DPR; cx.setTransform(DPR, 0, 0, DPR, 0, 0); bgState.parts = Array.from({ length: Math.min(90, Math.floor(W * Hh / 16000)) }, () => ({ x: Math.random() * W, y: Math.random() * Hh, vx: (Math.random() - .5) * .4, vy: (Math.random() - .5) * .4, r: Math.random() * 2 + .6 })); }
addEventListener('resize', resize); resize();
const mouse = { x: .5, y: .5 };
addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth; mouse.y = e.clientY / innerHeight; });
function frame() {
  const b = bgState; b.t += reduce ? 0 : 0.01;
  let dh = ((b.tHue - b.hue + 540) % 360) - 180; b.hue = (b.hue + dh * 0.05 + 360) % 360;
  const h = b.hue;
  const g = cx.createLinearGradient(0, 0, W, Hh);
  g.addColorStop(0, `hsl(${h} 55% 7%)`); g.addColorStop(1, `hsl(${(h + 150) % 360} 55% 10%)`);
  cx.fillStyle = g; cx.fillRect(0, 0, W, Hh);
  const gl = cx.createRadialGradient(W * (.3 + mouse.x * .4), Hh * (.2 + mouse.y * .3), 0, W * .5, Hh * .4, Math.max(W, Hh) * .7);
  gl.addColorStop(0, `hsla(${h} 90% 55% / .22)`); gl.addColorStop(1, 'transparent'); cx.fillStyle = gl; cx.fillRect(0, 0, W, Hh);
  const m = b.mode % 4;
  cx.lineWidth = 1;
  if (m === 0) { // constellation
    for (const p of b.parts) { p.x += p.vx; p.y += p.vy; if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < 0 || p.y > Hh) p.vy *= -1; }
    for (let i = 0; i < b.parts.length; i++) { const p = b.parts[i]; cx.fillStyle = `hsla(${h + 40} 90% 75% / .8)`; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill(); for (let j = i + 1; j < b.parts.length; j++) { const q = b.parts[j], d = Math.hypot(p.x - q.x, p.y - q.y); if (d < 130) { cx.strokeStyle = `hsla(${h} 90% 70% / ${(1 - d / 130) * .35})`; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(q.x, q.y); cx.stroke(); } } }
  } else if (m === 1) { // waves
    for (let k = 0; k < 9; k++) { cx.beginPath(); for (let x = 0; x <= W; x += 14) { const y = Hh * (.35 + k * .06) + Math.sin(x * .005 + b.t * 1.5 + k) * 28 + Math.sin(x * .013 - b.t + k * 2) * 12; x ? cx.lineTo(x, y) : cx.moveTo(x, y); } cx.strokeStyle = `hsla(${h + k * 12} 90% 65% / ${.12 + k * .02})`; cx.stroke(); }
  } else if (m === 2) { // perspective grid
    const hor = Hh * .5; cx.strokeStyle = `hsla(${h} 90% 65% / .22)`;
    for (let i = -20; i <= 20; i++) { cx.beginPath(); cx.moveTo(W / 2 + i * 20, hor); cx.lineTo(W / 2 + i * 150, Hh); cx.stroke(); }
    for (let i = 0; i < 14; i++) { const z = ((i + (b.t * 2) % 1) / 14); const y = hor + (Hh - hor) * z * z; cx.beginPath(); cx.moveTo(0, y); cx.lineTo(W, y); cx.strokeStyle = `hsla(${h + 60} 90% 65% / ${.05 + z * .3})`; cx.stroke(); }
  } else { // orbits
    for (let k = 1; k < 9; k++) { const rr = k * Math.min(W, Hh) * .09; cx.beginPath(); cx.ellipse(W * .72, Hh * .45, rr * 1.5, rr * .6, b.t * .1 * (k % 2 ? 1 : -1), 0, 7); cx.strokeStyle = `hsla(${h + k * 10} 90% 65% / .16)`; cx.stroke(); const a = b.t * (1.2 / k) + k; cx.fillStyle = `hsl(${h + 60} 95% 70%)`; cx.beginPath(); cx.arc(W * .72 + Math.cos(a) * rr * 1.5 * Math.cos(b.t * .1 * (k % 2 ? 1 : -1)) , Hh * .45 + Math.sin(a) * rr * .6, 3, 0, 7); cx.fill(); }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---------- slides ---------- */
const stage = $('#stage');
let data, slides = [], cur = -1;
const seen = new Set();

function countUp(root) {
  root.querySelectorAll('[data-count]').forEach((el) => {
    const to = +el.dataset.count, suf = el.dataset.suf || '', dec = +(el.dataset.dec || 0);
    const show = (v) => { el.textContent = v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suf; };
    if (reduce) { show(to); return; }
    const t0 = performance.now(); const step = (t) => { const k = Math.min(1, (t - t0) / 1100); const v = to * (1 - Math.pow(1 - k, 3)); show(dec ? v : Math.round(v)); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
  });
}
const monthYear = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'America/Los_Angeles' }) : '');
const dayLabel = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles' }) : '');

function featuredStatsLine(f) {
  const st = f?.stats || {};
  const bits = [];
  if (st.plays != null) bits.push(`${st.plays.toLocaleString('en-US')} total plays`);
  if (st.tracks != null) bits.push(`${st.tracks} tracks`);
  if (st.playlists != null) bits.push(`${st.playlists} albums/playlists`);
  if (st.followers != null) bits.push(`${st.followers} followers`);
  return bits.join(' · ');
}
function asOfLabel(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '';
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  return fmt.format(d);
}
function scEmbed(url) {
  const u = new URL('https://w.soundcloud.com/player/');
  u.searchParams.set('url', url);
  u.searchParams.set('auto_play', 'false');
  u.searchParams.set('hide_related', 'true');
  u.searchParams.set('show_comments', 'false');
  u.searchParams.set('show_user', 'true');
  u.searchParams.set('show_reposts', 'false');
  u.searchParams.set('show_teaser', 'false');
  u.searchParams.set('visual', 'false');
  u.searchParams.set('color', '00c8a0');
  return u.href;
}
function featuredPanel(f) {
  if (!f) return '';
  const st = f.stats || {};
  const asof = asOfLabel(f.asOf);
  const stat = (n, label) => n == null ? '' : `<div class="stat"><b data-count="${n}">0</b><span>${label}</span></div>`;
  const covers = (f.covers || []).map((c) => `<a class="cover" href="${esc(c.url)}" target="_blank" rel="noopener" title="${esc(c.title)}"><img src="${esc(c.image)}" alt="${esc(c.title)} cover" width="200" height="200" loading="lazy"><span>${esc(c.title)}</span></a>`).join('');
  const samples = (f.samples || []).map((c) => `<button type="button" class="sample" data-sc-play="${esc(c.url)}" data-sc-title="${esc(c.title)}" aria-label="Play ${esc(c.title)} on SoundCloud">${c.image ? `<img src="${esc(c.image)}" alt="" width="56" height="56" loading="lazy">` : '<span class="noart" aria-hidden="true">♪</span>'}<span class="sample-meta"><b>${esc(c.title)}</b><small>${c.top && c.plays != null ? `Top track · ${c.plays.toLocaleString('en-US')} plays` : 'VOIDRIDE · SoundCloud'}</small></span><i>▶</i></button>`).join('');
  const tops = f.topTracks || [];
  const topMax = Math.max(1, ...tops.map((t) => t.plays || 0));
  const topList = tops.map((t, k) => `<li style="--w:${((t.plays || 0) / topMax * 100).toFixed(1)}%"><span class="rank">${k + 1}</span><a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.title)}</a><b>${(t.plays ?? 0).toLocaleString('en-US')}</b><i aria-hidden="true"></i></li>`).join('');
  return `
    <div class="card featured" data-featured>
      <div class="feat-head">
        ${f.avatar ? `<img class="feat-avatar" src="${esc(f.avatar)}" alt="${esc(f.name)} avatar" width="72" height="72">` : ''}
        <div class="feat-id">
          <h3>Featured artist</h3>
          <p class="feat-name">${esc(f.name)}</p>
          ${f.role ? `<p class="feat-role">${esc(f.role)}</p>` : ''}
          ${f.bio ? `<p class="feat-bio">${esc(f.bio)}</p>` : ''}
        </div>
        <a class="qr feat-head-qr" href="${esc(f.profile)}" target="_blank" rel="noopener" aria-label="QR code linking to ${esc(f.name)} on SoundCloud">${f.qr}</a>
      </div>
      ${st.plays != null ? `<div class="feat-hero"><b data-count="${st.plays}">0</b><span>total plays across ${f.tracksSummed ?? st.tracks} public tracks</span></div>` : ''}
      <div class="stats feat-stats">
        ${stat(st.likes, 'Likes')}
        ${stat(st.reposts, 'Reposts')}
        ${stat(st.comments, 'Comments')}
        ${stat(st.downloads, 'Downloads')}
        ${stat(st.followers, 'Followers')}
        ${stat(st.tracks, 'Tracks')}
        ${stat(st.playlists, 'Albums')}
      </div>
      ${asof ? `<p class="url feat-asof">Summed from public SoundCloud counts on every track · as of ${esc(asof)}${f.statsSource === 'build' ? ' · refreshed at build' : ' · committed snapshot'}</p>` : ''}
      ${topList ? `<h3>Top tracks by plays</h3><ol class="toptracks">${topList}</ol>` : ''}
      <h3>Play a sample</h3>
      <div class="samples">${samples}</div>
      <div class="sc-player" hidden><iframe title="SoundCloud player" loading="lazy" allow="autoplay; encrypted-media" referrerpolicy="no-referrer-when-downgrade"></iframe></div>
      <h3>Cover art</h3>
      <div class="covers">${covers}</div>
      <p class="url feat-link">Scan the QR or open <a href="${esc(f.profile)}" target="_blank" rel="noopener">${esc(host(f.profile))}</a></p>
    </div>`;
}

const SRC_LABEL = { live: 'Live site', readme: 'From the README', github: 'GitHub repository page' };
function shotFrame(p, v, cls = '') {
  if (!v) return `<div class="frame ${cls} noshot">${emblem(p.name, 640, 400)}<span class="big">${esc(p.name)}</span></div>`;
  const mobile = v.device === 'mobile';
  return `<figure class="frame ${mobile ? 'phone' : ''} ${cls}"><div class="chrome" aria-hidden="true"><i></i><i></i><i></i><span>${esc(host(v.url))}</span></div><img src="${esc(v.image)}" alt="Screenshot: ${esc(p.name)} — ${esc(v.title)}" loading="lazy" decoding="async"></figure>`;
}
function gallery(p) {
  const sh = p.shots; const views = sh?.views || [];
  if (!views.length) return `<div class="card gallery"><h3>Screens</h3>${shotFrame(p, null)}<p class="url">No screenshots yet. They are captured at build time.</p></div>`;
  const thumbs = views.map((v, k) => `<button type="button" class="gthumb${k ? '' : ' on'}" data-shot="${k}" aria-label="Show ${esc(v.title)}"><img src="${esc(v.image)}" alt="" loading="lazy"><span>${esc(v.title)}</span></button>`).join('');
  const v0 = views[0];
  return `<div class="card gallery" data-gallery='${esc(JSON.stringify(views.map((v) => ({ t: v.title, u: v.url, i: v.image, d: v.device, b: v.blurred }))))}'>
    <div class="ghead"><h3>Screens · ${views.length}</h3><span class="pill">${esc(SRC_LABEL[sh.source] || sh.source)}${sh.stale ? ' · previous capture' : ''}</span></div>
    <div class="gmain">${shotFrame(p, v0)}</div>
    <div class="gcap"><b class="gtitle">${esc(v0.title)}</b><a class="glink" href="${esc(v0.url)}" target="_blank" rel="noopener">Open this view ↗</a><small class="gnote">${v0.blurred ? 'address-like text blurred · ' : ''}captured ${esc(dayLabel(sh.capturedAt))}</small></div>
    <div class="gthumbs">${thumbs}</div>
  </div>`;
}

function coreItems(p) {
  const f = (p.features || []).slice(0, 6).map((x) => ({ title: x.title, text: x.text }));
  const extra = [];
  if (p.featured) extra.push({ title: `Featured artist: ${p.featured.name}`, text: [p.featured.role, featuredStatsLine(p.featured)].filter(Boolean).join(' — ') });
  if (!f.length && p.summary) extra.push({ title: 'What it is', text: p.summary });
  if (p.buildHours) extra.push({ title: 'Build effort', text: `About ${p.buildHours.hours} hours across ${p.buildHours.sessions} work sessions, estimated from ${p.buildHours.commitsCounted} commits.` });
  if (p.homepage) extra.push({ title: 'Live site', text: host(p.homepage) });
  return [...f, ...extra].slice(0, Math.max(6, f.length));
}

function buildHoursCard(p) {
  const b = p.buildHours;
  if (!b) return '';
  const months = (b.monthly || []).slice(-12); const mx = Math.max(0.1, ...months.map((m) => m.hours));
  const range = b.first && b.last ? `${dayLabel(b.first)} → ${dayLabel(b.last)}` : '';
  return `<div class="card hours">
    <div class="hours-num"><b data-count="${b.hours}" data-dec="1">0</b><span>est. build hours, from commit history</span></div>
    <p class="hours-meta"><span><b>${b.sessions}</b> sessions</span><span>${esc(range)}</span></p>
    ${months.length > 1 ? `<div class="hbars" aria-label="Estimated hours per month">${months.map((m, k) => `<i title="${esc(m.month)}: ${m.hours} h" style="height:${Math.max(6, (m.hours / mx) * 100)}%;animation-delay:${k * 40}ms"></i>`).join('')}</div><div class="spark-cap"><span>${esc(monthYear(months[0].month + '-15'))}</span><span>hours / month</span><span>${esc(monthYear(months[months.length - 1].month + '-15'))}</span></div>` : ''}
    <p class="hours-how">Commits per author grouped into sessions (gap ≤ ${Math.round(b.gapMinutes / 60 * 10) / 10} h) + ${b.sessionAllowanceMinutes} min per session${b.truncated ? ' · history truncated' : ''}. An estimate, not a timesheet.</p>
  </div>`;
}

function statGrid(p) {
  const t = (n, label, suf = '') => n == null ? '' : `<div class="stat"><b data-count="${n}"${suf ? ` data-suf="${suf}"` : ''}>0</b><span>${label}</span></div>`;
  return `<div class="stats stats8">
    ${t(p.stars, 'Stars')}${t(p.forks, 'Forks')}${t(p.watchers, 'Watchers')}${t(p.openIssues, 'Open issues')}
    ${t(p.contributors, 'Contributors')}${t(p.totalCommits, 'Total commits')}${t(Math.min(p.commits30d, 100), 'Commits · 30d', p.commits30d >= 100 ? '+' : '')}${t(p.releases, 'Releases')}
  </div>`;
}
function metaRow(p) {
  const m = [];
  if (p.created) m.push(['Created', dayLabel(p.created)]);
  if (p.pushed) m.push(['Last push', ago(p.pushed)]);
  if (p.latestRelease) m.push(['Latest release', `${p.latestRelease.tag} · ${dayLabel(p.latestRelease.date)}`]);
  if (p.sizeKb != null) m.push(['Repo size', `${(p.sizeKb / 1024).toFixed(1)} MB`]);
  if (p.pagesStatus) m.push(['GitHub Pages', p.pagesStatus]);
  if (p.deployments) m.push(['Deployments', p.deployments.toLocaleString('en-US')]);
  if (p.readmeWords) m.push(['README', `${p.readmeWords.toLocaleString('en-US')} words`]);
  if (p.license) m.push(['License', p.license]);
  return `<dl class="meta">${m.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
}
const STEPS = ['Overview', 'Core items', 'Screens'];
const stepDots = () => `<div class="steps" role="group" aria-label="Slide steps">${STEPS.map((n, k) => `<button type="button" class="stepdot" data-step-go="${k}" aria-label="Step ${k + 1}: ${n}"><i>${k + 1}</i><span>${n}</span></button>`).join('')}<small class="stephint">click to continue</small></div>`;

function projectSlide(p, i, total) {
  const el = document.createElement('section'); el.className = 'slide project' + (p.featured ? ' has-featured' : ''); el.setAttribute('aria-label', p.name);
  el.dataset.step = '0';
  el.style.setProperty('--h', hueOf(p.name));
  const items = coreItems(p);
  const tag = p.description || p.summary || 'Public GitHub project';
  const repoQr = `<div class="card qrcard">
      <a class="qr" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="QR code linking to ${esc(p.name)} on GitHub">${p.qr}</a>
      <p>Scan to open <b>${esc(p.name)}</b><br><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(host(p.url))}</a>
      ${p.homepage ? `<br><a href="${esc(p.homepage)}" target="_blank" rel="noopener">${esc(host(p.homepage))}</a>` : ''}</p>
      ${p.homepage && p.homepageQr ? `<a class="qr qr2" href="${esc(p.homepage)}" target="_blank" rel="noopener" aria-label="QR code linking to the ${esc(p.name)} live site">${p.homepageQr}</a>` : ''}
    </div>`;
  const first = (p.shots?.views || []).find((v) => v.device !== 'mobile') || (p.shots?.views || [])[0];
  const mob = (p.shots?.views || []).find((v) => v.device === 'mobile');
  const hero = `<div class="card shothero">
      <div class="ghead"><h3>${p.shots ? esc(SRC_LABEL[p.shots.source] || 'Screens') : 'Preview'}</h3>${p.shots ? `<span class="pill">${p.shots.views.length} screens · step 3</span>` : ''}</div>
      <div class="herostack">${shotFrame(p, first)}${mob && mob !== first ? shotFrame(p, mob, 'mini-phone') : ''}</div>
    </div>`;
  el.innerHTML = `
  <div class="col">
    <div class="kicker"><span>Project ${String(i + 1).padStart(2, '0')} / ${total}</span>${p.sources.map((s) => `<span class="pill">${s === 'pinned' ? '📌 pinned' : s === 'always' ? '★ always shown' : '⚡ most active'}</span>`).join('')}${p.featured ? `<span class="pill">featured: ${esc(p.featured.name)}</span>` : ''}<span>updated ${ago(p.pushed)}</span></div>
    <h1 class="name">${esc(p.name)}</h1>
    <p class="tag">${esc(tag)}</p>
    <div class="linkrow">
      <a class="btn primary" href="${esc(p.url)}" target="_blank" rel="noopener">View repository ↗</a>
      ${p.homepage ? `<a class="btn" href="${esc(p.homepage)}" target="_blank" rel="noopener">Live site ↗</a>` : ''}
      ${p.featured?.profile ? `<a class="btn" href="${esc(p.featured.profile)}" target="_blank" rel="noopener">${esc(p.featured.name)} on SoundCloud ↗</a>` : ''}
    </div>
    ${stepDots()}
    <div class="swap">
      <div class="intro">
        ${buildHoursCard(p)}
        ${statGrid(p)}
        ${metaRow(p)}
        <button class="hint" data-act="open" type="button"><i>＋</i> Click to reveal ${items.length} core items</button>
      </div>
      <div class="core">
        <div class="coretitle"><h2>Core items</h2><small>click an item to spotlight it · click the slide for screens</small></div>
        ${p.summary ? `<p class="summary">${esc(p.summary)}</p>` : ''}
        <div class="items">${items.map((it, k) => `<button class="item" style="--i:${k}" type="button" data-item><span class="n">${String(k + 1).padStart(2, '0')}</span><h4>${esc(it.title)}</h4><p>${esc(it.text)}</p></button>`).join('')}</div>
      </div>
    </div>
    ${p.featured ? repoQr.replace('card qrcard', 'card qrcard compact') : ''}
  </div>
  <div class="col visual">
    <div class="vis-a">${p.featured ? featuredPanel(p.featured) : hero + repoQr}</div>
    <div class="vis-b">${gallery(p)}${p.featured ? '' : repoQr}</div>
  </div>`;
  return el;
}

function titleSlide() {
  const el = document.createElement('section'); el.className = 'slide hero'; el.setAttribute('aria-label', 'Title');
  const o = data.owner, n = data.projects.length;
  el.innerHTML = `
  <div class="col">
    <div class="kicker"><span>Interactive showcase</span><span class="pill">${n} projects</span><span class="pill">auto-built from GitHub</span></div>
    <h1 class="name">Top Projects<br>by ${esc(o.name)}</h1>
    <p class="tag">Pinned and most-active public repositories — one slide each. Every repo on GitHub is the single source of truth: stats, estimated build hours, README highlights and real screenshots are refreshed automatically at build time.</p>
    <div class="linkrow"><a class="btn primary" href="${esc(o.url)}" target="_blank" rel="noopener">@${esc(o.login)} on GitHub ↗</a><span class="url">${esc(host(o.url))}</span></div>
    <div class="linkrow"><button class="btn" data-go="1" type="button">Start the tour →</button><span class="hint"><i>→</i> or press the right arrow key</span></div>
    <div class="card qrcard" style="max-width:420px"><a class="qr" href="${esc(o.url)}" target="_blank" rel="noopener" aria-label="QR code linking to the GitHub profile">${o.qr}</a><p>Scan for the GitHub profile<br><a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(host(o.url))}</a></p></div>
  </div>
  <div class="col"><div class="heroart">${data.projects.map((p, k) => `<a class="mini" href="#/${k + 1}" data-go="${k + 1}" style="--h:${hueOf(p.name)}">${emblem(p.name, 120, 120, 0.4)}<span>${esc(p.name)}</span></a>`).join('')}</div>
    <p class="url">Generated ${new Date(data.generatedAt).toUTCString()} · window ${data.selection.windowDays} days</p></div>`;
  return el;
}
function endSlide() {
  const el = document.createElement('section'); el.className = 'slide hero'; el.setAttribute('aria-label', 'Closing');
  const o = data.owner;
  el.innerHTML = `
  <div class="col">
    <div class="kicker"><span>That’s the tour</span></div>
    <h1 class="name">Explore<br>every repo</h1>
    <p class="tag">Everything here is public and open. Pick a project to dive in, or follow the profile for what ships next.</p>
    <div class="linkrow"><a class="btn primary" href="${esc(o.url)}" target="_blank" rel="noopener">@${esc(o.login)} on GitHub ↗</a><span class="url">${esc(host(o.url))}</span></div>
    <div class="card qrcard" style="max-width:420px"><a class="qr" href="${esc(o.url)}" target="_blank" rel="noopener" aria-label="QR code linking to the GitHub profile">${o.qr}</a><p>Scan for the GitHub profile<br><a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(host(o.url))}</a></p></div>
    <button class="btn" data-go="0" type="button">↺ Restart</button>
  </div>
  <div class="col"><div class="card"><h3>All projects</h3><ul class="endlist">${data.projects.map((p) => `<li><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}<span>↗</span></a></li>`).join('')}</ul></div></div>`;
  return el;
}

function labelOf(i) { return i === 0 ? 'Intro' : i === slides.length - 1 ? 'End' : data.projects[i - 1].name; }

function build() {
  slides = [titleSlide(), ...data.projects.map((p, i) => projectSlide(p, i, data.projects.length)), endSlide()];
  slides.forEach((s) => { stage.appendChild(s); setStep(s, 0); });
  $('#owner-label').textContent = '@' + data.owner.login;
  const names = slides.map((_, i) => labelOf(i));
  $('#thumbs').innerHTML = names.map((n, i) => `<button class="thumb" role="tab" data-go="${i}" aria-label="${esc(n)}" style="--h:${i === 0 || i === names.length - 1 ? 200 : hueOf(n)}">${emblem(i === 0 ? 'intro' : i === names.length - 1 ? 'end' : n, 88, 50, 0.3)}<span>${esc(n)}</span></button>`).join('');
  $('#dots').innerHTML = names.map((n, i) => `<button data-go="${i}" aria-label="Go to ${esc(n)}" title="${esc(n)}"></button>`).join('');
  $('#overview-grid').innerHTML = names.map((n, i) => `<button class="ov" data-go="${i}" style="--h:${i === 0 || i === names.length - 1 ? 200 : hueOf(n)}">${emblem(n + i, 300, 190, 0.6)}<b>${esc(n)}</b><small>${i === 0 ? 'Title' : i === names.length - 1 ? 'Closing' : 'Slide ' + (i + 1)}</small></button>`).join('');
}

function go(i, { instant } = {}) {
  i = Math.max(0, Math.min(slides.length - 1, i));
  if (i === cur) return;
  slides.forEach((s, k) => { s.classList.toggle('active', k === i); s.classList.toggle('before', k < i); if (k !== i) setStep(s, 0); s.toggleAttribute('inert', k !== i); });
  cur = i; seen.add(i);
  const s = slides[i]; s.scrollTop = 0;
  const p = data.projects[i - 1];
  const hue = p ? hueOf(p.name) : 165 + (i ? 60 : 0);
  document.documentElement.style.setProperty('--h', hue); bgState.tHue = hue; bgState.mode = i;
  $('#counter').innerHTML = `<b>${String(i + 1).padStart(2, '0')}</b> / ${String(slides.length).padStart(2, '0')} · ${esc(labelOf(i))}`;
  $('#bar').style.width = (i / (slides.length - 1)) * 100 + '%';
  $('#dots').querySelectorAll('button').forEach((b, k) => { b.classList.toggle('on', k === i); b.classList.toggle('seen', seen.has(k)); });
  $('#thumbs').querySelectorAll('.thumb').forEach((b, k) => { b.classList.toggle('on', k === i); b.setAttribute('aria-selected', k === i); if (k === i) b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }); });
  $('#prev').disabled = i === 0; $('#next').disabled = i === slides.length - 1;
  if (location.hash !== `#/${i}`) history.replaceState(null, '', `#/${i}`);
  setTimeout(() => countUp(s), 250);
}
function setStep(s, n) {
  if (!s?.classList.contains('project')) return;
  n = Math.max(0, Math.min(2, n));
  s.dataset.step = String(n);
  s.classList.toggle('open', n >= 1);
  s.classList.toggle('shots', n === 2);
  s.querySelectorAll('.stepdot').forEach((d, k) => { d.classList.toggle('on', k === n); d.classList.toggle('done', k < n); d.setAttribute('aria-pressed', k === n); });
  const hint = s.querySelector('.stephint'); if (hint) hint.textContent = n < 2 ? 'click to continue' : 'click again for the next slide';
  if (n === 1) s.querySelectorAll('.item').forEach((x) => x.classList.remove('on'));
  if (n === 2 && innerWidth <= 900) s.querySelector('.vis-b')?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
}
// One click / Space / Enter = one step: overview → core items → screens → next slide.
function advance() {
  const s = slides[cur];
  if (!s?.classList.contains('project')) { go(cur + 1); return; }
  const n = +s.dataset.step || 0;
  if (n < 2) setStep(s, n + 1); else go(cur + 1);
}
const toggle = (force) => { const s = slides[cur]; if (!s?.classList.contains('project')) return; const n = +s.dataset.step || 0; setStep(s, force === false ? n - 1 : force === true ? n + 1 : n === 0 ? 1 : 0); };

/* ---------- input ---------- */

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-sc-play]');
  if (!btn) return;
  e.preventDefault();
  e.stopPropagation();
  const box = btn.closest('[data-featured]');
  if (!box) return;
  box.querySelectorAll('.sample').forEach((b) => b.classList.toggle('on', b === btn));
  const hold = box.querySelector('.sc-player');
  const frame = hold.querySelector('iframe');
  hold.hidden = false;
  const src = scEmbed(btn.dataset.scPlay);
  if (frame.src !== src) {
    frame.title = `SoundCloud player — ${btn.dataset.scTitle || 'VOIDRIDE'}`;
    frame.src = src;
  }
  hold.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}, true);

document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); closeOverlays(); go(+g.dataset.go); return; }
  if (e.target.closest('a, iframe, .qr, [data-sc-play], .featured, .sc-player')) return; // links, QR codes and embeds never count
  const sg = e.target.closest('[data-step-go]');
  if (sg) { e.stopPropagation(); setStep(slides[cur], +sg.dataset.stepGo); return; }
  const th = e.target.closest('[data-shot]');
  if (th) { e.stopPropagation(); showShot(th); return; }
  const it = e.target.closest('[data-item]');
  if (it) { e.stopPropagation(); const on = it.classList.contains('on'); it.parentElement.querySelectorAll('.item').forEach((x) => x.classList.remove('on')); if (!on) it.classList.add('on'); return; }
  if (e.target.closest('.slide.active.project')) advance();
});
function showShot(btn) {
  const g = btn.closest('[data-gallery]'); if (!g) return;
  const views = JSON.parse(g.dataset.gallery); const v = views[+btn.dataset.shot]; if (!v) return;
  g.querySelectorAll('.gthumb').forEach((b) => b.classList.toggle('on', b === btn));
  const fr = g.querySelector('.gmain .frame');
  fr.classList.toggle('phone', v.d === 'mobile');
  const img = fr.querySelector('img'); img.src = v.i; img.alt = `Screenshot: ${v.t}`;
  fr.querySelector('.chrome span').textContent = host(v.u);
  g.querySelector('.gtitle').textContent = v.t;
  g.querySelector('.glink').href = v.u;
  const note = g.querySelector('.gnote'); note.textContent = note.textContent.replace(/^address-like text blurred · /, '');
  if (v.b) note.textContent = 'address-like text blurred · ' + note.textContent;
}
$('#prev').onclick = () => go(cur - 1); $('#next').onclick = () => go(cur + 1);
const ov = $('#overview'), help = $('#help');
function closeOverlays() { ov.hidden = true; help.hidden = true; }
$('#btn-grid').onclick = () => { ov.hidden = !ov.hidden; };
$('#btn-help').onclick = () => { help.hidden = !help.hidden; };
$('#help-close').onclick = closeOverlays;
[ov, help].forEach((o) => o.addEventListener('click', (e) => { if (e.target === o) closeOverlays(); }));
$('#btn-thumbs').onclick = () => document.body.classList.toggle('nothumbs');
$('#btn-full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (k === 'ArrowRight' || k === 'PageDown') go(cur + 1);
  else if (k === 'ArrowLeft' || k === 'PageUp') go(cur - 1);
  else if (k === 'Home') go(0); else if (k === 'End') go(slides.length - 1);
  else if ((k === ' ' || k === 'Enter') && !e.target.closest('a,button,iframe')) { e.preventDefault(); advance(); }
  else if (k === 'ArrowDown') toggle(true); else if (k === 'ArrowUp') toggle(false);
  else if (k === 'g' || k === 'G') ov.hidden = !ov.hidden;
  else if (k === 't' || k === 'T') document.body.classList.toggle('nothumbs');
  else if (k === 'f' || k === 'F') $('#btn-full').click();
  else if (k === '?') help.hidden = !help.hidden;
  else if (k === 'Escape') { if (!ov.hidden || !help.hidden) closeOverlays(); else setStep(slides[cur], 0); }
  else if (/^[1-9]$/.test(k)) go(+k);
});
let tx = 0, ty = 0, tt = 0;
addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; tx = t.clientX; ty = t.clientY; tt = Date.now(); }, { passive: true });
addEventListener('touchend', (e) => { const t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - tt < 700) { go(cur + (dx < 0 ? 1 : -1)); } }, { passive: true });
addEventListener('hashchange', () => { const m = location.hash.match(/#\/(\d+)/); if (m) go(+m[1]); });

fetch('data/projects.json', { cache: 'no-cache' }).then((r) => r.json()).then((d) => {
  data = d; build();
  const m = location.hash.match(/#\/(\d+)/); go(m ? +m[1] : 0);
}).catch((e) => { stage.innerHTML = `<p class="noscript">Could not load project data (${esc(e.message)}). <a href="https://github.com">GitHub</a></p>`; });
