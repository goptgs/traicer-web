# TrAIcer — Single-Clip acceptance tests and user tests

**Publisher:** PTGS LLC · **Product:** Shot TrAIcer (TrAIcer)
**Written by:** TrAIcer Product Manager, for Jim Banister · **Date:** 30 November 2026, America/New_York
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
4. **The Customer marks by eye.** No automatic or AI-assisted detection in v1.
5. **The list order of the four marks is display order, not a required click order.** The happy-path steps are a story, not a wizard.
6. **Do not invent.** Where a test needs something that is still OPEN, or a frame that is not drawn yet, the test says so and waits. It is not filled in by the Builder.

Locked words: Clip, Thumbnail, Importer, Metadata, Initial Ball Position, Impact Timing, Landing Moment, Landing Location, Marking Assistant, Hang Time, Flight Modeller, Flight Fit, Renderer, Style, Traice (the coloured line), Traicer (the video made from the Clip with the Traice on it), Exporter, Export, Cashier, Token. TrAIcer is the product name only.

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
| **S3-Editor** | Given the Customer has handed one Clip to the Importer, with no marks placed yet, When the Customer is on the editor after upload, Then the editor is as drawn: one Clip in front; that Clip's one Thumbnail in a scrollable column left of the video frame; the four mark names, each "Not marked yet"; the Hang Time sentence; the timeline under the Clip; no Token, Export, Style or Traice on screen. | T-01 | Ready. With the Builder now. |
| **S3-H1** | Given the Customer has one Clip, When the Customer hands it to the Importer, Then the Importer checks it and scrapes its Metadata, Then shows the Clip to the Customer, and Then that Clip shows its Thumbnail. | T-01 (show, Thumbnail) and T-02 (check, Metadata) | Show and Thumbnail: ready. Check and Metadata: waits on what the check checks, and which Metadata. |
| **SC-1** | Given the Customer has handed in one Clip, When the Customer later Exports its Traicer, Then the Clip the Customer handed in is still exactly as handed in. | Every ticket | Ready. Proven at each ticket, and end to end at Export. |
| **SC-2** | Given one Clip fails the Importer's check, Then no Traicer is made from it, and Then no Token is collected, and Then what the Customer is told and what becomes of that Clip is OPEN 9. | T-02 | Waits on OPEN 9 and on what the check checks. |

### Marking

| Test | Given / When / Then | Ticket | Status |
|---|---|---|---|
| **E3** | Given the Clip is in front and no marks are made yet, Then it has no Hang Time, no Flight Fit and no Traicer, and Then Export does not happen and no Token is collected. What the Customer is told is OPEN 13 and OPEN 7. | T-03 | Domain ready. Copy waits on OPEN 13 / OPEN 7. |
| **S3-H2** | Given the Clip is in front, When the Customer marks the Initial Ball Position, the Impact Timing, the Landing Moment and the Landing Location, by eye, Then those four marks are recorded on that Clip, and Then the Clip itself is not modified. | T-03 | Waits on frame: how a mark is placed on the picture, and how a moment is chosen on the timeline. |
| **U11** | Given the Clip is being marked, Then the Customer makes all four marks by eye, and Then the Marking Assistant does not detect or auto-derive any of them. | T-03 | Domain ready. Proven with S3-H2. |
| **SC-3** | Given the four marks are shown in display order, When the Customer marks them in any other order, Then each mark is still recorded on that Clip. | T-03 | Ready in domain. Proven with S3-H2. Note: whether a required order is ever wanted is not decided. This test only checks the build does not force one. |
| **S3-H3** | Given Impact Timing and Landing Moment are marked, When the Marking Assistant works out Hang Time, Then Hang Time comes from those two only, and Then it is recorded on that Clip. | T-04 | Ready. |
| **U8** | Given Impact Timing or Landing Moment is not yet marked, Then Hang Time is not worked out. | T-04 | Ready. |
| **S3-H8** | Given the happy path reaches the first Render of that Clip, Then Marking Time is the Customer's time on that Clip from marking the Initial Ball Position to that first Render, not counting upload. There is no target yet. | T-09 | Ready. This is the number the user tests watch. |

### Flight Modelling

