// Builds results/table1.csv (before = original page, after = fixed page) and results/paper_numbers.json (every number
// quoted in the paper that is not in table1.csv). usage: node node/paper_numbers.cjs  (archive root)
"use strict";
const fs = require("fs");
const J = f => JSON.parse(fs.readFileSync(f, "utf8"));
const ref = J("results/reference.json").results, corpus = J("corpus/corpus.json");
const so = J("results/summary-original.json"), sf = J("results/summary-fixed.json");
const ao = J("results/app-original.json"), af = J("results/app-fixed.json");
const arr = x => (x == null ? [] : [].concat(x)), key = r => r.id + "::" + r.measure;
// Table 1
const qs = [...new Set([...Object.keys(so.quantities), ...Object.keys(sf.quantities)])];
const row = q => { const o = so.quantities[q] || {}, f = sf.quantities[q] || {};
  return [JSON.stringify(q), o.checks || 0, o.passed || 0, f.checks || 0, f.passed || 0, o.max_difference ?? "", f.max_difference ?? "", (f.tolerance ?? o.tolerance) ?? ""]; };
const rows = qs.map(row);
const sum = i => rows.reduce((t, r) => t + Number(r[i]), 0);
rows.push(["TOTAL", sum(1), sum(2), sum(3), sum(4), "", "", ""]);
fs.writeFileSync("results/table1.csv", "quantity,checks_before,passed_before,checks_after,passed_after,max_difference_before,max_difference_after,tolerance\n" + rows.map(r => r.join(",")).join("\n") + "\n");
// descriptive numbers
const src = id => id.startsWith("fragility::dat.ns") ? "dat.ns" : id.startsWith("fragility::dat.ad") ? "dat.ad" : id.startsWith("metadat::") ? "metadat" : id.startsWith("probe::") ? "probe" : "worked";
const nIn = {}; for (const c of corpus) nIn[src(c.id)] = (nIn[src(c.id)] || 0) + 1;
const sig = ref.filter(r => r.status === "sig"), FIs = sig.map(r => r.FI).filter(x => x != null).sort((a, b) => a - b);
const sigBy = {}; for (const r of sig) sigBy[src(r.id)] = (sigBy[src(r.id)] || 0) + 1;
const ob = new Map(ao.configurations.map(c => [key(c), c])), fb = new Map(af.configurations.map(c => [key(c), c]));
const failCfg = s => new Set(s.failures.map(f => /^(.*?)(?: step \d+)?$/.exec(f.where)[1]));
const origFail = failCfg(so), fixFail = failCfg(sf);
const fiDiffOrig = sig.filter(r => ob.get(key(r)).FI !== r.FI).length;
const pooledDiffOrig = ref.filter(r => r.status !== "error" && so.failures.some(f => f.quantity === "pooled estimate" && f.where === key(r))).length;
const inputsWithDZ = corpus.filter(c => arr(c.e1).some((x, i) => (x === 0 && arr(c.e0)[i] === 0) || (x === arr(c.n1)[i] && arr(c.e0)[i] === arr(c.n0)[i])));
const rows_used = corpus.reduce((t, c) => t + arr(c.e1).length, 0);
const out = {
  inputs: corpus.length, inputs_by_source: nIn, configurations: ref.length, rows_used,
  status: { sig: sig.length, nonsig: ref.filter(r => r.status === "nonsig").length, error_k1: ref.filter(r => r.status === "error").length },
  sig_by_source: sigBy, FI_min: FIs[0], FI_max: FIs[FIs.length - 1], FI_median: FIs[Math.floor((FIs.length - 1) / 2)],
  cannot_be_altered: sig.filter(r => r.FI == null).length, modification_steps_R: sig.reduce((t, r) => t + arr(r.sid).length, 0),
  original: { checks: so.total.checks, passed: so.total.passed, failed_configurations: origFail.size, FI_differs: fiDiffOrig,
              pooled_differs_configurations: pooledDiffOrig, inputs_with_double_zero_or_all_event_rows: inputsWithDZ.length,
              k1_probe_FI: { OR: ob.get("probe::P1-k1::OR").FI, RR: ob.get("probe::P1-k1::RR").FI, RD: ob.get("probe::P1-k1::RD").FI },
              page_probes_failed: so.failures.filter(f => f.quantity === "page-input probes").map(f => f.where) },
  fixed: { checks: sf.total.checks, passed: sf.total.passed, failed_configurations: fixFail.size, tie_attributable: sf.tie_attributable,
           max_numeric_difference_nonpath: Math.max(...["pooled estimate", "CI lower", "CI upper", "FQ"].map(q => sf.quantities[q].max_difference)),
           max_step_difference_excluding_ties: null },
};
// largest step-fit difference over configurations whose path agrees fully
const tieCfg = new Set(J("results/ties-fixed.json").map(t => t.id + "::" + t.measure));
let m = 0; for (const r of sig) { if (tieCfg.has(key(r))) continue; const a = fb.get(key(r));
  for (const [x, y] of [[a.est_iter, r.est_iter], [a.lb_iter, r.lb_iter], [a.ub_iter, r.ub_iter]]) arr(y).forEach((v, i) => { m = Math.max(m, Math.abs(arr(x)[i] - v) / Math.max(1, Math.abs(v))); }); }
out.fixed.max_step_difference_excluding_ties = m;
out.fixed.max_numeric_difference_all_agreeing = Math.max(m, out.fixed.max_numeric_difference_nonpath);
fs.writeFileSync("results/paper_numbers.json", JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out, null, 1));
