// Alle Texturen werden zur Laufzeit auf <canvas> gemalt – keine Bilddateien nötig.
import * as THREE from 'three';
import { fbm, valueNoise, mulberry32, clamp } from './util.js';

export const FONTS = {
  script: '"Pinyon Script", cursive',
  fell: '"IM Fell English", serif',
  fellSC: '"IM Fell English SC", serif',
  serif: '"Cormorant Garamond", serif',
};

let maxAniso = 4;
export function setMaxAnisotropy(v) { maxAniso = v; }

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function toTexture(c, { repeat = null, srgb = true, aniso = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  if (aniso) t.anisotropy = Math.min(8, maxAniso);
  t.needsUpdate = true;
  return t;
}

// Pixelweise füllen. fn(x, y, out) schreibt r,g,b (0..255) in out.
function fillPixels(c, fn) {
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(c.width, c.height);
  const d = img.data;
  const out = [0, 0, 0];
  let i = 0;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      fn(x, y, out);
      d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]; d[i + 3] = 255;
      i += 4;
    }
  }
  ctx.putImageData(img, 0, 0);
  return ctx;
}

// Weiches Rauschen auf kleiner Leinwand, hochskaliert darübergelegt (günstig).
function overlayNoise(ctx, w, h, { scale = 4, alpha = 0.12, seed = 1, mode = 'multiply', freq = 6, octaves = 4, period = 0 } = {}) {
  const sw = Math.max(8, Math.round(w / scale)), sh = Math.max(8, Math.round(h / scale));
  const n = canvas(sw, sh);
  fillPixels(n, (x, y, o) => {
    const v = fbm((x / sw) * freq, (y / sh) * freq * (sh / sw), { octaves, seed, period: period ? freq : 0 });
    const g = clamp(v * 255, 0, 255);
    o[0] = o[1] = o[2] = g;
  });
  ctx.save();
  ctx.globalCompositeOperation = mode;
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(n, 0, 0, w, h);
  ctx.restore();
}

function grain(ctx, w, h, amount = 10, seed = 3) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const r = mulberry32(seed);
  for (let i = 0; i < d.length; i += 4) {
    const g = (r() - 0.5) * amount;
    d[i] += g; d[i + 1] += g; d[i + 2] += g;
  }
  ctx.putImageData(img, 0, 0);
}

// ============================================================================ Holzboden
export function woodFloorTexture() {
  const W = 1024, H = 1024, rows = 8, rowH = H / rows;
  const c = canvas(W, H);
  const rnd = mulberry32(42);
  const planks = [];
  for (let r = 0; r < rows; r++) {
    const joint = Math.floor(rnd() * W);
    const tone = [rnd(), rnd()];
    planks.push({ joint, tone, seed: Math.floor(rnd() * 1000) });
  }
  fillPixels(c, (x, y, o) => {
    const row = Math.floor(y / rowH);
    const p = planks[row];
    const seg = ((x - p.joint + W) % W) < W / 2 ? 0 : 1;
    const tone = p.tone[seg];
    const ly = (y % rowH) / rowH;
    const n = fbm((x / W) * 4, ly * 3 + row * 7 + seg * 13, { octaves: 3, seed: p.seed, period: 4 });
    const lines = Math.sin((ly * 18 + n * 9) * Math.PI);
    const g = 0.72 + 0.18 * n + 0.1 * lines * lines;
    let rr = (58 + tone * 26) * g, gg = (33 + tone * 14) * g, bb = (19 + tone * 8) * g;
    // Fugen
    const edge = Math.min(y % rowH, rowH - (y % rowH));
    const jd = Math.min(Math.abs(x - p.joint), Math.abs(x - ((p.joint + W / 2) % W)), W - Math.abs(x - p.joint));
    if (edge < 1.5 || jd < 1.2) { rr *= 0.35; gg *= 0.35; bb *= 0.35; }
    else if (edge < 4) { rr *= 0.8; gg *= 0.8; bb *= 0.8; }
    o[0] = rr; o[1] = gg; o[2] = bb;
  });
  return c;
}

// ============================================================================ Dunkles Mahagoni
export function mahoganyTexture(size = 512, seed = 7, base = [74, 30, 18]) {
  const c = canvas(size, size);
  fillPixels(c, (x, y, o) => {
    const u = x / size, v = y / size;
    const n = fbm(u * 3, v * 1.5, { octaves: 4, seed, period: 3 });
    const fig = Math.sin((u * 26 + n * 7) * Math.PI);
    const g = 0.7 + 0.25 * n + 0.08 * fig;
    o[0] = base[0] * g; o[1] = base[1] * g; o[2] = base[2] * g;
  });
  return c;
}

