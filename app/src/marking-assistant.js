/*
 * Marking Assistant. Works out Hang Time for one Clip.
 *
 * Hang Time is kept unrounded. Only the number shown is rounded to the
 * nearest 0.1 s (PM, 30 Nov 2:50 PM ET). The spec says "nearest". A true
 * halfway value (.x5) goes up. That half-up rule is not written in the
 * spec; it is how the shown number treats .x5.
 *
 * The shown rounding is integer arithmetic on a rational, so a value that
 * is exactly halfway is not lost to floating-point error.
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
  var LANDING_MOMENT = "Landing Moment";
  var INITIAL_BALL_POSITION = "Initial Ball Position";
  var LANDING_LOCATION = "Landing Location";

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

  function timeDifference(frameTiming, impactFrame, landingFrame) {
    if (frameTiming.frameRate) {
      var delta = BigInt(landingFrame - impactFrame);
      return {
        numerator: delta * BigInt(frameTiming.frameRate.denominator),
        denominator: BigInt(frameTiming.frameRate.numerator),
      };
    }
    var landing = frameTiming.frameTimes[landingFrame - 1];
    var impact = frameTiming.frameTimes[impactFrame - 1];
    return {
      numerator: BigInt(landing.numerator) * BigInt(impact.denominator)
        - BigInt(impact.numerator) * BigInt(landing.denominator),
      denominator: BigInt(landing.denominator) * BigInt(impact.denominator),
    };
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

  /*
   * Both marks must be on the Clip, and the Landing Moment frame must fall
   * strictly later in time than the Impact Timing frame. Otherwise there
   * is no Hang Time. A positive gap is Hang Time even when the shown
   * number is 0.0 s.
   */
  function workOutHangTime(frameTiming, impactFrame, landingFrame) {
    var difference = timeDifference(frameTiming, impactFrame, landingFrame);
    if (difference.numerator <= 0n || difference.denominator <= 0n) {
      return null;
    }
    var divisor = gcd(difference.numerator, difference.denominator);
    var numerator = difference.numerator / divisor;
    var denominator = difference.denominator / divisor;
    var numeratorNumber = Number(numerator);
    var denominatorNumber = Number(denominator);
    if (!Number.isSafeInteger(numeratorNumber) || !Number.isSafeInteger(denominatorNumber)) {
      throw new Error("Hang Time is too large to keep exactly.");
    }
    return {
      seconds: numeratorNumber / denominatorNumber,
      exact: {
        numerator: numeratorNumber,
        denominator: denominatorNumber,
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

  function reviseHangTime(clip) {
    var impact = clip.marks[IMPACT_TIMING];
    var landing = clip.marks[LANDING_MOMENT];
    if (!impact || !landing) {
      clip.hangTime = null;
      return;
    }
    clip.hangTime = workOutHangTime(clip.frameTiming, impact.frame, landing.frame);
  }

  function createClip(frameTiming, video) {
    return {
      frameTiming: normalizeTiming(frameTiming),
      video: video === undefined ? null : video,
      marks: {
        "Impact Timing": null,
        "Landing Moment": null,
        "Initial Ball Position": null,
        "Landing Location": null,
      },
      hangTime: null,
    };
  }

  function markImpactTiming(clip, frame) {
    assertFrameOnClip(clip, frame);
    clip.marks[IMPACT_TIMING] = { frame: frame };
    reviseHangTime(clip);
    return clip;
  }

  function markLandingMoment(clip, frame) {
    assertFrameOnClip(clip, frame);
    clip.marks[LANDING_MOMENT] = { frame: frame };
    reviseHangTime(clip);
    return clip;
  }

  function markInitialBallPosition(clip, value) {
    if (value === undefined) {
      throw new Error("Initial Ball Position needs a value.");
    }
    clip.marks[INITIAL_BALL_POSITION] = value;
    reviseHangTime(clip);
    return clip;
  }

  function markLandingLocation(clip, value) {
    if (value === undefined) {
      throw new Error("Landing Location needs a value.");
    }
    clip.marks[LANDING_LOCATION] = value;
    reviseHangTime(clip);
    return clip;
  }

  function clearImpactTiming(clip) {
    clip.marks[IMPACT_TIMING] = null;
    reviseHangTime(clip);
    return clip;
  }

  function clearLandingMoment(clip) {
    clip.marks[LANDING_MOMENT] = null;
    reviseHangTime(clip);
    return clip;
  }

  function clearInitialBallPosition(clip) {
    clip.marks[INITIAL_BALL_POSITION] = null;
    reviseHangTime(clip);
    return clip;
  }

  function clearLandingLocation(clip) {
    clip.marks[LANDING_LOCATION] = null;
    reviseHangTime(clip);
    return clip;
  }

  return {
    createClip: createClip,
    markImpactTiming: markImpactTiming,
    markLandingMoment: markLandingMoment,
    markInitialBallPosition: markInitialBallPosition,
    markLandingLocation: markLandingLocation,
    clearImpactTiming: clearImpactTiming,
    clearLandingMoment: clearLandingMoment,
    clearInitialBallPosition: clearInitialBallPosition,
    clearLandingLocation: clearLandingLocation,
    workOutHangTime: workOutHangTime,
    tenthsShown: tenthsShown,
  };
}));
