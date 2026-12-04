/*
 * Cashier. Pure. No DOM.
 *
 * A Token is collected only at an Export, for that Traicer.
 * The balance lives in memory for this page load. Nothing is stored.
 *
 * create(start) begins at start. collect() takes one Token off.
 * It throws when the balance is already 0.
 *
 * Usable from Node (require) and from a browser script tag
 * (global Cashier).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.Cashier = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function create(start) {
    var balance = start;
    var listeners = [];

    function emit() {
      var fns = listeners.slice();
      var index;
      for (index = 0; index < fns.length; index += 1) {
        try {
          fns[index](balance);
        } catch (err) {
          /* a listener must not stop the collection */
        }
      }
    }

    function collect() {
      if (!(balance >= 1)) throw new Error("No Token.");
      balance -= 1;
      emit();
      return balance;
    }

    function onChange(fn) {
      listeners.push(fn);
      return function unsubscribe() {
        var index = listeners.indexOf(fn);
        if (index >= 0) listeners.splice(index, 1);
      };
    }

    return {
      balance: function () { return balance; },
      collect: collect,
      onChange: onChange,
    };
  }

  return {
    create: create,
  };
}));
