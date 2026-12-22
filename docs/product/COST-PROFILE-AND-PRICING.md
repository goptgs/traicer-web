# Early cost profile and pricing tiers

Recorded 22 Dec 2026 for the Grok Build handover. All amounts are USD.

## Early cost profile (26 Nov 2026)

Mid estimates from the early cost work, **awaiting Jim's review**. They are planning numbers, not measured bills.

| Item | Estimate |
|---|---|
| Unit cost per tracer | about **$0.028** on AWS `g4dn.xlarge`; about **$0.035** with a 25% retry allowance |
| Fixed cost, lean stack | about **$35 a month** for a scale-to-zero GPU stack |
| Fixed cost, Mac option | about **$234 a month** for an always-on MacStadium M2.M |

### Draft tiers from that work

| Tier | Price | Tracers |
|---|---|---|
| Free | $0 | small monthly allowance |
| L1 | $9 | 50 |
| L2 | $19 | 200 |
| L3 | $39 | unlimited, 500 fair-use cap |

Break-even: about **6 L1 ($9) subscribers** on the lean stack, about **30** on MacStadium.

> **These draft tiers were superseded.** On 27 Nov 2026 Jim locked web pricing to beat Chalk ($9.99) and Tracer Vision ($8.99). From 29 Nov the unit is the **Token**: a Landscape Export costs 1 Token and the Vertical add-on 1 more; traice, preview and re-download are free. Plans: **Free** 5 Tokens a month; **Pro** $4.99 a month or $29 a year for 300 Tokens a month; **Studio** $6.99 a month or $49 a year for 600 Tokens a month. Plan Tokens reset monthly and are spent before top-ups. The v7 spec uses Token (see `docs/spec/v7/DOMAIN.md`). Treat the draft table above as history only.

## Key architecture decision (26 Nov 2026)

Jim chose to **stay on Mac rendering (VideoToolbox) for now**, and to cost a move to Linux GPU encoding (NVENC) later. The design rule that follows: **keep the hardware encoder behind one switch**, so the engine stays portable.

## Launch offer (separate from pricing)

The first 10 registered users get **3 months free**. Still open for Jim:
- the paid price after the trial;
- opt-in vs auto-bill when the 3 months end (the growth plan draft says no auto-charge unless the user opts in);
- a $25 paid boost.

See [docs/growth/launch-offer-plan-2026-12.md](../growth/launch-offer-plan-2026-12.md).
