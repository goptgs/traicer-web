/*
 * Exporter. Browser. Records one Traicer and hands it to the Customer
 * as a download of the .mp4.
 *
 * The recording is real time, through MediaRecorder. It adds no
 * dependency. The Clip is only read. Its picture shape is kept, with
 * no crop. The long side is at most MAX_LONG_SIDE. The Traicer keeps
 * the Clip's own sound. Nothing plays aloud: the sound goes only into
 * the recording.
 *
 * A hidden tab during the recording rejects "hidden". If this browser
 * cannot record an mp4, record() rejects "mp4-unsupported".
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

  function chooseMime() {
    if (!root.MediaRecorder || typeof root.MediaRecorder.isTypeSupported !== "function") return null;
    var index;
    for (index = 0; index < MIME_TYPES.length; index += 1) {
      if (root.MediaRecorder.isTypeSupported(MIME_TYPES[index])) return MIME_TYPES[index];
    }
    return null;
  }

  function wait(ms) {
    return new Promise(function (resolve) {
      root.setTimeout(resolve, ms);
    });
  }

  function indexOfAscii(bytes, needle) {
    var first = needle.charCodeAt(0);
    var length = needle.length;
    var limit = bytes.length - length;
    var index;
    var offset;
    for (index = 0; index <= limit; index += 1) {
      if (bytes[index] !== first) continue;
      for (offset = 1; offset < length; offset += 1) {
        if (bytes[index + offset] !== needle.charCodeAt(offset)) break;
      }
      if (offset === length) return index;
    }
    return -1;
  }

  function clipHasSound(src) {
    return root.fetch(src).then(function (response) {
      return response.arrayBuffer();
    }).then(function (buffer) {
      var bytes = new Uint8Array(buffer);
      return indexOfAscii(bytes, "soun") >= 0 || indexOfAscii(bytes, "mp4a") >= 0;
    }).catch(function () {
      return false;
    });
  }

  function whenReady(video) {
    if (video.readyState >= 2) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      function ok() {
        video.removeEventListener("loadeddata", ok);
        video.removeEventListener("error", bad);
        resolve();
      }
      function bad() {
        video.removeEventListener("loadeddata", ok);
        video.removeEventListener("error", bad);
        reject("clip-unreadable");
      }
      video.addEventListener("loadeddata", ok);
      video.addEventListener("error", bad);
    });
  }

  function seekTo(video, time) {
    if (video.readyState >= 2 && Math.abs(video.currentTime - time) < 1e-3) {
      return Promise.resolve();
    }
    return new Promise(function (resolve, reject) {
      function ok() {
        video.removeEventListener("seeked", ok);
        video.removeEventListener("error", bad);
        resolve();
      }
      function bad() {
        video.removeEventListener("seeked", ok);
        video.removeEventListener("error", bad);
        reject("seek");
      }
      video.addEventListener("seeked", ok);
      video.addEventListener("error", bad);
      try {
        video.currentTime = time;
      } catch (err) {
        bad();
      }
    });
  }

  function openVideo(src) {
    var video = root.document.createElement("video");
    video.setAttribute("playsinline", "");
    video.playsInline = true;
    video.preload = "auto";
    video.loop = false;
    video.muted = false;
    video.controls = false;
    video.style.position = "fixed";
    video.style.left = "0";
    video.style.top = "0";
    video.style.width = "2px";
    video.style.height = "2px";
    video.style.opacity = "0.01";
    video.style.pointerEvents = "none";
    video.style.zIndex = "-1";
    root.document.body.appendChild(video);
    video.src = src;
    return video;
  }

  function paintFrame(ctx, stream, traicer, picture, frame) {
    var width = picture.width;
    var height = picture.height;
    // The same animated Traice as the editor: drawn up to this frame, the
    // tip on the ball while it is tracked, whole after landing.
    var points = root.Renderer.styledPoints(traicer.flightFit, frame, traicer.handOff);
    var mapped = [];
    var index;
    ctx.drawImage(stream.video, 0, 0, width, height);
    for (index = 0; index < points.length; index += 1) {
      mapped.push([points[index].x * width, points[index].y * height, points[index].warm, points[index].near]);
    }
    root.TraiceStyle.strokeCanvas(ctx, mapped, root.TraiceStyle.scaleFor(width, height));
    var track = stream.canvas.getVideoTracks()[0];
    if (track && typeof track.requestFrame === "function") track.requestFrame();
  }

  function frameAt(mediaTime, rate, frameCount) {
    var frame = Math.floor(mediaTime * rate.numerator / rate.denominator + 1e-6) + 1;
    if (frame < 1) frame = 1;
    if (frame > frameCount) frame = frameCount;
    return frame;
  }

  /*
   * options.onProgress(percent), optional: 0 when recording starts, then
   * the share of the Clip recorded so far, as a whole percentage, then
   * 100 when the file is ready to save.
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
        /* progress must not stop the recording */
      }
    }
    if (!root.document || root.document.visibilityState === "hidden") {
      return Promise.reject("hidden");
    }
    var mime = chooseMime();
    if (!mime) return Promise.reject("mp4-unsupported");

    var picture = scaledPicture(traicer.clip.pictureSize);
    var rate = traicer.clip.frameRate;
    var frameCount = traicer.clip.frameCount;
    var video = null;
    var audioContext = null;
    var resumePromise;
    var destination;
    try {
      video = openVideo(traicer.clip.src);
      audioContext = new root.AudioContext();
      resumePromise = audioContext.resume();
      var source = audioContext.createMediaElementSource(video);
      destination = audioContext.createMediaStreamDestination();
      source.connect(destination);
      // In the Export click, so the Clip's sound can be recorded.
      var unlock = video.play();
      if (unlock && typeof unlock.catch === "function") unlock.catch(function () {});
    } catch (err) {
      if (video && video.parentNode) video.parentNode.removeChild(video);
      if (audioContext && audioContext.state !== "closed") audioContext.close().catch(function () {});
      return Promise.reject(err && err.message ? err.message : err);
    }

    var canvasStream = null;
    var recorder = null;
    var pump = 0;
    var cleaned = false;
    var hidden = false;
    var chunks = [];

    function onHidden() {
      if (root.document.visibilityState === "hidden") hidden = true;
    }
    root.document.addEventListener("visibilitychange", onHidden);

    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      if (pump) root.clearInterval(pump);
      root.document.removeEventListener("visibilitychange", onHidden);
      try { video.pause(); } catch (err) { /* already gone */ }
      video.removeAttribute("src");
      try { video.load(); } catch (err) { /* already gone */ }
      if (video.parentNode) video.parentNode.removeChild(video);
      if (canvasStream) {
        canvasStream.getTracks().forEach(function (track) {
          try { track.stop(); } catch (err) { /* already stopped */ }
        });
      }
      if (audioContext && audioContext.state !== "closed") {
        audioContext.close().catch(function () {});
      }
    }

    function fail(reason) {
      if (recorder && recorder.state === "recording") {
        try { recorder.stop(); } catch (err) { /* encoder already closed */ }
      }
      cleanup();
      return Promise.reject(reason);
    }

    var soundPromise = clipHasSound(traicer.clip.src);
    var limit = (frameCount * rate.denominator / rate.numerator) * 1000 + 8000;

    return Promise.all([whenReady(video), resumePromise, soundPromise]).then(function (ready) {
      if (hidden || root.document.visibilityState === "hidden") return fail("hidden");
      var hasSound = ready[2];
      var canvas = root.document.createElement("canvas");
      canvas.width = picture.width;
      canvas.height = picture.height;
      var ctx = canvas.getContext("2d", { alpha: false });
      canvasStream = canvas.captureStream(0);
      if (hasSound) {
        destination.stream.getAudioTracks().forEach(function (track) {
          canvasStream.addTrack(track);
        });
      }
      var bits = Math.round(0.15 * picture.width * picture.height * 30);
      recorder = new root.MediaRecorder(canvasStream, {
        mimeType: mime,
        videoBitsPerSecond: bits,
      });
      recorder.addEventListener("dataavailable", function (event) {
        if (event.data && event.data.size > 0) chunks.push(event.data);
      });
      var stopped = new Promise(function (resolve, reject) {
        recorder.addEventListener("stop", function () { resolve(); });
        recorder.addEventListener("error", function (event) {
          var reason = "record-error";
          if (event.error && event.error.message) reason = event.error.message;
          reject(reason);
        });
      });
      stopped.catch(function () {});

      var drawing = {
        video: video,
        canvas: canvasStream,
      };

      function drawAt(mediaTime, full) {
        var frame = full ? frameCount : frameAt(mediaTime, rate, frameCount);
        paintFrame(ctx, drawing, traicer, picture, frame);
      }

      return seekTo(video, 0.5 * rate.denominator / rate.numerator).then(function () {
        if (hidden || root.document.visibilityState === "hidden") return fail("hidden");
        recorder.start();
        report(0);
        var duration = frameCount * rate.denominator / rate.numerator;
        // The gesture already called play(). A second call is only needed
        // when that one never started. Seeking does not need a new gesture.
        var playPromise = video.paused ? video.play() : Promise.resolve();
        var latestTime = 0;
        var seenFrame = false;
        var clipEnded = false;
        var lastDrawAt = 0;
        function capture(full) {
          var now = Date.now();
          // This Chrome presents the Clip at about 48Hz. A second capture of
          // the latest presented frame keeps the file near 60Hz, which is
          // what the frame check asks for.
          if (!full && now - lastDrawAt < 12) return;
          lastDrawAt = now;
          drawAt(latestTime, full);
        }
        pump = root.setInterval(function () {
          if (!seenFrame || hidden || root.document.visibilityState === "hidden") return;
          capture(clipEnded);
        }, 16);
        var presented = new Promise(function (resolve, reject) {
          var handle = 0;
          var done = false;
          var timer = root.setTimeout(function () { finish("timed-out"); }, limit);
          function finish(err) {
            if (done) return;
            done = true;
            root.clearTimeout(timer);
            video.removeEventListener("ended", onEnded);
            if (handle && typeof video.cancelVideoFrameCallback === "function") {
              try { video.cancelVideoFrameCallback(handle); } catch (errCancel) { /* already done */ }
            }
            if (err) reject(err);
            else resolve();
          }
          function onFrame(now, metadata) {
            if (done) return;
            if (hidden || root.document.visibilityState === "hidden") {
              finish("hidden");
              return;
            }
            if (!video.ended) handle = video.requestVideoFrameCallback(onFrame);
            latestTime = metadata && typeof metadata.mediaTime === "number" ? metadata.mediaTime : video.currentTime;
            if (duration > 0) report(Math.min(99, 100 * latestTime / duration));
            seenFrame = true;
            capture(false);
          }
          function onEnded() {
            if (hidden || root.document.visibilityState === "hidden") {
              finish("hidden");
              return;
            }
            clipEnded = true;
            capture(true);
            finish(null);
          }
          video.addEventListener("ended", onEnded);
          if (typeof video.requestVideoFrameCallback !== "function") {
            finish("no-frame-callback");
            return;
          }
          handle = video.requestVideoFrameCallback(onFrame);
        });
        return Promise.resolve(playPromise).then(function () {
          return presented;
        }).then(function () {
          if (hidden || root.document.visibilityState === "hidden") return fail("hidden");
          return wait(150).then(function () {
            if (hidden || root.document.visibilityState === "hidden") return fail("hidden");
            if (pump) {
              root.clearInterval(pump);
              pump = 0;
            }
            if (recorder.state !== "inactive") recorder.stop();
            return stopped;
          });
        }).then(function () {
          var blob = new root.Blob(chunks, { type: "video/mp4" });
          if (!blob.size) return fail("empty");
          cleanup();
          report(100);
          return blob;
        });
      });
    }).catch(function (reason) {
      if (recorder && recorder.state === "recording") {
        try { recorder.stop(); } catch (err) { /* encoder already closed */ }
      }
      cleanup();
      return Promise.reject(reason);
    });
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
    record: record,
    download: download,
  };
}));
