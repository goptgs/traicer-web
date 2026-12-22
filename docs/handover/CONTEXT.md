# TrAIcer product context

Prepared 22 Dec 2026 for the Grok Build handover. Durable context that used to live only in the previous PM's memory. Jim's standing rules are in [PM-SETUP.md](PM-SETUP.md); this file does not repeat them.

## Competitive positioning

- **ShotTracerPro** is the most popular amateur golf shot-tracer app. Jim finds it buggy and unreliable.
- Jim wants TrAIcer to disrupt it with **physically accurate ball flight** (gravity, drag and spin lift) as the core differentiator. ShotTracerPro is also his visual benchmark: arcs should look and feel like accurate Newtonian physics to a human viewer.
- Jim uses ShotTracerPro as a reference for correct values too; for example, its Hang Time for Amelia Hole 2 Shot 2 (about 4.4 s) is correct. TrAIcer must not presume 5–6 s of Hang Time: that fits only some driver shots, not most iron or hybrid shots.
- Product priority order (Jim, 26 Nov 2026): amateur golfer first, AI Skill power user second, editor third, coach last.
- Tagline (Jim, 26 Nov 2026): "AI-powered fast, simple, reliable shot tracing."

## Locked UI interaction rulings (4–6 Dec 2026)

These override the 30 Nov Designer frames where they differ.

- **Four tabs along the top edge of the video frame**, as wide as the frame: **Ball at Impact**, **Landing Spot**, **Review & Adjust**, **Export**.
- **One click places Ball at Impact** and advances. **One click places Landing Spot** and goes to Review & Adjust. To redo a step, the Customer clicks that step's tab.
- **Review & Adjust** lets the Customer tweak only: Ball at Impact location and its timeline frame, Landing Spot, Hang Time, and Fade off after.
- **Placing marks:** a hover-zoom bubble centred on the cursor, with a crosshair.
- **Placed marks** are a thin ring with a hollow centre and a fine crosshair, grabbed by a small move tab just outside the ring, so nothing solid covers the point. When dragging, a slightly less-zoomed magnifier sits centred on the mark.
- **Frame stepping:** the left and right arrow keys, plus on-screen buttons, step the timeline one native frame at a time.
- **Ball tracker:** builds a signature (colour, contrast, size, shape and any manufacturer or golfer markings) from the ball the Customer marked. It never assumes a white ball, and it must cope with markings like Jim's dog paw, which can be hidden while the ball is at rest and spin into view in flight. No new Customer input and no catalogue of known designs.
- The ball is marked once, on the Impact frame. There is no separate "mark the ball" step, and no 9-box or shot-shape input.
- The right panel has short text instructions only. Flight graphics show depth in perspective.

## Jim's filming and test rig

- Cameras: **DJI Action 5**, 4K at 120 fps (119.88), HEVC.
- Computer: **M2 MacBook Air**, 24 GB RAM, macOS, with Homebrew ffmpeg that has the VideoToolbox HEVC/H.264 hardware encoders.
- Jim's real test clips are on his external drives, attached to his Mac:
  - Amelia (4K 120 fps): `/Volumes/PTG2026H1/PTG CONTENT/2026.09.26-27 TRAVELOGUE Amelia & West Lake/TRACERS Amelia Island/2026.09.26 Amelia Hole 2 Shot 1 CLIP.mp4`
    - Impact frame 267; ball mark about (0.464, 0.563); corrected Landing Location about (0.438, 0.449).
  - Everglades (4K 60 fps): `/Volumes/PTGS Backup 2025-2026/PUBLISHED 2025 H2/2025.12.16 EVERGLADES 79/TRACERS/2025.12.16 Everglades Hole 13 Shot 1 TRACER copy.mp4`
- His raw clips are also shared in a link-shared Google Drive folder (see PROVIDERS.md for Drive access).
- Jim's footage is not proprietary and can be shared or committed unless he says otherwise.
- Output naming: a Clip named `[YYYY].[MM].[DD] [Course/Event] Hole # Shot # CLIP.mp4` becomes `... TrAIcer vN.mp4` at Export, with N bumped on each iteration.

## Current state (as of the pause, 8 Dec 2026)

- All work is paused because Jim ran out of usage. Nothing resumes until Jim says go.
- Live on `/app`: multi-clip, `ff0f89c` (PR #25). `/app-next` has `892549c` (ball signature tracker and the H2S1 slice fix). `dba9889` (faster 4K tracer, PR #26) is not published; it needs the Mac 4K HEVC check first.
- PRs #24–#26 are open and not merged. The handover PR #27 is merged into `main`.

## Open decisions waiting on Jim

- Growth's three questions: the paid price after the 3-month free launch trial, opt-in vs auto-bill, and the $25 boost.
- Stripe: the tax ID, and trial vs coupon mechanics for the launch offer.
- HTTPS fix on `traicer.golf` (the certificate served is `*.github.io`).
- When to resume the paused work, starting with the Mac 4K HEVC speed check on PR #26 / `dba9889`. The Mac must be online with the PTG2026H1 drive mounted. The alerts routine stays paused until then.
- Whether to cancel the old Gmail account's plan once the new account is set up.
