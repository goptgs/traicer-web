**Stacked on PR #23** (`cursor/physics-flight-f475`) at `9c4ecfe`. Merge #23 first. **Do not merge this PR without Jim's review.**

## Update 5 Dec 2026, afternoon (head `6729271`)
**Flight Fit, option A (PM ruling: physics, not a look-fit).** The ball is on the ground at Hang Time: the ground rule is in effect hard (500/m² against px², was 2) and the search walks 240 steps (was 120). With the landing term, the ball on the ground at Hang Time is pictured on the Landing Spot, so the fitted camera tilt always puts the Landing Spot on the ground, below the horizon. No extra parameter. Everglades H10S1 (driver from behind): before, at 4.3 s the physics missed the mark by 103 px (dragged by the blend) and at the estimate it finished 2.4 m up with the Landing Spot above the fitted horizon; now 4.3 s / 5.5 s land within 0.05 / 0.86 px (4K) on the ground (gap −0.002 / −0.022 m), track RMS 3.1 / 3.6 px, apex 11.0% / 13.7% of picture height above the landing, estimate 4.8 s. New regression test (H10S1 at 4.3 and 5.5 s): ground and horizon, endpoint ≤2% at Hang Time, rise then fall, no kink, apex ≥10%. **Review & Adjust:** after any change the preview replays from Impact Timing until the Traice has completely gone (landing + Fade off after + fade), then pauses; marks and tabs hidden while it plays; progress only in the panel (on-video "Working out your Traice…" removed); the 'Drag to move' graphic removed, so the panel holds only the step's instruction text; the rail shows the Clip's file name; new panel and upload copy. Fade off after unchanged. Export under screen recording (item 8) dropped by the PM. Unit 91/91; Playwright 131/131. See CHANGELOG. **Do not merge without Jim's review.**

## Update 5 Dec 2026 (head `924776c`)
Flow v2 per Jim's 5 Dec rulings and the designer's `editor_v2b` + `mark_drag` mockups. Tabs **Ball at Impact · Landing Spot · Review & Adjust · Export** sit on the top edge of the picture (one framed unit); one click per mark; Review & Adjust adjusts only Initial Ball Position, Impact Timing (select the ball mark, then ‹ ›), Landing Location, Hang Time and **Fade off after** (1.0 s, 0–3 s). "Fix the ball track" is removed. Marks are hollow rings with a gapped 1 px crosshair, a move tab outside the ring, a 2× lens while dragging, and arrow-key nudges of 1 source px. There's one **Export** button in the tools row ("Uses 1 Token"); the Export tab stays dimmed until an Export starts. No Sound toggle (the first user Play unmutes). The frame count is now the presented frames (edit list). The line after an Export now comes from the same decision as the Token (fixes the 08:52 report). Under screen recording, the Export changes to the software encoder on WebCodecs when encoder throughput is below half the Clip rate (probe flags `&hwencoder=slow|off`, README). Re-traice after a drag: ~75 ms. Unit 89/89 then; Playwright 127 passed, 1 failed (T10-H, a timing flake under load: passes 3/3 alone and 13/13 in its spec), 2 did not run. See CHANGELOG. **Do not merge without Jim's review.**


Flow v2 follows `BUILDER-BRIEF-flow-v2.md` (spec v7: ENTITY rulings 48–54, FLOWS S3-FlowV2 and rulings 55–60, DOMAIN §0). It also includes **Jim's PM scope change of 4 Dec, 8:24 AM ET**, which overrides the brief where the two conflict.

## Steps (what changed)
The Marks rail, its Move/Clear selection, the place hint, "any order" marking and the clickable Impact Timing tick are all removed. In their place is a four-step header in the top bar: **1 Ball at impact · 2 Landing · 3 Watch · 4 Export**. You can reopen a checked step. You can't open a step you haven't reached yet.

