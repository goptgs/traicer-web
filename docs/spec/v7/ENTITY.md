# TrAIcer ENTITY.md — Domain entity model

**Publisher:** PTGS LLC · **Product:** Shot TrAIcer (short: TrAIcer)
**Written by:** TrAIcer Product Manager, for Jim Banister · **Date:** 29 November 2026, America/New_York; flow v2 fold-in 4 December 2026, America/New_York
**Status:** Time-boxed domain model for Stories 3 and 4, with the 4 December 2026 single-Traicer flow v2 fold-in. Draft for Jim's review. Not a database schema, not tables, not columns, not a build, not UI, not technical architecture. Where a 4 Dec flow v2 ruling and an earlier lock disagree, the 4 Dec block at the end of this file and `FLOWS.md` govern the single-Clip build; conflicts that still need Jim's formal re-lock are named there, not silently erased.
**Companions:** `FLOWS.md` in this folder. `DOMAIN.md` in this folder is a glossary draft and is stale in places; where it still uses Rendering as the Group name, Look, Dispatcher, Exported Video, or "Token only for an Exported Video", this file and `FLOWS.md` govern.
**Out of scope:** Story 1 and Story 2 are historical and must not be used as the to-be model. Accounts is out of the happy path. Do not invent Library, Accounts, or any domain not named below.

This is business language only. One name for each thing. A second name for the same thing is a red flag.

Locked 30 Nov 12:36 AM ET: this nomenclature is for domain-model consistency. It is not necessarily marketing or UI copy. Colloquial Customer-facing copy is allowed. Branding words are different and must stay consistent: TrAIcer, Traicer, Traice, traice, traicing, re-traice. A colloquial word on a frame does not add a second domain name. Tickets and the domain model still use the locked names.

---

## 1. Spelling and banned names

| Word | Meaning | Never |
|---|---|---|
| **TrAIcer** | The product and the brand only. Full name Shot TrAIcer. | Using this spelling for the video or the line. Exception, locked 29 Nov 11:38 PM ET: the Traicer's filename is `...TrAIcer vN.mp4`. That is the filename only. The work object is still the Traicer. |
| **Traice** | The coloured line drawn over the Shot, showing the Flight Fit. | Calling the line a Traicer. |
| **Traicer** | The video made from the Clip with the Traice on it. The Clip itself is not modified. What the Customer takes away, via Export. | "Exported Video", "Traced Video", "Traicer Video", "output", "result", "final". |
| **traice** (verb), **traicing**, **re-traice** | Putting a Traice on a Shot; rendering a Traicer again. Re-traice is free. | "trace", "tracing", "re-trace"; paying a Token for a re-traice. |
| **Style** | What the Customer picks for the Renderer, for how the Traice looks. | Look, Traice Style. |
| **Exporter** | The actor in Output who Exports the Traicer to the Customer. | Dispatcher. |
| **Output** | The Group where Traicers are borne. Rendering is one activity in Output, done by the Renderer. It is not the Group name. | Rendering as the Group name. |
| **Clip** | One piece of footage the Customer brings in. | "Video Clip". |
| **Export** | An action on the Traicer: the Exporter giving the Traicer to the Customer. Not a second work object. | Exported Video. An entity called Export that is a second name for the Traicer. |
| **Token** | The unit the Cashier collects from the Customer at an Export, for the Traicer. | Credit. See OPEN 2. |

---

## 2. Actors

Each actor appears once. Who fills the role (person, software, or otherwise) is decided later, not here.

