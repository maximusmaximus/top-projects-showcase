// Embeds the screenshot manifest into site/data/projects.json and re-composes key features with the
// freshest live-site info (headings + meta description). Safe to run when shots.json is missing.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { composeFeatures, scrub, LOCALPATH, heuristicLine, heuristicTheme } from './lib.mjs';

const ROOT = new URL('../', import.meta.url);
const P = new URL('site/data/projects.json', ROOT);
const S = new URL('site/data/shots.json', ROOT);
const data = JSON.parse(await readFile(P, 'utf8'));
const SUM = new URL('site/data/summaries.json', ROOT);
const sums = existsSync(SUM) ? JSON.parse(await readFile(SUM, 'utf8')) : { projects: {} };
const shots = existsSync(S) ? JSON.parse(await readFile(S, 'utf8')) : { projects: {} };

const LIVE = JSON.parse(await readFile(new URL('config/live-only.json', ROOT), 'utf8')).projects || [];
for (const p of data.projects) {
  let override = {};
  if (p.liveOnly) { const e = LIVE.find((x) => x.name === p.name) || {}; override = { coreItems: e.coreItems || [], replaceCoreItems: !!(e.coreItems && e.coreItems.length) }; }
  else { try { override = JSON.parse(await readFile(new URL(`config/features/${p.name}.json`, ROOT), 'utf8')); } catch {} }
  const s = shots.projects?.[p.name];
  // Order is enforced here for every project: working live-app views first (desktop before mobile), repo cover shots last.
  // Live-only projects never show a repo cover. Old manifests without `kind` are classified by device/url.
  const kindOf = (v) => v.kind || (v.device === 'image' || /^https:\/\/github\.com\//.test(v.url || '') ? 'cover' : 'live');
  const rank = (v) => (kindOf(v) === 'cover' ? 2 : v.device === 'mobile' ? 1 : 0);
  const views = (s?.views || []).filter((v) => existsSync(new URL(`site/${v.image}`, ROOT)))
    .filter((v) => !(p.liveOnly && kindOf(v) === 'cover'))
    .map((v, k) => ({ v, k })).sort((a, b) => rank(a.v) - rank(b.v) || a.k - b.k).map((x) => ({ ...x.v, kind: kindOf(x.v) }));
  p.shots = s && views.length ? {
    source: s.source,
    sourceUrl: s.sourceUrl,
    capturedAt: s.capturedAt,
    stale: !!s.stale,
    views: views.map((v) => ({ title: scrub(v.title), url: v.url, image: v.image, device: v.device, kind: v.kind, blurred: !!v.blurred })),
  } : null;
  p.readmeFeatures = (p.readmeFeatures || []).filter((f) => !LOCALPATH.test(`${f.title} ${f.text}`));
  if (LOCALPATH.test(p.summary || '')) p.summary = '';
  p.siteTitle = s?.siteInfo?.title || '';
  p.features = composeFeatures(p, override, s?.siteInfo || null);
  p.oneLiner = sums.projects?.[p.name]?.line || heuristicLine({ name: p.name, description: p.description, siteDescription: s?.siteInfo?.description });
  delete p.views; delete p.dismiss; delete p.readmeLinks; delete p.oneLinerOverride; delete p.gpu;
  console.log(`  ${p.name}: ${p.shots ? `${p.shots.source} ${p.shots.views.length} views${p.shots.stale ? ' (previous)' : ''}` : 'no screenshots'}, ${p.features.length} features`);
}
// Overall numbers for the title slide, recomputed every build. Live-only projects have no commit data, so they add nothing to hours or updates.
const real = data.projects.filter((x) => !x.liveOnly);
data.totals = {
  projects: data.projects.length,
  hours: Math.round(real.reduce((a, x) => a + (x.buildHours?.hours > 0 ? x.buildHours.hours : 0), 0) * 10) / 10,
  hoursProjects: real.filter((x) => x.buildHours?.hours > 0).length,
  updates: real.reduce((a, x) => a + (x.totalCommits > 0 ? x.totalCommits : 0), 0),
  screenshots: data.projects.reduce((a, x) => a + (x.shots?.views?.length || 0), 0),
  liveSites: data.projects.filter((x) => x.product && x.product.kind !== 'repo').length,
};
data.theme = sums.theme?.text || heuristicTheme(data.projects.map((x) => x.oneLiner));
data.shotsGeneratedAt = shots.generatedAt || null;
await writeFile(P, JSON.stringify(data, null, 2) + '\n');
