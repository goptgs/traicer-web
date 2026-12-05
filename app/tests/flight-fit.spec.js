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

function risesThenFalls(points) {
  let minIndex = 0;
  let index;
  for (index = 1; index < points.length; index += 1) {
    if (points[index].y < points[minIndex].y) minIndex = index;
  }
  if (minIndex <= 0 || minIndex >= points.length - 1) return false;
  for (index = 1; index <= minIndex; index += 1) {
    if (!(points[index].y < points[index - 1].y)) return false;
  }
  for (index = minIndex + 1; index < points.length; index += 1) {
    if (!(points[index].y > points[index - 1].y)) return false;
  }
  return true;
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
  expect(settled.status).toBe("fitted");
  expect(after).toEqual(before);
  expect(settled.record["Hang Time"].seconds).toBe(3);
  expect(settled.flightFit.endFrame).toBe(211);
  expect(before["Landing Location"]).toBeTruthy();
  const point = settled.flightFit.points.find((item) => item.frame === 121);
  expect(point).toBeTruthy();
  expect(Number.isFinite(point.x)).toBe(true);
  expect(Number.isFinite(settled.flightFit.params.rmsPx)).toBe(true);
  expect(settled.flightFit.params.launchSpeed).toBeGreaterThan(0);
  const last = settled.flightFit.points[settled.flightFit.points.length - 1];
  expect(last.frame).toBe(211);
  expect(last.x).toBe(settled.record["Landing Location"].x);
  expect(last.y).toBe(settled.record["Landing Location"].y);
  expect(settled.flightFit.points[0].frame).toBe(31);
  expect(settled.flightFit.points[0].x).toBe(settled.record["Initial Ball Position"].x);
  expect(settled.flightFit.points[0].y).toBe(settled.record["Initial Ball Position"].y);
});

test("an empty track asks for the ball; three clicks fit by the marks fallback with one apex", async ({ page }) => {
  await page.addInitScript(() => {
    window.__forceEmptyTrack = true;
  });
  await openWithClip(page, CLIP);
  await drive.placeMarks(page, { ibp: IBP, ll: LL, it: 31, hang: 3, frameCount: 240, waitForTrack: false });
  const before = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  const asked = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => JSON.parse(JSON.stringify(current))));
  expect(asked.status).toBe("needs-ball");
  expect(asked.track.points).toEqual([]);
  expect(asked.flightFit).toBeNull();
  await expect(page.locator("#step-instruction")).toHaveText("Click the ball");
  // The ball on Frames 32 to 34, one frame per click.
  const clicks = [32, 33, 34].map((frame) => {
    const t = (frame - 31) / 60;
    return drive.appPoint(480 + 120 * t - 8 * t * t, 520 - 300 * t + 75 * t * t, PICTURE);
  });
  await drive.clickBall(page, clicks);
  await page.waitForFunction(() => window.FlightModeller.received.length === 2);
  const settled = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => JSON.parse(JSON.stringify(current))));
  const after = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  expect(settled.status).toBe("fitted");
  expect(after).toEqual(before);
  expect(settled.record["Tracked Ball Positions"].map((item) => item.frame)).toEqual([32, 33, 34]);
  // Three positions are fewer than the four a track-led fit needs (MIN_TRACK).
  // The three are passed to the solve. These clicks move far slower than a
  // 3 s flight to this Landing Location can (about 100 px off it), so the
  // sanity check (PM, 4 Dec 2026) sets them aside and the flight is fitted
  // from the marks and Hang Time alone.
  expect(settled.flightFit.params.mode).toBe("marks");
  expect(settled.flightFit.params.trackRejected).toEqual(["off-track"]);
  expect(settled.flightFit.params.trackPointsUsed).toBe(0);
  expect(settled.flightFit.params.perspectiveShrink).toBe(true);
  expect(settled.flightFit.params.landingAngle).toBeGreaterThan(0);
  const points = settled.flightFit.points;
  expect(points[0].frame).toBe(31);
  expect(points[0].x).toBe(settled.record["Initial Ball Position"].x);
  expect(points[0].y).toBe(settled.record["Initial Ball Position"].y);
  const last = points[points.length - 1];
  expect(last.frame).toBe(211);
  expect(last.x).toBe(settled.record["Landing Location"].x);
  expect(last.y).toBe(settled.record["Landing Location"].y);
  expect(risesThenFalls(points)).toBe(true);
  expect(after["Landing Location"]).toEqual(before["Landing Location"]);
});

test("moving Landing Location replaces the Flight Fit on the next generation", async ({ page }) => {
  await marked(page);
  const first = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => ({
    generation: current.generation,
    x: current.flightFit.points[current.flightFit.points.length - 1].x,
  })));
  expect(first.generation).toBe(1);
  const next = drive.appPoint(900, 400, PICTURE);
  await drive.movePlace(page, LL, next);
  const markedLl = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks["Landing Location"])));
  const settled = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => JSON.parse(JSON.stringify({
    generation: current.generation,
    status: current.status,
    end: current.flightFit.points[current.flightFit.points.length - 1],
    ll: current.record["Landing Location"],
    hang: current.record["Hang Time"].seconds,
  }))));
  const after = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks["Landing Location"])));
  expect(settled.generation).toBe(2);
  expect(settled.status).toBe("fitted");
  expect(settled.hang).toBe(3);
  expect(settled.end.frame).toBe(211);
  expect(settled.end.x).toBe(settled.ll.x);
  expect(settled.end.y).toBe(settled.ll.y);
  expect(settled.end.x).not.toBe(first.x);
  expect(after).toEqual(markedLl);
});
