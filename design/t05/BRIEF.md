# T-05 build brief: Marking Assistant sends the hand-off items to the Flight Modeller

Prepared 30 Nov 2026, about 2:35 PM ET (America/New_York), for the cloud coding agent building T-05 in `goptgs/traicer-web`. It includes the PM updates of 2:35, 2:50 and 2:55 PM ET.
If you hit something this brief does not cover, stop and report it. Do not improvise. **Read §7 (the T-04 display-only change) before you touch `src/marking-assistant.js`.**

---

## 0. Sources (verified on the box, 30 Nov 2026)

| File | sha256 | Note |
|---|---|---|
| TASKS.md | `f11918200ec695c158ebb1848ccfffa50b8393fd3ad2c29dddff70b85742b734` | PM-verified 2:55 PM ET. T-05 is lines 284–307. |
| FLOWS.md | `591122ca03d6054c9f52f35eb1189014113d64621089c889de25d49aeec05784` | Has "PM rulings, 30 Nov 2:50 PM ET (items 37-39)" at line 354. |
| ENTITY.md | `5e9c2c41d3bf7b7e08dca99cd072e7bf8ebd52f7aff6f03a6ef2748886e12288` | Has the same 2:50 PM ET block at line 268. |
| DOMAIN.md | `01e203a249e2284c2a2b444d5556b7d7037e43924efd9c56a432e7334865441a` | A stale glossary. FLOWS and ENTITY govern (FLOWS line 6). Not used here. |
| PR #7 head | `8f9d4a5e92771e0c5449171c812b14dafe5c6f44` on `cursor/t-03-marking-f475` | The base for this branch. |
| `src/marking-assistant.js` @8f9d4a5 | `717b0117…f1079` | T-04 module. It changes on this ticket; see §7. |
| `src/editor-ui.js` @8f9d4a5 | `f14d50a2…6977` | |
| `index.html` @8f9d4a5 | `57ca1199…5c69` | |
| `<main id="screen-a">…</main>` substring of index.html @8f9d4a5 | `9b34d980e0b226469341f96448c35bbbbc3154fdb4eca24812c52d7fd2508b4e` | Must stay byte-identical. |

Copies of the spec are in `/workspace/traicer-t05/spec/`. The T-05 text is also saved alone, as `spec/T-05.f1191820.txt`.

Line references: **T** = TASKS.md f1191820, **F** = FLOWS.md 591122ca, **E** = ENTITY.md 5e9c2c41.

**Branch and PR.** Branch from PR #7 head `8f9d4a5` and open a new PR. Say in the PR body that it sits on PR #7, which sits on PR #6. Do not merge any PR. Put every CHOICE from `CONTRADICTIONS.md` in the PR body.

**Sources rule (Jim, 2:20 PM ET, as relayed by the PM).** Use only:
- this brief;
- the locked spec;
- the verified frames;
- the `goptgs/traicer-web` history.

Do not use or copy any earlier prototype code, renders or flight models.

## 1. Goal

When all four marks are ready on the Clip in front of the Customer, the Marking Assistant sends the hand-off to the Flight Modeller (T 291–296, F 338–339, E 193–201, E 222). The hand-off is:
- **Initial Ball Position**, as a spot;
- **Impact Timing**, as a frame number;
- **Landing Moment**, as a frame number;
- **Landing Location**, as a spot;
- **the Clip itself**, as a reference, not a copy (T 304; F 359);
- Hang Time, unrounded (T 305; F 359: "may be sent but is not used for the end frame").

What a spot is:
- It is x and y fractions of the Clip's picture, not tied to any frame (T 295; F 94, F 89).
- x is measured from the left edge and y from the top edge, each from 0 to 1 (T 298).

How frames count:
- Frame numbers count from Frame 1, the first frame of the Clip (F 86).
- **Nothing is sent as seconds.** The earlier default "Impact Timing is sent as the time of its frame in seconds" is removed (T 302).

Until T-06a is built, the Flight Modeller's side only records what it receives (T 301). There is no Marks bundle (T 294; E 193).

**Nothing the Customer sees changes on this ticket.** No frame draws a hand-off, and none is needed. Add no control, word, colour, indicator, spinner or message. FLOWS forbids inventing UI (F 104), and so does the house rule.

