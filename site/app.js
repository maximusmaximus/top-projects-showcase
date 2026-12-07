// Top Projects Showcase — click-through slideshow. Pure static JS, data comes from data/projects.json
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hueOf = (name) => hash(name) % 360;
const fmt = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(n));
const ago = (iso) => { const d = (Date.now() - new Date(iso)) / 864e5; return d < 1 ? 'today' : d < 2 ? 'yesterday' : d < 60 ? `${Math.floor(d)} days ago` : `${Math.floor(d / 30)} months ago`; };
const host = (u) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
const nz = (n) => Number.isFinite(+n) && +n > 0;
const ext = (url) => `href="${esc(url)}" target="_blank" rel="noopener noreferrer"`;
const slugify = (x) => String(x).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const STEP_SLUG = ['', 'highlights', 'screens'];
const emo = (e, cls = '', size = 28) => (e ? `<img class="emo ${cls}" src="emoji/${esc(e.code)}.webp" alt="" aria-hidden="true" width="${size}" height="${size}" decoding="async">` : '');
const pal = (p) => (p && p.emoji && p.emoji.length ? p.emoji : (data.deck?.emoji || []).slice(0, 4));
const mascot = (p) => pal(p)[0];
const SMALL = { poa: 'POA', ntcdg: 'NTCDG', avclub: 'AVCLUB' };
function titleOf(p) {
  if (p.title) return p.title;
  const w = p.name.replace(/[-_]+/g, ' ');
  if (/[A-Z]/.test(w)) return w;
  return w.split(' ').map((x) => SMALL[x] || x.charAt(0).toUpperCase() + x.slice(1)).join(' ');
}
const productLabel = (p) => p.product?.label || (p.product?.kind === 'repo' ? 'See it on GitHub' : p.product?.kind === 'music' ? 'Listen now' : 'Visit the site');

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
const slugOf = (i) => (i <= 0 ? 'intro' : i >= slides.length - 1 ? 'end' : data.projects[i - 1].slug || slugify(data.projects[i - 1].name));
const SITE_TITLE = 'Max’s latest projects';
/** '#graffiland', '#graffiland/screens', legacy '#/3' -> { i, step } or null */
function parseRoute(h = location.hash) {
  const raw = decodeURIComponent(String(h || '').replace(/^#\/?/, '')).toLowerCase();
  if (!raw) return { i: 0, step: 0 };
  const m = raw.match(/^(\d+)$/) && /^#\//.test(h) ? { i: +raw } : null;
  if (m) return { i: m.i, step: 0 };
  const [slug, st] = raw.split('/');
  for (let i = 0; i < slides.length; i++) if (slugOf(i) === slug) { const k = STEP_SLUG.indexOf(st || ''); return { i, step: k < 0 ? 0 : k }; }
  return null;
}
function routeHash(i, step) { return i === 0 && !step ? '' : '#' + slugOf(i) + (step ? '/' + STEP_SLUG[step] : ''); }
function syncUrl(push) {
  if (cur < 0) return;
  const s = slides[cur], step = s.classList.contains('project') ? +s.dataset.step || 0 : 0;
  const h = routeHash(cur, step);
  if ((location.hash || '') !== h) history[push ? 'pushState' : 'replaceState'](null, '', location.pathname + location.search + h);
  const p = data.projects[cur - 1];
  document.title = p ? `${titleOf(p)} · ${SITE_TITLE}` : SITE_TITLE;
  const desc = p ? `${titleOf(p)}: ${p.oneLiner || ''}` : 'Max’s latest projects, one per slide. Everything here updates on its own.';
  for (const [sel, v] of [['meta[property="og:title"]', document.title], ['meta[name="twitter:title"]', document.title], ['meta[property="og:description"]', desc], ['meta[name="description"]', desc], ['meta[property="og:url"]', location.href], ['link[rel="canonical"]', location.href]]) {
    const el = document.querySelector(sel); if (el) el.setAttribute(el.tagName === 'LINK' ? 'href' : 'content', v);
  }
}
function route(push = false) {
  const r = parseRoute(); if (!r) return;
  if (r.i !== cur) go(r.i, { push });
  if (slides[r.i]?.classList.contains('project')) setStep(slides[r.i], r.step);
}
let toastT = 0, quiet = false;
function toast(msg) {
  const el = $('#toast'); if (!el) return;
  el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2200);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-999px;top:0;opacity:0';
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch { return false; }
}
async function share() {
  syncUrl(false);
  const url = location.href, p = data.projects[cur - 1];
  const title = p ? `${titleOf(p)} · ${SITE_TITLE}` : SITE_TITLE;
  if (navigator.share) {
    try { await navigator.share({ title, text: p ? `${titleOf(p)}: ${p.oneLiner || ''}` : SITE_TITLE, url }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  toast((await copyText(url)) ? 'Link copied' : 'Press Ctrl+C to copy: ' + url);
}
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
  if (nz(st.plays)) bits.push(`${st.plays.toLocaleString('en-US')} plays`);
  if (nz(st.tracks)) bits.push(`${st.tracks} tracks`);
  if (nz(st.playlists)) bits.push(`${st.playlists} albums`);
  if (nz(st.followers)) bits.push(`${st.followers} followers`);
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
  const stat = (n, label) => (nz(n) ? `<div class="stat"><b data-count="${n}">0</b><span>${label}</span></div>` : '');
  const covers = (f.covers || []).map((c) => `<a class="cover" ${ext(c.url)} title="${esc(c.title)}"><img src="${esc(c.image)}" alt="${esc(c.title)} cover" width="200" height="200" loading="lazy"><span>${esc(c.title)}</span></a>`).join('');
  const samples = (f.samples || []).map((c) => `<button type="button" class="sample" data-sc-play="${esc(c.url)}" data-sc-title="${esc(c.title)}" aria-label="Play ${esc(c.title)} on SoundCloud">${c.image ? `<img src="${esc(c.image)}" alt="" width="56" height="56" loading="lazy">` : '<span class="noart" aria-hidden="true">♪</span>'}<span class="sample-meta"><b>${esc(c.title)}</b><small>${c.top && nz(c.plays) ? `Most played · ${c.plays.toLocaleString('en-US')} plays` : 'VOIDRIDE · SoundCloud'}</small></span><i>▶</i></button>`).join('');
  const tops = (f.topTracks || []).filter((t) => nz(t.plays));
  const topMax = Math.max(1, ...tops.map((t) => t.plays || 0));
  const topList = tops.map((t, k) => `<li style="--w:${((t.plays || 0) / topMax * 100).toFixed(1)}%"><span class="rank">${k + 1}</span><a ${ext(t.url)}>${esc(t.title)}</a><b>${t.plays.toLocaleString('en-US')}</b><i aria-hidden="true"></i></li>`).join('');
  const tiles = [stat(st.likes, 'Likes'), stat(st.reposts, 'Reposts'), stat(st.comments, 'Comments'), stat(st.downloads, 'Downloads'), stat(st.followers, 'Followers'), stat(st.tracks, 'Tracks'), stat(st.playlists, 'Albums')].join('');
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
        <a class="qr feat-head-qr" ${ext(f.profile)} aria-label="QR code: open ${esc(f.name)} on SoundCloud">${f.qr}</a>
      </div>
      ${nz(st.plays) ? `<div class="feat-hero"><b data-count="${st.plays}">0</b><span>plays${nz(f.tracksSummed || st.tracks) ? ` across ${f.tracksSummed || st.tracks} tracks` : ''}</span></div>` : ''}
      ${tiles ? `<div class="stats feat-stats">${tiles}</div>` : ''}
      ${asof ? `<p class="url feat-asof">Counted across every public track · as of ${esc(asof)}</p>` : ''}
      ${topList ? `<h3>Most played tracks</h3><ol class="toptracks">${topList}</ol>` : ''}
      ${samples ? `<h3>Listen</h3><div class="samples">${samples}</div><div class="sc-player" hidden><iframe title="SoundCloud player" loading="lazy" allow="autoplay; encrypted-media" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation" referrerpolicy="no-referrer-when-downgrade"></iframe></div>` : ''}
      ${covers ? `<h3>Covers</h3><div class="covers">${covers}</div>` : ''}
      <p class="url feat-link">Scan the code or open <a ${ext(f.profile)}>${esc(host(f.profile))}</a></p>
    </div>`;
}

const SRC_LABEL = { live: 'From the live site', readme: 'From the project page', github: 'From its GitHub page' };
function shotFrame(p, v, cls = '') {
  if (!v) return `<div class="frame ${cls} noshot">${emblem(p.name, 640, 400)}${emo(mascot(p), 'bigemo', 120)}</div>`;
  const mobile = v.device === 'mobile';
  return `<figure class="frame ${mobile ? 'phone' : ''} ${cls}"><div class="chrome" aria-hidden="true"><i></i><i></i><i></i><span>${esc(host(v.url))}</span></div><img src="${esc(v.image)}" alt="Screenshot of ${esc(titleOf(p))}: ${esc(v.title)}" loading="lazy" decoding="async"></figure>`;
}
function gallery(p) {
  const sh = p.shots; const views = sh?.views || [];
  if (!views.length) return '';
  const thumbs = views.map((v, k) => `<button type="button" class="gthumb${k ? '' : ' on'}" data-shot="${k}" aria-label="Show ${esc(v.title)}"><img src="${esc(v.image)}" alt="" loading="lazy"><span>${esc(v.title)}</span></button>`).join('');
  const v0 = views[0];
  return `<div class="card gallery" data-gallery='${esc(JSON.stringify(views.map((v) => ({ t: v.title, u: v.url, i: v.image, d: v.device, b: v.blurred }))))}'>
    <div class="ghead"><h3>Screenshots</h3><span class="pill">${esc(SRC_LABEL[sh.source] || '')}${sh.stale ? ' · older picture' : ''}</span></div>
    <div class="gmain">${shotFrame(p, v0)}</div>
    <div class="gcap"><b class="gtitle">${esc(v0.title)}</b><a class="glink" ${ext(v0.url)}>Open this page ↗</a><small class="gnote">${v0.blurred ? 'Personal details blurred · ' : ''}taken ${esc(dayLabel(sh.capturedAt))}</small></div>
    <div class="gthumbs">${thumbs}</div>
  </div>`;
}

function coreItems(p) {
  const f = (p.features || []).slice(0, 6).map((x) => ({ title: x.title, text: x.text }));
  const extra = [];
  if (p.featured) extra.push({ title: `Meet ${p.featured.name}`, text: [p.featured.role, featuredStatsLine(p.featured)].filter(Boolean).join(' — ') });
  return [...f, ...extra].filter((x) => x.title && x.text).slice(0, Math.max(6, f.length));
}

function buildHoursCard(p) {
  const b = p.buildHours;
  if (!b || !(b.hours > 0)) return '';
  const months = (b.monthly || []).filter((m) => m.hours > 0).slice(-12); const mx = Math.max(0.1, ...months.map((m) => m.hours));
  const range = b.first && b.last ? `${dayLabel(b.first)} → ${dayLabel(b.last)}` : '';
  return `<div class="card hours">
    <div class="hours-num"><b data-count="${b.hours}" data-dec="1">0</b><span>Hours spent building</span></div>
    <p class="hours-meta">${nz(b.sessions) ? `<span><b>${b.sessions}</b> work sessions</span>` : ''}${range ? `<span>${esc(range)}</span>` : ''}</p>
    ${months.length > 1 ? `<div class="hbars" aria-label="Hours per month">${months.map((m, k) => `<i title="${esc(m.month)}: ${m.hours} h" style="height:${Math.max(6, (m.hours / mx) * 100)}%;animation-delay:${k * 40}ms"></i>`).join('')}</div><div class="spark-cap"><span>${esc(monthYear(months[0].month + '-15'))}</span><span>hours per month</span><span>${esc(monthYear(months[months.length - 1].month + '-15'))}</span></div>` : ''}
    <p class="hours-how">A rough guess, based on when updates were saved.</p>
  </div>`;
}

function statGrid(p) {
  const t = (n, label, suf = '') => (nz(n) ? `<div class="stat"><b data-count="${n}"${suf ? ` data-suf="${suf}"` : ''}>0</b><span>${label}</span></div>` : '');
  const tiles = [t(p.stars, 'Stars'), t(p.forks, 'Copies made'), t(p.watchers, 'People following'), t(p.openIssues, 'Open to-dos'), t(p.contributors, 'People who helped'), t(p.totalCommits, 'Updates made'), t(Math.min(p.commits30d, 100), 'Updates this month', p.commits30d >= 100 ? '+' : ''), t(p.releases, 'Versions released')].join('');
  return tiles ? `<div class="stats stats8">${tiles}</div>` : '';
}
function metaRow(p) {
  const m = [];
  if (p.created) m.push(['Started', dayLabel(p.created)]);
  if (p.pushed) m.push(['Last updated', ago(p.pushed)]);
  if (p.latestRelease && p.latestRelease.tag) m.push(['Latest version', `${p.latestRelease.tag} · ${dayLabel(p.latestRelease.date)}`]);
  const rows = m.filter(([, v]) => v && String(v).trim());
  return rows.length ? `<dl class="meta">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : '';
}
const STEPS = ['Intro', 'Highlights', 'Screenshots'];
const stepDots = (avail) => `<div class="steps" role="group" aria-label="Slide steps">${STEPS.map((n, k) => (avail[k] ? `<button type="button" class="stepdot" data-step-go="${k}" aria-label="Step ${k + 1}: ${n}"><i>${k + 1}</i><span>${n}</span></button>` : '')).join('')}<small class="stephint">click anywhere to continue</small></div>`;
const productCard = (p) => `<div class="card qrcard">
      <a class="qr" ${ext(p.product.url)} aria-label="QR code: open ${esc(titleOf(p))}">${p.productQr}</a>
      <p>Scan to open <b>${esc(titleOf(p))}</b><br><a ${ext(p.product.url)}>${esc(host(p.product.url))}</a></p>
    </div>`;
function decoLayer(p) {
  const r = rng(hash(p.name + 'deco')); const list = pal(p);
  return `<div class="deco" aria-hidden="true">${Array.from({ length: 7 }, (_, k) => `<span style="left:${(r() * 96).toFixed(1)}%;top:${(r() * 92).toFixed(1)}%;--d:${(6 + r() * 8).toFixed(1)}s;--s:${(34 + r() * 40).toFixed(0)}px;--r:${(r() * 40 - 20).toFixed(0)}deg;animation-delay:${(-r() * 8).toFixed(1)}s">${emo(list[k % list.length], '', 80)}</span>`).join('')}</div>`;
}

function projectSlide(p, i, total) {
  const el = document.createElement('section'); el.className = 'slide project' + (p.featured ? ' has-featured' : ''); el.setAttribute('aria-label', titleOf(p));
  el.style.setProperty('--h', hueOf(p.name));
  const items = coreItems(p);
  const hasShots = !!(p.shots && p.shots.views && p.shots.views.length);
  const avail = [true, items.length > 0, hasShots];
  el.dataset.avail = avail.map((a) => (a ? 1 : 0)).join('');
  el.dataset.step = '0';
  const first = (p.shots?.views || []).find((v) => v.device !== 'mobile') || (p.shots?.views || [])[0];
  const mob = (p.shots?.views || []).find((v) => v.device === 'mobile');
  const pal4 = pal(p);
  const hero = `<div class="card shothero">
      <div class="ghead"><h3>${p.shots ? esc(SRC_LABEL[p.shots.source] || 'Preview') : 'Preview'}</h3>${hasShots ? `<span class="pill">${p.shots.views.length} screenshots</span>` : ''}</div>
      <div class="herostack">${shotFrame(p, first)}${mob && mob !== first ? shotFrame(p, mob, 'mini-phone') : ''}</div>
    </div>`;
  const stats = statGrid(p), meta = metaRow(p), hours = buildHoursCard(p);
  const galleryHtml = gallery(p);
  el.innerHTML = `
  ${decoLayer(p)}
  <div class="col">
    <div class="kicker"><span>Project ${i + 1} of ${total}</span>${p.featured ? `<span class="pill">Featuring ${esc(p.featured.name)}</span>` : ''}<span>${p.pushed ? 'Updated ' + ago(p.pushed) : ''}</span></div>
    <div class="titlerow">${emo(mascot(p), 'mascot', 64)}<h1 class="name">${esc(titleOf(p))}</h1></div>
    <p class="oneliner">${esc(p.oneLiner || '')}</p>
    <div class="linkrow">
      <a class="btn primary" ${ext(p.product.url)}>${esc(productLabel(p))} ↗</a>
    </div>
    ${stepDots(avail)}
    <div class="swap">
      <div class="intro">
        ${hours}${stats}${meta}
        ${items.length ? `<button class="hint" data-act="open" type="button"><i>＋</i> Click to see the highlights</button>` : ''}
      </div>
      <div class="core">
        <div class="coretitle"><h2>Highlights</h2><small>click one to read more${hasShots ? ' · click the slide for screenshots' : ''}</small></div>
        ${p.summary ? `<p class="summary">${esc(p.summary)}</p>` : ''}
        <div class="items">${items.map((it, k) => `<button class="item" style="--i:${k}" type="button" data-item>${emo(pal4[k % pal4.length], 'bullet', 24)}<h4>${esc(it.title)}</h4><p>${esc(it.text)}</p></button>`).join('')}</div>
      </div>
    </div>
  </div>
  <div class="col visual">
    <div class="vis-a">${p.featured ? featuredPanel(p.featured) : hero + productCard(p)}</div>
    <div class="vis-b">${galleryHtml}${productCard(p)}</div>
  </div>`;
  return el;
}

function totalsHtml() {
  const T = data.totals || {};
  const tile = (n, label, dec) => (nz(n) ? `<div class="stat"><b data-count="${n}"${dec ? ' data-dec="1"' : ''}>0</b><span>${label}</span></div>` : '');
  const tiles = [tile(T.projects, 'Projects shown'), tile(T.hours, 'Hours spent building', true), tile(T.updates, 'Updates made'), tile(T.screenshots, 'Screenshots')].join('');
  return tiles ? `<div class="totals"><div class="stats stats8">${tiles}</div>${nz(T.hours) ? '<p class="totals-note">Hours are a rough guess from when updates were saved, added up across projects with a public history.</p>' : ''}</div>` : '';
}
function titleSlide() {
  const el = document.createElement('section'); el.className = 'slide hero'; el.setAttribute('aria-label', 'Title');
  const o = data.owner, n = data.projects.length, d = data.deck || {};
  const first = String(o.name || o.login).split(' ')[0];
  const dk = d.emoji || [];
  el.innerHTML = `
  <div class="deco" aria-hidden="true">${dk.slice(0, 9).map((e, k) => { const r = rng(hash('hero' + k)); return `<span style="left:${(r() * 94).toFixed(1)}%;top:${(r() * 90).toFixed(1)}%;--d:${(7 + r() * 8).toFixed(1)}s;--s:${(40 + r() * 40).toFixed(0)}px;--r:${(r() * 40 - 20).toFixed(0)}deg;animation-delay:${(-r() * 8).toFixed(1)}s">${emo(e, '', 96)}</span>`; }).join('')}</div>
  <div class="col">
    <div class="kicker"><span>${esc(first)}’s projects</span><span class="pill">${n} projects</span><span class="pill">Updates on its own</span></div>
    <h1 class="name">${esc(first)}’s latest<br>projects</h1>
    <p class="tag">${esc(first)}’s latest projects, one per slide. Everything here updates on its own.</p>
    ${data.theme ? `<p class="theme"><span class="theme-k">Theme</span> ${emo(dk[8] || dk[0], 'bullet', 22)} ${esc(data.theme)}</p>` : ''}
    ${totalsHtml()}
    <div class="linkrow"><button class="btn primary" data-go="1" type="button">Start →</button><a class="btn" ${ext(d.homeUrl || o.url)}>${esc(d.homeLabel || 'Website')} ↗</a><span class="hint"><i>→</i> or press the right arrow key</span></div>
    ${d.qr ? `<div class="card qrcard" style="max-width:420px"><a class="qr" ${ext(d.url)} aria-label="QR code: open this slideshow on your phone">${d.qr}</a><p>Scan to open this on your phone<br><a ${ext(d.url)}>${esc(host(d.url))}</a></p></div>` : ''}
  </div>
  <div class="col"><div class="heroart">${data.projects.map((p, k) => `<a class="mini" href="#${esc(p.slug || slugify(p.name))}" data-go="${k + 1}" style="--h:${hueOf(p.name)}">${emblem(p.name, 120, 120, 0.4)}${emo(mascot(p), 'mini-emo', 56)}<span>${esc(titleOf(p))}</span></a>`).join('')}</div></div>`;
  return el;
}
function endSlide() {
  const el = document.createElement('section'); el.className = 'slide hero'; el.setAttribute('aria-label', 'Closing');
  const o = data.owner, d = data.deck || {};
  const first = String(o.name || o.login).split(' ')[0];
  const at = d.attribution || {};
  el.innerHTML = `
  <div class="deco" aria-hidden="true">${(d.emoji || []).slice(4, 12).map((e, k) => { const r = rng(hash('end' + k)); return `<span style="left:${(r() * 94).toFixed(1)}%;top:${(r() * 90).toFixed(1)}%;--d:${(7 + r() * 8).toFixed(1)}s;--s:${(40 + r() * 40).toFixed(0)}px;--r:${(r() * 40 - 20).toFixed(0)}deg;animation-delay:${(-r() * 8).toFixed(1)}s">${emo(e, '', 96)}</span>`; }).join('')}</div>
  <div class="col">
    <div class="kicker"><span>That’s all for now</span></div>
    <h1 class="name">Thanks for<br>looking</h1>
    <p class="tag">Pick a project to open it, or visit ${esc(first)}’s website to see more.</p>
    <div class="linkrow"><a class="btn primary" ${ext(d.homeUrl || o.url)}>${esc(d.homeLabel || 'Website')} ↗</a><button class="btn" data-go="0" type="button">↺ Start over</button></div>
    ${d.homeQr ? `<div class="card qrcard" style="max-width:420px"><a class="qr" ${ext(d.homeUrl)} aria-label="QR code: open ${esc(d.homeLabel || 'the website')}">${d.homeQr}</a><p>Scan to visit<br><a ${ext(d.homeUrl)}>${esc(host(d.homeUrl))}</a></p></div>` : ''}
    ${at.text ? `<p class="url credit">${emo((d.emoji || [])[0], 'bullet', 18)} <a ${ext(at.url)}>${esc(at.text)}</a> · <a ${ext(at.license)}>CC BY 4.0</a></p>` : ''}
  </div>
  <div class="col"><div class="card"><h3>All projects</h3><ul class="endlist">${data.projects.map((p) => `<li><a ${ext(p.product.url)}>${emo(mascot(p), 'bullet', 22)}<b>${esc(titleOf(p))}</b><span>↗</span></a></li>`).join('')}</ul></div></div>`;
  return el;
}

function labelOf(i) { return i === 0 ? 'Intro' : i === slides.length - 1 ? 'End' : titleOf(data.projects[i - 1]); }

function build() {
  slides = [titleSlide(), ...data.projects.map((p, i) => projectSlide(p, i, data.projects.length)), endSlide()];
  slides.forEach((s) => { stage.appendChild(s); setStep(s, 0); });
  $('#owner-label').textContent = data.owner.name || ('@' + data.owner.login);
  $('#themebar').innerHTML = data.theme ? `${emo((data.deck?.emoji || [])[8], '', 16)}<span>${esc(data.theme)}</span>` : '';
  const names = slides.map((_, i) => labelOf(i));
  const mas = (i) => (i === 0 || i === names.length - 1 ? (data.deck?.emoji || [])[i ? 1 : 0] : mascot(data.projects[i - 1]));
  $('#thumbs').innerHTML = names.map((n, i) => `<button class="thumb" role="tab" data-go="${i}" aria-label="${esc(n)}" style="--h:${i === 0 || i === names.length - 1 ? 200 : hueOf(data.projects[i - 1].name)}">${emblem(i === 0 ? 'intro' : i === names.length - 1 ? 'end' : data.projects[i - 1].name, 88, 50, 0.3)}${emo(mas(i), 'thumb-emo', 22)}<span>${esc(n)}</span></button>`).join('');
  $('#dots').innerHTML = names.map((n, i) => `<button data-go="${i}" aria-label="Go to ${esc(n)}" title="${esc(n)}"></button>`).join('');
  $('#overview-grid').innerHTML = names.map((n, i) => `<button class="ov" data-go="${i}" style="--h:${i === 0 || i === names.length - 1 ? 200 : hueOf(data.projects[i - 1].name)}">${emblem(n + i, 300, 190, 0.6)}${emo(mas(i), 'ov-emo', 56)}<b>${esc(n)}</b><small>${i === 0 ? 'Start' : i === names.length - 1 ? 'The end' : 'Project ' + i}</small></button>`).join('');
  document.querySelectorAll('a[href^="http"]').forEach((a) => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
}

/* emoji confetti when the slide changes */
function burst(list) {
  if (reduce || !list || !list.length) return;
  const box = document.createElement('div'); box.className = 'burst'; box.setAttribute('aria-hidden', 'true');
  const n = innerWidth < 700 ? 8 : 14;
  for (let k = 0; k < n; k++) {
    const e = list[k % list.length]; const r = Math.random;
    const img = document.createElement('img'); img.className = 'emo fly'; img.src = `emoji/${e.code}.webp`; img.alt = ''; img.width = 56; img.height = 56;
    img.style.cssText = `left:${(r() * 100).toFixed(1)}%;--dx:${(r() * 260 - 130).toFixed(0)}px;--dy:${(-260 - r() * 320).toFixed(0)}px;--rot:${(r() * 540 - 270).toFixed(0)}deg;--sz:${(34 + r() * 40).toFixed(0)}px;animation-delay:${(r() * 0.25).toFixed(2)}s`;
    box.appendChild(img);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 1700);
}

function go(i, { instant, push = true } = {}) {
  i = Math.max(0, Math.min(slides.length - 1, i));
  if (i === cur) return;
  quiet = true;
  slides.forEach((s, k) => { s.classList.toggle('active', k === i); s.classList.toggle('before', k < i); if (k !== i) setStep(s, 0); s.toggleAttribute('inert', k !== i); });
  quiet = false;
  const first = cur < 0;
  cur = i; seen.add(i);
  const s = slides[i]; s.scrollTop = 0;
  const p = data.projects[i - 1];
  if (!first) burst(p ? pal(p) : data.deck?.emoji?.slice(0, 6));
  const hue = p ? hueOf(p.name) : 165 + (i ? 60 : 0);
  document.documentElement.style.setProperty('--h', hue); bgState.tHue = hue; bgState.mode = i;
  $('#counter').innerHTML = `<b>${String(i + 1).padStart(2, '0')}</b> / ${String(slides.length).padStart(2, '0')} · ${esc(labelOf(i))}`;
  $('#bar').style.width = (i / (slides.length - 1)) * 100 + '%';
  $('#dots').querySelectorAll('button').forEach((b, k) => { b.classList.toggle('on', k === i); b.classList.toggle('seen', seen.has(k)); });
  $('#thumbs').querySelectorAll('.thumb').forEach((b, k) => { b.classList.toggle('on', k === i); b.setAttribute('aria-selected', k === i); if (k === i) b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }); });
  $('#prev').disabled = i === 0; $('#next').disabled = i === slides.length - 1;
  syncUrl(push && !first);
  setTimeout(() => countUp(s), 250);
}
const availOf = (s) => String(s.dataset.avail || '111').split('').map((c) => c === '1');
function setStep(s, n) {
  if (!s?.classList.contains('project')) return;
  const av = availOf(s);
  n = Math.max(0, Math.min(2, n));
  while (n > 0 && !av[n]) n--;
  s.dataset.step = String(n);
  s.classList.toggle('open', n >= 1);
  s.classList.toggle('shots', n === 2);
  s.querySelectorAll('.stepdot').forEach((d) => { const k = +d.dataset.stepGo; d.classList.toggle('on', k === n); d.classList.toggle('done', k < n); d.setAttribute('aria-pressed', k === n); });
  const last = av.lastIndexOf(true);
  const hint = s.querySelector('.stephint'); if (hint) hint.textContent = n < last ? 'click anywhere to continue' : 'click again for the next project';
  if (!quiet && s === slides[cur]) syncUrl(false);
  if (n === 1) s.querySelectorAll('.item').forEach((x) => x.classList.remove('on'));
  if (n === 2 && innerWidth <= 900) s.querySelector('.vis-b')?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
}
// One click / Space / Enter = one step: intro → highlights → screenshots → next slide (steps with nothing to show are skipped).
function advance() {
  const s = slides[cur];
  if (!s?.classList.contains('project')) { go(cur + 1); return; }
  const n = +s.dataset.step || 0; const av = availOf(s);
  let next = -1; for (let k = n + 1; k < 3; k++) if (av[k]) { next = k; break; }
  if (next >= 0) setStep(s, next); else go(cur + 1);
}
function stepBy(dir) {
  const s = slides[cur]; if (!s?.classList.contains('project')) return;
  const n = +s.dataset.step || 0; const av = availOf(s);
  for (let k = n + dir; k >= 0 && k < 3; k += dir) if (av[k]) { setStep(s, k); return; }
}
const toggle = (force) => stepBy(force === false ? -1 : 1);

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
/* ---------- logo wordmark: one of 10 Xerographer fonts, a new one on every load and every logo click ---------- */
const WM = { list: [], idx: -1, busy: false };
const wmEl = $('#wordmark');
async function wmLoad(f) {
  if (f.loaded) return;
  const face = new FontFace('WM ' + f.slug, `url(${f.file}) format("woff2")`);
  await Promise.race([face.load(), new Promise((_, rej) => setTimeout(() => rej(new Error('font timeout')), 4000))]);
  document.fonts.add(face); f.loaded = true;
}
function wmStyle(f) {
  const small = innerWidth < 600, cap = small ? 14 : 17, maxW = small ? 150 : 240;
  wmEl.textContent = f.text;
  wmEl.style.fontFamily = `"WM ${f.slug}", var(--display)`;
  wmEl.style.wordSpacing = f.wordSpacing + 'em';
  let px = cap / f.cap; wmEl.style.fontSize = px + 'px';
  const w = wmEl.getBoundingClientRect().width;
  if (w > maxW) { px *= maxW / w; wmEl.style.fontSize = px + 'px'; }
  wmEl.dataset.font = f.name;
  wmEl.setAttribute('title', f.name);
}
function wmPick() {
  const n = WM.list.length; if (!n) return -1;
  let prev = WM.idx; if (prev < 0) { try { prev = +sessionStorage.getItem('wmIdx'); if (!Number.isInteger(prev)) prev = -1; } catch { prev = -1; } }
  let i; do { i = Math.floor(Math.random() * n); } while (n > 1 && i === prev);
  return i;
}
async function wmShow(i, soft) {
  const f = WM.list[i]; if (!f || WM.busy) return;
  WM.busy = true;
  try {
    await wmLoad(f).catch(() => {});
    if (soft && !reduce) { wmEl.classList.add('wm-out'); await new Promise((r) => setTimeout(r, 170)); }
    wmStyle(f); WM.idx = i; try { sessionStorage.setItem('wmIdx', String(i)); } catch {}
    wmEl.classList.remove('wm-out'); wmEl.classList.add('wm-ready');
    if (soft && !reduce) { wmEl.classList.add('wm-in'); setTimeout(() => wmEl.classList.remove('wm-in'), 450); }
  } finally { WM.busy = false; }
}
fetch('fonts/logo/logos.json').then((r) => r.json()).then((d) => { WM.list = d.fonts || []; const i = wmPick(); if (i >= 0) return wmShow(i, false); }).catch(() => wmEl.classList.add('wm-ready'));
setTimeout(() => wmEl.classList.add('wm-ready'), 2500); // never leave the logo hidden
addEventListener('resize', () => { const f = WM.list[WM.idx]; if (f && f.loaded) wmStyle(f); });

addEventListener('popstate', () => route(false));
addEventListener('hashchange', () => route(false));
$('#btn-share').onclick = () => share();
$('#brand').addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault(); closeOverlays();
  const i = wmPick(); if (i >= 0) wmShow(i, true); // a new wordmark font on every logo click
  if (cur === 0) { syncUrl(false); return; }
  go(0);
});

fetch('data/projects.json', { cache: 'no-cache' }).then((r) => r.json()).then((d) => {
  data = d; build();
  $('#btn-share').innerHTML = `${emo(d.deck?.share, 'share-emo', 20)}<span>Share</span>`;
  const r = parseRoute() || { i: 0, step: 0 };
  go(r.i, { push: false });
  if (slides[r.i].classList.contains('project') && r.step) setStep(slides[r.i], r.step);
}).catch((e) => { stage.innerHTML = `<p class="noscript">Could not load project data (${esc(e.message)}). <a href="https://github.com">GitHub</a></p>`; });
