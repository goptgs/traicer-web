## What this does

Story 4: work on several Clips in one session. Built to the PM rulings of 5 Dec 2026, 3:45 PM ET (FLOWS.md, Story 4), plus the rail-name follow-on of 5:03 PM ET (wrapping, not a middle cut). The single-Clip flow works as before.

- **Several Clips at once.** UPLOAD takes several Clips in one go. An Add tile at the foot of the rail adds more later, without changing the Clip being worked on. Each Clip is checked, its Metadata read and its Thumbnail made, one after another. The first Clip that passes opens the editor and is selected, so "no Clip selected" never shows (OPEN 13).
- **Each Clip keeps its own work.** Marks, Hang Time, Fade off after, Traicer and Marking Time stay with each Clip for the session. Clicking a tile switches straight away, with no question, and the Clip resumes exactly where it was left. Its Traice is shown again as it was, not made again.
- **Only the Clip in front is decoded.** Leaving a Clip pauses it, stops any ball tracking on it, and empties and removes its video element. If tracking was cut short, it is done again on return.
- **Tiles.** Each tile shows the file name and the Clip's state: not started (plain), in progress (pip), Ready or Exported (badge). A remove (x) on the tile asks first only if the Clip has marks.
- **Rail names.** A name that fits on one line in the 96 px tile is shown as it is. Otherwise it wraps onto up to 2 lines, breaking at spaces (and inside a word only if that word is wider than the line). If it still does not fit, the file extension is dropped and it is wrapped again. If it still does not fit, the start is cut with a leading "…", keeping as much of the end as fills 2 lines (for example "…Amelia Hole 2 Shot 1"). Never a middle cut. The full name is the tooltip. The tile is 14 px taller (98 px, was 84) so the second line has the same gap under it. The Ready badge and the remove (x) stay on the thumbnail.
- **A Clip that fails the check** stays in the rail with "Could not be brought in" and a remove (x). The panel shows the OPEN 9 line: "This Clip could not be brought in. Your other Clips are unaffected." The other Clips carry on.
- **Export all Ready (N)** sits beside Export once there are two or more Clips, with "Uses N Tokens" under it.
  - Each Ready Clip exports in turn as its own MP4, named after its Clip.
  - Progress shows per Clip in the panel and on its tile.
  - It is one Token per Exported Video. A failed Export collects none, and the rest carry on.
  - With fewer Tokens than Ready Clips, the button reads "Not enough Tokens" and nothing is exported.
- **Leaving the page** with marks that have not been Exported asks the browser's standard "Leave site?" question.

## How it is built

This was a contained refactor. The editor already kept everything about one Clip in a single object. Now there is one such object per Clip, and switching swaps which one is in front.

- Renderer gains `restore` (show a kept Traicer again).
- FlightModeller gains `abandon` (stop tracking when the Clip leaves).
- Nothing else in the Flight Modeller, Renderer, Exporter or Token rules changed.

## Tests

- New `tests/story4.spec.js` covers S4-H1 to S4-H7, U5, U6 and U7, plus rulings 1, 4, 5, 6 and 7. That includes switching mid-marking, Export all, the not-enough-Tokens block, no charge on a failed Export, and rail names: two long names that share a date still show "Hole 2 Shot 1" and "Hole 2 Shot 2" (no middle ellipsis, at most 2 lines), a short name is unchanged, and a very long name is cut from the start. It uses short clips that it makes itself with ffmpeg; no media is committed.
- Existing tests that asserted the file chooser takes a single file now expect several, per ruling 1 (7 assertions in 4 files).

## Ball track fix: a drive straight away from the camera (Everglades H1S2)

- **Problem.** The ball climbs 0.08 of the picture height in the first frame. The launch window reached 0.07, so the tracker took a blob beside the Ball at Impact mark, then followed grass and a white shoe down the picture (14 positions, y 0.66 to 0.99). The Flight Fit threw them out and drew the landing-only flight, and the editor stored that junk track on the Clip, so a redo never tracked again.
- **Tracker (`src/ball-tracker.js`).** The launch window grows faster (0.03 + 0.09 per frame, was 0.02 + 0.05). A launch blob counts only if it has risen from the mark by a ball radius; a blob beside it, behind it or below it is refused (the old "left it well behind" clause let the glint through). Once the ball is rising, a candidate more than half a ball radius below its last position is refused. No change to the thresholds that gate brightness, size or speed.
- **Editor (`src/editor-ui.js`).** The tracked positions are kept on the Clip only if the fit used them (and not the outliers it dropped). A track the fit threw out as junk (no apex, or far off its own flight) is not kept, so a redo tracks again. A sane track that only misses the Landing Location (`lands-off` alone) is still kept, because the tracker would find the same positions and moving the mark then refits at once. The flow-v2 drag check (refit under 1.5 s on the Amelia Clip with the bot-made Landing Location) needs that. **PM to confirm:** the literal rule, never keep a discarded track, would re-track the Clip, about 5.7 s on Amelia, on every Landing Location drag whose mark the track does not reach.
- **Tests.** New H1S2 fit fixture (`test/fixtures/h1s2-track-it137.json`, positions only, not the Clip): most positions rise from the ball, the arc rises then falls, it lands on the mark. Two new tracker tests (fast climb with a shoe below; blobs beside or below the mark). A Playwright test shows a discarded track is not stored and the next hand-off carries none. Two older synthetic tracker tests used a ball crossing level at the mark; they now climb as they cross, as a launched ball does.
- **Run.** Unit 96 of 96 (was 91). Full Playwright run: 137 passed, flow-v2 failed on the first strict version of the store rule (above); after the fix flow-v2 4 of 4, story4 9 of 9, ball-track 3 of 3, flight-fit 3 of 3, hand-off 11 of 11. The rest of the suite was not run again after that one editor change.
- **Not verified.** The H1S2 marks are read off the PM's recording, not Jim's exact marks, and Hang Time was the fit's estimate. The H10S1 Clip (HEVC) was not re-tracked here; H13S1, Shot 3 and Amelia were, and their tracks are unchanged.

## v1, as approved

The remove (x), Add tile, failed tile, Export all button, panel progress rows, and the wording ("Could not be brought in", "Not enough Tokens", "Uses N Tokens. You have B.", "Remove this Clip? Its marks will be lost.") use existing styles and are approved for v1. Export all saves through the browser's downloads, not the save dialog (only one dialog can open per click; Chrome may ask once to allow several downloads). Switching Clips is held until a running Export finishes.
