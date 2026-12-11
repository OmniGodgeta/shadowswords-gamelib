import fs from 'node:fs';
import path from 'node:path';

// PARAM.SFO stores the disc's own title, category and serial. Bounds-check
// every offset: an incomplete dump must not take down the library endpoint.
export function parseSfo(b) {
  const out = {};
  if (b.length < 20 || b.readUInt32LE(0) !== 0x46535000) return out;
  const keys = b.readUInt32LE(8), data = b.readUInt32LE(12), count = b.readUInt32LE(16);
  if (count > 256 || 20 + count * 16 > b.length) return out;
  for (let i = 0; i < count; i++) {
    const p = 20 + i * 16, k = keys + b.readUInt16LE(p), d = data + b.readUInt32LE(p + 12), n = b.readUInt32LE(p + 4);
    const end = b.indexOf(0, k);
    if (k >= b.length || end < k || d + n > b.length) continue;
    if (b.readUInt16LE(p + 2) === 0x0204) out[b.toString('utf8', k, end)] = b.toString('utf8', d, d + n).replace(/\0.*$/s, '').trim();
  }
  return out;
}
const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function cleanStreamTitle(s) {
  return String(s).replace(/\.[^.]+$/, m => /\.(iso|chd|cdi|gdi|cue|xiso)$/i.test(m) ? '' : m)
    .replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ').replace(/_/g, ' ').replace(/\./g, ' ')
    .replace(/\b(?:XBOX\s*360|PS3|PAL|NTSC|MULTI\d*|REGION FREE)\b/gi, ' ')
    .replace(/\b(?:COMPLEX|DUPLEX|iMARS|EXTREMER|ZRY|REPACK|x360inT|SPARE|iCON|USA)\b/gi, ' ')
    .replace(/\bWwW\b.*$/i, '').replace(/\{.*$/, '')
    .replace(/\(\s*-?RF\s*\)/gi, '').replace(/Generatoins/gi, 'Generations')
    .replace(/(?:\s*-){1,}\s*$/g, '').replace(/\s+/g, ' ').trim();
}
export function streamCatalog(sys, cfg, site) {
  const games = [], excluded = { packages: 0, images: 0, duplicates: 0, unreadable: 0 };
  let metadata = [];
  try { metadata = JSON.parse(fs.readFileSync(path.join(site, 'data', sys + '.json'), 'utf8')); } catch { /* metadata is optional */ }
  const byFile = new Map(metadata.map(g => [g.file, g]));
  const seen = new Set();
  const add = (full, rel, folder) => {
    try { fs.accessSync(full, fs.constants.R_OK); } catch { excluded.unreadable++; return; }
    let name = path.basename(full).replace(/\.[^.]+$/, '').replace(/\.xiso$/i, ''), serial;
    if (sys === 'ps3') {
      if (!folder) { excluded[path.extname(full).toLowerCase() === '.pkg' ? 'packages' : 'images']++; return; }
      let sfo = {};
      try { const info = path.join(full, 'PS3_GAME', 'PARAM.SFO'); if (fs.statSync(info).size > 2 * 1024 * 1024) throw new Error('Oversized SFO'); sfo = parseSfo(fs.readFileSync(info)); fs.accessSync(path.join(full, 'PS3_GAME', 'USRDIR', 'EBOOT.BIN'), fs.constants.R_OK); } catch { excluded.unreadable++; return; }
      if (!sfo.TITLE || !sfo.TITLE_ID || sfo.CATEGORY !== 'DG') { excluded.unreadable++; return; }
      name = sfo.TITLE.replace(/[™®]/g, '').trim(); serial = sfo.TITLE_ID;
    }
    const meta = byFile.get(rel) || metadata.find(g => key(g.name) === key(name));
    if (sys === 'xbox360') {
      // Disc-image release filenames are often codes. The enclosing release
      // directory is more useful; retain disc numbers so multi-disc games stay accessible.
      name = cleanStreamTitle(rel.split('/').length > 1 ? rel.split('/')[0] : name);
      const disc = rel.match(/(?:DVD|DIS[CK])\s*(\d)/i);
      if (disc && !new RegExp('dis[ck]\\s*' + disc[1], 'i').test(name)) name += ' — Disc ' + disc[1];
    } else if (sys !== 'ps3' && meta?.name) name = meta.name;
    const id = serial || (sys === 'xbox360' ? key(name) : fs.realpathSync(full));
    if (seen.has(id)) { excluded.duplicates++; return; }
    seen.add(id);
    const art = sys === 'ps3' && fs.existsSync(path.join(full, 'PS3_GAME', 'ICON0.PNG'))
      ? `/stream/art?sys=${encodeURIComponent(sys)}&file=${encodeURIComponent(rel)}` : meta?.img;
    games.push({ name, file: rel, ...(serial ? { serial } : {}), ...(art ? { img: art } : {}) });
  };
  const walk = (dir, rel, depth) => {
    if (depth > 3) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name)); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name), relative = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory() && cfg.folderMarker && fs.existsSync(path.join(full, cfg.folderMarker))) { add(full, relative, true); continue; }
      if (e.isDirectory()) walk(full, relative, depth + 1);
      else if (cfg.exts.has(path.extname(e.name).toLowerCase())) add(full, relative, false);
    }
  };
  walk(cfg.hostRoot, '', 0);
  for (const root of cfg.extraRoots || []) walk(root.hostRoot, root.prefix, 0);
  games.sort((a,b) => a.name.localeCompare(b.name));
  return { games, excluded };
}
export function streamFailure(log) {
  if (/cubeb_pulse.*Assertion|pulse_stream_get_latency.*Assertion/i.test(log)) return 'The PS3 audio backend crashed. Restart the stream; if it repeats, check the host audio settings.';
  if (/Cannot stat|No such file or directory.*Games\/|failed to open.*(?:iso|chd)/i.test(log)) return 'The emulator cannot read this game. Check the ROM drive and its container mounts.';
  if (/firmware is (?:missing|not installed)|firmware.*invalid|Failed to load.*liblv2/i.test(log)) return 'PS3 firmware is incomplete. Repair the firmware installation on the host.';
  if (/Another instance of RPCS3|RPCS3\.buf.*exists/i.test(log)) return 'A previous PS3 instance is still open. Quit it before trying again.';
  if (/no suitable.*(?:GPU|Vulkan)|failed to (?:create|initialize).*Vulkan/i.test(log)) return 'The emulator could not start its graphics device. Check the host GPU.';
  return null;
}
export function streamProcessPresent(stdout, pattern) {
  return String(stdout).split('\n').some(line => {
    const args = line.replace(/^\s*\d+\s+/, '').trim();
    const executable = path.basename(args.split(/\s+/)[0] || '');
    return !['bash','sh','pgrep','pkill','timeout'].includes(executable) && args.includes(pattern);
  });
}

// Missing IDs preserve the legacy Android contract; new browser sessions must
// never stop a newer launch that has taken over the shared container.
export function ownsStreamSession(expected, current) {
  return !expected || expected === current?.id;
}
