#!/usr/bin/env node
// End-to-end multiplayer check: real headless Chromium players against the
// running site (default http://127.0.0.1:8710/). No phone needed; every
// player is an isolated browser profile on this PC, so it proves signalling,
// seats, reconnects and party calls — NOT phone networks or TURN.
//
//   node tools/netplay-e2e.mjs                 # all scenarios
//   node tools/netplay-e2e.mjs exit reload     # just some
//   BASE=http://127.0.0.1:8710/ PLAYWRIGHT_CORE=/path/to/playwright-core node tools/netplay-e2e.mjs
//
// Needs RetroVerse's site running (Super+Space -> Start Retroverse, or
// `systemctl --user start arcade-server`). Streaming containers are not used.
// Opens netplay rooms and a voice party on the live server; they expire.
import fs from "node:fs";

const PW = process.env.PLAYWRIGHT_CORE
  || ["/home/shadowswords/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core"]
    .find((p) => fs.existsSync(p));
if (!PW) { console.error("Set PLAYWRIGHT_CORE to a playwright-core directory"); process.exit(2); }
const { chromium } = await import(`${PW}/index.mjs`);
const CHROME = process.env.CHROME || ["/usr/bin/chromium", "/usr/bin/google-chrome-stable"].find((p) => fs.existsSync(p));
const BASE = process.env.BASE || "http://127.0.0.1:8710/";
// A small 2-player NES game that is always in the library.
const SYS = process.env.NP_SYS || "nes", FILE = process.env.NP_FILE || "Contra Force (U) [!].nes";
const GAME = `#/play/${SYS}/${encodeURIComponent(FILE)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);

async function launch() {
  return chromium.launch({ executablePath: CHROME, headless: true, args: [
    "--autoplay-policy=no-user-gesture-required", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio",
    "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
}
async function player(browser, name, url) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, permissions: ["microphone"] });
  const page = await ctx.newPage();
  await page.addInitScript(() => sessionStorage.setItem("ssw-intro", "1"));
  await page.goto(url);
  return { name, ctx, page };
}
const state = (p) => p.page.evaluate(() => ({
  emu: !!window.__emuUp, in: !!window.__inNetplay, role: NP.role, room: NP.room, myP: NP.myP,
  dc: NP.dc ? NP.dc.readyState : null, pc: NP.pc ? NP.pc.connectionState : null, extras: NP.extras ? NP.extras.size : 0,
}));
const toast = (p) => p.page.evaluate(() => document.getElementById("toast")?.textContent || "");
async function until(p, pred, ms) {
  const start = Date.now(); let s;
  while (Date.now() - start < ms) { try { s = await state(p); if (pred(s)) return Date.now() - start; } catch { /* navigating */ } await sleep(300); }
  return -1;
}
const linked = (s) => s.in && s.dc === "open";
async function hosted(b) {
  const h = await player(b, "host", BASE + GAME);
  if (await until(h, (s) => s.emu && s.room, 60000) < 0) throw new Error("host never opened a room");
  const room = (await state(h)).room;
  return { h, room, url: `${BASE}?join=${room}${GAME}` };
}
async function join(b, name, url) {
  const g = await player(b, name, url);
  const t = await until(g, linked, 60000);
  if (t < 0) throw new Error(`${name} never linked`);
  return { g, t };
}
const check = (cond, msg) => { if (!cond) throw new Error(msg); log("  ok:", msg); };

const scenarios = {
  // Frame rate: what the host's game runs at and what Player 2 actually
  // receives (video mode) — the multiplayer-lag check.
  async fps(b) {
    const { h, url } = await hosted(b);
    const { g } = await join(b, "P2", url);
    await sleep(8000);
    const hostFps = () => h.page.evaluate(async () => {
      let n = 0; const t = performance.now(); const gm = window.EJS_emulator?.gameManager;
      const f0 = gm?.getFrameNum?.() ?? null; await new Promise((r) => setTimeout(r, 3000));
      const f1 = gm?.getFrameNum?.() ?? null; return f0 == null ? null : Math.round((f1 - f0) / ((performance.now() - t) / 1000));
    });
    const inbound = (p) => p.page.evaluate(async () => {
      const pc = NP.pc; if (!pc) return null; const o = {};
      (await pc.getStats()).forEach((x) => { if (x.type === "inbound-rtp" && x.kind === "video") Object.assign(o, { fps: x.framesPerSecond, w: x.frameWidth, h: x.frameHeight, dropped: x.framesDropped, decoded: x.framesDecoded, jitter: x.jitterBufferDelay && x.jitterBufferEmittedCount ? Math.round(1000 * x.jitterBufferDelay / x.jitterBufferEmittedCount) : null }); });
      return o;
    });
    const outbound = (p) => p.page.evaluate(async () => {
      const pc = NP.pc; if (!pc) return null; const o = {};
      (await pc.getStats()).forEach((x) => { if (x.type === "outbound-rtp" && x.kind === "video") Object.assign(o, { fps: x.framesPerSecond, w: x.frameWidth, enc: x.encoderImplementation, limit: x.qualityLimitationReason, sent: x.framesSent }); });
      return o;
    });
    for (let i = 0; i < 3; i++) {
      log("  host core fps", await hostFps(), "host sends", JSON.stringify(await outbound(h)), "guest gets", JSON.stringify(await inbound(g)), "badge", await g.page.evaluate(() => document.getElementById("np-live")?.textContent || null));
      await sleep(2000);
    }
  },
  // Two players link; host presses Exit; the room disappears from Home at
  // once and the guest is told, then released after 2 minutes.
  async exit(b) {
    const { h, room, url } = await hosted(b);
    const { g, t } = await join(b, "P2", url);
    check(t < 20000, `Player 2 linked in ${t} ms`);
    await h.page.evaluate(() => window.exitPlayer());
    await sleep(2500);
    const stats = await (await fetch(BASE + "play/stats")).json();
    check(!stats.nowPlaying.some((x) => x.room === room && x.netplay), "room no longer offered as joinable after Exit");
    check(/left the game/.test(await toast(g)), "guest told Player 1 left");
  },
  // Host reloads, taps Continue hosting; Player 2 relinks in the same room.
  async reload(b) {
    const { h, room, url } = await hosted(b);
    const { g } = await join(b, "P2", url);
    await sleep(2000);
    await h.page.reload();
    await h.page.waitForSelector("#np-recover-overlay", { timeout: 30000 });
    await h.page.getByText("Continue hosting").click();
    const t = await until(g, linked, 40000);
    check(t >= 0 && t < 15000, `Player 2 back in ${t} ms after Continue hosting`);
    check((await state(h)).room === room, "host kept the same room");
  },
  // Either side's link drops; both recover.
  async drop(b) {
    const { h, url } = await hosted(b);
    const { g } = await join(b, "P2", url);
    for (const [who, p] of [["guest", g], ["host", h]]) {
      await sleep(2500);
      await p.page.evaluate(() => NP.dc.close());
      await sleep(500);
      const t = await until(g, (s) => linked(s) && s.pc === "connected", 40000);
      check(t >= 0 && t < 15000, `${who}-side drop recovered in ${t + 500} ms`);
    }
  },
  // Four players, a 5th is told it's full, P3 reloads and rejoins via the
  // prompt with working input, P3's device dies and a new device takes the seat.
  async four(b) {
    const { h, url } = await hosted(b);
    const ps = [];
    for (const n of ["P2", "P3", "P4"]) ps.push((await join(b, n, url)).g);
    const seats = await Promise.all(ps.map(async (p) => (await state(p)).myP));
    check(seats.join() === "1,2,3", `seats 2,3,4 assigned (${seats.map((x) => x + 1)})`);
    const p5 = await player(b, "P5", url);
    await sleep(6000);
    check(/seats are taken|already has 4/.test(await toast(p5)), "5th player told the game is full");
    await p5.ctx.close();
    await h.page.evaluate(() => { window.__got = []; const o = window.npCore; window.npCore = (p, i, v) => { window.__got.push(p); return o(p, i, v); }; });
    const press = (p) => p.page.evaluate(async () => { const gm = EJS_emulator.gameManager; for (let k = 0; k < 3; k++) { gm.simulateInput(0, 8, 1); await new Promise((r) => setTimeout(r, 40)); gm.simulateInput(0, 8, 0); await new Promise((r) => setTimeout(r, 40)); } });
    const got = (seat) => h.page.evaluate((seat) => { const n = window.__got.filter((p) => p === seat).length; window.__got = []; return n; }, seat);
    for (const [i, p] of ps.entries()) { await got(); await press(p); await sleep(800); check(await got(i + 1) >= 6, `Player ${i + 2}'s presses applied as controller ${i + 2}`); }
    await ps[1].page.reload();
    await ps[1].page.waitForSelector("#np-recover-overlay", { timeout: 30000 });
    await ps[1].page.getByText(/^Rejoin as Player/).click();
    const t = await until(ps[1], linked, 40000);
    check(t >= 0 && t < 15000, `Player 3 rejoined after reload in ${t} ms`);
    await sleep(1500); await got(); await press(ps[1]); await sleep(800);
    check(await got(2) >= 6, "Player 3's presses applied after rejoining");
    // a normal tab close (sends the goodbye), not a dead device
    await ps[1].page.close({ runBeforeUnload: true }); await sleep(300); await ps[1].ctx.close();
    const n = await player(b, "new", url);
    const tn = await until(n, linked, 60000);
    check(tn >= 0, `new device took the freed seat in ${tn} ms (as Player ${(await state(n)).myP + 1})`);
    for (const [i, p] of [[0, ps[0]], [2, ps[2]]]) check(linked(await state(p)), `Player ${i + 2} stayed connected`);
  },
  // Three-way voice call; mute shows; a closed tab leaves at once; a reloaded
  // tab rejoins the call.
  async party(b) {
    // typeof guard: right after a reload the page's script hasn't run yet
    const pst = (p) => p.page.evaluate(() => typeof PARTY === "undefined" ? {} : ({ id: PARTY.id, n: PARTY.members.length, muted: PARTY.members.some((m) => m.muted),
      up: [...PARTY.pcs.values()].filter((pc) => pc.connectionState === "connected").length }));
    const ps = [];
    for (const n of ["A", "B", "C"]) { ps.push(await player(b, n, BASE + "#/")); await sleep(2000); }
    const id = await ps[0].page.evaluate(() => partyCreateStart("e2e party"));
    for (const p of ps.slice(1)) await p.page.evaluate(async (id) => { await partyJoin(id); await partyJoinCall(false); }, id);
    const all = async (pred, ms, live = ps) => { const s0 = Date.now(); while (Date.now() - s0 < ms) { if ((await Promise.all(live.map(pst))).every(pred)) return Date.now() - s0; await sleep(300); } return -1; };
    let t = await all((s) => s.up === 2, 30000); check(t >= 0, `3-way call connected in ${t} ms`);
    // "Connected" is not "hearing each other": every member must receive
    // audio from both others (a listen-only race once sent 0 bytes).
    // Measure sound energy, not bytes: silent Opus frames still cost bytes,
    // and a stuck noise gate once sent nothing but silence.
    const audio = (p) => p.page.evaluate(async () => { const r = []; for (const pc of PARTY.pcs.values()) { let e = 0; (await pc.getStats()).forEach((x) => { if (x.type === "inbound-rtp" && x.kind === "audio") e += x.totalAudioEnergy || 0; }); r.push(e); } return r; });
    await sleep(5000);
    for (const p of ps) { const r = await audio(p); check(r.length === 2 && r.every((e) => e > 0.001), `${p.name} hears both others (energy ${r.map((e) => e.toFixed(3))})`); }
    await ps[1].page.evaluate(() => partyToggleMute());
    t = await all((s) => s.muted, 5000); check(t >= 0, `mute seen by everyone in ${t} ms`);
    await ps[1].page.evaluate(() => partyToggleMute());
    await ps[2].ctx.close();
    t = await all((s) => s.n === 2, 15000, ps.slice(0, 2)); check(t >= 0, `closed tab left the call in ${t} ms`);
    await ps[1].page.reload();
    t = await all((s) => s.id === id && s.up === 1, 40000, ps.slice(0, 2));
    if (t < 0) log("  states after reload: " + JSON.stringify(await Promise.all(ps.slice(0, 2).map((p) => p.page.evaluate(() => ({
      cid: CID, restore: window.__partyRestore || "never ran", saved: sessionStorage.getItem("ssw:party"), local: !!PARTY.local, mic: !!PARTY.micTrack, after: PARTY.after, members: PARTY.members.map((m) => m.cid),
      pcs: [...PARTY.pcs].map(([c, pc]) => [c, pc.connectionState, pc.signalingState, pc.iceConnectionState, pc.getTransceivers().map((t) => t.direction + ":" + t.mid).join("|")]) }))))));
    check(t >= 0, `reloaded tab back in the call in ${t} ms`);
    await ps[0].page.evaluate(() => partyLeave());
    await ps[1].page.evaluate(() => partyLeave());
  },
};

const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(scenarios);
const health = await fetch(BASE + "np/health").then((r) => r.ok).catch(() => false);
if (!health) { console.error(`RetroVerse site is not answering at ${BASE} — start it first.`); process.exit(2); }
let failed = 0;
for (const name of want) {
  const b = await launch();
  log(`== ${name}`);
  try { await scenarios[name](b); log(`PASS ${name}`); }
  catch (e) { failed++; log(`FAIL ${name}: ${e.message}`); }
  finally { await b.close(); }
}
log(failed ? `${failed} scenario(s) failed` : "all scenarios passed");
process.exit(failed ? 1 : 0);
