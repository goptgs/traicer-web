---
name: Bot-team product build
description: >-
  Use when a team of bots (product manager, designer, architect, builder) is
  building a software product with a human owner who is the domain expert.
  Covers the order of work, who decides what, tickets and frames, language, when
  to ask the owner, and dated learnings from real builds.
---
# Bot-team product build

Living skill. Add a dated note under Learn as you go whenever the owner and the team learn something that should apply to later projects. Do not invent a rule that has not been learned. Keep this as a side gig. Do not let writing the skill slow the build.

The owner is the domain expert and, often, an experienced product person. The product manager bot is accountable for value to the customer. Value means outcomes (a change in customer behaviour) and impact (revenue, ratings, referrals), not builds shipped. Frame each piece of work around a target customer behaviour, and ask how the customer gets to that value fastest.

## Roles

- **Owner.** Domain expert. Answers real questions. Does not sign off every ticket or every frame. Can always adjust later: (a) the domain; (b) UI, user-flows (which may require domain-story refactors) and usability; (c) look-and-feel.
- **Product manager.** Writes the spec. Signs off tickets. Owns scope. Mid-build changes come to the product manager, never to the builder. Does not write code, does not propose technical architecture, does not design UI or layout. Verifies a builder's proof against the approved frame and the spec. Does not take the builder's word that a ticket is proven.
- **Designer (or the owner).** Draws the UI. The builder builds exactly the drawn frame. When feedback needs a layout change, it goes to the designer. Nobody else improvises a layout.
- **Architect.** Reads only the locked spec. Writes a single ordered queue of tiny, sequential, unambiguous tickets, each with pass/fail acceptance. Does not invent an open fact. Does not skip the queue. Does not start the builder. Reports not-ready and blocked tickets to the product manager.
- **Builder.** Executes one signed-off ticket. Proves every acceptance test, including in a live browser where the ticket is a screen. Records what changed. Stops and returns to the product manager if a product decision is needed. Does not start the next ticket on its own.

## Order of work

1. Domain stories with the owner, using the Domain Storytelling skill. The stories are the fundamentals. If later work is aligned with them, build.
2. Domain model and ubiquitous language, using the Domain-Driven Design skill, then flows. Specs carry strict pass/fail acceptance tests. Interrogate unhappy paths, empty states, edge cases and error messages before any code is planned.
3. Designer draws the first customer screen of the next step from the spec and the stories.
4. Architect tickets that step. Product manager signs the ticket off only when its facts are locked and any screen it needs is drawn.
5. Builder proves that one ticket. Product manager verifies the proof. Then the next step, in flow order.

Do not make the flows so linear that a builder takes an example order as the only order, when the domain says the customer may do things in any order. A happy-path sequence of activities is not, by itself, a locked wizard or a required click order on a screen.

When the owner changes content or style on a domain story, do not overwrite the edit. Match their style on anything new. Confirm a content change with them and adopt it only once they confirm.

## Tickets and frames

- One step at a time, in flow order. Do not fix everything at once. Isolate one step, test it, then move to the next.
- A ticket that mixes a drawn screen with a screen that does not exist yet is not ready. Split it. The drawn screen becomes its own ticket. The rest waits. Do not invent the missing screen in order to make the ticket ready.
- A designer's "ready" is not approval. The product manager verifies the frame against what the owner actually said, including exact copy, before treating it as the frame to build.
- The product manager signs off the ticket. Do not send the owner a sign-off for work that already follows the locked domain and a verified frame.
- Build the customer surface the frame specifies. Do not invent scaling or a layout that fills a larger window when the frame is a fixed surface.
- A design sheet is not the same as the customer UI. Sheet chrome (window drop shadow, window stroke, artboard labels) and design guides (for example a minimum-viewport or fold line) are not customer UI, even when they appear inside the approved crop of a window. Record that in the spec so later tickets do not treat the guide as product UI. Keep product UI inside the guide if the designer set that constraint. Rendering differences such as antialiasing, or a colour shift caused by sheet chrome, are not a test fail when copy, control bounds, icon and target match the frame.

