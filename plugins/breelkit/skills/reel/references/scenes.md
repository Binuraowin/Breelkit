# Building scenes

Each scene is one file, `scenes/<scene-id>.html`. It is a fragment: markup, an optional `<style>` and an optional `<script>`. The engine adds the page, fonts, style, captions, handle and scene changes.

## The frame

The video is 1080 x 1920. A scene fills only the **stage**: 920 x 1080, clear of the parts that apps cover with buttons and text. Position things from the stage's top left corner. Captions sit below it, so do not repeat the narration on screen.

- Text is at least 34 px. Main words are 76 px or more.
- One focal picture per scene, using most of the stage. A heading of up to about seven words goes at the top.
- For an object that enters from off screen or is meant to leave the stage, add `data-bleed`. For text that sits on other text on purpose, add `data-overlap-ok`.

## Time

The renderer steps through time one frame at a time, so everything must depend on scene time only.

**Use:** CSS animations, the helpers below and `onFrame`. **Never use:** `setTimeout`, `requestAnimationFrame`, `.animate()`, CSS transitions, video files or anything loaded from the internet.

Each cue in the narration becomes a CSS variable: `{crawl}` gives `var(--cue-crawl)`. `var(--dur)` is the scene's length.

```html
<h1 class="title rise">Then it <span class="accent">crawls</span></h1>
<div class="pop" style="--at:var(--cue-crawl)"><span class="chip">Slow</span></div>
<path class="draw" pathLength="1" style="--at:calc(var(--cue-crawl) + .2s);--for:1s" d="..." />
```

| Class | Motion |
|---|---|
| `rise`, `drop` | comes in from below or above |
| `pop` | scales up with a small bounce |
| `fade` | appears |
| `wipe` | uncovered from left to right |
| `grow` | stretches out from the left. Change the side with `--from:center bottom` |
| `draw` | draws an SVG stroke. The shape needs `pathLength="1"` |
| `out` | fades away |

`--at` is the start (default 0) and `--for` is the length. An element takes one motion class, so to bring something in and later remove it, nest two elements. Motion helpers set `transform`, so use `translate`, `rotate` or `scale` properties, or a wrapper, for placement. On an SVG shape, set `transform-origin` in pixels.

**Counting numbers:**

```html
<span class="huge" data-count-from="0" data-count-to="80" data-count-at="eighty" data-count-dur="1.2" data-count-suffix="%">0</span>
```

**Anything else**, such as many moving objects, a gauge or a path:

```html
<script>
  const dot = document.getElementById('dot');
  onFrame((t, end) => {
    const p = progress(t, cue('crawl'), 0.8); // 0 to 1, slowing at the end
    dot.setAttribute('cx', 100 + 600 * p);
  });
</script>
```

`onFrame` runs for any time in any order. Work out each position from `t`. Never add to a value from the frame before. `Math.random()` gives the same numbers every time, but call it only outside `onFrame`.

## Look

Type classes: `huge` (210 px), `title` (112), `head` (76), `text` (48), `label` (38), `accent`. Boxes: `card`, `chip`. Layout: `fill`, `stack`, `row`, `middle`.

Use the style's colors so that brand colors work: `--bg`, `--ink`, `--soft`, `--panel`, `--accent`, `--accent2`, `--good`, `--bad`. Also `--line` for border width and `--radius`.

- Draw the real thing with SVG: a battery, a lock, a queue. Emoji and generic icons look unfinished.
- Give one color one meaning for the whole reel.
- Keep line weights and corner shapes the same across scenes.

## Pace

- The first scene must look interesting at 0.0 seconds. It may be the preview, so do not start it empty.
- Something meaningful changes at least every 2.5 seconds, and lands on a spoken word.
- One thing moves at a time, unless the movement is the point. Finish the last change about half a second before the scene ends.
- When a scene continues the one before, start with the same objects in the same places.
