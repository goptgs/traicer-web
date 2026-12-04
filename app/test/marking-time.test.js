const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const MarkingTime = require("../src/marking-time");

function createVisible() {
  return MarkingTime.createRecord({ visible: true, inFront: true });
}

test("createRecord is not started, and Marking Time before any mark is 0", () => {
  const record = createVisible();
  assert.equal(record.started, false);
  assert.equal(record.visible, true);
  assert.equal(record.inFront, true);
  assert.equal(record.total, 0);
  assert.equal(record.since, null);
  assert.equal(MarkingTime.isCounting(record), false);
  assert.equal(MarkingTime.milliseconds(record, 999), 0);
});

test("before the first mark, hiding and showing never starts Marking Time", () => {
  const record = createVisible();
  MarkingTime.noteConditions(record, { visible: false, inFront: true }, 100);
  MarkingTime.noteConditions(record, { visible: true, inFront: true }, 500);
  MarkingTime.noteConditions(record, { visible: false, inFront: true }, 900);
  assert.equal(record.started, false);
  assert.equal(MarkingTime.isCounting(record), false);
  assert.equal(record.total, 0);
  assert.equal(record.since, null);
  assert.equal(MarkingTime.milliseconds(record, 2000), 0);
});

test("noteFirstMark while visible counts, and a second noteFirstMark changes nothing", () => {
  const record = createVisible();
  MarkingTime.noteFirstMark(record, 1000);
  assert.equal(record.started, true);
  assert.equal(MarkingTime.isCounting(record), true);
  assert.equal(MarkingTime.milliseconds(record, 1600), 600);
  MarkingTime.noteFirstMark(record, 1500);
  assert.equal(record.since, 1000);
  assert.equal(record.total, 0);
  assert.equal(MarkingTime.milliseconds(record, 1600), 600);
});

test("a hidden stretch is left out of Marking Time", () => {
  const record = createVisible();
  MarkingTime.noteFirstMark(record, 1000);
  MarkingTime.noteConditions(record, { visible: false, inFront: true }, 2000);
  assert.equal(MarkingTime.isCounting(record), false);
  MarkingTime.noteConditions(record, { visible: true, inFront: true }, 5000);
  assert.equal(MarkingTime.milliseconds(record, 5250), 1250);
});

test("two hidden events in a row and two visible events in a row neither double-count nor lose time", () => {
  const record = createVisible();
  MarkingTime.noteFirstMark(record, 1000);
  MarkingTime.noteConditions(record, { visible: false, inFront: true }, 1800);
  MarkingTime.noteConditions(record, { visible: false, inFront: true }, 2500);
  assert.equal(MarkingTime.milliseconds(record, 2500), 800);
  assert.equal(MarkingTime.isCounting(record), false);
  MarkingTime.noteConditions(record, { visible: true, inFront: true }, 3000);
  MarkingTime.noteConditions(record, { visible: true, inFront: true }, 3600);
  assert.equal(record.total, 1400);
  assert.equal(record.since, 3600);
  // Visible stretches are 1000–1800 and 3000–4000. The hidden gap is absent.
  assert.equal(MarkingTime.milliseconds(record, 4000), 1800);
});

test("the first mark while hidden starts Marking Time and does not count until the page is visible", () => {
  const record = MarkingTime.createRecord({ visible: false, inFront: true });
  MarkingTime.noteFirstMark(record, 1000);
  assert.equal(record.started, true);
  assert.equal(MarkingTime.isCounting(record), false);
  assert.equal(MarkingTime.milliseconds(record, 2500), 0);
  MarkingTime.noteConditions(record, { visible: true, inFront: true }, 3000);
  assert.equal(MarkingTime.isCounting(record), true);
  assert.equal(MarkingTime.milliseconds(record, 3400), 400);
});

