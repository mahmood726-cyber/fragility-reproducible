# Fragility index for meta-analysis in the browser: validation against the R package fragility

Validated page: the allmeta `fragility` app (`fragility/index.html`, `shared/fragility.js`, `shared/ma-core.js`) at
source commit `31e48df21ba12b1d69618417387714e5d897811b` (allmeta main, `app/original`) and at commit
`f3f13eab844fa374834fa2ae9a303c8bfbbb6a84` on branch `f1000/p33-fragility` (`app/fixed`; `bench/fix.patch` is the diff
between them). Upstream: https://github.com/mahmood726-cyber/allmeta. At archive build time the branch was not merged.
Release: cites allmeta v1.10.0, https://github.com/mahmood726-cyber/allmeta/releases/tag/v1.10.0; DOI 10.5281/zenodo.24515927. The validated bytes are allmeta commit `f3f13eab844fa374834fa2ae9a303c8bfbbb6a84`, an ancestor of v1.10.0 and not byte-identical to v1.10.0; see the paper's refreeze trace (13 Nov 2026).

## What is validated

For a two-group binary meta-analysis the page pools log OR, log RR or RD by DerSimonian-Laird (normal 95% CI) and, if
the pooled CI excludes the null, applies the greedy event-modification search of Atal et al. (2019): every step applies
the single +/-1 event change toward the null that moves the watched CI limit furthest, until significance is lost.
Reference: **R 4.6.0, fragility 2.0** `frag.ma(e0, n0, e1, n1, measure, method = "DL", alpha = 0.05)` with all other
arguments at their defaults (test "z", drop00 FALSE), metafor 5.2-1, metadat 1.6-0, jsonlite 2.0.0.

Pre-registration: `PREREG.md` (written before any result). Corpus: `corpus/corpus.json` built by
`corpus/build_corpus.R` — every `dat.ns` meta-analysis and `dat.ad` (fragility), the listed metadat two-group inputs
and 8 edge probes (`corpus/probes.json`): **629 inputs x OR/RR/RD = 1,887 configurations**; 9 malformed-input probes
for the page parser (`corpus/page_probes.json`). Row ledger: `corpus/row-ledger.csv`.

Checks (`node/compare.cjs`): coverage; significance; pooled estimate and CI limits; FI, FQ and direction; for every
modification step the study, arm and sign and the pooled fit after the step; the final modified table; the page's
displayed text (pooled cell, FI, FQ, direction, number of listed modifications); refusal of non-significant and
single-study inputs; parser probes. Tolerance |app - R| / max(1, |R|) <= 1e-9 for numbers (DL is closed form); all
other checks exact.

## Results (`results/comparison-*.txt`, `results/table1.csv`, `expected/paper_values.json`)

R status of the 1,887 configurations: 417 significant, 1,467 non-significant, 3 single-study (frag.ma stops).
FI of the significant configurations: 1 to 543 (median 11); 9,697 modification steps in total.

| Page | Pre-registered (strict) gate | Post-hoc tie-qualified gate |
|---|---|---|
| original (31e48df) | **65860/83001 checks pass** — FAIL (281 configurations) | FAIL (17,107 non-tie failures) |
| fixed (6d485e8) | **82844/82893 checks pass** — FAIL (9 configurations) | **PASS**: all 49 failures are near-ties |

(The number of checks differs between pages because path checks are counted over the longer of the two paths.)

Faults found in the original page and fixed on branch `f1000/p33-fragility` (each with a failing test first,
`bench/tests.patch`; the app diff is `bench/fix.patch`):

| Fault | Example | Original | frag.ma | Fixed |
|---|---|---:|---:|---:|
| Studies with no events (or only events) in both arms dropped from the pooled fit; frag.ma keeps them (drop00 = FALSE, +1/2). Present in 23 inputs and created by greedy paths elsewhere | `dat.ns` ma.id 55, RD: FI | 3 | 2 | 2 |
| Candidate changes scanned study by study instead of control arms first, then treatment arms, so the first flipping change (last step) could differ | `dat.ns` ma.id 55, OR: last step | study 1 treatment +1 | study 2 control -1 | study 2 control -1 |
| A single study received an FI | probe P1 (k = 1), OR | FI 5 | stops (error) | refused |
| Parser read an empty field as 0 and accepted fractional counts | `,10,3,10`; `2.5,20,6,20` | parsed | (not counts) | line skipped |

