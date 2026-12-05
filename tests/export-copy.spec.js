const { test, expect } = require("@playwright/test");
// Chrome's save dialog cannot be answered in a headless run: these specs
// take the download path, as browsers without showSaveFilePicker do.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
});
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const { openWithClip, isLocalRequest } = require("./helpers/clip");
const drive = require("../tools/lib/drive");

const ARC = "test-clips/ball-arc.mp4";
const NAMED = "test-clips/2026.09.26 Test Hole 1 Shot 1 CLIP.mp4";
const LANDSCAPE = { width: 1280, height: 720 };
const FRAME_COUNT = 240;
const FILENAME = "2026.09.26 Test Hole 1 Shot 1 TrAIcer v1.mp4";
const USES = "Export uses 1 Token.";
const UNCHANGED = "Exported. Another copy of this Traicer, unchanged, does not use a Token.";
const OPEN_8 = "You have no Token, so this Traicer cannot be Exported.";
const LL = drive.appPoint(768, 295, LANDSCAPE);

test.describe.configure({ mode: "serial", timeout: 180000 });

let namedSha = "";

function buildArc() {
  fs.mkdirSync("test-clips", { recursive: true });
  fs.mkdirSync("proof/t12", { recursive: true });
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

test.beforeAll(() => {
  buildArc();
  namedSha = sha256(NAMED);
});

function watchConsole(page) {
  const logs = [];
  page.on("console", (message) => logs.push(message.type() + " " + message.text()));
  page.on("pageerror", (error) => logs.push("pageerror " + error.message));
  return logs;
}

async function ready(page) {
  await page.waitForFunction(() => window.__renderer().state === "ready", null, { timeout: 60000 });
}

async function markLandscape(page) {
  await openWithClip(page, NAMED);
  await drive.placeMarks(page, {
    ibp: drive.appPoint(480, 520, LANDSCAPE),
    ll: LL,
    it: 31,
    hang: 3,
    frameCount: FRAME_COUNT,
  });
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

// Flow v2: the button names the Token only when this Export would use one.
// A copy of the Traicer just Exported is free, so it reads "Export".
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

function expectDimmed(look) {
  expect(look).toEqual({
    disabled: "true",
    fill: "#0A1C2E",
    stroke: "#16344A",
    strokeWidth: "1",
    text: "Export (1 Token)",
    textFill: "#C9D8E3",
  });
}

async function paidExport(page, logs) {
  const downloadPromise = page.waitForEvent("download", { timeout: 30000 });
  await page.mouse.click(1206, 28);
  try {
    return await downloadPromise;
  } catch (err) {
    throw new Error(err.message + "\n" + logs.join("\n"));
  }
}

async function freeCopy(page) {
  const downloadPromise = page.waitForEvent("download", { timeout: 3000 });
  const started = Date.now();
  await page.mouse.click(1206, 28);
  const download = await downloadPromise;
  return { download, elapsed: Date.now() - started };
}

async function pageText(page) {
  return page.evaluate(() => document.documentElement.textContent);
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

test("T12-C2 copy is free", async ({ page }) => {
  const logs = watchConsole(page);
  const urls = [];
  page.on("request", (request) => urls.push(request.url()));
  await markLandscape(page);
  await ready(page);
  await page.mouse.move(30, 760);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await expect(page.locator("#export-helper")).toHaveText(USES);

  const first = await paidExport(page, logs);
  expect(first.suggestedFilename()).toBe(FILENAME);
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
  await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);
  expectAvailable(await exportLook(page));

  const firstPath = "test-clips/t12-first.mp4";
  await first.saveAs(firstPath);
  const firstSha = sha256(firstPath);

  const copy = await freeCopy(page);
  expect(copy.elapsed).toBeLessThanOrEqual(3000);
  expect(copy.download.suggestedFilename()).toBe(first.suggestedFilename());
  const copyPath = "test-clips/t12-copy.mp4";
  await copy.download.saveAs(copyPath);
  const copySha = sha256(copyPath);
  expect(copySha).toBe(firstSha);
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
  await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);
  await expect(page.locator("#export-reason")).toHaveCount(0);
  expect(await pageText(page)).not.toContain("This used 1 Token");
  expectAvailable(await exportLook(page));

  await page.mouse.move(30, 760);
  await page.screenshot({ path: "proof/t12/D-after-copy.png", animations: "disabled" });
  fs.writeFileSync("proof/t12/copy.json", JSON.stringify({
    first: { filename: first.suggestedFilename(), sha256: firstSha },
    copy: { filename: copy.download.suggestedFilename(), sha256: copySha },
    balanceBefore: "10 Tokens",
    balanceAfterFirstExport: "9 Tokens",
    balanceBeforeCopy: "9 Tokens",
    balanceAfter: "9 Tokens",
    copyElapsedMs: copy.elapsed,
    fixtureSha256: namedSha,
  }, null, 2) + "\n");

  const outside = urls.filter((url) => !isLocalRequest(url));
  expect(outside).toEqual([]);
  await expectStoredNothing(page);
});

test.describe("free at zero", () => {
  let context;
  let page;
  let logs;
  let firstSha = "";
  let firstName = "";

  test.beforeAll(async ({ browser }) => {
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
      window.__startTokens = 1;
    });
    logs = watchConsole(page);
  });

  test.afterAll(async () => {
    await context.close();
  });

  test("T12-43 free at 0", async () => {
    await markLandscape(page);
    await ready(page);
    await page.mouse.move(30, 760);
    await expect(page.locator("#token-balance")).toHaveText("1 Token");
    await expect(page.locator("#export-helper")).toHaveText(USES);

    const first = await paidExport(page, logs);
    expect(first.suggestedFilename()).toBe(FILENAME);
    firstName = first.suggestedFilename();
    const firstPath = "test-clips/t12-zero-first.mp4";
    await first.saveAs(firstPath);
    firstSha = sha256(firstPath);
    await expect(page.locator("#token-balance")).toHaveText("0 Tokens");
    await expect(page.locator("#token-balance")).toHaveAttribute("fill", "#FFD60A");
    await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);
    expectAvailable(await exportLook(page));
    await expect(page.locator("#export-reason")).toHaveCount(0);

    const copy = await freeCopy(page);
    expect(copy.elapsed).toBeLessThanOrEqual(3000);
    expect(copy.download.suggestedFilename()).toBe(firstName);
    const copyPath = "test-clips/t12-zero-copy.mp4";
    await copy.download.saveAs(copyPath);
    expect(sha256(copyPath)).toBe(firstSha);
    await expect(page.locator("#token-balance")).toHaveText("0 Tokens");
    await expect(page.locator("#token-balance")).toHaveAttribute("fill", "#FFD60A");
    await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);
    await expect(page.locator("#export-reason")).toHaveCount(0);
    expect(await pageText(page)).not.toContain("This used 1 Token");
    expectAvailable(await exportLook(page));

    await page.mouse.move(30, 760);
    await page.screenshot({ path: "proof/t12/zero-token-copy.png", animations: "disabled" });
    await expectStoredNothing(page);
  });

  test("T12-43 then a change at 0", async () => {
    const downloads = [];
    page.on("download", (item) => downloads.push(item.suggestedFilename()));
    await page.evaluate(() => {
      window.__seen = [];
      window.Renderer.onChange((state) => { window.__seen.push(state); });
    });
    const next = drive.appPoint(900, 400, LANDSCAPE);
    await drive.movePlace(page, LL, next);
    await page.mouse.move(30, 760);
    await page.waitForFunction((line) => {
      const view = window.__renderer();
      const helper = document.getElementById("export-helper");
      return view.state === "ready"
        && window.__seen.indexOf("waiting") >= 0
        && window.__seen.indexOf("ready") > window.__seen.indexOf("waiting")
        && !!(helper && helper.textContent === line);
    }, USES, { timeout: 60000 });

    await expect(page.locator("#export-reason")).toHaveCount(0);
    await expect(page.locator("#export-helper")).toHaveText(USES);
    expectDimmed(await exportLook(page));
    await expect(page.locator("#token-balance")).toHaveText("0 Tokens");
    await expect(page.locator("#token-balance")).toHaveAttribute("fill", "#FFD60A");

    const started = Date.now();
    await page.mouse.click(1206, 28);
    await expect(page.locator("#export-reason-text")).toHaveText(OPEN_8);
    await expect(page.locator("#export-helper")).toHaveCount(0);
    expectDimmed(await exportLook(page));
    const left = 2000 - (Date.now() - started);
    if (left > 0) await page.waitForTimeout(left);
    expect(downloads).toEqual([]);
    await expect(page.locator("#token-balance")).toHaveText("0 Tokens");
    expect(await pageText(page)).not.toContain("This used 1 Token");
    await expectStoredNothing(page);
    expect(firstName).toBe(FILENAME);
    expect(firstSha).not.toBe("");
  });
});

