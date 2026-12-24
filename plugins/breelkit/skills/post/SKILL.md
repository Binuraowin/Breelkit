---
name: post
description: Writes the title, description, tags, caption and hashtags for a Breelkit reel, for the platforms the user publishes on (YouTube, Instagram, Facebook, TikTok), and saves those publishing preferences. Use when the user wants post text for a reel they made, wants it changed, or says where or how they publish.
argument-hint: "[a reel, a change, or where you publish]"
---

# Write post text

Request: $ARGUMENTS

Read `${CLAUDE_PLUGIN_ROOT}/skills/reel/references/post.md` first. It has the preferences file, the format, the writing rules and the command.

- **If the user says where or how they publish,** update the preferences file and keep everything they did not mention. Then offer to redo the text for their latest reel.
- **If they want text for a reel,** find it in `~/Breelkit/reels/`. With no reel named, use the most recently changed one and say which. Base the text on the narration in its `reel.json`.
- **If they want a change,** edit only that platform and field in `post.json`.

Then run the `post` command, fix anything it reports, and show the result in your reply.
