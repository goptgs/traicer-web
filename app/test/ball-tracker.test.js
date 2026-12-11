const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const BallTracker = require("../src/ball-tracker");

function noiseAt(frame, x, y) {
  let n = Math.imul(frame + 1, 374761393) ^ Math.imul(x + 1, 668265263) ^ Math.imul(y + 1, 1449542717);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = (n ^ (n >>> 16)) >>> 0;
  return (n % 17) - 8;
}

function clampByte(value) {
  return Math.max(0, Math.min(255, value));
}

function arcCentre(frame) {
  const t = Math.max(0, (frame - 31) / 60);
  return {
    x: 480 + 120 * t - 8 * t * t,
    y: 520 - 300 * t + 75 * t * t,
  };
}

function paintArc(frame, x, y, visibleUntil) {
  const n = noiseAt(frame, x, y);
  let r = 47 + n;
  let g = 93 + n;
  let b = 42 + n;
  if (x >= 420 && x < 460 && y >= 420 && y < 490) {
    r = 255;
    g = 255;
    b = 255;
  }
  if (frame >= 19 && frame <= 41) {
    const clubX = 300 + (frame - 19) * 14;
    if (x >= clubX && x < clubX + 60 && y >= 512 && y < 526) {
      r = 0x20;
      g = 0x20;
      b = 0x20;
    }
  }
  if (frame >= 1 && frame <= visibleUntil) {
    const centre = arcCentre(frame);
    const dx = (x + 0.5) - centre.x;
    const dy = (y + 0.5) - centre.y;
    if (dx * dx + dy * dy <= 4.6 * 4.6) {
      r = 235;
      g = 235;
      b = 235;
    }
  }
  return [clampByte(r), clampByte(g), clampByte(b)];
}

function frameImage(frame, width, height, colorAt) {
  return {
    frame,
    width,
    height,
    rect(x, y, w, h) {
      const x0 = Math.max(0, Math.floor(x));
      const y0 = Math.max(0, Math.floor(y));
      const x1 = Math.min(width, Math.ceil(x + w));
      const y1 = Math.min(height, Math.ceil(y + h));
      const rw = Math.max(0, x1 - x0);
      const rh = Math.max(0, y1 - y0);
      const data = new Uint8ClampedArray(rw * rh * 4);
      for (let py = 0; py < rh; py += 1) {
        for (let px = 0; px < rw; px += 1) {
          const rgb = colorAt(frame, x0 + px, y0 + py);
          const index = (py * rw + px) * 4;
          data[index] = rgb[0];
          data[index + 1] = rgb[1];
          data[index + 2] = rgb[2];
          data[index + 3] = 255;
        }
      }
      return { data, width: rw, height: rh };
    },
  };
}

function arcRead(visibleUntil) {
  return function read(frame) {
    return Promise.resolve(frameImage(frame, 1280, 720, (f, x, y) => paintArc(f, x, y, visibleUntil)));
  };
}

test("the ball is followed from the seed until it leaves the picture", async () => {
  const track = await BallTracker.track({
    seed: { x: 480, y: 520 },
    startFrame: 31,
    endFrame: 211,
    pictureSize: { width: 1280, height: 720 },
    read: arcRead(121),
  });
  assert.equal(track.stopReason, "not-visible");
  assert.equal(track.lastFrame, 121);
  assert.equal(Object.isFrozen(track), true);
  const byFrame = new Map(track.points.map((point) => [point.frame, point]));
  for (let frame = 32; frame <= 121; frame += 1) {
    const point = byFrame.get(frame);
    assert.ok(point, "missing frame " + frame);
    const centre = arcCentre(frame);
    const error = Math.hypot(point.x - centre.x, point.y - centre.y);
    assert.ok(error <= 1.5, "frame " + frame + " off by " + error.toFixed(3));
  }
  assert.equal(track.points.some((point) => point.frame > 121), false);
  assert.equal(track.points.some((point) => point.frame <= 31), false);
  for (let index = 1; index < track.points.length; index += 1) {
    assert.ok(track.points[index].frame > track.points[index - 1].frame);
  }
});

test("a ball that stays visible through the landing frame stops there", async () => {
  const track = await BallTracker.track({
    seed: { x: 480, y: 520 },
    startFrame: 31,
    endFrame: 50,
    pictureSize: { width: 1280, height: 720 },
    read: arcRead(400),
  });
  assert.equal(track.stopReason, "hang-time");
  assert.equal(track.lastFrame, 50);
  assert.equal(track.points.length, 19);
  track.points.forEach((point) => {
    const centre = arcCentre(point.frame);
    assert.ok(Math.hypot(point.x - centre.x, point.y - centre.y) <= 1.5);
  });
});

