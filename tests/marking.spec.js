const { test, expect } = require('@playwright/test');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const FRAME_COUNT = 1382;
const IBP = { x: 501.1, y: 336.3 };
const LL = { x: 623.3, y: 294 };
let createdClip = false;

test.describe.configure({ mode: 'serial', timeout: 120000 });
test.use({ actionTimeout: 8000 });

test.beforeAll(() => {
  const held = path.join('media', 'clip.mp4.hold');
  const file = path.join('media', 'clip.mp4');
  if (fs.existsSync(held) && !fs.existsSync(file)) {
    fs.renameSync(held, file);
    createdClip = true;
  }
  if (!fs.existsSync(file)) {
    execFileSync('ffmpeg', [
      '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=120000/1001',
      '-vf', "format=yuv420p,geq=lum='if(lt(Y,640),lum(X,Y),if(lt(X,768),255*mod(floor((N+1)/pow(2,floor(X/64))),2),16))':cb='if(lt(Y,640),cb(X,Y),128)':cr='if(lt(Y,640),cr(X,Y),128)',drawtext=text='%{eif\\:n+1\\:d}':fontsize=160:fontcolor=white:box=1:boxcolor=black@0.8:x=40:y=40",
      '-frames:v', '1382', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
      '-g', '12', '-keyint_min', '12', '-sc_threshold', '0', '-an', '-write_tmcd', '0',
      '-movflags', '+faststart', file,
    ], { stdio: 'inherit' });
    createdClip = true;
  }
  const probe = execFileSync('ffprobe', [
    '-v', 'error', '-count_frames', '-select_streams', 'v:0',
    '-show_entries', 'stream=nb_read_frames,r_frame_rate', '-of', 'csv=p=0', file,
  ], { encoding: 'utf8' }).trim();
  if (probe !== '120000/1001,1382') {
    throw new Error('Synthetic Clip probe was ' + probe);
  }
});

test.afterAll(() => {
  const file = path.join('media', 'clip.mp4');
  if (createdClip && fs.existsSync(file)) fs.unlinkSync(file);
});

async function openEditor(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'UPLOAD' }).click();
  await expect(page.locator('#screen-editor')).toBeVisible();
  await expect(page.locator('#clip-video')).toBeVisible();
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 1');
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
    ['step-back', 'step-forward', 'play-state', 'timeline-play', 'frame-indicator', 'mark-this-frame', 'message-5a', 'place-hint'].forEach((id) => {
      consider(document.getElementById(id));
    });
    document.querySelectorAll('#place-marks text, #selection-ui rect').forEach(consider);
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
  await page.locator('#timeline-play').click();
  await expect(page.locator('#play-state')).toHaveText('Play');
  await page.waitForFunction(() => {
    const text = document.getElementById('frame-indicator').textContent;
    return Number(text.replace('Frame ', '')) > 1;
  });
  const cx = Number(await page.locator('#timeline-playhead').getAttribute('cx'));
  expect(cx).toBeGreaterThan(196);
  await page.locator('#play-state').click();
  await expect(page.locator('#play-state')).toHaveText('Pause');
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

test('M2 S3-H2 U11 any order, no detection', async ({ page }) => {
  await openEditor(page);
  await page.locator('#mark-landing-location').click();
  await page.mouse.click(LL.x, LL.y);
  await page.locator('#mark-initial-ball-position').click();
  await page.mouse.click(IBP.x, IBP.y);
  await page.locator('#mark-impact-timing').click();
  await goToFrame(page, 189);
  await page.locator('#mark-this-frame').click();
  await page.locator('#mark-landing-moment').click();
  await goToFrame(page, 477);
  await page.locator('#mark-this-frame').click();
  await expect(page.locator('#place-marks [data-mark]')).toHaveCount(2);
  await expect(page.locator('#moment-ticks [data-mark]')).toHaveCount(2);
  await expect(page.locator('#status-initial-ball-position')).toHaveText('On the picture');
  await expect(page.locator('#status-landing-location')).toHaveText('On the picture');
  await expect(page.locator('#status-impact-timing')).toHaveText('Frame 189');
  await expect(page.locator('#status-landing-moment')).toHaveText('Frame 477');
  const disabled = await page.locator('#marks-rail [aria-disabled="true"]').count();
  expect(disabled).toBe(0);
});

