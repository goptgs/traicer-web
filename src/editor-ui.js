/*
 * T-03 marking on the editor. Hang Time is the number the Customer enters.
 * Frame rate and frame count are read from the Customer's Clip at Intake (T-02a):
 * the stated average frame rate, frames counted from Frame 1.
 * The Clip reference's picture size is the Metadata picture size (T-02b).
 */
(function () {
  "use strict";

  var CLIP_X = 152;
  var CLIP_Y = 88;
  var CLIP_W = 768;
  var CLIP_H = 432;
  var SVG_NS = "http://www.w3.org/2000/svg";
  var XHTML_NS = "http://www.w3.org/1999/xhtml";

  var ROWS = {
    "Initial Ball Position": { id: "mark-initial-ball-position", status: "status-initial-ball-position", top: 146, kind: "place" },
    "Impact Timing": { id: "mark-impact-timing", status: "status-impact-timing", top: 204, kind: "moment" },
    "Landing Location": { id: "mark-landing-location", status: "status-landing-location", top: 320, kind: "place" }
  };

  var state = null;
  var seekChain = null;
  var markingTimeStopsAtFirstRender = false;
  var cashier = null;
  // Last Export for this page load: { key, n, filename, blob }.
  // The Blob stays in memory only. A reload drops it with the Clip.
  var lastExport = null;
  var exporting = false;
  var exportWired = false;
  // The reason line the Customer chose to see. It stays until an
  // availability input changes, or until Export is available again.
  var exportReason = null;
  var exportReasonInputs = null;
  var HANG_DEBOUNCE = 280;

  function $(id) {
    return document.getElementById(id);
  }

  function clamp(value, lo, hi) {
    return Math.min(hi, Math.max(lo, value));
  }

  function frameToX(frame) {
    return 196 + 712 * (frame - 1) / (state.frameCount - 1);
  }

  function xToFrame(x) {
    var span = state.frameCount - 1;
    if (x <= 196) return 1;
    if (x >= 196 + 712) return state.frameCount;
    var raw = (x - 196) / 712 * span;
    var lower = clamp(Math.floor(raw) + 1, 1, state.frameCount);
    var upper = clamp(lower + 1, 1, state.frameCount);
    var lowerDist = Math.abs(frameToX(lower) - x);
    var upperDist = Math.abs(frameToX(upper) - x);
    if (upperDist < lowerDist) return upper;
    if (lowerDist < upperDist) return lower;
    return upper;
  }

  function frameMediaTime(frame) {
    return ((frame - 1) + 0.5) * state.frameRate.denominator / state.frameRate.numerator;
  }

  function frameFromMediaTime(mediaTime) {
    return clamp(Math.floor(mediaTime * state.frameRate.numerator / state.frameRate.denominator + 1e-6) + 1, 1, state.frameCount);
  }

  function svgPoint(event) {
    var svg = $("screen-editor").querySelector("svg");
    var point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    var matrix = svg.getScreenCTM();
    if (!matrix) {
      return { x: 0, y: 0 };
    }
    var local = point.matrixTransform(matrix.inverse());
    return { x: local.x, y: local.y };
  }

  function el(name, attrs) {
    var node = document.createElementNS(SVG_NS, name);
    Object.keys(attrs || {}).forEach(function (key) {
      node.setAttribute(key, attrs[key]);
    });
    return node;
  }

  function show(node, visible) {
    if (visible) {
      node.removeAttribute("display");
    } else {
      node.setAttribute("display", "none");
    }
  }

  function isPlace(name) {
    return ROWS[name] && ROWS[name].kind === "place";
  }

  function isMoment(name) {
    return ROWS[name] && ROWS[name].kind === "moment";
  }

  function markRecord(name) {
    return state.clip.marks[name];
  }

  function paused() {
    return !state.playing && !state.scrubbing;
  }

  function paintRail() {
    var any = false;
    Object.keys(ROWS).forEach(function (name) {
      var row = ROWS[name];
      var record = markRecord(name);
      var circle = $(row.id).querySelector("circle");
      var status = $(row.status);
      if (record) {
        any = true;
        circle.setAttribute("fill", "#2EE8FF");
        circle.setAttribute("stroke", "#2EE8FF");
        status.textContent = isPlace(name) ? "On the picture" : "Frame " + record.frame;
      } else {
        circle.setAttribute("fill", "none");
        circle.setAttribute("stroke", "#007A94");
        status.textContent = "Not marked yet";
      }
    });
    show($("thumbnail-pip"), any);
    if (state.active && ROWS[state.active]) {
      $("row-highlight").setAttribute("y", String(ROWS[state.active].top));
      show($("row-highlight"), true);
    } else {
      show($("row-highlight"), false);
    }
  }

  function ensureText(parent, id, attrs, value) {
    var node = $(id);
    if (!node) {
      node = el("text", attrs);
      node.setAttribute("id", id);
      parent.appendChild(node);
    }
    Object.keys(attrs).forEach(function (key) {
      node.setAttribute(key, attrs[key]);
    });
    node.textContent = value;
    return node;
  }

  function paintHang() {
    var input = $("hang-time-input");
    if (!input || document.activeElement === input) return;
    var hang = state.clip.hangTime;
    var shown = hang ? hang.seconds.toFixed(1) : "";
    if (input.value !== shown) input.value = shown;
  }

  function paintTransport() {
    var word = $("play-state");
    if (paused()) {
      word.textContent = "Pause";
      word.setAttribute("fill", "#E8F4FA");
      show($("play-fill"), false);
    } else {
      word.textContent = "Play";
      word.setAttribute("fill", "#2EE8FF");
      if (state.playing) {
        var width = Math.max(0, frameToX(state.frame) - 196);
        $("play-fill").setAttribute("width", String(width));
        show($("play-fill"), true);
      } else {
        show($("play-fill"), false);
      }
    }
    $("frame-indicator").textContent = "Frame " + state.frame;
    $("timeline-playhead").setAttribute("cx", String(frameToX(state.frame)));
    var momentActive = state.active && isMoment(state.active);
    var record = momentActive ? markRecord(state.active) : null;
    var showMark = paused() && momentActive && (!record || record.frame !== state.frame);
    var markButton = $("mark-this-frame");
    show(markButton, showMark);
    var markLabel = $("mark-this-frame-text");
    if (showMark) {
      ensureText(markButton, "mark-this-frame-text", {
        x: 354, y: 611, "text-anchor": "middle", "font-family": "Inter", "font-size": "12", "font-weight": "500", fill: "#2EE8FF"
      }, "Mark this frame");
    } else if (markLabel) {
      markLabel.remove();
    }
  }

  function boxesIntersect(a, b) {
    return a.x < b.x2 && a.x2 > b.x && a.y < b.y2 && a.y2 > b.y;
  }

  function fits(box) {
    return box.x >= 0 && box.y >= 0 && box.x2 <= 1280 && box.y2 <= 720;
  }

  function clampBox(current) {
    if (current.x < 0) current.x = 0;
    if (current.y < 0) current.y = 0;
    if (current.x + current.w > 1280) current.x = 1280 - current.w;
    if (current.y + current.h > 720) current.y = 720 - current.h;
    current.x2 = current.x + current.w;
    current.y2 = current.y + current.h;
  }

  function nudge(box, obstacles) {
    function at(x, y) {
      return { x: x, y: y, w: box.w, h: box.h, x2: x + box.w, y2: y + box.h };
    }
    function overlapCount(candidate) {
      if (!fits(candidate)) return 100;
      var count = 0;
      var index;
      for (index = 0; index < obstacles.length; index += 1) {
        if (boxesIntersect(candidate, obstacles[index])) count += 1;
      }
      return count;
    }
    var current = at(box.x, box.y);
    var step;
    for (step = 0; step < 16; step += 1) {
      clampBox(current);
      if (overlapCount(current) === 0 && fits(current)) return current;
      var hit = null;
      var index;
      for (index = 0; index < obstacles.length; index += 1) {
        if (boxesIntersect(current, obstacles[index])) {
          hit = obstacles[index];
          break;
        }
      }
      if (!hit) break;
      var options = [
        at(hit.x - box.w, current.y),
        at(hit.x2, current.y),
        at(current.x, hit.y - box.h),
        at(current.x, hit.y2)
      ];
      var best = null;
      var bestCount = 100;
      var bestDist = Infinity;
      options.forEach(function (candidate) {
        if (candidate.x < 0 || candidate.y < 0 || candidate.x2 > 1280 || candidate.y2 > 720) return;
        var count = overlapCount(candidate);
        var dist = Math.abs(candidate.x - box.x) + Math.abs(candidate.y - box.y);
        if (count < bestCount || (count === bestCount && dist < bestDist)) {
          best = candidate;
          bestCount = count;
          bestDist = dist;
        }
      });
      if (!best) break;
      if (bestCount === 0) return best;
      if (best.x === current.x && best.y === current.y) break;
      current = best;
    }
    clampBox(current);
    return current;
  }

  function fixedObstacles() {
    var list = [
      { x: 20, y: 88, w: 116, h: 432 },
      { x: 152, y: 530, w: 768, h: 52 },
      { x: 940, y: 88, w: 300, h: 557 },
      { x: 152, y: 592, w: 28, h: 28 },
      { x: 186, y: 592, w: 28, h: 28 },
      { x: 224, y: 596, w: 48, h: 18 },
      { x: 760, y: 596, w: 160, h: 18 }
    ];
    if ($("mark-this-frame").getAttribute("display") !== "none") {
      list.push({ x: 280, y: 592, w: 148, h: 28 });
    }
    if ($("message-5a").getAttribute("display") !== "none") {
      list.push({ x: 152, y: 628, w: 768, h: 36 });
    }
    if ($("export-reason")) {
      list.push({ x: 152, y: 628, w: 768, h: 36 });
    }
    list.forEach(function (item) {
      item.x2 = item.x + item.w;
      item.y2 = item.y + item.h;
    });
    return list;
  }

  function paintPlaceMarks() {
    var host = $("place-marks");
    while (host.firstChild) host.removeChild(host.firstChild);
    var obstacles = fixedObstacles();
    var marks = [];
    ["Initial Ball Position", "Landing Location"].forEach(function (name) {
      var record = markRecord(name);
      if (!record) return;
      var cx = CLIP_X + record.x * CLIP_W;
      var cy = CLIP_Y + record.y * CLIP_H;
      var selected = state.selected === name;
      var radius = selected ? 13 : 11;
      var labelX = cx + (selected ? 21 : 19);
      var ring = { x: cx - radius, y: cy - radius, w: radius * 2, h: radius * 2 };
      ring.x2 = ring.x + ring.w;
      ring.y2 = ring.y + ring.h;
      obstacles.push(ring);
      marks.push(ring);
      var group = el("g", { "data-mark": name });
      group.appendChild(el("circle", { cx: cx, cy: cy, r: radius, fill: "none", stroke: "#2EE8FF", "stroke-width": "2" }));
      group.appendChild(el("circle", { cx: cx, cy: cy, r: "2.5", fill: "#2EE8FF" }));
      var label = el("text", {
        x: labelX,
        y: cy + 4,
        "font-family": "Inter",
        "font-size": "12",
        "font-weight": "500",
        fill: "#FFFFFF"
      });
      label.textContent = name;
      group.appendChild(label);
      host.appendChild(group);
      var width = label.getComputedTextLength();
      var labelBox = { x: labelX, y: cy + 4 - 12, w: width, h: 14 };
      var moved = nudge(labelBox, obstacles);
      label.setAttribute("x", String(moved.x));
      obstacles.push({ x: moved.x, y: moved.y, w: moved.w, h: moved.h, x2: moved.x2, y2: moved.y2 });
      marks.push({ x: moved.x, y: moved.y, w: moved.w, h: moved.h, x2: moved.x2, y2: moved.y2 });
      group.addEventListener("click", function (event) {
        event.stopPropagation();
        state.active = name;
        state.selected = name;
        render();
      });
    });
    return marks;
  }

  function paintTicks() {
    var host = $("moment-ticks");
    while (host.firstChild) host.removeChild(host.firstChild);
    var marks = [];
    ["Impact Timing"].forEach(function (name) {
      var record = markRecord(name);
      if (!record) return;
      var x = frameToX(record.frame);
      var group = el("g", { "data-mark": name, role: "button" });
      group.setAttribute("aria-label", name);
      if (state.selected === name) {
        group.appendChild(el("circle", {
          cx: x, cy: 556, r: 11, fill: "none", stroke: "#2EE8FF", "stroke-width": "1.5"
        }));
      }
      group.appendChild(el("polygon", {
        points: [x, 548, x + 6, 556, x, 564, x - 6, 556].join(" "),
        fill: "#2EE8FF"
      }));
      var tickBox = state.selected === name
        ? { x: x - 11, y: 545, w: 22, h: 22 }
        : { x: x - 6, y: 548, w: 12, h: 16 };
      tickBox.x2 = tickBox.x + tickBox.w;
      tickBox.y2 = tickBox.y + tickBox.h;
      marks.push(tickBox);
      host.appendChild(group);
      group.addEventListener("pointerdown", function (event) {
        event.stopPropagation();
        event.preventDefault();
        state.active = name;
        state.selected = name;
        render();
      });
    });
    return marks;
  }

  function paintSelection(markObstacles) {
    var host = $("selection-ui");
    while (host.firstChild) host.removeChild(host.firstChild);
    if (!state.selected || !markRecord(state.selected)) return;
    var name = state.selected;
    var obstacles = fixedObstacles().concat(markObstacles || []);
    if (isPlace(name)) {
      var record = markRecord(name);
      var cx = CLIP_X + record.x * CLIP_W;
      var cy = CLIP_Y + record.y * CLIP_H;
      var box = nudge({ x: cx + 148, y: cy - 28, w: 88, h: 50 }, obstacles);
      var dx = box.x - (cx + 148);
      var dy = box.y - (cy - 28);
      var group = el("g", {});
      group.appendChild(el("rect", {
        x: box.x, y: box.y, width: 88, height: 50, rx: 8, ry: 8, fill: "#0D2438", stroke: "#2EE8FF", "stroke-width": "1"
      }));
      var move = el("text", {
        x: cx + 160 + dx, y: cy - 8 + dy, "font-family": "Inter", "font-size": "12", "font-weight": "500", fill: "#2EE8FF"
      });
      move.textContent = "Move";
      var clear = el("text", {
        x: cx + 160 + dx, y: cy + 12 + dy, "font-family": "Inter", "font-size": "12", "font-weight": "500", fill: "#E8F4FA"
      });
      clear.textContent = "Clear";
      group.appendChild(move);
      group.appendChild(clear);
      host.appendChild(group);
      move.addEventListener("click", function (event) {
        event.stopPropagation();
        state.active = name;
        state.selected = null;
        render();
      });
      clear.addEventListener("click", function (event) {
        event.stopPropagation();
        clearMark(name);
      });
    } else {
      var x = frameToX(markRecord(name).frame);
      var momentBox = nudge({ x: x + 16, y: 592, w: 88, h: 28 }, obstacles);
      var shiftX = momentBox.x - (x + 16);
      var shiftY = momentBox.y - 592;
      var groupMoment = el("g", {});
      groupMoment.appendChild(el("rect", {
        x: momentBox.x, y: momentBox.y, width: 88, height: 28, rx: 6, ry: 6, fill: "#0D2438", stroke: "#2EE8FF", "stroke-width": "1"
      }));
      var moveMoment = el("text", {
        x: x + 28 + shiftX, y: 611 + shiftY, "font-family": "Inter", "font-size": "12", "font-weight": "500", fill: "#2EE8FF"
      });
      moveMoment.textContent = "Move";
      var clearMoment = el("text", {
        x: x + 68 + shiftX, y: 611 + shiftY, "font-family": "Inter", "font-size": "12", "font-weight": "500", fill: "#E8F4FA"
      });
      clearMoment.textContent = "Clear";
      groupMoment.appendChild(moveMoment);
      groupMoment.appendChild(clearMoment);
      host.appendChild(groupMoment);
      moveMoment.addEventListener("click", function (event) {
        event.stopPropagation();
        state.active = name;
        state.selected = null;
        render();
      });
      clearMoment.addEventListener("click", function (event) {
        event.stopPropagation();
        clearMark(name);
      });
    }
  }

  function picturePixel(point) {
    var picture = state.metadata && state.metadata.pictureSize;
    if (!picture) return null;
    var scale = Math.max(CLIP_W / picture.width, CLIP_H / picture.height);
    var drawnW = picture.width * scale;
    var drawnH = picture.height * scale;
    var offsetX = (CLIP_W - drawnW) / 2;
    var offsetY = (CLIP_H - drawnH) / 2;
    return {
      x: (point.x - CLIP_X - offsetX) / scale,
      y: (point.y - CLIP_Y - offsetY) / scale,
    };
  }

  function hideZoom() {
    var bubble = $("hover-zoom");
    if (bubble) bubble.hidden = true;
  }

  function paintZoom(point) {
    var bubble = $("hover-zoom");
    if (!bubble) return;
    var mouse = !state.pointerType || state.pointerType === "mouse";
    var placing = state.active && isPlace(state.active) && point && mouse;
    var picture = state.metadata && state.metadata.pictureSize;
    var source = state.video || $("clip-still");
    if (!placing || !picture || !source || !picture.width || !picture.height) {
      bubble.hidden = true;
      return;
    }
    var pixel = picturePixel(point);
    if (!pixel) {
      bubble.hidden = true;
      return;
    }
    var aspect = picture.width / picture.height;
    var bw;
    var bh;
    if (aspect >= 1) {
      bw = 168;
      bh = Math.max(1, Math.round(168 / aspect));
    } else {
      bh = 168;
      bw = Math.max(1, Math.round(168 * aspect));
    }
    var mag = 4;
    var sw = bw / mag;
    var sh = bh / mag;
    if (sw > picture.width) sw = picture.width;
    if (sh > picture.height) sh = picture.height;
    var sx = pixel.x - sw / 2;
    var sy = pixel.y - sh / 2;
    if (sx < 0) sx = 0;
    if (sy < 0) sy = 0;
    if (sx + sw > picture.width) sx = picture.width - sw;
    if (sy + sh > picture.height) sy = picture.height - sh;
    var canvas = $("hover-zoom-canvas");
    canvas.width = bw;
    canvas.height = bh;
    var context = canvas.getContext("2d");
    context.imageSmoothingEnabled = false;
    try {
      context.drawImage(source, sx, sy, sw, sh, 0, 0, bw, bh);
    } catch (err) {
      bubble.hidden = true;
      return;
    }
    bubble.style.width = bw + "px";
    bubble.style.height = bh + "px";
    var left = point.x - bw - 18;
    var top = point.y - bh - 18;
    if (left < 8) left = point.x + 18;
    if (top < 8) top = point.y + 18;
    if (left + bw > 1272) left = 1272 - bw;
    if (top + bh > 792) top = 792 - bh;
    bubble.style.left = left + "px";
    bubble.style.top = top + "px";
    bubble.hidden = false;
  }

  function paintHint(pointer) {
    var cross = $("crosshair");
    var svg = $("screen-editor").querySelector("svg");
    var hint = $("place-hint");
    var showHint = state.active && isPlace(state.active) && pointer;
    if (!showHint) {
      if (hint) hint.remove();
      show(cross, false);
      hideZoom();
      paintReason();
      return;
    }
    paintZoom(pointer);
    var hintY = 660;
    if ($("message-5a").getAttribute("display") !== "none") hintY = 620;
    var copy = state.active === "Landing Location"
      ? "Click on the picture to place Landing Location."
      : "Click on the picture to place Initial Ball Position.";
    ensureText(svg, "place-hint", {
      x: 152, y: hintY, "font-family": "Inter", "font-size": "12", "font-weight": "400", fill: "#C9D8E3"
    }, copy);
    cross.setAttribute("transform", "translate(" + pointer.x + " " + pointer.y + ")");
    show(cross, true);
    paintReason();
  }

  function render() {
    paintRail();
    paintHang();
    paintTransport();
    var placed = paintPlaceMarks();
    var ticks = paintTicks();
    paintSelection(placed.concat(ticks));
    if (!state.pointer) paintHint(null);
    else paintHint(state.pointer);
    if (window.Renderer) window.Renderer.frameShown(state.frame);
    paintHelper();
  }

  function placeMark(name, x, y) {
    var value = { x: (x - CLIP_X) / CLIP_W, y: (y - CLIP_Y) / CLIP_H };
    if (name === "Initial Ball Position") {
      window.MarkingAssistant.markInitialBallPosition(state.clip, value);
    } else {
      window.MarkingAssistant.markLandingLocation(state.clip, value);
    }
    state.selected = null;
    render();
    afterMarksChange();
  }

  function setMoment(name, frame) {
    if (name === "Impact Timing") {
      window.MarkingAssistant.markImpactTiming(state.clip, frame);
    }
    render();
    afterMarksChange();
  }

  function clearMark(name) {
    if (name === "Initial Ball Position") window.MarkingAssistant.clearInitialBallPosition(state.clip);
    else if (name === "Landing Location") window.MarkingAssistant.clearLandingLocation(state.clip);
    else if (name === "Impact Timing") window.MarkingAssistant.clearImpactTiming(state.clip);
    state.selected = null;
    render();
    afterMarksChange();
  }

  function marksBlockHandOff() {
    var marks = state.clip.marks;
    if (!marks["Initial Ball Position"] || !marks["Impact Timing"] || !marks["Landing Location"]) {
      return true;
    }
    return !state.clip.hangTime;
  }

  function clipReference() {
    var video = state.video;
    if (!video || video.readyState < 1 || !video.videoWidth || !video.videoHeight) return null;
    var picture = state.metadata && state.metadata.pictureSize;
    if (!picture || !picture.width || !picture.height) return null;
    return {
      src: state.src,
      frameRate: { numerator: state.frameRate.numerator, denominator: state.frameRate.denominator },
      frameCount: state.frameCount,
      pictureSize: { width: picture.width, height: picture.height },
    };
  }

  function afterMarksChange() {
    if (state.hangTimer) {
      clearTimeout(state.hangTimer);
      state.hangTimer = null;
    }
    var marks = state.clip.marks;
    if (!state.markingTime.started && (marks["Initial Ball Position"] || marks["Impact Timing"] || marks["Landing Location"])) {
      window.MarkingTime.noteFirstMark(state.markingTime, performance.now());
    }
    var record = window.MarkingHandOff.handOffRecord(state.clip, clipReference());
    if (!record) {
      if (marksBlockHandOff()) state.lastSent = null;
      if (window.Renderer) window.Renderer.handOffChanged(null);
      return;
    }
    if (!(state.lastSent && window.MarkingHandOff.sameRecord(state.lastSent, record))) {
      state.lastSent = window.FlightModeller.receive(record);
    }
    if (window.Renderer) window.Renderer.handOffChanged(record);
  }

  function onRow(name) {
    if (state.active === name) return;
    state.active = name;
    state.selected = markRecord(name) ? name : null;
    render();
  }

  function stopOnLast() {
    state.playing = false;
    state.scrubbing = false;
    if (state.playTimer) {
      clearInterval(state.playTimer);
      state.playTimer = null;
    }
    if (state.video) {
      state.video.loop = false;
      state.video.pause();
    }
    state.targetFrame = state.frameCount;
    state.frame = state.frameCount;
    ensureSeek();
    render();
  }

  function assignTime(video, target) {
    try {
      video.currentTime = target;
      return true;
    } catch (err) {
      return false;
    }
  }

  function seekOnce(frame) {
    return new Promise(function (resolve) {
      var video = state.video;
      if (!video) {
        resolve();
        return;
      }
      var target = frameMediaTime(frame);
      var settled = false;
      function finish() {
        if (settled) return;
        settled = true;
        video.removeEventListener("seeked", onSeeked);
        video.removeEventListener("loadedmetadata", trySeek);
        video.removeEventListener("progress", trySeek);
        video.removeEventListener("canplay", trySeek);
        window.__seekDebug = {
          frame: frame,
          time: video.currentTime,
          ready: video.readyState,
          target: target
        };
        resolve();
      }
      function afterPresented() {
        if (video.requestVideoFrameCallback) {
          video.requestVideoFrameCallback(function () { finish(); });
        } else {
          finish();
        }
      }
      function onSeeked() {
        if (Math.abs(video.currentTime - target) > 0.004) {
          trySeek();
          return;
        }
        afterPresented();
      }
      function trySeek() {
        if (settled || !state || state.video !== video) return;
        if (video.readyState < 1) return;
        var range = video.seekable;
        var seekable = false;
        var index;
        for (index = 0; index < range.length; index += 1) {
          if (range.start(index) - 0.001 <= target && target <= range.end(index) + 0.001) seekable = true;
        }
        if (!seekable) return;
        if (!video.seeking && Math.abs(video.currentTime - target) <= 0.004) {
          finish();
          return;
        }
        if (video.seeking) return;
        if (!assignTime(video, target)) finish();
      }
      video.addEventListener("seeked", onSeeked);
      video.addEventListener("loadedmetadata", trySeek);
      video.addEventListener("progress", trySeek);
      video.addEventListener("canplay", trySeek);
      trySeek();
      setTimeout(finish, 4000);
    });
  }

  function pump() {
    var frame = state.targetFrame;
    return seekOnce(frame).then(function () {
      if (!state || !state.video) {
        if (state) state.shownFrame = state.targetFrame;
        return;
      }
      if (state.targetFrame !== frame) return pump();
      state.shownFrame = frame;
      render();
    });
  }

  function ensureSeek() {
    if (!state.video) {
      state.shownFrame = state.targetFrame;
      window.__frameReady = Promise.resolve(state.targetFrame);
      render();
      return window.__frameReady;
    }
    if (!seekChain) {
      seekChain = pump().then(function () {
        seekChain = null;
        if (state && state.shownFrame !== state.targetFrame) return ensureSeek();
        return state ? state.targetFrame : 1;
      });
    }
    window.__frameReady = seekChain.then(function () {
      return state ? state.targetFrame : 1;
    });
    return window.__frameReady;
  }

  function showFrame(frame) {
    state.playing = false;
    state.scrubbing = false;
    if (state.playTimer) {
      clearInterval(state.playTimer);
      state.playTimer = null;
    }
    if (state.video) {
      state.video.loop = false;
      state.video.pause();
    }
    state.targetFrame = clamp(Math.round(frame), 1, state.frameCount);
    state.frame = state.targetFrame;
    render();
    ensureSeek();
  }

  function stepBy(delta) {
    showFrame(state.targetFrame + delta);
  }

  function watchPlay(now, metadata) {
    if (!state || !state.playing || !state.video) return;
    var mediaTime = metadata && metadata.mediaTime != null ? metadata.mediaTime : state.video.currentTime;
    var next = frameFromMediaTime(mediaTime);
    if (next >= state.frameCount || state.video.ended) {
      stopOnLast();
      return;
    }
    state.targetFrame = next;
    state.frame = next;
    state.shownFrame = next;
    render();
    if (state.playing && state.video.requestVideoFrameCallback) {
      state.video.requestVideoFrameCallback(watchPlay);
    }
  }

  function beginPlayback() {
    var video = state.video;
    if (!video || !state.playing) return;
    video.loop = false;
    var pending = video.play();
    if (pending && pending.catch) pending.catch(function () {});
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(watchPlay);
  }

  function togglePlay() {
    if (state.playing) {
      showFrame(state.targetFrame);
      return;
    }
    state.playing = true;
    state.scrubbing = false;
    if (state.playTimer) {
      clearInterval(state.playTimer);
      state.playTimer = null;
    }
    render();
    if (state.video) {
      var video = state.video;
      video.loop = false;
      if (video.ended) {
        if (assignTime(video, frameMediaTime(clamp(state.targetFrame, 1, state.frameCount)))) {
          video.addEventListener("seeked", function once() {
            video.removeEventListener("seeked", once);
            beginPlayback();
          });
          return;
        }
      }
      beginPlayback();
      return;
    }
    var gap = 1000 * state.frameRate.denominator / state.frameRate.numerator;
    state.playTimer = setInterval(function () {
      if (!state.playing) return;
      if (state.targetFrame >= state.frameCount) {
        stopOnLast();
        return;
      }
      state.targetFrame += 1;
      state.frame = state.targetFrame;
      state.shownFrame = state.targetFrame;
      render();
    }, gap);
  }

  function scrubTo(x) {
    state.scrubbing = true;
    state.playing = false;
    if (state.playTimer) {
      clearInterval(state.playTimer);
      state.playTimer = null;
    }
    if (state.video) {
      state.video.loop = false;
      state.video.pause();
    }
    state.targetFrame = xToFrame(x);
    state.frame = state.targetFrame;
    render();
    ensureSeek();
  }

  function buildCrosshair() {
    var host = $("crosshair");
    host.appendChild(el("circle", { cx: 0, cy: 0, r: 12, fill: "none", stroke: "#2EE8FF", "stroke-width": "1.5" }));
    [[-16, 0, -5, 0], [5, 0, 16, 0], [0, -16, 0, -5], [0, 5, 0, 16]].forEach(function (seg) {
      host.appendChild(el("line", {
        x1: seg[0], y1: seg[1], x2: seg[2], y2: seg[3], stroke: "#2EE8FF", "stroke-width": "1.5"
      }));
    });
  }

  function attachVideo() {
    var video = document.createElement("video");
    video.setAttribute("id", "clip-video");
    video.muted = true;
    video.loop = false;
    video.removeAttribute("loop");
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("preload", "auto");
    video.style.position = "absolute";
    video.style.left = "152px";
    video.style.top = "88px";
    video.style.width = "768px";
    video.style.height = "432px";
    video.style.objectFit = "cover";
    video.style.borderRadius = "8px";
    video.style.pointerEvents = "none";
    video.style.zIndex = "1";
    video.style.background = "#071526";
    var overlay = el("svg", { id: "editor-overlay", width: "1280", height: "800" });
    overlay.style.position = "absolute";
    overlay.style.left = "0";
    overlay.style.top = "0";
    overlay.style.zIndex = "2";
    overlay.style.pointerEvents = "none";
    var editor = $("screen-editor");
    editor.appendChild(video);
    editor.appendChild(overlay);
    ["picture-hit", "place-marks", "crosshair", "selection-ui"].forEach(function (id) {
      var node = $(id);
      if (id !== "crosshair") node.style.pointerEvents = "auto";
      overlay.appendChild(node);
    });
    $("clip-still").setAttribute("display", "none");
    video.addEventListener("ended", function () {
      if (!state || state.video !== video || !state.playing) return;
      video.loop = false;
      stopOnLast();
    });
    video.addEventListener("timeupdate", function () {
      if (!state || state.video !== video || !state.playing) return;
      if (video.ended || frameFromMediaTime(video.currentTime) >= state.frameCount) stopOnLast();
    });
    video.addEventListener("loadedmetadata", function () {
      if (!state || state.video !== video) return;
      afterMarksChange();
    });
    video.src = state.src;
    video.addEventListener("error", function () {
      video.remove();
      overlay.remove();
      $("clip-still").removeAttribute("display");
      state.video = null;
    });
    return video;
  }

  function commitHangText(text) {
    var trimmed = String(text).trim();
    if (trimmed === "") {
      window.MarkingAssistant.setHangTime(state.clip, null);
      return true;
    }
    if (!/^\d+(\.\d+)?$/.test(trimmed)) return false;
    window.MarkingAssistant.setHangTime(state.clip, Number(trimmed));
    return true;
  }

  function scheduleHang() {
    if (state.hangTimer) clearTimeout(state.hangTimer);
    state.hangTimer = setTimeout(function () {
      state.hangTimer = null;
      afterMarksChange();
    }, HANG_DEBOUNCE);
  }

  function stepHang(direction) {
    var tenths = state.clip.hangTime ? Math.round(state.clip.hangTime.seconds * 10) : 0;
    if (tenths === 0 && direction < 0) return;
    var next = tenths === 0 ? 1 : tenths + direction;
    if (next < 1) next = 1;
    if (next > 100) next = 100;
    window.MarkingAssistant.setHangTime(state.clip, next / 10);
    var input = $("hang-time-input");
    if (input) input.value = (next / 10).toFixed(1);
    scheduleHang();
  }

  function bind() {
    Object.keys(ROWS).forEach(function (name) {
      $(ROWS[name].id).addEventListener("click", function (event) {
        event.stopPropagation();
        onRow(name);
      });
    });
    var hangInput = $("hang-time-input");
    hangInput.addEventListener("input", function () {
      if (commitHangText(hangInput.value)) scheduleHang();
    });
    hangInput.addEventListener("change", function () {
      if (commitHangText(hangInput.value)) scheduleHang();
      var hang = state.clip.hangTime;
      hangInput.value = hang ? hang.seconds.toFixed(1) : "";
    });
    $("hang-time-up").addEventListener("click", function (event) {
      event.stopPropagation();
      stepHang(1);
    });
    $("hang-time-down").addEventListener("click", function (event) {
      event.stopPropagation();
      stepHang(-1);
    });
    $("step-back").addEventListener("click", function (event) {
      event.stopPropagation();
      stepBy(-1);
    });
    $("step-forward").addEventListener("click", function (event) {
      event.stopPropagation();
      stepBy(1);
    });
    $("play-state").addEventListener("click", function (event) {
      event.stopPropagation();
      togglePlay();
    });
    $("timeline-play").addEventListener("click", function (event) {
      event.stopPropagation();
      togglePlay();
    });
    $("mark-this-frame").addEventListener("click", function (event) {
      event.stopPropagation();
      if (state.active && isMoment(state.active) && paused()) {
        setMoment(state.active, state.frame);
      }
    });
    $("picture-hit").addEventListener("pointermove", function (event) {
      state.pointerType = event.pointerType;
      if (!(state.active && isPlace(state.active))) {
        state.pointer = null;
        paintHint(null);
        return;
      }
      var point = svgPoint(event);
      state.pointer = point;
      paintHint(point);
    });
    $("picture-hit").addEventListener("pointerleave", function () {
      state.pointer = null;
      state.pointerType = null;
      paintHint(null);
    });
    $("picture-hit").addEventListener("click", function (event) {
      event.stopPropagation();
      var point = svgPoint(event);
      if (state.active && isPlace(state.active)) {
        placeMark(state.active, point.x, point.y);
        return;
      }
      state.selected = null;
      render();
    });
    function beginScrub(event) {
      event.stopPropagation();
      var point = svgPoint(event);
      scrubTo(point.x);
      function move(next) {
        scrubTo(svgPoint(next).x);
      }
      function up() {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        state.scrubbing = false;
        showFrame(state.frame);
      }
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    }
    $("timeline-track").addEventListener("pointerdown", beginScrub);
    $("timeline-playhead").addEventListener("pointerdown", beginScrub);
    $("timeline").addEventListener("pointerdown", function (event) {
      if (event.target === $("timeline-play") || event.target === $("timeline-playhead") || event.target === $("timeline-track")) return;
      if (event.target.closest && event.target.closest("#moment-ticks")) return;
      var point = svgPoint(event);
      if (point.x >= 196) beginScrub(event);
    });
    document.addEventListener("keydown", function (event) {
      if (!state) return;
      if (event.key === "Escape" && state.selected) {
        state.selected = null;
        render();
        return;
      }
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      var target = event.target;
      var tag = target && target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (target && target.isContentEditable) return;
      event.preventDefault();
      stepBy(event.key === "ArrowLeft" ? -1 : 1);
    });
    document.addEventListener("click", function (event) {
      if (!state || !state.selected) return;
      var node = event.target;
      if (node.closest && (node.closest("#selection-ui") || node.closest("[data-mark]") || node.closest("#" + ROWS[state.selected].id))) {
        return;
      }
      state.selected = null;
      render();
    });
    document.addEventListener("visibilitychange", function () {
      if (!state) return;
      window.MarkingTime.noteConditions(state.markingTime, {
        visible: document.visibilityState === "visible",
        inFront: true
      }, performance.now());
    });
  }

  // One Cashier for this page load. The balance starts at 10, or at
  // window.__startTokens when a test set that number before load.
  function tokenStart() {
    if (typeof window.__startTokens === "number") return window.__startTokens;
    return 10;
  }

  function ensureCashier() {
    if (!cashier) cashier = window.Cashier.create(tokenStart());
    return cashier;
  }

  function paintBalance() {
    var node = $("token-balance");
    if (!node || !cashier) return;
    var count = cashier.balance();
    node.textContent = window.ExportRules.balanceText(count);
    node.setAttribute("fill", count === 0 ? "#FFD60A" : "#E8F4FA");
  }

  function availabilityInputs() {
    var traicer = window.Renderer && window.Renderer.currentTraicer();
    return {
      traicerKey: traicer ? window.ExportRules.traicerKey(traicer) : null,
      balance: cashier ? cashier.balance() : 0,
      lastKey: lastExport ? lastExport.key : null,
    };
  }

  function sameAvailabilityInputs(left, right) {
    return !!left && !!right
      && left.traicerKey === right.traicerKey
      && left.balance === right.balance
      && left.lastKey === right.lastKey;
  }

  function currentAvailability() {
    return window.ExportRules.availability({
      traicer: window.Renderer && window.Renderer.currentTraicer(),
      balance: cashier ? cashier.balance() : 0,
      lastExport: lastExport,
    });
  }

  function clearExportReasonIfStale() {
    if (!exportReason) return;
    var decision = currentAvailability();
    if (decision.available || !sameAvailabilityInputs(availabilityInputs(), exportReasonInputs)) {
      exportReason = null;
      exportReasonInputs = null;
    }
  }

  function removeExportReason() {
    var node = $("export-reason");
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }

  // The reason bar uses the same band as the 5a message. While that
  // message or the place hint is showing, the bar is taken down and
  // put back when the band is free, if the reason is still current.
  function paintReason() {
    if (!window.ExportRules || !window.Renderer) return;
    clearExportReasonIfStale();
    var text = exportReason ? window.ExportRules.reasonText(exportReason) : null;
    if (!text || helperBlocked()) {
      removeExportReason();
      return;
    }
    var node = $("export-reason");
    var label = $("export-reason-text");
    if (!node) {
      var svg = $("screen-editor").querySelector("svg");
      node = el("g", { id: "export-reason" });
      node.appendChild(el("rect", {
        x: "152",
        y: "628",
        width: "768",
        height: "36",
        rx: "8",
        ry: "8",
        fill: "#0D2438",
        stroke: "#FFD60A",
        "stroke-width": "1",
      }));
      label = el("text", {
        id: "export-reason-text",
        x: "166",
        y: "658",
        "font-family": "Inter",
        "font-size": "12",
        "font-weight": "500",
        fill: "#E8F4FA",
      });
      node.appendChild(label);
      svg.appendChild(node);
    }
    if (label.textContent !== text) label.textContent = text;
  }

  function paintExportAvailability() {
    if (exporting) return;
    var button = $("export");
    if (!button) return;
    var ready = currentAvailability().available;
    button.setAttribute("aria-disabled", ready ? "false" : "true");
    var rect = button.querySelector("rect");
    var label = button.querySelector("text");
    if (!rect || !label) return;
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
  }

  function helperBlocked() {
    if ($("place-hint")) return true;
    var message = $("message-5a");
    return !!(message && message.getAttribute("display") !== "none");
  }

  function paintHelper() {
    if (!window.ExportRules || !window.Renderer) return;
    paintReason();
    var text = window.ExportRules.helper({
      traicer: window.Renderer.currentTraicer(),
      lastExport: lastExport,
    });
    if (helperBlocked() || exportReason) text = null;
    var node = $("export-helper");
    if (!text) {
      if (node && node.parentNode) node.parentNode.removeChild(node);
      return;
    }
    var svg = $("screen-editor").querySelector("svg");
    if (!node) {
      node = el("text", {
        x: "152",
        y: "658",
        "font-family": "Inter",
        "font-size": "13",
        "font-weight": "400",
        fill: "#C9D8E3",
      });
      node.setAttribute("id", "export-helper");
      svg.appendChild(node);
    }
    if (node.textContent !== text) node.textContent = text;
  }

  function onExportClick(event) {
    event.preventDefault();
    event.stopPropagation();
    if (exporting) return;
    var decision = currentAvailability();
    if (!decision.available) {
      exportReason = decision.reason;
      exportReasonInputs = availabilityInputs();
      paintHelper();
      return;
    }
    // Unchanged since the last Export: the same bytes, the same filename
    // and the same vN. No recording, and no Token is collected.
    if (!decision.collects) {
      window.Exporter.download(lastExport.blob, lastExport.filename);
      paintHelper();
      return;
    }
    var traicer = window.Renderer.currentTraicer();
    var key = window.ExportRules.traicerKey(traicer);
    exporting = true;
    var clipName = traicer.clip.name;
    var pending;
    try {
      pending = window.Exporter.record(traicer);
    } catch (err) {
      exporting = false;
      console.info("Export did not happen:", err);
      paintExportAvailability();
      return;
    }
    pending.then(function (blob) {
      // The next iteration. Copies of it keep this N (the path above).
      var n = window.ExportRules.versionFor(lastExport, true);
      var downloadName = window.ExportRules.filename(clipName, n);
      lastExport = { key: key, n: n, filename: downloadName, blob: blob };
      cashier.collect();
      paintBalance();
      paintHelper();
      window.Exporter.download(blob, downloadName);
    }, function (reason) {
      console.info("Export did not happen:", reason);
    }).then(function () {
      exporting = false;
      paintExportAvailability();
    }, function () {
      exporting = false;
      paintExportAvailability();
    });
  }

  function wireExport() {
    ensureCashier();
    if (!exportWired) {
      exportWired = true;
      $("export").addEventListener("click", onExportClick);
      cashier.onChange(function () {
        paintBalance();
        paintExportAvailability();
        paintHelper();
      });
      window.Renderer.onChange(function () {
        paintBalance();
        paintExportAvailability();
        paintHelper();
      });
    }
    paintBalance();
    paintExportAvailability();
    paintHelper();
  }

  window.startMarkingEditor = function (clipSource) {
    if (!clipSource || typeof clipSource !== "object" || typeof clipSource.src !== "string" || !clipSource.frameRate || typeof clipSource.frameRate.numerator !== "number" || typeof clipSource.frameRate.denominator !== "number" || typeof clipSource.frameCount !== "number") {
      throw new Error("T-02a: startMarkingEditor needs the Customer's Clip.");
    }
    var rate = {
      numerator: clipSource.frameRate.numerator,
      denominator: clipSource.frameRate.denominator
    };
    state = {
      frame: 1,
      playing: false,
      scrubbing: false,
      active: null,
      selected: null,
      pointer: null,
      playTimer: null,
      hangTimer: null,
      pointerType: null,
      video: null,
      targetFrame: 1,
      shownFrame: 0,
      lastSent: null,
      src: clipSource.src,
      frameRate: rate,
      frameCount: clipSource.frameCount,
      metadata: clipSource.metadata || null,
      markingTime: window.MarkingTime.createRecord({
        visible: document.visibilityState === "visible",
        inFront: true
      }),
      clip: window.MarkingAssistant.createClip({ frameRate: rate }),
      // The one default Style, recorded with this Clip. There is no pick.
      style: window.TraiceStyle.DEFAULT
    };
    window.MarkingClip = state.clip;
    // Once per page. The listener reads the current Clip. A later Render,
    // including a re-traice, does not change Marking Time.
    if (!markingTimeStopsAtFirstRender) {
      markingTimeStopsAtFirstRender = true;
      window.Renderer.onFirstRender(function () {
        if (!state || !state.markingTime) return;
        window.MarkingTime.noteFirstRender(state.markingTime, performance.now());
      });
    }
    buildCrosshair();
    state.video = attachVideo();
    var picture = state.metadata && state.metadata.pictureSize;
    window.Renderer.attach({
      overlay: $("editor-overlay"),
      clip: {
        src: state.src,
        name: clipSource.name,
        frameRate: { numerator: rate.numerator, denominator: rate.denominator },
        frameCount: clipSource.frameCount,
        pictureSize: { width: picture.width, height: picture.height }
      },
      style: state.style
    });
    wireExport();
    if (state.video && state.video.readyState >= 1) afterMarksChange();
    bind();
    showFrame(1);
    window.__testingShowFrame = showFrame;
    window.__markingTime = function () {
      var record = state.markingTime;
      return Object.freeze({
        started: record.started,
        counting: window.MarkingTime.isCounting(record),
        milliseconds: window.MarkingTime.milliseconds(record, performance.now())
      });
    };
    window.__frameToX = frameToX;
    window.__xToFrame = xToFrame;
  };
  window.__frameToX = frameToX;
  window.__xToFrame = xToFrame;
  // Read-only view of the Clip's Metadata. Null before a Clip. Not shown.
  window.__clipMetadata = function () {
    if (!state || !state.metadata) return null;
    return state.metadata;
  };
  // Read-only view of the Style recorded with this Clip. Null before a Clip.
  // A test may read it. Nothing on screen changes it.
  window.__clipStyle = function () {
    if (!state || !state.style) return null;
    return state.style;
  };
}());
