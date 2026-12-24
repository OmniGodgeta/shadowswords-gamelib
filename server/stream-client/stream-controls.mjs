// Use the same same-origin settings messages as Selkies' own dashboard.
// Resolution is intentionally unchanged: ES-DE needs a stable GL surface.
export const PRESETS = Object.freeze({
  // 2026-12-23: stays at 60 fps (the owner wants 60 wherever possible);
  // auto-step used to drop shaky links to 30 fps, which felt like neither.
  lighter: { name: 'Lower bandwidth', fps: 60, kbps: 4000, description: '60 fps · 4 Mbps video target. Less data, softer picture in fast scenes.' },
  balanced: { name: 'Balanced', fps: 60, kbps: 8000, description: '60 fps · 8 Mbps video target. A starting point for home Wi-Fi.' },
  sharper: { name: 'Sharper picture', fps: 60, kbps: 16000, description: '60 fps · 16 Mbps video target. More detail, more data.' },
});
export const SYSTEMS = new Set(['bigscreen', 'pc', 'ps2', 'gc', 'wii', 'xbox', 'wiiu', 'n3ds', 'switch', 'dreamcast', 'naomi', 'naomi2', 'naomigd', 'atomiswave', 'xbox360', 'ps3']);
export function streamContext(href) {
  const url = new URL(href);
  const job = url.searchParams.get('rvjob');
  const sys = url.searchParams.get('rvsys') || 'bigscreen'; // previous Big Screen links
  if (!job || !SYSTEMS.has(sys)) return null;
  const fragment = url.hash;
  const fragmentData = new URLSearchParams(fragment.slice(1));
  const token = fragmentData.get('token') || '';
  const role = fragmentData.get('rvrole') || '';
  const owner = token ? role === 'owner' : !fragment;
  const player = token ? (role === 'controller' || role === 'player') && !owner : /^#player[234]$/.test(fragment);
  return {job, sys, fragment, token, role, owner, player, returnPath: `/#/stream/${sys}`};
}

export function presetSettings(id, limits) {
  const preset = PRESETS[id];
  if (!preset) throw new Error('Choose a stream preset.');
  if (!limits?.framerate || !limits?.video_bitrate || !limits?.rate_control_mode) throw new Error('Waiting for stream settings. Reconnect if they do not arrive.');
  for (const [name, value] of [['framerate', preset.fps], ['video_bitrate', preset.kbps]]) {
    const limit = limits[name];
    if (!Number.isFinite(limit.min) || !Number.isFinite(limit.max) || value < limit.min || value > limit.max) throw new Error('This preset is outside the host’s allowed settings. Choose another preset.');
  }
  const rate = limits.rate_control_mode;
  if ((rate.locked && rate.value !== 'cbr') || (rate.allowed && !rate.allowed.includes('cbr')) || limits.enable_rate_control?.value === false) throw new Error('The host has locked video quality. Use its current stream settings.');
  return { rate_control_mode: 'cbr', framerate: preset.fps, video_bitrate: preset.kbps };
}

