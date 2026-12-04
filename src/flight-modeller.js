/*
 * Flight Modeller.
 *
 * receive keeps every complete hand-off, in memory, for this page.
 * It asks the ball track to follow the ball from the Customer's
 * Initial Ball Position and Impact Timing, then fits a real ball
 * flight from that track to the Landing Location at the Hang Time.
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
    return {
      startFrame: track.startFrame,
      seed: { x: track.seed.x, y: track.seed.y },
      pictureSize: { width: picture.width, height: picture.height },
      points: points,
      lastFrame: track.lastFrame,
      stopReason: track.stopReason,
    };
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
    });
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

  function settleFit(record, gen, fractions) {
    if (gen !== generation) return;
    var flightFit;
    try {
      var picture = record.Clip.pictureSize;
      var hangTime = record["Hang Time"];
      flightFit = flightFitModel().fit({
        ibp: record["Initial Ball Position"],
        ll: record["Landing Location"],
        itFrame: record["Impact Timing"].frame,
        hang: hangTime.seconds,
        frameRate: record.Clip.frameRate,
        frameCount: record.Clip.frameCount,
        pictureSize: { width: picture.width, height: picture.height },
        track: fractions,
      });
    } catch (err) {
      fail(record, gen);
      return;
    }
    if (gen !== generation) return;
    publish({
      generation: gen,
      record: record,
      status: "fitted",
      track: fractions,
      flightFit: flightFit,
    });
    emitFlightFit(flightFit, gen);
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

  function runModel(record, gen) {
    if (forceEmptyTrack) {
      settleFit(record, gen, emptyFractions(record));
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
      var endFrame = Fit.landingFrame(
        record["Impact Timing"].frame,
        hangTime.seconds,
        record.Clip.frameRate,
        record.Clip.frameCount
      );
      return Tracker.track({
        seed: {
          x: spot.x * picture.width,
          y: spot.y * picture.height,
        },
        startFrame: record["Impact Timing"].frame,
        endFrame: endFrame,
        pictureSize: { width: picture.width, height: picture.height },
        read: function (frame) {
          if (gen !== generation) return Promise.reject(abandonedError());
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
      settleFit(record, gen, toFractions(track, record.Clip.pictureSize));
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
    });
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

  function whenSettled() {
    if (current.status !== "tracking") return Promise.resolve(current);
    return new Promise(function (resolve) {
      waiters.push(resolve);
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
    whenSettled: whenSettled,
    configure: configure,
  };
}));
