import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { ReplaySource } from '../src/signal/replay-source.js';
import { KeyboardSource } from '../src/signal/keyboard-source.js';
import { BlinkTracker } from '../src/signal/blink-tracker.js';
import { readPacket } from '../src/signal/packets.js';
import { Round, planRound } from '../src/game/round.js';
const require = createRequire(import.meta.url);
const codec = require('@smartspectra/node-sdk/messages');
const script = JSON.parse(readFileSync(new URL('../replay/scripted-blinks.json', import.meta.url)));

function run(src, ms, clock) { for (let t = 0; t < ms; t += 33) { clock.t += 33; src.step(); } }

test('the replay file says what it is', () => {
  assert.match(script.about, /scripted/i); assert.match(script.about, /not recorded from a person/i);
});

test('replay timings pass through the SDK packet format and count exactly', async () => {
  const clock = { t: 1_000_000 }; const seen = []; const tracker = new BlinkTracker();
  const src = new ReplaySource({ codec, now: () => clock.t, script: { warmup: [[400, 140], [1200, 140], [2000, 140]] } });
  src.on('samples', (s) => seen.push(...tracker.push(s)));
  await src.start(); src.cue('warmup'); run(src, 3000, clock);
  assert.equal(seen.filter((e) => e.type === 'blink').length, 3);
});

test('the shipped replay plays a whole round: every animal photographed, then the owl wins', async () => {
  const clock = { t: 5_000_000 }; const tracker = new BlinkTracker(); const round = new Round(planRound(script.seed));
  const src = new ReplaySource({ codec, now: () => clock.t, script });
  let smile = false;
  src.on('smile', (v) => { smile = v; });
  src.on('samples', (s) => { for (const e of tracker.push(s)) if (e.type === 'blink') round.blink(round.time - (clock.t - e.ts), { smile }); });
  await src.start(); src.cue('round');
  while (!round.finished) { clock.t += 33; round.tick(33); src.step(); }
  assert.equal(round.album.filter(Boolean).length, 6);
  assert.equal(round.owl.result, 'owl-wins');
  assert.ok(round.album.some((p) => p.smile));
  assert.ok(round.bushes >= 1, 'the replay also shows a harmless false blink');
});

test('warm-up of the shipped replay ends with a hold, so it starts the round by itself', async () => {
  const clock = { t: 1 }; const tracker = new BlinkTracker(); const ev = [];
  const src = new ReplaySource({ codec, now: () => clock.t, script });
  src.on('samples', (s) => ev.push(...tracker.push(s)));
  await src.start(); src.cue('warmup'); run(src, 9000, clock);
  assert.ok(ev.some((e) => e.type === 'hold'));
});

test('a stopped replay is silent', async () => {
  const clock = { t: 1 }; let n = 0; const src = new ReplaySource({ codec, now: () => clock.t, script });
  src.on('samples', () => n++); await src.start(); src.cue('warmup'); await src.stop(); run(src, 500, clock);
  assert.equal(n, 0);
});

test('keyboard: one press is one blink, key repeat is not many', async () => {
  const clock = { t: 1000 }; const tracker = new BlinkTracker(); const ev = [];
  const src = new KeyboardSource({ now: () => clock.t }); src.on('samples', (s) => ev.push(...tracker.push(s)));
  await src.start(); run(src, 200, clock);
  src.press(); src.press(); src.press(); run(src, 120, clock); src.release(); run(src, 300, clock);
  assert.deepEqual(ev.map((e) => e.type), ['blink', 'open']);
});

test('keyboard: a very short tap between two steps is not lost', async () => {
  const clock = { t: 1000 }; const tracker = new BlinkTracker(); const ev = [];
  const src = new KeyboardSource({ now: () => clock.t }); src.on('samples', (s) => ev.push(...tracker.push(s)));
  await src.start(); run(src, 200, clock); clock.t += 5; src.press(); clock.t += 2; src.release(); run(src, 300, clock);
  assert.equal(ev.filter((e) => e.type === 'blink').length, 1);
});

test('packets of the replay carry the smile too', () => {
  const src = new ReplaySource({ codec, now: () => 1, script });
  assert.equal(readPacket(codec.decodeMetrics(src.packet(true, true, 1000))).smile, true);
});
