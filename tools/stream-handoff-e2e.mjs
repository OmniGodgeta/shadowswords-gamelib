#!/usr/bin/env node
// Live check of a secure (master-token) stream with real browsers: the owner
// launches a game in a party and is Player 1; friends watch as viewers; a
// friend who asks to play gets their own gamepad seat (2-4) while the owner
// keeps Player 1; the owner can take a seat back; leaving frees a seat; no
// token = no picture; only the owner can approve, take back or stop.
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
// INPUT_CHECK=1: each seat presses coin (Back) and Start on a virtual
// standard gamepad and the owner's picture is saved after each step, to see
// that the emulator gives every seat its own player (arcade coin slots).
const INPUT_CHECK = process.env.INPUT_CHECK === "1";
// FOURTH=1: a third friend takes seat 4 too (4-player games such as Power Stone 2).
const FOURTH = process.env.FOURTH === "1";
const OUT = process.env.OUT || "stream-handoff-out";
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
async function openStream(p, url, ms = 25000, pad = false) {
  const tag = p.name;
  const page = await p.ctx.newPage();
  if (pad) await page.addInitScript(FAKE_PAD);
  const ws = { opened: 0, frames: 0, closed: 0 };
  page.on("websocket", (w) => {
    ws.opened++;
    if (process.env.DEBUG) log(`  [${tag}] ws open ${w.url().replace(/token=[^&]+/, "token=…")}`);
    w.on("framereceived", () => ws.frames++);
    w.on("close", () => { ws.closed++; if (process.env.DEBUG) log(`  [${tag}] ws closed`); });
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

let jobId = "", ownerToken = "", A, B, D, E;
try {
  A = await site("owner"); B = await site("friend"); D = await site("friend2");
  const party = await A.page.evaluate(() => partyCreateStart("handoff test"));
  // B talks in the call (talkers may ask to play too); D just joins the party.
  await B.page.evaluate(async (id) => { await partyJoin(id); await partyJoinCall(false); }, party);
  await D.page.evaluate(async (id) => { await partyJoin(id); }, party);
  if (FOURTH) { E = await site("friend3"); await E.page.evaluate(async (id) => { await partyJoin(id); }, party); }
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

  // The site keeps the owner's stream token here after a launch from the UI.
  await A.page.evaluate((x) => { PARTY.streamAccess = x; }, { party, job: jobId, sys: SYS, token: ownerToken });
  const roleLog = [];
  friendView.page.on("console", (m) => { const t = m.text(); if (/Role:/.test(t)) roleLog.push(t); });

  await B.page.evaluate(() => partyTurnAction("request"));
  check(true, "talking friend asked to play");
  const fake = await api(B, "/party/turn", { method: "POST", headers: bearer(friendView.token), body: JSON.stringify({ id: party, action: "accept", targetCid: B.cid }) });
  check(fake.status === 403, `friend cannot approve their own request (${fake.status})`);
  // The owner's panel shows the request with a Let them play button.
  let notice = "";
  for (let i = 0; i < 30 && !/wants to play/.test(notice); i++) { await sleep(500); notice = await A.page.evaluate(() => document.getElementById("toast")?.textContent || ""); }
  check(/wants to play/.test(notice), `owner gets a notice (${notice})`);
  // Tapping the notice opens the party panel with the request.
  await A.page.evaluate(() => document.getElementById("toast")?.click());
  let shown = false;
  for (let i = 0; i < 10 && !shown; i++) { await sleep(300); shown = await A.page.evaluate(() => [...document.querySelectorAll("button")].some((b) => b.textContent === "Let them play")); }
  check(shown, "owner's party panel shows Let them play");
  if (!shown || process.env.DEBUG) log("  owner panel state:", JSON.stringify(await A.page.evaluate(() => ({ stream: PARTY.stream, seats: PARTY.seats, turns: PARTY.turns.length, access: !!partyStreamAccess(), panel: !!document.querySelector(".party-call-members"), btns: [...document.querySelectorAll("button")].map((b) => b.textContent).filter((t) => /play|Watch|Ask|Take/i.test(t)) }))).slice(0, 400));
  await A.page.evaluate((cid) => partyTurnAction("accept", cid), B.cid);
  const fa = await api(B, `/stream/access?id=${jobId}`, { headers: bearer(friendView.token) });
  const oa2 = await api(A, `/stream/access?id=${jobId}`, { headers: bearer(ownerToken) });
  check(fa.body?.role === "viewer" && fa.body?.slot === 2, `friend is Player 2 (gamepad slot 2) (${JSON.stringify(fa.body)})`);
  check(oa2.body?.role === "controller" && oa2.body?.slot === 1 && oa2.body?.owner, `owner is still Player 1 (${JSON.stringify(oa2.body)})`);
  await sleep(3000);
  log(`  friend's open stream role updates: ${roleLog.slice(-2).join(" | ") || "(none logged)"}`);
  let seen = false;
  let bNotice = "";
  for (let i = 0; i < 30 && !/Player 2/.test(bNotice); i++) { await sleep(500); bNotice = await B.page.evaluate(() => document.getElementById("toast")?.textContent || ""); }
  check(/You're Player 2/.test(bNotice), `friend gets a notice (${bNotice})`);
  await B.page.evaluate(() => { if (!partyChatPanel?.isConnected) openPartyChat(); });
  for (let i = 0; i < 10 && !seen; i++) { await sleep(300); seen = await B.page.evaluate(() => [...document.querySelectorAll("button")].some((b) => /Play as Player 2/.test(b.textContent))); }
  check(seen, "friend's panel shows Play as Player 2");

  // D asks before ever opening the stream; once let in, their ticket is a seat.
  await D.page.evaluate(() => partyTurnAction("request"));
  await sleep(800);
  await A.page.evaluate((cid) => partyTurnAction("accept", cid), D.cid);
  const td = await api(D, "/stream/ticket", { method: "POST", body: JSON.stringify({ sys: SYS, cid: D.cid, party }) });
  const dView = await openStream(D, td.body.url);
  check(dView.role === "player" && dView.ws.frames >= 50, `second friend opens as Player 3 (role ${dView.role}, ${dView.ws.frames} frames)`);
  const da = await api(D, `/stream/access?id=${jobId}`, { headers: bearer(dView.token) });
  check(da.body?.slot === 3, `second friend's seat is 3 (${JSON.stringify(da.body)})`);
  const seats = (await api(A, "/party/turn", { method: "POST", body: JSON.stringify({ id: party, cid: A.cid, action: "cancel" }) })).body?.seats || [];
  if (FOURTH) {
    await E.page.evaluate(() => partyTurnAction("request"));
    await sleep(800);
    await A.page.evaluate((cid) => partyTurnAction("accept", cid), E.cid);
    const te = await api(E, "/stream/ticket", { method: "POST", body: JSON.stringify({ sys: SYS, cid: E.cid, party }) });
    const eView = await openStream(E, te.body.url);
    const ea = await api(E, `/stream/access?id=${jobId}`, { headers: bearer(eView.token) });
    check(eView.role === "player" && ea.body?.slot === 4, `third friend opens as Player 4 (role ${eView.role}, seat ${ea.body?.slot})`);
    await eView.page.close();
  }
  check(seats.map((x) => x.slot).join() === "2,3" || FOURTH, `party shows seats 2 and 3 (${JSON.stringify(seats.map((x) => [x.slot, x.who]))})`);

  if (INPUT_CHECK) {
    fs.mkdirSync(OUT, { recursive: true });
    const shot = async (name) => { await ownerView.page.screenshot({ path: `${OUT}/${SYS}-${name}.png` }); log(`  saved ${OUT}/${SYS}-${name}.png`); };
    const seatPage = async (p, slot) => {
      const t = await api(p, "/stream/ticket", { method: "POST", body: JSON.stringify({ sys: SYS, cid: p.cid, party }) });
      const v = await openStream(p, t.body.url, 25000, true);
      await v.page.evaluate(() => window.__pad.connect());
      await sleep(2500);
      log(`  ${p.name} reopened with a gamepad as ${v.role} (${v.ws.frames} frames), seat ${slot}`);
      return v;
    };
    const press = async (v, btn) => { await v.page.evaluate((b) => window.__pad.set(b, true), btn); await sleep(180); await v.page.evaluate((b) => window.__pad.set(b, false), btn); await sleep(700); };
    const bIn = await seatPage(B, 2), dIn = await seatPage(D, 3), eIn = FOURTH ? await seatPage(E, 4) : null;
    await sleep(Number(process.env.INPUT_WAIT || 20) * 1000);
    await shot("input-0-before");
    await press(bIn, 8); await sleep(1500); await shot("input-1-p2-coin");
    await press(bIn, 9); await sleep(3000); await shot("input-2-p2-start");
    await press(dIn, 8); await sleep(1500); await shot("input-3-p3-coin");
    await press(dIn, 9); await sleep(3000); await shot("input-4-p3-start");
    if (eIn) { await press(eIn, 8); await sleep(1500); await press(eIn, 9); await sleep(3000); await shot("input-5-p4-start"); await eIn.page.close(); }
    check(true, "input check screenshots saved (judge them by eye)");
    await bIn.page.close(); await dIn.page.close();
  }

  const tbFake = await api(D, "/party/turn", { method: "POST", headers: bearer(dView.token), body: JSON.stringify({ id: party, action: "takeback", targetCid: B.cid }) });
  check(tbFake.status === 403, `a guest cannot take another guest's seat (${tbFake.status})`);
  await A.page.evaluate((cid) => partyTurnAction("takeback", cid), B.cid);
  const fb = await api(B, `/stream/access?id=${jobId}`, { headers: bearer(friendView.token) });
  check(fb.body?.role === "viewer" && fb.body?.slot == null, `take back: friend is watching again (${JSON.stringify(fb.body)})`);

  await D.page.evaluate(() => partyLeave());
  await sleep(1500);
  const dGone = await api(D, `/stream/access?id=${jobId}`, { headers: bearer(dView.token) });
  check(dGone.status === 403, `leaving the party ends that friend's stream access (${dGone.status})`);
  const fFrames = friendView.ws.frames, oFrames = ownerView.ws.frames;
  await sleep(3000);
  check(friendView.ws.frames > fFrames && ownerView.ws.frames > oFrames, `owner and friend streams still live (+${friendView.ws.frames - fFrames} / +${ownerView.ws.frames - oFrames} frames)`);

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
