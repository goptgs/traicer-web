# traicer-web

Shot TrAIcer Web App

Customer-facing web app. This build is Screen A only (T-01a), the empty state: the Customer has not handed in a Clip or a Batch.

## Run locally

From this directory:

```
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://127.0.0.1:4173 in a 1280×800 viewport. `index.html` can also be opened directly.

## Tests

```
npm install
npx playwright test
```

The test checks Test E1 and Test C1 and writes `proof/screen-a-1280x800.png`.

## Export probe (`export-probe.html`)

Runs the real Exporter end to end on one Clip with a default Traice (no marking), keeps the file in memory (no save dialog), and writes the full `Export stats:` line into `<pre id="stats">`: the path taken and why, every decoder and encoder config asked for with its `isConfigSupported` answer, the time in each stage, the frame count, the total time, and the output size. Needs Node 16 or later and Chrome; nothing to install.

On a Mac, from this directory (put the Clip's path in `CLIP`):

```
CLIP="$HOME/Desktop/clip.mp4"
node tools/export-probe-server.js "$CLIP" &
sleep 1
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --dump-dom \
  "http://127.0.0.1:4180/export-probe.html?clip=/probe-clip.mp4&hold=1" > export-probe-dom.html
grep -o '<pre id="stats">[^<]*' export-probe-dom.html
```

The server holds the page's load event until the Export is done, so `--dump-dom` prints the finished stats; the server also prints the line, writes the details to `export-probe-result.json`, and stops 5 s later.

The same in a normal Chrome window (hardware decoding is surest there; switch to another app during it to check a hidden window):

```
node tools/export-probe-server.js "$CLIP" &
open -na "Google Chrome" --args "http://127.0.0.1:4180/export-probe.html?clip=/probe-clip.mp4"
```

The page shows the stats when it is done, and the server prints them in Terminal.

Options: `&decoder=webcodecs` (WebCodecs only, so a failure shows its reason instead of falling back) or `&decoder=element` (the `<video>` fallback only). A `file://` page can read a `file://` Clip only in a Chrome started with `--allow-file-access-from-files`, and `--dump-dom` cannot wait for it, so use the server.

Encoder under load (screen recording): `&hwencoder=slow` holds each output of the hardware (non-software) encoder 400 ms apart, about 2.5 fps, as a Mac's VideoToolbox encoder gives while the screen is recorded. The Export watches the rate of encoded frames over the last 3 s of visible time; below half the Clip's frame rate, with frames waiting on the encoder, it changes to the `prefer-software` encoder and starts again from frame 1 on WebCodecs (an MP4 holds one H.264 description, and the two encoders' differ), never the `<video>` path. The `encoder switches [...]` part of the stats line says when, at which frame, and the measured fps. `&hwencoder=off` makes `prefer-hardware` unavailable from the start. For example:

```
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --dump-dom \
  "http://127.0.0.1:4180/export-probe.html?clip=/probe-clip.mp4&hold=1&hwencoder=slow" > export-probe-dom.html
grep -o '<pre id="stats">[^<]*' export-probe-dom.html
```
