const { test, expect } = require('@playwright/test');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { openWithClip, uploadChooser, isLocalRequest } = require('./helpers/clip');
const { ensureC1382 } = require('../test/make-clips');
const drive = require('../tools/lib/drive');

const FRAME_COUNT = 1382;
const IBP = { x: 501, y: 336 };
const LL = { x: 623, y: 294 };
const IBP2 = { x: 501, y: 384 };

test.describe.configure({ mode: 'serial', timeout: 120000 });
test.use({ actionTimeout: 8000 });

test.beforeAll(() => {
  fs.mkdirSync('proof/t09a', { recursive: true });
  ensureC1382();
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let v = 'visible';
    Object.defineProperty(Document.prototype, 'visibilityState', { configurable: true, get() { return v; } });
    Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get() { return v === 'hidden'; } });
    window.__setVisibility = (s) => { v = s; document.dispatchEvent(new Event('visibilitychange')); };
  });
});

function frameX(frame) {
  return 196 + 712 * (frame - 1) / (FRAME_COUNT - 1);
}

function writeJson(name, value) {
  fs.writeFileSync(path.join('proof/t09a', name), JSON.stringify(value, null, 2) + '\n');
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

async function place(page, rowId, x, y) {
  await page.locator(rowId).click();
  await page.mouse.click(x, y);
}

async function markFrame(page, rowId, n) {
  await page.locator(rowId).click();
  await toFrame(page, n);
  await page.locator('#mark-this-frame').click();
}

async function mt(page) {
  return page.evaluate(() => window.__markingTime());
}

async function hide(page) {
  await page.evaluate(() => window.__setVisibility('hidden'));
}

async function show(page) {
  await page.evaluate(() => window.__setVisibility('visible'));
}

async function clickWord(page, word) {
  await page.locator('#selection-ui text').filter({ hasText: word }).click();
}

async function selectTick(page, frame) {
  const showing = await page.locator('#frame-indicator').textContent();
  const y = showing === 'Frame ' + frame ? 549 : 556;
  await page.mouse.click(frameX(frame), y);
}

async function nonMarking(page) {
  await page.locator('#mark-initial-ball-position').click();
  await page.locator('#timeline-play').click();
  await page.waitForTimeout(500);
  await page.locator('#timeline-play').click();
  await toFrame(page, 121);
  await page.keyboard.press('Escape');
  const reading = await mt(page);
  expect(reading).toEqual({ started: false, counting: false, milliseconds: 0 });
  return reading;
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

test('T09a-S3-H8 upload and the time before the first mark are not counted', async ({ page }) => {
  const reads = [];
  await openEditor(page);
  await page.waitForTimeout(1500);
  const before = await mt(page);
  reads.push({ step: 'openEditor, then wait 1500 ms', markingTime: before });
  expect(before).toEqual({ started: false, counting: false, milliseconds: 0 });

  await page.locator('#mark-landing-location').click();
  await page.waitForTimeout(500);
  const rowOnly = await mt(page);
  reads.push({ step: 'click Landing Location row, then wait 500 ms', markingTime: rowOnly });
  expect(rowOnly).toEqual({ started: false, counting: false, milliseconds: 0 });

  await page.mouse.click(LL.x, LL.y);
  const started = await mt(page);
  reads.push({ step: 'page.mouse.click Landing Location at (623, 294)', markingTime: started });
  expect(started.started).toBe(true);
  expect(started.counting).toBe(true);
  expect(started.milliseconds).toBeLessThan(300);
  writeJson('mt1-start.json', { reads });
});

test('T09a-F305 the first mark starts it, whichever of the four', async ({ page }) => {
  const cases = [];

  await openEditor(page);
  const initialBefore = await nonMarking(page);
  await page.locator('#mark-initial-ball-position').click();
  await page.mouse.click(IBP.x, IBP.y);
  const initialAfter = await mt(page);
  expect(initialAfter.started).toBe(true);
  expect(initialAfter.counting).toBe(true);
  expect(initialAfter.milliseconds).toBeLessThan(300);
  cases.push({
    mark: 'Initial Ball Position',
    afterNonMarking: initialBefore,
    afterMark: initialAfter,
  });

  await openEditor(page);
  const impactBefore = await nonMarking(page);
  await toFrame(page, 1);
  const impactAtFrame1 = await mt(page);
  expect(impactAtFrame1).toEqual({ started: false, counting: false, milliseconds: 0 });
  await page.locator('#mark-impact-timing').click();
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 1');
  await page.locator('#mark-this-frame').click();
  const impactAfter = await mt(page);
  expect(impactAfter.started).toBe(true);
  expect(impactAfter.counting).toBe(true);
  expect(impactAfter.milliseconds).toBeLessThan(300);
  cases.push({
    mark: 'Impact Timing',
    afterNonMarking: impactBefore,
    afterReturnToFrame1: impactAtFrame1,
    afterMark: impactAfter,
  });

  await openEditor(page);
  const momentBefore = await nonMarking(page);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 121');
  await page.locator('#mark-landing-moment').click();
  await page.locator('#mark-this-frame').click();
  const momentAfter = await mt(page);
  expect(momentAfter.started).toBe(true);
  expect(momentAfter.counting).toBe(true);
  expect(momentAfter.milliseconds).toBeLessThan(300);
  cases.push({
    mark: 'Landing Moment',
    afterNonMarking: momentBefore,
    afterMark: momentAfter,
  });

  await openEditor(page);
  const locationBefore = await nonMarking(page);
  await page.locator('#mark-landing-location').click();
  await page.mouse.click(LL.x, LL.y);
  const locationAfter = await mt(page);
  expect(locationAfter.started).toBe(true);
  expect(locationAfter.counting).toBe(true);
  expect(locationAfter.milliseconds).toBeLessThan(300);
  cases.push({
    mark: 'Landing Location',
    afterNonMarking: locationBefore,
    afterMark: locationAfter,
  });

  writeJson('mt2-whichever.json', { cases });
});

test('T09a-S3-H8 aggregate time keeps counting while visible', async ({ page }) => {
  await openEditor(page);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  await page.waitForTimeout(1000);
  const earlier = await mt(page);
  expect(earlier.counting).toBe(true);
  expect(earlier.milliseconds).toBeGreaterThanOrEqual(950);
  expect(earlier.milliseconds).toBeLessThanOrEqual(1600);

  await markFrame(page, '#mark-impact-timing', 189);
  await markFrame(page, '#mark-landing-moment', 477);
  await place(page, '#mark-landing-location', LL.x, LL.y);
  const later = await mt(page);
  expect(later.started).toBe(true);
  expect(later.counting).toBe(true);
  expect(later.milliseconds).toBeGreaterThanOrEqual(earlier.milliseconds);
});

test('T09a-T396 a hidden page does not count', async ({ page }) => {
  const reads = [];
  await openEditor(page);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  await page.waitForTimeout(500);
  await hide(page);
  const hidden = await mt(page);
  reads.push({ step: 'place Initial Ball Position, wait 500 ms, hide', markingTime: hidden });
  expect(hidden.counting).toBe(false);

  await page.waitForTimeout(1500);
  const stillHidden = await mt(page);
  reads.push({ step: 'wait 1500 ms while hidden', markingTime: stillHidden });
  expect(stillHidden.milliseconds - hidden.milliseconds).toBeLessThan(100);

  await show(page);
  await page.waitForTimeout(500);
  const visible = await mt(page);
  reads.push({ step: 'show, then wait 500 ms', markingTime: visible });
  expect(visible.counting).toBe(true);
  const shownStretch = visible.milliseconds - stillHidden.milliseconds;
  expect(shownStretch).toBeGreaterThanOrEqual(450);
  expect(shownStretch).toBeLessThanOrEqual(1100);

  await hide(page);
  await hide(page);
  await page.waitForTimeout(500);
  await show(page);
  await show(page);
  await page.waitForTimeout(300);
  const doubled = await mt(page);
  reads.push({ step: 'hide, hide, wait 500 ms, show, show, wait 300 ms', markingTime: doubled });
  const grown = doubled.milliseconds - visible.milliseconds;
  expect(grown).toBeGreaterThanOrEqual(300);
  expect(grown).toBeLessThanOrEqual(900);
  writeJson('mt4-hidden.json', { reads });
});

test('T09a-T397 every Clear keeps the start', async ({ page }) => {
  const reads = [];
  await openEditor(page);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  await place(page, '#mark-landing-location', LL.x, LL.y);
  await markFrame(page, '#mark-impact-timing', 189);
  await page.waitForTimeout(600);
  const beforeClear = await mt(page);
  reads.push({ step: 'place Initial Ball Position, Landing Location and Impact Timing at 189, wait 600 ms', markingTime: beforeClear });

  await page.mouse.click(IBP.x, IBP.y);
  await clickWord(page, 'Clear');
  await page.mouse.click(LL.x, LL.y);
  await clickWord(page, 'Clear');
  await selectTick(page, 189);
  await clickWord(page, 'Clear');
  await expect(page.locator('#status-initial-ball-position')).toHaveText('Not marked yet');
  await expect(page.locator('#status-landing-location')).toHaveText('Not marked yet');
  await expect(page.locator('#status-impact-timing')).toHaveText('Not marked yet');
  const afterClear = await mt(page);
  reads.push({ step: 'Clear Initial Ball Position, Landing Location and Impact Timing', markingTime: afterClear });
  expect(afterClear.started).toBe(true);
  expect(afterClear.counting).toBe(true);
  expect(afterClear.milliseconds).toBeGreaterThanOrEqual(beforeClear.milliseconds);

  await page.waitForTimeout(500);
  const stillGrowing = await mt(page);
  reads.push({ step: 'wait 500 ms after every Clear', markingTime: stillGrowing });
  expect(stillGrowing.started).toBe(true);
  expect(stillGrowing.counting).toBe(true);
  expect(stillGrowing.milliseconds).toBeGreaterThan(afterClear.milliseconds);

  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  const replaced = await mt(page);
  reads.push({ step: 'place Initial Ball Position again at (501, 336)', markingTime: replaced });
  expect(replaced.milliseconds).toBeGreaterThanOrEqual(stillGrowing.milliseconds);
  writeJson('mt5-clear.json', { reads });
});

test('T09a-Move does not restart it', async ({ page }) => {
  await openEditor(page);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  await page.waitForTimeout(800);
  const beforeMove = await mt(page);

  await page.mouse.click(IBP.x, IBP.y);
  await clickWord(page, 'Move');
  await page.mouse.click(IBP2.x, IBP2.y);
  const afterPlaceMove = await mt(page);
  expect(afterPlaceMove.milliseconds).toBeGreaterThanOrEqual(beforeMove.milliseconds);
  expect(afterPlaceMove.started).toBe(true);

  await markFrame(page, '#mark-landing-moment', 477);
  const afterMoment = await mt(page);
  expect(afterMoment.milliseconds).toBeGreaterThanOrEqual(afterPlaceMove.milliseconds);
  await selectTick(page, 477);
  await clickWord(page, 'Move');
  await toFrame(page, 121);
  await page.locator('#mark-this-frame').click();
  const afterMomentMove = await mt(page);
  expect(afterMomentMove.milliseconds).toBeGreaterThanOrEqual(afterMoment.milliseconds);
  expect(afterMomentMove.started).toBe(true);
  expect(afterMomentMove.counting).toBe(true);
});

test('T09a-T394 not shown, not sent, not logged', async ({ page }) => {
  const logs = [];
  page.on('console', (message) => logs.push(message.text()));
  await openEditor(page);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  await markFrame(page, '#mark-impact-timing', 189);
  await markFrame(page, '#mark-landing-moment', 477);
  await place(page, '#mark-landing-location', LL.x, LL.y);
  // The place hint follows the pointer. Leave the picture so that hint is gone before the snapshot.
  await page.mouse.move(30, 760);
  async function calm(target) {
    return target.evaluate(() => {
      const chipText = "Working out your Traice\u2026";
      const node = document.getElementById("screen-editor");
      const root = node.cloneNode(true);
      const traice = root.querySelector("#traice");
      if (traice) while (traice.firstChild) traice.removeChild(traice.firstChild);
      const chip = root.querySelector("#waiting-chip");
      if (chip) chip.remove();
      const helper = root.querySelector("#export-helper");
      if (helper) helper.remove();
      const button = root.querySelector("#export");
      if (button) {
        button.setAttribute("aria-disabled", "true");
        const rect = button.querySelector("rect");
        const label = button.querySelector("text");
        if (rect) {
          rect.setAttribute("fill", "#0A1C2E");
          rect.setAttribute("stroke", "#16344A");
          rect.setAttribute("stroke-width", "1");
        }
        if (label) label.setAttribute("fill", "#C9D8E3");
      }
      const helperText = "Export uses 1 Token.";
      const unchangedText = "Exported. Another copy of this Traicer, unchanged, does not use a Token.";
      const text = node.innerText.split("\n").map((line) => line.trim()).filter((line) => line && line !== chipText && line !== helperText && line !== unchangedText).join("\n");
      return { text: text, html: root.outerHTML };
    });
  }
  const first = await calm(page);

  await page.waitForTimeout(1200);
  await hide(page);
  await show(page);
  const second = await calm(page);
  expect(second.text).toBe(first.text);
  expect(second.html).toBe(first.html);

  for (const word of ['marking time', 'ms', '0:0', 'sec']) {
    expect(new RegExp('\\b' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(first.text), word).toBe(false);
  }

  const markedUp = await page.evaluate(() => {
    const re = /marking-?time|timer|clock/i;
    const hits = [];
    document.querySelectorAll('*').forEach((node) => {
      const className = typeof node.className === 'string'
        ? node.className
        : (node.className && node.className.baseVal) || '';
      const data = [...node.attributes]
        .filter((attr) => attr.name.startsWith('data-'))
        .map((attr) => attr.name + '=' + attr.value)
        .join(' ');
      if (re.test(node.id || '') || re.test(className) || re.test(data)) {
        hits.push(node.id || node.tagName);
      }
    });
    return hits;
  });
  expect(markedUp).toEqual([]);

  const sent = await page.evaluate(() => window.FlightModeller.received.map((record) => Object.keys(record).sort()));
  expect(sent).toHaveLength(1);
  expect(sent[0]).toEqual([
    'Clip', 'Hang Time', 'Impact Timing', 'Initial Ball Position', 'Landing Location', 'Landing Moment',
  ]);
  const consoleText = logs.join('\n');
  expect(consoleText.includes('Marking Time')).toBe(false);
  expect(consoleText.includes('markingTime')).toBe(false);
  await assertLaidOut(page);
  await page.screenshot({ path: 'proof/t09a/mt7-not-shown.png' });
});

test('T09a-C1 no Token, no storage, session only', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push({ url: request.url(), method: request.method() }));
  await openEditor(page);
  await place(page, '#mark-initial-ball-position', IBP.x, IBP.y);
  await markFrame(page, '#mark-impact-timing', 189);
  await markFrame(page, '#mark-landing-moment', 477);
  await place(page, '#mark-landing-location', LL.x, LL.y);
  await page.waitForTimeout(400);
  await hide(page);
  await show(page);

  expect(requests.every((item) => isLocalRequest(item.url))).toBe(true);
  expect(requests.some((item) => item.method === 'POST' || item.method === 'PUT')).toBe(false);
  const storage = await page.evaluate(async () => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
    databases: await indexedDB.databases(),
  }));
  expect(storage.local).toEqual([]);
  expect(storage.session).toEqual([]);
  expect(storage.cookie).toBe('');
  expect(storage.databases).toEqual([]);

  await page.reload();
  await expect(page.locator('#screen-a')).toBeVisible();
  await expect(page.locator('#screen-editor')).toHaveCount(0);
  await expect(page.locator('css=svg text')).toHaveText([
    'TrAIcer',
    'Load up your shot clip(s) to start traicing',
    "It's most optimal to just load videos of your trimmed shot(s)",
    'UPLOAD',
  ]);

  await openWithClip(page, 'test-clips/c1382.mp4');
  expect(await mt(page)).toEqual({ started: false, counting: false, milliseconds: 0 });
});

