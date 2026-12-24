import test from 'node:test';
import assert from 'node:assert/strict';
import { createSource, SOURCE_LABELS } from '../src/signal/adapter.js';
import { ConsentGate } from '../src/signal/consent.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const tick = () => new Promise((r) => setImmediate(r));

// Stands in for the vendor class. Same method names, same event names.
function fakeSdk({ startError = null, failFirstWith = null, startMs = 0 } = {}) {
  const made = [];
  class SDK {
    constructor(options) { this.options = options; this.handlers = {}; this.calls = []; made.push(this); }
    on(name, fn) { this.handlers[name] = fn; return this; }
    emit(name, ...args) { this.handlers[name]?.(...args); }
    useMediaStream(s) { this.stream = s; return this; }
    async start() {
      this.calls.push('start');
      if (startMs) await wait(startMs);
      const code = made.length === 1 && failFirstWith ? failFirstWith : startError;
      if (code) { const e = Object.assign(new Error('vendor text ' + code), { code }); this.emit('error', code, e.message, false); throw e; }
    }
    async stop() { this.calls.push('stop'); }
    destroy() { this.calls.push('destroy'); }
  }
  return { SDK, made };
}
function rig(opts = {}, kind = 'live') {
  const { SDK, made } = fakeSdk(opts);
  const track = { stopped: false, stop() { this.stopped = true; }, addEventListener(n, f) { this[n] = f; } };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const gate = new ConsentGate(); let opened = 0, shrunk = 0; const log = [];
  const source = createSource(kind, {
    SDK, gate, metrics: { BLINKING: 12, EXPRESSIONS: 14 },
    decode: (x) => x, now: () => 50_000,
    getKey: async () => ('key' in opts ? opts.key : 'k'),
    shrinkCamera: async () => { shrunk++; if (opts.shrinkMs) await wait(opts.shrinkMs); if (opts.shrinkError) throw new Error('x'); return opts.shrinkWorks ?? true; },
    canShrink: () => shrunk === 0 && (opts.canShrink ?? true),
    openCamera: async () => { opened++; if (opts.cameraMs) await wait(opts.cameraMs); if (opts.cameraError) throw Object.assign(new Error('x'), { name: opts.cameraError }); return stream; },
  });
  for (const n of ['samples', 'smile', 'status', 'hint', 'error', 'stream', 'slow']) source.on(n, (v) => log.push([n, v]));
  return { source, gate, made, track, log, opened: () => opened, shrunk: () => shrunk, hints: () => log.filter((l) => l[0] === 'hint').map((l) => l[1]), offers: () => log.filter((l) => l[0] === 'slow').length, errors: () => log.filter((l) => l[0] === 'error').map((l) => l[1]) };
}

test('no consent, no camera: the live source refuses to open anything', async () => {
  const r = rig();
  await assert.rejects(r.source.start(), /consent/i);
  assert.equal(r.opened(), 0); assert.equal(r.made.length, 0);
});

test('taking consent back blocks the next start', async () => {
  const r = rig(); r.gate.grant(); r.gate.revoke();
  await assert.rejects(r.source.start(), /consent/i);
  assert.equal(r.opened(), 0);
});

test('no key: a clear error before the camera is opened', async () => {
  for (const key of ['', null, undefined]) {
    const r = rig({ key }); r.gate.grant(); await r.source.start();
    assert.equal(r.errors()[0].id, 'no-key'); assert.equal(r.opened(), 0);
  }
});

test('telemetry is off and only the two face metrics are requested', async () => {
  const r = rig(); r.gate.grant(); await r.source.start();
  assert.equal(r.made[0].options.enableTelemetry, false);
  assert.deepEqual(r.made[0].options.requestedMetrics, [12, 14]);
  assert.equal(r.made[0].stream !== undefined, true);
});

test('SDK packets come out as blink samples', async () => {
  const r = rig(); r.gate.grant(); await r.source.start();
  r.made[0].emit('metrics', { face: { blinking: [{ detected: true, timestamp: 49_900_000 }] } }, 1);
  assert.deepEqual(r.log.find((l) => l[0] === 'samples')[1], [{ closed: true, ts: 49_900 }]);
});

