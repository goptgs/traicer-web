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

  function pointsUpTo(flightFit, frame) {
    if (!flightFit || !flightFit.points) return [];
    var it = flightFit.startFrame;
    var lm = flightFit.endFrame;
    if (typeof frame !== "number" || frame < it) return [];
    var limit = frame < lm ? frame : lm;
    var out = [];
    var index;
    for (index = 0; index < flightFit.points.length; index += 1) {
      var point = flightFit.points[index];
      if (point.frame <= limit) out.push(point);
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
    if (phase === "ready" && activeFit) points = pointsUpTo(activeFit, lastFrame);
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
      appPoints.push([app.x, app.y]);
    }
    var drawn = coverDrawn(activeClip.pictureSize);
    var scale = styleApi().scaleFor(drawn.width, drawn.height);
    var group = styleApi().svgGroup(root.document, appPoints, scale, "traice");
    group.setAttribute("pointer-events", "none");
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
    var balance = root.document.getElementById("token-balance");
    balance.textContent = tokenText(EXAMPLE_TOKENS);
    balance.setAttribute("fill", tokenFill(EXAMPLE_TOKENS));
  }

  function ensureChrome() {
    if (root.document.getElementById("token-balance")) {
      paintExport(false);
      return;
    }
    var wordmark = root.document.getElementById("editor-wordmark");
    var balance = element("text");
    balance.setAttribute("id", "token-balance");
    balance.setAttribute("x", "1134");
    balance.setAttribute("y", "35");
    balance.setAttribute("text-anchor", "end");
    balance.setAttribute("font-family", "Inter");
    balance.setAttribute("font-size", "14");
    balance.setAttribute("font-weight", "500");
    balance.setAttribute("fill", tokenFill(EXAMPLE_TOKENS));
    balance.textContent = tokenText(EXAMPLE_TOKENS);
    var button = element("g");
    button.setAttribute("id", "export");
    button.setAttribute("role", "button");
    button.setAttribute("aria-disabled", "true");
    var rect = element("rect");
    rect.setAttribute("x", "1152");
    rect.setAttribute("y", "12");
    rect.setAttribute("width", "108");
    rect.setAttribute("height", "32");
    rect.setAttribute("rx", "6");
    rect.setAttribute("ry", "6");
    rect.setAttribute("fill", "#0A1C2E");
    rect.setAttribute("stroke", "#16344A");
    rect.setAttribute("stroke-width", "1");
    var label = element("text");
    label.setAttribute("x", "1206");
    label.setAttribute("y", "33");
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
    wordmark.insertAdjacentElement("afterend", button);
    wordmark.insertAdjacentElement("afterend", balance);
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
      becomeReady(gen, waitingRecord, flightFit);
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
    pictureToApp: pictureToApp,
    pointsUpTo: pointsUpTo,
    attach: attach,
    handOffChanged: handOffChanged,
    frameShown: frameShown,
    state: function () { return phase; },
    currentTraicer: function () { return currentTraicer; },
    onChange: onChange,
    onFirstRender: onFirstRender,
  };
}));
