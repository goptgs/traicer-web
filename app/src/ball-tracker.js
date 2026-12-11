/*
 * Flight Modeller ball track. Pure. No DOM.
 *
 * The seed is the Customer's Initial Ball Position on the Impact Timing
 * frame. The track follows the ball until it is no longer visible, and it
 * never runs past the landing frame. That frame is the end of the
 * Hang Time, passed in as endFrame.
 *
 * The Customer's own mark says what the ball looks like (PM, 5 Dec 2026):
 * golfers play yellow, green, red and tinted balls, so nothing here assumes
 * white. The mark is taken as near the centre of the ball. A ball signature
 * is estimated from a few frames before Impact Timing, at the Initial Ball
 * Position, while the ball is at rest and sharp (the impact frame if the
 * club covers it): the ball's colour in Lab with its spread, its contrast
 * against a ring of background, and its radius in pixels. Every pixel is then scored by how far along the way from its
 * local background to the ball's colour it is, and how well its hue
 * matches. Just after impact the ball is fast, small and blurred, so each
 * frame is compared with the two frames before it: a pixel counts as the
 * ball when that score has risen against both earlier frames.
 *
 * Until the first point is found, the search window starts at the seed and
 * grows upward along the launch, a little wider and taller each frame,
 * and the moving blob farthest from the seed is taken: the ball outruns
 * the club head, which is still beside it.
 * After that the next spot is predicted from the last two points, and
 * the window grows with the ball's picture speed and with each missed
 * frame. A few misses in a row end the track.
 *
 * A visible ball that matches the marked signature is followed frame to
 * frame. From the Initial Ball Position, each next frame is searched in a
 * box around the last ball position. When the motion search misses, that
 * box is searched for the same signature, so a ball that is still visible
 * is kept. A ball that is not found is left untracked.
 *
 * Usable from Node (require) and from a browser script tag
 * (global BallTracker).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.BallTracker = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULTS = Object.freeze({
    lumaR: 0.299,
    lumaG: 0.587,
    lumaB: 0.114,
    seedWindowMin: 24,
    seedWindowFactor: 0.04,
    seedPeakRadiusFactor: 0.015,
    seedFill: 0.5,
    minRadius: 1.5,
    fallbackRadiusFactor: 0.004,
    minContrast: 18,
    // Launch window, as fractions of picture height, before two points
    // are found. k is the number of frames since Impact Timing.
    // A hard-hit ball climbs up to 0.08 of the picture height in the first
    // frame after Impact Timing (Jim's Everglades H1S2); the window reaches
    // 0.12 by then.
    launchUpBase: 0.03,
    launchUpPerFrame: 0.09,
    launchSideBase: 0.02,
    launchSidePerFrame: 0.02,
    launchDown: 0.01,
    launchPeakShare: 0.5,
    // A streak of a blurred ball is dimmer than a sharp one: a blob longer
    // than this many ball areas needs only this share of the ball's strength.
    launchStreakAreaShare: 1.5,
    launchStreakPeakShare: 0.25,
    launchAreaShare: 0.2,
    launchMaxAreaShare: 2.5,
    launchRiseBalls: 1,
    // Once the ball is rising in the picture, a candidate may sit no more
    // than this many ball radii (a frame) below the last position.
    riseSlackBalls: 0.5,
    searchRadiusBalls: 4,
    velocityScale: 1.5,
    missGrowth: 0.5,
    whiteRise: 16,
    whiteRisePeak: 26,
    whiteExcess: 18,
    areaFactor: 9,
    missLimit: 3,
    gateBalls: 3,
    gateSpeedShare: 0.6,
    followExcess: 14,
    followRise: 12,
    followRisePeak: 14,
    // After a frame without the ball a faint blob near the prediction is
    // as likely noise (a ball that is gone) as the ball: stricter.
    followRisePeakAfterMiss: 18,
    followPeakShareAfterMiss: 0.15,
    bodyBalls: 2,
    // A followed ball does not fade to under this share of its last rise
    // in one frame; a noise speck near the prediction is far weaker.
    followPeakShare: 0.05,
    // Ball signature (Lab). Frames looked at before Impact Timing; the
    // least contrast (Lab distance to the local background) and the most
    // radius (share of picture height) a ball may have; how close two
    // frames' ball colours must be to agree; the colour noise a textured
    // background has; and how far, as a share of the ball-to-background
    // distance, a pixel's hue may stray and still be the ball.
    // The frames before Impact Timing looked at, nearest first, until two
    // sharp ones agree: the club may cover the ball in the nearest ones.
    sigFramesBefore: [1, 2, 3, 5, 8, 13, 21],
    sigConfident: 0.6,
    // Two samples agree only when this many frames apart: a club head that
    // covers the ball in the nearest frames looks the same in all of them.
    sigApart: 3,
    sigMinContrast: 14,
    sigMaxRadiusFactor: 0.02,
    sigAgree: 12,
    sigNoise: 4,
    sigTolerance: 0.45,
    sigMinAxis: 6,
    sigMedianSamples: 1500,
    sigClusters: 3,
    // Finding the ball by shape: a pixel is foreground when it differs from
    // the background by this share of the strongest spot at the mark; the
    // radii tried grow by this step; the centre may be this share of the
    // search radius off the mark; the foreground outside the disc counts
    // against it this much; the least score of a disc that is a ball.
    sigForeground: 0.3,
    sigRadiusStep: 1.25,
    sigCentreShare: 0.5,
    sigOutside: 0.5,
    sigFit: 0.45,
    sigFitSlack: 0.05,
    sigMinShare: 0.06,
    // The blended tint is also accepted for a ball this small (share of
    // the signature's radius) or blurred (the first frames after impact).
    tintRadiusShare: 0.6,
    tintFrames: 5,
    // Share of a colour match that bare contrast with the background is
    // worth while following the ball.
    sigContrastShare: 0.7,
    scoreMax: 255,
    // A blurred streak in the first frames is as long as the ball has
    // moved, so a launch blob may be that much bigger than the ball.
    launchStreakShare: 1,
    // A shrinking ball: one frame's radius may fall to this share of the
    // last, and may not grow past the signature's.
    shrinkStep: 0.7,
    growStep: 1.1,
    // A track leads the Flight Path fit only with this many points, rising
    // from the mark: its first point above the mark and no farther to the
    // side than this share of its rise (a club head swings off sideways).
    leadPoints: 8,
    // The picture around a first launch point the ball is measured in
    // (share of the height either side).
    launchReach: 0.2,
    leadSideShare: 1,
    // A ball seen at the first launch point is no smaller and no bigger
    // than these shares of the signature's radius (a club head's edge or a
    // far bright patch is not the ball).
    launchSizeMin: 0.5,
    launchSizeMax: 2,
    // A track that does not lead is tried again from these offsets around
    // the mark (shares of the picture width and height), nearest first.
    ringSteps: [0.003],
    // The frames around the mark are kept, decoded, while the tracker runs,
    // so seeds from the ring do not decode them again: the picture this
    // share of the height either side of the mark, this far above it and
    // this far below, in at most this many bytes.
    keepSide: 0.25,
    keepUp: 0.5,
    keepDown: 0.12,
    keepBytes: 192e6,
  });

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

  function medianOf(lumas) {
    // A typed copy sorts numerically without a comparator, several times
    // faster than a plain array.
    var copy = Float64Array.from(lumas);
    copy.sort();
    var mid = Math.floor(copy.length / 2);
    if (copy.length % 2 === 1) return copy[mid];
    return (copy[mid - 1] + copy[mid]) / 2;
  }

  function clampRect(x, y, w, h, picture) {
    var x0 = Math.max(0, Math.floor(x));
    var y0 = Math.max(0, Math.floor(y));
    var x1 = Math.min(picture.width, Math.ceil(x + w));
    var y1 = Math.min(picture.height, Math.ceil(y + h));
    if (x1 <= x0 || y1 <= y0) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  function windowOutside(pred, radius, picture) {
    var left = pred.x - radius;
    var top = pred.y - radius;
    var right = pred.x + radius;
    var bottom = pred.y + radius;
    return right <= 0 || bottom <= 0 || left >= picture.width || top >= picture.height;
  }

  function flood(startIndex, width, height, accept) {
    var seen = new Uint8Array(width * height);
    var stack = [startIndex];
    var cells = [];
    seen[startIndex] = 1;
    while (stack.length) {
      var current = stack.pop();
      if (!accept(current)) continue;
      cells.push(current);
      var x = current % width;
      var y = (current - x) / width;
      var dy;
      var dx;
      for (dy = -1; dy <= 1; dy += 1) {
        for (dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          var nx = x + dx;
          var ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          var next = ny * width + nx;
          if (seen[next]) continue;
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    return cells;
  }

  // sRGB to Lab (D65), by table: one lookup per channel, then the f(t)
  // curve by table.
  var SRGB_LINEAR = (function () {
    var table = new Float32Array(256);
    var i;
    for (i = 0; i < 256; i += 1) {
      var c = i / 255;
      table[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    return table;
  }());
  var LAB_F = (function () {
    var table = new Float32Array(4098);
    var i;
    for (i = 0; i < 4098; i += 1) {
      var v = i / 4096;
      table[i] = v > 216 / 24389 ? Math.cbrt(v) : (24389 / 27 * v + 16) / 116;
    }
    return table;
  }());

  function labIndex(v) {
    var i = (v * 4096 + 0.5) | 0;
    return i > 4097 ? 4097 : (i < 0 ? 0 : i);
  }

  function labRect(frameImage, rect) {
    var image = frameImage.rect(rect.x, rect.y, rect.w, rect.h);
    var count = image.width * image.height;
    var L = new Float32Array(count);
    var A = new Float32Array(count);
    var B = new Float32Array(count);
    var data = image.data;
    var index;
    for (index = 0; index < count; index += 1) {
      var o = index * 4;
      var lr = SRGB_LINEAR[data[o]];
      var lg = SRGB_LINEAR[data[o + 1]];
      var lb = SRGB_LINEAR[data[o + 2]];
      var fx = LAB_F[labIndex((0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047)];
      var fy = LAB_F[labIndex(0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb)];
      var fz = LAB_F[labIndex((0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883)];
      L[index] = 116 * fy - 16;
      A[index] = 500 * (fx - fy);
      B[index] = 200 * (fy - fz);
    }
    return { L: L, A: A, B: B, width: image.width, height: image.height };
  }

  function medianSampled(values, step) {
    var n = Math.ceil(values.length / step);
    var copy = new Float64Array(n);
    var index;
    for (index = 0; index < n; index += 1) copy[index] = values[index * step];
    copy.sort();
    var mid = Math.floor(n / 2);
    return n % 2 === 1 ? copy[mid] : (copy[mid - 1] + copy[mid]) / 2;
  }

  // The window's typical colour: the median of each of L, a and b, over a
  // sample of the pixels.
  function medianLab(lab) {
    var count = lab.L.length;
    var step = Math.max(1, Math.floor(count / DEFAULTS.sigMedianSamples));
    return [medianSampled(lab.L, step), medianSampled(lab.A, step), medianSampled(lab.B, step)];
  }

  function deltaE(p, q) {
    var dl = p[0] - q[0];
    var da = p[1] - q[1];
    var db = p[2] - q[2];
    return Math.sqrt(dl * dl + da * da + db * db);
  }

  // The ball at rest around the seed, or null when no ball-shaped spot
  // stands out there (the club covers it, or the mark is not on it).
  // The mark is assumed near the centre of the ball. The ball is found by
  // its shape, not its colour: the round disc near the mark that is mostly
  // unlike the background inside and mostly like it just outside. A club
  // head touching the ball or a stripe that is dark like the grass does
  // not change that. When two discs fit about as well, the one whose
  // centre is nearer the mark is kept.
  function sampleBall(frameImage, seed, picture) {
    var height = picture.height;
    var half = Math.max(DEFAULTS.seedWindowMin, DEFAULTS.seedWindowFactor * height);
    var rect = clampRect(seed.x - half, seed.y - half, half * 2, half * 2, picture);
    if (!rect) return null;
    var lab = labRect(frameImage, rect);
    var width = lab.width;
    var rows = lab.height;
    var count = width * rows;
    var bg = medianLab(lab);
    var de = new Float32Array(count);
    var peakRadius = DEFAULTS.seedPeakRadiusFactor * height;
    var peak = 0;
    var index;
    for (index = 0; index < count; index += 1) {
      var dl = lab.L[index] - bg[0];
      var da = lab.A[index] - bg[1];
      var db = lab.B[index] - bg[2];
      de[index] = Math.sqrt(dl * dl + da * da + db * db);
      var px = rect.x + (index % width) + 0.5 - seed.x;
      var py = rect.y + Math.floor(index / width) + 0.5 - seed.y;
      if (px * px + py * py <= peakRadius * peakRadius && de[index] > peak) peak = de[index];
    }
    if (peak < DEFAULTS.sigMinContrast) return null;
    var foreground = Math.max(0.7 * DEFAULTS.sigMinContrast, DEFAULTS.sigForeground * peak);
    var sx0 = seed.x - rect.x;
    var sy0 = seed.y - rect.y;
    var maxR = DEFAULTS.sigMaxRadiusFactor * height;
    var best = null;
    var perRadius = [];
    var r;
    for (r = DEFAULTS.minRadius; r <= maxR; r *= DEFAULTS.sigRadiusStep) {
      var jitter = Math.max(1, DEFAULTS.sigCentreShare * peakRadius);
      var atRadius = null;
      var oy;
      var ox;
      for (oy = -2; oy <= 2; oy += 1) {
        for (ox = -2; ox <= 2; ox += 1) {
          var cx = sx0 + ox * jitter / 2;
          var cy = sy0 + oy * jitter / 2;
          var outer = 1.5 * r + 1;
          var x0 = Math.max(0, Math.floor(cx - outer));
          var x1 = Math.min(width - 1, Math.ceil(cx + outer));
          var y0 = Math.max(0, Math.floor(cy - outer));
          var y1 = Math.min(rows - 1, Math.ceil(cy + outer));
          var inN = 0;
          var inFg = 0;
          var outN = 0;
          var outFg = 0;
          var yy;
          var xx;
          for (yy = y0; yy <= y1; yy += 1) {
            for (xx = x0; xx <= x1; xx += 1) {
              var ddx = xx + 0.5 - cx;
              var ddy = yy + 0.5 - cy;
              var dist = Math.sqrt(ddx * ddx + ddy * ddy);
              if (dist <= r) {
                inN += 1;
                if (de[yy * width + xx] >= foreground) inFg += 1;
              } else if (dist <= outer) {
                outN += 1;
                if (de[yy * width + xx] >= foreground) outFg += 1;
              }
            }
          }
          if (inN < 3 || outN < 3) continue;
          var score = inFg / inN - DEFAULTS.sigOutside * (outFg / outN);
          if (!atRadius || score > atRadius.score) atRadius = { score: score, cx: cx, cy: cy, r: r };
        }
      }
      if (atRadius) {
        perRadius.push(atRadius);
        if (!best || atRadius.score > best.score) best = atRadius;
      }
    }
    // The largest disc that fits nearly as well as the best: the bright
    // core alone fits a little better than the whole ball.
    if (best) {
      perRadius.forEach(function (fit) {
        if (fit.score >= best.score - DEFAULTS.sigFitSlack && fit.r > best.r) best = fit;
      });
    }
    if (!best || best.score < DEFAULTS.sigFit) return null;
    var discR = 0.9 * best.r;
    var points = [];
    var step = Math.max(1, Math.floor(Math.PI * discR * discR / 300));
    var tick = 0;
    for (index = 0; index < count; index += 1) {
      var qx = (index % width) + 0.5 - best.cx;
      var qy = Math.floor(index / width) + 0.5 - best.cy;
      if (qx * qx + qy * qy > discR * discR + 0.5) continue;
      tick += 1;
      if (tick % step !== 0) continue;
      points.push([lab.L[index], lab.A[index], lab.B[index]]);
    }
    if (points.length === 0) return null;
    // The ring: the colours 1.8 to 2.8 radii out from the ball's centre.
    var inner = 1.8 * best.r + 1;
    var outer2 = 2.8 * best.r + 3;
    var ringL = [];
    var ringA = [];
    var ringB = [];
    for (index = 0; index < count; index += 1) {
      var rx = (index % width) + 0.5 - best.cx;
      var ry = Math.floor(index / width) + 0.5 - best.cy;
      var rd = Math.sqrt(rx * rx + ry * ry);
      if (rd < inner || rd > outer2) continue;
      ringL.push(lab.L[index]);
      ringA.push(lab.A[index]);
      ringB.push(lab.B[index]);
    }
    var ring = bg;
    if (ringL.length >= 8) ring = [medianSampled(ringL, 1), medianSampled(ringA, 1), medianSampled(ringB, 1)];
    var mix = colourMix(points, ring);
    if (!mix) return null;
    return {
      rb: Math.max(DEFAULTS.minRadius, best.r),
      lab: mix.dominant.lab,
      spread: mix.dominant.spread,
      ring: ring,
      contrast: deltaE(mix.dominant.lab, ring),
      fit: best.score,
      mix: mix.clusters,
      tint: mix.tint,
      cx: rect.x + best.cx,
      cy: rect.y + best.cy,
    };
  }

  // The ball's centre at a launch point, to the pixel: the contrast-
  // weighted centre of the disc, moved until it settles, then put on the
  // middle of its pixel. Two marks a pixel or two apart settle on the same
  // centre, so the track from it is the same.
  function settleCentre(frameImage, at, r, picture) {
    var half = Math.ceil(3 * r) + 2;
    var ox = Math.round(at.x);
    var oy = Math.round(at.y);
    var rect = clampRect(ox - half, oy - half, half * 2, half * 2, picture);
    if (!rect) return null;
    var lab = labRect(frameImage, rect);
    var width = lab.width;
    var count = width * lab.height;
    var cx = at.x - rect.x;
    var cy = at.y - rect.y;
    var round;
    for (round = 0; round < 12; round += 1) {
      var ringL = [];
      var ringA = [];
      var ringB = [];
      var index;
      for (index = 0; index < count; index += 1) {
        var rx = (index % width) + 0.5 - cx;
        var ry = Math.floor(index / width) + 0.5 - cy;
        var rd = Math.sqrt(rx * rx + ry * ry);
        if (rd < 1.8 * r || rd > 2.6 * r + 1) continue;
        ringL.push(lab.L[index]);
        ringA.push(lab.A[index]);
        ringB.push(lab.B[index]);
      }
      if (ringL.length < 8) return null;
      var ring = [medianSampled(ringL, 1), medianSampled(ringA, 1), medianSampled(ringB, 1)];
      var cells = [];
      var top = 0;
      for (index = 0; index < count; index += 1) {
        var qx = (index % width) + 0.5 - cx;
        var qy = Math.floor(index / width) + 0.5 - cy;
        if (qx * qx + qy * qy > 1.3 * 1.3 * r * r) continue;
        var d = deltaE([lab.L[index], lab.A[index], lab.B[index]], ring);
        cells.push([index, d]);
        if (d > top) top = d;
      }
      var floor = 0.4 * top;
      var tx = 0;
      var ty = 0;
      var tw = 0;
      cells.forEach(function (cell) {
        var w = cell[1] - floor;
        if (w <= 0) return;
        tx += ((cell[0] % width) + 0.5) * w;
        ty += (Math.floor(cell[0] / width) + 0.5) * w;
        tw += w;
      });
      if (tw <= 0) return null;
      var moved = Math.abs(tx / tw - cx) + Math.abs(ty / tw - cy);
      cx = tx / tw;
      cy = ty / tw;
      if (moved < 0.05) break;
    }
    return { x: Math.floor(rect.x + cx) + 0.5, y: Math.floor(rect.y + cy) + 0.5 };
  }

  // The first launch point when the signature did not come from the ball
  // at rest (the club covered it, or it lay away from the mark, in
  // shadow): the ball-shaped disc there, of a size that fits the
  // signature, settled to the pixel. Its colour is the ball as it flies,
  // lit as the rest of the flight is. Null when nothing there is a ball.
  function launchBall(frameImage, found, picture, signature) {
    var sample = sampleBall(frameImage, found, picture);
    if (!sample) return null;
    if (sample.rb < DEFAULTS.launchSizeMin * signature.rb || sample.rb > DEFAULTS.launchSizeMax * signature.rb) return null;
    var centre = settleCentre(frameImage, { x: sample.cx, y: sample.cy }, sample.rb, picture);
    if (!centre) return null;
    var settled = sampleBall(frameImage, centre, picture);
    if (!settled) return null;
    return { x: centre.x, y: centre.y, signature: signatureOf(settled, "launch") };
  }

  // The ball's few dominant colours and their shares (k-means in Lab, k up
  // to 3), seen from one face. The dominant colour is the biggest share
  // that stands out from the ring; the others are only tolerance (a stripe,
  // a paw, a dot pattern), and the tint is the share-weighted average the
  // ball blends to when it is small, spinning or blurred. Null when
  // nothing in the ball stands out from the ring.
  function colourMix(points, ring) {
    var k = Math.min(DEFAULTS.sigClusters, points.length);
    var centres = [];
    var i;
    var j;
    // Seeds: the point farthest from the ring, then farthest from those.
    var first = 0;
    var far = -1;
    for (i = 0; i < points.length; i += 1) {
      var d = deltaE(points[i], ring);
      if (d > far) {
        far = d;
        first = i;
      }
    }
    centres.push(points[first].slice());
    while (centres.length < k) {
      var pick = -1;
      var reach = -1;
      for (i = 0; i < points.length; i += 1) {
        var near = Infinity;
        for (j = 0; j < centres.length; j += 1) near = Math.min(near, deltaE(points[i], centres[j]));
        if (near > reach) {
          reach = near;
          pick = i;
        }
      }
      if (reach < DEFAULTS.sigAgree) break;
      centres.push(points[pick].slice());
    }
    var owner = new Array(points.length);
    var round;
    for (round = 0; round < 6; round += 1) {
      var sums = centres.map(function () { return [0, 0, 0, 0]; });
      for (i = 0; i < points.length; i += 1) {
        var bestC = 0;
        var bestD = Infinity;
        for (j = 0; j < centres.length; j += 1) {
          var dd = deltaE(points[i], centres[j]);
          if (dd < bestD) {
            bestD = dd;
            bestC = j;
          }
        }
        owner[i] = bestC;
        sums[bestC][0] += points[i][0];
        sums[bestC][1] += points[i][1];
        sums[bestC][2] += points[i][2];
        sums[bestC][3] += 1;
      }
      for (j = 0; j < centres.length; j += 1) {
        if (sums[j][3] > 0) centres[j] = [sums[j][0] / sums[j][3], sums[j][1] / sums[j][3], sums[j][2] / sums[j][3]];
      }
    }
    var clusters = centres.map(function (centre, c) {
      var n = 0;
      var variance = 0;
      for (i = 0; i < points.length; i += 1) {
        if (owner[i] !== c) continue;
        var dl = points[i][0] - centre[0];
        var da = points[i][1] - centre[1];
        var db = points[i][2] - centre[2];
        variance += dl * dl + da * da + db * db;
        n += 1;
      }
      return { lab: centre, share: n / points.length, spread: n ? Math.sqrt(variance / n) : 0 };
    }).filter(function (cluster) { return cluster.share >= DEFAULTS.sigMinShare; });
    if (!clusters.length) return null;
    var total = clusters.reduce(function (sum, cluster) { return sum + cluster.share; }, 0);
    clusters.forEach(function (cluster) { cluster.share /= total; });
    clusters.sort(function (a, b) { return b.share - a.share; });
    var standing = clusters.filter(function (cluster) { return deltaE(cluster.lab, ring) >= DEFAULTS.sigMinContrast; });
    if (!standing.length) return null;
    var tint = [0, 0, 0];
    clusters.forEach(function (cluster) {
      tint[0] += cluster.share * cluster.lab[0];
      tint[1] += cluster.share * cluster.lab[1];
      tint[2] += cluster.share * cluster.lab[2];
    });
    return { dominant: standing[0], clusters: clusters, tint: tint };
  }

  function signatureOf(sample, source) {
    return {
      rb: sample.rb,
      cb: DEFAULTS.scoreMax,
      lab: sample.lab,
      spread: sample.spread,
      ring: sample.ring,
      contrast: sample.contrast,
      mix: sample.mix,
      tint: sample.tint,
      source: source,
    };
  }

  // The ball's signature from the Customer's own mark: a few frames
  // before Impact Timing, while the ball lies sharp (two of them have to
  // agree, so a club over the ball is not taken for it), else the impact
  // frame. Resolves { signature, first }, first being the impact frame.
  function measureSignature(read, seed, picture, startFrame) {
    var frames = DEFAULTS.sigFramesBefore.map(function (k) { return startFrame - k; }).filter(function (f) { return f >= 1; });
    var samples = [];
    var chosen = null;
    function agreed() {
      var sure = samples.filter(function (sample) { return sample && sample.fit >= DEFAULTS.sigConfident; });
      var found = null;
      sure.forEach(function (sample) {
        var like = sure.filter(function (other) {
          return other === sample || (Math.abs(other.frame - sample.frame) >= DEFAULTS.sigApart && deltaE(sample.lab, other.lab) <= DEFAULTS.sigAgree &&
            other.rb <= 1.6 * sample.rb && sample.rb <= 1.6 * other.rb);
        });
        if (like.length >= Math.min(2, frames.length) && (!found || sample.contrast > found.contrast)) found = sample;
      });
      return found;
    }
    var half = Math.max(DEFAULTS.seedWindowMin, DEFAULTS.seedWindowFactor * picture.height);
    var around = clampRect(seed.x - half, seed.y - half, half * 2, half * 2, picture);
    function sampleAt(i) {
      if (i >= frames.length || chosen) return Promise.resolve();
      return Promise.resolve().then(function () {
        return read(frames[i], around);
      }).then(function (image) {
        var sample = sampleBall(image, seed, picture);
        if (sample) sample.frame = frames[i];
        samples.push(sample);
      }, function () {
        samples.push(null);
      }).then(function () {
        chosen = agreed();
        return sampleAt(i + 1);
      });
    }
    return sampleAt(0).then(function () {
      return Promise.resolve(read(startFrame, around)).then(function (first) {
        if (chosen) return { signature: signatureOf(chosen, "before"), first: first };
        var atImpact = sampleBall(first, seed, picture);
        if (atImpact) return { signature: signatureOf(atImpact, "impact"), first: first };
        // Nothing ball-shaped at the mark: the colour under it, and a
        // lenient gate.
        var rect = clampRect(seed.x - 1, seed.y - 1, 3, 3, picture);
        var colour = rect ? medianLab(labRect(first, rect)) : [50, 0, 0];
        return {
          signature: {
            rb: Math.max(DEFAULTS.minRadius, DEFAULTS.fallbackRadiusFactor * picture.height),
            cb: DEFAULTS.minContrast,
            lab: colour,
            spread: 8,
            ring: colour,
            contrast: 0,
            mix: [{ lab: colour, share: 1, spread: 8 }],
            tint: colour,
            source: "mark",
          },
          first: first,
        };
      });
    });
  }

  // How much each pixel is the ball: how far it lies along the way from
  // the window's background colour to the ball's dominant colour (0 for
  // the background, 255 for the ball), cut where its hue strays from it.
  // Only the dominant colour is required; a minority colour (a stripe, a
  // paw, a pattern on the far side) scores low but never rules a
  // candidate out. When the ball is small or blurred its colours blend, so
  // the share-weighted tint is scored too and the better of the two
  // counts. The same background and direction score the two earlier
  // frames, so a rise between frames is motion and not a change of
  // reference.
  function scoreRects(image, older1, older2, rect, signature, blended, contrastToo) {
    var labs = [labRect(image, rect), labRect(older1, rect), labRect(older2, rect)];
    var width = labs[0].width;
    var height = labs[0].height;
    var count = width * height;
    var bg = medianLab(labs[0]);
    var targets = [signature.lab];
    if (blended && signature.tint && deltaE(signature.tint, signature.lab) >= DEFAULTS.sigNoise) targets.push(signature.tint);
    var out = [];
    var which;
    var t;
    var index;
    for (which = 0; which < 3; which += 1) {
      out.push({ score: new Float64Array(count), width: labs[which].width, height: labs[which].height });
    }
    // The centre of the ball is taken over how far each pixel lies along
    // the way to the ball's colour, without the hue cut: a rim pixel that
    // blends the ball with the grass is off the ball's hue but is still
    // that share of ball.
    out[0].weight = new Float64Array(count);
    for (t = 0; t < targets.length; t += 1) {
      var ax = targets[t][0] - bg[0];
      var ay = targets[t][1] - bg[1];
      var az = targets[t][2] - bg[2];
      var axis2 = ax * ax + ay * ay + az * az;
      var axis = Math.sqrt(axis2);
      if (axis < DEFAULTS.sigMinAxis) continue;
      var floor = Math.min(0.6, DEFAULTS.sigNoise / axis);
      var tolerance = DEFAULTS.sigTolerance * axis + 2 * signature.spread + 4;
      for (which = 0; which < 3; which += 1) {
        var lab = labs[which];
        if (lab.width !== width || lab.height !== height) continue;
        var score = out[which].score;
        for (index = 0; index < count; index += 1) {
          var vl = lab.L[index] - bg[0];
          var va = lab.A[index] - bg[1];
          var vb = lab.B[index] - bg[2];
          var along = (vl * ax + va * ay + vb * az) / axis2;
          if (along <= floor) continue;
          var perp2 = vl * vl + va * va + vb * vb - along * along * axis2;
          var perp = perp2 > 0 ? Math.sqrt(perp2) : 0;
          var hue = 1 - perp / tolerance;
          var linear = DEFAULTS.scoreMax * ((Math.min(1, along) - floor) / (1 - floor));
          if (which === 0 && linear > out[0].weight[index]) out[0].weight[index] = linear;
          if (hue <= 0) continue;
          var value = linear * hue;
          if (value > score[index]) score[index] = value;
        }
      }
    }
    if (contrastToo) {
      // Following the ball, the colour it had at rest may not be the colour
      // it shows (a backlit ball against the sky is a dark speck). Its
      // contrast against the local background, in any direction, counts
      // for a share of a colour match; the frame-difference rule and the
      // gate near the prediction keep the rest of the picture out.
      var reference = Math.max(signature.contrast, 20);
      var noise2 = DEFAULTS.sigNoise * DEFAULTS.sigNoise;
      var weight = DEFAULTS.scoreMax * DEFAULTS.sigContrastShare;
      for (which = 0; which < 3; which += 1) {
        var labc = labs[which];
        if (labc.width !== width || labc.height !== height) continue;
        var scorec = out[which].score;
        for (index = 0; index < count; index += 1) {
          var cl = labc.L[index] - bg[0];
          var ca = labc.A[index] - bg[1];
          var cb = labc.B[index] - bg[2];
          var dev2 = cl * cl + ca * ca + cb * cb;
          if (dev2 <= noise2) continue;
          var level = (Math.sqrt(dev2) - DEFAULTS.sigNoise) / reference;
          var value2 = weight * (level > 1 ? 1 : level);
          if (value2 > scorec[index]) scorec[index] = value2;
          if (which === 0 && value2 > out[0].weight[index]) out[0].weight[index] = value2;
        }
      }
    }
    return out;
  }

  function componentList(mask, width, height, maxArea) {
    var seen = new Uint8Array(mask.length);
    var list = [];
    var index;
    for (index = 0; index < mask.length; index += 1) {
      if (!mask[index] || seen[index]) continue;
      var cells = [];
      var stack = [index];
      seen[index] = 1;
      while (stack.length) {
        var current = stack.pop();
        cells.push(current);
        var x = current % width;
        var y = (current - x) / width;
        var dy;
        var dx;
        for (dy = -1; dy <= 1; dy += 1) {
          for (dx = -1; dx <= 1; dx += 1) {
            if (dx === 0 && dy === 0) continue;
            var nx = x + dx;
            var ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            var next = ny * width + nx;
            if (!mask[next] || seen[next]) continue;
            seen[next] = 1;
            stack.push(next);
          }
        }
      }
      if (cells.length > 0 && cells.length <= maxArea) list.push(cells);
    }
    return list;
  }

  function scoreComponent(cells, lumas, width, rect, pred, radius, bg) {
    var denom = 2 * (radius / 2) * (radius / 2);
    if (denom <= 0) denom = 1;
    var score = 0;
    var index;
    for (index = 0; index < cells.length; index += 1) {
      var cell = cells[index];
      var px = rect.x + (cell % width) + 0.5;
      var py = rect.y + Math.floor(cell / width) + 0.5;
      var dx = px - pred.x;
      var dy = py - pred.y;
      var excess = lumas[cell] - bg;
      score += excess * Math.exp(-(dx * dx + dy * dy) / denom);
    }
    return score;
  }

  function centroid(cells, lumas, width, rect) {
    var weight = 0;
    var sx = 0;
    var sy = 0;
    var index;
    for (index = 0; index < cells.length; index += 1) {
      var cell = cells[index];
      var luma = lumas[cell];
      if (luma <= 0) continue;
      var px = rect.x + (cell % width) + 0.5;
      var py = rect.y + Math.floor(cell / width) + 0.5;
      weight += luma;
      sx += px * luma;
      sy += py * luma;
    }
    if (weight <= 0) return null;
    return { x: sx / weight, y: sy / weight };
  }

  function growBright(seeds, bright, width, height, maxArea) {
    var seen = new Uint8Array(width * height);
    var stack = [];
    var cells = [];
    var index;
    for (index = 0; index < seeds.length; index += 1) {
      var seed = seeds[index];
      if (seen[seed]) continue;
      seen[seed] = 1;
      stack.push(seed);
    }
    while (stack.length) {
      var current = stack.pop();
      if (!bright[current]) continue;
      cells.push(current);
      if (cells.length > maxArea) return null;
      var x = current % width;
      var y = (current - x) / width;
      var dy;
      var dx;
      for (dy = -1; dy <= 1; dy += 1) {
        for (dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          var nx = x + dx;
          var ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          var next = ny * width + nx;
          if (seen[next]) continue;
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    return cells;
  }

  /*
   * One frame's search. current, older1 and older2 are ball scores over the
   * same rect for this frame and the two before it. Returns the ball's
   * centre in picture pixels, or null.
   */
  function locate(current, older1, older2, rect, pred, sigma, blob, above, launchFrom, gate, lastPeak, afterMiss) {
    if (!current || !older1 || !older2) return null;
    var w = rect.w;
    var h = rect.h;
    if (current.width !== w || current.height !== h) return null;
    if (older1.width !== w || older1.height !== h) return null;
    if (older2.width !== w || older2.height !== h) return null;
    var bg = medianOf(current.score);
    var count = w * h;
    // Following (gated near the prediction), a fainter rise counts: the
    // far ball is a few blurred pixels against the sky.
    var excessMin = gate ? DEFAULTS.followExcess : DEFAULTS.whiteExcess;
    var riseMin = gate ? DEFAULTS.followRise : DEFAULTS.whiteRise;
    var peakMin = gate ? (afterMiss ? DEFAULTS.followRisePeakAfterMiss : DEFAULTS.followRisePeak) : DEFAULTS.whiteRisePeak;
    var rise = new Float64Array(count);
    var moving = new Uint8Array(count);
    var bright = new Uint8Array(count);
    var index;
    for (index = 0; index < count; index += 1) {
      var value = current.score[index];
      var excess = value - bg;
      if (excess < excessMin) continue;
      bright[index] = 1;
      var up = Math.min(value - older1.score[index], value - older2.score[index]);
      if (up >= riseMin) {
        moving[index] = 1;
        rise[index] = up;
      }
    }
    var maxArea = DEFAULTS.areaFactor * Math.PI * blob.rb * blob.rb;
    // A blurred streak in the launch frames is as long as the ball has moved.
    if (launchFrom) maxArea += DEFAULTS.launchStreakShare * 2 * blob.rb * Math.max(w, h);
    var components = componentList(moving, w, h, maxArea);
    var denom = 2 * sigma * sigma;
    if (denom <= 0) denom = 1;
    var best = null;
    var bestScore = 0;
    var bestCx = 0;
    var bestCy = 0;
    var bestPeak = 0;
    for (index = 0; index < components.length; index += 1) {
      var cells = components[index];
      var peak = 0;
      var score = 0;
      var sx = 0;
      var sy = 0;
      var weight = 0;
      var c;
      for (c = 0; c < cells.length; c += 1) {
        var cell = cells[c];
        var r = rise[cell];
        if (r > peak) peak = r;
        var px = rect.x + (cell % w) + 0.5;
        var py = rect.y + Math.floor(cell / w) + 0.5;
        sx += px * r;
        sy += py * r;
        weight += r;
      }
      if (peak < peakMin || weight <= 0) continue;
      if (gate && lastPeak && peak < (afterMiss ? DEFAULTS.followPeakShareAfterMiss : DEFAULTS.followPeakShare) * lastPeak) continue;
      var cx = sx / weight;
      var cy = sy / weight;
      if (above !== null && cy > above) continue;
      var dx = cx - pred.x;
      var dy = cy - pred.y;
      if (launchFrom) {
        // Launch: the ball leaves the face faster than the club head
        // (smash factor about 1.3 to 1.5), so the moving white blob that
        // is farthest from the Initial Ball Position is the ball. The club
        // head is still next to it, often bigger and brighter.
        // Only a blob about as strong and as big as the ball at rest counts:
        // grass and shaft specks are too small, and the club head, or ball
        // and club head still joined as one blob, too big.
        var lx = cx - launchFrom.x;
        var ly = cy - launchFrom.y;
        var fromSeed = Math.sqrt(lx * lx + ly * ly);
        var ballArea = Math.PI * blob.rb * blob.rb;
        var peakShare = cells.length > DEFAULTS.launchStreakAreaShare * ballArea ? DEFAULTS.launchStreakPeakShare : DEFAULTS.launchPeakShare;
        if (peak < peakShare * blob.cb) continue;
        if (cells.length < DEFAULTS.launchAreaShare * Math.PI * blob.rb * blob.rb) continue;
        if (cells.length > DEFAULTS.launchMaxAreaShare * Math.PI * blob.rb * blob.rb + DEFAULTS.launchStreakShare * 2 * blob.rb * fromSeed) continue;
        // A launched ball has risen from where it lay (PM, 5 Dec 2026): a
        // blob beside it, behind it or below it is club head, shoe or
        // grass, never the ball. Without this the follow phase locked on a
        // foot and walked down the picture.
        var risen = cy <= launchFrom.y - DEFAULTS.launchRiseBalls * blob.rb;
        if (!risen) continue;
        score = fromSeed;
      } else {
        // The ball cannot jump far from where its own motion puts it; a
        // club head or a golfer's arm crossing the window further off is
        // not taken.
        if (gate && dx * dx + dy * dy > gate * gate) continue;
        // Nearness to the prediction leads; size only breaks ties, so a
        // big club head or shaft near the ball cannot outweigh it.
        score = Math.sqrt(weight) * Math.exp(-(dx * dx + dy * dy) / denom);
      }
      if (score > bestScore) {
        bestScore = score;
        best = cells;
        bestCx = cx;
        bestCy = cy;
        bestPeak = peak;
      }
    }
    if (!best) return null;
    // The leading edge of a moving ball rises in score; its middle may
    // already have been white a frame ago. The centre is taken over the
    // bright pixels joined to the moving part, within a few ball radii of
    // it, so a bright club shaft or arm that touches it does not drag
    // the centre away.
    var body = growBright(best, bright, w, h, maxArea) || best;
    var reach = DEFAULTS.bodyBalls * blob.rb;
    var tw = 0;
    var tx = 0;
    var ty = 0;
    for (index = 0; index < body.length; index += 1) {
      var at = body[index];
      var bx = rect.x + (at % w) + 0.5 - bestCx;
      var by = rect.y + Math.floor(at / w) + 0.5 - bestCy;
      if (bx * bx + by * by > reach * reach) continue;
      var ex = current.weight[at];
      if (ex <= 0) continue;
      tx += (rect.x + (at % w) + 0.5) * ex;
      ty += (rect.y + Math.floor(at / w) + 0.5) * ex;
      tw += ex;
    }
    if (tw <= 0) return null;
    return { x: tx / tw, y: ty / tw, peak: bestPeak, radius: Math.sqrt(body.length / Math.PI) };
  }

  // The best signature match in a box around the last ball position.
  // Used when the motion search misses a ball that is still visible.
  function signatureSpot(score, rect, centre, radius) {
    if (!score || !score.score) return null;
    var w = rect.w;
    var h = rect.h;
    if (score.width !== w || score.height !== h) return null;
    var floor = 70;
    var mask = new Uint8Array(w * h);
    var index;
    for (index = 0; index < w * h; index += 1) {
      if (score.score[index] >= floor) mask[index] = 1;
    }
    var ballArea = Math.PI * radius * radius;
    var minArea = Math.max(2, ballArea * 0.15);
    var maxArea = Math.max(minArea, ballArea * DEFAULTS.areaFactor * 3);
    var comps = componentList(mask, w, h, Math.ceil(maxArea));
    var best = null;
    var bestD = Infinity;
    for (index = 0; index < comps.length; index += 1) {
      var cells = comps[index];
      if (cells.length < minArea || cells.length > maxArea) continue;
      var sx = 0;
      var sy = 0;
      var sw = 0;
      var peak = 0;
      var c;
      for (c = 0; c < cells.length; c += 1) {
        var cell = cells[c];
        var val = score.score[cell];
        if (val > peak) peak = val;
        sx += (rect.x + (cell % w) + 0.5) * val;
        sy += (rect.y + Math.floor(cell / w) + 0.5) * val;
        sw += val;
      }
      if (sw <= 0 || peak < floor) continue;
      var cx = sx / sw;
      var cy = sy / sw;
      var dx = cx - centre.x;
      var dy = cy - centre.y;
      var dist = dx * dx + dy * dy;
      if (dist < bestD) {
        bestD = dist;
        best = { x: cx, y: cy, peak: peak, radius: Math.sqrt(cells.length / Math.PI) };
      }
    }
    return best;
  }

  function launchWindow(seed, k, picture, blob) {
    var H = picture.height;
    var floor = DEFAULTS.searchRadiusBalls * blob.rb * (k + 1);
    var up = Math.max(floor, (DEFAULTS.launchUpBase + DEFAULTS.launchUpPerFrame * k) * H);
    var side = Math.max(floor, (DEFAULTS.launchSideBase + DEFAULTS.launchSidePerFrame * k) * H);
    var down = DEFAULTS.launchDown * H;
    return {
      rect: clampRect(seed.x - side, seed.y - up, side * 2, up + down, picture),
      pred: { x: seed.x, y: seed.y - up * 0.5 },
      sigma: Math.max(side, up * 0.5),
      outside: windowOutside({ x: seed.x, y: seed.y - up * 0.5 }, Math.max(side, up * 0.5), picture),
    };
  }

  // The decoded frames around the mark, kept while the tracker runs (PM,
  // 5 Dec 2026: seeds from the ring must be cheap). A kept frame is a copy
  // of the picture around the mark; a read outside it goes to the Clip.
  // frameFor(frame, rect) resolves a frame that covers rect; three(frame,
  // rect, older1, older2) resolves the frame and the two before it, all
  // covering rect; cover(image, rect) resolves image, or the whole frame
  // when image is a kept copy that does not cover rect.
  function keptFrames(options, mark) {
    var W = options.pictureSize.width;
    var H = options.pictureSize.height;
    var picture = { width: W, height: H };
    var region = clampRect(mark.x - DEFAULTS.keepSide * H, mark.y - DEFAULTS.keepUp * H,
      2 * DEFAULTS.keepSide * H, (DEFAULTS.keepUp + DEFAULTS.keepDown) * H, picture);
    var limit = region ? Math.floor(DEFAULTS.keepBytes / (region.w * region.h * 4)) : 0;
    var kept = new Map();
    function inside(rect) {
      return !!rect && rect.x >= region.x && rect.y >= region.y &&
        rect.x + rect.w <= region.x + region.w && rect.y + rect.h <= region.y + region.h;
    }
    function keptImage(frame, pixels) {
      return {
        frame: frame,
        width: W,
        height: H,
        kept: true,
        rect: function (x, y, w, h) {
          var r = clampRect(x, y, w, h, picture);
          if (!r || !inside(r)) throw new Error("outside the kept picture");
          var out = new Uint8ClampedArray(r.w * r.h * 4);
          var row;
          for (row = 0; row < r.h; row += 1) {
            var from = ((r.y - region.y + row) * region.w + (r.x - region.x)) * 4;
            out.set(pixels.subarray(from, from + r.w * 4), row * r.w * 4);
          }
          return { data: out, width: r.w, height: r.h };
        },
      };
    }
    // getImageData's pixels are the caller's own; anything else is copied.
    function fresh(px) {
      if (typeof ImageData !== "undefined" && px instanceof ImageData) return px.data;
      return new Uint8ClampedArray(px.data);
    }
    function readWhole(frame) {
      return Promise.resolve(options.read(frame)).then(function (image) {
        if (limit > 0 && !kept.has(frame) && kept.size < limit) {
          var px = image.rect(region.x, region.y, region.w, region.h);
          if (px.width === region.w && px.height === region.h) kept.set(frame, keptImage(frame, fresh(px)));
        }
        return image;
      });
    }
    function covers(image, rect) {
      return !image.kept || inside(rect);
    }
    function frameFor(frame, rect) {
      var hit = kept.get(frame);
      if (hit && inside(rect)) return Promise.resolve(hit);
      return readWhole(frame);
    }
    function three(frame, rect, older1, older2) {
      return frameFor(frame, rect).then(function (image) {
        if (covers(image, rect) && covers(older1, rect) && covers(older2, rect)) return [image, older1, older2];
        // The Clip's reader holds only the last three frames it decoded:
        // all three are read from it again, the newest last.
        var list = [];
        return readWhole(older2.frame).then(function (o2) {
          list[2] = o2;
          return readWhole(older1.frame);
        }).then(function (o1) {
          list[1] = o1;
          return readWhole(frame);
        }).then(function (now) {
          list[0] = now;
          return list;
        });
      });
    }
    function cover(image, rect) {
      if (covers(image, rect)) return Promise.resolve(image);
      return readWhole(image.frame);
    }
    if (!region) {
      return {
        frameFor: function (frame) { return Promise.resolve(options.read(frame)); },
        three: function (frame, rect, older1, older2) {
          return Promise.resolve(options.read(frame)).then(function (image) { return [image, older1, older2]; });
        },
        cover: function (image) { return Promise.resolve(image); },
      };
    }
    return { frameFor: frameFor, three: three, cover: cover };
  }

  // Whether a track may lead the Flight Path fit (PM, 5 Dec 2026): enough
  // points, rising from the mark, and its launch consistent with the
  // signature. Resolves to "" when it may, else the reason it may not.
  function leadProblem(run, seed) {
    var points = run.points;
    if (points.length < DEFAULTS.leadPoints) return "short";
    var first = points[0];
    var rise = seed.y - first.y;
    if (rise <= 0) return "not-rising";
    if (Math.abs(first.x - seed.x) > DEFAULTS.leadSideShare * rise) return "sideways";
    var later = points[DEFAULTS.leadPoints - 1];
    if (later.y >= first.y) return "not-rising";
    if (Math.abs(later.x - seed.x) > DEFAULTS.leadSideShare * (seed.y - later.y)) return "sideways";
    if (!run.launchOk) return "not-ball";
    return "";
  }

  // One run of the tracker from one seed.
  function trackFrom(options, seed, mark, quick, frames) {
    var startFrame = options.startFrame;
    var endFrame = options.endFrame;
    var picture = {
      width: options.pictureSize.width,
      height: options.pictureSize.height,
    };
    return measureSignature(frames.frameFor, seed, picture, startFrame).then(function (measured) {
      var first = measured.first;
      var signature = measured.signature;
      var blob = signature;
      // The ball's apparent radius so far: it shrinks with distance, so
      // each frame's search is sized for what the flight so far expects.
      var radiusNow = signature.rb;
      var points = [];
      var lastFound = startFrame;
      var misses = 0;
      var lastPeak = 0;
      var older2 = first;
      var older1 = first;
      // Where the launch search starts from: the seed, or the settled first
      // launch point when the signature did not come from the ball at rest.
      var origin = { x: seed.x, y: seed.y, frame: startFrame };
      var settled = [];
      var launchOk = signature.source === "before";

      function finish(stopReason) {
        return {
          startFrame: startFrame,
          seed: { x: seed.x, y: seed.y },
          points: settled.concat(points),
          lastFrame: lastFound,
          stopReason: stopReason,
          signature: signature,
          launchOk: launchOk,
        };
      }

      function velocity() {
        if (points.length >= 2) {
          var a = points[points.length - 2];
          var b = points[points.length - 1];
          var gap = b.frame - a.frame;
          return { x: (b.x - a.x) / gap, y: (b.y - a.y) / gap };
        }
        if (points.length === 1) {
          var p = points[0];
          var g = p.frame - origin.frame;
          return { x: (p.x - origin.x) / g, y: (p.y - origin.y) / g };
        }
        return null;
      }

      function step(frame) {
        if (frame > endFrame) return finish("hang-time");
        var rect;
        var pred;
        var sigma;
        var above = null;
        var gate = null;
        var v = velocity();
        if (!v) {
          var launch = launchWindow(origin, frame - origin.frame, picture, blob);
          if (launch.outside) return finish("left-picture");
          rect = launch.rect;
          pred = launch.pred;
          sigma = launch.sigma;
          above = origin.y + DEFAULTS.launchDown * picture.height;
        } else {
          var last = points[points.length - 1];
          var gap = frame - last.frame;
          var speed = Math.sqrt(v.x * v.x + v.y * v.y);
          pred = { x: last.x + v.x * gap, y: last.y + v.y * gap };
          var radius = DEFAULTS.searchRadiusBalls * blob.rb + DEFAULTS.velocityScale * speed * Math.max(1, gap);
          radius *= 1 + DEFAULTS.missGrowth * misses;
          var centreOff = pred.x < 0 || pred.y < 0 || pred.x >= picture.width || pred.y >= picture.height;
          if (centreOff || windowOutside(pred, radius, picture)) return finish("left-picture");
          rect = clampRect(pred.x - radius, pred.y - radius, radius * 2, radius * 2, picture);
          sigma = radius / 2;
          gate = DEFAULTS.gateBalls * radiusNow * (1 + DEFAULTS.missGrowth * misses) + DEFAULTS.gateSpeedShare * speed * gap;
          // Up to its apex the ball does not move down the picture: the
          // velocity of a flying ball cannot turn from rising to falling
          // in a frame. A candidate below the last position is grass, a
          // foot or the golfer, not the ball.
          if (v.y < 0) above = last.y + DEFAULTS.riseSlackBalls * blob.rb * gap;
        }
        if (!rect) return finish("left-picture");
        return frames.three(frame, rect, older1, older2).then(function (images) {
          var image = images[0];
          older1 = images[1];
          older2 = images[2];
          var blended = frame - origin.frame <= DEFAULTS.tintFrames || radiusNow <= DEFAULTS.tintRadiusShare * signature.rb;
          var scores = scoreRects(image, older1, older2, rect, signature, blended, !!v);
          var size = v ? { rb: radiusNow, cb: blob.cb } : blob;
          var found = locate(
            scores[0], scores[1], scores[2],
            rect, pred, sigma, size, above, v ? null : origin, gate, lastPeak, misses > 0
          );
          function lookInBox() {
            if (found) return Promise.resolve(found);
            // Look in a box around the last ball position for the same
            // signature. The last position is the latest tracked point,
            // or the Initial Ball Position before the first point.
            var lastPos = points.length ? points[points.length - 1] : (settled.length ? settled[settled.length - 1] : origin);
            var boxR = Math.max(DEFAULTS.searchRadiusBalls * radiusNow * 2, 0.12 * picture.height);
            boxR *= 1 + DEFAULTS.missGrowth * misses;
            if (v) {
              var gapNow = frame - lastPos.frame;
              var speedNow = Math.sqrt(v.x * v.x + v.y * v.y);
              boxR = Math.max(boxR, DEFAULTS.searchRadiusBalls * radiusNow + DEFAULTS.velocityScale * speedNow * Math.max(1, gapNow));
            }
            var box = clampRect(lastPos.x - boxR, lastPos.y - boxR, boxR * 2, boxR * 2, picture);
            if (!box) return Promise.resolve(null);
            return Promise.all([
              frames.cover(image, box),
              frames.cover(older1, box),
              frames.cover(older2, box),
            ]).then(function (covered) {
              var colourScores = scoreRects(covered[0], covered[1], covered[2], box, signature, blended, false);
              var spot = signatureSpot(colourScores[0], box, lastPos, v ? radiusNow : signature.rb);
              // A static patch (a painted mark, a shoe) is already the same
              // signature on the frame before. A ball that moved here is not.
              if (spot) {
                var sx = Math.round(spot.x - box.x - 0.5);
                var sy = Math.round(spot.y - box.y - 0.5);
                if (sx >= 0 && sy >= 0 && sx < box.w && sy < box.h) {
                  var at = sy * box.w + sx;
                  var nowScore = colourScores[0].score[at];
                  var beforeScore = colourScores[1].score[at];
                  if (beforeScore >= 70 && beforeScore >= nowScore - 8) spot = null;
                }
              }
              if (spot && above !== null && spot.y > above) spot = null;
              if (spot && !v) {
                var riseSpot = origin.y - spot.y;
                if (riseSpot < DEFAULTS.launchRiseBalls * signature.rb) spot = null;
              }
              if (covered[1] !== older1) older1 = covered[1];
              if (covered[2] !== older2) older2 = covered[2];
              return spot;
            }, function () {
              return null;
            });
          }
          return lookInBox().then(function (spot) {
            if (spot) found = spot;
            return afterLocate(frame, found, image);
          });
        });
      }

      function afterLocate(frame, found, image) {
          older2 = older1;
          older1 = image;
          if (found && !points.length && !settled.length) {
            // A first point off to the side of the mark, or below it, is
            // not the ball rising from it (a club head swinging away): a
            // run from the ring cannot lead the fit, so it stops at once.
            var rise = mark.y - found.y;
            if (quick && (rise <= 0 || Math.abs(found.x - mark.x) > DEFAULTS.leadSideShare * rise)) {
              points.push({ frame: frame, x: found.x, y: found.y });
              lastFound = frame;
              return finish("sideways");
            }
          }
          if (found && !points.length && !settled.length && signature.source !== "before") {
            // The first launch point, with no signature from the ball at
            // rest: the ball there, settled to the pixel, gives the
            // signature and the start of the rest of the launch.
            var reach = DEFAULTS.launchReach * picture.height;
            var around = clampRect(found.x - reach, found.y - reach, 2 * reach, 2 * reach, picture);
            return frames.cover(image, around).then(function (whole) {
              if (whole !== image) older1 = whole;
              return afterLaunch(frame, found, launchBall(whole, found, picture, signature));
            });
          }
          return afterFound(frame, found);
      }

      // The first launch point measured: the ball there, or null when
      // nothing there is ball-like.
      function afterLaunch(frame, found, ball) {
        // Nothing ball-like there: this run cannot lead the fit (a run from
        // the ring stops at once).
        if (!ball && quick) return finish("not-ball");
        if (ball) launchOk = true;
        var sameAsImpact = !ball || signature.source === "impact" && deltaE(ball.signature.lab, signature.lab) <= DEFAULTS.sigAgree &&
          ball.signature.rb <= 1.6 * signature.rb && signature.rb <= 1.6 * ball.signature.rb;
        // When the impact frame showed this same ball (or nothing there is
        // ball-like), the signature stands and the launch goes on as found.
        if (sameAsImpact) return afterFound(frame, found);
        settled.push({ frame: frame, x: ball.x, y: ball.y });
        signature = ball.signature;
        blob = signature;
        radiusNow = signature.rb;
        origin = { x: ball.x, y: ball.y, frame: frame };
        lastFound = frame;
        lastPeak = found.peak;
        misses = 0;
        return step(frame + 1);
      }

      function afterFound(frame, found) {
        if (found) {
          points.push({ frame: frame, x: found.x, y: found.y });
          lastFound = frame;
          lastPeak = found.peak;
          radiusNow = Math.min(signature.rb, Math.min(DEFAULTS.growStep * radiusNow,
            Math.max(DEFAULTS.minRadius, DEFAULTS.shrinkStep * radiusNow, 0.5 * radiusNow + 0.5 * found.radius)));
          misses = 0;
        } else {
          misses += 1;
          if (misses >= DEFAULTS.missLimit) return finish("not-visible");
        }
        return step(frame + 1);
      }

      return step(startFrame + 1);
    });
  }

  // The track from the Customer's mark (PM, 5 Dec 2026). The mark itself
  // first; when that track may not lead the fit, a small ring of seeds
  // around it, nearest first, stopping at the first that may. A mark a
  // pixel or two off finds the same ball and, settled on it, the same
  // track. Resolves the track with leads (whether it may lead the fit),
  // leadProblem, seedUsed and tries.
  function track(options) {
    var seed = { x: options.seed.x, y: options.seed.y };
    var W = options.pictureSize.width;
    var H = options.pictureSize.height;
    var offsets = [];
    DEFAULTS.ringSteps.forEach(function (stepSize) {
      [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (d) {
        offsets.push({ x: d[0] * stepSize * W, y: d[1] * stepSize * H });
      });
    });
    var tries = 0;
    var frames = keptFrames(options, seed);
    function done(run, used, problem) {
      return deepFreeze({
        startFrame: run.startFrame,
        seed: seed,
        points: run.points,
        lastFrame: run.lastFrame,
        stopReason: run.stopReason,
        signature: run.signature || null,
        leads: !problem,
        leadProblem: problem || null,
        seedUsed: { x: used.x, y: used.y },
        tries: tries,
      });
    }
    function attempt(at) {
      tries += 1;
      return trackFrom(options, at, seed, tries > 1, frames).then(function (run) {
        return { run: run, at: at, problem: leadProblem(run, seed) };
      });
    }
    return attempt(seed).then(function (centre) {
      if (!centre.problem) return done(centre.run, seed, "");
      function next(i) {
        if (i >= offsets.length) return done(centre.run, seed, centre.problem);
        var at = { x: seed.x + offsets[i].x, y: seed.y + offsets[i].y };
        if (at.x < 0 || at.y < 0 || at.x >= W || at.y >= H) return next(i + 1);
        return attempt(at).then(function (tried) {
          if (!tried.problem) return done(tried.run, at, "");
          return next(i + 1);
        });
      }
      return next(0);
    });
  }

  return {
    DEFAULTS: DEFAULTS,
    track: track,
  };
}));
