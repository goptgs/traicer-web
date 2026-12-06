/*
 * Synthetic golf balls for the ball-tracker tests (PM, 5 Dec 2026). Pure
 * code, no images or video, and seeded, so every run draws the same balls.
 *
 * A ball is a sphere with a base colour and features painted on it:
 * belts (stripes round the ball), spots (blotches, dots, the pads of a paw).
 * It lies still and sharp until Impact Timing, then flies up the picture
 * spinning at its own rate, shrinking with distance and smeared by motion
 * blur. A feature on the far side of the ball (hidden: true) is not seen at
 * rest and turns into view in flight. The tracker is never told any design.
 *
 * Nothing here is the tracker: it is the scene it is tested on.
 */
"use strict";

const W = 640;
const H = 360;
// Geometry below was drawn at 216 rows; S carries it to this picture.
const S = H / 216;
const IT = 20;
const FRAMES = 18;

function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function unit(v) {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
}

function hsv(h, s, v) {
  const i = Math.floor(h * 6) % 6;
  const f = h * 6 - Math.floor(h * 6);
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  const c = [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i];
  return c.map((x) => Math.round(x * 255));
}

// Named designs, a handful of fixed cases (Jim's reference balls).
const WHITE = [240, 240, 236];
function belt(axis, off, w, color) { return { axis: unit(axis), off, w, color }; }
function spot(c, ang, color) { return { c: unit(c), cos: Math.cos(ang), color }; }
function paw(c, scale, color) {
  const centre = unit(c);
  const u = unit([centre[1], -centre[0], 0.001]);
  const v = unit([centre[1] * u[2] - centre[2] * u[1], centre[2] * u[0] - centre[0] * u[2], centre[0] * u[1] - centre[1] * u[0]]);
  const at = (a, b) => unit([centre[0] + a * u[0] + b * v[0], centre[1] + a * u[1] + b * v[1], centre[2] + a * u[2] + b * v[2]]);
  return [
    spot(at(0, -0.04 * scale), 0.2 * scale, color),
    spot(at(-0.2 * scale, 0.14 * scale), 0.09 * scale, color),
    spot(at(-0.07 * scale, 0.26 * scale), 0.09 * scale, color),
    spot(at(0.07 * scale, 0.26 * scale), 0.09 * scale, color),
    spot(at(0.2 * scale, 0.14 * scale), 0.09 * scale, color),
  ];
}
const DOT_BELT = [];
for (let i = 0; i < 14; i += 1) {
  for (const row of [-0.16, -0.08]) {
    DOT_BELT.push(spot([Math.cos(i * 0.45 - 1.4), row + 0.3, Math.sin(i * 0.45 - 1.4) + 1.2], 0.07, [20, 20, 20]));
  }
}
const NAMED = {
  "red-white-blue flag": { base: WHITE, belts: [belt([0.1, 1, 0.2], 0.18, 0.14, [200, 30, 40]), belt([0.1, 1, 0.2], -0.2, 0.14, [30, 50, 150])], spots: [] },
  "white, light-blue band": { base: WHITE, belts: [belt([0.2, 1, 0.3], 0.1, 0.3, [70, 160, 225])], spots: [] },
  "matte pink": { base: [235, 85, 165], belts: [], spots: [spot([0.2, 0.3, 1], 0.1, [40, 20, 30])] },
  "white, black dots": { base: WHITE, belts: [], spots: DOT_BELT },
  "white, orange band": { base: WHITE, belts: [belt([0.2, 1, 0.3], 0.1, 0.3, [240, 120, 20])], spots: [] },
  "fluorescent yellow": { base: [222, 245, 40], belts: [], spots: [] },
  "solid orange": { base: [240, 120, 30], belts: [], spots: [] },
  "blue and white swirl": { base: WHITE, belts: [], spots: [spot([0.8, 0.4, 0.5], 0.8, [40, 90, 190]), spot([-0.6, -0.5, 0.6], 0.6, [60, 110, 200]), spot([0.1, -0.9, 0.3], 0.5, [30, 70, 170])] },
  "white, one thin stripe": { base: WHITE, belts: [belt([0.3, 1, 0.1], 0.05, 0.035, [60, 60, 70])], spots: [] },
  "white, paw on the far side": { base: WHITE, belts: [], spots: paw([0.1, 0.1, -1], 1.6, [30, 30, 40]), hidden: true },
  "white, paw in view then away": { base: WHITE, belts: [], spots: paw([0.15, 0.1, 1], 1.4, [30, 30, 40]) },
  "yellow, stripe on the far side": { base: [250, 220, 50], belts: [belt([0.4, 0.2, 1], 0.0, 0.12, [40, 40, 140])], spots: [], hidden: true },
};

