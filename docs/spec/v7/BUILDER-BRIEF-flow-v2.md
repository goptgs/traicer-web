# Builder brief — single-Traicer flow v2

Prepared 4 December 2026, America/New_York, by the TrAIcer Product Manager, for one cloud coding agent building in `goptgs/traicer-web`. Updated the same morning with Jim's ruling of 8:24 AM ET.

This is **one batched ticket**. Build the whole flow, open **one PR**, and do not pause between steps for review. Do not merge the PR. Do not invent a Batch case, accounts, a Style picker, or a second Token price.

If you hit something this brief does not cover, stop and report it. Do not improvise an entity-model change.

---

## 0. Sources and baseline

| Source | What to use |
|---|---|
| Spec | `/workspace/traicer-spec/v7/` after the 4 Dec 2026 flow v2 fold-in and Jim's 8:24 AM ET ruling: `ENTITY.md` (rulings 61–64), `FLOWS.md` (Test S3-FlowV2 and rulings 61–64), `DOMAIN.md` §0, `SINGLE-CLIP-TESTS.md` |
| App repo | `goptgs/traicer-web` |
| Baseline | PR #23, branch `cursor/physics-flight-f475`, head **`9c4ecfe`** (`Track leads the physics fit; smooth blend to Landing Location; IT row marks the paused frame`). Live at `http://traicer.golf/app/` |
| New branch | Branch from `9c4ecfe`. Suggested name: `cursor/flow-v2-f475`. Open one PR onto the same base PR #23 uses (or onto that branch if that is the repo's current integration branch). Say in the PR body that this ticket sits on PR #23 at `9c4ecfe`. |

The physics Flight Fit in PR #23 is to be reused, not rewritten. This ticket is the Customer flow, playback, Export progress, and the default Style look.

---

## 1. Why this ticket exists

Jim tested the live app against ShotTracerPro (STP) on the same Clip.

- Ours: Impact Timing could show a frame number and still stay "Not marked yet", because there was no way to commit it (clicking the row only took the frame you were already on). The line swung far left and then bent back to the landing spot. Play jumped to the end of the Clip. The line appeared drawn in full and static. Export showed a bare wait for about 45 s, with no progress.
- STP: an explicit step-by-step flow (Set Impact Frame; click the ball on about 12 frames, with auto-step; Continue to Set Landing Point; Create Line). The line animates with the ball. Export shows a progress bar. The line is red-orange turning yellow near the apex, tapers thick to thin with perspective, has a soft glow, and has no markers.

Jim's ruling: copy the essence of STP, with a UX a bit simpler but no less explicit. There is no separate "mark the ball" step. The Customer marks the ball once, on the Impact frame (the first frame at or after impact). Jim, 4 Dec 2026, 8:24 AM ET: after Ball at impact and the Landing Location are marked, the Flight Modeller tracks the ball automatically and estimates Hang Time from the track and the landing spot. Hang Time is shown on Watch pre-filled and is Customer-adjustable (0.1 s steps; a change refits). The steps are Ball at impact, Landing, Watch, Export. Customer ball clicks with auto-step are only a fallback (fewer than three tracked positions, or Fix the ball track).

---

## 2. Scope

**In, all in this one PR:**

1. Replace the free-form Marks panel (`#marks-rail` and its rows in `index.html`) with the four-step flow in Test S3-FlowV2: Ball at impact, Landing, Watch, Export.
2. One activity for Ball at impact: one click captures Initial Ball Position and Impact Timing; the primary button commits them.
3. Landing: the Customer clicks and commits the Landing Location only. Hang Time is not entered on this step. Commit starts automatic tracking and the Hang Time estimate, and moves the Customer to Watch, with progress shown.
4. Watch: show progress while the Flight Modeller tracks, estimates Hang Time, and fits; then auto-play from impact, drawing in time with the ball, tip on the ball while it is tracked; Hang Time pre-filled and adjustable (0.1 s steps, 0.1 to 10; a change refits); Play / Pause from any position; Play at the end restarts from impact; the line holds after landing until the Clip ends.
5. Fallback only (not a header step): if fewer than three positions are tracked, or the Customer chooses "Fix the ball track", they click the ball with auto-step until there are at least three positions, then the Flight Modeller estimates or refits.
6. Default Style look: warm gradient, perspective taper, soft glow, no markers.
7. Export: label "Export (1 Token)" when a Token would be collected; a percentage progress bar, then the save; the Exported Traicer draws the same animated Traice. C2 still holds: a free copy of an unchanged already-Exported Traicer must not claim a Token.
8. Keep Tokens in the top right (`#token-balance`, painted in `src/renderer.js` `ensureChrome` / `src/editor-ui.js` `paintBalance`). Keep the Thumbnail column, the Clip window, the timeline, the frame stepper (`#step-back`, `#step-forward`, arrow keys), and the zoom bubble (`#hover-zoom`). Move `#hang-time-input` / up / down onto Watch, pre-filled.
9. A Playwright end-to-end test of the whole flow, plus updates to existing tests that target the withdrawn rail.

