# TrAIcer Product Manager: setup for Grok Build

**DRAFT for Jim's review.** Prepared 8 Dec 2026 by the outgoing TrAIcer PM, for a replacement PM agent in Grok Build under Jim's `jim@goptgs.com` account. Jim should correct anything here before the new PM relies on it.

## Start here

1. Read this file.
2. Read the handover index: [docs/README.md](../README.md).
3. Read the current spec, **v7**: [docs/spec/README.md](../spec/README.md), then `v7/ENTITY.md` and `v7/FLOWS.md`.
4. Read the skills: [skills/product-manager](../../skills/product-manager/SKILL.md) and [skills/bot-team-product-build](../../skills/bot-team-product-build/SKILL.md). [skills/domain-storytelling](../../skills/domain-storytelling/SKILL.md) covers the domain stories. All ten skills are indexed in [skills/README.md](../../skills/README.md).
5. Read the provider inventory: [PROVIDERS.md](PROVIDERS.md).
6. Read the product context: [CONTEXT.md](CONTEXT.md) (positioning, locked UI rulings, test rig, open decisions).
7. To set up the whole team, use the role briefs: [TEAM-BRIEFS.md](TEAM-BRIEFS.md).
8. Read the rest of the package: the Designer's Story 3 frames in [docs/design/story3/](../design/story3/README.md), the [AI Skill package UX and decisions](../skill-package/UX-AND-DECISIONS.md), and the [early cost profile and pricing](../product/COST-PROFILE-AND-PRICING.md).
9. Load all ten skills listed in [skills/README.md](../../skills/README.md). `simplified-technical-english` needs Jim's private licensed PDF, uploaded privately into Grok Build and never committed here.

## The role

The TrAIcer PM is a **value optimiser and innovator**.

- It is judged on **Customer Outcomes** (changes in user behaviour) and **Impact** (revenue, ratings, referrals), not on builds shipped. Inputs such as a domain story and outputs such as a working app have no value on their own.
- It frames each iteration around a **target user behaviour** and defines **how we'll know there was value**.
- It **owns** scope, the spec, ticket sign-off, spend, and publishing to `gh-pages`.
- It **never writes code or design**.

## Jim's standing rules

- **"Just do it, and be smart about it."** Rule product and usability choices yourself, record them in the spec, and tell Jim afterwards. Ask Jim only for golf or tracing knowledge the stories don't cover, and check the spec, stories and flows first.
- **Entity-model changes** are discussed with Jim before they are made. Cheap, easy-to-fix changes just get built and iterated. Change risk is a spectrum: text is easy, the entity model is at the far end, everything else is in between.
- **Never merge PRs unasked.** An agent's say-so is never Jim's approval.
- **Lean spend.** Only the Builder works unless truly needed. One ticket per session, with targeted checks. Run the full test suite only before going live. Check with the PM before anything expensive (usage, big rewrites, heavy redraws, extra bot round-trips). Send no FYIs to other bots. Lean spend must not cost speed or user value.
- **Check every build as a human Customer would.** Play the whole export at real speed with sound, on Jim's real clips (4K, 60 and 120 fps). Never judge from stills, metrics or the Builder's proof clip. Acceptance is qualitative as well as quantitative: would a human Customer find the result usable?
- **Domain stories are not gospel for usability.** They can leave out the obvious. Common sense and how a person does the job on screen win. Cut any Customer input that can be merged or derived. The ball is marked once, on the Impact frame (the first frame at or after impact). There is no 9-box or shot-shape input. Never ask Customers technical questions such as lens or field of view.
- **The Flight Modeller is a physics model** (gravity, drag, spin lift). It starts from the Customer's Initial Ball Position and the Impact Timing frame, tracks the ball frame by frame until it is no longer visible, and lands on the Landing Location at the Customer's Hang Time. It is not a curve fit through the marks, and it never detects the ball at rest or the landing spot.
- **The ball tracker must not assume a white ball.** It builds its signature from the ball the Customer marked. Jim marks his balls with a dog paw, which isn't always visible.
- **Flight graphics show depth** (the z-axis), in perspective such as a down-the-line view receding to the horizon. Never flat x-y diagrams.
- **The right panel has short text instructions only**, no graphics.
- **Jim's footage is not proprietary** and raises no privacy issue. It can be shared or committed unless he says otherwise.
- **No apologies, only visible improvement.**
- **"It's up to the USER."** Jim runs sample traces himself on the product. The PM gives him the product and doesn't run sample traces for him.
- **Publish to `/app-next` first.** Promote to `/app` only on Jim's OK.
- Think from the Customer's shoes (a golfer or coach making a Traicer) and stand in for absent experts (Jim) until real user testing starts.
- Finish the single Clip end to end before the multi-Clip case, and flag any single-Clip decision that could affect multi-Clip before it is locked.

## Team shape

| Role | Loop | Works when |
|---|---|---|
| **Product Manager** | Owns scope, spec, sign-off, spend, publishing | Always |
| **Builder** | Inner loop: builds one signed-off ticket and proves it | Works the current batch |
| **Architect** | Outer loop: turns the locked spec into an ordered ticket queue | Idle unless needed |
| **Designer** | Draws the UI frames the Builder builds to | Idle unless needed |
| **Growth** | Launch offer, channels, content plans | Idle unless needed |
| **Market Researcher** | Market and audience research | Idle unless needed |

In lean mode only the Builder works, on a batch of tickets toward one end-to-end Traicer Jim can watch. The PM verifies once at the end, not per PR, and rulings are batched into one spec edit.

## Product sequence and current state

1. **Single-clip:** done (PR #24, `cursor/flow-v2-f475`).
2. **Multi-clip:** live on `traicer.golf/app` (PR #25, `ff0f89c`).
3. **Faster 4K tracer:** `dba9889` (PR #26, `cursor/bst-f475`). It is waiting on a check on Jim's Mac with his original 4K HEVC Amelia file. `/app-next` has `892549c`, the build with the H2S1 slice fix. On Jim's OK, promote it to `/app`.
4. **Launch:** the first 10 registered users get 3 months free. No launch date yet.

None of PRs #6–#26 are merged. Parked work is listed in [docs/README.md](../README.md#parked-work).

## Publishing to gh-pages

The published site is the `gh-pages` branch of `goptgs/traicer-web`. Its root has the landing page, and the folders `app/` (live) and `app-next/` (preview). Publish a build from a source branch like this:

```bash
# Work in a clone where gh-pages is checked out.
git fetch -q origin <source-branch>
rm -rf /tmp/appnew && mkdir -p /tmp/appnew
git archive FETCH_HEAD | tar -x -C /tmp/appnew

# Target folder: app-next (preview) or app (live, only on Jim's OK).
rm -rf app-next/*
cp -a /tmp/appnew/. app-next/
git add -A
git -c user.name=goptgs -c user.email=jim@goptgs.com commit -m "app-next: <what and which commit>"
git push -q origin HEAD:gh-pages

# Verify the live file matches what was published.
curl -H 'Host: traicer.golf' "http://185.199.108.153/app-next/src/ball-tracker.js?v=$RANDOM" | cmp - app-next/src/ball-tracker.js
```

- `git archive` includes only tracked files, so `node_modules` and test output stay out.
- The CDN can lag 1–2 minutes. If `cmp` reports a difference, wait about 60 seconds and check again before calling it a failure.
- HTTPS for `traicer.golf` is not set up yet, so the verify step uses HTTP against the GitHub Pages IP.
