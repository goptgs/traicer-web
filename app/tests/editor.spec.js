const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const { openWithClip } = require('./helpers/clip');
const { ensureC1382 } = require('../test/make-clips');

// Flow v2 (PM, 5 Dec 2026; editor v2 mockup): four tabs on the top edge
// of the picture (1 Ball at Impact, 2 Landing Spot, 3 Review & Adjust,
// 4 Export), none checked; the header has only the wordmark and the
// Token balance. DOM order follows the frame.
const EDITOR_TEXT = [
  'TrAIcer',
  'Ready',
  'c1382.mp4',
  'Frame 1',
  'Export',
  '1',
  'Ball at Impact',
  '2',
  'Landing Spot',
  '3',
  'Review & Adjust',
  '4',
  'Export',
];
const STEP1 = 'Step to the first frame where the ball has been struck, then click the ball.';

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
  await expect(page.locator('#message-main')).toHaveText('Upload your shot clips to start.');

  await openWithClip(page, 'test-clips/c1382.mp4');
  expect(filePicker).toBe(true);
  expect(page.url()).toBe('http://127.0.0.1:4173/');
  await expect(page.locator('#screen-a')).toBeHidden();
  await expect(page.locator('#screen-editor')).toBeVisible();
  await loadFontsAndStills(page);

  await expect(page.locator('#screen-editor svg text')).toHaveText(EDITOR_TEXT);
  await expect(page.locator('#plan-name')).toHaveText('Free');
  await expect(page.locator('#token-balance')).toHaveText('10 Tokens');
  const extra = EDITOR_TEXT.filter((value, index, all) => all.indexOf(value) !== index);
  expect(extra).toEqual(['Export']);
  expect(EDITOR_TEXT.filter((value) => value === 'c1382.mp4')).toHaveLength(1);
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

  // The clip rail names the Clip by its file name (PM, 5 Dec 2026).
  await expect(page.locator('#thumbnail-label')).toHaveText('c1382.mp4');
  expect(await page.locator('#screen-editor').getByText('Preview', { exact: true }).count()).toBe(0);

  await expect(page.locator('#marks-rail')).toHaveCount(0);
  await expect(page.locator('#mark-impact-timing')).toHaveCount(0);
  const steps = await page.locator('#step-header .step').evaluateAll((els) => els.map((el) => ({
    checked: el.getAttribute('data-checked'),
    current: el.getAttribute('aria-current'),
  })));
  expect(steps).toEqual([
    { checked: 'false', current: 'step' },
    { checked: 'false', current: 'false' },
    { checked: 'false', current: 'false' },
    { checked: 'false', current: 'false' },
  ]);
  // The tab names the step; the panel does not repeat it (mockup).
  await expect(page.locator('#step-title')).toBeHidden();
  await expect(page.locator('#step-instruction')).toHaveText(STEP1);
  await expect(page.locator('#step-commit')).toBeHidden();
  // Hang Time is on Review & Adjust, not step 1.
  await expect(page.locator('#hang-time-input')).toBeHidden();
  await expect(page.locator('#hang-time-input')).toHaveValue('');

  const fullWindow = await page.locator('#screen-editor rect').evaluateAll((els) => els
    .filter((el) => el.getAttribute('width') === '1280')
    .map((el) => el.getAttribute('rx')));
  expect(fullWindow.every((rx) => rx == null)).toBe(true);

  const lines = await page.locator('#screen-editor line').evaluateAll((els) => els.map((el) => ({
    y1: el.getAttribute('y1'),
    y2: el.getAttribute('y2'),
  })));
  expect(lines.some((line) => line.y1 === '720' || line.y2 === '720')).toBe(false);

  // T-02a: one hidden file input, outside the editor, and the Customer's
  // Clip; the other two are the (hidden) Hang Time and Fade off after fields.
  expect(await page.locator('input').count()).toBe(4);
  expect(await page.locator('form').count()).toBe(0);
  const clipFile = page.locator('#clip-file');
  await expect(clipFile).toHaveAttribute('type', 'file');
  await expect(clipFile).toHaveAttribute('hidden', '');
  // Story 4 (PM, 5 Dec 2026, 3:45 PM ET, ruling 1): several Clips at once.
  expect(await clipFile.getAttribute('multiple')).not.toBeNull();
  expect(await clipFile.evaluate((el) => el.closest('#screen-editor'))).toBeNull();
  expect(await page.locator('video').count()).toBe(1);
  // Frame back, play/pause, frame forward and Export; four tabs. No Sound
  // toggle; Hang Time and Fade off after come with a Traice.
  expect(await page.getByRole('button').count()).toBe(5);
  expect(await page.getByRole('tab').count()).toBe(4);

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
  // The wordmark, the Thumbnail, the step panel and a step not yet
  // reached change nothing.
  await page.locator('#editor-wordmark').click();
  await page.locator('#thumbnail-tile').click();
  await page.locator('#step-instruction').click();
  await page.locator('#step-3').click({ force: true });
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
  const body = storage.text.toLowerCase().replace('10 tokens', '').split('export').join('');
  expect(body).not.toContain('token');
  expect(body).not.toContain('credit');
  expect(body).not.toContain('export');

  await page.reload();
  await expect(page.locator('#screen-a')).toBeVisible();
  await expect(page.locator('#screen-editor')).toHaveCount(0);
  await expect(page.locator('#message-main')).toHaveText('Upload your shot clips to start.');

  await page.getByRole('button', { name: 'UPLOAD' }).focus();
  const enterChooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Enter');
  const entered = await enterChooser;
  // Story 4 (PM, 5 Dec 2026, 3:45 PM ET, ruling 1): several Clips at once.
  expect(entered.isMultiple()).toBe(true);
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
  // Story 4 (PM, 5 Dec 2026, 3:45 PM ET, ruling 1): several Clips at once.
  expect(spaced.isMultiple()).toBe(true);
  await spaced.setFiles('test-clips/c1382.mp4');
  await expect(page.locator('#screen-editor')).toBeVisible();
  expect(filePicker).toBe(true);
  expect(page.url()).toBe('http://127.0.0.1:4173/');
  await expect(page.locator('#screen-editor svg text')).toHaveText(EDITOR_TEXT);
  await expect(page.locator('#token-balance')).toHaveText('10 Tokens');
});
