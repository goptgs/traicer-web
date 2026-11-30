# T-03 contradictions and gaps (for TrAIcer PM). Prepared 30 Nov 2026, about 1:10 PM ET

> **Update, about 1:20 PM ET:** B1–B6 below are now ruled by the PM in FLOWS.md `5c3f8319…`, Test S3-Marking, lines 90–103 ("PM rulings, 30 Nov 1:12 PM ET, for T-03 only"). They are kept here as the record of what was asked. BRIEF.md §13 quotes each ruling.

Line references:
- F = FLOWS.md `2dfe0fd1…`
- T = TASKS.md `e7293867…`
- E = ENTITY.md `6ba54478…`
- MN = s3_marking_NOTES.md
- FN = s3_marking_flow_NOTES.md
- Sheet text is cited by its sheet y.

None of these are resolved here.

## BLOCKING (the builder would have to improvise a rule or UI)

**B1. What Clip plays, and in what form.**
- F 76: "The video frame shows the actual frame of the Clip; the one still on the sheet stands in for every moment."
- F 85: "the build shows real values from the Clip."
- Against that:
  - MN 30: "The same still is used in every state; other frames of the Clip are not drawn."
  - The T-01 app has only `media/s3_editor_jim_clip_still_880x495.jpg`.
  - UPLOAD opens no picker (T-01), and T 57 says "Do not add a control, a word, or a state the frame does not draw."
  - T-02 is parked (T 51).
- No Clip file is named for the app.
- The only candidate, `2026.09.26 Amelia Hole 1 Shot 1 CLIP.mp4`, is HEVC 3840×2160, 120 MB. Chrome and Playwright on Linux generally cannot decode HEVC, so it would need a transcoded display copy.
- The repo `goptgs/traicer-web` is public. Committing Jim's footage, or a copy of it, is a sharing decision.
- Also open: whether a display transcode is compatible with "The Clip itself is not modified" (E invariant 1; F 90).

**B2. Frame rate and frame count source.**
- MN 33: "This Clip is treated as 119.88 fps (from the PM brief)."
- F 86: "What T-03 reads from the Clip to play it, step its frames and count them is part of showing the Clip; it is not the Importer's Metadata (T-02)."
- Browsers expose no frame rate.
- Not stated: whether a build-time per-Clip constant (ffprobe gives 120000/1001 fps and 1465 frames) is acceptable, or whether the app must measure it at run time.
- T-04 `createClip` requires a frame rate or frame times.

**B3. Play and pause click targets.**
- The frames draw the T-01 play triangle on the timeline, plus a word at app (224, 611): "Pause" (Frost) in every paused app, and "Play" (Ice) while playing (step 3A).
- FN 58: "Play as a state of the existing control row (Ice “Play” while playing or scrubbing)."
- MN 43: "the existing play mark and playhead, plus proposed Pause".
- Not drawn: which element starts play, which pauses, and whether the word is a button or a status. It reads "Play" exactly while playing, so it is ambiguous as a button.

**B4. Place-mark value shape (small).**
- T 55: "This ticket does not decide, show or use a frame for a place-mark." Contradiction 15 is open for T-05.
- T-03 must still pass a value to `markInitialBallPosition` / `markLandingLocation`, and T-05 inherits its shape (pixels? fraction of the picture? which picture size?).
- The brief suggests a picture-relative `{x, y}` in 0–1 with no frame, for the PM to confirm.

**B5. Interaction details between drawn steps.**
- (a) What shows during Move:
  - For a place-mark, FN 49 says only "Move of a place-mark is placing the ring again". Do the crosshair and hint return, and does the old ring stay until the click?
  - For a moment-mark, FN 47 says only "Move of a moment means stepping to a new frame and setting it again". Does "Mark this frame" return, and does the old tick stay?
- (b) How a selection or Move is dismissed. Not drawn.
- (c) A mark is placed and its row is still active (2B, 3C draw the row highlighted). Does a further picture click, or stepping to another frame, re-place it or re-offer "Mark this frame" without Move? 3C draws no button.
- (d) The scrub gesture (F 87 "scrub"; FN 42 "plays or scrubs"). Drag the playhead, or click or drag the track? Not drawn.
- (e) Clicking the already-active row: does it stay or toggle? Not drawn.
- (f) End of Clip (stop or loop) and audio (the Clip has AAC). Not drawn.
- (g) "Mark this frame" while playing. 3A (playing) does not draw it; 3B (paused) does. Is it hidden only while playing?

