# Vendored libraries (loaded by index.html with loadLocalScript, no build step)

- `mp4box.all.min.js`: mp4box.js 0.5.4 (npm `mp4box@0.5.4`, `dist/mp4box.all.min.js`), BSD-3-Clause, see `mp4box.LICENSE`. Edit: the `sourceMappingURL` line is removed.
- `mp4-muxer.js`: mp4-muxer 5.2.2 (npm `mp4-muxer@5.2.2`, `build/mp4-muxer.js`), MIT, see `mp4-muxer.LICENSE`. Edit: the leading `"use strict";` line is removed so the global `Mp4Muxer` survives the indirect eval.
