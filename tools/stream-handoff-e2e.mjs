#!/usr/bin/env node
// Live check of a secure (master-token) stream with two real browsers:
// owner launches a game in a party, the stream connects with its token, a
// party member watches as a viewer, a plain password login gets no stream,
// a turn request is accepted and control moves, then the owner stops it.
//
//   node tools/stream-handoff-e2e.mjs            # PS2, Ratchet & Clank
//   SYS=gc FILE="..." STREAM_URL=https://retroverse.tail51f9d6.ts.net:<port>/ node tools/stream-handoff-e2e.mjs
//
// Needs arcade-server running and the system's container migrated with
// tools/selkies-secure-migrate.py and started. It launches a real game on
// that console (and stops it at the end). Token values are never printed.
import fs from "node:fs";

const PW = process.env.PLAYWRIGHT_CORE
  || ["/home/shadowswords/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core"]
    .find((p) => fs.existsSync(p));
const { chromium } = await import(`${PW}/index.mjs`);
const CHROME = process.env.CHROME || ["/usr/bin/chromium", "/usr/bin/google-chrome-stable"].find((p) => fs.existsSync(p));
const BASE = process.env.BASE || "http://127.0.0.1:8710/";
const SYS = process.env.SYS || "ps2", FILE = process.env.FILE || "RATCHET AND CLANK.iso";
const TS_HOST = "retroverse.tail51f9d6.ts.net", TS_IP = process.env.TS_IP || "100.65.133.127";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
let failed = 0;
const check = (ok, msg) => { log(`  ${ok ? "ok" : "FAIL"}: ${msg}`); if (!ok) failed++; };

// Headless Chromium can't use MagicDNS here; pin the tailnet name to its IP.
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [
  `--host-resolver-rules=MAP ${TS_HOST} ${TS_IP}`, "--autoplay-policy=no-user-gesture-required", "--mute-audio",
  "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--ignore-certificate-errors"] });
async function site(name) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, permissions: ["microphone"], ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  await page.addInitScript(() => sessionStorage.setItem("ssw-intro", "1"));
  await page.goto(BASE + "#/");
  await sleep(2000);
  return { name, ctx, page, cid: await page.evaluate(() => CID) };
}
const api = (p, path, opts = {}) => p.page.evaluate(async ({ path, opts }) => {
  const r = await fetch(API + path, { ...opts, headers: { "content-type": "application/json", "x-ssw-client": CID, ...(opts.headers || {}) } });
  let body = null; try { body = await r.json(); } catch { /* */ }
  return { status: r.status, body };
}, { path, opts });
const bearer = (t) => ({ authorization: `Bearer ${t}` });

// Open a stream link in its own page; report whether the Selkies websocket
// connected and carried data, plus the final URL's role/token fragment.
async function openStream(p, url, ms = 25000) {
  const page = await p.ctx.newPage();
  const ws = { opened: 0, frames: 0, closed: 0 };
  page.on("websocket", (w) => {
    ws.opened++;
    if (process.env.DEBUG) log(`  ws open ${w.url().replace(/token=[^&]+/, "token=…")}`);
    w.on("framereceived", () => ws.frames++);
    w.on("close", () => { ws.closed++; if (process.env.DEBUG) log("  ws closed"); });
  });
  if (process.env.DEBUG) {
    page.on("console", (m) => { if (/error|token|auth|denied|401|403|websocket/i.test(m.text())) log(`  console[${m.type()}] ${m.text().replace(/[A-Za-z0-9_-]{40,}/g, "…").slice(0, 200)}`); });
    page.on("response", (r) => { if (r.status() >= 400) log(`  http ${r.status()} ${r.url().slice(0, 120)}`); });
  }
  await page.goto(url, { waitUntil: "domcontentloaded" }).catch((e) => log("goto error", e.message.slice(0, 120)));
  const start = Date.now();
  while (Date.now() - start < ms && ws.frames < 50) await sleep(500);
  const hash = new URL(page.url()).hash.slice(1);
  const params = new URLSearchParams(hash);
  return { page, ws, role: params.get("rvrole"), token: params.get("token") || "" };
}

