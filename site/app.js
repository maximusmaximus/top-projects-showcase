// Top Projects Showcase — click-through slideshow. Pure static JS, data comes from data/projects.json
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const LANG = { JavaScript:'#f1e05a', TypeScript:'#3178c6', Python:'#3572a5', HTML:'#e34c26', CSS:'#a56bff', Shell:'#89e051', Solidity:'#aa6746', Rust:'#dea584', Go:'#00add8', 'C++':'#f34b7d', C:'#9aa0a6', Java:'#b07219', Swift:'#f05138', Ruby:'#cc342d', GLSL:'#5686a5', Vue:'#41b883', Svelte:'#ff3e00', Dockerfile:'#384d54', PowerShell:'#4f7fd0', Jupyter:'#da5b0b', 'Jupyter Notebook':'#da5b0b', Makefile:'#427819', Kotlin:'#a97bff', PHP:'#4f5d95', Lua:'#3da5ff', SCSS:'#c6538c' };
const langColor = (n, i) => LANG[n] || `hsl(${(hash(n) % 360)} 70% 60%)`;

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

/* ---------- donut ---------- */
function donut(langs) {
  const R = 40, C = 2 * Math.PI * R; let off = 0;
  const segs = langs.map((l, i) => { const len = (l.pct / 100) * C; const el = `<circle r="${R}" cx="50" cy="50" fill="none" stroke="${langColor(l.name, i)}" stroke-width="14" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 50 50)" class="seg"/>`; off += len; return el; }).join('');
  return `<svg viewBox="0 0 100 100" role="img" aria-label="Language breakdown"><circle r="${R}" cx="50" cy="50" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="14"/>${segs}<text x="50" y="54" text-anchor="middle" fill="#fff" font-size="13" font-weight="800">${langs.length}</text><text x="50" y="66" text-anchor="middle" fill="#9aa6c8" font-size="6">LANGS</text></svg>`;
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
    const to = +el.dataset.count, suf = el.dataset.suf || ''; if (reduce) { el.textContent = fmt(to) + suf; return; }
    const t0 = performance.now(); const step = (t) => { const k = Math.min(1, (t - t0) / 900); el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - k, 3)))) + suf; if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
  });
}

