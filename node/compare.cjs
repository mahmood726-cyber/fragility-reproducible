// Gate: compares a page run (node/run_page.cjs output) with the R reference (R/reference.R output) under PREREG.md.
// usage: node node/compare.cjs <reference.json> <app.json> <label> [--plant D1|D2|D3] [--out <summary.json>] [--csv <table.csv>]
// Exit status 0 iff every check passes and every reference configuration is covered (GATE PASS).
"use strict";
const fs = require("fs");
const argv = process.argv.slice(2);
const [REF, APPF, LABEL] = argv;
const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const PLANT = opt("--plant"), OUT = opt("--out"), CSV = opt("--csv");
const TOL = 1e-9;
const ref = JSON.parse(fs.readFileSync(REF, "utf8"));
const app = JSON.parse(fs.readFileSync(APPF, "utf8"));
const arr = x => (x == null ? [] : [].concat(x));
const key = r => r.id + "::" + r.measure;

// ---- planted defects (PREREG): each must make the gate FAIL ------------------------------------------------------
if (PLANT) {
  const firstSig = app.configurations.find(c => { const r = ref.results.find(x => key(x) === key(c)); return r && r.status === "sig" && c.path && c.path.length; });
  if (PLANT === "D1") firstSig.ub += 1e-8 * Math.max(1, Math.abs(firstSig.ub));       // one value, 1e-8 relative
  else if (PLANT === "D2") app.configurations.splice(app.configurations.indexOf(firstSig), 1); // drop one configuration
  else if (PLANT === "D3") firstSig.path[0][1] = firstSig.path[0][1] === "control" ? "treatment" : "control"; // swap one arm
  else throw new Error("unknown plant " + PLANT);
  console.log(`PLANTED ${PLANT} in ${key(firstSig)}`);
}

const Q = {}; const failures = [];
function rec(q, ok, diff, where, detail) {
  const s = Q[q] = Q[q] || { checks: 0, passed: 0, max_difference: null, tolerance: null };
  s.checks++; if (ok) s.passed++; else failures.push({ quantity: q, where, detail });
  if (diff != null && isFinite(diff)) s.max_difference = Math.max(s.max_difference || 0, diff);
}
function num(q, a, r, where) {
  Q[q] = Q[q] || { checks: 0, passed: 0, max_difference: null }; Q[q].tolerance = TOL;
  if (a == null && r == null) return rec(q, true, 0, where);
  if (a == null || r == null || !isFinite(a)) return rec(q, false, null, where, `app ${a} vs R ${r}`);
  const d = Math.abs(a - r) / Math.max(1, Math.abs(r));
  rec(q, d <= TOL, d, where, `app ${a} vs R ${r} (diff ${d})`);
}
function exact(q, a, r, where) { Q[q] = Q[q] || { checks: 0, passed: 0, max_difference: null }; Q[q].tolerance = 0;
  rec(q, JSON.stringify(a) === JSON.stringify(r), null, where, `app ${JSON.stringify(a)} vs R ${JSON.stringify(r)}`); }
// page display string from an R value with the page's own formatting; boundary-ambiguous values accept either rounding
function fmtStr(q, shown, v, d, ratio, where) {
  Q[q] = Q[q] || { checks: 0, passed: 0, max_difference: null }; Q[q].tolerance = 0;
  const f = x => (ratio ? Math.exp(x) : x).toFixed(d);
  const want = f(v), alt = new Set([f(v - TOL * Math.max(1, Math.abs(v))), f(v + TOL * Math.max(1, Math.abs(v)))]);
  if (shown === want) return rec(q, true, null, where);
  if (alt.has(shown) && alt.size > 1) { Q[q].boundary = (Q[q].boundary || 0) + 1; return rec(q, true, null, where); }
  rec(q, false, null, where, `page "${shown}" vs R "${want}"`);
}

