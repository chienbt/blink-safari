// The savanna. drawScene() depends only on what it is given, never on a clock, so a photo is
// simply the same scene drawn again for the moment of the blink.
import { INK, clamp, ease, halftone, mix, mixColor, oval, shape, spring, stroke } from './paint.js';
import * as cast from './animals.js';

export const W = 1600, H = 900;

// Where each animal lives, and what the viewfinder shows of it.
const SPOTS = {
  giraffe: { x: 1200, y: 742, layer: 'bush', view: [920, 90, 560] },
  hippo: { x: 640, y: 668, layer: 'pond', view: [370, 310, 540] },
  meerkats: { x: 330, y: 742, layer: 'mound', view: [80, 330, 500] },
  elephant: { x: 520, y: 566, layer: 'hill', size: 0.86, view: [250, 80, 610] },
  flamingo: { x: 800, y: 676, layer: 'pond', view: [480, 190, 690] },
  lion: { x: 1050, y: 764, layer: 'grass', view: [770, 280, 600] },
};
const OWL_VIEW = [400, 150, 800];
const RATIO = 0.75;

const DAY = [
  { at: 0, sky: ['#bfe9e0', '#ffe9b8', '#ffc9a3'], sun: '#ff8a5c', far: '#7fc4b4', mid: '#f0b541', front: '#d98d1f', pond: '#2ba0a6', dark: 0 },
  { at: 0.35, sky: ['#8fd8dd', '#bdeae2', '#e9f7d9'], sun: '#ffd23e', far: '#69b9a4', mid: '#f5bd3f', front: '#dd9422', pond: '#1f97a3', dark: 0 },
  { at: 0.68, sky: ['#6f7fc0', '#f08a78', '#ffb765'], sun: '#ff5d4f', far: '#8a6fa3', mid: '#dd7f3d', front: '#a9562c', pond: '#5a6fae', dark: 0.05 },
  { at: 0.8, sky: ['#1b2250', '#2b3472', '#46509a'], sun: '#f6f1d0', far: '#262f66', mid: '#323a75', front: '#1b2250', pond: '#3a4688', dark: 0.3 },
  { at: 1, sky: ['#1b2250', '#2b3472', '#46509a'], sun: '#f6f1d0', far: '#262f66', mid: '#323a75', front: '#1b2250', pond: '#3a4688', dark: 0.3 },
];
function lightAt(k) {
  const i = Math.max(0, DAY.findLastIndex((d) => k >= d.at)), a = DAY[i], b = DAY[i + 1] ?? a;
  const q = a === b ? 0 : ease((k - a.at) / (b.at - a.at)), m = (n) => mixColor(a[n], b[n], q);
  return { sky: a.sky.map((c, j) => mixColor(c, b.sky[j], q)), sun: m('sun'), far: m('far'), mid: m('mid'), front: m('front'), pond: m('pond'), night: clamp((k - 0.7) / 0.1) };
}

const wave = (y, a, l, p) => (c) => { c.moveTo(-20, H + 20); for (let x = -20; x <= W + 20; x += 20) c.lineTo(x, y + Math.sin(x / l + p) * a + Math.sin(x / (l * 0.43) + p * 2) * a * 0.35); c.lineTo(W + 20, H + 20); c.closePath(); };
const FAR = wave(476, 30, 210, 0.6), MID = wave(560, 26, 300, 2.4), FRONT = wave(772, 18, 260, 4.1);

function acacia(ctx, x, y, s, light, sway) {
  const dark = mixColor(light.far, INK, 0.45);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  stroke(ctx, dark, 20, (c) => { c.moveTo(0, 0); c.quadraticCurveTo(14, -90, -6, -150); }); stroke(ctx, dark, 11, (c) => { c.moveTo(4, -80); c.lineTo(74, -164); c.moveTo(2, -100); c.lineTo(-80, -168); });
  for (const [cx, cy, rx, ry] of [[-96, -178, 96, 27], [82, -176, 104, 30], [-6, -212, 122, 33]]) oval(ctx, dark, cx + sway * 6, cy, rx, ry, 0, 0);
  ctx.restore();
}
function tuft(ctx, x, y, s, color, sway) {
  for (let i = -3; i <= 3; i++) shape(ctx, color, (c) => { c.moveTo(x + i * 14 * s - 9 * s, y); c.quadraticCurveTo(x + i * 17 * s, y - 50 * s, x + i * 25 * s + sway * 10, y - (96 - Math.abs(i) * 14) * s); c.quadraticCurveTo(x + i * 19 * s, y - 34 * s, x + i * 14 * s + 9 * s, y); c.closePath(); }, 0);
}
function bush(ctx, x, y, s, color) {
  const lumps = [[-128, 0, 74], [-62, -44, 80], [20, -58, 86], [96, -26, 80], [150, 10, 62]];
  for (const [dx, dy, r] of lumps) oval(ctx, color, x + dx * s, y + dy * s, r * s, r * s * 0.86, 0, 0);
  ctx.fillStyle = color; ctx.fillRect(x - 190 * s, y, 390 * s, 90 * s);
  halftone(ctx, 0.2, (c) => { for (const [dx, dy, r] of lumps) c.ellipse(x + dx * s, y + (dy + 26) * s, r * s, r * s * 0.7, 0, 0, 7); });
}

