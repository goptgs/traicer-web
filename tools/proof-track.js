/*
 * Proof stills of the ball track. Synthetic clips only in this build.
 * The Builder runs the live proof on Jim's Amelia Clip separately.
 *
 * node tools/proof-track.js --clip <file> --ibp ax,ay --ll ax,ay --it N --lm N [--frames a,b,c] --out <dir>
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
  const lm = Number(required("lm"));
  const out = path.resolve(required("out"));
  const listed = option("frames");
  const server = await drive.startServer();
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      baseURL: "http://127.0.0.1:4173",
    });
    await drive.openWithClip(page, clip);
    const frameCount = await page.evaluate(() => window.__clipMetadata().frameCount);
    await drive.placeMarks(page, { ibp: ibp, ll: ll, it: it, lm: lm, frameCount: frameCount });
    const settled = await page.evaluate(() => window.FlightModeller.whenSettled().then((current) => ({
      generation: current.generation,
      status: current.status,
      track: JSON.parse(JSON.stringify(current.track)),
    })));
    const frames = listed
      ? listed.split(",").map(Number)
      : defaultFrames(it, settled.track.lastFrame);
    const pictures = await page.evaluate(async (wanted) => {
      const current = window.FlightModeller.current;
      const track = current.track;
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
    }, frames);
    fs.mkdirSync(out, { recursive: true });
    pictures.forEach((picture) => {
      const name = "frame-" + String(picture.frame).padStart(4, "0") + ".png";
      const body = picture.png.replace(/^data:image\/png;base64,/, "");
      fs.writeFileSync(path.join(out, name), Buffer.from(body, "base64"));
    });
    fs.writeFileSync(path.join(out, "track.json"), JSON.stringify(settled, null, 2) + "\n");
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
