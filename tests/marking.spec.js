const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const { openWithClip, uploadChooser, isLocalRequest } = require('./helpers/clip');
const { ensureC1382 } = require('../test/make-clips');

// Flow v2 (PM, 4 Dec 2026; 8:24 AM ET): 1 Ball at impact, 2 Landing,
// 3 Watch, 4 Export. The Marks rail, "any order" and "Mark this frame"
// are withdrawn.
const FRAME_COUNT = 1382;
const STEP1 = 'Step to the first frame where the ball has been struck, then click the ball.';
const IBP = { x: 501.1, y: 336.3 };
const LL = { x: 623.3, y: 294 };

test.describe.configure({ mode: 'serial', timeout: 120000 });
test.use({ actionTimeout: 8000 });

test.beforeAll(() => {
  ensureC1382();
});

async function openEditor(page) {
  await openWithClip(page, 'test-clips/c1382.mp4');
  await expect(page.locator('#clip-video')).toBeVisible();
}

async function goToFrame(page, frame) {
  await page.evaluate((n) => window.__testingShowFrame(n), frame);
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame ' + frame);
}

function frameX(frame) {
  return 196 + 712 * (frame - 1) / (FRAME_COUNT - 1);
}

async function assertLaidOut(page) {
  const boxes = await page.evaluate(() => {
    const pick = [];
    const consider = (node) => {
      if (!node || node.getAttribute('display') === 'none') return;
      const rect = node.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      pick.push({
        name: node.id || (node.textContent || '').slice(0, 32),
        x: rect.x,
        y: rect.y,
        r: rect.right,
        b: rect.bottom,
      });
    };
    ['step-back', 'step-forward', 'play-state', 'timeline-play', 'frame-indicator', 'message-5a'].forEach((id) => {
      consider(document.getElementById(id));
    });
    document.querySelectorAll('#place-marks text').forEach(consider);
    return pick;
  });
  expect(boxes.length).toBeGreaterThan(4);
  for (const box of boxes) {
    expect(box.x, box.name).toBeGreaterThanOrEqual(-0.5);
    expect(box.y, box.name).toBeGreaterThanOrEqual(-0.5);
    expect(box.r, box.name).toBeLessThanOrEqual(1280.5);
    expect(box.b, box.name).toBeLessThanOrEqual(720.5);
  }
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];
      const b = boxes[j];
      const hit = a.x < b.r - 0.5 && a.r > b.x + 0.5 && a.y < b.b - 0.5 && a.b > b.y + 0.5;
      expect(hit, a.name + ' overlaps ' + b.name).toBe(false);
    }
  }
}

async function commit(page) {
  await expect(page.locator('#step-commit')).toBeEnabled();
  await page.locator('#step-commit').click();
}

// Step 1 on a frame, then commit: Initial Ball Position and Impact Timing.
async function ballAtImpact(page, frame, point) {
  await goToFrame(page, frame);
  await page.mouse.click(point.x, point.y);
  await commit(page);
  await expect(page.locator('#step-2')).toHaveAttribute('aria-current', 'step');
}

async function readFrameCode(page) {
  return page.evaluate(() => new Promise((resolve) => {
    const video = document.getElementById('clip-video');
    const paint = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(video, 0, 0, 1280, 720);
      let code = 0;
      for (let bit = 0; bit < 12; bit += 1) {
        const pixel = context.getImageData(64 * bit + 32, 680, 1, 1).data;
        const luma = 0.2126 * pixel[0] + 0.7152 * pixel[1] + 0.0722 * pixel[2];
        if (luma > 128) code += 2 ** bit;
      }
      resolve(code);
    };
    if (video.requestVideoFrameCallback && video.seeking) {
      const timer = setTimeout(paint, 400);
      video.requestVideoFrameCallback(() => {
        clearTimeout(timer);
        paint();
      });
    } else paint();
  }));
}

