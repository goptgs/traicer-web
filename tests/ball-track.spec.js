const { test, expect } = require("@playwright/test");
// Chrome's save dialog cannot be answered in a headless run: these specs
// take the download path, as browsers without showSaveFilePicker do.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
});
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const { openWithClip, isLocalRequest } = require("./helpers/clip");
const drive = require("../tools/lib/drive");

const CLIP = "test-clips/ball-arc.mp4";
const PICTURE = { width: 1280, height: 720 };
const IBP = drive.appPoint(480, 520, PICTURE);
const LL = drive.appPoint(768, 295, PICTURE);

test.describe.configure({ mode: "serial", timeout: 180000 });

let clipSha = "";

function truth(frame) {
  const t = Math.max(0, (frame - 31) / 60);
  return {
    x: 480 + 120 * t - 8 * t * t,
    y: 520 - 300 * t + 75 * t * t,
  };
}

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
  clipSha = crypto.createHash("sha256").update(fs.readFileSync(CLIP)).digest("hex");
});

// Flow v2: returns on the Landing Spot click, while the Flight Modeller tracks.
async function marked(page) {
  await openWithClip(page, CLIP);
  await drive.placeMarks(page, {
    ibp: IBP,
    ll: LL,
    it: 31,
    hang: 3,
    frameCount: 240,
    waitForTrack: false,
  });
}

function editorWithoutTraice(page) {
  return page.evaluate(() => {
    const root = document.getElementById("screen-editor").cloneNode(true);
    const traice = root.querySelector("#traice");
    if (traice) while (traice.firstChild) traice.removeChild(traice.firstChild);
    const chip = root.querySelector("#waiting-chip");
    if (chip) chip.remove();
    const helper = root.querySelector("#export-helper");
    if (helper) helper.remove();
    // Flow v2: the Review & Adjust panel moves from progress to the Hang
    // Time field, and the handles appear, when the Flight Fit arrives.
    root.querySelectorAll("#step-title, #step-instruction, #fit-progress, #hang-time-label, #hang-time-input, #hang-time-unit, #hang-time-up, #hang-time-down, #step-fix, #export-progress, #step-commit, #track-dots, #step-header, #step-note, #place-marks, #thumbnail-ready")
      .forEach((node) => node.remove());
    root.querySelectorAll("[id^=fade-after]")
      .forEach((node) => node.remove());
    root.querySelectorAll("[id^=hang-time]").forEach((node) => node.remove());
    const button = root.querySelector("#export");
    if (button) {
      button.setAttribute("aria-disabled", "true");
      const rect = button.querySelector("rect");
      const text = button.querySelector("text");
      if (rect) {
        rect.setAttribute("fill", "#0A1C2E");
        rect.setAttribute("stroke", "#16344A");
        rect.setAttribute("stroke-width", "1");
      }
      if (text) {
        text.setAttribute("fill", "#C9D8E3");
        text.textContent = "Export";
      }
    }
    return root.innerHTML;
  });
}

test("the Flight Modeller tracks the ball from the seed and does not move a mark", async ({ page }) => {
  const urls = [];
  page.on("request", (request) => urls.push(request.url()));
  await marked(page);
  const before = await page.evaluate(() => ({
    marks: JSON.parse(JSON.stringify(window.MarkingClip.marks)),
    received: window.FlightModeller.received.length,
    status: window.FlightModeller.current.status,
  }));
  const beforeHtml = await editorWithoutTraice(page);
  expect(before.status).toBe("tracking");
  expect(before.received).toBe(1);
  const settled = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => JSON.parse(JSON.stringify(current))));
  // T-08 draws the Traice when the Flight Fit arrives, and enables Export.
  // The marks and the rest of the editor stay as they were.
  expect(await editorWithoutTraice(page)).toBe(beforeHtml);
  const after = await page.evaluate(() => ({
    marks: JSON.parse(JSON.stringify(window.MarkingClip.marks)),
    received: window.FlightModeller.received.length,
  }));
  expect(after.marks).toEqual(before.marks);
  expect(after.received).toBe(1);
  expect(settled.status).toBe("fitted");
  expect(settled.track.stopReason).toBe("not-visible");
  expect(Math.abs(settled.track.lastFrame - 121)).toBeLessThanOrEqual(1);
  const covered = new Set();
  settled.track.points.forEach((point) => {
    const centre = truth(point.frame);
    const x = point.x * PICTURE.width;
    const y = point.y * PICTURE.height;
    expect(Math.hypot(x - centre.x, y - centre.y), "frame " + point.frame).toBeLessThanOrEqual(2.5);
    if (point.frame >= 32 && point.frame <= 121) covered.add(point.frame);
  });
  expect(covered.size).toBeGreaterThanOrEqual(85);
  expect(crypto.createHash("sha256").update(fs.readFileSync(CLIP)).digest("hex")).toBe(clipSha);
  urls.forEach((url) => {
    expect(isLocalRequest(url) || url.startsWith("blob:"), url).toBe(true);
  });
});

