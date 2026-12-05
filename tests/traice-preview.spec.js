const { test, expect } = require("@playwright/test");
// Chrome's save dialog cannot be answered in a headless run: these specs
// take the download path, as browsers without showSaveFilePicker do.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
});
const { execFileSync, spawnSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const { openWithClip } = require("./helpers/clip");
const drive = require("../tools/lib/drive");

const CLIP = "test-clips/ball-arc.mp4";
const PICTURE = { width: 1280, height: 720 };
const IBP = drive.appPoint(480, 520, PICTURE);
const LL = drive.appPoint(768, 295, PICTURE);
const IT = 31;
const HANG = 3;
// Impact Timing plus Hang Time (3 s at 60 fps): the landing frame.
const LANDING_FRAME = IT + 180;
const FRAME_COUNT = 240;
const CHIP_TEXT = "Working out your Traice\u2026";

test.describe.configure({ mode: "serial", timeout: 180000 });

let clipSha = "";
let downloads = [];

function buildClip() {
  fs.mkdirSync("test-clips", { recursive: true });
  execFileSync("ffmpeg", [
    "-y", "-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", "color=c=0x2f5d2a:s=1280x720:r=60,format=yuv420p,noise=alls=10:allf=t,drawbox=x=420:y=420:w=40:h=70:color=white@1:t=fill",
    "-f", "lavfi", "-i", "color=c=white:s=10x10:r=60,format=yuva420p,geq=lum=235:cb=128:cr=128:a='if(lte(hypot(X-4.5\\,Y-4.5)\\,4.6)\\,255\\,0)'",
    "-f", "lavfi", "-i", "color=c=0x202020:s=60x14:r=60,format=yuva420p",
    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
    "-filter_complex", "[0][2]overlay=x='300+(n-18)*14':y=512:enable='between(n,18,40)':eval=frame[a];[a][1]overlay=eval=frame:enable='lt(n,121)':x='480+120*max(0,(n-31)/60)-8*pow(max(0,(n-31)/60),2)-5':y='520-300*max(0,(n-31)/60)+75*pow(max(0,(n-31)/60),2)-5'[v]",
    "-map", "[v]", "-map", "3:a",
    "-frames:v", "240", "-t", "4",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-g", "30",
    "-c:a", "aac", "-shortest", "-movflags", "+faststart",
    CLIP,
  ], { stdio: "inherit" });
}

test.beforeAll(() => {
  buildClip();
  clipSha = crypto.createHash("sha256").update(fs.readFileSync(CLIP)).digest("hex");
});

test.beforeEach(async ({ page }) => {
  downloads = [];
  page.on("download", (item) => downloads.push(item.suggestedFilename()));
});

// Flow v2: Ball at impact, Landing, Create Traice, with a Hang Time of
// 3.0 s already adjusted by the Customer (test shortcut). early: return on Create
// Traice, while the Flight Modeller is still working.
async function marked(page, early) {
  await openWithClip(page, CLIP);
  await drive.placeMarks(page, {
    ibp: IBP,
    ll: LL,
    it: IT,
    hang: HANG,
    frameCount: FRAME_COUNT,
    waitForTrack: !early,
  });
}

async function goToFrame(page, frame) {
  await page.mouse.click(drive.frameToX(frame, FRAME_COUNT), 556);
  await page.evaluate(() => window.__frameReady);
  await expect(page.locator("#frame-indicator")).toHaveText("Frame " + frame);
}

async function exportLook(page) {
  return page.locator("#export").evaluate((button) => {
    const rect = button.querySelector("rect");
    const text = button.querySelector("text");
    return {
      disabled: button.getAttribute("aria-disabled"),
      fill: rect.getAttribute("fill"),
      stroke: rect.getAttribute("stroke"),
      strokeWidth: rect.getAttribute("stroke-width"),
      text: text.textContent,
      textFill: text.getAttribute("fill"),
    };
  });
}

function expectDimmed(look) {
  expect(look).toEqual({
    disabled: "true",
    fill: "#0A1C2E",
    stroke: "#16344A",
    strokeWidth: "1",
    text: "Export",
    textFill: "#C9D8E3",
  });
}

function expectAvailable(look) {
  expect(look).toEqual({
    disabled: "false",
    fill: "#2EE8FF",
    stroke: null,
    strokeWidth: null,
    text: "Export (1 Token)",
    textFill: "#0A1A2C",
  });
}

async function whenReady(page) {
  await page.waitForFunction(() => window.__renderer().state === "ready", null, { timeout: 60000 });
}

// Flow v2 look: the Traice is per-segment lines in a glow layer and a
// core layer. The drawn end is the last core line's end.
const CORE = "#traice g[data-role=core] line";

async function lastPolyline(page) {
  const line = page.locator(CORE).last();
  return { x: Number(await line.getAttribute("x2")), y: Number(await line.getAttribute("y2")) };
}

// Where the Traice should end on a frame: the Renderer's own styled
// points (the tip goes to the tracked ball on that frame).
async function expectedTip(page, frame) {
  return page.evaluate((n) => {
    const fit = window.FlightModeller.current.flightFit;
    const points = window.Renderer.styledPoints(fit, n, window.FlightModeller.current.record);
    return window.Renderer.pictureToApp(points[points.length - 1], fit.pictureSize);
  }, frame);
}

test("T08-A waiting chip, dimmed Export, marks unchanged", async ({ page }) => {
  await page.addInitScript(() => {
    window.__modelDelay = 1500;
  });
  await marked(page, true);
  const described = await page.locator("#waiting-chip").evaluate((chip) => {
    function attrs(node) {
      const out = {};
      for (const attr of node.attributes) out[attr.name] = attr.value;
      return out;
    }
    return {
      attrs: attrs(chip),
      children: [...chip.children].map((child) => ({
        tag: child.tagName.toLowerCase(),
        attrs: attrs(child),
        text: child.textContent,
      })),
      last: chip.parentNode.lastElementChild === chip,
    };
  });
  expect(described.attrs).toEqual({ id: "waiting-chip", "pointer-events": "none" });
  expect(described.children).toEqual([
    {
      tag: "rect",
      text: "",
      attrs: {
        x: "376", y: "452", width: "320", height: "52", rx: "8", ry: "8",
        fill: "#0A1C2E", stroke: "#2EE8FF", "stroke-width": "1.5", opacity: "0.96",
      },
    },
    {
      tag: "circle",
      text: "",
      attrs: { cx: "406", cy: "484", r: "7", fill: "none", stroke: "#16344A", "stroke-width": "2" },
    },
    {
      tag: "path",
      text: "",
      attrs: {
        d: "M 406,477 A 7 7 0 0 1 413,484",
        fill: "none", stroke: "#2EE8FF", "stroke-width": "2", "stroke-linecap": "round",
      },
    },
    {
      tag: "text",
      text: CHIP_TEXT,
      attrs: {
        x: "424", y: "486", "font-family": "Inter", "font-size": "14",
        "font-weight": "500", fill: "#E8F4FA",
      },
    },
  ]);
  expect(described.last).toBe(true);
  const view = await page.evaluate(() => window.__renderer());
  expect(view.state).toBe("waiting");
  expect(view.pointCount).toBe(0);
  await expect(page.locator(CORE)).toHaveCount(0);
  const under = await page.evaluate(() => {
    const traice = document.getElementById("traice");
    const marks = document.getElementById("place-marks");
    return (traice.compareDocumentPosition(marks) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  });
  expect(under).toBe(true);
  expectDimmed(await exportLook(page));
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  const marks = await page.evaluate(() => ({
    it: window.MarkingClip.marks["Impact Timing"].frame,
    hang: window.MarkingClip.hangTime.seconds,
    ibp: window.MarkingClip.marks["Initial Ball Position"],
    ll: window.MarkingClip.marks["Landing Location"],
    status: window.FlightModeller.current.status,
  }));
  expect(marks.it).toBe(IT);
  expect(marks.hang).toBe(3);
  expect(marks.status).toBe("tracking");
  const again = await page.evaluate(() => JSON.parse(JSON.stringify(window.MarkingClip)));
  expect(again.marks["Impact Timing"].frame).toBe(marks.it);
  expect(again.hangTime.seconds).toBe(marks.hang);
  expect(again.marks["Initial Ball Position"]).toEqual(marks.ibp);
  expect(again.marks["Landing Location"]).toEqual(marks.ll);
  expect(await page.locator("#clip-video").evaluate((video) => video.muted)).toBe(false);
  expect(downloads).toEqual([]);
});

test("T08-B the Traice is drawn from Impact Timing, Export is available", async ({ page }) => {
  await marked(page);
  await whenReady(page);
  await goToFrame(page, 20);
  const before = await page.evaluate(() => window.__renderer());
  expect(before.pointCount).toBe(0);
  expect(before.drawnTo).toBeNull();
  await expect(page.locator(CORE)).toHaveCount(0);

  await goToFrame(page, 121);
  const at = await page.evaluate(() => {
    const view = window.__renderer();
    const fit = window.FlightModeller.current.flightFit.points.find((point) => point.frame === 121);
    const app = window.Renderer.pictureToApp(fit, window.FlightModeller.current.flightFit.pictureSize);
    const spot = window.FlightModeller.current.flightFit.points.find((point) => point.frame === 100);
    const pixel = window.Renderer.pictureToApp(spot, window.FlightModeller.current.flightFit.pictureSize);
    return { view, app, pixel };
  });
  expect(at.view.pointCount).toBe(91);
  expect(at.view.state).toBe("ready");
  const end = await lastPolyline(page);
  const tip = await expectedTip(page, 121);
  expect(Math.abs(end.x - tip.x)).toBeLessThanOrEqual(0.01);
  expect(Math.abs(end.y - tip.y)).toBeLessThanOrEqual(0.01);
  // The tip is on the fitted flight, or a small step from it to the
  // tracked ball (24 picture pixels at most).
  expect(Math.hypot(tip.x - at.app.x, tip.y - at.app.y)).toBeLessThanOrEqual(24 * 768 / 1280 + 0.01);
  expectAvailable(await exportLook(page));
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");

  await page.mouse.move(30, 760);
  const shot = "/tmp/t08-b-frame-121.png";
  await page.screenshot({ path: shot, animations: "disabled" });
  const x = Math.round(at.pixel.x);
  const y = Math.round(at.pixel.y);
  const row = spawnSync("python3", ["-c", `
from PIL import Image
im = Image.open(${JSON.stringify(shot)}).convert("RGB")
print("%d %d %d" % im.getpixel((${x}, ${y})))
`], { encoding: "utf8" });
  expect(row.status, row.stderr).toBe(0);
  const channels = row.stdout.trim().split(" ").map(Number);
  // Flow v2 look: warm (red-orange to yellow), not cyan.
  expect(channels[0]).toBeGreaterThan(200);
  expect(channels[0]).toBeGreaterThan(channels[2] + 60);

  const beforeClick = await page.evaluate(() => ({
    state: window.__renderer().state,
    balance: document.getElementById("token-balance").textContent,
  }));
  await page.locator("#export").click();
  const afterClick = await page.evaluate(() => ({
    state: window.__renderer().state,
    balance: document.getElementById("token-balance").textContent,
    pointCount: window.__renderer().pointCount,
  }));
  expect(afterClick).toEqual({
    state: beforeClick.state,
    balance: "10 Tokens",
    pointCount: 91,
  });
  expect(downloads).toEqual([]);
});

test("T08-progressive the Traice follows the playhead", async ({ page }) => {
  await marked(page);
  await whenReady(page);
  await goToFrame(page, 1);
  await page.mouse.click(174, 556);
  const samples = [];
  let index;
  for (index = 0; index < 10; index += 1) {
    samples.push(await page.evaluate(() => {
      const text = document.getElementById("frame-indicator").textContent;
      const frame = Number(text.replace("Frame ", ""));
      const view = window.__renderer();
      return { frame: frame, drawnTo: view.drawnTo, pointCount: view.pointCount };
    }));
    await page.waitForTimeout(150);
  }
  samples.forEach((sample) => {
    if (sample.frame < IT) {
      expect(sample.pointCount).toBe(0);
      expect(sample.drawnTo).toBeNull();
    } else {
      expect(Math.abs(sample.drawnTo - Math.min(sample.frame, LANDING_FRAME))).toBeLessThanOrEqual(1);
    }
  });
  expect(samples.some((sample) => sample.frame < IT)).toBe(true);
  expect(samples.some((sample) => sample.frame > IT)).toBe(true);
  expect(downloads).toEqual([]);
});

test("T08-C the complete Traice stays after landing", async ({ page }) => {
  await marked(page);
  await whenReady(page);
  await goToFrame(page, 1);
  await page.mouse.click(174, 556);
  await page.waitForFunction((n) => {
    const label = document.getElementById("frame-indicator");
    const word = document.getElementById("play-state");
    return !!(label && word && label.textContent === "Frame " + n && word.getAttribute("data-state") === "paused");
  }, FRAME_COUNT, { timeout: 20000 });
  const landed = await page.evaluate(() => {
    const fit = window.FlightModeller.current.flightFit;
    const last = fit.points[fit.points.length - 1];
    const app = window.Renderer.pictureToApp(last, fit.pictureSize);
    const texts = [...document.querySelectorAll("#traice text, #traice-clip text")].map((node) => node.textContent);
    const added = [...document.querySelectorAll("#screen-editor svg text")]
      .map((node) => node.textContent)
      .filter((text) => /after landing|complete traice|state c/i.test(text));
    return {
      view: window.__renderer(),
      app: app,
      sameAsLanding: last.x === window.FlightModeller.current.record["Landing Location"].x
        && last.y === window.FlightModeller.current.record["Landing Location"].y,
      texts: texts,
      added: added,
      chip: !!document.getElementById("waiting-chip"),
      lines: document.querySelectorAll("#traice g[data-role=core] line").length,
      glow: document.querySelectorAll("#traice g[data-role=glow] line").length,
    };
  });
  expect(landed.view.pointCount).toBe(181);
  expect(landed.view.drawnTo).toBe(LANDING_FRAME);
  expect(landed.sameAsLanding).toBe(true);
  expect(landed.lines).toBeGreaterThan(10);
  expect(landed.glow).toBe(landed.lines);
  const end = await lastPolyline(page);
  expect(Math.abs(end.x - landed.app.x)).toBeLessThanOrEqual(0.01);
  expect(Math.abs(end.y - landed.app.y)).toBeLessThanOrEqual(0.01);
  expect(landed.texts).toEqual([]);
  expect(landed.added).toEqual([]);
  expect(landed.chip).toBe(false);
  expect(downloads).toEqual([]);
});

test("T08-retraice a moved Landing Location is drawn again", async ({ page }) => {
  await marked(page);
  await whenReady(page);
  const before = await page.evaluate(() => window.__renderer().generation);
  await page.evaluate(() => {
    window.__seen = [];
    window.Renderer.onChange((state) => { window.__seen.push(state); });
  });
  const next = drive.appPoint(900, 400, PICTURE);
  await drive.movePlace(page, LL, next);
  await page.waitForFunction(() => {
    const view = window.__renderer();
    return view.state === "ready" && window.__seen.indexOf("waiting") >= 0 && window.__seen.indexOf("ready") > window.__seen.indexOf("waiting");
  }, null, { timeout: 60000 });
  const after = await page.evaluate(() => {
    const fit = window.FlightModeller.current.flightFit;
    const last = fit.points[fit.points.length - 1];
    return {
      generation: window.__renderer().generation,
      seen: window.__seen,
      app: window.Renderer.pictureToApp(last, fit.pictureSize),
      ll: last.x === window.FlightModeller.current.record["Landing Location"].x
        && last.y === window.FlightModeller.current.record["Landing Location"].y,
    };
  });
  expect(after.generation).toBeGreaterThan(before);
  expect(after.ll).toBe(true);
  const landingFrame = await page.evaluate(() => window.FlightModeller.current.flightFit.endFrame);
  await page.evaluate((frame) => window.__testingShowFrame(frame), landingFrame);
  await page.evaluate(() => window.__frameReady);
  const end = await lastPolyline(page);
  expect(Math.abs(end.x - after.app.x)).toBeLessThanOrEqual(0.01);
  expect(Math.abs(end.y - after.app.y)).toBeLessThanOrEqual(0.01);
  expect(downloads).toEqual([]);
});

test("T08 a Hang Time change on Watch refits and redraws", async ({ page }) => {
  await marked(page);
  await whenReady(page);
  expect(await page.evaluate(() => window.FlightModeller.current.flightFit.endFrame)).toBe(LANDING_FRAME);
  await page.evaluate(() => {
    window.__seen = [];
    window.Renderer.onChange((state) => { window.__seen.push(state); });
  });
  await page.locator("#hang-time-input").fill("2.5");
  await page.locator("#hang-time-input").blur();
  await page.waitForFunction(() => {
    const view = window.__renderer();
    return view.state === "ready" && window.__seen.indexOf("ready") >= 0;
  }, null, { timeout: 60000 });
  expect(await page.evaluate(() => window.FlightModeller.current.flightFit.endFrame)).toBe(IT + 150);
  await expect(page.locator("#hang-time-label")).toHaveText("Hang Time");
  // An empty field does not take the Hang Time away.
  await page.locator("#hang-time-input").fill("");
  await page.locator("#hang-time-input").blur();
  await expect(page.locator("#hang-time-input")).toHaveValue("2.5");
  expect(await page.evaluate(() => window.__renderer().state)).toBe("ready");
  expect(downloads).toEqual([]);
});

test("T08-free watching and re-traicing collect no Token and do not Export", async ({ page }) => {
  await page.addInitScript(() => {
    window.__modelDelay = 1500;
  });
  await marked(page, true);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  expect(await page.locator("#clip-video").evaluate((video) => video.muted)).toBe(false);
  await whenReady(page);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await goToFrame(page, 1);
  await page.mouse.click(174, 556);
  await page.waitForFunction((limit) => {
    const label = document.getElementById("frame-indicator");
    const frame = label ? Number(label.textContent.replace("Frame ", "")) : 0;
    return frame > limit;
  }, 40, { timeout: 20000 });
  expect(await page.locator("#clip-video").evaluate((video) => video.muted)).toBe(false);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  await page.mouse.click(174, 556);
  await page.evaluate(() => window.__frameReady);
  const next = drive.appPoint(900, 400, PICTURE);
  await drive.movePlace(page, LL, next);
  const during = await page.evaluate(() => window.__renderer().state);
  expect(during).toBe("waiting");
  await whenReady(page);
  await expect(page.locator("#token-balance")).toHaveText("10 Tokens");
  const storage = await page.evaluate(async () => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
    databases: await indexedDB.databases(),
    caches: await caches.keys(),
    workers: (await navigator.serviceWorker.getRegistrations()).map((item) => item.scope),
  }));
  expect(storage.local).toEqual([]);
  expect(storage.session).toEqual([]);
  expect(storage.cookie).toBe("");
  expect(storage.databases).toEqual([]);
  expect(storage.caches).toEqual([]);
  expect(storage.workers).toEqual([]);
  expect(crypto.createHash("sha256").update(fs.readFileSync(CLIP)).digest("hex")).toBe(clipSha);
  expect(await page.locator("#clip-video").evaluate((video) => video.muted)).toBe(false);
  expect(downloads).toEqual([]);
});
