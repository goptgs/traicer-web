/*
 * Reads one frame of the Clip the editor already handed in.
 * Browser only. The same object URL. Nothing is copied and nothing is revoked.
 *
 * Two ways to the same pictures. Where the browser has WebCodecs and the
 * Clip is a plain constant-rate .mp4 or .mov (frame k starts within a
 * quarter frame of (k - 1) / frame rate, no rotation, 8-bit SDR), its
 * frames are decoded in order from the key frame before each one, from
 * byte ranges of the same object URL (only the sample table and the
 * samples needed are read). Otherwise, or when anything in that fails,
 * the frame is sought on a hidden <video>, as before. Both paint the
 * frame at its full size on one of three canvases.
 *
 * global FrameReader.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.FrameReader = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var root = typeof globalThis !== "undefined" ? globalThis : {};

  // This Chrome presents a paused frame to requestVideoFrameCallback only
  // when the callback is armed before the seek. A presentation that arrives
  // before `seeked` is kept and checked after `seeked`. Some frames never
  // present a callback; the sought picture is still drawable, so it is accepted.
  var PRESENT_WAIT_MS = 80;

  function clipped(ctx, width, height, x, y, w, h) {
    var x0 = Math.max(0, Math.floor(x));
    var y0 = Math.max(0, Math.floor(y));
    var x1 = Math.min(width, Math.ceil(x + w));
    var y1 = Math.min(height, Math.ceil(y + h));
    var rw = x1 - x0;
    var rh = y1 - y0;
    if (rw < 1 || rh < 1) {
      var empty = ctx.createImageData(1, 1);
      empty.data[3] = 0;
      return empty;
    }
    return ctx.getImageData(x0, y0, rw, rh);
  }

  function openVideo(clip) {
    if (typeof document === "undefined") {
      return Promise.reject(new Error("FrameReader runs in the browser."));
    }
    var video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.preload = "auto";
    video.src = clip.src;

    // Three canvases: the ball track compares a frame with the two before
    // it, so three painted frames must stay readable at once.
    var canvases = [document.createElement("canvas"), document.createElement("canvas"), document.createElement("canvas")];
    var slot = 0;
    var closed = false;
    var chain = Promise.resolve();
    var seekToken = 0;

    function failClosed() {
      var error = new Error("FrameReader is closed.");
      return Promise.reject(error);
    }

    function paint(frame) {
      var canvas = canvases[slot];
      slot = (slot + 1) % canvases.length;
      var width = video.videoWidth;
      var height = video.videoHeight;
      canvas.width = width;
      canvas.height = height;
      var ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, width, height);
      return {
        frame: frame,
        canvas: canvas,
        width: width,
        height: height,
        rect: function (x, y, w, h) {
          return clipped(ctx, width, height, x, y, w, h);
        },
      };
    }

    function present(frame) {
      var token = seekToken + 1;
      seekToken = token;
      var num = clip.frameRate.numerator;
      var den = clip.frameRate.denominator;
      // First seek is the T-03 midpoint. A 60 fps midpoint sits on the
      // boundary between two frame timestamps in this Chrome, which then
      // presents the later frame. The one re-seek steps back to a quarter.
      var place = 0.5;
      function targetTime() {
        return (frame - 1 + place) * den / num;
      }
      return new Promise(function (resolve, reject) {
        var attempt = 0;
        var seeked = false;
        var early = null;
        var finished = false;
        var waiting = false;
        var timer = null;

        function cleanup() {
          clearTimeout(timer);
          video.removeEventListener("seeked", onSeeked);
        }

        function accept() {
          if (finished || token !== seekToken) return;
          finished = true;
          cleanup();
          if (!video.videoWidth || !video.videoHeight) {
            reject(new Error("The Clip has no picture."));
            return;
          }
          try {
            resolve(paint(frame));
          } catch (err) {
            reject(err);
          }
        }

        function fail(err) {
          if (finished || token !== seekToken) return;
          finished = true;
          cleanup();
          reject(err);
        }

        function frameFrom(metadata) {
          var mediaTime = metadata && typeof metadata.mediaTime === "number"
            ? metadata.mediaTime
            : video.currentTime;
          return Math.floor(mediaTime * num / den + 1e-6) + 1;
        }

        function arm() {
          if (finished || token !== seekToken || waiting) return;
          if (typeof video.requestVideoFrameCallback !== "function") return;
          waiting = true;
          video.requestVideoFrameCallback(function (now, metadata) {
            waiting = false;
            onPresented(metadata);
          });
        }

        function reseek() {
          attempt += 1;
          place = 0.25;
          seeked = false;
          early = null;
          clearTimeout(timer);
          arm();
          try {
            video.currentTime = targetTime();
          } catch (err) {
            fail(err);
          }
        }

        function consider(metadata) {
          if (finished || token !== seekToken) return;
          var got = frameFrom(metadata);
          if (got !== frame && attempt < 1) {
            reseek();
            return;
          }
          accept();
        }

        function onPresented(metadata) {
          if (finished || token !== seekToken) return;
          if (!seeked) {
            early = metadata;
            arm();
            return;
          }
          consider(metadata);
        }

        function onSeeked() {
          if (finished || token !== seekToken || seeked) return;
          seeked = true;
          if (early) {
            var saved = early;
            early = null;
            consider(saved);
            return;
          }
          arm();
          clearTimeout(timer);
          timer = setTimeout(function () {
            if (finished || token !== seekToken) return;
            if (attempt < 1) {
              reseek();
              return;
            }
            accept();
          }, PRESENT_WAIT_MS);
        }

        video.addEventListener("seeked", onSeeked);
        arm();
        try {
          if (!video.seeking && video.readyState >= 2 && Math.abs(video.currentTime - targetTime()) <= 0.0004) {
            onSeeked();
          }
          video.currentTime = targetTime();
        } catch (err) {
          fail(err);
        }
      });
    }

    function read(frame) {
      if (closed) return failClosed();
      var run = chain.then(function () {
        if (closed) throw new Error("FrameReader is closed.");
        return present(frame);
      });
      chain = run.then(function () {}, function () {});
      return run;
    }

    function close() {
      closed = true;
      seekToken += 1;
      try {
        video.pause();
      } catch (err) {
        /* already gone */
      }
      video.removeAttribute("src");
      try {
        video.load();
      } catch (err2) {
        /* dropping the element is enough */
      }
    }

    return new Promise(function (resolve, reject) {
      var settled = false;
      function succeed() {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        video.removeEventListener("loadeddata", succeed);
        video.removeEventListener("error", fail);
        if (!video.videoWidth || !video.videoHeight) {
          reject(new Error("The Clip has no picture."));
          return;
        }
        resolve({
          read: read,
          close: close,
        });
      }
      function fail() {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        video.removeEventListener("loadeddata", succeed);
        video.removeEventListener("error", fail);
        reject(new Error("The Clip could not be read."));
      }
      var timer = setTimeout(fail, 15000);
      if (video.readyState >= 2 && video.videoWidth) succeed();
      else {
        video.addEventListener("loadeddata", succeed);
        video.addEventListener("error", fail);
      }
    });
  }

  // ---- Decoded in order (WebCodecs) ----

  var KEEP_QUEUED = 2;
  var RANGE_BATCH = 16;
  var SAFETY_WAIT_MS = 20;
  var EIGHT_BIT = ["I420", "I420A", "I422", "I444", "NV12", "RGBA", "RGBX", "BGRA", "BGRX"];
  var IDENTITY = [65536, 0, 0, 0, 65536, 0, 0, 0, 1073741824];

  function decodedAvailable() {
    return typeof document !== "undefined" && !!(root.VideoDecoder && root.EncodedVideoChunk &&
      root.MP4Box && root.fetch && root.DataStream);
  }

  // Bytes [start, end) of the object URL, by a range request.
  function bytes(src, start, end) {
    return root.fetch(src, { headers: { Range: "bytes=" + start + "-" + (end - 1) } }).then(function (response) {
      if (response.status !== 206) {
        if (response.body && response.body.cancel) response.body.cancel();
        throw new Error("no byte ranges");
      }
      var total = null;
      var range = response.headers.get("Content-Range");
      var match = range && /\/(\d+)\s*$/.exec(range);
      if (match) total = Number(match[1]);
      return response.arrayBuffer().then(function (buffer) {
        if (buffer.byteLength !== end - start && !(total !== null && end > total)) throw new Error("short range");
        return { buffer: buffer, total: total };
      });
    });
  }

  function u32(view, at) { return view.getUint32(at); }

  // The top-level boxes of the file, by their headers only.
  function topBoxes(src) {
    var boxes = {};
    var total = null;
    function at(position) {
      if (total !== null && position >= total) return Promise.resolve(boxes);
      return bytes(src, position, position + 16).then(function (got) {
        if (got.total !== null) total = got.total;
        if (total === null) throw new Error("no length");
        var view = new DataView(got.buffer);
        if (view.byteLength < 8) return boxes;
        var size = u32(view, 0);
        var type = String.fromCharCode(view.getUint8(4), view.getUint8(5), view.getUint8(6), view.getUint8(7));
        if (size === 1) {
          if (view.byteLength < 16) throw new Error("bad box");
          size = u32(view, 8) * 4294967296 + u32(view, 12);
        } else if (size === 0) {
          size = total - position;
        }
        if (size < 8) throw new Error("bad box");
        if (!boxes[type]) boxes[type] = { start: position, size: size };
        if (boxes.moov && boxes.ftyp) return boxes;
        return at(position + size);
      });
    }
    return at(0).then(function (found) {
      if (!found.moov || !found.ftyp) throw new Error("no moov");
      return found;
    });
  }

  // The video track's sample table: ftyp and moov read into mp4box.js on
  // their own; the sample offsets stay those of the file.
  function sampleTable(src) {
    return topBoxes(src).then(function (boxes) {
      return Promise.all([
        bytes(src, boxes.ftyp.start, boxes.ftyp.start + boxes.ftyp.size),
        bytes(src, boxes.moov.start, boxes.moov.start + boxes.moov.size),
      ]);
    }).then(function (parts) {
      var head = new Uint8Array(parts[0].buffer.byteLength + parts[1].buffer.byteLength);
      head.set(new Uint8Array(parts[0].buffer), 0);
      head.set(new Uint8Array(parts[1].buffer), parts[0].buffer.byteLength);
      var buffer = head.buffer;
      var file = root.MP4Box.createFile();
      var info = null;
      file.onReady = function (ready) { info = ready; };
      file.onError = function () { info = null; };
      buffer.fileStart = 0;
      file.appendBuffer(buffer);
      file.flush();
      if (!info || !info.videoTracks || !info.videoTracks.length) throw new Error("no video track");
      var track = info.videoTracks[0];
      var trak = file.getTrackById(track.id);
      if (!trak || !trak.samples || !trak.samples.length) throw new Error("no samples");
      return { file: file, buffer: buffer, info: info, track: track, trak: trak };
    });
  }

  function description(table) {
    var entry = table.trak.mdia.minf.stbl.stsd.entries[0];
    var box = entry && (entry.avcC || entry.hvcC || entry.vpcC || entry.av1C);
    if (!box) return undefined;
    if (typeof box.start === "number" && box.size > box.hdr_size && box.start + box.size <= table.buffer.byteLength) {
      return new Uint8Array(table.buffer.slice(box.start + box.hdr_size, box.start + box.size));
    }
    var stream = new root.DataStream(undefined, 0, root.DataStream.BIG_ENDIAN);
    box.write(stream);
    return new Uint8Array(stream.buffer, 8);
  }

  function decoderConfig(table) {
    var track = table.track;
    var desc = description(table);
    var codec = track.codec;
    if (/^(hvc1|hev1)\./.test(codec) && root.Exporter && root.Exporter.hevcCodecString) {
      codec = root.Exporter.hevcCodecString(codec.slice(0, 4), desc) || codec;
    }
    return {
      codec: codec,
      codedWidth: track.video ? track.video.width : track.track_width,
      codedHeight: track.video ? track.video.height : track.track_height,
      description: desc,
    };
  }

  // Frame k of the Clip, as the <video> presents it: the sample that starts
  // inside the edit window in presentation order. Only a Clip whose frame k
  // covers both places the <video> is sought to ((k - 1 + 0.25) and
  // (k - 1 + 0.5) frames) is read this way.
  function frameList(table, clip) {
    var trak = table.trak;
    var matrix = trak.tkhd && trak.tkhd.matrix;
    if (matrix && Array.prototype.some.call(matrix, function (value, i) { return value !== IDENTITY[i]; })) {
      throw new Error("rotated");
    }
    var edits = trak.edts && trak.edts.elst ? trak.edts.elst.entries : [];
    var mediaScale = trak.mdia.mdhd.timescale;
    var editStart = 0;
    var i;
    for (i = 0; i < edits.length; i += 1) {
      if (edits[i].media_time >= 0) { editStart = edits[i].media_time * 1e6 / mediaScale; break; }
    }
    var samples = trak.samples;
    var shown = [];
    for (i = 0; i < samples.length; i += 1) {
      var at = samples[i].cts * 1e6 / samples[i].timescale - editStart;
      if (at < -1) continue;
      shown.push({ index: i, at: at, key: Math.round(samples[i].cts * 1e6 / samples[i].timescale) });
    }
    shown.sort(function (a, b) { return a.at - b.at; });
    var num = clip.frameRate.numerator;
    var den = clip.frameRate.denominator;
    var period = 1e6 * den / num;
    var count = clip.frameCount || shown.length;
    if (shown.length < count) throw new Error("frames missing");
    for (i = 0; i < count; i += 1) {
      var early = (i + 0.25) * period;
      var mid = (i + 0.5) * period;
      if (!(shown[i].at < early - 1)) throw new Error("not constant rate");
      if (i + 1 < shown.length && !(shown[i + 1].at > mid + 1)) throw new Error("not constant rate");
    }
    // The key sample at or before each sample, in decode order.
    var keyBefore = new Array(samples.length);
    var lastKey = -1;
    for (i = 0; i < samples.length; i += 1) {
      if (samples[i].is_sync) lastKey = i;
      keyBefore[i] = lastKey;
    }
    var byKey = new Map();
    shown.forEach(function (item, k) { byKey.set(item.key, k + 1); });
    return { shown: shown, keyBefore: keyBefore, byKey: byKey, count: count };
  }

  function openDecoded(clip, video) {
    if (!decodedAvailable() || !clip || !clip.src || !clip.frameRate) return Promise.reject(new Error("no decoder"));
    var table;
    var frames;
    var config;
    return sampleTable(clip.src).then(function (got) {
      table = got;
      frames = frameList(table, clip);
      config = decoderConfig(table);
      return root.VideoDecoder.isConfigSupported(config);
    }).then(function (support) {
      if (!support || !support.supported) throw new Error("not supported");
      return decodedReader(clip, table, frames, config, video);
    });
  }

  // video: the <video> reader, opened alongside, for the first frame's
  // check and for anything the decoded way cannot do.
  function decodedReader(clip, table, frames, config, video) {
    var samples = table.trak.samples;
    var canvases = [document.createElement("canvas"), document.createElement("canvas"), document.createElement("canvas")];
    var slot = 0;
    var closed = false;
    var chain = Promise.resolve();
    var decoder = null;
    var broken = null;
    var nextDecode = 0;
    var needKey = true;
    var lastOut = 0;
    var queue = new Map();
    var wake = null;
    var checked = false;
    var fallback = null;
    var data = new Map();
    var target = 0;

    function poke() {
      if (wake) { var fn = wake; wake = null; fn(); }
    }
    function dropQueue(below) {
      queue.forEach(function (frame, k) {
        if (below === undefined || k < below) { frame.close(); queue.delete(k); }
      });
    }
    function start() {
      dropQueue();
      if (decoder && decoder.state === "configured") {
        // The same decoder, emptied: cheaper than a new one.
        decoder.reset();
      } else {
        if (decoder) {
          try { decoder.close(); } catch (err) { /* already closed */ }
        }
        decoder = new root.VideoDecoder({
          output: function (frame) {
            var k = frames.byKey.get(Math.round(frame.timestamp));
            if (k && k > lastOut) lastOut = k;
            if (!k || closed || k < target) { frame.close(); poke(); return; }
            if (queue.has(k)) queue.get(k).close();
            queue.set(k, frame);
            poke();
          },
          error: function (err) { broken = err || new Error("decode failed"); poke(); },
        });
        if ("ondequeue" in decoder) decoder.ondequeue = poke;
      }
      decoder.configure(config);
      needKey = true;
      lastOut = 0;
      data.clear();
    }
    function sleep() {
      return new Promise(function (resolve) {
        var timer = setTimeout(function () { if (wake === done) wake = null; resolve(); }, SAFETY_WAIT_MS);
        function done() { clearTimeout(timer); resolve(); }
        wake = done;
      });
    }
    // The bytes of samples from i, a run of neighbours in one range request.
    function sampleData(i) {
      if (data.has(i)) {
        var have = data.get(i);
        data.delete(i);
        return Promise.resolve(have);
      }
      var last = i;
      while (last + 1 < samples.length && last - i + 1 < RANGE_BATCH &&
        samples[last + 1].offset === samples[last].offset + samples[last].size) last += 1;
      var from = samples[i].offset;
      var to = samples[last].offset + samples[last].size;
      return bytes(clip.src, from, to).then(function (got) {
        var j;
        for (j = i + 1; j <= last; j += 1) {
          data.set(j, new Uint8Array(got.buffer, samples[j].offset - from, samples[j].size));
        }
        return new Uint8Array(got.buffer, 0, samples[i].size);
      });
    }
    function feed() {
      var i = nextDecode;
      nextDecode += 1;
      return sampleData(i).then(function (bytes) {
        if (broken) return;
        var sample = samples[i];
        decoder.decode(new root.EncodedVideoChunk({
          type: sample.is_sync ? "key" : "delta",
          timestamp: Math.round(sample.cts * 1e6 / sample.timescale),
          duration: sample.duration * 1e6 / sample.timescale,
          data: bytes,
        }));
        needKey = false;
      });
    }
    // Frame k. The decoder carries on when k is still ahead of it;
    // otherwise it goes back to k's key frame.
    function decodedFrame(k) {
      var item = frames.shown[k - 1];
      var key = frames.keyBefore[item.index];
      if (key < 0) return Promise.reject(new Error("no key frame"));
      target = k;
      if (!queue.has(k)) {
        var ahead = decoder && !needKey && k > lastOut && key < nextDecode;
        if (!ahead) {
          // A key frame needs nothing before it: the same decoder goes on
          // from there (a new one, or a flush, costs more than the frames).
          if (!decoder || decoder.state !== "configured") start();
          nextDecode = key;
        }
      }
      function flushed() {
        return decoder.flush().then(function () {
          needKey = true;
          if (!queue.has(k)) throw new Error("frame not decoded");
          return step();
        });
      }
      function step() {
        if (broken) return Promise.reject(broken);
        if (closed) return Promise.reject(new Error("FrameReader is closed."));
        if (queue.has(k)) {
          var frame = queue.get(k);
          queue.delete(k);
          dropQueue(k);
          return Promise.resolve(frame);
        }
        if (nextDecode < samples.length && decoder.decodeQueueSize < KEEP_QUEUED) {
          return feed().then(step);
        }
        if (nextDecode >= samples.length && decoder.decodeQueueSize === 0) return flushed();
        return sleep().then(step);
      }
      return step();
    }
    function paint(frame, k) {
      var canvas = canvases[slot];
      slot = (slot + 1) % canvases.length;
      var width = frame.displayWidth;
      var height = frame.displayHeight;
      // The frame covers the whole canvas, so a canvas of the same size is
      // painted over rather than made again.
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      var ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(frame, 0, 0, width, height);
      return {
        frame: k,
        canvas: canvas,
        width: width,
        height: height,
        rect: function (x, y, w, h) {
          return clipped(ctx, width, height, x, y, w, h);
        },
      };
    }
    // The first frame decoded must be one the <video> would show the same:
    // the Clip's picture size, 8 bits, not HDR.
    function usable(frame) {
      var size = clip.pictureSize;
      if (size && (frame.displayWidth !== size.width || frame.displayHeight !== size.height)) return false;
      if (frame.format && EIGHT_BIT.indexOf(frame.format) < 0) return false;
      var space = frame.colorSpace || {};
      if (space.transfer === "pq" || space.transfer === "hlg") return false;
      return true;
    }
    var why = null;
    function viaVideo(frame, reason) {
      if (!fallback) why = reason || "outside the decoded frames";
      if (decoder) {
        try { decoder.close(); } catch (err) { /* already closed */ }
        decoder = null;
      }
      dropQueue();
      if (!fallback) {
        fallback = video || openVideo(clip);
        video = null;
      }
      return fallback.then(function (reader) { return reader.read(frame); });
    }
    function samePixels(a, b) {
      if (a.width !== b.width || a.height !== b.height) return false;
      var x = a.rect(0, 0, a.width, a.height).data;
      var y = b.rect(0, 0, b.width, b.height).data;
      if (x.length !== y.length) return false;
      var p = new Uint32Array(x.buffer, x.byteOffset, x.length >> 2);
      var q = new Uint32Array(y.buffer, y.byteOffset, y.length >> 2);
      var i;
      for (i = 0; i < p.length; i += 1) if (p[i] !== q[i]) return false;
      return true;
    }
    // The first frame decoded is also sought on the <video>: only when the
    // two paint exactly the same pixels are the frames decoded from then on.
    // (The browser can turn the same frame into slightly different colours
    // when the Clip does not say its colour space.)
    function checkedAgainstVideo(image, sought) {
      return Promise.all([video, sought]).then(function (both) {
        var reader = both[0];
        if (samePixels(image, both[1])) {
          reader.close();
          video = null;
          return image;
        }
        why = "not painted the same";
        fallback = Promise.resolve(reader);
        video = null;
        if (decoder) {
          try { decoder.close(); } catch (err) { /* already closed */ }
          decoder = null;
        }
        dropQueue();
        return both[1];
      });
    }
    function present(frame) {
      if (fallback) return viaVideo(frame);
      if (!(frame >= 1 && frame <= frames.count)) return viaVideo(frame);
      // The first frame is sought on the <video> while it is decoded.
      var sought = checked ? null : video.then(function (reader) { return reader.read(frame); });
      if (sought) sought.then(null, function () {});
      return decodedFrame(frame).then(function (decoded) {
        var first = !checked;
        if (first) {
          checked = true;
          if (!usable(decoded)) {
            decoded.close();
            return viaVideo(frame, "not shown the same");
          }
        }
        var image;
        try {
          image = paint(decoded, frame);
        } finally {
          decoded.close();
        }
        return first ? checkedAgainstVideo(image, sought) : image;
      }, function (err) {
        if (closed) throw err;
        broken = null;
        return viaVideo(frame, String(err && err.message || err));
      });
    }
    function read(frame) {
      if (closed) return Promise.reject(new Error("FrameReader is closed."));
      var run = chain.then(function () {
        if (closed) throw new Error("FrameReader is closed.");
        return present(frame);
      });
      chain = run.then(function () {}, function () {});
      return run;
    }
    function close() {
      closed = true;
      poke();
      dropQueue();
      data.clear();
      if (decoder) {
        try { decoder.close(); } catch (err) { /* already closed */ }
        decoder = null;
      }
      if (fallback) fallback.then(function (reader) { reader.close(); }, function () {});
      if (video) video.then(function (reader) { reader.close(); }, function () {});
    }
    // Whether frames are still decoded in order, and why not when not.
    return { read: read, close: close, decoded: function () { return !fallback; }, problem: function () { return why; } };
  }

  // The decoded way first; the <video> when the Clip or the browser does
  // not allow it. options.via "video" keeps to the <video>.
  function open(clip, options) {
    var video = openVideo(clip);
    if (options && options.via === "video") return video;
    // Both open at once. The <video> must open as before: when it cannot,
    // neither way reads.
    var decoded = openDecoded(clip, video).then(null, function () { return null; });
    return video.then(function (reader) {
      return decoded.then(function (got) { return got || reader; });
    }, function (err) {
      return decoded.then(function (got) {
        if (got) got.close();
        throw err;
      });
    });
  }

  return {
    open: open,
  };
}));