test('M3 drawn ring, tick, and rail lines', async ({ page }) => {
  await openEditor(page);
  await page.locator('#mark-initial-ball-position').click();
  await page.mouse.click(IBP.x, IBP.y);
  const ring = page.locator('#place-marks [data-mark="Initial Ball Position"] circle').first();
  const cx = Number(await ring.getAttribute('cx'));
  const cy = Number(await ring.getAttribute('cy'));
  const radius = Number(await ring.getAttribute('r'));
  expect(Math.abs(cx - IBP.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(cy - IBP.y)).toBeLessThanOrEqual(1);
  expect(radius).toBe(11);
  await expect(page.locator('#place-marks text')).toHaveText('Initial Ball Position');
  await page.locator('#mark-impact-timing').click();
  await goToFrame(page, 189);
  await page.locator('#mark-this-frame').click();
  const tick = page.locator('#moment-ticks polygon');
  const points = await tick.getAttribute('points');
  const tickX = Number(points.split(/[ ,]/)[0]);
  expect(Math.abs(tickX - frameX(189))).toBeLessThanOrEqual(0.5);
  await expect(page.locator('#status-impact-timing')).toHaveText('Frame 189');
  await expect(page.locator('#status-initial-ball-position')).toHaveText('On the picture');
});

test('M12 crosshair follows the pointer', async ({ page }) => {
  await openEditor(page);
  await page.locator('#mark-landing-location').click();
  for (const point of [{ x: 300, y: 200 }, { x: 640, y: 300 }, { x: 800, y: 400 }]) {
    await page.mouse.move(point.x, point.y);
    const transform = await page.locator('#crosshair').getAttribute('transform');
    const match = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(transform);
    expect(Math.abs(Number(match[1]) - point.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(Number(match[2]) - point.y)).toBeLessThanOrEqual(1);
  }
  await expect(page.locator('#place-hint')).toHaveText('Click on the picture to place Landing Location.');
  await page.screenshot({ path: 'proof/t03/step-2a-landing-location.png' });
});

test('M5 M6 M7 Hang Time follows the marks, including 5a', async ({ page }) => {
  await openEditor(page);
  await expect(page.locator('#hang-line-1')).toHaveText('Worked out from Impact Timing');
  await page.locator('#mark-impact-timing').click();
  await goToFrame(page, 189);
  await page.locator('#mark-this-frame').click();
  await expect(page.locator('#hang-line-3')).toHaveText('are marked.');
  await page.locator('#mark-landing-moment').click();
  await goToFrame(page, 189);
  await page.locator('#mark-this-frame').click();
  await expect(page.locator('#message-5a-text')).toHaveText('Landing Moment is before Impact Timing in this Clip.');
  await expect(page.locator('#hang-line-1')).toHaveText('Worked out from Impact Timing');
  await goToFrame(page, 477);
  await page.locator('#mark-this-frame').click();
  await expect(page.locator('#hang-line-1')).toHaveText('2.4 s');
  const shown = await page.evaluate(() => {
    const hang = window.MarkingClip.hangTime;
    return {
      text: document.getElementById('hang-line-1').textContent,
      tenths: window.MarkingAssistant.tenthsShown(hang),
      seconds: hang.seconds,
    };
  });
  expect(shown.text).toBe((shown.tenths / 10).toFixed(1) + ' s');
  expect(shown.seconds).toBeCloseTo(2.4024, 6);
  await page.locator('#mark-impact-timing').click();
  await goToFrame(page, 201);
  await page.locator('#mark-this-frame').click();
  await expect(page.locator('#hang-line-1')).toHaveText('2.3 s');
  await page.locator('#mark-landing-moment').click();
  await page.locator('#mark-impact-timing').click();
  await page.locator('#selection-ui text').filter({ hasText: 'Clear' }).click();
  await expect(page.locator('#hang-line-3')).toHaveText('are marked.');
  expect(await page.locator('#hang-time input, #hang-time [contenteditable="true"]').count()).toBe(0);
});

test('M8 5b is not built', async ({ page }) => {
  await openEditor(page);
  await page.locator('#mark-initial-ball-position').click();
  await page.mouse.click(200, 120);
  const text = await page.locator('#screen-editor').innerText();
  expect(text.toLowerCase()).not.toContain('not on a visible ball');
});

test('M9 pip', async ({ page }) => {
  await openEditor(page);
  await expect(page.locator('#thumbnail-pip')).toBeHidden();
  await page.locator('#mark-impact-timing').click();
  await page.locator('#mark-this-frame').click();
  await expect(page.locator('#thumbnail-pip')).toBeVisible();
  await page.locator('#mark-landing-location').click();
  await page.locator('#mark-impact-timing').click();
  await page.locator('#selection-ui text').filter({ hasText: 'Clear' }).click();
  await expect(page.locator('#thumbnail-pip')).toBeHidden();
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

test('M4 Move and Clear', async ({ page }) => {
  await openEditor(page);
  await page.locator('#mark-initial-ball-position').click();
  await page.mouse.click(IBP.x, IBP.y);
  await page.mouse.click(400, 200);
  await page.locator('#place-marks [data-mark="Initial Ball Position"]').click();
  const box = await page.locator('#selection-ui rect').boundingBox();
  const ring = await page.locator('#place-marks circle').first().boundingBox();
  expect(Math.abs(box.x - (400 + 148))).toBeLessThanOrEqual(1);
  expect(Math.abs(box.y - (200 - 28))).toBeLessThanOrEqual(1);
  expect(box.x).toBeGreaterThan(ring.x);
  await page.locator('#selection-ui text').filter({ hasText: 'Clear' }).click();
  await expect(page.locator('#status-initial-ball-position')).toHaveText('Not marked yet');
  await expect(page.locator('#mark-initial-ball-position circle')).toHaveAttribute('stroke', '#007A94');
  await page.locator('#mark-initial-ball-position').click();
  await page.mouse.click(IBP.x, IBP.y);
  await page.locator('#place-marks [data-mark="Initial Ball Position"]').click();
  await page.locator('#selection-ui text').filter({ hasText: 'Move' }).click();
  await page.mouse.click(IBP.x, IBP.y + 48);
  const moved = Number(await page.locator('#place-marks circle').first().getAttribute('cx'));
  const movedY = Number(await page.locator('#place-marks circle').first().getAttribute('cy'));
  expect(Math.abs(moved - IBP.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(movedY - (IBP.y + 48))).toBeLessThanOrEqual(1);
  await page.locator('#mark-impact-timing').click();
  await goToFrame(page, 189);
  await page.locator('#mark-this-frame').click();
  await page.locator('#mark-landing-location').click();
  await page.locator('#mark-impact-timing').click();
  const momentBox = await page.locator('#selection-ui rect').boundingBox();
  expect(Math.abs(momentBox.x - (frameX(189) + 16))).toBeLessThanOrEqual(1);
  expect(Math.abs(momentBox.y - 592)).toBeLessThanOrEqual(1);
  await goToFrame(page, 400);
  await page.locator('#moment-ticks [data-mark="Impact Timing"] polygon').click({ position: { x: 6, y: 1 } });
  await expect(page.locator('#selection-ui text').filter({ hasText: 'Move' })).toBeVisible();
  await expect(page.locator('#selection-ui text').filter({ hasText: 'Clear' })).toBeVisible();
});

test('M13 a place-mark stays on every frame', async ({ page }) => {
  await openEditor(page);
  await page.locator('#mark-initial-ball-position').click();
  await page.mouse.click(IBP.x, IBP.y);
  const before = await page.locator('#place-marks circle').first().getAttribute('cx');
  await goToFrame(page, 400);
  await page.locator('#step-forward').click();
  await page.evaluate(() => window.__frameReady);
  const after = await page.locator('#place-marks circle').first().getAttribute('cx');
  expect(after).toBe(before);
});

test('M19 replace, escape, scrub, end, muted, and bounds', async ({ page }) => {
  await openEditor(page);
  await page.locator('#mark-initial-ball-position').click();
  await page.mouse.click(IBP.x, IBP.y);
  await page.mouse.click(LL.x, LL.y);
  await expect(page.locator('#place-marks [data-mark]')).toHaveCount(1);
  const cx = Number(await page.locator('#place-marks circle').first().getAttribute('cx'));
  expect(Math.abs(cx - LL.x)).toBeLessThanOrEqual(1);
  await page.locator('#place-marks [data-mark]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#selection-ui rect')).toHaveCount(0);
  await page.locator('#place-marks [data-mark]').click();
  await page.mouse.click(10, 10);
  await expect(page.locator('#selection-ui rect')).toHaveCount(0);
  await page.locator('#mark-initial-ball-position').click();
  const before = await page.locator('#screen-editor').innerHTML();
  await page.locator('#mark-initial-ball-position').click();
  expect(await page.locator('#screen-editor').innerHTML()).toBe(before);
  await page.mouse.move(frameX(80), 556);
  await page.mouse.down();
  await page.mouse.move(frameX(400), 556);
  await page.mouse.up();
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 400');
  await page.locator('#mark-impact-timing').click();
  await goToFrame(page, 189);
  await page.locator('#mark-this-frame').click();
  await goToFrame(page, 201);
  await page.locator('#mark-this-frame').click();
  const points = await page.locator('#moment-ticks polygon').first().getAttribute('points');
  const tickX = Number(points.split(' ')[0]);
  expect(Math.abs(tickX - frameX(201))).toBeLessThanOrEqual(0.5);
  await goToFrame(page, FRAME_COUNT - 2);
  await page.locator('#timeline-play').click();
  await expect(page.locator('#frame-indicator')).toHaveText('Frame ' + FRAME_COUNT);
  await expect(page.locator('#play-state')).toHaveText('Pause');
  const muted = await page.locator('#clip-video').evaluate((video) => video.muted);
  expect(muted).toBe(true);
  await page.locator('#timeline-play').click();
  await expect(page.locator('#mark-this-frame')).toBeHidden();
  await page.locator('#play-state').click();
  await page.locator('#mark-landing-moment').click();
  await goToFrame(page, 1);
  await page.locator('#mark-this-frame').click();
  await page.locator('#mark-impact-timing').click();
  await goToFrame(page, FRAME_COUNT);
  await page.locator('#mark-this-frame').click();
  await page.locator('#mark-initial-ball-position').click();
  await page.mouse.click(153, 89);
  await page.locator('#mark-landing-location').click();
  await page.mouse.click(919, 519);
  await page.locator('#place-marks [data-mark="Initial Ball Position"]').click();
  await assertLaidOut(page);
  await page.locator('#mark-landing-location').click();
  await assertLaidOut(page);
  await page.locator('#mark-impact-timing').click();
  await assertLaidOut(page);
  await page.locator('#mark-landing-moment').click();
  await assertLaidOut(page);
  await page.keyboard.press('Escape');
  await page.locator('#mark-initial-ball-position').click();
  await page.mouse.click(919, 89);
  await page.locator('#mark-landing-location').click();
  await page.mouse.click(153, 519);
  await page.locator('#place-marks [data-mark="Initial Ball Position"]').click();
  await assertLaidOut(page);
  await page.locator('#place-marks [data-mark="Landing Location"]').click();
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
});

test('M11 proof screenshots of the drawn states and steps', async ({ page }) => {
  await openEditor(page);
  await page.screenshot({ path: 'proof/t03/state-1.png' });
  await page.screenshot({ path: 'proof/t03/step-1a.png' });
  await page.locator('#mark-initial-ball-position').click();
  await page.screenshot({ path: 'proof/t03/step-2a.png' });
  await page.mouse.move(IBP.x, IBP.y);
  await page.screenshot({ path: 'proof/t03/step-2a.png' });
  await page.locator('#mark-landing-location').click();
  await page.screenshot({ path: 'proof/t03/step-1b.png' });
  await page.mouse.move(LL.x, LL.y);
  await page.screenshot({ path: 'proof/t03/step-2a-landing-location.png' });
  await page.mouse.click(LL.x, LL.y);
  await page.locator('#mark-initial-ball-position').click();
  await page.mouse.click(IBP.x, IBP.y);
  await page.screenshot({ path: 'proof/t03/state-2.png' });
  await page.screenshot({ path: 'proof/t03/step-2b.png' });
  await page.locator('#mark-impact-timing').click();
  await page.locator('#timeline-play').click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'proof/t03/step-3a.png' });
  await page.locator('#play-state').click();
  await goToFrame(page, 189);
  await page.screenshot({ path: 'proof/t03/step-3b.png' });
  await page.locator('#mark-this-frame').click();
  await page.screenshot({ path: 'proof/t03/step-3c.png' });
  await page.locator('#mark-landing-moment').click();
  await goToFrame(page, 477);
  await page.locator('#mark-this-frame').click();
  await page.screenshot({ path: 'proof/t03/state-3.png' });
  await page.locator('#place-marks [data-mark="Initial Ball Position"]').click();
  await page.screenshot({ path: 'proof/t03/state-4.png' });
  await page.screenshot({ path: 'proof/t03/step-4a.png' });
  await page.locator('#mark-impact-timing').click();
  await page.screenshot({ path: 'proof/t03/step-4b.png' });
  await page.locator('#selection-ui text').filter({ hasText: 'Move' }).click();
  await goToFrame(page, 201);
  await page.locator('#mark-this-frame').click();
  await page.screenshot({ path: 'proof/t03/step-4c.png' });
  await page.locator('#mark-landing-moment').click();
  await page.locator('#mark-impact-timing').click();
  await page.locator('#selection-ui text').filter({ hasText: 'Clear' }).click();
  await page.screenshot({ path: 'proof/t03/step-4d.png' });
  await page.locator('#mark-impact-timing').click();
  await goToFrame(page, 477);
  await page.locator('#mark-this-frame').click();
  await page.locator('#mark-landing-moment').click();
  await goToFrame(page, 189);
  await page.locator('#mark-this-frame').click();
  await page.screenshot({ path: 'proof/t03/state-5a.png' });
});

test('M14 C1 nothing kept and no collection', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await openEditor(page);
  await page.locator('#mark-initial-ball-position').click();
  await page.mouse.click(IBP.x, IBP.y);
  const storage = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
    text: document.body.innerText.replace(/TrAIcer/g, ''),
  }));
  expect(storage.local).toEqual([]);
  expect(storage.session).toEqual([]);
  expect(storage.cookie).toBe('');
  for (const word of ['token', 'credit', 'export', 'style', 'traice', 'traicer', 'metadata', 'batch', 'preview', 'add', 'delete']) {
    expect(new RegExp('\\b' + word + '\\b', 'i').test(storage.text)).toBe(false);
  }
  expect(requests.every((url) => url.startsWith('http://127.0.0.1:4173/'))).toBe(true);
  await page.reload();
  await expect(page.locator('#screen-a')).toBeVisible();
  await expect(page.locator('#message-main')).toHaveText('Load up your shot clip(s) to start traicing');
});

