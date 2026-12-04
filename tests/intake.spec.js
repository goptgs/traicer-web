const { test, expect } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const { openWithClip, uploadChooser, isLocalRequest } = require("./helpers/clip");
const { ensureIntakeFixtures, ffprobeTiming, clipPath } = require("../test/make-clips");

const EDITOR_TEXT = [
  "TrAIcer",
  "10 Tokens",
  "Export",
  "Thumbnail",
  "‹",
  "›",
  "Pause",
  "Frame 1",
  "Marks",
  "By eye on this Clip",
  "Initial Ball Position",
  "Not marked yet",
  "Impact Timing",
  "Not marked yet",
  "Landing Location",
  "Not marked yet",
  "Hang Time",
];

const IBP = { x: 501, y: 336 };
const LL = { x: 623, y: 294 };
let hevcReady = false;

test.describe.configure({ mode: "serial", timeout: 180000 });
test.use({ actionTimeout: 15000 });

const LINE_TEXT = "This Clip can't be read. Try another video file.";
const LINE_ATTRS = {
  id: "clip-unreadable",
  x: "640",
  y: "540",
  "text-anchor": "middle",
  "font-family": "Inter",
  "font-size": "12",
  "font-weight": "400",
  fill: "#C9D8E3",
};

test.beforeAll(() => {
  fs.mkdirSync("proof/t02a", { recursive: true });
  fs.mkdirSync("proof/t02b", { recursive: true });
  hevcReady = ensureIntakeFixtures().hevc;
});

function frameX(frame, count) {
  return 196 + 712 * (frame - 1) / (count - 1);
}

function screenAHash() {
  const html = fs.readFileSync("index.html", "utf8");
  const start = html.indexOf('<main id="screen-a">');
  const end = html.indexOf("</main>", start) + "</main>".length;
  return crypto.createHash("sha256").update(html.slice(start, end)).digest("hex");
}

async function loadScreenFonts(page) {
  await page.evaluate(async () => {
    await document.fonts.load("700 26px Rajdhani");
    await document.fonts.load("700 36px Rajdhani");
    await document.fonts.load("700 18px Rajdhani");
    await document.fonts.load("300 16px Inter");
    await document.fonts.ready;
  });
}

async function choose(page, file) {
  const fc = await uploadChooser(page);
  await fc.setFiles(file);
  return fc;
}

async function readFrameCode(page) {
  return page.evaluate(() => new Promise((resolve) => {
    const video = document.getElementById("clip-video");
    const paint = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 1280;
      canvas.height = 720;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.drawImage(video, 0, 0, 1280, 720);
      let code = 0;
      for (let bit = 0; bit < 12; bit += 1) {
        const pixel = context.getImageData(64 * bit + 32, 680, 1, 1).data;
        const luma = 0.2126 * pixel[0] + 0.7152 * pixel[1] + 0.0722 * pixel[2];
        if (luma > 128) code += 2 ** bit;
      }
      resolve(code);
    };
    if (video.requestVideoFrameCallback && video.seeking) {
      const timer = setTimeout(paint, 400);
      video.requestVideoFrameCallback(() => {
        clearTimeout(timer);
        paint();
      });
    } else paint();
  }));
}

function pixelsEqual(left, right) {
  const result = execFileSync("python3", ["-c", `
from PIL import Image
import sys
a = Image.open(sys.argv[1]).convert("RGB")
b = Image.open(sys.argv[2]).convert("RGB")
if a.size != b.size:
    raise SystemExit("size %s vs %s" % (a.size, b.size))
da = list(a.getdata())
db = list(b.getdata())
diff = sum(1 for x, y in zip(da, db) if x != y)
print(diff)
if diff:
    raise SystemExit(1)
`, left, right], { encoding: "utf8" });
  return result;
}

async function goToFrame(page, frame, count) {
  await page.mouse.click(frameX(frame, count), 556);
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame " + frame);
}

async function screenAHtmlWithoutLine(page) {
  return page.locator("#screen-a").evaluate((el) => {
    const line = el.querySelector("#clip-unreadable");
    if (!line) return el.outerHTML;
    const parent = line.parentNode;
    const next = line.nextSibling;
    parent.removeChild(line);
    const html = el.outerHTML;
    if (next) parent.insertBefore(line, next);
    else parent.appendChild(line);
    return html;
  });
}

