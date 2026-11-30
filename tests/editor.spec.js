const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');

const EDITOR_TEXT = [
  'TrAIcer',
  'Thumbnail',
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

test('S3-Editor and C1: UPLOAD shows the editor, no picker, no Token', async ({ page }) => {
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

  await page.getByRole('button', { name: 'UPLOAD' }).click();
  expect(filePicker).toBe(false);
  expect(page.url()).toBe('http://127.0.0.1:4173/');
  await expect(page.locator('#screen-a')).toBeHidden();
  await expect(page.locator('#screen-editor')).toBeVisible();
  await loadFontsAndStills(page);

  await expect(page.locator('#screen-editor svg text')).toHaveText(EDITOR_TEXT);
  const extra = EDITOR_TEXT.filter((value, index, all) => all.indexOf(value) !== index);
  expect(extra).toEqual(['Not marked yet', 'Not marked yet', 'Not marked yet']);
  expect(EDITOR_TEXT.filter((value) => value === 'Thumbnail')).toHaveLength(1);
  for (const word of ['Preview', 'Token', 'Credit', 'Export', 'Traice', 'Metadata', 'Style', 'UPLOAD']) {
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

  expect(await page.locator('input, form, video').count()).toBe(0);
  expect(await page.getByRole('button').count()).toBe(0);

  await page.screenshot({
    path: 'proof/editor-1280x800.png',
    fullPage: false,
    animations: 'disabled',
  });
  const png = readFileSync('proof/editor-1280x800.png');
  expect(png.readUInt32BE(16)).toBe(1280);
  expect(png.readUInt32BE(20)).toBe(800);
  const row = spawnSync('python3', ['-c', `
from PIL import Image
im = Image.open("proof/editor-1280x800.png").convert("RGB")
colors = {im.getpixel((x, 720)) for x in range(0, 1280, 1)}
print(sorted(colors))
assert colors == {(7, 21, 38)}
`], { encoding: 'utf8' });
  expect(row.status, row.stderr).toBe(0);

  const domBefore = await page.locator('#screen-editor').innerHTML();
  const urlBefore = page.url();
  const requestCount = requests.length;
  await page.locator('#editor-wordmark').click();
  for (const mark of [
    '#mark-initial-ball-position',
    '#mark-impact-timing',
    '#mark-landing-moment',
    '#mark-landing-location',
  ]) {
    await page.locator(`${mark} circle`).click({ position: { x: 1, y: 6.5 } });
    await page.locator(`${mark} text`).nth(0).click();
    await page.locator(`${mark} text`).nth(1).click();
  }
  for (const target of [
    '#timeline-play',
    '#timeline-playhead',
    '#timeline-track',
    '#thumbnail-tile',
    '#hang-time-title',
  ]) {
    await page.locator(target).click();
  }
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
  expect(storage.text.toLowerCase()).not.toContain('token');
  expect(storage.text.toLowerCase()).not.toContain('credit');
  expect(storage.text.toLowerCase()).not.toContain('export');

  await page.reload();
  await expect(page.locator('#screen-a')).toBeVisible();
  await expect(page.locator('#screen-editor')).toHaveCount(0);
  await expect(page.locator('#message-main')).toHaveText('Load up your shot clip(s) to start traicing');

  await page.getByRole('button', { name: 'UPLOAD' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#screen-editor')).toBeVisible();
  expect(filePicker).toBe(false);
  expect(page.url()).toBe('http://127.0.0.1:4173/');

  await page.reload();
  await page.getByRole('button', { name: 'UPLOAD' }).focus();
  await page.keyboard.press(' ');
  await expect(page.locator('#screen-editor')).toBeVisible();
  expect(filePicker).toBe(false);
  expect(page.url()).toBe('http://127.0.0.1:4173/');
  await expect(page.locator('#screen-editor svg text')).toHaveText(EDITOR_TEXT);
});
