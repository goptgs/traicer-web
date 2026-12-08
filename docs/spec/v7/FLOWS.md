# TrAIcer FLOWS.md — Domain flows and pass/fail tests

**Publisher:** PTGS LLC · **Product:** Shot TrAIcer (short: TrAIcer)
**Written by:** TrAIcer Product Manager, for Jim Banister · **Date:** 29 November 2026, America/New_York; flow v2 fold-in 4 December 2026, America/New_York; Jim's 8:24 AM ET ruling folded in the same morning.
**Status:** Time-boxed domain flows for the locked happy paths of Story 3 and Story 4, plus unhappy paths, empty states, and errors as pass/fail acceptance tests. Draft for Jim's review. Not a build and not technical architecture. Flow v2, as of Jim 4 Dec 8:24 AM ET, locked the four steps, their instruction lines, and the primary button labels. On 5 December 2026 Jim renamed the steps to Ball at Impact, Landing Spot, Review & Adjust, and Export (Export unchanged). Note, 5 December 2026, Jim: one click per mark; Review & Adjust adjusts only the impact position, impact frame, Landing Spot, Hang Time and Fade off after; the track is never user-adjusted. Layout, type and exact placement stay cheap to iterate.
**Companions:** `ENTITY.md` in this folder. `DOMAIN.md` in this folder is a glossary draft and is stale in places; where it still uses Rendering as the Group name, Look, Dispatcher, Exported Video, or "Token only for an Exported Video", this file and `ENTITY.md` govern.
**Board note:** The live Story 3 flow (steps 1–12 unchanged, then instruct / Export / collect Token, with Exported Video deleted) is the source for Story 3. Story 4 on the board may still show the old last steps and an Exported Video node. These specs use the locked language, not that stale Story 4 picture. Story 1 and Story 2 are historical and must not be used as the to-be model.

Accounts is out of the happy path. Do not invent Library, Accounts, or extra domains.

---

## How to read this file

Each happy path is numbered steps in ubiquitous language, then tests.

A test is pass or fail. Use the Given / When / Then wording as written. Do not invent screens, button labels, layout, or error copy. Where the Customer is told something and that copy is not already decided, the expected result points at an OPEN question.

OPEN questions are written in the same words as in `ENTITY.md`.

Locked language used throughout: Traice is the coloured line; Traicer is the video made from the Clip with the Traice on it; TrAIcer is the product name only; Groups are Intake, Marking, Flight Modelling, Output, and Credits and Billing; the takeaway actor is the Exporter; the Customer picks Style; Export is an action on the Traicer; there is no Exported Video; a Token is collected only at an Export; previewing a Traice and re-traicing do not consume a Token.

---

## Story 3 — Customer gets a Traicer

**Scope:** coarse, to-be, pure. One Clip. One Traicer. The Batch case is Story 4.
**Build order, Jim 30 Nov 11:52 AM ET, recorded in substance:** frame the editor so it can later handle Batch tracing, and focus on this one Clip through marking, Flight Modelling and Export before the multi-Clip case. Do not invent other Clips or Batch controls on this story. A decision in this story that could affect the Batch case comes back to the PM before it is locked. See ENTITY.md section 4 Batch.
**Concrete example:** Jim, as Customer, has one 7-iron Shot on one DJI Action 5 Clip.

### Happy-path steps

Intake, then the four explicit Customer steps of flow v2 (Jim, 4 Dec 2026, 8:24 AM ET). The old free-form Marks panel, the required Follow the ball step, and Hang Time as a required entry on Landing Spot, are withdrawn.

1. Customer hands the Clip to the Importer.
2. Importer checks the Clip and scrapes the Metadata.
3. Importer shows the Clip to the Customer. A step header across the top shows: 1 Ball at Impact, 2 Landing Spot, 3 Review & Adjust, 4 Export. The Customer is on step 1.
4. Customer marks the Ball at Impact on the Clip: steps to the first frame where the ball has been struck, clicks the ball, and commits. That one activity captures Initial Ball Position (the position) and Impact Timing (the current frame).
5. Customer marks the Landing Location on the Clip and commits.
6. Marking Assistant sends Initial Ball Position, Impact Timing, Landing Location and the Clip to the Flight Modeller.
7. Flight Modeller tracks the ball automatically, estimates Hang Time from the track and the landing spot, and makes the Flight Fit. If fewer than three positions are tracked, or the Customer chooses Fix the ball track, the Customer clicks the ball with auto-step as a fallback, then the Flight Modeller estimates or refits.
8. Flight Modeller gives the Flight Fit to the Renderer. The default Style is used unless the Customer has picked a Style (v1 ships one default Style, with no pick required).
9. Renderer shows the Traice on the Clip. The Traice plays automatically from Impact Timing, drawing in time with the ball. Hang Time is shown on Review & Adjust, pre-filled. Customer may adjust it in 0.1 s steps; a change refits the Traice. Customer watches the Traice (Review & Adjust).
10. Customer instructs the Exporter to Export the Traicer.
11. Exporter Exports the Traicer to the Customer, showing progress, then the save.
12. Cashier collects a Token from the Customer for the Traicer, unless this is another copy of a Traicer already Exported, unchanged (Test C2).

### Happy-path tests

**Test S3-H1.** Given the Customer has one Clip, When the Customer hands that Clip to the Importer, Then the Importer checks the Clip and scrapes its Metadata, and Then the Importer shows the Clip to the Customer, and Then that Clip shows its Thumbnail. Where the Thumbnail sits, on the editor after one Clip upload, is Test S3-Editor: a scrollable column left of the video frame. What picture the Thumbnail is, is not locked.

**Rule beside the steps, not a later step.** Every Clip shows a Thumbnail as soon as it is added, including this one Clip. Recorded 30 Nov 10:16 AM ET from Jim. Do not read Story 3 as having no Thumbnail. Do not invent other Clips or a Batch. Jim, 30 Nov 11:17 AM ET, recorded exactly: "the thumbnails should be in a scrollable column left of the video frame". This one Clip shows its Thumbnail in that column. Width, tile size, and scroll chrome are still layout.

