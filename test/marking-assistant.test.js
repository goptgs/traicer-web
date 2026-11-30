const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const marking = require("../src/marking-assistant");

const {
  createClip,
  markImpactTiming,
  markLandingMoment,
  markInitialBallPosition,
  markLandingLocation,
  clearImpactTiming,
  clearLandingMoment,
} = marking;

function clipAt120() {
  return createClip({ frameRate: { numerator: 120, denominator: 1 } });
}

function tenths(clip) {
  return clip.hangTime === null ? null : marking.tenthsShown(clip.hangTime);
}

test("S3-H3: both marks set gives Hang Time from those two only, recorded on that Clip", () => {
  const video = { label: "same bytes" };
  const clip = createClip({ frameRate: { numerator: 120, denominator: 1 } }, video);
  markImpactTiming(clip, 100);
  markLandingMoment(clip, 130);
  // 30 frames at 120 fps = 30/120 = 0.25 s, kept unrounded. The shown number is half-up to 0.3 s.
  assert.equal(tenths(clip), 3);
  assert.equal(clip.hangTime.seconds, 0.25);
  assert.deepEqual(clip.hangTime.exact, { numerator: 1, denominator: 4 });
  assert.equal(clip.video, video);

  markInitialBallPosition(clip, { x: 10, y: 20 });
  markLandingLocation(clip, { x: 30, y: 40 });
  assert.equal(tenths(clip), 3);
  markInitialBallPosition(clip, { x: 1, y: 1 });
  markLandingLocation(clip, { x: 400, y: 200 });
  assert.equal(tenths(clip), 3);
  assert.deepEqual(clip.marks["Initial Ball Position"], { x: 1, y: 1 });
  assert.deepEqual(clip.marks["Landing Location"], { x: 400, y: 200 });
  assert.deepEqual(video, { label: "same bytes" });
});

test("U8: only Impact Timing, only Landing Moment, or neither gives no Hang Time", () => {
  const neither = clipAt120();
  assert.equal(neither.hangTime, null);

  const impactOnly = clipAt120();
  markImpactTiming(impactOnly, 12);
  assert.equal(impactOnly.hangTime, null);

  const landingOnly = clipAt120();
  markLandingMoment(landingOnly, 40);
  assert.equal(landingOnly.hangTime, null);
});

test("S3-Marking rule: Frames from Frame 1, and Frame 0 or a non-integer Frame is rejected", () => {
  const clip = clipAt120();
  markImpactTiming(clip, 1);
  assert.equal(clip.marks["Impact Timing"].frame, 1);
  assert.throws(() => markImpactTiming(clip, 0), /Frame 1/);
  assert.throws(() => markLandingMoment(clip, 1.5), /Frame 1/);
  assert.throws(() => markLandingMoment(clip, -4), /Frame 1/);
  assert.throws(() => markImpactTiming(clip, 2.5), /Frame 1/);
  assert.equal(clip.marks["Impact Timing"].frame, 1);
  assert.equal(clip.hangTime, null);
});

test("S3-Marking rule: equal frames give no Hang Time", () => {
  const clip = clipAt120();
  markImpactTiming(clip, 48);
  markLandingMoment(clip, 48);
  assert.equal(clip.hangTime, null);
});

test("S3-Marking rule: Landing Moment before Impact Timing gives no Hang Time", () => {
  const clip = clipAt120();
  markImpactTiming(clip, 80);
  markLandingMoment(clip, 20);
  assert.equal(clip.hangTime, null);
  assert.equal(clip.marks["Impact Timing"].frame, 80);
  assert.equal(clip.marks["Landing Moment"].frame, 20);
});

