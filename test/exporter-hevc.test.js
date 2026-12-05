// The decoder config the Export gives WebCodecs for an HEVC Clip (Jim's
// 4K 59.94 DJI Clips are HEVC Main, hvc1, trimmed with an edit list). This
// box cannot decode HEVC, so the config is checked, not the decode.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");

vm.runInThisContext(fs.readFileSync(path.join(__dirname, "../src/vendor/mp4box.all.min.js"), "utf8"));
const Exporter = require("../src/exporter");

// hvcC of a DJI 4K HEVC Clip (2026.09.26 Amelia Hole 2 Shot 2): Main,
// High tier, level 5.2, constraint byte B0.
const DJI_HVCC = "012160000000b000000000009cf000fcfdf8f800000f03200001001740010c01ffff216000000300b0000003000003009cac092100010027420101216000000300b0000003000003009ca001e02002207c4e5aee4c92ea6a02020205da1425220001000c4401c0e73c2241e0f07bd842";

test("HEVC codec string from a DJI hvcC: upper-case constraint bytes, compatibility bits reversed", () => {
  const bytes = Uint8Array.from(Buffer.from(DJI_HVCC, "hex"));
  assert.equal(Exporter.hevcCodecString("hvc1", bytes), "hvc1.1.6.H156.B0");
  assert.equal(Exporter.hevcCodecString("hev1", bytes), "hev1.1.6.H156.B0");
});

function haveX265() {
  try {
    return /libx265/.test(execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" }));
  } catch (err) {
    return false;
  }
}

test("a trimmed 4K 59.94 HEVC (hvc1) Clip: codec string, hvcC bytes as in the file, presented frames", { skip: !haveX265() && "no libx265" }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hevc-"));
  const full = path.join(dir, "full.mp4");
  const clip = path.join(dir, "clip.mp4");
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", "testsrc2=s=3840x2160:r=60000/1001", "-frames:v", "40",
    "-c:v", "libx265", "-preset", "ultrafast", "-x265-params", "keyint=20:log-level=error",
    "-tag:v", "hvc1", "-movflags", "+faststart", full]);
  // Trimmed between key frames, as Photos and DJI trims are: an edit list.
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-ss", "0.1", "-i", full,
    "-c", "copy", "-movflags", "+faststart", clip]);
  const bytes = fs.readFileSync(clip);
  const info = Exporter.inspect(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  const config = info.decoderConfig;
  assert.match(config.codec, /^hvc1\.1\.6\.L\d+(\.[0-9A-F]{1,2})*$/);
  assert.equal(config.codedWidth, 3840);
  assert.equal(config.codedHeight, 2160);
  // The description is the hvcC payload exactly as the file has it.
  const at = bytes.indexOf(Buffer.from("hvcC"));
  const size = bytes.readUInt32BE(at - 4);
  assert.deepEqual(Buffer.from(config.description), bytes.subarray(at + 4, at - 4 + size));
  // The frames the Export makes are the frames the Clip presents.
  const presented = Number(execFileSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0",
    "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", clip], { encoding: "utf8" }).trim());
  assert.equal(info.frames, presented);
  fs.rmSync(dir, { recursive: true, force: true });
});
