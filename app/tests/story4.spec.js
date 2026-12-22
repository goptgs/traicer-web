/*
 * Story 4, several Clips (PM rulings, 5 Dec 2026, 3:45 PM ET; FLOWS.md
 * Story 4, S4-H1..H7, U6 and U7). Three small Clips made here with ffmpeg
 * (2.5 s, 1280x720, a white ball on an arc; test-clips/ is not in the repo)
 * are brought in at once under three Clip names, plus a file that is not a
 * video for U7.
 */
const { test, expect } = require("@playwright/test");
test.beforeEach(async ({ page }) => {
  // The download path, as browsers without showSaveFilePicker take.
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
});
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const drive = require("../tools/lib/drive");
const { uploadChooser } = require("./helpers/clip");

const DIR = "test-clips/story4";
const BASE = path.join(DIR, "arc-150.mp4");
const NOT_VIDEO = "test-clips/not-a-video.mp4";
const SIZE = { width: 1280, height: 720 };
const NAMES = [
  "2026.12.05 Story Hole 1 Shot 1 CLIP.mp4",
  "2026.12.05 Story Hole 2 Shot 1 CLIP.mp4",
  "2026.12.05 Story Hole 3 Shot 1 CLIP.mp4",
];
const BROKEN = "2026.12.05 Story Hole 4 Shot 1 CLIP.mp4";
const OPEN9 = "This Clip could not be brought in. Your other Clips are unaffected.";
const MARKS = {
  ibp: drive.appPoint(480, 520, SIZE),
  it: 31,
  hang: 1.5,
  frameCount: 150,
};
const LANDING = [drive.appPoint(642, 239, SIZE), drive.appPoint(600, 260, SIZE), drive.appPoint(660, 250, SIZE)];

test.describe.configure({ mode: "serial", timeout: 240000 });

test.beforeAll(() => {
  fs.mkdirSync(DIR, { recursive: true });
  if (fs.existsSync(BASE)) return;
  execFileSync("ffmpeg", [
    "-y", "-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", "color=c=0x2f5d2a:s=1280x720:r=60,format=yuv420p,noise=alls=10:allf=t",
    "-f", "lavfi", "-i", "color=c=white:s=10x10:r=60,format=yuva420p,geq=lum=235:cb=128:cr=128:a='if(lte(hypot(X-4.5\\,Y-4.5)\\,4.6)\\,255\\,0)'",
    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
    "-filter_complex", "[0][1]overlay=eval=frame:enable='lt(n,121)':x='480+120*max(0,(n-31)/60)-8*pow(max(0,(n-31)/60),2)-5':y='520-300*max(0,(n-31)/60)+75*pow(max(0,(n-31)/60),2)-5'[v]",
    "-map", "[v]", "-map", "2:a",
    "-frames:v", "150", "-t", "2.5",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-g", "30",
    "-c:a", "aac", "-shortest", "-movflags", "+faststart",
    BASE,
  ], { stdio: "inherit" });
});

function clipFiles(count, withBroken) {
  const buffer = fs.readFileSync(BASE);
  const files = NAMES.slice(0, count).map((name) => ({ name, mimeType: "video/mp4", buffer }));
  if (withBroken) files.splice(1, 0, { name: BROKEN, mimeType: "video/mp4", buffer: fs.readFileSync(NOT_VIDEO) });
  return files;
}

async function openWithClips(page, files) {
  await page.addInitScript(() => { window.__pricingSignedIn = "existing-test@traicer.local"; });
  await page.goto("/");
  const chooser = await uploadChooser(page);
  await chooser.setFiles(files);
  await expect(page.locator("#screen-editor")).toBeVisible({ timeout: 20000 });
  await page.evaluate(() => window.__frameReady);
  await expect.poll(() => page.evaluate(() => window.TraicerClips.list().length), { timeout: 30000 }).toBe(files.length);
}

function clips(page) {
  return page.evaluate(() => window.TraicerClips.list());
}

