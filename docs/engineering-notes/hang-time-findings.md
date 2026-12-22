# Hang Time estimate on Amelia H2S2: diagnosis (no code changed; head 7b8b6b7)
Inputs: clean 1080p GOP-12 clip, same clicks (IBP 920,660 / LL 850,430 picture px, IT 167), track.json (15 pts, 168-183).
Score per Hang Time = blendGap + RMS (estimateHang). Numbers are score (launch speed m/s).

Production (FOV 70, sidespin ±1500, landed-fit slack 6 px):
 3.0:71.9(38) 3.4:80.7(50) 3.8:60.8(40) 4.2:126.4(41) 4.6:119.0(44) 5.0:78.7(50) 5.4:120.6(49) 5.8:117.8(51) 6.2:117.4(54) 6.6:9.4(69) 7.0:10.1(73)
Same, landed fit always kept (fair scoring):
 3.0:28.1 3.4:26.8 3.8:25.2 4.2:21.9 4.6:16.7 5.0:23.0 5.4:16.9 5.8:19.9 6.2:19.9 6.6:9.4 7.0:10.1
 4.4 landed: RMS 13.1, gap 5.7, v 48.6, side -1494 (bound), dir -3.0; track residual a constant 12-15 px in x.
 6.6 landed: RMS 6.8, gap 2.6, v 69.2, side -1470, dir -1.8.
Diagnostic only, sidespin ±3000: flat 6.4-10.9 across 3.0-7.0 s, speed 37->72 m/s with hang; estimate 6.0 s (side -1888).
Diagnostic only, FOV 43: flat 5.0-7.8 across 3.8-6.6 s, speed 49->73.
Raw clip encoder tag: DJI OsmoAction5 Pro (action camera; real lens FOV unknown, likely not 70 deg vertical rectilinear).