**The Clip in front, 30 Nov 10:16 AM ET, Jim, recorded exactly:** "please don’t put any sample graphics inside the video frame because they confuse me. If anything use a representative image of a golfer hitting straight away from the screen, like every single clip will be." Invented course art inside the Clip frame is not Customer UI. A stand-in in that frame, if any, is a representative still of a golfer hitting straight away from the camera. It is not a placed mark. Jim, 30 Nov 11:17 AM ET, recorded exactly: "C'mon -- use one of my images.  Can you not tell this golfer is hitting right to left, not away from the screen?" Use one of Jim's own Clip images, of a golfer hitting away from the camera, not right to left across the frame. Current stand-in: a frame from `2026.09.26 Amelia Hole 1 Shot 1 CLIP.mp4` at address, fairway going away down the hole, no Traice. Jim, 30 Nov 11:20 AM ET: type changes are deprioritised for now; look for functionality and stay on target on bringing value to customers.

**Test S3-Editor.** Given the Customer has handed one Clip to the Importer and that Clip is in front of the Customer with no marks placed yet, When the Customer is on the editor after upload, Then the Customer is shown the editor as drawn in `/workspace/traicer-customer-ui/story3/s3_editor.png` (app surface 1280×800 at sheet (72,264); PNG sha256 `7d6d3675f93f8dd3d76adaaa4c61f4e73da40ff68283a47e32894223f33ee323`; SVG sha256 `f4046c16bed951607fbd1134780f176ad52baed2154f07e501bd1c64758f7859`), and Then all of the following hold:

- One Clip is in front. This is not screen C, and it is not a Clip preview with no marking UI.
- The picture inside the Clip window is that Clip. On this frame the stand-in is Jim's own frame from `2026.09.26 Amelia Hole 1 Shot 1 CLIP.mp4` at address, fairway going away from the camera down the hole, no Traice, no sample graphics, no text. The ball and the club in that picture are the shot, not UI marks. The product shows the Customer's Clip. That Amelia still is not locked as the picture every Customer sees.
- That Clip's Thumbnail sits in a scrollable column left of the video frame. Jim, 30 Nov 11:17 AM ET, recorded exactly: "the thumbnails should be in a scrollable column left of the video frame". There is one Thumbnail for this one Clip. It is not called Preview. There are no other Clips, no Batch, no Add, no delete, and no status chips. Column width, tile size, the scroll affordance, the tile crop, and the word "Thumbnail" under the tile are as drawn, and are cheap to iterate.
- The 30 Nov marks rail (the four mark names, each "Not marked yet", and the Hang Time sentence) is withdrawn. In its place, a step header across the top shows 1 Ball at Impact, 2 Landing Spot, 3 Review & Adjust, 4 Export. None is checked yet. The Customer is on step 1. Each step has one plain instruction line and one primary button. Tokens remain in the top right. The old free-form Marks panel rows are gone.
- App on-screen text at this moment includes: TrAIcer, Thumbnail, the five step names, the step 1 instruction, the step 1 button, and the Token balance. There is no Traice yet. Export is visible but not available (Test E3 / OPEN 7). No Metadata, Style pick, UPLOAD, or invented Batch controls.
- Type, type size and look-and-feel of the timeline and the Night surface may follow the 30 Nov editor frame. Jim deprioritised type changes on 30 Nov 11:20 AM ET. The step header, instruction and primary button are new, and are cheap to iterate in placement, not in meaning.
- The timeline under the Clip is as drawn. No timecode.
- Product UI stays above y=720. The dashed line at y=720 is the design guide, not Customer UI. Do not draw it in the app. The rx=10 Night window on the sheet is sheet chrome, not Customer UI. The app surface is Night `#071526` at 1280×800.
- No Token is collected (Test C1).
- PM, 30 Nov 12:50 PM ET, then 4 Dec 2026: once marking is present, Test S3-FlowV2 (not the withdrawn T-03 rail) is what the editor then also allows. Tokens in the top right are already on the live editor and stay.

Recorded 30 Nov 11:32 AM ET. Jim, 30 Nov 11:27 and 11:28 AM ET: if a change is cheap and easy to fix when it goes wrong, build it and iterate. Text is at the easy end. Entity-model changes are the other end. This frame does not change the entity model. Layout and copy on the frame are what to build now, not a locked entity fact. How a mark is placed, what UPLOAD does beyond this being the next screen, the Importer's check, and Metadata are not this test.

**Test S3-H2.** Given the Importer has shown the Clip to the Customer, When the Customer marks the Ball at Impact and marks the Landing Location, Then Initial Ball Position and Impact Timing are recorded on that Clip from the one impact activity, Then Landing Location is recorded on that Clip, Then the Flight Modeller tracks the ball and estimates Hang Time, Then those Tracked Ball Positions and that Hang Time are recorded on that Clip, and Then the Clip itself is not modified.

**Test S3-FlowV2.** (Updated Jim, 4 Dec 2026, 8:24 AM ET. This replaces Test S3-Marking as the flow to build. The 30 Nov rail, the required Follow the ball step, and Hang Time entered on Landing Spot, are withdrawn.) Given one Clip is in front of the Customer on the editor (Test S3-Editor), When the Customer makes a Traice, Then all of the following hold:

