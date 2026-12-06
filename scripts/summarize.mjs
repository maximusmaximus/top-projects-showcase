// Writes a plain few-word line for every project and one deck theme to site/data/summaries.json.
// Order for each project: config override -> cached result (same content hash) -> language model -> plain heuristic.
// Language model providers, tried in order, each probed once per run and skipped if the reply is not a real completion:
//   1. any OpenAI-compatible endpoint: SUMMARY_API_URL + SUMMARY_API_KEY (+ SUMMARY_MODEL), e.g. repository secrets
//   2. GitHub Models via the Actions GITHUB_TOKEN (needs `models: read`). GitHub retired this service on 2026-07-30,
//      so it normally reports "unavailable" and the plain heuristic is used.
// Replies are validated (<= 10 words, no buzzwords, no jargon, no numbers that are not in the sources) before use.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { scrub, checkLine, heuristicLine, heuristicTheme, BUZZ } from './lib.mjs';

const ROOT = new URL('../', import.meta.url);
const SET = JSON.parse(await readFile(new URL('config/settings.json', ROOT), 'utf8'));
const CFG = SET.summaries || {};
const OUT = new URL('site/data/summaries.json', ROOT);
const data = JSON.parse(await readFile(new URL('site/data/projects.json', ROOT), 'utf8'));
const shots = existsSync(new URL('site/data/shots.json', ROOT)) ? JSON.parse(await readFile(new URL('site/data/shots.json', ROOT), 'utf8')) : { projects: {} };
const prev = existsSync(OUT) ? JSON.parse(await readFile(OUT, 'utf8')) : {};
const OWNER = (data.owner && data.owner.login) || 'maximusmaximus';
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const MAXW = CFG.maxWords || 10;
const VERSION = CFG.promptVersion || 1;
const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);

const SYSTEM = `You write short plain-language labels for project slides.
Use only facts in the text you are given. Reply with ONE phrase of at most 8 words that says what the project is or does.
Use everyday words a child could follow. No buzzwords (platform, solution, leverage, seamless, powerful, innovative, cutting-edge, AI-powered, next-generation, ecosystem), no hype, no emoji, no quotation marks, no final period.
Do not add numbers, names or claims that are not in the text. Do not mention GitHub, code or repositories. Reply with the phrase only.`;
const THEME_SYSTEM = `You write one short plain-language line for a slideshow header.
You are given one-line labels for the projects in the deck. Say what they have in common in at most 12 words, using only what the labels say.
Everyday words, no buzzwords, no hype, no emoji, no quotation marks, no final period. Reply with the line only.`;

