# TrAIcer — Single-Clip acceptance tests and user tests

**Publisher:** PTGS LLC · **Product:** Shot TrAIcer (TrAIcer)
**Written by:** TrAIcer Product Manager, for Jim Banister · **Date:** 30 November 2026, America/New_York; flow v2 fold-in 4 December 2026, America/New_York; Jim's 8:24 AM ET ruling folded in the same morning.
**Scope:** Story 3 only. One Clip, one Traicer, from UPLOAD to Export. The Batch case (Story 4) comes after this series passes.
**Governing spec:** `ENTITY.md` and `FLOWS.md` (v7). Where this file and those disagree, those govern, and this file is corrected.

---

## Why this file exists

Jim, 30 Nov 11:52 AM ET, in substance: frame the editor so it can later handle Batch tracing, but finish the single Clip through marking, Flight Modelling and Export first. Watch for single-Clip decisions that could affect the multi-Clip case.

Jim, 30 Nov 11:53 AM ET, in substance: set up a series of acceptance tests and user tests for the single-Clip case, so it is vetted well before the multi-Clip case.

Two kinds of test live here.

- **Acceptance tests** are pass or fail. The Builder proves them on each ticket. The PM verifies the proof independently. A ticket is not done until its tests pass.
- **User tests** are sessions with real golfers, or people working for a golfer. They check whether the Customer gets to value fast, not only whether the build matches the spec.

## Rules for every test in this file

1. **One Clip.** No other Clips, no Batch, no Add, no delete.
2. **The Clip itself is never modified.** Every step, every ticket.
3. **No Token is collected before an Export** (Test C1). Watching, previewing a Traice and re-traicing are free.
4. **The Customer marks by eye.** No automatic or AI-assisted detection of any mark in v1. The Flight Modeller's ball tracking after Impact Timing is not marking. The Customer may correct Tracked Ball Position.
5. **The single-Clip flow is the four explicit steps in `FLOWS.md` Test S3-FlowV2.** Ball at impact, Landing, Watch, Export. After Ball at impact and Landing are committed, the Flight Modeller tracks the ball automatically and estimates Hang Time, shown on Watch pre-filled and Customer-adjustable. Customer ball clicks with auto-step are only a fallback (fewer than three tracked positions, or Fix the ball track). Each step has one instruction and one primary button. A committed step may be opened again to redo. The earlier five-step header, and "four marks in any order", are withdrawn.
6. **Do not invent.** Where a test needs something that is still OPEN, the test says so and waits. It is not filled in by the Builder.

Locked words: Clip, Thumbnail, Importer, Metadata, Initial Ball Position, Impact Timing, Tracked Ball Position, Landing Location, Marking Assistant, Hang Time, Flight Modeller, Flight Fit, Renderer, Style, Traice (the coloured line), Traicer (the video made from the Clip with the Traice on it), Exporter, Export, Cashier, Token. TrAIcer is the product name only. Landing Moment is not in the model.

## Status key

- **Ready** — everything the test needs is decided, and any frame it needs is drawn and PM-verified.
- **Waits on frame** — the domain is decided, but the screen for it is not drawn yet. The Designer draws it. Then the test is ready.
- **Waits on OPEN n** — a business decision is still open. The PM brings it to Jim when that ticket is next.

---

## Part 1 — Acceptance tests, in flow order

Test ids match `FLOWS.md`. Ids starting `SC-` are new in this file.

### Intake

| Test | Given / When / Then | Ticket | Status |
|---|---|---|---|
| **E1** | Given the Customer has not handed in a Clip, Then there is no Clip in front, no Traicer, and no Export, and Then the Customer sees approved screen A exactly as drawn: "Load up your shot clip(s) to start traicing", "It's most optimal to just load videos of your trimmed shot(s)", and the button "UPLOAD". | T-01a | Built. PM-verified. PR 4 open, not merged. |
| **S3-Editor** | Given the Customer has handed one Clip to the Importer, with no marks placed yet, When the Customer is on the editor after upload, Then one Clip is in front; that Clip's one Thumbnail sits in a scrollable column left of the video frame; a step header shows 1 Ball at impact, 2 Landing, 3 Watch, 4 Export, none checked; the Customer is on step 1 with its instruction and primary button; the timeline is under the Clip; Tokens are in the top right; the old Marks panel rows are gone; no invented Batch controls. | flow v2 | Ready. Supersedes the 30 Nov marks-rail frame and the earlier five-step header. |
| **S3-H1** | Given the Customer has one Clip, When the Customer hands it to the Importer, Then the Importer checks it and scrapes its Metadata, Then shows the Clip to the Customer, and Then that Clip shows its Thumbnail. | T-01 (show, Thumbnail) and T-02 (check, Metadata) | Show and Thumbnail: ready. Check and Metadata: waits on what the check checks, and which Metadata. |
| **SC-1** | Given the Customer has handed in one Clip, When the Customer later Exports its Traicer, Then the Clip the Customer handed in is still exactly as handed in. | Every ticket | Ready. Proven at each ticket, and end to end at Export. |
| **SC-2** | Given one Clip fails the Importer's check, Then no Traicer is made from it, and Then no Token is collected, and Then what the Customer is told and what becomes of that Clip is OPEN 9. | T-02 | Waits on OPEN 9 and on what the check checks. |

