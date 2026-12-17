// Use the same same-origin settings messages as Selkies' own dashboard.
// Resolution is intentionally unchanged: ES-DE needs a stable GL surface.
export const PRESETS = Object.freeze({
  lighter: { name: 'Lower bandwidth', fps: 30, kbps: 4000, description: '30 fps · 4 Mbps video target. Less data, less fluid motion.' },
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
  dialog.append(heading, session, metrics, label, description, apply, result,
    make('p', 'These presets change the stream, not game speed. Your current picture size stays unchanged. Actual data use varies.'),
    reconnect, back, close);
  const focusStyle = make('style');
  focusStyle.textContent = '#retroverse-stream-controls-trigger:focus-visible,#retroverse-stream-controls-dialog :focus-visible{outline:3px solid #f0c36d;outline-offset:3px}#retroverse-stream-controls-dialog :disabled{opacity:.65}';
  document.head.append(focusStyle);
  document.body.append(dialog);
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
      requested = select.value;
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
    }
  });
  const timer = setInterval(() => {
    if (!bar.isConnected) { clearInterval(timer); dialog.remove(); focusStyle.remove(); return; }
    if (Date.now() - receivedStats > 6000) metrics.hidden = true;
    if (dialog.open) { window.postMessage({type: 'getStats'}, location.origin); check(); }
  }, 2500);
}
