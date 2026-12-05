const { test, expect } = require("@playwright/test");
// Chrome's save dialog cannot be answered in a headless run: these specs
// take the download path, as browsers without showSaveFilePicker do.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
});
const { execFileSync, spawnSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const { openWithClip, isLocalRequest } = require("./helpers/clip");
const drive = require("../tools/lib/drive");

const ARC = "test-clips/ball-arc.mp4";
const NAMED = "test-clips/2026.09.26 Test Hole 1 Shot 1 CLIP.mp4";
const PORTRAIT = "test-clips/portrait-ball.mp4";
const LANDSCAPE = { width: 1280, height: 720 };
const PORTRAIT_SIZE = { width: 360, height: 640 };
const USES = "Uses 1 Token";
const UNCHANGED = "Unchanged: uses no Token";
const FILENAME = "2026.09.26 Test Hole 1 Shot 1 TrAIcer v1.mp4";

test.describe.configure({ mode: "serial", timeout: 180000 });

let namedSha = "";

function buildArc() {
  fs.mkdirSync("test-clips", { recursive: true });
  execFileSync("ffmpeg", [
    "-y", "-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", "color=c=0x2f5d2a:s=1280x720:r=60,format=yuv420p,noise=alls=10:allf=t,drawbox=x=420:y=420:w=40:h=70:color=white@1:t=fill",
    "-f", "lavfi", "-i", "color=c=white:s=10x10:r=60,format=yuva420p,geq=lum=235:cb=128:cr=128:a='if(lte(hypot(X-4.5\\,Y-4.5)\\,4.6)\\,255\\,0)'",
    "-f", "lavfi", "-i", "color=c=0x202020:s=60x14:r=60,format=yuva420p",
    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
    "-filter_complex", "[0][2]overlay=x='300+(n-18)*14':y=512:enable='between(n,18,40)':eval=frame[a];[a][1]overlay=eval=frame:enable='lt(n,121)':x='480+120*max(0,(n-31)/60)-8*pow(max(0,(n-31)/60),2)-5':y='520-300*max(0,(n-31)/60)+75*pow(max(0,(n-31)/60),2)-5'[v]",
    "-map", "[v]", "-map", "3:a",
    "-frames:v", "240", "-t", "4",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-g", "30",
    "-c:a", "aac", "-shortest", "-movflags", "+faststart",
    ARC,
  ], { stdio: "inherit" });
  fs.copyFileSync(ARC, NAMED);
}

function buildPortrait() {
  execFileSync("ffmpeg", [
    "-y", "-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", "color=c=0x2f5d2a:s=360x640:r=60,format=yuv420p,noise=alls=10:allf=t",
    "-f", "lavfi", "-i", "color=c=white:s=6x6:r=60,format=yuva420p,geq=lum=235:cb=128:cr=128:a='if(lte(hypot(X-2.5\\,Y-2.5)\\,2.8)\\,255\\,0)'",
    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
    "-filter_complex", "[0][1]overlay=eval=frame:enable='lt(n,91)':x='180+30*max(0,(n-30)/60)-2*pow(max(0,(n-30)/60),2)-3':y='400-200*max(0,(n-30)/60)+70*pow(max(0,(n-30)/60),2)-3'[v]",
    "-map", "[v]", "-map", "2:a",
    "-frames:v", "180", "-t", "3",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-g", "30",
    "-c:a", "aac", "-shortest", "-movflags", "+faststart",
    PORTRAIT,
  ], { stdio: "inherit" });
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function probe(file) {
  return JSON.parse(execFileSync("ffprobe", [
    "-v", "error",
    "-count_frames",
    "-show_format",
    "-show_streams",
    "-of", "json",
    file,
  ], { encoding: "utf8" }));
}

function framePng(file, seconds, dest) {
  execFileSync("ffmpeg", [
    "-y", "-hide_banner", "-loglevel", "error",
    "-i", file,
    "-ss", String(seconds),
    "-frames:v", "1",
    dest,
  ], { stdio: "inherit" });
}

function pixel(png, x, y) {
  const row = spawnSync("python3", ["-c", `
from PIL import Image
im = Image.open(${JSON.stringify(png)}).convert("RGB")
x = min(max(0, ${x}), im.size[0] - 1)
y = min(max(0, ${y}), im.size[1] - 1)
print("%d %d %d" % im.getpixel((x, y)))
`], { encoding: "utf8" });
  expect(row.status, row.stderr).toBe(0);
  return row.stdout.trim().split(" ").map(Number);
}

// Flow v2 look (ruling 58): the Traice is warm, red-orange to yellow.
// The warmest pixel within 3 px: the Traice thins toward the landing, so
// the exact end pixel is anti-aliased into the picture.
function pixelNear(png, x, y) {
  const row = spawnSync("python3", ["-c", `
from PIL import Image
im = Image.open(${JSON.stringify(png)}).convert("RGB")
best = None
for dy in range(-3, 4):
    for dx in range(-3, 4):
        px = min(max(0, ${x} + dx), im.size[0] - 1)
        py = min(max(0, ${y} + dy), im.size[1] - 1)
        p = im.getpixel((px, py))
        if best is None or p[0] - p[2] > best[0] - best[2]:
            best = p
print("%d %d %d" % best)
`], { encoding: "utf8" });
  expect(row.status, row.stderr).toBe(0);
  return row.stdout.trim().split(" ").map(Number);
}

function traiceColour(channels) {
  return channels[0] > 190 && channels[0] > channels[2] + 60;
}

function ratioWithin(width, height, expected) {
  const ratio = width / height;
  expect(Math.abs(ratio - expected) / expected).toBeLessThanOrEqual(0.005);
}

test.beforeAll(() => {
  fs.mkdirSync("proof/t10", { recursive: true });
  buildArc();
  buildPortrait();
  namedSha = sha256(NAMED);
});

async function ready(page) {
  await page.waitForFunction(() => window.__renderer().state === "ready", null, { timeout: 60000 });
}

async function markLandscape(page) {
  await openWithClip(page, NAMED);
  await drive.placeMarks(page, {
    ibp: drive.appPoint(480, 520, LANDSCAPE),
    ll: drive.appPoint(768, 295, LANDSCAPE),
    it: 31,
    hang: 3,
    frameCount: 240,
  });
}

async function markPortrait(page) {
  await openWithClip(page, PORTRAIT);
  await drive.placeMarks(page, {
    ibp: drive.appPoint(180, 400, PORTRAIT_SIZE),
    ll: drive.appPoint(232, 280, PORTRAIT_SIZE),
    it: 31,
    hang: 2,
    frameCount: 180,
  });
}

function watchConsole(page) {
  const logs = [];
  page.on("console", (message) => logs.push(message.type() + " " + message.text()));
  page.on("pageerror", (error) => logs.push("pageerror " + error.message));
  return logs;
}

test("T10-A balance starts at 10, and the helper follows the Traicer", async ({ page }) => {
  await openWithClip(page, NAMED);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await expect(page.locator("#export-helper")).toHaveCount(0);

  await drive.placeMarks(page, {
    ibp: drive.appPoint(480, 520, LANDSCAPE),
    ll: drive.appPoint(768, 295, LANDSCAPE),
    it: 31,
    hang: 3,
    frameCount: 240,
  });
  await ready(page);
  await page.mouse.move(30, 760);
  const helper = page.locator("#export-helper");
  await expect(helper).toHaveText(USES);
  // PM, 5 Dec 2026: small text under the Export button.
  const described = await page.evaluate(() => {
    const helperBox = document.getElementById("export-helper").getBoundingClientRect();
    const buttonBox = document.querySelector("#export rect").getBoundingClientRect();
    const style = getComputedStyle(document.getElementById("export-helper"));
    return {
      under: helperBox.top >= buttonBox.bottom - 0.5 && helperBox.top - buttonBox.bottom < 12,
      centred: Math.abs((helperBox.left + helperBox.right) / 2 - (buttonBox.left + buttonBox.right) / 2) < 1,
      color: style.color,
    };
  });
  expect(described).toEqual({ under: true, centred: true, color: "rgb(138, 160, 176)" });
  const paused = await helper.textContent();
  const frameBefore = await page.locator("#frame-indicator").textContent();
  await page.mouse.click(216, 610);
  await page.waitForFunction((start) => {
    const label = document.getElementById("frame-indicator");
    return !!(label && label.textContent !== start);
  }, frameBefore);
  const playing = await helper.textContent();
  await page.mouse.click(216, 610);
  await expect(page.locator("#play-state")).toHaveAttribute("data-state", "paused");
  const pausedAgain = await helper.textContent();
  expect(playing).toBe(paused);
  expect(pausedAgain).toBe(paused);
  expect(playing).toBe(USES);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  const cursor = await page.locator("#export").evaluate((node) => getComputedStyle(node).cursor);
  expect(cursor).toBe("pointer");
  await page.screenshot({ path: "proof/t10/A-ready.png", animations: "disabled" });
});

test("T10-C1 no Token is collected before an Export", async ({ page }) => {
  const downloads = [];
  page.on("download", (item) => downloads.push(item.suggestedFilename()));
  await markLandscape(page);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await ready(page);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await page.mouse.click(drive.frameToX(120, 240), 556);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame 120");
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await page.mouse.click(216, 610);
  await page.waitForFunction(() => {
    const label = document.getElementById("frame-indicator");
    const frame = label ? Number(label.textContent.replace("Frame ", "")) : 0;
    return frame > 40;
  }, null, { timeout: 20000 });
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await page.mouse.click(216, 610);
  expect(downloads).toEqual([]);
});

test("T10-D Export one Traicer and collect one Token", async ({ page }) => {
  const logs = watchConsole(page);
  const supported = await page.goto("/").then(() => page.evaluate(() => window.Exporter.supported()));
  expect(supported, "webcodecs-unsupported").toBe(true);

  await markLandscape(page);
  await ready(page);
  await page.mouse.move(30, 760);
  const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
  await page.mouse.click(856, 605);
  let download;
  try {
    download = await downloadPromise;
  } catch (err) {
    throw new Error(err.message + "\n" + logs.join("\n"));
  }
  expect(download.suggestedFilename()).toBe(FILENAME);
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
  await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);
  await page.screenshot({ path: "proof/t10/D-exported.png", animations: "disabled" });

  const saved = "test-clips/t10-download.mp4";
  await download.saveAs(saved);
  const info = probe(saved);
  const video = info.streams.find((stream) => stream.codec_type === "video");
  const audio = info.streams.find((stream) => stream.codec_type === "audio");
  expect(info.format.format_name).toMatch(/mp4|mov/);
  expect(video.codec_name).toMatch(/h264|avc/);
  ratioWithin(video.width, video.height, 16 / 9);
  // Frame by frame: every one of the Clip's 240 frames, once, and the
  // Clip's 4 s to within one frame (the real-time check no longer applies).
  const duration = Number(info.format.duration);
  const frames = Number(video.nb_read_frames || video.nb_frames);
  expect(frames).toBe(240);
  expect(Math.abs(Number(video.duration) - 4)).toBeLessThanOrEqual(1 / 60 + 1e-6);
  expect(video.r_frame_rate).toBe("60/1");
  expect(audio).toBeTruthy();

  const spots = await page.evaluate(() => {
    const fit = window.Renderer.currentTraicer().flightFit;
    const at = fit.points.find((point) => point.frame === 150);
    const landing = fit.points[fit.points.length - 1];
    return {
      at: { x: at.x, y: at.y, frame: at.frame },
      ll: { x: landing.x, y: landing.y, frame: landing.frame },
    };
  });
  framePng(saved, 3.8, "proof/t10/traicer-frame-3.8s.png");
  const late = pixel("proof/t10/traicer-frame-3.8s.png", Math.round(spots.at.x * video.width), Math.round(spots.at.y * video.height));
  const landingPx = pixelNear("proof/t10/traicer-frame-3.8s.png", Math.round(spots.ll.x * video.width), Math.round(spots.ll.y * video.height));
  expect(traiceColour(late), late.join(",")).toBe(true);
  expect(traiceColour(landingPx), landingPx.join(",")).toBe(true);
  framePng(saved, 0.2, "test-clips/t10-frame-0.2.png");
  const early = pixel("test-clips/t10-frame-0.2.png", Math.round(spots.at.x * video.width), Math.round(spots.at.y * video.height));
  expect(traiceColour(early), early.join(",")).toBe(false);

  fs.writeFileSync("proof/t10/download.json", JSON.stringify({
    filename: download.suggestedFilename(),
    sha256: sha256(saved),
    ffprobe: {
      format_name: info.format.format_name,
      duration: duration,
      frames: frames,
      video: { codec: video.codec_name, width: video.width, height: video.height },
      audio: { codec: audio.codec_name },
    },
  }, null, 2) + "\n");
});

test("T10-38 9:16 keeps the Clip's picture shape", async ({ page }) => {
  const logs = watchConsole(page);
  await markPortrait(page);
  await ready(page);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
  await page.mouse.click(856, 605);
  let download;
  try {
    download = await downloadPromise;
  } catch (err) {
    throw new Error(err.message + "\n" + logs.join("\n"));
  }
  const saved = "test-clips/t10-portrait.mp4";
  await download.saveAs(saved);
  const info = probe(saved);
  const video = info.streams.find((stream) => stream.codec_type === "video");
  expect(video.height).toBeGreaterThan(video.width);
  ratioWithin(video.width, video.height, 9 / 16);
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
});

test("T10-Clip unchanged", async ({ page }) => {
  const logs = watchConsole(page);
  const urls = [];
  page.on("request", (request) => urls.push(request.url()));
  const before = sha256(NAMED);
  expect(before).toBe(namedSha);
  await markLandscape(page);
  await ready(page);
  const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
  await page.mouse.click(856, 605);
  try {
    await downloadPromise;
  } catch (err) {
    throw new Error(err.message + "\n" + logs.join("\n"));
  }
  expect(sha256(NAMED)).toBe(before);
  const outside = urls.filter((url) => !isLocalRequest(url));
  expect(outside).toEqual([]);
});

// PM, 4 Dec 2026: the save dialog opens in the click, before encoding;
// closing it exports nothing; any failure says so and takes no Token.
const FAILED = "Export didn't finish. No Token was taken. Try again.";

async function stubPicker(page, cancel) {
  await page.addInitScript((cancelIt) => {
    window.__events = [];
    window.__saved = null;
    window.showSaveFilePicker = (options) => {
      window.__events.push("picker:" + options.suggestedName);
      if (cancelIt) return Promise.reject(new DOMException("The user aborted a request.", "AbortError"));
      return Promise.resolve({
        createWritable: () => Promise.resolve({
          write: (blob) => blob.arrayBuffer().then((bytes) => { window.__saved = Array.from(new Uint8Array(bytes.slice(0, 12))).concat([bytes.byteLength]); }),
          close: () => { window.__events.push("closed"); return Promise.resolve(); },
        }),
      });
    };
    const record = () => window.Exporter && window.Exporter.record;
    const wait = setInterval(() => {
      if (!record()) return;
      clearInterval(wait);
      const real = window.Exporter.record;
      window.Exporter.record = (traicer, options) => {
        window.__events.push("record");
        return real(traicer, options);
      };
    }, 5);
  }, cancel);
}

test("T10-S Chrome: the save dialog opens in the click, then the file is written there", async ({ page }) => {
  await stubPicker(page, false);
  const downloads = [];
  page.on("download", (d) => downloads.push(d));
  await markLandscape(page);
  await ready(page);
  await page.mouse.click(856, 605);
  await page.waitForFunction(() => window.__events.includes("closed"), null, { timeout: 60000 });
  const events = await page.evaluate(() => window.__events);
  expect(events[0]).toBe("picker:" + FILENAME);
  expect(events.indexOf("record")).toBeGreaterThan(0);
  const saved = await page.evaluate(() => window.__saved);
  expect(String.fromCharCode(...saved.slice(4, 8))).toBe("ftyp");
  expect(saved[12]).toBeGreaterThan(10000);
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
  await expect(page.locator("#export-error")).toHaveCount(0);
  expect(downloads).toEqual([]);
});

test("T10-S closing the save dialog exports nothing, takes no Token and shows no error", async ({ page }) => {
  await stubPicker(page, true);
  const downloads = [];
  page.on("download", (d) => downloads.push(d));
  await markLandscape(page);
  await ready(page);
  await page.mouse.click(856, 605);
  await page.waitForFunction(() => window.__events.length >= 1);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__events)).toEqual(["picker:" + FILENAME]);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await expect(page.locator("#export-error")).toHaveCount(0);
  await expect(page.locator("#export-helper")).toHaveText(USES);
  expect(downloads).toEqual([]);
});

