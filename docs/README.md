# TrAIcer handover index

Start here if you are a Grok Build agent picking up TrAIcer for Jim Banister (PTGS LLC).

## What TrAIcer is

Shot TrAIcer (short: TrAIcer) turns a golfer's own video of a shot into a video with the ball's flight traced on it. It has two products that share one tracer engine and ship updates together:

1. **A web-based tracer service** at [traicer.golf](http://traicer.golf). The live app is at `traicer.golf/app`; the preview is at `traicer.golf/app-next`.
2. **A planned downloadable AI Skill** on a monthly subscription, for Grok, Claude and OpenAI users, with a monthly update from Jim.

The code is in this repo, `goptgs/traicer-web`. The product material that used to live only on the old PM's computer is in this `docs/` folder and in [`skills/`](../skills/README.md).

## Where things are

| Path | Contents |
|---|---|
| [docs/spec/](spec/README.md) | The spec. **v7 is current**: ENTITY, FLOWS, TASKS, SINGLE-CLIP-TESTS, Builder brief, Stories 3 and 4 pictures. Earlier versions are kept for history. There is no separate PRD; v7 holds the requirements. |
| [docs/growth/](growth/launch-offer-plan-2026-12.md) | Launch offer campaign plan (draft, 5 Dec 2026). |
| [docs/engineering-notes/](engineering-notes/) | Builder's speed profile, Hang Time and H10S1 diagnoses, and PR description drafts. |
| [docs/tests/](tests/README.md) | Evidence images for the Amelia H2S1 slice and its fix. |
| [docs/handover/PM-SETUP.md](handover/PM-SETUP.md) | **DRAFT for Jim's review.** Setup instructions for a replacement TrAIcer PM agent. |
| [docs/handover/PROVIDERS.md](handover/PROVIDERS.md) | **DRAFT for Jim's review.** Plugins and third-party providers the new PM takes responsibility for. |
| [docs/handover/TEAM-BRIEFS.md](handover/TEAM-BRIEFS.md) | Role briefs for all six team agents (PM, Builder, Architect, Designer, Growth, Market Researcher), with an all-team onboarding checklist. |
| [docs/handover/CONTEXT.md](handover/CONTEXT.md) | Product context that used to live only in memory: competitive positioning, locked UI interaction rulings (4–6 Dec 2026), Jim's filming and test rig, and open decisions waiting on Jim. |
| [docs/design/story3/](design/story3/README.md) | The Designer's Story 3 UI frames the v7 spec refers to (the spec names them by their old path `/workspace/traicer-customer-ui/story3/`). |
| [docs/skill-package/UX-AND-DECISIONS.md](skill-package/UX-AND-DECISIONS.md) | AI Skill package: UX flows on Miro, Jim's approved direction, PM defaults and design decisions. Parked until after web launch. |
| [docs/product/COST-PROFILE-AND-PRICING.md](product/COST-PROFILE-AND-PRICING.md) | Early cost profile (26 Nov 2026), draft tiers (since superseded by the Token plans), the Mac encoder decision, and the launch offer. |
| [skills/](../skills/README.md) | All ten team skills (plain Markdown): Product & Build, Domain Modelling, Growth & Marketing, and Writing. The licensed ASD-STE100 PDF is not in the repo; see the skills README. |

## Code branches and pull requests

The PRs are stacked, each on the one before. **None of these are merged.** Don't merge any PR unless Jim asks.

| PR | Branch | Head | What it is | Live? |
|---|---|---|---|---|
| [#24](https://github.com/goptgs/traicer-web/pull/24) | `cursor/flow-v2-f475` | `6729271` | Single-clip (flow v2) | Superseded by multi-clip |
| [#25](https://github.com/goptgs/traicer-web/pull/25) | `cursor/story4-multiclip-f475` | `ff0f89c` | Multi-clip | **Live on `/app`** |
| [#26](https://github.com/goptgs/traicer-web/pull/26) | `cursor/bst-f475` | `dba9889` | Ball signature tracker, the H2S1 slice fix (`892549c`) and the faster 4K tracer (`dba9889`) | **`/app-next` has `892549c`**; `dba9889` not published |

`main` only holds the early Screen A build. `gh-pages` is the published site (landing page, `/app`, `/app-next`).

## Product sequence

1. Single-clip: done.
2. Multi-clip: live on `/app` (`ff0f89c`).
3. Faster 4K tracer (`dba9889`): waiting on a check on Jim's Mac with his original 4K HEVC Amelia file. Then Jim tries `/app-next`, and on his OK it is promoted to `/app`.
4. Get it out to users: launch offer, the first 10 registered users get 3 months free.

## Parked work

- **Hang Time bimodality fix.** The Hang Time estimate can land near 4.7 s or 6.2 s depending on sidespin. Option (a), holding sidespin steady when the track leads, is parked. Recheck the regression clips after any change.
- **HTTPS for traicer.golf.** Not done. The certificate served for traicer.golf is `*.github.io`.
- **Stripe trial mechanics** for the launch offer (trial vs coupon, paid price, no auto-charge unless the user opts in).
- **AI Skill package.**