test("S3-Marking rule: moving either mark works Hang Time out again", () => {
  const clip = clipAt120();
  markImpactTiming(clip, 10);
  markLandingMoment(clip, 40);
  // 30 frames, 0.25 s, half-up to 0.3 s.
  assert.equal(tenths(clip), 3);
  markLandingMoment(clip, 16);
  // 6 frames, 0.05 s, half-up to 0.1 s.
  assert.equal(tenths(clip), 1);
  markImpactTiming(clip, 14);
  // 2 frames at 120 fps = 2/120 s, nearer to 0.0 s than to 0.1 s.
  assert.equal(tenths(clip), 0);
  assert.notEqual(clip.hangTime, null);
});

test("S3-Marking rule: clearing either mark gives none, and re-marking gives it again", () => {
  const clip = clipAt120();
  markImpactTiming(clip, 10);
  markLandingMoment(clip, 40);
  assert.equal(tenths(clip), 3);
  clearLandingMoment(clip);
  assert.equal(clip.hangTime, null);
  assert.equal(clip.marks["Landing Moment"], null);
  markLandingMoment(clip, 40);
  assert.equal(tenths(clip), 3);
  clearImpactTiming(clip);
  assert.equal(clip.hangTime, null);
  markImpactTiming(clip, 10);
  assert.equal(tenths(clip), 3);
});

test("S3-Marking rule: rounding, half-up at .x5 and down just below a boundary", () => {
  // 120 fps. time = frames / 120.
  // 30/120 = 0.25 exactly. Halfway between 0.2 and 0.3. Half-up → 0.3.
  // 6/120 = 0.05 exactly. Halfway between 0.0 and 0.1. Half-up → 0.1.
  // 29/120 = 0.24166... Just below 0.25, nearer to 0.2 → 0.2.
  // 5/120 = 0.04166... Just below 0.05, nearer to 0.0 → 0.0.
  const thirty = clipAt120();
  markImpactTiming(thirty, 1);
  markLandingMoment(thirty, 31);
  assert.equal(tenths(thirty), 3);

  const six = clipAt120();
  markImpactTiming(six, 1);
  markLandingMoment(six, 7);
  assert.equal(tenths(six), 1);

  const justBelowQuarter = clipAt120();
  markImpactTiming(justBelowQuarter, 1);
  markLandingMoment(justBelowQuarter, 30);
  assert.equal(tenths(justBelowQuarter), 2);

  const justBelowTwentieth = clipAt120();
  markImpactTiming(justBelowTwentieth, 1);
  markLandingMoment(justBelowTwentieth, 6);
  assert.equal(tenths(justBelowTwentieth), 0);
  assert.notEqual(justBelowTwentieth.hangTime, null);
});

test("S3-Marking rule: 119.88 fps checked against the exact rational", () => {
  // fps = 120000/1001.
  // time for D frames = D * 1001 / 120000 seconds.
  // unrounded tenths = D * 1001 / 12000.
  //
  // D = 120: 120 * 1001 / 12000 = 120120 / 12000 = 10.01.
  // 1,201,200 = 10 * 120000 + 1200, and 2 * 1200 < 120000, so the tenth stays 10.
  // Hang Time = 1.0 s.
  //
  // D = 5999: 5999 * 1001 / 12000 = 6,004,999 / 12000 = 500.41658...
  // Nearer to 500 than to 501, so 50.0 s. This is just below the half at 500.5.
  //
  // D = 6000: 6000 * 1001 / 12000 = 6,006,000 / 12000 = 500.5 exactly.
  // Half-up gives 501 tenths = 50.1 s.
  const rate = { frameRate: { numerator: 120000, denominator: 1001 } };

  const oneSecond = createClip(rate);
  markImpactTiming(oneSecond, 1);
  markLandingMoment(oneSecond, 121);
  assert.equal(tenths(oneSecond), 10);
  assert.equal(oneSecond.hangTime.seconds, 1.001);
  assert.deepEqual(oneSecond.hangTime.exact, { numerator: 1001, denominator: 1000 });

  const justBelow = createClip(rate);
  markImpactTiming(justBelow, 1);
  markLandingMoment(justBelow, 6000);
  assert.equal(tenths(justBelow), 500);

  const exactHalf = createClip(rate);
  markImpactTiming(exactHalf, 1);
  markLandingMoment(exactHalf, 6001);
  assert.equal(tenths(exactHalf), 501);
  assert.equal(exactHalf.hangTime.seconds, 50.05);
  assert.deepEqual(exactHalf.hangTime.exact, { numerator: 1001, denominator: 20 });
});

