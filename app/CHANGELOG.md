# Changelog

## A magic-link return reopens the same clip and marks (22 Dec 2026)

After Export asked for the magic link, the same tab came back to the upload screen. The clip, marks, and Hang Time were saved, but the return did not reopen them. A successful return now opens that saved editor again.

## A track of 4 points may lead the Flight Fit again (21 Dec 2026)

The Boardman clip was followed for 5 frames and then refused, because a leading track needed 8 points. The leading-track count is 4 again, the rule that fitted that clip on the 5 Dec editor. The signature tracker, the other lead checks, magic-link export, and the square mark are unchanged.

## Tracking a 4K Clip takes about a third of the time: frames are decoded in order instead of sought (6 Dec 2026)

Most of the time the Flight Modeller spent tracking a 4K Clip went on getting the frames, not on the tracking. Each frame was sought on a hidden video player: about 110 ms a frame at 4K, and every third frame at 120 fps was sought twice. On Amelia Hole 2 Shot 1 that was 6.3 of the 8.5 seconds a first Traice took.

**Frames decoded in order.** Where the browser can (WebCodecs), the Frame Reader now reads the Clip's sample table and decodes the frames it needs in order, from the key frame before each, reading only those bytes of the Clip. A frame after the one before costs about 12 ms at 4K. It paints each frame at full size on the same three canvases as before, so the tracker gets the same pictures in the same way.

**Only when the pictures are the same.** The first frame is also sought on the video player, at the same time, and the decoded frames are used only when the two are the same pixel for pixel. Otherwise, and for a Clip that is not a plain constant-rate .mp4 or .mov (variable frame rate, fragmented, rotated, HDR or 10-bit, or WebM), every frame comes from the video player as before. In this Chrome a 640 x 360 Clip is painted in slightly different colours the two ways, so it stays on the video player.

**Smaller savings, no change in what is found.** A canvas the same size as the frame is painted over rather than made again, and the picture kept around the mark is the getImageData copy itself rather than a second copy.

Nothing the tracker or the Flight Fit decides has changed. Amelia Hole 2 Shot 1, 25 marks, wrong Landing Location then the corrected one: every Tracked Ball Position, Flight Fit and Hang Time is the same as before. The first Traice takes a median 3.5 s (was 8.6 s), at most 4.2 s (was 11.7 s). About 1.6 s of that is the Flight Fit's Hang Time estimate. H1S2, Shot 3 (impact frames 160, 161, 162), H13S1 and Amelia H1 are unchanged too.

## BST: a club head can no longer lead the Flight Fit; a mark a pixel or two off finds the same ball (5 Dec 2026)

On Amelia Hole 2 Shot 1, a draw over the trees traced as a severe slice. The ball sat about 37 px below the Ball at Impact mark, in the golfer's shadow, so the ball signature came from the club head at impact. The tracker then followed four club-head points, the Flight Fit kept them and pinned sidespin at +1500. A mark 1 to 2 px away found the real ball (35 points, a draw).

**Which track may lead the Flight Fit.** A track leads only with 8 points or more, rising from the Ball at Impact mark (its first point above the mark and no farther to the side than it has risen), and with its first launch point consistent with the signature. When the signature did not come from the ball at rest (the club covered it, or nothing round sat at the mark), the first launch point must be a round spot no smaller than half and no bigger than twice the signature's radius; the ball's look in flight is then taken from that spot, and its centre is settled to the pixel. A club head is scored out on colour when the ball at rest gave the signature, and on size and rise when it did not. The tracker says whether its track may lead; the Flight Fit checks the count and the rise again.

**A small ring of seeds.** The tracker runs from the mark first. Only when that track may not lead, it tries 8 seeds around the mark (0.003 of the picture away), nearest first, and stops at the first track that may lead. Ring runs stop early once their first point is off to the side or is not ball-like. While the tracker runs, the decoded picture around the mark (a quarter of the picture height either side, half above, an eighth below; at most about 190 MB) is kept for the frames it reads, so a seed from the ring does not decode them again. On the box copy of H2S1, all 25 marks in the ±0.006 sweep give the same ball track (frames 268 to 303), every one a draw. Tracking time per mark in the browser on H2S1: median 7.2 s and worst 10.6 s (46166e0: 6.5 s and 8.5 s, with 12 of the 25 marks on the club or junk). The camera is always behind the golfer, so a track rising more sideways than up never leads.

**No track that may lead: the least-curved flight.** The landing-only flight now has no sidespin and its start line is aimed at the Landing Location (the start direction is pulled toward zero). It never sits at a sidespin bound to fit the marks.

**What is kept on the Clip.** Only a track that may lead is kept, minus the outliers the Flight Fit dropped. Anything else is not kept, so a redo tracks the Clip again. This replaces keeping a track rejected only for missing the Landing Location.

Tests: two seeded tracker scenes with a club head leaving the mark fast and upward (no ball in flight: no track that may lead; ball in flight: it is followed and leads at the first try), and three Flight Fit tests (a 4-point club-head track does not lead; a track the tracker says may not lead does not lead, however long; the landing-only flight has no sidespin and lands on the Landing Location). Existing tests are unchanged.

## BST: the ball tracker learns the ball from the Customer's own mark (5 Dec 2026)

The tracker assumed a white ball (it scored each pixel by min(R,G,B)). Golfers play yellow, green, red, pink, striped, dotted and hand-marked balls. The Ball Signature Tracker (BST) takes the ball's look from the Customer's own Ball at Impact mark, per Clip, and never from a list of designs. It looks at the frames before Impact Timing (nearest first, until two frames a few apart agree) and finds the round spot at the mark by its shape; if the club covers the ball it falls back to the impact frame. The signature is the ball's few dominant colours with their shares (Lab, up to 3), its contrast against a ring of local background, and its radius in pixels. A candidate is scored by how far it lies along the way from the background to the ball's dominant colour, with its hue within a tolerance, plus the frame-difference rise. A marking seen on only one face is tolerance, never a requirement: a candidate is never refused for a colour the signature lacks. A small or blurred ball also matches the blended tint. A backlit ball that shows as a dark speck is followed by its contrast. The launch rules stay: a candidate must rise above the mark and nothing falls before the apex. A shrinking ball narrows the search and the gate. No new Customer input.

Tests: `test/ball-signature.test.js` with a seeded scene generator (`test/fixtures/ball-scenes.js`): 12 named designs, fluorescent yellow on bright grass small and blurred, far-side markings that turn into view, and a random sample of 24 seeded balls on sky and grass at two sizes. Existing tests and thresholds are unchanged.

## Story 4: the ball track on a drive straight away from the camera (5 Dec 2026)

Jim's Everglades Hole 1 Shot 2 traced as a vertical stick on every re-trace. The ball climbs 0.08 of the picture height in the first frame; the launch window reached only 0.07, so the tracker took a blob beside the Ball at Impact mark, then followed grass and a white shoe down the picture (14 positions, y 0.66 to 0.99). The Flight Fit threw them all out and drew the landing-only flight. Three changes: (1) the launch window grows faster (0.12 of the height by the first frame), and a launch blob counts only if it has risen from the mark, so nothing beside it or below it is taken; (2) once the ball is rising, a candidate more than half a ball radius below its last position is refused, so the track cannot walk down before the apex; (3) the editor no longer keeps a track on the Clip when the Flight Fit threw it out as junk (no apex, or far off its own flight), so a redo tracks again; a sane track that only misses the Landing Location is still kept, so moving that mark refits at once. New tests: an H1S2 fit fixture (positions, not the Clip) and two tracker tests; two older synthetic tracker tests now launch the ball upward.