// How far an animal is out of hiding, and how far into its pose.
export function stateOf(visit, time, smile) {
  const up = Math.min(spring((time - visit.start) / 900), ease((visit.end - time) / 700));
  const pose = Math.min(ease((time - visit.poseStart + 120) / 240), ease((visit.poseEnd + 120 - time) / 240));
  return { up: clamp(up, 0, 1.15), pose: clamp(pose), t: time / 1000, smile: smile ? 1 : 0 };
}

export function viewAt(plan, time) {
  const { visits, owl } = plan;
  if (time >= owl.start - 300) return OWL_VIEW;
  let i = visits.findIndex((v) => time < v.end);
  if (i < 0) i = visits.length - 1;
  const to = SPOTS[visits[i].animal].view, from = i ? SPOTS[visits[i - 1].animal].view : [520, 300, 520];
  const k = ease((time - visits[i].start + 800) / 800);
  return to.map((v, j) => mix(from[j], v, k) + (j < 2 ? Math.sin(time / 700 + j * 2) * 5 : 0));
}

function owlState(plan, time, owl) {
  const { start, stareStart, stareEnd } = plan.owl, stare = clamp((time - stareStart) / (stareEnd - stareStart));
  const arrive = spring((time - start - 300) / 900);
  let lids = 0, smug = 0, fall = 0, near = ease(stare);
  if (owl.result === 'owl-wins') { near = ease(clamp(owl.heldMs / (stareEnd - stareStart))); smug = ease((time - owl.time) / 250); }
  if (owl.result === 'you-win') { const q = time - stareEnd - 600; lids = ease(q / 420); fall = ease((q - 900) / 800); near = 1 - ease((q - 500) / 500); }
  if (owl.result === 'no-camera') { lids = 1; near = 0; }
  return { arrive: clamp(arrive, 0, 1.12), near, lids, smug, fall, t: time / 1000 };
}

