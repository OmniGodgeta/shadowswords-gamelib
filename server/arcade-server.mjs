#!/usr/bin/env node
// shadowswords arcade — self-host server for `shadow`.
//   /                     -> static site  (docs/)
//   /roms/rom/<sys>/<rel> -> a ROM file, streamed with Range + CORS
//   /roms/health          -> "ok"
//   /gamevideo/<sys>/<f>  -> ES-DE preview clip, faststart-remuxed + cached
// Bound to localhost; published to the tailnet (and optionally the internet)
// by `tailscale serve` — see ~/setup-arcade-serving.sh.
//
import http from "node:http";
import https from "node:https";
import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { execFile, spawn } from "node:child_process";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { streamCatalog, streamFailure, streamOpenFailure, streamProcessPresent, ownsStreamSession, launchHoldFromJobPoll, attachStreamChecks, streamSummary, searchStreamCatalogs } from "./stream-support.mjs";
import { cancelPartyTurn, prunePartyTurns, requestPartyTurn, resolvePartyTurn } from "./party-turns.mjs";
import { clearStaleStreamTokens, StreamAccess } from "./stream-access.mjs";

const PORT = 8710;
const HOST = "127.0.0.1";
const SITE = path.join(os.homedir(), "Work", "shadowswords-gamelib", "docs");
const ROMS = path.join(os.homedir(), "Games", "roms");
const BIOS = path.join(os.homedir(), "Games", "bios");
const ESDE_MEDIA = path.join(os.homedir(), "ES-DE", "downloaded_media");
const MUSIC = "/run/media/shadowswords/Game SSD/Music";
const DATA = path.join(os.homedir(), ".local", "share", "ssw-arcade");
const STATES = path.join(DATA, "states");
const EJS_CACHE = path.join(DATA, "ejs-cache");
const GAMEVID_CACHE = path.join(DATA, "gamevid-cache");   // faststart-remuxed previews
const STATS_FILE = path.join(DATA, "stats.json");
const ACCOUNTS_FILE = path.join(DATA, "accounts.json");
const STREAM_MASTERS_FILE = path.join(DATA, "selkies-master-tokens.json");
const STREAM_SECURE_SYSTEMS_FILE = path.join(DATA, "selkies-secure-systems.json");
const STATE_MAX = 96 * 1024 * 1024;   // reject absurd save-state uploads
for (const d of [STATES, EJS_CACHE, GAMEVID_CACHE]) {
  try { fs.mkdirSync(d, { recursive: true }); }
  catch (e) { console.warn("dir unavailable:", d, e.message); }
}

// ---- accounts + auth ------------------------------------------------------
// accounts.json: { secret, users: { <lcname>: {id, name, display, avatar, pwHash, salt, created, settings} } }
let ACCT = null;
function accts() {
  if (ACCT) return ACCT;
  try { ACCT = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8")); }
  catch { ACCT = { secret: crypto.randomBytes(32).toString("hex"), users: {} }; }
  ACCT.users ||= {};
  if (!ACCT.secret) ACCT.secret = crypto.randomBytes(32).toString("hex");
  return ACCT;
}
function saveAccts() {
  try { fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(accts(), null, 2), { mode: 0o600 }); }
  catch (e) { console.warn("accounts write failed:", e.message); }
}
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString("hex");
const b64u = (b) => Buffer.from(b).toString("base64url");
const unb64u = (s) => Buffer.from(s, "base64url");
function mkToken(uid) {
  const body = b64u(JSON.stringify({ u: uid, e: Date.now() + 45 * 864e5 }));
  const sig = crypto.createHmac("sha256", accts().secret).update(body).digest("base64url");
  return body + "." + sig;
}
function readToken(tok) {
  if (!tok || tok.indexOf(".") < 0) return null;
  const [body, sig] = tok.split(".");
  const want = crypto.createHmac("sha256", accts().secret).update(body).digest("base64url");
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  try {
    const p = JSON.parse(unb64u(body).toString());
    if (!p.u || p.e < Date.now()) return null;
    return p.u;
  } catch { return null; }
}
function userByToken(req) {
  let tok = req.headers["x-ssw-auth"] || "";
  if (!tok) {
    try { tok = new URL(req.url, "http://x").searchParams.get("a") || ""; } catch { tok = ""; }
  }
  const uid = readToken(tok);
  if (!uid) return null;
  return Object.values(accts().users).find((u) => u.id === uid) || null;
}
const pubUser = (u) => u && ({ id: u.id, name: u.name, display: u.display || u.name,
  avatar: u.avatar || "🎮", created: u.created, settings: u.settings || {}, admin: isAdmin(u), kid: u.kid || null });
// RV-37: a kids account sees and starts only its library: whole consoles
// and/or hand-picked games, set by the owner on the admin page.
function kidAllowed(u, sys, file) {
  if (!u?.kid) return true;
  if ((u.kid.consoles || []).includes(sys)) return true;
  return (u.kid.games || []).some((g) => g.sys === sys && g.file === file);
}
function cleanKid(k) {
  if (!k || typeof k !== "object") return null;
  const consoles = [...new Set((Array.isArray(k.consoles) ? k.consoles : []).map(String).filter((x) => /^[a-z0-9_-]{1,30}$/i.test(x)))].slice(0, 120);
  const seen = new Set(), games = [];
  for (const g of Array.isArray(k.games) ? k.games : []) {
    if (!g || typeof g !== "object") continue;
    const sys = String(g.sys || ""), file = String(g.file || "").slice(0, 300), id = String(g.id || "").slice(0, 80);
    if (!/^[a-z0-9_-]{1,30}$/i.test(sys) || !file || seen.has(sys + "/" + file)) continue;
    seen.add(sys + "/" + file); games.push({ sys, file, id, name: String(g.name || "").slice(0, 120) });
    if (games.length >= 1000) break;
  }
  return { consoles, games };
}

// ---- optional config: ~/.config/ssw-arcade/config.json --------------------
//   { "twitch": "shadowswords",
//     "discordWebhook": "https://discord.com/api/webhooks/…",
//     "jellyfinUrl": "http://127.0.0.1:8096", "jellyfinKey": "…" }
const CONFIG_FILE = path.join(os.homedir(), ".config", "ssw-arcade", "config.json");
let CONFIG = {}, configAt = 0;
function cfg() {
  if (Date.now() - configAt > 30000) {
    configAt = Date.now();
    try { CONFIG = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8")); }
    catch { CONFIG = {}; }
  }
  return CONFIG;
}
cfg();
const AUDIO_EXT = new Set([".mp3", ".flac", ".m4a", ".aac", ".ogg", ".opus", ".wav", ".wma"]);
const AUDIO_MIME = {
  ".mp3": "audio/mpeg", ".flac": "audio/flac", ".m4a": "audio/mp4", ".aac": "audio/aac",
  ".ogg": "audio/ogg", ".opus": "audio/ogg", ".wav": "audio/wav", ".wma": "audio/x-ms-wma",
};

// BIOS files the Play section may request (must match build.py BIOS map)
const BIOS_OK = new Set([
  "disksys.rom", "syscard3.pce", "bios_CD_U.bin", "panafz10.bin", "5200.rom",
  "colecovision.rom", "pcfx.rom", "neogeo.zip", "kick40068.A1200", "kick34005.A500",
  "7800 BIOS (U).rom", "BS-X.bin", "scph5501.bin",
  // app-only consoles (native player)
  "ATARIXL.ROM", "ATARIBAS.ROM", "ATARIOSA.ROM", "ATARIOSB.ROM", "tos.img", "exec.bin", "grom.bin",
  "o2rom.bin", "c52.bin", "g7400.bin", "jopac.bin", "sl31253.bin", "sl31254.bin", "sl90025.bin",
  "kick34005.CDTV",
  // RV-45: MAME machines for the app (system/mame)
  "orica.zip", "coco3.zip", "vsmile.zip", "crvision.zip", "gmaster.zip", "advision.zip",
]);
// BIOS folders the native player fetches whole (listed by /roms/bios-list).
const BIOS_DIRS = new Set(["Machines", "Databases", "keropi", "neocd", "eka2l1"]);
function biosDirFile(name) {
  const dir = name.split("/")[0];
  if (!BIOS_DIRS.has(dir) || name.includes("..") || name.includes("\\")) return null;
  const full = path.resolve(BIOS, name);
  return full.startsWith(path.join(BIOS, dir) + path.sep) ? full : null;
}
function biosList(dir) {
  if (!BIOS_DIRS.has(dir)) return null;
  const root = path.join(BIOS, dir), out = [];
  const walk = (d, rel) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith(".")) continue;
      const r = rel ? rel + "/" + e.name : e.name;
      if (e.isDirectory()) walk(path.join(d, e.name), r);
      else if (e.isFile()) out.push(r);
    }
  };
  try { walk(root, ""); } catch { return null; }
  return out;
}

// systems the Play section can emulate (must match EMU_CORE in build.py)
const PLAYABLE = new Set([
  "nes", "fds", "snes", "satellaview", "gb", "gbc", "gba", "n64", "nds",
  "genesis", "megadrive", "megadrivejp", "sega32x", "segacd", "mastersystem",
  "sg-1000", "gamegear", "pcengine", "supergrafx", "pcecd", "tg-cd", "pcfx",
  "atari2600", "atari5200", "atari7800", "atarilynx", "atarijaguar", "wonderswan",
  "wonderswancolor", "ngp", "ngpc", "virtualboy", "colecovision", "c64", "vic20",
  "plus4", "psx", "psp", "neogeo", "cps1", "cps2", "mame", "3do", "amiga", "amiga500", "dos",
]);

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8",
};
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "range, content-type, authorization, x-ssw-token, x-ssw-auth, x-ssw-client",
  "access-control-allow-methods": "GET, HEAD, POST, PUT, DELETE, OPTIONS",
};

// Text assets are compressed once per file version and kept in memory. Phones
// on mobile data reach this PC through a Tailscale relay, and the 450 KB
// script plus 90 KB stylesheet went out uncompressed and uncached on every
// reload (10-15 s page loads).
const COMPRESSIBLE = new Set([".js", ".mjs", ".css", ".html", ".json", ".svg", ".txt", ".webmanifest"]);
const ZCACHE = new Map();
function compressedBody(full, st, enc) {
  const key = `${enc}:${full}:${st.mtimeMs}:${st.size}`;
  let body = ZCACHE.get(key);
  if (!body) {
    const raw = fs.readFileSync(full);
    body = enc === "br"
      ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
      : zlib.gzipSync(raw, { level: 6 });
    for (const k of ZCACHE.keys()) if (k.startsWith(`${enc}:${full}:`)) ZCACHE.delete(k);
    if (ZCACHE.size > 200) ZCACHE.clear();
    ZCACHE.set(key, body);
  }
  return body;
}
function serveStatic(req, res, urlPath) {
  const versioned = /[?&]v=[\w.-]+/.test(urlPath);
  let rel = decodeURIComponent(urlPath).replace(/\?.*$/, "");
  if (rel === "/" || rel === "") rel = "/index.html";
  const isolated = rel === "/player.html";
  if (isolated) rel = "/index.html";
  if (rel.includes("..")) { res.writeHead(400).end("bad"); return; }
  const full = path.join(SITE, rel);
  if (!full.startsWith(SITE)) { res.writeHead(400).end("bad"); return; }
  fs.stat(full, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404).end("not found"); return; }
    const ext = path.extname(full).toLowerCase();
    const accept = String(req.headers["accept-encoding"] || "");
    const enc = COMPRESSIBLE.has(ext) && st.size > 1024
      ? (/\bbr\b/.test(accept) ? "br" : /\bgzip\b/.test(accept) ? "gzip" : "") : "";
    const cc = rel.startsWith("/media/") || rel.startsWith("/assets/stream-covers/") || rel.startsWith("/assets/img/")
      ? "public, max-age=86400"                 // box art, stream covers (hashed names), logo: cache hard
      : rel.startsWith("/data/")
        ? "public, max-age=300, must-revalidate" // browse data: a rebuild should land fast
        : versioned && rel.startsWith("/assets/")
          ? "public, max-age=31536000, immutable" // app.js?v=3.124: a new version is a new URL
          : "no-store";                            // index.html, sw.js, unversioned: always fresh
    // Validator for everything cacheable: after max-age a phone asks "still
    // the same?" and gets a 304 instead of the whole file again (game lists
    // are up to ~240 KB compressed).
    const etag = cc === "no-store" ? null : `W/"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}${enc ? "-" + enc : ""}"`;
    if (etag && req.headers["if-none-match"] === etag) {
      res.writeHead(304, { etag, "cache-control": cc, ...(COMPRESSIBLE.has(ext) ? { vary: "Accept-Encoding" } : {}) }).end();
      return;
    }
    let body = null;
    if (enc) { try { body = compressedBody(full, st, enc); } catch { body = null; } }
    res.writeHead(200, {
      "content-type": MIME[ext] || "application/octet-stream",
      "content-length": body ? body.length : st.size,
      ...(body ? { "content-encoding": enc } : {}),
      ...(COMPRESSIBLE.has(ext) ? { vary: "Accept-Encoding" } : {}),
      ...(isolated ? {
        "cross-origin-opener-policy": "same-origin",
        "cross-origin-embedder-policy": "credentialless",
      } : {}),
      "cache-control": cc,
      ...(etag ? { etag } : {}),
    });
    if (req.method === "HEAD") return res.end();
    if (body) res.end(body);
    else fs.createReadStream(full).pipe(res);
  });
}

const ROM_MD5 = new Map();
function romFile(sys, rel) {
  if (!playableSys(sys)) return null;
  if (!rel || rel.startsWith("/") || rel.split(/[/\\]/).includes("..")) return null;
  let realBase, full;
  try {
    realBase = fs.realpathSync(path.join(ROMS, sys));
    full = path.resolve(realBase, rel);
  } catch { return null; }
  if (full !== realBase && !full.startsWith(realBase + path.sep)) return null;
  return full;
}
// RetroAchievements identifies a cartridge game by an MD5 of the ROM data
// with copier/emulator headers removed and N64 byte order normalised; a
// zipped ROM is hashed from the file inside. Disc systems use a different
// scheme and are not supported here.
const RA_HASH_SYSTEMS = new Set(["nes", "fds", "snes", "satellaview", "sufami", "n64", "gb", "gbc", "gba",
  "genesis", "megadrive", "mastersystem", "gamegear", "sg-1000", "sega32x", "pcengine", "supergrafx",
  "atari2600", "atari7800", "atarilynx", "virtualboy", "ngp", "ngpc", "wonderswan", "wonderswancolor",
  "colecovision", "intellivision", "vectrex", "pokemini", "supervision", "megaduck", "channelf", "odyssey2", "msx", "msx1", "msx2", "nds"]);
function unzipFirstRom(buf) {
  // Central directory: pick the largest file entry (the ROM, not a readme).
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16), best = null;
  for (let n = 0; n < count && off + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) return null;
    const method = buf.readUInt16LE(off + 10), csize = buf.readUInt32LE(off + 20), usize = buf.readUInt32LE(off + 24);
    const nlen = buf.readUInt16LE(off + 28), xlen = buf.readUInt16LE(off + 30), clen = buf.readUInt16LE(off + 32);
    const local = buf.readUInt32LE(off + 42);
    const name = buf.toString("latin1", off + 46, off + 46 + nlen);
    if (!name.endsWith("/") && (!best || usize > best.usize)) best = { method, csize, usize, local, name };
    off += 46 + nlen + xlen + clen;
  }
  if (!best || best.usize > 128 * 1024 * 1024) return null;
  const lo = best.local;
  if (buf.readUInt32LE(lo) !== 0x04034b50) return null;
  const start = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28);
  const data = buf.subarray(start, start + best.csize);
  if (best.method === 0) return data;
  if (best.method === 8) return zlib.inflateRawSync(data);
  return null;
}
function raRomData(sys, buf) {
  if (sys === "nes" && buf.length > 16 && buf.toString("latin1", 0, 4) === "NES\x1a") return buf.subarray(16);
  if (sys === "fds" && buf.length > 16 && buf.toString("latin1", 0, 4) === "FDS\x1a") return buf.subarray(16);
  if (["snes", "satellaview", "sufami"].includes(sys) && buf.length % 8192 === 512) return buf.subarray(512);
  if (["pcengine", "supergrafx"].includes(sys) && buf.length % 131072 === 512) return buf.subarray(512);
  if (sys === "atarilynx" && buf.length > 64 && buf.toString("latin1", 0, 5) === "LYNX\0") return buf.subarray(64);
  if (sys === "atari7800" && buf.length > 128 && buf.toString("latin1", 1, 10) === "ATARI7800") return buf.subarray(128);
  if (sys === "n64" && buf.length >= 4) {
    const out = Buffer.from(buf);
    if (buf[0] === 0x37) { for (let i = 0; i + 1 < out.length; i += 2) { out[i] = buf[i + 1]; out[i + 1] = buf[i]; } return out; }
    if (buf[0] === 0x40) { for (let i = 0; i + 3 < out.length; i += 4) { out[i] = buf[i + 3]; out[i + 1] = buf[i + 2]; out[i + 2] = buf[i + 1]; out[i + 3] = buf[i]; } return out; }
  }
  return buf;
}
function raHash(sys, full) {
  let buf = fs.readFileSync(full);
  if (/\.zip$/i.test(full)) { buf = unzipFirstRom(buf); if (!buf) return null; }
  else if (/\.(7z|rar)$/i.test(full)) return null;
  return crypto.createHash("md5").update(raRomData(sys, buf)).digest("hex");
}
// Native player (app 1.7+): Android cores can't open .7z/.rar (and the app
// would rather not unzip big archives itself). ?list=1 lists an archive's
// files; ?entry=<name> streams one of them. Read-only, ROM folders only.
function romUnpack(req, res, u) {
  const full = romFile(u.searchParams.get("sys") || "", u.searchParams.get("file") || "");
  if (!full || !/\.(zip|7z|rar)$/i.test(full) || !fs.existsSync(full)) { res.writeHead(404, CORS).end("no archive"); return; }
  const entry = u.searchParams.get("entry");
  if (!entry) {
    execFile("7z", ["l", "-slt", "-ba", full], { maxBuffer: 8 << 20, timeout: 30000 }, (err, out) => {
      if (err) { res.writeHead(500, CORS).end("list failed"); return; }
      const files = [];
      for (const block of String(out).split(/\n\s*\n/)) {
        const m = Object.fromEntries(block.split("\n").map((l) => l.split(" = ")).filter((x) => x.length === 2).map(([k, v]) => [k.trim(), v.trim()]));
        if (m.Path && m.Folder !== "+" && !/^D/.test(m.Attributes || "")) files.push({ name: m.Path, size: Number(m.Size) || 0 });
      }
      jsonRes(res, 200, { files });
    });
    return;
  }
  if (entry.startsWith("/") || entry.split(/[/\\]/).includes("..")) { res.writeHead(400, CORS).end("bad entry"); return; }
  const p7 = spawn("7z", ["e", "-so", "-bd", full, entry], { stdio: ["ignore", "pipe", "ignore"] });
  res.writeHead(200, { ...CORS, "content-type": "application/octet-stream", "cache-control": "no-store" });
  p7.stdout.pipe(res);
  p7.on("error", () => res.destroy());
  req.on("close", () => { try { p7.kill(); } catch { /* */ } });
}
function romMd5(req, res, u) {
  const sys = u.searchParams.get("sys") || "";
  const rel = u.searchParams.get("file") || "";
  const full = romFile(sys, rel);
  if (!full) { jsonRes(res, 404, { error: "not found" }); return; }
  let st;
  try { st = fs.statSync(full); } catch { jsonRes(res, 404, { error: "not found" }); return; }
  if (!st.isFile() || st.size > 512 * 1024 * 1024) { jsonRes(res, 413, { error: "too large to hash" }); return; }
  if (u.searchParams.get("ra") === "1") {
    if (!RA_HASH_SYSTEMS.has(sys)) { jsonRes(res, 422, { error: "RetroAchievements hashing for this system is not supported" }); return; }
    if (st.size > 160 * 1024 * 1024) { jsonRes(res, 413, { error: "too large to hash" }); return; }
    const rkey = `ra:${full}:${st.mtimeMs}:${st.size}`;
    let md5 = ROM_MD5.get(rkey);
    if (!md5) {
      try { md5 = raHash(sys, full); } catch { md5 = null; }
      if (!md5) { jsonRes(res, 422, { error: "could not read this ROM for RetroAchievements" }); return; }
      ROM_MD5.set(rkey, md5);
    }
    jsonRes(res, 200, { md5, ra: true }); return;
  }
  const key = `${full}:${st.mtimeMs}:${st.size}`;
  const hit = ROM_MD5.get(key);
  if (hit) { jsonRes(res, 200, { md5: hit }); return; }
  const h = crypto.createHash("md5");
  const rs = fs.createReadStream(full);
  rs.on("data", (c) => h.update(c));
  rs.on("error", () => { if (!res.headersSent) jsonRes(res, 500, { error: "hash failed" }); });
  rs.on("end", () => {
    const md5 = h.digest("hex");
    ROM_MD5.set(key, md5);
    jsonRes(res, 200, { md5 });
  });
}
function serveRom(req, res, sys, rel) {
  if (!playableSys(sys)) { res.writeHead(404, CORS).end("system not playable"); return; }
  if (rel.startsWith("/") || rel.split(/[/\\]/).includes("..")) {
    res.writeHead(400, CORS).end("bad path"); return;
  }
  // realpath the system DIR (many are symlinks into the NTFS drive); the game
  // files themselves may be curated symlinks pointing back out, so don't realpath them.
  let realBase, full;
  try {
    realBase = fs.realpathSync(path.join(ROMS, sys));
    full = path.resolve(realBase, rel);
  } catch { res.writeHead(404, CORS).end("not found"); return; }
  if (full !== realBase && !full.startsWith(realBase + path.sep)) {
    res.writeHead(400, CORS).end("escape"); return;
  }

  let st;
  try { st = fs.statSync(full); } catch { res.writeHead(404, CORS).end("not found"); return; }
  if (!st.isFile()) { res.writeHead(404, CORS).end("not found"); return; }

  const base = {
    ...CORS, "content-type": "application/octet-stream",
    "accept-ranges": "bytes", "cache-control": "public, max-age=86400",
    "access-control-expose-headers": "content-length, content-range, accept-ranges",
  };
  const range = req.headers.range;
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
    const start = m[1] ? +m[1] : 0;
    const end = m[2] ? +m[2] : st.size - 1;
    if (start >= st.size || end >= st.size || start > end) {
      res.writeHead(416, { ...CORS, "content-range": `bytes */${st.size}` }).end(); return;
    }
    res.writeHead(206, { ...base, "content-range": `bytes ${start}-${end}/${st.size}`,
      "content-length": end - start + 1 });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(full, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { ...base, "content-length": st.size });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(full).pipe(res);
  }
}

// ---- game preview videos (ES-DE video snaps) -----------------------------
// The ES-DE .mp4s put their moov atom at the end, which stalls progressive
// <video> playback. On first request we remux (-c copy, ~50ms) to a faststart
// copy in the cache and serve that from then on.
const gvInflight = new Map();
function faststart(src, dst) {
  if (gvInflight.has(dst)) return gvInflight.get(dst);
  const p = new Promise((resolve) => {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    execFile("ffmpeg", ["-y", "-v", "error", "-i", src, "-c", "copy",
      "-movflags", "+faststart", "-f", "mp4", dst + ".tmp"], { timeout: 20000 }, (err) => {
      if (err) { try { fs.unlinkSync(dst + ".tmp"); } catch { /* */ } resolve(src); return; }
      try { fs.renameSync(dst + ".tmp", dst); resolve(dst); }
      catch { resolve(src); }
    });
  }).finally(() => gvInflight.delete(dst));
  gvInflight.set(dst, p);
  return p;
}
async function serveGameVideo(req, res, sys, name) {
  if (/[/\\]/.test(sys) || name.includes("..") || name.includes("/")) {
    res.writeHead(400, CORS).end("bad path"); return;
  }
  const src = path.join(ESDE_MEDIA, sys, "videos", name);
  if (!src.startsWith(path.join(ESDE_MEDIA, sys, "videos") + path.sep)) {
    res.writeHead(400, CORS).end("escape"); return;
  }
  let srcSt;
  try { srcSt = fs.statSync(src); } catch { res.writeHead(404, CORS).end("not found"); return; }
  if (!srcSt.isFile()) { res.writeHead(404, CORS).end("not found"); return; }

  const cached = path.join(GAMEVID_CACHE, sys, name);
  let full = src;
  try {
    const cSt = fs.statSync(cached);
    if (cSt.mtimeMs >= srcSt.mtimeMs) full = cached;
  } catch {
    full = await faststart(src, cached);
  }
  let st;
  try { st = fs.statSync(full); } catch { res.writeHead(404, CORS).end("not found"); return; }
  const ext = path.extname(full).toLowerCase();
  const ct = ext === ".webm" ? "video/webm" : "video/mp4";
  const base = { ...CORS, "content-type": ct, "accept-ranges": "bytes",
    "cache-control": "public, max-age=86400",
    "access-control-expose-headers": "content-length, content-range, accept-ranges" };
  const range = req.headers.range;
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
    const start = m[1] ? +m[1] : 0;
    const end = m[2] ? +m[2] : st.size - 1;
    if (start >= st.size || end >= st.size || start > end) {
      res.writeHead(416, { ...CORS, "content-range": `bytes */${st.size}` }).end(); return;
    }
    res.writeHead(206, { ...base, "content-range": `bytes ${start}-${end}/${st.size}`, "content-length": end - start + 1 });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(full, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { ...base, "content-length": st.size });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(full).pipe(res);
  }
}

// ---- music ----------------------------------------------------------------
const FOLDER_ART = ["cover.jpg", "folder.jpg", "front.jpg", "album.jpg", "cover.png", "folder.png",
  "front.png", "Cover.jpg", "Folder.jpg", "AlbumArtSmall.jpg", "AlbumArt.jpg"];
const IMG_EXT_RE = /\.(jpe?g|png|webp)$/i;

// pull embedded cover art from the first track (ID3v2 APIC / FLAC PICTURE)
function embeddedArt(file) {
  let fd;
  try {
    fd = fs.openSync(file, "r");
    const head = Buffer.alloc(12); fs.readSync(fd, head, 0, 12, 0);
    if (head.slice(0, 3).toString("latin1") === "ID3") {
      const sz = ((head[6] & 0x7f) << 21) | ((head[7] & 0x7f) << 14) | ((head[8] & 0x7f) << 7) | (head[9] & 0x7f);
      const buf = Buffer.alloc(Math.min(sz + 10, 4 << 20)); fs.readSync(fd, buf, 0, buf.length, 0);
      let p = 10;
      while (p + 10 < buf.length) {
        const id = buf.slice(p, p + 4).toString("latin1");
        const fsz = buf.readUInt32BE(p + 4);
        if (!/^[A-Z0-9]{4}$/.test(id) || fsz <= 0 || p + 10 + fsz > buf.length) break;
        if (id === "APIC") {
          let q = p + 10; q++;                                  // text encoding
          while (q < buf.length && buf[q] !== 0) q++; q++;      // MIME (latin1, null-term)
          q++;                                                  // picture type
          while (q < buf.length && buf[q] !== 0) q++; q++;      // description
          return { mime: "image/jpeg", data: buf.slice(q, p + 10 + fsz) };
        }
        p += 10 + fsz;
      }
    } else if (head.slice(0, 4).toString("latin1") === "fLaC") {
      let p = 4;
      const b = Buffer.alloc(4 << 20); fs.readSync(fd, b, 0, b.length, 0);
      while (p + 4 < b.length) {
        const last = b[p] & 0x80, type = b[p] & 0x7f;
        const len = (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3];
        p += 4;
        if (type === 6) {
          let q = p + 4;
          const mlen = b.readUInt32BE(q); q += 4;
          const mime = b.slice(q, q + mlen).toString("latin1"); q += mlen;
          const dlen = b.readUInt32BE(q); q += 4 + dlen;
          q += 16;                                              // w/h/depth/colors
          const ilen = b.readUInt32BE(q); q += 4;
          return { mime, data: b.slice(q, q + ilen) };
        }
        p += len;
        if (last) break;
      }
    }
  } catch { /* */ } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch { /* */ } }
  return null;
}

const artCacheDir = path.join(DATA, "music-art");
try { fs.mkdirSync(artCacheDir, { recursive: true }); } catch { /* */ }

// RV-14 (3.137): the Music index is built from the files' own tags
// (artist / album / year / disc / track), read once with ffprobe in the
// background and cached in DATA/music-tags.json (keyed by path, size, mtime).
// Folders are grouped into real albums under each artist; folders with many
// artists (playlists, YouTube likes) become "mixes". Untagged files fall back
// to folder/file names. The shape stays { albums: [{ name, tracks }] } plus
// artist/album/year/kind/cover, because the player (and the app's SSMusic
// bridge) address tracks by album/track index.
const TAGS_FILE = path.join(DATA, "music-tags.json");
let musicTags = {};
try { musicTags = JSON.parse(fs.readFileSync(TAGS_FILE, "utf8")); } catch { /* first run */ }
let tagScan = null;
const TAG_KEYS = new Set(["artist", "album_artist", "album", "title", "track", "disc", "date"]);
function probeTags(full) {
  return new Promise((resolve) => execFile("ffprobe",
    ["-v", "quiet", "-of", "json", "-show_entries", "format_tags:stream=codec_type", full],
    { timeout: 20000, maxBuffer: 4 << 20 }, (err, out) => {
      const t = {};
      try {
        const j = JSON.parse(out);
        for (const [k, v] of Object.entries(j.format?.tags || {})) {
          const kk = k.toLowerCase();
          if (TAG_KEYS.has(kk)) t[kk] = String(v).slice(0, 300);
        }
        if ((j.streams || []).some((x) => x.codec_type === "video")) t.pic = 1;
      } catch { /* untagged or unreadable */ }
      resolve(t);
    }));
}
function saveMusicTags() {
  try { fs.writeFileSync(TAGS_FILE + ".tmp", JSON.stringify(musicTags)); fs.renameSync(TAGS_FILE + ".tmp", TAGS_FILE); } catch { /* */ }
}
function scanMusicTags(files) {
  if (tagScan) return;
  const todo = files.filter((f) => { const c = musicTags[f.rel]; return !c || c.s !== f.size || c.m !== f.mtime; });
  if (!todo.length) return;
  console.log(`[music] reading tags of ${todo.length} files`);
  let i = 0, n = 0;
  const worker = async () => {
    while (i < todo.length) {
      const f = todo[i++];
      musicTags[f.rel] = { s: f.size, m: f.mtime, t: await probeTags(f.full) };
      if (++n % 250 === 0) { saveMusicTags(); musicCache = null; }
    }
  };
  tagScan = Promise.all([0, 1, 2, 3].map(worker)).then(() => {
    const live = new Set(files.map((f) => f.rel));
    for (const k of Object.keys(musicTags)) if (!live.has(k)) delete musicTags[k];
    saveMusicTags(); musicCache = null;
    console.log(`[music] tags done (${n} read)`);
  }).catch(() => {}).finally(() => { tagScan = null; });
}