test("T12-playing the copy while the Clip is playing", async ({ page }) => {
  const logs = watchConsole(page);
  await markLandscape(page);
  await ready(page);
  await page.mouse.move(30, 760);

  const first = await paidExport(page, logs);
  expect(first.suggestedFilename()).toBe(FILENAME);
  const firstPath = "test-clips/t12-play-first.mp4";
  await first.saveAs(firstPath);
  const firstSha = sha256(firstPath);
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
  await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);

  await page.mouse.click(drive.frameToX(20, FRAME_COUNT), 556);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame 20");
  await expect(page.locator("#play-state")).toHaveAttribute("data-state", "paused");
  const pausedHelper = await page.locator("#export-helper").textContent();
  expect(pausedHelper).toBe(UNCHANGED);

  await page.mouse.click(174, 556);
  await expect(page.locator("#play-state")).toHaveAttribute("data-state", "playing");
  await page.waitForFunction(() => {
    const label = document.getElementById("frame-indicator");
    const frame = label ? Number(label.textContent.replace("Frame ", "")) : 0;
    return frame > 20;
  });
  const playingHelper = await page.locator("#export-helper").textContent();
  expect(playingHelper).toBe(pausedHelper);
  expectAvailable(await exportLook(page));

  const copy = await freeCopy(page);
  expect(copy.elapsed).toBeLessThanOrEqual(3000);
  expect(copy.download.suggestedFilename()).toBe(first.suggestedFilename());
  const copyPath = "test-clips/t12-play-copy.mp4";
  await copy.download.saveAs(copyPath);
  expect(sha256(copyPath)).toBe(firstSha);
  await expect(page.locator("#play-state")).toHaveAttribute("data-state", "playing");
  await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
  await expect(page.locator("#export-reason")).toHaveCount(0);
  expect(await pageText(page)).not.toContain("This used 1 Token");

  await page.mouse.click(174, 556);
  await expect(page.locator("#play-state")).toHaveAttribute("data-state", "paused");
  await expect(page.locator("#export-helper")).toHaveText(UNCHANGED);
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
  await expectStoredNothing(page);
});
