import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readPacket, momentOf } from '../src/signal/packets.js';
const require = createRequire(import.meta.url);
const { Metrics, decodeMetrics } = require('@smartspectra/node-sdk/messages');

const HAPPY = 5, NEUTRAL = 6;
// Real SDK protobuf in, real SDK decoder out.
const wire = (face) => decodeMetrics(Metrics.encode(Metrics.create({ face })).finish());

test('blink samples come out of a real SDK packet in milliseconds', () => {
  const p = readPacket(wire({ blinking: [
    { detected: false, stable: true, timestamp: 1_766_500_000_000_000 },
    { detected: true, stable: true, timestamp: 1_766_500_000_033_000 },
  ] }));
  assert.deepEqual(p.samples, [
    { closed: false, ts: 1_766_500_000_000 },
    { closed: true, ts: 1_766_500_000_033 },
  ]);
});

test('samples the SDK marks as not stable are kept: the official samples ignore that flag too', () => {
  const p = readPacket(wire({ blinking: [{ detected: true, stable: false, timestamp: 5000 }] }));
  assert.equal(p.samples.length, 1);
});

test('a packet with other metrics only gives no samples and does not throw', () => {
  assert.deepEqual(readPacket(decodeMetrics(Metrics.encode(Metrics.create({})).finish())), { samples: [], smile: null });
  assert.deepEqual(readPacket(null), { samples: [], smile: null });
});

test('a smile is the happy score being the highest one', () => {
  const smile = wire({ expression: [{ timestamp: 1, scores: [{ type: HAPPY, confidence: 0.6 }, { type: NEUTRAL, confidence: 0.3 }] }] });
  const plain = wire({ expression: [{ timestamp: 1, scores: [{ type: HAPPY, confidence: 0.2 }, { type: NEUTRAL, confidence: 0.7 }] }] });
  assert.equal(readPacket(smile).smile, true);
  assert.equal(readPacket(plain).smile, false);
});

test('64-bit objects are read as numbers as well', () => {
  const long = { toNumber: () => 2_000_000 };
  assert.equal(readPacket({ face: { blinking: [{ detected: true, timestamp: long }] } }).samples[0].ts, 2000);
});

test('momentOf trusts a camera time that is a little in the past', () => {
  assert.equal(momentOf(10_000, 10_400), 10_000);
});
test('momentOf falls back to the arrival time when the clocks do not match', () => {
  assert.equal(momentOf(10_000, 99_000), 99_000);
  assert.equal(momentOf(99_000, 10_000), 10_000);
  assert.equal(momentOf(0, 10_000), 10_000);
});
