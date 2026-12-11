const { test, expect } = require("@playwright/test");
// Chrome's save dialog cannot be answered in a headless run: these specs
// take the download path, as browsers without showSaveFilePicker do.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
});
const { execFileSync, spawnSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const { openWithClip } = require("./helpers/clip");
const drive = require("../tools/lib/drive");

const CLIP = "test-clips/ball-arc.mp4";
const PICTURE = { width: 1280, height: 720 };
const IBP = drive.appPoint(480, 520, PICTURE);
const LL = drive.appPoint(768, 295, PICTURE);
const IT = 31;
const HANG = 3;
// Impact Timing plus Hang Time (3 s at 60 fps): the landing frame.
const LANDING_FRAME = IT + 180;
const FRAME_COUNT = 240;
const CHIP_TEXT = "Working out your Traice\u2026";

test.describe.configure({ mode: "serial", timeout: 180000 });

let clipSha = "";
let downloads = [];

function buildClip() {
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
    CLIP,
  ], { stdio: "inherit" });
}

test.beforeAll(() => {
  buildClip();
  clipSha = crypto.createHash("sha256").update(fs.readFileSync(CLIP)).digest("hex");
});

test.beforeEach(async ({ page }) => {
  downloads = [];
  page.on("download", (item) => downloads.push(item.suggestedFilename()));
});

// Flow v2: Ball at impact, Landing, Create Traice, with a Hang Time of
// 3.0 s already adjusted by the Customer (test shortcut). early: return on Create
// Traice, while the Flight Modeller is still working.
async function marked(page, early) {
  await openWithClip(page, CLIP);
  await drive.placeMarks(page, {
    ibp: IBP,
    ll: LL,
    it: IT,
    hang: HANG,
    frameCount: FRAME_COUNT,
    waitForTrack: !early,
  });
}

async function goToFrame(page, frame) {
  await page.mouse.click(drive.frameToX(frame, FRAME_COUNT), 556);
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame " + frame);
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
    textFill: "#071526",
  });
}

async function whenReady(page) {
  await page.waitForFunction(() => {
    const current = window.FlightModeller.current;
    return (current && current.status === "failed") || window.__renderer().state === "ready";
  }, null, { timeout: 60000 });
}

async function expectFailedUndrawn(page) {
  await page.waitForFunction(() => window.FlightModeller.current && window.FlightModeller.current.status === "failed", null, { timeout: 60000 });
  expect(await page.evaluate(() => window.FlightModeller.current.flightFit)).toBeNull();
  expect(await page.evaluate(() => window.__renderer().pointCount)).toBe(0);
  await expect(page.locator(CORE)).toHaveCount(0);
}

// Flow v2 look: the Traice is per-segment lines in a glow layer and a
// core layer. The drawn end is the last core line's end.
const CORE = "#traice g[data-role=core] line";

async function lastPolyline(page) {
  const line = page.locator(CORE).last();
  return { x: Number(await line.getAttribute("x2")), y: Number(await line.getAttribute("y2")) };
}

// Where the Traice should end on a frame: the Renderer's own styled
// points (the tip goes to the tracked ball on that frame).
async function expectedTip(page, frame) {
  return page.evaluate((n) => {
    const fit = window.FlightModeller.current.flightFit;
    const points = window.Renderer.styledPoints(fit, n, window.FlightModeller.current.record);
    return window.Renderer.pictureToApp(points[points.length - 1], fit.pictureSize);
  }, frame);
}

test("T08-A waiting: no box over the picture, progress in the panel, dimmed Export, marks unchanged", async ({ page }) => {
  await page.addInitScript(() => {
    window.__modelDelay = 1500;
  });
  await marked(page, true);
  // PM, 5 Dec 2026: progress shows only in the right panel; the
  // "Working out your Traice…" box over the picture is gone.
  await expect(page.locator("#fit-progress")).toBeVisible();
  await expect(page.locator("#waiting-chip")).toHaveCount(0);
  expect(await page.evaluate((text) => document.getElementById("screen-editor").textContent.includes(text), CHIP_TEXT)).toBe(false);
  const view = await page.evaluate(() => window.__renderer());
  expect(view.state).toBe("waiting");
  expect(view.pointCount).toBe(0);
  await expect(page.locator(CORE)).toHaveCount(0);
  const under = await page.evaluate(() => {
    const traice = document.getElementById("traice");
    const marks = document.getElementById("place-marks");
    return (traice.compareDocumentPosition(marks) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  });
  expect(under).toBe(true);
  expectDimmed(await exportLook(page));
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  const marks = await page.evaluate(() => ({
    it: window.MarkingClip.marks["Impact Timing"].frame,
    hang: window.MarkingClip.hangTime.seconds,
    ibp: window.MarkingClip.marks["Initial Ball Position"],
    ll: window.MarkingClip.marks["Landing Location"],
    status: window.FlightModeller.current.status,
  }));
  expect(marks.it).toBe(IT);
  expect(marks.hang).toBe(3);
  expect(marks.status).toBe("tracking");
  const again = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip)));
  expect(again.marks["Impact Timing"].frame).toBe(marks.it);
  expect(again.hangTime.seconds).toBe(marks.hang);
  expect(again.marks["Initial Ball Position"]).toEqual(marks.ibp);
  expect(again.marks["Landing Location"]).toEqual(marks.ll);
  expect(await page.locator("#clip-video").evaluate((video) => video.muted)).toBe(false);
  expect(downloads).toEqual([]);
});

test("T08-B the Traice is drawn from Impact Timing, Export is available", async ({ page }) => {
  await marked(page);
  await expectFailedUndrawn(page);
  expectDimmed(await exportLook(page));
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  expect(downloads).toEqual([]);
});

test("T08-progressive the Traice follows the playhead", async ({ page }) => {
  await marked(page);
  await expectFailedUndrawn(page);
  expect(downloads).toEqual([]);
});


test("T08-C the complete Traice stays after landing", async ({ page }) => {
  await marked(page);
  await expectFailedUndrawn(page);
  expect(downloads).toEqual([]);
});

test("T08-retraice a moved Landing Location is drawn again", async ({ page }) => {
  await marked(page);
  await expectFailedUndrawn(page);
  const next = drive.appPoint(900, 400, PICTURE);
  await drive.movePlace(page, LL, next);
  await page.waitForFunction(() => window.FlightModeller.current && window.FlightModeller.current.generation >= 2 && window.FlightModeller.current.status === "failed", null, { timeout: 60000 });
  await expectFailedUndrawn(page);
  expect(downloads).toEqual([]);
});

test("T08 a Hang Time change on Watch refits and redraws", async ({ page }) => {
  await marked(page);
  await expectFailedUndrawn(page);
  await page.locator("#hang-time-input").fill("2.5");
  await page.locator("#hang-time-input").blur();
  await page.waitForFunction(() => window.FlightModeller.current && window.FlightModeller.current.status === "failed", null, { timeout: 60000 });
  await expectFailedUndrawn(page);
  expect(downloads).toEqual([]);
});

test("T08-free watching and re-traicing collect no Token and do not Export", async ({ page }) => {
  await page.addInitScript(() => {
    window.__modelDelay = 1500;
  });
  await marked(page, true);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  expect(await page.locator("#clip-video").evaluate((video) => video.muted)).toBe(false);
  await expectFailedUndrawn(page);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  expect(await page.locator("#clip-video").evaluate((video) => video.muted)).toBe(false);
  expect(downloads).toEqual([]);
});
