## What this does, in plain English

The ball tracker used to look for a *white* ball. Golfers play yellow, green, red, pink, striped, dotted and hand-marked balls, so it now learns what the ball looks like from the Customer's own Ball at Impact mark, per Clip, and never from a list of designs. No new Customer input.

- **The signature.** It looks at the frames just before Impact Timing (nearest first, until two frames a few apart agree), finds the round spot at the mark by its shape, and records: the ball's few dominant colours with their shares (Lab, up to 3), its contrast against a ring of local background, and its radius in pixels. If the club covers the ball in those frames it uses the impact frame instead.
- **Scoring.** A pixel scores by how far it lies from the background towards the ball's dominant colour, with its hue inside a tolerance, plus the frame-to-frame rise. Only the base colour is required: a marking seen on one face (a stripe, a paw print) is tolerance, so a candidate is never refused for a colour the signature lacks. A small or blurred ball also matches the blended tint. A backlit ball that shows as a dark speck is followed by contrast.
- **Kept from #25's `ff0f89c`:** a launch candidate must rise above the mark and nothing falls before the apex. A shrinking ball narrows the search and the gate.

Base of this PR is `cursor/story4-multiclip-f475` (`ff0f89c`). Draft. Not merged, not published.

## Real clips, browser, same marks as the last runs (before = ff0f89c)

| Clip | tracked / used | RMS px | Hang Time s | landing error px |
|---|---|---|---|---|
| H1S2 | 14/13 -> 26/24 | 3.88 -> 4.65 | 6.3 -> 6.4 | 2.41 -> 2.47 |
| Shot 3 | 21/20 -> 28/24 | 3.07 -> 1.98 | 6.0 -> 6.4 | 0.36 -> 0.10 |
| H13S1 | 25/25 -> 25/24 | 4.04 -> 3.32 | 4.4 -> 4.3 | 0.05 -> 1.14 |
| Amelia | 41/41 -> 42/42 | 1.96 -> 1.95 | 2.3 -> 2.3 | 0.04 -> 0.62 |

H1S2 follows the ball 12 frames further (to 163). Landing errors on H13S1 and Amelia are about one pixel; they wobble by that much with the centre estimate.

Signature measured per clip: Shot 3 white (L 94) r 8.9 px, contrast 52; H13S1 white (L 99) r 8.9, contrast 58; Amelia white (L 97) r 7.2, contrast 41; H1S2 from the impact frame, white (L 95) r 14 (its marks are approximate).

## Synthetic balls (seeded, generated in code, nothing in video)

- 12 named designs (flag, light-blue band, matte pink, black dots, orange band, fluorescent yellow, solid orange, blue swirl, thin stripe, far-side paw, paw turning into view, yellow with far-side stripe) x sky/grass x radius 4/3/2 px: **72/72** pass; the old tracker passes 8/72.
- Seeded random sample (random base colours, stripes, blotches, paw prints, dots, hidden far-side marks): 24 balls x sky/grass x radius 4/2 = **96/96**; old tracker 35/96. No failing seeds.
- Fluorescent yellow on bright green grass and on sky, radius 4/3/2, normal and half-frame blur: 20/24. The 4 misses are the 4 px ball smeared over half a frame (about 12 ΔE against grass, below the noise). Old tracker: 0/24.
- Known limit: a ball that is mostly a dark colour in flight that is not the colour seen at rest, at 2 px radius.

## Time

Node harness, same as the timing run: H1S2 153 -> 213 ms, Shot 3 118 -> 139 ms, H13S1 111 -> 129 ms (1.16x to 1.39x, inside the 2x budget). The window median now sorts a typed array.

## Tests

- Unit: 101 pass (96 existing unchanged + 5 new in `test/ball-signature.test.js`, about 8 s).
- Playwright: full suite 141/141 on this branch.
- Existing tests and thresholds unchanged. Two tracker numbers moved, both because the score scale changed: `followRisePeak` 18 -> 14 and `followPeakShare` 0.15 -> 0.05 for the frame right after a found ball; after a miss the old 18 / 0.15 apply. This is what keeps H13S1's frames 151 and 152 and stops a speck being taken after the ball is gone.

## Not verified

H1S2 marks are approximate. H10S1 (HEVC) not re-tracked. Colour is sampled from decoded video, so a heavily compressed Clip may shift the colours. Real golf balls of every design were not available; only Jim's five reference images were used to design synthetic cases.
