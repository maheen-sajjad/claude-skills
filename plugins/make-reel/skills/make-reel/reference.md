# make-reel reference

## brand.json

```json
{
  "_source": "where each value came from (CSS file, tailwind config…)",
  "name": "ReaProtect",
  "logo": "brand/logo.svg",
  "logoOnDark": "brand/logo-white.svg",
  "logoSeq": { "dir": "brand/logo3d", "count": 60 },
  "fonts": { "head": "Chivo", "mono": "IBM Plex Mono" },
  "colors": {
    "paper": "#F5F2EB", "ink": "#14171B", "dark": "#111B3F",
    "brand": "#2845DB", "accent": "#DCFF69", "alert": "#C23E19", "quiet": "#515A72"
  },
  "emphasis": { "brand": "#F5F2EB" },
  "handle": "@reaprotect",
  "url": "reaprotect.com"
}
```

| Field | Required | Notes |
|---|---|---|
| `name` | yes | shown big in the outro |
| `logo` | no | svg/png in `reels/assets/`. Without it the first letter of `name` is used |
| `logoOnDark` | no | light logo for dark slides; otherwise the logo is knocked out to white |
| `logoSeq` | no | PNG sequence `0001.png…` (e.g. Blender-rendered 3D logo) animated in the outro |
| `fonts.head` | yes | heavy display face for slides (needs a bold/black weight). Google Fonts family name, or a font file path in `reels/assets/` |
| `fonts.mono` | yes | labels, chips, URLs, code. Google Fonts name or file |
| `colors` | yes | six tokens below, all hex; `quiet` optional (muted text: outro URL, chat typing dots) |
| `emphasis` | no | per-background override of the `*emphasis*` colour, e.g. `{ "brand": "#FFFFFF" }` when accent doesn't read on brand |

### Colour tokens

| Token | Use it for | Text on it | `*emphasis*` on it |
|---|---|---|---|
| `paper` | light background (site background) | ink | brand |
| `ink` | near-black | paper | accent |
| `dark` | dark surface (navy, charcoal) | paper | accent |
| `brand` | primary brand colour | paper | accent |
| `accent` | bright highlight / CTA colour, must read on dark + brand | ink | brand |
| `alert` | danger / "wrong" red-orange, for turns | paper | paper (italic only) |

Any slide `bg` can also be a hex colour; text colour is then chosen by luminance.

## Reel script (`reels/<id>.json`)

```json
{
  "id": "ai-said-secure",
  "series": "AI said it's secure",
  "topic": "Hidden pages",
  "pace": 1,
  "music": "music/ai-said-secure.mp3",
  "musicVolume": 0.5,
  "slides": [ ... ],
  "outro": { "tagline": "What's at risk on *your site?*", "cta": "Follow us on X at *@reaprotect*", "url": "reaprotect.com" }
}
```

- `series` / `topic`: two-line label in the top strip (optional, both uppercase automatically).
- `pace`: multiplies every automatic duration (1.15 = 15% slower). Prefer fixing individual slides with `frames`.
- `outro`: `{}` gives name + logo only. `url` falls back to `brand.url`. `frames` default 60 (2 s).
- Text fields accept `*emphasis*` (italic, emphasis colour), except `chat`, `code` and `typed`.

### Fields every slide accepts

| Field | Default | Notes |
|---|---|---|
| `id` | `s1`, `s2`… | name used in stills / warnings |
| `bg` | `paper`; `punch`→`alert`, `chip`→`ink`, `code`→`dark` | colour token or hex |
| `enter` | slide 1 `cut`; `punch` `slam`; others cycle `left`/`up`/`cut` | `cut`, `slam`, `left`, `up` |
| `frames` | automatic from text length (30 fps) | override when a slide needs to breathe or snap |
| `size` | automatic | starting font px. Text is then measured in the real font and shrunk if the widest line doesn't fit, so `size` can only make text smaller than the column allows, never overflow it |
| `media` | none | see below |

### Slide kinds

```json
{ "kind": "lines", "lines": ["Anyone with", "*the direct link*", "can open them."] }
{ "kind": "lines", "lines": ["Paste the URL"], "typed": { "text": "yoursite.com/admin", "label": "LOGGED OUT" } }
{ "kind": "punch", "text": "It wasn't.", "shake": true }
{ "kind": "step", "n": 1, "lines": ["Log out."] }
{ "kind": "chip", "chip": "➤ SEND THIS", "lines": ["to whoever", "built your", "*portal.*"] }
{ "kind": "chat", "question": "Is my hiring portal secure?", "answer": "Yes! Login protection is enabled. ✅", "who": "AI assistant" }
{ "kind": "code", "lines": ["One line", "*fixes it:*"], "code": "chmod 600 .env" }
```

| Kind | Looks like | Best for |
|---|---|---|
| `lines` | 1-3 big lines rising in, optional typing field below | the default; every statement |
| `punch` | one huge italic word/phrase slamming in, shaking | the turn, "Test it:", "Wrong." |
| `step` | numbered dot + lines (+ optional typed field) | how-to steps |
| `chip` | label chip + lines | CTA ("➤ SEND THIS", "SAVE THIS") |
| `chat` | chat UI, question visible at once, answer typed out | hooks about AI / support / search answers |
| `code` | optional headline + terminal card typing code | dev products, "one-line fix", behind the build |

### Media

```json
"media": { "image": "shots/dashboard.png", "dim": 0.45 }
"media": { "video": "ai/storefront.mp4", "dim": 0.35, "startFrom": 0 }
"media": { "seq": "lock", "count": 120, "size": 760, "y": 620 }
```

Paths are inside `reels/assets/`. `image` / `video` fill the frame behind the text, darkened by `dim` (0-1, default 0.45), and the text moves to the top of the safe area. `seq` plays a PNG sequence (`0001.png`…) centred at `y` (e.g. a Blender object with transparent background). Media slides get +8 frames automatically.

## Safe area

The 1080x1920 frame keeps text between y=330 and y=1320, x=90 to x=970. That keeps it clear of the Instagram/TikTok top bar, the caption and buttons at the bottom, and the action buttons on the right. The top strip sits at y=150. Every slide slowly pushes in (up to +3%), so text near the edges can drift a few px past the guide; the auto-fit leaves room for that.

## Timing model

Automatic slide length = 14 frames + 0.95 frames per visible character (min 18, max 140), plus typing time for `typed`/`chat`/`code` and +8 with media. It was tuned so the ported approved reel lands within a second of its hand-timed original. `check` warns above 25 characters/second.
