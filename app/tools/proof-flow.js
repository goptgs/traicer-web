/*
 * Flow v2 proof on one Clip, the way a Customer does it: hand in the Clip,
 * 1 Ball at impact (step to the frame, click the ball, commit), 2 Landing
 * (click the Landing Location, Create Traice), 3 Watch (the Flight
 * Modeller tracks the ball and estimates Hang Time; nothing is adjusted),
 * 4 Export. Real mouse clicks only.
 *
 * node tools/proof-flow.js --clip <mp4> --it <frame> --ibp <nx,ny> --ll <nx,ny> --out <dir> [--stp <mp4> [--offset s] [--sbs-at s]] [--headed]
 *
 * --ibp and --ll are fractions of the picture (0..1), so they read the
 * same on any picture size. --it is the app's frame number (1-based).
 * Writes to --out: the Export, 1-ball-at-impact.png, 2-landing.png,
 * editor-landing.png, export-landing.png, flow-v2.json, track.json and,
 * with --stp, side-by-side.mp4 (ours left, STP right, each 960 wide) and
 * side-by-side-landing.png. Stops and reports if the Modeller asks for
 * the ball (no blind clicks). The Clip is only read.
 */
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("@playwright/test");
const drive = require("./lib/drive");

function option(name, fallback) {
  const i = process.argv.indexOf("--" + name);
  return i < 0 || !process.argv[i + 1] || process.argv[i + 1].startsWith("--") ? fallback : process.argv[i + 1];
}
function pair(text) {
  const p = String(text).split(",").map(Number);
  if (p.length !== 2 || p.some((v) => !Number.isFinite(v))) throw new Error("expected nx,ny: " + text);
  return p;
}
function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}
function probe(file) {
  return JSON.parse(execFileSync("ffprobe", ["-v", "error", "-count_frames", "-show_format", "-show_streams", "-of", "json", file], { encoding: "utf8" }));
}
function portUp() {
  return new Promise((resolve) => {
    const r = http.get("http://127.0.0.1:4173/", (res) => { res.resume(); resolve(true); });
    r.on("error", () => resolve(false));
  });
}