test('M1 F76 play, pause, and frame step', async ({ page }) => {
  await openEditor(page);
  await page.locator('#play-state').click();
  await expect(page.locator('#play-state')).toHaveAttribute('data-state', 'playing');
  await page.waitForFunction(() => {
    const text = document.getElementById('frame-indicator').textContent;
    return Number(text.replace('Frame ', '')) > 1;
  });
  const cx = Number(await page.locator('#timeline-playhead').getAttribute('cx'));
  expect(cx).toBeGreaterThan(196);
  await page.locator('#play-state').click();
  await expect(page.locator('#play-state')).toHaveAttribute('data-state', 'paused');
  const paused = await page.locator('#frame-indicator').textContent();
  const n = Number(paused.replace('Frame ', ''));
  await page.locator('#step-forward').click();
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame ' + (n + 1));
  const reading = await page.locator('#clip-video').evaluate((video) => ({
    time: video.currentTime,
    frame: document.getElementById('frame-indicator').textContent,
  }));
  const shown = Number(reading.frame.replace('Frame ', ''));
  const half = 0.5 * 1001 / 120000;
  const expectedTime = (shown - 1 + 0.5) * 1001 / 120000;
  const debug = await page.evaluate(() => window.__seekDebug);
  expect(Math.abs(reading.time - expectedTime), JSON.stringify({ n, shown, time: reading.time, expectedTime, debug })).toBeLessThan(half);
  await page.locator('#step-back').click();
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame ' + n);
  await goToFrame(page, 1);
  await page.locator('#step-back').click();
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 1');
  await goToFrame(page, FRAME_COUNT);
  await page.locator('#step-forward').click();
  await expect(page.locator('#frame-indicator')).toHaveText('Frame ' + FRAME_COUNT);
});

test('M2 S3-H2 U11 one click at impact is both marks; no detection', async ({ page }) => {
  await openEditor(page);
  await goToFrame(page, 189);
  await page.mouse.click(IBP.x, IBP.y);
  await expect(page.locator('#step-commit')).toHaveText('Set ball at impact (frame 189)');
  expect(await page.evaluate(() => window.MarkingClip.marks['Impact Timing'])).toBeNull();
  await commit(page);
  const marks = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  expect(marks['Impact Timing']).toEqual({ frame: 189 });
  expect(Math.abs(marks['Initial Ball Position'].x * 768 + 152 - IBP.x)).toBeLessThanOrEqual(1);
  await expect(page.locator('#step-instruction')).toHaveText('Click where the ball landed.');
  await page.mouse.click(LL.x, LL.y);
  await expect(page.locator('#hang-time-input')).toHaveValue('');
  await expect(page.locator('#place-marks [data-mark]')).toHaveCount(1);
  await expect(page.locator('#moment-ticks [data-mark]')).toHaveCount(1);
  expect(await page.evaluate(() => Object.keys(window.MarkingClip.marks).sort())).toEqual(['Impact Timing', 'Initial Ball Position', 'Landing Location']);
  expect(await page.evaluate(() => window.MarkingClip.hangTime)).toBeNull();
  await expect(page.locator('#mark-landing-moment')).toHaveCount(0);
  await expect(page.locator('#marks-rail')).toHaveCount(0);
});

