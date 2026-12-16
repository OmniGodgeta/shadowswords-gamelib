// Shared controls for streams opened through a RetroVerse launch ID.
(async () => {
  const early = new Map();
  const capture = e => {
    if (e.origin === location.origin && e.source === window && ['serverSettings', 'pipelineStatusUpdate'].includes(e.data?.type)) early.set(e.data.type, e.data);
  };
  window.addEventListener('message', capture);
  const {mountStreamControls, streamContext} = await import('./stream-controls.mjs?v=__RV_CONTROLS_VERSION__');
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
  let touch = false;
  if (owner || player) button('Touch controls', async () => {
    touch = !touch;
    window.postMessage({type: 'TOUCH_GAMEPAD_SETUP', payload: {targetDivId: 'touch-gamepad-host', initialProfileName: sys === 'bigscreen' ? 'sixteenBit' : 'modern', visible: touch}}, location.origin);
    window.postMessage({type: 'TOUCH_GAMEPAD_VISIBILITY', payload: {targetDivId: 'touch-gamepad-host', visible: touch}}, location.origin);
  });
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
