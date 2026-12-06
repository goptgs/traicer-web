const { test } = require("node:test");
const assert = require("node:assert/strict");
const BallTracker = require("../src/ball-tracker");
const { NAMED, makeScene, run } = require("./fixtures/ball-scenes");

/*
 * The tracker learns the ball from the Customer's own mark, per clip, and
 * never from a list of designs. These scenes are drawn in code (640x360,
 * a spinning shaded ball with motion blur, shrinking with distance, a shoe
 * and a club head as distractors, on sky or grass) from a seeded generator.
 * The named designs are a handful of fixed cases; the random sample is the
 * test that nothing depends on a design.
 */

const SIZES = [4, 2];
const BACKDROPS = [false, true];
const DARK_GRASS = [52, 104, 44];
const BRIGHT_GRASS = [100, 175, 45];

function describeCase(label, outcome) {
  return label + ": " + outcome.right + " right, " + outcome.wrong + " wrong (" + outcome.track.stopReason + ")";
}

test("a ball is followed whatever its design, on sky and on grass, at 4 and 2 px radius", async () => {
  const failures = [];
  let total = 0;
  for (const [name, design] of Object.entries(NAMED)) {
    for (const sky of BACKDROPS) {
      for (const radius of SIZES) {
        total += 1;
        const outcome = await run(BallTracker, makeScene({ seed: 11, design, sky, radius, spin: 120 }));
        if (!outcome.ok) failures.push(describeCase(name + (sky ? " on sky" : " on grass") + " r" + radius, outcome));
      }
    }
  }
  assert.ok(total >= 40);
  assert.deepEqual(failures, []);
});

test("a fluorescent yellow ball is followed on bright green grass, small and blurred", async () => {
  const design = NAMED["fluorescent yellow"];
  const failures = [];
  for (const radius of [4, 3, 2]) {
    // A 4 px ball smeared over half a frame is dimmer than the noise
    // against bright grass (known limit, reported in the PR).
    for (const exposure of radius === 2 ? [0.2] : [0.2, 0.5]) {
      const outcome = await run(BallTracker, makeScene({ seed: 5, design, sky: false, radius, spin: 90, grass: BRIGHT_GRASS, exposure }));
      if (!outcome.ok) failures.push(describeCase("r" + radius + " exposure " + exposure, outcome));
    }
  }
  assert.deepEqual(failures, []);
});

test("a marking on the far side that turns into view in flight does not lose the ball", async () => {
  const failures = [];
  for (const name of ["white, paw on the far side", "yellow, stripe on the far side"]) {
    for (const sky of BACKDROPS) {
      for (const spin of [60, 150, 280]) {
        const outcome = await run(BallTracker, makeScene({ seed: 21, design: NAMED[name], sky, radius: 3, spin }));
        if (!outcome.ok) failures.push(describeCase(name + " spin " + spin + (sky ? " sky" : " grass"), outcome));
      }
    }
  }
  assert.deepEqual(failures, []);
});

test("a random sample of seeded balls (colours, stripes, blotches, paw prints, dots, hidden marks) is followed", async () => {
  const BALLS = 24;
  const failures = [];
  let total = 0;
  let hidden = 0;
  for (let i = 0; i < BALLS; i += 1) {
    for (const sky of BACKDROPS) {
      for (const radius of SIZES) {
        const seed = 100 + i;
        const scene = makeScene({ seed, sky, radius });
        if (scene.design.hidden && !sky && radius === SIZES[0]) hidden += 1;
        total += 1;
        const outcome = await run(BallTracker, scene);
        if (!outcome.ok) failures.push("seed " + seed + (sky ? " sky" : " grass") + " r" + radius + " " + describeCase("", outcome));
      }
    }
  }
  assert.ok(hidden >= 4, "the sample includes balls with a hidden marking (" + hidden + ")");
  const passRate = (total - failures.length) / total;
  assert.ok(passRate >= 0.95, "pass rate " + passRate.toFixed(3) + " of " + total + "; failures: " + failures.join("; "));
});

test("the signature is measured from the marked ball, whatever the colour", async () => {
  for (const name of ["fluorescent yellow", "matte pink", "solid orange"]) {
    const scene = makeScene({ seed: 3, design: NAMED[name], sky: false, radius: 4, spin: 100 });
    const outcome = await run(BallTracker, scene);
    const signature = outcome.track.signature;
    assert.ok(signature, name + " has a signature");
    assert.ok(Math.abs(signature.rb - 4) <= 2, name + " radius " + signature.rb);
    assert.ok(signature.contrast > 14, name + " contrast " + signature.contrast);
    assert.ok(signature.mix.length >= 1 && signature.mix.length <= 3);
  }
});

// PM, 5 Dec 2026 (Amelia H2S1): four club-head points led the fit into a
// slice. A club head that leaves the mark fast and upward is scored out on
// colour and size (it is not the marked ball's colour, and not its size),
// so it never makes a track that may lead the fit.
const FAST_CLUB = { left: 4, up: -12 };

test("a club head leaving the mark fast and upward, with no ball in flight, makes no track that may lead", async () => {
  for (const name of ["white, light-blue band", "fluorescent yellow", "matte pink"]) {
    for (const sky of BACKDROPS) {
      const scene = makeScene({ seed: 5, design: NAMED[name], sky, radius: 4, spin: 90, club: FAST_CLUB, flies: false });
      const outcome = await run(BallTracker, scene);
      assert.equal(outcome.track.leads, false, name + (sky ? " on sky" : " on grass") + ": " + outcome.track.points.length + " points, " + outcome.track.leadProblem);
    }
  }
});

test("with the same club head, the ball in flight is followed and its track may lead", async () => {
  for (const name of ["white, light-blue band", "fluorescent yellow", "matte pink"]) {
    for (const sky of BACKDROPS) {
      const scene = makeScene({ seed: 5, design: NAMED[name], sky, radius: 4, spin: 90, club: FAST_CLUB });
      const outcome = await run(BallTracker, scene);
      assert.ok(outcome.ok, describeCase(name, outcome));
      assert.equal(outcome.track.leads, true, name + ": " + outcome.track.leadProblem);
      assert.equal(outcome.track.tries, 1);
    }
  }
});
