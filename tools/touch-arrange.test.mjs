import test from 'node:test';
import assert from 'node:assert/strict';
import {arrangeStyle, touchArrangeKey} from '../server/stream-client/stream-controls.mjs';

test('touch arrange keys are per console and orientation', () => {
  assert.equal(touchArrangeKey('gc', true), 'gc:L');
  assert.equal(touchArrangeKey('ps2', false), 'ps2:P');
});
test('arrangeStyle turns a saved piece into CSS', () => {
  assert.deepEqual(arrangeStyle(), {translate: '', scale: '', hidden: false});
  assert.deepEqual(arrangeStyle({x: -100.4, y: 20, s: 1.2}), {translate: '-100px 20px', scale: '1.2', hidden: false});
  assert.deepEqual(arrangeStyle({s: 1, h: true}), {translate: '', scale: '', hidden: true});
});
