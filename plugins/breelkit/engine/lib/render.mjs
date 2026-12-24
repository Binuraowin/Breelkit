// Turns scenes into pictures and pictures into a reel.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ENGINE, FPS, W, H, UserError, launchBrowser, ffmpeg, ffmpegStream, modulePath } from './env.mjs';
import { loadTiming } from './reel.mjs';

const FONTS = [
  ['Bricolage Grotesque', 'bricolage-grotesque', 'latin-standard-normal', '200 800'],
  ['Fraunces', 'fraunces', 'latin-full-normal', '100 900'],
  ['Instrument Sans', 'instrument-sans', 'latin-standard-normal', '400 700'],
  ['Space Grotesk', 'space-grotesk', 'latin-wght-normal', '300 700'],
  ['JetBrains Mono', 'jetbrains-mono', 'latin-wght-normal', '100 800'],
];
const fontCss = () => FONTS.map(([family, dir, file, weight]) =>
  `@font-face{font-family:"${family}";font-weight:${weight};src:url("${pathToFileURL(modulePath('@fontsource-variable', dir, 'files', `${dir}-${file}.woff2`))}")}`).join('\n');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cssValue = v => String(v).replace(/[^#\w\s.,%()-]/g, '');

export const scenePath = (reel, id) => path.join(reel.dir, 'scenes', `${id}.html`);

function buildPage(reel, timing, scene) {
  const file = scenePath(reel, scene.id);
  if (!fs.existsSync(file)) throw new UserError(`Scene file missing: ${file}`);
  const i = timing.scenes.indexOf(scene), b = reel.brand || {};
  const vars = [['--dur', `${scene.duration}s`], ...Object.entries(scene.cues).map(([k, v]) => [`--cue-${k}`, `${v}s`])];
  for (const [key, name] of [['accent', '--accent'], ['accent2', '--accent2'], ['background', '--bg'], ['ink', '--ink']]) if (b[key]) vars.push([name, cssValue(b[key])]);
  const read = f => fs.readFileSync(path.join(ENGINE, f), 'utf8');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><style>${fontCss()}
${read('styles/base.css')}
${read(`styles/${reel.style}.css`)}
body{${vars.map(v => v.join(':')).join(';')}}</style>
<script>window.__TIMING=${JSON.stringify(scene).replace(/</g, '\\u003c')}</script><script>${read('lib/runtime.js')}</script>
<body class="style-${reel.style}${i === 0 ? ' first' : ''}${i === timing.scenes.length - 1 ? ' last' : ''}"><div id="bg"></div>
<main id="stage">${fs.readFileSync(file, 'utf8')}</main>
<div id="captions"></div>
<div id="brand">${b.logo ? `<img src="${esc(b.logo)}" alt="">` : ''}${b.handle ? `<span>${esc(b.handle)}</span>` : ''}</div></body></html>`;
}

async function openScene(browser, reel, timing, scene, { captions = reel.captions !== false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, offline: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  // Kept beside reel.json so that a scene can use "assets/photo.png".
  const tmp = path.join(reel.dir, `.build-${scene.id}-${process.pid}-${Math.floor(performance.now() * 1000)}.html`);
  fs.writeFileSync(tmp, buildPage(reel, timing, scene));
  try {
    await page.goto(pathToFileURL(tmp).href);
    await page.evaluate(c => window.__init(c), captions);
  } catch (e) { errors.push(e.message.split('\n')[0]); } finally { fs.rmSync(tmp, { force: true }); }
  return {
    page, errors, close: () => ctx.close(),
    async shot(t, opts = { type: 'jpeg', quality: 94 }) {
      await page.evaluate(t => window.__seek(t), t);
      return page.screenshot({ ...opts, animations: 'allow', caret: 'initial' });
    },
  };
}
function must(s, id) { if (s.errors.length) throw new UserError(`Scene "${id}" has errors:\n- ${[...new Set(s.errors)].join('\n- ')}`); }
function pick(timing, id) {
  const s = timing.scenes.find(s => s.id === id);
  if (!s) throw new UserError(`No scene "${id}". Scenes: ${timing.scenes.map(s => s.id).join(', ')}`);
  return s;
}
function timeOf(scene, at) {
  if (at === undefined || at === 'end') return Math.max(0, scene.duration - 0.3);
  if (at in scene.cues) return Math.min(scene.cues[at] + 0.6, scene.duration - 1 / FPS);
  if (at === '' || isNaN(at)) throw new UserError(`"${at}" is not a time or a cue in scene "${scene.id}".`);
  return Math.min(+at, scene.duration - 1 / FPS);
}

export async function still(reel, id, at, out) {
  const timing = loadTiming(reel), scene = pick(timing, id), browser = await launchBrowser();
  try {
    const s = await openScene(browser, reel, timing, scene); must(s, id);
    out ||= path.join(reel.dir, 'out', `still-${id}.png`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, await s.shot(timeOf(scene, at), { type: 'png' }));
    console.log(out);
  } finally { await browser.close(); }
}

export async function sheet(reel, id) {
  const timing = loadTiming(reel), browser = await launchBrowser();
  const list = id ? [pick(timing, id)] : timing.scenes;
  fs.mkdirSync(path.join(reel.dir, 'out'), { recursive: true });
  try {
    for (const scene of list) {
      const s = await openScene(browser, reel, timing, scene); must(s, scene.id);
      const shots = [];
      for (let i = 0; i < 6; i++) shots.push(await s.shot(0.1 + (scene.duration - 0.35) * i / 5, { type: 'jpeg', quality: 90 }));
      const out = path.join(reel.dir, 'out', `sheet-${scene.id}.jpg`);
      ffmpeg(['-f', 'image2pipe', '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=400:-1,tile=6x1:padding=10:color=gray', '-frames:v', '1', '-q:v', '3', out], Buffer.concat(shots));
      console.log(out);
      await s.close();
    }
  } finally { await browser.close(); }
}

export async function check(reel, id) {
  const timing = loadTiming(reel), browser = await launchBrowser();
  let problems = 0;
  try {
    for (const scene of id ? [pick(timing, id)] : timing.scenes) {
      const found = new Map(), add = (m, t) => { if (!found.has(m)) found.set(m, t); };
      const src = fs.existsSync(scenePath(reel, scene.id)) ? fs.readFileSync(scenePath(reel, scene.id), 'utf8') : '';
      if (/(src|href)\s*=\s*["']?(https?:)?\/\/|url\(\s*["']?(https?:)?\/\/|@import/i.test(src)) add('uses a file from the internet; save it in assets/ instead');
      if (/requestAnimationFrame|setTimeout|setInterval|Date\.now|performance\.now|\.animate\(/.test(src)) add('uses a live timer; use CSS animations or onFrame(t) instead');
      for (const m of src.matchAll(/--cue-([a-z0-9-]+)/g)) if (!(m[1] in scene.cues)) add(`--cue-${m[1]} does not exist in the narration`);
      const s = await openScene(browser, reel, timing, scene);
      s.errors.forEach(e => add(`error: ${e}`));
      if (!s.errors.length) {
        const n = Math.max(6, Math.ceil(scene.duration * 3));
        for (let i = 0; i <= n; i++) {
          const t = (scene.duration - 0.2) * i / n;
          await s.page.evaluate(t => window.__seek(t), t);
          for (const m of await s.page.evaluate(() => window.__inspect())) add(m, t);
        }
        if (!await s.page.evaluate(() => window.__hasFrameFns())) {
          const spans = (await s.page.evaluate(() => window.__motion())).sort((a, b) => a[0] - b[0]);
          let end = 0;
          for (const [a, b] of [...spans, [scene.duration, scene.duration]]) { if (a - end > 2.5) add(`nothing moves from ${end.toFixed(1)}s to ${a.toFixed(1)}s`); end = Math.max(end, b); }
        }
      }
      await s.close();
      problems += found.size;
      console.log(`${found.size ? 'FIX' : 'ok '}  ${scene.id}`);
      for (const [m, t] of found) console.log(`     - ${m}${t === undefined ? '' : ` (at ${t.toFixed(1)}s)`}`);
    }
  } finally { await browser.close(); }
  return problems === 0;
}

function srt(timing) {
  const stamp = s => { const ms = Math.round(s * 1000), p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3.6e6))}:${p(Math.floor(ms / 6e4) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
  const lines = [];
  for (const s of timing.scenes) {
    let g = [];
    s.words.forEach((w, i) => {
      g.push(w);
      if (g.length >= 8 || /[.!?…]["'”’)]*$/.test(w.word) || i === s.words.length - 1) { lines.push([s.start + g[0].start, s.start + w.end, g.map(x => x.word).join(' ')]); g = []; }
    });
  }
  return lines.map(([a, b, t], i) => `${i + 1}\n${stamp(a)} --> ${stamp(b)}\n${t}\n`).join('\n');
}

export async function render(reel) {
  const timing = loadTiming(reel), out = path.join(reel.dir, 'out'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'breelkit-'));
  fs.mkdirSync(out, { recursive: true });
  const t0 = Date.now(), total = timing.scenes.reduce((n, s) => n + s.frames, 0);
  let done = 0, next = 0, shown = 0;
  const queue = timing.scenes.map((s, i) => ({ s, i })).sort((a, b) => b.s.frames - a.s.frames);
  const clip = i => path.join(tmp, `${i}.mp4`);
  try {
    const workers = Math.min(queue.length, Math.max(1, Math.min(4, os.availableParallelism())));
    await Promise.all(Array.from({ length: workers }, async () => {
      const browser = await launchBrowser();
      try {
        while (next < queue.length) {
          const { s: scene, i } = queue[next++];
          const s = await openScene(browser, reel, timing, scene); must(s, scene.id);
          const enc = ffmpegStream(['-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
            '-vf', 'scale=in_range=full:in_color_matrix=bt601,format=gbrp,scale=out_range=tv:out_color_matrix=bt709,format=yuv420p',
            '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-r', String(FPS), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', clip(i)]);
          for (let f = 0; f < scene.frames; f++) {
            const jpg = await s.shot(f / FPS);
            if (!enc.stdin.write(jpg)) await Promise.race([new Promise(r => enc.stdin.once('drain', r)), enc.done]);
            const pc = Math.floor(++done / total * 10); if (pc > shown) { shown = pc; console.log(`${pc * 10}%`); }
          }
          enc.stdin.end(); await enc.done;
          must(s, scene.id); await s.close();
        }
      } finally { await browser.close(); }
    }));

    const list = path.join(tmp, 'list.txt');
    fs.writeFileSync(list, timing.scenes.map((_, i) => `file '${i}.mp4'`).join('\n'));
    const args = ['-f', 'concat', '-safe', '0', '-i', list, '-i', path.join(reel.dir, 'audio', 'voice.wav')];
    let filter = '[1:a]aresample=48000,apad[v];[v]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]';
    if (reel.music?.file) {
      const music = path.resolve(reel.dir, reel.music.file);
      if (!fs.existsSync(music)) throw new UserError(`Music file not found: ${music}`);
      args.push('-stream_loop', '-1', '-i', music);
      filter = `[1:a]aresample=48000,apad,asplit[v][k];[2:a]aresample=48000,volume=${Number(reel.music.volume) || 0.18}[m];[m][k]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=300[d];[v][d]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]`;
    }
    const file = path.join(out, 'reel.mp4');
    ffmpeg([...args, '-filter_complex', filter, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-t', String(total / FPS), '-movflags', '+faststart', file]);
    fs.writeFileSync(path.join(out, 'reel.srt'), srt(timing));

    const browser = await launchBrowser();
    try {
      const scene = pick(timing, reel.cover?.scene || timing.scenes[0].id);
      const s = await openScene(browser, reel, timing, scene, { captions: false }); must(s, scene.id);
      fs.writeFileSync(path.join(out, 'cover.png'), await s.shot(timeOf(scene, reel.cover?.at), { type: 'png' }));
    } finally { await browser.close(); }
    console.log(`${file}\n${(total / FPS).toFixed(1)}s reel, rendered in ${Math.round((Date.now() - t0) / 1000)}s`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