// ============================================================================ Damast-Motiv
function damaskMotif(ctx, cx, cy, s, fill, cut) {
  ctx.save();
  ctx.translate(cx, cy);
  for (const sx of [1, -1]) {
    ctx.save();
    ctx.scale(sx, 1);
    // äußere Silhouette
    ctx.beginPath();
    ctx.moveTo(0, -0.52 * s);
    ctx.bezierCurveTo(0.08 * s, -0.42 * s, 0.3 * s, -0.36 * s, 0.3 * s, -0.16 * s);
    ctx.bezierCurveTo(0.3 * s, -0.02 * s, 0.16 * s, 0.0, 0.2 * s, 0.14 * s);
    ctx.bezierCurveTo(0.26 * s, 0.3 * s, 0.4 * s, 0.32 * s, 0.34 * s, 0.42 * s);
    ctx.bezierCurveTo(0.26 * s, 0.52 * s, 0.1 * s, 0.44 * s, 0, 0.54 * s);
    ctx.lineTo(0, -0.52 * s);
    ctx.fillStyle = fill;
    ctx.fill();
    // innere Aussparung
    ctx.beginPath();
    ctx.moveTo(0, -0.36 * s);
    ctx.bezierCurveTo(0.06 * s, -0.3 * s, 0.2 * s, -0.26 * s, 0.2 * s, -0.14 * s);
    ctx.bezierCurveTo(0.2 * s, -0.04 * s, 0.08 * s, 0.02 * s, 0.1 * s, 0.14 * s);
    ctx.bezierCurveTo(0.12 * s, 0.26 * s, 0.22 * s, 0.3 * s, 0.18 * s, 0.36 * s);
    ctx.bezierCurveTo(0.12 * s, 0.4 * s, 0.04 * s, 0.36 * s, 0, 0.4 * s);
    ctx.closePath();
    ctx.fillStyle = cut;
    ctx.fill();
    // Ranken
    ctx.strokeStyle = fill;
    ctx.lineWidth = s * 0.022;
    ctx.beginPath();
    ctx.moveTo(0.02 * s, 0.25 * s);
    ctx.bezierCurveTo(0.12 * s, 0.18 * s, 0.14 * s, 0.02 * s, 0.06 * s, -0.04 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0.07 * s, -0.12 * s, 0.05 * s, Math.PI * 0.5, Math.PI * 2.2);
    ctx.stroke();
    // Blattpaar
    ctx.beginPath();
    ctx.ellipse(0.06 * s, 0.1 * s, 0.022 * s, 0.07 * s, -0.5, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  }
  // Mittelachse + Lilie
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(0, -0.2 * s, 0.03 * s, 0.1 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0.02 * s, 0.045 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0.22 * s, 0.025 * s, 0.08 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function damaskTile(size, bg, fill, cut, seed) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  const s = size * 0.52;
  for (const [x, y] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]]) {
    damaskMotif(ctx, x * size, y * size, s, fill, cut);
  }
  // kleine Zwischenrosetten
  ctx.fillStyle = fill;
  for (const [x, y] of [[0.5, 0], [0, 0.5], [1, 0.5], [0.5, 1]]) {
    ctx.save();
    ctx.translate(x * size, y * size);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, size * 0.035, size * 0.012, size * 0.03, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  overlayNoise(ctx, size, size, { alpha: 0.25, seed, freq: 5, period: true });
  grain(ctx, size, size, 8, seed);
  return c;
}

export function wallpaperTexture() {
  return damaskTile(512, '#1a2a20', 'rgba(176, 150, 92, 0.17)', '#1a2a20', 11);
}

export function tableclothTexture() {
  return damaskTile(512, '#e9e1cf', 'rgba(255, 252, 240, 0.55)', '#e6ddc9', 5);
}

// ============================================================================ Marmor (schwarz, gold geädert)
export function marbleTexture(size = 512) {
  const c = canvas(size, size);
  fillPixels(c, (x, y, o) => {
    const u = x / size, v = y / size;
    const n = fbm(u * 3, v * 3, { octaves: 5, seed: 3, period: 3 });
    const veinA = 1 - Math.abs(Math.sin((u * 2 + v * 1 + n * 3.5) * Math.PI * 2));
    const veinB = 1 - Math.abs(Math.sin((u * -1 + v * 3 + n * 2.2) * Math.PI * 2));
    const vein = Math.pow(veinA, 28) * 0.9 + Math.pow(veinB, 40) * 0.5;
    const base = 22 + n * 22;
    o[0] = base + vein * 150;
    o[1] = base * 0.95 + vein * 125;
    o[2] = base * 0.92 + vein * 90;
  });
  return c;
}

// ============================================================================ Kaminziegel (verrußt)
export function brickTexture() {
  const W = 512, H = 512, bw = 128, bh = 44, m = 5;
  const c = canvas(W, H);
  const rnd = mulberry32(9);
  const tones = Array.from({ length: 200 }, () => 0.7 + rnd() * 0.5);
  fillPixels(c, (x, y, o) => {
    const row = Math.floor(y / bh);
    const off = row % 2 ? bw / 2 : 0;
    const col = Math.floor((x + off) / bw);
    const lx = (x + off) % bw, ly = y % bh;
    const mortar = lx < m || ly < m;
    const n = fbm(x / 40, y / 40, { octaves: 3, seed: 2 });
    const soot = Math.pow(1 - y / H, 1.4) * 0.85;
    let r, g, b;
    if (mortar) { r = 40; g = 36; b = 32; }
    else {
      const t = tones[(row * 7 + col) % tones.length];
      r = 88 * t; g = 42 * t; b = 30 * t;
    }
    const k = (0.7 + n * 0.5) * (1 - soot);
    o[0] = r * k; o[1] = g * k; o[2] = b * k;
  });
  return c;
}

// ============================================================================ Papier
export function paperCanvas(w, h, { color = '#efe4cb', seed = 4, edge = 0.18, fibers = true } = {}) {
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  overlayNoise(ctx, w, h, { scale: 6, alpha: 0.18, seed, freq: 5 });
  overlayNoise(ctx, w, h, { scale: 2, alpha: 0.07, seed: seed + 9, freq: 40, octaves: 2 });
  if (fibers) {
    const r = mulberry32(seed);
    ctx.lineCap = 'round';
    for (let i = 0; i < (w * h) / 900; i++) {
      const x = r() * w, y = r() * h, a = r() * Math.PI, l = 3 + r() * 10;
      ctx.strokeStyle = r() > 0.5 ? 'rgba(120, 90, 50, 0.07)' : 'rgba(255, 255, 240, 0.1)';
      ctx.lineWidth = 0.6 + r() * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
  }
  if (edge > 0) {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.56);
    g.addColorStop(0, 'rgba(110, 70, 30, 0)');
    g.addColorStop(1, `rgba(110, 70, 30, ${edge})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  return c;
}

// Text mit Sperrung (canvas.letterSpacing ist nicht überall verfügbar)
function spacedText(ctx, text, x, y, spacing) {
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cx = x - total / 2;
  const align = ctx.textAlign;
  ctx.textAlign = 'left';
  chars.forEach((ch, i) => {
    ctx.fillText(ch, cx, y);
    cx += widths[i] + spacing;
  });
  ctx.textAlign = align;
  return total;
}

function wrapLines(ctx, text, maxW) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function fitFont(ctx, text, family, maxSize, maxW, style = '') {
  let size = maxSize;
  do {
    ctx.font = `${style} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
    size -= 2;
  } while (size > 10);
  return size;
}

// Verschnörkelte Ecke (für Karte und Umschlag)
function cornerFlourish(ctx, x, y, s, sx, sy, color, lw) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, s);
  ctx.bezierCurveTo(0, s * 0.35, s * 0.1, s * 0.1, s * 0.45, s * 0.05);
  ctx.bezierCurveTo(s * 0.7, 0, s, s * 0.05, s, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s * 0.2, s * 0.65);
  ctx.bezierCurveTo(s * 0.2, s * 0.3, s * 0.45, s * 0.22, s * 0.55, s * 0.35);
  ctx.bezierCurveTo(s * 0.62, s * 0.45, s * 0.5, s * 0.55, s * 0.42, s * 0.48);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s * 0.65, s * 0.2);
  ctx.bezierCurveTo(s * 0.3, s * 0.2, s * 0.22, s * 0.45, s * 0.35, s * 0.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(s * 0.12, s * 0.12, s * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function ornamentDivider(ctx, cx, cy, w, color, lw) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  for (const s of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * w * 0.08, cy);
    ctx.bezierCurveTo(cx + s * w * 0.2, cy - w * 0.06, cx + s * w * 0.28, cy + w * 0.06, cx + s * w * 0.38, cy);
    ctx.lineTo(cx + s * w * 0.5, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + s * w * 0.19, cy - w * 0.015, w * 0.03, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx, cy - w * 0.045);
  ctx.lineTo(cx + w * 0.035, cy);
  ctx.lineTo(cx, cy + w * 0.045);
  ctx.lineTo(cx - w * 0.035, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ============================================================================ Umschlag: Adressseite
export function envelopeAddressCanvas(name) {
  const W = 800, H = 1150;
  const c = paperCanvas(W, H, { color: '#eadcbd', seed: 21, edge: 0.22 });
  const ctx = c.getContext('2d');
  const ink = '#3a2314';
  const gold = '#8a6a2c';

  // feiner Doppelrahmen
  ctx.strokeStyle = gold;
  ctx.lineWidth = 3;
  ctx.strokeRect(34, 34, W - 68, H - 68);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(46, 46, W - 92, H - 92);
  cornerFlourish(ctx, 54, 54, 70, 1, 1, gold, 2.2);
  cornerFlourish(ctx, W - 54, 54, 70, -1, 1, gold, 2.2);
  cornerFlourish(ctx, 54, H - 54, 70, 1, -1, gold, 2.2);
  cornerFlourish(ctx, W - 54, H - 54, 70, -1, -1, gold, 2.2);

  // Briefmarke
  const sx = W - 230, sy = 100, sw = 140, sh = 172;
  ctx.save();
  ctx.fillStyle = '#f3ead6';
  ctx.beginPath();
  ctx.rect(sx, sy, sw, sh);
  ctx.fill();
  ctx.fillStyle = '#eadcbd';
  for (let i = 0; i <= 12; i++) {
    for (const [px, py] of [[sx + (i * sw) / 12, sy], [sx + (i * sw) / 12, sy + sh]]) {
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (let i = 0; i <= 14; i++) {
    for (const [px, py] of [[sx, sy + (i * sh) / 14], [sx + sw, sy + (i * sh) / 14]]) {
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.fillStyle = '#7d1a1e';
  ctx.fillRect(sx + 12, sy + 12, sw - 24, sh - 24);
  ctx.strokeStyle = '#e0c27a';
  ctx.lineWidth = 2;
  ctx.strokeRect(sx + 18, sy + 18, sw - 36, sh - 36);
  // Tannenbaum
  ctx.fillStyle = '#e0c27a';
  const tx = sx + sw / 2;
  for (let k = 0; k < 3; k++) {
    const top = sy + 36 + k * 22, wdt = 24 + k * 14;
    ctx.beginPath();
    ctx.moveTo(tx, top);
    ctx.lineTo(tx + wdt, top + 40);
    ctx.lineTo(tx - wdt, top + 40);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillRect(tx - 5, sy + 120, 10, 12);
  ctx.font = `20px ${FONTS.fellSC}`;
  ctx.textAlign = 'center';
  spacedText(ctx, 'MMXXVI', tx, sy + 150, 3);
  ctx.restore();

  // Poststempel
  ctx.save();
  ctx.strokeStyle = 'rgba(40, 30, 50, 0.55)';
  ctx.fillStyle = 'rgba(40, 30, 50, 0.55)';
  ctx.lineWidth = 3;
  const pcx = sx - 10, pcy = sy + 120;
  ctx.beginPath(); ctx.arc(pcx, pcy, 62, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(pcx, pcy, 50, 0, Math.PI * 2); ctx.stroke();
  ctx.font = `22px ${FONTS.fellSC}`;
  ctx.textAlign = 'center';
  ctx.fillText('24 DEZ', pcx, pcy - 4);
  ctx.font = `16px ${FONTS.fellSC}`;
  ctx.fillText('MMXXVI', pcx, pcy + 20);
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    for (let x = 0; x <= 150; x += 6) {
      const y = pcy - 30 + i * 18 + Math.sin(x * 0.09) * 5;
      if (x === 0) ctx.moveTo(pcx - 230 + x, y); else ctx.lineTo(pcx - 230 + x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Anschrift
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `italic 54px ${FONTS.fell}`;
  ctx.fillText('Für', W / 2, 540);
  const label = name || 'unsere lieben Gäste';
  const size = fitFont(ctx, label, FONTS.script, name ? 150 : 104, W - 170);
  ctx.font = `${size}px ${FONTS.script}`;
  ctx.fillText(label, W / 2, 540 + 40 + size * 0.75);
  ornamentDivider(ctx, W / 2, 800, 300, gold, 2.4);
  ctx.font = `italic 40px ${FONTS.fell}`;
  ctx.fillStyle = '#5a3f2a';
  ctx.fillText('zu eigenen Händen', W / 2, 880);
  return c;
}

// ============================================================================ Umschlag: Futter
// Tischkarte vor dem Gedeck: Büttenpapier mit Goldlinie, Name in Schreibschrift
export function placeCardCanvas(name) {
  const W = 512, H = 284;
  const c = paperCanvas(W, H, { color: '#efe4cb', seed: 31, edge: 0.12 });
  const ctx = c.getContext('2d');
  const gold = '#8a6a2c';
  ctx.strokeStyle = gold;
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.lineWidth = 1;
  ctx.strokeRect(27, 27, W - 54, H - 54);
  cornerFlourish(ctx, 32, 32, 34, 1, 1, gold, 1.6);
  cornerFlourish(ctx, W - 32, 32, 34, -1, 1, gold, 1.6);
  cornerFlourish(ctx, 32, H - 32, 34, 1, -1, gold, 1.6);
  cornerFlourish(ctx, W - 32, H - 32, 34, -1, -1, gold, 1.6);
  const text = name || 'Willkommen';
  let size = 96;
  ctx.font = `${size}px ${FONTS.script}`;
  while (size > 40 && ctx.measureText(text).width > W - 120) ctx.font = `${(size -= 4)}px ${FONTS.script}`;
  ctx.fillStyle = '#3a2314';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, H / 2 + 6);
  return c;
}

export function liningCanvas() {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4a0d12';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = 'rgba(214, 178, 100, 0.75)';
  const motif = (x, y, s) => {
    ctx.save();
    ctx.translate(x, y);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.5, s * 0.16, s * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, 0, s * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S], [S / 2, S / 2]]) motif(x, y, 46);
  ctx.fillStyle = 'rgba(214, 178, 100, 0.45)';
  for (const [x, y] of [[S / 2, 0], [0, S / 2], [S, S / 2], [S / 2, S]]) {
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  }
  overlayNoise(ctx, S, S, { alpha: 0.2, seed: 5, freq: 4, period: true });
  return c;
}

// Taschen-Seite mit Faltkanten (UV 0..1 über den ganzen Umschlag)
export function pocketCanvas(foldY) {
  const W = 512, H = 736;
  const c = paperCanvas(W, H, { color: '#e6d6b4', seed: 33, edge: 0.15 });
  const ctx = c.getContext('2d');
  const cy = H * (1 - foldY);
  // Seitenlaschen leicht dunkler
  ctx.fillStyle = 'rgba(90, 60, 30, 0.07)';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W / 2, cy); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W / 2, cy); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  // Kanten der Bodenlasche
  ctx.strokeStyle = 'rgba(80, 50, 25, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, H); ctx.quadraticCurveTo(W * 0.3, H * 0.62, W / 2, cy + 40); ctx.quadraticCurveTo(W * 0.7, H * 0.62, W, H); ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 250, 235, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(2, H - 3); ctx.quadraticCurveTo(W * 0.3, H * 0.62 + 4, W / 2, cy + 44); ctx.stroke();
  return c;
}

// ============================================================================ Siegel-Prägung (Bump-Map)
export function sealBumpCanvas(monogram) {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const cx = S / 2, cy = S / 2;
  // Grundfläche: leicht gewölbt
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, S / 2);
  g.addColorStop(0, '#9a9a9a');
  g.addColorStop(0.78, '#7a7a7a');
  g.addColorStop(0.9, '#bdbdbd');
  g.addColorStop(1, '#555');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.shadowColor = '#fff';
  ctx.shadowBlur = 5;
  ctx.strokeStyle = '#2a2a2a';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, cy, S * 0.36, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ececec';
  ctx.shadowColor = '#000';
  // Lorbeerkranz
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) > 0.95 && Math.cos(a) > 0) continue;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * S * 0.42, cy + Math.sin(a) * S * 0.42);
    ctx.rotate(a + Math.PI / 2 + 0.5);
    ctx.beginPath(); ctx.ellipse(0, 0, 5, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.shadowBlur = 6;
  if (monogram) {
    ctx.fillStyle = '#f4f4f4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const size = monogram.length > 1 ? 92 : 130;
    ctx.font = `${size}px ${FONTS.script}`;
    ctx.fillText(monogram, cx, cy + 8);
  } else {
    // Stern von Bethlehem mit Strahlen
    ctx.fillStyle = '#f4f4f4';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? (i % 4 === 0 ? S * 0.3 : S * 0.17) : S * 0.07;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7a7a7a';
    ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill();
  }
  return c;
}

// ============================================================================ Teppich
export function rugCanvas() {
  const W = 1024, H = 704;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const red = '#5a1114', navy = '#141d33', gold = '#b48a46', cream = '#d9c49a', green = '#22372a';
  ctx.fillStyle = navy; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = gold; ctx.fillRect(22, 22, W - 44, H - 44);
  ctx.fillStyle = navy; ctx.fillRect(30, 30, W - 60, H - 60);
  // Bordüre mit Rosetten
  ctx.fillStyle = cream;
  const border = 84;
  const rosette = (x, y, s, col) => {
    ctx.fillStyle = col;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5, s * 0.22, s * 0.22, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = red;
    ctx.beginPath(); ctx.arc(x, y, s * 0.3, 0, Math.PI * 2); ctx.fill();
  };
  for (let x = 70; x < W - 40; x += 58) { rosette(x, 57, 26, cream); rosette(x, H - 57, 26, cream); }
  for (let y = 115; y < H - 80; y += 58) { rosette(57, y, 26, cream); rosette(W - 57, y, 26, cream); }
  ctx.fillStyle = gold; ctx.fillRect(border, border, W - 2 * border, H - 2 * border);
  ctx.fillStyle = red; ctx.fillRect(border + 8, border + 8, W - 2 * border - 16, H - 2 * border - 16);
  // Feld-Muster
  ctx.fillStyle = 'rgba(20, 29, 51, 0.55)';
  for (let y = border + 40; y < H - border - 20; y += 52) {
    for (let x = border + 40 + ((y / 52) % 2) * 26; x < W - border - 20; x += 52) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }
  }
  // Medaillon
  const cx = W / 2, cy = H / 2;
  const diamond = (rx, ry, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry); ctx.lineTo(cx + rx, cy); ctx.lineTo(cx, cy + ry); ctx.lineTo(cx - rx, cy);
    ctx.closePath(); ctx.fill();
  };
  diamond(300, 210, gold);
  diamond(288, 198, navy);
  diamond(240, 160, green);
  diamond(200, 132, red);
  ctx.fillStyle = cream;
  ctx.beginPath(); ctx.ellipse(cx, cy, 110, 74, 0, 0, Math.PI * 2); ctx.fill();
  rosette(cx, cy, 90, gold);
  for (const [dx, dy] of [[-150, 0], [150, 0], [0, -95], [0, 95]]) rosette(cx + dx, cy + dy, 34, cream);
  overlayNoise(ctx, W, H, { scale: 4, alpha: 0.35, seed: 8, freq: 7 });
  grain(ctx, W, H, 22, 4);
  return c;
}

// ============================================================================ Ölgemälde über dem Kamin
export function paintingCanvas(variant = 0) {
  // Winterabend in Öl: Dämmerhimmel, verschneite Hügel, Tannen, ein Haus mit erleuchteten Fenstern.
  // variant 1 spiegelt die Anordnung und legt einen zugefrorenen Weiher in den Vordergrund.
  const W = 640, H = 460;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const r = mulberry32(3 + variant * 11);
  const mx = (x) => (variant ? W - x : x);
  const horizon = H * 0.6;
  // Himmel: tiefes Blau oben, über dem Horizont ein warmes Abendband
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#16203a');
  sky.addColorStop(0.45, '#3c4a6a');
  sky.addColorStop(0.78, '#a7847a');
  sky.addColorStop(1, '#e4b27a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // weiche Wolkenbänke, von unten angeleuchtet
  for (let i = 0; i < 9; i++) {
    const cx = r() * W, cy = H * (0.12 + r() * 0.3), rw = 90 + r() * 140, rh = 10 + r() * 14;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rw);
    g.addColorStop(0, `rgba(${200 + r() * 40}, ${150 + r() * 30}, ${130 + r() * 20}, 0.22)`);
    g.addColorStop(1, 'rgba(120, 110, 130, 0)');
    ctx.fillStyle = g;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, rh / rw); ctx.translate(-cx, -cy);
    ctx.beginPath(); ctx.arc(cx, cy, rw, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Abendstern
  const sx = mx(W * 0.22), sy = H * 0.14;
  const st = ctx.createRadialGradient(sx, sy, 0, sx, sy, 14);
  st.addColorStop(0, 'rgba(255, 246, 220, 1)');
  st.addColorStop(0.25, 'rgba(255, 236, 200, 0.5)');
  st.addColorStop(1, 'rgba(255, 236, 200, 0)');
  ctx.fillStyle = st;
  ctx.fillRect(sx - 14, sy - 14, 28, 28);
  // Hügel: ferne bläulich, nahe hell verschneit mit warmem Abendlicht auf den Kuppen
  const hill = (y0, amp, top, bottom, seed) => {
    const g = ctx.createLinearGradient(0, y0 - amp * 2, 0, y0 + 80);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 6) ctx.lineTo(x, y0 + Math.sin(x * 0.009 + seed) * amp + valueNoise(x * 0.02, seed) * amp);
    ctx.lineTo(W, H);
    ctx.fill();
  };
  hill(H * 0.56, 16, '#7d8398', '#5a6178', 1 + variant);
  hill(H * 0.64, 20, '#c9bdb4', '#8d93a6', 4 + variant);
  // Tannen auf dem mittleren Hügel, nach vorn größer
  const fir = (x, base, h) => {
    ctx.fillStyle = `rgb(${16 + r() * 10}, ${26 + r() * 10}, ${26 + r() * 8})`;
    const tiers = 4;
    for (let k = 0; k < tiers; k++) {
      const t0 = k / tiers, w = h * (0.14 + 0.2 * (k + 1) / tiers);
      const yTop = base - h + t0 * h * 0.8, yBot = base - h + (t0 + 0.42) * h;
      ctx.beginPath(); ctx.moveTo(x, yTop); ctx.lineTo(x + w, yBot); ctx.lineTo(x - w, yBot); ctx.fill();
    }
    // Schnee auf der Lichtseite
    ctx.fillStyle = 'rgba(235, 222, 210, 0.55)';
    for (let k = 1; k < tiers; k++) {
      const w = h * (0.14 + 0.2 * (k + 1) / tiers), yBot = base - h + (k / tiers + 0.42) * h;
      ctx.beginPath(); ctx.ellipse(x + w * 0.35, yBot - 2, w * 0.45, 2.2, -0.15, 0, Math.PI * 2); ctx.fill();
    }
  };
  const firs = [];
  for (let i = 0; i < 18; i++) firs.push([r() * W, H * (0.6 + r() * 0.1), 26 + r() * 40]);
  for (let i = 0; i < 5; i++) firs.push([mx(W * (0.04 + r() * 0.22)), H * (0.8 + r() * 0.08), 90 + r() * 50]);
  firs.sort((p, q) => p[1] - q[1]).forEach(([x, b, h]) => fir(x, b, h));
  // vorderer Schneehang
  hill(H * 0.76, 12, '#eadbc8', '#a9a8b6', 7 + variant);
  // Haus mit Licht in den Fenstern und Rauch aus dem Schornstein
  const hx = mx(W * 0.64) - (variant ? 76 : 0), hy = H * 0.7, hw = 76, hh = 46;
  ctx.fillStyle = 'rgba(80, 90, 120, 0.25)';
  ctx.beginPath(); ctx.moveTo(hx, hy + hh); ctx.lineTo(hx + hw + 20, hy + hh + 8); ctx.lineTo(hx + hw, hy + hh); ctx.fill();
  ctx.fillStyle = '#3a2a22'; ctx.fillRect(hx, hy, hw, hh);
  ctx.fillStyle = '#2a1e1a'; ctx.fillRect(hx + hw * 0.62, hy - 34, 10, 26);
  ctx.fillStyle = '#4a3a34';
  ctx.beginPath(); ctx.moveTo(hx - 10, hy + 2); ctx.lineTo(hx + hw / 2, hy - 30); ctx.lineTo(hx + hw + 10, hy + 2); ctx.fill();
  ctx.fillStyle = '#efe3d4';
  ctx.beginPath(); ctx.moveTo(hx - 12, hy + 3); ctx.lineTo(hx + hw / 2, hy - 33); ctx.lineTo(hx + hw + 12, hy + 3); ctx.lineTo(hx + hw + 6, hy - 1); ctx.lineTo(hx + hw / 2, hy - 26); ctx.lineTo(hx - 6, hy - 1); ctx.fill();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = `rgba(200, 196, 205, ${0.16 - i * 0.022})`;
    ctx.beginPath(); ctx.arc(hx + hw * 0.62 + 5 + i * 7 + Math.sin(i) * 4, hy - 40 - i * 13, 6 + i * 3, 0, Math.PI * 2); ctx.fill();
  }
  for (const wx of [14, 46]) {
    const cx = hx + wx + 7, cy = hy + 20;
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 46);
    glow.addColorStop(0, 'rgba(255, 190, 100, 0.45)');
    glow.addColorStop(1, 'rgba(255, 170, 80, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 46, cy - 46, 92, 92);
    ctx.fillStyle = '#ffcf7a'; ctx.fillRect(hx + wx, hy + 13, 14, 14);
    ctx.fillStyle = '#5a3a20'; ctx.fillRect(hx + wx + 6, hy + 13, 2, 14); ctx.fillRect(hx + wx, hy + 19, 14, 2);
  }
  // warmer Lichtschein auf dem Schnee vor dem Haus
  const pool = ctx.createRadialGradient(hx + hw / 2, hy + hh + 14, 4, hx + hw / 2, hy + hh + 14, 80);
  pool.addColorStop(0, 'rgba(255, 190, 120, 0.35)');
  pool.addColorStop(1, 'rgba(255, 190, 120, 0)');
  ctx.fillStyle = pool;
  ctx.fillRect(hx - 60, hy + hh - 20, hw + 120, 90);
  if (variant) {
    // zugefrorener Weiher, spiegelt den Abendhimmel
    const px = W * 0.5, py = H * 0.9;
    const ice = ctx.createLinearGradient(0, py - 18, 0, py + 18);
    ice.addColorStop(0, '#d8b48c'); ice.addColorStop(1, '#6a7590');
    ctx.fillStyle = ice;
    ctx.beginPath(); ctx.ellipse(px, py, 150, 18, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    // Weg zum Haus
    ctx.strokeStyle = 'rgba(150, 140, 160, 0.5)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx + hw * 0.3, hy + hh + 2); ctx.quadraticCurveTo(hx - 40, H * 0.88, hx - 10, H); ctx.stroke();
  }
  // Pinselstruktur, Firnis, leichte Randabdunklung
  overlayNoise(ctx, W, H, { scale: 2, alpha: 0.22, seed: 12 + variant, freq: 30, octaves: 2, mode: 'overlay' });
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgba(232, 208, 168, 1)';
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(20,10,0,0.45)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  return c;
}

// Lichtkegel einer Bildleuchte: oben hell und warm, nach unten abfallend, zu den Seiten dunkler
export function pictureLightCanvas(w = 64, h = 128) {
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#ffe0b0');
  g.addColorStop(0.35, '#9a8466');
  g.addColorStop(1, '#2a2218');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const s = ctx.createLinearGradient(0, 0, w, 0);
  s.addColorStop(0, 'rgba(0,0,0,0.55)');
  s.addColorStop(0.25, 'rgba(0,0,0,0)');
  s.addColorStop(0.75, 'rgba(0,0,0,0)');
  s.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = s;
  ctx.fillRect(0, 0, w, h);
  return c;
}

// Fensterbild des Mondlichts auf dem Boden: zwei Flügel, drei Reihen Scheiben. Klein gezeichnet,
// damit die Kanten durch das Filtern der Textur weich werden. u: Fensterbreite, v: Fensterhöhe (unten 0)
export function moonPatchCanvas() {
  const W = 40, H = 60;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const m = 2, bar = 2, bottomRail = 2.6;
  const g = ctx.createLinearGradient(0, H, 0, 0);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#8a8a8a');
  ctx.fillStyle = g;
  ctx.fillRect(m, m, W - 2 * m, H - 2 * m - bottomRail);
  ctx.fillStyle = '#000';
  ctx.fillRect(W / 2 - bar / 2, 0, bar, H);
  for (let k = 1; k < 3; k++) ctx.fillRect(0, H - m - bottomRail - ((H - 2 * m - bottomRail) * k) / 3 - bar / 2, W, bar);
  // Vorhänge nehmen an den Seiten etwas weg
  const side = ctx.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, 'rgba(0,0,0,0.85)');
  side.addColorStop(0.16, 'rgba(0,0,0,0)');
  side.addColorStop(0.84, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,0.85)');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, W, H);
  return c;
}