export async function reconnectTarget(fetcher, origin, job, fragment = '', token = '') {
  let response;
  try { response = await fetcher(`${origin}/stream/job?id=${encodeURIComponent(job)}`, {cache: 'no-store', signal: AbortSignal.timeout(6000)}); }
  catch { throw new Error('Unable to reach the home server. Check your connection and try again.'); }
  if (response.status >= 500) throw new Error('The home server is unavailable. Try reconnecting again shortly.');
  let state;
  try { state = await response.json(); }
  catch { throw new Error('The session status could not be read. Try reconnecting again shortly.'); }
  if (!response.ok || state.id !== job || state.phase !== 'running' || state.stopped) throw new Error('This session has ended or was replaced. Return to the console page to start again.');
  if (token) {
    let response;
    try { response = await fetcher(`${origin}/stream/reconnect`, {method: 'POST', headers: {'content-type': 'application/json', authorization: `Bearer ${token}`}, body: JSON.stringify({job}), signal: AbortSignal.timeout(6000)}); }
    catch { throw new Error('Unable to refresh secure stream access. Check your connection and try again.'); }
    let data;
    try { data = await response.json(); } catch { throw new Error('Secure reconnect response could not be read.'); }
    if (!response.ok || typeof data.url !== 'string' || !data.url.startsWith(`${origin}/stream/open?t=`)) throw new Error(data.error || 'Secure stream access expired. Return to the console and join again.');
    return data.url;
  }
  if (fragment && !/^#(?:shared|player[234])$/.test(fragment)) throw new Error('Return to the console page to reopen this stream view.');
  return `${origin}/stream/open?job=${encodeURIComponent(job)}${fragment}`;
}

const padPressed = (button) => typeof button?.value === 'number' ? button.value > 0.65 : !!button?.pressed;

export function streamPadStep(pad, held = {}, now = 0, rate = 220) {
  if (!pad) return {held, command: null};
  const buttons = pad.buttons || [];
  const axes = pad.axes || [];
  const active = {
    close: padPressed(buttons[1]),
    activate: padPressed(buttons[0]),
    up: padPressed(buttons[12]) || axes[1] < -0.6,
    down: padPressed(buttons[13]) || axes[1] > 0.6,
    left: padPressed(buttons[14]) || axes[0] < -0.6,
    right: padPressed(buttons[15]) || axes[0] > 0.6,
  };
  const blocked = new Set();
  if (active.up && active.down) { blocked.add('up'); blocked.add('down'); }
  if (active.left && active.right) { blocked.add('left'); blocked.add('right'); }
  const next = {};
  let command = null;
  for (const id of ['close', 'activate', 'up', 'down', 'left', 'right']) {
    if (!active[id] || blocked.has(id)) { next[id] = 0; continue; }
    if (!held[id] || now - held[id] > rate) { next[id] = now; command ??= id; }
    else next[id] = held[id];
  }
  return {held: next, command};
}

export function nextStreamControl(nodes, current, direction) {
  const list = nodes.filter((node) => node && !node.disabled && node.hidden !== true);
  if (!list.length) return null;
  const delta = direction === 'up' || direction === 'left' ? -1 : 1;
  const index = list.indexOf(current);
  const start = index < 0 ? (delta > 0 ? -1 : 0) : index;
  return list[(start + delta + list.length) % list.length];
}

export function applyStreamPad(command, {nodes, active}) {
  if (command === 'close') return {action: 'close'};
  if (command === 'activate') return {action: 'click', target: nodes.includes(active) && !active.disabled ? active : null};
  if ((command === 'up' || command === 'down') && active?.tagName === 'SELECT' && !active.disabled) {
    const index = active.selectedIndex + (command === 'down' ? 1 : -1);
    if (index < 0 || index >= active.options.length) return {action: 'stay', target: active};
    return {action: 'select', target: active, index};
  }
  return {action: 'focus', target: nextStreamControl(nodes, active, command)};
}

// RV-26: grab the picture being shown (the largest visible <video> or
// <canvas>) as a JPEG blob. A WebGL canvas without a preserved buffer reads
// back black; that is checked, so the caller can say it didn't work.
export function streamFrameSource(doc = document) {
  const shown = [...doc.querySelectorAll('video, canvas')].filter((n) => {
    if (n.closest?.('#rv-touch-arrange, #universal-touch-gamepad-controls-overlay, #retroverse-stream-hud')) return false;
    const w = n.tagName === 'VIDEO' ? n.videoWidth : n.width, h = n.tagName === 'VIDEO' ? n.videoHeight : n.height;
    const r = n.getBoundingClientRect?.() || {width: 0, height: 0};
    return w >= 64 && h >= 64 && r.width > 0 && r.height > 0;
  });
  const area = (n) => (n.tagName === 'VIDEO' ? n.videoWidth * n.videoHeight : n.width * n.height);
  return shown.sort((a, b) => area(b) - area(a))[0] || null;
}
export function looksBlank(data) {
  // data: RGBA bytes of a small sample. Blank = every pixel the same colour.
  for (let i = 4; i < data.length; i += 4) {
    if (Math.abs(data[i] - data[0]) > 6 || Math.abs(data[i + 1] - data[1]) > 6 || Math.abs(data[i + 2] - data[2]) > 6) return false;
  }
  return true;
}
export async function captureStreamFrame(doc = document) {
  const src = streamFrameSource(doc);
  if (!src) throw new Error('No picture to capture yet.');
  const w = src.tagName === 'VIDEO' ? src.videoWidth : src.width, h = src.tagName === 'VIDEO' ? src.videoHeight : src.height;
  const c = doc.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0, w, h);
  const probe = doc.createElement('canvas'); probe.width = 16; probe.height = 16;
  const pg = probe.getContext('2d', {willReadFrequently: true}); pg.drawImage(c, 0, 0, 16, 16);
  if (looksBlank(pg.getImageData(0, 0, 16, 16).data)) throw new Error('The picture came out blank. Try again in a moment.');
  return await new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not save the picture.'))), 'image/jpeg', 0.9));
}

