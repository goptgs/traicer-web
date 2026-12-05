# T-09a contradictions and choices

Prepared 30 Nov 2026, about 2:40 PM ET. Built against:
- TASKS.md `f1191820…b734` (T-09a is lines 388–400);
- FLOWS.md `591122ca…5784`;
- ENTITY.md `5e9c2c41…2288`.

Rule (PM): ask only when something is truly ambiguous. Otherwise make the cheap, reversible choice and note it in the PR.

## BLOCKER

None. T-09a shows nothing to the Customer ("It is not shown to the Customer", T 394), so it needs no frame, and no verified frame draws Marking Time. Contradiction 12 (the start point) was closed by the PM at 2:03 PM ET (F 305; E 208), and the three Architect defaults were confirmed at 2:15 PM ET (F 310). The T-05 base branch not existing yet is a sequencing dependency, not a blocker (CH10).

## CHOICE (proceed; list each in the PR body)

**CH1. Where the record lives and what it is called.**
- One plain record per Clip on the editor state, `state.markingTime`, next to T-05's `state.lastSent`.
- It is not a field on the T-04 clip object (`state.clip`), and not in the hand-off record.
- It is read only through `window.__markingTime()`, which returns a frozen `{ started, counting, milliseconds }`.

Reason: "recorded with the Clip" (E 87) with the least change to T-04 and T-05; T-05 brief §11 asked for exactly this. Reversible: internal only.

**CH2. Unit and clock.** Milliseconds, unrounded, from `performance.now()`, worked out on read with no timer. Reason: monotonic, cheap, and no rounding question for a measure with no target. If the computer sleeps while the page is visible, some browsers advance `performance.now()` and some don't; that edge is not specified and is left as the browser does it.

**CH3. "The TrAIcer page is visible" means `document.visibilityState === "visible"`.**
- A hidden tab or minimised window stops the count (T 396).
- A visible but unfocused window (the Customer looking at another app beside it) still counts. Focus and blur are not used.

Reason: T 396 names only "the tab is hidden or the window is minimised". Reversible: one listener.

**CH4. "That Clip is in front" is always true while the editor is open** in the single-Clip build. Screen A before UPLOAD has no Clip in front (Test E1, F 227), and the count cannot have started then. `inFront` is kept as a parameter for T-16. Clip selection is not built (Story 4 hold).

**CH5. The T-01 still fallback counts.** With no `media/clip.mp4`, the editor still shows the Clip (as the still) and accepts marks, so Marking Time starts and counts. Reason: Marking Time is about the Customer's time marking, not about the video loading. Contrast T-05, which sends nothing without the Clip because "the Clip itself" is part of the hand-off.

**CH6. What "the first mark placed" is.** A mark becomes non-null in `state.clip.marks`: a place, or "Mark this frame". Selecting a row, the crosshair, play, pause, step, scrub, clicking a tick or ring, Esc and an unfinished Move are not marks. The check runs at the top of T-05's `afterMarksChange()`, so no new call sites are needed.

**CH7. Nothing is logged.** Unlike T-05's `Flight Modeller received` line, Marking Time writes nothing to the console, because "It is not shown to the Customer" (T 394) and the console is visible to anyone. The live proof reads `__markingTime()` in the console instead.

**CH8. Playwright cannot hide a Chrome page, so the tests simulate it.** Checked on the box at about 2:38 PM ET with Playwright 1.58.2, `channel: 'chrome'`, headless and headed under Xvfb, also with Playwright's backgrounding flags removed: bringing a second page to the front and a CDP window minimise both left `document.visibilityState` as `visible`, with no event. So MT4/MT7/MT8 override `visibilityState`/`hidden` with an init script and dispatch a real `visibilitychange` event. The app code reads the same properties either way. A real tab switch is proved by the Builder in the live box-browser proof (BRIEF §9). Marks, ticks and the timeline are all driven by real `page.mouse` input.

**CH9. Tests use real waits with tolerances,** not Playwright's `page.clock`. Reason: `page.clock` also fakes the timers and frame callbacks PR #7's seek chain relies on, which would change T-03 behaviour under test. The exact arithmetic is proven by the node tests with fake `now` values.

**CH10. Built against T-05's brief, not its code.** `cursor/t-05-handoff-f475` returned 404 at about 2:40 PM ET. The brief names T-05's `afterMarksChange()`, `state.lastSent`, `hand-off.js`/`flight-modeller.js` load lines and the six-key record. The cloud agent must confirm these on the real branch head first; if the single hook is missing, it stops and reports (BRIEF §7).

**CH11. Spec text that is history, not a contradiction.**
- F 177 (Test S4-H8) still reads "from marking its Initial Ball Position". It is replaced by the 2:03 PM ET ruling (F 305: "This replaces 'from marking the Initial Ball Position' for instrumentation"), and S4-H8 is checked only when the Batch case is built (T 399). F 118 (S3-H8) already reads "from the first mark placed".
- The ticket header still says "Architect default, PM to confirm" (T 395). F 310 confirms every such default from TASKS 60a9c85f, and T 400 says they are confirmed.

Offered to the PM for tidying only.

**CH12. Version drift.** The brief pins f1191820 / 591122ca / 5e9c2c41. If any of these changes before the PR opens, re-check T-09a (T 388–400), ENTITY §8 (E 204–210) and F 305/F 310.
