import { SmartSpectraSDK } from '@smartspectra/node-sdk/renderer';
import * as codec from '@smartspectra/node-sdk/messages';
import { createSource, SOURCE_LABELS } from '../signal/adapter.js';
import { BlinkTracker } from '../signal/blink-tracker.js';
import { ConsentGate } from '../signal/consent.js';
import { momentOf } from '../signal/packets.js';
import { PROBLEMS, SMALLER } from '../signal/messages.js';
import { nextScreen, START } from '../game/flow.js';
import { IdleTimer } from '../game/idle.js';
import { planRound, rankFor, Round } from '../game/round.js';
import script from '../../replay/scripted-blinks.json';
import { drawPrint, drawScene, H, viewAt, viewHeight, W } from './scene.js';
import { play, sound } from './sound.js';
import { BUSH, CAPTIONS, MISSED, owlCaption } from './words.js';

const $ = (id) => document.getElementById(id);
const { BLINKING, EXPRESSIONS } = codec.presage.smartspectra.MetricType;
const STARTING = $('starting-text').textContent;
const SMALL = { width: 320, height: 240 };
const FACE_LOST_MS = 900;      // in live play measurements come at most 0.2 seconds apart

const gate = new ConsentGate(), tracker = new BlinkTracker(), idle = new IdleTimer(60_000);
let settings = { hasKey: false, open: 'permit', sdkProblem: '' };
let turn = 0;                  // counts choices, so that an older one never finishes after a newer one
let flow = START, source = null, round = null, cameraId = null;
let blinks = 0, smile = false, lastPacket = 0, delay = null;
let hint = { text: '', blocking: false }, blockedSince = null;
let history = [];              // what the strip at the top shows: [time, closed]

// ---------- signal ----------

async function openCamera() {
  const { width, height } = settings.smallPicture ? SMALL : { width: 1280, height: 720 };
  const size = { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30 } };
  const wanted = cameraId ? { deviceId: { exact: cameraId } } : { facingMode: 'user' };
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...size, ...wanted } });
  if (settings.smallPicture && canShrink(stream)) await shrinkCamera(stream).catch(() => {});   // a camera may ignore the wish
  return stream;
}

// For a slow PC: the same camera, still on, with a picture that is quicker to measure.
const canShrink = (stream) => stream.getVideoTracks()[0].getSettings().width > SMALL.width;
async function shrinkCamera(stream) {
  await stream.getVideoTracks()[0].applyConstraints({ width: { exact: SMALL.width }, height: { exact: SMALL.height }, frameRate: { ideal: 30 } });
  return !canShrink(stream);
}

// The question on top of the current screen. Until the new start is running, the page does not say LIVE.
function offerSmaller(open) {
  $('slow').hidden = !open;
  document.querySelector('main').inert = open;
  if (!open) return;
  document.body.dataset.slow = 'yes';
  $('smaller').focus();
}

async function listCameras(stream) {
  const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  const current = stream.getVideoTracks()[0]?.getSettings().deviceId;
  $('cameras').replaceChildren(...all.map((d, i) => new Option(d.label || `Camera ${i + 1}`, d.deviceId, false, d.deviceId === current)));
  $('pick').hidden = all.length < 2;
}

