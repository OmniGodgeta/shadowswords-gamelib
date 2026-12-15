import test from 'node:test';
import assert from 'node:assert/strict';
import { clearStaleStreamTokens, StreamAccess } from '../server/stream-access.mjs';

test('startup clears each secured container once and reports unreachable tables', async () => {
  const systems = {
    dreamcast: { container: 'flycast' }, naomi: { container: 'flycast' },
    ps3: { container: 'rpcs3' }, ps2: { container: 'ps2' },
  };
  const calls = [];
  const result = await clearStaleStreamTokens(systems, container => container !== 'ps2', async (sys, table) => {
    calls.push([sys, table]);
    return { ok: sys !== 'ps3' };
  });
  assert.deepEqual(calls, [['dreamcast', {}], ['ps3', {}]]);
  assert.deepEqual([...result], [['flycast', true], ['rpcs3', false]]);
});

test('one job has one server-issued owner controller and no viewer by default', () => {
  const access = new StreamAccess();
  const { session, token } = access.create({ job: 'job-a', sys: 'ps3', ownerCid: 'host', partyId: 'party-a' });
  assert.equal(token.length, 43);
  assert.equal(session.ownerCid, 'host');
  assert.deepEqual(access.table('job-a')[token], { role: 'controller', slot: 1, mk_control: true });
  assert.equal(access.viewer('job-a', 'host'), null);
  assert.equal(access.viewer('job-a', 'guest'), null);
});

test('party viewers get stable read-only tokens until the host accepts a handoff', () => {
  const access = new StreamAccess();
  const owner = access.create({ job: 'job-a', sys: 'ps3', ownerCid: 'host', partyId: 'party-a' });
  const viewer = access.viewer('job-a', 'guest', true);
  assert.ok(viewer);
  assert.equal(access.viewer('job-a', 'guest', true).token, viewer.token);
  assert.deepEqual(access.table('job-a')[viewer.token], { role: 'viewer', slot: null, mk_control: false });
  const handoff = access.handoff('job-a', 'guest');
  assert.equal(handoff.previousCid, 'host');
  assert.equal(handoff.currentCid, 'guest');
  assert.deepEqual(handoff.roles[owner.token], { role: 'viewer', slot: null, mk_control: false });
  assert.deepEqual(handoff.roles[viewer.token], { role: 'controller', slot: 1, mk_control: true });
  assert.equal(access.identify(viewer.token).member.role, 'controller');
});

test('handoff only targets an existing viewer and revocation invalidates every token', () => {
  const access = new StreamAccess();
  const owner = access.create({ job: 'job-a', sys: 'ps3', ownerCid: 'host', partyId: 'party-a' });
  assert.equal(access.handoff('job-a', 'unknown'), null);
  assert.equal(access.handoff('job-a', 'host'), null);
  const viewer = access.viewer('job-a', 'guest', true);
  assert.equal(access.revoke('job-a'), true);
  assert.equal(access.identify(owner.token), null);
  assert.equal(access.identify(viewer.token), null);
  assert.equal(access.table('job-a'), null);
});

test('guests get gamepad seats 2-4, owner keeps player 1, take-back and drop free a seat', () => {
  const access = new StreamAccess();
  const { token: owner } = access.create({ job: 'job-s', sys: 'ps2', ownerCid: 'host', partyId: 'p1' });
  const guests = ['a', 'b', 'c', 'd'].map(cid => access.viewer('job-s', cid, true));
  assert.equal(access.seat('job-s', 'host').error, 'not a guest in this session');
  assert.equal(access.seat('job-s', 'a').slot, 2);
  assert.equal(access.seat('job-s', 'a').slot, 2, 'seating twice keeps the seat');
  assert.equal(access.seat('job-s', 'b').slot, 3);
  const third = access.seat('job-s', 'c');
  assert.equal(third.slot, 4);
  assert.deepEqual(third.roles[owner], { role: 'controller', slot: 1, mk_control: true });
  assert.deepEqual(third.roles[guests[2].token], { role: 'controller', slot: 4, mk_control: false });
  assert.match(access.seat('job-s', 'd').error, /All 4/);
  assert.deepEqual(access.seats('job-s'), [{ cid: 'a', slot: 2 }, { cid: 'b', slot: 3 }, { cid: 'c', slot: 4 }]);
  assert.ok(access.unseat('job-s', 'b'));
  assert.equal(access.unseat('job-s', 'host'), null);
  assert.equal(access.seat('job-s', 'd').slot, 3, 'the freed seat is reused');
  assert.equal(access.drop('job-s', 'host'), false);
  assert.equal(access.drop('job-s', 'a'), true);
  assert.equal(access.identify(guests[0].token), null);
  assert.equal(access.seat('job-s', 'b').slot, 2);
});
