// Near-tie diagnostic: for every configuration whose modification path differs from frag.ma, replay the common prefix
// with the page engine, then evaluate the app's and R's candidate at the first divergent step with the page engine's
// _pool. Reports the watched CI bound of both candidates and their relative difference.
// usage: node node/tie_diagnostic.cjs <reference.json> <app dir> <corpus.json> [out.json]
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const [REF, APP, CORPUS, OUT] = process.argv.slice(2);
const ctx = { console, Math }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ["shared/ma-core.js", "shared/fragility.js"]) vm.runInContext(fs.readFileSync(path.join(APP, f), "utf8"), ctx);
const F = ctx.AlmFragility, arr = x => (x == null ? [] : [].concat(x));
const ref = JSON.parse(fs.readFileSync(REF, "utf8")).results, corpus = JSON.parse(fs.readFileSync(CORPUS, "utf8"));
const rows = [];
for (const r of ref.filter(x => x.status === "sig")) {
  const inp = corpus.find(c => c.id === r.id), e1 = arr(inp.e1), n1 = arr(inp.n1), e0 = arr(inp.e0), n0 = arr(inp.n0);
  const app = F.fragility(e1.map((_, i) => ({ e1: e1[i], n1: n1[i], e0: e0[i], n0: n0[i] })), { measure: r.measure });
  const ap = app.modifications.map(m => [m.study, m.arm, m.dir]);
  const rp = arr(r.sid).map((s, i) => [s, arr(r.g0)[i] !== 0 ? "control" : "treatment", arr(r.g0)[i] !== 0 ? arr(r.g0)[i] : arr(r.g1)[i]]);
  let j = rp.findIndex((s, i) => JSON.stringify(s) !== JSON.stringify(ap[i]));
  if (j < 0 && rp.length === ap.length) continue;
  if (j < 0) j = Math.min(rp.length, ap.length);              // one path is a prefix of the other
  const a = e1.slice(), b = e1.map((x, i) => n1[i] - x), c = e0.slice(), d = e0.map((x, i) => n0[i] - x);
  const apply = (A, B, C, D, [s, arm, dl]) => { if (arm === "control") { C[s - 1] += dl; D[s - 1] -= dl; } else { A[s - 1] += dl; B[s - 1] -= dl; } };
  for (let i = 0; i < j; i++) apply(a, b, c, d, ap[i]);
  const less = r.ub < 0;
  const bound = m => { if (!m) return null; const A = a.slice(), B = b.slice(), C = c.slice(), D = d.slice(); apply(A, B, C, D, m);
    const p = F._pool(A, B, C, D, r.measure); return p ? (less ? p.ciHi : p.ciLo) : null; };
  const ba = bound(ap[j]), br = bound(rp[j]);
  const rel = ba == null || br == null ? Infinity : Math.abs(ba - br) / Math.max(1e-300, Math.abs(br));
  rows.push({ id: r.id, measure: r.measure, step: j + 1, last_step: j === rp.length - 1, app: ap[j] || null, R: rp[j] || null,
              app_bound: ba, R_bound: br, rel_diff: rel, R_step_bound: less ? arr(r.ub_iter)[j] : arr(r.lb_iter)[j] });
}
for (const x of rows) console.log(`${x.id} ${x.measure} step ${x.step}${x.last_step ? " (last)" : ""}: app ${JSON.stringify(x.app)} bound ${x.app_bound} | R ${JSON.stringify(x.R)} bound(app engine) ${x.R_bound} R-reported ${x.R_step_bound} | rel diff ${x.rel_diff.toExponential(2)}`);
console.log(`${rows.length} divergent configurations; max relative bound difference ${Math.max(...rows.map(x => x.rel_diff)).toExponential(2)}`);
if (OUT) fs.writeFileSync(OUT, JSON.stringify(rows, null, 1));
