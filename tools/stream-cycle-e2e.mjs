#!/usr/bin/env node
// RV-01 session cycle on one streamed console, in a desktop browser:
// launch -> game picture -> controller input -> Exit -> relaunch -> a stale
// Exit from the first session leaves the second running -> Exit.
//
//   SYS=ps2 FILE="Tekken 5.ISO" node tools/stream-cycle-e2e.mjs
//   OUT=/some/dir  (screenshots + result.json; default ./stream-cycle-out)
//   WAIT=40        (seconds to let the game reach a picture before judging)
//   BOOT_TIMEOUT=600
//
// Screenshots are saved so a person can confirm the "game picture" really is
// the game (a non-black frame is only evidence, not proof). Input uses a
// fake standard gamepad in the stream page, pressing Start then A; compare
// the before/after screenshots. Needs arcade-server running and the console
// container started. Token values are never printed.
import fs from "node:fs";
import path from "node:path";

const PW = process.env.PLAYWRIGHT_CORE
  || ["/home/shadowswords/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core"]
    .find((p) => fs.existsSync(p));
const { chromium } = await import(`${PW}/index.mjs`);
const CHROME = process.env.CHROME || ["/usr/bin/chromium", "/usr/bin/google-chrome-stable"].find((p) => fs.existsSync(p));
const BASE = process.env.BASE || "http://127.0.0.1:8710/";
const SYS = process.env.SYS || "ps2", FILE = process.env.FILE || "Tekken 5.ISO";
const WAIT = Number(process.env.WAIT || 40) * 1000;
// PRESSES: standard-gamepad button indexes pressed in the first session
// (default Start, A, Start, A). For a save check, press through a game's
// first-run screens so it writes a save, then judge the relaunch picture.
// "4+5" presses buttons together (L+R).
const chords = (v) => v.split(",").map((c) => c.split("+").map(Number));
const PRESSES = chords(process.env.PRESSES || "9,0,9,0");
const PRESS_GAP = Number(process.env.PRESS_GAP || 1.8) * 1000;
// RELAUNCH_PRESSES: buttons pressed in the relaunched session too (to reach
// the screen where a game shows its loaded save). SHOTS=1: screenshot after
// every press.
const RELAUNCH_PRESSES = process.env.RELAUNCH_PRESSES ? chords(process.env.RELAUNCH_PRESSES) : null;
const SHOTS = process.env.SHOTS === "1";
const BOOT_TIMEOUT = Number(process.env.BOOT_TIMEOUT || 600) * 1000;
const OUT = path.resolve(process.env.OUT || "stream-cycle-out", SYS);
const TS_HOST = "retroverse.tail51f9d6.ts.net", TS_IP = process.env.TS_IP || "100.65.133.127";
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const result = { sys: SYS, file: FILE, date: new Date().toISOString().slice(0, 10), steps: {}, failed: [] };
const check = (key, ok, msg) => { result.steps[key] = { ok, msg }; log(`  ${ok ? "ok" : "FAIL"}: ${msg}`); if (!ok) result.failed.push(key); };

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [
  `--host-resolver-rules=MAP ${TS_HOST} ${TS_IP}`, "--autoplay-policy=no-user-gesture-required", "--mute-audio",
  "--ignore-certificate-errors"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ignoreHTTPSErrors: true });
const site = await ctx.newPage();
await site.addInitScript(() => sessionStorage.setItem("ssw-intro", "1"));
await site.goto(BASE + "#/");
await sleep(1500);
const api = (p, opts = {}) => site.evaluate(async ({ p, opts }) => {
  const r = await fetch(API + p, { ...opts, headers: { "content-type": "application/json", "x-ssw-client": CID, ...(opts.headers || {}) } });
  let body = null; try { body = await r.json(); } catch { /* */ }
  return { status: r.status, body };
}, { p, opts });
const bearer = (t) => ({ authorization: `Bearer ${t}` });

// A standard gamepad the Selkies client can read through getGamepads().
const FAKE_PAD = () => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  const pad = { id: "RetroVerse test pad (STANDARD GAMEPAD)", index: 0, connected: true, mapping: "standard",
    timestamp: performance.now(), axes: [0, 0, 0, 0], buttons, vibrationActuator: null };
  navigator.getGamepads = () => [pad, null, null, null];
  window.__pad = {
    set(i, down) { buttons[i] = { pressed: down, touched: down, value: down ? 1 : 0 }; pad.timestamp = performance.now(); },
    connect() { const e = new Event("gamepadconnected"); Object.defineProperty(e, "gamepad", { value: pad }); window.dispatchEvent(e); },
  };
};

async function frameStats(page) {
  const png = await page.screenshot({ type: "png" });
  const stats = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
    const c = document.createElement("canvas"); c.width = 160; c.height = 90;
    const g = c.getContext("2d"); g.drawImage(img, 0, 0, 160, 90);
    const d = g.getImageData(0, 0, 160, 90).data; let sum = 0, sq = 0; const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) { const y = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; sum += y; sq += y * y; }
    const mean = sum / n; return { mean: +mean.toFixed(1), sd: +Math.sqrt(sq / n - mean * mean).toFixed(1) };
  }, png.toString("base64"));
  return { png, ...stats };
}
const save = (name, png) => { const f = path.join(OUT, name); fs.writeFileSync(f, png); return f; };

