const { test, expect } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const { openWithClip } = require("./helpers/clip");
const { ensureC1382 } = require("../test/make-clips");

const BASE = "cursor/t-06b-flight-fit-f475";
const ARC = [[100, 200], [400, 100], [700, 250]];
const ARC_POINTS = "100.00,200.00 400.00,100.00 700.00,250.00";

test.describe.configure({ mode: "serial", timeout: 180000 });

test.beforeAll(() => {
  ensureC1382();
  fs.mkdirSync("proof/t07", { recursive: true });
});

function screenAHash() {
  const html = fs.readFileSync("index.html", "utf8");
  const start = html.indexOf('<main id="screen-a">');
  const end = html.indexOf("</main>", start) + "</main>".length;
  return crypto.createHash("sha256").update(html.slice(start, end)).digest("hex");
}

async function paintSamples(page, scale) {
  return page.evaluate((drawnScale) => {
    const width = 768 * drawnScale;
    const height = 432 * drawnScale;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);
    const y = 216 * drawnScale;
    ctx.globalAlpha = 0.3;
    ctx.filter = "brightness(2)";
    ctx.strokeStyle = "#123456";
    ctx.lineWidth = 9;
    window.TraiceStyle.strokeCanvas(ctx, [[100 * drawnScale, y], [668 * drawnScale, y]], drawnScale);
    function at(x, yPoint) {
      const pixel = ctx.getImageData(Math.floor(x), Math.floor(yPoint), 1, 1).data;
      return { r: pixel[0], g: pixel[1], b: pixel[2], a: pixel[3] };
    }
    const blank = document.createElement("canvas");
    blank.width = 16;
    blank.height = 16;
    const blankCtx = blank.getContext("2d");
    blankCtx.fillStyle = "#ff0000";
    blankCtx.fillRect(0, 0, 16, 16);
    blankCtx.globalAlpha = 0.4;
    window.TraiceStyle.strokeCanvas(blankCtx, [], drawnScale);
    window.TraiceStyle.strokeCanvas(blankCtx, [[4, 4]], drawnScale);
    const untouched = blankCtx.getImageData(8, 8, 1, 1).data;
    return {
      restored: {
        alpha: ctx.globalAlpha,
        filter: ctx.filter,
        stroke: ctx.strokeStyle,
        width: ctx.lineWidth,
      },
      blankAlpha: blankCtx.globalAlpha,
      untouched: [untouched[0], untouched[1], untouched[2]],
      core: at(384 * drawnScale, 216 * drawnScale),
      outer: at(384 * drawnScale, 217.6 * drawnScale),
      glow: at(384 * drawnScale, 222 * drawnScale),
      clear: at(384 * drawnScale, 240 * drawnScale),
    };
  }, scale);
}

function expectWhite(pixel) {
  expect(pixel.r).toBeGreaterThanOrEqual(245);
  expect(pixel.g).toBeGreaterThanOrEqual(245);
  expect(pixel.b).toBeGreaterThanOrEqual(245);
}

function expectCyan(pixel) {
  expect(pixel.b).toBeGreaterThan(200);
  expect(pixel.g).toBeGreaterThan(180);
  expect(pixel.r).toBeLessThan(120);
}

function expectGlow(pixel) {
  expect(pixel.r).toBeLessThan(60);
  expect(pixel.g).toBeGreaterThanOrEqual(20);
  expect(pixel.g).toBeLessThanOrEqual(200);
  expect(pixel.b).toBeGreaterThanOrEqual(20);
  expect(pixel.b).toBeLessThanOrEqual(200);
}

function expectBlack(pixel) {
  expect(pixel.r).toBe(0);
  expect(pixel.g).toBe(0);
  expect(pixel.b).toBe(0);
}

