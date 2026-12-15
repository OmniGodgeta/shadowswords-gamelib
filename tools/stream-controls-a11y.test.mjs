import test from 'node:test';
import assert from 'node:assert/strict';
import {mountStreamControls} from '../server/stream-client/stream-controls.mjs';

class Element {
  constructor(tag) { this.tagName = tag; this.children = []; this.listeners = {}; this.style = {}; this.isConnected = true; }
  setAttribute(name, value) { this.attributes ??= {}; this.attributes[name] = value; }
  append(...nodes) { this.children.push(...nodes); }
  insertBefore(node) { this.children.unshift(node); }
  get lastElementChild() { return this.children.at(-1); }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  focus() { document.activeElement = this; }
  showModal() { this.open = true; }
  close() { this.open = false; this.listeners.close?.(); }
}

test('stream controls expose dialog semantics and return keyboard focus', async () => {
  const names = ['document', 'window', 'navigator', 'localStorage', 'fetch', 'setInterval', 'clearInterval', 'location'];
  const old = Object.fromEntries(names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const intervals = [];
  const values = {document: {activeElement: null, head: new Element('head'), body: new Element('body'), createElement: tag => new Element(tag)},
    window: {location: {origin: 'https://example.test'}, addEventListener() {}, postMessage() {}},
    navigator: {onLine: true}, localStorage: {getItem: () => null, setItem() {}},
    fetch: async () => ({ok: true, json: async () => ({id: 'job', phase: 'running'})}),
    location: {origin: 'https://example.test'},
    setInterval: fn => { intervals.push(fn); return intervals.length; }, clearInterval() {}};
  for (const [name, value] of Object.entries(values)) Object.defineProperty(globalThis, name, {configurable: true, writable: true, value});
  try {
    const bar = new Element('nav');
    bar.append(new Element('button'));
    mountStreamControls({bar, job: 'job', origin: 'https://example.test', owner: true});
    const trigger = bar.children[0];
    const dialog = document.body.children[0];
    const select = dialog.children.find(child => child.tagName === 'label').children[0];
    const close = dialog.children.find(child => child.textContent === 'Done');
    assert.equal(trigger.attributes['aria-haspopup'], 'dialog');
    assert.equal(trigger.attributes['aria-controls'], dialog.id);
    assert.equal(dialog.attributes['aria-describedby'], 'retroverse-stream-controls-description');
    assert.match(document.head.children[0].textContent, /:focus-visible/);
    trigger.onclick();
    assert.equal(dialog.open, true);
    assert.equal(document.activeElement, select);
    close.onclick();
    assert.equal(document.activeElement, trigger);
  } finally {
    for (const name of names) {
      if (old[name]) Object.defineProperty(globalThis, name, old[name]);
      else delete globalThis[name];
    }
  }
});
