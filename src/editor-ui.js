/*
 * The editor: flow v2 (four steps), playback, Export.
 * Hang Time is the Flight Modeller's estimate until the Customer enters it.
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

  var state = null;
  var seekChain = null;
  var markingTimeStopsAtFirstRender = false;
  var cashier = null;
  // Last Export for this page load: { key, n, filename, blob }.
  // The Blob stays in memory only. A reload drops it with the Clip.
  var lastExport = null;
  // What the last saved Export used: { collected }, from its decision.
  var lastOutcome = null;
  var exporting = false;
  var exportPercent = 0;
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

  // Play/pause shows the standard icon for what a click does: play while
  // paused, pause while playing. data-state says which.
  function paintTransport() {
    var button = $("play-state");
    var isPaused = paused();
    button.setAttribute("data-state", isPaused ? "paused" : "playing");
    button.setAttribute("aria-label", isPaused ? "Play" : "Pause");
    show($("play-icon"), isPaused);
    show($("pause-icon"), !isPaused);
    if (isPaused) {
      show($("play-fill"), false);
    } else {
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
      { x: 152, y: 592, w: 96, h: 28 },
      { x: 760, y: 596, w: 160, h: 18 }
    ];
    list.forEach(function (item) {
      item.x2 = item.x + item.w;
      item.y2 = item.y + item.h;
    });
    return list;
  }

  /*
   * Flow v2, tabs (PM, 5 Dec 2026). Four tabs; a done tab can be opened
   * again to redo it. One click per mark, no confirm:
   *   1 Ball at Impact  the click is Initial Ball Position and Impact
   *                     Timing (the frame on show); on to Landing Spot.
   *   2 Landing Spot    the click is Landing Location; on to Review &
   *                     Adjust, which makes the Traice.
   *   3 Review & Adjust the Flight Modeller tracks the ball from N+1 and
   *                     estimates Hang Time; the Traice plays from impact.
   *                     It adjusts only Initial Ball Position and Landing
   *                     Location (drag, position only), Impact Timing
   *                     (select the Initial Ball Position mark, then frame
   *                     back / forward), Hang Time and Fade off after. Each
   *                     change fits the Traice again at the same Hang Time
   *                     from the positions already tracked. The track is
   *                     the Flight Modeller's own: no "Fix the ball track".
   *   4 Export          "Continue to Export" on Watch starts the Export,
   *                     the same as the #export control at the top right;
   *                     the step shows its progress, with no instruction.
   * The step, which steps are checked, and the frame Landing Location
   * was placed on are kept on the Clip (clip.flow), not on the page. The
   * panel right of the picture is the only place for instructions and
   * notes; below the picture are only the player and the two inputs.
   */
  var STEPS = ["Ball at Impact", "Landing Spot", "Review & Adjust", "Export"];
  var COPY = {
    impact: "Step to the first frame where the ball has been struck, then click the ball.",
    landing: "Click where the ball landed.",
    // Review & Adjust, exactly as the PM gave it (5 Dec 2026).
    watch: "Drag a mark to move it. The Traice redraws when you let go.",
    watchNote: "To change the impact frame, select the ball mark and step with < >. To make the flight longer or shorter in time, change Hang Time.",
    failed: "This Traice couldn't be made from these marks. Move a mark, change the impact frame or change Hang Time.",
    // The Export is already running when step 4 opens (PM, 4 Dec 2026):
    // no instruction; the "Exporting… N%" bar says what is happening.
    exportStep: "",
    toExport: "Continue to Export",
    hang: "Hang Time",
    hangEstimated: "Hang Time (estimated)",
    making: "Making your Traice\u2026 ",
    exporting: "Exporting\u2026 ",
  };
  var MIN_POSITIONS = 3;

  function flow() {
    return state.clip.flow;
  }

  function markRecord(name) {
    return state.clip.marks[name];
  }

  function paused() {
    return !state.playing && !state.scrubbing;
  }

  function impactFrame() {
    var mark = markRecord("Impact Timing");
    return mark ? mark.frame : null;
  }

  function positions() {
    return window.MarkingAssistant.trackedBallPositions(state.clip);
  }

  // Where a click on the picture goes, or null.
  function placing() {
    if (!state || exporting) return null;
    var step = flow().step;
    if (step === 1) return "impact";
    if (step === 2) return "landing";
    return null;
  }

  function modellerBusy() {
    var current = window.FlightModeller.current;
    return !!(state.sentGen && current.generation === state.sentGen && current.status === "tracking");
  }

  function paintHeader() {
    var host = $("step-header");
    if (!host) return;
    var f = flow();
    STEPS.forEach(function (name, index) {
      var n = index + 1;
      var group = $("step-" + n);
      var checked = f.checked[index];
      var current = f.step === n;
      group.setAttribute("data-checked", checked ? "true" : "false");
      group.setAttribute("aria-current", current ? "step" : "false");
      var open = checked || current || (n === 4 && exportOpen());
      group.setAttribute("aria-disabled", open ? "false" : "true");
      group.setAttribute("aria-selected", current ? "true" : "false");
      group.setAttribute("data-state", current ? "current" : (checked ? "done" : "not-yet"));
      var tab = group.querySelector(".step-tab");
      var circle = group.querySelector("circle");
      var mark = group.querySelector(".step-mark");
      var label = group.querySelector(".step-label");
      // The mockup's three states: current (Ice), done (tick), not yet.
      if (current) {
        tab.setAttribute("fill", "#0D2438");
        tab.setAttribute("fill-opacity", "1");
        tab.setAttribute("stroke", "#2EE8FF");
        tab.setAttribute("stroke-width", "2");
        circle.setAttribute("fill", "#2EE8FF");
        circle.setAttribute("stroke", "none");
        mark.setAttribute("fill", "#071526");
        label.setAttribute("fill", "#FFFFFF");
        label.setAttribute("font-weight", "600");
      } else if (checked) {
        tab.setAttribute("fill-opacity", "0");
        tab.setAttribute("stroke", "#16344A");
        tab.setAttribute("stroke-width", "1");
        circle.setAttribute("fill", "#007A94");
        circle.setAttribute("stroke", "none");
        mark.setAttribute("fill", "#FFFFFF");
        label.setAttribute("fill", "#E8F4FA");
        label.setAttribute("font-weight", "500");
      } else {
        tab.setAttribute("fill-opacity", "0");
        tab.setAttribute("stroke", "#16344A");
        tab.setAttribute("stroke-width", "1");
        circle.setAttribute("fill", "#0A1C2E");
        circle.setAttribute("stroke", "#16344A");
        mark.setAttribute("fill", "#5A7386");
        label.setAttribute("fill", "#5A7386");
        label.setAttribute("font-weight", "400");
      }
      mark.textContent = checked && !current ? "\u2713" : String(n);
    });
  }

  // The Export tab opens once there is a Traice to Export.
  function exportOpen() {
    return !!(window.Renderer && window.Renderer.state() === "ready");
  }

  function setPanelText(id, text) {
    var node = $(id);
    if (node && node.textContent !== text) node.textContent = text;
  }

  function hidden(id, hide) {
    var node = $(id);
    if (node) node.hidden = !!hide;
  }

  function paintProgress(id, label, percent) {
    var node = $(id);
    if (!node) return;
    if (percent === null) {
      node.hidden = true;
      return;
    }
    node.hidden = false;
    node.setAttribute("aria-valuenow", String(percent));
    node.querySelector(".progress-fill").style.width = percent + "%";
    node.querySelector(".progress-text").textContent = label + percent + "%";
  }

  function paintPanel() {
    var f = flow();
    var step = f.step;
    var commit = $("step-commit");
    // The tab says which step this is; the panel does not repeat it.
    var instruction;
    var label = null;
    var enabled = false;
    if (step === 1) {
      instruction = COPY.impact;
    } else if (step === 2) {
      instruction = COPY.landing;
    } else if (step === 3) {
      // One primary button, Export, in the tools row (PM, 5 Dec 2026).
      instruction = state.fitFailed ? COPY.failed : COPY.watch;
    } else {
      instruction = COPY.exportStep;
    }
    setPanelText("step-instruction", instruction);
    setPanelText("step-note", step === 3 && !state.fitFailed ? COPY.watchNote : "");
    if (label === null) {
      commit.hidden = true;
    } else {
      commit.hidden = false;
      if (commit.textContent !== label) commit.textContent = label;
      commit.disabled = !enabled;
    }
    var current = window.FlightModeller.current;
    var busy = modellerBusy();
    paintProgress("fit-progress", COPY.making, busy ? Math.round(current.progress || 0) : null);
    var showHang = (step === 3 || step === 4) && !!state.clip.hangTime;
    ["hang-time-label", "hang-time-input", "hang-time-unit", "hang-time-down", "hang-time-up",
      "fade-after-label", "fade-after-input", "fade-after-unit", "fade-after-down", "fade-after-up"].forEach(function (id) {
      hidden(id, !showHang);
    });
    paintFade();
    setPanelText("hang-time-label", state.clip.hangEstimated ? COPY.hangEstimated : COPY.hang);
    paintProgress("export-progress", COPY.exporting, exporting ? exportPercent : null);
  }

  // handle: a mark to drag (Review & Adjust), with the move icon.
  /*
   * Marks (PM, 5 Dec 2026, 10:11 AM ET; mark_drag.svg): a thin ring with
   * a hollow centre and a 1 px crosshair with a gap at the point, each on a
   * white under-stroke. Nothing solid ever sits on the marked point. The
   * grab handle is a small move tab outside the ring at its bottom right;
   * the ring itself can be grabbed too. Sizes and strokes are the
   * mark_drag.svg values. Landing Location is red #FF5C76; Initial Ball
   * Position is the same design in Ice #2EE8FF.
   */
  var MARK_RING = 22;
  var RING_UNDER = 2.95;
  var RING_STROKE = 1.75;
  var CROSS_GAP = 4.5;
  var CROSS_OUT = 17.5;
  var CROSS_UNDER = 2.2;
  var TAB_SIZE = 22;
  var TAB_AT = 14.46;            // tab top-left from the mark, resting
  var LENS_R = 74;
  var LENS = 2 * LENS_R;
  var LENS_TAB_AT = 51.23;       // tab top-left from the lens centre, dragging

  function hollowCross(cx, cy) {
    return [
      "M", cx - CROSS_OUT, cy, "H", cx - CROSS_GAP,
      "M", cx + CROSS_GAP, cy, "H", cx + CROSS_OUT,
      "M", cx, cy - CROSS_OUT, "V", cy - CROSS_GAP,
      "M", cx, cy + CROSS_GAP, "V", cy + CROSS_OUT
    ].join(" ");
  }

  function strokeHollowCross(context, cx, cy, tone) {
    var segs = [[-CROSS_OUT, 0, -CROSS_GAP, 0], [CROSS_GAP, 0, CROSS_OUT, 0], [0, -CROSS_OUT, 0, -CROSS_GAP], [0, CROSS_GAP, 0, CROSS_OUT]];
    context.save();
    context.lineCap = "butt";
    [["#FFFFFF", CROSS_UNDER], [tone, 1]].forEach(function (pass) {
      context.strokeStyle = pass[0];
      context.lineWidth = pass[1];
      context.beginPath();
      segs.forEach(function (seg) {
        context.moveTo(cx + seg[0], cy + seg[1]);
        context.lineTo(cx + seg[2], cy + seg[3]);
      });
      context.stroke();
    });
    context.restore();
  }

  function strokeLensRim(context, cx, cy, tone) {
    context.save();
    [["#FFFFFF", 3], [tone, 1.6]].forEach(function (pass) {
      context.strokeStyle = pass[0];
      context.lineWidth = pass[1];
      context.beginPath();
      context.arc(cx, cy, LENS_R - 1.5, 0, Math.PI * 2);
      context.stroke();
    });
    context.restore();
  }

  function markTone(name) {
    return name === "Landing Location" ? "#FF5C76" : "#2EE8FF";
  }

  // The move tab (mark_drag.svg), top-left corner at (x, y).
  function moveTab(x, y, tone) {
    var tab = el("g", { "class": "mark-tab" });
    var c = { x: x + TAB_SIZE / 2, y: y + TAB_SIZE / 2 };
    tab.appendChild(el("rect", { x: x + 1, y: y + 1.5, width: TAB_SIZE, height: TAB_SIZE, rx: 5, ry: 5, fill: "#000000", opacity: "0.28" }));
    tab.appendChild(el("rect", { x: x, y: y, width: TAB_SIZE, height: TAB_SIZE, rx: 5, ry: 5, fill: "#FFFFFF", stroke: tone, "stroke-width": "1.4" }));
    tab.appendChild(el("path", { d: ["M", c.x, c.y - 5.43, "V", c.y + 5.42, "M", c.x - 5.43, c.y, "H", c.x + 5.42].join(" "), fill: "none", stroke: tone, "stroke-width": "1.2", "stroke-linecap": "round" }));
    [["M", c.x, c.y - 6.4, "l 2.43 2.43 h -4.86 z"], ["M", c.x, c.y + 6.4, "l 2.43 -2.43 h -4.86 z"],
      ["M", c.x - 6.4, c.y, "l 2.43 2.43 v -4.86 z"], ["M", c.x + 6.4, c.y, "l -2.43 2.43 v -4.86 z"]].forEach(function (d) {
      tab.appendChild(el("path", { d: d.join(" "), fill: tone }));
    });
    return tab;
  }

  function paintMark(host, name, x, y, obstacles, handle) {
    var cx = CLIP_X + x * CLIP_W;
    var cy = CLIP_Y + y * CLIP_H;
    var r = MARK_RING;
    var ring = { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r };
    ring.x2 = ring.x + ring.w;
    ring.y2 = ring.y + ring.h;
    obstacles.push(ring);
    var tone = markTone(name);
    var group = el("g", { "data-mark": name, "pointer-events": "none" });
    var selected = handle && state.selected === name;
    group.appendChild(el("circle", { cx: cx, cy: cy, r: r, fill: "none", stroke: "#FFFFFF", "stroke-width": String(RING_UNDER) }));
    group.appendChild(el("circle", { cx: cx, cy: cy, r: r, fill: "none", stroke: tone, "stroke-width": String(RING_STROKE), "class": "mark-ring" }));
    group.appendChild(el("path", { d: hollowCross(cx, cy), fill: "none", stroke: "#FFFFFF", "stroke-width": String(CROSS_UNDER), "stroke-linecap": "butt" }));
    group.appendChild(el("path", { d: hollowCross(cx, cy), fill: "none", stroke: tone, "stroke-width": "1", "stroke-linecap": "butt", "class": "mark-cross" }));
    if (handle) {
      var lifted = !!(state.drag && state.drag.name === name);
      group.setAttribute("class", "drag-handle");
      group.setAttribute("data-handle", name);
      group.setAttribute("role", "button");
      group.setAttribute("aria-label", "Move " + name);
      group.setAttribute("aria-pressed", selected ? "true" : "false");
      // The ring is a grab target (its stroke only; the centre stays clear).
      var grabRing = el("circle", { cx: cx, cy: cy, r: r, fill: "none", stroke: "#071526", "stroke-opacity": "0", "stroke-width": "10", "pointer-events": "stroke", "class": "drag-ring" });
      grabRing.addEventListener("pointerdown", function (event) { beginDrag(name, event); });
      group.appendChild(grabRing);
      // While dragged the tab rides on the magnifier's rim (#lens-tab).
      if (!lifted) {
        var tab = moveTab(cx + TAB_AT, cy + TAB_AT, tone);
        var grabTab = el("rect", { x: cx + TAB_AT - 2, y: cy + TAB_AT - 2, width: TAB_SIZE + 4, height: TAB_SIZE + 4, fill: "#071526", "fill-opacity": "0", "pointer-events": "all", "class": "drag-tab" });
        grabTab.addEventListener("pointerdown", function (event) { beginDrag(name, event); });
        tab.appendChild(grabTab);
        group.appendChild(tab);
      }
      host.appendChild(group);
      return;
    }
    var label = el("text", {
      x: cx + r + 8, y: cy + 4, "font-family": "Inter", "font-size": "12", "font-weight": "500", fill: "#FFFFFF"
    });
    label.textContent = name;
    group.appendChild(label);
    host.appendChild(group);
    var width = label.getComputedTextLength();
    var moved = nudge({ x: cx + r + 8, y: cy + 4 - 12, w: width, h: 14 }, obstacles);
    label.setAttribute("x", String(moved.x));
    obstacles.push(moved);
  }

  // Step 1 shows Initial Ball Position. Step 2 shows Landing Location.
  // Review & Adjust shows both as handles to drag; the Traice itself has
  // no markers.
  function markAt(name) {
    if (state.drag && state.drag.name === name && state.drag.value) return state.drag.value;
    return markRecord(name);
  }

  function paintPlaceMarks() {
    var host = $("place-marks");
    while (host.firstChild) host.removeChild(host.firstChild);
    var obstacles = fixedObstacles();
    var f = flow();
    if (f.step === 1) {
      var ibp = markRecord("Initial Ball Position");
      if (ibp) paintMark(host, "Initial Ball Position", ibp.x, ibp.y, obstacles);
    } else if (f.step === 2) {
      var ll = markRecord("Landing Location");
      if (ll) paintMark(host, "Landing Location", ll.x, ll.y, obstacles);
    } else if (f.step === 3) {
      // The marks and their tabs are hidden while the preview plays and
      // shown again when it is paused (PM, 5 Dec 2026).
      if (state.playing && !state.drag) return;
      ["Initial Ball Position", "Landing Location"].forEach(function (name) {
        var at = markAt(name);
        if (at) paintMark(host, name, at.x, at.y, obstacles, true);
      });
      // No track dots: the track is the Flight Modeller's own (PM, 5 Dec
      // 2026); the mockup shows only the Traice and the two handles.
    }
  }

  function paintTicks() {
    var host = $("moment-ticks");
    while (host.firstChild) host.removeChild(host.firstChild);
    var frame = impactFrame();
    if (!frame) return;
    var x = frameToX(frame);
    var group = el("g", { "data-mark": "Impact Timing", "pointer-events": "none" });
    group.setAttribute("aria-label", "Impact Timing");
    group.appendChild(el("polygon", {
      points: [x, 548, x + 6, 556, x, 564, x - 6, 556].join(" "),
      fill: "#2EE8FF"
    }));
    host.appendChild(group);
  }

  function goStep(n) {
    var f = flow();
    if (n !== 3) state.selected = null;
    f.step = n;
    render();
  }

  // A done tab opens again, to redo its step. Review & Adjust makes the
  // Traice when there is none.
  function onHeader(n) {
    var f = flow();
    if (exporting) return;
    // The Export tab starts the Export, as the Export button does.
    if (n === 4 && f.step !== 4 && exportOpen()) {
      exportFromReview();
      return;
    }
    if (f.step === n || !f.checked[n - 1]) return;
    goStep(n);
    if (n === 1 && impactFrame()) showFrame(impactFrame());
    if (n === 2 && f.landingFrame) showFrame(f.landingFrame);
    if (n === 3 && !state.lastSent && !modellerBusy()) send(true);
  }

  function uncheckFrom(n) {
    var f = flow();
    var index;
    for (index = n - 1; index < f.checked.length; index += 1) f.checked[index] = false;
  }

  // The Traice goes until the Customer makes it again.
  function withdraw() {
    state.lastSent = null;
    state.sentGen = 0;
    flow().autoplay = false;
    window.Renderer.handOffChanged(null);
  }

  function dropEstimate() {
    if (state.clip.hangEstimated) {
      window.MarkingAssistant.setHangTime(state.clip, null);
      state.clip.hangEstimated = false;
    }
  }

  function windowFraction(pt) {
    var picture = state.metadata.pictureSize;
    var scale = Math.max(CLIP_W / picture.width, CLIP_H / picture.height);
    var drawnW = picture.width * scale;
    var drawnH = picture.height * scale;
    return {
      x: (pt.x * drawnW + (CLIP_W - drawnW) / 2) / CLIP_W,
      y: (pt.y * drawnH + (CLIP_H - drawnH) / 2) / CLIP_H,
    };
  }

  function storeTrack(list) {
    window.MarkingAssistant.clearTrackedBallPositions(state.clip);
    var it = impactFrame();
    (list || []).forEach(function (item) {
      if (item.frame <= it) return;
      window.MarkingAssistant.setTrackedBallPosition(state.clip, item.frame, windowFraction(item), !!item.corrected);
    });
  }

  function send(autoplay) {
    var record = window.MarkingHandOff.handOffRecord(state.clip, clipReference());
    if (!record) return;
    flow().autoplay = autoplay || false;
    state.fitFailed = false;
    state.lastSent = window.FlightModeller.receive(record);
    state.sentGen = window.FlightModeller.current.generation;
    window.Renderer.handOffChanged(record);
    render();
  }

  function onModeller(current) {
    if (!state || !state.sentGen || current.generation !== state.sentGen) return;
    // The track is the Flight Modeller's own (PM, 5 Dec 2026): with too
    // few positions it fits landing-only. Only a fit that throws fails;
    // the panel says what the Customer can change.
    if (current.status === "failed") {
      state.sentGen = 0;
      state.fitFailed = true;
      window.Renderer.handOffChanged(null);
      flow().autoplay = false;
      render();
      return;
    }
    if (current.status === "fitted") {
      var record = current.record;
      state.fitFailed = false;
      if (positions().length < MIN_POSITIONS && record["Tracked Ball Positions"]) {
        storeTrack(record["Tracked Ball Positions"]);
      }
      if (!state.clip.hangTime && record["Hang Time"]) {
        window.MarkingAssistant.setHangTime(state.clip, record["Hang Time"].seconds);
        state.clip.hangEstimated = !!record["Hang Time"].estimated;
      }
      state.lastSent = record;
    }
    render();
  }

  function onRendered(phase) {
    if (!state) return;
    var f = flow();
    if (phase === "ready" && f.autoplay && f.step === 3) {
      var kind = f.autoplay;
      f.autoplay = false;
      // window.__noAutoplay: a test may set it to keep the Clip paused
      // after Create Traice. It has no effect in normal use.
      if (window.__noAutoplay) {
        render();
        return;
      }
      if (kind === "replay") replay();
      else playFrom(impactFrame());
      return;
    }
    render();
  }

  function onCommit() {
    if (!state || exporting) return;
    var f = flow();
    if (f.step === 3) {
      if (window.Renderer.state() !== "ready") return;
      f.checked[2] = true;
      goStep(4);
      // One click: the Export starts here, as from the button at the top
      // right (the save dialog, then progress), inside this click.
      startExport();
    }
  }

  function onPicture(point) {
    var where = placing();
    if (!where) {
      // Review & Adjust: a click off the marks lets go of the selected one.
      if (state.selected) {
        state.selected = null;
        render();
      }
      return;
    }
    if (state.playing) showFrame(state.frame);
    var value = { x: (point.x - CLIP_X) / CLIP_W, y: (point.y - CLIP_Y) / CLIP_H };
    var f = flow();
    if (where === "impact") {
      // One click: Initial Ball Position and Impact Timing (this frame),
      // then straight on to Landing Spot. A new impact tracks again.
      var before = markRecord("Initial Ball Position");
      var changed = !before || before.x !== value.x || before.y !== value.y || impactFrame() !== state.frame;
      window.MarkingAssistant.markInitialBallPosition(state.clip, value);
      window.MarkingAssistant.markImpactTiming(state.clip, state.frame);
      if (changed) {
        window.MarkingAssistant.clearTrackedBallPositions(state.clip);
        dropEstimate();
        uncheckFrom(3);
        withdraw();
      }
      if (!state.markingTime.started) window.MarkingTime.noteFirstMark(state.markingTime, performance.now());
      f.checked[0] = true;
      goStep(2);
      if (f.landingFrame) showFrame(f.landingFrame);
      return;
    }
    if (where === "landing") {
      // One click: Landing Location, then on to Review & Adjust, which
      // makes the Traice (from the positions already tracked, if any).
      window.MarkingAssistant.markLandingLocation(state.clip, value);
      f.landingFrame = state.frame;
      dropEstimate();
      uncheckFrom(3);
      withdraw();
      f.checked[1] = true;
      f.step = 3;
      state.selected = null;
      send(true);
    }
  }

  // The clip rail names the Clip by its file name, cut with an ellipsis to
  // the tile's width (PM, 5 Dec 2026).
  var RAIL_LABEL_WIDTH = 96;
  function paintRailLabel(name) {
    var node = $("thumbnail-label");
    if (!node || typeof name !== "string" || !name) return;
    node.textContent = name;
    if (typeof node.getComputedTextLength !== "function") return;
    if (node.getComputedTextLength() <= RAIL_LABEL_WIDTH) return;
    var keep = name.length;
    while (keep > 1) {
      keep -= 1;
      node.textContent = name.slice(0, keep).replace(/\s+$/, "") + "\u2026";
      if (node.getComputedTextLength() <= RAIL_LABEL_WIDTH) return;
    }
  }

  function paintHang() {
    var input = $("hang-time-input");
    if (!input || document.activeElement === input) return;
    var hang = state.clip.hangTime;
    var shown = hang ? hang.seconds.toFixed(1) : "";
    if (input.value !== shown) input.value = shown;
  }

  function render() {
    paintHeader();
    paintPanel();
    paintHang();
    paintTransport();
    paintPlaceMarks();
    paintTicks();
    show($("thumbnail-pip"), !!(markRecord("Initial Ball Position") || markRecord("Landing Location")));
    // Ready: this Clip has a Traice (Review & Adjust or later).
    show($("thumbnail-ready"), window.Renderer.state() === "ready" && flow().step >= 3);
    if (state.drag && state.drag.value) {
      paintZoom({ x: CLIP_X + state.drag.value.x * CLIP_W, y: CLIP_Y + state.drag.value.y * CLIP_H }, 2);
    } else if (!state.pointer || state.scrubbing) paintHint(null);
    else paintHint(state.pointer);
    if (window.Renderer) window.Renderer.frameShown(state.frame);
    paintHelper();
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

  function show2(node, visible) {
    if (node) node.style.display = visible ? "" : "none";
  }

  function hideZoom() {
    var bubble = $("hover-zoom");
    if (bubble) bubble.hidden = true;
    var tab = $("lens-tab");
    if (tab) tab.remove();
  }

  // mag: 4 while placing; 2 while a mark is dragged (PM, 5 Dec 2026).
  function paintZoom(point, mag) {
    var bubble = $("hover-zoom");
    if (!bubble) return;
    var mouse = !state.pointerType || state.pointerType === "mouse";
    var placingNow = (!!placing() || !!state.drag) && point && (mouse || !!state.drag);
    var picture = state.metadata && state.metadata.pictureSize;
    var source = state.video || $("clip-still");
    if (!placingNow || !picture || !source || !picture.width || !picture.height) {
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
    if (mag) {
      // Dragging: a round 2x magnifier centred on the mark (mockup).
      bw = LENS;
      bh = LENS;
    } else if (aspect >= 1) {
      bw = 168;
      bh = Math.max(1, Math.round(168 / aspect));
    } else {
      bh = 168;
      bw = Math.max(1, Math.round(168 * aspect));
    }
    // While placing: 4 picture pixels per bubble pixel, as before. A drag
    // asks for a magnification of what is on screen.
    var sw = mag ? bw / (mag * Math.max(CLIP_W / picture.width, CLIP_H / picture.height)) : bw / 4;
    var sh = sw * bh / bw;
    if (sw > picture.width) sw = picture.width;
    if (sh > picture.height) sh = picture.height;
    var sx = pixel.x - sw / 2;
    var sy = pixel.y - sh / 2;
    if (!mag) {
      if (sx < 0) sx = 0;
      if (sy < 0) sy = 0;
      if (sx + sw > picture.width) sx = picture.width - sw;
      if (sy + sh > picture.height) sy = picture.height - sh;
    }
    var canvas = $("hover-zoom-canvas");
    canvas.width = bw;
    canvas.height = bh;
    var context = canvas.getContext("2d");
    context.imageSmoothingEnabled = false;
    try {
      // A drag keeps the mark at the lens centre, even at the picture's
      // edge: only the part of the source inside the picture is drawn.
      var x0 = Math.max(0, sx);
      var y0 = Math.max(0, sy);
      var x1 = Math.min(picture.width, sx + sw);
      var y1 = Math.min(picture.height, sy + sh);
      context.fillStyle = "#071526";
      context.fillRect(0, 0, bw, bh);
      if (x1 > x0 && y1 > y0) {
        context.drawImage(source, x0, y0, x1 - x0, y1 - y0,
          (x0 - sx) * bw / sw, (y0 - sy) * bh / sh, (x1 - x0) * bw / sw, (y1 - y0) * bh / sh);
      }
    } catch (err) {
      bubble.hidden = true;
      return;
    }
    // The same hollow crosshair as the marks, on the point (PM, 5 Dec
    // 2026): a ring and a 1 px cross with a gap; nothing on the point.
    var dragTone = state.drag ? markTone(state.drag.name) : markTone(placing() === "landing" ? "Landing Location" : "Initial Ball Position");
    strokeHollowCross(context, (pixel.x - sx) * bw / sw, (pixel.y - sy) * bh / sh, dragTone);
    if (mag) strokeLensRim(context, bw / 2, bh / 2, dragTone);
    bubble.style.width = bw + "px";
    bubble.style.height = bh + "px";
    var left = point.x - bw - 18;
    var top = point.y - bh - 18;
    if (left < 8) left = point.x + 18;
    if (top < 8) top = point.y + 18;
    if (mag) {
      left = point.x - bw / 2;
      top = point.y - bh / 2;
    }
    bubble.style.borderRadius = mag ? "50%" : "";
    // The lens: rim drawn on the canvas, shadow offset as in mark_drag.svg.
    bubble.style.borderWidth = mag ? "0" : "";
    bubble.style.background = mag ? "transparent" : "";
    bubble.style.boxShadow = mag ? "2px 5px 0 2px rgba(0, 0, 0, 0.4)" : "";
    show2($("hover-zoom-h"), false);
    show2($("hover-zoom-v"), false);
    bubble.style.borderColor = "";
    if (!mag) {
      if (left + bw > 1272) left = 1272 - bw;
      if (top + bh > 792) top = 792 - bh;
    }
    bubble.style.left = left + "px";
    bubble.style.top = top + "px";
    bubble.hidden = false;
    paintLensTab(mag ? point : null);
  }

  // While a mark is dragged its move tab rides on the lens rim, bottom
  // right, with the arrow pointer drawn on the tab (mark_drag.svg). The
  // system pointer is hidden during the drag: the mark moves with it by
  // the same amount, so it never jumps, and nothing covers the lens.
  function paintLensTab(centre) {
    var holder = $("lens-tab");
    if (!centre || !state.drag) {
      if (holder) holder.remove();
      return;
    }
    var size = 48;
    if (!holder) {
      holder = el("svg", { id: "lens-tab", width: String(size), height: String(size) });
      holder.style.position = "absolute";
      holder.style.zIndex = "5";
      holder.style.pointerEvents = "none";
      holder.style.overflow = "visible";
      $("screen-editor").appendChild(holder);
    }
    while (holder.firstChild) holder.removeChild(holder.firstChild);
    var tone = markTone(state.drag.name);
    holder.appendChild(moveTab(0, 0, tone));
    var arrow = "M 15 13 l 0,18.5 5.2,-4.2 3.4,7.6 3.4,-1.5 -3.4,-7.6 6.6,-0.2 z";
    holder.appendChild(el("path", { d: arrow, fill: "#071526", stroke: "#071526", "stroke-width": "2.4", "stroke-linejoin": "round", opacity: "0.35" }));
    holder.appendChild(el("path", { d: arrow, fill: "#FFFFFF", stroke: "#071526", "stroke-width": "1.2", "stroke-linejoin": "round", "class": "lens-pointer" }));
    holder.style.left = (centre.x + LENS_TAB_AT) + "px";
    holder.style.top = (centre.y + LENS_TAB_AT) + "px";
  }

  function paintHint(pointer) {
    var cross = $("crosshair");
    var old = $("place-hint");
    if (old) old.remove();
    if (state && state.drag) return;
    if (!placing() || !pointer) {
      show(cross, false);
      hideZoom();
      paintReason();
      return;
    }
    paintZoom(pointer);
    cross.setAttribute("transform", "translate(" + pointer.x + " " + pointer.y + ")");
    show(cross, true);
    paintReason();
  }

  function stopOnLast() {
    state.playing = false;
    state.playUntil = 0;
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

  // fast: while the Customer drags the timeline. One seek in flight, no
  // exactness re-seek and no wait for the painted frame; fastSeek where the
  // browser has it. The release seeks exactly.
  function seekOnce(frame, fast) {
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
        if (fast) {
          finish();
          return;
        }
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
        window.__seekCount = (window.__seekCount || 0) + 1;
        if (fast && typeof video.fastSeek === "function") {
          try {
            video.fastSeek(target);
            return;
          } catch (err) {
            /* an exact seek instead */
          }
        }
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
    var fast = !!state.scrubbing;
    return seekOnce(frame, fast).then(function () {
      if (!state || !state.video) {
        if (state) state.shownFrame = state.targetFrame;
        return;
      }
      // Straight on to the latest slider value; the frames passed over
      // are not drawn.
      if (state.targetFrame !== frame) return pump();
      state.shownFrame = frame;
      state.shownExact = !fast;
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
        if (state && (state.shownFrame !== state.targetFrame || (!state.shownExact && !state.scrubbing))) return ensureSeek();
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
    state.playUntil = 0;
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
    if (state.selected === "Initial Ball Position" && flow().step === 3 && !exporting) {
      nudgeImpact(delta);
      return;
    }
    showFrame(state.targetFrame + delta);
  }

  /*
   * Review & Adjust (PM, 5 Dec 2026, 9:25 AM ET): with the Initial Ball
   * Position mark selected, frame back and frame forward move Impact
   * Timing by one frame. The mark stays where it is; the picture shows
   * the new impact frame; the Traice is made again after the presses
   * stop (REFIT_DEBOUNCE), from the positions already tracked (those on
   * or before the new impact frame are left out). No tracking.
   */
  function nudgeImpact(delta) {
    var it = impactFrame();
    if (!it) return;
    var next = it + delta;
    if (next < 1 || next >= state.frameCount) return;
    window.MarkingAssistant.markImpactTiming(state.clip, next);
    var keep = positions().filter(function (item) { return item.frame > next; });
    window.MarkingAssistant.clearTrackedBallPositions(state.clip);
    keep.forEach(function (item) {
      window.MarkingAssistant.setTrackedBallPosition(state.clip, item.frame, { x: item.x, y: item.y }, !!item.corrected);
    });
    showFrame(next);
    scheduleRefit();
  }

  /*
   * Review & Adjust: with a mark selected, each arrow key moves it by one
   * pixel of the source picture (at 4K, a fifth of a screen pixel), and
   * the Traice is made again once the presses stop (debounced).
   */
  function nudgeMark(name, dx, dy) {
    var mark = markRecord(name);
    var picture = state.metadata && state.metadata.pictureSize;
    if (!mark || !picture || !picture.width || !picture.height) return;
    var scale = Math.max(CLIP_W / picture.width, CLIP_H / picture.height);
    var next = {
      x: Math.min(1, Math.max(0, mark.x + dx * scale / CLIP_W)),
      y: Math.min(1, Math.max(0, mark.y + dy * scale / CLIP_H)),
    };
    if (name === "Initial Ball Position") {
      window.MarkingAssistant.markInitialBallPosition(state.clip, next);
    } else {
      window.MarkingAssistant.markLandingLocation(state.clip, next);
    }
    uncheckFrom(4);
    scheduleRefit();
  }

  function watchPlay(now, metadata) {
    if (!state || !state.playing || !state.video) return;
    var mediaTime = metadata && metadata.mediaTime != null ? metadata.mediaTime : state.video.currentTime;
    var next = frameFromMediaTime(mediaTime);
    if (stopAtUntil(next)) return;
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

  // Play starts from the frame on show, not from wherever the video
  // element's clock happens to be.
  function beginPlayback() {
    var video = state.video;
    if (!video || !state.playing) return;
    video.loop = false;
    var target = frameMediaTime(clamp(state.targetFrame, 1, state.frameCount));
    if (Math.abs(video.currentTime - target) > 0.5 * state.frameRate.denominator / state.frameRate.numerator) {
      assignTime(video, target);
    }
    var pending = video.play();
    if (pending && pending.catch) {
      pending.catch(function (err) {
        // The browser refused play with sound (autoplay policy): play
        // muted instead, and show Sound off so one click brings it back.
        if (!err || err.name !== "NotAllowedError" || video.muted || state.video !== video || !state.playing) return;
        video.muted = true;
        var retry = video.play();
        if (retry && retry.catch) retry.catch(function () {});
      });
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(watchPlay);
  }

  // Play at the end of the Clip restarts from Impact Timing, or from
  // Frame 1 when there is no Impact Timing yet.
  function playFrom(frame, until) {
    showFrame(frame || 1);
    return ensureSeek().then(function () {
      if (!state || state.playing) return;
      togglePlay(until);
    });
  }

  // The frame on which the Traice has completely gone: the landing frame,
  // then Fade off after, then the fade itself; at most the Clip's last.
  function traiceGoneFrame() {
    var traicer = window.Renderer.currentTraicer();
    var fit = traicer && traicer.flightFit;
    if (!fit || !fit.frameRate || !fit.frameRate.numerator || typeof fit.endFrame !== "number") return state.frameCount;
    var seconds = fadeSeconds() + window.Renderer.FADE_SECONDS;
    var frames = Math.ceil(seconds * fit.frameRate.numerator / fit.frameRate.denominator - 1e-9);
    return clamp(fit.endFrame + frames, 1, state.frameCount);
  }

  // After a change in Review & Adjust (PM, 5 Dec 2026): play from Impact
  // Timing through the landing, Fade off after and the fade, until the
  // Traice has completely gone, then pause there.
  function replay() {
    if (!impactFrame()) return;
    playFrom(impactFrame(), traiceGoneFrame());
  }

  // A play that was given a frame to stop on pauses there.
  function stopAtUntil(next) {
    if (!state.playUntil || next < state.playUntil) return false;
    var until = state.playUntil;
    state.playUntil = 0;
    showFrame(until);
    return true;
  }

  function togglePlay(until) {
    state.playUntil = typeof until === "number" && until > 0 ? until : 0;
    if (state.playing) {
      showFrame(state.targetFrame);
      return;
    }
    if (state.targetFrame >= state.frameCount) {
      playFrom(impactFrame() || 1);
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
      if (stopAtUntil(state.targetFrame + 1)) return;
      state.targetFrame += 1;
      state.frame = state.targetFrame;
      state.shownFrame = state.targetFrame;
      render();
    }, gap);
  }

  function scrubTo(x) {
    state.scrubbing = true;
    state.playing = false;
    state.playUntil = 0;
    if (state.playTimer) {
      clearInterval(state.playTimer);
      state.playTimer = null;
    }
    if (state.video) {
      state.video.loop = false;
      state.video.pause();
    }
    var frame = xToFrame(x);
    // The same frame as before: nothing to seek or draw again.
    if (frame === state.targetFrame && state.shownFrame === frame) return;
    state.targetFrame = frame;
    state.frame = frame;
    // The playhead and frame number follow the pointer at once; the full
    // redraw comes with the picture (pump).
    paintTransport();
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
    // The editor player plays with sound (F101, PM 4 Dec 2026). There is
    // no Sound toggle (PM, 5 Dec 2026): when the browser refused sound,
    // the Customer's own Play turns it back on.
    video.muted = false;
    video.loop = false;
    video.removeAttribute("loop");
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
    ["picture-hit", "place-marks", "crosshair"].forEach(function (id) {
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
    if (trimmed === "") return false;
    if (!/^\d+(\.\d+)?$/.test(trimmed)) return false;
    window.MarkingAssistant.setHangTime(state.clip, Number(trimmed));
    state.clip.hangEstimated = false;
    return true;
  }

  // A changed Hang Time or Impact Timing refits and redraws the Traice,
  // once the typing or the presses stop, and the preview plays again from
  // Impact Timing when it is ready (PM, 5 Dec 2026).
  function scheduleRefit() {
    if (state.hangTimer) clearTimeout(state.hangTimer);
    uncheckFrom(3);
    render();
    state.hangTimer = setTimeout(function () {
      state.hangTimer = null;
      if (!state || flow().step !== 3) return;
      send("replay");
    }, HANG_DEBOUNCE);
  }

  // A changed Fade off after does not refit: the preview just plays again
  // from Impact Timing once the presses stop (PM, 5 Dec 2026).
  function scheduleReplay() {
    if (state.replayTimer) clearTimeout(state.replayTimer);
    state.replayTimer = setTimeout(function () {
      state.replayTimer = null;
      if (!state || flow().step !== 3 || window.__noAutoplay) return;
      if (window.Renderer.state() !== "ready" || !impactFrame()) return;
      replay();
    }, HANG_DEBOUNCE);
  }
  var scheduleHang = scheduleRefit;

  function stepHang(direction) {
    var tenths = state.clip.hangTime ? Math.round(state.clip.hangTime.seconds * 10) : 0;
    if (tenths === 0 && direction < 0) return;
    var next = tenths === 0 ? 1 : tenths + direction;
    if (next < 1) next = 1;
    if (next > 100) next = 100;
    if (next === tenths) return;
    window.MarkingAssistant.setHangTime(state.clip, next / 10);
    state.clip.hangEstimated = false;
    var input = $("hang-time-input");
    if (input) input.value = (next / 10).toFixed(1);
    scheduleHang();
  }

  /*
   * Fade off after (PM, 5 Dec 2026): how long the Traice stays after
   * Landing Location before it fades. 1.0 s at first, 0 to 3 s. It is
   * kept on the Clip and changes the preview at once, and the Export.
   */
  function fadeSeconds() {
    var value = state.clip.fadeAfter;
    return typeof value === "number" ? value : window.Renderer.FADE_AFTER_DEFAULT;
  }

  function setFadeSeconds(seconds) {
    var tenths = Math.round(Number(seconds) * 10);
    if (!Number.isFinite(tenths)) return false;
    if (tenths < 0) tenths = 0;
    if (tenths > window.Renderer.FADE_AFTER_MAX * 10) tenths = window.Renderer.FADE_AFTER_MAX * 10;
    var changed = state.clip.fadeAfter !== tenths / 10;
    state.clip.fadeAfter = tenths / 10;
    window.Renderer.setFade(state.clip.fadeAfter);
    if (changed) scheduleReplay();
    return true;
  }

  function paintFade() {
    var input = $("fade-after-input");
    if (!input || document.activeElement === input) return;
    var text = fadeSeconds().toFixed(1);
    if (input.value !== text) input.value = text;
  }

  function bindFade() {
    var input = $("fade-after-input");
    input.addEventListener("input", function () {
      var trimmed = input.value.trim();
      if (/^\d+(\.\d+)?$/.test(trimmed)) setFadeSeconds(Number(trimmed));
    });
    input.addEventListener("change", function () {
      input.value = fadeSeconds().toFixed(1);
    });
    function stepFade(direction) {
      setFadeSeconds(fadeSeconds() + direction / 10);
      input.value = fadeSeconds().toFixed(1);
    }
    $("fade-after-up").addEventListener("click", function (event) {
      event.stopPropagation();
      stepFade(1);
    });
    $("fade-after-down").addEventListener("click", function (event) {
      event.stopPropagation();
      stepFade(-1);
    });
  }

  /*
   * Review & Adjust: drag a mark (PM, 5 Dec 2026). Grabbing it shows the
   * frame it was placed on and a 2x magnifier on it; letting go moves the
   * mark (its position only; Impact Timing changes only on Ball at
   * Impact) and makes the Traice again at the same Hang Time, from the
   * Tracked Ball Positions already found (about 50 ms, no tracking).
   */
  function dragFrame(name) {
    if (name === "Initial Ball Position") return impactFrame();
    return flow().landingFrame || state.frame;
  }

  function clampToPicture(point) {
    return {
      x: Math.min(CLIP_X + CLIP_W, Math.max(CLIP_X, point.x)),
      y: Math.min(CLIP_Y + CLIP_H, Math.max(CLIP_Y, point.y)),
    };
  }

  function beginDrag(name, event) {
    if (!state || exporting || flow().step !== 3) return;
    event.preventDefault();
    event.stopPropagation();
    var start = markRecord(name);
    if (!start) return;
    if (state.playing) showFrame(state.frame);
    state.selected = name;
    state.drag = { name: name, value: { x: start.x, y: start.y }, moved: false };
    // The mark moves with the pointer by the same amount (the press point's
    // offset from the mark is kept), so it never jumps and stays at the
    // lens centre. The pointer is hidden; the tab on the rim shows it.
    var press = svgPoint(event);
    var startAt = { x: CLIP_X + start.x * CLIP_W, y: CLIP_Y + start.y * CLIP_H };
    document.body.classList.add("dragging-mark");
    var frame = dragFrame(name);
    if (frame) showFrame(frame);
    function at() {
      var value = state.drag.value;
      return { x: CLIP_X + value.x * CLIP_W, y: CLIP_Y + value.y * CLIP_H };
    }
    function paintDrag() {
      paintPlaceMarks();
      paintZoom(at(), 2);
    }
    function move(next) {
      if (!state || !state.drag) return;
      var pointer = svgPoint(next);
      var point = clampToPicture({ x: startAt.x + pointer.x - press.x, y: startAt.y + pointer.y - press.y });
      state.drag.value = { x: (point.x - CLIP_X) / CLIP_W, y: (point.y - CLIP_Y) / CLIP_H };
      state.drag.moved = true;
      paintDrag();
    }
    function up() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.body.classList.remove("dragging-mark");
      if (!state || !state.drag) return;
      var drag = state.drag;
      state.drag = null;
      hideZoom();
      if (!drag.moved || (drag.value.x === start.x && drag.value.y === start.y)) {
        render();
        return;
      }
      if (name === "Initial Ball Position") {
        window.MarkingAssistant.markInitialBallPosition(state.clip, drag.value);
      } else {
        window.MarkingAssistant.markLandingLocation(state.clip, drag.value);
      }
      uncheckFrom(4);
      withdraw();
      // The preview plays again from Impact Timing when the new Traice is
      // ready (PM, 5 Dec 2026).
      send("replay");
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    paintDrag();
  }

  function bind() {
    STEPS.forEach(function (name, index) {
      $("step-" + (index + 1)).addEventListener("click", function (event) {
        event.stopPropagation();
        onHeader(index + 1);
      });
    });
    $("step-commit").addEventListener("click", function (event) {
      event.stopPropagation();
      onCommit();
    });
    var hangInput = $("hang-time-input");
    hangInput.addEventListener("input", function () {
      if (commitHangText(hangInput.value)) scheduleHang();
    });
    hangInput.addEventListener("change", function () {
      commitHangText(hangInput.value);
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
      // A Play the Customer clicks may have sound, even after the browser
      // refused it for an automatic one.
      if (state && state.video && state.video.muted && !state.playing) state.video.muted = false;
      togglePlay();
    });
    bindFade();
    $("picture-hit").addEventListener("pointermove", function (event) {
      state.pointerType = event.pointerType;
      // While the timeline is dragged the picture shows frames only, as on
      // Watch: no crosshair and no magnifier (which read the 4K picture
      // back on every move while the seeks were in flight).
      if (!placing() || state.scrubbing) {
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
      onPicture(svgPoint(event));
    });
    function beginScrub(event) {
      event.stopPropagation();
      var point = svgPoint(event);
      state.pointer = null;
      paintHint(null);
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
      if (event.target === $("timeline-playhead") || event.target === $("timeline-track")) return;
      if (event.target.closest && event.target.closest("#moment-ticks")) return;
      var point = svgPoint(event);
      if (point.x >= 196) beginScrub(event);
    });
    var ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    document.addEventListener("keydown", function (event) {
      if (!state) return;
      var arrow = ARROWS[event.key];
      if (!arrow) return;
      var target = event.target;
      var tag = target && target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (target && target.isContentEditable) return;
      // A selected mark: the arrows move it 1 source pixel (PM, 5 Dec 2026,
      // 10:11 AM ET); they do not step frames.
      if (state.selected && flow().step === 3 && !exporting && !state.drag) {
        event.preventDefault();
        nudgeMark(state.selected, arrow[0], arrow[1]);
        return;
      }
      if (arrow[1] !== 0) return;
      event.preventDefault();
      stepBy(arrow[0]);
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

  // The reason is a note in the panel (PM, 5 Dec 2026: nothing under
  // the picture but the player and the inputs).
  function paintReason() {
    if (!window.ExportRules || !window.Renderer) return;
    clearExportReasonIfStale();
    var text = exportReason ? window.ExportRules.reasonText(exportReason) : null;
    if (!text || helperBlocked()) {
      removeExportReason();
      return;
    }
    var node = panelNote("export-reason", "p", "export-outcome");
    if (!node) return;
    node.setAttribute("role", "status");
    var label = $("export-reason-text");
    if (!label) {
      label = document.createElement("span");
      label.id = "export-reason-text";
      node.appendChild(label);
    }
    if (label.textContent !== text) label.textContent = text;
  }

  function paintExportAvailability() {
    if (exporting) return;
    var button = $("export");
    if (!button) return;
    var decision = currentAvailability();
    var ready = decision.available;
    button.setAttribute("aria-disabled", ready ? "false" : "true");
    var rect = button.querySelector("rect");
    var label = button.querySelector("text");
    if (!rect || !label) return;
    // One Export of one Traicer: the label names the Token only when one
    // would be collected. An unchanged copy (C2) does not claim one.
    // The button says Export; what it uses is the line under it.
    var text = "Export";
    if (label.textContent !== text) label.textContent = text;
    if (ready) {
      rect.setAttribute("fill", "#2EE8FF");
      rect.removeAttribute("stroke");
      rect.removeAttribute("stroke-width");
      label.setAttribute("fill", "#071526");
    } else {
      rect.setAttribute("fill", "#0A1C2E");
      rect.setAttribute("stroke", "#16344A");
      rect.setAttribute("stroke-width", "1");
      label.setAttribute("fill", "#C9D8E3");
    }
  }

  function helperBlocked() {
    return !!$("place-hint");
  }

  // The panel's note area: the Export's reason, helper and error lines.
  function panelNote(id, tag, before) {
    var host = $("panel-notes");
    var node = $(id);
    if (!node && host) {
      node = document.createElement(tag || "p");
      node.id = id;
      var anchor = before ? $(before) : null;
      if (anchor && anchor.parentNode === host) host.insertBefore(node, anchor); else host.appendChild(node);
    }
    return node;
  }

  // Under the Export button: what the next Export uses (the Token rule).
  // The line after a save, in the panel, says what that Export used.
  function paintHelper() {
    if (!window.ExportRules || !window.Renderer) return;
    paintReason();
    var text = window.ExportRules.helper({
      traicer: window.Renderer.currentTraicer(),
      lastExport: lastExport,
    });
    if (exportReason) text = null;
    var node = $("export-helper");
    if (!text) {
      if (node && node.parentNode) node.parentNode.removeChild(node);
    } else {
      if (!node) {
        node = document.createElement("p");
        node.id = "export-helper";
        var host = $("screen-editor");
        if (host) host.appendChild(node);
      }
      if (node.textContent !== text) node.textContent = text;
    }
    var outcome = lastOutcome && lastExport && window.Renderer.currentTraicer()
      && lastExport.key === window.ExportRules.traicerKey(window.Renderer.currentTraicer())
      ? window.ExportRules.outcomeText(lastOutcome.collected) : null;
    var line = $("export-outcome");
    if (!outcome) {
      if (line && line.parentNode) line.parentNode.removeChild(line);
    } else {
      line = panelNote("export-outcome", "p", "export-error");
      if (line && line.textContent !== outcome) line.textContent = outcome;
    }
  }

  // Where window.showSaveFilePicker exists (Chrome, Edge), the save dialog
  // opens straight away, inside the click, with the suggested name; the
  // file is written there when it is ready. Elsewhere it downloads as
  // before. Resolves to a save(blob) function, or rejects "save-cancelled"
  // when the Customer closes the dialog.
  function chooseSave(filename) {
    if (typeof window.showSaveFilePicker !== "function") {
      return Promise.resolve(function (blob) {
        window.Exporter.download(blob, filename);
        return Promise.resolve();
      });
    }
    var picking;
    try {
      picking = window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: "MP4 video", accept: { "video/mp4": [".mp4"] } }],
      });
    } catch (err) {
      picking = Promise.reject(err);
    }
    return Promise.resolve(picking).then(function (handle) {
      return function (blob) {
        return handle.createWritable().then(function (writable) {
          return writable.write(blob).then(function () {
            return writable.close();
          });
        });
      };
    }, function (err) {
      if (err && err.name === "AbortError") return Promise.reject("save-cancelled");
      // No dialog here (a cross-origin frame, a policy): download instead.
      console.info("Export: the save dialog did not open:", err);
      return function (blob) {
        window.Exporter.download(blob, filename);
        return Promise.resolve();
      };
    });
  }

  function onExportClick(event) {
    event.preventDefault();
    event.stopPropagation();
    exportFromReview();
  }

  // Export (the button in the tools row, or the Export tab): from Review
  // & Adjust it checks that step and opens Export, then starts it, inside
  // this click (for the save dialog).
  function exportFromReview() {
    if (!state || exporting) return;
    var f = flow();
    if (f.step === 3 && window.Renderer.state() === "ready" && currentAvailability().available) {
      f.checked[2] = true;
      state.selected = null;
      goStep(4);
    }
    startExport();
  }

  // The one Export path, from the top-right button and from "Continue to
  // Export" at the end of Watch. Must run inside the click, for the save
  // dialog.
  function startExport() {
    if (!state || exporting) return;
    var decision = currentAvailability();
    if (!decision.available) {
      exportReason = decision.reason;
      exportReasonInputs = availabilityInputs();
      paintHelper();
      return;
    }
    clearExportError();
    // Unchanged since the last Export: the same bytes, the same filename
    // and the same vN. No recording, and no Token is collected.
    if (!decision.collects) {
      var copy = lastExport;
      chooseSave(copy.filename).then(function (save) {
        return save(copy.blob);
      }).then(function () {
        // The same decision: this copy collected nothing.
        lastOutcome = { collected: decision.collects };
        exported();
      }, function (reason) {
        if (reason !== "save-cancelled") {
          console.info("Export did not finish:", reason);
          showExportError(reason);
        }
      });
      return;
    }
    var traicer = window.Renderer.currentTraicer();
    var key = window.ExportRules.traicerKey(traicer);
    var clipName = traicer.clip.name;
    // The next iteration. Copies of it keep this N (the path above).
    var n = window.ExportRules.versionFor(lastExport, true);
    var downloadName = window.ExportRules.filename(clipName, n);
    // Opened first, inside the click, before anything is encoded.
    var saving = chooseSave(downloadName);
    exporting = true;
    exportPercent = 0;
    if (state.playing) showFrame(state.frame);
    render();
    saving.then(function (save) {
      return window.Exporter.record(traicer, {
        onProgress: function (percent) {
          exportPercent = percent;
          // Only the bar: the Export runs frame by frame.
          if (state) paintProgress("export-progress", COPY.exporting, percent);
        }
      }).then(function (blob) {
        return save(blob).then(function () {
          return blob;
        }, function (err) {
          console.info("Export: the file could not be written:", err);
          return Promise.reject("save-failed");
        });
      });
    }).then(function (blob) {
      // Only a Traicer that was saved collects its Token.
      lastExport = { key: key, n: n, filename: downloadName, blob: blob };
      // The same decision collects the Token and words the line after it.
      if (decision.collects) cashier.collect();
      lastOutcome = { collected: decision.collects };
      paintBalance();
      paintHelper();
      exporting = false;
      exported();
    }, function (reason) {
      // Never silent: every failure but a closed save dialog says so in
      // one line. No Token is collected on any of these paths.
      if (reason !== "save-cancelled") {
        console.info("Export did not finish:", reason);
        showExportError(reason);
      }
    }).then(function () {
      exporting = false;
      paintExportAvailability();
      if (state) render();
    }, function () {
      exporting = false;
      paintExportAvailability();
      if (state) render();
    });
  }

  // A failed Export says so in one plain line in the panel; no
  // file is saved and no Token is collected.
  var EXPORT_ERROR = {
    "webcodecs-unsupported": "This browser can't export a Traicer. No Token was taken. Use a current Chrome, Edge or Safari.",
    "codec-unsupported": "This browser can't read this Clip's video to export it. No Token was taken.",
  };
  var EXPORT_FAILED = "Export didn't finish. No Token was taken. Try again.";
  function clearExportError() {
    var node = $("export-error");
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }
  function showExportError(reason) {
    var node = panelNote("export-error", "p");
    if (!node) return;
    node.setAttribute("role", "alert");
    node.textContent = EXPORT_ERROR[reason] || EXPORT_FAILED;
  }

  // A saved Export checks Watch and Export.
  function exported() {
    if (!state) return;
    var f = flow();
    f.checked[2] = true;
    f.checked[3] = true;
    state.selected = null;
    f.step = 4;
    paintHelper();
    render();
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
      window.Renderer.onChange(function (phase) {
        paintBalance();
        paintExportAvailability();
        paintHelper();
        onRendered(phase);
      });
      window.FlightModeller.onChange(onModeller);
      window.FlightModeller.onProgress(function () {
        if (state) paintPanel();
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
      pointer: null,
      sentGen: 0,
      playTimer: null,
      hangTimer: null,
      pointerType: null,
      video: null,
      targetFrame: 1,
      shownFrame: 0,
      shownExact: true,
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
    paintRailLabel(clipSource.name);
    state.video = attachVideo();
    window.Renderer.setFade(state.clip.fadeAfter);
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
