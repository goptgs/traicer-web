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
 * Export starts again reading each frame from a <video> element with a
 * frame-accurate seek (FrameReader), so it still has every frame.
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

  var ENCODE_CODECS = ["avc1.640034", "avc1.640033", "avc1.64002A", "avc1.640028", "avc1.4D402A", "avc1.42E02A"];

  function encoderConfig(picture, fps) {
    var bitrate = Math.round(Math.min(40e6, Math.max(4e6, 0.12 * picture.width * picture.height * fps)));
    var index = 0;
    function next() {
      if (index >= ENCODE_CODECS.length) return Promise.reject("codec-unsupported");
      var config = {
        codec: ENCODE_CODECS[index],
        width: picture.width,
        height: picture.height,
        bitrate: bitrate,
        framerate: fps,
        latencyMode: "quality",
        avc: { format: "avc" },
      };
      index += 1;
      return root.VideoEncoder.isConfigSupported(config).then(function (result) {
        return result.supported ? config : next();
      }, next);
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

  function pause() {
    return new Promise(function (resolve) { root.setTimeout(resolve, 2); });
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
   */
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

    var picture = scaledPicture(traicer.clip.pictureSize);
    var rate = traicer.clip.frameRate;
    var fps = rate.numerator / rate.denominator;
    var media = null;
    var plan = null;

    report(0);
    return readClip(traicer.clip.src).then(function (buffer) {
      try {
        media = demux(buffer);
      } catch (err) {
        return Promise.reject("clip-unreadable");
      }
      plan = timeline(media);
      if (!plan.frames.length) return Promise.reject("clip-unreadable");
      return encoderConfig(picture, fps);
    }).then(function (encodeConfig) {
      if (options.decoder === "element") return viaElement(encodeConfig);
      return viaWebCodecs(encodeConfig).then(null, function (reason) {
        if (!reason || !reason.decodeFailed || options.decoder === "webcodecs") {
          return Promise.reject(reason && reason.decodeFailed ? "codec-unsupported" : reason);
        }
        console.info("Export: WebCodecs could not decode this Clip (" + reason.detail + "); reading its frames from the video instead.");
        lastPercent = -1;
        report(0);
        return viaElement(encodeConfig);
      });
    }).then(function (blob) {
      report(100);
      return blob;
    }, function (reason) {
      return Promise.reject(reason && reason.message ? reason.message : (reason || "export-failed"));
    });

    // One output file: frames go in in order, the sound at the end.
    function makeOutput(encodeConfig) {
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
      var canvas = root.document.createElement("canvas");
      canvas.width = picture.width;
      canvas.height = picture.height;
      var ctx = canvas.getContext("2d", { alpha: false });
      var gop = Math.max(1, Math.round(fps * 2));
      var failure = null;
      var added = 0;
      var encoder = new root.VideoEncoder({
        output: function (chunk, meta) {
          try { muxer.addVideoChunk(chunk, meta); } catch (err) { fail(err); }
        },
        error: fail,
      });
      function fail(err) {
        if (failure) return;
        failure = "export-failed";
        console.info("Export: encoding failed:", err && err.message ? err.message : err);
      }
      encoder.configure(encodeConfig);

      // Frame `index` (0-based) of the plan, drawn from `source`.
      function add(source, index) {
        if (failure) throw failure;
        var frame = plan.frames[index];
        ctx.drawImage(source, 0, 0, picture.width, picture.height);
        var points = root.Renderer.styledPoints(traicer.flightFit, index + 1, traicer.handOff);
        var mapped = [];
        var at;
        for (at = 0; at < points.length; at += 1) {
          mapped.push([points[at].x * picture.width, points[at].y * picture.height, points[at].warm, points[at].near]);
        }
        root.TraiceStyle.strokeCanvas(ctx, mapped, root.TraiceStyle.scaleFor(picture.width, picture.height));
        var out = new root.VideoFrame(canvas, {
          timestamp: Math.round(frame.at + plan.shift),
          duration: Math.round(frame.duration),
        });
        try {
          encoder.encode(out, { keyFrame: added % gop === 0 });
        } finally {
          out.close();
        }
        added += 1;
        report(Math.min(99, 100 * added / plan.frames.length));
      }

      function busy() {
        return encoder.encodeQueueSize >= 6;
      }

      function finish() {
        return encoder.flush().then(function () {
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
          close();
          return new root.Blob([muxer.target.buffer], { type: "video/mp4" });
        });
      }

      function close() {
        if (encoder.state !== "closed") {
          try { encoder.close(); } catch (err) { /* already closed */ }
        }
      }

      return {
        add: add,
        busy: busy,
        finish: finish,
        close: close,
        failed: function () { return failure; },
      };
    }

    // Every sample through VideoDecoder. Frames come back in whatever
    // order the decoder gives them; each is matched to its place in the
    // plan by timestamp and drawn in presentation order.
    function viaWebCodecs(encodeConfig) {
      var video = media.video;
      var decodeConfig = {
        codec: video.codec,
        codedWidth: video.video ? video.video.width : video.track_width,
        codedHeight: video.video ? video.video.height : video.track_height,
        description: videoDescription(media, video),
      };
      var output = null;
      var decoder = null;
      return root.VideoDecoder.isConfigSupported(decodeConfig).then(function (result) {
        if (!result || !result.supported) return Promise.reject(decodeFailure("decoder does not support " + video.codec));
        output = makeOutput(encodeConfig);
        return run();
      }, function (err) {
        return Promise.reject(decodeFailure("isConfigSupported: " + (err && err.message ? err.message : err)));
      }).then(function (blob) {
        closeDecoder();
        return blob;
      }, function (reason) {
        closeDecoder();
        if (output) output.close();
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
        var lastOutput = Date.now();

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
            lastOutput = Date.now();
            var index = problem ? -1 : where(frame.timestamp);
            if (index < next || Object.prototype.hasOwnProperty.call(held, index)) {
              frame.close();
              return;
            }
            held[index] = frame;
            heldCount += 1;
            drain();
            // The decoder skipped a frame: far more are waiting behind it
            // than any decoder reorders.
            if (!problem && heldCount > 32) problem = decodeFailure("frame " + (next + 1) + " never came back");
          },
          error: function (err) {
            if (!problem) problem = decodeFailure("decode error: " + (err && err.message ? err.message : err));
          },
        });
        try {
          decoder.configure(decodeConfig);
        } catch (err) {
          return Promise.reject(decodeFailure("configure: " + (err && err.message ? err.message : err)));
        }

        var samples = media.videoSamples;
        var index = 0;
        function feed() {
          if (problem) return Promise.reject(problem);
          if (output.failed()) return Promise.reject(output.failed());
          // Only the codecs' own queues pace the feed: a decoder may hold
          // several Frames for reordering before it gives any back, so
          // waiting on its output here would stall it.
          while (index < samples.length && decoder.decodeQueueSize < 6 && !output.busy()) {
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
            lastOutput = Math.max(lastOutput, Date.now() - 1);
          }
          if (index >= samples.length) return Promise.resolve();
          // Fed, and nothing back for a long time: the decoder is stuck.
          if (Date.now() - lastOutput > 10000) return Promise.reject(decodeFailure("no frame for 10 s"));
          return pause().then(feed);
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

    // Every frame read from a <video> element by a frame-accurate seek
    // (FrameReader), for Clips WebCodecs cannot decode.
    function viaElement(encodeConfig) {
      if (!root.FrameReader) return Promise.reject("codec-unsupported");
      var output = makeOutput(encodeConfig);
      var reader = null;
      var total = plan.frames.length;
      return root.FrameReader.open(traicer.clip).then(function (opened) {
        reader = opened;
        var index = 0;
        function step() {
          if (output.failed()) return Promise.reject(output.failed());
          if (index >= total) return Promise.resolve();
          if (output.busy()) return pause().then(step);
          return reader.read(index + 1).then(function (painted) {
            output.add(painted.canvas, index);
            index += 1;
            return step();
          });
        }
        return step();
      }, function () {
        return Promise.reject("codec-unsupported");
      }).then(function () {
        reader.close();
        return output.finish();
      }).then(null, function (reason) {
        if (reader) reader.close();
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
    download: download,
  };
}));
