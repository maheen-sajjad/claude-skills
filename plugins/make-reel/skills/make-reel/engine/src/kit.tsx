import React, { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, Easing, Img, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FONTS_READY, FONT_HEAD, FONT_MONO } from "./fonts.generated";
import type { Brand, TimedSlide } from "./timing";

// Kinetic-typography kit generalised from the approved ReaProtect Reel 03.

export const F = { head: FONT_HEAD, mono: FONT_MONO };
export const BrandCtx = createContext<Brand | null>(null);
export const useBrand = () => useContext(BrandCtx)!;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.22, 1, 0.36, 1);
export const fade = (f: number, a: number, b: number, from = 0, to = 1) => interpolate(f, [a, b], [from, to], { ...clamp, easing: ease });

// Safe content column. Meta's guidance: keep key text out of roughly the top 14% and bottom 20-35%
// of a 9:16 frame (IG/TikTok UI). Right edge stays clear of the action buttons.
export const COL = { left: 90, right: 110, top: 330, bottom: 600 };
export const col: React.CSSProperties = { position: "absolute", ...COL };
export const centered: React.CSSProperties = { ...col, display: "flex", flexDirection: "column", justifyContent: "center" };
export const COL_W = 1080 - COL.left - COL.right;
export const COL_H = 1920 - COL.top - COL.bottom;

export const big = (size: number, color: string): React.CSSProperties => ({
  fontFamily: F.head,
  fontWeight: 900,
  fontSize: size,
  lineHeight: 0.98,
  letterSpacing: "-0.035em",
  wordSpacing: "0.08em", // tight letters need wider word gaps
  color,
});

/** First guess at a font size for the longest line (optimistic ~0.5em per char); useFit then measures and shrinks. */
export const fitSize = (lines: string[], max: number, maxHeight = COL_H) => {
  const longest = Math.max(1, ...lines.map((l) => l.replace(/\*/g, "").length));
  const byWidth = COL_W / (longest * 0.5);
  const byHeight = maxHeight / (lines.length * 1.05);
  return Math.floor(Math.max(48, Math.min(max, byWidth, byHeight)));
};

// Width text may use: the column, minus the slide's slow push-in (max 3%) and italic overhang.
export const FIT_W = Math.floor((COL_W / 1.03) * 0.97);

/**
 * Measure the real rendered width (actual font, italics, emoji) once fonts are loaded and shrink
 * the font size so the widest line fits `maxW`. Attach `ref` to a <Measure> copy of the text.
 */
export const useFit = (size: number, maxW: number = FIT_W) => {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<number | null>(null);
  const [handle] = useState(() => delayRender("fit text to column"));
  useLayoutEffect(() => {
    let live = true;
    FONTS_READY.then(() => document.fonts.ready).then(() => {
      const w = ref.current?.offsetWidth ?? 0; // layout width: unaffected by the slide's transforms
      if (live) setFit(w > maxW ? Math.floor((size * maxW) / w) : size);
    });
    return () => {
      live = false;
    };
  }, [size, maxW]);
  // release the frame only once the fitted size is committed, or the screenshot shows the unfitted text
  useLayoutEffect(() => {
    if (fit !== null) continueRender(handle);
  }, [fit, handle]);
  return { ref, size: fit ?? size };
};

/** invisible, unclipped copy of the text at its natural (max-content) width, for useFit to measure */
export const Measure = React.forwardRef<HTMLDivElement, { style: React.CSSProperties; children: React.ReactNode }>(({ style, children }, ref) => (
  <div ref={ref} aria-hidden style={{ ...style, position: "absolute", left: 0, top: 0, width: "max-content", whiteSpace: "nowrap", visibility: "hidden", paddingRight: "0.1em" }}>
    {children}
  </div>
));

/** "plain *emphasis* plain": *…* becomes italic in the emphasis colour */
export const Rich: React.FC<{ text: string; em: string }> = ({ text, em }) => (
  <>
    {text.split(/(\*[^*]+\*)/g).map((part, i) =>
      part.startsWith("*") && part.endsWith("*") && part.length > 2 ? (
        <span key={i} style={{ fontStyle: "italic", color: em }}>
          {part.slice(1, -1)}
        </span>
      ) : (
        <React.Fragment key={i}>{part}</React.Fragment>
      ),
    )}
  </>
);

/** slams in (scale down from `from`) at local frame `at` */
export const Pop: React.FC<{ t: number; at?: number; from?: number; origin?: string; children: React.ReactNode; style?: React.CSSProperties }> = ({
  t,
  at = 0,
  from = 1.35,
  origin = "0% 60%",
  children,
  style,
}) => {
  const { fps } = useVideoConfig();
  const s = spring({ frame: t - at, fps, config: { damping: 14, stiffness: 240 } });
  return <div style={{ transform: `scale(${from - (from - 1) * s})`, opacity: Math.min(1, s * 2), transformOrigin: origin, ...style }}>{children}</div>;
};

/** slides up out of a mask at local frame `at` */
export const Up: React.FC<{ t: number; at?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ t, at = 0, children, style }) => {
  const { fps } = useVideoConfig();
  const s = spring({ frame: t - at, fps, config: { damping: 18, stiffness: 200 } });
  return (
    <div style={{ overflow: "hidden", paddingBottom: "0.08em", paddingRight: "0.1em", ...style }}>
      <div style={{ transform: `translateY(${(1 - s) * 110}%)` }}>{children}</div>
    </div>
  );
};