async function expectUnreadable(page, pageLoadHtml) {
  const described = await page.locator("#clip-unreadable").evaluate((el) => {
    const attrs = {};
    for (const attr of el.attributes) attrs[attr.name] = attr.value;
    return {
      attrs,
      text: el.textContent,
      last: el.parentNode.lastChild === el,
      inSvg: el.parentNode === document.querySelector("#screen-a > svg"),
    };
  });
  expect(described.attrs).toEqual(LINE_ATTRS);
  expect(described.text).toBe(LINE_TEXT);
  expect(described.text.includes("\u2019")).toBe(false);
  expect(described.text.charCodeAt(described.text.indexOf("'"))).toBe(0x27);
  expect(described.last).toBe(true);
  expect(described.inSvg).toBe(true);
  expect(await screenAHtmlWithoutLine(page)).toBe(pageLoadHtml);
  await expect(page.locator("#clip-unreadable")).toHaveCount(1);
  await expect(page.locator("#screen-editor")).toHaveCount(0);
  const text = await page.evaluate(() => document.body.innerText);
  expect(text.includes("Token")).toBe(false);
}

function gcdNum(left, right) {
  let a = Math.abs(left);
  let b = Math.abs(right);
  while (b) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a;
}

async function markMoment(page, row, y, frame, count) {
  await page.mouse.click(1090, y);
  await goToFrame(page, frame, count);
  await page.mouse.click(354, 606);
}

async function enterHang(page, seconds) {
  const input = page.locator("#hang-time-input");
  await input.fill(seconds.toFixed(1));
  await input.blur();
  await page.waitForFunction((value) => {
    const hang = window.MarkingClip && window.MarkingClip.hangTime;
    return !!(hang && hang.seconds === value);
  }, seconds);
}

test("T02a-S3-H1 UPLOAD opens the browser's own chooser, one file", async ({ page }) => {
  await page.goto("/");
  await loadScreenFonts(page);
  const fc = await uploadChooser(page);
  const input = page.locator("#clip-file");
  await expect(input).toHaveAttribute("accept", "video/*");
  expect(await input.getAttribute("multiple")).toBeNull();
  expect(await input.evaluate((el) => el.closest("#screen-a"))).toBeNull();
  expect(screenAHash()).toBe("9b34d980e0b226469341f96448c35bbbbc3154fdb4eca24812c52d7fd2508b4e");
  await expect(page.locator("#screen-editor")).toHaveCount(0);
  await fc.setFiles([]);
});

test("T02a-cancel changes nothing", async ({ page }) => {
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("/");
  await loadScreenFonts(page);
  await page.waitForLoadState("networkidle");
  const loaded = requests.length;
  const before = await page.locator("#screen-a").evaluate((el) => el.outerHTML);
  const fc = await uploadChooser(page);
  await fc.setFiles([]);
  await page.waitForTimeout(200);
  await expect(page.locator("#screen-a")).toBeVisible();
  expect(await page.locator("#screen-a").evaluate((el) => el.outerHTML)).toBe(before);
  await expect(page.locator("#screen-editor")).toHaveCount(0);
  expect(requests.slice(loaded)).toEqual([]);
});

test("T02a-F312 screen A stays as drawn until the Clip is ready", async ({ page }) => {
  await page.goto("/");
  await loadScreenFonts(page);
  await page.evaluate(() => { window.__intakeDelay = 1500; });
  await page.screenshot({ path: "/tmp/t02a-screen-a-before.png", animations: "disabled" });
  const started = Date.now();
  await choose(page, clipPath("c1382.mp4"));
  async function at(ms) {
    const wait = ms - (Date.now() - started);
    if (wait > 0) await page.waitForTimeout(wait);
  }
  await at(500);
  await expect(page.locator("#screen-editor")).toHaveCount(0);
  await page.screenshot({ path: "proof/t02a/i3-screen-a-while-reading.png", animations: "disabled" });
  pixelsEqual("/tmp/t02a-screen-a-before.png", "proof/t02a/i3-screen-a-while-reading.png");
  await at(1200);
  await expect(page.locator("#screen-editor")).toHaveCount(0);
  await page.screenshot({ path: "/tmp/t02a-screen-a-1200.png", animations: "disabled" });
  pixelsEqual("/tmp/t02a-screen-a-before.png", "/tmp/t02a-screen-a-1200.png");
  await expect(page.locator("#screen-editor")).toBeVisible({ timeout: 20000 });
});

