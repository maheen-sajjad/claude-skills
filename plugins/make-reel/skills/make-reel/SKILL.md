---
name: make-reel
description: Use when the user wants short-form social video (Instagram Reels, TikTok, YouTube Shorts, LinkedIn video) about a product, codebase, feature launch, release notes, tip or idea, or asks to "make a reel", "turn this into a video", "make social content from this repo". Produces fast kinetic-typography 9:16 MP4s in the project's own brand from a JSON script, no video editor needed.
---

# make-reel

Turns any project into branded 9:16 kinetic-typography reels: fast 1-5-word slides, full-bleed brand colours, slam/push cuts, logo outro. The look comes from a reel format that was tested and approved in production; the engine is Remotion (React → MP4).

**Engine lives in this skill folder and is shared.** Projects only get a `reels/` folder of JSON + assets. Never install Remotion into the user's project.

`SKILL` below = the folder containing this file (e.g. `~/.claude/skills/make-reel`).

```
<project>/reels/
  brand.json          colours, fonts, logo, handle (written once per project)
  assets/             logo, music, images, video clips, PNG sequences (= Remotion public dir)
  <reel-id>.json      one script per reel
  music/<reel-id>.json  optional ElevenLabs composition plan
  out/                renders, stills, contact sheets (suggest adding reels/out/ to .gitignore)
```

| Command | What it does |
|---|---|
| `node SKILL/engine/reel.mjs check reels/<id>.json` | validate + timing table + warnings (instant) |
| `node SKILL/engine/reel.mjs stills reels/<id>.json` | PNG per slide + `out/<id>/contact-sheet.png` (~30s) |
| `node SKILL/engine/reel.mjs render reels/<id>.json` | `out/<id>.mp4`, 1080x1920 h264, loudness-normalised if music (~1-2 min) |
| `node SKILL/engine/reel.mjs studio reels/<id>.json` | live browser preview for the user |
| `python SKILL/engine/music.py reels/music/<id>.json reels/assets/music/<id>.mp3` | ElevenLabs music. **Costs credits: ask first.** |

Needs Node 22.18+ (the CLI loads TypeScript directly) and ffmpeg for the contact sheet and loudness step. The CLI installs the engine itself on first run (`npm install` in `SKILL/engine`, ~1 min), and Remotion downloads a headless Chrome (~130 MB) once.

Script format, slide kinds and brand.json fields: **[reference.md](reference.md)**. Worked example (an approved reel, ported): `SKILL/examples/reels/`.

## Workflow

### 1. Brand (skip if `reels/brand.json` exists)

Read the project's own design sources and write `reels/brand.json`:

- **Colours:** CSS custom properties (`:root { --… }`), Tailwind config / `@theme` block, theme files (`theme.ts`, tokens JSON), `manifest.json` `theme_color`.
- **Fonts:** `next/font` imports, Google Fonts `<link>`, `@font-face`, `font-family` rules. Must be an exact Google Fonts family name, or a font file copied into `reels/assets/`.
- **Logo:** `public/logo.svg`, `favicon.svg`, a `Logo` component's inline SVG (save it as a file). Copy into `reels/assets/brand/`.
- **Name, URL, social handle:** README, site footer, `package.json`.

Map to the six tokens (`paper`, `ink`, `dark`, `brand`, `accent`, `alert`) as described in reference.md. Record in `_source` where each value came from. When a token has no source, derive it and tell the user which ones you invented. No brand at all (a backend repo, a CLI) → ask the user for colours/logo or offer a neutral default.

When `check` reports a contrast problem, fix it in this order: (1) use a darker/lighter shade the project already defines (e.g. `orange-600` instead of `orange-500`); (2) set `brand.emphasis.<bg>` to a colour that passes (often `paper` or `ink`: italic alone still marks the emphasis); (3) keep `*emphasis*` off that background. Don't invent new brand colours.

If the logo has interior detail (eyes, cut-outs) or is the same colour as `brand`, make a one-colour light version and set `logoOnDark`; otherwise dark slides show a flat white knock-out.

### 2. Material

Read what the project actually does and what changed: README, landing-page copy, docs, CHANGELOG, `git log --oneline -30`, open issues. Collect **facts you can point to** (a feature, a fix, a behaviour, a number in the docs).

### 3. Angles → ask the user to pick