- A step header across the top shows 1 Ball at Impact, 2 Landing Spot, 3 Review & Adjust, 4 Export. A step gets a check mark once it is committed. The Customer may click a checked step to go back and redo it. Each step has one plain instruction line and one primary button that commits it. Tokens stay in the top right. The old Marks panel rows are gone.
- The Customer can play and pause the Clip, step one frame back and one frame forward (the on-screen buttons and the left and right arrow keys), and see which frame is showing. The video frame shows the actual frame of the Clip. A zoom bubble with a crosshair follows the pointer while a place is being marked, sampled from the Clip, and hides when the pointer leaves the picture.
- **Step 1, Ball at Impact.** The Clip is paused, with the frame stepper and the zoom bubble. Instruction: "Step to the first frame where the ball has been struck, then click the ball." One click captures both Initial Ball Position (the position) and Impact Timing (the current frame). The button shows "Set ball at impact (frame N)" and commits both. Clicking the picture again before committing only moves the mark. The button does not commit until the ball has been clicked. After commit, the step is checked and the Customer is on step 2, Landing Spot.
- **Step 2, Landing Spot.** The Customer clicks the Landing Location (with the zoom bubble) and commits it. Hang Time is not entered on this step. After commit, the step is checked, the Marking Assistant sends Initial Ball Position, Impact Timing, Landing Location and the Clip, and the Flight Modeller tracks the ball automatically and estimates Hang Time. The Customer is then on step 3, Review & Adjust, with progress shown while that work runs.
- **Fallback, not a header step.** If fewer than three positions are tracked, or the Customer chooses "Fix the ball track", the Customer clicks the ball with auto-step (each click advances one frame) until there are at least three positions, tracked or clicked. Then the Flight Modeller estimates or refits Hang Time and the Flight Fit.
- **Step 3, Review & Adjust.** Hang Time is shown pre-filled as the Flight Modeller's estimate. The Customer may adjust it in 0.1 s steps, from 0.1 s to 10 s; a change refits the Traice. The Traice plays automatically from Impact Timing, drawing in time with the ball, with its tip on the ball while the ball is tracked. Play and Pause work from any position. Play at the end of the Clip restarts from Impact Timing. The line holds after landing until the Clip ends. The default Style is a warm gradient, a perspective taper, a soft glow, and no markers. No Token is collected (Test C1, Test U3).
- **Step 4, Export.** The primary button is "Export (1 Token)" when a Token would be collected. For another copy of a Traicer already Exported, unchanged, the control must not claim a Token (Test C2). Choosing it shows a percentage progress bar, then the save. The Exported Traicer draws the same animated Traice. The Traicer keeps the Clip's own picture shape, for 1 Token when a Token is due (item 38). The filename is `...TrAIcer vN.mp4`.
- Going back to a checked step and changing a committed input clears later steps that depend on it, and those steps must be done again. Work already recorded on the Clip is updated, not copied to a second place. The Clip itself is not modified. No Token is collected until an Export that is due a Token (Test C1).
- Frames are counted from Frame 1, the first frame of the Clip (PM, 30 Nov 12:50 PM ET). Audio is muted in the editor. A place-mark (Landing Location; and Initial Ball Position as a point on the picture) is a point on the picture, as x and y fractions, and is not tied to a frame for the Flight Modeller, except that Initial Ball Position is the position at Impact Timing. v1 assumes the camera does not move during the Clip.

**Test S3-Marking.** Withdrawn as the flow to build, 4 Dec 2026. Replaced by Test S3-FlowV2. The 30 Nov frame and click-flow remain historical.

**Test S3-H3.** Given the Flight Modeller has the track and the Landing Location, When it estimates Hang Time, Then Hang Time is recorded on that Clip as that estimate, and Then it is shown on Review & Adjust pre-filled, and Then the Customer may adjust it in 0.1 s steps from 0.1 s to 10 s, and Then a change refits the Traice, and Then it is not worked out from a Landing Moment, and Then the Landing Location does not shorten it.

**Test S3-H4.** Given Initial Ball Position, Impact Timing and Landing Location are ready, When the Marking Assistant sends the hand-off items to the Flight Modeller, Then those three are sent with the Clip, and Then Hang Time is not required before that first send, and Then there is no Landing Moment in the hand-off. [Jim, 4 Dec 2026, 8:24 AM ET]

**Test S3-H5.** Given the Flight Modeller has received the hand-off items, When the Flight Modeller makes the Flight Fit, Then the Flight Fit is made from those items, and Then the Flight Modeller gives the Flight Fit to the Renderer.

**Test S3-H6.** Given the Renderer has the Flight Fit, When the Renderer renders the Traicer, Then the Traicer is made from the Clip with the Traice on it, from the Flight Fit with the Style the Customer picked, or with the default Style if the Customer did not pick one, and Then the Renderer shows the Traicer to the Customer, and Then the Clip itself is not modified, and Then no Token is collected.

**Test S3-H6b.** Given the Renderer has the Flight Fit and the Customer has not picked a Style, When the Renderer renders the Traicer, Then the render still happens, and Then the default Style is used. The default Style is a warm gradient, a perspective taper, a soft glow, and no markers (PM, 4 Dec 2026).

**Test S3-H7.** Given the Customer has been shown the Traicer and has a Token, When the Customer instructs the Exporter to Export the Traicer, Then the Exporter Exports the Traicer to the Customer, and Then the Cashier collects a Token from the Customer for that Traicer, and Then what the Customer takes away is the Traicer, and Then there is no Exported Video.

**Test S3-H8.** Given the happy path has reached the first Render of that Clip, Then Marking Time for that Clip is the Customer's aggregate time on that same Clip from the first mark placed on the Clip (PM, 2:03 PM ET) to that first Render, and Then it does not include upload, and Then it has no target yet.

---

## Story 4 — Customer works a Batch of Clips

**Scope:** coarse, to-be, pure. Same five Groups. Same actors.
**Builder rule.** These sentences do not say which Clip, or in what order. The Customer may select any Clip in the Batch at any time. Do not read this story as: finish one Clip, then start the next. There is no required order of Clips. Do not treat a large Clip and a small Clip on the Story 4 picture as meaning only one Clip is being worked.
**Not this build yet.** Jim, 30 Nov 11:52 AM ET: finish the single Clip through marking, Flight Modelling and Export before this multi-Clip case. Keep the editor framed so this case can follow. Do not start Story 4 tickets now.
**Concrete example, and only an example of one sitting:** Jim, as Customer, brings a Batch of two Clips from one sitting. Each Clip holds one 7-iron Shot.

### Happy-path steps

1. Customer hands the Batch to the Importer.
2. Importer checks a Clip in the Batch, scrapes its Metadata and makes its Thumbnail. This happens for every Clip in the Batch. It is not ordered.
3. Importer shows the Thumbnails to the Customer.
4. Customer selects a Clip. Any Clip in the Batch.
5. Importer shows that Clip to the Customer.
6. Customer marks the Ball at Impact on that Clip (Initial Ball Position and Impact Timing, in one activity).
7. Customer marks the Landing Location on that Clip and commits.
8. Marking Assistant sends Initial Ball Position, Impact Timing, Landing Location and that Clip to the Flight Modeller.
9. Flight Modeller tracks the ball automatically on that Clip, estimates Hang Time, and makes the Flight Fit. Customer-click fallback only if fewer than three positions are tracked, or if the Customer chooses Fix the ball track.
10. Flight Modeller gives the Flight Fit to the Renderer.
11. Renderer shows the Traice on that Clip. Hang Time is shown pre-filled; the Customer may adjust it, and a change refits the Traice. The Traice plays automatically from Impact Timing, drawing in time with the ball. The default Style is used unless the Customer has picked a Style.
12. Customer instructs the Exporter to Export the Traicer.
13. Exporter Exports the Traicer to the Customer, showing progress, then the save.
14. Cashier collects a Token from the Customer for the Traicer, unless this is another copy of a Traicer already Exported, unchanged (Test C2).

