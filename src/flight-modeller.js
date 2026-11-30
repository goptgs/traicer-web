/*
 * Flight Modeller, until the next ticket. It only records what it receives.
 *
 * Usable from Node (require) and from a browser script tag
 * (global FlightModeller).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.FlightModeller = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var received = [];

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

  function receive(record) {
    var frozen = deepFreeze(record);
    received.push(frozen);
    console.info("Flight Modeller received", frozen);
    return frozen;
  }

  return {
    receive: receive,
    get received() {
      return received;
    },
  };
}));
