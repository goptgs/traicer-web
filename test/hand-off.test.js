const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const handOff = require("../src/hand-off");

const readyClip = {
  marks: {
    "Initial Ball Position": { x: 0.25, y: 0.75 },
    "Impact Timing": { frame: 10 },
    "Landing Location": { x: 0.5, y: 0.5 },
  },
  hangTime: { seconds: 2.3, exact: { numerator: 23, denominator: 10 } },
  trackedBallPositions: [
    { frame: 11, x: 0.26, y: 0.7, corrected: false },
    { frame: 12, x: 0.27, y: 0.65, corrected: true },
    { frame: 13, x: 0.28, y: 0.6, corrected: false },
  ],
};

const clipRef = {
  src: "media/clip.mp4",
  frameRate: { numerator: 120000, denominator: 1001 },
  frameCount: 1382,
  pictureSize: { width: 1280, height: 720 },
};

test("U9: handOffRecord returns null until the three marks and the Clip are ready; Hang Time and positions are optional", () => {
  for (const name of ["Initial Ball Position", "Impact Timing", "Landing Location"]) {
    const clip = JSON.parse(JSON.stringify(readyClip));
    clip.marks[name] = null;
    assert.equal(handOff.handOffRecord(clip, clipRef), null, name);
  }
  const before = JSON.parse(JSON.stringify(readyClip));
  before.hangTime = null;
  assert.equal(Object.hasOwn(handOff.handOffRecord(before, clipRef), "Hang Time"), false, "no Hang Time yet: the Flight Modeller estimates it");
  assert.equal(handOff.handOffRecord(readyClip, null), null);
  const two = JSON.parse(JSON.stringify(readyClip));
  two.trackedBallPositions.pop();
  assert.equal(Object.hasOwn(handOff.handOffRecord(two, clipRef), "Tracked Ball Positions"), false, "fewer than three: the Flight Modeller tracks");
  const early = JSON.parse(JSON.stringify(readyClip));
  early.trackedBallPositions[0].frame = 10;
  assert.equal(Object.hasOwn(handOff.handOffRecord(early, clipRef), "Tracked Ball Positions"), false, "a position on the impact frame does not count");

  const record = handOff.handOffRecord(readyClip, clipRef);
  assert.deepEqual(Object.keys(record).sort(), [
    "Clip",
    "Hang Time",
    "Impact Timing",
    "Initial Ball Position",
    "Landing Location",
    "Tracked Ball Positions",
  ]);
  assert.equal(Object.hasOwn(record, "Landing Moment"), false);
  assert.deepEqual(record["Tracked Ball Positions"].map((p) => [p.frame, p.corrected]), [[11, false], [12, true], [13, false]]);
  assert.equal(Object.isFrozen(record["Tracked Ball Positions"][0]), true);
  assert.equal(record["Hang Time"].estimated, false);
});

test("pictureFraction is the identity for 16:9 and crops the other shapes", () => {
  assert.deepEqual(
    handOff.pictureFraction({ x: 0.25, y: 0.75 }, { width: 1920, height: 1080 }),
    { x: 0.25, y: 0.75 }
  );

  const fourByThree = { width: 1440, height: 1080 };
  assert.equal(handOff.pictureFraction({ x: 0.4, y: 0 }, fourByThree).y, 0.125);
  assert.equal(handOff.pictureFraction({ x: 0.4, y: 1 }, fourByThree).y, 0.875);
  assert.ok(Math.abs(handOff.pictureFraction({ x: 0.4, y: 0.5 }, fourByThree).x - 0.4) < 1e-12);

  const tall = handOff.pictureFraction({ x: 0.3, y: 0 }, { width: 1080, height: 1920 });
  const tallBottom = handOff.pictureFraction({ x: 0.3, y: 1 }, { width: 1080, height: 1920 });
  assert.equal(tall.x, 0.3);
  assert.equal(tall.y, 175 / 512);
  assert.equal(tallBottom.y, 337 / 512);
  assert.ok(tall.y > 0 && tallBottom.y < 1);
});

test("sameRecord compares the hand-off, including Hang Time", () => {
  const left = handOff.handOffRecord(readyClip, clipRef);
  const right = handOff.handOffRecord(JSON.parse(JSON.stringify(readyClip)), clipRef);
  assert.equal(handOff.sameRecord(left, right), true);
  const moved = JSON.parse(JSON.stringify(readyClip));
  moved.hangTime = { seconds: 2.4, exact: { numerator: 12, denominator: 5 } };
  const other = handOff.handOffRecord(moved, clipRef);
  assert.equal(handOff.sameRecord(left, other), false);
});

test("deepFreeze freezes every level", () => {
  const record = handOff.handOffRecord(readyClip, clipRef);
  assert.equal(Object.isFrozen(record), true);
  assert.equal(Object.isFrozen(record["Hang Time"]), true);
  assert.equal(Object.isFrozen(record["Hang Time"].exact), true);
  assert.equal(Object.isFrozen(record.Clip), true);
  assert.equal(Object.isFrozen(record.Clip.pictureSize), true);
  record["Impact Timing"].frame = 1;
  assert.equal(record["Impact Timing"].frame, 10);
});

test("hand-off sources do not name a Token or a seconds field on a moment", () => {
  for (const file of ["hand-off.js", "flight-modeller.js"]) {
    const source = fs.readFileSync(path.join(__dirname, "../src", file), "utf8");
    for (const word of ["Token", "Credit", "Export", "Preview", "Batch", "seconds:"]) {
      assert.equal(source.includes(word), false, file + " " + word);
    }
  }
});
