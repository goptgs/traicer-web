# TrAIcer DOMAIN.md — Glossary, Stories 3 and 4

**Publisher:** PTGS LLC · **Product:** Shot TrAIcer (short: TrAIcer) · **Repo:** goptgs/traicer-web
**Written by:** TrAIcer Product Manager, for Jim Banister · **Date:** 29 November 2026; flow v2 fold-in 4 December 2026, America/New_York; Jim's 8:24 AM ET ruling folded in the same morning.
**Status:** glossary version for Domain Story 3 and Domain Story 4, with the 4 December 2026 single-Traicer flow v2 fold-in. Draft for Jim's review. Not a database schema, not a build.
**Companion pictures:** Miro board, Story 3 and Story 4 frames (to be linked once drawn). Story 1 and Story 2 stay on the board as earlier versions and do not govern this glossary.
**Governing files:** `ENTITY.md` and `FLOWS.md` in this folder govern wherever this glossary is stale (Rendering as a Group name, Look, Dispatcher, Exported Video, Credit, or Token only for an Exported Video).

This is business language only. Code, if and when it exists, must use these names exactly. A name that is not in this document is a red flag. How anything is built stays out of this document.

**How to read the status tags**
- **[Jim]** means Jim locked it. The date is given where known.
- **[Proposed]** means the PM proposes it and Jim has not locked it.
- **Banned** means do not use that word for this thing.

---

## 0. Flow v2, 4 December 2026 [PM; updated Jim, 8:24 AM ET]

The single-Clip Customer story, after the Importer has shown the Clip, is four explicit steps: Ball at impact; Landing; Watch; Export. After the Ball at Impact and the Landing Location are marked, the Flight Modeller tracks the ball automatically and estimates Hang Time. Full steps and tests are in `FLOWS.md` Test S3-FlowV2.

Customer activities that this glossary must use:

- **marks the Ball at Impact** — one activity that captures two entities: Initial Ball Position (the position) and Impact Timing (the current frame, the first frame at or after impact). There is no separate "mark the ball" step.
- **marks the Landing Location** — the only required mark on the Landing step. Hang Time is not entered here.
- **corrects Tracked Ball Position** — only a fallback, when fewer than three positions are tracked or when the Customer chooses Fix the ball track. Tracking is not marking.
- Hang Time is a Flight Modeller estimate from the track and the landing spot, shown on Watch pre-filled. The Customer may adjust it; a change refits the Traice.
- Landing Moment is removed from the model. Jim, 4 Dec 2026, 8:24 AM ET, locked Hang Time as that estimate and did not restore a Landing Moment mark.

Flight Fit stays the term. There is no Trajectory entity.

---

## 1. Spelling rule [Jim, 29 Nov]


Whenever the language would have said *trace* or a variation of it, use the branded spelling.