## Story 4: rail names wrap, then keep the end (5 Dec 2026)

The middle cut (for example "2026.…ot 1.mp4") was rejected: a golfer has to see "Hole 2 Shot 1". A name that fits on one line in the 96 px tile is shown as it is. Otherwise it wraps onto up to 2 lines, breaking at spaces (and inside a word only if that word is wider than the line). If it still does not fit, the file extension is dropped and it is wrapped again. If it still does not fit, the start is cut with a leading "…", keeping as much of the end as fills 2 lines (for example "…Amelia Hole 2 Shot 1"). The full name is the tooltip. The tile is 14 px taller (98 px, was 84) so the second line has the same gap under it as before. The Ready badge and the remove (x) stay on the thumbnail.

## Story 4: several Clips (5 Dec 2026)

Built to the PM rulings of 5 Dec 2026, 3:45 PM ET (FLOWS.md, Story 4).

**Bring in several Clips at once.** UPLOAD now takes several Clips in one go, and an Add tile at the foot of the Thumbnail rail adds more later. Each Clip is checked, its Metadata read and its Thumbnail made, one after another. The first Clip that passes opens the editor and is selected, so there is never a "no Clip selected" state. Adding Clips while working never changes the Clip in front.

**Each Clip keeps its own work.** Marks, Hang Time, Fade off after, Traicer and Marking Time belong to each Clip for the session. Click a tile to switch: there is no question, and the Clip comes back exactly where it was left (its step, frame, marks and Traice; the Traice is not made again). Only the Clip in front is decoded. Leaving a Clip pauses it, stops any ball tracking on it and lets its video go; ball tracking that was cut short is done again when the Clip comes back.

**Rail tiles.** Each tile shows the file name and the Clip's state: nothing extra (not started), the pip (in progress), Ready, or Exported. A remove (x) shows on the tile under the pointer; it asks first only if that Clip has marks. Removing the Clip in front brings the next one forward; removing the last one goes back to the upload screen. The rail scrolls when it is full.

**A Clip that cannot be brought in** stays in the rail with "Could not be brought in" and its remove (x), and the panel says "This Clip could not be brought in. Your other Clips are unaffected." The other Clips carry on.

**Export all Ready.** With two or more Clips, an "Export all Ready (N)" button sits beside Export, with "Uses N Tokens" under it before it is pressed. It exports each Ready Clip in turn as its own MP4 named after its Clip, with progress for each in the panel and on its tile. One Token per Exported Video, never per batch: a failed Export collects no Token and the rest carry on. With fewer Tokens than Ready Clips the button reads "Not enough Tokens", the line under it gives the count, and nothing is exported. The per-Clip Export is unchanged.

**Leaving the page** with marks that have not been Exported asks the browser's own "Leave site?" question. Keeping work across a reload is a later item.

## Flow v2: the drive lands on the ground; Review & Adjust replays (5 Dec 2026)

**The ball is on the ground at Hang Time** (PM ruling, option A: the Flight Modeller is physics, not a look-fit). On Jim's Everglades Hole 10 Shot 1 (a driver from behind) the fit tilted the camera until the Landing Spot sat above its horizon, and finished the ball 2.4 m in the air at Hang Time (at 4.3 s it missed the Landing Spot by 103 px and the line was dragged onto it). The rule that the ball is on the ground at Hang Time is now in effect hard (500 per square metre against squared picture pixels, was 2), so the ball on the ground at Hang Time is pictured on the Landing Spot and the fitted camera tilt always puts the Landing Spot on the ground, below the horizon. The search walks twice as far (240 steps) to reach that flight. On H10S1 at 4.3 s and 5.5 s the ball is within 3 cm of the ground at Hang Time and the physics lands within 1 px (4K) of the mark, with nothing left for the blend to close. A new regression test holds H10S1 to: on the ground and below the horizon, endpoint within 2% at Hang Time, rise then fall, no kink near the landing, apex at least 10% of the picture above the landing.

