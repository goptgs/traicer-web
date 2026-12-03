/*
 * Flight Fit. Pure. No DOM.
 *
 * One point on the picture per frame, from the Impact Timing frame
 * to the Landing Moment frame. The first point is the Initial Ball
 * Position. The last point is the Landing Location. Between them the
 * curve is one smooth arc. A longer Hang Time lifts that arc.
 * Where the ball was not seen, the same curve carries the flight
 * through to the Landing Location.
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

  var LAMBDA = 0.05;
  var SAMPLE_COUNT = 200;
  var K_STEP = 0.05;
  var K_MAX = 3;
  var C_STEP = 0.05;
  var C_MAX = 2;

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

  function trackList(track) {
    if (!track) return [];
    if (Array.isArray(track)) return track;
    if (Array.isArray(track.points)) return track.points;
    return [];
  }

  function expMinus(k) {
    return Math.exp(-k);
  }

  function gAt(s, k, ek) {
    if (k === 0) return s;
    return (1 - Math.exp(-k * s)) / (1 - ek);
  }

  function gPrimeEnds(k) {
    if (k === 0) return { at0: 1, at1: 1 };
    var ek = expMinus(k);
    var denom = 1 - ek;
    return { at0: k / denom, at1: k * ek / denom, ek: ek };
  }

  function hAt(s, c) {
    return s * (1 - s) * (1 + c * s);
  }

  function minimumA(y0, y1, prime, c, height) {
    var atLanding = 1.25 * (y0 - y1) * prime.at1 / (1 + c);
    var atImpact = 1.25 * (y1 - y0) * prime.at0;
    var floor = 0.02 * height;
    return Math.max(atLanding, atImpact, floor);
  }

  function screenSamples(y0, y1, k, c, A, ek) {
    var samples = new Array(SAMPLE_COUNT);
    var last = SAMPLE_COUNT - 1;
    var index;
    for (index = 0; index < SAMPLE_COUNT; index += 1) {
      var s = index / last;
      samples[index] = y0 + (y1 - y0) * gAt(s, k, ek) - A * hAt(s, c);
    }
    return samples;
  }

  // One turning point, and it is a screen-y minimum: the ball rises, then falls.
  function singleRiseAndFall(samples) {
    var prev = samples[0];
    var prevSign = 0;
    var firstSign = 0;
    var turns = 0;
    var index;
    for (index = 1; index < samples.length; index += 1) {
      var diff = samples[index] - prev;
      prev = samples[index];
      if (Math.abs(diff) <= 1e-4) continue;
      var sign = diff > 0 ? 1 : -1;
      if (firstSign === 0) firstSign = sign;
      if (prevSign !== 0 && sign !== prevSign) turns += 1;
      prevSign = sign;
    }
    return turns === 1 && firstSign < 0 && prevSign > 0;
  }

  function frameYs(y0, y1, k, c, A, ek, span) {
    var count = span + 1;
    var values = new Array(count);
    var index;
    for (index = 0; index < count; index += 1) {
      var s = index / span;
      values[index] = y0 + (y1 - y0) * gAt(s, k, ek) - A * hAt(s, c);
    }
    return values;
  }

  function framesRiseThenFall(values) {
    var count = values.length;
    if (count < 3) return false;
    var minIndex = 0;
    var index;
    for (index = 1; index < count; index += 1) {
      if (values[index] < values[minIndex]) minIndex = index;
    }
    if (minIndex <= 0 || minIndex >= count - 1) return false;
    for (index = 1; index <= minIndex; index += 1) {
      if (!(values[index] < values[index - 1])) return false;
    }
    for (index = minIndex + 1; index < count; index += 1) {
      if (!(values[index] > values[index - 1])) return false;
    }
    return true;
  }

  function collectUsed(points, itFrame, lmFrame, width, height) {
    var used = [];
    var index;
    for (index = 0; index < points.length; index += 1) {
      var point = points[index];
      if (point.frame < itFrame || point.frame > lmFrame) continue;
      used.push({
        frame: point.frame,
        s: (point.frame - itFrame) / (lmFrame - itFrame),
        x: point.x * width,
        y: point.y * height,
      });
    }
    return used;
  }

  function search(used, x0, y0, x1, y1, A0, height, span) {
    var best = null;
    var kSteps = Math.round(K_MAX / K_STEP);
    var cSteps = Math.round(C_MAX / C_STEP);
    var ik;
    for (ik = 0; ik <= kSteps; ik += 1) {
      var k = ik * K_STEP;
      var prime = gPrimeEnds(k);
      var ek = prime.ek;
      var progress = new Array(used.length);
      var i;
      for (i = 0; i < used.length; i += 1) {
        progress[i] = gAt(used[i].s, k, ek);
      }
      var ic;
      for (ic = 0; ic <= cSteps; ic += 1) {
        var c = ic * C_STEP;
        var floorA = minimumA(y0, y1, prime, c, height);
        var sumBaseH = 0;
        var sumH2 = 0;
        for (i = 0; i < used.length; i += 1) {
          var h = hAt(used[i].s, c);
          var base = y0 + (y1 - y0) * progress[i];
          sumBaseH += (base - used[i].y) * h;
          sumH2 += h * h;
        }
        var raw = (sumBaseH + LAMBDA * A0) / (sumH2 + LAMBDA);
        var A = raw < floorA ? floorA : raw;
        var samples = screenSamples(y0, y1, k, c, A, ek);
        if (!singleRiseAndFall(samples)) continue;
        var onFrames = frameYs(y0, y1, k, c, A, ek, span);
        if (!framesRiseThenFall(onFrames)) continue;
        var cost = LAMBDA * (A - A0) * (A - A0);
        for (i = 0; i < used.length; i += 1) {
          var heightTerm = hAt(used[i].s, c);
          var px = x0 + (x1 - x0) * progress[i];
          var py = y0 + (y1 - y0) * progress[i] - A * heightTerm;
          var dx = px - used[i].x;
          var dy = py - used[i].y;
          cost += dx * dx + dy * dy;
        }
        if (!best || cost < best.cost) {
          best = { k: k, c: c, A: A, cost: cost };
        }
      }
    }
    return best;
  }

  function fallback(y0, y1, A0, height) {
    var prime = gPrimeEnds(0);
    var floorA = minimumA(y0, y1, prime, 0, height);
    return { k: 0, c: 0, A: A0 > floorA ? A0 : floorA };
  }

  function emptyChoice(y0, y1, A0, height) {
    var prime = gPrimeEnds(0.8);
    var floorA = minimumA(y0, y1, prime, 0.6, height);
    return { k: 0.8, c: 0.6, A: A0 > floorA ? A0 : floorA };
  }

  function rmsOf(used, x0, y0, x1, y1, choice) {
    if (used.length === 0) return 0;
    var prime = gPrimeEnds(choice.k);
    var sum = 0;
    var index;
    for (index = 0; index < used.length; index += 1) {
      var s = used[index].s;
      var px = x0 + (x1 - x0) * gAt(s, choice.k, prime.ek);
      var py = y0 + (y1 - y0) * gAt(s, choice.k, prime.ek) - choice.A * hAt(s, choice.c);
      var dx = px - used[index].x;
      var dy = py - used[index].y;
      sum += dx * dx + dy * dy;
    }
    return Math.sqrt(sum / used.length);
  }

  function fit(options) {
    var ibp = options.ibp;
    var ll = options.ll;
    var itFrame = options.itFrame;
    var lmFrame = options.lmFrame;
    var frameRate = options.frameRate;
    var picture = options.pictureSize;
    var width = picture.width;
    var height = picture.height;
    var span = lmFrame - itFrame;
    var seconds = span * frameRate.denominator / frameRate.numerator;
    var A0 = 0.14 * seconds * seconds * height;
    var x0 = ibp.x * width;
    var y0 = ibp.y * height;
    var x1 = ll.x * width;
    var y1 = ll.y * height;
    var used = collectUsed(trackList(options.track), itFrame, lmFrame, width, height);
    var choice;
    if (used.length === 0) {
      choice = emptyChoice(y0, y1, A0, height);
    } else {
      choice = search(used, x0, y0, x1, y1, A0, height, span);
      if (!choice) choice = fallback(y0, y1, A0, height);
    }
    var prime = gPrimeEnds(choice.k);
    var points = [];
    var minIndex = 0;
    var frame;
    for (frame = itFrame; frame <= lmFrame; frame += 1) {
      var s = (frame - itFrame) / span;
      var xPx = x0 + (x1 - x0) * gAt(s, choice.k, prime.ek);
      var yPx = y0 + (y1 - y0) * gAt(s, choice.k, prime.ek) - choice.A * hAt(s, choice.c);
      var point = {
        frame: frame,
        x: xPx / width,
        y: yPx / height,
      };
      if (frame === itFrame) {
        point.x = ibp.x;
        point.y = ibp.y;
      } else if (frame === lmFrame) {
        point.x = ll.x;
        point.y = ll.y;
      }
      if (points.length === 0 || point.y < points[minIndex].y) minIndex = points.length;
      points.push(point);
    }
    return deepFreeze({
      startFrame: itFrame,
      endFrame: lmFrame,
      frameRate: {
        numerator: frameRate.numerator,
        denominator: frameRate.denominator,
      },
      pictureSize: { width: width, height: height },
      points: points,
      params: {
        k: choice.k,
        c: choice.c,
        A: choice.A,
        A0: A0,
        apexFrame: points[minIndex].frame,
        rmsPx: rmsOf(used, x0, y0, x1, y1, choice),
        trackPointsUsed: used.length,
      },
    });
  }

  return {
    fit: fit,
  };
}));
