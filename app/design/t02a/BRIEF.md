# T-02a build brief: Customer loads their own Clip

Prepared 30 Nov 2026, about 2:50 PM ET (America/New_York), for the cloud coding agent building T-02a in `goptgs/traicer-web`.
If you hit something this brief does not cover, stop and report it. Do not improvise. **Read `CONTRADICTIONS.md` B1 first: the playback copy is not built in this PR. Build the seam for it only (§4 R6).**

---

## 0. Sources (verified on the box, 30 Nov 2026)

| File | sha256 | Note |
|---|---|---|
| TASKS.md (governing) | `f11918200ec695c158ebb1848ccfffa50b8393fd3ad2c29dddff70b85742b734` | PM-verified 2:55 PM ET. T-02a is lines 155–176; T-02b 178–190. Saved alone as `spec/T-02a.f1191820.txt`. |
| TASKS.md (on disk now) | `fd6ada1b935d650cd9cb102b9f672eca7b4c33f7f97eb0187a7433b58e8fe996` | Architect revision "2:41 PM ET", **not PM-verified** to my knowledge. Its T-02a text (lines 154–175) is **byte-identical** to f1191820; it changes T-07/T-08/T-10–T-13 only. Kept as `spec/TASKS.fd6ada1b.md` for reference. |
| FLOWS.md | `591122ca03d6054c9f52f35eb1189014113d64621089c889de25d49aeec05784` | Unchanged since T-05 / T-09a. |
| ENTITY.md | `5e9c2c41d3bf7b7e08dca99cd072e7bf8ebd52f7aff6f03a6ef2748886e12288` | Unchanged since T-05 / T-09a. |
| Base branch | `cursor/t-09a-marking-time-f475` | **Does not exist yet** (404 at 2:45 PM ET). See §7. |
| T-05 branch | `cursor/t-05-handoff-f475` head `275c042f22b9e0fc24d7cbfdf2aa73edcda577c9`, PR #8 | Exists. The code facts in this brief are read from it. |
| `<main id="screen-a">…</main>` substring | `9b34d980e0b226469341f96448c35bbbbc3154fdb4eca24812c52d7fd2508b4e` | Must stay byte-identical. |

Verified frames used:
- `s3_f01.png` `c3b00cd5…6d14366` (screen A; Test E1). It stays exactly as drawn while the Clip is read (F 312).
- `s3_editor.png` `7d6d3675…ee323` / `.svg` `f4046c16…7859` (Test S3-Editor). The editor as drawn, with the Customer's Clip in the Clip window and its first frame in the Thumbnail tile.
- `s3_marking.png` `49985809…` and `s3_marking_flow.png` `33b625f1…` (T-03), unchanged.

Line references: **T** = TASKS.md f1191820, **F** = FLOWS.md 591122ca, **E** = ENTITY.md 5e9c2c41.

**Branch and PR.** Branch from the head of `cursor/t-09a-marking-time-f475`. Name it `cursor/t-02a-own-clip-f475`. Open a new PR. Say in the PR body that it sits on the T-09a PR → PR #8 (T-05) → PR #7 → PR #6. Do not merge any PR. Put B1 and every CHOICE from `CONTRADICTIONS.md` in the PR body.

**Sources rule (Jim, 2:20 PM ET, as relayed by the PM).** Use only this brief, the locked spec, the verified frames and the `goptgs/traicer-web` history. No earlier prototype code, renders or flight models. No new npm runtime dependency (CH2).

## 1. Goal

The Customer hands **their own Clip** to the Importer from UPLOAD on screen A, and marks it as in T-03 (T 163–167; F 33, F 35; F 51 Test S3-H1).