test('a broken packet is ignored', async () => {
  const r = rig(); r.gate.grant(); await r.source.start();
  const bad = {}; Object.defineProperty(bad, 'face', { get() { throw new Error('bad'); } });
  assert.doesNotThrow(() => r.made[0].emit('metrics', bad, 1));
});

test('a wrong key is reported once, in words, and the camera is released', async () => {
  const r = rig({ startError: 2 }); r.gate.grant(); await r.source.start();
  assert.equal(r.errors().length, 1); assert.equal(r.errors()[0].id, 'key-refused');
  assert.match(r.errors()[0].detail, /vendor text 2/);
  assert.equal(r.track.stopped, true); assert.ok(r.made[0].calls.includes('destroy'));
});

test('if the account may not use expressions, the game starts again with blinking only', async () => {
  const r = rig({ failFirstWith: 13 }); r.gate.grant(); await r.source.start();
  assert.equal(r.made.length, 2);
  assert.deepEqual(r.made[1].options.requestedMetrics, [12]);
  assert.equal(r.errors().length, 0);
});

test('camera refused, missing or busy give different messages', async () => {
  for (const [name, id] of [['NotAllowedError', 'camera-denied'], ['NotFoundError', 'no-camera'], ['NotReadableError', 'camera-busy']]) {
    const r = rig({ cameraError: name }); r.gate.grant(); await r.source.start();
    assert.equal(r.errors()[0].id, id); assert.equal(r.made.length, 0);
  }
});

test('stop closes the SDK and the camera, and late packets are dropped', async () => {
  const r = rig(); r.gate.grant(); await r.source.start(); await r.source.stop();
  assert.equal(r.track.stopped, true);
  assert.deepEqual(r.made[0].calls, ['start', 'stop', 'destroy']);
  const before = r.log.length;
  r.made[0].emit('metrics', { face: { blinking: [{ detected: true, timestamp: 1 }] } }, 1);
  assert.equal(r.log.length, before);
});

test('stopping while the camera is still opening turns it off as soon as it opens', async () => {
  const r = rig({ cameraMs: 40 }); r.gate.grant();
  const p = r.source.start(); await wait(10); await r.source.stop(); await p;
  assert.equal(r.opened(), 1); assert.equal(r.track.stopped, true); assert.equal(r.made.length, 0);
});

test('unplugging the camera is an error, not silence', async () => {
  const r = rig(); r.gate.grant(); await r.source.start(); r.track.ended();
  assert.equal(r.errors()[0].id, 'camera-lost'); assert.equal(r.track.stopped, true);
});

test('a failure that arrives while the start is still being answered is not lost', async () => {
  const r = rig({ startMs: 60 }); r.gate.grant();
  const p = r.source.start(); await tick();
  r.made[0].emit('processingStatus', 5); r.made[0].emit('error', 2, 'late refusal', false);
  await p; await wait(400);
  assert.equal(r.errors().length, 1); assert.equal(r.errors()[0].id, 'key-refused'); assert.equal(r.track.stopped, true);
});

test('during the game, status "error" plus an error event is reported once, in either order', async () => {
  for (const order of ['status first', 'event first']) {
    const r = rig({ canShrink: false }); r.gate.grant(); await r.source.start(); const sdk = r.made[0];
    const steps = [() => sdk.emit('processingStatus', 5), () => sdk.emit('error', 14, 'slow', true)];
    if (order === 'event first') steps.reverse();
    steps.forEach((f) => f()); await wait(400);
    assert.deepEqual(r.errors().map((e) => e.id), ['too-slow']); assert.equal(r.track.stopped, true);
  }
});

test('status "error" without any error event still ends in words', async () => {
  const r = rig(); r.gate.grant(); await r.source.start(); r.made[0].emit('processingStatus', 5); await wait(400);
  assert.equal(r.errors()[0].id, 'sdk');
});