async function choose(kind) {
  const mineToFinish = ++turn;
  if (kind !== 'live') endConsent();
  await quiet();
  if (mineToFinish !== turn) return;             // the player pressed something else in the meantime
  dispatch({ type: 'choose', kind });
  Object.assign(document.body.dataset, { kind });
  $('starting-text').textContent = STARTING;
  tracker.reset(); blinks = 0; smile = false; delay = null; history = []; hint = { text: '', blocking: false }; blockedSince = null;

  const mine = source = createSource(kind, {
    SDK: SmartSpectraSDK, gate, codec, script, openCamera, canShrink, shrinkCamera,
    metrics: { BLINKING, EXPRESSIONS }, decode: codec.decodeMetrics, getKey: () => window.safari.key(), now: Date.now,
  });
  // The label is taken from the source that is running.
  $('badge').textContent = SOURCE_LABELS[mine.kind].short;
  $('badge-long').textContent = SOURCE_LABELS[mine.kind].long;
  const ifMine = (fn) => (v) => { if (source === mine) fn(v); };
  mine.on('samples', ifMine(onSamples));
  mine.on('smile', ifMine((v) => { smile = v; }));
  mine.on('hint', ifMine((v) => {
    hint = v;
    if (v === SMALLER) $('starting-text').textContent = v.text;
  }));
  mine.on('slow', ifMine(() => {
    idle.touch(Date.now()); tracker.reset(); smile = false;
    hint = { text: '', blocking: true };            // a round waits
    offerSmaller(true);
  }));
  mine.on('status', ifMine(() => { delete document.body.dataset.slow; lastPacket = Date.now(); idle.touch(lastPacket); dispatch({ type: 'running' }); }));
  mine.on('stream', ifMine((stream) => { $('preview').srcObject = stream; $('mirror').hidden = false; listCameras(stream); }));
  mine.on('error', ifMine(showProblem));
  if (kind === 'live') idle.arm(Date.now());

  try { await mine.start(); } catch (e) { if (source === mine) showProblem({ ...PROBLEMS.sdk, detail: e.message }); }
}

// Consent ends with the camera, whatever turned it off. Every new start asks again.
function endConsent() {
  gate.revoke();
  window.safari.consent(false);
}
function showProblem(error) {
  endConsent();
  closeMirror();
  dispatch({ type: 'error', error });
}

function closeMirror() {
  $('preview').srcObject = null;
  $('mirror').hidden = true;
  offerSmaller(false); delete document.body.dataset.slow;
  idle.disarm();
}
async function quiet() {
  const old = source;
  source = null;
  closeMirror();
  try { await old?.stop(); } catch { /* it was already gone */ }
}

// Back to the permit.
async function stop(note = '') {
  turn++;
  endConsent();
  dispatch({ type: 'stop' });
  $('away-note').textContent = note;
  $('away-note').hidden = !note;
  await quiet();
}

function onSamples(samples) {
  const now = Date.now();
  lastPacket = now;
  delay = Math.max(0, now - momentOf(samples.at(-1).ts, now));
  for (const s of samples) history.push([momentOf(s.ts, now), s.closed]);
  history = history.filter(([t]) => t > now - 9000);

  for (const event of tracker.push(samples)) {
    idle.touch(now);
    if (event.type === 'blink') onBlink(momentOf(event.ts, now), now);
    if (event.type === 'hold' && ['warmup', 'album'].includes(flow.screen)) { play('chime'); begin(); }
  }
}

function onBlink(at, now) {
  blinks++;
  if (flow.screen === 'warmup') return play('shutter');
  if (flow.screen !== 'round') return;
  const shot = round.blink(Math.max(0, round.time - (now - at)), { smile });
  if (!shot) return;
  if (shot.kind !== 'owl') { $('lids').classList.remove('shut'); void $('lids').offsetWidth; $('lids').classList.add('shut'); }
  if (shot.kind === 'photo') {
    play(shot.suns === 3 ? 'good' : 'shutter');
    say(shot.kept ? CAPTIONS[shot.animal][shot.suns - 1] : 'The earlier photo was better', shot.kept ? shot.suns : 0);
    if (shot.kept) fillSlot(shot.visit);
  } else if (shot.kind === 'bush') { play('shutter'); say(BUSH[(round.bushes - 1) % BUSH.length]); }
  else play('owl');
}

// ---------- screens ----------

function dispatch(event) {
  const before = flow.screen;
  flow = nextScreen(flow, event);
  if (flow.screen === before) return;
  document.body.dataset.screen = flow.screen;
  for (const el of document.querySelectorAll('.screen')) el.hidden = el.id !== flow.screen;
  $('stop').textContent = flow.kind === 'live' ? 'Stop the camera' : 'Stop';
  $('clock').textContent = '';
  source?.cue(flow.screen);
  if (flow.screen === 'warmup') showWarmup();
  if (flow.screen === 'album') { showAlbum(); tracker.holdFrom(Date.now() + 1500); }   // tired eyes may rest after the owl
  if (flow.screen === 'problem') {
    $('problem-title').textContent = flow.error.title;
    $('problem-text').textContent = flow.error.text;
    $('problem-detail').textContent = flow.error.detail ?? '';
  }
  document.querySelector(`#${flow.screen} .main`)?.focus({ preventScroll: true });
}