- UPLOAD opens **the browser's own file chooser**, for **one file**. No TrAIcer-drawn picker, drop zone or new screen (T 169–170).
- While the Clip is read, **screen A stays exactly as drawn**. The editor opens when the Clip is ready (T 164; F 312, ruling 22).
- The editor shows **that Clip** in the Clip window (Test S3-Editor, F 57), and its **Thumbnail is its first frame** (T 165; F 311, ruling 21), in the drawn tile.
- The **frame rate and frame count are read from the Customer's Clip**. They replace the built-in 120000/1001 and 1382 of the proof Clip (T 159, T 166; F 92). For a variable frame rate, the file's stated **average** frame rate is used to count frames (T 172).
- **The Clip itself is not modified** (T 167; E 216 invariant 1). A playback copy, if one is ever made, is for playback only and is not the Clip of record (T 167, T 171) — **not built here; see B1**.
- **Session only** (T 173; OPEN 11). Nothing is stored or sent anywhere. A reload returns to screen A with no Clip.
- **No Token** (Test C1, F 241).

Not on this ticket, and not invented (T 174): the Importer's check, Metadata, the "can't be read" line (all T-02b), a waiting state (the Designer may draw one later), a Batch, Add, delete, a second Clip, Token, Export, Style, Traice, Flight Fit.

## 2. Locked language