function featuredStatsLine(f) {
  if (!f?.stats) return '';
  const bits = [];
  if (f.stats.tracks != null) bits.push(`${f.stats.tracks} tracks`);
  if (f.stats.playlists != null) bits.push(`${f.stats.playlists} albums/playlists`);
  if (f.stats.followers != null) bits.push(`${f.stats.followers} followers`);
  if (f.stats.following != null) bits.push(`following ${f.stats.following}`);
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
  const samples = (f.samples || []).map((c, i) => `<button type="button" class="sample" data-sc-play="${esc(c.url)}" data-sc-title="${esc(c.title)}" aria-label="Play ${esc(c.title)} on SoundCloud"><img src="${esc(c.image)}" alt="" width="56" height="56" loading="lazy"><span class="sample-meta"><b>${esc(c.title)}</b><small>VOIDRIDE · SoundCloud</small></span><i>▶</i></button>`).join('');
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
      <div class="stats feat-stats">
        ${stat(st.tracks, 'Tracks')}
        ${stat(st.playlists, 'Albums / playlists')}
        ${stat(st.followers, 'Followers')}
        ${stat(st.following, 'Following')}
      </div>
      ${asof ? `<p class="url feat-asof">Public SoundCloud stats as of ${esc(asof)}${f.statsSource === 'live' ? ' · refreshed at build' : ' · committed fallback'}</p>` : ''}
      <h3>Cover art</h3>
      <div class="covers">${covers}</div>
      <h3>Play a sample</h3>
      <div class="samples">${samples}</div>
      <div class="sc-player" hidden><iframe title="SoundCloud player" loading="lazy" allow="autoplay; encrypted-media" referrerpolicy="no-referrer-when-downgrade"></iframe></div>
      <p class="url feat-link">Scan the QR or open <a href="${esc(f.profile)}" target="_blank" rel="noopener">${esc(host(f.profile))}</a></p>
    </div>`;
}

function coreItems(p) {
  const f = (p.features || []).slice(0, 6).map((x) => ({ title: x.title, text: x.text }));
  const extra = [];
  if (p.featured) extra.push({ title: `Featured artist: ${p.featured.name}`, text: [p.featured.role, p.featured.bio, featuredStatsLine(p.featured)].filter(Boolean).join(' — ') });
  if (!f.length && p.summary) extra.push({ title: 'What it is', text: p.summary });
  if (p.languages?.length) extra.push({ title: 'Built with', text: p.languages.map((l) => `${l.name} ${l.pct}%`).join(' · ') });
  extra.push({ title: 'Momentum', text: `${p.commits30d >= 100 ? '100+' : p.commits30d} commits in the last 30 days · last push ${ago(p.pushed)}.` });
  if (p.topics?.length) extra.push({ title: 'Topics', text: p.topics.join(', ') });
  extra.push({ title: 'Footprint', text: `${(p.sizeKb / 1024).toFixed(1)} MB repo · ${p.stars} stars · ${p.forks} forks${p.license ? ' · ' + p.license + ' license' : ''}.` });
  if (p.homepage) extra.push({ title: 'Live site', text: host(p.homepage) });
  return [...f, ...extra].slice(0, Math.max(6, f.length));
}

function projectSlide(p, i, total) {
  const el = document.createElement('section'); el.className = 'slide project' + (p.featured ? ' has-featured' : ''); el.setAttribute('aria-label', p.name);
  el.style.setProperty('--h', hueOf(p.name));
  const items = coreItems(p);
  const weeks = (p.weekly || []).slice(-26); const mx = Math.max(1, ...weeks);
  const langs = p.languages || [];
  const tag = p.description || p.summary || 'Public GitHub project';
  const repoQr = `<div class="card qrcard">
      <a class="qr" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="QR code linking to ${esc(p.name)} on GitHub">${p.qr}</a>
      <p>Scan to open <b>${esc(p.name)}</b><br><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(host(p.url))}</a>
      ${p.homepage ? `<br><a href="${esc(p.homepage)}" target="_blank" rel="noopener">${esc(host(p.homepage))}</a>` : ''}</p>
    </div>`;
  const usualVisual = `<div class="card emblem">${emblem(p.name)}<div class="big">${esc(p.name.length > 18 ? p.name.slice(0, 16) + '…' : p.name)}</div></div>
    <div class="card"><h3>Languages</h3>
      ${langs.length ? `<div class="donutwrap">${donut(langs)}<ul class="legend">${langs.slice(0, 5).map((l, k) => `<li><i style="background:${langColor(l.name, k)}"></i>${esc(l.name)}<span>${l.pct}%</span></li>`).join('')}</ul></div><div class="langbar">${langs.map((l, k) => `<i style="width:${l.pct}%;background:${langColor(l.name, k)}"></i>`).join('')}</div>` : '<p class="url">No language data</p>'}
    </div>
    <div class="card"><h3>Activity · last ${weeks.length || 0} weeks</h3>
      ${weeks.length ? `<div class="spark">${weeks.map((w, k) => `<i title="${w} commits" style="height:${Math.max(4, (w / mx) * 100)}%;animation-delay:${k * 25}ms"></i>`).join('')}</div><div class="spark-cap"><span>older</span><span>${weeks.reduce((a, b) => a + b, 0)} commits</span><span>now</span></div>` : `<p class="url">${p.commits30d}${p.commits30d >= 100 ? '+' : ''} commits in 30 days</p>`}
    </div>
    ${repoQr}`;
  el.innerHTML = `
  <div class="col">
    <div class="kicker"><span>Project ${String(i + 1).padStart(2, '0')} / ${total}</span>${p.sources.map((s) => `<span class="pill">${s === 'pinned' ? '📌 pinned' : '⚡ most active'}</span>`).join('')}${p.featured ? `<span class="pill">featured: ${esc(p.featured.name)}</span>` : ''}<span>updated ${ago(p.pushed)}</span></div>
    <h1 class="name">${esc(p.name)}</h1>
    <p class="tag">${esc(tag)}</p>
    <div class="linkrow">
      <a class="btn primary" href="${esc(p.url)}" target="_blank" rel="noopener">View repository ↗</a>
      ${p.homepage ? `<a class="btn" href="${esc(p.homepage)}" target="_blank" rel="noopener">Live site ↗</a>` : ''}
      ${p.featured?.profile ? `<a class="btn" href="${esc(p.featured.profile)}" target="_blank" rel="noopener">${esc(p.featured.name)} on SoundCloud ↗</a>` : ''}
      <span class="url">${esc(host(p.url))}</span>
    </div>
    <div class="swap">
      <div class="intro">
        <div class="chips">${(p.topics || []).map((t) => `<span class="chip">#${esc(t)}</span>`).join('')}</div>
        <div class="stats">
          <div class="stat"><b data-count="${p.stars}">0</b><span>Stars</span></div>
          <div class="stat"><b data-count="${p.forks}">0</b><span>Forks</span></div>
          <div class="stat"><b data-count="${Math.min(p.commits30d, 100)}" data-suf="${p.commits30d >= 100 ? '+' : ''}">0</b><span>Commits · 30d</span></div>
          <div class="stat"><b data-count="${Math.round(p.sizeKb / 1024)}" data-suf=" MB">0</b><span>Repo size</span></div>
        </div>
        <button class="hint" data-act="open" type="button"><i>＋</i> Click anywhere to reveal ${items.length} core items</button>
        ${p.featured ? repoQr : ''}
      </div>
      <div class="core">
        <div class="coretitle"><h2>Core items</h2><small>click an item to spotlight it · click the slide to close</small></div>
        ${p.summary ? `<p class="summary">${esc(p.summary)}</p>` : ''}
        <div class="items">${items.map((it, k) => `<button class="item" style="--i:${k}" type="button" data-item><span class="n">${String(k + 1).padStart(2, '0')}</span><h4>${esc(it.title)}</h4><p>${esc(it.text)}</p></button>`).join('')}</div>
        ${p.featured ? repoQr : ''}
      </div>
    </div>
  </div>
  <div class="col visual">
    ${p.featured ? featuredPanel(p.featured) : usualVisual}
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
    <p class="tag">Pinned and most-active public repositories — one slide each. Every repo on GitHub is the single source of truth: names, languages, stats and README highlights are read live from the API.</p>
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
  slides.forEach((s) => stage.appendChild(s));
  $('#owner-label').textContent = '@' + data.owner.login;
  const names = slides.map((_, i) => labelOf(i));
  $('#thumbs').innerHTML = names.map((n, i) => `<button class="thumb" role="tab" data-go="${i}" aria-label="${esc(n)}" style="--h:${i === 0 || i === names.length - 1 ? 200 : hueOf(n)}">${emblem(i === 0 ? 'intro' : i === names.length - 1 ? 'end' : n, 88, 50, 0.3)}<span>${esc(n)}</span></button>`).join('');
  $('#dots').innerHTML = names.map((n, i) => `<button data-go="${i}" aria-label="Go to ${esc(n)}" title="${esc(n)}"></button>`).join('');
  $('#overview-grid').innerHTML = names.map((n, i) => `<button class="ov" data-go="${i}" style="--h:${i === 0 || i === names.length - 1 ? 200 : hueOf(n)}">${emblem(n + i, 300, 190, 0.6)}<b>${esc(n)}</b><small>${i === 0 ? 'Title' : i === names.length - 1 ? 'Closing' : 'Slide ' + (i + 1)}</small></button>`).join('');
}

