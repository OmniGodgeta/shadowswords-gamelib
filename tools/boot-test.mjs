#!/usr/bin/env node
// RV-27: boot one known game on every console, check a real picture appears,
// quit, and confirm cleanup. Writes ~/.local/share/ssw-arcade/boot-test.json
// (shown on #/status and #/admin) and appends a summary line to
// boot-test-history.jsonl.
//
//   node tools/boot-test.mjs                    # everything
//   node tools/boot-test.mjs --browser-only     # the 46 browser consoles
//   node tools/boot-test.mjs --streams-only     # one console per stream container
//   node tools/boot-test.mjs --only=snes,ps2    # just these
//   node tools/boot-test.mjs --only=mame --pin=mame:galaga.zip --report=x  # one game
//   node tools/boot-test.mjs --break-core=snes --break-stream=ps2
//       # self-check: make that core / stream fail on purpose (shows red)
//
// Rules: runs only while arcade-server is up; stops (rest marked skipped) as
// soon as someone is playing; checks free VRAM before every stream (the
// server refuses a launch on a busy GPU too); starts a stopped container only
// for its test and stops it again. Stream launches carry the key from
// boot-test.key so the server keeps no resume snapshot, history, session log
// or save snapshot for them. Browser tests never upload saves or send
// presence pings. Token values are never printed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";

const arg = (k) => process.argv.find((a) => a === `--${k}` || a.startsWith(`--${k}=`));
const argVal = (k) => (arg(k) || "").split("=")[1] || "";
const ONLY = new Set(argVal("only").split(",").filter(Boolean));
const BROWSER = !arg("streams-only"), STREAMS = !arg("browser-only");
const BREAK_CORE = new Set(argVal("break-core").split(",").filter(Boolean));
const BREAK_STREAM = new Set(argVal("break-stream").split(",").filter(Boolean));
const DATA = path.join(os.homedir(), ".local", "share", "ssw-arcade");
const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SITE = "https://retroverse.tail51f9d6.ts.net", TS_IP = process.env.TS_IP || "100.65.133.127";
const LOCAL = "http://127.0.0.1:8710";
const PW = process.env.PLAYWRIGHT_CORE
  || ["/home/shadowswords/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core"].find((p) => fs.existsSync(p));
const CHROME = process.env.CHROME || ["/usr/bin/chromium", "/usr/bin/google-chrome-stable"].find((p) => fs.existsSync(p));
// One console per stream container (the others share its emulator).
const STREAM_TESTS = [
  ["ps2", "selkies-ps2"], ["gc", "selkies-dolphin"], ["bigscreen", "selkies-esde"], ["dreamcast", "selkies-flycast"],
  ["xbox", "selkies-xemu"], ["wiiu", "selkies-cemu"], ["n3ds", "selkies-panda3ds"], ["switch", "selkies-citron"],
  ["xbox360", "selkies-xenia"], ["ps3", "selkies-rpcs3"]];
// Every stream console, for --games=all (RV-32: which games really run).
const STREAM_CONTAINERS = { ...Object.fromEntries(STREAM_TESTS), wii: "selkies-dolphin", switch2: "selkies-citron", pc: "selkies-esde",
  naomi: "selkies-flycast", naomi2: "selkies-flycast", naomigd: "selkies-flycast", atomiswave: "selkies-flycast" };
