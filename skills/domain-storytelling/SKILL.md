---
name: domain-storytelling
description: >-
  Use when running or drawing a Domain Storytelling session (Hofer &
  Schwentner): eliciting concrete stories from domain experts and drawing them
  as pictographic actor/work-object/activity graphs, e.g. on a Miro board,
  before or alongside DDD modelling.
---
# Domain Storytelling (Hofer & Schwentner)

A collaborative modelling method for *discovering* a domain. Domain experts tell real stories; a moderator draws them live in a small pictographic language. Output feeds Domain-Driven Design (language, bounded contexts, then the entities model) but is not itself a design model.

## The six building blocks
- **Actor**: anything that initiates or receives action in the story. The story does not distinguish humans, bots, systems or external parties: every actor uses the same actor icon (👤) and is named for the role or job it plays (e.g. "Ball Finder", "Payment Processor"). Who or what fills the role (person, bot, IT system, third party) is decided later, downstream.
- **Work Object**: the thing an actor creates, hands over or works on (📄 📋 ✉️ etc.). Noun in domain language.
- **Activity**: the verb on the arrow from actor to work object (and optionally on to another actor).
- **Sequence Number**: prefix on the activity label, e.g. "1: submits", "1: in". Parallel activities may share a number.
- **Annotation**: side note for assumptions, variations, pains, in a different colour, outside the sentences.
- **Group**: an outline around actors, work objects and activities that belong together. These are bounded-context (domain boundary) candidates and later dictate the entities model.

Sentence rule: following arrows of one number reads as a sentence: `Actor - N: verb - Work Object - N: preposition - Actor`.

## Layout: a graph, not a table
- Each actor and work object appears once as a node, reused rather than duplicated (duplicate only if it truly aids readability).
- Numbered arrows connect nodes; cluster related nodes so Groups can be drawn around them.
- Large readable text, minimal crossings and overlaps. Freely move, remove and refactor the whole map as it grows to keep it readable and parsable.

## Roles first, occupants later
Tell the story in roles, as if a team of people did each job by hand (the "1950" test), without deciding whether software will do it. Customers start the story and receive the result; they do not segment the domain. Assigning occupants (human, bot, system, external service) to roles is a later, separate decision.

## Rules of a good story
1. One story = one concrete scenario. No branches or loops; each variation is its own story.
2. Concrete examples over abstractions.
3. Told by the domain expert in their words; the moderator draws and asks, never invents. Mark inferred items as assumptions.
4. Scope header: granularity (coarse/fine), as-is/to-be, pure/digitalised.
5. Start coarse, then zoom in.
6. One term per thing; stop and lock a term when two names appear.
7. Keep capability tags, glossaries, UI and click-flows out of the story; flows are downstream.

## Running a session
1. Agree scenario and scope header.
2. Ask: who starts, which actor picks it up, what do they make or pass on, to whom? Draw each sentence as told, numbering as you go.
3. Read back sentence by sentence; fix wording.
4. List variations and unhappy paths as further stories.
5. Annotate open questions and assumptions.
6. Harvest actors and work objects into the ubiquitous language; draw Groups as domain boundaries.

## Hand-off to DDD
- Actors and Work Objects -> ubiquitous language.
- Groups -> bounded contexts -> entities model (aggregates, entities, value objects).
- State-changing activities -> commands and events.
- Annotations -> open questions.
- Thereafter every change goes back to the story and domain model first; code follows their names exactly.
