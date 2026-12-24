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
// Curated artwork is local and keyed by exact prepared-file paths. Missing
// assets fall back to the original metadata instead of producing broken images.
export function streamArtOverrides(sys, site) {
  const result = new Map();
  try {
    const data = JSON.parse(fs.readFileSync(path.join(site, '..', 'stream-art.json'), 'utf8'));
    for (const record of data.records || []) {
      if (record.sys !== sys || typeof record.file !== 'string' ||
          !/^assets\/stream-covers\/[a-z0-9]+\/[a-z0-9-]+\.webp$/.test(record.img) ||
          !fs.existsSync(path.join(site, record.img))) continue;
      result.set(record.file, record);
    }
  } catch { /* curated artwork is optional */ }
  return result;
}
// A WBFS image copied to FAT32 is split at 4 GiB − 32 KiB into game.wbfs +
// game.wbf1. A first half on its own is an incomplete game: Dolphin opens it
// and stops on an error dialog, so it is counted as unreadable instead.
export const WBFS_SPLIT_SIZE = 4294934528;
export function splitWbfsMissingPart(full) {
  if (path.extname(full).toLowerCase() !== '.wbfs') return false;
  try {
    if (fs.statSync(full).size !== WBFS_SPLIT_SIZE) return false;
    const base = full.slice(0, -path.extname(full).length);
    return !['.wbf1', '.WBF1'].some(ext => fs.existsSync(base + ext));
  } catch { return false; }
}
// Largest uncompressed member of a zip, from its central directory (no
// decompression). null when the zip can't be read.
export function zipLargestMember(full) {
  let fd;
  try {
    fd = fs.openSync(full, 'r');
    const size = fs.fstatSync(fd).size, tail = Math.min(size, 65557), buf = Buffer.alloc(tail);
    fs.readSync(fd, buf, 0, tail, size - tail);
    const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (eocd < 0) return null;
    const count = buf.readUInt16LE(eocd + 10), cdSize = buf.readUInt32LE(eocd + 12), cdOff = buf.readUInt32LE(eocd + 16);
    if (cdSize > 4 * 1024 * 1024 || cdOff === 0xffffffff) return null;
    const cd = Buffer.alloc(cdSize);
    fs.readSync(fd, cd, 0, cdSize, cdOff);
    let pos = 0, largest = 0;
    for (let i = 0; i < count && pos + 46 <= cd.length; i++) {
      if (cd.readUInt32LE(pos) !== 0x02014b50) return null;
      largest = Math.max(largest, cd.readUInt32LE(pos + 24));
      pos += 46 + cd.readUInt16LE(pos + 28) + cd.readUInt16LE(pos + 30) + cd.readUInt16LE(pos + 32);
    }
    return largest;
  } catch { return null; } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch { /* */ } }
}
// 2026-12-24: a Naomi / Naomi 2 / Atomiswave GD-ROM game's zip holds only
// small boot and protection files (nothing over 2 MiB); the game itself is
// a .chd beside it or in a folder named after the set. Without one, Flycast
// exits at once ("process gone"). Cartridge games carry 4-16 MiB chips.
const GD_ARCADE = new Set(['naomi', 'naomi2', 'naomigd', 'naomi_extra', 'atomiswave']);
export function arcadeDiscMissing(full) {
  if (path.extname(full).toLowerCase() !== '.zip') return false;
  const largest = zipLargestMember(full);
  if (largest === null || largest > 2 * 1024 * 1024) return false;
  const dir = path.dirname(full), set = path.basename(full, path.extname(full));
  try { if (fs.readdirSync(path.join(dir, set)).some(f => f.toLowerCase().endsWith('.chd'))) return false; } catch { /* no set folder */ }
  try { if (fs.readdirSync(dir).some(f => f.toLowerCase().endsWith('.chd'))) return false; } catch { /* */ }
  return true;
}
export function streamCatalog(sys, cfg, site) {
  const games = [], excluded = { packages: 0, images: 0, duplicates: 0, unreadable: 0, sidecars: 0, missingDisc: 0 };
  let metadata = [];
  try { metadata = JSON.parse(fs.readFileSync(path.join(site, 'data', sys + '.json'), 'utf8')); } catch { /* metadata is optional */ }
  const byFile = new Map(metadata.map(g => [g.file, g]));
  const byName = new Map();
  for (const g of metadata) {
    const nameKey = key(cleanStreamTitle(g.name));
    if (!byName.has(nameKey)) byName.set(nameKey, []);
    byName.get(nameKey).push(g);
  }
  const artwork = streamArtOverrides(sys, site);
  const seen = new Set();
  const add = (full, rel, folder) => {
    try { fs.accessSync(full, fs.constants.R_OK); } catch { excluded.unreadable++; return; }
    if (splitWbfsMissingPart(full)) { excluded.unreadable++; return; }
    if (GD_ARCADE.has(sys) && arcadeDiscMissing(full)) { excluded.missingDisc++; return; }
    let name = path.basename(full).replace(/\.[^.]+$/, '').replace(/\.xiso$/i, ''), serial;
    if (sys === 'ps3') {
      if (!folder) { excluded[path.extname(full).toLowerCase() === '.pkg' ? 'packages' : 'images']++; return; }
      let sfo = {};
      try { const info = path.join(full, 'PS3_GAME', 'PARAM.SFO'); if (fs.statSync(info).size > 2 * 1024 * 1024) throw new Error('Oversized SFO'); sfo = parseSfo(fs.readFileSync(info)); fs.accessSync(path.join(full, 'PS3_GAME', 'USRDIR', 'EBOOT.BIN'), fs.constants.R_OK); } catch { excluded.unreadable++; return; }
      if (!sfo.TITLE || !sfo.TITLE_ID || sfo.CATEGORY !== 'DG') { excluded.unreadable++; return; }
      name = sfo.TITLE.replace(/[™®]/g, '').trim(); serial = sfo.TITLE_ID;
    }
    if (sys === 'xbox360') {
      // Disc-image release filenames are often codes. The enclosing release
      // directory is more useful; retain disc numbers so multi-disc games stay accessible.
      name = cleanStreamTitle(rel.split('/').length > 1 ? rel.split('/')[0] : name);
      const disc = rel.match(/(?:DVD|DIS[CK])\s*(\d)/i);
      if (disc && !new RegExp('dis[ck]\\s*' + disc[1], 'i').test(name)) name += ' — Disc ' + disc[1];
    }
    // Match after release-folder cleanup, and never pick arbitrarily among
    // ambiguous editions. Existing artwork/metadata can then be reused safely.
    const titleKey = key(cleanStreamTitle(name.replace(/\s*[—-]\s*Disc\s*\d+$/i, '')));
    const candidates = byName.get(titleKey) || [];
    const meta = byFile.get(rel) || (candidates.length === 1 ? candidates[0] : null);
    if (sys !== 'ps3' && sys !== 'xbox360' && meta?.name) name = meta.name;
    const id = serial || (sys === 'xbox360' ? key(name) : fs.realpathSync(full));
    if (seen.has(id)) { excluded.duplicates++; return; }
    seen.add(id);
    const art = sys === 'ps3' && fs.existsSync(path.join(full, 'PS3_GAME', 'ICON0.PNG'))
      ? `/stream/art?sys=${encodeURIComponent(sys)}&file=${encodeURIComponent(rel)}` : meta?.img;
    const info = {};
    for (const field of ['year', 'genre', 'developer', 'publisher', 'players', 'desc']) {
      const value = meta?.[field];
      if (typeof value === 'string' && value.trim()) info[field] = value.slice(0, field === 'desc' ? 20000 : 500);
      else if (field === 'year' && Number.isInteger(value)) info.year = value;
    }
    if (meta?.id) info.metadataId = meta.id;
    const disc = rel.match(/(?:DVD|DIS[CK])\s*(\d+)/i);
    if (disc) info.disc = Number(disc[1]);
    const curated = artwork.get(rel);
    if (curated?.artNote) info.artNote = curated.artNote;
    if (curated?.titleId) info.titleId = curated.titleId;
    games.push({ name: curated?.name || name, file: rel, ...info, ...(serial ? { serial } : {}), ...((curated?.img || art) ? { img: curated?.img || art } : {}) });
  };
  const walk = (dir, rel, depth) => {
    if (depth > 3) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name)); } catch { return; }
    for (const e of entries) {
      if (e.name.startsWith('._') || e.name === '__MACOSX') { excluded.sidecars++; continue; }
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
export function attachStreamChecks(games, sys, records = []) {
  records = Array.isArray(records) ? records.filter(r => r && typeof r === 'object') : [];
  for (const game of games) {
    const record = records.find(r => r.sys === sys && (r.serial ? r.serial === game.serial : r.file === game.file));
    const valid = record && ['boot', 'gameplay', 'issue'].includes(record.status) && /^\d{4}-\d{2}-\d{2}$/.test(record.date || '');
    game.compatibility = valid ? {
      status: record.status, date: record.date, device: record.device || '',
      evidence: record.evidence || '', checks: record.checks || {}, issues: record.issues || [],
    } : {status: 'untested'};
  }
  return games;
}
export function streamSummary(game) {
  const {desc, developer, publisher, ...summary} = game;
  return summary;
}
export function searchStreamCatalogs(catalogs, query, limit = 60) {
  const terms = String(query).trim().split(/\s+/).map(key).filter(Boolean);
  if (!terms.length) return [];
  return Object.entries(catalogs).flatMap(([sys, games]) => games.filter(g => terms.every(t => key(g.name).includes(t))).map(g => ({...streamSummary(g), sys})))
    .sort((a,b) => a.name.localeCompare(b.name) || a.sys.localeCompare(b.sys)).slice(0, Math.min(100, Math.max(1, limit)));
}
export function streamFailure(log) {
  if (/cubeb_pulse.*Assertion|pulse_stream_get_latency.*Assertion/i.test(log)) return 'The PS3 audio backend crashed. Restart the stream; if it repeats, check the host audio settings.';
  if (/Cannot stat|No such file or directory.*Games\/|failed to open.*(?:iso|chd)/i.test(log)) return 'The emulator cannot read this game. Check the ROM drive and its container mounts.';
  if (/firmware is (?:missing|not installed)|firmware.*invalid|Failed to load.*liblv2/i.test(log)) return 'PS3 firmware is incomplete. Repair the firmware installation on the host.';
  if (/Another instance of RPCS3|RPCS3\.buf.*exists/i.test(log)) return 'A previous PS3 instance is still open. Quit it before trying again.';
  if (/no suitable.*(?:GPU|Vulkan)|failed to (?:create|initialize).*Vulkan/i.test(log)) return 'The emulator could not start its graphics device. Check the host GPU.';
  return null;
}
export function streamOpenFailure(job, isCurrent) {
  if (!job || !isCurrent) return 'This game session was replaced or is no longer available. Return to the console page to start again.';
  if (job.phase === 'stopping' || job.phase === 'stopped' || job.stopped) return 'This game session has stopped. Return to the console page and start it again.';
  if (job.phase === 'replaced') return 'Another game replaced this session. Return to the console page to open the current game.';
  if (job.phase === 'failed') return 'The game did not start. Return to the console page and try again.';
  if (job.phase === 'checking' || job.phase === 'starting') return 'The game is still preparing. Wait for the launch page to offer Open game stream, then try again.';
  return 'This game session is no longer available. Return to the console page to start again.';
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

// A launch dialog polls the current job while nobody has opened the stream.
// That poll keeps the idle cutoff ahead so a slow prepare is not quit.
// A poll for an older job does not protect the game that replaced it.
export function launchHoldFromJobPoll(job, latest, now, extendMs = 45000) {
  if (!job || !latest || job.id !== latest.id) return 0;
  if (job.cancelled || job.stopped) return 0;
  if (job.phase === "stopped" || job.phase === "failed" || job.phase === "replaced" || job.phase === "stopping") return 0;
  const at = Number(now);
  const extra = Number(extendMs);
  if (!Number.isFinite(at) || !Number.isFinite(extra) || extra <= 0) return 0;
  return at + extra;
}