### Rules beside the steps, not later steps

- At any point after step 3, the Customer may select a different Clip. Steps 5 onward then continue on that Clip from wherever it already is.
- The Clip they left keeps everything already done on it. Nothing is lost, reset, or copied from another Clip. That includes its marks, Tracked Ball Positions, Hang Time, Flight Fit, Style, which step it is on, and Traicer. There is no Exported Video to keep. There is no work object called memory or state. How the work is kept stays off the story.
- Only one Clip is in front of the Customer at a time.
- A Token is never collected for the Batch as a whole. A Token is collected only at an Export.
- Thumbnail is one per Clip. Who makes it: the Importer, while checking that Clip [Proposed]. Every Clip shows a Thumbnail as soon as it is added.
- Locked 29 Nov: one Export can cover one or more Traicers. Story 4 steps 12–14 still show the one-Traicer case. How the Customer names which Traicers that one Export covers is not drawn, and is not invented as a screen. How many Tokens that Export collects, when it covers more than one Traicer, is OPEN 4.
- Locked 29 Nov: another iteration, Exported as another Traicer, collects another Token.

### Happy-path tests

**Test S4-H1.** Given the Customer has several Clips for one sitting, When the Customer hands the Batch to the Importer, Then for every Clip in the Batch the Importer checks that Clip, scrapes its Metadata and makes its Thumbnail, and Then this is not ordered, and Then the Importer shows the Thumbnails to the Customer, and Then there is one Thumbnail per Clip.

**Test S4-H2.** Given the Thumbnails have been shown, When the Customer selects any Clip in the Batch, Then the Importer shows that Clip to the Customer, and Then only that Clip is in front of the Customer.

**Test S4-H3.** Given a Clip is in front of the Customer, When the Customer marks it, the Marking Assistant works out its Hang Time, the Flight Modeller makes its Flight Fit, the Customer optionally picks Style or the default Style is used, and the Renderer renders its Traicer, Then all of that work is recorded with that Clip, and Then the Clip itself is not modified, and Then no Token is collected for the render.

**Test S4-H4.** Given that Clip has a Traicer and the Customer has a Token, When the Customer instructs the Exporter to Export that Traicer, Then the Exporter Exports that Traicer to the Customer, and Then the Cashier collects a Token from the Customer for that Traicer, and Then no Token is collected for the Batch as a whole.

**Test S4-H5.** Given a Batch of more than one Clip, and work already done on a first Clip (any of: marks, Hang Time, Flight Fit, Style, Traicer), When the Customer selects a different Clip before the first Clip is finished, Then that selection is allowed, and Then there is no requirement to finish the first Clip, and Then the Importer shows the newly selected Clip, and Then work on the newly selected Clip continues from wherever that Clip already is.

**Test S4-H6.** Given the Customer has left a Clip, When the Customer selects that Clip again, Then every mark, Hang Time, Flight Fit, Style and Traicer already done on that Clip is still there, and Then nothing was reset, and Then nothing was copied from another Clip.

**Test S4-H7.** Given two Clips in a Batch each have a Traicer, When the Customer instructs the Exporter to Export both Traicers, Then that is one Export, and Then it covers those Traicers, and Then how many Tokens the Cashier collects is OPEN 4.

**Test S4-H7b.** Given the Customer has already Exported a Traicer, When the Customer does another iteration and instructs the Exporter to Export that other Traicer, Then another Token is collected, and Then previewing in the app before that Export collected no Token.

**Test S4-H8.** Given the Customer moves between Clips, Then Marking Time for a Clip is only the Customer's aggregate time on that same Clip from marking its Initial Ball Position to that Clip's first Render, and Then time on any other Clip does not count, and Then upload does not count.

---

## Unhappy paths, empty states, and errors

No screens, button labels, or layout are invented below. Proposed Customer messages are a first go for Jim to adjust once he sees them in situ. They are not locked.

### Export with no Traicer

**Test U1.** Given a Clip has no Traicer yet, When the Customer instructs the Exporter to Export the Traicer, Then Export does not happen, and Then no Token is collected, and Then the Customer is told the OPEN 7 proposed message.

### Export with no Token

**Test U2.** Given the Customer has a Traicer and has no Token, When the Customer instructs the Exporter to Export the Traicer, Then Export does not happen, and Then no Token is collected, and Then the Customer is told the OPEN 8 proposed message.

### Preview and re-traice stay free

**Test U3.** Given the Renderer has shown the Traicer to the Customer, When the Customer previews a Traice or watches the Traicer, Then no Token is collected, and Then the Traicer is not Exported by that watching.

**Test U4.** Given a Traicer already exists for a Clip, When the Renderer renders that Traicer again (a re-traice), Then no Token is collected, and Then the Clip itself is not modified, and Then the Customer may still later instruct the Exporter to Export the Traicer.

### Leaving and selecting Clips

**Test U5.** Given work already done on a Clip, When the Customer leaves that Clip, Then the Clip keeps its marks, Tracked Ball Positions, Hang Time, Flight Fit, Style, which step it is on, and Traicer, and Then nothing is lost or reset.

**Test U6.** Given a Batch of more than one Clip, When the Customer selects another Clip, Then the Customer is not required to finish the first Clip, and Then only the newly selected Clip is in front of the Customer.

### A Clip fails the check

**Test U7.** Given a Batch of more than one Clip, When one Clip fails the Importer's check, Then the other Clips in the Batch are not stopped, and Then the Customer is told the OPEN 9 proposed message, and Then what becomes of the Clip that failed is still OPEN 9.

### Hang Time and hand-off cannot be invented ahead of the Customer's inputs

**Test U8.** Given the Flight Modeller has not yet estimated Hang Time on a Clip, Then there is no Hang Time on that Clip, and Then Hang Time is not worked out from a Landing Moment, and Then Hang Time is not required as a Customer entry before Review & Adjust.

**Test U9.** Given Initial Ball Position, Impact Timing or Landing Location is not yet ready for a Clip, When the first hand-off to the Flight Modeller would be sent, Then none of the hand-off items is sent. Hang Time and Tracked Ball Positions are not required before that first send. [Jim, 4 Dec 2026, 8:24 AM ET]

**Test U10.** Given the hand-off items have been sent, Then the Flight Fit ends at Landing Location on the frame Hang Time after Impact Timing, within 1 frame, and Then Landing Location remains Customer-marked (the Flight Modeller never detects the landing). [PM, 4 Dec 2026, flow v2]

