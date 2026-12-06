// Embeds the screenshot manifest into site/data/projects.json and re-composes key features with the
// freshest live-site info (headings + meta description). Safe to run when shots.json is missing.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { composeFeatures, scrub, LOCALPATH } from './lib.mjs';

const ROOT = new URL('../', import.meta.url);
const P = new URL('site/data/projects.json', ROOT);
const S = new URL('site/data/shots.json', ROOT);
const data = JSON.parse(await readFile(P, 'utf8'));
const shots = existsSync(S) ? JSON.parse(await readFile(S, 'utf8')) : { projects: {} };

for (const p of data.projects) {
  let override = {};
  try { override = JSON.parse(await readFile(new URL(`config/features/${p.name}.json`, ROOT), 'utf8')); } catch {}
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
  delete p.views; delete p.dismiss; delete p.readmeLinks;
  console.log(`  ${p.name}: ${p.shots ? `${p.shots.source} ${p.shots.views.length} views${p.shots.stale ? ' (previous)' : ''}` : 'no screenshots'}, ${p.features.length} features`);
}
data.shotsGeneratedAt = shots.generatedAt || null;
await writeFile(P, JSON.stringify(data, null, 2) + '\n');