| Word | Meaning | Never |
|---|---|---|
| **TrAIcer** | The product and the brand. Full name Shot TrAIcer. [Jim, 26 Nov] | Using this spelling for the video or the line. "Tracer", "ShotTracer" (ShotTracerPro is a competitor). |
| **Traice** | The coloured line drawn over the Shot, showing the Flight Fit. Replaces Trace. [Jim, 29 Nov spelling; Trace was locked 26 Nov] | Calling the line a Traicer. "tracer", "overlay", "line" on its own. |
| **Traicer** | The video the Customer can watch, with its Traice over the untouched original. Replaces Traced Video. [Jim, 29 Nov] | "Traced Video", "Traicer Video", "tracer clip", "output", "result", "final". |
| **traice** (verb), **traicing** | The act of putting a Traice on a Shot. [Proposed inflection of Jim's 29 Nov rule] | "trace", "tracing". |
| **re-traice** | Rendering a Traicer again. Free. [Jim, 29 Nov: they do not pay for re-traces; spelling Proposed] | "re-trace", paying a Credit for it. |

Not changed by this rule, and not to be quietly rewritten: the output filename rule `TRACERvN.mp4` [Jim, 11 Nov], and the tagline "shot tracing." Marketing copy still needs Jim's approval.

---

## 2. People

| Term | Meaning | Status |
|---|---|---|
| **Customer** | The person using TrAIcer: the golfer, or a coach, parent, creator or media acting for them. A full actor. Owns Marking. | [Jim, 28–29 Nov] |
| **Importer** | In Intake. Checks each Clip, scrapes its Metadata, and makes its Thumbnail. | Job name Proposed. Work [Jim] |
| **Marking Assistant** | In Marking. Helps the Customer with the Ball at Impact, Landing Location, and the fallback for Tracked Ball Position. Never detects or auto-derives the Customer's marks. How it helps stays off the story. | [Jim, 29 Nov; tracking and Hang Time estimate sit with the Flight Modeller, Jim 4 Dec 8:24 AM ET] |
| **Flight Modeller** | In Flight Modelling. After the Ball at Impact and the Landing Location are marked, tracks the ball automatically, estimates Hang Time from the track and the landing spot, and makes the Flight Fit. A Customer adjustment of Hang Time refits the Traice. Working out the flight is not assistance. | Job name Proposed. [Jim, 29 Nov; estimate and auto-track, Jim 4 Dec 8:24 AM ET] |
| **Renderer** | In Rendering. Renders the Traicer from the Flight Fit with the Look and shows it to the Customer. | Job name Proposed (Jim, 28 Nov, renamed from Film Lab) |
| **Cashier** | In Credits and Billing. Collects a Credit when the Customer takes an Exported Video away. | Job name Proposed |
| **Dispatcher** | In Rendering. Hands the Exported Video to the Customer. Name vs Renderer, and vs Exporter, still open. | Job name Proposed. Not locked as Exporter. |

Every actor uses the same actor icon. Who fills the role (person, software, bot, UI) is decided later, not in the story. Banned on actors: "bot", "UI wizard", "software" as the actor name.

Gone from Stories 3 and 4: Ball Finder, Impact Marker, Landing Marker, Trace Artist, Marks (the bundle).

---

## 3. Work objects

| Term | Meaning | Banned / do not confuse | Status |
|---|---|---|---|
| **Clip** | One piece of footage the Customer brings in. Holds one Shot. | "Video Clip", "video", "file", "upload", "recording", "movie", "swing" | [Jim, 29 Nov, lock Clip not Video Clip] |
| **Shot** | One golf stroke and the ball's flight that follows it, as seen in a Clip. The thing the Customer works on. A Clip is treated as holding one Shot. | "swing" (the body movement), "hit", "clip" | Proposed. One-Shot-per-Clip follows Jim, 27 Nov. |
| **Batch** | Several Clips brought in and worked on together in one sitting. | "folder" (Skill only), "project" | [Jim, 27 Nov] |
| **Thumbnail** | The small picture that identifies a Clip. One per Clip, not a bundle. On the graph, each Thumbnail sits beside its Clip. | "preview" (reserved for a Traicer the Customer watches) | Work object now [Jim, 29 Nov]. Who makes it: Importer, while checking that Clip [Proposed]. Every Clip shows a Thumbnail as soon as it is added [earlier rule]. |
| **Metadata** | What the Importer scrapes from a Clip while checking it. | A second "Traicer Metadata". Look, Format, Version and whether a Traicer is out of date already name what we know about a Traicer. | [Story language]. PM recommendation 29 Nov, not yet locked by Jim: do not give Clips and Traicers two kinds of Metadata. |
| **Initial Ball Position** | Where the ball was at Impact Timing, marked by the Customer by eye. Replaces Ball Spot. Captured with Impact Timing in the one activity marks the Ball at Impact. | "Ball Spot" | [Jim, 29 Nov; one activity, PM 4 Dec 2026] |
| **Impact Timing** | The moment of the strike, marked by the Customer by eye: the first frame at or after impact. Replaces Impact Moment. Captured with Initial Ball Position in the one activity marks the Ball at Impact. | "Impact Moment" | [Jim, 29 Nov; one activity, PM 4 Dec 2026] |
| **Tracked Ball Position** | Where the ball is on a frame after Impact Timing, found by automatic tracking, or set or corrected by the Customer only as a fallback. | Treating tracking as a Customer mark, or requiring a Follow the ball step | [Jim, 4 Dec 2026, 8:24 AM ET] |
| **Landing Location** | Where the ball came down, marked by the Customer by eye on the Clip. The approved UI label is Landing Spot. The entity name stays Landing Location. Landing is never visible in the video, so the Customer always marks it. | Treating "Landing Spot" as a second entity | [Jim, 29 Nov; UI label Landing Spot, Jim 5 Dec 2026] |
| **Landing Moment** | Removed from the single-Clip model. Not a mark, not recorded, not a hand-off item. The landing frame is Hang Time after Impact Timing. Jim, 4 Dec 8:24 AM ET, did not restore it. | Using it as a Customer mark or as the Flight Fit end frame | [Removed PM, 4 Dec 2026; confirmed Jim 8:24 AM ET] |
| **Hang Time** | A Flight Modeller estimate from the track and the landing spot, which the Customer may adjust, from 0.1 s to 10 s in 0.1 s steps. Shown on Watch pre-filled. A change refits the Traice. Must never be shortened by the Landing Location [Jim, 27 Nov]. | Working it out from a Landing Moment; requiring the Customer to enter it on Landing | [Jim, 4 Dec 2026, 8:24 AM ET] |
| **Fade off after** | The UI label for the Traice fade-out time: how long the Traice stays after it lands before it fades out. Default 1.0 s, range 0–3 s. | | [Jim, 5 Dec 2026] |
| **Flight Fit** | The Flight Modeller's model of the ball's flight, made from the hand-off items and the Clip: a physical flight fitted to the tracked and clicked positions, joined to Landing Location at Hang Time. The Traice shows it. | "trajectory" as a second domain name, "curve", "arc", "path", "line", "fit" on its own | Proposed; physics fit PM 4 Dec 2026 |
| **Look** | What the Customer picks for the Renderer, for how the Traice looks. | Do not also write Traice Style on the story. Two names, one still to lock. | Verb "picks" on the story. Trace Style was locked 26–27 Nov as colour and fade; branded spelling would be Traice Style [Proposed]. |
| **Traicer** | See spelling rule. Rendered from the Flight Fit with the Look. Shown to the Customer. Free, including a re-traice. | Paying a Credit for it | [Jim, 29 Nov] |
| **Exported Video** | What the Customer takes away. The only thing a Credit is collected for. One Credit per Exported Video, never one for the Batch. | "Traced Video", "Export" as a second name for this object. "Download" only for taking a copy again. | [Jim, 29 Nov] |
| **Credit** | The unit collected when an Exported Video is taken away. Landscape costs 1 Credit. Adding Vertical costs 1 more. Plan and Top-Up rules unchanged from 27 Nov. | "token", "point", "traicer" (the video is Traicer; a Credit is not) | [Jim, 27 Nov]; moment of spend [Jim, 29 Nov: Exported Video, not a Traicer or a re-traice] |
| **Re-download** | Taking another copy of an Exported Video already taken away. Always free. | "Export again" | [Jim, pricing] |

**The first hand-off items**, sent by the Marking Assistant to the Flight Modeller, with the Clip, once the Ball at Impact and the Landing Location are marked. There is no Marks bundle.

1. Initial Ball Position
2. Impact Timing
3. Landing Location

The Flight Modeller then tracks the ball and estimates Hang Time. Tracked Ball Positions and Hang Time are produced in Flight Modelling. Landing Moment is not a hand-off item. It is not in the model.

---

## 4. Groups on Stories 3 and 4

These are the domain boxes on both stories. Jim has not locked a rename.

| Group | Who and what sits in it | Status |
|---|---|---|
| **Intake** | Importer, Metadata, Batch, Thumbnail. Customer hands the Clip or the Batch in here. | Current name. Jim wondered about "Clip Intake and Management" [29 Nov]. Not renamed. |
| **Marking** | Customer (owner), Marking Assistant, Clip while it is marked, the marks, Tracked Ball Position, Hang Time. | Customer owns Marking [Jim, 29 Nov]. Other actors only assist. |
| **Flight Modelling** | Flight Modeller, Flight Fit. | Separate from Marking. Working out the flight is not assistance [Jim, 29 Nov]. |
| **Rendering** | Renderer, Dispatcher, Look, Traicer, Exported Video. | Name vs Output still open. Dispatcher vs Renderer still open. Not locked as Exporter. |
| **Credits and Billing** | Cashier, Credit. | Current name. Not shortened unless Jim says so. |

Not drawn, and not added as a sixth Group: Library, Customer Domain, Traicer Management, Clip Intake and Management.

PM recommendation, not locked [29 Nov]: do not manage Clips and Traicers as two separate collections. A Traicer belongs with its Clip. Different jobs (bring in, select, mark versus watch, approve, re-traice, take away) are not different management. One place keeps each Clip together with its Thumbnail, its work and its Traicer. Jim has not named that place.

Accounts stays out of these two happy paths.

---

## 5. Story 3 — Customer gets a Traicer

**Scope:** coarse, to-be, pure. **Concrete example:** Jim, as Customer, has one 7-iron Shot on one DJI Action 5 Clip. No loop. The Batch case is Story 4.

The locked wording is in `FLOWS.md`. In short:

1. Customer hands the Clip to the Importer.
2. Importer checks the Clip and scrapes the Metadata.
3. Importer shows the Clip to the Customer.
4. Customer marks the Ball at Impact (Initial Ball Position and Impact Timing, in one activity).
5. Customer marks the Landing Location and commits.
6. Marking Assistant sends Initial Ball Position, Impact Timing, Landing Location and the Clip to the Flight Modeller.
7. Flight Modeller tracks the ball automatically, estimates Hang Time, and makes the Flight Fit. Customer-click fallback only if fewer than three positions are tracked, or if the Customer chooses Fix the ball track.
8. Renderer shows the Traice on Watch, with Hang Time pre-filled. Customer may adjust Hang Time; a change refits the Traice. Customer watches the Traice draw in time with the ball, from Impact Timing.
9. Customer instructs the Exporter to Export the Traicer.
10. Exporter Exports the Traicer. Cashier collects a Token, unless this is a free copy of an unchanged already-Exported Traicer.

---

## 6. Story 4 — Customer works a Batch of Clips

**Scope:** coarse, to-be, pure. Same five Groups. Same actors.

**Builder rule.** These sentences do not say which Clip, or in what order. The Customer may select any Clip in the Batch at any time. A builder must not implement "finish one Clip, then start the next."

**Concrete example, and only an example of one sitting:** Jim, as Customer, brings a Batch of two Clips from one sitting. Each Clip holds one 7-iron Shot.

1. Customer hands the Batch to the Importer.
2. Importer checks a Clip in the Batch, scrapes its Metadata and makes its Thumbnail. This happens for every Clip in the Batch. It is not ordered.
3. Importer shows the Thumbnails to the Customer.
4. Customer selects a Clip. Any Clip in the Batch.
5. Importer shows that Clip to the Customer.
6. Customer marks the Ball at Impact on that Clip.
7. Customer marks the Landing Location on that Clip and commits.
8. Marking Assistant sends Initial Ball Position, Impact Timing, Landing Location and that Clip to the Flight Modeller.
9. Flight Modeller tracks the ball automatically, estimates Hang Time, and makes the Flight Fit. Customer-click fallback only if fewer than three positions are tracked, or if the Customer chooses Fix the ball track.
10. Renderer shows the Traice on Watch, with Hang Time pre-filled. Customer may adjust Hang Time; a change refits the Traice.
11. Customer instructs the Exporter to Export the Traicer.
12. Exporter Exports the Traicer. Cashier collects a Token, unless this is a free copy of an unchanged already-Exported Traicer.

**Rules beside the sentences, not later steps**

- At any point after 3, the Customer may select a different Clip. Sentences 5 onward then continue on that Clip from wherever it already is.
- The Clip they left keeps everything already done on it. Nothing is lost, reset, or copied from another Clip. That includes its marks, Tracked Ball Positions, Hang Time, Flight Fit, Style, which step it is on, and Traicer. There is no work object called memory or state. How the work is kept stays off the story.
- Only one Clip is in front of the Customer at a time.
- On the graph, the Batch is one node, each Clip is its own node, and each Thumbnail is its own node beside its Clip. [Jim, 29 Nov]
- A Credit is one per Exported Video taken away, never one for the Batch.
- A Clip that fails the check does not stop the other Clip. That is an unhappy path, not this story.

**Pass/fail for a later spec.** Given a Batch of more than one Clip, the Customer can select any Clip at any time, and every mark, Tracked Ball Position, Hang Time, Flight Fit, Style, step, and Traicer on a Clip they left is still there when they select it again.

---

## 7. Marking Time

| | Rule |
|---|---|
| **Marking Time** | The Customer's aggregate time on that same Clip, across however many times they are on it, from the first mark placed on that Clip (usually marking the Ball at Impact) to that Clip's first Render. [Jim, 29 Nov; start point PM 30 Nov 2:03 PM ET] |
| Does not include | Upload. Upload belongs to Intake. Time spent on any other Clip. |
| Average Marking Time | The number to watch. Replaces Prep Time, so there are not two names for one measure. [Proposed name lock, Jim called it average marking time / Prep Time] |
| Target | None yet. |
| **Intake Time** | A separate measure, if wanted. Not part of Marking Time. [Proposed] |

v1 lock [Jim, 29 Nov]: the Customer marks by eye. No automatic or AI-assisted detection of any mark. Help never turns into detecting. The Flight Modeller's ball tracking after Impact Timing is not marking [PM 30 Nov 2:33 PM ET]. The Customer may correct Tracked Ball Position [PM, 4 Dec 2026].

---

## 8. Open questions

1. Closed, Jim 4 Dec 2026, 8:24 AM ET: there is no Landing Moment. Hang Time is a Flight Modeller estimate from the track and the landing spot, which the Customer may adjust.
2. Rendering or Output? Dispatcher or Renderer at takeaway? Exporter is not locked.
3. Look or Traice Style. Do not use both.
4. Rename Intake to Clip Intake and Management, or not? Name of the one place that keeps Clips and their Traicers, if Jim wants it named. Do not add Traicer Management as a second collection unless Jim locks a story that needs a Traicer to survive without its Clip, or the reverse.
5. Who makes the Thumbnail. Proposed: the Importer, while checking that Clip.
6. Whether unused Plan Credits carry over, Skill Users and Credits, and the other pricing open questions from 27 Nov, unchanged. Not decided by Stories 3 and 4.

Later variation stories, not branches on these two: a Clip fails the check in a Batch; a third or further Clip (same sentences as Story 4, any Clip); Vertical from a 16:9 Clip; Customer shapes the Flight Fit after seeing the Traicer. The Flight Modeller's Hang Time estimate, and the Customer's adjustment of it on Watch, are now on the happy path, not a later variation.
