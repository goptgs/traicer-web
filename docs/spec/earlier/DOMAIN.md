# TrAIcer: DOMAIN.md (v1 draft)

**Publisher:** PTGS LLC · **Site:** traicer.golf · **Brand:** Shot TrAIcer (short handle: TrAIcer)
**Written by:** TrAIcer Product Manager, for Jim Banister · **Date:** 28 November 2026 · **Status:** draft for Jim's review
**Companion picture:** Miro board, frame "TrAIcer Domain Story v1 (DDD)"

This document is business language only. It says what TrAIcer must do for a person, what the words mean, which rules can never be broken and what can go wrong. It says nothing about how anything is built. All earlier code is being destroyed; nothing here depends on it.

**How to read the tags.**
- **[Jim]** means Jim decided it. The source is given where known.
- **[Rec 1]** and **[Rec 2]** mean it comes from Jim's two test recordings of 28 November (morning: 33 notes; afternoon: the two-clocks finding). Exact timecodes are not yet captured and are marked "timecode to add" until the recordings are re-watched.
- **[Proposed]** means the PM proposes it and Jim has not decided it. Every proposal that needs Jim is also in section 11, Open Questions.

---

## 1. Core idea and value proposition

TrAIcer turns a golfer's own footage of a shot into a shareable video with the ball's flight traced on it, quickly, simply and reliably. The user is the golfer, or whoever works on the golfer's behalf: a coach, a parent, a creator or media. The behaviour change that counts as value is that the user goes from raw footage to a traced shot they are happy to share in minutes, and comes back to do it again for the next shot. TrAIcer earns trust because the flight looks physically right to a golfer's eye, not hand-drawn. Two products share one tracing capability: a paid web app, and an AI Skill for AI assistants (Claude first, then Grok and ChatGPT) that Jim improves monthly.

---

## 2. Core capabilities

What TrAIcer must be able to do for the user. Everything else in this document follows from this list, in this order.

| # | Capability | Value it gives the user |
|---|---|---|
| 1 | **Bring in footage** | Start with the footage you already have, as many shots at once as you like, with nothing to set up first. |
| 2 | **Locate the ball** | The trace starts exactly where the ball was, found automatically or by marking near it. |
| 3 | **Mark impact** | Pins the flight to the true moment of the strike, in the footage's real time, so hang time can be trusted. |
| 4 | **Mark landing** | Tells TrAIcer where and when the ball came down, so the trace ends where you saw it end. |
| 5 | **Model the flight** | A believable, physically sound ball flight from a handful of marks, with no launch-monitor data needed. |
| 6 | **Shape the flight** (optional) | Lets you correct the first draft to match what you saw, only if you want to, and only after you have seen a first result. |
| 7 | **Produce the traced video** | See your own shot with its trace on it quickly. The first look is free. |
| 8 | **Style the trace** | Make it look like yours: colour, fade and zoom. |
| 9 | **Export and share** | Take away one video per shot, in landscape and/or vertical for social media, ready to share. |
| 10 | **Keep work safe and organised** | Work on many shots in one sitting; each shot keeps its own progress; a mistaken delete can be undone. |
| 11 | **Pay only for what you take away** | Free to try; credits are spent only when you take a finished video away. [Jim: pricing; exact moment of spend is Open Question 3] |
| 12 | **Do it from an AI assistant** | The same marking and tracing, run from your own AI assistant on your own computer, a folder of shots at a time. |
| 13 | **Invite a friend** | You and your friend both get a free pack when the friend makes their first export. [Jim: funnel definitions, 27 Nov] |

Capabilities 1 to 9 are the main journey. Capabilities 10 and 11 hold the journey together and make it a business. Capability 12 is the second product. Capability 13 is growth.

---

## 3. Ubiquitous Language

**One term per concept.** Use these words in every spec, wireframe, message on screen, test and conversation. If a different word turns up, it is wrong. Stop and fix it.

Status column: **Locked** = decided by Jim. **Proposed** = PM proposal, Jim to confirm.

### 3.1 People and products

| Term | Definition | Not to be confused with / banned synonyms | Status |
|---|---|---|---|
| **TrAIcer** | The brand and both products. Full name Shot TrAIcer. | "Tracer", "ShotTracer" (ShotTracerPro is a competitor) | Locked (Jim, 26 Nov) |
| **Web App** | The paid, web-based product (capabilities 1 to 11, 13). | "Site", "editor" used as a product name | Locked |
| **AI Skill** (short: **Skill**) | The downloadable subscription product that adds TrAIcer to an AI Assistant. Waitlist first. | "Plugin", "extension", "bot" | Locked |
| **AI Assistant** | The assistant the Skill runs inside: Claude Code first, Claude for Mac later, then Grok and ChatGPT. | "Agent", "chatbot" | Proposed |
| **User** | Anyone who operates TrAIcer: the Golfer or someone working on the Golfer's behalf. | "Customer", "client", "member", "player", "account holder" | Locked (Jim, 27 Nov: user-first) |
| **Golfer** | The person who hit the Shot. The default actor in stories. | "Player" | Locked |
| **Coach**, **Parent**, **Creator**, **Media** | Roles of a User working on a Golfer's behalf. A Golfer can also be their own Coach or Creator. | "Pro", "influencer" | Locked (Jim, 27 Nov) |
| **Visitor** | A User who has not signed up. | "Guest", "anonymous user" | Proposed |
| **Skill User** | A User who works through an AI Assistant with the Skill. | "Power user" (use only as a priority label) | Proposed |
| **Audience** | The people a User shares a Traced Video with. | "Followers", "viewers" | Proposed |
| **Account** | A User's registration. A User signs up at Export. | "Profile", "login" | Locked (sign-up at export, Jim 26 Nov) |

### 3.2 Footage

