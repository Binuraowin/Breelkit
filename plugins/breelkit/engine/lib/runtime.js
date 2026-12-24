// Runs inside every scene page. Time only moves when the renderer calls __seek(t),
// so the same time always gives the same picture.
(() => {
  const T = window.__TIMING, frameFns = [];
  window.cue = n => {
    if (typeof n === 'number') return n;
    if (n === 'end') return T.duration;
    if (n in T.cues) return T.cues[n];
    if (n !== '' && !isNaN(n)) return +n;
    throw new Error(`Unknown cue "${n}". This scene has: ${Object.keys(T.cues).join(', ') || 'none'}`);
  };
  window.onFrame = fn => frameFns.push(fn);
  window.progress = (t, from, dur) => { const p = Math.min(1, Math.max(0, (t - from) / dur)); return 1 - (1 - p) ** 3; };
  // Repeatable replacement for Math.random, so renders never flicker.
  let seed = 7; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  let anims, counters, caps, groups;
  function buildCaptions() {
    groups = [];
    let g = null;
    for (const w of T.words) {
      if (!g || g.words.length >= 3 || g.words.map(x => x.word).join(' ').length + w.word.length > 17 || /[,.;:!?…]["'”’)]*$/.test(g.words.at(-1).word))
        groups.push(g = { start: w.start, words: [] });
      g.words.push(w);
    }
    caps = document.getElementById('captions');
    for (const g of groups) {
      g.el = document.createElement('div'); g.el.className = 'cap';
      g.words.forEach(w => { w.el = document.createElement('span'); w.el.textContent = w.word; g.el.append(w.el, ' '); });
      caps.append(g.el);
    }
  }
  window.__init = async captions => {
    if (captions) buildCaptions(); else groups = [];
    counters = [...document.querySelectorAll('[data-count-to]')].map(el => ({
      el, to: +el.dataset.countTo, from: +(el.dataset.countFrom || 0), at: cue(el.dataset.countAt || '0'), dur: +(el.dataset.countDur || 1),
      dp: (el.dataset.countTo.split('.')[1] || '').length, pre: el.dataset.countPrefix || '', suf: el.dataset.countSuffix || '',
    }));
    await document.fonts.ready;
    await Promise.all([...document.fonts].map(f => f.load().catch(() => {})));
    await Promise.all([...document.images].map(i => i.decode().catch(() => { throw new Error(`Image did not load: ${i.getAttribute('src')}`); })));
    anims = document.getAnimations(); // all are paused by base.css, so none can finish early
    __seek(0);
  };
  window.__seek = t => {
    for (const a of anims) a.currentTime = t * 1000;
    for (const c of counters) c.el.textContent = c.pre + (c.from + (c.to - c.from) * progress(t, c.at, c.dur)).toLocaleString('en-US', { minimumFractionDigits: c.dp, maximumFractionDigits: c.dp }) + c.suf;
    groups.forEach((g, i) => {
      const on = t >= g.start - 0.04 && t < (groups[i + 1]?.start ?? T.duration + 1) - 0.04;
      g.el.classList.toggle('on', on);
      if (on) g.words.forEach(w => { w.el.classList.toggle('now', t >= w.start - 0.02 && t < w.end - 0.02); });
    });
    for (const f of frameFns) f(t, T.duration);
  };

  // Layout problems at the current time. Used by the check command.
  window.__inspect = () => {
    const out = [], items = [];
    const walk = document.createTreeWalker(document.getElementById('stage'), NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      const el = n.parentElement, text = n.textContent.trim();
      if (!text || el.closest('style,script,title,desc')) continue;
      let op = 1, hidden = false;
      for (let e = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (e.id !== 'stage') op *= +s.opacity; if (s.visibility === 'hidden' || s.display === 'none') hidden = true; }
      if (hidden || op < 0.6) continue;
      const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect();
      if (b.width < 2 || b.height < 2 || b.right < 0 || b.left > 1080 || b.bottom < 0 || b.top > 1920) continue;
      const m = el instanceof SVGElement && el.getScreenCTM ? el.getScreenCTM().a : 1;
      items.push({ el, b, text: text.slice(0, 32), size: parseFloat(getComputedStyle(el).fontSize) * m });
    }
    for (const { el, b, text, size } of items) {
      if (size < 33.5) out.push(`text too small (${Math.round(size)}px, minimum 34): "${text}"`);
      if (!el.closest('[data-bleed]') && (b.left < 56 || b.right > 1024 || b.top < 206 || b.bottom > 1334)) out.push(`text outside the safe area: "${text}"`);
    }
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const p = items[i], q = items[j];
      if (p.el === q.el || p.el.contains(q.el) || q.el.contains(p.el) || p.el.closest('[data-overlap-ok]') || q.el.closest('[data-overlap-ok]')) continue;
      const w = Math.min(p.b.right, q.b.right) - Math.max(p.b.left, q.b.left), h = Math.min(p.b.bottom, q.b.bottom) - Math.max(p.b.top, q.b.top);
      if (w > 0 && h > 0 && w * h > 0.12 * Math.min(p.b.width * p.b.height, q.b.width * q.b.height)) out.push(`text overlaps: "${p.text}" and "${q.text}"`);
    }
    return out;
  };
  window.__motion = () => anims.filter(a => a.effect.target?.id !== 'stage').map(a => { const t = a.effect.getComputedTiming(); return [t.delay / 1000, Math.min(t.endTime / 1000, T.duration)]; })
    .concat(counters.map(c => [c.at, c.at + c.dur]));
  window.__hasFrameFns = () => frameFns.length > 0;
})();