test('one rejected frame or a short network problem does not end the round while the SDK keeps running', async () => {
  const r = rig(); r.gate.grant(); await r.source.start(); const sdk = r.made[0];
  sdk.emit('processingStatus', 3);
  for (const code of [10, 11, 5]) sdk.emit('error', code, 'x', true);
  await wait(400);
  assert.equal(r.errors().length, 0); assert.equal(r.track.stopped, false);
});

test('running out of credits ends the game at once', async () => {
  const r = rig(); r.gate.grant(); await r.source.start(); r.made[0].emit('processingStatus', 3); r.made[0].emit('error', 4, 'none left', false);
  assert.equal(r.errors()[0].id, 'no-credits');
});

test('face hints: no face and two faces stop the game, small advice does not', async () => {
  const r = rig(); r.gate.grant(); await r.source.start();
  const hint = (c) => { r.made[0].emit('validationStatus', c, 1, 'x'); return r.log.filter((l) => l[0] === 'hint').at(-1)[1]; };
  assert.equal(hint(1).blocking, true); assert.equal(hint(2).blocking, true);
  assert.equal(hint(5).blocking, false); assert.ok(hint(5).text);
  assert.equal(hint(7).text, '');   // the chest is not needed for a blink
  assert.equal(hint(0).text, '');
});

test('replay needs no consent, no key and no camera, and never says live', async () => {
  const r = rig({}, 'replay');
  await r.source.start();
  assert.equal(r.opened(), 0); assert.equal(r.made.length, 0);
  assert.equal(r.source.kind, 'replay');
  assert.doesNotMatch(SOURCE_LABELS.replay.short + SOURCE_LABELS.replay.long, /\blive\b/i);
  assert.match(SOURCE_LABELS.replay.long, /no camera/i);
  assert.doesNotMatch(SOURCE_LABELS.keyboard.short, /live/i);
  assert.throws(() => { SOURCE_LABELS.replay.short = 'LIVE'; });
  assert.throws(() => { r.source.kind = 'live'; });
});

test('an unknown source is refused', () => { assert.throws(() => createSource('fake', {})); });

test('if expressions are refused only after the start, the game goes on with blinking', async () => {
  for (const code of [3, 8, 13]) {
    const r = rig(); r.gate.grant(); await r.source.start();
    r.made[0].emit('error', code, 'refused later', false); r.made[0].emit('processingStatus', 5); await wait(400);
    assert.equal(r.made.length, 2, `code ${code}`); assert.ok(r.made[0].calls.includes('destroy'));
    assert.deepEqual(r.made[1].options.requestedMetrics, [12]);
    assert.equal(r.made[1].options.enableTelemetry, false);
    assert.equal(r.errors().length, 0); assert.equal(r.track.stopped, false);
    r.made[1].emit('error', code, 'again', false); r.made[1].emit('processingStatus', 5); await wait(400);
    assert.equal(r.made.length, 2); assert.equal(r.errors().length, 1); assert.equal(r.track.stopped, true);
  }
});

test('an SDK that stalls while starting is tried without expressions, then reported', async () => {
  const r = rig(); r.gate.grant(); await r.source.start();
  r.made[0].emit('processingStatus', 2); r.made[0].emit('error', 8, 'Processing stalled at Starting for 30 s', true);
  await tick(); assert.equal(r.made.length, 2); assert.equal(r.errors().length, 0);
  r.made[1].emit('processingStatus', 2); r.made[1].emit('error', 8, 'Processing stalled at Starting for 30 s', true);
  await tick(); assert.match(r.errors()[0].detail, /stalled/); assert.equal(r.track.stopped, true);
});

test('the last trouble can be asked for, and never contains the key', async () => {
  const r = rig({ key: 'secret-key-123' }); r.gate.grant(); await r.source.start();
  assert.equal(r.source.trouble, '');
  r.made[0].emit('error', 5, 'no route for secret-key-123', true);
  assert.match(r.source.trouble, /no route/); assert.equal(r.source.trouble.includes('secret-key-123'), false);
  r.made[0].emit('error', 4, 'none left for secret-key-123', false);
  const blank = rig({ key: ' ', startError: 2 }); blank.gate.grant(); await blank.source.start();
  assert.match(blank.errors()[0].detail, /vendor text 2$/);
  assert.equal(JSON.stringify(r.errors()).includes('secret-key-123'), false);
});