1. **Ball at impact.** Step to the first struck frame and click the ball. **"Set ball at impact (frame N)"** commits Initial Ball Position and Impact Timing together. Marking Time starts on this commit.
2. **Landing.** Click the landing spot, then **Create Traice**. Create Traice is enabled once Landing Location is set, and Hang Time is **not** required. Nothing goes to the Flight Modeller before Create Traice.
3. **Watch.** The Flight Modeller tracks the ball automatically from Impact Timing + 1, using the existing BallTracker unchanged. Progress shows as "Making your Traice… N%". The Traice then autoplays from Impact Timing, and the tracked positions are shown as dots.
   - **Click fallback.** It starts when tracking finds fewer than 3 positions, or when you choose **"Fix the ball track"**. You click the ball and the Clip auto-steps one frame per click. **"Done – ball no longer visible"** is enabled at ≥3 clicks, and pressing it refits.
   - **Hang Time** is estimated by the Flight Modeller from the track and Landing Location. The Hang Time field is pre-filled and labelled **"Hang Time (estimated)"**. It takes 0.1–10 s in 0.1 s steps. Changing it refits and redraws, and the label changes to **"Hang Time"**.
   - **"Continue to Export"** moves on to step 4.
4. **Export.** The button at the top right reads **"Export (1 Token)"** when the Export would cost a Token, and plain "Export" for a free copy. A real recording percentage is shown while it exports. Token, copy and unavailable-Export rules are unchanged.

**Look (ruling 58).**
- A warm gradient runs red-orange at impact to yellow at the apex.
- The line tapers with perspective, using log depth from the fit's profile.
- It has a soft glow and no markers.
- The Exported Traicer draws the same animated Traice as the editor.
- On canvas, the glow is blurred once per frame and segments are batched into runs, so Export keeps real time.

## Acceptance criteria (updated for the 8:24 AM ET change; in `tests/flow-v2.spec.js`)
- The four-step header is there and there is no rail. Step 1's button is disabled until the ball is clicked. A pending click is not committed until **Set ball at impact**.
- **Create Traice** is disabled until Landing Location is set, then enabled. No Hang Time is needed.
- Watch shows progress, then plays from Impact Timing (frames ≥ IT, drawn-to ≤ frame). There are as many dots as tracked positions. "Hang Time (estimated)" is pre-filled. "Fix the ball track" is present.
- Nothing is drawn before Impact Timing. The Traice grows with the playhead and the tip sits on the tracked ball. Playing from mid-flight doesn't jump. Play at the end restarts from Impact Timing. The complete Traice holds after landing.
- Pressing Hang Time ▲ refits: the label becomes "Hang Time" and the end frame moves.
- Fix: "Click the ball", then a correction with auto-step, then Done, then a refit with the corrected position kept.
- Fewer than 3 tracked positions (forced empty track): "Click the ball", Done disabled under 3 clicks, then a Traice with an estimated Hang Time.
- Redo: an unchanged step 1 keeps the later steps. A new Landing Location withdraws the Traice and unchecks Watch/Export. A Hang Time you entered is kept.
- Export: the file is named `2026.09.26 Amelia Hole 1 Shot 1 TrAIcer v1.mp4`, a percentage is shown, and 10 Tokens become 9. The Clip file's sha is unchanged.

## Clip used for the e2e
`local-media/2026.09.26 Amelia Hole 1 Shot 1 CLIP.mp4` (raw Clip, **not committed**; `local-media/` and `test-clips/` are gitignored).
- `tests/flow-v2.spec.js` skips if the Clip is missing. Override the path with `FLOWV2_CLIP`.
- Test marks in editor coordinates: Initial Ball Position (501, 336), Impact Timing frame 318, Landing Location (623, 294). **The Landing Location is a bot-placed test mark, not Jim's.**
- Result:
  - Track: 40 positions (frames 319–361), 39 used.
  - Mode: track. RMS 3.16 px.
  - Launch: 64.3 m/s, 19.5°, 5,681 rpm backspin, 604 rpm sidespin.
  - **Estimated Hang Time: 7.0 s**; one ▲ step gives 7.1 s, ending at frame 1169.
- These are numbers from the fit only. Whether the Traice looks right is for Jim to judge by eye.

## 3 vs 4 positions (track-led fit)
The Flight Fit from PR #23 is reused, not rewritten. Its `MIN_TRACK = 4` is unchanged, and launch, spin and camera bounds are unchanged.
- The click fallback needs **3** positions (`MIN_POSITIONS = 3` in hand-off).
- **Exactly 3 clicked positions therefore take the "marks" fallback** (`params.mode === "marks"`). The 3 points still go into the solve, but the blend to Landing Location starts at Impact Timing.
- 4 or more positions give a track-led fit.
- `tests/flight-fit.spec.js` asserts this.

