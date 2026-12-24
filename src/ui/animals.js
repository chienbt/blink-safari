// The cast. Every animal is a function of its state only, so a photo of any past moment
// can be drawn again exactly. Origin: bottom centre. `up` 0..1 out of hiding, `pose` 0..1.
import { INK, clamp, ease, eye, mix, mouth, oval, shape, spring, stroke } from './paint.js';

export function giraffe(ctx, { up, pose, t, smile }) {
  ctx.save(); ctx.translate(0, (1 - up) * 640); ctx.rotate(Math.sin(t * 1.3) * 0.02 + pose * -0.05);
  const hide = '#ffc83d', spot = '#c9691f';
  const neck = (c) => { c.moveTo(-74, 60); c.quadraticCurveTo(-48, -160, -44, -380); c.lineTo(44, -380); c.quadraticCurveTo(48, -160, 74, 60); c.closePath(); };
  shape(ctx, hide, neck);
  ctx.save(); ctx.beginPath(); neck(ctx); ctx.clip();
  for (const [x, y, r] of [[-30, -300, 24], [26, -260, 28], [-22, -205, 27], [36, -170, 22], [-40, -110, 30], [22, -80, 32], [-20, -10, 30], [50, 0, 26]]) {
    shape(ctx, spot, (c) => { for (let i = 0; i < 6; i++) { const a = i * 1.047 + x, q = r * (0.85 + 0.25 * Math.sin(i * 3 + y)); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); }, 0);
  }
  ctx.restore();
  ctx.translate(0, -400); ctx.rotate(pose * 0.16);
  for (const s of [-1, 1]) {
    shape(ctx, hide, (c) => { c.moveTo(s * 50, -58); c.quadraticCurveTo(s * 130, -100, s * 142, -48); c.quadraticCurveTo(s * 100, -20, s * 54, -30); c.closePath(); });
    stroke(ctx, INK, 22, (c) => { c.moveTo(s * 24, -86); c.lineTo(s * 30, -142); });
    stroke(ctx, hide, 11, (c) => { c.moveTo(s * 24, -86); c.lineTo(s * 30, -138); });
    oval(ctx, spot, s * 31, -148, 16);
  }
  shape(ctx, hide, (c) => { c.moveTo(-72, -60); c.quadraticCurveTo(0, -130, 72, -60); c.quadraticCurveTo(70, 20, 56, 60); c.lineTo(-56, 60); c.quadraticCurveTo(-70, 20, -72, -60); });
  oval(ctx, '#ffe7a8', 0, 66, 78, 52);
  const cross = pose * 0.42;
  eye(ctx, -42, -32, 25, { dx: cross, dy: 0.1 + pose * 0.35 }); eye(ctx, 42, -32, 25, { dx: -cross, dy: 0.1 + pose * 0.35 });
  for (const s of [-1, 1]) oval(ctx, INK, s * 26, 44, 6, 9, s * 0.4, 0);
  if (pose > 0.15) { // tongue goes up its own nose
    const k = pose, wag = Math.sin(t * 9) * 8 * pose;
    stroke(ctx, INK, 36, (c) => { c.moveTo(6, 88); c.bezierCurveTo(60, 140, 128 * k + wag, 60, 34 * k, 40); });
    stroke(ctx, '#e0588d', 25, (c) => { c.moveTo(6, 88); c.bezierCurveTo(60, 140, 128 * k + wag, 60, 34 * k, 40); });
  }
  mouth(ctx, 0, 84, 30, smile);
  ctx.restore();
}