test('only the camera source is labelled LIVE, and each label comes with its own source', () => {
  for (const kind of ['live', 'replay', 'keyboard']) {
    const { source } = rig({}, kind);
    assert.equal(source.kind, kind);
    assert.equal(SOURCE_LABELS[source.kind].short, kind.toUpperCase());
    assert.equal(/live|measured|SmartSpectra/i.test(SOURCE_LABELS[kind].long + SOURCE_LABELS[kind].short), kind === 'live');
  }
});

// ---------- error 14, the frame rate stayed too low ----------
// The SDK's guide: offer a fresh start that the user asks for, do not restart automatically.

const fail = async (sdk, code = 14) => { sdk.emit('error', code, 'vendor words', true); sdk.emit('processingStatus', 5); await wait(350); };
const slow = async (opts) => { const r = rig(opts); r.gate.grant(); await r.source.start(); r.made[0].emit('processingStatus', 3); await fail(r.made[0]); return r; };

test('too slow: the session ends cleanly and a smaller picture is offered, nothing starts by itself', async () => {
  const r = await slow(); await wait(300);
  assert.equal(r.offers(), 1); assert.equal(r.made.length, 1); assert.equal(r.shrunk(), 0); assert.equal(r.errors().length, 0);
  assert.ok(r.made[0].calls.includes('destroy')); assert.equal(r.track.stopped, false);   // same consent, the camera waits
  const before = r.log.length; r.made[0].emit('metrics', { face: { blinking: [{ detected: true, timestamp: 1 }] } }, 1);
  assert.equal(r.log.length, before);
});

test('the press starts once more with a smaller picture, same camera, same consent', async () => {
  const r = await slow(); await r.source.trySmaller();
  assert.equal(r.shrunk(), 1); assert.equal(r.made.length, 2); assert.equal(r.opened(), 1); assert.equal(r.track.stopped, false);
  assert.deepEqual(r.made[1].options.requestedMetrics, [12, 14]); assert.equal(r.made[1].options.enableTelemetry, false);
  assert.match(r.hints()[0].text, /smaller picture/); assert.equal(r.hints()[0].blocking, true);
  r.made[1].emit('processingStatus', 3);
  assert.deepEqual([r.hints().at(-1).text, r.hints().at(-1).blocking], ['', false]);   // the line goes away
});

test('a double press starts only one new session, and a press without an offer does nothing', async () => {
  const r = await slow({ shrinkMs: 40 }); await Promise.all([r.source.trySmaller(), r.source.trySmaller()]); await r.source.trySmaller();
  assert.equal(r.shrunk(), 1); assert.equal(r.made.length, 2);
  const q = rig(); await q.source.trySmaller(); q.gate.grant(); await q.source.start(); await q.source.trySmaller();
  assert.equal(q.made.length, 1); assert.equal(q.shrunk(), 0);
});

test('too slow again, or a picture that is small already: words instead of an offer', async () => {
  const r = await slow(); await r.source.trySmaller(); await fail(r.made[1]);
  assert.equal(r.made.length, 2); assert.equal(r.offers(), 1);
  assert.deepEqual(r.errors().map((e) => e.id), ['too-slow']); assert.equal(r.track.stopped, true);
  const q = await slow({ canShrink: false });
  assert.equal(q.offers(), 0); assert.equal(q.made.length, 1); assert.deepEqual(q.errors().map((e) => e.id), ['too-slow']); assert.equal(q.track.stopped, true);
});

test('a camera that will not give the smaller picture ends in words', async () => {
  for (const opts of [{ shrinkWorks: false }, { shrinkError: true }]) {
    const r = await slow(opts); await r.source.trySmaller();
    assert.equal(r.made.length, 1); assert.deepEqual(r.errors().map((e) => e.id), ['too-slow']); assert.match(r.errors()[0].detail, /vendor words/);
    assert.equal(r.track.stopped, true);
  }
});