const FORMAT_TAG_RE = /\s*[\[({](?:[^\])}]*?\b(?:flac|mp3|320|kbps|cbr|vbr|v0|web|24[- ]?bit|16[- ]?bit|hi-?res|khz|pmedia|vinyl|remaster(?:ed)? by|@\d+|discography|jwb|cdm|\d+\s*albums?|rap|by [a-z0-9]+)\b[^\])}]*)[\])}]/gi;
const DISC_RE = /\s*(?:[\[(]\s*)?\b(?:cd|disc|disk)\s*(\d+)\b(?:\s*[-–:]\s*[^\])]*)?(?:\s*[\])])?/i;
function cleanText(x) {
  return String(x || "").replace(/⭐️|⭐/g, "").replace(FORMAT_TAG_RE, "").replace(/\s*@\s*\d+\b/g, "")
    .replace(/\s+(?:mp3|flac)\b(?:\s+\d+\s*kbps)?\s*$/i, "")
    .replace(/\s+(?:vtwin88cube|jamal the moroccan|\d{2})\s*$/i, "").replace(/\s{2,}/g, " ").replace(/\s+[-–]\s*$/, "").trim();
}
function cleanAlbumName(x) {
  let a = cleanText(x);
  a = a.replace(/\s*[\[(]\s*(?:\d+\s*x?\s*cd|cd\s*\d+|disc\s*\d+|disk\s*\d+|\d+\s*cd's?|2cd|3xcd|japan|compilation)\s*[\])]/gi, "");
  a = a.replace(/\s+(?:cd|disc|disk)\s*\d+\s*$/i, "");
  return a.replace(/\s{2,}/g, " ").trim();
}
const lc = (x) => String(x || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "");
const ARTIST_FIX = { "acdc": "AC/DC", "gamefreak": "Pokémon", "junichimasuda": "Pokémon", "50cents": "50 Cent",
  // the Halo collection's tags name its uploader, not a composer
  "wherethebuffaloroam1968": "Halo" };
function prettyArtist(a, folder) {
  let x = cleanText(a).replace(/\s*[-–]\s*(?:studio\s+)?discography.*$/i, "").trim();
  if (ARTIST_FIX[lc(x)]) return ARTIST_FIX[lc(x)];
  if (x.split(",").length >= 3 || x.split("/").length >= 3) return cleanFolderName(folder); // composer lists
  if (x.length > 3 && x === x.toUpperCase() && /[A-Z]{4}/.test(x)) x = x.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  return x;
}
function cleanFolderName(f) {
  const x = cleanText(f).replace(/\s*[-–]\s*(?:studio\s+)?discography.*$/i, "").replace(/^va\s*[-–]\s*/i, "").trim();
  if (/^pkmn/i.test(x)) return "Pokémon";
  return x.replace(/[-_]+/g, (m) => (x.includes(" ") ? m : " "));
}
function yearOf(x) { const m = String(x || "").match(/\b(19[5-9]\d|20[0-4]\d)\b/); return m ? +m[1] : 0; }
function albumFromDir(dir, artist) {
  let d = cleanText(dir).replace(/\s*[\[(]\s*\d+\s*x?\s*cd\s*[\])]/gi, "");
  d = d.replace(/^[\[(]?(19|20)\d\d[\])]?\s*[-–.]?\s*/, "");
  const ar = lc(artist);
  const parts = d.split(/\s+[-–]\s+/);
  const kept = parts.filter((p, k) => !(k < parts.length - 1 && (lc(p) === ar || /^(19|20)\d\d$/.test(p.trim()))));
  return cleanAlbumName(kept.join(" - ")) || d;
}
function cleanTitle(title, artist, fromFile) {
  let t = String(title || "");
  if (fromFile) t = t.replace(/\.[^.]+$/, "").replace(/^\d{1,3}(?:[-.]\d{1,3})?\s*[-–._]*\s*/, "");
  t = t.replace(/\s*\[[A-Za-z0-9_-]{11}\]\s*$/, "")                     // YouTube id
    .replace(/\s*[\[(](?:official\s*)?(?:music\s*|lyrics?\s*|hd\s*|4k\s*)?(?:video|audio|visualizer|lyric video)[^\])]*[\])]/gi, "")
    .replace(/\s*[\[(](?:hd|hq|4k|explicit|lyrics?|audio|visualizer|official)[\])]/gi, "");
  for (const a of [artist].filter(Boolean)) {
    const re = new RegExp("^(?:" + a.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "\\s*[-–]\\s*)+", "i");
    t = t.replace(re, "");
  }
  return t.replace(/\s{2,}/g, " ").trim() || String(title || "");
}
const num = (x) => { const m = String(x || "").match(/\d+/); return m ? +m[0] : 0; };
const sortName = (x) => x.replace(/^the\s+/i, "").toLowerCase();

let musicCache = null, musicAt = 0;
function buildMusicIndex() {
  const files = [];
  const walk = (d, rel) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name.startsWith(".")) continue;
      const r = rel ? `${rel}/${e.name}` : e.name, full = path.join(d, e.name);
      if (e.isDirectory()) walk(full, r);
      else if (AUDIO_EXT.has(path.extname(e.name).toLowerCase())) {
        try { const st = fs.statSync(full); files.push({ rel: r, full, size: st.size, mtime: Math.round(st.mtimeMs) }); } catch { /* */ }
      }
    }
  };
  walk(MUSIC, "");
  scanMusicTags(files);
  // group by top-level folder ("" = loose files)
  const tops = new Map();
  for (const f of files) {
    const k = f.rel.includes("/") ? f.rel.slice(0, f.rel.indexOf("/")) : "";
    if (!tops.has(k)) tops.set(k, []);
    tops.get(k).push({ ...f, t: musicTags[f.rel]?.t || {} });
  }
  const albums = new Map();           // key -> album
  const addTrack = (key, base, tr) => {
    let a = albums.get(key);
    if (!a) { a = { ...base, tracks: [], _years: {}, _pic: null }; albums.set(key, a); }
    a.tracks.push(tr);
    if (tr._year) a._years[tr._year] = (a._years[tr._year] || 0) + 1;
    if (!a._pic || (tr._pic && !a._picHas)) { a._pic = tr.file; a._picHas = !!tr._pic; }
  };
  for (const [top, list] of tops) {
    const counts = new Map();
    for (const f of list) {
      const aa = f.t.album_artist && !/various|soundtrack/i.test(f.t.album_artist) ? f.t.album_artist : f.t.artist;
      if (aa) { const k = lc(aa); counts.set(k, { n: (counts.get(k)?.n || 0) + 1, name: counts.get(k)?.name || aa }); }
    }
    const ranked = [...counts.values()].sort((x, y) => y.n - x.n);
    const tagged = ranked.reduce((n, x) => n + x.n, 0);
    const isMix = top === "" || (ranked.length >= 6 && (ranked[0]?.n || 0) < tagged * 0.5);
    const folderArtist = cleanFolderName(top);
    const artist = isMix ? "" : prettyArtist(tagged >= list.length * 0.3 && ranked[0] ? ranked[0].name : folderArtist, top);
    for (const f of list) {
      const dirRel = f.rel.includes("/") ? f.rel.slice(0, f.rel.lastIndexOf("/")) : "";
      const segs = dirRel.split("/").filter(Boolean);
      const discM = f.rel.match(/(?:^|\/)(?:cd|disc|disk)\s*(\d+)[^/]*\//i);
      const disc = num(f.t.disc) || (discM ? +discM[1] : 0) || (f.t.album && DISC_RE.test(f.t.album) ? +f.t.album.match(DISC_RE)[1] : 0) || 1;
      // the album's own folder: skip "CD 2"-style disc folders
      const albDir = [...segs].reverse().find((x, k) => !(k === 0 && /^(?:cd|disc|disk)\s*\d+/i.test(x)) && !/^(?:cd|disc|disk)\s*\d+/i.test(x)) || "";
      const trArtist = f.t.artist ? prettyArtist(f.t.artist, top) : "";
      const title = f.t.title ? cleanTitle(f.t.title, isMix ? trArtist : artist, false)
        : cleanTitle(path.basename(f.rel), isMix ? "" : artist, true);
      const tr = { title, file: f.rel, disc, n: num(f.t.track) || num(path.basename(f.rel).match(/^\d+/)?.[0]),
        _year: yearOf(f.t.date) || yearOf(albDir), _pic: f.t.pic };
      if (isMix) {
        // a mix = one folder; its tracks keep their own artist
        let titleOnly = tr.title, art = trArtist;
        // "Artist - Title" in the title wins over the tag (YouTube uploads tag the channel)
        const m = tr.title.match(/^(.+?)\s+[-–]\s+(.+)$/);
        if (m && (!art || top === "YT Music" || lc(m[1]) !== lc(art))) { art = m[1]; titleOnly = m[2]; }
        tr.title = titleOnly; if (art) tr.artist = art;
        const name = top === "" ? "Singles" : (segs.length > 1 ? cleanAlbumName(segs[segs.length - 1]).replace(/^va\s*[-–]\s*/i, "") : folderArtist);
        addTrack("mix:" + dirRel, { kind: "mix", artist: "", album: name.replace(/\s*\((19|20)\d\d\)\s*$/, "") || name }, tr);
      } else {
        const album = (cleanAlbumName(f.t.album || "") || albumFromDir(albDir || top, artist) || folderArtist)
          .replace(new RegExp("^" + artist.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "\\s*[-–]\\s*", "i"), "");
        addTrack("alb:" + lc(artist) + ":" + lc(album), { kind: "album", artist, album }, tr);
      }
    }
  }
  const out = [...albums.values()].map((a) => {
    const year = +Object.entries(a._years).sort((x, y) => y[1] - x[1])[0]?.[0] || 0;
    a.tracks.sort((x, y) => (a.kind === "mix" ? 0 : (x.disc - y.disc) || (x.n - y.n)) || x.file.localeCompare(y.file, undefined, { numeric: true }));
    const discs = new Set(a.tracks.map((t) => t.disc)).size;
    const tracks = a.tracks.map((t) => {
      const o = { title: t.title, file: t.file };
      if (t.artist && lc(t.artist) !== lc(a.artist)) o.artist = t.artist;
      if (discs > 1) o.disc = t.disc;
      return o;
    });
    return { name: a.kind === "mix" ? a.album : `${a.artist} - ${a.album}`, artist: a.artist, album: a.album,
      year: (a.kind === "album" && year) || undefined, kind: a.kind, cover: a._pic, art: true, tracks };
  });
  out.sort((x, y) => (x.kind === "mix") - (y.kind === "mix") || sortName(x.artist).localeCompare(sortName(y.artist))
    || (x.year || 9999) - (y.year || 9999) || x.album.localeCompare(y.album));
  return { albums: out, scanning: !!tagScan };
}
function musicIndex(req, res) {
  if (!musicCache || Date.now() - musicAt > 120000) {
    try { musicCache = JSON.stringify(buildMusicIndex()); } catch (e) { console.log("[music]", e.message); musicCache = JSON.stringify({ albums: [] }); }
    musicAt = Date.now();
  }
  res.writeHead(200, { ...CORS, "content-type": "application/json", "cache-control": "no-cache" }).end(musicCache);
}
// Cover for one album, found from one of its tracks: a cover file in the
// track's folder (or the album folder above a "CD 2" folder), else the art
// embedded in that track. Cached on disk by folder.
function serveMusicCover(req, res, rel) {
  if (rel.startsWith("/") || rel.split(/[/\\]/).includes("..")) { res.writeHead(400, CORS).end("bad"); return; }
  const full = path.join(MUSIC, rel);
  if (!full.startsWith(MUSIC + path.sep)) { res.writeHead(400, CORS).end("bad"); return; }
  const send = (buf, mime) => res.writeHead(200, { ...CORS, "content-type": mime || "image/jpeg",
    "content-length": buf.length, "cache-control": "public, max-age=86400" }).end(req.method === "HEAD" ? undefined : buf);
  const dir = path.dirname(full);
  const dirs = [dir];
  if (/^(?:cd|disc|disk)\s*\d+/i.test(path.basename(dir))) dirs.push(path.dirname(dir));
  for (const d of dirs) {
    try {
      let img = FOLDER_ART.map((c) => path.join(d, c)).find((c) => fs.existsSync(c));
      if (!img) { const any = fs.readdirSync(d).filter((f) => IMG_EXT_RE.test(f) && !/back|cd|disc|inlay|tray|inside/i.test(f)).sort()[0]; if (any) img = path.join(d, any); }
      if (img) { const ext = path.extname(img).toLowerCase(); return send(fs.readFileSync(img), ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg"); }
    } catch { /* */ }
  }
  const cache = path.join(artCacheDir, "c-" + crypto.createHash("sha1").update(rel).digest("hex").slice(0, 20) + ".jpg");
  try { return send(fs.readFileSync(cache)); } catch { /* */ }
  const art = embeddedArt(full);
  if (art && art.data && art.data.length > 200) {
    try { fs.writeFileSync(cache, art.data); } catch { /* */ }
    return send(art.data, art.mime);
  }
  res.writeHead(404, CORS).end("no art");
}

function serveMusicArt(req, res, albumName) {
  if (albumName.includes("..") || albumName.includes("/")) { res.writeHead(400, CORS).end("bad"); return; }
  const dir = path.join(MUSIC, albumName);
  const send = (buf, mime) => res.writeHead(200, { ...CORS, "content-type": mime || "image/jpeg",
    "content-length": buf.length, "cache-control": "public, max-age=86400" })
    .end(req.method === "HEAD" ? undefined : buf);
  // 1: a cover file in the album folder
  try {
    let img = null;
    for (const c of FOLDER_ART) { if (fs.existsSync(path.join(dir, c))) { img = path.join(dir, c); break; } }
    if (!img) {
      const anyImg = fs.readdirSync(dir).find((f) => IMG_EXT_RE.test(f));
      if (anyImg) img = path.join(dir, anyImg);
    }
    if (img) { const ext = path.extname(img).toLowerCase();
      return send(fs.readFileSync(img), ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg"); }
  } catch { /* */ }
  // 2: embedded art from the first track, cached to disk
  const cache = path.join(artCacheDir, encodeURIComponent(albumName) + ".jpg");
  try { return send(fs.readFileSync(cache)); } catch { /* */ }
  try {
    const first = fs.readdirSync(dir).sort().find((f) => AUDIO_EXT.has(path.extname(f).toLowerCase()));
    if (first) {
      const art = embeddedArt(path.join(dir, first));
      if (art && art.data && art.data.length > 200) {
        try { fs.writeFileSync(cache, art.data); } catch { /* */ }
        return send(art.data, art.mime);
      }
    }
  } catch { /* */ }
  res.writeHead(404, CORS).end("no art");
}
function serveMusic(req, res, rel) {
  if (rel.startsWith("/") || rel.split(/[/\\]/).includes("..")) { res.writeHead(400, CORS).end("bad"); return; }
  const full = path.join(MUSIC, rel);
  if (!full.startsWith(MUSIC + path.sep)) { res.writeHead(400, CORS).end("bad"); return; }
  let st;
  try { st = fs.statSync(full); } catch { res.writeHead(404, CORS).end("no"); return; }
  if (!st.isFile() || !AUDIO_EXT.has(path.extname(full).toLowerCase())) { res.writeHead(404, CORS).end("no"); return; }
  const ct = AUDIO_MIME[path.extname(full).toLowerCase()] || "application/octet-stream";
  const range = req.headers.range;
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
    const start = m[1] ? +m[1] : 0, end = m[2] ? +m[2] : st.size - 1;
    if (start >= st.size || start > end) { res.writeHead(416, { ...CORS, "content-range": `bytes */${st.size}` }).end(); return; }
    res.writeHead(206, { ...CORS, "content-type": ct, "accept-ranges": "bytes",
      "content-range": `bytes ${start}-${end}/${st.size}`, "content-length": end - start + 1 });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(full, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { ...CORS, "content-type": ct, "accept-ranges": "bytes", "content-length": st.size });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(full).pipe(res);
  }
}

// ---- cloud save-states (per-account namespaces) ------------------------
// layout: STATES/<ns>/<sys>/<base64url(rompath)>.state
//   ns = user id when signed in, else "_shared" (the pre-accounts pool)
// Consoles only the app's native player runs (site 3.215): ROMs, saves, play
// counts and screenshots work for them like any browser-playable console.
const NATIVE_ONLY = new Set(["zxspectrum", "amstradcpc", "gx4000", "atari800", "atarist", "msx", "msx1", "msx2", "x68000",
  "intellivision", "odyssey2", "videopac", "vectrex", "channelf", "supervision", "megaduck", "pokemini", "tic80",
  "neogeocd", "moto", "cdtv", "megadrivejp", "bbcmicro", "apple2", "arcadia", "ngage",
  "oric", "coco", "vsmile", "crvision", "gmaster", "advision"]);
function playableSys(s) { return PLAYABLE.has(s) || NATIVE_ONLY.has(s); }
const stateSys = (s) => /^[a-z0-9-]+$/i.test(s) && playableSys(s);
const nsFor = (req) => { const u = userByToken(req); return u ? u.id : "_shared"; };
const slotOf = (u0) => (u0.searchParams.get("s") || "auto").replace(/[^a-z0-9_ -]/gi, "").slice(0, 24) || "auto";
// STATES/<ns>/<sys>/<base64url(rompath)>/<slot>.state
const stateDir = (ns, sys, rel) => path.join(STATES, ns, sys, Buffer.from(rel).toString("base64url"));
const stateFile = (ns, sys, rel, slot) => path.join(stateDir(ns, sys, rel), (slot || "auto") + ".state");
const shotFile = (ns, sys, rel, slot) => path.join(stateDir(ns, sys, rel), (slot || "auto") + ".jpg");
// RV-21: label next to each state: when and on which device it was made.
const metaFile = (ns, sys, rel, slot) => path.join(stateDir(ns, sys, rel), (slot || "auto") + ".json");
function deviceLabel(ua) {
  ua = String(ua || "");
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Windows/.test(ua) ? "Windows"
    : /Mac OS X/.test(ua) ? "Mac" : /CrOS/.test(ua) ? "Chromebook" : /Linux/.test(ua) ? "Linux" : "";
  if (/ShadowSwordsApp|RetroVerseApp/.test(ua)) return `RetroVerse app${os ? ` (${os})` : ""}`;
  const br = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return os ? `${br} on ${os}` : br;
}
// The "_shared" pool holds what was saved before accounts (the owner's) and
// by guests. Only guests and the owner may fall back to it: a friend's
// account never resumes someone else's state (RV-20/21).
const sharedOk = (req) => { const u = userByToken(req); return !u || u.id === ownerAccountId(); };
const SHOT_MAX = 512 * 1024;
// RV-05: backups of a game's own save (EmulatorJS battery/memory-card file),
// kept apart from save states: STATES/<ns>/<sys>/<b64>/game-<ms>.srm, newest 5.
const SRM_MAX = 16 * 1024 * 1024, SRM_KEEP = 5;
const srmVersions = (ns, sys, rel) => {
  let names = [];
  try { names = fs.readdirSync(stateDir(ns, sys, rel)); } catch { return []; }
  return names.map((f) => f.match(/^game-(\d+)\.srm$/)).filter(Boolean)
    .map((m) => { const full = path.join(stateDir(ns, sys, rel), m[0]); return { v: Number(m[1]), size: fs.statSync(full).size, full }; })
    .sort((a, b) => b.v - a.v);
};
function srmList(req, res) {
  const ns = nsFor(req), out = [];
  const base = path.join(STATES, ns);
  let sysDirs = [];
  try { sysDirs = fs.readdirSync(base); } catch { /* none yet */ }
  for (const sys of sysDirs) {
    let games = [];
    try { games = fs.readdirSync(path.join(base, sys)); } catch { continue; }
    for (const b64 of games) {
      let rel;
      try { rel = Buffer.from(b64, "base64url").toString("utf8"); } catch { continue; }
      const versions = srmVersions(ns, sys, rel).map(({ v, size }) => ({ v, size }));
      if (versions.length) out.push({ sys, file: rel, versions });
    }
  }
  jsonRes(res, 200, out);
}
function srmGet(req, res, sys, rel, u0) {
  const want = Number(u0.searchParams.get("v")) || 0;
  const list = srmVersions(nsFor(req), sys, rel);
  const hit = want ? list.find((x) => x.v === want) : list[0];
  if (!hit) { res.writeHead(404, CORS).end("no backup"); return; }
  res.writeHead(200, { ...CORS, "content-type": "application/octet-stream", "content-length": hit.size,
    "cache-control": "no-store", "x-srm-version": String(hit.v) });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(hit.full).pipe(res);
}
function srmPut(req, res, sys, rel) {
  const ns = nsFor(req);
  const chunks = []; let n = 0;
  req.on("data", (c) => {
    n += c.length;
    if (n > SRM_MAX) { req.destroy(); res.writeHead(413, CORS).end("too big"); return; }
    chunks.push(c);
  });
  req.on("end", () => {
    if (res.writableEnded) return;
    const buf = Buffer.concat(chunks);
    if (!buf.length) { jsonRes(res, 400, { error: "empty save" }); return; }
    try {
      const list = srmVersions(ns, sys, rel);
      // Unchanged since the newest backup: nothing new to keep.
      if (list[0] && list[0].size === buf.length && fs.readFileSync(list[0].full).equals(buf)) {
        jsonRes(res, 200, { ok: true, v: list[0].v, same: true }); return;
      }
      fs.mkdirSync(stateDir(ns, sys, rel), { recursive: true });
      // A device sends the newest version it has seen (x-srm-base). If another
      // device saved since, this copy is kept as a backup just below the
      // newest instead of burying it (e.g. a game left running in a
      // background tab uploading its old save when the page closes).
      const base = Number(req.headers["x-srm-base"]) || 0;
      if (base && list[0] && list[0].v > base) {
        let v = list[0].v - 1;
        while (list.some((x) => x.v === v)) v--;
        fs.writeFileSync(path.join(stateDir(ns, sys, rel), `game-${v}.srm`), buf);
        for (const old of srmVersions(ns, sys, rel).slice(SRM_KEEP)) { try { fs.unlinkSync(old.full); } catch { /* */ } }
        jsonRes(res, 200, { ok: true, v, behind: true, newest: list[0].v }); return;
      }
      const v = Math.max(Date.now(), (list[0]?.v || 0) + 1);
      fs.writeFileSync(path.join(stateDir(ns, sys, rel), `game-${v}.srm`), buf);
      for (const old of list.slice(SRM_KEEP - 1)) { try { fs.unlinkSync(old.full); } catch { /* */ } }
      jsonRes(res, 200, { ok: true, v });
    } catch { res.writeHead(500, CORS).end("write failed"); }
  });
}

// migrations: legacy STATES/<sys>/ -> _shared/<sys>/ ; then <b64>.state file -> <b64>/auto.state
(function migrateStates() {
  try {
    for (const e of fs.readdirSync(STATES)) {
      if (!stateSys(e)) continue;
      const to = path.join(STATES, "_shared", e);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.renameSync(path.join(STATES, e), to);
      console.log("migrated legacy save-states:", e, "-> _shared/");
    }
  } catch { /* */ }
  try {
    for (const ns of fs.readdirSync(STATES)) {
      const nsd = path.join(STATES, ns);
      if (!fs.statSync(nsd).isDirectory()) continue;
      for (const sys of fs.readdirSync(nsd)) {
        const sd = path.join(nsd, sys);
        if (!fs.statSync(sd).isDirectory()) continue;
        for (const f of fs.readdirSync(sd)) {
          if (!f.endsWith(".state") || !fs.statSync(path.join(sd, f)).isFile()) continue;
          const b64 = f.slice(0, -6), gd = path.join(sd, b64);
          fs.mkdirSync(gd, { recursive: true });
          fs.renameSync(path.join(sd, f), path.join(gd, "auto.state"));
        }
      }
    }
  } catch { /* */ }
})();

function nsList(ns, shared) {
  const out = [];
  const scan = (base, isShared) => {
    let sysDirs = [];
    try { sysDirs = fs.readdirSync(base); } catch { return; }
    for (const sys of sysDirs) {
      const sd = path.join(base, sys);
      try { if (!fs.statSync(sd).isDirectory()) continue; } catch { continue; }
      for (const b64 of fs.readdirSync(sd)) {
        const gd = path.join(sd, b64);
        let rel;
        try { if (!fs.statSync(gd).isDirectory()) continue; rel = Buffer.from(b64, "base64url").toString("utf8"); } catch { continue; }
        const slots = [];
        for (const sf of fs.readdirSync(gd)) {
          if (!sf.endsWith(".state")) continue;
          const st = fs.statSync(path.join(gd, sf));
          const slot = sf.slice(0, -6);
          const hasShot = fs.existsSync(path.join(gd, slot + ".jpg"));
          slots.push({ slot, size: st.size, mtime: st.mtimeMs, shot: hasShot || undefined });
        }
        if (!slots.length) continue;
        slots.sort((a, b) => b.mtime - a.mtime);
        out.push({ sys, file: rel, name: rel.split("/").pop().replace(/\.[^.]+$/, ""),
          slots, size: slots[0].size, mtime: slots[0].mtime, shared: isShared || undefined });
      }
    }
  };
  scan(path.join(STATES, ns), false);
  if (shared && ns !== "_shared") scan(path.join(STATES, "_shared"), true);
  return out;
}
function statesList(req, res) {
  const ns = nsFor(req);
  res.writeHead(200, { ...CORS, "content-type": "application/json", "cache-control": "no-store" })
    .end(JSON.stringify(nsList(ns, sharedOk(req))));
}

function stateGet(req, res, sys, rel, u0) {
  if (!stateSys(sys) || rel.split(/[/\\]/).includes("..")) { res.writeHead(400, CORS).end("bad"); return; }
  const ns = nsFor(req), slot = slotOf(u0);
  const wantShot = u0.searchParams.get("shot");
  const pick = (nspace) => wantShot ? shotFile(nspace, sys, rel, slot) : stateFile(nspace, sys, rel, slot);
  let full = pick(ns), st, usedNs = ns;
  try { st = fs.statSync(full); }
  catch {
    if (ns !== "_shared" && sharedOk(req)) { full = pick("_shared"); usedNs = "_shared"; try { st = fs.statSync(full); } catch { /* */ } }
    if (!st) { res.writeHead(404, CORS).end("no save"); return; }
  }
  if (u0.searchParams.get("meta")) {
    let m = {};
    try { m = JSON.parse(fs.readFileSync(metaFile(usedNs, sys, rel, slot), "utf8")); } catch { /* older state: no label */ }
    jsonRes(res, 200, { at: m.at || st.mtimeMs, device: m.device || null, size: st.size,
      shot: fs.existsSync(shotFile(usedNs, sys, rel, slot)) && fs.statSync(shotFile(usedNs, sys, rel, slot)).mtimeMs >= st.mtimeMs - 60000 });
    return;
  }
  res.writeHead(200, { ...CORS, "content-type": wantShot ? "image/jpeg" : "application/octet-stream",
    "content-length": st.size, "cache-control": "no-store" });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(full).pipe(res);
}

function statePut(req, res, sys, rel, u0) {
  if (!stateSys(sys) || rel.split(/[/\\]/).includes("..")) { res.writeHead(400, CORS).end("bad"); return; }
  const isShot = u0.searchParams.get("shot");
  const full = isShot ? shotFile(nsFor(req), sys, rel, slotOf(u0)) : stateFile(nsFor(req), sys, rel, slotOf(u0));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const max = isShot ? SHOT_MAX : STATE_MAX;
  const chunks = []; let n = 0;
  req.on("data", (c) => {
    n += c.length;
    if (n > max) { req.destroy(); res.writeHead(413, CORS).end("too big"); return; }
    chunks.push(c);
  });
  req.on("end", () => {
    if (res.writableEnded) return;
    try {
      fs.writeFileSync(full, Buffer.concat(chunks));
      if (!isShot) fs.writeFileSync(metaFile(nsFor(req), sys, rel, slotOf(u0)), JSON.stringify({ at: Date.now(), device: deviceLabel(req.headers["user-agent"]) }));
      res.writeHead(200, { ...CORS, "content-type": "application/json" }).end('{"ok":true}');
    }
    catch (e) { res.writeHead(500, CORS).end("write failed"); }
  });
}

function stateDelete(req, res, sys, rel, u0) {
  if (!stateSys(sys) || rel.split(/[/\\]/).includes("..")) { res.writeHead(400, CORS).end("bad"); return; }
  if (userByToken(req)?.kid) { jsonRes(res, 403, { error: "Ask a grown-up to delete saves." }); return; }
  const ns = nsFor(req), slot = slotOf(u0);
  try { fs.unlinkSync(stateFile(ns, sys, rel, slot)); } catch { /* already gone */ }
  try { fs.unlinkSync(shotFile(ns, sys, rel, slot)); } catch { /* */ }
  try { fs.unlinkSync(metaFile(ns, sys, rel, slot)); } catch { /* */ }
  try { fs.rmdirSync(stateDir(ns, sys, rel)); } catch { /* not empty */ }
  res.writeHead(200, { ...CORS, "content-type": "application/json" }).end('{"ok":true}');
}

// ---- watch party: last JPEG frame per room, tailnet spectators poll it ----
const WATCH = new Map();   // id -> { sys, file, name, host, at, frame, ctype }
const WATCH_MAX = 400 * 1024;
function pruneWatch() {
  // A host in quiet watch mode does not upload frames, so allow a longer gap;
  // viewers and the host's presence ping keep `at` fresh.
  const cut = now() - 30 * 60 * 1000;
  for (const [id, w] of WATCH) if (w.at < cut) WATCH.delete(id);
}
setInterval(pruneWatch, 8000).unref?.();
function watchMeta(id, w) {
  return { id, sys: w.sys, file: w.file, name: w.name, host: w.host, at: w.at, live: !!w.frame, room: w.room || null, party: w.party || null };
}

// ---- WebRTC netplay signalling (game traffic is peer-to-peer) ----
const NP_SIG = new Map(); // id -> { host, sys, file, name, n, msgs, at }
// Party calls — multi-peer rooms that outlive any one client (so an Android
// foreground service can keep a call alive while the app is closed).
const PARTY = new Map(); // id -> { id, name, owner, n, msgs, members:Map, at }
// Lounge chat — a single shared room, in memory. Recent messages only.
const CHAT = [];          // { id, who, text, at, uid }
const CHAT_MAX = 200;
const LIVE_FILE = path.join(DATA, "live.json");
let liveDirty = false;
function markLive() { liveDirty = true; }
function saveLive() {
  if (!liveDirty) return;
  liveDirty = false;
  try {
    const rooms = [...NP_SIG.values()].map((r) => ({ ...r, msgs: (r.msgs || []).slice(-40) }));
    const parties = [...PARTY.values()].map((p) => ({
      id: p.id, name: p.name, owner: p.owner, n: p.n, at: p.at,
      msgs: (p.msgs || []).slice(-40),
      members: [...(p.members?.values?.() || [])],
      turns: p.turns || [],
    }));
    fs.writeFileSync(LIVE_FILE, JSON.stringify({ rooms, parties, chat: CHAT.slice(-CHAT_MAX) }));
  } catch (e) { console.warn("live state:", e.message); }
}
function loadLive() {
  let d;
  try { d = JSON.parse(fs.readFileSync(LIVE_FILE, "utf8")); } catch { return; }
  const cut = Date.now() - 30 * 60 * 1000;
  for (const r of d.rooms || []) {
    if (!r?.id || (r.at || 0) < cut) continue;
    r.guests ||= []; r.msgs ||= [];
    NP_SIG.set(r.id, r);
  }
  for (const p of d.parties || []) {
    if (!p?.id || (p.at || 0) < cut) continue;
    const members = new Map();
    for (const m of p.members || []) if (m?.cid) members.set(m.cid, m);
    PARTY.set(p.id, { id: p.id, name: p.name, owner: p.owner, n: p.n || 0, msgs: p.msgs || [], members, turns: p.turns || [], at: p.at });
  }
  if (Array.isArray(d.chat)) CHAT.push(...d.chat.slice(-CHAT_MAX));
}
loadLive();
setInterval(saveLive, 2000).unref?.();
function pruneNp() {
  const cut = now() - 30 * 60 * 1000;
  for (const [id, r] of NP_SIG) if (r.at < cut) { NP_SIG.delete(id); markLive(); }
}
setInterval(pruneNp, 60000).unref?.();
function pruneParties() {
  // 3 minutes, not 45s. A backgrounded Android WebView throttles the 10s
  // heartbeat well past 45s; dropping the member then made every peer hang
  // up, and a later ping could not put them back.
  const memberCut = now() - 3 * 60 * 1000;
  const partyCut = now() - 30 * 60 * 1000;  // empty and idle -> forget the room
  for (const [id, p] of PARTY) {
    for (const [cid, m] of p.members) if (m.at < memberCut) { void partyDropFromStream(p, cid).catch(() => {}); p.members.delete(cid); markLive(); }
    if (!p.members.size && p.at < partyCut) { PARTY.delete(id); markLive(); }
  }
}
setInterval(pruneParties, 15000).unref?.();

// ---- auth endpoints ---------------------------------------------------
const NAME_RE = /^[a-z0-9_.-]{2,24}$/i;
async function authRegister(req, res) {
  if (cfg().registration === "closed" && Object.keys(accts().users).length) {
    return jsonRes(res, 403, { error: "registration is closed" });
  }
  let b = {};
  try { b = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { return jsonRes(res, 400, { error: "bad request" }); }
  const name = String(b.username || "").trim();
  const pw = String(b.password || "");
  if (!NAME_RE.test(name)) return jsonRes(res, 400, { error: "username must be 2–24 letters / digits / . _ -" });
  if (pw.length < 4) return jsonRes(res, 400, { error: "password must be at least 4 characters" });
  const A = accts();
  if (A.users[name.toLowerCase()]) return jsonRes(res, 409, { error: "that username is taken" });
  const salt = crypto.randomBytes(16).toString("hex");
  const u = { id: "u_" + crypto.randomBytes(8).toString("hex"), name, display: name,
    avatar: (b.avatar || "🎮"), pwHash: hashPw(pw, salt), salt, created: Date.now(), settings: {} };
  A.users[name.toLowerCase()] = u; saveAccts();
  jsonRes(res, 200, { token: mkToken(u.id), user: pubUser(u) });
}
async function authLogin(req, res) {
  let b = {};
  try { b = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { return jsonRes(res, 400, { error: "bad request" }); }
  const u = accts().users[String(b.username || "").trim().toLowerCase()];
  const ok = u && crypto.timingSafeEqual(Buffer.from(hashPw(String(b.password || ""), u.salt)), Buffer.from(u.pwHash));
  if (!ok) return jsonRes(res, 401, { error: "wrong username or password" });
  jsonRes(res, 200, { token: mkToken(u.id), user: pubUser(u) });
}
function authMe(req, res) {
  const u = userByToken(req);
  if (!u) return jsonRes(res, 401, { error: "not signed in" });
  jsonRes(res, 200, { user: pubUser(u) });
}
async function authUpdate(req, res) {
  const u = userByToken(req);
  if (!u) return jsonRes(res, 401, { error: "not signed in" });
  let b = {};
  try { b = JSON.parse((await readBody(req, 8192)).toString() || "{}"); } catch { return jsonRes(res, 400, { error: "bad request" }); }
  if (typeof b.display === "string") u.display = b.display.trim().slice(0, 40) || u.name;
  if (typeof b.avatar === "string") u.avatar = [...b.avatar].slice(0, 2).join("") || u.avatar;
  if (b.settings && typeof b.settings === "object") u.settings = { ...u.settings, ...b.settings };
  if (b.newPassword) {
    const cur = accts().users[u.name.toLowerCase()];
    const ok = crypto.timingSafeEqual(Buffer.from(hashPw(String(b.password || ""), cur.salt)), Buffer.from(cur.pwHash));
    if (!ok) return jsonRes(res, 403, { error: "current password is wrong" });
    if (String(b.newPassword).length < 4) return jsonRes(res, 400, { error: "new password too short" });
    u.salt = crypto.randomBytes(16).toString("hex");
    u.pwHash = hashPw(String(b.newPassword), u.salt);
  }
  saveAccts();
  jsonRes(res, 200, { user: pubUser(u), ...(b.newPassword ? { token: mkToken(u.id) } : {}) });
}

// ---- disk cache housekeeping (LRU by mtime, run hourly) ---------------
function pruneCache(dir, capBytes) {
  try {
    const files = [];
    const walk = (p) => { for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const f = path.join(p, e.name);
      if (e.isDirectory()) walk(f);
      else { const st = fs.statSync(f); files.push({ f, size: st.size, mtime: st.mtimeMs }); }
    } };
    walk(dir);
    let total = files.reduce((n, x) => n + x.size, 0);
    if (total <= capBytes) return;
    files.sort((a, b) => a.mtime - b.mtime);
    for (const x of files) {
      if (total <= capBytes) break;
      try { fs.unlinkSync(x.f); total -= x.size; } catch { /* */ }
    }
    console.log(`pruned ${path.basename(dir)} to ${(total / 1048576) | 0} MB`);
  } catch { /* */ }
}
setInterval(() => {
  pruneCache(EJS_CACHE, 300 * 1048576);      // 300 MB of emulator files
  pruneCache(path.join(DATA, "thumb-cache"), 800 * 1048576);
  pruneCache(path.join(DATA, "music-art"), 200 * 1048576);
  pruneCache(GAMEVID_CACHE, 600 * 1048576);  // faststart preview clips
}, 3600_000).unref?.();

// ---- read a (small) request body ----------------------------------------
function readBody(req, cap = 1 << 20) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on("data", (c) => { n += c.length; if (n > cap) { req.destroy(); reject(new Error("too big")); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
const jsonRes = (res, code, obj) =>
  res.writeHead(code, { ...CORS, "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(obj));

// ---- self-hosted EmulatorJS (transparent caching proxy of the CDN) -------
const EJS_CDN = "https://cdn.emulatorjs.org/stable/data/";
async function serveEjs(req, res, rel) {
  if (rel.includes("..") || rel.startsWith("/")) { res.writeHead(400, CORS).end("bad"); return; }
  const disk = path.join(EJS_CACHE, rel);
  const ext = path.extname(rel).toLowerCase();
  const ct = MIME[ext] || (ext === ".data" || ext === ".wasm" ? "application/octet-stream"
    : ext === ".mem" ? "application/octet-stream" : "application/octet-stream");
  const send = (buf) => {
    res.writeHead(200, { ...CORS, "content-type": ct, "content-length": buf.length,
      "cache-control": "public, max-age=604800" });
    res.end(req.method === "HEAD" ? undefined : buf);
  };
  try { return send(fs.readFileSync(disk)); } catch { /* miss -> fetch */ }
  try {
    const r = await fetch(EJS_CDN + rel, { redirect: "follow" });
    if (!r.ok) { res.writeHead(r.status, CORS).end("upstream " + r.status); return; }
    const buf = Buffer.from(await r.arrayBuffer());
    try { fs.mkdirSync(path.dirname(disk), { recursive: true }); fs.writeFileSync(disk, buf); } catch { /* rw */ }
    send(buf);
  } catch (e) { res.writeHead(502, CORS).end("ejs proxy: " + e.message); }
}

// ---- libretro-thumbnails proxy ----------------------------------------
// Best-effort: serve from the disk cache if we have it, otherwise 302 the
// browser straight to raw.githubusercontent.com (never make the user wait on
// our fetch) and warm the cache in the background at low concurrency.
const THUMBS = path.join(DATA, "thumb-cache");
try { fs.mkdirSync(THUMBS, { recursive: true }); } catch { /* */ }
const thumbDisk = (rel) => path.join(THUMBS, rel.replace(/[^A-Za-z0-9._/%() -]/g, "_"));
let warmActive = 0; const warmSeen = new Set();
async function warmThumb(rel) {
  if (warmActive >= 3 || warmSeen.has(rel)) return;
  warmSeen.add(rel); warmActive++;
  try {
    const r = await fetch("https://raw.githubusercontent.com/libretro-thumbnails/" + rel,
      { signal: AbortSignal.timeout(20000) });
    if (r.ok) {
      const buf = Buffer.from(await r.arrayBuffer());
      const disk = thumbDisk(rel);
      fs.mkdirSync(path.dirname(disk), { recursive: true });
      fs.writeFileSync(disk, buf);
    } else if (r.status !== 429) { warmSeen.add(rel); }  // permanent miss
  } catch { warmSeen.delete(rel); }                       // transient — allow a retry later
  finally { warmActive--; }
}
function serveThumb(req, res, rel) {
  if (rel.includes("..") || !rel.endsWith(".png")) { res.writeHead(400, CORS).end("bad"); return; }
  const disk = thumbDisk(rel);
  try {
    const buf = fs.readFileSync(disk);
    res.writeHead(200, { ...CORS, "content-type": "image/png", "content-length": buf.length,
      "cache-control": "public, max-age=2592000" }).end(req.method === "HEAD" ? undefined : buf);
    return;
  } catch { /* miss */ }
  warmThumb(rel);
  res.writeHead(302, { ...CORS, location: "https://raw.githubusercontent.com/libretro-thumbnails/" + rel,
    "cache-control": "no-store" }).end();
}

// ---- IPTV catalog proxy ------------------------------------------------
// The client used to fetch iptv-org's playlist directly, cross-origin, from
// the viewer's own browser. That depends on the *viewer's* network reaching
// iptv-org.github.io — some DNS/ad-block setups blocklist IPTV-aggregator
// domains, and a failure there showed as "Live TV loads no channels" with
// no visible error (reported 2026-09-16). Proxying through our own origin
// removes that dependency, same disk-cache pattern as serveEjs above, except
// time-based (the playlist legitimately changes) rather than miss-based.
const IPTV_SRC = "https://iptv-org.github.io/iptv/index.m3u";
const IPTV_CACHE = path.join(DATA, "iptv-index.m3u");
const IPTV_TTL = 30 * 60 * 1000; // upstream sends its own max-age=600; we don't need to hammer it that often

// ---- dead-link filtering -------------------------------------------------
// Public IPTV links rot constantly. A background sweep HEAD/range-checks
// every URL currently in the cached playlist (low concurrency, generous
// timeout, results persisted so a restart doesn't lose recent work) and
// serveIptv drops only entries a completed check found dead — anything not
// yet swept passes through untouched, so a slow first pass never hides a
// channel that just hasn't been reached yet.
const IPTV_HEALTH_FILE = path.join(DATA, "iptv-health.json");
const IPTV_SWEEP_EVERY = 24 * 60 * 60 * 1000;   // link rot is slow; one full pass/day is plenty
const IPTV_RECHECK_AGE = 20 * 60 * 60 * 1000;   // don't re-check a URL within a sweep more than ~once/20h
let iptvHealth = {};
try { iptvHealth = JSON.parse(fs.readFileSync(IPTV_HEALTH_FILE, "utf8")); } catch { iptvHealth = {}; }
let iptvHealthDirty = false;
function saveIptvHealth() {
  if (!iptvHealthDirty) return;
  try { fs.writeFileSync(IPTV_HEALTH_FILE, JSON.stringify(iptvHealth)); iptvHealthDirty = false; } catch { /* rw */ }
}
function iptvUrls(text) {
  const out = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (/^https?:\/\//i.test(line)) out.push(line);
  }
  return [...new Set(out)];
}
async function checkIptvUrl(url) {
  try {
    let r = await fetch(url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(7000) });
    if (r.status === 405 || r.status === 501) {
      // Some IPTV origins reject HEAD outright — retry with a tiny ranged GET.
      r = await fetch(url, { method: "GET", redirect: "follow", headers: { range: "bytes=0-2047" },
        signal: AbortSignal.timeout(7000) });
    }
    return r.ok || r.status === 206;
  } catch { return false; }
}
let iptvSweeping = false;
async function sweepIptvHealth() {
  if (iptvSweeping) return;
  iptvSweeping = true;
  try {
    let text = "";
    try { text = fs.readFileSync(IPTV_CACHE, "utf8"); } catch { return; }
    const urls = iptvUrls(text);
    const now = Date.now();
    const todo = urls.filter((u) => !iptvHealth[u] || (now - iptvHealth[u].t) > IPTV_RECHECK_AGE);
    console.log(`iptv health sweep: ${todo.length}/${urls.length} channels to check`);
    let idx = 0, checked = 0, dead = 0;
    const worker = async () => {
      while (idx < todo.length) {
        const url = todo[idx++];
        const ok = await checkIptvUrl(url);
        iptvHealth[url] = { ok, t: Date.now() };
        iptvHealthDirty = true;
        checked++; if (!ok) dead++;
        if (checked % 200 === 0) saveIptvHealth();
      }
    };
    await Promise.all(Array.from({ length: 20 }, worker));
    saveIptvHealth();
    console.log(`iptv health sweep done: ${checked} checked, ${dead} dead`);
  } catch (e) { console.warn("iptv health sweep failed:", e.message); }
  finally { iptvSweeping = false; }
}
// First pass a few minutes after boot (let the playlist cache populate),
// then daily. Runs entirely in the background — never blocks a request.
setTimeout(() => { sweepIptvHealth().catch(() => {}); }, 3 * 60 * 1000);
setInterval(() => { sweepIptvHealth().catch(() => {}); }, IPTV_SWEEP_EVERY);

function filterDeadIptvEntries(text) {
  const out = [];
  let pending = null; // lines belonging to the entry currently being read (EXTINF + any #EXTVLCOPT etc.)
  for (const raw of text.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (trimmed.startsWith("#EXTINF")) { pending = [raw]; continue; }
    if (pending) {
      if (/^https?:\/\//i.test(trimmed)) {
        pending.push(raw);
        const h = iptvHealth[trimmed];
        if (!(h && h.ok === false)) out.push(...pending);
        pending = null;
      } else {
        pending.push(raw); // e.g. #EXTVLCOPT between EXTINF and the URL
      }
      continue;
    }
    out.push(raw);
  }
  return out.join("\n");
}

async function serveIptv(req, res) {
  let fresh = false;
  try { fresh = (Date.now() - fs.statSync(IPTV_CACHE).mtimeMs) < IPTV_TTL; } catch { /* no cache yet */ }
  if (!fresh) {
    try {
      const r = await fetch(IPTV_SRC, { signal: AbortSignal.timeout(15000) });
      if (r.ok) {
        const buf = Buffer.from(await r.arrayBuffer());
        try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(IPTV_CACHE, buf); } catch { /* rw */ }
      }
    } catch { /* upstream unreachable this round — fall through to whatever's cached */ }
  }
  try {
    const raw = fs.readFileSync(IPTV_CACHE, "utf8");
    const buf = Buffer.from(filterDeadIptvEntries(raw), "utf8");
    res.writeHead(200, { ...CORS, "content-type": "audio/x-mpegurl", "content-length": buf.length,
      "cache-control": "public, max-age=1800" }).end(req.method === "HEAD" ? undefined : buf);
  } catch { res.writeHead(502, CORS).end("iptv catalog unavailable — no cache and upstream unreachable"); }
}

// ---- in-app TV relay ---------------------------------------------------------
// About a fifth of the channels are plain http (blocked on this https page)
// and many https ones send no CORS headers, so RetroVerse's own player could
// not play them and the app handed channels to VLC. /iptv/play relays a
// channel so it plays inside RetroVerse. It is not an open proxy: it serves
// only URLs in the cached catalog, plus the playlist/segment/key URLs those
// playlists list (rewritten to point back here).
let iptvAllowed = { mtime: 0, set: new Set() };
const iptvEmitted = new Map(); // url -> expiry
function iptvUrlAllowed(url) {
  try {
    const m = fs.statSync(IPTV_CACHE).mtimeMs;
    if (m !== iptvAllowed.mtime) iptvAllowed = { mtime: m, set: new Set(iptvUrls(fs.readFileSync(IPTV_CACHE, "utf8"))) };
  } catch { /* no catalog yet */ }
  if (iptvAllowed.set.has(url)) return true;
  const exp = iptvEmitted.get(url);
  return !!exp && exp > Date.now();
}
function iptvEmit(url) {
  if (iptvEmitted.size > 50000) { const t = Date.now(); for (const [k, v] of iptvEmitted) if (v < t) iptvEmitted.delete(k); if (iptvEmitted.size > 50000) iptvEmitted.clear(); }
  iptvEmitted.set(url, Date.now() + 6 * 60 * 60 * 1000);
  return "/iptv/play?u=" + encodeURIComponent(url);
}
function iptvRewritePlaylist(text, baseUrl) {
  const abs = (ref) => { try { const u = new URL(ref, baseUrl); return /^https?:$/.test(u.protocol) ? u.toString() : null; } catch { return null; } };
  return text.split(/\r?\n/).map((line) => {
    const t = line.trim();
    if (!t) return line;
    if (t.startsWith("#")) return line.replace(/URI="([^"]+)"/g, (all, ref) => { const a = abs(ref); return a ? `URI="${iptvEmit(a)}"` : all; });
    const a = abs(t);
    return a ? iptvEmit(a) : line;
  }).join("\n");
}
async function serveIptvPlay(req, res, u0) {
  const url = String(u0.searchParams.get("u") || "");
  if (!/^https?:\/\//i.test(url) || !iptvUrlAllowed(url)) { res.writeHead(403, CORS).end("not a catalog channel"); return; }
  const host = (() => { try { return new URL(url).hostname; } catch { return ""; } })();
  if (!host || host === "localhost" || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|0\.|\[)/.test(host)) { res.writeHead(403, CORS).end("blocked host"); return; }
  const ac = new AbortController();
  res.on("close", () => ac.abort());
  const timer = setTimeout(() => ac.abort(), 15000);
  try {
    const headers = { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) RetroVerse TV" };
    if (req.headers.range) headers.range = req.headers.range;
    const r = await fetch(url, { headers, redirect: "follow", signal: ac.signal });
    clearTimeout(timer);
    const type = r.headers.get("content-type") || "";
    const isList = /mpegurl/i.test(type) || /\.m3u8?(\?|$)/i.test(new URL(r.url).pathname + new URL(r.url).search);
    if (isList && r.ok) {
      const text = await r.text();
      if (text.trimStart().startsWith("#EXTM3U")) {
        const out = Buffer.from(iptvRewritePlaylist(text, r.url), "utf8");
        res.writeHead(200, { ...CORS, "content-type": "application/vnd.apple.mpegurl", "content-length": out.length, "cache-control": "no-store" }).end(out);
        return;
      }
      res.writeHead(502, CORS).end("not a playlist"); return;
    }
    const out = { ...CORS, "content-type": type || "application/octet-stream", "cache-control": "no-store" };
    for (const h of ["content-length", "content-range", "accept-ranges"]) if (r.headers.get(h)) out[h] = r.headers.get(h);
    res.writeHead(r.status, out);
    if (!r.body || req.method === "HEAD") { res.end(); return; }
    Readable.fromWeb(r.body).on("error", () => res.destroy()).pipe(res);
  } catch { clearTimeout(timer); if (!res.headersSent) res.writeHead(502, CORS).end("channel unreachable"); else res.destroy(); }
}

// ---- streamed consoles (real emulator + GPU, via Selkies) ----------------
// Systems too heavy for EJS/WASM (PS2 today; the same Dockerfile shape works
// for GameCube/Xbox/WiiU/Switch — see server/selkies-ps2/README.md) run as a
// real emulator in a GPU-accelerated container and stream to the browser
// over WebRTC. This is NOT EJS — no core, no save-state API, no netplay
// datachannel. `launchStreamGame` just tells the container's single running
// emulator instance which game to boot; the browser is handed the
// tailscale-serve URL and connects to Selkies directly for video/input.
// The public URLs have no password. Selkies still uses basic auth; the
// login lives in ~/.local/share/ssw-arcade/stream-auth.json and is attached
// only on a one-time /stream/open redirect. A list or launch response never
// contains it.
const PS2_URL = "https://retroverse.tail51f9d6.ts.net:8722/";
const DOLPHIN_URL = "https://retroverse.tail51f9d6.ts.net:8723/";
const XEMU_URL = "https://retroverse.tail51f9d6.ts.net:8724/";
const CEMU_URL = "https://retroverse.tail51f9d6.ts.net:8725/";
// selkies-azahar (was going to be n3ds's backend) is built but stopped —
// see PANDA3DS_URL below and server/selkies-azahar/README.md for why.
const PANDA3DS_URL = "https://retroverse.tail51f9d6.ts.net:8727/";
// 8728/8729 belong to other tailnet services on this host, not RetroVerse.
const CITRON_URL = "https://retroverse.tail51f9d6.ts.net:8731/";
const FLYCAST_URL = "https://retroverse.tail51f9d6.ts.net:8726/";
const XENIA_URL = "https://retroverse.tail51f9d6.ts.net:8734/";
const RPCS3_URL = "https://retroverse.tail51f9d6.ts.net:8735/";
const STREAM_ORIGIN = "https://retroverse.tail51f9d6.ts.net";
const STREAM_TICKETS = new Map();
const STREAM_ACCESS = new StreamAccess();
const STREAM_SECURITY_BLOCKED = new Set();
let STREAM_MASTERS_LOADED = false;
let STREAM_MASTERS_INVALID = false;
let STREAM_MASTERS_CACHE = {};
let STREAM_MASTERS_MTIME = -1;
function streamMasters() {
  // Reload when the file changes (tools/selkies-secure-migrate.py writes it
  // while the server runs); a stale cache once let a newly secured console
  // start through the old unsecured path.
  let mtime = 0;
  try { mtime = fs.statSync(STREAM_MASTERS_FILE).mtimeMs; } catch { mtime = 0; }
  if (STREAM_MASTERS_LOADED && mtime === STREAM_MASTERS_MTIME) return STREAM_MASTERS_INVALID ? null : STREAM_MASTERS_CACHE;
  STREAM_MASTERS_LOADED = true; STREAM_MASTERS_MTIME = mtime;
  STREAM_MASTERS_INVALID = false; STREAM_MASTERS_CACHE = {};
  try {
    const st = fs.statSync(STREAM_MASTERS_FILE);
    if (!st.isFile() || (st.mode & 0o077)) { STREAM_MASTERS_INVALID = true; return null; }
    const parsed = JSON.parse(fs.readFileSync(STREAM_MASTERS_FILE, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) { STREAM_MASTERS_INVALID = true; return null; }
    STREAM_MASTERS_CACHE = parsed;
  } catch (error) { if (error.code !== "ENOENT") STREAM_MASTERS_INVALID = true; }
  return STREAM_MASTERS_INVALID ? null : STREAM_MASTERS_CACHE;
}
function streamSecureContainers() {
  try {
    const st = fs.statSync(STREAM_SECURE_SYSTEMS_FILE);
    if (!st.isFile() || (st.mode & 0o077)) return null;
    const parsed = JSON.parse(fs.readFileSync(STREAM_SECURE_SYSTEMS_FILE, "utf8"));
    return Array.isArray(parsed) && parsed.every(x => typeof x === "string") ? parsed : null;
  } catch (error) { return error.code === "ENOENT" ? [] : null; }
}
// A console listed as secure but without a usable master token must never
// fall back to the unsecured launch path.
function streamSecureButMissing(sys) {
  const container = STREAM_SYSTEMS[sys]?.container;
  const listed = streamSecureContainers();
  return !!container && (listed === null || listed.includes(container)) && !streamMaster(sys);
}
function streamMaster(sys) {
  const container = STREAM_SYSTEMS[sys]?.container;
  const values = streamMasters();
  const value = container && values?.[container];
  return typeof value === "string" && value.length >= 32 ? value : null;
}
function streamTokenFromRequest(req) {
  const value = String(req.headers.authorization || "");
  return /^Bearer ([A-Za-z0-9_-]{32,})$/.exec(value)?.[1] || "";
}
async function applySelkiesTokenTable(sys, table) {
  const cfg = STREAM_SYSTEMS[sys], master = streamMaster(sys);
  if (!cfg || !master) return { secure: false, ok: false };
  const body = JSON.stringify(table);
  return await new Promise(resolve => {
    const request = https.request({ hostname: "127.0.0.1", port: cfg.hostPort,
      path: "/api/tokens", method: "POST", rejectUnauthorized: false,
      headers: { authorization: `Bearer ${master}`, "content-type": "application/json", "content-length": Buffer.byteLength(body) },
      timeout: 5000 }, response => {
      response.resume();
      resolve({ secure: true, ok: response.statusCode === 200 });
    });
    request.on("timeout", () => request.destroy(new Error("timeout")));
    request.on("error", () => resolve({ secure: true, ok: false }));
    request.end(body);
  });
}
async function initializeStreamSecurity() {
  const masters = streamMasters();
  const secureContainers = streamSecureContainers();
  if (masters === null || secureContainers === null) {
    for (const sys of Object.keys(STREAM_SYSTEMS)) STREAM_SECURITY_BLOCKED.add(sys);
    console.warn("stream security: invalid secure-token configuration; all streams blocked until corrected");
    return;
  }
  const results = await clearStaleStreamTokens(STREAM_SYSTEMS,
    container => secureContainers.includes(container) || (typeof masters[container] === "string" && masters[container].length >= 32),
    applySelkiesTokenTable);
  for (const [container, ok] of results) {
    if (ok) continue;
    for (const [sys, cfg] of Object.entries(STREAM_SYSTEMS)) if (cfg.container === container) STREAM_SECURITY_BLOCKED.add(sys);
    console.warn(`stream security: ${container} blocked until stale tokens can be cleared`);
  }
}
async function ensureStreamSecurityReady(sys) {
  if (!STREAM_SECURITY_BLOCKED.has(sys)) return true;
  const cfg = STREAM_SYSTEMS[sys];
  let result = await applySelkiesTokenTable(sys, {});
  // A stopped container can't take the token table, which used to read as
  // "locked until the previous session is cleared" until someone restarted
  // RetroVerse. Start it (only selkies-* names) and wait for it to answer.
  if (!result.ok && /^selkies-[a-z0-9-]+$/.test(cfg?.container || "")) {
    const running = await dockerCall(["inspect", "-f", "{{.State.Running}}", cfg.container]);
    if (!running.error && running.stdout.trim() === "false") {
      console.log(`stream security: starting stopped ${cfg.container}`);
      await dockerCall(["start", cfg.container]);
      for (let i = 0; i < 30 && !result.ok; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        result = await applySelkiesTokenTable(sys, {});
      }
    }
  }
  if (!result.ok) return false;
  for (const [name, config] of Object.entries(STREAM_SYSTEMS)) if (config.container === cfg.container) STREAM_SECURITY_BLOCKED.delete(name);
  return true;
}
function streamCreds() {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(DATA, "stream-auth.json"), "utf8"));
    if (j && j.user && j.pass) return j;
  } catch { /* no file: the redirect stays on the public URL and Selkies will ask */ }
  return null;
}
function authedStreamUrl(publicUrl) {
  const c = streamCreds();
  if (!c) return publicUrl;
  const u = new URL(publicUrl);
  u.username = c.user;
  u.password = c.pass;
  return u.toString();
}
function issueStreamTicket(sys, jobId = null, sessionToken = "") {
  if (!STREAM_SYSTEMS[sys]) return null;
  const t = crypto.randomBytes(18).toString("hex");
  STREAM_TICKETS.set(t, { sys, jobId, sessionToken, exp: now() + 20 * 60 * 1000 });
  if (STREAM_TICKETS.size > 200) {
    const cut = now();
    for (const [k, v] of STREAM_TICKETS) if (v.exp < cut) STREAM_TICKETS.delete(k);
  }
  return `${STREAM_ORIGIN}/stream/open?t=${t}`;
}
// `killPattern` + `launch` let launchStreamGame stay one generic function
// across different emulators with different CLIs. gc/wii intentionally
// share one container — one Dolphin instance handles both, so launching a
// Wii game correctly kills a running GC one (they're the same emulator).
//
// killPattern is matched with `pkill -f`, NOT a tracked PID: both AppImages'
// extracted AppRun fork(+relocate) the real binary rather than exec-replacing
// themselves in place (confirmed by `ps` — PCSX2 stays visible as its own
// AppRun path; Dolphin's AppRun forks a child that runs from a *different*,
// runtime-relocated path, /opt/AppDir/bin/dolphin-emu). A PID captured via
// `$!` at launch time is therefore worthless for killing later — it names
// whichever one happens to exit first, not the real long-running process.
// `pkill -f <pattern>` run as its OWN separate `docker exec` (never
// concatenated into the same bash -c string as the launch command) finds
// the real process either way, and is immune to the self-match trap that bit
// the PID-file version: pkill excludes its own PID from matches by default,
// but only protects against matching *itself* — a launch string containing
// its own emulator name in the SAME shell invocation as the kill is a
// different, unprotected process and still gets caught.
// Neither emulator's own `-fullscreen`/equivalent CLI flag reliably fills
// Selkies' virtual display (confirmed via screenshot: the app opened as a
// small windowed rectangle, not edge-to-edge) — force it at the window-
// manager level instead, which doesn't depend on either app's own fullscreen
// handling working correctly inside a headless Xvfb session. Runs as its own
// backgrounded command so it doesn't block the HTTP response; the initial
// delay gives the window time to actually appear before wmctrl looks for it.
// LOOPS instead of firing once: Selkies resizes its virtual display to match
// the browser on the fly (SELKIES_ENABLE_RESIZE defaults true — e.g. a phone
// rotating), but the emulator's own window doesn't hear about that resize and
// stays whatever size it last was, so a one-shot wmctrl (the original version
// of this) only looked right at launch and went small/off-center after any
// later resize. Re-asserting every few seconds is cheap (wmctrl is
// near-instant) and self-heals within a few seconds of any resize/rotation.
// Self-terminates via `pgrep -f <killPattern>` once that process is gone
// (relaunch, or the container settling after a crash) — otherwise every
// relaunch would leave the previous game's loop running forever alongside
// the new one, an ever-growing pile of orphaned loops (harmless per-loop, a
// real leak over many relaunches).
// Azahar shows the 3DS Mii selector and software keyboard as desktop
// pop-ups, which a streamed controller cannot press: Super Mario 3D Land's
// first run stopped on "Mii Selector". Accept them with their defaults
// (standard Mii; Ok) so a remote player is never stuck.
const azaharAppletAccepter = () =>
  `(sleep 4; while pgrep -f 'azahar-extracted' >/dev/null; do for w in $(DISPLAY=:20 xdotool search --name '^(Mii Selector|Software Keyboard)$' 2>/dev/null); do DISPLAY=:20 xdotool windowactivate --sync $w key --window $w Return 2>/dev/null; done; sleep 2; done) & disown`;
// Lichii runs as root (the Selkies session does), but its nand is the
// owner's desktop data: hand files back to uid 1000 when a game starts and
// after Lichii exits, or the desktop Lichii can't write its own saves. The
// launch line spells the path /opt/lichi"i"/ and the watchers look for
// '/opt/lichi[i]/', so no shell from this line (they all carry its text as
// their command line) matches pgrep or the server's pkill of LICHII_KILL.
const LICHII_KILL = "/opt/lichii/";
const LICHII_NAND = "/home/ubuntu/.local/share/lichii/nand";
function lichiiLaunch(p) {
  return `chown -R 1000:1000 ${LICHII_NAND}; cd /tmp; DISPLAY=:20 HOME=/home/ubuntu nohup /opt/lichi"i"/AppRun -f -g '${p}' >/tmp/lichii-launch.log 2>&1 & disown; ` +
    `(sleep 5; while pgrep -f '/opt/lichi[i]/' >/dev/null; do sleep 5; done; chown -R 1000:1000 ${LICHII_NAND}) >/dev/null 2>&1 & disown; ${fullscreenForcer('/opt/lichi[i]/')}`;
}

// 2026-12-24: when the emulator's own config picks OpenGL, run it through
// VirtualGL on the idle stream card (RV_STREAM_GL_CARD, see STREAM_GPU), off
// the desktop's GPU. Vulkan can't present from that card here. Measured:
// PS2 Shadow of the Colossus at 4x, with a desktop game on the 5070:
// Vulkan/5070 66-89 % speed, OpenGL/3070 100 % in 20 of 20 samples.
// Sets $<name> to the vglrun prefix, or empty (config says otherwise, no
// VirtualGL in the container, one-card mode).
const streamVgl = (name, pattern, ini) =>
  `${name}=; if ${ini ? `grep -q '${pattern}' '${ini}' 2>/dev/null` : "true"} && [ -x /opt/VirtualGL/bin/vglrun ] && [ -n "$RV_STREAM_GL_CARD" ] && [ -e "$RV_STREAM_GL_CARD" ]; then ${name}="/opt/VirtualGL/bin/vglrun -d $(readlink -f "$RV_STREAM_GL_CARD")"; fi; `;
const fullscreenForcer = (killPattern) =>
  `(sleep 4; while pgrep -f '${killPattern}' >/dev/null; do DISPLAY=:20 wmctrl -r :ACTIVE: -b add,fullscreen 2>/dev/null; sleep 3; done) & disown`;
// Prepended to every launch. The streamed desktop session gets Selkies'
// input interposer + fake libudev via LD_PRELOAD (that's how its virtual
// Xbox 360 pads reach applications) and its PulseAudio socket, but a
// `docker exec` starts from the bare container env and gets none of that.
// So until 2026-10-02 every game launched from the site saw no controller at
// all, whatever its bindings, and may have had no audio route. Confirmed: a
// launched PCSX2 had no LD_PRELOAD and ignored the pad; with this prefix the
// pad's Guide button opened PCSX2's pause menu. Absolute paths, not the
// session's own `/usr/$LIB/...`: several emulators here (Dolphin's AppImage
// at least) run through their own bundled ld.so, which expands $LIB
// differently, so the preload silently loaded nothing and Dolphin saw no
// pads. The fake libudev's SONAME is libudev.so.1, so SDL's own
// dlopen("libudev.so.1") reuses it once it's preloaded. Dolphin's AppImage
// is "sharun"-packed, and sharun drops LD_PRELOAD unless
// SHARUN_ALLOW_LD_PRELOAD=1 (its --help says so). Harmless for the rest.
// Flycast reads dc_boot.bin / naomi.zip from its data dir. The host BIOS
// folder is mounted read-only at /opt/dc-bios; copy once per launch so a
// read-only drive still boots. Dreamcast, Naomi and Atomiswave share this.
// Arcade sets in the symlink farm point into the drive's own folders, where a
// GD-ROM loader zip sits next to its <set>/gdl-*.chd. Flycast finds the disc
// relative to the zip, so launch the real path (mounted at the same path in
// selkies-flycast). Falls back to the farm path if it cannot be resolved.
// Only the folder mounted at the same path inside (tools/selkies-secure-migrate.py bind).
const ARCADE_DRIVE = "/run/media/shadowswords/Programs and OS/Emulators/Arcade Flycast/";
const flycastRealPath = (containerPath, hostPath) => {
  try { const real = fs.realpathSync(hostPath); if (real.startsWith(ARCADE_DRIVE)) return real; } catch { /* */ }
  return containerPath;
};
// Controller mappings for the stream's virtual pads (SDL "Xbox 360
// Controller", one per seat, ports 0-3). Flycast's default sends Back to its
// own menu, where any seat could pick Exit and end the host's game, and
// arcade games had no coin button. Back is Coin (btn_d) on Naomi/Atomiswave
// and unbound on Dreamcast; Guide (service) and the menu are unbound.
// Codes are the pad's RAW joystick numbers (Flycast stores those, not SDL's
// GameController enums): buttons A0 B1 X2 Y3 LB4 RB5 Back6 Start7 Guide8,
// axes LX0 LY1 LT2 RX3 RY4 RT5, d-pad = hat 0 coded (0+1)<<8 | up0 down1
// left2 right3. Written at every launch so a rebuilt container keeps them.
const FLYCAST_PAD = "Xbox 360 Controller";
function flycastMapping(arcade) {
  const digital = [[0, "btn_a"], [1, "btn_b"], [2, arcade ? "btn_c" : "btn_x"], [3, arcade ? "btn_x" : "btn_y"],
    [7, "btn_start"], [256, "btn_dpad1_up"], [257, "btn_dpad1_down"], [258, "btn_dpad1_left"], [259, "btn_dpad1_right"]];
  if (arcade) digital.push([4, "btn_z"], [5, "btn_y"], [6, "btn_d"]);
  const analog = [["0-", "axis_left"], ["0+", "axis_right"], ["1-", "axis_up"], ["1+", "axis_down"],
    ["3-", "axis2_left"], ["3+", "axis2_right"], ["4-", "axis2_up"], ["4+", "axis2_down"],
    ["2+", "axis_trigger_left"], ["5+", "axis_trigger_right"]];
  return `[emulator]\nmapping_name = RetroVerse stream pad${arcade ? " (arcade)" : ""}\ndead_zone = 10\nsaturation = 100\nrumble_power = 100\ntriggers = 2,5\nversion = 3\n\n[digital]\n` +
    digital.map(([c, n], i) => `bind${i} = ${c}:${n}`).join("\n") + "\n\n[analog]\n" +
    analog.map(([c, n], i) => `bind${i} = ${c}:${n}`).join("\n") + "\n";
}
const flycastMappingCmd = (() => {
  const dir = "/home/ubuntu/.config/flycast/mappings";
  const files = [];
  for (const arcade of [false, true]) {
    const b64 = Buffer.from(flycastMapping(arcade)).toString("base64");
    for (const inst of ["", ...[0, 1, 2, 3].map((n) => `-sdl_joystick_${n}`)]) {
      files.push(`echo ${b64} | base64 -d > '${dir}/SDL_${FLYCAST_PAD}${inst}${arcade ? "_arcade" : ""}.cfg'`);
    }
  }
  return `mkdir -p ${dir} && ${files.join(" && ")} && chown -R 1000:1000 ${dir} 2>/dev/null; `;
})();
// RV-21: Flycast writes "<game>.state" on exit and loads it at start; the
// server moves it per account (STREAM_RESUME). Re-added if the config is new.
const FLYCAST_RESUME_CFG = "f=/home/ubuntu/.config/flycast/emu.cfg; touch $f; grep -q '^Dreamcast.AutoSaveState' $f || " +
  "{ grep -q '^\\[config\\]' $f || printf '[config]\\n' >> $f; sed -i 's/^\\[config\\]$/[config]\\nDreamcast.AutoSaveState = yes\\nDreamcast.AutoLoadState = yes/' $f; }; chown 1000:1000 $f; ";
const flycastLaunch = (p) =>
  "mkdir -p /home/ubuntu/.local/share/flycast/data /home/ubuntu/.config/flycast && " + FLYCAST_RESUME_CFG + flycastMappingCmd +
  // This Flycast build reads BIOS files from its data home itself, not data/
  // (Naomi failed with "cannot load BIOS naomi"; Dreamcast fell back to HLE).
  "for d in /home/ubuntu/.local/share/flycast/data /home/ubuntu/.local/share/flycast; do cp -n /opt/dc-bios/dc_boot.bin /opt/dc-bios/dc_flash.bin /opt/dc-bios/naomi.zip /opt/dc-bios/naomi2.zip /opt/dc-bios/awbios.zip \"$d/\" 2>/dev/null; done; " +
  // 2026-12-24: OpenGL (pvr.rend 0) through VirtualGL on the idle stream
  // card when the container has it; else Vulkan (4) on the default card.
  "FLYVGL=; REND=4; if [ -x /opt/VirtualGL/bin/vglrun ] && [ -n \"$RV_STREAM_GL_CARD\" ] && [ -e \"$RV_STREAM_GL_CARD\" ]; then FLYVGL=\"/opt/VirtualGL/bin/vglrun -d $(readlink -f \"$RV_STREAM_GL_CARD\")\"; REND=0; fi; " +
  "touch /home/ubuntu/.config/flycast/emu.cfg && " +
  "grep -q '^pvr.rend' /home/ubuntu/.config/flycast/emu.cfg && sed -i \"s/^pvr.rend.*/pvr.rend = $REND/\" /home/ubuntu/.config/flycast/emu.cfg || printf '\\n[config]\\npvr.rend = %s\\n' \"$REND\" >> /home/ubuntu/.config/flycast/emu.cfg; " +
  "DISPLAY=:20 HOME=/home/ubuntu XDG_DATA_HOME=/home/ubuntu/.local/share XDG_CONFIG_HOME=/home/ubuntu/.config " +
  `nohup $FLYVGL /opt/flycast-extracted/AppRun '${p}' >/tmp/flycast-launch.log 2>&1 & disown; ${fullscreenForcer("flycast")}`;
// 2026-12-24: stream emulators drew on the RTX 5070 (Vulkan's first device),
// the card the desktop and its games use, while the RTX 3070 that Selkies
// already encodes on sat idle (0 %). Pick the NVIDIA card with no monitor
// attached as VirtualGL's GL device. One NVIDIA card (the 5070-only GPU
// mode): nothing changes.
const STREAM_GPU = (() => {
  try {
    const drm = "/sys/class/drm", cards = fs.readdirSync(drm).filter((n) => /^card\d+$/.test(n));
    const info = cards.map((n) => {
      const dev = path.join(drm, n, "device");
      const vendor = fs.readFileSync(path.join(dev, "vendor"), "utf8").trim(), device = fs.readFileSync(path.join(dev, "device"), "utf8").trim();
      // boot_vga marks the card the desktop starts on. A "connected" monitor
      // check failed whenever the screen was asleep (2026-12-24).
      let connected = false;
      try { connected = fs.readFileSync(path.join(dev, "boot_vga"), "utf8").trim() === "1"; } catch { /* no flag */ }
      if (!connected) connected = fs.readdirSync(drm).filter((c) => c.startsWith(n + "-"))
        .some((c) => { try { return fs.readFileSync(path.join(drm, c, "status"), "utf8").trim() === "connected"; } catch { return false; } });
      return { pci: path.basename(fs.realpathSync(dev)), vendor, device, connected };
    }).filter((c) => c.vendor === "0x10de");
    const idle = info.find((c) => !c.connected);
    if (!idle || !info.some((c) => c.connected) || !/^[0-9a-f:.]+$/i.test(idle.pci)) return null;
    return { pci: idle.pci, id: `10de:${idle.device.replace(/^0x/, "")}` };
  } catch { return null; }
})();
console.log(`stream GPU: ${STREAM_GPU ? `${STREAM_GPU.id} at ${STREAM_GPU.pci}` : "default (one NVIDIA card)"}`);
const STREAM_GPU_ENV = STREAM_GPU
  // Vulkan can't be moved: on the 3070 NVIDIA finds no present queue for
  // the container's X display ("Failed to create GS device", tested with
  // Mesa's device_select). GL apps run through VirtualGL, which renders
  // off-screen on any card, so only they move.
  ? `RV_STREAM_GL_CARD=/dev/dri/by-path/pci-${STREAM_GPU.pci}-card`
  : "";
const SESSION_ENV =
  "export SHARUN_ALLOW_LD_PRELOAD=1 " +
  "LD_PRELOAD=/usr/lib/x86_64-linux-gnu/selkies_input_interposer.so:/usr/lib/x86_64-linux-gnu/libudev.so.1.0.0-fake " +
  "PULSE_SERVER=unix:/tmp/runtime-ubuntu/pulse/native XDG_RUNTIME_DIR=/tmp/runtime-ubuntu " +
  "PIPEWIRE_RUNTIME_DIR=/tmp/runtime-ubuntu " +
  // 2026-12-24: the containers' X display gives glvnd no vendor hint, so
  // plain OpenGL fell back to Mesa llvmpipe (CPU). Emulators mostly draw
  // with Vulkan or VirtualGL already; this makes every GL path use NVIDIA.
  "__GLX_VENDOR_LIBRARY_NAME=nvidia " + STREAM_GPU_ENV + "; ";
const STREAM_SYSTEMS = {
  bigscreen: {
    container: "selkies-esde", hostPort: 8102, hostSession: true,
    url: "https://retroverse.tail51f9d6.ts.net:8736/",
    hostRoot: DATA, containerRoot: "/tmp", killPattern: "retroverse-bigscreen-session",
    unit: "retroverse-bigscreen-session", script: path.join(DATA, "bigscreen/session.py"),
  },
  // RV-17: PC games (Steam via Proton) on the same Selkies display as Big
  // Screen; one of the two runs at a time. Games: DATA/pc/games.json
  // (server/selkies-pc/setup.py installs it).
  pc: {
    container: "selkies-esde", hostPort: 8102, hostSession: true, catalog: true,
    url: "https://retroverse.tail51f9d6.ts.net:8736/",
    hostRoot: DATA, containerRoot: "/tmp", killPattern: "retroverse-pc-session",
    unit: "retroverse-pc-session", script: path.join(DATA, "pc/session.py"),
  },
  ps2: {
    container: "selkies-ps2",
    // Published on this host. Tailscale serve sends :8722 here. A viewer is
    // an established TCP connection (Selkies' websocket). The container's own
    // healthcheck never shows up on this port.
    hostPort: 8090,
    // Path as PCSX2 sees it *inside* the container (matches the -v mount in
    // `docker run`) vs. where this Node process reads the same files from on
    // the host, for listing — same drive, two different mount points.
    containerRoot: "/home/ubuntu/Games/ps2",
    hostRoot: path.join(os.homedir(), "Games", "roms", "ps2"),
    exts: new Set([".iso", ".mdf", ".chd", ".cso", ".zso", ".gz", ".bin", ".nrg"]),
    url: PS2_URL,
    killPattern: "pcsx2",
    // RV-21: the stream's own config home (PCSX2_STREAM_HOME), so the desktop
    // PCSX2's settings are never changed. -statefile resumes a kept state.
    launch: (p, extra = "") => `${streamVgl("PS2VGL", null, null)}${PCSX2_STREAM_SETUP}` +
      // OpenGL only in the stream's own ini (rewritten each launch): the shared
      // ~/.config/PCSX2 is the owner's desktop PCSX2, which stays on Vulkan.
      `[ -n "$PS2VGL" ] && sed -i 's/^Renderer = .*/Renderer = 12/' ${PCSX2_STREAM_HOME}/PCSX2/inis/PCSX2.ini; DISPLAY=:20 XDG_CONFIG_HOME=${PCSX2_STREAM_HOME} nohup $PS2VGL /opt/pcsx2-extracted/AppRun -fullscreen -batch${extra} -- '${p}' >/tmp/pcsx2-launch.log 2>&1 & disown; ${fullscreenForcer('pcsx2')}`,
  },
  gc: {
    container: "selkies-dolphin",
    hostPort: 8092,
    containerRoot: "/home/ubuntu/Games/gc",
    hostRoot: path.join(os.homedir(), "Games", "roms", "gc"),
    exts: new Set([".iso", ".rvz", ".gcz", ".ciso", ".wbfs"]),
    url: DOLPHIN_URL,
    killPattern: "dolphin-emu",
    launch: (p, extra = "") => `${streamVgl("DOLVGL", "^GFXBackend = OGL$", "/home/ubuntu/.config/dolphin-emu/Dolphin.ini")}DISPLAY=:20 nohup $DOLVGL /opt/dolphin-extracted/AppRun -b -e '${p}'${extra} >/tmp/dolphin-launch.log 2>&1 & disown; ${fullscreenForcer('dolphin-emu')}`,
  },
  wii: {
    container: "selkies-dolphin",
    hostPort: 8092,
    containerRoot: "/home/ubuntu/Games/wii",
    hostRoot: path.join(os.homedir(), "Games", "roms", "wii"),
    exts: new Set([".iso", ".rvz", ".gcz", ".ciso", ".wbfs"]),
    url: DOLPHIN_URL,
    killPattern: "dolphin-emu",
    launch: (p, extra = "") => `${streamVgl("DOLVGL", "^GFXBackend = OGL$", "/home/ubuntu/.config/dolphin-emu/Dolphin.ini")}DISPLAY=:20 nohup $DOLVGL /opt/dolphin-extracted/AppRun -b -e '${p}'${extra} >/tmp/dolphin-launch.log 2>&1 & disown; ${fullscreenForcer('dolphin-emu')}`,
  },
  xbox: {
    container: "selkies-xemu",
    hostPort: 8093,
    containerRoot: "/home/ubuntu/Games/xbox",
    hostRoot: path.join(os.homedir(), "Games", "roms", "xbox"),
    exts: new Set([".iso"]),
    url: XEMU_URL,
    // AppRun exec-replaces itself in place here (confirmed via `ps auxf`
    // inside the container — one process, "/opt/xemu-extracted/AppRun ...",
    // not reparented to init), same as PCSX2 and unlike Dolphin's
    // fork+relocate. "xemu-extracted" is specific enough to never match
    // anything else in this container.
    killPattern: "xemu-extracted",
    // OpenGL on the container's Xvfb is Mesa llvmpipe (software). VirtualGL
    // (installed in the container, 2026-12-17) renders on the NVIDIA card
    // through EGL and copies frames to the display. Falls back to plain
    // launch if vglrun is missing (e.g. after a rebuild).
    launch: (p) => `VGL=; VGLDEV=egl; [ -n "$RV_STREAM_GL_CARD" ] && [ -e "$RV_STREAM_GL_CARD" ] && VGLDEV=$(readlink -f "$RV_STREAM_GL_CARD"); [ -x /opt/VirtualGL/bin/vglrun ] && VGL="/opt/VirtualGL/bin/vglrun -d $VGLDEV"; DISPLAY=:20 nohup $VGL /opt/xemu-extracted/AppRun -full-screen -dvd_path '${p}' >/tmp/xemu-launch.log 2>&1 & disown; ${fullscreenForcer('xemu-extracted')}`,
  },
  wiiu: {
    container: "selkies-cemu",
    hostPort: 8094,
    containerRoot: "/home/ubuntu/Games/wiiu",
    hostRoot: path.join(os.homedir(), "Games", "roms", "wiiu"),
    exts: new Set([".wud", ".wux", ".iso"]),
    // "loadiine"-style extracted dumps are a FOLDER (code/content/meta), not
    // a single disc file — see listStreamGames' folderMarker handling. Most
    // of this library is this shape, and it's pre-decrypted (no keys.txt
    // key needed) unlike a raw .wud/.wux disc image.
    folderMarker: "code",
    url: CEMU_URL,
    // AppRun exec-replaces itself in place (confirmed via `ps auxf`, shows
    // as "/opt/cemu-extracted/AppRun.wrapped"), same as PCSX2/xemu.
    killPattern: "cemu-extracted",
    // A folder-game's "file" is the folder itself; Cemu needs the actual
    // .rpx inside <folder>/code/. Single .wud/.wux files pass straight
    // through unchanged.
    resolveLaunchPath: (containerPath, hostPath) => {
      if (!fs.existsSync(path.join(hostPath, "code"))) return containerPath;
      const rpx = fs.readdirSync(path.join(hostPath, "code")).find((f) => /\.rpx$/i.test(f));
      return rpx ? `${containerPath}/code/${rpx}` : containerPath;
    },
    // Audio API 0 is DirectSound (Windows only). With it Cemu stalls right
    // after "Run title" and every game sits on its boot image (2026-12-15);
    // 3 is Cubeb. Cemu only reads settings.xml at start, so fix it first.
    // GPU: Cemu stays on the default device, the 5070. Pinning the 3070 (its
    // Vulkan UUID in <device>) was tried 2026-12-24: Cemu logs "selected GPU
    // could not be found or is not suitable" and falls back, since Vulkan
    // can only present on the card that drives display :20. The 3070 works
    // for GL consoles only because VirtualGL relays them.
    launch: (p) => `sed -i '/<Audio>/{n;s#<api>0</api>#<api>3</api>#}' /home/ubuntu/.config/Cemu/settings.xml 2>/dev/null; DISPLAY=:20 nohup /opt/cemu-extracted/AppRun -g '${p}' -f >/tmp/cemu-launch.log 2>&1 & disown; ${fullscreenForcer('cemu-extracted')}`,
  },
  // Azahar (Citra's actual successor) refuses every encrypted ROM as a
  // matter of deliberate, permanent project policy (dropped in the very
  // first azahar-emu/azahar release, confirmed via that repo's own
  // changelogs — not something a newer/older version or a key file fixes).
  // Panda3DS is a from-scratch reimplementation, unaffected by that
  // lineage's decision, and boots the owner's real encrypted library with
  // their own aes_keys.txt (confirmed live — see server/selkies-panda3ds/).
  n3ds: {
    container: "selkies-panda3ds",
    hostPort: 8097,
    containerRoot: "/home/ubuntu/Games/n3ds",
    hostRoot: path.join(os.homedir(), "Games", "roms", "n3ds"),
    exts: new Set([".3ds", ".cci", ".cia", ".3dsx"]),
    url: PANDA3DS_URL,
    // AppRun.wrapped stays under its own extracted path rather than
    // relocating elsewhere (confirmed via `ps auxf`), so `killPattern`
    // matching that path is stable — same shape as Cemu, not Dolphin's
    // relocate case despite the similar ".wrapped" naming.
    killPattern: "azahar-extracted",
    // Azahar (Citra successor) replaced Panda3DS 2026-12-15: Panda3DS never
    // opened the streamed controllers, had no audio and rendered on the CPU.
    // Azahar needs decrypted games (tools/n3ds-decrypt.py) and its config from
    // server/emulator-config/azahar/apply-config.py (SDL pads, Vulkan).
    launch: (p) => `DISPLAY=:20 HOME=/home/ubuntu nohup /opt/azahar-extracted/AppRun -f '${p}' >/tmp/azahar-launch.log 2>&1 & disown; ${fullscreenForcer('azahar-extracted')}; ${azaharAppletAccepter()}`,
  },
  // Switch and Switch 2: the owner's Lichii (native Linux, Eden-based,
  // build 650) replaced Citron-under-Wine 2026-12-16. The container keeps
  // its old name and port. nand and keys are the owner's desktop Lichii data
  // (saves shared: don't play the same game here and on the desktop at
  // once); its config comes from server/emulator-config/lichii/apply-config.py.
  // Lichii reads .nsz/.xcz itself, so the decompressed copies aren't listed.
  switch: {
    container: "selkies-citron",
    hostPort: 8098,
    containerRoot: "/home/ubuntu/Games/switch",
    hostRoot: path.join(os.homedir(), "Games", "roms", "switch"),
    exts: new Set([".nsp", ".xci", ".nsz", ".xcz"]),
    url: CITRON_URL,
    killPattern: LICHII_KILL,
    launch: (p) => lichiiLaunch(p),
  },
  switch2: {
    container: "selkies-citron",
    hostPort: 8098,
    containerRoot: "/home/ubuntu/Games/switch2",
    hostRoot: "/run/media/shadowswords/Programs and OS/Emulators/Nintendo Switch 2",
    exts: new Set([".nup"]),
    url: CITRON_URL,
    killPattern: LICHII_KILL,
    launch: (p) => lichiiLaunch(p),
  },
  // One Flycast for every Sega board it plays. Launching Naomi quits a
  // Dreamcast game, same as Wii quitting GameCube.
  dreamcast: {
    container: "selkies-flycast",
    hostPort: 8091,
    containerRoot: "/home/ubuntu/Games/dreamcast",
    hostRoot: path.join(os.homedir(), "Games", "roms", "dreamcast"),
    exts: new Set([".chd", ".cdi", ".gdi", ".cue"]),
    url: FLYCAST_URL,
    killPattern: "flycast",
    launch: flycastLaunch,
  },
  naomi: {
    container: "selkies-flycast",
    hostPort: 8091,
    containerRoot: "/home/ubuntu/Games/naomi",
    hostRoot: path.join(os.homedir(), "Games", "roms", "naomi"),
    exts: new Set([".zip", ".chd", ".7z"]),
    url: FLYCAST_URL,
    killPattern: "flycast",
    launch: flycastLaunch,
    resolveLaunchPath: flycastRealPath,
  },
  naomi2: {
    container: "selkies-flycast",
    hostPort: 8091,
    containerRoot: "/home/ubuntu/Games/naomi2",
    hostRoot: path.join(os.homedir(), "Games", "roms", "naomi2"),
    exts: new Set([".zip", ".chd", ".7z"]),
    url: FLYCAST_URL,
    killPattern: "flycast",
    launch: flycastLaunch,
    resolveLaunchPath: flycastRealPath,
  },
  naomigd: {
    container: "selkies-flycast",
    hostPort: 8091,
    containerRoot: "/home/ubuntu/Games/naomigd",
    hostRoot: path.join(os.homedir(), "Games", "roms", "naomigd"),
    exts: new Set([".zip", ".chd", ".7z"]),
    url: FLYCAST_URL,
    killPattern: "flycast",
    launch: flycastLaunch,
    resolveLaunchPath: flycastRealPath,
  },
  atomiswave: {
    container: "selkies-flycast",
    hostPort: 8091,
    containerRoot: "/home/ubuntu/Games/atomiswave",
    hostRoot: path.join(os.homedir(), "Games", "roms", "atomiswave"),
    exts: new Set([".chd", ".zip"]),
    url: FLYCAST_URL,
    killPattern: "flycast",
    launch: flycastLaunch,
    resolveLaunchPath: flycastRealPath,
  },
  xbox360: {
    container: "selkies-xenia",
    hostPort: 8099,
    containerRoot: "/home/ubuntu/Games/xbox360",
    hostRoot: path.join(os.homedir(), "Games", "roms", "xbox360"),
    exts: new Set([".iso"]),
    url: XENIA_URL,
    killPattern: "xenia",
    launch: (p) => `DISPLAY=:20 HOME=/home/ubuntu nohup /opt/xenia-extracted/AppRun '${p}' >/tmp/xenia-launch.log 2>&1 & disown; ${fullscreenForcer('xenia')}`,
  },
  ps3: {
    container: "selkies-rpcs3",
    hostPort: 8101,
    containerRoot: "/home/ubuntu/Games/ps3",
    hostRoot: path.join(os.homedir(), "Games", "roms", "ps3"),
    exts: new Set([".iso", ".pkg"]),
    folderMarker: "PS3_GAME",
    url: RPCS3_URL,
    // This AppImage rewrites argv[0] to AppRun.wrapped; "rpcs3" never
    // matches the real process, leaving it alive and locking the next boot.
    killPattern: "/opt/AppDir/AppRun.wrapped",
    launch: (p) => {
      // CLI boot ignores a custom file unless --config names it. The
      // substitution stays unquoted: a missing profile drops out and this
      // title returns to the shared default. Every other PS3 game never
      // checks the file.
      const gfx = p.includes("BCES00141")
        ? "$(test -r /home/ubuntu/.config/rpcs3/config/custom_configs/config_BCES00141.yml && printf '%s' ' --config /home/ubuntu/.config/rpcs3/config/custom_configs/config_BCES00141.yml')"
        : "";
      return `DISPLAY=:20 HOME=/home/ubuntu nohup /opt/rpcs3-extracted/AppRun --no-gui --fullscreen${gfx} '${p}' >/tmp/rpcs3-launch.log 2>&1 & disown; ${fullscreenForcer('/opt/AppDir/AppRun.wrapped')}`;
    },
  },
};
const streamCatalogCache = new Map();
function catalogFor(sys) {
  const cfg = STREAM_SYSTEMS[sys];
  if (!cfg) return { games: [], excluded: {} };
  if (cfg.hostSession && cfg.catalog) {
    try {
      const games = JSON.parse(fs.readFileSync(path.join(DATA, "pc/games.json"), "utf8")).games || [];
      return { games: games.filter((g) => { try { return fs.statSync(path.join(g.dir, g.exe)).isFile(); } catch { return false; } })
        .map(({ file, name, year, desc, players }) => ({ file, name, year, desc, players, img: `media/pc/${file}.jpg` })), excluded: {} };
    } catch { return { games: [], excluded: {} }; }
  }
  if (cfg.hostSession) return { games: [{ file: "es-de", name: "Open ES-DE", desc: "Big Screen prototype" }], excluded: {} };
  const cached = streamCatalogCache.get(sys);
  if (cached && Date.now() - cached.at < 30000) return cached.data;
  const data = streamCatalog(sys, cfg, SITE);
  let records = [];
  try { records = JSON.parse(fs.readFileSync(path.join(SITE, "..", "stream-checks.json"), "utf8")).records || []; } catch { /* no claims without evidence */ }
  attachStreamChecks(data.games, sys, records);
  streamCatalogCache.set(sys, { at: Date.now(), data });
  return data;
}
function listStreamGames(sys) { return catalogFor(sys).games; }
let streamDiscovery = null, streamDiscoveryBuild = null;
async function discoveryCatalogs() {
  if (streamDiscovery && Date.now() - streamDiscovery.at < 300000) return streamDiscovery.catalogs;
  if (!streamDiscoveryBuild) streamDiscoveryBuild = (async () => {
    const catalogs = {};
    for (const [sys, cfg] of Object.entries(STREAM_SYSTEMS)) {
      if (cfg.hostSession && !cfg.catalog) continue;
      catalogs[sys] = listStreamGames(sys);
      // Cold drive scans must not block unrelated API requests for the
      // entire cross-console search. Reuse this index for five minutes.
      await new Promise(resolve => setImmediate(resolve));
    }
    streamDiscovery = {at: Date.now(), catalogs};
    return catalogs;
  })().finally(() => { streamDiscoveryBuild = null; });
  return streamDiscoveryBuild;
}
// One emulator instance per system — a second person launching a different
// game silently kicks the first. Not a lock (nothing stops it happening
// anyway, same as before), just visibility: the frontend shows who/what is
// running so a launch that would interrupt someone is at least informed.
const streamNowPlaying = {};
function serveStreamList(req, res, sys) {
  const cfg = STREAM_SYSTEMS[sys];
  if (!cfg) { res.writeHead(404, CORS).end("unknown stream system"); return; }
  // Keyed by container, not sys — gc and wii share one Dolphin instance, so
  // "what's running" has to reflect the shared emulator, not either id alone.
  const catalog = catalogFor(sys);
  jsonRes(res, 200, { ...catalog, games: catalog.games.map(streamSummary), nowPlaying: streamNowPlaying[cfg.container] || null });
}
const streamJobs = new Map();
const latestStreamJob = new Map();
// RV-05: snapshots of streamed consoles' native saves (server/stream-saves.py,
// installed to DATA). Taken after a game stops; unchanged saves are skipped.
const STREAM_SAVES_TOOL = path.join(DATA, "stream-saves.py");
const streamSavesBusy = new Set();
// Consoles whose site Restore button is enabled (each passed an in-game
// save -> quit -> load check; see server/SAVE-STORAGE.md).
const STREAM_RESTORE_OK = new Set(["gc", "dreamcast", "xbox", "wiiu", "n3ds", "switch", "bigscreen", "ps2", "ps3", "xbox360"]);
// RV-20: consoles where each account plays on its own saves (PROFILE_FILES in
// stream-saves.py). Guests share one "guest" set; nobody starts on another's.
const STREAM_PROFILE_OK = new Set(["gc", "dreamcast", "ps2", "wiiu", "n3ds", "ps3", "xbox360", "switch", "bigscreen"]);
// Their save files are also the desktop emulator's (host paths): after each
// streamed session, switch back to the owner's so the desktop sees theirs.
const STREAM_PROFILE_HOME = new Set(["ps2", "switch"]);
const STREAM_SAVES_DIR = path.join(DATA, "stream-saves");
// ---- RV-21 Quick resume on streamed consoles ----
// Streamed PCSX2 gets its own settings folder: PCSX2_STREAM_HOME/PCSX2,
// where every folder is a link to the shared one (memory cards, BIOS,
// cheats, per-game settings...) except inis/ and sstates/. The settings are
// copied from the desktop's at every launch, so changes there still apply,
// with "save state on shutdown" on and the shutdown question off. The
// desktop PCSX2 (same files through the container mount) is untouched.
const PCSX2_STREAM_HOME = "/home/ubuntu/.local/share/pcsx2-stream";   // ~/.config is root-owned in the container
const PCSX2_STREAM_SETUP = (() => {
  const shared = "/home/ubuntu/.config/PCSX2", own = `${PCSX2_STREAM_HOME}/PCSX2`;
  const links = ["bios", "cache", "cheats", "covers", "gamesettings", "inputprofiles", "logs", "memcards", "patches", "resources", "snaps", "textures", "videos"];
  return `mkdir -p ${own}/inis ${own}/sstates && ` +
    links.map((d) => `ln -sfn ${shared}/${d} ${own}/${d}`).join(" && ") +
    ` && cp ${shared}/inis/PCSX2.ini ${own}/inis/PCSX2.ini && sed -i -e 's/^SaveStateOnShutdown = .*/SaveStateOnShutdown = true/' -e 's/^ConfirmShutdown = .*/ConfirmShutdown = false/' ` +
    // Phones are 16:9: PCSX2's bundled widescreen patches where a game has
    // one (true 16:9 instead of a stretched 4:3; the picture stays on
    // Stretch, so games without a patch look as before), and no-interlacing
    // patches against shimmer. Stream copy only; the desktop PCSX2 is unchanged.
    `-e 's/^EnableWideScreenPatches = .*/EnableWideScreenPatches = true/' -e 's/^EnableNoInterlacingPatches = .*/EnableNoInterlacingPatches = true/' ` +
    `${own}/inis/PCSX2.ini` +
    "; ";
})();
// When a game stops, its state is kept on this PC per account and game:
// stream-resume/<account|guest>/<sys>/<sha1(file)>.state (+ .json label).
// The next launch of that game by that account can load it ("Resume").
// Dolphin has no save-on-exit: the server presses Save State Slot 1
// (Shift+F1) just before stopping it and loads the file with -s. Flycast
// writes "<game>.state" itself on exit (AutoSaveState) and auto-loads it,
// so that file is moved out after every session and only put back for the
// account that resumes; nobody starts on another account's state.
const STREAM_RESUME_DIR = path.join(DATA, "stream-resume");
// RV-09: best graphics per game. The owner picks Default / Enhanced / Maximum
// per game; it is applied just before launch (one game runs per container).
// PCSX2: written into the stream's own PCSX2.ini (PCSX2_STREAM_HOME), so every
// launch resets to the chosen level. Dolphin: -C overrides on the command line,
// nothing stored. "tested" lists levels proven on this PC (frame rate + VRAM).
const GRAPHICS_FILE = path.join(DATA, "graphics.json");
const GRAPHICS = {
  // Maximum = the highest level the console's most demanding game held at
  // full speed on this PC (2026-12-23, with another game running): PS2 Shadow
  // of the Colossus (CPU-bound at every scale; 6x slower than 4x), GameCube
  // Rogue Squadron III (6x dropped to 26-37 FPS, 4x held 59.9), Wii Super
  // Mario Galaxy 2 (4x 59.9). It is every game's level unless the owner picks
  // another on the game page ("fallback").
  ps2: { fallback: "maximum", levels: { default: { up: 1, af: 0 }, enhanced: { up: 2, af: 16 }, maximum: { up: 4, af: 16 } } },
  gc: { fallback: "maximum", levels: { default: { ir: 1, af: 0 }, enhanced: { ir: 2, af: 4 }, maximum: { ir: 4, af: 4 } } },
  wii: { fallback: "maximum", levels: { default: { ir: 1, af: 0 }, enhanced: { ir: 2, af: 4 }, maximum: { ir: 4, af: 4 } } },
  // Other consoles: "scale" is the emulator's own resolution multiplier,
  // written into the stream container's config before each launch. Tested
  // 2026-12-23 on each console's heaviest game, with another game running:
  // PS3 God of War III (CPU-bound; 2x = native speed, 3x lost a few FPS),
  // Xbox Halo 2 4x (30/30), Xbox 360 Gears of War 3 3x (same as native;
  // Xenia's Vulkan limit), 3DS 6x (no cost; above the stream's resolution),
  // Switch Breath of the Wild 3x (the emulator's existing setting), Dreamcast
  // Shenmue II 6x = flycast's top (30/30).
  ps3: { fallback: "maximum", levels: { default: { scale: 1 }, enhanced: { scale: 1.5 }, maximum: { scale: 2 } } },
  xbox: { fallback: "maximum", levels: { default: { scale: 1 }, enhanced: { scale: 2 }, maximum: { scale: 4 } } },
  xbox360: { fallback: "maximum", levels: { default: { scale: 1 }, enhanced: { scale: 2 }, maximum: { scale: 3 } } },
  n3ds: { fallback: "maximum", levels: { default: { scale: 1 }, enhanced: { scale: 3 }, maximum: { scale: 6 } } },
  switch: { fallback: "maximum", levels: { default: { scale: 1 }, enhanced: { scale: 2 }, maximum: { scale: 3 } } },
  switch2: { fallback: "maximum", levels: { default: { scale: 1 }, enhanced: { scale: 2 }, maximum: { scale: 3 } } },
  dreamcast: { fallback: "maximum", levels: { default: { scale: 1 }, enhanced: { scale: 3 }, maximum: { scale: 6 } } },
  naomi: { fallback: "maximum", levels: { default: { scale: 1 }, enhanced: { scale: 3 }, maximum: { scale: 6 } } },
  naomi2: { fallback: "maximum", levels: { default: { scale: 1 }, enhanced: { scale: 3 }, maximum: { scale: 6 } } },
  naomigd: { fallback: "maximum", levels: { default: { scale: 1 }, enhanced: { scale: 3 }, maximum: { scale: 6 } } },
  atomiswave: { fallback: "maximum", levels: { default: { scale: 1 }, enhanced: { scale: 3 }, maximum: { scale: 6 } } },
};
// Shell that sets `key<sep>value` in an ini/toml file, adding it under
// [section] (created if missing) when the key isn't there yet.
const setCfgKey = (file, key, value, section, sep = " = ") => {
  const k = key.replace(/[\\.[\]]/g, "\\$&");
  return `f='${file}'; if [ -f "$f" ]; then ` +
    `if grep -qE '^${k} *=' "$f"; then sed -i -E 's|^${k} *=.*|${key}${sep}${value}|' "$f"; ` +
    `else grep -qF '[${section}]' "$f" || printf '\\n[${section}]\\n' >> "$f"; sed -i -E '/^\\[${section.replace(/\./g, "\\.")}\\]/a ${key}${sep}${value}' "$f"; fi; fi; `;
};
const FLYCAST_CFG = "/home/ubuntu/.config/flycast/emu.cfg";
const CITRON_CFG = "/home/ubuntu/.config/lichii/qt-config.ini";
// Citron/yuzu resolution_setup: 2 = 1x, 4 = 2x, 5 = 3x, 6 = 4x.
const CITRON_SETUP = { 1: 2, 2: 4, 3: 5, 4: 6 };
const GRAPHICS_CFG = {
  ps3: (v) => `sed -i -E 's/^( *Resolution Scale:).*/\\1 ${v.scale * 100}/; s/^( *Anisotropic Filter Override:).*/\\1 ${v.scale > 1 ? 16 : 0}/' /home/ubuntu/.config/rpcs3/config.yml; `,
  xbox: (v) => setCfgKey("/home/ubuntu/.local/share/xemu/xemu/xemu.toml", "surface_scale", v.scale, "display.quality"),
  xbox360: (v) => `sed -i -E 's/^draw_resolution_scale_x = [0-9]+/draw_resolution_scale_x = ${v.scale}/; s/^draw_resolution_scale_y = [0-9]+/draw_resolution_scale_y = ${v.scale}/' /home/ubuntu/.local/share/Xenia/xenia-canary.config.toml; `,
  n3ds: (v) => `f=/home/ubuntu/.config/azahar-emu/qt-config.ini; sed -i -E 's/^resolution_factor=.*/resolution_factor=${v.scale}/; s/^resolution_factor\\\\default=.*/resolution_factor\\\\default=false/' "$f"; `,
  switch: (v) => `sed -i -E 's/^resolution_setup=.*/resolution_setup=${CITRON_SETUP[v.scale] || 2}/' ${CITRON_CFG}; `,
  dreamcast: (v) => setCfgKey(FLYCAST_CFG, "rend.Resolution", 480 * v.scale, "config"),
};
GRAPHICS_CFG.switch2 = GRAPHICS_CFG.switch;
for (const id of ["naomi", "naomi2", "naomigd", "atomiswave"]) GRAPHICS_CFG[id] = GRAPHICS_CFG.dreamcast;
const GRAPHICS_LABELS = {
  default: "Original (the console's own resolution)",
  enhanced: "Enhanced (2× resolution, sharper textures)",
  maximum: "Maximum (4× resolution, sharper textures)",
};
function graphicsLabel(sys, id) {
  if (id === "default") return GRAPHICS_LABELS.default;
  const v = GRAPHICS[sys].levels[id];
  const x = v.up || v.ir || v.scale || 1;
  return `${id === "maximum" ? "Maximum" : "Enhanced"} (${x}× resolution${v.af ? ", sharper textures" : ""})`;
}
let graphicsChoice = null;
function graphicsAll() {
  if (!graphicsChoice) { try { graphicsChoice = JSON.parse(fs.readFileSync(GRAPHICS_FILE, "utf8")); } catch { graphicsChoice = {}; } }
  return graphicsChoice;
}
function graphicsFor(sys, file) {
  const g = GRAPHICS[sys];
  if (!g) return null;
  const v = graphicsAll()[`${sys}/${file}`];
  return g.levels[v] ? v : (g.fallback || "default");
}
function graphicsSet(sys, file, level) {
  const all = graphicsAll(), k = `${sys}/${file}`;
  if (level === (GRAPHICS[sys].fallback || "default")) delete all[k]; else all[k] = level;
  fs.writeFileSync(GRAPHICS_FILE + ".tmp", JSON.stringify(all, null, 1)); fs.renameSync(GRAPHICS_FILE + ".tmp", GRAPHICS_FILE);
}
// Returns { pre, arg }: shell run inside the launch command after the
// emulator's config is prepared (PCSX2's launch copies PCSX2.ini fresh each
// time, so the change must come after that copy), and extra emulator args.
// fps: show the emulator's frame-rate overlay (owner checks).
function graphicsLaunch(sys, file, fps, test, forceLevel) {
  // forceLevel: RV-38 drops to "default" when the card has room for the game
  // but not for its higher graphics level.
  const level = forceLevel && GRAPHICS[sys]?.levels?.[forceLevel] ? forceLevel : graphicsFor(sys, file);
  if (!level) return { pre: "", arg: "" };
  // test: owner-only raw values for finding a console's highest full-speed level.
  const v = test && typeof test === "object" ? { up: +test.up || 1, ir: +test.ir || 1, af: +test.af || 0 } : GRAPHICS[sys].levels[level];
  if (sys === "ps2") {
    const ini = `${PCSX2_STREAM_HOME}/PCSX2/inis/PCSX2.ini`;
    const osd = fps ? "; s/^OsdShowFPS = .*/OsdShowFPS = true/; s/^OsdShowSpeed = .*/OsdShowSpeed = true/; s/^OsdShowResolution = .*/OsdShowResolution = true/" : "";
    return { pre: `sed -i -E 's/^upscale_multiplier = .*/upscale_multiplier = ${v.up}/; s/^MaxAnisotropy = .*/MaxAnisotropy = ${v.af}/${osd}' ${ini}; `, arg: "" };
  }
  if (GRAPHICS_CFG[sys]) {
    let pre = GRAPHICS_CFG[sys](test && typeof test === "object" ? { scale: Math.min(10, Math.max(1, +test.scale || 1)) } : GRAPHICS[sys].levels[level]);
    // fps overlays for owner checks; turned off again on the next normal launch.
    if (sys === "ps3") pre += `sed -i -E '/Performance Overlay:/,/Enabled:/ s/Enabled: (true|false)/Enabled: ${fps ? "true" : "false"}/' /home/ubuntu/.config/rpcs3/config.yml; `;
    if (sys === "xbox") pre += setCfgKey("/home/ubuntu/.local/share/xemu/xemu/xemu.toml", "show_menubar", fps ? "true" : "false", "display.ui");
    if (GRAPHICS_CFG[sys] === GRAPHICS_CFG.switch) pre += `sed -i -E 's/^UIGameList\\\\show_perf_overlay=(true|false)/UIGameList\\\\show_perf_overlay=${fps ? "true" : "false"}/' ${CITRON_CFG}; `;
    if (sys === "xbox360") pre += `sed -i -E 's/^show_profiler = (true|false)/show_profiler = ${fps ? "true" : "false"}/' /home/ubuntu/.local/share/Xenia/xenia-canary.config.toml; `;
    if (GRAPHICS_CFG[sys] === GRAPHICS_CFG.dreamcast) pre += setCfgKey(FLYCAST_CFG, "rend.ShowFPS", fps ? "yes" : "no", "config");
    return { pre, arg: "" };
  }
  return { pre: "", arg: ` -C Graphics.Settings.InternalResolution=${v.ir} -C Graphics.Settings.MaxAnisotropy=${v.af}${fps ? " -C Graphics.Settings.ShowFPS=True" : ""}` };
}
const DOLPHIN_RESUME = { kind: "hotkey", key: "shift+F1", dir: "/home/ubuntu/.local/share/dolphin-emu/StateSaves", arg: (f) => ` -s '${f}'` };
// kind "auto": the emulator writes its own file on exit. find = shell glob
// of that file (newest wins), clean = what to remove after every session,
// load = where Flycast auto-loads it (else /tmp + arg).
const shq = (x) => `'${String(x).replace(/'/g, `'\\''`)}'`;
const STREAM_RESUME = {
  gc: DOLPHIN_RESUME, wii: DOLPHIN_RESUME,
  dreamcast: { kind: "auto", dir: "/home/ubuntu/.local/share/flycast", find: (job) => shq(gameBase(job.file)) + ".state", clean: "*.state",
    load: (file) => `/home/ubuntu/.local/share/flycast/${gameBase(file)}.state` },
  ps2: { kind: "auto", dir: `${PCSX2_STREAM_HOME}/PCSX2/sstates`, find: () => "*.resume.p2s", clean: "*.resume.p2s",
    load: () => "/tmp/rv-resume-in.p2s", arg: (f) => ` -statefile '${f}'` },   // PCSX2 wants the .p2s name
};
const resumeFile = (acct, sys, file) => path.join(STREAM_RESUME_DIR, String(acct || "guest").replace(/[^A-Za-z0-9_-]/g, ""), sys,
  crypto.createHash("sha1").update(String(file)).digest("hex") + ".state");
const gameBase = (file) => path.basename(String(file)).replace(/\.[^.]+$/, "");
function keepResume(job, src) {
  if (job.test) return Promise.resolve(false);
  const dest = resumeFile(job.account, job.sys, job.file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  return dockerCall(["cp", `${STREAM_SYSTEMS[job.sys].container}:${src}`, dest + ".tmp"]).then((r) => {
    if (r.error) { console.log(`stream resume: ${job.sys} copy failed`); return false; }
    fs.renameSync(dest + ".tmp", dest);
    fs.writeFileSync(dest.replace(/\.state$/, ".json"), JSON.stringify({ at: Date.now(), name: job.name, device: job.device || null }));
    console.log(`stream resume: kept ${job.sys} ${job.account} ${String(job.name).slice(0, 60)}`);
    return true;
  });
}
// Before the emulator is stopped (hotkey emulators).
async function streamResumeBefore(cfg, job) {
  const r = job && STREAM_RESUME[job.sys];
  if (!r || r.kind !== "hotkey" || !job.spawned || job.resumeKept) return;
  const t0 = Math.floor(Date.now() / 1000);
  const out = await dockerCall(["exec", cfg.container, "bash", "-c",
    `DISPLAY=:20 xdotool key ${r.key}; for i in $(seq 1 40); do f=$(ls -t ${r.dir}/*.s01 2>/dev/null | head -1); ` +
    `if [ -n "$f" ] && [ $(stat -c %Y "$f") -ge ${t0} ]; then a=$(stat -c %s "$f"); sleep 0.6; ` +
    `if [ "$a" = "$(stat -c %s "$f")" ]; then mv "$f" /tmp/rv-resume-out.state; echo ok; exit 0; fi; fi; sleep 0.3; done; echo none`]);
  if (String(out.stdout || "").trim() === "ok") job.resumeKept = await keepResume(job, "/tmp/rv-resume-out.state");
  else console.log(`stream resume: ${job.sys} save-state key gave no file`);
}
// After it stopped (emulators that save on exit). Always clears their file.
async function streamResumeAfter(cfg, job) {
  const r = job && STREAM_RESUME[job.sys];
  if (!r || r.kind !== "auto") return;
  if (job.spawned && !job.resumeKept) {
    const found = await dockerCall(["exec", cfg.container, "bash", "-c", `cd ${r.dir} 2>/dev/null && f=$(ls -t ${r.find(job)} 2>/dev/null | head -1) && [ -s "$f" ] && cp "$f" /tmp/rv-resume-out.state && echo ok`]);
    if (String(found.stdout || "").trim() === "ok") job.resumeKept = await keepResume(job, "/tmp/rv-resume-out.state");
  }
  await dockerCall(["exec", cfg.container, "bash", "-c", `rm -f ${r.dir}/${r.clean}`]);
}
function resumeInfo(acct, sys, file) {
  const f = resumeFile(acct, sys, file);
  try { const st = fs.statSync(f); let m = {}; try { m = JSON.parse(fs.readFileSync(f.replace(/\.state$/, ".json"), "utf8")); } catch { /* */ }
    return { at: m.at || st.mtimeMs, device: m.device || null, size: st.size }; } catch { return null; }
}
// The first account is the owner; before profiles, the live saves were theirs.
function ownerAccountId() {
  const first = Object.values(accts().users).sort((a, b) => a.created - b.created)[0];
  return first ? first.id : null;
}
function liveSavesLabel(sys) {
  try {
    const live = JSON.parse(fs.readFileSync(path.join(STREAM_SAVES_DIR, sys, "profile.json"), "utf8")).live;
    if (live === "guest") return "guests'";
    const u = Object.values(accts().users).find((x) => x.id === live);
    return u ? `${u.display || u.name}'s` : null;
  } catch { const o = Object.values(accts().users).find((x) => x.id === ownerAccountId()); return o ? `${o.display || o.name}'s` : null; }
}
const streamSavesTool = (args, timeout = 600000) => new Promise((resolve) => execFile("python3", ["-I", STREAM_SAVES_TOOL, ...args],
  { timeout, maxBuffer: 4 << 20 }, (error, stdout) => { let data = null; try { data = JSON.parse(stdout); } catch { /* */ } resolve({ error, data }); }));
// Snapshot label after a game: which game and which account launched it, so
// a save one person changed in a shared console is never an anonymous change.
const savesStopReason = (job) => job ? `after ${String(job.name || "a game").slice(0, 80)}${job.who ? ` · ${job.who}` : " · guest"}` : "after a game stopped";
function backupStreamSaves(container, reason, job = null) {
  if (streamSavesBusy.has(container) || !fs.existsSync(STREAM_SAVES_TOOL)) return Promise.resolve({ busy: true });
  streamSavesBusy.add(container);
  // RV-27: a boot test plays nothing; a snapshot per night would push real
  // ones out (10 kept per console). Still switch PS2/Switch back to the owner.
  const snap = job?.test ? Promise.resolve({ data: [] }) : streamSavesTool(["backup", container, reason]);
  return snap.then(async (r) => {
    const out = (r.data || []).map((x) => `${x.sys}:${x.status}`).join(" ");
    console.log(`stream saves: ${container} ${job?.test ? "no snapshot (boot test)" : out || "error " + (r.error?.message || "").slice(0, 120)}`);
    const owner = ownerAccountId();
    if (job && STREAM_PROFILE_HOME.has(job.sys) && owner) {
      const back = await streamSavesTool(["profile", job.sys, owner, "--owner", owner], 120000);
      const st = back.data?.status;
      if (st !== "same") console.log(`stream saves: ${container} back to the owner's saves: ${st || "error"} ${String(back.data?.error || "").slice(0, 120)}`);
    }
    return r;
  }).finally(() => streamSavesBusy.delete(container));
}
// 2026-12-24: the i9-12900K has 8 performance cores (CPUs 0-15 with
// hyper-threading) and 8 efficiency cores (16-23, 3.9 vs 5.1 GHz). Emulator
// threads that landed on an efficiency core ran PS2/GameCube below full
// speed. Stream emulators start pinned to the performance cores; children
// inherit it. Read from sysfs so another CPU just runs unpinned.
const STREAM_CPU_PIN = (() => {
  try {
    const p = fs.readFileSync("/sys/devices/cpu_core/cpus", "utf8").trim();
    return /^[0-9,-]+$/.test(p) ? ["taskset", "-c", p] : [];
  } catch { return []; }
})();
const dockerCall = args => new Promise(resolve => execFile("docker", args, { timeout: 10000, maxBuffer: 128 * 1024 }, (error, stdout) => resolve({ error, stdout: String(stdout || "") })));
const bigScreenUnit = "retroverse-bigscreen-session";
const userServiceCall = args => new Promise(resolve => execFile("systemctl", ["--user", ...args], {
  timeout: 15000, env: { ...process.env, XDG_RUNTIME_DIR: `/run/user/${process.getuid()}`, DBUS_SESSION_BUS_ADDRESS: `unix:path=/run/user/${process.getuid()}/bus` },
}, (error, stdout) => resolve({ error, stdout: String(stdout || "") })));
async function streamProbe(cfg) {
  if (!cfg.hostSession) return dockerCall(["exec", cfg.container, "pgrep", "-fa", cfg.killPattern]);
  // Any host session on this container counts: the idle watcher probes
  // with the container's first system (Big Screen) and must still see a PC game.
  const units = hostUnits(cfg);
  const result = await userServiceCall(["is-active", ...units]);
  const states = result.stdout.trim().split(/\s+/);
  const active = units.filter((_, i) => states[i] === "active");
  // systemctl uses exit 3/4 for an inactive/missing transient unit.
  if (!active.length) return result.error && ![3, 4].includes(result.error.code) ? { error: result.error, stdout: "" } : { error: { code: 1 }, stdout: "" };
  return { error: null, stdout: active.map((u) => `1 ${u}`).join("\n") };
}
// Host sessions share one display: stopping either stops every host unit on
// that container, so a PC game and Big Screen never run together.
const hostUnits = (cfg) => [...new Set(Object.values(STREAM_SYSTEMS).filter((c) => c.hostSession && c.container === cfg.container).map((c) => c.unit))];
// One `systemctl stop` per unit: a single call naming a unit that isn't
// loaded failed as a whole and left the other session running (2026-12-17).
const streamTerminate = (cfg, force = false) => cfg.hostSession
  ? Promise.all(hostUnits(cfg).map((u) => userServiceCall(["stop", u]))).then((r) => r.find((x) => !x.error) || r[0])
  : dockerCall(["exec", cfg.container, "pkill", force ? "-KILL" : "-TERM", "-f", cfg.killPattern]);
async function streamWaitGone(cfg, ms) {
  const end = Date.now() + ms;
  for (;;) {
    const probe = await streamProbe(cfg);
    // pgrep exit 1 = nothing matched; any other error counts as "unknown".
    const gone = cfg.hostSession ? !probe.stdout.trim() && probe.error?.code === 1
      : !streamProcessPresent(probe.stdout, cfg.killPattern) && (!probe.error || probe.error.code === 1);
    if (gone) return true;
    if (Date.now() >= end) return false;
    await streamDelay(250);
  }
}
function startHostSession(cfg, game) {
  return new Promise(resolve => execFile("systemd-run", ["--user", `--unit=${cfg.unit}`, "--collect",
    "--property=KillMode=control-group", "--property=TimeoutStopSec=8s", "/usr/bin/python3", cfg.script, ...(cfg.catalog ? [game.file] : [])], {
    timeout: 15000, env: { ...process.env, XDG_RUNTIME_DIR: `/run/user/${process.getuid()}`, DBUS_SESSION_BUS_ADDRESS: `unix:path=/run/user/${process.getuid()}/bus` },
  }, (error, stdout) => resolve({ error, stdout: String(stdout || "") })));
}
const streamDelay = ms => new Promise(resolve => setTimeout(resolve, ms));
function jobState(job, phase, message) { job.phase = phase; job.message = message; job.updated = Date.now(); }
// RV-05: watched time per stream job, for the launcher's Play history.
// start = emulator running, seen = last idle-watcher tick with a viewer on
// the stream port (10 s resolution), done = the job ended. Time nobody was
// watching (e.g. the idle wait before a stop) is not counted. Only the job
// id, which only its launcher holds, can read an entry.
const STREAM_PLAYS_FILE = path.join(DATA, "stream-plays.json");
const STREAM_PLAYS_DAYS = 14;
const streamPlays = new Map();
try {
  const raw = JSON.parse(fs.readFileSync(STREAM_PLAYS_FILE, "utf8"));
  const cut = Date.now() - STREAM_PLAYS_DAYS * 864e5;
  for (const [id, v] of Object.entries(raw || {})) if (v && v.start > cut) streamPlays.set(id, v);
} catch { /* first run */ }
let streamPlaysTimer = 0;
function saveStreamPlays() {
  if (streamPlaysTimer) return;
  streamPlaysTimer = setTimeout(() => {
    streamPlaysTimer = 0;
    const cut = Date.now() - STREAM_PLAYS_DAYS * 864e5;
    for (const [id, v] of streamPlays) if (v.start < cut || streamPlays.size > 2000) streamPlays.delete(id);
    fs.promises.writeFile(STREAM_PLAYS_FILE + ".tmp", JSON.stringify(Object.fromEntries(streamPlays)))
      .then(() => fs.promises.rename(STREAM_PLAYS_FILE + ".tmp", STREAM_PLAYS_FILE))
      .catch((e) => console.warn("stream plays not saved:", e.message));
  }, 30000);
  streamPlaysTimer.unref?.();
}
function streamPlayStart(job) {
  if (!job || job.test || streamPlays.has(job.id)) return;
  streamPlays.set(job.id, { sys: job.sys, start: Date.now(), seen: 0, done: 0 }); saveStreamPlays();
}
function streamPlaySeen(job, t) { const p = job && streamPlays.get(job.id); if (p && !p.done) { p.seen = t; saveStreamPlays(); } }
function streamPlayDone(job) { const p = job && streamPlays.get(job.id); if (p && !p.done) { p.done = Date.now(); saveStreamPlays(); } streamStatsLog(job); }
// RV-22: what the stats bar can't get from Selkies. The game's own frame
// rate = frames that changed during one second of the stream display (60 fps
// capture, small frames, mpdecimate; an idle screen counts 1, glxgears 61).
// Host CPU from /proc/stat, GPU = the busier NVIDIA card. One measurement per
// container at most every 8 s, shared by every viewer.
const hostStatsCache = new Map();
let cpuPrev = null;
function hostCpuPercent() {
  try {
    const f = fs.readFileSync("/proc/stat", "utf8").split("\n")[0].trim().split(/\s+/).slice(1).map(Number);
    const idle = f[3] + (f[4] || 0), total = f.reduce((a, b) => a + b, 0);
    const prev = cpuPrev; cpuPrev = { idle, total };
    if (!prev || total <= prev.total) return null;
    return Math.round(100 * (1 - (idle - prev.idle) / (total - prev.total)));
  } catch { return null; }
}
async function streamHostStats(cfg) {
  const hit = hostStatsCache.get(cfg.container);
  if (hit && (Date.now() - hit.t < 8000 || hit.pending)) return hit.pending || hit.value;
  const pending = (async () => {
    const grab = await dockerCall(["exec", "-e", "DISPLAY=:20", cfg.container, "timeout", "6", "sh", "-c",
      "g=$(xrandr --current 2>/dev/null | sed -n 's/.*current \\([0-9]*\\) x \\([0-9]*\\).*/\\1x\\2/p'); " +
      "ffmpeg -nostdin -hide_banner -loglevel error -f x11grab -framerate 60 -video_size ${g:-1280x720} -t 1 -i :20 " +
      "-vf 'scale=320:-2,mpdecimate=max=0:hi=200:lo=100:frac=0.1' -f framemd5 - | grep -vc '^#'"]);
    const frames = parseInt(grab.stdout, 10);
    const gpuTxt = await execText("nvidia-smi", ["--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"], 4000);
    const gpus = String(gpuTxt || "").split("\n").map((l) => parseInt(l, 10)).filter(Number.isFinite);
    return { gameFps: Number.isFinite(frames) && frames >= 0 && frames <= 120 ? frames : null,
      cpu: hostCpuPercent(), gpu: gpus.length ? Math.max(...gpus) : null };
  })();
  hostStatsCache.set(cfg.container, { t: Date.now(), pending, value: hit?.value || null });
  const value = await pending.catch(() => null);
  hostStatsCache.set(cfg.container, { t: Date.now(), value });
  return value;
}
// RV-22: one line per stream session in DATA/stream-sessions.jsonl, from the
// samples the stream page sends while its stats are on (POST /stream/stats).
const STREAM_SESSIONS_LOG = path.join(DATA, "stream-sessions.jsonl");
function streamStatsAdd(job, x) {
  const num = (v, max) => Number.isFinite(+v) && +v >= 0 && +v <= max ? +v : null;
  const fps = num(x.fps, 240), rtt = num(x.rtt, 10000), cpu = num(x.cpu, 100), gpu = num(x.gpu, 100), gameFps = num(x.gameFps, 240);
  const st = job.stats || (job.stats = { n: 0, fps: 0, fpsMin: null, rtt: 0, rttN: 0, rttMax: 0, cpuMax: 0, gpuMax: 0, game: 0, gameN: 0, gameMin: null, causes: {}, presets: {}, autoSteps: 0, device: "" });
  if (st.n >= 2000) return;
  st.n++;
  if (fps != null) { st.fps += fps; st.fpsMin = st.fpsMin == null ? fps : Math.min(st.fpsMin, fps); }
  if (rtt != null && rtt > 0) { st.rtt += rtt; st.rttN++; st.rttMax = Math.max(st.rttMax, rtt); }
  if (gameFps != null) { st.game = (st.game || 0) + gameFps; st.gameN = (st.gameN || 0) + 1; st.gameMin = st.gameMin == null ? gameFps : Math.min(st.gameMin, gameFps); }
  if (cpu != null) st.cpuMax = Math.max(st.cpuMax, cpu);
  if (gpu != null) st.gpuMax = Math.max(st.gpuMax, gpu);
  const word = (v) => String(v || "").replace(/[^a-z-]/gi, "").slice(0, 20);
  if (word(x.cause)) st.causes[word(x.cause)] = (st.causes[word(x.cause)] || 0) + 1;
  if (word(x.preset)) st.presets[word(x.preset)] = (st.presets[word(x.preset)] || 0) + 1;
  if (x.autoStep === true) st.autoSteps++;
}
function streamStatsLog(job) {
  if (job?.test) return;
  const st = job?.stats;
  if (!st || !st.n || st.logged) return;
  st.logged = true;
  const p = streamPlays.get(job.id);
  const line = { at: new Date().toISOString(), sys: job.sys, game: job.name || "", secs: p ? streamPlaySecs(p) : null, device: st.device,
    samples: st.n, fpsAvg: Math.round(st.fps / st.n), fpsMin: st.fpsMin, rttAvg: st.rttN ? Math.round(st.rtt / st.rttN) : null, rttMax: st.rttMax || null,
    gameFpsAvg: st.gameN ? Math.round(st.game / st.gameN) : null, gameFpsMin: st.gameMin ?? null,
    cpuMax: st.cpuMax, gpuMax: st.gpuMax, causes: st.causes, presets: st.presets, autoSteps: st.autoSteps };
  fs.appendFile(STREAM_SESSIONS_LOG, JSON.stringify(line) + "\n", () => {});
}
const streamPlaySecs = (p) => Math.min(43200, Math.max(0, Math.round(((p.seen || p.start) - p.start) / 1000)));

function publicJob(job) { return { id: job.id, sys: job.sys, name: job.name, phase: job.phase, message: job.message, updated: job.updated, stopped: job.stopped === true, stopping: streamSlot(STREAM_SYSTEMS[job.sys].container).stopping,
  // RV-27: the boot test waits for this before stopping a container it started.
  savesBusy: streamSavesBusy.has(STREAM_SYSTEMS[job.sys].container), playing: !!streamNowPlaying[STREAM_SYSTEMS[job.sys].container] }; }
function monitorStreamJob(job, cfg) {
  const logs = { dreamcast: "/tmp/flycast-launch.log", naomi: "/tmp/flycast-launch.log", naomi2: "/tmp/flycast-launch.log", naomigd: "/tmp/flycast-launch.log", atomiswave: "/tmp/flycast-launch.log", xbox360: "/tmp/xenia-launch.log", ps3: "/home/ubuntu/.cache/rpcs3/RPCS3.log" };
  const check = async () => {
    if (job.cancelled || latestStreamJob.get(cfg.container) !== job) return;
    const process = await streamProbe(cfg);
    if (job.cancelled || latestStreamJob.get(cfg.container) !== job) return;
    const present = streamProcessPresent(process.stdout, cfg.killPattern);
    const log = logs[job.sys] ? await dockerCall(["exec", cfg.container, "tail", "-c", "20000", logs[job.sys]]) : { stdout: "" };
    if (job.cancelled || latestStreamJob.get(cfg.container) !== job) return;
    const startupLog = job.sys === "ps3" ? await dockerCall(["exec", cfg.container, "tail", "-c", "8000", "/tmp/rpcs3-launch.log"]) : { stdout: "" };
    if (job.cancelled || latestStreamJob.get(cfg.container) !== job) return;
    const failure = streamFailure(log.stdout + "\n" + startupLog.stdout);
    // One missed process probe is not an exit: RPCS3 can restart itself while
    // it starts, and a busy container can miss one pgrep. 2026-12-15 a single
    // miss stopped a PS3 game that a relaunch then ran fine.
    job.missedProbes = present ? 0 : (job.missedProbes || 0) + 1;
    // Before "running" probes come every 0.5 s: 5 misses keeps the old ~2 s window.
    if (failure || (job.missedProbes >= (job.phase === "running" ? 2 : 5) && Date.now() - job.spawned > 8000)) {
      console.warn(`stream launch failed: ${job.sys} ${job.id} ${failure ? "log: " + failure : "process gone"}`);
      jobState(job, "failed", failure || "The emulator exited before the game could start. Try again or check this game's compatibility.");
      streamPlayDone(job);
      delete streamNowPlaying[cfg.container];
      requestStreamStop(job.sys, "failed launch", job.id);
      // Preserve the useful failure message while the stop completes.
      job.failed = true;
      return;
    }
    if (present) streamPlayStart(job);
    if (present) jobState(job, "running", "Emulator running. Check the stream for the game screen; first boots may compile shaders.");
    // Poll every 0.5 s until the emulator shows up (the page waits on it),
    // then every 2 s for failures.
    if (Date.now() - job.spawned < 120000) setTimeout(check, job.phase === "running" ? 2000 : 500).unref?.();
  };
  setTimeout(check, 400).unref?.();
}
// GPU guard. 2026-12-15 the 12 GB card ran out of video memory (a local
// Ollama model held ~8 GB) and the NVIDIA driver deadlocked the whole desktop
// until a reboot. Refuse a launch when free VRAM is below the floor, and when
// nvidia-smi does not answer (a wedged driver would hang the container start).
const STREAM_MIN_FREE_VRAM_MB = Number(process.env.SSW_MIN_FREE_VRAM_MB || 2048);
function gpuFreeMb() {
  return new Promise((resolve) => {
    execFile("nvidia-smi", ["--query-gpu=memory.free", "--format=csv,noheader,nounits"], { timeout: 4000 }, (err, out) => {
      if (err) { resolve(err.code === "ENOENT" ? Infinity : -1); return; }
      const mb = Math.max(...String(out).trim().split(/\s+/).map(Number).filter(Number.isFinite));
      resolve(Number.isFinite(mb) ? mb : -1);
    });
  });
}
// RV-38 (2026-12-24): don't start a stream the PC can't run. Each console
// is checked against the card it draws on (GL consoles moved to the stream
// card through VirtualGL, Vulkan ones on the desktop card), with an estimate
// from the RV-09 measurements: [MB at the original resolution, extra MB at
// the console's highest level]. A loaded local AI model, too many emulators
// at once and a saturated CPU also refuse. The owner can start anyway or
// unload the AI model; a console with room for the game but not for its
// graphics level starts at the original resolution instead.
const STREAM_VRAM_NEED = {
  ps3: [2500, 1200], xbox360: [2500, 1200], switch: [3000, 1100], switch2: [3000, 1100], wiiu: [2500, 0],
  gc: [1200, 400], wii: [1200, 400], ps2: [900, 300], xbox: [900, 300], n3ds: [800, 300],
  dreamcast: [600, 200], naomi: [600, 200], naomi2: [600, 200], naomigd: [600, 200], naomi_extra: [600, 200], atomiswave: [600, 200],
  bigscreen: [1200, 0], pc: [3000, 0],
};
const STREAM_ON_STREAM_GPU = new Set(["ps2", "xbox", "dreamcast", "naomi", "naomi2", "naomigd", "naomi_extra", "atomiswave"]);
const STREAM_HEAVY = new Set(["ps3", "xbox360", "switch", "switch2", "wiiu", "pc"]);
const STREAM_MAX_WEIGHT = Number(process.env.SSW_MAX_STREAM_WEIGHT || 6);
const LOCAL_AI_URLS = ["http://127.0.0.1:11436", "http://127.0.0.1:11434"];
function gpuFreeByBus() {
  return new Promise((resolve) => {
    execFile("nvidia-smi", ["--query-gpu=pci.bus_id,memory.free", "--format=csv,noheader,nounits"], { timeout: 4000 }, (err, out) => {
      if (err) { resolve(err.code === "ENOENT" ? [] : null); return; }
      resolve(String(out).trim().split("\n").map((l) => { const [bus, free] = l.split(",").map((x) => x.trim()); return { bus: bus.toLowerCase(), free: Number(free) }; })
        .filter((g) => Number.isFinite(g.free)));
    });
  });
}
async function localAiLoaded() {
  const names = [];
  for (const base of LOCAL_AI_URLS) {
    try {
      const r = await fetch(`${base}/api/ps`, { signal: AbortSignal.timeout(1500) });
      if (!r.ok) continue;
      for (const m of (await r.json()).models || []) if (m.size_vram > 0) names.push({ base, name: String(m.name || m.model), mb: Math.round(m.size_vram / 1048576) });
    } catch { /* not running */ }
  }
  return names;
}
async function unloadLocalAi() {
  for (const m of await localAiLoaded()) {
    try { await fetch(`${m.base}/api/generate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model: m.name, keep_alive: 0 }), signal: AbortSignal.timeout(15000) }); }
    catch { /* best effort */ }
  }
  await streamDelay(2000);
}
async function streamResourceCheck(sys, cfg) {
  const reasons = [];
  const gpus = await gpuFreeByBus();
  if (gpus === null) return { gpuDead: true, reasons };
  const [need, extra] = STREAM_VRAM_NEED[sys] || [800, 0];
  let lowerGraphics = false;
  if (gpus.length) {
    const streamBus = STREAM_GPU ? STREAM_GPU.pci.toLowerCase().replace(/^0000/, "") : null;
    const onStream = streamBus && STREAM_ON_STREAM_GPU.has(sys);
    const card = (onStream ? gpus.find((g) => g.bus.endsWith(streamBus)) : gpus.find((g) => !streamBus || !g.bus.endsWith(streamBus))) || gpus[0];
    // The desktop card keeps 1 GB spare: running it out of memory deadlocked
    // the whole desktop on 2026-12-15.
    const margin = onStream ? 512 : 1024;
    if (card.free < need + margin) reasons.push(`the graphics card has ${(card.free / 1024).toFixed(1)} GB free and this console needs about ${((need + margin) / 1024).toFixed(1)} GB`);
    else if (extra && card.free < need + extra + margin && GRAPHICS[sys]) lowerGraphics = true;
  }
  const ai = await localAiLoaded();
  if (ai.length && reasons.length) reasons.push(`the AI model ${ai.map((m) => `${m.name} (${(m.mb / 1024).toFixed(1)} GB)`).join(", ")} is loaded`);
  let weight = STREAM_HEAVY.has(sys) ? 2 : 1, running = 0;
  for (const [name, c] of Object.entries(STREAM_SYSTEMS)) {
    if (c.container === cfg.container || !streamNowPlaying[c.container]) continue;
    if (Object.keys(STREAM_SYSTEMS).find((k) => STREAM_SYSTEMS[k].container === c.container) !== name) continue;
    const runningSys = latestStreamJob.get(c.container)?.sys || name;
    weight += STREAM_HEAVY.has(runningSys) ? 2 : 1; running++;
  }
  if (weight > STREAM_MAX_WEIGHT) reasons.push(running === 1 ? "another game is already streaming" : `${running} other games are already streaming`);
  const load = os.loadavg()[0] / os.cpus().length;
  if (load > 0.9) reasons.push(`the processor is ${Math.round(load * 100)} % busy`);
  return { reasons, lowerGraphics, ai: ai.map((m) => m.name) };
}
// The party's live secure stream (if any) and who holds which seat, sent
// with every party update so the panel can show Ask to play / Take back.
function partyStreamJob(p) {
  if (!p) return null;
  for (const job of streamJobs.values()) {
    if (job.secure && job.phase === "running" && !job.cancelled && job.partyId === p.id
      && latestStreamJob.get(STREAM_SYSTEMS[job.sys]?.container) === job && STREAM_ACCESS.get(job.id)) return job;
  }
  return null;
}
function partyStreamInfo(p) {
  const job = partyStreamJob(p);
  if (!job) return { stream: null, seats: [] };
  const session = STREAM_ACCESS.get(job.id);
  const who = (cid) => p.members.get(cid)?.who || "Guest";
  return { stream: { sys: job.sys, name: job.name, job: job.id, ownerCid: session.ownerCid, ownerWho: who(session.ownerCid) },
    seats: STREAM_ACCESS.seats(job.id).map((x) => ({ ...x, who: who(x.cid) })) };
}
async function partyDropFromStream(p, cid) {
  const job = partyStreamJob(p);
  if (job && STREAM_ACCESS.drop(job.id, cid)) await applySelkiesTokenTable(job.sys, STREAM_ACCESS.table(job.id));
}
async function launchStreamGame(req, res, sys, body) {
  const cfg = STREAM_SYSTEMS[sys];
  if (!cfg) { jsonRes(res, 404, { error: "Unknown console." }); return; }
  const game = listStreamGames(sys).find(g => g.file === String(body?.file || ""));
  if (!game) { jsonRes(res, 400, { error: "This entry is not a prepared, readable game in this console's catalog. Refresh the library." }); return; }
  const previous = latestStreamJob.get(cfg.container);
  if (streamSavesBusy.has(cfg.container)) { jsonRes(res, 409, { error: "Saves for this console are being backed up or restored. Try again in a moment." }); return; }
  if (streamNowPlaying[cfg.container] && !body?.takeover) {
    jsonRes(res, 409, { error: "A game is already running. Refresh this console page to watch it or confirm taking over." }); return;
  }
  if (previous && ["checking", "stopping", "starting"].includes(previous.phase) && !previous.cancelled) {
    jsonRes(res, 409, { error: "A game is already starting on this console. Wait for it to finish or cancel that launch." }); return;
  }
  const id = crypto.randomBytes(12).toString("hex");
  const ownerCid = String(req.headers["x-ssw-client"] || "");
  const partyId = String(body?.party || "");
  const launcher = userByToken(req);
  const job = { id, sys, name: game.name, phase: "checking", message: "Checking game files and emulator…", updated: Date.now(), cancelled: false, ownerCid, partyId: partyId || null,
    who: launcher?.name ? String(launcher.name).slice(0, 40) : null,
    account: launcher ? launcher.id : "guest", file: game.file, device: deviceLabel(req.headers["user-agent"]) };
  if (bootTestRequest(req)) { job.test = true; job.account = "guest"; job.who = "boot test"; }
  const asyncResponse = body?.async === true;
  let ownerToken = "";
  // A secured console that was blocked at startup (its container was still
  // booting) is retried by ensureStreamSecurityReady below. Only a console
  // with no usable master token stays refused, so it never runs unsecured.
  if ((STREAM_SECURITY_BLOCKED.has(sys) && !streamMaster(sys)) || streamSecureButMissing(sys)) {
    jsonRes(res, 503, { error: "This stream is locked until its previous secure access can be cleared." }); return;
  }
  // Replacing a game on a console that is already running reuses its VRAM.
  let gfxLowered = false;
  if (!streamNowPlaying[cfg.container] && !job.test) {
    const owner = isAdmin(launcher);
    if (owner && body?.unloadAi === true) await unloadLocalAi();
    const verdict = await streamResourceCheck(sys, cfg);
    if (verdict.gpuDead) { jsonRes(res, 503, { error: "The graphics card is not responding, so the game was not started. Restart the PC if this keeps happening." }); return; }
    if (verdict.reasons.length && !(owner && body?.force === true)) {
      jsonRes(res, 503, { error: `The PC is busy: ${verdict.reasons.join("; ")}.${owner ? "" : " Try again later, or ask the host."}`,
        busy: true, reasons: verdict.reasons, canForce: owner, ai: owner ? verdict.ai : [] });
      return;
    }
    gfxLowered = verdict.lowerGraphics;
  } else if (!streamNowPlaying[cfg.container]) {
    const free = await gpuFreeMb();
    if (free < STREAM_MIN_FREE_VRAM_MB) { jsonRes(res, 503, { error: "The graphics card is busy or not responding." }); return; }
  }
  if (streamMaster(sys)) {
    if (!await ensureStreamSecurityReady(sys)) {
      jsonRes(res, 503, { error: "This stream is locked until the previous secure session can be cleared. Try again shortly." }); return;
    }
    const party = partyId && PARTY.get(partyId);
    if (!ownerCid || (partyId && (!party || !party.members.has(ownerCid)))) {
      jobState(job, "failed", "Secure streaming needs your active party membership. Rejoin the party and try again.");
      jsonRes(res, 403, { error: job.message }); return;
    }
    const previousTable = previous?.secure ? STREAM_ACCESS.table(previous.id) : null;
    const created = STREAM_ACCESS.create({ job: id, sys, ownerCid, partyId: partyId || null });
    ownerToken = created.token;
    job.secure = true;
    const applied = await applySelkiesTokenTable(sys, STREAM_ACCESS.table(id));
    if (!applied.ok) {
      if (previousTable) await applySelkiesTokenTable(sys, previousTable);
      STREAM_ACCESS.revoke(id); jobState(job, "failed", "Could not secure the stream session. The emulator was not started.");
      jsonRes(res, 503, { error: job.message }); return;
    }
    job.openUrl = issueStreamTicket(sys, id, ownerToken);
  } else job.openUrl = `${STREAM_ORIGIN}/stream/open?job=${encodeURIComponent(id)}`;
  if (previous && previous.phase === "running") {
    previous.cancelled = true;
    jobState(previous, "replaced", "Another game was started on this console. This session has ended.");
    streamPlayDone(previous);
    if (previous.secure) STREAM_ACCESS.revoke(previous.id);
  }
  streamJobs.set(id, job); latestStreamJob.set(cfg.container, job);
  // RV-39 (2026-12-24): hold the idle stopper from the moment this job is
  // the console's latest. streamArmLaunch runs only after the checks below
  // (~1-2 s), and an idle stop in that window (e.g. of an emulator the fresh
  // container's desktop had opened by itself) cancelled the new launch:
  // "stream launch failed: ps2 ... process gone".
  { const hold = streamSlot(cfg.container); hold.holdUntil = Math.max(hold.holdUntil || 0, Date.now() + STREAM_LAUNCH_HOLD_MS); hold.idleSince = 0; }
  for (const [key, value] of streamJobs) if (Date.now() - value.updated > 600000 || streamJobs.size > 200) streamJobs.delete(key);
  if (asyncResponse) jsonRes(res, 202, { ok: true, job: id, open: job.openUrl, ...(ownerToken ? { streamToken: ownerToken } : {}) });
  const fail = (message, status = 503) => {
    jobState(job, "failed", message);
    if (job.secure) void revokeStreamAccess(job);
    if (!asyncResponse && !res.writableEnded) jsonRes(res, status, { error: message });
  };
  try {
    const extra = (cfg.extraRoots || []).find(r => game.file.startsWith(r.prefix + "/"));
    const sub = extra ? game.file.slice(extra.prefix.length + 1) : game.file;
    const full = path.join(extra ? extra.hostRoot : cfg.hostRoot, sub);
    let containerPath = (extra ? extra.containerRoot : cfg.containerRoot) + "/" + sub;
    if (cfg.resolveLaunchPath) containerPath = cfg.resolveLaunchPath(containerPath, full);
    const readable = await dockerCall(["exec", cfg.container, "test", cfg.hostSession ? "-S" : "-r", cfg.hostSession ? "/tmp/.X11-unix/X20" : containerPath]);
    if (readable.error) { fail("The emulator cannot read this game. Check the ROM drive and the console's container mounts."); return; }
    if (sys === "ps3") {
      const firmware = await dockerCall(["exec", cfg.container, "test", "-r", "/home/ubuntu/.config/rpcs3/dev_flash/sys/external/liblv2.sprx"]);
      if (firmware.error) { fail("PS3 firmware is incomplete. Repair the firmware installation on the host."); return; }
    }
    if (job.cancelled) { if (!asyncResponse) fail("Launch cancelled.", 409); return; }
    streamArmLaunch(cfg.container);
    jobState(job, "stopping", "Closing the previous game and allowing saves to finish…");
    await streamResumeBefore(cfg, previous).catch(() => {});
    // 2026-12-24: wait only while the old emulator is still there (up to
    // the old fixed 3 s + 1.2 s). Every launch with nothing running lost
    // 4.2 s here.
    await streamTerminate(cfg);
    if (!await streamWaitGone(cfg, 3000)) {
      await streamTerminate(cfg, true);
      await streamWaitGone(cfg, 1200);
    }
    await streamResumeAfter(cfg, previous).catch(() => {});
    if (job.cancelled) { if (!asyncResponse) fail("Launch cancelled.", 409); return; }
    if (STREAM_PROFILE_OK.has(sys) && fs.existsSync(STREAM_SAVES_TOOL)) {
      // RV-20: swap in the launcher's own saves while no emulator runs.
      jobState(job, "starting", launcher ? "Loading your saves…" : "Loading guest saves…");
      for (let i = 0; i < 120 && streamSavesBusy.has(cfg.container); i++) await streamDelay(500);
      if (streamSavesBusy.has(cfg.container)) { fail("Saves for this console are still being backed up. Try again in a moment.", 409); return; }
      streamSavesBusy.add(cfg.container);
      let swap;
      try { swap = await streamSavesTool(["profile", sys, launcher ? launcher.id : "guest", "--owner", ownerAccountId() || "owner"], 120000); }
      finally { streamSavesBusy.delete(cfg.container); }
      const st = swap.data?.status;
      if (st !== "switched" && st !== "same") {
        console.log(`stream saves: ${cfg.container} profile ${st || "error"} ${(swap.data?.error || String(swap.error?.message || "").trim().split("\n").slice(-3).join(" | ")).slice(-300)}`);
        fail("Your saves could not be loaded, so the game was not started (nobody's save was mixed up). Try again in a moment."); return;
      }
      if (st === "switched") console.log(`stream saves: ${cfg.container} profile ${swap.data.from} -> ${swap.data.to} (filed ${swap.data.filed}, loaded ${swap.data.loaded})`);
      job.saves = launcher ? "yours" : "guest";
      if (job.cancelled) { if (!asyncResponse) fail("Launch cancelled.", 409); return; }
    }
    let resumeArg = "";
    const rz = STREAM_RESUME[sys];
    if (rz) {
      // RV-21: never leave a state for the wrong account to auto-load.
      if (rz.kind === "auto") await dockerCall(["exec", cfg.container, "bash", "-c", `rm -f ${rz.dir}/${rz.clean}`]);
      const hf = resumeFile(job.account, sys, game.file);
      if (body?.resume === true && fs.existsSync(hf)) {
        jobState(job, "starting", "Loading where you left off…");
        const dest = rz.load ? rz.load(game.file) : "/tmp/rv-resume-in.state";
        const cp = await dockerCall(["cp", hf, `${cfg.container}:${dest}`]);
        if (!cp.error) {
          await dockerCall(["exec", cfg.container, "chown", "1000:1000", dest]);
          if (rz.arg) resumeArg = rz.arg(dest.replace(/'/g, `'\\''`));
          job.resumed = true;
        }
      }
    }
    jobState(job, "starting", "Starting the emulator…");
    let gfxPre = "";
    if (GRAPHICS[sys] && !cfg.hostSession) {
      const owner = isAdmin(launcher);
      const gl = graphicsLaunch(sys, game.file, body?.fps === true && owner, owner ? body?.gfxTest : null, gfxLowered ? "default" : null);
      if (gfxLowered) job.gfxLowered = true;
      resumeArg += gl.arg; gfxPre = gl.pre; job.graphics = graphicsFor(sys, game.file);
    }
    const shellPath = containerPath.replace(/'/g, `'\\''`);
    const started = cfg.hostSession ? await startHostSession(cfg, game) : await dockerCall(["exec", cfg.container, ...STREAM_CPU_PIN, "bash", "-c", SESSION_ENV + (!gfxPre ? cfg.launch(shellPath, resumeArg) : sys === "ps2" ? cfg.launch(shellPath, resumeArg).replace(PCSX2_STREAM_SETUP, PCSX2_STREAM_SETUP + gfxPre) : gfxPre + cfg.launch(shellPath, resumeArg))]);
    if (job.cancelled) { requestStreamStop(sys, "launch cancelled", job.id); if (!asyncResponse) fail("Launch cancelled.", 409); return; }
    if (started.error) { fail("The emulator could not be started. Check that this console's streaming container is running."); return; }
    job.spawned = Date.now();
    streamNowPlaying[cfg.container] = { name: game.name, who: String(body?.who || "").slice(0, 40) || "Someone", since: now() };
    monitorStreamJob(job, cfg);
    if (!asyncResponse) jsonRes(res, 200, { ok: true, url: job.openUrl || issueStreamTicket(sys, id), job: id,
      ...(ownerToken ? { streamToken: ownerToken } : {}) });
  } catch { fail("The launch could not be completed. Refresh the library and try again."); }
}

// The desktop session autostarts every emulator, and a launched game used to
// keep running after the last person left (closing the phone app or the
// browser tab never told us). Selkies' session is one websocket per viewer,
// which is an established TCP connection on cfg.hostPort. When that stays
// at zero, quit the emulator the same way a new launch does: SIGTERM, then
// SIGKILL, so a save can flush. A launch arms a hold so the phone has time
// to open the stream before we decide nobody came.
const STREAM_IDLE_MS = 12000;
const STREAM_LAUNCH_HOLD_MS = 60000;
const streamWatch = new Map();
function streamSlot(container) {
  let s = streamWatch.get(container);
  if (!s) {
    s = { holdUntil: 0, sawViewer: false, idleSince: 0, stopping: false, quiesced: false };
    streamWatch.set(container, s);
  }
  return s;
}
function streamArmLaunch(container) {
  const s = streamSlot(container);
  s.holdUntil = Date.now() + STREAM_LAUNCH_HOLD_MS;
  s.sawViewer = false;
  s.idleSince = 0;
  s.stopping = false;
  s.quiesced = false;
}
function requestStreamStop(sys, why, expectedJob) {
  const cfg = STREAM_SYSTEMS[sys];
  if (!cfg || !ownsStreamSession(expectedJob, latestStreamJob.get(cfg.container))) return false;
  stopStreamEmulator(cfg, why || "viewer left");
  return true;
}
async function revokeStreamAccess(job) {
  if (!job?.secure) return;
  const applied = await applySelkiesTokenTable(job.sys, {});
  if (applied.ok) STREAM_ACCESS.revoke(job.id);
}
function establishedToPort(port) {
  let n = 0;
  for (const file of ["/proc/net/tcp", "/proc/net/tcp6"]) {
    let text;
    try { text = fs.readFileSync(file, "utf8"); } catch { continue; }
    for (const line of text.split("\n").slice(1)) {
      const parts = line.trim().split(/\s+/);
      if (parts.length < 4 || parts[3] !== "01") continue;
      const lp = parts[1].split(":").pop();
      if (parseInt(lp, 16) === port) n++;
    }
  }
  return n;
}
function streamContainers() {
  const out = [];
  const seen = new Set();
  for (const cfg of Object.values(STREAM_SYSTEMS)) {
    if (!cfg.hostPort || seen.has(cfg.container)) continue;
    seen.add(cfg.container);
    out.push(cfg);
  }
  return out;
}
function stopStreamEmulator(cfg, why) {
  const s = streamSlot(cfg.container);
  if (s.stopping) return;
  s.stopping = true;
  s.quiesced = true;
  const job = latestStreamJob.get(cfg.container);
  if (job) {
    job.cancelled = true;
    job.stopped = false;
    if (job.phase !== "failed") jobState(job, "stopping", "Quitting the emulator…");
  }
  console.log(`stream idle: stopping ${cfg.container} (${why})`);
  streamResumeBefore(cfg, job).catch(() => {}).then(() => streamTerminate(cfg)).then(() => {
    setTimeout(() => {
      streamTerminate(cfg, true).then(async () => {
        // 2026-12-24: one probe right after the kill was too soon for an
        // emulator that writes its quick-resume state on exit (Dolphin):
        // the stop was marked unconfirmed, nothing checked again, and the
        // console refused every launch as "already running". Re-check.
        let result, unconfirmed = true;
        for (let i = 0; i < 5; i++) {
          if (i) { await new Promise((r) => setTimeout(r, 5000)); await streamTerminate(cfg, true).catch(() => {}); }
          result = await streamProbe(cfg);
          unconfirmed = (result.error && result.error.code !== 1) || streamProcessPresent(result.stdout, cfg.killPattern);
          if (!unconfirmed) break;
        }
        if (unconfirmed) {
          if (job) jobState(job, "failed", "The emulator stop could not be confirmed. Try quitting again or check the host.");
          s.stopping = false;
          return;
        }
        delete streamNowPlaying[cfg.container];
        await streamResumeAfter(cfg, job).catch(() => {});
        backupStreamSaves(cfg.container, savesStopReason(job), job);
        streamPlayDone(job);
        if (job) {
          job.stopped = true;
          if (!job.failed && job.phase !== "failed") jobState(job, "stopped", "Emulator stopped.");
          await revokeStreamAccess(job);
        }
        s.stopping = false;
        s.idleSince = 0;
        s.sawViewer = false;
        // Brief hold so a slow exit isn't treated as a brand-new idle run.
        s.holdUntil = Date.now() + 15000;
      });
    }, 3000);
  });
}
function watchIdleStreams() {
  const t = Date.now();
  for (const cfg of streamContainers()) {
    const s = streamSlot(cfg.container);
    if (s.stopping) continue;
    let viewers = 0;
    try { viewers = establishedToPort(cfg.hostPort); } catch { continue; }
    if (viewers > 0 && !s.quiesced) {
      streamPlaySeen(latestStreamJob.get(cfg.container), t);
      s.sawViewer = true;
      s.idleSince = 0;
      s.holdUntil = 0;
      continue;
    }
    if (!s.quiesced && !s.sawViewer && t < s.holdUntil) continue;
    streamProbe(cfg).then(({ error: err, stdout }) => {
      if (s.stopping) return;
      if (err || !String(stdout || "").trim()) {
        s.idleSince = 0;
        if (streamNowPlaying[cfg.container]) {
          streamPlayDone(latestStreamJob.get(cfg.container));
          delete streamNowPlaying[cfg.container];
          streamResumeAfter(cfg, latestStreamJob.get(cfg.container)).catch(() => {});
          backupStreamSaves(cfg.container, savesStopReason(latestStreamJob.get(cfg.container)), latestStreamJob.get(cfg.container));
        }
        return;
      }
      try {
        if (!s.quiesced && establishedToPort(cfg.hostPort) > 0) {
          s.sawViewer = true;
          s.idleSince = 0;
          s.holdUntil = 0;
          return;
        }
      } catch { return; }
      const nowT = Date.now();
      if (!s.quiesced && !s.sawViewer && nowT < s.holdUntil) return;
      // A quit that the desktop session then relaunches, with nobody
      // watching, should not get another full idle wait.
      if (s.quiesced) { stopStreamEmulator(cfg, "emulator came back with nobody watching"); return; }
      if (!s.idleSince) { s.idleSince = nowT; return; }
      if (nowT - s.idleSince >= STREAM_IDLE_MS) stopStreamEmulator(cfg, "no viewers");
    });
  }
}
setInterval(watchIdleStreams, 10000).unref?.();

// ---- server-side search over docs/data/search.json ----------------------
let SEARCH = null;
function loadSearch() {
  if (SEARCH) return SEARCH;
  try { SEARCH = JSON.parse(fs.readFileSync(path.join(SITE, "data", "search.json"), "utf8")); }
  catch { SEARCH = []; }
  return SEARCH;
}
function editDist(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n || Math.abs(m - n) > 2) return 3;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= n; j++) {
      const c = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1));
      cur[j] = c;
      if (c < rowMin) rowMin = c;
    }
    if (rowMin > 2) return 3;
    prev = cur;
  }
  return prev[n];
}
function termScore(name, term) {
  const n = String(name || "").toLowerCase();
  if (n.includes(term)) return 0;
  if (term.length < 4) return 9;
  const max = term.length >= 7 ? 2 : 1;
  let best = 9;
  for (const w of n.split(/[^a-z0-9]+/)) {
    if (!w || Math.abs(w.length - term.length) > max) continue;
    const d = editDist(w, term);
    if (d < best) best = d;
  }
  return best <= max ? best : 9;
}
function rankSearch(rows, terms) {
  const scored = [];
  for (const r of rows) {
    let score = 0;
    let miss = false;
    for (const t of terms) {
      const s = termScore(r[0], t);
      if (s > 2) { miss = true; break; }
      score += s;
    }
    if (!miss) scored.push([score, r]);
  }
  scored.sort((a, b) => a[0] - b[0] || (b[1][4] || 0) - (a[1][4] || 0) || a[1][0].localeCompare(b[1][0]));
  return scored;
}
function serveSearch(req, res, u) {
  const q = (u.searchParams.get("q") || "").trim().toLowerCase();
  const limit = Math.min(300, +u.searchParams.get("limit") || 60);
  if (q.length < 2) return jsonRes(res, 200, []);
  const terms = q.split(/\s+/).filter(Boolean);
  const rows = loadSearch();
  const exact = rows.filter((r) => terms.every((t) => r[0].toLowerCase().includes(t)));
  const picked = (exact.length >= 8 ? exact.map((r) => [0, r]) : rankSearch(rows, terms)).slice(0, limit).map((x) => x[1]);
  jsonRes(res, 200, picked);
}

// ---- play stats + "playing now" ---------------------------------------
let STATS = null;
const now = () => Date.now();
function stats() {
  if (STATS) return STATS;
  try { STATS = JSON.parse(fs.readFileSync(STATS_FILE, "utf8")); }
  catch { STATS = {}; }
  STATS.plays ||= {}; STATS.sessions ||= {}; STATS.reports ||= {};
  STATS.requests ||= []; STATS.userPlays ||= {}; STATS.banner ??= null;
  STATS.invites ||= [];
  return STATS;
}
// first account created is the owner; also cfg().admins (usernames)
function isAdmin(u) {
  if (!u) return false;
  const A = accts();
  const first = Object.values(A.users).sort((a, b) => a.created - b.created)[0];
  return (first && first.id === u.id) || (Array.isArray(cfg().admins) && cfg().admins.includes(u.name));
}
let statsDirty = false;
function saveStats() {
  if (!statsDirty) return; statsDirty = false;
  try { fs.writeFileSync(STATS_FILE, JSON.stringify(stats())); } catch { /* rw */ }
}
setInterval(saveStats, 15000).unref?.();
// ---- RV-34: your progress -------------------------------------------------------
// Per account: status (playing / beaten / complete / dropped), a 1-5 rating
// and a private note per game. DATA/progress/<uid>.json, never shared.
const PROGRESS_DIR = path.join(DATA, "progress");
const PROGRESS_STATUS = new Set(["playing", "beaten", "complete", "dropped"]);
const progressFile = (uid) => path.join(PROGRESS_DIR, String(uid).replace(/[^A-Za-z0-9_-]/g, "") + ".json");
function progressRead(uid) { try { return JSON.parse(fs.readFileSync(progressFile(uid), "utf8")); } catch { return {}; } }
function progressWrite(uid, data) {
  fs.mkdirSync(PROGRESS_DIR, { recursive: true });
  const f = progressFile(uid);
  fs.writeFileSync(f + ".tmp", JSON.stringify(data)); fs.renameSync(f + ".tmp", f);
}
async function progressApi(req, res) {
  const u = userByToken(req);
  if (!u) { jsonRes(res, 401, { error: "Sign in to keep track of your games." }); return; }
  if (req.method === "GET") { jsonRes(res, 200, { games: progressRead(u.id) }); return; }
  let b = {};
  try { b = JSON.parse((await readBody(req, 8192)).toString() || "{}"); } catch { jsonRes(res, 400, { error: "Bad request." }); return; }
  const sys = String(b.sys || "").slice(0, 30), file = String(b.file || "").slice(0, 300);
  if (!sys || !file || !/^[a-z0-9_-]+$/i.test(sys)) { jsonRes(res, 400, { error: "Pick a game first." }); return; }
  const all = progressRead(u.id);
  const key = `${sys}/${file}`;
  const cur = all[key] || { sys, file, name: "", status: "", rating: 0, note: "" };
  if ("status" in b) { const st = String(b.status || ""); if (st && !PROGRESS_STATUS.has(st)) { jsonRes(res, 400, { error: "Unknown status." }); return; } if (st !== cur.status) cur.statusAt = now(); cur.status = st; }
  if ("rating" in b) { const r = Math.round(+b.rating || 0); cur.rating = r >= 1 && r <= 5 ? r : 0; }
  if ("note" in b) cur.note = String(b.note || "").slice(0, 2000);
  if (b.name) cur.name = String(b.name).slice(0, 120);
  cur.at = now();
  if (!cur.status && !cur.rating && !cur.note) delete all[key];
  else {
    if (!all[key] && Object.keys(all).length >= 5000) { jsonRes(res, 507, { error: "That's 5000 games tracked already." }); return; }
    all[key] = cur;
  }
  progressWrite(u.id, all);
  jsonRes(res, 200, { ok: true, game: all[key] || null });
}

// ---- RV-33: cheats --------------------------------------------------------------
// The libretro cheat database (buildbot assets/frontend/cheats.zip) unpacked in
// DATA/cheats/<libretro system>/<No-Intro name>.cht. GET /cheats?sys&file&name
// returns the codes for the closest file; the page hands them to EmulatorJS,
// whose Cheats menu lists them, all off.
const CHEATS_DIR = path.join(DATA, "cheats");
const CHEAT_FOLDERS = {
  atari2600: "Atari - 2600", atari5200: "Atari - 5200", atari7800: "Atari - 7800", atarijaguar: "Atari - Jaguar", atarilynx: "Atari - Lynx",
  wonderswan: "Bandai - WonderSwan", wonderswancolor: "Bandai - WonderSwan Color", colecovision: "Coleco - ColecoVision",
  fds: "Nintendo - Family Computer Disk System", gba: "Nintendo - Game Boy Advance", gbc: "Nintendo - Game Boy Color", gb: "Nintendo - Game Boy",
  dos: "DOS", pcengine: "NEC - PC Engine - TurboGrafx 16", pcfx: "NEC - PC-FX", supergrafx: "NEC - PC Engine SuperGrafx",
  ngpc: "SNK - Neo Geo Pocket Color", ngp: "SNK - Neo Geo Pocket", n64: "Nintendo - Nintendo 64", nds: "Nintendo - Nintendo DS",
  nes: "Nintendo - Nintendo Entertainment System", virtualboy: "Nintendo - Virtual Boy",
  pcecd: "NEC - PC Engine CD - TurboGrafx-CD", "tg-cd": "NEC - PC Engine CD - TurboGrafx-CD", psp: "Sony - PlayStation Portable",
  satellaview: "Nintendo - Satellaview", sega32x: "Sega - 32X", segacd: "Sega - Mega-CD - Sega CD", gamegear: "Sega - Game Gear",
  genesis: "Sega - Mega Drive - Genesis", megadrive: "Sega - Mega Drive - Genesis", mastersystem: "Sega - Master System - Mark III",
  "sg-1000": "Sega - SG-1000", psx: "Sony - PlayStation", snes: "Nintendo - Super Nintendo Entertainment System",
  neogeo: "FBNeo - Arcade Games", cps1: "FBNeo - Arcade Games", cps2: "FBNeo - Arcade Games",
};
const cheatNorm = (x) => String(x || "").toLowerCase().replace(/\s*[([].*$/, "").replace(/\s*-?\s*dis[ck]\s*\d+$/, "").replace(/[^a-z0-9]+/g, " ").trim();
const cheatIndexCache = new Map();   // folder -> { exact:Set, byNorm:Map }
function cheatIndex(folder) {
  if (cheatIndexCache.has(folder)) return cheatIndexCache.get(folder);
  let files = [];
  try { files = fs.readdirSync(path.join(CHEATS_DIR, folder)).filter((f) => f.endsWith(".cht")).map((f) => f.slice(0, -4)); } catch { /* none */ }
  const byNorm = new Map();
  for (const f of files) { const k = cheatNorm(f); if (!byNorm.has(k)) byNorm.set(k, []); byNorm.get(k).push(f); }
  const idx = { exact: new Set(files), byNorm };
  cheatIndexCache.set(folder, idx);
  return idx;
}
// Same region as the ROM first (codes are usually region-specific), then USA, World, Europe.
function cheatPick(cands, base) {
  // GoodTools tags too: (U) (NA) (JU) (E) (UE)…
  let tags = (base.match(/\(([^)]*)\)/g) || []).join(" ").toLowerCase();
  for (const m of base.matchAll(/\(([A-Z]{1,3})\)/g)) { const t = m[1];
    if (/U|NA/.test(t)) tags += " usa"; if (/J/.test(t)) tags += " japan"; if (/E/.test(t)) tags += " europe"; }
  const score = (f) => { const t = (f.match(/\(([^)]*)\)/g) || []).join(" ").toLowerCase(); let n = 0;
    for (const r of ["usa", "europe", "japan", "world", "france", "germany", "spain", "italy", "korea", "brazil"]) if (tags.includes(r) && t.includes(r)) n += 10;
    if (t.includes("usa")) n += 3; else if (t.includes("world")) n += 2; else if (t.includes("europe")) n += 1;
    if (/beta|proto|demo|hack/.test(t)) n -= 5; return n; };
  return [...cands].sort((a, b) => score(b) - score(a) || a.length - b.length)[0];
}
function parseCht(text) {
  const kv = {};
  for (const line of text.split(/\r?\n/)) { const m = line.match(/^\s*([a-z0-9_]+)\s*=\s*"?(.*?)"?\s*$/i); if (m) kv[m[1].toLowerCase()] = m[2]; }
  const n = Math.min(+kv.cheats || 0, 2000), out = [];
  for (let i = 0; i < n; i++) {
    const code = (kv[`cheat${i}_code`] || "").trim(), desc = (kv[`cheat${i}_desc`] || "").trim();
    if (code && desc && code.length <= 4000) out.push({ desc: desc.slice(0, 120), code });
  }
  return out;
}
function serveCheats(req, res, u0) {
  const sys = u0.searchParams.get("sys") || "", folder = CHEAT_FOLDERS[sys];
  if (!folder) { jsonRes(res, 200, { cheats: [] }); return; }
  const base = path.basename(String(u0.searchParams.get("file") || "")).replace(/\.[^.]+$/, "");
  const name = String(u0.searchParams.get("name") || "");
  const idx = cheatIndex(folder);
  let pick = idx.exact.has(base) ? base : null;
  if (!pick) { const c = idx.byNorm.get(cheatNorm(base)) || idx.byNorm.get(cheatNorm(name)); if (c) pick = cheatPick(c, base); }
  // "Boogerman" -> "Boogerman - A Pick and Flick Adventure": a longer title that
  // starts with the whole name (4+ letters, so "Go" can't match "Golf").
  if (!pick) {
    const k = cheatNorm(base);
    if (k.length >= 4) {
      const keys = [...idx.byNorm.keys()].filter((x) => x.startsWith(k + " ")).sort((a, b) => a.length - b.length);
      if (keys.length) pick = cheatPick(idx.byNorm.get(keys[0]), base);
    }
  }
  if (!pick) { jsonRes(res, 200, { cheats: [] }); return; }
  let text = "";
  try { text = fs.readFileSync(path.join(CHEATS_DIR, folder, pick + ".cht"), "utf8"); } catch { jsonRes(res, 200, { cheats: [] }); return; }
  jsonRes(res, 200, { source: pick, cheats: parseCht(text) });
}

// ---- RV-27: nightly boot test ---------------------------------------------------
// tools/boot-test.mjs runs on this PC. Its stream launches carry the key from
// DATA/boot-test.key (created here, readable only by this user) so they leave
// no resume snapshot, play history, session log or save snapshot behind.
const BOOT_TEST_KEY_FILE = path.join(DATA, "boot-test.key");
const BOOT_TEST_REPORT = path.join(DATA, "boot-test.json");
let BOOT_TEST_KEY = "";
try { BOOT_TEST_KEY = fs.readFileSync(BOOT_TEST_KEY_FILE, "utf8").trim(); } catch { /* create below */ }
if (!/^[a-f0-9]{48}$/.test(BOOT_TEST_KEY)) {
  BOOT_TEST_KEY = crypto.randomBytes(24).toString("hex");
  try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(BOOT_TEST_KEY_FILE, BOOT_TEST_KEY, { mode: 0o600 }); } catch { BOOT_TEST_KEY = ""; }
}
function bootTestRequest(req) {
  const got = Buffer.from(String(req.headers["x-ssw-boottest"] || ""));
  const want = Buffer.from(BOOT_TEST_KEY);
  return !!BOOT_TEST_KEY && got.length === want.length && crypto.timingSafeEqual(got, want);
}
function bootTestReport(res) {
  fs.readFile(BOOT_TEST_REPORT, "utf8", (err, txt) => {
    if (err) { jsonRes(res, 200, { report: null }); return; }
    try { jsonRes(res, 200, { report: JSON.parse(txt) }); } catch { jsonRes(res, 200, { report: null }); }
  });
}

// ---- RV-26: screenshots ------------------------------------------------------
// A private gallery per account: DATA/shots/<uid>/<id>.(jpg|png) plus index.json.
// Sharing is opt-in per picture (a random token, removable); delete unlinks.
const SHOTS_DIR = path.join(DATA, "shots");
const SHOT_MAX_BYTES = 4 * 1024 * 1024, SHOT_QUOTA = 300 * 1024 * 1024, SHOT_MAX_COUNT = 1000;
// RV-26 clips (WebM from the browser's MediaRecorder, up to ~30 s).
const CLIP_MAX_BYTES = 40 * 1024 * 1024;
const isClipUpload = (req) => /^video\/webm\b/i.test(String(req.headers["content-type"] || ""));
const SHOT_TYPES = { png: "image/png", jpg: "image/jpeg", webm: "video/webm" };
const shotDir = (uid) => path.join(SHOTS_DIR, String(uid).replace(/[^A-Za-z0-9_-]/g, ""));
function shotIndex(uid) { try { return JSON.parse(fs.readFileSync(path.join(shotDir(uid), "index.json"), "utf8")); } catch { return []; } }
function shotIndexSave(uid, list) {
  fs.mkdirSync(shotDir(uid), { recursive: true });
  const f = path.join(shotDir(uid), "index.json");
  fs.writeFileSync(f + ".tmp", JSON.stringify(list)); fs.renameSync(f + ".tmp", f);
}
const shotView = (x) => ({ id: x.id, sys: x.sys, file: x.file, name: x.name, at: x.at, size: x.size, type: x.type, w: x.w || null, h: x.h || null, share: x.share || null, from: x.from });
function imageKind(buf) {
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.length > 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "webm";
  return null;
}
// Adds a capture for uid. Returns { shot } or { error, code }.
function shotAdd(uid, buf, meta) {
  const kind = imageKind(buf);
  if (!kind) return { code: 415, error: "Only PNG or JPEG pictures, or WebM clips." };
  if (kind !== "webm" && buf.length > SHOT_MAX_BYTES) return { code: 413, error: "That picture is too big (4 MB max)." };
  const list = shotIndex(uid);
  const used = list.reduce((n, x) => n + (x.size || 0), 0);
  if (used + buf.length > SHOT_QUOTA || list.length >= SHOT_MAX_COUNT) {
    return { code: 507, error: `Your screenshot space is full (${Math.round(SHOT_QUOTA / 1048576)} MB). Delete some to make room.` };
  }
  const id = crypto.randomBytes(8).toString("hex");
  fs.mkdirSync(shotDir(uid), { recursive: true });
  fs.writeFileSync(path.join(shotDir(uid), `${id}.${kind}`), buf);
  const x = { id, type: kind, size: buf.length, at: now(), from: meta.from,
    sys: String(meta.sys || "").slice(0, 30), file: String(meta.file || "").slice(0, 300), name: String(meta.name || "").slice(0, 120) };
  list.unshift(x); shotIndexSave(uid, list);
  return { shot: shotView(x) };
}
function shotFind(token) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  let dirs = [];
  try { dirs = fs.readdirSync(SHOTS_DIR); } catch { return null; }
  for (const d of dirs) {
    const x = shotIndex(d).find((y) => y.share === token);
    if (x) return { uid: d, x };
  }
  return null;
}
function sendShot(res, uid, x, cache) {
  const f = path.join(shotDir(uid), `${x.id}.${x.type}`);
  fs.readFile(f, (err, buf) => {
    if (err) { jsonRes(res, 404, { error: "Picture not found." }); return; }
    res.writeHead(200, { "content-type": SHOT_TYPES[x.type] || "application/octet-stream", "content-length": buf.length,
      "cache-control": cache, "x-content-type-options": "nosniff" });
    res.end(buf);
  });
}
async function shotsApi(req, res, P, url) {
  // Shared pictures: anyone on the tailnet with the link.
  if (P.startsWith("/shot/") && req.method === "GET") {
    const tok = P.slice(6).replace(/\.(jpg|png|webm)$/, "");
    const hit = shotFind(tok);
    if (!hit) { jsonRes(res, 404, { error: "This picture isn't shared (or was deleted)." }); return; }
    if (url.searchParams.get("info") === "1") {
      const owner = Object.values(accts().users).find((u) => u.id === hit.uid);
      jsonRes(res, 200, { name: hit.x.name, sys: hit.x.sys, at: hit.x.at, type: hit.x.type, owner: owner ? (owner.display || owner.name) : "" }); return;
    }
    sendShot(res, hit.uid, hit.x, "private, max-age=60"); return;
  }
  const u = userByToken(req);
  if (!u) { jsonRes(res, 401, { error: "Sign in to keep screenshots." }); return; }
  if (P === "/shots" && req.method === "GET") {
    const list = shotIndex(u.id);
    jsonRes(res, 200, { shots: list.map(shotView), used: list.reduce((n, x) => n + (x.size || 0), 0), quota: SHOT_QUOTA }); return;
  }
  if (P === "/shots" && req.method === "POST") {
    let buf;
    try { buf = await readBody(req, isClipUpload(req) ? CLIP_MAX_BYTES : SHOT_MAX_BYTES); } catch { jsonRes(res, 413, { error: isClipUpload(req) ? "That clip is too big (40 MB max)." : "That picture is too big (4 MB max)." }); return; }
    const sys = url.searchParams.get("sys") || "";
    if (sys && !(playableSys(sys) || STREAM_SYSTEMS[sys])) { jsonRes(res, 400, { error: "Unknown console." }); return; }
    const r = shotAdd(u.id, buf, { sys, file: url.searchParams.get("file"), name: url.searchParams.get("name"), from: req.headers["x-ssw-client"] === "native" ? "app" : "browser" });
    jsonRes(res, r.code || 200, r.error ? { error: r.error } : { ok: true, shot: r.shot }); return;
  }
  const m = P.match(/^\/shots\/img\/([a-f0-9]{16})$/);
  if (m && req.method === "GET") {
    const x = shotIndex(u.id).find((y) => y.id === m[1]);
    if (!x) { jsonRes(res, 404, { error: "Picture not found." }); return; }
    sendShot(res, u.id, x, "private, max-age=3600"); return;
  }
  if ((P === "/shots/delete" || P === "/shots/share") && req.method === "POST") {
    let b = {};
    try { b = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { jsonRes(res, 400, { error: "Bad request." }); return; }
    const ids = new Set((Array.isArray(b.ids) ? b.ids : [b.id]).map(String));
    const list = shotIndex(u.id);
    if (P === "/shots/delete") {
      const keep = [];
      let n = 0;
      for (const x of list) {
        if (!ids.has(x.id)) { keep.push(x); continue; }
        try { fs.unlinkSync(path.join(shotDir(u.id), `${x.id}.${x.type}`)); } catch { /* already gone */ }
        n++;
      }
      shotIndexSave(u.id, keep);
      jsonRes(res, 200, { ok: true, deleted: n }); return;
    }
    const x = list.find((y) => ids.has(y.id));
    if (!x) { jsonRes(res, 404, { error: "Picture not found." }); return; }
    x.share = b.on ? (x.share || crypto.randomBytes(18).toString("base64url")) : null;
    shotIndexSave(u.id, list);
    jsonRes(res, 200, { ok: true, shot: shotView(x) }); return;
  }
  jsonRes(res, 404, { error: "Not found." });
}
// The stream overlay posts a frame with its stream session token. Only the
// session owner can capture, and only when an account launched the game.
async function streamShot(req, res, url) {
  const sys = url.searchParams.get("sys") || "";
  const cfg = STREAM_SYSTEMS[sys];
  const job = cfg && latestStreamJob.get(cfg.container);
  if (!job || job.id !== url.searchParams.get("job") || job.stopped) { jsonRes(res, 409, { error: "No such running session." }); return; }
  if (!job.secure) { jsonRes(res, 403, { error: "Screenshots need a secure stream session." }); return; }
  const access = STREAM_ACCESS.identify(streamTokenFromRequest(req));
  if (!access || access.session.job !== job.id || access.session.sys !== sys || !access.member.owner) {
    jsonRes(res, 403, { error: "Only the person who started the game can save screenshots." }); return;
  }
  const acct = Object.values(accts().users).find((u) => u.id === job.account);
  if (!acct) { jsonRes(res, 403, { error: "Sign in to RetroVerse before starting the game to keep screenshots." }); return; }
  let buf;
  try { buf = await readBody(req, isClipUpload(req) ? CLIP_MAX_BYTES : SHOT_MAX_BYTES); } catch { jsonRes(res, 413, { error: isClipUpload(req) ? "That clip is too big (40 MB max)." : "That picture is too big (4 MB max)." }); return; }
  const r = shotAdd(acct.id, buf, { sys, file: job.file, name: job.name, from: "stream" });
  jsonRes(res, r.code || 200, r.error ? { error: r.error } : { ok: true, shot: { id: r.shot.id } });
}
// ---- RV-25: game nights ------------------------------------------------------
// A planned session (game, time, seats) shared with chosen accounts. Stored in
// DATA/game-nights.json; visible only to its host and invited accounts.
const NIGHTS_FILE = path.join(DATA, "game-nights.json");
const NIGHT_LEN = 3 * 3600e3;
let NIGHTS = null;
function nights() {
  if (!NIGHTS) { try { NIGHTS = JSON.parse(fs.readFileSync(NIGHTS_FILE, "utf8")); } catch { NIGHTS = {}; } }
  const cut = now() - 30 * 864e5;
  for (const [id, n] of Object.entries(NIGHTS)) if (n.at < cut) delete NIGHTS[id];
  return NIGHTS;
}
function saveNights() { try { fs.writeFileSync(NIGHTS_FILE, JSON.stringify(NIGHTS || {})); } catch { /* */ } }
const personOf = (u) => u && ({ id: u.id, display: u.display || u.name, avatar: u.avatar || "🎮" });
function nightView(n, u) {
  const users = accts().users, byId = (id) => personOf(Object.values(users).find((x) => x.id === id));
  const v = { id: n.id, host: byId(n.host), sys: n.sys, file: n.file, name: n.name, at: n.at, seats: n.seats, note: n.note || "",
    invited: n.invited.map(byId).filter(Boolean), going: n.going, declined: n.declined, past: n.at + NIGHT_LEN < now(),
    mine: n.host === u.id, streamed: !!STREAM_SYSTEMS[n.sys], live: null };
  if (!v.past) {
    const hs = Object.values(stats().sessions).find((x) => x.uid === n.host && x.sys === n.sys && x.file === n.file && !x.idle && now() - x.at < 90000);
    if (hs) v.live = { room: hs.room || null, since: hs.at };
  }
  return v;
}
async function nightsApi(req, res, P) {
  const u = userByToken(req);
  if (!u) { jsonRes(res, 401, { error: "Sign in to see game nights." }); return; }
  const all = nights();
  if (req.method === "GET") {
    const mine = Object.values(all).filter((n) => n.host === u.id || n.invited.includes(u.id)).map((n) => nightView(n, u));
    const upcoming = mine.filter((n) => !n.past).sort((a, b) => a.at - b.at);
    const past = mine.filter((n) => n.past).sort((a, b) => b.at - a.at).slice(0, 10);
    const people = Object.values(accts().users).filter((x) => x.id !== u.id).map(personOf);
    jsonRes(res, 200, { upcoming, past, people }); return;
  }
  let body = {};
  try { body = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { jsonRes(res, 400, { error: "Bad request." }); return; }
  if (P === "/nights") {
    const sys = String(body.sys || ""), file = String(body.file || "").slice(0, 300), at = +body.at, seats = Math.round(+body.seats || 0);
    if (!file || !(playableSys(sys) || STREAM_SYSTEMS[sys])) { jsonRes(res, 400, { error: "Pick a game first." }); return; }
    if (!Number.isFinite(at) || at < now() - 3600e3 || at > now() + 60 * 864e5) { jsonRes(res, 400, { error: "Pick a time within the next 60 days." }); return; }
    if (seats < 2 || seats > 8) { jsonRes(res, 400, { error: "Seats must be 2 to 8." }); return; }
    const ids = new Set(Object.values(accts().users).map((x) => x.id));
    const invited = [...new Set((Array.isArray(body.invite) ? body.invite : []).map(String))].filter((id) => ids.has(id) && id !== u.id).slice(0, 20);
    if (!invited.length) { jsonRes(res, 400, { error: "Invite at least one person." }); return; }
    if (Object.values(all).filter((n) => n.host === u.id && n.at + NIGHT_LEN > now()).length >= 20) { jsonRes(res, 429, { error: "You already have 20 upcoming game nights." }); return; }
    const id = crypto.randomBytes(6).toString("hex");
    all[id] = { id, host: u.id, sys, file, name: String(body.name || file).slice(0, 120), at, seats, invited, going: [u.id], declined: [],
      note: String(body.note || "").slice(0, 200), created: now() };
    saveNights();
    jsonRes(res, 200, { ok: true, night: nightView(all[id], u) }); return;
  }
  const n = all[String(body.id || "")];
  if (!n || !(n.host === u.id || n.invited.includes(u.id))) { jsonRes(res, 404, { error: "No such game night." }); return; }
  if (P === "/nights/rsvp") {
    if (n.host === u.id) { jsonRes(res, 400, { error: "You are hosting this one." }); return; }
    n.going = n.going.filter((x) => x !== u.id); n.declined = n.declined.filter((x) => x !== u.id);
    if (body.going === true) {
      if (n.going.length >= n.seats) { jsonRes(res, 409, { error: "All seats are taken." }); return; }
      n.going.push(u.id);
    } else if (body.going === false) n.declined.push(u.id);
    saveNights(); jsonRes(res, 200, { ok: true, night: nightView(n, u) }); return;
  }
  if (P === "/nights/cancel") {
    if (n.host !== u.id && !isAdmin(u)) { jsonRes(res, 403, { error: "Only the host can cancel it." }); return; }
    delete all[n.id]; saveNights(); jsonRes(res, 200, { ok: true }); return;
  }
  jsonRes(res, 404, { error: "Not found." });
}
async function playPing(req, res) {
  let body = {};
  try { body = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { /* */ }
  const s = stats();
  const u = userByToken(req);
  if (body.bye && body.cid) {
    delete s.sessions[body.cid];
    // A reload, tab close, or Android background sends this beacon. Deleting
    // the room here made the guest's next poll 404 and give up before the
    // host could reclaim the same id. Mark the host away instead; GET drops
    // the room only after a few minutes with no reclaim.
    for (const [, room] of NP_SIG) {
      if (room.host === body.cid) { room.hostGone = now(); markLive(); }
      // RV-39: a guest who closed the tab held their seat for the full 15 s
      // stale window (a newcomer waited ~16 s). Keep a 3 s grace so a reload
      // (which also sends this) gets its seat back, then free it.
      const g = (room.guests || []).find((x) => x.cid === body.cid);
      if (g) g.at = Math.min(g.at || 0, now() - NP_SEAT_STALE_MS + 3000);
    }
    statsDirty = true;
    jsonRes(res, 200, { ok: true }); return;
  }
  const key = `${body.sys}/${body.file}`;
  if (body.sys && body.file && playableSys(body.sys)) {
    const p = s.plays[key] || { sys: body.sys, file: body.file, name: body.name || body.file, count: 0, last: 0 };
    if (body.start) {
      p.count++;
      if (u) {
        const up = (s.userPlays[u.id] ||= {});
        const e = (up[key] ||= { sys: body.sys, file: body.file, name: body.name || body.file, count: 0, last: 0 });
        e.count++; e.last = now(); e.name = body.name || e.name;
      }
    }
    p.last = now(); p.name = body.name || p.name;
    s.plays[key] = p;
  }
  if (body.cid) {
    const idle = !!body.idle;
    s.sessions[body.cid] = {
      cid: body.cid,
      uid: u ? u.id : null,
      uname: u ? u.name : null,
      game: idle ? null : (body.name || null), at: now(),
      who: u ? u.display : (body.who || null),
      sys: idle ? null : (body.sys || null),
      file: idle ? null : (body.file || null),
      watch: idle ? null : (body.watch || null),
      netplay: idle ? false : !!body.netplay,
      room: idle ? null : (body.room || null),
      idle,
    };
    // Keep the host's watch party alive while they are playing (quiet watch
    // mode uploads no frames, so without this it would be pruned).
    if (!idle && body.watch && WATCH.has(body.watch)) WATCH.get(body.watch).at = now();
  }
  statsDirty = true;
  const cid = String(body.cid || "");
  const notifyKey = claimNotifyKey(cid, body.notifyKey);
  // RV-34: who else is in this netplay room right now, for the player's own
  // "played with" history. Only people in the same room see these names.
  const withNames = [];
  if (body.room && !body.idle) {
    for (const [c, x] of Object.entries(s.sessions)) {
      if (c !== cid && x.room === body.room && !x.idle && now() - x.at < 120000) withNames.push(String(x.who || "Guest").slice(0, 40));
    }
  }
  jsonRes(res, 200, { ok: true, invites: notifyKey ? invitesFor(cid, u) : [], notifyKey: notifyKey || null, with: withNames });
}
// The browser generates this and sends it on its first presence ping. Knowing
// someone's cid (it is in /play/stats) is not enough to read or dismiss their
// invites. A later ping with a different key does not replace it.
function claimNotifyKey(cid, offered) {
  if (!cid) return "";
  const s = stats();
  s.notifyKeys ||= {};
  const key = String(offered || "");
  const ok = /^[a-f0-9]{32}$/.test(key);
  if (!s.notifyKeys[cid] && ok) { s.notifyKeys[cid] = key; statsDirty = true; return key; }
  if (ok && s.notifyKeys[cid] === key) return key;
  return "";
}
function notifyHeader(req) {
  return String(req.headers["x-ssw-notify"] || "");
}
function notifyKeyMatches(cid, key) {
  const cur = stats().notifyKeys?.[cid];
  return !!(cid && cur && key && cur === key);
}
const NP_SEAT_STALE_MS = 15000;   // guests poll every 0.5 s
function turnIceServers() {
  const stun = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];
  // The coturn config is root-only (0640), and this server runs as the
  // desktop user, so reading it failed silently and every peer got STUN only
  // (no relay: phone-on-mobile-data <-> PC often never connected).
  // tools/setup-turn.sh copies the login to a user-owned file; prefer that.
  try {
    const t = JSON.parse(fs.readFileSync(path.join(DATA, "turn.json"), "utf8"));
    if (t && typeof t.user === "string" && typeof t.pass === "string" && t.user && t.pass) {
      const urls = ["turn:retroverse.tail51f9d6.ts.net:3478"];
      if (typeof t.ip === "string" && /^[0-9.]+$/.test(t.ip)) urls.push(`turn:${t.ip}:3478`);
      return [...stun, { urls, username: t.user, credential: t.pass }];
    }
  } catch { /* fall back to the coturn config */ }
  try {
    const txt = fs.readFileSync("/etc/turnserver/turnserver.conf", "utf8");
    const user = txt.match(/^user=([^:\s]+):(\S+)\s*$/m);
    if (!user) return stun;
    let host = "retroverse.tail51f9d6.ts.net";
    try {
      const ip = txt.match(/^listening-ip=(\S+)/m);
      if (ip && ip[1] && ip[1] !== "LISTEN_IP") host = ip[1];
    } catch { /* keep the tailnet name */ }
    // Prefer the tailnet name so phones can reach it; the IP is the fallback
    // the config file actually bound.
    const urls = [`turn:retroverse.tail51f9d6.ts.net:3478`, `turn:${host}:3478`];
    return [...stun, { urls, username: user[1], credential: user[2] }];
  } catch { return stun; }
}
// RV-24: game nights starting within 15 minutes (or begun in the last 5), for
// the app's background poll. Declined nights are left out.
function nightReminders(u) {
  if (!u) return [];
  const t = now();
  return Object.values(nights()).filter((n) => !n.cancelled && (n.host === u.id || n.invited.includes(u.id)) && !(n.declined || []).includes(u.id)
    && n.at <= t + 15 * 60000 && n.at >= t - 5 * 60000)
    .map((n) => ({ id: n.id, name: n.name, sys: n.sys, at: n.at, host: personOf(Object.values(accts().users).find((x) => x.id === n.host))?.display || "Someone" }));
}
function invitesFor(cid, u) {
  const cut = now() - 180000;
  return (stats().invites || []).filter((i) => i.at > cut && (
    (cid && i.to === cid) || (u && i.toUser && i.toUser === u.id)
  ));
}
function playStats(req, res) {
  const s = stats();
  const top = Object.values(s.plays).sort((a, b) => b.count - a.count).slice(0, 24)
    .map(({ sys, file, name, count }) => ({ sys, file, name, count }));
  const week = now() - 7 * 864e5;
  const trending = Object.values(s.plays).filter((p) => p.last > week)
    .sort((a, b) => b.last - a.last).slice(0, 60)
    .sort((a, b) => (b.recent || b.count) - (a.recent || a.count)).slice(0, 18)
    .map(({ sys, file, name, count }) => ({ sys, file, name, count }));
  const reported = Object.values(s.reports).filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n).slice(0, 30)
    .map(({ sys, file, name, n, issues }) => ({ sys, file, name, n, issues }));
  const cutoff = now() - 90000;
  const live = Object.values(s.sessions).filter((x) => x.at > cutoff);
  // A missing room id is not a live room. `!room` used to mark "netplay: true"
  // with room:null as joinable, so Home offered a Join that could not connect.
  const roomLive = (room) => {
    if (!room || !NP_SIG.has(room)) return false;
    const r = NP_SIG.get(room);
    // A host that pressed Exit / closed the tab is not joinable. The 90 s
    // grace kept offering Join on Home for a room nobody could link to.
    // Reopening the room (reload/background reclaim) clears hostGone.
    if (r.hostGone) return false;
    return r.at > cutoff;
  };
  const playing = live.filter((x) => x.game);
  const pack = (x) => ({
    cid: x.cid || null, uid: x.uid || null,
    who: x.who || "Someone",
    uname: x.uname || null,
    game: x.game || null,
    sys: x.sys || null, file: x.file || null,
    watch: x.watch || null, netplay: !!x.netplay && roomLive(x.room), room: roomLive(x.room) ? (x.room || null) : null, idle: !x.game,
  });
  // 2026-12-24: games streamed from this PC run in their own page, which
  // reports no presence, so a running stream never showed on Home. List
  // each running stream with its party code: Watch joins that party as a
  // watcher (the stream itself still checks party membership).
  const streams = [];
  for (const job of latestStreamJob.values()) {
    if (!job || job.phase !== "running" || job.stopped || job.stopping) continue;
    const np = streamNowPlaying[STREAM_SYSTEMS[job.sys]?.container];
    if (!np || playing.some((x) => x.game === np.name && x.sys === job.sys)) continue;
    streams.push({ cid: null, uid: null, who: np.who || "Someone", uname: null, game: np.name, sys: job.sys,
      file: null, watch: null, netplay: false, room: null, idle: false, stream: true,
      party: job.partyId && PARTY.has(job.partyId) ? job.partyId : null });
  }
  jsonRes(res, 200, { top, trending, reported, playingNow: playing.length + streams.length,
    nowPlaying: [...streams, ...playing.map(pack)].slice(0, 16),
    online: live.map(pack).slice(0, 40) });
}

async function playInvite(req, res) {
  let b = {};
  try { b = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { /* */ }
  if (!b.to || !b.sys || !b.file) return jsonRes(res, 400, { error: "need to, sys, file" });
  const u = userByToken(req);
  const s = stats();
  s.invites = (s.invites || []).filter((i) => i.at > now() - 120000);
  const inv = {
    id: crypto.randomBytes(4).toString("hex"),
    to: String(b.to), toUser: b.toUser || null, from: String(b.from || ""),
    fromName: u ? u.display : (b.fromName || "Someone"),
    sys: b.sys, file: b.file, name: b.name || b.file,
    watch: b.watch || null, room: b.room || null, np: b.np !== false,
    party: (typeof b.party === "string" && /^[0-9a-f]{4,32}$/i.test(b.party)) ? b.party : null,
    // "stream": a friend asks the player to turn on their watch party.
    kind: b.kind === "stream" ? "stream" : null,
    at: now(),
  };
  s.invites.push(inv);
  statsDirty = true;
  jsonRes(res, 200, { ok: true, id: inv.id });
}
async function playInviteAck(req, res) {
  let b = {};
  try { b = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { /* */ }
  const s = stats();
  const cid = String(b.cid || "");
  const key = notifyHeader(req) || String(b.key || "");
  if (!notifyKeyMatches(cid, key)) {
    jsonRes(res, 401, { error: "notify key required" }); return;
  }
  s.invites = (s.invites || []).filter((i) => !(i.id === b.id && i.to === cid));
  statsDirty = true;
  jsonRes(res, 200, { ok: true });
}

// ---- public profile -------------------------------------------------
// RV-07: a personal list the owner chose to share read-only. The owner's
// settings.listShares maps a list key to a random id; removing it revokes.
const SHARE_LISTS = { next: "playNext", done: "shelfDone", coop: "shelfCoop" };
function sharedList(req, res, id) {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(id)) return jsonRes(res, 404, { error: "no such list" });
  for (const u of Object.values(accts().users || {})) {
    const shares = u.settings?.listShares;
    if (!shares || typeof shares !== "object") continue;
    const key = Object.keys(SHARE_LISTS).find((k) => shares[k] === id);
    if (!key) continue;
    const list = u.settings[SHARE_LISTS[key]] || {};
    const games = (Array.isArray(list.games) ? list.games : []).slice(0, 24)
      .filter((g) => g && typeof g.sys === "string" && typeof g.id === "string")
      .map((g) => ({ sys: g.sys.slice(0, 30), id: g.id.slice(0, 120), name: String(g.name || "").slice(0, 80) }));
    return jsonRes(res, 200, { title: String(list.title || "").slice(0, 40), key, owner: u.display || u.name, games });
  }
  jsonRes(res, 404, { error: "no such list" });
}
function publicProfile(req, res, name) {
  const u = accts().users[String(name || "").toLowerCase()];
  if (!u || !(u.settings && u.settings.publicProfile)) return jsonRes(res, 404, { error: "no public profile" });
  const s = stats();
  const mine = Object.values(s.userPlays[u.id] || {});
  const top = mine.sort((a, b) => b.count - a.count).slice(0, 24)
    .map(({ sys, file, name: n, count }) => ({ sys, file, name: n, count }));
  jsonRes(res, 200, {
    display: u.display || u.name, name: u.name, avatar: u.avatar || "🎮", created: u.created,
    accent: (u.settings || {}).accent || null,
    stats: { games: new Set(mine.map((p) => p.file)).size, plays: mine.reduce((a, p) => a + p.count, 0),
      systems: new Set(mine.map((p) => p.sys)).size },
    top,
  });
}

// ---- site banner (owner-set) --------------------------------------
function getBanner(req, res) {
  const b = stats().banner;
  jsonRes(res, 200, (b && (!b.until || b.until > now())) ? b : null);
}

// ---- RV-28: health ---------------------------------------------------------
const execText = (cmd, args, timeout = 8000) => new Promise((resolve) => execFile(cmd, args, { timeout, maxBuffer: 256 * 1024 },
  (error, stdout) => resolve(error ? null : String(stdout || ""))));
function diskInfo(p) {
  try { const st = fs.statfsSync(p); return { freeGB: Math.round(st.bavail * st.bsize / 1e8) / 10, totalGB: Math.round(st.blocks * st.bsize / 1e8) / 10 }; }
  catch { return null; }
}
async function adminHealth() {
  const gpuTxt = await execText("nvidia-smi", ["--query-gpu=name,temperature.gpu,utilization.gpu,memory.used,memory.total", "--format=csv,noheader,nounits"]);
  const gpus = (gpuTxt || "").trim().split("\n").filter(Boolean).map((l) => {
    const [name, temp, util, used, total] = l.split(",").map((x) => x.trim());
    return { name, tempC: Math.round(+temp), util: Math.round(+util), usedMB: +used, totalMB: +total };
  });
  // The ROM folder is a symlink farm onto the NTFS drive; it is mounted when
  // a console folder inside it resolves and can be listed.
  let romMount = { ok: false, where: null, fs: null };
  try {
    const real = fs.realpathSync(path.join(ROMS, "snes"));
    fs.readdirSync(real).slice(0, 1);
    let where = null, fstype = null;
    try { const fm = JSON.parse(await execText("findmnt", ["-J", "-o", "TARGET,FSTYPE", "-T", real]) || "{}").filesystems?.[0]; where = fm?.target || null; fstype = fm?.fstype || null; } catch { /* */ }
    romMount = { ok: true, where: where || null, fs: fstype || null, disk: where ? diskInfo(where) : null };
  } catch { /* not mounted */ }
  const ps = await execText("docker", ["ps", "--filter", "name=selkies-", "--format", "{{.Names}}|{{.Status}}"]);
  const running = new Map((ps || "").trim().split("\n").filter(Boolean).map((l) => l.split("|")));
  const containers = [...new Set(Object.values(STREAM_SYSTEMS).map((x) => x.container))].sort().map((c) => {
    const job = latestStreamJob.get(c);
    const playing = streamNowPlaying[c];
    return { container: c, running: running.has(c), status: running.get(c) || "stopped",
      playing: playing ? { name: job?.name || null, who: job?.who || "guest", since: job?.updated || null, sys: job?.sys || null } : null };
  });
  return { at: now(), gpus, saves: diskInfo(DATA), roms: romMount, containers, uptimeS: Math.round(process.uptime()) };
}

// ---- admin ---------------------------------------------------------
async function admin(req, res, action, u0) {
  const u = userByToken(req);
  if (!isAdmin(u)) return jsonRes(res, 403, { error: "not an admin" });
  const s = stats(), A = accts();
  if (action === "summary" && req.method === "GET") {
    return jsonRes(res, 200, {
      users: Object.values(A.users).map((x) => ({ name: x.name, display: x.display, avatar: x.avatar,
        created: x.created, admin: isAdmin(x), kid: x.kid || null })),
      registration: cfg().registration === "closed" ? "closed" : "open",
      requests: s.requests.filter((r) => !r.done).slice(-50).reverse(),
      reports: Object.entries(s.reports).filter(([, r]) => !r.done && r.n > 0)
        .map(([k, r]) => ({ key: k, ...r })).sort((a, b) => b.last - a.last).slice(0, 50),
      banner: s.banner,
      diskMB: dirSizeMB(DATA),
    });
  }
  // RV-28: what the PC is doing, for the admin page.
  if (action === "health" && req.method === "GET") return jsonRes(res, 200, await adminHealth());
  const body = await readBody(req, 8192).then((b) => { try { return JSON.parse(b.toString() || "{}"); } catch { return {}; } });
  if (action === "streamstop" && req.method === "POST") {
    // RV-28: stop one console's stream from the admin page (same path as the idle stop).
    const c = String(body.container || "");
    const cfg = Object.values(STREAM_SYSTEMS).find((x) => x.container === c);
    if (!cfg) return jsonRes(res, 404, { error: "Unknown stream container." });
    if (!streamNowPlaying[c] && !latestStreamJob.get(c)) return jsonRes(res, 409, { error: "Nothing is playing there." });
    stopStreamEmulator(cfg, `stopped from the admin page by ${u.name}`);
    return jsonRes(res, 200, { ok: true });
  }
  // RV-37: make an account a kids account ({name, kid:{consoles,games}}), or back (kid: null).
  if (action === "kid" && req.method === "POST") {
    const t = A.users[String(body.name || "").toLowerCase()];
    if (!t) return jsonRes(res, 404, { error: "No such account." });
    if (isAdmin(t)) return jsonRes(res, 400, { error: "An owner account can't be a kids account." });
    if (body.kid === null) delete t.kid; else { const k = cleanKid(body.kid); if (!k) return jsonRes(res, 400, { error: "Bad library." }); t.kid = k; }
    saveAccts();
    return jsonRes(res, 200, { ok: true, kid: t.kid || null });
  }
  if (action === "resolve" && req.method === "POST") {
    if (body.request != null && s.requests[body.request]) s.requests[body.request].done = true;
    if (body.report && s.reports[body.report]) s.reports[body.report].done = true;
    statsDirty = true; return jsonRes(res, 200, { ok: true });
  }
  if (action === "banner" && req.method === "POST") {
    s.banner = body.text ? { text: String(body.text).slice(0, 300), kind: body.kind || "info",
      until: body.hours ? now() + body.hours * 36e5 : 0, at: now() } : null;
    statsDirty = true; saveStats(); return jsonRes(res, 200, { ok: true, banner: s.banner });
  }
  if (action === "registration" && req.method === "POST") {
    // write to the config file
    try {
      const c = { ...cfg() }; c.registration = body.open ? "open" : "closed";
      fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(c, null, 2), { mode: 0o600 });
      configAt = 0;
      return jsonRes(res, 200, { ok: true, registration: c.registration });
    } catch (e) { return jsonRes(res, 500, { error: e.message }); }
  }
  jsonRes(res, 400, { error: "bad admin action" });
}
function dirSizeMB(d) {
  let n = 0;
  const walk = (p) => { try { for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const f = path.join(p, e.name);
    if (e.isDirectory()) walk(f); else try { n += fs.statSync(f).size; } catch { /* */ }
  } } catch { /* */ } };
  walk(d);
  return Math.round(n / 1048576);
}

// ---- report a broken game ------------------------------------------
async function gameReport(req, res) {
  let body = {};
  try { body = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { return jsonRes(res, 400, { ok: false }); }
  const sys = String(body.sys || "").slice(0, 40), file = String(body.file || "").slice(0, 300);
  const issue = String(body.issue || "won't boot").slice(0, 60);
  if (!sys || !file) return jsonRes(res, 400, { ok: false });
  const s = stats();
  const key = `${sys}/${file}`;
  const r = s.reports[key] || { sys, file, name: body.name || file, n: 0, issues: {}, last: 0, done: false };
  if (r.done && r.n > 0) { r.done = false; }   // reopen on a new report
  r.n++; r.issues[issue] = (r.issues[issue] || 0) + 1; r.last = now(); r.name = body.name || r.name;
  // RV-18: keep the last few device audio checks sent with "No sound"
  if (body.diag && typeof body.diag === "object") {
    if (JSON.stringify(body.diag).length <= 2000) r.diags = [...(r.diags || []), { t: now(), ...body.diag }].slice(-5);
  }
  s.reports[key] = r; statsDirty = true;
  const hook = cfg().discordWebhook;
  if (hook && r.n <= 3) {
    fetch(hook, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: `⚠️ **Broken game report** — ${r.name} (${sys}) · "${issue}" · ${r.n}× total` }) }).catch(() => {});
  }
  jsonRes(res, 200, { ok: true });
}

// ---- twitch live status (via decapi.me, no API key) ------------------
let twCache = { at: 0, live: false, title: "" };
async function twitchStatus(req, res) {
  const user = (cfg().twitch || "").replace(/[^\w]/g, "");
  if (!user) return jsonRes(res, 200, { configured: false, live: false });
  if (now() - twCache.at < 60000) return jsonRes(res, 200, { configured: true, ...twCache, user });
  try {
    const up = await fetch(`https://decapi.me/twitch/uptime/${user}`).then((r) => r.text());
    const live = !/offline|not live|error/i.test(up);
    let title = "";
    if (live) title = await fetch(`https://decapi.me/twitch/title/${user}`).then((r) => r.text()).catch(() => "");
    twCache = { at: now(), live, title: title.slice(0, 140) };
  } catch { twCache = { at: now(), live: false, title: "" }; }
  jsonRes(res, 200, { configured: true, ...twCache, user });
}

// ---- request-a-game -> stored + optional Discord webhook -----------
async function gameRequest(req, res) {
  let body = {};
  try { body = JSON.parse((await readBody(req, 8192)).toString() || "{}"); } catch { return jsonRes(res, 400, { ok: false }); }
  const title = String(body.title || "").trim().slice(0, 200);
  const note = String(body.note || "").trim().slice(0, 500);
  const u = userByToken(req);
  const who = (u ? u.display : String(body.who || "").trim()).slice(0, 60) || "anon";
  if (!title) return jsonRes(res, 400, { ok: false, error: "no title" });
  const s = stats();
  s.requests.push({ title, note, who, at: now(), done: false });
  if (s.requests.length > 500) s.requests = s.requests.slice(-500);
  statsDirty = true; saveStats();
  const hook = cfg().discordWebhook;
  if (hook) fetch(hook, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ content: `🎮 **Game request** from **${who}**\n> ${title}${note ? `\n> _${note}_` : ""}` }) }).catch(() => {});
  jsonRes(res, 200, { ok: true });
}

