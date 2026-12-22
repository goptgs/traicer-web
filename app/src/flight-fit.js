/*
 * Physics flight model. Pure. No DOM.
 *
 * The Traice is the projection of one real ball flight. The ball has the
 * mass and size of a golf ball. Gravity, aerodynamic drag and spin lift
 * (Magnus) act on it. The flight is integrated with RK4. A locked tripod
 * camera, down the line behind the golfer, is a pinhole.
 *
 * Camera. The lens is fixed, not fitted: a pinhole whose vertical field
 * of view is the LENS_VERTICAL_FOV camera setting below, 43 degrees by
 * default (about 70 degrees across a 16:9 picture) until Jim confirms
 * the value for his cameras. It was 70 degrees vertical, which made a
 * hooking iron shot need more curve in 4 to 5 s than the sidespin bound
 * allows (PM, 4 Dec 2026).
 * The camera's height and pitch are fitted inside narrow bounds. The
 * ball's depth is not free: the ball starts on the ground where the
 * Initial Ball Position ray meets it.
 *
 * Constants
 *   mass         0.04593 kg
 *   diameter     0.04267 m
 *   air density  1.2 kg/m^3
 *   gravity      9.80665 m/s^2
 * Spin is held constant for the hang. Decay over one shot is left out.
 *
 * Spin ratio S = |ω| * radius / |v|  (ω in radians per second).
 *   Cd = min(0.45, 0.22 + 0.22 * S)
 *   Cl = min(0.30, 0.70 * S)   (0 when there is no spin)
 * Drag rises with spin. Lift rises with spin ratio, so it is stronger
 * while the ball is fast and fades as it slows. That holds the ball up
 * early and lets it fall more steeply, with the apex a little after the
 * middle of the hang.
 * Drag is opposite the velocity. Lift is along ω̂ × v̂.
 *   F = -½ ρ A Cd |v| v  +  ½ ρ A Cl |v|² (ω̂ × v̂)  +  (0, -mg, 0)
 *
 * World axes: x to the picture's right, y up, z down the target line,
 * away from the camera. The camera sits at (0, height, 0) and looks
 * along +z, pitched by `pitch` (positive looks up). Square pixels, the
 * principal point at the picture centre.
 *
 * The launch position is the point on the Initial Ball Position ray at
 * the fitted depth, so frame N is that picture spot exactly. The landing
 * picture spot is a heavy penalty at exactly Hang Time, and the drawn
 * point on the landing frame is the Landing Location itself.
 *
 * Unknowns, each kept inside a fixed bound: launch speed (30 to 80 m/s),
 * launch angle (5 to 25 degrees), backspin (1500 to 9000 rpm), sidespin
 * (rpm), direction (degrees, azimuth), camera height (m) and camera
 * pitch (degrees). Spin is entered in rpm and turned into radians per
 * second for the forces. A short grid, then Nelder–Mead from a few
 * starts. No random numbers.
 *
 * The track leads. When the ball was tracked, the physics is fitted to
 * the tracked points, with the ball back at ground height at Hang Time
 * as a soft condition. A second fit adds the Landing Location at Hang
 * Time as a soft condition too; it is kept when it comes down nearer the
 * Landing Location and its RMS on the track is at most 6 px worse. A
 * late apex (after the middle of the Hang Time) and a descent steeper
 * than the launch are judged on that flight in the air, not on screen.
 * Up to the last tracked frame the Traice is the physics flight as the
 * camera sees it. After it, the Traice is the same flight plus a
 * correction that grows as a smoothstep, 3s^2 - 2s^3, from nothing at
 * the last tracked frame to the whole gap at Hang Time. So position and
 * slope are continuous at the join, and the Traice reaches the Landing
 * Location exactly on the landing frame.
 *
 * When the signature cannot be detected after impact, or the track is
 * unusable, the fit fails. It does not guess a path from the marks. A
 * usable track is fitted from the direction of the initial impact, the
 * detectable frames, and the landing point.
 *
 * Outliers in the ball track are dropped first, against a provisional
 * quadratic in time (a RANSAC-style set of three-point fits, then a
 * residual gate). The physics fit uses the points that remain. A
 * position the Customer corrected is never dropped.
 *
 * Usable from Node (require) and from a browser script tag
 * (global FlightFitModel).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.FlightFitModel = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var MASS = 0.04593;
  var DIAMETER = 0.04267;
  var RADIUS = DIAMETER / 2;
  var AREA = Math.PI * RADIUS * RADIUS;
  var RHO = 1.2;
  var GRAVITY = 9.80665;
  var Q = 0.5 * RHO * AREA;

  var SPEED = 0;
  var ELEV = 1;
  var BACK = 2;
  var SIDE = 3;
  var AZIM = 4;
  var HEIGHT = 5;
  var PITCH = 6;
  var FOV = 7;
  var DEPTH = 8;

  // Camera setting: the lens's vertical field of view in degrees, fixed in
  // the fit. 43 is a default until Jim confirms the value for his cameras
  // (the Amelia Clips are from a DJI Osmo Action 5 Pro); drop the
  // confirmed value in here. Was 70 (PM, 4 Dec 2026).
  var LENS_VERTICAL_FOV = 43;
  var BALL_START_HEIGHT = RADIUS;
  var MIN_TRACK = 4;
  // A track leads the fit only with LEAD_POINTS points or more, rising
  // from the Initial Ball Position, and not marked by the tracker as one
  // that may not lead. Four points is the earlier leading-track rule, the
  // one that fitted the Boardman clip. Otherwise the landing-only fit is used.
  var LEAD_POINTS = 4;
  // Landing-only fit (no track to lead, PM 5 Dec 2026): the least-curved
  // flight. With nothing to show a curve, sidespin is zero (never a bound
  // to fit the marks) and the start line is aimed at the Landing
  // Location; the start direction is pulled toward zero with
  // MARKS_AZIM_WEIGHT per (direction / 8 degrees) squared, against 260 for
  // each pixel of landing error.
  var MARKS_AZIM_WEIGHT = 1;
  // Track mode: the ball is on the ground at Hang Time (PM, 5 Dec 2026,
  // option A). GROUND_WEIGHT is per square metre against squared picture
  // pixels, so 0.1 m too high or too low costs as much as about 2 px of
  // track error: in effect a hard rule. With the landing term below, the
  // ball on the ground at Hang Time is pictured on the Landing Location, so
  // the fitted camera tilt always puts the Landing Location on the ground,
  // below the horizon. It was 2, which let Everglades H10S1 tilt the camera
  // until the Landing Location sat above the horizon and finish 2.4 m up.
  var GROUND_WEIGHT = 500;
  // Track mode: the flight should also come down on the Landing Location
  // (PM, 4 Dec 2026: within about 10 px), so the blend has next to
  // nothing left to close. That fit is kept only while it still follows
  // the track: its RMS may grow by at most TRACK_LAND_SLACK_PX (about half
  // a ball width at 1080p) over the track-only fit, or stay within
  // TRACK_RMS_LIMIT_PX in any case, so the line stays on the tracked ball.
  // Otherwise the track leads and the blend closes the gap.
  var TRACK_LAND_WEIGHT = 1;
  var TRACK_LAND_SLACK_PX = 6;
  var TRACK_RMS_LIMIT_PX = 8;
  // Hang Time estimate: a near-tie (scores within HANG_TIE_PX) goes to the
  // Hang Time nearest HANG_PRIOR_SECONDS, the middle of iron and hybrid
  // hang times (about 3 to 7 s; only some drives hang longer).
  var HANG_TIE_PX = 1.5;
  var HANG_PRIOR_SECONDS = 4.5;
  // Sanity check on every flight before it is shown (PM, 4 Dec 2026, after
  // Jim's Everglades tee shot showed 0.2 s and a flat line to the landing).
  // A fit led by a bad or short track can follow the track and leave the
  // blend to close hundreds of pixels to the Landing Location, or put the
  // landing a fraction of a second after impact. A flight is sane when:
  //  - its Hang Time is between HANG_MIN_FAR_SECONDS (a Landing Location
  //    well down range, at least FAR_LANDING_RISE of the picture height
  //    above the Initial Ball Position: tee shots and full irons hang 3
  //    to 7 s) or HANG_MIN_NEAR_SECONDS (a nearer landing, a pitch or a
  //    chip) and HANG_MAX_SECONDS (longer than the longest drives), checked
  //    on the estimate only; a Hang Time the Customer typed is theirs;
  //  - the drawn flight rises above both the Initial Ball Position and the
  //    Landing Location (APEX_MARGIN of the picture height);
  //  - the physics flight itself comes down within GAP_LIMIT of the
  //    picture height of the Landing Location, so the blend is a small
  //    correction, never a line across the picture;
  //  - a fit that uses tracked or clicked positions stays within
  //    TRACK_SANE_RMS of the picture height of them.
  // A fit that fails is replaced by the landing-only physics fit (Initial
  // Ball Position, Impact Timing and Landing Location, no track).
  var HANG_MIN_FAR_SECONDS = 2;
  var HANG_MIN_NEAR_SECONDS = 1;
  var HANG_MAX_SECONDS = 8;
  var FAR_LANDING_RISE = 0.08;
  var APEX_MARGIN = 0.01;
  var GAP_LIMIT = 0.05;
  var TRACK_SANE_RMS = 24 / 1080;
  // Nelder–Mead runs from this many of the best grid seeds.
  var GRID_STARTS = 6;
  // 240 (was 120): with the ground rule in effect hard, the search needs
  // the longer walk to reach the flight that is on the track and lands.
  var NM_ITER = 240;
  var FALLBACK_DEPTH = 20;

  var BOUNDS = [
    [30, 80],
    [5, 25],
    [1500, 9000],
    [-1500, 1500],
    [-18, 18],
    [0.5, 2.0],
    [-15, 15],
    [LENS_VERTICAL_FOV, LENS_VERTICAL_FOV],
    [0, 0],
  ];

  var UNITS = Object.freeze({
    launchSpeed: "m/s",
    launchAngle: "degrees",
    backspin: "rpm",
    sidespin: "rpm",
    direction: "degrees",
    cameraHeight: "m",
    cameraPitch: "degrees",
    verticalFov: "degrees",
    ballDepth: "m",
    landingAngle: "degrees",
    hangTime: "s",
    worldApexTime: "s",
    landingErrorPx: "picture px",
    rmsPx: "picture px",
  });

  var OPT_STEPS = 48;

  function deepFreeze(value) {
    if (value === null || typeof value !== "object" || Object.isFrozen(value)) {
      return value;
    }
    var names = Object.getOwnPropertyNames(value);
    var index;
    for (index = 0; index < names.length; index += 1) {
      deepFreeze(value[names[index]]);
    }
    return Object.freeze(value);
  }

  function clamp(value, lo, hi) {
    return Math.min(hi, Math.max(lo, value));
  }

  function hypot3(x, y, z) {
    return Math.sqrt(x * x + y * y + z * z);
  }

  function deg(radians) {
    return radians * 180 / Math.PI;
  }

  function rad(degrees) {
    return degrees * Math.PI / 180;
  }

  function fromZ(z, lo, hi) {
    var s;
    if (z > 18) s = 1;
    else if (z < -18) s = 0;
    else s = 1 / (1 + Math.exp(-z));
    return lo + (hi - lo) * s;
  }

  function toZ(value, lo, hi) {
    if (hi <= lo) return 0;
    var t = (clamp(value, lo, hi) - lo) / (hi - lo);
    t = clamp(t, 0.004, 0.996);
    return Math.log(t / (1 - t));
  }

  function physical(z) {
    var out = new Array(9);
    var index;
    for (index = 0; index < 9; index += 1) {
      out[index] = fromZ(z[index], BOUNDS[index][0], BOUNDS[index][1]);
    }
    return out;
  }

  function encode(values) {
    var out = new Array(9);
    var index;
    for (index = 0; index < 9; index += 1) {
      out[index] = toZ(values[index], BOUNDS[index][0], BOUNDS[index][1]);
    }
    return out;
  }

  function landingFrame(itFrame, hangSeconds, frameRate, frameCount) {
    var offset = Math.round(hangSeconds * frameRate.numerator / frameRate.denominator);
    if (offset < 1) offset = 1;
    var frame = itFrame + offset;
    if (frameCount && frame > frameCount) frame = frameCount;
    if (frame <= itFrame) frame = itFrame + 1;
    return frame;
  }

  function trackList(track) {
    if (!track) return [];
    if (Array.isArray(track)) return track;
    if (Array.isArray(track.points)) return track.points;
    return [];
  }

  function solve3(a00, a01, a02, a10, a11, a12, a20, a21, a22, b0, b1, b2) {
    var m = [
      [a00, a01, a02, b0],
      [a10, a11, a12, b1],
      [a20, a21, a22, b2],
    ];
    var col;
    var row;
    var pivot;
    for (col = 0; col < 3; col += 1) {
      pivot = col;
      for (row = col + 1; row < 3; row += 1) {
        if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row;
      }
      if (Math.abs(m[pivot][col]) < 1e-12) return null;
      if (pivot !== col) {
        var swap = m[col];
        m[col] = m[pivot];
        m[pivot] = swap;
      }
      var div = m[col][col];
      var k;
      for (k = col; k < 4; k += 1) m[col][k] /= div;
      for (row = 0; row < 3; row += 1) {
        if (row === col) continue;
        var factor = m[row][col];
        for (k = col; k < 4; k += 1) m[row][k] -= factor * m[col][k];
      }
    }
    return [m[0][3], m[1][3], m[2][3]];
  }

  function fitQuadratic(samples, key) {
    var s0 = 0;
    var s1 = 0;
    var s2 = 0;
    var s3 = 0;
    var s4 = 0;
    var r0 = 0;
    var r1 = 0;
    var r2 = 0;
    var index;
    for (index = 0; index < samples.length; index += 1) {
      var t = samples[index].t;
      var t2 = t * t;
      var value = samples[index][key];
      s0 += 1;
      s1 += t;
      s2 += t2;
      s3 += t2 * t;
      s4 += t2 * t2;
      r0 += value;
      r1 += value * t;
      r2 += value * t2;
    }
    return solve3(s4, s3, s2, s3, s2, s1, s2, s1, s0, r2, r1, r0);
  }

  function quadAt(coeff, t) {
    return coeff[0] * t * t + coeff[1] * t + coeff[2];
  }

  function residualOf(samples, cx, cy) {
    var residuals = new Array(samples.length);
    var index;
    for (index = 0; index < samples.length; index += 1) {
      var sample = samples[index];
      var dx = quadAt(cx, sample.t) - sample.x;
      var dy = quadAt(cy, sample.t) - sample.y;
      residuals[index] = Math.sqrt(dx * dx + dy * dy);
    }
    return residuals;
  }

  function median(values) {
    var copy = values.slice().sort(function (left, right) {
      return left - right;
    });
    var mid = Math.floor(copy.length / 2);
    if (copy.length % 2 === 1) return copy[mid];
    return (copy[mid - 1] + copy[mid]) / 2;
  }

  function countInliers(residuals, limit) {
    var count = 0;
    var index;
    for (index = 0; index < residuals.length; index += 1) {
      if (residuals[index] <= limit) count += 1;
    }
    return count;
  }

  /*
   * Outliers are judged locally. On screen the ball slows sharply as it
   * goes away, so one curve in time does not fit the whole track. Each
   * point is compared with a quadratic in time through its kept
   * neighbours (up to four on each side). The worst point beyond the gate
   * is dropped, and the test runs again, until none is beyond it. The
   * gate allows more where the ball moves faster on screen.
   */
  function localResidual(samples, keep, i) {
    var near = [];
    var j;
    for (j = i - 1; j >= 0 && near.length < 4; j -= 1) {
      if (keep[j]) near.push(samples[j]);
    }
    var before = near.length;
    for (j = i + 1; j < samples.length && near.length < before + 4; j += 1) {
      if (keep[j]) near.push(samples[j]);
    }
    if (near.length < 4) return null;
    var cx = fitQuadratic(near, "x");
    var cy = fitQuadratic(near, "y");
    if (!cx || !cy) return null;
    var dx = quadAt(cx, samples[i].t) - samples[i].x;
    var dy = quadAt(cy, samples[i].t) - samples[i].y;
    var stepX = quadAt(cx, samples[i].t + 1 / 120) - quadAt(cx, samples[i].t);
    var stepY = quadAt(cy, samples[i].t + 1 / 120) - quadAt(cy, samples[i].t);
    return { error: Math.sqrt(dx * dx + dy * dy), step: Math.sqrt(stepX * stepX + stepY * stepY) };
  }

  function dropOutliers(samples) {
    var n = samples.length;
    if (n < 6) {
      return { kept: samples, dropped: [] };
    }
    var keep = new Array(n);
    var i;
    for (i = 0; i < n; i += 1) keep[i] = true;
    var keptCount = n;
    var rounds = Math.floor(n / 3);
    while (rounds > 0 && keptCount > 6) {
      rounds -= 1;
      var rows = [];
      var errors = [];
      for (i = 0; i < n; i += 1) {
        if (!keep[i]) continue;
        var row = localResidual(samples, keep, i);
        rows.push({ index: i, row: row });
        if (row) errors.push(row.error);
      }
      if (errors.length < 4) break;
      var base = median(errors);
      var worst = -1;
      var worstOver = 0;
      for (i = 0; i < rows.length; i += 1) {
        var item = rows[i];
        if (!item.row) continue;
        var gate = Math.max(6, 4 * base, 0.35 * item.row.step);
        var over = item.row.error / gate;
        if (over > 1 && over > worstOver) {
          worstOver = over;
          worst = item.index;
        }
      }
      if (worst < 0) break;
      keep[worst] = false;
      keptCount -= 1;
    }
    var kept = [];
    var dropped = [];
    for (i = 0; i < n; i += 1) {
      if (keep[i]) kept.push(samples[i]);
      else dropped.push(samples[i]);
    }
    return { kept: kept, dropped: dropped };
  }

  function accel(vx, vy, vz, ox, oy, oz) {
    var speed = hypot3(vx, vy, vz);
    var ax = 0;
    var ay = -GRAVITY;
    var az = 0;
    if (speed < 0.8) return [ax, ay, az];
    var spin = hypot3(ox, oy, oz);
    var ratio = spin * RADIUS / speed;
    var drag = Math.min(0.45, 0.22 + 0.22 * ratio);
    var lift = ratio <= 1e-8 ? 0 : Math.min(0.30, 0.70 * ratio);
    var dragScale = Q * drag * speed / MASS;
    ax -= dragScale * vx;
    ay -= dragScale * vy;
    az -= dragScale * vz;
    if (lift > 0 && spin > 1e-8) {
      var wx = ox / spin;
      var wy = oy / spin;
      var wz = oz / spin;
      var ux = vx / speed;
      var uy = vy / speed;
      var uz = vz / speed;
      var lx = wy * uz - wz * uy;
      var ly = wz * ux - wx * uz;
      var lz = wx * uy - wy * ux;
      var liftScale = Q * lift * speed * speed / MASS;
      ax += liftScale * lx;
      ay += liftScale * ly;
      az += liftScale * lz;
    }
    return [ax, ay, az];
  }

  function derive(state, spin) {
    var a = accel(state[3], state[4], state[5], spin[0], spin[1], spin[2]);
    return [state[3], state[4], state[5], a[0], a[1], a[2]];
  }

  function addState(state, slope, scale) {
    var out = new Array(6);
    var index;
    for (index = 0; index < 6; index += 1) out[index] = state[index] + slope[index] * scale;
    return out;
  }

  function rk4(state, dt, spin) {
    var k1 = derive(state, spin);
    var k2 = derive(addState(state, k1, dt / 2), spin);
    var k3 = derive(addState(state, k2, dt / 2), spin);
    var k4 = derive(addState(state, k3, dt), spin);
    var next = new Array(6);
    var index;
    for (index = 0; index < 6; index += 1) {
      next[index] = state[index] + (dt / 6) * (k1[index] + 2 * k2[index] + 2 * k3[index] + k4[index]);
    }
    return next;
  }

  function cameraOf(p, picture) {
    var pitch = rad(p[PITCH]);
    var fov = rad(p[FOV]);
    var fy = (picture.height / 2) / Math.tan(fov / 2);
    var cos = Math.cos(pitch);
    var sin = Math.sin(pitch);
    return {
      fx: fy,
      fy: fy,
      cx: picture.width / 2,
      cy: picture.height / 2,
      eye: [0, p[HEIGHT], 0],
      camX: [1, 0, 0],
      camY: [0, cos, -sin],
      camZ: [0, sin, cos],
    };
  }

  function rayScale(camera, px, py) {
    return {
      nx: (px - camera.cx) / camera.fx,
      ny: (camera.cy - py) / camera.fy,
    };
  }

  function launchPoint(camera, pixel, depth) {
    var ray = rayScale(camera, pixel.x, pixel.y);
    var vx = ray.nx * camera.camX[0] + ray.ny * camera.camY[0] + camera.camZ[0];
    var vy = ray.nx * camera.camX[1] + ray.ny * camera.camY[1] + camera.camZ[1];
    var vz = ray.nx * camera.camX[2] + ray.ny * camera.camY[2] + camera.camZ[2];
    return [
      camera.eye[0] + depth * vx,
      camera.eye[1] + depth * vy,
      camera.eye[2] + depth * vz,
    ];
  }

  function project(camera, point) {
    var dx = point[0] - camera.eye[0];
    var dy = point[1] - camera.eye[1];
    var dz = point[2] - camera.eye[2];
    var zc = dx * camera.camZ[0] + dy * camera.camZ[1] + dz * camera.camZ[2];
    if (zc < 0.15) return null;
    var xc = dx * camera.camX[0] + dy * camera.camX[1] + dz * camera.camX[2];
    var yc = dx * camera.camY[0] + dy * camera.camY[1] + dz * camera.camY[2];
    return {
      x: camera.cx + camera.fx * xc / zc,
      y: camera.cy - camera.fy * yc / zc,
      zc: zc,
    };
  }

  function spinOf(p) {
    var azimuth = rad(p[AZIM]);
    var back = p[BACK] * Math.PI / 30;
    var side = p[SIDE] * Math.PI / 30;
    var cos = Math.cos(azimuth);
    var sin = Math.sin(azimuth);
    return [-back * cos, side, back * sin];
  }

  // Distance along the Initial Ball Position ray to the ground, where the
  // ball sits before impact. Null when the ray does not reach the ground.
  function groundDepth(camera, pixel) {
    var ray = rayScale(camera, pixel.x, pixel.y);
    var vy = ray.nx * camera.camX[1] + ray.ny * camera.camY[1] + camera.camZ[1];
    // If the Initial Ball Position ray never meets the ground (the mark is
    // above the horizon for this camera), the ball starts a fixed distance
    // along the ray instead, so a fit is still made.
    if (vy > -1e-3) return FALLBACK_DEPTH;
    var depth = (BALL_START_HEIGHT - camera.eye[1]) / vy;
    if (!(depth > 0.5)) return FALLBACK_DEPTH;
    return Math.min(depth, 200);
  }

  function initialState(p, camera, pixel) {
    var depth = groundDepth(camera, pixel);
    if (depth === null) return null;
    var origin = launchPoint(camera, pixel, depth);
    var azimuth = rad(p[AZIM]);
    var elev = rad(p[ELEV]);
    var speed = p[SPEED];
    var flat = speed * Math.cos(elev);
    return [
      origin[0],
      origin[1],
      origin[2],
      flat * Math.sin(azimuth),
      speed * Math.sin(elev),
      flat * Math.cos(azimuth),
    ];
  }

  function fly(p, camera, pixel, hang, steps) {
    var state = initialState(p, camera, pixel);
    if (!state) return null;
    var spin = spinOf(p);
    var dt = hang / steps;
    var states = new Array(steps + 1);
    states[0] = state;
    var index;
    for (index = 0; index < steps; index += 1) {
      state = rk4(state, dt, spin);
      states[index + 1] = state;
    }
    return { states: states, dt: dt, spin: spin };
  }

  function stateAt(flight, time) {
    if (time <= 0) return flight.states[0];
    var last = flight.states.length - 1;
    var scaled = time / flight.dt;
    if (scaled >= last) return flight.states[last];
    var index = Math.floor(scaled);
    var frac = scaled - index;
    var a = flight.states[index];
    var b = flight.states[index + 1];
    var out = new Array(6);
    var i;
    for (i = 0; i < 6; i += 1) out[i] = a[i] + (b[i] - a[i]) * frac;
    return out;
  }

  function pixelAt(camera, flight, time) {
    var state = stateAt(flight, time);
    var pictured = project(camera, state);
    if (!pictured) return null;
    return { x: pictured.x, y: pictured.y, zc: pictured.zc, state: state };
  }

  function pixelPerMetre(camera, state) {
    var ahead = project(camera, [state[0], state[1], state[2] + 1]);
    var here = project(camera, state);
    if (!ahead || !here) return 0;
    var dx = ahead.x - here.x;
    var dy = ahead.y - here.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function shapeOf(camera, flight, hang) {
    if (!flight) return null;
    var samples = 60;
    var bestY = -Infinity;
    var apexT = 0;
    var screenBest = Infinity;
    var screenT = 0;
    var index;
    for (index = 0; index <= samples; index += 1) {
      var t = hang * index / samples;
      var seen = pixelAt(camera, flight, t);
      if (!seen) return null;
      if (index > 0 && index < samples && seen.state[1] > bestY) {
        bestY = seen.state[1];
        apexT = t;
      }
      if (index > 0 && index < samples && seen.y < screenBest) {
        screenBest = seen.y;
        screenT = t;
      }
    }
    var start = pixelAt(camera, flight, 0);
    var end = pixelAt(camera, flight, hang);
    if (!start || !end) return null;
    var horizontal = Math.sqrt(end.state[3] * end.state[3] + end.state[5] * end.state[5]);
    var landingAngle = deg(Math.atan2(-end.state[4], Math.max(horizontal, 1e-6)));
    return {
      pictureApexY: screenBest,
      apexT: apexT,
      screenT: screenT,
      landingAngle: landingAngle,
      vyEnd: end.state[4],
      zc0: start.zc,
      zc1: end.zc,
      ppm0: pixelPerMetre(camera, start.state),
      ppm1: pixelPerMetre(camera, end.state),
      landX: end.x,
      landY: end.y,
      worldY0: start.state[1],
      worldY1: end.state[1],
    };
  }

  function evaluate(p, spec, steps) {
    if (spec.mode !== "track" && p[SIDE] !== 0) {
      p = p.slice();
      p[SIDE] = 0;
    }
    var camera = cameraOf(p, spec.picture);
    var flight = fly(p, camera, spec.ibpPx, spec.hang, steps);
    var shape = flight ? shapeOf(camera, flight, spec.hang) : null;
    if (!shape) return { cost: 1e12, landErr: 1e6, rms: 1e6, late: false, steeper: false, shrink: false };
    var dx = shape.landX - spec.llPx.x;
    var dy = shape.landY - spec.llPx.y;
    var landErr = Math.sqrt(dx * dx + dy * dy);
    var trackSum = 0;
    var index;
    for (index = 0; index < spec.used.length; index += 1) {
      var sample = spec.used[index];
      var seen = pixelAt(camera, flight, sample.t);
      if (!seen) return { cost: 1e12, landErr: 1e6, rms: 1e6, late: false, steeper: false, shrink: false };
      var ex = seen.x - sample.x;
      var ey = seen.y - sample.y;
      trackSum += ex * ex + ey * ey;
    }
    var rms = spec.used.length ? Math.sqrt(trackSum / spec.used.length) : 0;
    var meanSq = spec.used.length ? trackSum / spec.used.length : 0;
    var apexFrac = shape.apexT / spec.hang;
    var late = apexFrac > 0.5 && shape.vyEnd < 0;
    var steeper = shape.landingAngle > p[ELEV] && shape.vyEnd < 0;
    var shrink = shape.zc1 > shape.zc0 + 0.4 && shape.ppm1 > 0 && shape.ppm1 < shape.ppm0 * 0.9;
    var groundGap = shape.worldY1 - BALL_START_HEIGHT;
    var cost = meanSq;
    if (spec.mode === "track") cost += GROUND_WEIGHT * groundGap * groundGap + (spec.landWeight || 0) * landErr * landErr;
    else cost += 260 * landErr * landErr;
    cost += 0.1 * Math.pow((p[SPEED] - 55) / 15, 2);
    cost += 0.1 * Math.pow((p[ELEV] - 14) / 6, 2);
    cost += 0.1 * Math.pow((p[BACK] - 4000) / 2000, 2);
    if (spec.mode === "track") {
      cost += 0.3 * Math.pow(p[SIDE] / 600, 2);
      cost += 0.1 * Math.pow(p[AZIM] / 8, 2);
    } else {
      cost += MARKS_AZIM_WEIGHT * Math.pow(p[AZIM] / 8, 2);
    }
    cost += 0.1 * Math.pow((p[HEIGHT] - 1.0) / 0.4, 2);
    cost += 0.1 * Math.pow(p[PITCH] / 6, 2);
    if (apexFrac < 0.5) cost += 80 * (0.5 - apexFrac);
    if (!(shape.vyEnd < 0)) cost += 120;
    if (!steeper) cost += 8 * Math.max(0, p[ELEV] - shape.landingAngle);
    if (!shrink) cost += 25;
    return {
      cost: cost,
      landErr: landErr,
      rms: rms,
      late: late,
      steeper: steeper,
      shrink: shrink,
      shape: shape,
      mode: spec.mode,
      p: p,
    };
  }

  function nelderMead(start, spec, maxIter) {
    var n = 9;
    var simplex = [start.slice()];
    var scores = [evaluate(physical(start), spec, OPT_STEPS)];
    var index;
    for (index = 0; index < n; index += 1) {
      var vertex = start.slice();
      vertex[index] += 0.55;
      simplex.push(vertex);
      scores.push(evaluate(physical(vertex), spec, OPT_STEPS));
    }
    var iter;
    for (iter = 0; iter < maxIter; iter += 1) {
      var order = simplex.map(function (_, at) { return at; });
      order.sort(function (left, right) { return scores[left].cost - scores[right].cost; });
      var nextS = new Array(n + 1);
      var nextC = new Array(n + 1);
      for (index = 0; index <= n; index += 1) {
        nextS[index] = simplex[order[index]];
        nextC[index] = scores[order[index]];
      }
      simplex = nextS;
      scores = nextC;
      if (scores[n].cost - scores[0].cost < 0.04) break;
      var centroid = new Array(n);
      for (index = 0; index < n; index += 1) {
        var sum = 0;
        var v;
        for (v = 0; v < n; v += 1) sum += simplex[v][index];
        centroid[index] = sum / n;
      }
      function moved(scaleFromWorst) {
        var point = new Array(n);
        var k;
        for (k = 0; k < n; k += 1) {
          point[k] = centroid[k] + scaleFromWorst * (centroid[k] - simplex[n][k]);
        }
        return point;
      }
      var reflected = moved(1);
      var reflectedScore = evaluate(physical(reflected), spec, OPT_STEPS);
      if (reflectedScore.cost < scores[0].cost) {
        var expanded = moved(2);
        var expandedScore = evaluate(physical(expanded), spec, OPT_STEPS);
        if (expandedScore.cost < reflectedScore.cost) {
          simplex[n] = expanded;
          scores[n] = expandedScore;
        } else {
          simplex[n] = reflected;
          scores[n] = reflectedScore;
        }
      } else if (reflectedScore.cost < scores[n - 1].cost) {
        simplex[n] = reflected;
        scores[n] = reflectedScore;
      } else {
        var outside = reflectedScore.cost < scores[n].cost;
        var contracted = new Array(n);
        var toward = outside ? reflected : simplex[n];
        for (index = 0; index < n; index += 1) {
          contracted[index] = centroid[index] + 0.5 * (toward[index] - centroid[index]);
        }
        var contractedScore = evaluate(physical(contracted), spec, OPT_STEPS);
        var better = outside ? contractedScore.cost < reflectedScore.cost : contractedScore.cost < scores[n].cost;
        if (better) {
          simplex[n] = contracted;
          scores[n] = contractedScore;
        } else {
          for (index = 1; index <= n; index += 1) {
            var shrunk = new Array(n);
            var k;
            for (k = 0; k < n; k += 1) shrunk[k] = simplex[0][k] + 0.5 * (simplex[index][k] - simplex[0][k]);
            simplex[index] = shrunk;
            scores[index] = evaluate(physical(shrunk), spec, OPT_STEPS);
          }
        }
      }
    }
    var best = 0;
    for (index = 1; index < scores.length; index += 1) {
      if (scores[index].cost < scores[best].cost) best = index;
    }
    return scores[best];
  }

  // Camera pitches that put the Initial Ball Position on the ground at
  // SEED_DEPTHS metres for a camera this high, so the seeds start where the
  // ball's ray meets the ground for this lens, not past the horizon.
  var SEED_DEPTHS = [4, 12];
  function groundPitches(height, ibpPx, picture) {
    var fy = (picture.height / 2) / Math.tan(rad(LENS_VERTICAL_FOV) / 2);
    var above = Math.atan((picture.height / 2 - ibpPx.y) / fy);
    return SEED_DEPTHS.map(function (depth) {
      var pitch = -deg(Math.atan((height - BALL_START_HEIGHT) / depth) + above);
      return Math.max(BOUNDS[PITCH][0], Math.min(BOUNDS[PITCH][1], pitch));
    });
  }

  function gridSeeds(wide, spec) {
    var speeds = [36, 50, 66];
    var elevs = [8, 13, 19];
    var spins = [3000, 6000];
    var heights = [0.8, 1.4];
    var pitches = [-3, 4];
    var seeds = [];
    var i;
    var j;
    var k;
    var h;
    var q;
    for (i = 0; i < speeds.length; i += 1) {
      for (j = 0; j < elevs.length; j += 1) {
        for (k = 0; k < spins.length; k += 1) {
          for (h = 0; h < heights.length; h += 1) {
            if (wide) pitches = groundPitches(heights[h], spec.ibpPx, spec.picture);
            for (q = 0; q < pitches.length; q += 1) {
              if (!wide) {
                seeds.push([speeds[i], elevs[j], spins[k], 0, 0, heights[h], pitches[q], LENS_VERTICAL_FOV, 0]);
                continue;
              }
              // With a track, a draw or fade and an aim left or right of the
              // camera's line are seeded too, so a curving ball is not missed.
              for (var sd = -1200; sd <= 1200; sd += 1200) {
                for (var az = -8; az <= 8; az += 8) {
                  seeds.push([speeds[i], elevs[j], spins[k], sd, az, heights[h], pitches[q], LENS_VERTICAL_FOV, 0]);
                }
              }
            }
          }
        }
      }
    }
    return seeds;
  }

  function rank(result) {
    var score = result.cost;
    if (result.mode !== "track" && result.landErr > 2.5) score += (result.landErr - 2.5) * 80;
    if (!result.late) score += 400;
    if (!result.steeper) score += 250;
    return score;
  }

  function solve(spec, from) {
    // The marks fallback keeps the PR #23 search: one grid start, 55
    // iterations. The wider search is for a fit led by the track.
    var wide = spec.mode === "track";
    var seeds = gridSeeds(wide, spec);
    var rough = [];
    var index;
    for (index = 0; index < seeds.length; index += 1) {
      rough.push(evaluate(seeds[index], spec, OPT_STEPS));
    }
    rough.sort(function (left, right) { return left.cost - right.cost; });
    var best = rough[0];
    var starts = [];
    for (index = 0; index < Math.min(wide ? GRID_STARTS : 1, rough.length); index += 1) starts.push(rough[index].p);
    var nudged = best.p.slice();
    nudged[ELEV] = Math.max(BOUNDS[ELEV][0] + 0.5, best.p[ELEV] - 5);
    nudged[BACK] = Math.min(BOUNDS[BACK][1] - 100, best.p[BACK] + 2200);
    nudged[SPEED] = Math.max(BOUNDS[SPEED][0] + 1, best.p[SPEED] - 6);
    starts.push(nudged);
    starts.push(wide ? [45, 12, 5200, 400, 4, 1.0, 2, LENS_VERTICAL_FOV, 0] : [45, 12, 5200, 0, 0, 1.0, 2, LENS_VERTICAL_FOV, 0]);
    // The landed solve also starts from the track-only solution.
    if (from) starts.push(from.slice());
    var refined = best;
    for (index = 0; index < starts.length; index += 1) {
      var run = nelderMead(encode(starts[index]), spec, wide ? NM_ITER : 55);
      if (rank(run) < rank(refined)) refined = run;
    }
    var fine = evaluate(refined.p, spec, 160);
    if (rank(fine) < rank(refined) || fine.landErr <= refined.landErr) refined = fine;
    return refined;
  }

  function collectSamples(points, itFrame, endFrame, frameRate, width, height) {
    var samples = [];
    var index;
    for (index = 0; index < points.length; index += 1) {
      var point = points[index];
      if (point.frame <= itFrame || point.frame > endFrame) continue;
      var t = (point.frame - itFrame) * frameRate.denominator / frameRate.numerator;
      samples.push({
        frame: point.frame,
        t: t,
        x: point.x * width,
        y: point.y * height,
        corrected: !!point.corrected,
      });
    }
    return samples;
  }

  // A Customer-corrected position is the position the fit must use for
  // that frame, so it is never dropped as an outlier.
  function keepCorrected(gated) {
    var back = gated.dropped.filter(function (sample) { return sample.corrected; });
    if (!back.length) return gated;
    var kept = gated.kept.concat(back).sort(function (left, right) { return left.frame - right.frame; });
    var dropped = gated.dropped.filter(function (sample) { return !sample.corrected; });
    return { kept: kept, dropped: dropped };
  }

  function profileOf(camera, flight, hang) {
    var count = 21;
    var rows = [];
    var index;
    for (index = 0; index <= count; index += 1) {
      var t = hang * index / count;
      var seen = pixelAt(camera, flight, t);
      if (!seen) continue;
      rows.push({
        t: t,
        worldY: seen.state[1],
        worldX: seen.state[0],
        worldZ: seen.state[2],
        depth: seen.zc,
        x: seen.x,
        y: seen.y,
      });
    }
    return rows;
  }

  function fitOnce(options, ignoreTrack) {
    var ibp = options.ibp;
    var ll = options.ll;
    var itFrame = options.itFrame;
    var hang = options.hang;
    var frameRate = options.frameRate;
    var picture = options.pictureSize;
    var width = picture.width;
    var height = picture.height;
    var endFrame = landingFrame(itFrame, hang, frameRate, options.frameCount);
    var ibpPx = { x: ibp.x * width, y: ibp.y * height };
    var llPx = { x: ll.x * width, y: ll.y * height };
    var raw = collectSamples(trackList(options.track), itFrame, endFrame, frameRate, width, height);
    var gated = ignoreTrack ? { kept: [], dropped: raw } : keepCorrected(dropOutliers(raw));
    var mode = gated.kept.length >= MIN_TRACK ? "track" : "marks";
    var spec = {
      picture: { width: width, height: height },
      ibpPx: ibpPx,
      llPx: llPx,
      hang: hang,
      used: gated.kept,
      mode: mode,
    };
    var solved = solve(spec);
    if (mode === "track") {
      var landed = solve({
        picture: spec.picture,
        ibpPx: ibpPx,
        llPx: llPx,
        hang: hang,
        used: gated.kept,
        mode: mode,
        landWeight: TRACK_LAND_WEIGHT,
      }, solved.p);
      var follows = landed.rms <= solved.rms + TRACK_LAND_SLACK_PX || landed.rms <= TRACK_RMS_LIMIT_PX;
      if (landed.landErr < solved.landErr && follows) solved = landed;
    }
    var camera = cameraOf(solved.p, spec.picture);
    var flight = fly(solved.p, camera, ibpPx, hang, Math.max(160, Math.round(hang / 0.004)));
    var shape = shapeOf(camera, flight, hang) || solved.shape;
    var tick = frameRate.denominator / frameRate.numerator;
    var lastTracked = mode === "track" ? gated.kept[gated.kept.length - 1].frame : itFrame;
    if (lastTracked >= endFrame) lastTracked = endFrame - 1;
    var joinT = (lastTracked - itFrame) * tick;
    var endSeen = pixelAt(camera, flight, hang);
    var gap = endSeen ? { x: llPx.x - endSeen.x, y: llPx.y - endSeen.y } : { x: 0, y: 0 };
    var points = [];
    var frame;
    var worldApexFrame = itFrame;
    var apexWorld = -Infinity;
    for (frame = itFrame; frame <= endFrame; frame += 1) {
      var point;
      if (frame === itFrame) {
        point = { frame: frame, x: ibp.x, y: ibp.y };
      } else if (frame === endFrame) {
        point = { frame: frame, x: ll.x, y: ll.y };
      } else {
        var t = (frame - itFrame) * tick;
        if (t > hang) t = hang;
        var seen = pixelAt(camera, flight, t);
        if (!seen) {
          point = { frame: frame, x: ibp.x, y: ibp.y };
        } else {
          var px = seen.x;
          var py = seen.y;
          if (frame > lastTracked) {
            var u = (t - joinT) / (hang - joinT);
            var w = u * u * (3 - 2 * u);
            px += gap.x * w;
            py += gap.y * w;
          }
          point = { frame: frame, x: px / width, y: py / height };
          if (seen.state[1] > apexWorld) {
            apexWorld = seen.state[1];
            worldApexFrame = frame;
          }
        }
      }
      points.push(point);
    }
    var launchAngle = solved.p[ELEV];
    var landingAngle = shape ? shape.landingAngle : launchAngle;
    var worldApexTime = shape ? shape.apexT : (worldApexFrame - itFrame) * tick;
    var depth = groundDepth(camera, ibpPx);
    var outlierFrames = [];
    var index;
    for (index = 0; index < gated.dropped.length; index += 1) {
      outlierFrames.push(gated.dropped[index].frame);
    }
    return deepFreeze({
      startFrame: itFrame,
      endFrame: endFrame,
      frameRate: {
        numerator: frameRate.numerator,
        denominator: frameRate.denominator,
      },
      pictureSize: { width: width, height: height },
      points: points,
      params: {
        mode: mode,
        launchSpeed: solved.p[SPEED],
        launchAngle: launchAngle,
        backspin: solved.p[BACK],
        sidespin: solved.p[SIDE],
        direction: solved.p[AZIM],
        camera: {
          height: solved.p[HEIGHT],
          pitch: solved.p[PITCH],
          verticalFov: LENS_VERTICAL_FOV,
          ballDepth: depth,
          lensFixed: true,
        },
        apexFrame: worldApexFrame,
        worldApexTime: worldApexTime,
        landingFrame: endFrame,
        lastTrackedFrame: mode === "track" ? lastTracked : null,
        hangTime: hang,
        landingAngle: landingAngle,
        lateApex: !!(shape && shape.apexT > hang * 0.5),
        steeperDescent: !!(shape && shape.landingAngle > launchAngle && shape.vyEnd < 0),
        perspectiveShrink: !!(shape && shape.ppm1 < shape.ppm0 && shape.zc1 > shape.zc0),
        groundGapAtHang: shape ? shape.worldY1 - BALL_START_HEIGHT : null,
        blendGapPx: Math.sqrt(gap.x * gap.x + gap.y * gap.y),
        landingErrorPx: solved.landErr,
        rmsPx: solved.rms,
        trackPointsUsed: gated.kept.length,
        outliersDropped: gated.dropped.length,
        outlierFrames: outlierFrames,
        trackedCount: raw.length,
        units: UNITS,
        profile: profileOf(camera, flight, hang),
      },
    });
  }

  // The Hang Times the estimate may give for these marks.
  function hangRange(ibp, ll) {
    var far = ibp.y - ll.y >= FAR_LANDING_RISE;
    return { lo: far ? HANG_MIN_FAR_SECONDS : HANG_MIN_NEAR_SECONDS, hi: HANG_MAX_SECONDS, far: far };
  }

  // What is wrong with a fitted flight, if anything (see the constants).
  function problemsOf(result) {
    var params = result.params;
    var height = result.pictureSize.height;
    var points = result.points;
    var first = points[0];
    var last = points[points.length - 1];
    var top = Infinity;
    var index;
    for (index = 1; index < points.length - 1; index += 1) top = Math.min(top, points[index].y);
    var problems = [];
    if (!(top < Math.min(first.y, last.y) - APEX_MARGIN)) problems.push("no-apex");
    if (params.blendGapPx > GAP_LIMIT * height) problems.push("lands-off");
    if (params.trackPointsUsed > 0 && params.rmsPx > TRACK_SANE_RMS * height) problems.push("off-track");
    return problems;
  }

  // A failed or unusable track is a failure. The flight is not guessed
  // from the Initial Ball Position and the Landing Location.
  function failedFit(options, reason) {
    var itFrame = options.itFrame;
    var frameRate = options.frameRate;
    var hang = options.hang > 0 ? options.hang : HANG_PRIOR_SECONDS;
    var endFrame = landingFrame(itFrame, hang, frameRate, options.frameCount);
    return deepFreeze({
      failed: true,
      reason: reason,
      startFrame: itFrame,
      endFrame: endFrame,
      frameRate: {
        numerator: frameRate.numerator,
        denominator: frameRate.denominator,
      },
      pictureSize: {
        width: options.pictureSize.width,
        height: options.pictureSize.height,
      },
      points: [],
      params: {
        mode: "failed",
        failed: true,
        reason: reason,
        trackedCount: trackList(options.track).length,
        trackPointsUsed: 0,
        units: UNITS,
      },
    });
  }

  // Why a track cannot be used for the fit, or "" when it can.
  // The fit uses the direction of the initial impact, the detectable
  // frames, and the landing point.
  function leadProblem(options) {
    var list = trackList(options.track);
    if (!list.length) return "signature-not-detected";
    if (options.track && options.track.leads === false) return "not-leading";
    if (list.length < LEAD_POINTS) return "short";
    var first = list[0];
    var later = list[LEAD_POINTS - 1];
    // One stray first point is dropped later. Judge the rise from the
    // path that follows it when that point sits far from the next one.
    if (list[1] && Math.hypot(first.x - list[1].x, first.y - list[1].y) > 0.2) {
      first = list[1];
      later = list[Math.min(list.length - 1, LEAD_POINTS)];
    }
    if (!(first.y < options.ibp.y) || !(later.y < first.y)) return "not-rising";
    return "";
  }

  function fit(options) {
    var notLeading = leadProblem(options);
    if (notLeading) return failedFit(options, notLeading);
    var result = fitOnce(options, false);
    if (result.params.trackPointsUsed < MIN_TRACK) return failedFit(options, "unusable-track");
    var problems = problemsOf(result);
    // A usable track is fitted to the detected frames and the landing
    // point. A flight that misses the landing is still that fit, blended
    // onto the landing point. A track that is not a flight fails.
    var unusable = problems.filter(function (problem) { return problem !== "lands-off"; });
    if (unusable.length) return failedFit(options, unusable.join(","));
    return result;
  }

  /*
   * Hang Time estimate (PM, 4 Dec 2026, 8:24 AM ET). The same fit is run
   * at a coarse set of Hang Times, 0.5 s to 10 s, then in 0.1 s steps
   * around the best. The estimate is the Hang Time at which the fitted
   * flight, the one that follows the tracked positions and comes down to
   * the ground at Hang Time, comes down nearest the Landing Location in
   * the picture (the gap the blend has to close, plus the track error).
   * The ball is still in the air on its last tracked frame, so the
   * estimate is never shorter than that, and it lands before the Clip
   * ends, so it is never longer than the time left after Impact Timing.
   * It is an estimate for the Customer to change. Returns the estimate in
   * tenths of a second and the fit at that Hang Time.
   */
  function estimateHang(options) {
    var cache = {};
    var floor = 1;
    // A track that may not lead (a club head, a few points) does not set
    // the shortest Hang Time either.
    var list = leadProblem(options) ? [] : trackList(options.track);
    if (leadProblem(options)) {
      var failed = failedFit(Object.assign({}, options, { hang: options.hang || HANG_PRIOR_SECONDS }), leadProblem(options));
      return { seconds: null, tenths: null, failed: true, flightFit: failed };
    }
    if (list.length) {
      var lastFrame = list[list.length - 1].frame;
      var tick = options.frameRate.denominator / options.frameRate.numerator;
      floor = Math.max(1, Math.floor((lastFrame - options.itFrame) * tick * 10) + 1);
    }
    // A plausible Hang Time for these marks; the track's last frame may
    // not push the estimate past it (a track stuck on a bright spot).
    var range = hangRange(options.ibp, options.ll);
    floor = Math.min(floor, range.hi * 10);
    floor = Math.max(floor, range.lo * 10);
    function at(tenths) {
      if (cache[tenths]) return cache[tenths];
      var copy = {};
      Object.keys(options).forEach(function (key) { copy[key] = options[key]; });
      copy.hang = tenths / 10;
      var result = fit(copy);
      if (result.failed) {
        cache[tenths] = { tenths: tenths, score: Infinity, flightFit: result, sane: false, failed: true };
        return cache[tenths];
      }
      var score = result.params.blendGapPx + result.params.rmsPx;
      cache[tenths] = { tenths: tenths, score: score, flightFit: result, sane: !problemsOf(result).length };
      return cache[tenths];
    }
    // The ball lands before the Clip ends: a longer Hang Time would put
    // the landing past the last frame.
    var ceiling = 100;
    if (options.frameCount) {
      var spare = (options.frameCount - options.itFrame) * options.frameRate.denominator / options.frameRate.numerator;
      ceiling = Math.min(100, Math.floor(spare * 10));
    }
    ceiling = Math.min(ceiling, range.hi * 10);
    // A Clip that ends before the shortest plausible Hang Time: the
    // landing has to be in the Clip, so the end of the Clip wins.
    if (ceiling < floor) floor = Math.max(1, ceiling);
    // Many Hang Times can fit a short track about equally well (a nearer,
    // slower ball or a farther, faster one), and the scores wobble by about
    // a pixel from one solve to the next. So among the Hang Times scoring
    // within HANG_TIE_PX of the best, with the line still on the tracked
    // ball, the one nearest HANG_PRIOR_SECONDS (iron and hybrid shots) is
    // taken. A clearly better score always wins.
    // Sane flights that follow the track come first; the landing-only
    // flights that replaced a rejected track fit come after them (their
    // scores, with no track to miss, would otherwise always win).
    function pick(rows) {
      var sane = rows.filter(function (row) { return row.sane; });
      if (sane.length) rows = sane;
      var led = rows.filter(function (row) { return !row.flightFit.params.trackRejected; });
      if (led.length) rows = led;
      var top = null;
      rows.forEach(function (row) {
        if (!top || row.score < top.score) top = row;
      });
      var chosen = top;
      rows.forEach(function (row) {
        if (row.score > top.score + HANG_TIE_PX) return;
        if (row.flightFit.params.rmsPx > TRACK_RMS_LIMIT_PX) return;
        var off = Math.abs(row.tenths / 10 - HANG_PRIOR_SECONDS);
        var chosenOff = Math.abs(chosen.tenths / 10 - HANG_PRIOR_SECONDS);
        var nearer = off < chosenOff - 1e-9 || (Math.abs(off - chosenOff) <= 1e-9 && row.score < chosen.score);
        if (chosen.flightFit.params.rmsPx > TRACK_RMS_LIMIT_PX || nearer) chosen = row;
      });
      return chosen;
    }
    var coarse = [];
    var tenths;
    for (tenths = Math.ceil(floor / 5) * 5; tenths <= ceiling; tenths += 5) {
      var row = at(Math.min(ceiling, Math.max(floor, tenths)));
      if (coarse.indexOf(row) < 0) coarse.push(row);
    }
    if (!coarse.length) coarse.push(at(ceiling));
    var best = pick(coarse);
    var centre = best.tenths;
    var near = [];
    for (tenths = Math.max(floor, centre - 4); tenths <= Math.min(ceiling, centre + 4); tenths += 1) near.push(at(tenths));
    best = pick(near);
    // Nothing usable anywhere: fail. Do not guess a path from the marks.
    if (!best || best.failed || !best.sane) {
      var why = best && best.flightFit && best.flightFit.reason ? best.flightFit.reason : "unusable-track";
      var failedHang = failedFit(Object.assign({}, options, { hang: options.hang || HANG_PRIOR_SECONDS }), why);
      return { seconds: null, tenths: null, failed: true, flightFit: failedHang };
    }
    return { seconds: best.tenths / 10, tenths: best.tenths, flightFit: best.flightFit };
  }

  /*
   * One flight with given launch and camera, seen frame by frame. For
   * tests that need a known flight: no fitting, no blend.
   */
  function simulate(options) {
    var picture = options.pictureSize;
    var p = [
      options.launchSpeed, options.launchAngle, options.backspin, options.sidespin || 0,
      options.direction || 0, options.cameraHeight, options.cameraPitch, LENS_VERTICAL_FOV, 0,
    ];
    var camera = cameraOf(p, picture);
    var ibpPx = { x: options.ibp.x * picture.width, y: options.ibp.y * picture.height };
    var tick = options.frameRate.denominator / options.frameRate.numerator;
    var flight = fly(p, camera, ibpPx, options.seconds, Math.max(160, Math.round(options.seconds / 0.004)));
    if (!flight) return null;
    var rows = [];
    var frame;
    var groundTime = null;
    for (frame = 0; frame * tick <= options.seconds; frame += 1) {
      var seen = pixelAt(camera, flight, frame * tick);
      if (!seen) break;
      if (groundTime === null && frame > 0 && seen.state[1] <= BALL_START_HEIGHT) groundTime = frame * tick;
      rows.push({ frame: options.itFrame + frame, x: seen.x / picture.width, y: seen.y / picture.height, worldY: seen.state[1] });
    }
    return { points: rows, groundTime: groundTime };
  }

  // One full reference shot, integrated with the same RK4 model and
  // projected by the same pinhole camera. Used to show the shape the
  // forces produce when the hang is the whole flight: apex after the
  // midpoint, a steeper descent than the launch, and a shrinking
  // picture scale as the ball goes away.
  function referenceFlight() {
    var picture = { width: 1920, height: 1080 };
    var hang = 3.4;
    var p = [36, 20, 4500, 0, 0, 1.5, -8, 32, 10];
    var camera = cameraOf(p, picture);
    var pixel = { x: 960, y: 620 };
    var flight = fly(p, camera, pixel, hang, 400);
    var shape = shapeOf(camera, flight, hang);
    return {
      hang: hang,
      launchAngle: p[ELEV],
      landingAngle: shape.landingAngle,
      apexTime: shape.apexT,
      lateApex: shape.apexT > hang * 0.5,
      steeperDescent: shape.landingAngle > p[ELEV] && shape.vyEnd < 0,
      perspectiveShrink: shape.zc1 > shape.zc0 && shape.ppm1 < shape.ppm0,
      depthStart: shape.zc0,
      depthEnd: shape.zc1,
      pixelPerMetreStart: shape.ppm0,
      pixelPerMetreEnd: shape.ppm1,
    };
  }

  return {
    MASS: MASS,
    DIAMETER: DIAMETER,
    RHO: RHO,
    GRAVITY: GRAVITY,
    fit: fit,
    estimateHang: estimateHang,
    problemsOf: problemsOf,
    // The track-led fit without the sanity check, for the blend tests.
    fitTrackLed: function (options) { return fitOnce(options, false); },
    hangRange: hangRange,
    simulate: simulate,
    UNITS: UNITS,
    LENS_VERTICAL_FOV: LENS_VERTICAL_FOV,
    landingFrame: landingFrame,
    dropOutliers: dropOutliers,
    referenceFlight: referenceFlight,
  };
}));
