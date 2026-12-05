/*
 * Test S3-FlowV2, as changed by the PM on 4 Dec 2026, 8:24 AM ET:
 * four steps (1 Ball at impact, 2 Landing, 3 Watch, 4 Export). The
 * Flight Modeller tracks the ball from N+1 and estimates Hang Time; Watch
 * shows the dots, the Hang Time field (estimated until changed) and
 * "Fix the ball track".
 *
 * The Clip is the Amelia Hole 1 Shot 1 Clip from local-media/ (not in the
 * repo; set FLOWV2_CLIP to another path). Without it the spec is skipped.
 * Marks: Impact Timing 318, Initial Ball Position (501, 336) and Landing
 * Location (623, 294) in editor pixels, the same as the live proof
 * (tools/e2e-amelia.js). Landing Location is the bot-made test mark, not
 * Jim's.
 * Stills go to FLOWV2_PROOF (default proof-live/flow-v2, not in the repo).
 */
const { test, expect } = require("@playwright/test");
// Chrome's save dialog cannot be answered in a headless run: these specs
// take the download path, as browsers without showSaveFilePicker do.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
});
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const drive = require("../tools/lib/drive");

const CLIP = process.env.FLOWV2_CLIP || path.join(__dirname, "..", "local-media", "2026.09.26 Amelia Hole 1 Shot 1 CLIP.mp4");
const PROOF = process.env.FLOWV2_PROOF || path.join(__dirname, "..", "proof-live", "flow-v2");
const IT = 318;
// Editor (app) coordinates, as tools/e2e-amelia.js takes them: the
// Clip window is 152,88 and 768×432.
const IBP = [501, 336];
const LL = [623, 294];
const STEP1 = "Step to the first frame where the ball has been struck, then click the ball.";

test.describe.configure({ mode: "serial", timeout: 300000 });
test.skip(!fs.existsSync(CLIP), "The Amelia Clip is not on this machine.");

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

async function frameShown(page) {
  return page.evaluate(() => Number(document.getElementById("frame-indicator").textContent.replace("Frame ", "")));
}

async function still(page, name) {
  fs.mkdirSync(PROOF, { recursive: true });
  await page.screenshot({ path: path.join(PROOF, name), animations: "disabled" });
}

async function frameCount(page) {
  return page.evaluate(() => window.__clipMetadata().frameCount);
}

async function stepTo(page, frame) {
  const count = await frameCount(page);
  await drive.goToFrame(page, frame, count);
}

async function ready(page) {
  await page.waitForFunction(() => window.__renderer().state === "ready", null, { timeout: 120000 });
}

