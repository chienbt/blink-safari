// Runs the real app window and checks what a player sees. No camera and no key needed.
//   node test/app/run.js [folder for screenshots]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { _electron as electron } from 'playwright-core';

const root = path.resolve(import.meta.dirname, '..', '..');
const shots = path.resolve(process.argv[2] ?? path.join(root, 'test-shots'));
mkdirSync(shots, { recursive: true });
const executablePath = createRequire(import.meta.url)('electron');
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'SMARTSPECTRA_API_KEY' && k !== 'ELECTRON_RUN_AS_NODE'));

let failed = 0, passed = 0;
async function check(name, args, body, env = {}) {
  const app = await electron.launch({ executablePath, args: [...args, root], env: { ...cleanEnv, ...env } });
  const page = await app.firstWindow(), trouble = [];
  page.on('pageerror', (e) => trouble.push(e.message));
  // The SDK drops its last camera frame without closing it when it is destroyed; the browser grumbles, nothing breaks.
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('A VideoFrame was garbage collected')) trouble.push(m.text()); });
  const size = (w, h) => app.evaluate(({ BrowserWindow }, [a, b]) => BrowserWindow.getAllWindows()[0].setContentSize(a, b), [w, h]);
  const shot = (file) => page.screenshot({ path: path.join(shots, file) });
  const at = (screen, ms = 90_000) => page.waitForSelector(`body[data-screen="${screen}"]`, { timeout: ms });
  try {
    await page.waitForSelector('body[data-ready]');
    await body({ app, page, size, shot, at });
    assert.deepEqual(trouble, []);
    passed++; console.log(`ok   ${name}`);
  } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message.split('\n').slice(0, 6).join('\n     ')}`); await shot(`fail-${failed}.png`).catch(() => {}); }
  await app.close();
}
const only = process.env.ONLY, run = (n, ...rest) => (only && !n.includes(only) ? null : check(n, ...rest));

await run('without a key the permit explains what is missing', [], async ({ page, size, shot }) => {
  assert.equal(await page.isVisible('#go-live'), false);
  assert.match(await page.textContent('#key-note'), /SMARTSPECTRA_API_KEY/);
  await size(1280, 720); await page.waitForTimeout(300); await shot('permit-no-key-1280.png');
  assert.equal(await page.evaluate(() => { const p = document.getElementById('permit'); return p.scrollHeight <= p.clientHeight; }), true, 'everything fits without scrolling');
});

await run('with a key the permit offers the camera, and the window never gets the key before consent', ['--use-fake-device-for-media-stream'], async ({ page, size, shot }) => {
  assert.equal(await page.isVisible('#go-live'), true);
  assert.equal(await page.evaluate(() => window.safari.key()), '');
  assert.equal((await page.content()).includes('not-a-real-key'), false);
  await assert.rejects(page.evaluate(() => navigator.mediaDevices.getUserMedia({ video: true }).then(() => 1)), /denied|NotAllowed/i);
  for (const [w, h] of [[1280, 720], [1920, 1080]]) { await size(w, h); await page.waitForTimeout(400); await shot(`permit-${w}.png`); }
}, { SMARTSPECTRA_API_KEY: 'not-a-real-key' });

for (const [w, h] of [[1280, 720], [1920, 1080]]) {
  await run(`replay plays a whole round at ${w}`, ['--replay'], async ({ page, size, shot, at }) => {
    await size(w, h); await at('warmup');
    assert.equal(await page.textContent('#badge'), 'REPLAY');
    await page.waitForTimeout(3600); await shot(`warmup-${w}.png`);
    await at('round');
    const second = async (left) => page.waitForFunction((n) => Number(document.getElementById('clock').textContent) <= n, left, { timeout: 70_000, polling: 50 });
    for (const [left, name] of [[53, 'giraffe'], [47, 'meerkats'], [39, 'elephant'], [31, 'lion'], [25, 'hippo'], [17, 'flamingo'], [6, 'owl-stare'], [3, 'owl-wins']]) { await second(left); await shot(`play-${name}-${w}.png`); }
    await at('album'); await page.waitForTimeout(500);
    assert.equal(await page.locator('#prints li.has').count(), 7);
    assert.match(await page.textContent('#prints'), /The owl wins after 5\.[56] seconds/);
    assert.equal(await page.textContent('#badge'), 'REPLAY');
    await shot(`result-${w}.png`);
  });
}

await run('keyboard: space takes photos, Escape goes back', ['--keyboard'], async ({ page, at, shot }) => {
  await at('warmup');
  assert.equal(await page.textContent('#badge'), 'KEYBOARD');
  await page.keyboard.press('Space'); await page.waitForTimeout(400); await page.keyboard.press('Space'); await page.waitForTimeout(300);
  assert.equal(await page.textContent('#blinks'), '2');
  await page.click('#begin'); await at('round');
  await page.waitForTimeout(3500); await page.keyboard.press('Space'); await page.waitForTimeout(250);
  assert.equal(await page.locator('#slots li.has').count(), 1);
  await shot('keyboard-1280.png');
  await page.keyboard.press('Escape'); await at('permit');
});

const fakeCamera = ['--use-fake-device-for-media-stream'];   // a moving test picture, no person
await run('live: real SDK, test picture instead of a camera, empty key: stops with a clear message', fakeCamera, async ({ app, page, at, shot }) => {
  // Let the app believe a key exists, then hand the real SDK an empty one.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('safari:key'); let n = 0; globalThis.asked = () => n;
    ipcMain.handle('safari:key', () => { n++; return ' '; });
  });
  await page.click('#go-live'); await at('problem', 40_000);
  assert.equal(await page.textContent('#problem-title'), 'The key was not accepted');
  console.log('     SDK said:', await page.textContent('#problem-detail'));
  assert.equal(await page.isVisible('#mirror'), false);
  assert.equal(await page.isVisible('#badge'), false);                 // nothing is live, so nothing says LIVE
  await shot('live-key-refused-1280.png');
  await page.click('#problem-back'); await at('permit');
}, { SMARTSPECTRA_API_KEY: 'not-a-real-key' });

// Stands in for the native SDK core only. Everything else is real: camera stream, consent,
// the official renderer class, preload bridge and message port, the SDK's packet format.
const simulateCore = (app) => app.evaluate(({ ipcMain }, base) => {
  const { Metrics } = process.getBuiltinModule('module').createRequire(base)('@smartspectra/node-sdk/messages');
  const core = globalThis.core = { frames: 0, closed: false, face: true, quiet: false, options: null, stopped: 0, size: '' };
  ipcMain.removeAllListeners('smartspectra:attach');
  ipcMain.on('smartspectra:attach', (event) => {
    const port = event.ports[0]; core.port = port;
    port.on('message', ({ data }) => {
      if (data.kind === 'configure') core.options = { ...data.options, apiKey: data.options.apiKey ? 'present' : 'missing' };
      if (data.kind === 'start') core.starts = (core.starts ?? 0) + 1;
      if (data.kind === 'start') setTimeout(() => { port.postMessage({ kind: 'ack', replyId: data.replyId, ok: true }); port.postMessage({ kind: 'processingStatus', status: 3 }); }, core.startMs ?? 0);
      if (data.kind === 'stop') { core.stopped++; port.postMessage({ kind: 'ack', replyId: data.replyId, ok: true }); }
      if (data.kind !== 'frame') return;
      if (core.slowAt && data.width >= core.slowAt && core.frames > 5) {       // what the real SDK says on a slow PC
        core.frames = 0;
        port.postMessage({ kind: 'error', code: 14, message: 'the frame rate stayed too low', retryable: true });
        port.postMessage({ kind: 'processingStatus', status: 5 }); return;
      }
      core.frames++; core.size = `${data.width}x${data.height}:${data.buffer.byteLength}`; core.lag = Date.now() - data.timestampUs / 1000;
      if (!core.quiet) port.postMessage({ kind: 'validationStatus', code: core.face ? 0 : 1, timestampUs: data.timestampUs, hint: '' });
      if (!core.face) return;
      const bytes = Metrics.encode(Metrics.create({ face: { blinking: [{ detected: core.closed, stable: true, timestamp: data.timestampUs }] } })).finish();
      const buffer = new ArrayBuffer(bytes.length); new Uint8Array(buffer).set(bytes);
      port.postMessage({ kind: 'metrics', buffer, timestampUs: data.timestampUs });
    });
    port.start();
  });
}, path.join(root, 'package.json'));
const core = (app, change = {}) => app.evaluate((_, c) => { Object.assign(globalThis.core, c); const { port, ...rest } = globalThis.core; return rest; }, change);

await run('live, SDK core simulated: consent, frames, blinks, hands-free start, face lost, stop', fakeCamera, async ({ app, page, at, shot }) => {
  await simulateCore(app); await page.click('#go-live'); await at('warmup', 30_000);
  // Waits for pictures, not only for the clock: on a busy PC two pictures can be further apart than a blink is long.
  const pictures = async (n) => { const from = (await core(app)).frames; while ((await core(app)).frames < from + n) await page.waitForTimeout(10); };
  const blink = async (ms = 140) => { await core(app, { closed: true }); await page.waitForTimeout(ms); await pictures(2); await core(app, { closed: false }); await page.waitForTimeout(500); await pictures(3); };
  await page.waitForTimeout(600);
  for (let i = 0; i < 5; i++) await blink();
  assert.equal(await page.textContent('#blinks'), '5');
  assert.equal(await page.textContent('#badge'), 'LIVE'); assert.equal(await page.isVisible('#preview'), true);
  assert.match(await page.textContent('#strip-note'), /face\.blinking: open, \d+ ms behind/);
  const c = await core(app); console.log('     frames', c.frames, c.size, 'delay', Math.round(c.lag), 'ms', JSON.stringify(c.options));
  assert.equal(c.options.enableTelemetry, false); assert.deepEqual(c.options.requestedMetrics, [12, 14]); assert.equal(c.options.apiKey, 'present');
  await shot('live-simulated-warmup-1280.png');
  await blink(1300); await at('round', 5000);                          // no hands needed
  await page.waitForTimeout(2600); await blink();
  assert.equal(await page.locator('#slots li.has').count(), 1);
  await core(app, { face: false }); await page.waitForSelector('#paused:not([hidden])', { timeout: 5000 });
  assert.match(await page.textContent('#paused-text'), /cannot see a face/); const t = await page.textContent('#clock');
  await page.waitForTimeout(1500); assert.equal(await page.textContent('#clock'), t); await shot('live-simulated-paused-1280.png');
  await core(app, { face: true }); await page.waitForSelector('#paused[hidden]', { state: 'attached', timeout: 5000 });
  await page.click('#hide'); assert.equal(await page.isVisible('#preview'), false);
  await page.click('#stop'); await at('permit'); await page.waitForTimeout(600);
  const a = await core(app), b = (await page.waitForTimeout(700), await core(app));
  assert.equal(a.stopped, 1); assert.equal(a.frames, b.frames);        // no picture leaves the page any more
  await assert.rejects(page.evaluate(() => navigator.mediaDevices.getUserMedia({ video: true }).then(() => 1)), /denied|NotAllowed/i);
}, { SMARTSPECTRA_API_KEY: 'not-a-real-key' });

await run('live, SDK core simulated: the camera goes off after a minute without blinks', fakeCamera, async ({ app, page, at }) => {
  await simulateCore(app); await page.click('#go-live'); await at('warmup', 30_000);
  await at('permit', 75_000); assert.match(await page.textContent('#away-note'), /turned itself off/);
  assert.equal(await page.isVisible('#mirror'), false); assert.equal((await core(app)).stopped, 1);
}, { SMARTSPECTRA_API_KEY: 'not-a-real-key' });

// Seen with the real SDK: when the camera looked at a ceiling, the measurements ended and no "no face" came at once.
await run('live, SDK core simulated: measurements stop without a word, so the round waits and nobody beats the owl', fakeCamera, async ({ app, page, at, shot }) => {
  await simulateCore(app); await page.click('#go-live'); await at('warmup', 30_000); await page.waitForTimeout(600);
  await core(app, { quiet: true, face: false }); await page.waitForTimeout(1300);
  assert.match(await page.textContent('#strip-note'), /face\.blinking: no signal$/);
  await core(app, { face: true }); await page.waitForTimeout(500);
  assert.match(await page.textContent('#strip-note'), /face\.blinking: open, \d+ ms behind/);
  await page.click('#begin'); await at('round');
  await page.waitForFunction(() => /other way round/.test(document.getElementById('big').textContent), null, { timeout: 90_000 });
  await core(app, { closed: true }); await page.waitForTimeout(400); await core(app, { closed: false });    // a minute without a blink would turn the camera off
  await page.waitForFunction(() => /^[0-5]\.\d$/.test(document.getElementById('big').textContent), null, { timeout: 90_000 });   // the duel
  await core(app, { face: false }); await page.waitForSelector('#paused:not([hidden])', { timeout: 2000 });
  assert.match(await page.textContent('#paused-text'), /No signal/); await shot('live-no-signal-1280.png');
  await page.waitForTimeout(6000); assert.match(await page.textContent('#big'), /^[0-5]\.\d$/);
  await core(app, { face: true }); await page.waitForSelector('#paused[hidden]', { state: 'attached', timeout: 3000 });
  await core(app, { closed: true }); await page.waitForFunction(() => /owl wins/.test(document.getElementById('big').textContent), null, { timeout: 3000 });
  await core(app, { closed: false, face: false });                       // lost, and the player walks away: the album still comes
  await at('album', 10_000); assert.match(await page.textContent('#prints'), /The owl wins/);
}, { SMARTSPECTRA_API_KEY: 'not-a-real-key' });

await run('the first screen is ready for Enter, and no banner touches the clock', ['--use-fake-device-for-media-stream'], async ({ page, size, at }) => {
  assert.equal(await page.evaluate(() => document.activeElement.id), 'go-live');
  await page.click('#go-replay'); await at('warmup'); await page.click('#begin'); await at('round');
  for (const [w, h] of [[1024, 640], [1280, 720], [1366, 768], [1920, 1080]]) {
    await size(w, h); await page.waitForTimeout(300);
    const bad = await page.evaluate((names) => {
      // the widest words the game can show next to the banner
      Object.assign(document.body.dataset, { kind: 'live' });
      document.getElementById('badge').textContent = 'LIVE'; document.getElementById('badge-long').textContent = 'Your camera, measured by SmartSpectra';
      document.getElementById('strip-note').textContent = 'SmartSpectra face.blinking: closed, 2500 ms behind';
      document.getElementById('stop').textContent = 'Stop the camera'; document.getElementById('mute').textContent = 'Sound off'; document.getElementById('clock').textContent = '58';
      const box = (id) => document.getElementById(id).getBoundingClientRect(), sun = '<span class="suns"><svg class="sun"></svg><svg class="sun"></svg><svg class="sun"></svg></span>', found = [];
      for (const name of names) {
        document.getElementById('toast').innerHTML = name + (name.startsWith('Nobody') ? '' : sun);
        const t = box('toast'), left = box('source').right, right = box('clock').left - 6;      // 6: the outline of the digits
        if (t.left < left || t.right > right) found.push(`${name}: ${Math.round(t.left - left)} left, ${Math.round(right - t.right)} right`);
      }
      return found;
    }, ['Giraffe, about to do something', 'Giraffe, cleaning its own nose', 'Hippo, pretending to be a rock', 'Nobody there. Lovely grass, though']);
    assert.deepEqual(bad, [], `${w} x ${h}`);
  }
}, { SMARTSPECTRA_API_KEY: 'not-a-real-key' });

const ownDriver = { SMARTSPECTRA_API_KEY: 'not-a-real-key', VK_DRIVER_FILES: 'C:\\mine.json' };   // no fallback, so the picture starts large
await run('live, SDK core simulated: too slow, so a button offers a smaller picture', fakeCamera, async ({ app, page, at, shot }) => {
  const screen = () => page.evaluate(() => document.body.dataset.screen), frames = async () => (await core(app)).frames;
  await simulateCore(app); await page.click('#go-live'); await at('warmup', 30_000);
  assert.match((await core(app)).size, /^1280x720:/);
  await page.click('#begin'); await at('round'); await page.waitForTimeout(1500);
  await core(app, { slowAt: 640, frames: 0 });
  await page.waitForSelector('#slow:not([hidden])', { timeout: 10_000 }); await shot('live-slow-offer-1280.png');
  const f = await frames(), clock = await page.textContent('#clock'), starts = (await core(app)).starts; await page.waitForTimeout(2000);
  assert.equal(await frames(), f); assert.equal(await page.textContent('#clock'), clock); assert.equal((await core(app)).starts, starts);   // everything waits
  assert.equal(await page.isVisible('#badge'), false); assert.equal(await page.isVisible('#preview'), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'smaller');
  await core(app, { startMs: 2000 });
  await page.evaluate(() => { const b = document.getElementById('smaller'); b.click(); b.click(); });                 // a double press
  await page.waitForTimeout(1000); assert.match(await page.textContent('#paused-text'), /smaller picture/); await shot('live-smaller-wait-1280.png');
  await page.waitForSelector('#paused[hidden]', { state: 'attached', timeout: 8000 }); await page.waitForTimeout(500);
  const c = await core(app); assert.match(c.size, /^320x240:/); assert.equal(c.starts, starts + 1);
  assert.equal(await screen(), 'round'); assert.equal(await page.textContent('#badge'), 'LIVE'); assert.equal(await page.isVisible('#badge'), true);
  await shot('live-smaller-1280.png');
  await core(app, { slowAt: 100, frames: 0, startMs: 0 }); await at('problem', 10_000);      // still too slow: the truth, and the camera off
  assert.equal(await page.textContent('#problem-title'), 'The camera is too slow'); assert.equal(await page.isVisible('#mirror'), false);
  await page.click('#problem-back'); await at('permit');                         // once more: Stop while the offer is open
  await core(app, { slowAt: 640, frames: 0 }); await page.click('#go-live'); await page.waitForSelector('#slow:not([hidden])'); await shot('live-slow-warmup-1280.png');
  await page.click('#stop'); await at('permit'); assert.equal(await page.isVisible('#slow'), false); assert.equal(await page.isVisible('#mirror'), false);
  await page.click('#go-live'); await page.waitForSelector('#slow:not([hidden])'); await core(app, { startMs: 1500 });          // and during the second start
  await page.keyboard.press('Enter'); await page.waitForTimeout(500); await page.click('#stop'); await at('permit'); await page.waitForTimeout(2000);
  const a = await frames(); await page.waitForTimeout(500); assert.equal(await frames(), a);
  assert.equal(await screen(), 'permit'); assert.equal(await page.evaluate(() => document.querySelector('main').inert), false);
  await core(app, { slowAt: 0, startMs: 0 }); await page.click('#go-live'); await at('warmup'); assert.equal(await page.isVisible('#badge'), true);
}, ownDriver);

await run('with the software driver the picture is small from the start', fakeCamera, async ({ app, page, at }) => {
  await simulateCore(app); await page.click('#go-live'); await at('warmup', 30_000); await page.waitForTimeout(500);
  assert.match((await core(app)).size, process.platform === 'win32' ? /^320x240:/ : /^1280x720:/); assert.equal((await core(app)).starts, 1);
}, { SMARTSPECTRA_API_KEY: 'not-a-real-key', VK_DRIVER_FILES: '', VK_LOADER_DRIVERS_DISABLE: '~all~' });

await run('a PC without a Vulkan device gets the software driver', [], async ({ app }) => {
  assert.equal(await app.evaluate(() => process.env.VK_DRIVER_FILES), process.platform === 'win32' ? path.join(path.dirname(executablePath), 'vk_swiftshader_icd.json') : undefined);
}, { VK_DRIVER_FILES: '', VK_LOADER_DRIVERS_DISABLE: '~all~' });
await run('a Vulkan driver chosen by the player stays', [], async ({ app }) => {
  assert.equal(await app.evaluate(() => process.env.VK_DRIVER_FILES), 'C:\\mine.json');
}, { VK_DRIVER_FILES: 'C:\\mine.json' });

await run('the right to the camera ends with an error, and a quick second choice wins as a whole', fakeCamera, async ({ app, page, at }) => {
  await simulateCore(app); await page.click('#go-live'); await at('warmup', 30_000);
  await app.evaluate(() => globalThis.core.port.postMessage({ kind: 'error', code: 4, message: 'none left', retryable: false }));
  await at('problem'); assert.equal(await page.isVisible('#mirror'), false);
  assert.equal(await page.evaluate(() => window.safari.key()), '');
  await assert.rejects(page.evaluate(() => navigator.mediaDevices.getUserMedia({ video: true }).then(() => 1)), /denied|NotAllowed/i);
  await page.click('#problem-back'); await at('permit');
  await page.evaluate(() => { document.getElementById('go-live').click(); document.getElementById('go-replay').click(); });
  await at('warmup'); await page.waitForTimeout(1200);
  assert.equal(await page.textContent('#badge'), 'REPLAY'); assert.match(await page.textContent('#strip-note'), /^Scripted/);
  assert.equal(await page.isVisible('#mirror'), false);
}, { SMARTSPECTRA_API_KEY: 'not-a-real-key' });

await run('live without any camera: says so', ['--use-fake-device-for-media-stream=device-count=0'], async ({ page, at, shot }) => {
  await page.click('#go-live'); await at('problem', 40_000);
  assert.equal(await page.textContent('#problem-title'), 'No camera found');
  await shot('live-no-camera-1280.png');
}, { SMARTSPECTRA_API_KEY: 'not-a-real-key' });

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