**Out:**

- Story 4 / Batch UI, Add, delete, other Clips.
- Merging any PR.
- A new physics solver. Reuse `src/flight-fit.js` and `src/flight-modeller.js` as they are at `9c4ecfe`.
- A Style picker. v1 still ships one default Style.
- Buying Tokens, accounts, Format / Vertical cropping.
- Changing Screen A.
- Changing Token rules (C1, C2, C3, item 38, item 39).

---

## 3. Files and components to change

Work in the existing vanilla JS app. Do not introduce a framework.

| File | What to do |
|---|---|
| `index.html` | Remove `#marks-rail`, `#mark-initial-ball-position`, `#mark-impact-timing`, `#mark-landing-location`, `#row-highlight`, `#marks-title`, `#marks-sub`, and the 30 Nov Hang Time card chrome that lived on the rail. Add a step header (four named steps: Ball at impact, Landing, Watch, Export), `#step-instruction`, and a primary commit button (for example `#step-commit`). Keep `#clip-window`, `#timeline`, `#frame-step`, `#hover-zoom`. Move `#hang-time-input` / up / down onto Watch, pre-filled with the estimate. Add a progress element for Watch (track, estimate, and fit) and one for Export (for example `#fit-progress`, `#export-progress`). Add a "Fix the ball track" control on Watch. |
| `src/editor-ui.js` | This is the main file (`startMarkingEditor`, `togglePlay`, `beginPlayback`, `onRow`, `placeMark`, `setMoment`, `afterMarksChange`, `onExportClick`, `bind`). Replace the rail state machine (`ROWS`, `onRow`, `paintRail`) with a four-step state machine. Ball at impact: a click on `#picture-hit` places the mark on the current paused frame; the button label is `Set ball at impact (frame N)`; a later click before commit only moves the mark; commit writes both `MarkingAssistant.markInitialBallPosition` and `MarkingAssistant.markImpactTiming`. Landing: a click places Landing Location; commit sends the first hand-off (impact + landing + Clip) and starts automatic tracking and the Hang Time estimate; the Customer is then on Watch, with progress. Do not wait for a Customer-entered Hang Time before that work. Fallback (not a header step): if fewer than three positions are tracked, or the Customer chooses "Fix the ball track", accept clicks with auto-step until there are at least three, then estimate or refit. Watch: pre-fill `#hang-time-input` with the estimate; an adjust in 0.1 s steps calls `setHangTime` and refits. Fix playback: `togglePlay` / `beginPlayback` must start from the frame on show, not jump to the end; after the fit, start from Impact Timing on its own; Play at the end restarts from Impact Timing (`watchPlay`, `stopOnLast`, the `video.ended` branch). Drive `Renderer.frameShown` so the Traice draws in time with the ball (`render` already calls this). Show track/estimate/fit progress, then Export percentage progress. |
| `src/marking-assistant.js` | Keep `setHangTime` (0.1 s to 10 s) for the Customer adjustment on Watch, and accept a Flight Modeller estimate being written onto the Clip before that. Add a way to record Tracked Ball Positions, including a Customer-corrected flag or equivalent for the fallback. There is no Landing Moment, and there must not be one. |
| `src/hand-off.js` | The first `handOffRecord` is ready when Initial Ball Position, Impact Timing and Landing Location are present, with the Clip (Test U9). It must not include Landing Moment, and it must not wait for Hang Time or Tracked Ball Positions. Those are produced by the Flight Modeller after this send. A later adjust of Hang Time is a new send that refits. |
| `src/ball-tracker.js` | Reuse `track`. Do not silently retune the detector. Tracking starts automatically after Landing is committed (from frame N+1). The click-and-auto-step UI in `editor-ui.js` is only the fallback (fewer than three tracked positions, or Fix the ball track). A Customer-corrected position on a frame is the position the fit must use for that frame. |
| `src/flight-modeller.js` | Start automatic tracking and the Hang Time estimate when the first hand-off (impact + landing + Clip) is received, then make the Flight Fit (`receive` / `whenSettled` / `onChange`). Estimate Hang Time from the track and the landing spot, write it onto the Clip, and expose progress so Watch can show it. A later Hang Time adjustment refits. Keep the PR #23 physics: fitted to the track, then a smooth blend to Landing Location at Hang Time. |
| `src/flight-fit.js` | Reuse, and add a Hang Time estimate from the track and the Landing Location (Jim, 4 Dec 8:24 AM ET). The Customer-facing automatic path needs at least three tracked positions; otherwise use the click fallback, then estimate. The solver at `9c4ecfe` prefers four points for a track-led fit and otherwise falls back to an impact-to-landing flight over Hang Time. Do not invent a new solver. If a 3-point track cannot take the track-led path, keep the existing fallback, and say so in the PR body. Do not change launch / spin / camera bounds without asking. |
| `src/renderer.js` | `pointsUpTo` already clips the line to the frame on show. Keep that, and make the visible tip sit on the ball while that frame is a tracked or clicked frame. After the landing frame, keep the complete Traice to the end of the Clip (`pointsUpTo` already caps at `endFrame`). Remove any leftover landing markers if present. `#export` is created in `ensureChrome`; relabel it, widen it as needed, and leave `#token-balance` in the top right. |
| `src/style.js` | Change the one default Style (`DEFAULT` layers) from the cyan/white brand-accent solid (`#1AD6F5`) to a warm gradient (red-orange, turning yellow near the apex), a perspective taper (thicker near the ball / camera, thinner into the distance), a soft glow, and no markers. `TraiceStyle` remains the API. Update `tests/style.spec.js` and `test/style.test.js` to the new look. |
| `src/exporter.js` | `record` / `download` must report percentage progress and must draw the same animated Traice (in time with the ball, same Style, holds after landing to the end of the Clip). Hook that progress to `#export-progress` from `onExportClick`. |
| `src/export-rules.js`, `src/cashier.js`, `src/clip-intake.js`, `src/playback-copy.js`, `src/frame-reader.js`, `src/marking-time.js` | Leave the rules alone unless a call site must pass the new hand-off. Marking Time still starts at the first mark placed (`noteFirstMark` when the Ball at impact mark is committed). |

