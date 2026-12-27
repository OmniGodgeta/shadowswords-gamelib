"use strict";

/* ========================================================================
   retroverse — hash-routed vanilla JS, no build step.
   ⚠  Editing THIS file or style.css? Do the version-bump ritual:
      bump VERSION in sw.js + both ?v= in index.html + CHANGELOG, then deploy.
      Full operational notes: ../../AGENTS.md
   ======================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    // Skip unset props: n.target = null makes target="null", which opened
    // every hero link (Play via live stream…) in a new tab named "null".
    if (v == null) continue;
    if (k === "dataset") Object.assign(n.dataset, v);
    else if (k === "style" && typeof v === "string") n.setAttribute("style", v);
    else n[k] = v;
  }
  for (const k of kids) if (k != null && k !== false) n.append(k);
  return n;
};
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
/* Overlays and toasts must mount inside the player shell while a game is up:
   `.player` is the element setLandscape() puts in the Fullscreen API top layer,
   and only that element's descendants render above it. A `document.body`
   overlay (z-index 400) is invisible behind a fullscreen game. */
function uiRoot() {
  const p = document.querySelector(".player");
  return (window.__emuUp && p && p.isConnected) ? p : document.body;
}
// Keep EmulatorJS's own bottom menu bar in step with our top toolbar: both show
// or hide together. On desktop our top bar is always visible; in the app it is
// revealed by .show-chrome.
function syncEjsMenuBar() {
  const bar = document.querySelector(".ejs_menu_bar");
  if (!bar) return;
  const player = document.querySelector(".player");
  const topVisible = !player || !player.classList.contains("in-app-player") || player.classList.contains("show-chrome");
  bar.classList.toggle("ejs_menu_bar_hidden", !topVisible);
  if (document.getElementById("np-live")) setTimeout(npIndicator, 350);
}
let _toastT;
function toast(msg, ms = 3200) {
  let t = document.getElementById("toast");
  const root = uiRoot();
  if (!t) t = el("div", { id: "toast" });
  if (t.parentNode !== root) root.append(t);
  t.onclick = null; t.style.cursor = ""; t.style.pointerEvents = "";
  t.textContent = msg; t.classList.add("show");
  clearTimeout(_toastT); _toastT = setTimeout(() => t.classList.remove("show"), ms);
}

/* ---- config --------------------------------------------------------- */
const TS = "https://retroverse.tail51f9d6.ts.net";
const SELF_HOSTED = location.hostname.endsWith(".ts.net");
const IN_APP = /ShadowSwordsApp|RetroVerseApp/.test(navigator.userAgent);
// RV-46: TV mode (the app adds " RetroVerseTV" on Android TV / Google TV;
// ?tv=1 or localStorage ssw-tv=1 to try it elsewhere). Remote arrows move
// focus across everything on the page; bigger focus rings and margins.
const IS_TV = /RetroVerseTV/.test(navigator.userAgent) || /[?&]tv=1\b/.test(location.search) || localStorage.getItem("ssw-tv") === "1";
if (IS_TV) document.documentElement.classList.add("tv");   // native wrapper intercepts _blank → phone browser
if (IN_APP) document.documentElement.classList.add("in-app");
// Keep EmulatorJS's top-right hamburger native: it owns emulator settings
// (sound, video, FPS and save-state import/export). RetroVerse's top-centre
// handle independently opens its own game controls.
const extTarget = { target: "_blank", rel: "noopener" };      // keep the signal the app hooks on
const ROM_BASE = SELF_HOSTED ? "/roms/" : TS + "/roms/";       // needs Funnel when off-tailnet
const MUSIC_BASE = SELF_HOSTED ? "/music/" : TS + "/music/";
const EMU_DATA_DEFAULT = SELF_HOSTED ? "/emulatorjs/" : "https://cdn.emulatorjs.org/stable/data/";
// the native wrapper may inject window.__ssEjsBase (a local http://127.0.0.1:<port>/emulatorjs/
// server backed by an on-device cache) to make the emulator itself work offline —
// EmulatorJS loads the core from a blob worker that a service worker can't reach.
const emuData = () => (typeof window.__ssEjsBase === "string" && window.__ssEjsBase) || EMU_DATA_DEFAULT;
const EMU_DATA = EMU_DATA_DEFAULT;   // back-compat for anything still referencing it directly
const STATE_BASE = SELF_HOSTED ? "/states/" : TS + "/states/";   // cloud save-states
const API = SELF_HOSTED ? "" : TS;                               // dynamic endpoints (search, stats, twitch…)
const VIDEO_BASE = SELF_HOSTED ? "/gamevideo/" : TS + "/gamevideo/"; // ES-DE game preview clips
const NETPLAY_URL = TS + ":8712/";                                // EmulatorJS netplay signalling (tailnet)
// ICE: keep STUN. Host-only candidates look clean on the tailnet, but browsers
// mDNS-obfuscate private IPs (100.x included) and those `.local` names don't
// resolve across the tailnet, so host-only ICE silently fails to connect for a
// remote peer. STUN gives srflx candidates; ICE still prefers a reachable direct
// host pair when there is one.
const NETPLAY_ICE = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];
// Optional TURN relay (Settings → Netplay relay). On a tailnet a coturn on the
// host gives a guaranteed low-latency path when direct ICE fails (mDNS private
// candidates don't cross the tailnet).
let _serverIce = [];
function iceServers() {
  const list = [...NETPLAY_ICE, ..._serverIce];
  const p = prefs();
  if (p.npTurnUrl) {
    const t = { urls: p.npTurnUrl };
    if (p.npTurnUser) t.username = p.npTurnUser;
    if (p.npTurnPass) t.credential = p.npTurnPass;
    list.push(t);
  }
  return list;
}
function loadServerIce() {
  fetch("/np/ice", { cache: "no-store" }).then((r) => r.ok ? r.json() : null).then((d) => {
    const extra = (d && d.iceServers || []).filter((s) => {
      const list = Array.isArray(s.urls) ? s.urls : [s.urls];
      return list.some((u) => String(u || "").startsWith("turn:"));
    });
    if (extra.length) _serverIce = extra;
  }).catch(() => {});
}
loadServerIce();
// stable numeric id per game — EmulatorJS netplay requires a number, and 4.2.3
// hides the globe unless this is set. FNV-1a → 31-bit so it stays a real JS int.
function gameIdNum(sys, file) {
  const s = String(sys || "") + "\0" + String(file || "");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 1) || 1;
}
function netplayUrl() {
  if (prefs().netplay === false) return null;
  let raw;
  try { raw = localStorage.getItem("ssw:netplay"); } catch { raw = null; }
  if (raw == null) return NETPLAY_URL;
  let v = raw;
  try { v = JSON.parse(raw); } catch { /* accept a raw string from the console */ }
  if (v === "off" || v === false) return null;
  if (typeof v === "string" && v.trim()) return v.trim();
  return NETPLAY_URL;
}
function toggleTouchPad() {
  document.documentElement.classList.toggle("hide-touch");
  const on = document.documentElement.classList.contains("hide-touch");
  const b = document.getElementById("pad-btn");
  if (b) b.textContent = on ? "Show pad" : "Hide pad";
}
/* ---- per-system touch-pad layout -----------------------------------------
   Size / opacity / vertical position of the on-screen gamepad, saved per
   console (fighting games want it big; RPGs want it out of the way). Applied
   as CSS variables consumed by style.css. */
const PAD_DEFAULTS = { scale: 1, opacity: 1, bottom: 12 };
function padStore() {
  const s = LS.get("padPresets", null);
  return (s && typeof s === "object") ? { def: s.def || {}, sys: s.sys || {} } : { def: {}, sys: {} };
}
function padPresetFor(sys) {
  const s = padStore();
  return { ...PAD_DEFAULTS, ...(s.def || {}), ...((s.sys || {})[sys] || {}) };
}
function applyPadVals(p) {
  const r = document.documentElement.style;
  r.setProperty("--pad-scale", String(p.scale));
  r.setProperty("--pad-opacity", String(p.opacity));
  r.setProperty("--pad-bottom", p.bottom + "px");
}
function applyPadPreset(sys) { applyPadVals(padPresetFor(sys)); }
/* ---- per-console graphics ------------------------------------------------
   FilmLook filter override per console (pixel-perfect / smooth / CRT),
   stored like padPresets. Falls back to the global videoFilter pref. */
function gfxStore() {
  const s = LS.get("gfxPresets", null);
  return (s && typeof s === "object") ? { def: s.def || "", sys: s.sys || {} } : { def: "", sys: {} };
}
function gfxFilterFor(sys) {
  const s = gfxStore();
  return s.sys[sys] || s.def || prefs().videoFilter || "pixel";
}
function saveGfxFilter(sys, val, asDefault) {
  const s = gfxStore();
  if (asDefault) s.def = val;
  else s.sys = { ...(s.sys || {}), [sys]: val };
  LS.set("gfxPresets", s);
}
function gfxResFor(sys) {
  const s = LS.get("gfxRes", null);
  return (s && s[sys]) || "native";
}
function saveGfxRes(sys, val) { const s = LS.get("gfxRes", null) || {}; s[sys] = val; LS.set("gfxRes", s); }
function gfxCoreOptions(sys) {
  const res = gfxResFor(sys);
  // 2026-12-24: "Mario Kart 64 lags in picture and sound" on Android. A
  // phone can't keep up with mupen64plus copying every frame's colour and
  // depth buffers back into emulated RAM (needed only for effects such as
  // Pokémon Snap's camera); slowdown also starves the audio. Phones skip
  // both copies and multisampling; PCs keep the accurate defaults.
  if (sys === "n64" && (IN_APP || /Android|iPhone|iPad/i.test(navigator.userAgent))) return {
    "mupen64plus-EnableCopyColorToRDRAM": "Off",
    "mupen64plus-EnableCopyDepthToRDRAM": "Off",
    "mupen64plus-MultiSampling": "0",
    ...(res === "2x" ? { "mupen64plus-43screensize": "640x480" } : {}),
  };
  if (sys === "n64" && res === "2x") return { "mupen64plus-43screensize": "640x480" };
  if (sys === "n64" && res === "4x") return { "mupen64plus-43screensize": "1280x960" };
  if (sys === "psx" && res !== "native") return {
    "pcsx_rearmed_neon_enhancement_enable": "enabled",
    "pcsx_rearmed_neon_enhancement_tex_adj": "enabled",
  };
  return {};
}
function gfxPanel(sys) {
  const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } });
  const cur = gfxFilterFor(sys);
  const opts = [["pixel", "Pixel-perfect", "Sharp, integer-ish pixels — classic look"],
    ["smooth", "Smooth (HD)", "Bicubic upscaling, softer edges"],
    ["crt", "CRT / scanlines", "Aperture-grille shader"]];
  const list = el("div", { className: "gfx-opts" },
    ...opts.map(([v, label, hint]) => {
      const b = el("button", { className: "gfx-opt" + (cur === v ? " on" : ""), type: "button" },
        el("strong", { textContent: label }), el("span", { className: "hint", textContent: hint }));
      b.onclick = () => { saveGfxFilter(sys, v, false); toast(`${label} for this console`); o.remove(); };
      return b;
    }));
  const all = el("button", { className: "btn btn-ghost", style: "width:100%;margin-top:8px", textContent: "Use Pixel-perfect for every console",
    onclick: () => { saveGfxFilter(sys, "pixel", true); toast("Default filter set"); o.remove(); } });
  o.append(el("div", { className: "help-card" },
    el("h3", { textContent: "Graphics" }),
    el("p", { className: "hint", textContent: `Filter for ${sysName(sys)}. Applies the next time you open a game.` }),
    list, all,
    (sys === "n64" || sys === "psx") ? el("div", { style: "margin-top:12px" },
      el("div", { className: "hint", textContent: sys === "n64" ? "Internal resolution — next time you open a game" : "PlayStation enhancement — next time you open a game" }),
      el("div", { className: "gfx-opts", style: "margin-top:6px" },
        ...(sys === "n64" ? [["native", "Native"], ["2x", "2×"], ["4x", "4×"]] : [["native", "Native"], ["2x", "Enhanced"]]).map(([v, label]) => {
          const b = el("button", { className: "gfx-opt" + (gfxResFor(sys) === v ? " on" : ""), type: "button", textContent: label });
          b.onclick = () => { saveGfxRes(sys, v); toast(`${label} next launch`); o.remove(); };
          return b;
        }))) : null,
    el("button", { className: "btn btn-primary", style: "width:100%;margin-top:8px", textContent: "Done", onclick: () => o.remove() })));
  uiRoot().append(o);
}
function savePadPreset(sys, patch, asDefault) {
  const s = padStore();
  if (asDefault) s.def = { ...(s.def || {}), ...patch };
  else s.sys = { ...(s.sys || {}), [sys]: { ...((s.sys || {})[sys] || {}), ...patch } };
  LS.set("padPresets", s);
  applyPadPreset(sys);
}
function padLayoutPanel(sys) {
  const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } });
  const cur = { ...padPresetFor(sys) };
  const refs = [];
  const sync = () => refs.forEach((f) => f());
  const commit = () => applyPadVals(cur);
  const slider = (key, label, min, max, step, fmt) => {
    const inp = el("input", { type: "range", min: String(min), max: String(max), step: String(step), value: String(cur[key]) });
    const out = el("span", { className: "hint", textContent: fmt(cur[key]) });
    inp.oninput = () => { cur[key] = +inp.value; out.textContent = fmt(cur[key]); commit(); };
    refs.push(() => { inp.value = String(cur[key]); out.textContent = fmt(cur[key]); });
    return el("label", { style: "display:block;margin:12px 0" },
      el("div", { style: "font-weight:700", textContent: label }), inp, out);
  };
  const preset = (label, scale, opacity) => el("button", { className: "btn btn-ghost", style: "margin-right:6px",
    textContent: label, onclick: () => { cur.scale = scale; cur.opacity = opacity; commit(); sync(); } });
  o.append(el("div", { className: "help-card" },
    el("h3", { textContent: "Touch pad layout" }),
    el("p", { className: "hint", textContent: `Size, opacity and height for ${sysName(sys)}. Saved on this device.` }),
    el("div", { style: "margin:8px 0 4px" }, preset("Small", 0.8, 0.9), preset("Medium", 1, 1), preset("Large", 1.25, 1)),
    slider("scale", "Size", 0.6, 1.6, 0.05, (v) => `${Math.round(v * 100)}%`),
    slider("opacity", "Opacity", 0.3, 1, 0.05, (v) => `${Math.round(v * 100)}%`),
    slider("bottom", "Height from bottom", 0, 120, 4, (v) => `${v}px`),
    el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:12px" },
      el("button", { className: "btn btn-primary", textContent: `Save for ${sysName(sys)}`,
        onclick: () => { savePadPreset(sys, cur, false); toast(`Pad layout saved for ${sysName(sys)}`); o.remove(); } }),
      el("button", { className: "btn btn-ghost", textContent: "Use for all consoles",
        onclick: () => { savePadPreset(sys, cur, true); toast("Default pad layout saved"); o.remove(); } }),
      el("button", { className: "btn btn-ghost", textContent: "Reset",
        onclick: () => { Object.assign(cur, PAD_DEFAULTS); commit(); sync(); } }),
      document.querySelector(".ejs_virtualGamepad_parent") ? el("button", { className: "btn btn-ghost", textContent: "Arrange buttons…",
        onclick: () => { savePadPreset(sys, cur, false); o.remove(); padArrangeEditor(sys); } }) : null,
      el("button", { className: "btn btn-ghost", textContent: "Close", onclick: () => o.remove() }))));
  uiRoot().append(o);
}
/* ---- RV-23: arrange the touch pad -----------------------------------------
   Move, resize or hide each piece of EmulatorJS's on-screen pad (the three
   areas, the D-pad and every button), saved per console and orientation on
   this device. Applied with the CSS translate/scale properties, which stack
   on top of the whole-pad size above. Editing happens on a layer of handles
   over the game, so the game never sees those touches. */
const PAD_ZONES = ["left", "right", "bottom"];
function padPieces() {
  const out = [];
  for (const z of PAD_ZONES) {
    const zone = document.querySelector(`.ejs_virtualGamepad_${z}`);
    if (!zone) continue;
    out.push({ key: "zone:" + z, node: zone, zone: true });
    for (const n of zone.querySelectorAll(".ejs_virtualGamepad_button, .ejs_dpad_main")) {
      const r = n.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const k = n.classList.contains("ejs_dpad_main") ? "dpad" : "btn:" + ([...n.classList].find((c) => /^b_/.test(c)) || "");
      if (k !== "btn:") out.push({ key: k, node: n, zone: false, label: n.classList.contains("ejs_dpad_main") ? "D-pad" : n.textContent.trim() });
    }
  }
  return out;
}
const padArrKey = (sys) => `${sys}:${landNow() ? "L" : "P"}`;
const padArrGet = (sys) => (LS.get("padArrange", {}) || {})[padArrKey(sys)] || {};
function padArrSave(sys, v) { const all = LS.get("padArrange", {}) || {}; if (Object.keys(v).length) all[padArrKey(sys)] = v; else delete all[padArrKey(sys)]; LS.set("padArrange", all); }
function applyPadArrange(sys, v = padArrGet(sys), editing = false) {
  for (const p of padPieces()) {
    const o = v[p.key] || {};
    p.node.style.translate = o.x || o.y ? `${o.x || 0}px ${o.y || 0}px` : "";
    p.node.style.scale = o.s && o.s !== 1 ? String(o.s) : "";
    p.node.style.visibility = o.h && !editing ? "hidden" : "";
    p.node.style.opacity = o.h && editing ? "0.3" : "";
  }
}
function padArrangeEditor(sys) {
  if (document.getElementById("pad-arrange")) return;
  document.documentElement.classList.remove("hide-touch");
  const v = JSON.parse(JSON.stringify(padArrGet(sys)));
  let sel = null;
  const layer = el("div", { id: "pad-arrange", className: "pad-arrange" });
  const name = el("span", { className: "pa-name", textContent: "Drag a control. Tap one to size or hide it." });
  const bar = el("div", { className: "pa-bar" }, name);
  const btn = (t, f, cls = "btn btn-ghost sm") => el("button", { type: "button", className: cls, textContent: t, onclick: f });
  const cur = () => sel && (v[sel.key] ||= {});
  const smaller = btn("−", () => { if (!sel) return; const o = cur(); o.s = Math.max(0.5, +((o.s || 1) - 0.1).toFixed(2)); draw(); });
  const bigger = btn("+", () => { if (!sel) return; const o = cur(); o.s = Math.min(2.5, +((o.s || 1) + 0.1).toFixed(2)); draw(); });
  const hide = btn("Hide", () => { if (!sel) return; const o = cur(); o.h = !o.h; draw(); });
  const reset = btn("Reset all", () => { for (const k of Object.keys(v)) delete v[k]; sel = null; draw(); });
  const done = btn("Save", () => { padArrSave(sys, v); close(); toast(`Touch layout saved for ${sysName(sys)} (${landNow() ? "landscape" : "portrait"})`); }, "btn sm");
  const cancel = btn("Cancel", () => { close(); applyPadArrange(sys); });
  bar.append(smaller, bigger, hide, reset, cancel, done);
  layer.append(bar);
  const handles = el("div", { className: "pa-handles" });
  layer.append(handles);
  const close = () => { layer.remove(); removeEventListener("resize", draw); applyPadArrange(sys); };
  function draw() {
    applyPadArrange(sys, v, true);
    handles.replaceChildren();
    const pieces = padPieces();
    // Areas first (underneath), then their buttons on top.
    for (const p of [...pieces.filter((x) => x.zone), ...pieces.filter((x) => !x.zone)]) {
      const r = p.node.getBoundingClientRect();
      const h = el("div", { className: "pa-h" + (p.zone ? " zone" : "") + (sel?.key === p.key ? " sel" : "") + ((v[p.key] || {}).h ? " hid" : ""),
        textContent: p.zone ? "" : p.label, title: p.zone ? `${p.key.slice(5)} area` : p.label });
      Object.assign(h.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
      h.addEventListener("pointerdown", (e) => {
        e.preventDefault(); e.stopPropagation();
        sel = p; const o = cur();
        const sx = e.clientX, sy = e.clientY, ox = o.x || 0, oy = o.y || 0;
        let moved = false;
        h.setPointerCapture(e.pointerId);
        const mv = (ev) => {
          const dx = ev.clientX - sx, dy = ev.clientY - sy;
          if (!moved && Math.hypot(dx, dy) < 6) return;
          moved = true;
          o.x = Math.round(ox + dx); o.y = Math.round(oy + dy);
          applyPadArrange(sys, v, true);
          const r2 = p.node.getBoundingClientRect();
          Object.assign(h.style, { left: r2.left + "px", top: r2.top + "px" });
        };
        const up = () => { h.removeEventListener("pointermove", mv); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up); draw(); };
        h.addEventListener("pointermove", mv); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
      });
      handles.append(h);
    }
    const o = sel && v[sel.key];
    name.textContent = sel ? `${sel.zone ? `${sel.key.slice(5)} area` : sel.label}${o?.s && o.s !== 1 ? ` · ${Math.round(o.s * 100)}%` : ""}${o?.h ? " · hidden" : ""}` : "Drag a control. Tap one to size or hide it.";
    hide.textContent = o?.h ? "Show" : "Hide";
    for (const b of [smaller, bigger, hide]) b.disabled = !sel;
  }
  (document.querySelector(".player") || document.body).append(layer);
  addEventListener("resize", draw);
  draw();
}
function landNow() {
  try { return matchMedia("(orientation: landscape)").matches; } catch { return false; }
}
function setLandscape(wantLandscape) {
  if (IN_APP) {
    // The wrapper owns rotation (window.SSPlay): "1" = landscape, "0" = portrait.
    // It ignores a repeat of the state it already has, so send the opposite first
    // to force a genuine change, then the target.
    try {
      window.SSPlay && window.SSPlay.postMessage("0");
      if (wantLandscape) setTimeout(() => { try { window.SSPlay && window.SSPlay.postMessage("1"); } catch { /* */ } }, 60);
    } catch { /* */ }
  } else {
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    try {
      if (fs) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
      else {
        const node = document.querySelector(".player") || document.documentElement;
        (node.requestFullscreen || node.webkitRequestFullscreen)?.call(node);
      }
    } catch { /* */ }
    try { if (wantLandscape) screen.orientation.lock("landscape").catch(() => {}); else screen.orientation.unlock?.(); } catch { /* */ }
  }
}
document.addEventListener("fullscreenchange", () => {
  document.documentElement.classList.toggle("ejs-fs", !!document.fullscreenElement);
  if (document.fullscreenElement) {
    try { screen.orientation.lock("landscape").catch(() => {}); } catch { /* */ }
    try { window.SSPlay && window.SSPlay.postMessage("1"); } catch { /* */ }
  }
});
function rememberSession(extra) {
  if (!extra || !extra.sys || extra.sys === "upload") return;
  const prev = LS.get("lastSession", {}) || {};
  LS.set("lastSession", Object.assign({}, prev, extra, { t: Date.now() }));
}
function forgetSession() {
  try { localStorage.removeItem("ssw:lastSession"); } catch { /* */ }
  try { localStorage.removeItem("ssw:joinNp"); } catch { /* */ }
  try { localStorage.removeItem("ssw:hostNp"); } catch { /* */ }   // explicit exit = stop hosting
}
function snapshotNetplay(sys, file, name) {
  const np = window.EJS_emulator?.netplay;
  const room = (np && (np.extra?.room_name || np.roomName)) || window.__npRoom || null;
  if (room) window.__npRoom = room;
  if (np && (np.owner || np.extra)) {
    window.__inNetplay = true;
    if (window.__watchT) { clearInterval(window.__watchT); window.__watchT = 0; }
  }
  rememberSession({ sys, file, name, room, np: !!window.__inNetplay });
}
/* WebRTC netplay — replaces EmulatorJS's broken savestate lockstep.
   Host = player 1, guest = player 2. Inputs ride a datachannel on the tailnet. */
const NP = { role: null, peerRole: null, room: null, pc: null, dc: null, dci: null, myP: 0, after: 0, pollT: 0, pollGen: 0, pollFails: 0, reconnectT: 0, alive: false, pendingIce: [], rxId: null, rxLen: 0, rxGot: 0, rxChunks: [], txBusy: false, syncPromise: null, lastSyncError: "", syncT: 0, sent: 0, recv: 0, inputsSent: 0, inputsApplied: 0, video: false, hostStream: null, mic: null, micTrack: null, micSender: null, remoteAudio: null, pingT: 0, rtt: 0, meReady: false, peerReady: false, micMuted: false, videoFailed: false, iceCand: {}, txSeq: 0, rxSeq: {}, gen: 0, inputKeepT: 0, lastInputs: null, vidFallbackT: 0, vidStallT: 0, extras: new Map(), primaryGuest: null };

// Netplay diagnostics: kept in memory and shown in the Netplay sheet so a
// failure can be read off a phone with no devtools.
function npLog(msg) {
  const line = `${new Date().toLocaleTimeString()} ${msg}`;
  (window.__npLog ||= []).push(line);
  if (window.__npLog.length > 200) window.__npLog.shift();
  window.__npLast = line;
  try { console.log("[netplay]", msg); } catch { /* */ }
}

// Small live badge so the host can see P2 actually linked (not just a toast).
// RV-39: how the link actually travels, from the selected ICE candidate pair.
// Shown on the badge and logged on change, so "laggy" can be told apart:
// same network (best), direct over the internet, through Tailscale (can be a
// relay hop far away when direct UDP fails), or a TURN relay.
function npRouteKind(local, remote) {
  const ip = String(remote?.address || remote?.ip || "");
  const cgnat = /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip);
  const priv = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|fd|fe80)/i.test(ip) || ip.endsWith(".local");
  if (local?.candidateType === "relay" || remote?.candidateType === "relay") return "relayed";
  if (cgnat) return "via Tailscale";
  if (remote?.candidateType === "host" && (priv || !ip)) return "same network";
  return "direct";
}
async function npRouteCheck() {
  const pc = NP.pc;
  if (!pc || pc.connectionState !== "connected") return;
  try {
    const st = await pc.getStats();
    let pair = null;
    st.forEach((x) => { if (x.type === "transport" && x.selectedCandidatePairId) pair = st.get(x.selectedCandidatePairId); });
    if (!pair) st.forEach((x) => { if (!pair && x.type === "candidate-pair" && x.nominated && x.state === "succeeded") pair = x; });
    if (!pair) return;
    const kind = npRouteKind(st.get(pair.localCandidateId), st.get(pair.remoteCandidateId));
    if (pair.currentRoundTripTime) NP.rttIce = Math.round(pair.currentRoundTripTime * 1000);
    if (kind !== NP.route) { npLog(`route: ${kind}${NP.rttIce ? ` (${NP.rttIce} ms)` : ""}`); NP.route = kind; npIndicator(); }
  } catch { /* stats unavailable */ }
}
function npIndicator() {
  let text = null;
  const open = NP.dc?.readyState === "open";
  const sync = document.getElementById("np-sync-btn");
  if (sync) sync.hidden = !(open && NP.role === "host" && !NP.video && npStateSyncAllowed());
  const ping = (open && NP.rtt) ? ` · ${NP.rtt} ms${NP.route ? ` · ${NP.route}` : ""}` : "";
  const ready = (open && NP.peerReady) ? " ✓ ready" : "";
  const extraOpen = [...(NP.extras?.values() || [])].filter((r) => r.dc?.readyState === "open").length;
  const linkedN = (open ? 1 : 0) + extraOpen;
  if (NP.role === "host") text = linkedN ? `● Player 1 · ${linkedN} linked${ping}${ready}` : (NP.room ? "○ Player 1 · waiting for players" : null);
  else if (NP.role === "guest") text = open ? `● Playing as P${(NP.myP || 1) + 1}${ping}${ready}` : `○ Connecting as P${(NP.myP || 1) + 1}…`;
  let b = document.getElementById("np-live");
  if (!text) { b?.remove(); return; }
  if (!b) {
    b = el("div", { id: "np-live", style: "position:fixed;right:max(8px,env(safe-area-inset-right));top:max(8px,env(safe-area-inset-top));z-index:1000;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:.04em;background:rgba(6,6,12,.82);border:1px solid var(--gold,#ffd23d);color:var(--gold,#ffd23d);pointer-events:none" });
    uiRoot().append(b);
  }
  b.textContent = text;
  // Sit under the game's top bar when it shows, so it doesn't cover Menu.
  const bar = document.querySelector(".player-bar");
  const r = bar && bar.offsetParent ? bar.getBoundingClientRect() : null;
  b.style.top = r && r.bottom > 0 ? `${Math.round(r.bottom + 6)}px` : "";
}
function npRoomStatus() {
  if (!NP.room) return "No room";
  if (NP.role === "host" && NP.dc?.readyState === "open") return "Connected · Player 1";
  if (NP.role === "guest" && NP.dc?.readyState === "open") return `Connected · Player ${(NP.myP || 1) + 1}`;
  return NP.role === "host" ? "Waiting for Player 2" : "Connecting to room";
}
function npCore(p, i, v) {
  const fn = window.EJS_emulator?.gameManager?.functions?.simulateInput;
  if (typeof fn === "function") fn(p, i, v);
}
function npStateSyncAllowed() {
  // Savestate sync keeps the two local cores from drifting apart (input-echo
  // alone diverges within seconds). It used to be disabled for N64 because its
  // large states can briefly stall the core, but without it N64 guests fell
  // behind and never caught up. Sync everywhere; N64 uses a longer interval.
  return true;
}
// How often the host re-pushes its savestate. N64 states are big, so less often.
const FAST_SYNC_SYS = new Set(["snes", "nes", "gb", "gbc", "gba", "megadrive", "genesis", "mastersystem", "gamegear", "sega32x", "neogeo", "neogeocd", "arcade", "mame", "fbneo", "cps1", "cps2", "atari2600", "atari7800", "pce", "pcengine", "fds", "lynx", "wonderswan", "ngp"]);
// Fighting-game systems get a fast host-state correction. The guest keeps
// playing on its own core, and the host state rewinds it about twice a second
// instead of every six seconds, which is what made special moves land late.
// Host video: step the bitrate/size down while the ping is high, back up
// after ~20 s of a calm link. Steps: 2.5 Mbps -> 1.5 Mbps -> 1 Mbps at a
// smaller size. Frame rate stays at 60.
function npVideoAdapt() {
  if (NP.role !== "host" || !NP.vSender || !NP.vBase) return;
  const rtt = NP.rtt || 0;
  let step = NP.vStep || 0;
  if (rtt > 200 && step < 2) { step++; NP.vGood = 0; }
  else if (rtt && rtt < 100) { NP.vGood = (NP.vGood || 0) + 1; if (NP.vGood >= 10 && step > 0) { step--; NP.vGood = 0; } }
  else NP.vGood = 0;
  if (step === NP.vStep) return;
  NP.vStep = step;
  const bitrate = [NP.vBase.bitrate, 1500000, 1000000][step];
  const scale = NP.vBase.scale * [1, 1, 1.5][step];
  try {
    const p = NP.vSender.getParameters();
    p.encodings = [{ ...(p.encodings?.[0] || {}), maxBitrate: bitrate, maxFramerate: 60, scaleResolutionDownBy: scale }];
    NP.vSender.setParameters(p).then(() => npLog(`host video ${bitrate / 1e6} Mbps (ping ${rtt} ms)`)).catch(() => {});
  } catch { /* */ }
}
function npSyncEvery() {
  if (FAST_SYNC_SYS.has(window.__playSys)) return 800;
  return window.__playSys === "n64" ? 10000 : 6000;
}
// Effective netplay mode. "auto" shows the host's screen on N64 and on the
// small-state systems (the ones that used to rewind the guest twice a second).
// Everything else still shares inputs. Pick "input" in Settings to force the
// old path.
function npModeFor() {
  const m = prefs().npMode || "auto";
  if (m !== "auto") return m;
  if (window.__playSys === "n64" || FAST_SYNC_SYS.has(window.__playSys)) return "video";
  return "input";
}
function npHookInput(tries = 0) {
  const gm = window.EJS_emulator?.gameManager;
  // A guest that joins while the ROM is still booting has no gameManager yet;
  // without retrying here its local input is never wired to player 2.
  if (!gm || typeof gm.simulateInput !== "function") {
    if (tries < 80) setTimeout(() => npHookInput(tries + 1), 250);
    return;
  }
  if (gm.__sswRtc) return;
  gm.__sswRtc = true;
  const orig = gm.simulateInput.bind(gm);
  // Real-time presses go out on NP.dci (unordered, unreliable) when it's up —
  // the reliable "np" channel also carries multi-hundred-KB savestate chunks
  // every few seconds, and ordered delivery head-of-line-blocks anything
  // queued behind them, which is exactly the 1-4s stall N64 hit before it
  // moved to video mode (3.15). A stray dropped/late press is harmless here:
  // the periodic savestate resync (or the host's own state, in video mode)
  // is what actually keeps the two sides in agreement.
  const sendInput = (pp, ii, vv) => {
    (NP.lastInputs ||= new Map()).set(`${pp}:${ii}`, { p: pp, i: ii, v: vv });
    const ch = (NP.dci && NP.dci.readyState === "open") ? NP.dci : NP.dc;
    try { ch.send(JSON.stringify({ t: "i", p: pp, i: ii, v: vv, s: ++NP.txSeq })); NP.inputsSent++; }
    catch (e) { npLog(`input send failed: ${e?.message || e}`); }
  };
  gm.simulateInput = (p, i, v) => {
    if (!NP.dc || NP.dc.readyState !== "open") return orig(p, i, v);
    if ([24, 25, 26, 27, 28, 29].includes(i)) return orig(p, i, v);
    const me = NP.myP;
    if (NP.video) {
      // Host-authoritative: only the host simulates. The host applies its own
      // P1 presses locally; the guest forwards its presses to the host and
      // applies nothing (it just renders the host's stream).
      if (me === 0) orig(0, i, v);
      else sendInput(1, i, v);
      return;
    }
    npCore(me, i, v);
    sendInput(me, i, v);
  };
}
// The low-latency input channel: only ever carries {t:"i"} presses. Unordered +
// unreliable (maxRetransmits 0) so a lost or late packet is just dropped
// instead of stalling every input behind it (SCTP ordered delivery would
// otherwise hold later, still-relevant presses back waiting for a retransmit).
// `s` is a per-sender monotonic counter; since delivery can reorder, a message
// older than the last one applied for that exact (player, input) pair is
// discarded rather than replayed over a newer state.
function npBindInputDc(dc) {
  NP.dci = dc;
  dc.onopen = () => npLog(`input channel open role=${NP.role}`);
  dc.onclose = () => npLog("input channel closed");
  dc.onerror = (e) => npLog(`input channel error ${e?.error?.message || e?.message || "unknown"}`);
  dc.onmessage = (e) => {
    if (typeof e.data !== "string") return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    npApplyRemoteInput(m, NP.role === "host" ? 1 : 0);
  };
}
function npBindDc(dc) {
  NP.dc = dc;
  dc.onopen = () => {
    window.__inNetplay = true;
    npLog(`dc open role=${NP.role}`);
    const session = LS.get("lastSession", {}) || {};
    rememberSession({ room: NP.room, np: true, role: NP.role, sys: session.sys || window.__playSys, file: session.file || window.__playFile });
    if (window.__emuAutoSave && window.__emuAutoSaveT) {
      clearInterval(window.__emuAutoSaveT);
      window.__emuAutoSaveT = setInterval(window.__emuAutoSave, 8000);
    }
    npIndicator();
    _npReconnect = 0;
    NP.meReady = false; NP.peerReady = false;
    try { dc.send(JSON.stringify({ t: "ready", r: true, role: NP.role })); NP.meReady = true; } catch (e) { npLog(`ready send failed: ${e?.message || e}`); }
    // If video already failed before the channel opened, re-send the mode switch.
    if (NP.videoFailed) try { dc.send(JSON.stringify({ t: "mode", video: false })); } catch { /* */ }
    npHookInput();
    if (NP.role === "guest") { window.__npJoining = false; const rc = document.getElementById("resume-card"); if (rc) (rc._dismiss || rc.remove).call(rc); }
    if (NP.role === "host") NP.linkedGuest = NP.primaryGuest;
    toast(NP.role === "host" ? "Player 1 linked — Player 2 is connected" : `Linked — you are Player ${(NP.myP || 1) + 1}`);
    // The host is the reference. Push its screen to the guest once on link-up,
    // then keep nudging it back in step: without a shared frame clock the two
    // cores drift apart after a few seconds. The guest only ever applies.
    if (NP.role === "host" && !NP.video && npStateSyncAllowed()) {
      clearInterval(NP.syncT);
      NP.syncT = setInterval(() => { if (NP.dc && NP.dc.readyState === "open") npSendState(); }, npSyncEvery());
      setTimeout(() => { if (NP.dc && NP.dc.readyState === "open") npSendState(); }, 1200);
    }
    // Renegotiate only after the link is up (adding/removing the mic track
    // after this point triggers a fresh offer; the peer answers).
    if (NP.pc) NP.pc.onnegotiationneeded = async () => {
      if (!NP.alive || !NP.pc || NP.pc.signalingState !== "stable") return;
      try {
        const o = await NP.pc.createOffer();
        await NP.pc.setLocalDescription(o);
        npSendLocalSdp();
        npLog("renegotiate: offer sent");
      } catch (e) { npLog(`renegotiate err ${e?.message || e}`); }
    };
    // Don't open a second mic path if we're already on a party call.
    if (prefs().npVoice === true && !(PARTY.id && PARTY.micTrack)) npSetVoice(true).then(() => { npUpdatePtt(); npIndicator?.(); });
    // Live RTT readout (shown in the sheet + badge).
    clearInterval(NP.pingT);
    NP.pingT = setInterval(() => {
      if (dc !== NP.dc) return;
      if (NP.dc && NP.dc.readyState === "open") { try { NP.dc.send(JSON.stringify({ t: "ping", ts: Date.now() })); } catch { /* */ } npRouteCheck(); npIndicator(); npVideoAdapt(); }
    }, 2000);
    // Unreliable input drops releases. Resend the last value of every button
    // so a lost {v:0} cannot leave the host holding a direction forever
    // (video mode has no savestate to heal it).
    clearInterval(NP.inputKeepT);
    NP.inputKeepT = setInterval(() => {
      if (dc !== NP.dc || !NP.lastInputs) return;
      const ch = (NP.dci && NP.dci.readyState === "open") ? NP.dci : NP.dc;
      if (!ch || ch.readyState !== "open") return;
      for (const row of NP.lastInputs.values()) {
        try { ch.send(JSON.stringify({ t: "i", p: row.p, i: row.i, v: row.v, s: ++NP.txSeq })); } catch { /* */ }
      }
    }, 200);
  };
  const gen = NP.gen;
  dc.onclose = () => {
    // close() delivers onclose on a later turn. By then a reconnect may
    // already have installed a new channel; acting on the old one re-offers
    // forever and tears down the link that just came up.
    if (gen !== NP.gen || dc !== NP.dc) return;
    window.__inNetplay = false;
    npLog("dc closed");
    clearInterval(NP.syncT); NP.syncT = 0;
    clearInterval(NP.pingT); NP.pingT = 0;
    if (window.__emuAutoSave && window.__emuUp) {
      clearInterval(window.__emuAutoSaveT);
      window.__emuAutoSaveT = setInterval(window.__emuAutoSave, 15000);
    }
    npIndicator();
    if (NP.alive) { toast("Netplay disconnected"); npScheduleReconnect(); }
  };
  dc.onerror = (e) => npLog(`dc error ${e?.error?.message || e?.message || "unknown"}`);
  dc.onmessage = (e) => {
    if (typeof e.data !== "string") {
      // Savestate bytes. A state can be far larger than the datachannel's max
      // message size (SNES ~0.4 MB, Genesis ~1 MB, NDS ~6 MB), so the sender
      // chunks it — reassemble here before loading.
      const gm = window.EJS_emulator?.gameManager;
      if (!NP.rxLen) {                        // legacy single-message state
        if (gm?.loadState) try { gm.loadState(new Uint8Array(e.data)); NP.recv++; npLog(`legacy state applied ${e.data.byteLength}B`); }
          catch (err) { npLog(`legacy state apply failed: ${err?.message || err}`); }
        return;
      }
      NP.rxChunks.push(new Uint8Array(e.data));
      NP.rxGot += e.data.byteLength;
      if (NP.rxGot >= NP.rxLen) {
        const total = new Uint8Array(NP.rxGot);
        let o = 0;
        for (const c of NP.rxChunks) { total.set(c, o); o += c.length; }
        NP.rxChunks = []; NP.rxGot = 0; NP.rxLen = 0;
        if (gm?.loadState) {
          try { gm.loadState(total); NP.recv++; npLog(`state applied ${total.length}B id=${NP.rxId || "-"}`); }
          catch (err) { npLog(`state apply failed id=${NP.rxId || "-"}: ${err?.message || err}`); }
        } else npLog("state apply failed: gameManager.loadState unavailable");
        NP.rxId = null;
      }
      return;
    }
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === "i") { npApplyRemoteInput(m, NP.role === "host" ? 1 : 0); }
    else if (m.t === "sc") {
      if (!Number.isSafeInteger(m.n) || m.n <= 0 || m.n > 64 * 1024 * 1024) {
        npLog(`state rejected: invalid size ${m.n}`); return;
      }
      NP.rxId = String(m.id || "");
      NP.rxLen = m.n | 0; NP.rxGot = 0; NP.rxChunks = [];
      npLog(`state receiving ${NP.rxLen}B id=${NP.rxId || "-"}`);
    }
    else if (m.t === "ping") { try { NP.dc.send(JSON.stringify({ t: "pong", ts: m.ts })); } catch { /* */ } }
    else if (m.t === "pong") { NP.rtt = Math.max(0, Date.now() - m.ts); }
    else if (m.t === "ready") {
      NP.peerRole = m.role || null;
      if (NP.peerRole === NP.role) {
        npLog(`role conflict: local=${NP.role} peer=${NP.peerRole}`);
        toast("Netplay role conflict — leave and rejoin from the invite");
        try { NP.dc.close(); } catch { /* */ }
        return;
      }
      NP.peerReady = !!m.r; npIndicator();
    }
    else if (m.t === "mode") {
      // The guest could not present the host's video track and switched to its
      // local core. Drop the video path on the host too and start pushing
      // savestates so both cores agree, instead of leaving the guest behind.
      if (m.video === false && NP.role === "host" && NP.video) {
        NP.video = false;
        npLog("peer reports stalled video; using input sync");
        try { NP.hostStream?.getTracks().forEach((t) => t.stop()); } catch { /* */ }
        NP.hostStream = null;
        if (npStateSyncAllowed()) {
          clearInterval(NP.syncT);
          NP.syncT = setInterval(() => { if (NP.dc && NP.dc.readyState === "open") npSendState(); }, npSyncEvery());
          npSendState();
        }
      }
    }
  };
}
async function npSendSig(payload, to) {
  if (!NP.room) return;
  try {
    const r = await fetch(`${API}/np/sig`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
      body: JSON.stringify({ room: NP.room, from: CID, to: to || undefined, payload }) });
    if (!r.ok) npLog(`signal send HTTP ${r.status}`);
  } catch (e) { npLog(`signal send failed: ${e?.message || e}`); }
}
function npSendLocalSdp() {
  const d = NP.pc && NP.pc.localDescription;
  if (!d) return;
  // A re-offer can be byte for byte the same as the last one, so the text
  // alone cannot tell a guest which offer is current.
  // Time-based so a reloaded host's first offer is still newer than anything
  // the guest answered before the reload. Counting from 1 again made the
  // guest drop it as "repeated" and the reclaimed room never relinked.
  NP.offerGen = Math.max((NP.offerGen || 0) + 1, Date.now());
  npSendSig({ sdp: { type: d.type, sdp: d.sdp }, gen: NP.offerGen });
}
// A guest rejoin rebuilds its connection but still sees the host's old
// offer in the room. Answering that again hands the host an answer for an
// offer it has already finished with.
function npRemotePlayer(claimed, seat) {
  const s = Number(seat);
  if (Number.isInteger(s) && s > 0) return s;
  const c = Number(claimed);
  return Number.isInteger(c) && c >= 0 ? c : 0;
}
function npApplyRemoteInput(m, seat) {
  if (!m || m.t !== "i") return false;
  const p = npRemotePlayer(m.p, seat);
  const key = `${p}:${m.i}`;
  const seq = m.s || 0;
  if (seq && (NP.rxSeq[key] || 0) >= seq) return false;
  if (seq) NP.rxSeq[key] = seq;
  npCore(p, m.i, m.v);
  NP.inputsApplied++;
  return true;
}
function npFreshOffer(desc, gen) {
  if (desc?.type !== "offer") return true;
  const n = Number(gen) || 0;
  if (n && n <= (NP.answeredGen || 0)) return false;
  if (!n && desc.sdp && desc.sdp === NP.answeredSdp) return false;
  return true;
}
// Host-authoritative video. EmulatorJS can build a MediaStream of the canvas +
// a tap of the game's WebAudio; add both tracks to the peer connection so the
// guest sees and hears the host's game (perfect sync, guest lag ≈ 1 RTT).
function npStartHostStream() {
  NP.video = false;
  // Input/state sync is the default: both cores run locally so the guest's
  // input latency is ~1 RTT (the host re-pushes its savestate periodically).
  // Mirroring the host's screen (video) is opt-in because encode + decode adds
  // lag; it is now allowed for N64 too (the watch stream proves phones decode
  // WebRTC video fine).
  if (npModeFor() !== "video") {
    npLog("host video off; using low-latency input/state sync");
    return;
  }
  try {
    const canvas = document.querySelector("#game canvas");
    if (!canvas) { npLog("host stream: no canvas"); return; }
    const emu = window.EJS_emulator;
    let stream = null;
    if (emu && typeof emu.collectScreenRecordingMediaTracks === "function") {
      stream = emu.collectScreenRecordingMediaTracks(canvas, 60);
    }
    if (!stream || !stream.getTracks().length) {
      stream = typeof canvas.captureStream === "function" ? canvas.captureStream(60) : null;
    }
    if (!stream || !stream.getTracks().length) { npLog("host stream: capture failed"); return; }
    const vt = stream.getVideoTracks()[0];
    const at = stream.getAudioTracks()[0];
    if (vt) {
      // "motion" keeps the encoder latency-focused; "detail" buffered frames
      // for quality and made mirrored play feel laggy.
      vt.contentHint = "motion";
      const sender = NP.pc.addTrack(vt, new MediaStream([vt])); // video-only stream for #np-video
      try {
        const p = sender.getParameters();
        p.degradationPreference = "maintain-framerate";
        // 3.183: the canvas is the host's screen size (often 1000-2000 px
        // wide on a phone) for a 256-640 px game. Sending that at 4 Mbps
        // filled home connections and the ping swung 50 -> 500 ms. Encode
        // at most 480 lines (about 2x SNES/N64) at 2.5 Mbps, and back off
        // further while the ping is high (npVideoAdapt).
        const scale = Math.max(1, (canvas.height || 480) / 480);
        NP.vSender = sender; NP.vBase = { scale, bitrate: 2500000 }; NP.vStep = 0; NP.vGood = 0;
        p.encodings = [{ ...(p.encodings?.[0] || {}), maxBitrate: 2500000, maxFramerate: 60, scaleResolutionDownBy: scale }];
        sender.setParameters(p).then(() => npLog(`host video set to 2.5 Mbps / 60 FPS, ${Math.round(canvas.height / scale)} lines`))
          .catch((e) => npLog(`host video quality unchanged: ${e?.message || e}`));
      } catch (e) { npLog(`host video quality unchanged: ${e?.message || e}`); }
    }
    if (at) NP.pc.addTrack(at);                          // game audio → remote <audio>
    NP.hostStream = stream;
    NP.video = true;
    npLog(`host stream on (${stream.getVideoTracks().length}v/${stream.getAudioTracks().length}a)`);
  } catch (e) { npLog(`host stream error ${e?.message || e}`); }
}
// Guest side: show the host's stream over the (now irrelevant) local canvas and
// mute the local core so only the host's audio plays. The EJS touch pad still
// renders above the video, so the guest keeps its controls.
function npShowHostVideo(stream) {
  NP.video = true;
  NP.videoFailed = false;
  clearInterval(NP.syncT); NP.syncT = 0;
  clearTimeout(NP.vidFallbackT); NP.vidFallbackT = 0;
  clearInterval(NP.vidStallT); NP.vidStallT = 0;
  let fallbackT = 0;
  let stallT = 0;
  let v = document.getElementById("np-video");
  if (!v) {
    v = el("video", { id: "np-video", autoplay: true, playsInline: true, muted: true,
      style: "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:1;pointer-events:none" });
    v.setAttribute("playsinline", "");
    const stage = document.querySelector(".player-stage") || document.querySelector(".player") || document.body;
    stage.append(v);
    v.onclick = () => { v.muted = false; v.play?.().catch(() => {}); };
  }
  v.srcObject = stream;
  v.setAttribute("aria-label", `Player 1 game stream — you are Player ${(NP.myP || 1) + 1}`);
  try { stream.getVideoTracks().forEach((t) => { t.onended = () => showLocalFallback("stall"); }); } catch { /* */ }
  const cv = document.querySelector("#game canvas");
  let fellBack = false;
  const showLocalFallback = (reason) => {
    if (fellBack) return;
    if (!NP.video) return;
    // Startup gives up only when no frame has decoded. A later stall must
    // still fall back: readyState stays >= 2 on a frozen picture.
    if (reason !== "stall" && v.readyState >= 2) return;
    fellBack = true;
    clearTimeout(fallbackT); clearInterval(stallT);
    NP.vidFallbackT = 0; NP.vidStallT = 0;
    NP.video = false;
    v.remove();
    try { window.EJS_emulator?.setVolume?.(1); } catch { /* */ }
    if (cv) cv.style.visibility = "";
    npHookInput();
    // Tell the host to stop treating its stream as authoritative. Otherwise the
    // guest would render a local core that never received Player 1's inputs.
    NP.videoFailed = true;
    try { NP.dc?.send(JSON.stringify({ t: "mode", video: false })); } catch { /* */ }
    npLog("host video produced no frame; using local input sync");
    toast("Remote video stalled — using the local game screen");
  };
  v.onplaying = () => {
    clearTimeout(fallbackT);
    if (cv) cv.style.visibility = "hidden";
  };
  // A track can connect and start, then stall (host tab throttled, GPU capture
  // hiccup). Keep watching so the guest never stays stuck on a frozen frame
  // while its inputs still reach the host.
  let stalled = 0;
  let lastTime = -1;
  stallT = setInterval(() => {
    if (!NP.video || fellBack) return;
    const t = v.currentTime || 0;
    if (v.readyState >= 2 && !v.paused && t !== lastTime) { lastTime = t; stalled = 0; return; }
    lastTime = t;
    if (++stalled >= 4) showLocalFallback("stall");
  }, 1000);
  NP.vidStallT = stallT;
  const autoUnmute = prefs().npAutoUnmute !== false;
  v.play?.().then(() => { if (autoUnmute) v.muted = false; toast(autoUnmute ? `You are Player ${(NP.myP || 1) + 1} — playing on Player 1's screen` : `Player ${(NP.myP || 1) + 1} — tap the screen to unmute`); })
    .catch(() => { v.muted = true; v.play?.().catch(() => {}); toast("Tap the screen to unmute"); });
  try { window.EJS_emulator?.setVolume?.(0); } catch { /* */ }
  // Do not hide the local canvas until the remote video has actually begun
  // presenting frames. A connected WebRTC track can still be black/stalled.
  fallbackT = setTimeout(() => showLocalFallback("startup"), 4000);
  NP.vidFallbackT = fallbackT;
}
// ---- voice chat (mic track on the same RTCPeerConnection) ----------------
function npRemoteAudioEl() {
  let a = document.getElementById("np-remote-audio");
  if (!a) {
    a = el("audio", { id: "np-remote-audio", autoplay: true, playsInline: true, style: "display:none" });
    a.setAttribute("autoplay", "");
    uiRoot().append(a);
    a.onclick = () => a.play?.().catch(() => {});
  }
  return a;
}
function npAttachRemoteAudio() {
  if (!NP.remoteAudio || !NP.remoteAudio.getAudioTracks().length) return;
  const a = npRemoteAudioEl();
  a.srcObject = NP.remoteAudio;
  a.play?.().catch(() => { document.addEventListener("pointerdown", () => a.play?.().catch(() => {}), { once: true }); });
}
// Enable/disable the local mic. Used by the netplay sheet toggle and auto-run
// on link if prefs().npVoice. Renegotiation is handled by onnegotiationneeded.
// Inside the Android app the OS prompt only appears after the app is told to
// request RECORD_AUDIO. That dialog is asynchronous and can take several
// seconds, so keep retrying while it is up instead of giving up after one try.
// ---- microphone processing (noise gate + voice polish) -------------------
// The raw getUserMedia stream is routed through a small Web Audio graph before
// it reaches WebRTC: high-pass rumble removal, tone shaping, a compressor and
// (in open-mic mode) a voice-activity gate that silences the mic between words.
let _micCtx = null;
function micCtx() {
  if (_micCtx) return _micCtx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) { try { _micCtx = new AC(); } catch { _micCtx = null; } }
  return _micCtx;
}
function micProcess(raw) {
  const ctx = micCtx();
  if (!ctx) return { stream: raw, stop: () => {}, level: () => 0 };
  const nl = prefs().noiseLevel || "light";
  const fx = prefs().voiceFx || "none";
  const gateOn = (prefs().micMode || "open") === "open" && nl !== "off";
  try { if (ctx.state === "suspended") ctx.resume(); } catch { /* */ }
  const src = ctx.createMediaStreamSource(raw);
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass"; hp.frequency.value = nl === "strong" ? 150 : nl === "light" ? 100 : 60;
  const low = ctx.createBiquadFilter();
  low.type = "lowshelf"; low.frequency.value = 320;
  low.gain.value = fx === "warm" ? 4 : fx === "radio" ? -6 : 0;
  const presence = ctx.createBiquadFilter();
  presence.type = "peaking"; presence.frequency.value = 2800; presence.Q.value = 0.9;
  presence.gain.value = fx === "bright" ? 5 : fx === "radio" ? 7 : fx === "warm" ? 1.5 : 0;
  const lp = fx === "radio" ? ctx.createBiquadFilter() : null;
  if (lp) { lp.type = "lowpass"; lp.frequency.value = 3200; }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = fx === "none" ? -22 : -28;
  comp.knee.value = 24;
  comp.ratio.value = fx === "radio" ? 8 : 3;
  comp.attack.value = 0.004;
  comp.release.value = 0.18;
  const gate = ctx.createGain();
  const analyser = ctx.createAnalyser(); analyser.fftSize = 512;
  const dest = ctx.createMediaStreamDestination();
  let node = src;
  for (const n of [hp, low, presence, lp, comp]) { if (!n) continue; node.connect(n); node = n; }
  // The gate must listen BEFORE itself. The analyser used to sit after the
  // gate, so the first quiet moment closed it and it only ever heard its own
  // silence again: open-mic voice went mute for good (real phone: the call
  // was up, bytes flowed, nobody heard anything).
  node.connect(analyser);
  node.connect(gate); gate.connect(dest);
  const data = new Uint8Array(analyser.fftSize);
  const readLevel = () => {
    analyser.getByteTimeDomainData(data);
    let s = 0;
    for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; s += v * v; }
    return Math.sqrt(s / data.length);
  };
  let timer = 0;
  if (gateOn) {
    const thr = nl === "strong" ? 0.05 : nl === "light" ? 0.032 : 0.02;
    timer = setInterval(() => {
      const rms = readLevel();
      gate.gain.setTargetAtTime(rms > thr ? 1 : 0, ctx.currentTime, 0.035);
    }, 60);
  } else {
    gate.gain.value = 1;
  }
  const stop = () => { clearInterval(timer); try { src.disconnect(); } catch { /* */ } };
  return { stream: dest.stream, stop, level: readLevel, ctx };
}
async function npGetMic() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Microphone capture isn't available in this browser");
  }
  const nl = prefs().noiseLevel || "light";
  const audio = { echoCancellation: true, noiseSuppression: nl !== "off", autoGainControl: nl !== "off" };
  const ask = () => navigator.mediaDevices.getUserMedia({ audio });
  const signal = () => {
    try { window.SSNotify?.postMessage(JSON.stringify({ mic: true, cid: CID, origin: location.origin, on: prefs().netplay !== false })); } catch { /* */ }
  };
  // The native wrapper tells us once the OS dialog is answered.
  let grantedByApp = null;
  const onAppPerm = (e) => { grantedByApp = !!e.detail?.granted; };
  addEventListener("ssw-mic", onAppPerm);
  // Only the Android app has the async OS dialog worth waiting on; a desktop
  // browser resolves (or rejects) its own prompt in one call.
  const maxAttempts = window.SSNotify ? 6 : 1;
  signal();
  let lastErr = null;
  try {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const raw = await ask();
        let proc = micProcess(raw);
        // Joining from a link is not a user gesture, so the AudioContext can
        // stay suspended and the processed stream is pure silence. Fall back
        // to the raw mic (the browser's own noise suppression still applies).
        if (proc.ctx && proc.ctx.state !== "running") {
          await Promise.race([proc.ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 500))]);
          if (proc.ctx.state !== "running") {
            npLog("audio engine suspended — sending the unprocessed mic");
            proc.stop();
            proc = { stream: raw, stop: () => {}, level: () => 0 };
          }
        }
        NP._micRaw = raw; NP._micProc = proc;
        return proc.stream;
      }
      catch (e) {
        lastErr = e;
        // Hard device/permission errors won't resolve by waiting longer.
        if (e?.name === "NotFoundError" || e?.name === "NotReadableError" || e?.name === "SecurityError") throw e;
        if (grantedByApp === false) throw e;      // the app says the OS denied it
        if (attempt === 0 || grantedByApp == null) signal();
        await new Promise((r) => setTimeout(r, 1400 + attempt * 700));
      }
    }
    throw lastErr || new Error("microphone unavailable");
  } finally {
    removeEventListener("ssw-mic", onAppPerm);
  }
}
async function npSetVoice(on) {
  if (on) {
    if (NP.mic) return true;
    try {
      NP.mic = await npGetMic();
    } catch (e) {
      const hint = e?.name === "NotAllowedError"
        ? "Check the microphone permission for RetroVerse in your phone settings"
        : e?.message || e?.name || "unavailable";
      toast(`Mic permission denied — ${hint}`);
      npLog(`mic denied ${e?.name || e}`);
      return false;
    }
    NP.micTrack = NP.mic.getAudioTracks()[0] || null;
    if (NP.micTrack && NP.pc) {
      try { NP.micSender = NP.pc.addTrack(NP.micTrack, new MediaStream([NP.micTrack])); } catch { /* */ }
    }
    // Start muted only in push-to-talk (with a way to talk) or fully-muted mode;
    // open-mic mode relies on the voice-activity gate instead.
    const mode = prefs().micMode || "open";
    NP.micMuted = mode === "muted" || (mode === "ptt" && (PAD_BINDS.ptt >= 0 || !!PAD_BINDS.pttKey));
    npApplyMicMute();
    npLog(`mic on (${mode}/${prefs().noiseLevel || "light"}/${prefs().voiceFx || "none"})`);
    return true;
  }
  try { if (NP.micSender && NP.pc) NP.pc.removeTrack(NP.micSender); } catch { /* */ }
  try { NP._micProc?.stop(); } catch { /* */ }
  try { NP._micRaw?.getTracks().forEach((t) => t.stop()); } catch { /* */ }
  try { NP.mic?.getTracks().forEach((t) => t.stop()); } catch { /* */ }
  NP.mic = null; NP.micTrack = null; NP.micSender = null; NP.micMuted = false;
  NP._micRaw = null; NP._micProc = null;
  npUpdatePtt();
  npLog("mic off");
  return true;
}
// Mic mute / push-to-talk. `enabled=false` mutes without dropping the track.
// One state covers both transports: the netplay 1:1 mic and a party call mic.
function voiceSetMuted(muted) {
  if ((prefs().micMode || "open") === "muted") muted = true;   // muted mode stays muted
  muted = !!muted;
  NP.micMuted = muted;
  try { if (NP.micTrack) NP.micTrack.enabled = !muted; } catch { /* */ }
  PARTY.muted = muted;
  try { if (PARTY.micTrack) PARTY.micTrack.enabled = !muted; } catch { /* */ }
  npUpdatePtt();
  try { partyRenderUI(); } catch { /* */ }
  try { if (PARTY.id && !PARTY.watcher) partyNotifyApp(true, muted); } catch { /* */ }
  // The 10-second ping is too slow for the other people in the call. Their
  // member list refreshes from the party poll, which already returns mute.
  if (PARTY.id && !PARTY.watcher) {
    fetch(`${API}/party/ping`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
      body: JSON.stringify({ id: PARTY.id, cid: CID, muted: PARTY.muted }) }).catch(() => {});
  }
}
function npApplyMicMute() { voiceSetMuted(NP.micMuted); }
function npUpdatePtt() {
  let b = document.getElementById("np-ptt");
  const netplayMic = NP.dc?.readyState === "open" && NP.mic;
  const partyMic = !!PARTY.id && !!PARTY.micTrack;
  const active = netplayMic || partyMic;
  if (!active) { b?.remove(); return; }
  if (!b) {
    b = el("button", { id: "np-ptt", type: "button",
      style: "position:fixed;left:max(8px,env(safe-area-inset-left));top:50%;transform:translateY(-50%);z-index:1000;width:46px;height:46px;border-radius:50%;font-size:20px;line-height:1;background:rgba(6,6,12,.82);border:1px solid var(--gold,#ffd23d);color:var(--gold,#ffd23d)" });
    uiRoot().append(b);
  }
  const ptt = prefs().micMode === "ptt";
  const muted = NP.micMuted || PARTY.muted;
  b.textContent = muted ? "🔇" : "🎙";
  b.title = ptt ? "Hold to talk" : "Mute / unmute mic";
  b.onclick = b.onpointerdown = b.onpointerup = b.onpointerleave = null;
  if (ptt) {
    b.onpointerdown = (e) => { e.preventDefault(); voiceSetMuted(false); };
    b.onpointerup = b.onpointerleave = () => voiceSetMuted(true);
  } else {
    b.onclick = () => voiceSetMuted(!NP.micMuted);
  }
}
function npStartPc(isHost) {
  // Re-offering to Player 2 must not drop Players 3 and 4: closing every
  // extra link here meant one Player 2 hiccup knocked out the whole table.
  // A fresh hosting session closes extras in npHost() instead.
  NP.pcAt = Date.now();
  NP.gen++;
  NP.pendingIce = [];
  NP.rxSeq = {};
  NP.txSeq = 0;
  NP.rxId = null; NP.rxLen = 0; NP.rxGot = 0; NP.rxChunks = [];
  NP.iceCand = {};
  const prev = NP.pc;
  const pc = NP.pc = new RTCPeerConnection({ iceServers: iceServers() });
  pc.onicecandidate = (e) => {
    if (NP.pc !== pc) return;
    if (!e.candidate) { npLog("ice gathering complete"); return; }
    const c = e.candidate;
    NP.iceCand[c.type || "?"] = (NP.iceCand[c.type || "?"] || 0) + 1;
    npLog(`ice cand ${c.type || "?"} ${c.protocol || ""} ${c.address || ""}`);
    npSendSig({ ice: c.toJSON?.() || c });
  };
  pc.onicecandidateerror = (e) => { if (NP.pc === pc) npLog(`ice candidate error ${e.errorCode || "?"} ${e.url || ""}`); };
  pc.oniceconnectionstatechange = () => {
    if (NP.pc !== pc) return;
    npLog(`ice ${pc.iceConnectionState}`);
    // While Player 1 is known to be away the guest already has the real
    // reason on screen; these would contradict it.
    if (!_npHostAwayAt) {
      if (pc.iceConnectionState === "failed") toast("Netplay link failed — try again");
      if (pc.iceConnectionState === "disconnected") toast("Netplay connection interrupted — reconnecting");
    }
  };
  pc.onconnectionstatechange = () => {
    if (NP.pc !== pc) return;
    npLog(`pc ${pc.connectionState}`);
    npIndicator();
    if (pc.connectionState === "connected" && NP.role === "host" && !NP.video && npStateSyncAllowed()) setTimeout(() => npSendState(), 300);
    if (pc.connectionState === "failed") {
      npLog("peer connection failed; check both devices are on the Tailnet");
      if (NP.alive) npScheduleReconnect();
    }
  };
  NP.pc.ontrack = (e) => {
    npLog(`track ${e.track.kind}`);
    if (e.track.kind === "video") {
      // Ask the receiver to render immediately instead of building a jitter
      // buffer — the biggest source of "mirrored play feels laggy".
      try { if (e.receiver) e.receiver.playoutDelayHint = 0; } catch { /* */ }
      if (e.streams?.[0]?.getVideoTracks) e.streams[0].getVideoTracks().forEach((t) => { try { t.contentHint = "motion"; } catch { /* */ } });
      if (NP.role === "guest") npShowHostVideo((e.streams && e.streams[0]) || new MediaStream([e.track]));
    } else if (e.track.kind === "audio") {
      (NP.remoteAudio ||= new MediaStream()).addTrack(e.track);
      npAttachRemoteAudio();
    }
  };
  // One offer, sent when gathering finishes. Sending the early copy and the
  // finished copy made the guest answer the early one while this side had
  // already moved on, so the data channel never opened after a reconnect.
  const sendSdpSoon = () => {
    if (NP.pc !== pc) return;
    let sent = false;
    const send = () => { if (sent || NP.pc !== pc) return; sent = true; npSendLocalSdp(); };
    if (pc.iceGatheringState === "complete") send();
    else {
      const t = setTimeout(send, 1200);
      pc.addEventListener("icegatheringstatechange", () => {
        if (NP.pc === pc && pc.iceGatheringState === "complete") { clearTimeout(t); send(); }
      });
    }
  };
  if (isHost) {
    npStartHostStream();     // canvas + tapped game audio, added before the offer
    const dc = pc.createDataChannel("np", { ordered: true });
    npBindDc(dc);
    const dci = pc.createDataChannel("npi", { ordered: false, maxRetransmits: 0 });
    npBindInputDc(dci);
    pc.createOffer().then((o) => { if (NP.pc !== pc) return null; return pc.setLocalDescription(o); }).then(() => { if (NP.pc === pc) sendSdpSoon(); })
      .catch((e) => npLog(`offer failed: ${e?.message || e}`));
  } else {
    pc.ondatachannel = (e) => { if (NP.pc !== pc) return; if (e.channel.label === "npi") npBindInputDc(e.channel); else npBindDc(e.channel); };
  }
  if (prev && prev !== pc) { try { prev.close(); } catch { /* */ } }
}
function npCloseExtras() {
  if (!NP.extras) return;
  for (const rec of NP.extras.values()) { try { rec.pc?.close(); } catch { /* */ } }
  NP.extras.clear();
}
function npOpenExtra(cid, slot) {
  if (!cid || NP.extras.has(cid) || cid === NP.primaryGuest) return;
  const pc = new RTCPeerConnection({ iceServers: iceServers() });
  const rec = { pc, dc: null, dci: null, pendingIce: [], slot, cid, at: Date.now() };
  // A rejoining Player 3/4 restarts its press counter at 1. The old high
  // counter for that seat made the host drop every press after a rejoin.
  for (const k of Object.keys(NP.rxSeq || {})) if (k.startsWith(`${slot}:`)) delete NP.rxSeq[k];
  NP.extras.set(cid, rec);
  pc.onicecandidate = (e) => {
    if (e.candidate) npSendSig({ ice: e.candidate.toJSON?.() || e.candidate }, cid);
  };
  if (NP.hostStream) for (const t of NP.hostStream.getTracks()) { try { pc.addTrack(t, NP.hostStream); } catch { /* */ } }
  const dc = pc.createDataChannel("np", { ordered: true });
  const dci = pc.createDataChannel("npi", { ordered: false, maxRetransmits: 0 });
  rec.dc = dc; rec.dci = dci;
  dc.onopen = () => { npLog(`extra dc open slot=${slot}`); toast(`Player ${slot + 1} linked`); npIndicator(); };
  dci.onmessage = (e) => {
    if (typeof e.data !== "string") return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    npApplyRemoteInput(m, rec.slot);
  };
  dc.onmessage = (e) => {
    if (typeof e.data !== "string") return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === "i") npApplyRemoteInput(m, rec.slot);
  };
  pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => {
    const d = pc.localDescription;
    if (d) npSendSig({ sdp: { type: d.type, sdp: d.sdp } }, cid);
  }).catch((e) => npLog(`extra offer failed: ${e?.message || e}`));
}
async function npHandleSig(m) {
  if (!m || m.from === CID || !m.payload) return;
  let pc = NP.pc;
  let bag = NP.pendingIce;
  if (NP.role === "host" && m.from && m.from !== NP.primaryGuest) {
    const extra = NP.extras.get(m.from);
    if (!extra) return;
    pc = extra.pc;
    bag = extra.pendingIce;
  }
  if (!pc) return;
  const pl = m.payload;
  if (pl.hello) {
    // A guest only says hello from npJoin(), after tearing down its own old
    // connection, so any link we hold for that device is dead. Rebuild it now
    // instead of waiting ~15 s for ICE to fail (a returning Player 3/4 was
    // never re-offered at all: npOpenExtra skips ids it already has).
    if (NP.role === "host" && m.from) {
      if (m.from === NP.primaryGuest) {
        // Only someone we were actually linked with is "back". A first join
        // also says hello, and re-offering then restarted its handshake
        // (seen on a real phone: ~2 s lost on mobile data).
        if (NP.linkedGuest === m.from && Date.now() - (NP.pcAt || 0) > 5000) { npLog("Player 2 is back — re-offering"); npStartPc(true); npIndicator(); }
      } else {
        const ex = NP.extras.get(m.from);
        if (ex && Date.now() - (ex.at || 0) > 5000) {
          try { ex.pc?.close(); } catch { /* */ }
          NP.extras.delete(m.from);
          npLog(`Player ${ex.slot + 1} is back — new link`);
          npOpenExtra(m.from, ex.slot);
        }
      }
    }
    return;
  }
  if (pl.sdp) {
    const desc = pl.sdp;
    const state = pc.signalingState;
    if (desc.type === "offer" && NP.role !== "guest") {
      npLog(`ignored offer for ${NP.role || "unknown"}`);
      return;
    }
    if (desc.type === "answer" && pl.gen && pl.gen !== NP.offerGen) {
      npLog(`ignored answer for offer ${pl.gen}; current is ${NP.offerGen || 0}`);
      return;
    }
    if (desc.type === "answer" && (NP.role !== "host" || state !== "have-local-offer")) {
      npLog(`ignored stale answer state=${state}`);
      return;
    }
    if (desc.type === "offer" && state !== "stable") {
      npLog(`ignored stale offer state=${state}`);
      return;
    }
    if (desc.type === "offer" && !npFreshOffer(desc, pl.gen)) {
      npLog("ignored repeated offer");
      return;
    }
    npLog(`apply ${desc.type} state=${state} from=${m.from || "-"}`);
    await pc.setRemoteDescription(desc);
    if (desc.type === "offer") {
      const ans = await pc.createAnswer();
      await pc.setLocalDescription(ans);
      const d = pc.localDescription;
      if (d) npSendSig({ sdp: { type: d.type, sdp: d.sdp }, gen: pl.gen || undefined });
      if (desc.type === "offer") { NP.answeredGen = Number(pl.gen) || NP.answeredGen || 0; NP.answeredSdp = desc.sdp || ""; }
      npLog("answer sent");
    }
  }
  if (pl.ice) {
    if (!pc.remoteDescription) {
      bag.push(pl.ice);
      return;
    }
    try { await pc.addIceCandidate(pl.ice); }
    catch (e) { npLog(`ice candidate rejected: ${e?.message || e}`); }
  }
  if (pc.remoteDescription && bag.length) {
    const pending = bag.splice(0);
    for (const ice of pending) {
      try { await pc.addIceCandidate(ice); }
      catch (e) { npLog(`queued ice rejected: ${e?.message || e}`); }
    }
  }
}
function npPoll() {
  const gen = NP.pollGen;
  const room = NP.room;
  if (!NP.alive || !room) return;
  fetch(`${API}/np/sig?room=${encodeURIComponent(room)}&after=${NP.after}&cid=${encodeURIComponent(CID)}`, { cache: "no-store" })
    .then((r) => {
      if (!r.ok) { const e = new Error(`signalling HTTP ${r.status}`); e.status = r.status; throw e; }
      return r.json();
    }).then(async (d) => {
      if (gen !== NP.pollGen || !NP.alive || NP.room !== room) return;
      if (!d || d.error) return;
      NP.pollFails = 0;
      // 0 is a real cursor. `d.after || NP.after` kept a stale cursor forever
      // after the host reclaimed the room and the sequence restarted.
      if (Number.isFinite(d.after)) NP.after = d.after;
      if (NP.role === "host") {
        // Seats the server freed (device went silent) must not keep a dead
        // peer connection; a new Player 2 needs a fresh offer right away
        // instead of waiting for the old link to time out.
        const live = new Set((d.guests || []).map((g) => g && g.cid));
        for (const [cid, rec] of NP.extras) if (!live.has(cid)) { try { rec.pc?.close(); } catch { /* */ } NP.extras.delete(cid); npLog(`seat freed ${cid}`); }
        if (d.guest && NP.primaryGuest && d.guest !== NP.primaryGuest) { npLog("new Player 2 — re-offering"); NP.primaryGuest = d.guest; npStartPc(true); }
      }
      if (d.guest) NP.primaryGuest = d.guest;
      if (NP.role === "host") for (const g of d.guests || []) if (g && g.slot > 1) npOpenExtra(g.cid, g.slot);
      const msgs = d.msgs || [];
      // Replaying history (after was reset, or two polls overlapped) must
      // apply only the newest offer plus what follows it. An older offer
      // left the peer stuck in have-local-offer / have-remote-offer.
      let lastOffer = -1;
      for (let i = 0; i < msgs.length; i++) if (msgs[i]?.payload?.sdp?.type === "offer") lastOffer = i;
      // An answer only belongs to the offer before it. One posted for the
      // previous offer, arriving in the same batch as a newer offer, would
      // be applied to that newer offer and the host would reject it.
      const apply = lastOffer >= 0 ? msgs.slice(lastOffer) : msgs;
      for (const m of apply) {
        try { await npHandleSig(m); }
        catch (e) { npLog(`signalling message ignored: ${e?.message || e}`); }
      }
    }).catch((e) => {
      if (gen !== NP.pollGen || !NP.alive) return;
      NP.pollFails++;
      npLog(`signalling poll failed (${NP.pollFails}): ${e.message || e}`);
      if (e.status === 404 && NP.pollFails >= 6) {
        toast("This netplay room expired — create a new room");
        npStop();
      } else if (NP.pollFails === 5) {
        toast("Netplay server is not responding — still trying to reconnect");
      }
    }).finally(() => { if (NP.alive && gen === NP.pollGen && NP.room === room) NP.pollT = setTimeout(npPoll, 500); });
}
async function npHost({ sys, file, name, reuse }) {
  _npRejoinRoom = null; _npHostAwayAt = 0;
  const response = await fetch(`${API}/np/room`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
    body: JSON.stringify({ sys, file, name, cid: CID, reuse: reuse || undefined, party: PARTY.id || null }) });
  let d = null;
  try { d = await response.json(); } catch { /* handled below */ }
  if (!response.ok || !d?.id) throw new Error(d?.error || `Room server returned HTTP ${response.status}`);
  NP.pollGen++;
  NP.room = d.id; NP.role = "host"; NP.myP = 0; NP.after = 0; NP.alive = true;
  window.__npRoom = d.id;
  // Remember we are the host so a reload/background re-hosts instead of
  // becoming Player 2. Cleared on an explicit leave (see npForgetHost).
  LS.set("hostNp", { room: d.id, sys, file, t: Date.now() });
  rememberSession({ sys, file, name, room: d.id, np: true, role: "host" });
  NP.linkedGuest = null;
  npCloseExtras();
  npStartPc(true);
  npPoll();
  npIndicator();
  // Any host is watchable by default so non-players can spectate (no controls).
  if (prefs().npWatch !== false) { try { window.__sswStartWatch?.(true); } catch { /* */ } }
  return d.id;
}
function npForgetHost() { try { localStorage.removeItem("ssw:hostNp"); } catch { /* */ } }
let _npReconnect = 0;
// Role-aware auto-reconnect. Guest re-joins the room; host re-offers so a
// returning guest can answer. Prevents a reloaded host from becoming Player 2.
function npScheduleReconnect() {
  if (!NP.alive || !NP.room) return;
  clearTimeout(NP.reconnectT);
  if (NP.role === "guest") {
    npGuestRejoin(NP.room, 1500);
  } else if (NP.role === "host") {
    NP.reconnectT = setTimeout(() => {
      NP.reconnectT = 0;
      if (!NP.alive || NP.role !== "host") return;
      if (NP.dc && NP.dc.readyState === "open" && NP.pc?.connectionState === "connected") return;
      npLog("host re-offer");
      npStartPc(true);
      npIndicator();
    }, 1500);
  }
}
// Guest-side rejoin loop. It owns its own room id because a failed npJoin()
// calls npStop(), which cleared NP.room and NP.alive — the old loop then
// stopped silently after one try and the guest was never told why.
// While the server says Player 1 left (hostGone), wait without burning
// attempts: a host reload/background reclaims the same room within seconds.
let _npRejoinRoom = null, _npHostAwayAt = 0, _npConnWait = 0;
function npGuestRejoin(room, delay) {
  if (!room) return;
  clearTimeout(NP.reconnectT);
  _npRejoinRoom = room;
  NP.reconnectT = setTimeout(async () => {
    NP.reconnectT = 0;
    if (_npRejoinRoom !== room || !window.__emuUp || NP.role === "host") return;
    if (NP.room === room && NP.dc?.readyState === "open" && NP.pc?.connectionState === "connected") { npRejoinDone(); return; }
    let info = null, status = 0;
    try {
      const r = await fetch(`${API}/np/sig?room=${encodeURIComponent(room)}&cid=${encodeURIComponent(CID)}`, { cache: "no-store" });
      status = r.status; info = await r.json().catch(() => null);
    } catch { /* network blip: count it as an attempt below */ }
    if (_npRejoinRoom !== room) return;
    if (status === 404) { npGuestEnded("Player 1 ended the netplay session. You can keep playing solo."); return; }
    if (info?.hostGone) {
      if (!_npHostAwayAt) { _npHostAwayAt = Date.now(); toast("Player 1 left the game — waiting for them to come back…"); }
      if (Date.now() - _npHostAwayAt > 120000) { npGuestEnded("Player 1 didn't come back. Netplay ended — you can keep playing solo."); return; }
      npIndicator();
      npGuestRejoin(room, 3000);
      return;
    }
    _npHostAwayAt = 0;
    // The guest keeps polling while it waits, so a returning host's new offer
    // is usually answered on the live connection. Tearing that down with a
    // fresh npJoin() mid-handshake cost ~18 s (host had to fail + re-offer).
    if (NP.alive && NP.room === room && NP.role === "guest" && NP.pc?.connectionState === "connecting" && _npConnWait < 6) {
      _npConnWait++;
      npGuestRejoin(room, 2000);
      return;
    }
    _npConnWait = 0;
    if (_npReconnect >= 5) { npGuestEnded("Netplay lost — tap Netplay to rejoin"); return; }
    _npReconnect++;
    npLog(`guest reconnect ${_npReconnect}`);
    try {
      await npJoin(room);
      if (_npRejoinRoom !== room) return;
      npRejoinDone();
      toast("Reconnected to Player 1");
    } catch {
      if (_npRejoinRoom === room) npGuestRejoin(room, 1500 * Math.min(_npReconnect + 1, 4));
    }
  }, delay);
}
function npRejoinDone() { _npRejoinRoom = null; _npHostAwayAt = 0; _npReconnect = 0; _npConnWait = 0; }
function npGuestEnded(msg) {
  npRejoinDone();
  npLeave();
  toast(msg);
}
function npWaitLinked(ms = 25000) {
  return new Promise((resolve, reject) => {
    if (NP.dc && NP.dc.readyState === "open") return resolve();
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (NP.dc && NP.dc.readyState === "open") { clearInterval(iv); resolve(); }
      else if (NP.pc && NP.pc.connectionState === "failed") { clearInterval(iv); reject(new Error("ice failed")); }
      else if (Date.now() - t0 > ms) {
        clearInterval(iv);
        npLog(`link timeout pc=${NP.pc?.connectionState || "-"} ice=${NP.pc?.iceConnectionState || "-"} dc=${NP.dc?.readyState || "-"}`);
        reject(new Error(`timeout (pc ${NP.pc?.connectionState || "unknown"}, ICE ${NP.pc?.iceConnectionState || "unknown"})`));
      }
    }, 200);
  });
}
async function npJoin(room) {
  if (!room) throw new Error("no room");
  if (NP.room === room && NP.dc && NP.dc.readyState === "open" && NP.pc?.connectionState === "connected") return;
  const check = await fetch(`${API}/np/sig?room=${encodeURIComponent(room)}&cid=${encodeURIComponent(CID)}`, { cache: "no-store" });
  let info = null;
  try { info = await check.json(); } catch { /* handled below */ }
  if (!check.ok || !info?.sys || !info?.file) throw new Error(info?.error || `Room unavailable (HTTP ${check.status})`);
  if (info.full) { const e = new Error("This game already has 4 players"); e.full = true; throw e; }
  if (info.host === CID) {
    npLog("join refused: this client owns the room as host");
    try { localStorage.removeItem("ssw:joinNp"); } catch { /* */ }
    throw new Error("This device is already Player 1 for that room");
  }
  npStop();
  const attempt = NP.pollGen;
  npForgetHost();   // we are the guest now — don't re-host on next load
  NP.room = room; NP.role = "guest"; NP.myP = 1; NP.after = 0; NP.alive = true;
  window.__npRoom = room;
  try { await npSendSig({ hello: true }); } catch { /* slot defaults to player 2 */ }
  try {
    const seated = await fetch(`${API}/np/sig?room=${encodeURIComponent(room)}&cid=${encodeURIComponent(CID)}`, { cache: "no-store" }).then((r) => r.json());
    if (Number.isInteger(seated?.slot) && seated.slot > 0) NP.myP = seated.slot;
  } catch { /* keep player 2 */ }
  window.__npRoom = room;
  rememberSession({ room, np: true, role: "guest" });
  npLog(`join room ${room} signals=${info.after || 0}`);
  npStartPc(false);
  npPoll();
  npIndicator();
  toast(`Connecting as Player ${NP.myP + 1}…`);
  try {
    await npWaitLinked();
    npLog("linked");
    // If the host is running a party call, hop on it so Player 2 and any
    // watchers share one voice channel.
    if (info.party && !PARTY.id) {
      try { await partyJoin(info.party); await partyJoinCall(false); } catch { /* */ }
    }
  } catch (e) {
    npLog(`join link failed: ${e?.message || e}`);
    // A newer join/host may already own the session. Stopping unconditionally
    // killed the link that just succeeded (double-tap Join, overlapping retry).
    if (NP.pollGen === attempt) npStop();
    throw e;
  }
}
function npResumeAfterBackground() {
  if (!window.__emuUp || !NP.room || !NP.alive) return;
  const pc = NP.pc?.connectionState;
  const ice = NP.pc?.iceConnectionState;
  const dcOpen = NP.dc?.readyState === "open";
  // A frozen WebView often reports the datachannel still "open" after ICE
  // has already failed. Trust the peer connection, not readyState alone.
  const linkUp = dcOpen && (pc === "connected" || ice === "connected" || ice === "completed");
  if (linkUp) {
    if (NP.role === "host" && !NP.video && npStateSyncAllowed()) npSendState();
    return;
  }
  npLog("resume: reconnecting");
  npScheduleReconnect();
}
window.__sswResumeNetplay = npResumeAfterBackground;
window.__sswBackgroundNetplay = () => {
  if (!window.__emuUp) return;
  window.__emuAutoSave?.();
  window.__emuFlush?.();
  rememberSession({ room: NP.room || window.__npRoom, np: !!NP.room, role: NP.role || null });
};
function npStop() {
  npCloseExtras();
  NP.primaryGuest = null;
  NP.gen++;
  NP.pollGen++;
  NP.alive = false; clearTimeout(NP.pollT); clearTimeout(NP.reconnectT); NP.pollT = 0; NP.reconnectT = 0;
  clearInterval(NP.syncT); NP.syncT = 0;
  clearInterval(NP.inputKeepT); NP.inputKeepT = 0;
  clearTimeout(NP.vidFallbackT); NP.vidFallbackT = 0;
  clearInterval(NP.vidStallT); NP.vidStallT = 0;
  try { NP.dc && NP.dc.close(); } catch { /* */ }
  try { NP.dci && NP.dci.close(); } catch { /* */ }
  try { NP.pc && NP.pc.close(); } catch { /* */ }
  try { NP.hostStream?.getTracks().forEach((t) => t.stop()); } catch { /* */ }
  try { NP.mic?.getTracks().forEach((t) => t.stop()); } catch { /* */ }
  NP.mic = null; NP.micTrack = null; NP.micSender = null; NP.micMuted = false;
  NP.remoteAudio = null;
  clearInterval(NP.pingT); NP.pingT = 0; NP.rtt = 0; NP.route = ""; NP.rttIce = 0; NP.vSender = null; NP.vBase = null;
  NP.hostStream = null; NP.video = false; NP.videoFailed = false;
  document.getElementById("np-video")?.remove();
  document.getElementById("np-remote-audio")?.remove();
  document.getElementById("np-ptt")?.remove();
  const cv = document.querySelector("#game canvas");
  if (cv) cv.style.visibility = "";
  NP.dc = NP.pc = NP.room = NP.role = null; NP.dci = null; NP.peerRole = null; NP.myP = 0; NP.pendingIce = []; NP.rxId = null; NP.rxLen = 0; NP.rxGot = 0; NP.rxChunks = []; NP.txBusy = false; NP.syncPromise = null; NP.lastSyncError = ""; NP.pollFails = 0; NP.txSeq = 0; NP.rxSeq = {}; NP.lastInputs = null;
  window.__inNetplay = false; window.__npRoom = null;
  npIndicator();
}
function npLeave() {
  _npRejoinRoom = null; _npHostAwayAt = 0;
  npStop();
  npForgetHost();
  try { localStorage.removeItem("ssw:joinNp"); } catch { /* */ }
  try {
    const s = LS.get("lastSession", null);
    if (s?.np) LS.set("lastSession", { ...s, np: false, role: null, room: null, t: Date.now() });
  } catch { /* */ }
}
// Coming back after the app was closed lands us in the last game. If we were
// the netplay host, ask what to do instead of silently re-hosting the old room.
function npRecoveryPrompt(sys, file, name, room) {
  if (document.getElementById("np-recover-overlay")) return;
  const o = el("div", { id: "np-recover-overlay", className: "np-recover-overlay" });
  const choose = (fn) => { o.remove(); fn(); };
  const clearHost = () => {
    npForgetHost();
    try {
      const s = LS.get("lastSession", null);
      if (s?.np) LS.set("lastSession", { ...s, np: false, role: null, room: null, t: Date.now() });
    } catch { /* */ }
  };
  o.append(el("div", { className: "help-card np-recover-card" },
    el("h3", { textContent: "Resume netplay?" }),
    el("p", { className: "hint", textContent: `You were hosting room ${room} for ${name}.` }),
    el("button", { className: "btn btn-primary", style: "width:100%;margin:6px 0", textContent: "Continue hosting",
      onclick: () => choose(async () => {
        if (NP.role || window.__inNetplay) return;
        try { await npHost({ sys, file, name, reuse: room }); toast("Re-hosting — Player 2 can reconnect"); }
        catch (e) { toast(`Couldn't re-host: ${e?.message || "server unavailable"}`); npLog(`rehost failed: ${e?.message || e}`); }
      }) }),
    el("button", { className: "btn btn-ghost", style: "width:100%;margin:6px 0", textContent: "Create a new room",
      onclick: () => choose(async () => {
        if (NP.role || window.__inNetplay) return;
        try { await npHost({ sys, file, name }); toast("New room created — you are Player 1"); invitePicker({ sys, file, name, watch: window.__watchId }); }
        catch (e) { toast(`Couldn't create a room: ${e?.message || "server unavailable"}`); npLog(`room create failed: ${e?.message || e}`); }
      }) }),
    el("button", { className: "btn btn-ghost", style: "width:100%;margin:6px 0", textContent: "Continue single player",
      onclick: () => choose(clearHost) }),
  ));
  uiRoot().append(o);
}
function npGuestRecoveryPrompt(room, slot) {
  if (document.getElementById("np-recover-overlay")) return;
  const o = el("div", { id: "np-recover-overlay", className: "np-recover-overlay" });
  const seat = Number.isInteger(slot) && slot > 0 ? slot + 1 : 2;
  const solo = () => {
    o.remove();
    try { LS.set("lastSession", { ...LS.get("lastSession", {}), np: false, role: null, room: null, t: Date.now() }); } catch { /* */ }
  };
  o.append(el("div", { className: "help-card np-recover-card" },
    el("h3", { textContent: "Rejoin the game?" }),
    el("p", { className: "hint", textContent: `You were Player ${seat} in Player 1's game, and it is still running.` }),
    el("button", { className: "btn btn-primary", style: "width:100%;margin:6px 0", textContent: `Rejoin as Player ${seat}`,
      onclick: () => { o.remove(); autoJoinNetplay(room); } }),
    el("button", { className: "btn btn-ghost", style: "width:100%;margin:6px 0", textContent: "Play on my own",
      onclick: solo }),
  ));
  uiRoot().append(o);
}
// ---- watch-party over WebRTC (additive; the JPEG stream stays as fallback) ----
const WNP = { room: null, pc: null, stream: null, after: 0, pollT: 0, alive: false, pendingIce: [], viewers: new Map(), hosting: false };
function wnpSendSig(payload, to) {
  if (!WNP.room) return;
  fetch(`${API}/np/sig`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
    body: JSON.stringify({ room: WNP.room, from: CID, to: to || undefined, payload }) }).catch(() => {});
}
function wnpViewerPc(cid) {
  if (!cid || WNP.viewers.has(cid)) return WNP.viewers.get(cid);
  const pc = new RTCPeerConnection({ iceServers: iceServers() });
  const rec = { pc, pendingIce: [], cid };
  WNP.viewers.set(cid, rec);
  pc.onicecandidate = (e) => { if (e.candidate) wnpSendSig({ ice: e.candidate.toJSON?.() || e.candidate }, cid); };
  if (WNP.stream) for (const t of WNP.stream.getTracks()) { try { pc.addTrack(t, WNP.stream); } catch { /* */ } }
  pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => {
    const d = pc.localDescription;
    if (d) wnpSendSig({ sdp: { type: d.type, sdp: d.sdp } }, cid);
  }).catch(() => {});
  setTimeout(() => { if (pc.connectionState !== "connected") startWatchJpegFallback(); }, 8000);
  return rec;
}
async function wnpHandleSig(m) {
  if (!m || m.from === CID || !m.payload) return;
  const pl = m.payload;
  if (pl.hello && WNP.hosting) { wnpViewerPc(m.from); return; }
  const rec = WNP.hosting ? WNP.viewers.get(m.from) : null;
  const pc = rec ? rec.pc : WNP.pc;
  const bag = rec ? rec.pendingIce : WNP.pendingIce;
  if (!pc) return;
  if (pl.sdp) {
    if (pc.signalingState === "stable" && pl.sdp.type === "answer") return;
    await pc.setRemoteDescription(pl.sdp);
    if (pl.sdp.type === "offer") {
      await pc.setLocalDescription(await pc.createAnswer());
      const d = pc.localDescription; if (d) wnpSendSig({ sdp: { type: d.type, sdp: d.sdp } });
    }
  }
  if (pl.ice) {
    if (!pc.remoteDescription) bag.push(pl.ice);
    else await pc.addIceCandidate(pl.ice);
  }
  if (pc.remoteDescription && bag.length) {
    for (const ice of bag.splice(0)) { try { await pc.addIceCandidate(ice); } catch { /* */ } }
  }
}
function wnpPoll() {
  if (!WNP.alive || !WNP.room) return;
  fetch(`${API}/np/sig?room=${encodeURIComponent(WNP.room)}&after=${WNP.after}&cid=${encodeURIComponent(CID)}`, { cache: "no-store" })
    .then((r) => r.json()).then(async (d) => {
      if (!d || d.error) return;
      if (Number.isFinite(d.after)) WNP.after = d.after;
      for (const m of (d.msgs || [])) { try { await wnpHandleSig(m); } catch { /* one bad SDP must not drop the ICE that follows */ } }
    })
    .catch(() => {}).finally(() => { if (WNP.alive) WNP.pollT = setTimeout(wnpPoll, 300); });
}
function wnpStop() {
  WNP.alive = false; WNP.hosting = false; clearTimeout(WNP.pollT);
  try { WNP.pc?.close(); } catch { /* */ }
  for (const rec of WNP.viewers.values()) { try { rec.pc?.close(); } catch { /* */ } }
  WNP.viewers.clear();
  try { WNP.stream?.getTracks().forEach((t) => t.stop()); } catch { /* */ }
  WNP.pc = null; WNP.stream = null; WNP.room = null; WNP.pendingIce = [];
  document.getElementById("wnp-video")?.remove();
}
// Safety net for watch parties: pushes JPEG frames to the /watch/:id/frame
// endpoint so a watcher whose WebRTC connection never comes up still sees
// something. Idempotent (checks window.__watchT) — safe to call more than
// once, from either the explicit "Start watch party" path or the connection
// watchdog in wnpStartHost below.
function startWatchJpegFallback() {
  if (window.__watchT) return;
  window.__watchT = setInterval(() => {
    const c = document.querySelector("#game canvas");
    if (!c || !window.__watchId || !c.toBlob) return;
    c.toBlob((blob) => {
      if (!blob) return;
      fetch(`${API}/watch/${window.__watchId}/frame`, { method: "PUT", body: blob, keepalive: true }).catch(() => {});
    }, "image/jpeg", 0.55);
  }, 160);
}
async function wnpStartHost() {
  const d = await fetch(`${API}/np/room`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
    body: JSON.stringify({ sys: window.__playSys, file: window.__playFile, name: document.title, cid: CID, watch: true }) }).then((r) => r.json());
  WNP.room = d.id; WNP.after = 0; WNP.alive = true; WNP.hosting = true;
  let stream = null;
  try {
    const canvas = document.querySelector("#game canvas");
    stream = window.EJS_emulator?.collectScreenRecordingMediaTracks?.(canvas, 60) || canvas?.captureStream?.(60) || null;
  } catch { /* */ }
  if (!stream || !stream.getTracks().length) { wnpStop(); return null; }
  WNP.stream = stream;
  // Each viewer gets their own peer connection when they say hello. One shared
  // connection used to accept the first answer and leave everyone else on a
  // blank picture.
  wnpPoll();
  return WNP.room;
}
function wnpStartWatch(room, onStream) {
  WNP.room = room; WNP.after = 0; WNP.alive = true; WNP.hosting = false;
  WNP.pc = new RTCPeerConnection({ iceServers: iceServers() });
  WNP.pc.onicecandidate = (e) => { if (e.candidate) wnpSendSig({ ice: e.candidate }); };
  WNP.pc.ontrack = (e) => onStream((e.streams && e.streams[0]) || new MediaStream([e.track]));
  wnpSendSig({ hello: true });
  wnpPoll();
}
async function autoJoinNetplay(wantRoom) {
  if (!wantRoom) { toast("Host hasn't created a room yet — they need to tap Netplay first"); return; }
  NP.joining = true;
  let lastError = null;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      await npJoin(wantRoom);
      NP.joining = false;
      toast(`Connected as Player ${NP.myP + 1}`);
      return;
    } catch (e) {
      lastError = e;
      npLog(`join attempt ${attempt}/6 failed: ${e?.message || e}`);
      // Full: a seat whose device just dropped frees after 15 s of silence,
      // which the normal retry back-off (~25 s) covers. Say so meanwhile.
      if (e?.full && attempt < 6) { toast(`All 4 seats are taken — waiting for a free seat… (${attempt}/5)`); await new Promise((r) => setTimeout(r, 1200 * attempt)); continue; }
      if (attempt < 6) {
        toast(`Connecting… retry ${attempt}/5`);
        await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
      }
    }
  }
  NP.joining = false;
  npStop();
  try { localStorage.removeItem("ssw:joinNp"); } catch { /* */ }
  try {
    const session = LS.get("lastSession", null);
    if (session?.role === "guest" && session.room === wantRoom) localStorage.removeItem("ssw:lastSession");
  } catch { /* */ }
  toast(lastError?.full ? "This game already has 4 players — you can watch instead"
    : `Couldn't join the game: ${lastError?.message || "timeout"}`);
}
function acceptInvite(inv) {
  // The invite can carry the host's party call — join it as a listener so the
  // guest is on the same voice channel while they play.
  if (inv.party) {
    partyJoin(inv.party).then(() => partyJoinCall(true)).catch(() => {});
  }
  const room = inv.room;
  const playHref = `#/play/${inv.sys}/${String(inv.file || "").split("/").map(encodeURIComponent).join("/")}`;
  if (!room) { toast("Host hasn't created a room yet"); return; }
  const same = window.__emuUp && window.__playSys === inv.sys && window.__playFile === inv.file;
  if (same) { autoJoinNetplay(room); return; }
  LS.set("joinNp", { sys: inv.sys, file: inv.file, room, t: Date.now() });
  if (location.hash === playHref) autoJoinNetplay(room);
  else location.hash = playHref;
}
// A link that opens the game and auto-joins the host's room (?join=<room> is
// consumed by the router, then the play route picks up ssw:joinNp).
function npInviteLink(sys, file, room) {
  const path = (location.pathname || "/").replace(/\?.*$/, "");
  const hash = `#/play/${encodeURIComponent(sys)}/${String(file || "").split("/").map(encodeURIComponent).join("/")}`;
  return `${location.origin}${path}?join=${encodeURIComponent(room || "")}${hash}`;
}
async function copyInviteLink(sys, file, room) {
  const link = npInviteLink(sys, file, room || window.__npRoom || NP.room);
  try { await navigator.clipboard.writeText(link); toast("Invite link copied — send it to your friend"); }
  catch { toast(link); }
}
function openNetplaySheet(sys, file, name) {
  const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } });
  const linked = NP.dc && NP.dc.readyState === "open";
  const role = NP.role === "host" ? "Player 1 · host" : NP.role === "guest" ? `Player ${(NP.myP || 1) + 1} · guest` : null;
  const status = linked
    ? `Linked — you are ${role}.` + (NP.video
        ? (NP.role === "host" ? " P2 is watching your screen." : " You're watching P1's screen.")
        : " Sharing inputs (best-effort sync).")
    : (NP.room ? "Room is up — invite someone; they join from the invite or Home." : "Create a room, then invite someone online.");
  const kids = [el("h3", { textContent: "Netplay" }), el("p", { className: "hint", textContent: status })];

  if (!linked && NP.role === "host" && NP.video) {
    kids.push(el("p", { className: "hint", style: "font-size:11px;opacity:.7", textContent: "Streaming is on — waiting for P2 to reconnect." }));
  }
  if (NP.role !== "guest") {
    kids.push(el("button", { className: prefs().npHostByDefault !== false ? "btn btn-primary" : "btn btn-ghost", style: "width:100%;margin:10px 0 6px",
      textContent: NP.room ? "Invite Player 2" : "Create room",
      onclick: async () => {
        o.remove();
        if (window.__watchT) { clearInterval(window.__watchT); window.__watchT = 0; }
        try {
          if (!NP.room) { await npHost({ sys, file, name }); toast("Room created — you are Player 1"); }
          const sb = document.getElementById("np-sync-btn");
          if (sb && !NP.video && npStateSyncAllowed()) { sb.hidden = false; sb.onclick = resyncNetplay; }
          // Make the room watchable so non-players can spectate (no controls).
          if (prefs().npWatch !== false) window.__sswStartWatch?.(true);
          window.__playPing?.(false);
          invitePicker({ sys, file, name, watch: window.__watchId });
        } catch (e) { toast(`Couldn't create a room: ${e?.message || "server unavailable"}`); npLog(`room create failed: ${e?.message || e}`); }
      } }));
  }
  // Joining is invite/presence only — no room-code box (removed by request).
  if (!linked && NP.role === "host") {
    kids.push(el("button", { className: "btn btn-ghost", style: "width:100%;margin:6px 0", textContent: "Retry connection",
      title: "Send a fresh offer if Player 2 is stuck connecting",
      onclick: async () => {
        try { NP.pc?.close(); } catch { /* */ }
        NP.pc = null; NP.dc = null; NP.dci = null;
        npStartPc(true);
        npIndicator();
        toast("Sent a fresh offer — waiting for Player 2");
        npLog("host retry: re-offered");
      } }));
  }
  if (NP.role === "host" && !NP.video && npStateSyncAllowed()) {
    kids.push(el("button", { className: "btn btn-ghost", style: "width:100%;margin:6px 0", textContent: "Sync screens",
      onclick: () => { o.remove(); resyncNetplay(); } }));
  }
  if (NP.room && NP.role !== "guest") {
    kids.push(el("button", { className: "btn btn-ghost", style: "width:100%;margin:6px 0", textContent: "🔗 Copy invite link",
      title: "Share a link that opens this game and auto-joins the room",
      onclick: () => copyInviteLink(sys, file, NP.room) }));
  }
  if (NP.role !== "guest" && !window.__watchId && window.__sswStartWatch) {
    kids.push(el("button", { className: "btn btn-ghost", style: "width:100%;margin:6px 0",
      textContent: "👁 Start watch party",
      title: "Let people join as viewers without taking Player 2",
      onclick: async () => { o.remove(); await window.__sswStartWatch(); } }));
  }
  if (linked) {
    const voiceOn = !!NP.mic;
    const vb = el("button", { className: "btn " + (voiceOn ? "btn-primary" : "btn-ghost"), style: "width:100%;margin:6px 0",
      textContent: voiceOn ? "🎙 Voice chat on" : "🎙 Voice chat",
      title: "Talk to each other over the same connection" });
    vb.onclick = async () => {
      const on = !NP.mic;
      if (!await npSetVoice(on)) return;
      setPref("npVoice", on);
      vb.classList.toggle("btn-primary", on); vb.classList.toggle("btn-ghost", !on);
      vb.textContent = on ? "🎙 Voice chat on" : "🎙 Voice chat";
      toast(on ? "Voice chat on" : "Voice chat off");
    };
    kids.push(vb);
    // All mic/voice tuning (open-mic vs PTT, noise cancelling, voice polish)
    // lives in one place — Sound settings — rather than scattered controls.
    // Close this sheet first: soundPanel() builds its own #help-overlay, and
    // two elements sharing that id at once would confuse the backdrop-tap
    // dismiss handlers (each checks e.target.id === "help-overlay").
    kids.push(el("button", { className: "btn btn-ghost", style: "width:100%;margin:6px 0",
      textContent: "⚙ Audio settings", title: "Microphone mode, noise cancelling, voice polish",
      onclick: () => { o.remove(); soundPanel(); } }));
    const rb = el("button", { className: "btn " + (NP.meReady ? "btn-primary" : "btn-ghost"), style: "width:100%;margin:6px 0",
      textContent: NP.meReady ? "✓ Ready — waiting for " + (NP.role === "host" ? "P2" : "P1") : "I'm ready",
      title: "Tell the other player you're set" });
    rb.onclick = () => {
      NP.meReady = !NP.meReady;
      try { NP.dc.send(JSON.stringify({ t: "ready", r: NP.meReady })); } catch { /* */ }
      rb.classList.toggle("btn-primary", NP.meReady); rb.classList.toggle("btn-ghost", !NP.meReady);
      rb.textContent = NP.meReady ? "✓ Ready — waiting for " + (NP.role === "host" ? "P2" : "P1") : "I'm ready";
      if (NP.meReady && NP.peerReady) toast("Both ready — go!");
    };
    kids.push(rb);
    if (NP.mic) {
      const mb = el("button", { className: "btn btn-ghost", style: "width:100%;margin:6px 0",
        textContent: NP.micMuted ? "🔇 Mic muted — tap to unmute" : "🎙 Mic live — tap to mute",
        title: "Mute or unmute your microphone" });
      mb.onclick = () => {
        NP.micMuted = !NP.micMuted; npApplyMicMute();
        mb.textContent = NP.micMuted ? "🔇 Mic muted — tap to unmute" : "🎙 Mic live — tap to mute";
        toast(NP.micMuted ? "Mic muted" : "Mic live");
      };
      kids.push(mb);
    }
  }
  if (NP.role && (linked || NP.room)) {
    kids.push(el("button", { className: "btn btn-ghost", style: "width:100%;margin:6px 0;color:var(--pink,#ff5fa2)",
      textContent: "Leave netplay", title: "Disconnect and stop sharing",
      onclick: () => { npLeave(); o.remove(); toast("Left netplay"); } }));
  }

  const prefRow = (label, key) => {
    const inp = el("input", { type: "checkbox", checked: prefs()[key] !== false });
    inp.onchange = () => { setPref(key, inp.checked); npLog(`${key}=${inp.checked}`); };
    return el("label", { style: "display:flex;gap:8px;align-items:center;margin:6px 0;font-size:12px;cursor:pointer" }, inp, label);
  };
  kids.push(el("div", { style: "margin-top:10px;padding-top:10px;border-top:1px solid var(--line,#232330)" },
    prefRow("Auto-unmute P2's video", "npAutoUnmute"),
    prefRow("Let friends join my games", "npOpen"),
    prefRow("Let friends watch (no controls)", "npWatch"),
    el("label", { style: "display:flex;gap:8px;align-items:center;margin:6px 0;font-size:12px" },
      (() => {
        const s = el("select", {}, ...[["auto", "Auto (recommended)"], ["input", "Lowest lag (share inputs)"], ["video", "Mirror my screen (video)"]]
          .map(([v, t]) => el("option", { value: v, textContent: t, selected: (prefs().npMode || "auto") === v })));
        s.onchange = () => { setPref("npMode", s.value); toast("Netplay mode saved — restart netplay to apply"); };
        return s;
      })(),
      el("span", { textContent: "Netplay mode" })),
    el("button", { className: "btn btn-ghost", style: "width:100%;margin:6px 0", textContent: "🎚 Sound settings (mic mode, noise cancelling, voice polish)",
      onclick: () => { o.remove(); soundPanel(); } }),
    prefRow("I usually host", "npHostByDefault")));

  const diag = el("details", { style: "margin-top:12px" },
    el("summary", { className: "hint", style: "cursor:pointer", textContent: "Diagnostics" }),
    el("p", { className: "hint", style: "font-size:11px;opacity:.8;margin:8px 0 2px",
      textContent: `role=${NP.role || "-"} peer=${NP.peerRole || "-"} mode=${NP.video ? "player-stream" : "input-echo"} pc=${NP.pc?.connectionState || "-"} ice=${NP.pc?.iceConnectionState || "-"} cands=${Object.entries(NP.iceCand || {}).map(([k, v]) => `${k}×${v}`).join(",") || "-"} dc=${NP.dc?.readyState || "-"} dci=${NP.dci?.readyState || "-"} room=${NP.room || "-"} rtt=${NP.rtt || "-"}ms states=${NP.sent}/${NP.recv} inputs=${NP.inputsSent}/${NP.inputsApplied} sync=${NP.lastSyncError || "ok"}` }));
  if (window.__npLast) diag.append(el("p", { className: "hint", style: "font-size:11px;opacity:.6", textContent: "last: " + window.__npLast }));
  kids.push(diag);
  kids.push(el("button", { className: "btn btn-ghost", style: "width:100%;margin:8px 0 0", textContent: "Close", onclick: () => o.remove() }));
  o.append(el("div", { className: "help-card" }, ...kids));
  uiRoot().append(o);
}
async function resyncNetplay() {
  if (NP.video) { toast("Not needed — P2 mirrors your screen"); return; }
  if (NP.role !== "host") { toast("Only the host can sync"); return; }
  if (!NP.dc || NP.dc.readyState !== "open") { toast("Netplay isn't linked yet"); return; }
  if (await npSendState(true)) toast("Sent your screen to P2");
  else toast(`Sync failed — ${NP.lastSyncError || "open Diagnostics for the reason"}`);
}
// Send the host's current savestate, chunked to stay under the datachannel's
// max message size. Backpressure prevents large states from overflowing the
// WebRTC queue and an id prevents overlapping transfers from being applied.
async function npSendState(manual = false) {
  const gm = window.EJS_emulator?.gameManager;
  const fail = (reason) => { NP.lastSyncError = reason; npLog(`sync skip: ${reason}`); return false; };
  if (NP.role !== "host") return fail("only Player 1 can sync");
  if (!gm?.getState) return fail("emulator state export is unavailable");
  const targets = [NP.dc, ...[...(NP.extras?.values() || [])].map((r) => r.dc)].filter((dc) => dc && dc.readyState === "open");
  if (!targets.length) return fail("data channel is not open");
  if (NP.txBusy) {
    if (!manual || !NP.syncPromise) return fail("previous state is still sending");
    npLog("manual sync waiting for automatic sync");
    try { await NP.syncPromise; } catch { /* the original transfer logged its reason */ }
    if (!NP.dc || NP.dc.readyState !== "open") return fail("data channel closed while waiting");
    if (NP.txBusy) return fail("previous state is still sending");
  }
  NP.txBusy = true;
  const transfer = (async () => {
    try {
    const st = gm.getState();
    const buf = st instanceof Uint8Array ? st : new Uint8Array(st);
    if (!buf.length) return fail("emulator returned an empty state");
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const CH = 16384;
    for (const dc of targets) { try { dc.send(JSON.stringify({ t: "sc", id, n: buf.length })); } catch { /* */ } }
    for (let o = 0; o < buf.length; o += CH) {
      const slice = buf.subarray(o, Math.min(o + CH, buf.length));
      for (const dc of targets) {
        while (dc.readyState === "open" && dc.bufferedAmount > 256 * 1024) {
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        if (dc.readyState === "open") dc.send(slice);
      }
    }
    NP.sent++; NP.lastSyncError = "";
    npLog(`state sent ${buf.length}B id=${id}`);
    return true;
    } catch (e) { return fail(`state transfer failed: ${e?.message || e}`); }
    finally { NP.txBusy = false; }
  })();
  NP.syncPromise = transfer;
  try { return await transfer; }
  finally { if (NP.syncPromise === transfer) NP.syncPromise = null; }
}
function maybeResumeSession() {
  const s = LS.get("lastSession", null);
  if (!s || !s.sys || !s.file || s.sys === "upload") return false;
  if (Date.now() - (s.t || 0) > 15 * 60 * 1000) return false;
  const h = (location.hash || "").replace(/^#\/?/, "");
  if (h && h !== "play") return false;
  // Do not write joinNp from a guest lastSession. That seated a solo reopen
  // as Player 2 of a room the host had already left.
  LS.set("joinNp", null);
  location.replace("#/play/" + encodeURIComponent(s.sys) + "/" + String(s.file).split("/").map(encodeURIComponent).join("/"));
  return true;
}
const CID = (() => {
  try {
    let c = localStorage.getItem("ssw:cid");
    if (!c) { c = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("ssw:cid", c); }
    return c;
  } catch { return "anon"; }
})();
// The arcade server sits behind a localhost reverse proxy. Without a per
// browser id, rate limits collapse every player into 127.0.0.1 and one busy
// tab (JPEG watch) rejects everyone else's room create and invites.
(() => {
  const orig = window.fetch.bind(window);
  window.fetch = (input, init) => {
    try {
      const url = typeof input === "string" ? input : (input && input.url) || "";
      const same = url.startsWith("/") || url.startsWith(location.origin);
      if (same && CID && CID !== "anon") {
        const headers = new Headers((init && init.headers) || (typeof input !== "string" && input && input.headers) || undefined);
        if (!headers.has("x-ssw-client")) headers.set("x-ssw-client", CID);
        if (typeof input === "string") return orig(input, { ...(init || {}), headers });
        return orig(new Request(input, { ...(init || {}), headers }));
      }
    } catch { /* fall through */ }
    return orig(input, init);
  };
})();
// In the Android app, hand our presence id to the native side so it can watch
// for netplay invites natively while the WebView is backgrounded/throttled.
function notifySecret() {
  try {
    let k = localStorage.getItem("ssw:notifyKey");
    if (!k || !/^[a-f0-9]{32}$/.test(k)) {
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      k = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
      localStorage.setItem("ssw:notifyKey", k);
    }
    return k;
  } catch { return ""; }
}
function notifyHdr() {
  const k = notifySecret();
  return k ? { "x-ssw-notify": k } : {};
}
function notifyApp() {
  if (!window.SSNotify) return;
  try { window.SSNotify.postMessage(JSON.stringify({
    cid: CID, origin: location.origin, on: prefs().netplay !== false,
    notifyKey: notifySecret(), partyId: (typeof PARTY !== "undefined" && PARTY.id) || null,
    watcher: typeof PARTY !== "undefined" && !!PARTY.watcher, muted: typeof PARTY !== "undefined" && !!PARTY.muted,
    // RV-24: the background poll sends the sign-in so game-night reminders
    // reach the account. RV-28: owner=true lets the app keep the token for
    // its Start/Stop RetroVerse buttons (the starter checks it is the owner).
    auth: AUTH.token || null, owner: !!AUTH.isAdmin,
  })); } catch { /* */ }
}
addEventListener("ssw-prefs", notifyApp);
addEventListener("ssw-auth", notifyApp);
addEventListener("load", () => setTimeout(notifyApp, 800));
const ROM_CACHE_CAP = 1610612736;                                 // 1.5 GiB IndexedDB budget
const ROM_CACHE_MAX_ITEM = 805306368;                             // don't cache a single file bigger than 768 MiB
const YT_CHANNEL = "https://www.youtube.com/@shadowswordsttv";
const SOCIALS = [
  ["Facebook", "https://www.facebook.com/ShadowSwordsQc", "f", "#1877f2"],
  ["Instagram", "https://www.instagram.com/1shadowswords/", "◎", "#e1306c"],
  ["YouTube", "https://www.youtube.com/@shadowswordsttv", "▶", "#ff0000"],
  ["TikTok", "https://www.tiktok.com/@1shadowswords", "♪", "#25f4ee"],
  ["X", "https://x.com/XEricChalifoux", "𝕏", "#ffffff"],
  ["Rumble", "https://rumble.com/c/c-7883882", "▲", "#85c742"],
];
const DISCORD = "https://discord.gg/QnMc35rUdB";
const PAGE = 90;
const COLLAGE_SYSTEMS = ["atari2600", "archimedes", "3do", "wii", "xbox", "gba", "psx", "gc"];

// curated couch / netplay night — files verified against this library
const MULTIPLAYER_PICKS = [
  { sys: "n64", file: "Mario Kart 64 (NA).z64", tag: "4P" },
  { sys: "n64", file: "Super Smash Bros. (NA).z64", tag: "4P" },
  { sys: "n64", file: "Mario Party (NA).z64", tag: "4P" },
  { sys: "n64", file: "GoldenEye 007 (NA).z64", tag: "4P" },
  { sys: "n64", file: "Diddy Kong Racing (NA, Rev 1).z64", tag: "4P" },
  { sys: "n64", file: "Mario Tennis (NA).z64", tag: "4P" },
  { sys: "snes", file: "Super Mario Kart (NA).sfc", tag: "2P" },
  { sys: "snes", file: "Super Bomberman (NA).sfc", tag: "4P" },
  { sys: "snes", file: "NBA Jam (NA, Rev 1).sfc", tag: "2P" },
  { sys: "snes", file: "Contra III - The Alien Wars (NA).sfc", tag: "2P" },
  { sys: "snes", file: "Kirby Super Star (NA).sfc", tag: "2P" },
  { sys: "snes", file: "Micro Machines (NA).sfc", tag: "2P" },
  { sys: "genesis", file: "Streets of Rage 2 (U) [!].zip", tag: "2P" },
  { sys: "genesis", file: "Golden Axe (JU) (REV 00) [!].zip", tag: "2P" },
  { sys: "nes", file: "Teenage Mutant Ninja Turtles (U) [!].nes", tag: "2P" },
  { sys: "nes", file: "Double Dragon II - The Revenge (U) (PRG1) [!].nes", tag: "2P" },
  { sys: "gba", file: "Advance Wars (NA, Rev 1).gba", tag: "2P" },
  { sys: "psx", file: "Crash Team Racing.img", tag: "4P" },
];
const SYS_NOTES = {
  cps1: "Needs an FBNeo-era romset. Current dumps often fail with “missing files for THIS VERSION”.",
  cps2: "Needs an FBNeo-era romset. Current dumps often fail with “missing files for THIS VERSION”.",
  mame: "Needs a MAME 2003-Plus (0.78) set. Newer romsets won't load.",
  neogeo: "Needs a matching FBNeo set plus neogeo.zip in BIOS.",
  amiga: "PUAE is experimental here — WHDLoad/ADF titles often won't boot.",
  amiga500: "Amiga 500 uses the A500 kickstart. ADF zips boot more often than WHDLoad packs.",
  pcecd: "Boots via syscard3; multi-track .cue discs are hit-or-miss.",
  "tg-cd": "Boots via syscard3; multi-track .cue discs are hit-or-miss.",
  segacd: "Needs the region BIOS. Multi-track .cue images sometimes hang black.",
  n64: "Heavy core. Fast-forward helps menus; netplay wants a fast local link.",
  psx: "Heavy core. Disc images (.cue/.bin) beat .img when they exist.",
  nds: "Touch screen is the mouse. Dual-screen layout lives in the emulator menu.",
};
const TITLE_NOTES = [
  { sys: "n64", re: /smash/i, n: "4 players. Extra pads map to P2–P4 automatically." },
  { sys: "n64", re: /mario kart/i, n: "4 players. Mirror mode is in the Grand Prix menu." },
  { sys: "n64", re: /goldeneye|perfect dark/i, n: "4 players. Start a multiplayer match from the title, not the campaign." },
  { sys: "n64", re: /mario party/i, n: "4 players. Mini-games need all pads plugged in before the board." },
  { sys: "snes", re: /bomberman/i, n: "Up to 4 players. Battle mode is the netplay one." },
  { sys: "snes", re: /mario kart/i, n: "2 players. Battle mode is VS on the title." },
  { sys: "genesis", re: /streets of rage/i, n: "2 players. P2 joins at the character select." },
];
function notesFor(sys, file, name) {
  const out = [];
  if (SYS_NOTES[sys]) out.push(SYS_NOTES[sys]);
  const hay = `${name || ""} ${file || ""}`;
  for (const t of TITLE_NOTES) if (t.sys === sys && t.re.test(hay)) out.push(t.n);
  return out;
}

const view = $("#view");
const state = { sys: null, systems: {}, cache: {}, search: null, render: 0 };

// route hot-linked libretro art through the self-host proxy (rate-limit + cache);
// public mirror keeps the raw URL and leans on the onerror fallback below.
const LR_RAW = "https://raw.githubusercontent.com/libretro-thumbnails/";
const artUrl = (u) => (SELF_HOSTED && u && u.startsWith(LR_RAW)) ? "/thumb/" + u.slice(LR_RAW.length) : u;
// when box art 404s (GH raw throttling, dead link), swap in the text placeholder
document.addEventListener("error", (e) => {
  const img = e.target;
  if (img.tagName !== "IMG" || img.dataset.fb) return;
  img.dataset.fb = "1";
  const box = img.closest(".tile-art, .hero-art, .coll-cover");
  if (!box) { img.style.visibility = "hidden"; return; }
  if (box.classList.contains("coll-cover")) { img.remove(); return; }
  img.replaceWith(el("div", { className: "ph", textContent: img.alt || "" }));
}, true);

/* ---- local prefs: favorites + recently played --------------------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem("ssw:" + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("ssw:" + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const favList = () => LS.get("favs", []);
const isFav = (sys, id) => favList().some((f) => f.sys === sys && f.id === id);
function toggleFav(g) {
  const l = favList();
  const i = l.findIndex((f) => f.sys === g._sys && f.id === g.id);
  if (i >= 0) l.splice(i, 1);
  else l.unshift({ sys: g._sys, id: g.id, name: g.name, img: g.img || null,
    file: g.file || null, year: g.year || null, genre: g.genre || null });
  LS.set("favs", l.slice(0, 400));
  window.dispatchEvent(new Event("ssw-favs"));
  return i < 0;
}
const recentList = () => LS.get("recent", []);
// RV-07: personal lists. Play next keeps its original storage keys; each list
// is its own account setting so one save stays well under the 8 KB body cap.
const SHELVES = [
  { key: "next", setting: "playNext", ls: "play-next", title: "Play next" },
  { key: "done", setting: "shelfDone", ls: "shelf-done", title: "Finished" },
  { key: "coop", setting: "shelfCoop", ls: "shelf-coop", title: "Couch co-op" },
];
const shelfDef = (key) => SHELVES.find((x) => x.key === key) || SHELVES[0];
const playNextList = (key = "next") => {
  const def = shelfDef(key);
  const data = signedIn() ? AUTH.user.settings?.[def.setting] : LS.get(def.ls, null);
  return data && typeof data === "object" ? {
    title: String(data.title || def.title).slice(0, 40),
    games: Array.isArray(data.games) ? data.games.filter(g => g && typeof g.sys === "string" && typeof g.id === "string").slice(0, 24) : [],
  } : { title: def.title, games: [] };
};
function savePlayNext(data, key = "next") {
  const def = shelfDef(key);
  const clean = { title: String(data.title || def.title).trim().slice(0, 40) || def.title,
    games: (Array.isArray(data.games) ? data.games : []).slice(0, 24).map(g => ({
      sys: String(g.sys || "").slice(0, 30), id: String(g.id || "").slice(0, 120),
      name: String(g.name || "Unknown game").slice(0, 80),
    })).filter(g => g.sys && g.id) };
  if (signedIn()) {
    AUTH.user.settings = { ...AUTH.user.settings, [def.setting]: clean };
    apiAuth("update", { settings: { [def.setting]: clean } }).catch(() => toast(`Couldn't sync ${clean.title}. Check your connection.`));
  } else LS.set(def.ls, clean);
  window.dispatchEvent(new Event("ssw-play-next"));
}
// Toggle one game on one list; returns true when it is now on the list.
function toggleShelf(key, g) {
  const current = playNextList(key);
  const i = current.games.findIndex((x) => x.sys === g.sys && x.id === String(g.id));
  if (i >= 0) current.games.splice(i, 1);
  else if (current.games.length >= 24) { toast(`${current.title} can hold up to 24 games`); return true; }
  else current.games.push({ sys: g.sys, id: String(g.id), name: g.name });
  savePlayNext(current, key);
  toast(i >= 0 ? `Removed from ${current.title}` : `Added to ${current.title}`);
  return i < 0;
}
function addToShelfDialog(g) {
  const returnFocus = document.activeElement;
  const dialog = streamDialog("Add to a list");
  const box = el("div", { className: "shelf-pick" });
  const draw = () => box.replaceChildren(...SHELVES.map((def) => {
    const list = playNextList(def.key);
    const on = list.games.some((x) => x.sys === g.sys && x.id === String(g.id));
    return el("button", { className: "btn " + (on ? "btn-primary" : "btn-ghost"), type: "button", ariaPressed: String(on),
      textContent: `${on ? "✓ " : "+ "}${list.title} (${list.games.length})`,
      onclick: () => { toggleShelf(def.key, g); draw(); } });
  }));
  draw();
  dialog.append(el("p", { className: "hint", textContent: catalogDisplayName(g) }), box,
    el("p", { className: "hint", textContent: signedIn() ? "Your lists sync with your account." : "Lists are saved on this device. Sign in to sync them." }),
    el("div", { className: "stream-actions" },
      el("a", { className: "btn btn-ghost", href: "#/play-next", textContent: "Open my lists", onclick: () => dialog.close() }),
      el("button", { className: "btn btn-ghost", type: "button", textContent: "Done", onclick: () => dialog.close() })));
  dialog.addEventListener("close", () => returnFocus?.focus?.(), { once: true });
  box.querySelector("button")?.focus();
}
const streamRecentList = () => LS.get("stream-recent", []);
function pushStreamRecent(sys, file, name) {
  if (prefs().keepHistory === false) return;
  const l = streamRecentList().filter(r => !(r.sys === sys && r.file === file));
  l.unshift({sys, file, name, t:Date.now()});
  LS.set("stream-recent", l.slice(0, 24));
}

// Recently streamed entries only kept a name, so the shelf showed the
// placeholder for every game. Art comes from the console's stream list
// (which has covers) and is remembered on the entry afterwards.
const streamImgUrl = (img) => img && img.startsWith("/stream/") ? API + img : img;
let _streamArtFill = null;
function streamRecentArt(r) {
  const art = coverArt({ name: r.name, sys: r.sys, img: r.img ? streamImgUrl(r.img) : null });
  if (!r.img && r.sys && r.file) {
    (_streamArtFill ||= { bySys: {}, timer: 0 });
    (_streamArtFill.bySys[r.sys] ||= []).push({ r, art });
    clearTimeout(_streamArtFill.timer);
    _streamArtFill.timer = setTimeout(fillStreamRecentArt, 50);
  }
  return art;
}
async function fillStreamRecentArt() {
  const job = _streamArtFill; _streamArtFill = null;
  if (!job) return;
  const found = {};
  for (const [sys, items] of Object.entries(job.bySys).slice(0, 8)) {
    let games = [];
    try { games = (await streamRequest(`/stream/${sys}/list`)).games || []; } catch { continue; }
    for (const { r, art } of items) {
      const g = games.find((x) => x.file === r.file);
      if (!g?.img) continue;
      found[sys + "\0" + r.file] = g.img;
      if (art.isConnected) art.replaceWith(coverArt({ name: r.name, sys, img: streamImgUrl(g.img) }));
    }
  }
  if (Object.keys(found).length)
    LS.set("stream-recent", streamRecentList().map((x) => found[x.sys + "\0" + x.file] ? { ...x, img: found[x.sys + "\0" + x.file] } : x));
}

function streamedHistoryShelf() {
  const recent = streamRecentList();
  if (!SELF_HOSTED || !recent.length) return null;
  const section = shelf({
    title: "Recently streamed", count: recent.length,
    note: "Reopen a game page, then choose Play. In-game saves must be loaded inside the emulator or game.",
    tiles: recent.map(r => el("a", {className:"tile wide",href:streamGameHref(r.sys,r.file)},
      streamRecentArt(r),
      el("div", {className:"tile-cap"},el("div", {className:"t",textContent:r.name}),
        el("div", {className:"s",textContent:`${STREAM_SYSTEMS.find(c=>c.id===r.sys)?.name || r.sys} · Reopen game page`}),
        el("div", {className:"s",textContent:Number.isFinite(r.t) ? `Last opened ${new Date(r.t).toLocaleDateString()}` : "Date unknown"}))))
  });
  section.append(el("button", {className:"btn btn-ghost",type:"button",textContent:"Clear streamed history",
    onclick:()=>{ LS.set("stream-recent", []); router(); }}));
  return section;
}

function pushRecent(sys, file, name, img) {
  if (prefs().keepHistory === false) return;
  const l = recentList().filter((r) => !(r.sys === sys && r.file === file));
  l.unshift({ sys, file, name, img: img || null, t: Date.now() });
  LS.set("recent", l.slice(0, 24));
}

// RV-05: play history. "playtime" (key -> seconds) keeps its original shape
// for export/import; "playmeta" adds name + last played, "playlog" daily
// totals (local date -> seconds, ~13 months). All stay on this device.
const localDay = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
function recordPlaytime(key, secs, name, at) {
  if (prefs().keepHistory === false) return;
  const pt = LS.get("playtime", {}); pt[key] = (pt[key] || 0) + secs; LS.set("playtime", pt);
  const pm = LS.get("playmeta", {});
  pm[key] = { name: String(name || pm[key]?.name || "").slice(0, 120), last: Math.max(at || Date.now(), pm[key]?.last || 0), n: pm[key]?.n || 0 };
  LS.set("playmeta", pm);
  const log = LS.get("playlog", {}); const day = localDay(at || Date.now());
  log[day] = (log[day] || 0) + secs;
  const keys = Object.keys(log).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - 400))) delete log[k];
  LS.set("playlog", log);
}
// RV-34: per year, the longest single session and time played with each
// friend (netplay room partners, names as the server saw them). Device-only.
function recordYearExtras({ key, name, sessionSecs, secs, partners, at }) {
  if (prefs().keepHistory === false) return;
  const y = String(new Date(at || Date.now()).getFullYear());
  if (sessionSecs > 0) {
    const lg = LS.get("longest", {});
    if (!lg[y] || sessionSecs > lg[y].secs) { lg[y] = { secs: Math.round(sessionSecs), key, name: String(name || "").slice(0, 120), at: at || Date.now() }; LS.set("longest", lg); }
  }
  if (secs > 0 && partners?.length) {
    const pw = LS.get("playwith", {}); const yr = (pw[y] ||= {});
    for (const n of new Set(partners)) yr[n] = (yr[n] || 0) + secs;
    for (const k of Object.keys(pw)) if (+k < +y - 2) delete pw[k];
    LS.set("playwith", pw);
  }
}
function countPlaySession(key, name, at) {
  if (!key || prefs().keepHistory === false) return;
  const pm = LS.get("playmeta", {});
  pm[key] = { name: String(name || pm[key]?.name || "").slice(0, 120), last: Math.max(at || Date.now(), pm[key]?.last || 0), n: (pm[key]?.n || 0) + 1 };
  LS.set("playmeta", pm);
}
// Streamed games: the stream is another site, so the server times each job
// (watched time only) and this device asks about the jobs it launched.
const streamPlayKey = (sys, file) => `${sys}/${file || "session"}`;
function noteStreamPlay(job, sys, file, name) {
  if (!job || prefs().keepHistory === false) return;
  const l = LS.get("stream-plays-pending", []).filter((x) => x.id !== job);
  l.push({ id: job, sys, file: file || "", name: String(name || "").slice(0, 120), t: Date.now() });
  LS.set("stream-plays-pending", l.slice(-40));
}
async function syncStreamPlaytime() {
  const pending = LS.get("stream-plays-pending", []);
  if (!SELF_HOSTED || !pending.length) return false;
  let plays;
  try { plays = (await streamRequest(`/stream/played?ids=${pending.map((x) => x.id).join(",")}`)).plays || {}; }
  catch { return false; }
  const keep = [], now = Date.now(); let changed = false;
  for (const x of LS.get("stream-plays-pending", [])) {
    const p = plays[x.id];
    if (p && p.done) {
      const key = streamPlayKey(x.sys, x.file);
      if (p.secs > 0) { recordPlaytime(key, p.secs, x.name, p.start); countPlaySession(key, x.name, p.start); recordYearExtras({ key, name: x.name, sessionSecs: p.secs, at: p.start }); changed = true; }
    } else if (p ? now - x.t < 14 * 864e5 : now - x.t < 864e5) keep.push(x);
  }
  LS.set("stream-plays-pending", keep);
  return changed;
}
function clearPlayHistory(key) {
  if (!key) {
    for (const k of ["playtime", "playmeta", "playlog", "recent", "stream-recent", "stream-plays-pending", "longest", "playwith"]) LS.set(k, /recent|pending/.test(k) ? [] : {});
    return;
  }
  const [sys, ...rest] = key.split("/"); const file = rest.join("/");
  for (const k of ["playtime", "playmeta"]) { const o = LS.get(k, {}); delete o[key]; LS.set(k, o); }
  LS.set("recent", recentList().filter((r) => !(r.sys === sys && r.file === file)));
  LS.set("stream-recent", streamRecentList().filter((r) => streamPlayKey(r.sys, r.file) !== key));
}
const fmtPlay = (secs) => secs >= 3600 ? `${(secs / 3600).toFixed(secs >= 36000 ? 0 : 1)} h`
  : secs >= 60 ? `${Math.round(secs / 60)} min` : secs > 0 ? "under a minute" : "0 min";

/* ---- accounts + preferences -------------------------------------- */
const PREF_DEFAULTS = {
  lite: false, autoResume: true, musicShuffle: false, videoFilter: "pixel",
  region: "", playingToasts: true, confirmOverwrite: false, previewSound: true,
  netplay: true, netplayName: "", npAutoUnmute: true, npHostByDefault: true, npVoice: false, npPTT: false,
  ffPadButton: 7, slowPadButton: 6, pttPadButton: -1,
  ffKey: "", slowKey: "", pttKey: "",
  micMode: "open", noiseLevel: "light", voiceFx: "none",
  npMode: "auto", npOpen: true, npWatch: true, npTurnUrl: "", npTurnUser: "", npTurnPass: "",
  padLayout: "auto",
  raEnabled: false, raUser: "", raKey: "",
  keepHistory: true,
};
const AUTH = { token: LS.get("auth", null), user: null };
const authHdr = () => AUTH.token ? { "x-ssw-auth": AUTH.token } : {};
const signedIn = () => !!AUTH.user;

function prefs() {
  const local = LS.get("settings", {});
  const remote = (AUTH.user && AUTH.user.settings) || {};
  return { ...PREF_DEFAULTS, ...local, ...remote };
}
function setPref(k, v) {
  const local = LS.get("settings", {}); local[k] = v; LS.set("settings", local);
  if (AUTH.user) {
    AUTH.user.settings = { ...(AUTH.user.settings || {}), [k]: v };
    apiAuth("update", { settings: { [k]: v } }).catch(() => {});
  }
  window.dispatchEvent(new Event("ssw-prefs"));
}
async function apiAuth(action, body) {
  let r;
  try {
    r = await fetch(`${API}/auth/${action}`, {
      method: action === "me" ? "GET" : "POST",
      headers: { "content-type": "application/json", "x-ssw-client": CID, ...authHdr() },
      body: action === "me" ? undefined : JSON.stringify(body || {}),
    });
  } catch {
    throw new Error(SELF_HOSTED
      ? "The RetroVerse server is unreachable. Check your Tailnet connection and try again."
      : "The public site cannot reach the account server. Open RetroVerse on the Tailnet or use the app.");
  }
  const raw = await r.text();
  let data = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { /* retain the useful text below */ }
  if (!r.ok) {
    const message = data.error || raw.trim() || r.statusText || `Request failed (${r.status})`;
    const retry = r.headers.get("retry-after");
    throw Object.assign(new Error(retry ? `${message} Try again in ${retry} seconds.` : message), { status: r.status });
  }
  return data;
}
function setSession(token, user) {
  AUTH.token = token || AUTH.token; AUTH.user = user;
  AUTH.isAdmin = !!(user && user.admin);
  if (token) LS.set("auth", token);
  window.dispatchEvent(new Event("ssw-auth"));
  applyPrefs();
}
async function signOut() {
  if (kidLock() && !(await kidLockClear())) return;   // RV-37: locked device needs the PIN
  signOutNow();
}
// Without the PIN check: an expired sign-in (a locked device then shows its lock screen).
function signOutNow() {
  AUTH.token = null; AUTH.user = null; AUTH.isAdmin = false;
  try { localStorage.removeItem("ssw:auth"); } catch { /* */ }
  window.dispatchEvent(new Event("ssw-auth"));
  toast("Signed out");
}
// Resolves once the saved sign-in has been checked (or after 5 s), so pages
// opened directly don't treat a signed-in visitor as signed out.
function authSettled() {
  if (!AUTH.token || AUTH.user) return Promise.resolve();
  return new Promise((done) => {
    const t = setTimeout(done, 5000);
    window.addEventListener("ssw-auth", () => { clearTimeout(t); done(); }, { once: true });
  });
}
async function hydrateAuth() {
  if (!AUTH.token) { applyPrefs(); return; }
  try { const { user } = await apiAuth("me"); setSession(null, user); }
  catch (e) { if (e.status === 401) signOutNow(); applyPrefs(); }
}
const ACCENTS = { cyan: "#1fe6ff", pink: "#ff2bd0", green: "#38f5a8", orange: "#ff9d3d", purple: "#b568ff", gold: "#ffd23d" };
function applyPrefs() {
  const p = prefs();
  document.body.classList.toggle("lite", p.lite === true);
  const a = ACCENTS[p.accent];
  const r = document.documentElement.style;
  // "cyan" is the stylesheet default — let the CSS token own it, only override for the rest
  if (a && p.accent && p.accent !== "cyan") { r.setProperty("--cyan", a); r.setProperty("--accent-2", a); }
  else { r.removeProperty("--cyan"); r.removeProperty("--accent-2"); }
}

/* ---- data ---------------------------------------------------------- */
async function getSystems() {
  if (!state.sys) {
    state.sys = await fetch("data/systems.json").then((r) => r.json());
    for (const s of state.sys.systems) state.systems[s.id] = s;
    applyNativeOnly();
    $("#footcount").textContent =
      `${state.sys.total.toLocaleString()} games · ${state.sys.systems.length} systems`;
  }
  return kidLib() ? { ...state.sys, systems: state.sys.systems.filter((s) => kidSysOk(s.id)) } : state.sys;   // RV-37
}
// App 1.8.1+: consoles with no browser emulator that the app's native player
// runs (ZX Spectrum, Amstrad CPC, MSX, Atari 800/ST, X68000, ...). The app
// lists them as "n:<system>"; in the app they become playable like any other.
function applyNativeOnly() {
  if (!state.sys || !IN_APP || !window.SSNative || prefs().nativePlayer === false) return false;
  const ids = window.__sswNative || [];
  let changed = false;
  for (const s of state.sys.systems) {
    if (!s.playable && ids.includes("n:" + s.id)) { s.playable = true; s.core = "n:" + s.id; s.appOnly = true; changed = true; }
  }
  return changed;
}
// Box art for a game the app keeps offline (absolute URL, or "").
function nativeArtUrl(sys, file) {
  try {
    const g = (state.cache[sys] || []).find((x) => x.file === file);
    return g?.img ? new URL(artUrl(g.img), location.href).href : "";
  } catch { return ""; }
}
// App-only consoles whose core reads only some of the library's file types
// (b2 takes BBC discs, not tapes).
const NATIVE_FORMATS = { bbcmicro: /\.(ssd|dsd|zip)$/i };
function nativeFormatOk(sysId, file) {
  const m = meta(sysId), re = NATIVE_FORMATS[sysId];
  return !(m?.appOnly && re && file && !re.test(file));
}
window.addEventListener("ssw-native-ready", () => {
  if (applyNativeOnly() && !/^#\/play\//.test(location.hash)) router();
});
async function getSystem(id) {
  if (!state.cache[id]) {
    state.cache[id] = await fetch(`data/${id}.json`).then((r) => r.json());
    for (const g of state.cache[id]) g._sys = id;
  }
  return kidLib() ? state.cache[id].filter((g) => kidGameOk(id, g)) : state.cache[id];   // RV-37
}
async function getSearch() {
  if (!state.search) state.search = await fetch("data/search.json").then((r) => r.json());
  return kidLib() ? state.search.filter((r) => kidGameOk(r[1], r[2])) : state.search;   // RV-37
}
const meta = (id) => state.systems[id] || { id, name: id };
const sysName = (id) => meta(id).name;
// hero art fallback for a system: hardware photo, else white wordmark
const sysArt = (m) => m.photo
  ? el("img", { src: m.photo, alt: m.name, style: "object-fit:contain;padding:6%" })
  : (m.logo ? el("img", { src: m.logo, alt: m.name, className: "console-logo", style: "object-fit:contain;padding:12%;width:auto;max-width:70%;max-height:55%" }) : null);

/* ---- components --------------------------------------------------- */
function collage(imgs) {
  const c = el("div", { className: "collage" });
  imgs.slice(0, 24).forEach((src) => c.append(el("img", { src, loading: "lazy", alt: "" })));
  return c;
}
async function collageArt(n = 20) {
  const picks = [];
  for (const id of COLLAGE_SYSTEMS) {
    try { for (const g of await getSystem(id)) if (g.img && !g.adult) picks.push(g.img); } catch { /**/ }
    if (picks.length > n * 3) break;
  }
  for (let i = picks.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0;[picks[i], picks[j]] = [picks[j], picks[i]]; }
  return picks.length ? collage(picks.slice(0, n)) : null;
}
// Play-page backdrop: a curated set of famous titles across generations
// (data/spotlight.json from build.py); falls back to the random collage.
async function spotlightArt(n = 24) {
  try {
    const rows = await fetch("data/spotlight.json").then((r) => r.json());
    const imgs = rows.map((r) => (r && r[3]) ? artUrl(r[3]) : null).filter(Boolean);
    if (imgs.length >= 6) {
      for (let i = imgs.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [imgs[i], imgs[j]] = [imgs[j], imgs[i]]; }
      return collage(imgs.slice(0, n));
    }
  } catch { /* */ }
  return collageArt(n);
}

function hero({ kicker, title, desc, meta: metaLine, art, actions = [], mod }) {
  const artBox = el("div", { className: "hero-art" });
  if (art) artBox.append(art);
  return el("section", { className: "hero" + (mod ? " " + mod : "") }, artBox,
    el("div", { className: "hero-body" },
      kicker && el("p", { className: "hero-kicker", textContent: kicker }),
      el("h1", { className: "hero-title", textContent: title }),
      desc && el("p", { className: "hero-desc", textContent: desc }),
      el("div", { className: "hero-actions" },
        ...actions.map((a) => el("a", {
          className: "btn " + (a.primary ? "btn-primary" : "btn-ghost") + (a.className ? " " + a.className : ""),
          href: a.href || "javascript:void 0",
          target: a.blank ? "_blank" : null, rel: a.blank ? "noopener" : null,
          onclick: a.onClick || null, textContent: a.label,
        }))),
      metaLine && el("p", { className: "hero-meta", textContent: metaLine })));
}

// Home showcase: rotating game preview video (muted, from the ES-DE snaps) with
// a slider to flip to an era-ordered box-art gallery. Falls back to art-only
// when there is no video server (the public GitHub Pages mirror).
// Resolves when the boot intro is over, so preview sound never plays under it:
// the site's own intro (#intro, ~2.6 s) in a browser; in the app, its opening
// video, which sends "ssw-intro-done" (app 1.6.25+; older apps: 7 s fallback).
let _introGate;
function introOver() {
  return _introGate ||= new Promise((done) => {
    const pageIntro = () => {
      const el = document.getElementById("intro");
      if (!el) return done();
      new MutationObserver((_, mo) => { if (!document.getElementById("intro")) { mo.disconnect(); done(); } })
        .observe(document.body, { childList: true });
    };
    if (!IN_APP || window.__sswIntroDone) return pageIntro();
    const t = setTimeout(pageIntro, 7000);
    addEventListener("ssw-intro-done", () => { clearTimeout(t); pageIntro(); }, { once: true });
  });
}
let _introIsOver = false;
introOver().then(() => { _introIsOver = true; });

function heroShowcase(vids, { title, desc, actions, mod = "" }) {
  const stage = el("div", { className: "hero-art sc-stage" });
  const chip = el("div", { className: "sc-chip", hidden: true });
  const toggle = el("div", { className: "sc-toggle" });
  let mode = "video";                       // home always starts on Preview
  // Famous games first (build.py marks ~200 clips "pop"), shuffled so every
  // visit opens on a different one; then everything else, shuffled.
  vids = [...shuffleInPlace(vids.filter((v) => v.pop)), ...shuffleInPlace(vids.filter((v) => !v.pop))];
  let i = 0;
  let timer = 0;
  let sound = prefs().previewSound !== false;
  // lower the site music player while a preview with its own audio is playing
  let duckPrev = null;
  const duck = (on) => {
    const ai = MP.ai;
    if (!ai) return;
    if (on) { if (duckPrev == null) duckPrev = ai.volume; ai.volume = Math.min(duckPrev, 0.12); }
    else if (duckPrev != null) { ai.volume = duckPrev; duckPrev = null; }
  };
  const link = (v) => v.play
    ? `#/play/${v.sys}/${v.file.split("/").map(encodeURIComponent).join("/")}`
    : (v.gid ? `#/g/${v.sys}/${v.gid}` : `#/s/${v.sys}`);

  const showVideo = () => {
    clearTimeout(timer);
    const v = vids[i % vids.length];
    const src = VIDEO_BASE + encodeURIComponent(v.sys) + "/" + encodeURIComponent(v.vid);
    const vd = el("video", { className: "sc-v", src, autoplay: true, loop: false,
      playsInline: true, preload: "metadata", poster: v.img ? artUrl(v.img) : null });
    const loud = sound && _introIsOver;
    vd.muted = !loud; vd.defaultMuted = !loud; vd.volume = loud ? 0.65 : 0;
    PREVIEW_VIDS.add(vd);
    // Still in the boot intro: play silently, turn the sound on once it ends.
    if (sound && !_introIsOver) introOver().then(() => {
      if (!vd.isConnected || !sound || vd.__unlock) return;
      vd.muted = false; vd.volume = 0.65;
      vd.play?.().catch(() => {
        // no tap yet, so the browser refused sound: silent until the first tap
        vd.muted = true; vd.play?.().catch(() => {});
        const unlock = () => { if (!vd.isConnected) return; vd.muted = false; vd.volume = 0.65; vd.play?.().catch(() => {}); };
        vd.__unlock = unlock;
        document.addEventListener("pointerdown", unlock, { once: true });
      });
    });
    vd.onended = next;
    vd.onerror = () => setMode("art", false);   // don't let a bad clip lock us to art
    timer = setTimeout(next, 34000);
    stage.replaceChildren(vd);
    // Autoplay with sound stays blocked until the page has a user gesture: start
    // muted and unmute on the first tap so the clip's game audio comes through.
    vd.play?.().catch(() => {
      vd.muted = true;
      vd.play?.().catch(() => {});
      if (sound) {
        const unlock = () => { if (!vd.isConnected) return; vd.muted = false; vd.volume = 0.65; vd.play?.().catch(() => {}); };
        vd.__unlock = unlock;
        document.addEventListener("pointerdown", unlock, { once: true });
      }
    });
    chip.replaceChildren(
      el("div", { className: "sc-chip-name", textContent: v.name }),
      el("div", { className: "sc-chip-sub", textContent: [sysName(v.sys), v.year].filter(Boolean).join(" · ") }),
      el("div", { className: "sc-chip-row" },
        el("a", { className: "btn btn-primary sm", href: link(v), textContent: v.play ? "▶ Play this" : "View game" }),
        el("button", { className: "sc-next", ariaLabel: "Next game", textContent: "⏭", onclick: next })));
    chip.hidden = false;
  };
  const next = () => { if (!sec.isConnected) { clearTimeout(timer); return; } i++; if (mode === "video") showVideo(); };
  let gallery = null;
  const showArt = async () => {
    clearTimeout(timer);
    chip.hidden = true;
    if (!gallery) {
      stage.replaceChildren(el("div", { className: "sc-strip-load", textContent: "Loading box art…" }));
      gallery = await fetch("data/artgallery.json").then((r) => r.json()).catch(() => vids);
    }
    if (mode !== "art") return;
    const strip = el("div", { className: "sc-strip" });
    for (const g of gallery) {
      if (!g.img) continue;
      strip.append(el("a", { className: "sc-cover", href: link(g), title: `${g.name} · ${sysName(g.sys)}` },
        el("img", { src: artUrl(g.img), loading: "lazy", alt: g.name }),
        el("span", { textContent: g.year || sysName(g.sys) })));
    }
    stage.replaceChildren(strip);
  };
  const setMode = (m, persist = true) => {
    mode = m; if (persist) LS.set("scMode", m);
    sec.dataset.mode = m;
    stage.querySelector("video")?.pause();
    toggle.querySelectorAll("button[data-m]").forEach((b) => b.classList.toggle("on", b.dataset.m === m));
    duck(m === "video" && sound);
    (m === "video" ? showVideo : showArt)();
  };
  const soundBtn = el("button", { className: "sc-tg sc-snd", title: "Game sound on previews",
    textContent: sound ? "🔊 Sound" : "🔇 Muted",
    onclick: () => {
      sound = !sound; setPref("previewSound", sound);
      soundBtn.textContent = sound ? "🔊 Sound" : "🔇 Muted";
      const vd = stage.querySelector("video");
      if (vd) { vd.muted = !sound; vd.volume = sound ? 0.65 : 0; if (sound) vd.play?.().catch(() => {}); }
      duck(sound && sec.dataset.mode === "video");
    } });
  toggle.append(
    el("button", { className: "sc-tg", dataset: { m: "video" }, textContent: "▶ Preview", onclick: () => setMode("video") }),
    el("button", { className: "sc-tg", dataset: { m: "art" }, textContent: "▦ Box art", onclick: () => setMode("art") }),
    soundBtn);

  const body = el("div", { className: "hero-body" },
    title && el("p", { className: "hero-kicker", textContent: "retroverse" }),
    title && el("h1", { className: "hero-title", textContent: title }),
    desc && el("p", { className: "hero-desc", textContent: desc }),
    actions?.length && el("div", { className: "hero-actions" }, ...actions.map((a) =>
      el("a", { className: "btn " + (a.primary ? "btn-primary" : "btn-ghost"),
        href: a.href || "javascript:void 0", onclick: a.onClick || null, textContent: a.label }))));

  // order: title + actions, then the preview, then the (small) mode toggle
  // directly under it. On desktop `stage` is an absolute backdrop and `toggle`
  // is pinned bottom-left; on mobile they flow in this order.
  const sec = el("section", { className: "hero hero-sc" + (mod ? ` ${mod}` : "") }, body, stage, toggle, chip);
  setMode(mode);
  return sec;
}

function shelf({ title, count, moreHref, tiles, note }) {
  const track = el("div", { className: "shelf-track" }, ...tiles);
  [...track.children].forEach((t, i) => t.style && t.style.setProperty("--i", Math.min(i, 16)));
  const scroll = (d) => track.scrollBy({ left: d * track.clientWidth * 0.85, behavior: "smooth" });
  return el("section", { className: "shelf" },
    el("div", { className: "shelf-head" },
      el("h2", { textContent: title }),
      count != null && el("span", { className: "count", textContent: count.toLocaleString() }),
      moreHref && el("a", { href: moreHref, textContent: "See all ›" })),
    note && el("p", { className: "shelf-note hint", textContent: note }),
    track,
    el("button", { className: "shelf-nav prev", ariaLabel: "left", textContent: "‹", onclick: () => scroll(-1) }),
    el("button", { className: "shelf-nav next", ariaLabel: "right", textContent: "›", onclick: () => scroll(1) }));
}

// Console photos were replaced in place. The query keeps a cached tile from
// showing the previous collage.
function consoleSrc(src) {
  if (!src || src.includes("?")) return src;
  return src.includes("/consoles/") ? src + "?v=24" : src;
}

function consoleTile(s, { play = false, offline = 0 } = {}) {
  const art = el("div", { className: "tile-art console" });
  if (s.photo) art.append(el("img", { className: "console-photo", src: consoleSrc(s.photo), loading: "lazy", alt: s.name }));
  else if (s.logo) art.append(el("img", { className: "console-logo", src: s.logo, loading: "lazy", alt: s.name }));
  else art.append(el("div", { className: "ph", textContent: s.name }));
  return el("a", { className: "tile", href: play ? `#/play/${s.id}` : `#/s/${s.id}`,
      ariaLabel: `${s.name}, ${s.count.toLocaleString()} games${play && s.playable ? (IN_APP ? ", playable in the app" : ", playable in browser") : ""}` },
    art,
    el("div", { className: "tile-cap" },
      el("div", { className: "t", textContent: s.name }),
      el("div", { className: "s", textContent: `${s.count.toLocaleString()} games` })));
}

function heartBtn(g) {
  const b = el("button", { className: "heart" + (isFav(g._sys, g.id) ? " on" : ""),
    title: "Favorite", ariaLabel: "Favorite", textContent: "♥" });
  b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); b.classList.toggle("on", toggleFav(g)); };
  return b;
}
// deterministic hue from a string — tints the generated sleeves consistently
const hue = (s) => {
  let h = 5381; s = String(s || "");
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 360;
};

// Sports titles get a themed generated sleeve — a sport hue plus a big ghost
// glyph — so an art-less NHL/NBA/NFL/FIFA tile still reads at a glance.
const SPORTS = [
  [/\b(nhl|hockey)\b/i, "🏒", 205],
  [/\b(nba|basketball|ncaa)\b/i, "🏀", 28],
  [/\b(nfl|madden)\b/i, "🏈", 95],
  [/\b(fifa|soccer|mls|world cup)\b/i, "⚽", 145],
  [/\b(mlb|baseball)\b/i, "⚾", 6],
  [/\b(nascar|formula|grand prix|need for speed|racing)\b/i, "🏎", 330],
  [/\b(boxing|wwe|wrestling)\b/i, "🥊", 350],
  [/\b(tennis|golf|skate|surf|snowboard)\b/i, "🏆", 262],
];

// One game cover. Real box art when we have it; otherwise a generated "sleeve"
// (console-tinted, the hardware photo or system wordmark ghosted behind the
// title) so an art-less tile still reads as a shelved game case, not an empty
// slot. Pass `resolve` (an array) to register it for a later hydrateCovers() pass.
// Box art much wider than its card (N64, SNES, Mega Drive boxes, many
// movie stills) would lose its sides to object-fit: cover ("NTENDO64").
// Show it whole instead, over a blurred, dimmed copy of itself.
function fitWideArt(art, im) {
  const check = () => {
    const w = im.naturalWidth, h = im.naturalHeight, bw = art.clientWidth, bh = art.clientHeight;
    if (!w || !h || !bw || !bh) return;
    if (w / h > (bw / bh) * 1.18) {
      art.classList.add("fit");
      art.style.setProperty("--art", `url("${(im.currentSrc || im.src).replace(/"/g, "%22")}")`);
    }
  };
  if (im.complete && im.naturalWidth) check(); else im.addEventListener("load", check, { once: true });
}
function coverArt({ img, name, sys, badge, fav, resolve, file, gid }) {
  const art = el("div", { className: "tile-art" });
  if (img) {
    const im = el("img", { src: consoleSrc(artUrl(img)), loading: "lazy", alt: name });
    art.append(im);
    fitWideArt(art, im);
  } else {
    art.classList.add("noart");
    const sp = SPORTS.find(([re]) => re.test(name || ""));
    art.style.setProperty("--h", sp ? sp[2] : hue(sys || name));
    const m = sys ? meta(sys) : null;
    if (sp) art.append(el("div", { className: "noart-sport", textContent: sp[1] }));
    else if (m && m.photo) art.append(el("img", { className: "noart-bg photo", src: consoleSrc(m.photo), loading: "lazy", alt: "" }));
    else if (m && m.logo) art.append(el("img", { className: "noart-bg logo", src: m.logo, loading: "lazy", alt: "" }));
    art.append(el("div", { className: "noart-t", textContent: name }));
    if (m && m.name) art.append(el("div", { className: "noart-s", textContent: m.name }));
    if (resolve && sys && (file || gid)) resolve.push({ sys, file, gid, name, art });
  }
  // badges removed per request (no overlays on tile art)
  if (fav) art.append(heartBtn(fav));
  return art;
}

// Load the systems referenced by art-less tiles and swap real box art in where
// it exists (most cartridge games have libretro art; the per-system JSON just
// isn't loaded on the home page). Capped; skips the giant home-computer sets.
const HYDRATE_SKIP = new Set(["zxspectrum", "amstradcpc", "atari800", "bbcmicro", "x68000"]);
async function hydrateCovers(items, { save } = {}) {
  const bySys = {};
  for (const it of items) if (it.art.classList.contains("noart")) (bySys[it.sys] ||= []).push(it);
  const found = [];
  for (const sid of Object.keys(bySys).slice(0, 10)) {
    if (HYDRATE_SKIP.has(sid)) continue;
    let list;
    try { list = await getSystem(sid); } catch { continue; }
    const bf = new Map(), bi = new Map();
    for (const g of list) { if (g.file) bf.set(g.file, g); bi.set(g.id, g); }
    for (const it of bySys[sid]) {
      const g = (it.file && bf.get(it.file)) || (it.gid && bi.get(it.gid));
      if (!g || !g.img) continue;
      found.push({ sys: sid, file: it.file || (g.file || null), img: g.img });
      if (!it.art.isConnected || !it.art.classList.contains("noart")) continue;
      const im = el("img", { src: artUrl(g.img), loading: "lazy", alt: it.name });
      im.style.animation = "tile-in .3s ease";
      for (const c of [...it.art.children])
        if (!c.classList.contains("badge") && !c.classList.contains("heart")) c.remove();
      it.art.classList.remove("noart");
      it.art.style.removeProperty("--h");
      it.art.prepend(im);
      fitWideArt(it.art, im);
    }
  }
  if (save && found.length) save(found);
}
// backfill resolved art into the "recently played" store so it sticks next time
function backfillRecent(found) {
  const l = recentList(); let changed = false;
  for (const r of l) {
    if (r.img) continue;
    const hit = found.find((f) => f.sys === r.sys && f.file === r.file);
    if (hit && hit.img) { r.img = hit.img; changed = true; }
  }
  if (changed) LS.set("recent", l);
}

function gameTile(g, { play = false, previews = null } = {}) {
  const href = play ? `#/play/${g._sys}/${g.file.split("/").map(encodeURIComponent).join("/")}`
    : `#/g/${g._sys}/${g.id}`;
  const art = coverArt({
    img: g.img, name: g.name, sys: g._sys,
    badge: play ? "Play" : null, fav: g.id ? g : null,
  });
  const tile = el("a", { className: "tile wide", href, ariaLabel: `${g.name}${play ? " — playable" : ""}` },
    art,
    el("div", { className: "tile-cap" },
      el("div", { className: "t", textContent: g.name }),
      el("div", { className: "s", textContent: [g.year, g.genre].filter(Boolean).join(" · ") || (play ? sysName(g._sys) : "") })));
  const vid = previews && g.file && previews[g._sys + "|" + g.file];
  if (vid) hoverPreview(tile, art, g._sys, vid);
  return tile;
}

// gameplay-clip preview on hover (self-hosted only — the mirror has no clip
// server). One <video> per tile, created on first hover, muted + looping.
const HOVER_OK = typeof matchMedia === "function" && matchMedia("(hover: hover)").matches;
let _gvMap;
const gameVideoMap = () => (_gvMap ||= fetch("data/gamevideos.json").then((r) => r.json())
  .then((l) => Object.fromEntries(l.map((v) => [v.sys + "|" + v.file, v.vid]))).catch(() => ({})));
function hoverPreview(tile, art, sys, vid) {
  if (!SELF_HOSTED && !API) return;
  if (!HOVER_OK && !IN_APP) return;
  let v, leaveT;
  const start = () => {
    if (prefs().lite) return;
    clearTimeout(leaveT);
    if (v) { v.play?.().catch(() => {}); v.classList.add("on"); return; }
    v = el("video", { className: "tile-prev", loop: true, playsInline: true, muted: true, preload: "metadata",
      src: VIDEO_BASE + encodeURIComponent(sys) + "/" + encodeURIComponent(vid) });
    v.muted = true; v.defaultMuted = true;
    v.addEventListener("playing", () => v.classList.add("on"), { once: true });
    v.onerror = () => { v.remove(); v = null; };
    art.append(v);
    v.play?.().catch(() => {});
  };
  const stop = () => { leaveT = setTimeout(() => { if (v) { v.classList.remove("on"); v.pause?.(); } }, 140); };
  if (IN_APP && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((ents) => {
      ents.forEach((e) => { if (e.isIntersecting) start(); else stop(); });
    }, { threshold: 0.55 });
    io.observe(tile);
    return;
  }
  if (!HOVER_OK) return;
  tile.addEventListener("mouseenter", start);
  tile.addEventListener("mouseleave", stop);
}

const spinner = () => view.replaceChildren(el("div", { className: "spinner", textContent: "Loading…" }));

// Page transitions: when a page replaces the view's content, fade and slide
// it in. One observer covers every route instead of touching each render.
// The "Loading…" spinner is skipped (it would animate twice), and so is a
// re-render of the same page (filters, live refresh). Off for lite mode and
// reduced motion.
{
  let lastHash = null;
  new MutationObserver((muts) => {
    if (document.body.classList.contains("lite") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!muts.some((m) => m.removedNodes.length && m.addedNodes.length)) return;
    const first = view.firstElementChild;
    if (!first || first.classList.contains("spinner")) return;
    const h = location.hash.split("?")[0];
    if (h === lastHash && !muts.some((m) => [...m.removedNodes].some((n) => n.classList?.contains("spinner")))) return;
    lastHash = h;
    view.getAnimations?.().forEach((a) => a.cancel());
    view.animate?.([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }],
      { duration: 240, easing: "cubic-bezier(.2,.7,.2,1)" });
  }).observe(view, { childList: true });
}

function tileGrid(container, list, shown, opts = {}) {
  const grid = el("div", { className: "tile-grid" });
  // append (never rebuild) on "show more" so already-shown tiles don't re-animate
  const fill = (from, to) => {
    for (let i = from; i < to && i < list.length; i++) {
      const t = gameTile(list[i], opts);
      t.style.setProperty("--i", Math.min(i - from, 20));
      grid.append(t);
    }
  };
  fill(0, shown);
  const parts = [grid];
  if (list.length > shown) {
    const btn = el("button", { className: "more", onclick: () => {
      const was = grid.children.length;
      fill(was, was + PAGE);
      const left = list.length - grid.children.length;
      if (left <= 0) btn.remove();
      else btn.textContent = `Show more · ${left.toLocaleString()} left`;
    } });
    btn.textContent = `Show more · ${(list.length - shown).toLocaleString()} left`;
    parts.push(btn);
  } else if (!list.length) { parts.length = 0; parts.push(el("div", { className: "empty-state", textContent: "Nothing here." })); }
  container.replaceChildren(...parts);
}

// A presence "Join" action. Sets the pending join, and if we're already in that
// exact game the hash won't change (so EJS_onGameStart won't re-run) — join
// directly instead. Returns true when it handled the navigation.
function joinPresence(x) {
  if (!x?.netplay || !x.room) return false;
  LS.set("joinNp", { sys: x.sys, file: x.file, room: x.room, t: Date.now() });
  // Only take the direct-join shortcut when we are genuinely in this game
  // (a canvas exists). A stale `__emuUp` used to make Android try to join from
  // the Home page without ever loading the game.
  const inGame = window.__emuUp && window.__playSys === x.sys && window.__playFile === x.file
    && !!document.querySelector(".player #game canvas");
  if (inGame) {
    autoJoinNetplay(x.room);
    return true;
  }
  return false;
}
// Cabinets people actually look for. Anything not listed lands in "More consoles".
const FAMILY_ORDER = [
  ["nintendo", "Nintendo", ["nes", "fds", "snes", "n64", "n64dd", "gb", "gbc", "gba", "nds", "n3ds", "gc", "wii", "wiiu", "switch", "switch2", "virtualboy", "satellaview", "sufami", "pokemini"]],
  ["sega", "Sega", ["sg-1000", "mastersystem", "genesis", "megadrive", "megadrivejp", "gamegear", "sega32x", "segacd", "dreamcast"]],
  ["playstation", "PlayStation", ["psx", "ps2", "ps3", "ps4", "ps5", "psp", "psvita"]],
  ["xbox", "Xbox", ["xbox", "xbox360"]],
  ["arcade", "Arcade", ["mame", "neogeo", "neogeocd", "cps1", "cps2", "naomi", "naomi_extra", "naomi-files", "naomi2", "naomigd", "atomiswave", "model2", "model3", "aleck64"]],
  ["atari", "Atari", ["atari2600", "atari5200", "atari7800", "atari800", "atarijaguar", "atarijaguarcd", "atarilynx", "atarist"]],
  ["pcengine", "PC Engine", ["pcengine", "pcecd", "pcfx", "supergrafx", "tg-cd"]],
  ["computer", "Computers", ["amiga", "amiga500", "cdtv", "c64", "dos", "msx", "msx1", "msx2", "zxspectrum", "amstradcpc", "gx4000", "bbcmicro", "x68000", "apple2", "archimedes", "electron", "vic20", "plus4", "coco", "samcoupe", "oric", "moto", "tic80", "windows"]],
];
function familiesOf(systems) {
  const used = new Set();
  const out = [];
  for (const [id, name, ids] of FAMILY_ORDER) {
    const list = systems.filter((s) => ids.includes(s.id));
    if (!list.length) continue;
    list.forEach((s) => used.add(s.id));
    out.push({ id, name, systems: list });
  }
  const rest = systems.filter((s) => !used.has(s.id));
  if (rest.length) out.push({ id: "more", name: "More consoles", systems: rest });
  return out;
}
function familyPlaque(f) {
  const streamedIds = STREAM_SYSTEMS.map((s) => s.id);
  const playable = f.systems.filter((s) => playableHere(s, streamedIds)).length;
  return el("a", { className: "cab-plaque", href: `#/library/${f.id}` },
    el("span", { className: "cab-t", textContent: f.name }),
    el("span", { className: "cab-s", textContent: playable
      ? `${f.systems.length} systems · ${playable} play here`
      : `${f.systems.length} systems` }));
}
function familyBlock(f, { play = false, offline = {} } = {}) {
  return el("section", { className: play ? "shelf" : "lib-fam", id: `fam-${f.id}` },
    el("div", { className: "shelf-head" },
      el("h2", { textContent: f.name }),
      el("span", { className: "count", textContent: `${f.systems.length}` }),
      !play && f.id !== "more" ? el("a", { href: `#/library/${f.id}`, textContent: "This cabinet ›" }) : null),
    el("div", { className: "tile-grid", style: "padding:0" },
      ...f.systems.map((s) => consoleTile(s, { play, offline: offline[s.id] || 0 }))));
}

// A game streamed from the PC: join the streamer's party as a watcher, then
// open the stream (the stream checks party membership).
async function watchLiveStream(x) {
  if (!x.party) { toast(`${x.who} hasn't started a party for this stream yet`); return; }
  if (PARTY.id !== x.party) {
    await partyJoinByCode(x.party, true);
    if (PARTY.id !== x.party) return;
  }
  openStreamTicket(x.sys);
}
async function askToStream(x) {
  try {
    const r = await fetch(`${API}/play/invite`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
      body: JSON.stringify({ to: x.cid, toUser: x.uid || null, from: CID, fromName: AUTH.user?.display || prefs().netplayName || "A friend",
        sys: x.sys, file: x.file, name: x.game, kind: "stream" }) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    toast(`Asked ${x.who} to let you watch`);
  } catch (e) { toast(`Couldn't send the request: ${e?.message || "server unavailable"}`); }
}
// Watch / Ask to stream buttons for one live player (Home, Play, party list).
function liveWatchActs(x) {
  if (x.stream) return [el("button", { className: "btn btn-primary sm", textContent: "Watch", onclick: () => watchLiveStream(x) })];
  if (x.watch) return [el("a", { className: "btn btn-ghost sm", href: `#/watch/${x.watch}`, textContent: "Watch" })];
  if (x.cid && x.cid !== CID && x.sys && x.file) return [el("button", { className: "btn btn-ghost sm", textContent: "Ask to stream", onclick: (e) => { e.currentTarget.disabled = true; askToStream(x); } })];
  return [];
}
function livePeopleShelf(live, title = "On the floor") {
  const cards = live.map((x) => {
    const playHref = x.sys && x.file
      ? `#/play/${x.sys}/${x.file.split("/").map(encodeURIComponent).join("/")}` : "#/play";
    return el("div", { className: "live-card" },
      el("div", { className: "live-who" }, el("span", { className: "live-dot" }), x.who),
      el("div", { className: "live-game", textContent: x.game }),
      el("div", { className: "live-sys", textContent: (x.sys ? sysName(x.sys) : "") + (x.stream ? " · streamed from the PC" : "") }),
      el("div", { className: "live-acts" },
        x.stream ? null : el("a", { className: "btn btn-primary sm", href: playHref,
          onclick: x.netplay && x.room ? (e) => { if (joinPresence(x)) e.preventDefault(); } : null,
          textContent: x.netplay && x.room ? "Join as P2" : "Play too" }),
        // Watch only when the player is actually streaming (a dead "Watch
        // unavailable" button was confusing); otherwise offer to ask.
        ...liveWatchActs(x)));
  });
  return el("section", { className: "shelf" },
    el("div", { className: "shelf-head" },
      el("h2", { textContent: title }),
      el("span", { className: "count", textContent: `${live.length} playing` })),
    el("p", { className: "shelf-note hint", textContent: "Friends and players on the tailnet — join their room or start the same game." }),
    el("div", { className: "wrap", style: "padding-bottom:8px" },
      el("div", { className: "live-row" }, ...cards)));
}

/* ---- routes: browse --------------------------------------------- */
// RV-07: the user's own lists on Home (only non-empty ones).
async function homeListShelves(token) {
  const out = [];
  for (const key of ["next", "coop"]) {
    const list = playNextList(key);
    if (!list.games.length) continue;
    const tiles = await Promise.all(list.games.map(async (saved) => {
      const game = (await getSystem(saved.sys).catch(() => [])).find((g) => String(g.id) === saved.id);
      return game ? favTile({ ...saved, ...game, sys: saved.sys }) : null;
    }));
    if (token !== state.render) return [];
    const shown = tiles.filter(Boolean);
    if (shown.length) out.push(shelf({ title: list.title, count: shown.length,
      moreHref: key === "next" ? "#/play-next" : `#/play-next/${key}`, tiles: shown }));
  }
  return out;
}
// RV-07: "Because you played X": same console, same catalog genre, not in
// recent plays or Finished. Shown only when the genre is listed and at least
// four games match; the pick changes once a day, not on every visit.
async function becauseYouPlayed(token) {
  const last = recentList().find((r) => r.sys && r.file && r.sys !== "upload");
  if (!last) return null;
  const games = await getSystem(last.sys).catch(() => []);
  if (token !== state.render) return null;
  const seed = games.find((g) => g.file === last.file);
  if (!seed || !seed.genre) return null;
  const played = new Set(recentList().filter((r) => r.sys === last.sys).map((r) => r.file));
  const done = new Set(playNextList("done").games.filter((g) => g.sys === last.sys).map((g) => g.id));
  // Catalog genres are fine-grained ("Platform / Run & Jump"); match the main one.
  const main = (x) => String(x || "").split(/\s*[/,]\s*/)[0].trim().toLowerCase();
  const want = main(seed.genre);
  const pool = surpriseCandidates(games).filter((g) => g.genre && main(g.genre) === want && g.file !== seed.file
    && !played.has(g.file) && !done.has(String(g.id)));
  if (pool.length < 4) return null;
  const day = new Date().toISOString().slice(0, 10);
  const rank = (g) => { let h = 2166136261; for (const c of day + g.file) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const picks = pool.sort((a, b) => (!!b.img - !!a.img) || rank(a) - rank(b)).slice(0, 12);
  const name = catalogDisplayName(seed);
  return shelf({ title: `Because you played ${name}`, count: picks.length,
    note: `${String(seed.genre).split(/\s*[/,]\s*/)[0]} games on ${sysName(last.sys)}, not in your recent plays.`,
    tiles: picks.map((g) => gameTile({ ...g, _sys: last.sys, name: catalogDisplayName(g) })) });
}

// RV-19: the header logo plays a short light sweep the first time Home shows
// in a visit. The logo is already painted; only a glow/sheen animates.
let logoPlayed = false;
function playHomeLogo() {
  if (logoPlayed) return;
  logoPlayed = true;
  const brand = document.querySelector(".brand");
  if (!brand || document.body.classList.contains("lite") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  requestAnimationFrame(() => {
    const img = brand.querySelector(".logo");
    if (!img?.complete || !img.offsetWidth) return;
    // The sheen sits exactly over the image (the header box is taller).
    const sheen = el("span", { className: "logo-sheen", ariaHidden: "true" });
    Object.assign(sheen.style, { left: `${img.offsetLeft}px`, top: `${img.offsetTop}px`, width: `${img.offsetWidth}px`, height: `${img.offsetHeight}px` });
    brand.append(sheen);
    brand.classList.add("logo-play");
    setTimeout(() => { brand.classList.remove("logo-play"); sheen.remove(); }, 2000);
  });
}
async function routeHome() {
  const token = ++state.render;
  playHomeLogo();
  spinner();
  await getSystems().catch(() => {});
  if (token !== state.render) return;
  const { systems, total } = state.sys;
  const playable = systems.filter((s) => s.playable).sort((a, b) => b.count - a.count);

  const browserGames = playable.reduce((sum, system) => sum + (Number(system.count) || 0), 0);
  const frag = document.createDocumentFragment();
  const heroCopy = {
    title: "Come in, grab a controller.",
    desc: `${total.toLocaleString()} games across ${systems.length} consoles, ${browserGames.toLocaleString()} of them playable right ${IN_APP && window.SSNative ? "here in the app" : "in your browser"}. Continue where you left off, or grab a pad.`,
    actions: [
      { label: "▶ Play now", href: "#/play", primary: true },
      { label: "🎲 Surprise me", href: "#/play/random" },
    ],
  };
  const gv = await fetch("data/gamevideos.json").then((r) => r.json()).catch(() => null);
  if (token !== state.render) return;
  if (gv && gv.length) {
    frag.append(heroShowcase(gv, heroCopy));
  } else {
    frag.append(hero({ kicker: "retroverse", ...heroCopy, art: await collageArt(22) }));
    if (token !== state.render) return;
  }

  const resolve = [];
  const recent = recentList();
  if (recent.length) frag.append(shelf({
    title: "Continue playing", count: recent.length,
    note: continuePlayingNote(),
    tiles: recent.map((r) => {
      const art = coverArt({ img: r.img, name: r.name, sys: r.sys, badge: "Resume", file: r.file, resolve });
      return el("a", { className: "tile wide",
        href: `#/resume/${r.sys}/${r.file.split("/").map(encodeURIComponent).join("/")}` }, art,
        el("div", { className: "tile-cap" },
          el("div", { className: "t", textContent: r.name }),
          el("div", { className: "s", textContent: sysName(r.sys) })));
    }),
  }));

  // RV-25: planned game nights for this account (only when signed in).
  const nightsAnchor = el("div");
  frag.append(nightsAnchor);
  authSettled().then(() => AUTH.user && nightsShelf()).then((n) => { if (n) nightsAnchor.replaceWith(n); }).catch(() => {});
  const streamShelf = streamedHistoryShelf();
  if (streamShelf) frag.append(streamShelf);
  const listsAnchor = el("div"), likeAnchor = el("div");
  frag.append(listsAnchor, likeAnchor);

  const liveAnchor = el("div");
  frag.append(liveAnchor);

  const cabinets = familiesOf(systems);
  frag.append(el("section", { className: "shelf" },
    el("div", { className: "shelf-head" },
      el("h2", { textContent: "Cabinets" }),
      el("a", { href: "#/library", textContent: "Whole library ›" })),
    el("p", { className: "shelf-note hint", textContent: "Consoles grouped the way you look for them. Open one to see every system in it." }),
    el("div", { className: "cab-dock" }, ...cabinets.map(familyPlaque))));

  const browserFirst = ["snes", "nes", "n64", "genesis", "psx", "gba", "gb", "nds"]
    .map((id) => playable.find((s) => s.id === id)).filter(Boolean);
  frag.append(shelf({
    title: IN_APP && window.SSNative ? "Play in the app" : "In the browser", count: playable.length, moreHref: "#/play",
    note: "The consoles that start immediately. The rest are on Play, grouped the same way.",
    tiles: browserFirst.map((s) => consoleTile(s, { play: true })),
  }));

  const trendAnchor = el("div");
  frag.append(trendAnchor);

  const mpAnchor = el("div");
  frag.append(mpAnchor);

  const loungeHead = el("div", { className: "floor-break", hidden: true },
    el("h2", { textContent: "Watch & listen" }),
    el("a", { href: "#/media", textContent: "See all ›" }));
  frag.append(loungeHead);
  const moviesAnchor = el("div"), showsAnchor = el("div");
  frag.append(moviesAnchor, showsAnchor);
  const musicAnchor = el("div");
  frag.append(musicAnchor);
  const tvAnchor = el("div");
  frag.append(tvAnchor);

  frag.append(el("section", { className: "shelf" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "Yours" })),
    el("div", { className: "cab-dock" },
      ...[
        ["#/favorites", "Favorites", "Starred games"],
        ["#/saves", "Saves", "Cloud states"],
        ["#/netplay", "Netplay", "Play with a friend"],
      ].map(([href, t, s]) => el("a", { className: "cab-plaque", href },
        el("span", { className: "cab-t", textContent: t }),
        el("span", { className: "cab-s", textContent: s }))))));

  view.replaceChildren(frag);

  fetch(`${API}/play/stats`).then((r) => r.json()).then((ps) => {
    if (token !== state.render) return;
    const live = (ps && ps.nowPlaying) || [];
    if (!live.length) return;
    liveAnchor.replaceWith(livePeopleShelf(live));
  }).catch(() => {});

  Promise.all([
    fetch(`${API}/play/stats`).then((r) => r.json()).catch(() => null),
    getJSON("trending"),
  ]).then(([ps, trendSnap]) => {
    if (token !== state.render) return;
    let trend = ps && (ps.trending && ps.trending.length ? ps.trending : ps.top) || [];
    if (trend.length < 4 && trendSnap && trendSnap.length) {
      trend = trendSnap.map(([name, sys, gid, img, count]) => ({ name, sys, gid, img, count, snap: true }));
    }
    if (trend.length < 4) { trendAnchor.remove(); return; }
    trendAnchor.replaceWith(shelf({ title: "Trending", count: trend.length,
      note: "What's getting played on the server right now.",
      tiles: trend.map((p) => {
        const gm = !p.snap && (state.cache[p.sys] || []).find((x) => x.file === p.file);
        const art = coverArt({ img: p.img || (gm && gm.img), name: p.name, sys: p.sys, badge: "Play",
          file: p.file, gid: p.gid, resolve });
        const href = p.snap ? `#/g/${p.sys}/${p.gid}`
          : `#/play/${p.sys}/${p.file.split("/").map(encodeURIComponent).join("/")}`;
        return el("a", { className: "tile wide", href }, art,
          el("div", { className: "tile-cap" },
            el("div", { className: "t", textContent: p.name }),
            el("div", { className: "s", textContent: `${sysName(p.sys)} · ${p.count} play${p.count === 1 ? "" : "s"}` })));
      }) }));
    hydrateCovers(resolve, { save: backfillRecent });
  });

  homeListShelves(token).then((shelves) => {
    if (token !== state.render) return;
    if (shelves.length) listsAnchor.replaceWith(...shelves); else listsAnchor.remove();
  });
  becauseYouPlayed(token).then((sh) => {
    if (token !== state.render) return;
    if (sh) likeAnchor.replaceWith(sh); else likeAnchor.remove();
  });

  const mpSys = [...new Set(MULTIPLAYER_PICKS.map((p) => p.sys))];
  Promise.all(mpSys.map((id) => getSystem(id).catch(() => []))).then(() => {
    if (token !== state.render) return;
    const tiles = [];
    for (const p of MULTIPLAYER_PICKS) {
      const g = (state.cache[p.sys] || []).find((x) => x.file === p.file);
      if (!g) continue;
      const art = coverArt({ img: g.img, name: g.name, sys: p.sys, badge: p.tag, file: g.file, resolve });
      tiles.push(el("a", { className: "tile wide",
        href: `#/play/${p.sys}/${g.file.split("/").map(encodeURIComponent).join("/")}` }, art,
        el("div", { className: "tile-cap" },
          el("div", { className: "t", textContent: g.name }),
          el("div", { className: "s", textContent: `${sysName(p.sys)} · ${p.tag}` }))));
    }
    if (!tiles.length) { mpAnchor.remove(); return; }
    mpAnchor.replaceWith(shelf({ title: "Two-player night", count: tiles.length, moreHref: "#/netplay", tiles,
      note: "Couch and netplay picks for two." }));
    hydrateCovers(resolve, { save: backfillRecent });
  });

  const placeLounge = (s, anchor) => {
    if (!s || token !== state.render) { anchor.remove(); return; }
    loungeHead.hidden = false;
    anchor.replaceWith(s);
  };
  homeMoviesShelf().then((s) => placeLounge(s, moviesAnchor));
  homeShowsShelf().then((s) => placeLounge(s, showsAnchor));
  homeMusicShelf().then((s) => placeLounge(s, musicAnchor));
  liveTvShelf().then((s) => placeLounge(s, tvAnchor));
}

// Home shelves: a movie wall (Jellyfin posters) and the album wall.
async function homeMoviesShelf() {
  try {
    const r = await fetch(`${JF}Items?IncludeItemTypes=Movie&Recursive=true&SortBy=Random&Limit=18&Fields=ProductionYear,OfficialRating&EnableImageTypes=Primary`);
    if (!r.ok) return null;
    const d = await r.json();
    const items = d.Items || [];
    if (!items.length) return null;
    return shelf({ title: "Movies", count: d.TotalRecordCount || items.length, moreHref: "#/movies",
      note: "From the Jellyfin library on the home server.",
      tiles: items.slice(0, 18).map((it) => movieCard(it)) });
  } catch { return null; }
}
async function homeShowsShelf() {
  try {
    const d = await fetch(`${JF}Items?IncludeItemTypes=Series&Recursive=true&SortBy=Random&Limit=18&Fields=ProductionYear,OfficialRating,ChildCount`).then((r) => r.ok ? r.json() : null);
    const items = d?.Items || [];
    if (!items.length) return null;
    return shelf({ title: "TV shows", count: d.TotalRecordCount || items.length, moreHref: "#/movies",
      tiles: items.map((it) => movieCard(it)) });
  } catch { return null; }
}
async function homeMusicShelf() {
  try {
    const d = await mpData();
    if (!d || !d.albums || !d.albums.length) return null;
    // one album per artist (their best-known: the most tracks), so the shelf isn't 20 of the same band
    const seen = new Set();
    const albums = d.albums.map((a, i) => [a, i]).filter(([a]) => a.art && a.kind !== "mix")
      .sort(() => Math.random() - 0.5).filter(([a]) => { const k = albMeta(a).artist; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 18);
    if (!albums.length) return null;
    return shelf({ title: "Music", count: d.albums.length, moreHref: "#/music",
      note: "The album wall — plays while you browse.",
      tiles: albums.map(([a, i]) => {
        const m = albMeta(a);
        return el("a", { className: "tile wide", href: `#/music/${i}` },
          el("div", { className: "tile-art" }, el("img", { src: musicArtUrl(a), loading: "lazy", alt: m.album, onerror: (e) => { e.target.style.visibility = "hidden"; } })),
          el("div", { className: "tile-cap" },
            el("div", { className: "t", textContent: m.album }),
            el("div", { className: "s", textContent: m.artist })));
      }) });
  } catch { return null; }
}
async function curatedChannels() {
  const channels = await fetch("assets/live-tv.json", { cache: "no-store" }).then((r) => r.json()).catch(() => []);
  // The catalog entry points at the full iptv-org m3u (a playlist, not a channel).
  return (Array.isArray(channels) ? channels : []).filter((c) => c && c.url && !/\.m3u(\?|$)/i.test(c.url));
}
async function liveTvShelf() {
  const channels = await curatedChannels();
  const tiles = channels.map((c) => tvCard(c));
  tiles.push(el("a", { className: "tile wide tv-card", href: "#/tv" },
    el("div", { className: "tile-art tv-art" }, el("strong", { className: "tv-number", textContent: "10k+" }),
      el("span", { className: "tv-channel-name", textContent: "Browse the full IPTV catalog" })),
    el("div", { className: "tile-cap" }, el("div", { className: "t", textContent: "All channels" }),
      el("div", { className: "s", textContent: "Search thousands of free channels" }))));
  return shelf({ title: "Live TV", count: channels.length, moreHref: "#/tv",
    note: "Live channels open in VLC in the Android app.", tiles });
}
// Channel logo when the channel has one (falls back to the number if the
// image fails), else the number and name.
function tvArt(c) {
  const art = el("div", { className: "tile-art tv-art" + (c.logo ? " has-logo" : "") },
    el("strong", { className: "tv-number", textContent: c.number || "TV" }),
    el("span", { className: "tv-channel-name", textContent: c.name }));
  if (c.logo) {
    const im = el("img", { className: "tv-logo", src: c.logo, loading: "lazy", alt: "", referrerPolicy: "no-referrer" });
    im.onerror = () => { im.remove(); art.classList.remove("has-logo"); };
    art.prepend(im);
  }
  return art;
}
function tvCard(c) {
  return el("a", { className: "tile wide tv-card", href: "#/tv", onclick: (e) => { e.preventDefault(); openTvChannel(c); } },
    tvArt(c),
    el("div", { className: "tile-cap" },
      el("div", { className: "t", textContent: c.name }),
      el("div", { className: "s", textContent: c.group ? c.group : `Channel ${c.number || "—"}` })));
}
// Channels play inside RetroVerse. In the app, VLC is offered only as a
// fallback button when a channel will not play here.
function openTvChannel(c) { playStream(c); }

// ---- iptv-org catalog (thousands of free channels) -----------------------
// Proxied through arcade-server (see serveIptv) rather than fetched directly
// from iptv-org.github.io — the direct cross-origin fetch depended on the
// *viewer's* network reaching that host, which some DNS/ad-block setups
// blocklist (IPTV aggregators are a common blocklist entry), silently
// yielding zero channels with no visible error. Same SELF_HOSTED/TS fallback
// pattern as VIDEO_BASE — the public GH Pages mirror has no dynamic backend.
const IPTV_SRC = SELF_HOSTED ? "/iptv/index.m3u" : TS + "/iptv/index.m3u";

// ---- streamed consoles (real emulator + GPU, via Selkies — not EJS) ------
// PS2/GC/Wii/Xbox/WiiU/3DS/Switch, one Selkies container each
// (see server/selkies-ps2/README.md). Self-hosted only — the public mirror
// has no dynamic backend for this, same as netplay/movies/music. One game
// runs at a time on shadow's own GPU; clicking Play here boots that exact
// game on the shared instance (arcade-server's /stream/launch), and the
// browser is hooked up to a *different* stream (Selkies' own WebRTC, not
// this site's netplay layer) for video/input.
// RV-30: systems that only run through Big Screen (ES-DE + RetroArch on the
// PC). Must match server/selkies-esde/setup.py; browser-playable ones omitted.
// Consoles whose only play path is Big Screen (server/selkies-esde/setup.py
// `systems`; the rest of that list also plays in the browser).
// RV-30: consoles with no browser or stream page that boot a game on Big Screen
// (tested 2026-12-23/24 in the Big Screen sandbox, one game each).
const BIGSCREEN_ONLY = SELF_HOSTED ? new Set(["amstradcpc", "gx4000", "atari800", "x68000", "apple2", "msx", "msx1", "msx2",
  "arcadia", "megaduck", "casloopy", "gmaster", "crvision", "pv1000", "supervision", "myvision", "advision", "vsmile",
  "gamecom", "oric", "bbcmicro", "atarist", "sufami", "n64dd", "model3", "psvita", "ps4", "ngage",
  "vectrex", "intellivision", "odyssey2", "videopac", "channelf", "pokemini", "zxspectrum", "tic80", "moto", "atarijaguarcd", "megadrivejp", "neogeocd"]) : new Set();
// One-line tips shown with "Play it on Big Screen" on a game page.
const BIGSCREEN_TIP = {
  // NeoCD core (2026-12-24): the BIOS opens on its CD player; Start boots the disc.
  neogeocd: "At the Neo Geo CD's CD-player screen, press Start to boot the game.",
};
// RV-32: why a console in the library can't be played here. build.py's
// LIBRARY_ONLY_WHY (systems.json `why`) wins; this covers the rest.
const SYSTEM_WHY = {
  electron: "The folder holds a Windows emulator's files, not tape or disk images MAME can load",
  model2: "Model2Emu's full-screen mode fails under Wine on this PC",
  naomi_extra: "This set doesn't run in the NAOMI stream yet",
  scv: "MAME needs a sound-chip ROM that isn't in the BIOS pack",
  supracan: "MAME needs two internal ROMs that aren't in the BIOS pack",
  // megadrivejp (MD+): Big Screen via tools/rv-mdplus (3.191).
  coco: "MAME's CoCo BASIC ROMs in the BIOS pack don't match",
  leapster: "MAME needs the Leapster BIOS, which isn't in the BIOS pack",
  studio2: "MAME needs the Studio II BIOS, which isn't in the BIOS pack",
  archimedes: "MAME needs the Archimedes RISC OS ROMs, which aren't in the BIOS pack",
  samcoupe: "Needs SimCoupé or MAME's SAM Coupé ROM; neither is set up here",
};
const systemWhy = (id, m = meta(id)) => (m.why || SYSTEM_WHY[id] || "No emulator is set up for it on this PC yet").replace(/\.$/, "");
const STREAM_SYSTEMS = SELF_HOSTED ? [
  { id: "bigscreen", name: "Big Screen", icon: "▣" },
  { id: "pc", name: "PC games", icon: "🖥" },
  { id: "ps2", name: "PlayStation 2", icon: "🎮" },
  { id: "gc", name: "GameCube", icon: "🎮" },
  { id: "wii", name: "Wii", icon: "🎮" },
  { id: "xbox", name: "Xbox", icon: "🎮" },
  { id: "wiiu", name: "Wii U", icon: "🎮" },
  { id: "n3ds", name: "Nintendo 3DS", icon: "🎮" },
  { id: "switch", name: "Nintendo Switch", icon: "🎮" },
  { id: "switch2", name: "Nintendo Switch 2", icon: "🎮" },
  { id: "dreamcast", name: "Dreamcast", icon: "🎮" },
  { id: "naomi", name: "Naomi", icon: "🎮" },
  { id: "naomi2", name: "Naomi 2", icon: "🎮" },
  { id: "naomigd", name: "Naomi GD-ROM", icon: "🎮" },
  { id: "atomiswave", name: "Atomiswave", icon: "🎮" },
  { id: "xbox360", name: "Xbox 360", icon: "🎮" },
  { id: "ps3", name: "PlayStation 3", icon: "🎮" },
] : [];
// RV-38: one-shot extra fields (force / unloadAi) for the next stream launch.
let STREAM_LAUNCH_EXTRA = null;
async function streamRequest(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const r = await fetch(`${API}${url}`, { ...options, signal: controller.signal, cache: "no-store" });
    const text = await r.text();
    let data; try { data = JSON.parse(text); } catch { data = {}; }
    if (!r.ok) throw Object.assign(new Error(data.error || (r.status === 401 ? "Sign in before starting this game." : `The stream service returned HTTP ${r.status}. Try again.`)), { data });
    return data;
  } catch (e) {
    if (e.name === "AbortError") throw new Error("The home server took too long to respond. Check your connection and try again.");
    throw e;
  } finally { clearTimeout(timeout); }
}
function streamDialog(title) {
  const heading = el("h2", { textContent: title });
  const dialog = el("dialog", { className: "stream-dialog", ariaLabel: title }, heading);
  uiRoot().append(dialog);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.showModal();
  return dialog;
}
function streamControllerSetup(sys) {
  const returnFocus = document.activeElement;
  const dialog = streamDialog("Controller setup");
  const status = el("p", { role: "status", ariaLive: "polite", textContent: "Connect a controller, then press a button to wake it." });
  const devices = el("div", { className: "stream-pads" });
  const isPS = sys === "ps3" || sys === "ps2";
  const labels = [isPS ? "Cross" : "A", isPS ? "Circle" : "B", isPS ? "Square" : "X", isPS ? "Triangle" : "Y", "L1 / LB", "R1 / RB", "L2 / LT", "R2 / RT", "Select / Back", "Start", "Left stick", "Right stick", "D-pad up", "D-pad down", "D-pad left", "D-pad right", "Guide"];
  dialog.append(el("p", { className: "hint", textContent: "First check that this browser receives your buttons and sticks. This check does not verify the emulator's mappings." }), status, devices,
    el("h3", { textContent: "Then check the stream" }),
    el("ol", { className: "stream-instructions" },
      el("li", { textContent: "Open a game stream. In its side menu, enable Gamepad Input if it is off." }),
      el("li", { textContent: "For a second player, use Join as Player 2 on the console page. Browser device slots and stream player slots are separate." }),
      el("li", { textContent: sys === "ps3" ? "If the game does not respond, open RPCS3 Pads and select the matching SDL controller for that player. Test its buttons before saving." : "If the game does not respond, check the emulator's controller settings and bind the matching controller to Player 1." })),
    el("p", { className: "hint", textContent: "On a phone, pair a Bluetooth or USB controller first. Keyboard or touch controls inside each emulator may need separate setup." }),
    el("button", { className: "btn btn-primary", type: "button", textContent: "Done", onclick: () => dialog.close() }));
  let frame, last = 0, signature = "", stateMessage = "";
  const tick = time => {
    if (!dialog.isConnected || !dialog.open) return;
    if (time - last > 100) {
      last = time;
      let pads = [];
      try { pads = Array.from(navigator.getGamepads?.() || []).filter(Boolean); }
      catch { stateMessage = "Controller access is unavailable in this browser. Use a current browser over HTTPS."; }
      const message = stateMessage || (!navigator.getGamepads ? "This browser does not support controller testing." : pads.length ? `${pads.length} controller${pads.length === 1 ? "" : "s"} detected. Press buttons and move both sticks below.` : "No controller detected yet. Connect one and press a button; keep this window focused.");
      if (status.textContent !== message) status.textContent = message;
      const next = JSON.stringify(pads.map(p => [p.index, p.id, p.mapping, p.buttons.map(b => [b.pressed, Math.round(b.value * 100)]), p.axes.map(a => a.toFixed(2))]));
      if (next !== signature) {
        signature = next;
        devices.replaceChildren(...pads.map(p => el("section", { className: "stream-pad" },
          el("h3", { textContent: `Browser controller ${p.index + 1}` }),
          el("p", { className: "hint", textContent: p.id }),
          p.mapping !== "standard" ? el("p", { className: "hint", textContent: "This device uses a nonstandard mapping. Button numbers below need checking in the emulator." }) : null,
          el("div", { className: "stream-pad-buttons" }, ...p.buttons.map((b,i) => el("span", { className: "stream-pad-button" + (b.pressed ? " active" : ""), textContent: `${p.mapping === "standard" ? labels[i] || `Button ${i + 1}` : `Button ${i + 1}`}: ${Math.round(b.value * 100)}%` }))),
          el("p", { textContent: `Axes: ${p.axes.map((a,i) => `${i + 1}: ${a.toFixed(2)}`).join(" · ") || "none"}` }))));
      }
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  dialog.addEventListener("close", () => { cancelAnimationFrame(frame); returnFocus?.focus?.(); }, { once: true });
}
// RV-23: what to press on a PS5 pad (or any controller, by position) for each
// console button on the streamed consoles. Read from the emulator configs the
// server installs (server/emulator-config/, the PCSX2.ini pad section, the
// Flycast mapping in arcade-server.mjs); the stream presents an Xbox 360 pad,
// so ✕ is the bottom button, ○ right, □ left, △ top.
const STREAM_CARDS = {
  gc: { from: "Dolphin GCPadNew.ini", rows: [["A", "✕"], ["B", "□"], ["X", "○"], ["Y", "△"], ["Z", "R1"], ["L / R", "L2 / R2"],
    ["Start", "Options"], ["Control stick", "Left stick"], ["C-stick", "Right stick"], ["D-pad", "D-pad"]] },
  wii: { from: "Dolphin WiimoteNew.ini (Wii Remote + Nunchuk)", rows: [["A", "✕"], ["B (trigger)", "R2"], ["1", "□"], ["2", "△"],
    ["− / +", "Create / Options"], ["Home", "PS button"], ["Shake", "○"], ["Pointer", "Right stick"], ["D-pad", "D-pad"],
    ["Nunchuk stick", "Left stick"], ["Nunchuk C", "L1"], ["Nunchuk Z", "L2"], ["Nunchuk shake", "R1"]] },
  ps2: { from: "PCSX2.ini (DualShock 2)", rows: [["✕ ○ □ △", "Same buttons"], ["L1 / R1", "L1 / R1"], ["L2 / R2", "L2 / R2"],
    ["L3 / R3", "Press the sticks"], ["Select / Start", "Create / Options"], ["Sticks and D-pad", "Same"]] },
  dreamcast: { from: "Flycast mapping (RetroVerse stream pad)", rows: [["A", "✕"], ["B", "○"], ["X", "□"], ["Y", "△"],
    ["L / R triggers", "L2 / R2"], ["Start", "Options"], ["Analog stick", "Left stick"], ["D-pad", "D-pad"]] },
  naomi: { from: "Flycast mapping (arcade)", rows: [["Button 1 (A)", "✕"], ["Button 2 (B)", "○"], ["Button 3 (C)", "□"], ["Button 4 (X)", "△"],
    ["Button 5 (Y)", "R1"], ["Button 6 (Z)", "L1"], ["D", "Create"], ["Start", "Options"], ["Joystick", "D-pad or left stick"]] },
  wiiu: { from: "Cemu controller0.xml (GamePad)", rows: [["A", "✕"], ["B", "○"], ["X", "△"], ["Y", "□"], ["L / R", "L1 / R1"], ["ZL / ZR", "L2 / R2"],
    ["− / +", "Create / Options"], ["Sticks", "Sticks"], ["Touch screen", "Touch the stream or use the mouse"]] },
  switch: { from: "Switch emulator config (Nintendo positions)", rows: [["A", "○"], ["B", "✕"], ["X", "△"], ["Y", "□"], ["L / R", "L1 / R1"],
    ["ZL / ZR", "L2 / R2"], ["− / +", "Create / Options"], ["Home", "PS button"], ["Sticks", "Sticks"]] },
  n3ds: { from: "Azahar config", rows: [["A", "✕"], ["B", "○"], ["X", "□"], ["Y", "△"], ["L / R", "L1 / R1"], ["ZL / ZR", "L2 / R2"],
    ["Select / Start", "Create / Options"], ["Home", "PS button"], ["Circle Pad", "Left stick"], ["C-stick", "Right stick"],
    ["Touch screen", "Touch the stream or use the mouse"]] },
};
STREAM_CARDS.naomi2 = STREAM_CARDS.naomigd = STREAM_CARDS.atomiswave = STREAM_CARDS.naomi;
function streamCardPanel(sys, name = sysName(sys)) {
  const card = STREAM_CARDS[sys];
  if (!card) return null;
  return el("details", { className: "pane stream-card" },
    el("summary", { textContent: `${name} buttons on a PS5 pad` }),
    el("table", { className: "bcard" },
      el("thead", {}, el("tr", {}, el("th", { textContent: name }), el("th", { textContent: "PS5 pad (Xbox: A ✕, B ○, X □, Y △)" }))),
      el("tbody", {}, ...card.rows.map(([a, b]) => el("tr", {}, el("td", { textContent: a }), el("td", { textContent: b }))))),
    el("p", { className: "hint", textContent: `From ${card.from}. On a phone, Touch controls in the stream show a standard pad laid out the same way; Arrange touch moves it.` }));
}
// RV-05: snapshots of this console's own saves, taken on the PC after a game
// stops (server/stream-saves.py). The owner can restore one from the site on
// consoles that passed a save/quit/load check (GameCube so far).
function streamSavesPanel(sys) {
  const status = el("p", { className: "hint", role: "status", textContent: "Checking save backups…" });
  const btn = el("button", { className: "btn btn-ghost sm", type: "button", textContent: "Back up now" });
  const box = el("section", { className: "pane stream-saves" }, el("h2", { textContent: "Save backups" }),
    el("p", { textContent: "The saves this console makes (memory cards, game saves) are copied on this PC each time a game stops, if they changed, with the game and who started it. Recent copies are kept, and older ones are removed." }),
    status, btn);
  // RV-20: on per-account consoles, say whose saves the next game gets.
  const acct = el("p", { className: "hint stream-acct", hidden: true });
  box.insertBefore(acct, status);
  const load = async () => {
    const d = await fetch(`${API}/stream/saves?sys=${encodeURIComponent(sys)}`, { cache: "no-store" }).then((r) => r.ok ? r.json() : null).catch(() => null);
    if (!d) { status.textContent = "Save backups are unavailable right now."; btn.hidden = true; return; }
    acct.hidden = !d.perAccount;
    if (d.perAccount) acct.textContent = `Each account has its own saves on this console. ${AUTH.user ? `Your games load yours (${AUTH.user.display || AUTH.user.name}).` : "Sign in before you start a game to play on your own saves; guests share one guest set."}${d.live ? ` Loaded right now: ${d.live} saves.` : ""}`;
    const last = d.snapshots[0];
    status.textContent = last
      ? `Last backup ${new Date(last.at).toLocaleString()}${/^after .+ · /.test(last.reason || "") ? ` (${last.reason})` : ""} · ${last.files} file${last.files === 1 ? "" : "s"} · ${d.snapshots.length} cop${d.snapshots.length === 1 ? "y" : "ies"} kept.`
      : "No backup yet. One is made when a game stops.";
    // Restore: only for consoles that passed an in-game save -> quit -> load
    // check (the server says so) and only for the owner.
    list.replaceChildren();
    if (d.restore && AUTH.user?.admin && d.snapshots.length) {
      list.append(el("summary", { textContent: "Restore a backup" }),
        el("p", { className: "hint", textContent: (d.perAccount ? `Goes into the saves loaded right now${d.live ? ` (${d.live})` : ""}. ` : "") + "Puts a backup's save files back. Your current saves are backed up first, so this can be undone. Saves for games that are not in the backup are kept. Exit the game first." }),
        el("ol", { className: "hist-list" }, ...d.snapshots.map((x) => {
          const b = el("button", { className: "btn btn-ghost sm", type: "button", textContent: "Restore" });
          b.onclick = () => restore(x, b);
          return el("li", { className: "hist-row" },
            el("div", { className: "hist-txt" },
              el("div", { textContent: new Date(x.at).toLocaleString() }),
              el("div", { className: "hint", textContent: [`${x.files} file${x.files === 1 ? "" : "s"}`, x.reason === "manual" ? "backed up by hand" : x.reason.replace(/^stop$/, "after a game")].filter(Boolean).join(" · ") })), b);
        })));
      list.hidden = false;
    } else list.hidden = true;
  };
  const list = el("details", { className: "acct-more stream-restore", hidden: true });
  box.append(list);
  // The owner's sign-in can finish after the list loads; redraw then.
  const onAuth = () => { if (!box.isConnected) removeEventListener("ssw-auth", onAuth); else load(); };
  addEventListener("ssw-auth", onAuth);
  const restore = async (x, b) => {
    if (!confirm(`Restore the saves from ${new Date(x.at).toLocaleString()}?\n\nYour current saves are backed up first, so you can undo this from the same list.`)) return;
    b.disabled = true; status.textContent = "Restoring…";
    const r = await fetch(`${API}/stream/saves/restore?sys=${encodeURIComponent(sys)}&id=${encodeURIComponent(x.id)}`, { method: "POST", headers: { ...tokenHdr(), ...authHdr() } }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    toast(r?.ok ? "Saves restored. Start the game to load them." : d?.error || "Restore failed.");
    b.disabled = false; load();
  };
  btn.onclick = async () => {
    btn.disabled = true; status.textContent = "Backing up…";
    const r = await fetch(`${API}/stream/saves/backup?sys=${encodeURIComponent(sys)}`, { method: "POST", headers: { ...tokenHdr(), ...authHdr() } }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    if (!r || !r.ok) toast(d?.error || "Backup failed. Check /#/status.");
    else toast(d.status === "unchanged" ? "Saves unchanged since the last backup" : d.status === "empty" ? "This console has no saves yet" : "Saves backed up");
    btn.disabled = false; load();
  };
  load();
  return box;
}

async function routeStream(sys) {
  const token = ++state.render;
  const cfg = STREAM_SYSTEMS.find((s) => s.id === sys);
  if (!cfg) { route404(); return; }
  document.title = `${cfg.name} — RetroVerse`;
  spinner();
  let data = { games: [], url: null, nowPlaying: null };
  // systems.json too: the hero's console photo comes from it, and a direct
  // load (refresh, shared link, the app) reached here before Home had loaded
  // it, leaving an empty box at the top of the page.
  try { [data] = await Promise.all([streamRequest(`/stream/${sys}/list`), getSystems().catch(() => {})]); }
  catch (e) {
    if (token !== state.render) return;
    view.replaceChildren(el("section", { className: "pane center" }, el("h1", { textContent: cfg.name }),
      el("p", { role: "alert", textContent: e.message || "The library could not be reached. Check the home server." }),
      el("button", { className: "btn btn-primary", textContent: "Try again", onclick: () => routeStream(sys) })));
    return;
  }
  if (token !== state.render) return;
  if (sys === "bigscreen") {
    const ps4Badge = el("p", { className: "ps4-badge", role: "status" });
    const own = data.nowPlaying ? await savedStreamAccess(sys) : null;
    if (token !== state.render) return;
    view.replaceChildren(hero({ kicker: "ES-DE · Preview", title: "Your library, one big screen",
      desc: own ? "Your Big Screen session is still running. Rejoin to pick up where you left off, with the same controller seat." : "Browse ES-DE on this PC from your phone, tablet or controller: every console in your ES-DE library, PS4 included, with the PC's own emulators, settings and saves.",
      actions: [
        ...(own ? [{ label: "Rejoin Big Screen", primary: true, onClick: () => rejoinStream(sys, own) }] : []),
        { label: own ? "Start over" : "Start Big Screen", primary: !own, onClick: () => launchStream(sys, "es-de", null, "ES-DE", "Big Screen", data.nowPlaying) },
        { label: "Controller setup", onClick: () => streamControllerSetup(sys) },
      ],
    }), el("section", { className: "pane" },
      el("h2", { textContent: "Made for the couch. Ready for your phone." }),
      el("p", { textContent: "Use a paired controller, keyboard, or Touch controls at the top of the stream. On a phone, landscape gives the library more room; the touch controls also fit portrait." }),
      el("ol", { className: "stream-instructions" },
        el("li", { textContent: "Browse with the D-pad. A selects; B goes back. On a keyboard use arrows, Enter and Backspace." }),
        el("li", { textContent: "Use Library in the stream to return from a game to ES-DE. A keyboard's Escape key also quits a game." }),
        el("li", { textContent: "Stream lets you change picture quality or reconnect to the same session." }),
        el("li", { textContent: "Use Exit in the stream to end the entire Big Screen session. Only one person controls this shared screen at a time." })),
      el("p", { className: "hint", textContent: "Every console ES-DE shows on the PC is here, from Atari and NES to PS3, Switch and PS4. Each game opens in the same emulator and with the same saves as on the PC." }),
      data.nowPlaying && !own ? el("p", { role: "status", textContent: `${data.nowPlaying.who} is using Big Screen. Starting will ask before taking over.` }) : null,
      ps4Badge),
      streamSavesPanel(sys));
    // PS4 games need ~6 GB of the desktop graphics card; say up front whether
    // they can start now (rv-ps4 refuses otherwise).
    fetch(`${API}/stream/ps4-ready`, { headers: authHdr() }).then((r) => r.ok ? r.json() : null).then((d) => {
      if (!d?.known || !ps4Badge.isConnected) return;
      const gb = (mb) => (mb / 1024).toFixed(1);
      ps4Badge.className = "ps4-badge " + (d.ready ? "ok" : "busy");
      ps4Badge.textContent = d.ready
        ? `● PS4 games: ready (${gb(d.freeMb)} GB of graphics memory free)`
        : `● PS4 games: busy right now. They need about ${gb(d.needMb)} GB of graphics memory and ${gb(d.freeMb)} GB is free (another game is using the card). Other consoles work.`;
    }).catch(() => {});
    return;
  }
  if (token !== state.render) return;
  const list = el("div", { className: "tile-grid" });
  const compatibility = el("select", { ariaLabel: "Compatibility filter" },
    ...[["", "All test statuses"], ["boot", "Boot checked"], ["gameplay", "Gameplay checked"], ["issue", "Known issue"], ["untested", "Untested"]].map(([value, textContent]) => el("option", { value, textContent })));
  const draw = (q) => {
    const ql = (q || "").trim().toLowerCase();
    const games = data.games.filter((g) => (!ql || g.name.toLowerCase().includes(ql)) && (!compatibility.value || (g.compatibility?.status || "untested") === compatibility.value));
    list.replaceChildren(...games.map((g) => {
      const a = el("a", { className: "tile wide", href: streamGameHref(sys, g.file) },
        coverArt({ name: g.name, sys, img: g.img?.startsWith("/stream/") ? API + g.img : g.img }),
        el("div", { className: "tile-cap" }, el("div", { className: "t", textContent: g.name }),
          el("div", { className: "s", textContent: `Streamed · ${streamCheckLabel(g.compatibility)}` })));
      return a;
    }));
    if (!games.length) list.replaceChildren(el("p", { className: "hint", textContent: q ? "No matches." : "No games found — is the drive connected on shadow?" }));
  };
  const search = el("input", { type: "search", placeholder: `Search ${cfg.name}…` });
  search.oninput = () => draw(search.value);
  compatibility.onchange = () => draw(search.value);
  const np = data.nowPlaying;
  const frag = document.createDocumentFragment();
  // Selkies (what actually streams these consoles) ships built-in
  // spectator + extra-controller links as URL fragments on the same stream
  // URL — #shared (watch only) and #player2/3/4 (watch + drive that
  // gamepad slot), server-side-enforced, on by default. No relay/broadcast
  // code needed on our side; only shown once a game is actually running,
  // since joining an idle emulator's game list isn't useful.
  const shareActions = np ? [
    { label: "👁 Watch", onClick: (e) => { e.preventDefault(); openStreamTicket(sys, "#shared"); } },
    { label: "🎮 Join as Player 2", onClick: (e) => { e.preventDefault(); openStreamTicket(sys, "#player2"); } },
  ] : [];
  shareActions.push({ label: "Controller setup", onClick: e => { e.preventDefault(); streamControllerSetup(sys); } });
  frag.append(hero({
    kicker: "Streamed", title: cfg.name,
    desc: sys === "pc"
      ? `${data.games.length} PC game${data.games.length === 1 ? "" : "s"} from shadow's Steam library, streamed live (preview). One game at a time, shared with Big Screen. Use Stream for picture presets and reconnect, and Exit to quit.`
      : `${data.games.length.toLocaleString()} games, read straight off shadow's own drive — nothing to download. ` +
      "The real emulator runs there and streams to you live; only one game runs at a time. Use Stream for picture presets and reconnect, and Exit to quit. Closing your host stream stops it on shadow.",
    art: sysArt(meta(sys)),
    actions: shareActions,
  }));
  frag.append(el("div", { className: "wrap" },
    el("section", { className: "shelf", style: "padding:0 0 8px" },
      np ? el("div", { className: "note" },
        el("b", { textContent: "🎮 Currently running: " }), `${np.name} — started by ${np.who}. `,
        "Picking a game below takes over this session — or use Watch / Join as Player 2 above to join instead.") : null,
      Object.values(data.excluded || {}).some(Boolean) ? el("p", { className: "hint", textContent: `${Object.values(data.excluded).reduce((a,b) => a + b, 0)} entries hidden: ${data.excluded.packages || 0} installers or add-ons, ${data.excluded.images || 0} disc images needing preparation, ${data.excluded.duplicates || 0} duplicate ${data.excluded.duplicates === 1 ? "copy" : "copies"}, ${data.excluded.unreadable || 0} incomplete or unreadable dumps, ${data.excluded.sidecars || 0} metadata sidecars${data.excluded.missingDisc ? `, ${data.excluded.missingDisc} arcade ${data.excluded.missingDisc === 1 ? "game" : "games"} missing ${data.excluded.missingDisc === 1 ? "its" : "their"} GD-ROM disc (.chd)` : ""}. Game files have not been deleted.` }) : null,
      el("div", { className: "grid-tools" }, search, compatibility), list)));
  if (sys !== "pc") frag.append(el("div", { className: "wrap" }, streamCardPanel(sys, cfg.name), streamSavesPanel(sys)));
  view.replaceChildren(frag);
  draw("");
}
function streamGameHref(sys, file) {
  return `#/stream/${encodeURIComponent(sys)}/${String(file).split("/").map(encodeURIComponent).join("/")}`;
}
function streamCheckLabel(check) {
  return ({boot: "Boot checked", gameplay: "Gameplay checked", issue: "Known issue"})[check?.status] || "Untested";
}
// RV-09: graphics per game (PS2, GameCube, Wii). The owner picks; the PC
// applies it at the next launch. Others see the current choice.
const GRAPHICS_SYS = new Set(["ps2", "gc", "wii", "ps3", "xbox", "xbox360", "n3ds", "switch", "switch2", "dreamcast", "naomi", "naomi2", "naomigd", "atomiswave"]);
function graphicsChooser(sys, file) {
  const box = el("div", { className: "gfx-choice", hidden: true });
  if (!GRAPHICS_SYS.has(sys)) return box;
  const q = `sys=${encodeURIComponent(sys)}&file=${encodeURIComponent(file)}`;
  const paint = (d) => {
    box.hidden = false;
    const owner = !!AUTH.user?.admin;
    const cur = d.levels.find((x) => x.id === d.level) || d.levels[0];
    const status = el("p", { className: "hint", role: "status" });
    box.replaceChildren(el("h3", { textContent: "Graphics" }),
      owner ? el("div", { className: "gfx-levels", role: "radiogroup", ariaLabel: "Graphics" }, ...d.levels.map((x) => {
        const b = el("button", { type: "button", className: `btn ${x.id === d.level ? "btn-primary" : "btn-ghost"} sm`, role: "radio", ariaChecked: String(x.id === d.level), textContent: x.label.split(" (")[0], title: x.label });
        b.onclick = async () => {
          box.querySelectorAll("button").forEach((n) => { n.disabled = true; });
          try {
            const r = await fetch(`${API}/stream/graphics`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() }, body: JSON.stringify({ sys, file, level: x.id }) });
            const j = await r.json();
            if (!r.ok) throw new Error(j.error || "Couldn't save");
            paint(j); toast(`Graphics: ${x.label.split(" (")[0]}. Used from the next start.`);
          } catch (e) { status.textContent = e.message; box.querySelectorAll("button").forEach((n) => { n.disabled = false; }); }
        };
        return b;
      })) : "",
      el("p", { textContent: owner ? cur.label + "." : `${cur.label}. The owner can change it.` }),
      el("p", { className: "hint", textContent: "Applied when the game starts. This is the emulator's own picture, separate from the stream preset. Maximum is every game's setting on this console: the most demanding game tested kept full speed at it. If a game slows down, pick Enhanced or Original." }),
      status);
  };
  authSettled().catch(() => {}).then(() => fetch(`${API}/stream/graphics?${q}`, { headers: authHdr(), cache: "no-store" }))
    .then((r) => r.ok ? r.json() : null).then((d) => { if (d?.levels) paint(d); }).catch(() => {});
  return box;
}
async function routeStreamGame(sys, file) {
  const cfg = STREAM_SYSTEMS.find(s => s.id === sys);
  if (!cfg || sys === "bigscreen") { route404(); return; }
  const token = ++state.render;
  spinner();
  let data;
  try { data = await streamRequest(`/stream/game?sys=${encodeURIComponent(sys)}&file=${encodeURIComponent(file)}`); }
  catch (error) {
    if (token !== state.render) return;
    view.replaceChildren(el("section", { className: "pane center" },
      el("h1", { textContent: "Game unavailable" }), el("p", { role: "alert", textContent: error.message }),
      el("a", { className: "btn", href: `#/stream/${sys}`, textContent: `Back to ${cfg.name}` })));
    return;
  }
  if (token !== state.render) return;
  const g = data.game, check = g.compatibility || {status: "untested"};
  document.title = `${g.name} — ${cfg.name} — RetroVerse`;
  const img = g.img?.startsWith("/stream/") ? API + g.img : g.img;
  const values = [
    ["Play method", "Streamed from this PC"], ["Year", g.year || "Unknown"],
    ["Genre", g.genre || "Unknown"], ["Players (catalog)", g.players || "Unknown"],
    ["Developer", g.developer || "Unknown"], ["Publisher", g.publisher || "Unknown"],
    ["Disc / release", streamDiscNumber(g) ? `Disc ${streamDiscNumber(g)}` : "No separate disc number recorded"],
    ["Cover", g.img ? (g.artNote || "Catalog artwork") : "No game cover matched yet"],
    ...(g.serial ? [["Title serial", g.serial]] : []),
  ];
  const facts = el("dl", { className: "stream-game-facts" }, ...values.flatMap(([label, value]) => [el("dt", {textContent: label}), el("dd", {textContent: String(value)})]));
  const checks = [["boot", "Game boot"], ["gameplay", "Gameplay"], ["controller", "Physical controller"], ["audio", "Audio listening"], ["quit", "Quit"], ["saves", "Save and reload"]];
  const panel = el("section", { className: "pane stream-game-checks" },
    el("h2", { textContent: streamCheckLabel(check) }),
    el("p", { textContent: check.date ? `Recorded ${check.date} · ${check.device || "Device not recorded"}` : "No dated test result is recorded for this game." }),
    el("p", { textContent: check.evidence || "Being listed here means the game files are prepared for launch. It does not confirm that the game boots, plays correctly or supports your controller." }),
    el("ul", {}, ...checks.map(([id,label]) => el("li", { textContent: `${label}: ${check.checks?.[id] === "passed" ? "Checked" : check.checks?.[id] === "failed" ? "Known issue" : "Not checked"}` }))),
    el("h3", { textContent: "Known issues" }),
    ...(check.issues?.length ? check.issues.map(issue => el("p", { textContent: issue })) : [el("p", { textContent: "No game-specific issue is recorded. Compatibility may vary; this is not a guarantee of issue-free play." })]));
  const editions = el("section", { className: "pane", hidden: true });
  const gfxBox = graphicsChooser(sys, g.file);
  view.replaceChildren(hero({
    mod: "stream-game-hero", kicker: `${cfg.name} · Streamed`, title: g.name,
    desc: g.desc || "",
    meta: [g.year, g.genre, streamCheckLabel(check)].filter(Boolean).join(" · "),
    art: coverArt({img, name:g.name, sys}),
    actions: [
      {label: "▶ Play", primary:true, onClick: () => launchStream(sys, g.file, null, g.name, cfg.name, data.nowPlaying)},
      {label: "Controller setup", onClick: () => streamControllerSetup(sys)},
      {label: `All ${cfg.name}`, href:`#/stream/${sys}`},
    ],
  }), el("div", { className: "wrap stream-game-layout" },
    el("section", { className: "pane" }, el("h2", { textContent: "About this release" }), facts,
      ...(g.desc ? [el("details", {}, el("summary", {textContent:"Full description"}), el("p", {textContent:g.desc}))] : []),
      el("p", { className:"hint", textContent:"Player counts come from catalog metadata. Local multiplayer and controller mappings need their own checks." }),
      el("h3", { textContent:"Controls and streaming" }),
      el("p", {textContent:"Open Touch controls in the stream or pair a controller, then check its mappings in the emulator. Picture presets change the video stream’s frame rate and bitrate. They do not change the emulator’s internal resolution. Reconnect returns to this session. Exit quits the game on this PC."}),
      el("p", {className:"hint", textContent:"One game runs at a time per emulator. Starting a different game can take over the shared session; the launch dialog asks before doing so."}),
      gfxBox,
      el("details", {}, el("summary", {textContent:"Selected game file"}), el("p", {className:"stream-game-file",textContent:g.file})),
      el("button", {className:"btn",type:"button",textContent:"Report missing cover or incorrect details",onclick:()=>reportGame(sys,g.file,g.name)})),
    panel, editions));
  // Keep distinct disc files selectable without grouping unrelated editions.
  streamRequest(`/stream/${sys}/list`).then(list => {
    if (token !== state.render) return;
    const related = streamDiscLinks(g, list.games);
    if (!related.length) return;
    editions.hidden = false;
    editions.append(el("h2", {textContent:"Other discs"}), ...related.map(other => {
      const disc = streamDiscNumber(other);
      return el("a", {className:"btn",href:streamGameHref(sys,other.file),textContent: disc ? `Disc ${disc} · ${other.name}` : other.name});
    }));
  }).catch(() => {});
}
// Popup blockers kill window.open() calls that happen after an await — open
// the tab synchronously on the click (blank), then point it at the stream
// once the launch call actually succeeds. If launch fails, close it again
// rather than leaving a blank tab behind.
// In the Android app a party stream plays in a full-screen frame over this
// page instead of the phone's browser. The page underneath keeps the party
// heartbeat, voice and notices alive; leaving it for 3 minutes would drop
// the member and free their seat. Back, the ✕ and the stream's own
// "Leave stream" button all close the frame.
function openStreamFrame(url, opts = {}) {
  // App 1.8+: the native stream player decodes the video in hardware (the
  // WebView decoded it in JavaScript and drew it on a canvas) and reads
  // controllers natively. Falls back to the frame if it can't start.
  if (IN_APP && window.SSNative && (window.__sswNative || []).includes("@stream") && prefs().nativePlayer !== false && !opts.noNative) {
    const sys = opts.sys || (/^#\/stream\/([a-z0-9]+)/.exec(location.hash) || [])[1] || "";
    const done = (e) => {
      window.removeEventListener("ssw-native-exit", done);
      const d = e.detail || {};
      if (d.result === "failed") { openStreamFrame(url, { ...opts, noNative: true }); return; }
      if (d.action === "stop" && d.job) {
        fetch(`${API}/stream/stop`, { method: "POST", headers: { "content-type": "application/json", ...(opts.streamToken ? { authorization: `Bearer ${opts.streamToken}` } : {}) },
          body: JSON.stringify({ sys: d.sys || sys, job: d.job }) }).catch(() => {}).finally(() => toast("Stopping the game on the PC…"));
      }
      setTimeout(() => { const m = /^#\/stream\/([a-z0-9]+)$/.exec(location.hash); if (m) routeStream(m[1]); }, 400);
    };
    window.addEventListener("ssw-native-exit", done);
    SSNative.postMessage(JSON.stringify({ kind: "stream", url: new URL(url, location.href).href, sys, job: opts.job || "",
      title: opts.title || meta(sys)?.name || "Stream", owner: opts.owner !== false, slot: opts.slot || 1, pad: opts.pad !== false, auth: AUTH.token || "" }));
    return;
  }
  closeStreamFrame(true);
  const wrap = el("div", { id: "stream-frame", role: "dialog", ariaLabel: "Game stream" });
  const frame = el("iframe", { src: url, title: "Game stream" });
  // The frame opens /stream/open here and is redirected to the stream's own
  // port (another origin). A bare "gamepad" would allow only this origin, so
  // the stream page was refused controller access: allow it wherever the
  // frame ends up (only RetroVerse stream pages are ever loaded in it).
  frame.allow = "autoplay *; gamepad *; fullscreen *; clipboard-read *; clipboard-write *";
  frame.allowFullscreen = true;
  const close = el("button", { className: "stream-frame-close", type: "button", textContent: "✕", ariaLabel: "Close stream", onclick: () => closeStreamFrame() });
  // The app only follows the sensor when the whole page is a stream, so ask
  // it for landscape like a game does (this also keeps the screen awake);
  // 🔄 switches between landscape and portrait.
  let land = true;
  const rotate = el("button", { className: "stream-frame-close stream-frame-rotate", type: "button", textContent: "🔄", ariaLabel: "Rotate: landscape / portrait",
    onclick: () => { land = !land; setLandscape(land); } });
  wrap.append(frame, close, rotate);
  document.body.append(wrap);
  document.documentElement.classList.add("stream-frame-open");
  history.pushState({ rvStreamFrame: 1 }, "");
  setTimeout(() => setLandscape(true), 150);
  setTimeout(() => { try { frame.focus(); } catch { /* */ } }, 300);
}
function closeStreamFrame(silent) {
  const wrap = document.getElementById("stream-frame");
  if (!wrap) return;
  wrap.querySelector("iframe")?.setAttribute("src", "about:blank");
  wrap.remove();
  document.documentElement.classList.remove("stream-frame-open");
  setLandscape(false);
  if (!silent && history.state?.rvStreamFrame) history.back();
  // Refresh the console page so it offers Rejoin (session still running) or
  // Start (it was ended with Exit).
  setTimeout(() => { const m = /^#\/stream\/([a-z0-9]+)$/.exec(location.hash); if (m) routeStream(m[1]); }, 400);
}
window.addEventListener("popstate", () => { if (document.getElementById("stream-frame")) closeStreamFrame(true); });
window.addEventListener("message", (e) => {
  if (e.data?.type !== "rv-stream-close") return;
  let host = ""; try { host = new URL(e.origin).hostname; } catch { /* */ }
  if (host === location.hostname) closeStreamFrame();
});
function openStreamTicket(sys, hash) {
  // The Android app replaces window.open and hands the URL to the phone's
  // browser, so an empty pre-opened tab sends it nothing (the party's Play
  // button then did nothing). There, fetch the ticket first and open the
  // real URL, like "Open game stream" does. No popup blocker in the app.
  const inApp = typeof IN_APP !== "undefined" && IN_APP;
  const win = inApp ? null : window.open("", "_blank");
  fetch(`${API}/stream/ticket`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
    body: JSON.stringify({ sys, party: PARTY.id, cid: CID }) })
    .then((r) => r.json())
    .then((d) => {
      if (!d?.url) throw new Error(d?.error || "no stream");
      const url = d.url + (hash || "");
      if (win) win.location.href = url;
      else if (inApp) openStreamFrame(url, { sys, job: d.job, owner: !hash, slot: +((/^#player(\d)/.exec(hash || "") || [])[1] || 1), pad: !/shared|watch/.test(hash || "") });
      else location.href = url;
      // Watching or joining a controller slot does not own the host game.
      if (!hash) watchStreamWindow(sys, win, d.job);
    })
    .catch((e) => { try { win?.close(); } catch { /* */ } toast(`Couldn't open the stream — ${e?.message || "server unavailable"}`); });
}
// Reopen a running session this device started. The server checks the saved
// per-session token and issues a fresh stream link, so a closed tab or an
// expired link never strands the owner outside their own game.
async function savedStreamAccess(sys) {
  const own = LS.get(`stream-own-${sys}`, null);
  if (!own?.job || !own.token) return null;
  try {
    const r = await fetch(`${API}/stream/access?id=${encodeURIComponent(own.job)}`, { headers: { authorization: `Bearer ${own.token}` }, cache: "no-store" });
    if (r.ok) return own;
    if (r.status === 403) LS.set(`stream-own-${sys}`, null);
  } catch { /* server unreachable: keep it for next time */ }
  return null;
}
function rejoinStream(sys, own) {
  const inApp = typeof IN_APP !== "undefined" && IN_APP;
  const win = inApp ? null : window.open("", "_blank");
  fetch(`${API}/stream/reconnect`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${own.token}` },
    body: JSON.stringify({ job: own.job }) })
    .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok || !d.url) throw new Error(d.error || "the session has ended"); return d.url; })
    .then((url) => {
      if (win) { win.location.href = url; watchStreamWindow(sys, win, own.job, own.token); }
      else if (inApp) openStreamFrame(url, { sys, job: own.job, streamToken: own.token });
      else location.href = url;
    })
    .catch((e) => {
      try { win?.close(); } catch { /* */ }
      LS.set(`stream-own-${sys}`, null);
      toast(`Couldn't rejoin — ${e?.message || "server unavailable"}`);
      routeStream(sys);
    });
}
// RV-21: GameCube/Wii/Dreamcast keep where you stopped (per account). Ask
// before starting when there is a spot to go back to.
async function launchStream(sys, file, url, gameName, sysName, nowPlaying, resume) {
  if (resume === undefined && file !== "es-de") {
    const d = await streamRequest(`/stream/resume?sys=${encodeURIComponent(sys)}&file=${encodeURIComponent(file)}`, { headers: authHdr() }).catch(() => null);
    if (d?.resume) {
      const pick = await askStreamResume(gameName, d.resume);
      if (!pick) return;
      resume = pick === "resume";
    }
  }
  // The page's "now playing" can be stale (the session may have ended since):
  // ask the server before offering to take over.
  if (nowPlaying) {
    const fresh = await streamRequest(`/stream/nowplaying?sys=${encodeURIComponent(sys)}`).catch(() => null);
    if (fresh && "nowPlaying" in fresh) nowPlaying = fresh.nowPlaying;
  }
  return launchStreamNow(sys, file, url, gameName, sysName, nowPlaying, !!resume);
}
function askStreamResume(gameName, r) {
  return new Promise((done) => {
    const d = new Date(r.at), today = new Date().toDateString() === d.toDateString();
    const t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const dlg = el("dialog", { className: "stream-dialog resume-dialog" });
    const pick = (v) => { dlg.close(); dlg.remove(); done(v); };
    const yes = el("button", { type: "button", className: "btn", textContent: "▶ Resume", onclick: () => pick("resume") });
    dlg.append(el("h2", { textContent: gameName }),
      el("p", { textContent: `Resume where you left off? Saved ${today ? `today at ${t}` : `${d.toLocaleDateString([], { month: "short", day: "numeric" })} at ${t}`}${r.device ? ` · ${r.device}` : ""}.` }),
      el("p", { className: "hint", textContent: "Start fresh boots the game normally; the spot stays until your next session replaces it. In-game saves are not touched either way." }),
      el("div", { className: "stream-actions" }, yes,
        el("button", { type: "button", className: "btn btn-ghost", textContent: "Start fresh", onclick: () => pick("fresh") }),
        el("button", { type: "button", className: "btn btn-ghost", textContent: "Cancel", onclick: () => pick(null) })));
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); pick(null); });
    document.body.append(dlg);
    dlg.showModal(); yes.focus();
  });
}
function launchStreamNow(sys, file, url, gameName, sysName, nowPlaying, resume = false) {
  if (nowPlaying && !confirm(`${nowPlaying.who} is currently playing ${nowPlaying.name}. Launch ${gameName} and take over?`)) return;
  // Preparing stays in this tab. Opening about:blank first can background
  // this page and suspend the poller needed to navigate that empty window.
  let win = null;
  const dialog = streamDialog(`${gameName} — ${sysName}`);
  const phase = el("h3", { className: "stream-phase", textContent: "Checking game files" });
  const message = el("p", { role: "status", ariaLive: "polite", textContent: "Contacting the home server…" });
  // Approximate progress: each phase has a band, and the bar creeps toward
  // the band's top while waiting so a long boot never looks frozen. It only
  // reaches 100% when the server reports the emulator running.
  const barFill = el("div", { className: "stream-progress-fill" });
  const bar = el("div", { className: "stream-progress", role: "progressbar", ariaLabel: "Launch progress", ariaValueMin: "0", ariaValueMax: "100" }, barFill);
  const bands = { checking: [3, 18], stopping: [18, 32], starting: [32, 94], running: [100, 100] };
  const progress = { v: 2, cap: 12, done: false };
  const setBand = (ph) => { const b = bands[ph]; if (!b) return; progress.v = Math.max(progress.v, b[0]); progress.cap = Math.max(progress.cap, b[1]); };
  const barTick = setInterval(() => {
    if (!bar.isConnected && progress.started) { clearInterval(barTick); return; }
    progress.started = true;
    if (!progress.done) progress.v += Math.max(0.05, (progress.cap - progress.v) * (sys === "ps3" ? 0.008 : 0.025));
    const v = Math.min(progress.done ? 100 : progress.cap, progress.v);
    barFill.style.width = v.toFixed(1) + "%"; bar.setAttribute("aria-valuenow", String(Math.round(v)));
  }, 250);
  const barEnd = (ok) => { progress.done = true; progress.v = 100; bar.classList.toggle("bad", !ok); bar.classList.add("done"); };
  const actions = el("div", { className: "stream-actions" });
  const quit = el("button", { className: "btn", textContent: "Cancel launch", type: "button" });
  const done = el("button", { className: "btn", textContent: "Close progress", type: "button", hidden: true, onclick: () => dialog.close() });
  const retry = el("button", { className: "btn btn-primary", textContent: "Try again", type: "button", hidden: true,
    onclick: () => { dialog.close(); launchStreamNow(sys, file, url, gameName, sysName, null, resume); } });
  const session = { cancelled: false, opened: false, closed: false, job: null, openUrl: "", streamToken: "" };
  const open = el("button", { className: "btn btn-primary", textContent: "Open game stream", type: "button", disabled: true, hidden: true });
  open.onclick = () => {
    if (!session.job || session.cancelled) return;
    const href = session.openUrl || `${API}/stream/open?job=${encodeURIComponent(session.job)}`;
    // In the app, window.open hands the URL to the phone's browser (and the
    // fallback below then loaded it a second time in the app, spending the
    // one-time link twice). Play in the full-screen in-app frame instead,
    // like party Watch and Rejoin; the modal dialog would sit above it.
    if (IN_APP) { session.opened = true; dialog.close(); openStreamFrame(href, { sys, job: session.job, streamToken: session.streamToken, title: gameName }); return; }
    // This is a real navigation during a user gesture, with no empty tab and
    // no expiring pre-issued ticket waiting in a background page.
    win = window.open(href, "_blank");
    session.opened = true;
    if (!win) location.href = href;
    else watchStreamWindow(sys, win, session.job, session.streamToken);
  };
  const stop = async () => {
    if (session.cancelled) return;
    session.cancelled = true; quit.disabled = true;
    try { win?.close(); } catch { /* already closed */ }
    phase.textContent = "Quitting game"; message.textContent = "Waiting for the emulator to stop…";
    try {
      // Wait for an in-flight launch request to return its job before cancelling.
      await session.request;
      if (!session.job) throw new Error("The launch was not confirmed. Refresh the console page before trying again.");
      await streamRequest("/stream/stop", { method: "POST", headers: { "content-type": "application/json", ...(session.streamToken ? { authorization: `Bearer ${session.streamToken}` } : {}) }, body: JSON.stringify({ sys, job: session.job }) });
      if (PARTY.streamAccess?.job === session.job) { PARTY.streamAccess = null; LS.set("stream-owner-access", null); partyRenderUI(); }
      if (LS.get(`stream-own-${sys}`, null)?.job === session.job) LS.set(`stream-own-${sys}`, null);
      for (let i = 0; i < 12; i++) {
        const state = await streamRequest(session.job ? `/stream/job?id=${encodeURIComponent(session.job)}` : `/stream/status?sys=${encodeURIComponent(sys)}`);
        if (state.stopped === true || state.phase === "stopped") { phase.textContent = "Emulator stopped"; message.textContent = "The game is no longer running on the host."; done.hidden = false; return; }
        if (state.phase === "replaced" || (state.phase === "failed" && !state.stopping)) throw new Error(state.message);
        await new Promise(r => setTimeout(r, 1000));
      }
      throw new Error("Stop has not been confirmed. Check the console status before starting another game.");
    } catch (e) {
      const failure = stopFailure(e.message);
      phase.textContent = failure.phase; message.textContent = failure.message; done.hidden = false;
      if (failure.retry) { session.cancelled = false; quit.disabled = false; quit.hidden = false; quit.textContent = "Try quitting again"; }
      else quit.hidden = true;
    }
  };
  quit.onclick = stop;
  dialog.addEventListener("cancel", e => { if (!session.opened) { e.preventDefault(); stop(); } });
  dialog.addEventListener("close", () => { session.closed = true; }, { once: true });
  actions.append(open, quit, el("button", { className: "btn", type: "button", textContent: "Controller setup", onclick: () => streamControllerSetup(sys) }), retry, done);
  dialog.append(phase, bar, message, el("p", { className: "hint", textContent: sys === "bigscreen" ? "Choose Open game stream when ready. Use Touch controls on a phone, Library to return from a game, and Exit to end the session." : sys === "pc" ? "Choose Open game stream when ready. A Steam game can take up to a minute to appear the first time. Use a controller or Touch controls, and Exit in the stream to close the game." : "When preparation finishes, choose Open game stream. First-time PS3 launches may take several minutes to prepare graphics. Keep this page open until you enter the stream." }), actions);
  const fail = e => {
    if (session.cancelled) return;
    try { win?.close(); } catch { /* already closed */ }
    phase.textContent = e.data?.busy ? "The PC is busy" : "Game did not start"; message.textContent = e.message || "The home server could not start the game.";
    barEnd(false);
    open.hidden = true;
    message.setAttribute("role", "alert"); quit.hidden = true; retry.hidden = false; done.hidden = false;
    // RV-38: the owner may start anyway, or unload the local AI model first.
    if (e.data?.busy && e.data.canForce) {
      const again = (extra) => { STREAM_LAUNCH_EXTRA = extra; dialog.close(); launchStreamNow(sys, file, url, gameName, sysName, null, resume); };
      if (e.data.ai?.length) actions.prepend(el("button", { className: "btn btn-primary", type: "button", textContent: "Unload the AI model and start", onclick: () => again({ unloadAi: true }) }));
      actions.prepend(el("button", { className: "btn", type: "button", textContent: "Start anyway", onclick: () => again({ force: true }) }));
    }
  };
  const launchExtra = STREAM_LAUNCH_EXTRA || {}; STREAM_LAUNCH_EXTRA = null;
  session.request = streamRequest("/stream/launch", { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
    body: JSON.stringify({ sys, file, party: PARTY.id, who: AUTH.user?.display || prefs().netplayName || "Someone", takeover: !!nowPlaying, async: true, resume, ...launchExtra }) });
  (async () => {
    const result = await session.request;
    if (!result.job) throw new Error("The launch service did not confirm a session. Refresh the page and try again.");
    session.job = result.job;
    noteStreamPlay(session.job, sys, file, gameName);
    session.openUrl = result.open || "";
    session.streamToken = result.streamToken || "";
    if (session.streamToken) LS.set(`stream-own-${sys}`, { job: session.job, token: session.streamToken });
    if (session.streamToken && PARTY.id) {
      PARTY.streamAccess = { party: PARTY.id, job: session.job, sys, token: session.streamToken };
      LS.set("stream-owner-access", PARTY.streamAccess);
      partyRenderUI();
    }
    if (session.cancelled) return;
    let running = false;
    for (let i = 0; i < 600 && !session.closed && !session.cancelled && !running; i++) {
      const state = await streamRequest(`/stream/job?id=${encodeURIComponent(session.job)}`);
      if (session.cancelled || session.closed) return;
      const labels = { checking: "Checking game files", stopping: "Closing previous game", starting: "Starting emulator", running: "Emulator running", failed: "Game did not start", stopped: "Emulator stopped" };
      phase.textContent = labels[state.phase] || "Starting game";
      message.textContent = state.message;
      setBand(state.phase);
      if (state.phase === "failed" || state.phase === "replaced") throw new Error(state.message);
      if (state.phase === "stopped") { open.hidden = true; quit.hidden = true; done.hidden = false; return; }
      if (state.phase === "running") {
        running = true; barEnd(true);
        open.hidden = false; open.disabled = false;
        if (!session.recorded && sys !== "bigscreen") { pushStreamRecent(sys, file, gameName); session.recorded = true; }
        quit.textContent = "Quit game"; done.hidden = false;
        if (!session.opened) message.textContent = "The emulator has started. Choose Open game stream to enter; the game may still be loading.";
      }
      await new Promise(r => setTimeout(r, 1000));
    }
    while (running && !session.closed && !session.cancelled && !session.opened) {
      await new Promise(r => setTimeout(r, 3000));
      if (session.cancelled || session.closed || session.opened) return;
      const state = await streamRequest(`/stream/job?id=${encodeURIComponent(session.job)}`);
      if (session.cancelled || session.closed || session.opened) return;
      if (state.phase === "failed" || state.phase === "replaced") throw new Error(state.message);
      if (state.phase === "stopped") { open.hidden = true; quit.hidden = true; done.hidden = false; return; }
    }
    if (!running && !session.opened && !session.cancelled && !session.closed) { await stop(); phase.textContent = "Launch timed out"; message.textContent = "The emulator did not become available. Try again after checking the host."; }
  })().catch(fail);
}
// The stream itself is another site (Selkies), so this page can't see the
// tab close unless it opened that tab. When the tab goes away, tell shadow
// to quit the emulator. Same-tab opens and the phone app stop it themselves.
function watchStreamWindow(sys, win, job, streamToken = "") {
  // Without an ID this tab cannot safely distinguish its game from a newer one.
  // Legacy Android clients still use the console-wide stop endpoint directly.
  if (!win || !job) return;
  const key = "__sswStreamWatch_" + sys;
  if (window[key]) clearInterval(window[key]);
  const stop = () => {
    clearInterval(window[key]);
    window[key] = 0;
    fetch(`${API}/stream/stop`, { method: "POST", headers: { "content-type": "application/json", ...(streamToken ? { authorization: `Bearer ${streamToken}` } : {}) },
      body: JSON.stringify({ sys, job }), keepalive: true }).catch(() => {});
  };
  // Some app browsers detach the WindowProxy during navigation. Only a
  // window positively observed across origins may later count as closed.
  // The server's idle watcher and explicit Quit remain the backstops.
  let connected = false;
  window[key] = setInterval(() => {
    if (win.closed) {
      if (connected) stop();
      else { clearInterval(window[key]); window[key] = 0; }
      return;
    }
    try { void win.location.href; } catch { connected = true; }
  }, 2000);
}
let _iptvCatalog = null;
function parseM3U(text) {
  const out = [];
  let cur = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF")) {
      const attr = (k) => { const m = line.match(new RegExp(k + '="([^"]*)"', "i")); return m ? m[1] : ""; };
      // The display name is everything after the LAST comma (per the EXTINF
      // spec: #EXTINF:duration [attrs],name) — splitting on every comma and
      // taking from the first one broke as soon as an attribute value itself
      // contained a comma, which http-user-agent strings always do ("KHTML,
      // like Gecko"): the name came out as a chunk of that user-agent string
      // instead of the actual channel name.
      const name = (line.slice(line.lastIndexOf(",") + 1) || attr("tvg-name") || "").trim();
      cur = { name: name || attr("tvg-name") || "Channel", logo: attr("tvg-logo") || null,
        group: attr("group-title") || "Other", id: attr("tvg-id") || null };
    } else if (!line.startsWith("#") && cur) {
      if (/^https?:\/\//i.test(line)) { cur.url = line; out.push(cur); }
      cur = null;
    }
  }
  return out;
}
async function iptvCatalog() {
  if (_iptvCatalog) return _iptvCatalog;
  let text = "";
  try {
    const cache = await caches.open("ssw-iptv");
    let res = await cache.match(IPTV_SRC);
    if (!res || !res.ok) {
      const fresh = await fetch(IPTV_SRC, { cache: "no-store" });
      if (fresh.ok) { cache.put(IPTV_SRC, fresh.clone()).catch(() => {}); res = fresh; }
    }
    if (res && res.ok) text = await res.text();
  } catch { /* caches/fetch unavailable */ }
  if (!text) { try { text = await fetch(IPTV_SRC).then((r) => r.text()); } catch { /* offline */ } }
  _iptvCatalog = parseM3U(text);
  return _iptvCatalog;
}

// Browser playback: HLS via hls.js when the native <video> can't handle m3u8.
let _hlsPromise = null;
function loadHls() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (!_hlsPromise) {
    _hlsPromise = new Promise((resolve, reject) => {
      const s = el("script", { src: "https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js" });
      s.onload = () => resolve(window.Hls);
      s.onerror = () => reject(new Error("hls.js unavailable"));
      document.head.append(s);
    });
  }
  return _hlsPromise;
}
function playStream(c) {
  document.getElementById("tv-player-overlay")?.remove();
  const video = el("video", { className: "tv-video", controls: true, autoplay: true, playsInline: true });
  const status = el("div", { className: "hint tv-status", textContent: `Tuning ${c.name}…` });
  const o = el("div", { id: "tv-player-overlay", className: "tv-player-overlay",
    onclick: (e) => { if (e.target === o) close(); } },
    el("div", { className: "tv-player-card" },
      el("div", { className: "tv-player-head" },
        el("div", {}, el("strong", { textContent: c.name }),
          c.group ? el("div", { className: "hint", textContent: c.group }) : null),
        el("button", { className: "cc-x", ariaLabel: "Close", textContent: "✕", onclick: () => close() })),
      video, status,
      el("div", { className: "tv-player-acts" },
        IN_APP && window.SSTV
          ? el("button", { className: "btn btn-ghost sm", textContent: "Play in VLC instead",
            onclick: () => { close(); window.SSTV.postMessage(JSON.stringify(c)); } })
          : el("button", { className: "btn btn-ghost sm", textContent: "Open stream in a new tab",
            onclick: () => window.open(c.url, "_blank", "noopener") }))));
  let hls = null, dead = false;
  const close = () => {
    dead = true;
    try { hls && hls.destroy(); } catch { /* */ }
    try { video.pause(); video.removeAttribute("src"); video.load(); } catch { /* */ }
    o.remove();
  };
  const fail = (msg) => { if (dead) return; status.textContent = msg; status.classList.add("bad"); };
  // Plain-http channels can't play on this https page, and many https ones
  // refuse cross-site playback; the home server relays those (catalog
  // channels only). https channels try direct first to spare home upload.
  const RELAY = SELF_HOSTED ? "/iptv/play?u=" : TS + "/iptv/play?u=";
  const isHls = /\.m3u8(\?|$)/i.test(c.url);
  let relayed = false;
  const attempt = (src) => {
    try { hls && hls.destroy(); } catch { /* */ } hls = null;
    // hls.js first: Chrome's newer native HLS rejected channels hls.js plays.
    if (isHls) {
      loadHls().then((Hls) => {
        if (dead) return;
        if (Hls && Hls.isSupported()) {
          hls = new Hls({ enableWorker: true, lowLatencyMode: false });
          hls.on(Hls.Events.ERROR, (_e, data) => { if (data && data.fatal) retry(`Stream error (${data.details || "network"}).`); });
          hls.loadSource(src); hls.attachMedia(video);
        } else { video.src = src; video.play?.().catch(() => {}); }
      }).catch(() => { if (!dead) { video.src = src; video.play?.().catch(() => {}); } });
    } else { video.src = src; video.play?.().catch(() => {}); }
  };
  const retry = (why) => {
    if (dead) return;
    if (!relayed) { relayed = true; status.textContent = `Tuning ${c.name} through RetroVerse…`; attempt(RELAY + encodeURIComponent(c.url)); return; }
    fail(`${why} This channel isn't responding right now — try another${IN_APP && window.SSTV ? ", or Play in VLC" : ""}.`);
  };
  video.onerror = () => retry("This channel didn't respond.");
  video.onplaying = () => { if (!dead) { status.textContent = "Playing"; status.classList.remove("bad"); } };
  if (/^http:/i.test(c.url) && location.protocol === "https:") { relayed = true; attempt(RELAY + encodeURIComponent(c.url)); }
  else attempt(c.url);
  uiRoot().append(o);
}

// Watch & listen (RV-13; replaces the Lounge). The Lounge chat moved to #/chat.
async function routeMedia() {
  const token = ++state.render;
  const liveAnchor = el("div"), newAnchor = el("div"), showsAnchor = el("div");
  document.title = "Watch & listen — RetroVerse";
  const card = (href, k, icon, title, sub) => el("a", { className: "lounge-card", href, dataset: { k } },
    el("div", { className: "lg-k", textContent: icon }),
    el("div", { className: "lg-t", textContent: title }),
    el("div", { className: "lg-s", textContent: sub }));
  view.replaceChildren(el("div", { className: "wrap", style: "padding-top:28px" },
    el("h1", { textContent: "Watch & listen" }),
    el("p", { className: "hint", style: "margin:0 0 18px", textContent: "Movies, music and live channels from the home server, all inside RetroVerse." }),
    el("div", { className: "lounge-grid" },
      card("#/movies", "movies", "🎬", "Movies", "The Jellyfin library — popcorn, couch, dim the scanlines."),
      card("#/music", "music", "🎧", "Music", "Albums on the home server. Plays in the background while you browse."),
      card("#/tv", "tv", "📺", "Live TV", "News and public channels.")),
    liveAnchor, newAnchor, showsAnchor));
  // RV-57: something to pick right here instead of three bare cards.
  if (!kidLib()) {
    movieShelf("Recently added movies", `${JF}Items?IncludeItemTypes=Movie&Recursive=true&SortBy=DateCreated&SortOrder=Descending&Limit=20&Fields=ProductionYear,OfficialRating`)
      .then((sh) => { if (token === state.render) { if (sh) newAnchor.replaceWith(sh); else newAnchor.remove(); } });
    movieShelf("TV shows", `${JF}Items?IncludeItemTypes=Series&Recursive=true&SortBy=Random&Limit=20&Fields=ProductionYear,OfficialRating,ChildCount`)
      .then((sh) => { if (token === state.render) { if (sh) showsAnchor.replaceWith(sh); else showsAnchor.remove(); } });
  }
  // Friends playing right now: Watch a stream, or ask them to share.
  fetch(`${API}/play/stats`, { cache: "no-store" }).then((r) => r.json()).then((ps) => {
    if (token !== state.render) return;
    const live = ((ps && ps.nowPlaying) || []).filter((x) => x.cid !== CID);
    liveAnchor.replaceWith(live.length ? livePeopleShelf(live, "Playing now")
      : el("p", { className: "hint", style: "margin-top:22px", textContent: "Nobody is playing right now. When friends play or stream, they show up here." }));
  }).catch(() => liveAnchor.remove());
}
async function routeChat() {
  ++state.render;
  document.title = "Chat — RetroVerse";
  view.replaceChildren(el("div", { className: "wrap", style: "padding-top:28px" },
    el("h1", { textContent: "Chat" }),
    el("p", { className: "hint", style: "margin:0 0 18px", textContent: "Everyone signed in to RetroVerse sees this." }),
    loungeChat()));
}
async function routeTv() {
  const token = ++state.render;
  document.title = "Live TV — RetroVerse";
  spinner();
  const [curated, catalog] = await Promise.all([
    curatedChannels().catch(() => []),
    iptvCatalog().catch(() => []),
  ]);
  if (token !== state.render) return;
  const groups = [...new Set(catalog.map((c) => c.group))].sort((a, b) => a.localeCompare(b));
  const search = el("input", { className: "chat-input tv-search", type: "search", placeholder: "Search channels…" });
  const groupSel = el("select", { className: "tv-group" },
    el("option", { value: "", textContent: `All groups (${groups.length})` }),
    ...groups.map((g) => el("option", { value: g, textContent: g })));
  const status = el("div", { className: "hint" });
  const list = el("div", { className: "tv-list" });
  const PAGE = 200;
  let query = "", group = "", shown = PAGE;
  const draw = () => {
    if (token !== state.render) return;
    const q = query.toLowerCase();
    const all = catalog
      .filter((c) => !group || c.group === group)
      .filter((c) => !q || c.name.toLowerCase().includes(q) || (c.group || "").toLowerCase().includes(q));
    const slice = all.slice(0, shown);
    const rows = slice.map((c) => el("button", { className: "tv-row", onclick: () => openTvChannel(c) },
      el("span", { className: "tv-row-logo" }, c.logo ? el("img", { src: c.logo, loading: "lazy", alt: "", referrerPolicy: "no-referrer",
        // playlist logos live on outside sites; a dead one shows the TV icon
        onerror: (e) => e.currentTarget.replaceWith(el("span", { textContent: "📺" })) }) : el("span", { textContent: "📺" })),
      el("span", { className: "tv-row-name", textContent: c.name }),
      el("span", { className: "tv-row-group", textContent: c.group })));
    list.replaceChildren(...rows);
    if (all.length > shown) list.append(el("button", { className: "btn btn-ghost",
      textContent: `Load more (${(all.length - shown).toLocaleString()} left)`,
      onclick: () => { shown += PAGE; draw(); } }));
    status.textContent = catalog.length
      ? `${all.length.toLocaleString()} channels${group ? ` · ${group}` : ""}`
      : "Couldn't load the IPTV catalog — check your connection.";
  };
  const favTop = el("div", { className: "tv-favs" });
  if (curated.length) {
    favTop.append(el("div", { className: "shelf-head" }, el("h2", { textContent: "Featured" })),
      el("div", { className: "tile-grid", style: "padding:0" }, ...curated.map(tvCard)));
  }
  view.replaceChildren(el("div", { className: "wrap" },
    el("section", { className: "shelf", style: "padding:22px 0 8px" },
      el("div", { className: "shelf-head" }, el("h1", { textContent: "Live TV" })),
      el("p", { className: "hint", textContent: "Thousands of free channels from iptv-org, playing right here in RetroVerse." }),
      favTop,
      el("div", { className: "tv-controls" }, search, groupSel),
      status, list,
      el("p", { style: "margin-top:16px" },
        IN_APP ? null : el("a", { className: "btn btn-ghost sm", href: "https://github.com/iptv-org/iptv", ...extTarget, textContent: "IPTV source ↗" })))));
  search.oninput = () => { query = search.value.trim(); shown = PAGE; draw(); };
  groupSel.onchange = () => { group = groupSel.value; shown = PAGE; draw(); };
  draw();
}

// Shared lounge chat. Polls GET /chat; POST /chat to send. The same widget is
// used by the Lounge page and the optional floating party-chat window.
function chatWidget() {
  const list = el("div", { className: "chat-log" });
  const input = el("input", { type: "text", placeholder: "Say something…", maxLength: 500, className: "chat-input" });
  const send = el("button", { className: "btn btn-primary sm", textContent: "Send" });
  const who = () => AUTH.user?.display || prefs().netplayName || "Guest";
  let after = 0, timer = 0, alive = true;
  const push = (m) => {
    const whoEl = m.uname
      ? el("a", { className: "chat-who chat-who-link", href: `#/u/${encodeURIComponent(m.uname)}`,
          title: `View ${m.who || m.uname}'s profile`, textContent: m.who || m.uname })
      : el("span", { className: "chat-who", textContent: m.who || "Guest" });
    // "started a voice party — join with code X" had no way to use the code.
    const code = /join with code ([0-9a-f]{4,32})\b/i.exec(m.text || "")?.[1];
    const joinBtn = code ? el("button", { className: "btn btn-primary sm", type: "button", textContent: "Join voice",
      style: "margin-left:8px", onclick: () => partyJoinByCode(code) }) : null;
    list.append(el("div", { className: "chat-msg" }, whoEl,
      el("span", { className: "chat-text", textContent: m.text }), ...(joinBtn ? [joinBtn] : [])));
    list.scrollTop = list.scrollHeight;
  };
  const poll = async () => {
    if (!alive) return;
    try {
      const d = await fetch(`${API}/chat?after=${after}`, { cache: "no-store" }).then((r) => r.json());
      for (const m of (d.msgs || [])) { after = Math.max(after, m.at); push(m); }
    } catch { /* offline */ }
    timer = setTimeout(poll, 2000);
  };
  const doSend = async () => {
    const text = input.value.trim(); if (!text) return;
    input.value = "";
    try {
      await fetch(`${API}/chat`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
        body: JSON.stringify({ text, who: who() }) });
    } catch { /* */ }
    poll();
  };
  send.onclick = doSend;
  input.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); doSend(); } };
  const box = el("div", { className: "chat-box" }, list, el("div", { className: "chat-row" }, input, send));
  const obs = new MutationObserver(() => { if (!box.isConnected) { alive = false; clearTimeout(timer); obs.disconnect(); } });
  obs.observe(document.body, { childList: true, subtree: true });
  poll();
  return box;
}
const loungeChat = () => chatWidget();

let partyChatPanel = null;
function closePartyChat() {
  partyChatPanel?.remove(); partyChatPanel = null;
  _partyCallBox = null;
  const fab = $("#party-chat-fab");
  if (fab) fab.setAttribute("aria-expanded", "false");
}
function setChatFabPosition(pos) {
  const fab = $("#party-chat-fab");
  if (!fab) return;
  if (!pos) {
    LS.set("chatFabPosition", null);
    fab.style.removeProperty("left"); fab.style.removeProperty("top");
    fab.style.removeProperty("right"); fab.style.removeProperty("bottom");
    return;
  }
  const x = Math.max(8, Math.min(window.innerWidth - fab.offsetWidth - 8, pos.x));
  const y = Math.max(8, Math.min(window.innerHeight - fab.offsetHeight - 8, pos.y));
  fab.style.left = `${x}px`; fab.style.top = `${y}px`;
  fab.style.right = "auto"; fab.style.bottom = "auto";
  LS.set("chatFabPosition", { x, y });
}
function initChatFab() {
  const fab = $("#party-chat-fab");
  if (!fab || fab.dataset.dragReady) return;
  fab.dataset.dragReady = "1";
  const saved = LS.get("chatFabPosition", null);
  if (saved) setChatFabPosition(saved);
  let drag = null, moved = false, dropZone = null;
  fab.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const r = fab.getBoundingClientRect();
    drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, sx: e.clientX, sy: e.clientY };
    moved = false; fab.setPointerCapture?.(e.pointerId);
  });
  fab.addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (Math.abs(e.clientX - drag.sx) > 3 || Math.abs(e.clientY - drag.sy) > 3) moved = true;
    setChatFabPosition({ x: e.clientX - drag.dx, y: e.clientY - drag.dy });
    dropZone?.classList.toggle("hot", e.clientY > window.innerHeight - 110);
  });
  fab.addEventListener("pointerup", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (moved && e.clientY > window.innerHeight - 110) {
      setChatFabPosition(null);
      fab.hidden = true;
      toast("Chat button hidden — reload the page to restore it");
    }
    if (dropZone) { dropZone.remove(); dropZone = null; }
    drag = null;
  });
  fab.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopImmediatePropagation(); moved = false; } }, true);
  fab.addEventListener("pointerdown", () => {
    dropZone = el("div", { className: "chat-drop-zone", textContent: "×  Drop here to hide chat" });
    document.body.append(dropZone);
  });
}
// ---- party calls (multi-peer voice; server room outlives the page) --------
// A party room lives on arcade-server so an Android foreground service can keep
// a call alive with the app closed. The web side is a small mesh: each member
// peers with every other member. The lower CID is always the offerer so both
// sides agree who negotiates without glare.
const PARTY = { id: null, name: "", owner: null, members: [], turns: [], stream: null, seats: [], pcs: new Map(),
  local: null, micTrack: null, alive: false, pollT: 0, pingT: 0, after: 0, muted: false, watcher: false, streamAccess: null };
let _partyCallBox = null;
const partyWho = () => AUTH.user?.display || prefs().netplayName || "Guest";
const PARTY_SESS = Math.random().toString(36).slice(2, 12);   // this page load
async function partyPost(path, body, extraHeaders = {}) {
  if (path === "/party" && body && typeof body === "object") body = { ...body, sess: PARTY_SESS };
  const r = await fetch(`${API}${path}`, { method: "POST",
    headers: { "content-type": "application/json", ...authHdr(), ...extraHeaders }, body: JSON.stringify(body) });
  if (!r.ok) { let e = {}; try { e = await r.json(); } catch { /* */ } throw new Error(e.error || `HTTP ${r.status}`); }
  return r.json();
}
// Browser tabs only: the Android app keeps its call in a background engine
// and restores it itself (__sswRejoinParty), so it must not leave on unload.
const PARTY_TAB = !IN_APP && !new URLSearchParams(location.search).get("partyEngine");
function partyRemember() {
  if (!PARTY_TAB) return;
  try {
    if (PARTY.id) sessionStorage.setItem("ssw:party", JSON.stringify({ id: PARTY.id, call: !!(PARTY.local || PARTY.watcher), watcher: !!PARTY.watcher }));
    else sessionStorage.removeItem("ssw:party");
  } catch { /* */ }
}
// Closing or reloading a tab used to leave a ghost member for ~3 minutes
// (everyone kept dialling them). Say goodbye now; a reload rejoins below.
window.addEventListener("pagehide", () => {
  if (!PARTY_TAB || !PARTY.id) return;
  try { navigator.sendBeacon?.(`${API}/party/leave`, JSON.stringify({ id: PARTY.id, cid: CID })); } catch { /* */ }
});
let _partyRestored = false;
function partyRestoreAfterReload() {
  if (_partyRestored || !PARTY_TAB || PARTY.id) return;
  _partyRestored = true;
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem("ssw:party") || "null"); } catch { /* */ }
  if (!saved?.id || !/^[0-9a-f]{4,32}$/i.test(saved.id)) return;
  window.__partyRestore = "joining";
  partyJoin(saved.id).then(() => saved.call ? partyJoinCall(!!saved.watcher) : null)
    .then(() => { window.__partyRestore = "ok"; })
    .catch((e) => { window.__partyRestore = "failed: " + (e?.message || e); npLog(`party restore failed: ${e?.message || e}`);
      try { sessionStorage.removeItem("ssw:party"); } catch { /* */ } });
}
function partyAdopt(d) {
  PARTY.id = d.id; PARTY.name = d.name || PARTY.name; PARTY.owner = d.owner || PARTY.owner;
  PARTY.members = d.members || [];
  PARTY.turns = d.turns || [];
  if ("stream" in d) partyStreamUpdate(d);
  if (!PARTY.alive) { PARTY.alive = true; partyPollLoop(); partyStartPing(); }
  partyRemember();
  partyRenderUI();
}
async function partyCreateStart(name) {
  const d = await partyPost("/party", { cid: CID, who: partyWho(), name: name || `${partyWho()}'s party` });
  PARTY.after = 0;
  partyAdopt(d);
  await partyJoinCall(false).catch(() => {});
  try { await fetch(`${API}/chat`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
    body: JSON.stringify({ text: `🎙 started a voice party — join with code ${d.id}`, who: "RetroVerse" }) }); } catch { /* */ }
  toast(`Party ${d.id} started`);
  return d.id;
}
// Join a friend's party from a code or a ?party=<code> link.
async function partyJoinByCode(code, watcher = false) {
  if (!/^[0-9a-f]{4,32}$/i.test(String(code || ""))) { toast("That party code isn't valid"); return; }
  if (PARTY.id === code) { toast("You're already in that party"); return; }
  if (PARTY.id) { try { await partyLeave(); } catch { /* */ } }
  try { await partyJoin(code); await partyJoinCall(!!watcher); }
  catch (e) { toast(/no party/.test(String(e?.message)) ? "That party has ended" : `Couldn't join the party: ${e?.message || "server unavailable"}`); }
}
async function partyJoin(id) {
  const d = await partyPost("/party", { cid: CID, who: partyWho(), id });
  PARTY.after = 0;
  partyAdopt(d);
  toast("Joined the party");
}
// Seat state from any party response. The panel only exists while the party
// chat is open, so requests and seat changes also pop a notice (and the
// owner's request notice opens the panel when tapped).
function partyStreamUpdate(d) {
  const prevSeat = (PARTY.seats || []).find((x) => x.cid === CID)?.slot || null;
  PARTY.stream = d.stream || null; PARTY.seats = d.seats || [];
  const seat = PARTY.seats.find((x) => x.cid === CID)?.slot || null;
  const st = PARTY.stream, access = partyStreamAccess();
  const isOwner = !!st && !!access && access.job === st.job;
  PARTY._seenTurns ||= new Set();
  if (isOwner) {
    for (const turn of PARTY.turns || []) {
      if (PARTY._seenTurns.has(turn.id)) continue;
      PARTY._seenTurns.add(turn.id);
      partyNotice(`🙋 ${turn.who || "A friend"} wants to play — tap to answer`);
    }
  }
  if (st && seat && seat !== prevSeat) partyNotice(`🎮 You're Player ${seat} — tap to open the game`);
  else if (st && prevSeat && !seat) toast("The host took your seat back — you can still watch");
  if (partyChatPanel?.isConnected) partyRenderUI();
}
function partyNotice(text) {
  toast(text, 9000);
  const t = document.getElementById("toast");
  if (!t) return;
  t.style.cursor = "pointer"; t.style.pointerEvents = "auto";
  t.onclick = () => { t.onclick = null; if (!partyChatPanel?.isConnected) openPartyChat(); };
}
function partyStreamAccess() {
  if (PARTY.streamAccess?.party === PARTY.id && PARTY.streamAccess.token) return PARTY.streamAccess;
  const saved = LS.get("stream-owner-access", null);
  if (saved?.party === PARTY.id && saved.token) PARTY.streamAccess = saved;
  return PARTY.streamAccess?.party === PARTY.id ? PARTY.streamAccess : null;
}
async function partyTurnAction(action, targetCid = "") {
  if (!PARTY.id) return;
  const ownerAction = ["accept", "decline", "takeback"].includes(action);
  const access = ownerAction ? partyStreamAccess() : null;
  if (ownerAction && !access) throw new Error("Only the person who started the game can do that.");
  const d = await partyPost("/party/turn", { id: PARTY.id, cid: CID, who: partyWho(), action, targetCid },
    access ? { authorization: `Bearer ${access.token}` } : {});
  PARTY.turns = d.turns || [];
  if ("stream" in d) partyStreamUpdate(d);
  partyRenderUI();
  if (action === "request") toast("Asked to play — you'll get your own controller seat if they say yes");
  else if (action === "cancel") toast("Request cancelled");
  else if (action === "takeback") toast("Seat taken back — they can still watch");
  else toast(action === "accept" ? `They're in as Player ${d.slot || "2"}` : "Request declined");
}
async function partyJoinCall(watcher) {
  if (!PARTY.id) { await partyCreateStart(); return; }
  if (!watcher && PARTY.turns.some((turn) => turn.cid === CID)) {
    try {
      const d = await partyPost("/party/turn", { id: PARTY.id, cid: CID, action: "cancel" });
      PARTY.turns = d.turns || [];
      if ("stream" in d) partyStreamUpdate(d);
    } catch { /* expiry still removes the request */ }
  }
  PARTY.watcher = !!watcher;
  if (!watcher) {
    try { PARTY.local = await npGetMic(); PARTY.micTrack = PARTY.local.getAudioTracks()[0] || null; }
    catch { toast("Mic unavailable — joining as a listener"); PARTY.watcher = true; }
  }
  if (PARTY.micTrack) PARTY.micTrack.enabled = !PARTY.muted;
  // partyJoin() starts polling before the mic prompt resolves, so a peer's
  // offer is often answered first on a listen-only connection. Put the mic on
  // those connections and renegotiate (seen on a real phone: the call was up
  // but the PC received 0 bytes of the phone's voice).
  if (PARTY.micTrack && !PARTY.watcher) for (const [cid, pc] of PARTY.pcs) partyAttachMic(cid, pc);
  if (!PARTY.watcher) {
    // Honour the mic mode: PTT starts muted only if there is a way to talk.
    const pttReady = PAD_BINDS.ptt >= 0 || !!PAD_BINDS.pttKey;
    voiceSetMuted((prefs().micMode || "open") === "ptt" && pttReady);
  }
  npUpdatePtt();
  try { const d = await partyPost("/party", { id: PARTY.id, cid: CID, who: partyWho(),
    muted: PARTY.muted, watcher: PARTY.watcher }); partyAdopt(d); } catch { /* */ }
  partyNotifyApp(true, PARTY.muted);
  partyRemember();
  toast(PARTY.watcher ? "Joined as a listener" : "Voice party joined");
}
async function partyLeaveCall() {
  for (const [, pc] of PARTY.pcs) { try { pc.close(); } catch { /* */ } }
  PARTY.pcs.clear();
  document.querySelectorAll(".party-audio").forEach((a) => a.remove());
  try { PARTY.local?.getTracks().forEach((t) => t.stop()); } catch { /* */ }
  try { NP._micProc?.stop(); } catch { /* */ }
  try { NP._micRaw?.getTracks().forEach((t) => t.stop()); } catch { /* */ }
  NP._micRaw = null; NP._micProc = null;
  PARTY.local = null; PARTY.micTrack = null; PARTY.watcher = false;
  partyNotifyApp(false, false);
  npUpdatePtt();
  partyRemember();
  partyRenderUI();
}
// Listener -> talker: rebuild the peers with a mic track.
async function partyUpgradeToTalk() {
  await partyLeaveCall();
  await partyJoinCall(false);
  partyRenderUI();
}
async function partyLeave() {
  await partyLeaveCall();
  if (PARTY.id) { try { await partyPost("/party/leave", { id: PARTY.id, cid: CID }); } catch { /* */ } }
  PARTY.alive = false; clearTimeout(PARTY.pollT); clearInterval(PARTY.pingT);
  PARTY.id = null; PARTY.members = []; PARTY.owner = null; PARTY.stream = null; PARTY.seats = []; PARTY.turns = []; PARTY.after = 0;
  partyRemember();
  toast("Left the party");
  partyRenderUI();
}
function partyToggleMute() { voiceSetMuted(!PARTY.muted); }
// Tell the Android wrapper to keep the call alive in the background and show
// its floating bubble. No-op in a plain browser.
function partyNotifyApp(active, muted) {
  try {
    // The background call engine has no Flutter bridge. It reports mute and
    // leave straight to the foreground service that owns this page.
    if (window.AndroidParty) {
      if (!active) window.AndroidParty.leave();
      else window.AndroidParty.muted(!!muted);
      return;
    }
    // Listeners don't transmit, so don't ask Android for a microphone-type
    // foreground service (which would be rejected when the mic isn't in use).
    const onCall = !!active && !PARTY.watcher;
    window.SSNotify?.postMessage(JSON.stringify({ party: onCall, muted: !!muted,
      cid: CID, origin: location.origin, notifyKey: notifySecret(),
      partyId: PARTY.id || null, watcher: !!PARTY.watcher }));
  } catch { /* */ }
}
window.__sswRejoinParty = (id, watcher) => {
  if (!id || PARTY.id === id) return;
  partyJoin(id).then(() => partyJoinCall(!!watcher)).catch(() => {});
};
window.__sswPartyAction = (action) => {
  if (action === "mute") { PARTY.muted = true; if (PARTY.micTrack) PARTY.micTrack.enabled = false; partyRenderUI(); }
  else if (action === "unmute") { PARTY.muted = false; if (PARTY.micTrack) PARTY.micTrack.enabled = true; partyRenderUI(); }
  else if (action === "leave") partyLeave().catch(() => {});
};
function partyStartPing() {
  clearInterval(PARTY.pingT);
  PARTY.pingT = setInterval(() => {
    if (!PARTY.alive || !PARTY.id) return;
    fetch(`${API}/party/ping`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
      body: JSON.stringify({ id: PARTY.id, cid: CID, muted: PARTY.muted }) })
      .then((r) => r.ok ? r.json() : null)
      .then((d) => {
        if (!d || !PARTY.alive) return;
        PARTY.members = d.members || PARTY.members;
        PARTY.turns = d.turns || [];
        if ("stream" in d) partyStreamUpdate(d);
        partyRenderUI();
        const mine = (d.members || []).some((m) => m.cid === CID);
        if (!mine && PARTY.id) {
          partyPost("/party", { id: PARTY.id, cid: CID, who: partyWho(), muted: PARTY.muted, watcher: PARTY.watcher })
            .then(partyAdopt).catch(() => {});
        }
      }).catch(() => {});
  }, 10000);
}
async function partyResume() {
  if (!PARTY.alive || !PARTY.id) return;
  try {
    const d = await partyPost("/party", { id: PARTY.id, cid: CID, who: partyWho(), muted: PARTY.muted, watcher: PARTY.watcher });
    partyAdopt(d);
  } catch (e) {
    if (String(e?.message || "").includes("no party")) {
      for (const [, pc] of PARTY.pcs) { try { pc.close(); } catch { /* */ } }
      PARTY.pcs.clear();
      PARTY.alive = false; clearTimeout(PARTY.pollT); clearInterval(PARTY.pingT);
      PARTY.id = null; PARTY.members = []; PARTY.owner = null; PARTY.stream = null; PARTY.seats = []; PARTY.turns = [];
      partyRemember();
      partyNotifyApp(false, false);
      partyRenderUI();
      return;
    }
  }
  for (const [cid, pc] of [...PARTY.pcs]) {
    if (pc.connectionState === "failed" || pc.connectionState === "closed" || pc.connectionState === "disconnected" || pc.iceConnectionState === "failed") {
      try { pc.close(); } catch { /* */ }
      PARTY.pcs.delete(cid);
      document.getElementById("party-audio-" + cid)?.remove();
    }
  }
  partyReconcile();
}
function partySendSig(to, payload) {
  if (!PARTY.id) return;
  fetch(`${API}/party/sig`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
    body: JSON.stringify({ id: PARTY.id, from: CID, to, payload: { ...payload, sess: PARTY_SESS } }) }).catch(() => {});
}
function partyPeerDead(pc) {
  return !pc || pc.connectionState === "failed" || pc.connectionState === "closed" || pc.iceConnectionState === "failed";
}
// A brief disconnect should recover on its own. One that stays down, or a
// link that never leaves "connecting", gets replaced on the next poll.
function partyPeerStale(pc, now = Date.now()) {
  if (partyPeerDead(pc)) return true;
  const down = pc.connectionState === "disconnected" || pc.iceConnectionState === "disconnected";
  const stuck = pc.connectionState === "connecting" || pc.iceConnectionState === "checking";
  // Never negotiated: made for a stray message and never offered/answered.
  // It used to sit in "new" forever and block a real offer (RV-39: a
  // reloaded tab never got back on the call, ~1 run in 5).
  const unused = pc.connectionState === "new" && !pc.localDescription && !pc.remoteDescription;
  if (!down && !stuck && !unused) { pc._downSince = 0; return false; }
  if (!pc._downSince) pc._downSince = now;
  return now - pc._downSince >= (down ? 4000 : unused ? 5000 : 20000);
}
function partyPeerFor(cid) {
  let pc = PARTY.pcs.get(cid);
  if (pc && partyPeerDead(pc)) {
    try { pc.close(); } catch { /* */ }
    PARTY.pcs.delete(cid);
    pc = null;
  }
  if (pc) return pc;
  pc = new RTCPeerConnection({ iceServers: iceServers() });
  pc._pendingIce = [];
  pc._sess = PARTY.members.find((m) => m.cid === cid)?.sess || "";
  pc.onicecandidate = (e) => { if (e.candidate) partySendSig(cid, { ice: e.candidate.toJSON?.() || e.candidate }); };
  pc.ontrack = (e) => {
    let a = document.getElementById("party-audio-" + cid);
    if (!a) { a = el("audio", { id: "party-audio-" + cid, className: "party-audio", autoplay: true, playsInline: true, style: "display:none" }); document.body.append(a); }
    a.srcObject = e.streams[0] || new MediaStream([e.track]);
    // Some browsers (Facebook/Messenger's in-app browser, seen on a real
    // phone) keep sound off until the page is tapped and still report the
    // element as playing, so play() never rejects. Ask for a tap whenever
    // the page has not been touched yet, and when play() does reject.
    const p = a.play?.();
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) partySoundUnlock();
    p?.catch?.(() => partySoundUnlock());
  };
  if (PARTY.micTrack && !PARTY.watcher) pc.addTrack(PARTY.micTrack, new MediaStream([PARTY.micTrack]));
  else pc.addTransceiver("audio", { direction: "recvonly" });
  PARTY.pcs.set(cid, pc);
  return pc;
}
function partySoundUnlock() {
  if (document.getElementById("party-sound-unlock")) return;
  const pill = el("button", { id: "party-sound-unlock", type: "button", textContent: "🔊 Tap to turn on party sound",
    style: "position:fixed;left:50%;bottom:88px;transform:translateX(-50%);z-index:9998;padding:12px 18px;border-radius:999px;border:0;font:inherit;font-weight:600;background:var(--copper,#c8794a);color:#fff;box-shadow:0 6px 24px rgba(0,0,0,.45)" });
  const unlock = () => {
    document.querySelectorAll(".party-audio").forEach((x) => x.play?.().catch(() => {}));
    try { _micCtx?.resume?.(); } catch { /* */ }
    pill.remove();
    document.removeEventListener("pointerdown", unlock, true);
  };
  document.addEventListener("pointerdown", unlock, true);
  pill.onclick = unlock;
  uiRoot().append(pill);
}
async function partyFlushIce(pc) {
  if (!pc?.remoteDescription || !pc._pendingIce?.length) return;
  const pending = pc._pendingIce.splice(0);
  for (const ice of pending) { try { await pc.addIceCandidate(ice); } catch { /* */ } }
}
async function partyAttachMic(cid, pc, tries = 0) {
  const track = PARTY.micTrack;
  if (!track || PARTY.pcs.get(cid) !== pc || pc.connectionState === "closed") return;
  if (pc.getSenders().some((s) => s.track === track)) return;
  if (pc.signalingState !== "stable") {
    if (tries < 10) setTimeout(() => partyAttachMic(cid, pc, tries + 1), 500);
    return;
  }
  try {
    // Prefer the transceiver the remote offer is using (it has a mid); the
    // listen-only one made before the offer is unused and would add a
    // second audio line.
    const free = pc.getTransceivers().filter((t) => !t.stopped && t.receiver.track?.kind === "audio" && !t.sender.track);
    const tr = free.find((t) => t.mid !== null) || free[0];
    if (tr) { tr.direction = "sendrecv"; await tr.sender.replaceTrack(track); }
    else pc.addTrack(track, new MediaStream([track]));
    const o = await pc.createOffer(); await pc.setLocalDescription(o);
    pc._offerGen = (pc._offerGen || 0) + 1;
    partySendSig(cid, { sdp: pc.localDescription, gen: pc._offerGen });
  } catch (e) { npLog(`party mic attach failed: ${e?.message || e}`); }
}
async function partyOffer(cid) {
  const pc = partyPeerFor(cid);
  if (pc.signalingState !== "stable") return;
  const o = await pc.createOffer(); await pc.setLocalDescription(o);
  pc._offerGen = (pc._offerGen || 0) + 1;
  partySendSig(cid, { sdp: pc.localDescription, gen: pc._offerGen });
}
async function partyHandleSig(m) {
  if (!m?.from || m.from === CID) return;
  const p = m.payload || {};
  // ICE or an answer for a link we don't have is left over from before a
  // reload or a replaced link: drop it rather than make an empty connection.
  if (!p.sdp?.type?.startsWith("offer") && !PARTY.pcs.has(m.from)) return;
  // An offer from a newer session of that member (they reloaded): start over
  // on a fresh link instead of renegotiating the dead one.
  const old = PARTY.pcs.get(m.from);
  if (p.sdp?.type === "offer" && p.sess && old?._sess && old._sess !== p.sess) {
    try { old.close(); } catch { /* */ }
    PARTY.pcs.delete(m.from);
  }
  const pc = partyPeerFor(m.from);
  if (p.sess) pc._sess = p.sess;
  if (p.sdp) {
    if (p.sdp.type === "offer") {
      // Both sides can offer at once. Rollback instead of answering with no
      // remote description, which used to throw and consume the offer for good.
      // If the old connection rejects the new offer, answer once on a fresh one.
      let target = pc;
      for (let attempt = 0; attempt < 2; attempt++) {
        if (target.signalingState === "have-local-offer") {
          try { await target.setLocalDescription({ type: "rollback" }); } catch { /* */ }
        }
        try {
          await target.setRemoteDescription(p.sdp);
          await partyFlushIce(target);
          const ans = await target.createAnswer(); await target.setLocalDescription(ans);
          partySendSig(m.from, { sdp: target.localDescription, gen: p.gen || undefined });
          return;
        } catch {
          try { target.close(); } catch { /* */ }
          PARTY.pcs.delete(m.from);
          if (attempt === 1) return;
          target = partyPeerFor(m.from);
          if (p.sess) target._sess = p.sess;
        }
      }
    } else if (p.sdp.type === "answer" && p.gen && pc._offerGen && p.gen !== pc._offerGen) {
      return;
    } else if (p.sdp.type === "answer" && pc.signalingState === "have-local-offer") {
      try { await pc.setRemoteDescription(p.sdp); } catch { /* */ }
      await partyFlushIce(pc);
    }
    return;
  }
  if (p.ice) {
    if (!pc.remoteDescription) { (pc._pendingIce ||= []).push(p.ice); return; }
    try { await pc.addIceCandidate(p.ice); } catch { /* */ }
  }
}
function partyReconcile() {
  const ids = new Set(PARTY.members.map((m) => m.cid));
  const sessOf = new Map(PARTY.members.map((m) => [m.cid, m.sess || ""]));
  for (const [cid, pc] of [...PARTY.pcs]) {
    const s = sessOf.get(cid);
    // a member who reloaded comes back as a new session: their old link is dead
    const reborn = s && pc._sess && s !== pc._sess;
    if (!ids.has(cid) || reborn || partyPeerStale(pc)) {
      try { pc.close(); } catch { /* */ }
      PARTY.pcs.delete(cid);
      document.getElementById("party-audio-" + cid)?.remove();
    }
  }
  if (!PARTY.local && !PARTY.watcher) return;   // not on the call yet
  for (const m of PARTY.members) {
    if (m.cid === CID || CID >= m.cid) continue;
    const pc = PARTY.pcs.get(m.cid);
    // offer when there is no link, or the link was never negotiated
    if (!pc || (pc.signalingState === "stable" && !pc.localDescription && !pc.remoteDescription)) partyOffer(m.cid).catch(() => {});
  }
}
async function partyPollLoop() {
  if (!PARTY.alive || !PARTY.id) return;
  try {
    const d = await fetch(`${API}/party/sig?id=${encodeURIComponent(PARTY.id)}&cid=${encodeURIComponent(CID)}&after=${PARTY.after}`,
      { cache: "no-store" }).then((r) => r.ok ? r.json() : null);
    if (d) {
      if (Number.isFinite(d.after)) PARTY.after = d.after;
      PARTY.members = d.members || [];
      PARTY.turns = d.turns || [];
      if ("stream" in d) partyStreamUpdate(d);
      PARTY.owner = d.owner || PARTY.owner; PARTY.name = d.name || PARTY.name;
      for (const m of (d.msgs || [])) await partyHandleSig(m);
      partyReconcile();
      partyRenderUI();
    }
  } catch { /* offline */ }
  PARTY.pollT = setTimeout(partyPollLoop, 800);
}
function partyRenderUI() { if (_partyCallBox) renderPartyCall(_partyCallBox); }
function renderPartyCall(box) {
  const inCall = !!PARTY.id && PARTY.members.some((m) => m.cid === CID);
  const kids = [el("div", { className: "party-call-head" }, el("strong", { textContent: "Voice party" }))];
  if (!PARTY.id) {
    kids.push(el("button", { className: "btn btn-primary sm", textContent: "Start a voice party",
      onclick: () => partyCreateStart().catch((e) => toast(`Couldn't start: ${e.message}`)) }));
    // Join by typing a code (there used to be no way to; the code shown in a
    // party is read-only).
    const code = el("input", { type: "text", placeholder: "Party code", maxLength: 32, autocomplete: "off", spellcheck: false,
      inputMode: "text", ariaLabel: "Party code", style: "flex:1;min-width:0;padding:8px;border-radius:8px;border:1px solid var(--line,#444);background:transparent;color:inherit;font:inherit" });
    const go = () => partyJoinByCode(code.value.trim().toLowerCase());
    code.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    kids.push(el("div", { style: "display:flex;gap:6px;align-items:center;margin-top:6px" }, code,
      el("button", { className: "btn btn-ghost sm", type: "button", textContent: "Join", onclick: go })));
    kids.push(el("p", { className: "hint", textContent: "Calls stay up while this page is open (and on Android, when the app is closed). Join from an invite or a code." }));
  } else {
    kids.push(el("div", { className: "party-call-code" },
      el("span", { className: "hint", textContent: "Party code" }),
      el("code", { textContent: PARTY.id }),
      el("button", { className: "btn btn-ghost sm", textContent: "Copy",
        onclick: () => { navigator.clipboard?.writeText(PARTY.id).catch(() => {}); toast("Party code copied"); } })));
    kids.push(el("div", { className: "party-call-members" },
      ...PARTY.members.map((m) => el("div", { className: "party-member" },
        el("span", { className: "live-dot" }),
        el("strong", { textContent: (m.who || "Someone") + (m.cid === CID ? " (you)" : "") }),
        m.watcher ? el("span", { className: "hint", textContent: "listening" }) : el("span", { className: "hint", textContent: m.muted ? "🔇" : "🎙" })))));
    // Streamed console seats: whoever started the game is Player 1; each
    // friend they let in gets their own controller seat (2-4).
    const st = PARTY.stream;
    if (st) {
      const access = partyStreamAccess();
      const isOwner = !!access && access.job === st.job;
      const seats = PARTY.seats || [];
      const mySeat = seats.find((x) => x.cid === CID);
      const myTurn = PARTY.turns.find((turn) => turn.cid === CID);
      kids.push(el("p", { className: "hint", textContent: `🎮 ${st.name || "A game"} is streaming · Player 1: ${isOwner ? "you" : (st.ownerWho || "host")}` }));
      for (const seat of seats) {
        const row = el("div", { className: "party-member hint" }, el("span", { textContent: `Player ${seat.slot}: ${seat.cid === CID ? "you" : seat.who}` }));
        if (isOwner) row.append(el("button", { className: "btn btn-ghost sm", type: "button", textContent: "Take back",
          title: "They go back to watching and the seat is freed",
          onclick: () => partyTurnAction("takeback", seat.cid).catch((e) => toast(`Couldn't take the seat back: ${e.message}`)) }));
        kids.push(row);
      }
      if (isOwner) {
        for (const turn of PARTY.turns) {
          const request = el("div", { className: "party-member hint" }, el("span", { textContent: `${turn.who || "A friend"} wants to play` }));
          request.append(el("button", { className: "btn btn-primary sm", type: "button", textContent: "Let them play",
            onclick: () => partyTurnAction("accept", turn.cid).catch((e) => toast(`Couldn't add them: ${e.message}`)) }));
          request.append(el("button", { className: "btn btn-ghost sm", type: "button", textContent: "Not now",
            onclick: () => partyTurnAction("decline", turn.cid).catch((e) => toast(`Couldn't decline: ${e.message}`)) }));
          kids.push(request);
        }
      } else if (st.ownerCid !== CID) {
        if (mySeat) {
          kids.push(el("button", { className: "btn btn-primary sm", type: "button", textContent: `🎮 Play as Player ${mySeat.slot}`,
            title: "Opens the stream with your controller seat (use your own controller)",
            onclick: () => openStreamTicket(st.sys) }));
        } else {
          kids.push(el("button", { className: "btn btn-ghost sm", type: "button", textContent: "👀 Watch",
            onclick: () => openStreamTicket(st.sys) }));
          kids.push(el("button", { className: "btn btn-primary sm", type: "button", textContent: myTurn ? "Cancel request" : "🙋 Ask to play",
            title: "The host decides; you'd get your own controller seat",
            onclick: () => partyTurnAction(myTurn ? "cancel" : "request").catch((e) => toast(`Couldn't ask: ${e.message}`)) }));
          if (myTurn) kids.push(el("p", { className: "hint", textContent: "Waiting for the host to let you in." }));
        }
      }
    }
    if (!inCall) {
      kids.push(el("button", { className: "btn btn-primary sm", textContent: "Join voice",
        onclick: () => partyJoinCall(false).catch((e) => toast(`Couldn't join: ${e.message}`)) }));
      kids.push(el("button", { className: "btn btn-ghost sm", textContent: "Join as listener",
        onclick: () => partyJoinCall(true).catch(() => {}) }));
    } else if (PARTY.watcher) {
      kids.push(el("button", { className: "btn btn-ghost sm", textContent: "🎙 Use microphone",
        title: "Leave the listener mode and start talking",
        onclick: () => partyUpgradeToTalk().catch(() => {}) }));
    } else if (prefs().micMode === "ptt") {
      const talk = el("button", { className: "btn btn-ghost sm", textContent: "🎙 Hold to talk",
        title: "Press and hold to talk (or assign a controller button in Input settings)" });
      talk.onpointerdown = (e) => { e.preventDefault(); voiceSetMuted(false); };
      talk.onpointerup = talk.onpointerleave = () => voiceSetMuted(true);
      kids.push(talk);
    } else {
      kids.push(el("button", { className: "btn " + (PARTY.muted ? "btn-primary" : "btn-ghost") + " sm",
        textContent: PARTY.muted ? "🔇 Unmute" : "🎙 Mute", onclick: () => partyToggleMute() }));
    }
    kids.push(el("button", { className: "btn btn-ghost sm", textContent: "🎚 Sound settings",
      onclick: () => soundPanel() }));
    kids.push(el("button", { className: "btn btn-ghost sm", style: "color:var(--pink,#ff5fa2)", textContent: "Leave party",
      onclick: () => partyLeave().catch(() => {}) }));
  }
  box.replaceChildren(...kids);
}
function openPartyChat() {
  if (partyChatPanel?.isConnected) { closePartyChat(); return; }
  const close = el("button", { type: "button", className: "party-chat-close", textContent: "×", ariaLabel: "Close party chat", title: "Close" });
  close.onclick = closePartyChat;
  const friends = el("div", { className: "party-friends" },
    el("div", { className: "party-friends-head" },
      el("strong", { textContent: "Friends playing now" }),
      el("span", { className: "hint", textContent: "Loading…" })));
  _partyCallBox = el("div", { className: "party-call" });
  partyChatPanel = el("section", { className: "party-chat", role: "dialog", ariaLabel: "Party chat" },
    el("div", { className: "party-chat-head" },
      el("strong", { textContent: "Party chat" }),
      el("button", { className: "party-chat-reset", textContent: "Reset position", title: "Reset floating button position",
        onclick: () => setChatFabPosition(null) }),
      close),
    _partyCallBox,
    friends,
    chatWidget());
  renderPartyCall(_partyCallBox);
  // Mount inside the player during a game so it renders above the fullscreen
  // canvas; uiRoot() falls back to <body> otherwise.
  uiRoot().append(partyChatPanel);
  const fabRect = $("#party-chat-fab")?.getBoundingClientRect();
  if (fabRect) {
    partyChatPanel.style.left = `${Math.max(8, Math.min(window.innerWidth - partyChatPanel.offsetWidth - 8, fabRect.left))}px`;
    partyChatPanel.style.top = `${Math.max(8, fabRect.top - partyChatPanel.offsetHeight - 10)}px`;
    partyChatPanel.style.right = "auto"; partyChatPanel.style.bottom = "auto";
  }
  $("#party-chat-fab")?.setAttribute("aria-expanded", "true");
  // Phones: focusing the code box pops the keyboard over the friends list.
  if (!matchMedia("(pointer: coarse)").matches) partyChatPanel.querySelector("input")?.focus();
  let friendTimer = 0;
  const drawFriends = async () => {
    if (!partyChatPanel?.isConnected) { clearTimeout(friendTimer); return; }
    const d = await fetch(`${API}/play/stats`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    const list = (d?.nowPlaying || []).filter((x) => x.cid !== CID);
    const head = friends.querySelector(".party-friends-head .hint");
    if (head) head.textContent = list.length ? `${list.length} active` : "No active players";
    friends.querySelectorAll(".party-friend").forEach((x) => x.remove());
    for (const x of list) {
      const playHref = x.sys && x.file
        ? `#/play/${x.sys}/${x.file.split("/").map(encodeURIComponent).join("/")}` : "#/play";
      const join = el("a", { className: "btn btn-primary sm", href: playHref, textContent: "Join as P2" });
      if (x.netplay && x.room) join.onclick = (e) => { if (joinPresence(x)) e.preventDefault(); };
      else { join.textContent = "Play too"; join.classList.remove("btn-primary"); join.classList.add("btn-ghost"); }
      const row = el("div", { className: "party-friend" },
        el("div", { className: "party-friend-meta" },
          el("span", { className: "live-dot" }),
          x.uname
            ? el("a", { className: "chat-who-link", href: `#/u/${encodeURIComponent(x.uname)}`, textContent: x.who || x.uname })
            : el("strong", { textContent: x.who || "Someone" }),
          el("small", { textContent: `${x.game || "Playing"}${x.netplay ? " · room open" : ""}` })),
        el("div", { className: "party-friend-actions" },
          x.stream ? null : join,
          ...liveWatchActs(x)));
      friends.append(row);
    }
      if (partyChatPanel?.isConnected) friendTimer = setTimeout(drawFriends, 5000);
  };
  drawFriends();
}

async function routeLibrary(familyId) {
  ++state.render;
  spinner();
  await getSystems().catch(() => {});
  const all = (state.sys && state.sys.systems) || [];
  const fams = familiesOf(all);
  const one = fams.find((f) => f.id === familyId) || null;
  document.title = `${one ? one.name : "Library"} — RetroVerse`;
  const q = el("input", { type: "search", placeholder: one ? `Filter ${one.name}…` : "Filter consoles…" });
  const playOnly = el("label", { className: "chk" }, el("input", { type: "checkbox" }), " playable only");
  const box = el("div");
  const draw = () => {
    const t = q.value.trim().toLowerCase();
    const po = playOnly.querySelector("input").checked;
    const streamedIds = STREAM_SYSTEMS.map((s) => s.id);
    const pool = (one ? one.systems : all)
      .filter((s) => (!t || s.name.toLowerCase().includes(t) || s.id.includes(t)) && (!po || playableHere(s, streamedIds)));
    if (t || one) {
      box.replaceChildren(pool.length
        ? el("div", { className: "tile-grid", style: "padding:0" }, ...pool.map((s) => consoleTile(s)))
        : el("div", { className: "empty-state", textContent: "No consoles match." }));
      return;
    }
    const groups = familiesOf(pool);
    box.replaceChildren(...groups.map((f) => familyBlock(f)));
  };
  q.oninput = debounce(draw, 120);
  playOnly.querySelector("input").onchange = draw;
  view.replaceChildren(el("div", { className: "wrap", style: "padding-top:22px" },
    el("div", { className: "shelf-head", style: "padding:0 0 12px" },
      el("h1", { textContent: one ? one.name : "Library" }),
      el("span", { className: "count", textContent: `${(one ? one.systems : all).length} systems` }),
      one ? el("a", { href: "#/library", textContent: "All cabinets ›" }) : null),
    one ? null : el("div", { className: "cab-dock" },
      el("a", { className: "cab-plaque", href: "#/collections" },
        el("span", { className: "cab-t", textContent: "Collections" }),
        el("span", { className: "cab-s", textContent: "Curated sets" })),
      el("a", { className: "cab-plaque", href: "#/franchises" },
        el("span", { className: "cab-t", textContent: "Franchises" }),
        el("span", { className: "cab-s", textContent: "Series across consoles" }))),
    el("div", { className: "grid-tools", style: "padding:0" }, q, playOnly),
    box));
  draw();
}

async function routeWatch(id) {
  ++state.render;
  document.title = "Watch party — RetroVerse";
  const token = state.render;
  const vid = el("video", { autoplay: true, playsInline: true, muted: true, className: "watch-video" });
  vid.setAttribute("playsinline", "");
  const img = el("img", { alt: "Live play", className: "watch-img", style: "display:none" });
  const meta = el("div", { className: "watch-meta" },
    el("span", { className: "live-dot" }),
    el("strong", { id: "watch-title", textContent: "Connecting…" }),
    el("span", { className: "hint", id: "watch-host" }));
  const playLink = el("a", { className: "btn btn-primary sm", hidden: true, textContent: "Play this too" });

  // ---- YouTube-style player chrome ----
  const vol = el("input", { type: "range", min: "0", max: "1", step: "0.01", value: "0.8", className: "watch-vol", title: "Volume", ariaLabel: "Volume" });
  const muteBtn = el("button", { className: "watch-btn", title: "Mute (m)", textContent: "🔊" });
  const pipBtn = el("button", { className: "watch-btn", title: "Picture-in-picture", textContent: "⧉" });
  const theaterBtn = el("button", { className: "watch-btn", title: "Theater mode (t)", textContent: "▭" });
  const fsBtn = el("button", { className: "watch-btn", title: "Full screen (f)", textContent: "⛶" });
  const chatBtn = el("button", { className: "watch-btn", title: "Show / hide chat", textContent: "💬", hidden: true });
  const controls = el("div", { className: "watch-controls" },
    el("div", { className: "watch-c-left" }, el("span", { className: "live-dot" }), el("span", { textContent: "LIVE" })),
    el("div", { className: "watch-c-right" }, muteBtn, vol, pipBtn, chatBtn, theaterBtn, fsBtn));

  // Chat lives under the video; in fullscreen it moves into a side panel.
  const chatBox = chatWidget();
  const chatUnderSlot = el("div", { className: "watch-chat-slot" }, chatBox);
  const chatUnder = el("section", { className: "shelf watch-chat" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "Party chat" })),
    chatUnderSlot);
  const sideSlot = el("div", { className: "watch-side-slot" });
  const side = el("aside", { className: "watch-side", hidden: true },
    el("div", { className: "watch-side-head" }, el("strong", { textContent: "Party chat" }),
      el("button", { className: "watch-btn", title: "Hide chat", textContent: "✕" })),
    sideSlot);
  side.querySelector(".watch-side-head button").onclick = () => setSide(false);

  const player = el("div", { className: "watch-player" }, vid, img, controls, side);

  view.replaceChildren(el("div", { className: "watch-stage" },
    el("h1", { textContent: "Watch party" }),
    meta, playLink, player, chatUnder,
    el("p", { className: "hint", textContent: "Live stream from the host — smooth video with sound (falls back to still frames if the stream can't connect). Hover for controls: f full screen · t theater · m mute." })));

  let lastVol = 0.8;
  const applyVol = () => {
    vol.value = String(vid.muted ? 0 : vid.volume);
    muteBtn.textContent = vid.muted || vid.volume === 0 ? "🔇" : "🔊";
  };
  vid.volume = 0.8;
  vol.oninput = () => { const v = +vol.value; vid.volume = v; vid.muted = v === 0; if (v > 0) lastVol = v; applyVol(); };
  const toggleMute = () => { if (vid.muted || vid.volume === 0) { vid.volume = lastVol || 0.8; vid.muted = false; } else { lastVol = vid.volume; vid.muted = true; } applyVol(); };
  muteBtn.onclick = toggleMute;
  vid.onclick = toggleMute;
  applyVol();

  const theater = () => { const on = player.classList.toggle("theater"); theaterBtn.classList.toggle("on", on); document.documentElement.classList.toggle("watch-theater", on); };
  theaterBtn.onclick = theater;
  pipBtn.onclick = async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (vid.requestPictureInPicture) await vid.requestPictureInPicture();
      else toast("Picture-in-picture isn't available here");
    } catch { toast("Picture-in-picture isn't available here"); }
  };
  const fullscreen = () => {
    const d = document;
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen)?.call(d);
    else (player.requestFullscreen || player.webkitRequestFullscreen)?.call(player);
  };
  fsBtn.onclick = fullscreen;
  const onFsChange = () => {
    const fs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    fsBtn.classList.toggle("on", fs);
    // Chat sits under the video; fullscreen moves it to a side panel that can
    // be hidden. It goes back under the video when fullscreen ends.
    (fs ? sideSlot : chatUnderSlot).append(chatBox);
    side.hidden = !fs;
    chatBtn.hidden = !fs;
  };
  document.addEventListener("fullscreenchange", onFsChange);
  const setSide = (on) => { side.hidden = !on; };
  chatBtn.onclick = () => setSide(side.hidden);

  // Controls appear on hover/touch/move and fade out again.
  let hideT = 0;
  const showCtrls = () => { player.classList.add("show-ctrl"); clearTimeout(hideT); hideT = setTimeout(() => player.classList.remove("show-ctrl"), 2800); };
  player.addEventListener("pointermove", showCtrls);
  player.addEventListener("pointerleave", () => player.classList.remove("show-ctrl"));
  player.addEventListener("touchstart", showCtrls, { passive: true });
  showCtrls();

  const onKey = (e) => {
    if (state.render !== token) return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
    const k = e.key.toLowerCase();
    if (k === "f") { e.preventDefault(); fullscreen(); }
    else if (k === "t") { e.preventDefault(); theater(); }
    else if (k === "m") { e.preventDefault(); toggleMute(); }
  };
  addEventListener("keydown", onKey);

  wnpStop();
  let dead = 0;
  let partyJoined = false;
  const cleanup = () => {
    removeEventListener("keydown", onKey);
    document.removeEventListener("fullscreenchange", onFsChange);
    player.classList.remove("theater");
    document.documentElement.classList.remove("watch-theater");
    clearInterval(videoStallT);
    wnpStop();
  };
  // Tracks whether the WebRTC stream has actually produced a frame — distinct
  // from WNP.alive, which just means a connection attempt started. Checking
  // `vid.style.display === "none"` here used to be a no-op: that hidden state
  // comes from the `.watch-video` CSS class, not an inline style, so the DOM
  // property never read back "none" and the JPEG fallback never engaged when
  // the stream failed to connect (blank player, nothing visible at all).
  let videoLive = false;
  let videoStallT = 0;
  const poll = async () => {
    if (token !== state.render) { cleanup(); return; }
    try {
      const info = await fetch(`${API}/watch/${id}`, { cache: "no-store" }).then((r) => r.ok ? r.json() : null);
      if (!info) { dead++; if (dead > 8) { $("#watch-title").textContent = "This party ended."; return; } }
      else {
        dead = 0;
        $("#watch-title").textContent = info.name || "Live";
        $("#watch-host").textContent = info.host ? `hosted by ${info.host}` : "";
        if (info.sys && info.file) {
          playLink.hidden = false;
          playLink.href = `#/play/${info.sys}/${info.file.split("/").map(encodeURIComponent).join("/")}`;
        }
        // Prefer the WebRTC stream; keep the JPEG frame as a fallback poster.
        if (info.room && !WNP.alive) {
          wnpStartWatch(info.room, (stream) => {
            vid.srcObject = stream;
            vid.style.display = "block";
            img.style.display = "none";
            videoLive = true;
            clearInterval(videoStallT);
            // A track can connect and then stall (host backgrounded, GPU
            // capture hiccup, mobile decode issue) — keep watching so a dead
            // stream falls back to the JPEG poster instead of freezing.
            let stalled = 0;
            videoStallT = setInterval(() => {
              if (!videoLive) return clearInterval(videoStallT);
              if (vid.readyState >= 2 && !vid.paused) { stalled = 0; return; }
              if (++stalled >= 4) { videoLive = false; vid.style.display = "none"; clearInterval(videoStallT); }
            }, 1000);
            vid.play?.().then(() => { vid.muted = false; applyVol(); }).catch(() => { /* tap to unmute */ });
          });
        }
        // Join the host's voice party as a listener, if there is one.
        if (info.party && !partyJoined && !PARTY.id) {
          partyJoined = true;
          partyJoin(info.party).then(() => partyJoinCall(true)).catch(() => {});
        }
        if (!info.room || !videoLive) {
          img.src = `${API}/watch/${id}/frame?t=${Date.now()}`;
          img.style.display = "block";
        }
      }
    } catch { dead++; }
    if (token === state.render) setTimeout(poll, 180);
  };
  poll();
}

async function routeBrowse() {
  return routeLibrary();
}

function playableHere(system, streamedIds) {
  return !!(system && (system.playable || (streamedIds || []).includes(system.id)));
}

function bootFailureText(error) {
  const message = error && typeof error.message === "string" ? error.message : "";
  return message || "Couldn't load that ROM — go back and try another.";
}

function streamDiscNumber(game) {
  const recorded = Number(game?.disc);
  if (recorded > 0) return recorded;
  const text = `${game?.file || ""} ${game?.name || ""}`;
  const match = text.match(/(?:^|[^A-Za-z])(?:DVD|DISCS?|DISKS?|CD)\s*(\d+)/i)
    || String(game?.name || "").match(/\[Disc\s*(\d+)\s*of\s*\d+\]/i);
  return match ? Number(match[1]) : 0;
}

function streamDiscBase(name) {
  return String(name || "")
    .replace(/\s*\[Disc\s*\d+\s*of\s*\d+\]/ig, "")
    .replace(/\s*(?:DVD|DISCS?|DISKS?|CD)\s*\d+\s*$/i, "")
    .replace(/\s*[—-]\s*Disc\s*\d+$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function streamDiscSiblings(game, games) {
  const mine = streamDiscBase(game?.name);
  const mineDisc = streamDiscNumber(game);
  if (!mine) return [];
  return (games || []).filter((other) => {
    if (!other || other.file === game.file) return false;
    if (streamDiscBase(other.name) !== mine) return false;
    return !!(streamDiscNumber(other) || mineDisc);
  });
}

function streamDiscLinks(game, games) {
  const related = streamDiscSiblings(game, games);
  const numbers = [streamDiscNumber(game), ...related.map(streamDiscNumber)].filter((n) => n > 0);
  if (new Set(numbers).size !== numbers.length) return [];
  return related;
}

// RV-05 / parked idea: multi-disc games share one save. Consoles whose
// browser core keeps a memory card / backup RAM per game name.
const DISC_SHARE_SYS = new Set(["psx", "3do", "segacd"]);
function discSaveName(name) {
  return String(name || "")
    .replace(/[\s_-]*[(\[]?\b(?:DVD|DISCS?|DISKS?|CD)\s*\d+(?:\s*of\s*\d+)?[)\]]?/ig, " ")
    .replace(/(?<=[A-Za-z0-9])(?:Disk|Disc|CD)\d+$/i, "")
    .replace(/\s+/g, " ").trim();
}
// EmulatorJS keeps saves in IndexedDB "/data/saves" (Emscripten IDBFS, store
// FILE_DATA, keyed by path such as /data/saves/<Core>/<name>.srm). If the
// shared save does not exist yet, copy the newest per-disc save to it.
async function adoptDiscSave(shared, names) {
  if (!indexedDB.databases || !(await indexedDB.databases()).some((d) => d.name === "/data/saves")) return false;
  const db = await new Promise((resolve, reject) => { const r = indexedDB.open("/data/saves"); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  try {
    if (!db.objectStoreNames.contains("FILE_DATA")) return false;
    const store = () => db.transaction("FILE_DATA", "readwrite").objectStore("FILE_DATA");
    const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    const keys = (await req(store().getAllKeys())).map(String);
    const base = (k) => k.split("/").pop();
    if (keys.some((k) => base(k) === `${shared}.srm`)) return false;
    const old = [];
    for (const n of new Set(names)) for (const k of keys.filter((k) => base(k) === `${n}.srm`)) old.push([k, await req(store().get(k))]);
    if (!old.length) return false;
    old.sort((a, b) => new Date(b[1]?.timestamp || 0) - new Date(a[1]?.timestamp || 0));
    const [key, value] = old[0];
    await req(store().put({ ...value, timestamp: new Date() }, key.slice(0, key.lastIndexOf("/") + 1) + `${shared}.srm`));
    return true;
  } finally { db.close(); }
}

function continuePlayingNote() {
  return "Opens the game in your browser. A cloud save-state loads when one exists, except on Nintendo 64. The game's own save is separate and is written about every 30 seconds.";
}

function stopFailure(message) {
  const text = String(message || "");
  if (/newer game has replaced/i.test(text)) return { phase: "This session was replaced", retry: false, message: text };
  return { phase: "Stop not confirmed", retry: true, message: text || "Stop has not been confirmed. Check the console status before starting another game." };
}

function browserSaveInterval(current, alreadySet) {
  if (alreadySet) return "";
  const value = current == null ? "" : String(current);
  if (!value || value === "300") return "30";
  return "";
}

function streamFolderForExecutable(file) {
  const parts = String(file || "").replace(/\\/g, "/").split("/");
  const base = parts.pop() || "";
  if (!/\.rpx$/i.test(base) || parts.pop() !== "code") return "";
  return parts.join("/");
}

async function preparedStreamFile(sys, file) {
  const files = [file];
  const folder = streamFolderForExecutable(file);
  if (folder) files.push(folder);
  for (const candidate of files) {
    try {
      await streamRequest(`/stream/game?sys=${encodeURIComponent(sys)}&file=${encodeURIComponent(candidate)}`);
      return candidate;
    } catch { /* the internal program is not the prepared folder */ }
  }
  try {
    const data = await streamRequest(`/stream/${encodeURIComponent(sys)}/list`);
    return uniqueStreamSibling(file, data && data.games);
  } catch { return ""; }
}

function uniqueStreamSibling(file, streamFiles) {
  const path = String(file || "").replace(/\\/g, "/");
  const slash = path.lastIndexOf("/");
  if (slash <= 0) return "";
  const parent = path.slice(0, slash);
  const hits = [];
  for (const item of streamFiles || []) {
    const candidate = typeof item === "string" ? item : item && item.file;
    if (candidate === parent || String(candidate || "").startsWith(parent + "/")) hits.push(candidate);
  }
  return hits.length === 1 ? hits[0] : "";
}

function catalogDisplayName(game) {
  const name = String(game?.name || "");
  const file = String(game?.file || "").replace(/\\/g, "/");
  const parts = file.split("/");
  const base = parts.pop() || "";
  if (/^update/i.test(base) && /\.7z$/i.test(base)) {
    const folder = (parts.pop() || "").replace(/\s*\[[^\]]+\]/g, "").replace(/\s+/g, " ").trim();
    return folder || name;
  }
  if (!/\.rpx$/i.test(base)) return name;
  const stem = base.slice(0, base.lastIndexOf("."));
  if (name.toLowerCase() !== stem.toLowerCase()) return name;
  const folder = (file.split("/")[0] || "").replace(/\s*\[[^\]]+\]/g, "").replace(/\s+/g, " ").trim();
  return folder || name;
}

function displayNameMatches(games, sys, q) {
  const terms = String(q || "").toLowerCase().split(/\s+/).filter(Boolean);
  const out = [];
  for (const g of games || []) {
    if (!g?.id || catalogSupportFile(g.file)) continue;
    const shown = catalogDisplayName(g);
    if (!shown || shown === g.name) continue;
    if (!terms.every((t) => shown.toLowerCase().includes(t))) continue;
    out.push(Object.assign({}, g, { name: shown, _sys: g._sys || sys }));
  }
  return out;
}

function displayNameHits(q) {
  const out = [];
  for (const id of Object.keys(state.cache || {})) out.push(...displayNameMatches(state.cache[id], id, q));
  return out;
}

function catalogSupportNote(file) {
  if (!catalogSupportFile(file)) return "";
  const path = String(file || "").replace(/\\/g, "/");
  return /(^|\/)save\//i.test(path)
    ? "This is a save file, not a separate game."
    : "This is not a separate game.";
}

function surpriseCandidates(games) {
  // "adult" games (marked by build.py) never come up at random.
  return (games || []).filter((g) => g && g.file && !g.adult && !catalogSupportFile(g.file));
}

function catalogSupportFile(file) {
  const path = String(file || "").replace(/\\/g, "/");
  const base = (path.split("/").pop() || "").toLowerCase();
  if (/(^|\/)save\//i.test(path)) return true;
  if (base.endsWith(".r00")) return true;
  if (base.endsWith("_meta.sqlite")) return true;
  if (base === "tmd.0") return true;
  return false;
}

function looksLikeDumpName(name) {
  const text = String(name || "");
  return /^[0-9A-Fa-f]{16}$/.test(text) || /^[0-9A-Fa-f]{32}$/.test(text);
}

async function dropSupportRows(rows) {
  const out = [];
  for (const r of rows || []) {
    if (!r || (!looksLikeDumpName(r[0]) && !(state.cache && state.cache[r[1]]))) { out.push(r); continue; }
    const games = (state.cache && state.cache[r[1]]) || await getSystem(r[1]).catch(() => []);
    const g = (games || []).find((x) => x.id === r[2]);
    if (g && catalogSupportFile(g.file)) continue;
    out.push(r);
  }
  return out;
}

function streamPlayOffer(playable, streamed, prepared) {
  if (playable) return "browser";
  if (streamed && prepared) return "stream";
  if (streamed) return "unprepared";
  return "";
}

// Per-game emulator from build.py (RV-16): the game's own "core", or the
// core of the version being launched. "" = the console's default.
async function gameCoreFor(sys, file) {
  const list = await getSystem(sys).catch(() => []);
  for (const g of list || []) {
    if (g.file === file) return g.core || "";
    for (const v of g.versions || []) if (v.file === file) return v.core || "";
  }
  return "";
}

function launchHref(sys, file, playable, streamed) {
  const parts = String(file || "").split("/").map(encodeURIComponent).join("/");
  const id = encodeURIComponent(sys);
  if (playable) return parts ? `#/play/${id}/${parts}` : `#/play/${id}`;
  if (streamed && parts) return `#/stream/${id}/${parts}`;
  return "";
}

function localMultiplayer(players) {
  const text = String(players ?? "");
  if (/multi/i.test(text)) return true;
  const nums = text.match(/\d+/g);
  return !!nums && nums.some((n) => Number(n) >= 2);
}

function catalogCoverageNote(total, genreKnown, playerKnown) {
  const notes = [];
  if (genreKnown > 0 && genreKnown < total * 0.8)
    notes.push(`Genre is listed for ${genreKnown.toLocaleString()} of ${total.toLocaleString()}. Other titles stay under All genres.`);
  if (playerKnown > 0 && playerKnown < total * 0.8)
    notes.push(`Player count is listed for ${playerKnown.toLocaleString()} of ${total.toLocaleString()}. Titles without one stay out of 2+ players.`);
  return notes.join(" ");
}

async function routeSystem(id) {
  const token = ++state.render;
  spinner();
  await getSystems().catch(() => {});
  const games = (await getSystem(id).catch(() => [])).filter((g) => !catalogSupportFile(g.file));
  const hiddenSaves = ((state.cache[id] || []).length) - games.length;
  if (token !== state.render) return;
  const m = meta(id);
  document.title = `${m.name} — RetroVerse`;
  const genres = [...new Set(games.map((g) => g.genre).filter(Boolean))].sort();
  const years = games.map((g) => g.year).filter(Boolean);
  const decades = [...new Set(years.map((y) => Math.floor(y / 10) * 10))].sort();
  const hasPlayers = games.some((g) => g.players);
  const arty = games.filter((g) => g.img).slice(0, 20).map((g) => g.img);

  const frag = document.createDocumentFragment();
  frag.append(hero({
    kicker: "Console", title: m.name,
    desc: `${games.length.toLocaleString()} games${m.withArt ? `, ${m.withArt} with box art` : ""}${m.playable ? (m.appOnly || IN_APP ? " · playable in the app" : " · playable in your browser") : STREAM_SYSTEMS.some((s) => s.id === id) ? " · playable via live stream" : BIGSCREEN_ONLY.has(id) ? " · playable on Big Screen (open it and pick this console)" : ` · library only. ${systemWhy(id, m)}`}.`,
    art: arty.length ? collage(arty) : sysArt(m),
    actions: m.playable
      ? [{ label: "▶ Play these", href: `#/play/${id}`, primary: true }, { label: "🎲 Random", onClick: () => surpriseMe(id) }]
      : STREAM_SYSTEMS.some((s) => s.id === id)
        ? [{ label: "▶ Play via live stream", href: `#/stream/${id}`, primary: true }]
        : BIGSCREEN_ONLY.has(id) ? [{ label: "▶ Play on Big Screen", href: "#/stream/bigscreen", primary: true }] : [],
  }));

  const fText = el("input", { type: "search", placeholder: "Filter titles…" });
  const fGenre = genres.length ? el("select", {}, el("option", { value: "", textContent: "All genres" }),
    ...genres.map((x) => el("option", { value: x, textContent: x }))) : null;
  const fDecade = decades.length > 1 ? el("select", {}, el("option", { value: "", textContent: "Any era" }),
    ...decades.map((d) => el("option", { value: String(d), textContent: d + "s" }))) : null;
  const fArt = el("label", { className: "chk" }, el("input", { type: "checkbox" }), " box art only");
  const fMulti = hasPlayers ? el("label", { className: "chk" }, el("input", { type: "checkbox" }), " 2+ players") : null;
  const fSort = el("select", {},
    el("option", { value: "name", textContent: "A–Z" }), el("option", { value: "-name", textContent: "Z–A" }),
    el("option", { value: "-year", textContent: "Newest" }), el("option", { value: "art", textContent: "Box art first" }));
  const coverage = catalogCoverageNote(games.length, games.filter((g) => g.genre).length, games.filter((g) => g.players).length);
  const saveNote = hiddenSaves > 0
    ? `${hiddenSaves} extra ${hiddenSaves === 1 ? "file is" : "files are"} hidden. ${hiddenSaves === 1 ? "It is not a separate game." : "They are not separate games."}`
    : "";
  const noteText = [coverage, saveNote].filter(Boolean).join(" ");
  const note = noteText ? el("p", { className: "grid-note", textContent: noteText }) : null;
  frag.append(el("div", { className: "grid-tools" }, fText, fGenre, fDecade, fSort, fArt, fMulti, note));
  const box = el("div", {});
  frag.append(box);
  view.replaceChildren(frag);

  const apply = () => {
    const q = fText.value.trim().toLowerCase(), gv = fGenre ? fGenre.value : "";
    const dv = fDecade && fDecade.value ? +fDecade.value : null;
    const artOnly = fArt.querySelector("input").checked;
    const multi = fMulti && fMulti.querySelector("input").checked;
    let list = games.filter((g) => {
      const shown = catalogDisplayName(g);
      return (!q || shown.toLowerCase().includes(q) || g.name.toLowerCase().includes(q)) &&
      (!gv || g.genre === gv) &&
      (!dv || (g.year && g.year >= dv && g.year < dv + 10)) &&
      (!artOnly || g.img) &&
      (!multi || localMultiplayer(g.players));
    }).map((g) => {
      const name = catalogDisplayName(g);
      return name === g.name ? g : Object.assign({}, g, { name });
    });
    const cmp = {
      "name": (a, b) => a.name.localeCompare(b.name), "-name": (a, b) => b.name.localeCompare(a.name),
      "-year": (a, b) => (b.year || 0) - (a.year || 0) || a.name.localeCompare(b.name),
      "art": (a, b) => (b.img ? 1 : 0) - (a.img ? 1 : 0) || a.name.localeCompare(b.name),
    }[fSort.value];
    tileGrid(box, [...list].sort(cmp), PAGE);
  };
  fText.oninput = debounce(apply, 150);
  for (const c of [fGenre, fDecade, fSort, fArt, fMulti]) if (c) c.onchange = apply;
  apply();
}

async function routeGame(sysId, gid) {
  const token = ++state.render;
  spinner();
  await getSystems().catch(() => {});
  const games = await getSystem(sysId).catch(() => []);
  const g = games.find((x) => x.id === gid);
  if (token !== state.render) return;
  if (!g) { location.hash = `#/s/${sysId}`; return; }
  const m = meta(sysId);

  const streamed = STREAM_SYSTEMS.some((s) => s.id === sysId);
  let launchFile = "";
  if (!m.playable && streamed && g.file) {
    launchFile = await preparedStreamFile(sysId, g.file);
    if (token !== state.render) return;
  }
  const prepared = !!launchFile;
  const offer = streamPlayOffer(!!m.playable && nativeFormatOk(sysId, g.file), streamed, prepared);
  const actions = [];
  if (offer === "browser") actions.push({ label: "▶ Play", primary: true, href: launchHref(sysId, g.file, true, false) });
  else if (offer === "stream") actions.push({ label: "▶ Play via live stream", primary: true, href: launchHref(sysId, launchFile, false, true) });
  else if (offer === "unprepared") actions.push({ label: "Prepared streams", href: `#/stream/${encodeURIComponent(sysId)}` });
  else if (BIGSCREEN_ONLY.has(sysId)) actions.push({ label: "▶ Play on Big Screen", primary: true, href: "#/stream/bigscreen" });
  actions.push({ label: "+ Add to list", onClick: (e) => { e.preventDefault(); addToShelfDialog({ ...g, sys: sysId }); } });
  if (offer === "browser" || offer === "stream") actions.push({ label: "📅 Plan a game night",
    onClick: (e) => { e.preventDefault(); planNightDialog({ sys: sysId, file: offer === "stream" ? launchFile : g.file, name: catalogDisplayName(g) }); } });
  actions.push({ label: `All ${m.name}`, href: `#/s/${sysId}` });
  for (const other of streamDiscLinks(g, games)) {
    const disc = streamDiscNumber(other);
    actions.push({
      label: disc ? `Disc ${disc} · ${catalogDisplayName(other)}` : catalogDisplayName(other),
      href: `#/g/${encodeURIComponent(sysId)}/${encodeURIComponent(other.id)}`,
    });
  }
  const tips = notesFor(sysId, g.file, g.name);
  const desc = [g.desc || "No description scraped for this title.",
    catalogSupportNote(g.file) || (offer === "unprepared" ? "This catalog copy is not prepared for streaming."
      : !offer ? (BIGSCREEN_ONLY.has(sysId) ? `Play it on Big Screen: open Big Screen and pick ${m.name}.${BIGSCREEN_TIP[sysId] ? " " + BIGSCREEN_TIP[sysId] : ""}` : `Library only: ${systemWhy(sysId, m)}.`) : ""),
    tips.length ? "Note: " + tips.join(" ") : ""]
    .filter(Boolean).join(" ");

  view.replaceChildren(hero({
    kicker: [m.name, g.year].filter(Boolean).join(" · "),
    title: catalogDisplayName(g),
    desc,
    meta: [g.version && `Version: ${g.version}`, g.developer && `Dev: ${g.developer}`, g.publisher && `Pub: ${g.publisher}`,
      g.players && `${g.players} players`].filter(Boolean).join("   ·   "),
    // RV-53: the whole cover over a blurred copy of itself (no cropped tops).
    art: g.img ? el("div", { className: "cover-stack" },
        el("img", { className: "blur", src: artUrl(g.img), alt: "" }),
        el("img", { className: "main", src: artUrl(g.img), alt: g.name }))
      : (games.filter((x) => x.img).length ? collage(games.filter((x) => x.img).slice(0, 16).map((x) => x.img))
        : sysArt(m)),
    actions,
  }));
  if (offer === "browser" && ARCADE_CORES.has(m.core)) {
    view.append(el("section", { className: "pane howto-pane" }, el("h2", { textContent: "🪙 How to start" }),
      el("p", { textContent: "Press Coin to add a credit, then Start. Coin is the Select button on a controller and on the touch pad (V on a keyboard unless you changed it). Press Coin again for each extra player." })));
  }
  if (AUTH.isAdmin) view.append(el("div", { className: "pane" }, kidLibButton(sysId, { ...g, file: offer === "stream" ? launchFile : g.file, name: catalogDisplayName(g) })));
  view.append(progressPanel(sysId, offer === "stream" ? launchFile : g.file, catalogDisplayName(g)));
  if (offer === "browser" && "indexedDB" in window) view.append(carryPanel(sysId, g));
  // RV-53: "More like this": same console, ranked by genre, era and maker.
  const similar = moreLikeThis(g, games);
  if (similar.length) {
    view.append(shelf({ title: "More like this", count: similar.length, moreHref: `#/s/${encodeURIComponent(sysId)}`,
      tiles: similar.map((x) => el("a", { className: "tile", href: `#/g/${encodeURIComponent(sysId)}/${encodeURIComponent(x.id)}` },
        coverArt({ img: x.img, name: x.name, sys: sysId, file: x.file }),
        el("div", { className: "tile-cap" },
          el("div", { className: "t", textContent: catalogDisplayName(x) }),
          el("div", { className: "s", textContent: [x.year, (x.genre || "").split(/[,/]/)[0].trim()].filter(Boolean).join(" · ") })))),
      note: g.genre ? `${(g.genre || "").split(/[,/]/)[0].trim()} and nearby on ${m.name}.` : `More on ${m.name}.` }));
  }
  // RV-16: other regions/revisions of an arcade game, folded into this entry.
  if (offer === "browser" && g.versions?.length) {
    view.append(el("details", { className: "pane versions" },
      el("summary", { textContent: `Other versions (${g.versions.length})` }),
      el("div", { className: "versions-list" },
        ...g.versions.map((v) => el("a", { className: "btn btn-ghost sm",
          href: launchHref(sysId, v.file, true, false), textContent: "▶ " + v.label })))));
  }
}

// RV-53: score same-console games against this one; covers first, no dupes.
function moreLikeThis(g, games, n = 14) {
  const words = (v) => new Set(String(v || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));
  const gw = words(g.genre), base = catalogDisplayName(g).toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").slice(0, 2).join(" ");
  const y = parseInt(g.year, 10);
  const seen = new Set([catalogDisplayName(g).toLowerCase()]);
  return games.filter((x) => x.id !== g.id && x.img)
    .map((x) => {
      let sc = 0;
      for (const w of words(x.genre)) if (gw.has(w)) sc += 3;
      const xy = parseInt(x.year, 10);
      if (y && xy) sc += Math.max(0, 3 - Math.abs(xy - y) / 2);
      if (g.developer && x.developer === g.developer) sc += 2;
      if (g.publisher && x.publisher === g.publisher) sc += 1;
      if (base && catalogDisplayName(x).toLowerCase().replace(/[^a-z0-9]+/g, " ").startsWith(base)) sc += 2;   // same series
      return [sc + Math.random() * 0.5, x];
    })
    .filter(([sc]) => sc >= 3)
    .sort((a, b) => b[0] - a[0])
    .map(([, x]) => x)
    .filter((x) => { const k = catalogDisplayName(x).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, n);
}

/* ---- routes: play --------------------------------------------- */
// The ROM reaches EmulatorJS as a blob URL, so it names the core's file after
// EJS_gameName, which has no extension. Cores that pick the system from the
// extension then guessed wrong: Game Gear ran as a Mega Drive cart (black),
// Sega CD and PC Engine CD discs never loaded (RV-27 boot test). Add the
// extension to that one file name only (getBaseFileName(true)), and only for
// those consoles (window.__sswRomExt is empty elsewhere): RetroArch names the
// browser save after this file, so changing it on a working console would
// hide existing saves of games with a dot in the name.
function patchEjsFileName() {
  const apply = (C) => {
    if (!C?.prototype?.getBaseFileName || C.prototype.__sswExt) return;
    const orig = C.prototype.getBaseFileName;
    C.prototype.getBaseFileName = function (forFile) {
      const name = orig.call(this, forFile);
      const ext = window.__sswRomExt;
      if (!forFile || !ext || !name || name === "game") return name;
      if (typeof this.config?.gameUrl !== "string" || !this.config.gameUrl.startsWith("blob:")) return name;
      return name.toLowerCase().endsWith("." + ext.toLowerCase()) ? name : `${name}.${ext}`;
    };
    C.prototype.__sswExt = true;
  };
  if (window.EmulatorJS) { apply(window.EmulatorJS); return; }
  if (window.__sswEjsTrap) return;
  window.__sswEjsTrap = true;
  let C;
  Object.defineProperty(window, "EmulatorJS", { configurable: true, get: () => C, set: (v) => { C = v; apply(v); } });
}
function dropzone() {
  const drop = el("label", { className: "drop", htmlFor: "rom-input" },
    el("input", { id: "rom-input", type: "file", accept: ".nes,.sfc,.smc,.fig,.gb,.gbc,.gba,.n64,.z64,.md,.gen,.smd,.sms,.gg,.pce,.a26,.a78,.lnx,.ws,.wsc,.col,.vb,.zip,.bin,.iso,.cue,.chd" }),
    el("div", {}, el("strong", { textContent: "Load a ROM file" })));
  const input = drop.querySelector("input");
  input.onchange = () => input.files[0] && startUpload(input.files[0]);
  ["dragover", "dragenter"].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add("hot"); }));
  ["dragleave", "drop"].forEach((e) => drop.addEventListener(e, () => drop.classList.remove("hot")));
  drop.addEventListener("drop", (ev) => { ev.preventDefault(); ev.dataTransfer.files[0] && startUpload(ev.dataTransfer.files[0]); });
  return drop;
}

async function routePlay() {
  const token = ++state.render;
  spinner();
  await getSystems().catch(() => {});
  if (token !== state.render) return;
  const playable = state.sys.systems.filter((s) => s.playable).sort((a, b) => b.count - a.count);
  const total = playable.reduce((n, s) => n + s.count, 0);
  const bySys = await romCacheBySys().catch(() => ({}));

  const frag = document.createDocumentFragment();
  frag.append(hero({
    mod: "hero-top play-hero",
    title: "Every console, one controller",
    desc: `${(state.sys.total || total).toLocaleString()} games across ${state.sys.systems.length} consoles. ${total.toLocaleString()} of them play right here in your browser on ${playable.length} consoles; the rest stream from shadow or open on Big Screen.`,
    art: await spotlightArt(24),
    actions: [
      { label: "Pick a ROM file", primary: true, onClick: () => $("#rom-input")?.click() },
      { label: "🎲 Surprise me", href: "#/play/random" },
      { label: "🎲 Surprise options", href: "#/surprise" },
      { label: "Netplay", href: "#/netplay" },
      ...(SELF_HOSTED ? [{ label: "Big Screen · Preview", href: "#/stream/bigscreen" }, { label: "PC games · Preview", href: "#/stream/pc" }] : []),
    ],
  }));
  // Same "Continue playing" shelf as Home, so you can resume without leaving Play.
  const playRecent = recentList();
  if (playRecent.length) {
    const recentResolve = [];
    frag.append(shelf({
      title: "Continue playing", count: playRecent.length,
      note: continuePlayingNote(),
      tiles: playRecent.map((r) => {
        const art = coverArt({ img: r.img, name: r.name, sys: r.sys, badge: "Resume", file: r.file, resolve: recentResolve });
        return el("a", { className: "tile wide",
          href: `#/resume/${r.sys}/${r.file.split("/").map(encodeURIComponent).join("/")}` }, art,
          el("div", { className: "tile-cap" },
            el("div", { className: "t", textContent: r.name }),
            el("div", { className: "s", textContent: sysName(r.sys) })));
      }),
    }));
    hydrateCovers(recentResolve);
  }
  const streamShelf = streamedHistoryShelf();
  if (streamShelf) frag.append(streamShelf);
  const liveAnchor = el("div");
  frag.append(liveAnchor);
  const previewAnchor = el("div");
  frag.append(previewAnchor);
  fetch("data/gamevideos.json").then((r) => r.json()).then((vids) => {
    if (token !== state.render || !Array.isArray(vids) || !vids.length) return;
    previewAnchor.replaceWith(heroShowcase(vids, { mod: "play-preview" }));
  }).catch(() => {});
  // The hero's "Pick a ROM file" button drives this input. The visible dropzone
  // card was redundant; dropping a file anywhere on the page still loads it.
  const romDrop = dropzone();
  romDrop.hidden = true;
  frag.append(romDrop);
  if (!window.__romDropBound) {
    window.__romDropBound = true;
    ["dragover", "dragenter"].forEach((e) => document.addEventListener(e, (ev) => ev.preventDefault()));
    document.addEventListener("drop", (ev) => {
      ev.preventDefault();
      const f = ev.dataTransfer?.files?.[0];
      if (f) startUpload(f);
    });
  }
  if (STREAM_SYSTEMS.length) {
    frag.append(el("div", { className: "shelf" },
      el("div", { className: "shelf-head" }, el("h2", { textContent: "Streamed consoles" }),
        el("span", { className: "count", textContent: `${STREAM_SYSTEMS.length}` })),
      el("p", { className: "hint", style: "margin:-6px 0 10px", textContent:
        "Too heavy for a browser core — the real emulator runs on shadow's GPU and streams to you live." }),
      el("div", { className: "tile-grid", style: "padding:0" },
        ...STREAM_SYSTEMS.map((s) => {
          const m = meta(s.id);
          // Real console photo/logo (already scraped for every system by
          // build.py — meta() just wasn't being asked for it before) instead
          // of coverArt()'s faded-sleeve fallback: this shelf is a handful of
          // curated consoles, not a library grid, so the image can and
          // should be the whole point of the tile.
          return el("a", { className: "tile wide", href: `#/stream/${s.id}` },
            coverArt({ img: m.photo || m.logo, name: s.name, sys: s.id }),
            el("div", { className: "tile-cap" }, el("div", { className: "t", textContent: s.name }),
              el("div", { className: "s", textContent: "Real emulator · streamed" })));
        }))));
  }
  for (const f of familiesOf(playable)) frag.append(familyBlock(f, { play: true, offline: bySys }));
  view.replaceChildren(frag);
  fetch(`${API}/play/stats`).then((r) => r.json()).then((ps) => {
    if (token !== state.render) return;
    const live = (ps && ps.nowPlaying) || [];
    if (live.length) liveAnchor.replaceWith(livePeopleShelf(live, "Friends playing now"));
    else liveAnchor.replaceWith(el("section", { className: "shelf play-social" },
      el("div", { className: "shelf-head" }, el("h2", { textContent: "Friends & chat" })),
      el("p", { className: "shelf-note hint", textContent: "No one is playing right now. Start a game, then invite a friend from the room controls." }),
      el("div", { className: "hero-actions" },
        el("a", { className: "btn btn-primary", href: "#/chat", textContent: "Open chat" }))));
  }).catch(() => {});
}

async function routeNetplay() {
  ++state.render;
  document.title = "Netplay — RetroVerse";
  const np = netplayUrl();
  const status = el("p", { className: "hint", textContent: np ? "Checking the netplay server…" : "Netplay is turned off in Settings." });
  // Rooms open right now, so a guest can join from here too (phone test
  // 2026-12-24: this page only explained, the rooms lived in the Chat panel).
  const rooms = el("div", { className: "np-rooms" });
  const drawRooms = async () => {
    if (!rooms.isConnected && rooms.dataset.drawn) return;
    rooms.dataset.drawn = "1";
    await getSystems().catch(() => {});
    const d = await fetch(`${API}/play/stats`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    const list = (d?.nowPlaying || []).filter((x) => x.netplay && x.room && x.sys && x.file && x.cid !== CID);
    rooms.replaceChildren(...(list.length ? [el("h2", { className: "np-rooms-head", textContent: "Games you can join now" }), ...list.map((x) => {
      const href = `#/play/${x.sys}/${x.file.split("/").map(encodeURIComponent).join("/")}`;
      const join = el("a", { className: "btn btn-primary sm", href, textContent: "Join as P2" });
      join.onclick = (e) => { if (joinPresence(x)) e.preventDefault(); };
      return el("div", { className: "party-friend" },
        el("div", { className: "party-friend-meta" }, el("span", { className: "live-dot" }),
          el("strong", { textContent: x.who || x.uname || "Someone" }),
          el("small", { textContent: `${x.game || "Playing"} · ${meta(x.sys)?.name || x.sys}` })),
        el("div", { className: "party-friend-actions" }, join));
    })] : [el("p", { className: "hint", textContent: "No open rooms right now. When a friend hosts, their game shows up here." })]));
    if (rooms.isConnected) setTimeout(drawRooms, 5000);
  };
  if (np) setTimeout(drawRooms, 0);
  const steps = el("ol", { className: "np-steps" },
    el("li", { textContent: "You and a friend both open the same game on the tailnet." }),
    el("li", { textContent: "Click Netplay in the top bar, then Create room." }),
    el("li", { textContent: "Invite them — they accept from the notification or the Home page." }));
  view.replaceChildren(el("section", { className: "pane", style: "max-width:720px;margin:0 auto;padding:28px var(--pad) 60px" },
    el("div", { className: "big-emoji", textContent: "🌐" }),
    el("h1", { textContent: "Play with a friend" }),
    el("p", { textContent: "Netplay is peer-to-peer on the tailnet. Host taps Netplay (Player 1), then invites. Guests join from the invite or from the Home page — no codes to copy." }),
    status, rooms, steps,
    el("p", { className: "hint", textContent: "Automatic netplay shows the host's screen on the small systems and on N64, so both players see the same picture. Settings can still run each device on its own." }),
    el("p", { className: "hint", textContent: "Room codes expire when the host has been away for 30 minutes." }),
    el("div", { style: "display:flex;gap:10px;flex-wrap:wrap;margin-top:18px" },
      el("a", { className: "btn btn-primary", href: "#/play", textContent: "Pick a game" }),
      el("a", { className: "btn btn-ghost", href: "#/profile", textContent: "Netplay name & settings" }))));
  if (!np) return;
  try {
    const r = await fetch(`${API}/np/health`, { cache: "no-store" });
    if (!r.ok) throw 0;
    status.textContent = "Netplay server is up. Open a game and hit Netplay.";
    status.style.color = "var(--cyan)";
  } catch {
    status.textContent = "Couldn't reach the netplay server. You need to be on the tailnet.";
    status.style.color = "var(--pink)";
  }
}

async function routePlaySystem(id) {
  const token = ++state.render;
  spinner();
  await getSystems().catch(() => {});
  const m = meta(id);
  if (!m.playable) {
    // Not an EJS/WASM core, but might still be playable as a real emulator
    // streamed off shadow's GPU (see STREAM_SYSTEMS) — that's a genuine
    // "Play" path, unlike the dead-end plain system page. This is exactly
    // the gap a user hits going PS2 -> Play from the regular flow: EJS says
    // not playable, but streaming makes it playable after all.
    const sc = STREAM_SYSTEMS.find((s) => s.id === id);
    location.hash = sc ? `#/stream/${id}` : `#/s/${id}`;
    return;
  }
  const games = await getSystem(id).catch(() => []);
  if (token !== state.render) return;

  const CART_SYS = new Set(["nes", "fds", "snes", "satellaview", "gb", "gbc", "gba", "genesis",
    "megadrive", "megadrivejp", "mastersystem", "sg-1000", "gamegear", "pcengine", "supergrafx",
    "atari2600", "atari5200", "atari7800", "atarilynx", "wonderswan", "wonderswancolor",
    "ngp", "ngpc", "virtualboy", "colecovision", "sega32x"]);
  const canOffline = CART_SYS.has(id) && games.length <= 600 && !meta(id).bios;
  const cachedN = (await romCacheBySys().catch(() => ({})))[id] || 0;

  const frag = document.createDocumentFragment();
  frag.append(hero({
    kicker: "Play", title: m.name,
    desc: `${games.length.toLocaleString()} games, ready to run in your browser. Pick one.`,
    art: sysArt(m),
    actions: [
      { label: "🎲 Random game", primary: true, onClick: () => surpriseMe(id) },
      canOffline ? { label: cachedN ? `✓ ${cachedN} saved offline` : "⬇ Save all for offline", onClick: () => offlineDownload(id, games) } : null,
      cachedN ? { label: "Manage offline", href: "#/cache" } : null,
      { label: "Or upload a ROM", onClick: () => $("#rom-input")?.click() },
    ].filter(Boolean),
  }));
  frag.append(el("div", { className: "wrap", style: "padding-bottom:6px" }, dropzone()));
  const NOTE = {
    cps1: "Arcade emulation needs romsets that match EmulatorJS's exact FBNeo build. Many current CPS romsets show a “missing files for THIS VERSION” error — that's the romset, not a bug.",
    cps2: "Arcade emulation needs romsets that match EmulatorJS's exact FBNeo build. Many current CPS romsets show a “missing files for THIS VERSION” error — that's the romset, not a bug.",
    mame: "Arcade emulation needs romsets that match the mame2003-plus (0.78) set. Newer romsets won't load.",
    neogeo: "Neo Geo needs a matching FBNeo romset + neogeo.zip BIOS. Hit-or-miss.",
    amiga: "Amiga (PUAE) is experimental in EmulatorJS and often won't boot — WHDLoad/ADF quirks.",
    amiga500: "This is the Amiga 500 kickstart. Loose ADF disks in a zip are the ones that boot.",
    satellaview: "Satellaview .bs files load via the BS-X BIOS; some titles still drop to the emulator menu.",
    pcecd: "PC Engine CD boots via the syscard3 BIOS, but multi-track / .cue disc images are hit-or-miss in the mednafen core — a black screen usually means the disc format, not a missing file.",
    "tg-cd": "TurboGrafx-CD boots via the syscard3 BIOS, but multi-track / .cue disc images are hit-or-miss in the mednafen core.",
    segacd: "Sega CD needs the region BIOS; multi-track .cue images sometimes hang at a black screen.",
  }[id];
  if (NOTE) frag.append(el("div", { className: "note" }, el("b", { textContent: "Heads up: " }), NOTE));
  const fText = el("input", { type: "search", placeholder: "Filter titles…" });
  frag.append(el("div", { className: "grid-tools" }, fText));
  const box = el("div", {});
  frag.append(box);
  view.replaceChildren(frag);

  let previews = null;
  const apply = () => {
    const q = fText.value.trim().toLowerCase();
    tileGrid(box, games.filter((g) => !q || g.name.toLowerCase().includes(q)), PAGE, { play: true, previews });
  };
  fText.oninput = debounce(apply, 150);
  apply();
  if (SELF_HOSTED && (HOVER_OK || IN_APP)) gameVideoMap().then((m) => {
    if (Object.keys(m).some((k) => k.startsWith(id + "|"))) { previews = m; apply(); }
  });
}

// --- IndexedDB: "rom" = uploaded-ROM stash (survives player reload);
//                "romcache" = downloaded catalog ROMs, LRU-capped, so a replay is instant.
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("ssw-arcade", 3);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains("rom")) db.createObjectStore("rom");
      if (!db.objectStoreNames.contains("romcache")) db.createObjectStore("romcache");
      // RV-36: games taken offline (with their game save), keyed "sys/file".
      if (!db.objectStoreNames.contains("carry")) db.createObjectStore("carry");
    };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const idbTx = (store, mode) => idb().then((db) => db.transaction(store, mode).objectStore(store));
const idbPutIn = (store, k, v) => idbTx(store, "readwrite").then((os) => new Promise((res, rej) => { const q = os.put(v, k); q.onsuccess = res; q.onerror = () => rej(q.error); }));
const idbGetIn = (store, k) => idbTx(store, "readonly").then((os) => new Promise((res, rej) => { const q = os.get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }));
const idbDelIn = (store, k) => idbTx(store, "readwrite").then((os) => new Promise((res, rej) => { const q = os.delete(k); q.onsuccess = res; q.onerror = () => rej(q.error); }));
const idbPut = (k, v) => idbPutIn("rom", k, v);
const idbGet = (k) => idbGetIn("rom", k);

async function romCacheEntries() {
  const os = await idbTx("romcache", "readonly");
  return new Promise((res) => {
    const out = [];
    os.openCursor().onsuccess = (e) => {
      const c = e.target.result;
      if (c) { out.push({ key: c.key, size: c.value.size, t: c.value.t, pin: !!c.value.pin }); c.continue(); }
      else res(out);
    };
  });
}
async function romCacheStats() {
  const e = await romCacheEntries().catch(() => []);
  return { count: e.length, bytes: e.reduce((n, x) => n + (x.size || 0), 0) };
}
// how many cached ROMs each console has, for the offline UI
async function romCacheBySys() {
  const e = await romCacheEntries().catch(() => []);
  const m = {};
  for (const x of e) { const s = String(x.key).split("/")[0]; m[s] = (m[s] || 0) + 1; }
  return m;
}
async function romCacheClear() {
  // Games taken with you (RV-36) stay; remove those from their own list.
  const keep = (await romCacheEntries().catch(() => [])).filter((x) => x.pin).map((x) => x.key);
  if (!keep.length) {
    const os = await idbTx("romcache", "readwrite");
    return new Promise((res) => { const q = os.clear(); q.onsuccess = res; q.onerror = res; });
  }
  for (const x of await romCacheEntries().catch(() => [])) if (!x.pin) await idbDelIn("romcache", x.key).catch(() => {});
}
// the service worker's EmulatorJS core-file cache (populated as you play)
async function ejsCacheStats() {
  try {
    const c = await caches.open("ssw-ejs");
    const keys = await c.keys();
    let bytes = 0;
    for (const k of keys) {
      const r = await c.match(k);
      const len = +(r && r.headers.get("content-length"));
      bytes += len || (r ? (await r.clone().blob()).size : 0);
    }
    return { count: keys.length, bytes };
  } catch { return { count: 0, bytes: 0 }; }
}
async function ejsCacheClear() {
  try { await caches.delete("ssw-ejs"); } catch { /* */ }
  navigator.serviceWorker?.controller?.postMessage("clear-ejs");
}
// pin a system's browse data so you can still navigate to it offline
async function warmOfflineData(sys) {
  if (!("caches" in window)) return;
  try {
    const c = await caches.open("ssw-data");
    for (const u of ["data/systems.json", `data/${sys}.json`, "data/collections.json", "data/franchises.json"]) {
      if (await c.match(u)) continue;
      const r = await fetch(u); if (r.ok) await c.put(u, r.clone());
    }
  } catch { /* */ }
}
// exposed for the native wrapper's offline UX
window.sswOfflineStats = async () => {
  const [rom, ejs] = await Promise.all([romCacheStats(), ejsCacheStats()]);
  return { rom, ejs, offlineReady: ejs.count > 2 };
};
// EJS_core value -> default libretro core (from EmulatorJS getCores(), stable channel)
const EJS_LIBRETRO = {
  nes: "fceumm", snes: "snes9x", gb: "gambatte", gba: "mgba", n64: "mupen64plus_next",
  nds: "melonds", segaMD: "genesis_plus_gx", segaMS: "smsplus", segaGG: "genesis_plus_gx",
  segaCD: "genesis_plus_gx", sega32x: "picodrive", pce: "mednafen_pce", pcfx: "mednafen_pcfx",
  atari2600: "stella2014", atari5200: "a5200", atari7800: "prosystem", lynx: "handy",
  jaguar: "virtualjaguar", ws: "mednafen_wswan", ngp: "mednafen_ngp", vb: "beetle_vb",
  coleco: "gearcoleco", c64: "vice_x64sc", vic20: "vice_xvic", plus4: "vice_xplus4",
  psx: "pcsx_rearmed", psp: "ppsspp", arcade: "fbneo", mame: "mame2003_plus", "3do": "opera", amiga: "puae",
  dos: "dosbox_pure",
};
// These cores exist only as threaded builds. The main page stays open so
// YouTube embeds keep working; DOS and PSP move to /player.html, which is
// the one document allowed to isolate itself.
const THREAD_SYS = new Set(["dos", "psp"]);
const onIsolatedPlayer = () => /\/player\.html$/i.test(location.pathname);
// libretro core names for every playable system — for the app's "download all cores" list
window.sswCores = async () => {
  await getSystems().catch(() => {});
  const cores = new Set();
  for (const s of (state.sys?.systems || [])) {
    if (!s.playable || !s.core) continue;
    cores.add(EJS_LIBRETRO[s.core] || s.core);
    for (const c of s.extraCores || []) cores.add(EJS_LIBRETRO[c] || c);
  }
  return [...cores].sort();
};
async function romCacheEvict(need) {
  const all = await romCacheEntries().catch(() => []);
  let total = all.reduce((n, x) => n + x.size, 0);
  // RV-36: games taken with you are never evicted (they still count).
  let items = all.filter((x) => !x.pin).sort((a, b) => a.t - b.t);
  while (total + need > ROM_CACHE_CAP && items.length) {
    const v = items.shift();
    await idbDelIn("romcache", v.key).catch(() => {});
    total -= v.size;
  }
}
// fetch a ROM, using the IndexedDB cache; onProgress(got,total,fromCache)
async function fetchRom(key, url, onProgress) {
  const hit = await idbGetIn("romcache", key).catch(() => null);
  if (hit && hit.blob) {
    const cachedSize = Number(hit.size) || hit.blob.size;
    if (cachedSize > 0 && hit.blob.size === cachedSize) {
      idbPutIn("romcache", key, { ...hit, size: cachedSize, t: Date.now() }).catch(() => {});
      onProgress && onProgress(cachedSize, cachedSize, true);
      return URL.createObjectURL(hit.blob);
    }
    // A cancelled or interrupted download must never be handed to EmulatorJS.
    // Remove it so the next launch gets a complete ROM from the server.
    await idbDelIn("romcache", key).catch(() => {});
  }
  const resp = await fetch(url);
  if (!resp.ok) throw new Error("HTTP " + resp.status);
  const total = +resp.headers.get("content-length") || 0;
  // Reading the stream manually has intermittently stalled before the final
  // chunk on larger N64 ROMs. Let Fetch assemble the body, then reject any
  // truncated response before it can be cached or booted.
  const blob = await resp.blob();
  if (!blob.size || (total && blob.size !== total)) {
    throw new Error(`Incomplete ROM download (${blob.size} / ${total || "unknown"} bytes)`);
  }
  onProgress && onProgress(blob.size, total || blob.size, false);
  if (blob.size <= ROM_CACHE_MAX_ITEM) {
    try { await romCacheEvict(blob.size); await idbPutIn("romcache", key, { blob, size: blob.size, t: Date.now() }); } catch { /* quota */ }
  }
  return URL.createObjectURL(blob);
}
// cache a ROM without producing an object URL (bulk "save for offline")
async function cacheRom(key, url) {
  if (await idbGetIn("romcache", key).catch(() => null)) return 0;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error("HTTP " + resp.status);
  const blob = await resp.blob();
  if (blob.size <= ROM_CACHE_MAX_ITEM) {
    await romCacheEvict(blob.size);
    await idbPutIn("romcache", key, { blob, size: blob.size, t: Date.now() });
  }
  return blob.size;
}
async function offlineDownload(sys, games) {
  const CAP = 500 * 1048576;
  let cancel = false, done = 0, bytes = 0;
  const bar = el("div", { className: "dl-bar" }, el("i"));
  const stat = el("div", { className: "hint", style: "margin:10px 0" });
  const o = el("div", { id: "help-overlay" },
    el("div", { className: "help-card", style: "min-width:320px" },
      el("h3", { textContent: `Saving ${sysName(sys)} for offline` }),
      el("p", { className: "hint", style: "margin:0 0 10px", textContent: "Downloads into your browser's ROM cache (1.5 GB, oldest evicted first). You can keep browsing." }),
      stat, bar,
      el("button", { className: "btn btn-ghost", style: "margin-top:12px", textContent: "Stop",
        onclick: () => { cancel = true; o.remove(); toast(`Saved ${done} games offline`); } })));
  uiRoot().append(o);
  await warmOfflineData(sys);
  const list = games.filter((g) => !/\.(chd|iso|cue|pbp|bin)$/i.test(g.file));
  for (const g of list) {
    if (cancel || bytes > CAP) break;
    const key = sys + "/" + g.file;
    const url = ROM_BASE + "rom/" + encodeURIComponent(sys) + "/" + g.file.split("/").map(encodeURIComponent).join("/");
    try { bytes += await cacheRom(key, url); } catch { /* skip */ }
    done++;
    stat.textContent = `${done} / ${list.length} · ${fmtBytes(bytes)}`;
    bar.firstChild.style.width = (done / list.length * 100).toFixed(1) + "%";
  }
  if (!cancel) { o.remove(); toast(`✅ ${sysName(sys)} saved for offline (${done} games, ${fmtBytes(bytes)})`); }
}
// ---- RV-36: take a game with you ------------------------------------------
// "Take with you" keeps a browser game playable with no connection: the ROM
// (pinned, never evicted), the emulator files, its BIOS, the console's browse
// data and the newest game save from the server. Saves made away from home
// are kept here too and sent back once the server answers; if the server's
// copy also changed meanwhile, you pick which one wins (the other is kept as
// a backup under ⟲ Restore game save, the server keeps the last five).
const carryKeyOf = (sys, file) => sys + "/" + file;
const carryGet = (sys, file) => idbGetIn("carry", carryKeyOf(sys, file)).catch(() => null);
const carryPut = (rec) => idbPutIn("carry", carryKeyOf(rec.sys, rec.file), rec);
async function carryAll() {
  try {
    const os = await idbTx("carry", "readonly");
    return await new Promise((res) => {
      const out = [];
      os.openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { out.push(c.value); c.continue(); } else res(out); };
    });
  } catch { return []; }
}
// An all-0x00 / all-0xFF save is what a core writes before the game ever
// saved: never treat it as a save to keep or upload.
const srmBlank = (u8) => { if (!u8?.length) return true; const f = u8[0]; if (f !== 0 && f !== 255) return false; for (let i = 1; i < u8.length; i++) if (u8[i] !== f) return false; return true; };
const carryHash = (u8) => { let h = 2166136261; for (let i = 0; i < u8.length; i++) h = Math.imul(h ^ u8[i], 16777619); return `${u8.length}:${h >>> 0}`; };
const carrySrmUrl = (sys, file, v) => stateKey(sys, file) + "?kind=srm" + (v ? "&v=" + v : "");
// Newest server version of the game save: {v} (0 = none). Throws when offline.
async function carryNewest(sys, file) {
  const r = await fetch(carrySrmUrl(sys, file), { method: "HEAD", headers: { ...tokenHdr(), ...authHdr() }, cache: "no-store" });
  if (r.status === 404) return { v: 0 };
  if (!r.ok) throw new Error("HTTP " + r.status);
  return { v: Number(r.headers.get("x-srm-version")) || 0 };
}
async function carryDownloadSrm(sys, file) {
  const r = await fetch(carrySrmUrl(sys, file), { headers: { ...tokenHdr(), ...authHdr() }, cache: "no-store" });
  if (r.status === 404) return { v: 0, bytes: null };
  if (!r.ok) throw new Error("HTTP " + r.status);
  return { v: Number(r.headers.get("x-srm-version")) || 0, bytes: new Uint8Array(await r.arrayBuffer()) };
}
async function carryUploadSrm(sys, file, u8) {
  const r = await fetch(carrySrmUrl(sys, file), { method: "PUT", headers: { "content-type": "application/octet-stream", ...tokenHdr(), ...authHdr() }, body: u8 });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return (await r.json().catch(() => ({}))).v || 0;
}
function carryEmuFiles(core) {
  const cn = EJS_LIBRETRO[core] || core;
  return ["loader.js", "emulator.min.js", "emulator.min.css", "localization/en-US.json", "compression/extract7z.js",
    "compression/extractzip.js", `cores/reports/${cn}.json`, `cores/${cn}-wasm.data`, `cores/${cn}-legacy-wasm.data`]
    .map((f) => "/emulatorjs/" + f);
}
async function takeWithYou(sys, g) {
  const file = g.file, name = catalogDisplayName(g);
  let stop = false;
  const bar = el("div", { className: "dl-bar" }, el("i"));
  const stat = el("div", { className: "hint", style: "margin:10px 0" }, "Getting ready…");
  const o = el("div", { id: "help-overlay" }, el("div", { className: "help-card", style: "min-width:300px" },
    el("h3", { textContent: `Taking ${name} with you` }),
    el("p", { className: "hint", style: "margin:0 0 8px", textContent: "The game, its emulator and your game save are kept in this browser so it plays with no connection." }),
    stat, bar, el("button", { className: "btn btn-ghost", style: "margin-top:12px", textContent: "Cancel", onclick: () => { stop = true; o.remove(); } })));
  uiRoot().append(o);
  const step = (txt, pct) => { stat.textContent = txt; bar.firstChild.style.width = pct + "%"; };
  try {
    try { await navigator.storage?.persist?.(); } catch { /* best effort */ }
    await getSystems().catch(() => {});
    const m = meta(sys);
    let core = m.core || EXT_CORE[file.split(".").pop().toLowerCase()];
    const gameCore = await gameCoreFor(sys, file).catch(() => null);
    if (gameCore) core = gameCore;
    if (!core) throw new Error("this console has no browser emulator");
    step("Downloading the game…", 5);
    const key = carryKeyOf(sys, file);
    const hit = await idbGetIn("romcache", key).catch(() => null);
    let size = hit?.blob?.size || 0;
    if (!hit?.blob || hit.blob.size !== (Number(hit.size) || hit.blob.size)) {
      const resp = await fetch(ROM_BASE + "rom/" + encodeURIComponent(sys) + "/" + file.split("/").map(encodeURIComponent).join("/"));
      if (!resp.ok) throw new Error("the game download failed (HTTP " + resp.status + ")");
      const blob = await resp.blob();
      if (blob.size > ROM_CACHE_MAX_ITEM) throw new Error(`the game is too big to keep (${fmtBytes(blob.size)})`);
      if (stop) return;
      await romCacheEvict(blob.size);
      await idbPutIn("romcache", key, { blob, size: blob.size, t: Date.now(), pin: true });
      size = blob.size;
    } else await idbPutIn("romcache", key, { ...hit, t: Date.now(), pin: true });
    if (stop) return;
    step("Getting the emulator…", 45);
    const files = carryEmuFiles(core);
    for (const [i, u] of files.entries()) {
      if (stop) return;
      await fetch(u).catch(() => null);           // through the service worker, which keeps it
      step("Getting the emulator…", 45 + Math.round((i + 1) / files.length * 30));
    }
    if (m.bios && "caches" in window) {
      const arcade = ARCADE_CORES.has(core);
      const u = ROM_BASE + "bios/" + encodeURIComponent(m.bios) + (arcade && /\.zip$/i.test(m.bios) ? "?wrap=1" : "");
      const r = await fetch(u).catch(() => null);
      if (r?.ok) await (await caches.open("ssw-carry")).put(u, r);
    }
    await warmOfflineData(sys);
    step("Getting your game save…", 85);
    const old = await carryGet(sys, file);
    const srv = await carryDownloadSrm(sys, file).catch(() => ({ v: 0, bytes: null }));
    if (stop) return;
    await carryPut({ sys, file, name, img: g.img || "", core, size, at: Date.now(),
      baseV: srv.v, srm: srv.bytes, local: old?.local || null, localHash: old?.localHash || "", localAt: old?.localAt || 0,
      // The server copy only fills a device with no save of its own (carrySeed);
      // a save already here may be newer than its last backup.
      dirty: !!old?.dirty, useServer: false, seeded: false });
    step("Ready", 100);
    o.remove();
    toast(`📥 ${name} is with you${srv.bytes ? " (game save included)" : ""}. It plays with no connection.`);
  } catch (e) {
    o.remove();
    toast(`Couldn't take it with you: ${e?.message || "server unavailable"}`);
  }
}
async function carryRemove(sys, file) {
  const rec = await carryGet(sys, file);
  if (rec?.dirty && !(await carrySync({ only: carryKeyOf(sys, file) }))) {
    if (!confirm("This game's latest save hasn't reached the server yet. Remove it from your offline games anyway? The save stays in this browser's emulator.")) return false;
  }
  await idbDelIn("carry", carryKeyOf(sys, file)).catch(() => {});
  const hit = await idbGetIn("romcache", carryKeyOf(sys, file)).catch(() => null);
  if (hit) await idbPutIn("romcache", carryKeyOf(sys, file), { ...hit, pin: false }).catch(() => {});
  return true;
}
// Player hooks. Start: a fresh device gets the kept save; "keep the
// server's" (conflict) replaces the local one once.
function carrySeed(sys, file) {
  carryGet(sys, file).then((rec) => {
    const gm = window.EJS_emulator?.gameManager;
    if (!rec || !gm?.FS || typeof gm.getSaveFilePath !== "function") return;
    const path = gm.getSaveFilePath();
    const exists = gm.FS.analyzePath(path).exists;
    let blank = true;
    try { blank = !exists || srmBlank(gm.FS.readFile(path)); } catch { /* unreadable = none */ }
    const bytes = rec.useServer ? rec.srm : (blank ? (rec.local || rec.srm) : null);
    if (!bytes || !bytes.length) { if (rec.useServer) { rec.useServer = false; carryPut(rec).catch(() => {}); } return; }
    let cp = "";
    for (const part of path.split("/").slice(0, -1)) { if (!part) continue; cp += "/" + part; if (!gm.FS.analyzePath(cp).exists) gm.FS.mkdir(cp); }
    if (exists) gm.FS.unlink(path);
    gm.FS.writeFile(path, bytes);
    gm.loadSaveFiles?.();
    gm.restart?.();
    rec.useServer = false; rec.seeded = true;
    carryPut(rec).catch(() => {});
    toast("Game save loaded from your offline copy");
  }).catch(() => {});
}
// Game saves follow the player between devices (browser games not taken
// offline; those go through carrySeed). This device remembers the newest
// server version it has seen per game (LS srmSeen). On start:
//  - no save here yet -> load the PC's newest, no question (nothing to lose);
//  - a different save here and the PC got a newer one since -> ask; the save
//    being replaced is uploaded first, so it stays in the restore list.
const srmSeen = (sys, file, v) => {
  const all = LS.get("srmSeen") || {}, k = `${sys}/${file}`;
  if (v === undefined) return all[k] || 0;
  if (v > (all[k] || 0)) { all[k] = v; const keys = Object.keys(all); if (keys.length > 400) delete all[keys[0]]; LS.set("srmSeen", all); }
};
function srmWriteToCore(gm, bytes) {
  const path = gm.getSaveFilePath();
  let cp = "";
  for (const part of path.split("/").slice(0, -1)) { if (!part) continue; cp += "/" + part; if (!gm.FS.analyzePath(cp).exists) gm.FS.mkdir(cp); }
  if (gm.FS.analyzePath(path).exists) gm.FS.unlink(path);
  gm.FS.writeFile(path, bytes);
  gm.loadSaveFiles?.();
  gm.restart?.();
}
function srmAskNewer(name, v) {
  return new Promise((done) => {
    const when = new Date(v).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    const dlg = el("dialog", { className: "stream-dialog srm-follow" });
    const pick = (x) => { if (!dlg.isConnected) return; dlg.close(); dlg.remove(); done(x); };
    dlg.__pick = pick;
    dlg.append(el("h2", { textContent: name }),
      el("p", { textContent: `There's a newer game save on the PC (${when}), probably from another device. Use it?` }),
      el("p", { className: "hint", textContent: "The save on this device is backed up first: ⟲ Restore game save brings it back." }),
      el("div", { className: "stream-actions" },
        el("button", { type: "button", className: "btn", textContent: "Use the newer save", onclick: () => pick(true) }),
        el("button", { type: "button", className: "btn btn-ghost", textContent: "Keep this one", onclick: () => pick(false) })));
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); pick(false); });
    document.body.append(dlg);
    dlg.showModal();
  });
}
// While this runs, the player's own backups wait (srmFollowBusy): a device
// reopening a game would otherwise upload its older save at once, burying a
// newer one from another device, and a fresh N64/PS1/DS save (a formatted,
// non-blank memory card) would become "the newest".
let srmFollowBusy = false;
function srmFollow(sys, file, name) {
  srmFollowBusy = true;
  return srmFollowRun(sys, file, name).catch(() => {}).finally(() => { srmFollowBusy = false; });
}
async function srmFollowRun(sys, file, name) {
  if (!AUTH.user || NP.role === "guest" || window.__inNetplay) return;
  if (await carryGet(sys, file).catch(() => null)) return;     // RV-36 handles kept games
  const gm = window.EJS_emulator?.gameManager;
  if (!gm?.FS || typeof gm.getSaveFilePath !== "function") return;
  const srv = await carryDownloadSrm(sys, file).catch(() => null);
  if (!srv?.bytes?.length || srmBlank(srv.bytes)) return;
  let local = null;
  try { const p = gm.getSaveFilePath(); if (gm.FS.analyzePath(p).exists) local = gm.FS.readFile(p); } catch { /* */ }
  const t = new Date(srv.v).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  if (!local || srmBlank(local)) {
    srmWriteToCore(gm, srv.bytes); srmSeen(sys, file, srv.v);
    toast(`Game save from ${t} loaded from the PC`);
    return;
  }
  if (carryHash(local) === carryHash(srv.bytes) || srv.v <= srmSeen(sys, file)) { srmSeen(sys, file, srv.v); return; }
  const use = await srmAskNewer(name || file, srv.v);
  if (window.EJS_emulator?.gameManager !== gm) return;          // left the game meanwhile
  if (use === null) return;                                      // left the game: ask next time
  if (use) {
    try { const cur = gm.getSaveFile(true); if (cur?.length && !srmBlank(cur)) await carryUploadSrm(sys, file, cur); }
    catch { toast("Couldn't back up this device's save first, so nothing changed"); return; }
    const again = await carryDownloadSrm(sys, file).catch(() => null);   // our backup is newest now
    srmWriteToCore(gm, srv.bytes);
    if (again?.v) srmSeen(sys, file, again.v);
    toast(`Game save from ${t} loaded`);
  } else srmSeen(sys, file, srv.v);
}
// Every game save EmulatorJS writes (every 30 s) is also kept with the game.
function carryNote(sys, file, u8) {
  if (!u8?.length || NP.role === "guest" || srmBlank(u8)) return;
  carryGet(sys, file).then((rec) => {
    if (!rec) return;
    const h = carryHash(u8);
    if (h === rec.localHash) return;
    Object.assign(rec, { local: new Uint8Array(u8), localHash: h, localAt: Date.now(), dirty: true });
    return carryPut(rec);
  }).catch(() => {});
}
// The player's own backup reached the server: that version is now the base.
function carrySynced(sys, file, v, u8) {
  if (!v) return;
  carryGet(sys, file).then((rec) => {
    if (!rec) return;
    rec.baseV = v;
    if (u8 && rec.localHash === carryHash(u8)) rec.dirty = false;
    return carryPut(rec);
  }).catch(() => {});
}
function carryAsk(rec, serverV) {
  return new Promise((done) => {
    const t = (ms) => new Date(ms).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    const dlg = el("dialog", { className: "stream-dialog" });
    const pick = (v) => { dlg.close(); dlg.remove(); done(v); };
    dlg.append(el("h2", { textContent: rec.name }),
      el("p", { textContent: `The game save changed on this device (${t(rec.localAt)}) and on the server (${t(serverV)}). Which one do you keep?` }),
      el("p", { className: "hint", textContent: "The other one is kept as a backup: ⟲ Restore game save in the game's save menu." }),
      el("div", { className: "stream-actions" },
        el("button", { type: "button", className: "btn", textContent: "Keep this device's", onclick: () => pick("local") }),
        el("button", { type: "button", className: "btn btn-ghost", textContent: "Keep the server's", onclick: () => pick("server") }),
        el("button", { type: "button", className: "btn btn-ghost", textContent: "Later", onclick: () => pick(null) })));
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); pick(null); });
    document.body.append(dlg);
    dlg.showModal();
  });
}
let carrySyncing = null;
// Send kept saves back and refresh kept server copies. true = all in sync.
function carrySync({ only } = {}) {
  if (carrySyncing) return carrySyncing;
  carrySyncing = (async () => {
    let clean = true;
    for (const rec of await carryAll()) {
      if (only && carryKeyOf(rec.sys, rec.file) !== only) continue;
      if (window.__emuUp && location.hash.includes(encodeURIComponent(rec.file))) continue;   // the player handles it
      let newest;
      try { newest = await carryNewest(rec.sys, rec.file); } catch { return false; }   // offline: try later
      try {
        if (rec.dirty && rec.local) {
          let choice = "local";
          if (newest.v > (rec.baseV || 0)) choice = await carryAsk(rec, newest.v);
          if (!choice) { clean = false; continue; }
          if (choice === "local") rec.baseV = await carryUploadSrm(rec.sys, rec.file, rec.local);
          else {
            const srv = await carryDownloadSrm(rec.sys, rec.file);
            await carryUploadSrm(rec.sys, rec.file, rec.local);           // this device's copy becomes a backup
            const vv = await carryUploadSrm(rec.sys, rec.file, srv.bytes);   // the server's stays newest
            Object.assign(rec, { srm: srv.bytes, baseV: vv, useServer: true, local: null, localHash: "" });
          }
          rec.dirty = false;
          await carryPut(rec);
        } else if (newest.v > (rec.baseV || 0)) {
          const srv = await carryDownloadSrm(rec.sys, rec.file);       // played elsewhere: keep the newer copy
          Object.assign(rec, { srm: srv.bytes, baseV: srv.v, useServer: !!srv.bytes });
          await carryPut(rec);
        }
      } catch { clean = false; }
    }
    return clean;
  })().finally(() => { carrySyncing = null; });
  return carrySyncing;
}
addEventListener("online", () => { carrySync().catch(() => {}); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && navigator.onLine) carrySync().catch(() => {}); });
setTimeout(() => { carrySync().catch(() => {}); }, 6000);
function carryPanel(sys, g) {
  const box = el("div", { className: "pane carry-pane" });
  const draw = async () => {
    const rec = await carryGet(sys, g.file);
    if (!rec) {
      box.replaceChildren(el("button", { type: "button", className: "btn btn-ghost", textContent: "📥 Take with you",
        title: "Keep this game and its save on this device to play with no connection",
        onclick: async () => { await takeWithYou(sys, g); draw(); } }),
        el("span", { className: "hint", textContent: " Plays with no connection; the save syncs when you're back." }));
      return;
    }
    const status = rec.dirty ? "save waiting to sync" : "save in sync";
    box.replaceChildren(el("span", { textContent: `📥 With you · ${status}` }), " ",
      el("button", { type: "button", className: "btn btn-ghost", textContent: "Remove", onclick: async () => { if (await carryRemove(sys, g.file)) draw(); } }));
  };
  draw();
  return box;
}
const fmtBytes = (n) => !n ? "0 KB"
  : n >= 1073741824 ? (n / 1073741824).toFixed(1) + " GB"
  : n >= 1048576 ? Math.round(n / 1048576) + " MB"
  : Math.max(1, Math.round(n / 1024)) + " KB";

// file extension -> EmulatorJS system (EJS_core) for uploaded ROMs
const EXT_CORE = {
  nes: "nes", fds: "nes", unf: "nes", sfc: "snes", smc: "snes", fig: "snes",
  bs: "snes", swc: "snes",
  gb: "gb", gbc: "gb", gba: "gba", srl: "gba", n64: "n64", z64: "n64", v64: "n64",
  md: "segaMD", gen: "segaMD", smd: "segaMD", sms: "segaMS", "32x": "sega32x",
  gg: "segaGG", sg: "segaMS", pce: "pce", sgx: "pce", a26: "atari2600", a52: "atari5200",
  a78: "atari7800", lnx: "lynx", j64: "jaguar", jag: "jaguar", ws: "ws", wsc: "ws",
  ngp: "ngp", ngc: "ngp", vb: "vb", col: "coleco", "int": "coleco",
  d64: "c64", t64: "c64", crt: "c64", prg: "c64",
  iso: "psx", cue: "psx", chd: "psx", pbp: "psx", bin: "psx", zip: "arcade",
};
async function startUpload(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  const core = EXT_CORE[ext];
  if (!core) { alert("Unsupported ROM type: ." + ext); return; }
  await idbPut("upload", { name: file.name, core, blob: file });
  location.hash = `#/play/upload/${encodeURIComponent(file.name)}`;
}

const stateKey = (sys, file) => STATE_BASE + encodeURIComponent(sys) + "/" + file.split("/").map(encodeURIComponent).join("/");

// RV-18 (3.140): in the Android app the emulator's Web Audio output stayed
// silent on the owner's S24 while <video> sound played fine. In the app, send
// the game's audio through a MediaStream into a hidden <audio> element (the
// path video uses) instead of the Web Audio output. Pref appAudio: "media"
// (default in the app) or "direct" (the normal Web Audio output).
let APP_AUDIO_EL = null;
function installAppAudioRoute() {
  if (!IN_APP || window.__sswAudioRoute) return;
  if (prefs().appAudio !== "media") return;   // 3.141: opt-in only (the S24 silence was the saved EJS mute)
  const Orig = window.AudioContext || window.webkitAudioContext;
  if (!Orig || !Orig.prototype.createMediaStreamDestination) return;
  window.__sswAudioRoute = true;
  function Routed(...args) {
    const ctx = new Orig(...args);
    try {
      const msd = ctx.createMediaStreamDestination();
      Object.defineProperty(ctx, "destination", { value: msd, configurable: true });
      const out = document.createElement("audio");          // one per context
      out.className = "ssw-ctx-audio"; out.autoplay = true; out.hidden = true;
      document.body.append(out);
      out.srcObject = msd.stream;
      APP_AUDIO_EL = out; ctx.__sswOut = out;
      const kick = () => out.play().catch(() => {});
      kick();
      document.addEventListener("pointerdown", kick, { once: true, capture: true });
      ctx.__sswRouted = true;
    } catch { /* keep the normal output */ }
    return ctx;
  }
  Routed.prototype = Orig.prototype;
  window.AudioContext = Routed;
  if (window.webkitAudioContext) window.webkitAudioContext = Routed;
}
// RV-18 (3.141): the real cause on the owner's S24. EmulatorJS saves its
// speaker button state in localStorage "ejs-settings" {volume, muted} and
// applies it to EVERY game; one mute tap in the app silenced all consoles
// for good (the phone's browser has separate storage, so it had sound).
// Every game now starts unmuted at a sane volume; muting mid-game still works.
function unmuteEjsSettings() {
  try {
    const raw = localStorage.getItem("ejs-settings");
    if (!raw) return;
    const st = JSON.parse(raw);
    const vol = typeof st.volume === "number" && st.volume > 0.05 ? st.volume : 0.5;
    if (st.muted === true || st.volume !== vol) {
      localStorage.setItem("ejs-settings", JSON.stringify({ ...st, muted: false, volume: vol }));
      if (st.muted === true) setTimeout(() => toast("Game sound was muted — turned it back on 🔊"), 4000);
    }
  } catch { /* */ }
}
// RV-18: a "No sound" report carries a short audio check from the device, so
// a phone-only silence can be traced (engine running? signal present? which
// WebView?) without a debugger on the phone.
async function soundDiag() {
  const d = { app: IN_APP, ua: navigator.userAgent.slice(0, 160), vis: document.visibilityState };
  try {
    const em = window.EJS_emulator, ctx = em?.Module?.AL?.currentCtx, ac = ctx?.audioCtx;
    d.started = !!em?.started; d.core = window.EJS_core; d.vol = em?.volume; d.muted = em?.muted;
    if (!ac) { d.al = "none"; return d; }
    d.state = ac.state; d.rate = ac.sampleRate; d.outLat = +(ac.outputLatency || 0).toFixed(3); d.baseLat = +(ac.baseLatency || 0).toFixed(3);
    d.gain = ctx.gain?.gain?.value;
    d.route = ac.__sswRouted ? "media" : "direct";
    const o = ac.__sswOut; if (o) d.audioEl = { paused: o.paused, muted: o.muted, vol: o.volume, ready: o.readyState };
    const srcs = Object.values(ctx.sources || {});
    d.srcs = srcs.map((x) => `${x.state}:${x.bufQueue?.length ?? "?"}`).join(",");
    if (ac.state !== "running") { try { await ac.resume(); } catch { /* */ } d.stateAfterResume = ac.state; }
    const an = ac.createAnalyser(); an.fftSize = 2048; ctx.gain.connect(an);
    let peak = 0; const buf = new Float32Array(2048); const t0 = ac.currentTime;
    for (let i = 0; i < 30; i++) { an.getFloatTimeDomainData(buf); for (const v of buf) peak = Math.max(peak, Math.abs(v)); await new Promise((r) => setTimeout(r, 50)); }
    try { ctx.gain.disconnect(an); } catch { /* */ }
    d.peak = +peak.toFixed(4); d.clockAdvanced = +(ac.currentTime - t0).toFixed(2);
    d.sinkId = typeof ac.sinkId === "string" ? ac.sinkId || "default" : typeof ac.sinkId;
  } catch (e) { d.err = String(e).slice(0, 120); }
  return d;
}
function reportGame(sys, file, name) {
  const opts = ["Won't boot / black screen", "Crashes while playing", "Graphics glitches",
    "No sound", "Wrong / missing BIOS", "Controls don't work", "Missing / incorrect cover", "Incorrect title / game details"];
  const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } },
    el("div", { className: "help-card" },
      el("h3", { textContent: "Report a problem" }),
      el("p", { className: "hint", style: "margin:0 0 12px", textContent: name }),
      ...opts.map((label) => el("button", { className: "btn btn-ghost", textContent: label, style: "display:block;width:100%;margin:6px 0;text-align:left",
        onclick: async () => {
          o.remove();
          try {
            const diag = label === "No sound" ? await soundDiag() : undefined;
            const response = await fetch(`${API}/report`, { method: "POST", headers: { "content-type": "application/json", ...tokenHdr() },
              body: JSON.stringify({ sys, file, name, issue: label, diag }) });
            if (!response.ok) throw new Error("Report rejected");
            toast("Thanks — logged it 👍");
          } catch { toast("Couldn't send the report"); }
        } })),
      el("button", { className: "btn btn-ghost", style: "margin-top:8px", textContent: "Cancel", onclick: () => o.remove() })));
  uiRoot().append(o);
}
const tokenHdr = () => { const t = LS.get("token", ""); return t ? { "x-ssw-token": t } : {}; };

async function routePlayGame(sys, romParam, resume = false) {
  speedReset();
  for (const v of PREVIEW_VIDS) { try { if (v.__unlock) document.removeEventListener("pointerdown", v.__unlock); v.pause(); } catch { /* */ } }
  if (sys !== "upload" && STREAM_SYSTEMS.some((s) => s.id === sys)) {
    const from = location.hash;
    await getSystems().catch(() => {});
    if (location.hash !== from) return;
    if (!meta(sys).playable) {
      const launchFile = await preparedStreamFile(sys, romParam);
      if (location.hash !== from) return;
      if (launchFile) {
        const next = launchHref(sys, launchFile, false, true);
        if (next && location.hash !== next) location.replace(next);
        return;
      }
      ++state.render;
      document.title = `${sysName(sys)} — RetroVerse`;
      view.replaceChildren(el("section", { className: "pane center" },
        el("h1", { textContent: "This copy is not prepared" }),
        el("p", { role: "alert", textContent: "This catalog copy is not prepared for streaming." }),
        el("a", { className: "btn btn-primary", href: `#/stream/${encodeURIComponent(sys)}`, textContent: "Prepared streams" })));
      return;
    }
  }
  ++state.render;
  // The app announces its native emulators once the page has loaded; a game
  // opened before that (a deep link, a quick tap) must wait for the list, or
  // it fell through to the browser player / the "isolate" error below.
  if (IN_APP && window.SSNative && !window.__sswNative) {
    await new Promise((ok) => {
      const t = setTimeout(ok, 3000);
      window.addEventListener("ssw-native-ready", () => { clearTimeout(t); ok(); }, { once: true });
    });
  }
  // The app's native player runs PSP and DOS itself, so page isolation
  // only matters for the browser player.
  const nativeWill = IN_APP && window.SSNative && (window.__sswNative || []).includes(sys) && prefs().nativePlayer !== false
    && sessionStorage.getItem("ssw-native-skip") === null;
  if (THREAD_SYS.has(sys) && !window.crossOriginIsolated && !nativeWill) {
    document.title = `${sysName(sys)} — RetroVerse`;
    view.replaceChildren(el("section", { className: "pane center" },
      el("h1", { textContent: sysName(sys) }),
      el("p", { textContent: IN_APP ? "Update the RetroVerse app to play DOS and PSP games: the new version runs them in its own player." : "DOS and PSP run in Chrome, Edge, or the RetroVerse app. This browser can't isolate the player page, so the core won't start." }),
      el("a", { className: "btn btn-primary", href: "#/play", textContent: "Back to Play" })));
    return;
  }
  if (window.__emuUp) { location.reload(); return; }
  window.__emuUp = true;
  document.documentElement.classList.add("playing");
  let pausedForGame = false;
  if (MP.ai && !MP.ai.paused) { MP.ai.pause(); pausedForGame = true; toast("Music paused for the game"); }
  const loadEl = el("div", { className: "player-load", id: "player-load" }, "Booting emulator…");
  const saveBtn = el("button", { className: "pbtn", id: "cloud-save", textContent: "☁ Save", title: "Save state (right-click / long-press to name a slot)", hidden: true });
  const saveAsBtn = el("button", { className: "pbtn", id: "cloud-save-as", textContent: "＋", title: "Save to a named slot", hidden: true });
  const loadBtn = el("button", { className: "pbtn", id: "cloud-load", textContent: "☁ Load", title: "Load a save slot", hidden: true });
  const ctrlBtn = el("button", { className: "pbtn", id: "ctrl-btn", textContent: "Input settings", title: "Controller, keyboard and touch-pad settings", hidden: true });
  const raBtn = el("button", { className: "pbtn", id: "ra-btn", textContent: "🏆 Achievements", title: "RetroAchievements settings", hidden: true });
  const gfxBtn = el("button", { className: "pbtn", id: "gfx-btn", textContent: "🖼 Graphics", title: "Per-console graphics filter", hidden: true });
  const chatBtn = el("button", { className: "pbtn", id: "chat-btn", textContent: "💬 Chat & party", title: "Party chat, voice call and watch invites", hidden: true });
  const watchBtn = el("button", { className: "pbtn", id: "watch-btn", textContent: "Watch", title: "Start a watch party — others on the tailnet can spectate", hidden: true });
  const noteBtn = el("button", { className: "note-chip", textContent: "Note", title: "Tips for this game", hidden: true });
  const npBtn = el("button", { className: "pbtn", id: "np-btn", textContent: "Netplay", title: "Host or join a netplay room for this game", hidden: true });
  const syncBtn = el("button", { className: "pbtn", id: "np-sync-btn", textContent: "Sync", title: "Force both players onto this screen (host only)", hidden: true });
  const invBtn = el("button", { className: "pbtn", id: "inv-btn", textContent: "Invite", title: "Invite someone who's online", hidden: true });
  const npOpenBtn = el("button", { className: "pbtn np-menu-action", textContent: "Room & connection", title: "Open netplay room controls" });
  const npMenu = el("div", { className: "np-menu", hidden: true }, npOpenBtn, invBtn, watchBtn, syncBtn);
  const npGroup = el("div", { className: "player-control-group np-group" }, npBtn, npMenu);
  const saveMenuBtn = el("button", { className: "pbtn save-menu-btn", textContent: "☁ Saves", title: "Save and load cloud states" });
  const saveMenu = el("div", { className: "save-menu", hidden: true }, saveBtn, saveAsBtn, loadBtn);
  const saveGroup = el("div", { className: "player-control-group save-group", role: "group", ariaLabel: "Save controls" }, saveMenuBtn, saveMenu);
  const shotBtn = el("button", { className: "pbtn", id: "shot-btn", textContent: "📷 Screenshot", title: "Save what's on screen to your screenshots", hidden: true });
  const clipBtn = el("button", { className: "pbtn", id: "clip-btn", textContent: "🎬 Clips", title: "Keep the last 30 seconds; tap again to save them", hidden: true });
  const flagBtn = el("button", { className: "pbtn", id: "flag-btn", textContent: "⚑ Report", title: "Report a problem with this game" });
  // EJS's native fullscreen button is a dead no-op in-app (see EJS_Buttons
  // above) — this is the working replacement, always reachable here even
  // while the top bar (not just the collapsed FABs) is open.
  const rotateBtn = el("button", { className: "pbtn", id: "rotate-btn", textContent: "🔄 Rotate screen", title: "Switch between landscape and portrait", hidden: !IN_APP,
    onclick: () => { moreMenu.hidden = true; setLandscape(!landNow()); } });
  const moreBtn = el("button", { className: "pbtn more-menu-btn", textContent: "⋯", title: "More controls" });
  const cheatBtn = el("button", { className: "pbtn", id: "cheat-btn", textContent: "🎯 Cheats", title: "Cheat codes for this game (all off until you switch one on)", hidden: true });
  const moreMenu = el("div", { className: "more-menu", hidden: true }, shotBtn, clipBtn, cheatBtn, ctrlBtn, rotateBtn, gfxBtn, raBtn, chatBtn, noteBtn, flagBtn);
  const moreGroup = el("div", { className: "player-control-group more-group" }, moreBtn, moreMenu);
  // 3.183: one game menu instead of three dropdowns that opened in different
  // places, sat under the touch pad and stayed open when the game was tapped
  // (EmulatorJS swallows those taps). The old menus live inside it as
  // sections; setting any of them .hidden = true now closes the whole menu,
  // so every existing handler keeps working.
  const menuBtn = el("button", { type: "button", className: "pbtn game-menu-btn", textContent: "☰ Menu", title: "Saves, multiplayer and more" });
  menuBtn.setAttribute("aria-haspopup", "dialog"); menuBtn.setAttribute("aria-expanded", "false");
  const menuSec = (title, menu) => el("section", { className: "game-menu-sec" }, el("h3", { textContent: title }), menu);
  const saveSec = menuSec("Saves", saveMenu), npSec = menuSec("Play together", npMenu), moreSec = menuSec("More", moreMenu);
  const gameMenu = el("div", { className: "game-menu", hidden: true, role: "dialog", ariaLabel: "Game menu" },
    el("div", { className: "game-menu-panel" },
      el("div", { className: "game-menu-head" },
        el("button", { type: "button", className: "pbtn game-menu-exit", textContent: "‹ Exit game", onclick: (e) => { e.preventDefault(); e.stopPropagation(); closeGameMenu(); exitPlayer(); } }),
        el("strong", { textContent: "Game menu" }),
        el("button", { type: "button", className: "pbtn game-menu-close", textContent: "✕ Close", onclick: (e) => { e.stopPropagation(); closeGameMenu(); } })),
      el("div", { className: "game-menu-body" }, saveSec, npSec, moreSec)));
  function closeGameMenu() { gameMenu.hidden = true; menuBtn.setAttribute("aria-expanded", "false"); }
  function openGameMenu() {
    saveSec.hidden = saveMenuBtn.hidden; npSec.hidden = npBtn.hidden;
    gameMenu.hidden = false; menuBtn.setAttribute("aria-expanded", "true");
    gameMenu.querySelector(".game-menu-body .pbtn:not([hidden])")?.focus({ preventScroll: true });
  }
  for (const m of [saveMenu, npMenu, moreMenu]) {
    m.hidden = false;
    Object.defineProperty(m, "hidden", { configurable: true, get: () => gameMenu.hidden, set: (v) => { if (v) closeGameMenu(); else openGameMenu(); } });
  }
  menuBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); if (gameMenu.hidden) openGameMenu(); else closeGameMenu(); };
  // Choosing any item closes the menu (after its own handler has run).
  gameMenu.querySelector(".game-menu-body").addEventListener("click", (e) => { if (e.target.closest(".pbtn")) setTimeout(closeGameMenu, 0); });
  // Tap the dimmed area around the panel: close.
  gameMenu.addEventListener("pointerdown", (e) => { if (e.target === gameMenu) { e.preventDefault(); e.stopPropagation(); closeGameMenu(); } });
  const menuKeys = (e) => {
    if (!gameMenu.isConnected) { document.removeEventListener("keydown", menuKeys, true); return; }
    if (e.key === "Escape" && !gameMenu.hidden) { e.preventDefault(); e.stopPropagation(); closeGameMenu(); }
  };
  document.addEventListener("keydown", menuKeys, true);
  if (sys !== "upload") flagBtn.onclick = () => reportGame(sys, file, romName);
  else flagBtn.hidden = true;
  const shell = el("div", { className: "player" + (IN_APP ? " in-app-player" : "") },
    el("div", { className: "player-chrome" },
      el("div", { className: "player-bar" },
        el("button", { type: "button", className: "pbtn exit", textContent: "‹ Exit", onclick: (e) => { e.preventDefault(); exitPlayer(); } }),
        el("div", { className: "title", id: "player-title", textContent: "Loading…" }),
        menuBtn)),
    el("div", { className: "player-stage" },
      el("div", { id: "game" }), loadEl),
    gameMenu);
  if (IN_APP) {
    const hideChrome = () => { shell.classList.remove("show-chrome"); syncEjsMenuBar(); };
    let hideT;
    const showChrome = () => {
      shell.classList.add("show-chrome");
      clearTimeout(hideT);
      hideT = setTimeout(hideChrome, 5000);
      syncEjsMenuBar();
    };
    window.__sswShowChrome = showChrome;
    shell.append(
      el("button", { type: "button", className: "fab-exit", textContent: "‹", title: "Exit game",
        onclick: (e) => { e.preventDefault(); e.stopPropagation(); exitPlayer(); } }),
      // Same button opens AND closes the toolbar now — was open-only, so the
      // only way to dismiss it early was to wait out the 5s auto-hide.
      el("button", { type: "button", className: "chrome-peek", title: "Show or hide controls",
        // 3.183: one tap opens the game menu (was: slide down a bar, then
        // open a dropdown from it).
        onclick: (e) => { e.preventDefault(); e.stopPropagation(); hideChrome(); if (gameMenu.hidden) openGameMenu(); else closeGameMenu(); } }),
      el("button", { type: "button", className: "fab-pad", title: "Hide or show touch controls",
        onclick: (e) => { e.preventDefault(); e.stopPropagation(); toggleTouchPad(); } }),
      el("button", { type: "button", className: "fab-ctrl", textContent: "🔄", title: "Rotate: landscape / portrait",
        onclick: (e) => { e.preventDefault(); e.stopPropagation(); setLandscape(!landNow()); } }),
    );
    // Tapping the game itself (not a control) closes an open toolbar instead of
    // waiting out the 5s auto-hide — careful not to eat taps meant for EJS's
    // own on-screen gamepad, which lives inside #game too.
    shell.querySelector("#game")?.addEventListener("pointerdown", (e) => {
      if (shell.classList.contains("show-chrome") && !e.target.closest(".ejs_virtualGamepad_parent, .nipple")) hideChrome();
    }, { capture: true });
  }
  document.body.append(shell);
  shell.addEventListener("click", (e) => {
    if (!gameMenu.hidden && !gameMenu.querySelector(".game-menu-panel").contains(e.target)) closeGameMenu();
  });
  view.replaceChildren();

  const file = sys === "upload" ? null : romParam;
  window.__playSys = sys; window.__playFile = file;
  let romUrl, romName, core;
  const cacheKey = sys === "upload" ? null : sys + "/" + romParam;
  try {
    if (sys === "upload") {
      const u = await idbGet("upload");
      if (!u) throw new Error("The uploaded ROM is no longer in this browser.");
      window.__sswUploadName = u.name; romUrl = URL.createObjectURL(u.blob); romName = u.name.replace(/\.[^.]+$/, ""); core = u.core;
    } else {
      await getSystems();
      romName = file.split("/").pop().replace(/\.[^.]+$/, "");
      core = meta(sys).core || EXT_CORE[file.split(".").pop().toLowerCase()];
      // RV-16: an arcade set (or one of its versions) may need another
      // emulator than the console's default, e.g. a MAME game whose files
      // match MAME 2003 rather than 2003-Plus.
      const gameCore = await gameCoreFor(sys, file);
      if (gameCore) core = gameCore;
      if (!core) throw new Error("This console has no browser emulator.");
      // Native player (app 1.7+): the app runs this console's emulator itself,
      // at full speed. The WebView managed ~37 fps on Mario Kart 64 on an S24
      // Ultra; native runs it at 60.
      const skipKey = sys + "/" + romParam;
      const skipNative = sessionStorage.getItem("ssw-native-skip") === skipKey;
      if (skipNative) sessionStorage.removeItem("ssw-native-skip");
      // An invite joins natively too: the app shows the host's video and
      // sends this phone's buttons, no browser player involved.
      const jn = LS.get("joinNp", null);
      const joinRoom = jn && jn.sys === sys && (!jn.file || jn.file === file) ? jn.room : "";
      if (IN_APP && window.SSNative && ((window.__sswNative || []).includes(core) || (window.__sswNative || []).includes(sys)) && prefs().nativePlayer !== false
          && (!skipNative || String(core).startsWith("n:"))) {
        if (joinRoom) LS.set("joinNp", null);
        const appOnly = String(core).startsWith("n:");
        const romPath = ROM_BASE + "rom/" + encodeURIComponent(sys) + "/" + file.split("/").map(encodeURIComponent).join("/");
        loadEl.replaceChildren(el("div", { textContent: "Playing in RetroVerse's native player…" }),
          appOnly ? "" : el("button", { type: "button", className: "pbtn", style: "margin-top:14px", textContent: "Use the browser player instead",
            onclick: () => { sessionStorage.setItem("ssw-native-skip", skipKey); location.reload(); } }));
        const done = (e) => {
          window.removeEventListener("ssw-native-exit", done);
          const r = e.detail?.result;
          if (r === "saveFailed") toast("The game save couldn't be backed up to the PC. It's still on this phone.");
          else if (r === "failed" || r === "unsupported" || r === "error") toast("The native player couldn't start this game.");
          exitPlayer();
        };
        window.addEventListener("ssw-native-exit", done);
        SSNative.postMessage(JSON.stringify({ origin: location.origin, sys, file, core, title: romName, romPath,
          auth: AUTH.token || "", token: LS.get("token", "") || "", signedIn: !!AUTH.token, bios: meta(sys).bios || "", join: joinRoom || "",
          sysName: meta(sys).name || sys, art: nativeArtUrl(sys, file) }));
        return;
      }
      const url = ROM_BASE + "rom/" + encodeURIComponent(sys) + "/" + file.split("/").map(encodeURIComponent).join("/");
      const bar = el("div", { className: "dl-bar" }, el("i"));
      loadEl.replaceChildren(el("div", { textContent: "Downloading ROM…" }), bar);
      romUrl = await fetchRom(cacheKey, url, (got, tot, cached) => {
        if (cached) { loadEl.replaceChildren("Loaded from cache — booting…"); return; }
        bar.firstChild.style.width = tot ? (got / tot * 100).toFixed(1) + "%" : "40%";
        bar.previousSibling.textContent = tot
          ? `Downloading ROM… ${fmtBytes(got)} / ${fmtBytes(tot)}` : `Downloading ROM… ${fmtBytes(got)}`;
      });
      loadEl.replaceChildren("Booting emulator…");
    }
  } catch (e) {
    console.error("RetroVerse emulator boot failed", { sys, file, error: e });
    window.__emuUp = false;
    document.documentElement.classList.remove("playing");
    try { document.querySelector(".player")?.remove(); } catch { /* */ }
    if (pausedForGame) { try { MP.ai.play(); } catch { /* */ } }
    view.replaceChildren(el("section", { className: "pane center" },
      el("h1", { textContent: "This game did not start" }),
      el("p", { role: "alert", textContent: bootFailureText(e) }),
      el("a", { className: "btn btn-primary", href: sys === "upload" ? "#/play" : `#/play/${encodeURIComponent(sys)}`, textContent: "Back to games" })));
    return;
  }
  $("#player-title").textContent = romName;
  const g = { _sys: sys, id: null, name: romName, file, img: null };
  const gm = sys !== "upload" && (state.cache[sys] || []).find((x) => x.file === file);
  if (sys !== "upload") { pushRecent(sys, file, romName, gm && gm.img); countPlaySession(`${sys}/${file}`, romName); }

  window.EJS_player = "#game";
  // Metadata uses short system aliases, while EmulatorJS expects the
  // libretro core identifier. Passing "n64" directly makes browser boots
  // fail even though mupen64plus_next is available.
  window.EJS_core = EJS_LIBRETRO[core] || core;
  // EmulatorJS guesses the touch pad from the libretro core, and
  // genesis_plus_gx is listed under Master System first: Genesis, Sega CD and
  // Game Gear got a 2-button pad with no A (RV-23). Name the console instead.
  window.EJS_controlScheme = EJS_SCHEMES.has(core) ? core : undefined;
  // PlayStation had EmulatorJS's generic Y/X/B/A pad, which RetroVerse's
  // diamond CSS rearranged so that no face button sat where it is on a
  // PlayStation pad, and it had no shoulder buttons. Give it its own.
  window.EJS_VirtualGamepadSettings = core === "psx" ? PSX_VPAD : undefined;
  window.EJS_gameUrl = romUrl;
  // Arcade emulators identify a game by its zip name (mslug.zip). The ROM
  // arrives as a blob URL, so EmulatorJS names the file after EJS_gameName;
  // without the extension FBNeo and MAME reported "romset not found".
  const arcadeCore = ["arcade", "mame", "fbneo", "mame2003", "mame2003_plus", "fbalpha2012_cps1", "fbalpha2012_cps2"].includes(core);
  window.EJS_gameName = arcadeCore && sys !== "upload" ? file.split("/").pop() : romName;
  // Discs of one game share one memory card, as on the console (the save file
  // is named after EJS_gameName). An older per-disc save is copied over first.
  const discs = sys !== "upload" && DISC_SHARE_SYS.has(sys) ? streamDiscLinks(gm || { file, name: romName }, state.cache[sys] || []) : [];
  if (discs.length) {
    const shared = discSaveName(romName);
    if (shared && shared !== romName) {
      try { await adoptDiscSave(shared, [romName, ...discs.map((d) => d.file.split("/").pop().replace(/\.[^.]+$/, ""))]); } catch { /* keep going */ }
      window.EJS_gameName = shared;
    }
  }
  if (discs.length) {
    const mine = streamDiscNumber(gm || { file, name: romName });
    for (const d of [...discs].sort((x, y) => streamDiscNumber(x) - streamDiscNumber(y))) {
      const n = streamDiscNumber(d);
      moreMenu.prepend(el("button", { className: "pbtn", textContent: `💿 Change to disc ${n || "1"}`,
        title: "Opens the other disc. The discs share one memory card, so save in the game first.",
        onclick: () => {
          moreMenu.hidden = true;
          if (!confirm(`Switch to disc ${n || "1"}${mine ? ` (now on disc ${mine})` : ""}?\n\nSave in the game first: all discs use the same memory card, so the other disc loads that save.`)) return;
          const href = `#/play/${sys}/${d.file.split("/").map(encodeURIComponent).join("/")}`;
          // Write the in-game save now (the core otherwise writes it every
          // 30 s), wait for IndexedDB, back it up, then open the other disc.
          // A new game needs a fresh page: the router reloads when an emulator is up.
          const go = () => { location.hash = href; };
          try {
            const gmr = window.EJS_emulator?.gameManager;
            gmr?.saveSaveFiles?.();
            window.__sswSrmFinal?.();
            window.__sswSrmFinal = window.__sswSrmAuto = null;
            toast("Saving the memory card…");
            let done = false;
            const finish = () => { if (!done) { done = true; go(); } };
            gmr?.FS?.syncfs ? gmr.FS.syncfs(false, finish) : finish();
            setTimeout(finish, 3000);
          } catch { go(); }
        } }));
    }
  }
  const ejsBase = emuData();
  window.EJS_pathtodata = ejsBase;
  window.EJS_startOnLoaded = true;
  const bios = sys !== "upload" && meta(sys).bios;
  // FBNeo wants neogeo.zip as an archive; the server wraps it so EmulatorJS's
  // unpacking leaves the zip itself in place.
  if (bios) window.EJS_biosUrl = ROM_BASE + "bios/" + encodeURIComponent(bios) + (arcadeCore && /\.zip$/i.test(bios) ? "?wrap=1" : "");
  // EJS's own fullscreen button calls the standard Fullscreen API directly —
  // that's a silent no-op in the Android WebView (no onShowCustomView support
  // wired up there), so in-app it's a dead button. Hide it there; the more-menu
  // "Rotate screen" entry below uses the working native-rotation bridge instead.
  window.EJS_Buttons = { restart: true, settings: true, fullscreen: !IN_APP, saveState: true,
    loadState: true, screenshot: true, cheat: true, gamepad: true, netplay: false,
    exitEmulation: true };
  const vf = gfxFilterFor(sys);
  document.documentElement.dataset.vf = vf;
  const requestedWebgl = new URLSearchParams(location.search).get("ejs-webgl");
  // 3.183: rewind used to default on and EmulatorJS saved it per game; clear
  // that once so the new default (off) applies everywhere.
  try {
    if (!localStorage.getItem("rv:rewind-off")) {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (!/^ejs-.*settings$/.test(k || "")) continue;
        const v = JSON.parse(localStorage.getItem(k) || "null");
        const st = v?.settings || v;
        if (st && typeof st === "object" && st.rewindEnabled === "enabled") { st.rewindEnabled = "disabled"; localStorage.setItem(k, JSON.stringify(v)); }
      }
      localStorage.setItem("rv:rewind-off", "1");
    }
  } catch { /* storage blocked */ }
  window.EJS_defaultOptions = Object.assign(
    // Rewind snapshots the whole game every frame: it made N64 (and the
    // heavier cores) stutter in picture and sound. Off; the emulator menu can
    // still turn it on for one game.
    { rewindEnabled: "disabled" },
    // Desktop GPUs that flicker or render corrupted tiles with EmulatorJS's
    // WebGL2 path (mupen64plus_next is the known-bad case, but it can affect
    // any core) fall back to WebGL1/2D by default in the browser. The Android
    // WebView path is known-good, so it keeps WebGL2. Opt back in with
    // ?ejs-webgl=enabled.
    // PSP's only published core is the WebGL2 threaded build. Everything else
    // stays on WebGL1 unless the app or ?ejs-webgl=enabled asks otherwise.
    (sys !== "psp" && !IN_APP && requestedWebgl !== "enabled") ? { webgl2Enabled: "disabled" } : {},
    vf === "crt" ? { shader: "crt-aperture.glslp" }
      : vf === "smooth" ? { shader: "bicubic.glslp" } : {},
    gfxCoreOptions(sys));
  window.EJS_threads = THREAD_SYS.has(sys);
  window.EJS_color = "#e4b15a";
  window.EJS_gameID = gameIdNum(sys, file || romName);
  // Our own WebRTC netplay — EmulatorJS 4.2.3 lockstep is broken ("control syncing").
  const np = netplayUrl();

  // cloud save-states — the stable EmulatorJS build has no onSaveState hook, so
  // we drive it ourselves via gameManager.getState()/loadState() + our own buttons.
  // named slots via ?s=<slot>; "auto" is the default / auto-save / resume slot.
  const key = sys === "upload" ? null : stateKey(sys, file);
  const slotUrl = (slot) => key + "?s=" + encodeURIComponent(slot || "auto") + (AUTH.token ? "&a=" + encodeURIComponent(AUTH.token) : "");
  const n64 = sys === "n64";
  const wantResume = resume || prefs().autoResume;
  let hasCloudSave = false;
  let lastSaveAt = 0;
  let lastSaveError = "";
  if (key && wantResume) {
    try { hasCloudSave = (await fetch(slotUrl("auto"), { method: "HEAD", headers: authHdr() })).ok; } catch { /* offline */ }
  }
  const putSlot = async (slot, { shot = true } = {}) => {
    const gm = window.EJS_emulator?.gameManager;
    if (!gm || !key) return false;
    let body;
    try { body = gm.getState(); } catch { lastSaveError = "Emulator could not export state"; return false; }
    for (let attempt = 0; attempt < 3; attempt++) try {
    const response = await fetch(slotUrl(slot), {
      method: "PUT",
      headers: { "content-type": "application/octet-stream", ...tokenHdr(), ...authHdr() },
      body,
    });
    if (!response.ok) {
      lastSaveError = response.status === 401 ? "Sign in or update your access token"
        : response.status === 413 ? "Save state is too large"
          : `Server returned HTTP ${response.status}`;
      throw new Error(lastSaveError);
    }
    hasCloudSave = true;
    lastSaveAt = Date.now();
    lastSaveError = "";
    // Thumbnail capture reads the WebGL canvas back to the CPU, which stalls
    // the GPU for a frame. Only do it for an explicit save; a periodic
    // auto-save would be a visible hitch otherwise.
    // Awaited, so Exit (RV-21) doesn't leave before the thumbnail is up.
    // The core's own screenshot: reading the WebGL canvas back gives black
    // (its buffer is cleared after each frame).
    if (shot) {
      let blob = null;
      try {
        const png = typeof gm.screenshot === "function"
          ? await Promise.race([gm.screenshot(), new Promise((r) => setTimeout(() => r(null), 1500))]) : null;
        if (png && png.length) {
          const bmp = await createImageBitmap(new Blob([png], { type: "image/png" }));
          const c = document.createElement("canvas");
          const sc = Math.min(1, 480 / bmp.width);
          c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
          c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
          blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.8));
        }
      } catch { /* fall back below */ }
      // No canvas fallback: it always read back black and stored a black
      // picture (16 such saves cleared 2026-12-24). No core screenshot means
      // no picture; the save list shows box art instead.
      if (blob) await fetch(slotUrl(slot) + "&shot=1", { method: "PUT", keepalive: blob.size < 60000,
        headers: { "content-type": "image/jpeg", ...tokenHdr(), ...authHdr() }, body: blob }).catch(() => {});
    }
    LS.set("lastCloudSave", { at: lastSaveAt, sys, file, slot });
      return true;
    } catch (e) {
      lastSaveError = e.message || "Server unreachable";
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 350 * 2 ** attempt));
    }
    return false;
  };
  const saveFailure = () => lastSaveError
    ? `Cloud save failed — ${lastSaveError}. Check Settings → Access token or /#/status.`
    : "Cloud save failed — check /#/status.";
  const cloudSave = async () => {
    if (prefs().confirmOverwrite && hasCloudSave && !confirm("Overwrite your “auto” cloud save?")) return;
    const ok = await putSlot("auto");
    if (ok) {
      saveBtn.title = `Recovery save · ${new Date(lastSaveAt).toLocaleTimeString()}`;
      toast(`Recovery saved ☁ · ${new Date(lastSaveAt).toLocaleTimeString()}`);
    } else toast(saveFailure());
  };
  const cloudSaveAs = async () => {
    const name = (prompt("Name this save slot (e.g. “before boss”):", "") || "").trim().replace(/[^a-z0-9_ -]/gi, "").slice(0, 24);
    if (!name || name === "auto") return;
    toast(await putSlot(name) ? `Saved to “${name}” ☁` : saveFailure());
  };
  const cloudLoad = async (slot) => {
    const gm = window.EJS_emulator?.gameManager;
    if (!gm) return;
    if (slot === undefined) return slotPicker();
    try {
      const buf = await fetch(slotUrl(slot), { headers: authHdr() }).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); });
      gm.loadState(rastate(new Uint8Array(buf)));
      toast(slot === "auto" ? "Server save loaded" : APP_SLOT.test(slot) ? "Loaded the app's save" : `Loaded “${slot}”`);
    } catch { toast("Couldn't load that save — check /#/status"); }
  };
  const APP_SLOT = /^app\d*$/;
  // RV-49: the app's emulator saves the core's raw state; the browser player
  // (RetroArch) reads "RASTATE" files: header, a "MEM " chunk, "END ".
  const rastate = (b) => {
    if (b.length >= 7 && String.fromCharCode(...b.subarray(0, 7)) === "RASTATE") return b;
    const pad = (b.length + 7) & ~7, out = new Uint8Array(8 + 8 + pad + 8), dv = new DataView(out.buffer);
    out.set([82, 65, 83, 84, 65, 84, 69, 1], 0);              // "RASTATE" v1
    out.set([77, 69, 77, 32], 8); dv.setUint32(12, b.length, true); out.set(b, 16);   // "MEM "
    out.set([69, 78, 68, 32], 16 + pad); dv.setUint32(20 + pad, 0, true);              // "END "
    return out;
  };
  const slotLabel = (slot) => slot === "auto" ? "Recovery save" : slot === "app" ? "Saved in the app (quick resume)"
    : APP_SLOT.test(slot) ? `Saved in the app · slot ${slot.slice(3)}` : slot;
  const slotPicker = async () => {
    let slots = [];
    try {
      const list = await fetch(STATE_BASE + "list", { headers: authHdr() }).then((r) => r.json());
      slots = (list.find((x) => x.sys === sys && x.file === file) || {}).slots || [];
    } catch { /* */ }
    // RV-49: states made by the app's built-in emulator ("app", "app1".."app4")
    // are listed too; the same emulator family usually loads them.
    const appSlots = slots.filter((s) => APP_SLOT.test(s.slot)).length;
    const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } },
      el("div", { className: "help-card" }, el("h3", { textContent: "Load a save" }),
        appSlots ? el("p", { className: "hint", textContent: "Saves marked “Saved in the app” come from the RetroVerse app. Most open here; if the game doesn't change, that save needs the app." }) : "",
        slots.length ? el("div", {}, ...slots.map((s) => el("div", { className: "slot-row" },
          s.shot ? el("img", { className: "slot-shot", alt: "", src: slotUrl(s.slot) + "&shot=1" }) : el("div", { className: "slot-shot" }),
          el("button", { className: "btn btn-ghost", style: "flex:1;text-align:left",
            textContent: `${slotLabel(s.slot)} · ${new Date(s.mtime).toLocaleString()}${(() => {
              const local = LS.get("lastCloudSave", null);
              return local && local.sys === sys && local.file === file && local.slot === s.slot && local.at > s.mtime ? " · local copy newer" : "";
            })()}`,
            onclick: () => {
              const local = LS.get("lastCloudSave", null);
              if (local && local.sys === sys && local.file === file && local.slot === s.slot && local.at > s.mtime &&
                  !confirm("Your local recovery timestamp is newer than this server slot. Load the server copy anyway?")) return;
              o.remove(); cloudLoad(s.slot);
            } }),
          el("button", { className: "btn btn-ghost", textContent: "✕", title: "Delete",
            onclick: async () => { await fetch(slotUrl(s.slot), { method: "DELETE", headers: { ...tokenHdr(), ...authHdr() } }); o.remove(); toast("Slot deleted"); } }))))
          : el("p", { className: "hint", textContent: "No saves for this game yet." }),
        el("button", { className: "btn btn-ghost", style: "margin-top:10px", textContent: "Cancel", onclick: () => o.remove() })));
    uiRoot().append(o);
  };
  const deleteCloudSaves = async () => {
    let slots = [];
    try {
      const list = await fetch(STATE_BASE + "list", { headers: authHdr() }).then((r) => r.json());
      slots = (list.find((x) => x.sys === sys && x.file === file) || {}).slots || [];
    } catch { toast("Couldn't list saves — check /#/status"); return; }
    if (!slots.length) { toast("No cloud saves for this game"); return; }
    if (!confirm(`Delete all ${slots.length} cloud save${slots.length === 1 ? "" : "s"} for ${romName}?`)) return;
    const results = await Promise.allSettled(slots.map((s) =>
      fetch(slotUrl(s.slot), { method: "DELETE", headers: { ...tokenHdr(), ...authHdr() } })));
    const failed = results.filter((r) => r.status === "rejected" || !r.value.ok).length;
    if (failed) toast(`${failed} save${failed === 1 ? "" : "s"} could not be deleted`);
    else { hasCloudSave = false; toast("Cloud saves deleted"); }
  };

  // RV-05: backups of the game's own save (battery RAM / memory card). EJS
  // writes it every 30 s and fires "saveSaveFiles" with the bytes; we upload
  // when it changed, at most once a minute. The server keeps the newest 5.
  // Exit only reads the file EJS already wrote; it never calls into the core.
  const srmUrl = (v) => key + "?kind=srm" + (v ? "&v=" + v : "");
  const srmHash = (u8) => { let h = 2166136261; for (let i = 0; i < u8.length; i++) h = Math.imul(h ^ u8[i], 16777619); return `${u8.length}:${h >>> 0}`; };
  let srmLastHash = "", srmLastAt = 0, srmBusy = false, srmLastOkAt = 0;
  const srmLabel = () => srmLastOkAt ? `Game save backed up ${new Date(srmLastOkAt).toLocaleTimeString()}` : "Game save not backed up yet this session";
  const srmUpload = async (u8, { force = false, keepalive = false } = {}) => {
    if (!key || !u8 || !u8.length || NP.role === "guest" || srmBlank(u8) || srmFollowBusy) return false;   // blank = never saved
    const h = srmHash(u8);
    if (!force && (h === srmLastHash || srmBusy || Date.now() - srmLastAt < 60000)) return false;
    srmBusy = true; srmLastAt = Date.now();
    try {
      const r = await fetch(srmUrl(), { method: "PUT", keepalive: keepalive && u8.length < 60000,
        headers: { "content-type": "application/octet-stream", "x-srm-base": String(srmSeen(sys, file) || ""), ...tokenHdr(), ...authHdr() }, body: u8 });
      if (!r.ok) return false;
      const up = await r.clone().json().catch(() => ({}));
      if (up.behind) {                                  // another device saved since: kept as a backup only
        srmLastHash = h;
        toast("A newer game save from another device is on the PC. Reopen the game to choose.");
        return false;
      }
      carrySynced(sys, file, up.v, u8);
      if (up.v) srmSeen(sys, file, up.v);
      srmLastHash = h; srmLastOkAt = Date.now();
      LS.set("lastSrmBackup", { sys, file, at: srmLastOkAt });
      return true;
    } catch { return false; } finally { srmBusy = false; }
  };
  const srmRead = (flush) => {
    const gm = window.EJS_emulator?.gameManager;
    try { return gm ? gm.getSaveFile(flush) : null; } catch { return null; }
  };
  window.__sswSrmAuto = (u8) => { srmUpload(u8); };
  window.__sswSrmFinal = () => { const u8 = srmRead(false); if (u8) srmUpload(u8, { force: true, keepalive: true }); };
  const srmBackupNow = async () => {
    const u8 = srmRead(true);
    if (!u8 || !u8.length) { toast("This game hasn't written a save yet"); return; }
    toast(await srmUpload(u8, { force: true }) ? `${srmLabel()} ☁` : "Game save backup failed. Check /#/status.");
  };
  const srmRestore = async () => {
    let versions = [];
    try {
      const list = await fetch(STATE_BASE + "srm-list", { headers: authHdr() }).then((r) => r.json());
      versions = (list.find((x) => x.sys === sys && x.file === file) || {}).versions || [];
    } catch { toast("Couldn't list game save backups. Check /#/status."); return; }
    const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } },
      el("div", { className: "help-card" }, el("h3", { textContent: "Restore the game's own save" }),
        el("p", { className: "hint", textContent: "This replaces the save the game itself made (not a save state) and restarts the game. Your current save is backed up first." }),
        versions.length ? el("div", {}, ...versions.map((x, i) => el("button", { className: "btn btn-ghost", style: "display:block;width:100%;text-align:left;margin:6px 0",
          textContent: `${new Date(x.v).toLocaleString()} · ${(x.size / 1024).toFixed(x.size < 10240 ? 1 : 0)} KB${i === 0 ? " · newest" : ""}`,
          onclick: async () => {
            o.remove();
            const gm = window.EJS_emulator?.gameManager;
            if (!gm) { toast("The game isn't running"); return; }
            try {
              const r = await fetch(srmUrl(x.v), { headers: { ...tokenHdr(), ...authHdr() }, cache: "no-store" });
              if (!r.ok) throw new Error(String(r.status));
              const data = new Uint8Array(await r.arrayBuffer());
              const current = srmRead(true);
              if (current && current.length) await srmUpload(current, { force: true });
              const path = gm.getSaveFilePath();
              let cp = "";
              for (const part of path.split("/").slice(0, -1)) {
                if (!part) continue;
                cp += "/" + part;
                if (!gm.FS.analyzePath(cp).exists) gm.FS.mkdir(cp);
              }
              if (gm.FS.analyzePath(path).exists) gm.FS.unlink(path);
              gm.FS.writeFile(path, data);
              gm.loadSaveFiles();
              gm.restart?.();
              srmLastHash = srmHash(data);
              toast(`Game save from ${new Date(x.v).toLocaleString()} restored`);
            } catch { toast("Couldn't restore that backup. Check /#/status."); }
          } })))
          : el("p", { className: "hint", textContent: "No backups for this game yet. They are made automatically while you play once the game saves." }),
        el("button", { className: "btn btn-ghost", style: "margin-top:10px", textContent: "Cancel", onclick: () => o.remove() })));
    uiRoot().append(o);
  };

  // N64 getState() can block the browser while serializing its large core
  // memory. Never run it in lifecycle/background timers or while netplay is
  // active; N64 saves remain available only through an explicit user action.
  const autoSave = (onExit = false) => n64 ? false : putSlot("auto", { shot: !!onExit });
  window.__emuAutoSave = autoSave;

  // play-stats ping + local playtime accounting
  const ptKey = sys === "upload" ? null : `${sys}/${file}`;
  let ptStart = 0;
  const ping = (start) => fetch(`${API}/play/ping`, {
    method: "POST", headers: { "content-type": "application/json", ...authHdr() },
    body: JSON.stringify({
      sys, file, name: romName, start, cid: CID,
      who: AUTH.user?.display || prefs().netplayName || null,
      watch: window.__watchId || null,
      // Advertise the room as soon as it exists, not only once a peer links —
      // otherwise friends see "Play too" while the host is still waiting for P2.
      netplay: !!window.__npRoom || !!window.__inNetplay,
      room: window.__npRoom || null,
      notifyKey: notifySecret(),
    }),
  }).then((r) => r.json()).then(handlePingReply).catch(() => {});
  window.__playPing = ping;
  const flushPlaytime = () => {
    if (!ptKey || !ptStart) return;
    const secs = Math.round((Date.now() - ptStart) / 1000);
    ptStart = Date.now();
    if (secs > 0 && secs < 7200) {
      recordPlaytime(ptKey, secs, romName);
      ptSession += secs;
      const partners = (window.__inNetplay || window.__npRoom) && Array.isArray(window.__npWith) ? window.__npWith : [];
      recordYearExtras({ key: ptKey, name: romName, sessionSecs: ptSession, secs, partners });
    }
  };
  let ptSession = 0;

  let bootTimer = 0;
  const bootFailure = (reason) => {
    if (!window.__emuUp || !loadEl.isConnected) return;
    clearTimeout(bootTimer);
    console.error("RetroVerse emulator did not start", { sys, file, reason });
    const retry = el("button", { className: "btn btn-primary", style: "margin-top:12px",
      textContent: !IN_APP && requestedWebgl !== "enabled" ? "Retry with WebGL2" : "Retry emulator",
      onclick: async () => {
        retry.disabled = true;
        retry.textContent = "Retrying…";
        await idbDelIn("romcache", cacheKey).catch(() => {});
        const q = new URLSearchParams(location.search);
        if (!IN_APP && requestedWebgl !== "enabled") q.set("ejs-webgl", "enabled");
        const query = q.toString();
        location.replace(location.pathname + (query ? "?" + query : "") + location.hash);
      } });
    loadEl.replaceChildren(
      el("div", { textContent: reason || "The emulator did not finish starting." }),
      el("div", { className: "hint", style: "margin-top:8px", textContent: "The ROM downloaded successfully, but the graphics core did not initialize." }),
      retry);
  };
  window.EJS_ready = () => {
    const emu = window.EJS_emulator;
    if (!emu) return;
    if (emu.failedToStart) { bootFailure("EmulatorJS reported a startup failure."); return; }
    // EmulatorJS also fires "exit" from its own beforeunload listener. A
    // reload or WebView teardown is not the player pressing Exit: treating it
    // as one wiped hostNp/lastSession, so a reloaded host opened a new room
    // and Player 2 could never get back in. Our beforeunload runs first
    // (registered at app load, before the emulator) and sets the flag.
    emu.on("exit", () => { if (window.__emuUp && !window.__pageUnloading) exitPlayer(); });
  };
  window.EJS_onGameStart = () => {
    clearTimeout(bootTimer);
    $("#player-load")?.remove();
    _playbackPad.fast = false;
    _playbackPad.slow = false;
    try {
      const emu = window.EJS_emulator;
      if (emu?.gameManager?.toggleFastForward) emu.gameManager.toggleFastForward(0);
      if (emu) emu.isFastForward = false;
      const already = LS.get("ejsSaveInterval", null);
      const next = browserSaveInterval(emu?.settings?.["save-save-interval"] ?? emu?.allSettings?.["save-save-interval"], already);
      if (next && typeof emu?.changeSettingOption === "function") {
        emu.changeSettingOption("save-save-interval", next);
        LS.set("ejsSaveInterval", next);
      } else if (!already) LS.set("ejsSaveInterval", "kept");
      // EmulatorJS's exit (also run on beforeunload, so on RetroVerse Exit
      // and any reload) writes the save, then unmounts /data/saves. The
      // IDBFS autoPersist sync queued by that write runs after the unmount,
      // sees an empty folder and deletes every stored save of every browser
      // game (2026-12-17, reproduced on PSX: one save → Exit → none). The
      // page is going away anyway, so keep the mount: the queued sync then
      // stores the final save instead.
      const efs = emu?.gameManager?.FS;
      if (efs && !efs.__sswKeepSaves && typeof efs.unmount === "function") {
        const unmount = efs.unmount.bind(efs);
        efs.unmount = (where) => (String(where) === "/data/saves" ? undefined : unmount(where));
        efs.__sswKeepSaves = true;
      }
      if (emu && !emu.__sswSrmHook && typeof emu.on === "function") {
        emu.__sswSrmHook = true;
        emu.on("saveSaveFiles", (u8) => { try { window.__sswSrmAuto?.(u8); } catch { /* */ } try { carryNote(sys, file, u8); } catch { /* */ } });
        if (sys !== "upload" && NP.role !== "guest") { carrySeed(sys, file); srmFollow(sys, file, romName); }   // RV-36, saves follow you
      }
    } catch { /* */ }
    ptStart = Date.now();
    ping(true);
    if (NP.role) npHookInput();   // re-wire input for a guest that joined mid-boot
    // Gameplay always starts landscape. The app owns rotation; the browser
    // requests fullscreen/orientation where supported. There is deliberately
    // no duplicate Portrait control in the top player menu.
    setLandscape(true);
    applyPadPreset(sys);
    if (core === "psx") psxPositionalPad(window.EJS_emulator);
    // RV-23: the pad's buttons appear a moment after boot; place them then,
    // and again whenever the phone turns (each orientation has its own layout).
    [300, 1500].forEach((t) => setTimeout(() => applyPadArrange(sys), t));
    if (!window.__padArrOrient) {
      window.__padArrOrient = true;
      addEventListener("orientationchange", () => setTimeout(() => { const s2 = window.__padArrSys; if (s2 && !document.getElementById("pad-arrange")) applyPadArrange(s2); }, 400));
    }
    window.__padArrSys = sys;
    // Mobile hides the toolbar behind the top nub; reveal it briefly at boot so
    // it is discoverable, then it auto-hides.
    if (IN_APP) setTimeout(() => { try { window.__sswShowChrome?.(); } catch { /* */ } }, 700);
    ctrlBtn.hidden = false;
    ctrlBtn.onclick = () => controlsPanel(core, sys);
    raBtn.hidden = false;
    raBtn.onclick = () => { moreMenu.hidden = true; raPanel(); };
    raPrepare(sys, file);
    gfxBtn.hidden = false;
    gfxBtn.onclick = () => { moreMenu.hidden = true; gfxPanel(sys); };
    if (sys !== "upload") {
      shotBtn.hidden = false;
      shotBtn.onclick = () => { moreMenu.hidden = true; saveGameShot(sys, file, romName); };
      if (window.MediaRecorder && document.querySelector("#game canvas")?.captureStream) {
        clipBtn.hidden = false;
        clipBtn.onclick = () => { moreMenu.hidden = true; gameClipButton(clipBtn, sys, file, romName); };
      }
    }
    // RV-35: how to start an arcade game, for the first few arcade launches.
    if (ARCADE_CORES.has(core)) {
      const seen = LS.get("arcadeTip", 0);
      if (seen < 3) { LS.set("arcadeTip", seen + 1); setTimeout(() => toast(ARCADE_HOWTO + arcadeKeysLine(), 9000), 1500); }
    }
    // RV-33: opens EmulatorJS's own Cheats list (filled from /cheats at start).
    const ejsCheat = window.EJS_emulator;
    if (ejsCheat?.cheatMenu) {
      const n = ejsCheat.cheats?.length || 0;
      cheatBtn.hidden = false;
      cheatBtn.textContent = n ? `🎯 Cheats (${n})` : "🎯 Cheats";
      cheatBtn.onclick = () => {
        moreMenu.hidden = true;
        ejsCheat.cheatMenu.style.display = "";
        if (!n) toast("No cheat list for this game. Add your own with Add Cheat.");
        else if (!LS.get("cheatTip", false)) { LS.set("cheatTip", true); toast("Cheats stay on for this game until you switch them off"); }
      };
    }
    chatBtn.hidden = false;
    chatBtn.onclick = () => { moreMenu.hidden = true; openPartyChat(); };
    rememberSession({ sys, file, name: romName });
    window.__npSnapT = setInterval(() => snapshotNetplay(sys, file, romName), 4000);
    // EJS auto-hides its bottom menu bar; keep it in step with our top toolbar.
    window.__ejsBarT = setInterval(syncEjsMenuBar, 800);
    setTimeout(syncEjsMenuBar, 1200);
    try { window.SSPlay && window.SSPlay.postMessage("1"); } catch { /* */ }
    const joinHint = LS.get("joinNp", null);
    if (joinHint && joinHint.sys === sys && (!joinHint.file || joinHint.file === file)) {
      LS.set("joinNp", null);
      window.__npJoining = true;
      setTimeout(() => autoJoinNetplay(joinHint.room), 1400);
    } else {
      let willJoinOrRecover = false;
      // NOTE: we deliberately do NOT auto-rejoin as Player 2 from lastSession.
      // That used to drag a player who started the game solo back into an old
      // P2 seat ("stuck at controller 2"). In-session drops still reconnect via
      // npScheduleReconnect; a fresh invite always comes through joinNp.
      // We were hosting this game before a reload/background — offer to keep
      // the same room (server `reuse`), start a fresh one, or go single player,
      // instead of silently re-hosting and pulling P2 into a stale room.
      const hostHint = LS.get("hostNp", null);
      const recoverySession = LS.get("lastSession", null);
      if (recoverySession?.np === true && recoverySession?.role === "host"
          && hostHint && hostHint.room && hostHint.sys === sys
          && (!hostHint.file || hostHint.file === file)
          && Date.now() - (hostHint.t || 0) < 15 * 60 * 1000) {
        willJoinOrRecover = true;
        setTimeout(() => {
          if (NP.role || window.__inNetplay) return;
          npRecoveryPrompt(sys, file, romName, hostHint.room);
        }, 1600);
      }
      // Open a room automatically so a friend tapping Join on Home actually
      // reaches this game (toggle "Let friends join my games" in Netplay).
      // Never do this while a join is already under way — that would race the
      // guest into hosting its own room and strand the original host.
      const autoOpen = (delay) => {
        if (!(np && sys !== "upload" && prefs().npOpen !== false)) return;
        setTimeout(() => {
          if (NP.role || window.__inNetplay || NP.joining || LS.get("joinNp")) return;
          if (document.getElementById("np-recover-overlay")) return;
          npHost({ sys, file, name: romName }).then(() => {
            // Be watchable too, so non-players can spectate without controls.
            if (prefs().npWatch !== false) window.__sswStartWatch?.(true);
          }).catch(() => {});
        }, delay);
      };
      // We were a guest in this game before a reload / the app being closed.
      // Never auto-rejoin (that once trapped solo players as Player 2), but
      // offer it when Player 1's room is still live; otherwise carry on solo.
      if (!willJoinOrRecover && recoverySession?.np === true && recoverySession?.role === "guest"
          && recoverySession.room && recoverySession.sys === sys
          && (!recoverySession.file || recoverySession.file === file)
          && Date.now() - (recoverySession.t || 0) < 15 * 60 * 1000) {
        willJoinOrRecover = true;
        const room = recoverySession.room;
        setTimeout(async () => {
          if (NP.role || window.__inNetplay || NP.joining) return;
          let d = null;
          try {
            const r = await fetch(`${API}/np/sig?room=${encodeURIComponent(room)}&cid=${encodeURIComponent(CID)}`, { cache: "no-store" });
            d = r.ok ? await r.json() : null;
          } catch { /* treat as gone */ }
          if (d && !d.hostGone && !d.full && d.host !== CID) npGuestRecoveryPrompt(room, d.slot);
          else {
            try { LS.set("lastSession", { ...LS.get("lastSession", {}), np: false, role: null, room: null, t: Date.now() }); } catch { /* */ }
            autoOpen(1000);
          }
        }, 1600);
      }
      if (!willJoinOrRecover) autoOpen(2600);
    }
    window.__emuHeartbeat = setInterval(() => { ping(false); flushPlaytime(); try { window.__watchAlive?.(); } catch { /* */ } }, 15000);
    window.__emuAutoSaveT = key && !n64 ? setInterval(autoSave, 15000) : 0;
    watchBtn.hidden = false;
    // Start (or re-copy) the watch party. `silent` skips the clipboard/toast so
    // a host can be watchable without the user pressing anything.
    const startWatchParty = window.__startWatchParty = async (silent) => {
      if (window.__watchId) {
        if (!silent) {
          try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}#/watch/${window.__watchId}`); } catch { /* */ }
          toast("Watch-party link copied again");
        }
        return window.__watchId;
      }
      try {
        // Build the WebRTC watch room first; fall back to JPEG-only if capture fails.
        const room = await wnpStartHost().catch(() => null);
        const d = await fetch(`${API}/watch`, { method: "POST",
          headers: { "content-type": "application/json", ...authHdr() },
          body: JSON.stringify({ sys, file, name: romName, who: AUTH.user?.display || prefs().netplayName || "Host", room, party: PARTY.id || null }),
        }).then((r) => r.json());
        window.__watchId = d.id;
        if (!silent) {
          const link = `${location.origin}${location.pathname}#/watch/${d.id}`;
          try { await navigator.clipboard.writeText(link); } catch { /* */ }
          toast("Watch-party link copied — anyone on the tailnet can spectate");
        }
        watchBtn.textContent = "Live";
        watchBtn.classList.add("on");
        ping(false);
        // The JPEG frame loop is a fallback for browsers without WebRTC. In
        // silent (auto) mode skip it unless the WebRTC capture failed, since
        // canvas.toBlob every 160ms hammers the host's GPU — wnpStartHost's
        // own connection watchdog starts it later if a watcher answers but
        // never actually connects.
        if (!silent || !room) startWatchJpegFallback();
        return window.__watchId;
      } catch { if (!silent) toast("Couldn't start a watch party"); return null; }
    };
    watchBtn.onclick = () => startWatchParty(false);
    window.__sswStartWatch = (silent) => startWatchParty(!!silent);
    // If the server ever drops the watch room (restart, prune), recreate it so
    // "Watch" from Home keeps working instead of 404ing.
    window.__watchAlive = async () => {
      if (!window.__watchId || prefs().npWatch === false) return;
      try {
        const r = await fetch(`${API}/watch/${window.__watchId}`, { cache: "no-store" });
        if (!r.ok) { window.__watchId = null; wnpStop(); await startWatchParty(true); }
      } catch { /* offline */ }
    };
    npOpenBtn.onclick = () => { npMenu.hidden = true; openNetplaySheet(sys, file, romName); };
    syncBtn.onclick = () => { npMenu.hidden = true; resyncNetplay(); };
    npBtn.onclick = (e) => {
      e.stopPropagation();
      npMenu.hidden = !npMenu.hidden;
      saveMenu.hidden = true; moreMenu.hidden = true;
    };
    saveMenuBtn.onclick = (e) => {
      e.stopPropagation();
      saveMenu.hidden = !saveMenu.hidden;
      npMenu.hidden = true; moreMenu.hidden = true;
    };
    moreBtn.onclick = (e) => {
      e.stopPropagation();
      moreMenu.hidden = !moreMenu.hidden;
      npMenu.hidden = true; saveMenu.hidden = true;
    };
    const tips = notesFor(sys, file, romName);
    if (tips.length) {
      noteBtn.hidden = false;
      noteBtn.onclick = () => {
        const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } },
          el("div", { className: "help-card" },
            el("h3", { textContent: "Before you play" }),
            ...tips.map((t) => el("p", { textContent: t })),
            el("button", { className: "btn btn-ghost", textContent: "Got it", onclick: () => o.remove() })));
        uiRoot().append(o);
      };
    }
    window.__playSys = sys; window.__playFile = file;
    if (sys !== "upload") {
      if (np) npBtn.hidden = false;
      invBtn.hidden = false;
      invBtn.onclick = () => invitePicker({ sys, file, name: romName, watch: window.__watchId });
    }
    if (key) {
      saveBtn.hidden = false;
      saveBtn.textContent = "☁ Save state";
      saveBtn.onclick = cloudSave;
      saveBtn.oncontextmenu = (e) => { e.preventDefault(); cloudSaveAs(); };
      saveAsBtn.hidden = false; saveAsBtn.textContent = "＋ Save to slot"; saveAsBtn.onclick = cloudSaveAs;
      loadBtn.hidden = false; loadBtn.textContent = "☁ Load state"; loadBtn.onclick = () => cloudLoad();
      loadBtn.title = "Load or delete cloud saves";
      saveAsBtn.title = "Save to a named slot";
      const deleteBtn = el("button", { className: "pbtn", id: "cloud-delete", textContent: "🗑 Delete cloud saves", title: "Delete all cloud saves for this game" });
      deleteBtn.onclick = deleteCloudSaves;
      const srmBtn = el("button", { className: "pbtn", id: "srm-backup", textContent: "💾 Back up game save", title: srmLabel() });
      srmBtn.onclick = async () => { saveMenu.hidden = true; await srmBackupNow(); srmBtn.title = srmLabel(); };
      const srmRestoreBtn = el("button", { className: "pbtn", id: "srm-restore", textContent: "⟲ Restore game save", title: "Restore a backup of the game's own save" });
      srmRestoreBtn.onclick = () => { saveMenu.hidden = true; srmRestore(); };
      saveMenu.append(srmBtn, srmRestoreBtn, deleteBtn);
      saveMenuBtn.hidden = false;
      // never auto-load a save once netplay is (or will be) on — that puts the
      // host in-game while the guest is still on the title screen.
      // N64 auto-resume is disabled because a stale/partial recovery state can
      // restore into a black screen and getState/loadState can block Chrome.
      if (hasCloudSave && !n64 && !LS.get("joinNp") && !window.__inNetplay) {
        // RV-21: "Continue playing" already chose Resume; otherwise ask.
        if (resume) setTimeout(() => { if (!window.__inNetplay) cloudLoad("auto"); }, 800);
        else resumePrompt({ meta: slotUrl("auto") + "&meta=1", shot: slotUrl("auto") + "&shot=1",
          resume: () => cloudLoad("auto"),
          fresh: async () => {
            // Keep the old resume point as a named slot before autosave replaces it.
            try {
              const buf = await fetch(slotUrl("auto"), { headers: authHdr() }).then((r) => r.ok ? r.arrayBuffer() : null);
              if (buf) await fetch(slotUrl("before-fresh"), { method: "PUT", headers: { "content-type": "application/octet-stream", ...tokenHdr(), ...authHdr() }, body: buf });
              toast("Starting fresh. Your old spot is kept as “before-fresh” under Load.");
            } catch { toast("Starting fresh."); }
          } });
      }
    }
    // stash this core's binary in the ssw-ejs cache so the native wrapper can
    // serve it offline (EmulatorJS loads it from a blob worker that bypasses the SW).
    // skipped when __ssEjsBase is set — the app's local server owns caching then.
    if (SELF_HOSTED && !window.__ssEjsBase && (IN_APP || LS.get("settings", {}).offlineCores)) setTimeout(async () => {
      const cn = window.EJS_emulator && window.EJS_emulator.coreName;
      if (!cn) return;
      try {
        const c = await caches.open("ssw-ejs");
        for (const v of ["-wasm.data", "-legacy-wasm.data"]) {
          const u = `/emulatorjs/cores/${cn}${v}`;
          if (!(await c.match(u))) { const r = await fetch(u); if (r.ok) c.put(u, r.clone()); }
        }
      } catch { /* */ }
    }, 4000);
    if (sys !== "upload") warmOfflineData(sys);   // so you can navigate to this console offline
  };
  window.__emuFlush = flushPlaytime;

  // Load EmulatorJS. If the self-hosted copy fails (server unreachable), fall
  // back to the public CDN; if that also fails, offer a retry instead of a
  // dead "CDN blocked?" label.
  const loadEjs = (base, isFallback) => {
    rvTapAudio();   // RV-26: so a clip can carry the game's sound
    window.EJS_pathtodata = base;
    // The ROM's real extension, for the file EmulatorJS writes for the core.
    // Only where the core needs it: Game Gear, Sega CD and PC Engine CD discs
    // were broken without it. Elsewhere the file name (and so the browser save
    // file name, which RetroArch derives from it) stays as it was.
    const romExt = ((sys === "upload" ? (window.__sswUploadName || "") : file).match(/\.([a-z0-9]{1,5})$/i) || [])[1] || "";
    window.__sswRomExt = (core === "segaGG" || core === "segaCD" || (core === "pce" && /^(chd|cue|ccd|iso|m3u|toc)$/i.test(romExt))) ? romExt : "";
    patchEjsFileName();
    installAppAudioRoute();
    unmuteEjsSettings();
    const s = el("script", { src: base + "loader.js" });
    s.onerror = () => {
      if (!isFallback) { npLog?.("ejs: local loader failed, trying CDN"); loadEjs("https://cdn.emulatorjs.org/stable/data/", true); return; }
      const l = $("#player-load");
      if (l) l.replaceChildren(
        el("div", { textContent: "Emulator failed to load — the server or CDN is unreachable." }),
        el("button", { className: "btn btn-primary", style: "margin-top:12px", textContent: "Retry",
          onclick: () => location.reload() }));
    };
    document.body.append(s);
  };
  bootTimer = setTimeout(() => bootFailure("The emulator timed out while starting."), 90000);
  // RV-33: this game's cheat list from the libretro database, for EmulatorJS's
  // Cheats menu (all off; whatever you switch on is remembered per game).
  // At most 2.5 s, so a slow server never holds up the game.
  window.EJS_cheats = [];
  const hashAtCheats = location.hash;
  if (sys !== "upload") {
    try {
      const q = new URLSearchParams({ sys, file, name: romName || "" });
      const r = await Promise.race([fetch(`${API}/cheats?${q}`, { cache: "no-store" }), new Promise((res) => setTimeout(() => res(null), 2500))]);
      const d = r && r.ok ? await r.json() : null;
      if (d?.cheats?.length) window.EJS_cheats = d.cheats.map((c) => [c.desc, c.code]);
    } catch { /* no cheats offline */ }
    if (location.hash !== hashAtCheats) { clearTimeout(bootTimer); return; }   // left the page meanwhile
  }
  loadEjs(ejsBase, false);
}
function emuCleanup() {
  window.__npJoining = false;
  document.documentElement.classList.remove("playing");
  clearInterval(window.__emuHeartbeat); clearInterval(window.__emuAutoSaveT);
  clearInterval(window.__watchT); clearInterval(window.__npSnapT); clearInterval(window.__ejsBarT);
  if (window.__watchId) fetch(`${API}/watch/${window.__watchId}`, { method: "DELETE", keepalive: true }).catch(() => {});
  try { wnpStop(); } catch { /* */ }
  window.__watchId = null; window.__startWatchParty = null; window.__inNetplay = false; window.__npRoom = null;
  try { delete window.__playPing; } catch { /* */ }
  try { delete window.__sswStartWatch; } catch { window.__sswStartWatch = null; }
  try { delete window.__sswShowChrome; } catch { /* */ }
  try { delete window.__watchAlive; } catch { /* */ }
  try { npStop(); } catch { /* */ }
  try { window.SSPlay && window.SSPlay.postMessage("0"); } catch { /* */ }
  try { screen.orientation.unlock(); } catch { /* */ }
  try { window.__emuFlush?.(); } catch { /* */ }
}
let _exiting = false;
function _exitDest(hash) {
  const path = onIsolatedPlayer() ? "/" : location.pathname;
  return path + "?_=" + Date.now() + (hash || "#/play");
}
// Kill the player without touching the WASM core. getState()/pause() can freeze
// the JS thread (N64/PSX especially), which is why "Exiting…" used to stick.
// RV-21: "Resume where you left off?" card over a browser game. Resume is
// focused and is picked by itself after 10 s; gamepad A = Resume, B = fresh.
function resumePrompt({ meta, shot, resume, fresh }) {
  const host = document.querySelector(".player");
  if (!host || document.getElementById("resume-card")) return;
  // A guest plays on the host's game; resuming its own save does nothing.
  if (window.__npJoining || NP.role === "guest") return;
  let secs = 10, timer = 0, raf = 0, closed = false;
  const when = el("p", { className: "resume-when", textContent: "Checking your last spot…" });
  const count = el("p", { className: "hint resume-count" });
  const yes = el("button", { type: "button", className: "btn", textContent: "▶ Resume" });
  const no = el("button", { type: "button", className: "btn btn-ghost", textContent: "Start fresh" });
  const img = el("img", { className: "resume-shot", alt: "", hidden: true });
  const card = el("div", { id: "resume-card", className: "resume-card", role: "dialog", ariaLabel: "Resume where you left off?" },
    img, el("div", {}, el("h3", { textContent: "Resume where you left off?" }), when,
      el("div", { className: "resume-btns" }, yes, no), count));
  const close = (pick) => {
    if (closed) return; closed = true;
    clearInterval(timer); cancelAnimationFrame(raf); card.remove();
    try { (pick === "fresh" ? fresh : resume)(); } catch { /* */ }
  };
  yes.onclick = () => close("resume");
  no.onclick = () => close("fresh");
  // Dismissed from outside (joined someone's room): no resume, no fresh start.
  card._dismiss = () => { closed = true; clearInterval(timer); cancelAnimationFrame(raf); card.remove(); };
  const stop = () => { clearInterval(timer); count.textContent = ""; };
  card.addEventListener("pointerdown", stop);
  card.addEventListener("keydown", (e) => { if (e.key === "Escape") close("fresh"); else stop(); });
  host.append(card);
  yes.focus({ preventScroll: true });
  count.textContent = `Resuming in ${secs}…`;
  timer = setInterval(() => { secs--; if (secs <= 0) close("resume"); else count.textContent = `Resuming in ${secs}…`; }, 1000);
  // Gamepad: A resumes, B starts fresh (the game ignores both: it is reset or replaced).
  const held = new Set([0, 1].filter((i) => [...(navigator.getGamepads?.() || [])].some((g) => g?.buttons[i]?.pressed)));
  const poll = () => {
    if (closed) return;
    for (const g of navigator.getGamepads?.() || []) {
      if (!g) continue;
      for (const i of [0, 1]) {
        const p = g.buttons[i]?.pressed;
        if (p && !held.has(i)) return close(i === 0 ? "resume" : "fresh");
        if (!p) held.delete(i);
      }
    }
    raf = requestAnimationFrame(poll);
  };
  raf = requestAnimationFrame(poll);
  fetch(meta, { headers: authHdr(), cache: "no-store" }).then((r) => r.ok ? r.json() : null).then((m) => {
    if (!m || closed) { when.textContent = ""; return; }
    const d = new Date(m.at), today = new Date().toDateString() === d.toDateString();
    const t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    when.textContent = `Saved ${today ? `today at ${t}` : `${d.toLocaleDateString([], { month: "short", day: "numeric" })} at ${t}`}${m.device ? ` · ${m.device}` : ""}`;
    if (m.shot) { img.src = shot + "&t=" + m.at; img.onload = () => { img.hidden = false; }; }
  }).catch(() => { when.textContent = ""; });
}

// RV-21: one last resume state (with a thumbnail) before leaving, so Exit
// loses nothing since the 15-second autosave. Capped at 3 s.
let _exitSaving = false;
function exitPlayer() {
  try { window.__rvClips?.stop(); window.__rvClips = null; } catch { /* */ }   // RV-26
  window.__npWith = null;
  document.querySelectorAll("dialog.srm-follow").forEach((d) => d.__pick?.(null));
  if (!_exitSaving && window.__emuUp && typeof window.__emuAutoSave === "function" && !window.__pageUnloading) {
    _exitSaving = true;
    const b = document.querySelector(".player-bar .exit");
    if (b) { b.textContent = "Saving…"; b.disabled = true; }
    let done = false;
    const go = () => { if (!done) { done = true; exitPlayer(); } };
    setTimeout(go, 3000);
    Promise.resolve().then(() => window.__emuAutoSave(true)).catch(() => {}).finally(go);
    return;
  }
  _exitSaving = false;
  window.__emuUp = false;
  document.documentElement.classList.remove("playing");
  forgetSession();
  const btn = document.querySelector(".player-bar .exit");
  if (btn) { btn.textContent = "Exiting…"; btn.disabled = true; }
  try { window.__sswSrmFinal?.(); } catch { /* */ }
  window.__sswSrmFinal = window.__sswSrmAuto = null;
  try { emuCleanup(); } catch { /* */ }
  // The unload notice only runs while a game is still marked running. Exit
  // clears that first, so send it here or the server keeps the netplay room.
  try { navigator.sendBeacon?.(`${API}/play/ping`, JSON.stringify({ cid: CID, bye: true })); } catch { /* */ }
  try { document.querySelector(".player")?.remove(); } catch { /* */ }
  if (_exiting) { location.replace(_exitDest("#/play")); return; }
  _exiting = true;
  location.replace(_exitDest("#/play"));
}
window.exitPlayer = exitPlayer;
window.addEventListener("pageshow", () => { window.__pageUnloading = false; });
// Phones often skip beforeunload; pagehide is the reliable "tab is going".
// The server keeps a 3 s grace for a reload, then frees a guest's seat.
window.addEventListener("pagehide", (e) => {
  if (e.persisted || !window.__emuUp || window.__byeSent) return;
  window.__byeSent = true;
  try { navigator.sendBeacon?.(`${API}/play/ping`, JSON.stringify({ cid: CID, bye: true })); } catch { /* */ }
});
window.addEventListener("beforeunload", () => { window.__pageUnloading = true; if (window.__emuUp) { emuCleanup(); navigator.sendBeacon?.(`${API}/play/ping`, JSON.stringify({ cid: CID, bye: true })); } });

const _seenInv = new Set();
function handlePingReply(d) {
  if (d && Array.isArray(d.with)) window.__npWith = d.with;    // RV-34: who's in this room
  if (!d || !Array.isArray(d.invites)) return;
  for (const inv of d.invites) {
    if (!inv || !inv.id || _seenInv.has(inv.id)) continue;
    // Already in (or joining) that room, e.g. from the app's notification:
    // don't ask again.
    let joining = null;
    try { joining = new URLSearchParams(location.search).get("join"); } catch { /* */ }
    if (inv.room && (inv.room === NP.room || inv.room === window.__npRoom || inv.room === joining)) {
      _seenInv.add(inv.id); ackInvite(inv.id); continue;
    }
    // An invite that arrives while one is already on screen used to be marked
    // seen and then dropped, so the second "Join room" never appeared.
    if (document.getElementById("invite-overlay")) return;
    _seenInv.add(inv.id);
    showInvite(inv);
    break;
  }
}
function ackInvite(id) {
  fetch(`${API}/play/invite/ack`, { method: "POST", headers: { "content-type": "application/json", ...authHdr(), ...notifyHdr() },
    body: JSON.stringify({ id, cid: CID, key: notifySecret() }) }).catch(() => {});
}
function showInvite(inv) {
  if (document.getElementById("invite-overlay")) return;
  if (inv.kind === "stream") {
    const o = el("div", { id: "invite-overlay", className: "help-overlay", onclick: (e) => { if (e.target.id === "invite-overlay") { o.remove(); ackInvite(inv.id); } } },
      el("div", { className: "help-card" },
        el("h3", { textContent: "Someone wants to watch" }),
        el("p", { textContent: `${inv.fromName || "A friend"} would like to watch you play ${inv.name || "your game"}.` }),
        el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:12px" },
          el("button", { className: "btn btn-primary", textContent: "Let them watch",
            onclick: async () => {
              o.remove(); ackInvite(inv.id);
              if (!window.__startWatchParty) { toast("Open your game first, then press Watch in its menu"); return; }
              try { await window.__startWatchParty(true); toast("You're live — friends can watch from Home"); }
              catch { toast("Couldn't start sharing — try Watch in the game menu"); }
            } }),
          el("button", { className: "btn btn-ghost", textContent: "Not now", onclick: () => { ackInvite(inv.id); o.remove(); } }))));
    uiRoot().append(o);
    return;
  }
  const o = el("div", { id: "invite-overlay", className: "help-overlay", onclick: (e) => { if (e.target.id === "invite-overlay") { o.remove(); ackInvite(inv.id); } } },
    el("div", { className: "help-card" },
      el("h3", { textContent: "You're invited" }),
      el("p", { textContent: `${inv.fromName || "Someone"} wants you to play ${inv.name || "a game"}.` }),
      el("p", { className: "hint", textContent: inv.room ? "You'll join as Player 2." : "Host still needs to tap Netplay to create a room." }),
      el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:12px" },
        el("button", { className: "btn btn-primary", textContent: "Join room",
          onclick: () => { o.remove(); ackInvite(inv.id); acceptInvite(inv); } }),
        inv.watch && el("button", { className: "btn btn-ghost", textContent: "Watch",
          onclick: () => { ackInvite(inv.id); o.remove(); location.hash = `#/watch/${inv.watch}`; } }),
        el("button", { className: "btn btn-ghost", textContent: "Not now",
          onclick: () => { ackInvite(inv.id); o.remove(); } }))));
  uiRoot().append(o);
}
async function invitePicker({ sys, file, name, watch }) {
  if (!NP.room) {
    try { await npHost({ sys, file, name }); toast("Room created — pick Player 2"); }
    catch (e) {
      npLog(`invite room create failed: ${e?.message || e}`);
      toast(`Couldn't create a room: ${e?.message || "server unavailable"}`);
      return;
    }
  }
  const ps = await fetch(`${API}/play/stats`).then((r) => r.json()).catch(() => null);
  const people = ((ps && ps.online) || (ps && ps.nowPlaying) || [])
    .filter((x) => x.cid && x.cid !== CID);
  const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } });
  const list = people.length
    ? people.map((p) => el("button", { className: "btn btn-ghost", style: "display:block;width:100%;margin:6px 0;text-align:left",
      textContent: p.game ? `${p.who} — playing ${p.game}` : `${p.who} — browsing`,
      onclick: async () => {
        o.remove();
        try {
          await fetch(`${API}/play/invite`, { method: "POST",
            headers: { "content-type": "application/json", ...authHdr() },
            body: JSON.stringify({ to: p.cid, toUser: p.uid || null, from: CID,
              fromName: AUTH.user?.display || prefs().netplayName || "Someone",
              sys, file, name, watch: watch || null, room: NP.room || window.__npRoom || null, np: true,
              party: PARTY.id || null }) });
          toast(`Invited ${p.who}`);
        } catch { toast("Couldn't send the invite"); }
      } }))
    : [el("p", { className: "hint", textContent: "Nobody else is on the tailnet right now." })];
  o.append(el("div", { className: "help-card" },
    el("h3", { textContent: "Invite someone" }),
    el("p", { className: "hint", textContent: "Anyone online can jump into this game." }),
    ...list,
    el("button", { className: "btn btn-ghost", style: "display:block;width:100%;margin:6px 0", textContent: "🔗 Copy invite link",
      title: "Share a link that opens this game and auto-joins the room",
      onclick: () => copyInviteLink(sys, file, NP.room) }),
    el("button", { className: "btn btn-ghost", style: "margin-top:8px", textContent: "Cancel", onclick: () => o.remove() })));
  uiRoot().append(o);
}
function presenceTick() {
  if (!SELF_HOSTED && !API) return;
  if (window.__emuUp) return;
  fetch(`${API}/play/ping`, {
    method: "POST", headers: { "content-type": "application/json", ...authHdr() },
    body: JSON.stringify({ cid: CID, who: AUTH.user?.display || prefs().netplayName || null, idle: true, notifyKey: notifySecret() }),
  }).then((r) => r.json()).then(handlePingReply).catch(() => {});
}
let _inviteGameTick = 0;
function invitePoll() {
  if (!SELF_HOSTED && !API) return;
  // Polling every 3s while a heavy core is running adds a periodic main-thread
  // fetch+parse that can drop a frame. Slow it down during play; the native
  // wrapper does its own background polling.
  if (window.__emuUp && (_inviteGameTick++ % 4) !== 0) return;
  fetch(`${API}/play/invites?cid=${encodeURIComponent(CID)}`, { headers: { ...authHdr(), ...notifyHdr() }, cache: "no-store" })
    .then((r) => r.json()).then((d) => handlePingReply({ invites: d.invites || [] })).catch(() => {});
}
setInterval(presenceTick, 20000);
setInterval(invitePoll, 3000);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (window.__emuUp) {
      window.__emuAutoSave?.();
      window.__emuFlush?.();
      rememberSession({ room: NP.room || window.__npRoom, np: !!NP.room, role: NP.role || null });
    }
    return;
  }
  presenceTick();
  invitePoll();
  npResumeAfterBackground();
  partyResume().catch(() => {});
});
window.addEventListener("pageshow", () => {
  if (window.__emuUp) {
    npResumeAfterBackground();
    window.__emuAutoSave?.();
  }
});
window.addEventListener("pagehide", () => {
  if (window.__emuUp) {
    window.__emuAutoSave?.();
    window.__emuFlush?.();
  }
});
addEventListener("load", () => { setTimeout(presenceTick, 400); setTimeout(invitePoll, 600); });

/* ---- controller setup panel -------------------------------------------------
   A visual, restylable alternative to EmulatorJS's stock Controls submenu.
   The pad diagram lights up live from the Gamepad API + held keyboard keys;
   click any button to rebind it (next key OR gamepad button is captured).
   Writes straight into EJS_emulator.controls and persists via its saveSettings. */
// gamepad standard button index -> EmulatorJS binding string
const EJS_STD_LABEL = { 0: "BUTTON_1", 1: "BUTTON_2", 2: "BUTTON_3", 3: "BUTTON_4",
  4: "LEFT_TOP_SHOULDER", 5: "RIGHT_TOP_SHOULDER", 6: "LEFT_BOTTOM_SHOULDER", 7: "RIGHT_BOTTOM_SHOULDER",
  8: "SELECT", 9: "START", 10: "LEFT_STICK", 11: "RIGHT_STICK",
  12: "DPAD_UP", 13: "DPAD_DOWN", 14: "DPAD_LEFT", 15: "DPAD_RIGHT" };
// gamepad standard button index -> diagram slot
const STD_SLOT = { 0: "fd", 1: "fr", 2: "fl", 3: "fu", 4: "lb", 5: "rb", 6: "lt", 7: "rt",
  8: "se", 9: "st", 10: "ls", 11: "rs", 12: "du", 13: "dd", 14: "dl", 15: "dr" };
// diagram slot -> EmulatorJS RetroPad button id (16-23 are analog stick axes)
const SLOT_ID = { du: 4, dd: 5, dl: 6, dr: 7, fu: 9, fr: 8, fd: 0, fl: 1,
  lb: 10, rb: 11, lt: 12, rt: 13, ls: 14, rs: 15, se: 2, st: 3,
  "lsx+": 16, "lsx-": 17, "lsy+": 18, "lsy-": 19,
  "rsx+": 20, "rsx-": 21, "rsy+": 22, "rsy-": 23 };
// Analog axes follow the physical sticks automatically; only their keyboard
// fallback is user-bindable.
const ANALOG_SLOTS = new Set(["lsx+", "lsx-", "lsy+", "lsy-", "rsx+", "rsx-", "rsy+", "rsy-"]);
// EJS_core -> face-button labels [bottom, right, left, top]
// What each console button sends, from EmulatorJS's own on-screen pad
// definitions (src/emulator.js, getControlScheme()): console label ->
// RetroPad id (0 B, 1 Y, 2 Select, 3 Start, 8 A, 9 X, 10 L, 11 R, 12 L2,
// 13 R2, 20-23 right stick). The D-pad (4-7) is the same everywhere.
const VPAD_MAP = {
  gba: [["A", 8], ["B", 0], ["L", 10], ["R", 11], ["Start", 3], ["Select", 2]],
  gb: [["A", 8], ["B", 0], ["Start", 3], ["Select", 2]],
  nes: [["A", 8], ["B", 0], ["Start", 3], ["Select", 2]],
  n64: [["A", 0], ["B", 1], ["Z", 12], ["L", 10], ["R", 11], ["Start", 3], ["C ▲", 23, "CU"], ["C ▼", 22, "CD"], ["C ◀", 21, "CL"], ["C ▶", 20, "CR"]],
  nds: [["A", 8], ["B", 0], ["X", 9], ["Y", 1], ["L", 10], ["R", 11], ["Start", 3], ["Select", 2]],
  snes: [["A", 8], ["B", 0], ["X", 9], ["Y", 1], ["L", 10], ["R", 11], ["Start", 3], ["Select", 2]],
  segaMD: [["A", 1], ["B", 0], ["C", 8], ["X", 10], ["Y", 9], ["Z", 11], ["Start", 3], ["Mode", 2]],
  segaMS: [["1", 0], ["2", 8]],
  segaGG: [["1", 0], ["2", 8], ["Start", 3]],
  segaSaturn: [["A", 1], ["B", 0], ["C", 8], ["X", 9], ["Y", 10], ["Z", 11], ["L", 12], ["R", 13], ["Start", 3]],
  atari2600: [["Fire", 0], ["Reset", 3], ["Select", 2]],
  atari7800: [["1", 0], ["2", 8], ["Reset", 9], ["Pause", 3], ["Select", 2]],
  lynx: [["A", 8], ["B", 0], ["Option 1", 10], ["Option 2", 11], ["Start", 3]],
  jaguar: [["A", 8], ["B", 0], ["C", 1], ["Option", 3], ["Pause", 2]],
  vb: [["A", 8], ["B", 0], ["L", 10], ["R", 11], ["Start", 3], ["Select", 2]],
  "3do": [["A", 1], ["B", 0], ["C", 8], ["L", 10], ["R", 11], ["X (stop)", 2], ["P (play)", 3]],
  pce: [["I", 8], ["II", 0], ["Run", 3], ["Select", 2]],
  ngp: [["A", 0], ["B", 8], ["Option", 3]],
  ws: [["A", 8], ["B", 0], ["Start", 3]],
  coleco: [["L", 8], ["R", 0]],
  pcfx: [["I", 8], ["II", 0], ["III", 9], ["IV", 1], ["V", 10], ["VI", 11], ["Run", 3], ["Select", 2]],
  // EmulatorJS's fallback layout (PlayStation and the rest): face buttons by position.
  // A third field is the label on EmulatorJS's touch pad when it differs.
  "*": [["✕ / bottom", 0, "A"], ["○ / right", 8, "B"], ["□ / left", 1, "X"], ["△ / top", 9, "Y"], ["Start", 3], ["Select", 2]],
};
VPAD_MAP.segaCD = VPAD_MAP.sega32x = VPAD_MAP.segaMD;
// RV-23: PlayStation touch pad (EJS_VirtualGamepadSettings format), RetroPad
// ids as in VPAD_MAP.psx. The D-pad stays EmulatorJS's thumb zone.
const PSX_VPAD = [
  { type: "button", text: "△", id: "triangle", location: "right", left: 56, top: 2, bold: true, input_value: 9 },
  { type: "button", text: "□", id: "square", location: "right", left: 8, top: 50, bold: true, input_value: 1 },
  { type: "button", text: "○", id: "circle", location: "right", left: 104, top: 50, bold: true, input_value: 8 },
  { type: "button", text: "✕", id: "cross", location: "right", left: 56, top: 98, bold: true, input_value: 0 },
  { type: "zone", id: "dpad", location: "left", left: "50%", top: "50%", joystickInput: false, inputValues: [4, 5, 6, 7] },
  { type: "button", text: "L1", id: "l1", location: "left", left: 3, top: -90, bold: true, block: true, input_value: 10 },
  { type: "button", text: "L2", id: "l2", location: "left", left: 58, top: -90, bold: true, block: true, input_value: 12 },
  { type: "button", text: "R1", id: "r1", location: "right", right: 3, top: -90, bold: true, block: true, input_value: 11 },
  { type: "button", text: "R2", id: "r2", location: "right", right: 58, top: -90, bold: true, block: true, input_value: 13 },
  { type: "button", text: "Start", id: "start", location: "center", left: 60, fontSize: 15, block: true, input_value: 3 },
  { type: "button", text: "Select", id: "select", location: "center", left: -5, fontSize: 15, block: true, input_value: 2 },
];
// Owner decision 2026-12-23: PlayStation games use matching positions on a
// controller (✕ is ✕). EmulatorJS binds by name (RetroPad B <- the pad's
// "B", i.e. ○), which crossed ✕/○ and □/△. Rebind players whose four face
// buttons are still EmulatorJS's defaults; custom bindings are left alone.
// The defaults are changed too, so "Reset to defaults" stays positional.
const EJS_NAMED_FACE = { 0: "BUTTON_2", 1: "BUTTON_4", 8: "BUTTON_1", 9: "BUTTON_3" };
const PSX_POSITIONAL_FACE = { 0: "BUTTON_1", 1: "BUTTON_3", 8: "BUTTON_2", 9: "BUTTON_4" };
function psxPositionalPad(emu) {
  if (!emu || !emu.controls) return 0;
  const isNamed = (c) => c && Object.entries(EJS_NAMED_FACE).every(([id, v]) => c[id]?.value2 === v);
  const fix = (c) => { for (const [id, v] of Object.entries(PSX_POSITIONAL_FACE)) c[id] = Object.assign({}, c[id], { value2: v }); };
  try { if (emu.defaultControllers) { emu.defaultControllers = JSON.parse(JSON.stringify(emu.defaultControllers)); Object.values(emu.defaultControllers).forEach((c) => isNamed(c) && fix(c)); } } catch { /* */ }
  let n = 0;
  for (const c of Object.values(emu.controls)) if (isNamed(c)) { fix(c); n++; }
  if (n) { try { emu.setupKeys?.(); emu.checkGamepadInputs?.(); emu.saveSettings?.(); } catch { /* */ } }
  return n;
}
// Consoles EmulatorJS has its own touch pad for (EJS_controlScheme values).
const EJS_SCHEMES = new Set(["gba", "gb", "nes", "n64", "nds", "snes", "segaMD", "segaCD", "sega32x", "segaMS", "segaGG",
  "segaSaturn", "atari2600", "atari7800", "lynx", "jaguar", "vb", "3do", "pce", "ngp", "ws", "coleco", "pcfx"]);
VPAD_MAP.psx = [["✕", 0], ["○", 8], ["□", 1], ["△", 9], ["L1", 10], ["R1", 11], ["L2", 12], ["R2", 13], ["Start", 3], ["Select", 2]];
VPAD_MAP.amiga = [["Fire", 0], ["2nd fire", 8]];
// core -> face-button labels [bottom, right, left, top] for the Input settings
// diagram, whose slots are RetroPad B, A, Y, X. Derived from VPAD_MAP (the
// hand-written table had Genesis, N64, NGP, Coleco, Jaguar and 3DO wrong).
const FACE_LBL = Object.fromEntries(Object.entries(VPAD_MAP).filter(([k]) => k !== "*").map(([k, rows]) => {
  const by = (id) => (rows.find((r) => r[1] === id) || [""])[0];
  const out = [by(0), by(8), by(1), by(9)];
  while (out.length && !out[out.length - 1]) out.pop();
  return [k, out];
}));
function buttonCard(core, sys) {
  const emu = window.EJS_emulator;
  const scheme = (() => { try { return emu?.getControlScheme?.() || core; } catch { return core; } })();
  const rows = VPAD_MAP[scheme] || VPAD_MAP[core] || VPAD_MAP["*"];
  const c = (emu?.controls || {})[0] || {};
  const keyName = (v) => { const n = (emu?.keyMap && emu.keyMap[v]) || (typeof v === "string" ? v : ""); return n ? n.replace(/ arrow$/, "").toUpperCase() : "—"; };
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  const isPs = prefs().padLayout === "playstation" || (prefs().padLayout !== "xbox" && pads.some((g) => /dualsense|dualshock|playstation|054c/i.test(g.id)));
  const layout = isPs ? "playstation" : "xbox";
  const pad = (id) => {
    const v = c[id]?.value2;
    if (!v) return "—";
    const m = /^(LEFT|RIGHT)_STICK_(X|Y):([+-])1$/.exec(v);
    if (m) return `${m[1] === "LEFT" ? "Left" : "Right"} stick ${m[2] === "X" ? (m[3] === "+" ? "▶" : "◀") : (m[3] === "+" ? "▼" : "▲")}`;
    return padGlyph(v, layout);
  };
  const arr = (() => { try { return padArrGet(sys); } catch { return {}; } })();
  const touch = (id, label) => {
    const n = [...document.querySelectorAll(".ejs_virtualGamepad_button")].find((b) => b.textContent.trim() === label && b.getBoundingClientRect().width > 0);
    if (!n) return id >= 20 && id <= 23 ? "—" : (document.querySelector(".ejs_virtualGamepad_parent") ? "not on the pad" : "—");
    const k = "btn:" + ([...n.classList].find((x) => /^b_/.test(x)) || "");
    return (arr[k] || {}).h ? "hidden by you" : "on screen";
  };
  const table = el("table", { className: "bcard" },
    el("thead", {}, el("tr", {}, el("th", { textContent: sysName(sys) }), el("th", { textContent: isPs ? "PS5 pad" : "Controller" }),
      el("th", { textContent: "Keyboard" }), el("th", { textContent: "Touch" }))),
    el("tbody", {},
      el("tr", {}, el("td", { textContent: "D-pad" }), el("td", { textContent: [4, 5, 6, 7].map(pad).join(" ") }),
        el("td", { textContent: [4, 5, 6, 7].map((i) => keyName(c[i]?.value)).join(" ") }), el("td", { textContent: "D-pad" })),
      ...rows.map(([label, id, tl]) => el("tr", {},
        el("td", { textContent: label }), el("td", { textContent: pad(id) }),
        el("td", { textContent: keyName(c[id]?.value) }), el("td", { textContent: touch(id, tl || label) })))));
  const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } });
  o.append(el("div", { className: "help-card" },
    el("h3", { textContent: `${sysName(sys)} buttons` }),
    el("p", { className: "hint", textContent: "What to press for each console button, from the bindings in use now. Change them in Input settings." }),
    table,
    el("button", { className: "btn btn-primary", style: "width:100%;margin-top:10px", textContent: "Done", onclick: () => o.remove() })));
  uiRoot().append(o);
}
const CORE_SHOULDERS = new Set(["snes", "nds", "gba", "n64", "psx", "3do", "jaguar", "segaMD", "segaCD", "sega32x", "amiga", "c64", "coleco"]);
const CORE_TRIGGERS = new Set(["nds", "psx", "3do", "n64"]);
const CORE_STICKS = new Set(["nds", "psx", "3do", "n64"]);
const padGlyph = (v, layout) => {
  const ps = (layout || prefs().padLayout || "auto") === "playstation";
  const map = ps
    ? { BUTTON_1: "✕", BUTTON_2: "○", BUTTON_3: "□", BUTTON_4: "△", SELECT: "Share", START: "Options",
        LEFT_TOP_SHOULDER: "L1", RIGHT_TOP_SHOULDER: "R1", LEFT_BOTTOM_SHOULDER: "L2", RIGHT_BOTTOM_SHOULDER: "R2",
        LEFT_STICK: "L3", RIGHT_STICK: "R3", DPAD_UP: "▲", DPAD_DOWN: "▼", DPAD_LEFT: "◀", DPAD_RIGHT: "▶" }
    : { BUTTON_1: "A", BUTTON_2: "B", BUTTON_3: "X", BUTTON_4: "Y", SELECT: "View", START: "Menu",
        LEFT_TOP_SHOULDER: "LB", RIGHT_TOP_SHOULDER: "RB", LEFT_BOTTOM_SHOULDER: "LT", RIGHT_BOTTOM_SHOULDER: "RT",
        LEFT_STICK: "L3", RIGHT_STICK: "R3", DPAD_UP: "▲", DPAD_DOWN: "▼", DPAD_LEFT: "◀", DPAD_RIGHT: "▶" };
  return map[v] || (v || "").replace(/_/g, " ");
};

function padSvg(lbl, showSet) {
  const on = (s) => showSet.has(s);
  const face = (slot, cx, cy) => on(slot)
    ? `<circle class="pad-btn" data-slot="${slot}" cx="${cx}" cy="${cy}" r="14"/>` +
      `<text class="pad-t" x="${cx}" y="${cy + 4}">${lbl[slot] || ""}</text>` : "";
  return `<svg viewBox="0 0 360 210" class="pad-svg" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path class="pad-shell" d="M44 62 Q72 32 132 36 L228 36 Q288 32 316 62 Q344 100 328 142 Q312 184 270 178 Q246 174 234 150 L126 150 Q114 174 90 178 Q48 184 32 142 Q16 100 44 62 Z"/>
  ${on("lb") ? '<rect class="pad-btn" data-slot="lb" x="74" y="22" width="66" height="14" rx="7"/>' : ""}
  ${on("rb") ? '<rect class="pad-btn" data-slot="rb" x="220" y="22" width="66" height="14" rx="7"/>' : ""}
  ${on("lt") ? '<rect class="pad-btn" data-slot="lt" x="86" y="8" width="42" height="11" rx="5"/>' : ""}
  ${on("rt") ? '<rect class="pad-btn" data-slot="rt" x="232" y="8" width="42" height="11" rx="5"/>' : ""}
  <rect class="pad-btn" data-slot="du" x="86" y="70" width="20" height="22" rx="4"/>
  <rect class="pad-btn" data-slot="dd" x="86" y="112" width="20" height="22" rx="4"/>
  <rect class="pad-btn" data-slot="dl" x="64" y="92" width="22" height="20" rx="4"/>
  <rect class="pad-btn" data-slot="dr" x="106" y="92" width="22" height="20" rx="4"/>
  ${face("fu", 288, 74)}${face("fd", 288, 122)}${face("fl", 264, 98)}${face("fr", 312, 98)}
  ${on("ls") ? '<circle class="pad-btn pad-stk" data-slot="ls" cx="150" cy="122" r="17"/>' : ""}
  ${on("rs") ? '<circle class="pad-btn pad-stk" data-slot="rs" cx="210" cy="122" r="17"/>' : ""}
  <rect class="pad-btn" data-slot="se" x="140" y="66" width="24" height="10" rx="5"/>
  <rect class="pad-btn" data-slot="st" x="196" y="66" width="24" height="10" rx="5"/>
</svg>`;
}

// RV-35: arcade games need a coin before Start, the most common "it won't
// start" question. Select is the coin button on every arcade core here.
const ARCADE_CORES = new Set(["arcade", "mame", "fbneo", "mame2003", "mame2003_plus", "fbalpha2012_cps1", "fbalpha2012_cps2"]);
const ARCADE_HOWTO = "Arcade game: press Coin (Select) to add a credit, then Start. Press Coin again for each extra player.";
function arcadeKeysLine() {
  const emu = window.EJS_emulator, c = emu?.controls?.[0];
  if (!c || matchMedia("(pointer: coarse)").matches) return "";   // phones: no keyboard to talk about
  const name = (id) => { const v = c[id]?.value; const n = (emu.keyMap && emu.keyMap[v]) || ""; return n ? n.toUpperCase() : ""; };
  const coin = name(2), start = name(3);
  return coin && start ? ` Keyboard: ${coin} = Coin, ${start} = Start.` : "";
}
function controlsPanel(core, sys) {
  const emu = window.EJS_emulator;
  if (!emu || !emu.controls) { toast("Emulator still loading…"); return; }
  if ($("#ctrl-panel")) return;
  const wasPlaying = !emu.paused;
  try { emu.pause(true); } catch { /* */ }

  let player = 0, listening = null, listeningPad = null, listeningKey = null;
  let prevBtns = [], padIndex = null, rafId = 0;
  const active = {};                         // slot -> Set<source>
  const face = FACE_LBL[core] || ["B", "A", "Y", "X"];
  const lbl = { du: "Up", dd: "Down", dl: "Left", dr: "Right",
    fd: face[0] || "", fr: face[1] || "", fl: face[2] || "", fu: face[3] || "",
    lb: "L", rb: "R", lt: "L2", rt: "R2", ls: "L3", rs: "R3", se: ARCADE_CORES.has(core) ? "Coin" : "Select", st: "Start",
    "lsx+": "X +", "lsx-": "X −", "lsy+": "Y +", "lsy-": "Y −",
    "rsx+": "X +", "rsx-": "X −", "rsy+": "Y +", "rsy-": "Y −" };

  const rows = [{ g: "D-Pad", s: ["du", "dd", "dl", "dr"] },
    { g: "Buttons", s: ["fd", "fr", "fl", "fu"].filter((x) => lbl[x]) }];
  if (CORE_SHOULDERS.has(core)) {
    rows.push({ g: "Shoulders", s: CORE_TRIGGERS.has(core) ? ["lb", "rb", "lt", "rt"] : ["lb", "rb"] });
  }
  if (CORE_STICKS.has(core)) {
    rows.push({ g: "Left stick (analog)", s: ["lsx+", "lsx-", "lsy+", "lsy-"] });
    rows.push({ g: "Right stick (analog)", s: ["rsx+", "rsx-", "rsy+", "rsy-"] });
    rows.push({ g: "Stick press", s: ["ls", "rs"] });
  }
  rows.push({ g: "System", s: ["st", "se"] });
  const showSet = new Set(rows.flatMap((r) => r.s));

  const node = (slot) => svgWrap.querySelector(`[data-slot="${slot}"]`);
  const setSlot = (slot, isOn, src) => {
    const set = active[slot] || (active[slot] = new Set());
    isOn ? set.add(src) : set.delete(src);
    node(slot)?.classList.toggle("on", set.size > 0);
  };
  const tilt = (slot, x, y) => { const n = node(slot); if (n) n.style.transform = `translate(${(x * 7).toFixed(1)}px,${(y * 7).toFixed(1)}px)`; };
  const ctrls = () => emu.controls;
  const apply = () => { try { emu.setupKeys(); emu.checkGamepadInputs(); emu.saveSettings(); } catch { /* */ } render(); };
  const bind = (id, k, v) => { const c = ctrls()[player]; c[id] = Object.assign({}, c[id]); c[id][k] = v; listening = null; apply(); };
  const begin = (id, slot) => { listening = { id, label: lbl[slot] || slot }; render(); };
  const cancel = () => { listening = null; listeningPad = null; listeningKey = null; render(); };
  // EmulatorJS stores .value as a numeric keyCode — pretty-print it
  const KEY_SHORT = { "up arrow": "↑", "down arrow": "↓", "left arrow": "←", "right arrow": "→",
    space: "Space", enter: "Enter", backspace: "⌫", shift: "Shift", ctrl: "Ctrl", alt: "Alt", tab: "Tab", escape: "Esc" };
  const keyName = (v) => (emu.keyMap && emu.keyMap[v]) || (typeof v === "string" ? v : "");
  const kc = (v) => { const n = keyName(v); return KEY_SHORT[n] || (n ? n.toUpperCase() : "—"); };
  // physical gamepad button index -> diagram slot, via the RetroPad binding it drives
  const padSlot = (stdIndex) => {
    const label = EJS_STD_LABEL[stdIndex];
    if (!label) return null;
    const c = ctrls()[player] || {};
    for (const [slot, id] of Object.entries(SLOT_ID)) if (c[id] && c[id].value2 === label) return slot;
    return STD_SLOT[stdIndex] || null;
  };
  const padBtnName = (i) => { if (i < 0) return "—"; const l = EJS_STD_LABEL[i]; return l ? padGlyph(l) : `Button ${i}`; };

  const onKey = (e, down) => {
    if (listening && down) {
      if (e.key === "Escape") return;
      e.preventDefault(); e.stopPropagation();
      bind(listening.id, "value", e.keyCode);
      return;
    }
    if (listeningKey && down) {
      if (e.key === "Escape") return;
      e.preventDefault(); e.stopImmediatePropagation();
      setPref(listeningKey === "fast" ? "ffKey" : listeningKey === "slow" ? "slowKey" : "pttKey", playbackKey(e));
      loadPadBinds();
      listeningKey = null;
      render();
      return;
    }
    const c = ctrls()[player];
    if (!c) return;
    for (const [slot, id] of Object.entries(SLOT_ID)) if (c[id] && c[id].value === e.keyCode) setSlot(slot, down, "key");
  };
  const kd = (e) => onKey(e, true), ku = (e) => onKey(e, false);
  const esc = (e) => { if (e.key === "Escape" && (listening || listeningPad || listeningKey)) { e.preventDefault(); e.stopPropagation(); cancel(); } };

  const poll = () => {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    const gp = (padIndex != null && pads[padIndex]) || pads.find(Boolean);
    if (gp) {
      padIndex = gp.index;
      gp.buttons.forEach((b, i) => { const s = padSlot(i); if (s) setSlot(s, b.pressed || b.value > 0.35, "pad"); });
      const ax = gp.axes || [];
      tilt("ls", ax[0] || 0, ax[1] || 0); tilt("rs", ax[2] || 0, ax[3] || 0);
      const pressed = gp.buttons.findIndex((b, j) => (b.pressed || b.value > 0.5) && !prevBtns[j]);
      if (listening && pressed >= 0 && EJS_STD_LABEL[pressed]) bind(listening.id, "value2", EJS_STD_LABEL[pressed]);
      else if (listeningPad && pressed >= 0) {
        const which = listeningPad; listeningPad = null;
        setPref(which === "fast" ? "ffPadButton" : which === "slow" ? "slowPadButton" : "pttPadButton", pressed);
        loadPadBinds();
        _playbackPad = { fast: false, slow: false, ptt: false };
        render();
      }
      prevBtns = gp.buttons.map((b) => b.pressed || b.value > 0.5);
    }
    rafId = requestAnimationFrame(poll);
  };

  const close = () => {
    cancelAnimationFrame(rafId);
    removeEventListener("keydown", kd, true); removeEventListener("keyup", ku, true); removeEventListener("keydown", esc, true);
    panel.remove();
    if (wasPlaying) { try { emu.play(true); } catch { /* */ } }
  };

  const svgWrap = el("div", { className: "pad-svg-wrap" });
  const mapWrap = el("div", { className: "pad-map" });
  const hint = el("div", { className: "pad-hint" });
  const panel = el("div", { id: "ctrl-panel", onclick: (e) => { if (e.target.id === "ctrl-panel") close(); } });

  // RetroVerse playback shortcuts are not EmulatorJS controls, so they get
  // their own capture: click a chip, then press a key or a controller button.
  const playbackRow = (which, label, idx, keyVal) => el("div", {
      className: "pad-row" + ((listeningPad === which || listeningKey === which) ? " listening" : ""),
    },
    el("span", { className: "pr-name", textContent: label }),
    el("button", { className: "pr-chip kbd" + (keyVal ? "" : " empty"), title: "Keyboard — click, then press a key",
      textContent: listeningKey === which ? "press…" : playbackKeyLabel(keyVal),
      onclick: () => { listening = null; listeningPad = null; listeningKey = which; render(); } }),
    el("button", { className: "pr-chip pad", title: "Gamepad — click, then press a button",
      textContent: listeningPad === which ? "press…" : padBtnName(idx),
      onclick: () => { listening = null; listeningKey = null; listeningPad = which; render(); } }));

  function render() {
    svgWrap.innerHTML = padSvg(lbl, showSet);
    svgWrap.querySelectorAll("[data-slot]").forEach((n) => {
      n.classList.add("clickable");
      n.onclick = () => begin(SLOT_ID[n.dataset.slot], n.dataset.slot);
    });
    mapWrap.replaceChildren(
      el("div", { className: "pad-players" }, ...[0, 1, 2, 3].map((p) =>
        el("button", { className: "pp" + (p === player ? " on" : ""), textContent: "P" + (p + 1),
          onclick: () => { player = p; render(); } }))),
      el("label", { className: "pad-layout-row" }, (() => {
        const s = el("select", {}, ...[["auto", "Auto"], ["xbox", "Xbox"], ["playstation", "PlayStation"]]
          .map(([v, t]) => el("option", { value: v, textContent: t, selected: (prefs().padLayout || "auto") === v })));
        s.onchange = () => { setPref("padLayout", s.value); render(); };
        return s;
      })(), el("span", { className: "hint", textContent: "Controller layout" })),
      ...rows.map((r) => el("div", { className: "pad-grp" }, el("h4", { textContent: r.g }),
        ...r.s.map((slot) => {
          const id = SLOT_ID[slot], c = (ctrls()[player] && ctrls()[player][id]) || {};
          const isL = listening && listening.id === id;
          const kbd = el("button", { className: "pr-chip kbd" + (c.value ? "" : " empty"), title: "Keyboard — click, then press a key",
            textContent: isL ? "press…" : kc(c.value), onclick: () => begin(id, slot) });
          if (ANALOG_SLOTS.has(slot)) {
            // Analog follows the physical stick; show the mapping read-only.
            return el("div", { className: "pad-row" + (isL ? " listening" : "") },
              el("span", { className: "pr-name", textContent: lbl[slot] || slot }), kbd,
              el("span", { className: "pr-chip pad readonly", title: "Maps automatically from your controller's analog stick",
                textContent: (c.value2 || "").split(":")[0] ? "analog" : "—" }));
          }
          return el("div", { className: "pad-row" + (isL ? " listening" : "") },
            el("span", { className: "pr-name", textContent: lbl[slot] || slot }), kbd,
            el("button", { className: "pr-chip pad" + (c.value2 ? "" : " empty"), title: "Gamepad — click, then press a button",
              textContent: c.value2 ? padGlyph(c.value2) : "—", onclick: () => begin(id, slot) }));
        }))),
      el("div", { className: "pad-grp" },
        el("h4", { textContent: "Playback (RetroVerse)" }),
        playbackRow("fast", "Faster (one step per press, up to ×10)", PAD_BINDS.ff, PAD_BINDS.ffKey),
        playbackRow("slow", "Slower (one step per press, down to 1/50)", PAD_BINDS.slow, PAD_BINDS.slowKey),
        playbackRow("ptt", "Push-to-talk", PAD_BINDS.ptt, PAD_BINDS.pttKey)),
      el("div", { className: "pad-acts" },
        el("button", { className: "btn btn-ghost sm", textContent: "Button card…",
          title: "Which button to press for each console button",
          onclick: () => { close(); buttonCard(core, sys); } }),
        sys ? el("button", { className: "btn btn-ghost sm", textContent: "Pad layout…",
          title: "Touch pad size, opacity and position",
          onclick: () => { close(); padLayoutPanel(sys); } }) : null,
        el("button", { className: "btn btn-ghost sm", textContent: "Reset to defaults",
          onclick: () => { try { emu.controls = JSON.parse(JSON.stringify(emu.defaultControllers)); } catch { /* */ } apply(); toast("Controls reset to defaults"); } }),
        el("button", { className: "btn btn-primary sm", textContent: "Done", onclick: close })));
    hint.textContent = listening
      ? `Press a key or controller button for “${listening.label}” — Esc to cancel`
      : listeningKey
        ? `Press a key for ${listeningKey === "fast" ? "fast-forward" : listeningKey === "slow" ? "slow motion" : "push-to-talk"} — Esc to cancel`
        : listeningPad
          ? `Press a controller button for ${listeningPad === "fast" ? "fast-forward" : listeningPad === "slow" ? "slow motion" : "push-to-talk"} — Esc to cancel`
          : "Press buttons on your controller to see them light up. Click any button to rebind it.";
    hint.classList.toggle("live", !!(listening || listeningPad || listeningKey));
  }

  panel.append(el("div", { className: "ctrl-card" },
    el("div", { className: "cc-head" }, el("h3", { textContent: "Input settings" }),
      el("button", { className: "cc-x", ariaLabel: "Close", textContent: "✕", onclick: close })),
    el("div", { className: "cc-body" }, svgWrap, mapWrap), hint));
  uiRoot().append(panel);
  addEventListener("keydown", kd, true); addEventListener("keyup", ku, true); addEventListener("keydown", esc, true);
  render();
  poll();
}

/* ---- routes: movies ----------------------------------------- */
const JF = (SELF_HOSTED ? "" : TS) + "/jellyfin/";
// Episodes show their show's poster (an episode's own picture is a video
// frame, which is what made the shelves look broken before 3.198).
const jfImg = (it) => it.Type === "Episode" && it.SeriesId && it.SeriesPrimaryImageTag
  ? `${JF}Items/${it.SeriesId}/Images/Primary?maxWidth=320&tag=${it.SeriesPrimaryImageTag}`
  : it.ImageTags && it.ImageTags.Primary
    ? `${JF}Items/${it.Id}/Images/Primary?maxWidth=320&tag=${it.ImageTags.Primary}` : null;
const epCode = (e) => [e.ParentIndexNumber != null && `S${e.ParentIndexNumber}`, e.IndexNumber != null && `E${e.IndexNumber}`].filter(Boolean).join(" · ");
// Title + subtitle for a card or player: an episode reads "Show" / "S1 · E3 · Name".
// Some files carry scraped release names ("www.Site.org - Title 2026 1080P DSNP
// WEB-DL…") that Jellyfin never matched; show just the title.
function jfName(n) {
  let t = String(n || "").replace(/^\s*(\[[^\]]*\]\s*)?(www\.)?[a-z0-9-]+\.(org|com|net|to|se|me|cc|io|ws|tv)\s*[-–:]\s*/i, "");
  const cut = t.search(/[ ._]\(?(19|20)\d\d\)?[ ._].*\b(\d{3,4}p|web[- ]?(dl|rip)|bluray|brrip|hdrip|x26[45]|h\.?26[45]|dsnp?|amzn|nf)\b/i);
  if (cut > 0) t = t.slice(0, cut);
  else { const q = t.search(/[ ._](\d{3,4}p|web[- ]?(dl|rip)|bluray|x26[45])\b/i); if (q > 0) t = t.slice(0, q); }
  t = t.replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
  return t || String(n || "");
}
function jfLabel(it) {
  if (it.Type === "Episode") return { t: it.SeriesName || it.Name, s: [epCode(it), it.Name].filter(Boolean).join(" · ") };
  if (it.Type === "Series") return { t: it.Name, s: [it.ProductionYear, it.ChildCount && `${it.ChildCount} season${it.ChildCount === 1 ? "" : "s"}`, it.OfficialRating].filter(Boolean).join(" · ") };
  return { t: jfName(it.Name), s: [it.ProductionYear, it.OfficialRating].filter(Boolean).join(" · ") };
}
const fmtTicks = (t) => { const s = Math.floor(t / 1e7), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
  return (h ? `${h}:${String(m).padStart(2, "0")}` : String(m)) + ":" + String(x).padStart(2, "0"); };
let _jfUser;
const jfUser = () => _jfUser ||= fetch(`${JF}Users`).then((r) => r.json())
  .then((us) => (us.find((u) => !u.Policy?.IsAdministrator) || us[0] || {}).Id).catch(() => null);

async function movieShelf(title, url) {
  const items = await fetch(url).then((r) => r.json())
    .then((d) => Array.isArray(d) ? d : d.Items || []).catch(() => []);
  if (!items.length) return null;
  return shelf({ title, count: items.length, tiles: items.slice(0, 20).map((it) => movieCard(it)) });
}

// Shown when the home server's movie catalog can't be read. Movies play only
// inside RetroVerse, so this offers a retry rather than a link out.
function movieLinkoutPane() {
  return el("section", { className: "pane center" },
    el("div", { className: "big-emoji", textContent: "🎬" }),
    el("h1", { textContent: "Movie library" }),
    el("p", { role: "alert", textContent: "The movie library isn't answering right now. The home server may be starting up or its movie service is off." }),
    el("button", { className: "btn btn-primary", textContent: "Try again", onclick: () => routeMovies() }));
}

// RetroVerse's own movie player. Jellyfin transcodes to HLS (H.264/AAC, so
// old AVI/MPEG-4 files and HEVC both play in a phone WebView) through the
// arcade-server proxy, which holds the Jellyfin key. The resume point is
// saved every 15 s and on close, so "Continue watching" picks it up.
function moviePlay(full, startTicks = 0, { next = null } = {}) {
  document.getElementById("movie-modal")?.remove();
  document.getElementById("tv-player-overlay")?.remove();
  const play = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
  const q = new URLSearchParams({ MediaSourceId: full.Id, DeviceId: `rv-${play}`, PlaySessionId: play,
    VideoCodec: "h264", AudioCodec: "aac", MaxAudioChannels: "2", TranscodingMaxAudioChannels: "2",
    SegmentContainer: "ts", MaxStreamingBitrate: "8000000", AllowVideoStreamCopy: "true", AllowAudioStreamCopy: "true" });
  const src = `${JF}Videos/${full.Id}/master.m3u8?${q}`;
  const video = el("video", { className: "tv-video", controls: true, autoplay: true, playsInline: true });
  const lbl = jfLabel(full);
  const status = el("div", { className: "hint tv-status", textContent: `Loading ${lbl.t}…` });
  const o = el("div", { id: "tv-player-overlay", className: "tv-player-overlay movie-player",
    onclick: (e) => { if (e.target === o) close(); } },
    el("div", { className: "tv-player-card" },
      el("div", { className: "tv-player-head" },
        el("div", {}, el("strong", { textContent: lbl.t }),
          el("div", { className: "hint", textContent: lbl.s })),
        el("button", { className: "cc-x", ariaLabel: "Close", textContent: "✕", onclick: () => close() })),
      video, status));
  let hls = null, dead = false, timer = 0;
  const startSecs = startTicks / 1e7;
  const report = (extra = {}) => {
    const secs = video.currentTime || 0, dur = video.duration || (full.RunTimeTicks || 0) / 1e7;
    const played = dur > 0 && secs / dur > 0.92;
    return fetch(`${API}/jellyfin-progress`, { method: "POST", keepalive: true, headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: full.Id, play, ticks: Math.floor(secs * 1e7), played, ...extra }) }).catch(() => {});
  };
  const close = () => {
    if (dead) return; dead = true;
    clearInterval(timer);
    if ((video.currentTime || 0) > 5) report({ stop: true }); else report({ stop: true, ticks: undefined, played: false });
    try { hls && hls.destroy(); } catch { /* */ }
    try { video.pause(); video.removeAttribute("src"); video.load(); } catch { /* */ }
    o.remove(); setLandscape(false);
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  video.onplaying = () => { if (!dead) { status.textContent = ""; status.classList.remove("bad"); } };
  video.onerror = () => { if (!dead) { status.textContent = "This video couldn't start. Try again in a moment."; status.classList.add("bad"); } };
  // Shows: the next episode starts by itself (next() resolves it, or null).
  video.onended = async () => {
    if (dead || !next) return;
    const n = await Promise.resolve(next()).catch(() => null);
    if (dead || !n) return;
    report({ stop: true, played: true }); close(); moviePlay(n.ep, 0, { next: n.next });
  };
  video.onloadedmetadata = () => { if (!hls && startSecs > 0) video.currentTime = startSecs; };
  loadHls().then((Hls) => {
    if (dead) return;
    if (!Hls?.isSupported()) { video.src = src; video.play?.().catch(() => {}); return; }
    hls = new Hls({ enableWorker: true, startPosition: startSecs > 0 ? startSecs : -1, maxBufferLength: 30 });
    hls.on(Hls.Events.ERROR, (_e, d) => { if (d?.fatal && !dead) { status.textContent = `Playback error (${d.details || "network"}). Close and try again.`; status.classList.add("bad"); } });
    hls.loadSource(src); hls.attachMedia(video);
  }).catch(() => { if (!dead) { video.src = src; video.play?.().catch(() => {}); } });
  timer = setInterval(() => { if (!video.paused && video.currentTime > 5) report(); }, 15000);
  uiRoot().append(o);
  setLandscape(true);
  setTimeout(() => { try { video.focus(); } catch { /* */ } }, 200);
}

function movieCard(it) {
  const art = el("div", { className: "tile-art" });
  const src = jfImg(it);
  if (src) art.append(el("img", { src, loading: "lazy", alt: it.SeriesName || it.Name }));
  else art.append(el("div", { className: "ph", textContent: it.Name }));
  const lbl = jfLabel(it);
  const a = el("a", { className: "tile wide", href: "javascript:void 0",
    onclick: () => it.Type === "Series" ? seriesDetail(it) : movieDetail(it) }, art,
    el("div", { className: "tile-cap" },
      el("div", { className: "t", textContent: lbl.t }),
      el("div", { className: "s", textContent: lbl.s })));
  return a;
}
async function movieDetail(it) {
  const uid = await jfUser();
  const full = await fetch(uid ? `${JF}Users/${uid}/Items/${it.Id}` : `${JF}Items/${it.Id}?Fields=Overview,Genres,People`).then((r) => r.ok ? r.json() : it).catch(() => it);
  const resume = full.UserData?.PlaybackPositionTicks || 0;
  const back = full.BackdropImageTags && full.BackdropImageTags[0]
    ? `${JF}Items/${full.Id}/Images/Backdrop/0?maxWidth=1200&tag=${full.BackdropImageTags[0]}` : jfImg(full);
  const o = el("div", { id: "movie-modal", role: "dialog", ariaModal: "true", tabIndex: -1,
    onclick: (e) => { if (e.target.id === "movie-modal") o.remove(); } },
    el("div", { className: "mv-card" },
      back && el("div", { className: "mv-back", style: `background-image:url("${back}")` }),
      el("button", { className: "mv-x", textContent: "✕", onclick: () => o.remove() }),
      el("div", { className: "mv-body" },
        el("h2", { textContent: jfLabel(full).t }),
        full.Type === "Episode" && el("div", { className: "mv-meta", textContent: jfLabel(full).s }),
        el("div", { className: "mv-meta", textContent: [full.ProductionYear,
          full.RunTimeTicks && Math.round(full.RunTimeTicks / 600000000) + " min",
          (full.Genres || []).slice(0, 3).join(", "), full.OfficialRating].filter(Boolean).join("  ·  ") }),
        full.Overview && el("p", { className: "mv-ov", textContent: full.Overview }),
        el("div", { className: "mv-acts" }, ...(resume > 0 ? [
          el("button", { className: "btn btn-primary", textContent: `▶ Resume from ${fmtTicks(resume)}`, onclick: () => moviePlay(full, resume) }),
          el("button", { className: "btn", textContent: "Start over", onclick: () => moviePlay(full, 0) }),
        ] : [el("button", { className: "btn btn-primary", textContent: "▶ Play", onclick: () => moviePlay(full, 0) })])))));
  uiRoot().append(o);
}

// A show: its seasons as chips, the episodes of the chosen season as a list.
// Opens on the season of the next episode to watch. Playing an episode goes
// on to the next one by itself, across seasons.
async function seriesDetail(it) {
  document.getElementById("movie-modal")?.remove();
  const uid = await jfUser();
  const uq = uid ? `UserId=${uid}&` : "";
  const [full, seasons, nextUp] = await Promise.all([
    fetch(uid ? `${JF}Users/${uid}/Items/${it.Id}` : `${JF}Items/${it.Id}`).then((r) => r.ok ? r.json() : it).catch(() => it),
    fetch(`${JF}Shows/${it.Id}/Seasons?${uq}Fields=ItemCounts`).then((r) => r.json()).then((d) => d.Items || []).catch(() => []),
    uid ? fetch(`${JF}Shows/NextUp?UserId=${uid}&SeriesId=${it.Id}&Limit=1`).then((r) => r.json()).then((d) => (d.Items || [])[0]).catch(() => null) : null,
  ]);
  const epCache = new Map();
  const episodes = (sid) => epCache.get(sid) || (epCache.set(sid, fetch(`${JF}Shows/${it.Id}/Episodes?${uq}SeasonId=${sid}&Fields=Overview`)
    .then((r) => r.json()).then((d) => d.Items || []).catch(() => [])), epCache.get(sid));
  // next(ep): the episode after it, then the next season's first.
  const after = (ep) => async () => {
    const si = seasons.findIndex((x) => x.Id === ep.SeasonId);
    const list = await episodes(ep.SeasonId), i = list.findIndex((x) => x.Id === ep.Id);
    let n = list[i + 1];
    if (!n && si >= 0 && seasons[si + 1]) n = (await episodes(seasons[si + 1].Id))[0];
    return n ? { ep: n, next: after(n) } : null;
  };
  const playEp = (ep) => moviePlay(ep, ep.UserData?.PlaybackPositionTicks || 0, { next: after(ep) });
  const back = full.BackdropImageTags && full.BackdropImageTags[0]
    ? `${JF}Items/${full.Id}/Images/Backdrop/0?maxWidth=1200&tag=${full.BackdropImageTags[0]}` : jfImg(full);
  const list = el("div", { className: "ep-list" });
  const chips = el("div", { className: "ep-seasons", role: "tablist" });
  const showSeason = async (sea) => {
    chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.id === sea.Id)));
    list.replaceChildren(spinnerEl());
    const eps = await episodes(sea.Id);
    list.replaceChildren(...eps.map((ep) => {
      const pos = ep.UserData?.PlaybackPositionTicks || 0, dur = ep.RunTimeTicks || 0;
      return el("button", { className: "ep-row" + (ep.UserData?.Played ? " seen" : ""), onclick: () => playEp(ep) },
        el("span", { className: "ep-n", textContent: ep.IndexNumber ?? "•" }),
        el("span", { className: "ep-t" }, el("b", { textContent: ep.Name }),
          el("small", { textContent: [dur && Math.round(dur / 600000000) + " min", ep.UserData?.Played && "watched",
            pos > 0 && `stopped at ${fmtTicks(pos)}`].filter(Boolean).join(" · ") })),
        pos > 0 && dur > 0 && el("i", { className: "ep-prog", style: `--p:${Math.min(100, pos / dur * 100).toFixed(1)}%` }));
    }));
    if (!eps.length) list.replaceChildren(el("p", { className: "hint", textContent: "No episodes found in this season." }));
  };
  seasons.forEach((sea) => chips.append(el("button", { role: "tab", textContent: sea.Name, dataset: { id: sea.Id }, onclick: () => showSeason(sea) })));
  const o = el("div", { id: "movie-modal", role: "dialog", ariaModal: "true", tabIndex: -1,
    onclick: (e) => { if (e.target.id === "movie-modal") o.remove(); } },
    el("div", { className: "mv-card mv-series" },
      back && el("div", { className: "mv-back", style: `background-image:url("${back}")` }),
      el("button", { className: "mv-x", textContent: "✕", onclick: () => o.remove() }),
      el("div", { className: "mv-body" },
        el("h2", { textContent: full.Name }),
        el("div", { className: "mv-meta", textContent: [full.ProductionYear, `${seasons.length} season${seasons.length === 1 ? "" : "s"}`,
          (full.Genres || []).slice(0, 3).join(", "), full.OfficialRating].filter(Boolean).join("  ·  ") }),
        full.Overview && el("p", { className: "mv-ov", textContent: full.Overview }),
        nextUp && el("div", { className: "mv-acts" }, el("button", { className: "btn btn-primary",
          textContent: `▶ ${nextUp.UserData?.PlaybackPositionTicks ? "Resume" : "Play"} ${epCode(nextUp)}`, onclick: () => playEp(nextUp) })),
        seasons.length > 1 && chips, list)));
  uiRoot().append(o);
  o.addEventListener("keydown", (e) => { if (e.key === "Escape") o.remove(); });
  o.focus();
  const start = (nextUp && seasons.find((x) => x.Id === nextUp.SeasonId)) || seasons[0];
  if (start) showSeason(start); else list.replaceChildren(el("p", { className: "hint", textContent: "No episodes found for this show." }));
}

async function routeMovies() {
  const token = ++state.render;
  spinner();
  document.title = "Movies & TV — RetroVerse";
  const probe = await fetch(`${JF}Items?IncludeItemTypes=Movie&Recursive=true&Limit=0&EnableTotalRecordCount=true`)
    .then((r) => r.ok ? r.json() : null).catch(() => null);
  if (token !== state.render) return;
  if (!probe) { view.replaceChildren(movieLinkoutPane()); return; }
  const total = probe.TotalRecordCount || 0;
  const genres = await fetch(`${JF}Genres?IncludeItemTypes=Movie&Recursive=true&SortBy=SortName`)
    .then((r) => r.json()).then((d) => d.Items.map((g) => g.Name)).catch(() => []);

  const fText = el("input", { className: "movie-filter", type: "search", placeholder: "Search movies…" });
  const fGenre = el("select", { className: "movie-filter" }, el("option", { value: "", textContent: "All genres" }),
    ...genres.map((g) => el("option", { value: g, textContent: g })));
  const fSort = el("select", { className: "movie-filter" },
    el("option", { value: "SortName", textContent: "A–Z" }),
    el("option", { value: "ProductionYear,SortName", textContent: "Newest" }),
    el("option", { value: "DateCreated,SortName", textContent: "Recently added" }),
    el("option", { value: "Random", textContent: "Shuffle" }),
    el("option", { value: "CommunityRating,SortName", textContent: "Top rated" }));
  const box = el("div", {});
  const head = el("div", { className: "shelf-head" }, el("h2", { textContent: "Movies" }),
    el("span", { className: "count", id: "mv-count", textContent: total.toLocaleString() }));

  const shelves = el("div");
  view.replaceChildren(el("div", { className: "wrap" },
    shelves,
    el("section", { className: "shelf", style: "padding:22px 0 0" }, head),
    el("div", { className: "grid-tools", style: "padding:0" }, fText, fGenre, fSort),
    box));

  // Continue watching + Just added rows (best-effort)
  (async () => {
    const uid = await jfUser();
    const frag2 = document.createDocumentFragment();
    const [cw, nu, tv] = await Promise.all([
      uid && movieShelf("Continue watching",
        `${JF}Users/${uid}/Items/Resume?IncludeItemTypes=Movie,Episode&Limit=20&Fields=ProductionYear,OfficialRating&EnableImageTypes=Primary`),
      uid && movieShelf("Next up", `${JF}Shows/NextUp?UserId=${uid}&Limit=20`),
      movieShelf("TV shows", `${JF}Items?IncludeItemTypes=Series&Recursive=true&SortBy=SortName&Limit=60&Fields=ProductionYear,OfficialRating,ChildCount`),
    ]);
    for (const x of [cw, nu, tv]) if (x) frag2.append(x);
    const la = await movieShelf("Just added",
      `${JF}Items?IncludeItemTypes=Movie&Recursive=true&SortBy=DateCreated&SortOrder=Descending&Limit=20&Fields=ProductionYear,OfficialRating`);
    if (la) frag2.append(la);
    if (location.hash.startsWith("#/movies")) shelves.replaceWith(frag2);
  })();

  let loaded = [], idx = 0, busy = false, done = false, myToken;
  const PAGEM = 60;
  const load = async (reset) => {
    if (busy) return; busy = true;
    if (reset) { loaded = []; idx = 0; done = false; myToken = Symbol(); box.replaceChildren(spinnerEl()); }
    const t = myToken;
    const p = new URLSearchParams({ IncludeItemTypes: "Movie", Recursive: "true",
      Fields: "PrimaryImageAspectRatio,ProductionYear,OfficialRating",
      ImageTypeLimit: "1", StartIndex: idx, Limit: PAGEM,
      SortBy: fSort.value === "Random" ? "Random" : fSort.value,
      SortOrder: /Year|Rating|DateCreated/.test(fSort.value) ? "Descending" : "Ascending" });
    if (fText.value.trim()) p.set("SearchTerm", fText.value.trim());
    if (fGenre.value) p.set("Genres", fGenre.value);
    const res = await fetch(`${JF}Items?${p}`).then((r) => r.json()).catch(() => ({ Items: [] }));
    if (t !== myToken) { busy = false; return; }
    loaded.push(...res.Items); idx += res.Items.length;
    if (res.Items.length < PAGEM) done = true;
    const grid = box.querySelector(".tile-grid") || el("div", { className: "tile-grid", style: "padding:0" });
    if (reset) grid.replaceChildren();
    res.Items.forEach((it) => grid.append(movieCard(it)));
    const more = el("button", { className: "more", textContent: "Show more",
      onclick: () => load(false) });
    box.replaceChildren(grid);
    if (!done) box.append(more);
    else if (!loaded.length) box.replaceChildren(el("div", { className: "empty-state", textContent: "No movies match." }));
    busy = false;
  };
  fText.oninput = debounce(() => load(true), 350);
  fGenre.onchange = fSort.onchange = () => load(true);
  load(true);
}
const spinnerEl = () => el("div", { className: "spinner", textContent: "Loading…" });

/* ---- music: a player that survives navigation --------------- */
const cleanAlbum = (n) => parseAlbum(n).album;
function parseAlbum(name) {
  const m = name.match(/^(.+?)\s+[-–]\s+(.+)$/);
  let artist = m ? m[1] : "";
  let album = (m ? m[2] : name)
    .replace(/\[[^\]]*\]/g, "").replace(/\([^)]*\)/g, "")
    .replace(/\s[-–]\s*[A-Za-z0-9]{1,14}$/, "")     // trailing "-Sc4r3cr0w" release tag
    .replace(/(\s+(FLAC|MP3|320kbps|320|V0|WEB|vtwin88cube?))+$/i, "")
    .replace(/\s{2,}/g, " ").trim();
  artist = artist.replace(/\[[^\]]*\]/g, "").replace(/\s{2,}/g, " ").trim();
  return { artist, album: album || name };
}
const fmtTime = (s) => !isFinite(s) || s < 0 ? "0:00"
  : `${(s / 60) | 0}:${String((s % 60) | 0).padStart(2, "0")}`;
function shuffleInPlace(a) { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; }

// order = [{alb, tr}] play queue; pos = index into it; ctxAlb = source album (-1 = whole library)
// the page owns the OS media session only in a browser; inside the native
// wrapper the app runs its own MediaSession (SSMediaBridge) to avoid flicker.
const MS = (!IN_APP && "mediaSession" in navigator) ? navigator.mediaSession : null;
const MP = { data: null, ai: null, order: [], pos: -1, ctxAlb: -1, alb: -1, tr: -1,
  shuffle: false, repeat: "off", ctx: null, an: null, src: null, _viz: 0 };
// Favorites are keyed by file path (3.137); the old "album:track" index keys
// broke whenever the library changed, so they are dropped.
const MUSIC_FAVS = "ssw:music-favorites";
const musicFavs = () => LS.get(MUSIC_FAVS, []).filter((k) => !/^\d+:\d+$/.test(k));
const toggleMusicFav = (key) => { const f = musicFavs(), i = f.indexOf(key); i >= 0 ? f.splice(i, 1) : f.push(key); LS.set(MUSIC_FAVS, f); };
// Album objects from the tag-based index (RV-14) carry artist/album/cover;
// older indexes only had a folder name.
const albMeta = (a) => (a && a.kind ? { artist: a.artist || "", album: a.album || a.name } : parseAlbum(a?.name || ""));
const trackArtist = (a, t) => (t && t.artist) || albMeta(a).artist;
const musicArtUrl = (a) => (typeof a === "string" ? MUSIC_BASE + "art/" + encodeURIComponent(a)
  : a.cover ? MUSIC_BASE + "cover/" + encodeURIComponent(a.cover) : MUSIC_BASE + "art/" + encodeURIComponent(a.name));
const mpCur = () => MP.order[MP.pos] || null;
const allTrackRefs = () => MP.data.albums.flatMap((a, alb) => a.tracks.map((_, tr) => ({ alb, tr })));
const albTrackRefs = (alb) => MP.data.albums[alb].tracks.map((_, tr) => ({ alb, tr }));

async function mpData() {
  if (!MP.data) MP.data = await fetch(MUSIC_BASE + "index.json").then((r) => r.json()).catch(() => null);
  return MP.data;
}
function mpBar() {
  let b = $("#mini-player");
  if (b) return b;
  const prog = el("div", { className: "mp-prog", id: "mp-prog" }, el("i", { id: "mp-prog-fill" }));
  prog.onclick = (e) => {
    const ai = MP.ai; if (!ai || !isFinite(ai.duration)) return;
    const r = prog.getBoundingClientRect();
    ai.currentTime = ((e.clientX - r.left) / r.width) * ai.duration;
  };
  b = el("div", { id: "mini-player", hidden: true },
    el("img", { id: "mp-art", alt: "", hidden: true }),
    el("button", { className: "mp-b", id: "mp-prev", textContent: "⏮", title: "Previous", onclick: mpPrev }),
    el("button", { className: "mp-b mp-play", id: "mp-toggle", textContent: "▶", onclick: mpToggle }),
    el("button", { className: "mp-b", id: "mp-next", textContent: "⏭", title: "Next", onclick: mpNext }),
    el("div", { className: "mp-meta", id: "mp-meta" },
      el("div", { className: "mp-t", id: "mp-title", onclick: () => { location.hash = "#/music" + (MP.alb >= 0 ? "/" + MP.alb : ""); } }),
      el("div", { className: "mp-s", id: "mp-sub" }),
      el("div", { className: "mp-prog-row" }, el("span", { id: "mp-cur", textContent: "0:00" }), prog, el("span", { id: "mp-dur", textContent: "0:00" }))),
    el("button", { className: "mp-b mp-sh", id: "mp-shuffle", textContent: "🔀", title: "Shuffle", onclick: mpToggleShuffle }),
    el("button", { className: "mp-b mp-rp", id: "mp-repeat", textContent: "🔁", title: "Repeat", onclick: mpCycleRepeat }),
    el("button", { className: "mp-b", id: "mp-close", textContent: "✕", title: "Stop", onclick: mpStop }));
  b.append(el("label", { className: "mp-volume", title: "Volume" },
    el("span", { textContent: "🔊" }),
    el("input", { id: "mp-volume", type: "range", min: "0", max: "1", step: "0.01", value: "1",
      oninput: (e) => { if (MP.ai) MP.ai.volume = +e.target.value; } })));
  document.body.append(b);
  return b;
}
function mpAudio() {
  if (MP.ai) return MP.ai;
  MP.ai = $("#player-audio");
  MP.ai.hidden = true;
  MP.ai.addEventListener("ended", () => { if (MP.repeat === "one") { MP.ai.currentTime = 0; MP.ai.play(); } else mpNext(); });
  MP.ai.addEventListener("play", mpSync);
  MP.ai.addEventListener("pause", mpSync);
  MP.ai.addEventListener("timeupdate", mpTick);
  MP.ai.addEventListener("loadedmetadata", mpTick);
  if (MS) {
    const set = (a, fn) => { try { MS.setActionHandler(a, fn); } catch { /* unsupported */ } };
    set("play", () => { MP.ai.play(); });
    set("pause", () => { MP.ai.pause(); });
    set("previoustrack", () => mpPrev());
    set("nexttrack", () => mpNext());
    set("stop", () => mpStop());
    set("seekto", (e) => { if (e.seekTime != null && isFinite(MP.ai.duration)) MP.ai.currentTime = e.seekTime; });
    set("seekforward", (e) => { MP.ai.currentTime = Math.min(MP.ai.duration || 1e9, MP.ai.currentTime + (e.seekOffset || 10)); });
    set("seekbackward", (e) => { MP.ai.currentTime = Math.max(0, MP.ai.currentTime - (e.seekOffset || 10)); });
  }
  return MP.ai;
}
function mpTick() {
  const ai = MP.ai; if (!ai) return;
  const f = $("#mp-prog-fill");
  if (f && isFinite(ai.duration)) f.style.width = (ai.currentTime / ai.duration * 100) + "%";
  const c = $("#mp-cur"), d = $("#mp-dur");
  if (c) c.textContent = fmtTime(ai.currentTime);
  if (d) d.textContent = fmtTime(ai.duration);
  if (MS && isFinite(ai.duration) && "setPositionState" in MS) {
    try { MS.setPositionState({ duration: ai.duration, position: ai.currentTime, playbackRate: ai.playbackRate }); } catch { /* */ }
  }
}
function mpViz(canvas) {
  const ai = mpAudio();
  try {
    if (!MP.ctx) {
      MP.ctx = new (window.AudioContext || window.webkitAudioContext)();
      MP.src = MP.ctx.createMediaElementSource(ai);
      MP.an = MP.ctx.createAnalyser(); MP.an.fftSize = 128;
      MP.src.connect(MP.an); MP.an.connect(MP.ctx.destination);
    }
    MP.ctx.resume?.();
  } catch { return; }
  if (!canvas) return;
  const g = canvas.getContext("2d");
  const bins = MP.an.frequencyBinCount, buf = new Uint8Array(bins);
  cancelAnimationFrame(MP._viz);
  const draw = () => {
    MP._viz = requestAnimationFrame(draw);
    if (!canvas.isConnected) return cancelAnimationFrame(MP._viz);
    const w = canvas.width = canvas.clientWidth, h = canvas.height = canvas.clientHeight;
    MP.an.getByteFrequencyData(buf);
    g.clearRect(0, 0, w, h);
    const bw = w / bins;
    for (let i = 0; i < bins; i++) {
      const v = buf[i] / 255, bh = v * h;
      const grad = g.createLinearGradient(0, h, 0, h - bh);
      grad.addColorStop(0, "#22e0ff"); grad.addColorStop(1, "#ff33c6");
      g.fillStyle = grad;
      g.fillRect(i * bw + 1, h - bh, bw - 2, bh);
    }
  };
  draw();
}
function mpSync() {
  const ai = MP.ai; if (!ai) return;
  const playing = !ai.paused && !ai.ended;
  const t = $("#mp-toggle"); if (t) t.textContent = playing ? "⏸" : "▶";
  $$(".track").forEach((r) => r.classList.toggle("playing",
    +r.dataset.alb === MP.alb && +r.dataset.tr === MP.tr));
  $$(".album-btn").forEach((b) => b.classList.toggle("nowplaying", +b.dataset.alb === MP.alb));
  if (MS && MP.data && MP.alb >= 0) {
    const alb = MP.data.albums[MP.alb], tr = alb.tracks[MP.tr], meta = albMeta(alb);
    const art = alb.art ? [{ src: new URL(musicArtUrl(alb), location.href).href, sizes: "512x512", type: "image/jpeg" }] : [];
    MS.metadata = new MediaMetadata({
      title: tr.title, album: meta.album, artist: trackArtist(alb, tr) || "RetroVerse", artwork: art });
    MS.playbackState = playing ? "playing" : "paused";
  }
  const q = $("#mp-queue-list");
  if (q) $$("#mp-queue-list .qrow").forEach((r, i) => r.classList.toggle("playing", i === MP.pos));
  if (window.SSMusic) mpEmit();
}
function mpLoad(pos) {
  const d = MP.data; if (!d) return;
  MP.pos = Math.max(0, Math.min(pos, MP.order.length - 1));
  const ref = mpCur(); if (!ref) return;
  MP.alb = ref.alb; MP.tr = ref.tr;
  const alb = d.albums[ref.alb], tk = alb.tracks[ref.tr], m = albMeta(alb);
  const ai = mpAudio();
  ai.src = MUSIC_BASE + "file/" + tk.file.split("/").map(encodeURIComponent).join("/");
  ai.play().catch(() => {});
  mpBar().hidden = false;
  document.body.classList.add("has-mp");
  $("#mp-title").textContent = tk.title;
  $("#mp-sub").textContent = [trackArtist(alb, tk), m.album].filter(Boolean).join(" — ");
  const art = $("#mp-art");
  if (alb.art) { art.onerror = () => { art.hidden = true; }; art.src = musicArtUrl(alb); art.hidden = false; } else art.hidden = true;
  document.title = `▶ ${tk.title} — RetroVerse`;
  mpViz();
  mpSync();
}
function mpQueueAlbum(albIdx, shuffle) {
  MP.ctxRefs = null;
  MP.ctxAlb = albIdx;
  MP.shuffle = !!shuffle;
  MP.order = albTrackRefs(albIdx);
  if (shuffle) shuffleInPlace(MP.order);
  $("#mp-shuffle")?.classList.toggle("on", MP.shuffle);
  mpLoad(0);
  renderQueue();
}
// play a list of {alb,tr} refs (an artist, favorites, search results)
function mpQueueRefs(refs, shuffle, startAt = 0) {
  if (!refs.length) return;
  MP.ctxAlb = -1; MP.ctxRefs = refs.slice();
  MP.shuffle = !!shuffle;
  MP.order = refs.slice();
  if (shuffle) shuffleInPlace(MP.order);
  else if (startAt) { MP.order = refs.slice(); }
  $("#mp-shuffle")?.classList.toggle("on", MP.shuffle);
  mpLoad(shuffle ? 0 : startAt);
  renderQueue();
}
function mpQueueAll(shuffle) {
  MP.ctxRefs = null;
  MP.ctxAlb = -1;
  MP.shuffle = !!shuffle;
  MP.order = allTrackRefs();
  if (shuffle) shuffleInPlace(MP.order);
  $("#mp-shuffle")?.classList.toggle("on", MP.shuffle);
  mpLoad(0);
  renderQueue();
}
// clicking a track in a list
function mpPlayTrackAt(albIdx, trIdx) {
  if (MP.ctxAlb === albIdx && MP.order.length) {
    const at = MP.order.findIndex((x) => x.alb === albIdx && x.tr === trIdx);
    if (at >= 0) return mpLoad(at);
  }
  // fresh context from this album
  MP.ctxRefs = null;
  MP.ctxAlb = albIdx;
  MP.order = albTrackRefs(albIdx);
  if (MP.shuffle) {
    const pick = MP.order.splice(trIdx, 1)[0];
    shuffleInPlace(MP.order);
    MP.order.unshift(pick);
    mpLoad(0);
  } else mpLoad(trIdx);
  renderQueue();
}
function mpToggle() { const ai = MP.ai; if (!ai) return; ai.paused ? ai.play().catch(() => {}) : ai.pause(); }
function mpNext() {
  if (!MP.order.length) return;
  if (MP.pos + 1 < MP.order.length) return mpLoad(MP.pos + 1);
  if (MP.repeat === "all") return mpLoad(0);
  // reached the end
  MP.ai && MP.ai.pause();
}
function mpPrev() {
  if (!MP.order.length) return;
  if (MP.ai && MP.ai.currentTime > 3) { MP.ai.currentTime = 0; return; }
  if (MP.pos > 0) return mpLoad(MP.pos - 1);
  if (MP.repeat === "all") return mpLoad(MP.order.length - 1);
  MP.ai.currentTime = 0;
}
function mpToggleShuffle() {
  MP.shuffle = !MP.shuffle;
  $("#mp-shuffle")?.classList.toggle("on", MP.shuffle);
  const cur = mpCur();
  const base = MP.ctxRefs ? MP.ctxRefs.slice() : MP.ctxAlb >= 0 ? albTrackRefs(MP.ctxAlb) : allTrackRefs();
  if (MP.shuffle && cur) {
    const rest = base.filter((x) => !(x.alb === cur.alb && x.tr === cur.tr));
    shuffleInPlace(rest);
    MP.order = [cur, ...rest]; MP.pos = 0;
  } else if (cur) {
    MP.order = base;
    MP.pos = base.findIndex((x) => x.alb === cur.alb && x.tr === cur.tr);
  }
  toast(MP.shuffle ? "🔀 Shuffle on" : "Shuffle off");
  renderQueue(); mpSync();
}
function mpCycleRepeat() {
  MP.repeat = MP.repeat === "off" ? "all" : MP.repeat === "all" ? "one" : "off";
  const b = $("#mp-repeat");
  if (b) { b.textContent = MP.repeat === "one" ? "🔂" : "🔁"; b.classList.toggle("on", MP.repeat !== "off"); }
  toast(MP.repeat === "off" ? "Repeat off" : MP.repeat === "all" ? "🔁 Repeat album" : "🔂 Repeat track");
}
function mpStop() {
  if (MP.ai) { MP.ai.pause(); MP.ai.removeAttribute("src"); MP.ai.load(); }
  MP.order = []; MP.pos = MP.alb = MP.tr = -1; MP.ctxAlb = -1;
  const b = $("#mini-player"); if (b) b.hidden = true;
  document.body.classList.remove("has-mp");
  cancelAnimationFrame(MP._viz);
  if (MS) MS.playbackState = "none";
}

// stable API for the native app wrapper (media-session bridge)
window.SSMusic = {
  next: () => mpNext(),
  prev: () => mpPrev(),
  toggle: () => mpToggle(),
  play: () => MP.ai && MP.ai.play().catch(() => {}),
  pause: () => MP.ai && MP.ai.pause(),
  stop: () => mpStop(),
  seek: (sec) => { if (MP.ai && isFinite(MP.ai.duration)) MP.ai.currentTime = Math.max(0, Math.min(+sec || 0, MP.ai.duration)); },
  getState: () => {
    const ai = MP.ai, cur = mpCur();
    if (!ai || !cur || !MP.data) return { playing: false, active: false };
    const alb = MP.data.albums[cur.alb], m = albMeta(alb);
    return {
      active: true,
      playing: !ai.paused && !ai.ended,
      title: alb.tracks[cur.tr].title,
      artist: trackArtist(alb, alb.tracks[cur.tr]) || "RetroVerse",
      album: m.album,
      artworkUrl: alb.art ? new URL(musicArtUrl(alb), location.href).href : null,
      position: ai.currentTime || 0,
      duration: isFinite(ai.duration) ? ai.duration : 0,
      shuffle: MP.shuffle,
      repeat: MP.repeat,
      queueLength: MP.order.length,
      queuePos: MP.pos,
    };
  },
};
// fired on every track / play-state change so the wrapper can update the native session without polling
function mpEmit() {
  try { window.dispatchEvent(new CustomEvent("ssmusic", { detail: window.SSMusic.getState() })); } catch { /* */ }
  if (window.SSMediaBridge?.update) try { window.SSMediaBridge.update(JSON.stringify(window.SSMusic.getState())); } catch { /* */ }
}
function renderQueue() {
  const host = $("#mp-queue-list"); if (!host) return;
  const panel = host.closest(".queue-panel");
  if (panel) panel.hidden = MP.pos < 0 || !MP.order.length;
  const upcoming = MP.order.slice(MP.pos, MP.pos + 40);
  host.replaceChildren(...upcoming.map((ref, i) => {
    const alb = MP.data.albums[ref.alb], tk = alb.tracks[ref.tr];
    return el("div", { className: "qrow" + (i === 0 ? " playing" : ""), onclick: () => mpLoad(MP.pos + i) },
      el("span", { className: "q-t", textContent: tk.title }),
      el("span", { className: "q-a", textContent: albMeta(alb).album }));
  }));
  const c = $("#mp-queue-count");
  if (c) c.textContent = `${MP.order.length - MP.pos - 1} up next`;
}

// Music (RV-14, 3.137): Artists → albums (by year) → tracks, plus Mixes.
// Routes: #/music · #/music/artist/<name> · #/music/<albumIdx> · #/music/favorites
function musicLibrary(data) {
  if (data._lib) return data._lib;
  const artists = new Map(), mixes = [], byFile = new Map();
  data.albums.forEach((a, i) => {
    a.tracks.forEach((t, k) => byFile.set(t.file, [i, k]));
    if (a.kind === "mix") { mixes.push(i); return; }
    const name = albMeta(a).artist || "Unknown artist";
    if (!artists.has(name)) artists.set(name, { name, albums: [], tracks: 0 });
    const ar = artists.get(name); ar.albums.push(i); ar.tracks += a.tracks.length;
  });
  for (const ar of artists.values()) {
    ar.albums.sort((x, y) => (data.albums[x].year || 9999) - (data.albums[y].year || 9999));
    // cover: the artist's biggest album with art
    ar.cover = [...ar.albums].sort((x, y) => data.albums[y].tracks.length - data.albums[x].tracks.length).find((x) => data.albums[x].art);
  }
  const sortKey = (n) => n.replace(/^the\s+/i, "");
  const list = [...artists.values()].sort((x, y) => sortKey(x.name).localeCompare(sortKey(y.name), undefined, { numeric: true }));
  data._lib = { artists: list, byName: artists, mixes, byFile };
  return data._lib;
}
const musicCover = (a, cls) => {
  const ph = el("span", { className: cls + " mu-ph", textContent: (albMeta(a).album || "♪").replace(/^the\s+/i, "").slice(0, 1).toUpperCase() });
  if (!a || !a.art) return ph;
  return el("img", { className: cls, src: musicArtUrl(a), loading: "lazy", alt: "", onerror: (e) => e.target.replaceWith(ph) });
};
const artistHref = (name) => "#/music/artist/" + encodeURIComponent(name);
function musicTrackRow(data, ai, ti, num, opts = {}) {
  const a = data.albums[ai], t = a.tracks[ti];
  const fav = () => musicFavs().includes(t.file);
  const heart = el("button", { className: "tk-fav" + (fav() ? " on" : ""), title: "Favorite", textContent: fav() ? "♥" : "♡",
    onclick: (e) => { e.stopPropagation(); toggleMusicFav(t.file); heart.textContent = fav() ? "♥" : "♡"; heart.classList.toggle("on", fav()); } });
  const sub = opts.showAlbum ? [trackArtist(a, t), albMeta(a).album].filter(Boolean).join(" · ") : (t.artist || "");
  return el("div", {
    className: "track" + (MP.alb === ai && MP.tr === ti ? " playing" : ""), tabIndex: 0,
    dataset: { alb: String(ai), tr: String(ti) },
    onkeydown: (e) => { if (e.key === "Enter") (opts.play || (() => mpPlayTrackAt(ai, ti)))(); },
    onclick: () => (opts.play || (() => mpPlayTrackAt(ai, ti)))(),
  },
    el("span", { className: "num", textContent: String(num).padStart(2, "0") }),
    el("span", { className: "tk-txt" }, el("span", { className: "tk-t", textContent: t.title }), sub && el("small", { textContent: sub })),
    heart);
}
function musicHeader(title, sub, actions, crumbs) {
  return el("header", { className: "mu-head" },
    crumbs && el("nav", { className: "mu-crumbs" }, ...crumbs.flatMap((c, i) => [i ? el("span", { textContent: "›" }) : null,
      c.href ? el("a", { href: c.href, textContent: c.label }) : el("span", { textContent: c.label })]).filter(Boolean)),
    el("h1", { textContent: title }),
    sub && el("p", { className: "mu-sub", textContent: sub }),
    actions && el("div", { className: "mu-actions" }, ...actions));
}
function musicSearchBox(data, host) {
  const lib = musicLibrary(data);
  const input = el("input", { type: "search", className: "mu-search", placeholder: "Search artists, albums and songs…", ariaLabel: "Search music" });
  const results = el("div", { className: "mu-results", hidden: true });
  const run = () => {
    const q = input.value.trim().toLowerCase();
    results.hidden = !q; host.hidden = !!q;
    if (!q) return;
    const ars = lib.artists.filter((a) => a.name.toLowerCase().includes(q)).slice(0, 12);
    const albs = data.albums.map((a, i) => [a, i]).filter(([a]) => `${albMeta(a).album} ${albMeta(a).artist}`.toLowerCase().includes(q)).slice(0, 18);
    const trs = [];
    for (let i = 0; i < data.albums.length && trs.length < 60; i++) {
      const a = data.albums[i];
      a.tracks.forEach((t, k) => { if (trs.length < 60 && `${t.title} ${trackArtist(a, t)}`.toLowerCase().includes(q)) trs.push([i, k]); });
    }
    results.replaceChildren(
      ars.length ? el("section", { className: "mu-sec" }, el("h2", { textContent: "Artists" }),
        el("div", { className: "mu-grid" }, ...ars.map((ar) => artistCard(data, ar)))) : "",
      albs.length ? el("section", { className: "mu-sec" }, el("h2", { textContent: "Albums" }),
        el("div", { className: "mu-grid" }, ...albs.map(([a, i]) => albumCard(a, i, true)))) : "",
      trs.length ? el("section", { className: "mu-sec" }, el("h2", { textContent: "Songs" }),
        el("div", { className: "track-list" }, ...trs.map(([ai, ti], n) => musicTrackRow(data, ai, ti, n + 1, { showAlbum: true,
          play: () => mpQueueRefs(trs.map(([alb, tr]) => ({ alb, tr })), false, n) })))) : "",
      !ars.length && !albs.length && !trs.length ? el("p", { className: "hint", textContent: `Nothing matches “${input.value}”.` }) : "");
  };
  input.oninput = debounce(run, 140);
  return [input, results];
}
function artistCard(data, ar) {
  const a = ar.cover != null ? data.albums[ar.cover] : null;
  return el("a", { className: "mu-card mu-artist", href: artistHref(ar.name) },
    el("div", { className: "mu-art round" }, a ? musicCover(a, "mu-img") : el("span", { className: "mu-img mu-ph", textContent: ar.name.slice(0, 1) })),
    el("div", { className: "mu-t", textContent: ar.name }),
    el("div", { className: "mu-s", textContent: `${ar.albums.length} release${ar.albums.length > 1 ? "s" : ""}` }));
}
function albumCard(a, i, withArtist) {
  const m = albMeta(a);
  return el("a", { className: "mu-card" + (MP.alb === i ? " nowplaying" : ""), href: `#/music/${i}` },
    el("div", { className: "mu-art" }, musicCover(a, "mu-img"),
      el("button", { className: "mu-play", title: "Play", ariaLabel: `Play ${m.album}`, textContent: "▶",
        onclick: (e) => { e.preventDefault(); e.stopPropagation(); mpQueueAlbum(i, false); } })),
    el("div", { className: "mu-t", textContent: m.album }),
    el("div", { className: "mu-s", textContent: [withArtist ? m.artist : "", a.year, `${a.tracks.length} song${a.tracks.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ") }));
}
async function routeMusic(sub, arg) {
  const token = ++state.render;
  spinner();
  const data = await mpData();
  if (token !== state.render) return;
  if (!data || !data.albums.length) {
    view.replaceChildren(el("section", { className: "pane center" },
      el("div", { className: "big-emoji", textContent: "🎧" }),
      el("h1", { textContent: "Music" }),
      el("p", { textContent: "No music on the server yet — drop albums into the Music folder and they'll show up here." })));
    return;
  }
  document.title = "Music — RetroVerse";
  const lib = musicLibrary(data);
  const done = (...kids) => {
    view.replaceChildren(el("div", { className: "wrap music-page" }, ...kids));
    mpBar(); mpAudio(); renderQueue();
  };
  const queuePanel = () => el("div", { className: "queue-panel", hidden: MP.pos < 0 },
    el("div", { className: "queue-head" }, el("h4", { textContent: "Up next" }), el("span", { className: "hint", id: "mp-queue-count" })),
    el("div", { id: "mp-queue-list" }));

  if (sub === "favorites") {
    const refs = musicFavs().map((f) => lib.byFile.get(f)).filter(Boolean);
    done(musicHeader("Favorite songs", refs.length ? `${refs.length} song${refs.length > 1 ? "s" : ""}` : "",
      refs.length ? [el("button", { className: "btn btn-primary sm", textContent: "▶ Play", onclick: () => mpQueueRefs(refs.map(([alb, tr]) => ({ alb, tr })), false) }),
        el("button", { className: "btn btn-ghost sm", textContent: "🔀 Shuffle", onclick: () => mpQueueRefs(refs.map(([alb, tr]) => ({ alb, tr })), true) })] : null,
      [{ label: "Music", href: "#/music" }, { label: "Favorites" }]),
      refs.length ? el("div", { className: "track-list" }, ...refs.map(([ai, ti], n) => musicTrackRow(data, ai, ti, n + 1, { showAlbum: true,
        play: () => mpQueueRefs(refs.map(([alb, tr]) => ({ alb, tr })), false, n) })))
        : el("p", { className: "hint", textContent: "No favorites yet. Tap ♡ beside a song to add it." }),
      queuePanel());
    return;
  }

  if (sub === "artist") {
    const ar = lib.byName.get(arg);
    if (!ar) { location.replace("#/music"); return; }
    document.title = `${ar.name} — Music — RetroVerse`;
    const refs = ar.albums.flatMap((i) => albTrackRefs(i));
    const full = ar.albums.filter((i) => data.albums[i].tracks.length >= 5);
    const small = ar.albums.filter((i) => data.albums[i].tracks.length < 5);
    const years = ar.albums.map((i) => data.albums[i].year).filter(Boolean);
    done(musicHeader(ar.name,
      `${ar.albums.length} releases · ${ar.tracks.toLocaleString()} songs${years.length ? ` · ${Math.min(...years)}–${Math.max(...years)}` : ""}`,
      [el("button", { className: "btn btn-primary sm", textContent: "🔀 Shuffle artist", onclick: () => mpQueueRefs(refs, true) }),
        el("button", { className: "btn btn-ghost sm", textContent: "▶ Play in order", onclick: () => mpQueueRefs(refs, false) })],
      [{ label: "Music", href: "#/music" }, { label: "Artists", href: "#/music" }]),
      full.length ? el("section", { className: "mu-sec" }, el("h2", { textContent: "Albums" }),
        el("div", { className: "mu-grid" }, ...full.map((i) => albumCard(data.albums[i], i)))) : "",
      small.length ? el("section", { className: "mu-sec" }, el("h2", { textContent: "Singles & EPs" }),
        el("div", { className: "mu-grid small" }, ...small.map((i) => albumCard(data.albums[i], i)))) : "",
      queuePanel());
    return;
  }

  if (sub != null && sub !== "" && /^\d+$/.test(sub)) {
    const idx = Math.min(+sub, data.albums.length - 1), album = data.albums[idx], m = albMeta(album);
    document.title = `${m.album} — Music — RetroVerse`;
    const discs = new Set(album.tracks.map((t) => t.disc || 1));
    const rows = [];
    let lastDisc = 0;
    album.tracks.forEach((t, i) => {
      if (discs.size > 1 && (t.disc || 1) !== lastDisc) { lastDisc = t.disc || 1; rows.push(el("div", { className: "mu-disc", textContent: `Disc ${lastDisc}` })); }
      rows.push(musicTrackRow(data, idx, i, i + 1));
    });
    const viz = el("canvas", { className: "viz" });
    done(el("div", { className: "mu-album" },
      el("div", { className: "mu-album-art" }, musicCover(album, "mu-img")),
      el("div", { className: "mu-album-info" },
        el("nav", { className: "mu-crumbs" }, el("a", { href: "#/music", textContent: "Music" }), el("span", { textContent: "›" }),
          album.kind === "mix" ? el("span", { textContent: "Mixes" }) : el("a", { href: artistHref(m.artist), textContent: m.artist })),
        el("div", { className: "mu-kind", textContent: album.kind === "mix" ? "Mix" : album.tracks.length < 5 ? "Single / EP" : "Album" }),
        el("h1", { textContent: m.album }),
        el("p", { className: "mu-sub" }, ...[album.kind !== "mix" && el("a", { href: artistHref(m.artist), textContent: m.artist }),
          [album.year, `${album.tracks.length} song${album.tracks.length === 1 ? "" : "s"}`, discs.size > 1 ? `${discs.size} discs` : ""].filter(Boolean).join(" · ")].filter(Boolean)
          .flatMap((x, i) => (i ? [" · ", x] : [x]))),
        el("div", { className: "mu-actions" },
          el("button", { className: "btn btn-primary sm", textContent: "▶ Play", onclick: () => mpQueueAlbum(idx, false) }),
          el("button", { className: "btn btn-ghost sm", textContent: "🔀 Shuffle", onclick: () => mpQueueAlbum(idx, true) })))),
      el("div", { className: "track-list" }, ...rows),
      queuePanel(), viz);
    if (MP.alb >= 0) mpViz(viz);
    return;
  }

  // overview
  const body = el("div");
  const [search, results] = musicSearchBox(data, body);
  const letters = [...new Set(lib.artists.map((a) => { const c = a.name.replace(/^the\s+/i, "")[0].toUpperCase(); return /[A-Z]/.test(c) ? c : "#"; }))];
  const total = data.albums.reduce((n, a) => n + a.tracks.length, 0);
  body.append(
    lib.mixes.length ? el("section", { className: "mu-sec" }, el("h2", { textContent: "Mixes" }),
      el("div", { className: "mu-grid" }, ...lib.mixes.map((i) => albumCard(data.albums[i], i)))) : "",
    el("section", { className: "mu-sec" },
      el("div", { className: "mu-sec-head" }, el("h2", { textContent: "Artists" }),
        el("div", { className: "mu-az" }, ...letters.map((c) => el("button", { textContent: c, onclick: () => {
          const t = body.querySelector(`[data-letter="${c}"]`); t?.scrollIntoView({ behavior: "smooth", block: "center" }); t?.focus({ preventScroll: true });
        } })))),
      el("div", { className: "mu-grid" }, ...lib.artists.map((ar) => {
        const card = artistCard(data, ar), c = ar.name.replace(/^the\s+/i, "")[0].toUpperCase();
        card.dataset.letter = /[A-Z]/.test(c) ? c : "#";
        return card;
      }))));
  // only the first card of each letter keeps the anchor
  const seen = new Set();
  body.querySelectorAll("[data-letter]").forEach((n) => { if (seen.has(n.dataset.letter)) delete n.dataset.letter; else seen.add(n.dataset.letter); });
  done(musicHeader("Music", `${lib.artists.length} artists · ${data.albums.length - lib.mixes.length} albums · ${total.toLocaleString()} songs`,
    [el("button", { className: "btn btn-primary sm", textContent: "🔀 Shuffle everything", onclick: () => mpQueueAll(true) }),
      el("a", { className: "btn btn-ghost sm", href: "#/music/favorites", textContent: "♥ Favorites" }),
      el("button", { className: "btn btn-ghost sm", textContent: "✉ Request music", onclick: async () => {
        const title = prompt("Artist or song to request:");
        if (!title) return;
        await fetch(`${API}/request`, { method: "POST", headers: { "content-type": "application/json", ...tokenHdr() },
          body: JSON.stringify({ title: `Music: ${title}`, note: "Requested from Music", who: AUTH.user?.display || "visitor" }) }).catch(() => {});
        toast("Music request sent");
      } })]),
    search, results, body, queuePanel());
}

/* ---- routes: contact ---------------------------------------- */
function requestForm() {
  const title = el("input", { type: "text", placeholder: "Game or system you'd like added", maxLength: 200 });
  const who = el("input", { type: "text", placeholder: "Your name / handle (optional)", maxLength: 60 });
  const note = el("textarea", { placeholder: "Anything else? (optional)", rows: 2, maxLength: 500 });
  const btn = el("button", { className: "btn btn-primary", textContent: "Send request" });
  const status = el("div", { className: "hint", style: "margin-top:8px" });
  btn.onclick = async () => {
    if (!title.value.trim()) { status.textContent = "Enter a game first."; return; }
    btn.disabled = true; status.textContent = "Sending…";
    try {
      const r = await fetch(`${API}/request`, { method: "POST", headers: { "content-type": "application/json", ...tokenHdr() },
        body: JSON.stringify({ title: title.value, who: who.value, note: note.value }) });
      if (r.ok) { status.textContent = "Sent — thanks! It'll show up in the Discord."; title.value = note.value = ""; }
      else if (r.status === 501) status.textContent = "Requests aren't wired up yet — ask in the Discord for now.";
      else status.textContent = "Couldn't send — try the Discord instead.";
    } catch { status.textContent = "Couldn't reach the server — you may be off the tailnet."; }
    btn.disabled = false;
  };
  return el("div", { className: "req-form" },
    el("h3", { textContent: "Request a game" }), title, who, note, btn, status);
}
function routeContact() {
  ++state.render;
  document.title = "Contact — RetroVerse";
  const dc = el("div", { className: "discord-cta" },
    el("div", {}, el("strong", { style: "font-size:16px", textContent: "💬  Discord server" }),
      el("div", { className: "dc-sub", style: "color:var(--muted);font-size:13px", textContent: "The best place to reach me." })),
    el("a", { className: "btn btn-primary", href: DISCORD, ...extTarget, textContent: "Join the Discord ↗" }));
  fetch(`${API}/discord/info`).then((r) => r.json()).then((d) => {
    if (d && d.online != null) dc.querySelector(".dc-sub").textContent =
      `${d.members?.toLocaleString() || "?"} members · ${d.online.toLocaleString()} online now`;
  }).catch(() => {});
  view.replaceChildren(el("section", { className: "pane" },
    el("div", { className: "big-emoji", textContent: "📡" }),
    el("h1", { textContent: "Contact & Socials" }),
    el("p", { textContent: "Follow RetroVerse everywhere, or jump into the Discord to chat, request games, or report anything broken." }),
    el("div", { className: "socials" },
      ...SOCIALS.map(([name, url, ic, col]) => el("a", { className: "social", href: url, ...extTarget },
        el("span", { className: "ic", style: `color:${col}`, textContent: ic }),
        el("span", {}, name, el("small", { textContent: url.replace(/^https?:\/\/(www\.)?/, "") }))))),
    dc,
    requestForm()));
}

/* ---- routes: videos --------------------------------------- */

/* ---- discovery: collections / franchises / recently added -- */
const _json = {};
const getJSON = (name) => _json[name] ||= fetch(`data/${name}.json`).then((r) => r.json()).catch(() => null);

// [name, sys, gid, img] -> tile
function refTile(r, resolve) {
  const [name, sys, gid, img] = r;
  const art = coverArt({
    img, name, sys, gid, resolve,
    badge: meta(sys).playable ? "Play" : null,
    fav: { _sys: sys, id: gid, name, img: img || null },
  });
  return el("a", { className: "tile wide", href: `#/g/${sys}/${gid}` }, art,
    el("div", { className: "tile-cap" },
      el("div", { className: "t", textContent: name }),
      el("div", { className: "s", textContent: sysName(sys) })));
}
function refGrid(box, items, shown = PAGE) {
  const grid = el("div", { className: "tile-grid" });
  const resolve = [];
  const fill = (from, to) => {
    for (let i = from; i < to && i < items.length; i++) {
      const t = refTile(items[i], resolve);
      t.style.setProperty("--i", Math.min(i - from, 20));
      grid.append(t);
    }
  };
  fill(0, shown);
  const parts = [grid];
  if (items.length > shown) {
    const btn = el("button", { className: "more", onclick: () => {
      const was = grid.children.length;
      fill(was, was + PAGE);
      const left = items.length - grid.children.length;
      if (left <= 0) btn.remove();
      else btn.textContent = `Show more · ${left.toLocaleString()} left`;
      hydrateCovers(resolve);
    } });
    btn.textContent = `Show more · ${(items.length - shown).toLocaleString()} left`;
    parts.push(btn);
  }
  box.replaceChildren(...parts);
  hydrateCovers(resolve);
}

async function routeStatus() {
  ++state.render;
  document.title = "Status — RetroVerse";
  const body = el("div", { className: "set-list" });
  const row = (label, val, ok) => el("div", { className: "set-row" },
    el("div", {}, el("div", { textContent: label })),
    el("span", { style: ok === false ? "color:var(--pink);font-weight:700" : (ok ? "color:var(--cyan);font-weight:700" : ""), textContent: val }));
  const check = async (label, url, pick, headers) => {
    try {
      const r = await fetch(url, { cache: "no-store", headers });
      const d = await r.json().catch(() => ({}));
      body.append(row(label, r.ok ? pick(d) : `HTTP ${r.status}`, r.ok));
    } catch { body.append(row(label, "unreachable", false)); }
  };
  view.replaceChildren(el("section", { className: "pane center" },
    el("div", { className: "big-emoji", textContent: "📡" }),
    el("h1", { textContent: "System status" }),
    el("p", { className: "hint", textContent: "Live checks against the home server." }),
    body));
  await check("Arcade server", `${API}/health`, (d) => `up ${Math.round(d.uptime || 0)}s`);
  await check("Netplay signalling", `${API}/np/health`, (d) => d.ok ? `ok · ${d.rooms || 0} active rooms` : "down");
  await check("ROM service", `${API}/roms/health`, () => "ok");
  await check("Cloud saves", `${STATE_BASE}list`, (d) => `${Array.isArray(d) ? d.length : 0} saved games`, authHdr());
  await check("Music index", `${MUSIC_BASE}index.json`, (d) => `${d.albums?.length || 0} albums`);
  await check("IPTV catalog", "assets/live-tv.json", (d) => `${Array.isArray(d) ? d.length : 0} curated channels`);
  await getSystems().catch(() => {});
  if (view.contains(body)) view.append(el("section", { className: "pane" }, await bootTestPanel()));
}
// RV-27: the latest nightly boot test (tools/boot-test.mjs) as a compact panel.
async function bootTestPanel() {
  const d = await fetch(`${API}/status/boot-test`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
  const r = d?.report;
  const box = el("div", { className: "boot-test" }, el("h2", { textContent: "Console boot test" }));
  if (!r) { box.append(el("p", { className: "hint", textContent: "No boot test has run yet. It runs node tools/boot-test.mjs on the PC (or its opt-in nightly timer)." })); return box; }
  const sm = r.summary || {};
  const when = new Date(r.finished || r.started);
  box.append(el("p", { className: "hint", textContent: `${r.finished ? "Ran" : "Running since"} ${when.toLocaleString()} · ${sm.ok || 0} OK · ${sm.fail || 0} failed · ${sm.skipped || 0} skipped${r.aborted ? ` · stopped early: ${r.aborted}` : ""}` }));
  const order = { fail: 0, skipped: 1, ok: 2 };
  const rows = [...r.results].sort((a, b) => order[a.status] - order[b.status] || a.sys.localeCompare(b.sys));
  box.append(el("div", { className: "boot-grid" }, ...rows.map((x) => el("div", { className: `boot-row ${x.status}`, title: [x.game, x.reason, x.cleanup].filter(Boolean).join(" · ") },
    el("span", { className: "boot-dot", ariaHidden: "true" }),
    el("strong", { textContent: sysName(x.sys) || x.sys }),
    el("span", { className: "hint", textContent: x.kind === "stream" ? "stream" : "browser" }),
    el("span", { className: "boot-why", textContent: x.status === "ok" ? `${x.game || ""}${x.secs ? ` · ${x.secs}s` : ""}${x.reason ? " · passed on retry" : ""}` : `${x.status === "fail" ? "Failed" : "Skipped"}: ${x.reason || ""}` })))));
  return box;
}
async function routeStats() {
  ++state.render; spinner();
  await getSystems().catch(() => {});
  document.title = "Stats — RetroVerse";
  const s = await fetch(`${API}/play/stats`).then((r) => r.json()).catch(() => null);
  if (!s) { view.replaceChildren(el("section", { className: "pane center" },
    el("div", { className: "big-emoji", textContent: "📊" }), el("h1", { textContent: "Stats" }),
    el("p", { textContent: "Can't reach the stats server — you may be off the tailnet." }))); return; }
  const frag = document.createDocumentFragment();
  frag.append(el("section", { className: "shelf", style: "padding:22px var(--pad) 0" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "Library stats" }),
      s.playingNow ? el("span", { className: "count", textContent: `${s.playingNow} playing now` }) : null)));
  const statResolve = [];
  const gtile = (p, extra) => {
    const gm = (state.cache[p.sys] || []).find((x) => x.file === p.file);
    const art = coverArt({ img: gm && gm.img, name: p.name, sys: p.sys, file: p.file, resolve: statResolve,
      badge: meta(p.sys).playable ? "Play" : null });
    return el("a", { className: "tile wide",
      href: `#/play/${p.sys}/${p.file.split("/").map(encodeURIComponent).join("/")}` }, art,
      el("div", { className: "tile-cap" }, el("div", { className: "t", textContent: p.name }),
        el("div", { className: "s", textContent: `${sysName(p.sys)} · ${extra(p)}` })));
  };
  if (s.nowPlaying && s.nowPlaying.length) frag.append(el("div", { className: "wrap" },
    el("h3", { style: "margin:14px 0 8px", textContent: "Playing right now" }),
    el("div", { className: "np-list" }, ...s.nowPlaying.map((x) =>
      el("div", { className: "np-item" }, el("span", { className: "np-dot" }),
        el("strong", { textContent: x.who }), " — ", el("span", { textContent: x.game }))))));
  if (s.top && s.top.length) frag.append(shelf({ title: "Most played", count: s.top.length,
    tiles: s.top.map((p) => gtile(p, (x) => `${x.count} play${x.count === 1 ? "" : "s"}`)) }));
  if (s.reported && s.reported.length) {
    const box = el("div", {});
    const grid = el("div", { className: "tile-grid" });
    s.reported.forEach((p) => grid.append(gtile(p, (x) =>
      `${x.n} report${x.n === 1 ? "" : "s"} · ${Object.keys(x.issues || {})[0] || "issue"}`)));
    box.append(grid);
    frag.append(el("section", { className: "shelf", style: "padding:10px var(--pad) 0" },
      el("div", { className: "shelf-head" }, el("h2", { textContent: "Reported problems" }),
        el("span", { className: "count", textContent: `${s.reported.length}` }))),
      el("div", { className: "wrap" }, box));
  }
  view.replaceChildren(frag);
  hydrateCovers(statResolve);
}

async function routeCollections() {
  ++state.render; spinner();
  await getSystems().catch(() => {});
  const cols = await getJSON("collections") || [];
  document.title = "Collections — RetroVerse";
  const frag = document.createDocumentFragment();
  frag.append(el("section", { className: "shelf", style: "padding:22px var(--pad) 0" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "Collections" }),
      el("span", { className: "count", textContent: `${cols.length}` }))));
  const grid = el("div", { className: "tile-grid", style: "padding:0 var(--pad) 30px;max-width:1600px;margin:0 auto" });
  for (const c of cols) {
    const cover = el("div", { className: "tile-art console coll-cover" });
    (c.items.filter((i) => i[3]).slice(0, 4)).forEach((i) => cover.append(el("img", { src: artUrl(i[3]), loading: "lazy", alt: "" })));
    cover.append(el("span", { className: "coll-label", textContent: c.title }));
    grid.append(el("a", { className: "tile", href: `#/collection/${c.id}` }, cover,
      el("div", { className: "tile-cap" }, el("div", { className: "t", textContent: c.title }),
        el("div", { className: "s", textContent: c.note || `${c.items.length} games` }))));
  }
  frag.append(el("div", { className: "wrap" }, grid));
  view.replaceChildren(frag);
}
async function routeCollection(id) {
  ++state.render; spinner();
  await getSystems().catch(() => {});
  const c = (await getJSON("collections") || []).find((x) => x.id === id)
    || (await getJSON("franchises") || []).find((x) => x.id === id);
  if (!c) { location.hash = "#/collections"; return; }
  document.title = `${c.title} — RetroVerse`;
  const box = el("div", {});
  view.replaceChildren(el("div", { className: "wrap" },
    el("section", { className: "shelf", style: "padding:22px 0 0" },
      el("div", { className: "shelf-head" }, el("h2", { textContent: c.title }),
        el("span", { className: "count", textContent: `${c.items.length}` }),
        el("a", { href: "#/collections", textContent: "All collections ›" })),
      box)));
  refGrid(box, c.items);
}
const routeFranchise = routeCollection;
async function routeFranchises() {
  ++state.render; spinner();
  await getSystems().catch(() => {});
  const fr = await getJSON("franchises") || [];
  document.title = "Franchises — RetroVerse";
  const grid = el("div", { className: "tile-grid", style: "padding:0 var(--pad) 30px;max-width:1600px;margin:0 auto" });
  for (const f of fr) {
    const cover = el("div", { className: "tile-art console coll-cover" });
    (f.items.filter((i) => i[3]).slice(0, 4)).forEach((i) => cover.append(el("img", { src: artUrl(i[3]), loading: "lazy", alt: "" })));
    cover.append(el("span", { className: "coll-label", textContent: f.title }));
    grid.append(el("a", { className: "tile", href: `#/franchise/${f.id}` }, cover,
      el("div", { className: "tile-cap" }, el("div", { className: "t", textContent: f.title }),
        el("div", { className: "s", textContent: f.note }))));
  }
  view.replaceChildren(el("section", { className: "shelf", style: "padding:22px var(--pad) 0" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "Franchises" }),
      el("span", { className: "count", textContent: `${fr.length}` }))),
    el("div", { className: "wrap" }, grid));
}

/* ---- routes: favorites / recent / cloud saves / cache ------- */
function favTile(f) {
  const play = !!f.file;
  const art = coverArt({
    img: f.img, name: f.name, sys: f.sys, badge: play ? "Play" : null,
    fav: { _sys: f.sys, id: f.id, name: f.name, img: f.img, file: f.file, year: f.year, genre: f.genre },
  });
  const href = play
    ? `#/play/${f.sys}/${f.file.split("/").map(encodeURIComponent).join("/")}`
    : `#/g/${f.sys}/${f.id}`;
  return el("a", { className: "tile wide", href, ariaLabel: f.name }, art,
    el("div", { className: "tile-cap" },
      el("div", { className: "t", textContent: f.name }),
      el("div", { className: "s", textContent: sysName(f.sys) })));
}
async function routeFavorites() {
  const token = ++state.render;
  spinner();
  await getSystems().catch(() => {});
  if (token !== state.render) return;
  const draw = () => {
    const list = favList();
    const box = el("div", {});
    if (list.length) {
      const grid = el("div", { className: "tile-grid" });
      list.forEach((f) => grid.append(favTile(f)));
      box.append(grid);
    } else {
      box.append(el("div", { className: "empty-state", textContent: "No favorites yet — tap the ♥ on any game." }));
    }
    view.replaceChildren(el("div", { className: "wrap" },
      el("section", { className: "shelf", style: "padding:22px 0 0" },
        el("div", { className: "shelf-head" }, el("h2", { textContent: "Favorites" }),
          el("span", { className: "count", textContent: `${list.length}` }),
          el("a", { className: "btn btn-ghost sm", href: "#/play-next", textContent: "Play next" })),
        box)));
  };
  draw();
  const on = () => { if (location.hash.startsWith("#/favorites")) draw(); };
  window.removeEventListener("ssw-favs", on); window.addEventListener("ssw-favs", on);
}

async function routePlayNext(key = "next") {
  key = shelfDef(key).key;
  const token = ++state.render;
  spinner();
  await getSystems().catch(() => {});
  let shelfData = playNextList(key);
  const resolved = await Promise.all(shelfData.games.map(async saved => {
    const games = await getSystem(saved.sys).catch(() => []);
    return games.find(g => String(g.id) === saved.id) || null;
  }));
  const resolvedByKey = new Map(shelfData.games.map((g, i) => [`${g.sys}\0${g.id}`, resolved[i]]));
  if (token !== state.render) return;
  const draw = () => {
    shelfData = playNextList(key);
    const source = favList();
    const select = el("select", { ariaLabel: "Choose a favorite to add", className: "play-next-select" },
      el("option", { value: "", textContent: source.length ? "Choose a favorite to add…" : "Favorite a game first" }));
    source.forEach((g, i) => select.append(el("option", { value: String(i), textContent: `${g.name} · ${sysName(g.sys)}` })));
    const add = el("button", { className: "btn btn-ghost", type: "button", textContent: "Add game" });
    add.disabled = !source.length;
    add.onclick = () => {
      const g = source[Number(select.value)];
      if (!g || !select.value) return;
      const current = playNextList(key);
      if (current.games.some(x => x.sys === g.sys && x.id === String(g.id))) { toast(`Already on ${current.title}`); return; }
      if (current.games.length >= 24) { toast(`${current.title} can hold up to 24 games`); return; }
      current.games.push({ sys: g.sys, id: String(g.id), name: g.name });
      savePlayNext(current, key); draw();
    };
    const title = el("input", { type: "text", value: shelfData.title, maxLength: 40, ariaLabel: "List name", className: "play-next-title" });
    title.onchange = () => { const current = playNextList(key); current.title = title.value; savePlayNext(current, key); draw(); };
    const rows = el("div", { className: "play-next-list" });
    shelfData.games.forEach((saved, i) => {
      const game = resolvedByKey.get(`${saved.sys}\0${saved.id}`)
        || source.find(g => g.sys === saved.sys && String(g.id) === saved.id) || null;
      const row = el("div", { className: "play-next-row" });
      if (game) row.append(favTile({ ...saved, ...game, sys: saved.sys }));
      else row.append(el("div", { className: "play-next-missing", role: "status" },
        coverArt({ img: saved.img, name: saved.name, sys: saved.sys }),
        el("span", { textContent: `${saved.name} · Unavailable in the current catalog` })));
      const actions = el("div", { className: "play-next-actions" });
      for (const [label, delta] of [["Move up", -1], ["Move down", 1]]) {
        const button = el("button", { className: "btn btn-ghost sm", type: "button", textContent: label });
        button.disabled = i + delta < 0 || i + delta >= shelfData.games.length;
        button.onclick = () => { const current = playNextList(key); [current.games[i], current.games[i + delta]] = [current.games[i + delta], current.games[i]]; savePlayNext(current, key); draw(); };
        actions.append(button);
      }
      const remove = el("button", { className: "btn btn-ghost sm", type: "button", textContent: "Remove" });
      remove.onclick = () => { const current = playNextList(key); current.games.splice(i, 1); savePlayNext(current, key); draw(); };
      actions.append(remove); row.append(actions); rows.append(row);
    });
    const shareId = signedIn() ? AUTH.user.settings?.listShares?.[key] : null;
    const setShare = (id) => {
      const shares = { ...(AUTH.user.settings?.listShares || {}) };
      if (id) shares[key] = id; else delete shares[key];
      AUTH.user.settings = { ...AUTH.user.settings, listShares: shares };
      return apiAuth("update", { settings: { listShares: shares } });
    };
    const shareUrl = shareId ? `${location.origin}${location.pathname}#/list/${shareId}` : "";
    const shareBox = !signedIn()
      ? el("p", { className: "hint", textContent: "Sign in to share a read-only link to this list." })
      : shareId
        ? el("div", { className: "list-share" },
          el("p", { className: "hint", textContent: "Shared: anyone with this link (on the tailnet) can see this list, read-only. It shows changes you make." }),
          el("input", { type: "text", readOnly: true, value: shareUrl, ariaLabel: "Share link", className: "play-next-title", onfocus: (e) => e.target.select() }),
          el("div", { className: "play-next-add" },
            el("button", { className: "btn btn-ghost sm", type: "button", textContent: "Copy link",
              onclick: () => navigator.clipboard?.writeText(shareUrl).then(() => toast("Link copied"), () => toast("Select the link and copy it")) }),
            el("button", { className: "btn btn-ghost sm", type: "button", textContent: "Stop sharing",
              onclick: () => { setShare(null).then(() => toast("Link turned off. The old link no longer works."), () => toast("Couldn't turn the link off. Check your connection.")); draw(); } })))
        : el("button", { className: "btn btn-ghost sm", type: "button", textContent: "Share a read-only link",
          onclick: () => {
            const bytes = crypto.getRandomValues(new Uint8Array(16));
            const id = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
            setShare(id).then(() => toast("Share link ready"), () => toast("Couldn't create the link. Check your connection."));
            draw();
          } });
    const note = signedIn()
      ? "This private list syncs with your signed-in RetroVerse account."
      : "This list is saved on this device. Sign in to sync it across devices.";
    view.replaceChildren(el("div", { className: "wrap" },
      el("section", { className: "shelf play-next-page" },
        el("nav", { className: "shelf-tabs", ariaLabel: "My lists" }, ...SHELVES.map((def) => el("a", {
          className: "btn sm " + (def.key === key ? "btn-primary" : "btn-ghost"), href: def.key === "next" ? "#/play-next" : `#/play-next/${def.key}`,
          ariaCurrent: def.key === key ? "page" : null, textContent: playNextList(def.key).title }))),
        el("div", { className: "shelf-head" }, el("h2", { textContent: shelfData.title }), el("span", { className: "count", textContent: String(shelfData.games.length) })),
        el("p", { className: "shelf-note hint", textContent: note }),
        el("label", { className: "play-next-label" }, "List name", title),
        el("div", { className: "play-next-add" }, select, add),
        el("p", { className: "hint", textContent: "Any game page also has + Add to list." }),
        rows, shareBox)));
  };
  draw();
  const on = () => { if (location.hash.startsWith("#/play-next")) draw(); };
  window.removeEventListener("ssw-play-next", on); window.addEventListener("ssw-play-next", on);
  window.removeEventListener("ssw-favs", on); window.addEventListener("ssw-favs", on);
  window.removeEventListener("ssw-auth", on); window.addEventListener("ssw-auth", on);
}

async function routeSharedList(id) {
  const token = ++state.render;
  spinner();
  const data = await fetch(`${API}/lists/${encodeURIComponent(id || "")}`, { cache: "no-store" }).then((r) => r.ok ? r.json() : null).catch(() => null);
  if (token !== state.render) return;
  if (!data) {
    view.replaceChildren(el("section", { className: "pane center" },
      el("h1", { textContent: "List not available" }),
      el("p", { textContent: "This link was turned off by its owner, or it is mistyped." }),
      el("a", { className: "btn btn-primary", href: "#/", textContent: "Home" })));
    return;
  }
  await getSystems().catch(() => {});
  const games = await Promise.all(data.games.map(async (saved) => {
    const list = await getSystem(saved.sys).catch(() => []);
    return [saved, list.find((g) => String(g.id) === saved.id) || null];
  }));
  if (token !== state.render) return;
  document.title = `${data.title} — RetroVerse`;
  const grid = el("div", { className: "tile-grid" });
  for (const [saved, game] of games) grid.append(game ? favTile({ ...saved, ...game, sys: saved.sys })
    : el("div", { className: "play-next-missing", role: "status" }, coverArt({ name: saved.name, sys: saved.sys }),
      el("span", { textContent: `${saved.name} · Unavailable in the current catalog` })));
  view.replaceChildren(el("div", { className: "wrap" },
    el("section", { className: "shelf play-next-page" },
      el("div", { className: "shelf-head" }, el("h2", { textContent: data.title }), el("span", { className: "count", textContent: String(data.games.length) })),
      el("p", { className: "shelf-note hint", textContent: `Shared by ${data.owner} · read-only` }),
      data.games.length ? grid : el("div", { className: "empty-state", textContent: "This list is empty right now." }))));
}

function cloudSaveTile(s, resolve) {
  const gm = (state.cache[s.sys] || []).find((x) => x.file === s.file);
  const shot = (s.slots || []).find((x) => x.shot);
  const shotUrl = shot ? (STATE_BASE + encodeURIComponent(s.sys) + "/" + s.file.split("/").map(encodeURIComponent).join("/")
    + "?s=" + encodeURIComponent(shot.slot) + "&shot=1" + (AUTH.token ? "&a=" + encodeURIComponent(AUTH.token) : "")) : null;
  const art = coverArt({ img: shotUrl || (gm && gm.img), name: s.name, sys: s.sys, file: s.file,
    resolve: shotUrl ? null : resolve, badge: s.shared ? "Shared" : "Resume" });
  return el("a", { className: "tile wide", href: `#/resume/${s.sys}/${s.file.split("/").map(encodeURIComponent).join("/")}` }, art,
    el("div", { className: "tile-cap" },
      el("div", { className: "t", textContent: s.name }),
      el("div", { className: "s", textContent: `${sysName(s.sys)} · ${(s.slots || []).length} slot${(s.slots || []).length === 1 ? "" : "s"} · ${new Date(s.mtime).toLocaleDateString()}` })));
}

async function routeHistory() {
  const token = ++state.render;
  spinner();
  await getSystems().catch(() => {});
  if (token !== state.render) return;
  document.title = "Play history — RetroVerse";
  await syncStreamPlaytime();
  if (token !== state.render) return;
  const on = prefs().keepHistory !== false;
  const pt = LS.get("playtime", {}), pm = LS.get("playmeta", {}), log = LS.get("playlog", {});
  const recent = recentList();
  const nameOf = (key) => pm[key]?.name || recent.find((r) => `${r.sys}/${r.file}` === key)?.name
    || key.split("/").pop().replace(/\.[a-z0-9]{1,5}$/i, "");
  const imgOf = (key) => recent.find((r) => `${r.sys}/${r.file}` === key)?.img || null;
  const sumDays = (n) => { let t = 0; for (let i = 0; i < n; i++) t += log[localDay(Date.now() - i * 864e5)] || 0; return t; };
  const total = Object.values(pt).reduce((n, v) => n + (+v || 0), 0);
  const stat = (n, l) => el("div", { className: "stat" },
    el("div", { className: "stat-n", textContent: n }), el("div", { className: "stat-l", textContent: l }));
  const frag = document.createDocumentFragment();
  frag.append(el("section", { className: "shelf", style: "padding:22px var(--pad) 0" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "Play history" })),
    el("p", { className: "shelf-note hint", style: "padding:0 var(--pad)",
      textContent: "Browser games count time while the game runs. Streamed games count time while the stream is open on a screen, and appear after the game ends. The history is kept on this device; the server only keeps each stream's times for 14 days so this device can collect them." })));
  const wrap = el("div", { className: "wrap" });
  wrap.append(el("div", { className: "stat-row" },
    stat(fmtPlay(sumDays(7)), "last 7 days"), stat(fmtPlay(sumDays(30)), "last 30 days"),
    stat(fmtPlay(total), "all time"), stat(String(Object.keys(pt).length), "games timed")));
  const toggle = el("input", { type: "checkbox", checked: on, id: "hist-on" });
  toggle.onchange = () => { setPref("keepHistory", toggle.checked); toast(toggle.checked ? "Play history is on" : "Play history is off: nothing new is recorded"); routeHistory(); };
  wrap.append(el("label", { className: "hist-toggle", htmlFor: "hist-on" }, toggle,
    el("span", { textContent: "Record play history on this device" }),
    el("span", { className: "hint", textContent: on ? "" : " Off: time, Continue playing and Recently streamed stop updating." })));
  const rows = Object.keys(pt).filter((k) => pt[k] > 0)
    .sort((a, b) => (pt[b] - pt[a]) || ((pm[b]?.last || 0) - (pm[a]?.last || 0)));
  const streamIds = new Set(STREAM_SYSTEMS.map((c) => c.id));
  wrap.append(el("h3", { style: "margin:18px 0 8px", textContent: "Games" }));
  if (!rows.length) wrap.append(el("p", { className: "hint", textContent: on ? "Nothing yet. Play a game and its time appears here." : "Nothing recorded." }));
  const list = el("ol", { className: "hist-list" }), resolve = [];
  for (const key of rows.slice(0, 200)) {
    const sys = key.split("/")[0], file = key.slice(sys.length + 1), m = pm[key] || {};
    const streamed = streamIds.has(sys);
    const href = sys === "bigscreen" ? "#/stream/bigscreen" : streamed ? streamGameHref(sys, file)
      : `#/play/${encodeURIComponent(sys)}/${file.split("/").map(encodeURIComponent).join("/")}`;
    const details = [streamed ? `${STREAM_SYSTEMS.find((c) => c.id === sys)?.name || sys} · streamed` : sysName(sys), fmtPlay(pt[key])];
    if (m.n) details.push(`${m.n} session${m.n === 1 ? "" : "s"}`);
    if (m.last) details.push(`last ${new Date(m.last).toLocaleDateString()}`);
    const rm = el("button", { className: "btn btn-ghost sm", type: "button", textContent: "Remove", ariaLabel: `Remove ${nameOf(key)} from play history` });
    rm.onclick = () => { clearPlayHistory(key); toast("Removed from play history"); routeHistory(); };
    list.append(el("li", { className: "hist-row" },
      el("a", { className: "hist-art", href, ariaLabel: `Play ${nameOf(key)}` }, coverArt({ img: imgOf(key), name: nameOf(key), sys, file, resolve })),
      el("div", { className: "hist-txt" },
        el("a", { className: "hist-name", href, textContent: nameOf(key) }),
        el("div", { className: "hint", textContent: details.join(" · ") }),
        el("div", { className: "hist-bar", style: `--w:${Math.max(2, Math.round(100 * pt[key] / pt[rows[0]]))}%` })),
      rm));
  }
  wrap.append(list);
  const streamed = streamRecentList().filter((r) => !pt[streamPlayKey(r.sys, r.file)]);
  if (SELF_HOSTED && streamed.length) {
    wrap.append(el("h3", { style: "margin:22px 0 8px", textContent: "Streamed, no time yet" }));
    const sl = el("ol", { className: "hist-list" });
    for (const r of streamed) sl.append(el("li", { className: "hist-row" },
      el("div", { className: "hist-txt" },
        el("a", { className: "hist-name", href: streamGameHref(r.sys, r.file), textContent: r.name }),
        el("div", { className: "hint", textContent: `${STREAM_SYSTEMS.find((c) => c.id === r.sys)?.name || r.sys} · ${Number.isFinite(r.t) ? `last opened ${new Date(r.t).toLocaleDateString()}` : "date unknown"}` }))));
    wrap.append(sl);
  }
  const clearAll = el("button", { className: "btn btn-ghost", type: "button", textContent: "Clear all play history" });
  clearAll.onclick = () => {
    if (!confirm("Clear all play history on this device?\n\nThis removes play time, Continue playing and Recently streamed. Saves, favorites and lists are not touched.")) return;
    clearPlayHistory(); toast("Play history cleared"); routeHistory();
  };
  wrap.append(el("div", { style: "display:flex;gap:10px;flex-wrap:wrap;padding:18px 0 40px" }, clearAll,
    el("a", { className: "btn btn-ghost", href: "#/profile", textContent: "Back to profile" })));
  frag.append(wrap);
  view.replaceChildren(frag);
  hydrateCovers(resolve);
}

async function routeSaves() {
  const token = ++state.render;
  spinner();
  await getSystems().catch(() => {});
  const [saves, srms] = await Promise.all([
    fetch(STATE_BASE + "list", { headers: authHdr() }).then((r) => r.json()).catch(() => null),
    fetch(STATE_BASE + "srm-list", { headers: authHdr() }).then((r) => r.ok ? r.json() : null).catch(() => null)]);
  if (token !== state.render) return;
  const frag = document.createDocumentFragment();
  frag.append(el("section", { className: "shelf", style: "padding:22px var(--pad) 0" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "Cloud save states" }),
      el("span", { className: "count", textContent: saves ? `${saves.length}` : "—" }),
      signedIn() ? el("span", { className: "hint", textContent: `signed in as ${AUTH.user.display}` })
        : el("a", { href: "#/login", textContent: "Sign in to keep saves private ›" })),
    el("p", { className: "shelf-note hint", style: "padding:0 var(--pad)", textContent: "These are emulator save-states from the Saves button in a browser game. They are not the save you make inside the game." })));
  const grid = el("div", { className: "tile-grid" });
  if (!saves) {
    grid.append(el("div", { className: "empty-state", textContent: "Can't reach the save-state server — you may be off the tailnet." }));
  } else if (!saves.length) {
    grid.append(el("div", { className: "empty-state", textContent: "No cloud save-states yet. In a browser game, open Saves and choose Save state." }));
  } else {
    var saveResolve = [];
    saves.sort((a, b) => b.mtime - a.mtime).forEach((s) => grid.append(cloudSaveTile(s, saveResolve)));
  }
  frag.append(el("div", { className: "wrap" }, grid));
  // RV-05: backups of the save the game itself makes.
  const srmRows = (srms || []).map((x) => ({ ...x, at: x.versions[0]?.v || 0 })).sort((a, b) => b.at - a.at);
  frag.append(el("section", { className: "shelf", style: "padding:22px var(--pad) 0" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "Game save backups" }),
      el("span", { className: "count", textContent: srms ? `${srmRows.length}` : "—" })),
    el("p", { className: "shelf-note hint", style: "padding:0 var(--pad)", textContent: "Copies of the save a browser game makes itself (battery or memory card), taken automatically while you play and on Exit. The newest 5 are kept per game. To restore one, open the game and choose Saves → Restore game save." }),
    el("div", { className: "wrap srm-list" }, ...(srms === null
      ? [el("div", { className: "empty-state", textContent: "Can't reach the backup server." })]
      : !srmRows.length ? [el("div", { className: "empty-state", textContent: "No game save backups yet. Play a game that saves and they appear here." })]
      : srmRows.map((x) => el("div", { className: "srm-row" },
        el("a", { href: launchHref(x.sys, x.file, true, false), textContent: x.file.split("/").pop().replace(/\.[^.]+$/, "") }),
        el("span", { className: "hint", textContent: ` · ${sysName(x.sys)} · ${new Date(x.at).toLocaleString()} · ${x.versions.length} cop${x.versions.length === 1 ? "y" : "ies"} · ` }),
        el("a", { href: stateKey(x.sys, x.file) + "?kind=srm" + (AUTH.token ? "&a=" + encodeURIComponent(AUTH.token) : ""),
          download: x.file.split("/").pop().replace(/\.[^.]+$/, "") + ".srm", textContent: "Download newest" })))))));
  view.replaceChildren(frag);
  if (typeof saveResolve !== "undefined") hydrateCovers(saveResolve);
}

// RV-36: the games taken with you, with their save status.
function carryListEl() {
  const box = el("div", {}, el("p", { className: "hint", style: "margin:0", textContent: "Loading…" }));
  carryAll().then((recs) => {
    if (!recs.length) { box.replaceChildren(el("p", { className: "hint", style: "margin:0", textContent: "None yet. On a game's page, tap 📥 Take with you: the game and its save then play with no connection, and the save syncs when you're back." })); return; }
    const list = el("div", { className: "set-list" }, ...recs.sort((a, b) => b.at - a.at).map((r) => {
      const rm = el("button", { className: "btn btn-ghost", textContent: "Remove", onclick: async (e) => { e.preventDefault(); if (await carryRemove(r.sys, r.file)) routeCache(); } });
      return el("div", { className: "set-row" },
        el("a", { href: launchHref(r.sys, r.file, true, false), style: "flex:1;color:inherit;text-decoration:none" },
          el("div", { textContent: r.name }),
          el("div", { className: "hint", textContent: `${sysName(r.sys)} · ${fmtBytes(r.size)} · ${r.dirty ? "save waiting to sync" : (r.srm || r.local) ? "save in sync" : "no save yet"}` })),
        rm);
    }));
    const sync = el("button", { className: "btn btn-ghost", style: "margin-top:10px", textContent: "Sync saves now",
      onclick: async () => { toast((await carrySync()) ? "Saves are in sync" : "Some saves couldn't sync yet"); routeCache(); } });
    box.replaceChildren(list, sync);
  });
  return box;
}
async function routeCache() {
  ++state.render;
  document.title = "Offline & cache — RetroVerse";
  await getSystems().catch(() => {});   // console names, not ids (works offline from the data cache)
  const [st, ejs, bySys] = await Promise.all([romCacheStats(), ejsCacheStats(), romCacheBySys().catch(() => ({}))]);
  const pct = Math.min(100, st.bytes / ROM_CACHE_CAP * 100);
  const bar = el("div", { className: "dl-bar" }, el("i", { style: `width:${pct.toFixed(1)}%` }));
  const clearBtn = el("button", { className: "btn btn-ghost", textContent: "Clear ROM cache" });
  clearBtn.onclick = async () => { await romCacheClear(); toast("ROM cache cleared (games taken with you stay)"); routeCache(); };
  const clearEjs = el("button", { className: "btn btn-ghost", textContent: "Clear emulator files" });
  clearEjs.onclick = async () => { await ejsCacheClear(); toast("Emulator cache cleared"); routeCache(); };
  const tokIn = el("input", { type: "password", placeholder: "access token (only if the site is public)",
    value: LS.get("token", ""), style: "width:100%;max-width:340px;padding:9px 12px;background:var(--bg-1);color:var(--text);border:1px solid var(--line-2);border-radius:9px;outline:none" });
  tokIn.onchange = () => { LS.set("token", tokIn.value.trim()); toast("Saved"); };
  const section = (title, body) => el("div", { style: "margin-top:22px;border-top:1px solid var(--line);padding-top:18px;text-align:left" },
    el("h3", { style: "margin:0 0 8px;font-size:15px", textContent: title }), body);
  view.replaceChildren(el("section", { className: "pane center" },
    el("div", { className: "big-emoji", textContent: "💾" }),
    el("h1", { textContent: "Offline & cache" }),
    el("p", { textContent: `Downloaded ROMs are kept in your browser so replaying a game is instant — capped at ${fmtBytes(ROM_CACHE_CAP)}, oldest evicted first.` }),
    el("p", { className: "hint", style: "margin:0 0 6px", textContent: `${st.count} ROM${st.count === 1 ? "" : "s"} cached · ${fmtBytes(st.bytes)} used` }),
    bar,
    el("div", { style: "margin-top:16px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap" }, clearBtn),

    section("Taken with you", carryListEl()),

    section("Saved for offline", (() => {
      const rows = Object.entries(bySys).sort((a, b) => b[1] - a[1]).slice(0, 24)
        .map(([sid, n]) => el("a", { className: "set-row set-link", href: `#/play/${sid}` },
          el("div", {}, el("div", { textContent: sysName(sid) }),
            el("div", { className: "hint", textContent: `${n} game${n === 1 ? "" : "s"} cached` })),
          el("span", { className: "set-chev", textContent: "›" })));
      return rows.length ? el("div", { className: "set-list" }, ...rows)
        : el("p", { className: "hint", style: "margin:0", textContent: "Nothing yet — open a playable console and tap “Save all for offline”." });
    })()),

    section("Play offline", el("div", {},
      el("p", { className: "hint", style: "margin:0 0 6px" },
        IN_APP
          ? "In the app, each console's emulator is saved the first time you play a game on it. A saved emulator + a cached ROM (use “Save all for offline” on a console page) = plays with no connection."
          : "The site shell and your cached ROMs work offline, but a browser can't fully cache the emulator itself — the RetroVerse app can. Install it for true offline play."),
      el("p", { className: "hint", style: "margin:0 0 10px" },
        `${ejs.count} emulator file${ejs.count === 1 ? "" : "s"} saved · ${fmtBytes(ejs.bytes)}`),
      clearEjs)),

    section("Install", el("p", { className: "hint", style: "margin:0" },
      "This site installs as an app — look for “Install” / “Add to Home Screen” in your browser menu.")),

    section("Access token", el("div", {},
      el("p", { className: "hint", style: "margin:0 0 8px" }, "Only needed if this instance has been made public with a write password."),
      tokIn))));
}

const AVATARS = ["🎮", "👾", "🕹️", "🎯", "🦊", "🐉", "⚡", "💀", "🍄", "👑", "🚀", "🎸", "🌚", "🔥", "🧙", "🤖"];

function signInPrompt() {
  return el("div", { className: "acct-card" },
    el("div", { className: "acct-av", textContent: "👤" }),
    el("div", { style: "flex:1;min-width:0" },
      el("strong", { textContent: "Not signed in" }),
      el("div", { className: "hint", textContent: "Cloud saves, favorites and settings are stored on this device only." })),
    el("a", { className: "btn btn-primary", href: "#/login", textContent: "Sign in" }));
}
function accountCard() {
  const u = AUTH.user;
  const nameIn = el("input", { type: "text", value: u.display, maxLength: 40, style: "font-weight:700;font-size:15px" });
  const avPick = el("div", { className: "av-grid" },
    ...AVATARS.map((a) => el("button", { className: "av-opt" + (a === u.avatar ? " on" : ""), textContent: a,
      onclick: async () => {
        try { const d = await apiAuth("update", { avatar: a }); setSession(null, d.user); toast("Avatar updated"); routeProfile(); }
        catch { toast("Couldn't save"); }
      } })));
  const saveName = el("button", { className: "btn btn-ghost sm", textContent: "Save name", onclick: async () => {
    try { const d = await apiAuth("update", { display: nameIn.value }); setSession(null, d.user); toast("Saved"); }
    catch { toast("Couldn't save"); }
  } });
  // change password
  const pOld = el("input", { type: "password", placeholder: "Current password", autocomplete: "current-password" });
  const pNew = el("input", { type: "password", placeholder: "New password", autocomplete: "new-password" });
  const pStatus = el("div", { className: "hint" });
  const pBtn = el("button", { className: "btn btn-ghost sm", textContent: "Change password", onclick: async () => {
    pStatus.textContent = "";
    try {
      const d = await apiAuth("update", { password: pOld.value, newPassword: pNew.value });
      if (d.token) AUTH.token = d.token, LS.set("auth", d.token);
      setSession(null, d.user); pOld.value = pNew.value = ""; pStatus.textContent = "Password changed ✓";
    } catch (e) { pStatus.textContent = e.message || "Couldn't change password"; }
  } });
  return el("div", {},
    el("div", { className: "acct-card" },
      el("div", { className: "acct-head" },
        el("div", { className: "acct-av", textContent: u.avatar }),
        el("div", { className: "acct-id" }, nameIn,
          el("div", { className: "hint", textContent: `@${u.name} · joined ${new Date(u.created).toLocaleDateString()}` }))),
      el("div", { className: "acct-actions" },
        saveName,
        AUTH.isAdmin ? el("a", { className: "btn btn-ghost sm", href: "#/admin", textContent: "Admin" }) : null,
        el("button", { className: "btn btn-ghost sm", textContent: "Sign out",
          onclick: async () => { await signOut(); routeProfile(); } }))),
    el("details", { className: "acct-more" },
      el("summary", { textContent: "Avatar & password" }),
      el("div", { style: "padding:12px 2px 4px" },
        el("div", { className: "hint", style: "margin-bottom:6px", textContent: "Avatar" }), avPick,
        el("div", { className: "hint", style: "margin:16px 0 6px", textContent: "Change password" }),
        el("div", { className: "pw-row" }, pOld, pNew), pBtn, pStatus)));
}
// RetroAchievements settings, shared by the profile Settings page and the
// in-game "Achievements" panel. Credentials stay on the device.
function raSettingsForm() {
  const p = prefs();
  const en = el("input", { type: "checkbox", checked: p.raEnabled === true });
  en.onchange = () => setPref("raEnabled", en.checked);
  const user = el("input", { type: "text", placeholder: "RetroAchievements username",
    autocomplete: "username", value: p.raUser || "", style: "width:180px" });
  user.onchange = () => setPref("raUser", user.value.trim());
  const key = el("input", { type: "password", placeholder: "Web API key", autocomplete: "off",
    value: p.raKey || "", style: "width:180px" });
  key.onchange = () => setPref("raKey", key.value.trim());
  const status = el("div", { className: "hint ra-status" });
  const test = el("button", { className: "btn btn-ghost sm", textContent: "Test connection",
    onclick: () => raTest(test, status) });
  return el("div", {},
    el("label", { className: "set-row" }, en,
      el("div", {}, el("div", { textContent: "RetroAchievements" }),
        el("div", { className: "hint", textContent: "List this game's achievements while you play" }))),
    el("label", { className: "set-row" }, user, el("div", {}, el("div", { textContent: "RA username" }))),
    el("label", { className: "set-row" }, key,
      el("div", {}, el("div", { textContent: "RA web API key" }),
        el("div", { className: "hint", textContent: "From retroachievements.org → Settings → Keys" }))),
    el("div", { className: "ra-test" }, test, status));
}
// RetroAchievements' web API sends CORS `*`, so the device can verify its own
// credentials. In-game unlocks still need a cheevos-capable emulator.
async function raTest(btn, status) {
  const p = prefs();
  if (!p.raUser || !p.raKey) { status.textContent = "Enter your username and web API key first."; return; }
  btn.disabled = true; status.textContent = "Checking…";
  try {
    const url = `https://retroachievements.org/API/API_GetUserProfile.php?u=${encodeURIComponent(p.raUser)}&y=${encodeURIComponent(p.raKey)}`;
    const r = await fetch(url, { cache: "no-store" });
    if (r.status === 401) { status.textContent = "Username or web API key was rejected."; return; }
    if (!r.ok) { status.textContent = `RetroAchievements returned HTTP ${r.status}.`; return; }
    const d = await r.json();
    const name = d.User || p.raUser;
    const pts = d.TotalPoints ?? 0;
    const rank = d.Rank != null ? ` · rank ${d.Rank}` : "";
    status.textContent = `Connected as ${name} · ${pts} points${rank}`;
  } catch (e) {
    status.textContent = `Couldn't reach RetroAchievements: ${e?.message || e}`;
  } finally {
    btn.disabled = false;
  }
}
let raGame = null;
// RetroVerse system -> RetroAchievements console id (cartridge systems the
// server can hash the RetroAchievements way: headers stripped, N64 byte order
// normalised, zipped ROMs hashed from the file inside).
const RA_CONSOLES = { genesis: 1, megadrive: 1, n64: 2, snes: 3, satellaview: 3, sufami: 3, gb: 4, gba: 5, gbc: 6,
  nes: 7, fds: 7, pcengine: 8, supergrafx: 8, sega32x: 10, mastersystem: 11, atarilynx: 13, ngp: 14, ngpc: 14,
  gamegear: 15, nds: 18, pokemini: 24, atari2600: 25, virtualboy: 28, msx: 29, msx1: 29, msx2: 29, "sg-1000": 33,
  colecovision: 44, intellivision: 45, vectrex: 46, atari7800: 51, wonderswan: 53, wonderswancolor: 53,
  odyssey2: 23, channelf: 57, supervision: 63, megaduck: 69 };
const RA_MEDIA = "https://media.retroachievements.org";
const raUrl = (endpoint, params) => {
  const p = prefs();
  const q = new URLSearchParams({ ...params, y: p.raKey || "" });
  if (p.raUser && !("u" in params) && endpoint !== "API_GetGameList") q.set("u", p.raUser);
  return `https://retroachievements.org/API/${endpoint}.php?${q}`;
};
async function raFetch(endpoint, params = {}) {
  const r = await fetch(raUrl(endpoint, params), { cache: "no-store" });
  if (r.status === 401 || r.status === 403) throw new Error("RetroAchievements rejected the username or web API key.");
  if (!r.ok) throw new Error(`RetroAchievements returned HTTP ${r.status}.`);
  return r.json();
}
// The old hash lookup (dorequest.php?r=gameid) now answers 403 to anything
// that is not a registered emulator, so match against the console's game
// list instead (API_GetGameList with hashes, games with achievements only).
// The hash -> game id map is cached per console for a week; a hash not in
// the cache refetches once if the cache is a day old (new sets appear).
const raHashMaps = {};
async function raGameIdForHash(consoleId, md5) {
  const key = `ra-hashes-${consoleId}`;
  let c = raHashMaps[consoleId] || LS.get(key, null);
  const age = c ? Date.now() - (c.t || 0) : Infinity;
  if (c && age < 7 * 864e5 && (c.m[md5] || age < 864e5)) { raHashMaps[consoleId] = c; return c.m[md5] || 0; }
  const list = await raFetch("API_GetGameList", { i: consoleId, h: 1, f: 1 });
  const m = {};
  for (const g of Array.isArray(list) ? list : []) for (const h of g.Hashes || []) m[String(h).toLowerCase()] = g.ID;
  c = { t: Date.now(), m };
  raHashMaps[consoleId] = c;
  try { LS.set(key, c); } catch { /* too big for this device's storage: memory only */ }
  return m[md5] || 0;
}
async function raPrepare(sys, file) {
  raGame = null;
  const p = prefs();
  if (!p.raEnabled || !p.raUser || !p.raKey || !file || sys === "upload") return;
  const consoleId = RA_CONSOLES[sys];
  if (!consoleId) return;
  try {
    const md = await fetch(`${API}/rom/md5?sys=${encodeURIComponent(sys)}&file=${encodeURIComponent(file)}&ra=1`, { cache: "no-store" }).then((r) => r.ok ? r.json() : null);
    if (!md?.md5) return;
    const gameId = await raGameIdForHash(consoleId, md.md5.toLowerCase());
    if (!gameId) { toast("RetroAchievements has no set for this ROM"); return; }
    const info = await raFetch("API_GetGameInfoAndUserProgress", { g: gameId });
    const ach = Object.values(info?.Achievements || {})
      .sort((a, b) => (b.DateEarned ? 1 : 0) - (a.DateEarned ? 1 : 0) || (a.DisplayOrder || 0) - (b.DisplayOrder || 0));
    raGame = { id: gameId, title: info?.Title || "", earned: ach.filter((a) => a.DateEarned).length, total: ach.length, ach };
    if (raGame.total) toast(`${raGame.earned} of ${raGame.total} achievements`);
  } catch { /* the ROM, the network or RetroAchievements was unavailable */ }
}
// "My achievements": the owner's own RetroAchievements section inside
// RetroVerse (their site refuses to be framed: X-Frame-Options SAMEORIGIN).
// Everything is read on this device with the user's own web API key.
async function routeAchievements() {
  const token = ++state.render;
  spinner();
  document.title = "My achievements — RetroVerse";
  const p = prefs();
  const frag = document.createDocumentFragment();
  frag.append(el("section", { className: "shelf", style: "padding:22px var(--pad) 0" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "My achievements" }))));
  const wrap = el("div", { className: "wrap" });
  frag.append(wrap);
  const back = el("div", { style: "display:flex;gap:10px;flex-wrap:wrap;padding:18px 0 40px" },
    el("a", { className: "btn btn-ghost", href: "#/profile", textContent: "Back to profile" }));
  if (!p.raUser || !p.raKey) {
    wrap.append(el("p", { className: "hint", textContent: "Connect your RetroAchievements account to see your points, recent unlocks and game progress here. The key stays on this device." }),
      raSettingsForm(),
      el("button", { className: "btn btn-primary", style: "margin-top:12px", textContent: "Show my achievements", onclick: () => routeAchievements() }), back);
    view.replaceChildren(frag); return;
  }
  let sum, prog;
  try {
    [sum, prog] = await Promise.all([
      raFetch("API_GetUserSummary", { g: 10, a: 20 }),
      raFetch("API_GetUserCompletionProgress", { c: 200 }),
    ]);
  } catch (e) {
    if (token !== state.render) return;
    wrap.append(el("p", { className: "hint", textContent: `${e?.message || e} Check the account below.` }), raSettingsForm(), back);
    view.replaceChildren(frag); return;
  }
  if (token !== state.render) return;
  const media = (path) => path ? (String(path).startsWith("http") ? path : RA_MEDIA + path) : "";
  const site = (path) => `https://retroachievements.org${path}`;
  const stat = (n, l) => el("div", { className: "stat" },
    el("div", { className: "stat-n", textContent: n }), el("div", { className: "stat-l", textContent: l }));
  const user = sum.User || p.raUser;
  wrap.append(el("div", { className: "ra-me" },
    el("img", { className: "ra-avatar", src: media(sum.UserPic || `/UserPic/${encodeURIComponent(user)}.png`), alt: "", loading: "lazy" }),
    el("div", {},
      el("div", { className: "ra-name", textContent: user }),
      el("div", { className: "hint", textContent: [sum.MemberSince ? `member since ${String(sum.MemberSince).slice(0, 4)}` : "", sum.RichPresenceMsg && sum.Status === "Online" ? `now: ${sum.RichPresenceMsg}` : ""].filter(Boolean).join(" · ") }),
      el("a", { className: "hint", href: site(`/user/${encodeURIComponent(user)}`), target: "_blank", rel: "noopener", textContent: "Open on retroachievements.org ↗" }))));
  const ranked = sum.Rank ? `#${Number(sum.Rank).toLocaleString()}${sum.TotalRanked ? ` of ${Number(sum.TotalRanked).toLocaleString()}` : ""}` : "unranked";
  const games = Array.isArray(prog?.Results) ? prog.Results : [];
  const mastered = games.filter((g) => /^mastered|^completed/.test(g.HighestAwardKind || "")).length;
  const beaten = games.filter((g) => /^beaten/.test(g.HighestAwardKind || "")).length;
  wrap.append(el("div", { className: "stat-row" },
    stat(Number(sum.TotalPoints || 0).toLocaleString(), "hardcore points"),
    stat(Number(sum.TotalSoftcorePoints || 0).toLocaleString(), "softcore points"),
    stat(ranked, "rank"),
    stat(`${mastered} / ${beaten}`, "mastered / beaten")));
  // Recent unlocks: RecentAchievements is { gameId: { achId: {...} } }.
  const recent = [];
  for (const byGame of Object.values(sum.RecentAchievements || {})) for (const a of Object.values(byGame || {})) recent.push(a);
  recent.sort((a, b) => String(b.DateAwarded || "").localeCompare(String(a.DateAwarded || "")));
  wrap.append(el("h3", { style: "margin:18px 0 8px", textContent: "Recent unlocks" }));
  if (!recent.length) wrap.append(el("p", { className: "hint", textContent: "No unlocks in your recent games yet." }));
  else wrap.append(el("ol", { className: "hist-list" }, ...recent.slice(0, 20).map((a) => el("li", { className: "hist-row" },
    el("img", { className: "ra-badge", src: media(`/Badge/${encodeURIComponent(a.BadgeName || "00000")}.png`), alt: "", loading: "lazy" }),
    el("div", { className: "hist-txt" },
      el("a", { className: "hist-name", href: site(`/achievement/${a.ID}`), target: "_blank", rel: "noopener", textContent: a.Title || "Achievement" }),
      el("div", { className: "hint", textContent: [a.Description, a.GameTitle, `${a.Points || 0} pts`, Number(a.HardcoreAchieved) ? "hardcore" : "softcore", a.DateAwarded ? new Date(String(a.DateAwarded).replace(" ", "T") + "Z").toLocaleDateString() : ""].filter(Boolean).join(" · ") }))))));
  // Game progress, most recent first.
  wrap.append(el("h3", { style: "margin:18px 0 8px", textContent: `Games${prog?.Total ? ` (${prog.Total})` : ""}` }));
  if (!games.length) wrap.append(el("p", { className: "hint", textContent: "No games with achievements yet." }));
  const award = { "mastered": "Mastered", "completed": "Completed", "beaten-hardcore": "Beaten", "beaten-softcore": "Beaten (softcore)" };
  wrap.append(el("ol", { className: "hist-list" }, ...games.map((g) => {
    const max = +g.MaxPossible || 0, got = Math.max(+g.NumAwardedHardcore || 0, +g.NumAwarded || 0);
    const pct = max ? Math.round(got / max * 100) : 0;
    return el("li", { className: "hist-row" },
      el("img", { className: "ra-badge", src: media(g.ImageIcon), alt: "", loading: "lazy" }),
      el("div", { className: "hist-txt" },
        el("a", { className: "hist-name", href: site(`/game/${g.GameID}`), target: "_blank", rel: "noopener", textContent: g.Title || "Game" }),
        el("div", { className: "hint", textContent: [g.ConsoleName, `${got} of ${max} (${pct}%)`, award[g.HighestAwardKind] || "", g.MostRecentAwardedDate ? `last unlock ${new Date(g.MostRecentAwardedDate).toLocaleDateString()}` : ""].filter(Boolean).join(" · ") }),
        el("div", { className: "hist-bar", style: `--w:${pct}%` })));
  })));
  wrap.append(el("details", { className: "acct-more", style: "margin-top:18px" },
    el("summary", { textContent: "Account" }), raSettingsForm()), back);
  view.replaceChildren(frag);
}
function raList() {
  if (!raGame?.ach?.length) {
    return el("p", { className: "hint", textContent: "Turn achievements on and start a game. This list is what RetroAchievements already knows for that ROM. This emulator cannot submit a new unlock." });
  }
  return el("div", { className: "ra-list" },
    el("div", { className: "hint", style: "margin-bottom:8px", textContent: `${raGame.title} · ${raGame.earned} of ${raGame.total}` }),
    ...raGame.ach.map((a) => el("div", { className: "ra-row" + (a.DateEarned ? " earned" : "") },
      el("strong", { textContent: a.Title || "Achievement" }),
      el("span", { className: "hint", textContent: [a.Description, `${a.Points || 0} pts`, a.DateEarned ? "unlocked" : "still locked"].filter(Boolean).join(" · ") }))));
}
function raPanel() {
  const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } },
    el("div", { className: "help-card" },
      el("h3", { textContent: "RetroAchievements" }),
      raSettingsForm(),
      raList(),
      el("button", { className: "btn btn-primary", style: "width:100%;margin-top:12px", textContent: "Done", onclick: () => o.remove() })));
  uiRoot().append(o);
}
// ---- sound settings: mic mode, noise cancelling, voice polish -------------
function soundPanel() {
  const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } });
  const cur = () => ({ mode: prefs().micMode || "open", noise: prefs().noiseLevel || "light", fx: prefs().voiceFx || "none" });
  const row = (label, key, opts) => {
    const prefKey = key === "mode" ? "micMode" : key === "noise" ? "noiseLevel" : "voiceFx";
    const s = el("select", {}, ...opts.map(([v, t]) => el("option", { value: v, textContent: t, selected: cur()[key] === v })));
    s.onchange = () => {
      setPref(prefKey, s.value);
      if (key === "mode") { setPref("npPTT", s.value === "ptt"); loadPadBinds(); npUpdatePtt(); }
      toast("Sound settings saved — tap “Reconnect microphone” to apply");
    };
    return el("label", { className: "set-row" }, s,
      el("div", {}, el("div", { textContent: label }),
        key === "mode" ? el("div", { className: "hint", textContent: "Open mic uses voice detection; PTT needs a key/button (Input settings)" }) : null));
  };
  const meter = el("div", { className: "mic-meter" }, el("i"));
  const meterT = setInterval(() => {
    const l = NP._micProc?.level?.() ?? 0;
    meter.firstChild.style.width = Math.min(100, Math.round(l * 280)) + "%";
  }, 120);
  const close = () => { clearInterval(meterT); o.remove(); };
  const reconnect = el("button", { className: "btn btn-primary", style: "width:100%;margin-top:10px", textContent: "Reconnect microphone",
    onclick: async () => {
      reconnect.disabled = true; reconnect.textContent = "Reconnecting…";
      try {
        if (PARTY.id) { const w = PARTY.watcher; await partyLeaveCall(); await partyJoinCall(w); }
        else if (NP.role) { await npSetVoice(false); await npSetVoice(true); }
        else toast("Start netplay voice or a party call first");
      } catch { /* */ }
      reconnect.disabled = false; reconnect.textContent = "Reconnect microphone";
    } });
  o.append(el("div", { className: "help-card" },
    el("h3", { textContent: "Sound settings" }),
    el("p", { className: "hint", textContent: "Applies to netplay voice and party calls. Reconnect to apply now." }),
    row("Microphone mode", "mode", [["open", "Open mic (voice detection)"], ["ptt", "Push-to-talk"], ["muted", "Muted"]]),
    row("Noise cancelling", "noise", [["off", "Off"], ["light", "Light"], ["strong", "Strong"]]),
    row("Voice polish", "fx", [["none", "None"], ["warm", "Warm"], ["bright", "Bright / clear"], ["radio", "Radio"]]),
    el("div", { className: "hint", style: "margin:10px 0 2px", textContent: "Microphone level" }),
    meter, reconnect,
    el("p", { className: "hint", style: "font-size:11px", textContent: "Voice polish shapes tone and level. True pitch-correction autotune is not practical in-browser." }),
    el("button", { className: "btn btn-ghost", style: "width:100%;margin-top:8px", textContent: "Done", onclick: close })));
  uiRoot().append(o);
}
function settingsCard() {
  const p = prefs();
  const toggle = (k, label, hint) => {
    const cb = el("input", { type: "checkbox", checked: p[k] === true });
    cb.onchange = () => setPref(k, cb.checked);
    return el("label", { className: "set-row" }, cb,
      el("div", {}, el("div", { textContent: label }), hint && el("div", { className: "hint", textContent: hint })));
  };
  const select = (k, label, opts) => {
    const s = el("select", {}, ...opts.map(([v, t]) => el("option", { value: v, textContent: t, selected: p[k] === v })));
    s.onchange = () => setPref(k, s.value);
    return el("label", { className: "set-row" }, s, el("div", {}, el("div", { textContent: label })));
  };
  const accentRow = el("div", { className: "set-row" },
    el("div", { className: "accent-picker" }, ...Object.entries(ACCENTS).map(([k, hex]) =>
      el("button", { className: "accent-dot" + ((p.accent || "cyan") === k ? " on" : ""),
        style: `background:${hex}`, title: k, onclick: () => { setPref("accent", k); routeProfile(); } }))),
    el("div", {}, el("div", { textContent: "Accent colour" })));
  return el("div", {},
    el("h3", { style: "margin:22px 0 10px", textContent: "Settings" }),
    el("div", { className: "set-list" },
      select("videoFilter", "Emulator video filter", [["pixel", "Pixel-perfect"], ["smooth", "Smooth"], ["crt", "CRT / scanlines"]]),
      select("region", "Prefer game region", [["", "No preference"], ["USA", "USA"], ["Europe", "Europe"], ["Japan", "Japan"]]),
      accentRow,
      toggle("autoResume", "Auto-resume cloud saves", "Load your last save automatically when you open a game"),
      toggle("netplay", "Netplay", "Show Host / Join on the player bar so you can play with someone on the tailnet"),
      (() => {
        const inp = el("input", { type: "text", maxLength: 20, placeholder: AUTH.user?.display || "Player",
          value: p.netplayName || "", style: "width:140px" });
        inp.onchange = () => setPref("netplayName", inp.value.trim().slice(0, 20));
        return el("label", { className: "set-row" }, inp,
          el("div", {}, el("div", { textContent: "Netplay name" }),
            el("div", { className: "hint", textContent: "Shown to the other player when you host or join a room" })));
      })(),
      (() => {
        const mk = (key, ph, hint) => {
          const inp = el("input", { type: key === "npTurnPass" ? "password" : "text", placeholder: ph,
            value: p[key] || "", style: "width:180px", autocomplete: "off" });
          inp.onchange = () => setPref(key, inp.value.trim());
          return el("label", { className: "set-row" }, inp,
            el("div", {}, el("div", { textContent: ph }), hint && el("div", { className: "hint", textContent: hint })));
        };
        return el("div", {},
          el("p", { className: "hint", style: "margin:10px 0 0", textContent: "Netplay relay (optional) — a TURN server on the tailnet helps when direct peer-to-peer ICE fails." }),
          mk("npTurnUrl", "TURN URL", "e.g. turn:retroverse.tail51f9d6.ts.net:3478"),
          mk("npTurnUser", "TURN username", ""),
          mk("npTurnPass", "TURN password", ""));
      })(),
      toggle("musicShuffle", "Shuffle albums by default", "Start an album shuffled when you hit Play"),
      toggle("previewSound", "Game sound on home previews", "Play each showcase clip's own audio"),
      toggle("lite", "Lite mode", "Drop the scanlines, glow and animations"),
      raSettingsForm(),
      toggle("playingToasts", "Show “people playing now” popups", ""),
      toggle("confirmOverwrite", "Confirm before overwriting a cloud save", ""),
      signedIn() ? toggle("publicProfile", "Public profile",
        "Let anyone see your avatar, name and most-played games at " + location.host + "/#/u/" + AUTH.user.name) : null,
      el("a", { className: "set-row set-link", href: "#/cache" },
        el("div", {}, el("div", { textContent: "Offline & cache" }),
          el("div", { className: "hint", textContent: "Install the app, manage the ROM & emulator cache" })),
        el("span", { className: "set-chev", textContent: "›" })),
      el("a", { className: "set-row set-link", href: "#/status" },
        el("div", {}, el("div", { textContent: "System status" }),
          el("div", { className: "hint", textContent: "Server, netplay and ROM service health" })),
        el("span", { className: "set-chev", textContent: "›" }))),
    signedIn()
      ? el("div", { className: "hint", style: "margin-top:8px", textContent: "Settings are saved to your account and sync across devices." })
      : el("div", { className: "hint", style: "margin-top:8px" }, "Settings are stored on this device. ",
        el("a", { href: "#/login", textContent: "Sign in" }), " to sync them."));
}

async function routePublicProfile(name) {
  ++state.render; spinner();
  await getSystems().catch(() => {});
  const d = await fetch(`${API}/u/${encodeURIComponent(name)}`).then((r) => r.ok ? r.json() : null).catch(() => null);
  if (!d) { view.replaceChildren(el("section", { className: "pane center" },
    el("div", { className: "big-emoji", textContent: "🕶️" }), el("h1", { textContent: "No public profile" }),
    el("p", { textContent: `@${name} either doesn't exist or keeps their profile private.` }))); return; }
  document.title = `${d.display} — RetroVerse`;
  const frag = document.createDocumentFragment();
  frag.append(el("section", { className: "shelf", style: "padding:22px var(--pad) 0" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: d.display }))),
    el("div", { className: "wrap" }, el("div", { className: "acct-card" },
      el("div", { className: "acct-av", textContent: d.avatar }),
      el("div", { style: "flex:1" }, el("strong", { style: "font-size:16px", textContent: d.display }),
        el("div", { className: "hint", textContent: `@${d.name} · joined ${new Date(d.created).toLocaleDateString()}` })),
      el("div", { className: "stat-row", style: "flex:0" },
        ...[[d.stats.plays, "plays"], [d.stats.games, "games"], [d.stats.systems, "systems"]].map(([n, l]) =>
          el("div", { className: "stat", style: "flex:0 0 90px" },
            el("div", { className: "stat-n", textContent: n }), el("div", { className: "stat-l", textContent: l })))))));
  if (d.top && d.top.length) frag.append(shelf({ title: "Most played", count: d.top.length,
    tiles: d.top.map((p) => favTile({ sys: p.sys, id: null, name: p.name, img: null, file: p.file })) }));
  view.replaceChildren(frag);
}

// RV-28: GPU, disks, ROM drive and streams, with a Stop button per stream.
function adminHealthCard() {
  const card = el("div", { className: "adm-card health" }, el("h3", { textContent: "PC health" }));
  const body = el("div", {}, el("p", { className: "hint", textContent: "Checking…" }));
  const refresh = el("button", { type: "button", className: "btn btn-ghost sm", textContent: "Refresh" });
  const status = el("p", { className: "hint", role: "status" });
  card.append(body, el("div", { className: "night-acts" }, refresh), status);
  const gb = (d) => d ? `${d.freeGB} GB free of ${d.totalGB} GB` : "unknown";
  const load = async () => {
    refresh.disabled = true;
    try {
      const r = await fetch(`${API}/admin/health`, { headers: authHdr(), cache: "no-store" });
      if (!r.ok) throw new Error("Couldn't read the PC's health.");
      const h = await r.json();
      const line = (label, value, bad) => el("div", { className: "health-row" + (bad ? " bad" : "") }, el("span", { textContent: label }), el("strong", { textContent: value }));
      const rows = [
        ...h.gpus.map((g) => line(g.name.replace(/^NVIDIA (GeForce )?/, ""), `${g.tempC} °C · ${g.util}% busy · ${(g.usedMB / 1024).toFixed(1)} of ${(g.totalMB / 1024).toFixed(1)} GB VRAM`,
          g.tempC >= 85 || g.totalMB - g.usedMB < 2048)),
        line("Saves disk", gb(h.saves), h.saves && h.saves.freeGB < 10),
        line("ROM drive", h.roms.ok ? `mounted · ${gb(h.roms.disk)}` : "NOT MOUNTED (streams and ROMs will fail)", !h.roms.ok),
        line("Arcade server", `up ${Math.round(h.uptimeS / 360) / 10} h`),
      ];
      const streams = h.containers.map((c) => {
        const stop = c.playing ? el("button", { type: "button", className: "btn btn-ghost sm", textContent: "Stop",
          onclick: async (e) => {
            e.currentTarget.disabled = true;
            const rr = await fetch(`${API}/admin/streamstop`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() }, body: JSON.stringify({ container: c.container }) });
            const d = await rr.json().catch(() => ({}));
            status.textContent = rr.ok ? `Stopping ${c.container}…` : (d.error || "Couldn't stop it.");
            setTimeout(load, 4000);
          } }) : null;
        return el("div", { className: "health-row" }, el("span", { textContent: c.container.replace("selkies-", "") }),
          el("strong", { textContent: c.playing ? `▶ ${c.playing.name || "a game"} · ${c.playing.who}` : c.running ? "on, idle" : "off" }), stop);
      });
      body.replaceChildren(...rows, el("h4", { textContent: "Streams" }), ...streams);
      status.textContent = `Checked ${new Date(h.at).toLocaleTimeString()}`;
    } catch (e) { status.textContent = e.message; } finally { refresh.disabled = false; }
  };
  refresh.onclick = load;
  load();
  return card;
}
async function routeAdmin() {
  ++state.render; spinner();
  document.title = "Admin — RetroVerse";
  const d = await fetch(`${API}/admin/summary`, { headers: authHdr() }).then((r) => r.ok ? r.json() : null).catch(() => null);
  if (!d) { view.replaceChildren(el("section", { className: "pane center" },
    el("div", { className: "big-emoji", textContent: "🔒" }), el("h1", { textContent: "Admin" }),
    el("p", { textContent: signedIn() ? "Only the site owner can see this." : "Sign in as the owner." }),
    el("a", { className: "btn btn-ghost", href: "#/", textContent: "Home" }))); return; }
  const post = (action, body) => fetch(`${API}/admin/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...authHdr() }, body: JSON.stringify(body) });
  const frag = document.createDocumentFragment();
  frag.append(el("section", { className: "shelf", style: "padding:22px var(--pad) 0" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "Admin" }),
      el("span", { className: "hint", textContent: `${d.users.length} accounts · ${d.diskMB} MB on disk` }))));
  const wrap = el("div", { className: "wrap", style: "display:flex;flex-direction:column;gap:24px;padding-bottom:50px" });
  wrap.append(adminHealthCard());
  await getSystems().catch(() => {});
  wrap.append(adminKidsCard(d, post));

  // banner
  const bText = el("input", { type: "text", placeholder: "Site-wide banner message (blank = none)",
    value: d.banner?.text || "", style: "flex:1" });
  const bKind = el("select", {}, ...["info", "warn", "hype"].map((k) => el("option", { value: k, textContent: k, selected: d.banner?.kind === k })));
  wrap.append(el("div", { className: "adm-card" }, el("h3", { textContent: "Banner" }),
    el("div", { style: "display:flex;gap:8px;flex-wrap:wrap" }, bText, bKind,
      el("button", { className: "btn btn-primary sm", textContent: "Save", onclick: async () => {
        await post("banner", { text: bText.value, kind: bKind.value }); toast("Banner updated"); checkBanner();
      } }))));

  // registration
  wrap.append(el("div", { className: "adm-card" }, el("h3", { textContent: "Registration" }),
    el("label", { className: "set-row" },
      (() => { const cb = el("input", { type: "checkbox", checked: d.registration === "open" });
        cb.onchange = async () => { await post("registration", { open: cb.checked }); toast(cb.checked ? "Registration open" : "Registration closed"); };
        return cb; })(),
      el("div", {}, el("div", { textContent: "Allow new accounts" })))));

  // requests
  wrap.append(el("div", { className: "adm-card" }, el("h3", { textContent: `Game requests (${d.requests.length})` }),
    d.requests.length ? el("div", {}, ...d.requests.map((r, i) => el("div", { className: "adm-row" },
      el("div", { style: "flex:1" }, el("strong", { textContent: r.title }),
        el("div", { className: "hint", textContent: `${r.who}${r.note ? " · " + r.note : ""} · ${new Date(r.at).toLocaleDateString()}` })),
      el("button", { className: "btn btn-ghost sm", textContent: "Done",
        onclick: async (e) => { await post("resolve", { request: d.requests.length - 1 - i }); e.target.closest(".adm-row").remove(); } }))))
      : el("p", { className: "hint", textContent: "None pending." })));

  // reports
  wrap.append(el("div", { className: "adm-card" }, el("h3", { textContent: `Broken-game reports (${d.reports.length})` }),
    d.reports.length ? el("div", {}, ...d.reports.map((r) => el("div", { className: "adm-row" },
      el("div", { style: "flex:1" }, el("strong", { textContent: r.name }),
        el("div", { className: "hint", textContent: `${r.sys} · ${r.n}× · ${Object.keys(r.issues || {}).join(", ")}` })),
      el("a", { className: "btn btn-ghost sm", href: `#/g/${r.sys}/`, textContent: r.sys }),
      el("button", { className: "btn btn-ghost sm", textContent: "Dismiss",
        onclick: async (e) => { await post("resolve", { report: r.key }); e.target.closest(".adm-row").remove(); } }))))
      : el("p", { className: "hint", textContent: "None pending." })));

  wrap.append(el("div", { className: "adm-card" }, await bootTestPanel()));
  frag.append(wrap);
  view.replaceChildren(frag);
}

async function routeLogin() {
  ++state.render;
  document.title = "Sign in — RetroVerse";
  if (signedIn()) { location.hash = "#/profile"; return; }
  let mode = "in";  // "in" | "up"
  const uName = el("input", { type: "text", placeholder: "Username", autocomplete: "username", maxLength: 24 });
  const uPw = el("input", { type: "password", placeholder: "Password", autocomplete: "current-password" });
  const status = el("div", { className: "hint", style: "margin:8px 0;min-height:16px" });
  const submit = el("button", { className: "btn btn-primary", style: "width:100%" });
  const toggle = el("a", { href: "javascript:void 0" });
  const render = () => {
    submit.textContent = mode === "in" ? "Sign in" : "Create account";
    toggle.textContent = mode === "in" ? "New here? Create an account" : "Already have an account? Sign in";
    uPw.autocomplete = mode === "in" ? "current-password" : "new-password";
    document.title = (mode === "in" ? "Sign in" : "Create account") + " — RetroVerse";
  };
  toggle.onclick = () => { mode = mode === "in" ? "up" : "in"; status.textContent = ""; render(); };
  const go = async () => {
    status.textContent = ""; submit.disabled = true;
    try {
      const d = await apiAuth(mode === "in" ? "login" : "register",
        { username: uName.value.trim(), password: uPw.value });
      setSession(d.token, d.user);
      toast(`Welcome, ${d.user.display}`);
      location.hash = "#/profile";
    } catch (e) { status.textContent = e.message || "Something went wrong"; }
    submit.disabled = false;
  };
  submit.onclick = go;
  uPw.onkeydown = (e) => { if (e.key === "Enter") go(); };
  render();
  view.replaceChildren(el("section", { className: "pane center" },
    el("div", { className: "big-emoji", textContent: "🔐" }),
    el("h1", { textContent: "Your account" }),
    el("p", { textContent: "Sign in so your cloud save-states, favorites and settings follow you to every device." }),
    el("div", { className: "auth-form" }, uName, uPw, status, submit,
      el("div", { style: "margin-top:14px" }, toggle))));
}

async function routeProfile() {
  ++state.render; spinner();
  const savesP = fetch(STATE_BASE + "list", { headers: authHdr() }).then((r) => r.json()).catch(() => null);
  await getSystems().catch(() => {});
  document.title = "Your profile — RetroVerse";
  const favs = favList(), recent = recentList();
  const saves = await savesP;
  await syncStreamPlaytime().catch(() => false);
  const played = LS.get("playtime", {});          // sys/file -> seconds
  const totalSec = Object.values(played).reduce((n, s) => n + s, 0);
  const systemsTouched = new Set([...recent.map((r) => r.sys), ...Object.keys(played).map((k) => k.split("/")[0])]).size;
  const rc = await romCacheStats();
  const hrs = totalSec / 3600;
  const stat = (n, l) => el("div", { className: "stat" },
    el("div", { className: "stat-n", textContent: n }), el("div", { className: "stat-l", textContent: l }));
  const frag = document.createDocumentFragment();
  frag.append(el("section", { className: "shelf", style: "padding:22px var(--pad) 0" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "Your profile" }))));

  frag.append(el("div", { className: "wrap" }, signedIn() ? accountCard() : signInPrompt()));
  { const kc = kidLockCard(); if (kc) frag.append(kc); }   // RV-37

  frag.append(
    el("div", { className: "wrap" },
      el("h3", { style: "margin:22px 0 10px", textContent: "Activity" }),
      el("div", { className: "stat-row" },
        stat(hrs >= 1 ? hrs.toFixed(1) + " h" : Math.round(totalSec / 60) + " m", "played"),
        stat(recent.length, "games launched"),
        stat(favs.length, "favorites"),
        stat(systemsTouched, "systems"),
        stat(fmtBytes(rc.bytes), "ROMs cached")),
      el("h3", { style: "margin:4px 0 10px", textContent: "Your library" }),
      el("div", { className: "profile-hub" },
        el("a", { href: "#/favorites" },
          el("span", { className: "hub-k", textContent: "♥" }),
          el("span", {}, el("span", { className: "hub-t", textContent: "Favorites" }),
            el("span", { className: "hub-s", textContent: `${favs.length} saved game${favs.length === 1 ? "" : "s"}` }))),
        el("a", { href: "#/saves" },
          el("span", { className: "hub-k", textContent: "☁" }),
          el("span", {}, el("span", { className: "hub-t", textContent: "Cloud saves" }),
            el("span", { className: "hub-s", textContent: saves ? `${saves.length} game${saves.length === 1 ? "" : "s"} with saves` : "Check your connection" }))),
        el("a", { href: "#/mygames" },
          el("span", { className: "hub-k", textContent: "🏁" }),
          el("span", {}, el("span", { className: "hub-t", textContent: "Your games" }),
            el("span", { className: "hub-s", textContent: "Playing, beaten, ratings and notes" }))),
        el("a", { href: "#/year" },
          el("span", { className: "hub-k", textContent: "📅" }),
          el("span", {}, el("span", { className: "hub-t", textContent: `Your ${new Date().getFullYear()}` }),
            el("span", { className: "hub-s", textContent: "Hours, top games and consoles" }))),
        el("a", { href: "#/shots" },
          el("span", { className: "hub-k", textContent: "📷" }),
          el("span", {}, el("span", { className: "hub-t", textContent: "Screenshots" }),
            el("span", { className: "hub-s", textContent: "Private unless you share one" }))),
        el("a", { href: "#/history" },
          el("span", { className: "hub-k", textContent: "⏱" }),
          el("span", {}, el("span", { className: "hub-t", textContent: "Play history" }),
            el("span", { className: "hub-s", textContent: prefs().keepHistory === false ? "Not recording" : "Time per game, on this device" }))),
        el("a", { href: "#/achievements" },
          el("span", { className: "hub-k", textContent: "🏆" }),
          el("span", {}, el("span", { className: "hub-t", textContent: "My achievements" }),
            el("span", { className: "hub-s", textContent: prefs().raUser ? `RetroAchievements · ${prefs().raUser}` : "Connect RetroAchievements" }))))));
  if (recent.length) frag.append(shelf({ title: "Continue playing", count: recent.length,
    note: continuePlayingNote(),
    tiles: recent.map((r) => favTile({ sys: r.sys, id: null, name: r.name, img: r.img, file: r.file })) }));
  if (favs.length) frag.append(shelf({ title: "Favorites", count: favs.length, moreHref: "#/favorites",
    tiles: favs.slice(0, 24).map((f) => favTile(f)) }));
  const saveResolve = [];
  if (saves?.length) frag.append(shelf({ title: "Cloud saves", count: saves.length, moreHref: "#/saves",
    tiles: saves.slice().sort((a, b) => b.mtime - a.mtime).slice(0, 12).map((s) => cloudSaveTile(s, saveResolve)) }));
  frag.append(el("div", { className: "wrap" }, settingsCard()));
  const impInput = el("input", { type: "file", accept: ".json", hidden: true });
  impInput.onchange = async () => {
    const f = impInput.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (Array.isArray(d.favs)) LS.set("favs", d.favs);
      if (Array.isArray(d.recent)) LS.set("recent", d.recent);
      if (d.playtime) LS.set("playtime", d.playtime);
      if (d.playmeta && typeof d.playmeta === "object") LS.set("playmeta", d.playmeta);
      if (d.playlog && typeof d.playlog === "object") LS.set("playlog", d.playlog);
      for (const k of ["longest", "playwith"]) if (d[k] && typeof d[k] === "object") LS.set(k, d[k]);
      if (d.netplay) LS.set("netplay", d.netplay);
      if (d.settings && typeof d.settings === "object") LS.set("settings", d.settings);
      if (d.padPresets && typeof d.padPresets === "object") LS.set("padPresets", d.padPresets);
      toast("Imported — reloading"); setTimeout(() => location.reload(), 800);
    } catch { toast("That's not a valid export file"); }
  };
  frag.append(el("div", { className: "wrap", style: "padding:8px var(--pad) 40px;display:flex;gap:10px;flex-wrap:wrap" },
    el("a", { className: "btn btn-ghost", href: "#/cache", textContent: "Manage offline cache" }),
    el("button", { className: "btn btn-ghost", textContent: "Export data", onclick: () => {
      const blob = new Blob([JSON.stringify({ favs: favList(), recent: recentList(),
        playtime: LS.get("playtime", {}), playmeta: LS.get("playmeta", {}), playlog: LS.get("playlog", {}), longest: LS.get("longest", {}), playwith: LS.get("playwith", {}), settings: LS.get("settings", {}),
        padPresets: LS.get("padPresets", null), netplay: LS.get("netplay", null),
        exported: new Date().toISOString() }, null, 2)], { type: "application/json" });
      const a = el("a", { href: URL.createObjectURL(blob), download: "retroverse-profile.json" });
      document.body.append(a); a.click(); a.remove();
    } }),
    el("button", { className: "btn btn-ghost", textContent: "Import", onclick: () => impInput.click() }), impInput));
  view.replaceChildren(frag);
  hydrateCovers(saveResolve);
}

// arcade systems whose romsets rarely match EmulatorJS's FBNeo/MAME build —
// fine to try on purpose, but keep them out of the random pool
const RANDOM_SKIP = new Set(["neogeo", "cps1", "cps2", "mame", "amiga", "amiga500"]);
async function surpriseMe(sysId, depth = 0) {
  await getSystems().catch(() => {});
  let s;
  if (sysId) s = meta(sysId);
  else {
    const pool = state.sys.systems.filter((x) => x.playable && x.count && !RANDOM_SKIP.has(x.id));
    s = pool[Math.random() * pool.length | 0];
  }
  toast("🎲 Rolling…");
  const region = prefs().region;
  let games = surpriseCandidates(await getSystem(s.id).catch(() => []));
  if (!games.length) { if (!sysId && depth < 6) return surpriseMe(null, depth + 1); toast("No games there"); return; }
  if (region) {
    const inRegion = games.filter((g) => (g.region || "").toLowerCase().includes(region.toLowerCase())
      || new RegExp(`\\(${region === "USA" ? "USA|U" : region === "Japan" ? "Japan|J" : "Europe|E"}[,)]`, "i").test(g.file));
    if (inRegion.length >= 5) games = inRegion;
  }
  const g = games[Math.random() * games.length | 0];
  location.hash = `#/play/${s.id}/${g.file.split("/").map(encodeURIComponent).join("/")}`;
}

// RV-07: Surprise me with filters. "Not played yet" means not in this
// device's recent browser/stream plays (signed-in recent syncs) and not on
// Finished. A system without player counts can't satisfy "2+ players".
const surpriseOpts = () => ({ multi: false, fresh: false, sys: "", ...LS.get("surprise", {}) });
async function surpriseFiltered(opts) {
  await getSystems().catch(() => {});
  const played = new Set([...recentList(), ...streamRecentList()].map((r) => `${r.sys}\0${r.file}`));
  const done = new Set(playNextList("done").games.map((g) => `${g.sys}\0${g.id}`));
  let pool = opts.sys ? [meta(opts.sys)].filter(Boolean)
    : state.sys.systems.filter((x) => x.playable && x.count && !RANDOM_SKIP.has(x.id));
  pool = pool.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, 12);
  toast("🎲 Rolling…");
  for (const sys of pool) {
    const games = surpriseCandidates(await getSystem(sys.id).catch(() => [])).filter((g) =>
      (!opts.multi || localMultiplayer(g.players)) &&
      (!opts.fresh || (!played.has(`${sys.id}\0${g.file}`) && !done.has(`${sys.id}\0${g.id}`))));
    if (!games.length) continue;
    const g = games[Math.random() * games.length | 0];
    location.hash = `#/play/${sys.id}/${g.file.split("/").map(encodeURIComponent).join("/")}`;
    return true;
  }
  toast(opts.sys ? "No game there matches. Loosen a filter." : "Nothing matched in the consoles tried. Roll again or loosen a filter.");
  return false;
}
async function routeSurprise() {
  const token = ++state.render;
  spinner();
  await getSystems().catch(() => {});
  if (token !== state.render) return;
  const o = surpriseOpts();
  const chk = (key, label) => {
    const input = el("input", { type: "checkbox" });
    input.checked = !!o[key];
    input.onchange = () => { o[key] = input.checked; LS.set("surprise", o); };
    return el("label", { className: "chk" }, input, " " + label);
  };
  const sysSel = el("select", { ariaLabel: "Console", className: "play-next-select" },
    el("option", { value: "", textContent: "Any browser console" }),
    ...state.sys.systems.filter((x) => x.playable && x.count).sort((a, b) => a.name.localeCompare(b.name))
      .map((x) => el("option", { value: x.id, textContent: x.name })));
  sysSel.value = o.sys || "";
  sysSel.onchange = () => { o.sys = sysSel.value; LS.set("surprise", o); };
  const roll = el("button", { className: "btn btn-primary", type: "button", textContent: "🎲 Roll" });
  roll.onclick = async () => { roll.disabled = true; try { await surpriseFiltered(o); } finally { roll.disabled = false; } };
  view.replaceChildren(el("div", { className: "wrap" },
    el("section", { className: "shelf surprise-page" },
      el("div", { className: "shelf-head" }, el("h2", { textContent: "Surprise me" })),
      el("p", { className: "shelf-note hint", textContent: "Pick a random browser game. Your choices are remembered on this device." }),
      el("div", { className: "surprise-opts" },
        chk("multi", "2+ players (only games with a listed player count)"),
        chk("fresh", "Not played yet (not in your recent plays or Finished)"),
        el("label", { className: "play-next-label" }, "Console", sysSel)),
      el("div", { className: "play-next-add" }, roll))));
  roll.focus();
}

function searchEdit(a, b) {
  if (a === b) return 0;
  if (!a || !b || Math.abs(a.length - b.length) > 2) return 3;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const c = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1));
      cur[j] = c;
      if (c < rowMin) rowMin = c;
    }
    if (rowMin > 2) return 3;
    prev = cur;
  }
  return prev[b.length];
}
function searchTermScore(name, term) {
  const n = String(name || "").toLowerCase();
  if (n.includes(term)) return 0;
  if (term.length < 4) return 9;
  const max = term.length >= 7 ? 2 : 1;
  let best = 9;
  for (const w of n.split(/[^a-z0-9]+/)) {
    if (!w || Math.abs(w.length - term.length) > max) continue;
    const d = searchEdit(w, term);
    if (d < best) best = d;
  }
  return best <= max ? best : 9;
}
async function searchRows(q, limit = 600) {
  if (SELF_HOSTED) {
    const r = await fetch(`${API}/search?q=${encodeURIComponent(q)}&limit=${limit}`).then((x) => x.json()).catch(() => null);
    if (r) return kidLib() && Array.isArray(r) ? r.filter((x) => kidGameOk(x[1], x[2])) : r;   // RV-37
  }
  const rows = await getSearch();
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const exact = rows.filter((x) => terms.every((t) => x[0].toLowerCase().includes(t)));
  const pool = exact.length >= 8 ? exact.map((r) => [0, r]) : rows.flatMap((r) => {
    let score = 0;
    for (const t of terms) {
      const s = searchTermScore(r[0], t);
      if (s > 2) return [];
      score += s;
    }
    return [[score, r]];
  });
  pool.sort((a, b) => a[0] - b[0] || (b[1][4] || 0) - (a[1][4] || 0) || a[1][0].localeCompare(b[1][0]));
  return pool.slice(0, limit).map((x) => x[1]);
}
async function routeSearch(qRaw) {
  const token = ++state.render;
  const q = qRaw.trim();
  spinner();
  document.title = `“${qRaw}” — RetroVerse`;
  await getSystems().catch(() => {});
  let hits = await searchRows(q);
  if (token !== state.render) return;
  const need = [...new Set([...hits.slice(0, PAGE).map((r) => r[1]), "wiiu", "switch"])];
  await Promise.all(need.map((id) => getSystem(id).catch(() => [])));
  if (token !== state.render) return;
  const renamed = displayNameHits(q).filter((g) => kidGameOk(g._sys, g));   // RV-37
  const renamedIds = new Set(renamed.map((g) => g._sys + "\0" + g.id));
  hits = hits.filter((r) => {
    if (renamedIds.has(r[1] + "\0" + r[2])) return false;
    const g = (state.cache[r[1]] || []).find((x) => x.id === r[2]);
    return !g || !catalogSupportFile(g.file);
  });
  const toGame = (r) => {
    const g = (state.cache[r[1]] || []).find((x) => x.id === r[2]) || { name: r[0], id: r[2], _sys: r[1], year: r[3] || null };
    const name = catalogDisplayName(g);
    return name === g.name ? g : Object.assign({}, g, { name });
  };

  const box = el("div", {});
  const mvBox = el("div", {});
  const streamBox = el("div", {});
  view.replaceChildren(el("div", { className: "wrap" },
    streamBox, mvBox,
    el("section", { className: "shelf", style: "padding:22px 0 0" },
      el("div", { className: "shelf-head" }, el("h2", { textContent: `Games — “${qRaw}”` }),
        el("span", { className: "count", textContent: `${hits.length + renamed.length}${hits.length === 600 ? "+" : ""}` })),
      box)));
  tileGrid(box, [...renamed, ...hits.map(toGame)], PAGE);
  if (SELF_HOSTED) {
    streamBox.replaceChildren(el("p", {className:"hint",textContent:"Searching prepared streamed games…"}));
    streamRequest(`/stream/search?q=${encodeURIComponent(q)}`).then(data => {
      if (token !== state.render) return;
      if (kidLib() && data.games) data.games = data.games.filter((g) => kidGameOk(g.sys, { file: g.file }));   // RV-37
      if (!data.games?.length) { streamBox.replaceChildren(); return; }
      streamBox.replaceChildren(el("section", {className:"shelf"},
        el("div", {className:"shelf-head"}, el("h2", {textContent:`Streamed games — “${qRaw}”`}), el("span", {className:"count",textContent:`${data.games.length}${data.games.length === 60 ? "+" : ""}`})),
        el("div", {className:"tile-grid"}, ...data.games.map(g => el("a", {className:"tile wide",href:streamGameHref(g.sys,g.file)},
          coverArt({name:g.name,sys:g.sys,img:g.img?.startsWith("/stream/") ? API+g.img : g.img}),
          el("div", {className:"tile-cap"}, el("div", {className:"t",textContent:g.name}), el("div", {className:"s",textContent:`${STREAM_SYSTEMS.find(s=>s.id===g.sys)?.name || g.sys} · ${streamCheckLabel(g.compatibility)}`})))))));
    }).catch(() => { if (token === state.render) streamBox.replaceChildren(el("p", {className:"hint",textContent:"Streamed-game search is unavailable. Console shelves can still be opened from Play."})); });
  }

  // also search movies (best-effort); not for kids accounts (RV-37)
  if (!kidLib()) fetch(`${JF}Items?IncludeItemTypes=Movie,Series&Recursive=true&SearchTerm=${encodeURIComponent(q)}&Limit=12&Fields=ProductionYear,OfficialRating,ChildCount`)
    .then((r) => r.json()).then((d) => {
      if (token !== state.render || !d.Items || !d.Items.length) return;
      const grid = el("div", { className: "tile-grid" });
      d.Items.forEach((it) => grid.append(movieCard(it)));
      mvBox.replaceChildren(el("section", { className: "shelf", style: "padding:22px 0 0" },
        el("div", { className: "shelf-head" }, el("h2", { textContent: `Movies & TV — “${qRaw}”` }),
          el("span", { className: "count", textContent: `${d.Items.length}` }))), grid);
    }).catch(() => {});
}

/* ---- side menu (RV-13) ----------------------------------------- */
// Slide/fade side menu. A function declaration so setNav() can close it on
// every navigation. The page behind does not scroll while it is open.
let drawerT = 0;
function toggleDrawer(open) {
  const d = document.getElementById("drawer"), scrim = document.getElementById("drawer-scrim");
  if (!d) return;
  if (open === undefined) open = !d.classList.contains("open");
  clearTimeout(drawerT);
  document.getElementById("menu-btn")?.setAttribute("aria-expanded", String(open));
  document.documentElement.classList.toggle("drawer-open", open);
  if (open) {
    d.hidden = false; if (scrim) scrim.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      d.classList.add("open"); scrim?.classList.add("open");
      (d.querySelector("a.active") || d.querySelector("a"))?.focus({ preventScroll: true });
    }));
  } else if (!d.hidden) {
    d.classList.remove("open"); scrim?.classList.remove("open");
    drawerT = setTimeout(() => { d.hidden = true; if (scrim) scrim.hidden = true; }, 280);
  }
}

/* ---- router ------------------------------------------------- */
// Preview clips (home/play hero) must die with their page: a detached clip
// kept playing its game audio over the game you launched (owner, S24 app).
const PREVIEW_VIDS = new Set();
function stopStrayMedia() {
  for (const v of PREVIEW_VIDS) {
    if (v.isConnected) continue;
    try { if (v.__unlock) document.removeEventListener("pointerdown", v.__unlock); v.pause(); v.removeAttribute("src"); v.load(); } catch { /* */ }
    PREVIEW_VIDS.delete(v);
  }
}
function parseHash() {
  return location.hash.replace(/^#\/?/, "").split(/[/?]/).map((s) => { try { return decodeURIComponent(s); } catch { return s; } });
}
const TOP_NAV = new Set(["home", "play", "media", "library"]);
function setNav(name) {
  $$(".bar-link").forEach((a) => a.classList.toggle("active", a.dataset.nav === name));
  // Menu: the entry whose link is exactly this page wins (Big Screen, Movies…),
  // else the section (Play for any game page).
  const exact = $$(".drawer a[data-nav]").find((a) => a.getAttribute("href") === location.hash && location.hash.length > 2);
  $$(".drawer a[data-nav]").forEach((a) => a.classList.toggle("active", exact ? a === exact : a.dataset.nav === name));
  const top = TOP_NAV.has(name);
  $("#bar-nav").hidden = !top;
  $("#back-btn").hidden = top;
  toggleDrawer(false);
  moveNavInk();
}
// Sliding highlight under the active top-bar tab.
function moveNavInk() {
  const nav = $("#bar-nav"), ink = $("#nav-ink");
  if (!nav || !ink) return;
  const a = nav.querySelector(".bar-link.active");
  if (!a || nav.hidden || !a.offsetWidth) { ink.style.opacity = "0"; return; }
  ink.style.opacity = "1";
  ink.style.width = a.offsetWidth + "px";
  ink.style.transform = `translateX(${a.offsetLeft}px)`;
}
addEventListener("resize", () => moveNavInk(), { passive: true });
const _scrollY = {};
function bootPartyEngine() {
  const q = new URLSearchParams(location.search);
  const id = q.get("partyEngine");
  const view = document.getElementById("view");
  if (view) view.textContent = "Voice party is running in the background.";
  if (!id) return;
  partyJoin(id).then(() => partyJoinCall(q.get("watcher") === "1")).catch(() => {});
}
// Support tool: ?diag=<netplay room id> makes this page report its call/audio
// state to that room every 3 s, so a remote phone can be debugged from the
// server (GET /np/sig?room=<id>). Only runs when the link asks for it.
let _diagT = 0;
function diagStart(room) {
  if (_diagT || !/^[0-9a-f]{4,32}$/i.test(room)) return;
  const send = async () => {
    const d = { t: Date.now(), ua: navigator.userAgent, inApp: IN_APP, vis: document.visibilityState,
      activated: !!navigator.userActivation?.hasBeenActive, ctx: _micCtx?.state || null,
      party: PARTY.id, local: !!PARTY.local, muted: PARTY.muted, watcher: PARTY.watcher, peers: [], audio: [],
      toast: document.getElementById("toast")?.textContent || "",
      page: document.querySelector('script[src*="app.js"]')?.getAttribute("src") || "", sw: null };
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      d.sw = { controller: !!navigator.serviceWorker?.controller, active: reg?.active?.state || null,
        waiting: reg?.waiting?.state || null, installing: reg?.installing?.state || null,
        caches: (await caches.keys()).filter((k) => k.startsWith("ssw-")), prompt: !!document.getElementById("sw-toast") };
    } catch { /* */ }
    for (const [cid, pc] of PARTY.pcs) {
      const o = { cid: cid.slice(0, 6), state: pc.connectionState, sig: pc.signalingState,
        tx: pc.getTransceivers().map((t) => `${t.direction}/${t.currentDirection}/${t.receiver.track?.readyState}${t.receiver.track?.muted ? "(muted)" : ""}`) };
      try { (await pc.getStats()).forEach((r) => { if (r.type === "inbound-rtp" && r.kind === "audio") Object.assign(o, { inBytes: r.bytesReceived, inEnergy: +(r.totalAudioEnergy || 0).toFixed(3), inLevel: +(r.audioLevel || 0).toFixed(3), concealed: r.concealedSamples, total: r.totalSamplesReceived }); }); } catch { /* */ }
      d.peers.push(o);
    }
    document.querySelectorAll(".party-audio").forEach((a) => d.audio.push({ id: a.id.slice(-6), paused: a.paused, muted: a.muted, vol: a.volume,
      ready: a.readyState, t: +a.currentTime.toFixed(1), err: a.error?.code || null, inDom: document.body.contains(a), sinkId: a.sinkId ?? null,
      tracks: (a.srcObject?.getAudioTracks?.() || []).map((t) => `${t.readyState}${t.enabled ? "" : "(off)"}${t.muted ? "(muted)" : ""}`) }));
    try { await fetch(`${API}/np/sig`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ room, from: "diag-" + CID.slice(0, 8), payload: { diag: d } }) }); } catch { /* */ }
  };
  send(); _diagT = setInterval(send, 3000);
}
async function router() {
  if (new URLSearchParams(location.search).get("partyEngine")) { bootPartyEngine(); return; }
  { const dg = new URLSearchParams(location.search).get("diag"); if (dg) diagStart(dg); }
  {
    // ?party=<code> on any page (not a game invite, which handles it below).
    const q = new URLSearchParams(location.search);
    const code = q.get("party");
    if (code && !q.get("join") && !PARTY.id) {
      try { history.replaceState(null, "", location.pathname + location.hash); } catch { /* */ }
      _partyRestored = true;
      partyJoinByCode(code, q.get("listen") === "1");
    }
  }
  partyRestoreAfterReload();
  const parts = parseHash();
  const [a, b] = parts;
  const threaded = (a === "play" || a === "resume") && THREAD_SYS.has(b) && parts.length > 2;
  if (threaded && !window.crossOriginIsolated && !onIsolatedPlayer()) {
    location.replace("/player.html" + location.hash);
    return;
  }
  if (onIsolatedPlayer() && !threaded && !window.__emuUp) {
    location.replace("/" + location.hash);
    return;
  }
  // an emulator is live and we're navigating away from it -> hard reset (kills audio/RAF)
  if (window.__emuUp && !((a === "play" || a === "resume") && parts.length > 2)) {
    window.__emuUp = false;
    try { emuCleanup(); } catch { /* */ }
    try { document.querySelector(".player")?.remove(); } catch { /* */ }
    location.replace(_exitDest(location.hash || "#/play"));
    return;
  }
  if (!window.__emuUp && (!a || a === "play") && !b && maybeResumeSession()) return;
  // ?join=<room> deep-link — a shared invite opens the game and auto-joins.
  if (!window.__emuUp) {
    const _join = new URLSearchParams(location.search).get("join");
    if (_join && a === "play" && b && parts.length > 2) {
      LS.set("joinNp", { sys: b, file: parts.slice(2).join("/"), room: _join, t: Date.now() });
      const party = new URLSearchParams(location.search).get("party");
      if (party && /^[0-9a-f]{4,32}$/i.test(party) && !PARTY.id) {
        partyJoin(party).then(() => partyJoinCall(true)).catch(() => {});
      }
      try { history.replaceState(null, "", location.pathname + location.hash); } catch { /* */ }
    }
  }
  if (a !== "q") $("#bar-search").hidden = true;
  setTimeout(stopStrayMedia, 0); setTimeout(stopStrayMedia, 1500);
  window.scrollTo(0, 0);
  document.title = "RetroVerse";
  // RV-37: a locked device stays on its kids account; a kids account only
  // reaches its own library.
  if (a !== "login" && kidLockScreen()) return;
  if (!kidRouteOk(a, b)) { location.replace("#/"); return; }
  if (kidLib() && a === "s" && b && !kidSysOk(b)) { setNav(null); return kidBlocked("This console"); }
  if (kidLib() && a === "g" && b && parts[2] && !kidGameOk(b, decodeURIComponent(parts[2]))) { setNav(null); return kidBlocked(); }
  if (kidLib() && (a === "play" || a === "resume" || a === "stream") && b && parts.length > 2 && (b === "upload" || !kidGameOk(b, { file: parts.slice(2).join("/") }))) { setNav(null); return kidBlocked(); }
  if (a === "s" && b) { setNav(null); return routeSystem(b); }
  if (a === "g" && b && parts[2]) { setNav(null); return routeGame(b, parts[2]); }
  if (a === "resume" && b && parts.length > 2) { setNav("play"); return routePlayGame(b, parts.slice(2).join("/"), true); }
  if (a === "play" && b && parts.length > 2) { setNav("play"); return routePlayGame(b, parts.slice(2).join("/")); }
  if (a === "play" && b === "random") { setNav("play"); return surpriseMe(); }
  if (a === "surprise") { setNav("play"); return routeSurprise(); }
  if (a === "play" && b) { setNav("play"); return routePlaySystem(b); }
  if (a === "play") { setNav("play"); return routePlay(); }
  if (a === "netplay") { setNav("play"); return routeNetplay(); }
  if (a === "stream" && b) { setNav("play"); return parts.length > 2 ? routeStreamGame(b, parts.slice(2).join("/")) : routeStream(b); }
  if (a === "watch" && b) { setNav("play"); return routeWatch(b); }
  // Lounge and Videos were retired (RV-13): old links land on Watch & listen.
  if (a === "lounge" || a === "videos") { location.replace("#/media"); return; }
  if (a === "media") { setNav("media"); return routeMedia(); }
  if (a === "chat") { setNav(null); return routeChat(); }
  if (a === "tv") { setNav("media"); return routeTv(); }
  if (a === "library") { setNav("library"); return routeLibrary(b); }
  if (a === "favorites") { setNav(null); return routeFavorites(); }
  if (a === "play-next") { setNav(null); return routePlayNext(b); }
  if (a === "list") { if (!b) { location.replace("#/collections"); return; } setNav(null); return routeSharedList(b); }
  if (a === "saves") { setNav(null); return routeSaves(); }
  if (a === "shots") { setNav(null); return routeShots(); }
  if (a === "mygames") { setNav(null); return routeMyGames(); }
  if (a === "year") { setNav(null); return routeYear(); }
  if (a === "shot" && b) { setNav(null); return routeSharedShot(b); }
  if (a === "history") { setNav(null); return routeHistory(); }
  if (a === "achievements") { setNav(null); return routeAchievements(); }
  if (a === "cache") { setNav(null); return routeCache(); }
  if (a === "profile") { setNav(null); return routeProfile(); }
  if (a === "status") { setNav(null); return routeStatus(); }
  if (a === "login") { setNav(null); return routeLogin(); }
  if (a === "stats") { setNav(null); return routeStats(); }
  if (a === "admin") { setNav(null); return routeAdmin(); }
  if (a === "u" && b) { setNav(null); return routePublicProfile(b); }
  if (a === "collections") { setNav("library"); return routeCollections(); }
  if (a === "collection" && b) { setNav("library"); return routeCollection(b); }
  if (a === "franchises") { setNav("library"); return routeFranchises(); }
  if (a === "franchise" && b) { setNav("library"); return routeFranchise(b); }
  if (a === "movies") { setNav("media"); return routeMovies(); }
  if (a === "music") { setNav("media"); return routeMusic(b, parts.slice(2).join("/")); }
  if (a === "contact") { setNav(null); return routeContact(); }
  if (a === "browse") { setNav("library"); return routeLibrary(); }
  if (a === "q" && b) { setNav(null); return routeSearch(b); }
  if (a && a !== "") { setNav(null); return route404(); }
  setNav("home"); $("#q").value = ""; return kidLib() ? routeKidHome() : routeHome();
}
/* ---- RV-25: game nights ---------------------------------------------------
   Planned sessions (game, time, seats) shared with chosen accounts. The server
   (GET/POST /nights) shows each night only to its host and invited accounts. */
const nightsApi = (path, body) => fetch(`${API}${path}`, body
  ? { method: "POST", headers: { "content-type": "application/json", ...authHdr() }, body: JSON.stringify(body) }
  : { headers: authHdr(), cache: "no-store" })
  .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Game nights are unavailable."); return d; });
function nightWhen(at) {
  const d = new Date(at), diff = at - Date.now();
  const day = d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (diff < -3 * 3600e3) return `${day} · ${time}`;
  if (diff <= 0) return `Started at ${time}`;
  const h = Math.floor(diff / 3600e3), mn = Math.floor((diff % 3600e3) / 60000);
  return `${day} · ${time} · in ${h >= 48 ? `${Math.floor(h / 24)} days` : h ? `${h} h ${mn} min` : `${mn} min`}`;
}
function joinNight(n) {
  const playHref = `#/play/${encodeURIComponent(n.sys)}/${String(n.file).split("/").map(encodeURIComponent).join("/")}`;
  if (n.streamed) { location.hash = `#/stream/${encodeURIComponent(n.sys)}`; return; }
  if (n.mine) { location.hash = playHref; return; }
  if (n.live?.room) { acceptInvite({ sys: n.sys, file: n.file, room: n.live.room, name: n.name }); return; }
  toast(n.live ? `${n.host.display} is in the game but hasn't opened a netplay room yet` : `${n.host.display} hasn't started yet. Try again when they do.`);
}
function nightCard(n, reload) {
  const me = AUTH.user?.id;
  const mineGoing = n.going.includes(me), declined = n.declined.includes(me);
  const status = el("p", { className: "hint", role: "status" });
  const act = (label, fn, cls = "btn btn-ghost sm") => el("button", { type: "button", className: cls, textContent: label,
    onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await fn(); } catch (err) { status.textContent = err.message; } finally { b.disabled = false; } } });
  const soon = n.at - Date.now() < 15 * 60000;
  const row = el("div", { className: "night-acts" });
  if (!n.past) {
    row.append(act(n.mine ? (n.live ? "▶ Open the game" : "▶ Start") : "▶ Join", () => joinNight(n), soon || n.live ? "btn btn-primary sm" : "btn sm"));
    if (!n.mine) {
      if (!mineGoing) row.append(act("I'm in", async () => { await nightsApi("/nights/rsvp", { id: n.id, going: true }); reload(); }));
      if (!declined) row.append(act("Can't make it", async () => { await nightsApi("/nights/rsvp", { id: n.id, going: false }); reload(); }));
    } else row.append(act("Cancel night", async () => { await nightsApi("/nights/cancel", { id: n.id }); reload(); }));
  }
  return el("article", { className: "night-card" + (n.past ? " past" : "") },
    el("div", { className: "night-when", textContent: nightWhen(n.at) }),
    el("h3", { className: "night-name", textContent: n.name }),
    el("p", { className: "hint", textContent: `${sysName(n.sys)} · hosted by ${n.mine ? "you" : n.host.display} · ${n.going.length}/${n.seats} seats` + (n.live ? " · playing now" : "") }),
    n.note ? el("p", { textContent: n.note }) : null,
    el("p", { className: "hint", textContent: "Invited: " + n.invited.map((p) => `${p.avatar} ${p.display}${n.going.includes(p.id) ? " ✓" : n.declined.includes(p.id) ? " ✗" : ""}`).join(", ") }),
    row, status);
}
async function nightsShelf() {
  const box = el("section", { className: "shelf nights" });
  let shown = false;
  const load = async () => {
    let d;
    try { d = await nightsApi("/nights"); } catch { return; }
    if (!d.upcoming.length && !d.past.length) { box.replaceChildren(); return; }
    shown = true;
    box.replaceChildren(...[
      el("div", { className: "shelf-head" }, el("h2", { textContent: "Game nights" }),
        el("span", { className: "hint", textContent: "Plan one from any game's page." })),
      d.upcoming.length ? el("div", { className: "night-list" }, ...d.upcoming.map((n) => nightCard(n, load)))
        : el("p", { className: "hint", textContent: "Nothing planned. Open a game and choose Plan a game night." }),
      d.past.length ? el("details", { className: "night-past" }, el("summary", { textContent: `Past game nights (${d.past.length})` }),
        el("div", { className: "night-list" }, ...d.past.map((n) => nightCard(n, load)))) : null].filter(Boolean));
  };
  await load();
  // Keep countdowns and "playing now" fresh while Home is open.
  const t = setInterval(() => { if (!box.isConnected) { clearInterval(t); return; } load(); }, 60000);
  return shown ? box : null;
}
async function planNightDialog(g) {
  if (!AUTH.user) { toast("Sign in to plan a game night"); location.hash = "#/login"; return; }
  let d;
  try { d = await nightsApi("/nights"); } catch (e) { toast(e.message); return; }
  const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } });
  const start = new Date(Date.now() + 864e5); start.setHours(20, 0, 0, 0);
  const pad = (x) => String(x).padStart(2, "0");
  const local = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  const when = el("input", { type: "datetime-local", value: local(start), min: local(new Date()) });
  const seats = el("input", { type: "number", min: "2", max: "8", value: "4", style: "width:5em" });
  const note = el("input", { type: "text", maxLength: 200, placeholder: "Optional note (e.g. bring a controller)", style: "width:100%" });
  const picks = d.people.map((p) => { const c = el("input", { type: "checkbox", value: p.id }); return { c, row: el("label", { className: "night-pick" }, c, el("span", { textContent: ` ${p.avatar} ${p.display}` })) }; });
  const status = el("p", { className: "hint", role: "status" });
  const save = el("button", { type: "button", className: "btn btn-primary", textContent: "Plan it" });
  save.onclick = async () => {
    const at = new Date(when.value).getTime();
    const invite = picks.filter((x) => x.c.checked).map((x) => x.c.value);
    save.disabled = true;
    try {
      await nightsApi("/nights", { sys: g.sys, file: g.file, name: g.name, at, seats: +seats.value, invite, note: note.value });
      o.remove(); toast("Game night planned. It's on Home for everyone you invited.");
    } catch (e) { status.textContent = e.message; save.disabled = false; }
  };
  o.append(el("div", { className: "help-card" },
    el("h3", { textContent: "Plan a game night" }),
    el("p", { className: "hint", textContent: `${g.name} · ${sysName(g.sys)}` }),
    el("label", { className: "night-field" }, el("span", { textContent: "When" }), when),
    el("label", { className: "night-field" }, el("span", { textContent: "Seats" }), seats),
    el("div", { className: "night-field" }, el("span", { textContent: "Invite" }),
      picks.length ? el("div", { className: "night-picks" }, ...picks.map((x) => x.row)) : el("span", { className: "hint", textContent: "No other accounts yet." })),
    note, status,
    el("div", { style: "display:flex;gap:8px;margin-top:10px" }, save,
      el("button", { type: "button", className: "btn btn-ghost", textContent: "Cancel", onclick: () => o.remove() }))));
  uiRoot().append(o);
}
/* ---- RV-26: screenshots ----------------------------------------------------
   A private gallery per account on the server. Sharing is opt-in per picture
   (a link anyone on the tailnet can open) and can be turned off; Delete removes
   the file from the PC. */
const shotsFetch = (path, opts = {}) => fetch(`${API}${path}`, { ...opts, headers: { ...(opts.headers || {}), ...authHdr() }, cache: "no-store" })
  .then(async (r) => { if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || "Screenshots are unavailable."); } return r; });
// ---- RV-26 clips (browser games) -------------------------------------------
// Same design as the stream overlay's (server/stream-client/stream-controls.mjs
// clipRecorder): two recorders 15 s apart, each restarted every 30 s, kept
// only while clips are on; saving finishes the older one (15-30 s of WebM).
function rvTapAudio() {
  const AN = window.AudioNode;
  if (!AN || AN.prototype.__rvTap) return;
  const connect = AN.prototype.connect;
  AN.prototype.connect = function (dest, ...rest) {
    const out = connect.call(this, dest, ...rest);
    try {
      const ctx = this.context;
      if (ctx && dest === ctx.destination) {
        if (!ctx.__rvDest) ctx.__rvDest = ctx.createMediaStreamDestination();
        connect.call(this, ctx.__rvDest);
        (window.__rvAudioCtxs ||= new Set()).add(ctx);
      }
    } catch { /* best effort */ }
    return out;
  };
  AN.prototype.__rvTap = true;
}
function rvClipRecorder(getStream, seconds = 30) {
  const MR = window.MediaRecorder;
  const mime = MR ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((m) => MR.isTypeSupported(m)) || "" : "";
  let on = false, stream = null;
  const slots = [null, null], timers = [0, 0];
  const make = () => {
    const mr = new MR(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 2500000 });
    const rec = { mr, chunks: [], start: Date.now() };
    mr.ondataavailable = (e) => { if (e.data?.size) rec.chunks.push(e.data); };
    mr.start(1000);
    return rec;
  };
  const drop = (r) => { try { if (r && r.mr.state !== "inactive") { r.mr.ondataavailable = null; r.mr.stop(); } } catch { /* */ } };
  const cycle = (i) => { if (!on) return; const old = slots[i]; slots[i] = make(); drop(old); clearTimeout(timers[i]); timers[i] = setTimeout(() => cycle(i), seconds * 1000); };
  return {
    get on() { return on; },
    start() {
      if (on) return;
      stream = getStream();
      if (!stream?.getVideoTracks().length) throw new Error("No picture to record yet.");
      on = true; cycle(0); timers[1] = setTimeout(() => cycle(1), seconds * 500);
    },
    stop() { on = false; for (let i = 0; i < 2; i++) { clearTimeout(timers[i]); drop(slots[i]); slots[i] = null; } stream = null; },
    async save() {
      const live = slots.map((r, i) => ({ r, i })).filter((x) => x.r && x.r.mr.state === "recording").sort((a, b) => a.r.start - b.r.start);
      if (!live.length) throw new Error("Nothing recorded yet.");
      const { r, i } = live[0];
      const secs = Math.round((Date.now() - r.start) / 1000);
      if (secs < 2) throw new Error("Nothing recorded yet. Try again in a moment.");
      const blob = await new Promise((res) => { r.mr.onstop = () => res(new Blob(r.chunks, { type: "video/webm" })); r.mr.stop(); });
      slots[i] = null; cycle(i);
      return { blob, secs };
    },
  };
}
function gameClipSource() {
  const canvas = document.querySelector("#game canvas");
  if (!canvas?.captureStream) return null;
  const tracks = [...canvas.captureStream(30).getVideoTracks()];
  for (const ctx of window.__rvAudioCtxs || []) if (ctx.__rvDest && ctx.state !== "closed") tracks.push(...ctx.__rvDest.stream.getAudioTracks());
  return new MediaStream(tracks);
}
async function gameClipButton(btn, sys, file, name) {
  if (!AUTH.user) { toast("Sign in to keep clips"); return; }
  const clips = window.__rvClips ||= rvClipRecorder(gameClipSource);
  try {
    if (!clips.on) { clips.start(); btn.textContent = "🎬 Save last 30 s"; toast("Clips on: the last 30 seconds are kept"); return; }
    btn.textContent = "Saving…";
    const { blob, secs } = await clips.save();
    const q = new URLSearchParams({ sys, file, name: name || file });
    await shotsFetch(`/shots?${q}`, { method: "POST", headers: { "content-type": "video/webm" }, body: blob });
    toast(`🎬 Saved a ${secs} s clip to your gallery`);
  } catch (e) { toast(e.message || "Couldn't save the clip"); }
  finally { if (clips.on) btn.textContent = "🎬 Save last 30 s"; }
}
async function saveGameShot(sys, file, name) {
  if (!AUTH.user) { toast("Sign in to keep screenshots"); return; }
  const gm = window.EJS_emulator?.gameManager;
  let png = null;
  try {
    png = typeof gm?.screenshot === "function"
      ? await Promise.race([gm.screenshot(), new Promise((r) => setTimeout(() => r(null), 2000))]) : null;
  } catch { /* fall back */ }
  let body = png && png.length ? new Blob([png], { type: "image/png" }) : null;
  if (!body) {
    const canvas = document.querySelector("#game canvas");
    body = canvas?.toBlob ? await new Promise((r) => canvas.toBlob(r, "image/png")) : null;
  }
  if (!body) { toast("Couldn't capture the screen"); return; }
  const q = new URLSearchParams({ sys, file, name: name || file });
  try {
    await shotsFetch(`/shots?${q}`, { method: "POST", headers: { "content-type": body.type }, body });
    toast("📷 Screenshot saved to your gallery");
  } catch (e) { toast(e.message); }
}
const shotShareUrl = (tok) => `${TS}/#/shot/${tok}`;
async function routeShots() {
  const token = ++state.render;
  document.title = "Screenshots — RetroVerse";
  await authSettled();
  if (token !== state.render) return;
  if (!AUTH.user) {
    view.replaceChildren(el("section", { className: "pane center" }, el("h1", { textContent: "Screenshots" }),
      el("p", { textContent: "Sign in to keep a private gallery of screenshots." }),
      el("a", { className: "btn btn-primary", href: "#/login", textContent: "Sign in" })));
    return;
  }
  spinner();
  let d;
  await getSystems().catch(() => {});
  try { d = await (await shotsFetch("/shots")).json(); } catch (e) {
    if (token !== state.render) return;
    view.replaceChildren(el("section", { className: "pane center" }, el("h1", { textContent: "Screenshots" }), el("p", { textContent: e.message })));
    return;
  }
  if (token !== state.render) return;
  const urls = [];
  const grid = el("div", { className: "shot-grid" });
  const usage = el("p", { className: "hint" });
  const showUsage = () => { usage.textContent = `${d.shots.length} picture${d.shots.length === 1 ? "" : "s"} · ${fmtBytes(d.used)} of ${fmtBytes(d.quota)} used. Only you can see them unless you share one.`; };
  showUsage();
  const card = (x) => {
    const img = x.type === "webm"
      ? el("video", { controls: true, muted: true, playsInline: true, preload: "metadata", ariaLabel: `${x.name || x.file} clip` })
      : el("img", { alt: `${x.name || x.file} screenshot`, loading: "lazy" });
    shotsFetch(`/shots/img/${x.id}`).then((r) => r.blob()).then((b) => { const u = URL.createObjectURL(b); urls.push(u); img.src = u; }).catch(() => { img.alt = "Couldn't load"; });
    const status = el("p", { className: "hint", role: "status" });
    const shareBtn = el("button", { type: "button", className: "btn btn-ghost sm" });
    const linkRow = el("div", { className: "shot-link" });
    const paint = () => {
      shareBtn.textContent = x.share ? "Stop sharing" : "Share link";
      linkRow.replaceChildren(...(x.share ? [
        el("input", { type: "text", readOnly: true, value: shotShareUrl(x.share), ariaLabel: "Share link", onfocus: (e) => e.target.select() }),
        el("button", { type: "button", className: "btn btn-ghost sm", textContent: "Copy", onclick: () => navigator.clipboard?.writeText(shotShareUrl(x.share)).then(() => toast("Link copied"), () => {}) })] : []));
    };
    paint();
    shareBtn.onclick = async () => {
      shareBtn.disabled = true;
      try {
        const r = await (await shotsFetch("/shots/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: x.id, on: !x.share }) })).json();
        x.share = r.shot.share; paint();
        status.textContent = x.share ? "Anyone on your tailnet with the link can see this picture." : "Sharing stopped. The old link no longer works.";
      } catch (e) { status.textContent = e.message; } finally { shareBtn.disabled = false; }
    };
    const delBtn = el("button", { type: "button", className: "btn btn-ghost sm", textContent: "Delete" });
    const art = el("article", { className: "shot-card" });
    delBtn.onclick = async () => {
      if (delBtn.dataset.confirm !== "1") { delBtn.dataset.confirm = "1"; delBtn.textContent = "Delete for good?"; setTimeout(() => { delBtn.dataset.confirm = ""; delBtn.textContent = "Delete"; }, 4000); return; }
      delBtn.disabled = true;
      try {
        await shotsFetch("/shots/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: x.id }) });
        d.shots = d.shots.filter((y) => y.id !== x.id); d.used -= x.size; showUsage(); art.remove();
        if (!d.shots.length) grid.append(emptyMsg());
      } catch (e) { status.textContent = e.message; delBtn.disabled = false; }
    };
    const dl = el("button", { type: "button", className: "btn btn-ghost sm", textContent: "Download",
      onclick: () => { if (!img.src) return; const a = el("a", { href: img.src, download: `${(x.name || "screenshot").replace(/[^\w .()-]+/g, "")} ${new Date(x.at).toISOString().slice(0, 10)}.${x.type}` }); document.body.append(a); a.click(); a.remove(); } });
    art.append(
      x.type === "webm" ? el("div", { className: "shot-img" }, img)
        : el("a", { className: "shot-img", href: "#", onclick: (e) => { e.preventDefault(); if (img.src) window.open(img.src, "_blank"); } }, img),
      el("div", { className: "shot-meta" },
        el("strong", { textContent: x.name || x.file || "Screenshot" }),
        el("span", { className: "hint", textContent: `${x.type === "webm" ? "🎬 clip · " : ""}${x.sys ? sysName(x.sys) + " · " : ""}${new Date(x.at).toLocaleString()}${x.from === "stream" ? " · stream" : x.from === "app" ? " · app" : ""}` })),
      el("div", { className: "night-acts" }, dl, shareBtn, delBtn), linkRow, status);
    return art;
  };
  const emptyMsg = () => el("div", { className: "empty-state", textContent: "No screenshots or clips yet. In a browser game open ⋯ → Screenshot or Clips; on a stream use 📷 Screenshot or 🎬 Clips." });
  if (d.shots.length) grid.append(...d.shots.map(card)); else grid.append(emptyMsg());
  view.replaceChildren(el("section", { className: "shelf", style: "padding:22px var(--pad)" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "Screenshots" })), usage, grid));
  const watch = setInterval(() => { if (token !== state.render) { clearInterval(watch); urls.forEach((u) => URL.revokeObjectURL(u)); } }, 5000);
}
async function routeSharedShot(tok) {
  ++state.render;
  document.title = "Screenshot — RetroVerse";
  const t = encodeURIComponent(tok);
  let info = null;
  await getSystems().catch(() => {});
  try { const r = await fetch(`${API}/shot/${t}?info=1`, { cache: "no-store" }); if (r.ok) info = await r.json(); } catch { /* */ }
  if (!info) {
    view.replaceChildren(el("section", { className: "pane center" }, el("h1", { textContent: "Picture not available" }),
      el("p", { textContent: "This screenshot isn't shared any more, or it was deleted." }),
      el("a", { className: "btn btn-primary", href: "#/", textContent: "Back to the arcade" })));
    return;
  }
  view.replaceChildren(el("section", { className: "pane shot-shared" },
    info.type === "webm" ? el("video", { src: `${API}/shot/${t}`, controls: true, playsInline: true, ariaLabel: `${info.name || "Game"} clip` })
      : el("img", { src: `${API}/shot/${t}`, alt: `${info.name || "Game"} screenshot` }),
    el("h2", { textContent: info.name || "Screenshot" }),
    el("p", { className: "hint", textContent: `${info.sys ? sysName(info.sys) + " · " : ""}shared by ${info.owner || "someone"} · ${new Date(info.at).toLocaleDateString()}` })));
}
/* ---- RV-34: your progress, your notes, your year --------------------------
   Status, 1-5 rating and a private note per game, kept per account on the PC
   (GET/POST /progress). The year page reads this device's play history too. */
const PROGRESS_STATUS = [["playing", "Playing", "▶"], ["beaten", "Beaten", "🏁"], ["complete", "100%", "💯"], ["dropped", "Dropped", "⏸"]];
let progressCache = null;
async function progressAll(fresh = false) {
  if (!AUTH.user) return {};
  if (progressCache && !fresh) return progressCache;
  try {
    const r = await fetch(`${API}/progress`, { headers: authHdr(), cache: "no-store" });
    progressCache = r.ok ? (await r.json()).games || {} : {};
  } catch { progressCache = progressCache || {}; }
  return progressCache;
}
async function progressSave(sys, file, name, patch) {
  const r = await fetch(`${API}/progress`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() },
    body: JSON.stringify({ sys, file, name, ...patch }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Couldn't save that.");
  if (progressCache) { const k = `${sys}/${file}`; if (d.game) progressCache[k] = d.game; else delete progressCache[k]; }
  return d.game;
}
function progressPanel(sys, file, name) {
  const box = el("section", { className: "pane progress-pane" });
  if (!AUTH.user) {
    box.append(el("p", { className: "hint" }, el("a", { href: "#/login", textContent: "Sign in" }), document.createTextNode(" to mark this game Playing / Beaten, rate it and keep a private note.")));
    return box;
  }
  const status = el("p", { className: "hint", role: "status" });
  const chips = el("div", { className: "progress-chips", role: "group", ariaLabel: "Your status for this game" });
  const stars = el("div", { className: "progress-stars", role: "group", ariaLabel: "Your rating" });
  const note = el("textarea", { className: "progress-note", rows: 3, maxLength: 2000, placeholder: "Private note: where you got to, a password, a tip…", ariaLabel: "Private note" });
  let cur = { status: "", rating: 0, note: "" };
  const paint = () => {
    chips.replaceChildren(...PROGRESS_STATUS.map(([id, label, icon]) => el("button", { type: "button", className: "chip" + (cur.status === id ? " on" : ""),
      ariaPressed: String(cur.status === id), textContent: `${icon} ${label}`,
      onclick: () => save({ status: cur.status === id ? "" : id }, cur.status === id ? "Status cleared" : `Marked ${label}`) })));
    stars.replaceChildren(...[1, 2, 3, 4, 5].map((n) => el("button", { type: "button", className: "star" + (n <= cur.rating ? " on" : ""),
      ariaLabel: `${n} star${n > 1 ? "s" : ""}`, ariaPressed: String(n === cur.rating), textContent: n <= cur.rating ? "★" : "☆",
      onclick: () => save({ rating: cur.rating === n ? 0 : n }, cur.rating === n ? "Rating cleared" : `Rated ${n}/5`) })));
    if (document.activeElement !== note) note.value = cur.note || "";
  };
  const save = async (patch, msg) => {
    try { const g = await progressSave(sys, file, name, patch); cur = g || { status: "", rating: 0, note: "" }; paint(); status.textContent = msg; }
    catch (e) { status.textContent = e.message; }
  };
  let noteT;
  note.oninput = () => { clearTimeout(noteT); status.textContent = "…"; noteT = setTimeout(() => save({ note: note.value }, "Note saved"), 900); };
  note.onblur = () => { if (note.value !== (cur.note || "")) { clearTimeout(noteT); save({ note: note.value }, "Note saved"); } };
  box.append(el("h2", { textContent: "Your progress" }), chips, stars, note, status,
    el("p", { className: "hint" }, document.createTextNode("Only you can see this. "), el("a", { href: "#/mygames", textContent: "All your games ›" })));
  paint();
  progressAll().then((all) => { const g = all[`${sys}/${file}`]; if (g) { cur = g; paint(); } });
  return box;
}
async function routeMyGames() {
  const token = ++state.render;
  document.title = "Your games — RetroVerse";
  await authSettled();
  if (token !== state.render) return;
  if (!AUTH.user) {
    view.replaceChildren(el("section", { className: "pane center" }, el("h1", { textContent: "Your games" }),
      el("p", { textContent: "Sign in to track what you're playing, what you've beaten and what you dropped." }),
      el("a", { className: "btn btn-primary", href: "#/login", textContent: "Sign in" })));
    return;
  }
  spinner();
  await getSystems().catch(() => {});
  const all = Object.values(await progressAll(true));
  if (token !== state.render) return;
  const frag = document.createDocumentFragment();
  frag.append(el("section", { className: "shelf", style: "padding:22px var(--pad) 0" },
    el("div", { className: "shelf-head" }, el("h2", { textContent: "Your games" }), el("span", { className: "count", textContent: String(all.length) })),
    el("p", { className: "hint", style: "padding:0 var(--pad)", textContent: "Mark games from their page: Playing, Beaten, 100% or Dropped, with a rating and a private note. Only you can see this." })));
  if (!all.length) frag.append(el("div", { className: "wrap" }, el("div", { className: "empty-state", textContent: "Nothing tracked yet. Open any game and use Your progress." })));
  const row = (g) => {
    const gid = (state.cache[g.sys] || []).find((x) => x.file === g.file)?.id;
    return el("a", { className: "mygame", href: gid ? `#/g/${encodeURIComponent(g.sys)}/${encodeURIComponent(gid)}` : `#/s/${encodeURIComponent(g.sys)}` },
      el("strong", { textContent: g.name || g.file }),
      el("span", { className: "hint", textContent: `${sysName(g.sys)}${g.rating ? " · " + "★".repeat(g.rating) + "☆".repeat(5 - g.rating) : ""}` }),
      g.note ? el("span", { className: "mygame-note", textContent: g.note }) : null);
  };
  for (const [id, label, icon] of [...PROGRESS_STATUS, ["", "Rated or noted", "📝"]]) {
    const list = all.filter((g) => (g.status || "") === id).sort((a, b) => (b.statusAt || b.at) - (a.statusAt || a.at));
    if (!list.length) continue;
    frag.append(el("section", { className: "shelf", style: "padding:10px var(--pad) 0" },
      el("div", { className: "shelf-head" }, el("h3", { textContent: `${icon} ${label}` }), el("span", { className: "count", textContent: String(list.length) })),
      el("div", { className: "mygame-list" }, ...list.map(row))));
  }
  frag.append(el("div", { className: "wrap mygames-foot", style: "padding-bottom:40px" }, el("a", { className: "btn btn-ghost", href: "#/year", textContent: `📅 Your ${new Date().getFullYear()} in RetroVerse` })));
  view.replaceChildren(frag);
}
// "Your year": play time from this device's history, finished games from progress.
async function routeYear() {
  const token = ++state.render;
  const year = new Date().getFullYear();
  document.title = `Your ${year} — RetroVerse`;
  spinner();
  await getSystems().catch(() => {});
  await authSettled();
  const prog = Object.values(await progressAll(true));
  if (token !== state.render) return;
  const pt = LS.get("playtime", {}), pm = LS.get("playmeta", {}), log = LS.get("playlog", {});
  const days = Object.entries(log).filter(([d]) => d.startsWith(String(year)));
  const secs = days.reduce((n, [, s]) => n + s, 0);
  const best = days.sort((a, b) => b[1] - a[1])[0];
  // Games played this year (last played this year), by total time.
  const games = Object.entries(pt).filter(([k]) => new Date(pm[k]?.last || 0).getFullYear() === year)
    .map(([k, s]) => ({ k, s, sys: k.split("/")[0], name: pm[k]?.name || k.split("/").slice(1).join("/") })).sort((a, b) => b.s - a.s);
  const bySys = {};
  for (const g of games) bySys[g.sys] = (bySys[g.sys] || 0) + g.s;
  const topSys = Object.entries(bySys).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const finished = prog.filter((g) => (g.status === "beaten" || g.status === "complete") && new Date(g.statusAt || g.at).getFullYear() === year);
  const hrs = (s) => s >= 3600 ? `${(s / 3600).toFixed(s >= 36000 ? 0 : 1)} h` : `${Math.round(s / 60)} min`;
  const longest = LS.get("longest", {})[String(year)] || null;
  const friends = Object.entries(LS.get("playwith", {})[String(year)] || {}).filter(([, sec]) => sec >= 60).sort((a, b) => b[1] - a[1]);
  const stat = (big, label) => el("div", { className: "year-stat" }, el("strong", { textContent: big }), el("span", { textContent: label }));
  const frag = document.createDocumentFragment();
  frag.append(el("section", { className: "pane year" },
    el("div", { className: "big-emoji", textContent: "📅" }),
    el("h1", { textContent: `Your ${year} in RetroVerse` }),
    secs || finished.length ? el("div", { className: "year-stats" },
      stat(hrs(secs), "played"),
      stat(String(games.length), games.length === 1 ? "game" : "games"),
      stat(String(days.filter(([, s]) => s > 0).length), "days you played"),
      stat(String(finished.length), finished.length === 1 ? "game finished" : "games finished"))
      : el("p", { className: "hint", textContent: "No play time recorded on this device this year yet. Play something and come back!" }),
    longest ? el("p", { textContent: `Longest session: ${hrs(longest.secs)} of ${longest.name || longest.key?.split("/").slice(1).join("/") || "a game"}${longest.key ? ` (${sysName(longest.key.split("/")[0])})` : ""}, ${new Date(longest.at).toLocaleDateString(undefined, { month: "long", day: "numeric" })}.` }) : null,
    friends.length ? el("div", {}, el("h2", { textContent: "Played with" }),
      el("ol", { className: "year-top" }, ...friends.slice(0, 5).map(([n, sec]) => el("li", {}, el("strong", { textContent: n }), el("span", { className: "hint", textContent: ` ${hrs(sec)} together` }))))) : null,
    best ? el("p", { textContent: `Biggest day: ${new Date(best[0] + "T12:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${hrs(best[1])}.` }) : null,
    topSys.length ? el("p", { textContent: `Top consoles: ${topSys.map(([s, n]) => `${sysName(s)} (${hrs(n)})`).join(", ")}.` }) : null,
    games.length ? el("div", {}, el("h2", { textContent: "Most played" }),
      el("ol", { className: "year-top" }, ...games.slice(0, 10).map((g) => el("li", {}, el("strong", { textContent: g.name }), el("span", { className: "hint", textContent: ` ${sysName(g.sys)} · ${hrs(g.s)}` }))))) : null,
    finished.length ? el("div", {}, el("h2", { textContent: "Finished this year" }),
      el("ul", { className: "year-top" }, ...finished.map((g) => el("li", {}, el("strong", { textContent: g.name || g.file }),
        el("span", { className: "hint", textContent: ` ${sysName(g.sys)}${g.status === "complete" ? " · 100%" : ""}${g.rating ? " · " + "★".repeat(g.rating) : ""}` }))))) : null,
    el("p", { className: "hint", textContent: "Play time comes from this device's history (browser and streamed games); “Played with” counts netplay partners from now on. Finished games come from Your progress. Nothing here leaves the PC." })));
  view.replaceChildren(frag);
}
/* ---- RV-37: kids profiles ---------------------------------------------------
   An account the owner marks as a kids account (admin page) carries
   kid = { consoles: [...], games: [{sys,file,id,name}] }. Signed in as it, the
   site shows only that library: a kids home, the allowed consoles and games,
   search inside them, and the kid's own pages. Nothing else is reachable.
   The server refuses stream launches outside the library and save deletes.
   A device lock (PIN, set by a grown-up) keeps the device on the kids account:
   signing out or switching needs the PIN. */
const kidLib = () => AUTH.user?.kid || null;
function kidSysOk(sys) {
  const k = kidLib();
  return !k || (k.consoles || []).includes(sys) || (k.games || []).some((g) => g.sys === sys);
}
function kidGameOk(sys, g) {
  const k = kidLib();
  if (!k) return true;
  if ((k.consoles || []).includes(sys)) return true;
  const id = typeof g === "string" ? g : g?.id, file = typeof g === "string" ? null : g?.file;
  return (k.games || []).some((x) => x.sys === sys && ((file && x.file === file) || (id && x.id === id)));
}
// Routes a kids account may open; everything else goes to the kids home.
const KID_ROUTES = new Set(["", "s", "g", "play", "resume", "stream", "q", "mygames", "shots", "year", "login", "profile", "favorites", "history", "saves"]);
function kidRouteOk(a, b) {
  if (!kidLib()) return true;
  if (!KID_ROUTES.has(a || "")) return false;
  if (a === "play" && (b === "random" || !b)) return false;      // surprise picks from everything
  return true;
}
function kidBlocked(what = "This game") {
  ++state.render;   // so a slower page render can't paint over this
  view.replaceChildren(el("section", { className: "pane center" },
    el("div", { className: "big-emoji", textContent: "🧸" }),
    el("h1", { textContent: `${what} isn't in your library` }),
    el("p", { textContent: "Ask a grown-up to add it." }),
    el("a", { className: "btn btn-primary", href: "#/", textContent: "Back to your games" })));
}
async function routeKidHome() {
  const token = ++state.render;
  const k = kidLib();
  document.title = "Your games — RetroVerse";
  spinner();
  await getSystems().catch(() => {});
  if (token !== state.render) return;
  const frag = document.createDocumentFragment();
  frag.append(el("section", { className: "pane kid-hero" },
    el("div", { className: "big-emoji", textContent: AUTH.user?.avatar || "🧸" }),
    el("h1", { textContent: `Hi ${AUTH.user?.display || AUTH.user?.name || ""}!` }),
    el("p", { textContent: "Pick a game to play." })));
  const picked = [];
  for (const g of k.games || []) {
    const list = await getSystem(g.sys).catch(() => []);
    const hit = list.find((x) => x.file === g.file || (g.id && x.id === g.id));
    if (hit) picked.push({ ...hit, _sys: g.sys });
  }
  if (token !== state.render) return;
  if (picked.length) {
    const wrap = el("section", { className: "shelf", style: "padding:10px var(--pad) 0" },
      el("div", { className: "shelf-head" }, el("h2", { textContent: "Your games" }), el("span", { className: "count", textContent: String(picked.length) })));
    tileGrid(wrap, picked, 200);
    frag.append(wrap);
  }
  const cons = (k.consoles || []).filter((id) => state.systems[id]);
  if (cons.length) {
    frag.append(el("section", { className: "shelf", style: "padding:10px var(--pad) 0" },
      el("div", { className: "shelf-head" }, el("h2", { textContent: "Your consoles" })),
      el("div", { className: "kid-consoles" }, ...cons.map((id) => el("a", { className: "kid-console", href: `#/s/${encodeURIComponent(id)}` },
        el("strong", { textContent: sysName(id) }), el("span", { className: "hint", textContent: `${(state.systems[id].count || 0).toLocaleString()} games` }))))));
  }
  if (!picked.length && !cons.length) frag.append(el("div", { className: "wrap" }, el("div", { className: "empty-state", textContent: "Your library is empty. Ask a grown-up to add games." })));
  view.replaceChildren(frag);
}
// Device lock: a PIN kept (hashed) on this device only.
const KID_LOCK_KEY = "kidLock";
async function pinHash(pin) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("rv-kidlock:" + pin));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const kidLock = () => LS.get(KID_LOCK_KEY, null);
// Ask for the PIN in a small in-page dialog. Resolves true when it matches.
function askPin(title, { setNew = false } = {}) {
  return new Promise((done) => {
    const input = el("input", { type: "password", inputMode: "numeric", autocomplete: "off", maxLength: 8, className: "kid-pin", ariaLabel: "PIN" });
    const msg = el("p", { className: "hint", role: "status" });
    const close = (v) => { box.remove(); done(v); };
    const ok = async () => {
      const pin = input.value.trim();
      if (!/^\d{4,8}$/.test(pin)) { msg.textContent = "Use 4 to 8 digits."; return; }
      if (setNew) { close(pin); return; }
      const lock = kidLock();
      if (lock && (await pinHash(pin)) === lock.hash) close(true);
      else { msg.textContent = "That's not the PIN."; input.value = ""; }
    };
    input.onkeydown = (e) => { if (e.key === "Enter") ok(); if (e.key === "Escape") close(false); };
    const box = el("div", { className: "kid-pin-box", role: "dialog", ariaModal: "true", ariaLabel: title },
      el("div", { className: "kid-pin-card" }, el("h2", { textContent: title }), input, msg,
        el("div", { className: "night-acts" },
          el("button", { type: "button", className: "btn btn-primary", textContent: "OK", onclick: ok }),
          el("button", { type: "button", className: "btn btn-ghost", textContent: "Cancel", onclick: () => close(false) }))));
    uiRoot().append(box);
    setTimeout(() => input.focus(), 30);
  });
}
async function kidLockSet() {
  const pin = await askPin("Choose a grown-up PIN", { setNew: true });
  if (!pin) return false;
  const again = await askPin("Type the PIN again", { setNew: true });
  if (again !== pin) { toast("The PINs didn't match"); return false; }
  LS.set(KID_LOCK_KEY, { name: AUTH.user?.name, hash: await pinHash(pin), at: Date.now() });
  toast("This device stays on the kids account");
  return true;
}
async function kidLockClear() {
  if (!kidLock()) return true;
  if (!(await askPin("Grown-up PIN"))) return false;
  LS.set(KID_LOCK_KEY, null);
  toast("Device unlocked");
  return true;
}
// On a locked device: signed out, or signed in as someone else -> lock screen.
function kidLockScreen() {
  const lock = kidLock();
  if (!lock) return false;
  if (AUTH.user && AUTH.user.name === lock.name) return false;
  if (AUTH.token && !AUTH.user) return false;   // sign-in still being checked
  document.title = "Locked — RetroVerse";
  view.replaceChildren(el("section", { className: "pane center" },
    el("div", { className: "big-emoji", textContent: "🔒" }),
    el("h1", { textContent: "This device is locked to a kids account" }),
    el("p", { textContent: `Sign in as ${lock.name}, or ask a grown-up to unlock it.` }),
    el("div", { className: "night-acts", style: "justify-content:center" },
      el("a", { className: "btn btn-primary", href: "#/login", textContent: `Sign in as ${lock.name}` }),
      el("button", { type: "button", className: "btn btn-ghost", textContent: "Unlock (PIN)", onclick: async () => { if (await kidLockClear()) router(); } }))));
  return true;
}
// Settings card on the profile page for a kids account.
function kidLockCard() {
  if (!kidLib()) return null;
  const locked = !!kidLock();
  return el("section", { className: "pane kid-lock-card" },
    el("h2", { textContent: "🔒 Keep this device on this account" }),
    el("p", { className: "hint", textContent: locked
      ? "Locked: signing out or switching accounts on this device needs the grown-up PIN."
      : "A grown-up can lock this device so it stays on this kids account. The PIN stays on this device." }),
    el("button", { type: "button", className: "btn btn-ghost", textContent: locked ? "Unlock this device" : "Lock this device",
      onclick: async () => { if (locked ? await kidLockClear() : await kidLockSet()) router(); } }));
}
// Owner: the Kids accounts card on the admin page.
function adminKidsCard(d, post) {
  const users = d.users.filter((u) => !u.admin);
  const card = el("div", { className: "adm-card kid-admin" }, el("h3", { textContent: "🧸 Kids accounts" }));
  if (!users.length) { card.append(el("p", { className: "hint", textContent: "Make an account for the kid first (Sign up while signed out), then come back here." })); return card; }
  const pick = el("select", { ariaLabel: "Account" }, ...users.map((u) => el("option", { value: u.name, textContent: `${u.avatar || ""} ${u.display || u.name}${u.kid ? " (kids)" : ""}` })));
  const body = el("div");
  const status = el("p", { className: "hint", role: "status" });
  const show = () => {
    const u = users.find((x) => x.name === pick.value);
    let kid = u.kid ? JSON.parse(JSON.stringify(u.kid)) : null;
    const on = el("input", { type: "checkbox", checked: !!kid });
    const sysBoxes = (state.sys?.systems || []).filter((s) => s.count > 0 && (s.playable || STREAM_SYSTEMS.some((x) => x.id === s.id)))
      .map((s) => { const c = el("input", { type: "checkbox", value: s.id, checked: !!kid?.consoles?.includes(s.id) }); return el("label", { className: "kid-sys" }, c, document.createTextNode(` ${s.name}`)); });
    const gamesBox = el("div", { className: "kid-games" });
    const paintGames = () => gamesBox.replaceChildren(...((kid?.games || []).length ? kid.games.map((g, i) => el("div", { className: "kid-game" },
      el("span", { textContent: `${g.name || g.file} · ${sysName(g.sys)}` }),
      el("button", { type: "button", className: "btn btn-ghost sm", textContent: "Remove", onclick: () => { kid.games.splice(i, 1); paintGames(); } })))
      : [el("p", { className: "hint", textContent: "No single games yet. Open any game page and use 🧸 Kids library to add it." })]));
    paintGames();
    const save = el("button", { type: "button", className: "btn btn-primary sm", textContent: "Save", onclick: async () => {
      const consoles = sysBoxes.map((l) => l.querySelector("input")).filter((c) => c.checked).map((c) => c.value);
      const next = on.checked ? { consoles, games: kid?.games || [] } : null;
      try {
        const r = await post("kid", { name: u.name, kid: next });
        const j = await r.json(); if (!r.ok) throw new Error(j.error || "Couldn't save.");
        u.kid = j.kid; kid = j.kid ? JSON.parse(JSON.stringify(j.kid)) : null; KID_ADMIN = null;
        status.textContent = j.kid ? `Saved: ${j.kid.consoles.length} consoles, ${j.kid.games.length} games.` : "Saved: a normal account again.";
        pick.selectedOptions[0].textContent = `${u.avatar || ""} ${u.display || u.name}${u.kid ? " (kids)" : ""}`;
      } catch (e) { status.textContent = e.message; }
    } });
    body.replaceChildren(
      el("label", { className: "set-row" }, on, el("span", { textContent: " Kids account: sees only the library below, can't delete saves" })),
      el("h4", { textContent: "Whole consoles" }), el("div", { className: "kid-sys-grid" }, ...sysBoxes),
      el("h4", { textContent: "Single games" }), gamesBox, save, status);
  };
  pick.onchange = show;
  card.append(pick, body);
  show();
  return card;
}
// Owner: add or remove the current game in a kids library, from its page.
let KID_ADMIN = null;   // cached admin summary users (kids only)
async function kidAdminUsers() {
  if (!AUTH.isAdmin) return [];
  if (!KID_ADMIN) {
    try { const r = await fetch(`${API}/admin/summary`, { headers: authHdr(), cache: "no-store" }); KID_ADMIN = r.ok ? (await r.json()).users.filter((u) => u.kid) : []; }
    catch { KID_ADMIN = []; }
  }
  return KID_ADMIN;
}
function kidLibButton(sys, g) {
  const btn = el("button", { type: "button", className: "btn btn-ghost", textContent: "🧸 Kids library", hidden: true });
  kidAdminUsers().then((kids) => {
    if (!kids.length) return;
    btn.hidden = false;
    btn.onclick = () => {
      const close = () => box.remove();
      const rows = kids.map((u) => {
        const has = (u.kid.consoles || []).includes(sys) ? "console" : (u.kid.games || []).some((x) => x.sys === sys && x.file === g.file) ? "game" : "";
        const b = el("button", { type: "button", className: "btn " + (has ? "btn-ghost" : "btn-primary") + " sm",
          textContent: has === "console" ? `${u.display || u.name}: whole console allowed` : has ? `Remove from ${u.display || u.name}` : `Add for ${u.display || u.name}`,
          disabled: has === "console",
          onclick: async () => {
            const kid = JSON.parse(JSON.stringify(u.kid));
            kid.games = has ? kid.games.filter((x) => !(x.sys === sys && x.file === g.file)) : [...kid.games, { sys, file: g.file, id: g.id, name: g.name }];
            const r = await fetch(`${API}/admin/kid`, { method: "POST", headers: { "content-type": "application/json", ...authHdr() }, body: JSON.stringify({ name: u.name, kid }) });
            const j = await r.json().catch(() => ({}));
            if (!r.ok) { toast(j.error || "Couldn't save"); return; }
            u.kid = j.kid; toast(has ? `Removed for ${u.display || u.name}` : `Added for ${u.display || u.name}`); close();
          } });
        return b;
      });
      const box = el("div", { className: "kid-pin-box", role: "dialog", ariaModal: "true", ariaLabel: "Kids library" },
        el("div", { className: "kid-pin-card" }, el("h2", { textContent: "🧸 Kids library" }), el("p", { className: "hint", textContent: g.name }),
          el("div", { className: "kid-rows" }, ...rows),
          el("button", { type: "button", className: "btn btn-ghost", textContent: "Close", onclick: close })));
      uiRoot().append(box);
    };
  });
  return btn;
}
function route404() {
  ++state.render;
  document.title = "Not found — RetroVerse";
  view.replaceChildren(el("section", { className: "pane center" },
    el("div", { className: "big-emoji", textContent: "🕹️" }),
    el("h1", { textContent: "Nothing here" }),
    el("p", { textContent: "That page doesn't exist — maybe an old link." }),
    el("a", { className: "btn btn-primary", href: "#/", textContent: "Back to the arcade" })));
}
window.addEventListener("hashchange", router);

/* ---- chrome ----------------------------------------------- */
$("#back-btn").onclick = () => (history.length > 1 ? history.back() : (location.hash = "#/"));
const drawer = $("#drawer");
$("#drawer-close").onclick = () => toggleDrawer(false);
$("#drawer-scrim").onclick = () => toggleDrawer(false);
$("#menu-btn").onclick = (e) => { e.preventDefault(); e.stopPropagation(); toggleDrawer(); };
$("#party-chat-fab").onclick = openPartyChat;
initChatFab();
drawer.addEventListener("click", (e) => { if (e.target.closest("a")) toggleDrawer(false); });
document.addEventListener("click", (e) => {
  if (!drawer.hidden && !drawer.contains(e.target) && !e.target.closest("#menu-btn")) toggleDrawer(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!drawer.hidden) toggleDrawer(false);
  document.querySelector("#movie-modal")?.remove();
}, true);
const sf = $("#bar-search"), qi = $("#q");
function openGameSearch() { sf.hidden = false; qi.focus(); }
$("#search-btn").onclick = () => {
  if (sf.hidden) openGameSearch();
  else { sf.hidden = true; qi.blur(); }
};
sf.onsubmit = (e) => e.preventDefault();
// The search form covers the whole top bar (menu, back and search buttons
// included), and phones have no Escape key: without its own close button a
// phone was stuck behind it, results page included.
function closeGameSearch() { sf.hidden = true; qi.blur(); acBox.hidden = true; }
const acBox = el("div", { className: "ac", hidden: true });
sf.append(el("button", { type: "button", className: "bar-search-close", ariaLabel: "Close search", title: "Close search",
  textContent: "✕", onclick: closeGameSearch }), acBox);
let acHits = [], acSel = -1;
const acRender = () => {
  acBox.replaceChildren(...acHits.map((r, i) => el("div", {
    className: "ac-row" + (i === acSel ? " sel" : ""),
    onmousedown: (e) => { e.preventDefault(); location.hash = `#/g/${r[1]}/${r[2]}`; sf.hidden = true; },
  }, el("span", { className: "ac-t", textContent: r[0] }),
    el("span", { className: "ac-s", textContent: sysName(r[1]) }))));
  acBox.hidden = !acHits.length;
};
qi.addEventListener("input", debounce(async () => {
  const v = qi.value.trim();
  if (v.length < 2) { acBox.hidden = true; acHits = []; if (location.hash.startsWith("#/q/")) location.hash = "#/"; return; }
  await getSystems().catch(() => {});
  await Promise.all(["wiiu", "switch"].map((id) => getSystem(id).catch(() => [])));
  const renamed = displayNameHits(v).filter((g) => kidGameOk(g._sys, g)).slice(0, 8).map((g) => [g.name, g._sys, g.id, g.year || 0, g.img ? 1 : 0]);
  const renamedIds = new Set(renamed.map((r) => r[1] + "\0" + r[2]));
  const indexed = (await dropSupportRows((await searchRows(v, 8)) || [])).filter((r) => !renamedIds.has(r[1] + "\0" + r[2]));
  acHits = [...renamed, ...indexed].slice(0, 8); acSel = -1; acRender();
}, 180));
qi.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { closeGameSearch(); return; }
  if (e.key === "ArrowDown" && acHits.length) { acSel = Math.min(acSel + 1, acHits.length - 1); acRender(); e.preventDefault(); }
  else if (e.key === "ArrowUp" && acHits.length) { acSel = Math.max(acSel - 1, -1); acRender(); e.preventDefault(); }
  else if (e.key === "Enter") {
    const v = qi.value.trim();
    if (acSel >= 0) { location.hash = `#/g/${acHits[acSel][1]}/${acHits[acSel][2]}`; sf.hidden = true; }
    else if (v.length >= 2) { location.hash = `#/q/${encodeURIComponent(v)}`; qi.blur(); }
    acBox.hidden = true;
  }
});
qi.addEventListener("blur", () => setTimeout(() => { acBox.hidden = true; }, 150));

/* ---- lite mode + reduced motion ------------------------------ */
// migrate the old standalone ssw:lite key into settings
{ const old = LS.get("lite", null); if (old !== null && LS.get("settings", {}).lite === undefined) setPref("lite", old === true); }
if (matchMedia("(prefers-reduced-motion: reduce)").matches && LS.get("lite", null) === null && LS.get("settings", {}).lite === undefined) {
  document.body.classList.add("lite");
}
applyPrefs();
window.toggleLite = () => { setPref("lite", !(prefs().lite === true)); toast(document.body.classList.contains("lite") ? "Lite mode on" : "Lite mode off"); };

/* ---- account chip in the header ---------------------------- */
// On phones and in the app the chip sits top left beside the menu button, so
// the centred wordmark never runs under it. On wide screens it stays on the
// right, clear of the Home/Play/Lounge/Library links.
const ACCT_LEFT = matchMedia("(max-width: 700px)");
function placeAcctChip(c = $("#acct-chip")) {
  if (!c) return;
  const left = (IN_APP || ACCT_LEFT.matches) && $(".bar-left");
  if (left) { const nav = $("#bar-nav"); nav ? left.insertBefore(c, nav) : left.append(c); }
  else ($("#bar-right") || $("#bar")).prepend(c);
  c.classList.toggle("acct-left", !!left);
}
ACCT_LEFT.addEventListener?.("change", () => placeAcctChip());
function renderAcctChip() {
  // 3.140: the account lives only in the side menu (owner request); the top
  // bar keeps menu, tabs, logo and search.
  $("#acct-chip")?.remove();
  const dl = $("#drawer-acct");
  if (dl) {
    dl.className = "drawer-acct" + (AUTH.user ? "" : " signin");
    dl.href = AUTH.user ? "#/profile" : "#/login";
    dl.replaceChildren(
      el("span", { className: "ac-av", textContent: AUTH.user ? AUTH.user.avatar : "👤" }),
      el("span", { textContent: AUTH.user ? AUTH.user.display : "Sign in" }));
  }
  const prof = $('#drawer a[data-nav="profile"]');
  if (prof) prof.textContent = AUTH.user ? "Profile & settings" : "Sign in / Profile";
}
addEventListener("ssw-auth", renderAcctChip);
// RV-37: once the sign-in is known, re-route if it's a kids account or a
// locked device, so the full library never stays on screen for a kid.
{ let wasKid = null; addEventListener("ssw-auth", () => { const k = !!kidLib() || !!kidLock(); if (k || wasKid) { if (!window.__emuUp) router(); } wasKid = k; }); }
addEventListener("ssw-prefs", applyPrefs);
renderAcctChip();
hydrateAuth();

/* ---- keyboard shortcuts ------------------------------------- */
const HELP = [["/", "search"], ["g h", "home"], ["g p", "play"], ["g w", "watch & listen"], ["g b", "library"],
  ["g f", "favorites"], ["r", "random game"], ["l", "toggle lite mode"],
  ["Esc", "exit a game"], ["?", "this help"]];
let _kchord = 0;
addEventListener("keydown", (e) => {
  if (window.__emuUp && e.key === "Escape") { e.preventDefault(); exitPlayer(); return; }
  // TV remote: arrows move focus across the whole page (spatial). In a text
  // box, only up/down leave it, so typing still works.
  if (IS_TV && !window.__emuUp && !e.defaultPrevented && /^Arrow(Left|Right|Up|Down)$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (!typing || e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (e.target.tagName === "SELECT") return;
      e.preventDefault(); moveFocus(e.key.slice(5).toLowerCase()); return;
    }
  }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || window.__emuUp || e.metaKey || e.ctrlKey || e.altKey) return;
  // roving focus across tiles: arrows move, Enter opens (Tab still works natively)
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter"].includes(e.key)) {
    const tiles = [...document.querySelectorAll("a.tile")].filter((t) => t.offsetParent !== null);
    if (!tiles.length) return;
    const i = tiles.indexOf(document.activeElement);
    if (e.key === "Enter") { if (i >= 0) { e.preventDefault(); document.activeElement.click?.(); } return; }
    if (i < 0) {
      if (e.key === "ArrowDown" && document.activeElement === document.body) { e.preventDefault(); tiles[0].focus(); }
      return;
    }
    const perRow = Math.max(1, tiles.filter((t) => Math.abs(t.offsetTop - tiles[i].offsetTop) < 4).length);
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" ? -perRow : perRow;
    e.preventDefault();
    const n = Math.min(tiles.length - 1, Math.max(0, i + step));
    tiles[n].focus();
    tiles[n].scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }
  const now = Date.now();
  if (_kchord && now - _kchord < 900) {
    _kchord = 0;
    const map = { h: "#/", p: "#/play", m: "#/music", w: "#/media", t: "#/chat", f: "#/favorites", c: "#/contact", s: "#/saves", b: "#/library" };
    if (map[e.key]) { location.hash = map[e.key]; return; }
  }
  if (e.key === "g") { _kchord = now; return; }
  if (e.key === "/") { e.preventDefault(); sf.hidden = false; qi.focus(); }
  else if (e.key === "?") toggleHelp();
  else if (e.key === "r") surpriseMe();
  else if (e.key === "l") window.toggleLite();
  else if (e.key === "Escape") $("#help-overlay")?.remove();
});
window.toggleHelp = toggleHelp;
function toggleHelp() {
  const ex = $("#help-overlay"); if (ex) { ex.remove(); return; }
  const o = el("div", { id: "help-overlay", onclick: (e) => { if (e.target.id === "help-overlay") o.remove(); } },
    el("div", { className: "help-card" }, el("h3", { textContent: "Keyboard shortcuts" }),
      ...HELP.map(([k, d]) => el("div", { className: "help-row" },
        el("kbd", { textContent: k }), el("span", { textContent: d }))),
      el("button", { className: "btn btn-ghost", textContent: "Close", onclick: () => o.remove() })));
  uiRoot().append(o);
}

/* ---- Twitch LIVE badge -------------------------------------- */
(async () => {
  try {
    const t = await fetch(`${API}/twitch/status`).then((r) => r.json());
    if (!t || !t.configured) return;
    const badge = el("a", { id: "live-badge", className: t.live ? "live" : "off",
      href: `https://twitch.tv/${t.user}`, ...extTarget,
      title: t.live ? t.title || "Live on Twitch" : "Offline" },
      el("span", { className: "dot" }), t.live ? "LIVE" : "");
    if (t.live) $("#bar").append(badge);
  } catch { /* */ }
})();

/* ---- "playing now" ----------------------------------------- */
(async () => {
  try {
    const s = await fetch(`${API}/play/stats`).then((r) => r.json());
    if (s && s.playingNow > 1 && prefs().playingToasts !== false) toast(`👾 ${s.playingNow} people playing right now`);
  } catch { /* */ }
})();

/* ---- server-reachable check + degraded banner -------------- */
async function checkServer() {
  let ok = false;
  try { ok = (await fetch(`${API}/roms/health`, { cache: "no-store" })).ok; } catch { /* */ }
  window.__serverOff = !ok;
  let b = $("#offline-banner");
  if (!ok && !b && LS.get("offdismiss", 0) < Date.now() - 3600e3) {
    b = el("div", { id: "offline-banner" },
      "⚠ Home server unreachable — browse & upload-your-own-ROM only. Streamed ROMs, movies, music, saves and stats need the tailnet.",
      el("button", { textContent: "✕", onclick: () => { b.remove(); LS.set("offdismiss", Date.now()); } }));
    document.body.prepend(b);
  } else if (ok && b) { b.remove(); }
}
checkServer();
setInterval(checkServer, 120000);

/* ---- owner-set site banner --------------------------------- */
async function checkBanner() {
  try {
    const b = await fetch(`${API}/banner`, { cache: "no-store" }).then((r) => r.json());
    const ex = $("#site-banner");
    if (b && b.text && LS.get("bannerseen", "") !== b.at + b.text) {
      const bar = ex || el("div", { id: "site-banner" });
      bar.className = "kind-" + (b.kind || "info");
      bar.replaceChildren(el("span", { textContent: b.text }),
        el("button", { textContent: "✕", onclick: () => { bar.remove(); LS.set("bannerseen", b.at + b.text); } }));
      if (!ex) document.body.prepend(bar);
    } else if (!b && ex) ex.remove();
  } catch { /* */ }
}
checkBanner();
setInterval(checkBanner, 300000);

/* ---- gamepad navigation for the site menus (not in-game) --------- */
const NAV_SEL = "a.tile, a.btn, button.more, .bar-link, .drawer a, .album-btn, .social, .shelf-nav, .heart, #back-btn, #menu-btn, #search-btn, .track";
const TV_SEL = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role=button]';
const focusables = () => $$(IS_TV ? TV_SEL : NAV_SEL).filter((e) => e.offsetParent !== null && !e.disabled && !e.hidden
  && (!IS_TV || !e.closest("[hidden], [inert], [aria-hidden=true]")));
function moveFocus(dir) {
  const list = focusables();
  if (!list.length) return;
  const cur = document.activeElement;
  if (!cur || !list.includes(cur)) {
    // TV: start in the page itself, not on the header's menu button.
    const first = (IS_TV && list.find((e) => e.closest("#view"))) || list[0];
    first.focus(); first.scrollIntoView({ block: "center" }); return;
  }
  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bestScore = Infinity;
  for (const e of list) {
    if (e === cur) continue;
    const b = e.getBoundingClientRect();
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const dx = bx - cx, dy = by - cy;
    if (dir === "left" && dx > -6) continue;
    if (dir === "right" && dx < 6) continue;
    if (dir === "up" && dy > -6) continue;
    if (dir === "down" && dy < 6) continue;
    const horiz = dir === "left" || dir === "right";
    const along = horiz ? Math.abs(dx) : Math.abs(dy);
    const cross = horiz ? Math.abs(dy) : Math.abs(dx);
    const score = along + cross * 2.5;
    if (score < bestScore) { bestScore = score; best = e; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: IS_TV ? "center" : "nearest", inline: "nearest", behavior: IS_TV ? "smooth" : "auto" }); }
}
let _padRAF = 0, _padArmed = false; const _padPrev = {};
let _playbackPad = { fast: false, slow: false, ptt: false };
// Fast-forward / slow-motion / push-to-talk gamepad buttons. Defaults: R2 (7),
// L2 (6), and no PTT button. The Input settings panel can rebind any of them.
// Cached because pollGameplayPad runs every animation frame and prefs() hits
// localStorage.
const PAD_BINDS = { ff: 7, slow: 6, ptt: -1, pttEnabled: false, ffKey: "", slowKey: "", pttKey: "" };
function loadPadBinds() {
  const p = prefs();
  PAD_BINDS.ff = Number.isInteger(p.ffPadButton) ? p.ffPadButton : 7;
  PAD_BINDS.slow = Number.isInteger(p.slowPadButton) ? p.slowPadButton : 6;
  PAD_BINDS.ptt = Number.isInteger(p.pttPadButton) ? p.pttPadButton : -1;
  PAD_BINDS.pttEnabled = p.npPTT === true;
  PAD_BINDS.ffKey = p.ffKey || "";
  PAD_BINDS.slowKey = p.slowKey || "";
  PAD_BINDS.pttKey = p.pttKey || "";
}
addEventListener("ssw-prefs", loadPadBinds);
loadPadBinds();
// Playback hotkeys (fast-forward / slow motion / push-to-talk). Assigned keys
// are dedicated: they are swallowed so the emulator doesn't also see them.
const playbackKey = (e) => (e.key === " " ? "space" : String(e.key || "").toLowerCase());
const playbackKeyLabel = (k) => !k ? "—" : k === "space" ? "Space" : k.length === 1 ? k.toUpperCase() : k;
function playbackKeyDown(e) {
  if (!window.__emuUp || document.getElementById("ctrl-panel")) return;
  const t = e.target;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
  const k = playbackKey(e);
  if (PAD_BINDS.ffKey && k === PAD_BINDS.ffKey) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) speedStep(1); }
  else if (PAD_BINDS.slowKey && k === PAD_BINDS.slowKey) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) speedStep(-1); }
  else if (PAD_BINDS.pttKey && k === PAD_BINDS.pttKey && PAD_BINDS.pttEnabled) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) voiceSetMuted(false); }
}
function playbackKeyUp(e) {
  if (!window.__emuUp) return;
  const k = playbackKey(e);
  if (PAD_BINDS.pttKey && k === PAD_BINDS.pttKey && PAD_BINDS.pttEnabled) voiceSetMuted(true);
}
addEventListener("keydown", playbackKeyDown, true);
addEventListener("keyup", playbackKeyUp, true);
/* RV-10: play speed ladder. R2 (or the fast key) = one step faster, L2 (or
   the slow key) = one step slower; the opposite trigger walks back to x1.
   Steps: 1/50 1/20 1/10 1/4 1/2 x1 x2 x4 x10. Holding doesn't climb,
   releasing doesn't reset. Slow motion uses RetroArch's slow-motion ratio
   (exact). RetroArch's fixed fast-forward ratios stop at about x2 in the
   browser, so x4+ runs "unlimited" fast-forward switched on/off every frame
   to hold the target, and the badge shows the speed really reached when the
   device can't keep up. The game still receives L2/R2 too (rebind the speed
   buttons in Input settings if a game needs them). Browser cores only; speed
   stays x1 while a netplay link is open. */
// x20 and x50 removed 2026-12-17: they lagged on the phone.
const SPEED_STEPS = [1 / 50, 1 / 20, 1 / 10, 1 / 4, 1 / 2, 1, 2, 4, 10];
const SPEED = { i: 5, gov: 0, badge: null, badgeT: 0 };
const speedLabel = (x) => x >= 1 ? `×${x}` : `1/${Math.round(1 / x)}`;
function speedBadge(text, sticky) {
  let b = SPEED.badge;
  if (!b || !b.isConnected) { b = SPEED.badge = el("div", { id: "speed-badge", role: "status" }); uiRoot().append(b); }
  b.textContent = text; b.hidden = false; b.classList.toggle("on", !!sticky);
  clearTimeout(SPEED.badgeT);
  if (!sticky) SPEED.badgeT = setTimeout(() => { b.hidden = true; }, 1800);
}
function speedStop(gm) {
  cancelAnimationFrame(SPEED.gov); SPEED.gov = 0;
  try { gm?.toggleFastForward?.(0); gm?.toggleSlowMotion?.(0); } catch { /* */ }
}
function speedReset() {
  if (SPEED.i === 5 && !SPEED.gov) return;
  SPEED.i = 5; speedStop(window.EJS_emulator?.gameManager);
  if (SPEED.badge) SPEED.badge.hidden = true;
}
function speedStep(dir) {
  const gm = window.EJS_emulator?.gameManager;
  if (!gm || !window.__emuUp) return;
  if (NP.dc?.readyState === "open") { speedReset(); speedBadge("Speed stays ×1 during netplay"); return; }
  const next = Math.max(0, Math.min(SPEED_STEPS.length - 1, SPEED.i + dir));
  if (next === SPEED.i) { speedBadge(speedLabel(SPEED_STEPS[next]) + (dir > 0 ? " (fastest)" : " (slowest)"), next !== 5); return; }
  SPEED.i = next;
  const x = SPEED_STEPS[next];
  speedStop(gm);
  try {
    if (x < 1) { gm.setSlowMotionRatio(1 / x); gm.toggleSlowMotion(1); }
    else if (x > 1) {
      // a new ratio only applies ~100 ms later; switching on sooner kept the old one
      gm.setFastForwardRatio(x === 2 ? 2 : 0);
      const at = next;
      setTimeout(() => {
        if (SPEED.i !== at || !window.__emuUp) return;
        if (x === 2) gm.toggleFastForward(1); else speedGovern(gm, x);
      }, 120);
    }
  } catch (e) { npLog?.(`speed ${x}: ${e?.message || e}`); }
  speedBadge(speedLabel(x), x !== 1);
}
function speedGovern(gm, x) {
  const frame = () => { try { return gm.functions.getFrameNum(); } catch { return 0; } };
  // ratio 0 (unlimited) was set by speedStep; pace it here
  let t0 = performance.now(), f0 = frame(), on = false, lastShown = 0;
  const base = 60;                                   // nominal core frame rate
  const tick = () => {
    if (!window.__emuUp || SPEED_STEPS[SPEED.i] !== x) return;
    SPEED.gov = requestAnimationFrame(tick);
    const now = performance.now(), dt = (now - t0) / 1000, done = frame() - f0;
    const want = done < dt * base * x;
    if (want !== on) { on = want; try { gm.toggleFastForward(on ? 1 : 0); } catch { /* */ } }
    if (dt >= 1.5) {                                 // rolling window + honest badge
      const real = done / dt / base;
      if (now - lastShown > 1400) {
        lastShown = now;
        speedBadge(real < x * 0.8 ? `${speedLabel(x)} · this device reaches ×${Math.max(1, Math.round(real))}` : speedLabel(x), true);
      }
      t0 = now; f0 = frame();
    }
  };
  tick();
}
function pollGameplayPad() {
  requestAnimationFrame(pollGameplayPad);
  if (!window.__emuUp) return;
  const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(Boolean);
  if (!gp) return;
  const trigger = (b) => typeof b?.value === "number" ? b.value > 0.65 : !!b?.pressed;
  const fast = trigger(gp.buttons[PAD_BINDS.ff]);
  const slow = trigger(gp.buttons[PAD_BINDS.slow]);
  // RV-10: one press = one step on the speed ladder (rising edge only)
  if (fast !== _playbackPad.fast) { _playbackPad.fast = fast; if (fast) speedStep(1); }
  if (slow !== _playbackPad.slow) { _playbackPad.slow = slow; if (slow) speedStep(-1); }
  // Controller push-to-talk: hold the assigned button to unmute, release to mute.
  if (PAD_BINDS.ptt >= 0 && PAD_BINDS.pttEnabled) {
    const ptt = trigger(gp.buttons[PAD_BINDS.ptt]);
    if (ptt !== _playbackPad.ptt) { _playbackPad.ptt = ptt; voiceSetMuted(!ptt); }
  }
}
// The Android WebView may give a Bluetooth controller only to this page, not
// to the stream frame (another port, so another site). Send its state to
// the frame's RetroVerse overlay, which feeds it to Selkies as a local pad.
// Sent on every change, and twice a second while idle so the relay stays live.
let _padRelay = { sig: "", at: 0 };
// The frame opens on this site and is redirected to the stream's port, so
// the overlay announces itself ('rv-pad-ready') and its origin is used.
const STREAM_ORIGIN_RE = /^https:\/\/retroverse\.tail51f9d6\.ts\.net:\d+$/;
window.addEventListener("message", (e) => {
  if (e.data?.type !== "rv-pad-ready" || !STREAM_ORIGIN_RE.test(e.origin)) return;
  const frame = document.querySelector("#stream-frame iframe");
  if (frame && e.source === frame.contentWindow) frame.dataset.padOrigin = e.origin;
});
function relayPadsToStream(frame, pads, now) {
  const origin = frame.dataset.padOrigin;
  if (!origin) return;
  const list = [...pads].filter(Boolean).slice(0, 4).map(p => ({
    index: p.index, id: p.id,
    axes: [...p.axes].map(a => Math.round(a * 1000) / 1000),
    buttons: [...p.buttons].map(b => [b.pressed ? 1 : 0, Math.round(b.value * 1000) / 1000]),
  }));
  const sig = JSON.stringify(list);
  if (sig === _padRelay.sig && now - _padRelay.at < 500) return;
  _padRelay = { sig, at: now };
  try { frame.contentWindow?.postMessage({ type: "rv-pad", pads: list }, origin); } catch { /* */ }
}
function pollPad() {
  _padRAF = requestAnimationFrame(pollPad);
  if (window.__emuUp) return;                       // EmulatorJS owns the pad in-game
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = [...pads].find(Boolean);
  if (!gp) return;
  // A stream plays in a frame over this page: the pad belongs to the game.
  // Menu keys here would go Back (closing the stream) or move focus out of
  // the frame (so the game stops getting input). If this page still sees a
  // press, the frame lost focus: hand it back.
  const streamFrame = document.querySelector("#stream-frame iframe");
  if (streamFrame) {
    for (const k in _padPrev) _padPrev[k] = 0;
    if (document.activeElement !== streamFrame && gp.buttons.some(x => x?.pressed)) { try { streamFrame.focus(); } catch { /* */ } }
    relayPadsToStream(streamFrame, pads, performance.now());
    return;
  }
  const b = gp.buttons, ax = gp.axes;
  // Menus follow the pad only in the focused window: a RetroVerse window left
  // open beside a game (second monitor, desktop browser) was clicking and
  // going Back on the player's presses. After focus returns, or when a pad
  // first shows up, wait for every button to be let go once, so a press
  // that was meant for something else (or a held button) does not fire.
  if (!document.hasFocus()) { _padArmed = false; return; }
  if (!_padArmed) {
    if (b.some((x) => x?.pressed) || Math.abs(ax[0] || 0) > 0.6 || Math.abs(ax[1] || 0) > 0.6) return;
    _padArmed = true; for (const k in _padPrev) _padPrev[k] = 0;
  }
  const now = performance.now();
  const edge = (id, active, fn, rate = 200) => {
    if (active) { if (now - (_padPrev[id] || 0) > rate) { _padPrev[id] = now; fn(); } }
    else if (_padPrev[id]) _padPrev[id] = 0;
  };
  // A and B act once per press: holding A used to click again every 320 ms.
  const press = (id, active, fn) => {
    if (active) { if (!_padPrev[id]) { _padPrev[id] = 1; fn(); } }
    else _padPrev[id] = 0;
  };
  edge("u", b[12]?.pressed || ax[1] < -0.6, () => moveFocus("up"));
  edge("d", b[13]?.pressed || ax[1] > 0.6, () => moveFocus("down"));
  edge("l", b[14]?.pressed || ax[0] < -0.6, () => moveFocus("left"));
  edge("r", b[15]?.pressed || ax[0] > 0.6, () => moveFocus("right"));
  press("a", b[0]?.pressed, () => document.activeElement?.click());
  press("b", b[1]?.pressed, () => $("#back-btn")?.click() ?? history.back());
}
pollGameplayPad();
window.addEventListener("gamepadconnected", () => { if (!_padRAF) { toast("🎮 Controller connected"); pollPad(); } });
if (navigator.getGamepads && [...navigator.getGamepads()].some(Boolean)) pollPad();

/* ---- PWA service worker + update prompt ---------------------- */
if ("serviceWorker" in navigator) {
  addEventListener("load", async () => {
    let reg;
    try { reg = await navigator.serviceWorker.register("sw.js"); } catch { return; }

    let reloading = false, updateClicked = false;
    const doReload = () => {
      if (reloading) return;
      reloading = true;
      try { window.__emuUp = false; } catch { /* */ }
      location.replace(location.pathname + "?_=" + Date.now() + (location.hash || "#/"));
    };
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (updateClicked) doReload(); });

    // Self-repair: a phone reported tapping Reload, closing the app and
    // reopening, and getting "New version ready" again every time. If the
    // prompt returns within 2 minutes of a Reload tap, drop the stuck worker
    // and the app-shell cache and load straight from the server.
    const SW_TRIED = "ssw:sw-reload-at";
    const selfRepair = async () => {
      try { sessionStorage.removeItem(SW_TRIED); localStorage.removeItem(SW_TRIED); } catch { /* */ }
      try { for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch { /* */ }
      try { for (const k of await caches.keys()) if (k.startsWith("ssw-v")) await caches.delete(k); } catch { /* */ }
      location.replace(location.pathname + "?_=" + Date.now() + (location.hash || "#/"));
    };
    const promptUpdate = (worker) => {
      if (!worker || document.getElementById("sw-toast")) return;
      let tried = 0;
      try { tried = Number(localStorage.getItem(SW_TRIED) || 0); } catch { /* */ }
      if (tried && Date.now() - tried < 120000) { selfRepair(); return; }
      const btn = el("button", { textContent: "Reload" });
      const bar = el("i", { className: "sw-bar", hidden: true });
      const t = el("div", { id: "sw-toast" }, el("span", { textContent: "New version ready. " }), btn, bar);
      btn.onclick = () => {
        updateClicked = true;
        try { localStorage.setItem(SW_TRIED, String(Date.now())); } catch { /* */ }
        btn.disabled = true;
        btn.textContent = "Updating…";
        bar.hidden = false;
        try { (reg.waiting || worker).postMessage("skip"); } catch { /* */ }
        // `controllerchange` (above) is the real signal that the new worker
        // actually took over — this timeout is only a last-resort fallback
        // for it never firing at all. It used to be 500ms, which on a
        // slower Android WebView isn't enough time for skipWaiting() to
        // reach activate+clients.claim(): the reload fired anyway, hit the
        // page while the OLD worker was still in control, and reloaded
        // straight back into "New version ready" — the exact "I keep
        // pressing reload and it's still there" loop reported live. 500ms
        // was effectively the primary path, not a fallback for the rare
        // case; 6s actually leaves room for the real event to win first.
        setTimeout(doReload, 6000);
      };
      uiRoot().append(t);
    };

    // idempotent — prompts whenever a new worker is installed and waiting
    const checkWaiting = () => {
      if (reg.waiting && navigator.serviceWorker.controller) promptUpdate(reg.waiting);
    };
    checkWaiting();                                   // waiting from a previous visit
    setTimeout(() => { if (!reg.waiting) { try { localStorage.removeItem(SW_TRIED); } catch { /* */ } } }, 5000);
    reg.addEventListener("updatefound", () => {
      reg.installing?.addEventListener("statechange", checkWaiting);
      checkWaiting();
    });
    navigator.serviceWorker.addEventListener("message", checkWaiting);

    // check for a new build on focus + hourly while the tab stays open
    const poll = () => reg.update().then(checkWaiting).catch(() => {});
    addEventListener("focus", poll);
    setInterval(poll, 3600000);
  });
}

router();