| Term | Definition | Not to be confused with / banned synonyms | Status |
|---|---|---|---|
| **Clip** | One piece of footage the User brings in. The only word for the footage as a thing in the Library. | "Video", "file", "upload", "recording", "movie", "swing" | Proposed |
| **Shot** | One golf stroke and the ball's flight that follows it, as seen in a Clip. This is the thing the User works on, and the thing a Traced Video is made for. A Clip is treated as holding one Shot. | "Swing" (the body movement), "hit", "stroke", "clip" | Proposed. The one-Shot-per-Clip treatment follows Jim's rule that a batch means many one-Shot clips (27 Nov). |
| **Batch** | Several Clips brought in and worked on together in one sitting. | "Folder" (use only for the Skill, where Clips come from a folder), "project" | Locked (Jim, 27 Nov) |
| **Library** | The User's collection of Clips, their Shots and their Traced Videos. | "Project", "workspace", "gallery" | Proposed (persistence is Open Question 7) |
| **Thumbnail** | The small picture that identifies a Clip in the Library. | "Preview" (reserved for a Render the User watches) | Proposed |
| **Picture** | The visible image of the Clip at one Capture Frame. A Mark is made on the Picture. A mark made outside it is "off the Picture". | "Screen", "window", "canvas" | Proposed |
| **Capture Time** | Time as it really passed when the Shot was filmed. **Every Moment is measured in Capture Time and nowhere else.** | "Playback time", "video time", "timestamp", "current time" | Proposed. Rule from [Rec 2]. |
| **Playback Time** | Time on the stretched timeline of a slow-motion Clip. It is never used for any Moment, any Hang Time or any rule. | "Capture Time" | Proposed |
| **Capture Frame** | One recorded still of the Clip. One step of the arrow key moves one Capture Frame; with Shift, ten. | "Frame" on its own, "playback frame" | Locked (Jim, 28 Nov: one native frame; Shift moves 10) |
| **Capture Frame Rate** | How many Capture Frames were recorded per second of Capture Time. Jim's DJI Action 5 Clips are 119.88 per second at 4K. | "FPS" of the playback | Locked (fact, Jim's footage) |
| **Slow-Motion Clip** | A Clip whose Playback Time is stretched compared with its Capture Time. Jim's DJI Clips play back at about 30 per second. | "Normal clip" | Locked (fact, [Rec 2]) |
| **Down the Line** | A camera view from behind the Golfer, looking along the target line. | "DTL" in user-facing words | Proposed |
| **Face On** | A camera view from in front of or beside the Golfer, square to the target line. | "Front", "side" | Proposed |
| **Handedness** | Whether the Golfer is a **righty** or a **lefty**. All shape words below are for a righty; a lefty is the mirror. | "Left-handed" as a shot description | Proposed |

### 3.3 Marking

