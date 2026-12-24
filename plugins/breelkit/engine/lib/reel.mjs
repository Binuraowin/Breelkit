// Reading and validating a reel folder.
import fs from 'node:fs';
import path from 'node:path';
import { ENGINE, HOME, UserError, VOICES, readJson, writeJson } from './env.mjs';

export const styles = () => fs.readdirSync(path.join(ENGINE, 'styles')).filter(f => f.endsWith('.css') && f !== 'base.css').map(f => f.slice(0, -4));
const ID = /^[a-z0-9][a-z0-9-]*$/;

export function parseNarration(text) {
  // "Then it {crawl}crawls." -> words + cue "crawl" pointing at the word that follows it.
  const words = [], cues = {};
  for (const part of text.split(/(\{[a-z0-9-]+\})/i)) {
    const m = part.match(/^\{([a-z0-9-]+)\}$/i);
    if (m) cues[m[1].toLowerCase()] = words.length;
    else words.push(...part.split(/\s+/).filter(Boolean));
  }
  return { words, cues };
}

export function loadReel(dir) {
  dir = path.resolve(dir);
  const file = path.join(dir, 'reel.json');
  if (!fs.existsSync(file)) throw new UserError(`No reel.json in ${dir}`);
  let reel;
  try { reel = readJson(file); } catch (e) { throw new UserError(`reel.json is not valid JSON: ${e.message}`); }
  const bad = [];
  if (!styles().includes(reel.style)) bad.push(`style must be one of: ${styles().join(', ')}`);
  if (reel.voice && !VOICES.includes(reel.voice)) bad.push(`voice must be one of: ${VOICES.join(', ')}`);
  if (!Array.isArray(reel.scenes) || !reel.scenes.length) bad.push('scenes must be a non-empty list');
  const seen = new Set();
  for (const s of reel.scenes || []) {
    if (!ID.test(s.id || '')) bad.push(`scene id "${s.id}" must be lowercase letters, digits and dashes`);
    if (seen.has(s.id)) bad.push(`scene id "${s.id}" is used twice`);
    seen.add(s.id);
    if (!s.narration?.trim() && !(s.seconds > 0)) bad.push(`scene "${s.id}" needs narration, or "seconds" if it is silent`);
    if (s.narration && /[{}]/.test(s.narration.replace(/\{[a-z0-9-]+\}/gi, ''))) bad.push(`scene "${s.id}" has a broken {cue} marker`);
  }
  if (bad.length) throw new UserError('reel.json needs fixing:\n- ' + bad.join('\n- '));
  return { dir, ...reel, voice: reel.voice || 'af_sarah', speed: reel.speed || 1 };
}

export function loadTiming(reel) {
  const f = path.join(reel.dir, 'audio', 'timing.json');
  if (!fs.existsSync(f)) throw new UserError('No timing yet. Run the voice command first.');
  const timing = readJson(f);
  if (timing.source !== fingerprint(reel)) throw new UserError('The script changed since the voice was made. Run the voice command again.');
  return timing;
}
export const fingerprint = r => JSON.stringify([r.voice, r.speed, r.scenes.map(s => [s.id, s.narration || '', s.seconds || 0, s.hold || 0])]);

export function newReel(slug, style = 'chalk') {
  if (!ID.test(slug || '')) throw new UserError('Give the reel a short name in lowercase letters, digits and dashes.');
  if (!styles().includes(style)) throw new UserError(`Style must be one of: ${styles().join(', ')}`);
  const dir = path.join(HOME, 'reels', slug);
  if (fs.existsSync(dir)) throw new UserError(`${dir} already exists.`);
  for (const d of ['scenes', 'audio', 'assets', 'out']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  const brandFile = path.join(HOME, 'brand.json');
  const brand = fs.existsSync(brandFile) ? readJson(brandFile) : {};
  writeJson(path.join(dir, 'reel.json'), {
    title: slug, style, voice: brand.voice || 'af_sarah', speed: 1, captions: true, brand,
    cover: { scene: '', at: 'end' }, scenes: [],
  });
  fs.writeFileSync(path.join(dir, 'caption.txt'), '');
  console.log(dir);
}