export function hippo(ctx, { up, pose, t, smile }) {
  ctx.save(); ctx.translate(0, (1 - up) * 330 + Math.sin(t * 1.6) * 5);
  const skin = '#9d83c4', pale = '#c9b3e3', gape = ease(pose);
  for (const s of [-1, 1]) { oval(ctx, skin, s * 104, -262 - gape * 40, 26, 30, s * 0.5); oval(ctx, '#e58fae', s * 104, -260 - gape * 40, 11, 14, s * 0.5, 0); }
  shape(ctx, skin, (c) => { c.moveTo(-190, 40); c.bezierCurveTo(-210, -200, -130, -290, 0, -290 - gape * 30); c.bezierCurveTo(130, -290, 210, -200, 190, 40); c.closePath(); });
  if (gape > 0.05) {
    const h = gape * 190;
    shape(ctx, pale, (c) => c.roundRect(-168, -30 - h * 0.2, 336, 110, 60));                  // lower jaw
    shape(ctx, '#c93f56', (c) => c.roundRect(-140, -96 - h * 0.55, 280, 90 + h * 0.62, 50));  // the inside
    oval(ctx, '#f28a9b', 0, -20, 96, 40 * gape, 0, 0);
    for (const s of [-1, 1]) shape(ctx, '#fffdf0', (c) => c.roundRect(s * 92 - 17, -66, 34, 58 * gape, 10));
    if (gape > 0.6) bird(ctx, 0, -62, 1, t);
  }
  const lift = gape * 118;
  oval(ctx, pale, 0, -96 - lift, 168, 74);
  for (const s of [-1, 1]) oval(ctx, INK, s * 62, -124 - lift, 13, 17, s * 0.3, 0);
  eye(ctx, -78, -212 - gape * 36, 25, { open: 1 - gape * 0.9, lid: skin, dy: 0.2 }); eye(ctx, 78, -212 - gape * 36, 25, { open: 1 - gape * 0.9, lid: skin, dy: 0.2 });
  if (gape < 0.3) mouth(ctx, 0, -72, 62, smile);
  ctx.restore();
}

function bird(ctx, x, y, s, t) {
  ctx.save(); ctx.translate(x, y + Math.abs(Math.sin(t * 7)) * -6); ctx.scale(s, s);
  for (const k of [-1, 1]) stroke(ctx, INK, 5, (c) => { c.moveTo(k * 9, 20); c.lineTo(k * 9, 40); });
  oval(ctx, '#ffd23e', 0, 0, 31, 27);
  shape(ctx, '#f2555a', (c) => { c.moveTo(-7, 2); c.lineTo(0, 15); c.lineTo(7, 2); c.closePath(); }, 4);
  eye(ctx, -12, -7, 7); eye(ctx, 12, -7, 7);
  ctx.restore();
}

