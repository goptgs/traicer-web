/*
 * Shared by the proof tools. Real mouse clicks only.
 * The picture window is the T-05 cover: 152,88 and 768×432.
 */
const { spawn } = require("node:child_process");
const http = require("node:http");
const path = require("node:path");
const { openWithClip } = require("../../tests/helpers/clip");

const root = path.join(__dirname, "..", "..");
const WINDOW_X = 152;
const WINDOW_Y = 88;
const WINDOW_W = 768;
const WINDOW_H = 432;

function frameToX(frame, frameCount) {
  return 196 + 712 * (frame - 1) / (frameCount - 1);
}

function appPoint(px, py, pictureSize) {
  const scale = Math.max(WINDOW_W / pictureSize.width, WINDOW_H / pictureSize.height);
  const drawnWidth = pictureSize.width * scale;
  const drawnHeight = pictureSize.height * scale;
  const offsetX = (WINDOW_W - drawnWidth) / 2;
  const offsetY = (WINDOW_H - drawnHeight) / 2;
  return [
    WINDOW_X + (px / pictureSize.width) * drawnWidth + offsetX,
    WINDOW_Y + (py / pictureSize.height) * drawnHeight + offsetY,
  ];
}

function waitForServer() {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    function attempt() {
      const request = http.get("http://127.0.0.1:4173/", (response) => {
        response.resume();
        resolve();
      });
      request.on("error", () => {
        if (Date.now() - started > 8000) reject(new Error("The static server did not start on 127.0.0.1:4173."));
        else setTimeout(attempt, 100);
      });
    }
    attempt();
  });
}

function startServer() {
  const child = spawn(process.execPath, [path.join(root, "tools/static-server.js")], {
    cwd: root,
    stdio: "ignore",
  });
  return waitForServer().then(() => ({
    stop() {
      child.kill();
    },
  }));
}

// Go to a frame with a click on the timeline, then wait for it.
async function goToFrame(page, frame, frameCount) {
  await page.mouse.click(frameToX(frame, frameCount), 556);
  await page.waitForFunction((n) => {
    const label = document.getElementById("frame-indicator");
    return !!(label && label.textContent === "Frame " + n);
  }, frame);
  await page.evaluate(() => window.__frameReady);
}

async function commitStep(page) {
  await page.waitForFunction(() => {
    const button = document.getElementById("step-commit");
    return !!(button && !button.hidden && !button.disabled);
  });
  await page.locator("#step-commit").click();
}

async function hangSeconds(page, marks) {
  if (marks.hang != null && marks.hang !== "") return Number(marks.hang);
  if (marks.lm == null) return null;
  const rate = await page.evaluate(() => window.__clipMetadata().frameRate);
  const seconds = (marks.lm - marks.it) * rate.denominator / rate.numerator;
  const tenths = Math.round(seconds * 10);
  return Math.min(10, Math.max(0.1, tenths / 10));
}

// On Watch, the Hang Time field.
async function setHang(page, seconds) {
  const input = page.locator("#hang-time-input");
  await input.fill(String(seconds));
  await input.blur();
}

// Click the ball on frames after Impact Timing, one frame per click
// (auto-step), until Done is enabled, then Done.
async function clickBall(page, points) {
  for (const point of points) {
    await page.mouse.click(point[0], point[1]);
  }
  await commitStep(page);
}

/*
 * Flow v2: 1 Ball at impact (frame it, click ibp, commit), 2 Landing
 * (click ll, Create Traice), 3 Watch. A test that names a Hang Time has
 * it put on the Clip before Create Traice, as if the Customer had entered
 * it, so the first Flight Fit uses it and no estimate is made. When the
 * track finds fewer than three positions, the ball is clicked on three
 * frames (marks.clicks, or points between ibp and ll).
 */
async function placeMarks(page, marks) {
  const hang = await hangSeconds(page, marks);
  await goToFrame(page, marks.it, marks.frameCount);
  await page.mouse.click(marks.ibp[0], marks.ibp[1]);
  await commitStep(page);
  await page.waitForFunction(() => window.MarkingClip.flow.step === 2);
  await page.mouse.click(marks.ll[0], marks.ll[1]);
  if (!marks.autoplay) await page.evaluate(() => { window.__noAutoplay = true; });
  if (hang != null) {
    await page.evaluate((h) => {
      window.MarkingAssistant.setHangTime(window.MarkingClip, h);
      window.MarkingClip.hangEstimated = false;
    }, hang);
  }
  await commitStep(page);
  await page.waitForFunction(() => {
    const status = window.FlightModeller.current.status;
    return status === "tracking" || status === "fitted" || status === "failed" || status === "needs-ball";
  });
  if (marks.waitForTrack === false) return;
  const settled = await page.evaluate(() => window.FlightModeller.whenSettled().then((c) => c.status));
  if (settled === "needs-ball" || settled === "failed") {
    const clicks = marks.clicks || [1, 2, 3].map((k) => [
      marks.ibp[0] + (marks.ll[0] - marks.ibp[0]) * k / 12,
      marks.ibp[1] - 12 * k,
    ]);
    await clickBall(page, clicks);
  }
}

// Re-traice with a new Landing Location: back to the Landing step, click
// the new spot, Create Traice. (from is where the mark was; unused.)
async function movePlace(page, from, to) {
  await page.locator("#step-2").click();
  await page.waitForFunction(() => window.MarkingClip.flow.step === 2);
  await page.mouse.click(to[0], to[1]);
  await commitStep(page);
}

module.exports = {
  startServer,
  openWithClip,
  appPoint,
  placeMarks,
  setHang,
  goToFrame,
  commitStep,
  clickBall,
  movePlace,
  frameToX,
};
