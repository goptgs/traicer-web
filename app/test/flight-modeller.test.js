const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const FlightModeller = require("../src/flight-modeller");

function recordAt(xFraction) {
  return {
    "Initial Ball Position": { x: xFraction, y: 0.5125 },
    "Impact Timing": { frame: 1 },
    "Landing Location": { x: 0.8, y: 0.5 },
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
  let closed = false;
  const api = {
    closed() { return closed; },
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
          // A launched ball climbs as it crosses the picture.
          const cy = 20.5 - (frame - 1) * 4;
          for (let py = 0; py < rh; py += 1) {
            for (let px = 0; px < rw; px += 1) {
              const sx = x0 + px;
              const sy = y0 + py;
              const dx = (sx + 0.5) - cx;
              const dy = (sy + 0.5) - cy;
              const on = dx * dx + dy * dy <= 3.2 * 3.2;
              const index = (py * rw + px) * 4;
              const value = on ? 240 : 30;
              data[index] = value;
              data[index + 1] = value;
              data[index + 2] = value;
              data[index + 3] = 255;
            }
          }
          return { data, width: rw, height: rh };
        },
      });
    },
    close() { closed = true; },
  };
  return api;
}

describe("flight modeller", { concurrency: false }, () => {
test("a hand-off is kept and the track is in picture fractions", async () => {
  const readers = [];
  FlightModeller.configure({
    openReader() {
      const reader = readerFor(0);
      readers.push(reader);
      return Promise.resolve(reader);
    },
  });
  const before = FlightModeller.received.length;
  const frozen = FlightModeller.receive(recordAt(0.2));
  assert.equal(Object.isFrozen(frozen), true);
  assert.equal(FlightModeller.received.length, before + 1);
  assert.equal(FlightModeller.current.status, "tracking");
  const settled = await FlightModeller.whenSettled();
  assert.equal(settled.status, "fitted");
  assert.equal(settled.generation, FlightModeller.current.generation);
  assert.equal(settled.track.pictureSize.width, 100);
  assert.equal(settled.track.pictureSize.height, 40);
  assert.equal(settled.track.seed.x, 20);
  assert.ok(settled.track.points.length >= 1);
  settled.track.points.forEach((point) => {
    assert.ok(point.x > 0 && point.x < 1);
    assert.ok(point.y > 0 && point.y < 1);
  });
  assert.equal(readers[readers.length - 1].closed(), true);
});

test("a newer hand-off abandons the older run", async () => {
  let first;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const opened = [];
  FlightModeller.configure({
    openReader() {
      const reader = readerFor(opened.length === 0 ? 0 : 30);
      opened.push(reader);
      if (opened.length === 1) return gate.then(() => reader);
      return Promise.resolve(reader);
    },
  });
  FlightModeller.receive(recordAt(0.2));
  const generation = FlightModeller.current.generation;
  FlightModeller.receive(recordAt(0.5));
  assert.equal(FlightModeller.current.generation, generation + 1);
  assert.equal(FlightModeller.current.status, "tracking");
  release();
  const settled = await FlightModeller.whenSettled();
  assert.equal(settled.generation, generation + 1);
  assert.equal(settled.status, "fitted");
  assert.ok(Math.abs(settled.track.seed.x - 50) < 0.001);
  assert.equal(opened[0].closed(), true);
  assert.equal(opened[1].closed(), true);
  first = opened[0];
  assert.equal(first.closed(), true);
});
});

describe("flow v2: Tracked Ball Positions and the Hang Time estimate", () => {
  const Fit = require("../src/flight-fit");
  const rate = { numerator: 120000, denominator: 1001 };
  const picture = { width: 1920, height: 1080 };
  const ibp = { x: 501 / 1920, y: 336 / 1080 };
  const sim = Fit.simulate({
    pictureSize: picture, ibp, itFrame: 318, frameRate: rate, seconds: 9,
    launchSpeed: 45, launchAngle: 20, backspin: 6000, sidespin: 300, direction: 0.7,
    cameraHeight: 0.8, cameraPitch: -9.6,
  });
  const groundFrame = Math.round(sim.groundTime * rate.numerator / rate.denominator);
  const ll = sim.points[groundFrame];
  function flowRecord(withHang) {
    const record = {
      "Initial Ball Position": ibp,
      "Impact Timing": { frame: 318 },
      "Tracked Ball Positions": sim.points.slice(1, 41).map((p) => ({ frame: p.frame, x: p.x, y: p.y, corrected: false })),
      "Landing Location": { x: ll.x, y: ll.y },
      Clip: { src: "blob:test", frameRate: rate, frameCount: 2000, pictureSize: picture },
    };
    if (withHang) record["Hang Time"] = { seconds: 3, exact: { numerator: 3, denominator: 1 }, estimated: false };
    return record;
  }

  test("without Hang Time the Flight Fit estimates it, and the record as fitted carries it, marked estimated", async () => {
    const seen = [];
    const off = FlightModeller.onProgress((value) => seen.push(value));
    FlightModeller.receive(flowRecord(false));
    const settled = await FlightModeller.whenSettled();
    off();
    assert.equal(settled.status, "fitted");
    const hang = settled.record["Hang Time"];
    assert.equal(hang.estimated, true);
    assert.ok(hang.seconds >= 0.1 && hang.seconds <= 10);
    assert.ok(Math.abs(hang.seconds - sim.groundTime) <= 1.0, `estimate ${hang.seconds} s, flight ${sim.groundTime.toFixed(2)} s`);
    assert.equal(settled.flightFit.params.hangTime, hang.seconds);
    assert.equal(settled.record["Tracked Ball Positions"].length, 40);
    assert.ok(seen.length >= 3 && seen[seen.length - 1] === 100, JSON.stringify(seen));
    for (let i = 1; i < seen.length; i += 1) assert.ok(seen[i] >= seen[i - 1]);
  });

  test("with the Customer's Hang Time the fit uses it, not an estimate", async () => {
    FlightModeller.receive(flowRecord(true));
    const settled = await FlightModeller.whenSettled();
    assert.equal(settled.status, "fitted");
    assert.equal(settled.flightFit.params.hangTime, 3);
    assert.equal(settled.record["Hang Time"].estimated, false);
  });

  // PM, 5 Dec 2026: the track is the Flight Modeller's own; with too few
  // positions it fits the landing-only flight and never asks for the ball.
  test("fewer than three tracked positions: the landing-only Flight Fit", async () => {
    const blank = {
      read() {
        return Promise.resolve({
          width: 100, height: 40,
          rect(x, y, w, h) {
            const rw = Math.max(1, Math.round(w));
            const rh = Math.max(1, Math.round(h));
            return { data: new Uint8ClampedArray(rw * rh * 4).fill(30), width: rw, height: rh };
          },
        });
      },
      close() {},
    };
    FlightModeller.configure({ openReader: () => Promise.resolve(blank) });
    const record = recordAt(0.2);
    delete record["Hang Time"];
    FlightModeller.receive(record);
    const settled = await FlightModeller.whenSettled();
    assert.equal(settled.status, "fitted");
    assert.ok(settled.flightFit);
    assert.ok(settled.track.points.length < 3);
    assert.equal(settled.record["Hang Time"].estimated, true);
  });
});
