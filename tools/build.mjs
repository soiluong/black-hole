// Builds the single-file deliverable: src/index.html -> index.html (WGSL, JS and CSS minified).
// Usage: node tools/build.mjs   (needs network once, for `npx terser`)
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const src = fs.readFileSync("src/index.html", "utf8");
const wgsl = (c) => c
  .replace(/\/\/[^\n]*/g, "")
  .replace(/\s+/g, " ")
  .replace(/ ?([,;(){}=*\/<>:|&!\[\]]) ?/g, "$1")
  .replace(/([^-]) ?-> ?/g, "$1->") // arrows; other + and - keep their spaces so `a - -b` stays valid
  .trim();

const m = src.match(/^([\s\S]*?)<script>([\s\S]*)<\/script>([\s\S]*)$/);
let [, head, js, tail] = m;
js = js.replace(/\/\*wgsl\*\/`([\s\S]*?)`/g, (_, c) => "`" + wgsl(c) + "`");
fs.writeFileSync("/tmp/bh-build.js", js);
js = execFileSync("npx", ["--yes", "terser@5", "/tmp/bh-build.js", "--compress", "passes=2,ecma=2022,unsafe_math=false", "--mangle", "toplevel", "--ecma", "2022"], { encoding: "utf8", maxBuffer: 1 << 26 }).trim();
head = head
  .replace(/<style>([\s\S]*?)<\/style>/, (_, c) => "<style>" + c.replace(/\s+/g, " ").replace(/ ?([{};:,]) ?/g, "$1").replace(/;}/g, "}").trim() + "</style>")
  .replace(/\n(?=<)/g, "");
const out = head + "<script>" + js + "</script>";
fs.writeFileSync("index.html", out);
const gz = execFileSync("gzip", ["-9", "-c", "index.html"]).length;
console.log(`index.html ${out.length} bytes (${(out.length / 1024).toFixed(1)} kB), gzip ${gz} bytes (${(gz / 1024).toFixed(1)} kB); source ${src.length} bytes`);
