# T-02a contradictions and choices

Prepared 30 Nov 2026, about 2:50 PM ET. Built against:
- TASKS.md `f1191820…b734` (PM-verified; T-02a is lines 155–176). TASKS.md on disk is now `fd6ada1b…e996` (Architect, "2:41 PM ET", not PM-verified to my knowledge); its T-02a text is byte-identical;
- FLOWS.md `591122ca…5784`;
- ENTITY.md `5e9c2c41…2288`.

Rule (PM): ask only when something is truly ambiguous. Otherwise make the cheap, reversible choice and note it in the PR.

## BLOCKER

**B1. How the playback copy is made (T 171: "When the browser cannot play the Clip as handed in, a playback copy is made locally").** The ticket decides *that* a copy is made. *How* is not cheap or easily reversed, so it needs a PM ruling. The rest of T-02a goes ahead now, with an empty seam (BRIEF §4 R6).

What I checked on the box (2:44 PM ET, Chrome via Playwright 1.58.2, `channel: 'chrome'`):
- H.264 in .mp4 and in .mov **play**.
- HEVC 10-bit .mp4 and ProRes .mov **do not play** (`MEDIA_ERR_SRC_NOT_SUPPORTED`).
- WebCodecs `VideoDecoder.isConfigSupported` is **false** for HEVC (`hvc1` Main and Main 10). An H.264 `VideoEncoder` is supported.

So on a browser that can't play the file, WebCodecs can't decode it either (both use the same platform decoders). The only client-side way to decode is a software decoder compiled to WebAssembly, in practice ffmpeg.wasm:
- `@ffmpeg/core` 0.12.10 is **GPL-2.0-or-later**, about 65 MB unpacked (npm). It would have to be self-hosted on Pages or loaded from a CDN. A CDN means a third-party request from the Customer's browser, which every C1 test so far forbids.
- `@ffmpeg/core-mt` (faster) needs `SharedArrayBuffer`, which needs COOP/COEP response headers. **GitHub Pages cannot set them.**
- I have **not measured** single-thread speed. Software HEVC decode plus H.264 encode in wasm is expected to run well below real time, so a 12-second 120 fps Clip could take minutes. Under ruling 22, screen A would sit there as drawn, with no feedback, for that whole time.
- ffmpeg.wasm holds input and output in memory, so a large raw Clip may fail outright.

Options for the PM:
- **(a) Recommended for now:** ship T-02a for browser-playable Clips (H.264 MP4/MOV). An unplayable Clip leaves screen A as drawn. Once T-02b lands, its check fails because no copy can be made, and the "can't be read" line shows (F 321, ruling 24). Cheap and reversible. It narrows the confirmed default T 171 until a copy method is chosen.
- **(b)** ffmpeg.wasm single-thread, self-hosted, GPL. Adds the licence question for a PTGS product, about 65 MB, and a wait of possibly minutes.
- **(c)** A custom LGPL ffmpeg.wasm build (decoders only), with WebCodecs H.264 encode and a small MIT MP4 muxer. Avoids x264/x265 GPL, but means building ffmpeg.wasm from source. Not cheap.

Whether Jim's own raw Amelia Clip needs a copy at all is unknown from the allowed sources: its codec isn't in the spec, and I didn't open `/workspace/tracer`. If it's H.264, option (a) covers the Test Clip.

UI: none needed for any option. Ruling 22 (F 312) says screen A stays as drawn while the Clip is read or copied, and "the Designer may draw a waiting state later". So no loading or error UI is invented here.

## CHOICE (proceed; list each in the PR body)

**CH1. Pinned TASKS is f1191820, not the newer fd6ada1b.** fd6ada1b isn't PM-verified to my knowledge, and its T-02a section is byte-identical. If the PM verifies fd6ada1b, nothing in this brief changes.

**CH2. Frame count and average rate are read in the browser by a small ISO-BMFF reader written for this repo** (`moov` → first `vide` trak → `mdhd` timescale + `stts` sums). No mp4box.js (BSD-3, about 2.5 MB) and no server ffprobe.
- Reason: the site is static, the ticket says "read from the Customer's Clip", and the reader is about 100 lines.
- It matched ffprobe's `avg_frame_rate`/`nb_frames` on seven files on the box, including moov-at-end, audio-first, VFR, .mov, HEVC, ProRes and the Amelia playable copy.
- Reversible: swap in a library later.

**CH3. "Average frame rate" = frames ÷ the video track's sample duration (Σ stts).** That is what ffprobe reports as `avg_frame_rate`, and the closest thing an MP4 has to a "stated" average (MP4 has no separate average-rate field). Frame n is still shown at `(n − 1 + 0.5) / rate` (T-03). In a variable-rate Clip that is the average-rate position, not necessarily the nth coded frame (T 172 accepts this). Edit lists (`elst`) are left to the browser's own playback timeline.

**CH4. Containers other than MP4/MOV/M4V, and fragmented MP4, are "not ready".** Screen A stays (R7). WebM/MKV state no frame count, and counting would mean demuxing the whole file. Phone and action-camera footage is MP4/MOV. T-02b's line will cover these cases. Reversible.

**CH5. A Clip with fewer than 2 frames is not ready.** The timeline maps frames over `frameCount − 1`, and Hang Time needs two different frames.

**CH6. Not ready is silent on screen** (R7). That follows T 174: the "can't be read" line is T-02b. One `console.info("Clip not ready:", reason)` is kept for tests and the live proof, and the Customer doesn't see it. Until T-02b, a Customer who picks an unplayable file sees nothing happen. That gap closes with T-02b, the next ticket.

**CH7. A later choice wins** while an earlier one is still being read. Reason: only UPLOAD is visible, and the Customer may simply choose again. No queue, no second Clip.

**CH8. The proof-Clip path is retired.**
- No `HEAD media/clip.mp4`, and the app never requests `media/clip.mp4`.
- The T-01 still fallback (M21/H11/MT9) is no longer a Customer path, and those tests become "cancel the chooser".
- The template, including the Amelia still and Thumbnail JPEGs it names, is untouched. The still is hidden as soon as the video attaches (PR #7 behaviour), and the Thumbnail `href` is replaced before the editor is shown.
- Reversible: the files stay in the repo.

**CH9. A test-only delay hook, `window.__intakeDelay` (ms).** `prepare` honours it only when it is set, the way `__testingShowFrame` is a test hook. It lets I3/I9 see screen A held while "reading" without a large fixture. It has no effect in normal use.

**CH10. Thumbnail is a 384 px-wide JPEG of Frame 1, from a canvas, held as a blob URL.** The drawn tile is 96×54, and 384 px keeps it sharp at 4×. The tile's existing `slice` crop applies, so a non-16:9 Clip is centre-cropped as drawn.

**CH11. `accept="video/*"`** on the chooser. Cheap filter. The OS may still let any file through, and R2/R3 decide readiness.

**CH12. Tests edited** (BRIEF §6): screen-a's "no file picker" guard, and editor.spec's `filePicker === false`, `input` count 0 and `video` count 0. Those assertions encoded T-01's "UPLOAD shows the editor, no picker" (T-01a/T-01), which the confirmed default T 169 / F 310 replaces. Screen A's markup and copy assertions are unchanged.

**CH13. Version drift.** If TASKS, FLOWS or ENTITY changes before the PR opens, re-check T-02a (T 155–176), F 309–313 and F 321.