test('MT9 cancel the chooser: screen A stays, no editor, nothing sent, Marking Time not started', async ({ page }) => {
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
});

const ARC = 'test-clips/ball-arc.mp4';
const ARC_PICTURE = { width: 1280, height: 720 };
const ARC_IBP = drive.appPoint(480, 520, ARC_PICTURE);
const ARC_LL = drive.appPoint(768, 295, ARC_PICTURE);
const ARC_IT = 31;
const ARC_LM = 211;
const ARC_FRAMES = 240;
const CHIP_TEXT = 'Working out your Traice\u2026';
const t09bProof = {};

function buildArc() {
  fs.mkdirSync('test-clips', { recursive: true });
  // Same synthetic Clip as T-06a. ffmpeg 6.1.1 counts overlay n one ahead
  // of the output frame. (n-31) puts the ball on the stated centre.
  execFileSync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'color=c=0x2f5d2a:s=1280x720:r=60,format=yuv420p,noise=alls=10:allf=t,drawbox=x=420:y=420:w=40:h=70:color=white@1:t=fill',
    '-f', 'lavfi', '-i', 'color=c=white:s=10x10:r=60,format=yuva420p,geq=lum=235:cb=128:cr=128:a=\'if(lte(hypot(X-4.5\\,Y-4.5)\\,4.6)\\,255\\,0)\'',
    '-f', 'lavfi', '-i', 'color=c=0x202020:s=60x14:r=60,format=yuva420p',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
    '-filter_complex', '[0][2]overlay=x=\'300+(n-18)*14\':y=512:enable=\'between(n,18,40)\':eval=frame[a];[a][1]overlay=eval=frame:enable=\'lt(n,121)\':x=\'480+120*max(0,(n-31)/60)-8*pow(max(0,(n-31)/60),2)-5\':y=\'520-300*max(0,(n-31)/60)+75*pow(max(0,(n-31)/60),2)-5\'[v]',
    '-map', '[v]', '-map', '3:a',
    '-frames:v', '240', '-t', '4',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '30',
    '-c:a', 'aac', '-shortest', '-movflags', '+faststart',
    ARC,
  ], { stdio: 'inherit' });
}

