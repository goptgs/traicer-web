/*
 * Test Clips are generated here and are not committed.
 */
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(process.cwd(), "test-clips");

function ffmpeg(args) {
  execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error"].concat(args), { stdio: "inherit" });
}

function ensureDir() {
  fs.mkdirSync(dir, { recursive: true });
}

function clipPath(name) {
  return path.join(dir, name);
}

function probeCsv(file, entries) {
  return execFileSync("ffprobe", [
    "-v", "error",
    "-select_streams", "v:0",
    "-show_entries", entries,
    "-of", "csv=p=0",
    file,
  ], { encoding: "utf8" }).trim();
}

function countedProbe(file) {
  return execFileSync("ffprobe", [
    "-v", "error",
    "-count_frames",
    "-select_streams", "v:0",
    "-show_entries", "stream=nb_read_frames,r_frame_rate",
    "-of", "csv=p=0",
    file,
  ], { encoding: "utf8" }).trim();
}

const BURNED = "format=yuv420p,geq=lum='if(lt(Y,640),lum(X,Y),if(lt(X,768),255*mod(floor((N+1)/pow(2,floor(X/64))),2),16))':cb='if(lt(Y,640),cb(X,Y),128)':cr='if(lt(Y,640),cr(X,Y),128)',drawtext=text='%{eif\\:n+1\\:d}':fontsize=160:fontcolor=white:box=1:boxcolor=black@0.8:x=40:y=40";

function ensureC1382() {
  ensureDir();
  const out = clipPath("c1382.mp4");
  let probe = "";
  if (fs.existsSync(out)) {
    try {
      probe = countedProbe(out);
    } catch (err) {
      probe = "";
    }
  }
  if (probe !== "120000/1001,1382") {
    ffmpeg([
      "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=120000/1001",
      "-vf", BURNED,
      "-frames:v", "1382", "-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p",
      "-g", "12", "-keyint_min", "12", "-sc_threshold", "0", "-an", "-write_tmcd", "0",
      "-movflags", "+faststart", out,
    ]);
    probe = countedProbe(out);
  }
  if (probe !== "120000/1001,1382") throw new Error("Synthetic Clip probe was " + probe);
  return out;
}

function ffprobeDuration(file) {
  return Number(probeCsv(file, "stream=duration"));
}

function ffprobeTiming(file) {
  const json = execFileSync("ffprobe", [
    "-v", "error",
    "-select_streams", "v:0",
    "-show_entries", "stream=avg_frame_rate,nb_frames",
    "-of", "json",
    file,
  ], { encoding: "utf8" });
  const stream = JSON.parse(json).streams[0];
  const parts = String(stream.avg_frame_rate).split("/");
  const numerator = Number(parts[0]);
  const denominator = parts.length > 1 ? Number(parts[1]) : 1;
  return {
    frameCount: Number(stream.nb_frames),
    frameRate: { numerator: numerator, denominator: denominator },
  };
}

function ensureFile(name, build) {
  const out = clipPath(name);
  if (!fs.existsSync(out) || fs.statSync(out).size < 32) build(out);
  return out;
}

function ensureIntakeFixtures() {
  ensureDir();
  const c1382 = ensureC1382();
  ensureFile("moov-end-audio-first.mp4", function (out) {
    ffmpeg([
      "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30000/1001",
      "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
      "-t", "8.008",
      "-map", "1:a", "-map", "0:v",
      "-frames:v", "240",
      "-c:v", "libx264", "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      out,
    ]);
  });
  ensureFile("vfr.mp4", function (out) {
    ffmpeg([
      "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=120",
      "-frames:v", "360",
      "-vf", "setpts='if(lt(N,120),N/60,2+(N-120)/120)/TB'",
      "-fps_mode", "passthrough",
      "-video_track_timescale", "120",
      "-c:v", "libx264", "-pix_fmt", "yuv420p",
      out,
    ]);
  });
  ensureFile("h264.mov", function (out) {
    ffmpeg(["-i", c1382, "-c", "copy", out]);
  });
  ensureFile("portrait.mp4", function (out) {
    ffmpeg([
      "-f", "lavfi", "-i", "testsrc2=size=720x1280:rate=60",
      "-frames:v", "60",
      "-c:v", "libx264", "-pix_fmt", "yuv420p",
      out,
    ]);
  });
  ensureFile("fragmented.mp4", function (out) {
    ffmpeg(["-i", c1382, "-c", "copy", "-movflags", "frag_keyframe+empty_moov", out]);
  });
  ensureFile("not-a-video.mp4", function (out) {
    fs.writeFileSync(out, Buffer.alloc(4096, "not a video\n"));
  });
  ensureFile("one-frame.mp4", function (out) {
    ffmpeg([
      "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=30",
      "-frames:v", "1",
      "-c:v", "libx264", "-pix_fmt", "yuv420p",
      out,
    ]);
  });
  ensureFile("c1382.webm", function (out) {
    ffmpeg([
      "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=30",
      "-frames:v", "30",
      "-c:v", "libvpx-vp9", "-an",
      out,
    ]);
  });
  let hevc = false;
  const hevcPath = clipPath("hevc10.mp4");
  if (!fs.existsSync(hevcPath) || fs.statSync(hevcPath).size < 32) {
    try {
      ffmpeg([
        "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=30",
        "-frames:v", "120",
        "-c:v", "libx265", "-pix_fmt", "yuv420p10le", "-tag:v", "hvc1",
        hevcPath,
      ]);
      hevc = true;
    } catch (err) {
      hevc = false;
    }
  } else {
    hevc = true;
  }
  return { hevc: hevc, dir: dir };
}

module.exports = {
  ensureC1382: ensureC1382,
  ensureIntakeFixtures: ensureIntakeFixtures,
  ffprobeTiming: ffprobeTiming,
  ffprobeDuration: ffprobeDuration,
  clipPath: clipPath,
};