### Detection never takes over Marking

**Test U11.** Given a Clip is being marked, When marks are made, Then the Customer marks the Ball at Impact (Initial Ball Position and Impact Timing) and the Landing Location by eye, and Then the Marking Assistant does not detect or auto-derive those marks, and Then help never turns into detecting. The Flight Modeller tracks the ball after the Ball at Impact and the Landing Location are marked; that tracking is not marking. The Customer may correct Tracked Ball Position only as a fallback.

### Hang Time bounds already locked

**Test U12.** Given Hang Time has been estimated and is shown on Review & Adjust, When the Customer adjusts it, Then it moves in 0.1 s steps, from 0.1 s to 10 s, and Then the Landing Location does not shorten it, and Then Impact Timing stays as marked, and Then the Traice is refitted to that Hang Time.

### Empty states

**Test E1.** Given the Customer has not handed in a Clip or a Batch, Then there is no Clip in front of the Customer, and Then there is no Traicer, and Then Export does not happen, and Then the Customer is shown approved screen A of Story 3 Frame 01 exactly as drawn, and Then what the Customer is told is exactly:
- Main: "Load up your shot clip(s) to start traicing"
- Subtext, smaller and lighter: "It's most optimal to just load videos of your trimmed shot(s)"
- Button: "UPLOAD"
Locked 30 Nov 8:35 AM ET by Jim's approval of screen A. This Then clause is no longer OPEN 13. Pass means the live text and layout match screen A. Fail means any of that copy, the button label, the upload icon or the dashed target differs from screen A, or a layout the frame does not show has been added. What the Customer sees after UPLOAD is not this test. That next screen is the editor. The editor frame was verified by the PM at 11:32 AM ET on 30 Nov against Jim's 11:17 AM ET words. See Test S3-Editor. It is the frame to build from and cheap to iterate. It is not an entity-model lock, and it is not a Jim per-frame sign-off. The faint dashed line at y=720 on the design sheet is the Designer's minimum-viewport guide (`minimum-viewport-guide-a` in the SVG; NOTES: it is a design guide, and nothing in the product UI sits below that line). It is not Customer UI and is not part of this test. Do not draw it in the app. The sheet's window drop shadow and the rounded window stroke `#16344A` are sheet chrome, not Customer UI. The app surface is Night `#071526` at 1280×800.

**Test E2.** Given the Importer has shown the Thumbnails of a Batch and the Customer has not selected a Clip, Then no Clip is in front of the Customer, and Then the Customer may select any Clip, and Then what the Customer is told is OPEN 13.

**Test E3.** Given a Clip is selected and no marks have been made on it yet, Then that Clip has no Hang Time, no Flight Fit and no Traicer, and Then instructing Export of a Traicer for that Clip does not happen and no Token is collected, and Then what the Customer is told is OPEN 13 and OPEN 7.

**Test E4.** Given a Clip has marks, Hang Time and Flight Fit but no Traicer yet, Then instructing Export of a Traicer for that Clip does not happen and no Token is collected, and Then what the Customer is told is OPEN 7.

### Token is not collected except at Export

**Test C1.** Given any step of Story 3 or Story 4 before the Customer instructs an Export, When that step happens, Then no Token is collected.

**Test C2.** Given a Traicer has already been Exported, unchanged, When the Customer takes another copy of that Traicer, Then no Token is collected. (This is the locked Re-download rule, now applied to the Traicer, not to an Exported Video.)

**Test C3.** Given the Customer has done another iteration after a Traicer has been Exported, When the Customer instructs the Exporter to Export that other Traicer, Then another Token is collected.

**Test C3b.** Given the Customer previews in the app after a change, and has not instructed an Export, Then no Token is collected.

---


### Customer messages

E1 below is locked. It is the approved screen A copy. E2, E3, E4, OPEN 8 and OPEN 9 are still proposed, not locked. Jim, 29 Nov, on those: give it a go; he will adjust once he sees them in situ. Proposed lines are words only. They do not specify where they appear.

- E1. No Clip or Batch yet. Jim's copy, 30 Nov 12:27 AM ET, replacing the earlier proposed line:
  - Main: "Load up your shot clip(s) to start traicing"
  - Subtext, smaller and lighter: "It's most optimal to just load videos of your trimmed shot(s)"
  Colloquial UI copy. Domain name stays Clip. Branding word traicing stays. The domain step is still the Customer handing the Clip, or a Batch, to the Importer.
  - Button, Jim 30 Nov 8:26 AM ET, replacing the proposed "Hand in a Clip": exactly "UPLOAD". Colloquial UI. Not a new domain name. The domain step stays the Customer handing the Clip, or a Batch, to the Importer.
  - Jim 30 Nov 8:26 AM ET: "The one on the left works." That is screen A of Story 3 Frame 01 (empty state, "No Clip or Batch yet"). He pre-approved it once the button says UPLOAD. At 8:35 AM ET he confirmed screen A is the one, with the button changed to UPLOAD.
  - APPROVED 30 Nov 8:35 AM ET, after PM verify: screen A only. File /workspace/traicer-customer-ui/story3/s3_f01.png (and .svg), window at x=72 y=250, 1280×800. Live text: main, subtext, button "UPLOAD". Pixel compare against the previous A: the only product-UI change is the button. The pill is narrower (220 to 148 px wide) and still centred on the same spot, same height, colour and type. Copy, subtext, upload icon, target and wordmark are unchanged. Screen B also says UPLOAD so the control is not two names; B is not approved. Screen C is not a Customer screen and is not approved.
  - Jim 30 Nov 8:28 AM ET: he does not understand panel C (Clip in front, no marks). After the initial Clip upload, the Customer is in the editor, functioning like the domain story, not a Clip preview with no marks. Panel C is not a Customer screen and is not approved. Do not invent an editor layout beyond Test S3-Editor. The next frame after upload is the editor (Customer marking the Clip). That frame is now drawn. See Test S3-Editor. How a mark is placed is still not invented (T-03). The list order of the four marks on the frame is display order, not a required click order.
- E2. Thumbnails shown, no Clip selected: "Select any Clip."
- E3. Clip selected, no marks yet: "Step to the first frame where the ball has been struck, then click the ball." (flow v2 step 1 instruction; PM, 4 Dec 2026).
- E4 / OPEN 7. Instruct Export and this Clip has no Traicer yet: "This Clip has no Traicer yet, so it cannot be Exported."
- OPEN 8. Instruct Export and the Customer has no Token: "You have no Token, so this Traicer cannot be Exported."
- OPEN 9. A Clip fails the Importer's check: "This Clip could not be brought in. Your other Clips are unaffected."

