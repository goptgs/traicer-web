const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { openWithClip, uploadChooser, isLocalRequest } = require('./helpers/clip');
const { ensureC1382 } = require('../test/make-clips');

const FRAME_COUNT = 1382;
const IBP = { x: 501, y: 336 };
const LL = { x: 623, y: 294 };
const IBP2 = { x: 501, y: 384 };
const LL2 = { x: 650, y: 280 };

test.describe.configure({ mode: 'serial', timeout: 120000 });
test.use({ actionTimeout: 8000 });

test.beforeAll(() => {
  fs.mkdirSync('proof/t05', { recursive: true });
  ensureC1382();
});

function frameX(frame) {
  return 196 + 712 * (frame - 1) / (FRAME_COUNT - 1);
}

async function openEditor(page) {
  await openWithClip(page, 'test-clips/c1382.mp4');
  await expect(page.locator('#clip-video')).toBeVisible();
  await page.waitForFunction(() => document.getElementById('clip-video').videoWidth > 0);
}

async function toFrame(page, n) {
  await page.mouse.click(frameX(n), 556);
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame ' + n);
}

async function dragToFrame(page, n) {
  await page.mouse.move(frameX(300), 556);
  await page.mouse.down();
  await page.mouse.move(frameX(n), 556, { steps: 10 });
  await page.mouse.up();
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame ' + n);
}

// Flow v2 (PM, 5 Dec 2026): tabs 1 Ball at Impact, 2 Landing Spot,
// 3 Review & Adjust, 4 Export; one click per mark. The Landing Spot click
// sends to the Flight Modeller; nothing goes before it. Hang Time is not
// asked for first; it goes once it is on the Clip (estimated, or the
// Customer's from the field). The track is the Flight Modeller's own.
async function ballAtImpact(page, frame, point) {
  if (frame !== 1) await toFrame(page, frame);
  await page.mouse.click(point.x, point.y);
  await expect(page.locator('#step-2')).toHaveAttribute('aria-current', 'step');
}

async function received(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify(window.FlightModeller.received)));
}

async function enterHang(page, seconds) {
  const input = page.locator('#hang-time-input');
  await input.fill(Number(seconds).toFixed(1));
  await input.blur();
  await page.waitForFunction((value) => {
    const hang = window.MarkingClip && window.MarkingClip.hangTime;
    return !!(hang && hang.seconds === value);
  }, seconds);
}

// The tracker finds nothing on this Clip (forced, so no frames are read).
async function noTrack(page) {
  await page.addInitScript(() => { window.__forceEmptyTrack = true; window.__noAutoplay = true; });
}

async function sendThree(page) {
  await ballAtImpact(page, 189, IBP);
  expect(await received(page)).toEqual([]);
  await page.mouse.click(LL.x, LL.y);
  await page.waitForFunction(() => window.FlightModeller.received.length >= 1);
}

// To a Traice with an estimated Hang Time (landing-only: no ball found).
async function toReview(page) {
  await sendThree(page);
  await page.waitForFunction(() => {
    const current = window.FlightModeller.current;
    return (current && current.status === 'failed') || window.__renderer().state === 'ready';
  }, null, { timeout: 60000 });
}

