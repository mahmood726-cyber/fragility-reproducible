// Figure capture from the REAL page in Microsoft Edge (headless) via the Chrome DevTools Protocol (Node >= 22, no npm
// modules). Loads <app>/fragility/index.html from disk, types the studies into the textarea, selects the measure,
// presses the page's own Compute button, hides only the floating hub link, and saves a full-page PNG at device scale 3.
// It also saves the result table and modification list as text (for the figure-vs-archive check).
// usage: node figures/capture.cjs <app dir> <input.json {measure, rows:[[e1,n1,e0,n0,label]]}> <out prefix> [edge exe]
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawn } = require("child_process");
const [APP, INPUT, OUTP, EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"] = process.argv.slice(2);
const inp = JSON.parse(fs.readFileSync(INPUT, "utf8"));
const url = "file:///" + path.resolve(APP, "fragility/index.html").replace(/\\/g, "/");
const prof = fs.mkdtempSync(path.join(os.tmpdir(), "p33-edge-"));
const port = 9300 + Math.floor(Math.random() * 500);
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--no-first-run",
  "--disable-extensions", "--hide-scrollbars", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let target;
  for (let i = 0; i < 100 && !target; i++) { await sleep(200);
    try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); target = l.find(t => t.type === "page"); } catch (e) {} }
  if (!target) throw new Error("Edge DevTools endpoint not reachable");
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pend = new Map(), events = [];
  ws.addEventListener("message", m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else events.push(d); });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, d => d.error ? rej(new Error(method + ": " + d.error.message)) : res(d.result)); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJS = async expr => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: inp.width || 1280, height: 900, deviceScaleFactor: 3, mobile: false });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  await send("Page.navigate", { url }); await sleep(1500);
  const text = inp.rows.map(r => r.join(", ")).join("\n");
  await evalJS(`(() => { document.getElementById('hub-back').style.visibility = 'hidden';
    const t = document.getElementById('data'); t.value = ${JSON.stringify(text)};
    const s = document.getElementById('measure'); s.value = ${JSON.stringify(inp.measure)};
    t.rows = ${inp.rows.length + 2}; t.style.minHeight = '0'; t.style.height = '${(inp.rows.length + 2) * 1.35}rem';
    document.getElementById('btn-run').click(); return true; })()`);
  await sleep(500);
  const dom = await evalJS(`({ table: [...document.querySelectorAll('#tbody tr')].map(r => r.innerText.replace(/\\t/g, ' | ')),
    mods: [...document.querySelectorAll('#mods li')].map(li => li.innerText), ua: navigator.userAgent,
    h: Math.ceil(document.documentElement.scrollHeight) })`);
  await send("Emulation.setDeviceMetricsOverride", { width: inp.width || 1280, height: dom.h, deviceScaleFactor: 3, mobile: false });
  await sleep(300);
  const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  fs.writeFileSync(OUTP + ".png", Buffer.from(shot.data, "base64"));
  fs.writeFileSync(OUTP + ".dom.json", JSON.stringify({ url: path.relative(process.cwd(), path.resolve(APP, "fragility/index.html")).replace(/\\/g, "/"),
    browser: version.Browser, measure: inp.measure, table: dom.table, mods: dom.mods }, null, 1));
  console.log(`captured ${OUTP}.png (${version.Browser}); ${dom.table.length} result rows, ${dom.mods.length} modifications`);
  ws.close(); edge.kill(); await sleep(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) {}
})().catch(e => { console.error(e); edge.kill(); process.exit(1); });
