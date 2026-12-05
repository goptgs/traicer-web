/*
 * Reads one frame of the Clip the editor already handed in.
 * Browser only. The same object URL. Nothing is copied and nothing is revoked.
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

  function open(clip) {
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

  return {
    open: open,
  };
}));