test('M3 drawn ring and tick', async ({ page }) => {
  await openEditor(page);
  await goToFrame(page, 189);
  await page.mouse.click(IBP.x, IBP.y);
  const ring = page.locator('#place-marks [data-mark="Initial Ball Position"] circle').first();
  const cx = Number(await ring.getAttribute('cx'));
  const cy = Number(await ring.getAttribute('cy'));
  const radius = Number(await ring.getAttribute('r'));
  expect(Math.abs(cx - IBP.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(cy - IBP.y)).toBeLessThanOrEqual(1);
  expect(radius).toBe(11);
  await expect(page.locator('#place-marks text')).toHaveText('Initial Ball Position');
  const tick = page.locator('#moment-ticks polygon');
  const points = await tick.getAttribute('points');
  const tickX = Number(points.split(/[ ,]/)[0]);
  expect(Math.abs(tickX - frameX(189))).toBeLessThanOrEqual(0.5);
});

test('M12 crosshair follows the pointer', async ({ page }) => {
  await openEditor(page);
  await ballAtImpact(page, 189, IBP);
  for (const point of [{ x: 300, y: 200 }, { x: 640, y: 300 }, { x: 800, y: 400 }]) {
    await page.mouse.move(point.x, point.y);
    const transform = await page.locator('#crosshair').getAttribute('transform');
    const match = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(transform);
    expect(Math.abs(Number(match[1]) - point.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(Number(match[2]) - point.y)).toBeLessThanOrEqual(1);
  }
  await expect(page.locator('#step-instruction')).toHaveText('Click where the ball landed.');
  await expect(page.locator('#place-hint')).toHaveCount(0);
  await expect(page.locator('#hover-zoom')).toBeVisible();
  const zoom = await page.locator('#hover-zoom-canvas').evaluate((canvas) => ({
    width: canvas.width,
    height: canvas.height,
  }));
  const picture = await page.evaluate(() => window.__clipMetadata().pictureSize);
  expect(Math.abs(zoom.width / zoom.height - picture.width / picture.height)).toBeLessThan(0.02);
  await page.mouse.move(30, 760);
  await expect(page.locator('#hover-zoom')).toBeHidden();
  await page.screenshot({ path: 'proof/t03/step-2a-landing-location.png' });
});

test('M5 Hang Time on Watch: estimated, then entered; Landing Location does not change it', async ({ page }) => {
  await page.addInitScript(() => { window.__forceEmptyTrack = true; window.__noAutoplay = true; });
  await openEditor(page);
  await ballAtImpact(page, 189, IBP);
  await expect(page.locator('#hang-time-input')).toBeHidden();
  await page.mouse.click(LL.x, LL.y);
  await commit(page);
  // No ball is found on this Clip: the Customer clicks it, one frame per click.
  await expect(page.locator('#step-instruction')).toHaveText('Click the ball');
  for (let k = 1; k <= 3; k += 1) {
    await page.mouse.click(IBP.x + 4 * k, IBP.y - 10 * k);
    await expect(page.locator('#frame-indicator')).toHaveText('Frame ' + (190 + k));
  }
  await commit(page);
  await page.waitForFunction(() => window.__renderer().state === 'ready', null, { timeout: 60000 });
  await expect(page.locator('#hang-time-label')).toHaveText('Hang Time (estimated)');
  const estimate = await page.evaluate(() => window.MarkingClip.hangTime.seconds);
  expect(estimate).toBeGreaterThanOrEqual(0.1);
  expect(estimate).toBeLessThanOrEqual(10);
  await page.locator('#hang-time-up').click();
  await expect(page.locator('#hang-time-label')).toHaveText('Hang Time');
  expect(await page.evaluate(() => window.MarkingClip.hangTime.seconds)).toBe(Math.min(10, Math.round(estimate * 10 + 1) / 10));
  await page.locator('#hang-time-input').fill('2.34');
  await page.locator('#hang-time-input').blur();
  await expect(page.locator('#hang-time-input')).toHaveValue('2.3');
  expect(await page.evaluate(() => window.MarkingClip.hangTime.seconds)).toBe(2.3);
  await page.locator('#hang-time-input').fill('99');
  await page.locator('#hang-time-input').blur();
  await expect(page.locator('#hang-time-input')).toHaveValue('10.0');
  await page.locator('#hang-time-input').fill('2.3');
  await page.locator('#hang-time-input').blur();
  await page.locator('#step-2').click();
  await page.mouse.click(700, 250);
  expect(await page.evaluate(() => window.MarkingClip.hangTime.seconds)).toBe(2.3);
  expect(await page.evaluate(() => window.MarkingClip.hangEstimated)).toBe(false);
});

test('M8 5b is not built', async ({ page }) => {
  await openEditor(page);
  await page.mouse.click(200, 120);
  const text = await page.locator('#screen-editor').innerText();
  expect(text.toLowerCase()).not.toContain('not on a visible ball');
});

test('M9 pip', async ({ page }) => {
  await openEditor(page);
  await expect(page.locator('#thumbnail-pip')).toBeHidden();
  await page.mouse.click(IBP.x, IBP.y);
  await expect(page.locator('#thumbnail-pip')).toBeHidden();
  await commit(page);
  await expect(page.locator('#thumbnail-pip')).toBeVisible();
});

test('M10 real frame numbers and hidden words', async ({ page }) => {
  await openEditor(page);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 1');
  const text = await page.locator('body').innerText();
  expect(text).not.toContain('PROPOSED');
  expect(text).not.toContain('Example data');
  expect(text.toLowerCase()).not.toContain('example data');
  expect(text).not.toContain('Marked');
});

test('M4 a second click before commit moves the mark; a checked step can be redone', async ({ page }) => {
  await openEditor(page);
  await goToFrame(page, 189);
  await page.mouse.click(IBP.x, IBP.y);
  await page.mouse.click(400, 200);
  await expect(page.locator('#place-marks [data-mark]')).toHaveCount(1);
  const cx = Number(await page.locator('#place-marks circle').first().getAttribute('cx'));
  expect(Math.abs(cx - 400)).toBeLessThanOrEqual(1);
  await expect(page.locator('#step-1')).toHaveAttribute('data-checked', 'false');
  await commit(page);
  await expect(page.locator('#step-1')).toHaveAttribute('data-checked', 'true');
  // Back to step 1: the button names the committed frame.
  await page.locator('#step-1').click();
  await expect(page.locator('#step-commit')).toHaveText('Set ball at impact (frame 189)');
  await goToFrame(page, 201);
  await page.mouse.click(IBP.x, IBP.y + 48);
  await expect(page.locator('#step-commit')).toHaveText('Set ball at impact (frame 201)');
  // Not committed yet.
  expect(await page.evaluate(() => window.MarkingClip.marks['Impact Timing'].frame)).toBe(189);
  await commit(page);
  expect(await page.evaluate(() => window.MarkingClip.marks['Impact Timing'].frame)).toBe(201);
  const moved = await page.evaluate(() => window.MarkingClip.marks['Initial Ball Position']);
  expect(Math.abs(moved.y * 432 + 88 - (IBP.y + 48))).toBeLessThanOrEqual(1);
  // Steps not yet reached cannot be opened.
  await expect(page.locator('#step-3')).toHaveAttribute('aria-disabled', 'true');
});

test('M13 a place-mark stays on every frame', async ({ page }) => {
  await openEditor(page);
  await page.mouse.click(IBP.x, IBP.y);
  const before = await page.locator('#place-marks circle').first().getAttribute('cx');
  await goToFrame(page, 400);
  await page.locator('#step-forward').click();
  await page.evaluate(() => window.__frameReady);
  const after = await page.locator('#place-marks circle').first().getAttribute('cx');
  expect(after).toBe(before);
});

test('M19 replace, scrub, end, sound, and bounds', async ({ page }) => {
  await openEditor(page);
  await page.mouse.click(IBP.x, IBP.y);
  await page.mouse.click(LL.x, LL.y);
  await expect(page.locator('#place-marks [data-mark]')).toHaveCount(1);
  const cx = Number(await page.locator('#place-marks circle').first().getAttribute('cx'));
  expect(Math.abs(cx - LL.x)).toBeLessThanOrEqual(1);
  await page.mouse.move(frameX(80), 556);
  await page.mouse.down();
  await page.mouse.move(frameX(400), 556);
  await page.mouse.up();
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 400');
  await goToFrame(page, FRAME_COUNT - 2);
  await page.locator('#play-state').click();
  await expect(page.locator('#frame-indicator')).toHaveText('Frame ' + FRAME_COUNT);
  await expect(page.locator('#play-state')).toHaveAttribute('data-state', 'paused');
  const muted = await page.locator('#clip-video').evaluate((video) => video.muted);
  expect(muted).toBe(false);
  await expect(page.locator('#sound-toggle')).toHaveAttribute('aria-label', 'Sound on');
  await expect(page.locator('#mark-this-frame')).toHaveCount(0);
  await goToFrame(page, 189);
  await page.mouse.click(153, 89);
  await assertLaidOut(page);
  await page.mouse.click(919, 519);
  await assertLaidOut(page);
  await commit(page);
  await page.mouse.click(153, 519);
  await assertLaidOut(page);
  await page.mouse.click(919, 89);
  await assertLaidOut(page);
});

test('M20 frame-accurate stepping from the burned-in code', async ({ page }) => {
  await openEditor(page);
  for (const frame of [1, 2, 3, 120, 121, 733, 1381, 1382]) {
    await goToFrame(page, frame);
    await page.evaluate(() => window.__frameReady);
    const code = await readFrameCode(page);
    expect(code).toBe(frame);
  }
  await goToFrame(page, 1);
  const forward = [];
  for (let step = 0; step < 30; step += 1) {
    await page.locator('#step-forward').click();
    await page.evaluate(() => window.__frameReady);
    forward.push(await readFrameCode(page));
  }
  expect(forward).toEqual(Array.from({ length: 30 }, (_, index) => index + 2));
  const back = [];
  for (let step = 0; step < 30; step += 1) {
    await page.locator('#step-back').click();
    await page.evaluate(() => window.__frameReady);
    back.push(await readFrameCode(page));
  }
  // Thirty steps forward land on Frame 31. Thirty steps back show Frames 30 through 1.
  expect(back).toEqual(Array.from({ length: 30 }, (_, index) => 30 - index));
  await page.keyboard.press('ArrowRight');
  await page.evaluate(() => window.__frameReady);
  expect(await readFrameCode(page)).toBe(2);
  // Typing in a field (the Hang Time field on Watch) does not step frames.
  await page.locator('#hang-time-input').evaluate((input) => { input.hidden = false; });
  await page.locator('#hang-time-input').focus();
  await page.keyboard.press('ArrowRight');
  await page.evaluate(() => window.__frameReady);
  expect(await readFrameCode(page)).toBe(2);
  await page.locator('#hang-time-input').blur();
  await page.locator('#hang-time-input').evaluate((input) => { input.hidden = true; });
  await page.keyboard.press('ArrowLeft');
  await page.evaluate(() => window.__frameReady);
  expect(await readFrameCode(page)).toBe(1);
});

test('M11 proof screenshots of the drawn states and steps', async ({ page }) => {
  await page.addInitScript(() => { window.__forceEmptyTrack = true; window.__noAutoplay = true; });
  await openEditor(page);
  await page.screenshot({ path: 'proof/t03/flow-1-ball-at-impact.png' });
  await goToFrame(page, 189);
  await page.mouse.move(IBP.x, IBP.y);
  await page.screenshot({ path: 'proof/t03/flow-1-zoom.png' });
  await page.mouse.click(IBP.x, IBP.y);
  await page.screenshot({ path: 'proof/t03/flow-1-clicked.png' });
  await commit(page);
  await page.mouse.move(LL.x, LL.y);
  await page.screenshot({ path: 'proof/t03/flow-2-landing.png' });
  await page.mouse.click(LL.x, LL.y);
  await page.screenshot({ path: 'proof/t03/flow-2-placed.png' });
  await commit(page);
  await expect(page.locator('#step-instruction')).toHaveText('Click the ball');
  await page.screenshot({ path: 'proof/t03/flow-3-click-the-ball.png' });
  for (let k = 1; k <= 3; k += 1) await page.mouse.click(IBP.x + 4 * k, IBP.y - 10 * k);
  await page.screenshot({ path: 'proof/t03/flow-3-dots.png' });
  await commit(page);
  await page.waitForFunction(() => window.__renderer().state === 'ready', null, { timeout: 60000 });
  await page.mouse.move(30, 760);
  await page.screenshot({ path: 'proof/t03/flow-3-watch.png' });
});

test('M14 C1 nothing kept and no collection', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await openEditor(page);
  await page.mouse.click(IBP.x, IBP.y);
  const storage = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
    text: document.body.innerText.replace(/TrAIcer/g, '').replace(/\bExport\b/g, ''),
  }));
  expect(storage.local).toEqual([]);
  expect(storage.session).toEqual([]);
  expect(storage.cookie).toBe('');
  for (const word of ['token', 'credit', 'export', 'style', 'traice', 'traicer', 'metadata', 'batch', 'preview', 'add', 'delete']) {
    expect(new RegExp('\\b' + word + '\\b', 'i').test(storage.text)).toBe(false);
  }
  expect(requests.every((url) => isLocalRequest(url))).toBe(true);
  await page.reload();
  await expect(page.locator('#screen-a')).toBeVisible();
  await expect(page.locator('#message-main')).toHaveText('Load up your shot clip(s) to start traicing');
});

