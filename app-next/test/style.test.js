const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const TraiceStyle = require("../src/style");

const expected = {
  id: "default",
  reference: { width: 768, height: 432 },
  lineCap: "round",
  lineJoin: "round",
  markers: false,
  gradient: { impact: "#FF4A1C", apex: "#FFD21F", landing: "#FFA826" },
  taper: { near: 4.2, far: 1.1 },
  glow: { widthFactor: 2.6, opacity: 0.42, blur: 2.6 },
  core: { opacity: 1.0 },
};

function frozenDeep(value, trail) {
  assert.equal(Object.isFrozen(value), true, trail);
  if (value === null || typeof value !== "object") return;
  var names = Object.getOwnPropertyNames(value);
  var index;
  for (index = 0; index < names.length; index += 1) {
    var key = names[index];
    var child = value[key];
    if (child !== null && typeof child === "object") frozenDeep(child, trail + "." + key);
  }
}

test("DEFAULT is the one default Style and it is deep-frozen", () => {
  assert.deepEqual(TraiceStyle.DEFAULT, expected);
  frozenDeep(TraiceStyle.DEFAULT, "DEFAULT");
  assert.throws(function () {
    "use strict";
    TraiceStyle.DEFAULT.id = "other";
  }, TypeError);
  assert.throws(function () {
    "use strict";
    TraiceStyle.DEFAULT.reference.width = 1;
  }, TypeError);
  assert.throws(function () {
    "use strict";
    TraiceStyle.DEFAULT.taper.near = 1;
  }, TypeError);
  assert.equal(TraiceStyle.DEFAULT.id, "default");
  assert.equal(TraiceStyle.DEFAULT.taper.near, 4.2);
});

test("scaleFor is the shorter drawn side over 432", () => {
  assert.equal(TraiceStyle.scaleFor(768, 432), 1);
  assert.equal(TraiceStyle.scaleFor(1920, 1080), 2.5);
  assert.equal(TraiceStyle.scaleFor(3840, 2160), 5);
  assert.equal(TraiceStyle.scaleFor(1080, 1920), 2.5);
  const portraitWindow = TraiceStyle.scaleFor(768, 1365.33);
  assert.ok(Math.abs(portraitWindow - 1.7778) <= 1e-3, portraitWindow);
});

test("the source has no Tracer, Look or Credit, and no document at top level", () => {
  const source = fs.readFileSync(path.join(__dirname, "../src/style.js"), "utf8");
  assert.equal(source.includes("Tracer"), false);
  assert.equal(source.includes("Look"), false);
  assert.equal(source.includes("Credit"), false);
  const top = source.split(/function\s+/)[0];
  assert.equal(/\bdocument\b/.test(top), false);
  assert.equal(/\bdocument\b/.test(source), false);
});

test("H6b: warm gradient red-orange to yellow at the apex, perspective taper, no markers", () => {
  const S = TraiceStyle;
  assert.equal(S.DEFAULT.markers, false);
  assert.equal(S.colourAt(0), "#FF4A1C");
  assert.equal(S.colourAt(1), "#FFD21F");
  assert.equal(S.colourAt(2), "#FFA826");
  const mid = parseInt(S.colourAt(0.5).slice(3, 5), 16);
  assert.ok(mid > 0x4A && mid < 0xD2, "green rises toward yellow");
  assert.equal(S.widthAt(1, 1), 4.2);
  assert.ok(Math.abs(S.widthAt(0, 1) - 1.1) < 1e-9);
  assert.ok(S.widthAt(0.5, 2) > S.widthAt(0.2, 2));
});
