import test from 'node:test';
import assert from 'node:assert/strict';
import { readSettings, readKey, KEY_NAME } from '../src/main/settings.js';
import { nextScreen, START } from '../src/game/flow.js';
import { IdleTimer } from '../src/game/idle.js';

test('the settings for the window say only if a key exists, never the key', () => {
  const s = readSettings({ [KEY_NAME]: 'abc-secret' }, []);
  assert.equal(s.hasKey, true);
  assert.equal(JSON.stringify(s).includes('abc-secret'), false);
});
test('empty, blank, quoted-blank or placeholder keys count as missing', () => {
  for (const v of [undefined, '', '   ', '""', 'YOUR_API_KEY']) assert.equal(readKey({ [KEY_NAME]: v }), '');
});
test('spaces and quotes around a pasted key are removed', () => {
  assert.equal(readKey({ [KEY_NAME]: '  "k1"\n' }), 'k1');
});
test('replay and keyboard are chosen on the command line', () => {
  assert.equal(readSettings({}, ['--replay']).open, 'replay');
  assert.equal(readSettings({}, ['--keyboard']).open, 'keyboard');
  assert.equal(readSettings({}, []).open, 'permit');
});

const go = (state, ...events) => events.reduce((s, e) => nextScreen(s, e), state);
test('the normal way: permit, starting, warm-up, round, album, warm-up', () => {
  let s = go(START, { type: 'choose', kind: 'live' }); assert.equal(s.screen, 'starting');
  s = go(s, { type: 'running' }); assert.equal(s.screen, 'warmup');
  s = go(s, { type: 'begin' }); assert.equal(s.screen, 'round');
  s = go(s, { type: 'finished' }); assert.equal(s.screen, 'album');
  s = go(s, { type: 'begin' }); assert.equal(s.screen, 'round');
});
test('an error from any screen shows the problem and keeps its text', () => {
  for (const screen of ['starting', 'warmup', 'round', 'album']) {
    const s = nextScreen({ screen, kind: 'live' }, { type: 'error', error: { id: 'camera-lost' } });
    assert.equal(s.screen, 'problem'); assert.equal(s.error.id, 'camera-lost');
  }
});
test('a new choice always starts again with the new source, so label and signal cannot differ', () => {
  for (const screen of ['permit', 'starting', 'warmup', 'round', 'album', 'problem']) {
    const s = nextScreen({ screen, kind: 'replay' }, { type: 'choose', kind: 'live' });
    assert.equal(s.screen, 'starting'); assert.equal(s.kind, 'live');
  }
});
test('stop always goes back to the permit', () => {
  for (const screen of ['starting', 'warmup', 'round', 'album', 'problem']) {
    const s = nextScreen({ screen, kind: 'live' }, { type: 'stop' });
    assert.equal(s.screen, 'permit'); assert.equal(s.kind, null);
  }
});
test('late events do not move the game', () => {
  assert.equal(nextScreen(START, { type: 'running' }).screen, 'permit');
  assert.equal(nextScreen({ screen: 'round', kind: 'live' }, { type: 'begin' }).screen, 'round');
  assert.equal(nextScreen({ screen: 'permit', kind: null }, { type: 'error', error: {} }).screen, 'permit');
});
test('the idle timer fires once when nobody plays, and activity restarts it', () => {
  const t = new IdleTimer(60_000); t.arm(0);
  assert.equal(t.due(59_000), false); t.touch(59_000);
  assert.equal(t.due(100_000), false); assert.equal(t.due(119_100), true); assert.equal(t.due(200_000), false);
  t.disarm(); assert.equal(t.due(9e9), false);
});