Suggested (not mandatory) DOM ids, so tests have a stable handle: `#step-header`, `#step-instruction`, `#step-commit`, `#track-dots`, `#fit-progress`, `#export-progress`. If you use different ids, use them consistently in the new test.

---

## 4. Acceptance criteria, by step

These are Test S3-FlowV2, written as build checks. All must pass in the one PR.

### Editor chrome (Test S3-Editor, updated)

- After one Clip is handed in, the step header shows **1 Ball at impact**, **2 Landing**, **3 Watch**, **4 Export**. None is checked. The Customer is on step 1.
- Each step has one plain instruction line and one primary button.
- A committed step shows a check mark. Clicking a checked step goes back to it so it can be redone. Changing a committed input clears later steps that depend on it; those steps must be done again. Work stays on the Clip (`MarkingAssistant` / hand-off), not only on the screen.
- `#marks-rail` and the old mark rows are gone. Tokens stay in the top right. The Thumbnail column, timeline, frame stepper and zoom bubble remain. No Batch controls. No Token is collected (C1) until an Export that is due a Token.

### 1. Ball at impact

- Instruction, exactly: `Step to the first frame where the ball has been struck, then click the ball.`
- The Clip is paused. The frame stepper and the arrow keys work. The zoom bubble is on.
- One click on the picture captures Initial Ball Position (the position) and Impact Timing (the current frame). The primary button shows `Set ball at impact (frame N)` and is the only way to commit both. Clicking again before committing only moves the mark. The button is not enabled until the ball has been clicked.
- After commit, step 1 is checked and the Customer is on step 2, Landing.
- It must be impossible to have a frame number on screen and still have Impact Timing "Not marked yet". There is no Impact Timing rail row.

