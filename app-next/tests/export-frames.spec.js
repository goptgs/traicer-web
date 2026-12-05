// Frame-accurate offline Export (PM, 4 Dec 2026): every source frame is
// decoded, drawn with the Traice and encoded once, at the source frame
// rate; the source's sound is copied through in sync.
const { test, expect } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");

test.describe.configure({ mode: "serial", timeout: 120000 });

const CLIPS = [
  // 120 fps with sound, B-frames (an edit list on the video) and AAC priming.
  { name: "frames-120-sound.mp4", rate: "120000/1001", fps: 120000 / 1001, frames: 150, sound: true },
  // 59.94 fps with sound, the Everglades rate.
  { name: "frames-5994-sound.mp4", rate: "60000/1001", fps: 60000 / 1001, frames: 120, sound: true },
  // 60 fps, no sound.
  { name: "frames-60-silent.mp4", rate: "60/1", fps: 60, frames: 90, sound: false },
  // 4K in, 1080p out. At 4K the decoder holds several frames before giving
  // any back; an Export that waited on its output stalled at 0% (Everglades).
  { name: "frames-4k-60.mp4", rate: "60/1", fps: 60, frames: 30, sound: false, width: 3840, height: 2160 },
  // A Clip trimmed in Photos: its edit list starts presenting the video
  // part-way in, so frames before the start are decoded but not shown.
  // An Export that kept their (negative) times failed at 1% (Jim's Mac).
  { name: "frames-5994-trimmed.mp4", rate: "60000/1001", fps: 60000 / 1001, frames: 150, sound: true, trim: 0.4 },
];

function sizeOf(clip) {
  return { width: clip.width || 1280, height: clip.height || 720 };
}

function build(clip) {
  const file = "test-clips/" + clip.name;
  const { width, height } = sizeOf(clip);
  const picture = width > 1280
    ? `testsrc2=s=${width}x${height}:r=${clip.rate}` // changes every frame, cheap at 4K
    : `color=c=0x2f5d2a:s=${width}x${height}:r=${clip.rate},format=yuv420p,noise=alls=12:allf=t`;
  const args = ["-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", picture];
  if (clip.sound) args.push("-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000");
  args.push("-frames:v", String(clip.frames), "-c:v", "libx264", "-preset", "veryfast", "-g", "12", "-bf", "2", "-pix_fmt", "yuv420p");
  if (clip.sound) args.push("-c:a", "aac", "-t", String(clip.frames / clip.fps));
  const made = clip.trim ? file.replace(".mp4", "-full.mp4") : file;
  args.push("-movflags", "+faststart", made);
  fs.mkdirSync("test-clips", { recursive: true });
  execFileSync("ffmpeg", args, { stdio: "inherit" });
  if (clip.trim) {
    // Stream copy from a time between key frames: ffmpeg keeps the
    // packets back to the key frame and writes an edit list.
    execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-ss", String(clip.trim), "-i", made,
      "-c", "copy", "-movflags", "+faststart", file], { stdio: "inherit" });
  }
  return file;
}

function probe(file) {
  return JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", file,
  ], { encoding: "utf8" }));
}

function videoPts(file) {
  return execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "v:0", "-show_entries", "frame=pts_time", "-of", "csv=p=0", file,
  ], { encoding: "utf8" }).trim().split(/\s+/).map(Number);
}

function frameHashes(file) {
  return execFileSync("ffmpeg", ["-v", "error", "-i", file, "-map", "0:v:0", "-f", "framemd5", "-"], { encoding: "utf8" })
    .split("\n").filter((line) => line && !line.startsWith("#")).map((line) => line.split(",").pop().trim());
}

