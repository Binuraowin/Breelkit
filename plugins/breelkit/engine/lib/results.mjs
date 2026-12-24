// Remembers how each published reel performed and compares like with like.
import fs from 'node:fs';
import path from 'node:path';
import { HOME, UserError, readJson, writeJson } from './env.mjs';
import { PLATFORMS } from './post.mjs';
import { parseNarration } from './reel.mjs';

const FILE = () => path.join(HOME, 'results.json');
export const LESSONS = () => path.join(HOME, 'lessons.md');
const COUNTS = ['views', 'likes', 'comments', 'shares', 'saves', 'follows'];
const PERCENTS = ['stayed', 'watched'];
export const NUMBERS = [...COUNTS, ...PERCENTS, 'skip', 'seconds'];

// Views keep growing, so posts are compared at about the same age: the reading nearest day 7.
const AGE = { target: 7, min: 5, max: 10 };
// Below this, a difference is more likely to be luck than a pattern.
const MIN_POSTS = 8, MIN_GROUP = 3, MIN_RATIO = 1.3;

function load() {
  if (!fs.existsSync(FILE())) return { posts: [] };
  let d;
  try { d = readJson(FILE()); } catch (e) { throw new UserError(`results.json is not valid JSON: ${e.message}`); }
  if (!Array.isArray(d.posts)) throw new UserError('results.json has no "posts" list.');
  return d;
}
function save(d) { // write beside, then swap, so a crash can't leave half a file
  fs.mkdirSync(HOME, { recursive: true });
  writeJson(`${FILE()}.tmp`, d);
  fs.renameSync(`${FILE()}.tmp`, FILE());
}
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function day(v, label) {
  const t = /^\d{4}-\d\d-\d\d$/.test(v) ? new Date(`${v}T00:00:00Z`) : null;
  if (!t || isNaN(t) || t.toISOString().slice(0, 10) !== v) throw new UserError(`${label} must be a real date like 2026-12-24.`);
  if (v > localDay()) throw new UserError(`${label} is in the future.`);
  return v;
}
const ageOf = (post, s) => Math.round((Date.parse(s.date) - Date.parse(post.posted)) / 864e5);

// What the reel was like when it was published. Kept here, so later edits don't rewrite history.
function traitsOf(reel) {
  const first = reel.scenes.find(s => s.narration)?.narration || '';
  const t = path.join(reel.dir, 'audio', 'timing.json');
  const seconds = fs.existsSync(t) ? Math.round(readJson(t).total * 10) / 10 : null;
  const length = seconds === null ? null : seconds < 20 ? 'under 20s' : seconds < 30 ? '20 to 30s' : seconds < 45 ? '30 to 45s' : '45s or more';
  return { hook: reel.traits?.hook || null, topic: reel.traits?.topic || null, style: reel.style, voice: reel.voice, length, seconds, scenes: reel.scenes.length, opening: parseNarration(first).words.slice(0, 14).join(' ') };
}