### Marking

| Test | Given / When / Then | Ticket | Status |
|---|---|---|---|
| **E3** | Given the Clip is in front and no marks are made yet, Then it has no Hang Time, no Flight Fit and no Traicer, and Then Export does not happen and no Token is collected. The Customer is on step 1. What they are told is the step 1 instruction. OPEN 7 still covers a chosen Export that is not available. | flow v2 | Ready. |
| **S3-H2** | Given the Clip is in front, When the Customer marks the Ball at Impact and the Landing Location, Then the Flight Modeller tracks the ball and estimates Hang Time, Then those are recorded on that Clip, and Then the Clip itself is not modified. | flow v2 | Ready. See S3-FlowV2. |
| **S3-FlowV2** | Given one Clip in front, When the Customer makes a Traice, Then the four steps in `FLOWS.md` Test S3-FlowV2 all hold: one click at impact captures Initial Ball Position and Impact Timing; Landing is the landing spot only; the Flight Modeller then tracks automatically and estimates Hang Time; Watch shows that estimate pre-filled and Customer-adjustable (a change refits); fallback clicks with auto-step only if fewer than three tracked positions, or Fix the ball track; Watch plays from impact, drawing in time with the ball; Play starts from the current frame and Play at the end restarts from impact; Export shows a percentage progress bar; Tokens stay top right; no Marks panel rows. | flow v2 | Ready. Replaces S3-Marking. Updated Jim 4 Dec 8:24 AM ET. |
| **S3-Marking** | Withdrawn, 4 Dec 2026. Replaced by S3-FlowV2. | — | Withdrawn. |
| **U11** | Given the Clip is being marked, Then the Customer marks the Ball at Impact and the Landing Location by eye, and Then the Marking Assistant does not detect or auto-derive those marks. Tracking after those marks is not marking. The Customer may correct Tracked Ball Position only as a fallback. | flow v2 | Ready. Proven with S3-H2. |
| **SC-3** | Withdrawn as an "any order" test, 4 Dec 2026. The flow is the four steps. The Customer may go back to a checked step and redo it. | flow v2 | Withdrawn. Redo is covered by S3-FlowV2. |
| **S3-H3** | Given the Flight Modeller has the track and the Landing Location, When it estimates Hang Time, Then Hang Time is recorded as that estimate and shown on Watch pre-filled, and Then the Customer may adjust it from 0.1 s to 10 s in 0.1 s steps, and Then a change refits the Traice, and Then it is not worked out from a Landing Moment. | flow v2 | Ready. |
| **U8** | Given the Flight Modeller has not yet estimated Hang Time, Then there is no Hang Time on that Clip. Hang Time is not a required Customer entry before Watch. | flow v2 | Ready. |
| **S3-H8** | Given the happy path reaches the first Render of that Clip, Then Marking Time is the Customer's time on that Clip from the first mark placed (usually marking the Ball at Impact) to that first Render, not counting upload. There is no target yet. | T-09 | Ready. This is the number the user tests watch. |

### Flight Modelling

| Test | Given / When / Then | Ticket | Status |
|---|---|---|---|
| **S3-H4** | Given Initial Ball Position, Impact Timing and Landing Location are ready, When the Marking Assistant sends them to the Flight Modeller, Then those three are sent with the Clip, and Then Hang Time is not required before that first send, and Then there is no Landing Moment in the hand-off. | flow v2 | Ready. |
| **U9** | Given Initial Ball Position, Impact Timing or Landing Location is not ready, Then the first hand-off is not sent. Hang Time and Tracked Ball Positions are not required before that first send. | flow v2 | Ready. |
| **U10** | Given the hand-off items have been sent, Then the Flight Fit ends at Landing Location on the frame Hang Time after Impact Timing, within 1 frame, and Then Landing Location stays Customer-marked. | flow v2 | Ready. |
| **S3-H5** | Given the Flight Modeller has the hand-off items, When it makes the Flight Fit, Then the Flight Fit is the PR #23 physics model fitted to the tracked and clicked positions and joined to Landing Location at Hang Time, and Then it goes to the Renderer. | flow v2 | Ready in domain. Whether the Traice looks right to a golfer is checked in the user tests, and in the Playwright e2e on the proof Clip. |
| **S3-FlightFit** | As written in `FLOWS.md`: start at impact, end at landing at Hang Time, tip on the ball while tracked, smooth join after the last tracked or clicked position, draws in time with the ball, holds after landing until the Clip ends. | flow v2 | Ready. |

