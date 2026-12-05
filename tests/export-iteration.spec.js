const { test, expect } = require("@playwright/test");
// Chrome's save dialog cannot be answered in a headless run: these specs
// take the download path, as browsers without showSaveFilePicker do.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
});
const { execFileSync, spawn, spawnSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { openWithClip, isLocalRequest } = require("./helpers/clip");
const drive = require("../tools/lib/drive");

const ARC = "test-clips/ball-arc.mp4";
const NAMED = "test-clips/2026.09.26 Test Hole 1 Shot 1 CLIP.mp4";
const LANDSCAPE = { width: 1280, height: 720 };
const FRAME_COUNT = 240;
const FILENAME_V1 = "2026.09.26 Test Hole 1 Shot 1 TrAIcer v1.mp4";
const FILENAME_V2 = "2026.09.26 Test Hole 1 Shot 1 TrAIcer v2.mp4";
const USES = "Export uses 1 Token.";
const UNCHANGED = "Exported. Another copy of this Traicer, unchanged, does not use a Token.";
const LL = drive.appPoint(768, 295, LANDSCAPE);
const NEXT = drive.appPoint(960, 360, LANDSCAPE);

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

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function probe(file) {
  return JSON.parse(execFileSync("ffprobe", [
    "-v", "error",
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

test.describe("paid iteration", () => {
  test.describe.configure({ mode: "serial", timeout: 180000 });

  let context;
  let page;
  let logs;
  let urls;
  let downloadNames;
  let namedSha = "";
  let v1Sha = "";
  let v2Sha = "";

  test.beforeAll(async ({ browser }) => {
    buildArc();
    namedSha = sha256(NAMED);
    context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      locale: "en-US",
      baseURL: "http://127.0.0.1:4173",
      acceptDownloads: true,
    });
    page = await context.newPage();
    await page.addInitScript(() => { window.showSaveFilePicker = undefined; }); // download path, as without a save dialog
    await page.addInitScript(() => {
      window.__modelDelay = 800;
    });
    logs = [];
    urls = [];
    downloadNames = [];
    page.on("console", (message) => logs.push(message.type() + " " + message.text()));
    page.on("pageerror", (error) => logs.push("pageerror " + error.message));
    page.on("request", (request) => urls.push(request.url()));
    page.on("download", (item) => downloadNames.push(item.suggestedFilename()));
  });

  test.afterAll(async () => {
    await context.close();
  });

  async function paidExport(filename) {
    const pending = page.waitForEvent("download", { timeout: 30000 });
    await page.mouse.click(1206, 28);
    let download;
    try {
      download = await pending;
    } catch (err) {
      throw new Error(err.message + "\n" + logs.join("\n"));
    }
    expect(download.suggestedFilename()).toBe(filename);
    return download;
  }

  test("T13-C3 another Token, and no Token while re-traicing", async () => {
    await openWithClip(page, NAMED);
    await drive.placeMarks(page, {
      ibp: drive.appPoint(480, 520, LANDSCAPE),
      ll: LL,
      it: 31,
      hang: 3,
      frameCount: FRAME_COUNT,
    });
    await page.waitForFunction(() => window.__renderer().state === "ready", null, { timeout: 60000 });
    await page.mouse.move(30, 760);
    await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
    await expect(page.locator("#export-helper")).toHaveText(USES);

    const first = await paidExport(FILENAME_V1);
    const firstPath = "test-clips/t13-v1.mp4";
    await first.saveAs(firstPath);
    v1Sha = sha256(firstPath);
    await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
    await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);
    expect(downloadNames).toEqual([FILENAME_V1]);

    await page.evaluate(() => {
      window.__seen = [];
      window.Renderer.onChange((state) => { window.__seen.push(state); });
    });
    await drive.movePlace(page, LL, NEXT);
    const during = await page.evaluate(() => ({
      state: window.__renderer().state,
      balance: document.getElementById("token-balance").textContent,
    }));
    expect(during.state).toBe("waiting");
    expect(during.balance).toBe("9 Tokens");
    expect(downloadNames).toEqual([FILENAME_V1]);

    await page.waitForFunction(() => {
      const view = window.__renderer();
      return view.state === "ready"
        && window.__seen.indexOf("waiting") >= 0
        && window.__seen.indexOf("ready") > window.__seen.indexOf("waiting");
    }, null, { timeout: 60000 });
    await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
    expect(downloadNames).toEqual([FILENAME_V1]);

    await page.mouse.move(30, 760);
    await expect(page.locator("#export-helper")).toHaveText(USES);
    const pausedHelper = await page.locator("#export-helper").textContent();
    await page.mouse.click(174, 556);
    await expect(page.locator("#play-state")).toHaveAttribute("data-state", "playing");
    await page.waitForFunction(() => {
      const label = document.getElementById("frame-indicator");
      const frame = label ? Number(label.textContent.replace("Frame ", "")) : 0;
      return frame > 211;
    });
    const playingHelper = await page.locator("#export-helper").textContent();
    expect(playingHelper).toBe(pausedHelper);
    expect(playingHelper).toBe(USES);
    await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
    expect(downloadNames).toEqual([FILENAME_V1]);
    await page.mouse.click(174, 556);
    await expect(page.locator("#play-state")).toHaveAttribute("data-state", "paused");
    await expect(page.locator("#export-helper")).toHaveText(USES);
    await expect(page.locator("#token-balance")).toHaveText("9 Tokens");

    const second = await paidExport(FILENAME_V2);
    const secondPath = "test-clips/t13-v2.mp4";
    await second.saveAs(secondPath);
    v2Sha = sha256(secondPath);
    expect(v2Sha).not.toBe(v1Sha);
    await expect(page.locator("#token-balance")).toHaveText("8 Tokens");
    await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);
    expect(downloadNames).toEqual([FILENAME_V1, FILENAME_V2]);

    const info = probe(secondPath);
    const video = info.streams.find((stream) => stream.codec_type === "video");
    const spot = await page.evaluate(() => {
      const hand = window.Renderer.currentTraicer().handOff["Landing Location"];
      return { x: hand.x, y: hand.y };
    });
    const framePath = "test-clips/t13-v2-3.8.png";
    framePng(secondPath, 3.8, framePath);
    const landed = pixelNear(
      framePath,
      Math.round(spot.x * video.width),
      Math.round(spot.y * video.height)
    );
    expect(traiceColour(landed), landed.join(",") + " at " + spot.x + "," + spot.y).toBe(true);
  });

  test("T13-copy of v2", async () => {
    const pending = page.waitForEvent("download", { timeout: 3000 });
    await page.mouse.click(1206, 28);
    const download = await pending;
    expect(download.suggestedFilename()).toBe(FILENAME_V2);
    const copyPath = "test-clips/t13-v2-copy.mp4";
    await download.saveAs(copyPath);
    expect(sha256(copyPath)).toBe(v2Sha);
    await expect(page.locator("#token-balance")).toHaveText("8 Tokens");
    await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);
    expect(downloadNames).toEqual([FILENAME_V1, FILENAME_V2, FILENAME_V2]);
  });

  test("T13-Clip unchanged", async () => {
    expect(sha256(NAMED)).toBe(namedSha);
    const outside = urls.filter((url) => !isLocalRequest(url));
    expect(outside).toEqual([]);
    const storage = await page.evaluate(async () => ({
      local: Object.keys(localStorage),
      session: Object.keys(sessionStorage),
      cookie: document.cookie,
      databases: await indexedDB.databases(),
      caches: await caches.keys(),
      workers: (await navigator.serviceWorker.getRegistrations()).map((item) => item.scope),
    }));
    expect(storage.local).toEqual([]);
    expect(storage.session).toEqual([]);
    expect(storage.cookie).toBe("");
    expect(storage.databases).toEqual([]);
    expect(storage.caches).toEqual([]);
    expect(storage.workers).toEqual([]);
    await expect(page.locator("#token-balance")).toHaveText("8 Tokens");
    expect(v1Sha).not.toBe("");
    expect(v2Sha).not.toBe("");
  });
});

