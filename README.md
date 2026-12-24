<img src="plugins/breelkit/.claude-plugin/icon.png" width="96" alt="">

# Breelkit

Make animated explainer reels by talking to Claude. Give it an idea, a script or a blog post. You get a vertical video with a voice, word-by-word captions, a cover image, and post text for YouTube, Instagram, Facebook or TikTok.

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
/breelkit:post I only publish on YouTube and Facebook
/breelkit:results my battery reel has 4,200 views on YouTube
```

Claude writes a script and waits for your approval. Then it makes the voice, animates each scene, checks its own frames and renders the video. Everything is saved in `~/Breelkit/reels/<name>/out/`.

## What you can change

| | |
|---|---|
| **Style** | `chalk`, `night` or `poster` |
| **Voice** | 11 English voices, or your own recordings in any language |
| **Brand** | Colors, handle and logo, saved once in `~/Breelkit/brand.json` |
| **Platforms** | YouTube, Instagram, Facebook and TikTok, saved once in `~/Breelkit/publish.json` |
| **Music** | Your own file. It gets quieter under the voice |

## Post text for each platform

Tell Claude where you publish, and it writes only what those platforms need:

| Platform | What you get |
|---|---|
| **YouTube Shorts** | Title, description, hashtags and tags |
| **Instagram Reels** | Caption and up to 5 hashtags |
| **Facebook Reels** | Caption, hashtags and an optional title |
| **TikTok** | Caption and up to 5 hashtags |

You can also save a tone, a language, a closing line and hashtags to use every time. Breelkit checks each platform's length and hashtag limits, then makes a page with a copy button for each part.

## Learn from your results

About a week after you publish, give Claude the numbers. Type them, or paste a screenshot of the analytics page or a CSV export.

```
/breelkit:results
```

Breelkit remembers each video's views, how many people stayed, how much they watched, likes, shares and saves. It compares videos at the same age, because older videos have had longer to collect views. Then it keeps a short list of lessons that Claude reads before it writes your next script.

It looks for patterns only after 8 videos on one platform, and calls them ideas to test, not facts. Everything stays on your computer in `~/Breelkit/results.json`. It does not connect to your accounts, so it can't fetch the numbers by itself.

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
