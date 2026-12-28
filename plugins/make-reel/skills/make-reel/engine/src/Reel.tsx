import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import {
  BrandCtx,
  Chip,
  F,
  Lines,
  Logo,
  NumberDot,
  Pop,
  Rich,
  SlideFrame,
  Strip,
  TypedField,
  big,
  centered,
  col,
  fade,
  fitSize,
  useBrand,
  useFit,
  Measure,
} from "./kit";
import { buildTimeline, theme, type Brand, type Media, type Reel, type TimedSlide } from "./timing";

export type ReelProps = { reel: Reel; brand: Brand };

const pad = (n: number) => String(n).padStart(4, "0");

// ---------------------------------------------------------------------------
// Media layer behind the text
// ---------------------------------------------------------------------------
const MediaLayer: React.FC<{ m: Media; t: number }> = ({ m, t }) => {
  if ("seq" in m) {
    const size = m.size ?? 760;
    const n = Math.max(1, Math.min(m.count, t + 1));
    return (
      <Img
        src={staticFile(`${m.seq.replace(/\/$/, "")}/${pad(n)}.png`)}
        style={{ position: "absolute", width: size, height: size, left: (1080 - size) / 2, top: m.y ?? 620, filter: "drop-shadow(0 30px 50px rgba(0,0,0,0.45))" }}
      />
    );
  }
  const cover: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" };
  return (
    <>
      {"image" in m ? <Img src={staticFile(m.image)} style={cover} /> : <OffthreadVideo src={staticFile(m.video)} muted startFrom={m.startFrom} style={cover} />}
      <AbsoluteFill style={{ background: `rgba(0,0,0,${m.dim ?? 0.45})` }} />
    </>
  );
};

// ---------------------------------------------------------------------------
// One slide, by kind
// ---------------------------------------------------------------------------
const SlideView: React.FC<{ s: TimedSlide; first: boolean }> = ({ s, first }) => {
  const b = useBrand();
  const th = theme(b, s.bg ?? defaultBg(s));
  const hasMedia = !!s.media;
  // with media behind, text sits at the top of the safe column instead of the middle
  const box: React.CSSProperties = hasMedia ? { ...col, bottom: undefined } : centered;
  const pre = first ? 30 : 0; // slide 1 is pre-rolled so its hook is fully on screen at frame 0

  return (
    <SlideFrame s={s} bg={th.bg} preroll={pre}>
      {(t) => (
        <>
          {s.media && <MediaLayer m={s.media} t={t - pre} />}
          {render(s, t, th, box, b, pre)}
        </>
      )}
    </SlideFrame>
  );
};

const Punch: React.FC<{ text: string; size: number; fg: string; em: string }> = ({ text, size, fg, em }) => {
  const fit = useFit(size);
  const style = { ...big(size, fg), fontStyle: "italic" as const };
  return (
    <div style={{ position: "relative", whiteSpace: "nowrap" }}>
      <Measure ref={fit.ref} style={style}>
        <Rich text={text} em={em} />
      </Measure>
      <div style={{ ...style, fontSize: fit.size }}>
        <Rich text={text} em={em} />
      </div>
    </div>
  );
};

const defaultBg = (s: TimedSlide) => (s.kind === "punch" ? "alert" : s.kind === "chip" ? "ink" : s.kind === "code" ? "dark" : "paper");

const render = (s: TimedSlide, t: number, th: ReturnType<typeof theme>, box: React.CSSProperties, b: Brand, pre: number) => {
  switch (s.kind) {
    case "lines": {
      const size = s.size ?? fitSize(s.lines, 150, s.typed ? 640 : undefined);
      return (
        <div style={box}>
          <Lines t={t} lines={s.lines} size={size} fg={th.fg} em={th.em} />
          {s.typed && <TypedField t={t} at={4 + s.lines.length * 5} text={s.typed.text} label={s.typed.label} />}
        </div>
      );
    }
    case "punch": {
      const size = s.size ?? fitSize([s.text], 230);
      const shake = s.shake ?? true;
      const dx = shake ? Math.sin(t * 2.2) * 16 * Math.exp(-t / 6) : 0;
      return (
        <div style={{ ...centered, alignItems: "center", textAlign: "center", transform: `translateX(${dx}px)` }}>
          <Pop t={t} from={1.7} origin="50% 50%">
            <Punch text={s.text} size={size} fg={th.fg} em={th.em} />
          </Pop>
        </div>
      );
    }
    case "step": {
      const size = s.size ?? fitSize(s.lines, 200, s.typed ? 520 : 820);
      return (
        <div style={box}>
          <NumberDot n={s.n} t={t} bg={b.colors.brand} fg={b.colors.paper} />
          <div style={{ marginTop: 30 }}>
            <Lines t={t} lines={s.lines} size={size} fg={th.fg} em={th.em} at={3} />
          </div>
          {s.typed && <TypedField t={t} at={6 + s.lines.length * 5} text={s.typed.text} label={s.typed.label} />}
        </div>
      );
    }
    case "chip": {
      const size = s.size ?? fitSize(s.lines, 130, 820);
      return (
        <div style={box}>
          <Chip label={s.chip} bg={b.colors.accent} color={b.colors.ink} t={t} />
          <div style={{ marginTop: 30 }}>
            <Lines t={t} lines={s.lines} size={size} fg={th.fg} em={th.em} at={3} />
          </div>
        </div>
      );
    }
    case "chat":
      return <Chat t={t - pre} q={s.question} a={s.answer} who={s.who ?? "AI assistant"} />;
    case "code":
      return <Code t={t} code={s.code} lines={s.lines ?? []} fg={th.fg} em={th.em} />;
  }
};

