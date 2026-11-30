const { test, expect } = require('@playwright/test');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const FRAME_COUNT = 1382;
const IBP = { x: 501, y: 336 };
const LL = { x: 623, y: 294 };
const IBP2 = { x: 501, y: 384 };
const LL2 = { x: 650, y: 280 };
let createdClip = false;

test.describe.configure({ mode: 'serial', timeout: 120000 });
test.use({ actionTimeout: 8000 });

test.beforeAll(() => {
  fs.mkdirSync('proof/t05', { recursive: true });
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
  if (probe !== '120000/1001,1382') throw new Error('Synthetic Clip probe was ' + probe);
});

test.afterAll(() => {
  const file = path.join('media', 'clip.mp4');
  if (createdClip && fs.existsSync(file)) fs.unlinkSync(file);
});

function frameX(frame) {
  return 196 + 712 * (frame - 1) / (FRAME_COUNT - 1);
}

async function openEditor(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'UPLOAD' }).click();
  await expect(page.locator('#screen-editor')).toBeVisible();
  await expect(page.locator('#clip-video')).toBeVisible();
  await page.evaluate(() => window.__frameReady);
  await page.waitForFunction(() => document.getElementById('clip-video').videoWidth > 0);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 1');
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

async function place(page, rowId, x, y) {
  await page.locator(rowId).click();
  await page.mouse.click(x, y);
}

async function markFrame(page, rowId, n) {
  await page.locator(rowId).click();
  await toFrame(page, n);
  await page.locator('#mark-this-frame').click();
}

async function received(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify(window.FlightModeller.received)));
}

async function selectTick(page, frame) {
  const showing = await page.locator('#frame-indicator').textContent();
  const y = showing === 'Frame ' + frame ? 549 : 556;
  await page.mouse.click(frameX(frame), y);
}