test("svgGroup stacks glow, accent, then core", async ({ page }) => {
  await openWithClip(page, "test-clips/c1382.mp4");
  const drawn = await page.evaluate((points) => {
    function read(scale) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const group = window.TraiceStyle.svgGroup(document, points, scale, "traice");
      svg.appendChild(group);
      const lines = [...group.querySelectorAll("polyline")];
      const filter = group.querySelector("filter");
      const blur = group.querySelector("feGaussianBlur");
      return {
        attached: document.documentElement.contains(svg),
        id: group.getAttribute("id"),
        tags: [...group.children].map((node) => node.tagName.toLowerCase()),
        lines: lines.map((line) => ({
          stroke: line.getAttribute("stroke"),
          width: line.getAttribute("stroke-width"),
          opacity: line.getAttribute("opacity"),
          cap: line.getAttribute("stroke-linecap"),
          join: line.getAttribute("stroke-linejoin"),
          fill: line.getAttribute("fill"),
          filter: line.getAttribute("filter"),
          points: line.getAttribute("points"),
        })),
        stdDeviation: blur.getAttribute("stdDeviation"),
        colorInterpolation: filter.getAttribute("color-interpolation-filters"),
        filterId: filter.getAttribute("id"),
        region: {
          x: filter.getAttribute("x"),
          y: filter.getAttribute("y"),
          width: filter.getAttribute("width"),
          height: filter.getAttribute("height"),
        },
      };
    }
    const empty = window.TraiceStyle.svgGroup(document, [], 1, "empty");
    const one = window.TraiceStyle.svgGroup(document, [[10, 10]], 1, "one");
    return {
      scale1: read(1),
      scale25: read(2.5),
      empty: { tag: empty.tagName.toLowerCase(), children: empty.childNodes.length, id: empty.getAttribute("id") },
      one: { tag: one.tagName.toLowerCase(), children: one.childNodes.length },
    };
  }, ARC);

  expect(drawn.scale1.attached).toBe(false);
  expect(drawn.scale1.id).toBe("traice");
  expect(drawn.scale1.tags).toEqual(["defs", "polyline", "polyline", "polyline"]);
  expect(drawn.scale1.lines.map((line) => line.stroke)).toEqual(["#1AD6F5", "#1AD6F5", "#FFFFFF"]);
  expect(drawn.scale1.lines.map((line) => line.width)).toEqual(["8", "3.5", "1.5"]);
  expect(drawn.scale1.lines.map((line) => line.opacity)).toEqual(["0.55", "1", "1"]);
  expect(drawn.scale1.lines.map((line) => line.filter)).toEqual(["url(#traice-glow)", null, null]);
  for (const line of drawn.scale1.lines) {
    expect(line.cap).toBe("round");
    expect(line.join).toBe("round");
    expect(line.fill).toBe("none");
    expect(line.points).toBe(ARC_POINTS);
  }
  expect(drawn.scale1.stdDeviation).toBe("2.2");
  expect(drawn.scale1.colorInterpolation).toBe("sRGB");
  expect(drawn.scale1.filterId).toBe("traice-glow");
  expect(drawn.scale1.region).toEqual({ x: "-20%", y: "-20%", width: "140%", height: "140%" });

  expect(drawn.scale25.lines.map((line) => line.width)).toEqual(["20", "8.75", "3.75"]);
  expect(drawn.scale25.stdDeviation).toBe("5.5");
  expect(drawn.scale25.lines.map((line) => line.opacity)).toEqual(["0.55", "1", "1"]);
  expect(drawn.scale25.lines.map((line) => line.stroke)).toEqual(["#1AD6F5", "#1AD6F5", "#FFFFFF"]);

  expect(drawn.empty).toEqual({ tag: "g", children: 0, id: "empty" });
  expect(drawn.one).toEqual({ tag: "g", children: 0 });
});

test("strokeCanvas paints the core, the accent, and the glow", async ({ page }) => {
  await openWithClip(page, "test-clips/c1382.mp4");
  const scale1 = await paintSamples(page, 1);
  expect(scale1.restored).toEqual({
    alpha: 0.3,
    filter: "brightness(2)",
    stroke: "#123456",
    width: 9,
  });
  expect(scale1.blankAlpha).toBe(0.4);
  expect(scale1.untouched).toEqual([255, 0, 0]);
  expectWhite(scale1.core);
  expectCyan(scale1.outer);
  expectGlow(scale1.glow);
  expectBlack(scale1.clear);

  const scale5 = await paintSamples(page, 5);
  expectWhite(scale5.core);
  expectCyan(scale5.outer);
  expectGlow(scale5.glow);
  expectBlack(scale5.clear);

  fs.writeFileSync("proof/t07/pixels.json", JSON.stringify({ scale1, scale5 }, null, 2) + "\n");
});

test("__clipStyle is the frozen default Style", async ({ page }) => {
  await openWithClip(page, "test-clips/c1382.mp4");
  const info = await page.evaluate(() => {
    const style = window.__clipStyle();
    return {
      id: style.id,
      frozen: Object.isFrozen(style),
      layersFrozen: Object.isFrozen(style.layers) && style.layers.every((layer) => Object.isFrozen(layer)),
      referenceFrozen: Object.isFrozen(style.reference),
      same: style === window.TraiceStyle.DEFAULT,
    };
  });
  expect(info).toEqual({
    id: "default",
    frozen: true,
    layersFrozen: true,
    referenceFrozen: true,
    same: true,
  });
});