| Test | Given / When / Then | Ticket | Status |
|---|---|---|---|
| **S3-H4** | Given the four hand-off items are ready, When the Marking Assistant sends them to the Flight Modeller, Then only Initial Ball Position, Landing Location, Impact Timing and Hang Time are sent, and Then Landing Moment is not sent. | T-05 | Ready. |
| **U9** | Given any hand-off item is not ready, Then nothing is sent. | T-05 | Ready. |
| **U10** | Given the four items have been sent, Then the Flight Fit is not made from Landing Moment, and Then Landing stays Customer-marked. | T-05 | Ready. |
| **S3-H5** | Given the Flight Modeller has the four items, When it makes the Flight Fit, Then the Flight Fit is made from those four, and Then it goes to the Renderer. | T-06 | Ready in domain. Whether the Traice looks right to a golfer is checked in the user tests, not here. |

### Output

| Test | Given / When / Then | Ticket | Status |
|---|---|---|---|
| **S3-H6** | Given the Renderer has the Flight Fit, When it renders, Then the Traicer is made from the Clip with the Traice on it, with the Style picked or the default, Then it is shown to the Customer, Then the Clip is not modified, and Then no Token is collected. | T-07 / T-08 | Waits on frame, and on which Styles exist and what the default looks like. |
| **S3-H6b** | Given the Customer has not picked a Style, Then the render still happens with the default Style. | T-07 / T-08 | Waits on what the default looks like. |
| **U3** | Given the Traicer is shown, When the Customer previews a Traice or watches the Traicer, Then no Token is collected, and Then nothing is Exported. | T-08 | Ready in domain. |
| **U4** | Given a Traicer exists, When it is rendered again (a re-traice), Then no Token is collected, Then the Clip is not modified, and Then the Customer can still Export later. | T-08 | Ready in domain. |
| **SC-4** | Given a Traicer exists, When the Customer re-traices, Then the four marks, Hang Time and Style already on that Clip are still there. | T-08 | Ready in domain. |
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
5. A Clip left keeps its marks, Hang Time, Flight Fit, Style and Traicer.
6. Every Clip shows a Thumbnail as soon as it is added, in the scrollable column left of the video frame.
7. A Token is never collected for a Batch as a whole.
8. One Export can cover one or more Traicers.

Still open, and they will matter for the Batch case. Do not decide them inside a single-Clip ticket:

- **OPEN 4:** how many Tokens one Export collects when it covers more than one Traicer.
- **OPEN 9:** what becomes of a Clip that fails the Importer's check.
- **OPEN 11:** what the place where a Clip's work is kept is called (Vault or not).
- Who makes the Thumbnail [Proposed: the Importer, while checking the Clip], and what picture it is.

Watch-list for the PM on every single-Clip ticket: anything that would force the Customer to finish one Clip before another; anything that ties marks, Hang Time or the Traicer to the screen instead of the Clip; anything that assumes one Export is one Traicer.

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
| UT-3 | "Show where the ball was before you hit it." | Initial Ball Position placed by eye, without help. | T-03 |
| UT-4 | "Show the moment you hit it." | Impact Timing marked by eye. | T-03 |
| UT-5 | "Show when and where the ball came down." | Landing Moment and Landing Location marked by eye. | T-03 |
| UT-6 | "What does Hang Time mean to you here?" | Do they understand it comes from their marks, and is not something to type in? | T-04 |
| UT-7 | "Have a look at your Traicer." | Does the Traice look like their shot to them? Do they want to re-traice? Do they change Style? | T-06 to T-08 |
| UT-8 | "Keep the one you like." | Do they Export? Do they understand a Token is used then, and not before? | T-10 / T-11 |
| UT-9 | "Would you use this on your next round? Who would you send it to?" | Intent to come back, and to share. | After UT-8 |

### What we record for every session

- **Marking Time** (Test S3-H8): time on that Clip from marking the Initial Ball Position to the first Render. No target yet. We set one after the first five sessions.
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

How a mark is placed, which Styles exist and what the default looks like, Format and its price, Customer message copy for OPEN 7, 8, 9 and 13, the Importer's check and Metadata, and Hang Time adjusted by the Customer (T-18, a later variation). They are not invented here.