test("a new Ball at Impact while tracking: the next Landing Spot click tracks from the new seed", async ({ page }) => {
  await marked(page);
  const during = await page.evaluate(() => ({
    status: window.FlightModeller.current.status,
    generation: window.FlightModeller.current.generation,
  }));
  expect(during.status).toBe("tracking");
  expect(during.generation).toBe(1);
  await page.locator("#step-1").click();
  await drive.goToFrame(page, 31, 240);
  await page.mouse.click(200, 148);
  await expect(page.locator("#step-2")).toHaveAttribute("aria-current", "step");
  expect(await page.evaluate(() => window.FlightModeller.received.length)).toBe(1);
  await page.mouse.click(LL[0], LL[1]);
  const settled = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => JSON.parse(JSON.stringify(current))));
  expect(settled.generation).toBe(2);
  // Nothing to follow from that seed: the landing-only flight; the
  // Customer is not asked to click the ball (PM, 5 Dec 2026).
  expect(settled.status).toBe("fitted");
  expect(settled.track.seed.x).toBeCloseTo(80, 0);
  expect(settled.track.seed.y).toBeCloseTo(100, 0);
  expect(settled.track.points).toEqual([]);
  expect(settled.track.stopReason).toBe("not-visible");
  await expect(page.locator("#step-instruction")).toHaveText("Drag a mark to move it. The Traice redraws when you let go.");
});

// PM, 5 Dec 2026 (Jim's Everglades H1S2): a track the Flight Fit threw
// out was still stored on the Clip, so every redo handed the junk back and
// never tracked again.
test("a track the Flight Fit throws out is not kept on the Clip, so a redo tracks again", async ({ page }) => {
  await openWithClip(page, CLIP);
  await drive.placeMarks(page, {
    ibp: IBP,
    // Nowhere near where the tracked ball comes down: the fit falls back
    // to the landing-only flight.
    ll: drive.appPoint(150, 690, PICTURE),
    it: 31,
    hang: 3,
    frameCount: 240,
    waitForTrack: false,
  });
  const settled = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => JSON.parse(JSON.stringify({
    status: current.status,
    tracked: current.track.points.length,
    rejected: current.flightFit.params.trackRejected || null,
    used: current.flightFit.params.trackPointsUsed,
  }))));
  expect(settled.status).toBe("fitted");
  expect(settled.tracked).toBeGreaterThan(50);
  expect(settled.rejected).not.toBeNull();
  expect(settled.used).toBe(0);
  expect(await page.evaluate(() => window.MarkingAssistant.trackedBallPositions(window.MarkingClip).length)).toBe(0);
  // What the next hand-off carries: no positions, so the Flight Modeller
  // tracks the Clip again.
  const again = await page.evaluate(() => {
    const record = window.MarkingHandOff.handOffRecord(window.MarkingClip, window.FlightModeller.received[0].Clip);
    return record ? (record["Tracked Ball Positions"] || []).length : -1;
  });
  expect(again).toBe(0);
});