---

## OPEN questions

These are written here in the same words as in `ENTITY.md`. Do not invent an answer in order to finish a test.

**OPEN 1.** Closed 29 Nov 11:38 PM ET as: Impact Timing and Landing Moment stay as marked; an adjusted Hang Time changes the Flight Fit; Flight Fit stays the term; do not add a Trajectory entity. Jim, 4 Dec 2026, 8:24 AM ET: Hang Time is a Flight Modeller estimate the Customer may adjust; an adjustment refits the Traice; Landing Moment is not restored. See ENTITY.md OPEN 1 and rulings 61–64.

**OPEN 2.** Closed 29 Nov 11:21 PM ET. Jim locked Token. Credit is not used for the unit collected at an Export. The Group is still named Credits and Billing until Jim renames it.

**OPEN 3.** Ruled for the single-Clip build, PM 30 Nov 2:50 PM ET (item 38): the Traicer is Exported in the Clip's own picture shape, whatever it is (16:9, 9:16 or other), for 1 Token. No crop or second shape is made, so a Clip filmed 9:16 comes out 9:16 for 1 Token. Making Vertical from a 16:9 Clip by cropping, and its cost, stay open for later. Earlier text: Format is Landscape (16:9) or Vertical (9:16). Pricing from 27 Nov: Landscape costs 1 Token; adding Vertical costs 1 more. Jim, 29 Nov: more work to Export more than one aspect ratio. Most common case is filmed in 16:9, Export 9:16 for short-form by cropping. He did not lock the Token cost of that case, of Vertical alone, or of both together. Do not invent it.

**OPEN 4.** Part-closed 29 Nov 11:30 PM ET. One Export can cover one or more Traicers. Still open: how many Tokens the Cashier collects when that one Export covers more than one Traicer. Do not invent 1 Token for the Export, or 1 Token per Traicer.

**OPEN 5.** Closed 29 Nov 11:30 PM ET. Another iteration, Exported as another Traicer, collects another Token. Preview in the app does not. Another copy of a Traicer already Exported, unchanged, does not.

**OPEN 6.** Still open. Jim did not lock 1 or 2. See OPEN 3.

**OPEN 7.** Proposed copy, not locked. Jim, 29 Nov: give it a go; he will adjust once he sees it in situ. See Proposed Customer messages below. Domain result stays: Export does not happen, and no Token is collected.

**OPEN 8.** Proposed copy, not locked. See Proposed Customer messages below. Domain result stays: Export does not happen, and no Token is collected.

**OPEN 9.** Proposed message, not locked. See Proposed Customer messages below. Still open: what becomes of the Clip that failed. Other Clips in the Batch are not stopped.

**OPEN 10.** Closed 29 Nov 11:30 PM ET. Picking a Style is optional. There is a default Style. What the default looks like is not specified and is not invented here.

**OPEN 11.** Still open. Jim suggested Vault and asked for options. Options that do not invent a new name: (1) no extra place, because the work and the Traicer already belong with the Clip; (2) Vault, Jim's word. Library stays off.

**OPEN 12.** Closed 29 Nov 11:38 PM ET. The naming convention holds. Spelling is now `...TrAIcer vN.mp4`. N goes up on each iteration. Do not quietly change that spelling.

**OPEN 13.** Proposed copy, not locked, for E2, E3 and any other Customer message that is not E1. See Customer messages below. E1 is no longer under OPEN 13. E1 was locked 30 Nov 8:35 AM ET to the approved screen A copy. See Test E1.

Already open from 27 Nov, and not decided by Stories 3 and 4: whether unused Plan Tokens carry over; Skill Users and Tokens; what the referral pack contains. Those questions stay open and are not restated as new work here.


- PM ruling, 30 Nov 2:03 PM ET (contradiction 12 closed): Marking Time starts when the Customer places the first mark on the Clip, whichever of the four marks it is. This replaces "from marking the Initial Ball Position" for instrumentation and is cheap to change.

- Jim, 30 Nov 2:09 PM ET (confirms contradiction 15 ruling): the Flight Modeller needs frame numbers for the moments and on-screen locations for the spots. Initial Ball Position is the ball at rest, a point that is the same on any frame before impact; on the Impact Timing frame the ball may already be away from that point, depending on frame rate. Landing Moment (frame) and Landing Location (spot) are both marked, not a typed Hang Time, and the Customer can fine-tune Landing Moment on the timeline and Landing Location on the picture at any time (Move).

- PM rulings, 30 Nov 2:15 PM ET, on the Architect's single-Clip pass (TASKS 60a9c85f). Each is cheap to reverse.
  - Every "Architect default, PM to confirm" in TASKS 60a9c85f is confirmed, including UPLOAD opening the browser's own file chooser.
  - 21: the Thumbnail of a Clip is its first frame.
  - 22: while the Clip is read or copied, screen A stays as drawn and the editor opens when the Clip is ready. The Designer may draw a waiting state later.
  - 23: if a single Clip can't be read, screen A stays and shows "This Clip can't be read. Try another video file." near UPLOAD. No Token. Placement may be refined by the Designer.
  - 24: closed at 2:18 PM ET (see below).
  - 25: closed by Test S3-FlightFit (2:20 PM ET). The Flight Fit is specified by outcome only. No prior prototype code is a source for this build.
  - 26: v1 ships one Style, the default Style, with no pick. The default Style is one solid line in the brand accent colour.
  - 27: a Traice preview is the Traice drawn over the Clip in the editor as it plays. When a mark changes after a Traicer exists, it is re-traiced at once, free (Test C1). The frame is with the Designer.

- PM rulings, 30 Nov 2:18 PM ET (Jim: "Just do it, and be smart about it"):
  - Shot shape: WITHDRAWN 30 Nov 2:22 PM ET (Jim). No Shot Shape pick, no 9-box. The Flight Modeller fits the flight itself from the hand-off items.
  - 24 closed: Metadata is frame rate, frame count, duration and picture size (width and height), read from the Clip. The Importer's check passes when the file is a video the app can play or make a playback copy of; otherwise Test 23's line shows.