test("T13-e2e tool", async () => {
  test.setTimeout(180000);
  buildArc();
  const child = spawn(process.execPath, [
    "tools/e2e-amelia.js",
    "--clip", NAMED,
    "--it", "31",
    "--hang", "3",
    "--ibp", "440,400",
    "--ll", "612.8,265",
    "--out", "test-results/e2e",
  ], { cwd: process.cwd() });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => { stdout += chunk; });
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill("SIGKILL");
  }, 170000);
  const code = await new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });
  clearTimeout(timer);
  expect(timedOut, stdout + "\n" + stderr).toBe(false);
  expect(code, stdout + "\n" + stderr).toBe(0);
  const summary = JSON.parse(fs.readFileSync("test-results/e2e/summary.json", "utf8"));
  Object.keys(summary.checks).forEach((name) => {
    expect(summary.checks[name], name + "\n" + stdout + "\n" + stderr).toBe(true);
  });
  const proofDir = "proof/t13/e2e";
  fs.mkdirSync(proofDir, { recursive: true });
  [
    "1-impact.png",
    "2-apex.png",
    "3-landing.png",
    "4-open8.png",
    "5-traicer-frame.png",
    "summary.json",
  ].forEach((name) => {
    fs.copyFileSync(path.join("test-results/e2e", name), path.join(proofDir, name));
  });
});
