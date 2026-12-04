/*
 * The one default Style, kept with the Clip.
 *
 * v1 ships one Style. It is one solid line in the brand accent colour:
 * a soft glow, the accent stroke, then a white core on top. Widths are
 * specified for the 768×432 Clip window and scale with the drawn picture.
 * No DOM work at load. There is no pick.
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

  function pointsAttribute(pointsPx) {
    var parts = [];
    var index;
    for (index = 0; index < pointsPx.length; index += 1) {
      var point = pointsPx[index];
      parts.push(point[0].toFixed(2) + "," + point[1].toFixed(2));
    }
    return parts.join(" ");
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
    layers: [
      { role: "glow", colour: "#1AD6F5", width: 8.0, opacity: 0.55, blur: 2.2 },
      { role: "outer", colour: "#1AD6F5", width: 3.5, opacity: 1.0 },
      { role: "inner", colour: "#FFFFFF", width: 1.5, opacity: 1.0 },
    ],
  });

  function svgGroup(doc, pointsPx, scale, idPrefix) {
    var group = element(doc, "g");
    group.setAttribute("id", idPrefix);
    var points = pointsPx || [];
    if (points.length < 2) return group;

    var glow = DEFAULT.layers[0];
    var defs = element(doc, "defs");
    var filter = element(doc, "filter");
    filter.setAttribute("id", idPrefix + "-glow");
    filter.setAttribute("x", "-20%");
    filter.setAttribute("y", "-20%");
    filter.setAttribute("width", "140%");
    filter.setAttribute("height", "140%");
    filter.setAttribute("color-interpolation-filters", "sRGB");
    var blur = element(doc, "feGaussianBlur");
    blur.setAttribute("stdDeviation", formatNumber(glow.blur * scale));
    filter.appendChild(blur);
    defs.appendChild(filter);
    group.appendChild(defs);

    var rendered = pointsAttribute(points);
    var index;
    for (index = 0; index < DEFAULT.layers.length; index += 1) {
      var layer = DEFAULT.layers[index];
      var line = element(doc, "polyline");
      line.setAttribute("fill", "none");
      line.setAttribute("stroke", layer.colour);
      line.setAttribute("stroke-width", formatNumber(layer.width * scale));
      line.setAttribute("stroke-linecap", DEFAULT.lineCap);
      line.setAttribute("stroke-linejoin", DEFAULT.lineJoin);
      line.setAttribute("opacity", formatNumber(layer.opacity));
      line.setAttribute("points", rendered);
      if (layer.role === "glow") {
        line.setAttribute("filter", "url(#" + idPrefix + "-glow)");
      }
      group.appendChild(line);
    }
    return group;
  }

  function strokeLayer(ctx, layer, points, scale) {
    if (layer.role === "glow") {
      ctx.filter = "blur(" + formatNumber(layer.blur * scale) + "px)";
    } else {
      ctx.filter = "none";
    }
    ctx.globalAlpha = layer.opacity;
    ctx.strokeStyle = layer.colour;
    ctx.lineWidth = layer.width * scale;
    ctx.lineCap = DEFAULT.lineCap;
    ctx.lineJoin = DEFAULT.lineJoin;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    var index;
    for (index = 1; index < points.length; index += 1) {
      ctx.lineTo(points[index][0], points[index][1]);
    }
    ctx.stroke();
  }

  function strokeCanvas(ctx, pointsPx, scale) {
    var points = pointsPx || [];
    ctx.save();
    if (points.length >= 2) {
      // Canvas puts an integer coordinate on the edge between pixels.
      // Half a device pixel puts the stroke on a pixel centre, so the
      // white core covers that pixel instead of mixing with the accent.
      ctx.translate(0.5, 0.5);
      var index;
      for (index = 0; index < DEFAULT.layers.length; index += 1) {
        strokeLayer(ctx, DEFAULT.layers[index], points, scale);
      }
    }
    ctx.restore();
  }

  return {
    DEFAULT: DEFAULT,
    scaleFor: scaleFor,
    svgGroup: svgGroup,
    strokeCanvas: strokeCanvas,
  };
}));