test("T07-no pick", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#screen-a")).toBeVisible();
  await expect(page.locator("#screen-editor")).toHaveCount(0);
  await expect(page.locator("#screen-a svg text")).toHaveText([
    "TrAIcer",
    "Load up your shot clip(s) to start traicing",
    "It's most optimal to just load videos of your trimmed shot(s)",
    "UPLOAD",
  ]);
  expect(screenAHash()).toBe("9b34d980e0b226469341f96448c35bbbbc3154fdb4eca24812c52d7fd2508b4e");

  await openWithClip(page, "test-clips/c1382.mp4");
  const text = await page.locator("#screen-editor").innerText();
  expect(text.includes("Style")).toBe(false);

  const diff = execFileSync("git", ["diff", "--no-color", "--unified=0", BASE, "--", "index.html"], { encoding: "utf8" });
  const added = diff.split("\n").filter((line) => line.startsWith("+") && !line.startsWith("+++"));
  const removed = diff.split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---"));
  expect(removed).toEqual([]);
  expect(added).toEqual([
    '+',
    '+    #export[aria-disabled="false"] {',
    '+      cursor: pointer;',
    '+    }',
    '+    loadLocalScript("src/style.js");',
    '+    loadLocalScript("src/renderer.js");',
    '+    loadLocalScript("src/cashier.js");',
    '+    loadLocalScript("src/export-rules.js");',
    '+    loadLocalScript("src/exporter.js");',
  ]);
  expect(diff.includes("editor-template")).toBe(false);
  expect(diff.includes("id=\"screen-a\"")).toBe(false);

  const screenSpec = execFileSync("git", ["diff", "--no-color", BASE, "--", "tests/screen-a.spec.js"], { encoding: "utf8" });
  expect(screenSpec).toBe("");
});

test("proof swatch of the default Style on Frame 1", async ({ page }) => {
  await openWithClip(page, "test-clips/c1382.mp4");
  const ready = await page.evaluate(() => {
    const video = document.getElementById("clip-video");
    return {
      width: video ? video.videoWidth : 0,
      height: video ? video.videoHeight : 0,
      readyState: video ? video.readyState : 0,
    };
  });
  expect(ready.width).toBe(1280);
  expect(ready.height).toBe(720);
  expect(ready.readyState).toBeGreaterThanOrEqual(2);

  const varied = await page.evaluate(async (points) => {
    const video = document.getElementById("clip-video");
    function frameCanvas(width, height) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, width, height);
      return canvas;
    }
    const frame1 = frameCanvas(768, 432);
    const corner = frame1.getContext("2d").getImageData(8, 8, 1, 1).data;
    const middle = frame1.getContext("2d").getImageData(384, 216, 1, 1).data;
    const frameUrl = frame1.toDataURL("image/png");
    window.TraiceStyle.strokeCanvas(frame1.getContext("2d"), points, window.TraiceStyle.scaleFor(768, 432));

    const big = frameCanvas(3840, 2160);
    const points5 = points.map((point) => [point[0] * 5, point[1] * 5]);
    window.TraiceStyle.strokeCanvas(big.getContext("2d"), points5, window.TraiceStyle.scaleFor(3840, 2160));
    const crop = document.createElement("canvas");
    crop.width = 768;
    crop.height = 432;
    const cropX = 2000 - 384;
    const cropY = 500 - 216;
    crop.getContext("2d").drawImage(big, cropX, cropY, 768, 432, 0, 0, 768, 432);

    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("xmlns", ns);
    svg.setAttribute("width", "768");
    svg.setAttribute("height", "432");
    svg.setAttribute("viewBox", "0 0 768 432");
    const image = document.createElementNS(ns, "image");
    image.setAttribute("href", frameUrl);
    image.setAttribute("width", "768");
    image.setAttribute("height", "432");
    svg.appendChild(image);
    svg.appendChild(window.TraiceStyle.svgGroup(document, points, 1, "traice"));

    const host = document.createElement("div");
    host.id = "t07-swatch";
    host.style.cssText = "position:fixed;left:0;top:0;z-index:40;background:#071526;display:flex;gap:8px;padding:8px;align-items:flex-start;";
    function panel(node, caption) {
      const wrap = document.createElement("div");
      const label = document.createElement("div");
      label.textContent = caption;
      label.style.cssText = "font:12px Inter,sans-serif;color:#E8F4FA;height:18px;margin:0 0 4px;";
      wrap.appendChild(label);
      wrap.appendChild(node);
      host.appendChild(wrap);
    }
    panel(frame1, "Canvas scale 1");
    panel(crop, "Canvas scale 5");
    panel(svg, "SVG");
    document.body.appendChild(host);
    return {
      corner: [corner[0], corner[1], corner[2]],
      middle: [middle[0], middle[1], middle[2]],
      crop: { x: cropX, y: cropY, width: 768, height: 432 },
    };
  }, ARC);

  expect(varied.corner).not.toEqual(varied.middle);
  await page.locator("#t07-swatch").screenshot({ path: "proof/t07/style-swatch.png" });
  const png = fs.readFileSync("proof/t07/style-swatch.png");
  expect(png.readUInt32BE(0)).toBe(0x89504e47);
  expect(png.readUInt32BE(16)).toBeGreaterThan(2000);
  expect(png.readUInt32BE(20)).toBeGreaterThan(400);

  const style = await page.evaluate(() => JSON.parse(JSON.stringify(window.TraiceStyle.DEFAULT)));
  fs.writeFileSync("proof/t07/style.json", JSON.stringify({
    style,
    pointsPx: ARC,
    panels: [
      "Canvas scale 1 on Frame 1",
      "Canvas scale 5, cropped to 768×432 around the line",
      "SVG on Frame 1",
    ],
    crop: varied.crop,
    frame: { width: ready.width, height: ready.height },
  }, null, 2) + "\n");
});
