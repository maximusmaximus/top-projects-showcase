// Sums public VOIDRIDE SoundCloud stats across every public track.
// Uses the same public, anonymous client id that soundcloud.com's own web player uses; it is read
// from soundcloud.com's public JS at runtime, kept in memory only, and never written, committed or logged.
// On any failure the last good snapshot (site/data/voidride.json, committed or cached) is left untouched.
import { readFile, writeFile } from 'node:fs/promises';

const CFG = JSON.parse(await readFile(new URL('../config/features/Mcmusic.json', import.meta.url), 'utf8')).featured;
const OUT = new URL('../site/data/voidride.json', import.meta.url);
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
const SC_PAGE = /^https:\/\/soundcloud\.com\/[a-z0-9_-]+\/[a-z0-9_-]+$/i;
let CID = null;

const safe = (u) => String(u).split('?')[0]; // never print a query string (it would carry the client id)

async function get(url, type = 'json', ms = 20000) {
  let r;
  try {
    r = await fetch(url, { headers: { 'User-Agent': UA, Accept: type === 'json' ? 'application/json' : '*/*' }, signal: AbortSignal.timeout(ms) });
  } catch (e) {
    throw new Error(`fetch failed for ${safe(url)}: ${e.name}`);
  }
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${safe(url)}`);
  return type === 'json' ? r.json() : r.text();
}

async function findClientId() {
  const html = await get('https://soundcloud.com/', 'text');
  const srcs = [...html.matchAll(/<script[^>]+src="(https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js)"/g)].map((m) => m[1]).reverse();
  for (const src of srcs.slice(0, 12)) {
    const js = await get(src, 'text').catch(() => '');
    const m = js.match(/[{,]client_id:"([a-zA-Z0-9]{20,40})"/) || js.match(/client_id=([a-zA-Z0-9]{20,40})/);
    if (m) return m[1];
  }
  throw new Error('public client id not found in soundcloud.com assets');
}

const withId = (u) => `${u}${u.includes('?') ? '&' : '?'}client_id=${CID}`;

async function main() {
  CID = await findClientId();
  const user = CFG.userId
    ? await get(withId(`https://api-v2.soundcloud.com/users/${CFG.userId}`))
    : await get(withId(`https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(CFG.profile)}`));
  if (!user || user.kind !== 'user' || typeof user.track_count !== 'number') throw new Error('unexpected user payload');
  async function collect(path, kind) {
    const items = [];
    let next = `https://api-v2.soundcloud.com${path}${path.includes('?') ? '&' : '?'}limit=200&linked_partitioning=1`;
    for (let page = 0; next && page < 30; page++) {
      const body = await get(withId(next.replace(/([?&])client_id=[^&]*&?/, '$1')));
      for (const t of body.collection || []) if (t && (!kind || t.kind === kind)) items.push(t);
      next = body.next_href || null;
    }
    return items;
  }
  // Prefer the public collection the sum walks, not the profile's track_count / playlist_count
  // (those can lag or exclude items the listing still returns).
  const tracks = await collect(`/users/${user.id}/tracks`, 'track');
  if (!tracks.length) throw new Error('no public tracks returned');
  const playlists = await collect(`/users/${user.id}/playlists`, 'playlist');
  const sum = (k) => tracks.reduce((a, t) => a + (Number.isFinite(t[k]) ? t[k] : 0), 0);
  const top = [...tracks].sort((a, b) => (b.playback_count || 0) - (a.playback_count || 0)).slice(0, 8)
    .map((t) => ({ title: String(t.title || '').slice(0, 80), url: String(t.permalink_url || ''), plays: t.playback_count || 0, likes: t.likes_count || 0, art: /^https:\/\/i1\.sndcdn\.com\//.test(t.artwork_url || '') ? t.artwork_url.replace('-large.', '-t300x300.') : '' }))
    .filter((t) => SC_PAGE.test(t.url));
  const snap = {
    asOf: new Date().toISOString(),
    source: 'soundcloud-api',
    method: 'Summed playback, like, repost, comment and download counts over every public track via api-v2 (no login).',
    profile: CFG.profile,
    plays: sum('playback_count'),
    likes: sum('likes_count'),
    reposts: sum('reposts_count'),
    comments: sum('comment_count'),
    downloads: sum('download_count'),
    followers: user.followers_count,
    following: user.followings_count,
    tracks: tracks.length,
    tracksSummed: tracks.length,
    playlists: playlists.length || user.playlist_count,
    topTracks: top,
  };
  CID = null;
  await writeFile(OUT, JSON.stringify(snap, null, 2) + '\n');
  console.log(`VOIDRIDE stats: ${snap.plays} plays, ${snap.likes} likes, ${snap.reposts} reposts, ${snap.comments} comments, ${snap.downloads} downloads over ${snap.tracks} public tracks; ${snap.followers} followers, ${snap.playlists} playlists (profile said ${user.track_count} tracks, ${user.playlist_count} playlists)`);
}

main().catch((e) => {
  CID = null;
  console.log(`VOIDRIDE stats: kept last good snapshot (${String(e.message).replace(/client_id=[^&\s]+/g, 'client_id=***')})`);
});