export function mountStreamControls({bar, job, origin, sys = 'bigscreen', fragment = '', token = '', owner = true}) {
  const make = (tag, text) => { const node = document.createElement(tag); if (text) node.textContent = text; return node; };
  const trigger = make('button', 'Stream');
  trigger.type = 'button';
  trigger.id = 'retroverse-stream-controls-trigger';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'retroverse-stream-controls-dialog');
  trigger.style.cssText = 'min-height:44px;padding:8px 12px;color:#fff6df;background:#32271d;border:1px solid #b88746;border-radius:8px;font:inherit';
  // Keep Exit as the last, predictable toolbar action.
  bar.insertBefore(trigger, bar.lastElementChild);
  const dialog = make('dialog');
  dialog.id = 'retroverse-stream-controls-dialog';
  dialog.className = 'allow-native-input';
  dialog.ariaLabel = 'Stream controls';
  dialog.setAttribute('aria-describedby', 'retroverse-stream-controls-description');
  dialog.style.cssText = 'color:#fff6df;background:#181511;border:1px solid #b88746;border-radius:12px;padding:20px;width:min(360px,calc(100vw - 24px));max-height:80dvh;overflow:auto;box-sizing:border-box;font:15px system-ui';
  const heading = make('h2', 'Stream controls'); heading.style.marginTop = '0';
  const session = make('p', 'Checking this session…'); session.setAttribute('role', 'status');
  const metrics = make('p'); metrics.hidden = true;
  const label = make('label', 'Picture preset');
  const select = make('select'); select.ariaLabel = 'Picture preset';
  select.style.cssText = 'display:block;width:100%;min-height:44px;margin:8px 0;padding:8px;font:inherit;background:#32271d;color:#fff6df;border:1px solid #b88746;border-radius:6px';
  const custom = make('option', 'Choose a preset'); custom.value = ''; select.append(custom);
  for (const [id, preset] of Object.entries(PRESETS)) { const option = make('option', preset.name); option.value = id; select.append(option); }
  label.append(select);
  const description = make('p', owner ? 'Your current settings stay in use until you apply a preset.' : 'The host controls picture quality. You can reconnect without taking over.');
  description.id = 'retroverse-stream-controls-description';
  const result = make('p'); result.setAttribute('role', 'status');
  const apply = make('button', 'Apply preset'); apply.type = 'button'; apply.disabled = true;
  const reconnect = make('button', 'Reconnect to this session'); reconnect.type = 'button';
  const back = make('a', sys === 'bigscreen' ? 'Return to Big Screen' : 'Return to console'); back.href = `${origin}/#/stream/${sys}`;
  const close = make('button', 'Done'); close.type = 'button';
  for (const button of [apply, reconnect, close]) button.style.cssText = 'display:block;min-height:44px;width:100%;margin:8px 0;padding:8px;font:inherit;color:#fff6df;background:#32271d;border:1px solid #b88746;border-radius:6px';
  back.style.cssText = 'display:inline-block;padding:12px 0;color:#e5bd78';
  // RV-22: stats on screen, and Auto (host only). Both remembered in this browser.
  const toggle = (text, key) => {
    const box = make('input'); box.type = 'checkbox';
    try { box.checked = localStorage.getItem(key) === '1'; } catch { /* */ }
    const row = make('div'), lab = make('label');
    lab.style.cssText = 'display:flex;gap:10px;align-items:center;min-height:44px';
    box.style.cssText = 'width:22px;height:22px;accent-color:#b88746';
    lab.append(box, make('span', text)); row.append(lab);
    box.onchange = () => { try { localStorage.setItem(key, box.checked ? '1' : '0'); } catch { /* */ } refreshStats(); };
    return {row, box};
  };
  const hudToggle = toggle('Show stats on screen', 'rv:streamHud');
  const autoToggle = toggle('Adjust picture automatically', 'rv:streamAuto');
  autoToggle.box.disabled = !owner;
  if (!owner) autoToggle.row.hidden = true;
  const hud = make('div');
  hud.id = 'retroverse-stream-hud';
  hud.setAttribute('aria-live', 'off');
  hud.style.cssText = 'position:fixed;z-index:2147483645;left:max(8px,env(safe-area-inset-left));top:max(8px,env(safe-area-inset-top));padding:4px 8px;border-radius:6px;background:rgba(24,21,17,.78);color:#fff6df;font:12px/1.4 system-ui;pointer-events:none;white-space:pre';
  hud.hidden = true;
  dialog.append(heading, session, metrics, hudToggle.row, autoToggle.row, label, description, apply, result,
    make('p', 'These presets change the stream, not game speed. Your current picture size stays unchanged. Actual data use varies.'),
    reconnect, back, close);
  const focusStyle = make('style');
  focusStyle.textContent = '#retroverse-stream-controls-trigger:focus-visible,#retroverse-stream-controls-dialog :focus-visible{outline:3px solid #f0c36d;outline-offset:3px}#retroverse-stream-controls-dialog :disabled{opacity:.65}';
  document.head.append(focusStyle);
  document.body.append(dialog);
  document.body.append(hud);
  for (const root of [dialog, trigger]) for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'keydown', 'keyup']) root.addEventListener(type, e => e.stopPropagation());
  let limits = null, videoActive = false, receivedStats = 0;
  let requested = '', saved = '';
  try { saved = localStorage.getItem('retroverse-picture-preset') || ''; } catch { /* private browsing */ }
  if (owner && PRESETS[saved]) { select.value = saved; description.textContent = `Last selected: ${PRESETS[saved].description} Apply to use it now.`; }
  select.disabled = !owner;
  const updateApply = () => { apply.disabled = !owner || !select.value || !limits || !videoActive; };
  select.onchange = () => { description.textContent = PRESETS[select.value]?.description || 'Choose a preset.'; result.textContent = ''; updateApply(); };
  apply.onclick = () => {
    try {
      if (!owner) throw new Error('Only the host can change picture quality.');
      const settings = presetSettings(select.value, limits);
      if (!videoActive) throw new Error('The picture is paused or disconnected. Reconnect before changing the preset.');
      window.postMessage({type: 'settings', settings}, location.origin);
      requested = select.value; current = ''; autoState = null;
      try { localStorage.setItem('retroverse-picture-preset', requested); } catch { /* optional preference */ }
      result.textContent = `Requested ${PRESETS[requested].name.toLowerCase()}. Allow a moment for the picture to settle.`;
    } catch (error) { result.textContent = error.message; }
  };
  let checking = false;
  const check = async () => {
    if (!dialog.open || checking) return;
    checking = true;
    try {
      await reconnectTarget(fetch, origin, job, fragment, token);
      reconnect.disabled = false;
      session.textContent = navigator.onLine === false ? 'You are offline. Reconnect when your connection returns.' : videoActive ? 'Your session is running.' : 'Your session is running. If the picture is paused or disconnected, choose Reconnect.';
    } catch (error) { session.textContent = error.message; reconnect.disabled = true; }
    finally { checking = false; }
  };
  reconnect.onclick = async () => {
    reconnect.disabled = true; session.textContent = 'Checking the current session before reconnecting…';
    try { location.replace(await reconnectTarget(fetch, origin, job, fragment, token)); }
    catch (error) { session.textContent = error.message; reconnect.disabled = false; }
  };
  close.onclick = () => dialog.close();
  let padHeld = {}, padFrame = 0;
  const stopPad = () => { if (padFrame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(padFrame); padFrame = 0; padHeld = {}; };
  const pollPad = (now) => {
    if (!dialog.isConnected || !dialog.open) { stopPad(); return; }
    padFrame = requestAnimationFrame(pollPad);
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    const pad = [...pads].find(Boolean);
    const step = streamPadStep(pad, padHeld, now || 0);
    padHeld = step.held;
    if (!step.command) return;
    const nodes = [...dialog.querySelectorAll('select, button, a')];
    const result = applyStreamPad(step.command, {nodes, active: document.activeElement});
    if (result.action === 'close') { dialog.close(); return; }
    if (result.action === 'click') result.target?.click();
    if (result.action === 'select') { result.target.selectedIndex = result.index; result.target.onchange?.(); }
    if (result.action === 'focus') result.target?.focus();
  };
  const startPad = () => { if (!padFrame && typeof requestAnimationFrame === 'function') padFrame = requestAnimationFrame(pollPad); };
  trigger.onclick = () => {
    dialog.showModal();
    (owner ? select : reconnect).focus();
    startPad();
    check(); window.postMessage({type: 'getStats'}, location.origin);
  };
  dialog.addEventListener('close', () => { stopPad(); trigger.focus(); });
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== window || !e.data) return;
    if (e.data.type === 'serverSettings') { limits = e.data.payload; updateApply(); }
    if (e.data.type === 'pipelineStatusUpdate' && typeof e.data.video === 'boolean') { videoActive = e.data.video; updateApply(); if (dialog.open) check(); }
    if (e.data.type === 'stats' && e.data.data) {
      const data = e.data.data;
      if (typeof data.isVideoPipelineActive === 'boolean') videoActive = data.isVideoPipelineActive;
      const parts = [];
      if (videoActive && Number.isFinite(data.clientFps) && data.clientFps > 0) parts.push(`${Math.round(data.clientFps)} stream fps`);
      const latency = data.network?.latency_ms;
      if (videoActive && Number.isFinite(latency) && latency > 0) parts.push(`${Math.round(latency)} ms round trip`);
      metrics.textContent = parts.join(' · '); metrics.hidden = !parts.length;
      receivedStats = Date.now(); updateApply();
      onStats(data);
    }
  });
  let autoState = null, current = '', samples = [], lastSend = Date.now(), statsTimer = 0;
  const causeText = {ok: 'OK', network: 'Network is slow', host: 'The PC is at its limit', emulator: 'The game itself runs slow'};
  const presetNow = () => current || requested || (PRESETS[saved] ? saved : 'balanced');
  const sendSamples = (keepalive = false) => {
    if (!samples.length || !job) return;
    const batch = samples.splice(0, 20); lastSend = Date.now();
    fetch(`${origin}/stream/stats`, {method: 'POST', keepalive, headers: {'content-type': 'application/json', ...(token ? {authorization: `Bearer ${token}`} : {})},
      body: JSON.stringify({sys, job, samples: batch})}).catch(() => {});
  };
  // The server measures what Selkies can't: the game's own frame rate and the
  // PC's CPU/GPU load (GET /stream/hoststats, every ~10 s while stats are on).
  let hostStats = null, hostAt = 0;
  const pollHost = () => {
    if (!job || Date.now() - hostAt < 9500) return;
    hostAt = Date.now();
    fetch(`${origin}/stream/hoststats?sys=${encodeURIComponent(sys)}&job=${encodeURIComponent(job)}`,
      {headers: token ? {authorization: `Bearer ${token}`} : {}})
      .then(r => (r.ok ? r.json() : null)).then(v => { if (v) hostStats = {...v, t: Date.now()}; }).catch(() => {});
  };
  function onStats(data) {
    if (!hudToggle.box.checked && !autoToggle.box.checked) return;
    pollHost();
    const x = withHost(statsSample(data), hostStats && Date.now() - hostStats.t < 30000 ? hostStats : null);
    const preset = presetNow();
    const cause = videoActive ? streamCause(x, PRESETS[preset]?.fps || 60) : 'ok';
    let autoStep = false;
    if (owner && autoToggle.box.checked && videoActive && limits) {
      const d = autoDecision(autoState, cause, preset, Date.now());
      autoState = d.state;
      if (d.step) {
        try { window.postMessage({type: 'settings', settings: presetSettings(d.step, limits)}, location.origin); current = d.step; autoStep = true; } catch { /* limits refused it */ }
      }
    }
    if (hudToggle.box.checked) {
      const f = (v, u) => (v == null ? '–' : `${Math.round(v)}${u}`);
      hud.textContent = `${f(x.fps, ' fps')} · game ${f(x.gameFps, ' fps')} · ${f(x.rtt, ' ms')} · PC ${f(x.cpu, '%')} CPU ${f(x.gpu, '%')} GPU\n${PRESETS[presetNow()]?.name || presetNow()}${autoToggle.box.checked ? ' (auto)' : ''} · ${causeText[cause]}`;
      hud.hidden = false;
    }
    samples.push({fps: x.fps, gameFps: x.gameFps, rtt: x.rtt, cpu: x.cpu, gpu: x.gpu, cause, preset: presetNow(), autoStep});
    if (Date.now() - lastSend > 15000 || samples.length >= 20) sendSamples();
  }
  function refreshStats() {
    const on = hudToggle.box.checked || autoToggle.box.checked;
    if (!hudToggle.box.checked) hud.hidden = true;
    if (on && !statsTimer) statsTimer = setInterval(() => window.postMessage({type: 'getStats'}, location.origin), 2000);
    if (!on && statsTimer) { clearInterval(statsTimer); statsTimer = 0; sendSamples(); }
  }
  window.addEventListener?.('pagehide', () => sendSamples(true));
  refreshStats();
  const timer = setInterval(() => {
    if (!bar.isConnected) { clearInterval(timer); clearInterval(statsTimer); hud.remove(); dialog.remove(); focusStyle.remove(); return; }
    if (Date.now() - receivedStats > 6000) metrics.hidden = true;
    if (dialog.open) { window.postMessage({type: 'getStats'}, location.origin); check(); }
  }, 2500);
}

