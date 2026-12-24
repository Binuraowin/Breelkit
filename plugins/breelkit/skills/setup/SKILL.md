---
name: setup
description: Installs or repairs the breelkit video engine on this computer. Use when the user asks to set up breelkit, when a breelkit command says something is not installed, or when rendering or voice stops working.
---

# Set up breelkit

1. Check Node first: `node --version`. It must be 20 or newer. If it is missing or older, send the user to https://nodejs.org and stop.
2. Tell the user what setup installs: a few npm packages, a free voice model of about 100 MB, and Chromium and FFmpeg only if the computer has none. It all goes in the plugin's own data folder. Reels go in a `Breelkit` folder in their home folder. If the user did not ask for setup themselves, wait for a yes.
3. Run this with a 10 minute timeout:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/engine/cli.mjs" setup --data "${CLAUDE_PLUGIN_DATA}"
   ```

4. Confirm with the same command using `doctor` in place of `setup`. Every line should say `ok`.

If a step fails, report the actual message. Common causes:

- **A download is blocked:** a company network or sandbox may block npm, GitHub or the Playwright download site. The user has to allow it.
- **No browser starts on Linux:** system libraries are missing. Suggest `npx playwright install-deps chromium`, which needs administrator rights, and let the user run it.
- **The voice does not load:** the voice library has builds for macOS, Windows and Linux on common processors. On anything else, run setup with `--no-voice` and use the user's own recordings.