function tile(page, name) {
  return page.locator('.rail-tile[aria-label="' + name + '"]');
}

// Each tile's state (not-started, in-progress, ready, exported, failed,
// exporting) is on its badge group.
function tileState(page, name) {
  return tile(page, name).locator(".tile-ready");
}


function railLabel(locator) {
  return locator.evaluate((node) => {
    const tspans = [...node.querySelectorAll("tspan")];
    const lines = tspans.length ? tspans.map((t) => t.textContent) : [node.textContent];
    const widths = (tspans.length ? tspans : [node]).map((t) => t.getComputedTextLength());
    return {
      lines,
      text: lines.join(" "),
      title: node.getAttribute("title"),
      widths,
    };
  });
}


async function select(page, name) {
  await tile(page, name).click();
  await expect(page.locator("#thumbnail-label")).toHaveText(await page.evaluate((n) => {
    // The label is the file name, cut to the tile.
    return document.querySelector('.rail-tile[aria-label="' + n + '"] .tile-label').textContent;
  }, name));
  await page.evaluate(() => window.__frameReady);
}

async function ready(page) {
  await page.waitForFunction(() => window.__renderer().state === "ready", null, { timeout: 60000 });
}

// Ball at Impact, then Landing Spot (Hang Time as entered).
async function markClip(page, index) {
  await drive.placeMarks(page, Object.assign({}, MARKS, { ll: LANDING[index] }));
  await ready(page);
  await page.evaluate(() => window.__frameReady);
}

function noDialogs(page) {
  const seen = [];
  page.on("dialog", (dialog) => {
    seen.push(dialog.type() + ": " + dialog.message());
    dialog.dismiss().catch(() => {});
  });
  return seen;
}

function traicerKey(page) {
  return page.evaluate(() => {
    const t = window.Renderer.currentTraicer();
    return t ? window.ExportRules.traicerKey(t) : null;
  });
}

function decoding(page) {
  return page.evaluate(() => ({
    videos: [...document.querySelectorAll("video")].map((v) => v.getAttribute("src")),
    decoding: window.TraicerClips.list().filter((c) => c.decoding).map((c) => c.name),
  }));
}

test("S4-H1, S4-H2, ruling 2: several Clips at once, one Thumbnail each, the first selected, only it decoded", async ({ page }) => {
  const dialogs = noDialogs(page);
  await openWithClips(page, clipFiles(3));
  const list = await clips(page);
  expect(list.map((c) => c.name)).toEqual(NAMES);
  // OPEN 13 closed: the first new Clip is selected; there is no "Select any Clip." state.
  expect(list.map((c) => c.selected)).toEqual([true, false, false]);
  expect(list.map((c) => c.status)).toEqual(["not-started", "not-started", "not-started"]);
  await expect(page.locator("#screen-editor")).not.toContainText("Select any Clip");
  // One Thumbnail per Clip, each its own image.
  const hrefs = await page.locator(".rail-tile image").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("href")));
  expect(hrefs).toHaveLength(3);
  hrefs.forEach((href) => expect(href).toMatch(/^blob:/));
  expect(new Set(hrefs).size).toBe(3);
  // Each tile is named by its file name (wrapped to 2 lines if needed).
  // The full name is the tooltip and the aria-label.
  const labels = page.locator(".rail-tile .tile-label");
  await expect(labels).toHaveCount(3);
  const shown = await Promise.all([0, 1, 2].map((i) => railLabel(labels.nth(i))));
  expect(shown.map((row) => row.title)).toEqual(NAMES);
  for (const row of shown) {
    expect(row.lines.length).toBeLessThanOrEqual(2);
    expect(row.widths.every((w) => w <= 96)).toBe(true);
  }
  expect(await page.locator(".rail-tile").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("aria-label")))).toEqual(NAMES);
  // S4-H2: only the selected Clip is in front, and only it has a video.
  let d = await decoding(page);
  expect(d.videos).toHaveLength(1);
  expect(d.decoding).toEqual([NAMES[0]]);
  await select(page, NAMES[2]);
  d = await decoding(page);
  expect(d.videos).toHaveLength(1);
  expect(d.decoding).toEqual([NAMES[2]]);
  expect(await page.evaluate(() => window.__clipMetadata().frameCount)).toBe(150);
  await expect(tile(page, NAMES[2])).toHaveAttribute("aria-current", "true");
  await expect(tile(page, NAMES[0])).toHaveAttribute("aria-current", "false");
  expect(dialogs).toEqual([]);
});