## Hang Time estimate (caveat)
`estimateHang` lives inside `flight-fit.js`.
- It runs the existing `fit()` over a 0.5–10 s grid, then refines in 0.1 s steps, scoring blend gap + RMS.
- It never estimates shorter than the last tracked frame.
- It costs about 0.2–0.7 s.
- On synthetic flights it was off by 0.05–1.2 s.
- On Amelia with the bot-placed Landing Location the score is flat: 5–7.5 s all score within about 20 px, and the physics never reaches the LL (a gap of ≥179 px at every hang). **So 7.0 s is only weakly determined.** A real Landing Location from Jim may change this a lot. Per the PM ("stop and report rather than a long detour"), I've reported it here rather than tuning further.

## Batch flags (item 6: still page-wide)
- Step state, pending click, fix mode, tracked positions and the `hangEstimated` flag all live on the Clip object (`clip.flow`, `clip.trackedBallPositions`, `clip.hangEstimated`), so they're ready per-Clip for Batch.
- Still page-global, as before: `lastExport`, the Token cashier and the `exporting` flag. These need per-Clip handling when Batch lands.

## Landing Moment / Hang Time: resolved
- Resolved by **Jim's 8:24 AM ET call (4 Dec)**: Landing Moment is gone (ENTITY 61–64). Hang Time is the Flight Modeller's estimate, and the Customer can adjust it.
- No code, UI, storage, test or copy asks for a Landing Moment or stores one. The last remnants (test helpers and proof tools that took a landing frame) were removed in `dd03439`; they now take a Hang Time or use the estimate.

## Deviations and choices to review
- **Copy: approved as written.** The Landing/Watch/Export instructions, "Continue to Export", "Making your Traice… N%", "Exporting… N%", "Click the ball".
- **Hand-off record:**
  - Create Traice sends Initial Ball Position, Impact Timing, Landing Location and the Clip.
  - "Hang Time" is included only once it's on the Clip, with `estimated: true/false`.
  - "Tracked Ball Positions" (picture fractions, frames > IT, with a `corrected` flag) are included only when there are ≥3.
- **Token rule, confirmed:** fixing the track before the first Export is free (the first Export costs its one Token as usual). After an Export, a changed Traicer, including a corrected track, costs 1 Token to export again; an unchanged copy stays free. `ExportRules.traicerKey` includes Tracked Ball Positions, so a corrected track counts as changed. No code change was needed. A unit test was added in `test/export-rules.test.js` (`6e3c3ac`).
- **Flight Fit additions** (no rewrite): Customer-corrected positions are kept through outlier dropping, plus `estimateHang`.
- **Tip snap:** the drawn tip sits on the tracked or clicked ball on that frame, but only within 24 picture px of the fitted line. When the fit is far from the track, the tip stays on the line so there's no visible kink. On the synthetic arc the baseline fit has an RMS of 57 px.
- **Redo behaviour:**
  - Changing step 1 or the Landing Location drops an *estimated* Hang Time but keeps one you entered.
  - The Traice stays drawn while you fix the track.
  - **The "Click the ball" fallback never interrupts Play.** If tracking finishes with fewer than 3 positions while the Clip is playing, the ask waits: Play carries on and the prompt shows. A click while playing only stops on the frame to click, and stores nothing. The next click stores a position (`7115fba`, marking.spec **M28**).
- **Test hooks:** `window.__noAutoplay` (new), plus the existing `__forceEmptyTrack`, `__modelDelay` and `__startTokens`.
- **Proof:** regenerated proof files from older tickets were reverted. Only new flow-v2 proof files were added under `proof/t03` and `proof/t05`.

## Export frame rate and resolution (finding only, no fix built)
**Resolution.** The Export keeps the Clip's aspect ratio but caps the long side at 1920 (`MAX_LONG_SIDE`, even dimensions). So a 1080p Clip stays 1920×1080, but a 4K Clip is exported at 1920×1080.

