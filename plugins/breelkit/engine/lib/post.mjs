// Post text for each platform: checks it against the platform's limits and writes copy-ready files.
import fs from 'node:fs';
import path from 'node:path';
import { HOME, UserError, readJson } from './env.mjs';

// Limits last checked in December 2026. Platforms change these, so keep them in one place.
export const PLATFORMS = {
  youtube: { name: 'YouTube Shorts', fields: { title: 100, description: 5000 }, bytes: ['description'], body: 'description', maxTags: 500, maxHashtags: 60, goodHashtags: 3, noAngle: true },
  instagram: { name: 'Instagram Reels', fields: { caption: 2200 }, body: 'caption', maxHashtags: 5, goodHashtags: 5, preview: 125, deadLinks: true },
  facebook: { name: 'Facebook Reels', fields: { title: 255, caption: 63206 }, optional: ['title'], body: 'caption', goodHashtags: 5 },
  tiktok: { name: 'TikTok', fields: { caption: 2200 }, body: 'caption', maxHashtags: 5, goodHashtags: 5, deadLinks: true },
};
const prefsFile = () => path.join(HOME, 'publish.json');
const list = v => (Array.isArray(v) ? v : []);
const unknown = names => names.filter(n => !(n in PLATFORMS));

function read(file, label) {
  try { return readJson(file); } catch (e) { throw new UserError(`${label} is not valid JSON: ${e.message}`); }
}
export function loadPrefs() {
  if (!fs.existsSync(prefsFile())) return null;
  const p = read(prefsFile(), 'publish.json');
  const bad = unknown(list(p.platforms));
  if (!list(p.platforms).length) throw new UserError(`publish.json needs "platforms", using: ${Object.keys(PLATFORMS).join(', ')}`);
  if (bad.length) throw new UserError(`publish.json has unknown platforms: ${bad.join(', ')}. Use: ${Object.keys(PLATFORMS).join(', ')}`);
  return p;
}
export function showPrefs() {
  const p = loadPrefs();
  console.log(p ? `${prefsFile()}\n${JSON.stringify(p, null, 2)}` : `No publishing preferences yet. Save them in ${prefsFile()}`);
}

function hashtagsOf(entry, prefs) {
  const seen = new Set();
  return [...list(entry.hashtags), ...list(prefs?.hashtags)].map(h => `#${String(h).trim().replace(/^#+/, '')}`)
    .filter(h => !seen.has(h.toLowerCase()) && seen.add(h.toLowerCase()));
}
// YouTube counts the commas between tags, and quotes around any tag with a space.
const tagLength = tags => tags.reduce((n, t) => n + t.length + (/\s/.test(t) ? 2 : 0), 0) + Math.max(0, tags.length - 1);