// ---------------------------------------------------------------------------
// Chat hook: question on screen from frame 0, then a typed (often wrong) answer
// ---------------------------------------------------------------------------
const bubble = (bg: string, fg: string, radius: string): React.CSSProperties => ({
  background: bg,
  color: fg,
  fontFamily: F.head,
  fontWeight: 700,
  fontSize: 66,
  lineHeight: 1.08,
  letterSpacing: "-0.02em",
  padding: "28px 36px",
  borderRadius: radius,
});

const Chat: React.FC<{ t: number; q: string; a: string; who: string }> = ({ t, q, a, who }) => {
  const b = useBrand();
  const c = b.colors;
  const lt = t; // the question needs no entrance: it is readable from the slide's first frame
  const typing = lt >= 4 && lt < 20;
  const shown = a.slice(0, Math.max(0, Math.floor((lt - 20) * 1.4)));
  const caret = Math.floor(lt / 6) % 2 === 0 && shown.length < a.length;
  const avatar: React.CSSProperties = {
    flex: "none",
    width: 56,
    height: 56,
    borderRadius: 28,
    background: c.ink,
    color: c.accent,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 32,
  };
  return (
    <div style={{ ...col, display: "flex", flexDirection: "column", gap: 34 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16, paddingBottom: 22, borderBottom: "2px solid rgba(0,0,0,0.1)" }}>
        <span style={avatar}>✦</span>
        <span style={{ fontFamily: F.head, fontWeight: 700, fontSize: 40, color: c.ink }}>{who}</span>
      </div>
      <div style={{ alignSelf: "flex-end", maxWidth: "88%" }}>
        <div style={bubble(c.brand, c.paper, "40px 40px 10px 40px")}>{q}</div>
      </div>
      <div style={{ display: "flex", gap: 20, alignItems: "flex-start", maxWidth: "94%", opacity: lt >= 4 ? 1 : 0 }}>
        <span style={{ ...avatar, marginTop: 10 }}>✦</span>
        <div style={{ ...bubble("rgba(0,0,0,0.06)", c.ink, "40px 40px 40px 10px"), minHeight: 60 }}>
          {typing ? (
            <span style={{ letterSpacing: "0.2em", color: c.quiet ?? c.ink }}>{"•••".slice(0, 1 + (Math.floor(lt / 4) % 3))}</span>
          ) : (
            <>
              {shown}
              {caret && <span style={{ color: c.brand }}>▍</span>}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Code: a terminal card that types a snippet, with an optional headline above it
// ---------------------------------------------------------------------------
const Code: React.FC<{ t: number; code: string; lines: string[]; fg: string; em: string }> = ({ t, code, lines, fg, em }) => {
  const b = useBrand();
  const at = 4 + lines.length * 5;
  const shown = code.slice(0, Math.max(0, Math.floor((t - at - 4) * 2.4)));
  const size = lines.length ? fitSize(lines, 120, 420) : 0;
  return (
    <div style={{ ...col, display: "flex", flexDirection: "column", justifyContent: "center", gap: 44 }}>
      {lines.length > 0 && <Lines t={t} lines={lines} size={size} fg={fg} em={em} />}
      <Pop t={t} at={at} from={1.08} origin="50% 50%">
        <div style={{ background: "#0B0E14", borderRadius: 20, border: "2px solid rgba(255,255,255,0.14)", overflow: "hidden" }}>
          <div style={{ display: "flex", gap: 12, padding: "18px 22px", background: "rgba(255,255,255,0.06)" }}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((d) => (
              <span key={d} style={{ width: 20, height: 20, borderRadius: 10, background: d }} />
            ))}
          </div>
          <pre style={{ margin: 0, padding: "26px 30px", fontFamily: F.mono, fontSize: 34, lineHeight: 1.4, color: "#E6E9EF", whiteSpace: "pre-wrap", wordBreak: "break-all", minHeight: 200 }}>
            {shown}
            <span style={{ color: b.colors.accent }}>▍</span>
          </pre>
        </div>
      </Pop>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Outro: paper background, logo, name, tagline, CTA chip, url
// ---------------------------------------------------------------------------
const Outro: React.FC<{ at: number; reel: Reel }> = ({ at, reel }) => {
  const b = useBrand();
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const o = reel.outro;
  if (!o || f < at - 6) return null;
  const reveal = fade(f, at - 6, at + 8);
  const up = (d: number) => {
    const s = spring({ frame: f - at - d, fps, config: { damping: 18 } });
    return { opacity: s, transform: `translateY(${(1 - s) * 40}px)` };
  };
  const logoS = spring({ frame: f - at, fps, config: { damping: 12, stiffness: 160 } });
  const c = b.colors;
  return (
    <AbsoluteFill style={{ backgroundColor: c.paper, clipPath: `circle(${reveal * 150}% at 50% 45%)` }}>
      <div style={{ position: "absolute", top: 360, left: 0, right: 0, height: 600, display: "flex", justifyContent: "center", alignItems: "center" }}>
        {b.logoSeq ? (
          <Img src={staticFile(`${b.logoSeq.dir.replace(/\/$/, "")}/${pad(Math.max(1, Math.min(b.logoSeq.count, f - at + 1)))}.png`)} style={{ height: 600 }} />
        ) : (
          <div style={{ transform: `scale(${0.6 + 0.4 * logoS})`, opacity: logoS }}>
            <Logo height={360} onDark={false} />
          </div>
        )}
      </div>
      <div style={{ position: "absolute", top: 1040, left: 60, right: 60, textAlign: "center" }}>
        <div style={{ ...big(104, c.ink), ...up(10) }}>{b.name}</div>
        {o.tagline && (
          <div style={{ fontFamily: F.head, fontWeight: 700, fontSize: 58, letterSpacing: "-0.015em", color: c.ink, marginTop: 10, ...up(16) }}>
            <Rich text={o.tagline} em={c.brand} />
          </div>
        )}
        {o.cta && (
          <div style={{ marginTop: 56, ...up(24) }}>
            <span style={{ display: "inline-block", background: c.brand, color: c.paper, fontFamily: F.mono, fontWeight: 600, fontSize: 34, padding: "18px 32px", borderRadius: 8 }}>
              <Rich text={o.cta} em={c.accent} />
            </span>
          </div>
        )}
        {(o.url ?? b.url) && (
          <div style={{ marginTop: 28, fontFamily: F.mono, fontSize: 30, letterSpacing: "0.08em", color: c.quiet ?? c.ink, ...up(30) }}>{o.url ?? b.url}</div>
        )}
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// The composition
// ---------------------------------------------------------------------------
const StripLayer: React.FC<{ reel: Reel; slides: TimedSlide[]; outro: number }> = ({ reel, slides, outro }) => {
  const b = useBrand();
  const f = useCurrentFrame();
  if (f >= outro) return null;
  const cur = [...slides].reverse().find((s) => f >= s.at + 3) ?? slides[0];
  const onDark = theme(b, cur.bg ?? defaultBg(cur)).dark || !!cur.media;
  return <Strip series={reel.series} topic={reel.topic} onDark={onDark} />;
};

export const ReelComp: React.FC<ReelProps> = ({ reel, brand }) => {
  const tl = buildTimeline(reel);
  return (
    <BrandCtx.Provider value={brand}>
      <AbsoluteFill style={{ backgroundColor: brand.colors.paper }}>
        {tl.slides.map((s, i) => (
          <SlideView key={s.id} s={s} first={i === 0} />
        ))}
        <StripLayer reel={reel} slides={tl.slides} outro={tl.outro} />
        <Outro at={tl.outro} reel={reel} />
        {reel.music && (
          <Audio
            src={staticFile(reel.music)}
            volume={(f) => (reel.musicVolume ?? 0.5) * interpolate(f, [tl.end - 18, tl.end], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
          />
        )}
      </AbsoluteFill>
    </BrandCtx.Provider>
  );
};
