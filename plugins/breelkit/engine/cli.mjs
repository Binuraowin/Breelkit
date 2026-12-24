#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { UserError, VOICES, setData, HOME } from './lib/env.mjs';
import { setup, doctor } from './lib/setup.mjs';
import { loadReel, newReel, styles } from './lib/reel.mjs';
import { makeVoice } from './lib/voice.mjs';
import { preparePost, showPrefs, PLATFORMS } from './lib/post.mjs';
import { logResult, stats, NUMBERS } from './lib/results.mjs';
import { render, still, sheet, check } from './lib/render.mjs';

const HELP = `breelkit <command>
  setup [--no-voice]              install everything into the data folder
  doctor                          show what is installed
  new <name> [--style chalk]      create a reel folder in ${HOME}
  voice <reel>                    make the narration and word timing
  check <reel> [scene]            find layout, timing and script errors
  sheet <reel> [scene]            six frames per scene in one picture
  still <reel> <scene> [--at 1.5 | cue | end] [--out file.png]
  render <reel>                   make reel.mp4, cover.png and reel.srt
  post <reel>                     check post.json and make copy-ready text per platform
  log <reel> <platform> --posted 2026-12-24 --views 1200 [--stayed 71 --watched 84 ...]
                                  save a published reel's numbers; also takes --date and --url
  stats [platform]                compare published reels
  prefs                           show the saved publishing preferences
  list                            styles, voices and platforms
Every command takes --data <folder> for the installed packages.`;

try {
  const { values: o, positionals: [cmd, a, b] } = parseArgs({
    allowPositionals: true,
    options: { data: { type: 'string' }, style: { type: 'string' }, at: { type: 'string' }, out: { type: 'string' }, posted: { type: 'string' }, date: { type: 'string' }, url: { type: 'string' }, ...Object.fromEntries(NUMBERS.map(n => [n, { type: 'string' }])), 'no-voice': { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
  });
  if (o.data) setData(o.data);
  const reel = () => { if (!a) throw new UserError('Which reel? Give its folder.'); return loadReel(a); };
  let ok = true;
  switch (o.help ? undefined : cmd) {
    case 'setup': await setup({ voice: !o['no-voice'] }); break;
    case 'doctor': ok = await doctor(); break;
    case 'new': newReel(a, o.style); break;
    case 'voice': await makeVoice(reel()); break;
    case 'check': ok = await check(reel(), b); break;
    case 'sheet': await sheet(reel(), b); break;
    case 'still': { const r = reel(); if (!b) throw new UserError('Which scene?'); await still(r, b, o.at, o.out); break; }
    case 'render': await render(reel()); break;
    case 'post': ok = preparePost(reel()); break;
    case 'log': logResult(reel(), b, o); break;
    case 'stats': stats(a); break;
    case 'prefs': showPrefs(); break;
    case 'list': console.log(`styles: ${styles().join(', ')}\nvoices: ${VOICES.join(', ')}\nplatforms: ${Object.keys(PLATFORMS).join(', ')}`); break;
    default: console.log(HELP); ok = !cmd || !!o.help;
  }
  process.exit(ok ? 0 : 1);
} catch (e) {
  console.error(e instanceof UserError || e.code?.startsWith('ERR_PARSE_ARGS') ? e.message : e);
  process.exit(1);
}
