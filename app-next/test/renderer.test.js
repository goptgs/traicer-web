const { test } = require("node:test");
const assert = require("node:assert/strict");
const MarkingHandOff = require("../src/hand-off");
const Renderer = require("../src/renderer");

function roundTrip(point, pictureSize) {
  const picture = MarkingHandOff.pictureFraction(point, pictureSize);
  const app = Renderer.pictureToApp(picture, pictureSize);
  return {
    x: (app.x - 152) / 768,
    y: (app.y - 88) / 432,
  };
}

test("pictureToApp(pictureFraction(p)) round-trips for 16:9 and 9:16", () => {
  const sizes = [
    { width: 1280, height: 720 },
    { width: 1920, height: 1080 },
    { width: 1080, height: 1920 },
    { width: 720, height: 1280 },
  ];
  const samples = [
    { x: 0, y: 0 },
    { x: 0.5, y: 0.5 },
    { x: 1, y: 1 },
    { x: 0.2, y: 0.8 },
    { x: 0.73, y: 0.41 },
  ];
  sizes.forEach((size) => {
    samples.forEach((point) => {
      const back = roundTrip(point, size);
      const label = size.width + "x" + size.height;
      assert.ok(Math.abs(back.x - point.x) < 1e-9, label + " x");
      assert.ok(Math.abs(back.y - point.y) < 1e-9, label + " y");
    });
  });
});

function fitBetween(it, landingFrame) {
  const points = [];
  let frame;
  for (frame = it; frame <= landingFrame; frame += 1) {
    points.push({ frame: frame, x: frame / 1000, y: 0.25 });
  }
  return { startFrame: it, endFrame: landingFrame, points: points };
}

test("pointsUpTo is empty before Impact Timing and stays whole after the landing frame", () => {
  const it = 31;
  const landingFrame = 211;
  const fit = fitBetween(it, landingFrame);
  assert.deepEqual(Renderer.pointsUpTo(fit, it - 1), []);
  const atImpact = Renderer.pointsUpTo(fit, it);
  assert.equal(atImpact.length, 1);
  assert.equal(atImpact[0].frame, it);
  const atLanding = Renderer.pointsUpTo(fit, landingFrame);
  assert.equal(atLanding.length, landingFrame - it + 1);
  assert.equal(atLanding[0].frame, it);
  assert.equal(atLanding[atLanding.length - 1].frame, landingFrame);
  const atEnd = Renderer.pointsUpTo(fit, 240);
  assert.equal(atEnd.length, landingFrame - it + 1);
  assert.equal(atEnd[atEnd.length - 1].frame, landingFrame);
  const mid = Renderer.pointsUpTo(fit, 121);
  assert.equal(mid.length, 91);
  let index;
  for (index = 1; index < mid.length; index += 1) {
    assert.ok(mid[index].frame > mid[index - 1].frame);
  }
  assert.equal(Renderer.EXAMPLE_TOKENS, 10);
});

// Fade off after (PM, 5 Dec 2026): the Traice stays whole for fadeAfter
// seconds after the landing frame, then fades over FADE_SECONDS.
test("fadeOpacity holds for Fade off after, then fades to nothing", () => {
  const fit = { endFrame: 100, frameRate: { numerator: 30, denominator: 1 } };
  assert.equal(Renderer.FADE_AFTER_DEFAULT, 1);
  assert.equal(Renderer.FADE_AFTER_MAX, 3);
  assert.equal(Renderer.fadeOpacity(fit, 90, 1), 1);
  assert.equal(Renderer.fadeOpacity(fit, 130, 1), 1);
  const mid = Renderer.fadeOpacity(fit, 130 + Math.round(30 * Renderer.FADE_SECONDS / 2), 1);
  assert.ok(mid > 0 && mid < 1);
  assert.equal(Renderer.fadeOpacity(fit, 130 + 30 * Renderer.FADE_SECONDS, 1), 0);
  assert.equal(Renderer.fadeOpacity(fit, 101, 0) < 1, true);
  assert.equal(Renderer.fadeOpacity(fit, 190, 3), 1);
  assert.equal(Renderer.fadeOpacity(fit, 300, 3), 0);
});