// RV-22: what a stats sample says, and the Auto preset. Selkies streams over
// a WebSocket here, so there is no packet loss to read; round trip, stream
// fps and the host's CPU/GPU load are what it reports.
export const PRESET_ORDER = ['lighter', 'balanced', 'sharper'];
export function statsSample(data = {}) {
  const n = (v) => (Number.isFinite(+v) ? +v : null);
  const net = data.network || {};
  // Selkies: cpu.serverCPUUsage / gpu.gpuLoad, all zero (with zero memory
  // totals) when the host does not report them.
  const cpu = n(data.cpu?.serverCPUUsage), gpu = n(data.gpu?.gpuLoad);
  return { fps: n(data.clientFps), rtt: n(net.latency_ms ?? net.latencyMs),
    cpu: cpu || data.cpu?.serverMemoryTotal ? cpu : null, gpu: gpu || data.gpu?.gpuMemoryTotal ? gpu : null,
    underruns: n(data.audioUnderrunSamples) };
}
// Server-measured values fill what Selkies reports as zero.
export function withHost(x, h) {
  if (!h) return {...x, gameFps: null};
  return {...x, cpu: x.cpu ?? (Number.isFinite(h.cpu) ? h.cpu : null), gpu: x.gpu ?? (Number.isFinite(h.gpu) ? h.gpu : null),
    gameFps: Number.isFinite(h.gameFps) ? h.gameFps : null};
}
// network: slow round trip; host: the PC is at its limit; emulator: frames are
// short but neither of those (the game itself runs slow); ok otherwise.
// gameFps (frames that changed on the PC's screen in one second) only settles
// a short stream: the game at full speed means the frames are lost on the way.
// A still screen also counts few frames, so a low gameFps alone means nothing.
export function streamCause(x, targetFps = 60) {
  if (x.rtt != null && x.rtt > 120) return 'network';
  const short = x.fps != null && x.fps > 0 && x.fps < targetFps * 0.85;
  if (short && x.gameFps != null && x.gameFps >= targetFps * 0.85) return 'network';
  if (short && ((x.cpu != null && x.cpu >= 90) || (x.gpu != null && x.gpu >= 95))) return 'host';
  if (short && x.rtt != null && x.rtt > 70) return 'network';
  if (short) return 'emulator';
  return 'ok';
}
// Auto: step down after 8 s of network trouble, up after 45 s of calm, never
// within 20 s of the last change. Emulator/host slowness never lowers the picture.
export function autoDecision(state, cause, preset, now) {
  const i = PRESET_ORDER.indexOf(preset);
  if (i < 0) return { state, step: null };
  const st = { bad: state?.bad || 0, good: state?.good || 0, last: state?.last || 0 };
  if (cause === 'network') { st.bad = st.bad || now; st.good = 0; }
  else if (cause === 'ok') { st.good = st.good || now; st.bad = 0; }
  else { st.bad = 0; st.good = 0; }
  if (now - st.last < 20000) return { state: st, step: null };
  if (st.bad && now - st.bad >= 8000 && i > 0) return { state: { bad: 0, good: 0, last: now }, step: PRESET_ORDER[i - 1] };
  if (st.good && now - st.good >= 45000 && i < PRESET_ORDER.length - 1) return { state: { bad: 0, good: 0, last: now }, step: PRESET_ORDER[i + 1] };
  return { state: st, step: null };
}

