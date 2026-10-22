# One-command validation: Rscript validate.R   (run from the archive root; Node.js >= 18 must be on PATH or in NODE)
# 1. refuses unless R and package versions equal those pinned below (fail-closed);
# 2. SHA-256 checks the complete source inventory (SOURCE_SHA256.json);
# 3. rebuilds the corpus from the R packages and requires it byte-identical to corpus/corpus.json;
# 4. refits every configuration with fragility::frag.ma (no archived fit reused) and requires the fresh reference to
#    equal results/reference.json;
# 5. runs the archived original and fixed page snapshots in Node (node/run_page.cjs) and compares each with the FRESH
#    reference (node/compare.cjs); the counts must equal expected/paper_values.json (original: expected failures;
#    fixed: all pass);
# 6. plants three defects into the fixed run (D1 one value +1e-8 relative, D2 one configuration dropped, D3 one
#    modification arm swapped); each must make the gate FAIL.
# Set R_ENVIRON_USER to an empty file (NUL on Windows) and R_LIBS_USER/R_LIBS to the library holding the pinned
# versions. No package is installed and no network access is needed.
start <- proc.time()[["elapsed"]]
PINS <- c(fragility = "2.0", metafor = "5.2.1", metadat = "1.6.0", jsonlite = "2.0.0")
cat(".libPaths():\n"); print(.libPaths()); cat(R.version.string, "\n")
if (!identical(paste(R.version$major, R.version$minor, sep = "."), "4.6.0")) stop("R 4.6.0 required, found ", R.version.string)
for (p in names(PINS)) {
  v <- tryCatch(as.character(packageVersion(p)), error = function(e) "MISSING")
  cat(sprintf("  %-10s %s\n", p, v))
  if (!identical(v, PINS[[p]])) stop("Version check FAIL: ", p, " ", v, " (pinned ", PINS[[p]], ")")
}
node <- Sys.getenv("NODE", unset = "node")
nv <- tryCatch(system2(node, "--version", stdout = TRUE), error = function(e) "")
if (!length(nv) || !grepl("^v(1[89]|[2-9][0-9])\\.", nv[1])) stop("Node.js >= 18 not found (set NODE)")
cat("  node      ", nv[1], "\nVersion check PASS\n")

pins <- jsonlite::fromJSON("SOURCE_SHA256.json", simplifyVector = FALSE)
files <- list.files(".", recursive = TRUE, all.files = TRUE, no.. = TRUE)
files <- files[!grepl("^(\\.git|\\.validate-work|\\.ref-cache)/", files) & files != "SOURCE_SHA256.json"]
if (!setequal(files, names(pins)) || length(files) != length(pins))
  stop("Source inventory mismatch: missing ", paste(head(setdiff(names(pins), files), 3), collapse = ", "),
       "; extra ", paste(head(setdiff(files, names(pins)), 3), collapse = ", "))
h <- tools::sha256sum(names(pins)); bad <- names(pins)[unname(h) != unlist(pins, use.names = FALSE)]
if (length(bad)) stop("SHA-256 mismatch: ", paste(head(bad, 5), collapse = ", "))
cat(sprintf("Input SHA-256 checks PASS: %d files\n", length(pins)))

work <- ".validate-work"
if (file.exists(work)) stop("Existing .validate-work refused (stale-result guard); move it aside first")
dir.create(work); dir.create(file.path(work, "corpus"))
invisible(file.copy("corpus/probes.json", file.path(work, "corpus")))
if (file.exists("corpus/worked_example.json")) invisible(file.copy("corpus/worked_example.json", file.path(work, "corpus")))
run_r <- function(script, wd, ...) {
  force(script)  # resolve the script path before changing directory
  old <- setwd(wd); on.exit(setwd(old))
  env <- new.env(parent = globalenv()); t0 <- proc.time()[["elapsed"]]
  cmd <- c(...); assign("commandArgs", function(trailingOnly = FALSE) cmd, envir = env)
  sys.source(script, envir = env, keep.source = FALSE)
  cat(sprintf("%s finished in %.1f s\n", basename(script), proc.time()[["elapsed"]] - t0)); flush.console()
}
run_r(normalizePath("corpus/build_corpus.R"), work)
if (!identical(unname(tools::md5sum(file.path(work, "corpus/corpus.json"))), unname(tools::md5sum("corpus/corpus.json"))))
  stop("Rebuilt corpus differs from corpus/corpus.json")
