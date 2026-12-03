const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ClipIntake = require("../src/clip-intake");
const PlaybackCopy = require("../src/playback-copy");
const { ensureIntakeFixtures, ffprobeTiming, ffprobeDuration, clipPath } = require("./make-clips");

let timingReport = {};
let durationReport = {};

before(function () {
  ensureIntakeFixtures();
  fs.mkdirSync("proof/t02a", { recursive: true });
  fs.mkdirSync("proof/t02b", { recursive: true });
});

function gcdOf(left, right) {
  let a = left < 0n ? -left : left;
  let b = right < 0n ? -right : right;
  while (b !== 0n) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a;
}

function openReader(file) {
  const size = fs.statSync(file).size;
  const calls = [];
  const readRange = async function (offset, length) {
    calls.push({ offset: offset, length: length });
    const handle = await fs.promises.open(file, "r");
    try {
      const buffer = Buffer.alloc(length);
      const result = await handle.read(buffer, 0, length, offset);
      return new Uint8Array(buffer.buffer, buffer.byteOffset, result.bytesRead);
    } finally {
      await handle.close();
    }
  };
  return { size: size, calls: calls, readRange: readRange };
}

function mdatPayload(file) {
  const bytes = fs.readFileSync(file);
  let offset = 0;
  while (offset + 8 <= bytes.length) {
    const size32 = bytes.readUInt32BE(offset);
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    let header = 8;
    let size = size32;
    if (size32 === 1) {
      size = Number(bytes.readBigUInt64BE(offset + 8));
      header = 16;
    } else if (size32 === 0) {
      size = bytes.length - offset;
    }
    if (type === "mdat") return { start: offset + header, end: offset + size, fileSize: bytes.length };
    if (size < header) break;
    offset += size;
  }
  return null;
}

async function expectMatch(name) {
  const file = clipPath(name);
  const expected = ffprobeTiming(file);
  const reader = openReader(file);
  const timing = await ClipIntake.readTiming(reader.readRange, reader.size);
  assert.deepEqual(timing.frameCount, expected.frameCount);
  assert.deepEqual(timing.frameRate, expected.frameRate);
  const probedDuration = ffprobeDuration(file);
  assert.equal(Number.isFinite(probedDuration), true, name + " ffprobe duration");
  const gap = Math.abs(timing.duration.seconds - probedDuration);
  assert.equal(gap < 1e-6, true, name + " duration " + timing.duration.seconds + " vs " + probedDuration);
  const units = timing.durationUnits;
  const scale = BigInt(timing.timescale);
  assert.equal(typeof units, "bigint");
  assert.ok(units > 0n, name + " stts sum");
  const exactNum = BigInt(timing.duration.exact.numerator);
  const exactDen = BigInt(timing.duration.exact.denominator);
  assert.equal(gcdOf(exactNum, exactDen), 1n);
  assert.ok(Math.abs(timing.duration.seconds - Number(exactNum) / Number(exactDen)) < 1e-9);
  timingReport[name] = {
    parser: { frameCount: timing.frameCount, frameRate: timing.frameRate },
    ffprobe: expected,
  };
  durationReport[name] = {
    seconds: timing.duration.seconds,
    exact: timing.duration.exact,
    timescale: timing.timescale,
    durationUnits: units.toString(),
    sttsSeconds: Number(units) / timing.timescale,
    ffprobeSeconds: probedDuration,
  };
  return { timing: timing, reader: reader, expected: expected };
}

test("c1382.mp4 matches ffprobe", async function () {
  const result = await expectMatch("c1382.mp4");
  assert.equal(result.timing.frameCount, 1382);
  assert.deepEqual(result.timing.frameRate, { numerator: 120000, denominator: 1001 });
  const reduced = gcdOf(BigInt(1382 * 1001), 120000n);
  assert.equal(result.timing.durationUnits, BigInt(1382 * 1001));
  assert.equal(result.timing.timescale, 120000);
  assert.equal(result.timing.duration.exact.numerator, Number(BigInt(1382 * 1001) / reduced));
  assert.equal(result.timing.duration.exact.denominator, Number(120000n / reduced));
  assert.equal(result.timing.duration.seconds, (1382 * 1001) / 120000);
});