// ---- Discord invite counts (public, no auth) ------------------------
let dcCache = { at: 0, data: null };
async function discordInfo(req, res) {
  const inv = (cfg().discordInvite || "QnMc35rUdB").replace(/[^\w-]/g, "");
  if (now() - dcCache.at < 120000 && dcCache.data)
    return jsonRes(res, 200, dcCache.data);
  try {
    const j = await fetch(`https://discord.com/api/v10/invites/${inv}?with_counts=true`).then((r) => r.json());
    dcCache = { at: now(), data: {
      name: j.guild?.name || null,
      members: j.approximate_member_count || null,
      online: j.approximate_presence_count || null,
      invite: `https://discord.gg/${inv}`,
    } };
    jsonRes(res, 200, dcCache.data);
  } catch { jsonRes(res, 502, { error: "discord unreachable" }); }
}

// ---- Jellyfin proxy (config-gated) ----------------------------------
// Jellyfin 12 accepts only the Authorization header (X-Emby-Token and
// ?api_key= now get 401). Responses are piped, not buffered, so HLS segments
// and ranged video reads start at once and memory stays flat.
const JF_ONLY_GET = /^(Users(\/[^/]+\/Items(\/Resume|\/[^/]+)?)?|Items(\/[^/]+(\/Images\/.+|\/PlaybackInfo)?)?|Genres|Shows\/(NextUp|[0-9a-f]{32}\/(Seasons|Episodes))|Videos\/[^/]+\/.+|Audio\/[^/]+\/.+|System\/Info\/Public)$/;
async function jellyfinProxy(req, res, rest, u) {
  const base = cfg().jellyfinUrl || "http://127.0.0.1:8096";
  const key = cfg().jellyfinKey;
  if (!key) return jsonRes(res, 501, { error: "jellyfin not configured" });
  // The server key is an admin key: expose only what the Movies page reads
  // (and, since 3.198, TV: next up, a show's seasons and episodes).
  if (!JF_ONLY_GET.test(rest) || rest.includes("..")) { res.writeHead(404, CORS).end(); return; }
  const target = base.replace(/\/$/, "") + "/" + rest + (u.search || "");
  const ac = new AbortController();
  res.on("close", () => ac.abort());
  try {
    const headers = { authorization: `MediaBrowser Client="RetroVerse", Device="arcade-server", DeviceId="retroverse-arcade", Version="1", Token="${key}"` };
    if (req.headers.range) headers.range = req.headers.range;
    const r = await fetch(target, { method: req.method, headers, signal: ac.signal });
    const out = { ...CORS, "content-type": r.headers.get("content-type") || "application/octet-stream", "cache-control": "no-store" };
    for (const h of ["content-length", "content-range", "accept-ranges"]) if (r.headers.get(h)) out[h] = r.headers.get(h);
    res.writeHead(r.status, out);
    if (req.method === "HEAD" || !r.body) { res.end(); return; }
    Readable.fromWeb(r.body).on("error", () => res.destroy()).pipe(res);
  } catch (e) { if (!res.headersSent) res.writeHead(502, CORS).end("jellyfin unavailable"); else res.destroy(); }
}

