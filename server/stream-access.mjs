import crypto from 'node:crypto';

const token = () => crypto.randomBytes(32).toString('base64url');

// In-memory authority for one live Selkies job. Tokens are opaque and only
// their role records are passed to Selkies; never persist or log token values.
export class StreamAccess {
  #sessions = new Map();
  #tokens = new Map();

  create({ job, sys, ownerCid, partyId = null }) {
    if (!job || !sys || !ownerCid) throw new TypeError('job, system and owner are required');
    this.revoke(job);
    const ownerToken = token();
    const session = { job, sys, ownerCid: String(ownerCid), partyId: partyId || null, members: new Map() };
    session.members.set(session.ownerCid, { cid: session.ownerCid, token: ownerToken,
      role: 'controller', slot: 1, mk_control: true, owner: true });
    this.#sessions.set(job, session);
    this.#tokens.set(ownerToken, { job, cid: session.ownerCid });
    return { session, token: ownerToken };
  }

  get(job) { return this.#sessions.get(job) || null; }

  viewer(job, cid, authorizedMember = false) {
    const session = this.#sessions.get(job);
    cid = String(cid || '');
    if (!session || !cid || !session.partyId || session.ownerCid === cid || authorizedMember !== true) return null;
    const current = session.members.get(cid);
    if (current) return { ...current };
    const entry = { cid, token: token(), role: 'viewer', slot: null, mk_control: false, owner: false };
    session.members.set(cid, entry);
    this.#tokens.set(entry.token, { job, cid });
    return { ...entry };
  }

  identify(tokenValue) {
    const ref = this.#tokens.get(String(tokenValue || ''));
    if (!ref) return null;
    const session = this.#sessions.get(ref.job);
    const member = session?.members.get(ref.cid);
    return session && member ? { session, member: { ...member } } : null;
  }

  removeViewer(job, cid) {
    const session = this.#sessions.get(job);
    const member = session?.members.get(String(cid || ''));
    if (!member || member.owner || member.role !== 'viewer') return false;
    session.members.delete(member.cid);
    this.#tokens.delete(member.token);
    return true;
  }

  handoff(job, targetCid) {
    const session = this.#sessions.get(job);
    const target = session?.members.get(String(targetCid || ''));
    if (!session || !target || target.owner || target.role !== 'viewer') return null;
    const current = [...session.members.values()].find(member => member.role === 'controller');
    if (current && current.cid !== target.cid) {
      current.role = 'viewer'; current.slot = null; current.mk_control = false;
    }
    target.role = 'controller'; target.slot = 1; target.mk_control = true;
    return { previousCid: current?.cid || null, currentCid: target.cid,
      roles: this.table(job) };
  }

  // Seats: the owner is Player 1 (the one Selkies controller: screen,
  // keyboard/mouse). A guest the owner lets in stays a Selkies *viewer* but
  // holds gamepad slot 2-4: Selkies lets a viewer drive exactly its own slot,
  // and changes a viewer's slot live (ROLE_UPDATE) without reconnecting. A
  // second "controller" connection would bump the first one off.
  seat(job, cid) {
    const session = this.#sessions.get(job);
    const member = session?.members.get(String(cid || ''));
    if (!session || !member || member.owner) return { error: 'not a guest in this session' };
    if (member.slot) return { slot: member.slot, roles: this.table(job) };
    const used = new Set([...session.members.values()].map(m => m.slot).filter(Boolean));
    const slot = [2, 3, 4].find(n => !used.has(n));
    if (!slot) return { error: 'All 4 player seats are taken' };
    member.role = 'viewer'; member.slot = slot; member.mk_control = false;
    return { slot, roles: this.table(job) };
  }

  unseat(job, cid) {
    const session = this.#sessions.get(job);
    const member = session?.members.get(String(cid || ''));
    if (!session || !member || member.owner || !member.slot) return null;
    member.role = 'viewer'; member.slot = null; member.mk_control = false;
    return { roles: this.table(job) };
  }

  // Remove a guest entirely (they left the party); their token stops working.
  drop(job, cid) {
    const session = this.#sessions.get(job);
    const member = session?.members.get(String(cid || ''));
    if (!session || !member || member.owner) return false;
    session.members.delete(member.cid);
    this.#tokens.delete(member.token);
    return true;
  }

  seats(job) {
    const session = this.#sessions.get(job);
    if (!session) return [];
    return [...session.members.values()].filter(m => !m.owner && m.slot)
      .map(m => ({ cid: m.cid, slot: m.slot })).sort((a, b) => a.slot - b.slot);
  }

  members(job) {
    const session = this.#sessions.get(job);
    return session ? [...session.members.keys()] : [];
  }

  restore(job, table) {
    const session = this.#sessions.get(job);
    if (!session || !table || typeof table !== 'object') return false;
    for (const member of session.members.values()) {
      const role = table[member.token];
      if (!role) continue;
      member.role = role.role; member.slot = role.slot; member.mk_control = role.mk_control === true;
    }
    return true;
  }

  table(job) {
    const session = this.#sessions.get(job);
    if (!session) return null;
    return Object.fromEntries([...session.members.values()].map(({ token: value, role, slot, mk_control }) =>
      [value, { role, slot, mk_control }]));
  }

  revoke(job) {
    const session = this.#sessions.get(job);
    if (!session) return false;
    for (const member of session.members.values()) this.#tokens.delete(member.token);
    this.#sessions.delete(job);
    return true;
  }
}

// Selkies can retain its in-memory token table when arcade-server restarts.
// The server intentionally does not persist bearer tokens, so clear each
// secured container once during startup before accepting new session work.
export async function clearStaleStreamTokens(systems, hasMaster, apply) {
  const byContainer = new Map();
  for (const [sys, config] of Object.entries(systems || {})) {
    if (!config?.container || !hasMaster(config.container)) continue;
    if (!byContainer.has(config.container)) byContainer.set(config.container, sys);
  }
  const results = new Map();
  await Promise.all([...byContainer].map(async ([container, sys]) => {
    let ok = false;
    try { ok = (await apply(sys, {}))?.ok === true; } catch { /* fail closed */ }
    results.set(container, ok);
  }));
  return results;
}
