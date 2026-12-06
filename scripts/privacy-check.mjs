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
for (const p of data.projects) if (!p.url.startsWith('https://github.com/')) { console.error('privacy-check: unexpected url', p.url); fail = true; }
if (fail) process.exit(1);
console.log(`privacy-check: OK (${data.projects.length} projects)`);
