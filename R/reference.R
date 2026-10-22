# R oracle: fragility::frag.ma(e0, n0, e1, n1, measure = M, method = "DL", alpha = 0.05), defaults otherwise.
# Run from the archive root: Rscript R/reference.R [outfile] [cache dir]
#   defaults: results/reference.json, .ref-cache  (one RDS per configuration so an interrupted run resumes; the cache
#   is a pure speed device: delete it, or give validate.R's fresh empty directory, to refit everything).
# For every configuration the original fit is the exact rma.uni call frag.ma makes first (frag.ma source, fragility 2.0);
# frag.ma itself is run for every configuration whose original fit is significant and its est.ori/ci.ori are asserted
# identical to that fit. For non-significant fits frag.ma's left/right search (altering to significance) is outside the
# page's scope (PREREG.md, quantity 6) and is not run. k = 1 inputs: frag.ma is called and its error is recorded.
# Runtime: about 1.3 million rma.uni calls; several hours on one core.
suppressPackageStartupMessages({ library(fragility); library(metafor); library(jsonlite) })
args <- commandArgs(TRUE)
out <- if (length(args) >= 1) args[1] else "results/reference.json"
cache <- if (length(args) >= 2) args[2] else ".ref-cache"
dir.create(cache, showWarnings = FALSE, recursive = TRUE)
corpus <- fromJSON("corpus/corpus.json", simplifyVector = FALSE)
v <- function(x) as.numeric(unlist(x))
one <- function(inp, M) {
  e1 <- v(inp$e1); n1 <- v(inp$n1); e0 <- v(inp$e0); n0 <- v(inp$n0)
  r <- list(id = inp$id, measure = M, k = length(e1))
  if (length(e1) == 1) {
    err <- tryCatch({ frag.ma(e0, n0, e1, n1, measure = M, method = "DL", alpha = 0.05); NA_character_ },
                    error = function(e) conditionMessage(e))
    if (is.na(err)) stop("frag.ma did not stop for k = 1: ", inp$id)
    r$error <- err; r$status <- "error"; return(r)
  }
  fit <- tryCatch(rma.uni(ai = e1, bi = n1 - e1, ci = e0, di = n0 - e0, measure = M, level = 95, method = "DL",
                          test = "z", drop00 = FALSE), error = function(e) conditionMessage(e))
  if (is.character(fit)) { r$error <- fit; r$status <- "error"; return(r) }
  r$est <- as.numeric(fit$beta); r$lb <- fit$ci.lb; r$ub <- fit$ci.ub; r$pval <- fit$pval
  r$sig <- (fit$ci.ub < 0) || (fit$ci.lb > 0)
  if (!r$sig) { r$status <- "nonsig"; return(r) }
  f <- frag.ma(e0, n0, e1, n1, measure = M, method = "DL", alpha = 0.05)
  if (!identical(f$est.ori, r$est) || !identical(unname(f$ci.ori), c(r$lb, r$ub))) stop("est.ori mismatch ", inp$id, M)
  r$status <- "sig"; r$FI <- if (is.na(f$FI)) NULL else f$FI; r$FQ <- if (is.na(f$FQ)) NULL else f$FQ; r$dir <- f$dir
  r$sid <- as.integer(f$sid.iter); r$g0 <- as.integer(f$g0.mod.iter); r$g1 <- as.integer(f$g1.mod.iter)
  r$est_iter <- as.numeric(f$est.iter); r$lb_iter <- as.numeric(f$ci.iter[, "LB"]); r$ub_iter <- as.numeric(f$ci.iter[, "UB"])
  r$mod_e1 <- as.integer(f$data.mod$e1); r$mod_e0 <- as.integer(f$data.mod$e0)
  r
}
res <- list(); t0 <- proc.time()[["elapsed"]]; n <- 0L; total <- 3L * length(corpus)
for (inp in corpus) for (M in c("OR", "RR", "RD")) {
  n <- n + 1L
  cf <- file.path(cache, paste0(digest_id <- gsub("[^A-Za-z0-9]+", "_", paste(inp$id, M)), ".rds"))
  if (file.exists(cf)) r <- readRDS(cf) else {
    t1 <- proc.time()[["elapsed"]]; r <- one(inp, M); saveRDS(r, cf)
    cat(sprintf("[%d/%d] %s %s: %s%s (%.1f s)\n", n, total, inp$id, M, r$status,
                if (identical(r$status, "sig")) paste0(" FI=", if (is.null(r$FI)) "NA" else r$FI) else "",
                proc.time()[["elapsed"]] - t1)); flush.console()
  }
  if (!identical(r$id, inp$id) || !identical(r$measure, M)) stop("cache key collision: ", cf)
  res[[length(res) + 1]] <- r
}
meta <- list(R = R.version.string, fragility = as.character(packageVersion("fragility")),
             metafor = as.character(packageVersion("metafor")), metadat = as.character(packageVersion("metadat")),
             jsonlite = as.character(packageVersion("jsonlite")), configurations = length(res))
writeLines(toJSON(list(meta = meta, results = res), auto_unbox = TRUE, digits = I(17), null = "null"), out, useBytes = TRUE)
st <- table(vapply(res, `[[`, "", "status"))
cat(sprintf("REFERENCE: %d configurations (%s); %.1f s\n", length(res),
            paste(names(st), st, sep = "=", collapse = ", "), proc.time()[["elapsed"]] - t0))
