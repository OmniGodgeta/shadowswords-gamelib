// Menu gamepad navigation (pollPad): only the focused window follows the
// pad, a button held when the pad appears does nothing until let go, and
// A/B act once per press.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const src = fs.readFileSync(new URL("../docs/assets/app.js", import.meta.url), "utf8");
const state = src.slice(src.indexOf("let _padRAF = 0, _padArmed"), src.indexOf("\n", src.indexOf("let _padRAF = 0, _padArmed")));
const start = src.indexOf("function pollPad() {");
const end = src.indexOf("\npollGameplayPad();", start);
assert.ok(start > 0 && end > start, "pollPad found");

function rig() {
  const log = [];
  const pad = { buttons: Array.from({ length: 16 }, () => ({ pressed: false })), axes: [0, 0] };
  let t = 0;
  const ctx = {
    log, pad, focused: true,
    requestAnimationFrame: () => 0,
    performance: { now: () => t },
    navigator: { getGamepads: () => [pad] },
    window: {},
    moveFocus: (d) => log.push("move " + d),
    $: (sel) => (sel === "#back-btn" ? { click: () => log.push("back") } : null),
    history: { back: () => log.push("history back") },
  };
  ctx.document = { hasFocus: () => ctx.focused, querySelector: () => null, activeElement: { click: () => log.push("click") } };
  vm.createContext(ctx);
  vm.runInContext(state + "\n" + src.slice(start, end), ctx);
  const tick = (ms = 16) => { t += ms; vm.runInContext("pollPad()", ctx); };
  return { ctx, pad, log, tick };
}

test("a button already held when the pad appears does nothing until released", () => {
  const { pad, log, tick } = rig();
  pad.buttons[0].pressed = true;
  for (let i = 0; i < 40; i++) tick();
  assert.deepEqual(log, []);
  pad.buttons[0].pressed = false; tick();
  pad.buttons[0].pressed = true; tick();
  assert.deepEqual(log, ["click"]);
});

test("holding A clicks once; holding the d-pad repeats", () => {
  const { pad, log, tick } = rig();
  tick();
  pad.buttons[0].pressed = true;
  for (let i = 0; i < 60; i++) tick(); // ~1 s held
  assert.deepEqual(log, ["click"]);
  pad.buttons[0].pressed = false; tick();
  pad.buttons[13].pressed = true;
  for (let i = 0; i < 60; i++) tick();
  assert.ok(log.filter((x) => x === "move down").length >= 3, log.join(","));
});

test("an unfocused window ignores the pad and re-arms after focus returns", () => {
  const { ctx, pad, log, tick } = rig();
  tick();
  ctx.focused = false;
  pad.buttons[1].pressed = true;
  for (let i = 0; i < 20; i++) tick();
  assert.deepEqual(log, []);
  ctx.focused = true; tick(); // still held from the other window: ignored
  assert.deepEqual(log, []);
  pad.buttons[1].pressed = false; tick();
  pad.buttons[1].pressed = true; tick();
  assert.deepEqual(log, ["back"]);
});
