---
name: domain-driven-design
description: >-
  Use when writing or reviewing a Domain-Driven Design model or DOMAIN.md for a
  product: ubiquitous language, bounded contexts and context map, aggregates and
  invariants, domain events, commands and policies, often after Domain
  Storytelling sessions.
---
# Domain-Driven Design (Evans; Vernon)

DDD shapes software around a rigorous model of the business domain, built and spoken jointly by domain experts and builders. It is the *model*; methods like Domain Storytelling or Event Storming are how you *discover* it.

## Strategic design (do first)
1. **Domain and sub-domains.** Name the business problem. Split into sub-domains and classify each:
   - **Core**: where the product wins; invest most here.
   - **Supporting**: needed, specific to us, not differentiating.
   - **Generic**: solved problems (payments, auth, email); buy or reuse.
2. **Ubiquitous language.** One glossary, used identically in conversation, specs, UI copy and code.
   - One term per concept; one concept per term *within a context*.
   - Record each term: definition, examples, banned synonyms, and who decided it (owner vs proposed).
   - When two names appear for one thing, stop and lock one. When one name means two things, it is a sign of two contexts.
3. **Bounded contexts.** Explicit boundaries inside which a model and its language are consistent. Give each a name, purpose, owned terms and responsibilities.
4. **Context map.** How contexts relate: upstream/downstream, customer-supplier, conformist, anti-corruption layer, open-host service / published language, shared kernel, separate ways. Show what flows across each boundary (events, data).

## Tactical design (inside a context)
- **Entity**: has identity that persists through change (e.g. a Shot).
- **Value object**: defined only by its attributes, immutable (e.g. a time in seconds, a colour).
- **Aggregate**: a cluster of entities/value objects with one **root**, guarding **invariants** that must always hold. Reference other aggregates by id only; one transaction changes one aggregate.
- **Invariant**: a rule that must never be broken (e.g. landing is after impact). State each as a testable sentence.
- **Domain event**: something that happened that experts care about, past tense ("Impact Marked"). Carries what changed and when.
- **Command**: an intent to change state, imperative ("Mark Impact"). May be rejected if an invariant would break; name the rejection.
- **Policy**: "whenever <event>, then <command>" reactive rules.
- **Domain service**: an operation that belongs to no single entity.
- **Repository / factory**: how aggregates are stored and created (name them; leave tech choices out of a product-level DOMAIN.md).

## Writing a DOMAIN.md
Sections, in order:
1. Core idea (one paragraph: who, what outcome).
2. Core capabilities (verbs the user values).
3. Ubiquitous language table (term, definition, banned synonyms, status: locked/proposed).
4. Actors (roles and what they want).
5. Sub-domains (core/supporting/generic) and bounded contexts with a context map.
6. Aggregates with roots, contents and invariants.
7. Domain events.
8. Commands (with rejection cases) and policies.
9. Edge cases and unhappy paths per aggregate.
10. Open questions, numbered, each with who must answer.
Tag every rule with its source: owner decision, observed evidence, or proposed.

## Discipline
- Model the business, not the database or UI. No tech architecture in the domain doc.
- Prefer the expert's words; propose, never silently rename.
- Keep contexts small; split when the language diverges.
- Every invariant should become a pass/fail acceptance test downstream.
- Revisit the model as stories reveal gaps; version the doc and log term changes.
