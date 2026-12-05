/*
 * The single command the PM and Jim run.
 *
 * node tools/e2e-amelia.js --clip "<path>/2026.09.26 Amelia Hole 1 Shot 1 CLIP.mp4" --it 318 --hang 2.3 --ibp 501,336 --ll 623,294 --out proof-live/e2e [--move-ll 6,0] [--headed]
 *
 * Run 1 starts at 10 Tokens. It hands in the Clip, places Initial Ball
 * Position, Impact Timing and Landing Location, and enters Hang Time.
 * It saves stills of the impact frame, the apex frame and the landing
 * frame, then Exports v1, takes a free copy, moves Landing Location,
 * and Exports v2.
 *
 * Run 2 is a new page at 1 Token. It Exports v1, takes a free copy at 0,
 * moves Landing Location, and chooses Export. That shows the OPEN 8 line
 * and downloads nothing.
 *
 * The Clip file is only read. Its sha256 is checked before and after.
 * Downloads go under --out/downloads/. The directory is created fresh.
 */
const { spawn, execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");
const ExportRules = require("../src/export-rules");
const drive = require("./lib/drive");

const root = path.join(__dirname, "..");
const OPEN_8 = "You have no Token, so this Traicer cannot be Exported.";
const UNCHANGED = "Unchanged: uses no Token";

const CHECK_NAMES = [
  "clipUnchanged",
  "run1Impact",
  "run1Apex",
  "run1Landing",
  "run1V1Balance",
  "run1V1Filename",
  "run1CopyName",
  "run1CopySha",
  "run1CopyBalance",
  "run1CopyFast",
  "run1RetraiceSeen",
  "run1RetraiceBalance",
  "run1V2Balance",
  "run1V2Filename",
  "run2V1Balance",
  "run2V1Filename",
  "run2CopyName",
  "run2CopySha",
  "run2CopyBalance",
  "run2CopyFast",
  "run2ExportAvailable",
  "run2Open8",
  "run2NoDownload",
  "downloadsSaved",
  "probeCodec",
  "probeAspect",
  "probeDuration",
  "probeAudio",
  "frameExtracted",
  "noPageError",
];

function option(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  if (index < 0) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) return fallback;
  return value;
}

function flag(name) {
  return process.argv.indexOf("--" + name) >= 0;
}

function required(name) {
  const value = option(name, null);
  if (!value) throw new Error("Missing --" + name);
  return value;
}

