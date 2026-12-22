# TrAIcer AI Skill package: UX and decisions

Recorded 22 Dec 2026 for the Grok Build handover, from the earlier PM's notes on the Skill package. **Status: parked until after the web launch.** Nothing here is built yet.

## Goal

A downloadable AI Skill on a monthly subscription for Grok, Claude and OpenAI users. It shares the same golf shot-tracer engine as the web service at [traicer.golf](http://traicer.golf), and gets a monthly update from Jim. The web app ships first, with a waitlist for the Skill, so interest can be measured and the Skill improved from web-app use before it ships (Jim, 26 Nov 2026).

The buyer is the technically inclined subset of traicer.golf users who want cheaper long-term tracing, and later want to combine tracing with emerging video-editing skills.

## UX flows on Miro

- v0.2 flows: [Miro board, v0.2](https://miro.com/app/board/uXjVEJMNAWk=/?moveToWidget=3458764691803097962)
- v0.1 flows: [Miro board, v0.1](https://miro.com/app/board/uXjVEJMNAWk=/?moveToWidget=3458764691802467654)

## Jim's approved direction (27 Nov 2026)

- Runs **locally on the user's own computer**, using the local GPU if there is one (CPU otherwise).
- Uses **the same Edit UI as the web app**, with interactive but quick marking, and simple talk for now rather than coaching.
- **Claude Code first**, Claude for Mac later.
- **Batch tracing from a folder** of clips. Finding the swings inside a long raw take is deferred. (A related roadmap idea, "find my shots and round-trip to my editor", is scheduled after the Skill private test.)
- The update flow must be **simpler** than the reference monthly-update video-editor package Jim shared. That package is a large, frequently updated editing system whose complexity comes from letting users edit shipped files in place; TrAIcer does not need that.

## PM defaults and design decisions

These are PM defaults for the design, to be confirmed when the Skill is picked up.

- **One small zip** with OS detection. A Mac-only private test comes first.
- **No admin rights** needed to install.
- **Layout under `~/TrAIcer`:**
  - `shipped/`: the skill, engine and docs that updates replace.
  - `user/`: the user's preferences, licence and other files that updates never touch.
  - `outputs/`: the traced videos.
- **`licence.json`** in `user/`, readable only by the user.
- **Multi-folder sessions:** the user can point at more than one folder of clips.
- **Marking** happens on a local copy of the web editor page, opened in the browser. The tab does not close by itself when marking is done.
- **CLI shape:** `traicer trace --clips --out [--colour --shape --format]`, with a PTGS-owned `schemaVersion` on the files it writes.
  - `--colour` takes a swatch name or a hex value; the default is `ice`.
  - `--shape`: the v7 web app has no 9-box or Customer shot-shape input, because the Flight Modeller infers the flight from physics. Reconcile `--shape` against the v7 physics model before building it.
- **Licence check:** once a week against traicer.golf, using the user's email and key, with a **1-week offline grace**. Grace and expired banners show in both the chat and the local page. An expired licence blocks new traces only; existing outputs stay usable. Jim's private test has no licence check.
- **Self-update:** replaces `shipped/` and leaves `user/` untouched, then prints the top `CHANGELOG.md` entry. The user is told to start a fresh session so the new instructions load.

## Pricing ideas (not decided)

- 26 Nov 2026 sketch: about $75 one-off, or that up-front fee plus about $5 a month for ongoing updates.
- Jim decided the same day that the site promotes the Skill with an early-access waitlist that measures interest (which AI, Mac or PC, willingness to pay) rather than taking payment before the Skill ships.
- The launch offer (first 10 registered users get 3 months free) covers the Skill when it ships, with one product switch allowed.