// RetroVerse's own movie player: save the resume point for the shared
// (first non-admin) Jellyfin user so "Continue watching" works, and end the
// transcode when the player closes instead of waiting for Jellyfin's idle
// timeout.
let jfShareUser = null;
async function jellyfinProgress(id, play, ticks, played, stop) {
  const base = (cfg().jellyfinUrl || "http://127.0.0.1:8096").replace(/\/$/, ""), key = cfg().jellyfinKey;
  if (!key) return { ok: false };
  const headers = { authorization: `MediaBrowser Client="RetroVerse", Device="arcade-server", DeviceId="retroverse-arcade", Version="1", Token="${key}"`, "content-type": "application/json" };
  try {
    if (!jfShareUser) {
      const us = await (await fetch(`${base}/Users`, { headers, signal: AbortSignal.timeout(5000) })).json();
      jfShareUser = (us.find((u) => !u.Policy?.IsAdministrator) || us[0] || {}).Id || null;
    }
    if (jfShareUser && (ticks != null || played)) {
      await fetch(`${base}/UserItems/${id}/UserData?userId=${jfShareUser}`, { method: "POST", headers, signal: AbortSignal.timeout(5000),
        body: JSON.stringify(played ? { Played: true, PlaybackPositionTicks: 0 } : { PlaybackPositionTicks: Math.max(0, Math.floor(ticks)) }) });
    }
    if (stop) await fetch(`${base}/Videos/ActiveEncodings?deviceId=rv-${encodeURIComponent(play)}&playSessionId=${encodeURIComponent(play)}`, { method: "DELETE", headers, signal: AbortSignal.timeout(5000) });
    return { ok: true };
  } catch { return { ok: false }; }
}

