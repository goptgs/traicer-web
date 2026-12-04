/*
 * Flight Modeller ball track. Pure. No DOM.
 *
 * The seed is the Customer's Initial Ball Position on the Impact Timing
 * frame. The track follows the ball until it is no longer visible, and it
 * never runs past the landing frame. That frame is the end of the
 * Hang Time, passed in as endFrame.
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
    searchRadiusBalls: 4,
    velocityScale: 1.5,
    earlyFrameCount: 3,
    earlyWindowFactor: 0.03,
    brightFloor: 12,
    brightContrast: 0.35,
    motionFloor: 10,
    areaFactor: 9,
    missLimit: 2,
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

  function locate(current, previous, rect, pred, radius, blob) {
    if (!current || !previous) return null;
    if (current.width !== rect.w || current.height !== rect.h) return null;
    if (previous.width !== rect.w || previous.height !== rect.h) return null;
    var bg = medianOf(current.lumas);
    var brightCut = Math.max(DEFAULTS.brightFloor, DEFAULTS.brightContrast * blob.cb);
    var motionCut = DEFAULTS.motionFloor;
    var count = current.lumas.length;
    var motion = new Uint8Array(count);
    var bright = new Uint8Array(count);
    var index;
    for (index = 0; index < count; index += 1) {
      var excess = current.lumas[index] - bg;
      if (excess >= brightCut) bright[index] = 1;
      if (excess >= brightCut && Math.abs(current.lumas[index] - previous.lumas[index]) >= motionCut) {
        motion[index] = 1;
      }
    }
    var maxArea = DEFAULTS.areaFactor * Math.PI * blob.rb * blob.rb;
    var components = componentList(motion, current.width, current.height, maxArea);
    var best = null;
    var bestScore = -Infinity;
    for (index = 0; index < components.length; index += 1) {
      var score = scoreComponent(components[index], current.lumas, current.width, rect, pred, radius, bg);
      if (score > bestScore) {
        bestScore = score;
        best = components[index];
      }
    }
    if (!best) return null;
    // The motion test keeps a static bright object out. The ball's middle
    // often fails that test because it was already bright on the previous
    // frame. The centre is the bright pixels joined to the moving part.
    var body = growBright(best, bright, current.width, current.height, maxArea);
    return centroid(body || best, current.lumas, current.width, rect);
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
      var prevPos = null;
      var lastPos = { x: seed.x, y: seed.y };
      var lastFound = startFrame;
      var misses = 0;
      var searched = 0;
      var prevImage = first;

      function step(frame) {
        if (frame > endFrame) {
          return finish(startFrame, seed, points, lastFound, "hang-time");
        }
        var vx = prevPos ? lastPos.x - prevPos.x : 0;
        var vy = prevPos ? lastPos.y - prevPos.y : 0;
        var speed = Math.sqrt(vx * vx + vy * vy);
        var pred = { x: lastPos.x + vx, y: lastPos.y + vy };
        var radius = Math.max(
          DEFAULTS.searchRadiusBalls * blob.rb,
          DEFAULTS.velocityScale * speed + DEFAULTS.searchRadiusBalls * blob.rb
        );
        searched += 1;
        if (searched <= DEFAULTS.earlyFrameCount) {
          radius = Math.max(radius, DEFAULTS.earlyWindowFactor * picture.height);
        }
        if (windowOutside(pred, radius, picture)) {
          return finish(startFrame, seed, points, lastFound, "left-picture");
        }
        var rect = clampRect(pred.x - radius, pred.y - radius, radius * 2, radius * 2, picture);
        if (!rect) {
          return finish(startFrame, seed, points, lastFound, "left-picture");
        }
        return Promise.resolve(read(frame)).then(function (image) {
          var current = readRect(image, rect);
          var previous = readRect(prevImage, rect);
          var found = locate(current, previous, rect, pred, radius, blob);
          prevImage = image;
          if (found) {
            points.push({ frame: frame, x: found.x, y: found.y });
            prevPos = lastPos;
            lastPos = { x: found.x, y: found.y };
            lastFound = frame;
            misses = 0;
          } else {
            misses += 1;
            if (misses >= DEFAULTS.missLimit) {
              return finish(startFrame, seed, points, lastFound, "not-visible");
            }
            prevPos = lastPos;
            lastPos = { x: pred.x, y: pred.y };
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
