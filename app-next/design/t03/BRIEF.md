# T-03 build brief: Customer marks the four marks on a Clip, by eye

Prepared 30 Nov 2026, about 1:10 PM ET (America/New_York), and updated about 1:20 PM ET with the PM rulings of 1:12 PM ET, for the cloud coding agent building T-03 in `goptgs/traicer-web`.
Every item that was BLOCKED in the first version (B1–B6) is now ruled in FLOWS.md `5c3f8319…`, Test S3-Marking, lines 90–103. Each ruling is quoted where it applies and collected in §13. §14 is the Clip-handling spec. If you hit something this brief does not cover, stop and report it. Do not improvise.

> **Read §13 and §14 first.** F line 90: "PM rulings, 30 Nov 1:12 PM ET, for T-03 only. Each is cheap to reverse." No footage is committed on this branch. Tests use a synthetic Clip generated at test time (§14).

---

## 0. Sources (verified on the box, 30 Nov 2026; FLOWS re-verified about 1:13 PM ET)

| File | sha256 | Matches |
|---|---|---|
| TASKS.md (v7) | `e7293867ee25e87c6f813ef6859566bd66dd5a6ed98cf8cb375240a223be1a25` | PM brief 1:05 PM ET |
| FLOWS.md (v7) | `5c3f8319b2b839ad66c8adc934d374a89f0e8921420b8d389b27c0a04ce46615` | Parent-verified 1:12 PM ET and re-verified on disk. Earlier: `2dfe0fd1…` (1:02 PM) and `c76179af…` (1:12 PM). The changes add the 1:12 PM ET rulings block at lines 90–103 and Jim's note in the Test Clip bullet, line 91. Lines 1–89 cited here are unchanged; the old line 90 "Nothing else is invented…" is now line 104. |
| ENTITY.md (v7) | `6ba54478510a8c5346cfc0fef183e0e8b4795fabc72a1a288435f894044d107b` | PM brief |
| s3_marking.png | `4998580973e418544b1dd327a2f2a3bcd3d5441f3f3479b3945778a6e9c54b80` | TASKS T-03 line 6, FLOWS line 75 |
| s3_marking.svg | `71d621ef150aa90f2e0ad3901b0789a03f96b494d1f747514d15724c0d3960d9` | TASKS T-03 line 7, FLOWS line 75 |
| s3_marking_flow.png | `33b625f1bf31deae29cd37858c9d71ffcb9de2dd89826af609ae8233bf60e7ed` | TASKS T-03 line 12, FLOWS line 87 |
| s3_marking_flow.svg | `3739b5391c47aa36b81a3d4238dc062efa2fef5015033067ca97ec495fee2ace` | TASKS T-03 line 12, FLOWS line 87 |
| s3_editor.png / .svg (base) | `7d6d3675…` / `f4046c16…` | FLOWS line 57 |
| s3_marking_NOTES.md | `41c47e9f…` | (not hash-named in spec) |
| s3_marking_flow_NOTES.md | `a32c7336…` | (not hash-named in spec) |
| App `index.html` at PR #6 head `9f03693` | `ca77cf05ce6c6ffb75169fe7295b5c3488ec9b8643073b59fa6ba13954b3a005` | same as T-01 main |
| `src/marking-assistant.js` at `9f03693` | `717b011786f07cc1920266edabe9736c96e441839f9b37e7918fff5e799f1079` | T-04 |

Line numbers below are: **T** = TASKS.md, **F** = FLOWS.md `5c3f8319…`, **E** = ENTITY.md, **MN** = s3_marking_NOTES.md, **FN** = s3_marking_flow_NOTES.md. The NOTES files are not edited; where they differ, FLOWS governs (F line 86).

Branch and PR: branch from PR #6 head `9f03693` (T-04, PM-verified, not merged). Open a new PR and say in its body that it sits on PR #6. Do not merge either PR (PM, 1:05 PM ET).

## 1. Coordinates: sheet to app

Every state and step on both sheets is a 1280×800 app drawn 1:1 (no scaling). Each one's top-left corner is its `<rect width="1280.0" height="800.0" fill="#071526" rx="10">` inside `<g id="product-ui-marking-…">`. **App coordinate = sheet coordinate − app origin.** The rx=10 corner is sheet chrome. The app surface is square-cornered Night `#071526`, as in T-01.

| App | Sheet | Origin (x, y) |
|---|---|---|
| States 1, 3, 5a | s3_marking | (72, 264), (72, 1220), (72, 2176) |
| States 2, 4, 5b | s3_marking | (1432, 264), (1432, 1220), (1432, 2176) |
| Steps 1A, 2A, 3A, 3C, 4B, 4D | s3_marking_flow | (72, 280), (72, 1244), (72, 2208), (72, 3172), (72, 4136), (72, 5100) |
| Steps 1B, 2B, 3B, 4A, 4C | s3_marking_flow | (1432, 280), (1432, 1244), (1432, 2208), (1432, 3172), (1432, 4136) |

Check: state 1 shifted by (72, 264) matches the T-01 editor `index.html` exactly (thumbnail column rect at (20, 88), Clip window at (152, 88, 768×432), timeline at (152, 530), rail at (940, 88), Hang Time card at (952, 513)). All coordinates in this brief are **app** coordinates.

The app-relative SVG for every state and step, with images re-pointed at the repo's `media/` files, is in `frames/app-svg/*.app.svg`. A flattened attribute dump of each is in `frames/app-svg/*.dump.txt`. These are the numeric source of truth. The PNG crops are colour-quantised and are for looking, not for colour-picking.