Original page: FI differed from frag.ma in 84 of 417 significant configurations, the pooled estimate in 69
configurations (inputs containing double-zero or all-event studies). Fixed page: FI, FQ, direction, significance,
pooled estimates and limits, the page display and the refusals agree in every configuration; the largest normalised
numeric difference is 1.1e-14. The 49 remaining failures are in 9 configurations whose paths diverge at a step where
the page's candidate and frag.ma's candidate give watched CI limits equal to within 2.0e-15 (relative; two are
bit-identical in the page's arithmetic): `results/ties-fixed.json`, produced by `node/tie_diagnostic.cjs`. Which of two
equal candidates wins then depends on last-bit rounding in metafor vs JavaScript; 8 of the 9 re-converge (the same two
changes in the opposite order) and the FI is identical in all 9. The tie-qualified gate (post hoc, PREREG addendum) fails
on any other failure; planted defects D1-D3 each fail it (`results/planted.txt`).

## Reproduce

Requirements: R 4.6.0 with exactly fragility 2.0, metafor 5.2.1, metadat 1.6.0, jsonlite 2.0.0; Node.js >= 18 (no npm
modules). No package is installed and no network access is needed. Set `R_ENVIRON_USER` to an empty file (`NUL` on
Windows) and `R_LIBS_USER` to the library holding those versions. From the archive root:

```text
Rscript validate.R
node node/verify_archive.cjs
```

`validate.R` refuses any version difference; SHA-256 checks the complete inventory (`SOURCE_SHA256.json`); rebuilds
the corpus and requires it identical; **refits every configuration with frag.ma** (no archived fit reused; this takes
several hours on one core, about 1.3 million rma.uni calls); requires the fresh reference to equal
`results/reference.json`; runs both page snapshots in Node (`node/run_page.cjs`) and compares them with the fresh
reference; requires the counts to equal `expected/paper_values.json`; and plants three defects, each of which must
fail. It exits nonzero on any failure. (`P33_DEV_REF_CACHE`, if set, reuses an existing per-configuration cache for
development dry runs; the run then prints that it is NOT a fresh refit. It was not set for the recorded validation.)
`node/verify_archive.cjs` checks the inventory, the app snapshot hashes, that
`app/fixed` differs from `app/original` only in the files of `bench/fix.patch`, archived summaries vs
`expected/paper_values.json`, metadata placeholders and text hygiene.

## Limits

- The page was run in Node.js (VM, simulated document; every script of `index.html` in page order, the Compute button's
  own handler). Browser layout is not validated here; the paper's figures were captured in Microsoft Edge.
- Only what the page offers was compared: DerSimonian-Laird, alpha 0.05, z-based CI, significant results.
  frag.ma's non-significant search (altering to significance), other tau-squared estimators, alpha levels and
  `frag.ma.alpha` / `frag.mas` / `frag.nma` are out of scope.
- The greedy procedure is the definition used by frag.ma; it is not guaranteed to give the global minimum number of
  modifications. Agreement means the page reproduces frag.ma, not that either finds the minimum.
- Only R 4.6.0 with the listed versions was used; other versions are refused.

## Layout

`app/original`, `app/fixed`: page assets with `app-sha256.json` (commit + per-file SHA-256) and the allmeta licence.
`corpus/`: corpus builder, corpus, probes, row ledger. `R/reference.R`: the frag.ma oracle. `node/`: page runner,
comparison/gate, snapshotter, verifier. `results/`: reference, page outputs, summaries, per-quantity tables, planted
defect logs, validation logs. `expected/paper_values.json`: pinned counts. `bench/fix.patch`: the correction.
`PREREG.md`: pre-registration. MIT applies to the archive tooling; the app is MIT (allmeta); datasets are those of the
CRAN packages fragility and metadat (GPL-licensed packages; used as validation inputs).