// A random ball: base colour, stripes, blotches, small marks, and with some
// chance a marking on the far side.
function randomDesign(r) {
  const white = r() < 0.35;
  const base = white ? [235 + Math.round(r() * 15), 235 + Math.round(r() * 15), 225 + Math.round(r() * 25)] : hsv(r(), 0.25 + 0.75 * r(), 0.6 + 0.4 * r());
  const ink = () => hsv(r(), r() < 0.4 ? 0.1 : 0.4 + 0.6 * r(), r() < 0.4 ? 0.1 + 0.2 * r() : 0.5 + 0.5 * r());
  const rv = () => [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1];
  const belts = [];
  const spots = [];
  const stripes = Math.floor(r() * 3);
  for (let i = 0; i < stripes; i += 1) belts.push(belt(rv(), (r() - 0.5) * 0.8, 0.03 + 0.2 * r(), ink()));
  const blotches = Math.floor(r() * 4);
  for (let i = 0; i < blotches; i += 1) spots.push(spot(rv(), 0.25 + 0.7 * r(), ink()));
  const marks = Math.floor(r() * 5);
  for (let i = 0; i < marks; i += 1) {
    const c = rv();
    if (r() < 0.3) paw(c, 0.8 + r(), ink()).forEach((s) => spots.push(s));
    else spots.push(spot(c, 0.06 + 0.12 * r(), ink()));
  }
  let hidden = false;
  if (r() < 0.4) {
    // A marking that cannot be seen from the front at rest.
    hidden = true;
    const far = unit([r() * 0.6 - 0.3, r() * 0.6 - 0.3, -1]);
    if (r() < 0.5) paw(far, 1 + r(), ink()).forEach((s) => spots.push(s));
    else belts.push(belt(far, 0, 0.05 + 0.12 * r(), ink()));
  }
  return { base, belts, spots, hidden };
}

function texture(design, p) {
  let colour = design.base;
  for (const b of design.belts) {
    if (Math.abs(p[0] * b.axis[0] + p[1] * b.axis[1] + p[2] * b.axis[2] - b.off) < b.w) colour = b.color;
  }
  for (const s of design.spots) {
    if (p[0] * s.c[0] + p[1] * s.c[1] + p[2] * s.c[2] > s.cos) colour = s.color;
  }
  return colour;
}

// Background pictures: static, with a few frames of noise. "sky": grass
// below a horizon and sky above it. "grass": grass all the way up.
function backgrounds(kind, grass, r) {
  const horizon = kind === "sky" ? Math.round(0.6 * H) : -1;
  const frames = [];
  for (let n = 0; n < 4; n += 1) {
    const data = new Uint8ClampedArray(W * H * 4);
    let seed = 1234 + n * 77;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
        const noise = ((seed >>> 16) % 15) - 7;
        const o = (y * W + x) * 4;
        let c;
        if (y < horizon) {
          const t = y / horizon;
          c = [70 + 80 * t, 140 + 60 * t, 235 - 10 * t];
          if (Math.hypot(x - 280 * S, (y - 40 * S) * 2.4) < 40 * S) c = [240, 244, 250];
        } else {
          const stripe = (Math.floor(x / (14 * S)) % 2) * 8;
          c = [grass[0] + stripe, grass[1] + stripe, grass[2] + stripe / 2];
        }
        data[o] = c[0] + noise;
        data[o + 1] = c[1] + noise;
        data[o + 2] = c[2] + noise;
        data[o + 3] = 255;
      }
    }
    frames.push(data);
  }
  return frames;
}

