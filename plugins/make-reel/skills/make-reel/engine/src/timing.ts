// Pure data + timing for a reel. No imports: Node (reel.mjs, via type stripping) and the
// Remotion bundle both load this file, so it must stay dependency-free and use only erasable TS.

export const FPS = 30;
export const W = 1080;
export const H = 1920;

export type Enter = "cut" | "slam" | "left" | "up";
export type BgToken = "paper" | "ink" | "dark" | "brand" | "accent" | "alert";

export type Media =
  | { image: string; dim?: number } // full-bleed still, darkened by `dim` (0-1) so text stays readable
  | { video: string; dim?: number; startFrom?: number } // full-bleed muted clip
  | { seq: string; count: number; size?: number; y?: number }; // PNG sequence folder (0001.png…), e.g. a Blender render

export type Typed = { text: string; label?: string }; // a field that types itself out (URL, command, search)

type Common = {
  id?: string;
  bg?: BgToken | string; // token from brand.colors, or a hex colour
  enter?: Enter;
  frames?: number; // override the automatic duration
  size?: number; // override the automatic font size (px)
  media?: Media;
};

export type Slide =
  | (Common & { kind: "lines"; lines: string[]; typed?: Typed })
  | (Common & { kind: "punch"; text: string; shake?: boolean })
  | (Common & { kind: "step"; n: number; lines: string[]; typed?: Typed })
  | (Common & { kind: "chip"; chip: string; lines: string[] })
  | (Common & { kind: "chat"; question: string; answer: string; who?: string })
  | (Common & { kind: "code"; code: string; lines?: string[] });

export type Outro = { tagline?: string; cta?: string; url?: string; frames?: number };

export type Reel = {
  id: string;
  series?: string; // small label in the top strip
  topic?: string; // second line of the top strip
  pace?: number; // >1 = slower, <1 = faster (multiplies every automatic duration)
  music?: string; // mp3 path inside reels/assets
  musicVolume?: number;
  slides: Slide[];
  outro?: Outro;
};

export type Brand = {
  name: string;
  logo?: string; // svg/png path inside reels/assets
  logoOnDark?: string; // optional light version of the logo for dark slides
  logoSeq?: { dir: string; count: number }; // optional animated logo (PNG sequence) for the outro
  fonts: { head: string; mono: string }; // Google Font family names, or font files inside reels/assets
  colors: Record<BgToken, string> & { quiet?: string }; // quiet: muted text (outro URL, chat typing dots)
  emphasis?: Partial<Record<BgToken, string>>; // override the *emphasis* colour on a background when the default clashes
  handle?: string;
  url?: string;
};

export type TimedSlide = Slide & { id: string; at: number; until: number; enter: Enter };
export type Timeline = { slides: TimedSlide[]; outro: number; end: number };

/** **em** markers are only styling: strip them to count what the viewer has to read */
export const plain = (s: string) => s.replace(/\*/g, "");

export const visibleText = (s: Slide): string => {
  switch (s.kind) {
    case "lines":
    case "step":
      return [...s.lines, s.typed?.label ?? ""].map(plain).join(" ");
    case "punch":
      return plain(s.text);
    case "chip":
      return [s.chip, ...s.lines].map(plain).join(" ");
    case "chat":
      return `${s.question} ${s.answer}`;
    case "code":
      return (s.lines ?? []).map(plain).join(" ");
  }
};

const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Reading-time model tuned to the approved ReaProtect Reel 03 (~16s of slides): 14 frames to land + 0.95 frames per character. */
export const autoFrames = (s: Slide): number => {
  const chars = visibleText(s).length;
  let f = 14 + chars * 0.95;
  if (s.kind === "punch") f = Math.max(22, f);
  if (s.kind === "chat") f = 24 + Math.ceil(s.answer.length / 1.4) + 20 + s.question.length * 0.3;
  if (s.kind === "code") f = 14 + Math.ceil(s.code.length / 2.4) + 22 + chars * 0.6;
  if ((s.kind === "lines" || s.kind === "step") && s.typed) f += Math.ceil(s.typed.text.length / 2.5) + 6;
  if (s.media) f += 8;
  return clampN(f, 18, 140);
};

const ENTER_CYCLE: Enter[] = ["left", "up", "cut", "left"];

export const buildTimeline = (reel: Reel): Timeline => {
  const pace = reel.pace ?? 1;
  let at = 0;
  const slides = reel.slides.map((s, i): TimedSlide => {
    const len = Math.round(s.frames ?? autoFrames(s) * pace);
    const enter: Enter = s.enter ?? (i === 0 ? "cut" : s.kind === "punch" ? "slam" : ENTER_CYCLE[i % ENTER_CYCLE.length]);
    const t = { ...s, id: s.id ?? `s${i + 1}`, at, until: at + len, enter } as TimedSlide;
    at += len;
    return t;
  });
  const outroLen = reel.outro === undefined ? 0 : (reel.outro.frames ?? 60);
  return { slides, outro: at, end: at + outroLen };
};

/** Default foreground + emphasis colour for each background token. */
export const theme = (brand: Brand, bg: BgToken | string = "paper"): { bg: string; fg: string; em: string; dark: boolean } => {
  const t = baseTheme(brand, bg);
  const over = brand.emphasis?.[bg as BgToken];
  return over ? { ...t, em: over } : t;
};

const baseTheme = (brand: Brand, bg: BgToken | string): { bg: string; fg: string; em: string; dark: boolean } => {
  const c = brand.colors;
  switch (bg) {
    case "paper":
      return { bg: c.paper, fg: c.ink, em: c.brand, dark: false };
    case "accent":
      return { bg: c.accent, fg: c.ink, em: c.brand, dark: false };
    case "dark":
      return { bg: c.dark, fg: c.paper, em: c.accent, dark: true };
    case "brand":
      return { bg: c.brand, fg: c.paper, em: c.accent, dark: true };
    case "ink":
      return { bg: c.ink, fg: c.paper, em: c.accent, dark: true };
    case "alert":
      return { bg: c.alert, fg: c.paper, em: c.paper, dark: true };
    default: {
      const dark = luminance(bg) < 0.4;
      return { bg, fg: dark ? c.paper : c.ink, em: dark ? c.accent : c.brand, dark };
    }
  }
};

// WCAG relative luminance / contrast, used by the checker and for hex backgrounds
export const luminance = (hex: string) => {
  const h = hex.replace("#", "");
  const n = h.length === 3 ? h.split("").map((x) => x + x).join("") : h.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(n.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
