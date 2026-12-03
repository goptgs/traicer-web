# T-09a build brief: Marking Time for a Clip, start and keep counting

Prepared 30 Nov 2026, about 2:40 PM ET (America/New_York), for the cloud coding agent building T-09a in `goptgs/traicer-web`.
If you hit something this brief does not cover, stop and report it. Do not improvise. **Read §7 first: T-09a sits on T-05, which is still being built.**

---

## 0. Sources (verified on the box, 30 Nov 2026)

| File | sha256 | Note |
|---|---|---|
| TASKS.md | `f11918200ec695c158ebb1848ccfffa50b8393fd3ad2c29dddff70b85742b734` | PM-verified 2:55 PM ET. T-09a is lines 388–400 (T-09b 402–411). |
| FLOWS.md | `591122ca03d6054c9f52f35eb1189014113d64621089c889de25d49aeec05784` | Test S3-H8 line 118; Test C1 line 241; PM ruling 2:03 PM ET line 305; PM rulings 2:15 PM ET line 309–310 (all Architect defaults confirmed). |
| ENTITY.md | `5e9c2c41d3bf7b7e08dca99cd072e7bf8ebd52f7aff6f03a6ef2748886e12288` | §4 Clip "Recorded with the Clip" lines 78–87; §8 Marking Time lines 204–210. |
| DOMAIN.md | `01e203a2…441a` | Stale glossary. FLOWS and ENTITY govern. Not used. |
| Base branch | `cursor/t-05-handoff-f475` | **Does not exist yet** (GitHub 404 at about 2:40 PM ET). Being built from `/workspace/traicer-t05/BRIEF.md`. See §7. |
| PR #7 head | `8f9d4a5e92771e0c5449171c812b14dafe5c6f44` on `cursor/t-03-marking-f475` | T-05's base. The code facts in this brief are read from it. |
| `src/editor-ui.js` @8f9d4a5 | `f14d50a2…6977` | |
| `index.html` @8f9d4a5 | `57ca1199…5c69` | |
| `<main id="screen-a">…</main>` substring of index.html @8f9d4a5 | `9b34d980e0b226469341f96448c35bbbbc3154fdb4eca24812c52d7fd2508b4e` | Must stay byte-identical. |

Verified frames checked (`/workspace/traicer-customer-ui/story3/`): `s3_editor.png` `7d6d3675…`, `s3_marking.png` `49985809…`, `s3_marking_flow.png` `33b625f1…`, `s3_preview.png` `1ba9f4f7…`, `s3_export.png` `45b1fa53…`. **None draws Marking Time, and none needs to:** the ticket says "It is not shown to the Customer" (T 394).

Copies of the spec are in `/workspace/traicer-t09a/spec/`. The T-09a and T-09b text is saved alone as `spec/T-09a.f1191820.txt`.

Line references: **T** = TASKS.md f1191820, **F** = FLOWS.md 591122ca, **E** = ENTITY.md 5e9c2c41.

**Branch and PR.** Branch from the head of `cursor/t-05-handoff-f475` (the T-05 PR). Name it `cursor/t-09a-marking-time-f475`. Open a new PR. Say in the PR body that it sits on the T-05 PR, which sits on PR #7, which sits on PR #6. Do not merge any PR. Put every CHOICE from `CONTRADICTIONS.md` in the PR body.

**Sources rule (Jim, 2:20 PM ET, as relayed by the PM).** Use only:
- this brief;
- the locked spec;
- the verified frames;
- the `goptgs/traicer-web` history.

Do not use or copy any earlier prototype code, renders or flight models.

## 1. Goal

Record **Marking Time** with the Clip (E 87; T 394): the Customer's aggregate time on that same Clip, from the first mark placed on that Clip, whichever of the four it is (E 208; F 305; F 118).