**B6. Layout collisions not drawn (edge cases).**
- The place-mark Move/Clear box sits at cx+148…cx+236. The drawn mark is at cx=501, so for marks at x > ~684 it spills past the Clip window's right edge (920). Labels near edges spill too.
- The moment Move/Clear box (tickX+16…+104, y=592) overlaps the frame indicator for late ticks. It also overlaps the "Mark this frame" slot (x 280–428) if both apply.
- The 5a bar (y 628–664) and the 2A hint (y≈648–660) share the band under the frame-step row. Not drawn together.
- Labels of two nearby place-marks overlap.

## NON-BLOCKING (already decided; cite)

1. **Crosshair over the ball vs at the pointer.**
   - FN 36: "A proposed Ice crosshair sits over the visible ball." Step 2A draws it at the ball (501.1, 336.3).
   - Against that, F 88 says "The crosshair is at the Customer's pointer … TrAIcer does not put it over the ball". T 31–33 says the same.
   - Decided: at the pointer.
2. **Landing Location crosshair and hint not drawn.**
   - Step 2A draws only Initial Ball Position.
   - Decided by F 88 / T 32: "Click on the picture to place Landing Location." Contradiction 20 is closed (T 60).
3. **Place-mark on every frame "pending PM confirmation with Jim".**
   - FN 42 and FN 60, and sheet y 3040.
   - Decided for T-03 display only by F 89 / T 55, 12:58 PM ET. It stays open for T-05.
4. **State 4 caption "What happens to Hang Time if a timing mark is changed is not decided (PM to rule)".**
   - MN 21, MN 61, sheet y 2056.
   - Decided by F 81 (Hang Time follows the marks) and F 86 ("where they differ from this test, this test governs").
5. **5a "What should happen is not decided — PM to rule".**
   - MN 23, sheet y 3012.
   - Decided by F 82: "at or before", no number, the message as drawn, marks stay. T 46 says equal frames get the same message.
6. **5b drawn on the sheet with its message.**
   - MN 25, and sheet state 5b.
   - Decided not to build, by F 83 / T 8 / T 47 / FN 19.
7. **"PROPOSED", "Example data." and "· example data" drawn inside the apps.**
   - These appear on the 5a bar label, the 2A hint label, the Hang Time line "and Landing Moment.  Example data.", and the frame indicator.
   - Decided by F 86 / T 52: not shown.
8. **The word "Marked".**
   - Sheet y 1133 lists "Status copy “Marked”, “On the picture”…" as proposed.
   - MN 45 says "Marked" is not used. T 26: "The word "Marked" is not drawn on any state."
   - Decided: not shown.
9. **Opening frame and playhead: state 1 "Frame 27" at x=204 vs step 1A "Frame 1" at x=196.**
   - F 85: frame numbers are example data. F 86 / T 50: frames count from Frame 1. Step 1A draws Frame 1.
   - Builder opens at Frame 1, x=196. This moves the T-01 playhead (cx 204), which is allowed by F 69.
10. **S3-Editor text list "only …" (F 64) vs state 1 adding "‹ › Pause Frame n".**
    - Decided by F 69: "Once T-03 is built, the controls and status lines drawn in Test S3-Marking are added to the editor, and this test then also allows them."
    - The T-01 editor.spec.js assertions that change are listed in BRIEF §7.
11. **Tick x formula differs by about 0.3 px between sheets.**
    - s3_marking puts Frame 189 at x=252.1 (frame/TOTAL). s3_marking_flow puts it at 251.8 ((frame−1)/(TOTAL−1)).
    - The flow's 1-based formula matches F 86 "Frame 1". Sub-pixel only.
12. **The 10 s / 0.1 s rule.**
    - MN 60 and FN 73 say "not decided" or left off.
    - Decided by F 86: it applies only to T-18, not to a worked-out Hang Time.
13. **Hang Time rounding.**
    - MN does not say how. F 86 says "rounded to the nearest 0.1 s".
    - The T-04 module rounds half-up and allows "0.0 s". Those were flagged to the PM at T-04, and T-03 only displays them.
14. **Thumbnail pip "proposed".**
    - MN 48.
    - Decided by T 48 / F 84 (PM ruling 4).
15. **Sheet "proposed" labels.**
    - Both NOTES.
    - Decided by T 10 / T 12: "do not block it".
16. **Stale spec hashes recorded inside the NOTES files.**
    - MN 80–84 records FLOWS `8febdd4f…` and TASKS `1de761f3…`. FN 94–97 records FLOWS `a5b0cce6…` and TASKS `85fbed35…`.
    - The governing files are now FLOWS `2dfe0fd1…` and TASKS `e7293867…`.
    - The frame files themselves match the hashes named in F 75, F 87 and T 6/7/12, so this is a record-keeping mismatch only.
17. **The ring and label colour of a place-mark on the dark sky or grass.**
    - Drawn as Ice and white. Nothing to decide.
