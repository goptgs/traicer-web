/*
 * Intake for the Customer's Clip (T-02a, T-02b).
 *
 * Reads the frame count, the stated average frame rate, and the duration
 * from an ISO base media file (MP4, MOV, M4V) in the browser. The frame
 * rate uses the video stts box. The recorded duration is the video mdhd
 * duration divided by the mdhd timescale, which is the stream duration
 * ffprobe reports. durationUnits is the stts sum and is returned as well.
 * Only box headers and the moov box are read. The file is not modified.
 *
 * prepare(file, generation) runs the Importer's check. When the check
 * passes it draws Frame 1 as the Thumbnail and records Metadata on that
 * Clip. Metadata is frame rate, frame count, duration and picture size.
 * The picture size is the size the browser shows, with any rotation applied.
 * There is no second Metadata for the Traicer. Metadata is not shown.
 * PlaybackCopy.make is the seam for a later playback copy. It is not built here.
 *
 * check passes when the moov parse succeeds and either the browser can play
 * the file or PlaybackCopy.make resolves a Blob. Otherwise the check fails.
 *
 * Usable from Node (require) and from a browser script tag (global ClipIntake).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ClipIntake = factory();
  }
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var session = { file: null };
  var currentGeneration = 0;

  function fail(reason) {
    var error = new Error(reason);
    error.name = "ClipIntake";
    return error;
  }

  function readU32(bytes, offset) {
    return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, false);
  }

  function readU64(bytes, offset) {
    var view = new DataView(bytes.buffer, bytes.byteOffset + offset, 8);
    return BigInt(view.getUint32(0, false)) * 4294967296n + BigInt(view.getUint32(4, false));
  }

  function fourcc(bytes, offset) {
    return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
  }

  function isType(type) {
    if (!type || type.length !== 4) return false;
    var index;
    for (index = 0; index < 4; index += 1) {
      var code = type.charCodeAt(index);
      if (code < 0x20 || code > 0x7e) return false;
    }
    return true;
  }

  function asBytes(value) {
    if (value instanceof Uint8Array) return new Uint8Array(value);
    return new Uint8Array(value);
  }

  function headerAt(bytes, offset, limit) {
    if (offset + 8 > limit) return null;
    var size32 = readU32(bytes, offset);
    var type = fourcc(bytes, offset + 4);
    if (!isType(type)) throw fail("not ISO");
    var headerLen = 8;
    var size = size32;
    if (size32 === 1) {
      if (offset + 16 > limit) throw fail("not ISO");
      var big = readU64(bytes, offset + 8);
      if (big > BigInt(Number.MAX_SAFE_INTEGER)) throw fail("not a safe integer");
      size = Number(big);
      headerLen = 16;
      if (size < 16) throw fail("not ISO");
    } else if (size32 === 0) {
      size = limit - offset;
    } else if (size32 < 8) {
      throw fail("not ISO");
    }
    if (size < headerLen || offset + size > limit) throw fail("not ISO");
    return {
      type: type,
      size: size,
      headerLen: headerLen,
      start: offset,
      payload: offset + headerLen,
      end: offset + size
    };
  }

  function children(bytes, parent) {
    var list = [];
    var offset = parent.payload;
    while (offset + 8 <= parent.end) {
      var child = headerAt(bytes, offset, parent.end);
      if (!child) break;
      list.push(child);
      offset = child.end;
    }
    return list;
  }

  function findChild(bytes, parent, type) {
    var list = children(bytes, parent);
    var index;
    for (index = 0; index < list.length; index += 1) {
      if (list[index].type === type) return list[index];
    }
    return null;
  }

  function gcd(left, right) {
    var a = left < 0n ? -left : left;
    var b = right < 0n ? -right : right;
    while (b !== 0n) {
      var next = a % b;
      a = b;
      b = next;
    }
    return a;
  }

  function durationOf(durationUnits, timescale) {
    var scale = BigInt(timescale);
    var divisor = gcd(durationUnits, scale);
    var numerator = durationUnits / divisor;
    var denominator = scale / divisor;
    if (numerator > BigInt(Number.MAX_SAFE_INTEGER) || denominator > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw fail("not a safe integer");
    }
    return {
      seconds: Number(durationUnits) / timescale,
      exact: { numerator: Number(numerator), denominator: Number(denominator) }
    };
  }

  // The Importer's check. Pass: the moov parse succeeded, and the browser
  // plays the Clip or a playback copy Blob was made. Every other case fails.
  function check(facts) {
    var parsed = !!(facts && facts.parsed);
    var plays = !!(facts && facts.plays);
    var copy = facts && facts.copy;
    var hasCopy = typeof Blob !== "undefined" && copy instanceof Blob;
    if (parsed && (plays || hasCopy)) return { pass: true };
    var reason = (facts && facts.reason) || (parsed ? "not playable" : "not ready");
    return { pass: false, reason: reason };
  }

  function mediaHeader(bytes, mdhd) {
    var version = bytes[mdhd.payload];
    var timescale;
    var duration;
    if (version === 0) {
      if (mdhd.payload + 20 > mdhd.end) throw fail("not ISO");
      timescale = readU32(bytes, mdhd.payload + 12);
      duration = BigInt(readU32(bytes, mdhd.payload + 16));
    } else if (version === 1) {
      if (mdhd.payload + 32 > mdhd.end) throw fail("not ISO");
      timescale = readU32(bytes, mdhd.payload + 20);
      duration = readU64(bytes, mdhd.payload + 24);
    } else {
      throw fail("not ISO");
    }
    if (!timescale) throw fail("not ISO");
    return { timescale: timescale, duration: duration };
  }

  function rateFromStts(bytes, stts, header) {
    if (stts.payload + 8 > stts.end) throw fail("not ISO");
    var entryCount = readU32(bytes, stts.payload + 4);
    if (stts.payload + 8 + entryCount * 8 > stts.end) throw fail("not ISO");
    var frameCount = 0n;
    var durationUnits = 0n;
    var index;
    for (index = 0; index < entryCount; index += 1) {
      var at = stts.payload + 8 + index * 8;
      var count = BigInt(readU32(bytes, at));
      var delta = BigInt(readU32(bytes, at + 4));
      frameCount += count;
      durationUnits += count * delta;
    }
    if (frameCount > BigInt(Number.MAX_SAFE_INTEGER)) throw fail("not a safe integer");
    var frames = Number(frameCount);
    if (frames < 2) throw fail("fewer than 2 frames");
    if (durationUnits <= 0n) throw fail("not ISO");
    var timescale = header.timescale;
    var numerator = frameCount * BigInt(timescale);
    var denominator = durationUnits;
    var divisor = gcd(numerator, denominator);
    numerator /= divisor;
    denominator /= divisor;
    if (numerator > BigInt(Number.MAX_SAFE_INTEGER) || denominator > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw fail("not a safe integer");
    }
    if (denominator === 0n) throw fail("not ISO");
    // mdhd duration is the track duration ffprobe reports. The stts sum can
    // run a sample or two past it. Fall back to the stts sum when mdhd has none.
    var stated = header.duration > 0n ? header.duration : durationUnits;
    return {
      frameCount: frames,
      frameRate: { numerator: Number(numerator), denominator: Number(denominator) },
      durationUnits: durationUnits,
      timescale: timescale,
      duration: durationOf(stated, timescale)
    };
  }

  function timingFromTrak(bytes, trak, movieTimescale) {
    var mdia = findChild(bytes, trak, "mdia");
    if (!mdia) return null;
    var hdlr = findChild(bytes, mdia, "hdlr");
    if (!hdlr || hdlr.payload + 12 > hdlr.end) return null;
    if (fourcc(bytes, hdlr.payload + 8) !== "vide") return null;
    var mdhd = findChild(bytes, mdia, "mdhd");
    if (!mdhd) throw fail("not ISO");
    var minf = findChild(bytes, mdia, "minf");
    if (!minf) throw fail("not ISO");
    var stbl = findChild(bytes, minf, "stbl");
    if (!stbl) throw fail("not ISO");
    var stts = findChild(bytes, stbl, "stts");
    if (!stts) throw fail("not ISO");
    var header = mediaHeader(bytes, mdhd);
    var timing = rateFromStts(bytes, stts, header);
    // The Clip as it plays: only the frames inside the edit list's window
    // (PM, 5 Dec 2026: a trimmed Clip showed 736 samples, 715 frames).
    var presented = presentedCount(bytes, trak, stbl, stts, header.timescale, movieTimescale);
    timing.sampleCount = timing.frameCount;
    if (presented !== null && presented >= 2) timing.frameCount = presented;
    return timing;
  }

  function readI32(bytes, offset) {
    var value = readU32(bytes, offset);
    return value > 0x7fffffff ? value - 0x100000000 : value;
  }

  // The first edit with a media time: where presentation starts in the
  // track and how long it lasts, in the track's own units. null: no list.
  function editWindow(bytes, trak, mediaScale, movieScale) {
    var edts = findChild(bytes, trak, "edts");
    var elst = edts ? findChild(bytes, edts, "elst") : null;
    if (!elst || elst.payload + 8 > elst.end) return null;
    var version = bytes[elst.payload];
    var count = readU32(bytes, elst.payload + 4);
    var size = version === 1 ? 20 : 12;
    var index;
    for (index = 0; index < count; index += 1) {
      var at = elst.payload + 8 + index * size;
      if (at + size > elst.end) return null;
      var duration;
      var mediaTime;
      if (version === 1) {
        duration = Number(readU64(bytes, at));
        var high = readI32(bytes, at + 8);
        mediaTime = high * 4294967296 + readU32(bytes, at + 12);
      } else {
        duration = readU32(bytes, at);
        mediaTime = readI32(bytes, at + 4);
      }
      if (mediaTime >= 0) {
        return {
          start: mediaTime,
          length: duration > 0 && movieScale ? duration * mediaScale / movieScale : Infinity,
        };
      }
    }
    return null;
  }

  // Samples whose presentation starts inside the edit window, as a
  // browser's <video> and the Exporter present them. null: no edit list.
  function presentedCount(bytes, trak, stbl, stts, mediaScale, movieScale) {
    var edit = editWindow(bytes, trak, mediaScale, movieScale);
    if (!edit) return null;
    var deltas = [];
    var entries = readU32(bytes, stts.payload + 4);
    var index;
    var k;
    for (index = 0; index < entries; index += 1) {
      var at = stts.payload + 8 + index * 8;
      var n = readU32(bytes, at);
      var delta = readU32(bytes, at + 4);
      for (k = 0; k < n; k += 1) deltas.push(delta);
    }
    var offsets = null;
    var ctts = findChild(bytes, stbl, "ctts");
    if (ctts && ctts.payload + 8 <= ctts.end) {
      offsets = [];
      var cEntries = readU32(bytes, ctts.payload + 4);
      for (index = 0; index < cEntries; index += 1) {
        var cAt = ctts.payload + 8 + index * 8;
        if (cAt + 8 > ctts.end) break;
        var cn = readU32(bytes, cAt);
        var off = readI32(bytes, cAt + 4);
        for (k = 0; k < cn; k += 1) offsets.push(off);
      }
    }
    var tolerance = mediaScale / 1e6;
    var dts = 0;
    var count = 0;
    for (index = 0; index < deltas.length; index += 1) {
      var cts = dts + (offsets && index < offsets.length ? offsets[index] : 0);
      var shown = cts - edit.start;
      if (shown >= -tolerance && shown < edit.length - tolerance) count += 1;
      dts += deltas[index];
    }
    return count;
  }

  function movieTimescaleOf(bytes, moov) {
    var mvhd = findChild(bytes, moov, "mvhd");
    if (!mvhd) return 0;
    var version = bytes[mvhd.payload];
    var at = version === 1 ? mvhd.payload + 20 : mvhd.payload + 12;
    if (at + 4 > mvhd.end) return 0;
    return readU32(bytes, at);
  }

  function parseMoov(bytes) {
    var moov = headerAt(bytes, 0, bytes.length);
    if (!moov || moov.type !== "moov") throw fail("not ISO");
    var list = children(bytes, moov);
    var traks = [];
    var index;
    for (index = 0; index < list.length; index += 1) {
      if (list[index].type === "mvex") throw fail("fragmented");
      if (list[index].type === "trak") traks.push(list[index]);
    }
    for (index = 0; index < traks.length; index += 1) {
      var timing = timingFromTrak(bytes, traks[index], movieTimescaleOf(bytes, moov));
      if (timing) return timing;
    }
    throw fail("no vide track");
  }

  async function readExact(readRange, offset, length) {
    var bytes = asBytes(await readRange(offset, length));
    if (bytes.length !== length) throw fail("not ISO");
    return bytes;
  }

  async function headerFromRange(readRange, offset, fileSize) {
    var head = await readExact(readRange, offset, 8);
    var size32 = readU32(head, 0);
    var type = fourcc(head, 4);
    if (!isType(type)) throw fail("not ISO");
    if (size32 === 1) {
      var ext = await readExact(readRange, offset + 8, 8);
      var big = readU64(ext, 0);
      if (big > BigInt(Number.MAX_SAFE_INTEGER)) throw fail("not a safe integer");
      var size64 = Number(big);
      if (size64 < 16) throw fail("not ISO");
      if (offset + size64 > fileSize) throw fail("not ISO");
      return { type: type, size: size64, headerLen: 16 };
    }
    if (size32 === 0) {
      return { type: type, size: fileSize - offset, headerLen: 8 };
    }
    if (size32 < 8 || offset + size32 > fileSize) throw fail("not ISO");
    return { type: type, size: size32, headerLen: 8 };
  }

  async function readTiming(readRange, size) {
    if (!size || size < 8) throw fail("not ISO");
    var offset = 0;
    var moov = null;
    while (offset + 8 <= size) {
      var header = await headerFromRange(readRange, offset, size);
      if (header.type === "moov") {
        moov = await readExact(readRange, offset, header.size);
        break;
      }
      offset += header.size;
    }
    if (!moov) throw fail("no moov");
    return parseMoov(moov);
  }

  function readBlob(blob) {
    return readTiming(function (offset, length) {
      return blob.slice(offset, offset + length).arrayBuffer().then(function (buffer) {
        return new Uint8Array(buffer);
      });
    }, blob.size);
  }

  function release(video) {
    if (!video) return;
    try {
      video.pause();
    } catch (err) {
      // The probe element is already going away.
    }
    video.removeAttribute("src");
    try {
      video.load();
    } catch (err2) {
      // Nothing further to stop.
    }
  }

  function probeReason(video) {
    var err = video && video.error;
    if (err && err.code === 3) return "MEDIA_ERR_DECODE";
    if (err && err.code === 4) return "MEDIA_ERR_SRC_NOT_SUPPORTED";
    if (err) return "not playable";
    return "no loadeddata in 15 s";
  }

  function openProbe(url) {
    return new Promise(function (resolve) {
      var video = document.createElement("video");
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "");
      video.preload = "auto";
      var settled = false;
      function finish(result, reason) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        video.removeEventListener("loadeddata", onReady);
        video.removeEventListener("error", onError);
        if (!result) release(video);
        resolve({ video: result || null, reason: result ? null : reason });
      }
      function onReady() { finish(video, null); }
      function onError() { finish(null, probeReason(video)); }
      var timer = setTimeout(function () { finish(null, probeReason(video)); }, 15000);
      video.addEventListener("loadeddata", onReady);
      video.addEventListener("error", onError);
      video.src = url;
    });
  }

  function thumbnailOf(video, frameRate) {
    var width = 384;
    var height = Math.round(384 * video.videoHeight / video.videoWidth);
    if (!video.videoWidth || !video.videoHeight) {
      return Promise.reject(fail("not playable"));
    }
    var target = 0.5 * frameRate.denominator / frameRate.numerator;
    return new Promise(function (resolve, reject) {
      var painted = false;
      var timer = setTimeout(function () {
        reject(fail("not playable"));
      }, 8000);
      function paint() {
        if (painted) return;
        painted = true;
        clearTimeout(timer);
        var canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(video, 0, 0, width, height);
        canvas.toBlob(function (blob) {
          if (!blob) reject(fail("not playable"));
          else resolve(URL.createObjectURL(blob));
        }, "image/jpeg", 0.9);
      }
      function afterSeeked() {
        video.removeEventListener("seeked", afterSeeked);
        if (typeof video.requestVideoFrameCallback === "function") {
          var presented = false;
          video.requestVideoFrameCallback(function () {
            presented = true;
            paint();
          });
          // A detached probe may never be presented. The seeked frame is Frame 1.
          setTimeout(function () {
            if (!presented) paint();
          }, 300);
        } else {
          paint();
        }
      }
      video.addEventListener("seeked", afterSeeked);
      try {
        if (!video.seeking && Math.abs(video.currentTime - target) <= 0.0005 && video.readyState >= 2) {
          afterSeeked();
          return;
        }
        video.currentTime = target;
      } catch (err) {
        clearTimeout(timer);
        reject(fail("not playable"));
      }
    });
  }

  function metadataFrom(timing, width, height) {
    return Object.freeze({
      frameRate: Object.freeze({
        numerator: timing.frameRate.numerator,
        denominator: timing.frameRate.denominator
      }),
      frameCount: timing.frameCount,
      duration: Object.freeze({
        seconds: timing.duration.seconds,
        exact: Object.freeze({
          numerator: timing.duration.exact.numerator,
          denominator: timing.duration.exact.denominator
        })
      }),
      // The size the browser shows. videoWidth and videoHeight already
      // include a rotation, so a turned Clip is not stored on its side.
      pictureSize: Object.freeze({
        width: width,
        height: height
      })
    });
  }

  function pauseForTest() {
    var ms = 0;
    if (typeof window !== "undefined" && window.__intakeDelay) {
      ms = Number(window.__intakeDelay) || 0;
    }
    if (!ms) return Promise.resolve();
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function sameTiming(left, right) {
    return left.frameCount === right.frameCount
      && left.frameRate.numerator === right.frameRate.numerator
      && left.frameRate.denominator === right.frameRate.denominator;
  }

  function prepare(file, generation) {
    currentGeneration = generation;
    var urls = [];
    function drop() {
      var list = urls.splice(0, urls.length);
      list.forEach(function (url) {
        URL.revokeObjectURL(url);
      });
    }
    function rejectReason(reason) {
      drop();
      return Promise.reject(reason);
    }
    return (async function () {
      await pauseForTest();
      if (generation !== currentGeneration) return rejectReason("abandoned");
      var timing;
      try {
        timing = await readBlob(file);
      } catch (err) {
        var parsedGate = check({
          parsed: null,
          plays: false,
          copy: null,
          reason: err && err.message ? err.message : "not ready"
        });
        return rejectReason(parsedGate.reason);
      }
      if (generation !== currentGeneration) return rejectReason("abandoned");
      var src = URL.createObjectURL(file);
      urls.push(src);
      var probed = await openProbe(src);
      if (generation !== currentGeneration) return rejectReason("abandoned");
      var video = probed.video;
      if (!video) {
        var copy = await globalThis.PlaybackCopy.make(file, timing);
        if (generation !== currentGeneration) return rejectReason("abandoned");
        var copyGate = check({
          parsed: timing,
          plays: false,
          copy: copy,
          reason: probed.reason
        });
        if (!copyGate.pass) return rejectReason(copyGate.reason);
        drop();
        src = URL.createObjectURL(copy);
        urls.push(src);
        var copyTiming;
        try {
          copyTiming = await readBlob(copy);
        } catch (err2) {
          var copyParse = check({
            parsed: null,
            plays: false,
            copy: null,
            reason: err2 && err2.message ? err2.message : "not ready"
          });
          return rejectReason(copyParse.reason);
        }
        if (!sameTiming(timing, copyTiming)) return rejectReason("playback copy timing");
        probed = await openProbe(src);
        if (generation !== currentGeneration) return rejectReason("abandoned");
        video = probed.video;
        if (!video) {
          var copyPlay = check({
            parsed: timing,
            plays: false,
            copy: null,
            reason: probed.reason || "not playable"
          });
          return rejectReason(copyPlay.reason);
        }
      } else {
        var playGate = check({ parsed: timing, plays: true, copy: null });
        if (!playGate.pass) return rejectReason(playGate.reason || "not ready");
      }
      if (!video.videoWidth || !video.videoHeight) {
        release(video);
        var sizeGate = check({ parsed: timing, plays: false, copy: null, reason: "not playable" });
        return rejectReason(sizeGate.reason);
      }
      var metadata = metadataFrom(timing, video.videoWidth, video.videoHeight);
      var thumbnailUrl;
      try {
        thumbnailUrl = await thumbnailOf(video, timing.frameRate);
      } catch (err3) {
        release(video);
        return rejectReason(err3 && err3.message ? err3.message : "not ready");
      }
      release(video);
      if (generation !== currentGeneration) {
        URL.revokeObjectURL(thumbnailUrl);
        return rejectReason("abandoned");
      }
      urls.splice(0, urls.length);
      session.file = file;
      return {
        clipSource: Object.freeze({
          src: src,
          name: file.name,
          frameRate: Object.freeze({
            numerator: timing.frameRate.numerator,
            denominator: timing.frameRate.denominator
          }),
          frameCount: timing.frameCount,
          metadata: metadata
        }),
        thumbnailUrl: thumbnailUrl
      };
    })();
  }

  return {
    readTiming: readTiming,
    prepare: prepare,
    check: check,
    session: session
  };
}));
