const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const FlightFitModel = require("../src/flight-fit");
const FlightModeller = require("../src/flight-modeller");

const PICTURE = { width: 1280, height: 720 };

function truthCentre(frame) {
  const t = Math.max(0, (frame - 31) / 60);
  return {
    x: 480 + 120 * t - 8 * t * t,
    y: 520 - 300 * t + 75 * t * t,
  };
}

function ballArcFit(points) {
  return FlightFitModel.fit({
    ibp: { x: 480 / 1280, y: 520 / 720 },
    ll: { x: 768 / 1280, y: 295 / 720 },
    itFrame: 31,
    lmFrame: 211,
    frameRate: { numerator: 60, denominator: 1 },
    pictureSize: PICTURE,
    track: { points },
  });
}

function minY(fit) {
  let min = Infinity;
  fit.points.forEach((point) => {
    if (point.y < min) min = point.y;
  });
  return min;
}

function risesThenFalls(points) {
  if (points.length < 3) return false;
  let minIndex = 0;
  let index;
  for (index = 1; index < points.length; index += 1) {
    if (points[index].y < points[minIndex].y) minIndex = index;
  }
  if (minIndex <= 0 || minIndex >= points.length - 1) return false;
  for (index = 1; index <= minIndex; index += 1) {
    if (!(points[index].y < points[index - 1].y)) return false;
  }
  for (index = minIndex + 1; index < points.length; index += 1) {
    if (!(points[index].y > points[index - 1].y)) return false;
  }
  return true;
}

function monotoneX(points) {
  const span = points[points.length - 1].x - points[0].x;
  const dir = span === 0 ? 0 : (span > 0 ? 1 : -1);
  let index;
  for (index = 1; index < points.length; index += 1) {
    const step = points[index].x - points[index - 1].x;
    if (dir === 0) {
      if (Math.abs(step) > 1e-9) return false;
    } else if (step * dir < -1e-9) return false;
  }
  return true;
}

function finiteFit(fit) {
  if (!Number.isFinite(fit.params.k)) return false;
  if (!Number.isFinite(fit.params.c)) return false;
  if (!Number.isFinite(fit.params.A)) return false;
  if (!Number.isFinite(fit.params.A0)) return false;
  if (!Number.isFinite(fit.params.rmsPx)) return false;
  return fit.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
}

