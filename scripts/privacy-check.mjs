#!/usr/bin/env node
// Fails the build if generated data looks like it contains secrets, emails or wallet-like strings.
import { readFileSync, existsSync, statSync } from 'node:fs';
const read = (f) => { const u = new URL(`../site/data/${f}`, import.meta.url); return existsSync(u) ? JSON.parse(readFileSync(u, 'utf8')) : null; };
const data = read('projects.json');
const LIVE_OK = JSON.parse(readFileSync(new URL('../config/live-only.json', import.meta.url), 'utf8')).projects || [];
const shots = read('shots.json') || { projects: {} };
const vr = read('voidride.json');
const sums = read('summaries.json');
// QR SVG markup is generated locally and is not text content; strip before scanning.
const scan = JSON.stringify([data, shots, vr, sums], (k, v) => (['qr', 'homepageQr', 'productQr', 'homeQr'].includes(k) ? undefined : v));
const bad = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/, 'email address'],
  [/\b(gh[pousr]_|github_pat_|sk-[A-Za-z0-9]|xox[abprs]-|AKIA[0-9A-Z]{16}|AIza)/, 'token-looking string'],
  [/\b0x[a-fA-F0-9]{16,}\b/, 'hex address / key'],
  [/\b[a-fA-F0-9]{40,}\b/, 'long hex string'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key block'],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/, 'IP address'],
  [/\bpoa1[1-9A-HJ-NP-Za-km-z]{20,}/, 'POA wallet address'],
  [/(\/mnt\/|\b[A-Z]:[\\/]|\/home\/[a-z]|\/Users\/[A-Za-z])/, 'local file path'],
  [/client_id|client_secret|oauth_token|access_token/i, 'API credential parameter'],
];
let fail = false;
for (const [re, label] of bad) { const m = scan.match(re); if (m) { console.error(`privacy-check: found ${label}: ${m[0].slice(0, 12)}…`); fail = true; } }
if (data.projects.some((p) => p.private)) { console.error('privacy-check: private repo flag'); fail = true; }
const GH = /^https:\/\/github\.com\//;
const SC = /^https:\/\/(soundcloud\.com|w\.soundcloud\.com|i1\.sndcdn\.com|api\.soundcloud\.com)\//;
const REL = /^(featured\/|data\/|\.\/)/;
const SHOT = (name) => new RegExp(`^shots/${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/[a-z0-9-]+\\.webp$`);
for (const [name, s] of Object.entries(shots.projects || {})) {
  for (const v of s.views || []) if (!SHOT(name).test(v.image) || !/^https:\/\//.test(v.url)) { console.error('privacy-check: unexpected screenshot entry', name, v.image); fail = true; }
}
if (vr) {
  const allowed = new Set(['asOf', 'source', 'method', 'profile', 'plays', 'likes', 'reposts', 'comments', 'downloads', 'followers', 'following', 'tracks', 'tracksSummed', 'playlists', 'topTracks']);
  for (const k of Object.keys(vr)) if (!allowed.has(k)) { console.error('privacy-check: unexpected voidride.json key', k); fail = true; }
  for (const t of vr.topTracks || []) if (!SC.test(t.url) || (t.art && !SC.test(t.art))) { console.error('privacy-check: unexpected top track url'); fail = true; }
}
for (const p of data.projects) {
  const vs = p.shots?.views || [];
  const firstCover = vs.findIndex((v) => v.kind === 'cover');
  if (firstCover >= 0 && vs.slice(firstCover).some((v) => v.kind !== 'cover')) { console.error('privacy-check: live views must come before the repo cover for', p.name); fail = true; }
  if (p.liveOnly && vs.some((v) => v.kind === 'cover')) { console.error('privacy-check: live-only project has a repo cover', p.name); fail = true; }
  for (const v of p.shots?.views || []) if (!SHOT(p.name).test(v.image)) { console.error('privacy-check: unexpected screenshot path', v.image); fail = true; }
  if (p.liveOnly) {
    // live-only (possibly private) projects: nothing from the repo may appear anywhere in the entry
    const j = JSON.stringify(p);
    if (/github\.com|githubusercontent|api\.github/i.test(j)) { console.error('privacy-check: repo reference in live-only project', p.name); fail = true; }
    if (p.url || p.buildHours || p.stars || p.totalCommits || p.readmeWords || p.sizeKb || p.created || p.pushed) { console.error('privacy-check: repo data in live-only project', p.name); fail = true; }
    if (!LIVE_OK.some((e) => e.name === p.name && e.liveUrl === p.product?.url)) { console.error('privacy-check: live-only product url not from config', p.name); fail = true; }
    if (p.shots && p.shots.source !== 'live') { console.error('privacy-check: live-only project must use live screenshots only', p.name); fail = true; }
  } else if (!GH.test(p.url)) { console.error('privacy-check: unexpected url', p.url); fail = true; }
  if (p.homepage && !/^https:\/\//.test(p.homepage)) { console.error('privacy-check: unexpected homepage', p.homepage); fail = true; }
  const f = p.featured;
  if (!f) continue;
  const urls = [f.profile, ...(f.covers || []).map((c) => c.url), ...(f.samples || []).map((c) => c.url), ...(f.topTracks || []).map((c) => c.url)];
  for (const u of urls) {
    if (u && !SC.test(u) && !GH.test(u)) { console.error('privacy-check: unexpected featured url', u); fail = true; }
  }
  const imgs = [f.avatar, ...(f.covers || []).map((c) => c.image), ...(f.samples || []).map((c) => c.image), ...(f.topTracks || []).map((c) => c.art)];
  for (const img of imgs) {
    if (img && !REL.test(img) && !SC.test(img)) { console.error('privacy-check: unexpected featured image', img); fail = true; }
  }
}
// logo wordmark fonts: subset files only, nothing personal in the manifest
{
  const lg = JSON.parse(readFileSync(new URL('../site/fonts/logo/logos.json', import.meta.url), 'utf8'));
  if ((lg.fonts || []).length !== 10) { console.error('privacy-check: expected 10 logo fonts'); fail = true; }
  for (const f of lg.fonts || []) {
    const u = new URL(`../site/${f.file}`, import.meta.url);
    if (!/^fonts\/logo\/[a-z0-9-]+\.woff2$/.test(f.file) || !existsSync(u) || statSync(u).size > 90000) { console.error('privacy-check: bad logo font', f.file); fail = true; }
    if (/@|mailto|http/i.test(JSON.stringify(f))) { console.error('privacy-check: personal data in logo manifest', f.name); fail = true; }
    if (!/^[A-Z' \u2019]+$/.test(f.text)) { console.error('privacy-check: logo text must be the wordmark only', f.name); fail = true; }
  }
}
// generated text: plain one-liners and the deck theme
const wc = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;
for (const p of data.projects) {
  if (!p.oneLiner || wc(p.oneLiner) > 14) { console.error('privacy-check: missing or long one-liner for', p.name); fail = true; }
  if (!p.product || !/^https:\/\//.test(p.product.url)) { console.error('privacy-check: missing product link for', p.name); fail = true; }
  for (const e of p.emoji || []) if (!/^[0-9a-f]{4,6}(-[0-9a-f]{4,6})*$/.test(e.code)) { console.error('privacy-check: odd emoji code', e.code); fail = true; }
}
if (!data.theme || wc(data.theme) > 16) { console.error('privacy-check: missing or long theme'); fail = true; }
if (fail) process.exit(1);
console.log(`privacy-check: OK (${data.projects.length} projects)`);
