# Breelkit

Turns an idea, a script or a blog post into a narrated, animated vertical reel with word-by-word captions. Everything is rendered on your own computer, with no account or API key.

1. Install [Node.js 20 or newer](https://nodejs.org).
2. Run `/breelkit:setup` once. It downloads a voice model of about 100 MB, and Chromium and FFmpeg if you don't have them.
3. Run `/breelkit:reel why the sky is blue`, or give it a script or a link.

Claude shows you the script first, then animates, checks and renders the video into `~/Breelkit/reels/`. It also writes the title, description, tags or caption for the platforms you use. Run `/breelkit:post` to change those. After you publish, give `/breelkit:results` the view counts, and later scripts learn from them. The built-in voice speaks English; use your own recordings for other languages. The plugin does not post to any account.
