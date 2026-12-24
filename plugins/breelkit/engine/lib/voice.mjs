// Narration audio, plus the time each word is spoken.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { need, modelDir, MODEL, VOICES, UserError, ffmpeg, writeJson } from './env.mjs';
import { parseNarration, fingerprint } from './reel.mjs';

const SR = 24000, LEAD = 0.12, TAIL = 0.35, GAP = 0.14;

let engine;
function tts() {
  if (engine) return engine;
  const d = modelDir();
  if (!fs.existsSync(path.join(d, 'model.int8.onnx'))) throw new UserError('The voice model is not installed. Run the setup command first.');
  const s = need('sherpa-onnx-node');
  return (engine = new s.OfflineTts({
    model: {
      kokoro: { model: path.join(d, 'model.int8.onnx'), voices: path.join(d, 'voices.bin'), tokens: path.join(d, 'tokens.txt'), dataDir: path.join(d, 'espeak-ng-data') },
      numThreads: Math.min(4, os.availableParallelism()), provider: 'cpu',
    },
    maxNumSentences: 1,
  }));
}

// Each sentence is kept, so changing one line only re-voices that line.
function speak(reel, text) {
  const key = crypto.createHash('sha1').update(JSON.stringify([MODEL.name, reel.voice, reel.speed, text])).digest('hex');
  const file = path.join(reel.dir, 'audio', 'cache', `${key}.f32`);
  if (fs.existsSync(file)) { const b = fs.readFileSync(file); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
  const x = tts().generate({ text, sid: VOICES.indexOf(reel.voice), speed: reel.speed, enableExternalBuffer: false }).samples;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(x.buffer, x.byteOffset, x.byteLength));
  return x;
}

function envelope(x) { // loudness every 10 ms
  const n = SR / 100, out = new Float32Array(Math.floor(x.length / n));
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (let j = i * n; j < (i + 1) * n; j++) s += x[j] * x[j];
    out[i] = Math.sqrt(s / n);
  }
  return out;
}
function trim(x) {
  const e = envelope(x), lim = Math.max(...e) * 0.02;
  let a = e.findIndex(v => v > lim), b = e.length - 1;
  if (a < 0) return x;
  while (b > a && e[b] <= lim) b--;
  return x.slice(Math.max(0, a - 2) * 240, Math.min(x.length, (b + 4) * 240));
}

const weight = w => {
  const digits = (w.match(/\d/g) || []).length;
  const letters = w.replace(/[^\p{L}]/gu, '').length;
  return 1.4 + letters + digits * 3.5;
};

// Spread words over the audio by length, then pin each pause mark to a real pause nearby.
export function align(words, x) {
  const dur = x.length / SR, e = envelope(x), lim = Math.max(...e) * 0.035;
  const gaps = [];
  for (let i = 0; i < e.length; i++) {
    if (e[i] > lim) continue;
    let j = i; while (j < e.length && e[j] <= lim) j++;
    if (j - i >= 7 && i > 0 && j < e.length) gaps.push([i / 100, j / 100]);
    i = j;
  }
  const PAUSE = 3, isPause = i => i < words.length - 1 && /[,.;:!?…—]["'”’)]*$/.test(words[i]);
  const w = words.map(weight), total = w.reduce((a, b) => a + b, 0) + words.filter((_, i) => isPause(i)).length * PAUSE;
  const est = []; let acc = 0;
  words.forEach((_, i) => { acc += w[i]; est.push(acc / total * dur); if (isPause(i)) acc += PAUSE; });
  const anchors = [[-1, 0, 0]]; // [word index, its end, next word's start]
  let from = 0;
  words.forEach((_, i) => {
    if (!isPause(i)) return;
    let best = -1, score = 0.6;
    for (let g = from; g < gaps.length; g++) {
      const d = Math.abs(gaps[g][0] - est[i]) - Math.min(0.3, gaps[g][1] - gaps[g][0]);
      if (d < score) { score = d; best = g; }
    }
    if (best >= 0) { anchors.push([i, gaps[best][0], gaps[best][1]]); from = best + 1; }
  });
  anchors.push([words.length - 1, dur, dur]);
  const out = [];
  for (let k = 1; k < anchors.length; k++) {
    const [i0, , t0] = anchors[k - 1], [i1, t1] = anchors[k];
    const part = w.slice(i0 + 1, i1 + 1), sum = part.reduce((a, b) => a + b, 0);
    let t = t0;
    part.forEach((v, n) => { const end = t + v / sum * (t1 - t0); out.push({ word: words[i0 + 1 + n], start: t, end }); t = end; });
  }
  return out;
}

function recording(reel, id) {
  for (const ext of ['wav', 'mp3', 'm4a', 'ogg', 'flac']) {
    const f = path.join(reel.dir, 'audio', 'recorded', `${id}.${ext}`);
    if (fs.existsSync(f)) return f;
  }
}
function decode(file) {
  const b = ffmpeg(['-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']);
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length - b.length % 4));
}

export async function makeVoice(reel) {
  const chunks = [], scenes = [];
  let clock = 0;
  const push = x => { chunks.push(x); clock += x.length / SR; };
  const silence = s => push(new Float32Array(Math.round(s * SR)));
  // Whole frames keep picture and sound from drifting apart across scenes.
  const whole = s => Math.ceil(s * 30 - 1e-6) / 30;

  for (const s of reel.scenes) {
    const start = clock, { words, cues } = parseNarration(s.narration || '');
    const timed = [];
    let source = 'silent';
    if (words.length) {
      silence(LEAD);
      const file = recording(reel, s.id);
      if (file) {
        source = 'recording';
        const x = trim(decode(file)), at = clock;
        timed.push(...align(words, x).map(w => ({ ...w, start: w.start + at - start, end: w.end + at - start })));
        push(x);
      } else {
        source = 'generated';
        let batch = [];
        for (let i = 0; i < words.length; i++) {
          batch.push(words[i]);
          if (i < words.length - 1 && !/[.!?…]["'”’)]*$/.test(words[i])) continue;
          const x = trim(speak(reel, batch.join(' '))), at = clock - start;
          timed.push(...align(batch, x).map(w => ({ ...w, start: w.start + at, end: w.end + at })));
          push(x);
          if (i < words.length - 1) silence(GAP);
          batch = [];
        }
      }
      silence(TAIL + (s.hold || 0));
    } else silence(s.seconds);
    const dur = whole(clock - start);
    silence(dur - (clock - start));
    const r3 = n => Math.round(n * 1000) / 1000;
    scenes.push({
      id: s.id, start: r3(start), duration: r3(dur), frames: Math.round(dur * 30), voice: source,
      cues: Object.fromEntries(Object.entries(cues).map(([k, i]) => [k, r3(timed[i]?.start ?? timed.at(-1)?.end ?? 0)])),
      words: timed.map(w => ({ word: w.word, start: r3(w.start), end: r3(w.end) })),
    });
    console.log(`${s.id}: ${dur.toFixed(2)}s, ${source}`);
  }

  const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  const dir = path.join(reel.dir, 'audio');
  fs.mkdirSync(dir, { recursive: true });
  ffmpeg(['-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-c:a', 'pcm_s16le', path.join(dir, 'voice.wav')], Buffer.from(all.buffer));
  writeJson(path.join(dir, 'timing.json'), { total: Math.round(clock * 1000) / 1000, source: fingerprint(reel), scenes });
  console.log(`Total ${clock.toFixed(1)}s`);
}
