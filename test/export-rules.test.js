const { test } = require("node:test");
const assert = require("node:assert/strict");
const ExportRules = require("../src/export-rules");

function sample() {
  return {
    handOff: {
      "Initial Ball Position": { x: 0.2, y: 0.4 },
      "Impact Timing": { frame: 31 },
      "Landing Location": { x: 0.55, y: 0.3 },
      "Hang Time": { seconds: 2, exact: { numerator: 2, denominator: 1 } },
    },
    clip: { src: "blob:clip-a", name: "Shot CLIP.mp4" },
    style: { id: "default" },
  };
}

test("filename keeps the Clip name and adds TrAIcer vN", () => {
  assert.equal(
    ExportRules.filename("2026.09.26 Amelia Hole 1 Shot 1 CLIP.mp4", 1),
    "2026.09.26 Amelia Hole 1 Shot 1 TrAIcer v1.mp4"
  );
  assert.equal(ExportRules.filename("x.MP4", 1), "x TrAIcer v1.mp4");
  assert.equal(ExportRules.filename("clip.mov", 1), "clip TrAIcer v1.mp4");
  assert.equal(ExportRules.filename("a.b.mp4", 1), "a.b TrAIcer v1.mp4");
  assert.equal(
    ExportRules.filename("2026.09.26 Test Hole 1 Shot 1 CLIP.mp4", 1),
    "2026.09.26 Test Hole 1 Shot 1 TrAIcer v1.mp4"
  );
});

test("traicerKey changes with the marks, Hang Time, the Clip and the Style", () => {
  const base = ExportRules.traicerKey(sample());
  function differs(edit) {
    const next = sample();
    edit(next);
    assert.notEqual(ExportRules.traicerKey(next), base);
  }
  differs((traicer) => { traicer.handOff["Initial Ball Position"].x += 0.01; });
  differs((traicer) => { traicer.handOff["Initial Ball Position"].y += 0.01; });
  differs((traicer) => { traicer.handOff["Impact Timing"].frame += 1; });
  differs((traicer) => { traicer.handOff["Landing Location"].x += 0.01; });
  differs((traicer) => { traicer.handOff["Landing Location"].y += 0.01; });
  differs((traicer) => { traicer.clip.src = "blob:clip-b"; });
  differs((traicer) => { traicer.clip.name = "Other CLIP.mp4"; });
  differs((traicer) => { traicer.style = { id: "other" }; });
  // Fade off after (PM, 5 Dec 2026) is part of the Traicer.
  differs((traicer) => { traicer.fadeAfter = 2.5; });

  const hang = sample();
  hang.handOff["Hang Time"] = { seconds: 2.4, exact: { numerator: 12, denominator: 5 } };
  assert.notEqual(ExportRules.traicerKey(hang), base);
});

test("helper is absent, then one Token, then unchanged", () => {
  const traicer = sample();
  const key = ExportRules.traicerKey(traicer);
  const cases = [
    [{ traicer: null, lastExport: null }, null],
    [{ traicer: traicer, lastExport: null }, "Uses 1 Token"],
    [{ traicer: traicer, lastExport: { key: "other" } }, "Uses 1 Token"],
    [{ traicer: traicer, lastExport: { key: key } }, "Unchanged: uses no Token"],
  ];
  cases.forEach((row) => {
    assert.equal(ExportRules.helper(row[0]), row[1]);
  });
});

test("balance text is Tokens, and Token when there is one", () => {
  assert.equal(ExportRules.balanceText(10), "10 Tokens");
  assert.equal(ExportRules.balanceText(9), "9 Tokens");
  assert.equal(ExportRules.balanceText(1), "1 Token");
  assert.equal(ExportRules.balanceText(0), "0 Tokens");
});

test("availability for every traicer, balance and last Export", () => {
  const traicer = sample();
  const key = ExportRules.traicerKey(traicer);
  const traicers = [
    ["no traicer", null],
    ["traicer", traicer],
  ];
  const balances = [0, 1, 10];
  const lasts = [
    ["no lastExport", null],
    ["lastExport equal", { key: key, n: 1, filename: "Shot TrAIcer v1.mp4" }],
    ["lastExport different", { key: key + "-other", n: 1, filename: "Shot TrAIcer v2.mp4" }],
  ];
  const seen = [];
  traicers.forEach((traicerRow) => {
    balances.forEach((balance) => {
      lasts.forEach((lastRow) => {
        const got = ExportRules.availability({
          traicer: traicerRow[1],
          balance: balance,
          lastExport: lastRow[1],
        });
        let want;
        if (traicerRow[0] === "no traicer") {
          want = { available: false, collects: false, reason: "no-traicer" };
        } else if (lastRow[0] === "lastExport equal") {
          want = { available: true, collects: false, reason: null };
        } else if (balance >= 1) {
          want = { available: true, collects: true, reason: null };
        } else {
          want = { available: false, collects: true, reason: "no-token" };
        }
        assert.deepEqual(got, want, traicerRow[0] + " balance " + balance + " " + lastRow[0]);
        seen.push(traicerRow[0] + "/" + balance + "/" + lastRow[0]);
      });
    });
  });
  assert.equal(seen.length, 18);
});

