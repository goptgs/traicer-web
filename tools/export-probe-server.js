#!/usr/bin/env node
// Serves this repo and one Clip for export-probe.html, and holds the
// page's load event until the Export is done, so that
//   chrome --headless --dump-dom "http://127.0.0.1:PORT/export-probe.html?clip=/probe-clip.mp4&hold=1"
// prints the finished stats. Also prints the stats line here.
//
//   node tools/export-probe-server.js /path/to/clip.mp4 [port]
//
// No dependencies (Node 16 or later). Stops by itself 5 s after a run is
// done; pass --stay to keep serving.
const http = require("http");
const fs = require("fs");
const path = require("path");

const args = process.argv.slice(2).filter((a) => a !== "--stay");
const stay = process.argv.includes("--stay");
const clipPath = args[0];
const port = Number(args[1] || 4180);
if (!clipPath || !fs.existsSync(clipPath)) {
  console.error("usage: node tools/export-probe-server.js /path/to/clip.mp4 [port] [--stay]");
  process.exit(2);
}
const root = path.resolve(__dirname, "..");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mp4": "video/mp4", ".mov": "video/quicktime", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const holds = [];
let finished = null;

function sendFile(file, res) {
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, { "Content-Type": types[path.extname(file).toLowerCase()] || "application/octet-stream", "Content-Length": stat.size, "Cache-Control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
}

// Without hold=1 (a normal Chrome window) the page still posts its line
// here when it is done.
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/probe-clip.mp4") return sendFile(path.resolve(clipPath), res);
  if (url.pathname === "/probe-hold") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    if (finished) return res.end("done");
    const keep = setInterval(() => res.write(" "), 5000);
    holds.push({ res, keep });
    return;
  }
  if (url.pathname === "/probe-done" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      finished = body;
      console.log(body.split("\n")[0]);
      fs.writeFileSync(path.join(process.cwd(), "export-probe-result.json"), body.slice(body.indexOf("\n") + 1));
      res.writeHead(204);
      res.end();
      holds.splice(0).forEach((h) => { clearInterval(h.keep); h.res.end("done"); });
      if (!stay) setTimeout(() => process.exit(0), 5000);
    });
    return;
  }
  const file = path.join(root, decodeURIComponent(url.pathname === "/" ? "/export-probe.html" : url.pathname));
  if (!file.startsWith(root)) {
    res.writeHead(403);
    return res.end();
  }
  sendFile(file, res);
});
server.listen(port, "127.0.0.1", () => {
  console.log(`export probe: http://127.0.0.1:${port}/export-probe.html?clip=/probe-clip.mp4&hold=1`);
});
