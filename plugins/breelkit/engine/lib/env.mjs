// Paths, dependency loading and small process helpers.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ENGINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const HOME = process.env.BREELKIT_HOME || path.join(os.homedir(), 'Breelkit');
export const FPS = 30, W = 1080, H = 1920;

export const MODEL = {
  name: 'kokoro-int8-en-v0_19',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-en-v0_19.tar.bz2',
  sha256: 'c9f0dd393615805b0bab050c340834d5e684e732aec91c0e860cd30e982c08bd',
};
export const VOICES = ['af', 'af_bella', 'af_nicole', 'af_sarah', 'af_sky', 'am_adam', 'am_michael',
  'bf_emma', 'bf_isabella', 'bm_george', 'bm_lewis'];

let data = process.env.BREELKIT_DATA || path.join(os.homedir(), '.breelkit');
export const setData = d => { data = path.resolve(d); };
export const dataDir = () => data;
export const modelDir = () => path.join(data, 'models', MODEL.name);

export class UserError extends Error {}

export function need(name) {
  try { return createRequire(path.join(data, 'package.json'))(name); }
  catch (e) {
    if (e.code === 'MODULE_NOT_FOUND') throw new UserError(`"${name}" is not installed. Run the setup command first.`);
    throw e;
  }
}
export const modulePath = (...p) => path.join(data, 'node_modules', ...p);

export function ffmpegPath() {
  if (process.env.BREELKIT_FFMPEG) return process.env.BREELKIT_FFMPEG;
  if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0) return 'ffmpeg';
  const local = modulePath('ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  return fs.existsSync(local) ? local : null;
}
export function ffmpeg(args, input) {
  const bin = ffmpegPath();
  if (!bin) throw new UserError('FFmpeg was not found. Run the setup command first.');
  const r = spawnSync(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr}`);
  return r.stdout;
}
export function ffmpegStream(args) {
  const bin = ffmpegPath();
  if (!bin) throw new UserError('FFmpeg was not found. Run the setup command first.');
  const p = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  p.stderr.on('data', d => { err += d; });
  p.stdin.on('error', () => {}); // the exit code below reports the real problem
  const done = new Promise((ok, no) => {
    p.on('error', no);
    p.on('close', c => (c === 0 ? ok() : no(new Error(`ffmpeg failed: ${err}`))));
  });
  done.catch(() => {});
  return { stdin: p.stdin, done };
}

export async function launchBrowser() {
  const { chromium } = need('playwright-core');
  const args = ['--allow-file-access-from-files', '--force-color-profile=srgb', '--font-render-hinting=none'];
  const tries = process.env.BREELKIT_BROWSER
    ? [{ executablePath: process.env.BREELKIT_BROWSER }]
    : [{}, { channel: 'chrome' }, { channel: 'msedge' }];
  for (const t of tries) {
    try { return await chromium.launch({ ...t, args }); } catch { /* try the next one */ }
  }
  throw new UserError('No usable Chrome, Edge or Chromium was found. Run the setup command first.');
}

export const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
export const writeJson = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2) + '\n');