export function logResult(reel, platform, o) {
  if (!(platform in PLATFORMS)) throw new UserError(`Which platform? Use: ${Object.keys(PLATFORMS).join(', ')}`);
  const snap = { date: day(o.date || localDay(), '--date') };
  for (const k of NUMBERS) {
    if (o[k] === undefined) continue;
    // "1,234" is fine. "1.2K" is not, because guessing would hide a wrong number.
    const raw = o[k].replace(/,(?=\d{3}(\D|$))/g, '').replace(/%$/, '');
    if (!/^\d+(\.\d+)?$/.test(raw)) throw new UserError(`--${k} must be a plain number, like 1200.`);
    const n = +raw;
    if (COUNTS.includes(k) && !Number.isInteger(n)) throw new UserError(`--${k} must be a whole number.`);
    if (['stayed', 'skip'].includes(k) && n > 100) throw new UserError(`--${k} is a percentage from 0 to 100.`);
    snap[k] = n;
  }
  if (snap.skip !== undefined) { snap.stayed ??= Math.round((100 - snap.skip) * 10) / 10; delete snap.skip; }
  const db = load(), slug = path.basename(reel.dir);
  let post = db.posts.find(p => p.reel === slug && p.platform === platform);
  const isNew = !post;
  if (isNew) {
    if (!o.posted) throw new UserError(`First time logging this reel on ${platform}: add --posted with the date it went live.`);
    post = { reel: slug, title: reel.title || slug, platform, posted: '', traits: traitsOf(reel), snapshots: [] };
  }
  if (o.posted) post.posted = day(o.posted, '--posted');
  if (o.url) { if (!/^https?:\/\//.test(o.url)) throw new UserError('--url must start with https://'); post.url = o.url; }
  if ([snap, ...post.snapshots].some(s => s.date < post.posted)) throw new UserError('A reading cannot be from before the post went live.');
  if (Object.keys(snap).length > 1) {
    if (snap.seconds !== undefined && snap.watched === undefined && post.traits.seconds) snap.watched = Math.round(snap.seconds / post.traits.seconds * 1000) / 10;
    const same = post.snapshots.find(s => s.date === snap.date);
    if (same) Object.assign(same, snap); else post.snapshots.push(snap);
    post.snapshots.sort((a, b) => a.date.localeCompare(b.date));
    const at = post.snapshots.findIndex(s => s.date === snap.date), before = post.snapshots.slice(0, at).findLast(s => s.views !== undefined);
    if (snap.views !== undefined && before && snap.views < before.views) console.log(`note  views went down since ${before.date} (${before.views} to ${snap.views}); check the number`);
  } else if (!isNew && !o.posted && !o.url) throw new UserError(`Nothing to save. Add at least one of: ${NUMBERS.map(n => `--${n}`).join(' ')}`);
  if (isNew) db.posts.push(post);
  save(db);
  const shown = Object.entries(snap).filter(([k]) => k !== 'date').map(([k, v]) => `${k} ${v}`).join(', ');
  console.log(`Saved ${slug} on ${PLATFORMS[platform].name}, day ${ageOf(post, snap)}${shown ? `: ${shown}` : ''}`);
}

const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const fmt = n => (n === undefined || n === null ? '-' : n.toLocaleString('en-US', { maximumFractionDigits: 1 }));
function weekOne(p) {
  return p.snapshots.filter(s => s.views !== undefined && ageOf(p, s) >= AGE.min && ageOf(p, s) <= AGE.max)
    .sort((a, b) => Math.abs(ageOf(p, a) - AGE.target) - Math.abs(ageOf(p, b) - AGE.target))[0];
}

export function stats(only) {
  if (only && !(only in PLATFORMS)) throw new UserError(`Unknown platform "${only}". Use: ${Object.keys(PLATFORMS).join(', ')}`);
  const db = load(), posts = db.posts.filter(p => !only || p.platform === only);
  if (!posts.length) { console.log('No results saved yet.'); return; }
  for (const id of Object.keys(PLATFORMS)) {
    const mine = posts.filter(p => p.platform === id);
    if (!mine.length) continue;
    const ready = mine.map(p => ({ p, s: weekOne(p) })).filter(x => x.s), base = ready.length ? median(ready.map(x => x.s.views)) : 0;
    console.log(`\n## ${PLATFORMS[id].name}: ${mine.length} post${mine.length === 1 ? '' : 's'}, ${ready.length} with a day 7 reading${ready.length ? `, usual views ${fmt(base)}` : ''}\n`);
    console.log('| Reel | Posted | Latest views | Day 7 views | vs usual | Stayed % | Watched % | Likes | Shares | Saves |\n|---|---|---|---|---|---|---|---|---|---|');
    for (const p of [...mine].sort((a, b) => b.posted.localeCompare(a.posted))) {
      const s = weekOne(p), last = k => p.snapshots.findLast(x => x[k] !== undefined)?.[k];
      const views = p.snapshots.findLast(x => x.views !== undefined);
      console.log(`| ${p.reel} | ${p.posted} | ${views ? `${fmt(views.views)} (day ${ageOf(p, views)})` : '-'} | ${fmt(s?.views)} | ${s && base && ready.length > 1 ? `${(s.views / base).toFixed(1)}x` : '-'} | ${fmt(last('stayed'))} | ${fmt(last('watched'))} | ${fmt(last('likes'))} | ${fmt(last('shares'))} | ${fmt(last('saves'))} |`);
    }
    const due = mine.filter(p => !weekOne(p)).map(p => ({ p, age: ageOf(p, { date: localDay() }) }));
    for (const { p, age } of due) if (age >= AGE.min && age <= AGE.max) console.log(`\nDue now: ${p.reel} is on day ${age}. Get its numbers by day ${AGE.max}.`);

    if (ready.length < MIN_POSTS) { console.log(`\nPatterns: not enough yet. ${MIN_POSTS - ready.length} more posts with a day 7 reading are needed.`); continue; }
    const found = [];
    for (const trait of ['hook', 'topic', 'length', 'style', 'voice']) {
      const values = [...new Set(ready.map(x => x.p.traits[trait]).filter(Boolean))];
      // With only two values, the second comparison is the first one turned round.
      for (const value of values.length === 2 ? values.slice(0, 1) : values) {
        const a = ready.filter(x => x.p.traits[trait] === value), b = ready.filter(x => x.p.traits[trait] && x.p.traits[trait] !== value);
        if (a.length < MIN_GROUP || b.length < MIN_GROUP) continue;
        for (const [key, label] of [['views', 'day 7 views'], ['stayed', 'stayed %'], ['watched', 'watched %']]) {
          if (trait === 'length' && key === 'watched') continue; // short videos always score higher here
          const va = a.map(x => x.s[key]).filter(v => v !== undefined), vb = b.map(x => x.s[key]).filter(v => v !== undefined);
          if (va.length < MIN_GROUP || vb.length < MIN_GROUP || !median(vb)) continue;
          const ma = median(va), mb = median(vb), r = ma / mb;
          // Percentages move less than views, so they are judged by points.
          if (key === 'views' ? r >= MIN_RATIO || r <= 1 / MIN_RATIO : Math.abs(ma - mb) >= 8) found.push({ r: Math.abs(Math.log(r || 0.01)), text: `${trait} "${value}": ${label} ${fmt(ma)} (${va.length} posts) against ${fmt(mb)} (${vb.length} others)` });
        }
      }
    }
    console.log(found.length ? '\nPossible patterns, to test and not to trust yet:' : '\nPatterns: nothing stands out yet.');
    for (const f of found.sort((a, b) => b.r - a.r).slice(0, 6)) console.log(`- ${f.text}`);
  }
}