cat("Corpus rebuild identical to corpus/corpus.json: PASS\n")
dir.create(file.path(work, "results"))
dev_cache <- Sys.getenv("P33_DEV_REF_CACHE")  # development dry runs only; never set for the archived validation
if (nzchar(dev_cache)) cat("WARNING: P33_DEV_REF_CACHE set - reference REUSED from", dev_cache, "- this is NOT a fresh refit\n")
run_r(normalizePath("R/reference.R"), work, "results/reference.json", if (nzchar(dev_cache)) dev_cache else "ref-cache")
fresh <- jsonlite::fromJSON(file.path(work, "results/reference.json"), simplifyVector = FALSE)$results
arch <- jsonlite::fromJSON("results/reference.json", simplifyVector = FALSE)$results
if (!identical(fresh, arch)) stop("Fresh reference differs from results/reference.json")
cat(sprintf("Fresh frag.ma reference identical to the archived reference: PASS (%d configurations)\n", length(fresh)))

expected <- jsonlite::fromJSON("expected/paper_values.json", simplifyVector = FALSE)
nodejs <- function(...) system2(node, c(...), stdout = TRUE, stderr = TRUE)
ref <- file.path(work, "results/reference.json")
lines <- character()
for (variant in c("original", "fixed")) {
  out <- file.path(work, paste0("app-", variant, ".json")); ties <- file.path(work, paste0("ties-", variant, ".json"))
  r1 <- nodejs("node/run_page.cjs", file.path("app", variant), "corpus/corpus.json", out, "corpus/page_probes.json"); cat(r1, sep = "\n")
  r0 <- nodejs("node/tie_diagnostic.cjs", ref, file.path("app", variant), "corpus/corpus.json", ties); cat(tail(r0, 1), "\n")
  sm <- file.path(work, paste0("summary-", variant, ".json"))
  r2 <- nodejs("node/compare.cjs", ref, out, variant, "--ties", ties, "--out", sm)
  s <- jsonlite::fromJSON(sm, simplifyVector = FALSE); e <- expected[[variant]]
  got <- list(checks = s$total$checks, passed = s$total$passed, pass = isTRUE(s$pass), tie_pass = isTRUE(s$tie_pass),
              tie_attributable = s$tie_attributable)
  for (k in names(got)) if (!identical(as.character(got[[k]]), as.character(e[[k]])))
    stop(sprintf("%s: %s = %s differs from expected/paper_values.json (%s)", variant, k, got[[k]], e[[k]]))
  cat(s$final_line, "- matches expected/paper_values.json\n"); cat(s$tie_line, "\n")
  lines <- c(lines, s$final_line, s$tie_line)
}
for (pl in c("D1", "D2", "D3")) {
  r <- nodejs("node/compare.cjs", ref, file.path(work, "app-fixed.json"), paste0("fixed+", pl), "--ties",
              file.path(work, "ties-fixed.json"), "--plant", pl)
  st <- attr(r, "status"); if (is.null(st) || st == 0) stop("Planted defect ", pl, " was NOT detected")
  cat(sprintf("Planted defect %s: tie-qualified gate FAIL as required (%s)\n", pl, grep("checks pass", r, value = TRUE)))
}
cat(sprintf("Runtime: %.1f s\n", proc.time()[["elapsed"]] - start))
if (nzchar(dev_cache)) cat("DEV DRY RUN (reference reused, not refitted)\n")
cat(lines, sep = "\n")