### 2. Landing

- The Customer clicks the Landing Location, with the zoom bubble, and commits it. Hang Time is not entered on this step.
- After commit, step 2 is checked, the first hand-off is sent, and the Flight Modeller tracks the ball automatically and estimates Hang Time. The Customer is on step 3, Watch, with progress shown.

### Fallback, not a header step

- If fewer than three positions are tracked, or the Customer chooses `Fix the ball track`, they click the ball with auto-step (each click advances one frame) until there are at least three positions, tracked or clicked. Then the Flight Modeller estimates or refits. This UI is not a fifth header step.

### 3. Watch

- While the Flight Modeller tracks, estimates Hang Time, and fits, progress is shown (not a silent wait, not a bare spinner with no number).
- Hang Time is shown pre-filled as the estimate. Reuse `#hang-time-input`, `#hang-time-up`, `#hang-time-down` on this step. The Customer may adjust it in 0.1 s steps, from 0.1 s to 10 s. A change refits the Traice. Landing Location does not shorten Hang Time (Test U12 / current `marking.spec.js` M5, moved to Watch).
- The Traice then plays automatically from Impact Timing, drawing in time with the ball. While a frame is a tracked or clicked frame, the tip of the line sits on the ball.
- Play and Pause work from the frame on show. Play must not jump to the end of the Clip. Play at the end of the Clip restarts from Impact Timing. The line holds after landing until the Clip ends.
- Default Style: warm gradient, perspective taper, soft glow, no markers.
- No Token is collected (U3, C1).

### 4. Export

- One control, `#export`. Label **Export (1 Token)** when a Token would be collected. If this is another copy of a Traicer already Exported, unchanged (C2), the control must not claim a Token.
- Choosing it shows a **percentage** progress bar, then the save (`Exporter.download`, filename `...TrAIcer vN.mp4`).
- The export draws the same animated Traice (not a static full line from frame 1, and not a different Style).
- Token rules unchanged: first or changed Traicer collects 1 Token and the top-right balance updates at once; unchanged copy is free; at 0 Tokens a due Export is unavailable and the OPEN 8 line shows. Tests may still set `window.__startTokens`.

---

## 5. Playwright tests

Add **`tests/flow-v2.spec.js`**, one end-to-end path (plus tight cases below if they do not already live in updated unit tests).

**Clip.** If a file named like `2026.09.26 Amelia Hole 2 Shot 2 CLIP_1409742.mp4` (or another Amelia Hole 2 Shot 2 Clip) is already in the repo or in `local-media/` / `test-clips/`, use that. It is **not** in the repo at `9c4ecfe`. In that case use the existing Amelia test Clip already used by the suite: `test-clips/2026.09.26 Test Hole 1 Shot 1 CLIP.mp4` (and the helper in `tests/helpers/clip.js`). Do not commit new footage in this PR unless the file is already present. `tools/e2e-amelia.js` may be updated to the new steps, still defaulting to the Amelia Clip path it already documents.

The e2e must, in one sitting:

1. Hand the Clip in through the real chooser (reuse `tests/helpers/clip.js`).
2. Assert the step header, step 1 instruction, and that `#marks-rail` is absent.
3. Step to a frame, click the ball, read `Set ball at impact (frame N)`, commit, and assert both marks are recorded and step 1 is checked. Clicking the picture again before commit must move the mark, not commit it.
4. Mark and commit Landing Location only (no Hang Time entry on this step). Assert the Customer is then on Watch, with progress, and that tracking starts on its own.
5. Assert Hang Time is pre-filled on Watch (do not invent a value in the test; read the estimate). Adjust it by 0.1 s and assert the Traice is refitted. If this Clip yields fewer than three tracked positions, assert the fallback (click the ball, auto-step) appears and is required before the Traice is shown; otherwise assert "Fix the ball track" can open that fallback. A synthetic or short fixture may be used for the fewer-than-three case.
6. Assert Watch auto-plays from Impact Timing, and that the Traice is not fully drawn on a frame before or at impact. Pause, Play from mid-flight (must not jump to the end). Seek or step to the last frame, Play, and assert it restarts from Impact Timing.
7. Assert `#token-balance` still starts at 10, Export is labelled for a Token, a percentage progress bar appears, one Token is collected, and the Clip file is unchanged (SC-1).