test("T02a-S3-Editor the Customer's Clip in the Clip window", async ({ page }) => {
  const urls = [];
  page.on("request", (request) => urls.push(request.url()));
  await openWithClip(page, clipPath("c1382.mp4"));
  const src = await page.locator("#clip-video").getAttribute("src");
  expect(src.startsWith("blob:")).toBe(true);
  const current = await page.locator("#clip-video").evaluate((video) => video.currentSrc);
  expect(current).toBe(src);
  await expect(page.locator("#clip-video")).toHaveJSProperty("videoWidth", 1280);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame 1");
  expect(await readFrameCode(page)).toBe(1);
  await expect(page.locator("#screen-editor svg text")).toHaveText(EDITOR_TEXT);
  expect(urls.some((url) => url.includes("media/clip.mp4"))).toBe(false);
  await page.screenshot({ path: "proof/t02a/i4-editor-own-clip.png", animations: "disabled" });
});

test("T02a-F311 the Thumbnail is the first frame", async ({ page }) => {
  await openWithClip(page, clipPath("c1382.mp4"));
  const href = await page.locator("#thumbnail-tile image").getAttribute("href");
  expect(href.startsWith("blob:")).toBe(true);
  expect(href).not.toContain("media/s3_editor_jim_thumbnail.jpg");
  const diff = await page.evaluate(async () => {
    const imageHref = document.querySelector("#thumbnail-tile image").getAttribute("href");
    const video = document.getElementById("clip-video");
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("thumbnail"));
      element.src = imageHref;
    });
    const width = 384;
    const height = Math.round(384 * video.videoHeight / video.videoWidth);
    function draw(source) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(source, 0, 0, width, height);
      return canvas.getContext("2d").getImageData(0, 0, width, height).data;
    }
    const left = draw(video);
    const right = draw(image);
    let sum = 0;
    let count = 0;
    for (let index = 0; index < left.length; index += 4) {
      sum += Math.abs(left[index] - right[index]);
      sum += Math.abs(left[index + 1] - right[index + 1]);
      sum += Math.abs(left[index + 2] - right[index + 2]);
      count += 3;
    }
    return sum / count;
  });
  expect(diff).toBeLessThan(6);

  await page.screenshot({
    path: "/tmp/t02a-tile.png",
    clip: { x: 26, y: 94, width: 96, height: 54 },
    animations: "disabled",
  });
  execFileSync("python3", ["-c", `
from PIL import Image
im = Image.open("/tmp/t02a-tile.png").convert("RGB")
im.resize((im.width * 4, im.height * 4), Image.Resampling.NEAREST).save("proof/t02a/i5-thumbnail-frame1.png")
`]);

  await openWithClip(page, clipPath("portrait.mp4"));
  const portrait = await page.evaluate(async () => {
    const imageHref = document.querySelector("#thumbnail-tile image").getAttribute("href");
    const video = document.getElementById("clip-video");
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("thumbnail"));
      element.src = imageHref;
    });
    const ratio = document.querySelector("#thumbnail-tile image").getAttribute("preserveAspectRatio");
    function sizeOf(source) {
      return {
        width: source.naturalWidth || source.width,
        height: source.naturalHeight || source.height,
      };
    }
    function cover(source, dstW, dstH) {
      const canvas = document.createElement("canvas");
      canvas.width = dstW;
      canvas.height = dstH;
      const size = sizeOf(source);
      const scale = Math.max(dstW / size.width, dstH / size.height);
      const drawnW = size.width * scale;
      const drawnH = size.height * scale;
      canvas.getContext("2d").drawImage(source, (dstW - drawnW) / 2, (dstH - drawnH) / 2, drawnW, drawnH);
      return canvas.getContext("2d").getImageData(0, 0, dstW, dstH).data;
    }
    function top(source, dstW, dstH) {
      const canvas = document.createElement("canvas");
      canvas.width = dstW;
      canvas.height = dstH;
      const size = sizeOf(source);
      const scale = Math.max(dstW / size.width, dstH / size.height);
      const drawnW = size.width * scale;
      const drawnH = size.height * scale;
      canvas.getContext("2d").drawImage(source, (dstW - drawnW) / 2, 0, drawnW, drawnH);
      return canvas.getContext("2d").getImageData(0, 0, dstW, dstH).data;
    }
    const videoFrame = document.createElement("canvas");
    videoFrame.width = image.naturalWidth;
    videoFrame.height = image.naturalHeight;
    videoFrame.getContext("2d").drawImage(video, 0, 0, videoFrame.width, videoFrame.height);
    const centreVideo = cover(videoFrame, 96, 54);
    const centreImage = cover(image, 96, 54);
    const topVideo = top(videoFrame, 96, 54);
    function mean(a, b) {
      let sum = 0;
      let count = 0;
      for (let index = 0; index < a.length; index += 4) {
        sum += Math.abs(a[index] - b[index]) + Math.abs(a[index + 1] - b[index + 1]) + Math.abs(a[index + 2] - b[index + 2]);
        count += 3;
      }
      return sum / count;
    }
    return { ratio: ratio, centre: mean(centreVideo, centreImage), top: mean(topVideo, centreImage) };
  });
  expect(portrait.ratio).toBe("xMidYMid slice");
  expect(portrait.centre).toBeLessThan(6);
  expect(portrait.top).toBeGreaterThan(portrait.centre + 2);
});