### Output

| Test | Given / When / Then | Ticket | Status |
|---|---|---|---|
| **S3-H6** | Given the Renderer has the Flight Fit, When it renders, Then the Traicer is made from the Clip with the Traice on it, with the Style picked or the default, Then it is shown to the Customer, Then the Clip is not modified, and Then no Token is collected. | T-07 / T-08 | Waits on frame, and on which Styles exist and what the default looks like. |
| **S3-H6b** | Given the Customer has not picked a Style, Then the render still happens with the default Style: a warm gradient, a perspective taper, a soft glow, and no markers. | flow v2 | Ready. Look locked 4 Dec 2026. |
| **U3** | Given the Traicer is shown, When the Customer previews a Traice or watches the Traicer, Then no Token is collected, and Then nothing is Exported. | T-08 | Ready in domain. |
| **U4** | Given a Traicer exists, When it is rendered again (a re-traice), Then no Token is collected, Then the Clip is not modified, and Then the Customer can still Export later. | T-08 | Ready in domain. |
| **SC-4** | Given a Traicer exists, When the Customer re-traices, Then the marks, Tracked Ball Positions, Hang Time and Style already on that Clip are still there. | flow v2 | Ready in domain. |
| **E4** | Given the Clip has marks, Hang Time and Flight Fit but no Traicer yet, Then Export does not happen and no Token is collected. Copy is OPEN 7. | T-11 | Domain ready. Copy waits on OPEN 7. |
| **U1** | Given there is no Traicer yet, When the Customer instructs Export, Then Export does not happen, no Token is collected, and the Customer is told the OPEN 7 message. | T-11 | Domain ready. Copy waits on OPEN 7. |

### Credits and Billing

| Test | Given / When / Then | Ticket | Status |
|---|---|---|---|
| **S3-H7** | Given the Customer has been shown the Traicer and has a Token, When the Customer instructs the Exporter to Export it, Then the Exporter Exports the Traicer to the Customer, Then the Cashier collects one Token for that Traicer, and Then what the Customer takes away is the Traicer. The file is named `...TrAIcer vN.mp4`. | T-10 | Waits on frame, and on Format (16:9 or 9:16) and its price. |
| **U2** | Given the Customer has a Traicer and no Token, When the Customer instructs Export, Then Export does not happen, no Token is collected, and the Customer is told the OPEN 8 message. | T-11 | Domain ready. Copy waits on OPEN 8. |
| **C1** | Given any step before the Customer instructs an Export, Then no Token is collected. | Every ticket | Ready. Proven on every ticket. |
| **C2** | Given a Traicer has been Exported, unchanged, When the Customer takes another copy, Then no Token is collected. | T-12 | Ready in domain. |
| **C3** | Given the Customer does another iteration after an Export, When the Customer Exports that other Traicer, Then another Token is collected. | T-13 | Ready in domain. |
| **C3b** | Given the Customer previews after a change and has not instructed Export, Then no Token is collected. | T-13 | Ready in domain. |

### Leaving the Clip

| Test | Given / When / Then | Ticket | Status |
|---|---|---|---|
| **U5** | Given work done on the Clip, When the Customer leaves it, Then the Clip keeps its marks, Hang Time, Flight Fit, Style and Traicer, and nothing is reset. | T-16 (shared with Batch) | Domain ready. How the Customer leaves and comes back is not drawn. |

---

## Part 2 — Single-Clip decisions that bind the Batch case

These are already decided for one Clip, and they already bind Story 4. A single-Clip ticket must not quietly change them. If a ticket needs to, it comes to the PM first.

1. Work belongs with the Clip, not with the screen and not with a second collection.
2. Nothing is copied from one Clip to another.
3. Only one Clip is in front of the Customer at a time.
4. The Customer may select any Clip at any time. No required order of Clips.
5. A Clip left keeps its marks, Tracked Ball Positions, Hang Time, Flight Fit, Style, which step it is on, and Traicer.
6. Every Clip shows a Thumbnail as soon as it is added, in the scrollable column left of the video frame.
7. A Token is never collected for a Batch as a whole.
8. One Export can cover one or more Traicers.

Still open, and they will matter for the Batch case. Do not decide them inside a single-Clip ticket:

