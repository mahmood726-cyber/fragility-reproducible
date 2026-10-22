# Builds corpus/corpus.json (the pre-registered inputs, PREREG.md) and corpus/row-ledger.csv.
# Run from the archive root: Rscript corpus/build_corpus.R
suppressPackageStartupMessages({ library(fragility); library(metadat); library(jsonlite) })

inputs <- list(); ledger <- list()
add <- function(id, source, e1, n1, e0, n0, labels = NULL) {
  e1 <- as.numeric(e1); n1 <- as.numeric(n1); e0 <- as.numeric(e0); n0 <- as.numeric(n0)
  ok <- !(is.na(e1) | is.na(n1) | is.na(e0) | is.na(n0))
  if (is.null(labels)) labels <- paste0("row ", seq_along(e1))
  ledger[[length(ledger) + 1]] <<- data.frame(input = id, supplied = length(e1), excluded_na = sum(!ok), used = sum(ok))
  inputs[[length(inputs) + 1]] <<- list(id = id, source = source, label = as.character(labels[ok]),
    e1 = e1[ok], n1 = n1[ok], e0 = e0[ok], n0 = n0[ok])
}
getd <- function(name, pkg) { e <- new.env(); data(list = name, package = pkg, envir = e); get(name, e) }

# A. fragility package examples
ns <- getd("dat.ns", "fragility")
for (m in sort(unique(ns$ma.id))) { s <- ns[ns$ma.id == m, ]
  add(sprintf("fragility::dat.ns/ma.id=%d", m), "fragility 2.0 dat.ns", s$e1, s$n1, s$e0, s$n0) }
ad <- getd("dat.ad", "fragility")
add("fragility::dat.ad", "fragility 2.0 dat.ad", ad$e1, ad$n1, ad$e0, ad$n0)

# B. metadat binary two-group data
md <- function(n) getd(n, "metadat")
x <- md("dat.bcg"); add("metadat::dat.bcg", "metadat", x$tpos, x$tpos + x$tneg, x$cpos, x$cpos + x$cneg, x$author)
x <- md("dat.colditz1994"); add("metadat::dat.colditz1994", "metadat", x$tpos, x$tpos + x$tneg, x$cpos, x$cpos + x$cneg, x$author)
for (n in c("dat.anand1999", "dat.egger2001", "dat.graves2010", "dat.hahn2001", "dat.laopaiboon2015", "dat.lau1992",
            "dat.lee2004", "dat.li2007", "dat.linde2005", "dat.nielweise2007", "dat.hine1989")) {
  x <- md(n); add(paste0("metadat::", n), "metadat", x$ai, x$n1i, x$ci, x$n2i) }
x <- md("dat.axfors2021"); add("metadat::dat.axfors2021", "metadat", x$hcq_arm_event, x$hcq_arm_total, x$control_arm_event, x$control_arm_total, x$acronym)
for (n in c("dat.bassler2004", "dat.greb2008", "dat.moore1998", "dat.quan2000")) {
  x <- md(n); add(paste0("metadat::", n), "metadat", x$Ee, x$Ne, x$Ec, x$Nc) }