const ALL_GAMES = argVal("games") === "all";
// --report=<name>: write <name>.json instead of the nightly boot-test.json.
const REPORT_NAME = (argVal("report") || "boot-test").replace(/[^a-z0-9-]/gi, "");
const MIN_FREE_VRAM_MB = 2560;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// A core that spins the page's main thread makes page calls wait forever, so
// every page call gets a deadline and gives up with a fallback value.
const within = (p, ms, fallback) => Promise.race([Promise.resolve(p).catch(() => fallback), sleep(ms).then(() => fallback)]);
const HUNG = Symbol("hung");
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(5)}s]`, ...a);
const run = (cmd, args, timeout = 30000) => new Promise((resolve) => execFile(cmd, args, { timeout }, (error, stdout) => resolve({ error, out: String(stdout || "") })));
const getJson = async (url, opts) => { const r = await fetch(url, opts); let body = null; try { body = await r.json(); } catch { /* */ } return { status: r.status, body }; };

// Optional pins: tools/boot-test-games.json { "<sys>": "<part of the game's file name>" }.
let PINS = {};
try { PINS = JSON.parse(fs.readFileSync(path.join(REPO, "tools", "boot-test-games.json"), "utf8")); } catch { /* none */ }
// --pin=<sys>:<part of file name> (repeatable) overrides the file for one run.
for (const arg of process.argv.slice(2)) { const m = arg.match(/^--pin=([^:]+):(.+)$/); if (m) PINS[m[1]] = m[2]; }
const skipName = /\b(demo|beta|proto|prototype|sample|bios|test|program|kiosk|pirate|hack|unl)\b/i;

async function playingNow() {
  const r = await getJson(`${LOCAL}/play/stats`).catch(() => null);
  return r?.body?.playingNow ?? null;
}
async function freeVramMb() {
  const r = await run("nvidia-smi", ["--query-gpu=memory.total,memory.used", "--format=csv,noheader,nounits"]);
  if (r.error) return null;
  // The streams use the first GPU.
  const [total, used] = r.out.trim().split("\n")[0].split(",").map((x) => +x.trim());
  return Number.isFinite(total) ? total - used : null;
}
async function containerRunning(name) {
  const r = await run("docker", ["inspect", "-f", "{{.State.Running}}", name]);
  return !r.error && r.out.trim() === "true";
}

const results = [];
const report = { started: new Date().toISOString(), finished: null, host: os.hostname(), aborted: null, results };
const saveReport = () => {
  report.summary = { ok: results.filter((x) => x.status === "ok").length, fail: results.filter((x) => x.status === "fail").length,
    skipped: results.filter((x) => x.status === "skipped").length };
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(path.join(DATA, `${REPORT_NAME}.json.tmp`), JSON.stringify(report, null, 1));
  fs.renameSync(path.join(DATA, `${REPORT_NAME}.json.tmp`), path.join(DATA, `${REPORT_NAME}.json`));
};
const record = (x) => { results.push(x); log(`${x.status.toUpperCase().padEnd(7)} ${x.kind} ${x.sys}: ${x.game || "-"}${x.reason ? " — " + x.reason : ""}`); saveReport(); };

// ---- preflight ---------------------------------------------------------------
const up = await run("systemctl", ["--user", "is-active", "arcade-server"]);
if (up.out.trim() !== "active") { console.log("arcade-server is not running; RetroVerse is off. Nothing to test."); process.exit(0); }
const busy = await playingNow();
if (busy === null) { console.log("Can't reach the arcade server."); process.exit(1); }
if (busy > 0) { console.log(`${busy} player(s) online; not testing now.`); process.exit(0); }
let KEY = "";
try { KEY = fs.readFileSync(path.join(DATA, "boot-test.key"), "utf8").trim(); } catch { /* streams can't be marked */ }
if (STREAMS && !KEY) console.log("No boot-test.key (restart arcade-server once to create it); stream tests would leave history behind, so they are skipped.");

const { chromium } = await import(`${PW}/index.mjs`);
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [
  `--host-resolver-rules=MAP retroverse.tail51f9d6.ts.net ${TS_IP}`, "--autoplay-policy=no-user-gesture-required", "--mute-audio",
  "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const stopEarly = (why) => { report.aborted = why; log(`stopping: ${why}`); };

// ---- browser consoles ----------------------------------------------------------
async function pickBrowserGame(sys) {
  const games = await fetch(`${LOCAL}/data/${sys}.json`).then((r) => r.json()).catch(() => null);
  if (!Array.isArray(games) || !games.length) return null;
  const pin = PINS[sys] && games.find((g) => g.file.toLowerCase().includes(String(PINS[sys]).toLowerCase()));
  if (pin) return pin;
  let plays = {};
  try { plays = JSON.parse(fs.readFileSync(path.join(DATA, "stats.json"), "utf8")).plays || {}; } catch { /* */ }
  const top = Object.values(plays).filter((p) => p.sys === sys).sort((a, b) => b.count - a.count)
    .map((p) => games.find((g) => g.file === p.file)).find(Boolean);
  return top || games.find((g) => !skipName.test(g.name) && !skipName.test(g.file)) || games[0];
}
// A failed browser console gets one more try (some discs show a long blank
// loading screen); a pass on the retry is noted so flaky ones stay visible.
async function browserTestWithRetry(sys, core) {
  const before = results.length;
  await browserTest(sys, core);
  const first = results[results.length - 1];
  if (results.length === before || first.status !== "fail") return;
  results.pop();
  log(`retrying ${sys}`);
  await browserTest(sys, core);
  const second = results[results.length - 1];
  if (second && second.status === "ok") { second.reason = `passed on retry (first try: ${first.reason})`; saveReport(); }
}
async function browserTest(sys, core) {
  const g = await pickBrowserGame(sys);
  if (!g) { record({ kind: "browser", sys, status: "fail", reason: "No games in the catalog" }); return; }
  const start = Date.now();
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 960, height: 720 } });
  await ctx.addInitScript(() => {
    sessionStorage.setItem("ssw-intro", "1");
    const f = window.fetch;
    window.fetch = (u, o = {}) => {
      const url = String(u?.url || u);
      if (/\/play\/ping/.test(url)) return Promise.resolve(new Response('{"ok":true}'));
      if (/\/(states?|saves?)\//.test(url) && /PUT|POST|DELETE/i.test(o.method || "")) return Promise.resolve(new Response("{}"));
      return f(u, o);
    };
    navigator.sendBeacon = () => true;
  });
  await ctx.route(/\/(states?|saves?)\//, (r) => (["PUT", "POST", "DELETE"].includes(r.request().method()) ? r.abort() : r.continue()));
  await ctx.route(/\/play\/ping/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }));
  if (BREAK_CORE.has(sys)) await ctx.route(/\/cores\/.*\.(data|wasm|js)(\?|$)/, (r) => r.fulfill({ status: 404, body: "" }));
  const pg = await ctx.newPage();
  const errs = [];
  pg.on("pageerror", (e) => errs.push(e.message));
  const file = g.file.split("/").map(encodeURIComponent).join("/");
  let res = { kind: "browser", sys, core, game: g.name || g.file, file: g.file };
  try {
    await pg.goto(`${SITE}/#/play/${sys}/${file}`, { timeout: 60000 });
    await pg.waitForFunction(() => (window.__emuUp && !document.getElementById("player-load"))
      || /fail|error|couldn't|could not/i.test(document.getElementById("player-load")?.textContent || ""), null, { timeout: 120000 });
    const failed = await within(pg.evaluate(() => !!document.getElementById("player-load") && /fail|error|couldn't|could not/i.test(document.getElementById("player-load").textContent)), 5000, true);
    if (failed) throw new Error("startup failure");
    let pic = false;
    for (let i = 0; i < 12 && !pic; i++) {
      await sleep(i ? 2500 : 4000);
      pic = await within(pg.evaluate(async () => {
        const gm = window.EJS_emulator?.gameManager;
        let src = null;
        try {
          const png = typeof gm?.screenshot === "function" ? await Promise.race([gm.screenshot(), new Promise((r) => setTimeout(() => r(null), 2000))]) : null;
          if (png?.length) src = await createImageBitmap(new Blob([png], { type: "image/png" }));
        } catch { /* */ }
        if (!src) return false;
        const c = document.createElement("canvas"); c.width = 24; c.height = 24;
        const g2 = c.getContext("2d", { willReadFrequently: true }); g2.drawImage(src, 0, 0, 24, 24);
        const d = g2.getImageData(0, 0, 24, 24).data;
        for (let k = 4; k < d.length; k += 4) if (Math.abs(d[k] - d[0]) + Math.abs(d[k + 1] - d[1]) + Math.abs(d[k + 2] - d[2]) > 18) return true;
        return false;
      }), 8000, HUNG);
      if (pic === HUNG) throw new Error("hung");
    }
    res = { ...res, status: pic ? "ok" : "fail", reason: pic ? "" : "Booted, but the screen stayed blank for 30 s", secs: Math.round((Date.now() - start) / 1000) };
  } catch {
    const why = await within(pg.evaluate(() => document.getElementById("player-load")?.textContent?.trim().slice(0, 160) || ""), 5000, HUNG);
    res = { ...res, status: "fail", secs: Math.round((Date.now() - start) / 1000),
      reason: why === HUNG ? "The page stopped responding (the core froze it)" : why ? `Didn't start: ${why}` : "Didn't start within 2 minutes" };
  }
  if (errs.length && res.status === "fail") res.errors = errs.filter((e) => !/waiting/.test(e)).slice(0, 3).map((e) => e.slice(0, 160));
  await within(ctx.close(), 10000, null);
  record(res);
}

if (BROWSER) {
  const systems = (await fetch(`${LOCAL}/data/systems.json`).then((r) => r.json())).systems.filter((s) => s.playable);
  for (const s of systems) {
    if (ONLY.size && !ONLY.has(s.id)) continue;
    if (report.aborted) { record({ kind: "browser", sys: s.id, status: "skipped", reason: report.aborted }); continue; }
    const n = await playingNow();
    if (n) { stopEarly("Someone started playing"); record({ kind: "browser", sys: s.id, status: "skipped", reason: report.aborted }); continue; }
    if (await within(browserTestWithRetry(s.id, s.core), 480000, HUNG) === HUNG) {
      record({ kind: "browser", sys: s.id, core: s.core, status: "fail", reason: "Test hung for 4 minutes" });
    }
  }
}

// ---- stream consoles -------------------------------------------------------------
async function pickStreamGame(sys) {
  const r = await getJson(`${LOCAL}/stream/${sys}/list`, { headers: { "x-ssw-client": "boottest" } });
  const games = r.body?.games || [];
  const pin = PINS[sys] && games.find((g) => g.file.toLowerCase().includes(String(PINS[sys]).toLowerCase()));
  return pin || games.find((g) => !/broken|not working/i.test(String(g.compatibility || ""))) || games[0] || null;
}
async function streamTest(sys, container, game = null) {
  const res = { kind: "stream", sys, container };
  const start = Date.now();
  const free = await freeVramMb();
  if (free !== null && free < MIN_FREE_VRAM_MB) { record({ ...res, status: "skipped", reason: `GPU busy (${Math.round(free / 102.4) / 10} GB free)` }); return; }
  const g = game || await pickStreamGame(sys);
  if (!g) { record({ ...res, status: "fail", reason: "No prepared games" }); return; }
  res.game = g.name || g.file;
  const wasRunning = await containerRunning(container);
  let started = false;
  if (!wasRunning) {
    const r = await run("docker", ["start", container]);
    if (r.error) { record({ ...res, status: "fail", reason: "Container would not start" }); return; }
    started = true;
    await sleep(25000);
  }
  const cid = "boottest" + Math.random().toString(16).slice(2, 10);
  const hdr = { "content-type": "application/json", "x-ssw-client": cid, "x-ssw-boottest": KEY };
  let job = null, token = "", url = "";
  let outcome = null;
  try {
    const l = await getJson(`${LOCAL}/stream/launch`, { method: "POST", headers: hdr, body: JSON.stringify({ sys, file: g.file }) });
    if (!l.body?.ok) {
      const msg = String(l.body?.error || `HTTP ${l.status}`);
      outcome = /already running|busy|graphics card/i.test(msg) ? { status: "skipped", reason: msg.slice(0, 160) } : { status: "fail", reason: `Launch refused: ${msg.slice(0, 160)}` };
    } else {
      job = l.body.job; token = l.body.streamToken || ""; url = l.body.url || "";
      let phase = "", msg = "";
      for (let i = 0; i < 120; i++) {
        const j = await getJson(`${LOCAL}/stream/job?id=${encodeURIComponent(job)}`);
        phase = j.body?.phase || ""; msg = j.body?.message || "";
        if (phase === "ready" || phase === "running" || phase === "failed" || j.body?.stopped) break;
        await sleep(2000);
      }
      if (phase !== "ready" && phase !== "running") outcome = { status: "fail", reason: `Didn't reach the stream: ${String(msg || phase || "timeout").slice(0, 160)}` };
      else {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ignoreHTTPSErrors: true });
        // Self-check: every frame the page draws from the stream comes out
        // black, like a console that boots to a black screen.
        if (BREAK_STREAM.has(sys)) await ctx.addInitScript(() => {
          const draw = CanvasRenderingContext2D.prototype.drawImage;
          CanvasRenderingContext2D.prototype.drawImage = function (src, ...rest) {
            if (src instanceof HTMLVideoElement || src instanceof HTMLCanvasElement) { this.fillStyle = "#000"; this.fillRect(0, 0, this.canvas.width, this.canvas.height); return; }
            return draw.call(this, src, ...rest);
          };
        });
        const pg = await ctx.newPage();
        await within(pg.goto(url, { timeout: 60000 }), 70000, null);
        let pic = false, why = "";
        await sleep(15000);
        for (let i = 0; i < 10 && !pic; i++) {
          const r = await within(pg.evaluate(async () => {
            try {
              const m = await import(new URL("stream-controls.mjs?v=boottest", location.href).href);
              const blob = await m.captureStreamFrame();
              const b = new Uint8Array(await blob.arrayBuffer());
              let bin = ""; for (let k = 0; k < b.length; k += 32768) bin += String.fromCharCode(...b.subarray(k, k + 32768));
              return { ok: true, jpg: btoa(bin) };
            } catch (e) { return { ok: false, why: String(e.message || e).slice(0, 120) }; }
          }), 15000, { ok: false, why: "the stream page stopped responding" });
          pic = r.ok; why = r.why || "";
          // Check runs (--report=…) keep the frame, so a person can see it is the game.
          if (pic && r.jpg && REPORT_NAME !== "boot-test") {
            const dir = path.join(DATA, `${REPORT_NAME}-frames`); fs.mkdirSync(dir, { recursive: true });
            const f = `${sys}-${String(res.game || "game").replace(/[^\w.-]+/g, "_").slice(0, 60)}.jpg`;
            fs.writeFileSync(path.join(dir, f), Buffer.from(r.jpg, "base64")); res.frame = f;
          }
          if (!pic) await sleep(5000);
        }
        await within(ctx.close(), 10000, null);
        outcome = pic ? { status: "ok", reason: "" } : { status: "fail", reason: `No picture: ${why}` };
      }
    }
  } catch (e) { outcome = { status: "fail", reason: String(e.message || e).slice(0, 160) }; }
  // Quit and confirm cleanup.
  if (job) {
    await getJson(`${LOCAL}/stream/stop`, { method: "POST", headers: { ...hdr, ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ sys, job }) }).catch(() => null);
    // Done when the game is gone (stop button or the idle watcher) and the
    // server has finished its save handling.
    let st = {};
    for (let i = 0; i < 75; i++) {
      st = (await getJson(`${LOCAL}/stream/job?id=${encodeURIComponent(job)}`)).body || {};
      if ((st.stopped || (!st.playing && !st.stopping)) && !st.savesBusy) break;
      await sleep(2000);
    }
    const quit = !!(st.stopped || (!st.playing && !st.stopping));
    if (!quit && outcome.status === "ok") outcome = { status: "fail", reason: "Picture OK, but the game didn't quit" };
    res.cleanup = quit ? "quit" : "still running";
    if (st.savesBusy) res.savesBusy = true;
  }
  if (started && res.savesBusy) {
    // Never stop a container while the server is still copying its saves.
    res.cleanup += "; container left running (saves still being handled)";
  } else if (started) {
    await sleep(5000);
    await run("docker", ["stop", container], 90000);
    if (await containerRunning(container)) { res.cleanup = (res.cleanup || "") + "; container still running"; if (outcome.status === "ok") outcome = { status: "fail", reason: "Container didn't stop" }; }
    else res.cleanup = (res.cleanup ? res.cleanup + "; " : "") + "container stopped";
  }
  record({ ...res, ...outcome, secs: Math.round((Date.now() - start) / 1000) });
}

