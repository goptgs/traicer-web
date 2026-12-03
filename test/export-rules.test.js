const { test } = require("node:test");
const assert = require("node:assert/strict");
const ExportRules = require("../src/export-rules");

function sample() {
  return {
    handOff: {
      "Initial Ball Position": { x: 0.2, y: 0.4 },
      "Impact Timing": { frame: 31 },
      "Landing Moment": { frame: 151 },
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

test("traicerKey changes with the four items, the Clip and the Style, not Hang Time", () => {
  const base = ExportRules.traicerKey(sample());
  function differs(edit) {
    const next = sample();
    edit(next);
    assert.notEqual(ExportRules.traicerKey(next), base);
  }
  differs((traicer) => { traicer.handOff["Initial Ball Position"].x += 0.01; });
  differs((traicer) => { traicer.handOff["Initial Ball Position"].y += 0.01; });
  differs((traicer) => { traicer.handOff["Impact Timing"].frame += 1; });
  differs((traicer) => { traicer.handOff["Landing Moment"].frame += 1; });
  differs((traicer) => { traicer.handOff["Landing Location"].x += 0.01; });
  differs((traicer) => { traicer.handOff["Landing Location"].y += 0.01; });
  differs((traicer) => { traicer.clip.src = "blob:clip-b"; });
  differs((traicer) => { traicer.clip.name = "Other CLIP.mp4"; });
  differs((traicer) => { traicer.style = { id: "other" }; });

  const hang = sample();
  hang.handOff["Hang Time"] = { seconds: 9.5, exact: { numerator: 19, denominator: 2 } };
  assert.equal(ExportRules.traicerKey(hang), base);
});

test("helper is absent, then one Token, then unchanged", () => {
  const traicer = sample();
  const key = ExportRules.traicerKey(traicer);
  const cases = [
    [{ traicer: null, lastExport: null }, null],
    [{ traicer: traicer, lastExport: null }, "Export uses 1 Token."],
    [{ traicer: traicer, lastExport: { key: "other" } }, "Export uses 1 Token."],
    [{ traicer: traicer, lastExport: { key: key } }, "Exported. Another copy of this Traicer, unchanged, does not use a Token."],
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
