# Post text

## Preferences

`prefs` shows what is saved in `~/Breelkit/publish.json`. Only `platforms` is required:

```json
{
  "platforms": ["youtube", "instagram"],
  "language": "English",
  "tone": "friendly and plain, no hype",
  "emoji": false,
  "closing": "Follow for one a day",
  "hashtags": ["#mychannel"]
}
```

If nothing is saved and the user has not said, ask which platforms they use and save the answer. Do not ask about the other settings. Save one when the user states it as a lasting preference. For a one-off, put `"platforms": ["tiktok"]` in that reel's `reel.json` instead.

`hashtags` are added to every post automatically and count toward the limit, so do not repeat them in `post.json`.

## Format

Write `post.json` in the reel's folder, with only the platforms needed:

```json
{
  "youtube": { "title": "...", "description": "...", "hashtags": ["#battery"], "tags": ["fast charging", "why phone charges slowly"] },
  "instagram": { "caption": "...", "hashtags": ["#battery"] },
  "facebook": { "title": "...", "caption": "...", "hashtags": ["#battery"] },
  "tiktok": { "caption": "...", "hashtags": ["#battery"] }
}
```

Keep hashtags out of the text itself, because the command adds them at the end. Facebook's `title` is optional. Then run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/engine/cli.mjs" post "<reel folder>" --data "${CLAUDE_PLUGIN_DATA}"
```

Fix every `FIX` line. Treat a `note` as advice.

## Writing

Write each platform separately. Do not paste one text everywhere.

- **YouTube:** people find these by searching. Put the words someone would type near the start of the title, and aim for 40 to 60 characters. The description says what the viewer learns in one to three sentences. Use up to 3 hashtags. Tags do little, so 5 to 10 real search phrases and common misspellings are enough.
- **Instagram:** the first line must work alone, because the rest is hidden. Add something the video didn't say, then a reason to save or share it. Use 3 to 5 hashtags. Links can't be tapped.
- **Facebook:** write one or two conversational sentences. A genuine question works if people would have an answer. Use 1 to 3 hashtags.
- **TikTok:** one or two short lines, using the words people search for. Use 3 to 5 hashtags.

For all of them:

- Promise only what the reel delivers. No invented numbers, no "you won't believe".
- Do not ask for likes, shares, comments or tags as a trade ("comment YES to get it").
- Pick hashtags about the topic. Skip `#fyp`, `#viral` and unrelated trends. Never claim that a tag is trending unless you checked.
- Follow the saved language, tone, emoji choice and closing line.
