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

async function place(page, rowX, rowY, x, y) {
  await page.mouse.click(rowX, rowY);
  await page.mouse.click(x, y);
}

// Impact Timing: go to the frame, then click the Impact Timing row while
// the Clip is paused. The row marks the frame on show.
async function markFrame(page, rowX, rowY, frame, frameCount) {
  await page.mouse.click(frameToX(frame, frameCount), 556);
  await page.waitForFunction((n) => {
    const label = document.getElementById("frame-indicator");
    return !!(label && label.textContent === "Frame " + n);
  }, frame);
  await page.evaluate(() => window.__frameReady);
  await page.mouse.click(rowX, rowY);
  await page.waitForFunction((n) => {
    const clip = window.MarkingClip;
    const mark = clip && clip.marks && clip.marks["Impact Timing"];
    return !!(mark && mark.frame === n);
  }, frame);
}

async function hangSeconds(page, marks) {
  if (marks.hang != null && marks.hang !== "") return Number(marks.hang);
  const rate = await page.evaluate(() => window.__clipMetadata().frameRate);
  const seconds = (marks.lm - marks.it) * rate.denominator / rate.numerator;
  const tenths = Math.round(seconds * 10);
  return Math.min(10, Math.max(0.1, tenths / 10));
}

async function setHang(page, seconds) {
  const input = page.locator("#hang-time-input");
  await input.fill(String(seconds));
  await input.blur();
}

async function placeMarks(page, marks) {
  const hang = await hangSeconds(page, marks);
  await setHang(page, hang);
  await place(page, 1090, 173, marks.ibp[0], marks.ibp[1]);
  await place(page, 1090, 289, marks.ll[0], marks.ll[1]);
  await markFrame(page, 1090, 231, marks.it, marks.frameCount);
  await page.waitForFunction(() => {
    const status = window.FlightModeller.current.status;
    return status === "tracking" || status === "fitted" || status === "failed";
  });
}

// Move, then a click. The editor places a spot that way.
async function movePlace(page, from, to) {
  await page.mouse.click(from[0], from[1]);
  const move = await page.locator("#selection-ui text").filter({ hasText: "Move" }).boundingBox();
  if (!move) throw new Error("Move is not on screen.");
  await page.mouse.click(move.x + move.width / 2, move.y + move.height / 2);
  await page.mouse.click(to[0], to[1]);
}

module.exports = {
  startServer,
  openWithClip,
  appPoint,
  placeMarks,
  setHang,
  movePlace,
  frameToX,
};