function go(i, { instant } = {}) {
  i = Math.max(0, Math.min(slides.length - 1, i));
  if (i === cur) return;
  slides.forEach((s, k) => { s.classList.toggle('active', k === i); s.classList.toggle('before', k < i); if (k !== i) s.classList.remove('open'); s.toggleAttribute('inert', k !== i); });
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
const toggle = (force) => { const s = slides[cur]; if (!s?.classList.contains('project')) return; s.classList.toggle('open', force); if (s.classList.contains('open')) s.querySelectorAll('.item').forEach((x) => x.classList.remove('on')); };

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
  if (e.target.closest('a')) return; // real links behave normally
  const it = e.target.closest('[data-item]');
  if (it) { e.stopPropagation(); const on = it.classList.contains('on'); it.parentElement.querySelectorAll('.item').forEach((x) => x.classList.remove('on')); if (!on) it.classList.add('on'); return; }
  if (e.target.closest('.slide.active.project') && !e.target.closest('.card, .featured, [data-sc-play], iframe') ) toggle();
});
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
  else if ((k === ' ' || k === 'Enter') && !e.target.closest('a,button')) { e.preventDefault(); toggle(); }
  else if (k === 'ArrowDown' ) toggle(true); else if (k === 'ArrowUp') toggle(false);
  else if (k === 'g' || k === 'G') ov.hidden = !ov.hidden;
  else if (k === 't' || k === 'T') document.body.classList.toggle('nothumbs');
  else if (k === 'f' || k === 'F') $('#btn-full').click();
  else if (k === '?') help.hidden = !help.hidden;
  else if (k === 'Escape') { if (!ov.hidden || !help.hidden) closeOverlays(); else toggle(false); }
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
