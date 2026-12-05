/*
 * Proof stills of the ball track. Synthetic clips only in this build.
 * The Builder runs the live proof on Jim's Amelia Clip separately.
 *
 * node tools/proof-track.js --clip <file> --ibp ax,ay --ll ax,ay --it N [--hang S] [--frames a,b,c] [--fit] [--empty-track] --out <dir>
 *
 * --fit draws the Flight Fit and writes flight-fit.json.
 * --empty-track sets window.__forceEmptyTrack before load, so the fit
 * is made from the hand-off alone.
 */
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const drive = require("./lib/drive");

function option(name) {
  const index = process.argv.indexOf("--" + name);
  if (index < 0) return null;
  return process.argv[index + 1] || null;
}

function flag(name) {
  return process.argv.indexOf("--" + name) >= 0;
}

function required(name) {
  const value = option(name);
  if (!value) throw new Error("Missing --" + name);
  return value;
}

function pair(text) {
  const parts = text.split(",").map(Number);
  if (parts.length !== 2 || parts.some((value) => !Number.isFinite(value))) {
    throw new Error("Expected ax,ay and got " + text);
  }
  return parts;
}

function fitDefaultFrames(impact, lastFrame, landing) {
  const frames = [impact];
  const span = Math.max(0, lastFrame - impact);
  let step;
  for (step = 1; step <= 4; step += 1) {
    frames.push(Math.round(impact + (span * step) / 5));
  }
  frames.push(lastFrame);
  frames.push(Math.round((lastFrame + landing) / 2));
  frames.push(landing);
  const unique = [];
  frames.forEach((frame) => {
    const rounded = Math.round(frame);
    if (unique.indexOf(rounded) < 0) unique.push(rounded);
  });
  unique.sort((left, right) => left - right);
  return unique;
}

function pxText(value) {
  if (!Number.isFinite(value) || Math.abs(value) < 1e-6) return "0";
  return String(Math.round(value * 1000) / 1000);
}

function defaultFrames(impact, lastFrame) {
  const step = Math.max(1, Math.ceil((lastFrame - impact) / 5));
  const frames = [];
  let frame;
  for (frame = impact; frame < lastFrame; frame += step) frames.push(frame);
  if (frames.indexOf(lastFrame) < 0) frames.push(lastFrame);
  const extra = lastFrame + 2;
  if (frames.indexOf(extra) < 0) frames.push(extra);
  return frames;
}