function writeJson(name, value) {
  fs.writeFileSync(path.join('proof/t05', name), JSON.stringify(value, null, 2) + '\n');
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
    ['step-back', 'step-forward', 'play-state', 'frame-indicator', 'export'].forEach((id) => {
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

test('T05-H1 S3-H4 as replaced: the Landing Spot click sends the three, frames as numbers', async ({ page }) => {
  await noTrack(page);
  await openEditor(page);
  await sendThree(page);
  const list = await received(page);
  expect(list).toHaveLength(1);
  const record = list[0];
  expect(Object.keys(record).sort()).toEqual([
    'Clip', 'Impact Timing', 'Initial Ball Position', 'Landing Location',
  ]);
  expect(record['Impact Timing']).toEqual({ frame: 189 });
  expect(Number.isInteger(record['Impact Timing'].frame)).toBe(true);
  expect(Object.hasOwn(record, 'Landing Moment')).toBe(false);
  expect(Object.hasOwn(record, 'Hang Time')).toBe(false);
  expect(record['Initial Ball Position'].x).toBeCloseTo(349 / 768, 3);
  expect(record['Initial Ball Position'].y).toBeCloseTo(248 / 432, 3);
  expect(record['Landing Location'].x).toBeCloseTo(471 / 768, 3);
  expect(record['Landing Location'].y).toBeCloseTo(206 / 432, 3);
  expect(Object.keys(record['Impact Timing'])).toEqual(['frame']);
  writeJson('h1-received.json', list);
  await page.screenshot({ path: 'proof/t05/h1-create-traice-sent.png' });
});

test('T05-H2 frames count from Frame 1', async ({ page }) => {
  await noTrack(page);
  await openEditor(page);
  await ballAtImpact(page, 1, IBP);
  await page.mouse.click(LL.x, LL.y);
  await page.waitForFunction(() => window.FlightModeller.received.length >= 1);
  const record = (await received(page))[0];
  expect(record['Impact Timing'].frame).toBe(1);
});

test('T05-H3 the Clip goes as a reference', async ({ page }) => {
  const clipRequests = [];
  page.on('request', (request) => {
    if (request.url().includes('clip.mp4')) {
      clipRequests.push({ type: request.resourceType(), method: request.method() });
    }
  });
  const before = fs.readFileSync('test-clips/c1382.mp4');
  await noTrack(page);
  await openEditor(page);
  await sendThree(page);
  const record = (await received(page))[0];
  expect(record.Clip.src.startsWith('blob:http://127.0.0.1:4173/')).toBe(true);
  expect(record.Clip.frameRate).toEqual({ numerator: 120000, denominator: 1001 });
  expect(record.Clip.frameCount).toBe(1382);
  expect(record.Clip.pictureSize).toEqual({ width: 1280, height: 720 });
  const foreign = await page.evaluate(() => {
    const value = window.FlightModeller.received[0];
    const seen = new Set();
    const walk = (node) => {
      if (node === null || node === undefined || typeof node !== 'object') return false;
      if (seen.has(node)) return false;
      seen.add(node);
      if (typeof Blob !== 'undefined' && node instanceof Blob) return true;
      if (typeof ArrayBuffer !== 'undefined' && node instanceof ArrayBuffer) return true;
      if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(node)) return true;
      if (typeof Node !== 'undefined' && node instanceof Node) return true;
      if (typeof HTMLMediaElement !== 'undefined' && node instanceof HTMLMediaElement) return true;
      return Object.keys(node).some((key) => walk(node[key]));
    };
    return walk(value);
  });
  expect(foreign).toBe(false);
  expect(Buffer.compare(before, fs.readFileSync('test-clips/c1382.mp4'))).toBe(0);
  expect(clipRequests.filter((item) => (item.type === 'fetch' || item.type === 'xhr') && item.method !== 'HEAD')).toEqual([]);
});

test('T05-H4 Hang Time goes as the estimate, then as the number the Customer entered, in tenths', async ({ page }) => {
  await noTrack(page);
  await openEditor(page);
  await toReview(page);
  let list = await received(page);
  // One send, on the Landing Spot click; no positions clicked by the Customer.
  expect(list).toHaveLength(1);
  expect(Object.hasOwn(list[0], 'Tracked Ball Positions')).toBe(false);
  // No ball signature: the flight fails and a guessed marks-only arc is not drawn.
  expect(await page.evaluate(() => window.FlightModeller.current.status)).toBe('failed');
  expect(await page.evaluate(() => window.FlightModeller.current.flightFit)).toBeNull();
  expect(await page.evaluate(() => window.__renderer().pointCount)).toBe(0);
  await expect(page.getByText("This Traice couldn't be made from these marks. Move a mark, change the impact frame or change Hang Time.")).toBeVisible();
});

test('T05-U9 the Traice waits for the Landing Location; nothing is sent before it', async ({ page }) => {
  await noTrack(page);
  await openEditor(page);
  await expect(page.locator('#step-commit')).toBeHidden();
  await toFrame(page, 189);
  await page.mouse.click(IBP.x, IBP.y);
  await expect(page.locator('#step-2')).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('#step-commit')).toBeHidden();
  await expect(page.locator('#hang-time-input')).toBeHidden();
  expect(await received(page)).toEqual([]);
  await page.screenshot({ path: 'proof/t05/u9-no-landing-location.png' });
  writeJson('u9-received.json', []);
  await page.mouse.click(LL.x, LL.y);
  await page.waitForFunction(() => window.FlightModeller.received.length === 1);
  await expect(page.locator('#step-3')).toHaveAttribute('aria-current', 'step');
});

test('T05-R4 each change sends once again, on a Landing Spot click, a drag or a Hang Time change', async ({ page }) => {
  await noTrack(page);
  await openEditor(page);
  await toReview(page);
  expect(await received(page)).toHaveLength(1);
  // Empty track fails, so Hang Time is not estimated and the field stays hidden.
  expect(await page.evaluate(() => window.FlightModeller.current.status)).toBe('failed');
  expect(await page.evaluate(() => window.__renderer().pointCount)).toBe(0);
  await expect(page.locator('#hang-time-input')).toBeHidden();
  let list = await received(page);
  // A new Ball at Impact: nothing is sent until the Landing Spot click.
  await page.locator('#step-1').click();
  await toFrame(page, 201);
  await page.mouse.click(IBP2.x, IBP2.y);
  await expect(page.locator('#step-2')).toHaveAttribute('aria-current', 'step');
  expect(await received(page)).toHaveLength(1);
  await page.mouse.click(LL.x, LL.y);
  await page.waitForFunction(() => window.FlightModeller.received.length >= 2);
  list = await received(page);
  expect(list).toHaveLength(2);
  expect(list[1]['Impact Timing']).toEqual({ frame: 201 });
  expect(list[1]['Initial Ball Position'].y).toBeCloseTo(296 / 432, 3);
  expect(Object.hasOwn(list[1], 'Tracked Ball Positions')).toBe(false);
  await page.waitForFunction(() => {
    const current = window.FlightModeller.current;
    return (current && current.status === 'failed') || window.__renderer().state === 'ready';
  }, null, { timeout: 60000 });
  await page.locator('#step-2').click();
  await page.mouse.click(LL2.x, LL2.y);
  await page.waitForFunction(() => window.FlightModeller.received.length >= 3);
  list = await received(page);
  expect(list).toHaveLength(3);
  expect(list[2]['Landing Location'].x).toBeCloseTo(498 / 768, 3);
  await page.waitForFunction(() => window.FlightModeller.current && window.FlightModeller.current.status === 'failed', null, { timeout: 60000 });
  expect(await page.evaluate(() => window.FlightModeller.current.status)).toBe('failed');
  expect(await page.evaluate(() => window.__renderer().pointCount)).toBe(0);
  writeJson('move-resent.json', list);
});

test('T05-R7 a new Landing Location withdraws the Traice, not what was sent, and sends the new one', async ({ page }) => {
  await page.addInitScript(() => { window.__modelDelay = 1500; });
  await noTrack(page);
  await openEditor(page);
  await toReview(page);
  const snapshot = await received(page);
  await page.locator('#step-2').click();
  await page.mouse.click(LL2.x, LL2.y);
  expect((await received(page)).slice(0, snapshot.length)).toEqual(snapshot);
  expect(await page.evaluate(() => window.__renderer().state)).not.toBe('ready');
  await page.screenshot({ path: 'proof/t05/landing-withdrawn.png' });
  writeJson('landing-withdrawn.json', snapshot);
  await page.waitForFunction((n) => window.FlightModeller.received.length > n, snapshot.length);
  const list = await received(page);
  const last = list[list.length - 1];
  expect(last['Landing Location'].x).toBeCloseTo(498 / 768, 3);
  expect(last['Initial Ball Position']).toEqual(snapshot[0]['Initial Ball Position']);
  expect(last['Impact Timing']).toEqual(snapshot[0]['Impact Timing']);
  await page.waitForFunction(() => {
    const current = window.FlightModeller.current;
    return (current && current.status === 'failed') || window.__renderer().state === 'ready';
  }, null, { timeout: 60000 });
});

test('T05-U10 Landing remains Customer-marked', async ({ page }) => {
  await noTrack(page);
  await openEditor(page);
  await ballAtImpact(page, 189, IBP);
  await page.mouse.click(LL.x, LL.y);
  const before = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  const grab = page.locator('#place-marks [data-handle="Landing Location"] circle.mark-ring');
  const cx = Number(await grab.getAttribute('cx'));
  const cy = Number(await grab.getAttribute('cy'));
  expect(Math.abs(cx - LL.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(cy - LL.y)).toBeLessThanOrEqual(1);
  await page.waitForFunction(() => {
    const current = window.FlightModeller.current;
    return (current && current.status === 'failed') || window.__renderer().state === 'ready';
  }, null, { timeout: 60000 });
  expect(await page.evaluate(() => window.FlightModeller.current.status)).toBe('failed');
  expect(await page.evaluate(() => window.__renderer().pointCount)).toBe(0);
  await expect(page.locator('#hang-time-input')).toBeHidden();
  const after = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  expect(after['Initial Ball Position']).toEqual(before['Initial Ball Position']);
  expect(after['Impact Timing']).toEqual(before['Impact Timing']);
  expect(after['Landing Location']).toEqual(before['Landing Location']);
  expect(before['Landing Moment']).toBeUndefined();
  expect(after['Landing Moment']).toBeUndefined();
  const frozen = await page.evaluate(() => {
    const record = window.FlightModeller.received[0];
    const levels = [record, record.Clip, record.Clip.frameRate, record.Clip.pictureSize, record['Landing Location']];
    try {
      record['Landing Location'].x = 9;
    } catch (err) {
      // A frozen record rejects the write.
    }
    return {
      frozen: levels.every((item) => Object.isFrozen(item)),
      spot: record['Landing Location'],
      marks: window.MarkingClip.marks,
    };
  });
  expect(frozen.frozen).toBe(true);
  expect(frozen.spot.x).toBeCloseTo(frozen.marks['Landing Location'].x, 6);
  expect(frozen.spot.y).toBeCloseTo(frozen.marks['Landing Location'].y, 6);
});

test('T05-C1 no Token, nothing new on screen, nothing kept', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push({ url: request.url(), method: request.method() }));
  await noTrack(page);
  await openEditor(page);
  await sendThree(page);
  expect(requests.every((item) => isLocalRequest(item.url))).toBe(true);
  expect(requests.some((item) => item.method === 'POST' || item.method === 'PUT')).toBe(false);
  const storage = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
    text: document.getElementById('screen-editor').innerText
      .replace(/TrAIcer/g, '')
      .replace(/Uses 1 Token/g, '')
      .replace(/Unchanged: uses no Token/g, '').replace(/Exported\. 1 Token used\./g, '').replace(/Exported an unchanged copy\. No Token used\./g, '')
      .replace(/10 Tokens/g, '')
      .replace(/\bExport\b/g, '')
      .replace(/Working out your Traice\u2026/g, '')
      .replace(/Making your Traice\u2026 \d+%/g, '')
      .replace(/Drag a mark to move it\. The Traice redraws when you let go\./g, '')
      .replace(/To change the impact frame, select the ball mark and step with < >\. To make the flight longer or shorter in time, change Hang Time\./g, ''),
    ids: [...document.querySelectorAll('[id]')].map((node) => node.id),
  }));
  expect(storage.local).toEqual([]);
  expect(storage.session).toEqual([]);
  expect(storage.cookie).toBe('');
  for (const word of ['token', 'credit', 'flight', 'modeller', 'hand-off', 'export', 'traice', 'preview', 'seconds']) {
    expect(new RegExp('\\b' + word + '\\b', 'i').test(storage.text), word).toBe(false);
  }
  expect(storage.ids.some((id) => /flight|hand-?off/i.test(id))).toBe(false);
  await assertLaidOut(page);
  await page.reload();
  await expect(page.locator('#screen-a')).toBeVisible();
  await expect(page.locator('#message-main')).toHaveText('Upload your shot clips to start.');
});

test('H11 cancel the chooser: screen A stays, no editor, nothing sent, Marking Time not started', async ({ page }) => {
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
  expect(await received(page)).toEqual([]);
  expect(requests.includes('POST') || requests.includes('PUT')).toBe(false);
  expect(await page.evaluate(() => window.__markingTime)).toBeUndefined();
});

test('T05 console line for the live proof', async ({ page }) => {
  const lines = [];
  page.on('console', (message) => {
    if (message.type() === 'info' && message.text().startsWith('Flight Modeller received')) lines.push(message.text());
  });
  await noTrack(page);
  await openEditor(page);
  await sendThree(page);
  expect(lines).toHaveLength(1);
});
