/*
 * Intake for the Customer's Clip (T-02a).
 *
 * Reads the frame count and the stated average frame rate from an ISO base
 * media file (MP4, MOV, M4V) in the browser. Only box headers and the moov
 * box are read. The file is not modified.
 *
 * prepare(file, generation) runs the read, asks whether the browser can play
 * the file, and (when it can) draws Frame 1 as the Thumbnail.
 * PlaybackCopy.make is the seam for a later playback copy. It is not built here.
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

  function timescaleOf(bytes, mdhd) {
    var version = bytes[mdhd.payload];
    var timescale;
    if (version === 0) {
      if (mdhd.payload + 16 > mdhd.end) throw fail("not ISO");
      timescale = readU32(bytes, mdhd.payload + 12);
    } else if (version === 1) {
      if (mdhd.payload + 24 > mdhd.end) throw fail("not ISO");
      timescale = readU32(bytes, mdhd.payload + 20);
    } else {
      throw fail("not ISO");
    }
    if (!timescale) throw fail("not ISO");
    return timescale;
  }

  function rateFromStts(bytes, stts, timescale) {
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
    var numerator = frameCount * BigInt(timescale);
    var denominator = durationUnits;
    var divisor = gcd(numerator, denominator);
    numerator /= divisor;
    denominator /= divisor;
    if (numerator > BigInt(Number.MAX_SAFE_INTEGER) || denominator > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw fail("not a safe integer");
    }
    if (denominator === 0n) throw fail("not ISO");
    return {
      frameCount: frames,
      frameRate: { numerator: Number(numerator), denominator: Number(denominator) }
    };
  }

  function timingFromTrak(bytes, trak) {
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
    return rateFromStts(bytes, stts, timescaleOf(bytes, mdhd));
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
      var timing = timingFromTrak(bytes, traks[index]);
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

  function openProbe(url) {
    return new Promise(function (resolve) {
      var video = document.createElement("video");
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "");
      video.preload = "auto";
      var settled = false;
      function finish(result) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        video.removeEventListener("loadeddata", onReady);
        video.removeEventListener("error", onError);
        if (!result) release(video);
        resolve(result);
      }
      function onReady() { finish(video); }
      function onError() { finish(null); }
      var timer = setTimeout(function () { finish(null); }, 15000);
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
        return rejectReason(err && err.message ? err.message : "not ready");
      }
      if (generation !== currentGeneration) return rejectReason("abandoned");
      var src = URL.createObjectURL(file);
      urls.push(src);
      var video = await openProbe(src);
      if (generation !== currentGeneration) return rejectReason("abandoned");
      if (!video) {
        var copy = await globalThis.PlaybackCopy.make(file, timing);
        if (generation !== currentGeneration) return rejectReason("abandoned");
        if (!copy) return rejectReason("not playable");
        drop();
        src = URL.createObjectURL(copy);
        urls.push(src);
        var copyTiming;
        try {
          copyTiming = await readBlob(copy);
        } catch (err) {
          return rejectReason(err && err.message ? err.message : "not ready");
        }
        if (!sameTiming(timing, copyTiming)) return rejectReason("playback copy timing");
        video = await openProbe(src);
        if (generation !== currentGeneration) return rejectReason("abandoned");
        if (!video) return rejectReason("not playable");
      }
      var thumbnailUrl;
      try {
        thumbnailUrl = await thumbnailOf(video, timing.frameRate);
      } catch (err) {
        release(video);
        return rejectReason(err && err.message ? err.message : "not ready");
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
          frameCount: timing.frameCount
        }),
        thumbnailUrl: thumbnailUrl
      };
    })();
  }

  return {
    readTiming: readTiming,
    prepare: prepare,
    session: session
  };
}));
