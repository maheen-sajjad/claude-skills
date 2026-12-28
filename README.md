# Claude Code skills

## make-reel

Turns a project into a 12-25 second branded vertical video (YouTube Shorts, Instagram Reels, TikTok, LinkedIn): bold moving text, your colours, your logo.

### Install

In Claude Code:

```
/plugin marketplace add maheen-sajjad/claude-skills
/plugin install make-reel@maheen-skills
```

Restart Claude Code if the skill doesn't show up. Then open a project and ask: "make a reel about our latest feature".

### You need

- Node 22.18 or newer
- ffmpeg (for the preview contact sheet, and loudness if you add music)
- Optional: Python and an ElevenLabs API key, only for generated music (uses your credits)

The first run downloads the video engine and a headless Chrome, so it takes longer.

### Licence note

Videos are rendered with [Remotion](https://remotion.pro), which is free for individuals and companies of up to 3 people. Larger companies need a Remotion company licence.