**Test S3-FlightFit (PM, 30 Nov 2:20 PM ET, updated 4 Dec 2026).** Outcome only for the solver itself; the inputs and the way the Traice is shown are locked here. Given the hand-off items (Initial Ball Position, Impact Timing, Tracked Ball Positions including Customer-corrected ones, Landing Location, Hang Time) and the Clip, When the Flight Modeller makes a Flight Fit, Then:
- the Traice starts at the Initial Ball Position on the Impact Timing frame;
- the Traice ends at the Landing Location on the frame Hang Time after Impact Timing, within 1 frame;
- the Flight Fit is a physical flight (gravity, drag and spin lift) fitted to the tracked and clicked positions, as in PR #23; after the last tracked or clicked position it joins smoothly to Landing Location, with no kink at the join;
- while the ball is tracked, the tip of the Traice sits on the ball;
- a longer Hang Time between the same two spots gives a higher arc;
- the Traice draws in time with the ball as the Clip plays, only from Impact Timing on, and holds after landing until the Clip ends;
- there is no Landing Moment mark; Hang Time, entered by the Customer, sets the landing frame.
The Customer judges it by eye; if the line looks wrong they go back a step, correct a position or Hang Time or the landing spot, and it re-traices free.

- PM, 30 Nov 2:25 PM ET: Test U11 and any "no detection" wording apply to the marks only (the Customer marks all four by eye; nothing places or moves a mark automatically). They do not forbid the Flight Modeller's frame-by-frame ball tracking in Test S3-FlightFit.

- Jim, 30 Nov 2:20 PM ET (sharpens Test S3-FlightFit): no detection of the ball at rest (it failed too often in testing) and none of the landing spot (undetectable). The Customer's Initial Ball Position and Impact Timing (the first frame at or after impact, as frame rate allows) are the seed: the Flight Modeller tracks the ball from that spot and frame, frame by frame, until the ball is no longer visible, then best-fits the rest of the flight to the Landing Location at the Landing Moment.

- PM rulings, 30 Nov 2:33 PM ET, on TASKS b87d6870 items 28-36 and T10-T13_open_items.md. Thought through as Jim (golf and shot-tracing expert) and as the Customer. Cheap to reverse unless marked.
  - 28 and 29: the hand-off to the Flight Modeller is Initial Ball Position (spot), Impact Timing (frame number), Landing Moment (frame number) and Landing Location (spot), per Jim 2:09 PM ET ("frame numbers for the moments and on-screen locations for the spots"). Hang Time is still worked out and shown to the Customer, and may be sent, but the Flight Modeller uses the Landing Moment frame. Test S3-H4's "only those four" and "Landing Moment is not sent" are replaced by this list.
  - 30: the Flight Modeller receives the hand-off items above plus the Clip itself (its frames, frame rate and picture size). Test S3-H5, ENTITY invariant 7, S3-FlightFit's Given and the Flight Fit definition all mean this.
  - 31: closed by 28/29. The fit ends on the Landing Moment frame exactly; the 0.1 s rounding is display only.
  - 32: the Traice's colour and width come from the Designer's Traicer preview frame (T-08 frame). T-07 builds that one default Style.
  - 33: the "can't be read" line uses the editor's existing hint text style, sits directly under UPLOAD, and goes away when the Customer chooses another file.
  - 34: after landing, the complete Traice stays on the picture to the end of the Clip. The Traicer keeps the Clip's own sound (the strike is part of the shot); only the editor mutes it while marking. While the Flight Modeller tracks and fits, the editor keeps the Clip and marks as they are and shows the Designer's waiting state (T-08 frame).
  - 35: as written; method, visibility threshold, physics and camera geometry are the Builder's.
  - 36: ENTITY section 2 and invariant 5 are scoped to marking (see ENTITY).
  - Export, items 1-3: v1 Exports one Traicer in the Clip's own Format (Landscape for 16:9 footage) for 1 Token, per Jim's 27 Nov prices as recorded in ENTITY ("Landscape costs 1 Token"). Vertical is not in the single-Clip build.
  - Export, item 4: a Token balance belongs to the Customer. In this single-Clip prototype the balance is a fixed example balance shown as example data; buying Tokens is not built.
  - Export, items 5 and 6: as the Architect recommends. Unchanged means the same hand-off items and the same Clip and Style as the last Export; the filename is the Clip name before " CLIP.mp4" (or the whole name before ".mp4") then " TrAIcer vN.mp4", N from 1.
  - Export, items 7, 8, 9: as recommended; the proposed lines are used unchanged and the Designer places them.
  - Export, item 10: the Export frame is with the Designer (brief sent 2:16 PM ET).
  - Export, item 11: the Traicer reaches the Customer as a browser download of the .mp4.


## PM rulings, 30 Nov 2:50 PM ET (items 37-39)

37. Landing Moment is sent to the Flight Modeller as a frame number; U9, U10, ENTITY section 4, section 7 and invariant 6 are reworded to match ruling 28/29. U10 now tests that the Flight Fit ends at Landing Location on the Landing Moment frame.
38. Export keeps the Clip's own picture shape, whatever it is, for 1 Token. No cropping or second shape in the single-Clip build.
39. Example Token balance: starts at 10 Tokens each time the page loads (no accounts yet). Each Export takes 1 Token off and the new balance shows straight away. The balance is shown wherever the Designer's Export frame puts it. At 0, Export is not available and the OPEN 8 line shows. Tests may start the balance at 0 to check that case. Buying Tokens is not built.
Architect defaults confirmed: the Clip goes to the Flight Modeller as a reference, not a copy; Hang Time may be sent but is not used for the end frame. Hang Time rounding is display only: the unrounded value is kept and only the shown number is rounded.

## PM rulings, 30 Nov 3:05 PM ET (items 40-44, Export copy and states)

40. The Export helper in Export state A reads "Export uses 1 Token." and nothing more. The Landscape wording in s3_export_NOTES.md is superseded by ruling 38.
41. There is one helper line under the frame-step row. Whether the Clip is playing or paused makes no difference. It shows: nothing before there is a Traicer; "Export uses 1 Token." when there is a Traicer that has not been Exported, or has changed since its last Export; "Exported. Another copy of this Traicer, unchanged, does not use a Token." when the Traicer is unchanged since its last Export. Preview C's "The complete Traice stays on the picture…" line is a sheet note, not UI.
42. After a free unchanged copy, the helper shows the same "Exported. Another copy of this Traicer, unchanged, does not use a Token." line. "This used 1 Token" is not shown for a free copy.
43. At 0 Tokens, Export is still available when the Traicer is unchanged since its last Export, and that copy is free (C2). Export is unavailable at 0 only when a Token would be collected, and then the OPEN 8 line applies.
44. When Export is unavailable, it is drawn dimmed but can still be chosen. Choosing it shows the reason line instead of the helper: the OPEN 7 line when there is no Traicer, or the OPEN 8 line when there is no Token. This meets U1 and E4. The line stays until something changes, such as a Traicer arriving or the balance changing. Export frames B and C show the state after the Customer has chosen Export. Preview state A shows no line until Export is chosen.
Architect default confirmed: T-08 draws the top-bar balance and the dimmed Export control; Exporting, the balance going down and the helper lines are T-10.