test("T02a-T166 frame count and rate come from the Clip", async ({ page }) => {
  await openWithClip(page, clipPath("moov-end-audio-first.mp4"));
  await page.mouse.click(908, 556);
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame 240");
  await page.mouse.click(196, 556);
  await page.evaluate(() => window.__frameReady);
  await page.mouse.click(174, 556);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame 240", { timeout: 20000 });
  await expect(page.locator("#play-state")).toHaveText("Pause");
  await markMoment(page, "Impact Timing", 231, 31, 240);
  await page.mouse.click(1090, 173);
  await page.mouse.click(IBP.x, IBP.y);
  await page.mouse.click(1090, 347);
  await page.mouse.click(LL.x, LL.y);
  await enterHang(page, 3);
  await page.waitForFunction(() => window.FlightModeller.received.length >= 1);
  await expect(page.locator("#hang-time-input")).toHaveValue("3.0");
  const clip = await page.evaluate(() => window.FlightModeller.received[0].Clip);
  expect(clip.frameRate).toEqual({ numerator: 30000, denominator: 1001 });
  expect(clip.frameCount).toBe(240);
});

test("T02a-T172 variable frame rate: the average is used", async ({ page }) => {
  const expected = ffprobeTiming(clipPath("vfr.mp4"));
  await openWithClip(page, clipPath("vfr.mp4"));
  await page.mouse.click(908, 556);
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame 360");
  await markMoment(page, "Impact Timing", 231, 1, 360);
  await page.mouse.click(1090, 173);
  await page.mouse.click(IBP.x, IBP.y);
  await page.mouse.click(1090, 347);
  await page.mouse.click(LL.x, LL.y);
  await enterHang(page, 2);
  await page.waitForFunction(() => window.FlightModeller.received.length >= 1);
  const clip = await page.evaluate(() => window.FlightModeller.received[0].Clip);
  expect(clip.frameRate).toEqual(expected.frameRate);
  expect(clip.frameRate).toEqual({ numerator: 21600, denominator: 241 });
  await expect(page.locator("#hang-time-input")).toHaveValue("2.0");
});

