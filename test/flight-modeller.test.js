const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const FlightModeller = require("../src/flight-modeller");

function recordAt(xFraction) {
  return {
    "Initial Ball Position": { x: xFraction, y: 0.5 },
    "Impact Timing": { frame: 1 },
    "Landing Moment": { frame: 4 },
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
          const cy = 20;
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
  assert.equal(settled.status, "tracked");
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
  assert.equal(settled.status, "tracked");
  assert.ok(Math.abs(settled.track.seed.x - 50) < 0.001);
  assert.equal(opened[0].closed(), true);
  assert.equal(opened[1].closed(), true);
  first = opened[0];
  assert.equal(first.closed(), true);
});
});