Do not draw:
- the dashed design guide at app y=720 (`design-guide-720-*`);
- the rx=10 window;
- the captions under each app, the sheet titles, or the annotation column (T line 9, T line 12).

Product UI stays above y=720.

## 2. Scope

**In (T lines 8, 12, 20–57):**
- States 1, 2, 3, 4 and 5a of `s3_marking`.
- Click-flow steps 1A, 1B, 2A, 2B, 3A, 3B, 3C, 4A, 4B, 4C and 4D of `s3_marking_flow`, built as drawn.
- Play, pause, frame-step back and forward, the frame indicator, and scrubbing on the one Clip in front.
- Placing, selecting, moving and clearing all four marks, in any order.
- The Thumbnail pip.
- The Hang Time card, showing the T-04 result to 0.1 s.
- The 5a message.

**Out. Do not build or invent (T line 58, F line 90):**
- State 5b and its message "Initial Ball Position is not on a visible ball.".
- T-02 (the Importer's check and Metadata), T-05 (the hand-off), T-18 (Hang Time set directly), and T-09.
- Token, Credit, Export, Style, Traice, Flight Fit, Batch, other Clips, Add, delete, Library, Vault, Accounts.
- Any automatic or AI detection, including putting the crosshair on the ball.
- A forced order or a wizard.
- A slider, a 10 s limit or 0.1 s steps on Hang Time.
- Timecode.
- The proposed E3 sentence on screen.
- Footage: no video file is committed on this branch (F line 91 permits a trimmed copy later; not done here). `media/clip.mp4` is gitignored.
- Storage: no localStorage, sessionStorage, cookies or IndexedDB. Whether marks survive a reload is OPEN 11, so a reload returns to Screen A with nothing kept, as in T-01.
- Any control, word or state the frames do not draw (T line 57).
- Any change to Screen A.

**Words never shown to the Customer (T line 52, F line 86):**
- "PROPOSED"
- "Example data."
- "· example data", which drops from the frame indicator, so it shows "Frame 27" and not "Frame 27   ·   example data".

The word "Marked" is not drawn anywhere (T line 26).

Frame numbers (1, 27, 80, 180, 189, 201, 477) and Hang Time values (2.4 s, 2.3 s) are example data. The build shows real values from the Clip (F line 85).

## 3. Base layout (the T-01 editor, unchanged)

Keep every element of the T-01 editor template as it is: same ids, coordinates, fonts and colours. The topbar, wordmark, Thumbnail column (with one tile and the word "Thumbnail"), Clip window frame, timeline bar, play triangle, track, marks rail, the four rows and the Hang Time card all stay. Fonts: Rajdhani 700 and Inter variable, self-hosted in `fonts/`. Type does not change (T line 56).

Colour tokens used on the sheets:

| Token | Hex |
|---|---|
| Night | `#071526` |
| Panel | `#0A1C2E` |
| Lifted | `#0D2438` |
| Rule | `#16344A` |
| Ice | `#2EE8FF` |
| Ice Deep | `#007A94` |
| Frost | `#E8F4FA` |
| Mist | `#C9D8E3` |
| White | `#FFFFFF` |
| Amber (5a bar stroke) | `#FFD60A` |

Two changes to the base come from the frames:
- **The playhead** (`#timeline-playhead`, r=6, Ice, cy=556) moves with the frame showing. See §5.3.
- **The Clip window shows the Clip**, not the still: "The video frame shows the actual frame of the Clip; the one still on the sheet stands in for every moment" (F line 76). Ruled at F lines 91–92 (see §14): the app plays a locally served, gitignored `media/clip.mp4` with fixed frame constants. If that file is absent, the Clip window shows the T-01 still exactly as today.

## 4. Elements T-03 adds, exactly as drawn

All text is live SVG text. Inter unless marked otherwise. "anchor start" unless marked otherwise.

### 4.1 Frame-step row, under the timeline (every state and step)

| Element | Geometry / text |
|---|---|
| Back button box | rect x=152 y=592 w=28 h=28 rx=6, fill `#0A1C2E`, stroke `#16344A` 1 |
| Back glyph | text "‹" x=166 y=611, anchor middle, Inter 500 16 px, `#E8F4FA` |
| Forward button box | rect x=186 y=592 w=28 h=28 rx=6, same style |
| Forward glyph | text "›" x=200 y=611, anchor middle, Inter 500 16 px, `#E8F4FA` |
| Play state word | text x=224 y=611, Inter 500 12 px. "Pause" in `#E8F4FA` when paused (state 1 and all steps except 3A). "Play" in Ice `#2EE8FF` while playing or scrubbing (step 3A). F line 93: "The play triangle on the timeline and the Pause/Play word under it both play and pause the Clip. The word's copy is as drawn." Both `#timeline-play` and this word toggle play/pause. |
| Frame indicator | text x=920 y=611, **anchor end**, Inter 400 12 px, `#C9D8E3`: "Frame " + n, with n counted from Frame 1 (T line 50, F line 86) |
| "Mark this frame" (only while paused, with a moment-mark row active; F line 102: "\"Mark this frame\" is shown only while the Clip is paused.") | rect x=280 y=592 w=148 h=28 rx=6, fill `#0A1C2E`, stroke Ice 1.5. Text "Mark this frame" x=354 y=611, anchor middle, Inter 500 12 px, Ice |

### 4.2 Timeline additions

- **Playhead x:** x(f) = 196 + 712 × (f − 1) / (N − 1), where N is the Clip's frame count and f counts from 1. This is the flow generator's `frame_to_x`, and it fits every drawn tick (Frame 1 → 196, Frame 189 → 251.8 and Frame 477 → 337.4 with the sheet's example N = 2398). For the proof Clip, N = FRAME_COUNT = 1382 (ffprobe -count_frames, §14), so Frame 189 → 292.9, Frame 201 → 299.1 and Frame 477 → 441.4.
- **Moment tick (diamond), one per placed moment-mark:** polygon (x, 548) (x+6, 556) (x, 564) (x−6, 556), fill Ice, at x = x(frame). Drawn under the playhead circle. Group ids are like `proposed-moment-mark-impact-timing-*` and `…-landing-moment-*`.
- **Selected tick (step 4B):** an extra circle cx=x(frame) cy=556 r=11, fill none, stroke Ice 1.5, around the diamond.
- **Play fill (step 3A only, while playing):** rect x=196 y=554 w=(playheadX − 196) h=4 rx=2, fill Ice, drawn over the track. Not drawn when paused (3B, 3C).

### 4.3 Place-marks on the picture (Clip window)

- **Placed ring:** circle r=11, fill none, stroke Ice width 2, plus a centre dot r=2.5 fill Ice, both at the click point (cx, cy). The label is the mark name as live text at (cx+19, cy+4), Inter 500 12 px, `#FFFFFF`: "Initial Ball Position" or "Landing Location".
  - Drawn examples: Initial Ball Position (501.1, 336.3); Landing Location (623.3, 294).
- **Selected place-mark (state 4, step 4A):** the ring becomes r=13 and the label moves to (cx+21, cy+4).
- **Move/Clear box for a place-mark (state 4, step 4A):** rect x=cx+148 y=cy−28 w=88 h=50 rx=8, fill `#0D2438`, stroke Ice 1.
  - "Move" at (cx+160, cy−8), Inter 500 12 px, Ice.
  - "Clear" at (cx+160, cy+12), Inter 500 12 px, `#E8F4FA`.
  - Drawn: rect (649.1, 308.3); Move (661.1, 328.3); Clear (661.1, 348.3).
- A placed place-mark shows on **every** frame of the Clip, for display only (PM 12:58 PM ET, F line 89, T line 55). Do not tie it to a frame. Do not store a frame for it.

### 4.4 Crosshair and hint (step 2A; the same for Landing Location, F line 88)

- **Crosshair:** circle r=12, fill none, stroke Ice 1.5, plus four line segments, stroke Ice 1.5: (px−16, py)→(px−5, py), (px+5, py)→(px+16, py), (px, py−16)→(px, py−5), (px, py+5)→(px, py+16).
  - (px, py) is the **Customer's pointer** over the picture, wherever they point. Never place it on the ball. The sheet's position over the ball only shows where a Customer might point (F line 88, T lines 31–33).
- **Hint:** text x=152 y=660, Inter 400 12 px, `#C9D8E3`.
  - "Click on the picture to place Initial Ball Position." when Initial Ball Position is the active mark.
  - "Click on the picture to place Landing Location." when Landing Location is the active mark.
  - Do not draw the "PROPOSED" label at y=642 (T line 30).

### 4.5 Rail

- **Active or selected row highlight:** rect x=950 y=rowTop w=280 h=54 rx=6, fill `#0D2438`, stroke Ice 1.5. It sits behind the row's ring and text. The text on the row does not change.

  | Row | rowTop |
  |---|---|
  | Initial Ball Position | 146 |
  | Impact Timing | 204 |
  | Landing Moment | 262 |
  | Landing Location | 320 |

  Drawn at 146 (1A, 2A, 2B, 4A), 204 (3A–3C, 4B–4D) and 320 (1B).
- **Placed mark ring on the rail:** the ring at (972, rowY) r=6.5 changes from `fill none / stroke #007A94` to `fill #2EE8FF / stroke #2EE8FF`, stroke-width 1.5.
- **Status line** (x=988, y = row name y + 18, Inter 400 12 px, `#C9D8E3`):
  - "Not marked yet" when not placed;
  - "On the picture" for a placed place-mark;
  - "Frame " + n for a placed moment-mark.

### 4.6 Thumbnail pip

- circle cx=113 cy=139 r=3.5, fill Ice, stroke `#071526` 1, on the tile.
- Shown while this Clip has at least one mark, of any kind. Hidden when it has none (F line 84, T line 48).

### 4.7 Hang Time card (at 952, 513, 276×116, fill `#0D2438`; title "Hang Time" unchanged)

- **No Hang Time:** the T-01 sentence in three lines, unchanged, at y = 563, 581 and 599: "Worked out from Impact Timing" / "and Landing Moment when both" / "are marked.". This covers:
  - either moment-mark not placed;
  - either cleared;
  - Landing Moment at or before Impact Timing (5a).
- **Hang Time worked out (states 3 and 4, steps 4A to 4C):**
  - Number: text x=968 y=563, **Rajdhani 700 16 px, Ice, letter-spacing 0.2**: `${(tenths/10).toFixed(1)} s`, for example "2.4 s". `tenths` comes from `clip.hangTime.tenths`.
  - Lines: x=968 at y=585 "Worked out from Impact Timing" and y=601 "and Landing Moment.". The drawn "  Example data." after "Landing Moment." is not shown (T line 44).
- The Customer cannot type or drag Hang Time. No input, no slider.

### 4.8 5a message bar

- rect x=152 y=628 w=768 h=36 rx=8, fill `#0D2438`, stroke `#FFD60A` 1.
- Text x=166 y=658, Inter 500 12 px, `#E8F4FA`: "Landing Moment is before Impact Timing in this Clip."
- Do not draw the "PROPOSED" label at (166, 643).
- Shown when both moment-marks are placed and Landing Moment's frame ≤ Impact Timing's frame. The ruling covers "at or before", so the same message shows when the frames are equal (T line 46, F line 82). The marks stay as placed. The card shows the sentence and no number.

## 5. Behaviour, step by step, as drawn

### 5.1 Start (state 1, steps 1A and 1B)

UPLOAD on Screen A shows the editor, as in T-01, with no picker. The Clip is in front with no marks:
- four empty rings and "Not marked yet" ×4;
- the Hang Time sentence;
- the frame-step row with "Pause" and "Frame 1";
- the playhead at x=196 (step 1A draws Frame 1 at x=196; state 1's "Frame 27" at x=204 is example data);
- no pip, no active row.

### 5.2 Pick the active mark (1A, 1B)

- Clicking any rail row makes that mark the active mark and highlights the row (§4.5). Any row can be first. No order is enforced.
- Clicking a different row moves the highlight.

### 5.3 Play, scrub, pause, frame-step (3A, 3B; F line 76)

- **Playing:** the Clip plays in the Clip window, the playhead advances, the Ice play fill shows and the play-state word shows "Play" in Ice.
- **Paused:** the play-state word shows "Pause", there is no fill, and the frame indicator shows the frame on screen.
- **‹ / ›:** steps one frame back or forward. Clamp at Frame 1 and Frame N.
- **Scrub:** F line 99: "Scrub by dragging along the timeline." Pointer-down on the playhead or the track, then drag. The frame follows the pointer x through the inverse of x(f), rounded to the nearest frame and clamped to 1…N. The "Play" state shows while dragging (FN line 58, "while playing or scrubbing").
- **End of Clip:** F line 100: "At the end of the Clip, playback stops on the last frame." It stops on Frame N, paused, with the word "Pause". No loop.
- **Audio:** F line 101 (PM ruling, 4 Dec 2026): the editor player plays with sound. A "Sound on" / "Sound off" toggle (its aria-label says the same) beside Pause/Play mutes and unmutes it, starting on Sound on. If the browser refuses play with sound (autoplay policy, `NotAllowedError`), play starts muted and the toggle shows Sound off, so one click brings the sound back. The hidden intake and frame-reader videos stay muted.
- The frame indicator always shows the frame on screen.

### 5.4 Place a place-mark (2A, 2B)

- With Initial Ball Position or Landing Location active, moving the pointer over the Clip window shows the crosshair at the pointer and the hint for that mark (§4.4).
- Clicking places the ring and label at the click (§4.3). The rail line becomes "On the picture", the rail ring fills, and the pip appears. The row stays highlighted (2B).
- Record the place on the Clip through T-04 (§6). F line 96: "Clicking the picture or \"Mark this frame\" for a mark that is already placed puts it in the new spot." So clicking again with that row active moves the mark. There is only ever one ring per mark.

### 5.5 Set a moment-mark (3A, 3B, 3C)

- With Impact Timing or Landing Moment active and the Clip paused, "Mark this frame" shows (3B). It never shows while playing or scrubbing (F line 102).
- Clicking it records that mark at the frame showing (§6). The tick appears at x(frame), the rail line becomes "Frame n", the rail ring fills, and the row stays highlighted.
  - In 3C, paused at the frame just marked, the button is not drawn.
  - If the Customer steps or scrubs to another frame while that row is still active and the Clip is paused, the button shows again, and clicking it puts the mark at the new frame (F line 96).
  - Show the button exactly when all three hold: the Clip is paused; a moment-mark row is active; and that mark is unplaced or sits on a different frame from the one showing.
- Hang Time is not worked out until both moment-marks are placed (U8, step 3C).

### 5.6 Select, Move, Clear (state 4, steps 4A–4D; T lines 38–42)

- **Selecting a placed place-mark:** click its ring on the picture, or its rail row.
  - The ring shows as selected, the row is highlighted and the Move/Clear box shows (4A).
  - **Move** = place the ring again (4A caption; F line 96 "Move does the same"). It shows the 2A crosshair and hint for that mark. The existing ring stays drawn until the next picture click puts it in the new spot.
  - **Clear** = remove it. The rail goes back to "Not marked yet" and the rail ring empties (F line 79).
- **Selecting a placed moment-mark:** click its tick, or its rail row.
  - The tick gets the selected ring, the row is highlighted, and Move/Clear shows by the tick (4B): rect x=tickX+16 y=592 w=88 h=28 rx=6, fill `#0D2438`, stroke Ice 1; "Move" at (tickX+28, 611) Ice; "Clear" at (tickX+68, 611) `#E8F4FA`; both Inter 500 12 px.
  - **Move** = step to a new frame and set it again (4B caption; F line 96). That mark becomes the active row. The existing tick stays until "Mark this frame" puts it at the new frame. After Move (4C), the tick, the rail "Frame n" and the frame indicator show the new frame, and Hang Time is worked out again.
  - **Clear** (4D): the tick goes, the rail shows "Not marked yet", the Hang Time card goes back to the sentence, and the other marks and the pip stay.
- The same applies to Landing Location (as 4A) and to Landing Moment (as 4B–4D), per F line 87 and T line 42.
- The pip hides only when the Clip has no marks left.
- **Ending a selection:** F line 97: "Escape, or a click away from the selected mark, ends the selection." The Move/Clear box and the selected ring or tick styling go. Nothing else changes. A click away places nothing, unless a place-mark row is active and the click is on the picture.
- **Active row clicked again:** F line 98: "Clicking the active rail row changes nothing."
- **Overlaps:** F line 103: "Keep every control fully inside the 1280x800 app, and don't let one cover another. Push it inward, and nothing more." See §13, former B6.

### 5.7 Hang Time follows the marks (PM ruling 1, F line 81)

- After any mark, move or clear of Impact Timing or Landing Moment, redraw the card from `clip.hangTime`.
- Show the number only when `clip.hangTime !== null`.
- Show the 5a bar exactly when both moment-marks are placed and `clip.hangTime === null`. The T-04 module returns `null` for Landing Moment at or before Impact Timing.

## 6. Wiring the T-04 module (`src/marking-assistant.js` at `9f03693`, do not change it)

- Load it with `<script src="src/marking-assistant.js"></script>`. It sets `window.MarkingAssistant`.
- One Clip object for the Clip in front: `var clip = MarkingAssistant.createClip({ frameRate: { numerator: 120000, denominator: 1001 } })`. F line 92: "For this one proof Clip, a frame rate of 120000/1001 and its frame count may be set when the app is built. Reading the rate from the file belongs to Intake." The constants are in §14.
- **Moment-marks:**
  - `MarkingAssistant.markImpactTiming(clip, f)` and `markLandingMoment(clip, f)`, with f an integer frame from 1;
  - `clearImpactTiming(clip)` and `clearLandingMoment(clip)`.
- **Place-marks:**
  - `markInitialBallPosition(clip, value)` and `markLandingLocation(clip, value)`;
  - `clearInitialBallPosition(clip)` and `clearLandingLocation(clip)`.
  - `value` is `{ x, y }` as fractions 0–1 of the picture, the 768×432 Clip window: x = (clickX − 152) / 768 and y = (clickY − 88) / 432. F line 94: "A place-mark records a point on the picture, as x and y fractions of the picture. Whether it is tied to one frame is still open for T-05." Store no frame.
- **Reading:** `clip.marks["Impact Timing"]` is `{ frame }` or `null`. `clip.hangTime` is `{ tenths, seconds }` or `null`. Never compute Hang Time in the UI. Display `clip.hangTime` only.
- Rounding: half-up at .x5, and a positive gap can show "0.0 s". These are T-04 behaviours the Builder already flagged to the PM. T-03 displays whatever T-04 returns.
- Worked check on Amelia H1S1 at 120000/1001:
  - 189 → 477 is 2.4024 s, shown as "2.4 s";
  - 201 → 477 is 2.3023 s, shown as "2.3 s";
  - 477 → 189 is `null`, which gives the 5a state;
  - 189 → 189 is `null`, which also gives 5a.
- Frame ↔ video time: see §14.

## 7. What must stay unchanged

- **Screen A, byte-identical:**
  - The `<main id="screen-a">…</main>` block of `index.html` (sha256 of that block, lines 92–112 at `9f03693`: `0765883e018f8a6f64d0ee3b582613d023f741a5a86f90a2b332d4eb2c218ecc`).
  - The CSS rules `#screen-a`, `#screen-a > svg`, `#upload`, `#upload:focus`/`:focus-visible`, and `html, body`.
  - `tests/screen-a.spec.js` and `proof/screen-a-1280x800.png`.
  - `fonts/*` and `media/*` (you may add files to `media/`).
- **UPLOAD behaviour:** it still shows the editor, opens no picker, does not change the URL, and a reload returns to Screen A.
- **`src/marking-assistant.js` and `test/marking-assistant.test.js`**, byte-identical to `9f03693`.
- **T-01 committed proof files:** leave `proof/editor-1280x800.png` byte-identical. The T-01 spec writes to that path, so point the amended editor spec's screenshot at `proof/t03/…` instead. Do not commit a regenerated T-01 proof.
- **With no `media/clip.mp4`**, the editor must render exactly the T-01 visuals plus the drawn frame-step row: the still in the Clip window and no `<video>`. The T-01 editor spec, amended only as below, must pass on a clean checkout.

### T-01 `tests/editor.spec.js` assertions that T-03 legitimately changes (F line 69: "Once T-03 is built, the controls and status lines drawn in Test S3-Marking are added to the editor, and this test then also allows them. Nothing else changes.")

| Assertion in T-01 editor.spec.js | Why it changes | Amend to |
|---|---|---|
| `#screen-editor svg text` toHaveText(EDITOR_TEXT) | State 1 adds "‹", "›", "Pause", "Frame 1" | EDITOR_TEXT plus exactly those four, in DOM order; nothing else |
| `input, form, video` count 0 | The Clip window shows the actual Clip (F lines 76, 91) | `input, form` = 0. `video` = 0 when `media/clip.mp4` is absent (the T-01 still shows); `video` = 1, inside the Clip window, when it is present |
| `getByRole('button')` count 0 | Rail rows, ‹, ›, the play triangle and the Pause/Play word become controls | Only the controls drawn: 4 rail rows, ‹, ›, the play triangle and the Pause/Play word (F line 93), plus "Mark this frame", "Move", "Clear" and ticks when they show |
| DOM unchanged after clicking the rings, names, play, playhead and track | Those are now marking controls | Wordmark, Thumbnail tile and Hang Time card clicks still change nothing; the rest are covered by the new T-03 tests |
| `requests.length` unchanged after clicks | Playing or seeking a video may make same-origin media range requests | No request leaves `127.0.0.1:4173`; no request other than the Clip media |
| Screenshot path `proof/editor-1280x800.png` | Pixels change (frame-step row, playhead at Frame 1, video frame) | Write to `proof/t03/editor-state-1.png` |

These stay as they are:
- `#marks-rail circle` = the 4 rings unchanged when nothing is marked (the highlight is a rect);
- `#hang-time text` count 4;
- no 1280-wide rect with rx;
- no line at y=720;
- the y=720 pixel row all Night;
- no storage keys or cookie;
- no "token", "credit" or "export" in page text;
- reload returns to Screen A;
- the wordmark is not a link or button;
- one "Thumbnail" and no "Preview".

## 8. Acceptance tests to automate (Playwright, viewport 1280×800, deviceScaleFactor 1, channel chrome)

One spec file, `tests/marking.spec.js`. Each test starts from a fresh load, then UPLOAD.

| # | Spec clause | Assert |
|---|---|---|
| M1 | F line 76 play/pause/step/see frame | Play advances the frame indicator and the playhead and shows the "Play" Ice state; pause stops; › from Frame k shows k+1 and ‹ shows k−1; clamps at Frame 1 and Frame N; the video's currentTime matches the frame (±½ frame) |
| M2 | F line 77, S3-H2, U11 any order | Place all four in the orders LL→IBP→IT→LM (state 2 order) and LM→IT→IBP→LL; every order is accepted; no row is disabled; no mark appears that the Customer did not place (no detection) |
| M3 | F line 78 drawn display | Ring r=11 and label at the click ±1 px; tick diamond at x(frame) ±0.5 px; rail lines "On the picture" and "Frame n" |
| M4 | F line 79 Move/Clear | Select via the ring, the tick and the rail row each shows Move/Clear at the drawn offsets; Clear returns "Not marked yet" and the empty rail ring; Move re-places (place-mark) or re-sets (moment-mark) |
| M5 | F line 80, U8 | The card shows the sentence with only IT, only LM, or neither placed; with both placed and LM after IT it shows `(tenths/10).toFixed(1)+" s"`, equal to `clip.hangTime` from the module; there is no input, slider or contenteditable in the card |
| M6 | F line 81 follows marks | Move IT 189→201 with LM 477 changes "2.4 s" to "2.3 s"; Clear IT or Clear LM returns the sentence |
| M7 | F line 82, 5a | LM < IT and LM = IT both show no number, the sentence and the 5a message text exactly; no "PROPOSED"; marks stay placed; Move of one that fixes the order shows the number and removes the bar |
| M8 | F line 83, 5b not built | The page never contains "not on a visible ball"; a place-mark anywhere on the picture (including sky) stands with no message |
| M9 | F line 84 pip | The pip is absent with no marks, present after any first mark, present while any mark remains, absent after clearing the last |
| M10 | F lines 85, 86 real values, Frame 1, hidden words | The first frame is "Frame 1"; "PROPOSED", "Example data", "example data" and "Marked" are never in the page text; "Frame n" values come from the Clip |
| M11 | F line 87 addendum 1A–4D | Scripted walk through 1A→1B→2A→2B→3A→3B→3C→4A→4B→4C→4D, with a screenshot at each (§9) |
| M12 | F line 88 crosshair at pointer | Hover at three different picture points: the crosshair centre equals the pointer ±1 px each time; with LL active the hint reads "Click on the picture to place Landing Location." |
| M13 | F line 89 place-mark every frame | Placed rings stay drawn at the same place after play, scrub and ±steps to other frames |
| M14 | F line 90, C1 | No request leaves 127.0.0.1; no storage keys or cookies after a full walk; no Token, Credit, Export, Style, Traice, Metadata, Batch, Add, delete or Preview text; reload → Screen A, nothing kept |
| M15 | S3-Editor amended (F line 69) | State 1 text is exactly the EDITOR_TEXT plus "‹", "›", "Pause", "Frame 1" |
| M16 | E3 clause | No marks → `clip.hangTime === null` and the card shows the sentence; no Flight Fit or Traicer anywhere in the UI |
| M17 | Clip not modified (S3-H2, E invariant 1) | The Clip media file's sha256 is unchanged after a full walk (the server serves a static file; assert no write path exists) |
| M19 | F lines 96–103 | Clicking the picture again with a placed, active place-mark leaves one ring, at the new spot. "Mark this frame" at another frame moves the tick. Esc and a click away end the selection. Clicking the active row changes nothing (DOM equal). Dragging on the track scrubs. Playing to the end stops on Frame N, paused. `video.muted === false`, and the Sound toggle reads Sound on. "Mark this frame" is never visible while playing. Every control's bounding box is inside 1280×800 and no two intersect, including with marks at the four picture corners and ticks at Frame 1 and Frame N. When nothing collides, controls sit at the drawn positions. |
| M20 | Frame-accurate stepping (§14) | On the synthetic Clip, the frame code read from the video equals the indicator's n for n in {1, 2, 3, 120, 121, 733, 1381, 1382}. 30 › steps from Frame 1 give 30 distinct, consecutive codes, and 30 ‹ steps give the reverse. |
| M21 | No-Clip fallback | With `media/clip.mp4` absent, the editor shows the T-01 still and no `<video>`, and the amended T-01 editor spec passes. |
| M18 | y=720 | In every proof screenshot, pixel row y=720 is all Night (7, 21, 38); no `line` at y=720 |

Also keep `tests/screen-a.spec.js` passing unchanged, and the amended `tests/editor.spec.js` (§7). Run `node --test test/` for T-04 unchanged.

## 9. Proof screenshots (1280×800, `proof/t03/`)

Produce one per state and step, from the live app. In CI use the synthetic Clip (§14). The local live proof with Jim's Clip is done by the Builder on the box, not by you:
- `state-1.png`, `state-2.png` (LL then IBP placed), `state-3.png` (all four, number shown), `state-4.png` (IBP selected, Move/Clear), `state-5a.png` (LM before IT, bar shown);
- `step-1a.png`, `step-1b.png`, `step-2a.png` (crosshair at pointer + hint), `step-2b.png`, `step-3a.png` (playing, captured mid-play), `step-3b.png`, `step-3c.png`, `step-4a.png`, `step-4b.png`, `step-4c.png`, `step-4d.png`;
- `step-2a-landing-location.png` (the F line 88 ruling).

Place marks at roughly the drawn positions, so the reviewer can compare against `frames/*.app-1280x800.png`.

## 10. Reference files (`frames/` in this packet)

- **App-size reference crops (1280×800, from the hash-verified sheet PNGs, colour-quantised):**
  - `state-1`, `state-2`, `state-3`, `state-4`, `state-5a`, and `state-5b-NOT-BUILT` (reference only);
  - `step-1a`, `step-1b`, `step-2a`, `step-2b`, `step-3a`, `step-3b`, `step-3c`, `step-4a`, `step-4b`, `step-4c`, `step-4d`;
  - `editor-t01-base`.
  - Each file is named `<name>.app-1280x800.png`.
- **Detail zooms:**
  - `detail-1a-active-row.2x.png`, `detail-1b-active-row-landing-location.2x.png`;
  - `detail-2a-crosshair.4x.png`, `detail-2a-hint.2x.png`;
  - `detail-3a-play-state.2x.png`, `detail-3b-mark-this-frame.2x.png`;
  - `detail-4a-move-clear-place.2x.png`, `detail-4b-tick-selected-move-clear.2x.png`;
  - `detail-5a-message.2x.png`, `detail-pip-thumbnail.2x.png`, `detail-3-hang-time-number.2x.png`.
- **App-relative SVGs and dumps:** `app-svg/<name>.app.svg` and `app-svg/<name>.dump.txt` for all 17 apps (numeric source of truth).
- **Full sheets:** `s3_marking.svg` and `s3_marking_flow.svg`, byte copies, same hashes as §0.

- `../CONTRADICTIONS.md` — full contradiction/gap list with line citations; `../MANIFEST.sha256` — hashes of every file in `frames/`.
- This packet is committed at `design/t03/` on branch `cursor/t-03-marking-f475`. Leave it as it is. The crops contain only the two images already public in `media/`, the Amelia still and its Thumbnail, and no other footage frames.

## 11. CHANGELOG and report

- Add a plain-English T-03 section to `CHANGELOG.md`, using the locked names.
- Report the PR, the head commit, the test results (all specs) and the `proof/t03/` list.
- Do not merge.

## 12. Language

On screen, use only the copy drawn. Never Credit, Preview, Traice or Traicer on this screen. TrAIcer appears as the wordmark only. The four mark names must be exact: Initial Ball Position, Impact Timing, Landing Moment, Landing Location.

## 13. PM rulings, 30 Nov 1:12 PM ET (FLOWS.md `5c3f8319…`, lines 90–103), replacing the former BLOCKED items

F line 90: "PM rulings, 30 Nov 1:12 PM ET, for T-03 only. Each is cheap to reverse."

- **Former B1: which Clip.**
  - F line 91: "Test Clip. The proof Clip is Jim's Amelia Hole 1 Shot 1, served locally. A browser-playable copy may be made for playback only. That copy is not the Clip of record, and the Clip itself is not modified. Jim, 30 Nov 1:12 PM ET: his footage is not private, so a trimmed copy for playback may be committed to the repo. Choosing a Clip for real is Intake (T-02), which is parked."
  - **On this branch, commit no footage.** `media/clip.mp4` is gitignored. F line 91 permits committing a trimmed copy later, but this branch does not do it. Tests use a synthetic Clip (§14).
- **Former B2: frame rate and count.** F line 92: "Frame rate. For this one proof Clip, a frame rate of 120000/1001 and its frame count may be set when the app is built. Reading the rate from the file belongs to Intake." The constants are in §14.
- **Former B3: play and pause.** F line 93: "Play and pause. The play triangle on the timeline and the Pause/Play word under it both play and pause the Clip. The word's copy is as drawn."
- **Former B4: the place-mark value.** F line 94: "What a place-mark records. A place-mark records a point on the picture, as x and y fractions of the picture. Whether it is tied to one frame is still open for T-05."
- **Former B5: between the drawn steps.** F line 95, "In between the drawn steps:":
  - F 96: "Clicking the picture or "Mark this frame" for a mark that is already placed puts it in the new spot. Move does the same."
  - F 97: "Escape, or a click away from the selected mark, ends the selection."
  - F 98: "Clicking the active rail row changes nothing."
  - F 99: "Scrub by dragging along the timeline."
  - F 100: "At the end of the Clip, playback stops on the last frame."
  - F 101: the editor player plays with sound, with a Sound on / Sound off toggle (PM ruling, 4 Dec 2026).
  - F 102: ""Mark this frame" is shown only while the Clip is paused."
- **Former B6: overlaps.**
  - F line 103: "Overlaps the frames don't draw. Keep every control fully inside the 1280x800 app, and don't let one cover another. Push it inward, and nothing more. The Designer may draw these cases later."
  - How to do it: compute each control's drawn position first. If it would leave 1280×800 (product UI also stays above y=720) or would cover another control, move it inward along the axis that needs it, by the smallest distance. No resizing, no new shapes, no restyling. When nothing collides, keep the drawn positions exactly.
  - Cases to handle:
    - a place-mark label or Move/Clear box near the right or bottom of the Clip window;
    - the moment Move/Clear box against the frame indicator (x ≈ 850–920) and against "Mark this frame" (x 280–428);
    - the 5a bar against the 2A hint (both in y 628–664);
    - the labels of two place-marks close together.

## 14. Clip handling (F lines 91–92)

- **Path:** the app loads the Clip from the fixed relative path `media/clip.mp4`. Add `media/clip.mp4` and `media/*.mp4` to `.gitignore`. Never commit any video on this branch.
- **Constants** in the app script, named clearly, with a comment citing F line 92:
  - `FRAME_RATE = { numerator: 120000, denominator: 1001 }`
  - `FRAME_COUNT = 1382`
  - Use FRAME_COUNT as N in x(f).
  - The count is confirmed with `ffprobe -count_frames` on the playable copy of Jim's Amelia H1 S1 and on the original: both decode 1382 frames, at 120000/1001. The original's container header claims `nb_frames=1465`, which is wrong; use 1382. Duration is 1382 × 1001 / 120000 = 11.528 s.
- **Showing Frame n:**
  - Pause, then set `video.currentTime = ((n − 1) + 0.5) × 1001 / 120000`. The half-frame offset lands inside frame n, never on a boundary.
  - Wait for `seeked` and then one `requestVideoFrameCallback` before updating the indicator or taking a screenshot.
  - ‹ is n − 1 and › is n + 1, clamped to 1…FRAME_COUNT.
  - While playing, read the frame from `requestVideoFrameCallback` metadata: `n = clamp(Math.floor(mediaTime × 120000 / 1001 + 1e-6) + 1, 1, FRAME_COUNT)`.
  - On `ended`, or when n reaches FRAME_COUNT, pause and show Frame FRAME_COUNT.
- **Video element:**
  - `<video playsinline preload="auto">` with no native controls (not muted; see F 101).
  - Positioned exactly over the Clip window (152, 88, 768×432) with an 8 px rounded clip and `object-fit: cover`, matching the still's `xMidYMid slice`.
  - Under the SVG overlays (marks, crosshair). Pointer events go to the overlay.
- **No file present:**
  - Probe `media/clip.mp4` once, with a HEAD request or the video `error` event.
  - If it is absent or won't play, insert no `<video>`. The Clip window shows the T-01 still `media/s3_editor_jim_clip_still_880x495.jpg` exactly as in T-01, so the T-01 visuals and tests still hold.
  - The frame-step row, playhead, indicator, rail, marks and Hang Time still work against FRAME_COUNT. The still stands in for every frame, as on the sheets.
- **Synthetic test Clip.** Create it at test time and never commit it.
  - In Playwright `globalSetup`, or a `pretest` script, if `media/clip.mp4` is absent, generate it. Install ffmpeg first if the runner lacks it.
  - Command, tested on the box (1382 frames, about 10 MB, about 3 s to encode):
    ```
    ffmpeg -y -f lavfi -i "testsrc2=size=1280x720:rate=120000/1001" \
      -vf "format=yuv420p,geq=lum='if(lt(Y,640),lum(X,Y),if(lt(X,768),255*mod(floor((N+1)/pow(2,floor(X/64))),2),16))':cb='if(lt(Y,640),cb(X,Y),128)':cr='if(lt(Y,640),cr(X,Y),128)',drawtext=text='%{eif\:n+1\:d}':fontsize=160:fontcolor=white:box=1:boxcolor=black@0.8:x=40:y=40" \
      -frames:v 1382 -c:v libx264 -profile:v high -pix_fmt yuv420p -g 12 -keyint_min 12 -sc_threshold 0 \
      -an -write_tmcd 0 -movflags +faststart media/clip.mp4
    ```
  - Each frame carries its 1-based frame number twice: as large burned-in text at the top left, so a reviewer can read it in screenshots, and as a **12-bit binary code** in the bottom band. Bit b is a 64×80 px square at video x = 64b … 64b+63, y = 640–719; white means 1.
  - Confirm with `ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames,r_frame_rate -of csv=p=0 media/clip.mp4`, which should print `120000/1001,1382`.
  - Delete the file after the run only if your setup created it.
- **Checking that each step lands on the right frame (M20):**
  - After showing Frame n, draw the video onto a 1280×720 canvas (`ctx.drawImage(video, 0, 0, 1280, 720)`).
  - Read `getImageData` at (64b + 32, 680) for b = 0…11. Luma above 128 is bit 1.
  - The code must equal n for n in {1, 2, 3, 120, 121, 733, 1381, 1382}. 30 › steps from Frame 1 must give 30 distinct, consecutive codes, and 30 ‹ steps back give the reverse.
  - This check passed on the box: frames 1, 2, 3, 120, 121, 733, 1381 and 1382 extracted with ffmpeg decoded to exactly those numbers.
  - The canvas read works because the file is same-origin.