test('M16 E3 no marks means no Hang Time', async ({ page }) => {
  await openEditor(page);
  const hang = await page.evaluate(() => window.MarkingClip.hangTime);
  expect(hang).toBeNull();
  await expect(page.locator('#hang-time-input')).toHaveValue('');
  const text = await page.locator('#screen-editor').innerText();
  expect(text).not.toContain('Flight Fit');
  expect(text).not.toContain('Traicer');
});

test('M17 the Clip file is not modified', async ({ page }) => {
  const before = fs.readFileSync('test-clips/c1382.mp4');
  await openEditor(page);
  await page.locator('#play-state').click();
  await page.waitForTimeout(200);
  await page.locator('#play-state').click();
  const after = fs.readFileSync('test-clips/c1382.mp4');
  expect(Buffer.compare(before, after)).toBe(0);
});

test('M18 y=720 stays Night', async ({ page }) => {
  await openEditor(page);
  const { spawnSync } = require('node:child_process');
  const names = [
    'flow-1-ball-at-impact', 'flow-1-zoom', 'flow-1-clicked', 'flow-2-landing', 'flow-2-placed',
    'flow-3-click-the-ball', 'flow-3-dots', 'flow-3-watch',
  ];
  const row = spawnSync('python3', ['-c', `
from PIL import Image
names = ${JSON.stringify(names)}
for name in names:
    im = Image.open("proof/t03/%s.png" % name).convert("RGB")
    assert im.size == (1280, 800), name
    assert {im.getpixel((x, 720)) for x in range(1280)} == {(7, 21, 38)}, name
`], { encoding: 'utf8' });
  expect(row.status, row.stderr).toBe(0);
  await expect(page.locator('#screen-editor line')).toHaveCount(4);
});