async function exportClip(page, clip, file, decoder, hwEncoder) {
  await page.goto("/");
  expect(await page.evaluate(() => window.Exporter.supported()), "webcodecs-unsupported").toBe(true);
  const bytes = await page.evaluate(async ({ src, frames, rate, size, decoder, hwEncoder }) => {
    const [numerator, denominator] = rate.split("/").map(Number);
    const points = [];
    for (let frame = 10; frame <= frames - 5; frame += 1) {
      const t = (frame - 10) / (frames - 15);
      points.push({ frame, x: 0.3 + 0.4 * t, y: 0.7 - 0.5 * t + 0.4 * t * t });
    }
    const traicer = {
      clip: { src, name: "test", pictureSize: size, frameRate: { numerator, denominator }, frameCount: frames },
      flightFit: { startFrame: 10, endFrame: frames - 5, frameRate: { numerator, denominator }, points, params: {} },
      handOff: null,
    };
    const seen = [];
    const t0 = performance.now();
    const options = { onProgress: (p) => seen.push(p), decoder };
    if (hwEncoder) options.hwEncoder = hwEncoder;
    const blob = await window.Exporter.record(traicer, options);
    window.__exportSeconds = (performance.now() - t0) / 1000;
    if (seen[0] !== 0 || seen[seen.length - 1] !== 100) throw new Error("progress " + seen.join(","));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }, { src: "/" + file, frames: clip.frames, rate: clip.rate, size: sizeOf(clip), decoder, hwEncoder });
  const seconds = await page.evaluate(() => window.__exportSeconds);
  const out = file.replace(".mp4", (decoder ? "-" + decoder : "") + "-export.mp4");
  fs.writeFileSync(out, Buffer.from(bytes));
  return { out, seconds };
}

function verify(clip, file, out) {
    const source = probe(file);
    const made = probe(out);
    const sv = source.streams.find((s) => s.codec_type === "video");
    const mv = made.streams.find((s) => s.codec_type === "video");
    const tick = 1 / clip.fps;
    // At most 1080p, aspect kept.
    const scale = Math.min(1, 1920 / Math.max(sv.width, sv.height));
    expect(mv.width).toBe(Math.round(sv.width * scale / 2) * 2);
    expect(mv.height).toBe(Math.round(sv.height * scale / 2) * 2);
    // Frame count and duration.
    expect(Number(mv.nb_read_frames)).toBe(Number(sv.nb_read_frames));
    if (!clip.trim) expect(Number(mv.nb_read_frames)).toBe(clip.frames);
    const presented = Number(sv.nb_read_frames);
    expect(Math.abs(Number(mv.duration) - Number(sv.duration))).toBeLessThanOrEqual(tick + 1e-6);
    expect(Math.abs(Number(mv.start_time) - Number(sv.start_time))).toBeLessThanOrEqual(1e-3);
    // Uniform timing: every frame one frame interval after the last.
    const pts = videoPts(out);
    expect(pts.length).toBe(presented);
    for (let i = 1; i < pts.length; i += 1) {
      expect(Math.abs(pts[i] - pts[i - 1] - tick), `pts ${i}`).toBeLessThanOrEqual(2e-4);
    }
    // No frame dropped or repeated: the source changes every frame (moving
    // noise), so every exported frame differs from the one before.
    const hashes = frameHashes(out);
    for (let i = 1; i < hashes.length; i += 1) expect(hashes[i], `frame ${i + 1} repeats`).not.toBe(hashes[i - 1]);
    // Sound: present exactly when the source has it, starting and ending
    // with the source's to within one AAC frame.
    const sa = source.streams.find((s) => s.codec_type === "audio");
    const ma = made.streams.find((s) => s.codec_type === "audio");
    expect(Boolean(ma)).toBe(clip.sound);
    expect(Boolean(sa)).toBe(clip.sound);
    if (clip.sound) {
      const aacFrame = 1024 / 48000;
      expect(ma.codec_name).toBe("aac");
      expect(Number(ma.sample_rate)).toBe(Number(sa.sample_rate));
      expect(Math.abs(Number(ma.start_time) - Number(sa.start_time))).toBeLessThanOrEqual(aacFrame);
      expect(Math.abs(Number(ma.duration) - Number(sa.duration))).toBeLessThanOrEqual(aacFrame + 1e-6);
    }
    return presented;
}

for (const clip of CLIPS) {
  test(`T10-F ${clip.name}: every frame once, at the source rate, with the source's sound`, async ({ page }) => {
    const file = build(clip);
    const { out, seconds } = await exportClip(page, clip, file);
    const presented = verify(clip, file, out);
    console.log(`${clip.name}: ${presented} frames exported in ${seconds.toFixed(2)} s`);
  });
}