**Frame rate.** The Export does **not** keep the Clip's 119.88 fps.
- It is a real-time `MediaRecorder` capture of a canvas. A frame is drawn on each `requestVideoFrameCallback` plus a 16 ms pump, so the output is variable frame rate, at whatever rate the browser paints.
- ffprobe's `r_frame_rate 30000/1` is a timebase artefact of Chrome's VFR MP4, not the rate.
- Measured on Jim's H2S2 Clip (1920×1080, 119.88 fps, 1049 frames, 8.750 s), in headless Chrome on the bot box: **1920×1080, about 30 fps** (Exports so far: 263 frames in 8.907 s ≈ 29.5 fps; 269 in 8.883 s ≈ 30.3 fps; 280 in 8.947 s ≈ 31.3 fps at `7b8b6b7`). That is about one source frame in four, and 0.13–0.16 s longer than the Clip. Frame-matching puts the Export 0.03–0.06 s ahead of the source through the flight. A headed desktop Chrome usually paints nearer 60 Hz.

**What keeping both would cost, and the options:**
1. **Keep as is:** ~30–60 fps VFR, real time, no new dependencies. Slow motion and 4K are lost.
2. **WebCodecs, frame-exact:** demux (mp4box.js), `VideoDecoder`, draw the Traice per source frame, `VideoEncoder` at the source timestamps (119.88), then mux (mp4-muxer). About 100 KB of dependencies and a rework of the exporter. Not tied to real time: about 1–3× the Clip length at 1080p. 1080p120 and 4K encode depend on the device's hardware (some machines can't encode 4K H.264/HEVC). Full frame rate and resolution are kept.
3. **Seek each frame + MediaRecorder:** frame-exact, but MediaRecorder still stamps in real time, so it needs a remux (ffmpeg.wasm, ~25 MB) and is slow.
4. **Server-side ffmpeg render:** exact and fast on any device, but it needs a backend and an upload of the Clip.

Keeping 4K as well means 4× the pixels: bigger files and slower encodes, and the real-time recorder (option 1) would drop frames.

## Ball track and Flight Fit fixes (PM review of the first Amelia H2S2 side-by-side, 9:59 AM ET)
**What was wrong.** Burning the 57 tracked positions onto frames 168–228 showed the track was on the **club head** from frame 168, then on the shaft and the golfer's arm. It was never on the ball. The ball goes almost straight up from (922, 662) to about (933, 380) by frame 184. Contact sheets are in `/workspace/traicer-flowv2-proof/amelia/track-check/before-fix/` and `after-fix/`.

**BallTracker** (`80f813e`):
- **Launch:** of the moving white blobs, take the one **farthest from the seed** that is about as strong and as big as the ball at rest, and that has risen or moved clear of its spot. The ball leaves the face faster than the club head (smash factor), and ball-plus-club or club-head blobs are too big.
- **Following:**
  - a gate around the prediction;
  - nearness leads over size (√weight);
  - the centre is taken within 2 ball radii of the moving part, so a touching shaft can't drag it;
  - a fainter rise counts once gated (the far ball against the sky);
  - a followed ball can't fade below 15% of its last rise in one frame (`7b8b6b7`), so a one-pixel noise speck near the prediction after the ball has gone isn't taken.
- **Result on Amelia H2S2:** 15 positions on the ball, frames 168–183. Then the ball is a 2–4 px speck and is lost; that is a detection limit at 1080p.

**Flight Fit** (`80f813e`, `d0861d1`). Bounds, lens and RK4 are unchanged.
- In track mode a second solve adds the Landing Location at Hang Time as a soft condition. It is kept when it comes down nearer the Landing Location **and** its track RMS is at most 6 px worse. Otherwise the track leads and the blend closes the gap, as in PR #23.
- **Why 6 px:** with 3 px the landed fit was rejected once the clicks snapped to editor pixels (8.0 vs 4.6 px).
- Grid seeds now include draw/fade (±1200 rpm) and aim (±8°). Nelder–Mead runs from the 6 best seeds. Before, sidespin was seeded only at +300 rpm, so the hook this shot needs was never found.
- The Hang Time estimate never runs past the end of the Clip.
- The marks fallback (fewer than 4 positions) keeps the PR #23 search exactly: one grid start and 55 iterations (`7b8b6b7`). The wider search found a lower-cost marks fit that was still rising at landing.

