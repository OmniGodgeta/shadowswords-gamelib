import crypto from 'node:crypto';

export const PARTY_TURN_TTL_MS = 5 * 60 * 1000;

export function prunePartyTurns(party, at = Date.now()) {
  if (!Array.isArray(party.turns)) party.turns = [];
  const before = party.turns.length;
  party.turns = party.turns.filter((turn) => turn && turn.cid && turn.expiresAt > at);
  return party.turns.length !== before;
}

export function requestPartyTurn(party, { cid, who }, at = Date.now(), makeId = () => crypto.randomBytes(4).toString('hex')) {
  prunePartyTurns(party, at);
  const member = party.members?.get(String(cid || ''));
  // Anyone in the party may ask to play (talking or listening); the stream
  // owner decides. Guests play on their own controllers in seats 2-4.
  if (!member) return { error: 'join the party before requesting a turn' };
  const existing = party.turns.find((turn) => turn.cid === member.cid);
  if (existing) return { turn: existing, created: false };
  const turn = { id: makeId(), cid: member.cid, who: String(member.who || who || 'Guest').slice(0, 40),
    requestedAt: at, expiresAt: at + PARTY_TURN_TTL_MS };
  party.turns.push(turn);
  return { turn, created: true };
}

export function cancelPartyTurn(party, cid, at = Date.now()) {
  prunePartyTurns(party, at);
  const before = party.turns.length;
  party.turns = party.turns.filter((turn) => turn.cid !== String(cid || ''));
  return before !== party.turns.length;
}

export function resolvePartyTurn(party, { hostCid, sessionOwnerCid, targetCid, action }, at = Date.now()) {
  prunePartyTurns(party, at);
  if (!hostCid || String(hostCid) !== String(sessionOwnerCid || '')) return { error: 'only the stream owner can resolve a turn request' };
  if (!['accept', 'decline'].includes(action)) return { error: 'unknown action' };
  const member = party.members?.get(String(targetCid || ''));
  if (!member) return { error: 'that person is no longer in the party' };
  const index = party.turns.findIndex(turn => turn.cid === member.cid);
  if (index < 0) return { error: 'that turn request has expired or was cancelled' };
  const [turn] = party.turns.splice(index, 1);
  if (action === 'decline') return { ok: true, declinedCid: member.cid, turn };
  return { ok: true, acceptedCid: member.cid, who: member.who, turn };
}