test("S4-H3, S4-H5, S4-H6, U5, U6: switching mid-marking keeps each Clip's work, not reset or copied", async ({ page }) => {
  const dialogs = noDialogs(page);
  await openWithClips(page, clipFiles(3));
  // Clip 1: Ball at Impact only, then away before finishing (U6).
  await drive.goToFrame(page, MARKS.it, MARKS.frameCount);
  await page.mouse.click(MARKS.ibp[0], MARKS.ibp[1]);
  await page.waitForFunction(() => window.MarkingClip.flow.step === 2);
  const first = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  await expect(tileState(page, NAMES[0])).toHaveAttribute("data-state", "in-progress");
  await select(page, NAMES[1]);
  // The new Clip is in front, fresh: step 1, no marks, Frame 1.
  expect(await page.evaluate(() => window.MarkingClip.flow.step)).toBe(1);
  expect(await page.evaluate(() => Object.keys(window.MarkingClip.marks).filter((k) => window.MarkingClip.marks[k]).length)).toBe(0);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame 1");
  // Clip 2 to Ready, with its own Fade off after.
  await markClip(page, 1);
  await page.locator("#fade-after-input").fill("2.0");
  await page.locator("#fade-after-input").blur();
  await expect(tileState(page, NAMES[1])).toHaveAttribute("data-state", "ready");
  const secondKey = await traicerKey(page);
  const balance = await page.locator("#token-balance").textContent();
  // S4-H5: back to Clip 1, where it was (Landing Spot, its mark, its frame).
  await select(page, NAMES[0]);
  expect(await page.evaluate(() => window.MarkingClip.flow.step)).toBe(2);
  expect(await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)))).toEqual(first);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame " + MARKS.it);
  // Not copied: Clip 1 still has the first Fade off after.
  expect(await page.evaluate(() => window.MarkingClip.fadeAfter)).toBe(1);
  // Finish Clip 1 (Landing Spot click) with Hang Time 1.5.
  await page.evaluate(() => {
    window.__noAutoplay = true;
    window.MarkingAssistant.setHangTime(window.MarkingClip, 1.5);
    window.MarkingClip.hangEstimated = false;
  });
  await page.mouse.click(LANDING[0][0], LANDING[0][1]);
  await ready(page);
  const firstKey = await traicerKey(page);
  expect(firstKey).not.toBe(secondKey);
  // S4-H6: away and back, twice; marks, Hang Time, Flight Fit, Style,
  // Fade off after and Traicer intact.
  const snapshot = () => page.evaluate(() => {
    const t = window.Renderer.currentTraicer();
    return {
      marks: JSON.parse(JSON.stringify(window.MarkingClip.marks)),
      hang: window.MarkingClip.hangTime && window.MarkingClip.hangTime.seconds,
      fade: window.MarkingClip.fadeAfter,
      style: window.__clipStyle().id,
      step: window.MarkingClip.flow.step,
      fit: t && JSON.stringify(t.flightFit),
      key: t && window.ExportRules.traicerKey(t),
    };
  });
  const one = await snapshot();
  await select(page, NAMES[1]);
  await page.waitForFunction(() => window.__renderer().state === "ready");
  const two = await snapshot();
  expect(two.key).toBe(secondKey);
  expect(two.fade).toBe(2);
  await select(page, NAMES[0]);
  await page.waitForFunction(() => window.__renderer().state === "ready");
  expect(await snapshot()).toEqual(one);
  await select(page, NAMES[1]);
  await page.waitForFunction(() => window.__renderer().state === "ready");
  expect(await snapshot()).toEqual(two);
  // S4-H3: no Token for making or showing a Traice.
  await expect(page.locator("#token-balance")).toHaveText(balance);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  // Clip 3 never touched.
  await expect(tileState(page, NAMES[2])).toHaveAttribute("data-state", "not-started");
  // Switching asked nothing.
  expect(dialogs).toEqual([]);
});