test("time while the Clip is not in front is not counted", () => {
  const record = createVisible();
  MarkingTime.noteFirstMark(record, 0);
  MarkingTime.noteConditions(record, { visible: true, inFront: false }, 2000);
  MarkingTime.noteConditions(record, { visible: true, inFront: true }, 4000);
  assert.equal(MarkingTime.milliseconds(record, 4000), 2000);
  assert.equal(MarkingTime.milliseconds(record, 4500), 2500);
});

test("noteFirstRender settles the open stretch, and later notes stay at that value", () => {
  const record = createVisible();
  MarkingTime.noteFirstMark(record, 1000);
  MarkingTime.noteFirstRender(record, 4000);
  assert.equal(MarkingTime.milliseconds(record, 4000), 3000);
  assert.equal(MarkingTime.isCounting(record), false);
  assert.equal(record.ended, true);
  assert.equal(record.since, null);
  assert.equal(record.total, 3000);

  MarkingTime.noteConditions(record, { visible: false, inFront: true }, 5000);
  MarkingTime.noteConditions(record, { visible: true, inFront: true }, 7000);
  MarkingTime.noteFirstMark(record, 8000);
  MarkingTime.noteFirstRender(record, 9000);
  assert.equal(MarkingTime.milliseconds(record, 9000), 3000);
  assert.equal(MarkingTime.milliseconds(record, 12000), 3000);
  assert.equal(MarkingTime.isCounting(record), false);
  assert.equal(record.total, 3000);
  assert.equal(record.since, null);
});

test("a hidden stretch before the first Render is excluded", () => {
  const record = createVisible();
  MarkingTime.noteFirstMark(record, 1000);
  MarkingTime.noteConditions(record, { visible: false, inFront: true }, 2000);
  MarkingTime.noteConditions(record, { visible: true, inFront: true }, 5000);
  MarkingTime.noteFirstRender(record, 6000);
  assert.equal(MarkingTime.milliseconds(record, 6000), 2000);
  assert.equal(MarkingTime.milliseconds(record, 8000), 2000);
  assert.equal(MarkingTime.isCounting(record), false);
});

test("noteFirstRender before a start leaves the record unchanged", () => {
  const record = createVisible();
  const before = {
    started: record.started,
    ended: record.ended,
    visible: record.visible,
    inFront: record.inFront,
    since: record.since,
    total: record.total,
  };
  MarkingTime.noteFirstRender(record, 4000);
  assert.deepEqual(record, before);
  assert.equal(MarkingTime.milliseconds(record, 9000), 0);
  assert.equal(MarkingTime.isCounting(record), false);
  MarkingTime.noteFirstMark(record, 5000);
  assert.equal(MarkingTime.isCounting(record), true);
  assert.equal(MarkingTime.milliseconds(record, 5800), 800);
});

test("a clock reading earlier than since counts as 0 and never makes a negative total", () => {
  const record = createVisible();
  MarkingTime.noteFirstMark(record, 5000);
  assert.equal(MarkingTime.milliseconds(record, 4000), 0);
  MarkingTime.noteConditions(record, { visible: false, inFront: true }, 4500);
  assert.equal(record.total, 0);
  assert.equal(record.since, null);
  assert.equal(MarkingTime.milliseconds(record, 1000), 0);
});

test("the Marking Time module names none of the forbidden mechanisms", () => {
  const source = fs.readFileSync(path.join(__dirname, "../src/marking-time.js"), "utf8");
  assert.match(source, /E 208/);
  assert.match(source, /T 394–398/);
  assert.match(source, /F 305/);
  assert.match(source, /Not shown to the Customer\. Ends at the first Render in T-09b\./);
  for (const word of [
    "setInterval",
    "setTimeout",
    "requestAnimationFrame",
    "performance",
    "localStorage",
    "sessionStorage",
    "indexedDB",
    "cookie",
    "fetch",
    "XMLHttpRequest",
    "document",
    "console",
    "Token",
    "Credit",
    "Preview",
    "Vault",
  ]) {
    assert.equal(source.includes(word), false, word);
  }
});
