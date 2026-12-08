# Test evidence: Jim's 20:33 recording (Amelia Hole 2 Shot 1)

These are the evidence images from Jim's screen recording made at 20:33 on 5 Dec 2026 (America/New_York). In that session he traced 4 shots in the multi-clip app. Shot 2 of 4 (Amelia Hole 2 Shot 1) turned a real draw into a severe slice after he corrected the landing point.

## What happened and where it stands

- **Cause of the H2S1 slice:** the ball tracker took 4 club-head points (frames 268–272) as ball points. The first pass rejected them only as "lands-off" but stored them. After Jim corrected the landing, they agreed with it and led the Flight Fit, so sidespin was pinned at +1500 rpm and the trace showed a slice. A mark 1–2 px away tracked the real ball.
- **Fixed in `892549c`** (PR #26, `cursor/bst-f475`): a track leads only if it has at least 8 points, starts above the mark, rises, and drifts sideways no more than it rises. If the centre track fails, a ring of 8 seeds around the mark looks for the same ball. All 25 slightly different mark placements on H2S1 now trace a draw. This build is on the preview at traicer.golf/app-next.
- **`dba9889` is the faster tracer**, on top of `892549c` in PR #26. It decodes 4K frames in order instead of seeking them one by one: a first trace on H2S1 went from about 8.5 s to about 3.5 s on the box, with identical outputs. It is **awaiting a check on Jim's Mac with his original 4K HEVC Amelia file**, and is not published.

## Images

| File | What it shows |
|---|---|
| [rec2033/real_vs_trace.jpg](rec2033/real_vs_trace.jpg) | The problem. Red: the app's second-pass trace after Jim's landing correction, a draw flipped into a slice (fit on 4 club-head points, sidespin +1500 rpm). Orange: first pass, with the wrong landing. Cyan: fit led by the real ball track, a draw. Green rings: the real ball. Yellow rings: the 4 club-head points. |
| [rec2033/bst_hevc_check.jpg](rec2033/bst_hevc_check.jpg) | The fix on Jim's original 4K file. Cyan: the new second-pass trace, a draw. Orange: the old pass-2 trace for all 25 marks. Green rings: the real ball found by the tracker. |
| [rec2033/bst_ballzoom.jpg](rec2033/bst_ballzoom.jpg) | Zoomed crops of the ball against sky. |
| `rec2033/c0.jpg` – `c6.jpg` | Frames from Jim's 20:33 screen recording: the multi-clip session from upload through marking, review and export. |
| `rec2033/d/d0.jpg` – `d5.jpg` | More frames from the same recording, on the review and export steps. |
| `rec2033/k_90.5.png` – `k_121.png` | Single frames from the same recording at those recording times (seconds). |
| [rec2033/p2/g.jpg](rec2033/p2/g.jpg) | Contact sheet of frames from the same recording. |

Not committed: the four sweep-output JSON files in the same box folder (`out_*.json`, raw tracker output) and the recording video itself (`/workspace/jim-tests/rec-2033-small.mp4`).