function showWarmup() {
  const keyboard = flow.kind === 'keyboard';
  $('warmup-how').textContent = keyboard ? 'Press the space bar a few times. Each press is one blink.' : 'Blink a few times, or smile. When it follows you, you are ready.';
  $('handsfree').textContent = keyboard ? 'You can also hold the space bar for a second to start.' : 'No hands? Close your eyes for about a second, until you hear a chime.';
}

function begin() {
  if (!['warmup', 'album'].includes(flow.screen)) return;
  round = new Round(planRound(flow.kind === 'replay' ? script.seed : Math.floor(Math.random() * 1e9)), { stare: flow.kind !== 'keyboard' });
  if (flow.kind === 'keyboard') document.activeElement?.blur();
  $('toast').replaceChildren(); $('big').textContent = '';
  $('slots').replaceChildren(...round.plan.visits.map(() => {
    const li = document.createElement('li'), c = document.createElement('canvas'), p = document.createElement('span');
    c.width = 320; c.height = 240; p.className = 'suns'; li.append(c, p); return li;
  }));
  dispatch({ type: 'begin' });
}

function suns(n, of = 3) {
  const box = document.createElement('span');
  box.className = 'suns'; box.setAttribute('role', 'img'); box.setAttribute('aria-label', `${n} of ${of} suns`);
  for (let i = 0; i < of; i++) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', '#sun'); svg.setAttribute('class', i < n ? 'sun' : 'sun off'); svg.setAttribute('viewBox', '0 0 40 40'); svg.append(use); box.append(svg);
  }
  return box;
}

let toastUntil = 0;
function say(text, sunCount = 0) {
  $('toast').replaceChildren(text, ...(sunCount ? [suns(sunCount)] : []));
  toastUntil = performance.now() + 2200;
}

function fillSlot(i) {
  const li = $('slots').children[i], photo = round.album[i];
  drawPrint(li.querySelector('canvas'), round.plan, photo);
  li.querySelector('.suns').replaceWith(suns(photo.suns));
  li.classList.remove('new'); void li.offsetWidth; li.classList.add('has', 'new');
}

function showAlbum() {
  const { plan, album, owl, maxSuns } = round;
  const rank = rankFor(round.suns, maxSuns), taken = album.filter(Boolean).length;
  $('rank').textContent = rank.title;
  $('score').textContent = `${round.suns} of ${maxSuns} suns. ${taken} of ${album.length} animals${round.bushes ? `, and ${round.bushes} ${round.bushes === 1 ? 'photo' : 'photos'} of nobody` : ''}.`;
  $('again-how').textContent = flow.kind === 'keyboard' ? 'You can also hold the space bar for a second.' : 'No hands? Close your eyes for about a second, until you hear a chime.';
  const moment = { 'owl-wins': owl.time + 400, 'you-win': plan.owl.stareEnd + 2600, 'no-camera': plan.owl.start + 2600 }[owl.result];
  const prints = album.map((p, i) => ({ shot: p, suns: p?.suns ?? 0, text: p ? CAPTIONS[p.animal][p.suns - 1] : MISSED(plan.visits[i].animal), time: plan.visits[i].start - 500 }));
  prints.push({ shot: { time: moment, smile: false, owl }, suns: owl.suns, text: owlCaption(owl), none: owl.result === 'no-camera' });
  $('prints').replaceChildren(...prints.map((p) => {
    const li = document.createElement('li'), c = document.createElement('canvas'), text = document.createElement('p');
    c.width = 640; c.height = 480; li.className = p.shot ? 'has' : 'empty';
    drawPrint(c, plan, p.shot ?? { time: p.time, smile: false });
    text.textContent = p.text; li.append(c, text); if (!p.none) li.append(suns(p.suns)); return li;
  }));
}

// ---------- every frame ----------

