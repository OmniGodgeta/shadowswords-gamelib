// Shared controls for streams opened through a RetroVerse launch ID.
// 2026-12-24: streams ran at 30 fps for everyone. The old auto-step saved
// framerate 30 in this browser's Selkies settings ("<prefix>_framerate");
// each connect sent it and Selkies made it the session default for every
// viewer. This classic script runs before the page's module code reads the
// setting, so raise anything under 60 back to 60 here.
try {
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!/(^|_)framerate(_|$)/.test(k || '')) continue;
    const v = parseInt(localStorage.getItem(k), 10);
    if (Number.isFinite(v) && v < 60) localStorage.setItem(k, '60');
  }
} catch { /* private browsing: nothing saved */ }
// RV-26 clips: also send whatever the page plays through Web Audio to a
// recordable stream. Synchronous, so it is in place before the stream
// page's own (module) code starts its audio.
(() => {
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
    } catch { /* recording is best effort */ }
    return out;
  };
  AN.prototype.__rvTap = true;
})();
(async () => {
  // Controller relay. In the Android app this page plays inside a frame of
  // the RetroVerse site, on another port, and the WebView may hand a Bluetooth
  // controller only to the site. The site then sends its state here
  // ('rv-pad'). While that relay is fresh, navigator.getGamepads returns the
  // relayed pads in place of physical ones this page may see (often present
  // but frozen when the frame lacks focus), so nothing is doubled; the touch
  // pad is kept. The relayed pad is announced once, and Selkies picks it up
  // like a local pad.
  if (window.top !== window && typeof navigator.getGamepads === 'function') {
    const SITE = 'https://retroverse.tail51f9d6.ts.net';
    const TOUCH = /Universal Touch Gamepad/i;
    const relayed = new Map(); // index -> pad object (kept, so references stay live)
    let relayAt = 0, polledAt = 0, announcedAt = 0;
    const announced = new Set();
    // Selkies ignores a connect event that arrives before its session is
    // set up, and only starts polling once it accepts one. So announce again
    // while nobody is reading the relayed pad.
    const announce = pad => { announced.add(pad.id); const ev = new Event('gamepadconnected'); ev.gamepad = pad; window.dispatchEvent(ev); };
    // Selkies' touch pad may install its own getGamepads later (wrapping the
    // native one it captured earlier). Keep whatever is installed as the
    // inner function and always answer with this wrapper around it.
    const nativeFn = navigator.getGamepads.bind(navigator);
    // Refused by the frame's permissions policy: an empty list, not an error.
    const native = () => { try { return nativeFn() || []; } catch { return []; } };
    let inner = native, depth = 0;
    // If the touch pad captured this wrapper as its "native" function, its
    // call comes back here: answer that inner call with the real list.
    const before = () => { if (depth) return native(); depth++; try { return inner() || []; } catch { return []; } finally { depth--; } };
    const wrapper = function () {
      if (depth) return native();
      const list = [...before()];
      while (list.length < 4) list.push(null);
      if (performance.now() - relayAt > 2000) return list;
      polledAt = performance.now();
      for (let i = 0; i < list.length; i++) if (list[i] && !TOUCH.test(list[i].id)) list[i] = null;
      for (const pad of relayed.values()) {
        let i = list[pad.index] == null ? pad.index : list.findIndex(p => p == null);
        if (i < 0) continue;
        if (pad.index !== i) pad.index = i;
        list[i] = pad;
      }
      return list;
    };
    try {
      Object.defineProperty(navigator, 'getGamepads', {configurable: true, get: () => wrapper, set: f => { if (typeof f === 'function' && f !== wrapper) inner = f; }});
    } catch { navigator.getGamepads = wrapper; }
    window.addEventListener('gamepadconnected', e => { if (e.gamepad && !TOUCH.test(e.gamepad.id)) announced.add(e.gamepad.id); }, true);
    window.addEventListener('message', e => {
      if (e.source !== window.parent || e.origin !== SITE || e.data?.type !== 'rv-pad' || !Array.isArray(e.data.pads)) return;
      relayAt = performance.now();
      for (const src of e.data.pads.slice(0, 4)) {
        const idx = Number(src.index) | 0;
        let pad = relayed.get(idx);
        if (!pad) {
          pad = {id: 'RetroVerse relay: ' + String(src.id || 'Controller').slice(0, 80) + ' (STANDARD GAMEPAD)', index: idx, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: [], vibrationActuator: null};
          relayed.set(idx, pad);
        }
        pad.axes = (src.axes || []).slice(0, 8).map(Number);
        pad.buttons = (src.buttons || []).slice(0, 20).map(b => ({pressed: !!b[0], touched: !!b[0], value: Number(b[1]) || 0}));
        pad.timestamp = performance.now();
        if (!announced.has(pad.id)) announce(pad);
      }
    });
    // A pad this page can see but that never fired gamepadconnected (the
    // first press went to the site) is announced here too.
    setInterval(() => {
      if (performance.now() - relayAt < 2000) {
        if (performance.now() - polledAt > 1500 && performance.now() - announcedAt > 3000) { announcedAt = performance.now(); for (const pad of relayed.values()) announce(pad); }
        return;
      }
      for (const p of before()) if (p && !TOUCH.test(p.id) && !announced.has(p.id)) { announced.add(p.id); const ev = new Event('gamepadconnected'); ev.gamepad = p; window.dispatchEvent(ev); }
    }, 500);
    window.parent.postMessage({type: 'rv-pad-ready'}, SITE);
  }
  const early = new Map();
  const capture = e => {
    if (e.origin === location.origin && e.source === window && ['serverSettings', 'pipelineStatusUpdate'].includes(e.data?.type)) early.set(e.data.type, e.data);
  };
  window.addEventListener('message', capture);
  const {mountStreamControls, streamContext, mountTouchArrange, captureStreamFrame, clipRecorder, streamClipSource, mountKeyStrip} = await import('./stream-controls.mjs?v=__RV_CONTROLS_VERSION__');
  const context = streamContext(location.href);
  if (!context) { window.removeEventListener('message', capture); return; } // Direct desktops have no managed session.
  const {job, sys, token, returnPath} = context;
  const origin = 'https://retroverse.tail51f9d6.ts.net';
  let owner = context.owner, player = context.player;
  if (token) {
    try {
      const response = await fetch(`${origin}/stream/access?id=${encodeURIComponent(job)}`, {headers: {authorization: `Bearer ${token}`}, signal: AbortSignal.timeout(6000)});
      if (!response.ok) { window.removeEventListener('message', capture); return; }
      const access = await response.json();
      owner = access.owner === true;
      player = (access.role === 'controller' || access.slot != null) && !owner;
    } catch { window.removeEventListener('message', capture); return; }
  }
  const bar = document.createElement('nav');
  bar.ariaLabel = 'Game stream session';
  bar.style.cssText = 'position:fixed;z-index:2147483646;top:max(8px,env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right));display:flex;gap:6px;align-items:center;max-width:95vw;font:14px system-ui';
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  status.style.cssText = 'color:#fff;background:#181511;padding:6px;border-radius:5px;max-width:35vw';
  status.hidden = true;
  bar.append(status);
  const request = async (action, extra = {}) => {
    const response = await fetch(`${origin}/stream/${action}`, {
      method: 'POST', headers: {'content-type': 'application/json', ...(token ? {authorization: `Bearer ${token}`} : {})},
      body: JSON.stringify({sys, job, ...extra}),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || 'Could not contact RetroVerse. Try again.');
    }
    return response.json();
  };
  const button = (label, action) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'min-height:44px;padding:8px 12px;color:#fff6df;background:#32271d;border:1px solid #b88746;border-radius:8px;font:inherit;touch-action:manipulation';
    // Keep navigation controls out of the streamed mouse/keyboard handlers.
    for (const event of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'keydown', 'keyup']) b.addEventListener(event, e => e.stopPropagation());
    b.onclick = async e => {
      e.stopPropagation(); b.disabled = true; status.hidden = true;
      try { await action(); }
      catch (error) { status.textContent = error.message; status.hidden = false; }
      finally { b.disabled = false; }
    };
    bar.append(b);
  };
  if (sys === 'bigscreen' && owner) button('Library', async () => { await request('bigscreen/return'); });
  // 2026-12-24: "Big Screen is not full screen". Browsers start a page
  // windowed; one tap here fills the screen (Esc or the same button leaves).
  if (document.fullscreenEnabled) {
    button('⛶ Full screen', async () => {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({navigationUI: 'hide'});
    });
    const fsBtn = bar.lastElementChild;
    document.addEventListener('fullscreenchange', () => { fsBtn.textContent = document.fullscreenElement ? '⛶ Exit full screen' : '⛶ Full screen'; });
  }
  // RV-26: save what's on screen to the host's RetroVerse screenshots.
  if (owner && token) button('📷 Screenshot', async () => {
    const shotBtn = [...bar.children].find((n) => n.textContent.includes('Screenshot'));
    const blob = await captureStreamFrame();
    const response = await fetch(`${origin}/stream/shot?sys=${encodeURIComponent(sys)}&job=${encodeURIComponent(job)}`, {
      method: 'POST', headers: {'content-type': 'image/jpeg', authorization: `Bearer ${token}`}, body: blob});
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Could not save the screenshot.');
    if (shotBtn) { shotBtn.textContent = '✓ Saved'; setTimeout(() => { shotBtn.textContent = '📷 Screenshot'; }, 1800); }
  });
  // RV-26: clips. First tap starts keeping the last ~30 s; then each tap
  // saves it to the host's RetroVerse screenshots & clips.
  if (owner && token && window.MediaRecorder) {
    const clips = clipRecorder(() => streamClipSource());
    let clipBtn = null;
    button('🎬 Clips', async () => {
      if (!clips.on) {
        clips.start();
        clipBtn.textContent = '🎬 Save last 30 s';
        status.textContent = 'Clips on: the last 30 seconds are kept.'; status.hidden = false;
        setTimeout(() => { status.hidden = true; }, 2500);
        return;
      }
      clipBtn.textContent = 'Saving…';
      try {
        const {blob, secs} = await clips.save();
        const response = await fetch(`${origin}/stream/shot?sys=${encodeURIComponent(sys)}&job=${encodeURIComponent(job)}`, {
          method: 'POST', headers: {'content-type': 'video/webm', authorization: `Bearer ${token}`}, body: blob});
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Could not save the clip.');
        status.textContent = `Saved a ${secs} s clip to your screenshots.`; status.hidden = false;
        setTimeout(() => { status.hidden = true; }, 2500);
      } finally { clipBtn.textContent = '🎬 Save last 30 s'; }
    });
    clipBtn = bar.lastElementChild;
  }
  // Computer games (Big Screen's CPC/MSX/Apple II…, PC games) ask for keys.
  if ((owner || player) && (sys === 'bigscreen' || sys === 'pc')) {
    const keys = mountKeyStrip(document, window);
    button('⌨ Keyboard', async () => {
      const on = keys.toggle();
      kbBtn.textContent = on ? '⌨ Hide keys' : '⌨ Keyboard';
    });
    const kbBtn = bar.lastElementChild;
  }
  let touch = false;
  if (owner || player) button('Touch controls', async () => {
    touch = !touch;
    window.postMessage({type: 'TOUCH_GAMEPAD_SETUP', payload: {targetDivId: 'touch-gamepad-host', initialProfileName: sys === 'bigscreen' ? 'sixteenBit' : 'modern', visible: touch}}, location.origin);
    window.postMessage({type: 'TOUCH_GAMEPAD_VISIBILITY', payload: {targetDivId: 'touch-gamepad-host', visible: touch}}, location.origin);
    arrangeBtn.hidden = !touch;
    setTimeout(() => { arranger.watch(); arranger.apply(); }, 300);
  });
  // RV-23: move, size or hide the touch controls (per console, per orientation).
  const arranger = mountTouchArrange({sys});
  let arrangeBtn = null;
  if (owner || player) {
    button('Arrange touch', async () => arranger.edit());
    arrangeBtn = bar.lastElementChild;
    arrangeBtn.hidden = true;
  }
  // Inside the app's stream frame, ask the RetroVerse page to close it
  // rather than loading the site again inside the frame.
  const leaveTo = () => {
    if (window.top !== window) { window.parent.postMessage({type: 'rv-stream-close'}, origin); return; }
    location.href = `${origin}${returnPath}`;
  };
  button(owner ? 'Exit' : 'Leave stream', async () => {
    if (!owner) { leaveTo(); return; }
    await request('stop');
    for (let i = 0; i < 15; i++) {
      const response = await fetch(`${origin}/stream/job?id=${encodeURIComponent(job)}`, {cache: 'no-store'});
      const state = await response.json();
      if (state.stopped) { leaveTo(); return; }
      if (!response.ok || (state.phase === 'failed' && !state.stopping)) throw new Error(state.message || 'Exit was not confirmed. Try again.');
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    throw new Error('Exit was not confirmed. Try again.');
  });
  document.body.append(bar);
  mountStreamControls({bar, origin, ...context, owner, player});
  // Console streams follow the viewer's window by default, so a phone
  // (2238x1080) made the emulators draw and copy 2.6x the pixels of 720p:
  // Dolphin fell to ~38 fps there and runs 60 at 720p. Pin consoles to 720
  // lines but the screen's own shape (2238x1080 -> 1496x720), and let the
  // browser scale it up, so the picture fills the whole screen. The
  // emulators are set to stretch to their window (owner's choice,
  // 2026-12-18). Big Screen and PC are fixed at 1280x720 by their container.
  if (sys !== 'bigscreen' && sys !== 'pc' && (owner || player)) {
    const size = () => {
      const w = Math.max(innerWidth, innerHeight), h = Math.min(innerWidth, innerHeight);
      const aspect = h > 0 ? w / h : 16 / 9;
      return {width: Math.min(1920, Math.max(960, Math.round(720 * aspect / 8) * 8)), height: 720};
    };
    let last = '';
    const pin = (force) => {
      const {width, height} = size();
      if (!force && last === `${width}x${height}`) return;
      last = `${width}x${height}`;
      window.postMessage({type: 'setScaleLocally', value: true}, location.origin);
      window.postMessage({type: 'setManualResolution', width, height}, location.origin);
    };
    pin(true);
    let pinnedLive = false;
    window.addEventListener('message', e => {
      if (pinnedLive || e.origin !== location.origin || e.source !== window) return;
      if ((e.data?.type === 'pipelineStatusUpdate' && e.data.video === true) || e.data?.type === 'serverSettings') { pinnedLive = true; setTimeout(() => pin(true), 500); }
    });
    // Rotation or a resized window: follow the new shape.
    let resizeTimer = 0;
    window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => pin(false), 700); });
  }
  window.removeEventListener('message', capture);
  if (token) {
    const roleAtLoad = `${owner}:${player}`;
    let roleCheckBusy = false;
    const roleTimer = setInterval(async () => {
      if (roleCheckBusy) return;
      roleCheckBusy = true;
      try {
        const response = await fetch(`${origin}/stream/access?id=${encodeURIComponent(job)}`, {headers: {authorization: `Bearer ${token}`}, signal: AbortSignal.timeout(4000)});
        if (!response.ok) return;
        const access = await response.json();
        const current = `${access.owner === true}:${(access.role === 'controller' || access.slot != null) && access.owner !== true}`;
        if (current !== roleAtLoad) location.reload();
      } catch { /* keep the current session while the host is temporarily unreachable */ }
      finally { roleCheckBusy = false; }
    }, 2500);
    window.addEventListener('pagehide', () => clearInterval(roleTimer), {once: true});
  }
  for (const data of early.values()) window.postMessage(data, location.origin);
  // The bundled pad clusters handle fingers. Adapt mouse/pen pointers to
  // that same public event path, so desktop clicks and styluses also work.
  // Real touch events keep their existing multitouch behavior.
  const activePointers = new Map();
  for (const [pointer, touchType] of Object.entries({pointerdown: 'touchstart', pointermove: 'touchmove', pointerup: 'touchend', pointercancel: 'touchcancel'})) {
    document.addEventListener(pointer, e => {
      if (e.pointerType === 'touch') return;
      const cluster = activePointers.get(e.pointerId) || e.target.closest?.('.touch-gamepad-cluster, .touch-joystick-base');
      if (!cluster || (pointer === 'pointermove' && !activePointers.has(e.pointerId))) return;
      if (pointer === 'pointerdown') { activePointers.set(e.pointerId, cluster); cluster.setPointerCapture(e.pointerId); }
      const touch = {identifier: e.pointerId, clientX: e.clientX, clientY: e.clientY};
      const released = pointer === 'pointerup' || pointer === 'pointercancel';
      const event = new Event(touchType, {bubbles: true, cancelable: true});
      Object.defineProperties(event, {touches: {value: released ? [] : [touch]}, changedTouches: {value: [touch]}});
      cluster.dispatchEvent(event);
      if (released) activePointers.delete(e.pointerId);
      e.preventDefault(); e.stopPropagation();
    }, {capture: true, passive: false});
  }
})();