// One-entry zip, method 0 (stored). Used by the ?wrap=1 BIOS route.
const wrappedBios = new Map();
function wrapInZip(name, data) {
  const hit = wrappedBios.get(name);
  if (hit && hit.size === data.length) return hit.buf;
  const fname = Buffer.from(name, "utf8"), crc = zlib.crc32(data) >>> 0;
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0, 6); local.writeUInt16LE(0, 8); local.writeUInt32LE(0, 10);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(fname.length, 26); local.writeUInt16LE(0, 28);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
  central.writeUInt32LE(0, 8); central.writeUInt32LE(0, 12); central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(fname.length, 28);
  central.writeUInt32LE(0, 30); central.writeUInt32LE(0, 34); central.writeUInt32LE(0, 38); central.writeUInt32LE(0, 42);
  const cdOffset = 30 + fname.length + data.length, cdSize = 46 + fname.length;
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(cdSize, 12); end.writeUInt32LE(cdOffset, 16);
  const buf = Buffer.concat([local, fname, data, central, fname, end]);
  wrappedBios.set(name, { size: data.length, buf });
  return buf;
}

// ---- rate limiting + optional write token ------------------------------
const rl = new Map();   // client identity -> [timestamps]
function rateLimited(req, res, max, windowMs, scope = "default") {
  const client = String(req.headers["x-ssw-client"] || "").match(/^[a-z0-9_-]{8,80}$/i)?.[0]
    || (req.headers["x-forwarded-for"] || "").split(",")[0].trim()
    || req.socket.remoteAddress || "?";
  const key = `${scope}:${client}`;
  const t = now(), arr = (rl.get(key) || []).filter((x) => x > t - windowMs);
  if (rl.size > 5000) for (const [k, v] of rl) if (!v.some((x) => x > t - 60000)) rl.delete(k);
  // Rejected calls must not fill the window. Otherwise a JPEG watch loop
  // (same default bucket, often the same 127.0.0.1 via the local proxy)
  // locked out room create, invites, and presence for everyone.
  if (arr.length >= max) {
    rl.set(key, arr);
    res.writeHead(429, { ...CORS, "retry-after": "30" }).end("slow down");
    return true;
  }
  arr.push(t); rl.set(key, arr);
  return false;
}
function tokenOK(req) {
  const want = cfg().writeToken;
  if (!want) return true;                      // no token configured -> open (tailnet mode)
  const got = req.headers["x-ssw-token"] || new URL(req.url, "http://x").searchParams.get("t");
  return got === want;
}