test('M15 state 1 text is the editor copy plus the frame-step row', async ({ page }) => {
  await openEditor(page);
  await expect(page.locator('#screen-editor svg text')).toContainText([
    'TrAIcer', 'Thumbnail', '‹', '›', 'Pause', 'Frame 1', 'Ball at impact', 'Landing', 'Watch', 'Export',
  ]);
  await expect(page.locator('#step-instruction')).toHaveText(STEP1);
});

test('M22 the Impact Timing tick is not a control; a click there is a timeline click', async ({ page }) => {
  await openEditor(page);
  await expect(page.locator('#moment-ticks [role="button"]')).toHaveCount(0);
  await ballAtImpact(page, 349, IBP);
  await goToFrame(page, 100);
  const tickX = frameX(349);
  await expect(page.locator('#moment-ticks [data-mark="Impact Timing"]')).toHaveCount(1);
  await expect(page.locator('#moment-ticks [role="button"]')).toHaveCount(0);
  await page.mouse.click(tickX, 556);
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 349');
  expect(await readFrameCode(page)).toBe(349);
  expect(await page.evaluate(() => window.MarkingClip.marks['Impact Timing'].frame)).toBe(349);
});

test('M23 frame x round-trips and a track click lands on that frame', async ({ page }) => {
  await openEditor(page);
  const bad = await page.evaluate(() => {
    const misses = [];
    for (let frame = 1; frame <= 1382; frame += 1) {
      const x = window.__frameToX(frame);
      if (window.__xToFrame(x) !== frame) misses.push(frame);
    }
    return misses;
  });
  expect(bad).toEqual([]);
  const x = frameX(349);
  await page.mouse.click(x, 556);
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 349');
  expect(await readFrameCode(page)).toBe(349);
});