export function meerkats(ctx, { up, pose, t, smile }) {
  [[-122, 0.86, 0.12], [122, 0.8, 0.24], [0, 1.06, 0]].forEach(([x, size, wait], i) => {
    const rise = spring((up - wait) / (1 - wait));
    ctx.save(); ctx.translate(x, 26 + (1 - clamp(rise, 0, 1.1)) * 330); ctx.scale(size, size); ctx.rotate(Math.sin(t * 2 + i * 2) * 0.03);
    const fur = ['#d99a55', '#cc8a48', '#e6ab63'][i];
    shape(ctx, fur, (c) => { c.moveTo(-54, 30); c.quadraticCurveTo(-60, -140, -34, -190); c.lineTo(34, -190); c.quadraticCurveTo(60, -140, 54, 30); c.closePath(); });
    oval(ctx, '#fbe0b5', 0, -62, 30, 66, 0, 0);
    for (const s of [-1, 1]) oval(ctx, INK, s * 48, -238, 13, 15, 0, 0);
    oval(ctx, fur, 0, -226, 56, 50);
    for (const s of [-1, 1]) oval(ctx, '#7c4a24', s * 23, -232, 20, 17, s * 0.4, 0);
    eye(ctx, -22, -232, 12); eye(ctx, 22, -232, 12);
    oval(ctx, '#fbe0b5', 0, -204, 23, 17, 0, 4); oval(ctx, INK, 0, -212, 9, 6, 0, 0);
    if (smile > 0.5) mouth(ctx, 0, -200, 13, 1);
    const lift = ease(pose);                                     // now they photograph you
    const hy = mix(-90, -206, lift);
    for (const s of [-1, 1]) {
      stroke(ctx, INK, 25, (c) => { c.moveTo(s * 40, -128); c.quadraticCurveTo(s * 74, -110 - lift * 40, s * 32, hy + 16); });
      stroke(ctx, fur, 14, (c) => { c.moveTo(s * 40, -128); c.quadraticCurveTo(s * 74, -110 - lift * 40, s * 32, hy + 16); });
    }
    if (lift > 0.02) {
      ctx.save(); ctx.translate(0, hy); ctx.scale(Math.max(0.2, lift), Math.max(0.2, lift));
      shape(ctx, '#f2555a', (c) => { c.roundRect(-46, -26, 92, 58, 12); }); shape(ctx, '#f2555a', (c) => c.roundRect(-18, -40, 36, 16, 5));
      oval(ctx, '#ffffff', 0, 4, 22); oval(ctx, '#12808a', 0, 4, 12, 12, 0, 0);
      oval(ctx, '#ffd23e', 32, -12, 6, 6, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  });
}

export function elephant(ctx, { up, pose, t, smile }) {
  ctx.save(); ctx.translate(0, (1 - up) * 430);
  const skin = '#6fa8c9', flap = Math.sin(t * 2.2) * 0.05 + pose * 0.12;
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * 80, -200); ctx.rotate(s * flap);
    shape(ctx, skin, (c) => { c.moveTo(0, -70); c.bezierCurveTo(s * 170, -130, s * 200, 60, s * 92, 104); c.bezierCurveTo(s * 40, 116, s * 4, 60, 0, 40); c.closePath(); });
    shape(ctx, '#f7a8b8', (c) => { c.moveTo(s * 22, -44); c.bezierCurveTo(s * 130, -84, s * 150, 40, s * 82, 70); c.bezierCurveTo(s * 46, 74, s * 24, 40, s * 22, -44); }, 0);
    ctx.restore();
  }
  shape(ctx, skin, (c) => { c.moveTo(-112, 60); c.bezierCurveTo(-140, -180, -110, -300, 0, -300); c.bezierCurveTo(110, -300, 140, -180, 112, 60); c.closePath(); });
  const lift = ease(pose), hose = (c) => {
    c.moveTo(0, -150);
    c.bezierCurveTo(mix(4, 60, lift), mix(-60, -60, lift), mix(-10, 190, lift), mix(-20, -110, lift), mix(28 + Math.sin(t * 2) * 10, 150, lift), mix(20, -330, lift));
  };
  if (lift > 0.5) fountain(ctx, 150, -345, t, (lift - 0.5) * 2);
  mouth(ctx, -4, -96, 40, smile);
  stroke(ctx, INK, 72, hose); stroke(ctx, skin, 59, hose);
  for (const s of [-1, 1]) shape(ctx, '#fffdf0', (c) => { c.moveTo(s * 52, -118); c.quadraticCurveTo(s * 66, -60, s * 92, -58); c.quadraticCurveTo(s * 88, -96, s * 80, -126); c.closePath(); });
  eye(ctx, -58, -206, 22, { dx: 0.15 * lift, dy: -0.3 * lift }); eye(ctx, 58, -206, 22, { dx: 0.15 * lift, dy: -0.3 * lift });
  ctx.restore();
}

function fountain(ctx, x, y, t, k) {
  const top = y - 118 * k;
  for (const s of [-1, 0, 1]) stroke(ctx, '#e9fbff', 20, (c) => { c.moveTo(x, y); c.quadraticCurveTo(x + s * 26, top - 20, x + s * 84 * k, y + 20); });
  for (let i = 0; i < 9; i++) { const q = (t * 1.6 + i / 9) % 1, s = (i % 3) - 1; oval(ctx, '#e9fbff', x + s * 92 * q * k, top + 130 * q * q, 7, 9, 0, 0); }
  ctx.save(); ctx.translate(x, top - 8 + Math.sin(t * 8) * 8); ctx.rotate(Math.sin(t * 5) * 0.12);   // the duck did not plan this
  shape(ctx, '#ffffff', (c) => { c.moveTo(-54, -18); c.quadraticCurveTo(-30, 26, 14, 20); c.quadraticCurveTo(48, 14, 38, -22); c.quadraticCurveTo(0, -4, -54, -18); });
  oval(ctx, '#2f9e6e', 32, -44, 25); eye(ctx, 36, -50, 8);
  shape(ctx, '#ffb000', (c) => { c.moveTo(54, -46); c.lineTo(82, -38); c.lineTo(54, -31); c.closePath(); }, 4);
  ctx.restore();
}