// RV-23: arrange the stream touch pad. Selkies' pad hit-tests each button
// with its live on-screen box, but a button only hears touches that land in
// its cluster, so the movable pieces are whole clusters (with their buttons),
// sticks, triggers and loose buttons. Saved per console and orientation in
// this browser.
export const TOUCH_ARRANGE_KEY = 'rv:touchArrange';
export function touchArrangeKey(sys, landscape) { return `${sys}:${landscape ? 'L' : 'P'}`; }
export function arrangeStyle(o = {}) {
  const x = Math.round(o.x || 0), y = Math.round(o.y || 0), s = o.s && o.s !== 1 ? o.s : 1;
  return {translate: x || y ? `${x}px ${y}px` : '', scale: s !== 1 ? String(s) : '', hidden: !!o.h};
}
// Selkies mounts the controls in its own full-screen overlay, not in the
// host div named in TOUCH_GAMEPAD_SETUP.
export function mountTouchArrange({sys, host = () => document.getElementById('universal-touch-gamepad-controls-overlay'), storage = localStorage, win = window}) {
  const landscape = () => win.innerWidth >= win.innerHeight;
  const load = () => { try { return JSON.parse(storage.getItem(TOUCH_ARRANGE_KEY) || '{}') || {}; } catch { return {}; } };
  const saved = () => load()[touchArrangeKey(sys, landscape())] || {};
  const save = (v) => { const all = load(); const k = touchArrangeKey(sys, landscape()); if (Object.keys(v).length) all[k] = v; else delete all[k]; storage.setItem(TOUCH_ARRANGE_KEY, JSON.stringify(all)); };
  const clear = (n) => { n.style.translate = ''; n.style.scale = ''; n.style.visibility = ''; n.style.opacity = ''; n.style.transformOrigin = ''; };
  function pieces() {
    const h = host(); if (!h) return [];
    const all = [...h.querySelectorAll('.touch-gamepad-control, .touch-gamepad-cluster')];
    all.forEach(clear);
    const box = (n) => n.getBoundingClientRect();
    const out = [], taken = new Set();
    let j = 0, t = 0;
    for (const c of h.querySelectorAll('.touch-gamepad-cluster')) {
      const r = box(c);
      const members = [...h.querySelectorAll('.touch-button')].filter((b) => { const q = box(b), cx = q.left + q.width / 2, cy = q.top + q.height / 2; return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom; });
      members.forEach((m) => taken.add(m));
      out.push({key: 'c:' + c.id.replace(/^cluster-/, ''), node: c, members, rect: r, label: members.map((m) => m.textContent.trim()).filter(Boolean).join(' ') || 'D-pad'});
    }
    for (const n of h.querySelectorAll('.touch-joystick-base')) out.push({key: 'j:' + j, node: n, members: [], rect: box(n), label: j++ ? 'Right stick' : 'Left stick'});
    for (const n of h.querySelectorAll('.touch-analog-trigger')) out.push({key: 't:' + t++, node: n, members: [], rect: box(n), label: n.textContent.trim() || 'Trigger'});
    for (const n of h.querySelectorAll('.touch-button')) if (!taken.has(n)) out.push({key: 'b:' + (n.textContent.trim() || out.length), node: n, members: [], rect: box(n), label: n.textContent.trim() || 'Button'});
    return out;
  }
  function apply(v = saved(), editing = false, list = pieces()) {
    for (const p of list) {
      const st = arrangeStyle(v[p.key]);
      const cx = p.rect.left + p.rect.width / 2, cy = p.rect.top + p.rect.height / 2;
      for (const n of [p.node, ...p.members]) {
        const r = n === p.node ? p.rect : n.getBoundingClientRect();
        n.style.transformOrigin = `${cx - r.left}px ${cy - r.top}px`;
        n.style.translate = st.translate; n.style.scale = st.scale;
        n.style.visibility = st.hidden && !editing ? 'hidden' : '';
        n.style.opacity = st.hidden && editing ? '0.3' : '';
      }
    }
    return list;
  }
  // Re-place after Selkies rebuilds the pad (profile pick, rotation).
  let queued = 0, editing = false;
  const observer = new MutationObserver(() => { if (editing || queued) return; queued = setTimeout(() => { queued = 0; apply(); }, 50); });
  const watch = () => { const h = host(); if (h) observer.observe(h, {childList: true}); return !!h; };
  watch();
  win.addEventListener('resize', () => { if (!editing) setTimeout(() => apply(), 150); });

  function edit() {
    if (editing) return;
    editing = true;
    const v = JSON.parse(JSON.stringify(saved()));
    let list = apply(v, true), sel = null;
    const layer = document.createElement('div');
    layer.id = 'rv-touch-arrange';
    layer.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.25);touch-action:none;font:14px system-ui';
    for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'keydown', 'keyup', 'wheel']) layer.addEventListener(ev, (e) => e.stopPropagation());
    const bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;top:max(6px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 16px);padding:6px 8px;border-radius:12px;background:rgba(20,16,12,.94);border:1px solid #b88746;color:#fff6df';
    const name = document.createElement('span');
    name.style.cssText = 'font-weight:700;padding:0 6px;max-width:46vw';
    const mk = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.style.cssText = 'min-height:40px;padding:4px 12px;color:#fff6df;background:#32271d;border:1px solid #b88746;border-radius:8px;font:inherit'; b.onclick = fn; return b; };
    const cur = () => sel && (v[sel.key] ||= {});
    const smaller = mk('−', () => { if (!sel) return; const o = cur(); o.s = Math.max(0.5, +((o.s || 1) - 0.1).toFixed(2)); draw(); });
    const bigger = mk('+', () => { if (!sel) return; const o = cur(); o.s = Math.min(2.5, +((o.s || 1) + 0.1).toFixed(2)); draw(); });
    const hide = mk('Hide', () => { if (!sel) return; const o = cur(); o.h = !o.h; draw(); });
    const reset = mk('Reset all', () => { for (const k of Object.keys(v)) delete v[k]; sel = null; draw(); });
    const close = () => { layer.remove(); editing = false; apply(); };
    const cancel = mk('Cancel', close);
    const done = mk('Save', () => { save(v); close(); });
    done.style.background = '#b88746'; done.style.color = '#181511';
    bar.append(name, smaller, bigger, hide, reset, cancel, done);
    const handles = document.createElement('div');
    layer.append(handles, bar);
    function draw() {
      apply(v, true, list);
      handles.replaceChildren();
      for (const p of list) {
        const r = p.node.getBoundingClientRect();
        const o = v[p.key] || {};
        const hd = document.createElement('div');
        hd.className = 'rv-ta-h';
        hd.dataset.key = p.key;
        hd.textContent = p.label;
        hd.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;box-sizing:border-box;border:2px ${sel?.key === p.key ? 'solid #ffc861' : 'dashed rgba(255,214,140,.8)'};background:${sel?.key === p.key ? 'rgba(255,200,97,.18)' : 'rgba(255,255,255,.04)'};border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff6df;font-weight:700;font-size:12px;text-shadow:0 1px 2px #000;touch-action:none;overflow:hidden;${o.h ? 'text-decoration:line-through;opacity:.6;' : ''}`;
        hd.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          sel = p; const oo = cur();
          const sx = e.clientX, sy = e.clientY, ox = oo.x || 0, oy = oo.y || 0;
          let moved = false;
          hd.setPointerCapture?.(e.pointerId);
          const mv = (ev) => {
            const dx = ev.clientX - sx, dy = ev.clientY - sy;
            if (!moved && Math.hypot(dx, dy) < 6) return;
            moved = true; oo.x = Math.round(ox + dx); oo.y = Math.round(oy + dy);
            apply(v, true, list);
            const r2 = p.node.getBoundingClientRect();
            hd.style.left = r2.left + 'px'; hd.style.top = r2.top + 'px';
          };
          const up = () => { hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); hd.removeEventListener('pointercancel', up); draw(); };
          hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up); hd.addEventListener('pointercancel', up);
        });
        handles.append(hd);
      }
      const o = sel && v[sel.key];
      name.textContent = sel ? `${sel.label}${o?.s && o.s !== 1 ? ` · ${Math.round(o.s * 100)}%` : ''}${o?.h ? ' · hidden' : ''}` : 'Drag a control. Tap one to size or hide it.';
      hide.textContent = o?.h ? 'Show' : 'Hide';
      for (const b of [smaller, bigger, hide]) b.disabled = !sel;
    }
    document.body.append(layer);
    draw();
  }
  return {apply, edit, watch, pieces};
}

