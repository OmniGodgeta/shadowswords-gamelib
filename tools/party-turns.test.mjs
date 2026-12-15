import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTY_TURN_TTL_MS, cancelPartyTurn, prunePartyTurns, requestPartyTurn, resolvePartyTurn } from '../server/party-turns.mjs';

const party = () => ({ members: new Map([
  ['player', { cid: 'player', who: 'Player', watcher: false }],
  ['watcher', { cid: 'watcher', who: 'Watcher', watcher: true }],
]), turns: [] });

test('any party member may ask to play and duplicate requests keep their queue slot', () => {
  const p = party();
  assert.match(requestPartyTurn(p, { cid: 'missing', who: 'Guest' }).error, /join the party/);
  assert.equal(requestPartyTurn(p, { cid: 'player', who: 'Player' }, 500, () => 'zzzz').created, true);
  cancelPartyTurn(p, 'player', 600);
  const first = requestPartyTurn(p, { cid: 'watcher', who: 'Watcher' }, 1000, () => 'abcd');
  const duplicate = requestPartyTurn(p, { cid: 'watcher', who: 'Watcher' }, 2000, () => 'efgh');
  assert.equal(first.created, true);
  assert.equal(duplicate.created, false);
  assert.equal(duplicate.turn.id, 'abcd');
  assert.equal(first.turn.who, 'Watcher');
  assert.equal(p.turns.length, 1);
});

test('request cancellation only removes the request from that watcher', () => {
  const p = party();
  requestPartyTurn(p, { cid: 'watcher' }, 1000, () => 'abcd');
  assert.equal(cancelPartyTurn(p, 'player', 2000), false);
  assert.equal(cancelPartyTurn(p, 'watcher', 2000), true);
  assert.deepEqual(p.turns, []);
});

test('requests expire after five minutes and stale entries are removed on access', () => {
  const p = party();
  requestPartyTurn(p, { cid: 'watcher' }, 1000, () => 'abcd');
  assert.equal(p.turns[0].expiresAt, 1000 + PARTY_TURN_TTL_MS);
  assert.equal(prunePartyTurns(p, 1000 + PARTY_TURN_TTL_MS - 1), false);
  assert.equal(prunePartyTurns(p, 1000 + PARTY_TURN_TTL_MS), true);
  assert.deepEqual(p.turns, []);
});

test('only the current party host can accept or decline a live watcher request', () => {
  const p = party(); p.owner = 'player';
  requestPartyTurn(p, { cid: 'watcher' }, 1000, () => 'abcd');
  assert.match(resolvePartyTurn(p, { hostCid: 'watcher', sessionOwnerCid: 'player', targetCid: 'watcher', action: 'accept' }, 2000).error, /only the stream owner/);
  const accepted = resolvePartyTurn(p, { hostCid: 'player', sessionOwnerCid: 'player', targetCid: 'watcher', action: 'accept' }, 2000);
  assert.equal(accepted.ok, true);
  assert.equal(accepted.acceptedCid, 'watcher');
  assert.equal(accepted.who, 'Watcher');
  assert.equal(accepted.turn.id, 'abcd');
  assert.deepEqual(p.turns, []);
});

test('decline and stale or departed requests cannot grant a turn', () => {
  const p = party(); p.owner = 'player';
  requestPartyTurn(p, { cid: 'watcher' }, 1000, () => 'abcd');
  assert.equal(resolvePartyTurn(p, { hostCid: 'player', sessionOwnerCid: 'player', targetCid: 'watcher', action: 'decline' }, 2000).declinedCid, 'watcher');
  requestPartyTurn(p, { cid: 'watcher' }, 3000, () => 'efgh');
  p.members.delete('watcher');
  assert.match(resolvePartyTurn(p, { hostCid: 'player', sessionOwnerCid: 'player', targetCid: 'watcher', action: 'accept' }, 4000).error, /no longer in the party/);
});