const canvas = $('scene'), ctx = canvas.getContext('2d');
let fit = { k: 1, x: 0, y: 0 };
function resize() {
  const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio, 2);
  canvas.width = w * d; canvas.height = h * d;
  const k = Math.max(w / W, h / H);
  fit = { k, x: (w - W * k) / 2, y: h - H * k, d };
}

function owlWords(t) {
  const { start, stareStart, stareEnd } = round.plan.owl, { result, heldMs } = round.owl;
  if (t < start) return '';
  if (result === 'owl-wins') return `The owl wins. ${(heldMs / 1000).toFixed(1)} seconds`;
  if (result === 'you-win') return 'You out-stared an owl!';
  if (result === 'no-camera' || !round.stare) return 'The owl is not fooled by a space bar';
  if (t < stareStart - 1500) return 'Now the other way round';
  if (t < stareStart) return 'Do not blink';
  return `${Math.max(0, (stareEnd - t) / 1000).toFixed(1)}`;
}

// No measurement for a moment: the face is gone, even if the SDK has not said so yet.
const silent = (now) => flow.kind === 'live' && now - lastPacket > FACE_LOST_MS;

function checkSignal(now) {
  if (flow.screen !== 'round' || flow.kind !== 'live') return;
  blockedSince = hint.blocking ? (blockedSince ?? now) : null;
  const lost = silent(now) || (blockedSince !== null && now - blockedSince > FACE_LOST_MS);
  const paused = !$('slow').hidden || (lost && !round.owl.result);      // after the duel nothing is measured any more
  if (paused !== round.paused) { round.paused = paused; tracker.reset(); $('paused').hidden = !paused; }
  if (paused) $('paused-text').textContent = hint.blocking ? hint.text : 'No signal from the camera at the moment. Look towards it.';
}

let last = performance.now(), lastStep = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = now - last; last = now;
  if (source?.step && now - lastStep >= 30) { lastStep = now; source.step(); }
  checkSignal(Date.now());

  ctx.setTransform(fit.k * fit.d, 0, 0, fit.k * fit.d, fit.x * fit.d, fit.y * fit.d);
  if (flow.screen === 'round') {
    round.tick(dt);
    const t = round.time;
    drawScene(ctx, { plan: round.plan, time: t, smile, owl: round.owl });
    const [x, y, w] = viewAt(round.plan, t), f = $('finder').style;
    f.width = `${w * fit.k}px`; f.height = `${viewHeight(w) * fit.k}px`;
    f.transform = `translate(${fit.x + x * fit.k}px, ${fit.y + y * fit.k}px)`;
    f.visibility = t >= round.plan.owl.start - 300 ? 'hidden' : 'visible';
    const words = owlWords(t);
    if ($('big').textContent !== words) $('big').textContent = words;
    $('clock').textContent = Math.ceil((round.plan.length - t) / 1000);
    $('slots').style.visibility = t >= round.plan.owl.start ? 'hidden' : 'visible';
    if (now > toastUntil || t >= round.plan.owl.start) $('toast').replaceChildren();
    if (round.finished) dispatch({ type: 'finished' });
  } else if (flow.screen !== 'album') {
    const home = flow.screen === 'permit' ? { x: 300, y: 846, size: 0.92 } : { x: 1080, y: 706 };
    const frog = { ...home, closed: tracker.closed === true && flow.screen !== 'permit', smile: smile && flow.screen === 'warmup' ? 1 : 0 };
    drawScene(ctx, { time: now, frog });
  }

  if (flow.screen === 'warmup') {
    $('blinks').textContent = blinks;
    $('blinks-word').textContent = flow.kind === 'keyboard' ? (blinks === 1 ? 'press seen' : 'presses seen') : (blinks === 1 ? 'blink seen' : 'blinks seen');
    if ($('hint').textContent !== hint.text) $('hint').textContent = hint.text;
  }
  drawStrip();
}

