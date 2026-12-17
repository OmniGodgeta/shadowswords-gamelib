import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../docs/assets/app.js', import.meta.url), 'utf8');
const start = source.indexOf('// RV-07: personal lists');
const end = source.indexOf('const streamRecentList =', start);
const code = source.slice(start, end);

function fixture(user = null) {
  const store = new Map();
  const updates = [];
  const context = {
    AUTH: { user },
    LS: { get: (key, fallback) => store.has(key) ? store.get(key) : fallback, set: (key, value) => store.set(key, value) },
    signedIn: () => !!context.AUTH.user,
    apiAuth: (...args) => { updates.push(args); return Promise.resolve(); },
    toast() {}, window: { dispatchEvent() {} }, Event: function Event(name) { this.type = name; },
  };
  vm.runInNewContext(code, context);
  return { context, store, updates };
}

test('signed-in Play next data stays in private account settings and stores only catalog fields', () => {
  const user = { settings: {} };
  const { context, updates } = fixture(user);
  context.savePlayNext({ title: '  Couch co-op  ', games: [{ sys: 'snes', id: 17, file: 'Mario.sfc', name: 'Mario', img: '/cover.webp', ignored: true }] });
  assert.equal(user.settings.playNext.title, 'Couch co-op');
  assert.deepEqual(JSON.parse(JSON.stringify(user.settings.playNext.games[0])), {
    sys: 'snes', id: '17', name: 'Mario',
  });
  assert.equal(updates.length, 1);
  assert.equal(updates[0][0], 'update');
  assert.equal(updates[0][1].settings.playNext.title, 'Couch co-op');
});

test('Play next has a bounded size compatible with the account update endpoint', () => {
  const { context } = fixture({ settings: {} });
  context.savePlayNext({ title: 'x'.repeat(100), games: Array.from({ length: 40 }, (_, i) => ({
    sys: 'system'.repeat(10), id: String(i).repeat(40), name: 'Game'.repeat(30),
  })) });
  assert.equal(context.AUTH.user.settings.playNext.games.length, 24);
  assert.ok(JSON.stringify(context.AUTH.user.settings.playNext).length < 8192);
});

test('signed-out Play next data is device-local and invalid records are discarded', () => {
  const { context, store, updates } = fixture();
  context.savePlayNext({ title: '', games: [{ sys: 'gb', id: 'one', name: 'One' }, { name: 'invalid' }] });
  assert.equal(store.get('play-next').title, 'Play next');
  assert.equal(store.get('play-next').games.length, 1);
  assert.equal(updates.length, 0);
  assert.equal(vm.runInContext('playNextList().games[0].id', context), 'one');
});

test('Play next page adds, renames, reorders, removes and labels unavailable entries', async () => {
  const routeStart = source.indexOf('async function routePlayNext(');
  const routeEnd = source.indexOf('async function routeSharedList(', routeStart);
  const routeCode = source.slice(routeStart, routeEnd);
  const nodes = [];
  const node = (tag, props = {}, ...children) => {
    const n = Object.assign({ tag, children: [], append(...items) { this.children.push(...items); } }, props);
    n.append(...children);
    nodes.push(n);
    return n;
  };
  const favorites = [
    { sys: 'snes', id: 'one', name: 'One' },
    { sys: 'snes', id: 'two', name: 'Two' },
  ];
  let stored = { title: 'Play next', games: [{ sys: 'snes', id: 'missing', name: 'Missing game' }, { sys: 'snes', id: 'one', name: 'One' }] };
  const view = { children: [], replaceChildren(...items) { this.children = items; } };
  const context = {
    state: { render: 0 }, view, spinner() {}, getSystems: async () => [],
    getSystem: async () => [{ id: 'one', name: 'One', file: 'one.sfc' }],
    playNextList: () => structuredClone(stored), savePlayNext: value => { stored = structuredClone(value); },
    favList: () => favorites, signedIn: () => true,
    SHELVES: [{ key: 'next', title: 'Play next' }, { key: 'done', title: 'Finished' }, { key: 'coop', title: 'Couch co-op' }],
    shelfDef: key => ({ next: { key: 'next' }, done: { key: 'done' }, coop: { key: 'coop' } })[key] || { key: 'next' },
    AUTH: { user: { settings: {} } }, apiAuth: () => Promise.resolve(),
    sysName: () => 'SNES', favTile: game => node('a', { className: 'tile', textContent: game.name }),
    coverArt: () => node('div', { className: 'tile-art' }),
    el: node, toast() {}, location: { hash: '#/play-next' },
    window: { addEventListener() {}, removeEventListener() {} },
  };
  vm.runInNewContext(routeCode, context);
  await context.routePlayNext();
  const find = predicate => nodes.find(predicate);
  assert.ok(find(n => n.className === 'play-next-missing'));
  const addSelect = find(n => n.className === 'play-next-select');
  addSelect.value = '1';
  find(n => n.tag === 'button' && n.textContent === 'Add game').onclick();
  assert.deepEqual(stored.games.map(g => g.id), ['missing', 'one', 'two']);
  const title = find(n => n.className === 'play-next-title');
  title.value = 'Couch co-op'; title.onchange();
  assert.equal(stored.title, 'Couch co-op');
  const moveDown = nodes.find(n => n.tag === 'button' && n.textContent === 'Move down' && !n.disabled);
  moveDown.onclick();
  assert.deepEqual(stored.games.map(g => g.id), ['one', 'missing', 'two']);
  nodes.find(n => n.tag === 'button' && n.textContent === 'Remove').onclick();
  assert.equal(stored.games.length, 2);
});

test('Finished and Couch co-op are separate account settings, and toggleShelf adds then removes', () => {
  const user = { settings: {} };
  const { context, updates } = fixture(user);
  assert.equal(context.toggleShelf('done', { sys: 'nes', id: 5, name: 'Zelda' }), true);
  assert.equal(user.settings.shelfDone.games[0].id, '5');
  assert.equal(user.settings.playNext, undefined);
  assert.deepEqual(Object.keys(updates[0][1].settings), ['shelfDone']);
  assert.equal(context.toggleShelf('done', { sys: 'nes', id: '5', name: 'Zelda' }), false);
  assert.equal(user.settings.shelfDone.games.length, 0);
  assert.equal(vm.runInContext("playNextList('coop').title", context), 'Couch co-op');
});