x <- md("dat.damico2009"); add("metadat::dat.damico2009", "metadat", x$xt, x$nt, x$xc, x$nc, x$study)
x <- md("dat.dorn2007"); add("metadat::dat.dorn2007", "metadat", x$x.a, x$n.a, x$x.p, x$n.p, x$study)
x <- md("dat.hartmannboyce2018"); add("metadat::dat.hartmannboyce2018", "metadat", x$x.nrt, x$n.nrt, x$x.ctrl, x$n.ctrl, x$study)
x <- md("dat.viechtbauer2021"); add("metadat::dat.viechtbauer2021", "metadat", x$xTi, x$nTi, x$xCi, x$nCi)
x <- md("dat.thompson1999"); add("metadat::dat.thompson1999", "metadat", x$ihd.exp, x$ihd.exp + x$noihd.exp, x$ihd.cont, x$ihd.cont + x$noihd.cont)
x <- md("dat.vanhowe1999"); add("metadat::dat.vanhowe1999", "metadat", x$cir.pos, x$cir.pos + x$cir.neg, x$non.pos, x$non.pos + x$non.neg, x$study)
x <- md("dat.landenberger2005"); add("metadat::dat.landenberger2005", "metadat", x$n.cbt.rec, x$n.cbt.rec + x$n.cbt.non, x$n.ctrl.rec, x$n.ctrl.rec + x$n.ctrl.non)
x <- md("dat.nissen2007")
for (o in c("infarction", "death")) add(paste0("metadat::dat.nissen2007/", o), "metadat", x[[paste0("treat.", o)]], x$treat.total, x[[paste0("cont.", o)]], x$cont.total, x$study)
x <- md("dat.cannon2006")
for (k in 1:6) add(sprintf("metadat::dat.cannon2006/ep%d", k), "metadat", x[[sprintf("ep%dt", k)]], x$nt, x[[sprintf("ep%dc", k)]], x$nc, x$trial)
x <- md("dat.chiarito2020")
for (o in c("mi", "stroke", "death", "vdeath")) add(paste0("metadat::dat.chiarito2020/", o), "metadat", x[[paste0("p2y12.", o)]], x$p2y12.total, x[[paste0("aspirin.", o)]], x$aspirin.total, x$study)
x <- md("dat.karner2014")
for (o in c("exa", "sexa", "hospi", "deaths", "sae", "dropout")) add(paste0("metadat::dat.karner2014/", o), "metadat", x[[paste0("tiotropium.", o)]], x$tiotropium.total, x[[paste0("placebo.", o)]], x$placebo.total, x$study)
x <- md("dat.collins1985a")
for (o in c("b", "o", "d")) add(paste0("metadat::dat.collins1985a/", o), "metadat", x[[paste0(o, ".xti")]], x$nti, x[[paste0(o, ".xci")]], x$nci, x$trial)
x <- md("dat.collins1985b")
add("metadat::dat.collins1985b/pre", "metadat", x$pre.xti, x$pre.nti, x$pre.xci, x$pre.nci, x$author)
for (o in c("ped", "stb", "ned")) add(paste0("metadat::dat.collins1985b/", o), "metadat", x[[paste0(o, ".xti")]], x$fup.nti, x[[paste0(o, ".xci")]], x$fup.nci, x$author)
x <- md("dat.yusuf1985")
for (t in unique(as.character(x$table))) { s <- x[as.character(x$table) == t, ]
  add(paste0("metadat::dat.yusuf1985/table=", t), "metadat", s$ai, s$n1i, s$ci, s$n2i, s$trial) }

# C. edge probes
pr <- fromJSON("corpus/probes.json", simplifyVector = FALSE)
for (p in pr) add(paste0("probe::", p$id), paste("probe:", p$note), unlist(p$e1), unlist(p$n1), unlist(p$e0), unlist(p$n0))

# D. worked example (added once selected; WORKED_EXAMPLE.md)
if (file.exists("corpus/worked_example.json")) {
  w <- fromJSON("corpus/worked_example.json", simplifyVector = FALSE)
  add(paste0("worked::", w$id), w$source, sapply(w$studies, `[[`, "e1"), sapply(w$studies, `[[`, "n1"),
      sapply(w$studies, `[[`, "e0"), sapply(w$studies, `[[`, "n0"), sapply(w$studies, `[[`, "label"))
}

if (anyDuplicated(vapply(inputs, `[[`, "", "id"))) stop("duplicate input ids")
writeLines(toJSON(inputs, auto_unbox = TRUE, digits = NA, pretty = FALSE), "corpus/corpus.json", useBytes = TRUE)
write.csv(do.call(rbind, ledger), "corpus/row-ledger.csv", row.names = FALSE)
cat(sprintf("corpus: %d inputs, %d rows used, %d rows excluded (NA)\n", length(inputs),
            sum(sapply(ledger, `[[`, "used")), sum(sapply(ledger, `[[`, "excluded_na"))))
