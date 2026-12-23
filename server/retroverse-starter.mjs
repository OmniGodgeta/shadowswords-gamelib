#!/usr/bin/env node
// RV-28: the always-on starter. RetroVerse is off at boot on purpose; this
// tiny server is the one piece that stays on, so the owner can start and stop
// RetroVerse from the phone app. It can do exactly three things:
//   GET  /status  -> is the site up, how many streams run (no sign-in needed)
//   POST /start   -> retroverse-menu-control start (same as Super+Space)
//   POST /stop    -> retroverse-menu-control stop (refused while someone plays,
//                    unless {"force":true})
// Start and stop need the owner's RetroVerse sign-in token (x-ssw-auth),
// checked against the accounts file the site uses. It listens on 127.0.0.1
// only; the tailnet reaches it through `tailscale serve --https=8719`
// (tailnet only, real certificate, like the site on :443).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFile } from "node:child_process";

const PORT = +(process.env.STARTER_PORT || 8719);   // 8712 is the netplay server
const HOSTS = (process.env.STARTER_HOSTS || "127.0.0.1").split(",").map((x) => x.trim()).filter(Boolean);
const HOME = os.homedir();
const DATA = path.join(HOME, ".local/share/ssw-arcade");
const ACCOUNTS_FILE = path.join(DATA, "accounts.json");
const CONFIG_FILE = path.join(HOME, ".config/ssw-arcade/config.json");
const CONTROL = process.env.STARTER_CONTROL || path.join(HOME, ".local/bin/retroverse-menu-control");
const SITE = "http://127.0.0.1:8710";

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const unb64u = (s) => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");

// Same token format and owner rule as arcade-server.mjs (readToken / isAdmin).
function ownerFromToken(tok) {
  const A = readJson(ACCOUNTS_FILE, null);
  if (!A?.secret || !tok || !tok.includes(".")) return null;
  const [body, sig] = String(tok).split(".");
  const want = crypto.createHmac("sha256", A.secret).update(body).digest("base64url");
  if (!sig || sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  let p; try { p = JSON.parse(unb64u(body).toString()); } catch { return null; }
  if (!p.u || p.e < Date.now()) return null;
  const users = Object.values(A.users || {});
  const u = users.find((x) => x.id === p.u);
  if (!u) return null;
  const first = users.sort((a, b) => a.created - b.created)[0];
  const admins = readJson(CONFIG_FILE, {}).admins;
  return (first && first.id === u.id) || (Array.isArray(admins) && admins.includes(u.name)) ? u : null;
}

const run = (cmd, args, ms = 120000) => new Promise((done) => {
  execFile(cmd, args, { timeout: ms }, (err, stdout, stderr) => done({ ok: !err, out: String(stdout || "") + String(stderr || "") }));
});
async function siteUp() {
  const r = await run("/usr/bin/systemctl", ["--user", "is-active", "arcade-server.service"], 5000);
  return r.out.trim() === "active";
}
async function streamsRunning() {
  const r = await run("/usr/bin/docker", ["ps", "--format", "{{.Names}}"], 8000);
  return r.out.split("\n").filter((x) => x.startsWith("selkies-")).length;
}
async function playingNow() {
  try {
    const r = await fetch(`${SITE}/play/stats`, { headers: { "x-ssw-client": "starter" }, signal: AbortSignal.timeout(4000) });
    return (await r.json()).playingNow || 0;
  } catch { return 0; }
}

let busy = null;          // "starting" | "stopping" while a command runs
const fails = new Map();  // ip -> [times] of bad tokens
const send = (res, code, obj) => res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(obj));

async function handle(req, res) {
  const url = new URL(req.url, "http://x");
  const ip = req.socket.remoteAddress || "";
  if (req.method === "GET" && url.pathname === "/status") {
    return send(res, 200, { site: await siteUp(), streams: await streamsRunning(), busy });
  }
  if (req.method !== "POST" || !["/start", "/stop"].includes(url.pathname)) return send(res, 404, { error: "Not here." });
  const recent = (fails.get(ip) || []).filter((t) => t > Date.now() - 600000);
  if (recent.length >= 10) return send(res, 429, { error: "Too many tries. Wait 10 minutes." });
  const owner = ownerFromToken(req.headers["x-ssw-auth"]);
  if (!owner) { fails.set(ip, [...recent, Date.now()]); return send(res, 403, { error: "Only the owner can start or stop RetroVerse. Sign in on the site in the app first." }); }
  let body = {};
  try { body = JSON.parse(await new Promise((ok) => { let s = ""; req.on("data", (c) => { if (s.length < 2048) s += c; }); req.on("end", () => ok(s || "{}")); })); } catch { /* */ }
  if (busy) return send(res, 409, { error: `Already ${busy}.` });
  if (url.pathname === "/start") {
    if (await siteUp()) return send(res, 200, { ok: true, already: true, site: true });
    busy = "starting";
    const r = await run(CONTROL, ["start"], 180000);
    busy = null;
    console.log(new Date().toISOString(), "start by", owner.name, r.ok ? "ok" : "failed");
    return send(res, r.ok ? 200 : 500, r.ok ? { ok: true, site: await siteUp() }
      : { error: /not mounted/i.test(r.out) ? "The ROM drive isn't mounted on the PC, so RetroVerse wasn't started." : "RetroVerse didn't start fully. Check the PC." });
  }
  const n = await playingNow();
  if (n && !body.force) return send(res, 409, { error: `${n} playing right now. Stop anyway?`, playing: n });
  busy = "stopping";
  const r = await run(CONTROL, ["stop"], 180000);
  busy = null;
  console.log(new Date().toISOString(), "stop by", owner.name, r.ok ? "ok" : "failed");
  return send(res, r.ok ? 200 : 500, r.ok ? { ok: true, site: await siteUp() } : { error: "Some parts didn't stop. Check the PC." });
}

for (const h of HOSTS) {
  const srv = http.createServer((req, res) => handle(req, res).catch(() => send(res, 500, { error: "Starter error." })));
  // At boot the tailnet address may not exist yet: exit so systemd retries.
  srv.on("error", (e) => { console.warn(`starter: can't listen on ${h}:${PORT}: ${e.message}`); setTimeout(() => process.exit(1), 2000); });
  srv.listen(PORT, h, () => console.log(`retroverse-starter on http://${h}:${PORT}`));
}
