<img src="plugins/breelkit/.claude-plugin/icon.png" width="96" alt="">

# Breelkit

Make animated explainer reels by talking to Claude. Give it an idea, a script or a blog post. You get a vertical video with a voice, word-by-word captions, a cover image and a post caption.

It is free and open source. There is no account, API key or subscription beyond Claude itself, and the videos carry no watermark. The voice and the rendering run on your own computer.

![Cover of the sample reel](examples/phone-battery-80/cover.png)

The sample, *Why does your phone slow down at 80%?*, is in [examples/phone-battery-80](examples/phone-battery-80), with its source files.

## Install

You need [Claude Code](https://code.claude.com/docs/en/overview) and [Node.js 20 or newer](https://nodejs.org).

In Claude Code:

```
/plugin marketplace add Binuraowin/Breelkit
/plugin install breelkit@breelkit
/breelkit:setup
```

Setup downloads a voice model of about 100 MB. It also downloads Chromium and FFmpeg if you don't have them.

## Use

```
/breelkit:reel why the sky is blue
/breelkit:reel https://example.com/my-blog-post
/breelkit:reel make the second scene of my battery reel slower
```

Claude writes a script and waits for your approval. Then it makes the voice, animates each scene, checks its own frames and renders the video. Everything is saved in `~/Breelkit/reels/<name>/out/`.

## What you can change

| | |
|---|---|
| **Style** | `chalk`, `night` or `poster` |
| **Voice** | 11 English voices, or your own recordings in any language |
| **Brand** | Colors, handle and logo, saved once in `~/Breelkit/brand.json` |
| **Music** | Your own file. It gets quieter under the voice |

## How it works

Scenes are small HTML files animated with CSS, SVG and a little JavaScript. A marker in the script, such as `Then it {crawl}crawls`, gives a scene the exact moment to move. The engine steps a headless browser through the scene 30 times per second of video, and FFmpeg joins the frames with the voice.

You can use the engine without Claude:

```
node plugins/breelkit/engine/cli.mjs
```

## Limits

- The built-in voice speaks English only.
- Word timing is estimated from the audio, so a highlighted caption word can be slightly early or late.
- It does not post to Instagram, YouTube or TikTok. You upload the video yourself.
- Claude does the design work, so making a reel uses your normal Claude usage.

## Contributing

Issues and pull requests are welcome. New styles are a good place to start: add one CSS file in `plugins/breelkit/engine/styles/` and describe it in `skills/reel/SKILL.md`. Before opening a pull request, run `claude plugin validate .` and render the sample.

## License

The code is [MIT](LICENSE). Setup downloads other projects, which keep their own licenses. See [THIRD_PARTY.md](THIRD_PARTY.md). Reels you make are yours.
