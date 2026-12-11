/*
 * Flight Modeller.
 *
 * receive keeps every complete hand-off, in memory, for this page.
 * The editor sends it when the Customer commits Create Traice, and again
 * when the Customer moves a mark, nudges Impact Timing or changes Hang
 * Time on Review & Adjust.
 *
 * Flow v2 (PM, 4 Dec 2026, 8:24 AM ET):
 *   - Without at least three Tracked Ball Positions in the hand-off, the
 *     ball is tracked here, from the frame after Impact Timing, starting
 *     at the Initial Ball Position. If the ball signature cannot be
 *     detected after impact, or the track is unusable, the flight fails.
 *     It is not guessed from the marks.
 *   - With the positions (tracked, or corrected by the Customer), the fit
 *     uses them as they are.
 *   - Without a Hang Time, the Flight Fit estimates it (estimateHang).
 *     The published record is the hand-off as fitted: with the Tracked
 *     Ball Positions and the Hang Time, the estimate marked estimated.
 * Then a real ball flight is fitted from the positions to the Landing
 * Location at the Hang Time.
 *
 * Progress (0 to 100) is published with each state and through
 * onProgress, so Watch can show a number while the Flight Modeller works.
 * The flight is recorded
 * with this Clip and given to the Renderer through onFlightFit. A newer
 * hand-off replaces the earlier Flight Fit. A stale run does not emit.
 *
 * The track and the Flight Fit are the Flight Modeller's own working
 * data. They are not marks, they are not shown, and they do not change
 * the Clip or the hand-off.
 *
 * window.__forceEmptyTrack is read once, when this script loads. A test
 * may set it before load to skip the track and fit from the hand-off
 * alone. It has no effect in normal use.
 *
 * window.__modelDelay is read once, when this script loads. A test may
 * set it before load to a number of milliseconds. The Flight Modeller
 * then waits that long before it starts tracking, so the waiting state
 * can be seen. It has no effect in normal use.
 *
 * Usable from Node (require) and from a browser script tag
 * (global FlightModeller). Node tests pass a reader through configure.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.FlightModeller = api;
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  var received = [];
  var generation = 0;
  var listeners = [];
  var waiters = [];
  var openReader = defaultOpen;
  var fitListeners = [];
  var forceEmptyTrack = false;
  if (root && root.__forceEmptyTrack) forceEmptyTrack = true;
  var modelDelay = 0;
  if (root && typeof root.__modelDelay === "number" && root.__modelDelay > 0) {
    modelDelay = root.__modelDelay;
  }
  var current = deepFreeze({
    generation: 0,
    record: null,
    status: "idle",
    track: null,
    flightFit: null,
    progress: 0,
  });
  var progressListeners = [];
  var MIN_POSITIONS = 3;

  function emitProgress(gen, value) {
    if (gen !== generation) return;
    var fns = progressListeners.slice();
    var index;
    for (index = 0; index < fns.length; index += 1) {
      try {
        fns[index](value, gen);
      } catch (err) {
        /* a listener must not stop the hand-off */
      }
    }
  }

  function later(fn) {
    if (root && typeof root.setTimeout === "function") root.setTimeout(fn, 0);
    else fn();
  }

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

  function defaultOpen(clip) {
    var Reader = root.FrameReader;
    if (!Reader || typeof Reader.open !== "function") {
      return Promise.reject(new Error("FrameReader is not available."));
    }
    return Reader.open(clip);
  }

  function publish(next) {
    current = deepFreeze(next);
    var fns = listeners.slice();
    var index;
    for (index = 0; index < fns.length; index += 1) {
      try {
        fns[index](current);
      } catch (err) {
        /* a listener must not stop the hand-off */
      }
    }
    if (current.status !== "tracking") {
      var pending = waiters.splice(0, waiters.length);
      for (index = 0; index < pending.length; index += 1) {
        pending[index](current);
      }
    }
  }

  function abandonedError() {
    var error = new Error("abandoned");
    error.abandoned = true;
    return error;
  }

  function toFractions(track, picture) {
    var points = [];
    var index;
    for (index = 0; index < track.points.length; index += 1) {
      var point = track.points[index];
      points.push({
        frame: point.frame,
        x: point.x / picture.width,
        y: point.y / picture.height,
      });
    }
    var out = {
      startFrame: track.startFrame,
      seed: { x: track.seed.x, y: track.seed.y },
      pictureSize: { width: picture.width, height: picture.height },
      points: points,
      lastFrame: track.lastFrame,
      stopReason: track.stopReason,
    };
    // Whether the tracker found a track that may lead the Flight Path fit
    // (enough points, rising from the mark, the ball's size and look).
    if (typeof track.leads === "boolean") out.leads = track.leads;
    return out;
  }

  function closeReader(reader) {
    if (reader && typeof reader.close === "function") {
      try {
        reader.close();
      } catch (err) {
        /* the editor still owns the Clip URL */
      }
    }
  }

  function fail(record, gen) {
    if (gen !== generation) return;
    publish({
      generation: gen,
      record: record,
      status: "failed",
      track: null,
      flightFit: null,
      progress: 100,
    });
    emitProgress(gen, 100);
  }

  function flightFitModel() {
    if (root && root.FlightFitModel) return root.FlightFitModel;
    if (typeof require === "function") return require("./flight-fit");
    throw new Error("FlightFitModel is not available.");
  }

  function emptyFractions(record) {
    var picture = record.Clip.pictureSize;
    var spot = record["Initial Ball Position"];
    var itFrame = record["Impact Timing"].frame;
    return {
      startFrame: itFrame,
      seed: { x: spot.x * picture.width, y: spot.y * picture.height },
      pictureSize: { width: picture.width, height: picture.height },
      points: [],
      lastFrame: itFrame,
      stopReason: "not-visible",
    };
  }

  function emitFlightFit(flightFit, gen) {
    var fns = fitListeners.slice();
    var index;
    for (index = 0; index < fns.length; index += 1) {
      if (gen !== generation) return;
      try {
        fns[index](flightFit, gen);
      } catch (err) {
        /* a listener must not stop the hand-off */
      }
    }
  }

  function hangRecord(tenths, estimated) {
    var divisor = gcd(tenths, 10);
    var hang = {};
    hang.seconds = tenths / 10;
    hang.exact = { numerator: tenths / divisor, denominator: 10 / divisor };
    hang.estimated = !!estimated;
    return hang;
  }

  function gcd(a, b) {
    while (b) {
      var next = a % b;
      a = b;
      b = next;
    }
    return a;
  }

  // The hand-off as fitted: with the Tracked Ball Positions the fit used,
  // and the Hang Time (the Customer's, or the estimate).
  function completed(record, fractions, hang) {
    var out = {};
    Object.keys(record).forEach(function (key) { out[key] = record[key]; });
    if (!Array.isArray(record["Tracked Ball Positions"])) {
      out["Tracked Ball Positions"] = fractions.points.map(function (point) {
        return { frame: point.frame, x: point.x, y: point.y, corrected: !!point.corrected };
      });
    }
    if (hang) out["Hang Time"] = hang;
    return deepFreeze(out);
  }

  function settleFit(record, gen, fractions) {
    if (gen !== generation) return;
    var flightFit;
    var done;
    try {
      var picture = record.Clip.pictureSize;
      var options = {
        ibp: record["Initial Ball Position"],
        ll: record["Landing Location"],
        itFrame: record["Impact Timing"].frame,
        frameRate: record.Clip.frameRate,
        frameCount: record.Clip.frameCount,
        pictureSize: { width: picture.width, height: picture.height },
        track: fractions,
      };
      var hangTime = record["Hang Time"];
      if (hangTime) {
        options.hang = hangTime.seconds;
        flightFit = flightFitModel().fit(options);
        done = completed(record, fractions, null);
      } else {
        var estimate = flightFitModel().estimateHang(options);
        flightFit = estimate.flightFit;
        done = completed(record, fractions, hangRecord(estimate.tenths, true));
      }
    } catch (err) {
      fail(record, gen);
      return;
    }
    if (gen !== generation) return;
    if (!flightFit || flightFit.failed || (flightFit.params && flightFit.params.failed)) {
      fail(record, gen);
      return;
    }
    publish({
      generation: gen,
      record: done,
      status: "fitted",
      track: fractions,
      flightFit: flightFit,
      progress: 100,
    });
    emitProgress(gen, 100);
    emitFlightFit(flightFit, gen);
  }


  function afterTrack(record, gen, fractions) {
    if (gen !== generation) return;
    // A track that cannot be used fails the flight. It is not replaced
    // by a path guessed from the marks.
    stage(record, gen, 70, function () {
      settleFit(record, gen, fractions);
    });
  }

  function model(record, gen) {
    if (modelDelay > 0) {
      setTimeout(function () {
        if (gen !== generation) return;
        runModel(record, gen);
      }, modelDelay);
      return;
    }
    runModel(record, gen);
  }

  function handedFractions(record) {
    var picture = record.Clip.pictureSize;
    var spot = record["Initial Ball Position"];
    var itFrame = record["Impact Timing"].frame;
    var list = record["Tracked Ball Positions"];
    var points = [];
    var index;
    for (index = 0; index < list.length; index += 1) {
      points.push({ frame: list[index].frame, x: list[index].x, y: list[index].y, corrected: !!list[index].corrected });
    }
    return {
      startFrame: itFrame,
      seed: { x: spot.x * picture.width, y: spot.y * picture.height },
      pictureSize: { width: picture.width, height: picture.height },
      points: points,
      lastFrame: points.length ? points[points.length - 1].frame : itFrame,
      stopReason: "customer",
    };
  }

  // Each stage is a real step of the work. A turn of the event loop
  // between them lets the page paint the number.
  function stage(record, gen, value, fn) {
    if (gen !== generation) return;
    publish({
      generation: gen,
      record: record,
      status: "tracking",
      track: null,
      flightFit: null,
      progress: value,
    });
    emitProgress(gen, value);
    later(function () {
      if (gen !== generation) return;
      fn();
    });
  }

  function runModel(record, gen) {
    if (Array.isArray(record["Tracked Ball Positions"]) && record["Tracked Ball Positions"].length >= MIN_POSITIONS) {
      stage(record, gen, 40, function () {
        afterTrack(record, gen, handedFractions(record));
      });
      return;
    }
    if (forceEmptyTrack) {
      stage(record, gen, 40, function () {
        afterTrack(record, gen, emptyFractions(record));
      });
      return;
    }
    var reader = null;
    var opened;
    try {
      opened = openReader(record.Clip);
    } catch (err) {
      fail(record, gen);
      return;
    }
    Promise.resolve(opened).then(function (openedReader) {
      reader = openedReader;
      if (gen !== generation) {
        closeReader(reader);
        reader = null;
        return null;
      }
      var picture = record.Clip.pictureSize;
      var spot = record["Initial Ball Position"];
      var Tracker = root.BallTracker;
      if (!Tracker && typeof require === "function") Tracker = require("./ball-tracker");
      var Fit = flightFitModel();
      var hangTime = record["Hang Time"];
      var itFrame = record["Impact Timing"].frame;
      // Without a Hang Time the track may run to the end of the Clip; it
      // still stops when the ball is no longer visible.
      var endFrame = hangTime
        ? Fit.landingFrame(itFrame, hangTime.seconds, record.Clip.frameRate, record.Clip.frameCount)
        : record.Clip.frameCount;
      var span = Math.max(1, Math.min(endFrame - itFrame, 120));
      return Tracker.track({
        seed: {
          x: spot.x * picture.width,
          y: spot.y * picture.height,
        },
        startFrame: itFrame,
        endFrame: endFrame,
        pictureSize: { width: picture.width, height: picture.height },
        read: function (frame) {
          if (gen !== generation) return Promise.reject(abandonedError());
          var share = Math.min(1, (frame - itFrame) / span);
          var value = 10 + Math.round(50 * share);
          if (value > current.progress && current.status === "tracking") {
            current = deepFreeze({
              generation: current.generation,
              record: current.record,
              status: current.status,
              track: null,
              flightFit: null,
              progress: value,
            });
            emitProgress(gen, value);
          }
          return reader.read(frame).then(function (image) {
            if (gen !== generation) throw abandonedError();
            return image;
          });
        },
      });
    }).then(function (track) {
      if (!track || gen !== generation) {
        closeReader(reader);
        reader = null;
        return;
      }
      closeReader(reader);
      reader = null;
      afterTrack(record, gen, toFractions(track, record.Clip.pictureSize));
    }).catch(function (err) {
      closeReader(reader);
      reader = null;
      if (gen !== generation || (err && err.abandoned)) return;
      fail(record, gen);
    });
  }

  function receive(record) {
    var frozen = deepFreeze(record);
    received.push(frozen);
    console.info("Flight Modeller received", frozen);
    generation += 1;
    var gen = generation;
    publish({
      generation: gen,
      record: frozen,
      status: "tracking",
      track: null,
      flightFit: null,
      progress: 10,
    });
    emitProgress(gen, 10);
    model(frozen, gen);
    return frozen;
  }

  function onChange(fn) {
    listeners.push(fn);
    return function unsubscribe() {
      var index = listeners.indexOf(fn);
      if (index >= 0) listeners.splice(index, 1);
    };
  }

  function onFlightFit(fn) {
    fitListeners.push(fn);
    return function unsubscribe() {
      var index = fitListeners.indexOf(fn);
      if (index >= 0) fitListeners.splice(index, 1);
    };
  }

  function onProgress(fn) {
    progressListeners.push(fn);
    return function unsubscribe() {
      var index = progressListeners.indexOf(fn);
      if (index >= 0) progressListeners.splice(index, 1);
    };
  }

  function whenSettled() {
    if (current.status !== "tracking") return Promise.resolve(current);
    return new Promise(function (resolve) {
      waiters.push(resolve);
    });
  }

  // Story 4 (PM, 5 Dec 2026, 3:45 PM ET): only the selected Clip is
  // decoded. Leaving a Clip while its ball is being tracked stops the
  // tracking (the frame reader closes); the work is done again on return.
  function abandon() {
    if (current.status !== "tracking") return;
    generation += 1;
    publish({
      generation: generation,
      record: null,
      status: "idle",
      track: null,
      flightFit: null,
      progress: 0,
    });
  }

  function configure(options) {
    if (options && typeof options.openReader === "function") {
      openReader = options.openReader;
    }
  }

  return {
    receive: receive,
    get received() {
      return received;
    },
    get current() {
      return current;
    },
    onChange: onChange,
    onFlightFit: onFlightFit,
    onProgress: onProgress,
    whenSettled: whenSettled,
    abandon: abandon,
    configure: configure,
  };
}));
