// Copies the page assets from an allmeta checkout into an app snapshot directory and writes app-sha256.json.
// usage: node node/snapshot.cjs <allmeta checkout> <dest dir> <commit sha>
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const [SRC, DST, SHA] = process.argv.slice(2);
const FILES = ["fragility/index.html", "shared/build-info.js", "shared/ma-core.js", "shared/fragility.js",
  "hub/shared/a11y-landmarks.js", "hub/app-style.css", "shared/forced-colors.css", "LICENSE"];
const sums = {};
for (const f of FILES) {
  const buf = fs.readFileSync(path.join(SRC, f));
  fs.mkdirSync(path.dirname(path.join(DST, f)), { recursive: true });
  fs.writeFileSync(path.join(DST, f), buf);
  sums[f] = crypto.createHash("sha256").update(buf).digest("hex");
}
fs.writeFileSync(path.join(DST, "app-sha256.json"), JSON.stringify({ commit: SHA, files: sums }, null, 2) + "\n");
console.log(`snapshot ${DST}: ${FILES.length} files from commit ${SHA}`);
