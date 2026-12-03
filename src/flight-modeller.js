/*
 * Flight Modeller.
 *
 * receive keeps every complete hand-off, in memory, for this page.
 * It also asks the ball track to follow the ball from the Customer's
 * Initial Ball Position and Impact Timing. The track is the Flight
 * Modeller's own working data. It is not a mark, it is not shown, and
 * it does not change the Clip.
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
  var current = deepFreeze({
    generation: 0,
    record: null,
    status: "idle",
    track: null,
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
    });
  }

  function model(record, gen) {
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
      return Tracker.track({
        seed: {
          x: spot.x * picture.width,
          y: spot.y * picture.height,
        },
        startFrame: record["Impact Timing"].frame,
        endFrame: record["Landing Moment"].frame,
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
      publish({
        generation: gen,
        record: record,
        status: "tracked",
        track: toFractions(track, record.Clip.pictureSize),
      });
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
    whenSettled: whenSettled,
    configure: configure,
  };
}));
