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
  const views = (s?.views || []).filter((v) => existsSync(new URL(`site/${v.image}`, ROOT)));
  p.shots = s && views.length ? {
    source: s.source,
    sourceUrl: s.sourceUrl,
    capturedAt: s.capturedAt,
    stale: !!s.stale,
    views: views.map((v) => ({ title: scrub(v.title), url: v.url, image: v.image, device: v.device, blurred: !!v.blurred })),
  } : null;
  p.readmeFeatures = (p.readmeFeatures || []).filter((f) => !LOCALPATH.test(`${f.title} ${f.text}`));
  if (LOCALPATH.test(p.summary || '')) p.summary = '';
  p.siteTitle = s?.siteInfo?.title || '';
  p.features = composeFeatures(p, override, s?.siteInfo || null);
  p.oneLiner = sums.projects?.[p.name]?.line || heuristicLine({ name: p.name, description: p.description, siteDescription: s?.siteInfo?.description });
  delete p.views; delete p.dismiss; delete p.readmeLinks; delete p.oneLinerOverride; delete p.gpu;
  console.log(`  ${p.name}: ${p.shots ? `${p.shots.source} ${p.shots.views.length} views${p.shots.stale ? ' (previous)' : ''}` : 'no screenshots'}, ${p.features.length} features`);
}
data.theme = sums.theme?.text || heuristicTheme(data.projects.map((x) => x.oneLiner));
data.shotsGeneratedAt = shots.generatedAt || null;
await writeFile(P, JSON.stringify(data, null, 2) + '\n');