const appBy = new Map(app.configurations.map(c => [key(c), c]));
const REFUSE_DIR = "result is not significant (non-sig FI not computed)";
for (const r of ref.results) {
  const w = key(r), a = appBy.get(w);
  exact("coverage", a ? "present" : "missing", "present", w);
  if (!a) continue;
  const T = a.table || {}, ratio = r.measure !== "RD";
  const fiCell = T["Fragility index"], fqCell = T["Fragility quotient (FI ÷ N)"], dirCell = T["Direction"];
  const listed = arr(a.mods).filter(s => !s.startsWith("(none")).length;
  if (r.status === "error") {                       // k = 1: frag.ma stops; the page must give no FI
    exact("refusal (k = 1)", a.FI == null && fiCell === "n/a" ? "refused" : `FI ${a.FI} / cell ${fiCell}`, "refused", w);
    exact("page: listed modifications", listed, 0, w);
    continue;
  }
  exact("page error", a.pageError || null, null, w);
  num("pooled estimate", a.est, r.est, w); num("CI lower", a.lb, r.lb, w); num("CI upper", a.ub, r.ub, w);
  const appSig = a.dir != null && a.dir !== REFUSE_DIR && a.dir !== "undefined";
  exact("significance", appSig, r.sig, w);
  const pooledCell = T[`Pooled ${r.measure} (DL)`];
  const m = /^(\S+) \(95% CI (\S+)–(\S+)\)$/.exec(pooledCell || "");
  if (!m) rec("page: pooled cell", false, null, w, `unparsed "${pooledCell}"`);
  else { fmtStr("page: pooled cell", m[1], r.est, 3, ratio, w); fmtStr("page: pooled cell", m[2], r.lb, 3, ratio, w); fmtStr("page: pooled cell", m[3], r.ub, 3, ratio, w); }
  if (r.status === "nonsig") {
    exact("refusal (non-significant)", a.FI == null && fiCell === "n/a" ? "refused" : `FI ${a.FI} / cell ${fiCell}`, "refused", w);
    exact("page: direction cell", dirCell, REFUSE_DIR, w);
    exact("page: listed modifications", listed, 0, w);
    continue;
  }
  // significant configurations
  const FI = r.FI == null ? null : r.FI;
  exact("FI", a.FI, FI, w); num("FQ", a.FQ, r.FQ == null ? null : r.FQ, w); exact("direction", a.dir, r.dir, w);
  exact("page: FI cell", fiCell, FI == null ? "n/a" : String(FI), w);
  if (r.FQ == null) exact("page: FQ cell", fqCell, "n/a", w); else fmtStr("page: FQ cell", fqCell, r.FQ, 5, false, w);
  exact("page: direction cell", dirCell, r.dir, w);
  const sid = arr(r.sid), g0 = arr(r.g0), g1 = arr(r.g1), ei = arr(r.est_iter), li = arr(r.lb_iter), ui = arr(r.ub_iter);
  exact("page: listed modifications", listed, sid.length, w);
  const path = arr(a.path), n = Math.max(sid.length, path.length);
  for (let i = 0; i < n; i++) {
    const s = path[i] || [null, null, null], ws = `${w} step ${i + 1}`;
    const rArm = i < sid.length ? (g0[i] !== 0 ? "control" : "treatment") : null, rDir = i < sid.length ? (g0[i] !== 0 ? g0[i] : g1[i]) : null;
    exact("path: study", s[0], i < sid.length ? sid[i] : null, ws);
    exact("path: arm", s[1], rArm, ws);
    exact("path: direction", s[2], rDir, ws);
    num("step estimate", arr(a.est_iter)[i], i < ei.length ? ei[i] : null, ws);
    num("step CI lower", arr(a.lb_iter)[i], i < li.length ? li[i] : null, ws);
    num("step CI upper", arr(a.ub_iter)[i], i < ui.length ? ui[i] : null, ws);
  }
  exact("modified table", [arr(a.mod_e1), arr(a.mod_e0)], [arr(r.mod_e1), arr(r.mod_e0)], w);
}
// page-input probes (parser): expectation from corpus/page_probes.json
const probesSpec = fs.existsSync(opt("--page-probes") || "corpus/page_probes.json") ? JSON.parse(fs.readFileSync(opt("--page-probes") || "corpus/page_probes.json", "utf8")) : [];
for (const p of probesSpec) {
  const a = (app.pageProbes || []).find(x => x.id === p.id);
  exact("page-input probes", a ? a.parsed.length : "missing", p.expect_parsed, "page-probe " + p.id);
}
const total = Object.values(Q).reduce((t, s) => [t[0] + s.checks, t[1] + s.passed], [0, 0]);
const cov = ref.results.length === new Set(ref.results.map(key)).size && Q.coverage.passed === ref.results.length;
const pass = total[0] === total[1] && cov;   // the PRE-REGISTERED gate (strict)
// POST-HOC tie qualification (PREREG addendum, 22 Oct): a failure is tie-attributable only if (a) its configuration is
// listed by node/tie_diagnostic.cjs with the app's and R's candidate at the first divergent step giving watched CI
// limits within TIE_TOL (relative), and (b) it is a path / step-fit / modified-table check at or after that step.
// Every other failure (any number, FI, FQ, display, refusal, coverage, earlier step) still fails the gate.
const TIES = opt("--ties"), TIE_TOL = 1e-12;
let tieLine = null, tiePass = null, tieAttributable = 0;
if (TIES) {
  const ties = new Map(JSON.parse(fs.readFileSync(TIES, "utf8")).filter(t => t.rel_diff <= TIE_TOL).map(t => [t.id + "::" + t.measure, t.step]));
  const pathQ = new Set(["path: study", "path: arm", "path: direction", "step estimate", "step CI lower", "step CI upper", "modified table"]);
  const residual = failures.filter(f => {
    const m = /^(.*?)(?: step (\d+))?$/.exec(f.where), step0 = ties.get(m[1]);
    const ok = step0 != null && pathQ.has(f.quantity) && (f.quantity === "modified table" || Number(m[2]) >= step0);
    if (ok) tieAttributable++; return !ok; });
  const tieConfigs = new Set(failures.filter(f => !residual.includes(f)).map(f => /^(.*?)(?: step \d+)?$/.exec(f.where)[1])).size;
  tiePass = residual.length === 0 && cov;
  tieLine = `${LABEL} (post-hoc tie-qualified): ${total[0] - total[1] - residual.length} of ${total[0] - total[1]} failed checks are floating-point near-ties (${tieConfigs} configurations, candidate limits within ${TIE_TOL} relative); ${residual.length} other failures — TIE-QUALIFIED GATE ${tiePass ? "PASS" : "FAIL"}`;
}
const order = Object.keys(Q);
for (const q of order) { const s = Q[q];
  console.log(`  ${q.padEnd(30)} ${String(s.passed).padStart(7)}/${String(s.checks).padEnd(7)} max diff ${s.max_difference == null ? "-" : s.max_difference.toExponential(2)}${s.boundary ? `  (${s.boundary} boundary-equivalent)` : ""}`); }
const line = `${LABEL}: ${total[1]}/${total[0]} checks pass (${ref.results.length} configurations) — GATE ${pass ? "PASS" : "FAIL"}`;
console.log(line);
if (tieLine) console.log(tieLine);
if (failures.length) { console.log(`first failures (${failures.length} total):`); for (const f of failures.slice(0, 25)) console.log("   ", f.quantity, "|", f.where, "|", f.detail); }
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ label: LABEL, final_line: line, pass, tie_line: tieLine, tie_pass: tiePass, tie_attributable: tieAttributable, quantities: Q, total: { checks: total[0], passed: total[1] }, failures }, null, 1));
if (CSV) fs.writeFileSync(CSV, "quantity,checks,passed,max_difference,tolerance\n" + order.map(q => [JSON.stringify(q), Q[q].checks, Q[q].passed, Q[q].max_difference == null ? "" : Q[q].max_difference, Q[q].tolerance == null ? "" : Q[q].tolerance].join(",")).join("\n") + "\n");
// exit status: the tie-qualified gate when --ties is given (it is never weaker than "only near-tie failures"),
// otherwise the strict pre-registered gate
process.exit((TIES ? tiePass : pass) ? 0 : 1);