function pair(text, label) {
  const parts = String(text).split(",").map(Number);
  if (parts.length !== 2 || parts.some((value) => !Number.isFinite(value))) {
    throw new Error(label + " expected ax,ay and got " + text);
  }
  return parts;
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function probe(file) {
  return JSON.parse(execFileSync("ffprobe", [
    "-v", "error",
    "-show_format",
    "-show_streams",
    "-of", "json",
    file,
  ], { encoding: "utf8" }));
}

function videoStream(info) {
  return info.streams.find((stream) => stream.codec_type === "video") || null;
}

function audioStream(info) {
  return info.streams.find((stream) => stream.codec_type === "audio") || null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function portUp() {
  return new Promise((resolve) => {
    const request = http.get("http://127.0.0.1:4173/", (response) => {
      response.resume();
      resolve(true);
    });
    request.on("error", () => resolve(false));
    request.setTimeout(400, () => {
      request.destroy();
      resolve(false);
    });
  });
}

async function ensureServer() {
  if (await portUp()) return { stop() {} };
  const child = spawn(process.execPath, [path.join(root, "tools/static-server.js")], {
    cwd: root,
    stdio: "ignore",
  });
  const started = Date.now();
  while (Date.now() - started < 8000) {
    if (await portUp()) {
      return {
        stop() {
          child.kill();
        },
      };
    }
    await sleep(100);
  }
  child.kill();
  throw new Error("The static server did not start on 127.0.0.1:4173.");
}

async function text(page, selector) {
  return page.locator(selector).textContent();
}

async function exportPaint(page) {
  return page.locator("#export").evaluate((button) => {
    const rect = button.querySelector("rect");
    return {
      disabled: button.getAttribute("aria-disabled"),
      fill: rect ? rect.getAttribute("fill") : null,
    };
  });
}

async function goToFrame(page, frame, frameCount) {
  await page.mouse.click(drive.frameToX(frame, frameCount), 556);
  await page.waitForFunction((n) => {
    const label = document.getElementById("frame-indicator");
    return !!(label && label.textContent === "Frame " + n);
  }, frame);
  await page.evaluate(() => window.__frameReady);
}

async function saveDownload(page, dir, label) {
  const started = Date.now();
  const pending = page.waitForEvent("download", { timeout: 180000 });
  await page.mouse.click(856, 605);
  const download = await pending;
  const filename = download.suggestedFilename();
  const dest = path.join(dir, label, filename);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await download.saveAs(dest);
  return {
    label: label,
    filename: filename,
    path: dest,
    sha256: sha256(dest),
    elapsed: Date.now() - started,
  };
}

function aspectClose(width, height, clipWidth, clipHeight) {
  const got = width / height;
  const want = clipWidth / clipHeight;
  return Math.abs(got - want) / want <= 0.005;
}

function printTable(checks) {
  const width = CHECK_NAMES.reduce((max, name) => Math.max(max, name.length), 0);
  CHECK_NAMES.forEach((name) => {
    const mark = checks[name] ? "pass" : "FAIL";
    process.stdout.write(name.padEnd(width + 2) + mark + "\n");
  });
}

async function main() {
  const clip = path.resolve(required("clip"));
  const out = path.resolve(required("out"));
  const it = Number(option("it", "318"));
  const hang = Number(option("hang", "2.3"));
  const ibp = pair(option("ibp", "501,336"), "--ibp");
  const ll = pair(option("ll", "623,294"), "--ll");
  const move = pair(option("move-ll", "6,0"), "--move-ll");
  const headed = flag("headed");
  if (!Number.isFinite(it) || !Number.isFinite(hang)) throw new Error("--it is a frame number and --hang is seconds.");
  if (!fs.existsSync(clip)) throw new Error("Clip not found: " + clip);
  if (out === path.parse(out).root || clip === out || clip.startsWith(out + path.sep)) {
    throw new Error("--out would cover the Clip.");
  }

  const checks = {};
  CHECK_NAMES.forEach((name) => { checks[name] = false; });
  const values = {
    clip: path.basename(clip),
    it: it,
    hang: hang,
    ibp: ibp,
    ll: ll,
    moveLl: move,
    headed: headed,
  };
  const saved = [];
  const pageErrors = [];
  let run1Downloads = 0;
  let server = null;
  let browser = null;
  const shaBefore = sha256(clip);
  values.sha256Before = shaBefore;

  try {
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out, { recursive: true });
    const downloadsDir = path.join(out, "downloads");
    server = await ensureServer();
    browser = await chromium.launch({ channel: "chrome", headless: !headed });
    const clipInfo = probe(clip);
    const clipVideo = videoStream(clipInfo);
    const clipAudio = audioStream(clipInfo);
    if (!clipVideo) throw new Error("The Clip has no picture stream.");
    const clipDuration = Number(clipInfo.format.duration);
    values.clipHasAudio = !!clipAudio;
    values.clipProbe = {
      width: clipVideo.width,
      height: clipVideo.height,
      duration: clipDuration,
      codec: clipVideo.codec_name,
    };

    const context1 = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      locale: "en-US",
      acceptDownloads: true,
      baseURL: "http://127.0.0.1:4173",
    });
    const page = await context1.newPage();
    await page.addInitScript(() => { window.showSaveFilePicker = undefined; }); // download path, as without a save dialog
    page.setDefaultTimeout(120000);
    page.on("pageerror", (error) => pageErrors.push(String(error)));
    page.on("download", () => { run1Downloads += 1; });
    await drive.openWithClip(page, clip);
    const meta = await page.evaluate(() => window.__clipMetadata());
    const frameCount = meta.frameCount;
    const fps = meta.frameRate.numerator / meta.frameRate.denominator;
    values.frameCount = frameCount;
    values.frameRate = meta.frameRate;

    await drive.placeMarks(page, {
      ibp: ibp,
      ll: ll,
      it: it,
      hang: hang,
      frameCount: frameCount,
    });
    await page.waitForFunction(() => window.__renderer().state === "ready", null, { timeout: 180000 });
    const flight = await page.evaluate(() => {
      const current = window.FlightModeller.current;
      const params = current.flightFit.params;
      return {
        mode: params.mode,
        trackedCount: params.trackedCount,
        outliersDropped: params.outliersDropped,
        outlierFrames: params.outlierFrames,
        trackPointsUsed: params.trackPointsUsed,
        lastTrackedFrame: params.lastTrackedFrame,
        rmsPx: params.rmsPx,
        launchSpeed: params.launchSpeed,
        launchAngle: params.launchAngle,
        backspin: params.backspin,
        sidespin: params.sidespin,
        direction: params.direction,
        camera: params.camera,
        apexFrame: params.apexFrame,
        worldApexTime: params.worldApexTime,
        midHangTime: params.hangTime / 2,
        lateApex: params.lateApex,
        steeperDescent: params.steeperDescent,
        landingAngle: params.landingAngle,
        groundGapAtHang: params.groundGapAtHang,
        blendGapPx: params.blendGapPx,
        landingFrame: params.landingFrame,
        hangTime: params.hangTime,
        units: Object.assign({
          apexFrame: "frame",
          landingFrame: "frame",
          lastTrackedFrame: "frame",
          midHangTime: "s",
          groundGapAtHang: "m",
          blendGapPx: "picture px",
          camera: { height: "m", pitch: "degrees", verticalFov: "degrees", ballDepth: "m" },
        }, params.units),
      };
    });
    values.flight = flight;
    await page.mouse.move(30, 760);
    await goToFrame(page, it, frameCount);
    await page.screenshot({ path: path.join(out, "1-impact.png"), animations: "disabled" });
    checks.run1Impact = await page.evaluate((n) => {
      const label = document.getElementById("frame-indicator");
      return !!(label && label.textContent === "Frame " + n && window.__renderer().state === "ready");
    }, it);
    await goToFrame(page, flight.apexFrame, frameCount);
    await page.screenshot({ path: path.join(out, "2-apex.png"), animations: "disabled" });
    checks.run1Apex = await page.evaluate((n) => {
      const label = document.getElementById("frame-indicator");
      return !!(label && label.textContent === "Frame " + n);
    }, flight.apexFrame);
    await goToFrame(page, flight.landingFrame, frameCount);
    await page.screenshot({ path: path.join(out, "3-landing.png"), animations: "disabled" });
    checks.run1Landing = await page.evaluate((n) => {
      const label = document.getElementById("frame-indicator");
      return !!(label && label.textContent === "Frame " + n);
    }, flight.landingFrame);

    const beforeV1 = await text(page, "#token-balance");
    const v1 = await saveDownload(page, downloadsDir, "run1-v1");
    saved.push(v1);
    const afterV1 = await text(page, "#token-balance");
    const v1Name = ExportRules.filename(path.basename(clip), 1);
    checks.run1V1Balance = beforeV1 === "10 Tokens" && afterV1 === "9 Tokens";
    checks.run1V1Filename = v1.filename === v1Name;
    values.run1V1 = { before: beforeV1, after: afterV1, filename: v1.filename, sha256: v1.sha256 };

    await page.mouse.move(30, 760);
    const copyHelper = await text(page, "#export-helper");
    const copy = await saveDownload(page, downloadsDir, "run1-copy");
    saved.push(copy);
    const afterCopy = await text(page, "#token-balance");
    checks.run1CopyName = copy.filename === v1.filename;
    checks.run1CopySha = copy.sha256 === v1.sha256;
    checks.run1CopyBalance = afterCopy === "9 Tokens" && copyHelper === UNCHANGED;
    checks.run1CopyFast = copy.elapsed <= 3000;
    values.run1Copy = {
      filename: copy.filename,
      sha256: copy.sha256,
      balance: afterCopy,
      helper: copyHelper,
      elapsed: copy.elapsed,
    };

    await page.evaluate(() => {
      window.__seen = [];
      window.Renderer.onChange((state) => { window.__seen.push(state); });
    });
    const seenDownloads = run1Downloads;
    await drive.movePlace(page, ll, [ll[0] + move[0], ll[1] + move[1]]);
    // The re-traice can finish within a frame or two (a fixed Hang Time
    // fit, no tracking): look for the waiting state in what was seen.
    await page.waitForFunction(() => window.__seen.indexOf("waiting") >= 0, null, { timeout: 10000 });
    const waitingBalance = await text(page, "#token-balance");
    await page.waitForFunction(() => {
      const view = window.__renderer();
      return view.state === "ready"
        && window.__seen.indexOf("waiting") >= 0
        && window.__seen.indexOf("ready") > window.__seen.indexOf("waiting");
    }, null, { timeout: 180000 });
    const readyBalance = await text(page, "#token-balance");
    checks.run1RetraiceSeen = true;
    checks.run1RetraiceBalance = waitingBalance === "9 Tokens" && readyBalance === "9 Tokens" && run1Downloads === seenDownloads;
    values.retraice = { waitingBalance: waitingBalance, readyBalance: readyBalance };

    const beforeV2 = await text(page, "#token-balance");
    const v2 = await saveDownload(page, downloadsDir, "run1-v2");
    saved.push(v2);
    const afterV2 = await text(page, "#token-balance");
    const v2Name = ExportRules.filename(path.basename(clip), 2);
    checks.run1V2Balance = beforeV2 === "9 Tokens" && afterV2 === "8 Tokens";
    checks.run1V2Filename = v2.filename === v2Name;
    values.run1V2 = { before: beforeV2, after: afterV2, filename: v2.filename, sha256: v2.sha256 };
    await context1.close();

    const context2 = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      locale: "en-US",
      acceptDownloads: true,
      baseURL: "http://127.0.0.1:4173",
    });
    const page2 = await context2.newPage();
    await page2.addInitScript(() => { window.showSaveFilePicker = undefined; }); // download path, as without a save dialog
    page2.setDefaultTimeout(120000);
    page2.on("pageerror", (error) => pageErrors.push(String(error)));
    await page2.addInitScript(() => {
      window.__startTokens = 1;
    });
    const run2Downloads = [];
    page2.on("download", (item) => run2Downloads.push(item.suggestedFilename()));
    await drive.openWithClip(page2, clip);
    const frameCount2 = await page2.evaluate(() => window.__clipMetadata().frameCount);
    await drive.placeMarks(page2, {
      ibp: ibp,
      ll: ll,
      it: it,
      hang: hang,
      frameCount: frameCount2,
    });
    await page2.waitForFunction(() => window.__renderer().state === "ready", null, { timeout: 180000 });
    await page2.mouse.move(30, 760);
    const beforeRun2 = await text(page2, "#token-balance");
    const run2v1 = await saveDownload(page2, downloadsDir, "run2-v1");
    saved.push(run2v1);
    const afterRun2 = await text(page2, "#token-balance");
    checks.run2V1Balance = beforeRun2 === "1 Token" && afterRun2 === "0 Tokens";
    checks.run2V1Filename = run2v1.filename === v1Name;
    values.run2V1 = { before: beforeRun2, after: afterRun2, filename: run2v1.filename, sha256: run2v1.sha256 };

    await page2.mouse.move(30, 760);
    const run2Copy = await saveDownload(page2, downloadsDir, "run2-copy");
    saved.push(run2Copy);
    const afterRun2Copy = await text(page2, "#token-balance");
    const paint = await exportPaint(page2);
    checks.run2CopyName = run2Copy.filename === run2v1.filename;
    checks.run2CopySha = run2Copy.sha256 === run2v1.sha256;
    checks.run2CopyBalance = afterRun2Copy === "0 Tokens";
    checks.run2CopyFast = run2Copy.elapsed <= 3000;
    checks.run2ExportAvailable = paint.disabled === "false" && paint.fill === "#2EE8FF";
    values.run2Copy = {
      filename: run2Copy.filename,
      sha256: run2Copy.sha256,
      balance: afterRun2Copy,
      elapsed: run2Copy.elapsed,
      export: paint,
    };

    await drive.movePlace(page2, ll, [ll[0] + move[0], ll[1] + move[1]]);
    await page2.mouse.move(30, 760);
    await page2.waitForFunction(() => window.__renderer().state === "ready", null, { timeout: 180000 });
    const downloadsBeforeOpen = run2Downloads.length;
    await page2.mouse.click(856, 605);
    await page2.locator("#export-reason-text").waitFor({ state: "visible", timeout: 5000 });
    const openLine = await text(page2, "#export-reason-text");
    await page2.mouse.move(30, 760);
    await page2.screenshot({ path: path.join(out, "4-open8.png"), animations: "disabled" });
    await sleep(1500);
    checks.run2Open8 = openLine === OPEN_8;
    checks.run2NoDownload = run2Downloads.length === downloadsBeforeOpen;
    values.open8 = { line: openLine, downloads: run2Downloads.slice() };
    await context2.close();

    checks.downloadsSaved = saved.length === 5 && saved.every((item) => fs.existsSync(item.path) && fs.statSync(item.path).size > 0);
    const probes = saved.map((item) => {
      const info = probe(item.path);
      const video = videoStream(info);
      const audio = audioStream(info);
      const duration = Number(info.format.duration);
      const row = {
        label: item.label,
        filename: item.filename,
        sha256: item.sha256,
        codec: video && video.codec_name,
        width: video && video.width,
        height: video && video.height,
        duration: duration,
        audio: audio ? audio.codec_name : null,
        codecOk: !!(video && /h264|avc/.test(video.codec_name)),
        aspectOk: !!(video && aspectClose(video.width, video.height, clipVideo.width, clipVideo.height)),
        durationOk: Number.isFinite(duration) && Math.abs(duration - clipDuration) <= 0.5,
        audioOk: clipAudio ? !!audio : true,
      };
      return row;
    });
    values.probes = probes;
    checks.probeCodec = probes.length === 5 && probes.every((row) => row.codecOk);
    checks.probeAspect = probes.length === 5 && probes.every((row) => row.aspectOk);
    checks.probeDuration = probes.length === 5 && probes.every((row) => row.durationOk);
    checks.probeAudio = !clipAudio || (probes.length === 5 && probes.every((row) => row.audioOk && row.audio));

    const v1File = saved[0].path;
    const v1Probe = probe(v1File);
    const v1Duration = Number(v1Probe.format.duration);
    const requestedFrame = (values.flight && values.flight.landingFrame) ? values.flight.landingFrame : it;
    let seconds = (requestedFrame - 1) / fps;
    let secondsUsed = seconds;
    if (!(seconds >= 0 && seconds < v1Duration - 0.02)) {
      secondsUsed = Math.max(0, v1Duration - 0.05);
    }
    const framePath = path.join(out, "5-traicer-frame.png");
    execFileSync("ffmpeg", [
      "-y", "-hide_banner", "-loglevel", "error",
      "-i", v1File,
      "-ss", String(secondsUsed),
      "-frames:v", "1",
      framePath,
    ], { stdio: "inherit" });
    checks.frameExtracted = fs.existsSync(framePath) && fs.statSync(framePath).size > 0;
    values.frame = {
      requestedFrame: requestedFrame,
      seconds: seconds,
      secondsUsed: secondsUsed,
      file: "5-traicer-frame.png",
      v1Duration: v1Duration,
    };
  } catch (err) {
    values.error = err && err.stack ? err.stack : String(err);
  } finally {
    const shaAfter = sha256(clip);
    values.sha256After = shaAfter;
    checks.clipUnchanged = shaBefore === shaAfter;
    checks.noPageError = pageErrors.length === 0;
    values.pageErrors = pageErrors;
    fs.mkdirSync(out, { recursive: true });
    const summary = { checks: checks, values: values };
    fs.writeFileSync(path.join(out, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
    printTable(checks);
    if (values.error) process.stderr.write(values.error + "\n");
    if (browser) await browser.close();
    if (server) server.stop();
  }

  const failed = CHECK_NAMES.some((name) => !checks[name]);
  if (failed || values.error) process.exit(1);
}

main().catch((err) => {
  process.stderr.write(String(err && err.stack ? err.stack : err) + "\n");
  process.exit(1);
});