test("S4-H4, S4-H7, ruling 6: Export all Ready, one Token per Exported Video, per-Clip progress", async ({ page }) => {
  await openWithClips(page, clipFiles(3));
  await markClip(page, 0);
  await expect(page.locator("#export-all")).toBeVisible();
  await expect(page.locator("#export-all text")).toHaveText("Export all Ready (1)");
  await expect(page.locator("#export-all-helper")).toHaveText("Uses 1 Token");
  await select(page, NAMES[1]);
  await markClip(page, 1);
  // Shown before it is pressed.
  await expect(page.locator("#export-all text")).toHaveText("Export all Ready (2)");
  await expect(page.locator("#export-all-helper")).toHaveText("Uses 2 Tokens");
  await expect(page.locator("#export-all")).toHaveAttribute("aria-disabled", "false");
  const downloads = [];
  page.on("download", (item) => downloads.push(item.suggestedFilename()));
  // Progress per Clip, on its tile and in the panel.
  await page.evaluate(() => {
    window.__progressSeen = [];
    const record = window.Exporter.record;
    window.Exporter.record = (traicer, options) => record(traicer, Object.assign({}, options, {
      onProgress: (p) => {
        options.onProgress(p);
        const tile = document.querySelector('.rail-tile[aria-label="' + traicer.clip.name + '"]');
        const bar = tile && tile.querySelector(".tile-progress");
        window.__progressSeen.push({
          name: traicer.clip.name,
          tile: !!bar && bar.getAttribute("display") !== "none",
          state: tile && tile.querySelector(".tile-ready").getAttribute("data-state"),
          panel: !!document.querySelector('#export-all-progress .export-all-row[data-state="exporting"]'),
        });
      },
    }));
  });
  await page.locator("#export-all").click();
  await expect(page.locator("#export-all-progress .export-all-row")).toHaveCount(2);
  await expect(page.locator('#export-all-progress .export-all-row[data-state="done"]')).toHaveCount(2, { timeout: 120000 });
  await expect.poll(() => downloads.length, { timeout: 10000 }).toBe(2);
  // Each its own MP4, named after its Clip, in turn.
  expect(downloads).toEqual([
    "2026.12.05 Story Hole 1 Shot 1 TrAIcer v1.mp4",
    "2026.12.05 Story Hole 2 Shot 1 TrAIcer v1.mp4",
  ]);
  await expect(page.locator("#token-balance")).toHaveText("8 Tokens");
  await expect(page.locator("#export-all-progress .progress-text")).toHaveText(["Exported. 1 Token used.", "Exported. 1 Token used."]);
  const seen = await page.evaluate(() => window.__progressSeen);
  for (const name of NAMES.slice(0, 2)) {
    const mine = seen.filter((s) => s.name === name);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.some((s) => s.tile && s.state === "exporting" && s.panel)).toBe(true);
  }
  await expect(tileState(page, NAMES[0])).toHaveAttribute("data-state", "exported");
  await expect(tileState(page, NAMES[1])).toHaveAttribute("data-state", "exported");
  await expect(page.locator("#thumbnail-ready text")).toHaveText("Exported");
  // Nothing left Ready: the button counts 0 and is off.
  await expect(page.locator("#export-all text")).toHaveText("Export all Ready (0)");
  await expect(page.locator("#export-all")).toHaveAttribute("aria-disabled", "true");
  // S4-H4: the per-Clip Export of a changed Traicer collects one Token.
  await page.locator("#fade-after-up").click();
  await expect(tileState(page, NAMES[1])).toHaveAttribute("data-state", "ready");
  await expect(page.locator("#export-helper")).toHaveText("Uses 1 Token");
  const one = page.waitForEvent("download", { timeout: 120000 });
  await page.locator("#export").click();
  expect((await one).suggestedFilename()).toBe("2026.12.05 Story Hole 2 Shot 1 TrAIcer v2.mp4");
  await expect(page.locator("#token-balance")).toHaveText("7 Tokens");
});

