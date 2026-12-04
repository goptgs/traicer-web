const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const { openWithClip } = require('./helpers/clip');
const { ensureC1382 } = require('../test/make-clips');

// T-03 amended this list (FLOWS: once marking is built, the controls and
// status lines drawn for it are added). DOM order follows the frame:
// the frame-step row sits after the Thumbnail and before the marks rail.
const EDITOR_TEXT = [
  'TrAIcer',
  '10 Tokens',
  'Export',
  'Thumbnail',
  '‹',
  '›',
  'Pause',
  'Frame 1',
  'Marks',
  'By eye on this Clip',
  'Initial Ball Position',
  'Not marked yet',
  'Impact Timing',
  'Not marked yet',
  'Landing Moment',
  'Not marked yet',
  'Landing Location',
  'Not marked yet',
  'Hang Time',
  'Worked out from Impact Timing',
  'and Landing Moment when both',
  'are marked.',
];

async function loadFontsAndStills(page) {
  await page.evaluate(async () => {
    await document.fonts.load('700 26px Rajdhani');
    await document.fonts.load('700 18px Rajdhani');
    await document.fonts.load('700 16px Rajdhani');
    await document.fonts.load('500 14px Inter');
    await document.fonts.load('500 12px Inter');
    await document.fonts.load('400 12px Inter');
    await document.fonts.ready;
    const hrefs = [...document.querySelectorAll('#screen-editor image')].map((el) => el.getAttribute('href'));
    await Promise.all(hrefs.map((src) => new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve();
      image.onerror = () => reject(new Error(src));
      image.src = src;
    })));
  });
}

test.beforeAll(() => {
  ensureC1382();
});