test("T10-F WebCodecs failing mid-Clip: the Export reads the frames from the video instead, every frame once", async ({ page }) => {
  // The decoder errors after a few frames, as a hardware decoder can.
  await page.addInitScript(() => {
    const Real = window.VideoDecoder;
    window.VideoDecoder = class extends Real {
      constructor(init) {
        let given = 0;
        super(init);
        this.__error = init.error;
        this.__given = () => (given += 1);
      }
      decode(chunk) {
        if (this.__given() === 8) {
          setTimeout(() => this.__error(new DOMException("Decoding error.", "EncodingError")), 0);
          return;
        }
        return super.decode(chunk);
      }
    };
    window.VideoDecoder.isConfigSupported = Real.isConfigSupported.bind(Real);
  });
  const clip = CLIPS.find((c) => c.name === "frames-5994-sound.mp4");
  const file = build(clip);
  const { out, seconds } = await exportClip(page, clip, file);
  verify(clip, file, out);
  console.log(`fallback ${clip.name}: ${clip.frames} frames from the video in ${seconds.toFixed(2)} s`);
});

for (const name of ["frames-5994-trimmed.mp4", "frames-120-sound.mp4"]) {
  test(`T10-F the video playback path alone (${name}): every frame once, in sync`, async ({ page }) => {
    const clip = CLIPS.find((c) => c.name === name);
    const file = build(clip);
    const { out, seconds } = await exportClip(page, clip, file, "element");
    const presented = verify(clip, file, out);
    const stats = await page.evaluate(() => window.Exporter.stats());
    expect(stats.path).toBe("element");
    console.log(`element ${name}: ${presented} frames in ${seconds.toFixed(2)} s, ${stats.seekReads} exact seeks, rate ${stats.playbackRate}`);
  });
}

test("T10-F a browser without WebCodecs gets a plain line, no file and no Token", async ({ page }) => {
  await page.addInitScript(() => { delete window.VideoEncoder; });
  await page.goto("/");
  const reason = await page.evaluate(() => window.Exporter.record({ clip: {} }).then(() => "made", (r) => r));
  expect(reason).toBe("webcodecs-unsupported");
});

// PM, 4 Dec 2026: Jim switched to another app during an Export. A hidden
// page gets timers at most once a second, no animation frames, no
// presented video frames, and its muted video is paused. The Export must
// still finish at full speed, every frame once.
function background() {
  let hidden = false;
  Object.defineProperty(Document.prototype, "hidden", { configurable: true, get: () => hidden });
  Object.defineProperty(Document.prototype, "visibilityState", { configurable: true, get: () => (hidden ? "hidden" : "visible") });
  const realTimeout = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...rest) => realTimeout(fn, hidden ? Math.max(1000, ms || 0) : ms, ...rest);
  const realRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (fn) => (hidden ? 0 : realRaf(fn));
  const realRvfc = HTMLVideoElement.prototype.requestVideoFrameCallback;
  HTMLVideoElement.prototype.requestVideoFrameCallback = function (fn) {
    return realRvfc.call(this, (...args) => { if (!hidden) fn(...args); });
  };
  const realPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (hidden && this.muted) return Promise.resolve();
    return realPlay.call(this);
  };
  window.__goHidden = () => {
    hidden = true;
    document.querySelectorAll("video").forEach((v) => { if (v.muted) v.pause(); });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  // The Exporter's own <video> is not in the document: pause it too.
  const realCreate = Document.prototype.createElement;
  const made = [];
  Document.prototype.createElement = function (name, ...rest) {
    const node = realCreate.call(this, name, ...rest);
    if (String(name).toLowerCase() === "video") made.push(node);
    return node;
  };
  const go = window.__goHidden;
  window.__goHidden = () => { made.forEach((v) => { if (v.muted) v.pause(); }); go(); };
}

