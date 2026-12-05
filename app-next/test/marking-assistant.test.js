const { test } = require("node:test");
const assert = require("node:assert/strict");
const marking = require("../src/marking-assistant");

const {
  createClip,
  markImpactTiming,
  markInitialBallPosition,
  markLandingLocation,
  clearImpactTiming,
  setHangTime,
  clearHangTime,
} = marking;

function clipAt120() {
  return createClip({ frameRate: { numerator: 120000, denominator: 1001 } });
}

test("Hang Time starts empty and is not worked out from the marks", () => {
  const clip = clipAt120();
  assert.equal(clip.hangTime, null);
  assert.equal(Object.hasOwn(clip.marks, "Landing Moment"), false);
  markImpactTiming(clip, 346);
  markInitialBallPosition(clip, { x: 0.2, y: 0.3 });
  markLandingLocation(clip, { x: 0.4, y: 0.2 });
  assert.equal(clip.hangTime, null);
});

test("Hang Time steps by 0.1 s and stays inside 0.1 s to 10 s", () => {
  const clip = clipAt120();
  setHangTime(clip, 2.34);
  assert.equal(clip.hangTime.seconds, 2.3);
  assert.deepEqual(clip.hangTime.exact, { numerator: 23, denominator: 10 });
  assert.equal(marking.tenthsShown(clip.hangTime), 23);

  setHangTime(clip, 0.04);
  assert.equal(clip.hangTime.seconds, 0.1);
  setHangTime(clip, 10.4);
  assert.equal(clip.hangTime.seconds, 10);
  assert.deepEqual(clip.hangTime.exact, { numerator: 10, denominator: 1 });

  const before = clip.hangTime.seconds;
  markLandingLocation(clip, { x: 9, y: 9 });
  markInitialBallPosition(clip, { x: 1, y: 1 });
  markImpactTiming(clip, 10);
  assert.equal(clip.hangTime.seconds, before);

  clearHangTime(clip);
  assert.equal(clip.hangTime, null);
  setHangTime(clip, null);
  assert.equal(clip.hangTime, null);
});

test("Landing Location does not change Hang Time", () => {
  const clip = clipAt120();
  setHangTime(clip, 2.3);
  markLandingLocation(clip, { x: 0.1, y: 0.2 });
  markLandingLocation(clip, { x: 0.8, y: 0.9 });
  assert.equal(clip.hangTime.seconds, 2.3);
  assert.deepEqual(clip.hangTime.exact, { numerator: 23, denominator: 10 });
});

test("Impact Timing still rejects a frame that is not on the Clip", () => {
  const clip = createClip({
    frameTimes: [
      { numerator: 0, denominator: 1 },
      { numerator: 1, denominator: 60 },
    ],
  });
  markImpactTiming(clip, 1);
  assert.throws(() => markImpactTiming(clip, 3), /frame times/);
  assert.throws(() => markImpactTiming(clip, 1.5), /Frame 1/);
  clearImpactTiming(clip);
  assert.equal(clip.marks["Impact Timing"], null);
  assert.equal(clip.hangTime, null);
});

test("tenthsShown throws when Hang Time is empty", () => {
  assert.throws(() => marking.tenthsShown(null), /no Hang Time/);
});

test("Tracked Ball Positions are kept on the Clip, one per frame, a correction replaces that frame", () => {
  const clip = clipAt120();
  assert.deepEqual(clip.trackedBallPositions, []);
  marking.markImpactTiming(clip, 318);
  marking.setTrackedBallPosition(clip, 321, { x: 0.3, y: 0.3 }, false);
  marking.setTrackedBallPosition(clip, 319, { x: 0.26, y: 0.31 }, false);
  marking.setTrackedBallPosition(clip, 321, { x: 0.31, y: 0.29 }, true);
  assert.deepEqual(marking.trackedBallPositions(clip), [
    { frame: 319, x: 0.26, y: 0.31, corrected: false },
    { frame: 321, x: 0.31, y: 0.29, corrected: true },
  ]);
  assert.throws(() => marking.setTrackedBallPosition(clip, 318, { x: 0.1, y: 0.1 }, true));
  assert.throws(() => marking.setTrackedBallPosition(clip, 330, { x: NaN, y: 0.1 }, true));
  marking.clearTrackedBallPositions(clip);
  assert.deepEqual(clip.trackedBallPositions, []);
});

test("the flow step is kept with the Clip and starts on step 1, none checked", () => {
  const clip = clipAt120();
  assert.equal(clip.flow.step, 1);
  assert.deepEqual(clip.flow.checked, [false, false, false, false]);
  assert.equal(clip.hangEstimated, false);
  const other = clipAt120();
  clip.flow.step = 3;
  assert.equal(other.flow.step, 1);
});