test("S3-FlowV2: Ball at impact, Landing, Watch, Export on the Amelia Clip", async ({ page }) => {
  const before = sha256(CLIP);
  fs.mkdirSync(PROOF, { recursive: true });
  await drive.openWithClip(page, CLIP);
  const count = await frameCount(page);

  // Editor chrome: four steps, none checked, step 1 on, no Marks panel.
  await expect(page.locator("#step-header .step-label")).toHaveText(["Ball at impact", "Landing", "Watch", "Export"]);
  await expect(page.locator('#step-header [data-checked="true"]')).toHaveCount(0);
  await expect(page.locator("#step-1")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#step-instruction")).toHaveText(STEP1);
  await expect(page.locator("#marks-rail")).toHaveCount(0);
  await expect(page.locator("#mark-impact-timing")).toHaveCount(0);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await expect(page.locator("#step-commit")).toHaveText("Set ball at impact");
  await expect(page.locator("#step-commit")).toBeDisabled();

  // 1 Ball at impact. One click is the position and the frame. A second
  // click before commit only moves the mark.
  await stepTo(page, IT - 2);
  await page.keyboard.press("ArrowRight");
  await page.locator("#step-forward").click();
  await page.waitForFunction((n) => document.getElementById("frame-indicator").textContent === "Frame " + n, IT);
  await page.mouse.move(IBP[0] + 20, IBP[1] + 10);
  await page.mouse.move(IBP[0], IBP[1]);
  await expect(page.locator("#hover-zoom")).toBeVisible();
  await page.mouse.click(IBP[0] + 6, IBP[1] - 4);
  await expect(page.locator("#step-commit")).toHaveText(`Set ball at impact (frame ${IT})`);
  await expect(page.locator("#step-commit")).toBeEnabled();
  await page.mouse.click(IBP[0], IBP[1]);
  await expect(page.locator("#step-1")).toHaveAttribute("data-checked", "false");
  const pending = await page.evaluate(() => JSON.parse(JSON.stringify({ marks: window.MarkingClip.marks, pending: window.MarkingClip.flow.pending })));
  expect(pending.marks["Impact Timing"]).toBeNull();
  expect(pending.pending.frame).toBe(IT);
  expect(Math.abs(pending.pending.ibp.x * 768 + 152 - IBP[0])).toBeLessThan(1);
  await still(page, "1-ball-at-impact.png");
  await page.locator("#step-commit").click();
  const marked = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  expect(marked["Impact Timing"]).toEqual({ frame: IT });
  expect(Math.abs(marked["Initial Ball Position"].x * 768 + 152 - IBP[0])).toBeLessThan(1);
  await expect(page.locator("#step-1")).toHaveAttribute("data-checked", "true");
  await expect(page.locator("#step-2")).toHaveAttribute("aria-current", "step");

  // 2 Landing. Create Traice only once the Landing Location is set.
  await expect(page.locator("#step-instruction")).toHaveText("Click where the ball landed.");
  await expect(page.locator("#step-commit")).toHaveText("Create Traice");
  await expect(page.locator("#step-commit")).toBeDisabled();
  await expect(page.locator("#hang-time-input")).toBeHidden();
  await page.mouse.click(LL[0], LL[1]);
  await expect(page.locator("#step-commit")).toBeEnabled();
  expect(await page.evaluate(() => window.MarkingClip.hangTime)).toBeNull();
  await still(page, "2-landing.png");
  await page.locator("#step-commit").click();

  // 3 Watch: progress with a number, then the Traice plays from impact.
  await expect(page.locator("#step-2")).toHaveAttribute("data-checked", "true");
  await expect(page.locator("#step-3")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#fit-progress")).toBeVisible();
  await expect(page.locator("#fit-progress .progress-text")).toHaveText(/Making your Traice… \d+%/);
  expect(await page.evaluate(() => window.__renderer().state)).not.toBe("ready");
  await ready(page);
  await expect(page.locator("#fit-progress")).toBeHidden();
  const fit = await page.evaluate(() => {
    const t = window.Renderer.currentTraicer();
    return {
      start: t.flightFit.startFrame,
      end: t.flightFit.endFrame,
      params: {
        mode: t.flightFit.params.mode,
        launchSpeed: t.flightFit.params.launchSpeed,
        launchAngle: t.flightFit.params.launchAngle,
        backspin: t.flightFit.params.backspin,
        sidespin: t.flightFit.params.sidespin,
        rmsPx: t.flightFit.params.rmsPx,
        trackPointsUsed: t.flightFit.params.trackPointsUsed,
        hangTime: t.flightFit.params.hangTime,
      },
      hang: t.handOff["Hang Time"],
      positions: t.handOff["Tracked Ball Positions"].length,
      track: t.handOff["Tracked Ball Positions"],
    };
  });
  fs.writeFileSync(path.join(PROOF, "track.json"), JSON.stringify(fit.track) + "\n");
  delete fit.track;
  expect(fit.start).toBe(IT);
  expect(fit.hang.estimated).toBe(true);
  expect(fit.positions).toBeGreaterThanOrEqual(3);
  // Auto-play from Impact Timing: the Clip is playing, and never ahead of
  // the line nor showing the whole line early.
  await page.waitForFunction(() => document.getElementById("play-state").textContent === "Play");
  const playing = [];
  for (let i = 0; i < 6; i += 1) {
    playing.push(await page.evaluate(() => ({
      frame: Number(document.getElementById("frame-indicator").textContent.replace("Frame ", "")),
      to: window.__renderer().drawnTo,
    })));
    await page.waitForTimeout(120);
  }
  for (const row of playing) {
    expect(row.frame).toBeGreaterThanOrEqual(IT);
    if (row.to !== null) expect(row.to).toBeLessThanOrEqual(Math.min(row.frame, fit.end));
  }
  await page.locator("#play-state").click();
  await expect(page.locator("#track-dots circle").first()).toBeVisible();
  expect(await page.locator("#track-dots circle").count()).toBe(fit.positions);
  await expect(page.locator("#hang-time-label")).toHaveText("Hang Time (estimated)");
  await expect(page.locator("#hang-time-input")).toHaveValue(fit.hang.seconds.toFixed(1));
  await expect(page.locator("#step-fix")).toHaveText("Fix the ball track");

  // Not drawn on or before the impact frame; drawn to the frame on show.
  await stepTo(page, IT - 1);
  expect((await page.evaluate(() => window.__renderer())).pointCount).toBe(0);
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction((n) => document.getElementById("frame-indicator").textContent === "Frame " + n, IT);
  expect((await page.evaluate(() => window.__renderer())).pointCount).toBeLessThanOrEqual(1);
  const mid = IT + 30;
  await stepTo(page, mid);
  const midView = await page.evaluate(() => window.__renderer());
  expect(midView.drawnTo).toBe(mid);
  // Tip on the ball while the frame is tracked.
  const tip = await page.evaluate((frame) => {
    const t = window.Renderer.currentTraicer();
    const pts = window.Renderer.styledPoints(t.flightFit, frame, t.handOff);
    const ball = t.handOff["Tracked Ball Positions"].find((p) => p.frame === frame);
    return { tip: pts[pts.length - 1], ball: ball || null, dropped: t.flightFit.params.outlierFrames };
  }, mid);
  if (tip.ball && tip.dropped.indexOf(mid) < 0) {
    expect(tip.tip.x).toBeCloseTo(tip.ball.x, 6);
    expect(tip.tip.y).toBeCloseTo(tip.ball.y, 6);
  }
  await still(page, "3-watch-dots.png");

  // Play from mid-flight does not jump to the end.
  await page.locator("#play-state").click();
  await page.waitForTimeout(400);
  await page.locator("#play-state").click();
  const afterPlay = await frameShown(page);
  expect(afterPlay).toBeGreaterThan(mid);
  expect(afterPlay).toBeLessThan(count - 100);
  // Play at the end of the Clip restarts from Impact Timing.
  await stepTo(page, count);
  await page.locator("#play-state").click();
  await page.waitForFunction(() => document.getElementById("play-state").textContent === "Play");
  await page.waitForTimeout(150);
  const restarted = await frameShown(page);
  await page.locator("#play-state").click();
  expect(restarted).toBeGreaterThanOrEqual(IT);
  expect(restarted).toBeLessThan(IT + 200);
  // The line holds after landing until the Clip ends.
  await stepTo(page, count);
  const endView = await page.evaluate(() => window.__renderer());
  expect(endView.drawnTo).toBe(fit.end);

  // Changing Hang Time refits and redraws; the label stops saying estimated.
  const gen0 = await page.evaluate(() => window.__renderer().generation);
  await page.locator("#hang-time-up").click();
  await expect(page.locator("#hang-time-label")).toHaveText("Hang Time");
  await page.waitForFunction((g) => window.__renderer().state === "ready" && window.__renderer().generation > g, gen0, { timeout: 60000 });
  const refit = await page.evaluate(() => {
    const t = window.Renderer.currentTraicer();
    return { hang: t.handOff["Hang Time"], end: t.flightFit.endFrame };
  });
  expect(refit.hang.estimated).toBe(false);
  expect(Math.round(refit.hang.seconds * 10)).toBe(Math.round(fit.hang.seconds * 10) + 1);
  expect(refit.end).toBeGreaterThan(fit.end);

  // Fix the ball track: click the ball, one frame per click, then Done.
  await page.locator("#step-fix").click();
  await expect(page.locator("#step-instruction")).toHaveText("Click the ball");
  await page.waitForFunction((n) => document.getElementById("frame-indicator").textContent === "Frame " + n, IT + 1);
  const p1 = await page.evaluate((frame) => window.MarkingClip.trackedBallPositions.find((p) => p.frame === frame) || null, IT + 1);
  const click1 = p1 ? [152 + p1.x * 768, 88 + p1.y * 432] : [IBP[0], IBP[1] - 8];
  await page.mouse.click(click1[0], click1[1]);
  await page.waitForFunction((n) => document.getElementById("frame-indicator").textContent === "Frame " + n, IT + 2);
  const corrected = await page.evaluate((frame) => window.MarkingClip.trackedBallPositions.find((p) => p.frame === frame), IT + 1);
  expect(corrected.corrected).toBe(true);
  await expect(page.locator("#step-commit")).toHaveText("Done – ball no longer visible");
  await expect(page.locator("#step-commit")).toBeEnabled();
  const gen1 = await page.evaluate(() => window.__renderer().generation);
  await page.locator("#step-commit").click();
  await page.waitForFunction((g) => window.__renderer().state === "ready" && window.__renderer().generation > g, gen1, { timeout: 60000 });
  await page.locator("#play-state").click().catch(() => {});
  if (await page.evaluate(() => document.getElementById("play-state").textContent === "Play")) await page.locator("#play-state").click();
  const fixedFit = await page.evaluate(() => {
    const t = window.Renderer.currentTraicer();
    return { corrected: t.handOff["Tracked Ball Positions"].filter((p) => p.corrected).length, hang: t.handOff["Hang Time"].seconds };
  });
  expect(fixedFit.corrected).toBe(1);
  expect(fixedFit.hang).toBe(refit.hang.seconds);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");

  // 4 Export: "Continue to Export" starts the Export in the same click.
  await expect(page.locator("#step-commit")).toHaveText("Continue to Export");
  await expect(page.locator("#export text")).toHaveText("Export (1 Token)");
  const download = page.waitForEvent("download", { timeout: 120000 });
  await page.locator("#step-commit").click();
  await expect(page.locator("#step-3")).toHaveAttribute("data-checked", "true");
  await expect(page.locator("#step-4")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#export-progress")).toBeVisible();
  await expect(page.locator("#export-progress .progress-text")).toHaveText(/Exporting… \d+%/);
  const seenPercent = [];
  for (let i = 0; i < 5; i += 1) {
    seenPercent.push(await page.evaluate(() => Number(document.getElementById("export-progress").getAttribute("aria-valuenow"))));
    await page.waitForTimeout(700);
  }
  const saved = await download;
  expect(seenPercent.some((n) => n > 0 && n < 100)).toBe(true);
  expect(saved.suggestedFilename()).toBe("2026.09.26 Amelia Hole 1 Shot 1 TrAIcer v1.mp4");
  await expect(page.locator("#token-balance")).toHaveText("9 Tokens");
  await expect(page.locator("#step-4")).toHaveAttribute("data-checked", "true");
  await expect(page.locator("#export text")).toHaveText("Export");
  const file = path.join(PROOF, "flow-v2-export.mp4");
  await saved.saveAs(file);
  // The Exported Traicer, mid-flight: the same animated Traice.
  const midSeconds = (IT + 60 - 0.5) * 1001 / 120000;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", midSeconds.toFixed(3), "-i", file, "-frames:v", "1", path.join(PROOF, "4-exported-mid-flight.png")]);
  expect(fs.existsSync(path.join(PROOF, "4-exported-mid-flight.png"))).toBe(true);
  fs.writeFileSync(path.join(PROOF, "flow-v2.json"), JSON.stringify({ fit, refit, fixedFit, exportPercentSeen: seenPercent }, null, 2) + "\n");
  // SC-1: the Clip itself is not modified.
  expect(sha256(CLIP)).toBe(before);
});

test("S3-FlowV2: fewer than three tracked positions, the Customer clicks the ball", async ({ page }) => {
  await page.addInitScript(() => { window.__forceEmptyTrack = true; });
  await drive.openWithClip(page, CLIP);
  await stepTo(page, IT);
  await page.mouse.click(IBP[0], IBP[1]);
  await page.locator("#step-commit").click();
  await page.mouse.click(LL[0], LL[1]);
  await page.locator("#step-commit").click();
  await expect(page.locator("#step-instruction")).toHaveText("Click the ball");
  await page.waitForFunction((n) => document.getElementById("frame-indicator").textContent === "Frame " + n, IT + 1);
  await expect(page.locator("#step-commit")).toHaveText("Done – ball no longer visible");
  await expect(page.locator("#step-commit")).toBeDisabled();
  const clicks = [[IBP[0] + 1, IBP[1] - 6], [IBP[0] + 2, IBP[1] - 12], [IBP[0] + 3, IBP[1] - 18]];
  for (let i = 0; i < clicks.length; i += 1) {
    if (i < 3) await expect(page.locator("#step-commit")).toBeDisabled();
    await page.mouse.click(clicks[i][0], clicks[i][1]);
    await page.waitForFunction((n) => document.getElementById("frame-indicator").textContent === "Frame " + n, IT + 2 + i);
  }
  await expect(page.locator("#track-dots circle")).toHaveCount(3);
  await expect(page.locator("#step-commit")).toBeEnabled();
  await page.locator("#step-commit").click();
  await ready(page);
  const hang = await page.evaluate(() => window.Renderer.currentTraicer().handOff["Hang Time"]);
  expect(hang.estimated).toBe(true);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
});

test("S3-FlowV2: going back to a checked step and changing it clears the later steps", async ({ page }) => {
  await drive.openWithClip(page, CLIP);
  await drive.placeMarks(page, { it: IT, ibp: IBP, ll: LL, frameCount: await frameCount(page), hang: 2.3 });
  await ready(page);
  await page.locator("#step-1").click();
  await expect(page.locator("#step-commit")).toHaveText(`Set ball at impact (frame ${IT})`);
  // Unchanged commit keeps the later steps.
  await page.locator("#step-commit").click();
  await expect(page.locator("#step-2")).toHaveAttribute("data-checked", "true");
  expect(await page.evaluate(() => window.__renderer().state)).toBe("ready");
  // A new Landing Location withdraws the Traice until Create Traice.
  await page.mouse.click(LL[0] + 20, LL[1]);
  await expect(page.locator("#step-2")).toHaveAttribute("data-checked", "false");
  await expect(page.locator("#step-3")).toHaveAttribute("data-checked", "false");
  expect(await page.evaluate(() => window.__renderer().state)).toBe("none");
  await expect(page.locator("#step-3")).toHaveAttribute("aria-disabled", "true");
  await page.locator("#step-commit").click();
  await ready(page);
  // The Customer's Hang Time stays.
  expect(await page.evaluate(() => window.Renderer.currentTraicer().handOff["Hang Time"].seconds)).toBe(2.3);
});