export function flamingo(ctx, { up, pose, t, smile }) {
  const pink = '#ff7fa0', deep = '#e94f7c', flip = ease(pose);
  ctx.save(); ctx.translate(0, (1 - up) * 470);
  if (flip < 0.5) {
    ctx.translate(0, flip * 700);
    stroke(ctx, INK, 15, (c) => { c.moveTo(-6, -190); c.lineTo(-6, 40); }); stroke(ctx, deep, 7, (c) => { c.moveTo(-6, -190); c.lineTo(-6, 40); });
    stroke(ctx, INK, 15, (c) => { c.moveTo(22, -190); c.lineTo(66, -120); c.lineTo(4, -84); }); stroke(ctx, deep, 7, (c) => { c.moveTo(22, -190); c.lineTo(66, -120); c.lineTo(4, -84); });
    const s = Math.sin(t * 1.7) * 7;
    const neck = (c) => { c.moveTo(-60, -236); c.bezierCurveTo(-190, -260, -60, -380, -96 + s, -440); };
    stroke(ctx, INK, 48, neck); stroke(ctx, pink, 35, neck);
    shape(ctx, pink, (c) => { c.moveTo(-92, -232); c.bezierCurveTo(-70, -320, 60, -310, 128, -252); c.bezierCurveTo(70, -170, -60, -160, -92, -232); });
    shape(ctx, deep, (c) => { c.moveTo(-22, -248); c.quadraticCurveTo(50, -290, 104, -248); c.quadraticCurveTo(40, -196, -22, -248); }, 0);
    oval(ctx, pink, -104 + s, -450, 40, 35);
    shape(ctx, '#fff3e0', (c) => { c.moveTo(-134 + s, -470); c.quadraticCurveTo(-206 + s, -458, -186 + s, -404); c.quadraticCurveTo(-164 + s, -424, -132 + s, -432); c.closePath(); });
    shape(ctx, INK, (c) => { c.moveTo(-191 + s, -428); c.quadraticCurveTo(-192 + s, -410, -186 + s, -404); c.quadraticCurveTo(-176 + s, -414, -168 + s, -420); c.closePath(); }, 0);
    eye(ctx, -110 + s, -458, 13); if (smile > 0.5) stroke(ctx, INK, 4, (c) => c.arc(-104 + s, -440, 14, 0.2, 1.6));
  } else {
    const k = (flip - 0.5) * 2, kick = Math.sin(t * 8) * 16;       // head down, legs up, snorkel on
    ctx.translate(0, (1 - k) * 260);
    for (const [x, d] of [[-34, 1], [30, -1]]) {
      const leg = (c) => { c.moveTo(x, -70); c.lineTo(x + d * kick, -190); c.lineTo(x + d * kick * 2 - 14, -292); };
      stroke(ctx, INK, 16, leg); stroke(ctx, deep, 8, leg);
      shape(ctx, deep, (c) => { const fx = x + d * kick * 2 - 14; c.moveTo(fx, -286); c.lineTo(fx - 46, -318); c.lineTo(fx - 20, -326); c.lineTo(fx + 8, -340); c.closePath(); }, 5);
    }
    shape(ctx, pink, (c) => { c.moveTo(-112, 30); c.bezierCurveTo(-120, -110, 116, -120, 110, 30); c.closePath(); });
    shape(ctx, deep, (c) => { c.moveTo(-20, -84); c.lineTo(-2, -128); c.lineTo(14, -90); c.lineTo(36, -122); c.lineTo(40, -78); c.closePath(); }, 5);
    ctx.save(); ctx.translate(-190, 6); ctx.scale(-1, 1);
    stroke(ctx, INK, 22, (c) => { c.moveTo(38, 10); c.quadraticCurveTo(64, -10, 60, -104); }); stroke(ctx, '#ffb000', 11, (c) => { c.moveTo(38, 10); c.quadraticCurveTo(64, -10, 60, -104); });
    oval(ctx, pink, 0, -12, 46, 42); shape(ctx, '#bfeef2', (c) => c.roundRect(-40, -38, 80, 36, 14));
    eye(ctx, -17, -21, 11); eye(ctx, 17, -21, 11);
    ctx.restore();
  }
  ctx.restore();
}