- **Clip** (the Customer's file, the Clip of record), **Thumbnail** (never Preview), **Importer**, **Intake**, **playback copy** (never "the Clip"; it is not the Clip of record), **Metadata** (T-02b only; don't name T-02a's values Metadata in code or UI).
- **Traice** / **Traicer** / **TrAIcer** as before; **Token**, never Credit.
- The four mark names exactly; **Marking Assistant**, **Flight Modeller** (two l's).
- Never: "upload preview", "import preview", "Library", "Vault", "media library", "trace", "Exported Video".

## 3. Frames and coordinates

| Item | App coordinates |
|---|---|
| UPLOAD (`#upload`, inside `<main id="screen-a">`) | x=566, y=468, w=148, h=48; centre **(640, 492)** |
| Clip window | x=152, y=88, w=768, h=432; video `object-fit: cover` (T-03, unchanged) |
| Thumbnail tile image (template line 127) | `<image href="media/s3_editor_jim_thumbnail.jpg" x=26 y=94 w=96 h=54 preserveAspectRatio="xMidYMid slice">` in `#thumbnail-tile` |
| Timeline | `x(f) = 196 + 712 × (f − 1) / (frameCount − 1)`, y=556 — **frameCount is now per Clip** |

Nothing new is drawn. The only DOM changes the Customer can see are the Customer's picture in the Clip window and in the Thumbnail tile, both where the frame draws them.

## 4. Behaviour rules

R1. **UPLOAD opens the browser's own chooser** (T 169–170).
- `index.html` script (not inside `<main id="screen-a">`) creates one `<input type="file" id="clip-file" accept="video/*" hidden>` and appends it to `<body>`. No `multiple`. No `capture`. No `<form>`.
- The UPLOAD click handler sets `input.value = ""` then calls `input.click()`. It no longer clones the editor.
- Choosing nothing (cancel) changes nothing: screen A stays as drawn.
- Remove the `HEAD media/clip.mp4` probe and the `clipFileReady` flag. The app never requests `media/clip.mp4` again. Update the `#upload` CSS comment ("It does not open a file picker") to "T-02a: activating it opens the browser's own file chooser for one Clip." That comment is in `<style>`, outside `<main>`.

R2. **Reading the frame count and average frame rate in the browser** (T 166, T 172). No server, no ffprobe, no upload. New `src/clip-intake.js` (UMD; global `ClipIntake`; works in Node for tests) reads the file's ISO base media boxes (MP4 / MOV / M4V), touching only box headers and the `moov` box via `file.slice(a, b).arrayBuffer()`, so a large file is never read whole:
1. Walk top-level boxes from offset 0: 32-bit size + 4-char type; size 1 means a 64-bit size follows; size 0 means "to end of file". Skip `mdat` without reading it. Find `moov` (it may be first or last).
2. In `moov`, take the **first `trak` whose `mdia/hdlr` handler type is `vide`** (audio tracks may come first).
3. `mdia/mdhd`: `timescale` (version 0: bytes 12–15 of the payload; version 1: bytes 20–23).
4. `mdia/minf/stbl/stts`: for each entry (`sample_count`, `sample_delta`): **frameCount = Σ sample_count**; **durationUnits = Σ sample_count × sample_delta** (BigInt).
5. **Average frame rate = frameCount × timescale / durationUnits**, reduced by gcd, as `{ numerator, denominator }`. Both must be safe integers.
6. Return `{ frameCount, frameRate }`.
- This is the same "average frame rate" and frame count ffprobe reports (`avg_frame_rate`, `nb_frames`). Checked on the box at 2:44 PM ET against ffprobe on seven files: H.264 MP4 with moov at end and with faststart (1382 frames, 120000/1001), a variable-rate MP4 (360 frames, 21600/241), H.264 in .mov, HEVC 10-bit MP4, ProRes .mov, and the Amelia playable copy (1382, 120000/1001). All matched.
- **Not ready** (throws a `ClipIntake` error, R7) when: there is no `moov`; there is no `vide` track; `moov` has `mvex` (a fragmented MP4, where `stts` is empty) (CH4); `frameCount < 2` (the timeline needs two frames; CH5); or a number is not a safe integer. Non-ISO containers (WebM, MKV, AVI) are not ready (CH4).

R3. **Can the browser play it?** After R2 passes: `url = URL.createObjectURL(file)`; a detached, muted `<video preload="auto" playsinline>` with `src = url`. Ready to play = `loadeddata` fires. Not playable = `error` with `MEDIA_ERR_SRC_NOT_SUPPORTED` (4) or `MEDIA_ERR_DECODE` (3), or no `loadeddata` within 15 s. A not-playable Clip goes to R6.

R4. **Thumbnail = first frame** (T 165; F 311). Seek the probe video to Frame 1 (`0.5 × denominator / numerator`, the T-03 rule), wait for `seeked` and then `requestVideoFrameCallback` (fallback: `seeked` alone). Draw it on a canvas **384 px wide**, height `round(384 × videoHeight / videoWidth)`, then `canvas.toBlob(…, "image/jpeg", 0.9)` → `thumbnailUrl = URL.createObjectURL(blob)`. On the cloned editor fragment, **before it is appended**, set the tile `<image>` `href` to `thumbnailUrl`. The tile's own `preserveAspectRatio="xMidYMid slice"` does the drawn crop. Do not change the template.

R5. **Ready → editor** (T 164; F 312).
- Screen A stays as drawn, untouched, until R2–R4 have all finished. Then, in one step: clone the template, set the Thumbnail href, append, hide screen A, call `startMarkingEditor(clipSource)`.
- `clipSource` is frozen `{ src: url, name: file.name, frameRate, frameCount }`. The `File` object itself is kept in the intake's session state as the Clip of record and never written to.
- If the Customer picks another file before the first is ready, the later choice wins. The earlier one is abandoned (object URLs revoked, nothing shown). A generation counter decides this (CH7).
- After the editor opens there is no way back to screen A except reload, as today.

R6. **The playback-copy seam (B1).** New `src/playback-copy.js` (UMD; global `PlaybackCopy`) exports `make(file, timing) → Promise<Blob | null>`. **In this PR it resolves `null`**, with a header comment: "A playback copy is not made yet. Method waits on the PM (T-02a B1)." When R3 says not playable, call it. If it resolves null, the Clip is not ready (R7). The shape after B1 is decided: when it resolves a Blob, use `URL.createObjectURL(blob)` as `src`, re-read its timing by R2, and require **the same frameCount and frameRate** as the Clip of record, or the Clip is not ready. Do not add any decoder, encoder, wasm or CDN script.

R7. **Not ready: screen A stays, and nothing else happens** (T 164, T 174; F 312). Revoke any object URLs. No message, no line, no colour, no spinner, no console error (one `console.info("Clip not ready:", reason)` is allowed for the Builder's proof; CH6). The "can't be read" line is T-02b's (F 313, F 342). Screen A's DOM must be byte-identical after a failed choice to before it.

R8. **Per-Clip frame timing replaces the constants** (T 159, T 166).
In `src/editor-ui.js` (as on the T-05 branch, which has 20 uses of the two constants):
- Remove `var FRAME_RATE = …` and `var FRAME_COUNT = …`. Every use reads `state.frameRate` / `state.frameCount`, set from `clipSource` in `startMarkingEditor`. This covers `frameToX`, `xToFrame`, `frameMediaTime`, `frameFromMediaTime`, `stopOnLast`, `showFrame`, `watchPlay`, the play timer's `gap`, the `timeupdate` end check and `clipReference()`.
- `createClip({ frameRate: state.frameRate })` (T-04 already takes a rational; no change to `marking-assistant.js`).
- `attachVideo` sets `video.src = state.src` (not `"media/clip.mp4"`). Keep its `error` fallback as is.
- `clipReference()` (T-05) returns `src: state.src`, `frameRate: state.frameRate`, `frameCount: state.frameCount`, `pictureSize` as now. Its keys do not change.
- `startMarkingEditor(clipSource)` takes the object. If it gets anything else, it throws "T-02a: startMarkingEditor needs the Customer's Clip."
- Update the header comment: "Frame rate and frame count are read from the Customer's Clip at Intake (T-02a): the stated average frame rate, frames counted from Frame 1."
- T-09a's `state.markingTime` is untouched. Upload time is excluded because the editor and its record do not exist until the Clip is ready (E 208).

R9. **The Clip is not modified** (T 167; E 216). Never write to, re-encode, trim or re-wrap the `File`. Only `slice().arrayBuffer()` reads and an object URL. The bytes the Customer chose are the Clip of record.

R10. **Session only, nothing leaves the browser** (T 173; OPEN 11; Test C1). No localStorage, sessionStorage, cookies, IndexedDB, Cache API or service worker. No request carries the file. No POST or PUT. Reload → screen A, no Clip.

R11. **What stays.** T-03 marking, T-04, T-05 hand-off and T-09a Marking Time behave exactly as before, now on the Customer's Clip.

## 5. Code layout

- **New `src/clip-intake.js`.** R2 parser (pure, takes `readRange(offset, length) → Promise<Uint8Array>` and `size`), plus the browser `prepare(file, generation)` that runs R2 → R3 → (R6) → R4 and resolves `{ clipSource, thumbnailUrl }` or rejects with a reason string. No DOM writes except detached video/canvas.
- **New `src/playback-copy.js`.** R6 seam only.
- **`index.html`.** `loadLocalScript("src/clip-intake.js"); loadLocalScript("src/playback-copy.js");` right after the `marking-time.js` line, before `editor-ui.js`. Replace the UPLOAD handler and remove the HEAD probe (R1, R5). Do not touch `<main id="screen-a">`. Do not touch `<template id="editor-template">`.
- **`src/editor-ui.js`.** Only R8.
- **`.gitignore`.** Add `test-clips/`.
- **Do not touch** `src/marking-assistant.js`, `src/hand-off.js`, `src/flight-modeller.js`, `src/marking-time.js`, `tools/static-server.js`. Leave `media/s3_editor_jim_*.jpg` in the repo (the template still names them; CH8).
- **`CHANGELOG.md`.** Add a T-02a section in the house style.

## 6. Existing tests that must change (and only these)

T-02a supersedes the T-01/T-01a "no file picker" behaviour (confirmed default, T 168–169; F 310) and the built-in proof Clip (T 159). So:

| File | Change |
|---|---|
| `tests/screen-a.spec.js` | Remove the `page.on('filechooser', … throw …)` guard. Everything else unchanged (screen A still exact). Rename the test's "UPLOAD stays here" to "UPLOAD opens the browser's own file chooser". |
| `tests/editor.spec.js` | Open the editor through the chooser (helper below) with `test-clips/c1382.mp4`. `filePicker` must now be **true**. `input, form` count: exactly one, `input#clip-file[type=file]` with `hidden`, outside `#screen-editor`, no `multiple`. `video` count: 1. The editor text list `EDITOR_TEXT` is unchanged. |
| `tests/marking.spec.js`, `tests/hand-off.spec.js`, `tests/marking-time.spec.js` | `beforeAll` writes the synthetic Clip to `test-clips/c1382.mp4` instead of `media/clip.mp4`. `openEditor` uses `openWithClip(page, 'test-clips/c1382.mp4')`. All marking assertions keep their values (the synthetic Clip is still 1382 frames at 120000/1001). |
| `M21` (marking), `H11` (hand-off), `MT9` (marking-time) — the "no `media/clip.mp4`" fallback | Rewrite each as "cancel the chooser: screen A stays, no editor, nothing sent, Marking Time not started". The T-01 still fallback no longer exists as a Customer path (CH8). |
| `tests/hand-off.spec.js` H3 | `r.Clip.src` starts with `blob:http://127.0.0.1:4173/`; `frameRate` `{120000,1001}`, `frameCount` 1382, `pictureSize` 1280×720 unchanged. The "bytes identical" step compares `test-clips/c1382.mp4` before/after. |

Shared helper (put it in `tests/helpers/clip.js` and import it):

```js
async function openWithClip(page, file) {
  await page.goto('/');
  const chooser = page.waitForEvent('filechooser');
  await page.mouse.click(640, 492);              // UPLOAD, real mouse
  const fc = await chooser;
  expect(fc.isMultiple()).toBe(false);
  await fc.setFiles(file);
  await expect(page.locator('#screen-editor')).toBeVisible({ timeout: 20000 });
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator('#frame-indicator')).toHaveText('Frame 1');
}
```

## 7. Depending on code not built yet

- `cursor/t-09a-marking-time-f475` returned **404** at 2:45 PM ET. T-02a only needs from T-09a: the `marking-time.js` load line (for ordering) and its tests (MT9 rewrite, `openEditor` change). If T-09a's real code differs from `/workspace/traicer-t09a/BRIEF.md`, adapt only those two points and say so in the PR body.
- T-05 is real (PR #8, `275c042`): `clipReference()` and `afterMarksChange()` exist as in its brief, with `src: "media/clip.mp4"` and the two constants. R8 is written against that code.
- **Before writing code, check out the real T-09a head and confirm** `FRAME_RATE`/`FRAME_COUNT` are still the only frame-timing source in `editor-ui.js`. If something else hard-codes 1382 or 120000/1001 in `src/`, list it and convert it the same way. If it's in a module this brief says not to touch, stop and report.

## 8. Acceptance tests

### Node (`test/clip-intake.test.js`)

Fixtures are made in `before()` with ffmpeg into `test-clips/` (gitignored). Expected values come from ffprobe at test time (`-select_streams v:0 -show_entries stream=avg_frame_rate,nb_frames`), and the parser must match them exactly.

| Fixture | ffmpeg | Expected |
|---|---|---|
| `c1382.mp4` | the marking.spec recipe (testsrc2 1280×720 @120000/1001, 1382 frames, faststart) | 1382, {120000, 1001} |
| `moov-end-audio-first.mp4` | testsrc2 640×360 @30000/1001, 240 frames, plus `sine` AAC, `-t 8.008`; `-map 1:a -map 0:v`; **no** faststart | 240, {30000, 1001}; video track found though audio is first; `moov` after `mdat` |
| `vfr.mp4` | testsrc2 640×360 rate 120, 360 frames, `-vf "setpts='if(lt(N,120),N/60,2+(N-120)/120)/TB'" -fps_mode passthrough -video_track_timescale 120` | 360, {21600, 241} (as ffprobe) |
| `h264.mov` | `c1382.mp4` with `-c copy` to .mov | 1382, {120000, 1001} |
| `portrait.mp4` | testsrc2 720×1280 @60, 60 frames | 60, {60, 1} |
| `fragmented.mp4` | `c1382.mp4` `-c copy -movflags frag_keyframe+empty_moov` | throws "fragmented" |
| `not-a-video.mp4` | 4 KB of text | throws "not ISO" |
| `one-frame.mp4` | 1 frame | throws "fewer than 2 frames" |
| `c1382.webm` | VP9 WebM, 30 frames | throws "not ISO" (CH4) |

Also: a 64-bit `largesize` box header is parsed (unit test on a hand-built buffer); `readRange` is never asked for bytes inside `mdat` (count the calls on `moov-end-audio-first.mp4`: total bytes read < 5% of the file); `playback-copy.js` `make()` resolves `null`; the sources of `clip-intake.js` and `playback-copy.js` contain none of `fetch(`, `XMLHttpRequest`, `localStorage`, `indexedDB`, `WebAssembly`, `ffmpeg`, `Token`, `Credit`, `Preview`.

### Playwright (`tests/intake.spec.js`, real `page.mouse` on UPLOAD, the browser's real `filechooser` event)

Same fixtures (made in `beforeAll` if missing), plus `hevc10.mp4` (`-c:v libx265 -pix_fmt yuv420p10le -tag:v hvc1`, 120 frames; box Chrome cannot play it). If the runner's ffmpeg lacks libx265, `test.skip` that case with the reason in the output.

| # | Name | Covers | Steps and pass condition |
|---|---|---|---|
| I1 | `T02a-S3-H1 UPLOAD opens the browser's own chooser, one file` | T 169–170; F 310 | `page.goto('/')`; `waitForEvent('filechooser')`; `page.mouse.click(640, 492)`. Pass: the event fires; `isMultiple()` false; `#clip-file` has `accept="video/*"`, no `multiple`; it is not inside `#screen-a`; screen-a substring sha256 = `9b34d980…8b4e`; no `#screen-editor` yet. |
| I2 | `T02a-cancel changes nothing` | R1 | Open the chooser and `setFiles([])`. Pass: screen A visible, `#screen-a` outerHTML identical to before, no `#screen-editor`, no request other than page load. |
| I3 | `T02a-F312 screen A stays as drawn until the Clip is ready` | T 164; F 312 | Before choosing, set `window.__intakeDelay = 1500` so `prepare` resolves 1500 ms late (test hook, CH9). Choose `c1382.mp4`. At 500 ms and 1200 ms: screenshot equals the screen A screenshot taken before the click (pixel-exact on the 1280×800 page), and `#screen-editor` count 0. Then the editor appears. Save `proof/t02a/i3-screen-a-while-reading.png`. |
| I4 | `T02a-S3-Editor the Customer's Clip in the Clip window` | F 57; T 163 | `openWithClip(c1382.mp4)`. Pass: `#clip-video` `src` starts `blob:`; `currentSrc` equals it; `videoWidth` 1280; the frame indicator reads Frame 1; the burned frame number in the window reads 1 (same pixel check as marking.spec). `EDITOR_TEXT` unchanged. No request for `media/clip.mp4` (collect requests). Save `proof/t02a/i4-editor-own-clip.png`. |
| I5 | `T02a-F311 the Thumbnail is the first frame` | T 165; F 311 | After I4: the tile `<image>` `href` starts `blob:`; not `media/s3_editor_jim_thumbnail.jpg`. In-page, load that href into an `Image`, draw it to a canvas, and compare to Frame 1 drawn from the video at 384 px: mean abs pixel difference < 6/255. Repeat on `portrait.mp4`: the tile shows the centre crop (slice). Save `proof/t02a/i5-thumbnail-frame1.png` (crop of the tile at 4×). |
| I6 | `T02a-T166 frame count and rate come from the Clip` | T 166; F 92 | `openWithClip(moov-end-audio-first.mp4)`. Pass: clicking the timeline end `page.mouse.click(908, 556)` shows `Frame 240`; play to the end stops on Frame 240; `MarkingHandOff`-path: place all four (IT via Mark this frame at Frame 31, LM at Frame 121; spots by `page.mouse.click`); `FlightModeller.received[0].Clip.frameRate` `{30000,1001}`, `frameCount` 240; `#hang-line-1` reads `3.0 s` (90 frames × 1001/30000 = 3.003 s). |
| I7 | `T02a-T172 variable frame rate: the average is used` | T 172 | `openWithClip(vfr.mp4)`. Pass: last frame is Frame 360; `received[0].Clip.frameRate` deep-equals the ffprobe value `{21600, 241}`; marking IT at Frame 1 and LM at Frame 181 shows Hang Time `(180 × 241 / 21600).toFixed(1)` = `2.0 s`. |
| I8 | `T02a-R7 a Clip that isn't ready leaves screen A as drawn` | T 164, T 174; R7; B1 | For each of `hevc10.mp4` (playable: no; copy: null), `not-a-video.mp4`, `fragmented.mp4`, `c1382.webm`: choose it. Wait until `console.info` "Clip not ready:" arrives. Pass: no `#screen-editor`; `#screen-a` outerHTML byte-identical to before; the page screenshot equals screen A; no new text node anywhere. Then choose `c1382.mp4` with the same input: the editor opens (screen A was not stuck). |
| I9 | `T02a-later choice wins` | R5; CH7 | With `__intakeDelay = 1500`, choose `moov-end-audio-first.mp4`, then within 300 ms reopen the chooser via UPLOAD and choose `c1382.mp4`. Pass: exactly one `#screen-editor`; its last frame is 1382, not 240. |
| I10 | `T02a-E216 the Clip is not modified` | T 167; E 216 | sha256 of `test-clips/c1382.mp4` before; run I4 and place all four marks; play to end. Pass: sha256 identical after. No request has a body. |
| I11 | `T02a-C1 session only, no Token` | T 173; Test C1; R10 | After I4: localStorage, sessionStorage, cookie empty; `indexedDB.databases()` `[]`; `caches.keys()` `[]`; `navigator.serviceWorker.getRegistrations()` `[]`; every request URL starts `http://127.0.0.1:4173/`, none POST/PUT; editor text has no Token/Credit/Export/Preview/Metadata. Reload → screen A exact (as screen-a.spec), no editor. |
| I12 | `T02a-T-03/T-05/T-09a still hold on the Customer's Clip` | R11 | On `c1382.mp4` via the chooser: place LL, IT 189, IBP, LM 477 with real mouse. Pass: `received` length 1 with frames 189/477; `#hang-line-1` `2.4 s`; `__markingTime().started` true and `milliseconds` < 300 right after the first mark (Intake time excluded, E 208). |

**Run:** `npm ci && npx playwright install chrome` (if needed), then `node --test test/ && npx playwright test`. Report the counts. All T-03/T-05/T-09a tests pass after the §6 edits.

## 9. Proof to produce (`proof/t02a/`, committed; **no video, no fixture clips**)

`i3-screen-a-while-reading.png`, `i4-editor-own-clip.png`, `i5-thumbnail-frame1.png`, `i8-not-ready.json` (reason per fixture), `timing.json` (parser vs ffprobe for every fixture), `test-results.txt`. `git ls-files '*.mp4' '*.mov' '*.webm'` prints nothing.

The Builder separately proves T-02a live in the box browser on `http://127.0.0.1:4174/` by choosing the Amelia H1 S1 playable copy through the real chooser dialog: screen A unchanged while reading, the editor with Jim's first frame as the Thumbnail, the last frame 1382, Hang Time from real marks. Not the cloud agent's job.

## 10. Out of scope

- The playback copy itself (B1): no ffmpeg.wasm, no WebCodecs transcode, no muxer, no CDN.
- T-02b: the Importer's check, Metadata (duration, picture size as Metadata), the "can't be read" line.
- A waiting state, progress, spinner or message of any kind.
- Drag and drop; more than one file; a Batch; Add; delete; choosing a second Clip from the editor.
- Reading per-frame times for VFR (T-04 supports `frameTimes`, but T 172 says use the average).
- Storage; keeping the Clip across a reload.
- Any change to T-04, T-05, T-09a modules, Story 4, Token, Export, Style, Traice, Flight Fit.
