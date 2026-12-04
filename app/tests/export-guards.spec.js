const { test, expect } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const { openWithClip, isLocalRequest } = require("./helpers/clip");
const drive = require("../tools/lib/drive");

const ARC = "test-clips/ball-arc.mp4";
const NAMED = "test-clips/2026.09.26 Test Hole 1 Shot 1 CLIP.mp4";
const LANDSCAPE = { width: 1280, height: 720 };
const FRAME_COUNT = 240;
const OPEN_7 = "This Clip has no Traicer yet, so it cannot be Exported.";
const OPEN_8 = "You have no Token, so this Traicer cannot be Exported.";
const USES = "Export uses 1 Token.";
const FIVE_A = "Landing Moment is before Impact Timing in this Clip.";
const RECT = {
  x: "152",
  y: "628",
  width: "768",
  height: "36",
  rx: "8",
  ry: "8",
  fill: "#0D2438",
  stroke: "#FFD60A",
  "stroke-width": "1",
};
const TEXT_ATTRS = {
  id: "export-reason-text",
  x: "166",
  y: "658",
  "font-family": "Inter",
  "font-size": "12",
  "font-weight": "500",
  fill: "#E8F4FA",
};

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

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function pngSize(file) {
  const buf = fs.readFileSync(file);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

test.beforeAll(() => {
  fs.mkdirSync("proof/t11", { recursive: true });
  buildArc();
  namedSha = sha256(NAMED);
});

function watchDownloads(page) {
  const downloads = [];
  page.on("download", (item) => downloads.push(item.suggestedFilename()));
  return downloads;
}

async function ready(page) {
  await page.waitForFunction(() => window.__renderer().state === "ready", null, { timeout: 60000 });
}

async function markLandscape(page) {
  await openWithClip(page, NAMED);
  await drive.placeMarks(page, {
    ibp: drive.appPoint(480, 520, LANDSCAPE),
    ll: drive.appPoint(768, 295, LANDSCAPE),
    it: 31,
    lm: 211,
    frameCount: FRAME_COUNT,
  });
}

async function markFrame(page, rowX, rowY, frame) {
  await page.mouse.click(rowX, rowY);
  await page.mouse.click(drive.frameToX(frame, FRAME_COUNT), 556);
  await page.waitForFunction((n) => {
    const label = document.getElementById("frame-indicator");
    return !!(label && label.textContent === "Frame " + n);
  }, frame);
  await page.evaluate(() => window.__frameReady);
  await page.locator("#mark-this-frame").waitFor({ state: "visible" });
  await page.mouse.click(354, 606);
}

async function exportLook(page) {
  return page.locator("#export").evaluate((button) => {
    const rect = button.querySelector("rect");
    const text = button.querySelector("text");
    return {
      disabled: button.getAttribute("aria-disabled"),
      fill: rect.getAttribute("fill"),
      stroke: rect.getAttribute("stroke"),
      strokeWidth: rect.getAttribute("stroke-width"),
      text: text.textContent,
      textFill: text.getAttribute("fill"),
    };
  });
}

function expectDimmed(look) {
  expect(look).toEqual({
    disabled: "true",
    fill: "#0A1C2E",
    stroke: "#16344A",
    strokeWidth: "1",
    text: "Export",
    textFill: "#C9D8E3",
  });
}

function expectAvailable(look) {
  expect(look).toEqual({
    disabled: "false",
    fill: "#2EE8FF",
    stroke: null,
    strokeWidth: null,
    text: "Export",
    textFill: "#0A1A2C",
  });
}

async function reasonGeometry(page) {
  return page.locator("#export-reason").evaluate((group) => {
    function attrs(node) {
      const out = {};
      for (const attr of node.attributes) out[attr.name] = attr.value;
      return out;
    }
    const rect = group.querySelector("rect");
    const text = document.getElementById("export-reason-text");
    return {
      group: attrs(group),
      rect: attrs(rect),
      text: attrs(text),
      textValue: text.textContent,
      childTags: [...group.children].map((child) => child.tagName.toLowerCase()),
    };
  });
}

function expectGeometry(got, line) {
  expect(got.group).toEqual({ id: "export-reason" });
  expect(got.rect).toEqual(RECT);
  expect(got.text).toEqual(TEXT_ATTRS);
  expect(got.textValue).toBe(line);
  expect(got.childTags).toEqual(["rect", "text"]);
}

async function editorLines(page) {
  const text = await page.locator("#screen-editor").innerText();
  return text.split("\n").map((line) => line.trim()).filter(Boolean);
}

async function clickExport(page) {
  const started = Date.now();
  await page.mouse.click(1206, 28);
  return started;
}

async function expectNoDownloadSince(page, downloads, started) {
  expect(await page.locator("video").count()).toBe(1);
  const left = 2000 - (Date.now() - started);
  if (left > 0) await page.waitForTimeout(left);
  expect(downloads).toEqual([]);
  expect(await page.locator("video").count()).toBe(1);
}

async function expectStoredNothing(page) {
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
  expect(sha256(NAMED)).toBe(namedSha);
}

async function saveBand(page, stem, line, balance) {
  const full = "proof/t11/" + stem + ".png";
  const crop = "proof/t11/" + stem + "-band.png";
  await page.mouse.move(30, 760);
  await page.screenshot({ path: full, animations: "disabled" });
  await page.screenshot({
    path: crop,
    animations: "disabled",
    clip: { x: 140, y: 580, width: 800, height: 100 },
  });
  expect(pngSize(full)).toEqual({ width: 1280, height: 800 });
  expect(pngSize(crop)).toEqual({ width: 800, height: 100 });
  const geometry = await reasonGeometry(page);
  expectGeometry(geometry, line);
  fs.writeFileSync("proof/t11/" + stem + ".json", JSON.stringify({
    line: line,
    balance: balance,
    geometry: geometry,
    fixtureSha256: namedSha,
    full: pngSize(full),
    band: pngSize(crop),
  }, null, 2) + "\n");
  return geometry;
}

test("T11-B / U1 / E4 no Traicer keeps Export from happening", async ({ page }) => {
  const downloads = watchDownloads(page);
  await page.addInitScript(() => {
    window.__modelDelay = 3000;
  });
  await markLandscape(page);
  expect(await page.evaluate(() => window.__renderer().state)).toBe("waiting");
  expectDimmed(await exportLook(page));
  await expect(page.locator("#export-reason")).toHaveCount(0);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");

  const started = await clickExport(page);
  await expect(page.locator("#export-reason-text")).toHaveText(OPEN_7);
  await expect(page.locator("#export-helper")).toHaveCount(0);
  expectDimmed(await exportLook(page));
  await expectNoDownloadSince(page, downloads, started);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");

  await ready(page);
  await page.mouse.move(30, 760);
  await expect(page.locator("#export-reason")).toHaveCount(0);
  await expect(page.locator("#export-helper")).toHaveText(USES);
  expectAvailable(await exportLook(page));
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await expectStoredNothing(page);
  expect(downloads).toEqual([]);
});

test("T11-E3 no marks shows the OPEN 7 line and keeps the band shared", async ({ page }) => {
  const downloads = watchDownloads(page);
  await openWithClip(page, NAMED);
  await expect(page.locator("#hang-line-3")).toHaveText("are marked.");
  const before = await editorLines(page);
  expect(before.includes(OPEN_7)).toBe(false);
  expect(before.includes(FIVE_A)).toBe(false);

  const started = await clickExport(page);
  await expect(page.locator("#export-reason-text")).toHaveText(OPEN_7);
  await expect(page.locator("#export-helper")).toHaveCount(0);
  expectDimmed(await exportLook(page));
  const added = (await editorLines(page)).filter((line) => !before.includes(line));
  expect(added).toEqual([OPEN_7]);
  await expectNoDownloadSince(page, downloads, started);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");

  await page.mouse.click(1090, 173);
  await page.mouse.move(400, 300);
  await expect(page.locator("#place-hint")).toHaveText("Click on the picture to place Initial Ball Position.");
  await expect(page.locator("#export-reason")).toHaveCount(0);
  await page.mouse.move(30, 760);
  await expect(page.locator("#place-hint")).toHaveCount(0);
  await expect(page.locator("#export-reason-text")).toHaveText(OPEN_7);

  await markFrame(page, 1090, 231, 40);
  await expect(page.locator("#export-reason-text")).toHaveText(OPEN_7);
  await markFrame(page, 1090, 289, 10);
  await expect(page.locator("#message-5a-text")).toHaveText(FIVE_A);
  await expect(page.locator("#export-reason")).toHaveCount(0);
  await expect(page.locator("#screen-editor")).not.toContainText(OPEN_7);

  await page.mouse.click(drive.frameToX(10, FRAME_COUNT), 549);
  await page.locator("#selection-ui text").filter({ hasText: "Clear" }).click();
  await expect(page.locator("#message-5a-text")).toHaveCount(0);
  await expect(page.locator("#export-reason-text")).toHaveText(OPEN_7);
  await expect(page.locator("#hang-line-3")).toHaveText("are marked.");
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await expectStoredNothing(page);
  expect(downloads).toEqual([]);
});

test("T11-C / U2 no Token keeps Export from happening", async ({ page }) => {
  const downloads = watchDownloads(page);
  await page.addInitScript(() => {
    window.__startTokens = 0;
  });
  await markLandscape(page);
  await ready(page);
  await page.mouse.move(30, 760);
  await expect(page.locator("#token-balance")).toHaveText("0 Tokens");
  await expect(page.locator("#token-balance")).toHaveAttribute("fill", "#FFD60A");
  expectDimmed(await exportLook(page));
  await expect(page.locator("#export-reason")).toHaveCount(0);

  const started = await clickExport(page);
  await expect(page.locator("#export-reason-text")).toHaveText(OPEN_8);
  await expect(page.locator("#export-helper")).toHaveCount(0);
  expectDimmed(await exportLook(page));
  await expectNoDownloadSince(page, downloads, started);
  await expect(page.locator("#token-balance")).toHaveText("0 Tokens");
  await expect(page.locator("#token-balance")).toHaveAttribute("fill", "#FFD60A");

  const ll = drive.appPoint(768, 295, LANDSCAPE);
  await page.mouse.click(ll[0], ll[1]);
  await expect(page.locator("#export-reason-text")).toHaveText(OPEN_8);
  const move = await page.locator("#selection-ui text").filter({ hasText: "Move" }).boundingBox();
  expect(move).toBeTruthy();
  await page.mouse.click(move.x + move.width / 2, move.y + move.height / 2);
  await expect(page.locator("#export-reason-text")).toHaveText(OPEN_8);
  const next = drive.appPoint(900, 400, LANDSCAPE);
  await page.mouse.click(next[0], next[1]);
  await page.mouse.move(30, 760);
  await expect(page.locator("#place-hint")).toHaveCount(0);
  await expect(page.locator("#export-reason")).toHaveCount(0);

  await ready(page);
  await page.mouse.move(30, 760);
  await expect(page.locator("#export-reason")).toHaveCount(0);
  expectDimmed(await exportLook(page));
  await page.mouse.click(1206, 28);
  await expect(page.locator("#export-reason-text")).toHaveText(OPEN_8);
  await expect(page.locator("#token-balance")).toHaveText("0 Tokens");
  await expectStoredNothing(page);
  expect(downloads).toEqual([]);
});

test("T11-geometry the reason bar matches the 5a band", async ({ page, browser }) => {
  const downloads = watchDownloads(page);
  await page.addInitScript(() => {
    window.__modelDelay = 3000;
  });
  await markLandscape(page);
  expect(await page.evaluate(() => window.__renderer().state)).toBe("waiting");
  const started = await clickExport(page);
  await expect(page.locator("#export-reason-text")).toHaveText(OPEN_7);
  await saveBand(page, "B-no-traicer", OPEN_7, "10 Tokens");
  await expectNoDownloadSince(page, downloads, started);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await expectStoredNothing(page);

  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    locale: "en-US",
  });
  const other = await context.newPage();
  const otherDownloads = watchDownloads(other);
  try {
    await other.addInitScript(() => {
      window.__startTokens = 0;
    });
    await markLandscape(other);
    await ready(other);
    await other.mouse.move(30, 760);
    const otherStarted = await clickExport(other);
    await expect(other.locator("#export-reason-text")).toHaveText(OPEN_8);
    await expect(other.locator("#token-balance")).toHaveAttribute("fill", "#FFD60A");
    await saveBand(other, "C-no-token", OPEN_8, "0 Tokens");
    await expectNoDownloadSince(other, otherDownloads, otherStarted);
    await expect(other.locator("#token-balance")).toHaveText("0 Tokens");
    await expectStoredNothing(other);
  } finally {
    await context.close();
  }
});

test("T11-C1 no Token is collected and nothing is stored", async ({ page }) => {
  const downloads = watchDownloads(page);
  const urls = [];
  page.on("request", (request) => urls.push(request.url()));
  await openWithClip(page, NAMED);
  const started = await clickExport(page);
  await expect(page.locator("#export-reason-text")).toHaveText(OPEN_7);
  await expectNoDownloadSince(page, downloads, started);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await expect(page.locator("#hang-line-3")).toHaveText("are marked.");
  const outside = urls.filter((url) => !isLocalRequest(url));
  expect(outside).toEqual([]);
  await expectStoredNothing(page);
  expect(downloads).toEqual([]);
  expect(sha256(NAMED)).toBe(namedSha);
});