test('Stop while the offer is open: camera off, and a late press does nothing', async () => {
  const r = await slow(); await r.source.stop(); await r.source.trySmaller();
  assert.equal(r.made.length, 1); assert.equal(r.shrunk(), 0); assert.equal(r.track.stopped, true); assert.equal(r.errors().length, 0);
});

test('Stop while the picture gets smaller: nothing starts again, nothing is reported', async () => {
  const r = await slow({ shrinkMs: 60 }); const p = r.source.trySmaller(); await wait(15); await r.source.stop(); await p;
  assert.equal(r.shrunk(), 1); assert.equal(r.made.length, 1); assert.equal(r.track.stopped, true); assert.equal(r.errors().length, 0);
});

test('Stop during the second start closes the second SDK and the camera', async () => {
  const r = await slow({ startMs: 60 }); const p = r.source.trySmaller(); await wait(20);
  assert.equal(r.made.length, 2); await r.source.stop(); await p;
  assert.deepEqual(r.made[1].calls, ['start', 'stop', 'destroy']); assert.equal(r.track.stopped, true); assert.equal(r.errors().length, 0);
});

test('consent taken back before the press or during it: the camera goes off, nothing starts', async () => {
  const r = await slow(); r.gate.revoke(); await r.source.trySmaller();
  assert.equal(r.shrunk(), 0); assert.equal(r.made.length, 1); assert.equal(r.track.stopped, true);
  const q = await slow({ shrinkMs: 60 }); const p = q.source.trySmaller(); await wait(15); q.gate.revoke(); await p;
  assert.equal(q.made.length, 1); assert.equal(q.track.stopped, true); assert.equal(q.errors().length, 0);
});

test('unplugging the camera while the offer is open, or while the picture gets smaller, is reported once', async () => {
  const r = await slow(); r.track.ended(); await r.source.trySmaller();
  assert.equal(r.made.length, 1); assert.deepEqual(r.errors().map((e) => e.id), ['camera-lost']);
  const q = await slow({ shrinkMs: 60 }); const p = q.source.trySmaller(); await wait(15); q.track.ended(); await p;
  assert.equal(q.made.length, 1); assert.deepEqual(q.errors().map((e) => e.id), ['camera-lost']);
});

test('8 then 14, and 14 then 8: each remedy once, then the truth', async () => {
  for (const [first, second] of [[8, 14], [14, 8]]) {
    const r = rig(); r.gate.grant(); await r.source.start();
    const next = async (code) => { await fail(r.made.at(-1), code); if (code === 14) await r.source.trySmaller(); };
    await next(first); assert.equal(r.made.length, 2);
    await next(second); assert.equal(r.made.length, 3); assert.equal(r.shrunk(), 1); assert.equal(r.offers(), 1); assert.equal(r.errors().length, 0);
    assert.deepEqual(r.made[2].options.requestedMetrics, [12]); assert.equal(r.track.stopped, false);
    await next(second); assert.equal(r.made.length, 3); assert.equal(r.errors().length, 1); assert.equal(r.track.stopped, true);
  }
});

test('14, 8 and 14 in the same instant from one SDK make one offer', async () => {
  const r = rig(); r.gate.grant(); await r.source.start(); const sdk = r.made[0];
  sdk.emit('processingStatus', 5); sdk.emit('error', 14, 'x', true); sdk.emit('error', 8, 'x', true); sdk.emit('error', 14, 'x', true);
  await wait(400); assert.equal(r.offers(), 1); assert.equal(r.made.length, 1); assert.equal(r.errors().length, 0);
});

test('a start that is refused as too slow at once is offered, then reported', async () => {
  const r = rig({ startError: 14 }); r.gate.grant(); await r.source.start(); assert.equal(r.offers(), 1);
  await r.source.trySmaller(); assert.deepEqual(r.errors().map((e) => e.id), ['too-slow']); assert.equal(r.track.stopped, true);
});
