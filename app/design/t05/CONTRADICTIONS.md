# T-05 contradictions and choices

Prepared 30 Nov 2026, about 2:35 PM ET. Built against:
- TASKS.md `f1191820…b734` (T-05 is lines 284–307);
- FLOWS.md `591122ca…5784`;
- ENTITY.md `5e9c2c41…2288`.

Rule (PM): ask only when something is truly ambiguous. Otherwise make the cheap, reversible choice and note it in the PR.

## BLOCKER

None. Contradiction 37, Landing Moment sent or not, was closed by the PM at 2:50 PM ET (F 354–359; E 268). T-05 needs no frame, because nothing the Customer sees changes.

## CHOICE (proceed; list each in the PR body)

**CH1. Record shape and key names.**
- One frozen object per send.
- The keys are the locked mark names, `"Hang Time"` and `"Clip"` (BRIEF §4 R1).
- Moments are `{frame}`; spots are `{x, y}`.

Reason: the locked language is used as-is, and no Marks bundle type or extra wrapper is added. Reversible: the shape is internal; only the T-06a reader depends on it.

**CH2. What "the Clip as a reference" holds.**
- `src` (`media/clip.mp4`);
- the fixed `frameRate` 120000/1001 and `frameCount` 1382, per F 92 for this proof Clip;
- `pictureSize` from the playable copy's `videoWidth`/`videoHeight`.

The playable copy's size can differ from the raw Clip's (the Amelia playable copy is 1920×1080). Spots are fractions, so they don't depend on size. T-02a/T-02b will supply the real values as Metadata.

**CH3. Nothing is sent until the Clip is loaded.** That means after `loadedmetadata`, and never in the T-01 still fallback. Reason: "the Clip itself" is part of the hand-off (F 339), so the hand-off isn't ready without it.

**CH4. Window fractions become picture fractions inside the hand-off only.**
- The conversion uses `object-fit: cover` maths (BRIEF §4 R3).
- It is the identity for 16:9, which covers the proof Clip and the test Clip.
- T-03's stored and drawn values are untouched.

Reason: F 94 and T 295 say "fractions of the picture". T-03 stores fractions of the 768×432 window, and these differ only for a picture that isn't 16:9.

**CH5. Re-send rule.**
- A send happens only when the record differs from the last one sent.
- A Clear or entering 5a resets "last sent", so becoming ready again always sends once.

This implements T 299–300. A Move to the identical spot or frame sends nothing.

**CH6. Hang Time is kept unrounded (2:50 PM ET), and the T-04 module changes.**
- Stored: `{seconds, exact:{numerator, denominator}}`. Shown: the new `tenthsShown()` (half-up, as before).
- Display rounding stays half-up at .x5. That half-up rule was T-04's own reading of "nearest", and it is kept.
- The T-04 and M5 test edits are listed in BRIEF §7.
- The texts still describe rounding as part of the worked-out value: the TASKS T-04 text (T 199, "The rounding belongs to the worked-out Hang Time") and FLOWS line 86. The 2:50 ruling and T 60 govern.

**CH7. Flight Modeller stub.**
- An in-memory `received` list per page load, holding frozen records, oldest first.
- One `console.info` line per receive, for the live proof.
- No network and no storage.

This implements T 301.

**CH8. Spec text still stale after the 2:50 PM ET pass.** These don't block; the 2:33/2:50 rulings govern:
- FLOWS Story 3 step 8 (F 40) still lists Hang Time instead of Landing Moment.
- Test S3-H4 (F 108) still reads "only those four … Landing Moment is not sent". It is explicitly replaced by F 338.
- ENTITY §4 Hang Time (E 131) still says "Sent to the Flight Modeller as the fourth hand-off item".
- The ENTITY §4 Flight Fit definition still lists Hang Time among "the four hand-off items".

Offered to the PM for tidying only.

**CH9. Tests reach frames by real timeline clicks.** They use `page.mouse.click(x(f), 556)`, not the `__testingShowFrame` hook. PR #7's M23 proves a track click lands on that frame. Tests avoid clicking where a tick already sits.

**CH10. Version drift while preparing.** TASKS moved through b87d6870, 22c78990 and 5cc17955 to f1191820, FLOWS through 7d7d912f to 591122ca, and ENTITY through 15261e94 to 5e9c2c41, all within about 30 minutes. The brief pins f1191820 / 591122ca / 5e9c2c41. If any of these hashes changes before the PR opens, re-check T-05 (T 284–307) and F 354–359.
