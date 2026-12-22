---
name: Vertical promo shorts
description: >-
  Use when asked to templatise, render or revise a 9:16 promotional short (hook,
  clip, caption, end card) for YouTube Shorts, TikTok or Instagram Reels from a
  finished clip, on the box with ffmpeg.
---
# Vertical promo shorts

Make a reviewable 9:16 short on the box. Do not post it. Do not spend money on music, stock or boosts. Hand the mp4 and stills to the owner for approval.

This is the Grok Bot, Linux-box adaptation of the Claude Code video-editor workflow for short-form promos. It does **not** run that full editor (no WhisperX rough-cut, no Premiere / Final Cut / Resolve lanes, no Hyperframes / Remotion, no paid TTS, lip-sync or generated music APIs). Reproduce the short-form pattern only: PIL overlays + ffmpeg, a hook and caption centred in the lower third, an end card, and platform safe zones.

## Default tool

Use the template script if it is present (on the shared box: `/workspace/traicer-shorts/make_short.py`, with a README beside it). If it is missing, rebuild the same structure with Pillow + ffmpeg rather than inventing a new look.

```bash
python3 make_short.py --style <watch-the-trace|before-after|physics-breakdown|tired-of-tracers> \
  --clip /path/to/traced-or-main.mp4 \
  --raw /path/to/untraced.mp4 \          # required for watch-the-trace and before-after; dimmed bed for tired-of-tracers
  --trajectory /path/to/shot.trajectory.json \
  --platform youtube|tiktok|instagram \
  --hook "Hook text" \
  --caption "Lower caption" \
  --out /path/to/short.mp4
```

`--platform` only changes safe zones. Output is always 1080×1920, H.264 (yuv420p, High) + AAC 48 kHz stereo, `+faststart`. Target 10–20 seconds unless readable freeze holds (a 1–2 count, or ~0.3 s per word) make the short longer — that is expected when the owner asks for it.

## Styles

Pick one, or make one of each when seeding several platforms:

1. **watch-the-trace** — Play the raw / untraced shot, freeze at the key moment (impact, if known), highlight the ball with a ring and a small arrow at its real pixel from the trajectory or detect data, then let the effect or trace draw on from that point. If the data and the picture disagree, report the pixel offset; do not invent a position.
2. **before-after** — The same window untraced, then a wipe into the treated shot. Default captions are “Without a TrAIcer” then “With a TrAIcer”; do not add Before / After corner labels. Keep source audio through Before and the wipe (use `atempo` if the Before picture is sped, so sound stays in sync). Do not mute Before to avoid a pitch shift.
3. **physics-breakdown** (or a generic "callouts" pass) — Open clean (no overlays). If `--backswing` is set, pause there with the hook (“Let's re-create the physics of his shot” by default, two lines). Then pause at impact (callout below the ball with a short leader up), the apex (before `--pause-before` if given, so a freeze never starts mid-word; box lower-left so the arc stays visible) and a later descent point for hang time. Only numbers from supplied data. Default closing caption: “Every arc is AI-calculated”.
4. **tired-of-tracers** — Quick-fire complaint beats (too many steps, fix it by hand, lost the ball, stalls / poor support) over a dimmed or blurred untraced frame, then a same-shot comparison labelled only “The other guys” vs the product name (default layout: 16:9 panels stacked; or sequential). Use `--other-clip` for the owner's own older trace of that shot. Never name a competitor or show their logo or trade dress. If the product trace of that same shot is not ready, burn `--mock` and do not present a different shot as if it were the same one.

Write hook and caption copy in the product's voice. Prefer two lines with a natural break (split at a comma, otherwise a balanced phrase). Short four-word lines may stay on one line.

## Timing and layout

- Hook and caption sit front and centre in the lower third, horizontally centred, noticeably bigger and bold, still inside the platform safe zones, stacked above the lower-third bug. Freeze holds are at least 1.5 s (`--pause-min`), and longer when there is text to read (~0.3 s per word). Fade source audio briefly in and out around pauses; do not cut mid-word — prefer a silent gap.
- The product icon sits at top centre (inside the top safe band) throughout the demo and disappears when the main wordmark appears on the end card (`--icon`, default the TrAIcer icon; pass `none` to hide).
- A lower-third outline bug, styled like the old Coming Soon pill, reads “Link in Description” by default (`--bug`). It stays inside the safe zones from the start of the demo until the end card. Pass an empty `--bug` to hide it.
- End card ~2–2.5 s: product wordmark if one exists, then the tagline in large, readable type as the primary line (default: “AI-powered fast, simple, reliable shot tracing.”). There is no default “Coming soon” pill. At launch, pass `--cta` and optional `--url` so a live line can be swapped in. Do not put a URL in the hook, caption, bug or complaint beats — only on the end card via `--url`.
- Safe zones on a 1080×1920 frame (keep type, labels, icon, bug and callouts inside; right inset is for platform buttons):
  - YouTube Shorts: top 180, bottom 260, right 150, left 64
  - TikTok: top 200, bottom 300, right 160, left 64
  - Instagram Reels: top 180, bottom 320, right 130, left 64
- Export a still of the hook, mid-action, end card, top icon, bug, plus one still per freeze or pause (impact highlight, arc-point callouts).

## Brand

If a brand kit or style guide is on the box, use it: official wordmark, heading and body fonts, and the approved palette. Do not invent a competing look, and do not use a competitor's colours. If the kit is a draft, use it and say so. If there is no kit, use a clean dark card, light type, and one accent colour, and note the lack of a kit.

On a dark end card use the dark-background wordmark (light letters). Never typeset a flight arc or other logo decoration over plain text; that belongs only on the official wordmark.

## Facts, music, and claims

- Only put numbers on screen that come from supplied engine or product output (for example a trajectory file). If a number is not in the data, do not invent it (no guessed ball speed, launch angle or spin).
- Prefer generic true statements when data is missing.
- Do not use the wrong product's footage or traces as if they were this product's.
- For `tired-of-tracers`, keep every complaint generic. Do not name a company or product, and do not show another app's logo or trade dress. The owner's own older trace of the same shot may appear, labelled only “The other guys”. If the product retrace of that shot is not ready, burn `--mock`. If the owner asks to name a rival, explain the comparative-ad risk and stay generic.
- Music only when the owner has supplied a licensed track, or the project already includes one clearly licensed for this use. Otherwise ship without music. Keep source audio when it helps (a swing, a hit), including through a Before segment and a wipe; fade it out into the end card. If a picture is slightly sped (for example Before at 1.25x), use atempo so the source audio stays in sync. Do not pitch-shift slowed audio — mute a slowed-down portion instead.
- Do not call paid APIs (generated music, TTS, lip-sync, stock) unless the owner has explicitly approved that spend and the key is already available.

## Pre-launch and publishing

If the product is not publicly launched, do not put URLs, “join waitlist”, “try now” or similar sign-up CTAs on screen. Use the readable tagline on the end card; a “Link in Description” bug is fine because it is not a URL. Refuse to burn a URL into a pre-launch short.

Never post, upload or boost a short. Export the mp4 plus stills (hook, mid-action, end card, and any freeze or pause), run `ffprobe` to confirm 1080×1920, duration, H.264 and AAC, and visually check the stills for contrast, safe-zone collisions, highlight/trace alignment, and whether a recognizable person appears. Flag faces or third-party footage for the owner's OK before any public use. If the current engine traces are known to be buggy (for example a mid-air landing), do not use those samples publicly; document the one-command re-render for the corrected traces.

## What this skill does not do

Do not try to stand up the full Claude Code video-editor pipeline on the box: app-lane setup (Final Cut, Premiere, Resolve, CapCut, Screen Studio), Hyperframes / Remotion comps, WhisperX transcription and rough-cutting of talking-head interviews, or third-party APIs for diarization, TTS, lip-sync or generated background music. If the owner asks for that deeper edit, say what the box can do with ffmpeg and stop there.