test("moov at end, audio track first, matches ffprobe", async function () {
  const result = await expectMatch("moov-end-audio-first.mp4");
  assert.equal(result.timing.frameCount, 240);
  assert.deepEqual(result.timing.frameRate, { numerator: 30000, denominator: 1001 });
  const payload = mdatPayload(clipPath("moov-end-audio-first.mp4"));
  assert.ok(payload, "mdat present");
  const moovAt = fs.readFileSync(clipPath("moov-end-audio-first.mp4")).indexOf("moov");
  assert.ok(moovAt > payload.start);
  let read = 0;
  for (const call of result.reader.calls) {
    const end = call.offset + call.length;
    const overlaps = call.offset < payload.end && end > payload.start;
    assert.equal(overlaps, false, "readRange entered mdat at " + call.offset);
    read += call.length;
  }
  assert.ok(read < payload.fileSize * 0.05, "read " + read + " of " + payload.fileSize);
});

test("variable frame rate uses the average", async function () {
  const result = await expectMatch("vfr.mp4");
  assert.equal(result.timing.frameCount, 360);
  assert.deepEqual(result.timing.frameRate, { numerator: 21600, denominator: 241 });
  assert.equal(result.timing.durationUnits, 482n);
  assert.equal(result.timing.timescale, 120);
  assert.equal(result.timing.duration.seconds, 4);
  assert.deepEqual(result.timing.duration.exact, { numerator: 4, denominator: 1 });
});

test("h264.mov matches ffprobe", async function () {
  const result = await expectMatch("h264.mov");
  assert.equal(result.timing.frameCount, 1382);
  assert.deepEqual(result.timing.frameRate, { numerator: 120000, denominator: 1001 });
});

test("portrait.mp4 matches ffprobe", async function () {
  const result = await expectMatch("portrait.mp4");
  assert.equal(result.timing.frameCount, 60);
  assert.deepEqual(result.timing.frameRate, { numerator: 60, denominator: 1 });
});

test("fragmented MP4 is not ready", async function () {
  const reader = openReader(clipPath("fragmented.mp4"));
  await assert.rejects(
    ClipIntake.readTiming(reader.readRange, reader.size),
    function (err) { return err.name === "ClipIntake" && /fragmented/.test(err.message); }
  );
  timingReport["fragmented.mp4"] = { error: "fragmented" };
});

test("text in an mp4 name is not ISO", async function () {
  const reader = openReader(clipPath("not-a-video.mp4"));
  await assert.rejects(
    ClipIntake.readTiming(reader.readRange, reader.size),
    /not ISO/
  );
  timingReport["not-a-video.mp4"] = { error: "not ISO" };
});

test("one frame is not ready", async function () {
  const reader = openReader(clipPath("one-frame.mp4"));
  await assert.rejects(
    ClipIntake.readTiming(reader.readRange, reader.size),
    /fewer than 2 frames/
  );
  timingReport["one-frame.mp4"] = { error: "fewer than 2 frames" };
});

test("WebM is not ISO", async function () {
  const reader = openReader(clipPath("c1382.webm"));
  await assert.rejects(
    ClipIntake.readTiming(reader.readRange, reader.size),
    /not ISO/
  );
  timingReport["c1382.webm"] = { error: "not ISO" };
});

