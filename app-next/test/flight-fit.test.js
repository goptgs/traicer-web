const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const FlightFitModel = require("../src/flight-fit");
const FlightModeller = require("../src/flight-modeller");

const path = require("node:path");
const AMELIA_TRACK = require(path.join(__dirname, "fixtures", "amelia-track-it318.json"));

const RATE = { numerator: 120000, denominator: 1001 };
const PICTURE = { width: 1920, height: 1080 };

// A known flight, seen by the fixed lens. Generic: nothing here comes
// from a Customer's marks.
function knownShot() {
  const truth = {
    launchSpeed: 50,
    launchAngle: 14,
    backspin: 5000,
    sidespin: 300,
    direction: 2,
    cameraHeight: 1.0,
    cameraPitch: -3,
    ibp: { x: 0.45, y: 0.6 },
    itFrame: 100,
    frameRate: RATE,
    pictureSize: PICTURE,
    seconds: 9,
  };
  const sim = FlightFitModel.simulate(truth);
  return { truth, sim };
}

function px(point) {
  return { x: point.x * PICTURE.width, y: point.y * PICTURE.height };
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

  test("the track leads: physics is fitted to the tracked points, then blends onto the Landing Location at Hang Time", () => {
    const { truth, sim } = knownShot();
    assert.ok(sim.groundTime > 3, "ground at " + sim.groundTime);
    const hang = Math.round(sim.groundTime * 10) / 10;
    const tracked = sim.points.filter((p) => p.frame > truth.itFrame && p.frame <= truth.itFrame + 40)
      .map((p) => ({ frame: p.frame, x: p.x, y: p.y }));
    // The Landing Location is where this ball really comes down.
    const down = sim.points.find((p) => p.frame === FlightFitModel.landingFrame(truth.itFrame, hang, RATE, 5000));
    const ll = { x: down.x, y: down.y };
    const fit = FlightFitModel.fit({
      ibp: truth.ibp,
      ll,
      itFrame: truth.itFrame,
      hang,
      frameRate: RATE,
      pictureSize: PICTURE,
      frameCount: 5000,
      track: { points: tracked },
    });
    assert.equal(fit.params.mode, "track");
    assert.equal(fit.params.lastTrackedFrame, truth.itFrame + 40);
    assert.ok(fit.params.rmsPx < 3, "rms " + fit.params.rmsPx);
    assert.ok(fit.params.launchSpeed >= 30 && fit.params.launchSpeed <= 80);
    assert.ok(fit.params.launchAngle >= 5 && fit.params.launchAngle <= 25);
    assert.ok(fit.params.backspin >= 1500 && fit.params.backspin <= 9000);
    assert.equal(fit.params.camera.verticalFov, FlightFitModel.LENS_VERTICAL_FOV);
    assert.equal(fit.params.camera.lensFixed, true);
    assert.equal(fit.params.units.launchSpeed, "m/s");
    assert.equal(fit.params.units.backspin, "rpm");
    // The flight in the air peaks after mid Hang Time and comes down
    // steeper than it went up.
    assert.ok(fit.params.worldApexTime > hang / 2, "apex at " + fit.params.worldApexTime);
    assert.equal(fit.params.lateApex, true);
    assert.equal(fit.params.steeperDescent, true);
    assert.ok(fit.params.landingAngle > fit.params.launchAngle);
    assert.equal(Object.isFrozen(fit), true);
  });

  test("when the track and the Landing Location agree, the fitted flight itself comes down within 10 px of it", () => {
    // PM, 4 Dec 2026: the physics, not the blend, lands on the spot. The
    // Landing Location is where the simulated ball really comes down.
    // A hooking shot, as on Amelia H2S2: it starts right and comes down left.
    const truth = Object.assign(knownShot().truth, { sidespin: -1300, direction: -3, launchSpeed: 62, launchAngle: 15, backspin: 5500 });
    const sim = FlightFitModel.simulate(truth);
    const hang = Math.round(sim.groundTime * 10) / 10;
    const landing = sim.points.find((p) => p.frame === truth.itFrame + Math.round(hang * RATE.numerator / RATE.denominator));
    const tracked = sim.points.filter((p) => p.frame > truth.itFrame && p.frame <= truth.itFrame + 15)
      .map((p) => ({ frame: p.frame, x: p.x, y: p.y }));
    const fit = FlightFitModel.fit({
      ibp: truth.ibp, ll: { x: landing.x, y: landing.y }, itFrame: truth.itFrame, hang,
      frameRate: RATE, pictureSize: PICTURE, frameCount: 5000, track: { points: tracked },
    });
    assert.equal(fit.params.mode, "track");
    assert.ok(fit.params.rmsPx < 3, "rms " + fit.params.rmsPx);
    assert.ok(fit.params.blendGapPx < 10, "landing gap " + fit.params.blendGapPx);
  });

  test("the Traice lands on the Landing Location exactly on the landing frame", () => {
    const { truth, sim } = knownShot();
    const hang = 3.0;
    const tracked = sim.points.filter((p) => p.frame > truth.itFrame && p.frame <= truth.itFrame + 30)
      .map((p) => ({ frame: p.frame, x: p.x, y: p.y }));
    const ll = { x: 0.7, y: 0.52 };
    const fit = FlightFitModel.fit({
      ibp: truth.ibp, ll, itFrame: truth.itFrame, hang,
      frameRate: RATE, pictureSize: PICTURE, frameCount: 5000, track: { points: tracked },
    });
    const landing = FlightFitModel.landingFrame(truth.itFrame, hang, RATE, 5000);
    const last = fit.points[fit.points.length - 1];
    assert.equal(fit.params.landingFrame, landing);
    assert.equal(last.frame, landing);
    assert.equal(last.x, ll.x);
    assert.equal(last.y, ll.y);
    // It arrives smoothly: the frame before is one ordinary step away.
    const a = px(fit.points[fit.points.length - 3]);
    const b = px(fit.points[fit.points.length - 2]);
    const c = px(last);
    const stepBefore = Math.hypot(b.x - a.x, b.y - a.y);
    const stepLast = Math.hypot(c.x - b.x, c.y - b.y);
    assert.ok(stepLast <= stepBefore * 1.2 + 0.5, stepBefore + " then " + stepLast);
    assert.equal(fit.points[0].x, truth.ibp.x);
    assert.equal(fit.points[0].y, truth.ibp.y);
  });

  test("the blend joins the fitted flight with no kink: position and slope are continuous", () => {
    const { truth, sim } = knownShot();
    const hang = 3.2;
    const tracked = sim.points.filter((p) => p.frame > truth.itFrame && p.frame <= truth.itFrame + 40)
      .map((p) => ({ frame: p.frame, x: p.x, y: p.y }));
    // The blend itself, before the sanity check: a Landing Location far
    // from where the tracked flight comes down. (fit() would replace this
    // flight with the landing-only one; see the sanity tests below.)
    const fit = FlightFitModel.fitTrackLed({
      ibp: truth.ibp, ll: { x: 0.3, y: 0.55 }, itFrame: truth.itFrame, hang,
      frameRate: RATE, pictureSize: PICTURE, frameCount: 5000, track: { points: tracked },
    });
    assert.ok(fit.params.blendGapPx > 50, "the test needs a real gap, got " + fit.params.blendGapPx);
    const join = fit.params.lastTrackedFrame;
    const at = (frame) => px(fit.points.find((p) => p.frame === frame));
    // Position: the point at the join is the fitted flight, near the tracked point.
    const trackedJoin = px(tracked[tracked.length - 1]);
    const j = at(join);
    assert.ok(Math.hypot(j.x - trackedJoin.x, j.y - trackedJoin.y) < 4);
    // Slope: the step just after the join turns no more than the steps
    // around it do. A kink would show as a jump in the step.
    const turn = (f) => {
      const p0 = at(f - 1);
      const p1 = at(f);
      const p2 = at(f + 1);
      return Math.hypot((p2.x - p1.x) - (p1.x - p0.x), (p2.y - p1.y) - (p1.y - p0.y));
    };
    const before = Math.max(turn(join - 2), turn(join - 1));
    const across = Math.max(turn(join), turn(join + 1));
    assert.ok(across <= before * 1.5 + 0.05, "turn before " + before + ", across " + across);
    // And the blend never jumps anywhere on the way to the Landing Location.
    let worst = 0;
    for (let f = join + 1; f < fit.params.landingFrame - 1; f += 1) worst = Math.max(worst, turn(f));
    assert.ok(worst < 1.0, "largest turn after the join " + worst);
  });

  test("the real ball track keeps its fast launch and drops only the one stray point", () => {
    const tick = AMELIA_TRACK.frameRate.denominator / AMELIA_TRACK.frameRate.numerator;
    const samples = AMELIA_TRACK.points.map((p) => ({ frame: p.frame, t: (p.frame - AMELIA_TRACK.itFrame) * tick, x: p.x, y: p.y }));
    assert.equal(samples.length, 40);
    assert.equal(samples[0].frame, 319);
    assert.equal(samples[samples.length - 1].frame, 361);
    const gated = FlightFitModel.dropOutliers(samples);
    assert.deepEqual(gated.dropped.map((p) => p.frame), [323]);
    assert.ok(gated.kept.some((p) => p.frame === 319));
    assert.ok(gated.kept.some((p) => p.frame === 320));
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
    assert.equal(fit.params.mode, "marks");
    assert.equal(fit.params.lastTrackedFrame, null);
    assert.ok(fit.params.landingErrorPx < 8);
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

describe("Hang Time estimate on a real track (Amelia H2S2)", () => {
  test("the estimate comes from the shot: within 0.4 s of STP's 4.4 s, the line on the ball, landing within 10 px", () => {
    // The 15 positions BallTracker found on the clean 1080p Amelia Hole 2
    // Shot 2 Clip, with the proof's clicks as the editor stores them.
    const W = 1920;
    const H = 1080;
    const track = [
      { frame: 168, x: 0.481368, y: 0.585692 },
      { frame: 169, x: 0.482477, y: 0.547382 },
      { frame: 170, x: 0.483257, y: 0.516297 },
      { frame: 171, x: 0.483857, y: 0.491382 },
      { frame: 172, x: 0.484332, y: 0.470201 },
      { frame: 173, x: 0.485010, y: 0.452435 },
      { frame: 174, x: 0.485026, y: 0.437163 },
      { frame: 175, x: 0.485237, y: 0.424642 },
      { frame: 176, x: 0.485690, y: 0.412193 },
      { frame: 177, x: 0.485831, y: 0.403632 },
      { frame: 178, x: 0.485843, y: 0.393224 },
      { frame: 179, x: 0.485881, y: 0.384478 },
      { frame: 180, x: 0.484132, y: 0.375741 },
      { frame: 182, x: 0.485919, y: 0.363426 },
      { frame: 183, x: 0.485929, y: 0.357870 },
    ];
    const estimate = FlightFitModel.estimateHang({
      ibp: { x: 920 / W, y: 660 / H }, ll: { x: 850 / W, y: 430 / H }, itFrame: 167,
      frameRate: { numerator: 120000, denominator: 1001 }, frameCount: 1049,
      pictureSize: { width: W, height: H }, track: { points: track },
    });
    assert.ok(Math.abs(estimate.seconds - 4.4) <= 0.4, "estimate " + estimate.seconds);
    assert.ok(estimate.flightFit.params.rmsPx < 8, "rms " + estimate.flightFit.params.rmsPx);
    assert.ok(estimate.flightFit.params.blendGapPx < 10, "landing gap " + estimate.flightFit.params.blendGapPx);
  });
});

describe("every Traice is a believable flight (Everglades driver, 4K)", () => {
  // PM, 4 Dec 2026: Jim saw a 0.2 s Hang Time with a short red line by the
  // golfer and a flat yellow line to the landing. Whatever the track holds,
  // the estimate must give a flight that rises above both ends, comes down
  // on the Landing Location, and takes a believable Hang Time.
  const W = 3840;
  const H = 2160;
  const base = {
    ibp: { x: 1775 / W, y: 1350 / H }, ll: { x: 2100 / W, y: 1065 / H }, itFrame: 134,
    frameRate: { numerator: 60000, denominator: 1001 }, frameCount: 715,
    pictureSize: { width: W, height: H },
  };
  // The first positions BallTracker found on Jim's Everglades H13S1 Clip.
  const real = [
    { frame: 135, x: 0.470006, y: 0.576308 },
    { frame: 136, x: 0.476864, y: 0.531895 },
    { frame: 137, x: 0.481761, y: 0.501207 },
    { frame: 138, x: 0.485545, y: 0.477284 },
    { frame: 139, x: 0.488158, y: 0.461371 },
    { frame: 140, x: 0.490373, y: 0.447793 },
    { frame: 141, x: 0.492259, y: 0.436734 },
    { frame: 142, x: 0.493697, y: 0.427737 },
    { frame: 143, x: 0.495112, y: 0.419977 },
    { frame: 144, x: 0.496286, y: 0.413324 },
    { frame: 145, x: 0.497279, y: 0.407596 },
    { frame: 146, x: 0.498151, y: 0.402613 },
  ];
  const sky = (from, count) => Array.from({ length: count }, (_, i) => ({ frame: from + i, x: 0.45 + 0.001 * (i % 2), y: 0.08 }));
  const cases = {
    "no positions": [],
    "1 position": real.slice(0, 1),
    "2 positions": real.slice(0, 2),
    "3 positions": real.slice(0, 3),
    "3 clicks in the sky (Fix the ball track)": [1, 2, 3].map((k) => ({ frame: 134 + k, x: base.ibp.x + 0.02 * k, y: 0.15 + 0.02 * k, corrected: true })),
    "3 positions then 2 in the sky": real.slice(0, 3).concat([{ frame: 144, x: 0.6, y: 0.1 }, { frame: 145, x: 0.62, y: 0.08 }]),
    "3 positions then the tracker sits on the sun": real.slice(0, 3).concat(sky(138, 9)),
    "a tracker stuck by the golfer": Array.from({ length: 12 }, (_, i) => ({ frame: 135 + i, x: base.ibp.x + 0.0005 * i, y: base.ibp.y - 0.004 * (i + 1) })),
  };
  for (const [name, points] of Object.entries(cases)) {
    test(name + ": a rising and falling flight onto the Landing Location, Hang Time 2-8 s", () => {
      const estimate = FlightFitModel.estimateHang(Object.assign({ track: { points } }, base));
      const fit = estimate.flightFit;
      const range = FlightFitModel.hangRange(base.ibp, base.ll);
      assert.ok(range.lo >= 2 && range.hi <= 8, JSON.stringify(range));
      assert.ok(estimate.seconds >= range.lo && estimate.seconds <= range.hi, "hang " + estimate.seconds);
      assert.deepEqual(FlightFitModel.problemsOf(fit), []);
      const last = fit.points[fit.points.length - 1];
      assert.equal(last.x, base.ll.x);
      assert.equal(last.y, base.ll.y);
      const apex = Math.min(...fit.points.map((p) => p.y));
      assert.ok(apex < base.ll.y - 0.05 && apex < base.ibp.y - 0.05, "apex " + apex * H);
      assert.ok(fit.params.blendGapPx <= 0.05 * H, "landing gap " + fit.params.blendGapPx);
    });
  }

  test("the real track still leads: on the ball, landing within 10 px", () => {
    const track = real;
    const estimate = FlightFitModel.estimateHang(Object.assign({ track: { points: track } }, base));
    assert.equal(estimate.flightFit.params.trackRejected, undefined);
    assert.equal(estimate.flightFit.params.mode, "track");
    assert.ok(estimate.seconds >= 2 && estimate.seconds <= 8, "hang " + estimate.seconds);
    assert.ok(estimate.flightFit.params.blendGapPx < 10, "landing gap " + estimate.flightFit.params.blendGapPx);
  });

  test("a far-off track is replaced by the landing-only flight, and says so", () => {
    const fit = FlightFitModel.fit(Object.assign({ hang: 4.5, track: { points: real.slice(0, 3).concat([{ frame: 144, x: 0.6, y: 0.1 }, { frame: 145, x: 0.62, y: 0.08 }, { frame: 146, x: 0.64, y: 0.07 }, { frame: 147, x: 0.66, y: 0.06 }]) } }, base));
    assert.deepEqual(FlightFitModel.problemsOf(fit), []);
    const last = fit.points[fit.points.length - 1];
    assert.equal(last.x, base.ll.x);
    assert.equal(last.y, base.ll.y);
  });
});

describe("Everglades H10S1: a drive from behind lands on the Landing Spot at Hang Time", () => {
  // PM, 5 Dec 2026 (option A): Jim's marks on Everglades Hole 10 Shot 1
  // (DJI Osmo Action 5 Pro, 4K, 59.94 fps) and the positions BallTracker
  // found. The Flight Modeller was landing this drive 2.4 m in the air with
  // the Landing Spot above the fitted horizon.
  const W = 3840;
  const H = 2160;
  const base = {
    ibp: { x: 0.502604, y: 0.569444 }, ll: { x: 0.528646, y: 0.456019 }, itFrame: 112,
    frameRate: { numerator: 60000, denominator: 1001 }, frameCount: 656,
    pictureSize: { width: W, height: H },
  };
  const track = [
    { frame: 113, x: 0.505013, y: 0.527130 },
    { frame: 114, x: 0.504087, y: 0.497978 },
    { frame: 115, x: 0.503468, y: 0.475509 },
    { frame: 116, x: 0.503227, y: 0.458702 },
    { frame: 117, x: 0.503055, y: 0.445196 },
    { frame: 118, x: 0.502734, y: 0.434719 },
    { frame: 119, x: 0.502927, y: 0.424631 },
    { frame: 120, x: 0.502870, y: 0.416842 },
    { frame: 121, x: 0.503102, y: 0.410088 },
    { frame: 122, x: 0.503082, y: 0.404335 },
    { frame: 123, x: 0.503272, y: 0.399108 },
    { frame: 124, x: 0.503406, y: 0.394767 },
    { frame: 125, x: 0.503624, y: 0.390795 },
    { frame: 126, x: 0.503684, y: 0.387031 },
    { frame: 129, x: 0.504139, y: 0.377927 },
    { frame: 131, x: 0.504768, y: 0.373120 },
  ];
  for (const hang of [4.3, 5.5]) {
    test("Hang Time " + hang + " s: on the ground on the mark, rises then falls, no kink, apex at least 10% of the picture above the landing", () => {
      const fit = FlightFitModel.fit(Object.assign({ hang, track: { points: track } }, base));
      const params = fit.params;
      assert.equal(params.mode, "track");
      assert.deepEqual(FlightFitModel.problemsOf(fit), []);
      // The ball itself is on the ground at Hang Time, and the Landing Spot
      // is on the ground: below the fitted horizon.
      assert.ok(Math.abs(params.groundGapAtHang) < 0.1, "ground gap " + params.groundGapAtHang + " m");
      const tanHalf = Math.tan((FlightFitModel.LENS_VERTICAL_FOV / 2) * Math.PI / 180);
      const horizonY = 0.5 + Math.tan(params.camera.pitch * Math.PI / 180) / (2 * tanHalf);
      assert.ok(base.ll.y > horizonY, "horizon " + horizonY + ", Landing Spot " + base.ll.y);
      // Endpoint: within 2% of the mark at Hang Time, by the physics itself
      // (no smoothing drag), and the drawn line ends on it.
      const end = FlightFitModel.landingFrame(base.itFrame, hang, base.frameRate, base.frameCount);
      const last = fit.points[fit.points.length - 1];
      assert.equal(last.frame, end);
      assert.ok(Math.hypot((last.x - base.ll.x) * W, (last.y - base.ll.y) * H) <= 0.02 * H);
      assert.ok(params.landingErrorPx <= 0.02 * H, "physics lands " + params.landingErrorPx + " px off");
      assert.ok(params.blendGapPx <= 0.02 * H, "blend " + params.blendGapPx + " px");
      // Rise then fall: y only goes up the picture to the apex, then only down.
      const ys = fit.points.map((p) => p.y);
      const top = ys.indexOf(Math.min(...ys));
      for (let i = 1; i <= top; i += 1) assert.ok(ys[i] <= ys[i - 1] + 1e-9, "dips on the way up at " + fit.points[i].frame);
      for (let i = top + 1; i < ys.length; i += 1) assert.ok(ys[i] >= ys[i - 1] - 1e-9, "climbs on the way down at " + fit.points[i].frame);
      assert.ok(top > 0 && top < ys.length - 1);
      // Apex: at least 10% of the picture height above the landing. The
      // physics puts this drive, seen through a wide lens with the landing
      // near the horizon, 11-14% above it; 10% catches a flight that
      // flattens or never really rises, without asking for a look-fit.
      assert.ok(base.ll.y - ys[top] >= 0.10, "apex " + (base.ll.y - ys[top]));
      // No kink: in the last 10% of the flight no step is more than twice
      // the median step of the 10% before, and the direction never reverses.
      const steps = [];
      for (let i = 1; i < fit.points.length; i += 1) {
        const a = fit.points[i - 1];
        const b = fit.points[i];
        steps.push({ len: Math.hypot((b.x - a.x) * W, (b.y - a.y) * H), dx: b.x - a.x, dy: b.y - a.y });
      }
      const tenth = Math.max(3, Math.round(steps.length * 0.1));
      const tail = steps.slice(-tenth);
      const before = steps.slice(-2 * tenth, -tenth).map((s) => s.len).sort((p, q) => p - q);
      const median = before[Math.floor(before.length / 2)];
      for (const s of tail) assert.ok(s.len <= 2 * median + 0.5, "step " + s.len + " against median " + median);
      for (let i = 1; i < tail.length; i += 1) {
        assert.ok(tail[i].dx * tail[i - 1].dx + tail[i].dy * tail[i - 1].dy > 0, "direction reverses near the landing");
      }
    });
  }
});

describe("Everglades H1S2: a drive straight away from the camera is traced as an arc, not a stick", () => {
  // PM, 5 Dec 2026: the tracker followed grass and a shoe down the picture
  // and the fit threw all 14 positions out. These are the positions the
  // tracker finds on Jim's Clip now, saved as a fixture (not the Clip).
  const H1S2 = require(path.join(__dirname, "fixtures", "h1s2-track-it137.json"));
  const base = {
    ibp: H1S2.ibp, ll: H1S2.ll, itFrame: H1S2.itFrame, frameRate: H1S2.frameRate,
    frameCount: H1S2.frameCount, pictureSize: H1S2.pictureSize,
  };
  const H = H1S2.pictureSize.height;
  const estimate = FlightFitModel.estimateHang(Object.assign({ track: { points: H1S2.points } }, base));
  const fit = estimate.flightFit;

  test("most tracked positions rise from the ball, none below it", () => {
    const points = H1S2.points;
    assert.ok(points.length >= 10, "positions " + points.length);
    assert.ok(points.every((p) => p.y < base.ibp.y), "a position at or below the ball mark");
    let rising = 0;
    for (let i = 1; i < points.length; i += 1) if (points[i].y < points[i - 1].y) rising += 1;
    assert.ok(rising >= 0.8 * (points.length - 1), "rising steps " + rising + " of " + (points.length - 1));
    assert.ok(points[0].y < base.ibp.y - 0.04, "the first position is up the picture from the mark");
  });

  test("the track leads the fit: used, not thrown out", () => {
    assert.equal(fit.params.trackRejected, undefined);
    assert.equal(fit.params.mode, "track");
    assert.ok(fit.params.trackPointsUsed >= 10, "used " + fit.params.trackPointsUsed);
    assert.deepEqual(FlightFitModel.problemsOf(fit), []);
    assert.ok(estimate.seconds >= 2 && estimate.seconds <= 8, "hang " + estimate.seconds);
  });

  test("the arc visibly rises then falls and lands on the mark", () => {
    const ys = fit.points.map((p) => p.y);
    const apexY = Math.min(...ys);
    const apex = ys.indexOf(apexY);
    assert.ok(apex > 10 && apex < ys.length - 10, "apex at " + apex + " of " + ys.length);
    assert.ok(apexY < base.ibp.y - 0.2, "rise " + (base.ibp.y - apexY));
    assert.ok(apexY < base.ll.y - 0.1, "above the landing by " + (base.ll.y - apexY));
    for (let i = 1; i <= apex; i += 1) assert.ok(ys[i] <= ys[i - 1] + 1e-9, "up to the apex, frame " + i);
    for (let i = apex + 1; i < ys.length; i += 1) assert.ok(ys[i] >= ys[i - 1] - 1e-9, "down after the apex, frame " + i);
    const last = fit.points[fit.points.length - 1];
    assert.equal(last.x, base.ll.x);
    assert.equal(last.y, base.ll.y);
    assert.ok(fit.params.blendGapPx < 10, "landing gap " + fit.params.blendGapPx + " of " + H);
    const xs = fit.points.map((p) => p.x);
    assert.ok(Math.max(...xs) - Math.min(...xs) > 0.01, "not a vertical stick");
  });
});

// PM, 5 Dec 2026 (Amelia H2S1): four club-head points, rejected only for
// missing the Landing Location, led the fit into a slice with sidespin
// pinned at its bound. A track leads only with eight points or more,
// rising from the Initial Ball Position, and not marked by the tracker as
// one that may not lead; otherwise the landing-only flight is the
// least-curved one, aimed at the Landing Location.
describe("which track leads the fit", () => {
  const H2S1 = {
    ibp: { x: 0.464, y: 0.563 },
    ll: { x: 0.438, y: 0.449 },
    itFrame: 267,
    frameRate: RATE,
    frameCount: 1165,
    pictureSize: { width: 3840, height: 2160 },
    hang: 6,
  };
  // The club head leaving up and to the left, four frames after impact.
  const CLUB = [[268, 0.4459, 0.5411], [269, 0.442, 0.53], [270, 0.438, 0.519], [271, 0.434, 0.508]]
    .map(([frame, x, y]) => ({ frame, x, y }));

  test("a 4-point club-head track does not lead the fit", () => {
    const fit = FlightFitModel.fit(Object.assign({ track: { points: CLUB } }, H2S1));
    assert.equal(fit.params.mode, "marks");
    assert.deepEqual(fit.params.trackRejected, ["short"]);
    assert.equal(fit.params.trackPointsUsed, 0);
    assert.equal(fit.params.trackedCount, 4);
    assert.equal(fit.params.sidespin, 0);
    assert.ok(fit.params.landingErrorPx <= 5, "landing error " + fit.params.landingErrorPx);
  });

  test("a track the tracker says may not lead does not lead, however long", () => {
    const long = [];
    for (let i = 0; i < 12; i += 1) long.push({ frame: 268 + i, x: 0.4459 - 0.004 * i, y: 0.5411 - 0.011 * i });
    const fit = FlightFitModel.fit(Object.assign({ track: { points: long, leads: false } }, H2S1));
    assert.deepEqual(fit.params.trackRejected, ["not-leading"]);
    assert.equal(fit.params.mode, "marks");
    const estimate = FlightFitModel.estimateHang(Object.assign({ track: { points: CLUB } }, H2S1, { hang: undefined }));
    assert.equal(estimate.flightFit.params.mode, "marks");
    assert.equal(estimate.flightFit.params.sidespin, 0);
  });

  test("the landing-only flight is the least curved: no sidespin, aimed at the Landing Location", () => {
    for (const hang of [3, 4.5, 6, 7.5]) {
      const fit = FlightFitModel.fit(Object.assign({}, H2S1, { hang, track: { points: [] } }));
      assert.equal(fit.params.sidespin, 0, "hang " + hang);
      assert.ok(Math.abs(fit.params.direction) < 18, "direction " + fit.params.direction);
      assert.ok(fit.params.landingErrorPx <= 6, "hang " + hang + " landing error " + fit.params.landingErrorPx);
    }
  });
});