test('M16 E3 no marks means no Hang Time', async ({ page }) => {
  await openEditor(page);
  const hang = await page.evaluate(() => window.MarkingClip.hangTime);
  expect(hang).toBeNull();
  await expect(page.locator('#hang-line-3')).toHaveText('are marked.');
  const text = await page.locator('#screen-editor').innerText();
  expect(text).not.toContain('Flight Fit');
  expect(text).not.toContain('Traicer');
});

test('M17 the Clip file is not modified', async ({ page }) => {
  const before = fs.readFileSync('media/clip.mp4');
  await openEditor(page);
  await page.locator('#mark-impact-timing').click();
  await page.locator('#mark-this-frame').click();
  await page.locator('#timeline-play').click();
  await page.waitForTimeout(200);
  await page.locator('#play-state').click();
  const after = fs.readFileSync('media/clip.mp4');
  expect(Buffer.compare(before, after)).toBe(0);
});

test('M18 y=720 stays Night', async ({ page }) => {
  await openEditor(page);
  const { spawnSync } = require('node:child_process');
  const names = [
    'state-1', 'state-2', 'state-3', 'state-4', 'state-5a',
    'step-1a', 'step-1b', 'step-2a', 'step-2b', 'step-2a-landing-location',
    'step-3a', 'step-3b', 'step-3c', 'step-4a', 'step-4b', 'step-4c', 'step-4d',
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
    'TrAIcer', 'Thumbnail', '‹', '›', 'Pause', 'Frame 1', 'Marks', 'Not marked yet',
  ]);
});