export function drawScene(ctx, { plan, time, smile = false, owl = { result: null }, frog = null }) {
  const k = plan ? (time < plan.owl.start - 700 ? 0.66 * time / (plan.owl.start - 700) : 0.66 + 0.16 * clamp((time - plan.owl.start + 700) / 1500)) : 0.12;
  const light = lightAt(k), t = time / 1000, sway = Math.sin(t * 1.1);
  const visit = plan?.visits.find((v) => time >= v.start && time < v.end);
  const spot = visit && SPOTS[visit.animal];
  const actor = (layer) => {
    if (spot?.layer !== layer) return;
    ctx.save(); ctx.translate(spot.x, spot.y); ctx.scale(spot.size ?? 1, spot.size ?? 1); cast[visit.animal](ctx, stateOf(visit, time, smile)); ctx.restore();
  };

  // sky in three printed bands
  ctx.fillStyle = light.sky[0]; ctx.fillRect(0, 0, W, H);
  shape(ctx, light.sky[1], wave(190, 16, 330, t * 0.03), 0);
  shape(ctx, light.sky[2], wave(330, 14, 280, 2 + t * 0.02), 0);
  const sunX = mix(1330, 1190, clamp(k)), sunY = mix(330, 120, Math.sin(clamp(k / 0.66) * Math.PI)) + (light.night ? -120 * light.night : 0);
  oval(ctx, light.sun, sunX, sunY, 74, 74, 0, 0);
  if (light.night > 0.4) { oval(ctx, light.sky[0], sunX - 30, sunY - 14, 62, 62, 0, 0); for (let i = 0; i < 34; i++) oval(ctx, '#f6f1d0', (i * 397) % W, (i * 173) % 420, 2 + (i % 3), 2 + (i % 3), 0, 0); }
  else for (const [x, y, s] of [[180, 150, 1], [760, 96, 0.8], [1500, 210, 0.7]]) for (const [dx, dy, r] of [[-54, 8, 34], [0, -8, 46], [56, 8, 36]]) oval(ctx, '#ffffffcc', ((x + dx * s + t * 6) % (W + 200)), y + dy * s, r * s * 1.3, r * s * 0.7, 0, 0);

  shape(ctx, light.far, FAR, 0); halftone(ctx, 0.13, FAR);
  acacia(ctx, 1010, 480, 0.8, light, sway); acacia(ctx, 170, 478, 0.55, light, sway);
  actor('hill');
  shape(ctx, light.mid, MID, 0); halftone(ctx, 0.1, wave(690, 20, 300, 2.4));
  acacia(ctx, 1480, 590, 1.35, light, sway);

  // pond, with its animals cut off at the water line
  oval(ctx, light.pond, 720, 690, 330, 62, 0, 0);
  if (spot?.layer === 'pond') {
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, 690); ctx.ellipse(720, 690, 330, 44, 0, 0, Math.PI); ctx.clip(); actor('pond'); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.ellipse(720, 690, 330, 62, 0, 0, 7); ctx.clip();
    ctx.globalAlpha = 0.82; ctx.fillStyle = light.pond; ctx.fillRect(380, 696, 700, 60); ctx.globalAlpha = 1;
    for (const r of [0, 1]) { const q = (t * 0.6 + r * 0.5) % 1; ctx.globalAlpha = 1 - q; stroke(ctx, '#e9fbff', 5, (c) => c.ellipse(spot.x, 700, 130 + q * 110, 14 + q * 12, 0, 0, 7)); } ctx.globalAlpha = 1;
    ctx.restore();
  }
  for (const [x, w] of [[560, 60], [880, 74], [700, 46]]) stroke(ctx, '#ffffff88', 5, (c) => { c.moveTo(x + sway * 4, 726); c.lineTo(x + w + sway * 4, 726); });
  for (const x of [404, 1030]) { for (const d of [-16, 0, 15]) { stroke(ctx, mixColor(light.front, INK, 0.35), 6, (c) => { c.moveTo(x + d, 712); c.quadraticCurveTo(x + d, 660, x + d * 1.5 + sway * 5, 616); }); oval(ctx, mixColor(light.front, INK, 0.55), x + d * 1.5 + sway * 5, 614, 8, 22, 0, 0); } }

  actor('bush');
  const green = mixColor('#2f8f5b', INK, light.night * 0.55);
  bush(ctx, 1200, 760, 0.95, green);
  shape(ctx, light.front, FRONT, 0);
  actor('mound');
  shape(ctx, mixColor(light.front, INK, 0.13), (c) => { c.moveTo(90, 850); c.quadraticCurveTo(150, 742, 330, 738); c.quadraticCurveTo(510, 742, 580, 850); c.closePath(); }, 0);
  actor('grass');
  for (const [x, s] of [[930, 1], [1010, 1.15], [1095, 1.1], [1175, 0.95]]) tuft(ctx, x, 812, s, mixColor(light.front, '#ffd23e', 0.25 * (1 - light.night)), sway);
  halftone(ctx, 0.12, wave(830, 12, 200, 1));
  for (const [x, s] of [[40, 1], [650, 0.6], [1400, 1], [1560, 1.2]]) tuft(ctx, x, 880, s, mixColor(light.front, INK, 0.25), sway);

  if (frog) {
    const s = frog.size ?? 1.35;
    shape(ctx, '#2f8f5b', (c) => c.ellipse(frog.x, frog.y + 6, 185 * s, 33 * s, 0, 0, 7), 6);
    ctx.save(); ctx.translate(frog.x, frog.y); ctx.scale(s, s); cast.frog(ctx, { ...frog, t }); ctx.restore();
  }

  if (plan && time > plan.owl.start - 100) {
    const o = owlState(plan, time, owl), s = mix(1, 3.5, o.near);
    ctx.save(); ctx.translate(800, mix(640, 1330, o.near) + (1 - o.arrive) * 500 - o.fall * 270); ctx.scale(s, s);
    stroke(ctx, INK, 42, (c) => { c.moveTo(-1200, 48); c.quadraticCurveTo(0, 10, 1200, 60); }); stroke(ctx, '#7a4a35', 30, (c) => { c.moveTo(-1200, 48); c.quadraticCurveTo(0, 10, 1200, 60); });
    cast.owl(ctx, o);
    ctx.restore();
  }
}

// Draws one album print. shot: { time, smile, owl? }
export function drawPrint(canvas, plan, shot) {
  const [x, y, w] = shot.owl ? OWL_VIEW : viewAt(plan, shot.time);
  const ctx = canvas.getContext('2d'), k = canvas.width / w;
  ctx.setTransform(k, 0, 0, k, -x * k, -y * k);
  drawScene(ctx, { plan, time: shot.time, smile: shot.smile, owl: shot.owl });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
export const viewHeight = (w) => w * RATIO;