async function clickSelection(page, word) {
  const box = await page.locator('#selection-ui text').filter({ hasText: word }).boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

async function sendFour(page) {
  await place(page, '#mark-landing-location', LL.x, LL.y);
  expect(await received(page)).toEqual([]);
  await markFrame(page, '#mark-impact-timing', 189);
  expect(await received(page)).toEqual([]);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  expect(await received(page)).toEqual([]);
  await markFrame(page, '#mark-landing-moment', 477);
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

test('T05-H1 S3-H4 as replaced: the four are sent, frames as numbers', async ({ page }) => {
  await openEditor(page);
  await sendFour(page);
  const list = await received(page);
  expect(list).toHaveLength(1);
  const record = list[0];
  expect(Object.keys(record).sort()).toEqual([
    'Clip', 'Hang Time', 'Impact Timing', 'Initial Ball Position', 'Landing Location', 'Landing Moment',
  ]);
  expect(record['Impact Timing']).toEqual({ frame: 189 });
  expect(record['Landing Moment']).toEqual({ frame: 477 });
  expect(Number.isInteger(record['Impact Timing'].frame)).toBe(true);
  expect(Number.isInteger(record['Landing Moment'].frame)).toBe(true);
  expect(record['Initial Ball Position'].x).toBeCloseTo(349 / 768, 3);
  expect(record['Initial Ball Position'].y).toBeCloseTo(248 / 432, 3);
  expect(record['Landing Location'].x).toBeCloseTo(471 / 768, 3);
  expect(record['Landing Location'].y).toBeCloseTo(206 / 432, 3);
  expect(Object.keys(record['Impact Timing'])).toEqual(['frame']);
  expect(Object.keys(record['Landing Moment'])).toEqual(['frame']);
  writeJson('h1-received.json', list);
  await page.screenshot({ path: 'proof/t05/h1-all-four-sent.png' });
});

test('T05-H2 frames count from Frame 1', async ({ page }) => {
  await openEditor(page);
  await page.locator('#mark-impact-timing').click();
  await page.locator('#mark-this-frame').click();
  await markFrame(page, '#mark-landing-moment', 121);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  await place(page, '#mark-landing-location', LL.x, LL.y);
  const record = (await received(page))[0];
  expect(record['Impact Timing'].frame).toBe(1);
  expect(record['Landing Moment'].frame).toBe(121);
});

test('T05-H3 the Clip goes as a reference', async ({ page }) => {
  const clipRequests = [];
  page.on('request', (request) => {
    if (request.url().includes('clip.mp4')) {
      clipRequests.push({ type: request.resourceType(), method: request.method() });
    }
  });
  const before = fs.readFileSync('media/clip.mp4');
  await openEditor(page);
  await sendFour(page);
  const record = (await received(page))[0];
  expect(record.Clip).toEqual({
    src: 'media/clip.mp4',
    frameRate: { numerator: 120000, denominator: 1001 },
    frameCount: 1382,
    pictureSize: { width: 1280, height: 720 },
  });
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
  expect(Buffer.compare(before, fs.readFileSync('media/clip.mp4'))).toBe(0);
  expect(clipRequests.filter((item) => (item.type === 'fetch' || item.type === 'xhr') && item.method !== 'HEAD')).toEqual([]);
});

test('T05-H4 Hang Time goes unrounded; the card still shows 0.1 s', async ({ page }) => {
  await openEditor(page);
  await sendFour(page);
  const check = await page.evaluate(() => {
    const record = window.FlightModeller.received[0];
    return {
      same: JSON.stringify(record['Hang Time']) === JSON.stringify(window.MarkingClip.hangTime),
      hang: record['Hang Time'],
      text: document.getElementById('hang-line-1').textContent,
    };
  });
  expect(check.same).toBe(true);
  expect(check.hang.exact).toEqual({ numerator: 3003, denominator: 1250 });
  expect(check.hang.seconds).toBeCloseTo(2.4024, 9);
  expect(check.text).toBe('2.4 s');
  expect(Object.hasOwn(check.hang, 'tenths')).toBe(false);
});

test('T05-U9 any one mark missing: nothing is sent', async ({ page }) => {
  await openEditor(page);
  await markFrame(page, '#mark-impact-timing', 189);
  await markFrame(page, '#mark-landing-moment', 477);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  expect(await received(page)).toEqual([]);
  await page.screenshot({ path: 'proof/t05/u9-three-of-four.png' });
  writeJson('u9-received.json', []);

  await openEditor(page);
  await place(page, '#mark-landing-location', LL.x, LL.y);
  await markFrame(page, '#mark-landing-moment', 477);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  expect(await received(page)).toEqual([]);

  await openEditor(page);
  await place(page, '#mark-landing-location', LL.x, LL.y);
  await markFrame(page, '#mark-impact-timing', 189);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  expect(await received(page)).toEqual([]);

  await openEditor(page);
  await place(page, '#mark-landing-location', LL.x, LL.y);
  await markFrame(page, '#mark-impact-timing', 189);
  await markFrame(page, '#mark-landing-moment', 477);
  expect(await received(page)).toEqual([]);
});

test('T05-5a nothing is sent; moving out of 5a sends once', async ({ page }) => {
  await openEditor(page);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  await place(page, '#mark-landing-location', LL.x, LL.y);
  await markFrame(page, '#mark-impact-timing', 477);
  await markFrame(page, '#mark-landing-moment', 189);
  expect(await received(page)).toEqual([]);
  await expect(page.locator('#message-5a-text')).toBeVisible();
  await page.screenshot({ path: 'proof/t05/5a-nothing-sent.png' });
  writeJson('5a-received.json', []);
  await selectTick(page, 189);
  await clickSelection(page, 'Move');
  await dragToFrame(page, 477);
  await page.locator('#mark-this-frame').click();
  expect(await received(page)).toEqual([]);
  await selectTick(page, 477);
  await clickSelection(page, 'Move');
  await toFrame(page, 600);
  await page.locator('#mark-this-frame').click();
  const list = await received(page);
  expect(list).toHaveLength(1);
  expect(list[0]['Landing Moment']).toEqual({ frame: 600 });
});

test('T05-R4 each change sends once again', async ({ page }) => {
  await openEditor(page);
  await sendFour(page);
  expect(await received(page)).toHaveLength(1);
  await page.mouse.click(IBP.x, IBP.y);
  await clickSelection(page, 'Move');
  await page.mouse.click(IBP2.x, IBP2.y);
  let list = await received(page);
  expect(list).toHaveLength(2);
  expect(list[1]['Initial Ball Position'].y).toBeCloseTo(296 / 432, 3);
  await selectTick(page, 477);
  await clickSelection(page, 'Move');
  await toFrame(page, 400);
  await page.locator('#mark-this-frame').click();
  list = await received(page);
  expect(list).toHaveLength(3);
  expect(list[2]['Landing Moment']).toEqual({ frame: 400 });
  expect(list[2]['Hang Time'].exact).toEqual({ numerator: 211211, denominator: 120000 });
  await selectTick(page, 189);
  await clickSelection(page, 'Move');
  await toFrame(page, 201);
  await page.locator('#mark-this-frame').click();
  list = await received(page);
  expect(list).toHaveLength(4);
  expect(list[3]['Impact Timing']).toEqual({ frame: 201 });
  await page.locator('#mark-impact-timing').click();
  await page.keyboard.press('Escape');
  expect(await received(page)).toHaveLength(4);
  await page.mouse.click(LL.x, LL.y);
  await clickSelection(page, 'Move');
  await page.mouse.click(LL2.x, LL2.y);
  list = await received(page);
  expect(list).toHaveLength(5);
  writeJson('move-resent.json', list);
});

test('T05-R7 Clear withdraws nothing; ready again sends again', async ({ page }) => {
  await openEditor(page);
  await sendFour(page);
  const snapshot = await received(page);
  await page.mouse.click(LL.x, LL.y);
  await clickSelection(page, 'Clear');
  expect(await received(page)).toEqual(snapshot);
  await expect(page.locator('#status-landing-location')).toHaveText('Not marked yet');
  await page.screenshot({ path: 'proof/t05/clear-not-withdrawn.png' });
  writeJson('clear-not-withdrawn.json', snapshot);
  await place(page, '#mark-landing-location', LL.x, LL.y);
  const list = await received(page);
  expect(list).toHaveLength(2);
  expect(list[1]).toEqual(list[0]);
});

test('T05-U10 Landing remains Customer-marked', async ({ page }) => {
  await openEditor(page);
  await place(page, '#mark-landing-location', LL.x, LL.y);
  await markFrame(page, '#mark-impact-timing', 189);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  const before = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  await markFrame(page, '#mark-landing-moment', 477);
  const after = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip.marks)));
  expect(after['Initial Ball Position']).toEqual(before['Initial Ball Position']);
  expect(after['Impact Timing']).toEqual(before['Impact Timing']);
  expect(after['Landing Location']).toEqual(before['Landing Location']);
  expect(before['Landing Moment']).toBeNull();
  expect(after['Landing Moment']).toEqual({ frame: 477 });
  await expect(page.locator('#status-landing-moment')).toHaveText('Frame 477');
  const cx = Number(await page.locator('#place-marks [data-mark="Landing Location"] circle').first().getAttribute('cx'));
  const cy = Number(await page.locator('#place-marks [data-mark="Landing Location"] circle').first().getAttribute('cy'));
  expect(Math.abs(cx - LL.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(cy - LL.y)).toBeLessThanOrEqual(1);
  const frozen = await page.evaluate(() => {
    const record = window.FlightModeller.received[0];
    const levels = [record, record['Hang Time'], record['Hang Time'].exact, record.Clip, record.Clip.frameRate, record.Clip.pictureSize, record['Landing Moment'], record['Landing Location']];
    try {
      record['Landing Moment'].frame = 1;
    } catch (err) {
      // A frozen record rejects the write.
    }
    return {
      frozen: levels.every((item) => Object.isFrozen(item)),
      frame: record['Landing Moment'].frame,
      moment: record['Landing Moment'],
      spot: record['Landing Location'],
      marks: window.MarkingClip.marks,
    };
  });
  expect(frozen.frozen).toBe(true);
  expect(frozen.frame).toBe(477);
  expect(frozen.moment).toEqual(frozen.marks['Landing Moment']);
  expect(frozen.spot.x).toBeCloseTo(frozen.marks['Landing Location'].x, 6);
  expect(frozen.spot.y).toBeCloseTo(frozen.marks['Landing Location'].y, 6);
});

