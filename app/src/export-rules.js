/*
 * Export rules. Pure. No DOM.
 *
 * Export is an action on the Traicer, not a second work object.
 * Unchanged means the same hand-off items and the same Clip and Style
 * as the last Export. Hang Time is one of those items: a new Hang
 * Time is another iteration. So are the Tracked Ball Positions: a
 * corrected position is another iteration.
 *
 * The filename is the Clip name before " CLIP.mp4" (or the whole name
 * before ".mp4") then " TrAIcer vN.mp4", N from 1. A Clip whose name
 * ends in another suffix, such as .mov, uses the part before the last dot.
 *
 * availability is whether Export can run, and whether a Token would be
 * collected. No Traicer cannot be Exported. A Traicer unchanged since
 * the last Export can, and it collects nothing, at any balance including
 * 0. Any other Traicer collects one Token, and at 0 it cannot be Exported.
 * Unchanged is only the last Export. Marks that match an earlier Export
 * and not the last one are another iteration.
 *
 * versionFor is the N in the filename. A paid Export (collects) uses one
 * more than the last Export, or 1 when this page has not Exported. A copy
 * keeps the last N.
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

  // Under the Export button (PM, 5 Dec 2026): what the next Export uses.
  var USES_TOKEN = "Uses 1 Token";
  var UNCHANGED = "Unchanged: uses no Token";
  // In the panel, after a save: what that Export used. Both come from the
  // availability decision the Export ran with (outcomeText(collects)).
  var EXPORTED_PAID = "Exported. 1 Token used.";
  var EXPORTED_COPY = "Exported an unchanged copy. No Token used.";
  var NO_TRAICER = "This Clip has no Traicer yet, so it cannot be Exported.";
  var NO_TOKEN = "You have no Token, so this Traicer cannot be Exported.";
  var CLIP_SUFFIX = " CLIP.mp4";

  function traicerKey(traicer) {
    var handOff = traicer.handOff;
    var initial = handOff["Initial Ball Position"];
    var impact = handOff["Impact Timing"];
    var location = handOff["Landing Location"];
    var hang = handOff["Hang Time"];
    var positions = (handOff["Tracked Ball Positions"] || []).map(function (item) {
      return [item.frame, item.x, item.y, !!item.corrected];
    });
    var key = [
      initial.x,
      initial.y,
      impact.frame,
      location.x,
      location.y,
      hang.exact.numerator,
      hang.exact.denominator,
      traicer.clip.src,
      traicer.clip.name,
      traicer.style.id,
      positions,
    ];
    // Fade off after changes the Traicer (PM, 5 Dec 2026).
    if (typeof traicer.fadeAfter === "number") key.push(traicer.fadeAfter);
    return JSON.stringify(key);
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

  // Paid Export: n = lastExport ? lastExport.n + 1 : 1.
  // A copy keeps the last N.
  function versionFor(lastExport, collects) {
    if (collects) return lastExport ? lastExport.n + 1 : 1;
    return lastExport ? lastExport.n : 1;
  }

  function helper(state) {
    var traicer = state && state.traicer;
    var lastExport = state && state.lastExport;
    if (!traicer) return null;
    var vertical = !!(state && state.vertical);
    if (lastExport && lastExport.key === traicerKey(traicer)) {
      if (vertical && !lastExport.vertical) return "Uses 1 Token";
      return UNCHANGED;
    }
    if (vertical) return "Uses 2 Tokens";
    return USES_TOKEN;
  }

  function outcomeText(collected) {
    return collected ? EXPORTED_PAID : EXPORTED_COPY;
  }

  function balanceText(n) {
    if (n === 1) return "1 Token";
    return n + " Tokens";
  }

  // No Traicer first. Then an unchanged Traicer, which collects nothing.
  // Otherwise a Token would be collected, which needs a balance of at least 1.
  function availability(input) {
    var traicer = input && input.traicer;
    var balance = input && input.balance;
    var lastExport = input && input.lastExport;
    if (!traicer) {
      return { available: false, collects: false, reason: "no-traicer" };
    }
    if (lastExport && lastExport.key === traicerKey(traicer) && !(input.cost === 1 && input.verticalAdd)) {
      return { available: true, collects: false, reason: null };
    }
    var cost = typeof input.cost === "number" ? input.cost : 1;
    if (cost <= 0) {
      return { available: true, collects: false, reason: null };
    }
    if (balance >= cost) {
      return { available: true, collects: true, reason: null };
    }
    return { available: false, collects: true, reason: "no-token" };
  }

  function reasonText(reason) {
    if (reason === "no-traicer") return NO_TRAICER;
    if (reason === "no-token") return NO_TOKEN;
    return null;
  }

  return {
    USES_TOKEN: USES_TOKEN,
    UNCHANGED: UNCHANGED,
    EXPORTED_PAID: EXPORTED_PAID,
    EXPORTED_COPY: EXPORTED_COPY,
    outcomeText: outcomeText,
    NO_TRAICER: NO_TRAICER,
    NO_TOKEN: NO_TOKEN,
    traicerKey: traicerKey,
    filename: filename,
    versionFor: versionFor,
    helper: helper,
    balanceText: balanceText,
    availability: availability,
    reasonText: reasonText,
  };
}));
