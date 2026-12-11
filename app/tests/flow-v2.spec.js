/*
 * Test S3-FlowV2, as changed by the PM on 5 Dec 2026 (9:19 and 9:25 AM
 * ET): four tabs (Ball at Impact, Landing Spot, Review & Adjust, Export),
 * one click per mark. The Flight Modeller tracks the ball from N+1 and
 * estimates Hang Time. Review & Adjust adjusts only Initial Ball Position
 * and Landing Location (drag), Impact Timing (select the Initial Ball
 * Position mark, then frame back / forward), Hang Time and Fade off
 * after; each change makes the Traice again. No "Fix the ball track".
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
// PM, 5 Dec 2026 (9:29 AM ET): the panel copy, exactly. It never mentions the track.
const REVIEW = "Drag a mark to move it. The Traice redraws when you let go.";
const REVIEW_NOTE = "To change the impact frame, select the ball mark and step with < >. To make the flight longer or shorter in time, change Hang Time.";

// Editor v2b: the Export tab stays dimmed (not yet) until an Export starts.
async function expectExportTabNotYet(page) {
  const tab = page.locator("#step-4");
  await expect(tab).toHaveAttribute("data-state", "not-yet");
  await expect(tab).toHaveAttribute("aria-current", "false");
  await expect(tab.locator(".step-label")).toHaveAttribute("fill", "#5A7386");
  await expect(tab.locator(".step-tab")).toHaveAttribute("stroke", "#16344A");
}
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

test("S3-FlowV2: Ball at Impact, Landing Spot, Review & Adjust, Export on the Amelia Clip", async ({ page }) => {
  const before = sha256(CLIP);
  fs.mkdirSync(PROOF, { recursive: true });
  await drive.openWithClip(page, CLIP);
  const count = await frameCount(page);

  // Editor chrome: four tabs, none checked, step 1 on, no Marks panel.
  await expect(page.locator("#step-header .step-label")).toHaveText(["Ball at Impact", "Landing Spot", "Review & Adjust", "Export"]);
  // The panel does not repeat the step name; no Sound toggle.
  await expect(page.locator("#step-title")).toBeHidden();
  await expect(page.locator("#sound-toggle")).toHaveCount(0);
  await expect(page.locator("#step-fix")).toHaveCount(0);
  // Below the picture: frame back, play/pause, frame forward.
  const order = await page.evaluate(() => ["step-back", "play-state", "step-forward"].map((id) => document.getElementById(id).getBoundingClientRect().x));
  expect(order[0]).toBeLessThan(order[1]);
  expect(order[1]).toBeLessThan(order[2]);
  await expect(page.locator('#step-header [data-checked="true"]')).toHaveCount(0);
  await expect(page.locator("#step-1")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#step-instruction")).toHaveText(STEP1);
  await expect(page.locator("#marks-rail")).toHaveCount(0);
  await expect(page.locator("#mark-impact-timing")).toHaveCount(0);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await expect(page.locator("#step-commit")).toBeHidden();
  await expect(page.locator("#thumbnail-ready")).toBeHidden();

  // 1 Ball at Impact. One click is the position and the frame, and moves
  // on to Landing Spot. No confirm.
  await stepTo(page, IT - 2);
  await page.keyboard.press("ArrowRight");
  await page.locator("#step-forward").click();
  await page.waitForFunction((n) => document.getElementById("frame-indicator").textContent === "Frame " + n, IT);
  await page.mouse.move(IBP[0] + 20, IBP[1] + 10);
  await page.mouse.move(IBP[0], IBP[1]);
  await expect(page.locator("#hover-zoom")).toBeVisible();
  await still(page, "1-ball-at-impact.png");
  await page.mouse.click(IBP[0], IBP[1]);
  const marked = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  expect(marked["Impact Timing"]).toEqual({ frame: IT });
  expect(Math.abs(marked["Initial Ball Position"].x * 768 + 152 - IBP[0])).toBeLessThan(1);
  await expect(page.locator("#step-1")).toHaveAttribute("data-checked", "true");
  await expect(page.locator("#step-2")).toHaveAttribute("aria-current", "step");

  // 2 Landing Spot. One click is Landing Location, and makes the Traice.
  await expect(page.locator("#step-instruction")).toHaveText("Click where the ball landed.");
  await expect(page.locator("#step-commit")).toBeHidden();
  await expect(page.locator("#hang-time-input")).toBeHidden();
  expect(await page.evaluate(() => window.MarkingClip.hangTime)).toBeNull();
  await still(page, "2-landing.png");
  await page.mouse.click(LL[0], LL[1]);

  // 3 Review & Adjust: progress with a number, then the Traice plays from impact.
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
  await page.waitForFunction(() => document.getElementById("play-state").getAttribute("data-state") === "playing");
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
  await expect(page.locator("#track-dots")).toHaveCount(0);
  await expect(page.locator("#hang-time-label")).toHaveText("Hang Time (estimated)");
  await expect(page.locator("#hang-time-input")).toHaveValue(fit.hang.seconds.toFixed(1));
  await expect(page.locator("#fade-after-label")).toHaveText("Fade off after");
  await expect(page.locator("#fade-after-input")).toHaveValue("1.0");
  await expect(page.locator("#step-instruction")).toHaveText(REVIEW);
  await expect(page.locator("#step-note")).toHaveText(REVIEW_NOTE);
  const panelText = await page.evaluate(() => ["step-instruction", "step-note", "panel-notes"].map((id) => (document.getElementById(id) || {}).textContent || "").join(" "));
  expect(panelText.toLowerCase()).not.toContain("track");
  await expect(page.locator("#thumbnail-ready")).toBeVisible();
  await expectExportTabNotYet(page);
  // Editor v2b: one tools row under the picture: the player, Hang Time,
  // Fade off after, then the Export button at the right end.
  const below = await page.evaluate(() => ["play-state", "hang-time-input", "fade-after-input", "export"].map((id) => {
    const r = document.getElementById(id).getBoundingClientRect();
    return { x: r.x, top: r.y, bottom: r.bottom };
  }));
  for (let i = 1; i < below.length; i += 1) expect(below[i].x).toBeGreaterThan(below[i - 1].x);
  for (const box of below) {
    expect(box.top).toBeGreaterThanOrEqual(526);
    expect(box.bottom).toBeLessThanOrEqual(644);
  }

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
  await page.waitForFunction(() => document.getElementById("play-state").getAttribute("data-state") === "playing");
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

  // Drag Landing Location: grabbing it shows the frame it was placed on
  // and the 2x magnifier; the release makes the Traice again at the same
  // Hang Time, from the positions already tracked (no tracking).
  const placedOn = await page.evaluate(() => window.MarkingClip.flow.landingFrame);
  const llBefore = await page.evaluate(() => ({ ...window.MarkingClip.marks["Landing Location"] }));
  // Nothing solid on the marked point: a hollow ring and a 1 px cross
  // with a gap (PM, 5 Dec 2026, 10:11 AM ET).
  for (const name of ["Initial Ball Position", "Landing Location"]) {
    const centreClear = await page.evaluate((markName) => {
      const group = document.querySelector('[data-handle="' + markName + '"]');
      const ring = group.querySelector("circle.mark-ring");
      const cx = Number(ring.getAttribute("cx"));
      const cy = Number(ring.getAttribute("cy"));
      const solidCircles = [...group.querySelectorAll("circle")].filter((c) => {
        const r = Number(c.getAttribute("r"));
        const d = Math.hypot(Number(c.getAttribute("cx")) - cx, Number(c.getAttribute("cy")) - cy);
        const filled = c.getAttribute("fill") !== "none" && c.getAttribute("fill-opacity") !== "0";
        return filled && d < r;
      });
      const nums = group.querySelector("path.mark-cross").getAttribute("d").match(/-?[\d.]+/g).map(Number);
      // Endpoints of the four segments: none reaches into the gap.
      const pts = [];
      const d = group.querySelector("path.mark-cross").getAttribute("d").split(/(?=[MHV])/);
      let x = 0;
      let y = 0;
      for (const part of d) {
        const v = part.trim().split(/\s+/);
        if (v[0] === "M") { x = Number(v[1]); y = Number(v[2]); }
        if (v[0] === "H") { pts.push([x, y, Number(v[1]), y]); x = Number(v[1]); }
        if (v[0] === "V") { pts.push([x, y, x, Number(v[1])]); y = Number(v[1]); }
      }
      const minGap = Math.min(...pts.map((seg) => Math.min(Math.hypot(seg[0] - cx, seg[1] - cy), Math.hypot(seg[2] - cx, seg[3] - cy))));
      return { solid: solidCircles.length, segments: pts.length, minGap, numbers: nums.length, hit: (document.elementFromPoint(cx, cy) || {}).id || "" };
    }, name);
    expect(centreClear.solid).toBe(0);
    expect(centreClear.segments).toBe(4);
    expect(centreClear.minGap).toBeGreaterThanOrEqual(4);
    // The marked point itself is not a grab target: a click there is a picture click.
    expect(centreClear.hit).toBe("picture-hit");
  }

  // The grab handle is a move tab outside the ring, bottom right.
  const llCentre = await drive.markCentre(page, "Landing Location");
  const tabBox = await page.locator('[data-handle="Landing Location"] .drag-tab').boundingBox();
  const tabAt = { x: tabBox.x + tabBox.width / 2, y: tabBox.y + tabBox.height / 2 };
  expect(tabAt.x - llCentre.x).toBeGreaterThan(22);
  expect(tabAt.y - llCentre.y).toBeGreaterThan(22);
  await page.mouse.move(tabAt.x, tabAt.y);
  await page.mouse.down();
  await page.waitForFunction((n) => document.getElementById("frame-indicator").textContent === "Frame " + n, placedOn);
  // Pressing opens the 2x lens centred on the mark; the tab rides on its rim.
  await expect(page.locator("#hover-zoom")).toBeVisible();
  async function lensCheck() {
    return page.evaluate(() => {
      const lens = document.getElementById("hover-zoom").getBoundingClientRect();
      const tab = document.querySelector("#lens-tab .mark-tab rect:nth-of-type(2)").getBoundingClientRect();
      return {
        lens: { x: lens.x + lens.width / 2, y: lens.y + lens.height / 2, r: lens.width / 2 },
        tab: { x: tab.x, y: tab.y, w: tab.width },
        pointerDrawn: !!document.querySelector("#lens-tab .lens-pointer"),
        cursor: getComputedStyle(document.body).cursor,
      };
    });
  }
  const pressed = await lensCheck();
  expect(Math.abs(pressed.lens.x - llCentre.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(pressed.lens.y - llCentre.y)).toBeLessThanOrEqual(1);
  // mark_drag.svg: a 148 px lens (r 74); the tab's corner on the rim,
  // bottom right; the pointer drawn on the tab, the system one hidden.
  expect(pressed.lens.r).toBeCloseTo(74, 0);
  expect(Math.abs(Math.hypot(pressed.tab.x - pressed.lens.x, pressed.tab.y - pressed.lens.y) - pressed.lens.r)).toBeLessThanOrEqual(2.5);
  expect(pressed.tab.x).toBeGreaterThan(pressed.lens.x);
  expect(pressed.tab.y).toBeGreaterThan(pressed.lens.y);
  expect(pressed.pointerDrawn).toBe(true);
  expect(pressed.cursor).toBe("none");
  // Dragging moves the lens; the mark stays at its centre.
  for (const step of [[10, 4], [24, 6]]) {
    await page.mouse.move(tabAt.x + step[0], tabAt.y + step[1], { steps: 3 });
    const during = await lensCheck();
    const markNow = await drive.markCentre(page, "Landing Location");
    expect(Math.abs(markNow.x - (llCentre.x + step[0]))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(markNow.y - (llCentre.y + step[1]))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(during.lens.x - markNow.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(during.lens.y - markNow.y)).toBeLessThanOrEqual(1);
  }
  const gen2 = await page.evaluate(() => window.__renderer().generation);
  const released = Date.now();
  await page.mouse.up();
  await expect(page.locator("#hover-zoom")).toBeHidden();
  await expect(page.locator("#lens-tab")).toHaveCount(0);
  await page.waitForFunction((g) => window.__renderer().state === "ready" && window.__renderer().generation > g, gen2, { timeout: 60000 });
  const dragMs = Date.now() - released;
  const dragged = await page.evaluate(() => {
    const t = window.Renderer.currentTraicer();
    return { ll: t.handOff["Landing Location"], it: t.handOff["Impact Timing"].frame, hang: t.handOff["Hang Time"].seconds, positions: t.handOff["Tracked Ball Positions"].length };
  });
  expect(dragged.ll.x).toBeGreaterThan(llBefore.x);
  expect(dragged.it).toBe(IT);
  expect(dragged.hang).toBe(refit.hang.seconds);
  expect(dragged.positions).toBe(fit.positions);
  expect(dragMs).toBeLessThan(1500);
  expect(dragged.ll.x * 768 + 152).toBeCloseTo(llCentre.x + 24, 0);
  expect(dragged.ll.y * 432 + 88).toBeCloseTo(llCentre.y + 6, 0);

  // With the mark selected, an arrow key moves it 1 source pixel (at 4K,
  // 0.2 screen pixel) and the Traice is made again; it does not step frames.
  const picture = await page.evaluate(() => window.__clipMetadata().pictureSize);
  await expect(page.locator('[data-handle="Landing Location"]')).toHaveAttribute("aria-pressed", "true");
  const beforeNudge = await page.evaluate(() => ({ ...window.MarkingClip.marks["Landing Location"] }));
  const frameBeforeNudge = await frameShown(page);
  const gen4 = await page.evaluate(() => window.__renderer().generation);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  const nudged = await page.evaluate(() => ({ ...window.MarkingClip.marks["Landing Location"] }));
  const scale = Math.max(768 / picture.width, 432 / picture.height);
  expect((nudged.x - beforeNudge.x) * 768 / scale).toBeCloseTo(1, 6);
  expect((nudged.y - beforeNudge.y) * 432 / scale).toBeCloseTo(1, 6);
  expect(await frameShown(page)).toBe(frameBeforeNudge);
  await page.waitForFunction((g) => window.__renderer().state === "ready" && window.__renderer().generation > g, gen4, { timeout: 60000 });
  const afterNudge = await page.evaluate(() => window.Renderer.currentTraicer().handOff["Landing Location"]);
  expect(afterNudge.x).toBeCloseTo(nudged.x, 9);
  expect(afterNudge.y).toBeCloseTo(nudged.y, 9);

  // Select the Initial Ball Position mark: frame forward then frame back
  // move Impact Timing one frame each; the mark stays; the Traice is made
  // again. With nothing selected the buttons step the Clip.
  // The nudge replays the preview; the marks come back when it pauses.
  await page.waitForFunction(() => document.getElementById("play-state").getAttribute("data-state") === "paused", null, { timeout: 60000 });
  const ibpBefore = await page.evaluate(() => ({ ...window.MarkingClip.marks["Initial Ball Position"] }));
  await page.locator('[data-handle="Initial Ball Position"] .drag-tab').click();
  await expect(page.locator('[data-handle="Initial Ball Position"]')).toHaveAttribute("aria-pressed", "true");
  const gen3 = await page.evaluate(() => window.__renderer().generation);
  await page.locator("#step-forward").click();
  await page.waitForFunction((n) => document.getElementById("frame-indicator").textContent === "Frame " + n, IT + 1);
  expect(await page.evaluate(() => window.MarkingClip.marks["Impact Timing"].frame)).toBe(IT + 1);
  await page.waitForFunction((g) => window.__renderer().state === "ready" && window.__renderer().generation > g, gen3, { timeout: 60000 });
  expect(await page.evaluate(() => window.Renderer.currentTraicer().handOff["Impact Timing"].frame)).toBe(IT + 1);
  await page.locator("#step-back").click();
  await page.waitForFunction(() => window.Renderer.currentTraicer() && window.Renderer.currentTraicer().handOff["Impact Timing"].frame === 318, null, { timeout: 60000 });
  expect(await page.evaluate(() => ({ ...window.MarkingClip.marks["Initial Ball Position"] }))).toEqual(ibpBefore);
  // The change replays the preview until the Traice has gone; the marks
  // are back once it pauses.
  await page.waitForFunction(() => document.getElementById("play-state").getAttribute("data-state") === "paused", null, { timeout: 60000 });
  // A click off the marks lets go; the buttons step the Clip again.
  await page.mouse.click(300, 450);
  await expect(page.locator('[data-handle="Initial Ball Position"]')).toHaveAttribute("aria-pressed", "false");
  const shownNow = await frameShown(page);
  await page.locator("#step-forward").click();
  await page.waitForFunction((n) => document.getElementById("frame-indicator").textContent === "Frame " + n, shownNow + 1);
  expect(await page.evaluate(() => window.MarkingClip.marks["Impact Timing"].frame)).toBe(IT);

  // Fade off after: live in the preview, kept on the Traicer.
  await page.locator("#fade-after-up").click();
  await expect(page.locator("#fade-after-input")).toHaveValue("1.1");
  expect(await page.evaluate(() => window.Renderer.currentTraicer().fadeAfter)).toBe(1.1);
  await page.locator("#fade-after-down").click();
  expect(await page.evaluate(() => window.Renderer.currentTraicer().fadeAfter)).toBe(1);
  const fixedFit = { dragMs, dragged };
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");

  // 4 Export: the one primary button on Review & Adjust starts the Export
  // in the same click; the Export tab becomes current and shows progress.
  await expect(page.locator("#step-commit")).toBeHidden();
  await expect(page.locator("#export text")).toHaveText("Export");
  await expect(page.locator("#export-helper")).toHaveText("Uses 1 Token");
  await expectExportTabNotYet(page);
  const download = page.waitForEvent("download", { timeout: 120000 });
  await page.mouse.click(856, 605);
  await expect(page.locator("#step-3")).toHaveAttribute("data-checked", "true");
  await expect(page.locator("#step-4")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#step-4")).toHaveAttribute("data-state", "current");
  await expect(page.locator("#step-4 .step-tab")).toHaveAttribute("stroke", "#2EE8FF");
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

test("S3-FlowV2: fewer than three tracked positions fails and does not draw a guessed arc", async ({ page }) => {
  await page.addInitScript(() => { window.__forceEmptyTrack = true; });
  await drive.openWithClip(page, CLIP);
  await stepTo(page, IT);
  await page.mouse.click(IBP[0], IBP[1]);
  await page.waitForFunction(() => window.MarkingClip.flow.step === 2);
  await page.mouse.click(LL[0], LL[1]);
  await page.waitForFunction(() => window.FlightModeller.current && window.FlightModeller.current.status === "failed", null, { timeout: 120000 });
  expect(await page.evaluate(() => window.FlightModeller.current.flightFit)).toBeNull();
  expect(await page.evaluate(() => window.FlightModeller.current.track)).toBeNull();
  expect(await page.evaluate(() => window.__renderer().pointCount)).toBe(0);
  await expect(page.locator("#traice g[data-role=core] line")).toHaveCount(0);
  await expect(page.locator("#step-instruction")).toHaveText("This Traice couldn't be made from these marks. Move a mark, change the impact frame or change Hang Time.");
  await expect(page.locator("#step-fix")).toHaveCount(0);
  await expectExportTabNotYet(page);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
});

test("S3-FlowV2: going back to a checked step and changing it clears the later steps", async ({ page }) => {
  await drive.openWithClip(page, CLIP);
  await drive.placeMarks(page, { it: IT, ibp: IBP, ll: LL, frameCount: await frameCount(page), hang: 2.3 });
  await ready(page);
  // A done tab opens again: Ball at Impact, on the impact frame.
  await page.locator("#step-1").click();
  await expect(page.locator("#step-1")).toHaveAttribute("aria-current", "step");
  await page.waitForFunction((n) => document.getElementById("frame-indicator").textContent === "Frame " + n, IT);
  await expect(page.locator("#step-2")).toHaveAttribute("data-checked", "true");
  // Landing Spot again: one new click makes the Traice again.
  await page.locator("#step-2").click();
  await expect(page.locator("#step-2")).toHaveAttribute("aria-current", "step");
  await page.mouse.click(LL[0] + 20, LL[1]);
  await expect(page.locator("#step-3")).toHaveAttribute("aria-current", "step");
  await ready(page);
  expect(await page.evaluate(() => window.Renderer.currentTraicer().handOff["Landing Location"].x * 768 + 152)).toBeCloseTo(LL[0] + 20, 0);
  // The Customer's Hang Time stays.
  expect(await page.evaluate(() => window.Renderer.currentTraicer().handOff["Hang Time"].seconds)).toBe(2.3);
});

// PM, 5 Dec 2026 (11:27 and 11:44 AM ET): after a change in Review &
// Adjust the preview plays again from Impact Timing, through the landing,
// Fade off after and the fade, and pauses once the Traice has completely
// gone (or at the Clip's end). The marks and their tabs are hidden while it
// plays. Progress is only in the right panel; the rail names the Clip.
test("S3-FlowV2: a change replays from impact until the Traice has gone, marks hidden while it plays", async ({ page }) => {
  await drive.openWithClip(page, CLIP);
  const count = await frameCount(page);
  // The rail: the Clip's file name, wrapped to 2 lines if needed, with
  // the full name as the tooltip (PM, 5 Dec 2026, 5:03 PM ET).
  const rail = page.locator("#thumbnail-label");
  const label = await rail.evaluate((node) => {
    const tspans = [...node.querySelectorAll("tspan")];
    const lines = tspans.length ? tspans.map((t) => t.textContent) : [node.textContent];
    return {
      text: lines.join(" "),
      lines,
      widths: (tspans.length ? tspans : [node]).map((t) => t.getComputedTextLength()),
    };
  });
  expect(label.text).toContain("Hole 1 Shot 1");
  expect(label.text.includes("\u2026") && !label.text.startsWith("\u2026")).toBe(false);
  expect(label.lines.length).toBeLessThanOrEqual(2);
  expect(label.widths.every((w) => w <= 96)).toBe(true);
  await expect(rail).toHaveAttribute("title", path.basename(CLIP));
  await stepTo(page, IT);
  await page.mouse.click(IBP[0], IBP[1]);
  await page.mouse.click(LL[0], LL[1]);
  // Making the Traice: progress in the panel, nothing over the picture.
  await expect(page.locator("#fit-progress")).toBeVisible();
  await expect(page.locator("#waiting-chip")).toHaveCount(0);
  await ready(page);
  await page.waitForFunction(() => document.getElementById("play-state").getAttribute("data-state") === "playing");
  await page.locator("#play-state").click();
  await expect(page.locator("#place-marks [data-mark]")).not.toHaveCount(0);

  // PM, 5 Dec 2026 (12:18 PM ET): no graphics in the right panel. It
  // holds only the short instruction text for the step: no illustration,
  // no empty slot, no placeholder.
  const panel = await page.evaluate(() => {
    const inPanel = (r) => r.width > 0 && r.height > 0 && r.left >= 940 && r.right <= 1240 && r.top >= 48 && r.bottom <= 652;
    const graphics = [...document.querySelectorAll("#screen-editor img, #screen-editor image, #screen-editor svg svg, #screen-editor svg g, #screen-editor svg path, #screen-editor svg circle, #screen-editor svg rect, #screen-editor object, #screen-editor picture, #screen-editor canvas")]
      .filter((node) => node.id !== "step-panel-bg" && !node.closest("#editor-overlay") && inPanel(node.getBoundingClientRect()))
      .map((node) => node.tagName + "#" + node.id);
    const visibleText = [...document.querySelectorAll("#screen-editor *")]
      .filter((node) => node.children.length === 0 && node.textContent.trim() && inPanel(node.getBoundingClientRect()) && getComputedStyle(node).visibility !== "hidden")
      .map((node) => node.id);
    return { graphics, visibleText, slots: document.querySelectorAll("#panel-slot, #panel-graphic, #panel-hint").length };
  });
  expect(panel.graphics).toEqual([]);
  expect(panel.slots).toBe(0);
  expect(panel.visibleText).toEqual(["step-instruction", "step-note"]);
  await expect(page.locator("#step-instruction")).toHaveText(REVIEW);
  await expect(page.locator("#step-note")).toHaveText(REVIEW_NOTE);

  // A change: Hang Time up one step. The Traice is made again, then plays
  // from Impact Timing.
  await page.locator("#hang-time-up").click();
  await page.waitForFunction(() => document.getElementById("play-state").getAttribute("data-state") === "playing", null, { timeout: 120000 });
  const seen = [];
  while (await page.evaluate(() => document.getElementById("play-state").getAttribute("data-state")) === "playing") {
    seen.push(await page.evaluate(() => ({
      frame: Number(document.getElementById("frame-indicator").textContent.replace("Frame ", "")),
      marks: document.querySelectorAll("#place-marks > *").length,
      chip: !!document.getElementById("waiting-chip"),
    })));
    await page.waitForTimeout(100);
  }
  expect(seen.length).toBeGreaterThan(3);
  for (const row of seen) {
    expect(row.frame).toBeGreaterThanOrEqual(IT);
    expect(row.marks).toBe(0);
    expect(row.chip).toBe(false);
  }
  // Paused where the Traice has completely gone: landing frame, then Fade
  // off after (1.0 s) and the 0.5 s fade; the marks are back.
  const gone = await page.evaluate((frames) => {
    const fit = window.Renderer.currentTraicer().flightFit;
    const rate = fit.frameRate.numerator / fit.frameRate.denominator;
    const at = Math.min(frames, fit.endFrame + Math.ceil((window.Renderer.fadeAfter() + window.Renderer.FADE_SECONDS) * rate - 1e-9));
    return { at, opacityBefore: window.Renderer.fadeOpacity(fit, at - 1, window.Renderer.fadeAfter()), opacityAt: window.Renderer.fadeOpacity(fit, at, window.Renderer.fadeAfter()) };
  }, count);
  expect(gone.opacityBefore).toBeGreaterThan(0);
  expect(gone.opacityAt).toBe(0);
  await expect(page.locator("#play-state")).toHaveAttribute("data-state", "paused");
  expect(await frameShown(page)).toBe(gone.at);
  await expect(page.locator("#place-marks [data-mark]")).not.toHaveCount(0);

  // Fade off after changed: no refit, the same replay from Impact Timing.
  await page.locator("#fade-after-down").click();
  await page.waitForFunction(() => document.getElementById("play-state").getAttribute("data-state") === "playing", null, { timeout: 30000 });
  expect(await frameShown(page)).toBeLessThan(gone.at);
  await page.waitForFunction(() => document.getElementById("play-state").getAttribute("data-state") === "paused", null, { timeout: 60000 });
  const goneSooner = await page.evaluate((frames) => {
    const fit = window.Renderer.currentTraicer().flightFit;
    const rate = fit.frameRate.numerator / fit.frameRate.denominator;
    return Math.min(frames, fit.endFrame + Math.ceil((window.Renderer.fadeAfter() + window.Renderer.FADE_SECONDS) * rate - 1e-9));
  }, count);
  expect(goneSooner).toBeLessThan(gone.at);
  expect(await frameShown(page)).toBe(goneSooner);
});