// RV-26 clips: a rolling recording of the last ~30 s, kept only while clips
// are switched on (continuous encoding costs battery). Two recorders start
// 15 s apart and each restarts every 30 s, so one has always been running
// for 15-30 s; save() finishes that one into a complete WebM file.
// getStream() returns the MediaStream to record (picture + sound).
export function clipRecorder(getStream, {seconds = 30, bps = 2500000} = {}) {
  const MR = globalThis.MediaRecorder;
  const mime = MR ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => MR.isTypeSupported(m)) || '' : '';
  let on = false, stream = null;
  const slots = [null, null], timers = [0, 0];
  const make = () => {
    const mr = new MR(stream, {...(mime ? {mimeType: mime} : {}), videoBitsPerSecond: bps});
    const rec = {mr, chunks: [], start: Date.now()};
    mr.ondataavailable = (e) => { if (e.data?.size) rec.chunks.push(e.data); };
    mr.start(1000);
    return rec;
  };
  const drop = (rec) => { try { if (rec && rec.mr.state !== 'inactive') { rec.mr.ondataavailable = null; rec.mr.stop(); } } catch { /* gone */ } };
  const cycle = (i) => {
    if (!on) return;
    const old = slots[i];
    slots[i] = make();
    drop(old);
    clearTimeout(timers[i]);
    timers[i] = setTimeout(() => cycle(i), seconds * 1000);
  };
  return {
    get on() { return on; },
    supported: !!MR,
    start() {
      if (on) return;
      if (!MR) throw new Error('This browser cannot record clips.');
      stream = getStream();
      if (!stream || !stream.getVideoTracks().length) throw new Error('No picture to record yet.');
      on = true;
      cycle(0);
      timers[1] = setTimeout(() => cycle(1), seconds * 500);
    },
    stop() {
      on = false;
      for (let i = 0; i < 2; i++) { clearTimeout(timers[i]); drop(slots[i]); slots[i] = null; }
      stream = null;
    },
    async save() {
      if (!on) throw new Error('Turn clips on first.');
      const live = slots.map((r, i) => ({r, i})).filter((x) => x.r && x.r.mr.state === 'recording');
      if (!live.length) throw new Error('Nothing recorded yet.');
      const {r, i} = live.sort((a, b) => a.r.start - b.r.start)[0];
      const secs = Math.round((Date.now() - r.start) / 1000);
      if (secs < 2) throw new Error('Nothing recorded yet. Try again in a moment.');
      const blob = await new Promise((resolve) => {
        r.mr.onstop = () => resolve(new Blob(r.chunks, {type: 'video/webm'}));
        r.mr.stop();
      });
      slots[i] = null;
      cycle(i);                    // that slot starts a fresh recording
      return {blob, secs};
    },
  };
}
// The picture of a stream page (video or canvas) plus any tapped sound.
export function streamClipSource(doc = document, win = window) {
  const src = streamFrameSource(doc);
  if (!src) return null;
  const pic = src.captureStream ? src.captureStream(30) : null;
  if (!pic) return null;
  const tracks = [...pic.getVideoTracks()];
  if (src.tagName === 'VIDEO' && src.srcObject?.getAudioTracks) tracks.push(...src.srcObject.getAudioTracks());
  for (const ctx of win.__rvAudioCtxs || []) if (ctx.__rvDest) tracks.push(...ctx.__rvDest.stream.getAudioTracks());
  return new MediaStream(tracks);
}

