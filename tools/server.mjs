// Dev harness: serves the page with a remote-control script, saves renders and perf logs.
// Usage: node tools/server.mjs [file=src/index.html] [port=8377] [out=/private/tmp/bh-out]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const file = process.argv[2] || "src/index.html";
const port = +(process.argv[3] || 8377);
const out = process.argv[4] || "/private/tmp/bh-out";
fs.mkdirSync(out, { recursive: true });

let waiting = null; // the page's long-poll
const queue = [];
const results = new Map();
let nextId = 1;

const HARNESS = `<script>(${harness.toString()})()</script>`;

function harness() {
  const post = (p, b) => fetch(p, { method: "POST", body: b });
  addEventListener("error", (e) => post("/log", "ERR " + e.message + " @" + e.lineno));
  addEventListener("unhandledrejection", (e) => post("/log", "REJ " + ((e.reason && e.reason.stack) || e.reason)));
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  // shot(name, {crops:[[x,y,w,h,label]], small:1728}) — render now and upload PNGs
  window.shot = async (name, o = {}) => {
    const B = window.BH, cv = document.querySelector("canvas");
    for (let i = 0; i < 3; i++) B.render();
    const full = document.createElement("canvas");
    full.width = cv.width; full.height = cv.height;
    full.getContext("2d").drawImage(cv, 0, 0);
    const send = async (c, n, type, q) => post("/shot?name=" + n, await new Promise((r) => c.toBlob(r, type, q)));
    await send(full, name + ".png", "image/png");
    const sw = o.small || 1600, k = sw / Math.max(cv.width, cv.height);
    const s = document.createElement("canvas");
    s.width = Math.round(cv.width * k); s.height = Math.round(cv.height * k);
    const g = s.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(full, 0, 0, s.width, s.height);
    await send(s, name + ".s.jpg", "image/jpeg", 0.92);
    for (const [x, y, w, h, label] of o.crops || []) {
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").drawImage(full, x, y, w, h, 0, 0, w, h);
      await send(c, name + "." + label + ".png", "image/png");
    }
    return [cv.width, cv.height];
  };
  (async () => {
    for (;;) {
      if (window.__dead) return;
      try {
        const c = await (await fetch("/cmd?sid=" + new URLSearchParams(location.search).get("n"))).json();
        if (c.js) {
          let r;
          try { r = await new AF(c.js)(); } catch (e) { r = "EXC " + (e.stack || e); }
          await post("/res?id=" + c.id, JSON.stringify(r === undefined ? null : r));
        }
      } catch (e) { await new Promise((r) => setTimeout(r, 500)); }
    }
  })();
}

const body = (req) => new Promise((r) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => r(Buffer.concat(c))); });

http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  const send = (code, type, data) => { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(data); };
  if (u.pathname === "/" || u.pathname === "/index.html") {
    let html = fs.readFileSync(file, "utf8");
    if (!u.searchParams.has("raw")) html += HARNESS;
    return send(200, "text/html; charset=utf-8", html);
  }
  if (u.pathname === "/cmd") {
    if (u.searchParams.get("sid") !== process.env.SID) return send(200, "application/json", JSON.stringify({ id: 0, js: "location.replace(\"about:blank\");await new Promise(()=>{})" }));
    if (queue.length) return send(200, "application/json", JSON.stringify(queue.shift()));
    if (waiting) waiting.end("{}");
    waiting = res;
    res.writeHead(200, { "content-type": "application/json" });
    setTimeout(() => { if (waiting === res) { waiting = null; res.end("{}"); } }, 20000);
    return;
  }
  if (u.pathname === "/push") {
    const js = (await body(req)).toString();
    const id = nextId++;
    const cmd = { id, js };
    if (waiting) { waiting.end(JSON.stringify(cmd)); waiting = null; } else queue.push(cmd);
    const t = setTimeout(() => { results.delete(id); send(504, "text/plain", "timeout"); }, +(u.searchParams.get("t") || 120) * 1000);
    results.set(id, (r) => { clearTimeout(t); send(200, "application/json", r); });
    return;
  }
  if (u.pathname === "/res") {
    const b = (await body(req)).toString();
    const f = results.get(+u.searchParams.get("id"));
    if (f) { results.delete(+u.searchParams.get("id")); f(b); }
    return send(200, "text/plain", "ok");
  }
  if (u.pathname === "/shot") {
    const name = path.basename(u.searchParams.get("name"));
    fs.writeFileSync(path.join(out, name), await body(req));
    return send(200, "text/plain", "ok");
  }
  if (u.pathname === "/perf") {
    fs.writeFileSync(path.join(out, path.basename(u.searchParams.get("name") || "perf") + ".json"), await body(req));
    return send(200, "text/plain", "ok");
  }
  if (u.pathname === "/log") {
    const b = (await body(req)).toString();
    fs.appendFileSync(path.join(out, "log.txt"), b + "\n");
    return send(200, "text/plain", "ok");
  }
  send(404, "text/plain", "no");
}).listen(port, () => console.log("http://localhost:" + port));