test("S3-Marking rule: a long gap above 10 s is not capped", () => {
  // 1500 frames at 120 fps = 1500/120 = 12.5 s exactly, already on a tenth.
  const clip = clipAt120();
  markImpactTiming(clip, 1);
  markLandingMoment(clip, 1501);
  assert.equal(tenths(clip), 125);
  assert.equal(clip.hangTime.seconds, 12.5);
  assert.deepEqual(clip.hangTime.exact, { numerator: 25, denominator: 2 });
});

test("S3-Marking rule: no 0.1 s step snapping beyond the final rounding", () => {
  // 17/120 = 0.14166... nearer to 0.1 than to 0.2 → 0.1
  // 18/120 = 0.15 exactly, half-up → 0.2
  // 13/120 = 0.10833... nearer to 0.1 → 0.1
  // The result is only that one rounding. 0.10833 is not stepped on to 0.2,
  // and 12.5 s above is left on 12.5 rather than moved to another step.
  const seventeen = clipAt120();
  markImpactTiming(seventeen, 1);
  markLandingMoment(seventeen, 18);
  assert.equal(tenths(seventeen), 1);

  const eighteen = clipAt120();
  markImpactTiming(eighteen, 1);
  markLandingMoment(eighteen, 19);
  assert.equal(tenths(eighteen), 2);

  const thirteen = clipAt120();
  markImpactTiming(thirteen, 1);
  markLandingMoment(thirteen, 14);
  assert.equal(tenths(thirteen), 1);
});

test("S3-Marking rule: frame times are used when a rate is not given", () => {
  // Frame 1 at 0, Frame 2 at 30/120 = 0.25 s. One frame apart in the list,
  // but the supplied times are a quarter-second apart, so half-up gives 0.3 s.
  // A one-frame gap at 120 fps would have been 1/120 s and rounded to 0.0 s.
  const clip = createClip({
    frameTimes: [
      { numerator: 0, denominator: 1 },
      { numerator: 30, denominator: 120 },
    ],
  });
  markImpactTiming(clip, 1);
  markLandingMoment(clip, 2);
  assert.equal(tenths(clip), 3);
  assert.throws(() => markLandingMoment(clip, 3), /frame times/);
});

test("S3-Marking rule, PM 2:50 PM ET: the stored Hang Time is unrounded; only the shown number is rounded", () => {
  const clip = clipAt120();
  markImpactTiming(clip, 1);
  markLandingMoment(clip, 3);
  assert.equal(clip.hangTime.seconds, 1 / 60);
  assert.deepEqual(clip.hangTime.exact, { numerator: 1, denominator: 60 });
  assert.equal(marking.tenthsShown(clip.hangTime), 0);
  assert.equal(Object.hasOwn(clip.hangTime, "tenths"), false);
  assert.throws(() => marking.tenthsShown(null));
});

test("C1: the module has no Token concept", () => {
  const source = fs.readFileSync(path.join(__dirname, "../src/marking-assistant.js"), "utf8");
  for (const word of ["Token", "Credit", "Export", "Traice", "Metadata", "Preview", "Batch"]) {
    assert.equal(source.includes(word), false, word);
  }
  const clip = clipAt120();
  markImpactTiming(clip, 1);
  markLandingMoment(clip, 31);
  assert.equal(Object.hasOwn(clip, "hangTime"), true);
  assert.equal(JSON.stringify(clip).includes("Token"), false);
});
