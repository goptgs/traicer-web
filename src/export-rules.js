/*
 * Export rules. Pure. No DOM.
 *
 * Export is an action on the Traicer, not a second work object.
 * Unchanged means the same hand-off items and the same Clip and Style
 * as the last Export. Hang Time is not one of those items.
 *
 * The filename is the Clip name before " CLIP.mp4" (or the whole name
 * before ".mp4") then " TrAIcer vN.mp4", N from 1. A Clip whose name
 * ends in another suffix, such as .mov, uses the part before the last dot.
 *
 * Usable from Node (require) and from a browser script tag
 * (global ExportRules).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ExportRules = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var USES_TOKEN = "Export uses 1 Token.";
  var UNCHANGED = "Exported. Another copy of this Traicer, unchanged, does not use a Token.";
  var CLIP_SUFFIX = " CLIP.mp4";

  function traicerKey(traicer) {
    var handOff = traicer.handOff;
    var initial = handOff["Initial Ball Position"];
    var impact = handOff["Impact Timing"];
    var landing = handOff["Landing Moment"];
    var location = handOff["Landing Location"];
    return JSON.stringify([
      initial.x,
      initial.y,
      impact.frame,
      landing.frame,
      location.x,
      location.y,
      traicer.clip.src,
      traicer.clip.name,
      traicer.style.id,
    ]);
  }

  function stemOf(clipName) {
    var name = String(clipName);
    if (name.slice(-CLIP_SUFFIX.length) === CLIP_SUFFIX) {
      return name.slice(0, -CLIP_SUFFIX.length);
    }
    if (name.length >= 4 && name.slice(-4).toLowerCase() === ".mp4") {
      return name.slice(0, -4);
    }
    var dot = name.lastIndexOf(".");
    if (dot > 0) return name.slice(0, dot);
    return name;
  }

  function filename(clipName, n) {
    return stemOf(clipName) + " TrAIcer v" + n + ".mp4";
  }

  function helper(state) {
    var traicer = state && state.traicer;
    var lastExport = state && state.lastExport;
    if (!traicer) return null;
    if (lastExport && lastExport.key === traicerKey(traicer)) return UNCHANGED;
    return USES_TOKEN;
  }

  function balanceText(n) {
    if (n === 1) return "1 Token";
    return n + " Tokens";
  }

  return {
    USES_TOKEN: USES_TOKEN,
    UNCHANGED: UNCHANGED,
    traicerKey: traicerKey,
    filename: filename,
    helper: helper,
    balanceText: balanceText,
  };
}));
