/*
 * Marking Time. The Customer's aggregate time on one Clip, from the first
 * mark placed on that Clip, whichever of the four it is.
 *
 * ENTITY.md §8 (E 208). TASKS.md T-09a (T 394–398). FLOWS.md (F 305).
 * Not shown to the Customer. Ends at the first Render in T-09b.
 *
 * The caller passes the clock reading. Counting is worked out on read.
 * This module does not tick. The record lasts for the session only.
 *
 * Usable from Node (require) and from a browser script tag
 * (global MarkingTime).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MarkingTime = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function createRecord(conditions) {
    return {
      started: false,
      visible: conditions.visible,
      inFront: conditions.inFront,
      since: null,
      total: 0,
    };
  }

  function noteFirstMark(record, now) {
    if (record.started) return;
    record.started = true;
    record.since = record.visible && record.inFront ? now : null;
  }

  function noteConditions(record, conditions, now) {
    if (record.since !== null) {
      record.total += Math.max(0, now - record.since);
      record.since = null;
    }
    record.visible = conditions.visible;
    record.inFront = conditions.inFront;
    if (record.started && record.visible && record.inFront) {
      record.since = now;
    }
  }

  function milliseconds(record, now) {
    var stretch = record.since === null ? 0 : Math.max(0, now - record.since);
    return record.total + stretch;
  }

  function isCounting(record) {
    return record.since !== null;
  }

  return {
    createRecord: createRecord,
    noteFirstMark: noteFirstMark,
    noteConditions: noteConditions,
    milliseconds: milliseconds,
    isCounting: isCounting,
  };
}));
