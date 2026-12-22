# Tracker speed on 4K: profile (Amelia H2S1, 25 marks, first Traice, box Chrome, median per mark)

| Part | 892549c | new |
|---|---|---|
| First Traice total | 8.52 s | 3.48 s |
| Frame reads (seek or decode, paint, getImageData) | 6.30 s | 1.29 s |
| Centre-seed track (incl. its frame reads) | 6.60 s | 1.59 s |
| Ring tries (14 of 25 marks need none) | 0 (worst 5.34 s) | 0 (worst 1.41 s) |
| Tracker compute (track minus reads) | 0.52 s | 0.46 s |
| Flight Fit + hang estimate | 1.61 s | 1.66 s |

Cause: FrameReader sought a hidden <video> per frame, about 110 ms each at 4K (47 reads for a centre track, every 3rd frame sought twice). Pixel work is small.
Fix: decode in order with WebCodecs (key-frame start, byte-range reads), first frame checked pixel-for-pixel against the <video>, else fall back.
Outputs: 25/25 marks identical on pass 1 and pass 2 (full-precision JSON compare); 6 regression clips identical.
Raw: speed/base25.out, speed/new25c.out, speed/prof892-25.out, speed/profnew-25c.out, speed/hunt{1,2,3}.out, speed/reg-892.out, speed/reg-new2.out. Compare: speed/cmp.py, profsum.py.
Parallel ring workers: not done (ring is ~0 on most marks, max 1.4 s; would need SharedArrayBuffer and cross-origin isolation headers).
