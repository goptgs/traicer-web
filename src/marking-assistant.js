/*
 * Marking Assistant. Keeps the marks and the Hang Time for one Clip.
 *
 * Hang Time is the Flight Modeller's estimate (hangEstimated true) until
 * the Customer adjusts it on Watch. The field steps by 0.1 s, from 0.1 s
 * to 10 s. It is empty until the first estimate.
 *
 * Tracked Ball Positions are kept on the Clip too: one per frame after
 * Impact Timing, each found by tracking or set by the Customer (corrected).
 * A Customer-corrected position replaces whatever was on that frame.
 *
 * The flow step the Customer is on, and which steps are committed, are
 * kept with the Clip (clip.flow), not on the page, so a Clip that is left
 * keeps its place.
 *
 * Frame timing is an input. This module does not read a Clip file.
 * Frame 1 is the first frame and its time is 0.
 *   constant frame rate, frames per second as a rational
 *     { frameRate: { numerator: 120000, denominator: 1001 } }
 *     time of Frame f = (f - 1) * denominator / numerator seconds
 *   or the time of each frame, Frame 1 first, each a rational in seconds
 *     { frameTimes: [ { numerator: 0, denominator: 1 }, ... ] }
 *
 * Usable from Node (require) and from a browser script tag
 * (global MarkingAssistant).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MarkingAssistant = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var IMPACT_TIMING = "Impact Timing";
  var INITIAL_BALL_POSITION = "Initial Ball Position";
  var LANDING_LOCATION = "Landing Location";
  var HANG_MIN_TENTHS = 1;
  var HANG_MAX_TENTHS = 100;

  function isSafeInteger(value) {
    return typeof value === "number" && Number.isSafeInteger(value);
  }

  function assertPositiveInteger(value, label) {
    if (!isSafeInteger(value) || value <= 0) {
      throw new Error(label + " must be a positive integer.");
    }
  }

  function assertFrame(frame) {
    if (!isSafeInteger(frame) || frame < 1) {
      throw new Error("A Frame must be an integer starting at Frame 1.");
    }
  }

  function copyRational(rational, label, allowZeroNumerator) {
    if (!rational || typeof rational !== "object") {
      throw new Error(label + " must be a rational number.");
    }
    if (allowZeroNumerator) {
      if (!isSafeInteger(rational.numerator) || rational.numerator < 0) {
        throw new Error(label + " numerator must be zero or a positive integer.");
      }
    } else {
      assertPositiveInteger(rational.numerator, label + " numerator");
    }
    assertPositiveInteger(rational.denominator, label + " denominator");
    return {
      numerator: rational.numerator,
      denominator: rational.denominator,
    };
  }

  function normalizeTiming(frameTiming) {
    if (!frameTiming || typeof frameTiming !== "object") {
      throw new Error("A Clip needs its frame timing.");
    }
    if (frameTiming.frameRate && frameTiming.frameTimes) {
      throw new Error("Give a frame rate or frame times, not both.");
    }
    if (frameTiming.frameRate) {
      return {
        frameRate: copyRational(frameTiming.frameRate, "Frame rate"),
      };
    }
    if (!Array.isArray(frameTiming.frameTimes) || frameTiming.frameTimes.length < 1) {
      throw new Error("Frame times must list Frame 1 onward.");
    }
    var frameTimes = frameTiming.frameTimes.map(function (time, index) {
      return copyRational(time, "Frame " + (index + 1) + " time", true);
    });
    if (frameTimes[0].numerator !== 0) {
      throw new Error("Frame 1 is time 0.");
    }
    return { frameTimes: frameTimes };
  }

  function assertFrameOnClip(clip, frame) {
    assertFrame(frame);
    if (clip.frameTiming.frameTimes && frame > clip.frameTiming.frameTimes.length) {
      throw new Error("That Frame is not in this Clip's frame times.");
    }
  }

  /*
   * Round a positive rational (numerator / denominator) seconds to the
   * nearest tenth of a second. Halfway (.x5) rounds up.
   *
   * tenths = round(numerator * 10 / denominator).
   * Let q be the integer quotient and r the remainder.
   * r / denominator < 1/2  → keep q
   * r / denominator >= 1/2 → q + 1
   * which is r * 2 >= denominator. Equality is the exact .x5 case.
   *
   * 120 fps, 30-frame gap: 30/120 = 0.25, halfway between 0.2 and 0.3,
   * half-up gives 0.3. 6-frame gap: 6/120 = 0.05, half-up gives 0.1.
   */
  function roundHalfUpToTenths(numerator, denominator) {
    var scaled = numerator * 10n;
    var quotient = scaled / denominator;
    var remainder = scaled % denominator;
    if (remainder * 2n >= denominator) {
      return quotient + 1n;
    }
    return quotient;
  }

  function gcd(a, b) {
    var left = a < 0n ? -a : a;
    var right = b < 0n ? -b : b;
    while (right !== 0n) {
      var next = left % right;
      left = right;
      right = next;
    }
    return left;
  }

  function hangFromTenths(tenths) {
    var divisor = gcd(BigInt(tenths), 10n);
    var numerator = tenths / Number(divisor);
    var denominator = 10 / Number(divisor);
    return {
      seconds: tenths / 10,
      exact: {
        numerator: numerator,
        denominator: denominator,
      },
    };
  }

  function tenthsShown(hangTime) {
    if (hangTime === null || hangTime === undefined) {
      throw new Error("There is no Hang Time to show.");
    }
    return Number(roundHalfUpToTenths(
      BigInt(hangTime.exact.numerator),
      BigInt(hangTime.exact.denominator)
    ));
  }

  function createClip(frameTiming, video) {
    return {
      frameTiming: normalizeTiming(frameTiming),
      video: video === undefined ? null : video,
      marks: {
        "Impact Timing": null,
        "Initial Ball Position": null,
        "Landing Location": null,
      },
      hangTime: null,
      // True while Hang Time is the Flight Modeller's estimate, until the
      // Customer changes it.
      hangEstimated: false,
      trackedBallPositions: [],
      // How long the Traice stays after Landing Location before it fades
      // (Fade off after, seconds; PM 5 Dec 2026).
      fadeAfter: 1.0,
      // Tabs: 1 Ball at Impact, 2 Landing Spot, 3 Review & Adjust, 4 Export.
      // landingFrame: the frame on show when Landing Location was placed.
      flow: {
        step: 1,
        checked: [false, false, false, false],
        landingFrame: null,
        autoplay: false,
      },
    };
  }

  function assertPosition(value) {
    if (!value || typeof value.x !== "number" || typeof value.y !== "number"
      || !Number.isFinite(value.x) || !Number.isFinite(value.y)) {
      throw new Error("A Tracked Ball Position needs x and y.");
    }
  }

  // corrected: true when the Customer clicked the ball on that frame.
  function setTrackedBallPosition(clip, frame, value, corrected) {
    assertFrameOnClip(clip, frame);
    assertPosition(value);
    var impact = clip.marks[IMPACT_TIMING];
    if (impact && frame <= impact.frame) {
      throw new Error("A Tracked Ball Position is on a frame after Impact Timing.");
    }
    var list = clip.trackedBallPositions.filter(function (item) {
      return item.frame !== frame;
    });
    list.push({ frame: frame, x: value.x, y: value.y, corrected: !!corrected });
    list.sort(function (left, right) { return left.frame - right.frame; });
    clip.trackedBallPositions = list;
    return clip;
  }

  function clearTrackedBallPositions(clip) {
    clip.trackedBallPositions = [];
    return clip;
  }

  function trackedBallPositions(clip) {
    return clip.trackedBallPositions.slice();
  }

  function markImpactTiming(clip, frame) {
    assertFrameOnClip(clip, frame);
    clip.marks[IMPACT_TIMING] = { frame: frame };
    return clip;
  }

  function markInitialBallPosition(clip, value) {
    if (value === undefined) {
      throw new Error("Initial Ball Position needs a value.");
    }
    clip.marks[INITIAL_BALL_POSITION] = value;
    return clip;
  }

  function markLandingLocation(clip, value) {
    if (value === undefined) {
      throw new Error("Landing Location needs a value.");
    }
    clip.marks[LANDING_LOCATION] = value;
    return clip;
  }

  function clearImpactTiming(clip) {
    clip.marks[IMPACT_TIMING] = null;
    return clip;
  }

  function clearInitialBallPosition(clip) {
    clip.marks[INITIAL_BALL_POSITION] = null;
    return clip;
  }

  function clearLandingLocation(clip) {
    clip.marks[LANDING_LOCATION] = null;
    return clip;
  }

  // null clears it. A number is snapped to the nearest tenth and kept
  // inside 0.1 s to 10 s. Landing Location is not an input here.
  function setHangTime(clip, seconds) {
    if (seconds === null || seconds === undefined || seconds === "") {
      clip.hangTime = null;
      return clip;
    }
    var numeric = Number(seconds);
    if (!Number.isFinite(numeric)) {
      throw new Error("Hang Time must be a number of seconds.");
    }
    var tenths = Math.round(numeric * 10);
    if (tenths < HANG_MIN_TENTHS) tenths = HANG_MIN_TENTHS;
    if (tenths > HANG_MAX_TENTHS) tenths = HANG_MAX_TENTHS;
    clip.hangTime = hangFromTenths(tenths);
    return clip;
  }

  function clearHangTime(clip) {
    clip.hangTime = null;
    return clip;
  }

  return {
    createClip: createClip,
    markImpactTiming: markImpactTiming,
    markInitialBallPosition: markInitialBallPosition,
    markLandingLocation: markLandingLocation,
    clearImpactTiming: clearImpactTiming,
    clearInitialBallPosition: clearInitialBallPosition,
    clearLandingLocation: clearLandingLocation,
    setHangTime: setHangTime,
    clearHangTime: clearHangTime,
    tenthsShown: tenthsShown,
    setTrackedBallPosition: setTrackedBallPosition,
    clearTrackedBallPositions: clearTrackedBallPositions,
    trackedBallPositions: trackedBallPositions,
  };
}));
