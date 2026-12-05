/*
 * The one default Style, kept with the Clip.
 *
 * v1 ships one Style (PM, 4 Dec 2026, ruling 58): a warm gradient, red-
 * orange at impact turning yellow near the apex; a perspective taper,
 * thick near the ball and the camera, thin into the distance; a soft
 * glow; and no markers. Widths are specified for the 768×432 Clip window
 * and scale with the drawn picture. No DOM work at load. There is no pick.
 *
 * A point to draw is [x, y, warm, near]:
 *   warm  0 at impact (red-orange) to 1 at the apex (yellow); after the
 *         apex it eases back a little toward orange.
 *   near  1 near the camera (thick) to 0 far away (thin).
 * When warm or near is missing they follow the point's place on the line.
 *
 * Usable from Node (require) and from a browser script tag
 * (global TraiceStyle).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.TraiceStyle = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var REFERENCE_SHORT_SIDE = 432;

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

  function formatNumber(value) {
    var rounded = Math.round(value * 1000000) / 1000000;
    if (Object.is(rounded, -0)) rounded = 0;
    return String(rounded);
  }

  function element(doc, name) {
    return doc.createElementNS(SVG_NS, name);
  }

  // Shorter drawn side over the Clip window's short side.
  // 768×432 → 1. 3840×2160 → 5. 1080×1920 → 2.5.
  function scaleFor(drawnWidth, drawnHeight) {
    return Math.min(drawnWidth, drawnHeight) / REFERENCE_SHORT_SIDE;
  }

  var DEFAULT = deepFreeze({
    id: "default",
    reference: { width: 768, height: 432 },
    lineCap: "round",
    lineJoin: "round",
    markers: false,
    gradient: {
      impact: "#FF4A1C",
      apex: "#FFD21F",
      landing: "#FFA826",
    },
    taper: { near: 4.2, far: 1.1 },
    glow: { widthFactor: 2.6, opacity: 0.42, blur: 2.6 },
    core: { opacity: 1.0 },
  });

  function hexRgb(hex) {
    var value = parseInt(hex.slice(1), 16);
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  }

  function rgbHex(rgb) {
    var out = "#";
    var index;
    for (index = 0; index < 3; index += 1) {
      var part = Math.max(0, Math.min(255, Math.round(rgb[index])));
      out += (part < 16 ? "0" : "") + part.toString(16).toUpperCase();
    }
    return out;
  }

  function mix(a, b, t) {
    var left = hexRgb(a);
    var right = hexRgb(b);
    return rgbHex([
      left[0] + (right[0] - left[0]) * t,
      left[1] + (right[1] - left[1]) * t,
      left[2] + (right[2] - left[2]) * t,
    ]);
  }

  function clamp01(value) {
    if (!(value > 0)) return 0;
    if (value > 1) return 1;
    return value;
  }

  // warm in [0, 1] up to the apex; values above 1 (1 to 2) are past the
  // apex, easing toward the landing colour.
  function colourAt(warm) {
    var g = DEFAULT.gradient;
    if (warm <= 1) {
      var t = clamp01(warm);
      return mix(g.impact, g.apex, t * t * (3 - 2 * t));
    }
    return mix(g.apex, g.landing, clamp01(warm - 1));
  }

  function widthAt(near, scale) {
    var t = DEFAULT.taper;
    return (t.far + (t.near - t.far) * clamp01(near)) * scale;
  }

  function filled(pointsPx) {
    var points = pointsPx || [];
    var count = points.length;
    var out = [];
    var index;
    for (index = 0; index < count; index += 1) {
      var point = points[index];
      var along = count > 1 ? index / (count - 1) : 0;
      out.push([
        point[0],
        point[1],
        typeof point[2] === "number" ? point[2] : along,
        typeof point[3] === "number" ? point[3] : 1 - along,
      ]);
    }
    return out;
  }

  /*
   * One SVG group: a blurred glow under the line, then the line itself.
   * Each segment carries its own colour and width, so the line warms and
   * thins along the flight. There are no markers on the line.
   */
  function svgGroup(doc, pointsPx, scale, idPrefix) {
    var group = element(doc, "g");
    group.setAttribute("id", idPrefix);
    var points = filled(pointsPx);
    if (points.length < 2) return group;

    var defs = element(doc, "defs");
    var filter = element(doc, "filter");
    filter.setAttribute("id", idPrefix + "-glow");
    filter.setAttribute("x", "-20%");
    filter.setAttribute("y", "-20%");
    filter.setAttribute("width", "140%");
    filter.setAttribute("height", "140%");
    filter.setAttribute("color-interpolation-filters", "sRGB");
    var blur = element(doc, "feGaussianBlur");
    blur.setAttribute("stdDeviation", formatNumber(DEFAULT.glow.blur * scale));
    filter.appendChild(blur);
    defs.appendChild(filter);
    group.appendChild(defs);

    var glow = element(doc, "g");
    glow.setAttribute("data-role", "glow");
    glow.setAttribute("filter", "url(#" + idPrefix + "-glow)");
    glow.setAttribute("opacity", formatNumber(DEFAULT.glow.opacity));
    var core = element(doc, "g");
    core.setAttribute("data-role", "core");
    core.setAttribute("opacity", formatNumber(DEFAULT.core.opacity));
    var index;
    for (index = 1; index < points.length; index += 1) {
      var a = points[index - 1];
      var b = points[index];
      var warm = (a[2] + b[2]) / 2;
      var near = (a[3] + b[3]) / 2;
      var colour = colourAt(warm);
      var width = widthAt(near, scale);
      [[glow, width * DEFAULT.glow.widthFactor], [core, width]].forEach(function (pair) {
        var line = element(doc, "line");
        line.setAttribute("x1", a[0].toFixed(2));
        line.setAttribute("y1", a[1].toFixed(2));
        line.setAttribute("x2", b[0].toFixed(2));
        line.setAttribute("y2", b[1].toFixed(2));
        line.setAttribute("stroke", colour);
        line.setAttribute("stroke-width", formatNumber(pair[1]));
        line.setAttribute("stroke-linecap", DEFAULT.lineCap);
        pair[0].appendChild(line);
      });
    }
    group.appendChild(glow);
    group.appendChild(core);
    return group;
  }

  // Segments in runs: neighbours whose colour and width round to the same
  // step go in one path, so a frame strokes tens of paths, not hundreds.
  var WARM_STEPS = 48;
  var WIDTH_STEP = 0.1;

  function strokeSegments(ctx, points, scale, widthFactor) {
    var index = 1;
    while (index < points.length) {
      var a = points[index - 1];
      var b = points[index];
      var colour = colourAt(Math.round(((a[2] + b[2]) / 2) * WARM_STEPS) / WARM_STEPS);
      var width = Math.round(widthAt((a[3] + b[3]) / 2, scale) * widthFactor / WIDTH_STEP) * WIDTH_STEP;
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(WIDTH_STEP, width);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      index += 1;
      while (index < points.length) {
        var c = points[index - 1];
        var d = points[index];
        var nextColour = colourAt(Math.round(((c[2] + d[2]) / 2) * WARM_STEPS) / WARM_STEPS);
        var nextWidth = Math.round(widthAt((c[3] + d[3]) / 2, scale) * widthFactor / WIDTH_STEP) * WIDTH_STEP;
        if (nextColour !== colour || nextWidth !== width) break;
        ctx.lineTo(d[0], d[1]);
        index += 1;
      }
      ctx.stroke();
    }
  }

  // One scratch canvas for the glow, so the blur runs once per paint and
  // not once per segment (a per-segment blur is too slow for Export).
  var scratch = null;
  var offscreenScratch = null;

  function glowLayer(ctx, points, scale) {
    var doc = ctx.canvas && ctx.canvas.ownerDocument;
    // An OffscreenCanvas (the Export) has no owner page: its glow layer is
    // an OffscreenCanvas too.
    var offscreen = !doc && typeof OffscreenCanvas === "function";
    if (!doc && !offscreen) return null;
    var pad = widthAt(1, scale) * DEFAULT.glow.widthFactor + DEFAULT.glow.blur * scale * 3 + 2;
    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    points.forEach(function (point) {
      if (point[0] < minX) minX = point[0];
      if (point[1] < minY) minY = point[1];
      if (point[0] > maxX) maxX = point[0];
      if (point[1] > maxY) maxY = point[1];
    });
    var left = Math.max(0, Math.floor(minX - pad));
    var top = Math.max(0, Math.floor(minY - pad));
    var right = Math.min(ctx.canvas.width, Math.ceil(maxX + pad));
    var bottom = Math.min(ctx.canvas.height, Math.ceil(maxY + pad));
    if (right <= left || bottom <= top) return null;
    if (offscreen) {
      if (!offscreenScratch) offscreenScratch = new OffscreenCanvas(1, 1);
    } else if (!scratch || scratch.ownerDocument !== doc) {
      scratch = doc.createElement("canvas");
    }
    var layerCanvas = offscreen ? offscreenScratch : scratch;
    layerCanvas.width = right - left;
    layerCanvas.height = bottom - top;
    var off = layerCanvas.getContext("2d");
    off.clearRect(0, 0, layerCanvas.width, layerCanvas.height);
    off.translate(0.5 - left, 0.5 - top);
    off.lineCap = DEFAULT.lineCap;
    off.lineJoin = DEFAULT.lineJoin;
    strokeSegments(off, points, scale, DEFAULT.glow.widthFactor);
    return { canvas: layerCanvas, left: left, top: top };
  }

  // alpha (optional, 0 to 1): the whole Traice's opacity (Fade off after).
  function strokeCanvas(ctx, pointsPx, scale, alpha) {
    var points = filled(pointsPx);
    var whole = typeof alpha === "number" ? Math.max(0, Math.min(1, alpha)) : 1;
    if (whole <= 0) return;
    ctx.save();
    if (points.length >= 2) {
      var layer = glowLayer(ctx, points, scale);
      ctx.filter = "blur(" + formatNumber(DEFAULT.glow.blur * scale) + "px)";
      ctx.globalAlpha = DEFAULT.glow.opacity * whole;
      if (layer) {
        ctx.drawImage(layer.canvas, layer.left, layer.top);
      }
      ctx.translate(0.5, 0.5);
      ctx.lineCap = DEFAULT.lineCap;
      ctx.lineJoin = DEFAULT.lineJoin;
      if (!layer) strokeSegments(ctx, points, scale, DEFAULT.glow.widthFactor);
      ctx.filter = "none";
      ctx.globalAlpha = DEFAULT.core.opacity * whole;
      strokeSegments(ctx, points, scale, 1);
    }
    ctx.restore();
  }

  return {
    DEFAULT: DEFAULT,
    scaleFor: scaleFor,
    colourAt: colourAt,
    widthAt: widthAt,
    svgGroup: svgGroup,
    strokeCanvas: strokeCanvas,
  };
}));
