/*
 * Exporter. Browser. Makes one Traicer, frame by frame, and hands it to
 * the Customer as a download of the .mp4.
 *
 * Offline and frame-accurate (PM, 4 Dec 2026): the Clip's file is
 * demuxed (mp4box.js), every frame is decoded (WebCodecs VideoDecoder),
 * the Traice is drawn on it, and it is encoded (VideoEncoder, H.264) with
 * the source frame's own timestamp, so the Traicer keeps the Clip's frame
 * rate (60, 120, ...) and frame count, never dropping or repeating a
 * frame. The long side is at most MAX_LONG_SIDE, with no crop. The Clip's
 * sound is copied into the file untouched (mp4-muxer), in sync. Nothing
 * plays aloud. The Clip is only read.
 *
 * Only the frames the Clip presents are made: its edit list (B-frame
 * delay, or a trim made in Photos) decides where it starts and ends, as in
 * the editor's player. When WebCodecs cannot decode the Clip (an
 * unsupported codec, a decode error, a frame that never comes back), the
 * Export starts again reading each frame from a <video> element, so it
 * still has every frame.
 *
 * Nothing in the Export is paced by a timer or by animation frames: the
 * codecs' own callbacks and dequeue events drive it, so it carries on at
 * full speed when the tab or window is in the background (where the
 * browser slows timers to once a second and stops drawing). The <video>
 * fallback reads by seeks while the page is hidden.
 *
 * Rejections: "webcodecs-unsupported" when this browser has no WebCodecs,
 * "codec-unsupported" when neither way can read the Clip's video,
 * "clip-unreadable" when the file cannot be demuxed, "export-failed" for
 * any other failure (encoding, muxing).
 *
 * Usable from a browser script tag (global Exporter). Node can require
 * the same file; record() needs a browser.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.Exporter = api;
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  var MAX_LONG_SIDE = 1920;
  function toEven(value) {
    var rounded = Math.round(value);
    if (Math.abs(rounded) % 2 === 1) {
      var down = rounded - 1;
      var up = rounded + 1;
      rounded = Math.abs(value - down) <= Math.abs(value - up) ? down : up;
    }
    if (rounded < 2) rounded = 2;
    return rounded;
  }

  function scaledPicture(pictureSize) {
    var width = pictureSize.width;
    var height = pictureSize.height;
    var longSide = Math.max(width, height);
    var scale = longSide > MAX_LONG_SIDE ? MAX_LONG_SIDE / longSide : 1;
    return {
      width: toEven(width * scale),
      height: toEven(height * scale),
    };
  }

  function supported() {
    return !!(root.VideoDecoder && root.VideoEncoder && root.EncodedVideoChunk &&
      root.VideoFrame && root.MP4Box && root.Mp4Muxer && root.DataStream);
  }

  function readClip(src) {
    return root.fetch(src).then(function (response) {
      if (!response.ok) throw new Error("clip-unreadable");
      return response.arrayBuffer();
    });
  }

  // Every sample of the first video track and the first audio track.
  function demux(buffer) {
    var file = root.MP4Box.createFile();
    var info = null;
    var samples = {};
    var failed = null;
    file.onError = function (err) { failed = err || "clip-unreadable"; };
    file.onReady = function (ready) {
      info = ready;
      [ready.videoTracks[0], ready.audioTracks[0]].forEach(function (track) {
        if (!track) return;
        samples[track.id] = [];
        file.setExtractionOptions(track.id, null, { nbSamples: 1000000 });
      });
      file.start();
    };
    file.onSamples = function (id, user, list) {
      var index;
      for (index = 0; index < list.length; index += 1) samples[id].push(list[index]);
    };
    buffer.fileStart = 0;
    file.appendBuffer(buffer);
    file.flush();
    if (failed || !info || !info.videoTracks.length) throw new Error("clip-unreadable");
    var video = info.videoTracks[0];
    var audio = info.audioTracks[0] || null;
    return {
      file: file,
      buffer: buffer,
      timescale: info.timescale,
      video: video,
      videoSamples: samples[video.id],
      audio: audio,
      audioSamples: audio ? samples[audio.id] : [],
    };
  }

  function sampleEntry(file, track) {
    var trak = file.getTrackById(track.id);
    return trak.mdia.minf.stbl.stsd.entries[0];
  }

  // The codec configuration box (avcC, hvcC, vpcC, av1C), its payload
  // without the 8-byte header, as the file has it. (mp4box.js re-writes
  // hvcC with a reserved byte zeroed, so the bytes are taken from the file.)
  function videoDescription(media, track) {
    var entry = sampleEntry(media.file, track);
    var box = entry.avcC || entry.hvcC || entry.vpcC || entry.av1C;
    if (!box) return undefined;
    if (typeof box.start === "number" && box.size > box.hdr_size && media.buffer &&
      box.start + box.size <= media.buffer.byteLength) {
      return new Uint8Array(media.buffer.slice(box.start + box.hdr_size, box.start + box.size));
    }
    var stream = new root.DataStream(undefined, 0, root.DataStream.BIG_ENDIAN);
    box.write(stream);
    return new Uint8Array(stream.buffer, 8);
  }

  // The RFC 6381 codec string of an HEVC track, from its hvcC payload
  // (ISO/IEC 14496-15 E.3): fourcc.[space]profile.compat.tier+level.
  // constraint bytes. mp4box.js writes the constraint bytes in lower case;
  // browsers' examples (and Safari) use upper case, so it is built here.
  function hevcCodecString(fourcc, hvcC) {
    if (!hvcC || hvcC.length < 13) return null;
    var space = ["", "A", "B", "C"][hvcC[1] >> 6];
    var tier = (hvcC[1] >> 5) & 1 ? "H" : "L";
    var profile = hvcC[1] & 31;
    var compat = ((hvcC[2] << 24) | (hvcC[3] << 16) | (hvcC[4] << 8) | hvcC[5]) >>> 0;
    var reversed = 0;
    var bit;
    for (bit = 0; bit < 32; bit += 1) {
      reversed = ((reversed << 1) | ((compat >>> bit) & 1)) >>> 0;
    }
    var parts = [fourcc, space + profile, reversed.toString(16).toUpperCase(), tier + hvcC[12]];
    var constraints = Array.prototype.slice.call(hvcC, 6, 12);
    while (constraints.length && constraints[constraints.length - 1] === 0) constraints.pop();
    constraints.forEach(function (value) { parts.push(value.toString(16).toUpperCase()); });
    return parts.join(".");
  }

  // What VideoDecoder.configure gets for the Clip's video track.
  function decoderConfig(media, accel) {
    var video = media.video;
    var description = videoDescription(media, video);
    var codec = video.codec;
    if (/^(hvc1|hev1)\./.test(codec)) codec = hevcCodecString(codec.slice(0, 4), description) || codec;
    var config = {
      codec: codec,
      codedWidth: video.video ? video.video.width : video.track_width,
      codedHeight: video.video ? video.video.height : video.track_height,
      description: description,
    };
    if (accel) config.hardwareAcceleration = accel;
    return config;
  }

  // The decoder configs to ask for, in order: the hardware decoder first,
  // then whatever the browser has; the codec string as built from hvcC,
  // then as mp4box.js gives it, when they differ.
  function decoderCandidates(media) {
    var list = [];
    ACCELERATION.forEach(function (accel) {
      var config = decoderConfig(media, accel);
      list.push(config);
      if (media.video.codec !== config.codec) {
        list.push(Object.assign({}, config, { codec: media.video.codec }));
      }
    });
    return list;
  }

  function hexHead(bytes, count) {
    if (!bytes) return "none";
    var parts = [];
    var index;
    for (index = 0; index < Math.min(count, bytes.length); index += 1) parts.push((bytes[index] < 16 ? "0" : "") + bytes[index].toString(16));
    return bytes.length + " bytes " + parts.join("");
  }

  // AAC AudioSpecificConfig, from esds.
  function audioDescription(file, track) {
    var entry = sampleEntry(file, track);
    if (!entry.esds || !entry.esds.esd) return null;
    function find(desc, tag) {
      if (!desc) return null;
      if (desc.tag === tag) return desc;
      var list = desc.descs || [];
      var index;
      for (index = 0; index < list.length; index += 1) {
        var hit = find(list[index], tag);
        if (hit) return hit;
      }
      return null;
    }
    var dsi = find(entry.esds.esd, 5);
    return dsi && dsi.data ? new Uint8Array(dsi.data) : null;
  }

  // H.264 High first, at level 4.2 (the level for 1080p at 60 fps; 4.0
  // is only enough for 1080p30), then higher levels, then Main and
  // Baseline.
  var ENCODE_CODECS = ["avc1.64002A", "avc1.640033", "avc1.640034", "avc1.640028", "avc1.4D402A", "avc1.42E02A"];
  var ACCELERATION = ["prefer-hardware", "no-preference"];

  // accelerations: which to ask for, in order (default ACCELERATION).
  // hwEncoder "off" (the probe page's &hwencoder=off) makes prefer-hardware
  // unavailable, as on a Mac whose encoder is taken.
  function encoderConfig(picture, fps, tried, accelerations, hwEncoder) {
    var bitrate = Math.round(Math.min(40e6, Math.max(4e6, 0.12 * picture.width * picture.height * fps)));
    // Every codec on the hardware encoder before any in software.
    var options = [];
    (accelerations || ACCELERATION).forEach(function (accel) {
      if (accel === "prefer-hardware" && hwEncoder === "off") {
        if (tried) tried.push("prefer-hardware=off (probe)");
        return;
      }
      ENCODE_CODECS.forEach(function (codec) { options.push({ codec: codec, accel: accel }); });
    });
    var index = 0;
    function next() {
      if (index >= options.length) return Promise.reject("codec-unsupported");
      var config = {
        codec: options[index].codec,
        width: picture.width,
        height: picture.height,
        bitrate: bitrate,
        framerate: fps,
        hardwareAcceleration: options[index].accel,
        latencyMode: "quality",
        avc: { format: "avc" },
      };
      index += 1;
      return root.VideoEncoder.isConfigSupported(config).then(function (result) {
        var ok = !!(result && result.supported);
        if (tried) tried.push(config.codec + "/" + config.hardwareAcceleration + "=" + ok);
        return ok ? config : next();
      }, function (err) {
        if (tried) tried.push(config.codec + "/" + config.hardwareAcceleration + "=error " + (err && err.message ? err.message : err));
        return next();
      });
    }
    return next();
  }

  // The video's presented window, from its edit list: where presentation
  // starts in the track (B-frame delay, or a trim made in Photos) and how
  // long it lasts, both in microseconds. Frames outside it are decoded
  // (others refer to them) but are not part of the Clip as it plays.
  function editWindow(file, track, movieTimescale) {
    var trak = file.getTrackById(track.id);
    var list = trak && trak.edts && trak.edts.elst ? trak.edts.elst.entries : [];
    var index;
    for (index = 0; index < list.length; index += 1) {
      if (list[index].media_time >= 0) {
        return {
          start: list[index].media_time * 1e6 / trak.mdia.mdhd.timescale,
          length: list[index].segment_duration > 0 && movieTimescale
            ? list[index].segment_duration * 1e6 / movieTimescale
            : Infinity,
        };
      }
    }
    return { start: 0, length: Infinity };
  }

  // Every presented frame of the Clip in order: its sample's timestamp as
  // given to the decoder, its presentation time and duration. A frame is
  // presented when it starts inside the edit window, as a browser's
  // <video> and ffmpeg present it (one that starts just before is not).
  function timeline(media) {
    var edit = editWindow(media.file, media.video, media.timescale);
    var frames = [];
    media.videoSamples.forEach(function (sample) {
      var at = sample.cts * 1e6 / sample.timescale;
      var length = sample.duration * 1e6 / sample.timescale;
      var shown = at - edit.start;
      if (shown < -1 || shown >= edit.length - 1) return;
      frames.push({ key: Math.round(at), at: shown, duration: length });
    });
    frames.sort(function (a, b) { return a.at - b.at; });
    // Start the Traicer at 0: a first frame that begins just before the
    // edit start moves everything, the sound too, by the same amount.
    var shift = frames.length && frames[0].at < 0 ? -frames[0].at : 0;
    return { frames: frames, shift: shift };
  }

  var lastStats = null;
  function now() {
    return root.performance && root.performance.now ? root.performance.now() : Date.now();
  }
  function statsLine(stats) {
    var parts = Object.keys(stats.ms).map(function (key) { return key + " " + Math.round(stats.ms[key]) + " ms"; });
    return "Export stats: " + stats.path + (stats.fallbackReason ? " (after WebCodecs: " + stats.fallbackReason + ")" : "") +
      ", " + stats.codec + " -> " + stats.encoder + ", " + stats.frames + " frames" +
      (stats.failed ? ", FAILED " + stats.failed : "") + "; " + parts.join(", ") +
      "; decoder " + (stats.decoderUsed || "none") +
      "; decoder tried [" + stats.decoderTried.join(", ") + "]" +
      "; encoder tried [" + stats.encoderTried.join(", ") + "]" +
      "; description " + (stats.description || "none") +
      "; dequeue events " + stats.dequeueEvents +
      "; hidden " + Math.round(stats.hiddenMs) + " ms" +
      "; encoder switches [" + (stats.encoderSwitches || []).join(", ") + "]" +
      (stats.seekReads != null ? "; seek reads " + stats.seekReads + ", playback rate " + stats.playbackRate : "");
  }
  function logStats(stats) {
    stats.line = statsLine(stats);
    console.info(stats.line);
  }

  // Wakes the Export's loops. The decoder and encoder fire it from their
  // output callbacks and dequeue events; a message-channel tick (not a
  // timer, which a hidden tab slows to once a second) stands in where a
  // browser has no dequeue events. A slow timer only guards against a
  // codec that goes quiet.
  function makeSignal() {
    var waiters = [];
    var channel = typeof root.MessageChannel === "function" ? new root.MessageChannel() : null;
    if (channel) channel.port1.onmessage = fire;
    function fire() {
      var list = waiters;
      waiters = [];
      list.forEach(function (fn) { fn(); });
    }
    return {
      fire: fire,
      // tick: also wake on the next turn of the event loop.
      wait: function (tick) {
        return new Promise(function (resolve) {
          var guard = root.setTimeout(fire, 1000);
          waiters.push(function () {
            root.clearTimeout(guard);
            resolve();
          });
          if (tick) {
            if (channel) channel.port2.postMessage(0);
            else root.setTimeout(fire, 0);
          }
        });
      },
      close: function () {
        fire();
        if (channel) {
          channel.port1.onmessage = null;
          channel.port1.close();
          channel.port2.close();
        }
      },
    };
  }

  function hasDequeue(kind) {
    return !!(kind && kind.prototype && "ondequeue" in kind.prototype);
  }

  // Marks a failure of the WebCodecs decode, after which the Export starts
  // again reading the frames from a <video> element.
  function decodeFailure(detail) {
    return { decodeFailed: true, detail: detail };
  }

  /*
   * options.onProgress(percent), optional: 0 when the Export starts, then
   * the share of the Clip's frames done, as a whole percentage, then 100
   * when the file is ready to save.
   * options.decoder: "webcodecs" or "element" forces one way of reading
   * the frames (tests); by default WebCodecs, then the element when
   * WebCodecs cannot decode the Clip.
   * options.hwEncoder: "slow" holds each output of a non-software encoder
   * (ENCODER_SLOW_MS apart, about 2.5 fps), as a Mac's hardware encoder
   * is starved while the screen is recorded; "off" makes prefer-hardware
   * unavailable. For the probe page and tests only.
   *
   * Encoder throughput (PM, 5 Dec 2026): on WebCodecs, while the encoder
   * is not the software one, the rate of encoded frames over the last
   * ENCODER_WINDOW_MS of visible time is watched. Below half the Clip's
   * frame rate with frames waiting on the encoder, the Export changes to
   * the prefer-software encoder and goes on on WebCodecs; never the
   * element path for this. It starts again from frame 1: an MP4 has one
   * H.264 sample description (avcC), and the software encoder's (often
   * Constrained Baseline) is not the hardware one's, so frames from both
   * cannot share one valid stream. The switch, when, and the measured
   * rate are in the Export stats line.
   */
  var ENCODER_WINDOW_MS = 3000;
  var ENCODER_SLOW_MS = 400;

  function record(traicer, options) {
    options = options || {};
    var onProgress = typeof options.onProgress === "function" ? options.onProgress : null;
    var lastPercent = -1;
    function report(percent) {
      if (!onProgress) return;
      var whole = Math.max(0, Math.min(100, Math.floor(percent)));
      if (whole === lastPercent) return;
      lastPercent = whole;
      try {
        onProgress(whole);
      } catch (err) {
        /* progress must not stop the Export */
      }
    }
    if (!supported()) return Promise.reject("webcodecs-unsupported");

    var sourcePicture = scaledPicture(traicer.clip.pictureSize);
    var picture = sourcePicture;
    var verticalLayout = null;
    if (options.vertical) {
      var vHeight = toEven(Math.min(MAX_LONG_SIDE, Math.round(sourcePicture.width * 16 / 9)));
      var vWidth = toEven(Math.round(vHeight * 9 / 16));
      picture = { width: vWidth, height: vHeight };
      var drawW = vWidth;
      var drawH = Math.max(2, Math.round(sourcePicture.height * (drawW / sourcePicture.width)));
      verticalLayout = {
        dx: 0,
        dy: Math.round((vHeight - drawH) / 2),
        dw: drawW,
        dh: drawH,
      };
    }
    var rate = traicer.clip.frameRate;
    var fps = rate.numerator / rate.denominator;
    var media = null;
    var plan = null;
    // Where the time goes, in ms, for each stage; logged at the end and
    // kept on Exporter.lastStats.
    var started = now();
    var stats = {
      path: null, fallbackReason: null, codec: null, encoder: null, frames: 0, ms: {},
      decoderTried: [], encoderTried: [], decoderUsed: null, description: null,
      dequeueEvents: hasDequeue(root.VideoDecoder) && hasDequeue(root.VideoEncoder),
      hiddenMs: 0,
      encoderSwitches: [],
    };
    lastStats = stats;
    function lap(stage, since) {
      stats.ms[stage] = (stats.ms[stage] || 0) + (now() - since);
    }
    var signal = makeSignal();
    var doc = root.document;
    var hiddenSince = doc && doc.hidden ? now() : null;
    function onVisibility() {
      if (doc.hidden && hiddenSince === null) hiddenSince = now();
      if (!doc.hidden && hiddenSince !== null) {
        stats.hiddenMs += now() - hiddenSince;
        hiddenSince = null;
      }
      signal.fire();
    }
    if (doc && doc.addEventListener) doc.addEventListener("visibilitychange", onVisibility);
    // Time the page has been visible since the Export started.
    function visibleNow() {
      var hidden = stats.hiddenMs + (hiddenSince !== null ? now() - hiddenSince : 0);
      return now() - started - hidden;
    }
    function settle() {
      if (doc && doc.removeEventListener) doc.removeEventListener("visibilitychange", onVisibility);
      if (hiddenSince !== null) stats.hiddenMs += now() - hiddenSince;
      hiddenSince = null;
      signal.close();
    }

    report(0);
    var t = now();
    return readClip(traicer.clip.src).then(function (buffer) {
      lap("read", t);
      t = now();
      try {
        media = demux(buffer);
      } catch (err) {
        return Promise.reject("clip-unreadable");
      }
      plan = timeline(media);
      stats.codec = media.video.codec;
      stats.frames = plan.frames.length;
      lap("demux", t);
      if (!plan.frames.length) return Promise.reject("clip-unreadable");
      t = now();
      return encoderConfig(picture, fps, stats.encoderTried, null, options.hwEncoder);
    }).then(function (encodeConfig) {
      lap("encoderConfig", t);
      describeEncoder(encodeConfig);
      if (options.decoder === "element") return viaElement(encodeConfig);
      return viaWebCodecsSwitching(encodeConfig).then(null, function (reason) {
        if (!reason || !reason.decodeFailed || options.decoder === "webcodecs") {
          return Promise.reject(reason && reason.decodeFailed ? "codec-unsupported" : reason);
        }
        stats.fallbackReason = reason.detail;
        console.info("Export: WebCodecs could not decode this Clip (" + reason.detail + "); reading its frames from the video instead.");
        lastPercent = -1;
        report(0);
        return viaElement(encodeConfig);
      });
    }).then(function (blob) {
      stats.ms.total = now() - started;
      stats.bytes = blob.size;
      settle();
      logStats(stats);
      report(100);
      return blob;
    }, function (reason) {
      stats.ms.total = now() - started;
      stats.failed = String(reason && reason.message ? reason.message : reason);
      settle();
      logStats(stats);
      return Promise.reject(reason && reason.message ? reason.message : (reason || "export-failed"));
    });

    function describeEncoder(encodeConfig) {
      stats.encoder = encodeConfig.codec + " " + encodeConfig.width + "x" + encodeConfig.height +
        " " + encodeConfig.hardwareAcceleration + " " + encodeConfig.latencyMode + " " + Math.round(encodeConfig.bitrate / 1e5) / 10 + " Mbps";
    }

    // WebCodecs, and once the encoder is found too slow, WebCodecs again
    // with the software encoder (see record).
    function viaWebCodecsSwitching(encodeConfig, watch) {
      return viaWebCodecs(encodeConfig, watch !== false).then(null, function (reason) {
        if (!reason || !reason.encoderSlow) return Promise.reject(reason);
        var t0 = now();
        return encoderConfig(picture, fps, stats.encoderTried, ["prefer-software"], options.hwEncoder).then(function (soft) {
          lap("encoderConfig", t0);
          stats.encoderSwitches.push(reason.from + " -> " + soft.hardwareAcceleration + " " + soft.codec +
            " at " + (reason.atMs / 1000).toFixed(1) + " s (frame " + reason.frame + " of " + plan.frames.length +
            ", " + reason.fps.toFixed(1) + " fps, Clip " + fps.toFixed(2) + " fps), from frame 1");
          console.info("Export: the encoder gave " + reason.fps.toFixed(1) + " fps; changing to the software encoder.");
          describeEncoder(soft);
          lastPercent = -1;
          report(0);
          return viaWebCodecs(soft, false);
        }, function () {
          // No software encoder: go on with the same one, unwatched.
          stats.encoderSwitches.push(reason.from + " slow (" + reason.fps.toFixed(1) + " fps), no software encoder; kept");
          lastPercent = -1;
          report(0);
          return viaWebCodecs(encodeConfig, false);
        });
      });
    }

    // One output file: frames go in in order, the sound at the end.
    // watch: check the encoder's throughput (WebCodecs path only).
    function makeOutput(encodeConfig, watch) {
      var muxOptions = {
        target: new root.Mp4Muxer.ArrayBufferTarget(),
        video: { codec: "avc", width: picture.width, height: picture.height },
        fastStart: "in-memory",
        firstTimestampBehavior: "cross-track-offset",
      };
      if (Math.abs(fps - Math.round(fps)) < 1e-9) muxOptions.video.frameRate = Math.round(fps);
      var audio = media.audio;
      var audioMeta = null;
      if (audio && /^mp4a\.40/.test(audio.codec)) {
        var asc = audioDescription(media.file, audio);
        muxOptions.audio = {
          codec: "aac",
          numberOfChannels: audio.audio.channel_count,
          sampleRate: audio.audio.sample_rate,
        };
        audioMeta = {
          decoderConfig: {
            codec: audio.codec,
            numberOfChannels: audio.audio.channel_count,
            sampleRate: audio.audio.sample_rate,
            description: asc || undefined,
          },
        };
      } else if (audio) {
        console.info("Export: the Clip's sound is " + audio.codec + ", not AAC; the Traicer has no sound.");
        audio = null;
      }
      var muxer = new root.Mp4Muxer.Muxer(muxOptions);
      // The frame is drawn at output size straight from the decoded
      // VideoFrame (or the <video>) and handed to the encoder as a new
      // VideoFrame of the canvas: no pixel read-back (getImageData).
      var canvas;
      if (typeof root.OffscreenCanvas === "function") {
        canvas = new root.OffscreenCanvas(picture.width, picture.height);
      } else {
        canvas = root.document.createElement("canvas");
        canvas.width = picture.width;
        canvas.height = picture.height;
      }
      var ctx = canvas.getContext("2d", { alpha: false });
      var gop = Math.max(1, Math.round(fps * 2));
      var failure = null;
      var added = 0;
      var software = encodeConfig.hardwareAcceleration === "prefer-software";
      // &hwencoder=slow: outputs of a non-software encoder are held and
      // given on one every ENCODER_SLOW_MS, as a starved encoder would.
      var throttle = options.hwEncoder === "slow" && !software;
      var heldOut = [];
      var heldTimer = null;
      var outputTimes = [];
      var outputs = 0;
      var watchFrom = visibleNow();
      function deliver(chunk, meta) {
        if (failure) return;
        try { muxer.addVideoChunk(chunk, meta); } catch (err) { fail(err); }
        outputs += 1;
        if (watch && !software) outputTimes.push(visibleNow());
        signal.fire();
      }
      function releaseHeld() {
        heldTimer = null;
        var next = heldOut.shift();
        if (next) deliver(next[0], next[1]);
        if (heldOut.length) heldTimer = root.setTimeout(releaseHeld, ENCODER_SLOW_MS);
        else signal.fire();
      }
      var encoder = new root.VideoEncoder({
        output: function (chunk, meta) {
          if (!throttle) {
            deliver(chunk, meta);
            return;
          }
          heldOut.push([chunk, meta]);
          if (!heldTimer) heldTimer = root.setTimeout(releaseHeld, ENCODER_SLOW_MS);
        },
        error: fail,
      });
      function pending() {
        return encoder.encodeQueueSize + heldOut.length;
      }
      // Below half the Clip's rate over the last window of visible time,
      // with frames waiting on the encoder: too slow (see record).
      function checkThroughput() {
        if (!watch || software || failure) return;
        var at = visibleNow();
        if (at - watchFrom < ENCODER_WINDOW_MS) return;
        while (outputTimes.length && outputTimes[0] < at - ENCODER_WINDOW_MS) outputTimes.shift();
        var rate = outputTimes.length * 1000 / ENCODER_WINDOW_MS;
        if (rate < fps / 2 && pending() >= 2) {
          failure = { encoderSlow: true, fps: rate, atMs: now() - started, frame: outputs, from: encodeConfig.hardwareAcceleration };
          signal.fire();
        }
      }
      if (encoder.addEventListener) encoder.addEventListener("dequeue", signal.fire);
      function fail(err) {
        if (failure) return;
        failure = "export-failed";
        console.info("Export: encoding failed:", err && err.message ? err.message : err);
        signal.fire();
      }
      encoder.configure(encodeConfig);

      // Frame `index` (0-based) of the plan, drawn from `source`.
      function add(source, index) {
        if (failure) throw failure;
        var frame = plan.frames[index];
        var drawStart = now();
        if (verticalLayout) {
          ctx.fillStyle = "#000000";
          ctx.fillRect(0, 0, picture.width, picture.height);
          ctx.drawImage(source, verticalLayout.dx, verticalLayout.dy, verticalLayout.dw, verticalLayout.dh);
        } else {
          ctx.drawImage(source, 0, 0, picture.width, picture.height);
        }
        var points = root.Renderer.styledPoints(traicer.flightFit, index + 1, traicer.handOff);
        var mapped = [];
        var at;
        var mapW = verticalLayout ? verticalLayout.dw : picture.width;
        var mapH = verticalLayout ? verticalLayout.dh : picture.height;
        var mapX = verticalLayout ? verticalLayout.dx : 0;
        var mapY = verticalLayout ? verticalLayout.dy : 0;
        for (at = 0; at < points.length; at += 1) {
          mapped.push([mapX + points[at].x * mapW, mapY + points[at].y * mapH, points[at].warm, points[at].near]);
        }
        var alpha = root.Renderer.fadeOpacity ? root.Renderer.fadeOpacity(traicer.flightFit, index + 1, traicer.fadeAfter) : 1;
        root.TraiceStyle.strokeCanvas(ctx, mapped, root.TraiceStyle.scaleFor(mapW, mapH), alpha);
        lap("draw", drawStart);
        var encodeStart = now();
        var out = new root.VideoFrame(canvas, {
          timestamp: Math.round(frame.at + plan.shift),
          duration: Math.round(frame.duration),
        });
        try {
          encoder.encode(out, { keyFrame: added % gop === 0 });
        } finally {
          out.close();
        }
        lap("encodeCall", encodeStart);
        added += 1;
        report(Math.min(99, 100 * added / plan.frames.length));
      }

      function busy() {
        checkThroughput();
        return pending() >= 8;
      }

      // Resolves once the encoder can take another frame.
      function waitIdle() {
        if (failure || !busy()) return Promise.resolve();
        var waitStart = now();
        return signal.wait(!stats.dequeueEvents).then(function () {
          lap("waitEncoder", waitStart);
          return waitIdle();
        });
      }

      function finish() {
        var flushStart = now();
        return encoder.flush().then(function () {
          if (!heldOut.length && !heldTimer) return null;
          return new Promise(function (resolve) {
            (function drained() {
              if (!heldOut.length && !heldTimer) resolve();
              else signal.wait(false).then(drained);
            }());
          });
        }).then(function () {
          lap("encoderFlush", flushStart);
          var muxStart = now();
          if (failure) return Promise.reject(failure);
          if (added !== plan.frames.length) return Promise.reject("export-failed");
          if (audio) {
            var audioStart = editWindow(media.file, audio, media.timescale).start;
            media.audioSamples.forEach(function (sample) {
              var at = sample.cts * 1e6 / sample.timescale - audioStart;
              var length = sample.duration * 1e6 / sample.timescale;
              // A priming frame wholly before the edit start is not heard
              // in the Clip, so it is left out.
              if (at + length <= 0) return;
              muxer.addAudioChunkRaw(
                new Uint8Array(sample.data),
                sample.is_sync ? "key" : "delta",
                Math.max(0, at) + plan.shift,
                length,
                audioMeta
              );
              audioMeta = undefined;
            });
          }
          muxer.finalize();
          lap("audioAndFinalize", muxStart);
          close();
          return new root.Blob([muxer.target.buffer], { type: "video/mp4" });
        });
      }

      function close() {
        if (heldTimer) root.clearTimeout(heldTimer);
        heldTimer = null;
        heldOut = [];
        if (encoder.state !== "closed") {
          try { encoder.close(); } catch (err) { /* already closed */ }
        }
      }

      return {
        add: add,
        busy: busy,
        waitIdle: waitIdle,
        finish: finish,
        close: close,
        failed: function () { return failure; },
      };
    }

    // Every sample through VideoDecoder. Frames come back in whatever
    // order the decoder gives them; each is matched to its place in the
    // plan by timestamp and drawn in presentation order.
    //
    // Configs are asked for in order (hardware first) and every answer is
    // kept in the stats. A decode failure on one supported config tries
    // the next before the Export falls back to the <video> element.
    function viaWebCodecs(encodeConfig, watch) {
      var video = media.video;
      var candidates = decoderCandidates(media);
      var supportedConfigs = [];
      stats.path = "webcodecs";
      stats.description = hexHead(candidates[0].description, 24);
      var configStart = now();

      function ask(index) {
        if (index >= candidates.length) return Promise.resolve();
        var config = candidates[index];
        var label = config.codec + " " + config.codedWidth + "x" + config.codedHeight + "/" + config.hardwareAcceleration;
        return root.VideoDecoder.isConfigSupported(config).then(function (result) {
          var ok = !!(result && result.supported);
          stats.decoderTried.push(label + "=" + ok);
          // One config for each acceleration is enough.
          if (ok && !supportedConfigs.some(function (c) { return c.hardwareAcceleration === config.hardwareAcceleration; })) {
            supportedConfigs.push(config);
          }
        }, function (err) {
          stats.decoderTried.push(label + "=error " + (err && err.message ? err.message : err));
        }).then(function () { return ask(index + 1); });
      }

      var failures = [];
      function attempt(index) {
        if (index >= supportedConfigs.length) {
          return Promise.reject(decodeFailure(failures.length ? failures.join("; then ") : "decoder does not support " + video.codec));
        }
        var config = supportedConfigs[index];
        stats.decoderUsed = config.codec + "/" + config.hardwareAcceleration;
        if (index > 0) {
          lastPercent = -1;
          report(0);
        }
        return runWith(config, encodeConfig, watch).then(null, function (reason) {
          if (!reason || !reason.decodeFailed) return Promise.reject(reason);
          failures.push(config.hardwareAcceleration + ": " + reason.detail);
          console.info("Export: WebCodecs " + config.codec + "/" + config.hardwareAcceleration + " failed (" + reason.detail + ").");
          return attempt(index + 1);
        });
      }

      return ask(0).then(function () {
        lap("decoderConfig", configStart);
        return attempt(0);
      });
    }

    function runWith(decodeConfig, encodeConfig, watch) {
      var output = makeOutput(encodeConfig, watch);
      var decoder = null;
      return run().then(function (blob) {
        closeDecoder();
        return blob;
      }, function (reason) {
        closeDecoder();
        output.close();
        return Promise.reject(reason);
      });

      function closeDecoder() {
        if (decoder && decoder.state !== "closed") {
          try { decoder.close(); } catch (err) { /* already closed */ }
        }
      }

      function run() {
        var frames = plan.frames;
        var total = frames.length;
        var place = {};
        var keys = [];
        frames.forEach(function (frame, index) {
          place[frame.key] = index;
          keys.push(frame.key);
        });
        keys.sort(function (a, b) { return a - b; });
        var held = {};
        var heldCount = 0;
        var next = 0;
        var problem = null;
        // Visible time since the decoder last gave a frame back.
        var lastOutput = now();

        function where(timestamp) {
          if (Object.prototype.hasOwnProperty.call(place, timestamp)) return place[timestamp];
          // Not exact (rounding): the nearest presented frame within a
          // millisecond, else a frame outside the edit window.
          var lo = 0;
          var hi = keys.length - 1;
          while (lo < hi) {
            var mid = (lo + hi) >> 1;
            if (keys[mid] < timestamp) lo = mid + 1; else hi = mid;
          }
          var best = -1;
          [lo - 1, lo].forEach(function (k) {
            if (k >= 0 && k < keys.length && Math.abs(keys[k] - timestamp) <= 1000 &&
              (best < 0 || Math.abs(keys[k] - timestamp) < Math.abs(keys[best] - timestamp))) best = k;
          });
          return best < 0 ? -1 : place[keys[best]];
        }

        function drain() {
          while (!problem && Object.prototype.hasOwnProperty.call(held, next)) {
            var frame = held[next];
            delete held[next];
            heldCount -= 1;
            try {
              output.add(frame, next);
            } catch (err) {
              problem = output.failed() || "export-failed";
            }
            frame.close();
            next += 1;
          }
        }

        decoder = new root.VideoDecoder({
          output: function (frame) {
            lastOutput = now();
            var index = problem ? -1 : where(frame.timestamp);
            if (index < next || Object.prototype.hasOwnProperty.call(held, index)) {
              frame.close();
              signal.fire();
              return;
            }
            held[index] = frame;
            heldCount += 1;
            drain();
            // The decoder skipped a frame: far more are waiting behind it
            // than any decoder reorders.
            if (!problem && heldCount > 32) problem = decodeFailure("frame " + (next + 1) + " never came back");
            signal.fire();
          },
          error: function (err) {
            if (!problem) problem = decodeFailure("decode error: " + (err && err.message ? err.message : err));
            signal.fire();
          },
        });
        if (decoder.addEventListener) decoder.addEventListener("dequeue", signal.fire);
        try {
          decoder.configure(decodeConfig);
        } catch (err) {
          return Promise.reject(decodeFailure("configure: " + (err && err.message ? err.message : err)));
        }

        var samples = media.videoSamples;
        var index = 0;
        var lastCheck = now();
        function feed() {
          if (problem) return Promise.reject(problem);
          if (output.failed()) return Promise.reject(output.failed());
          // Only the codecs' own queues pace the feed: a decoder may hold
          // several Frames for reordering before it gives any back, so
          // waiting on its output here would stall it.
          while (index < samples.length && decoder.decodeQueueSize < 8 && !output.busy()) {
            var sample = samples[index];
            try {
              decoder.decode(new root.EncodedVideoChunk({
                type: sample.is_sync ? "key" : "delta",
                timestamp: Math.round(sample.cts * 1e6 / sample.timescale),
                duration: Math.round(sample.duration * 1e6 / sample.timescale),
                data: sample.data,
              }));
            } catch (err) {
              return Promise.reject(decodeFailure("decode: " + (err && err.message ? err.message : err)));
            }
            index += 1;
          }
          if (index >= samples.length) return Promise.resolve();
          // Fed, the encoder free, and nothing back for 20 s of visible
          // time: the decoder is stuck. Hidden time does not count.
          var at = now();
          if ((doc && doc.hidden) || output.busy()) lastOutput += at - lastCheck;
          lastCheck = at;
          if (at - lastOutput > 20000) return Promise.reject(decodeFailure("no frame for 20 s"));
          var waitStart = at;
          var waitingOn = output.busy() ? "waitEncoder" : "waitDecoder";
          return signal.wait(!stats.dequeueEvents).then(function () {
            lap(waitingOn, waitStart);
            return feed();
          });
        }

        return feed().then(function () {
          return decoder.flush().then(null, function (err) {
            return Promise.reject(problem || decodeFailure("flush: " + (err && err.message ? err.message : err)));
          });
        }).then(function () {
          if (problem) return Promise.reject(problem);
          if (next !== total) return Promise.reject(decodeFailure("decoded " + next + " of " + total + " frames"));
          return output.finish();
        });
      }
    }

    // For Clips WebCodecs cannot decode: the Clip plays muted in a <video>
    // element and every presented frame is drawn as it comes
    // (requestVideoFrameCallback), matched to its place by its media time.
    // A frame the playback skips is read by an exact seek, and playback
    // goes on from the next one, slower. Every frame once, in order.
    // While the page is hidden the browser pauses a muted video and stops
    // presenting frames, so the frames are read by seeks until it is
    // shown again.
    function viaElement(encodeConfig) {
      if (typeof root.document === "undefined") return Promise.reject("codec-unsupported");
      stats.path = "element";
      var frames = plan.frames;
      var total = frames.length;
      var output = makeOutput(encodeConfig);
      var video = root.document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.setAttribute("muted", "");
      video.setAttribute("playsinline", "");
      video.preload = "auto";
      var next = 0;
      var rate = options.playbackRate || 1;
      stats.seekReads = 0;

      function close() {
        try { video.pause(); } catch (err) { /* gone */ }
        video.removeAttribute("src");
        try { video.load(); } catch (err2) { /* dropping it is enough */ }
      }

      // The plan index of the frame shown at media time `seconds`.
      function indexAt(seconds) {
        var us = seconds * 1e6;
        var lo = 0;
        var hi = total - 1;
        while (lo < hi) {
          var mid = (lo + hi + 1) >> 1;
          if (frames[mid].at <= us + 1000) lo = mid; else hi = mid - 1;
        }
        return lo;
      }
      function middle(index) {
        return (frames[index].at + frames[index].duration / 2) / 1e6;
      }

      function once(target, name, ms) {
        return new Promise(function (resolve, reject) {
          var timer = null;
          function done(event) {
            root.clearTimeout(timer);
            target.removeEventListener(name, done);
            target.removeEventListener("error", failed);
            resolve(event);
          }
          function failed() {
            root.clearTimeout(timer);
            target.removeEventListener(name, done);
            target.removeEventListener("error", failed);
            reject("codec-unsupported");
          }
          target.addEventListener(name, done);
          target.addEventListener("error", failed);
          if (ms) timer = root.setTimeout(function () { failed(); }, ms);
        });
      }

      function presented(ms) {
        return new Promise(function (resolve) {
          var settled = false;
          var timer = root.setTimeout(function () {
            if (settled) return;
            settled = true;
            resolve(null);
          }, ms);
          video.requestVideoFrameCallback(function (when, meta) {
            if (settled) return;
            settled = true;
            root.clearTimeout(timer);
            resolve(meta);
          });
        });
      }

      // Exact seek to one frame, then draw it. Hidden, no frame is
      // presented, so only the seek is waited for.
      function seekRead(index) {
        stats.seekReads += 1;
        var readStart = now();
        var shown = doc.hidden ? Promise.resolve(null) : presented(250);
        video.currentTime = middle(index);
        return once(video, "seeked", 15000).then(function () {
          return shown;
        }).then(function (meta) {
          var at = meta && typeof meta.mediaTime === "number" ? meta.mediaTime : video.currentTime;
          var got = indexAt(at);
          if (got !== index) {
            // Landed beside it (a frame boundary): once more, a quarter in.
            video.currentTime = (frames[index].at + frames[index].duration / 4) / 1e6;
            return once(video, "seeked", 15000);
          }
          return null;
        }).then(function () {
          lap("elementRead", readStart);
          output.add(video, index);
          next = index + 1;
        });
      }

      // Plays from frame `next`, drawing each frame as it is shown, until
      // the end, a skipped frame, or a full encoder queue.
      function playRun() {
        return new Promise(function (resolve, reject) {
          var stopped = false;
          function stop(result) {
            if (stopped) return;
            stopped = true;
            video.pause();
            video.removeEventListener("ended", onEnded);
            doc.removeEventListener("visibilitychange", onHidden);
            resolve(result);
          }
          function onHidden() {
            if (doc.hidden) stop("hidden");
          }
          if (doc.hidden) {
            stop("hidden");
            return;
          }
          doc.addEventListener("visibilitychange", onHidden);
          function onEnded() {
            // The last frames can end playback before their callback.
            root.setTimeout(function () { stop("ended"); }, 50);
          }
          function onFrame(when, meta) {
            if (stopped) return;
            try {
              var index = indexAt(meta.mediaTime);
              if (index === next) {
                var drawStart = now();
                output.add(video, index);
                lap("elementPlay", drawStart);
                next += 1;
              } else if (index > next) {
                stop("skipped");
                return;
              }
              if (next >= total) {
                stop("done");
                return;
              }
              if (output.busy()) {
                stop("busy");
                return;
              }
              video.requestVideoFrameCallback(onFrame);
            } catch (err) {
              stopped = true;
              video.pause();
              reject(output.failed() || "export-failed");
            }
          }
          video.addEventListener("ended", onEnded);
          video.requestVideoFrameCallback(onFrame);
          video.playbackRate = rate;
          var playing = video.play();
          if (playing && playing.catch) playing.catch(function () { stop("blocked"); });
        });
      }

      function waitEncoder() {
        return output.waitIdle();
      }

      function loop() {
        if (output.failed()) return Promise.reject(output.failed());
        if (next >= total) return Promise.resolve();
        // Frame `next` by exact seek; playback then carries on from there.
        return seekRead(next).then(function () {
          if (next >= total) return null;
          return playRun();
        }).then(function (why) {
          stats.runs = (stats.runs || 0) + 1;
          // Skipped frames: play slower from here on.
          if (why === "skipped") rate = Math.max(0.25, rate / 2);
          if (why === "hidden") stats.hiddenSeekRuns = (stats.hiddenSeekRuns || 0) + 1;
          if (why === "blocked") rate = 0;
          return waitEncoder();
        }).then(function () {
          if (rate === 0) return seekAll();
          return loop();
        });
      }

      // Without playback (blocked), one exact seek per frame.
      function seekAll() {
        if (output.failed()) return Promise.reject(output.failed());
        if (next >= total) return Promise.resolve();
        return waitEncoder().then(function () {
          return seekRead(next);
        }).then(seekAll);
      }

      video.src = traicer.clip.src;
      return once(video, "loadeddata", 15000).then(function () {
        if (!video.videoWidth || typeof video.requestVideoFrameCallback !== "function") {
          return Promise.reject("codec-unsupported");
        }
        return loop();
      }).then(function () {
        stats.playbackRate = rate;
        close();
        return output.finish();
      }).then(null, function (reason) {
        close();
        output.close();
        return Promise.reject(typeof reason === "string" ? reason : "export-failed");
      });
    }
  }

  function download(blob, filename) {
    var url = root.URL.createObjectURL(blob);
    var link = root.document.createElement("a");
    link.href = url;
    link.download = filename;
    link.style.display = "none";
    root.document.body.appendChild(link);
    link.click();
    if (link.parentNode) link.parentNode.removeChild(link);
    root.setTimeout(function () {
      root.URL.revokeObjectURL(url);
    }, 60000);
  }

  return {
    MAX_LONG_SIDE: MAX_LONG_SIDE,
    scaledPicture: scaledPicture,
    supported: supported,
    record: record,
    // For tests: the decoder config and presented frames of an .mp4.
    inspect: function (buffer) {
      var media = demux(buffer);
      return { decoderConfig: decoderConfig(media), frames: timeline(media).frames.length };
    },
    hevcCodecString: hevcCodecString,
    stats: function () { return lastStats; },
    download: download,
  };
}));
