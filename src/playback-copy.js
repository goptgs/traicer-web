/*
 * A playback copy is not made yet. Method waits on the PM (T-02a B1).
 *
 * make(file, timing) resolves null until a copy method is chosen.
 * The Clip of record is never this copy.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PlaybackCopy = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function make(file, timing) {
    return Promise.resolve(null);
  }

  return {
    make: make
  };
}));
