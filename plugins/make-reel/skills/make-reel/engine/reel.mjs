#!/usr/bin/env node
// make-reel CLI. Run from anywhere:
//   node <skill>/engine/reel.mjs check  <project>/reels/<id>.json   lint script + timing table (fast, no render)
//   node <skill>/engine/reel.mjs stills <project>/reels/<id>.json   one PNG per slide + contact sheet
//   node <skill>/engine/reel.mjs render <project>/reels/<id>.json   MP4 (1080x1920, h264) + loudness normalise
//   node <skill>/engine/reel.mjs studio <project>/reels/<id>.json   live preview in the browser
// Layout it expects in the project:  reels/brand.json, reels/assets/ (logo, music, media), reels/<id>.json, reels/out/
import { spawnSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ENGINE = path.dirname(fileURLToPath(import.meta.url));
const [maj, min] = process.versions.node.split(".").map(Number);
if (maj < 22 || (maj === 22 && min < 18)) {
  console.error(`✗ Node ${process.versions.node} is too old: make-reel needs Node 22.18+ (it loads TypeScript directly).`);
  process.exit(1);
}
const { buildTimeline, theme, contrast, visibleText, plain, FPS } = await import(pathToFileURL(path.join(ENGINE, "src", "timing.ts")).href);

const die = (m) => {
  console.error(`✗ ${m}`);
  process.exit(1);
};
const [cmd, reelArg] = process.argv.slice(2);
if (!cmd || !reelArg) die("usage: node reel.mjs <check|stills|render|studio> <path/to/reels/<id>.json>");

// ---------------------------------------------------------------------------
// Load reel + brand
// ---------------------------------------------------------------------------
const reelPath = path.resolve(reelArg);
if (!fs.existsSync(reelPath)) die(`no such file: ${reelPath}`);
let root = path.dirname(reelPath);
for (let i = 0; i < 3 && !fs.existsSync(path.join(root, "brand.json")); i++) root = path.dirname(root);
if (!fs.existsSync(path.join(root, "brand.json"))) die(`no brand.json next to ${reelArg} (or in a parent folder up to 3 levels)`);
const readJson = (p) => {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch (e) {
    die(`${p} is not valid JSON: ${e.message}`);
  }
};
const reel = readJson(reelPath);
const brand = readJson(path.join(root, "brand.json"));
const ASSETS = path.join(root, "assets");
const OUT = path.join(root, "out");
reel.id ??= path.basename(reelPath, ".json");

// ---------------------------------------------------------------------------
// check: errors stop the run, warnings are printed for the agent to fix or justify
// ---------------------------------------------------------------------------
const KINDS = ["lines", "punch", "step", "chip", "chat", "code"];
const TOKENS = ["paper", "ink", "dark", "brand", "accent", "alert"];

function check() {
  const errors = [];
  const warns = [];
  for (const k of TOKENS) if (!/^#[0-9a-f]{3,8}$/i.test(brand.colors?.[k] ?? "")) errors.push(`brand.colors.${k} missing or not a hex colour`);
  if (!brand.name) errors.push("brand.name missing");
  if (!brand.fonts?.head || !brand.fonts?.mono) errors.push("brand.fonts.head and brand.fonts.mono are required");
  if (!Array.isArray(reel.slides) || reel.slides.length === 0) errors.push("reel.slides is empty");
  const asset = (p, what) => p && !fs.existsSync(path.join(ASSETS, p)) && errors.push(`${what}: reels/assets/${p} not found`);
  asset(brand.logo, "brand.logo");
  asset(brand.logoOnDark, "brand.logoOnDark");
  if (brand.logoSeq) asset(`${brand.logoSeq.dir.replace(/\/$/, "")}/0001.png`, "brand.logoSeq");
  asset(reel.music, "reel.music");
  if (errors.length) return { errors, warns };

  const required = { lines: ["lines"], punch: ["text"], step: ["n", "lines"], chip: ["chip", "lines"], chat: ["question", "answer"], code: ["code"] };
  reel.slides.forEach((s, i) => {
    const at = `slide ${i + 1}${s.id ? ` (${s.id})` : ""}`;
    if (!KINDS.includes(s.kind)) return errors.push(`${at}: unknown kind "${s.kind}" (use ${KINDS.join(", ")})`);
    for (const f of required[s.kind]) if (s[f] === undefined) errors.push(`${at}: kind "${s.kind}" needs "${f}"`);
    if (s.bg && !TOKENS.includes(s.bg) && !/^#[0-9a-f]{3,8}$/i.test(s.bg)) errors.push(`${at}: bg "${s.bg}" is not a token (${TOKENS.join(", ")}) or hex`);
    const m = s.media;
    if (m) {
      if (m.image) asset(m.image, `${at} media.image`);
      else if (m.video) asset(m.video, `${at} media.video`);
      else if (m.seq) asset(`${m.seq.replace(/\/$/, "")}/0001.png`, `${at} media.seq`);
      else errors.push(`${at}: media needs image, video or seq`);
    }
  });
  if (errors.length) return { errors, warns };

  const tl = buildTimeline(reel);
  const rows = [];
  tl.slides.forEach((s, i) => {
    const at = `slide ${i + 1} (${s.id})`;
    const lines = s.kind === "punch" ? [s.text] : (s.lines ?? []);
    lines.forEach((l) => {
      const words = plain(l).trim().split(/\s+/).length;
      if (words > 5) warns.push(`${at}: line "${plain(l)}" has ${words} words; keep lines to 1-5 words`);
    });
    if (lines.length > 3) warns.push(`${at}: ${lines.length} lines; max 3 per slide, split it into two slides`);
    const secs = (s.until - s.at) / FPS;
    const text = visibleText(s);
    const cps = s.kind === "chat" || s.kind === "code" ? 0 : text.length / secs;
    if (cps > 25) warns.push(`${at}: ${cps.toFixed(0)} chars/sec is too fast to read; cut words or raise "frames"`);
    rows.push([String(i + 1).padStart(2), s.id.padEnd(10), s.kind.padEnd(6), (s.at / FPS).toFixed(2).padStart(6), secs.toFixed(2).padStart(5), cps ? cps.toFixed(0).padStart(3) : "  -", text.slice(0, 60)]);
  });

  const first = tl.slides[0];
  const hookWords = visibleText(first).split(/\s+/).length;
  if (first.kind !== "chat" && hookWords > 10) warns.push(`slide 1 is the hook but has ${hookWords} words; a hook should land in under ~8 words`);
  if (first.kind === "code" && !(first.lines ?? []).length) warns.push("slide 1 is code with no headline: the hook must be readable words, not a snippet");
  const total = tl.end / FPS;
  if (total < 8 || total > 35) warns.push(`total length ${total.toFixed(1)}s; aim for 12-30s`);
  const last = tl.slides[tl.slides.length - 1];
  if (last.kind !== "chip" && !reel.outro?.cta) warns.push("no call to action: end on a chip slide (e.g. \"➤ SEND THIS\") or set outro.cta");
  if (!reel.outro) warns.push("no outro: the brand never appears big; add \"outro\": {}");
  if (!reel.music) warns.push("no music: the reel will be silent (fine if you'll add a trending sound in the app)");

  const ids = new Set();
  for (const s of tl.slides) ids.has(s.id) ? errors.push(`duplicate slide id "${s.id}"`) : ids.add(s.id);

  // contrast: text on every background used; *emphasis* only where a slide actually uses it
  const bgOf = (s) => s.bg ?? { punch: "alert", chip: "ink", code: "dark" }[s.kind] ?? "paper";
  const hasEm = (s) => [s.text, s.chip, ...(s.lines ?? [])].some((x) => typeof x === "string" && /\*[^*]+\*/.test(x));
  const seen = new Set();
  for (const s of tl.slides) {
    const bg = bgOf(s);
    const th = theme(brand, bg);
    const fgC = contrast(th.fg, th.bg);
    if (!seen.has(bg) && fgC < 3) warns.push(`bg "${bg}": text contrast ${fgC.toFixed(1)}:1 (< 3:1); use another bg, or pick a darker/lighter shade of the brand colour`);
    seen.add(bg);
    const emC = contrast(th.em, th.bg);
    if (hasEm(s) && emC < 3) warns.push(`${s.id}: *emphasis* on "${bg}" is ${emC.toFixed(1)}:1 (< 3:1); drop the *…*, move it to another bg, or set brand.emphasis.${bg}`);
  }
  const c = brand.colors;
  if (reel.outro?.cta?.includes("*") && contrast(c.accent, c.brand) < 3)
    warns.push(`outro.cta: *emphasis* renders accent on brand (${contrast(c.accent, c.brand).toFixed(1)}:1); remove the *…*`);
  if (reel.outro?.tagline?.includes("*") && contrast(c.brand, c.paper) < 3)
    warns.push(`outro.tagline: *emphasis* renders brand on paper (${contrast(c.brand, c.paper).toFixed(1)}:1); remove the *…*`);
  return { errors, warns, tl, rows, total };
}

function runCheck(print = true) {
  const r = check();
  if (r.errors.length) {
    r.errors.forEach((e) => console.error(`✗ ${e}`));
    process.exit(1);
  }
  if (print) {
    console.log(` #  id         kind    start   secs cps  text`);
    r.rows.forEach((row) => console.log(row.join(" ")));
    console.log(`outro at ${(r.tl.outro / FPS).toFixed(2)}s · total ${r.total.toFixed(1)}s (${r.tl.end} frames @${FPS}fps)`);
    r.warns.forEach((w) => console.log(`! ${w}`));
    if (!r.warns.length) console.log("✓ no warnings");
  }
  return r;
}

// ---------------------------------------------------------------------------
// fonts: write src/fonts.generated.ts for this brand (Google Font name or a font file in assets)
// ---------------------------------------------------------------------------
async function writeFonts() {
  const gf = await import(pathToFileURL(path.join(ENGINE, "node_modules", "@remotion", "google-fonts", "dist", "esm", "index.mjs")).href);
  const all = gf.getAvailableFonts();
  const isFile = (f) => /\.(woff2?|ttf|otf)$/i.test(f);
  const out = ['// GENERATED by reel.mjs from brand.json before every bundle. Edits are overwritten.'];
  const tail = [];
  const ready = []; // promises that resolve once each face is in document.fonts (text fitting waits on them)
  const pick = (want, have) => {
    const ok = want.filter((w) => have.includes(w));
    return ok.length ? ok : [have[have.length - 1]];
  };
  for (const [role, want, italic] of [
    ["head", ["400", "700", "900"], ["700", "900"]],
    ["mono", ["400", "500", "600"], null],
  ]) {
    const name = brand.fonts[role];
    const V = role.toUpperCase();
    if (isFile(name)) {
      if (!fs.existsSync(path.join(ASSETS, name))) die(`brand.fonts.${role}: reels/assets/${name} not found`);
      const fam = `brand-${role}`;
      out.push(
        'import { continueRender, delayRender, staticFile } from "remotion";',
        `const ${role}H = delayRender("font ${role}");`,
        `const ${role}Ready = new FontFace(${JSON.stringify(fam)}, \`url(\${staticFile(${JSON.stringify(name)})})\`, { weight: "100 900" }).load()`,
        `  .then((f) => { document.fonts.add(f); }).catch((e) => console.error(e)).finally(() => continueRender(${role}H));`,
      );
      ready.push(`${role}Ready`);
      tail.push(`export const FONT_${V} = ${JSON.stringify(fam)};`);
      continue;
    }
    const entry = all.find((f) => f.fontFamily.toLowerCase() === name.toLowerCase());
    if (!entry) die(`brand.fonts.${role} "${name}" is not a Google Font. Use the exact Google Fonts family name, or put the font file in reels/assets and give its path.`);
    const mod = await import(pathToFileURL(path.join(ENGINE, "node_modules", "@remotion", "google-fonts", "dist", "esm", `${entry.importName}.mjs`)).href);
    const info = mod.getInfo();
    const subsets = info.subsets.includes("latin") ? ["latin"] : [info.subsets[0]];
    const normal = pick(want, Object.keys(info.fonts.normal ?? {}));
    out.push(`import { loadFont as load${V} } from "@remotion/google-fonts/${entry.importName}";`);
    tail.push(`const ${role} = load${V}("normal", { weights: ${JSON.stringify(normal)}, subsets: ${JSON.stringify(subsets)} });`);
    ready.push(`${role}.waitUntilDone()`);
    if (italic && info.fonts.italic) {
      tail.push(`const ${role}Italic = load${V}("italic", { weights: ${JSON.stringify(pick(italic, Object.keys(info.fonts.italic)))}, subsets: ${JSON.stringify(subsets)} });`);
      ready.push(`${role}Italic.waitUntilDone()`);
    }
    tail.push(`export const FONT_${V} = ${role}.fontFamily;`);
  }
  tail.push(`export const FONTS_READY: Promise<unknown> = Promise.all([${ready.join(", ")}]);`);
  const src = [...new Set(out)].join("\n") + "\n\n" + tail.join("\n") + "\n";
  fs.writeFileSync(path.join(ENGINE, "src", "fonts.generated.ts"), src);
}

// ---------------------------------------------------------------------------
// bundle once, then render stills or the video with the Node API
// ---------------------------------------------------------------------------
function ensureDeps() {
  if (fs.existsSync(path.join(ENGINE, "node_modules", "@remotion", "renderer"))) return;
  console.log("installing the render engine once (npm install in the skill folder)…");
  const r = spawnSync("npm", ["install", "--no-audit", "--no-fund"], { cwd: ENGINE, stdio: "inherit", shell: true });
  if (r.status !== 0) die("npm install failed in " + ENGINE);
}

async function prepare() {
  ensureDeps();
  await writeFonts();
  fs.mkdirSync(ASSETS, { recursive: true });
  const { bundle } = await import("@remotion/bundler");
  const { selectComposition } = await import("@remotion/renderer");
  process.stdout.write("bundling… ");
  const serveUrl = await bundle({ entryPoint: path.join(ENGINE, "src", "index.ts"), publicDir: ASSETS });
  console.log("done");
  const inputProps = { reel, brand };
  const composition = await selectComposition({ serveUrl, id: "Reel", inputProps });
  return { serveUrl, composition, inputProps };
}

async function stills() {
  const { tl } = runCheck(false);
  const { serveUrl, composition, inputProps } = await prepare();
  const { renderStill } = await import("@remotion/renderer");
  const dir = path.join(OUT, reel.id, "stills");
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  // each slide once its animation has settled, then the outro
  const frames = tl.slides.map((s) => ({ name: s.id, frame: Math.min(s.until - 2, tl.outro - 8) })); // outro wipe starts 6f early
  if (tl.end > tl.outro) frames.push({ name: "outro", frame: tl.end - 4 });
  let n = 0;
  for (const { name, frame } of frames) {
    const file = path.join(dir, `${String(++n).padStart(2, "0")}-${name}.png`);
    await renderStill({ serveUrl, composition, inputProps, frame, output: file, onBrowserLog: process.env.REEL_DEBUG ? (l) => console.log('   [browser]', l.text) : undefined });
    console.log(`  ${path.relative(process.cwd(), file)}  (frame ${frame})`);
  }
  // contact sheet: everything on one image for quick review
  const seqDir = path.join(dir, "_seq");
  fs.mkdirSync(seqDir);
  fs.readdirSync(dir)
    .filter((f) => f.endsWith(".png"))
    .sort()
    .forEach((f, i) => fs.copyFileSync(path.join(dir, f), path.join(seqDir, `${String(i + 1).padStart(3, "0")}.png`)));
  const cols = 4;
  const rowsN = Math.ceil(frames.length / cols);
  const sheet = path.join(OUT, reel.id, "contact-sheet.png");
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(seqDir, "%03d.png"), "-vf", `drawbox=x=90:y=330:w=880:h=990:color=red@0.6:t=4,scale=360:640,tile=${cols}x${rowsN}:padding=8:color=gray`, "-frames:v", "1", sheet]);
  fs.rmSync(seqDir, { recursive: true, force: true });
  console.log(r.status === 0 ? `contact sheet: ${sheet}` : "(ffmpeg not found: no contact sheet, open the stills instead)");
}

async function render() {
  runCheck(true);
  const { serveUrl, composition, inputProps } = await prepare();
  const { renderMedia } = await import("@remotion/renderer");
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `${reel.id}.mp4`);
  let last = -1;
  await renderMedia({
    serveUrl,
    composition,
    inputProps,
    codec: "h264",
    crf: 18,
    enforceAudioTrack: true, // silent AAC track when there's no music: some apps reject video-only uploads
    imageFormat: "jpeg",
    jpegQuality: 95,
    outputLocation: file,
    onProgress: ({ progress }) => {
      const p = Math.floor(progress * 10);
      if (p !== last) process.stdout.write(`${p * 10}% `), (last = p);
    },
  });
  console.log(`\nrendered ${file}`);
  if (reel.music) {
    // social platforms play back around -14 LUFS: normalise so the reel isn't quieter/louder than the feed
    const tmp = file.replace(/\.mp4$/, ".tmp.mp4");
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-c:v", "copy", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "256k", tmp]);
    if (r.status === 0) fs.renameSync(tmp, file), console.log("loudness normalised to -14 LUFS");
    else console.log("! ffmpeg not available: skipped loudness normalisation");
  }
}

async function studio() {
  runCheck(true);
  ensureDeps();
  await writeFonts();
  const props = path.join(ENGINE, ".studio-props.json");
  fs.writeFileSync(props, JSON.stringify({ reel, brand }));
  spawn("npx", ["remotion", "studio", "src/index.ts", `--props=${props}`, `--public-dir=${ASSETS}`], { cwd: ENGINE, stdio: "inherit", shell: true });
}

const cmds = { check: () => runCheck(true), stills, render, studio };
if (!cmds[cmd]) die(`unknown command "${cmd}" (check, stills, render, studio)`);
await cmds[cmd]();