Propose 3-5 angles, each as: hook line (≤ 8 words, works with sound off) + one-sentence premise + source fact. Proven angle shapes:

| Angle | Hook shape | Body |
|---|---|---|
| Myth vs reality | "Your AI said it's secure?" | punch "It wasn't." → what really happens |
| Test it yourself | "Try this on your own site:" | numbered `step` slides |
| Feature drop | "You can now ___." | before (pain) → after (feature) → how |
| The mistake | "Stop doing ___." | why it bites → the fix |
| Behind the build | "We shipped ___ in ___." | `code` slide with the real snippet → result |

If the user named the topic but not the angle (e.g. "our latest feature"), pick the angle shape that fits the material, say which one you picked, and go to 4. If they named both, go straight to 4.

### 4. Script → `reels/<id>.json`

A reel is this frame, 12-25 s, 8-14 slides:

1. **Hook** (slide 1, on screen at frame 0): a question or claim the viewer recognises from their own life. `chat`, `punch` or a 1-2 line `lines` slide.
2. **Body**: the angle's own shape from the table in step 3 (myth → `punch` turn → what really happens; feature drop → pain → "New:" → how it works; test-it → numbered `step`s). Make the premise explicit: say the cause → effect in plain words, and add a bridge slide wherever the logic jumps.
3. **Takeaway**: one memorable line.
4. **CTA**: `chip` slide ("➤ SEND THIS" + who to send it to, or "SAVE THIS", "COMMENT ___"), then `outro`.

Each line 1-5 words, max 3 lines per slide. Break sentences at natural phrase boundaries. Put `*emphasis*` on the one phrase per slide that carries the meaning. Every claim must come from the material in step 2: no invented statistics, customers, quotes or incidents. If an angle needs a number you don't have, write it without the number or ask the user.

### 5. Check → stills → look

1. `check`: fix every `!` warning, or tell the user why it stays.
2. `stills`, then **open `out/<id>/contact-sheet.png` and look at it.** The red box on each slide is the safe area (platform UI covers what's outside it). Text is measured and shrunk automatically to fit the width, so look for: lines that came out small next to the others (too long: split or shorten), emphasis that's hard to read, anything outside the red box, slides that don't make sense on their own. Open a full-size still from `out/<id>/stills/` when a detail is too small to judge. Fix with shorter lines, `size`, `frames` or a different `bg`, then re-run stills.

### 6. Music (optional)

Default: none (the MP4 still carries a silent audio track so apps accept it). Many creators add a trending sound in the app instead, which also helps reach. If the user wants a bed: write `reels/music/<id>.json` (copy the shape of `SKILL/examples/reels/music/ai-said-secure.json`; section `duration_ms` values summing to the reel length from `check`, instrumental only), **ask before spending credits**, run music.py, set `"music": "music/<id>.mp3"` in the script. One soundtrack only; no extra sound-effect layer.

### 7. Render and hand over

`render`, then reply with: MP4 path, duration, contact-sheet path, and a ready-to-paste post caption (hook restated + one-line value + CTA) with 3-5 relevant hashtags. Offer `studio` if they want to tweak live.

## Common mistakes

| Mistake | Fix |
|---|---|
| Long sentences held on screen | 1-5 words per line, more slides. Speed comes from cuts; readability from short chunks |
| Hook is a logo, a title card or a slow build | Slide 1 states the hook at frame 0; brand appears in the strip and the outro only |
| Viewer can't follow why X leads to Y | Add a bridge slide that says the causal link outright |
| Emphasis colour that doesn't read on its background | `check` flags it per slide; fix with the order in step 1 |
| Same bg three slides in a row | Alternate paper / dark / brand / alert; use `punch` on `alert` for turns |
| Judging the reel from the JSON | Always open the contact sheet before rendering |
| Editing `engine/` for one project | Per-project needs go in the script (`size`, `bg`, `frames`, `media`); change the engine only for a fix every project needs |

## Media from other tools

Any slide can carry `media`: a full-bleed image or video clip (darkened so text reads), or a PNG sequence (e.g. a Blender render of a 3D object). Put the files in `reels/assets/`. AI-generated footage (Higgsfield etc.) and Blender renders go in as `video` or `seq`. See reference.md.

## Licensing

Remotion is source-available, not open source: free for individuals and companies of up to 3 people; larger companies need a Remotion company licence (remotion.pro). Mention this once if the user's company may be larger.
