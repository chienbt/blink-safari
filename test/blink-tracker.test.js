import test from 'node:test';
import assert from 'node:assert/strict';
import { BlinkTracker } from '../src/signal/blink-tracker.js';

// Build samples at 30 frames a second from [closed, milliseconds] pieces.
function clip(...pieces) {
  const out = [];
  let ts = 1000;
  for (const [closed, ms] of pieces) {
    for (let left = ms; left > 0; left -= 33) { out.push({ closed, ts }); ts += 33; }
  }
  return out;
}
const names = (events) => events.map((e) => e.type);

test('one blink gives exactly one blink event, timed at the moment the eyes closed', () => {
  const t = new BlinkTracker();
  const events = t.push(clip([false, 500], [true, 150], [false, 500]));
  assert.deepEqual(names(events), ['blink', 'open']);
  const firstClosed = clip([false, 500], [true, 150]).find((s) => s.closed).ts;
  assert.equal(events[0].ts, firstClosed);
});

test('five separate blinks give five events', () => {
  const t = new BlinkTracker();
  const pieces = [[false, 400]];
  for (let i = 0; i < 5; i++) pieces.push([true, 130], [false, 700]);
  assert.equal(t.push(clip(...pieces)).filter((e) => e.type === 'blink').length, 5);
});

test('the same samples delivered twice are counted once', () => {
  const t = new BlinkTracker();
  const c = clip([false, 300], [true, 120], [false, 300]);
  const n = [...t.push(c), ...t.push(c)].filter((e) => e.type === 'blink').length;
  assert.equal(n, 1);
});

test('a blink split over many small packets is still one blink', () => {
  const t = new BlinkTracker();
  const events = clip([false, 300], [true, 160], [false, 400]).flatMap((s) => t.push([s]));
  assert.equal(events.filter((e) => e.type === 'blink').length, 1);
});

test('a one-frame flicker inside a blink does not make a second blink', () => {
  const t = new BlinkTracker();
  const events = t.push(clip([false, 300], [true, 100], [false, 33], [true, 100], [false, 400]));
  assert.equal(events.filter((e) => e.type === 'blink').length, 1);
});

test('starting with closed eyes is not a blink', () => {
  const t = new BlinkTracker();
  assert.deepEqual(names(t.push(clip([true, 200], [false, 300]))), []);
});

test('eyes closed for a second gives one hold event, once', () => {
  const t = new BlinkTracker();
  const events = t.push(clip([false, 300], [true, 1600], [false, 300]));
  assert.deepEqual(names(events), ['blink', 'hold', 'open']);
});

test('an ordinary slow blink is not a hold', () => {
  const t = new BlinkTracker();
  assert.equal(t.push(clip([false, 300], [true, 500], [false, 300])).some((e) => e.type === 'hold'), false);
});

test('a hold survives a one-frame flicker', () => {
  const t = new BlinkTracker();
  const events = t.push(clip([false, 300], [true, 600], [false, 33], [true, 600], [false, 300]));
  assert.equal(events.filter((e) => e.type === 'hold').length, 1);
  assert.equal(events.filter((e) => e.type === 'blink').length, 1);
});

test('out-of-order samples are ignored', () => {
  const t = new BlinkTracker();
  t.push([{ closed: false, ts: 1000 }, { closed: false, ts: 1200 }]);
  assert.deepEqual(t.push([{ closed: true, ts: 900 }]), []);
});

test('after a long gap in the signal, closed eyes are not taken for a blink', () => {
  const t = new BlinkTracker();
  t.push([{ closed: false, ts: 1000 }]);
  assert.deepEqual(t.push([{ closed: true, ts: 9000 }]), []);
  assert.equal(t.closed, true);
});

test('reset forgets the state', () => {
  const t = new BlinkTracker();
  t.push([{ closed: false, ts: 1000 }]);
  t.reset();
  assert.deepEqual(t.push([{ closed: true, ts: 1100 }]), []);
});

test('eyes that were closed before a screen came up do not press its button', () => {
  const t = new BlinkTracker(), run = (from, to, closed) => { const out = []; for (let ts = from; ts < to; ts += 33) out.push(...t.push([{ closed, ts }])); return out.map((e) => e.type); };
  run(0, 500, false); run(500, 800, true);
  t.holdFrom(2000);                                            // the album appears, with a short rest for the eyes
  assert.deepEqual(run(800, 3500, true), []);                  // still the old closing
  assert.deepEqual(run(3500, 4000, false), ['open']);
  assert.deepEqual(run(4000, 5200, true), ['blink', 'hold']);  // a new closing does press it
  t.reset(); run(6000, 6500, false);
  assert.deepEqual(run(6500, 7700, true), ['blink', 'hold']);
});
