const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const FlightFitModel = require("../src/flight-fit");
const FlightModeller = require("../src/flight-modeller");

const AMELIA = {
  ibp: { x: 501 / 1920, y: 336 / 1080 },
  ll: { x: 623 / 1920, y: 294 / 1080 },
  itFrame: 346,
  hang: 2.3,
  frameRate: { numerator: 120000, denominator: 1001 },
  pictureSize: { width: 1920, height: 1080 },
  frameCount: 1382,
  track: { points: [] },
};

function worldApex(fit) {
  let best = fit.params.profile[1];
  fit.params.profile.forEach((row) => {
    if (row.t > 0 && row.t < fit.params.hangTime && row.worldY > best.worldY) best = row;
  });
  return best;
}

function screenPeak(fit) {
  let best = fit.params.profile[1];
  fit.params.profile.forEach((row) => {
    if (row.t > 0 && row.t < fit.params.hangTime && row.y < best.y) best = row;
  });
  return best;
}

function recordAt(xFraction, llx, lly) {
  return {
    "Initial Ball Position": { x: xFraction, y: 0.5 },
    "Impact Timing": { frame: 1 },
    "Landing Location": { x: llx, y: lly },
    "Hang Time": { seconds: 0.5, exact: { numerator: 1, denominator: 2 } },
    Clip: {
      src: "blob:test",
      frameRate: { numerator: 60, denominator: 1 },
      frameCount: 40,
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

describe("physics flight", () => {
  test("a reference flight peaks late, descends steeper than it launched, and shrinks down the line", () => {
    const shot = FlightFitModel.referenceFlight();
    assert.equal(shot.lateApex, true);
    assert.ok(shot.apexTime > shot.hang * 0.5);
    assert.equal(shot.steeperDescent, true);
    assert.ok(shot.landingAngle > shot.launchAngle);
    assert.equal(shot.perspectiveShrink, true);
    assert.ok(shot.depthEnd > shot.depthStart);
    assert.ok(shot.pixelPerMetreEnd < shot.pixelPerMetreStart);
  });

  test("the Amelia marks start at the ball, land on the mark, peak after mid-hang, and shrink", () => {
    const fit = FlightFitModel.fit(AMELIA);
    assert.equal(fit.points[0].frame, 346);
    assert.equal(fit.points[0].x, AMELIA.ibp.x);
    assert.equal(fit.points[0].y, AMELIA.ibp.y);
    const last = fit.points[fit.points.length - 1];
    assert.equal(last.frame, 622);
    assert.equal(fit.params.landingFrame, 622);
    assert.equal(last.x, AMELIA.ll.x);
    assert.equal(last.y, AMELIA.ll.y);
    const apex = worldApex(fit);
    assert.ok(apex.t > 2.3 * 0.5, "apex at " + apex.t);
    assert.equal(fit.params.lateApex, true);
    assert.ok(fit.params.landingAngle > 0);
    assert.ok(fit.params.profile[fit.params.profile.length - 1].worldY < apex.worldY);
    assert.equal(fit.params.perspectiveShrink, true);
    assert.ok(fit.params.profile[fit.params.profile.length - 1].depth > fit.params.profile[0].depth);
    const peak = screenPeak(fit);
    assert.ok(peak.y < fit.params.profile[0].y);
    assert.ok(peak.y < fit.params.profile[fit.params.profile.length - 1].y);
    assert.ok(fit.params.landingErrorPx < 8);
    assert.equal(fit.params.trackPointsUsed, 0);
    assert.equal(Object.isFrozen(fit), true);
  });

  test("a stray early point is dropped before the flight is fitted", () => {
    const points = [{ frame: 32, x: 0.92, y: 0.08 }];
    let frame;
    for (frame = 33; frame <= 70; frame += 1) {
      const step = frame - 33;
      points.push({
        frame,
        x: 0.3 + step * 0.004,
        y: 0.62 - step * 0.003,
      });
    }
    const fit = FlightFitModel.fit({
      ibp: { x: 0.28, y: 0.66 },
      ll: { x: 0.55, y: 0.4 },
      itFrame: 31,
      hang: 2,
      frameRate: { numerator: 60, denominator: 1 },
      pictureSize: { width: 1280, height: 720 },
      frameCount: 200,
      track: { points },
    });
    assert.ok(fit.params.outliersDropped >= 1);
    assert.ok(fit.params.outlierFrames.indexOf(32) >= 0);
    assert.equal(fit.params.trackPointsUsed, points.length - fit.params.outliersDropped);
    assert.equal(fit.points[0].x, 0.28);
    assert.equal(fit.points[fit.points.length - 1].x, 0.55);
  });

  test("an empty track still fits from Initial Ball Position, Landing Location and Hang Time", () => {
    const fit = FlightFitModel.fit({
      ibp: { x: 0.2, y: 0.7 },
      ll: { x: 0.45, y: 0.42 },
      itFrame: 10,
      hang: 1.6,
      frameRate: { numerator: 60, denominator: 1 },
      pictureSize: { width: 1280, height: 720 },
      frameCount: 200,
      track: { points: [] },
    });
    assert.equal(fit.params.trackedCount, 0);
    assert.equal(fit.params.trackPointsUsed, 0);
    assert.equal(fit.points[0].frame, 10);
    assert.equal(fit.points[0].x, 0.2);
    assert.equal(fit.points[fit.points.length - 1].y, 0.42);
    assert.equal(fit.params.perspectiveShrink, true);
    assert.ok(Number.isFinite(fit.params.launchSpeed));
    assert.ok(Number.isFinite(fit.params.camera.ballDepth));
  });
});

describe("flight modeller hand-off", { concurrency: false }, () => {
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