| Term | Definition | Not to be confused with / banned synonyms | Status |
|---|---|---|---|
| **Mark** (noun and verb) | Something the User tells TrAIcer about a Shot: a Ball Spot, an Impact Moment, a Landing Moment or a Landing Spot. | "Tap", "click", "pin", "point", "set" (input devices and gestures are not domain words) | Proposed |
| **Locate** | To find the Ball Spot, either automatically or by the User marking near the ball. | "Find ball" as a step name in specs | Proposed |
| **Ball Spot** | Where the ball sits on the Picture before it is struck. The Trace starts here. | "Ball position" (ambiguous: can mean the ball in flight), "start point", "ball marker" | Locked (Jim: ball/start point). Name is Proposed. |
| **Impact Moment** | The instant the club strikes the ball, in Capture Time. | "Strike", "hit", "contact", "impact time" | Proposed |
| **Landing Moment** | The instant the ball first lands, in Capture Time. | "Landing time", "touchdown" | Proposed |
| **Landing Spot** | Where the ball lands on the Picture, at the Landing Moment. It sets where the Trace ends. | "Landing point", "landing", "end point" | Proposed |
| **Hang Time** | Seconds the ball is in the air: **Landing Moment minus Impact Moment**. Always visible. Moves in 0.1 s steps when the User sets it directly, and never exceeds 10 s. | "Flight time", "air time", "carry" (carry is a **distance**) | Locked (Jim, 27 and 28 Nov) |
| **Step** | One stage of the work on a Shot: **Ball, Impact, Landing, Render**, with **Shape** as an optional fifth. | "Stage", "phase", "tab" | Locked (v0.5 and v0.6 frames) |
| **Active Step** | The one Step a Shot is on now. There is exactly one per Shot, and it is always obvious. | "Current tab" | Locked (Jim, 28 Nov) |
| **Shot Status** | Where a Shot stands: **Not started, In progress, Rendering, Done, Error**. | "State" (reserved for lifecycle in this document), "progress bar" | Proposed (words from the Designer's v0.6 frame) |

### 3.4 Flight modelling

| Term | Definition | Not to be confused with / banned synonyms | Status |
|---|---|---|---|
| **Flight Fit** | TrAIcer's model of the ball's flight for one Shot, made from its Marks using physics. It uses no spin, no launch and no wind inference. It is either a **Draft Flight** (made automatically) or a **Shaped Flight** (after the User shapes it). | "Trajectory", "curve", "arc", "path", "line", "fit" on its own | Proposed. Replaces Jim's loose "trajectory/curve/line". |
| **Draft Flight** | The first Flight Fit, made automatically when the last required Mark is set. | "Draft trace" | Locked in idea (Jim, 27 Nov: first best-fit draft). Name Proposed. |
| **Apex** | The highest point of the Flight Fit. | "Peak", "top" | Locked in idea. Name Proposed. |
| **Apex Handle**, **End Handle** | The two optional grips a User moves to change a Flight Fit's high point and end. | "Spline handles", "control points" | Proposed |
| **Shaping** | Optional: the User moves the Apex Handle and/or End Handle, then asks TrAIcer to refit the flight (**Reshape**). Comes after the first Render. | "Shape" for the act, "Update curve" | Locked in idea (Jim, 27 Nov). Name **Reshape** is Proposed. |
| **Shot Shape** | The golf meaning: how the ball curves in the air. For a righty: **hook** = right to left, strongly; **slice** = left to right, strongly; **fade** or **cut** = a gentle left-to-right curve; **draw** = a gentle right-to-left curve. TrAIcer **does not take Shot Shape as an input** in this version. | "Shape" as the name of an editing step | Locked (Jim: the 9-box picker was removed; no spin or launch inference) |
| **Course-Locked** | The Trace is anchored to the scene, not to the camera, so it stays put on the ground if the camera moves or zooms. | "Camera-locked" | Locked (Jim, 26 Nov: course geometry, not camera) |

### 3.5 Producing the traced video

| Term | Definition | Not to be confused with / banned synonyms | Status |
|---|---|---|---|
| **Trace** | The coloured line drawn over the Shot showing the Flight Fit. | "Tracer", "overlay" (that describes layering, not meaning), "line" | Locked (Jim) |
| **Trace Style** | The User's choices for how the Trace looks: **colour** (a short style-guide palette plus any custom colour) and **fade**. | "Theme" | Locked (Jim, 26 and 27 Nov) |
| **Zoom** | The automatic zoom-in to the address framing at the start and the ease-out after the Trace fades. Adjustable. | "Crop" (reserved for the Vertical Format) | Locked (Jim, 26 Nov: fade and zoom adjustable) |
| **Format** | **Landscape** (16:9) or **Vertical** (9:16). In Vertical, the framing follows the ball. | "Aspect ratio", "orientation", "reel" | Locked (Jim, 27 Nov) |
| **Render** (verb and noun) | To produce a Traced Video the User can watch inside TrAIcer. Free and repeatable. | "Export", "output", "generate", "process" | Proposed split (see Open Question 3) |
| **Traced Video** | The finished video of one Shot with its Trace over the untouched original. One per Shot per Format. | "Output", "result", "final", "render" (as a noun for the finished item), "tracer clip" | Proposed |
| **Version** | The number that goes up each time a Shot is rendered again (v1, v2, ...). | "Revision" | Locked in idea (Jim, 11 Nov naming rule "TRACERvN"); carrying it over is Open Question 15 |
| **Export** (verb and noun) | To take a Traced Video away from TrAIcer as a file in one or both Formats. Requires an Account. Spends Credits. | "Download" (only for taking a copy again, see re-download), "save", "render" | Locked in idea (Jim, pricing). Exact moment of spend is Open Question 3. |
| **Re-download** | Taking a copy of something already exported. Always free. | "Export again" | Locked (Jim, pricing) |
| **Share** | The User passing a Traced Video to others. **Today TrAIcer does not do this; it happens outside TrAIcer.** | "Publish", "post" | Open Question 1 |

### 3.6 Money and growth

| Term | Definition | Not to be confused with / banned synonyms | Status |
|---|---|---|---|
| **Credit** | The unit spent at Export. | "Token", "point", "traicer" (see Open Question 10) | Locked (Jim, 27 Nov) |
| **Plan** | **Free** (5 Credits a month), **Pro** ($4.99 a month or $29 a year, 300 Credits a month), **Studio** ($6.99 a month or $49 a year, 600 Credits a month). | "Tier", "subscription" (use for the Skill only if Jim confirms) | Locked (Jim, 27 Nov) |
| **Plan Credit** | A Credit that comes with a Plan and resets each month. Spent first. | "Monthly credit" | Locked in idea |
| **Top-Up Pack** | A one-off purchase of Credits: 25 for $2.49, 100 for $4.99, 300 for $9.99. | "Bundle", "refill" | Locked (Jim, 27 Nov) |
| **Top-Up Credit** | A Credit from a Top-Up Pack. Never expires. Needs an Account to buy; Free-plan Users can buy. | "Bonus credit" | Locked |
| **Credit Wallet** | A User's balance of Plan Credits and Top-Up Credits. | "Balance" on its own, "account" | Proposed |
| **Sign-up** | A Visitor creating an Account. The moment is Export. Saving a colour preference is also an opportunity. | "Registration", "join" | Locked (Jim) |
| **Invite** | A User asking a friend to try TrAIcer. Its stages are sent, accepted, and friend's first Export, which earns a free pack for both. | "Referral" for the act (use it for the programme) | Locked (Jim, funnel) |
| **Skill Waitlist** | Early-access list for the Skill, recording which AI Assistant, Mac or PC, and willingness to pay. | "Beta list" | Locked (Jim, 26 Nov) |
| **Skill Update** | Jim's monthly improvement released to Skill Users. | "Patch", "version" (taken by Version above) | Locked (Jim, 26 Nov) |

### 3.7 Words we retire

| Retired word | Say instead |
|---|---|
| video (the input) | Clip |
| video (the finished product) | Traced Video |
| swing | Shot (the result) or leave out (the body movement is not modelled) |
| file | Clip, Traced Video or Export, depending on meaning |
| tap, click | Mark (the act), or "the User chooses" |
| strike | Impact Moment |
| flight time, air time | Hang Time |
| carry (for time) | Hang Time (carry is a distance) |
| trajectory, curve, line, arc | Flight Fit (the model) or Trace (what is drawn) |
| output, result | Traced Video |
| project | Library (what is kept) or Batch (what is worked on together) |

---

## 4. Actors and roles

> **Modelling stance (Jim, locked 2026-11-28).** In our Domain Storytelling, TrAIcer is modelled as a team of humans, as if it were 1950 and computers did not exist. Each internal **Actor** is named for the job it does for customers (e.g. Importer, Ball Finder; names not yet decided). Customers (golfer, coach, parent, creator, media) appear only as the actor who starts a story and receives its result; they do not segment the domain. **Groups** of job-doing actors and their activities are our bounded-context candidates. The building blocks are Actor, Work Object, Activity, Sequence Number, Annotation and Group. The customer roles listed below are *customer actors*; the job-doing actors are still to be found in the pure stories.


| Actor | Who they are | What they want | Notes |
|---|---|---|---|
| **Golfer** | The person who hit the Shot. | A traced Shot they are proud to share, with the least effort. | Priority 1 (Jim, 26 Nov: amateur golfer first). Default actor in the stories. |
| **Coach** | Works for a Golfer, often with many Shots. | A clear traced Shot to review with the Golfer; speed over many Clips. | Last in Jim's priority order (26 Nov). |
| **Parent** | Films and traces for a young Golfer. | Easy, reliable, nothing technical. | Role named by Jim, 27 Nov. |
| **Creator** | Makes content from Shots, often Vertical. | Many finished Traced Videos in the right Format for social media. | Role named by Jim, 27 Nov. |
| **Media** | Produces footage for broadcast, publication or coverage. | Reliable, accurate Traced Videos. | Role named by Jim, 27 Nov. |
| **Visitor** | Anyone before sign-up. | To see a result before committing. | Jim accepted the cost of free renders before sign-up (26 Nov). |
| **Skill User** | A User working through an AI Assistant. | Batch a folder of Clips with quick marking. | Priority 2 (Jim, 26 Nov: AI Skill power user second). |
| **AI Assistant** | The assistant that carries the Skill. | n/a (a collaborator in the Skill story). | Claude Code first. |
| **Audience** | People who receive a shared Traced Video. | To enjoy and trust what they see. | Outside TrAIcer. Drives referral and ratings. |
| **Jim / PTGS** | Owner. Sets pricing, partner deals, and approves marketing posts and spend. | Value to Users, then to the company. | Marketing spend capped under $50 a week (Jim, 27 Nov). |
| **TrAIcer Growth** | A PTGS bot owning awareness, acquisition and referral. | Funnel results. | Not a User. |

**The "wants" column is the PM's inference** from Jim's descriptions and is open to correction.

**A note on who does the work.** Every capability in section 2 is performed by a User and carried out by TrAIcer. Where this document says "TrAIcer does X", it means the product does X without the User needing to act.

---

## 5. Bounded contexts

Each context is a business area with its own language. Where a word means something different between two contexts, it is called out.

### 5.1 The seven contexts

| # | Context | Purpose | Capabilities | Its language |
|---|---|---|---|---|
| A | **Capture and Marking** | Get a Clip in front of the User and gather everything the User knows about the Shot. | 1, 2, 3, 4 | Clip, Shot, Picture, Capture Time, Capture Frame, Mark, Ball Spot, Impact Moment, Landing Moment, Landing Spot, Hang Time, Step |
| B | **Flight Modelling** | Turn Marks into a believable Flight Fit. | 5, 6 | Flight Fit, Draft Flight, Shaped Flight, Apex, Apex Handle, End Handle, Reshape, Course-Locked, Shot Shape |
| C | **Trace Production** | Produce Traced Videos the User is happy with, and let the User take them away. | 7, 8, 9 | Trace, Trace Style, Zoom, Format, Render, Traced Video, Version, Export, Re-download |
| D | **Library** | Keep each Shot's work safe and let the User move between Shots without losing anything. | 10 | Library, Batch, Thumbnail, Shot Status, Active Step, Delete, Undo, Reset |
| E | **Credits and Billing** | Decide what an Export costs, keep the Credit Wallet and sell Plans and Top-Up Packs. | 11 | Credit, Plan, Plan Credit, Top-Up Pack, Top-Up Credit, Credit Wallet |
| F | **Accounts and Invitations** | Know who the User is, sign them up at the right moment and reward Invites. | 13 (and Sign-up for 11) | Visitor, Account, Sign-up, Invite |
| G | **Skill Distribution** | Offer the Skill to AI Assistant users, run its Waitlist and send monthly Skill Updates. | 12 | AI Skill, AI Assistant, Skill User, Skill Waitlist, Skill Update |

### 5.2 Words that change meaning between contexts

| Word | In context | Means |
|---|---|---|
| Shot | A (Capture and Marking) | The golf stroke the User is describing. |
| Shot | D (Library) | The unit of work whose progress is kept. |
| Shape | B (Flight Modelling) | Shot Shape: golf's meaning. Not an input. |
| Shape | A (Marking) / D | The optional **Shaping** Step. Always say Shaping for the Step. |
| Export | C | The act of producing a file for the User. |
| Export | E | The event that spends Credits. |

### 5.3 How the contexts relate

| Upstream | Downstream | Relationship | Plain meaning |
|---|---|---|---|
| A Capture and Marking | B Flight Modelling | **Customer / Supplier** | A supplies the Marks B needs. B tells A what it still requires (all four Marks and a valid Hang Time). |
| B Flight Modelling | C Trace Production | **Customer / Supplier** | B supplies the Flight Fit. C draws it. C never changes the Flight Fit. |
| A, B, C | D Library | **Shared Kernel** | They all work on the same Shot. The Shot, its Marks, its Flight Fit and its Traced Videos mean the same thing everywhere. |
| E Credits and Billing | C Trace Production | **Customer / Supplier** | C asks E for permission and payment at Export. E answers yes or no, with the plain reason. |
| F Accounts and Invitations | C and E | **Customer / Supplier** | Export needs an Account (F). Buying Top-Up Packs needs an Account (F). |
| A, B, C, D | G Skill Distribution | **Conformist** | The Skill uses the same marking, modelling and tracing, and the same words, as the Web App. It does not invent its own. [Jim, 27 Nov: same Edit UI as the web app] |
| E, F | G Skill Distribution | **Open** | Whether Skill Users spend Credits or pay separately is not decided (Open Question 9). |

---

## 6. Aggregates and entities

Each aggregate is a cluster that must always be consistent. Rules are **hard**: no screen, message or shortcut may break them.

### 6.1 Shot (the main aggregate)

**Belongs to:** Capture and Marking, Flight Modelling and Trace Production, kept by the Library.

**Key attributes**
- A source **Clip** (name, Thumbnail, duration, Capture Frame Rate, Picture size, Handedness and camera view if ever needed).
- **Marks:** Ball Spot, Impact Moment, Landing Moment, Landing Spot.
- **Hang Time** (derived: Landing Moment minus Impact Moment).
- **Flight Fit** (Draft Flight or Shaped Flight, with Apex Handle and End Handle positions once shaped).
- **Trace Style** and **Zoom** options.
- **Formats** wanted: Landscape and/or Vertical.
- **Traced Videos** made so far (one per Format per Version).
- **Active Step** and **Shot Status**.

**Lifecycle**

| Status | Meaning | Moves on when |
|---|---|---|
| Not started | Clip is in the Library; no Mark made. | The first Mark is made, or the Ball Spot is located automatically. |
| In progress | At least one Step has begun and none is rendering. The Active Step shows which. | A Render starts. |
| Rendering | A Render is running for this Shot. | It succeeds (Done) or fails (Error). |
| Done | A current Traced Video exists. | Any Mark or Flight Fit changes (back to In progress, and the Traced Video is marked out of date), or Reset. |
| Error | The last Render failed. Marks and Flight Fit are intact. | The User dismisses the notice and renders again, or Edits an earlier Step. |

**Hard rules (invariants)**

| ID | Rule | Source |
|---|---|---|
| S1 | The Landing Moment is **strictly after** the Impact Moment. | [Jim, via Rec 1: "The landing (2.64 s) has to be after the impact (2.64 s)" showed the rule was broken] |
| S2 | **Landing Moment = Impact Moment + Hang Time.** Always, to the Capture Frame. | [Jim, Rec 2: Jim expected "the simple maths"] |
| S3 | **Every Moment is measured in Capture Time, never Playback Time.** | [Rec 2: the two-clocks finding] |
| S4 | Every Moment lies inside the Clip's duration. | [Proposed] |
| S5 | A Hang Time the User sets directly moves in 0.1 s steps and never exceeds 10 s. | [Jim, 27 Nov] |
| S6 | **One Active Step per Shot.** One Shot is the active Shot in a sitting. | [Jim, 28 Nov] |
| S7 | **Each Shot keeps its own progress.** Switching Shots never loses, resets or borrows another Shot's Marks, Step or messages. | [Rec 1] |
| S8 | A Mark always belongs to the Shot it was made on, never to the Shot shown before it. | [Rec 1] |
| S9 | The Impact Moment is set on the timeline only. It reuses the Ball Spot; there is no second mark on the Picture. | [Jim, 28 Nov] |
| S10 | One press of the arrow key moves exactly one Capture Frame; with Shift, exactly ten. | [Jim, 28 Nov; Rec 2] |
| S11 | A Flight Fit exists only when the Ball Spot, Impact Moment, Landing Moment and Landing Spot are all set. The Draft Flight is made automatically the moment the last of them is set. | [Jim, 27 Nov: landing is the last mark, and it creates the physics draft] |
| S12 | The Landing Spot decides only where the Trace ends. It must **never** shorten the Hang Time or flatten the Apex. | [Jim, 27 Nov] |
| S13 | A Flight Fit uses **no inference of spin, launch or wind**. The full physics stays until Jim has tried about 50 shots. | [Jim, 27 Nov] |
| S14 | The Trace is Course-Locked. | [Jim, 26 Nov] |
| S15 | A Mark made off the Picture is ignored without any error. | [Rec 2] |
| S16 | A failed Render never changes the Marks, the Flight Fit or the Status of any other Shot. | [Rec 2; Proposed wording] |
| S17 | A Traced Video is out of date the moment any Mark, the Flight Fit, the Trace Style or the Zoom changes after it was made. The User needs to Render again. | [Proposed; the Designer assumed this for colour change] |
| S18 | Delete can be undone for 10 seconds. After that it is permanent. | [Jim, 28 Nov] |
| S19 | **Reset** clears a Shot's Marks, Flight Fit and Traced Videos. **Edit** reopens any earlier Step. | [Jim, 27 Nov] |
| S20 | The Version of a Shot goes up by one each Render. | [Proposed from Jim's naming rule] |

**Entities inside a Shot:** Clip (the footage reference), Mark (four kinds), Flight Fit, Traced Video (with Format and Version).

### 6.2 Library

| Item | Rule |
|---|---|
| Contents | Clips, their Shots, their Thumbnails and their Traced Videos. |
| L1 | Every Clip shows a Thumbnail as soon as it is added. [Rec 1] |
| L2 | A Clip is in the Library once. Adding the same Clip twice is allowed only as a deliberate second Shot of it. [Proposed] |
| L3 | Deleting a Clip deletes its Shot, with a 10-second Undo. [Jim, 28 Nov] |
| L4 | The Library shows every Shot's Shot Status at a glance. [Designer, v0.6] |
| L5 | Persistence (how long, for whom, where) is **not decided**: Open Question 7. |

### 6.3 Credit Wallet

| ID | Rule | Source |
|---|---|---|
| W1 | A Landscape Export costs **1 Credit**. Adding Vertical costs **1 more**. | [Jim, 27 Nov] |
| W2 | Trace, preview and re-download are free. | [Jim, 27 Nov] |
| W3 | Plan Credits are spent before Top-Up Credits. | [Jim, 27 Nov] |
| W4 | Plan Credits reset each month. Whether unused ones carry over is Open Question 11. | [Jim, 27 Nov; Proposed reading] |
| W5 | Top-Up Credits never expire. Buying them needs an Account. Free-plan Users can buy. | [Jim, 27 Nov] |
| W6 | The balance never goes below zero. An Export that cannot be paid for does not happen. | [Proposed] |
| W7 | A Credit is spent once per paid thing. A failed Export spends nothing. | [Proposed] |

**Plans**

| Plan | Price | Credits a month |
|---|---|---|
| Free | $0 | 5 |
| Pro | $4.99 a month or $29 a year | 300 |
| Studio | $6.99 a month or $49 a year | 600 |

**Top-Up Packs:** 25 for $2.49, 100 for $4.99, 300 for $9.99.

### 6.4 Account

| Item | Rule |
|---|---|
| Key attributes | Identity, Plan, Credit Wallet, saved Trace Style preference (colour), Invites. |
| A1 | A Visitor can Render without signing up. Sign-up is asked for at Export. [Jim, 26 Nov] |
| A2 | Saving a colour preference needs an Account, and is a sign-up opportunity. [Jim, 27 Nov] |
| A3 | Buying a Top-Up Pack needs an Account. [Jim, 27 Nov] |

### 6.5 Invite

| Stage | Meaning |
|---|---|
| Sent | A User invited a friend. |
| Accepted | The friend opened the Invite and joined. |
| Rewarded | The friend made their first Export. Both get a free pack. [Jim, 27 Nov] What the pack contains is Open Question 10. |

### 6.6 Skill Waitlist Entry and Skill Update

| Item | Rule |
|---|---|
| Waitlist Entry | Holds which AI Assistant, Mac or PC, and willingness to pay. [Jim, 26 Nov] |
| Skill Update | Released monthly by Jim. [Jim, 26 Nov] |

---

## 7. Domain events

Past tense. Each is a fact that has happened.

| Event | Context | Meaning |
|---|---|---|
| **Clip Added** | A | A Clip was brought into the Library. |
| **Thumbnail Shown** | D | The Clip's Thumbnail appeared. |
| **Ball Located** | A | The Ball Spot was found, automatically or by the User marking near the ball. |
| **Ball Not Found** | A | TrAIcer could not find the ball and needs the User to mark near it. |
| **Impact Marked** | A | The Impact Moment was set in Capture Time. |
| **Landing Marked** | A | The Landing Moment and Landing Spot were set. |
| **Hang Time Changed** | A | The Hang Time was set directly, moving the Landing Moment. |
| **Flight Fitted** | B | A Draft Flight was made. |
| **Flight Shaped** | B | The User moved a handle and the Flight Fit was refitted (Reshape). |
| **Render Started** | C | A Render began for a Shot. |
| **Trace Rendered** | C | A Traced Video the User can watch was made. |
| **Render Failed** | C | A Render did not complete. Carries a plain reason. |
| **Failure Dismissed** | C | The User closed a failure notice. |
| **Trace Style Changed** | C | Colour, fade or Zoom changed. |
| **Traced Video Went Out Of Date** | C | A change after a Render means it no longer matches the Shot. |
| **Sign-up Completed** | F | A Visitor became an Account. |
| **Export Requested** | C | The User asked to take a Traced Video away in one or both Formats. |
| **Credit Spent** | E | Credits left the Credit Wallet for an Export. |
| **Export Refused** | E | An Export could not be paid for. |
| **Traced Video Exported** | C | A Traced Video was handed to the User as a file. |
| **Traced Video Re-downloaded** | C | A copy of an earlier Export was taken. |
| **Shot Switched** | D | The User moved to another Shot. |
| **Shot Reset** | D | A Shot's Marks, Flight Fit and Traced Videos were cleared. |
| **Shot Deleted** / **Delete Undone** | D | A Shot was removed; or restored within 10 seconds. |
| **Plan Chosen** / **Plan Credits Reset** | E | A Plan was chosen; the monthly Plan Credits renewed. |
| **Top-Up Pack Bought** | E | Credits were added that never expire. |
| **Invite Sent** / **Invite Accepted** / **Invite Rewarded** | F | The three stages of an Invite. |
| **Waitlist Joined** | G | Someone joined the Skill Waitlist. |
| **Skill Update Released** | G | A monthly Skill Update was sent. |

---

## 8. Commands and policies

### 8.1 Commands (what a User or TrAIcer is asked to do)

| Command | By | Needs first | Result (event) |
|---|---|---|---|
| Add Clip | User | none | Clip Added |
| Locate Ball | TrAIcer (automatic) or User (mark near the ball) | a Clip | Ball Located, or Ball Not Found |
| Mark Impact | User | Ball Located | Impact Marked |
| Mark Landing | User | Impact Marked | Landing Marked (then Flight Fitted by policy P3) |
| Set Hang Time | User | Impact Marked | Hang Time Changed |
| Render | User | Flight Fitted | Render Started, then Trace Rendered or Render Failed |
| Reshape | User | a first Render has been seen | Flight Shaped |
| Change Trace Style | User | none | Trace Style Changed |
| Dismiss Failure | User | Render Failed | Failure Dismissed |
| Export | User | Trace Rendered and not out of date | Export Requested, then Traced Video Exported or Export Refused |
| Switch Shot | User | none | Shot Switched |
| Reset Shot / Delete Shot / Undo Delete | User | a Shot | Shot Reset / Shot Deleted / Delete Undone |
| Sign Up | Visitor | none | Sign-up Completed |
| Choose Plan / Buy Top-Up Pack | User | an Account | Plan Chosen / Top-Up Pack Bought |
| Send Invite | User | an Account | Invite Sent |
| Join Skill Waitlist | Anyone | none | Waitlist Joined |

### 8.2 Policies (whenever X, then Y)

| ID | Whenever | Then | Source |
|---|---|---|---|
| P1 | Clip Added | Show its Thumbnail at once, and try to Locate Ball automatically. | [Rec 1; Jim, 28 Nov Step 1 text] |
| P2 | Ball Located | The Active Step moves to Impact on its own. | [Jim, 28 Nov] |
| P3 | Landing Marked | Fit a Draft Flight automatically. Rendering stays a separate choice. | [Jim, 27 Nov] |
| P4 | Render Started | Show **Rendering** status immediately, where the User is looking. | [Rec 2] |
| P5 | Render Failed | Keep every Mark; show the plain reason; the User can dismiss it and retry. | [Rec 2] |
| P6 | A Mark is made off the Picture | Ignore it. Say nothing. | [Rec 2] |
| P7 | Shot Switched | Save the old Shot's progress exactly; restore the new Shot's. | [Rec 1] |
| P8 | A Mark, the Flight Fit, the Trace Style or the Zoom changes after a Render | Traced Video Went Out Of Date. | [Proposed] |
| P9 | Export Requested by a Visitor | Ask for Sign-up first, then continue. | [Jim, 26 Nov] |
| P10 | Export Requested | Check the Credit Wallet. If it cannot cover the cost, refuse with a plain reason and offer a Plan or Top-Up Pack. | [Proposed] |
| P11 | First Export by a friend who came through an Invite | Both get a free pack (Invite Rewarded). | [Jim, 27 Nov] |
| P12 | A new calendar month starts | Plan Credits reset. | [Jim, 27 Nov] |
| P13 | Each month | Skill Update Released to Skill Users. | [Jim, 26 Nov] |
| P14 | A Delete is made | Show Undo for 10 seconds, then remove for good. | [Jim, 28 Nov] |
| P15 | Any message about a failure | Use domain words only (never "tap", never "video is not on the page", never a Step that does not apply). | [Rec 1; Rec 2] |

---

## 9. Lessons from the exploratory passes

Each lesson: what happened, the rule it creates, and the evidence. Evidence keys:
- **R1** = Jim's morning recording on 28 Nov (33 notes: 10 layout notes now with the Designer, 6 groups of bugs).
- **R2** = Jim's afternoon recording on 28 Nov (the two-clocks finding and four smaller problems).
- **E27** = the engine and preview passes of 26 and 27 Nov, including the Boardman/ShotTracerPro reference, and Jim's decisions that followed.
- Timecodes (for example "R2, 05:05") are **timecode to add** once the recordings are re-watched.

| # | What happened | Rule it creates | Evidence |
|---|---|---|---|
| 1 | Thumbnails for four added Clips never appeared. | **L1:** every Clip shows a Thumbnail as soon as it is added. | R1, timecode to add |
| 2 | "The video is not on the page" and "That tap missed the picture" appeared when the ball was marked; later the same mark worked. | **S8:** a Mark belongs to the Shot it was made on. A Mark never fails because of what the previous Shot was doing. | R1, timecode to add |
| 3 | Arrow keys did not move the picture; only the on-screen buttons did. | **S10:** keys step exactly one Capture Frame; Shift ten. | R1, timecode to add |
| 4 | Clip 1 asked for Impact and Landing again after Jim came back to it. | **S7:** each Shot keeps its own progress. | R1, timecode to add |
| 5 | The Landing Moment and Impact Moment came out the same ("The landing (2.64 s) has to be after the impact (2.64 s)"). Hang Time showed 2.6 s where about 5.6 was expected. | **S1, S2:** landing is strictly after impact; Landing = Impact + Hang Time. | R1, timecode to add |
| 6 | The landing marker on the timeline did not line up with the scrubber. | Every Moment appears at its true place in Capture Time. | R1, timecode to add |
| 7 | The step text was small and faint; steps were not numbered; each step's instruction and action were far apart; "Thinking" and "Rendering" were only a small spinner. | Every Step has a number, a plain instruction, and a visible Shot Status. (Layout belongs to the Designer; this is the content rule.) | R1 layout notes; Designer v0.6 |
| 8 | The editor ran two clocks: the Clip's real recording time and a stretched playback time, and mixed them. | **S3:** all Moments are Capture Time. Playback Time is never used in a rule. | R2, timecode to add |
| 9 | Arrow keys needed several presses before the picture moved, and the picture jumped about 10 frames between frame 5 and frame 6. | **S10:** one press, one Capture Frame, no jump. | R2, timecode to add |
| 10 | Landing did not equal Impact plus Hang Time. | **S2.** | R2, timecode to add |
| 11 | Render failed with "This step does not have a tap (Impact)". | **P5, P15:** a Render needs a Flight Fit; a failure names the real missing thing in domain words. Impact is never described as a tap. | R2, timecode to add |
| 12 | Clicking outside the picture showed an error. | **S15, P6:** a Mark off the Picture is ignored without error. | R2, timecode to add |
| 13 | The "Render failed" box could not be dismissed. | **P5:** a failure notice can always be dismissed; the Shot can retry. | R2, timecode to add |
| 14 | Render gave no sign it had started. | **P4:** Rendering status shows immediately. | R2, timecode to add |
| 15 | Find ball worked on the first mark; the crosshairs were liked. | Keep: a Ball Spot is marked near the ball and TrAIcer snaps to the nearest ball. | R2, timecode to add; E27 (snap approved 27 Nov) |
| 16 | A fix passed its own check while other steps stayed broken. Jim feared regressions. | Acceptance tests cover the **whole journey** for every change, not only the Step touched. | R2 and Jim's 28 Nov feedback |
| 17 | Down the line Clips produced a stick-shaped Trace (unresolved). | A Flight Fit must look like a believable curved flight from both Down the Line and Face On views. Judged by Jim on real Shots. | E27 |
| 18 | The first physics fits looked hand-drawn until the model was reworked toward the ShotTracerPro/Boardman look. | The Flight Fit must look like accurate Newtonian physics to a golfer's eye; this is TrAIcer's main differentiator. | E27 |
| 19 | A Landing Spot given by the User flattened the arc and cut the Hang Time. | **S12:** Landing Spot decides only where the Trace ends. | E27 |
| 20 | Course cameras are often far from the player, so the ball is small in the Picture. | Marking needs a magnifier on mark steps, and a mark a few pixels off must still succeed. | E27 (Jim approved 27 Nov) |
| 21 | Jim approved a check that fails fast when the ball is not found, with a plain "tap closer to the ball" style message. | When the ball cannot be found, say so early, in domain words ("mark closer to the ball"). | E27 (Jim approved 27 Nov) |
| 22 | After the Landing mark there was a wait of about 43 seconds for the draft, plus about 16 seconds to render. | Time to the first Traced Video is a **value measure**, not a detail. Its target is Open Question 2. | E27, preview pass 28 Nov |
| 23 | Find Ball still needed a mark; automatic finding was not real yet. | Capability 2 promises automatic finding; the User marking near the ball is the fast path, not the only one. | E27 |
| 24 | Jim: "We have to isolate steps." Fixing everything at once caused sliding. | Specs are written and accepted one Step at a time, in journey order. | Jim, 28 Nov |

---

## 10. Edge cases and unhappy paths

Every row says what must be true. All are **[Proposed]** unless a source is given, and each is open to Jim's correction. Wording on screen is for the Designer; the rule is the PM's.

### 10.1 Marking

| # | Situation | Rule |
|---|---|---|
| 1 | The User marks off the Picture. | Ignored; no error; nothing changes. (S15, P6) |
| 2 | The User marks a few pixels from the ball. | It still succeeds; TrAIcer snaps to the nearest ball. [Jim, 27 Nov] |
| 3 | The ball cannot be found, and no mark is made near it. | Ball Not Found. The Active Step stays on Ball and says so in plain words. Nothing is lost. |
| 4 | A Clip with **no visible ball** at all. | The Shot stays Not started with a plain reason. No Flight Fit is made. The User can delete the Clip. |
| 5 | More than one ball in the Picture. | TrAIcer takes the one nearest the User's mark. If the User did not mark, it asks them to. [Proposed; see Appendix A] |
| 6 | The User sets Impact on the same Capture Frame as Landing. | Refused: the Landing Moment must be strictly after the Impact Moment. (S1) |
| 7 | The User sets Landing before the Impact Moment. | Refused with the same reason. |
| 8 | The User moves the Impact Moment after Landing is set. | Hang Time is kept, so the Landing Moment moves with it (S2), unless that pushes it past the end of the Clip, in which case the change is refused. Whether Hang Time or Landing Moment should win is Open Question 8. |
| 9 | The User sets a Hang Time longer than 10 s. | Capped at 10 s. (S5) |
| 10 | The User sets a Landing Moment beyond the end of the Clip. | Refused. (S4) |
| 11 | The User makes a Mark again. | The new Mark replaces the old; the old is not kept. A new Flight Fit follows for Landing. (Designer v0.6 question 1, Jim's answer pending) |
| 12 | The User goes **Back** to an earlier Step. | Marks stay. Steps after it are reopened but their Marks are kept until changed. Any change makes a Traced Video out of date (S17). (Edit reopens any earlier Step, S19) |

### 10.2 Footage

| # | Situation | Rule |
|---|---|---|
| 13 | **Slow-motion clock:** the Clip is a Slow-Motion Clip. | Every Moment, every arrow-key step and every Hang Time use Capture Time. A Clip filmed at 119.88 per second moves 1/119.88 s per step. Playback Time is never shown as a Moment. (S3, S10) |
| 14 | A Clip at a normal speed. | Same rule; Capture Time equals Playback Time. |
| 15 | A **very short** Clip (shorter than any Hang Time the User sets). | The Landing Moment cannot be set past its end. If the Shot's landing is not in the Clip, the User is told in plain words and the Shot cannot be rendered. (S4) |
| 16 | A **very long** Clip. | Limits are not decided: Open Question 13. Until then no promise is made. |
| 17 | A very large Clip (Jim's raw Clips are over 100 MB). | The Shot must still be usable once added. Limits are Open Question 13. |
| 18 | **More than one Shot in a Clip.** | Not in the language yet. A Clip is treated as holding one Shot [Jim, 27 Nov: a batch means many one-Shot clips]. We deal with it in context only if it comes up naturally. |
| 19 | **Down the Line vs Face On.** | Both must give a believable Flight Fit. Down the Line currently gives a stick-shaped Trace (lesson 17). Not accepted until Jim judges it on real Shots. |
| 20 | **Lefty vs righty.** | The shot words hook, slice, fade, cut and draw are for a righty; a lefty is the mirror. Whether TrAIcer ever needs the Handedness is Open Question 12. |
| 21 | The camera moves or zooms during the Shot. | The Trace is Course-Locked and stays on the ground. (S14) |
| 22 | The Clip is damaged, empty or not a Clip TrAIcer understands. | Not added to the Library; a plain reason is given. Other Clips in the same Batch are unaffected. |

### 10.3 Adding, connection and loss

| # | Situation | Rule |
|---|---|---|
| 23 | A **failed add** of one Clip in a Batch. | The other Clips are added. The failed one is named, with a plain reason and a way to retry. |
| 24 | **Connection is lost** while adding. | The Clips already added are kept. The one in progress is retried when connection returns, or shown as failed. No duplicate. |
| 25 | **Connection is lost** while rendering. | The Shot shows an Error with a plain reason; Marks and Flight Fit are intact; Render can be tried again. (S16) |
| 26 | **Connection is lost** while marking. | Marks already made are kept. Marks cannot be lost by losing connection. |
| 27 | **Refresh, or Back, mid-edit.** | The User's work on every Shot is kept. Leaving the editor mid-work asks first ("Leave the editor? Your work is saved on this device"), only when there is work in progress. [Designer v0.6] How long and where it is kept: Open Question 7. |
| 28 | The User closes the app mid-Render. | The Render carries on if it can; the Shot shows Rendering or Done when they return; if it cannot, it shows Error. [Proposed] |

### 10.4 Rendering and Exporting

| # | Situation | Rule |
|---|---|---|
| 29 | **Switching Shots mid-Render.** | The first Shot keeps Rendering. The User can work on another Shot. Each Shot keeps its own Status. (S7) |
| 30 | **A failed Render.** | Render Failed. Marks and Flight Fit are intact. The failure notice can be dismissed. Retry is offered. (P5) |
| 31 | A Render the User never started shows Rendering. | Must not happen. Rendering is only ever shown after Render Started. (P4) |
| 32 | The User changes colour after rendering. | The Traced Video is out of date until rendered again. [Proposed; Designer v0.6 question 4] |
| 33 | **Zero Credits.** | An Export is refused with a plain reason and the choices: choose a Plan, buy a Top-Up Pack, or wait for the monthly reset. Nothing is spent. Rendering and watching stay free. (W2, W6) |
| 34 | Not enough Credits for both Formats. | The User can Export Landscape alone (1 Credit) if they have it. Nothing is spent for what is refused. |
| 35 | A Visitor tries to Export. | Sign-up is asked first, then Export continues. (P9) |
| 36 | An Export fails after Credits are spent. | The Credits are returned, or never taken. (W7) |
| 37 | The User exports the same Traced Video again unchanged. | That is a Re-download: free. (W2) Re-export after changes: Open Question 4. |
| 38 | A Skill User runs out of Credits. | Open Question 9. |

### 10.5 Library, plans and accounts

| # | Situation | Rule |
|---|---|---|
| 39 | **Delete** a Shot by mistake. | Undo for 10 seconds. After that, permanent. (S18) |
| 40 | **Reset** a Shot. | Marks, Flight Fit and Traced Videos cleared after a clear warning. Exports already taken remain with the User. |
| 41 | The Clip is deleted while it is Rendering. | The Render is cancelled; no Credit is spent. |
| 42 | Two Shots in a Batch have the same Clip name. | Both kept; each is told apart by its Thumbnail and its place in the Library. |
| 43 | A Free-plan User wants a Top-Up Pack. | Allowed. (W5) |
| 44 | Plan Credits remain at month end. | Reset per W4; carry-over is Open Question 11. |
| 45 | An Invite is accepted but the friend never exports. | No reward is given. (P11) |

---

## 11. Open Questions for Jim

Numbered, one question each, most foundational first. Until Jim answers, the PM will not write acceptance tests that depend on the question.

1. The value you want is a shareable traced Shot. Does "shared" mean TrAIcer gives you a link or page to send, or only the exported video that you then share yourself elsewhere?
2. What is the longest wait you will accept between the Landing Mark and seeing your first Traced Video? Today it is about 43 seconds for the draft plus about 16 seconds to render.
3. Pricing says trace, preview and re-download are free and an export costs a Credit. Is a Credit spent only when the User **exports**, with Render always free?
4. If the User changes a Mark, the Flight Fit or the Trace Style after exporting and then exports again, does that cost another Credit?
5. When a User exports Vertical alone, does it cost 1 Credit or 2?
6. Before sign-up, can a Visitor Render any number of Shots, or is there a limit?
7. Does the Library persist between visits? If yes: for how long, on whose device or account, and does a Visitor get it too?
8. Which is the User's input and which is worked out: the Landing Moment or the Hang Time? If the User changes the Hang Time after marking Landing, does the Landing Moment move, and does the Landing Spot stay where it is?
9. Do Skill Users spend Credits from the same Credit Wallet, or pay for the Skill separately? (Your earlier sketch of about $75, or an up-front fee plus about $5 a month, was replaced by "waitlist first".)
10. You wrote that the referral reward is "a free pack of traicers". Is that a pack of Credits, and how many?
11. At the monthly reset, do unused Plan Credits disappear, or carry over?
12. Does TrAIcer ever need the User to say whether they are a righty or lefty, or whether the camera is Down the Line or Face On? Or is it always automatic?
13. What are the limits on Clip length, Clip size and number of Clips in a Batch? (Your raw Clips are over 100 MB at 4K.)
14. How will you judge a Flight Fit as good enough, especially Down the Line, and on how many of your roughly 50 test Shots must it look right?
15. Should a Traced Video keep your naming rule ("[Course/Event] Hole # Shot # TRACERvN")? Or does TrAIcer name it?
16. Should a Free-plan Traced Video carry a TrAIcer mark?

---

## Appendix A. Parked, not in the language yet

These came up. They are **not** in the glossary, aggregates or tests until Jim decides.

- **More than one Shot in a Clip.** Treated as one Shot per Clip. To be answered in context only if it arises.
- **"Find my shots and round-trip to my editor"** (Jim, 27 Nov): detect strikes in raw footage or a finished Premiere, Resolve, Final Cut Pro or CapCut edit, trace them automatically, and send transparent overlays back to the source timecode. Scheduled after the new Edit Page and the Skill private test.
- **Coaching talk in the Skill.** The Skill keeps "simple talk for now rather than coaching" (Jim, 27 Nov).
- **Course-locked tracers' extra cost** and **free renders before sign-up** are accepted marketing costs (about 1¢ per tracer and about $40 per 1,000 prospects: Jim, 26 Nov). They are business costs, not domain rules.