let jobId = "", ownerToken = "", A, B;
try {
  A = await site("owner"); B = await site("friend");
  const party = await A.page.evaluate(() => partyCreateStart("handoff test"));
  // Turn requests come from listeners ("watchers") in the party call.
  await B.page.evaluate(async (id) => { await partyJoin(id); await partyJoinCall(true); }, party);
  await sleep(1500);
  log("party", party);

  const st = await api(A, `/stream/status?sys=${SYS}`);
  if (st.body?.running || st.body?.nowPlaying) log("note: console status before launch", JSON.stringify(st.body).slice(0, 160));
  const launched = await api(A, "/stream/launch", { method: "POST", body: JSON.stringify({ sys: SYS, file: FILE, party, async: true }) });
  check(launched.status === 202 && !!launched.body?.streamToken, `secure launch accepted (${launched.status}${launched.body?.error ? " " + launched.body.error : ""})`);
  if (launched.status !== 202) throw new Error("launch failed");
  jobId = launched.body.job; ownerToken = launched.body.streamToken;
  let phase = "", t = Date.now();
  while (Date.now() - t < 120000) {
    const j = await api(A, `/stream/job?id=${jobId}`);
    phase = j.body?.phase;
    if (["running", "failed", "replaced"].includes(phase)) break;
    await sleep(1500);
  }
  check(phase === "running", `emulator running in ${((Date.now() - t) / 1000).toFixed(0)} s (${phase})`);
  if (phase !== "running") throw new Error("not running");

  const oa = await api(A, `/stream/access?id=${jobId}`, { headers: bearer(ownerToken) });
  check(oa.body?.role === "controller" && oa.body?.owner === true, `owner token = controller (${JSON.stringify(oa.body)})`);
  const ownerView = await openStream(A, launched.body.open);
  check(ownerView.role === "owner" && ownerView.ws.frames >= 50, `owner stream connected (role ${ownerView.role}, ${ownerView.ws.frames} frames)`);

  const tk = await api(B, "/stream/ticket", { method: "POST", body: JSON.stringify({ sys: SYS, cid: B.cid, party }) });
  check(tk.status === 200 && !!tk.body?.url, `friend got a watch ticket (${tk.status})`);
  const friendView = await openStream(B, tk.body.url);
  check(friendView.role === "viewer" && friendView.ws.frames >= 50, `friend watches as viewer (role ${friendView.role}, ${friendView.ws.frames} frames)`);

  // An outsider that is not in the party cannot get a ticket, and opening
  // the console's stream address directly (no token) shows nothing.
  const C = await site("outsider");
  const cfgUrl = process.env.STREAM_URL || (SYS === "ps2" ? `https://${TS_HOST}:8722/` : "");
  if (cfgUrl) {
    const raw = await openStream(C, cfgUrl, 8000);
    check(raw.ws.frames === 0, `direct stream address without a token gets no picture (${raw.ws.frames} frames)`);
    await raw.page.close();
  } else log("  (set STREAM_URL to check the no-token case for this console)");
  const tc = await api(C, "/stream/ticket", { method: "POST", body: JSON.stringify({ sys: SYS, cid: C.cid, party }) });
  check(tc.status === 403, `non-member refused a ticket (${tc.status})`);
  const ac = await api(C, "/party/turn", { method: "POST", body: JSON.stringify({ id: party, cid: C.cid, action: "accept", targetCid: C.cid }) });
  check(ac.status === 403, `non-owner cannot accept turns (${ac.status})`);

  const rq = await api(B, "/party/turn", { method: "POST", body: JSON.stringify({ id: party, cid: B.cid, action: "request", who: "Friend" }) });
  check(rq.status === 200 && rq.body?.turns?.some((x) => x.cid === B.cid), `friend requested a turn (${rq.status})`);
  const fake = await api(B, "/party/turn", { method: "POST", headers: bearer(friendView.token), body: JSON.stringify({ id: party, action: "accept", targetCid: B.cid }) });
  check(fake.status === 403, `friend cannot accept their own request (${fake.status})`);
  const acc = await api(A, "/party/turn", { method: "POST", headers: bearer(ownerToken), body: JSON.stringify({ id: party, action: "accept", targetCid: B.cid }) });
  check(acc.status === 200 && acc.body?.acceptedCid === B.cid, `owner accepted (${acc.status}${acc.body?.error ? " " + acc.body.error : ""})`);
  const fa = await api(B, `/stream/access?id=${jobId}`, { headers: bearer(friendView.token) });
  const oa2 = await api(A, `/stream/access?id=${jobId}`, { headers: bearer(ownerToken) });
  check(fa.body?.role === "controller" && fa.body?.slot === 1, `friend now controls player 1 (${JSON.stringify(fa.body)})`);
  check(oa2.body?.role === "viewer" && oa2.body?.owner === true, `owner is now watching but still owns the session (${JSON.stringify(oa2.body)})`);
  await sleep(4000);
  const fFrames = friendView.ws.frames, oFrames = ownerView.ws.frames;
  await sleep(3000);
  check(friendView.ws.frames > fFrames && ownerView.ws.frames > oFrames, `both streams still live after the handoff (+${friendView.ws.frames - fFrames} / +${ownerView.ws.frames - oFrames} frames)`);

  const fstop = await api(B, "/stream/stop", { method: "POST", headers: bearer(friendView.token), body: JSON.stringify({ job: jobId, sys: SYS }) });
  check(fstop.status === 403, `friend cannot stop the owner's game (${fstop.status})`);
} catch (e) {
  log("ERROR", e.message);
  failed++;
} finally {
  if (jobId && ownerToken && A) {
    const s = await api(A, "/stream/stop", { method: "POST", headers: bearer(ownerToken), body: JSON.stringify({ job: jobId, sys: SYS }) });
    log(`owner stop: ${s.status}`);
  }
  await browser.close();
}
log(failed ? `${failed} check(s) failed` : "PASS");
process.exit(failed ? 1 : 0);