- It **starts** when the first of Initial Ball Position, Impact Timing, Landing Moment or Landing Location is placed on the Clip. No mark is first by rule (F 305; a Domain Story's example order is never a required order).
- It **counts** only while that Clip is in front of the Customer **and** the TrAIcer page is visible. It does not count while the tab is hidden or the window is minimised (T 396; confirmed F 310).
- It **keeps its start** even if every mark is later cleared (T 397; confirmed F 310).
- It is kept **for the session only** (T 398; OPEN 11). A reload starts afresh.
- It does **not include upload** (E 208; F 118). Upload is over before the editor opens, and the count starts later, at the first mark.
- It does **not include time on any other Clip** (E 208). In the single-Clip build there is only one Clip; the per-Clip shape keeps this true when T-14/T-16 come (F 177, Test S4-H8, is checked when the Batch case is built; T 399).
- It has **no target** (E 208; F 118). Nothing compares it to anything.
- It does **not end** on this ticket. The end at the first Render is T-09b (T 402–411).

**Nothing the Customer sees changes on this ticket.** "It is not shown to the Customer" (T 394). Add no control, word, number, clock, colour, indicator, spinner or message. It is not sent to the Flight Modeller and not written to the console. FLOWS forbids inventing UI (F 104), and so does the house rule. Average Marking Time and Intake Time are Proposed and **not** on this ticket (E 210; T 400).

## 2. Locked language (use exactly; in code comments, test names, PR text and CHANGELOG)

- **Marking Time** (two words, capitalised). Not "marking duration", "edit time", "session time" or "timer".
- **Traice** is the line. **Traicer** is the video made from the Clip; the Clip is never modified (E invariant 1). **TrAIcer** is the product name only.
- **Token**, never Credit. **Thumbnail**, never Preview.
- Mark names exactly: **Initial Ball Position**, **Impact Timing**, **Landing Moment**, **Landing Location**.
- Actors: **Marking Assistant**, **Flight Modeller** (two l's), **Renderer**, **Importer**.
- Other terms: **Clip**, **Hang Time**, **Render**, **Intake** (only in "does not include upload; upload belongs to Intake").
- Never: "Ball Spot", "Impact Moment", "Landing Spot", "trace", "tracing", "Marks bundle", "Exported Video", "Look", "Dispatcher", "Vault", "Library".

## 3. Frames and coordinates

T-09a builds from no frame, because nothing is shown (T 394). The coordinates below are the T-03 ones in PR #7, needed only for the tests:

| Item | App coordinates (from `src/editor-ui.js` @8f9d4a5) |
|---|---|
| Clip window (`#picture-hit`) | x=152, y=88, w=768, h=432 |
| Timeline frame → x | `x(f) = 196 + 712 × (f − 1) / 1381`, track at y=556 |
| Rail rows | `#mark-initial-ball-position`, `#mark-impact-timing`, `#mark-landing-moment`, `#mark-landing-location` |
| "Mark this frame" | `#mark-this-frame` (only while paused, with a moment row active) |
| Play | `#timeline-play` |
| Move / Clear | `#selection-ui text` with text `Move` / `Clear` |

Test points: **IBP** (501, 336), **LL** (623, 294), **IBP2** (501, 384). Test frames: 1 (x 196.000), 121 (257.869), 189 (292.927), 477 (441.411).

## 4. Behaviour rules

R1. **The record.** Each Clip's editor state holds one Marking Time record, next to T-05's `lastSent` (T-05 brief §11). It is a plain object owned by the new module `src/marking-time.js`:

```js
{ started: false, visible: <bool>, inFront: <bool>, since: null, total: 0 }
// started: the first mark has been placed on this Clip
// visible: document.visibilityState === "visible"
// inFront: this Clip is in front of the Customer (true for the whole editor session in the single-Clip build)
// since:   clock reading (ms) when the current counting stretch began, or null when not counting
// total:   milliseconds counted in finished stretches
```

Counting means `started && visible && inFront`. The Marking Time so far is `total + (since === null ? 0 : now − since)`. The unit is milliseconds, unrounded.

R2. **Clock.** `performance.now()` in the browser (monotonic; it does not jump if the computer's clock is changed). The module never reads a clock itself; the caller passes `now`. A `now` earlier than `since` counts as 0 for that stretch, never as a negative.

R3. **No timers.** Do not tick. No `setInterval`, `setTimeout`, `requestAnimationFrame` or `requestVideoFrameCallback` for Marking Time. Settle the count only at a change (first mark, visibility change) and work it out on read.

R4. **Start: the first mark, whichever it is.** In T-05's single hook `afterMarksChange()` (T-05 brief §5 and §11), as its **first** statement, before the hand-off logic: if any one of the four marks on `state.clip.marks` is not null and the record is not started, call `noteFirstMark(record, performance.now())`.
- A place (Initial Ball Position or Landing Location) and "Mark this frame" (Impact Timing or Landing Moment) both start it.
- Selecting a rail row, moving the pointer, the crosshair, play, pause, step, scrub, clicking a tick or ring, Esc, and Move before the new spot or frame is set do **not** start it.
- Once started, later places, Moves and Clears never restart it, reset it or change `total`.

R5. **Count only while in front and visible.**
- `startMarkingEditor` creates the record with `visible = (document.visibilityState === "visible")` and `inFront = true`.
- Add one `document.addEventListener("visibilitychange", …)` in `bind()` that calls `noteConditions(record, { visible: document.visibilityState === "visible", inFront: true }, performance.now())`. It returns at once if there is no editor `state`.
- Window focus and blur do not matter. A visible window that is not focused still counts (CHOICE CH3).
- `inFront` is fixed at `true` in this build. It is a parameter so that T-16 can set it when the Customer selects another Clip. Do not build Clip selection.

R6. **Clears keep the start** (T 397). Clearing any or all marks leaves `started` true. The count goes on while visible.

R7. **Session only** (T 398; OPEN 11). No localStorage, sessionStorage, cookies or IndexedDB. No network. A reload returns to Screen A (PR #7 behaviour), and the record is gone with the page. After UPLOAD again, a fresh record is not started.

R8. **Not shown, not sent, not logged** (T 394).
- No DOM node, attribute or text is added or changed for Marking Time.
- It is not a key of the hand-off record. T-05's six keys stay exactly as they are (T-05 brief R1).
- `FlightModeller.receive` is never called because of a visibility change or a Marking Time change.
- No `console.*` call mentions Marking Time.

R9. **No Clip file still counts.** When `media/clip.mp4` is absent (T-01 still fallback, PR #7 M21), the editor still opens with the Clip in front as a still, and marks can be placed. Marking Time starts and counts the same way (CHOICE CH5).

R10. **No Token** (Test C1, F 241). Nothing here touches a Token, and nothing is collected.

R11. **A read-only view for tests, the live proof and T-09b.** Expose `window.__markingTime = function () { … }` from `startMarkingEditor`, next to `window.__testingShowFrame`. It returns a new frozen object `{ started, counting, milliseconds }` built from the record and `performance.now()` at the moment of the call. It must not let the caller change the record. It is the only way to read Marking Time in this build.

## 5. Code layout (fit the T-05 branch)

- **New `src/marking-time.js`.** UMD, same pattern as `marking-assistant.js` and T-05's `hand-off.js`: `require` from Node, global `MarkingTime` in the browser. Pure functions only, no DOM, no clock, no timers:
  - `createRecord({ visible, inFront })` → the R1 object, not started;
  - `noteFirstMark(record, now)` → if not started: `started = true`; `since = (visible && inFront) ? now : null`. If already started: no change;
  - `noteConditions(record, { visible, inFront }, now)` → if `since !== null`, add `max(0, now − since)` to `total` and set `since = null`; set the two flags; then if `started && visible && inFront`, `since = now`;
  - `milliseconds(record, now)` → R1 formula, never negative;
  - `isCounting(record)` → `since !== null`.
  - Header comment cites E 208, T 394–398 and F 305, and says "Not shown to the Customer. Ends at the first Render in T-09b."
- **`src/editor-ui.js`.** Only these changes:
  - in `startMarkingEditor`, add `markingTime: window.MarkingTime.createRecord({ visible: document.visibilityState === "visible", inFront: true })` to the `state` object, and define `window.__markingTime` (R11);
  - in `afterMarksChange()`, add the R4 start check as the first statement;
  - in `bind()`, add the one `visibilitychange` listener (R5).
  - Change nothing else. Do not touch `placeMark`, `setMoment`, `clearMark`, playback, seeking or painting.
- **`index.html`.** Add one line, `loadLocalScript("src/marking-time.js");`, directly after T-05's `loadLocalScript("src/flight-modeller.js");` line (so before `editor-ui.js`). Do not touch `<main id="screen-a">`.
- **Tests.** New `test/marking-time.test.js` (node:test) and new `tests/marking-time.spec.js` (Playwright). Edit no existing test.
- **`CHANGELOG.md`.** Add a T-09a section in the house style.

Do not touch `src/marking-assistant.js`, `src/hand-off.js`, `src/flight-modeller.js` or `tools/static-server.js`.

## 6. Must not change

- **Screen A:** the `<main id="screen-a">…</main>` substring keeps sha256 `9b34d980…8b4e`. `tests/screen-a.spec.js` passes untouched.
- **T-03, T-04, T-05:** every existing node and Playwright test on the T-05 branch passes unedited (screen-a, editor, marking M1–M27, hand-off H1–H12, T-04 node tests, hand-off node tests).
- **T-05 hand-off:** same six keys, same send rule, same Flight Modeller list.
- **No video committed.** `git ls-files '*.mp4' '*.mov'` prints nothing.
- **Nothing new on screen** (§1).

## 7. Depending on T-05 code that may not exist yet

At about 2:40 PM ET, `gh api repos/goptgs/traicer-web/branches/cursor/t-05-handoff-f475` returned **404 Branch not found**. This brief is written against the T-05 brief's design (`/workspace/traicer-t05/BRIEF.md` §5 and §11):

| T-05 brief names | T-09a uses it for |
|---|---|
| `afterMarksChange()` in `editor-ui.js`, the single hook called at the end of `placeMark`, `setMoment`, `clearMark` and once on `loadedmetadata` | The R4 start check, as its first statement |
| `state.lastSent` on the per-Clip editor state | Where `state.markingTime` goes beside it |
| `src/hand-off.js` (`MarkingHandOff`), `src/flight-modeller.js` (`FlightModeller`), with `loadLocalScript` lines after `marking-assistant.js` | Load order for `marking-time.js`; tests that the record keys don't change |
| Unrounded `hangTime` `{seconds, exact}` and `MarkingAssistant.tenthsShown()` | Not used by T-09a. Do not touch them. |

**Before writing code, check out the real T-05 branch head and confirm these names.** If the hook has a different name, put the R4 check in the real hook that every place, "Mark this frame", Move and Clear passes through, and say so in the PR body. If no single hook exists, **stop and report**: do not add new call sites in `placeMark`/`setMoment`/`clearMark` without the Builder's go-ahead. If T-05 added anything to `visibilitychange`, timers or storage (its brief forbids that), stop and report.

## 8. Acceptance tests

### Node (`test/marking-time.test.js`, fake `now` values)

- `createRecord` is not started, `total` 0, `since` null; `milliseconds(r, 999)` is 0.
- Before the first mark, `noteConditions` (hidden, visible, hidden) never starts it and `milliseconds` stays 0 (upload and pre-mark time are not counted).
- `noteFirstMark(r, 1000)` while visible; `milliseconds(r, 1600)` = 600. A second `noteFirstMark(r, 1500)` changes nothing: still 600 at 1600.
- Hidden at 2000, visible at 5000; `milliseconds(r, 5250)` = 1000 + 250 = 1250.
- Two hidden events in a row and two visible events in a row neither double-count nor lose time.
- First mark while hidden (visible false): started, not counting; visible at 3000, read at 3400 = 400.
- `inFront: false` at 2000, `true` at 4000: the 2 s between are not counted.
- `now < since` gives a 0 stretch, never a negative total.
- The source of `src/marking-time.js` contains none of `setInterval`, `setTimeout`, `requestAnimationFrame`, `localStorage`, `sessionStorage`, `indexedDB`, `cookie`, `fetch`, `XMLHttpRequest`, `document`, `console`, `Token`, `Credit`, `Preview`, `Vault`.

### Playwright (`tests/marking-time.spec.js`)

**Setup.** Same synthetic Clip as `marking.spec.js` and T-05's `hand-off.spec.js` (copy their `beforeAll`/`afterAll`: ffmpeg testsrc2, 1280×720, 120000/1001, 1382 frames, frame number burned in), `mode: 'serial'`.

**Real input.** Marks, ticks, rings and the timeline are driven with `page.mouse.click(x, y)` at app coordinates. Rail rows, Move, Clear, play and "Mark this frame" use `page.locator(...).click()`, which is real Playwright mouse input too. Never use `__testingShowFrame` or call editor functions directly. Never click at an x where a tick already sits.

**Visibility.** Playwright cannot make Chrome's page really hidden: on the box, with `channel: 'chrome'`, headless and headed under Xvfb, a second page brought to the front and a CDP window minimise all left `document.visibilityState` at `visible` with no `visibilitychange` event. So the tests set it with an init script, and the Builder proves a real tab switch in the live proof (§9):

```js
await page.addInitScript(() => {
  let v = 'visible';
  Object.defineProperty(Document.prototype, 'visibilityState', { configurable: true, get() { return v; } });
  Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get() { return v === 'hidden'; } });
  window.__setVisibility = (s) => { v = s; document.dispatchEvent(new Event('visibilitychange')); };
});
```

**Helpers:** `openEditor`, `toFrame(page, n)` (page.mouse.click on the track, then `__frameReady`, then `#frame-indicator` = `Frame n`), `place(page, rowId, x, y)`, `markFrame(page, rowId, n)` exactly as in T-05 brief §8; `mt(page)` = `page.evaluate(() => window.__markingTime())`; `hide(page)` / `show(page)` = `__setVisibility('hidden' | 'visible')`.

**Timing tolerances.** Real waits with `page.waitForTimeout`. A stretch of W ms must read between W − 50 and W + 600 ms; a hidden stretch must add less than 100 ms. Each test stays under 10 s.

| # | Name | Covers | Steps and pass condition |
|---|---|---|---|
| MT1 | `T09a-S3-H8 upload and the time before the first mark are not counted` | E 208; F 118 "does not include upload"; F 305 | 1. `openEditor`. Wait 1500 ms. Pass: `mt` is `{started:false, counting:false, milliseconds:0}`. 2. Click `#mark-landing-location` and wait 500 ms. Pass: still not started (selecting a row is not a mark). 3. `page.mouse.click(623, 294)`. Read at once. Pass: started, counting, `milliseconds < 300`. Save `proof/t09a/mt1-start.json` (all three reads). |
| MT2 | `T09a-F305 the first mark starts it, whichever of the four` | F 305; E 208 | Four sub-cases, each on a fresh `openEditor`, each first doing non-marking input that must not start it: click a rail row, play 500 ms then pause, `toFrame(121)`, press Escape. Pass after that: not started. Then the first mark is in turn: (a) Initial Ball Position at (501,336); (b) Impact Timing via "Mark this frame" at Frame 1, with no timeline move first; (c) Landing Moment via "Mark this frame" at 121; (d) Landing Location at (623,294). Pass each time: started immediately after that click and `milliseconds < 300`. Save `proof/t09a/mt2-whichever.json`. |
| MT3 | `T09a-S3-H8 aggregate time keeps counting while visible` | T 396 | After the first mark, wait 1000 ms. Pass: `milliseconds` in [950, 1600], `counting` true. Then place the other three marks (IT 189, LM 477, LL) and read again. Pass: it only grew; it never went down or reset. |
| MT4 | `T09a-T396 a hidden page does not count` | T 396 (confirmed F 310) | 1. Place IBP. Wait 500 ms. `hide`. Read a. Pass: `counting` false. 2. Wait 1500 ms. Read b. Pass: `b − a < 100`. 3. `show`. Wait 500 ms. Read c. Pass: `counting` true, `c − b` in [450, 1100]. 4. `hide`, `hide`, wait 500 ms, `show`, `show`, wait 300 ms. Pass: total grew by 300–900 ms (no double count). Save `proof/t09a/mt4-hidden.json`. |
| MT5 | `T09a-T397 every Clear keeps the start` | T 397 (confirmed F 310) | 1. Place IBP and LL, then IT at 189. Wait 600 ms. Read a. 2. Clear all three: click the IBP ring at (501,336), Clear; LL ring (623,294), Clear; IT tick at x(189), Clear. Pass: all three `#status-…` read "Not marked yet"; `started` and `counting` still true; read b ≥ a. 3. Wait 500 ms. Pass: still growing. 4. Place IBP again at (501,336). Pass: no reset (≥ previous read). Save `proof/t09a/mt5-clear.json`. |
| MT6 | `T09a-Move does not restart it` | T 397; R4 | Place IBP; wait 800 ms; read a. Select the IBP ring, Move, `page.mouse.click(501, 384)`. Read b. Pass: `b ≥ a`. Select the LM row and mark 477, then Move it to 121 through the tick, Move, `toFrame(121)`, "Mark this frame". Pass: still never below the previous read. |
| MT7 | `T09a-T394 not shown, not sent, not logged` | T 394; F 104; T-05 R1 | Collect `page.on('console')`. 1. Place all four (IBP, IT 189, LM 477, LL). Snapshot `#screen-editor` `innerText` and `outerHTML`. 2. Wait 1200 ms, `hide`, `show`. Snapshot again. Pass: both identical to step 1 (nothing on screen ticks or changes). 3. `innerText` contains no `marking time`, no `ms`, no `0:0`, no `sec` (case-insensitive, word match). 4. No element `id`, `class` or `data-*` matches `/marking-?time|timer|clock/i`. 5. `FlightModeller.received` has length 1 after step 2 (the visibility changes sent nothing), and its record has exactly T-05's six keys. 6. No console message contains `Marking Time` or `markingTime`. 7. `assertLaidOut` from `marking.spec.js` passes. Save `proof/t09a/mt7-not-shown.png` (1280×800 page). |
| MT8 | `T09a-C1 no Token, no storage, session only` | Test C1 F 241; T 398 | Collect requests. Do MT7 step 1, wait, hide/show. Pass: 1. All request URLs start `http://127.0.0.1:4173/`; none is POST or PUT. 2. localStorage, sessionStorage and `document.cookie` are empty, and `indexedDB.databases()` is `[]`. 3. Reload. Pass: Screen A with its exact copy (as screen-a.spec). 4. UPLOAD again. Pass: `mt` is `{started:false, counting:false, milliseconds:0}`. |
| MT9 | `T09a-R9 the T-01 still: Marking Time still starts` | R9; CH5 | Hold `media/clip.mp4` aside as M21 does. `openEditor` without waiting for video. Pass: `#clip-still` shown, `mt` not started. Place IBP at (501,336). Pass: started, counting. Restore the file in `finally`. |

**Run:** `npm ci && npx playwright install chrome` (if needed), then `node --test test/ && npx playwright test`. Report the counts. Everything on the T-05 branch must still pass. Expected: node = T-05 branch count + the marking-time tests; Playwright = T-05 branch count + 9.

## 9. Proof to produce (`proof/t09a/`, committed; no video)

| File | From |
|---|---|
| `mt1-start.json` | MT1 |
| `mt2-whichever.json` | MT2 |
| `mt4-hidden.json` | MT4 |
| `mt5-clear.json` | MT5 |
| `mt7-not-shown.png` | MT7 (it will look like a T-03 state; that is the point) |
| `test-results.txt` | `node --test` and Playwright summary lines |

The JSON files are the evidence. Each holds the reads in order, with the step that came before each.

The Builder separately runs a live proof with Jim's real Clip (Amelia H1 S1 playable copy) on `http://127.0.0.1:4174/` in the box browser: read `__markingTime()` in the console before and after the first mark, then really switch to another tab for about 10 s and back, and show the count did not grow while hidden. That is not the cloud agent's job.

## 10. Out of scope (do not build)

- T-09b: the end at the first Render. No `stop`/`end` function, no "first Render" logic, no freezing the value.
- Average Marking Time, Intake Time, any target or comparison (E 210).
- Showing Marking Time anywhere, or any new UI.
- Sending Marking Time to the Flight Modeller, a server or the console.
- Storage of any kind; keeping it across a reload (OPEN 11).
- T-14/T-16: more Clips, selecting a Clip, setting `inFront` to false.
- T-02a/T-02b, T-06a/T-06b, T-07/T-08, T-10 to T-13, T-18.
- State 5b. A trimmed Clip committed to the repo.

## 11. Leave room for T-09b (waits on T-08)

T-09b ends Marking Time at "that Clip's first Render", and "later renders, including re-traices, do not change it" (T 408). So:
- Keep the record per Clip on the editor state, not in a page global.
- Keep every count change going through `noteFirstMark` / `noteConditions`, so T-09b can add one `noteFirstRender(record, now)` that settles the stretch and stops counting for good.
- Keep `window.__markingTime()` as the single read.
