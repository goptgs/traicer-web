---
name: Funnel report and channel ranking
description: >-
  Use when writing a weekly AARRR (pirate metrics) funnel report with a ranked
  table of acquisition channels, spend against results, and flags for stages
  that miss target.
---
# Funnel report and channel ranking

Goal: an honest weekly view of the funnel and which channels work, using only data you can actually see.

## Inputs
- The scorecard: each AARRR stage's metric and target (targets are targets, not results).
- Analytics/event data sources (site analytics, app events, payments, waitlist, social post stats). If a source isn't live yet, the metric is "not yet tracked".
- Last week's report, for week-over-week change and two-week misses.
- Any approved marketing spend this week.

## Steps
1. Pull each stage's actual: Awareness (impressions, engaged impressions/site visits), Acquisition, Activation, Retention (split casual vs power users), Referral, Revenue. Never estimate a missing number; write "not yet tracked" or label clearly as an estimate.
2. Compare to target and to last week. Flag any stage that misses target two weeks in a row: name the likely cause and propose exactly one fix, and say who owns it (product issues go to the product owner).
3. Spend: list each approved spend, its results, cost per sign-up and cost per activation. Spend always needs the owner's explicit approval first and stays under the weekly cap.
4. Channel ranking table: one row per channel with impressions, visits, sign-ups/uploads, activations, paid, spend, cost per activation, rank, and a one-line note. Re-rank by activations per unit of effort/spend; mark untracked cells "not yet tracked" and qualitative ranks as estimates.
5. Milestone progress (e.g. first activated users, first paying customers, waitlist count) against their deadlines.

## Output
Short summary (3-5 lines: what moved, biggest leak, one recommended action), the funnel table, the channel ranking table, flags with proposed fixes, and a list of metrics not yet available.