test("Ruling 6: a failed Export collects no Token and the rest carry on", async ({ page }) => {
  await openWithClips(page, clipFiles(3));
  for (let i = 0; i < 3; i += 1) {
    if (i) await select(page, NAMES[i]);
    await markClip(page, i);
  }
  await expect(page.locator("#export-all text")).toHaveText("Export all Ready (3)");
  await expect(page.locator("#export-all-helper")).toHaveText("Uses 3 Tokens");
  await page.evaluate((broken) => {
    const record = window.Exporter.record;
    window.Exporter.record = (traicer, options) => traicer.clip.name === broken
      ? Promise.reject("encode-failed")
      : record(traicer, options);
  }, NAMES[1]);
  const downloads = [];
  page.on("download", (item) => downloads.push(item.suggestedFilename()));
  await page.locator("#export-all").click();
  await expect(page.locator('#export-all-progress .export-all-row[data-state="done"]')).toHaveCount(2, { timeout: 180000 });
  await expect(page.locator('#export-all-progress .export-all-row[data-state="failed"]')).toHaveCount(1);
  await expect(page.locator('#export-all-progress .export-all-row[data-state="failed"] .progress-text')).toHaveText("Export didn't finish. No Token was taken. Try again.");
  await expect.poll(() => downloads.length, { timeout: 10000 }).toBe(2);
  expect(downloads).toEqual([
    "2026.12.05 Story Hole 1 Shot 1 TrAIcer v1.mp4",
    "2026.12.05 Story Hole 3 Shot 1 TrAIcer v1.mp4",
  ]);
  // Two Videos, two Tokens; none for the failed one.
  await expect(page.locator("#token-balance")).toHaveText("8 Tokens");
  await expect(tileState(page, NAMES[1])).toHaveAttribute("data-state", "ready");
  await expect(page.locator("#export-all text")).toHaveText("Export all Ready (1)");
});

test("Ruling 6: with fewer Tokens than Ready Clips the button says so and exports nothing", async ({ page }) => {
  await page.addInitScript(() => { window.__startTokens = 1; });
  await openWithClips(page, clipFiles(2));
  await markClip(page, 0);
  await select(page, NAMES[1]);
  await markClip(page, 1);
  await expect(page.locator("#token-balance")).toHaveText("1 Token");
  await expect(page.locator("#export-all text")).toHaveText("Not enough Tokens");
  await expect(page.locator("#export-all-helper")).toHaveText("Uses 2 Tokens. You have 1.");
  await expect(page.locator("#export-all")).toHaveAttribute("aria-disabled", "true");
  const downloads = [];
  page.on("download", (item) => downloads.push(item.suggestedFilename()));
  let recorded = 0;
  await page.exposeFunction("__countRecord", () => { recorded += 1; });
  await page.evaluate(() => {
    const record = window.Exporter.record;
    window.Exporter.record = (t, o) => { window.__countRecord(); return record(t, o); };
  });
  // The button is off (aria-disabled); a press does nothing.
  await page.locator("#export-all").click({ force: true });
  await page.waitForTimeout(1500);
  expect(recorded).toBe(0);
  expect(downloads).toEqual([]);
  await expect(page.locator("#token-balance")).toHaveText("1 Token");
  await expect(page.locator("#export-all-progress")).toHaveCount(0);
});