Update, do not leave failing, the tests that target the withdrawn rail or the old "any order" / "Mark this frame" path, including at least:

- `tests/editor.spec.js` (it currently asserts `#marks-rail`, three mark rows, and the old Hang Time card)
- `tests/marking.spec.js` (it currently clicks `#mark-impact-timing`, tests any-order, and M5 Hang Time — keep the Hang Time 0.1 s bounds, move the control to Watch as an adjustment of the estimate)
- `tests/traice-preview.spec.js` (progressive draw; tighten if it allowed a full static line)
- `tests/hand-off.spec.js`, `test/hand-off.test.js`
- `tests/style.spec.js`, `test/style.test.js`
- any other test that names `#marks-rail`, `#mark-impact-timing`, Landing Moment, or "four marks"

Existing Export / cashier / intake tests should keep passing: `tests/export.spec.js`, `tests/export-copy.spec.js`, `tests/export-guards.spec.js`, `tests/export-iteration.spec.js`, `tests/intake.spec.js`, `tests/screen-a.spec.js`, `tests/marking-time.spec.js`.

---

## 6. Batch flags (do not decide these in this PR)

Story 4 is not this build. These single-Clip decisions would bind the multi-Clip case if they leaked. Keep work on the Clip, and flag them in the PR body if anything in the implementation would make them harder later.

1. **Step state belongs with the Clip.** When Batch arrives, a Clip left must keep its marks, Tracked Ball Positions, Hang Time, Flight Fit, Style, which step it is on, and Traicer (updated Test U5). Do not keep the current step only in a page-global variable that would be lost or copied when a second Clip is selected.
2. **Do not force the Customer to finish one Clip before starting another.** The four steps are required order *inside* one Clip, not across Clips. The Customer may still, later, select any Clip at any time (Test U6).
3. **Do not bake "always 1 Token" into a multi-Traicer Export.** The single-Clip button says "Export (1 Token)" when a Token is due. OPEN 4 is still open: one Export may later cover one or more Traicers, and how many Tokens that collects is not decided. C2 (free unchanged copy) must remain expressible.
4. **Tracked Ball Positions are per Clip.** Nothing is copied from one Clip to another. Corrections are not a global track.
5. **Keep the Thumbnail column.** It is the framing for Batch. Do not replace it with the step header, and do not invent Add / delete / other Clips on this editor.
6. **Auto-play on Watch is per Clip.** Switching Clips later must not start another Clip's Traice, or skip it, as a side effect of this ticket.
7. **Default Style look is per Traicer / Clip**, not a session-wide override that later Clips could not replace.

---

## 7. Entity-model conflict, for the PR body, not for you to resolve

Jim, 4 Dec 2026, 8:24 AM ET, locked Hang Time as a Flight Modeller estimate from the track and the landing spot, which the Customer may adjust on Watch. He did not restore a Landing Moment mark. You must **not** put Landing Moment back, you must **not** require Hang Time as a Customer entry on Landing, and you must **not** invent a Trajectory entity.

The earlier 4 Dec fold-in that made Hang Time a required Customer input and that made Follow the ball a required step is withdrawn. Build to the 8:24 AM ET ruling (ENTITY and FLOWS rulings 61–64). Mention in the PR body that this supersedes both that morning fold-in and the 29–30 Nov derived-from-Landing-Moment Hang Time. Do not "fix" anything by restoring Landing Moment or by adding a new domain name.

---

## 8. Definition of done

- One branch from `9c4ecfe`, one PR, no merge.
- `npm test` (Playwright) passes, including `tests/flow-v2.spec.js` and the updated existing tests.
- A short PR body: what changed in the four steps, how Hang Time is estimated and adjusted, which Clip the e2e used, the 3-versus-4 track-led fit note if it came up, and the Batch flags if any implementation choice touches them.
- The Clip itself is never modified. No Token is collected before a due Export.
