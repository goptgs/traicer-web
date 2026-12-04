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
 * Rejections: "webcodecs-unsupported" when this browser has no WebCodecs,
 * "codec-unsupported" when it cannot decode the Clip's video codec,
 * "clip-unreadable" when the file cannot be demuxed.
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
  var MIME_TYPES = [
    "video/mp4;codecs=avc1.640033,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4;codecs=avc1,opus",
    "video/mp4",
  ];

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
      video: video,
      videoSamples: samples[video.id],
      audio: audio,
      audioSamples: audio ? samples[audio.id] : [],
    };
  }

  // Where the track's edit list starts presenting it, in microseconds (the
  // encoder delay of B-frames, or AAC priming), so both tracks start in
  // the Traicer exactly where they start in the Clip.
  function editStartUs(file, track) {
    var trak = file.getTrackById(track.id);
    var list = trak && trak.edts && trak.edts.elst ? trak.edts.elst.entries : [];
    var index;
    for (index = 0; index < list.length; index += 1) {
      if (list[index].media_time >= 0) return list[index].media_time * 1e6 / trak.mdia.mdhd.timescale;
    }
    return 0;
  }

  function sampleEntry(file, track) {
    var trak = file.getTrackById(track.id);
    return trak.mdia.minf.stbl.stsd.entries[0];
  }

  // The codec configuration box (avcC, hvcC, vpcC, av1C) without its header.
  function videoDescription(file, track) {
    var entry = sampleEntry(file, track);
    var box = entry.avcC || entry.hvcC || entry.vpcC || entry.av1C;
    if (!box) return undefined;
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

  function pause() {
    return new Promise(function (resolve) { root.setTimeout(resolve, 2); });
  }

  /*
   * options.onProgress(percent), optional: 0 when the Export starts, then
   * the share of the Clip's frames done, as a whole percentage, then 100
   * when the file is ready to save.
   */
  function record(traicer, options) {
    var onProgress = options && typeof options.onProgress === "function" ? options.onProgress : null;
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
    var decoder = null;
    var encoder = null;
    var failure = null;
    function stop(err) {
      if (!failure) failure = err && err.message ? err.message : (err || "export-error");
    }
    function close() {
      [decoder, encoder].forEach(function (codec) {
        if (codec && codec.state !== "closed") {
          try { codec.close(); } catch (err) { /* already closed */ }
        }
      });
    }

    report(0);
    return readClip(traicer.clip.src).then(function (buffer) {
      var media;
      try {
        media = demux(buffer);
      } catch (err) {
        return Promise.reject("clip-unreadable");
      }
      var video = media.video;
      var decodeConfig = {
        codec: video.codec,
        codedWidth: video.video ? video.video.width : video.track_width,
        codedHeight: video.video ? video.video.height : video.track_height,
        description: videoDescription(media.file, video),
      };
      return Promise.all([
        root.VideoDecoder.isConfigSupported(decodeConfig),
        encoderConfig(picture, fps),
      ]).then(function (configs) {
        if (!configs[0].supported) return Promise.reject("codec-unsupported");
        return run(media, decodeConfig, configs[1]);
      });
    }).then(function (blob) {
      close();
      report(100);
      return blob;
    }, function (reason) {
      close();
      return Promise.reject(reason && reason.message ? reason.message : reason);
    });

    function run(media, decodeConfig, encodeConfig) {
      var samples = media.videoSamples;
      var total = samples.length;
      var videoStart = editStartUs(media.file, media.video);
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
      var made = 0;

      encoder = new root.VideoEncoder({
        output: function (chunk, meta) {
          try { muxer.addVideoChunk(chunk, meta); } catch (err) { stop(err); }
        },
        error: stop,
      });
      encoder.configure(encodeConfig);
      decoder = new root.VideoDecoder({
        output: function (frame) {
          if (failure) {
            frame.close();
            return;
          }
          made += 1;
          // Decoded frames come out in presentation order: the made-th one
          // is Frame made, as in the editor.
          var duration = frame.duration || Math.round(1e6 / fps);
          try {
            ctx.drawImage(frame, 0, 0, picture.width, picture.height);
            var points = root.Renderer.styledPoints(traicer.flightFit, made, traicer.handOff);
            var mapped = [];
            var index;
            for (index = 0; index < points.length; index += 1) {
              mapped.push([points[index].x * picture.width, points[index].y * picture.height, points[index].warm, points[index].near]);
            }
            root.TraiceStyle.strokeCanvas(ctx, mapped, root.TraiceStyle.scaleFor(picture.width, picture.height));
            var out = new root.VideoFrame(canvas, { timestamp: frame.timestamp, duration: duration });
            encoder.encode(out, { keyFrame: (made - 1) % gop === 0 });
            out.close();
          } catch (err) {
            stop(err);
          }
          frame.close();
          report(Math.min(99, 100 * made / total));
        },
        error: stop,
      });
      decoder.configure(decodeConfig);

      var index = 0;
      function feed() {
        if (failure) return Promise.reject(failure);
        // Only the codecs' own queues pace the feed: a decoder may hold
        // several Frames for reordering before it gives any back, so
        // waiting on its output here would stall it.
        while (index < total && decoder.decodeQueueSize < 6 && encoder.encodeQueueSize < 6) {
          var sample = samples[index];
          decoder.decode(new root.EncodedVideoChunk({
            type: sample.is_sync ? "key" : "delta",
            timestamp: Math.round(sample.cts * 1e6 / sample.timescale - videoStart),
            duration: Math.round(sample.duration * 1e6 / sample.timescale),
            data: sample.data,
          }));
          sample.data = null;
          index += 1;
        }
        if (index >= total) return Promise.resolve();
        return pause().then(feed);
      }

      return feed().then(function () {
        return decoder.flush();
      }).then(function () {
        return encoder.flush();
      }).then(function () {
        if (failure) return Promise.reject(failure);
        if (made !== total) return Promise.reject("frames " + made + " of " + total);
        if (audio) {
          var audioStart = editStartUs(media.file, audio);
          media.audioSamples.forEach(function (sample) {
            var at = sample.cts * 1e6 / sample.timescale - audioStart;
            var length = sample.duration * 1e6 / sample.timescale;
            // A priming frame wholly before the edit start is not heard in
            // the Clip, so it is left out.
            if (at + length <= 0) return;
            muxer.addAudioChunkRaw(
              new Uint8Array(sample.data),
              sample.is_sync ? "key" : "delta",
              Math.max(0, at),
              length,
              audioMeta
            );
            audioMeta = undefined;
          });
        }
        muxer.finalize();
        return new root.Blob([muxer.target.buffer], { type: "video/mp4" });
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