**Review & Adjust replays.** After any change (a mark released or nudged, Impact Timing stepped, Hang Time or Fade off after changed), once the presses stop the preview plays from Impact Timing through the landing, Fade off after and the fade, and pauses on the frame where the Traice has completely gone (or the Clip's last frame). The marks and their tabs are hidden while the preview plays and come back when it is paused.

**Progress in the panel only.** The "Working out your Traice…" box over the picture is gone; the panel's progress bar is the one place it shows.

**Panel.** The 'Drag to move' graphic is gone, with no slot left in its place: the right panel holds only the short instruction text for the step (PM, 5 Dec 2026: no graphics in the panel for now). The note now reads: "To change the impact frame, select the ball mark and step with < >. To make the flight longer or shorter in time, change Hang Time."

**Clip rail.** The label under the Thumbnail is the Clip's file name, cut with an ellipsis to the tile's width (was "Thumbnail"). The Token balance stays in the header at the top right.

**Upload screen.** "Upload your shot clips to start." and "Works best with clips trimmed to one shot."

## Flow v2: tabs, Review & Adjust (5 Dec 2026)

The editor follows the Graphic Designer's editor v2b mockup (`editor_v2b.png`): the four tabs sit on the top edge of the picture, and the tabs, the picture and the tools row are one framed unit between the Thumbnail rail and the panel. The header has only the TrAIcer wordmark and the Token balance. Each tab shows done (tick), current (Ice) or not yet (dimmed), and a done tab can be opened again to redo its step. The Export tab stays dimmed (not yet) on Review & Adjust; when an Export starts it becomes the current tab and shows the progress.

1. **Ball at Impact.** One click on the ball sets Initial Ball Position and Impact Timing (the frame on show) and goes straight to Landing Spot. No confirm button.
2. **Landing Spot.** One click sets Landing Location and goes straight to Review & Adjust, which makes the Traice.
3. **Review & Adjust** (was Watch). It adjusts only these: drag either mark (Initial Ball Position, Landing Location) to move it; select the ball mark and step frames with ‹ › to move Impact Timing one frame at a time; Hang Time; Fade off after. Grabbing a mark shows the frame it was placed on and a round 2× magnifier on it. Every change makes the Traice again at once, at the same Hang Time and from the positions the Flight Modeller already has, without tracking again (about 50–80 ms). "Fix the ball track" is gone: the track is the Flight Modeller's own, and with too few positions it makes the landing-only flight. The track dots are no longer shown. The panel says: "Drag a mark to move it. The Traice redraws when you let go." and "To change the impact frame, select the ball mark and step frames with < >. If the flight looks short or long, change Hang Time."
4. **Export.** One primary button, Export, at the right end of the tools row, with what it uses under it ("Uses 1 Token", or "Unchanged: uses no Token"). It starts the Export straight away, as the Export tab does.

**Marks** (the designer's `mark_drag` close-up). A placed mark is a thin ring with a hollow centre and a 1 px crosshair with a gap at the point, each on a white under-stroke; nothing solid sits on the marked point, and the move icon is gone from the middle. Landing Location is red #FF5C76; Initial Ball Position is the same design in Ice #2EE8FF. On Review & Adjust a small move tab sits outside the ring at its bottom right. Pressing the tab, or the ring, opens a round 2× magnifier (148 px) centred on the mark, with the same hollow crosshair at its centre; the tab then rides on the magnifier's rim with the pointer drawn on it (the system pointer is hidden during the drag), so nothing covers the lens. The mark moves with the pointer by the same amount, so it never jumps and stays at the lens centre; the release places it and makes the Traice again. With a mark selected, the arrow keys move it by one pixel of the source picture (at 4K, a fifth of a screen pixel) and the Traice is made again once the presses stop; the arrow keys do not step frames then. Ball at Impact and Landing Spot's magnifier uses the same hollow crosshair.

**Fade off after** (1.0 s, 0 to 3 s): how long the Traice stays after it lands before it fades out over half a second, in the editor and in the Exported Traicer. Changing it makes a new Traicer for the Token rule.

Below the picture there are only the player (frame back, play/pause, frame forward), the scrubber, the frame number, Hang Time and Fade off after, and Export. The Sound toggle is gone: the editor plays with sound, and if the browser refused sound for an automatic play, the Customer's own Play turns it on. All of TrAIcer's words (instructions, Export reasons and errors, the line after a save) are in the panel on the right. The Thumbnail shows "Ready" once its Clip has a Traice.

**Frame count.** The player now counts the frames the Clip presents, inside its edit list, as the Exporter and ffprobe do; the Amelia Hole 1 Shot 1 Clip shows 1382 frames (as ffprobe counts), not its 1465 samples, and the synthetic trimmed test Clip 126, not 128.

**Tokens after a save.** The 08:52 report: the first Export took 1 Token, and the line then shown ("Another copy of this Traicer, unchanged, does not use a Token") was about the next Export, not the one just made, so it read as if no Token had been taken. Now the line after a save says what that Export used ("Exported. 1 Token used." or "Exported an unchanged copy. No Token used."), from the same decision that collected the Token or did not. The line under the Export button says what the next Export would use.

**Export under screen recording.** While a Mac records its screen, its hardware encoder can drop to 2–3 frames a second without stopping. The Export now watches how many frames the encoder gives back over the last 3 s of visible time; below half the Clip's frame rate, with frames waiting, it changes to the software encoder and stays on WebCodecs, never the play-through path. It starts again from frame 1, because an MP4 holds one H.264 description and the two encoders' differ. The change, when it happened, at which frame and the measured rate are in the "Export stats:" line. The probe page takes `&hwencoder=slow` (holds each hardware encoder output 400 ms, about 2.5 fps) and `&hwencoder=off` (no prefer-hardware); see the README.

## Flow v2: four steps

`export-probe.html` (not linked from the app) runs the real Export on one Clip with a default Traice and shows the full Export stats; see the README for the commands.

The Marks rail is gone. The editor walks the Customer through four steps, shown as a header across the top bar: 1 Ball at impact, 2 Landing, 3 Watch, 4 Export. A checked step can be opened again; a step not yet reached cannot.

1. **Ball at impact.** Step to the first frame where the ball has been struck and click the ball. "Set ball at impact (frame N)" sets Initial Ball Position and Impact Timing together. Marking Time starts here.
2. **Landing.** Click where the ball landed. "Create Traice" is enabled once Landing Location is set; Hang Time is not asked for. Nothing goes to the Flight Modeller before Create Traice.
3. **Watch.** The Flight Modeller tracks the ball from the frame after Impact Timing (progress shown as "Making your Traice… N%"), fits the flight, and plays the Traice from Impact Timing. The tracked positions show as dots. Hang Time is estimated from the track and Landing Location and shown as "Hang Time (estimated)", 0.1–10 s in 0.1 s steps; changing it fits again and redraws, and the label becomes "Hang Time". When fewer than three positions are tracked, or the Customer chooses "Fix the ball track", the Customer clicks the ball, one frame per click, then "Done – ball no longer visible", and the flight is fitted again. Three positions are fewer than the four a track-led fit needs, so three clicks fit by the marks fallback.
   While the timeline is dragged on any step, the picture follows the drag. On Ball at impact the crosshair and magnifier stay hidden during the drag, as on Watch.
4. **Export.** "Continue to Export" at the end of Watch starts the Export straight away, the same as "Export (1 Token)" at the top right: the save dialog, then a percentage while it runs. "Export (1 Token)" shows when the Export would use a Token. Token and copy rules are unchanged. The Export makes every frame the Clip presents, at its frame rate, with its sound. In Chrome and Edge the save dialog opens on the click; closing it exports nothing and takes no Token. If the Export does not finish, one line says so and that no Token was taken. When the browser cannot decode the Clip frame by frame, the Export plays the Clip silently in the background and takes each frame as it is shown, reading any frame it misses on its own, so no frame is dropped or repeated. The Export keeps going at full speed when the tab or window is in the background: it is driven by the decoder and encoder themselves, not by timers, and while the page is hidden the fallback reads each frame by seeking. The hardware decoder and encoder are asked for first. Step 4 shows only the Export's progress; the old line telling the Customer to press the button at the top right is gone, because the Export is already running.

The one Style is now warm (red-orange at impact to yellow at the apex), tapers with distance, and has a soft glow, with no markers. The Exported Traicer draws the same animated Traice as the editor.

## Physics flight and Hang Time

The Traice is now a real ball flight, not a smooth arc drawn on the picture. Gravity, air drag and spin lift act on a golf ball (mass 0.04593 kg, diameter 0.04267 m, air about 1.2 kg per cubic metre). The flight is stepped in small slices with RK4. A locked tripod camera, down the line behind the golfer, is a pinhole. Its height, pitch, field of view and the ball's distance at impact are fitted with the launch, so the flight lands in the picture.

The Customer marks Initial Ball Position, Impact Timing and Landing Location, and types a Hang Time. There is no Landing Moment mark. Hang Time is empty until it is entered. It steps by 0.1 s, from 0.1 s to 10 s. Landing Location does not change it. Export stays unavailable until all four are set. Changing Hang Time fits the flight again, and that Traicer Exports as the next version for 1 Token. The other Token, copy, and unavailable-Export rules are unchanged.

While Initial Ball Position or Landing Location is being placed, a magnified bubble follows the pointer. It is the Clip's own shape, sampled from the video frame, with a thin crosshair, and it hides when the pointer leaves the picture. The left and right arrow keys, and the ‹ › buttons, move exactly one frame when the Customer is not typing in a field.

### The track leads

The ball is tracked from the frame after Impact Timing until it is no longer found, or it leaves the picture. The tracker looks for a small white blob that is new against both of the two frames before it. Until two points are found it searches a launch window that grows upward from Initial Ball Position. After that it searches around a constant-velocity prediction. It stops after three frames in a row with no ball.

A tracked point is dropped only when it is far from a local curve through its neighbours. One stray point does not take its fast neighbours with it.

When at least four points are kept, the physics is fitted to the tracked points only. Launch speed is held to 30–80 m/s, launch angle to 5–25°, and backspin to 1,500–9,000 rpm. Camera height (0.5–2 m) and pitch (−15° to 15°) are fitted. The lens is fixed at a 70° vertical field of view. That is an assumption for the DJI Osmo Action 5 Pro at 16:9, Standard (Dewarp) framing, because DJI publishes only the 155° diagonal. The fit also asks that, in the 3D flight, the ball peaks after the middle of the Hang Time and comes down more steeply than it went up.

After the last tracked frame, the Traice blends smoothly to Landing Location, arriving there on the landing frame (Impact Timing plus Hang Time). Position and direction are continuous where the blend starts, so there is no kink. If nothing usable was tracked, the flight is fitted from Initial Ball Position to Landing Location over the Hang Time, as before.

### Every Traice is a believable flight

Before a Traice is shown it is checked. The ball must rise above both Initial Ball Position and Landing Location, the flight itself must come down within 5% of the picture height of Landing Location, and any tracked or clicked positions it follows must lie within about 2% of the picture height of it. An estimated Hang Time stays between 2 s and 8 s when Landing Location is well up the picture (a shot down range), or between 1 s and 8 s for a nearer landing; it never goes below the last tracked frame. If the check fails, the positions are set aside and the flight is fitted from Initial Ball Position, Landing Location and Hang Time alone (4.5 s when it is estimated). A short track stuck near the golfer, or clicks in the sky from "Fix the ball track", can no longer give a 0.2 s Hang Time or a flat line to the landing. The Landing Location is the golfer's mark and wins: when the track comes down more than 5% of the picture height away from it, the landing-only flight is shown (PM, 4 Dec 2026).

Each fitted value carries its unit (m/s, degrees, rpm, m, s, picture px). The e2e run writes them to `summary.json`, along with the fit mode, the tracked and dropped points, the last tracked frame, and the 3D apex time against mid Hang Time. Its defaults are now Impact Timing 318 and Hang Time 2.3 s.

### Marking Impact Timing

The "Mark this frame" button is gone. With the Clip paused, clicking the Impact Timing row marks the frame on show. Clicking it again on a marked frame only selects it. The Landing Location row moved up into the gap below Impact Timing.

## T-01a — Empty state (Screen A)

### What this added

Screen A of Shot TrAIcer, the customer-facing web app. It is the empty state: the Customer has not handed in a Clip or a Batch. The page is a fixed 1280×800 Night surface (`#071526`) with no page scroll.

What the Customer sees, and nothing else:

- The TrAIcer wordmark, live text, in the top bar. "Tr" and "cer" are white. "AI" is `#2EE8FF`. It is not a link and it is not a button.
- A 1px rule under the top bar, `#16344A`.
- A dashed hand-in target. It is drawn only. It does not take a drop and it does not open a file picker.
- The upload icon, in `#2EE8FF`.
- The main line: "Load up your shot clip(s) to start traicing".
- The smaller, lighter subtext: "It's most optimal to just load videos of your trimmed shot(s)".
- A button labelled UPLOAD.

Rajdhani Bold and the Inter variable font are self-hosted in `fonts/` (SIL Open Font License). The page does not load fonts from the network.

### What was deliberately not built

UPLOAD does not navigate, does not open a file picker, and does not change the screen. The next screen is the editor. That screen is not drawn and not approved, so it is not here.

Also not built: screen B, screen C, handing a Clip in, drag-and-drop, the Importer's check, Metadata, mark order, a Batch, Tokens UI, Export, auth, and a backend. There is no script on the page. Nothing collects a Token.

### Test E1 and Test C1

Command, from the repo root, with Google Chrome installed:

```
npm install
npx playwright test
```

Result: 1 passed (`tests/screen-a.spec.js`, about 2.8s). The test opens the app at exactly 1280×800 and checks:

- The only live strings are the wordmark "TrAIcer", the main line, the subtext, and "UPLOAD". The subtext apostrophe is the straight quote.
- The wordmark is one text node with three spans, and it is not a link or a button. Clicking it stays on Screen A.
- The target, icon, and type use the approved coordinates and colours.
- There is one button, UPLOAD. Clicking it, and pressing Enter and Space on it, does not change the URL or the Screen A markup. No file picker opens. A drop on the dashed target does not change the markup.
- No Token is collected. localStorage, sessionStorage, and cookies stay empty. The page text does not contain "token". Clicking UPLOAD sends no request. There is no script, form, file input, or video.
- The screenshot written to `proof/screen-a-1280x800.png` is 1280×800.

That is the E1 proof (Screen A as drawn, and the locked message) and the C1 proof for this state (no Token collected).

### Comparison with the approved PNG

`proof/screen-a-1280x800.png` was compared, pixel for pixel, with the approved crop `s3_f01_A_upload.png`. The copy matches. There is no wrong word, and the button says UPLOAD.

These measured bounds match the PNG:

- The top rule is the single row y=55, colour `#16344A`.
- The upload icon's painted bounds are x=617–662, y=273–318.
- The main line's white-pixel bounds are x=336–943, y=371–401.
- The button bounds are x=566–713, y=468–515 (148×48).

Three differences, and why they are there:

1. Below the top bar, the PNG's night colour measures (13, 22, 38), not `#071526` (7, 21, 38). The same shift appears when this Chrome draws the original design-sheet SVG, and it comes from that sheet's window drop shadow. The ticket says not to add that shadow. The app uses Night `#071526`. The hand-in fill follows from that: the PNG's interior is about (13, 30, 47), and the app's is about (8, 29, 46), which is `rgba(46,232,255,0.04)` over `#071526`.
2. The PNG's outer corners and bottom edge include the design-sheet window stroke (rounded, `#16344A`). The app is the flat 1280×800 Night surface, so that frame is not drawn.
3. Antialiasing of the live text and of the 1.75px dashed stroke differs from the PNG in the same way this Chrome's own drawing of the original SVG differs from the PNG. A fully covered dash pixel in the app is `#1AD6F5` (26, 214, 245). The same pixel in the PNG is about (25, 189, 218). Headline, icon, and button geometry still match.

Against this Chrome's drawing of the original panel, that comparison differed by the omitted window frame and the shadow tint. The line at y=720 was still drawn then. It is a design guide, not Customer UI, and it is removed in the note below. No line of copy is different, and no control was added that the frame does not show.

### Live browser check (30 Nov 2026, 9:03 AM ET)

The app was opened in Google Chrome on the desktop at http://127.0.0.1:4173/. The desktop capture was 1920×1200. Under the Chrome chrome, the page surface was measured as the fixed 1280×800 Screen A at 1:1 pixels (page top at y=87 in that capture, width x=0–1279). It does not scale down. Extra Night around it is the body background outside the 1280×800 app, because the window was larger than the app.

Live text exactly: wordmark TrAIcer (AI in Ice); main "Load up your shot clip(s) to start traicing"; subtext "It's most optimal to just load videos of your trimmed shot(s)"; button UPLOAD. No other text, controls, Clip, Traicer, Token, Credit, or Export on screen.

Measured on the live page vs the approved SVG coordinates: top rule y=55, x=0–1279, #16344A. Dashed target top dash y=137, bottom y=637–638, x about 121–1159. Button fill about x=567–712, y=469–513 (approved rect x=566 y=468 w=148 h=48). Upload icon present at the approved place.

Clicked the wordmark: URL stayed http://127.0.0.1:4173/, no new page or tab, screen unchanged, pointer was a text cursor. Clicked UPLOAD once: URL unchanged, no file picker, screen unchanged, no new text, no Token/Credit/Export. Clicked the dashed target away from the button: nothing changed, no file picker.

Pixel compare of the live 1280×800 crop to the proof at that time was the same drawing. Versus s3_f01_A_upload.png, the only differences at that check were the three already listed: design-sheet window drop shadow tint, design-sheet rounded window stroke, and text/dash antialiasing. The line at y=720 was still on the screen then. No layout was added.

Test E1: pass for this empty state. Test C1 for this state: pass (no Token collected).

Not built, still: anything after UPLOAD, the editor, screen B, screen C. T-01 was not started.

### Design guide removed from Screen A

The faint dashed line at y=720 was removed. FLOWS.md Test E1, updated 30 Nov, says it is not Customer UI and is not part of this test. The Designer notes (NOTES.md and gen_s3_f01.py) say it is a design guide: nothing in the product UI sits below that line, and the label lives outside the app window. In the design SVG it is `minimum-viewport-guide-a`.

The window drop shadow and the rounded window stroke `#16344A` were not added. They are sheet chrome. The Night surface is unchanged: `#071526` at a flat 1280×800.

Copy, button, icon, dashed hand-in target, type, wordmark, colours, coordinates, and behaviour are unchanged. UPLOAD is still an inert button and does not navigate.

Playwright was re-run at 1280×800. Result: 1 passed (`tests/screen-a.spec.js`, about 1.3s). The test asserts `#viewport-rule` is absent and that no line is drawn at y=720. `proof/screen-a-1280x800.png` was replaced. The row at y=720 is Night `#071526` (7, 21, 38), with no Ice dash. Against the previous proof, the only changed pixels are that line: rows y=719 and y=720, where the 1px stroke had been centred. Wordmark, copy, button, icon, and hand-in target pixels are unchanged.

Test C1 for this state still passes. No Token is collected.

### Live browser check after the design guide was removed (30 Nov 2026, 9:13 AM ET)

The same app (commit a51019a, served from the PR files at http://127.0.0.1:4173/) was opened in Google Chrome on the desktop. A tab that was still showing the previous page still had the y=720 line until the address was loaded fresh. After a fresh load of http://127.0.0.1:4173/, that line was gone.

The desktop capture was 1920×1200. Under the Chrome chrome (page top at capture y=87), the page is the fixed 1280×800 Screen A at 1:1 (page x=0–1279). Extra Night around it is the body background, not app layout. No rounded window frame and no drop shadow were drawn.

Page rows y=719, y=720 and y=721, x=0–1279, are uniform Night. In the capture that Night reads about (6, 22, 37), which is the capture rounding of `#071526` (7, 21, 38). Capture rows 804–811 across the page width are the same, with no Ice dash. The approved crop still shows the guide at y=720 because that crop includes the design sheet; the app does not draw it.

Live text exactly: wordmark TrAIcer (Tr and cer white, AI Ice); main "Load up your shot clip(s) to start traicing"; subtext "It's most optimal to just load videos of your trimmed shot(s)"; button UPLOAD. Upload icon and dashed hand-in target present. No other controls, Clip, Traicer, Token, Credit, Export, editor, or file picker on load.

Clicked the wordmark, then UPLOAD, then the dashed target away from the button. After each click the URL stayed http://127.0.0.1:4173/, still one tab, no file picker, screen unchanged except the mouse cursor. No Token, Credit, or Export text appeared.

Playwright proof vs the previous proof: the only changed pixels are rows y=719 and y=720, now Night `#071526`. Copy, button, icon, and target pixels are unchanged.

Test E1: pass for this empty state, with the y=720 design guide not drawn. Test C1 for this state: pass (no Token collected).

Not built, still: anything after UPLOAD, the editor, screen B, screen C. T-01 was not started. PR remains open and unmerged.

### T-01 — Editor after UPLOAD

On first load the Customer still sees Screen A. Activating the existing UPLOAD control (click, Enter, or Space) shows the editor. It does not open a file picker. Reloading the page shows Screen A again. Nothing is stored. The drawn UPLOAD control is the same, and Screen A pixels are unchanged (`proof/screen-a-1280x800.png` is the same file, 0 differing pixels).

What the Customer sees on the editor, as drawn: the TrAIcer wordmark; one Thumbnail in a column left of the Clip, labelled Thumbnail; Jim's Amelia Hole 1 Shot 1 still in the Clip window, as a stand-in only, with the ball and club left in the picture; a timeline with a play mark and a playhead, and no timecode; the four marks, each with an empty ring and "Not marked yet"; and Hang Time with the sentence "Worked out from Impact Timing and Landing Moment when both are marked." Layout and on-screen copy are as drawn. They are still proposed and cheap to iterate. They are not locked product UI.

Clicks on the wordmark, the marks, the rings, the timeline, the playhead, the Thumbnail, and Hang Time do not place a mark, play, seek, or change the screen.

Not built: a file input, a file picker, a drop zone, the Importer's check, Metadata, placing a mark, playback, seeking, a timecode, a Hang Time number, a slider, Token, Export, screen B, screen C, a back button, or a place that keeps the Clip. T-02 was not started. The check is not treated as already run.

Playwright at 1280×800 in Chrome: 2 passed (`tests/screen-a.spec.js` and `tests/editor.spec.js`, about 1.9s). Test E1 still passes for the empty state on first load. There is no y=720 line. UPLOAD does not open a file picker. Test S3-Editor passes for the editor after UPLOAD: the live strings are only the ones on the frame, one Thumbnail and not Preview, four empty rings, the Hang Time sentence with no number and no slider. Test C1 for this state passes. No Token is collected. The editor proof is `proof/editor-1280x800.png`.

Versus `s3_editor_app.png`, the y=720 design guide is not drawn. That row is Night `#071526`. The sheet's rx=10 window rounding and window stroke are not drawn. The corners are Night. Those are sheet chrome, left off on purpose. After ignoring that guide and those corners, Night areas match. The still and the Thumbnail differ by small amounts, often 1 to 8 in the channel sum, which is JPEG rasterization. Live text differs in antialiasing from the crop the same way this Chrome's drawing differs from the design-tool PNG.

Versus this Chrome drawing the product SVG itself: 1,022,294 of 1,024,000 pixels match. 1,280 of the rest are the guide line, which the app does not draw. 132 are the outer window rounding. 294 interior pixels differ by at most 10, on the scroll thumb, the empty rings, and the playhead edge.

### Live browser check of T-01 (30 Nov 2026, 11:54 AM ET)

The app at commit 32d3209 was served from the PR files at http://127.0.0.1:4173/ and opened fresh in Google Chrome on the desktop. The desktop capture was 1920×1200. The page sat at 1:1 under the Chrome toolbar (page top at capture y=87, page x=0–1279). Extra Night around it is the body background outside the 1280×800 app.

On first load the Customer saw Screen A only, with the exact copy: "Load up your shot clip(s) to start traicing", "It's most optimal to just load videos of your trimmed shot(s)", and UPLOAD. There was no editor and no file picker.

One click on UPLOAD showed the editor. No file picker opened and the URL stayed http://127.0.0.1:4173/. The live text was exactly: TrAIcer, Thumbnail, Marks, By eye on this Clip, Initial Ball Position, Impact Timing, Landing Moment, Landing Location, Not marked yet (four times), Hang Time, and "Worked out from Impact Timing / and Landing Moment when both / are marked." There was one Thumbnail in the column left of the Clip, with Jim's Amelia still as a stand-in in the Clip window. The timeline had a play mark and a playhead and no timecode. There were four empty rings, no Hang Time number, and no slider. No Token, Credit, Export, or Preview appeared.

Then each of these was clicked once: the wordmark, the four mark names, the four rings, the play mark, the playhead, the timeline track, the Thumbnail, and the Hang Time title. After every click the editor was unchanged. No mark was placed, nothing played, the playhead did not move, the URL did not change, and no file picker opened. A fresh reload returned to Screen A.

The page row y=720 was uniform Night on both screens, so the design guide is not drawn. Versus the Playwright proofs, the live page showed the same layout. The only differences were text antialiasing, compression of the capture, and the mouse cursor.

Test S3-Editor: pass. Test C1: pass, no Token collected. Test E1 still passes on first load. T-02 was not started. The PR stays open and unmerged.

### T-04 — Marking Assistant works out Hang Time

The Marking Assistant works out Hang Time for one Clip and records it on that Clip, in memory only. Hang Time is the time from the Impact Timing frame to the Landing Moment frame. Frame 1 is the first frame and its time is 0. The Clip's frame timing is an input: a frame rate as a rational, such as 120000/1001, or the time of each frame. The Clip's video is not modified. Nothing is stored after the page is gone, and nothing is sent on.

The spec says round to the nearest 0.1 s. A true halfway value, .x5, goes up. That half-up choice is noted because the spec only says "nearest". The rounding is done with integer arithmetic so a halfway value is not lost to floating point. At 120 frames per second, a 30-frame gap of 0.25 s becomes 0.3 s, and a 6-frame gap of 0.05 s becomes 0.1 s. A gap above 10 s is kept as worked out. There is no 10 s cap and no extra 0.1 s step.

Hang Time is not worked out until both Impact Timing and Landing Moment are on that Clip. Initial Ball Position and Landing Location do not change it. Moving either timing mark works it out again. Clearing either leaves no Hang Time. If Landing Moment is at or before Impact Timing, there is no Hang Time.

This is not on screen yet. T-03 is what shows marking. The editor and Screen A are unchanged.

Tests: `node --test test/marking-assistant.test.js` — 13 passed, 0 failed. `npx playwright test` — 2 passed, 0 failed. S3-H3, U8, the marking rule, and C1 are in that node run. Screen A and the editor still pass.

### T-03 — Marking the four marks on one Clip

The Customer marks one Clip by eye. UPLOAD still opens the editor and still does not open a file picker. A reload returns to Screen A. Nothing is stored.

The four marks are Initial Ball Position, Impact Timing, Landing Moment, and Landing Location. Initial Ball Position and Landing Location are points on the picture. Each one stays drawn on every frame. Impact Timing and Landing Moment are frames, counted from Frame 1. The Customer can mark them in any order. Placing a mark again, or Move, puts that mark in the new spot. Clear removes it. Escape, or a click away from the selected mark, ends the selection. Clicking the row that is already active changes nothing.

The play triangle and the Pause/Play word both play and pause the Clip. The Clip plays with sound; the Sound on / Sound off toggle beside Pause/Play mutes it, and if the browser refuses play with sound, play starts muted and the toggle shows Sound off. Playback stops on the last frame. Dragging the timeline scrubs: the playhead and frame number follow the pointer at once, the picture jumps to the latest position with one seek at a time (skipping the frames passed over), and letting go shows that exact frame. "Mark this frame" is shown only while the Clip is paused and the active moment-mark is not already on the frame being shown.

Hang Time is worked out only by the Marking Assistant, to the nearest 0.1 s. The card shows the sentence until both Impact Timing and Landing Moment are marked and Landing Moment is after Impact Timing. Then it shows the number, such as "2.4 s". If Landing Moment is before Impact Timing, or on the same frame, there is no number, the sentence stays, and the editor shows "Landing Moment is before Impact Timing in this Clip."

The Clip plays from `media/clip.mp4` when that file is present. For this proof the frame rate is 120000/1001 and there are 1382 frames. The file is not committed. If it is missing, the Clip window shows the same still as before and there is no video. The tests build a synthetic Clip while they run, check the burned-in frame code, and delete that file when they created it.

Not on this screen: Token, Credit, Export, Traice, Metadata, Preview, Batch, detection, or a saved mark. State 5b is not built. T-02 and T-05 were not started.

A live check found six holes, now closed. Clicking a moment-mark's diamond selects it and leaves the frame where it was; the timeline no longer treats that click as a scrub. Escape or a click away ends the selection. The diamond is a button only while that mark is on the timeline. Every frame's place on the timeline maps back to that same frame. Playback stops on the last frame, paused, and does not start over. After a scrub, a step, or Mark this frame, the picture catches up to the frame in the indicator, and a burst of › or ‹ clicks moves one frame per click from the frame asked for, not from wherever the picture still is. One click on UPLOAD opens the editor even while the Clip is still loading.

### T-05 — The hand-off to the Flight Modeller

When Initial Ball Position, Impact Timing, Landing Moment and Landing Location are all on the Clip, the Marking Assistant sends one hand-off to the Flight Modeller. A spot goes as fractions of the picture. A moment goes as a frame number, counted from Frame 1. Nothing is sent as seconds. The Clip goes as a reference to `media/clip.mp4`, not as a copy, and the Clip is not modified. Hang Time goes unrounded. The number on the card is still rounded to the nearest 0.1 s when it is shown.

Nothing is sent while any mark is missing, while Landing Moment is at or before Impact Timing, or while the Clip file is not there. A later change sends one new record. Clear does not take back a record already sent. The Flight Modeller only keeps what it receives, in memory, for this page. The Customer sees no new control, word or message. A reload still returns to Screen A.

### T-09a — Marking Time for a Clip

Marking Time is recorded with the Clip. It is the Customer's aggregate time on that same Clip, from the first mark placed on it. That first mark may be Initial Ball Position, Impact Timing, Landing Moment or Landing Location. No mark is first by rule.

It counts only while that Clip is in front of the Customer and the TrAIcer page is visible. It does not count while the tab is hidden or the window is minimised. Clearing a mark, or clearing every mark, keeps the start, and the count goes on while the page is visible. The record is for the session only. A reload returns to Screen A, and UPLOAD again starts afresh. It does not include upload. Upload belongs to Intake. It has no target. It does not end on this ticket. The end at the first Render is T-09b.

Nothing is shown to the Customer. No control, word, number or message was added. Marking Time is not sent to the Flight Modeller and it is not written to the console.

`node --test test/*.test.js`: 28 passed, 0 failed. `npx playwright test`: 48 passed, 0 failed. The new checks are `test/marking-time.test.js` and `tests/marking-time.spec.js`. Screen A, the editor, marking and the hand-off still pass. Proof is in `proof/t09a/`.

### T-02a — The Customer loads their own Clip

UPLOAD opens the browser's own file chooser, for one file. There is no TrAIcer-drawn picker and no new screen. Choosing nothing leaves Screen A as drawn. While the Clip is read, Screen A stays exactly as drawn. When the Clip is ready, the editor opens with that Clip in the Clip window. The Thumbnail is the first frame of that Clip, in the tile that was already drawn.

The frame rate and the frame count come from the Customer's Clip. They replace the built-in 120000/1001 and 1382 of the old proof Clip. For a Clip whose frames are not evenly spaced, the file's stated average frame rate is what the timeline and Hang Time use. The Clip file itself is not modified. Nothing is stored, and nothing is sent. A reload returns to Screen A with no Clip. There is no Token.

If the browser cannot play the Clip as handed in, Screen A stays as drawn and nothing else happens. A playback copy is not made in this build. The place where a copy would be made is an empty function that returns no copy, so a method can be added later without reworking Intake. That narrows the line that calls for a local playback copy until a copy method is chosen. It is reversible.

Not on this screen: the Importer's check, Metadata, the "can't be read" line, a waiting state, a Batch, Add, delete, a second Clip, Export, Style, Traice, or Flight Fit.

`node --test test/*.test.js`: 40 passed, 0 failed. `npx playwright test`: 60 passed, 0 failed. The new checks are `test/clip-intake.test.js` and `tests/intake.spec.js`. Screen A, the editor, marking, the hand-off and Marking Time still pass, now on the Customer's Clip. Proof is in `proof/t02a/`. No video file is committed.

### T-02b — The Importer checks the Clip and records its Metadata

Before the editor opens, the Importer checks the Clip. The check passes when the file can be read as a video and the browser can play it as handed in. A playback copy is still not made. If the check fails, Screen A stays and one line appears directly under UPLOAD: "This Clip can't be read. Try another video file." The line uses the same hint style as the editor (Inter, 12px, weight 400, `#C9D8E3`). Choosing another file removes the line at that moment, before the new file is read. Cancelling the chooser leaves the line where it is. A second file that also fails shows the line again, and there is still only one. There is no Token.

When the check passes, Metadata is recorded with that Clip. Metadata is the frame rate, the frame count, the duration, and the picture size. The frame rate and the frame count are the same values T-02a already kept on the Clip. The duration is the length stated in the Clip's timing header. The picture size is the width and height the browser shows, with any rotation already applied. Metadata is not shown anywhere on the editor, and it is not written to the console. There is no second kind of Metadata for the Traicer. The picture size sent on with the four marks is this same picture size.

Not built: a playback copy, in-browser transcoding, a waiting state, a Batch, Add, delete, a second Clip, Export, Style, Traice, or Flight Fit.

`node --test test/*.test.js`: 41 passed, 0 failed. `npx playwright test`: 65 passed, 0 failed. Screen A on first load is unchanged. The new checks extend `test/clip-intake.test.js` and `tests/intake.spec.js`. Proof is in `proof/t02b/`. No video file is committed.

### T-06a — The Flight Modeller tracks the ball from the Customer's seed

When the four marks are on the Clip, the Flight Modeller follows the ball from the Customer's Initial Ball Position and Impact Timing. It reads the Clip as handed in, at full picture size, one frame at a time. It stops at the first frame where the ball is no longer visible, and it never runs past the Landing Moment frame. The spots after the ball disappears, fitted to the Landing Location, are the next ticket.

The track is the Flight Modeller's own working data. It is not a mark. It is not shown to the Customer. It does not change the Clip, and it does not change the four marks. A newer hand-off abandons the older run. Nothing new is written to the console. The line "Flight Modeller received" is unchanged.

If the ball is never visible after the seed, the track is empty. One missed frame is tolerated. Two missed frames in a row mean the ball is no longer visible. A search window that has left the picture stops the track there.

Not built: the Flight Fit to the Landing Location, the Traice, the Renderer, or the Exporter.

`node --test test/*.test.js`: 48 passed, 0 failed. `npx playwright test`: 67 passed, 0 failed. Screen A on first load is unchanged. The new checks are `test/ball-tracker.test.js`, `test/flight-modeller.test.js`, and `tests/ball-track.spec.js`. Proof is in `proof/t06a/`. No video file is committed.

### T-06b — The Flight Modeller best-fits the Flight Fit

When the ball track has settled, the Flight Modeller best-fits one Flight Fit for that Clip and records it with the Clip. The Flight Fit is one point on the picture per frame, from the Impact Timing frame through the Landing Moment frame. The first point is the Initial Ball Position. The last point is the Landing Location, on the Landing Moment frame. Between those, the curve rises and then falls as one smooth arc, with a single highest point. A longer Hang Time between the same two spots lifts that arc. Where the ball cannot be seen, the same curve carries the flight through to the Landing Location. There is no Customer shape input. The Customer sees nothing new. The four marks stay as the Customer marked them. Landing Location stays a Customer mark. The Clip is not modified.

The Flight Fit replaces any earlier Flight Fit for that Clip. It is given to the Renderer through `onFlightFit`. A run that a newer hand-off has already replaced does not emit. Nothing new is written to the console.

If the ball is not seen after Impact Timing, the Flight Fit is made from the hand-off alone: Initial Ball Position, Landing Location, Impact Timing, Landing Moment, and Hang Time.

Not built: the Traice on the picture, the Renderer, or the Exporter.

`node --test test/*.test.js`: 52 passed, 0 failed. `npx playwright test`: 70 passed, 0 failed. Screen A on first load is unchanged. The new checks are `test/flight-fit.test.js` and `tests/flight-fit.spec.js`. Proof is in `proof/t06b/`. No video file is committed.

### T-07 — The one default Style, kept with the Clip

v1 has one Style. There is no pick and no Style control. The Customer sees the same editor as before. The Style is recorded with the Clip when the editor opens, and it is the Style the Renderer will use for that Clip's Traicer. Nothing is stored, and a reload still returns to Screen A.

The default Style is one solid line in the brand accent colour. It is drawn as three stacked strokes, glow underneath, then the accent stroke, then a white core on top. Caps and joins are round. The widths are set for the 768×432 Clip window and scale with the shorter side of the picture as it is drawn. In that window a 16:9 Clip is scale 1. A 3840×2160 Traicer is scale 5. A 1080×1920 portrait Traicer is scale 2.5.

Not built: a Style control, a second Style, the Traice drawn on the editor picture, the Renderer, or the Exporter.

`node --test test/*.test.js`: 55 passed, 0 failed. `npx playwright test`: 75 passed, 0 failed. Screen A on first load is unchanged. The new checks are `test/style.test.js` and `tests/style.spec.js`. Proof is in `proof/t07/`. No video file is committed.

### T-08 — The Renderer shows the Traicer

When the four marks are on the Clip, the Renderer draws the Traice on that Clip from the Flight Fit, in the Clip's default Style, and shows it while the Clip plays. The Traice is the line. The Traicer is the Clip with that line on it. The Clip file is not modified.

The line is drawn only from Impact Timing onward, and only up to the frame on screen. Before Impact Timing the picture has no line. After Landing Moment the complete Traice stays through the last frame. Nothing new is written on the picture for that later part of the Clip. The Clip keeps its own sound. The editor still mutes it while the Customer is marking.

While the Flight Modeller is working, the editor leaves the Clip and the marks as they are and shows a chip that reads "Working out your Traice…". Export is dimmed. The marks can still be moved. A change starts again: the chip, then the new Traice. That second drawing is free. Watching the Traicer is free. Nothing is downloaded, and nothing is stored.

The top bar shows "10 Tokens" and an Export control. Export lights up only once a Traice is ready. A click does nothing on this ticket. The balance does not go down. If a mark is missing, or Landing Moment is before Impact Timing, there is no Traice and Export is dimmed again.

`node --test test/*.test.js`: 57 passed, 0 failed. `npx playwright test`: 82 passed, 0 failed. Screen A on first load is unchanged. The new checks are `test/renderer.test.js` and `tests/traice-preview.spec.js`. Proof from the synthetic Clip is in `proof/t08/`. No video file is committed.

### T-09b — Marking Time stops at the first Render

Marking Time for a Clip ends at that Clip's first Render. The first Render is the moment the Renderer first shows a Traicer of that Clip, which is the first time the Renderer is ready. The open stretch is settled then, and the count stops. Later Renders, including a re-traice after Landing Location moves, do not change it. Hiding and showing the page after that end does not change it either. Time while the page was hidden, before that first Render, is still left out. A Render before any mark does nothing. It cannot happen here, because a Render needs the four marks.

The count is still only the time from the first mark, while the page is visible and the Clip is in front. It is recorded with the Clip for this session only. It is not shown to the Customer. Nothing is sent, nothing is written to the console, and no Token is collected. Upload is still not included. There is still no target.

The read is still started, counting, and milliseconds. After the end, counting is false and milliseconds stays at the settled value.

`node --test test/*.test.js`: 60 passed, 0 failed. `npx playwright test`: 85 passed, 0 failed. Screen A on first load is unchanged. The new checks extend `test/marking-time.test.js` and `tests/marking-time.spec.js`. Proof from the synthetic Clip is in `proof/t09b/`. No video file is committed.

### T-10 — Export one Traicer; the Cashier collects a Token

Export is an action on the Traicer. It is not a second work object. When the Customer chooses Export, the Exporter records that Traicer in the browser and the browser downloads the .mp4. The Clip file is not modified. Nothing is stored. Nothing leaves the browser except that download.

The Traicer keeps the Clip's own picture shape. A 16:9 Clip comes out 16:9, and a 9:16 Clip comes out 9:16. There is no crop. The long side is at most 1920. It also keeps the Clip's own sound. The sound is recorded, and it is not played aloud. After Landing Moment the complete Traice stays to the end of the Clip.

The filename is the Clip name, then " TrAIcer vN.mp4". For `2026.09.26 Amelia Hole 1 Shot 1 CLIP.mp4` the first Export is `2026.09.26 Amelia Hole 1 Shot 1 TrAIcer v1.mp4`.

The balance starts at 10 Tokens each time the page loads. There are no accounts. The Cashier collects 1 Token when the Traicer is handed over, and the balance shows the new number straight away. A failed Export collects nothing and downloads nothing. Buying Tokens is not built. The balance of 0, and a second copy of an unchanged Traicer, are later tickets.

One helper line sits under the frame-step row. It is the same whether the Clip is playing or paused. Before there is a Traicer, it is not shown. When there is a Traicer that has not been Exported, it reads "Export uses 1 Token." After that Export, it reads "Exported. Another copy of this Traicer, unchanged, does not use a Token."

`node --test test/*.test.js`: 66 passed, 0 failed. `npx playwright test`: 90 passed, 0 failed. Screen A on first load is unchanged. The new checks are `test/cashier.test.js`, `test/export-rules.test.js`, and `tests/export.spec.js`. Proof from the synthetic Clip is in `proof/t10/`. No video file is committed.

### T-11 — Export does not happen with no Traicer or no Token

Choosing Export when there is no Traicer, or when a Token would be collected and the balance is 0, does not Export. No recording starts. No Token is collected. Nothing is stored. The Clip file is not modified.

Export is drawn dimmed when it is unavailable, and it can still be chosen. Until it is chosen, no reason line is shown. Choosing it shows one line in place of the helper, in the same bar as the 5a message. With no Traicer the line is "This Clip has no Traicer yet, so it cannot be Exported." With no Token the line is "You have no Token, so this Traicer cannot be Exported." The line stays until the Traicer, the balance, or the last Export changes, and it goes as soon as Export is available again. Choosing the dimmed Export again shows it again. There is no timer.

At 0 Tokens, Export stays available when the Traicer is unchanged since its last Export, because that copy would not collect a Token. The copy itself is not made on this ticket. A balance of 0 reads "0 Tokens" in `#FFD60A`.

While the 5a message or the place hint is in that band, the reason line is hidden. It comes back if it is still current. No other line was added for a Clip with no marks.

`node --test test/*.test.js`: 68 passed, 0 failed. `npx playwright test`: 95 passed, 0 failed. Screen A on first load is unchanged. The new checks are `tests/export-guards.spec.js`, and `test/export-rules.test.js` now covers when Export is available. Proof from the synthetic Clip is in `proof/t11/`. No video file is committed.

### T-12 — Another copy of a Traicer already Exported, unchanged, is free

Choosing Export again, while the Traicer is unchanged since its last Export, downloads that same Traicer again. The browser hands over the .mp4 that was already recorded. It is the same bytes, the same filename, and the same vN. Nothing is recorded again. No Token is collected. The balance stays where it is, including at 0, and Export stays available there. The helper stays on "Exported. Another copy of this Traicer, unchanged, does not use a Token." "This used 1 Token" is not shown.

Unchanged means the same hand-off items and the same Clip and Style as the last Export. The recorded Blob stays in memory for this page load only. A reload drops it with the Clip. Nothing is stored. The Clip file is not modified.

Moving Landing Location after that makes a new Traicer. At 0 Tokens, Export is dimmed again, the helper reads "Export uses 1 Token.", and choosing Export shows "You have no Token, so this Traicer cannot be Exported." and downloads nothing. Taking the copy while the Clip is playing does the same thing. Play and pause do not change the helper.

`node --test test/*.test.js`: 69 passed, 0 failed. `npx playwright test`: 99 passed, 0 failed. Screen A on first load is unchanged. The new checks are `tests/export-copy.spec.js`, and `test/export-rules.test.js` now covers a free copy at 0, 1 and 10. Proof from the synthetic Clip is in `proof/t12/`. No video file is committed.

### T-13 — Another iteration collects another Token

After a Traicer has been Exported, a change to any hand-off item, the Clip, or the Style is another iteration. Unchanged means the same hand-off items and the same Clip and Style as the last Export only. Marks that match an earlier Export, and not that last one, are another iteration too. N goes up, and 1 Token is collected.

Choosing Export on that new Traicer records it. The filename is the Clip name, then " TrAIcer vN.mp4", and N is one more than the last Export, or 1 when this page has not Exported. The Cashier collects 1 Token when the recording is in hand, and the balance shows the new number straight away. `lastExport` is replaced with that Traicer. A later copy is a copy of that vN: the same bytes, the same filename, and no Token.

A re-traice in the app after the change shows the waiting chip, then the new Traice. That collects no Token and downloads nothing. The helper reads "Export uses 1 Token." until the new Traicer is Exported. It reads the same while the Clip is playing and while it is paused. After that Export the helper is back on the copy line.

`tools/e2e-amelia.js` is the one command for Jim's Amelia Clip. It hands the Clip in through the browser's own chooser, places the four marks with the mouse, and saves the waiting still, a still during playback past mid Hang Time, and the last frame. Run 1 starts at 10 Tokens, Exports v1, takes a free copy, moves Landing Location, and Exports v2. Run 2 is a new page at 1 Token. It Exports v1, takes a free copy at 0, moves Landing Location, and choosing Export shows "You have no Token, so this Traicer cannot be Exported." The Clip file is only read. Its sha256 is the same before and after.

`node --test test/*.test.js`: 70 passed, 0 failed. `node --test test/`: exits 0. On this Node that command runs the directory through `test/index.js`, which runs the same 70. `npx playwright test`: 103 tests. 101 passed in the full run. `T07-no pick` failed only because this clone did not yet have `cursor/t-06b-flight-fit-f475`, and the next test in that file did not run. After that ref was fetched, those 2 passed. Screen A on first load is unchanged. The new checks are `tests/export-iteration.spec.js`, and `test/export-rules.test.js` now covers N. Proof from the synthetic Clip is in `proof/t13/`. No video file is committed.
