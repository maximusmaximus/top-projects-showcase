// Captures real screenshots of every project at build time with headless Chromium (Playwright).
// Order of sources: live site (homepage / Pages / README deployed URL) -> README images -> GitHub repo page.
// Never logs in: views that redirect to a login, show a password field, or match skipPathPattern are skipped.
// Text that looks like an email or wallet/hex address is blurred before capture; heavy pages are skipped.
// If a project yields nothing, the previous manifest entry and its committed files are kept.
import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { scrub } from './lib.mjs';

const ROOT = new URL('../', import.meta.url);
const SET = JSON.parse(await readFile(new URL('config/settings.json', ROOT), 'utf8')).screenshots;
const DATA = JSON.parse(await readFile(new URL('site/data/projects.json', ROOT), 'utf8'));
const MANIFEST_URL = new URL('site/data/shots.json', ROOT);
const prev = existsSync(MANIFEST_URL) ? JSON.parse(await readFile(MANIFEST_URL, 'utf8')) : { projects: {} };
const ONLY = (process.env.SHOTS_ONLY || '').split(',').filter(Boolean);
const SKIP = new RegExp(SET.skipPathPattern, 'i');
const THIRD = (SET.thirdPartyHosts || []).map((h) => h.toLowerCase());
const BLOCK = new RegExp(SET.blockRequests || '$^', 'i');
const OWNER = (DATA.owner && DATA.owner.login) || 'maximusmaximus';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'view';
const isThird = (u) => { try { const h = new URL(u).hostname.toLowerCase(); return THIRD.some((t) => h === t || h.endsWith('.' + t)); } catch { return true; } };
const withTimeout = (p, ms, label) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${label} timed out after ${ms}ms`)), ms))]);

function liveBase(p) {
  if (p.liveOnly) return /^https:\/\//.test(p.homepage || '') ? { url: p.homepage, how: 'live-only config' } : null;
  if (p.homepage && /^https:\/\//.test(p.homepage)) return { url: p.homepage, how: p.homepageSource || 'homepage' };
  if (p.pagesUrl) return { url: p.pagesUrl, how: 'pages' };
  const link = (p.readmeLinks || []).find((u) => /^https:\/\//.test(u) && !isThird(u));
  if (link) return { url: link, how: 'readme-link' };
  return null;
}

// Runs in the page: blur anything that looks like private data. Returns counts.
const BLUR_FN = () => {
  const RX = [
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z0-9.-]{2,}/,
    /\b0x[a-fA-F0-9]{40}\b/,
    /\bpoa1[1-9A-HJ-NP-Za-km-z]{20,}/,
    /\bbc1[a-z0-9]{20,}\b/,
    /\b[13][1-9A-HJ-NP-Za-km-z]{25,34}\b/,
    /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/,
    /\b[a-fA-F0-9]{64}\b/,
    /\b(poa1|0x|bc1)[0-9A-Za-z]{3,}\s*(…|\.\.\.)\s*[0-9A-Za-z]{2,}/,
  ];
  const hit = (t) => RX.some((r) => r.test(t));
  const inView = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; };
  let n = 0, visible = 0;
  const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
  const els = new Set();
  while (walker.nextNode()) {
    const t = walker.currentNode.nodeValue || '';
    const par = walker.currentNode.parentElement;
    if (t.length > 6 && hit(t) && par) { els.add(par); if (inView(par)) visible++; }
  }
  document.querySelectorAll('input, textarea').forEach((el) => { if (hit(el.value || '') || hit(el.placeholder || '')) { els.add(el); if (inView(el)) visible++; } });
  document.querySelectorAll('[title],[aria-label]').forEach((el) => { if (hit(el.getAttribute('title') || '') || hit(el.getAttribute('aria-label') || '')) els.add(el); });
  for (const el of els) { el.style.setProperty('filter', 'blur(9px)', 'important'); n++; }
  const pw = [...document.querySelectorAll('input[type=password]')].some((el) => el.offsetParent !== null);
  return { blurred: n, visible, password: pw };
};

const INFO_FN = () => {
  const meta = (s) => (document.querySelector(s) || {}).content || '';
  const sections = [];
  for (const h of document.querySelectorAll('main h1, main h2, main h3, section h2, section h3, h2, h3')) {
    const heading = (h.innerText || '').trim().replace(/\s+/g, ' ');
    if (!heading || heading.length > 70 || h.offsetParent === null) continue;
    let text = '';
    let el = h.nextElementSibling;
    for (let i = 0; el && i < 3 && !text; i++, el = el.nextElementSibling) {
      if (/^H[1-3]$/.test(el.tagName)) break;
      const t = (el.innerText || '').trim().replace(/\s+/g, ' ');
      if (t.length > 30) text = t.slice(0, 220);
    }
    if (!text) { const par = h.parentElement && (h.parentElement.innerText || '').replace(heading, '').trim().replace(/\s+/g, ' '); if (par && par.length > 30 && par.length < 600) text = par.slice(0, 220); }
    if (text && !sections.some((s) => s.heading === heading)) sections.push({ heading, text });
    if (sections.length >= 8) break;
  }
  const links = [...document.querySelectorAll('nav a[href], header a[href], [role=navigation] a[href], footer a[href]')]
    .map((a) => ({ href: a.href, text: (a.innerText || a.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40) }));
  return { title: document.title || '', description: meta('meta[name=description]') || meta('meta[property="og:description"]'), sections, links };
};

async function dismissBanners(page) {
  const words = /^((i )?accept( all| cookies)?|agree|i agree|allow( all)?|got it|ok(ay)?|continue|dismiss|close|no thanks)$/i;
  for (const frame of [page.mainFrame()]) {
    const btns = await frame.$$('button, [role=button], a.button').catch(() => []);
    for (const b of btns.slice(0, 60)) {
      const t = ((await b.innerText().catch(() => '')) || '').replace(/[^A-Za-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (t && words.test(t) && (await b.isVisible().catch(() => false))) {
        const box = await b.boundingBox().catch(() => null);
        const inBanner = await b.evaluate((el) => !!el.closest('[class*=cookie],[id*=cookie],[class*=consent],[id*=consent],[class*=banner],[class*=modal],[role=dialog]')).catch(() => false);
        if (inBanner && box) { await b.click({ timeout: 2000 }).catch(() => {}); await sleep(400); }
      }
    }
  }
}

async function toWebp(buf, width = SET.outputWidth) {
  return sharp(buf).resize({ width, withoutEnlargement: true }).webp({ quality: SET.webpQuality }).toBuffer();
}

async function shoot(ctx, url, { click, mobile, dismiss = [] } = {}) {
  const page = await ctx.newPage();
  // Ads and trackers are never part of a screenshot.
  await page.route('**/*', (route) => (BLOCK.test(route.request().url()) ? route.abort() : route.continue()));
  try {
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: SET.gotoTimeoutMs });
    if (resp && resp.status() >= 400) throw new Error(`HTTP ${resp.status()}`);
    await page.waitForLoadState('networkidle', { timeout: SET.idleTimeoutMs }).catch(() => {});
    await sleep(SET.settleMs);
    await dismissBanners(page);
    // Per-project overlays to close first (consent notes, onboarding, promos). Never a login.
    for (const sel of dismiss) {
      const el = page.locator(sel).first();
      if (await el.isVisible().catch(() => false)) { await el.click({ timeout: 3000 }).catch(() => el.evaluate((n) => n.click()).catch(() => {})); await sleep(700); }
    }
    await page.keyboard.press('Escape').catch(() => {});
    await sleep(1200);
    // Device-pairing pop-ups show a one-time code: never capture them.
    if (!/(^|\.)github\.com$/.test(new URL(page.url()).hostname) && await page.evaluate(() => /connect secondary device|pairing code|scan to take the menu/i.test(document.body.innerText)).catch(() => false)) {
      await page.mouse.click(8, 400).catch(() => {}); await sleep(1200);
      if (await page.evaluate(() => /connect secondary device|pairing code|scan to take the menu/i.test(document.body.innerText)).catch(() => false)) throw new Error('device pairing pop-up on page; not captured');
    }
    if (click) {
      const target = page.locator(click).first();
      try { await target.click({ timeout: 5000 }); }
      catch { await target.evaluate((el) => el.click(), null, { timeout: 3000 }); }
      await page.waitForLoadState('networkidle', { timeout: SET.idleTimeoutMs }).catch(() => {});
      await sleep(SET.settleMs);
    }
    const final = page.url();
    if (SKIP.test(new URL(final).pathname)) throw new Error(`redirected to a skipped path ${new URL(final).pathname}`);
    const guard = await page.evaluate(BLUR_FN);
    if (guard.password) throw new Error('login form on page; not captured');
    if (guard.visible > (SET.maxBlurredText || 40)) throw new Error(`too much visible address-like text (${guard.visible}); skipped`);
    if (guard.blurred) await sleep(250);
    const info = mobile ? null : await page.evaluate(INFO_FN).catch(() => null);
    const png = await page.screenshot({ type: 'png', animations: 'disabled', timeout: 40000 });
    return { png, info, blurred: guard.blurred > 0, final };
  } finally {
    await page.close().catch(() => {});
  }
}

function pickNavViews(base, links, max) {
  const out = [];
  const origin = new URL(base).origin;
  for (const l of links || []) {
    try {
      const u = new URL(l.href);
      u.hash = '';
      if (u.origin !== origin || SKIP.test(u.pathname) || u.search) continue;
      const key = u.pathname.replace(/\/$/, '') || '/';
      if (key === (new URL(base).pathname.replace(/\/$/, '') || '/')) continue;
      if (out.some((o) => o.key === key)) continue;
      out.push({ key, url: u.href, title: l.text || key });
    } catch {}
    if (out.length >= max) break;
  }
  return out;
}

const COVERS = new Map(); // project -> pending repo cover, so it can still be added when the live capture runs out of time
async function captureProject(browser, p, outDir) {
  const files = [];
  const views = [];
  let siteInfo = null;
  const save = async (name, png, width) => { const f = `${name}.webp`; await writeFile(new URL(f, outDir), await toWebp(png, width)); files.push(f); return `shots/${p.name}/${f}`; };
  const live = liveBase(p);
  // The repo cover (public repos only; never for live-only projects): first README image, else GitHub's preview card, else the public repo page.
  const makeCover = async () => {
    if (p.liveOnly) return null;
    const mk = (image, blurred = false) => ({ title: 'Repo cover', url: p.url, image, device: 'image', kind: 'cover', blurred });
    for (const im of (p.readmeImages || []).slice(0, SET.readmeImageMax || 3)) {
      try {
        const r = await fetch(typeof im === 'string' ? im : im.url, { signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const buf = Buffer.from(await r.arrayBuffer());
        const meta = await sharp(buf).metadata();
        if ((meta.width || 0) < 400 || (meta.height || 0) < 200) continue;
        return mk(await save('repo-cover', buf));
      } catch (e) { console.log(`    ✗ repo cover (README image): ${e.message}`); }
    }
    try {
      const r = await fetch(`https://opengraph.githubassets.com/1/${OWNER}/${p.name}`, { signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (((await sharp(buf).metadata()).width || 0) < 400) throw new Error('too small');
      return mk(await save('repo-cover', buf));
    } catch (e) { console.log(`    ✗ repo cover (preview card): ${e.message}`); }
    const gh = await browser.newContext({ viewport: SET.desktop, colorScheme: 'dark', serviceWorkers: 'block' });
    try { const r = await shoot(gh, `https://github.com/${OWNER}/${p.name}`); return mk(await save('repo-cover', r.png), r.blurred); }
    catch (e) { console.log(`    ✗ repo cover (repo page): ${e.message.split('\n')[0]}`); return null; }
    finally { await gh.close().catch(() => {}); }
  };
  const coverP = makeCover().catch(() => null);
  COVERS.set(p.name, coverP);
  if (live) {
    const desk = await browser.newContext({ viewport: SET.desktop, deviceScaleFactor: 1, colorScheme: 'dark', locale: 'en-US', userAgent: undefined, serviceWorkers: 'block' });
    try {
      const plan = (p.views && p.views.length ? p.views : [{ title: 'Landing', path: '' }]).map((v) => ({
        title: v.title, click: v.click, url: v.path ? new URL(v.path.replace(/^\//, ''), live.url.endsWith('/') ? live.url : live.url + '/').href : live.url,
      }));
      for (const v of plan.slice(0, SET.maxViews)) {
        try {
          const r = await shoot(desk, v.url, { click: v.click, dismiss: p.dismiss || [] });
          if (!siteInfo && r.info) siteInfo = r.info;
          views.push({ title: v.title, url: v.url, image: await save(`${slug(v.title)}-desktop`, r.png), device: 'desktop', kind: 'live', blurred: r.blurred });
          console.log(`    ✓ ${v.title} ${v.url}${r.blurred ? ' (blurred)' : ''}`);
        } catch (e) { console.log(`    ✗ ${v.title} ${v.url}: ${e.message.split('\n')[0]}`); }
      }
      if (!(p.views && p.views.length) && siteInfo && views.length) {
        for (const v of pickNavViews(live.url, siteInfo.links, SET.maxViews - views.length)) {
          try {
            const r = await shoot(desk, v.url, { dismiss: p.dismiss || [] });
            views.push({ title: v.title, url: v.url, image: await save(`${slug(v.title)}-desktop`, r.png), device: 'desktop', kind: 'live', blurred: r.blurred });
            console.log(`    ✓ nav ${v.title} ${v.url}`);
          } catch (e) { console.log(`    ✗ nav ${v.url}: ${e.message.split('\n')[0]}`); }
        }
      }
    } finally { await desk.close().catch(() => {}); }
    if (views.length && SET.mobile && !p.noMobile) {
      const mob = await browser.newContext({ viewport: SET.mobile, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark', serviceWorkers: 'block' });
      try {
        const r = await shoot(mob, views[0].url, { mobile: true, dismiss: p.dismiss || [] });
        views.push({ title: `${views[0].title} (mobile)`, url: views[0].url, image: await save('landing-mobile', r.png, 520), device: 'mobile', kind: 'live', blurred: r.blurred });
        console.log('    ✓ mobile');
      } catch (e) { console.log(`    ✗ mobile: ${e.message.split('\n')[0]}`); }
      finally { await mob.close().catch(() => {}); }
    }
    // Views of the working app come first; the repo cover (made in parallel, see makeCover) always goes last.
    if (views.length && !p.liveOnly) {
      const cv = await coverP;
      if (cv) { views.push(cv); console.log('    ✓ repo cover (after the live views)'); } else console.log('    ✗ no repo cover');
    }
    if (views.length) return { source: 'live', sourceUrl: live.url, sourceHow: live.how, views, siteInfo, files };
  }
  // README images
  if (p.liveOnly) return null; // live-only projects: never fall back to README images or the repo page
  for (const [i, im] of (p.readmeImages || []).slice(0, SET.readmeImageMax).entries()) {
    const img = typeof im === 'string' ? im : im.url;
    try {
      const r = await fetch(img, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      const meta = await sharp(buf).metadata();
      if ((meta.width || 0) < 300) continue;
      views.push({ title: `From the README ${i + 1}`, url: p.url, image: await save(`readme-${i + 1}`, buf), device: 'image', kind: 'cover', blurred: false });
    } catch (e) { console.log(`    ✗ readme image: ${e.message}`); }
  }
  if (views.length) return { source: 'readme', sourceUrl: p.url, views, siteInfo, files };
  // GitHub repo page
  const gh = await browser.newContext({ viewport: SET.desktop, colorScheme: 'dark', serviceWorkers: 'block' });
  try {
    const r = await shoot(gh, `https://github.com/${OWNER}/${p.name}`);
    views.push({ title: 'Repository', url: p.url, image: await save('github-desktop', r.png), device: 'desktop', kind: 'cover', blurred: r.blurred });
    return { source: 'github', sourceUrl: p.url, views, siteInfo: null, files };
  } catch (e) { console.log(`    ✗ github page: ${e.message.split('\n')[0]}`); }
  finally { await gh.close().catch(() => {}); }
  return null;
}

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--disable-dev-shm-usage', '--no-sandbox'] });
  // Only projects marked gpu:true (full-screen WebGL apps) get software-GL Chrome; it slows every other page down.
  let gpuBrowser = null;
  const gpuFor = async () => (gpuBrowser ||= await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--disable-dev-shm-usage', '--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader'] }));
  const out = { generatedAt: new Date().toISOString(), projects: { ...(prev.projects || {}) } };
  try {
    for (const p of DATA.projects) {
      if (ONLY.length && !ONLY.includes(p.name)) continue;
      console.log(`• ${p.name}`);
      if (!p.liveOnly) { try { const c = JSON.parse(await readFile(new URL(`config/features/${p.name}.json`, ROOT), 'utf8')); p.views = c.views || p.views; p.dismiss = c.dismiss || p.dismiss; p.noMobile = !!c.noMobile; } catch {} }
      const outDir = new URL(`site/shots/${p.name}/`, ROOT);
      const tmpDir = new URL(`site/shots/.tmp-${p.name}/`, ROOT);
      await mkdir(tmpDir, { recursive: true });
      let res = null;
      try { res = await withTimeout(captureProject(p.gpu ? await gpuFor() : browser, p, tmpDir), SET.projectBudgetMs, p.name); }
      catch (e) { console.log(`    ✗ ${e.message}`); }
      if (res && res.source !== 'live' && prev.projects?.[p.name]?.source === 'live' && prev.projects[p.name].views?.length) { console.log('    ! live capture failed; keeping the previous live screenshots'); res = null; }
      if (res && res.views.length) {
        await mkdir(outDir, { recursive: true });
        for (const f of await readdir(outDir)) await unlink(new URL(f, outDir)).catch(() => {});
        for (const f of res.files) await writeFile(new URL(f, outDir), await readFile(new URL(f, tmpDir)));
        const info = res.siteInfo ? {
          title: scrub(res.siteInfo.title).slice(0, 120),
          description: scrub(res.siteInfo.description).slice(0, 300),
          sections: res.siteInfo.sections.map((s) => ({ heading: scrub(s.heading), text: scrub(s.text) })).filter((s) => s.heading && s.text),
        } : (res.source === 'live' ? (prev.projects?.[p.name]?.siteInfo || null) : null);
        out.projects[p.name] = { source: res.source, sourceUrl: res.sourceUrl, capturedAt: new Date().toISOString(), views: res.views.map((v) => ({ ...v, title: scrub(v.title) })), siteInfo: info };
      } else if (prev.projects?.[p.name]) {
        console.log('    ↺ kept previous screenshots');
        out.projects[p.name] = { ...prev.projects[p.name], stale: true };
        // The live capture ran out of time, but the repo cover was made in parallel: add it after the kept live views.
        const kept = out.projects[p.name];
        if (!p.liveOnly && !kept.views.some((v) => v.kind === 'cover' || v.device === 'image')) {
          const cv = await Promise.race([COVERS.get(p.name) || null, sleep(20000).then(() => null)]);
          if (cv) {
            try {
              await mkdir(outDir, { recursive: true });
              await writeFile(new URL('repo-cover.webp', outDir), await readFile(new URL('repo-cover.webp', tmpDir)));
              kept.views = [...kept.views, { ...cv, title: scrub(cv.title) }];
              console.log('    ✓ repo cover added to the kept live views');
            } catch (e) { console.log(`    ✗ repo cover: ${e.message}`); }
          }
        }
      }
      for (const f of await readdir(tmpDir).catch(() => [])) await unlink(new URL(f, tmpDir)).catch(() => {});
      await import('node:fs/promises').then((fs) => fs.rmdir(tmpDir).catch(() => {}));
    }
  } finally { await browser.close().catch(() => {}); if (gpuBrowser) await gpuBrowser.close().catch(() => {}); }
  await writeFile(MANIFEST_URL, JSON.stringify(out, null, 2) + '\n');
  for (const [k, v] of Object.entries(out.projects)) console.log(`  ${k}: ${v.source}${v.stale ? ' (kept previous)' : ''}, ${v.views.length} views`);
}

main().catch((e) => { console.log('capture failed:', e.message); process.exitCode = 0; });