export function lion(ctx, { up, pose, t, smile }) {
  ctx.save(); ctx.translate(0, (1 - up) * 430 - 170);
  const wind = ease(pose), rust = '#c8501e', gold = '#ffbe3b';
  for (const [n, r, len, col] of [[17, 128, 62, rust], [15, 104, 46, '#e9762b']]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, w = Math.sin(t * 7 + i) * 0.1 * wind;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      const reach = len + wind * 74 * (0.7 + 0.3 * Math.sin(t * 5 + i * 1.7));
      const dir = Math.atan2(Math.sin(a) * (1 - wind * 0.55) - wind * 0.14, Math.cos(a) * (1 - wind * 0.4) + wind * 0.95) + w;
      const tx = x + Math.cos(dir) * reach, ty = y + Math.sin(dir) * reach, px = -Math.sin(a) * 34, py = Math.cos(a) * 34;
      shape(ctx, col, (c) => { c.moveTo(x + px, y + py); c.quadraticCurveTo(x + Math.cos(dir) * reach * 0.6 + px * 0.6, y + Math.sin(dir) * reach * 0.6 + py * 0.6, tx, ty); c.quadraticCurveTo(x + Math.cos(dir) * reach * 0.5 - px * 0.7, y + Math.sin(dir) * reach * 0.5 - py * 0.7, x - px, y - py); c.closePath(); }, 5);
    }
    oval(ctx, col, 0, 0, r, r, 0, 0);
  }
  for (const s of [-1, 1]) { oval(ctx, gold, s * 78, -80, 28); oval(ctx, '#f7a8b8', s * 78, -80, 13, 13, 0, 0); }
  shape(ctx, gold, (c) => { c.moveTo(-100, -20); c.bezierCurveTo(-100, -120, 100, -120, 100, -20); c.bezierCurveTo(98, 60, 50, 104, 0, 104); c.bezierCurveTo(-50, 104, -98, 60, -100, -20); });
  eye(ctx, -42, -26, 21, { open: 1 - wind, lid: gold }); eye(ctx, 42, -26, 21, { open: 1 - wind, lid: gold });
  for (const s of [-1, 1]) oval(ctx, '#fff0c9', s * 25, 42, 31, 26, 0, 0);
  shape(ctx, INK, (c) => { c.moveTo(-19, 10); c.lineTo(19, 10); c.quadraticCurveTo(12, 30, 0, 32); c.quadraticCurveTo(-12, 30, -19, 10); }, 0);
  if (smile > 0.5) mouth(ctx, 0, 50, 36, 1);
  else stroke(ctx, INK, 5, (c) => { c.moveTo(-34, 46); c.quadraticCurveTo(-17, 64, 0, 34); c.quadraticCurveTo(17, 64, 34, 46); });
  if (wind > 0.5) for (let i = 0; i < 4; i++) {                    // hair advert sparkle
    const q = (t * 0.9 + i * 0.27) % 1, x = [-150, 190, 60, 262][i], y = [-120, -150, -196, -10][i], s = Math.sin(q * Math.PI) * 26;
    if (s < 6) continue;
    shape(ctx, '#ffffff', (c) => { for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4, r = j % 2 ? s * 0.28 : s; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); }, 3);
  }
  ctx.restore();
}

