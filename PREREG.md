# PREREG — paper 33: allmeta `fragility/` vs R `fragility` 2.0 (`frag.ma`)

Written 2026-10-21 BEFORE any app-vs-R result was computed. At the time of writing only the source code of the app
(`fragility/index.html`, `shared/fragility.js`, `shared/ma-core.js`) and of `fragility::frag.ma` had been read, and
dataset column names listed. No fit, no FI and no significance status has been computed for any dataset.

## Software pinned
- App: allmeta `main` at commit 31e48df21ba12b1d69618417387714e5d897811b (page `fragility/index.html`; it loads, in
  order, `../shared/build-info.js`, `../shared/ma-core.js`, `../shared/fragility.js`, the inline script, and
  `../hub/shared/a11y-landmarks.js`).
- R 4.6.0; fragility 2.0 (CRAN), metafor 5.2-1, metadat 1.6-0, jsonlite 2.0.0. Versions are asserted fail-closed.
- Oracle call: `fragility::frag.ma(e0, n0, e1, n1, measure = M, method = "DL", alpha = 0.05)` with every other
  argument at its default (test = "z", drop00 = FALSE, mod.dir = "both", null OR = RR = 1, RD = 0). The page states
  that it matches `frag.ma(method="DL")`, so the defaults are the specification. Group 1 = treatment (`e1, n1`, the
  page's first two fields), group 0 = control.
- Measures M in {OR, RR, RD}: every input is run with all three (one configuration = input x measure).

## Corpus (fixed now)
A. fragility package examples
 - `dat.ns`: every `ma.id` (each is one meta-analysis), as an input.
 - `dat.ad`: the whole data frame as one input.
 - (`dat.sc`, `dat.copd` are network data for `frag.nma`; out of scope for the page. `dat.fis` is survival data.)
B. metadat 1.6-0 binary two-group data (rows with NA in any of the four counts excluded; per-input row ledger kept):
 bcg (tpos, tpos+tneg, cpos, cpos+cneg) · colditz1994 (same) · anand1999, egger2001, graves2010, hahn2001,
 laopaiboon2015, lau1992, lee2004, li2007, linde2005, nielweise2007, hine1989 (ai, n1i, ci, n2i) ·
 axfors2021 (hcq_arm_event, hcq_arm_total, control_arm_event, control_arm_total) · bassler2004, greb2008,
 moore1998, quan2000 (Ee, Ne, Ec, Nc) · damico2009 (xt, nt, xc, nc) · dorn2007 (x.a, n.a, x.p, n.p) ·
 hartmannboyce2018 (x.nrt, n.nrt, x.ctrl, n.ctrl; all rows) · viechtbauer2021 (xTi, nTi, xCi, nCi) ·
 thompson1999 (ihd.exp, ihd.exp+noihd.exp, ihd.cont, ihd.cont+noihd.cont) ·
 vanhowe1999 (cir.pos, cir.pos+cir.neg, non.pos, non.pos+non.neg) ·
 landenberger2005 (n.cbt.rec, n.cbt.rec+n.cbt.non, n.ctrl.rec, n.ctrl.rec+n.ctrl.non) ·
 nissen2007 (infarction; death: treat.X, treat.total, cont.X, cont.total) ·
 cannon2006 (ep1..ep6: epKt, nt, epKc, nc) · chiarito2020 (mi, stroke, death, vdeath: p2y12.X, p2y12.total,
 aspirin.X, aspirin.total) · karner2014 (exa, sexa, hospi, deaths, sae, dropout: tiotropium.X, tiotropium.total,
 placebo.X, placebo.total) · collins1985a (b, o, d: X.xti, nti, X.xci, nci) · collins1985b (pre: pre.xti,
 pre.nti, pre.xci, pre.nci; ped, stb, ned: X.xti, fup.nti, X.xci, fup.nci) · yusuf1985 (one input per `table`).
 Inputs whose R fit is significant are "significant configurations"; the others are refusal configurations
 (classification compared). An input with k = 1 is a k = 1 probe (frag.ma stops with an error; see C).
C. Edge probes (literal tables, in `corpus/probes.json`):
 P1 k = 1 (2/50 vs 15/50) -> R stops ("use frag.study"); the page must give no FI.
 P2 non-significant (10/100 vs 12/100; 8/90 vs 9/95; 11/120 vs 10/118) -> page gives no FI (refusal).
 P3 significant set + one double-zero study (0/20 vs 0/20) -> R default drop00 = FALSE keeps it (+1/2).
 P4 significant set + one all-events study (20/20 vs 20/20).
 P5 tie-breaking: three identical studies (4/60 vs 14/60) + two others.
 P6 effect above the null (treatment harmful) -> mirror direction.
 P7 single zero cell studies (0/40 vs 9/40; 1/35 vs 8/36; 0/50 vs 7/50).
 P8 the page's built-in example (5 studies).
 Page-input probes (parser; no R analogue): an empty count field ("5,,3,10" and ",10,3,10"), a non-integer count
 ("2.5,20,6,20"), events > total, negative counts, fewer than four fields, a label field, comment and blank lines.
 Expected: every malformed line is skipped and listed; an empty field is never read as zero; a non-integer count
 is not used as a fractional count (R would round it with a message; skipping is accepted).
D. Worked example: one CC-BY orthopaedic meta-analysis with a significant binary pooled result, chosen for the
 paper; it is added as an extra input with the same checks once selected (selection recorded in WORKED_EXAMPLE.md
 before it is run).

## Quantities and tolerances
Per configuration (engine = `window.AlmFragility.fragility` as loaded by the page in Node.js; page = the DOM output
of the page's own `run()` after setting the textarea and the measure select):
 1. significance status of the original DL fit (exact).
 2. pooled estimate, CI lower, CI upper of the original fit (log scale for OR/RR): |app - R| / max(1, |R|) <= 1e-9.
    DL is closed form, so no iterative tolerance is needed.
 3. significant configurations: FI (exact), FQ (<= 1e-9 rel.), direction string category (exact; app
    "significance altered to non-significance" / "significance cannot be altered" vs R `dir`).
 4. modification path: for every step, study index, group and +/-1 direction (exact) — compared against R
    `sid.iter`, `g0.mod.iter`, `g1.mod.iter`.
 5. per-step pooled estimate and CI bounds after each applied modification (R `est.iter`, `ci.iter`) against the
    page engine's `_pool` replayed along the app's path (<= 1e-9 rel.). Only meaningful while paths agree; if a path
    diverges, steps from the divergence on are counted as failures.
 6. refusal configurations (non-significant, k = 1): the page gives FI = n/a (exact). R's non-significant FI
    (altering to significance) is out of the page's stated scope and is NOT compared.
 7. page DOM text (significant and refusal configurations): the "Pooled M (DL)" cell, FI cell, FQ cell, direction
    cell and the number of listed modifications must equal strings formed from the R values with the page's own
    formatting (toFixed(3) of exp(.) for OR/RR, of the value for RD; FQ toFixed(5)). A string mismatch where the R value
    lies within 1e-9 of a rounding boundary is reported as tolerance-equivalent (not expected to occur).
 8. data-modified table (R `data.mod`) equals the app path applied to the input (exact counts).
Planted defects (each must make the gate FAIL, recorded in `results/planted.txt`):
 D1 perturb one app CI upper bound by 1e-8 relative; D2 drop one configuration from the app output;
 D3 swap the arm of one modification step.
Gate: PASS iff every check passes and the number of configurations equals the corpus count; otherwise FAIL.
Defects found are fixed on branch `f1000/p33-fragility` (failing test first), and both the original page
(31e48df) and the fixed page are reported (N/N for each).

## Addenda (dated; none changes a tolerance, quantity or corpus input)
- 2026-10-21 22:05, before any R result existed: two parser probes were added to the page-input list
  (`trailing-junk` "8oops, 100, 18, 100" and `tab-separated`), expectation as for the other malformed/valid lines.
- 2026-10-22 00:05: R/reference.R was made resumable (per-configuration cache) after the first run was stopped by a
  tool time limit; the oracle call is unchanged.
- 2026-10-22 04:50, AFTER the results (post hoc, labelled as such everywhere it is used): the strict pre-registered
  gate is kept and reported unchanged (fixed page 82,844/82,893 = FAIL). 49 failures in 9 configurations occur at a
  step where the app's candidate and frag.ma's candidate give watched CI limits equal to within 2.0e-15 (relative;
  some bit-identical in the app's arithmetic): which one wins depends on last-bit rounding in metafor vs JavaScript.
  A SECOND, post-hoc "tie-qualified" gate is added (node/tie_diagnostic.cjs + compare.cjs --ties): it passes only if
  every failure is a path / step-fit / modified-table check at or after a first divergent step whose two candidate
  limits agree within 1e-12; any other failure fails it. The planted defects are tested against this gate.