test("a marked yellow ball is followed by its signature until it is gone", async () => {
  const width = 640;
  const height = 360;
  const start = 12;
  const gone = 28;
  const ballAt = (f) => ({ x: 220 + 3 * (f - start), y: 250 - 8 * (f - start) + 0.35 * (f - start) * (f - start) });
  const read = (frame) => Promise.resolve(frameImage(frame, width, height, (f, x, y) => {
    const n = noiseAt(f, x, y);
    let v = [48 + n, 100 + n, 42 + n];
    const ball = f <= start ? { x: 220, y: 250 } : ballAt(f);
    if (f < gone && Math.hypot(x + 0.5 - ball.x, y + 0.5 - ball.y) <= 4.4) v = [222, 230, 40];
    return v.map(clampByte);
  }));
  const track = await BallTracker.track({
    seed: { x: 220, y: 250 },
    startFrame: start,
    endFrame: 40,
    pictureSize: { width, height },
    read,
  });
  assert.ok(track.signature, "signature from the marked ball");
  assert.ok(track.points.length >= 8, "points " + track.points.length);
  track.points.forEach((point) => {
    const truth = ballAt(point.frame);
    assert.ok(point.frame < gone, "tracked after the ball was gone");
    assert.ok(Math.hypot(point.x - truth.x, point.y - truth.y) <= 3, "frame " + point.frame);
  });
});

test("a ball that is gone right after Impact Timing leaves an empty track", async () => {
  const track = await BallTracker.track({
    seed: { x: 480, y: 520 },
    startFrame: 31,
    endFrame: 80,
    pictureSize: { width: 1280, height: 720 },
    read: arcRead(31),
  });
  assert.deepEqual(track.points, []);
  assert.equal(track.stopReason, "not-visible");
});

test("a ball that leaves the right edge stops as left-picture", async () => {
  const width = 200;
  const height = 800;
  const centres = {
    1: 20,
    2: 40,
    3: 70,
    4: 130,
    5: 190,
  };
  function centreX(frame) {
    return Object.prototype.hasOwnProperty.call(centres, frame) ? centres[frame] : null;
  }
  const read = (frame) => Promise.resolve(frameImage(frame, width, height, (f, x, y) => {
    const n = noiseAt(f, x, y);
    let r = 40 + n;
    let g = 90 + n;
    let b = 40 + n;
    const cx = centreX(f);
    if (cx !== null) {
      const dx = (x + 0.5) - cx;
      // A launched ball climbs as well as crosses (PM, 5 Dec 2026).
      const dy = (y + 0.5) - (400 - 14 * (f - 1));
      if (dx * dx + dy * dy <= 4.6 * 4.6) {
        r = 235;
        g = 235;
        b = 235;
      }
    }
    return [clampByte(r), clampByte(g), clampByte(b)];
  }));
  const track = await BallTracker.track({
    seed: { x: 20, y: 400 },
    startFrame: 1,
    endFrame: 30,
    pictureSize: { width, height },
    read,
  });
  assert.equal(track.stopReason, "left-picture");
  assert.ok(track.lastFrame < 30);
  assert.ok(track.points.length >= 1);
});

test("the tracker source stays free of the browser and of Math.random", () => {
  const source = fs.readFileSync(path.join(__dirname, "../src/ball-tracker.js"), "utf8");
  for (const word of ["document", "fetch", "localStorage", "Math.random"]) {
    assert.equal(source.includes(word), false, word);
  }
  assert.equal(Object.isFrozen(BallTracker.DEFAULTS), true);
});

// Amelia H2S2 (4 Dec 2026): just after impact the club head, bigger and as
// white as the ball, moves up and to the left beside it, slower than the
// ball. The track must stay on the ball.
test("a white club head beside the ball at launch is not followed", async () => {
  const width = 640;
  const height = 480;
  const ballAt = (f) => ({ x: 300 + 0.4 * (f - 10), y: 400 - 30 * (f - 10) + 1.2 * (f - 10) * (f - 10) });
  const clubAt = (f) => ({ x: 300 - 9 * (f - 10), y: 404 - 10 * (f - 10) });
  const read = (frame) => Promise.resolve(frameImage(frame, width, height, (f, x, y) => {
    const n = noiseAt(f, x, y);
    let v = [60 + n, 110 + n, 50 + n];
    const club = f >= 10 && f <= 30 ? clubAt(f) : null;
    if (club && Math.abs(x + 0.5 - club.x) <= 9 && Math.abs(y + 0.5 - club.y) <= 4) v = [230, 230, 230];
    const ball = f <= 10 ? { x: 300, y: 400 } : ballAt(f);
    const dx = x + 0.5 - ball.x;
    const dy = y + 0.5 - ball.y;
    if (dx * dx + dy * dy <= 4 * 4) v = [240, 240, 240];
    return v.map(clampByte);
  }));
  const track = await BallTracker.track({ seed: { x: 300, y: 400 }, startFrame: 10, endFrame: 22, pictureSize: { width, height }, read });
  assert.ok(track.points.length >= 8, "points " + track.points.length);
  track.points.forEach((point) => {
    const truth = ballAt(point.frame);
    assert.ok(Math.hypot(point.x - truth.x, point.y - truth.y) <= 3, "frame " + point.frame + " at " + point.x.toFixed(1) + "," + point.y.toFixed(1));
  });
});

