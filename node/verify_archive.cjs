// Static archive verifier: node node/verify_archive.cjs   (run from the archive root)
// Checks: SHA-256 inventory; app snapshot hashes against app/*/app-sha256.json; the fixed snapshot differs from the
// original only in files touched by bench/fix.patch; archived summaries agree with expected/paper_values.json;
// metadata placeholders; text hygiene (no local user paths). Prints ARCHIVE PASS or exits nonzero.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const sha = f => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const fails = []; const ok = (c, m) => { if (!c) fails.push(m); };
function walk(d, out = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.posix.join(d, e.name); if (e.isDirectory()) { if (![".git", ".validate-work", ".ref-cache"].includes(e.name)) walk(p, out); } else out.push(p); } return out; }
const files = walk(".").map(f => f.replace(/^\.\//, "")).filter(f => f !== "SOURCE_SHA256.json");
const pins = JSON.parse(fs.readFileSync("SOURCE_SHA256.json", "utf8"));
ok(files.length === Object.keys(pins).length && files.every(f => pins[f]), "inventory mismatch");
for (const f of Object.keys(pins)) ok(fs.existsSync(f) && sha(f) === pins[f], "sha256 " + f);
for (const v of ["original", "fixed"]) {
  const m = JSON.parse(fs.readFileSync(`app/${v}/app-sha256.json`, "utf8"));
  for (const [f, h] of Object.entries(m.files)) ok(sha(`app/${v}/${f}`) === h, `app/${v}/${f} hash`);
}
const patch = fs.readFileSync("bench/fix.patch", "utf8");
const touched = new Set([...patch.matchAll(/^\+\+\+ b\/(.+)$/gm)].map(m => m[1]));
const o = JSON.parse(fs.readFileSync("app/original/app-sha256.json", "utf8")).files, x = JSON.parse(fs.readFileSync("app/fixed/app-sha256.json", "utf8")).files;
for (const f of Object.keys(o)) ok((o[f] === x[f]) === !touched.has(f), `fixed vs original: ${f} ${touched.has(f) ? "should differ" : "should be identical"}`);
const ev = JSON.parse(fs.readFileSync("expected/paper_values.json", "utf8"));
for (const v of ["original", "fixed"]) {
  const s = JSON.parse(fs.readFileSync(`results/summary-${v}.json`, "utf8"));
  ok(s.total.checks === ev[v].checks && s.total.passed === ev[v].passed && s.pass === ev[v].pass, `summary-${v} vs paper_values`);
}
for (const f of ["CITATION.cff", ".zenodo.json"]) { const t = fs.readFileSync(f, "utf8");
  ok(!t.includes("<ALLMETA") && t.includes("v1.10.0") && t.includes("10.5281/zenodo.24515927"), f + " release v1.10.0 / DOI"); }
for (const f of files.filter(f => /\.(md|R|cjs|json|cff|txt|csv|log)$/.test(f))) {
  const t = fs.readFileSync(f, "utf8"); ok(!/C:[\\/]Users[\\/]/i.test(t), "local user path in " + f); }
if (fails.length) { console.log("ARCHIVE FAIL"); fails.forEach(f => console.log("  " + f)); process.exit(1); }
console.log(`ARCHIVE PASS: ${files.length} files, app snapshots verified, patch scope ${[...touched].join(", ")}`);