**What the physics can and can't do here.** Results with the landed solve per Hang Time:

| Hang Time | RMS on track | Landing gap | Notes |
|---|---|---|---|
| 4.4 s (≈ STP's) | 13–15 px | 5–9 px | |
| 6.6–7.3 s | 6–8 px | 1–3 px | |
| any, track-only | 2.5–4.6 px | 66–120 px | doesn't come down on the spot |

- Every landed solution sits near the **sidespin bound (−1,400 to −1,500 rpm)**. The ball rises slightly right of the Initial Ball Position, then comes down about 70 px left. The ±1,500 rpm bound and the un-modelled camera roll are the likely limits. Bounds were not changed.

New unit tests:
- a white club head beside the ball at launch (it fails on the old tracker);
- a hooking shot whose fitted flight lands within 10 px (it fails on the old fit).

## Modeller speed (Create Traice → Traice drawn), profiled in headless Chrome
| Clip encoding | Total | Frame seek+decode+draw | Tracker compute | Hang Time estimate |
|---|---|---|---|---|
| H2S2 1080p, GOP 12 (same as Jim's H.264) | **4.1 s** | 2.66 s (20 reads × 133 ms) | 0.08 s | 1.24 s |
| H2S2 1080p, GOP 250 (my first re-encode) | 15.9 s | 14.6 s (21 × 694 ms) | 0.08 s | 1.08 s |

- The first run's 49 s was 65 reads (the club-head track ran on to frame 228) at about 750 ms each, on the GOP-250 file.
- Each `FrameReader` seek makes Chrome decode from the previous keyframe, so the cost per frame grows with the keyframe interval. The RK4 step (48 steps in the search, 0.004 s for the final flight) and the Nelder–Mead iterations are not the bottleneck. The estimate is about 29 Hang Times × 2 solves.
- **Under 5 s on this clip (GOP 12).** It is not under 5 s for long-GOP files. A camera original (4K HEVC, 1 s GOP) will be slower still.
- **Proposed plan (not built; it is a decode-pipeline change):**
  1. Decode the frames from Impact Timing forward once, in order: WebCodecs `VideoDecoder` on demuxed samples (mp4box.js), or a slow-play `requestVideoFrameCallback` capture with a seek fallback.
  2. Downscale 4K to 1080p for tracking.
  3. Run the estimate in a Worker, so the first draw can show while the refine finishes.

## Proof run on Jim's H2S2 Clip (real clicks, same clicks as the first run)
Tool: `node tools/proof-flow.js`. Outputs are in `/workspace/traicer-flowv2-proof/amelia/` (not in the repo). The first, failed run is kept in `previous-run-failed/`.
- **Clip note:** `amelia-h2s2-1080-h264.mp4` already has STP's Traice burned into it (it is STP's output re-encoded). So the run uses a clean 1080p H.264, GOP 12, made from the raw `2026.09.26 Amelia Hole 2 Shot 2 CLIP.mp4`: its first 1049 frames, frame-aligned with STP's output.
  - A reference run on the burned-in file is in `jim-file-stp-trace-burned-in/`: 68 positions to frame 236, likely following STP's drawn line.
- Ball at impact: frame 167, ball at (0.480, 0.613). Landing Location (0.444, 0.400). The app stores the clicks on the editor grid: (920, 660) and (850, 430) picture px.
- **Track:** 15 positions on the ball (frames 168–183), 0 outliers. Mode: track. **RMS 6.8 px.**
- **Landing error 2.6 px** (picture). The physics flight itself comes down on the Landing Location; the blend closes 2.6 px.
- **Hang Time (estimated) 6.6 s**, landing frame 958. STP's line finishes at about frame 700 (≈ 4.4 s hang). Our Traice is still descending when STP's has landed.
- **Apex:** in the picture at frame 373, y ≈ 243 px (STP's is about 227). World apex at frame 569.
- Launch 69.2 m/s at 13.9°, backspin 5,823 rpm, sidespin −1,470 rpm (near the bound), direction −1.8°. Camera 1.55 m, pitch −8.6°.
- Modeller 3.6 s in the proof run at `7b8b6b7` (4.1 s in the profile). The fit is identical to the run at `d0861d1`.
- Side-by-side: ours left, STP right, each 960 wide, ours shifted +0.034 s; frame-matching puts both sides within about 0.03 s of the source through the flight.
- Whether the Traice looks right is for Jim to judge by eye.

## Hang Time estimate fix (PM ruling, 4 Dec 2026, 3:32 PM ET) — `9628636`
**Root cause.** With the lens fixed at 70° vertical, a 4–5 s hooking iron shot needed more curve than the ±1,500 rpm sidespin bound allows. The fit aimed left to make up for it, which left 12–15 px of error on the track, so 6.6 s scored best (9.4 vs 16.7 at 4.6 s). A defect also hid the shorter times: when the fit that lands on the mark was more than 6 px worse than the track-only fit, the estimate scored the track-only fit, which missed by 66–126 px.

**Changes** (`src/flight-fit.js`; sidespin bound and camera roll unchanged):
- **Lens is a camera setting:** `LENS_VERTICAL_FOV = 43` (degrees, default until Jim confirms; exported as `FlightFitModel.LENS_VERTICAL_FOV`). No UI.
- **Defect fix:** the fit that lands on the mark is kept when its track RMS is ≤ 6 px worse **or ≤ 8 px** (`TRACK_RMS_LIMIT_PX`). The landed solve also starts from the track-only solution. Track-mode grid seeds take the camera pitch that puts the Initial Ball Position on the ground (at 4 m and 12 m) for this lens.
- **Mild prior:** among Hang Times scoring within 1.5 px of the best (`HANG_TIE_PX`) with RMS ≤ 8 px, the one nearest 4.5 s (`HANG_PRIOR_SECONDS`) is taken; at equal distance, the better score. A clearly better score always wins.

**Amelia H2S2** (clean 1080p, same clicks, no manual edit): **estimate 4.5 s**, landing frame 706 (STP ≈ 700). RMS 4.51 px, 0 outliers, landing gap 0.56 px. Picture apex frame 315, y ≈ 252, in the picture. Launch 55.5 m/s at 8.5°, backspin 6,416, sidespin −1,328, direction −0.6°; camera 0.80 m, pitch −5.0°. Modeller 3.8 s. Click jitter of ±1 editor px gives 4.5 s every time (RMS 3.9–5.0).

**Caveat:** at 43° the score is flat over about 3.8–6.7 s (4.7–6.5 px), so on a short track the prior picks the time. A synthetic 6.7 s shot also estimates 4.5 s. A longer track, or a confirmed lens, would let the evidence decide.

**Proof:** `/workspace/traicer-flowv2-proof/amelia-hang-fix/` (export, `side-by-side.mp4`, `side-by-side-our-landing.png` at 5.9 s, `flow-v2.json`).

## Export on Jim's M2, background tabs, probe (4 Dec 2026, night batch)

- **Audit** (`9ff448c`, `06fce9a`): the loop was paced by `setTimeout(2 ms)` polls, which a hidden window slows to one per second (a 120-frame Export went from 1.5 s to 17 s when hidden). It is now driven by the decoder/encoder output callbacks and `dequeue` events. Decoder and encoder configs are tried hardware-first. H.264 High 4.2 (the 1080p60 level) is tried first, and every `isConfigSupported` answer goes in the stats. A decode failure retries the next supported decoder config before the `<video>` fallback. The fallback reads by seeks while the page is hidden. Frames are drawn on an OffscreenCanvas and handed over as `new VideoFrame(canvas)`; there was never a `getImageData`.
- **Root cause not confirmed without HEVC on the box.** On the box, the Everglades 4K H.264 clip takes 33 s on WebCodecs (CPU-only) and 55 s on the fallback (23 seeks, rate 0.25). Jim's ~1.6 frames/s points to the `<video>` fallback, not WebCodecs. The probe's stats line will show why.
- **`export-probe.html` + `tools/export-probe-server.js`**: the real Exporter on any clip, with stats in `<pre id="stats">`. The commands are in the README.
- Step 4 has no instruction now (it was "Export your Traicer with the button at the top right.").
- The landing-only ruling (PM confirmed) is noted in the CHANGELOG.
- Tests at `91f2a47`: unit 87/87; full Playwright 126/126 (new: two hidden-page Export tests).

## Believable flights and step 1 scrubbing (4 Dec 2026, late batch)

- **Every Traice is checked before it is shown** (`dd79991`): the ball rises above both ends, the flight itself lands within 5% of the picture height of Landing Location, and the positions it follows are within about 2% of the picture height of it. An estimated Hang Time stays in 2–8 s (1–8 s for a near landing). On failure the positions are set aside and the landing-only fit is used (4.5 s when estimated). Root cause of Jim's 0.2 s: there was no plausibility check, and a short or stuck track let the estimate fall to near zero with the blend drawing a flat line to the landing. Clicks from Fix the ball track went into the same unchecked fit.
- **Scrubbing on Ball at impact** (`dd79991`): step 1 was the only step that redrew the crosshair and the 4K magnifier (a `drawImage` read-back of the video) on every pointer move of a drag that crossed the picture. Now none are drawn while dragging, as on Watch. New `M25b` test.
- Tests at `9292b2c`: unit 87/87; full Playwright 124/124.

## Export, sound and scrubbing (4 Dec 2026 evening batches)

- **Frame-accurate offline Export** (`f34f671`): mp4box.js demux, WebCodecs decode, the Traice drawn on every frame, H.264 encode at the source frame rate (at most 1080p), AAC copied through in sync (mp4-muxer). Both libraries are vendored in `src/vendor/`.
- **Photos/DJI-trimmed Clips** (`d31c0a9`): frames before the edit-list start got negative timestamps and the muxer threw at about 1%, which was only logged. Only presented frames are made now. Any failure shows one line, and no Token is taken. The save dialog opens on the click; cancelling takes no Token.
- **Sound** (`5ae7e0b`): the editor player plays with sound. A Sound on/off toggle sits beside Pause/Play, falling back to muted when autoplay is refused.
- **Export speed** (`93ac1d3`): when WebCodecs can't decode the Clip, the fallback now plays the Clip in a `<video>` and takes each frame from `requestVideoFrameCallback`; it only seeks for a frame it misses. Before, it seeked once per frame, and each seek decoded from the key frame. Everglades 4K H.264 on the box: WebCodecs path about 24–31 s; fallback 136 s → 52 s, with output the same size as the WebCodecs path. `Exporter.stats()` logs the path, the fallback reason and the time per stage. The HEVC codec string is now built from hvcC.
- **Continue to Export** (`f70360d`): starts the same Export in one click.
- **Scrubbing** (`6e82e52`): fast seeks while dragging, with one in flight going to the latest value; an exact seek on release.
- **Tests at the head of this batch:** unit 77/77. Full Playwright run: 119 passed, 1 failed (`T02a-later choice wins`). That test is a 300 ms file-chooser timing check and also fails 2 of 5 runs on `db004f9`, so it is not from this batch.

## Tests
- Unit (`node --test test/*.test.js`): **75 pass, 0 fail** at `9628636` (new: the Amelia H2S2 Hang Time estimate is within 0.4 s of 4.4 s, RMS < 8 px, landing gap < 10 px). New: a white club head beside the ball at launch is not followed; a hooking shot whose fitted flight lands within 10 px of the Landing Location.
- **Full Playwright run at `9628636`: 105 passed, 0 failed (105 total)**, 8.7 min (also 105/105 at `7b8b6b7`).
  - The run before it (at `d0861d1`) had 3 failures: ball-track (a noise speck taken after the ball left), flight-fit marks fallback (landing angle −0.55°), and the known intake file-chooser timeout. The first two are fixed in `7b8b6b7`; the four affected spec files then passed 25/25.
- `tests/flow-v2.spec.js` (Amelia): 3/3; `marking.spec` M28 (the fallback never interrupts Play) passes.
- Specs moved off the rail: editor, marking, hand-off, marking-time, intake, export-guards, traice-preview, style, flight-fit, ball-track, export, export-copy, export-iteration (including the T13 e2e tool).
- **Note:** on this box, `export.spec` T10-D (recorded frame count ≥ 80% of real time) also failed **at the 9c4ecfe baseline** (177 frames). It passed in the full run here.

Never merge without Jim's review. No video files are committed.

