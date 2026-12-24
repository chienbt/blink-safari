// Small drawing helpers. Everything on screen is drawn in code, there are no picture files.
export const INK = '#1e2a56';
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
export const spring = (k) => { k = clamp(k); return 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; };
export const mixColor = (a, b, k) => {
  const n = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(mix(n(a, i), n(b, i), k)).toString(16).padStart(2, '0')).join('');
};

export function shape(ctx, fill, draw, line = 6) {
  ctx.beginPath(); draw(ctx);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (line) { ctx.lineWidth = line; ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.stroke(); }
}
export const oval = (ctx, fill, x, y, rx, ry = rx, turn = 0, line = 6) =>
  shape(ctx, fill, (c) => c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2), line);
export const stroke = (ctx, color, width, draw) => {
  ctx.beginPath(); draw(ctx); ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = color; ctx.stroke();
};

// open: 1 wide open, 0 closed. The closed eye is a happy curved line.
export function eye(ctx, x, y, r, { open = 1, dx = 0, dy = 0, lid = null, iris = null } = {}) {
  if (open < 0.12) { stroke(ctx, INK, Math.max(4, r * 0.28), (c) => c.arc(x, y - r * 0.25, r * 0.85, 0.35, Math.PI - 0.35)); return; }
  ctx.save();
  ctx.beginPath(); ctx.ellipse(x, y, r, r, 0, 0, 7); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.clip();
  if (iris) { ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, 7); ctx.fillStyle = iris; ctx.fill(); }
  ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, r * 0.52, 0, 7); ctx.fillStyle = INK; ctx.fill();
  ctx.beginPath(); ctx.arc(x + dx * r - r * 0.18, y + dy * r - r * 0.2, r * 0.16, 0, 7); ctx.fillStyle = '#ffffff'; ctx.fill();
  if (open < 1 && lid) {
    ctx.fillStyle = lid; ctx.fillRect(x - r, y - r, r * 2, r * 2 * (1 - open));
    ctx.fillStyle = INK; ctx.fillRect(x - r, y - r + r * 2 * (1 - open) - r * 0.07, r * 2, r * 0.14);
  }
  ctx.restore();
  shape(ctx, null, (c) => c.arc(x, y, r, 0, 7), Math.max(4, r * 0.14));
}

// A closed mouth that turns into a grin when the player smiles.
export function mouth(ctx, x, y, w, smile) {
  if (smile > 0.5) {
    shape(ctx, '#f2555a', (c) => { c.moveTo(x - w, y - w * 0.1); c.quadraticCurveTo(x, y + w * 1.5, x + w, y - w * 0.1); c.closePath(); }, 5);
  } else {
    stroke(ctx, INK, 5, (c) => { c.moveTo(x - w * 0.6, y); c.quadraticCurveTo(x, y + w * 0.35, x + w * 0.6, y); });
  }
}

let dots = null;
export function halftone(ctx, alpha, draw) {
  if (!dots) {
    const tile = new OffscreenCanvas(18, 18), c = tile.getContext('2d');
    c.fillStyle = INK;
    for (const [x, y] of [[4.5, 4.5], [13.5, 13.5]]) { c.beginPath(); c.arc(x, y, 2.7, 0, 7); c.fill(); }
    dots = tile;
  }
  ctx.save(); ctx.beginPath(); draw(ctx); ctx.clip();
  ctx.globalAlpha = alpha; ctx.fillStyle = ctx.createPattern(dots, 'repeat'); ctx.fillRect(-200, -200, 2000, 1300);
  ctx.restore();
}