/** stacked lines rising one after another */
export const Lines: React.FC<{ t: number; lines: string[]; size: number; fg: string; em: string; at?: number; align?: "left" | "center" }> = ({
  t,
  lines,
  size,
  fg,
  em,
  at = 2,
  align = "left",
}) => {
  const fit = useFit(size);
  return (
    <div style={{ textAlign: align, position: "relative", whiteSpace: "nowrap" }}>
      <Measure ref={fit.ref} style={big(size, fg)}>
        {lines.map((l, i) => (
          <div key={i}>
            <Rich text={l} em={em} />
          </div>
        ))}
      </Measure>
      {lines.map((l, i) => (
        <Up key={i} t={t} at={at + i * 5} style={big(fit.size, fg)}>
          <Rich text={l} em={em} />
        </Up>
      ))}
    </div>
  );
};

export const Chip: React.FC<{ label: string; bg: string; color: string; t: number }> = ({ label, bg, color, t }) => (
  <Pop t={t} from={1.6}>
    <span
      style={{
        display: "inline-block",
        background: bg,
        color,
        fontFamily: F.mono,
        fontWeight: 600,
        fontSize: 34,
        letterSpacing: "0.16em",
        padding: "12px 22px",
        borderRadius: 8,
      }}
    >
      {label}
    </span>
  </Pop>
);

export const NumberDot: React.FC<{ n: number; t: number; bg: string; fg: string }> = ({ n, t, bg, fg }) => (
  <Pop t={t} from={1.8}>
    <span
      style={{
        display: "inline-flex",
        width: 140,
        height: 140,
        borderRadius: 70,
        background: bg,
        alignItems: "center",
        justifyContent: "center",
        ...big(90, fg),
      }}
    >
      {n}
    </span>
  </Pop>
);

/** a pill-shaped field that types its text out (URL bar, search box, command) */
export const TypedField: React.FC<{ t: number; at: number; text: string; label?: string }> = ({ t, at, text, label }) => {
  const b = useBrand();
  const shown = text.slice(0, Math.max(0, Math.floor((t - at - 4) * 1.6)));
  return (
    <Pop t={t} at={at} from={1.1} style={{ marginTop: 44 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          background: "#FFFFFF",
          border: `3px solid ${b.colors.ink}`,
          borderRadius: 999,
          padding: "16px 26px",
          fontFamily: F.mono,
          fontSize: 30,
          color: b.colors.ink,
          boxShadow: `8px 8px 0 ${b.colors.ink}`,
          overflow: "hidden",
          whiteSpace: "nowrap",
          boxSizing: "border-box",
          maxWidth: FIT_W - 8,
        }}
      >
        {label && (
          <span style={{ background: b.colors.alert, color: "#fff", borderRadius: 6, padding: "4px 10px", fontSize: 22, fontWeight: 600 }}>{label}</span>
        )}
        <span>
          {shown}
          <span style={{ color: b.colors.brand }}>▍</span>
        </span>
      </div>
    </Pop>
  );
};

// ---------------------------------------------------------------------------
// Slide: full-bleed colour card that enters by cut / slam / push, slow push-in while held
// ---------------------------------------------------------------------------
export const SlideFrame: React.FC<{ s: TimedSlide; bg: string; preroll?: number; children: (t: number) => React.ReactNode }> = ({
  s,
  bg,
  preroll = 0,
  children,
}) => {
  const f = useCurrentFrame();
  if (f < s.at || f >= s.until + 8) return null; // +8: stays under the next slide while it pushes in
  const t = f - s.at + preroll; // preroll lets slide 1 show its hook fully at frame 0
  const p = preroll ? 1 : fade(f, s.at, s.at + 7);
  const transform =
    s.enter === "left"
      ? `translateX(${(1 - p) * 100}%)`
      : s.enter === "up"
        ? `translateY(${(1 - p) * 100}%)`
        : s.enter === "slam" && !preroll
          ? `scale(${1.18 - 0.18 * fade(f, s.at, s.at + 5)})`
          : "none";
  const drift = 1 + 0.03 * (1 - Math.exp(-(f - s.at) / 40)); // slow push-in, eases toward +3% (FIT_W allows for it)
  return (
    <AbsoluteFill style={{ backgroundColor: bg, transform, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${drift})` }}>{children(t)}</AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Logo: image from reels/assets, or the brand name set in type when there is none
// ---------------------------------------------------------------------------
export const Logo: React.FC<{ height: number; onDark: boolean }> = ({ height, onDark }) => {
  const b = useBrand();
  const src = onDark && b.logoOnDark ? b.logoOnDark : b.logo;
  if (!src) return <span style={{ fontFamily: F.head, fontWeight: 900, fontSize: height, color: onDark ? b.colors.paper : b.colors.brand }}>{b.name[0]}</span>;
  const invert = onDark && !b.logoOnDark; // no light logo supplied: knock the dark one out to white
  return <Img src={staticFile(src)} style={{ height, width: "auto", filter: invert ? "brightness(0) invert(1)" : undefined }} />;
};

export const Strip: React.FC<{ series?: string; topic?: string; onDark: boolean }> = ({ series, topic, onDark }) => {
  const b = useBrand();
  if (!series && !topic) return null;
  const fg = onDark ? b.colors.paper : b.colors.ink;
  return (
    <div style={{ position: "absolute", top: 150, left: 90, right: 110, display: "flex", alignItems: "center", gap: 16, color: fg }}>
      <Logo height={40} onDark={onDark} />
      <div style={{ fontFamily: F.mono, fontSize: 24, letterSpacing: "0.14em", lineHeight: 1.35, textTransform: "uppercase" }}>
        {series && <div style={{ opacity: 0.65 }}>{series}</div>}
        {topic && <div style={{ fontWeight: 600 }}>{topic}</div>}
      </div>
    </div>
  );
};