- **OPEN 4:** how many Tokens one Export collects when it covers more than one Traicer.
- **OPEN 9:** what becomes of a Clip that fails the Importer's check.
- **OPEN 11:** what the place where a Clip's work is kept is called (Vault or not).
- Who makes the Thumbnail [Proposed: the Importer, while checking the Clip], and what picture it is.

Watch-list for the PM on every single-Clip ticket: anything that would force the Customer to finish one Clip before another; anything that ties marks, Tracked Ball Positions, Hang Time, step, or the Traicer to the screen instead of the Clip; anything that assumes one Export is one Traicer; anything that bakes "always 1 Token per Export click" into a later multi-Traicer Export (OPEN 4 is still open).

---

## Part 3 — User tests

### Purpose

Acceptance tests tell us the build matches the spec. User tests tell us whether a golfer gets to a Traicer they want to keep, fast, without help. That is the behaviour this release is judged on.

### Who

Real Customers for one Clip: a golfer, or someone working for a golfer (coach, parent, creator). Start with Jim as the first session, then golfers he picks. Five sessions before changing anything big.

### What they use

Each person uses one of their own trimmed shot Clips, or one of Jim's own CLIPs if they have none. Every Clip shows a golfer hitting away from the camera, down the hole. No sample graphics.

### How a session runs

- One Clip, one sitting, 15 to 20 minutes.
- The facilitator gives the task in plain words and then stays quiet. No hints unless the person is stuck for more than a minute. Each hint is written down.
- The person thinks out loud.
- Record the screen, with the person's permission.

### Tasks, in the order a Customer would meet them

Each task runs only once the tickets behind it are built and PM-verified.

| # | Task said to the person | We watch for | Runs after |
|---|---|---|---|
| UT-1 | "You've just filmed this shot. Get it in." | Do they find UPLOAD with no help? Do they understand the screen A copy? | T-01a (now) |
| UT-2 | "Now you're in. What do you think you do here?" | Do they read the editor as the place to mark their shot? Do they see their Thumbnail and know it is this Clip? | T-01 |
| UT-3 | "Go to the first frame where the ball has been struck, and click the ball." | They step to impact and click the ball once, and can tell the step took (the button names the frame; the step gets a check). | flow v2 |
| UT-4 | "Mark where it landed." | Landing Location is committed; tracking and the Hang Time estimate then start on their own. | flow v2 |
| UT-5 | "Watch your Traice. Change Hang Time if it looks off." | Hang Time is pre-filled. They can adjust it in 0.1 s steps and see the Traice refit. The line draws with the ball from impact. Play starts from where they are. | flow v2 |
| UT-6 | "If the track is wrong, fix the ball track." | They only meet the click-and-auto-step fallback when tracking is short, or when they choose Fix the ball track. | flow v2 |
| UT-7 | "Does that look like the shot you hit?" | Does the Traice follow the real ball? Do they go back a step to correct it? | flow v2 |
| UT-8 | "Keep the one you like." | Do they Export? Do they understand a Token is used then, and not before? | T-10 / T-11 |
| UT-9 | "Would you use this on your next round? Who would you send it to?" | Intent to come back, and to share. | After UT-8 |

### What we record for every session

- **Marking Time** (Test S3-H8): time on that Clip from the first mark placed (usually marking the Ball at Impact) to the first Render. No target yet. We set one after the first five sessions.
- Time from UPLOAD to the Customer watching their Traicer.
- Whether each task was done with no hint, with a hint, or not at all.
- Every place they hesitated, misread a word, or tried something the screen did not do.
- Whether they would spend a Token on that Traicer, and why or why not.
- Whether the Traice matched the shot as they saw it (their words, and Jim's read as golf SME).

### Pass for the single-Clip release

We move to the Batch case when all of these are true:

1. Every acceptance test in Part 1 that is marked Ready passes, and the PM has verified each proof.
2. Every test marked "Waits on" has had its frame drawn or its OPEN question answered, and then passes.
3. In the user tests, most people reach UT-8 and Export a Traicer without the facilitator doing it for them. The exact share is set after the first five sessions, not before.
4. Nothing found in the user tests is a single-Clip decision that would break the Batch rules in Part 2. Any that are go to the PM first.

---

## What is not in this file

Format and its price, Customer message copy for OPEN 7, 8, 9 and 13, and the Importer's check details beyond what is already locked, are not invented here. How the four steps work, the Hang Time estimate and adjust-on-Watch behaviour, and the default Style look, are locked in `FLOWS.md` Test S3-FlowV2. Hang Time as a Flight Modeller estimate the Customer may adjust is on the happy path, not T-18.