test("T10-E an encoder failure says the Export didn't finish and takes no Token", async ({ page }) => {
  await page.addInitScript(() => {
    VideoEncoder.prototype.encode = function () { throw new DOMException("Encoder failure.", "EncodingError"); };
  });
  const downloads = [];
  page.on("download", (d) => downloads.push(d));
  await markLandscape(page);
  await ready(page);
  await page.mouse.click(856, 605);
  await expect(page.locator("#export-error")).toHaveText(FAILED, { timeout: 60000 });
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await expect(page.locator("#export-helper")).toHaveText(USES);
  expect(downloads).toEqual([]);
});

test("T10-E a Clip neither WebCodecs nor the video can decode: a plain line and no Token", async ({ page }) => {
  await page.addInitScript(() => {
    const Real = window.VideoDecoder;
    window.VideoDecoder = class extends Real {
      constructor(init) {
        super(init);
        this.__error = init.error;
      }
      decode() { setTimeout(() => this.__error(new DOMException("Decoding error.", "EncodingError")), 0); }
    };
    window.VideoDecoder.isConfigSupported = Real.isConfigSupported.bind(Real);
    // The video playback path cannot read it either: its <video> errors.
    const create = document.createElement.bind(document);
    document.createElement = (tag, ...rest) => {
      const node = create(tag, ...rest);
      if (window.__exporting && String(tag).toLowerCase() === "video") {
        Object.defineProperty(node, "src", { set() { setTimeout(() => node.dispatchEvent(new Event("error")), 0); } });
      }
      return node;
    };
  });
  const downloads = [];
  page.on("download", (d) => downloads.push(d));
  await markLandscape(page);
  await ready(page);
  await page.evaluate(() => { window.__exporting = true; });
  await page.mouse.click(856, 605);
  await expect(page.locator("#export-error")).toHaveText("This browser can't read this Clip's video to export it. No Token was taken.", { timeout: 60000 });
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  expect(downloads).toEqual([]);
});