test('S3-Editor and C1: UPLOAD opens the chooser and shows the editor, no Token', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  let filePicker = false;
  page.on('filechooser', () => {
    filePicker = true;
  });

  await page.goto('/');
  await expect(page.locator('#screen-a')).toBeVisible();
  await expect(page.locator('#screen-editor')).toHaveCount(0);
  await expect(page.locator('#message-main')).toHaveText('Load up your shot clip(s) to start traicing');

  await openWithClip(page, 'test-clips/c1382.mp4');
  expect(filePicker).toBe(true);
  expect(page.url()).toBe('http://127.0.0.1:4173/');
  await expect(page.locator('#screen-a')).toBeHidden();
  await expect(page.locator('#screen-editor')).toBeVisible();
  await loadFontsAndStills(page);

  await expect(page.locator('#screen-editor svg text')).toHaveText(EDITOR_TEXT);
  const extra = EDITOR_TEXT.filter((value, index, all) => all.indexOf(value) !== index);
  expect(extra).toEqual(['Not marked yet', 'Not marked yet', 'Not marked yet']);
  expect(EDITOR_TEXT.filter((value) => value === 'Thumbnail')).toHaveLength(1);
  // T-08 draws the balance and the Export control. "10 Tokens" is not the
  // line "Token", and Export is the control, not a collected Token.
  for (const word of ['Preview', 'Token', 'Credit', 'Traice', 'Metadata', 'Style', 'UPLOAD']) {
    expect(EDITOR_TEXT.some((line) => line.toLowerCase() === word.toLowerCase())).toBe(false);
  }

  const wordmark = await page.locator('#editor-wordmark').evaluate((el) => ({
    text: el.textContent,
    role: el.getAttribute('role'),
    inLink: !!el.closest('a'),
    inButton: !!el.closest('button, [role="button"]'),
    spans: [...el.querySelectorAll('tspan')].map((span) => ({
      text: span.textContent,
      fill: span.getAttribute('fill'),
    })),
  }));
  expect(wordmark).toEqual({
    text: 'TrAIcer',
    role: null,
    inLink: false,
    inButton: false,
    spans: [
      { text: 'Tr', fill: '#FFFFFF' },
      { text: 'AI', fill: '#2EE8FF' },
      { text: 'cer', fill: '#FFFFFF' },
    ],
  });

  await expect(page.locator('#thumbnail-label')).toHaveText('Thumbnail');
  expect(await page.locator('#screen-editor').getByText('Preview', { exact: true }).count()).toBe(0);

  const rings = await page.locator('#marks-rail circle').evaluateAll((els) => els.map((el) => ({
    cx: el.getAttribute('cx'),
    cy: el.getAttribute('cy'),
    r: el.getAttribute('r'),
    fill: el.getAttribute('fill'),
    stroke: el.getAttribute('stroke'),
    width: el.getAttribute('stroke-width'),
  })));
  expect(rings).toEqual([
    { cx: '972', cy: '176', r: '6.5', fill: 'none', stroke: '#007A94', width: '1.5' },
    { cx: '972', cy: '234', r: '6.5', fill: 'none', stroke: '#007A94', width: '1.5' },
    { cx: '972', cy: '292', r: '6.5', fill: 'none', stroke: '#007A94', width: '1.5' },
    { cx: '972', cy: '350', r: '6.5', fill: 'none', stroke: '#007A94', width: '1.5' },
  ]);

  await expect(page.locator('#hang-time-title')).toHaveAttribute('letter-spacing', '0.3');
  await expect(page.locator('#hang-time svg text, #hang-time text')).toHaveCount(4);
  expect(await page.locator('#hang-time circle, #hang-time input').count()).toBe(0);

  const fullWindow = await page.locator('#screen-editor rect').evaluateAll((els) => els
    .filter((el) => el.getAttribute('width') === '1280')
    .map((el) => el.getAttribute('rx')));
  expect(fullWindow.every((rx) => rx == null)).toBe(true);

  const lines = await page.locator('#screen-editor line').evaluateAll((els) => els.map((el) => ({
    y1: el.getAttribute('y1'),
    y2: el.getAttribute('y2'),
  })));
  expect(lines.some((line) => line.y1 === '720' || line.y2 === '720')).toBe(false);

  // T-02a: one hidden file input, outside the editor, and the Customer's Clip.
  expect(await page.locator('input').count()).toBe(1);
  expect(await page.locator('form').count()).toBe(0);
  const clipFile = page.locator('#clip-file');
  await expect(clipFile).toHaveAttribute('type', 'file');
  await expect(clipFile).toHaveAttribute('hidden', '');
  expect(await clipFile.getAttribute('multiple')).toBeNull();
  expect(await clipFile.evaluate((el) => el.closest('#screen-editor'))).toBeNull();
  expect(await page.locator('video').count()).toBe(1);
  // T-03: four rail rows, back, forward, the play triangle, and Pause.
  // T-08: the dimmed Export control is a button too. A click does not Export.
  expect(await page.getByRole('button').count()).toBe(9);

  await page.screenshot({
    path: 'proof/t03/editor-state-1.png',
    fullPage: false,
    animations: 'disabled',
  });
  const png = readFileSync('proof/t03/editor-state-1.png');
  expect(png.readUInt32BE(16)).toBe(1280);
  expect(png.readUInt32BE(20)).toBe(800);
  const row = spawnSync('python3', ['-c', `
from PIL import Image
im = Image.open("proof/t03/editor-state-1.png").convert("RGB")
colors = {im.getpixel((x, 720)) for x in range(0, 1280, 1)}
print(sorted(colors))
assert colors == {(7, 21, 38)}
`], { encoding: 'utf8' });
  expect(row.status, row.stderr).toBe(0);

  const domBefore = await page.locator('#screen-editor').innerHTML();
  const urlBefore = page.url();
  const requestCount = requests.length;
  filePicker = false;
  // T-03: rail rows, the play triangle, the playhead and the track are now
  // marking controls, so they are no longer asserted here. The wordmark,
  // the Thumbnail and the Hang Time card still change nothing.
  await page.locator('#editor-wordmark').click();
  await page.locator('#thumbnail-tile').click();
  await page.locator('#hang-time-title').click();
  await page.locator('#hang-time text').nth(1).click();
  expect(filePicker).toBe(false);
  expect(page.url()).toBe(urlBefore);
  expect(await page.locator('#screen-editor').innerHTML()).toBe(domBefore);
  await expect(page.locator('#screen-editor svg text')).toHaveText(EDITOR_TEXT);
  expect(requests.length).toBe(requestCount);

  const storage = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
    text: document.body.innerText,
  }));
  expect(storage.local).toEqual([]);
  expect(storage.session).toEqual([]);
  expect(storage.cookie).toBe('');
  const body = storage.text.toLowerCase().replace('10 tokens', '').replace('export', '');
  expect(body).not.toContain('token');
  expect(body).not.toContain('credit');
  expect(body).not.toContain('export');

  await page.reload();
  await expect(page.locator('#screen-a')).toBeVisible();
  await expect(page.locator('#screen-editor')).toHaveCount(0);
  await expect(page.locator('#message-main')).toHaveText('Load up your shot clip(s) to start traicing');

  await page.getByRole('button', { name: 'UPLOAD' }).focus();
  const enterChooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Enter');
  const entered = await enterChooser;
  expect(entered.isMultiple()).toBe(false);
  await entered.setFiles('test-clips/c1382.mp4');
  await expect(page.locator('#screen-editor')).toBeVisible();
  expect(filePicker).toBe(true);
  expect(page.url()).toBe('http://127.0.0.1:4173/');

  await page.reload();
  filePicker = false;
  await page.getByRole('button', { name: 'UPLOAD' }).focus();
  const spaceChooser = page.waitForEvent('filechooser');
  await page.keyboard.press(' ');
  const spaced = await spaceChooser;
  expect(spaced.isMultiple()).toBe(false);
  await spaced.setFiles('test-clips/c1382.mp4');
  await expect(page.locator('#screen-editor')).toBeVisible();
  expect(filePicker).toBe(true);
  expect(page.url()).toBe('http://127.0.0.1:4173/');
  await expect(page.locator('#screen-editor svg text')).toHaveText(EDITOR_TEXT);
});