async function main() {
  const clip = path.resolve(option("clip"));
  const out = path.resolve(option("out"));
  const it = Number(option("it"));
  const ibpN = pair(option("ibp"));
  const llN = pair(option("ll"));
  const stp = option("stp", null);
  if (!fs.existsSync(clip)) throw new Error("Clip not found: " + clip);
  fs.mkdirSync(out, { recursive: true });
  const shaBefore = sha256(clip);
  const result = { clip: clip, impactFrame: it, clicks: {}, pageErrors: [] };

  const server = (await portUp()) ? { stop() {} } : await drive.startServer();
  const browser = await chromium.launch({ channel: "chrome", headless: !process.argv.includes("--headed") });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: "en-US", acceptDownloads: true, baseURL: "http://127.0.0.1:4173" });
    const page = await context.newPage();
    await page.addInitScript(() => { window.showSaveFilePicker = undefined; }); // download path, as without a save dialog
    page.setDefaultTimeout(120000);
    page.on("pageerror", (e) => result.pageErrors.push(String(e)));
    await drive.openWithClip(page, clip);
    const meta = await page.evaluate(() => window.__clipMetadata());
    result.clipMetadata = meta;
    const size = meta.pictureSize || { width: meta.width, height: meta.height };
    const ibp = drive.appPoint(ibpN[0] * size.width, ibpN[1] * size.height, size);
    const ll = drive.appPoint(llN[0] * size.width, llN[1] * size.height, size);
    result.clicks = {
      ballAtImpact: { frame: it, picture: [ibpN[0] * size.width, ibpN[1] * size.height], normalised: ibpN, editor: ibp },
      landingLocation: { picture: [llN[0] * size.width, llN[1] * size.height], normalised: llN, editor: ll },
    };

    // 1 Ball at impact.
    await drive.goToFrame(page, it, meta.frameCount);
    await page.mouse.move(ibp[0] + 20, ibp[1] + 10);
    await page.mouse.move(ibp[0], ibp[1]);
    await page.mouse.click(ibp[0], ibp[1]);
    await page.screenshot({ path: path.join(out, "1-ball-at-impact.png") });
    await drive.commitStep(page);
    await page.waitForFunction(() => window.MarkingClip.flow.step === 2);
    // 2 Landing.
    await page.mouse.click(ll[0], ll[1]);
    await page.screenshot({ path: path.join(out, "2-landing.png") });
    await page.evaluate(() => { window.__noAutoplay = true; });
    await drive.commitStep(page);
    // 3 Watch: the Modeller tracks and estimates.
    const started = Date.now();
    await page.waitForFunction(() => ["tracking", "fitted", "failed", "needs-ball"].indexOf(window.FlightModeller.current.status) >= 0);
    const status = await page.evaluate(() => window.FlightModeller.whenSettled().then((c) => c.status));
    result.modellerStatus = status;
    result.modellerSeconds = (Date.now() - started) / 1000;
    if (status !== "fitted") {
      result.stopped = "The Modeller asked for the ball (" + status + "); no clicks were made.";
      await page.screenshot({ path: path.join(out, "3-needs-ball.png") });
      return result;
    }
    await page.waitForFunction(() => window.__renderer().state === "ready");
    const fit = await page.evaluate(() => {
      const t = window.Renderer.currentTraicer();
      const p = t.flightFit.params;
      return {
        startFrame: t.flightFit.startFrame,
        endFrame: t.flightFit.endFrame,
        pictureSize: t.flightFit.pictureSize,
        hang: t.handOff["Hang Time"],
        track: t.handOff["Tracked Ball Positions"],
        params: JSON.parse(JSON.stringify(p)),
      };
    });
    fs.writeFileSync(path.join(out, "track.json"), JSON.stringify(fit.track, null, 1) + "\n");
    result.trackCount = fit.track.length;
    result.trackFrames = fit.track.length ? [fit.track[0].frame, fit.track[fit.track.length - 1].frame] : null;
    result.hangTimeEstimate = fit.hang;
    result.fit = { startFrame: fit.startFrame, endFrame: fit.endFrame, pictureSize: fit.pictureSize, params: fit.params };
    const scale = Math.max(768 / fit.pictureSize.width, 432 / fit.pictureSize.height);
    result.landingMiss = {
      note: "Gap between where the fitted physics flight comes down at Hang Time and the Landing Location; the drawn line blends this gap closed.",
      picturePx: fit.params.blendGapPx,
      editorPx: fit.params.blendGapPx * scale,
      landingErrorPx: fit.params.landingErrorPx,
    };
    // Editor still at the landing frame.
    await drive.goToFrame(page, fit.endFrame, meta.frameCount);
    await page.screenshot({ path: path.join(out, "editor-landing.png") });
    await page.screenshot({ path: path.join(out, "editor-landing-clip.png"), clip: { x: 152, y: 88, width: 768, height: 432 } });
    // 3 → 4 Export.
    await drive.commitStep(page);
    await page.waitForFunction(() => window.MarkingClip.flow.step === 4);
    const pending = page.waitForEvent("download", { timeout: 180000 });
    const exportStart = Date.now();
    await page.mouse.click(1190, 28);
    const download = await pending;
    result.exportSeconds = (Date.now() - exportStart) / 1000;
    const exported = path.join(out, download.suggestedFilename());
    await download.saveAs(exported);
    result.export = { file: exported, tokens: await page.locator("#token-balance").textContent() };
  } finally {
    await browser.close();
    server.stop();
    result.clipUnchanged = sha256(clip) === shaBefore;
  }

  // Export probe and stills.
  const info = probe(result.export.file);
  const v = info.streams.find((s) => s.codec_type === "video");
  const duration = Number(info.format.duration);
  result.export.probe = {
    codec: v.codec_name, width: v.width, height: v.height, r_frame_rate: v.r_frame_rate, avg_frame_rate: v.avg_frame_rate,
    nb_read_frames: Number(v.nb_read_frames), duration: duration, measuredFps: Number(v.nb_read_frames) / duration,
    audio: info.streams.some((s) => s.codec_type === "audio"),
  };
  const fps = result.clipMetadata.frameRate.numerator / result.clipMetadata.frameRate.denominator;
  const landingSeconds = (result.fit.endFrame - 0.5) / fps;
  result.landingSeconds = landingSeconds;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", landingSeconds.toFixed(3), "-i", result.export.file, "-frames:v", "1", path.join(out, "export-landing.png")]);
  if (stp) {
    const stpInfo = probe(stp);
    const stpDur = Number(stpInfo.format.duration);
    // The Export is a real-time recording, so it can lead or trail the
    // source by a few frames. --offset (seconds, measured by matching
    // frames) delays ours so both show the same moment; nothing is stretched.
    const offset = Number(option("offset", "0"));
    result.sideBySide = { stpDuration: stpDur, oursDuration: duration, oursOffsetSeconds: offset };
    const sbs = path.join(out, "side-by-side.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", result.export.file, "-i", stp, "-filter_complex",
      `[0:v]setpts=PTS-STARTPTS+${offset}/TB,fps=60000/1001,tpad=start_mode=clone,scale=960:540,setsar=1[a];[1:v]setpts=PTS-STARTPTS,fps=60000/1001,scale=960:540,setsar=1[b];[a][b]hstack=inputs=2:shortest=1[v]`,
      "-map", "[v]", "-an", "-t", stpDur.toFixed(3), "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", sbs]);
    const stillAt = Number(option("sbs-at", "5.5"));
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", stillAt.toFixed(3), "-i", sbs, "-frames:v", "1", path.join(out, "side-by-side-landing.png")]);
    result.sideBySide.stillSeconds = stillAt;
  }
  return result;
}

main().then((result) => {
  const out = path.resolve(option("out"));
  fs.writeFileSync(path.join(out, "flow-v2.json"), JSON.stringify(result, null, 2) + "\n");
  const brief = Object.assign({}, result);
  if (brief.fit) brief.fit = { endFrame: result.fit.endFrame, rmsPx: result.fit.params.rmsPx, mode: result.fit.params.mode };
  process.stdout.write(JSON.stringify(brief, null, 2).slice(0, 4000) + "\n");
}).catch((err) => {
  process.stderr.write(String(err && err.stack ? err.stack : err) + "\n");
  process.exit(1);
});