test("T10-H a hidden page: the WebCodecs Export finishes at full speed, every frame once", async ({ page }) => {
  await page.addInitScript(background);
  await page.addInitScript(() => { window.addEventListener("DOMContentLoaded", () => window.__goHidden()); });
  const clip = CLIPS.find((c) => c.name === "frames-5994-sound.mp4");
  const file = build(clip);
  const { out, seconds } = await exportClip(page, clip, file);
  verify(clip, file, out);
  const stats = await page.evaluate(() => window.Exporter.stats());
  expect(stats.path).toBe("webcodecs");
  expect(stats.hiddenMs).toBeGreaterThan(0);
  // Visible, this takes about a second on the box; paced by timers it
  // would take 20 s or more at one wake-up a second.
  expect(seconds).toBeLessThan(10);
  console.log(`hidden webcodecs: ${clip.frames} frames in ${seconds.toFixed(2)} s`);
});

test("T10-H the video playback path going hidden mid-Export reads the rest by seeks, every frame once", async ({ page }) => {
  await page.addInitScript(background);
  const clip = CLIPS.find((c) => c.name === "frames-5994-sound.mp4");
  const file = build(clip);
  const hide = page.waitForFunction(() => window.Exporter && window.Exporter.stats() && window.Exporter.stats().seekReads >= 1, null, { polling: 20 })
    .then(() => page.evaluate(() => window.__goHidden()));
  const [{ out, seconds }] = await Promise.all([exportClip(page, clip, file, "element"), hide]);
  verify(clip, file, out);
  const stats = await page.evaluate(() => window.Exporter.stats());
  expect(stats.path).toBe("element");
  expect(stats.hiddenMs).toBeGreaterThan(0);
  expect(stats.seekReads).toBeGreaterThan(1);
  expect(seconds).toBeLessThan(60);
  console.log(`hidden element: ${clip.frames} frames in ${seconds.toFixed(2)} s, ${stats.seekReads} seeks`);
});

// PM, 5 Dec 2026: under screen recording a Mac's hardware encoder keeps
// going at 2-3 fps. The Export measures the encoder's rate and changes to
// the software encoder on WebCodecs; it never takes the <video> path for
// this, and every frame is in the file once.
test("T10-E a throttled hardware encoder: the Export changes to the software encoder, every frame once, no element path", async ({ page }) => {
  const clip = CLIPS.find((c) => c.name === "frames-5994-sound.mp4");
  const file = build(clip);
  const { out, seconds } = await exportClip(page, clip, file, undefined, "slow");
  const stats = await page.evaluate(() => {
    const s = window.Exporter.stats();
    return { path: s.path, fallbackReason: s.fallbackReason, switches: s.encoderSwitches, encoder: s.encoder, line: s.line };
  });
  console.log(stats.line);
  expect(stats.path).toBe("webcodecs");
  expect(stats.fallbackReason).toBeNull();
  expect(stats.switches.length).toBe(1);
  expect(stats.switches[0]).toMatch(/-> prefer-software .* at \d+\.\d s \(frame \d+ of 120, \d+\.\d fps, Clip 59\.94 fps\), from frame 1/);
  expect(stats.encoder).toMatch(/prefer-software/);
  expect(stats.line).toMatch(/encoder switches \[.*prefer-software/);
  verify(clip, file, out);
  console.log(`throttled encoder ${clip.name}: ${clip.frames} frames in ${seconds.toFixed(2)} s`);
});

// PM, 5 Dec 2026: the player counts the frames the Clip presents (inside
// its edit list), as the Exporter does, not the samples in the file.
test("T02a-F the trimmed Clip: the player's frame count is the presented frames, as the Exporter's", async ({ page }) => {
  const clip = CLIPS.find((c) => c.name === "frames-5994-trimmed.mp4");
  const file = build(clip);
  await page.goto("/");
  const counted = await page.evaluate(async (src) => {
    const buffer = new Uint8Array(await (await fetch(src)).arrayBuffer());
    const timing = await window.ClipIntake.readTiming((offset, length) => Promise.resolve(buffer.subarray(offset, offset + length)), buffer.length);
    return { frameCount: timing.frameCount, sampleCount: timing.sampleCount };
  }, "/" + file);
  const ffprobeCount = Number(probe(file).streams.find((s) => s.codec_type === "video").nb_read_frames);
  expect(counted.sampleCount).toBeGreaterThan(ffprobeCount);
  expect(counted.frameCount).toBe(ffprobeCount);
  const { out } = await exportClip(page, { ...clip, frames: counted.frameCount }, file);
  expect(verify(clip, file, out)).toBe(counted.frameCount);
});
