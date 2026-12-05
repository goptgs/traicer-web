/*
 * Renderer. One per Clip.
 *
 * It draws the Traice on the Clip from the Flight Fit, in the Clip's
 * Style, and shows that Traicer while the Clip plays. The Clip itself
 * is not modified. Watching, and drawing the Traice again when a mark
 * moves, collect no Token and do not Export.
 *
 * The pure part (pictureToApp, pointsUpTo) has no DOM.
 *
 * Usable from Node (require) and from a browser script tag
 * (global Renderer).
 *
 * window.__renderer is a read-only view for tests. It is set when this
 * script loads in the browser. It has no effect on drawing.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.Renderer = api;
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var WINDOW_W = 768;
  var WINDOW_H = 432;
  var ORIGIN_X = 152;
  var ORIGIN_Y = 88;
  var EXAMPLE_TOKENS = 10;
  var CHIP_TEXT = "Working out your Traice\u2026";
  // Fade off after (PM, 5 Dec 2026): the Traice holds this long after
  // the landing frame, then fades out over FADE_SECONDS, as (1 - u)^2
  // (the earlier editor's trailOpacity: hold 1 s, fade 0.5 s).
  var FADE_AFTER_DEFAULT = 1.0;
  var FADE_AFTER_MAX = 3;
  var FADE_SECONDS = 0.5;
  var activeFade = FADE_AFTER_DEFAULT;

  var phase = "none";
  var shownGeneration = 0;
  var waitingGeneration = 0;
  var waitingRecord = null;
  var activeFit = null;
  var activeClip = null;
  var activeStyle = null;
  var activeOverlay = null;
  var currentTraicer = null;
  var drawnFrom = null;
  var drawnTo = null;
  var pointCount = 0;
  var lastFrame = null;
  var attached = false;
  var firstFired = false;
  var changeListeners = [];
  var firstListeners = [];
  var unsubscribeFit = null;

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

  function element(name) {
    return root.document.createElementNS(SVG_NS, name);
  }

  function handOffApi() {
    if (root && root.MarkingHandOff) return root.MarkingHandOff;
    if (typeof require === "function") return require("./hand-off");
    throw new Error("MarkingHandOff is not available.");
  }

  function styleApi() {
    if (root && root.TraiceStyle) return root.TraiceStyle;
    if (typeof require === "function") return require("./style");
    throw new Error("TraiceStyle is not available.");
  }

  function modeller() {
    if (root && root.FlightModeller) return root.FlightModeller;
    throw new Error("FlightModeller is not available.");
  }

  function coverDrawn(pictureSize) {
    var scale = Math.max(WINDOW_W / pictureSize.width, WINDOW_H / pictureSize.height);
    return {
      width: pictureSize.width * scale,
      height: pictureSize.height * scale,
    };
  }

  // Inverse of MarkingHandOff.pictureFraction, then the Clip window's
  // place on the editor: 152 across and 88 down.
  function pictureToApp(pt, pictureSize) {
    var width = pictureSize.width;
    var height = pictureSize.height;
    var scale = Math.max(WINDOW_W / width, WINDOW_H / height);
    var drawnWidth = width * scale;
    var drawnHeight = height * scale;
    var offsetX = (WINDOW_W - drawnWidth) / 2;
    var offsetY = (WINDOW_H - drawnHeight) / 2;
    return {
      x: ORIGIN_X + (pt.x * drawnWidth + offsetX),
      y: ORIGIN_Y + (pt.y * drawnHeight + offsetY),
    };
  }

  // Opacity of the whole Traice on `frame`: 1 until Fade off after has
  // passed since the landing frame, then down to 0 over FADE_SECONDS.
  function fadeOpacity(flightFit, frame, fadeAfter) {
    if (!flightFit || typeof fadeAfter !== "number" || typeof frame !== "number") return 1;
    var rate = flightFit.frameRate;
    if (!rate || !rate.numerator) return 1;
    var since = (frame - flightFit.endFrame) * rate.denominator / rate.numerator;
    if (since <= fadeAfter) return 1;
    var u = (since - fadeAfter) / FADE_SECONDS;
    if (u >= 1) return 0;
    return (1 - u) * (1 - u);
  }

  function pointsUpTo(flightFit, frame) {
    if (!flightFit || !flightFit.points) return [];
    var it = flightFit.startFrame;
    var landingFrame = flightFit.endFrame;
    if (typeof frame !== "number" || frame < it) return [];
    var limit = frame < landingFrame ? frame : landingFrame;
    var out = [];
    var index;
    for (index = 0; index < flightFit.points.length; index += 1) {
      var point = flightFit.points[index];
      if (point.frame <= limit) out.push(point);
    }
    return out;
  }

  function depthAt(profile, t) {
    if (!profile || profile.length < 2) return null;
    if (t <= profile[0].t) return profile[0].depth;
    var index;
    for (index = 1; index < profile.length; index += 1) {
      var a = profile[index - 1];
      var b = profile[index];
      if (t <= b.t) {
        var u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
        return a.depth + (b.depth - a.depth) * u;
      }
    }
    return profile[profile.length - 1].depth;
  }

  // The tracked or Customer-clicked position on a frame, as a picture
  // fraction, when the fit used it (not a dropped outlier).
  function ballOn(handOff, flightFit, frame) {
    var list = handOff && handOff["Tracked Ball Positions"];
    if (!list) return null;
    var dropped = flightFit.params && flightFit.params.outlierFrames;
    var index;
    for (index = 0; index < list.length; index += 1) {
      var item = list[index];
      if (item.frame !== frame) continue;
      if (!item.corrected && dropped && dropped.indexOf(frame) >= 0) return null;
      return item;
    }
    return null;
  }

  /*
   * The Traice to draw on a frame, as picture fractions with the Style's
   * warm and near values. Pure. The editor and the Exporter both use it,
   * so the Exported Traicer draws the same animated Traice.
   *   - nothing before Impact Timing; up to the frame on show after it;
   *     the whole Traice from the landing frame to the end of the Clip.
   *   - while the frame on show is a tracked or clicked frame, the tip
   *     is the ball's position on that frame.
   *   - warm runs 0 → 1 from impact to the apex, then 1 → 2 to landing.
   *   - near follows the ball's distance from the camera in the fit
   *     (log scale between the nearest and farthest), else the line.
   */
  // Picture pixels. The furthest the drawn tip moves from the fitted line
  // to sit on the tracked ball.
  var TIP_SNAP_PX = 24;

  function styledPoints(flightFit, frame, handOff) {
    var points = pointsUpTo(flightFit, frame);
    if (!points.length) return [];
    var start = flightFit.startFrame;
    var end = flightFit.endFrame;
    var params = flightFit.params || {};
    var apex = typeof params.apexFrame === "number" ? params.apexFrame : Math.round((start + end) / 2);
    if (apex <= start) apex = start + 1;
    if (apex >= end) apex = end;
    var profile = params.profile || null;
    var rate = flightFit.frameRate;
    var tick = rate ? rate.denominator / rate.numerator : 0;
    var nearDepth = null;
    var farDepth = null;
    if (profile && profile.length >= 2) {
      profile.forEach(function (row) {
        if (!(row.depth > 0)) return;
        if (nearDepth === null || row.depth < nearDepth) nearDepth = row.depth;
        if (farDepth === null || row.depth > farDepth) farDepth = row.depth;
      });
    }
    var out = [];
    var index;
    for (index = 0; index < points.length; index += 1) {
      var point = points[index];
      var f = point.frame;
      var warm = f <= apex
        ? (f - start) / (apex - start)
        : 1 + (end > apex ? (f - apex) / (end - apex) : 1);
      var near;
      var depth = nearDepth !== null && farDepth > nearDepth ? depthAt(profile, (f - start) * tick) : null;
      if (depth !== null && depth > 0) {
        near = 1 - Math.log(depth / nearDepth) / Math.log(farDepth / nearDepth);
      } else {
        near = 1 - (f - start) / Math.max(1, end - start);
      }
      if (near < 0) near = 0;
      if (near > 1) near = 1;
      out.push({ frame: f, x: point.x, y: point.y, warm: warm, near: near });
    }
    if (typeof frame === "number" && frame < end) {
      var ball = ballOn(handOff, flightFit, frame);
      var tip = out[out.length - 1];
      // Only a small step to the ball: when the Flight Fit is far from the
      // tracked ball, the tip stays on the fitted line (no visible kink).
      var size = flightFit.pictureSize || { width: 1, height: 1 };
      if (ball && tip.frame === frame
        && Math.hypot((ball.x - tip.x) * size.width, (ball.y - tip.y) * size.height) <= TIP_SNAP_PX) {
        tip.x = ball.x;
        tip.y = ball.y;
      }
    }
    return out;
  }

  function tokenText(count) {
    if (count === 1) return "1 Token";
    return count + " Tokens";
  }

  function tokenFill(count) {
    if (count === 0) return "#FFD60A";
    return "#E8F4FA";
  }

  function view() {
    return Object.freeze({
      state: phase,
      generation: phase === "none" ? 0 : shownGeneration,
      drawnFrom: drawnFrom,
      drawnTo: drawnTo,
      pointCount: pointCount,
    });
  }

  function emitChange() {
    var fns = changeListeners.slice();
    var index;
    for (index = 0; index < fns.length; index += 1) {
      try {
        fns[index](phase);
      } catch (err) {
        /* a listener must not stop the drawing */
      }
    }
  }

  function emitFirst() {
    var fns = firstListeners.slice();
    var index;
    for (index = 0; index < fns.length; index += 1) {
      try {
        fns[index]();
      } catch (err) {
        /* a listener must not stop the drawing */
      }
    }
  }

  function ensureLayer() {
    var clip = root.document.getElementById("traice-window");
    if (!clip) {
      clip = element("clipPath");
      clip.setAttribute("id", "traice-window");
      var rect = element("rect");
      rect.setAttribute("x", "152");
      rect.setAttribute("y", "88");
      rect.setAttribute("width", "768");
      rect.setAttribute("height", "432");
      rect.setAttribute("rx", "8");
      rect.setAttribute("ry", "8");
      clip.appendChild(rect);
    }
    var wrap = root.document.getElementById("traice-clip");
    if (!wrap) {
      wrap = element("g");
      wrap.setAttribute("id", "traice-clip");
      wrap.setAttribute("clip-path", "url(#traice-window)");
      wrap.setAttribute("pointer-events", "none");
    }
    var place = root.document.getElementById("place-marks");
    if (clip.parentNode !== activeOverlay) activeOverlay.insertBefore(clip, place);
    if (wrap.parentNode !== activeOverlay) activeOverlay.insertBefore(wrap, place);
    return wrap;
  }

  function paintFrame(frame) {
    if (typeof frame === "number") lastFrame = frame;
    var points = [];
    if (phase === "ready" && activeFit) {
      points = styledPoints(activeFit, lastFrame, currentTraicer && currentTraicer.handOff);
    }
    if (points.length) {
      drawnFrom = points[0].frame;
      drawnTo = points[points.length - 1].frame;
      pointCount = points.length;
    } else {
      drawnFrom = null;
      drawnTo = null;
      pointCount = 0;
    }
    var appPoints = [];
    var index;
    for (index = 0; index < points.length; index += 1) {
      var app = pictureToApp(points[index], activeClip.pictureSize);
      appPoints.push([app.x, app.y, points[index].warm, points[index].near]);
    }
    var drawn = coverDrawn(activeClip.pictureSize);
    var scale = styleApi().scaleFor(drawn.width, drawn.height);
    var group = styleApi().svgGroup(root.document, appPoints, scale, "traice");
    group.setAttribute("pointer-events", "none");
    var opacity = phase === "ready" && activeFit ? fadeOpacity(activeFit, lastFrame, activeFade) : 1;
    if (opacity < 1) group.setAttribute("opacity", String(Math.round(opacity * 1000) / 1000));
    var wrap = ensureLayer();
    var old = root.document.getElementById("traice");
    if (old && old.parentNode) old.parentNode.removeChild(old);
    wrap.appendChild(group);
  }

  function showChip() {
    var chip = root.document.getElementById("waiting-chip");
    if (!chip) {
      chip = element("g");
      chip.setAttribute("id", "waiting-chip");
      chip.setAttribute("pointer-events", "none");
      var rect = element("rect");
      rect.setAttribute("x", "376");
      rect.setAttribute("y", "452");
      rect.setAttribute("width", "320");
      rect.setAttribute("height", "52");
      rect.setAttribute("rx", "8");
      rect.setAttribute("ry", "8");
      rect.setAttribute("fill", "#0A1C2E");
      rect.setAttribute("stroke", "#2EE8FF");
      rect.setAttribute("stroke-width", "1.5");
      rect.setAttribute("opacity", "0.96");
      var circle = element("circle");
      circle.setAttribute("cx", "406");
      circle.setAttribute("cy", "484");
      circle.setAttribute("r", "7");
      circle.setAttribute("fill", "none");
      circle.setAttribute("stroke", "#16344A");
      circle.setAttribute("stroke-width", "2");
      var path = element("path");
      path.setAttribute("d", "M 406,477 A 7 7 0 0 1 413,484");
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "#2EE8FF");
      path.setAttribute("stroke-width", "2");
      path.setAttribute("stroke-linecap", "round");
      var text = element("text");
      text.setAttribute("x", "424");
      text.setAttribute("y", "486");
      text.setAttribute("font-family", "Inter");
      text.setAttribute("font-size", "14");
      text.setAttribute("font-weight", "500");
      text.setAttribute("fill", "#E8F4FA");
      text.textContent = CHIP_TEXT;
      chip.appendChild(rect);
      chip.appendChild(circle);
      chip.appendChild(path);
      chip.appendChild(text);
    }
    activeOverlay.appendChild(chip);
  }

  function removeChip() {
    var chip = root.document.getElementById("waiting-chip");
    if (chip && chip.parentNode) chip.parentNode.removeChild(chip);
  }

  function paintExport(ready) {
    var button = root.document.getElementById("export");
    if (!button) return;
    button.setAttribute("aria-disabled", ready ? "false" : "true");
    var rect = button.querySelector("rect");
    var label = button.querySelector("text");
    if (ready) {
      rect.setAttribute("fill", "#2EE8FF");
      rect.removeAttribute("stroke");
      rect.removeAttribute("stroke-width");
      label.setAttribute("fill", "#0A1A2C");
    } else {
      rect.setAttribute("fill", "#0A1C2E");
      rect.setAttribute("stroke", "#16344A");
      rect.setAttribute("stroke-width", "1");
      label.setAttribute("fill", "#C9D8E3");
    }
    // The balance belongs to the Cashier. Writing it here would put back
    // the starting number after a Token has been collected.
  }

  function ensureChrome() {
    if (root.document.getElementById("token-balance")) {
      paintExport(false);
      return;
    }
    var wordmark = root.document.getElementById("editor-wordmark");
    var balance = element("text");
    balance.setAttribute("id", "token-balance");
    // Editor v2 mockup: the balance in a pill, top right; Export is the
    // one primary button, at the right end of the tools row.
    balance.setAttribute("x", "1181");
    balance.setAttribute("y", "24.5");
    balance.setAttribute("text-anchor", "middle");
    balance.setAttribute("font-family", "Inter");
    balance.setAttribute("font-size", "12");
    balance.setAttribute("font-weight", "600");
    balance.setAttribute("fill", tokenFill(EXAMPLE_TOKENS));
    balance.textContent = tokenText(EXAMPLE_TOKENS);
    var button = element("g");
    button.setAttribute("id", "export");
    button.setAttribute("role", "button");
    button.setAttribute("aria-disabled", "true");
    var rect = element("rect");
    rect.setAttribute("x", "792");
    rect.setAttribute("y", "588");
    rect.setAttribute("width", "128");
    rect.setAttribute("height", "34");
    rect.setAttribute("rx", "8");
    rect.setAttribute("ry", "8");
    rect.setAttribute("fill", "#0A1C2E");
    rect.setAttribute("stroke", "#16344A");
    rect.setAttribute("stroke-width", "1");
    var label = element("text");
    label.setAttribute("x", "856");
    label.setAttribute("y", "610");
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("font-family", "Rajdhani");
    label.setAttribute("font-size", "15");
    label.setAttribute("font-weight", "700");
    label.setAttribute("letter-spacing", "0.4");
    label.setAttribute("fill", "#C9D8E3");
    label.textContent = "Export";
    button.appendChild(rect);
    button.appendChild(label);
    button.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
    });
    var pill = root.document.getElementById("token-pill");
    var tools = root.document.getElementById("frame-step");
    (tools || wordmark).insertAdjacentElement("afterend", button);
    (pill || wordmark).insertAdjacentElement("afterend", balance);
  }

  function setNone() {
    var changed = phase !== "none" || currentTraicer !== null;
    phase = "none";
    shownGeneration = 0;
    waitingGeneration = 0;
    waitingRecord = null;
    activeFit = null;
    currentTraicer = null;
    paintExport(false);
    removeChip();
    if (activeClip) paintFrame(lastFrame);
    if (changed) emitChange();
  }

  function becomeWaiting(gen, record) {
    var changed = phase !== "waiting" || shownGeneration !== gen;
    phase = "waiting";
    shownGeneration = gen;
    waitingGeneration = gen;
    waitingRecord = record;
    activeFit = null;
    currentTraicer = null;
    paintExport(false);
    paintFrame(lastFrame);
    showChip();
    if (changed) emitChange();
  }

  function becomeReady(gen, record, flightFit) {
    var changed = phase !== "ready" || shownGeneration !== gen || !currentTraicer;
    waitingGeneration = 0;
    waitingRecord = null;
    phase = "ready";
    shownGeneration = gen;
    activeFit = flightFit;
    currentTraicer = deepFreeze({
      generation: gen,
      handOff: record,
      flightFit: flightFit,
      style: activeStyle,
      clip: activeClip,
      fadeAfter: activeFade,
    });
    paintExport(true);
    removeChip();
    paintFrame(lastFrame);
    if (changed) emitChange();
    if (!firstFired) {
      firstFired = true;
      emitFirst();
    }
  }

  function attach(options) {
    if (unsubscribeFit) {
      unsubscribeFit();
      unsubscribeFit = null;
    }
    activeOverlay = options.overlay;
    activeStyle = options.style;
    activeClip = deepFreeze({
      src: options.clip.src,
      name: options.clip.name,
      frameRate: {
        numerator: options.clip.frameRate.numerator,
        denominator: options.clip.frameRate.denominator,
      },
      frameCount: options.clip.frameCount,
      pictureSize: {
        width: options.clip.pictureSize.width,
        height: options.clip.pictureSize.height,
      },
    });
    attached = true;
    firstFired = false;
    lastFrame = null;
    drawnFrom = null;
    drawnTo = null;
    pointCount = 0;
    ensureChrome();
    ensureLayer();
    setNone();
    unsubscribeFit = modeller().onFlightFit(function (flightFit, gen) {
      if (!attached || gen !== waitingGeneration || !waitingRecord) return;
      // The record as fitted: with the Tracked Ball Positions and the
      // Hang Time the Flight Fit used (flow v2).
      var fitted = modeller().current;
      var record = fitted && fitted.generation === gen && fitted.record ? fitted.record : waitingRecord;
      becomeReady(gen, record, flightFit);
    });
  }

  function handOffChanged(record) {
    if (!attached) return;
    if (!record) {
      setNone();
      return;
    }
    var current = modeller().current;
    if (current && current.flightFit && current.record && handOffApi().sameRecord(current.record, record)) {
      becomeReady(current.generation, current.record, current.flightFit);
      return;
    }
    var gen = current && current.generation ? current.generation : 0;
    becomeWaiting(gen, record);
  }

  // Fade off after changes only how the Traice fades: no refit. The
  // Traicer changes with it (the Export draws the same fade).
  function setFade(seconds) {
    var value = Math.max(0, Math.min(FADE_AFTER_MAX, Math.round(Number(seconds) * 10) / 10));
    if (!(value >= 0) || value === activeFade) return activeFade;
    activeFade = value;
    if (currentTraicer) {
      var next = {};
      Object.keys(currentTraicer).forEach(function (key) { next[key] = currentTraicer[key]; });
      next.fadeAfter = activeFade;
      currentTraicer = deepFreeze(next);
      paintFrame(lastFrame);
      emitChange();
    } else if (attached) {
      paintFrame(lastFrame);
    }
    return activeFade;
  }

  function frameShown(frame) {
    if (!attached) return;
    paintFrame(frame);
  }

  function onChange(fn) {
    changeListeners.push(fn);
    return function unsubscribe() {
      var index = changeListeners.indexOf(fn);
      if (index >= 0) changeListeners.splice(index, 1);
    };
  }

  function onFirstRender(fn) {
    firstListeners.push(fn);
    return function unsubscribe() {
      var index = firstListeners.indexOf(fn);
      if (index >= 0) firstListeners.splice(index, 1);
    };
  }

  if (root && root.document) {
    root.__renderer = function () {
      return view();
    };
  }

  return {
    EXAMPLE_TOKENS: EXAMPLE_TOKENS,
    FADE_AFTER_DEFAULT: FADE_AFTER_DEFAULT,
    FADE_AFTER_MAX: FADE_AFTER_MAX,
    FADE_SECONDS: FADE_SECONDS,
    fadeOpacity: fadeOpacity,
    setFade: setFade,
    fadeAfter: function () { return activeFade; },
    pictureToApp: pictureToApp,
    pointsUpTo: pointsUpTo,
    styledPoints: styledPoints,
    attach: attach,
    handOffChanged: handOffChanged,
    frameShown: frameShown,
    state: function () { return phase; },
    currentTraicer: function () { return currentTraicer; },
    onChange: onChange,
    onFirstRender: onFirstRender,
  };
}));
