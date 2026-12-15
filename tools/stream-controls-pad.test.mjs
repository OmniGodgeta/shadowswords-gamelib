import test from 'node:test';
import assert from 'node:assert/strict';
import {applyStreamPad, mountStreamControls, nextStreamControl, streamPadStep} from '../server/stream-client/stream-controls.mjs';

const button = (pressed) => ({pressed, value: pressed ? 1 : 0});
const pad = (down = {}) => ({
  buttons: [button(down.a), button(down.b), button(false), button(false), button(false), button(false), button(false), button(false), button(false), button(false), button(false), button(false), button(down.up), button(down.down), button(down.left), button(down.right)],
  axes: [down.axisX || 0, down.axisY || 0],
});

test('controller edges move once until the control is released', () => {
  let step = streamPadStep(pad({down: true}), {}, 1000);
  assert.equal(step.command, 'down');
  step = streamPadStep(pad({down: true}), step.held, 1100);
  assert.equal(step.command, null);
  step = streamPadStep(pad(), step.held, 1200);
  step = streamPadStep(pad({axisY: 0.9}), step.held, 1300);
  assert.equal(step.command, 'down');
  step = streamPadStep(pad({a: true, b: true}), {}, 1400);
  assert.equal(step.command, 'close');
  assert.equal(streamPadStep(pad({up: true, down: true}), {}, 1500).command, null);
});

test('the preset list changes in place and other controls move in order', () => {
  const select = {tagName: 'SELECT', disabled: false, selectedIndex: 0, options: [{}, {}, {}, {}]};
  const apply = {disabled: true};
  const reconnect = {disabled: false};
  const done = {disabled: false};
  const nodes = [select, apply, reconnect, done];
  assert.deepEqual(applyStreamPad('down', {nodes, active: select}), {action: 'select', target: select, index: 1});
  assert.deepEqual(applyStreamPad('up', {nodes, active: {...select, selectedIndex: 0}}), {action: 'stay', target: {...select, selectedIndex: 0}});
  assert.equal(applyStreamPad('right', {nodes, active: select}).target, reconnect);
  assert.equal(nextStreamControl(nodes, done, 'down'), select);
  assert.equal(applyStreamPad('activate', {nodes, active: reconnect}).target, reconnect);
  assert.equal(applyStreamPad('activate', {nodes, active: apply}).target, null);
  assert.equal(applyStreamPad('close', {nodes, active: select}).action, 'close');
});

test('an open Stream dialog follows the controller and leaves it alone once closed', () => {
  class Element {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.style = {}; this.isConnected = true; this.selectedIndex = 0; }
    set value(value) { this._value = value; }
    get value() { return this.tagName === 'SELECT' ? (this.children[this.selectedIndex]?.value ?? '') : this._value; }
    setAttribute(name, value) { this.attributes ??= {}; this.attributes[name] = value; }
    append(...nodes) { this.children.push(...nodes); }
    insertBefore(node) { this.children.unshift(node); }
    get lastElementChild() { return this.children.at(-1); }
    get options() { return this.tagName === 'SELECT' ? this.children : []; }
    addEventListener(type, fn) { this.listeners ??= {}; this.listeners[type] = fn; }
    querySelectorAll(selector) {
      const wanted = selector.split(',').map((part) => part.trim().toUpperCase());
      const found = [];
      const walk = (node) => { if (wanted.includes(node.tagName)) found.push(node); node.children?.forEach(walk); };
      this.children.forEach(walk);
      return found;
    }
    focus() { document.activeElement = this; }
    click() { this.clicked = (this.clicked || 0) + 1; }
    showModal() { this.open = true; }
    close() { this.open = false; this.listeners?.close?.(); }
  }
  const names = ['document', 'window', 'navigator', 'localStorage', 'fetch', 'setInterval', 'clearInterval', 'location', 'requestAnimationFrame', 'cancelAnimationFrame'];
  const old = Object.fromEntries(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  let frame = null;
  const state = {down: false, b: false};
  const values = {
    document: {activeElement: null, head: new Element('head'), body: new Element('body'), createElement: (tag) => new Element(tag)},
    window: {location: {origin: 'https://example.test'}, addEventListener() {}, postMessage() {}},
    navigator: {onLine: true, getGamepads: () => [pad(state)]},
    localStorage: {getItem: () => null, setItem() {}},
    fetch: async () => ({ok: true, json: async () => ({id: 'job', phase: 'running'})}),
    location: {origin: 'https://example.test'},
    setInterval() { return 1; }, clearInterval() {},
    requestAnimationFrame(fn) { frame = fn; return 1; },
    cancelAnimationFrame() { frame = null; },
  };
  for (const [name, value] of Object.entries(values)) Object.defineProperty(globalThis, name, {configurable: true, writable: true, value});
  try {
    const bar = new Element('nav');
    bar.append(new Element('button'));
    mountStreamControls({bar, job: 'job', origin: 'https://example.test', owner: true});
    const trigger = bar.children[0];
    const dialog = document.body.children.find((node) => node.tagName === 'DIALOG');
    const select = dialog.querySelectorAll('select')[0];
    trigger.onclick();
    assert.equal(document.activeElement, select);
    state.down = true;
    frame(1000);
    assert.equal(select.selectedIndex, 1);
    assert.match(dialog.querySelectorAll('p').find((node) => node.id === 'retroverse-stream-controls-description').textContent, /30 fps/);
    state.down = false;
    state.b = true;
    frame(1300);
    assert.equal(dialog.open, false);
    assert.equal(document.activeElement, trigger);
    assert.equal(frame, null);
  } finally {
    for (const name of names) {
      if (old[name]) Object.defineProperty(globalThis, name, old[name]);
      else delete globalThis[name];
    }
  }
});