// PM, 5 Dec 2026: Review & Adjust has one primary button, Export, at the
// right end of the tools row ("Uses 1 Token" under it). It starts the
// Export directly, by the same path as the Export tab.
async function exportedCount(page, n) {
  await page.waitForFunction((count) => window.__events.filter((e) => e === "closed").length >= count, n, { timeout: 60000 });
}

test("T10-W the Review & Adjust Export button opens the save dialog and Exports in one click", async ({ page }) => {
  await stubPicker(page, false);
  const downloads = [];
  page.on("download", (d) => downloads.push(d));
  await markLandscape(page);
  await ready(page);
  await expect(page.locator("#step-3")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#export text")).toHaveText("Export");
  await expect(page.locator("#export-helper")).toHaveText(USES);
  await expect(page.locator("#step-commit")).toBeHidden();
  await page.mouse.click(856, 605);
  // The Export tab opens with the Export already running.
  await expect(page.locator("#step-4")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#step-instruction")).toHaveText("");
  await exportedCount(page, 1);
  const events = await page.evaluate(() => window.__events);
  expect(events[0]).toBe("picker:" + FILENAME);
  expect(events.filter((e) => e.startsWith("picker:")).length).toBe(1);
  expect(events).toContain("record");
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
  await expect(page.locator("#step-4")).toHaveAttribute("data-checked", "true");
  await expect(page.locator("#export-outcome")).toHaveText("Exported. 1 Token used.");
  await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);
  await expect(page.locator("#export-error")).toHaveCount(0);
  expect(downloads).toEqual([]);
});

test("T10-W the Export tab starts the Export the same way", async ({ page }) => {
  await stubPicker(page, false);
  await markLandscape(page);
  await ready(page);
  await page.locator("#step-4").click();
  await exportedCount(page, 1);
  expect((await page.evaluate(() => window.__events))[0]).toBe("picker:" + FILENAME);
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
  await expect(page.locator("#export-outcome")).toHaveText("Exported. 1 Token used.");
});

test("T10-W Export, then closing the save dialog: nothing Exported, no Token", async ({ page }) => {
  await stubPicker(page, true);
  await markLandscape(page);
  await ready(page);
  await page.mouse.click(856, 605);
  await page.waitForFunction(() => window.__events.length >= 1);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__events)).toEqual(["picker:" + FILENAME]);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await expect(page.locator("#export-error")).toHaveCount(0);
  await expect(page.locator("#export-outcome")).toHaveCount(0);
  await expect(page.locator("#export-helper")).toHaveText(USES);
});