// ============================================================================ Nacht vor dem Fenster
// Lage des Mondes im Nachthimmel als Texturkoordinate (u nach rechts, v nach oben).
// u ab 0.39: seine gespiegelte Kopie liegt dann jenseits des Rands der 16 m breiten Himmelsfläche
export const NIGHT_MOON = { u: 0.4, v: 0.8 };
export function nightCanvas() {
  const W = 1024, H = 1024; // logische Größe, gezeichnet in doppelter Auflösung
  const c = canvas(W * 2, H * 2);
  const ctx = c.getContext('2d');
  ctx.scale(2, 2);
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.7);
  sky.addColorStop(0, '#050913');
  sky.addColorStop(0.7, '#142037');
  sky.addColorStop(1, '#2b3a55');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  const r = mulberry32(17);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(220,230,255,${0.2 + r() * 0.6})`;
    ctx.fillRect(r() * W, r() * H * 0.55, r() > 0.9 ? 2 : 1.2, r() > 0.9 ? 2 : 1.2);
  }
  // Mond (Lage in NIGHT_MOON, danach richtet sich der Mondschein im Raum)
  const mx = W * NIGHT_MOON.u, my = H * (1 - NIGHT_MOON.v);
  const mg = ctx.createRadialGradient(mx, my, 0, mx, my, 220);
  mg.addColorStop(0, 'rgba(230,235,255,0.5)');
  mg.addColorStop(0.15, 'rgba(180,195,230,0.18)');
  mg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f2f1e6';
  ctx.beginPath(); ctx.arc(mx, my, 34, 0, Math.PI * 2); ctx.fill();
  // verschneite Hügel
  const hill = (y0, amp, col, seed) => {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) ctx.lineTo(x, y0 + Math.sin(x * 0.006 + seed) * amp + valueNoise(x * 0.01, seed) * amp * 0.6);
    ctx.lineTo(W, H); ctx.fill();
  };
  hill(H * 0.6, 30, '#3c4a66', 2);
  // Tannen mit hängenden, verschneiten Ästen (hinten klein und dunstig, vorne groß und dunkel)
  const sc = 1;
  const fir = (x, base, h, dark, snowCol, rr) => {
    ctx.fillStyle = dark;
    ctx.fillRect(x - h * 0.012, base - h * 0.15, h * 0.024, h * 0.15);
    // dichter Kern, damit zwischen den Astreihen kein Himmel durchscheint
    ctx.beginPath(); ctx.moveTo(x, base - h); ctx.lineTo(x + h * 0.17, base - h * 0.12); ctx.lineTo(x - h * 0.17, base - h * 0.12); ctx.fill();
    const rows = Math.max(6, Math.round(h / (13 * sc)));
    for (let j = 0; j < rows; j++) {
      const t = (j + 1) / rows; // 0 Spitze, 1 unten
      const yRoot = base - h + t * h * 0.9;
      const reach = h * (0.05 + 0.3 * Math.pow(t, 0.95)) * (0.85 + rr() * 0.3);
      for (const side of [-1, 1]) {
        const len = reach * (0.8 + rr() * 0.3);
        const droop = len * (0.22 + rr() * 0.15);
        const thick = len * 0.16 + 2 * sc;
        const N = 14;
        // Ast mit gezackter Unterkante (Nadeln)
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.moveTo(x, yRoot - thick * 0.4);
        for (let k = 0; k <= N; k++) {
          const s = k / N;
          ctx.lineTo(x + side * len * s, yRoot + droop * s * s - thick * 0.4 * (1 - s));
        }
        for (let k = N; k >= 0; k--) {
          const s = k / N;
          const jag = (k % 2 ? 1 : 0.35) * thick * (1 - s * 0.5);
          ctx.lineTo(x + side * len * s * 0.98, yRoot + droop * s * s + jag);
        }
        ctx.fill();
        // Schnee in einzelnen Polstern auf dem Ast, dazwischen schauen dunkle Nadeln durch
        ctx.fillStyle = snowCol;
        const pads = 2 + Math.floor(rr() * 3);
        for (let q = 0; q < pads; q++) {
          const s = 0.15 + (q + rr() * 0.8) / pads * 0.8;
          const pw = len * (0.14 + rr() * 0.16), ph = thick * (0.16 + rr() * 0.14);
          ctx.beginPath();
          ctx.ellipse(x + side * len * s, yRoot + droop * s * s - thick * 0.3 * (1 - s), pw, ph, side * Math.atan(2 * droop * s / len), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // Schneekappe auf der Spitze
    ctx.fillStyle = snowCol;
    ctx.beginPath();
    ctx.ellipse(x, base - h + h * 0.03, h * 0.018, h * 0.03, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const firs = [];
  for (let i = 0; i < 26; i++) firs.push({ x: r() * W, base: H * (0.6 + r() * 0.04), h: (60 + r() * 60) * sc, far: true });
  for (let i = 0; i < 14; i++) firs.push({ x: r() * W, base: H * (0.66 + r() * 0.05), h: (120 + r() * 110) * sc, far: false });
  for (const f of firs.filter((f) => f.far)) fir(f.x, f.base, f.h, '#223049', 'rgba(150,168,200,0.75)', r);
  // fernes Haus
  const hx = W * 0.22, hy = H * 0.6, hs = sc;
  ctx.fillStyle = '#121a28'; ctx.fillRect(hx, hy, 120 * hs, 70 * hs);
  ctx.beginPath(); ctx.moveTo(hx - 12 * hs, hy); ctx.lineTo(hx + 60 * hs, hy - 48 * hs); ctx.lineTo(hx + 132 * hs, hy); ctx.fill();
  ctx.fillStyle = 'rgba(190,205,235,0.8)';
  ctx.beginPath(); ctx.moveTo(hx - 12 * hs, hy); ctx.lineTo(hx + 60 * hs, hy - 48 * hs); ctx.lineTo(hx + 132 * hs, hy); ctx.lineTo(hx + 60 * hs, hy - 40 * hs); ctx.fill();
  ctx.fillStyle = '#ffb35a';
  ctx.fillRect(hx + 22 * hs, hy + 22 * hs, 16 * hs, 18 * hs); ctx.fillRect(hx + 78 * hs, hy + 22 * hs, 16 * hs, 18 * hs);
  const wg = ctx.createRadialGradient(hx + 60 * hs, hy + 30 * hs, 0, hx + 60 * hs, hy + 30 * hs, 90 * hs);
  wg.addColorStop(0, 'rgba(255,170,80,0.25)'); wg.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = wg; ctx.fillRect(hx - 60 * hs, hy - 60 * hs, 240 * hs, 180 * hs);
  hill(H * 0.7, 20 * sc, '#8796b5', 5);
  for (const f of firs.filter((f) => !f.far)) fir(f.x, f.base, f.h, '#0b121d', 'rgba(205,218,240,0.92)', r);
  hill(H * 0.8, 14 * sc, '#aab6cf', 9);
  return c;
}

// ============================================================================ Kleine Hilfstexturen
export function glowCanvas(size = 128) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.2, 'rgba(255,255,255,0.45)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export function blobShadowCanvas(size = 128) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.75)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.35)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export function clockFaceCanvas() {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#efe6cf';
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a1a10';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `26px ${FONTS.fell}`;
  const num = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  num.forEach((n, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(n, S / 2 + Math.cos(a) * S * 0.37, S / 2 + Math.sin(a) * S * 0.37);
  });
  // Zeiger sind eigene Teile (room.js)
  return c;
}

export function transomCanvas() {
  const W = 512, H = 160;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(W / 2, H, 10, W / 2, H, W * 0.6);
  g.addColorStop(0, '#ffd28a');
  g.addColorStop(1, '#c8732e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#2a160c';
  ctx.lineWidth = 9;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    ctx.beginPath(); ctx.moveTo(W / 2, H); ctx.lineTo(W / 2 + Math.cos(a) * W, H + Math.sin(a) * W); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(W / 2, H, 60, Math.PI, 0); ctx.stroke();
  ctx.lineWidth = 14;
  ctx.strokeRect(0, 0, W, H);
  return c;
}

export function emberCanvas() {
  const S = 256;
  const c = canvas(S, S);
  fillPixels(c, (x, y, o) => {
    const n = fbm(x / 40, y / 40, { octaves: 4, seed: 6, period: 0 });
    const ridge = 1 - Math.abs(n - 0.5) * 2;
    const v = Math.pow(ridge, 9);
    o[0] = 255 * v; o[1] = 110 * v; o[2] = 25 * v;
  });
  return c;
}

// Tannenzweig mit einzelnen Nadeln (transparent), Basis unten, Spitze oben.
// snowy: mit Schneeauflage für die Bäume vor dem Fenster.
const sprigCache = {};
export function sprigCanvas(snowy = false) {
  const key = snowy ? 's' : 'g';
  if (sprigCache[key]) return sprigCache[key];
  const W = 128, H = 256;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const r = mulberry32(snowy ? 51 : 23);
  ctx.lineCap = 'round';
  const greens = snowy
    ? ['#1d3228', '#243b2f', '#1a2c24', '#2b4436']
    : ['#24452e', '#2c5236', '#1e3d29', '#356040', '#284a33', '#3a6a45'];
  const tip = snowy ? '#2f4a3a' : '#4f8456';
  // Nadeln entlang eines Zweigs von (x0,y0) in Richtung ang, Länge len
  const twig = (x0, y0, ang, len, nLen, width) => {
    const dx = Math.sin(ang), dy = -Math.cos(ang);
    ctx.strokeStyle = '#4a3020';
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * len, y0 + dy * len); ctx.stroke();
    const steps = Math.floor(len / 2.2);
    for (let k = 0; k < steps; k++) {
      const s = k / steps;
      const px = x0 + dx * len * s, py = y0 + dy * len * s;
      const nl = nLen * (0.75 + 0.35 * Math.sin(s * Math.PI)) * (s > 0.85 ? 0.75 : 1) * (0.85 + r() * 0.3);
      for (const side of [-1, 1]) {
        const a = ang + side * (0.75 + r() * 0.35);
        ctx.strokeStyle = s > 0.82 && r() > 0.3 ? tip : greens[Math.floor(r() * greens.length)];
        ctx.lineWidth = 1.6 + r() * 0.8;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.sin(a) * nl, py - Math.cos(a) * nl); ctx.stroke();
      }
      // ein paar Nadeln nach vorn/oben, damit der Zweig voll wirkt
      if (r() > 0.4) {
        const a = ang + (r() - 0.5) * 0.6;
        ctx.strokeStyle = greens[Math.floor(r() * greens.length)];
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.sin(a) * nl * 0.6, py - Math.cos(a) * nl * 0.6); ctx.stroke();
      }
    }
  };
  // Seitenzweige zuerst (hinten), dann Hauptzweig
  for (let i = 0; i < 6; i++) {
    const s = 0.15 + i * 0.12;
    const side = i % 2 ? 1 : -1;
    twig(W / 2, H - 6 - (H - 20) * s, side * (0.6 + r() * 0.25), (H - 20) * (0.34 - s * 0.22), 13, 1.6);
  }
  twig(W / 2, H - 4, (r() - 0.5) * 0.08, H - 18, 16, 2.4);
  if (snowy) {
    // Schneeauflage: weiche Kleckse auf der Oberseite
    for (let i = 0; i < 70; i++) {
      const y = 20 + r() * (H - 40);
      const x = W / 2 + (r() - 0.5) * 60 * (1 - (H - y) / H * 0.3);
      const rad = 4 + r() * 9;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(235,242,255,0.95)');
      g.addColorStop(0.6, 'rgba(215,226,245,0.8)');
      g.addColorStop(1, 'rgba(215,226,245,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
  }
  sprigCache[key] = c;
  return c;
}

// Ein Astkranz einer verschneiten Tanne, abgerollt: u läuft um den Stamm (eine Kachel = ein Ast,
// Astmitte bei u 0.5), v vom Stamm (oben) zur hängenden Astspitze (unten). Schnee liegt auf den Ästen,
// zwischen ihnen schauen dunkle Nadeln durch, am Rand hängen einzelne Nadelbüschel.
let firTierCache = null;
export function firTierCanvas() {
  if (firTierCache) return firTierCache;
  const W = 256, H = 256;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const r = mulberry32(83);
  const greens = ['#0f1d17', '#132620', '#18301f', '#0c1712', '#1c3526'];
  ctx.lineCap = 'round';
  // Nadelmasse bis kurz vor den Rand
  ctx.fillStyle = '#0d1813';
  ctx.fillRect(0, 0, W, H * 0.8);
  for (let i = 0; i < 2600; i++) {
    const x = r() * W, y = r() * H * 0.8;
    const a = (r() - 0.5) * 1.6, l = 5 + r() * 9;
    ctx.strokeStyle = greens[Math.floor(r() * greens.length)];
    ctx.lineWidth = 1 + r() * 1.2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(a) * l, y + Math.cos(a) * l); ctx.stroke();
  }
  // hängende Nadelbüschel am Rand, an der Astspitze am längsten
  for (let i = 0; i < 900; i++) {
    const x = r() * W;
    const mid = 1 - Math.abs(x / W - 0.5) * 2;
    const y0 = H * (0.7 + r() * 0.1);
    const l = (10 + r() * 22) * (0.55 + 0.6 * mid);
    const a = (r() - 0.5) * 0.9;
    ctx.strokeStyle = greens[Math.floor(r() * greens.length)];
    ctx.lineWidth = 1 + r() * 1.4;
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + Math.sin(a) * l, Math.min(H - 2, y0 + Math.cos(a) * l)); ctx.stroke();
  }
  // Schneepolster: dicht über dem Ast, dünner zwischen den Ästen, zum Rand hin in Klumpen
  const lump = (x, y, rx, ry) => {
    const g = ctx.createRadialGradient(x, y - ry * 0.3, 0, x, y, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(246,249,255,1)');
    g.addColorStop(0.55, 'rgba(222,231,248,0.97)');
    g.addColorStop(0.85, 'rgba(150,166,198,0.75)');
    g.addColorStop(1, 'rgba(150,166,198,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  };
  for (let i = 0; i < 260; i++) {
    const v = Math.pow(r(), 0.8) * 0.76;
    const spread = 0.42 - v * 0.22; // zur Spitze hin schmaler
    const u = 0.5 + (r() + r() + r() - 1.5) * spread;
    const s = (6 + r() * 12) * (1 - v * 0.35);
    lump(((u % 1) + 1) % 1 * W, v * H, s * 1.4, s * 0.8);
  }
  // Schneekante kurz vor den hängenden Nadeln, damit die Etage von unten eine helle Kontur hat
  for (let i = 0; i < 70; i++) {
    const u = 0.5 + (r() - 0.5) * 0.8;
    lump(u * W, H * (0.66 + r() * 0.08), 6 + r() * 8, 4 + r() * 4);
  }
  firTierCache = c;
  return c;
}

// Rentiergespann mit Schlitten als Scherenschnitt, fliegt nach rechts. Ein Galoppsprung in SLEIGH_FRAMES
// Bildern, untereinander in einem Bild: Beine, Rumpf und Kopf jedes Rentiers schwingen mit eigenem Takt,
// Leinen und Zügel folgen, die Mütze flattert, die Laterne flackert. Die Silhouette ist fast schwarz,
// weich gezeichnet, nur die mondzugewandte Oberkante trägt einen feinen hellen Saum.
// scale verkleinert das ganze Bild (0.5: 512×1024 statt 1024×2048, für schwache Geräte).
export const SLEIGH_FRAMES = 8;
export function sleighCanvas({ scale = 1 } = {}) {
  const W = Math.round(1024 * scale), H = Math.round(256 * scale), N = SLEIGH_FRAMES;
  const out = canvas(W, H * N);
  const oc = out.getContext('2d');
  for (let k = 0; k < N; k++) oc.drawImage(sleighFrame(k / N, W, H, scale), 0, k * H);
  return out;
}

function sleighFrame(beat, W, H, scale) {
  const TAU = Math.PI * 2;
  const sil = canvas(W, H);
  const ctx = sil.getContext('2d');
  ctx.scale(scale, scale); // gezeichnet wird in den Maßen des 1024 × 256 großen Bildes
  ctx.fillStyle = ctx.strokeStyle = '#000';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const seg = (x0, y0, a, len) => [x0 + Math.sin(a) * len, y0 + Math.cos(a) * len];
  // Bein aus zwei sich verjüngenden Gliedern und Huf; Winkel von der Senkrechten, positiv nach vorn
  const leg = (x0, y0, a1, a2, l1, l2) => {
    const [kx, ky] = seg(x0, y0, a1, l1), [hx, hy] = seg(kx, ky, a2, l2);
    ctx.lineWidth = 6.4; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(kx, ky); ctx.stroke();
    ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(hx, hy, 2.4, 1.8, a2, 0, TAU); ctx.fill();
  };
  // Ein Rentier im fliegenden Galopp; phase 0..1 über einen Sprung. Gibt Brust- und Zaumpunkt zurück.
  const deer = (x, y, s, phase) => {
    const f = TAU * phase;
    const bob = -3.2 * Math.cos(f), pitch = 0.07 * Math.sin(f), nod = 0.12 * Math.sin(f + 0.9);
    ctx.save();
    ctx.translate(x, y + bob); ctx.rotate(pitch); ctx.scale(s, s);
    // Beine: Vorder- und Hinterbeine gegenläufig, das jeweils ferne Paar etwas versetzt
    for (const off of [0.11, 0]) {
      const ff = f + off * TAU, fh = ff + Math.PI;
      const fa = 0.15 + 0.75 * Math.sin(ff), fflex = 1.7 * Math.max(0, Math.cos(ff)) ** 1.4;
      leg(19 - off * 20, 4, fa, fa - fflex, 15, 16);
      const ha = -0.4 + 0.75 * Math.sin(fh), hflex = 0.45 + 1.1 * Math.max(0, Math.cos(fh)) ** 1.4;
      leg(-24 + off * 20, 2, ha, ha + hflex, 16, 16);
    }
    // Rumpf: Kruppe, Rücken, Widerrist, tiefe Brust, eingezogener Bauch
    ctx.beginPath();
    ctx.moveTo(-36, -4);
    ctx.bezierCurveTo(-36, -14, -22, -15, -6, -13);
    ctx.bezierCurveTo(8, -12, 18, -15, 26, -12);
    ctx.bezierCurveTo(36, -8, 36, 6, 26, 11);
    ctx.bezierCurveTo(14, 14, 2, 9, -10, 9);
    ctx.bezierCurveTo(-24, 10, -36, 8, -36, -4);
    ctx.fill();
    // Stummelschwanz, hell aufgestellt
    ctx.beginPath(); ctx.moveTo(-34, -10); ctx.quadraticCurveTo(-43, -15, -42, -9); ctx.quadraticCurveTo(-40, -6, -34, -5); ctx.fill();
    // Hals und Kopf, nickend nach vorn gereckt
    ctx.save();
    ctx.translate(24, -6); ctx.rotate(nod);
    ctx.beginPath();
    ctx.moveTo(-8, -6); ctx.bezierCurveTo(0, -14, 8, -22, 13, -31);
    ctx.lineTo(27, -25); ctx.bezierCurveTo(20, -20, 16, -10, 12, 6);
    ctx.lineTo(0, 10); ctx.fill();
    // Kopf mit schmaler Schnauze
    ctx.beginPath();
    ctx.moveTo(13, -33); ctx.bezierCurveTo(18, -38, 26, -37, 32, -32);
    ctx.lineTo(42, -27); ctx.bezierCurveTo(44, -25, 42, -22, 39, -22);
    ctx.bezierCurveTo(31, -22, 24, -21, 19, -22); ctx.bezierCurveTo(14, -24, 11, -29, 13, -33);
    ctx.fill();
    // Ohr
    ctx.beginPath(); ctx.moveTo(17, -34); ctx.quadraticCurveTo(9, -40, 6, -38); ctx.quadraticCurveTo(10, -33, 16, -31); ctx.fill();
    // Geweih: zwei Stangen mit Enden, nach hinten oben geschwungen, zur Spitze dünner
    for (const [dx, sp] of [[0, 1], [-4, 0.85]]) {
      const bx = 20 + dx, by = -36;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.bezierCurveTo(bx - 2, by - 12 * sp, bx - 8, by - 20 * sp, bx - 18, by - 26 * sp); ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(bx - 18, by - 26 * sp); ctx.quadraticCurveTo(bx - 24, by - 28 * sp, bx - 27, by - 25 * sp); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 2, by - 8 * sp); ctx.quadraticCurveTo(bx + 5, by - 12 * sp, bx + 6, by - 18 * sp); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 6, by - 17 * sp); ctx.lineTo(bx - 3, by - 27 * sp); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 12, by - 22 * sp); ctx.lineTo(bx - 11, by - 32 * sp); ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
    // Punkte im Bild: Brustgeschirr und Zaum
    const pt = (lx, ly) => {
      const c = Math.cos(pitch), sn = Math.sin(pitch);
      return [x + s * (lx * c - ly * sn), y + bob + s * (lx * sn + ly * c)];
    };
    const nc = Math.cos(nod), ns = Math.sin(nod);
    return { chest: pt(30, 0), bridle: pt(24 + 30 * nc + 25 * ns, -6 + 30 * ns - 25 * nc) };
  };
  // Gespann von hinten nach vorn, leicht ansteigend, jedes Tier im eigenen Takt
  const team = [[338, 154, 1.2, 0.0], [468, 145, 1.2, 0.31], [598, 136, 1.2, 0.58], [728, 127, 1.2, 0.83]];
  const pts = team.map(([x, y, s, p]) => deer(x, y, s, (beat + p) % 1));
  // Zugleine von der Schlittenspitze durch die Brustgeschirre
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(214, 150);
  for (const { chest } of pts) ctx.lineTo(chest[0], chest[1]);
  ctx.stroke();
  // Schlitten
  const bob = 1.4 * Math.sin(TAU * beat);
  ctx.save();
  ctx.translate(150, 160 + bob);
  // Kufe mit Schnecke vorn, dünne Streben
  ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.moveTo(-96, 24); ctx.lineTo(46, 24); ctx.bezierCurveTo(76, 24, 86, 6, 72, -4); ctx.bezierCurveTo(62, -10, 54, 0, 62, 5); ctx.stroke();
  ctx.lineWidth = 2.4;
  for (const x of [-70, -30, 10, 36]) { ctx.beginPath(); ctx.moveTo(x, 24); ctx.lineTo(x + 3, 9); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(-96, 24); ctx.quadraticCurveTo(-106, 22, -104, 14); ctx.stroke();
  // Kasten mit hoher, geschwungener Rückwand und eingerollter Vorderkante
  ctx.beginPath();
  ctx.moveTo(-98, -40); ctx.bezierCurveTo(-108, -12, -100, 10, -84, 11); ctx.lineTo(36, 11);
  ctx.bezierCurveTo(56, 11, 66, -2, 62, -16); ctx.bezierCurveTo(58, -24, 48, -22, 50, -15);
  ctx.bezierCurveTo(44, -10, 30, -9, 18, -10);
  ctx.lineTo(-60, -12); ctx.bezierCurveTo(-68, -28, -80, -46, -98, -40); ctx.fill();
  // Geschenkesack, wippt nach
  ctx.save(); ctx.translate(-70, -14); ctx.rotate(0.05 * Math.sin(TAU * beat - 0.8));
  ctx.beginPath(); ctx.moveTo(-18, -12); ctx.bezierCurveTo(-36, -44, -20, -70, 2, -66); ctx.bezierCurveTo(16, -62, 22, -40, 16, 0); ctx.lineTo(-16, 0); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-2, -64); ctx.lineTo(-8, -78); ctx.lineTo(4, -72); ctx.lineTo(8, -80); ctx.lineTo(6, -64); ctx.fill();
  ctx.restore();
  // Fahrer: Mantel, Kapuzenkragen, Bart, Mütze mit flatterndem Zipfel, Arme zu den Zügeln
  ctx.beginPath();
  ctx.moveTo(-44, -10); ctx.bezierCurveTo(-48, -40, -36, -56, -20, -56);
  ctx.bezierCurveTo(-4, -56, 6, -44, 4, -26); ctx.bezierCurveTo(2, -16, 0, -12, -2, -10); ctx.fill();
  ctx.beginPath(); ctx.arc(-14, -64, 11, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-6, -62); ctx.bezierCurveTo(4, -58, 4, -46, -6, -42); ctx.lineTo(-14, -54); ctx.fill(); // Bart
  const flap = Math.sin(TAU * beat * 2) * 0.5 + Math.sin(TAU * beat + 1) * 0.3;
  ctx.beginPath(); ctx.moveTo(-26, -68); ctx.quadraticCurveTo(-18, -84, -2, -72);
  ctx.quadraticCurveTo(-24, -84, -40, -88 + 4 * flap); ctx.quadraticCurveTo(-34, -78, -26, -68); ctx.fill();
  ctx.beginPath(); ctx.arc(-42, -88 + 4 * flap, 4.2, 0, TAU); ctx.fill();
  const hx = 34, hy = -40 + 2.5 * Math.sin(TAU * beat + 0.5);
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-10, -42); ctx.quadraticCurveTo(12, -36, hx, hy); ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-14, -36); ctx.quadraticCurveTo(10, -28, hx - 2, hy + 6); ctx.stroke();
  ctx.restore();
  // Zügel von den Händen zum Zaum des vordersten Tieres, über die Rücken durchhängend
  ctx.lineWidth = 1.2;
  let [px, py] = [150 + hx, 160 + bob + hy];
  ctx.beginPath(); ctx.moveTo(px, py);
  for (const { bridle: [bx, by] } of pts) {
    ctx.quadraticCurveTo((px + bx) / 2, Math.max(py, by) + 7, bx, by);
    [px, py] = [bx, by];
  }
  ctx.stroke();
  // Mondheller Saum: nur wo die Silhouette nach oben links an den Himmel grenzt
  const rim = canvas(W, H), rc = rim.getContext('2d');
  rc.drawImage(sil, 0, 0);
  rc.globalCompositeOperation = 'destination-out';
  rc.drawImage(sil, 1.6 * scale, 2 * scale);
  rc.globalCompositeOperation = 'source-in';
  rc.fillStyle = 'rgb(176,194,232)';
  rc.fillRect(0, 0, W, H);
  // Zusammensetzen: tiefblaue, weich gezeichnete Silhouette, darüber der feine Saum
  const c = canvas(W, H), g = c.getContext('2d');
  const body = canvas(W, H), bc = body.getContext('2d');
  bc.drawImage(sil, 0, 0);
  bc.globalCompositeOperation = 'source-in';
  bc.fillStyle = '#05070e';
  bc.fillRect(0, 0, W, H);
  g.filter = `blur(${0.6 * scale}px)`;
  g.drawImage(body, 0, 0);
  g.globalAlpha = 0.55;
  g.drawImage(rim, 0, 0);
  g.globalAlpha = 1;
  g.filter = 'none';
  g.scale(scale, scale);
  // Laterne vorn am Schlitten, flackernd
  const lx = 222, ly = 150 + bob, lr = 22 + 3 * Math.sin(TAU * beat * 3 + 0.4);
  const lg = g.createRadialGradient(lx, ly, 0, lx, ly, lr);
  lg.addColorStop(0, 'rgba(255,228,170,1)');
  lg.addColorStop(0.18, 'rgba(255,182,92,0.7)');
  lg.addColorStop(1, 'rgba(255,150,60,0)');
  g.fillStyle = lg;
  g.beginPath(); g.arc(lx, ly, lr, 0, TAU); g.fill();
  return c;
}

export function barkCanvas() {
  const S = 256;
  const c = canvas(S, S);
  fillPixels(c, (x, y, o) => {
    const n = fbm(x / 60, y / 12, { octaves: 4, seed: 15 });
    const g = 0.4 + n * 0.6;
    o[0] = 52 * g; o[1] = 38 * g; o[2] = 28 * g;
  });
  return c;
}

export function giftPaperCanvas(kind) {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const schemes = {
    red: ['#7b1218', '#d8b56a'],
    green: ['#1d3b2a', '#c9a45a'],
    cream: ['#e8dcc0', '#7b1218'],
    navy: ['#16223d', '#d8b56a'],
  };
  const [bg, fg] = schemes[kind] || schemes.red;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = fg;
  if (kind === 'green') {
    for (let x = 0; x < S; x += 32) ctx.fillRect(x, 0, 6, S);
  } else if (kind === 'cream' || kind === 'navy') {
    for (let y = 16; y < S; y += 64) for (let x = 16 + ((y / 64) % 2) * 32; x < S; x += 64) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 5 : 12;
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      ctx.fill();
    }
  } else {
    for (let y = 0; y < S; y += 32) for (let x = (y / 32) % 2 ? 16 : 0; x < S; x += 32) {
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  return c;
}

export function silhouetteCanvas(variant = 0) {
  const W = 256, H = 320;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e8dcc0';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#16100c';
  ctx.save();
  ctx.translate(W / 2, H / 2 + 10);
  if (variant) ctx.scale(-1, 1);
  ctx.beginPath();
  // Profil (Kopf blickt nach links)
  ctx.moveTo(30, 150);
  ctx.bezierCurveTo(60, 110, 40, 70, 30, 50);
  ctx.bezierCurveTo(20, 30, 25, 10, 20, -10);
  ctx.bezierCurveTo(18, -20, 5, -25, -12, -28); // Nacken -> Kinn
  ctx.lineTo(-30, -30);
  ctx.bezierCurveTo(-36, -34, -34, -44, -40, -48); // Lippen
  ctx.bezierCurveTo(-44, -52, -40, -56, -46, -62);
  ctx.bezierCurveTo(-52, -68, -48, -74, -44, -80); // Nase
  ctx.bezierCurveTo(-40, -96, -40, -110, -26, -124); // Stirn
  ctx.bezierCurveTo(-6, -146, 40, -146, 58, -120); // Haar
  if (variant === 0) {
    ctx.bezierCurveTo(90, -118, 96, -84, 72, -74); // Dutt
    ctx.bezierCurveTo(70, -40, 54, -20, 44, 0);
  } else {
    ctx.bezierCurveTo(70, -100, 66, -60, 48, -30);
    ctx.bezierCurveTo(44, -10, 44, 0, 40, 10);
  }
  ctx.bezierCurveTo(70, 40, 100, 80, 110, 150);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  overlayNoise(ctx, W, H, { alpha: 0.2, seed: 2 + variant, freq: 4 });
  return c;
}

// ============================================================================ Menükarte (3D-Version)
export function menuCanvas(menu, guest) {
  const W = 1200, H = 1720;
  const c = paperCanvas(W, H, { color: '#efe3c8', seed: 51, edge: 0.2 });
  const ctx = c.getContext('2d');
  const gold = '#8a6a2c', ink = '#24150c', soft = '#5a3f2a', wine = '#6e1218', green = '#3e5a2a';

  ctx.strokeStyle = gold;
  ctx.lineWidth = 4; ctx.strokeRect(40, 40, W - 80, H - 80);
  ctx.lineWidth = 1.6; ctx.strokeRect(56, 56, W - 112, H - 112);
  cornerFlourish(ctx, 66, 66, 110, 1, 1, gold, 3);
  cornerFlourish(ctx, W - 66, 66, 110, -1, 1, gold, 3);
  cornerFlourish(ctx, 66, H - 66, 110, 1, -1, gold, 3);
  cornerFlourish(ctx, W - 66, H - 66, 110, -1, -1, gold, 3);

  const maxW = W - 300;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Layout als Liste von Zeilen, damit wir es auf die Karte einpassen können
  const build = (s) => {
    const items = [];
    const add = (font, color, text, gap, opts = {}) => items.push({ font, color, text, gap: gap * s, ...opts });
    const f = (px) => Math.round(px * s);
    if (menu.kicker) add(`${f(34)}px ${FONTS.fellSC}`, wine, menu.kicker.toUpperCase(), 0, { spacing: 7 * s, h: f(40) });
    add(`${f(150)}px ${FONTS.script}`, '#3a1a0e', menu.title, 18, { h: f(150), fit: true });
    if (menu.date) add(`italic ${f(44)}px ${FONTS.fell}`, soft, menu.date, 4, { h: f(50) });
    if (guest) add(`italic ${f(40)}px ${FONTS.fell}`, wine, `für ${guest}`, 14, { h: f(46) });
    items.push({ divider: 300 * s, h: f(40), gap: 34 * s });
    menu.courses.forEach((co, i) => {
      if (i > 0) items.push({ dot: true, h: f(18), gap: 30 * s });
      add(`${f(31)}px ${FONTS.fellSC}`, wine, co.label.toUpperCase(), i > 0 ? 30 : 0, { spacing: 6 * s, h: f(36) });
      add(`500 ${f(52)}px ${FONTS.serif}`, ink, co.dish, 10, { h: f(56), wrap: true });
      if (co.desc) add(`italic ${f(41)}px ${FONTS.serif}`, soft, co.desc, 4, { h: f(46), wrap: true });
      if (co.tag) add(`${f(28)}px ${FONTS.fellSC}`, green, `· ${co.tag} ·`, 8, { h: f(32) });
      if (co.alt) add(`italic ${f(38)}px ${FONTS.serif}`, green, co.alt, 8, { h: f(43), wrap: true });
      if (co.wine) add(`italic ${f(35)}px ${FONTS.fell}`, '#7a4a22', `❧ ${co.wine}`, 8, { h: f(40) });
    });
    items.push({ divider: 300 * s, h: f(40), gap: 40 * s });
    if (menu.footer) add(`${f(84)}px ${FONTS.script}`, '#3a1a0e', menu.footer, 14, { h: f(84) });
    // Zeilenumbruch ausführen und Gesamthöhe messen
    let total = 0;
    for (const it of items) {
      if (it.text) {
        ctx.font = it.font;
        it.lines = it.wrap ? wrapLines(ctx, it.text, maxW) : [it.text];
      } else it.lines = [];
      it.blockH = it.lines.length ? it.lines.length * it.h * 1.12 : it.h;
      total += it.gap + it.blockH;
    }
    return { items, total };
  };

  const avail = H - 330;
  let s = 1, layout = build(1);
  for (let k = 0; k < 6 && layout.total > avail; k++) {
    s *= avail / layout.total * 0.995;
    layout = build(s);
  }
  let y = (H - layout.total) / 2 + 10;
  for (const it of layout.items) {
    y += it.gap;
    if (it.divider) {
      ornamentDivider(ctx, W / 2, y + it.h / 2, it.divider, gold, 3 * s);
    } else if (it.dot) {
      ctx.fillStyle = gold;
      for (const dx of [-26, 0, 26]) {
        ctx.beginPath(); ctx.arc(W / 2 + dx * s, y + it.h / 2, (dx ? 3 : 4.5) * s, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.font = it.font;
      ctx.fillStyle = it.color;
      it.lines.forEach((ln, i) => {
        const by = y + it.h * 0.85 + i * it.h * 1.12;
        if (it.spacing) spacedText(ctx, ln, W / 2, by, it.spacing);
        else {
          if (it.fit) {
            const size = fitFont(ctx, ln, FONTS.script, parseInt(it.font, 10), maxW);
            ctx.font = `${size}px ${FONTS.script}`;
          }
          ctx.fillText(ln, W / 2, by);
        }
      });
    }
    y += it.blockH;
  }
  return c;
}

// ============================================================================ Relief- und Glanzkarten
// Graustufenkarte aus einer Farbtextur: Helligkeit wird auf 0..1 gestreckt.
// lo/hi legen den Ausgabebereich fest (z. B. für Rauheit), invert dreht um, blur glättet.
export function grayFrom(src, { invert = false, lo = 0, hi = 1, gamma = 1, blur = 0, noise = 0, seed = 5 } = {}) {
  const w = src.width, h = src.height;
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  if (blur) ctx.filter = `blur(${blur}px)`;
  ctx.drawImage(src, 0, 0);
  ctx.filter = 'none';
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let mn = 255, mx = 0;
  const L = new Float32Array(w * h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    L[j] = v; if (v < mn) mn = v; if (v > mx) mx = v;
  }
  const span = Math.max(1, mx - mn);
  const rnd = mulberry32(seed);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    let t = (L[j] - mn) / span;
    if (invert) t = 1 - t;
    t = Math.pow(t, gamma);
    if (noise) {
      const x = j % w, y = (j / w) | 0;
      t += (fbm((x / w) * 6, (y / h) * 6, { octaves: 4, seed, period: 6 }) - 0.5) * noise + (rnd() - 0.5) * noise * 0.2;
    }
    const v = clamp((lo + (hi - lo) * t) * 255, 0, 255);
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// Feine Leinenbindung (kachelbar) für Tischdecke und Servietten
export function weaveCanvas(size = 128, threads = 16) {
  const c = canvas(size, size);
  const rnd = mulberry32(21);
  const jitter = Array.from({ length: threads * 2 }, () => 0.85 + rnd() * 0.3);
  const cell = size / threads;
  fillPixels(c, (x, y, o) => {
    const i = Math.floor(x / cell), j = Math.floor(y / cell);
    const u = (x % cell) / cell, v = (y % cell) / cell;
    const over = (i + j) % 2 === 0; // Kette oben oder Schuss oben
    const warp = Math.sin(u * Math.PI) * jitter[i % jitter.length];
    const weft = Math.sin(v * Math.PI) * jitter[threads + (j % threads)];
    const along = over ? Math.sin(v * Math.PI) : Math.sin(u * Math.PI);
    const h = over ? warp * (0.55 + 0.45 * along) : weft * (0.55 + 0.45 * along);
    const g = clamp(h * 235 + 10, 0, 255);
    o[0] = o[1] = o[2] = g;
  });
  return c;
}

// Weiches Rauschen (Putz, Gebrauchsspuren), kachelbar
export function noiseCanvas(size = 256, { freq = 8, seed = 3, lo = 0, hi = 1, octaves = 5 } = {}) {
  const c = canvas(size, size);
  fillPixels(c, (x, y, o) => {
    const v = fbm((x / size) * freq, (y / size) * freq, { octaves, seed, period: freq });
    o[0] = o[1] = o[2] = clamp((lo + (hi - lo) * v) * 255, 0, 255);
  });
  return c;
}