45. (PM 3:10 PM ET) The OPEN 8 line clears as soon as Export is available again, for example when the Traicer is back to unchanged since its last Export or the balance goes up. The OPEN 7 line clears when a Traicer arrives.

46. (PM 3:20 PM ET, T-02a) The playback copy: v1 supports Clips the Customer's browser can play as handed in (includes HEVC in Chrome or Safari on macOS). No in-browser transcoding (no ffmpeg.wasm: GPL, ~65 MB, minutes). A Clip the browser cannot play gets the line from ruling 23/33. Later decision, not v1: HEVC Clips (iPhone default) on Windows/Linux browsers; options are a server transcode (running cost) or an LGPL in-browser decoder (build effort).

47. (Jim, 30 Nov 2:59 PM ET) Platform: TrAIcer is a desktop or laptop web browser application only, for now. Mobile, if it comes, is a native app or a separate later build; not in scope. The HEVC gap in item 46 therefore only concerns desktop browsers on Windows/Linux.

## PM rulings, 4 December 2026, America/New_York — single-Traicer flow v2

These rulings follow Jim's test of the live app (PR #23, `9c4ecfe`) against ShotTracerPro, and his direction to copy the essence of that tool with a UX a bit simpler but no less explicit. They govern the Story 3 flow above. Story 4 is still not this build; its marking steps are updated so a later Batch ticket does not rebuild the withdrawn rail.

55. The five editor steps, their instructions and their primary buttons are locked as written in Test S3-FlowV2. Placement and type are cheap to iterate.

56. Test S3-Marking, the "four marks in any order" rule, and the "Mark this frame" / Impact Timing row are withdrawn. Clicking a Marks-rail row is no longer how Impact Timing is set. The failure Jim hit (the row showed a frame number but stayed "Not marked yet") must not be possible: the only way to capture Impact Timing is the Ball at Impact step, and the primary button names the frame it will commit.

57. Play starts from the frame the Customer is on. Play at the end of the Clip restarts from Impact Timing once a Traice exists, or from the first frame if there is no Impact Timing yet. After Create Traice, playback starts from Impact Timing on its own. The Traice is not drawn in full and static from the first frame of Review & Adjust.

58. The default Style look in ruling 26 (a solid line in the brand accent colour) is updated: a warm gradient, a perspective taper, a soft glow, and no markers. There is still one default Style, and no pick is required.

59. Leftover "Do not add trajectory" and "best-fit only" language in earlier blocks is withdrawn as a constraint on the Flight Fit. Flight Fit stays the term. Test S3-FlightFit as updated above governs.

60. Formal re-lock by Jim is still needed on the entity-model change that removes Landing Moment and makes Hang Time a Customer input (see ENTITY.md ruling 50). The flow and tests above already follow that change, as the live PR #23 build did.

## Jim's ruling, 4 December 2026, 8:24 AM ET, America/New_York

61. After the Customer marks the Ball at Impact and the Landing Location, the Flight Modeller tracks the ball automatically. Follow the ball is not a required step. Customer ball clicks with auto-step are only a fallback (fewer than three tracked positions, or Fix the ball track).

62. Hang Time is estimated by the Flight Modeller from the track and the landing spot, shown on Review & Adjust pre-filled, and is Customer-adjustable in 0.1 s steps. A change refits the Traice. This supersedes Hang Time as a required entry on the Landing Spot step.

63. The editor steps are Ball at impact, Landing, Watch, and Export. Test S3-FlowV2 as updated above governs.

64. Formal re-lock of Hang Time is now Jim's: a Flight Modeller estimate the Customer may adjust. Landing Moment stays removed.

## Jim's ruling, 5 December 2026, America/New_York

65. The editor steps are Ball at Impact, Landing Spot, Review & Adjust, and Export. This supersedes the 4 December step names in ruling 63 (Ball at impact, Landing, Watch, Export). One click per mark: a click on the ball on Ball at Impact sets Initial Ball Position and Impact Timing and moves the Customer to Landing Spot; a click on Landing Spot sets Landing Location and moves the Customer to Review & Adjust. To redo either mark, the Customer opens that step's tab. Review & Adjust adjusts only the impact position, the impact frame, the Landing Spot, Hang Time and Fade off after (default 1.0 s, range 0–3 s). The track is never user-adjusted; it stays with the Flight Modeller. [Jim, 5 Dec 2026]

## PM rulings, 5 December 2026, 3:45 PM ET, America/New_York — Story 4 (Batch) now in build
Jim, 5 Dec 3:42 PM ET: single-clip is usable and reliable; start multi-clip. Story 4 is now this build. Rulings:
1. Upload accepts several Clips at once, and an Add tile at the foot of the rail adds more later. Adding never interrupts the Clip being worked.
2. OPEN 13 closed: after an upload the first new Clip is selected automatically, so the "no Clip selected" state never shows.
3. Each Clip keeps its own marks, Hang Time, Fade off after and Traicer for the session. Switching Clips is free, needs no confirmation, and resumes where that Clip was. Only the selected Clip is decoded.
4. Each rail tile shows the file name and its state: not started, in progress, Ready (badge, already built), Exported. A remove (x) on the tile asks for confirmation only if that Clip has marks.
5. OPEN 9 closed: a Clip that fails the check stays in the rail with a short reason and remove; the others carry on.
6. OPEN 4 closed: one Token per Exported Video, never per Batch. Beside the existing per-Clip Export, an "Export all Ready (N)" button shows "Uses N Tokens" before it is pressed. Each Ready Clip exports in turn as its own MP4 named after its Clip; progress shows per Clip in the right panel and on its tile. A failed Export collects no Token and the rest continue. If Tokens < N, the button says so and exports nothing until the Customer has enough.
7. Leaving the page with unexported marks asks the browser's standard "leave site?" question. Keeping work across a reload is a later item.