async function main() {
  const clip = path.resolve(required("clip"));
  const ibp = pair(required("ibp"));
  const ll = pair(required("ll"));
  const it = Number(required("it"));
  const hang = option("hang");
  const out = path.resolve(required("out"));
  const listed = option("frames");
  const drawFit = flag("fit");
  const emptyTrack = flag("empty-track");
  const server = await drive.startServer();
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      baseURL: "http://127.0.0.1:4173",
    });
    if (emptyTrack) {
      await page.addInitScript(() => {
        window.__forceEmptyTrack = true;
      });
    }
    await drive.openWithClip(page, clip);
    const frameCount = await page.evaluate(() => window.__clipMetadata().frameCount);
    await drive.placeMarks(page, { ibp: ibp, ll: ll, it: it, hang: hang, frameCount: frameCount });
    const settled = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => ({
      generation: current.generation,
      status: current.status,
      track: JSON.parse(JSON.stringify(current.track)),
      flightFit: current.flightFit ? JSON.parse(JSON.stringify(current.flightFit)) : null,
      landing: current.record ? {
        x: current.record["Landing Location"].x,
        y: current.record["Landing Location"].y,
      } : null,
    })));
    const frames = listed
      ? listed.split(",").map(Number)
      : (drawFit
        ? fitDefaultFrames(it, settled.track.lastFrame, settled.flightFit ? settled.flightFit.endFrame : settled.track.lastFrame)
        : defaultFrames(it, settled.track.lastFrame));
    const pictures = await page.evaluate(async (spec) => {
      const wanted = spec.frames;
      const current = window.FlightModeller.current;
      const track = current.track;
      const flightFit = spec.drawFit ? current.flightFit : null;
      const reader = await window.FrameReader.open(current.record.Clip);
      const images = [];
      let index;
      for (index = 0; index < wanted.length; index += 1) {
        const frame = wanted[index];
        const image = await reader.read(frame);
        const full = image.rect(0, 0, image.width, image.height);
        const scale = 1280 / image.width;
        const canvas = document.createElement("canvas");
        canvas.width = 1280;
        canvas.height = Math.round(image.height * scale);
        const ctx = canvas.getContext("2d");
        const source = document.createElement("canvas");
        source.width = full.width;
        source.height = full.height;
        source.getContext("2d").putImageData(full, 0, 0);
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        const sx = canvas.width / image.width;
        const sy = canvas.height / image.height;
        function ring(x, y, color, radius) {
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        if (flightFit) {
          ctx.beginPath();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#1AD6F5";
          ctx.lineJoin = "round";
          let fitIndex;
          for (fitIndex = 0; fitIndex < flightFit.points.length; fitIndex += 1) {
            const spot = flightFit.points[fitIndex];
            const x = spot.x * image.width * sx;
            const y = spot.y * image.height * sy;
            if (fitIndex === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ring(track.seed.x * sx, track.seed.y * sy, "#FFFFFF", 8);
        let pointIndex;
        for (pointIndex = 0; pointIndex < track.points.length; pointIndex += 1) {
          const point = track.points[pointIndex];
          if (point.frame > frame) continue;
          const x = point.x * image.width * sx;
          const y = point.y * image.height * sy;
          ring(x, y, "#FFD60A", 6);
          if (point.frame === frame) {
            ctx.strokeStyle = "#FF5C76";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x - 6, y);
            ctx.lineTo(x + 6, y);
            ctx.moveTo(x, y - 6);
            ctx.lineTo(x, y + 6);
            ctx.stroke();
          }
        }
        if (flightFit) {
          let fitIndex;
          for (fitIndex = 0; fitIndex < flightFit.points.length; fitIndex += 1) {
            const spot = flightFit.points[fitIndex];
            if (spot.frame !== frame) continue;
            ring(spot.x * image.width * sx, spot.y * image.height * sy, "#2EE8FF", 8);
          }
          const landing = current.record["Landing Location"];
          const llx = landing.x * image.width * sx;
          const lly = landing.y * image.height * sy;
          ring(llx, lly, "#FFFFFF", 8);
          const llLabel = "LL @ Frame " + flightFit.endFrame;
          ctx.font = "16px Inter, sans-serif";
          const llWidth = ctx.measureText(llLabel).width;
          let labelX = llx + 12;
          let labelY = lly - 12;
          if (labelX + llWidth > canvas.width - 8) labelX = Math.max(8, llx - llWidth - 12);
          if (labelY < 48) labelY = lly + 22;
          ctx.fillStyle = "rgba(7,21,38,0.85)";
          ctx.fillRect(labelX - 6, labelY - 16, llWidth + 12, 24);
          ctx.fillStyle = "#FFFFFF";
          ctx.fillText(llLabel, labelX, labelY);
        }
        const label = "Frame " + frame + " · tracked to Frame " + track.lastFrame + " (" + track.stopReason + ")";
        ctx.font = "16px Inter, sans-serif";
        const textWidth = ctx.measureText(label).width;
        ctx.fillStyle = "rgba(7,21,38,0.85)";
        ctx.fillRect(8, 8, textWidth + 16, 28);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(label, 16, 28);
        images.push({ frame: frame, png: canvas.toDataURL("image/png") });
      }
      reader.close();
      return images;
    }, { frames: frames, drawFit: drawFit });
    fs.mkdirSync(out, { recursive: true });
    pictures.forEach((picture) => {
      const name = "frame-" + String(picture.frame).padStart(4, "0") + ".png";
      const body = picture.png.replace(/^data:image\/png;base64,/, "");
      fs.writeFileSync(path.join(out, name), Buffer.from(body, "base64"));
    });
    const trackRecord = {
      generation: settled.generation,
      status: settled.status,
      track: settled.track,
    };
    fs.writeFileSync(path.join(out, "track.json"), JSON.stringify(trackRecord, null, 2) + "\n");
    if (drawFit) {
      if (!settled.flightFit) throw new Error("The Flight Fit was not made.");
      const last = settled.flightFit.points[settled.flightFit.points.length - 1];
      const picture = settled.flightFit.pictureSize;
      const dx = last.x * picture.width - settled.landing.x * picture.width;
      const dy = last.y * picture.height - settled.landing.y * picture.height;
      fs.writeFileSync(path.join(out, "flight-fit.json"), JSON.stringify(settled.flightFit, null, 2) + "\n");
      process.stdout.write("fit ends at Frame " + settled.flightFit.endFrame + ", at LL: " + pxText(dx) + "," + pxText(dy) + " px\n");
    }
    process.stdout.write("Wrote " + pictures.length + " stills to " + out + "\n");
  } finally {
    await browser.close();
    server.stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
