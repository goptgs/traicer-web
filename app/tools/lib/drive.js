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


// marks.hang: a test shortcut for a Hang Time the Customer has already
// adjusted, so the first Flight Fit uses it and no estimate is made.
async function hangSeconds(page, marks) {
  if (marks.hang != null && marks.hang !== "") return Number(marks.hang);
  return null;
}

// On Watch, the Hang Time field.
async function setHang(page, seconds) {
  const input = page.locator("#hang-time-input");
  await input.fill(String(seconds));
  await input.blur();
}

/*
 * Flow v2 tabs (PM, 5 Dec 2026): one click per mark. Ball at Impact
 * (frame it, click ibp: on to Landing Spot), Landing Spot (click ll: on
 * to Review & Adjust, which makes the Traice). A test that names a Hang
 * Time has it put on the Clip before the landing click, as if the
 * Customer had entered it, so the first Flight Fit uses it and no
 * estimate is made. The track is the Flight Modeller's own: with too few
 * positions it fits the landing-only flight.
 */
async function placeMarks(page, marks) {
  const hang = await hangSeconds(page, marks);
  await goToFrame(page, marks.it, marks.frameCount);
  await page.mouse.click(marks.ibp[0], marks.ibp[1]);
  await page.waitForFunction(() => window.MarkingClip.flow.step === 2);
  if (!marks.autoplay) await page.evaluate(() => { window.__noAutoplay = true; });
  if (hang != null) {
    await page.evaluate((h) => {
      window.MarkingAssistant.setHangTime(window.MarkingClip, h);
      window.MarkingClip.hangEstimated = false;
    }, hang);
  }
  await page.mouse.click(marks.ll[0], marks.ll[1]);
  await page.waitForFunction(() => {
    const status = window.FlightModeller.current.status;
    return status === "tracking" || status === "fitted" || status === "failed";
  });
  if (marks.waitForTrack === false) return;
  await page.evaluate(() => window.FlightModeller.whenSettled().then((c) => c.status));
}

// Re-traice with a new Landing Location: back to the Landing Spot tab
// and one click on the new spot. (from is where the mark was; unused.)
async function movePlace(page, from, to) {
  await page.locator("#step-2").click();
  await page.waitForFunction(() => window.MarkingClip.flow.step === 2);
  await page.mouse.click(to[0], to[1]);
  await page.waitForFunction(() => window.MarkingClip.flow.step === 3);
}

// Review & Adjust: drag a mark (by its name) by its move tab, with real
// mouse moves, so that the mark lands on `to` (editor coordinates). The
// mark moves with the pointer by the same amount; the Traice is made again
// on release.
async function markCentre(page, name) {
  const ring = page.locator('[data-handle="' + name + '"] circle.mark-ring');
  return { x: Number(await ring.getAttribute("cx")), y: Number(await ring.getAttribute("cy")) };
}

async function dragMark(page, name, to) {
  const centre = await markCentre(page, name);
  const tab = await page.locator('[data-handle="' + name + '"] .drag-tab').boundingBox();
  const press = { x: tab.x + tab.width / 2, y: tab.y + tab.height / 2 };
  await page.mouse.move(press.x, press.y);
  await page.mouse.down();
  const end = { x: press.x + to[0] - centre.x, y: press.y + to[1] - centre.y };
  await page.mouse.move((press.x + end.x) / 2, (press.y + end.y) / 2, { steps: 4 });
  await page.mouse.move(end.x, end.y, { steps: 4 });
  await page.mouse.up();
}

module.exports = {
  startServer,
  openWithClip,
  appPoint,
  placeMarks,
  setHang,
  goToFrame,
  dragMark,
  markCentre,
  movePlace,
  frameToX,
};