// One scene: where the ball is and how big at each frame, from a seeded
// draw of its size, speed and spin.
function makeScene(options) {
  const r = rng(options.seed);
  const design = options.design || randomDesign(r);
  const spin = (options.spin !== undefined ? options.spin : r() * 300) * Math.PI / 180;
  const axis = unit([r() - 0.5, r() * 0.6 + 0.4, r() - 0.5]);
  const r0 = options.radius;
  const seed = { x: Math.round(150 * S + r() * 80 * S), y: Math.round((options.sky ? 0.9 : 0.8) * H) };
  const speed0 = (options.speed || 0.07) * H;
  const grass = options.grass || (r() < 0.5 ? [52, 104, 44] : [100, 175, 45]);
  const frames = backgrounds(options.sky ? "sky" : "grass", grass, r);
  const dir = (r() - 0.5) * 0.3;
  const states = [];
  let x = seed.x;
  let y = seed.y;
  for (let f = 0; f <= IT + FRAMES; f += 1) {
    const k = Math.max(0, f - IT);
    const s = k === 0 ? 0 : speed0 * Math.pow(0.88, k - 1);
    if (k > 0) {
      x += s * dir;
      y -= s;
    }
    states.push({ x, y, s, r: r0 * (0.45 + 0.55 * Math.exp(-k / 12)), angle: spin * k });
  }
  // club: the club head's speed in picture units a frame (left, up);
  // flies: false for a ball that never shows in flight (only the club
  // head leaves the mark).
  const club = options.club || { left: 3, up: -2 };
  return { design, axis, seed, frames, states, dir, w: W, h: H, it: IT, radius: r0, exposure: options.exposure || 0.2, club, flies: options.flies !== false };
}

function rotate(p, axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const d = p[0] * axis[0] + p[1] * axis[1] + p[2] * axis[2];
  return [
    p[0] * c + (axis[1] * p[2] - axis[2] * p[1]) * s + axis[0] * d * (1 - c),
    p[1] * c + (axis[2] * p[0] - axis[0] * p[2]) * s + axis[1] * d * (1 - c),
    p[2] * c + (axis[0] * p[1] - axis[1] * p[0]) * s + axis[2] * d * (1 - c),
  ];
}