test('T05-C1 no Token, nothing new on screen, nothing kept', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push({ url: request.url(), method: request.method() }));
  await openEditor(page);
  await sendFour(page);
  expect(requests.every((item) => item.url.startsWith('http://127.0.0.1:4173/'))).toBe(true);
  expect(requests.some((item) => item.method === 'POST' || item.method === 'PUT')).toBe(false);
  const storage = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
    text: document.getElementById('screen-editor').innerText.replace(/TrAIcer/g, ''),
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
  await expect(page.locator('#message-main')).toHaveText('Load up your shot clip(s) to start traicing');
});

test('T05-R10 no Clip: nothing is sent', async ({ page }) => {
  const file = path.join('media', 'clip.mp4');
  const held = path.join('media', 'clip.mp4.h11');
  fs.renameSync(file, held);
  try {
    await page.goto('/');
    await page.getByRole('button', { name: 'UPLOAD' }).click();
    await expect(page.locator('#clip-still')).toBeVisible();
    await expect(page.locator('#clip-video')).toHaveCount(0);
    await page.locator('#mark-impact-timing').click();
    await page.locator('#mark-this-frame').click();
    await page.mouse.click(200, 606);
    await page.mouse.click(200, 606);
    await page.locator('#mark-landing-moment').click();
    await page.locator('#mark-this-frame').click();
    await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
    await place(page, '#mark-landing-location', LL.x, LL.y);
    expect(await received(page)).toEqual([]);
    await expect(page.locator('#clip-still')).toBeVisible();
  } finally {
    if (fs.existsSync(held)) fs.renameSync(held, file);
  }
});

test('T05 console line for the live proof', async ({ page }) => {
  const lines = [];
  page.on('console', (message) => {
    if (message.type() === 'info' && message.text().startsWith('Flight Modeller received')) lines.push(message.text());
  });
  await openEditor(page);
  await sendFour(page);
  expect(lines).toHaveLength(1);
});