test("U7, ruling 5: a Clip that fails the check stays in the rail with a reason and remove; the others carry on", async ({ page }) => {
  const dialogs = noDialogs(page);
  await openWithClips(page, clipFiles(2, true));
  const list = await clips(page);
  expect(list.map((c) => c.status).sort()).toEqual(["failed", "not-started", "not-started"]);
  const failed = tile(page, BROKEN);
  await expect(failed.locator(".tile-ready")).toHaveAttribute("data-state", "failed");
  await expect(failed.locator(".tile-failed")).toHaveText("Could not bebrought in");
  await expect(failed.locator(".tile-label")).toHaveAttribute("title", BROKEN);
  expect((await railLabel(failed.locator(".tile-label"))).text).toContain("Hole 4");
  await expect(page.locator("#clip-failed")).toHaveText(OPEN9);
  // A failed Clip cannot be selected.
  await failed.click({ position: { x: 60, y: 30 } });
  expect((await clips(page)).find((c) => c.name === BROKEN).selected).toBe(false);
  // The others carry on: a Traice on the first.
  expect((await clips(page)).find((c) => c.selected).name).toBe(NAMES[0]);
  await markClip(page, 0);
  await expect(tileState(page, NAMES[0])).toHaveAttribute("data-state", "ready");
  // Remove (x), shown on a failed tile; no marks, so no question.
  await expect(failed.locator(".tile-remove")).toHaveClass(/tile-remove-shown/);
  await failed.locator(".tile-remove").click();
  await expect(failed).toHaveCount(0);
  await expect(page.locator("#clip-failed")).toHaveCount(0);
  expect(dialogs).toEqual([]);
});

test("Rulings 1 and 4: the Add tile adds Clips without interrupting; remove asks only when the Clip has marks", async ({ page }) => {
  await openWithClips(page, clipFiles(1));
  // One Clip: no Export all.
  await expect(page.locator("#export-all")).toHaveCount(0);
  await drive.goToFrame(page, MARKS.it, MARKS.frameCount);
  await page.mouse.click(MARKS.ibp[0], MARKS.ibp[1]);
  await page.waitForFunction(() => window.MarkingClip.flow.step === 2);
  const chooserPromise = page.waitForEvent("filechooser");
  await page.locator("#clip-add").click();
  const chooser = await chooserPromise;
  expect(chooser.isMultiple()).toBe(true);
  const buffer = fs.readFileSync(BASE);
  await chooser.setFiles([
    { name: NAMES[1], mimeType: "video/mp4", buffer },
    { name: NAMES[2], mimeType: "video/mp4", buffer },
  ]);
  await expect.poll(() => clips(page).then((l) => l.length), { timeout: 30000 }).toBe(3);
  // Never interrupted: the first Clip is still in front, still on Landing Spot.
  const list = await clips(page);
  expect(list.find((c) => c.selected).name).toBe(NAMES[0]);
  expect(await page.evaluate(() => window.MarkingClip.flow.step)).toBe(2);
  await expect(page.locator("#export-all")).toBeVisible();
  // Remove a Clip without marks: no question.
  const asked = [];
  page.on("dialog", (dialog) => {
    asked.push(dialog.type() + ": " + dialog.message());
    if (dialog.type() === "confirm" && asked.length === 1) dialog.dismiss();
    else dialog.accept();
  });
  await tile(page, NAMES[2]).hover();
  await tile(page, NAMES[2]).locator(".tile-remove").click();
  await expect(tile(page, NAMES[2])).toHaveCount(0);
  expect(asked).toEqual([]);
  // Remove the Clip with marks: asked; No keeps it, Yes removes it.
  await tile(page, NAMES[0]).hover();
  await tile(page, NAMES[0]).locator(".tile-remove").click();
  expect(asked).toEqual(["confirm: Remove this Clip? Its marks will be lost."]);
  await expect(tile(page, NAMES[0])).toHaveCount(1);
  await tile(page, NAMES[0]).locator(".tile-remove").click();
  await expect(tile(page, NAMES[0])).toHaveCount(0);
  expect(asked).toHaveLength(2);
  // The next Clip comes to the front by itself.
  const after = await clips(page);
  expect(after.map((c) => c.name)).toEqual([NAMES[1]]);
  expect(after[0].selected).toBe(true);
  await expect(page.locator("#thumbnail-tile")).toHaveAttribute("aria-label", NAMES[1]);
  await expect(page.locator("#export-all")).toHaveCount(0);
});