// 5 Dec 2026 (the 08:52 report): the line after an Export and the Token
// taken come from the same decision. First Export: 1 Token and "1 Token
// used". The same Traicer again: no Token and "No Token used". A change:
// 1 Token again.
test("T10-T the Export line and the Token balance agree: first, unchanged, changed", async ({ page }) => {
  await stubPicker(page, false);
  await markLandscape(page);
  await ready(page);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await page.mouse.click(856, 605);
  await exportedCount(page, 1);
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
  await expect(page.locator("#export-outcome")).toHaveText("Exported. 1 Token used.");

  await page.mouse.click(856, 605);
  await exportedCount(page, 2);
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
  await expect(page.locator("#export-outcome")).toHaveText("Exported an unchanged copy. No Token used.");
  await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);

  // A change (Fade off after) makes a new Traicer.
  await page.locator("#fade-after-input").fill("2.0");
  await page.locator("#fade-after-input").blur();
  await expect(page.locator("#export-outcome")).toHaveCount(0);
  await expect(page.locator("#export-helper")).toHaveText(USES);
  await page.mouse.click(856, 605);
  await exportedCount(page, 3);
  await expect(page.locator("#token-balance")).toHaveText("8 Tokens");
  await expect(page.locator("#export-outcome")).toHaveText("Exported. 1 Token used.");
});
