// Runs the allmeta fragility page in Node exactly as the browser loads it: every <script> of index.html, external and
// inline, in document order, in one VM context with a small simulated document. For each corpus configuration it sets
// the textarea and the measure <select>, fires the page's own "Compute" click handler, and records
//  - the engine call the page made (window.AlmFragility.fragility arguments and full-precision result),
//  - the page's DOM output (result table text, listed modifications),
//  - the per-step pooled fit replayed with the page engine's own _pool along the page's modification path.
// usage: node node/run_page.cjs <app dir containing fragility/index.html> <corpus.json> <out.json> [page-probes.json]
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const [APP, CORPUS, OUT, PROBES] = process.argv.slice(2);
const html = fs.readFileSync(path.join(APP, "fragility", "index.html"), "utf8");

// ---- simulated document -------------------------------------------------------------------------------------
function makeEl(id, tag) {
  const el = { id, tagName: (tag || "div").toUpperCase(), value: "", _html: "", listeners: {}, dataset: {}, style: {},
    attributes: {}, children: [], parentNode: null,
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
    dispatch(t) { (this.listeners[t] || []).forEach(f => f.call(this, { type: t, target: this })); },
    setAttribute(k, v) { this.attributes[k] = String(v); }, getAttribute(k) { return this.attributes[k]; },
    closest() { return null; },
    insertBefore(n) { n.parentNode = this; this.children.push(n); return n; },
    appendChild(n) { n.parentNode = this; this.children.push(n); return n; } };
  Object.defineProperty(el, "innerHTML", { get() { return this._html; }, set(v) { this._html = String(v); } });
  return el;
}
const ids = {};
for (const m of html.matchAll(/<(\w+)[^>]*\sid="([^"]+)"/g)) ids[m[2]] = makeEl(m[2], m[1]);
const body = makeEl("body", "body");
for (const k in ids) ids[k].parentNode = body;
const document = { readyState: "complete", body,
  getElementById: id => ids[id] || null, querySelectorAll: () => [], querySelector: () => null,
  createElement: t => makeEl(null, t), addEventListener() {} };
const ctx = { document, console, Math, JSON, Number, String, Array, Object, isFinite, isNaN, parseFloat, parseInt };
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);

// ---- load every script in document order ----------------------------------------------------------------------
const loaded = [];
for (const m of html.matchAll(/<script(?:\s+src="([^"]+)")?[^>]*>([\s\S]*?)<\/script>/g)) {
  if (m[1]) { const f = path.join(APP, "fragility", m[1]); vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f }); loaded.push(m[1]); }
  else {
    if (!ctx.__wrapped && ctx.AlmFragility) { // record the exact engine call the page's run() makes
      const real = ctx.AlmFragility.fragility; ctx.__calls = [];
      ctx.AlmFragility.fragility = function (studies, opts) { const r = real(studies, opts);
        ctx.__calls.push({ studies: JSON.parse(JSON.stringify(studies)), opts: JSON.parse(JSON.stringify(opts)), result: r }); return r; };
      ctx.__wrapped = true;
    }
    vm.runInContext(m[2], ctx, { filename: "index.html#inline" }); loaded.push("inline");
  }
}
const $ = id => ids[id];
const text = h => h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
function readTable() {
  const rows = {};
  for (const m of $("tbody").innerHTML.matchAll(/<tr>(?:<th>([^<]*)<\/th>)?(.*?)<\/tr>/g)) rows[m[1] == null ? "_" : text(m[1])] = text(m[2]);
  return rows;
}
function readMods() { return [...$("mods").innerHTML.matchAll(/<li>(.*?)<\/li>/g)].map(m => text(m[1])); }
function runPage(dataText, measure) {
  ctx.__calls.length = 0;
  $("data").value = dataText; $("measure").value = measure;
  $("tbody").innerHTML = ""; $("mods").innerHTML = "";
  try { $("btn-run").dispatch("click"); }
  catch (e) { return { call: null, table: {}, mods: [], engineCalls: ctx.__calls.length, pageError: String(e && e.message || e) }; }
  const call = ctx.__calls.length ? ctx.__calls[ctx.__calls.length - 1] : null;
  return { call, table: readTable(), mods: readMods(), engineCalls: ctx.__calls.length };
}
const arr = x => (x == null ? [] : [].concat(x));

// ---- corpus configurations --------------------------------------------------------------------------------------
const corpus = JSON.parse(fs.readFileSync(CORPUS, "utf8"));
const out = { app: path.relative(process.cwd(), path.resolve(APP)).replace(/\\/g, "/"),scripts: loaded, configurations: [], pageProbes: [] };
for (const inp of corpus) {
  const e1 = arr(inp.e1), n1 = arr(inp.n1), e0 = arr(inp.e0), n0 = arr(inp.n0);
  const lines = e1.map((_, i) => `${e1[i]}, ${n1[i]}, ${e0[i]}, ${n0[i]}`).join("\n");
  for (const M of ["OR", "RR", "RD"]) {
    const pg = runPage(lines, M);
    const rec = { id: inp.id, measure: M, k: e1.length, table: pg.table, mods: pg.mods, engineCalls: pg.engineCalls };
    if (pg.pageError) rec.pageError = pg.pageError;
    if (pg.call) {
      const r = pg.call.result;
      rec.parsed = pg.call.studies.length;
      rec.FI = r.FI; rec.FQ = r.FQ; rec.dir = r.dir;
      rec.est = r.pooled.est; rec.lb = r.pooled.lo; rec.ub = r.pooled.hi;
      rec.path = (r.modifications || []).map(m => [m.study, m.arm, m.dir]);
      // replay the path with the page engine's own _pool: fit after every applied modification, and the final table
      const a = e1.slice(), b = e1.map((x, i) => n1[i] - x), c = e0.slice(), d = e0.map((x, i) => n0[i] - x);
      rec.est_iter = []; rec.lb_iter = []; rec.ub_iter = [];
      for (const [s, arm, dlt] of rec.path) {
        if (arm === "control") { c[s - 1] += dlt; d[s - 1] -= dlt; } else { a[s - 1] += dlt; b[s - 1] -= dlt; }
        const p = ctx.AlmFragility._pool(a, b, c, d, M);
        rec.est_iter.push(p ? p.mu : null); rec.lb_iter.push(p ? p.ciLo : null); rec.ub_iter.push(p ? p.ciHi : null);
      }
      rec.mod_e1 = a; rec.mod_e0 = c;
    }
    out.configurations.push(rec);
  }
}
// ---- page-input (parser) probes ---------------------------------------------------------------------------------
if (PROBES) for (const p of JSON.parse(fs.readFileSync(PROBES, "utf8"))) {
  const pg = runPage(p.text, "OR");
  out.pageProbes.push({ id: p.id, parsed: pg.call ? pg.call.studies : [], table: pg.table, mods: pg.mods });
}
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`PAGE RUN: ${out.configurations.length} configurations, ${out.pageProbes.length} page probes; scripts ${loaded.join(" | ")}`);
