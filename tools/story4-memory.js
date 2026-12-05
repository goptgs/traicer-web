/*
 * Story 4 memory check (PM, 5 Dec 2026, 3:45 PM ET): five 4K Clips in the
 * rail, switched round several times. Reads the page's JS heap (CDP
 * Performance.getMetrics) and the browser's process memory (RSS of every
 * Chrome process, from /proc), and counts the video elements and which
 * Clips have one (only the selected Clip should be decoded).
 *
 *   node tools/story4-memory.js clip1.mp4 clip2.mp4 ... (5 paths)
 *
 * Clips with the same file are linked under different names in a temp
 * folder. Nothing here is committed media.
 */
const { chromium } = require("playwright");
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PORT = 4173;
const files = process.argv.slice(2);
if (files.length < 1) {
  console.error("usage: node tools/story4-memory.js <clip> <clip> ...");
  process.exit(2);
}

function linkClips() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "story4-mem-"));
  return files.map((file, index) => {
    const name = path.join(dir, "2026.12.05 Memory Hole " + (index + 1) + " Shot 1 CLIP.mp4");
    fs.symlinkSync(path.resolve(file), name);
    return name;
  });
}

function browserPid(profile) {
  const out = execFileSync("ps", ["-eo", "pid,args", "--no-headers"], { encoding: "utf8" });
  const line = out.split("\n").find((row) => row.includes("--user-data-dir=" + profile) && !row.includes("--type="));
  return line ? Number(line.trim().split(/\s+/)[0]) : null;
}

function treeRss(rootPid) {
  const out = execFileSync("ps", ["-eo", "pid,ppid,rss,args", "--no-headers"], { encoding: "utf8" });
  const rows = out.trim().split("\n").map((line) => {
    const m = line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/);
    return { pid: Number(m[1]), ppid: Number(m[2]), rss: Number(m[3]), args: m[4] };
  });
  const keep = new Set([rootPid]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const row of rows) {
      if (!keep.has(row.pid) && keep.has(row.ppid)) { keep.add(row.pid); grew = true; }
    }
  }
  const mine = rows.filter((row) => keep.has(row.pid));
  const kind = (args) => (args.match(/--type=([a-z-]+)/) || [null, "browser"])[1];
  const byType = {};
  for (const row of mine) {
    const k = kind(row.args) + (row.args.includes("--utility-sub-type=") ? ":" + row.args.match(/--utility-sub-type=([\w.]+)/)[1] : "");
    byType[k] = (byType[k] || 0) + row.rss;
  }
  const total = mine.reduce((sum, row) => sum + row.rss, 0);
  return { totalMB: Math.round(total / 1024), byTypeMB: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, Math.round(v / 1024)])) };
}

async function waitServer() {
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch("http://127.0.0.1:" + PORT + "/");
      if (res.ok) return;
    } catch (err) { /* not yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("server did not start");
}

(async () => {
  const clips = linkClips();
  const server = spawn(process.execPath, ["tools/static-server.js"], { cwd: path.join(__dirname, ".."), stdio: "ignore" });
  try {
    await waitServer();
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "story4-mem-profile-"));
    const context = await chromium.launchPersistentContext(profile, { channel: "chrome", viewport: { width: 1280, height: 800 } });
    const browser = context;
    const rootPid = browserPid(profile);
    const page = context.pages()[0] || await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Performance.enable");
    // Chrome's own media players: one per <video> with a source. A player
    // that is destroyed has let its decoder and frames go.
    const players = { created: 0, destroyed: 0, decoders: [] };
    cdp.on("Media.playerEventsAdded", (event) => {
      event.events.forEach((item) => {
        if (/WebMediaPlayerDestroyed/.test(item.value)) players.destroyed += 1;
        if (/WebMediaPlayerCreated/.test(item.value)) players.created += 1;
      });
    });
    cdp.on("Media.playerPropertiesChanged", (event) => {
      event.properties.forEach((item) => { if (item.name === "kVideoDecoderName") players.decoders.push(item.value); });
    });
    await cdp.send("Media.enable");
    async function sample(label) {
      await cdp.send("HeapProfiler.collectGarbage");
      await new Promise((r) => setTimeout(r, 500));
      const { metrics } = await cdp.send("Performance.getMetrics");
      const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
      const dom = await page.evaluate(() => ({
        videos: [...document.querySelectorAll("video")].map((v) => ({ src: v.getAttribute("src"), readyState: v.readyState })),
        list: window.TraicerClips ? window.TraicerClips.list().map((c) => ({ name: c.name.replace(/^.*Memory /, ""), selected: c.selected, decoding: c.decoding })) : [],
        memory: performance.memory ? { usedMB: Math.round(performance.memory.usedJSHeapSize / 1048576), totalMB: Math.round(performance.memory.totalJSHeapSize / 1048576) } : null,
      }));
      const row = {
        label,
        jsHeapUsedMB: Math.round(m.JSHeapUsedSize / 1048576 * 10) / 10,
        jsHeapTotalMB: Math.round(m.JSHeapTotalSize / 1048576 * 10) / 10,
        nodes: m.Nodes,
        mediaElements: dom.videos.length,
        decoding: dom.list.filter((c) => c.decoding).map((c) => c.name),
        playersLive: players.created - players.destroyed,
        playersCreated: players.created,
        playersDestroyed: players.destroyed,
        process: rootPid ? treeRss(rootPid) : null,
      };
      console.log(JSON.stringify(row));
    if (label.startsWith("round 3") || label.startsWith("5 Clips") || label === "Screen A") console.log("  decoders seen so far: " + JSON.stringify([...new Set(players.decoders)]));
      return row;
    }
    await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
    await page.goto("http://127.0.0.1:" + PORT + "/");
    await sample("Screen A");
    await page.evaluate(() => { const i = document.getElementById("clip-file"); i.hidden = false; });
    await page.setInputFiles("#clip-file", clips);
    await page.waitForFunction((n) => window.TraicerClips && window.TraicerClips.list().length === n, clips.length, { timeout: 300000 });
    await page.evaluate(() => window.__frameReady);
    await sample("5 Clips in, Clip 1 selected");
    const ids = await page.evaluate(() => window.TraicerClips.list().map((c) => c.id));
    const rows = [];
    for (let round = 0; round < (ids.length > 1 ? 3 : 0); round += 1) {
      for (let i = 0; i < ids.length; i += 1) {
        const id = ids[(i + 1) % ids.length];
        await page.evaluate((cid) => window.TraicerClips.select(cid), id);
        await page.evaluate(() => window.__frameReady);
        // Decode something on this Clip: a seek to its middle, and a short play.
        const count = await page.evaluate(() => window.__clipMetadata().frameCount);
        await page.evaluate((f) => { window.__testingShowFrame(f); return window.__frameReady; }, Math.round(count / 2));
        await page.locator("#play-state").click();
        await page.waitForTimeout(700);
        await page.locator("#play-state").click();
        rows.push(await sample("round " + (round + 1) + ", Clip " + ((i + 1) % ids.length + 1) + " selected"));
      }
    }
    await browser.close();
  } finally {
    server.kill();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