test("T02b-23 line under UPLOAD", async ({ page }) => {
  const errors = [];
  const infos = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
    if (message.type() === "info" && message.text().startsWith("Clip not ready:")) infos.push(message.text());
  });
  page.on("pageerror", (err) => errors.push(String(err)));
  await page.goto("/");
  await loadScreenFonts(page);
  await page.evaluate(async () => {
    await document.fonts.load("400 12px Inter");
    await document.fonts.ready;
  });
  let pageLoadHtml = await page.locator("#screen-a").evaluate((el) => el.outerHTML);
  const reasons = {};
  const skips = [];
  let shot = false;
  for (const name of ["hevc10.mp4", "not-a-video.mp4", "fragmented.mp4", "c1382.webm"]) {
    if (name === "hevc10.mp4" && !hevcReady) {
      const reason = "ffmpeg has no libx265";
      skips.push(name + ": " + reason);
      console.log("skip hevc10.mp4: " + reason);
      continue;
    }
    const beforeInfos = infos.length;
    await choose(page, clipPath(name));
    const outcome = await page.waitForFunction(() => {
      if (document.getElementById("clip-unreadable")) return "line";
      if (document.getElementById("screen-editor")) return "plays";
      return null;
    }, null, { timeout: 20000 }).then((handle) => handle.jsonValue());
    if (name === "hevc10.mp4" && outcome === "plays") {
      const reason = "the browser plays it";
      skips.push(name + ": " + reason);
      console.log("skip hevc10.mp4: " + reason);
      await page.goto("/");
      await loadScreenFonts(page);
      pageLoadHtml = await page.locator("#screen-a").evaluate((el) => el.outerHTML);
      continue;
    }
    expect(outcome).toBe("line");
    expect(infos.length).toBe(beforeInfos + 1);
    reasons[name] = infos[infos.length - 1].replace(/^Clip not ready:\s*/, "");
    await expectUnreadable(page, pageLoadHtml);
    if (name === "not-a-video.mp4") {
      await page.screenshot({ path: "proof/t02b/line-under-upload.png", animations: "disabled" });
      await page.screenshot({
        path: "proof/t02b/line-detail.png",
        clip: { x: 520, y: 440, width: 240, height: 120 },
        animations: "disabled",
      });
      shot = true;
    }
  }
  expect(shot).toBe(true);
  expect(errors).toEqual([]);
  fs.writeFileSync("proof/t02b/line.json", JSON.stringify({ reasons: reasons, skips: skips }, null, 2) + "\n");
});

test("T02b-33 line goes when another file is chosen", async ({ page }) => {
  await page.goto("/");
  await loadScreenFonts(page);
  await page.evaluate(async () => {
    await document.fonts.load("400 12px Inter");
    await document.fonts.ready;
  });
  const pageLoadHtml = await page.locator("#screen-a").evaluate((el) => el.outerHTML);
  await page.screenshot({ path: "/tmp/t02b-page-load.png", animations: "disabled" });
  await choose(page, clipPath("not-a-video.mp4"));
  await expect(page.locator("#clip-unreadable")).toHaveCount(1);
  await page.evaluate(() => { window.__intakeDelay = 1500; });
  const fc = await uploadChooser(page);
  await fc.setFiles(clipPath("c1382.mp4"));
  await expect(page.locator("#clip-unreadable")).toHaveCount(0, { timeout: 200 });
  expect(await page.locator("#screen-a").evaluate((el) => el.outerHTML)).toBe(pageLoadHtml);
  await expect(page.locator("#screen-editor")).toHaveCount(0);
  await page.screenshot({ path: "/tmp/t02b-line-cleared.png", animations: "disabled" });
  pixelsEqual("/tmp/t02b-page-load.png", "/tmp/t02b-line-cleared.png");
  await expect(page.locator("#screen-editor")).toBeVisible({ timeout: 20000 });
});

test("T02b-33 cancel keeps the line", async ({ page }) => {
  await page.goto("/");
  const pageLoadHtml = await page.locator("#screen-a").evaluate((el) => el.outerHTML);
  await choose(page, clipPath("fragmented.mp4"));
  await expect(page.locator("#clip-unreadable")).toHaveCount(1);
  const fc = await uploadChooser(page);
  await fc.setFiles([]);
  await page.waitForTimeout(250);
  await expectUnreadable(page, pageLoadHtml);
});

test("T02b-33 bad then bad", async ({ page }) => {
  await page.goto("/");
  const pageLoadHtml = await page.locator("#screen-a").evaluate((el) => el.outerHTML);
  await choose(page, clipPath("not-a-video.mp4"));
  await expect(page.locator("#clip-unreadable")).toHaveCount(1);
  await choose(page, clipPath("c1382.webm"));
  await expectUnreadable(page, pageLoadHtml);
});