test("Ruling 7: leaving with marks not yet Exported asks the browser's own question", async ({ page }) => {
  await openWithClips(page, clipFiles(2));
  // No marks: nothing to ask.
  expect(await page.evaluate(() => window.TraicerClips.unexportedMarks())).toBe(false);
  await select(page, NAMES[1]);
  await drive.goToFrame(page, MARKS.it, MARKS.frameCount);
  await page.mouse.click(MARKS.ibp[0], MARKS.ibp[1]);
  await page.waitForFunction(() => window.MarkingClip.flow.step === 2);
  // Marks on a Clip that is not in front count too.
  await select(page, NAMES[0]);
  expect(await page.evaluate(() => window.TraicerClips.unexportedMarks())).toBe(true);
  const dialog = page.waitForEvent("dialog");
  page.close({ runBeforeUnload: true });
  const asked = await dialog;
  expect(asked.type()).toBe("beforeunload");
  await asked.accept();
});

test("Rail labels wrap so a shared date still shows Hole and Shot, a short name is unchanged, and a very long name is cut from the start", async ({ page }) => {
  const shot1 = "2026.09.26 Amelia Hole 2 Shot 1.mp4";
  const shot2 = "2026.09.26 Amelia Hole 2 Shot 2.mp4";
  const shortName = "c1382.mp4";
  const longName = "2026.09.26 Saturday Morning Club Championship Qualifying Round Extra Long Tee Hole 18 Shot 3 CLIP.mp4";
  const buffer = fs.readFileSync(BASE);
  const names = [shot1, shot2, shortName, longName];
  await openWithClips(page, names.map((name) => ({ name, mimeType: "video/mp4", buffer })));
  const labels = page.locator(".rail-tile .tile-label");
  await expect(labels).toHaveCount(4);
  const shown = await Promise.all([0, 1, 2, 3].map((i) => railLabel(labels.nth(i))));

  expect(shown[0].title).toBe(shot1);
  expect(shown[1].title).toBe(shot2);
  expect(shown[0].text).toContain("Hole 2 Shot 1");
  expect(shown[1].text).toContain("Hole 2 Shot 2");
  expect(shown[0].text).not.toBe(shown[1].text);
  for (const row of shown.slice(0, 2)) {
    // A leading "…" is the start-cut; never a middle cut.
    const ellipsis = row.text.indexOf("\u2026");
    expect(ellipsis === -1 || ellipsis === 0).toBe(true);
    expect(row.text.indexOf("\u2026", 1)).toBe(-1);
    expect(row.lines.length).toBeLessThanOrEqual(2);
    expect(row.widths.every((w) => w <= 96)).toBe(true);
  }

  expect(shown[2].title).toBe(shortName);
  expect(shown[2].lines).toEqual([shortName]);
  expect(shown[2].text).toBe(shortName);
  expect(shown[2].widths[0]).toBeLessThanOrEqual(96);

  expect(shown[3].title).toBe(longName);
  expect(shown[3].text.startsWith("\u2026")).toBe(true);
  expect(shown[3].text.indexOf("\u2026")).toBe(0);
  expect(shown[3].text.indexOf("\u2026", 1)).toBe(-1);
  expect(shown[3].text).toContain("Hole 18 Shot 3");
  expect(shown[3].lines.length).toBeLessThanOrEqual(2);
  expect(shown[3].widths.every((w) => w <= 96)).toBe(true);
});