// Jim's Everglades H1S2 (PM, 5 Dec 2026): the ball is hit straight away from
// the camera and climbs 0.08 of the picture height in the first frame. The
// Ball at Impact mark is on the ball in the air. The old launch window
// stopped short of the ball, took a glint beside the mark, and the follow
// phase then walked down onto a white shoe: 14 positions going down the
// picture, which the Flight Fit threw out.
test("a ball that climbs fast from the mark is tracked up, not onto a shoe below it", async () => {
  const width = 1280;
  const height = 720;
  const start = 10;
  const rises = [0, 58, 100, 132, 158, 178, 194, 207, 218, 227, 235, 242, 248, 253, 257, 261];
  const ballAt = (f) => ({ x: 640 + 4 * (f - start), y: 476 - rises[Math.min(f - start, rises.length - 1)] });
  const read = (frame) => Promise.resolve(frameImage(frame, width, height, (f, x, y) => {
    const n = noiseAt(f, x, y);
    let v = y < 230 ? [90 + n, 150 + n, 230 + n] : [45 + n, 95 + n, 40 + n];
    // A white shoe left of and below the mark, sliding down the picture.
    const shoeY = 492 + 9 * Math.max(0, f - start);
    if (f >= start && Math.abs(x + 0.5 - 604) <= 8 && Math.abs(y + 0.5 - shoeY) <= 3.5) v = [236, 232, 226];
    // A glint on the grass beside the mark in the first frame after.
    if (f === start + 1 && Math.hypot(x + 0.5 - 684, y + 0.5 - 474) <= 4.4) v = [238, 238, 238];
    const ball = f >= start ? ballAt(f) : { x: 640, y: 476 };
    if (Math.hypot(x + 0.5 - ball.x, y + 0.5 - ball.y) <= 4.6) v = [240, 240, 240];
    return v.map(clampByte);
  }));
  const track = await BallTracker.track({ seed: { x: 640, y: 476 }, startFrame: start, endFrame: 24, pictureSize: { width, height }, read });
  assert.ok(track.points.length >= 12, "points " + track.points.length);
  assert.equal(track.points[0].frame, start + 1);
  track.points.forEach((point) => {
    const truth = ballAt(point.frame);
    assert.ok(point.y < 476, "frame " + point.frame + " is not above the mark: " + point.y.toFixed(1));
    assert.ok(Math.hypot(point.x - truth.x, point.y - truth.y) <= 3, "frame " + point.frame + " at " + point.x.toFixed(1) + "," + point.y.toFixed(1));
  });
  // Never down the picture while it climbs.
  for (let index = 1; index < track.points.length; index += 1) {
    assert.ok(track.points[index].y <= track.points[index - 1].y + 1, "frame " + track.points[index].frame + " moved down");
  }
});

test("a launch blob beside the mark, or below it, is not the ball", async () => {
  const width = 640;
  const height = 480;
  const read = (frame) => Promise.resolve(frameImage(frame, width, height, (f, x, y) => {
    const n = noiseAt(f, x, y);
    let v = [45 + n, 95 + n, 40 + n];
    if (f === 5 && Math.hypot(x + 0.5 - 340, y + 0.5 - 300) <= 4.6) v = [240, 240, 240];
    if (f === 6 && Math.hypot(x + 0.5 - 300, y + 0.5 - 330) <= 4.6) v = [240, 240, 240];
    if (f <= 4 && Math.hypot(x + 0.5 - 300, y + 0.5 - 300) <= 4.6) v = [240, 240, 240];
    return v.map(clampByte);
  }));
  const track = await BallTracker.track({ seed: { x: 300, y: 300 }, startFrame: 4, endFrame: 12, pictureSize: { width, height }, read });
  assert.deepEqual(track.points, []);
  assert.equal(track.stopReason, "not-visible");
});
