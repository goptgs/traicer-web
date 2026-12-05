/*
 * Flight Modeller ball track. Pure. No DOM.
 *
 * The seed is the Customer's Initial Ball Position on the Impact Timing
 * frame. The track follows the ball until it is no longer visible, and it
 * never runs past the landing frame. That frame is the end of the
 * Hang Time, passed in as endFrame.
 *
 * Just after impact the ball is fast, small and blurred: a white streak
 * against sky and trees. So each frame is compared with the two frames
 * before it. A pixel counts as the ball when its whiteness (the least of
 * red, green and blue) has risen against both earlier frames. Blue sky,
 * green grass and the dark club head do not pass that test; a white ball
 * that has moved does.
 *
 * Until the first point is found, the search window starts at the seed and
 * grows upward along the launch, a little wider and taller each frame,
 * and the moving blob farthest from the seed is taken: the ball outruns
 * the club head, which is still beside it.
 * After that the next spot is predicted from the last two points, and
 * the window grows with the ball's picture speed and with each missed
 * frame. A few misses in a row end the track.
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
    followRisePeak: 18,
    bodyBalls: 2,
    // A followed ball does not fade to under this share of its last rise
    // in one frame; a noise speck near the prediction is far weaker.
    followPeakShare: 0.15,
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

  function lumaAt(data, index, defaults) {
    var offset = index * 4;
    return defaults.lumaR * data[offset] + defaults.lumaG * data[offset + 1] + defaults.lumaB * data[offset + 2];
  }

  function readRect(frameImage, rect) {
    var image = frameImage.rect(rect.x, rect.y, rect.w, rect.h);
    var count = image.width * image.height;
    var lumas = new Float64Array(count);
    var data = image.data;
    var index;
    for (index = 0; index < count; index += 1) {
      lumas[index] = lumaAt(data, index, DEFAULTS);
    }
    return {
      lumas: lumas,
      width: image.width,
      height: image.height,
    };
  }

  function medianOf(lumas) {
    var copy = Array.prototype.slice.call(lumas);
    copy.sort(function (left, right) {
      return left - right;
    });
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

  function measureSeed(frameImage, seed, picture) {
    var height = picture.height;
    var half = Math.max(DEFAULTS.seedWindowMin, DEFAULTS.seedWindowFactor * height);
    var rect = clampRect(seed.x - half, seed.y - half, half * 2, half * 2, picture);
    var fallback = {
      rb: Math.max(DEFAULTS.minRadius, DEFAULTS.fallbackRadiusFactor * height),
      cb: DEFAULTS.minContrast,
    };
    if (!rect) return fallback;
    var sample = readRect(frameImage, rect);
    var bg = medianOf(sample.lumas);
    var peakRadius = DEFAULTS.seedPeakRadiusFactor * height;
    var bestIndex = -1;
    var bestLuma = -1;
    var bestDistance = Infinity;
    var index;
    for (index = 0; index < sample.lumas.length; index += 1) {
      var px = rect.x + (index % sample.width) + 0.5;
      var py = rect.y + Math.floor(index / sample.width) + 0.5;
      var distance = Math.sqrt((px - seed.x) * (px - seed.x) + (py - seed.y) * (py - seed.y));
      if (distance > peakRadius) continue;
      var luma = sample.lumas[index];
      if (luma > bestLuma || (luma === bestLuma && distance < bestDistance)) {
        bestLuma = luma;
        bestDistance = distance;
        bestIndex = index;
      }
    }
    if (bestIndex < 0) return fallback;
    var contrast = bestLuma - bg;
    var threshold = bg + DEFAULTS.seedFill * contrast;
    var cells = flood(bestIndex, sample.width, sample.height, function (cell) {
      return sample.lumas[cell] >= threshold;
    });
    var radius = Math.max(DEFAULTS.minRadius, Math.sqrt(cells.length / Math.PI));
    if (contrast < DEFAULTS.minContrast) {
      return {
        rb: Math.max(DEFAULTS.minRadius, DEFAULTS.fallbackRadiusFactor * height),
        cb: DEFAULTS.minContrast,
      };
    }
    return { rb: radius, cb: contrast };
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

  function whiteRect(frameImage, rect) {
    var image = frameImage.rect(rect.x, rect.y, rect.w, rect.h);
    var count = image.width * image.height;
    var white = new Float64Array(count);
    var data = image.data;
    var index;
    for (index = 0; index < count; index += 1) {
      var offset = index * 4;
      white[index] = Math.min(data[offset], data[offset + 1], data[offset + 2]);
    }
    return { white: white, width: image.width, height: image.height };
  }

  /*
   * One frame's search. current, older1 and older2 are whiteness over the
   * same rect for this frame and the two before it. Returns the ball's
   * centre in picture pixels, or null.
   */
  function locate(current, older1, older2, rect, pred, sigma, blob, above, launchFrom, gate, lastPeak) {
    if (!current || !older1 || !older2) return null;
    var w = rect.w;
    var h = rect.h;
    if (current.width !== w || current.height !== h) return null;
    if (older1.width !== w || older1.height !== h) return null;
    if (older2.width !== w || older2.height !== h) return null;
    var bg = medianOf(current.white);
    var count = w * h;
    // Following (gated near the prediction), a fainter rise counts: the
    // far ball is a few blurred pixels against the sky.
    var excessMin = gate ? DEFAULTS.followExcess : DEFAULTS.whiteExcess;
    var riseMin = gate ? DEFAULTS.followRise : DEFAULTS.whiteRise;
    var peakMin = gate ? DEFAULTS.followRisePeak : DEFAULTS.whiteRisePeak;
    var rise = new Float64Array(count);
    var moving = new Uint8Array(count);
    var bright = new Uint8Array(count);
    var index;
    for (index = 0; index < count; index += 1) {
      var value = current.white[index];
      var excess = value - bg;
      if (excess < excessMin) continue;
      bright[index] = 1;
      var up = Math.min(value - older1.white[index], value - older2.white[index]);
      if (up >= riseMin) {
        moving[index] = 1;
        rise[index] = up;
      }
    }
    var maxArea = DEFAULTS.areaFactor * Math.PI * blob.rb * blob.rb;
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
      if (gate && lastPeak && peak < DEFAULTS.followPeakShare * lastPeak) continue;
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
        if (peak < DEFAULTS.launchPeakShare * blob.cb) continue;
        if (cells.length < DEFAULTS.launchAreaShare * Math.PI * blob.rb * blob.rb) continue;
        if (cells.length > DEFAULTS.launchMaxAreaShare * Math.PI * blob.rb * blob.rb) continue;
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
    // The leading edge of a moving ball rises in whiteness; its middle may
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
      var ex = current.white[at] - bg;
      if (ex <= 0) continue;
      tx += (rect.x + (at % w) + 0.5) * ex;
      ty += (rect.y + Math.floor(at / w) + 0.5) * ex;
      tw += ex;
    }
    if (tw <= 0) return null;
    return { x: tx / tw, y: ty / tw, peak: bestPeak };
  }

  function finish(startFrame, seed, points, lastFrame, stopReason) {
    return deepFreeze({
      startFrame: startFrame,
      seed: { x: seed.x, y: seed.y },
      points: points,
      lastFrame: lastFrame,
      stopReason: stopReason,
    });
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

  function track(options) {
    var seed = {
      x: options.seed.x,
      y: options.seed.y,
    };
    var startFrame = options.startFrame;
    var endFrame = options.endFrame;
    var picture = {
      width: options.pictureSize.width,
      height: options.pictureSize.height,
    };
    var read = options.read;
    return Promise.resolve(read(startFrame)).then(function (first) {
      var blob = measureSeed(first, seed, picture);
      var points = [];
      var lastFound = startFrame;
      var misses = 0;
      var lastPeak = 0;
      var older2 = first;
      var older1 = first;

      function velocity() {
        if (points.length >= 2) {
          var a = points[points.length - 2];
          var b = points[points.length - 1];
          var gap = b.frame - a.frame;
          return { x: (b.x - a.x) / gap, y: (b.y - a.y) / gap };
        }
        if (points.length === 1) {
          var p = points[0];
          var g = p.frame - startFrame;
          return { x: (p.x - seed.x) / g, y: (p.y - seed.y) / g };
        }
        return null;
      }

      function step(frame) {
        if (frame > endFrame) {
          return finish(startFrame, seed, points, lastFound, "hang-time");
        }
        var rect;
        var pred;
        var sigma;
        var above = null;
        var gate = null;
        var v = velocity();
        if (!v) {
          var launch = launchWindow(seed, frame - startFrame, picture, blob);
          if (launch.outside) return finish(startFrame, seed, points, lastFound, "left-picture");
          rect = launch.rect;
          pred = launch.pred;
          sigma = launch.sigma;
          above = seed.y + DEFAULTS.launchDown * picture.height;
        } else {
          var last = points[points.length - 1];
          var gap = frame - last.frame;
          var speed = Math.sqrt(v.x * v.x + v.y * v.y);
          pred = { x: last.x + v.x * gap, y: last.y + v.y * gap };
          var radius = DEFAULTS.searchRadiusBalls * blob.rb + DEFAULTS.velocityScale * speed * Math.max(1, gap);
          radius *= 1 + DEFAULTS.missGrowth * misses;
          var centreOff = pred.x < 0 || pred.y < 0 || pred.x >= picture.width || pred.y >= picture.height;
          if (centreOff || windowOutside(pred, radius, picture)) {
            return finish(startFrame, seed, points, lastFound, "left-picture");
          }
          rect = clampRect(pred.x - radius, pred.y - radius, radius * 2, radius * 2, picture);
          sigma = radius / 2;
          gate = DEFAULTS.gateBalls * blob.rb * (1 + DEFAULTS.missGrowth * misses) + DEFAULTS.gateSpeedShare * speed * gap;
          // Up to its apex the ball does not move down the picture: the
          // velocity of a flying ball cannot turn from rising to falling
          // in a frame. A candidate below the last position is grass, a
          // foot or the golfer, not the ball.
          if (v.y < 0) above = last.y + DEFAULTS.riseSlackBalls * blob.rb * gap;
        }
        if (!rect) return finish(startFrame, seed, points, lastFound, "left-picture");
        return Promise.resolve(read(frame)).then(function (image) {
          var found = locate(
            whiteRect(image, rect),
            whiteRect(older1, rect),
            whiteRect(older2, rect),
            rect, pred, sigma, blob, above, v ? null : seed, gate, lastPeak
          );
          older2 = older1;
          older1 = image;
          if (found) {
            points.push({ frame: frame, x: found.x, y: found.y });
            lastFound = frame;
            lastPeak = found.peak;
            misses = 0;
          } else {
            misses += 1;
            if (misses >= DEFAULTS.missLimit) {
              return finish(startFrame, seed, points, lastFound, "not-visible");
            }
          }
          return step(frame + 1);
        });
      }

      return step(startFrame + 1);
    });
  }

  return {
    DEFAULTS: DEFAULTS,
    track: track,
  };
}));
