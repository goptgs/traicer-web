const { test, expect } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");

// The Frame Reader decodes a constant-rate Clip in order (WebCodecs) and
// paints the same pixels the hidden <video> paints when it is sought there.
// A Clip that is not constant rate is read from the <video>, as before.

const CFR = "test-clips/reader-cfr.mp4";
const SMALL = "test-clips/reader-small.mp4";
const VFR = "test-clips/reader-vfr.mp4";
const BT709 = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"];

function build() {
  fs.mkdirSync("test-clips", { recursive: true });
  // 60 fps, a key frame every 12 frames, a moving picture so every frame
  // differs; its colour space stated, as a camera's Clip states it.
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", "testsrc2=s=1280x720:r=60,format=yuv420p",
    "-frames:v", "120", "-c:v", "libx264", "-g", "12", "-bf", "0", "-pix_fmt", "yuv420p", ...BT709,
    "-movflags", "+faststart", CFR], { stdio: "inherit" });
  // A small picture: this Chrome paints a 640 x 360 frame in slightly
  // different colours from a decoded frame than from the <video>.
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", "testsrc2=s=640x360:r=60,format=yuv420p",
    "-frames:v", "120", "-c:v", "libx264", "-g", "12", "-bf", "0", "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", SMALL], { stdio: "inherit" });
  // Variable rate: every other frame is held twice as long.
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", "testsrc2=s=1280x720:r=60,format=yuv420p",
    "-vf", "setpts='if(mod(N,2),N*1.5,N*1.5-0.5)/60/TB'",
    "-frames:v", "60", "-fps_mode", "vfr", "-c:v", "libx264", "-g", "12", "-bf", "0", "-pix_fmt", "yuv420p", ...BT709, VFR], { stdio: "inherit" });
}

test.describe.configure({ mode: "serial", timeout: 120000 });
test.beforeAll(build);

function probe(clipPath) {
  const text = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-count_frames",
    "-show_entries", "stream=width,height,r_frame_rate,nb_read_frames", "-of", "json", clipPath]).toString();
  const stream = JSON.parse(text).streams[0];
  const rate = stream.r_frame_rate.split("/").map(Number);
  return { frameRate: { numerator: rate[0], denominator: rate[1] }, frameCount: Number(stream.nb_read_frames),
    pictureSize: { width: stream.width, height: stream.height } };
}

async function compare(page, clipPath, frameCount, frames) {
  await page.goto("/");
  const facts = probe(clipPath);
  return page.evaluate(async ({ clipPath, facts, frames }) => {
    const blob = await (await window.fetch("/" + clipPath)).blob();
    const src = URL.createObjectURL(blob);
    const clip = { src, frameRate: facts.frameRate, frameCount: facts.frameCount, pictureSize: facts.pictureSize };
    const decoded = await window.FrameReader.open(clip);
    const video = await window.FrameReader.open(clip, { via: "video" });
    const out = { decoded: [], frames: [] };
    for (const frame of frames) {
      const a = await decoded.read(frame);
      const da = a.rect(0, 0, a.width, a.height).data;
      const b = await video.read(frame);
      const db = b.rect(0, 0, b.width, b.height).data;
      let differ = da.length === db.length ? 0 : -1;
      if (differ === 0) for (let i = 0; i < da.length; i += 1) if (da[i] !== db[i]) differ += 1;
      out.frames.push({ frame, got: a.frame, width: a.width, height: a.height, differ });
    }
    out.decoded = decoded.decoded ? decoded.decoded() : false;
    out.problem = decoded.problem ? decoded.problem() : "no decoded reader";
    decoded.close();
    video.close();
    URL.revokeObjectURL(src);
    return out;
  }, { clipPath, facts, frames });
}

test("a constant-rate Clip is decoded in order, and every frame is the <video>'s, forwards and backwards", async ({ page }) => {
  // Backwards inside one group of pictures and across, then on in order.
  const frames = [30, 29, 28, 25, 13, 12, 1, 31, 32, 33, 34, 47, 48, 49, 60, 100, 120];
  const out = await compare(page, CFR, 120, frames);
  expect(out.problem).toBeNull();
  expect(out.decoded).toBe(true);
  out.frames.forEach((item) => {
    expect(item.got, "frame " + item.frame).toBe(item.frame);
    expect([item.width, item.height]).toEqual([1280, 720]);
    expect(item.differ, "frame " + item.frame).toBe(0);
  });
});

test("a Clip that is not constant rate is read from the <video>", async ({ page }) => {
  const out = await compare(page, VFR, 60, [10, 11, 20]);
  expect(out.decoded).toBe(false);
  out.frames.forEach((item) => expect(item.differ).toBe(0));
});

// The first frame decoded is checked against the <video>'s: when they are
// not the same pixels, every frame comes from the <video>.
test("a Clip whose first frame is not painted the same both ways is read from the <video>", async ({ page }) => {
  const out = await compare(page, SMALL, 120, [30, 29, 31, 60]);
  console.log("640 x 360: decoded", out.decoded, out.problem);
  if (!out.decoded) expect(out.problem).toBe("not painted the same");
  out.frames.forEach((item) => {
    expect(item.got).toBe(item.frame);
    expect(item.differ, "frame " + item.frame).toBe(0);
  });
});

// The Clips the other specs use: whichever way each is read, the frames
// are the <video>'s; a fragmented .mp4 and a WebM always go to the <video>.
const OTHERS = [
  { clip: "test-clips/frames-5994-trimmed.mp4" },
  { clip: "test-clips/moov-end-audio-first.mp4" },
  { clip: "test-clips/h264.mov" },
  { clip: "test-clips/portrait.mp4" },
  { clip: "test-clips/frames-4k-60.mp4" },
  { clip: "test-clips/h1s2.mp4", decoded: true },
  { clip: "test-clips/fragmented.mp4", decoded: false },
  { clip: "test-clips/c1382.webm", decoded: false },
];
for (const item of OTHERS) {
  test("the same pixels both ways: " + item.clip.replace("test-clips/", ""), async ({ page }) => {
    const count = probe(item.clip).frameCount;
    const mid = Math.max(1, Math.round(count / 2));
    const frames = [mid, mid - 1, mid - 7, 1, mid + 1, mid + 2, count].filter((f) => f >= 1 && f <= count);
    const out = await compare(page, item.clip, count, frames);
    if (item.decoded !== undefined) expect(out.decoded, String(out.problem)).toBe(item.decoded);
    console.log(item.clip, "decoded", out.decoded, out.problem);
    out.frames.forEach((got) => {
      expect(got.got, "frame " + got.frame).toBe(got.frame);
      expect(got.differ, "frame " + got.frame).toBe(0);
    });
  });
}