// lids 0 wide open .. 1 closed, smug 0..1, fall 0..1
export function owl(ctx, { lids = 0, smug = 0, fall = 0, t = 0 }) {
  const brown = '#a8683a', cream = '#f7dcae';
  ctx.save();
  ctx.rotate(-fall * Math.PI * 1.02);                    // still holding on, but the other way up
  for (const s of [-1, 1]) for (const d of [-14, 0, 14]) stroke(ctx, '#ffb000', 11, (c) => { c.moveTo(s * 44 + d * 0.5, -8); c.lineTo(s * 44 + d * 1.5, 18); });
  shape(ctx, brown, (c) => { c.moveTo(-122, -26); c.bezierCurveTo(-160, -200, -140, -300, -128, -386); c.quadraticCurveTo(-84, -352, -50, -350); c.lineTo(50, -350); c.quadraticCurveTo(84, -352, 128, -386); c.bezierCurveTo(140, -300, 160, -200, 122, -26); c.quadraticCurveTo(0, 26, -122, -26); });
  oval(ctx, cream, 0, -92, 82, 86, 0, 0);
  for (let r = 0; r < 3; r++) for (let i = -1; i <= 1; i++) stroke(ctx, brown, 7, (c) => c.arc(i * 42 + (r % 2) * 18 - 8, -130 + r * 38, 13, 0.3, Math.PI - 0.3));
  for (const s of [-1, 1]) shape(ctx, '#8a4f28', (c) => { c.moveTo(s * 130, -210); c.quadraticCurveTo(s * 176, -90, s * 92, -26); c.quadraticCurveTo(s * 96, -120, s * 130, -210); });
  for (const s of [-1, 1]) oval(ctx, cream, s * 59, -258, 68, 68, 0, 0);
  for (const s of [-1, 1]) eye(ctx, s * 59, -258, 52, { open: 1 - Math.max(lids, smug * 0.42), lid: brown, iris: '#ffc21f', dy: smug * 0.12, dx: Math.sin(t * 40) * 0.012 });
  shape(ctx, '#ffb000', (c) => { c.moveTo(-17, -226); c.lineTo(17, -226); c.lineTo(0, -184); c.closePath(); });
  if (smug > 0.3) { stroke(ctx, INK, 7, (c) => { c.moveTo(-34, -172); c.quadraticCurveTo(12, -146, 46, -184); }); }
  for (const s of [-1, 1]) stroke(ctx, INK, 13, (c) => { c.moveTo(s * 20, -318 + smug * 6); c.lineTo(s * 104, -334 - (s > 0 ? smug * 22 : 0)); });
  ctx.restore();
}

// Warm-up companion: closes its eyes exactly when the player does.
export function frog(ctx, { closed, smile, t }) {
  const green = '#43b36c', pale = '#c9f0b8', y = Math.sin(t * 2) * 3;
  ctx.save(); ctx.translate(0, y);
  for (const s of [-1, 1]) { shape(ctx, green, (c) => { c.moveTo(s * 80, 0); c.bezierCurveTo(s * 220, -10, s * 210, -130, s * 110, -120); c.closePath(); }); oval(ctx, green, s * 104, 2, 52, 17); }
  shape(ctx, green, (c) => { c.moveTo(-124, 4); c.bezierCurveTo(-160, -160, -90, -210, 0, -210); c.bezierCurveTo(90, -210, 160, -160, 124, 4); c.closePath(); });
  oval(ctx, pale, 0, -52, 84, 56, 0, 0);
  for (const s of [-1, 1]) { oval(ctx, green, s * 72, -224, 54, 52); eye(ctx, s * 72, -228, 36, { open: closed ? 0 : 1, lid: green, dy: 0.05 }); }
  if (smile > 0.5) mouth(ctx, 0, -144, 66, 1);
  else stroke(ctx, INK, 6, (c) => { c.moveTo(-74, -140); c.quadraticCurveTo(0, -104, 74, -140); });
  for (const s of [-1, 1]) oval(ctx, '#f7a8b8', s * 104, -138, 17, 11, 0, 0);
  ctx.restore();
}