test("T02b-24 Metadata recorded, not shown", async ({ page }) => {
  await openWithClip(page, clipPath("c1382.mp4"));
  const reduced = gcdNum(1382 * 1001, 120000);
  const expected = {
    frameRate: { numerator: 120000, denominator: 1001 },
    frameCount: 1382,
    duration: {
      seconds: (1382 * 1001) / 120000,
      exact: { numerator: (1382 * 1001) / reduced, denominator: 120000 / reduced },
    },
    pictureSize: { width: 1280, height: 720 },
  };
  const viewed = await page.evaluate(() => {
    const metadata = window.__clipMetadata();
    return {
      metadata: metadata,
      frozen: !!(metadata
        && Object.isFrozen(metadata)
        && Object.isFrozen(metadata.frameRate)
        && Object.isFrozen(metadata.duration)
        && Object.isFrozen(metadata.duration.exact)
        && Object.isFrozen(metadata.pictureSize)),
    };
  });
  expect(viewed.metadata).toEqual(expected);
  expect(viewed.frozen).toBe(true);
  const hiddenWords = ["Metadata", "1280", "720", "fps", "duration"];
  const beforeMarks = await page.locator("#screen-editor").innerText();
  for (const word of hiddenWords) expect(beforeMarks.includes(word)).toBe(false);
  await markMoment(page, "Impact Timing", 231, 189, 1382);
  await page.mouse.click(1090, 173);
  await page.mouse.click(IBP.x, IBP.y);
  await page.mouse.click(1090, 347);
  await page.mouse.click(LL.x, LL.y);
  await enterHang(page, 2.4);
  await page.waitForFunction(() => window.FlightModeller.received.length >= 1);
  const handed = await page.evaluate(() => ({
    picture: window.FlightModeller.received[0].Clip.pictureSize,
    metadata: window.__clipMetadata().pictureSize,
  }));
  expect(handed.picture).toEqual(handed.metadata);
  expect(handed.picture).toEqual({ width: 1280, height: 720 });
  const afterMarks = await page.locator("#screen-editor").innerText();
  for (const word of hiddenWords) expect(afterMarks.includes(word)).toBe(false);

  await openWithClip(page, clipPath("portrait.mp4"));
  const portrait = await page.evaluate(() => window.__clipMetadata());
  expect(portrait.pictureSize).toEqual({ width: 720, height: 1280 });
  const portraitText = await page.locator("#screen-editor").innerText();
  for (const word of hiddenWords) expect(portraitText.includes(word)).toBe(false);
  fs.writeFileSync("proof/t02b/metadata.json", JSON.stringify({
    c1382: viewed.metadata,
    portrait: portrait,
  }, null, 2) + "\n");
});

test("T02b-C1 no Token, the file stays on the machine", async ({ page }) => {
  const requests = [];
  page.on("request", (request) => requests.push({
    url: request.url(),
    method: request.method(),
    body: request.postData(),
  }));
  await page.goto("/");
  await choose(page, clipPath("not-a-video.mp4"));
  await expect(page.locator("#clip-unreadable")).toHaveCount(1);
  const failedText = await page.evaluate(() => document.body.innerText);
  expect(failedText.includes("Token")).toBe(false);
  expect(failedText.includes("Credit")).toBe(false);
  await openWithClip(page, clipPath("c1382.mp4"));
  const storage = await page.evaluate(async () => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
    databases: await indexedDB.databases(),
    caches: await caches.keys(),
    workers: (await navigator.serviceWorker.getRegistrations()).map((item) => item.scope),
    text: document.body.innerText,
  }));
  expect(storage.local).toEqual([]);
  expect(storage.session).toEqual([]);
  expect(storage.cookie).toBe("");
  expect(storage.databases).toEqual([]);
  expect(storage.caches).toEqual([]);
  expect(storage.workers).toEqual([]);
  expect(requests.every((item) => isLocalRequest(item.url))).toBe(true);
  expect(requests.some((item) => item.method === "POST" || item.method === "PUT")).toBe(false);
  expect(requests.every((item) => item.body == null)).toBe(true);
  expect(requests.some((item) => /c1382|not-a-video|fragmented/.test(item.url))).toBe(false);
  const shown = storage.text.replace("10 Tokens", "").replace("Export", "");
  for (const word of ["Token", "Credit", "Export", "Preview", "Metadata"]) {
    expect(shown.includes(word)).toBe(false);
  }
  await page.reload();
  await expect(page.locator("#screen-a")).toBeVisible();
  await expect(page.locator("#screen-editor")).toHaveCount(0);
  await expect(page.locator("#clip-unreadable")).toHaveCount(0);
  expect(screenAHash()).toBe("9b34d980e0b226469341f96448c35bbbbc3154fdb4eca24812c52d7fd2508b4e");
});