test('M22 a tick click selects it and does not move the frame', async ({ page }) => {
  await openEditor(page);
  await expect(page.locator('#moment-ticks [role="button"]')).toHaveCount(0);
  await goToFrame(page, 349);
  await page.mouse.click(1090, 231);
  await page.mouse.click(354, 606);
  await goToFrame(page, 100);
  const tickX = frameX(349);
  await page.mouse.click(tickX, 556);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 100');
  expect(await readFrameCode(page)).toBe(100);
  await expect(page.locator('#moment-ticks [data-mark="Impact Timing"]')).toHaveAttribute('role', 'button');
  await expect(page.locator('#moment-ticks [data-mark="Impact Timing"] circle')).toHaveAttribute('r', '11');
  await expect(page.locator('#row-highlight')).toBeVisible();
  await expect(page.locator('#selection-ui text').filter({ hasText: 'Move' })).toBeVisible();
  await goToFrame(page, 349);
  const boxX = Number(await page.locator('#selection-ui rect').getAttribute('x'));
  const boxY = Number(await page.locator('#selection-ui rect').getAttribute('y'));
  expect(Math.abs(boxX - (tickX + 16))).toBeLessThanOrEqual(0.6);
  expect(Math.abs(boxY - 592)).toBeLessThanOrEqual(0.6);
  expect(await readFrameCode(page)).toBe(349);
  await page.keyboard.press('Escape');
  await expect(page.locator('#selection-ui rect')).toHaveCount(0);
  await expect(page.locator('#moment-ticks [data-mark="Impact Timing"] circle')).toHaveCount(0);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 349');
  await page.mouse.click(tickX, 549);
  await expect(page.locator('#selection-ui rect')).toHaveCount(1);
  await page.mouse.click(30, 760);
  await expect(page.locator('#selection-ui rect')).toHaveCount(0);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 349');
  expect(await readFrameCode(page)).toBe(349);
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
    return document.getElementById('play-state').textContent === 'Pause'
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
  await expect(page.locator('#play-state')).toHaveText('Pause');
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

test('M27 one UPLOAD click opens the editor while the Clip is still loading', async ({ page }) => {
  await page.route('**/media/clip.mp4', async (route) => {
    if (route.request().method() === 'GET') {
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }
    await route.continue();
  });
  await page.goto('/');
  await page.mouse.click(640, 492);
  await expect(page.locator('#screen-editor')).toBeVisible({ timeout: 800 });
  await expect(page.locator('#screen-a')).toBeHidden();
  await expect(page.locator('#clip-video')).toHaveCount(1);
  await page.evaluate(() => window.__frameReady);
  expect(await readFrameCode(page)).toBe(1);
});

test('M21 no Clip falls back to the still', async ({ page }) => {
  const file = path.join('media', 'clip.mp4');
  const held = path.join('media', 'clip.mp4.m21');
  fs.renameSync(file, held);
  try {
    await page.goto('/');
    await page.getByRole('button', { name: 'UPLOAD' }).click();
    await expect(page.locator('#clip-video')).toHaveCount(0);
    await expect(page.locator('#clip-still')).toBeVisible();
    await expect(page.locator('#frame-indicator')).toHaveText('Frame 1');
    await expect(page.locator('#screen-editor input, #screen-editor form')).toHaveCount(0);
  } finally {
    if (fs.existsSync(held)) fs.renameSync(held, file);
  }
});