// The frame as the tracker's reader gives it: width, height, rect().
function frameOf(scene, frame) {
  const state = scene.states[Math.min(Math.max(frame, 0), scene.states.length - 1)];
  const bg = scene.frames[((frame % 4) + 4) % 4];
  const data = new Uint8ClampedArray(bg);
  const blurLength = scene.exposure * state.s;
  const dirx = scene.dir;
  const reach = state.r + blurLength + 2;
  const x0 = Math.max(0, Math.floor(state.x - reach - Math.abs(blurLength * dirx)));
  const x1 = Math.min(W - 1, Math.ceil(state.x + reach + Math.abs(blurLength * dirx)));
  const y0 = Math.max(0, Math.floor(state.y - reach));
  const y1 = Math.min(H - 1, Math.ceil(state.y + reach));
  const samples = blurLength > 1 ? 3 : 1;
  const hidden = !scene.flies && frame > scene.it;
  const view = state.angle === 0 ? null : scene.axis;
  for (let y = y0; y <= (hidden ? y0 - 1 : y1); y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      let rr = 0;
      let gg = 0;
      let bb = 0;
      let cover = 0;
      for (let m = 0; m < samples; m += 1) {
        const back = samples === 1 ? 0 : (m / (samples - 1)) * blurLength;
        for (let sy = 0; sy < 2; sy += 1) {
          for (let sx = 0; sx < 2; sx += 1) {
            const nx = (x + 0.25 + 0.5 * sx - (state.x + back * dirx)) / state.r;
            const ny = (y + 0.25 + 0.5 * sy - (state.y + back)) / state.r;
            const q = nx * nx + ny * ny;
            if (q > 1) continue;
            const nz = Math.sqrt(1 - q);
            let p = [nx, -ny, nz];
            if (view) p = rotate(p, view, -state.angle);
            const c = texture(scene.design, p);
            const shade = 0.62 + 0.38 * Math.max(0, -0.35 * nx - 0.45 * ny + 0.82 * nz);
            rr += c[0] * shade;
            gg += c[1] * shade;
            bb += c[2] * shade;
            cover += 1;
          }
        }
      }
      if (!cover) continue;
      const total = samples * 4;
      const o = (y * W + x) * 4;
      const keep = 1 - cover / total;
      data[o] = (data[o] * keep + rr / total);
      data[o + 1] = (data[o + 1] * keep + gg / total);
      data[o + 2] = (data[o + 2] * keep + bb / total);
    }
  }
  // A cream shoe below the ball that slides down the picture, and a dark
  // club head beside it that leaves slowly the other way.
  const k = Math.max(0, frame - IT);
  paint(data, scene.seed.x - 46 * S, scene.seed.y + (18 + 3 * k) * S, 8 * S, 3 * S, [225, 220, 205]);
  paint(data, scene.seed.x - (14 + scene.club.left * k) * S, scene.seed.y + (3 + scene.club.up * k) * S, 7 * S, 4 * S, [25, 25, 28]);
  return {
    frame,
    width: W,
    height: H,
    rect(x, y, w, h) {
      const rx0 = Math.max(0, Math.floor(x));
      const ry0 = Math.max(0, Math.floor(y));
      const rx1 = Math.min(W, Math.ceil(x + w));
      const ry1 = Math.min(H, Math.ceil(y + h));
      const rw = Math.max(0, rx1 - rx0);
      const rh = Math.max(0, ry1 - ry0);
      const out = new Uint8ClampedArray(rw * rh * 4);
      for (let py = 0; py < rh; py += 1) {
        out.set(data.subarray(((ry0 + py) * W + rx0) * 4, ((ry0 + py) * W + rx0 + rw) * 4), py * rw * 4);
      }
      return { data: out, width: rw, height: rh };
    },
  };
}

function paint(data, cx, cy, hw, hh, c) {
  for (let y = Math.max(0, Math.round(cy - hh)); y <= Math.min(H - 1, Math.round(cy + hh)); y += 1) {
    for (let x = Math.max(0, Math.round(cx - hw)); x <= Math.min(W - 1, Math.round(cx + hw)); x += 1) {
      const o = (y * W + x) * 4;
      data[o] = c[0];
      data[o + 1] = c[1];
      data[o + 2] = c[2];
    }
  }
}

// Track the scene with a tracker; the verdict says whether the track is
// on the ball.
async function run(Tracker, scene) {
  const cache = new Map();
  const read = (frame) => {
    if (!cache.has(frame)) cache.set(frame, frameOf(scene, frame));
    return Promise.resolve(cache.get(frame));
  };
  const track = await Tracker.track({
    seed: { x: scene.seed.x, y: scene.seed.y },
    startFrame: IT,
    endFrame: IT + FRAMES,
    pictureSize: { width: W, height: H },
    read,
  });
  let right = 0;
  let wrong = 0;
  track.points.forEach((point) => {
    const truth = scene.states[point.frame];
    const tolerance = 3 + 0.5 * scene.exposure * truth.s + 0.3 * truth.r;
    if (Math.hypot(point.x - truth.x, point.y - truth.y) <= tolerance) right += 1;
    else wrong += 1;
  });
  return { track, right, wrong, ok: right >= 11 && wrong <= 2 };
}

module.exports = { W, H, IT, FRAMES, rng, NAMED, randomDesign, makeScene, run };
