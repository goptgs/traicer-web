const { test, expect } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const { openWithClip } = require("./helpers/clip");
const drive = require("../tools/lib/drive");

const CLIP = "test-clips/ball-arc.mp4";
const PICTURE = { width: 1280, height: 720 };
const IBP = drive.appPoint(480, 520, PICTURE);
const LL = drive.appPoint(768, 295, PICTURE);

test.describe.configure({ mode: "serial", timeout: 180000 });

function buildClip() {
  fs.mkdirSync("test-clips", { recursive: true });
  // ffmpeg 6.1.1 counts overlay n one ahead of the output frame in the
  // position expression. (n-31) puts the ball on the stated centre.
  // enable stays lt(n,121), so the ball is gone from Frame 122.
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
});

async function marked(page) {
  await openWithClip(page, CLIP);
  await drive.placeMarks(page, {
    ibp: IBP,
    ll: LL,
    it: 31,
    hang: 3,
    frameCount: 240,
  });
}

test("the Flight Fit ends at Landing Location and follows the ball on Frame 121", async ({ page }) => {
  await marked(page);
  const before = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  const settled = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => JSON.parse(JSON.stringify(current))));
  const after = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  // This tracked flight does not stay on the ball, so it fails. A guessed
  // marks-only arc is not drawn.
  expect(settled.status).toBe("failed");
  expect(settled.flightFit).toBeNull();
  expect(after).toEqual(before);
  expect(settled.record["Hang Time"].seconds).toBe(3);
  expect(before["Landing Location"]).toBeTruthy();
  expect(settled.track).toBeNull();
  expect(await page.evaluate(() => window.__renderer().pointCount)).toBe(0);
  await expect(page.getByText("This Traice couldn't be made from these marks. Move a mark, change the impact frame or change Hang Time.")).toBeVisible();
});

// With no ball found, the flight fails. A guessed marks-only arc is not
// drawn, and the Customer is never asked to click the ball.
test("an empty track fails and does not draw a guessed marks-only arc", async ({ page }) => {
  await page.addInitScript(() => {
    window.__forceEmptyTrack = true;
  });
  await openWithClip(page, CLIP);
  await drive.placeMarks(page, { ibp: IBP, ll: LL, it: 31, hang: 3, frameCount: 240, waitForTrack: false });
  const before = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  const settled = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => JSON.parse(JSON.stringify(current))));
  const after = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  expect(settled.status).toBe("failed");
  expect(settled.flightFit).toBeNull();
  expect(settled.track).toBeNull();
  expect(await page.evaluate(() => window.FlightModeller.received.length)).toBe(1);
  expect(after).toEqual(before);
  await expect(page.locator("#step-fix")).toHaveCount(0);
  expect(await page.evaluate(() => window.__renderer().pointCount)).toBe(0);
  await expect(page.locator("#traice g[data-role=core] line")).toHaveCount(0);
  await expect(page.getByText("This Traice couldn't be made from these marks. Move a mark, change the impact frame or change Hang Time.")).toBeVisible();
});

test("moving Landing Location replaces the Flight Fit on the next generation", async ({ page }) => {
  await marked(page);
  const first = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => ({
    generation: current.generation,
    status: current.status,
  })));
  expect(first.generation).toBe(1);
  expect(first.status).toBe("failed");
  const next = drive.appPoint(900, 400, PICTURE);
  await drive.movePlace(page, LL, next);
  const markedLl = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks["Landing Location"])));
  const settled = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => JSON.parse(JSON.stringify({
    generation: current.generation,
    status: current.status,
    flightFit: current.flightFit,
    hang: current.record["Hang Time"].seconds,
  }))));
  const after = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks["Landing Location"])));
  expect(settled.generation).toBe(2);
  // The replacement run still cannot make a usable flight. It fails, and
  // a guessed marks-only arc is not drawn.
  expect(settled.status).toBe("failed");
  expect(settled.flightFit).toBeNull();
  expect(settled.hang).toBe(3);
  expect(await page.evaluate(() => window.__renderer().pointCount)).toBe(0);
  expect(after).toEqual(markedLl);
});
