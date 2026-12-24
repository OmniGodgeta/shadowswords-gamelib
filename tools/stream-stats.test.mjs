import test from 'node:test';
import assert from 'node:assert/strict';
import {statsSample, streamCause, autoDecision, withHost} from '../server/stream-client/stream-controls.mjs';

test('statsSample reads Selkies stats', () => {
  assert.deepEqual(statsSample({clientFps: 59.6, network: {latencyMs: 12}, cpu: {serverCPUUsage: 30, serverMemoryTotal: 64}, gpu: {gpuLoad: 50, gpuMemoryTotal: 12}, audioUnderrunSamples: 0}),
    {fps: 59.6, rtt: 12, cpu: 30, gpu: 50, underruns: 0});
  const off = statsSample({cpu: {serverCPUUsage: 0, serverMemoryTotal: 0}, gpu: {gpuLoad: 0, gpuMemoryTotal: 0}});
  assert.equal(off.cpu, null); assert.equal(off.gpu, null);
  assert.equal(statsSample({network: {latency_ms: 40}}).rtt, 40);
});
test('streamCause names network, host and emulator', () => {
  assert.equal(streamCause({fps: 60, rtt: 20}), 'ok');
  assert.equal(streamCause({fps: 60, rtt: 200}), 'network');
  assert.equal(streamCause({fps: 38, rtt: 20, cpu: 40, gpu: 99}), 'host');
  assert.equal(streamCause({fps: 38, rtt: 90}), 'network');
  assert.equal(streamCause({fps: 38, rtt: 15, cpu: 40, gpu: 60}), 'emulator');
  assert.equal(streamCause({fps: 28, rtt: 15}, 30), 'ok');
});
test('Auto steps down after 8 s of network trouble, not for emulator slowness', () => {
  let st = null, step;
  for (let t = 100000; t <= 107000; t += 1000) ({state: st, step} = autoDecision(st, 'network', 'sharper', t));
  assert.equal(step, null);
  ({state: st, step} = autoDecision(st, 'network', 'sharper', 108000));
  assert.equal(step, 'balanced');
  ({step} = autoDecision(st, 'network', 'balanced', 120000));
  assert.equal(step, null, '20 s cooldown');
  let e = null, s2;
  for (let t = 0; t <= 60000; t += 2000) ({state: e, step: s2} = autoDecision(e, 'emulator', 'balanced', 100000 + t));
  assert.equal(s2, null);
  assert.equal(autoDecision(null, 'network', 'lighter', 0).step, null);
});
test('Auto steps back up after 45 s of calm', () => {
  let st = {bad: 0, good: 0, last: 0}, step;
  for (let t = 50000; t < 95000; t += 5000) ({state: st, step} = autoDecision(st, 'ok', 'lighter', t));
  assert.equal(step, null);
  ({step} = autoDecision(st, 'ok', 'lighter', 95000));
  assert.equal(step, 'balanced');
});

test('host stats: game frame rate settles a short stream, fills CPU/GPU', () => {
  const full = withHost({fps: 30, rtt: 20, cpu: null, gpu: null}, {gameFps: 60, cpu: 40, gpu: 50});
  assert.equal(full.cpu, 40); assert.equal(full.gpu, 50); assert.equal(full.gameFps, 60);
  assert.equal(streamCause(full), 'network');
  assert.equal(streamCause(withHost({fps: 30, rtt: 20}, {gameFps: 30, cpu: 40, gpu: 50})), 'emulator');
  assert.equal(streamCause(withHost({fps: 30, rtt: 20}, {gameFps: 30, cpu: 96, gpu: 50})), 'host');
  // A still screen counts few frames: alone it is not a problem.
  assert.equal(streamCause(withHost({fps: 60, rtt: 20}, {gameFps: 1})), 'ok');
  assert.equal(withHost({fps: 60}, null).gameFps, null);
  // Selkies' own load numbers win when it reports them.
  assert.equal(withHost({fps: 60, cpu: 70, gpu: 80}, {cpu: 10, gpu: 10}).cpu, 70);
});