function writeT09bProof() {
  fs.mkdirSync('proof/t09b', { recursive: true });
  fs.writeFileSync(path.join('proof/t09b', 'marking-time.json'), JSON.stringify(t09bProof, null, 2) + '\n');
}

function expectReading(reading) {
  expect(Object.keys(reading).sort()).toEqual(['counting', 'milliseconds', 'started']);
}

async function armModelDelay(page) {
  await page.addInitScript(() => {
    window.__modelDelay = 1500;
    window.__t09bFirstAt = null;
    window.__t09bReadyAt = null;
    const timer = setInterval(() => {
      const api = window.MarkingTime;
      if (!api || api.__t09bHooked) return;
      api.__t09bHooked = true;
      const noteFirstMark = api.noteFirstMark;
      api.noteFirstMark = function (record, now) {
        if (!record.started && window.__t09bFirstAt === null) window.__t09bFirstAt = now;
        return noteFirstMark(record, now);
      };
      clearInterval(timer);
    }, 10);
  });
}

async function openArc(page) {
  await openWithClip(page, ARC);
  await page.waitForFunction(() => document.getElementById('clip-video').videoWidth > 0);
}

async function placeArcMarks(page) {
  await drive.placeMarks(page, {
    ibp: ARC_IBP,
    ll: ARC_LL,
    it: ARC_IT,
    lm: ARC_LM,
    frameCount: ARC_FRAMES,
  });
}