test("n increments only on a paid Export, a copy keeps n, and the v1 marks after v2 collect n 3", () => {
  const v1 = sample();
  const key1 = ExportRules.traicerKey(v1);
  let decision = ExportRules.availability({ traicer: v1, balance: 10, lastExport: null });
  assert.equal(decision.collects, true);
  assert.equal(ExportRules.versionFor(null, decision.collects), 1);
  let last = {
    key: key1,
    n: ExportRules.versionFor(null, true),
    filename: ExportRules.filename(v1.clip.name, 1),
  };

  decision = ExportRules.availability({ traicer: v1, balance: 9, lastExport: last });
  assert.equal(decision.available, true);
  assert.equal(decision.collects, false);
  assert.equal(ExportRules.versionFor(last, decision.collects), 1);
  assert.equal(ExportRules.helper({ traicer: v1, lastExport: last }), ExportRules.UNCHANGED);

  const moved = sample();
  moved.handOff["Landing Location"] = { x: 0.8, y: 0.42 };
  const key2 = ExportRules.traicerKey(moved);
  assert.notEqual(key2, key1);
  decision = ExportRules.availability({ traicer: moved, balance: 9, lastExport: last });
  assert.equal(decision.collects, true);
  assert.equal(ExportRules.versionFor(last, decision.collects), 2);
  assert.equal(ExportRules.helper({ traicer: moved, lastExport: last }), ExportRules.USES_TOKEN);
  last = {
    key: key2,
    n: 2,
    filename: ExportRules.filename(moved.clip.name, 2),
  };
  decision = ExportRules.availability({ traicer: moved, balance: 8, lastExport: last });
  assert.equal(decision.collects, false);
  assert.equal(ExportRules.versionFor(last, decision.collects), 2);

  decision = ExportRules.availability({ traicer: v1, balance: 8, lastExport: last });
  assert.equal(decision.collects, true);
  assert.equal(decision.available, true);
  assert.equal(ExportRules.versionFor(last, decision.collects), 3);
  assert.equal(ExportRules.helper({ traicer: v1, lastExport: last }), ExportRules.USES_TOKEN);
  assert.equal(ExportRules.filename(v1.clip.name, 3), "Shot TrAIcer v3.mp4");
});

test("a free copy is available at 0, 1 and 10 when the key is equal", () => {
  const traicer = sample();
  const lastExport = {
    key: ExportRules.traicerKey(traicer),
    n: 1,
    filename: "Shot TrAIcer v1.mp4",
  };
  [0, 1, 10].forEach((balance) => {
    const got = ExportRules.availability({ traicer, balance, lastExport });
    assert.equal(got.available, true, "balance " + balance);
    assert.equal(got.collects, false, "balance " + balance);
  });
});

test("reason text is the OPEN 7 and OPEN 8 lines", () => {
  assert.equal(
    ExportRules.reasonText("no-traicer"),
    "This Clip has no Traicer yet, so it cannot be Exported."
  );
  assert.equal(
    ExportRules.reasonText("no-token"),
    "You have no Token, so this Traicer cannot be Exported."
  );
  assert.equal(ExportRules.reasonText(null), null);
});

// PM, 4 Dec 2026: fixing the track before the first Export is free (the
// first Export uses its one Token, no more). After an Export, a changed
// Traicer, including a corrected track, uses 1 Token to Export again.
test("Token rule: a fixed track before the first Export, then a changed track after it", () => {
  function withTrack(corrected) {
    const traicer = sample();
    traicer.handOff["Tracked Ball Positions"] = [
      { frame: 32, x: 0.21, y: 0.39, corrected: false },
      { frame: 33, x: 0.22, y: 0.38, corrected: corrected },
      { frame: 34, x: 0.23, y: 0.37, corrected: false },
    ];
    if (corrected) traicer.handOff["Tracked Ball Positions"][1].y = 0.375;
    return traicer;
  }
  // Fixing before any Export: still the first Export, version 1, 1 Token.
  const fixedFirst = ExportRules.availability({ traicer: withTrack(true), balance: 10, lastExport: null });
  assert.deepEqual(fixedFirst, { available: true, collects: true, reason: null });
  assert.equal(ExportRules.versionFor(null, fixedFirst.collects), 1);
  // Exported as tracked; a copy of it is free.
  const lastExport = { key: ExportRules.traicerKey(withTrack(false)), n: 1 };
  assert.equal(ExportRules.availability({ traicer: withTrack(false), balance: 9, lastExport }).collects, false);
  // The track is corrected after that Export: 1 Token, version 2.
  const changed = ExportRules.availability({ traicer: withTrack(true), balance: 9, lastExport });
  assert.deepEqual(changed, { available: true, collects: true, reason: null });
  assert.equal(ExportRules.versionFor(lastExport, changed.collects), 2);
  // At 0 Tokens the changed Traicer cannot be Exported.
  assert.equal(ExportRules.availability({ traicer: withTrack(true), balance: 0, lastExport }).reason, "no-token");
});

// 08:52 Token report (PM, 5 Dec 2026): the line after a save says what
// that Export used, from the same decision that collected (or did not).
test("outcome after a save follows the decision the Export ran with", () => {
  const traicer = sample();
  const first = ExportRules.availability({ traicer, balance: 10, lastExport: null });
  assert.equal(first.collects, true);
  assert.equal(ExportRules.outcomeText(first.collects), "Exported. 1 Token used.");
  const last = { key: ExportRules.traicerKey(traicer), n: 1 };
  const again = ExportRules.availability({ traicer, balance: 9, lastExport: last });
  assert.equal(again.collects, false);
  assert.equal(ExportRules.outcomeText(again.collects), "Exported an unchanged copy. No Token used.");
  const changed = sample();
  changed.handOff["Landing Location"].x += 0.01;
  const third = ExportRules.availability({ traicer: changed, balance: 9, lastExport: last });
  assert.equal(third.collects, true);
  assert.equal(ExportRules.outcomeText(third.collects), "Exported. 1 Token used.");
});
