// One-time install of dependencies, browser and voice into the data folder.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { ENGINE, HOME, MODEL, UserError, dataDir, modelDir, ffmpegPath, launchBrowser, modulePath } from './env.mjs';

function run(cmd, args, cwd) {
  // npm is a .cmd file on Windows, which needs a shell. No user input reaches these arguments.
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' && cmd === 'npm' });
  if (r.status !== 0) throw new UserError(`"${cmd} ${args.join(' ')}" failed. See the messages above.`);
}

async function download(url, file) {
  // curl ships with macOS, Linux and Windows 10+, and follows the user's proxy settings.
  const r = spawnSync('curl', ['-fL', '--retry', '3', '-sS', '-o', file, url], { stdio: 'inherit' });
  if (r.status === 0) return;
  const res = await fetch(url);
  if (!res.ok) throw new UserError(`Download failed (${res.status}): ${url}`);
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(file));
}

async function sha256(file) {
  const h = crypto.createHash('sha256');
  await pipeline(fs.createReadStream(file), h);
  return h.digest('hex');
}

const modelReady = () => fs.existsSync(path.join(modelDir(), 'model.int8.onnx')) && fs.existsSync(path.join(modelDir(), 'voices.bin'));

export async function setup({ voice = true } = {}) {
  const dir = dataDir();
  fs.mkdirSync(path.join(dir, 'models'), { recursive: true });
  fs.mkdirSync(path.join(HOME, 'reels'), { recursive: true });

  console.log('1/4 Installing packages...');
  fs.copyFileSync(path.join(ENGINE, 'package.json'), path.join(dir, 'package.json'));
  run('npm', ['install', '--omit=dev', '--no-audit', '--no-fund', '--loglevel=error'], dir);

  console.log('2/4 Checking FFmpeg...');
  if (!ffmpegPath()) run('npm', ['install', '--no-save', '--no-audit', '--no-fund', 'ffmpeg-static@5.3.0'], dir);

  console.log('3/4 Checking browser...');
  try { await (await launchBrowser()).close(); }
  catch {
    run(process.execPath, [modulePath('playwright-core', 'cli.js'), 'install', 'chromium-headless-shell'], dir);
    await (await launchBrowser()).close();
  }

  if (!voice) console.log('4/4 Skipped the voice model.');
  else if (modelReady()) console.log('4/4 Voice model already installed.');
  else {
    console.log('4/4 Downloading the voice model (about 100 MB)...');
    const file = path.join(dir, 'models', 'voice.tar.bz2');
    await download(MODEL.url, file);
    if (await sha256(file) !== MODEL.sha256) {
      fs.rmSync(file);
      throw new UserError('The voice model download did not match its checksum, so it was deleted. Run setup again.');
    }
    run('tar', ['-xjf', 'voice.tar.bz2'], path.join(dir, 'models'));
    fs.rmSync(file);
  }
  console.log(`Ready. Reels are saved in ${path.join(HOME, 'reels')}`);
}

export async function doctor() {
  const rows = [];
  const add = (name, ok, note = '') => rows.push({ name, ok, note });
  add('Node 20+', +process.versions.node.split('.')[0] >= 20, process.versions.node);
  add('Packages', fs.existsSync(modulePath('playwright-core')) && fs.existsSync(modulePath('sherpa-onnx-node')));
  add('FFmpeg', !!ffmpegPath(), ffmpegPath() || '');
  try { const b = await launchBrowser(); add('Browser', true, b.version()); await b.close(); }
  catch (e) { add('Browser', false, e.message); }
  add('Voice model', modelReady());
  for (const r of rows) console.log(`${r.ok ? 'ok     ' : 'MISSING'}  ${r.name}${r.note ? `  (${r.note})` : ''}`);
  return rows.every(r => r.ok);
}