async function editorSnapshot(page) {
  return page.evaluate((chipText) => {
    const node = document.getElementById('screen-editor');
    const root = node.cloneNode(true);
    root.querySelectorAll('#traice').forEach((traice) => {
      while (traice.firstChild) traice.removeChild(traice.firstChild);
    });
    root.querySelectorAll('#waiting-chip').forEach((chip) => chip.remove());
    root.querySelectorAll('#export-helper').forEach((helper) => helper.remove());
    const exportText = [...root.querySelectorAll('#export text')].map((item) => item.textContent);
    const tokenText = [...root.querySelectorAll('#token-balance')].map((item) => item.textContent);
    root.querySelectorAll('#export, #token-balance').forEach((item) => item.remove());
    const helperText = 'Export uses 1 Token.';
    const unchangedText = 'Exported. Another copy of this Traicer, unchanged, does not use a Token.';
    const text = node.innerText.split('\n').map((line) => line.trim()).filter((line) => line && line !== chipText && line !== helperText && line !== unchangedText).join('\n');
    return {
      text: text,
      html: root.outerHTML,
      raw: node.outerHTML,
      exportText: exportText,
      tokenText: tokenText,
    };
  }, CHIP_TEXT);
}

test.describe('T-09b', () => {
  test.beforeAll(() => {
    buildArc();
  });

  test('T09b-S3-H8 ends at the first Render', async ({ page }) => {
    test.setTimeout(180000);
    await armModelDelay(page);
    await openArc(page);
    await placeArcMarks(page);

    const during = await page.evaluate(() => ({
      state: window.__renderer().state,
      markingTime: window.__markingTime(),
    }));
    expect(during.state).toBe('waiting');
    expect(during.markingTime.counting).toBe(true);
    expect(during.markingTime.started).toBe(true);
    expectReading(during.markingTime);

    await page.waitForFunction(() => {
      const view = window.__renderer();
      if (!view || view.state !== 'ready') return false;
      if (window.__t09bReadyAt === null) window.__t09bReadyAt = performance.now();
      return true;
    }, null, { timeout: 60000 });
    const m1 = await mt(page);
    const span = await page.evaluate(() => window.__t09bReadyAt - window.__t09bFirstAt);
    expectReading(m1);
    expect(m1.started).toBe(true);
    expect(m1.counting).toBe(false);
    expect(span).toBeGreaterThanOrEqual(1400);
    expect(m1.milliseconds).toBeGreaterThanOrEqual(span - 50);

    await page.waitForTimeout(1500);
    const m2 = await mt(page);
    expectReading(m2);
    expect(m2.milliseconds).toBe(m1.milliseconds);
    expect(m2.counting).toBe(false);

    t09bProof.beforeRender = {
      state: during.state,
      markingTime: during.markingTime,
    };
    t09bProof.atRender = {
      state: 'ready',
      markingTime: m1,
      fromFirstMarkMs: span,
    };
    t09bProof.later1500 = {
      markingTime: m2,
    };
    writeT09bProof();
  });

  test('T09b-re-traice does not change it', async ({ page }) => {
    test.setTimeout(180000);
    await armModelDelay(page);
    await openArc(page);
    await placeArcMarks(page);
    await page.waitForFunction(() => window.__renderer().state === 'ready', null, { timeout: 60000 });
    const frozen = await mt(page);
    expectReading(frozen);
    expect(frozen.counting).toBe(false);

    await page.evaluate(() => {
      window.__seen = [];
      window.Renderer.onChange((state) => { window.__seen.push(state); });
    });
    await page.mouse.click(ARC_LL[0], ARC_LL[1]);
    const move = await page.locator('#selection-ui text').filter({ hasText: 'Move' }).boundingBox();
    expect(move).toBeTruthy();
    await page.mouse.click(move.x + move.width / 2, move.y + move.height / 2);
    const next = drive.appPoint(900, 400, ARC_PICTURE);
    await page.mouse.click(next[0], next[1]);

    await page.waitForFunction(() => window.__renderer().state === 'waiting', null, { timeout: 60000 });
    const whileWaiting = await mt(page);
    expect(whileWaiting.milliseconds).toBe(frozen.milliseconds);
    expect(whileWaiting.counting).toBe(false);

    await page.waitForFunction(() => {
      const view = window.__renderer();
      return view.state === 'ready' && window.__seen.indexOf('waiting') >= 0 && window.__seen.indexOf('ready') > window.__seen.indexOf('waiting');
    }, null, { timeout: 60000 });
    const afterReady = await mt(page);
    expect(afterReady.milliseconds).toBe(frozen.milliseconds);
    expect(afterReady.counting).toBe(false);

    await hide(page);
    await page.waitForTimeout(400);
    const afterHide = await mt(page);
    expect(afterHide.milliseconds).toBe(frozen.milliseconds);
    expect(afterHide.counting).toBe(false);

    await show(page);
    await page.waitForTimeout(400);
    const afterShow = await mt(page);
    expectReading(afterShow);
    expect(afterShow.milliseconds).toBe(frozen.milliseconds);
    expect(afterShow.counting).toBe(false);

    t09bProof.afterRetrace = {
      atFirstRender: frozen,
      whileWaiting: whileWaiting,
      afterReady: afterReady,
      afterHide: afterHide,
      afterShow: afterShow,
    };
    writeT09bProof();
  });

  test('T09b-not shown', async ({ page }) => {
    test.setTimeout(180000);
    const logs = [];
    page.on('console', (message) => logs.push(message.text()));
    await armModelDelay(page);
    await openArc(page);
    await placeArcMarks(page);
    await page.mouse.move(30, 760);
    expect(await page.evaluate(() => window.__renderer().state)).toBe('waiting');
    const before = await editorSnapshot(page);

    await page.waitForFunction(() => window.__renderer().state === 'ready', null, { timeout: 60000 });
    await page.waitForTimeout(500);
    const after = await editorSnapshot(page);

    expect(after.raw).not.toBe(before.raw);
    expect(after.text).toBe(before.text);
    expect(after.html).toBe(before.html);
    expect(after.exportText).toEqual(before.exportText);
    expect(after.tokenText).toEqual(before.tokenText);
    expect(after.tokenText).toEqual(['10 Tokens']);
    expect(after.exportText).toEqual(['Export']);
    for (const word of ['marking time', 'ms', 'sec']) {
      expect(new RegExp('\\b' + word + '\\b', 'i').test(after.text), word).toBe(false);
    }

    const consoleText = logs.join('\n');
    expect(consoleText.includes('Marking Time')).toBe(false);
    expect(consoleText.includes('markingTime')).toBe(false);
    expect(consoleText.includes('noteFirstRender')).toBe(false);
    await page.screenshot({ path: 'proof/t09b/at-render.png' });
  });
});