export function preparePost(reel) {
  const file = path.join(reel.dir, 'post.json');
  if (!fs.existsSync(file)) throw new UserError(`No post.json in ${reel.dir}`);
  const post = read(file, 'post.json'), prefs = loadPrefs(), errors = [], hints = [], ready = [];
  const odd = unknown(Object.keys(post));
  if (odd.length) throw new UserError(`post.json has unknown platforms: ${odd.join(', ')}. Use: ${Object.keys(PLATFORMS).join(', ')}`);
  const wanted = list(reel.platforms).length ? reel.platforms : [...new Set([...list(prefs?.platforms), ...Object.keys(post)])];
  if (unknown(wanted).length) throw new UserError(`reel.json has unknown platforms: ${unknown(wanted).join(', ')}`);
  if (!wanted.length) throw new UserError('post.json is empty. Add at least one platform.');

  for (const id of wanted) {
    const rule = PLATFORMS[id], entry = post[id], err = m => errors.push(`${id}: ${m}`), hint = m => hints.push(`${id}: ${m}`);
    if (!entry) { err('missing from post.json'); continue; }
    const extra = Object.keys(entry).filter(k => !(k in rule.fields) && k !== 'hashtags' && !(k === 'tags' && rule.maxTags));
    if (extra.length) err(`does not use: ${extra.join(', ')}`);
    const hashtags = hashtagsOf(entry, prefs), out = [];
    for (const h of hashtags) if (!/^#[\p{L}\p{M}\p{N}_\u200c\u200d]+$/u.test(h) || /^#\p{N}+$/u.test(h)) err(`"${h}" is not a working hashtag; use letters, digits and _ with at least one letter`);
    if (rule.maxHashtags && hashtags.length > rule.maxHashtags) err(`${hashtags.length} hashtags, including your saved ones; the limit is ${rule.maxHashtags}`);
    else if (hashtags.length > rule.goodHashtags) hint(`${hashtags.length} hashtags; ${rule.goodHashtags} or fewer is better`);

    for (const [field, max] of Object.entries(rule.fields)) {
      let text = String(entry[field] ?? '').trim();
      if (!text) { if (!rule.optional?.includes(field)) err(`${field} is empty`); continue; }
      if (field === rule.body) {
        const first = text.split('\n')[0];
        if (rule.preview && first.length > rule.preview) hint(`the first line is ${first.length} characters; only about ${rule.preview} show before "more"`);
        if (rule.deadLinks && /https?:\/\/|www\./i.test(text)) hint('links in the caption cannot be tapped; point to your bio instead');
        if (hashtags.length) text += `\n\n${hashtags.join(' ')}`;
      }
      const bytes = rule.bytes?.includes(field), size = bytes ? Buffer.byteLength(text) : text.length;
      if (size > max) err(`${field} is ${size} ${bytes ? 'bytes' : 'characters'}${field === rule.body && hashtags.length ? ' with hashtags' : ''}; the limit is ${max}`);
      if (rule.noAngle && /[<>]/.test(text)) err(`${field} cannot contain < or >`);
      out.push([field, text]);
    }
    if (rule.maxTags) {
      const tags = list(entry.tags).map(t => String(t).trim()).filter(Boolean);
      if (tags.some(t => t.includes(','))) err('a tag cannot contain a comma; make it two tags');
      if (tags.some(t => /[<>]/.test(t))) err('tags cannot contain < or >');
      if (tagLength(tags) > rule.maxTags) err(`tags use ${tagLength(tags)} characters; the limit is ${rule.maxTags}`);
      if (tags.length) out.push(['tags', tags.join(', ')]);
    }
    ready.push({ id, name: rule.name, fields: out });
  }
  for (const h of hints) console.log(`note  ${h}`);
  if (errors.length) { for (const e of errors) console.log(`FIX   ${e}`); return false; }

  const dir = path.join(reel.dir, 'out', 'post');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const p of ready) fs.writeFileSync(path.join(dir, `${p.id}.txt`), p.fields.map(([f, t]) => `${f.toUpperCase()}\n${t}\n`).join('\n'));
  fs.writeFileSync(path.join(dir, 'copy.html'), page(reel.title || 'Your reel', ready));
  console.log(`${path.join(dir, 'copy.html')}\nReady for ${ready.map(p => p.name).join(', ')}`);
  return true;
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const page = (title, ready) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}: post text</title>
<style>:root{color-scheme:light dark;--bg:#e9efec;--ink:#13211d;--panel:#fff;--line:#b9c8c2;--accent:#2348ff}@media(prefers-color-scheme:dark){:root{--bg:#131b18;--ink:#e9efec;--panel:#1d2824;--line:#3a4a44;--accent:#8fa2ff}}
*{box-sizing:border-box}body{margin:0 auto;padding:32px 20px 64px;max-width:720px;background:var(--bg);color:var(--ink);font:17px/1.5 system-ui,sans-serif}h1{font-size:26px;line-height:1.2;margin:0 0 8px}h2{font-size:20px;margin:36px 0 12px}
.f{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 16px 16px;margin:0 0 12px}.h{display:flex;justify-content:space-between;align-items:center;gap:12px;font-weight:600;margin-bottom:6px;text-transform:capitalize}
pre{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}button{min-height:44px;padding:0 18px;border:0;border-radius:8px;background:var(--accent);color:var(--panel);font:600 16px system-ui,sans-serif;cursor:pointer}button:focus-visible{outline:3px solid var(--ink);outline-offset:2px}</style>
<h1>${esc(title)}</h1><p>Copy each part into the app when you upload the video.</p>
${ready.map(p => `<section><h2>${esc(p.name)}</h2>${p.fields.map(([f, t]) => `<div class="f"><div class="h"><span>${f}</span><button type="button" aria-label="Copy ${esc(p.name)} ${f}">Copy</button></div><pre>${esc(t)}</pre></div>`).join('')}</section>`).join('\n')}
<script>document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const p=b.closest('.f').querySelector('pre');let ok=true;
try{await navigator.clipboard.writeText(p.textContent)}catch{const r=document.createRange();r.selectNodeContents(p);const s=getSelection();s.removeAllRanges();s.addRange(r);ok=document.execCommand('copy')}
b.textContent=ok?'Copied':'Press Ctrl or Cmd + C';setTimeout(()=>b.textContent='Copy',1800)})</script></html>`;
