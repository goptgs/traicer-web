# Skills

Plain Markdown skills for the TrAIcer team and any other bot that needs them. Each folder holds one `SKILL.md`; open it as-is in Obsidian or any Markdown reader. Jim asked (4 Dec 2026) that all skills be kept curated on GitHub, so this folder is the team's shared skill library.

## Product & Build

| Skill | What it is for |
|---|---|
| [product-manager](product-manager/SKILL.md) | A way of reasoning for a PM: deciding what a product asks of its user, which steps a flow needs, how value will be known, and whether a build is good enough to ship. |
| [bot-team-product-build](bot-team-product-build/SKILL.md) | How a team of bots (PM, Designer, Architect, Builder) builds a software product with a human owner who is the domain expert, with dated learnings from real builds. |

## Domain Modelling

| Skill | What it is for |
|---|---|
| [domain-storytelling](domain-storytelling/SKILL.md) | Running and drawing Domain Storytelling sessions (Hofer & Schwentner) with domain experts, before or alongside DDD modelling. |
| [domain-driven-design](domain-driven-design/SKILL.md) | Writing or reviewing a Domain-Driven Design model or `DOMAIN.md`: ubiquitous language, bounded contexts, aggregates and invariants, domain events, commands and policies. |

## Growth & Marketing

| Skill | What it is for |
|---|---|
| [campaign-planner](campaign-planner/SKILL.md) | Turning a product launch, feature release or monthly update into a short multi-channel marketing plan for the owner to approve. |
| [community-scout](community-scout/SKILL.md) | Finding fresh online threads where target users ask relevant questions or complain about competitors, and drafting helpful replies for the owner to approve. Nothing is posted by the bot. |
| [funnel-report-and-channel-ranking](funnel-report-and-channel-ranking/SKILL.md) | A weekly AARRR funnel report with a ranked table of acquisition channels, spend against results, and flags for stages that miss target. |
| [vertical-promo-shorts](vertical-promo-shorts/SKILL.md) | Templatising, rendering or revising a 9:16 promo short (hook, clip, caption, end card) for YouTube Shorts, TikTok or Instagram Reels from a finished clip, with ffmpeg. |
| [weekly-content-batch](weekly-content-batch/SKILL.md) | Drafting a weekly batch of 5–7 social posts from the product's real clips or assets, for the owner to approve before anything is posted. |

## Writing

| Skill | What it is for |
|---|---|
| [simplified-technical-english](simplified-technical-english/SKILL.md) | Writing replies in ASD-STE100 Simplified Technical English (Issue 9) when the user asks for STE. |

## Notes

- **`simplified-technical-english/references/ASD-STE100_ISSUE9.pdf` is not in this repo, on purpose.** It is Jim's private licensed copy of the standard. Upload it privately into Grok Build, beside that skill's `SKILL.md`, and never commit it to this public repo. Without the PDF the skill still works, but word checks against the dictionary cannot be done, so the text is "close to STE, not certified STE".
- `vertical-promo-shorts` mentions a template script at `/workspace/traicer-shorts/make_short.py` on the old shared box. That script is not in this repo and was not found on the box when this handover was made; the skill says to rebuild the same structure with Pillow + ffmpeg if it is missing.
- No skill folder has other helper files, so each holds only its `SKILL.md`.
