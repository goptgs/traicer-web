# Story 1: Customer gets a traced shot (coarse, to-be, pure) — draft for Jim, job names proposed

**Board:** [Story 1: Golfer gets a traced shot (coarse, to-be, pure)](https://miro.com/app/board/uXjVEJMNAWk=/?moveToWidget=3458764691870515438)
**Written by:** TrAIcer Product Manager, for Jim Banister · **Date:** 28 November 2026 · **Status:** draft for Jim's review
**Scope:** coarse-grained, to-be, pure. TrAIcer is modelled as a team of people doing these jobs by hand, as if it were 1950 and computers did not exist.
**Concrete example:** Jim, as Customer, has filmed a 7-iron Shot on a DJI Action 5 Clip. He wants a Traced Video of that Shot to take away.

This story uses the locked terms from DOMAIN.md, plus terms Jim confirmed on 28 November (Customer, Intake, Account Manager, Marks, Look, Renderer). Every internal actor is named for the job it does. **All job-doer names are proposed; Jim has not named them.** Every actor uses the same actor icon; whether a person, a bot or an outside party later fills the role is decided later.

The Miro picture is a **graph**: each actor and each work object appears once. The Clip is a single shared node that several job-doers act on. Activity labels are text embedded in the connectors, so they move with the arrows.

The **Customer** is a full actor in the story, not only at the start and the end. Most Company actors need a decision or an input from the Customer. In this story those inputs are: which Clip to bring in; the Ball Spot, Impact Moment, Landing Moment and Landing Spot; the Look; and approval of the Traced Video. The last of those mark-picking, Look and approval steps are **proposed** where Jim did not name the exact verb.

---

## Actors

| Actor | Kind | Status |
|---|---|---|
| **Customer** | The person using TrAIcer: the golfer, or a coach, parent, creator or media acting for them. One node. | Locked idea (Jim, 28 Nov: use “Customer”). The default person in this story is Jim, the golfer. |
| **Importer** | Job-doer (Intake) | **Proposed** (Jim, 28 Nov). Wrangles the files the Customer brings in: a single Clip or a Batch; checks usability; scrapes Metadata; does the file wrangling. Needs the Customer to say which Clip or Clips. |
| **Account Manager** | Job-doer (Accounts) | **Proposed** (Jim, 28 Nov). Handles accounts and the files that belong to them. |
| **Archivist** | Job-doer (Accounts) | **Proposed.** Files and issues Clips. Works for the Account Manager (Jim, 28 Nov). |
| **Ball Finder** | Job-doer (Marking) | **Proposed.** Marks the Ball Spot on the Clip, as a Mark, once the Customer has picked it. |
| **Impact Marker** | Job-doer (Marking) | **Proposed.** Marks the Impact Moment on the Clip, as a Mark, once the Customer has picked it. |
| **Landing Marker** | Job-doer (Marking) | **Proposed.** Marks the Landing Moment and the Landing Spot, works out the Hang Time, and sends the Marks to the Flight Modeller, once the Customer has picked the landing. |
| **Flight Modeller** | Job-doer (Flight Modelling) | **Proposed.** Uses the Marks and gives back the Flight Fit (the math). |
| **Renderer** | Job-doer (Rendering) | **Proposed** (renamed from Film Lab, Jim 28 Nov). Called with the Flight Fit and the Look, and renders the Traced Video. The Trace Artist is folded into this job. Needs the Customer to pick the Look and to approve the result. |
| **Cashier** | Job-doer (Credits and Billing) | **Proposed.** Collects a Credit when the Customer takes the Traced Video away. Ubiquitous (can stand at any paywall); in this story they have one location. |
| **Dispatcher** | Job-doer (Rendering) | **Proposed.** Hands the Traced Video to the Customer. |

The old **Trace Artist** is not in this story. Styling is the Look, which is an input to the Renderer. The old name **Golfer** for the lead actor is replaced by **Customer**.

---

## Work objects

Clip, Metadata, Ball Spot, Impact Moment, Landing Moment, Landing Spot, Hang Time, Marks, Flight Fit, Look, Traced Video, Credit.

**Marks** are overlay graphics and metadata, collected in Marking. The metadata is what the Flight Modeller uses.

**Flight Fit** is the math the Flight Modeller gives back.

**Look** is the colour and style the Customer picks and the Renderer is called with.

**Metadata** is what the Importer scrapes from a Clip while wrangling it.

---

## The story, as numbered sentences

1. Customer hands the Clip to the Importer (choosing which Clip or Clips to bring in).
2. Importer wrangles the Clip: checks usability and scrapes Metadata.
3. Importer passes the Clip to the Account Manager.
4. Archivist files the Clip for the Account Manager.
5. Archivist issues the Clip to the Ball Finder.
6. Customer picks the Ball Spot with the Ball Finder. **[Proposed]**
7. Ball Finder marks the Ball Spot on the Clip.
8. Customer picks the Impact Moment with the Impact Marker. **[Proposed]**
9. Impact Marker marks the Impact Moment on the Clip.
10. Customer picks the Landing Moment and the Landing Spot with the Landing Marker. **[Proposed]**
11. Landing Marker marks the Landing Moment and the Landing Spot on the Clip.
12. Landing Marker works out the Hang Time.
13. Landing Marker sends the Marks to the Flight Modeller.
14. Flight Modeller fits the Flight Fit from the Marks.
15. Flight Modeller gives the Flight Fit to the Renderer.
16. Customer picks the Look for the Renderer. **[Proposed verb “picks”; Jim said the Renderer needs the Customer to pick the Look.]**
17. Renderer renders the Traced Video from the Flight Fit and the Look.
18. Renderer shows the Traced Video to the Customer.
19. Customer approves the Traced Video. **[Proposed]**
20. Cashier collects a Credit from the Customer.
21. Dispatcher hands the Traced Video to the Customer.

---

## Groups (bounded-context candidates)

The Customer stands outside the Company groups, with arrows into Intake, Marking and Rendering.

| Group (proposed) | Job-doers and work objects | Sentences |
|---|---|---|
| Intake | Importer, Metadata | 1–3 |
| Accounts | Account Manager, Archivist | 3–5 |
| Marking | Ball Finder, Impact Marker, Landing Marker; Clip (hub), Ball Spot, Impact Moment, Landing Moment, Landing Spot, Hang Time, Marks | 5–13 |
| Flight Modelling | Flight Modeller, Flight Fit | 13–15 |
| Rendering | Renderer, Dispatcher, Look, Traced Video | 15–19, 21 |
| Credits and Billing | Cashier, Credit | 20 |

The Clip sits in Marking as the hub, with a seam from Intake and Accounts. The Marks sit on the seam into Flight Modelling.

---

## Annotations (assumptions and open questions)

1. All job-doer names are proposed. Jim has not named them.
2. **Customer** means the golfer, or a coach, parent, creator or media acting for them. In this story the Customer is Jim, the golfer, with one 7-iron Shot on a DJI Action 5 Clip.
3. The Importer also wrangles a Batch when the Customer brings several Clips.
4. The Archivist works for the Account Manager.
5. Sentences 6, 8, 10, 16 and 19 (picking the marks, picking the Look, approving the Traced Video) are proposed. Jim said the Importer, the Markers and the Renderer need the Customer’s decisions; the exact verbs are assumed.
6. Marks are overlay graphics and metadata. The Flight Modeller uses the metadata and gives back the Flight Fit (the math).
7. The Trace Artist is folded into the Renderer. The Renderer is called with the Flight Fit and the Look, and renders the graphics into the Traced Video. A separate artist would only be needed if styling were a distinct job before render.
8. The first showing of the Traced Video is free. The Cashier is ubiquitous and can stand at any paywall; in this story they have one location, at the taking-away of the Traced Video. A Credit is collected only then (DOMAIN Open Question 3). This story is Landscape, one Credit.
9. Sharing with others happens after the Customer leaves, outside this story (DOMAIN Open Question 1).
10. Shaping the flight after the first showing (the Customer asking the Flight Modeller to change the Flight Fit) is a later story.

---

## Stories not told here (to tell later, not as branches)

- The Customer shapes the flight after seeing the first Traced Video (the Flight Fit is updated, then rendered again).
- The Customer also takes a Vertical Traced Video.
- A Coach or Creator, as Customer, brings a Batch of Clips for a golfer.
- The Skill User has a folder of Clips traced through an assistant (a later, digitalised story).
- A friend is invited, and both receive a free pack after the friend's first Export.
- The Cashier appears at a different paywall (for example a Plan or a Top-Up Pack).

## How the picture is drawn

Activity labels are written on the connectors (Miro caption / `data-content`), not as separate text boxes, so they move with the arrows.

To keep one node per actor and one node per work object, a few sentences are drawn as their new half only, when the first half would have been a second arrow on a pair already used:

- Sentence 3 is drawn as Clip → Account Manager (`3: to`). The Importer already wrangles the Clip in sentence 2.
- Sentence 15 is drawn as Flight Fit → Renderer (`15: to`). The Flight Modeller already fits the Flight Fit in sentence 14.
- Sentence 18 is drawn as Traced Video → Customer (`18: to`). The Renderer already renders the Traced Video in sentence 17.
- Sentence 21 is drawn as Dispatcher → Traced Video (`21: hands`) and Dispatcher → Customer (`21: to`), so `21: to` does not sit on top of `18: to`.

Miro connector captions may render smaller than the 42 pt node labels. The DSL has no font-size for connectors.

## Typography and spacing (28 November 2026, evening)

The Story 1 frame was enlarged and the graph spread out so Jim can pan and read it without zooming. Node labels, group titles and annotations are 42 / 36 / 36 pt. The canvas-composer SVG update tool **rejects** `font-size` and `data-font-size` on connectors (Miro’s default caption size is 14 pt). There is no REST or generic connector-update tool in the connected Miro MCP catalogue. Official Miro REST would be `PATCH /v2/boards/{board}/connectors/{id}` with `style.fontSize: "42"` (range 10–288) and `style.textOrientation`. Until that can be applied, connector captions stay at 14 pt; the layout is spaced for 42 pt captions so they will fit once the size can be set.
