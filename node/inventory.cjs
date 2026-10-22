// Writes SOURCE_SHA256.json: SHA-256 of every archive file except .git/, .validate-work/, .ref-cache/ and itself.
// usage: node node/inventory.cjs   (archive root)
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
function walk(d, out = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.posix.join(d, e.name); if (e.isDirectory()) { if (![".git", ".validate-work", ".ref-cache"].includes(e.name)) walk(p, out); } else out.push(p); } return out; }
const files = walk(".").map(f => f.replace(/^\.\//, "")).filter(f => f !== "SOURCE_SHA256.json").sort();
const o = {}; for (const f of files) o[f] = crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
fs.writeFileSync("SOURCE_SHA256.json", JSON.stringify(o, null, 1) + "\n");
console.log(`SOURCE_SHA256.json: ${files.length} files`);