test("a 64-bit largesize box header is parsed", async function () {
  function u32(value) {
    const buffer = Buffer.alloc(4);
    buffer.writeUInt32BE(value);
    return buffer;
  }
  function box(type, payload) {
    return Buffer.concat([u32(8 + payload.length), Buffer.from(type), payload]);
  }
  function mdhd(timescale) {
    const payload = Buffer.alloc(24);
    payload.writeUInt32BE(timescale, 12);
    payload.writeUInt32BE(200, 16);
    return box("mdhd", payload);
  }
  function hdlr(kind) {
    const payload = Buffer.alloc(25);
    payload.write(kind, 8, "ascii");
    return box("hdlr", payload);
  }
  function stts(count, delta) {
    const payload = Buffer.alloc(16);
    payload.writeUInt32BE(1, 4);
    payload.writeUInt32BE(count, 8);
    payload.writeUInt32BE(delta, 12);
    return box("stts", payload);
  }
  function trak(kind, timescale, count, delta) {
    const mdia = box("mdia", Buffer.concat([
      mdhd(timescale),
      hdlr(kind),
      box("minf", box("stbl", stts(count, delta))),
    ]));
    return box("trak", mdia);
  }
  const free = Buffer.alloc(24);
  free.writeUInt32BE(1, 0);
  free.write("free", 4, "ascii");
  free.writeBigUInt64BE(24n, 8);
  const moov = box("moov", Buffer.concat([
    trak("soun", 48000, 1000, 1024),
    trak("vide", 600, 10, 20),
  ]));
  const bytes = Buffer.concat([free, moov]);
  const timing = await ClipIntake.readTiming(async function (offset, length) {
    return new Uint8Array(bytes.subarray(offset, offset + length));
  }, bytes.length);
  assert.equal(timing.frameCount, 10);
  assert.deepEqual(timing.frameRate, { numerator: 30, denominator: 1 });
});

test("check outcome table", async function () {
  const good = openReader(clipPath("c1382.mp4"));
  const parsed = await ClipIntake.readTiming(good.readRange, good.size);
  assert.equal(ClipIntake.check({ parsed: parsed, plays: true, copy: null }).pass, true);
  const notPlayable = ClipIntake.check({ parsed: parsed, plays: false, copy: null });
  assert.equal(notPlayable.pass, false);
  assert.equal(notPlayable.reason, "not playable");
  let parseReason = "";
  try {
    const bad = openReader(clipPath("not-a-video.mp4"));
    await ClipIntake.readTiming(bad.readRange, bad.size);
  } catch (err) {
    parseReason = err.message;
  }
  const parseFail = ClipIntake.check({ parsed: null, plays: false, copy: null, reason: parseReason });
  assert.equal(parseFail.pass, false);
  assert.equal(parseFail.reason, "not ISO");
  assert.equal(ClipIntake.check({ parsed: parsed, plays: false, copy: new Blob(["copy"]) }).pass, true);
  assert.equal(ClipIntake.check({ parsed: null, plays: true, copy: new Blob(["copy"]) }).pass, false);
});

test("playback copy seam resolves null", async function () {
  assert.equal(await PlaybackCopy.make({ name: "clip.mp4" }, { frameCount: 2, frameRate: { numerator: 1, denominator: 1 } }), null);
});

test("intake sources do not reach out", function () {
  const banned = ["fetch(", "XMLHttpRequest", "localStorage", "indexedDB", "WebAssembly", "ffmpeg", "Token", "Credit", "Preview"];
  for (const name of ["src/clip-intake.js", "src/playback-copy.js"]) {
    const source = fs.readFileSync(path.join(process.cwd(), name), "utf8");
    for (const word of banned) {
      assert.equal(source.includes(word), false, name + " contains " + word);
    }
  }
});

after(function () {
  fs.mkdirSync("proof/t02a", { recursive: true });
  fs.writeFileSync("proof/t02a/timing.json", JSON.stringify(timingReport, null, 2) + "\n");
  fs.mkdirSync("proof/t02b", { recursive: true });
  fs.writeFileSync("proof/t02b/duration.json", JSON.stringify(durationReport, null, 2) + "\n");
});
