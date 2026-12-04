/*
 * Physics flight model. Pure. No DOM.
 *
 * The Traice is the projection of one real ball flight. The ball has the
 * mass and size of a golf ball. Gravity, aerodynamic drag and spin lift
 * (Magnus) act on it. The flight is integrated with RK4. A locked tripod
 * camera, down the line behind the golfer, is a pinhole. Its height,
 * pitch, vertical field of view and the ball's depth at impact are fitted
 * with the launch, so the 3D flight lands in the picture.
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
 * Unknowns, each kept inside a fixed bound: launch speed, launch angle,
 * backspin, sidespin, direction (azimuth), camera height, camera pitch,
 * vertical field of view, ball depth. A short grid, then Nelder–Mead
 * from a few starts. No random numbers.
 *
 * Outliers in the ball track are dropped first, against a provisional
 * quadratic in time (a RANSAC-style set of three-point fits, then a
 * residual gate). The physics fit uses the points that remain.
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

  var BOUNDS = [
    [22, 68],
    [8, 36],
    [800, 9000],
    [-800, 800],
    [-18, 18],
    [1.0, 2.0],
    [-16, -1],
    [16, 55],
    [4, 40],
  ];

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

  function dropOutliers(samples) {
    if (samples.length < 6) {
      return { kept: samples, dropped: [] };
    }
    var best = null;
    var n = samples.length;
    var step = Math.max(1, Math.floor(n / 7));
    var i;
    var j;
    for (i = 0; i < n - 2; i += step) {
      for (j = i + step; j < n - 1; j += step) {
        var k = Math.min(n - 1, j + step);
        if (k <= j) continue;
        var subset = [samples[i], samples[j], samples[k]];
        var cx = fitQuadratic(subset, "x");
        var cy = fitQuadratic(subset, "y");
        if (!cx || !cy) continue;
        var residuals = residualOf(samples, cx, cy);
        var inliers = countInliers(residuals, 12);
        if (!best || inliers > best.inliers) {
          best = { cx: cx, cy: cy, inliers: inliers, residuals: residuals };
        }
      }
    }
    var ends = [samples[0], samples[Math.floor(n / 2)], samples[n - 1]];
    var endX = fitQuadratic(ends, "x");
    var endY = fitQuadratic(ends, "y");
    if (endX && endY) {
      var endResiduals = residualOf(samples, endX, endY);
      var endCount = countInliers(endResiduals, 12);
      if (!best || endCount > best.inliers) {
        best = { cx: endX, cy: endY, inliers: endCount, residuals: endResiduals };
      }
    }
    if (!best || best.inliers < 4) {
      return { kept: samples, dropped: [] };
    }
    var pool = [];
    for (i = 0; i < n; i += 1) {
      if (best.residuals[i] <= 12) pool.push(samples[i]);
    }
    if (pool.length < 4) return { kept: samples, dropped: [] };
    var refX = fitQuadratic(pool, "x");
    var refY = fitQuadratic(pool, "y");
    if (!refX || !refY) return { kept: samples, dropped: [] };
    var refined = residualOf(samples, refX, refY);
    var gate = Math.max(8, 3.5 * median(refined));
    var kept = [];
    var dropped = [];
    for (i = 0; i < n; i += 1) {
      if (refined[i] > gate) dropped.push(samples[i]);
      else kept.push(samples[i]);
    }
    if (kept.length < 4) return { kept: samples, dropped: [] };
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

  function initialState(p, camera, pixel) {
    var origin = launchPoint(camera, pixel, p[DEPTH]);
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
    var samples = 25;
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
    var camera = cameraOf(p, spec.picture);
    var flight = fly(p, camera, spec.ibpPx, spec.hang, steps);
    var shape = shapeOf(camera, flight, spec.hang);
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
    var late = apexFrac > 0.5 && apexFrac < 0.8 && shape.vyEnd < 0;
    var steeper = shape.landingAngle > p[ELEV] && shape.vyEnd < 0;
    var shrink = shape.zc1 > shape.zc0 + 0.4 && shape.ppm1 > 0 && shape.ppm1 < shape.ppm0 * 0.9;
    var cost = meanSq + 260 * landErr * landErr;
    cost += 0.35 * Math.pow((p[SPEED] - 40) / 12, 2);
    cost += 0.25 * Math.pow((p[ELEV] - 16) / 6, 2);
    cost += 0.2 * Math.pow((p[BACK] - 3400) / 1500, 2);
    cost += 0.7 * Math.pow(p[SIDE] / 400, 2);
    cost += 0.15 * Math.pow(p[AZIM] / 8, 2);
    cost += 0.12 * Math.pow((p[HEIGHT] - 1.5) / 0.3, 2);
    cost += 0.15 * Math.pow((p[PITCH] + 7) / 4, 2);
    cost += 0.08 * Math.pow((p[FOV] - 32) / 8, 2);
    cost += 0.12 * Math.pow((p[DEPTH] - 12) / 8, 2);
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

  function gridSeeds() {
    var speeds = [30, 38, 48];
    var elevs = [14, 20, 26];
    var depths = [8, 16];
    var pitches = [-6, -10];
    var seeds = [];
    var i;
    var j;
    var k;
    var p;
    for (i = 0; i < speeds.length; i += 1) {
      for (j = 0; j < elevs.length; j += 1) {
        for (k = 0; k < depths.length; k += 1) {
          for (p = 0; p < pitches.length; p += 1) {
            seeds.push([speeds[i], elevs[j], 3600, 0, 2, 1.5, pitches[p], 32, depths[k]]);
          }
        }
      }
    }
    seeds.push([34, 18, 5000, 0, 4, 1.4, -8, 28, 12]);
    seeds.push([42, 14, 2800, 0, -3, 1.6, -5, 36, 20]);
    return seeds;
  }

  function rank(result) {
    var score = result.cost;
    if (result.landErr > 2.5) score += (result.landErr - 2.5) * 80;
    if (!result.late) score += 400;
    if (!result.steeper) score += 250;
    if (!result.shrink) score += 250;
    return score;
  }

  function solve(spec) {
    var seeds = gridSeeds();
    var best = null;
    var index;
    for (index = 0; index < seeds.length; index += 1) {
      var rough = evaluate(seeds[index], spec, OPT_STEPS);
      if (!best || rough.cost < best.cost) best = rough;
    }
    var starts = [best.p];
    var nudged = best.p.slice();
    nudged[ELEV] = Math.max(BOUNDS[ELEV][0] + 0.5, best.p[ELEV] - 5);
    nudged[BACK] = Math.min(BOUNDS[BACK][1] - 100, best.p[BACK] + 2200);
    nudged[SPEED] = Math.max(BOUNDS[SPEED][0] + 1, best.p[SPEED] - 6);
    starts.push(nudged);
    starts.push([32, 22, 5200, 0, 3, 1.45, -9, 30, 12]);
    var refined = best;
    for (index = 0; index < starts.length; index += 1) {
      var run = nelderMead(encode(starts[index]), spec, 55);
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
      });
    }
    return samples;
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

  function fit(options) {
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
    var gated = dropOutliers(raw);
    var spec = {
      picture: { width: width, height: height },
      ibpPx: ibpPx,
      llPx: llPx,
      hang: hang,
      used: gated.kept,
    };
    var solved = solve(spec);
    var camera = cameraOf(solved.p, spec.picture);
    var flight = fly(solved.p, camera, ibpPx, hang, Math.max(160, Math.round(hang / 0.004)));
    var shape = shapeOf(camera, flight, hang) || solved.shape;
    var points = [];
    var frame;
    var apexFrame = itFrame;
    var apexWorld = -Infinity;
    for (frame = itFrame; frame <= endFrame; frame += 1) {
      var point;
      if (frame === itFrame) {
        point = { frame: frame, x: ibp.x, y: ibp.y };
      } else if (frame === endFrame) {
        point = { frame: frame, x: ll.x, y: ll.y };
      } else {
        var t = (frame - itFrame) * frameRate.denominator / frameRate.numerator;
        if (t > hang) t = hang;
        var seen = pixelAt(camera, flight, t);
        if (!seen) {
          point = { frame: frame, x: ibp.x, y: ibp.y };
        } else {
          point = { frame: frame, x: seen.x / width, y: seen.y / height };
          if (seen.state[1] > apexWorld) {
            apexWorld = seen.state[1];
            apexFrame = frame;
          }
        }
      }
      points.push(point);
    }
    var launchAngle = solved.p[ELEV];
    var landingAngle = shape ? shape.landingAngle : launchAngle;
    var apexTime = shape ? shape.apexT : hang * 0.6;
    if (shape && (apexFrame === itFrame || apexFrame === endFrame)) {
      apexFrame = itFrame + Math.round((endFrame - itFrame) * (apexTime / hang));
      if (apexFrame <= itFrame) apexFrame = itFrame + 1;
      if (apexFrame >= endFrame) apexFrame = endFrame - 1;
    }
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
        launchSpeed: solved.p[SPEED],
        launchAngle: launchAngle,
        backspin: solved.p[BACK],
        sidespin: solved.p[SIDE],
        direction: solved.p[AZIM],
        camera: {
          height: solved.p[HEIGHT],
          pitch: solved.p[PITCH],
          verticalFov: solved.p[FOV],
          ballDepth: solved.p[DEPTH],
        },
        apexFrame: apexFrame,
        landingFrame: endFrame,
        apexTime: apexTime,
        hangTime: hang,
        landingAngle: landingAngle,
        lateApex: !!(shape && shape.apexT > hang * 0.5),
        steeperDescent: !!(shape && shape.landingAngle > launchAngle),
        perspectiveShrink: !!(shape && shape.ppm1 < shape.ppm0 && shape.zc1 > shape.zc0),
        landingErrorPx: solved.landErr,
        rmsPx: solved.rms,
        trackPointsUsed: gated.kept.length,
        outliersDropped: gated.dropped.length,
        outlierFrames: outlierFrames,
        trackedCount: raw.length,
        profile: profileOf(camera, flight, hang),
      },
    });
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
    landingFrame: landingFrame,
    dropOutliers: dropOutliers,
    referenceFlight: referenceFlight,
  };
}));