/* ---- providers ---- */
const providers = [];
if (process.env.SUMMARY_API_URL && process.env.SUMMARY_API_KEY) providers.push({ name: 'configured-provider', url: process.env.SUMMARY_API_URL.replace(/\/$/, '') + '/chat/completions', key: process.env.SUMMARY_API_KEY, model: process.env.SUMMARY_MODEL || 'gpt-4o-mini', headers: {} });
if (TOKEN) providers.push({ name: 'github-models', url: 'https://models.github.ai/inference/chat/completions', key: TOKEN, model: CFG.model || 'openai/gpt-4.1-mini', headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
const dead = new Set();

async function ask(system, user) {
  for (const p of providers) {
    if (dead.has(p.name)) continue;
    try {
      const r = await fetch(p.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}`, ...p.headers },
        body: JSON.stringify({ model: p.model, temperature: 0, max_tokens: 40, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
        signal: AbortSignal.timeout(30000),
      });
      const text = await r.text();
      let j = null; try { j = JSON.parse(text); } catch {}
      const content = j?.choices?.[0]?.message?.content;
      if (!r.ok || typeof content !== 'string') { dead.add(p.name); console.log(`  summaries: ${p.name} unavailable (HTTP ${r.status}, not a completion)`); continue; }
      return { text: content.trim().replace(/^["'“”]+|["'“”.]+$/g, ''), provider: p.name, model: p.model };
    } catch (e) { dead.add(p.name); console.log(`  summaries: ${p.name} unavailable (${e.name})`); }
  }
  return null;
}

async function readme(name) {
  if (!TOKEN && !process.env.GH_TOKEN) {/* anonymous is fine for public repos */}
  try {
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${name}/readme`, { headers: { 'User-Agent': 'top-projects-showcase', Accept: 'application/vnd.github.raw+json', ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) }, signal: AbortSignal.timeout(20000) });
    return r.ok ? (await r.text()) : '';
  } catch { return ''; }
}
async function override(name) {
  try { return JSON.parse(await readFile(new URL(`config/features/${name}.json`, ROOT), 'utf8')).oneLiner || ''; } catch { return ''; }
}

const out = { version: VERSION, generatedAt: new Date().toISOString(), projects: {}, theme: null };
for (const p of data.projects) {
  const site = shots.projects?.[p.name]?.siteInfo || {};
  const readmeText = p.liveOnly ? '' : scrub((await readme(p.name)).slice(0, 4000)); // live-only projects: the repo is never read
  const sources = [p.description, site.title, site.description, readmeText].filter(Boolean).join('\n');
  const key = hash(`${VERSION}|${p.name}|${sources}`);
  const old = prev.projects?.[p.name];
  const ov = scrub(p.liveOnly ? (p.oneLinerOverride || '') : await override(p.name));
  let rec;
  if (ov && !checkLine(ov, ov, 14)) rec = { hash: key, line: ov, source: 'override' };
  else if (old && old.hash === key && old.source === 'model') rec = old; // model answers are cached by content hash; plain heuristics are cheap, so they are always recomputed
  else {
    let line = '', source = '', model = '';
    for (let attempt = 0; attempt < 2 && !line; attempt++) {
      const got = await ask(SYSTEM, `Project: ${p.name}\nDescription: ${p.description || '(none)'}\nWebsite title: ${site.title || '(none)'}\nWebsite description: ${site.description || '(none)'}\nREADME start:\n${readmeText.slice(0, 1800)}${attempt ? '\n\nYour last reply broke a rule. Use plain words and at most 8 words.' : ''}`);
      if (!got) break;
      const why = checkLine(scrub(got.text), sources, MAXW);
      if (!why) { line = scrub(got.text); source = 'model'; model = `${got.provider}:${got.model}`; }
      else console.log(`  summaries: rejected model line for ${p.name} (${why})`);
    }
    if (!line) { line = heuristicLine({ name: p.name, description: p.description, siteDescription: site.description, readmeIntro: readmeText }); source = 'heuristic'; }
    rec = { hash: key, line, source, ...(model ? { model } : {}) };
  }
  out.projects[p.name] = rec;
  console.log(`  ${p.name}: "${rec.line}" [${rec.source}]`);
}

const lines = data.projects.map((p) => out.projects[p.name].line);
const themeKey = hash(`${VERSION}|${lines.join('|')}`);
const themeOverride = SET.deck?.themeOverride || '';
const oldTheme = prev.theme;
if (themeOverride && !checkLine(themeOverride, themeOverride, 16)) out.theme = { hash: themeKey, text: scrub(themeOverride), source: 'override' };
else if (oldTheme && oldTheme.hash === themeKey && oldTheme.source === 'model') out.theme = oldTheme;
else {
  let text = '', model = '';
  for (let attempt = 0; attempt < 2 && !text; attempt++) {
    const got = await ask(THEME_SYSTEM, `Project labels:\n${lines.map((l) => `- ${l}`).join('\n')}${attempt ? '\n\nYour last reply broke a rule. Use plain words and at most 12 words.' : ''}`);
    if (!got) break;
    const why = checkLine(scrub(got.text), lines.join(' '), 14);
    if (!why) { text = scrub(got.text); model = `${got.provider}:${got.model}`; } else console.log(`  summaries: rejected theme (${why})`);
  }
  out.theme = text ? { hash: themeKey, text, source: 'model', model } : { hash: themeKey, text: heuristicTheme(lines), source: 'heuristic' };
}
console.log(`  theme: "${out.theme.text}" [${out.theme.source}]`);
await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