test('M24 playback stops on the last frame and does not loop', async ({ page }) => {
  await openEditor(page);
  await goToFrame(page, FRAME_COUNT - 3);
  await page.mouse.click(174, 556);
  await page.waitForFunction(() => {
    return document.getElementById("play-state").getAttribute("data-state") === "paused"
      && document.getElementById('frame-indicator').textContent === 'Frame 1382';
  });
  const first = await page.locator('#clip-video').evaluate((video) => ({
    loop: video.loop,
    paused: video.paused,
    time: video.currentTime,
  }));
  expect(first.loop).toBe(false);
  expect(first.paused).toBe(true);
  expect(first.time).toBeGreaterThan(11);
  await page.waitForTimeout(400);
  await expect(page.locator('#play-state')).toHaveAttribute('data-state', 'paused');
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 1382');
  const later = await page.locator('#clip-video').evaluate((video) => video.currentTime);
  expect(later).toBeGreaterThan(11);
});

test('M25 a long scrub shows the frame the indicator names', async ({ page }) => {
  await openEditor(page);
  await goToFrame(page, 349);
  await page.mouse.move(frameX(349), 556);
  await page.mouse.down();
  await page.mouse.move(frameX(500), 556, { steps: 8 });
  await page.mouse.move(frameX(626), 556, { steps: 8 });
  await page.mouse.up();
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 626');
  expect(await readFrameCode(page)).toBe(626);
});

