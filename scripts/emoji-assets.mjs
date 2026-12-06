// Downloads the Xero Emoji used by the deck (config/emoji.json) into site/emoji/<code>.webp.
// Only missing files are fetched, so this is quick once the committed copies exist.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import sharp from 'sharp';

const cfg = JSON.parse(await readFile(new URL('../config/emoji.json', import.meta.url), 'utf8'));
const dir = new URL('../site/emoji/', import.meta.url);
await mkdir(dir, { recursive: true });
let got = 0, failed = 0;
for (const [name, code] of Object.entries(cfg.codes)) {
  const out = new URL(`${code}.webp`, dir);
  if (existsSync(out)) continue;
  try {
    const r = await fetch(`${cfg.source}${code}.png`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const webp = await sharp(Buffer.from(await r.arrayBuffer())).resize(160, 160, { fit: 'inside' }).webp({ quality: 84 }).toBuffer();
    await writeFile(out, webp);
    got++;
  } catch (e) { failed++; console.log(`  emoji ${name} (${code}): ${e.message}`); }
}
console.log(`emoji assets: ${got} downloaded, ${failed} failed`);