// Keys a phone keyboard lacks, for computer games on Big Screen and PC
// streams. Selkies reads keys from window keydown/keyup (capture), and only
// checks isTrusted for Mac/Windows shortcut swaps, so synthetic events reach
// the game. "Type" opens the phone keyboard through Selkies' own mobile input
// box (#keyboard-input-assist), the same thing its dashboard does.
export const STRIP_KEYS = [
  ['Esc', 'Escape', 'Escape', 27], ['Tab', 'Tab', 'Tab', 9], ['Enter', 'Enter', 'Enter', 13],
  ['Space', ' ', 'Space', 32], ['⌫', 'Backspace', 'Backspace', 8],
  ['←', 'ArrowLeft', 'ArrowLeft', 37], ['↑', 'ArrowUp', 'ArrowUp', 38], ['↓', 'ArrowDown', 'ArrowDown', 40], ['→', 'ArrowRight', 'ArrowRight', 39],
  ['F1', 'F1', 'F1', 112], ['F2', 'F2', 'F2', 113], ['F3', 'F3', 'F3', 114], ['F4', 'F4', 'F4', 115], ['F5', 'F5', 'F5', 116],
];
export function sendStreamKey(win, key, code, keyCode, mods = {}) {
  const init = {key, code, keyCode, which: keyCode, bubbles: true, cancelable: true, ...mods};
  win.dispatchEvent(new win.KeyboardEvent('keydown', init));
  win.dispatchEvent(new win.KeyboardEvent('keyup', init));
}
export function mountKeyStrip(doc, win) {
  const strip = doc.createElement('div');
  strip.setAttribute('role', 'toolbar');
  strip.ariaLabel = 'Keys';
  strip.style.cssText = 'position:fixed;z-index:2147483645;left:0;right:0;bottom:max(6px,env(safe-area-inset-bottom));display:flex;gap:5px;overflow-x:auto;padding:4px 8px;justify-content:safe center;font:14px system-ui';
  strip.hidden = true;
  const held = {shiftKey: false, ctrlKey: false};
  const modKeys = {shiftKey: ['Shift', 'ShiftLeft', 16], ctrlKey: ['Control', 'ControlLeft', 17]};
  const mk = (label, onTap, title) => {
    const b = doc.createElement('button');
    b.type = 'button'; b.textContent = label; if (title) b.title = title;
    b.style.cssText = 'flex:none;min-width:44px;min-height:44px;padding:6px 10px;color:#fff6df;background:#32271dcc;border:1px solid #b88746;border-radius:8px;font:inherit;touch-action:manipulation';
    for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'keydown', 'keyup']) b.addEventListener(t, (e) => e.stopPropagation());
    b.addEventListener('pointerdown', (e) => e.preventDefault());   // keep the phone keyboard open
    b.onclick = (e) => { e.stopPropagation(); onTap(b); };
    strip.append(b);
    return b;
  };
  mk('Type', () => {
    const box = doc.getElementById('keyboard-input-assist');
    if (!box) return;
    box.removeAttribute('aria-hidden'); box.value = ''; box.focus();
  }, 'Open the phone keyboard');
  for (const name of Object.keys(modKeys)) {
    const [key, code, kc] = modKeys[name];
    mk(name === 'shiftKey' ? 'Shift' : 'Ctrl', (b) => {
      held[name] = !held[name];
      win.dispatchEvent(new win.KeyboardEvent(held[name] ? 'keydown' : 'keyup', {key, code, keyCode: kc, which: kc, bubbles: true, ...held}));
      b.style.background = held[name] ? '#b88746' : '#32271dcc';
      b.ariaPressed = String(held[name]);
    }, 'Hold until tapped again');
  }
  for (const [label, key, code, kc] of STRIP_KEYS) mk(label, () => sendStreamKey(win, key, code, kc, held));
  doc.body.append(strip);
  return {
    strip,
    get on() { return !strip.hidden; },
    toggle() { strip.hidden = !strip.hidden; return !strip.hidden; },
  };
}