test('M25a scrubbing: the playhead follows at once, seeks coalesce, the release shows the exact frame', async ({ page }) => {
  await openEditor(page);
  await goToFrame(page, 100);
  await page.mouse.move(frameX(100), 556);
  await page.mouse.down();
  await page.evaluate(() => { window.__seekCount = 0; });
  // 60 moves arrive faster than any seek finishes (as at 4K): one seek in
  // flight, then straight to the latest value.
  const moves = 60;
  const xs = [];
  for (let i = 1; i <= moves; i += 1) xs.push(frameX(100) + (frameX(900) - frameX(100)) * i / moves);
  await page.evaluate((list) => {
    for (const x of list) window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: 556, bubbles: true }));
  }, xs);
  // The frame number follows the pointer without waiting for the picture.
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 900', { timeout: 500 });
  await page.waitForFunction(() => window.__seekCount >= 1);
  const during = await page.evaluate(() => window.__seekCount);
  expect(during).toBeLessThanOrEqual(2);
  // Small moves inside one frame start no seek.
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
  const before = await page.evaluate(() => window.__seekCount);
  await page.mouse.move(frameX(900) + 0.1, 556);
  await page.mouse.move(frameX(900) - 0.1, 556);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.__seekCount)).toBe(before);
  await page.mouse.up();
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 900');
  expect(await readFrameCode(page)).toBe(900);
});

test('M25b on Ball at impact the picture follows a drag as on Watch, even when the pointer crosses the picture', async ({ page }) => {
  // PM, 4 Dec 2026: on step 1 the picture froze until release on Jim's
  // M2. Step 1 was the only step drawing the crosshair and magnifier
  // (a read-back of the picture) on every move of a drag over the picture.
  await openEditor(page);
  await expect(page.locator('#step-instruction')).toHaveText(STEP1);
  await goToFrame(page, 100);
  await page.mouse.move(IBP.x, IBP.y);
  await expect(page.locator('#hover-zoom')).toBeVisible();
  await page.mouse.move(frameX(100), 556);
  await page.mouse.down();
  const times = new Set();
  for (let frame = 120; frame <= 900; frame += 26) {
    await page.mouse.move(frameX(frame), 400);
    await page.waitForTimeout(25);
    times.add(await page.locator('#clip-video').evaluate((video) => video.currentTime.toFixed(3)));
    await expect(page.locator('#hover-zoom')).toBeHidden();
    await expect(page.locator('#crosshair')).toBeHidden();
  }
  // The picture moved on during the drag, not only at the release.
  expect(times.size).toBeGreaterThanOrEqual(4);
  await page.mouse.move(frameX(900), 400);
  await page.mouse.up();
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 900');
  expect(await readFrameCode(page)).toBe(900);
  await expect(page.locator('#step-instruction')).toHaveText(STEP1);
});

test('M26 each frame-step click moves one frame while a seek is pending', async ({ page }) => {
  await openEditor(page);
  await goToFrame(page, 400);
  for (let step = 0; step < 15; step += 1) await page.mouse.click(200, 606);
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 415');
  expect(await readFrameCode(page)).toBe(415);
  for (let step = 0; step < 15; step += 1) await page.mouse.click(166, 606);
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 400');
  expect(await readFrameCode(page)).toBe(400);
});

test('M27 choosing a Clip opens the editor on Frame 1', async ({ page }) => {
  // T-02a retires the media/clip.mp4 stall. The editor opens from the chooser.
  await openEditor(page);
  await expect(page.locator('#screen-a')).toBeHidden();
  await expect(page.locator('#clip-video')).toHaveCount(1);
  expect(await readFrameCode(page)).toBe(1);
});

test('M21 cancel the chooser: screen A stays, no editor, nothing sent, Marking Time not started', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.method()));
  await page.goto('/');
  const before = await page.locator('#screen-a').evaluate((el) => el.outerHTML);
  const fc = await uploadChooser(page);
  await fc.setFiles([]);
  await page.waitForTimeout(300);
  expect(await page.locator('#screen-a').evaluate((el) => el.outerHTML)).toBe(before);
  await expect(page.locator('#screen-a')).toBeVisible();
  await expect(page.locator('#screen-editor')).toHaveCount(0);
  expect(requests.includes('POST') || requests.includes('PUT')).toBe(false);
  expect(await page.evaluate(() => window.__markingTime)).toBeUndefined();
  expect(await page.evaluate(() => window.FlightModeller.received)).toEqual([]);
});

