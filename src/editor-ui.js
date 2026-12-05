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
  }

  function paintSound() {
    var toggle = $("sound-toggle");
    if (!toggle) return;
    var muted = !!(state && state.video && state.video.muted);
    var label = muted ? "Sound off" : "Sound on";
    toggle.textContent = label;
    toggle.setAttribute("aria-label", label);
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

  /*
   * Flow v2 (PM, 4 Dec 2026; scope change 8:24 AM ET). Four steps, each
   * with one instruction line and one primary button:
   *   1 Ball at impact  one click is Initial Ball Position and Impact
   *                     Timing; "Set ball at impact (frame N)" commits both.
   *   2 Landing         click the Landing Location; "Create Traice".
   *   3 Watch           the Flight Modeller tracks the ball from N+1 and
   *                     estimates Hang Time; the Traice plays from impact.
   *                     Hang Time can be changed; "Fix the ball track"
   *                     lets the Customer click the ball, one frame per click.
   *   4 Export          "Continue to Export" on Watch starts the Export,
   *                     the same as the #export control at the top right;
   *                     the step shows its progress, with no instruction.
   * The step, which steps are checked, and the pending impact click are
   * kept on the Clip (clip.flow), not on the page.
   */
  var STEPS = ["Ball at impact", "Landing", "Watch", "Export"];
  var STEP_X = [250, 440, 590, 720];
  var COPY = {
    impact: "Step to the first frame where the ball has been struck, then click the ball.",
    landing: "Click where the ball landed.",
    watch: "Watch your Traice.",
    clickBall: "Click the ball",
    // The Export is already running when step 4 opens (PM, 4 Dec 2026):
    // no instruction; the "Exporting… N%" bar says what is happening.
    exportStep: "",
    setImpact: "Set ball at impact",
    create: "Create Traice",
    toExport: "Continue to Export",
    done: "Done \u2013 ball no longer visible",
    fix: "Fix the ball track",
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
    if (step === 3 && flow().fixing) return "ball";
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
      group.setAttribute("aria-disabled", checked || current ? "false" : "true");
      var circle = group.querySelector("circle");
      var mark = group.querySelector(".step-mark");
      var label = group.querySelector(".step-label");
      circle.setAttribute("fill", checked ? "#2EE8FF" : (current ? "#0D2438" : "none"));
      circle.setAttribute("stroke", checked || current ? "#2EE8FF" : "#16344A");
      mark.textContent = checked ? "\u2713" : String(n);
      mark.setAttribute("fill", checked ? "#0A1A2C" : (current ? "#2EE8FF" : "#C9D8E3"));
      label.setAttribute("fill", current ? "#FFFFFF" : "#C9D8E3");
    });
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
    setPanelText("step-title", step + "  " + STEPS[step - 1]);
    var instruction;
    var label = null;
    var enabled = false;
    if (step === 1) {
      instruction = COPY.impact;
      label = f.pending ? COPY.setImpact + " (frame " + f.pending.frame + ")" : COPY.setImpact;
      enabled = !!f.pending;
    } else if (step === 2) {
      instruction = COPY.landing;
      label = COPY.create;
      enabled = !!markRecord("Landing Location");
    } else if (step === 3) {
      if (f.fixing) {
        instruction = COPY.clickBall;
        label = COPY.done;
        enabled = positions().length >= MIN_POSITIONS;
      } else {
        instruction = COPY.watch;
        label = COPY.toExport;
        enabled = window.Renderer.state() === "ready";
      }
    } else {
      instruction = COPY.exportStep;
    }
    setPanelText("step-instruction", instruction);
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
    var showHang = step === 3 && !!state.clip.hangTime;
    ["hang-time-label", "hang-time-input", "hang-time-unit", "hang-time-down", "hang-time-up"].forEach(function (id) {
      hidden(id, !showHang);
    });
    setPanelText("hang-time-label", state.clip.hangEstimated ? COPY.hangEstimated : COPY.hang);
    var fix = $("step-fix");
    fix.hidden = !(step === 3 && !f.fixing && !busy && (window.Renderer.state() === "ready" || positions().length));
    paintProgress("export-progress", COPY.exporting, exporting ? exportPercent : null);
  }

  function paintMark(host, name, x, y, obstacles) {
    var cx = CLIP_X + x * CLIP_W;
    var cy = CLIP_Y + y * CLIP_H;
    var ring = { x: cx - 11, y: cy - 11, w: 22, h: 22 };
    ring.x2 = ring.x + ring.w;
    ring.y2 = ring.y + ring.h;
    obstacles.push(ring);
    var group = el("g", { "data-mark": name, "pointer-events": "none" });
    group.appendChild(el("circle", { cx: cx, cy: cy, r: 11, fill: "none", stroke: "#2EE8FF", "stroke-width": "2" }));
    group.appendChild(el("circle", { cx: cx, cy: cy, r: "2.5", fill: "#2EE8FF" }));
    var label = el("text", {
      x: cx + 19, y: cy + 4, "font-family": "Inter", "font-size": "12", "font-weight": "500", fill: "#FFFFFF"
    });
    label.textContent = name;
    group.appendChild(label);
    host.appendChild(group);
    var width = label.getComputedTextLength();
    var moved = nudge({ x: cx + 19, y: cy + 4 - 12, w: width, h: 14 }, obstacles);
    label.setAttribute("x", String(moved.x));
    obstacles.push(moved);
  }

  // Step 1 shows Initial Ball Position (the pending click, else the mark).
  // Step 2 shows Landing Location. Watch shows the Tracked Ball Positions
  // as small dots; the Traice itself has no markers.
  function paintPlaceMarks() {
    var host = $("place-marks");
    while (host.firstChild) host.removeChild(host.firstChild);
    var obstacles = fixedObstacles();
    var f = flow();
    if (f.step === 1) {
      var ibp = f.pending ? f.pending.ibp : markRecord("Initial Ball Position");
      if (ibp) paintMark(host, "Initial Ball Position", ibp.x, ibp.y, obstacles);
    } else if (f.step === 2) {
      var ll = markRecord("Landing Location");
      if (ll) paintMark(host, "Landing Location", ll.x, ll.y, obstacles);
    } else if (f.step === 3) {
      var dots = el("g", { id: "track-dots", "pointer-events": "none" });
      positions().forEach(function (item) {
        var cx = CLIP_X + item.x * CLIP_W;
        var cy = CLIP_Y + item.y * CLIP_H;
        var on = item.frame === state.frame;
        dots.appendChild(el("circle", {
          cx: cx, cy: cy, r: on ? 4 : 2.5,
          fill: item.corrected ? "#FFFFFF" : "#2EE8FF",
          stroke: on ? "#FFFFFF" : "#071526",
          "stroke-width": on ? "1.5" : "0.75",
          "data-frame": String(item.frame),
          "data-corrected": item.corrected ? "true" : "false"
        }));
      });
      host.appendChild(dots);
    }
  }

  function paintTicks() {
    var host = $("moment-ticks");
    while (host.firstChild) host.removeChild(host.firstChild);
    var frame = flow().step === 1 && flow().pending ? flow().pending.frame : impactFrame();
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
    if (n === 1 && !f.pending && markRecord("Initial Ball Position") && markRecord("Impact Timing")) {
      f.pending = { ibp: markRecord("Initial Ball Position"), frame: impactFrame() };
    }
    if (n !== 1) f.pending = null;
    if (n !== 3) f.fixing = false;
    f.step = n;
    render();
  }

  function onHeader(n) {
    var f = flow();
    if (exporting) return;
    if (f.step === n || !f.checked[n - 1]) return;
    goStep(n);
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
    flow().autoplay = !!autoplay;
    state.lastSent = window.FlightModeller.receive(record);
    state.sentGen = window.FlightModeller.current.generation;
    window.Renderer.handOffChanged(record);
    render();
  }

  function onModeller(current) {
    if (!state || !state.sentGen || current.generation !== state.sentGen) return;
    if (current.status === "needs-ball" || current.status === "failed") {
      if (current.track && positions().length < MIN_POSITIONS) storeTrack(current.track.points);
      state.sentGen = 0;
      window.Renderer.handOffChanged(null);
      var f = flow();
      f.fixing = true;
      f.autoplay = false;
      var list = positions();
      var next = list.length ? list[list.length - 1].frame + 1 : impactFrame() + 1;
      // Tracking has finished. Asking for the ball never interrupts Play:
      // while the Clip plays, the frame to click waits for the Customer.
      if (state.playing || state.scrubbing) {
        f.fixFrom = next;
        render();
      } else {
        f.fixFrom = null;
        showFrame(next);
      }
      return;
    }
    if (current.status === "fitted") {
      var record = current.record;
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
      f.autoplay = false;
      // window.__noAutoplay: a test may set it to keep the Clip paused
      // after Create Traice. It has no effect in normal use.
      if (window.__noAutoplay) {
        render();
        return;
      }
      playFrom(impactFrame());
      return;
    }
    render();
  }

  function onCommit() {
    if (!state || exporting) return;
    var f = flow();
    if (f.step === 1) {
      if (!f.pending) return;
      var before = markRecord("Initial Ball Position");
      var changed = !before || before.x !== f.pending.ibp.x || before.y !== f.pending.ibp.y || impactFrame() !== f.pending.frame;
      if (changed) {
        window.MarkingAssistant.markInitialBallPosition(state.clip, { x: f.pending.ibp.x, y: f.pending.ibp.y });
        window.MarkingAssistant.markImpactTiming(state.clip, f.pending.frame);
        window.MarkingAssistant.clearTrackedBallPositions(state.clip);
        dropEstimate();
        uncheckFrom(2);
        withdraw();
      }
      if (!state.markingTime.started) window.MarkingTime.noteFirstMark(state.markingTime, performance.now());
      f.checked[0] = true;
      goStep(2);
      return;
    }
    if (f.step === 2) {
      if (!markRecord("Landing Location")) return;
      f.checked[1] = true;
      f.step = 3;
      f.fixing = false;
      if (window.Renderer.state() === "ready" && state.lastSent) {
        render();
        return;
      }
      send(true);
      return;
    }
    if (f.step === 3) {
      if (f.fixing) {
        if (positions().length < MIN_POSITIONS) return;
        f.fixing = false;
        dropEstimate();
        uncheckFrom(3);
        withdraw();
        send(true);
        return;
      }
      if (window.Renderer.state() !== "ready") return;
      f.checked[2] = true;
      goStep(4);
      // One click: the Export starts here, as from the button at the top
      // right (the save dialog, then progress), inside this click.
      startExport();
    }
  }

  function onFix() {
    if (!state || flow().step !== 3 || exporting) return;
    flow().fixing = true;
    flow().fixFrom = null;
    flow().autoplay = false;
    showFrame(impactFrame() + 1);
  }

  function onPicture(point) {
    var where = placing();
    if (!where) return;
    if (where === "ball" && state.playing) {
      // A click while the Clip plays only stops it, on the frame to click.
      var from = flow().fixFrom;
      flow().fixFrom = null;
      showFrame(from || state.frame);
      return;
    }
    if (state.playing) showFrame(state.frame);
    var value = { x: (point.x - CLIP_X) / CLIP_W, y: (point.y - CLIP_Y) / CLIP_H };
    var f = flow();
    if (where === "impact") {
      // Clicking again before commit only moves the mark.
      f.pending = { ibp: value, frame: state.frame };
      render();
      return;
    }
    if (where === "landing") {
      window.MarkingAssistant.markLandingLocation(state.clip, value);
      if (f.checked[1] || state.lastSent) {
        dropEstimate();
        uncheckFrom(2);
        withdraw();
      }
      render();
      return;
    }
    var frame = state.frame;
    var it = impactFrame();
    if (!it || frame <= it) return;
    window.MarkingAssistant.setTrackedBallPosition(state.clip, frame, value, true);
    f.fixFrom = null;
    uncheckFrom(3);
    // Auto-step: each click advances one frame.
    showFrame(frame + 1);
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
    if (!state.pointer || state.scrubbing) paintHint(null);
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

  function hideZoom() {
    var bubble = $("hover-zoom");
    if (bubble) bubble.hidden = true;
  }

  function paintZoom(point) {
    var bubble = $("hover-zoom");
    if (!bubble) return;
    var mouse = !state.pointerType || state.pointerType === "mouse";
    var placingNow = !!placing() && point && mouse;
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
    var old = $("place-hint");
    if (old) old.remove();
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
        paintSound();
        var retry = video.play();
        if (retry && retry.catch) retry.catch(function () {});
      });
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(watchPlay);
  }

  // Play at the end of the Clip restarts from Impact Timing, or from
  // Frame 1 when there is no Impact Timing yet.
  function playFrom(frame) {
    showFrame(frame || 1);
    return ensureSeek().then(function () {
      if (!state || state.playing) return;
      togglePlay();
    });
  }

  function togglePlay() {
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
    // The editor player plays with sound (F101, PM 4 Dec 2026); the
    // Sound toggle mutes it.
    video.muted = false;
    video.loop = false;
    video.removeAttribute("loop");
    video.addEventListener("volumechange", paintSound);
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

  // A changed Hang Time refits and redraws the Traice.
  function scheduleHang() {
    if (state.hangTimer) clearTimeout(state.hangTimer);
    uncheckFrom(3);
    render();
    state.hangTimer = setTimeout(function () {
      state.hangTimer = null;
      if (!state || flow().fixing || flow().step !== 3) return;
      send(false);
    }, HANG_DEBOUNCE);
  }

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
    $("step-fix").addEventListener("click", function (event) {
      event.stopPropagation();
      onFix();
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
      togglePlay();
    });
    $("sound-toggle").addEventListener("click", function (event) {
      event.stopPropagation();
      if (!state || !state.video) return;
      state.video.muted = !state.video.muted;
      paintSound();
    });
    $("timeline-play").addEventListener("click", function (event) {
      event.stopPropagation();
      togglePlay();
    });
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
      if (event.target === $("timeline-play") || event.target === $("timeline-playhead") || event.target === $("timeline-track")) return;
      if (event.target.closest && event.target.closest("#moment-ticks")) return;
      var point = svgPoint(event);
      if (point.x >= 196) beginScrub(event);
    });
    document.addEventListener("keydown", function (event) {
      if (!state) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      var target = event.target;
      var tag = target && target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (target && target.isContentEditable) return;
      event.preventDefault();
      stepBy(event.key === "ArrowLeft" ? -1 : 1);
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
    var decision = currentAvailability();
    var ready = decision.available;
    button.setAttribute("aria-disabled", ready ? "false" : "true");
    var rect = button.querySelector("rect");
    var label = button.querySelector("text");
    if (!rect || !label) return;
    // One Export of one Traicer: the label names the Token only when one
    // would be collected. An unchanged copy (C2) does not claim one.
    var text = decision.reason !== "no-traicer" && decision.collects ? "Export (1 Token)" : "Export";
    if (label.textContent !== text) label.textContent = text;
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
      cashier.collect();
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

  // A failed Export says so in one plain line where the helper goes; no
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
    var svg = $("screen-editor") && $("screen-editor").querySelector("svg");
    if (!svg) return;
    var node = $("export-error");
    if (!node) {
      node = el("text", {
        x: "152",
        y: "676",
        "font-family": "Inter",
        "font-size": "13",
        "font-weight": "400",
        fill: "#C9D8E3",
      });
      node.setAttribute("id", "export-error");
      svg.appendChild(node);
    }
    node.textContent = EXPORT_ERROR[reason] || EXPORT_FAILED;
  }

  // A saved Export checks Watch and Export.
  function exported() {
    if (!state) return;
    var f = flow();
    f.checked[2] = true;
    f.checked[3] = true;
    f.fixing = false;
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
    state.video = attachVideo();
    paintSound();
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
