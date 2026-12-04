/*
 * Marking Assistant hand-off. Pure functions. No DOM.
 *
 * Usable from Node (require) and from a browser script tag
 * (global MarkingHandOff).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MarkingHandOff = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var WINDOW_W = 768;
  var WINDOW_H = 432;

  function pictureFraction(windowFraction, pictureSize) {
    var width = pictureSize.width;
    var height = pictureSize.height;
    var scale = Math.max(WINDOW_W / width, WINDOW_H / height);
    var drawnWidth = width * scale;
    var drawnHeight = height * scale;
    var offsetX = (WINDOW_W - drawnWidth) / 2;
    var offsetY = (WINDOW_H - drawnHeight) / 2;
    return {
      x: (windowFraction.x * WINDOW_W - offsetX) / drawnWidth,
      y: (windowFraction.y * WINDOW_H - offsetY) / drawnHeight,
    };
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

  function sameValue(left, right) {
    if (left === right) return true;
    if (left === null || right === null) return false;
    if (typeof left !== "object" || typeof right !== "object") return false;
    var leftNames = Object.keys(left);
    var rightNames = Object.keys(right);
    if (leftNames.length !== rightNames.length) return false;
    var index;
    for (index = 0; index < leftNames.length; index += 1) {
      var key = leftNames[index];
      if (!Object.prototype.hasOwnProperty.call(right, key)) return false;
      if (!sameValue(left[key], right[key])) return false;
    }
    return true;
  }

  function sameRecord(left, right) {
    if (left === null || right === null) return left === right;
    return sameValue(left, right);
  }

  var MIN_POSITIONS = 3;

  // Ready with Initial Ball Position, Impact Timing and Landing Location
  // (PM, 4 Dec 2026, 8:24 AM ET). Hang Time goes when it is on the Clip,
  // marked estimated when it is the Flight Modeller's estimate. Tracked
  // Ball Positions go when there are at least three; otherwise the Flight
  // Modeller tracks the ball. There is no Landing Moment.
  function handOffRecord(clip, clipRef) {
    if (!clip || !clip.marks || !clipRef || !clipRef.pictureSize) return null;
    var initial = clip.marks["Initial Ball Position"];
    var impact = clip.marks["Impact Timing"];
    var location = clip.marks["Landing Location"];
    if (!initial || !impact || !location) return null;
    var positions = (clip.trackedBallPositions || []).filter(function (item) {
      return item && item.frame > impact.frame;
    });
    var record = {};
    record["Initial Ball Position"] = pictureFraction(initial, clipRef.pictureSize);
    record["Impact Timing"] = { frame: impact.frame };
    if (positions.length >= MIN_POSITIONS) record["Tracked Ball Positions"] = positions.map(function (item) {
      var at = pictureFraction(item, clipRef.pictureSize);
      return { frame: item.frame, x: at.x, y: at.y, corrected: !!item.corrected };
    }).sort(function (left, right) { return left.frame - right.frame; });
    record["Landing Location"] = pictureFraction(location, clipRef.pictureSize);
    if (clip.hangTime) {
      var hang = {};
      hang.seconds = clip.hangTime.seconds;
      hang.exact = {
        numerator: clip.hangTime.exact.numerator,
        denominator: clip.hangTime.exact.denominator,
      };
      hang.estimated = !!clip.hangEstimated;
      record["Hang Time"] = hang;
    }
    record.Clip = {
      src: clipRef.src,
      frameRate: {
        numerator: clipRef.frameRate.numerator,
        denominator: clipRef.frameRate.denominator,
      },
      frameCount: clipRef.frameCount,
      pictureSize: {
        width: clipRef.pictureSize.width,
        height: clipRef.pictureSize.height,
      },
    };
    return deepFreeze(record);
  }

  return {
    MIN_POSITIONS: MIN_POSITIONS,
    pictureFraction: pictureFraction,
    handOffRecord: handOffRecord,
    sameRecord: sameRecord,
    deepFreeze: deepFreeze,
  };
}));