function proxyToNetplay(req, res) {
  const p = http.request({
    hostname: "127.0.0.1", port: 8712, path: req.url, method: req.method,
    headers: { ...req.headers, host: "127.0.0.1:8712" },
  }, (pr) => { res.writeHead(pr.statusCode, pr.headers); pr.pipe(res); });
  p.on("error", () => { if (!res.headersSent) res.writeHead(502, CORS).end("netplay down"); });
  req.pipe(p);
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, { ...CORS, "access-control-max-age": "86400" }).end(); return; }

  {
    const u0 = new URL(req.url, "http://x");
    const P = u0.pathname;

    // same-origin netplay (websocket on :443). Cross-port :8712 often falls
    // back to HTTP polling and inputs arrive seconds late.
    if (P.startsWith("/socket.io") || (P === "/list" && u0.searchParams.has("game_id"))) {
      proxyToNetplay(req, res); return;
    }

    // ---- auth ----
    if (P === "/auth/register" && req.method === "POST") { if (rateLimited(req, res, 10, 60000, "auth")) return; authRegister(req, res); return; }
    if (P === "/auth/login" && req.method === "POST") { if (rateLimited(req, res, 12, 60000, "auth")) return; authLogin(req, res); return; }
    if (P === "/auth/me" && req.method === "GET") { authMe(req, res); return; }
    if (P === "/auth/update" && req.method === "POST") { if (rateLimited(req, res, 20, 60000)) return; authUpdate(req, res); return; }
    const pp = P.match(/^\/u\/([^/]+)$/);
    if (pp && req.method === "GET") { publicProfile(req, res, decodeURIComponent(pp[1])); return; }
    const lm = P.match(/^\/lists\/([^/]+)$/);
    if (lm && req.method === "GET") { if (rateLimited(req, res, 60, 60000, "lists")) return; sharedList(req, res, decodeURIComponent(lm[1])); return; }
    if (P === "/banner" && req.method === "GET") { getBanner(req, res); return; }
    const am = P.match(/^\/admin\/([a-z]+)$/);
    if (am) { if (rateLimited(req, res, 60, 60000)) return; admin(req, res, am[1], u0); return; }

    // ---- health check (for app recovery probe) ----
    // Big Screen page badge: can a PS4 game start right now? rv-ps4 refuses
    // under RV_PS4_MIN_FREE_MB (6000) free on the desktop card, and Big Screen
    // itself takes ~1.2 GB more when it isn't running yet.
    if (P === "/stream/ps4-ready" && req.method === "GET") {
      const gpus = await gpuFreeByBus();
      if (!gpus || !gpus.length) { jsonRes(res, 200, { known: false }); return; }
      const streamBus = STREAM_GPU ? STREAM_GPU.pci.toLowerCase().replace(/^0000/, "") : null;
      const card = gpus.find((g) => !streamBus || !g.bus.endsWith(streamBus)) || gpus[0];
      const bsOn = !!streamNowPlaying[STREAM_SYSTEMS.bigscreen?.container];
      const need = 6000 + (bsOn ? 0 : STREAM_VRAM_NEED.bigscreen[0]);
      jsonRes(res, 200, { known: true, ready: card.free >= need, freeMb: card.free, needMb: need });
      return;
    }
    if (P === "/health" && req.method === "GET") {
      jsonRes(res, 200, { ok: true, uptime: Math.floor(process.uptime()), timestamp: now() });
      return;
    }

    // ---- WebRTC netplay signalling ----
    if (P === "/np/health" && req.method === "GET") { jsonRes(res, 200, { ok: true, rooms: NP_SIG.size }); return; }
    if (P === "/np/room" && req.method === "POST") {
      if (rateLimited(req, res, 30, 60000, "np")) return;
      let b = {};
      try { b = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { /* */ }
      // `reuse` lets a host that reloaded/backgrounded reclaim the same room id
      // (guests keep polling it). Any other value gets a fresh id.
      const reuse = (typeof b.reuse === "string" && /^[0-9a-f]{4,32}$/i.test(b.reuse)) ? b.reuse : null;
      let id = reuse || crypto.randomBytes(4).toString("hex");
      const prev = NP_SIG.get(id);
      const cid = String(b.cid || "");
      // Someone else's id must not wipe a live room.
      if (reuse && prev && prev.host && cid && prev.host !== cid) id = crypto.randomBytes(4).toString("hex");
      const existing = NP_SIG.get(id);
      const party = (typeof b.party === "string" && /^[0-9a-f]{4,32}$/i.test(b.party)) ? b.party : null;
      if (existing && (!existing.host || existing.host === cid)) {
        // Keep `n`. Resetting it to 0 made every new offer n=1, which a guest
        // still polling at after=40 never received — "Continue hosting" looked
        // up and Player 2 stayed on Connecting forever.
        existing.host = cid;
        existing.guest = "";
        existing.guestAt = 0;
        existing.hostGone = 0;
        existing.sys = b.sys;
        existing.file = b.file;
        existing.name = b.name || existing.name || "Game";
        existing.party = party;
        existing.watch = !!b.watch;
        existing.msgs = [];
        existing.guests = [];
        existing.guest = "";
        existing.at = now();
        markLive();
        jsonRes(res, 200, { id }); return;
      }
      NP_SIG.set(id, { id, host: cid, guest: "", guests: [], guestAt: 0, hostGone: 0, sys: b.sys, file: b.file, name: b.name || "Game",
        party, watch: !!b.watch, n: 0, msgs: [], at: now() });
      markLive();
      jsonRes(res, 200, { id }); return;
    }
    if (P === "/np/sig" && req.method === "POST") {
      let b = {};
      try { b = JSON.parse((await readBody(req, 65536)).toString() || "{}"); } catch { /* */ }
      const r = NP_SIG.get(b.room);
      if (!r) { jsonRes(res, 404, { error: "no room" }); return; }
      const from = String(b.from || "");
      const to = (typeof b.to === "string" && b.to) ? String(b.to).slice(0, 80) : null;
      // Up to 3 guests (players 2-4). The first one stays `guest` so a
      // two-player session is unchanged. Later arrivals get their own slot
      // and only receive offers addressed to them. Watch rooms have no slot.
      if (from && from !== r.host && !r.watch) {
        r.guests ||= [];
        let g = r.guests.find((x) => x.cid === from);
        // A seat whose device stopped polling (tab killed, phone died) used
        // to be held forever, so the next person was refused as a 5th
        // player. Free silent seats only when someone actually needs one.
        if (!g && r.guests.length >= 3) r.guests = r.guests.filter((x) => now() - (x.at || 0) < NP_SEAT_STALE_MS);
        if (!g && r.guests.length < 3) {
          const used = new Set(r.guests.map((x) => x.slot));
          const slot = [1, 2, 3].find((n) => !used.has(n));
          g = { cid: from, slot, at: now() };
          r.guests.push(g);
        }
        if (!g) { jsonRes(res, 200, { ok: false, error: "room full" }); return; }
        g.at = now();
        // Player 2 is whoever holds slot 1, so a replaced Player 2 hands the
        // primary link to the newcomer instead of the dead device.
        { const p1 = r.guests.find((x) => x.slot === 1); r.guest = p1 ? p1.cid : ""; }
        if (r.guest === from) r.guestAt = now();
      }
      // A signal is not the host coming back. Exit already said they left;
      // a late offer must not clear that. Reopening the room does.
      r.n++; r.at = now();
      r.msgs.push({ n: r.n, from, to, payload: b.payload });
      markLive();
      if (r.msgs.length > 160) r.msgs.splice(0, r.msgs.length - 80);
      jsonRes(res, 200, { ok: true, n: r.n }); return;
    }
    if (P === "/np/sig" && req.method === "GET") {
      const room = u0.searchParams.get("room");
      const cid = u0.searchParams.get("cid");
      const after = +u0.searchParams.get("after") || 0;
      const r = NP_SIG.get(room);
      if (!r) { jsonRes(res, 404, { error: "no room" }); return; }
      if (r.hostGone && cid !== r.host && now() - r.hostGone > 10 * 60 * 1000) {
        NP_SIG.delete(room); jsonRes(res, 404, { error: "room expired" }); return;
      }
      if (r.at < now() - 30 * 60 * 1000) { NP_SIG.delete(room); jsonRes(res, 404, { error: "room expired" }); return; }
      // Any successful poll is a live participant, including watchers that
      // omit cid. Otherwise the room expired 30 min after the last POST
      // even while people were still connected.
      r.at = now();
      const guests = r.guests || [];
      const me = guests.find((g) => g.cid === cid);
      if (me) me.at = now();   // polling is presence; only stale seats get freed
      // Host sees every guest. Player 2 still receives the original untargeted
      // offer. Players 3 and 4, and each spectator, only receive messages
      // addressed to them so one person's answer cannot reset another's link.
      let msgs;
      if (r.watch) {
        if (cid === r.host) msgs = r.msgs.filter((m) => m.n > after && m.from !== r.host && (!m.to || m.to === cid));
        else if (cid) msgs = r.msgs.filter((m) => m.n > after && m.from === r.host && (!m.to || m.to === cid));
        else msgs = r.msgs.filter((m) => m.n > after);
      } else if (cid === r.host) {
        msgs = r.msgs.filter((m) => m.n > after && m.from !== r.host && (!m.to || m.to === r.host));
      } else if (cid && r.host) {
        const extra = me && me.slot > 1;
        msgs = r.msgs.filter((m) => m.n > after && m.from === r.host && (extra ? m.to === cid : (!m.to || m.to === cid)));
      } else msgs = r.msgs.filter((m) => m.n > after);
      jsonRes(res, 200, { host: r.host, guest: r.guest, sys: r.sys, file: r.file, name: r.name,
        party: r.party || null, slot: me ? me.slot : (cid === r.host ? 0 : null),
        hostGone: r.hostGone ? Math.max(1, now() - r.hostGone) : 0,
        full: !r.watch && !me && cid !== r.host && guests.length >= 3
          && guests.every((g) => now() - (g.at || 0) < NP_SEAT_STALE_MS),
        guests: guests.map((g) => ({ cid: g.cid, slot: g.slot })),
        after: r.n, msgs });
      return;
    }
    if (P === "/np/ice" && req.method === "GET") {
      jsonRes(res, 200, { iceServers: turnIceServers() });
      return;
    }

    // ---- party rooms (multi-peer calls; survive client disconnects) ----
    if (P === "/party" && req.method === "POST") {
      if (rateLimited(req, res, 30, 60000, "party")) return;
      let b = {};
      try { b = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { /* */ }
      const u = userByToken(req);
      // Reuse an existing id (join) or mint a new room (create). A code that
      // is not a live party must 404 — minting a fresh id made "join" land
      // the friend alone in an empty room.
      const want = (typeof b.id === "string" && /^[0-9a-f]{4,32}$/i.test(b.id)) ? b.id : null;
      if (want && !PARTY.has(want)) { jsonRes(res, 404, { error: "no party" }); return; }
      const id = want || crypto.randomBytes(4).toString("hex");
      if (!PARTY.has(id)) {
        PARTY.set(id, { id, name: String(b.name || "Party").slice(0, 40), owner: b.cid || "",
          n: 0, msgs: [], members: new Map(), at: now() });
      }
      const p = PARTY.get(id);
      const cid = String(b.cid || "");
      p.turns ||= [];
      if (cid) { p.members.set(cid, { cid, uid: u ? u.id : null, uname: u ? u.name : null,
        who: u ? u.display : String(b.who || "Guest").slice(0, 40), at: now(),
        muted: !!b.muted, watcher: !!b.watcher,
        // one id per page load: a reloaded member is a new session, so the
        // others replace their old link at once instead of waiting it out
        sess: /^[0-9a-z]{4,24}$/i.test(String(b.sess || "")) ? String(b.sess) : "" }); markLive(); }
      p.at = now();
      markLive();
      prunePartyTurns(p);
      jsonRes(res, 200, { id, name: p.name, owner: p.owner, members: [...p.members.values()], turns: p.turns, ...partyStreamInfo(p) }); return;
    }
    if (P === "/party/ping" && req.method === "POST") {
      let b = {};
      try { b = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { /* */ }
      const p = PARTY.get(b.id);
      if (!p) { jsonRes(res, 404, { error: "no party" }); return; }
      const cid = String(b.cid || "");
      const m = p.members.get(cid);
      // Do not re-insert here. A ping has no display name or listener flag;
      // inventing a member made pruned listeners come back as nameless
      // talkers. The client sees itself missing and POSTs /party again.
      if (m) { m.at = now(); if (typeof b.muted === "boolean") m.muted = b.muted; }
      p.at = now();
      prunePartyTurns(p);
      jsonRes(res, 200, { id: p.id, name: p.name, owner: p.owner, members: [...p.members.values()], turns: p.turns, ...partyStreamInfo(p) }); return;
    }
    if (P === "/party/leave" && req.method === "POST") {
      let b = {};
      try { b = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { /* */ }
      const p = PARTY.get(b.id);
      if (p) {
        const cid = String(b.cid || "");
        await partyDropFromStream(p, cid).catch(() => {});
        p.members.delete(cid); cancelPartyTurn(p, cid); if (!p.members.size) PARTY.delete(p.id); markLive();
      }
      jsonRes(res, 200, { ok: true }); return;
    }
    if (P === "/party/turn" && req.method === "POST") {
      if (rateLimited(req, res, 20, 60000, "party-turn")) return;
      let b = {};
      try { b = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { return jsonRes(res, 400, { error: "bad request" }); }
      const p = PARTY.get(b.id);
      if (!p) { jsonRes(res, 404, { error: "no party" }); return; }
      const cid = String(b.cid || "");
      if (b.action === "takeback") {
        const ownerAccess = STREAM_ACCESS.identify(streamTokenFromRequest(req));
        const job = partyStreamJob(p);
        if (!ownerAccess?.member.owner || !job || ownerAccess.session.job !== job.id) {
          jsonRes(res, 403, { error: "Only the owner of this party's active stream can take a seat back." }); return;
        }
        const before = STREAM_ACCESS.table(job.id);
        const result = STREAM_ACCESS.unseat(job.id, b.targetCid);
        if (!result) { jsonRes(res, 409, { error: "That person is not playing right now." }); return; }
        const applied = await applySelkiesTokenTable(job.sys, result.roles);
        if (!applied.ok) {
          STREAM_ACCESS.restore(job.id, before);
          jsonRes(res, 503, { error: "The stream could not take the seat back. Try again." }); return;
        }
        p.at = now(); markLive();
        jsonRes(res, 200, { ok: true, action: "takeback", turns: p.turns, ...partyStreamInfo(p) }); return;
      }
      if (b.action === "accept" || b.action === "decline") {
        const ownerAccess = STREAM_ACCESS.identify(streamTokenFromRequest(req));
        const job = [...streamJobs.values()].find(x => x.secure && x.phase === "running" && x.partyId === p.id
          && STREAM_ACCESS.get(x.id)?.ownerCid === ownerAccess?.session.ownerCid);
        if (!ownerAccess?.member.owner || !job || ownerAccess.session.job !== job.id) {
          jsonRes(res, 403, { error: "Only the owner of this party's active stream can resolve turn requests." }); return;
        }
        const turnsBefore = p.turns.slice();
        const result = resolvePartyTurn(p, { hostCid: ownerAccess.session.ownerCid,
          sessionOwnerCid: ownerAccess.session.ownerCid, targetCid: b.targetCid, action: b.action });
        if (result.error) { jsonRes(res, 403, { error: result.error }); return; }
        if (b.action === "accept") {
          // Accepting gives the guest their own gamepad seat (2-4); the
          // owner keeps Player 1. They need not have opened the stream yet:
          // their next Watch/Play ticket carries the seat.
          const before = STREAM_ACCESS.table(job.id);
          const created = !STREAM_ACCESS.members(job.id).includes(String(result.acceptedCid));
          if (!STREAM_ACCESS.viewer(job.id, result.acceptedCid, true)) { p.turns = turnsBefore; jsonRes(res, 409, { error: "That person cannot join this stream." }); return; }
          const seated = STREAM_ACCESS.seat(job.id, result.acceptedCid);
          if (seated.error) {
            if (created) STREAM_ACCESS.removeViewer(job.id, result.acceptedCid);
            p.turns = turnsBefore; jsonRes(res, 409, { error: seated.error }); return;
          }
          const applied = await applySelkiesTokenTable(job.sys, seated.roles);
          if (!applied.ok) {
            STREAM_ACCESS.restore(job.id, before);
            if (created) STREAM_ACCESS.removeViewer(job.id, result.acceptedCid);
            else STREAM_ACCESS.unseat(job.id, result.acceptedCid);
            p.turns = turnsBefore; markLive();
            jsonRes(res, 503, { error: "The stream could not add that player. Try again." }); return;
          }
          result.slot = seated.slot;
        }
        prunePartyTurns(p); p.at = now(); markLive();
        jsonRes(res, 200, { ok: true, action: b.action, acceptedCid: result.acceptedCid || null, slot: result.slot || null,
          declinedCid: result.declinedCid || null, turns: p.turns, ...partyStreamInfo(p) }); return;
      }
      const result = b.action === "request"
        ? requestPartyTurn(p, { cid, who: b.who })
        : b.action === "cancel" ? (cancelPartyTurn(p, cid), { ok: true }) : { error: "unknown action" };
      if (result.error) { jsonRes(res, 403, { error: result.error }); return; }
      prunePartyTurns(p); p.at = now(); markLive();
      jsonRes(res, 200, { turns: p.turns, ...partyStreamInfo(p) }); return;
    }
    if (P === "/party/sig" && req.method === "POST") {
      let b = {};
      try { b = JSON.parse((await readBody(req, 65536)).toString() || "{}"); } catch { /* */ }
      const p = PARTY.get(b.id);
      if (!p) { jsonRes(res, 404, { error: "no party" }); return; }
      p.n++; p.at = now();
      p.msgs.push({ n: p.n, from: String(b.from || ""), to: b.to ? String(b.to) : null, payload: b.payload });
      markLive();
      if (p.msgs.length > 400) p.msgs.splice(0, 200);
      jsonRes(res, 200, { ok: true, n: p.n }); return;
    }
    if (P === "/party/sig" && req.method === "GET") {
      const id = u0.searchParams.get("id");
      const cid = u0.searchParams.get("cid") || "";
      const after = +u0.searchParams.get("after") || 0;
      const p = PARTY.get(id);
      if (!p) { jsonRes(res, 404, { error: "no party" }); return; }
      const m = cid && p.members.get(cid);
      if (m) m.at = now();
      p.at = now();
      // Directed messages go only to the target; broadcasts to everyone else.
      const msgs = p.msgs.filter((x) => x.n > after && x.from !== cid && (!x.to || x.to === cid));
      prunePartyTurns(p);
      jsonRes(res, 200, { id: p.id, name: p.name, owner: p.owner, after: p.n,
        members: [...p.members.values()], turns: p.turns, msgs, ...partyStreamInfo(p) }); return;
    }

    // ---- lounge chat (one shared room, in memory) ----
    if (P === "/chat" && req.method === "POST") {
      if (rateLimited(req, res, 60, 60000, "chat")) return;
      let b = {};
      try { b = JSON.parse((await readBody(req, 8192)).toString() || "{}"); } catch { /* */ }
      const text = String(b.text || "").trim().slice(0, 500);
      if (!text) { jsonRes(res, 400, { error: "empty message" }); return; }
      const u = userByToken(req);
      CHAT.push({ id: crypto.randomBytes(4).toString("hex"),
        who: (u ? u.display : String(b.who || "Guest")).slice(0, 40),
        uname: u ? u.name : null,
        text, at: Date.now(), uid: u ? u.id : null });
      markLive();
      if (CHAT.length > CHAT_MAX) CHAT.splice(0, CHAT.length - CHAT_MAX);
      jsonRes(res, 200, { ok: true }); return;
    }
    if (P === "/chat" && req.method === "GET") {
      const after = +u0.searchParams.get("after") || 0;
      jsonRes(res, 200, { msgs: CHAT.filter((m) => m.at > after) }); return;
    }

    // ---- watch party (before the write-token gate; frames are jpeg, not saves) ----
    if (P === "/watch" && req.method === "POST") {
      if (rateLimited(req, res, 20, 60000, "watch")) return;
      let b = {};
      try { b = JSON.parse((await readBody(req, 4096)).toString() || "{}"); } catch { /* */ }
      const id = crypto.randomBytes(4).toString("hex");
      const u = userByToken(req);
      WATCH.set(id, { sys: b.sys || null, file: b.file || null, name: b.name || "Game",
        host: u ? u.display : (b.who || "Host"), at: now(), frame: null, ctype: "image/jpeg",
        room: (typeof b.room === "string" && /^[0-9a-f]{4,32}$/i.test(b.room)) ? b.room : null,
        party: (typeof b.party === "string" && /^[0-9a-f]{4,32}$/i.test(b.party)) ? b.party : null });
      jsonRes(res, 200, { id, url: `/#/watch/${id}` }); return;
    }
    if (P === "/watch/list" && req.method === "GET") {
      pruneWatch();
      jsonRes(res, 200, [...WATCH.entries()].filter(([, w]) => w.frame).map(([id, w]) => watchMeta(id, w)));
      return;
    }
    const wm = P.match(/^\/watch\/([a-z0-9]+)(?:\/(frame))?$/i);
    if (wm) {
      const id = wm[1], kind = wm[2];
      const w = WATCH.get(id);
      if (req.method === "PUT" && kind === "frame") {
        if (rateLimited(req, res, 500, 60000, "watchframe")) return;
        if (!w) { res.writeHead(404, CORS).end("no room"); return; }
        const chunks = []; let n = 0;
        req.on("data", (c) => {
          n += c.length;
          if (n > WATCH_MAX) { req.destroy(); res.writeHead(413, CORS).end("too big"); return; }
          chunks.push(c);
        });
        req.on("end", () => {
          if (res.writableEnded) return;
          w.frame = Buffer.concat(chunks); w.at = now();
          w.ctype = (req.headers["content-type"] || "image/jpeg").split(";")[0];
          res.writeHead(200, { ...CORS, "content-type": "application/json" }).end('{"ok":true}');
        });
        return;
      }
      if (req.method === "DELETE") {
        WATCH.delete(id); jsonRes(res, 200, { ok: true }); return;
      }
      if (!w) { res.writeHead(404, CORS).end("no room"); return; }
      if (kind === "frame" && (req.method === "GET" || req.method === "HEAD")) {
        if (!w.frame) { res.writeHead(204, CORS).end(); return; }
        res.writeHead(200, { ...CORS, "content-type": w.ctype || "image/jpeg",
          "content-length": w.frame.length, "cache-control": "no-store" });
        if (req.method === "HEAD") return res.end();
        res.end(w.frame); return;
      }
      if (req.method === "GET") { w.at = now(); jsonRes(res, 200, watchMeta(id, w)); return; }
    }

    const writeEP = req.method === "PUT" || req.method === "DELETE"
      || (req.method === "POST" && (P === "/request" || P === "/report" || P === "/stream/launch"));
    if (writeEP && rateLimited(req, res, 40, 60000)) return;
    // a valid account token also authorises writes when a writeToken is configured
    if (writeEP && !tokenOK(req) && !userByToken(req)) { res.writeHead(401, CORS).end("token required"); return; }

    if (P === "/states/list" && req.method === "GET") { statesList(req, res); return; }
    if (P === "/states/srm-list" && req.method === "GET") { srmList(req, res); return; }
    const sm = P.match(/^\/states\/([^/]+)\/(.+)$/);
    if (sm) {
      const sys = decodeURIComponent(sm[1]), rel = decodeURIComponent(sm[2].replace(/\?.*$/, ""));
      if (u0.searchParams.get("kind") === "srm") {
        if (!stateSys(sys) || rel.split(/[/\\]/).includes("..")) { res.writeHead(400, CORS).end("bad"); return; }
        if (req.method === "GET" || req.method === "HEAD") { srmGet(req, res, sys, rel, u0); return; }
        if (req.method === "PUT") { srmPut(req, res, sys, rel); return; }
        res.writeHead(405, CORS).end("no"); return;
      }
      if (req.method === "GET" || req.method === "HEAD") { stateGet(req, res, sys, rel, u0); return; }
      if (req.method === "PUT") { statePut(req, res, sys, rel, u0); return; }
      if (req.method === "DELETE") { stateDelete(req, res, sys, rel, u0); return; }
      res.writeHead(405, CORS).end("no"); return;
    }
    // POST/GET dynamic endpoints
    if (P === "/status/boot-test" && req.method === "GET") { bootTestReport(res); return; }
    if (P === "/cheats" && req.method === "GET") { if (rateLimited(req, res, 120, 60000, "cheats")) return; serveCheats(req, res, u0); return; }
    if (P === "/progress" && (req.method === "GET" || req.method === "POST")) {
      if (req.method === "POST" && rateLimited(req, res, 120, 60000, "progress")) return;
      progressApi(req, res).catch(() => jsonRes(res, 500, { error: "Progress is unavailable." }));
      return;
    }
    if (P === "/shots" || P.startsWith("/shots/") || P.startsWith("/shot/")) {
      if (req.method === "POST" && rateLimited(req, res, 30, 60000, "shots")) return;
      if (req.method !== "GET" && req.method !== "POST") { jsonRes(res, 405, { error: "Method not allowed." }); return; }
      shotsApi(req, res, P, u0).catch(() => jsonRes(res, 500, { error: "Screenshots are unavailable." }));
      return;
    }
    if (P === "/stream/shot" && req.method === "POST") {
      if (rateLimited(req, res, 20, 60000, "streamshot")) return;
      streamShot(req, res, u0).catch(() => jsonRes(res, 500, { error: "Screenshots are unavailable." }));
      return;
    }
    if (P === "/nights" || P === "/nights/rsvp" || P === "/nights/cancel") {
      if (req.method === "POST" && rateLimited(req, res, 30, 60000, "nights")) return;
      if (req.method === "GET" && P !== "/nights") { jsonRes(res, 405, { error: "POST only." }); return; }
      if (req.method !== "GET" && req.method !== "POST") { jsonRes(res, 405, { error: "Method not allowed." }); return; }
      nightsApi(req, res, P).catch(() => jsonRes(res, 500, { error: "Game nights are unavailable." }));
      return;
    }
    if (P === "/play/ping" && req.method === "POST") { if (rateLimited(req, res, 120, 60000, "presence")) return; playPing(req, res); return; }
    if (P === "/play/stats" && req.method === "GET") { playStats(req, res); return; }
    if (P === "/play/invite" && req.method === "POST") { if (rateLimited(req, res, 40, 60000, "invite")) return; playInvite(req, res); return; }
    if (P === "/play/invite/ack" && req.method === "POST") { playInviteAck(req, res); return; }
    if (P === "/play/invites" && req.method === "GET") {
      const cid = u0.searchParams.get("cid") || "";
      const key = notifyHeader(req) || u0.searchParams.get("key") || "";
      if (!notifyKeyMatches(cid, key)) { jsonRes(res, 401, { error: "notify key required", invites: [] }); return; }
      const ru = userByToken(req);
      jsonRes(res, 200, { invites: invitesFor(cid, ru), reminders: nightReminders(ru) }); return;
    }
    if (P === "/report" && req.method === "POST") { gameReport(req, res); return; }
    if (P === "/twitch/status" && req.method === "GET") { twitchStatus(req, res); return; }
    if (P === "/discord/info" && req.method === "GET") { discordInfo(req, res); return; }
    if (P === "/request" && req.method === "POST") { gameRequest(req, res); return; }
    if (P === "/search" && req.method === "GET") { serveSearch(req, res, u0); return; }
    const mc = P.match(/^\/music\/cover\/(.+)$/);
    if (mc && (req.method === "GET" || req.method === "HEAD")) { serveMusicCover(req, res, decodeURIComponent(mc[1])); return; }
    const ma = P.match(/^\/music\/art\/(.+)$/);
    if (ma && (req.method === "GET" || req.method === "HEAD")) { serveMusicArt(req, res, decodeURIComponent(ma[1])); return; }
    const ejs = P.match(/^\/emulatorjs\/(.+)$/);
    if (ejs && (req.method === "GET" || req.method === "HEAD")) { serveEjs(req, res, decodeURIComponent(ejs[1])); return; }
    const th = P.match(/^\/thumb\/(.+)$/);
    if (th && (req.method === "GET" || req.method === "HEAD")) { serveThumb(req, res, th[1]); return; }
    if (P === "/iptv/index.m3u" && (req.method === "GET" || req.method === "HEAD")) { serveIptv(req, res); return; }
    if (P === "/iptv/play" && (req.method === "GET" || req.method === "HEAD")) { if (rateLimited(req, res, 1200, 60000, "iptvplay")) return; serveIptvPlay(req, res, u0); return; }
    const strList = P.match(/^\/stream\/([^/]+)\/list$/);
    if (strList && req.method === "GET") { serveStreamList(req, res, decodeURIComponent(strList[1])); return; }
    // Fresh "who is playing" for the take-over question (page data can be minutes old).
    if (P === "/stream/graphics" && (req.method === "GET" || req.method === "POST")) {
      const handle = (sys, file, level) => {
        if (!GRAPHICS[sys]) { jsonRes(res, 404, { error: "This console has no graphics choice." }); return; }
        if (level !== undefined) {
          if (!isAdmin(userByToken(req))) { jsonRes(res, 403, { error: "Only the owner can change graphics." }); return; }
          if (!GRAPHICS[sys].levels[level]) { jsonRes(res, 400, { error: "Unknown level." }); return; }
          graphicsSet(sys, file, level);
        }
        jsonRes(res, 200, { level: graphicsFor(sys, file), levels: Object.keys(GRAPHICS[sys].levels).map((id) => ({ id, label: graphicsLabel(sys, id) })) });
      };
      if (req.method === "GET") { handle(u0.searchParams.get("sys"), u0.searchParams.get("file") || "", undefined); return; }
      readBody(req, 4096).then((buf) => { let b = {}; try { b = JSON.parse(buf.toString() || "{}"); } catch { /* */ }
        handle(String(b.sys || ""), String(b.file || ""), String(b.level || "")); }).catch(() => jsonRes(res, 400, { error: "bad body" }));
      return;
    }
    if (P === "/stream/nowplaying" && req.method === "GET") {
      const cfg = STREAM_SYSTEMS[u0.searchParams.get("sys")];
      if (!cfg) { jsonRes(res, 404, { error: "Unknown console." }); return; }
      jsonRes(res, 200, { nowPlaying: streamNowPlaying[cfg.container] || null }); return;
    }
    if (P === "/stream/game" && req.method === "GET") {
      const sys = u0.searchParams.get("sys"), cfg = STREAM_SYSTEMS[sys];
      const game = cfg && (!cfg.hostSession || cfg.catalog) && listStreamGames(sys).find(g => g.file === u0.searchParams.get("file"));
      if (!game) { jsonRes(res, 404, { error: "This game is not in the prepared streaming catalog. It may have moved or become unavailable." }); return; }
      jsonRes(res, 200, {game, nowPlaying: streamNowPlaying[cfg.container] || null}); return;
    }
    if (P === "/stream/search" && req.method === "GET") {
      const q = (u0.searchParams.get("q") || "").slice(0, 200);
      if (!q.trim()) { jsonRes(res, 200, {games: []}); return; }
      const catalogs = await discoveryCatalogs();
      jsonRes(res, 200, {games: searchStreamCatalogs(catalogs, q)}); return;
    }
    if (P === "/stream/access" && req.method === "GET") {
      const job = String(u0.searchParams.get("id") || "");
      const access = STREAM_ACCESS.identify(streamTokenFromRequest(req));
      const live = streamJobs.get(job);
      if (!access || access.session.job !== job || !live?.secure || live.phase !== "running"
        || latestStreamJob.get(STREAM_SYSTEMS[live.sys]?.container) !== live) {
        jsonRes(res, 403, { error: "Stream access denied." }); return;
      }
      jsonRes(res, 200, { sys: access.session.sys, role: access.member.role, slot: access.member.slot,
        owner: access.member.owner === true }); return;
    }
    if (P === "/stream/reconnect" && req.method === "POST") {
      let body = {};
      try { body = JSON.parse((await readBody(req, 1024)).toString() || "{}"); } catch { jsonRes(res, 400, { error: "bad request" }); return; }
      const job = streamJobs.get(String(body.job || ""));
      const access = STREAM_ACCESS.identify(streamTokenFromRequest(req));
      if (!job || !job.secure || job.phase !== "running" || latestStreamJob.get(STREAM_SYSTEMS[job.sys]?.container) !== job
        || !access || access.session.job !== job.id) {
        jsonRes(res, 403, { error: "This stream access cannot reconnect to that session." }); return;
      }
      const url = issueStreamTicket(job.sys, job.id, access.member.token);
      jsonRes(res, 200, { url }); return;
    }
    if (P === "/stream/played" && req.method === "GET") {
      const ids = String(u0.searchParams.get("ids") || "").split(",").filter((x) => /^[0-9a-f]{24}$/.test(x)).slice(0, 40);
      const plays = {};
      for (const id of ids) {
        const p = streamPlays.get(id); if (!p) continue;
        const orphan = !p.done && latestStreamJob.get(STREAM_SYSTEMS[p.sys]?.container)?.id !== id;
        plays[id] = { secs: streamPlaySecs(p), start: p.start, done: !!p.done || orphan };
      }
      jsonRes(res, 200, { plays }); return;
    }
    if (P === "/stream/job" && req.method === "GET") {
      const job = streamJobs.get(u0.searchParams.get("id"));
      if (!job) { jsonRes(res, 404, { error: "This launch has expired. Refresh the library." }); return; }
      const cfg = STREAM_SYSTEMS[job.sys];
      const until = cfg && launchHoldFromJobPoll(job, latestStreamJob.get(cfg.container), Date.now());
      if (until) {
        const slot = streamSlot(cfg.container);
        if (!slot.sawViewer && !slot.quiesced && !slot.stopping) slot.holdUntil = Math.max(slot.holdUntil || 0, until);
      }
      jsonRes(res, 200, publicJob(job)); return;
    }
    if (P === "/stream/resume" && req.method === "GET") {
      // RV-21: the caller's own resume point for one game (guests: the guest one).
      const sys = u0.searchParams.get("sys") || "", file = u0.searchParams.get("file") || "";
      if (!STREAM_RESUME[sys] || !file) { jsonRes(res, 200, { supported: false }); return; }
      const u = userByToken(req);
      jsonRes(res, 200, { supported: true, resume: resumeInfo(u ? u.id : "guest", sys, file) });
      return;
    }
    if (P === "/stream/saves" && req.method === "GET") {
      const cfg = STREAM_SYSTEMS[u0.searchParams.get("sys")];
      if (!cfg || cfg.container === "selkies-esde" && u0.searchParams.get("sys") === "pc") { jsonRes(res, 404, { error: "No save backups for this console." }); return; }
      const r = await streamSavesTool(["list", cfg.container], 30000);
      const list = r.data ? Object.values(r.data)[0] || [] : null;
      jsonRes(res, list ? 200 : 500, list ? { snapshots: list, busy: streamSavesBusy.has(cfg.container), restore: STREAM_RESTORE_OK.has(u0.searchParams.get("sys")),
        perAccount: STREAM_PROFILE_OK.has(u0.searchParams.get("sys")), live: STREAM_PROFILE_OK.has(u0.searchParams.get("sys")) ? liveSavesLabel(u0.searchParams.get("sys")) : null } : { error: "Backup list unavailable." }); return;
    }
    if (P === "/stream/saves/backup" && req.method === "POST") {
      if (rateLimited(req, res, 6, 60000, "saves")) return;
      const cfg = STREAM_SYSTEMS[u0.searchParams.get("sys")];
      if (!cfg || u0.searchParams.get("sys") === "pc") { jsonRes(res, 404, { error: "No save backups for this console." }); return; }
      if (streamNowPlaying[cfg.container]) { jsonRes(res, 409, { error: "A game is running. Saves are backed up automatically when it stops." }); return; }
      const r = await backupStreamSaves(cfg.container, "manual");
      const x = (r.data || [])[0];
      jsonRes(res, x ? 200 : r.busy ? 409 : 500, x || { error: r.busy ? "A backup is already running." : "Backup failed." }); return;
    }
    // Site restore, only for consoles that passed an in-game save -> quit ->
    // load check (SAVE-STORAGE.md gate). Owner only; refused while a game
    // runs or starts; the tool snapshots the current saves first.
    if (P === "/stream/saves/restore" && req.method === "POST") {
      if (rateLimited(req, res, 4, 60000, "saves-restore")) return;
      const sys = u0.searchParams.get("sys"), id = u0.searchParams.get("id") || "";
      const cfg = STREAM_SYSTEMS[sys];
      if (!cfg || !STREAM_RESTORE_OK.has(sys)) { jsonRes(res, 404, { error: "Restore is not available for this console yet." }); return; }
      if (!isAdmin(userByToken(req))) { jsonRes(res, 403, { error: "Only the owner can restore saves." }); return; }
      if (!/^\d{8}-\d{6}$/.test(id)) { jsonRes(res, 400, { error: "Unknown backup." }); return; }
      const job = latestStreamJob.get(cfg.container);
      if (streamNowPlaying[cfg.container] || (job && ["checking", "starting", "stopping"].includes(job.phase) && !job.cancelled)) {
        jsonRes(res, 409, { error: "A game is running on this console. Exit it, then restore." }); return;
      }
      if (streamSavesBusy.has(cfg.container)) { jsonRes(res, 409, { error: "A backup or restore is already running." }); return; }
      streamSavesBusy.add(cfg.container);
      try {
        const r = await streamSavesTool(["restore", sys, id, "--yes", "--online"], 300000);
        const x = r.data;
        console.log(`stream saves: restore ${sys} ${id} -> ${x?.status || "error"}${x?.error ? " " + x.error : ""}`);
        if (x?.status === "restored") jsonRes(res, 200, { status: "restored", id, safety: x.safety?.id || null });
        else jsonRes(res, x?.status === "refused" ? 409 : 500, { error: x?.error ? `Restore refused: ${x.error}.` : "Restore failed. Nothing was changed if the check failed." });
      } finally { streamSavesBusy.delete(cfg.container); }
      return;
    }
    if (P === "/stream/status" && req.method === "GET") {
      const cfg = STREAM_SYSTEMS[u0.searchParams.get("sys")];
      if (!cfg) { jsonRes(res, 404, { error: "Unknown console." }); return; }
      const job = latestStreamJob.get(cfg.container);
      jsonRes(res, 200, job ? publicJob(job) : { phase: streamNowPlaying[cfg.container] ? "running" : "stopped", message: streamNowPlaying[cfg.container] ? "Emulator running." : "Emulator stopped." }); return;
    }
    if (P === "/stream/art" && req.method === "GET") {
      const sys = u0.searchParams.get("sys"), file = u0.searchParams.get("file");
      if (sys !== "ps3" || !listStreamGames(sys).some(g => g.file === file)) { res.writeHead(404, CORS).end(); return; }
      try {
        const art = fs.readFileSync(path.join(STREAM_SYSTEMS.ps3.hostRoot, file, "PS3_GAME", "ICON0.PNG"));
        res.writeHead(200, { ...CORS, "content-type": "image/png", "cache-control": "public, max-age=3600" }).end(art);
      } catch { res.writeHead(404, CORS).end(); }
      return;
    }
    if (P === "/stream/open" && req.method === "GET") {
      const jobId = u0.searchParams.get("job");
      if (jobId) {
        const job = streamJobs.get(jobId);
        const cfg = job && STREAM_SYSTEMS[job.sys];
        if (job?.secure) {
          res.writeHead(403, { ...CORS, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }).end("Open this secure stream from its RetroVerse launch page.");
          return;
        }
        if (!cfg || latestStreamJob.get(cfg.container) !== job || job.cancelled || job.phase !== "running") {
          const explanation = streamOpenFailure(job, !!cfg && latestStreamJob.get(cfg.container) === job);
          res.writeHead(409, { ...CORS, "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }).end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Stream unavailable — RetroVerse</title><h1>Could not open this game stream.</h1><p>${explanation}</p><a href="/#/stream/${encodeURIComponent(job?.sys || "ps3")}">Return to the console page</a>`);
          return;
        }
        const target = new URL(cfg.url);
        target.searchParams.set("rvjob", job.id);
        target.searchParams.set("rvsys", job.sys);
        res.writeHead(302, { Location: authedStreamUrl(target.toString()), "cache-control": "no-store", ...CORS }).end();
        return;
      }
      const t = u0.searchParams.get("t") || "";
      const rec = STREAM_TICKETS.get(t);
      // A secure ticket carries a per-session token that is revoked when the
      // session ends, so it may be opened again (a reload, a restored tab, a
      // browser that loads the link twice) until it expires. A plain ticket
      // stays one-time.
      if (rec && !rec.sessionToken) STREAM_TICKETS.delete(t);
      const cfg = rec && rec.exp > now() ? STREAM_SYSTEMS[rec.sys] : null;
      const page = (code, title, text) => res.writeHead(code, { ...CORS, "content-type": "text/html; charset=utf-8", "cache-control": "no-store" })
        .end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — RetroVerse</title><style>body{font:16px system-ui,sans-serif;background:#0d0f14;color:#e8eaf0;max-width:34rem;margin:12vh auto;padding:0 1.2rem}a{display:inline-block;margin-top:1rem;padding:.7rem 1.1rem;border-radius:.6rem;background:#7c5cff;color:#fff;text-decoration:none}</style><h1>${title}</h1><p>${text}</p><a href="/#/stream/${encodeURIComponent(rec?.sys || "bigscreen")}">Back to RetroVerse</a>`);
      if (!cfg) { if (rec) STREAM_TICKETS.delete(t); page(404, "This stream link has expired", "Stream links work for a short time. Open the console page in RetroVerse and choose <b>Rejoin</b> to get a fresh link to the running session."); return; }
      const job = rec.jobId ? streamJobs.get(rec.jobId) : latestStreamJob.get(cfg.container);
      if (rec.jobId && (!job || latestStreamJob.get(cfg.container) !== job || job.cancelled || job.phase !== "running")) {
        STREAM_TICKETS.delete(t); page(409, "This session has ended", "The game session for this link has ended or another game replaced it. Start it again from RetroVerse."); return;
      }
      if (rec.sessionToken) {
        const access = STREAM_ACCESS.identify(rec.sessionToken);
        if (!access || access.session.job !== job?.id || access.session.sys !== rec.sys) {
          STREAM_TICKETS.delete(t); page(403, "This stream access was revoked", "The session owner removed this access, or the session ended. Ask for a new invite in the party."); return;
        }
      } else if (job?.secure) {
        res.writeHead(403, { ...CORS, "cache-control": "no-store" }).end("A session access token is required."); return;
      }
      const target = new URL(cfg.url);
      if (job && !job.cancelled && ["starting", "running"].includes(job.phase)) {
        target.searchParams.set("rvjob", job.id);
        target.searchParams.set("rvsys", job.sys);
      }
      if (rec.sessionToken) {
        const access = STREAM_ACCESS.identify(rec.sessionToken);
        // A guest with a gamepad seat is a Selkies viewer holding a slot; the
        // overlay calls that a player.
        const role = access.member.owner ? "owner" : access.member.slot ? "player" : access.member.role;
        // Selkies' client reads its session token from ?token=; the
        // RetroVerse overlay reads token+role from the fragment. Tokens are
        // per game session and revoked when it ends.
        target.searchParams.set("token", rec.sessionToken);
        target.hash = `token=${encodeURIComponent(rec.sessionToken)}&rvrole=${encodeURIComponent(role)}`;
      }
      res.writeHead(302, { Location: rec.sessionToken ? target.toString() : authedStreamUrl(target.toString()), "cache-control": "no-store", ...CORS }).end();
      return;
    }
    if (P === "/stream/ticket" && req.method === "POST") {
      readBody(req, 1024).then(async (buf) => {
        let body = {};
        try { body = JSON.parse(buf.toString() || "{}"); } catch { /* */ }
        const sys = String(body.sys || "");
        let jobId = null, sessionToken = "";
        if ((STREAM_SECURITY_BLOCKED.has(sys) && !streamMaster(sys)) || streamSecureButMissing(sys)) { jsonRes(res, 503, { error: "This stream is locked until its previous secure access can be cleared." }); return; }
        if (streamMaster(sys)) {
          if (!await ensureStreamSecurityReady(sys)) { jsonRes(res, 503, { error: "This stream is locked until the previous secure session can be cleared. Try again shortly." }); return; }
          const cfg = STREAM_SYSTEMS[sys], job = cfg && latestStreamJob.get(cfg.container);
          const cid = String(body.cid || ""), partyId = String(body.party || "");
          const party = PARTY.get(partyId);
          const session = job && STREAM_ACCESS.get(job.id);
          if (!job || job.phase !== "running" || !party || !session || session.partyId !== partyId
            || !cid || cid !== String(req.headers["x-ssw-client"] || "") || !party.members.has(cid)) {
            jsonRes(res, 403, { error: "Join the active party before watching this game." }); return;
          }
          const viewer = STREAM_ACCESS.viewer(job.id, cid, true);
          if (!viewer) { jsonRes(res, 403, { error: "This party member cannot watch the active session." }); return; }
          const applied = await applySelkiesTokenTable(sys, STREAM_ACCESS.table(job.id));
          if (!applied.ok) { STREAM_ACCESS.removeViewer(job.id, cid); jsonRes(res, 503, { error: "Could not authorize this stream viewer. Try again." }); return; }
          jobId = job.id; sessionToken = viewer.token;
        }
        const url = issueStreamTicket(sys, jobId, sessionToken);
        if (!url) { jsonRes(res, 404, { error: "unknown system" }); return; }
        jsonRes(res, 200, { url, job: jobId || latestStreamJob.get(STREAM_SYSTEMS[sys].container)?.id || null });
      }).catch(() => res.writeHead(400, CORS).end("bad body"));
      return;
    }
    if (P === "/rom/md5" && req.method === "GET") { romMd5(req, res, u0); return; }
    if (P === "/rom/unpack" && req.method === "GET") { romUnpack(req, res, u0); return; }
    if (P === "/stream/bigscreen/return" && req.method === "POST") {
      if (rateLimited(req, res, 600, 60000, "bigscreencontrol")) return;
      readBody(req, 1024).then(async buf => {
        let body = {}; try { body = JSON.parse(buf.toString()); } catch { /* invalid body below */ }
        const job = latestStreamJob.get("selkies-esde");
        if (!body.job || job?.id !== body.job || job.cancelled || job.phase !== "running") {
          jsonRes(res, 409, { error: "This Big Screen session has ended or was replaced." }); return;
        }
        if (job.secure) {
          const access = STREAM_ACCESS.identify(streamTokenFromRequest(req));
          if (!access?.member.owner || access.session.job !== job.id) { jsonRes(res, 403, { error: "Only the session owner can return to the Big Screen library." }); return; }
        }
        execFile("/usr/bin/python3", [path.join(DATA, "bigscreen/return.py")], {
          timeout: 8000, env: { ...process.env, XDG_RUNTIME_DIR: `/run/user/${process.getuid()}`, DBUS_SESSION_BUS_ADDRESS: `unix:path=/run/user/${process.getuid()}/bus` },
        }, error => jsonRes(res, error ? 503 : 200, error ? { error: "Could not return to ES-DE. Try Exit and start again." } : { ok: true }));
      }).catch(() => jsonRes(res, 400, { error: "Invalid request." }));
      return;
    }
    if (P === "/stream/hoststats" && req.method === "GET") {
      if (rateLimited(req, res, 30, 60000, "streamhoststats")) return;
      const sys = String(u0.searchParams.get("sys") || "");
      const cfg = STREAM_SYSTEMS[sys];
      const job = cfg && latestStreamJob.get(cfg.container);
      if (!job || job.id !== u0.searchParams.get("job") || job.stopped) { jsonRes(res, 409, { error: "No such running session." }); return; }
      if (job.secure) {
        const access = STREAM_ACCESS.identify(streamTokenFromRequest(req));
        if (!access || access.session.job !== job.id || access.session.sys !== sys) { jsonRes(res, 403, { error: "Not part of this session." }); return; }
      }
      streamHostStats(cfg).then((v) => jsonRes(res, 200, v || {})).catch(() => jsonRes(res, 200, {}));
      return;
    }
    if (P === "/stream/stats" && req.method === "POST") {
      if (rateLimited(req, res, 30, 60000, "streamstats")) return;
      readBody(req, 2048).then((buf) => {
        let body = {};
        try { body = JSON.parse(buf.toString() || "{}"); } catch { /* */ }
        const sys = String(body.sys || "");
        const cfg = STREAM_SYSTEMS[sys];
        const job = cfg && latestStreamJob.get(cfg.container);
        if (!job || job.id !== body.job || job.stopped) { jsonRes(res, 409, { error: "No such running session." }); return; }
        if (job.secure) {
          const access = STREAM_ACCESS.identify(streamTokenFromRequest(req));
          if (!access || access.session.job !== job.id || access.session.sys !== sys) { jsonRes(res, 403, { error: "Not part of this session." }); return; }
        }
        for (const x of (Array.isArray(body.samples) ? body.samples : []).slice(0, 20)) if (x && typeof x === "object") streamStatsAdd(job, x);
        if (job.stats && !job.stats.device) job.stats.device = deviceLabel(req.headers["user-agent"]);
        jsonRes(res, 200, { ok: true });
      }).catch(() => jsonRes(res, 400, { error: "Bad request." }));
      return;
    }
    if (P === "/stream/stop" && req.method === "POST") {
      if (rateLimited(req, res, 60, 60000, "streamstop")) return;
      readBody(req, 1024).then((buf) => {
        let body = {};
        try { body = JSON.parse(buf.toString() || "{}"); } catch { /* */ }
        const sys = String(body.sys || "");
        if (!STREAM_SYSTEMS[sys]) { jsonRes(res, 404, { error: "Unknown console." }); return; }
        const job = latestStreamJob.get(STREAM_SYSTEMS[sys].container);
        if (job?.secure) {
          const access = STREAM_ACCESS.identify(streamTokenFromRequest(req));
          if (!access?.member.owner || access.session.job !== job.id || access.session.sys !== sys) {
            jsonRes(res, 403, { error: "Only the session owner can exit this game." }); return;
          }
        }
        if (!requestStreamStop(sys, "viewer left", body.job)) { jsonRes(res, 409, { error: "A newer game has replaced this session. It has not been stopped." }); return; }
        jsonRes(res, 200, { ok: true });
      }).catch(() => res.writeHead(400, CORS).end("bad body"));
      return;
    }
    if (P === "/stream/launch" && req.method === "POST") {
      readBody(req, 4096).then((buf) => {
        let body = {};
        try { body = JSON.parse(buf.toString() || "{}"); } catch { /* */ }
        const ku = userByToken(req);
        if (ku?.kid && !kidAllowed(ku, String(body?.sys || ""), String(body?.file || ""))) { jsonRes(res, 403, { error: "This game isn't in your library. Ask a grown-up to add it." }); return; }
        launchStreamGame(req, res, String(body?.sys || ""), body);
      }).catch(() => res.writeHead(400, CORS).end("bad body"));
      return;
    }
    if (P === "/jellyfin-progress" && req.method === "POST") {
      if (rateLimited(req, res, 120, 60000, "jfprogress")) return;
      readBody(req, 1024).then(async (buf) => {
        let b = {}; try { b = JSON.parse(buf.toString() || "{}"); } catch { /* */ }
        const id = String(b.id || ""), play = String(b.play || "");
        if (!/^[0-9a-f]{32}$/.test(id) || !/^[A-Za-z0-9_-]{8,64}$/.test(play)) { jsonRes(res, 400, { error: "bad request" }); return; }
        jsonRes(res, 200, await jellyfinProgress(id, play, Number.isFinite(b.ticks) ? b.ticks : null, !!b.played, !!b.stop));
      }).catch(() => jsonRes(res, 400, { error: "bad request" }));
      return;
    }
    const jf = P.match(/^\/jellyfin\/(.*)$/);
    if (jf && (req.method === "GET" || req.method === "HEAD")) { jellyfinProxy(req, res, jf[1], u0); return; }
  }

  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405).end("GET only"); return; }

  const u = new URL(req.url, "http://x");
  const p = u.pathname;

  if (p === "/roms/health" || p === "/roms" || p === "/roms/") {
    res.writeHead(200, { ...CORS, "content-type": "text/plain" }).end("ok"); return;
  }
  const rm = p.match(/^\/roms\/rom\/([^/]+)\/(.+)$/);
  if (rm) { serveRom(req, res, decodeURIComponent(rm[1]), decodeURIComponent(rm[2])); return; }

  if (p === "/roms/bios-list") {
    const files = biosList(String(u.searchParams.get("dir") || ""));
    if (!files) { res.writeHead(404, CORS).end("no"); return; }
    res.writeHead(200, { ...CORS, "content-type": "application/json", "cache-control": "public, max-age=3600" }).end(JSON.stringify({ files }));
    return;
  }
  const bm = p.match(/^\/roms\/bios\/(.+)$/);
  if (bm) {
    const name = decodeURIComponent(bm[1]);
    const dirFile = name.includes("/") ? biosDirFile(name) : null;
    if (!BIOS_OK.has(name) && !dirFile) { res.writeHead(404, CORS).end("no"); return; }
    // EmulatorJS unpacks a BIOS zip into loose files, but FBNeo only accepts
    // neogeo.zip as an archive. ?wrap=1 serves the zip inside a one-entry
    // stored zip, so unpacking leaves exactly neogeo.zip in place.
    if (u.searchParams.get("wrap") === "1" && name.endsWith(".zip")) {
      try {
        const buf = wrapInZip(name, fs.readFileSync(path.join(BIOS, name)));
        res.writeHead(200, { ...CORS, "content-type": "application/zip", "content-length": buf.length, "cache-control": "public, max-age=604800" });
        res.end(req.method === "HEAD" ? undefined : buf);
      } catch { res.writeHead(404, CORS).end("no"); }
      return;
    }
    try {
      const full = path.join(BIOS, name);
      const st = fs.statSync(full);
      res.writeHead(200, { ...CORS, "content-type": "application/octet-stream",
        "content-length": st.size, "cache-control": "public, max-age=604800" });
      if (req.method === "HEAD") return res.end();
      fs.createReadStream(full).pipe(res);
    } catch { res.writeHead(404, CORS).end("no"); }
    return;
  }

  if (p === "/music/index.json") { musicIndex(req, res); return; }
  const mf = p.match(/^\/music\/file\/(.+)$/);
  if (mf) { serveMusic(req, res, decodeURIComponent(mf[1])); return; }

  const gv = p.match(/^\/gamevideo\/([^/]+)\/(.+)$/);
  if (gv) { serveGameVideo(req, res, decodeURIComponent(gv[1]), decodeURIComponent(gv[2])); return; }

  serveStatic(req, res, p + u.search);
});
server.on("upgrade", (req, socket, head) => {
  const pth = (req.url || "").split("?")[0];
  if (!pth.startsWith("/socket.io")) { socket.destroy(); return; }
  const headers = { ...req.headers, host: "127.0.0.1:8712" };
  const p = net.connect(8712, "127.0.0.1", () => {
    p.write(`${req.method} ${req.url} HTTP/1.1\r\n` +
      Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join("\r\n") +
      "\r\n\r\n");
    if (head && head.length) p.write(head);
    p.pipe(socket); socket.pipe(p);
  });
  p.on("error", () => socket.destroy());
  socket.on("error", () => p.destroy());
});
await initializeStreamSecurity();
server.listen(PORT, HOST, () => console.log(`arcade-server  http://${HOST}:${PORT}  site=${SITE}`));