// The line at the top: up is "eyes open", down is "eyes closed".
function drawStrip() {
  const c = $('strip').getContext('2d'), w = 440, h = 76, now = Date.now(), at = (t) => w - ((now - t) / 8000) * w;
  c.clearRect(0, 0, w, h);
  c.lineWidth = 6; c.lineJoin = 'round'; c.strokeStyle = '#12808a'; c.beginPath();
  let y = null;
  for (const [t, closed] of history) { const ny = closed ? h - 12 : 14; if (y === null) c.moveTo(at(t), ny); else { c.lineTo(at(t), y); c.lineTo(at(t), ny); } y = ny; }
  const lost = history.length > 0 && silent(now);
  if (y !== null) c.lineTo(lost ? at(history.at(-1)[0]) : w, y);
  c.stroke();
  const what = { live: 'SmartSpectra face.blinking', replay: 'Scripted blinks in SmartSpectra format', keyboard: 'Space bar' }[flow.kind] ?? '';
  const eyes = lost ? 'no signal' : tracker.closed === null ? 'waiting' : tracker.closed ? 'closed' : 'open';
  const note = `${what}: ${eyes}${flow.kind === 'live' && !lost && delay !== null && tracker.closed !== null ? `, ${Math.round(delay)} ms behind` : ''}`;
  if ($('strip-note').textContent !== note) $('strip-note').textContent = note;
}

// ---------- buttons ----------

const askForCamera = async () => {
  const mine = ++turn;
  gate.grant();
  await window.safari.consent(true);
  if (mine === turn) choose('live');
};
$('go-live').onclick = askForCamera;
$('go-keyboard').onclick = $('problem-keyboard').onclick = () => choose('keyboard');
$('go-replay').onclick = () => choose('replay');
$('retry').onclick = () => (flow.kind === 'live' ? askForCamera() : choose(flow.kind));
$('begin').onclick = $('again').onclick = begin;
$('stop').onclick = $('finish').onclick = $('problem-back').onclick = () => stop();
$('mute').onclick = () => { sound.on = !sound.on; $('mute').textContent = sound.on ? 'Sound on' : 'Sound off'; $('mute').setAttribute('aria-pressed', String(!sound.on)); };
$('hide').onclick = () => {
  const hidden = $('preview').hidden = !$('preview').hidden;
  $('hide').textContent = hidden ? 'Show my picture' : 'Hide my picture'; $('hide').setAttribute('aria-pressed', String(hidden));
};
$('smaller').onclick = () => { offerSmaller(false); idle.touch(Date.now()); source?.trySmaller?.(); };
$('cameras').onchange = (e) => { cameraId = e.target.value; choose('live'); };
$('permit-card').onsubmit = (e) => e.preventDefault();

addEventListener('keydown', (e) => {
  idle.touch(Date.now());
  if (e.key === 'Escape' && flow.screen !== 'permit') return void stop();
  if (e.code !== 'Space' || source?.kind !== 'keyboard' || !['warmup', 'round', 'album'].includes(flow.screen)) return;
  e.preventDefault();
  if (!e.repeat) source.press();
});
addEventListener('keyup', (e) => {
  if (e.code !== 'Space' || source?.kind !== 'keyboard') return;
  if (['warmup', 'round', 'album'].includes(flow.screen)) e.preventDefault();   // do not click the focused button as well
  source.release();
});
addEventListener('pointerdown', () => idle.touch(Date.now()));
addEventListener('resize', resize);
setInterval(() => {
  if (!idle.due(Date.now())) return;
  if (flow.screen !== 'starting' || !$('slow').hidden) return void stop('The camera turned itself off, because nobody had blinked for a minute.');
  const detail = source?.trouble;
  showProblem({ ...PROBLEMS['slow-start'], detail });
  quiet();
}, 1000);

resize();
requestAnimationFrame(frame);
async function boot() {
  settings = await window.safari.settings();
  if (!settings.hasKey || settings.sdkProblem) {
    $('go-live').hidden = true;
    $('go-keyboard').classList.add('main');
    $('key-note').hidden = false;
    $('key-note').textContent = settings.sdkProblem
      ? `SmartSpectra cannot run on this computer, so the camera stays off. ${settings.sdkProblem}`
      : 'The camera is off: there is no key yet. Set the environment variable SMARTSPECTRA_API_KEY, then start the game again. The README shows how.';
  }
  document.body.dataset.ready = 'yes';
  document.querySelector('#permit .main:not([hidden])').focus();
  if (settings.open !== 'permit') choose(settings.open);
}
boot();