if (STREAMS && ALL_GAMES) {
  if (BROWSER) console.log("--games=all is for streams; add --streams-only.");
  for (const sys of ONLY) {
    const container = STREAM_CONTAINERS[sys];
    if (!container || !KEY) { record({ kind: "stream", sys, status: "skipped", reason: container ? "No boot-test key" : "Not a stream console" }); continue; }
    const r = await getJson(`${LOCAL}/stream/${sys}/list`, { headers: { "x-ssw-client": "boottest" } });
    for (const g of r.body?.games || []) {
      if (report.aborted || await playingNow()) { stopEarly(report.aborted || "Someone started playing"); record({ kind: "stream", sys, container, game: g.name, status: "skipped", reason: report.aborted }); continue; }
      if (await within(streamTest(sys, container, g), 420000, HUNG) === HUNG) record({ kind: "stream", sys, container, game: g.name, status: "fail", reason: "Test hung for 7 minutes" });
    }
  }
} else if (STREAMS) {
  const list = ONLY.size ? [...ONLY].filter((x) => STREAM_CONTAINERS[x]).map((x) => [x, STREAM_CONTAINERS[x]]) : STREAM_TESTS;
  for (const [sys, container] of list) {
    if (ONLY.size && !ONLY.has(sys)) continue;
    if (!KEY) { record({ kind: "stream", sys, container, status: "skipped", reason: "No boot-test key" }); continue; }
    if (report.aborted) { record({ kind: "stream", sys, container, status: "skipped", reason: report.aborted }); continue; }
    const n = await playingNow();
    if (n) { stopEarly("Someone started playing"); record({ kind: "stream", sys, container, status: "skipped", reason: report.aborted }); continue; }
    if (await within(streamTest(sys, container), 420000, HUNG) === HUNG) {
      record({ kind: "stream", sys, container, status: "fail", reason: "Test hung for 7 minutes; check the container by hand" });
    }
  }
}

await within(browser.close(), 15000, null);
report.finished = new Date().toISOString();
saveReport();
if (REPORT_NAME === "boot-test") fs.appendFileSync(path.join(DATA, "boot-test-history.jsonl"), JSON.stringify({ at: report.finished, ...report.summary,
  failed: results.filter((x) => x.status === "fail").map((x) => x.sys), aborted: report.aborted }) + "\n");
log(`done: ${report.summary.ok} ok, ${report.summary.fail} failed, ${report.summary.skipped} skipped`);
process.exit(0); // a stuck browser child must not keep the timer's run alive
