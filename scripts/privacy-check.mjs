#!/usr/bin/env node
// Fails the build if generated data looks like it contains secrets, emails or wallet-like strings.
import { readFileSync } from 'node:fs';
const raw = readFileSync(new URL('../site/data/projects.json', import.meta.url), 'utf8');
const data = JSON.parse(raw);
// QR SVG markup is generated locally and is not text content; strip before scanning.
const scan = JSON.stringify(data, (k, v) => (k === 'qr' || k === 'homepageQr' ? undefined : v));
const bad = [
  [/[\w.+-]+@[\w-]+\.[\w.-]+/, 'email address'],
  [/\b(gh[pousr]_|github_pat_|sk-[A-Za-z0-9]|xox[abprs]-|AKIA[0-9A-Z]{16}|AIza)/, 'token-looking string'],
  [/\b0x[a-fA-F0-9]{16,}\b/, 'hex address / key'],
  [/\b[a-fA-F0-9]{40,}\b/, 'long hex string'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key block'],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/, 'IP address'],
];
let fail = false;
for (const [re, label] of bad) { const m = scan.match(re); if (m) { console.error(`privacy-check: found ${label}: ${m[0].slice(0, 12)}…`); fail = true; } }
if (data.projects.some((p) => p.private)) { console.error('privacy-check: private repo flag'); fail = true; }
const GH = /^https:\/\/github\.com\//;
const SC = /^https:\/\/(soundcloud\.com|w\.soundcloud\.com|i1\.sndcdn\.com|api\.soundcloud\.com)\//;
const REL = /^(featured\/|data\/|\.\/)/;
for (const p of data.projects) {
  if (!GH.test(p.url)) { console.error('privacy-check: unexpected url', p.url); fail = true; }
  if (p.homepage && !/^https:\/\//.test(p.homepage)) { console.error('privacy-check: unexpected homepage', p.homepage); fail = true; }
  const f = p.featured;
  if (!f) continue;
  const urls = [f.profile, ...(f.covers || []).map((c) => c.url), ...(f.samples || []).map((c) => c.url)];
  for (const u of urls) {
    if (u && !SC.test(u) && !GH.test(u)) { console.error('privacy-check: unexpected featured url', u); fail = true; }
  }
  const imgs = [f.avatar, ...(f.covers || []).map((c) => c.image), ...(f.samples || []).map((c) => c.image)];
  for (const img of imgs) {
    if (img && !REL.test(img) && !SC.test(img)) { console.error('privacy-check: unexpected featured image', img); fail = true; }
  }
}
if (fail) process.exit(1);
console.log(`privacy-check: OK (${data.projects.length} projects)`);