function lcg(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function randomHand(rand) {
  const itFrame = 1 + Math.floor(rand() * 30);
  const span = 24 + Math.floor(rand() * 160);
  const rates = [
    { numerator: 60, denominator: 1 },
    { numerator: 30, denominator: 1 },
    { numerator: 120000, denominator: 1001 },
  ];
  return {
    ibp: { x: 0.08 + rand() * 0.84, y: 0.08 + rand() * 0.84 },
    ll: { x: 0.08 + rand() * 0.84, y: 0.08 + rand() * 0.84 },
    itFrame,
    lmFrame: itFrame + span,
    frameRate: rates[Math.floor(rand() * rates.length)],
    pictureSize: PICTURE,
  };
}

function shortTrack(hand, rand) {
  const span = hand.lmFrame - hand.itFrame;
  const count = 3 + Math.floor(rand() * 4);
  const points = [];
  const seen = new Set();
  let index;
  for (index = 1; index <= count; index += 1) {
    const frame = hand.itFrame + Math.max(1, Math.round(span * index / (count + 4)));
    if (frame <= hand.itFrame || frame >= hand.lmFrame || seen.has(frame)) continue;
    seen.add(frame);
    const s = (frame - hand.itFrame) / span;
    const x = hand.ibp.x + (hand.ll.x - hand.ibp.x) * s + (rand() - 0.5) * 0.01;
    const y = hand.ibp.y + (hand.ll.y - hand.ibp.y) * s - 0.12 * s * (1 - s) + (rand() - 0.5) * 0.01;
    points.push({
      frame,
      x: Math.min(0.98, Math.max(0.02, x)),
      y: Math.min(0.98, Math.max(0.02, y)),
    });
  }
  return points;
}

function recordAt(xFraction, llx, lly) {
  return {
    "Initial Ball Position": { x: xFraction, y: 0.5 },
    "Impact Timing": { frame: 1 },
    "Landing Moment": { frame: 4 },
    "Landing Location": { x: llx, y: lly },
    "Hang Time": { seconds: 0.05, exact: { numerator: 1, denominator: 20 } },
    Clip: {
      src: "blob:test",
      frameRate: { numerator: 60, denominator: 1 },
      frameCount: 8,
      pictureSize: { width: 100, height: 40 },
    },
  };
}

function readerFor(shift) {
  return {
    read(frame) {
      return Promise.resolve({
        frame,
        width: 100,
        height: 40,
        rect(x, y, w, h) {
          const x0 = Math.max(0, Math.floor(x));
          const y0 = Math.max(0, Math.floor(y));
          const x1 = Math.min(100, Math.ceil(x + w));
          const y1 = Math.min(40, Math.ceil(y + h));
          const rw = Math.max(0, x1 - x0);
          const rh = Math.max(0, y1 - y0);
          const data = new Uint8ClampedArray(rw * rh * 4);
          const cx = 20 + shift + (frame - 1) * 4;
          const cy = 20;
          for (let py = 0; py < rh; py += 1) {
            for (let px = 0; px < rw; px += 1) {
              const sx = x0 + px;
              const sy = y0 + py;
              const dx = (sx + 0.5) - cx;
              const dy = (sy + 0.5) - cy;
              const on = dx * dx + dy * dy <= 3.2 * 3.2;
              const offset = (py * rw + px) * 4;
              const value = on ? 240 : 30;
              data[offset] = value;
              data[offset + 1] = value;
              data[offset + 2] = value;
              data[offset + 3] = 255;
            }
          }
          return { data, width: rw, height: rh };
        },
      });
    },
    close() {},
  };
}

describe("flight fit", { concurrency: false }, () => {
  test("the ball-arc flight fits inside 2 px RMS and ends on the Landing Location", () => {
    const points = [];
    let frame;
    for (frame = 32; frame <= 121; frame += 1) {
      const centre = truthCentre(frame);
      points.push({ frame, x: centre.x / 1280, y: centre.y / 720 });
    }
    const fit = ballArcFit(points);
    const ibp = { x: 480 / 1280, y: 520 / 720 };
    const ll = { x: 768 / 1280, y: 295 / 720 };
    assert.equal(fit.points.length, 211 - 31 + 1);
    assert.equal(fit.points[0].frame, 31);
    assert.equal(fit.points[0].x, ibp.x);
    assert.equal(fit.points[0].y, ibp.y);
    const last = fit.points[fit.points.length - 1];
    assert.equal(last.frame, 211);
    assert.equal(last.x, ll.x);
    assert.equal(last.y, ll.y);
    assert.equal(Object.isFrozen(fit), true);
    assert.ok(fit.params.rmsPx <= 2, "rms " + fit.params.rmsPx);
    let max = 0;
    points.forEach((sample) => {
      const fitted = fit.points[sample.frame - 31];
      const dx = fitted.x * 1280 - sample.x * 1280;
      const dy = fitted.y * 720 - sample.y * 720;
      const error = Math.hypot(dx, dy);
      if (error > max) max = error;
      assert.ok(error <= 4, "frame " + sample.frame + " off by " + error);
    });
    assert.ok(max <= 4);
    assert.ok(risesThenFalls(fit.points));
    assert.equal(fit.params.trackPointsUsed, points.length);
  });

  test("screen x stays monotone and screen y has one interior minimum", () => {
    const rand = lcg(6062);
    let n;
    for (n = 0; n < 200; n += 1) {
      const hand = randomHand(rand);
      const tracks = [[], shortTrack(hand, rand)];
      tracks.forEach((points, which) => {
        const fit = FlightFitModel.fit(Object.assign({ track: { points } }, hand));
        const label = "case " + n + " track " + which + " k " + fit.params.k + " c " + fit.params.c;
        assert.equal(finiteFit(fit), true, label);
        assert.equal(monotoneX(fit.points), true, label);
        assert.equal(risesThenFalls(fit.points), true, label);
        assert.equal(fit.points[0].x, hand.ibp.x, label);
        assert.equal(fit.points[0].y, hand.ibp.y, label);
        assert.equal(fit.points[fit.points.length - 1].x, hand.ll.x, label);
        assert.equal(fit.points[fit.points.length - 1].y, hand.ll.y, label);
        assert.ok(fit.params.apexFrame > hand.itFrame && fit.params.apexFrame < hand.lmFrame, label);
      });
    }
  });

  test("a longer Hang Time lifts the arc, and an empty track uses the hand-off alone", () => {
    function hangFit(lmFrame) {
      return FlightFitModel.fit({
        ibp: { x: 480 / 1280, y: 520 / 720 },
        ll: { x: 700 / 1280, y: 400 / 720 },
        itFrame: 31,
        lmFrame,
        frameRate: { numerator: 60, denominator: 1 },
        pictureSize: PICTURE,
        track: { points: [] },
      });
    }
    const one = hangFit(31 + 60);
    const two = hangFit(31 + 120);
    const three = hangFit(31 + 180);
    assert.ok(minY(two) < minY(one));
    assert.ok(minY(three) < minY(two));
    [one, two, three].forEach((fit) => {
      assert.equal(fit.params.trackPointsUsed, 0);
      assert.equal(fit.params.k, 0.8);
      assert.equal(fit.params.c, 0.6);
      assert.equal(fit.points[0].x, 480 / 1280);
      assert.equal(fit.points[0].y, 520 / 720);
      assert.equal(fit.points[fit.points.length - 1].x, 700 / 1280);
      assert.equal(fit.points[fit.points.length - 1].y, 400 / 720);
      assert.equal(risesThenFalls(fit.points), true);
      assert.equal(finiteFit(fit), true);
    });
  });

  test("a newer Flight Fit replaces the earlier one and a stale run does not emit", async () => {
    const seen = [];
    const unsubscribe = FlightModeller.onFlightFit((flightFit, gen) => {
      const last = flightFit.points[flightFit.points.length - 1];
      seen.push({ gen, x: last.x, y: last.y });
    });
    FlightModeller.configure({
      openReader() {
        return Promise.resolve(readerFor(0));
      },
    });
    const base = FlightModeller.current.generation;
    FlightModeller.receive(recordAt(0.2, 0.8, 0.5));
    const first = await FlightModeller.whenSettled();
    FlightModeller.receive(recordAt(0.2, 0.7, 0.44));
    const second = await FlightModeller.whenSettled();
    assert.equal(first.generation, base + 1);
    assert.equal(second.generation, base + 2);
    assert.equal(second.status, "fitted");
    const secondLast = second.flightFit.points[second.flightFit.points.length - 1];
    assert.equal(secondLast.x, 0.7);
    assert.equal(secondLast.y, 0.44);
    assert.equal(FlightModeller.current.flightFit, second.flightFit);
    assert.deepEqual(seen.map((item) => item.gen), [base + 1, base + 2]);

    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    let opened = 0;
    FlightModeller.configure({
      openReader() {
        opened += 1;
        const reader = readerFor(opened === 1 ? 0 : 12);
        if (opened === 1) return gate.then(() => reader);
        return Promise.resolve(reader);
      },
    });
    const beforeStale = seen.length;
    FlightModeller.receive(recordAt(0.25, 0.55, 0.4));
    const staleGen = FlightModeller.current.generation;
    FlightModeller.receive(recordAt(0.25, 0.62, 0.36));
    const liveGen = FlightModeller.current.generation;
    const live = await FlightModeller.whenSettled();
    assert.equal(live.generation, liveGen);
    assert.equal(live.flightFit.points[live.flightFit.points.length - 1].x, 0.62);
    assert.equal(live.flightFit.points[live.flightFit.points.length - 1].y, 0.36);
    assert.equal(FlightModeller.current.flightFit, live.flightFit);
    release();
    await new Promise((resolve) => setTimeout(resolve, 40));
    const after = seen.slice(beforeStale);
    assert.deepEqual(after.map((item) => item.gen), [liveGen]);
    assert.equal(after.some((item) => item.gen === staleGen), false);
    unsubscribe();
  });
});
