# TrAIcer spec

**Current version: v7** (`v7/` in this folder). Use it for all product decisions. Where an earlier version disagrees with v7, v7 wins, and Stories 1 and 2 are historical only.

There is no separate PRD file. The product requirements are the v7 set below: the entity model, the flows with their pass/fail tests, the build queue and the acceptance tests.

## v7: current

| File | What it is |
|---|---|
| [v7/ENTITY.md](v7/ENTITY.md) | Domain entity model: the locked names, groups and rules, plus the numbered PM rulings (including the 4 Dec 2026 flow v2 fold-in). |
| [v7/FLOWS.md](v7/FLOWS.md) | Domain flows for Stories 3 (single Clip) and 4 (Batch), with pass/fail acceptance tests. |
| [v7/TASKS.md](v7/TASKS.md) | Build queue: tickets T-01a to T-18 with status, plus contradictions and gaps. |
| [v7/SINGLE-CLIP-TESTS.md](v7/SINGLE-CLIP-TESTS.md) | Single-Clip acceptance tests and user tests. |
| [v7/BUILDER-BRIEF-flow-v2.md](v7/BUILDER-BRIEF-flow-v2.md) | The batched Builder brief for the single-Traicer flow v2. |
| [v7/T10-T13_open_items.md](v7/T10-T13_open_items.md) | Open items and rulings for T-10 to T-13 (Export and Tokens). |
| [v7/DOMAIN.md](v7/DOMAIN.md) | Glossary for Stories 3 and 4. It is stale in places; where it disagrees, ENTITY.md and FLOWS.md govern. |
| [v7/story_s3.svg](v7/story_s3.svg) | Domain Story 3 picture: Customer gets a Traicer. |
| [v7/story_s4.svg](v7/story_s4.svg) | Domain Story 4 picture: Customer works a Batch of Clips. |

A copy of SINGLE-CLIP-TESTS.md is also on the separate branch `docs/single-clip-tests` (PR #5).

## Earlier versions (history only)

| File | What it is |
|---|---|
| [v6/story2.svg](v6/story2.svg) | Story 2 picture: Golfer gets a traced shot (simplified, coarse). |
| [earlier/DOMAIN.md](earlier/DOMAIN.md) | DOMAIN.md v1 draft, 28 Nov 2026. |
| [earlier/STORY-1-pure.md](earlier/STORY-1-pure.md) | Story 1 text: Customer gets a traced shot (coarse, to-be, pure). |
| [earlier/story1-pure.svg](earlier/story1-pure.svg), [earlier/story1-graph.svg](earlier/story1-graph.svg) | Story 1 pictures. |
| [earlier/domain_story.svg](earlier/domain_story.svg) | Early domain story: from footage to a shareable traced shot. |
| [earlier/STORY-1-BOARD.txt](earlier/STORY-1-BOARD.txt), [earlier/STORY-2-BOARD.txt](earlier/STORY-2-BOARD.txt) | Notes on where Stories 1 and 2 sit on the Miro board and which scripts drew them. |

The live domain story board is on Miro: [TrAIcer Domain Storytelling board](https://miro.com/app/board/uXjVEJMNAWk=/) (board id `uXjVEJMNAWk`).

## Left on the PM's computer, not committed

These are working files, not spec. They stay in `/workspace/traicer-spec` on the old PM's box:

- Python scripts that draw and lay out the Miro boards (`gen_story*.py`, `miro_*.py`, `v5/`, `v6/*.py`, `v7/*.py`, `v7/edits/`). `v5/` holds only such scripts.
- Miro API snapshots (`v7/snapshot-*.json`, about 3 MB each) and Miro layout and position JSON.
- Intermediate backups of the v7 files (`*.bak-HHMM`, 29 files).
- Script logs and the auto-mark feasibility test (`automark-test/`, with its image cache).
- Large PNG renders of the story boards and editor frames, and Jim's clip stills (`v7/jim-clip-stills/`).
- `cloud_prompt_tests.txt`, an old prompt for a docs-only change.