test("T02a-later choice wins", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => { window.__intakeDelay = 1500; });
  const fc1 = await uploadChooser(page);
  await fc1.setFiles(clipPath("moov-end-audio-first.mp4"));
  await page.evaluate(() => {
    const input = document.getElementById("clip-file");
    input.hidden = false;
    input.style.position = "fixed";
    input.style.left = "-2000px";
  });
  const pending = page.waitForEvent("filechooser", { timeout: 2000 });
  const started = Date.now();
  await page.mouse.click(640, 492);
  const fc2 = await pending;
  expect(Date.now() - started).toBeLessThan(300);
  expect(fc2.isMultiple()).toBe(false);
  await fc2.setFiles(clipPath("c1382.mp4"));
  await expect(page.locator("#screen-editor")).toBeVisible({ timeout: 20000 });
  expect(await page.locator("#screen-editor").count()).toBe(1);
  await page.mouse.click(908, 556);
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame 1382");
});

test("T02a-E216 the Clip is not modified", async ({ page }) => {
  const before = crypto.createHash("sha256").update(fs.readFileSync(clipPath("c1382.mp4"))).digest("hex");
  const bodies = [];
  page.on("request", (request) => bodies.push(request.postData()));
  await openWithClip(page, clipPath("c1382.mp4"));
  await markMoment(page, "Impact Timing", 231, 189, 1382);
  await page.mouse.click(1090, 173);
  await page.mouse.click(IBP.x, IBP.y);
  await page.mouse.click(1090, 347);
  await page.mouse.click(LL.x, LL.y);
  await page.mouse.click(174, 556);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame 1382", { timeout: 30000 });
  const after = crypto.createHash("sha256").update(fs.readFileSync(clipPath("c1382.mp4"))).digest("hex");
  expect(after).toBe(before);
  expect(bodies.every((body) => body == null)).toBe(true);
});

test("T02a-C1 session only, no Token", async ({ page }) => {
  const requests = [];
  page.on("request", (request) => requests.push({ url: request.url(), method: request.method() }));
  await openWithClip(page, clipPath("c1382.mp4"));
  const storage = await page.evaluate(async () => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
    databases: await indexedDB.databases(),
    caches: await caches.keys(),
    workers: (await navigator.serviceWorker.getRegistrations()).map((item) => item.scope),
    text: document.getElementById("screen-editor").innerText,
  }));
  expect(storage.local).toEqual([]);
  expect(storage.session).toEqual([]);
  expect(storage.cookie).toBe("");
  expect(storage.databases).toEqual([]);
  expect(storage.caches).toEqual([]);
  expect(storage.workers).toEqual([]);
  expect(requests.every((item) => isLocalRequest(item.url))).toBe(true);
  expect(requests.some((item) => item.method === "POST" || item.method === "PUT")).toBe(false);
  const shown = storage.text.replace("10 Tokens", "").replace("Export", "");
  for (const word of ["Token", "Credit", "Export", "Preview", "Metadata"]) {
    expect(shown.includes(word)).toBe(false);
  }
  await page.reload();
  await expect(page.locator("#screen-a")).toBeVisible();
  await expect(page.locator("#screen-editor")).toHaveCount(0);
  await expect(page.locator("css=svg text")).toHaveText([
    "TrAIcer",
    "Load up your shot clip(s) to start traicing",
    "It's most optimal to just load videos of your trimmed shot(s)",
    "UPLOAD",
  ]);
  expect(screenAHash()).toBe("9b34d980e0b226469341f96448c35bbbbc3154fdb4eca24812c52d7fd2508b4e");
});

test("T02a-T-03/T-05/T-09a still hold on the Customer's Clip", async ({ page }) => {
  await openWithClip(page, clipPath("c1382.mp4"));
  await page.mouse.click(1090, 347);
  await page.mouse.click(LL.x, LL.y);
  const markingTime = await page.evaluate(() => window.__markingTime());
  expect(markingTime.started).toBe(true);
  expect(markingTime.milliseconds).toBeLessThan(300);
  await markMoment(page, "Impact Timing", 231, 189, 1382);
  await page.mouse.click(1090, 173);
  await page.mouse.click(IBP.x, IBP.y);
  await enterHang(page, 2.4);
  await page.waitForFunction(() => window.FlightModeller.received.length === 1);
  const received = await page.evaluate(() => window.FlightModeller.received);
  expect(received).toHaveLength(1);
  expect(received[0]["Impact Timing"].frame).toBe(189);
  expect(received[0]["Hang Time"].seconds).toBe(2.4);
  expect(received[0]["Landing Moment"]).toBeUndefined();
  await expect(page.locator("#hang-time-input")).toHaveValue("2.4");
});
