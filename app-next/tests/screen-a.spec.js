const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');

const MAIN = 'Upload your shot clips to start.';
const SUB = "Works best with clips trimmed to one shot.";

test('E1 and C1: Screen A empty state, exact copy, UPLOAD opens the browser\'s own file chooser, no Token', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));

  await page.goto('/');
  await page.evaluate(async () => {
    await document.fonts.load('700 26px Rajdhani');
    await document.fonts.load('700 36px Rajdhani');
    await document.fonts.load('700 18px Rajdhani');
    await document.fonts.load('300 16px Inter');
    await document.fonts.ready;
  });

  const fonts = await page.evaluate(() => ({
    rajdhani: document.fonts.check('700 26px Rajdhani'),
    inter: document.fonts.check('300 16px Inter'),
  }));
  expect(fonts.rajdhani).toBe(true);
  expect(fonts.inter).toBe(true);

  await expect(page.locator('css=svg text')).toHaveText([
    'TrAIcer',
    MAIN,
    SUB,
    'UPLOAD',
  ]);

  await expect(page.locator('#message-sub')).toHaveText(SUB, { useInnerText: false });

  const wordmark = await page.locator('#wordmark').evaluate((el) => ({
    text: el.textContent,
    tag: el.tagName.toLowerCase(),
    role: el.getAttribute('role'),
    tabindex: el.getAttribute('tabindex'),
    href: el.getAttribute('href'),
    inLink: !!el.closest('a'),
    inButton: !!el.closest('button, [role="button"]'),
    spans: [...el.querySelectorAll('tspan')].map((span) => ({
      text: span.textContent,
      fill: span.getAttribute('fill'),
    })),
  }));
  expect(wordmark).toEqual({
    text: 'TrAIcer',
    tag: 'text',
    role: null,
    tabindex: null,
    href: null,
    inLink: false,
    inButton: false,
    spans: [
      { text: 'Tr', fill: '#FFFFFF' },
      { text: 'AI', fill: '#2EE8FF' },
      { text: 'cer', fill: '#FFFFFF' },
    ],
  });

  await expect(page.locator('#wordmark')).toHaveAttribute('x', '36');
  await expect(page.locator('#wordmark')).toHaveAttribute('y', '36');
  await expect(page.locator('#wordmark')).toHaveAttribute('font-family', 'Rajdhani');
  await expect(page.locator('#wordmark')).toHaveAttribute('font-size', '26');
  await expect(page.locator('#wordmark')).toHaveAttribute('font-weight', '700');
  await expect(page.locator('#wordmark')).toHaveAttribute('letter-spacing', '0.04em');

  await expect(page.locator('#message-main')).toHaveAttribute('x', '640');
  await expect(page.locator('#message-main')).toHaveAttribute('y', '396');
  await expect(page.locator('#message-main')).toHaveAttribute('text-anchor', 'middle');
  await expect(page.locator('#message-main')).toHaveAttribute('font-family', 'Rajdhani');
  await expect(page.locator('#message-main')).toHaveAttribute('font-size', '36');
  await expect(page.locator('#message-main')).toHaveAttribute('font-weight', '700');
  await expect(page.locator('#message-main')).toHaveAttribute('fill', '#FFFFFF');
  await expect(page.locator('#message-main')).toHaveAttribute('letter-spacing', '0.2');

  await expect(page.locator('#message-sub')).toHaveAttribute('x', '640');
  await expect(page.locator('#message-sub')).toHaveAttribute('y', '424');
  await expect(page.locator('#message-sub')).toHaveAttribute('text-anchor', 'middle');
  await expect(page.locator('#message-sub')).toHaveAttribute('font-family', 'Inter');
  await expect(page.locator('#message-sub')).toHaveAttribute('font-size', '16');
  await expect(page.locator('#message-sub')).toHaveAttribute('font-weight', '300');
  await expect(page.locator('#message-sub')).toHaveAttribute('fill', '#E8F4FA');

  await expect(page.locator('#upload-label')).toHaveAttribute('x', '640');
  await expect(page.locator('#upload-label')).toHaveAttribute('y', '499');
  await expect(page.locator('#upload-label')).toHaveAttribute('text-anchor', 'middle');
  await expect(page.locator('#upload-label')).toHaveAttribute('font-family', 'Rajdhani');
  await expect(page.locator('#upload-label')).toHaveAttribute('font-size', '18');
  await expect(page.locator('#upload-label')).toHaveAttribute('font-weight', '700');
  await expect(page.locator('#upload-label')).toHaveAttribute('fill', '#0A1A2C');
  await expect(page.locator('#upload-label')).toHaveAttribute('letter-spacing', '0.8');

  const target = page.locator('#hand-in-target');
  await expect(target).toHaveAttribute('x', '120');
  await expect(target).toHaveAttribute('y', '138');
  await expect(target).toHaveAttribute('width', '1040');
  await expect(target).toHaveAttribute('height', '500');
  await expect(target).toHaveAttribute('rx', '16');
  await expect(target).toHaveAttribute('fill', 'rgba(46,232,255,0.04)');
  await expect(target).toHaveAttribute('stroke', '#1AD6F5');
  await expect(target).toHaveAttribute('stroke-width', '1.75');
  await expect(target).toHaveAttribute('stroke-dasharray', '10 9');
  expect(await target.getAttribute('role')).toBeNull();

  const icon = await page.locator('#upload-icon').evaluate((el) => ({
    fill: el.getAttribute('fill'),
    stroke: el.getAttribute('stroke'),
    width: el.getAttribute('stroke-width'),
    cap: el.getAttribute('stroke-linecap'),
    join: el.getAttribute('stroke-linejoin'),
    paths: [...el.querySelectorAll('path')].map((path) => path.getAttribute('d')),
    line: (() => {
      const line = el.querySelector('line');
      return {
        x1: line.getAttribute('x1'),
        y1: line.getAttribute('y1'),
        x2: line.getAttribute('x2'),
        y2: line.getAttribute('y2'),
      };
    })(),
  }));
  expect(icon).toEqual({
    fill: 'none',
    stroke: '#2EE8FF',
    width: '2.25',
    cap: 'round',
    join: 'round',
    paths: [
      'M618,306 L618,318 L662,318 L662,306',
      'M628,290 L640,274 L652,290',
    ],
    line: { x1: '640', y1: '306', x2: '640', y2: '278' },
  });

  await expect(page.locator('#topbar')).toHaveAttribute('width', '1280');
  await expect(page.locator('#topbar')).toHaveAttribute('height', '56');
  await expect(page.locator('#topbar')).toHaveAttribute('fill', '#071526');
  await expect(page.locator('#topbar-rule')).toHaveAttribute('y', '55');
  await expect(page.locator('#topbar-rule')).toHaveAttribute('height', '1');
  await expect(page.locator('#topbar-rule')).toHaveAttribute('fill', '#16344A');
  await expect(page.locator('#night')).toHaveAttribute('fill', '#071526');

  await expect(page.locator('#viewport-rule')).toHaveCount(0);
  const lines = await page.locator('css=svg line').evaluateAll((els) =>
    els.map((el) => ({
      y1: el.getAttribute('y1'),
      y2: el.getAttribute('y2'),
    })),
  );
  expect(lines.some((line) => line.y1 === '720' || line.y2 === '720')).toBe(false);
  expect(lines).toEqual([{ y1: '306', y2: '278' }]);

  expect(await page.locator('css=svg line').count()).toBe(1);
  expect(await page.locator('css=svg text').count()).toBe(4);
  expect(await page.getByRole('button').count()).toBe(1);
  expect(await page.locator('a, form, video, canvas, img, iframe').count()).toBe(0);
  const clipFile = page.locator('#clip-file');
  await expect(clipFile).toHaveCount(1);
  await expect(clipFile).toHaveAttribute('type', 'file');
  await expect(clipFile).toHaveAttribute('hidden', '');
  expect(await clipFile.evaluate((el) => el.closest('#screen-a'))).toBeNull();
  expect(await page.locator('script').count()).toBe(1);

  const scroll = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scroll.scrollHeight).toBeLessThanOrEqual(scroll.clientHeight);
  expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth);

  await page.screenshot({
    path: 'proof/screen-a-1280x800.png',
    fullPage: false,
    animations: 'disabled',
  });
  const png = readFileSync('proof/screen-a-1280x800.png');
  expect(png.readUInt32BE(16)).toBe(1280);
  expect(png.readUInt32BE(20)).toBe(800);

  const urlBefore = page.url();
  const domBefore = await page.locator('#screen-a').innerHTML();
  const storageBefore = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
  }));

  const urlAtWordmark = page.url();
  await page.locator('#wordmark').click();
  expect(page.url()).toBe(urlAtWordmark);
  await expect(page.locator('#message-main')).toHaveText(MAIN);

  const requestCount = requests.length;
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'UPLOAD' }).click();
  const chooser = await chooserPromise;
  // Story 4 (PM, 5 Dec 2026, 3:45 PM ET, ruling 1): several Clips at once.
  expect(chooser.isMultiple()).toBe(true);
  await chooser.setFiles([]);
  await page.waitForTimeout(200);

  expect(page.url()).toBe(urlBefore);
  expect(await page.locator('#screen-a').innerHTML()).toBe(domBefore);
  await expect(page.locator('#screen-a')).toBeVisible();
  await expect(page.locator('#screen-editor')).toHaveCount(0);

  const stillHere = await page.evaluate(() => {
    const before = document.getElementById('screen-a').innerHTML;
    const transfer = new DataTransfer();
    const target = document.getElementById('hand-in-target');
    target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    return document.getElementById('screen-a').innerHTML === before;
  });
  expect(stillHere).toBe(true);

  const storageAfter = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
    text: document.body.textContent,
  }));
  expect(storageBefore).toEqual({ local: [], session: [], cookie: '' });
  expect(storageAfter.local).toEqual([]);
  expect(storageAfter.session).toEqual([]);
  expect(storageAfter.cookie).toBe('');
  expect(storageAfter.text.toLowerCase()).not.toContain('token');
  const opened = requests.slice(requestCount);
  expect(opened.every((url) =>
    url === 'http://127.0.0.1:4173/media/s3_editor_jim_thumbnail.jpg'
    || url === 'http://127.0.0.1:4173/media/s3_editor_jim_clip_still_880x495.jpg'
  )).toBe(true);
  expect(requests.every((url) => url.startsWith('http://127.0.0.1:4173/'))).toBe(true);
});