| Actor | Group | Makes or changes |
|---|---|---|
| **Customer** | Owns Marking. Appears across the sitting. | Hands in the Clip or the Batch. Marks the Ball at Impact (one activity that captures Initial Ball Position and Impact Timing together). Marks Landing Location, by eye. May adjust Hang Time. May correct Tracked Ball Position only as a fallback (fewer than three tracked positions, or Fix the ball track). Picks Style. Instructs the Exporter to Export the Traicer. |
| **Importer** | Intake | Checks each Clip, scrapes its Metadata. Makes its Thumbnail [Proposed who]. Shows the Clip, or the Thumbnails, to the Customer. |
| **Marking Assistant** | Marking | Assists only. Records the Customer's marks, any fallback corrections to Tracked Ball Position, and a Customer-adjusted Hang Time. Sends Initial Ball Position, Impact Timing, Landing Location and the Clip to the Flight Modeller. Never detects or auto-derives the Customer's marks (the Flight Modeller's ball tracking after Impact Timing is not marking). How it helps stays off the story. |
| **Flight Modeller** | Flight Modelling | After the Customer has marked the Ball at Impact and the Landing Location, tracks the ball automatically, estimates Hang Time from the track and the landing spot, and makes the Flight Fit. A Customer adjustment of Hang Time refits the Traice. Working out the flight is not assistance. |
| **Renderer** | Output | Renders the Traicer from the Flight Fit with the Style, and shows the Traicer to the Customer. Rendering is this activity, not a Group. |
| **Exporter** | Output | Exports the Traicer to the Customer, when the Customer has instructed that Export. |
| **Cashier** | Credits and Billing | Collects a Token from the Customer at an Export, for the Traicer. |

Gone from Stories 3 and 4: Ball Finder, Impact Marker, Landing Marker, Trace Artist, Marks (the bundle), Dispatcher.

v1 lock: no automatic or AI-assisted detection of any mark (the Flight Modeller's ball tracking after Impact Timing is not marking; PM 30 Nov 2:33 PM ET). The Customer marks by eye. Help never turns into detecting. The Customer owns Marking.

---

## 3. Groups

These are the domain boxes on Stories 3 and 4. They locate the work. They are not storage designs.

| Group | Who and what sits in it |
|---|---|
| **Intake** | Importer, Metadata, Batch, Thumbnail. The Customer hands the Clip or the Batch in here. |
| **Marking** | Customer (owner), Marking Assistant, the Clip while it is marked, the marks, Tracked Ball Position (including Customer-corrected ones), Hang Time. |
| **Flight Modelling** | Flight Modeller, Flight Fit. Separate from Marking. |
| **Output** | Renderer, Exporter, Style, Traicer. Traicers are borne here and go to live elsewhere, with their Clip. What the Customer takes away is the Traicer, via Export. |
| **Credits and Billing** | Cashier, Token. |

Not drawn, and not added: Library, Customer Domain, Traicer Management, Clip Intake and Management, Accounts.

---

## 4. Entities

One entry per locked work object. This informs a later database. It is not a schema.

### Clip

One piece of footage the Customer brings in. A Clip is treated as holding one Shot [Shot itself is Proposed, not a locked work object on these stories]. The Clip itself is not modified when it is marked, when a Traicer is rendered, or when a Traicer is Exported.

The Importer checks it and scrapes its Metadata. Every Clip shows a Thumbnail as soon as it is added, including a single Clip, not only a Clip in a Batch. Who makes the Thumbnail: the Importer, while checking that Clip [Proposed]. Recorded 30 Nov 10:16 AM ET, from Jim asking where the Thumbnails were on the editor after one Clip upload, together with the earlier rule.

**Recorded with the Clip** (work and results belong with that Clip, not with another Clip, and not in a second collection):

- Metadata
- Thumbnail (one per Clip, not a bundle)
- Initial Ball Position, Impact Timing, Landing Location
- Tracked Ball Positions (including any the Customer has corrected)
- Hang Time (Flight Modeller estimate, Customer may adjust)
- Flight Fit
- Style
- Traicer
- Marking Time (a measure of the Customer's time on that same Clip, not a work object the Customer handles)

Work and the Traicer already belong with the Clip. Jim asked on 29 Nov whether that place should be called Vault, and asked what the options are. Not locked. Do not invent other names. Library stays off. See OPEN 11.

### Batch

Several Clips brought in and worked on together in one sitting. The Customer hands the Batch to the Importer. A Token is never collected for the Batch as a whole. Work is per Clip. Nothing is copied from one Clip to another.

Jim, 30 Nov 11:52 AM ET, recorded in substance: it is smart to frame the editor so that it can later handle Batch tracing, and to focus on the single Clip through marking, Flight Modelling and Export before the multi-Clip case. Stay vigilant for decisions made in the single-Clip case that could affect the multi-Clip case. Do not build the Batch case yet. Do not invent other Clips, Add, or delete on the Story 3 editor. The scrollable Thumbnail column left of the video frame is that framing. A single-Clip decision that would bind how several Clips, their Traicers, or one Export across them work comes back to the PM before it is locked. Already decided and already binding on the Batch case, do not quietly change them in a single-Clip ticket: work belongs with the Clip; nothing is copied from one Clip to another; only one Clip is in front at a time; the Customer may select any Clip at any time; a Clip left keeps its marks, Tracked Ball Positions, Hang Time, Flight Fit, Style and Traicer; a Token is never collected for a Batch as a whole; one Export can cover one or more Traicers. How many Tokens that Export collects is still OPEN 4.

### Thumbnail

The small picture that identifies a Clip. One per Clip, not a bundle. Every Clip shows a Thumbnail as soon as it is added [earlier rule; Jim 29 Nov, and again 30 Nov 10:16 AM ET when the Story 3 editor after one Clip upload had none]. This includes a single Clip. It is not only a Batch rule. Who makes it: the Importer, while checking that Clip [Proposed]. Where the Thumbnails sit: Jim, 30 Nov 11:17 AM ET, recorded exactly: "the thumbnails should be in a scrollable column left of the video frame". That place is no longer open. Width of the column, tile size, and how the column shows that it scrolls are still layout. Do not invent other Clips, a Batch, Add, or delete. Story 3 still has one Clip in front, and that Clip shows its one Thumbnail in that column. What picture the Thumbnail is, is not locked. For this editor frame, do not use the previous stock still of a golfer hitting right to left. Use Jim's own Clip image. "Preview" is reserved for a Traicer the Customer watches, or for previewing a Traice; it is not another name for Thumbnail.

Jim, 30 Nov 10:16 AM ET, about the editor after upload, recorded exactly: "please don’t put any sample graphics inside the video frame because they confuse me. If anything use a representative image of a golfer hitting straight away from the screen, like every single clip will be." The Clip in front of the Customer is not filled with invented course art. A stand-in inside that frame, if one is used at all, is a representative still of a golfer hitting straight away from the camera. That still is not a placed mark, and it is not the Thumbnail.

Jim, 30 Nov 11:17 AM ET, looking at a proposed stand-in, recorded exactly: "C'mon -- use one of my images.  Can you not tell this golfer is hitting right to left, not away from the screen?" Do not use a stock or generated still of a golfer hitting right to left across the frame. Use one of Jim's own Clip images. The stand-in now is a frame from `2026.09.26 Amelia Hole 1 Shot 1 CLIP.mp4` (path `/workspace/tracer/input/2026.09.26 Amelia Hole 1 Shot 1 CLIP.mp4`), at address, with the fairway going away from the camera down the hole. No Traice, no sample graphics, no text. The ball and the club in that picture are the shot, not UI marks. Copy used for the frame: `/workspace/traicer-customer-ui/story3/s3_editor_jim_clip_still.jpg`.

Jim, 30 Nov 11:20 AM ET, recorded in substance: he has type changes he wants, but is deprioritising those for now. He is looking for functionality, and to stay on target on bringing value to customers. Do not change type or look-and-feel on this editor frame now.

PM verified the Designer frame at 11:32 AM ET on 30 Nov against these 11:17 and 11:20 words. Files: `/workspace/traicer-customer-ui/story3/s3_editor.png` sha256 `7d6d3675f93f8dd3d76adaaa4c61f4e73da40ff68283a47e32894223f33ee323`, `s3_editor.svg` sha256 `f4046c16bed951607fbd1134780f176ad52baed2154f07e501bd1c64758f7859`. The previous 10:49 frame is kept as `s3_editor.before-jim-still.png` / `.svg`. See FLOWS.md Test S3-Editor. This does not change the entity model. Layout and copy on that frame are what to build now and are cheap to iterate.

### Metadata

What the Importer scrapes from a Clip while checking it. There is not a second kind of Metadata for the Traicer. Style, and whether a Traicer has already been rendered or Exported, already name what we know about a Traicer. Format is a locked term from earlier work; how it relates to Export of the Traicer is OPEN 3.

### Initial Ball Position

Where the ball was at Impact Timing, marked by the Customer by eye on the Clip. Replaces Ball Spot. Recorded on that Clip. One of the hand-off items sent to the Flight Modeller. It remains its own entity. In the single-Clip flow it is not a separate Customer step: it is captured together with Impact Timing in the one Customer activity **marks the Ball at Impact** (PM, 4 Dec 2026).

### Impact Timing

The moment of the strike, marked by the Customer by eye on the Clip. Replaces Impact Moment. Recorded on that Clip as a frame number: the first frame at or after impact, as the frame rate allows [Jim, 30 Nov 2:20 PM ET]. One of the hand-off items. It remains its own entity. In the single-Clip flow it is not a separate Customer step: it is captured together with Initial Ball Position in the one Customer activity **marks the Ball at Impact** (PM, 4 Dec 2026).

### Tracked Ball Position

Where the ball is on a frame after Impact Timing. Found by the Flight Modeller's tracking, or set or corrected by the Customer. Recorded on that Clip, with the frame it belongs to. Used in the Flight Fit. Tracking is not marking [PM 30 Nov 2:33 PM ET]. The Customer activity **corrects Tracked Ball Position** lets the Customer put the ball where it actually is on that frame. It is only a fallback: when there are fewer than three tracked positions, or when the Customer chooses Fix the ball track (Jim, 4 Dec 2026, 8:24 AM ET).

### Landing Location

Where the ball came down, marked by the Customer by eye on the Clip. Replaces Landing Spot. Recorded on that Clip. One of the hand-off items. Landing is never visible in the video, so the Customer always marks it. The Landing Location must never shorten the Hang Time [Jim, 27 Nov].

### Landing Moment

Removed from the single-Clip model (PM, 4 Dec 2026, continuing the live PR #23 practice Jim has already used). It is not a Customer mark, not recorded on the Clip, and not a hand-off item. The Flight Fit ends at Landing Location on the frame Hang Time after Impact Timing. That landing frame is worked out from Hang Time; it is not a separate entity.

Earlier locks treated Landing Moment as a Customer mark and as the Flight Fit's end frame, with Hang Time worked out from Impact Timing and Landing Moment (29 Nov 11:38 PM ET; Jim 30 Nov 2:09 and 2:18 PM ET; PM item 37). The 4 Dec rulings supersede those for the single-Clip build. Jim, 4 Dec 2026, 8:24 AM ET, locked Hang Time as a Flight Modeller estimate the Customer may adjust, and did not restore a Landing Moment mark.

### Hang Time

A Flight Modeller estimate, which the Customer may adjust (Jim, 4 Dec 2026, 8:24 AM ET). Estimated from the track and the Landing Location after those and the Ball at Impact are in. Recorded on that Clip. Shown on Watch, pre-filled. The Customer may adjust it in 0.1 s steps, from 0.1 s to 10 s [Jim, 27 and 28 Nov; adjust-on-Watch, 4 Dec 8:24 AM ET]. A change refits the Traice. It must never be shortened by the Landing Location [Jim, 27 Nov]. It is not entered on the Landing step, and it is not worked out from a Landing Moment. The Flight Fit ends at Landing Location on the frame Hang Time after Impact Timing.

Flight Fit stays the term. There is no Trajectory entity.

### Flight Fit

The Flight Modeller's model of the ball's flight, made from the hand-off items (Initial Ball Position, Impact Timing, the tracked and Customer-corrected Tracked Ball Positions, Landing Location, and Hang Time) and the Clip. The model is a physical flight (gravity, drag and spin lift) fitted to the tracked and clicked positions, then joined to Landing Location so that the flight arrives there on the frame Hang Time after Impact Timing (as in PR #23). Recorded with that Clip. Given to the Renderer. The Traice shows the Flight Fit.

### Style

What the Customer picks for the Renderer, for how the Traice looks. Recorded with that Clip. Used when the Renderer renders that Clip's Traicer. A Clip the Customer leaves keeps its Style. Do not use Look or Traice Style.

Locked 29 Nov 11:30 PM ET: picking a Style is optional. There is a default Style, used when the Customer does not pick one. What that default looks like is not specified here and is not invented. A Customer-picked Style on a Clip replaces the default for that Clip and is kept with that Clip.

### Traice

The coloured line on the Traicer, showing the Flight Fit. It is not a separate takeaway, and it is never called a Traicer. Previewing a Traice does not consume a Token.

### Traicer

The video made from the Clip with the Traice on it. The Renderer renders it from the Flight Fit with the Style, in Output, and shows it to the Customer. It belongs with its Clip. The Clip itself is not modified.

A Traicer may be watched and may be re-traiced (rendered again) without a Token being collected. What the Customer takes away is this Traicer, via Export. There is no Exported Video.

Locked 29 Nov 11:38 PM ET: the naming convention holds, and the spelling is now `...TrAIcer vN.mp4`. The Clip `[YYYY].[MM].[DD] [Course/Event] Hole # Shot # CLIP.mp4` becomes `...TrAIcer vN.mp4` when the Traicer is Exported, with N going up on each iteration. The old spelling `TRACERvN.mp4` is replaced. This is the filename of the Traicer the Customer is given. Do not quietly change that spelling.

### Token

The unit the Cashier collects from the Customer at an Export, for the Traicer. Previewing a Traice, watching a Traicer, and re-traicing do not consume a Token.

Pricing is unchanged: Landscape costs 1 Token; adding Vertical costs 1 more [Jim, 27 Nov]. How Format relates to Export of the Traicer is OPEN 3 and OPEN 6. Jim, 29 Nov: there is definitely more work to Export more than one aspect ratio. The most common case is something filmed in 16:9 that they want to Export for short-form, so cropping in 9:16. He did not lock 1 Token or 2. Do not invent the price. Do not add cropping, aspect ratio, or short-form as extra locked terms until he says they replace or sit beside Format (Landscape / Vertical).

Locked 29 Nov 11:21 PM ET: the unit is Token. Credit is not used. The Group is still named Credits and Billing until Jim renames it.

Plan and Top-Up rules from 27 Nov are unchanged by Stories 3 and 4, and are not modelled as extra domains here. Whether unused Plan Tokens carry over, and the other pricing questions already open from 27 Nov, stay open and are not decided here.

---

## 5. Export is an action, not an entity

**Export** is the Exporter giving the Traicer to the Customer, after the Customer instructs the Exporter to Export the Traicer. It is an action on the Traicer, not a second work object and not a second name for the Traicer. No Export entity is defined, so that this action is not mistaken for an Exported Video.

A Token is collected only at an Export.

Taking another copy of a Traicer already Exported, unchanged, was locked as free and was called Re-download [Jim, pricing]. That rule stands. The old wording referred to an Exported Video, which is deleted; the free copy is of the Traicer already Exported, unchanged.

Locked 29 Nov 11:30 PM ET: if the Customer did another iteration and Exported another Traicer, another Token is collected. They can preview in the app, so the presumed reason to Export again is a new version. Preview, watch, and re-traice in the app do not collect a Token. Taking another copy of a Traicer already Exported, unchanged, still does not collect a Token.

Locked 29 Nov 11:30 PM ET: one Export can cover one or more Traicers. How many Tokens that one Export collects, when it covers more than one Traicer, is not locked. See OPEN 4.

---

## 6. Format

**Format** was locked earlier as Landscape (16:9) or Vertical (9:16) [Jim, 27 Nov]. Pricing uses those names: Landscape costs 1 Token; adding Vertical costs 1 more. Format is not a second video and not a second name for the Traicer. How Format relates to Export of the Traicer is OPEN 3. Do not invent whether a Traicer is Exported in one Format, both Formats, or as two takeaways.

---

## 7. The hand-off items

Sent by the Marking Assistant to the Flight Modeller, with the Clip. There is no Marks bundle. [Jim, 4 Dec 2026, 8:24 AM ET]

The first send, once the Customer has marked the Ball at Impact and the Landing Location:

1. Initial Ball Position (a spot on the picture)
2. Impact Timing (a frame number)
3. Landing Location (a spot on the picture)

The Flight Modeller then tracks the ball automatically and estimates Hang Time from the track and the landing spot. Tracked Ball Positions (each a frame and a spot; a position may be Customer-corrected in the fallback) and Hang Time are produced in Flight Modelling, recorded on the Clip, and used in the Flight Fit. A later Customer adjustment of Hang Time is sent back and refits the Traice.

The Flight Fit ends at Landing Location on the frame Hang Time after Impact Timing. If fewer than three positions are tracked, the Customer-click fallback is required before the Flight Fit is shown.

---

## 8. Marking Time

A measure, not a work object the Customer handles.

Marking Time is the Customer's aggregate time on that same Clip, across however many times they are on it, from the first mark placed on that Clip, whichever of the four it is, to that Clip's first Render [Jim, 29 Nov; start point changed by PM 30 Nov 2:03 PM ET under Jim's direction that this is low-risk and the PM should rule]. It does not include upload (upload belongs to Intake). It does not include time spent on any other Clip. No target yet.

Average Marking Time is Proposed as the number to watch. Intake Time is Proposed as a separate measure, if wanted, and is not part of Marking Time.

---

## 9. Invariants (business language)

1. The Clip itself is not modified. The Traicer is made from the Clip, with the Traice on it.
2. A Traicer belongs with its Clip. Work done on a Clip is not lost, reset, or copied when the Customer leaves that Clip or selects another.
3. There is one Thumbnail per Clip, not a bundle.
4. The Traice is the coloured line. It is never called a Traicer. TrAIcer is the product name only.
5. The Customer marks by eye. In v1 there is no automatic or AI-assisted detection of any mark (the Flight Modeller's ball tracking after Impact Timing is not marking; PM 30 Nov 2:33 PM ET). Help never turns into detecting. The Customer owns Marking. The Marking Assistant only assists. The Customer may correct Tracked Ball Position only as a fallback (fewer than three tracked positions, or Fix the ball track).
6. Landing Location is always Customer-marked. Hang Time is a Flight Modeller estimate, which the Customer may adjust. The Flight Fit ends at Landing Location on the frame Hang Time after Impact Timing. There is no Landing Moment entity. [Jim, 4 Dec 2026, 8:24 AM ET]
7. After the Ball at Impact and the Landing Location are marked, the Flight Modeller tracks the ball automatically, estimates Hang Time, and makes the Flight Fit from the track, the landing spot, and that Hang Time (Jim, 4 Dec 2026, 8:24 AM ET, building on Jim 30 Nov 2:18 and 2:20 PM ET and on PR #23).
8. Hang Time moves in 0.1 s steps, from 0.1 s to 10 s. The Landing Location must never shorten Hang Time.
9. Output is where Traicers are borne. What the Customer takes away is the Traicer, via Export. There is no Exported Video.
10. A Token is collected only at an Export, for the Traicer. Previewing a Traice, watching a Traicer, and re-traicing do not consume a Token. A Token is never collected for a Batch as a whole.
11. In a Batch, the Customer may select any Clip at any time. There is no required order of Clips. Only one Clip is in front of the Customer at a time.
12. Actors appear once: Customer, Importer, Marking Assistant, Flight Modeller, Renderer, Exporter, Cashier.

---

## 10. OPEN questions

These are written here in the same words as in `FLOWS.md`. Do not invent an answer in order to finish the model.

**OPEN 1.** Closed 29 Nov 11:38 PM ET as: Impact Timing and Landing Moment stay as marked; an adjusted Hang Time changes the Flight Fit; Flight Fit stays the term; do not add a Trajectory entity. Jim, 4 Dec 2026, 8:24 AM ET: Hang Time is a Flight Modeller estimate from the track and the landing spot, which the Customer may adjust; an adjustment refits the Traice; Flight Fit stays the term. Landing Moment is not restored. This supersedes both the 29 Nov derived-from-Landing-Moment close and the earlier 4 Dec "Customer enters Hang Time" fold-in for the single-Clip build.

**OPEN 2.** Closed 29 Nov 11:21 PM ET. Jim locked Token. Credit is not used for the unit collected at an Export. The Group is still named Credits and Billing until Jim renames it.

**OPEN 3.** Ruled for the single-Clip build, PM 30 Nov 2:50 PM ET (item 38): the Traicer is Exported in the Clip's own picture shape, whatever it is, for 1 Token; no crop or second shape. Vertical from a 16:9 Clip by cropping, and its cost, stay open for later. Earlier text: Format is Landscape (16:9) or Vertical (9:16). Pricing from 27 Nov: Landscape costs 1 Token; adding Vertical costs 1 more. Jim, 29 Nov: more work to Export more than one aspect ratio. Most common case is filmed in 16:9, Export 9:16 for short-form by cropping. He did not lock the Token cost of that case, of Vertical alone, or of both together. Do not invent it.

**OPEN 4.** Part-closed 29 Nov 11:30 PM ET. One Export can cover one or more Traicers. Still open: how many Tokens the Cashier collects when that one Export covers more than one Traicer. Do not invent 1 Token for the Export, or 1 Token per Traicer.

**OPEN 5.** Closed 29 Nov 11:30 PM ET. Another iteration, Exported as another Traicer, collects another Token. Preview in the app does not. Another copy of a Traicer already Exported, unchanged, does not.

**OPEN 6.** Still open. Jim did not lock 1 or 2. See OPEN 3.

**OPEN 7.** Proposed copy, not locked. Jim, 29 Nov: give it a go; he will adjust once he sees it in situ. See FLOWS.md Proposed Customer messages. Domain result stays: Export does not happen, and no Token is collected.

**OPEN 8.** Proposed copy, not locked. See FLOWS.md Proposed Customer messages. Domain result stays: Export does not happen, and no Token is collected.

**OPEN 9.** Proposed message, not locked. See FLOWS.md Proposed Customer messages. Still open: what becomes of the Clip that failed. Other Clips in the Batch are not stopped.

**OPEN 10.** Closed 29 Nov 11:30 PM ET. Picking a Style is optional. There is a default Style. What the default looks like is not specified and is not invented here.

**OPEN 11.** Still open. Jim suggested Vault and asked for options. Options that do not invent a new name: (1) no extra place, because the work and the Traicer already belong with the Clip; (2) Vault, Jim's word. Library stays off.

**OPEN 12.** Closed 29 Nov 11:38 PM ET. The naming convention holds. Spelling is now `...TrAIcer vN.mp4`. N goes up on each iteration. Do not quietly change that spelling.

**OPEN 13.** Proposed copy, not locked, for E2, E3 and any other Customer message that is not E1. See FLOWS.md Customer messages. E1 is no longer under OPEN 13. E1 was locked 30 Nov 8:35 AM ET to the approved screen A copy. See FLOWS.md Test E1.

Already open from 27 Nov, and not decided by Stories 3 and 4: whether unused Plan Tokens carry over; Skill Users and Tokens; what the referral pack contains. Those questions stay open and are not restated as new work here.

## PM additions, 30 Nov 2:18 PM ET
- Metadata (of a Clip): frame rate, frame count, duration, picture size (width, height). Importer's check: the file is a video the app can play or make a playback copy of.
- Shot Shape: withdrawn 30 Nov 2:22 PM ET (Jim). Not in the model.


## PM rulings, 30 Nov 2:50 PM ET (items 37-39)

37. Landing Moment is sent to the Flight Modeller as a frame number; U9, U10, ENTITY section 4, section 7 and invariant 6 are reworded to match ruling 28/29. U10 now tests that the Flight Fit ends at Landing Location on the Landing Moment frame.
38. Export keeps the Clip's own picture shape, whatever it is, for 1 Token. No cropping or second shape in the single-Clip build.
39. Example Token balance: starts at 10 Tokens each time the page loads (no accounts yet). Each Export takes 1 Token off and the new balance shows straight away. The balance is shown wherever the Designer's Export frame puts it. At 0, Export is not available and the OPEN 8 line shows. Tests may start the balance at 0 to check that case. Buying Tokens is not built.
Architect defaults confirmed: the Clip goes to the Flight Modeller as a reference, not a copy; Hang Time may be sent but is not used for the end frame. Hang Time rounding is display only: the unrounded value is kept and only the shown number is rounded.

47. (Jim, 30 Nov 2:59 PM ET) Platform: TrAIcer is a desktop or laptop web browser application only, for now. Mobile, if it comes, is a native app or a separate later build; not in scope. The HEVC gap in item 46 therefore only concerns desktop browsers on Windows/Linux.

## PM rulings, 4 December 2026, America/New_York — single-Traicer flow v2

These rulings fold the flow Jim asked for after testing the live app (PR #23, `9c4ecfe`) against ShotTracerPro on the same Clip. They govern the single-Clip build. They do not start the Batch case.

48. Initial Ball Position and Impact Timing stay as separate entities, recorded on the Clip. They are captured in one Customer activity: **marks the Ball at Impact**. There is no separate "mark the ball" step. The Customer goes to the first frame where the ball has been struck and clicks the ball. That one click is the position and the frame.

49. Add the Customer activity **corrects Tracked Ball Position**. A Tracked Ball Position may be found by tracking or set or corrected by the Customer. At least three positions, tracked or clicked, are required before the Customer can leave the Follow the ball step.

50. Landing Moment is removed. Hang Time is a Customer input (0.1 s to 10 s, in 0.1 s steps). The Flight Fit ends at Landing Location on the frame Hang Time after Impact Timing. This continues the practice already in the live PR #23 build Jim tested, and it supersedes the 29 Nov 11:38 PM ET and 30 Nov (Jim 2:09 / 2:18, PM item 37) locks that kept Landing Moment as a mark and derived Hang Time from it. Formal re-lock by Jim is still needed on that entity-model change.

51. Flight Fit stays the term. There is no Trajectory entity. Leftover "Do not add trajectory" and "best-fit only" wording is withdrawn so it cannot be read as forbidding the PR #23 physics Flight Fit (gravity, drag and spin lift, fitted to the track, then joined to Landing Location at Hang Time).

52. The single-Clip Customer flow, after the Importer has shown the Clip, is five explicit steps: Ball at impact; Follow the ball; Landing; Watch; Export. Each step has one instruction and one primary button that commits it. A committed step shows a check mark and may be opened again to redo. This replaces the earlier free-form Marks panel, and it replaces the "four marks in any order, not a wizard" display rule for this build. The Thumbnail column, the timeline, and Tokens in the top right stay.

53. On Watch, the Traice plays from Impact Timing, drawing in time with the ball, with its tip on the ball while the ball is tracked, and it holds after landing until the Clip ends. Play and Pause work from any position. Play at the end of the Clip restarts from Impact Timing. The default Style is a warm gradient, a perspective taper, a soft glow, and no markers (the essence of the ShotTracerPro line Jim judged right). v1 still ships one default Style, with no Style pick required (OPEN 10 and ruling 26, look updated).

54. Export remains one Token for a new or changed Traicer in the Clip's own picture shape (item 38). Taking another copy of an unchanged already-Exported Traicer stays free (C2). The Export control shows progress as a percentage, then the save. The Exported Traicer draws the same animated Traice.

## Jim's ruling, 4 December 2026, 8:24 AM ET, America/New_York

61. After the Customer marks the Ball at Impact (position and frame) and clicks the Landing Location, the Flight Modeller tracks the ball automatically. There is no required Follow the ball step.

62. Hang Time is a Flight Modeller estimate from the track and the landing spot. It is shown on Watch, pre-filled. The Customer may adjust it in 0.1 s steps (0.1 s to 10 s). A change refits the Traice. This supersedes the earlier 4 Dec fold-in that made Hang Time a required Customer input on the Landing step.

63. The single-Clip steps, after the Importer has shown the Clip, are four: Ball at impact; Landing; Watch; Export. This supersedes the five-step header that included Follow the ball.

64. Customer ball clicks with auto-step are only a fallback: when fewer than three positions are tracked, or when the Customer chooses Fix the ball track.