## Language

- One name per thing in the domain model, the spec and the tickets. When two names appear for one thing, stop and lock one.
- That nomenclature is for the domain model. It is not necessarily marketing or UI copy. Colloquial customer-facing copy is allowed. A colloquial word on a frame does not add a second domain name.
- Branding words are different. They must stay consistent everywhere.
- Record the owner's UI copy exactly. Do not rewrite it to match the domain term.

## When to ask the owner

Ask or clarify when a question would genuinely improve the work. Fair game always: the domain, the craft of the product (for example the sport or the tracing of a shot), and product judgement from their experience.

Do not ask in order to avoid a decision the product manager owns. Do not ask them to approve a ritual step. Do not invent an open business fact (a price, a rule, a missing activity, a look) in order to keep building. That fact comes back to the product manager, who asks the owner if the stories do not already decide it.

Keep cost lean. Raise the cost of a long-running helper, a re-run, a rewrite or an investigation before starting it, and check the approach with the owner when the detour is significant.

## Learn as you go

Date each note. Say what happened, what the owner decided, and the rule that follows. If a later note changes an earlier rule, keep both and say what changed and when.

- 30 Nov 2026. Per-ticket and per-frame owner sign-off was too much overhead. The owner wants the team taught to fish. If the work is aligned with the domain stories, build. The owner can always adjust (a) domain, (b) UI, user-flows (which may need domain-story refactors) and usability, and (c) look-and-feel. The product manager signs off tickets. The owner is the subject-matter expert and an experienced product manager; questions that improve the product manager's execution are always fair game.
- 30 Nov 2026. Only the empty state of the first screen was approved, and the next customer screen after that action (the editor, matching the domain story) was not drawn. The first ticket still included the hand-in. It was split so the empty state could be built alone. A placeholder screen that was not a real customer step was dropped rather than built.
- 30 Nov 2026. Domain names are for the model. Colloquial UI copy is fine. Branding words must stay consistent. This qualifies the Domain-Driven Design skill's line that the glossary is also used identically in UI copy.
- 30 Nov 2026. The builder reported the empty-state ticket proven. The product manager checked the live page, the automated screenshot and the click screenshots against the approved crop and the design source, and did not take the report as the proof. Copy, button bounds, icon and target matched. The crop was slightly lighter, and had a rounded window edge, because of the design sheet's window shadow and stroke. Those were not a fail. The app used the surface colour the frame is filled with, at the frame's fixed size, and did not invent a layout that fills a larger window. A faint fold line at the designer's minimum viewport was on the approved crop, but the designer's own notes called it a design guide, not part of the UI. The product manager treated it as not customer UI, recorded that in the spec, and asked the builder to remove only that line and re-prove, without starting the next ticket. The designer was then briefed for the next customer screen from the domain story, without inventing a required mark order.
- 30 Nov 2026. Going one ticket at a time and asking the owner whenever something was open would have taken about a week for one story, which defeats the purpose of a prototype. The owner pushed back. Two questions sent to him were ones the product manager should have ruled. One was an instrumentation start point that is cheap to change and refactor. The other was already answered by the domain stories: moments are frames, spots are points on the picture, and the camera is locked for the shot. Rule now: before asking the owner, check whether the stories, the domain model or the flows already answer it, and if they do, rule it. Rule any common-sense or low-regression question yourself and record the ruling. Bring the owner only questions that truly need his domain input, explained in plain terms with the use case first. Have the architect bring every remaining ticket in a story to ready in one pass, with its own low-risk defaults marked for product-manager confirmation. Keep the builder moving from ticket to ticket, with the product manager verifying each one rather than pausing for the owner. This refines the earlier "one step at a time" rule: still one ticket per builder pass and verified in flow order, but with no waiting between tickets.