async function launch(tag) {
  const st = await api(`/stream/status?sys=${SYS}`);
  const takeover = !!(st.body?.running || st.body?.nowPlaying);
  const t = Date.now();
  const r = await api("/stream/launch", { method: "POST", body: JSON.stringify({ sys: SYS, file: FILE, async: true, takeover }) });
  check(`${tag}_launch`, r.status === 202 && !!r.body?.job, `${tag}: launch accepted (${r.status}${r.body?.error ? " " + r.body.error : ""})`);
  if (r.status !== 202) return null;
  let phase = "", msg = "";
  while (Date.now() - t < BOOT_TIMEOUT) {
    const j = await api(`/stream/job?id=${r.body.job}`);
    phase = j.body?.phase; msg = j.body?.message || "";
    if (["running", "failed", "replaced"].includes(phase)) break;
    await sleep(2000);
  }
  const secs = Math.round((Date.now() - t) / 1000);
  (result.bootSecs ||= []).push(secs);
  check(`${tag}_running`, phase === "running", `${tag}: emulator running after ${secs} s (${phase}${msg && phase !== "running" ? ": " + msg : ""})`);
  return phase === "running" ? { job: r.body.job, token: r.body.streamToken, open: r.body.open, bootSecs: secs } : null;
}

async function watch(tag, s, { input = false, presses = PRESSES } = {}) {
  const page = await ctx.newPage();
  if (input) await page.addInitScript(FAKE_PAD);
  const ws = { frames: 0 };
  page.on("websocket", (w) => w.on("framereceived", () => ws.frames++));
  await page.goto(s.open, { waitUntil: "domcontentloaded" }).catch((e) => log("goto", e.message.slice(0, 100)));
  const start = Date.now();
  while (Date.now() - start < 30000 && ws.frames < 50) await sleep(500);
  check(`${tag}_stream`, ws.frames >= 50, `${tag}: stream connected (${ws.frames} frames)`);
  await sleep(WAIT);
  const a = await frameStats(page);
  const fa = save(`${tag}-picture.png`, a.png);
  check(`${tag}_picture`, a.sd > 6 && a.mean > 8, `${tag}: picture is not blank (mean ${a.mean}, contrast ${a.sd}) → ${fa}`);
  if (input) {
    await page.evaluate(() => window.__pad.connect());
    await sleep(800);
    let n = 0;
    for (const b of presses) {
      await page.evaluate((c) => c.forEach((i) => window.__pad.set(i, true)), b); await sleep(180);
      await page.evaluate((c) => c.forEach((i) => window.__pad.set(i, false)), b); await sleep(PRESS_GAP);
      if (SHOTS) save(`${tag}-press-${String(++n).padStart(2, "0")}.png`, (await frameStats(page)).png);
    }
    await sleep(2500);
    const b = await frameStats(page);
    const fb = save(`${tag}-after-input.png`, b.png);
    const changed = Math.abs(a.mean - b.mean) > 1.5 || Math.abs(a.sd - b.sd) > 1.5 || !a.png.equals(b.png);
    result.steps[`${tag}_input`] = { ok: null, msg: `buttons ${presses.map((c) => c.join("+")).join(",")} pressed; compare ${fa} with ${fb} (screen ${changed ? "changed" : "unchanged"})` };
    log(`  look: input — ${result.steps[`${tag}_input`].msg}`);
  }
  return page;
}

async function exitAndConfirm(tag, s) {
  const t = Date.now();
  const r = await api("/stream/stop", { method: "POST", headers: bearer(s.token), body: JSON.stringify({ job: s.job, sys: SYS }) });
  let stopped = false;
  while (Date.now() - t < 60000) {
    const j = await api(`/stream/job?id=${s.job}`);
    if (j.body?.stopped) { stopped = true; break; }
    await sleep(1000);
  }
  const st = await api(`/stream/status?sys=${SYS}`);
  const idle = !st.body?.running && !st.body?.nowPlaying;
  check(`${tag}_exit`, r.status === 200 && stopped && idle,
    `${tag}: Exit stopped the game in ${Math.round((Date.now() - t) / 1000)} s (stop ${r.status}, job stopped ${stopped}, console idle ${idle})`);
}

let first = null, second = null;
try {
  log(`${SYS}: ${FILE}`);
  first = await launch("first");
  if (!first) throw new Error("first launch failed");
  const p1 = await watch("first", first, { input: true });
  await exitAndConfirm("first", first);
  await p1.close();
  await sleep(3000);
  second = await launch("relaunch");
  if (!second) throw new Error("relaunch failed");
  const p2 = await watch("relaunch", second, RELAUNCH_PRESSES ? { input: true, presses: RELAUNCH_PRESSES } : {});
  // The first session's Exit must not stop the newer game.
  const stale = await api("/stream/stop", { method: "POST", headers: bearer(first.token), body: JSON.stringify({ job: first.job, sys: SYS }) });
  await sleep(2000);
  const still = await api(`/stream/job?id=${second.job}`);
  check("stale_exit", stale.status >= 400 && still.body?.phase === "running" && !still.body?.stopped,
    `old session's Exit refused (${stale.status}: ${stale.body?.error || ""}); newer game still running (${still.body?.phase})`);
  await exitAndConfirm("relaunch", second);
  second = null;
  await p2.close();
} catch (e) {
  log("stopped early:", e.message);
  result.failed.push("aborted: " + e.message);
} finally {
  for (const s of [second, first]) if (s) await api("/stream/stop", { method: "POST", headers: bearer(s.token), body: JSON.stringify({ job: s.job, sys: SYS }) }).catch(() => {});
  fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify(result, null, 1));
  log(result.failed.length ? `FAILED: ${result.failed.join(", ")}` : "all automatic checks passed (judge the screenshots)");
  await browser.close();
  process.exitCode = result.failed.length ? 1 : 0;
}
