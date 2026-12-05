/*
 * Proof stills of the Traicer on the editor. Synthetic clips only.
 * The Builder runs the live proof on Jim's Amelia Clip separately.
 *
 * node tools/proof-preview.js --clip <f> --ibp ax,ay --ll ax,ay --it N [--hang S] --out <dir>
 * Hang Time is the Flight Modeller's estimate unless --hang is given.
 *
 * Writes A-waiting.png, B-paused-mid.png, B-playing.png,
 * C-after-landing.png and states.json.
 * A is taken with window.__modelDelay of 4000, so the waiting state is on screen.
 */
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const drive = require("./lib/drive");

function option(name) {
  const index = process.argv.indexOf("--" + name);
  if (index < 0) return null;
  return process.argv[index + 1] || null;
}

function required(name) {
  const value = option(name);
  if (!value) throw new Error("Missing --" + name);
  return value;
}

function pair(text) {
  const parts = text.split(",").map(Number);
  if (parts.length !== 2 || parts.some((value) => !Number.isFinite(value))) {
    throw new Error("Expected ax,ay and got " + text);
  }
  return parts;
}

async function goToFrame(page, frame, frameCount) {
  await page.mouse.click(drive.frameToX(frame, frameCount), 556);
  await page.waitForFunction((n) => {
    const label = document.getElementById("frame-indicator");
    return !!(label && label.textContent === "Frame " + n);
  }, frame);
  await page.evaluate(() => window.__frameReady);
}

async function main() {
  const clip = path.resolve(required("clip"));
  const ibp = pair(required("ibp"));
  const ll = pair(required("ll"));
  const it = Number(required("it"));
  const hang = option("hang");
  const out = path.resolve(required("out"));
  const server = await drive.startServer();
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      baseURL: "http://127.0.0.1:4173",
    });
    await page.addInitScript(() => {
      window.__modelDelay = 4000;
    });
    await drive.openWithClip(page, clip);
    const frameCount = await page.evaluate(() => window.__clipMetadata().frameCount);
    await drive.placeMarks(page, { ibp: ibp, ll: ll, it: it, hang: hang, frameCount: frameCount, waitForTrack: false });
    const waiting = await page.evaluate(() => window.__renderer());
    if (waiting.state !== "waiting") {
      throw new Error("State A was " + waiting.state + " instead of waiting.");
    }
    fs.mkdirSync(out, { recursive: true });
    await page.screenshot({ path: path.join(out, "A-waiting.png"), animations: "disabled" });
    const stateA = await page.evaluate(() => ({
      renderer: window.__renderer(),
      balance: document.getElementById("token-balance").textContent,
      exportDisabled: document.getElementById("export").getAttribute("aria-disabled"),
    }));

    await page.waitForFunction(() => window.__renderer().state === "ready", null, { timeout: 60000 });
    const landingFrame = await page.evaluate(() => window.FlightModeller.current.flightFit.endFrame);
    const mid = Math.round((it + landingFrame) / 2);
    await goToFrame(page, mid, frameCount);
    await page.screenshot({ path: path.join(out, "B-paused-mid.png"), animations: "disabled" });
    const stateB = await page.evaluate(() => ({
      frame: document.getElementById("frame-indicator").textContent,
      renderer: window.__renderer(),
    }));

    await goToFrame(page, 1, frameCount);
    await page.mouse.click(174, 556);
    await page.waitForFunction((limit) => {
      const label = document.getElementById("frame-indicator");
      const video = document.getElementById("clip-video");
      if (!label || !video) return false;
      const frame = Number(label.textContent.replace("Frame ", ""));
      return frame > limit && !video.paused;
    }, mid, { timeout: 20000 });
    const playing = await page.evaluate(() => ({
      indicator: document.getElementById("frame-indicator").textContent,
      drawnTo: window.__renderer().drawnTo,
    }));
    await page.screenshot({ path: path.join(out, "B-playing.png"), animations: "disabled" });

    await page.waitForFunction((n) => {
      const label = document.getElementById("frame-indicator");
      const word = document.getElementById("play-state");
      return !!(label && word && label.textContent === "Frame " + n && word.getAttribute("data-state") === "paused");
    }, frameCount, { timeout: 20000 });
    await page.screenshot({ path: path.join(out, "C-after-landing.png"), animations: "disabled" });
    const stateC = await page.evaluate(() => ({
      frame: document.getElementById("frame-indicator").textContent,
      renderer: window.__renderer(),
      chip: !!document.getElementById("waiting-chip"),
    }));

    const states = {
      clip: path.basename(clip),
      impactTiming: it,
      landingFrame: landingFrame,
      frameCount: frameCount,
      mid: mid,
      A: Object.assign({ file: "A-waiting.png" }, stateA),
      "B-paused-mid": Object.assign({ file: "B-paused-mid.png" }, stateB),
      "B-playing": {
        file: "B-playing.png",
        indicator: playing.indicator,
        drawnTo: playing.drawnTo,
      },
      C: Object.assign({ file: "C-after-landing.png" }, stateC),
    };
    fs.writeFileSync(path.join(out, "states.json"), JSON.stringify(states, null, 2) + "\n");
    process.stdout.write("Wrote proof stills to " + out + "\n");
  } finally {
    await browser.close();
    server.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