test('M28 asking for the ball never interrupts Play; it waits until tracking has finished', async ({ page }) => {
  await page.addInitScript(() => { window.__forceEmptyTrack = true; window.__noAutoplay = true; window.__modelDelay = 1500; });
  await openEditor(page);
  await ballAtImpact(page, 189, IBP);
  await page.mouse.click(LL.x, LL.y);
  await commit(page);
  // While the Flight Modeller is still working, the Customer plays the Clip.
  expect(await page.evaluate(() => window.FlightModeller.current.status)).toBe('tracking');
  await expect(page.locator('#step-instruction')).not.toHaveText('Click the ball');
  await goToFrame(page, 200);
  await page.locator('#play-state').click();
  await expect(page.locator('#play-state')).toHaveAttribute('data-state', 'playing');
  await page.evaluate(() => window.FlightModeller.whenSettled());
  expect(await page.evaluate(() => window.FlightModeller.current.status)).toBe('needs-ball');
  const atAsk = Number((await page.locator('#frame-indicator').textContent()).replace('Frame ', ''));
  await page.waitForTimeout(400);
  // Still playing, still moving forward: the ask did not seek or pause.
  await expect(page.locator('#play-state')).toHaveAttribute('data-state', 'playing');
  const later = Number((await page.locator('#frame-indicator').textContent()).replace('Frame ', ''));
  expect(later).toBeGreaterThan(atAsk);
  expect(atAsk).toBeGreaterThan(200);
  await expect(page.locator('#step-instruction')).toHaveText('Click the ball');
  // A click while playing only stops the Clip, on the frame to click.
  await page.mouse.click(IBP.x + 6, IBP.y - 12);
  await expect(page.locator('#play-state')).toHaveAttribute('data-state', 'paused');
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 190');
  expect(await page.evaluate(() => window.MarkingClip.trackedBallPositions.length)).toBe(0);
  await page.mouse.click(IBP.x + 6, IBP.y - 12);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 191');
  expect(await page.evaluate(() => window.MarkingClip.trackedBallPositions.length)).toBe(1);
});

test('M19a the Sound toggle mutes and unmutes the editor player only', async ({ page }) => {
  await openEditor(page);
  const toggle = page.locator('#sound-toggle');
  await expect(toggle).toHaveText('Sound on');
  await expect(toggle).toHaveAttribute('aria-label', 'Sound on');
  expect(await page.locator('#clip-video').evaluate((video) => video.muted)).toBe(false);
  await toggle.click();
  await expect(toggle).toHaveText('Sound off');
  await expect(toggle).toHaveAttribute('aria-label', 'Sound off');
  expect(await page.locator('#clip-video').evaluate((video) => video.muted)).toBe(true);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-label', 'Sound on');
  expect(await page.locator('#clip-video').evaluate((video) => video.muted)).toBe(false);
  // The hidden intake and frame-reader videos stay muted.
  const others = await page.evaluate(() => Array.from(document.querySelectorAll('video'))
    .filter((video) => video.id !== 'clip-video').map((video) => video.muted));
  expect(others.every(Boolean)).toBe(true);
});

test('M19b play with sound refused by the browser plays muted and shows Sound off', async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.id === 'clip-video' && !this.muted) {
        return Promise.reject(new DOMException('no sound without a gesture', 'NotAllowedError'));
      }
      return play.call(this);
    };
  });
  await openEditor(page);
  await goToFrame(page, 100);
  await page.locator('#play-state').click();
  await page.waitForFunction(() => Number(document.getElementById('frame-indicator').textContent.replace('Frame ', '')) > 110, null, { timeout: 15000 });
  await expect(page.locator('#sound-toggle')).toHaveAttribute('aria-label', 'Sound off');
  expect(await page.locator('#clip-video').evaluate((video) => video.muted)).toBe(true);
  await page.locator('#sound-toggle').click();
  await expect(page.locator('#sound-toggle')).toHaveAttribute('aria-label', 'Sound on');
  expect(await page.locator('#clip-video').evaluate((video) => video.muted)).toBe(false);
});