## 2. Locked language (use exactly; in code comments, test names, PR text and CHANGELOG)

- **Traice** is the line.
- **Traicer** is the video made from the Clip. The Clip itself is never modified (E 15–31, invariant 1).
- **TrAIcer** is the product name only.
- **Token**, never Credit.
- **Thumbnail**, never Preview.
- The mark names are exactly: **Initial Ball Position**, **Impact Timing**, **Landing Moment**, **Landing Location**.
- Actors: **Marking Assistant** and **Flight Modeller** (two l's).
- Other terms: **Hang Time**, **Clip**, **Flight Fit**.
- Never: "Ball Spot", "Impact Moment", "Landing Spot", "trace", "tracing", "Marks bundle", "Exported Video", "Look", "Dispatcher".

A Domain Story's example order is never a required order. The four marks may be placed in any order (F 77). The hand-off is sent when the last missing one arrives, whichever that is.

## 3. Frames and coordinates

T-05 builds from no frame: "Nothing the Customer sees is on this ticket" carries through from T-05's earlier text, and the current text adds no screen. The coordinates below are the T-03 ones already in PR #7, and they are needed for the conversions and tests:

| Item | App coordinates (from `src/editor-ui.js` @8f9d4a5 and the T-03 frames) |
|---|---|
| Clip window (picture hit area `#picture-hit`) | x=152, y=88, w=768, h=432; the video uses `object-fit: cover` |
| T-03 stored place-mark | `{ x: (px−152)/768, y: (py−88)/432 }`: fractions of the Clip window |
| Timeline frame → x | `x(f) = 196 + 712 × (f − 1) / (1382 − 1)`, track at y=556 |
| Fixed Clip constants (F 92) | `FRAME_RATE = 120000/1001`, `FRAME_COUNT = 1382` |
| Rail rows | `#mark-initial-ball-position`, `#mark-impact-timing`, `#mark-landing-moment`, `#mark-landing-location` |
| "Mark this frame" | `#mark-this-frame`, rect x=280 y=592 w=148 h=28 (shown only while paused, with a moment row active) |

Example test points (integers, so the event coordinates are exact):

| Point | App coordinates | Picture fractions |
|---|---|---|
| IBP | (501, 336) | x = 349/768 = 0.4544271, y = 248/432 = 0.5740741 |
| LL | (623, 294) | x = 471/768 = 0.6132813, y = 206/432 = 0.4768519 |
| IBP2 (after Move) | (501, 384) | |
| LL2 (after Move) | (650, 280) | |

Timeline x values for the test frames:

| Frame | x |
|---|---|
| 1 | 196.000 |
| 121 | 257.869 |
| 189 | 292.927 |
| 201 | 299.114 |
| 400 | 401.712 |
| 477 | 441.411 |
| 600 | 504.823 |

## 4. Behaviour rules

R1. **What is sent.** Each send is one plain, deeply frozen object with exactly these six keys: Initial Ball Position `{x, y}`, Impact Timing `{frame}`, Landing Moment `{frame}`, Landing Location `{x, y}`, Hang Time `{seconds, exact:{numerator, denominator}}` unrounded, and Clip `{src, frameRate, frameCount, pictureSize}`. No other keys. No seconds on a moment, and no tenths.

R2. **The Clip goes as a reference.** `src` is `media/clip.mp4`. `frameRate` is 120000/1001 and `frameCount` is 1382. `pictureSize` is `video.videoWidth` and `video.videoHeight` after `loadedmetadata`. Never put file bytes, a Blob, an ArrayBuffer, a canvas or the video element in the record. Never fetch or re-encode the Clip. The Clip is not modified.

R3. **Picture fractions.** T-03 stores fractions of the 768×432 Clip window. Convert to fractions of the Clip's own picture with the cover maths: `s = max(768/w, 432/h)`, `dw = w·s`, `dh = h·s`, `ox = (768−dw)/2`, `oy = (432−dh)/2`, `px = (fx·768−ox)/dw`, `py = (fy·432−oy)/dh`. For a 16:9 picture this is the identity. Do not change what T-03 stores or draws.

R4. **When it is sent.** After every mark change, work out the record. If all four marks are placed, Hang Time is not null and the Clip reference is ready, send it. Send only when it differs from the last record sent. A Move to the identical spot or frame sends nothing.

R5. **Not ready means nothing is sent.** If any one of the four marks is not placed, nothing is sent: no partial record, no nulls.

R6. **State 5a.** When Landing Moment is at or before Impact Timing, Hang Time is null and nothing is sent. Once a Move puts Landing Moment after Impact Timing, one record is sent.

R7. **Clear.** After a Clear, nothing is sent and nothing is withdrawn. Earlier records stay. The last-sent memory resets, so when the four are ready again, one record is sent even if it equals an earlier one. The same reset applies on entering 5a.

R8. **The Flight Modeller only records, until T-06a.** `src/flight-modeller.js` exposes `FlightModeller` with `receive(record)` and a read-only `received` list, oldest first. It logs exactly `console.info("Flight Modeller received", record)`. No network, no storage, no timers, and no change to any mark, the Clip, the editor or the DOM.

R9. **Landing remains Customer-marked.** Sending never changes the marks, the rail, the ticks or the rings. The Flight Modeller never writes back.

R10. **The Clip not ready means nothing is sent.** When `media/clip.mp4` is absent, nothing is sent. When the four become ready before `loadedmetadata`, send once on `loadedmetadata`.

R11. **No Token.** No network request beyond what PR #7 already makes. No localStorage, sessionStorage, cookies or IndexedDB. A reload returns to Screen A.

R12. **Hang Time display is unchanged for the Customer.** The card still shows half-up tenths, rounded at display time only.

## 5. Code layout

- `src/hand-off.js`: `pictureFraction`, `handOffRecord`, `sameRecord`, `deepFreeze`. Node and browser. No DOM.
- `src/flight-modeller.js`: the recorder. Node and browser.
- `src/editor-ui.js`: `afterMarksChange()` at the end of `placeMark`, `setMoment` and `clearMark`, and once on `loadedmetadata`. `paintHang` uses `tenthsShown`. Nothing else.
- `index.html`: load the two new scripts right after `marking-assistant.js`. Do not touch Screen A.
- `src/marking-assistant.js`: only the display-only Hang Time change.
- Tests: `test/hand-off.test.js` and `tests/hand-off.spec.js`. Edit only the T-04 and M5 assertions listed in §7 of the build request.
- `CHANGELOG.md`: a T-05 section.

## 6. Must not change

Screen A stays byte-identical (`9b34d980…8b4e`). `tests/screen-a.spec.js`, `tests/marking.spec.js` and `tests/editor.spec.js` pass, with only the M5 edit. No video is committed. Nothing new on screen. `tools/static-server.js` is unchanged.

## 7. Hang Time rounding is display only

`workOutHangTime` returns the unrounded Hang Time `{seconds, exact:{numerator, denominator}}`, or null when Landing Moment is at or before Impact Timing. `tenthsShown(hangTime)` returns the half-up tenths for display and throws on null. There is no `tenths` field on the stored value. The card shows `(tenthsShown(hang) / 10).toFixed(1) + " s"`.

## 8. Acceptance tests

Playwright `tests/hand-off.spec.js`, real `page.mouse` coordinates, the synthetic 1382-frame Clip, serial. H1 through H12 as specified in the build request, plus the node tests for `handOffRecord`, `pictureFraction`, `sameRecord`, `deepFreeze` and the source-word check.

## 9. Proof

Committed under `proof/t05/`: `h1-all-four-sent.png`, `h1-received.json`, `u9-three-of-four.png`, `u9-received.json`, `5a-nothing-sent.png`, `5a-received.json`, `move-resent.json`, `clear-not-withdrawn.png`, `clear-not-withdrawn.json`, and `test-results.txt`. No video.

## 10. Out of scope

T-06a, T-06b, T-07, T-08, T-09a, T-09b, T-02a, T-02b, T-10 to T-13, T-18, any UI, state 5b, storage, and a committed Clip.

## 11. Leave room for T-09a

`afterMarksChange()` is the single hook for place, Move, Mark this frame and Clear. `lastSent` lives on the editor state for this Clip, not on a page global. T-05 does not use `document.visibilitychange`, timers or storage. It does not add fields to the T-04 Clip object.
