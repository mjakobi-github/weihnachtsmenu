// Viktorianisches Pianino an der Rückwand mit Klavierbank, Kerzenarmen, aufgeschlagenen Noten
// und einem Adventskranz obenauf. Die Tasten sind beweglich: piano.press(midi, an/aus).
// Lokale Koordinaten: Rückseite bei z = 0, Klaviatur zeigt nach +z, Boden bei y = 0.
import * as THREE from 'three';
import * as T from './textures.js';
import { mulberry32 } from './util.js';
import { keyLayout } from './pianoKeys.js';
import { adventCandles } from './advent.js';
import { createCandleFlame } from './effects.js';

const V2 = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));

export const PIANO = {
  w: 1.5, // Gehäusebreite
  keysFront: 0.6, // Vorderkante der Tasten
  keyTop: 0.712, // Oberkante der weißen Tasten
  benchZ: 0.97, // Mitte der Bank
  benchH: 0.51,
};
const KEY = { w: 0.0235, len: 0.15, blackW: 0.0125, blackLen: 0.095, travel: 0.07 };

// ---------------------------------------------------------------- Texturen
// Aufgeschlagenes Notenheft: links Titel und Noten, rechts weitere Systeme
function sheetMusicCanvas() {
  const W = 1024, H = 360;
  const c = T.paperCanvas(W, H, { color: '#efe4c8', seed: 23, edge: 0.12 });
  const ctx = c.getContext('2d');
  // Bund in der Mitte
  const g = ctx.createLinearGradient(W / 2 - 30, 0, W / 2 + 30, 0);
  g.addColorStop(0, 'rgba(60,40,20,0)'); g.addColorStop(0.5, 'rgba(60,40,20,0.28)'); g.addColorStop(1, 'rgba(60,40,20,0)');
  ctx.fillStyle = g; ctx.fillRect(W / 2 - 30, 0, 60, H);
  ctx.fillStyle = '#2b1a10';
  ctx.textAlign = 'center';
  ctx.font = 'italic 400 34px "IM Fell English", serif';
  ctx.fillText('Stille Nacht', W / 4, 46);
  ctx.font = 'italic 400 15px "IM Fell English", serif';
  ctx.fillText('F. X. Gruber', W / 4 + 150, 70);
  const rnd = mulberry32(5);
  const system = (x0, x1, y) => {
    ctx.strokeStyle = 'rgba(40,26,16,0.75)'; ctx.lineWidth = 1;
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(x0, y + k * 7); ctx.lineTo(x1, y + k * 7); ctx.stroke(); }
    // Notenschlüssel angedeutet
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(x0 + 9, y + 18, 5, 8, 0, 0, Math.PI * 2); ctx.moveTo(x0 + 11, y - 6); ctx.lineTo(x0 + 7, y + 34); ctx.stroke();
    // Takte mit Noten
    const bars = 4, bw = (x1 - x0 - 26) / bars;
    for (let b = 0; b < bars; b++) {
      const bx = x0 + 26 + b * bw;
      ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bx + bw, y); ctx.lineTo(bx + bw, y + 28); ctx.stroke();
      const n = 2 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) {
        const nx = bx + 10 + (i + 0.3) * (bw - 16) / n, ny = y + Math.round(rnd() * 8) * 3.5;
        ctx.beginPath(); ctx.ellipse(nx, ny, 4.2, 3, -0.4, 0, Math.PI * 2);
        rnd() < 0.25 ? ctx.stroke() : ctx.fill();
        ctx.beginPath(); ctx.moveTo(nx + 3.8, ny); ctx.lineTo(nx + 3.8, ny - 22); ctx.stroke();
      }
    }
  };
  for (let s = 0; s < 4; s++) system(40, W / 2 - 40, 100 + s * 64);
  for (let s = 0; s < 5; s++) system(W / 2 + 40, W - 40, 40 + s * 64);
  return c;
}

// Seidenbespannung hinter dem durchbrochenen Oberfüllungsbrett: Falten und gedrechselte Ranken
function fretworkCanvas() {
  const W = 512, H = 192;
  const c = T.canvas(W, H), ctx = c.getContext('2d');
  // Seide in Falten
  for (let x = 0; x < W; x++) {
    const k = 0.55 + 0.25 * Math.sin(x * 0.19) + 0.08 * Math.sin(x * 0.71);
    ctx.fillStyle = `rgb(${Math.round(120 * k)},${Math.round(24 * k)},${Math.round(30 * k)})`;
    ctx.fillRect(x, 0, 1, H);
  }
  // Holzgitter darüber: Ranken aus Bögen
  ctx.strokeStyle = '#3a1a0e'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.strokeRect(5, 5, W - 10, H - 10);
  for (let i = 0; i < 6; i++) {
    const cx = 44 + i * 85;
    ctx.beginPath(); ctx.arc(cx, H / 2, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, H / 2, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 34, H / 2); ctx.bezierCurveTo(cx + 46, 20, cx + 40, 20, cx + 51, H / 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 34, H / 2); ctx.bezierCurveTo(cx + 46, H - 20, cx + 40, H - 20, cx + 51, H / 2); ctx.stroke();
  }
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(W, 14); ctx.moveTo(0, H - 14); ctx.lineTo(W, H - 14); ctx.stroke();
  return c;
}

// ---------------------------------------------------------------- Pianino
export function buildPiano({ woodMat, woodDarkMat, brassMat, goldMat, candleMat, velvetMat, woodUV, candlestick, greenery }) {
  const group = new THREE.Group();
  const updaters = [];
  const PW = PIANO.w;
  const box = (w, h, d, mat, x, y, z, parent = group) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const wood = (w, h, d, x, y, z, mat = woodMat, parent = group) => woodUV(box(w, h, d, mat, x, y, z, parent), 0.3, 0.9);

  // Gehäuse unten und oben, Deckel
  wood(PW, 0.64, 0.28, 0, 0.32, 0.14);
  wood(PW - 0.12, 0.5, 0.02, 0, 0.36, 0.29, woodDarkMat); // Kniebrett
  wood(PW - 0.2, 0.4, 0.014, 0, 0.36, 0.304); // Füllung im Kniebrett
  wood(PW, 0.04, 0.3, 0, 0.02, 0.15, woodDarkMat); // Sockel
  wood(PW, 0.62, 0.3, 0, 1.03, 0.15);
  wood(PW + 0.04, 0.03, 0.34, 0, 1.355, 0.16, woodDarkMat);
  wood(PW + 0.02, 0.03, 0.32, 0, 1.325, 0.16);
  // Oberfüllung mit Seidenbespannung hinter Holzgitter, darunter die Notenleiste
  const fret = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.3, 0.3), new THREE.MeshStandardMaterial({ map: T.toTexture(fretworkCanvas()), roughness: 0.75 }));
  fret.position.set(0, 1.13, 0.3015);
  group.add(fret);
  frameBars(group, PW - 0.3, 0.3, 0.025, goldMat, new THREE.Vector3(0, 1.13, 0.302));
  // Klaviaturboden, Backen und Vorderleiste
  wood(PW - 0.12, 0.05, 0.32, 0, 0.665, 0.44);
  wood(PW - 0.12, 0.045, 0.02, 0, 0.665, PIANO.keysFront + 0.005, woodDarkMat);
  for (const sx of [-1, 1]) {
    wood(0.06, 0.15, 0.34, sx * (PW / 2 - 0.03), 0.72, 0.45);
    // Konsolbein unter der Backe
    const leg = new THREE.Mesh(new THREE.LatheGeometry(V2([
      [0, 0], [0.032, 0], [0.034, 0.03], [0.022, 0.06], [0.028, 0.18], [0.036, 0.3], [0.03, 0.44], [0.02, 0.5], [0.03, 0.56], [0.034, 0.6], [0.0, 0.6],
    ]), 18), woodMat);
    leg.position.set(sx * (PW / 2 - 0.03), 0.04, 0.5);
    group.add(leg);
  }
  // Rückwand der Tastatur: Namensbrett mit Goldlinie, roter Filz am Tastenende
  wood(PW - 0.12, 0.09, 0.02, 0, 0.755, 0.31, woodDarkMat);
  box(PW - 0.3, 0.004, 0.001, goldMat, 0, 0.77, 0.3205);
  box(PW - 0.12, 0.008, 0.012, new THREE.MeshStandardMaterial({ color: 0x7a1218, roughness: 1 }), 0, PIANO.keyTop - 0.004, PIANO.keysFront - KEY.len - 0.006);
  // Klappe (geöffnet, im Gehäuse) als schräges Brett über den Tasten
  const fall = wood(PW - 0.12, 0.012, 0.12, 0, 0.82, 0.36);
  fall.rotation.x = -0.9;

  // ---------------------------------------------------------------- Tasten (je eine InstancedMesh für weiß und schwarz)
  const { keys, whites } = keyLayout();
  const span = whites * KEY.w;
  const ivory = new THREE.MeshStandardMaterial({ color: 0xf1e9d6, roughness: 0.35 });
  const ebony = new THREE.MeshStandardMaterial({ color: 0x121010, roughness: 0.3 });
  const wGeo = new THREE.BoxGeometry(KEY.w - 0.0012, 0.02, KEY.len);
  wGeo.translate(0, -0.01, -KEY.len / 2); // Ursprung an der Vorderkante oben
  const bGeo = new THREE.BoxGeometry(KEY.blackW, 0.012, KEY.blackLen);
  bGeo.translate(0, 0.006, -KEY.blackLen / 2);
  const whiteKeys = new THREE.InstancedMesh(wGeo, ivory, whites);
  const blackKeys = new THREE.InstancedMesh(bGeo, ebony, keys.length - whites);
  const slot = new Map(); // midi → { mesh, i, x, black }
  let wi = 0, bi = 0;
  for (const k of keys) {
    const x = -span / 2 + k.x * KEY.w;
    slot.set(k.midi, k.black ? { mesh: blackKeys, i: bi++, x, black: true } : { mesh: whiteKeys, i: wi++, x, black: false });
  }
  const m4 = new THREE.Matrix4(), pivot = new THREE.Matrix4(), rot = new THREE.Matrix4();
  const place = (s, angle) => {
    // um die Hinterkante kippen: die Vorderkante sinkt
    const len = s.black ? KEY.blackLen : KEY.len;
    // schwarze Tasten beginnen hinten an derselben Kante wie die weißen und sind kürzer
    m4.makeTranslation(s.x, PIANO.keyTop, PIANO.keysFront - (s.black ? KEY.len - KEY.blackLen : 0));
    pivot.makeTranslation(0, 0, -len);
    m4.multiply(pivot).multiply(rot.makeRotationX(angle)).multiply(pivot.invert());
    s.mesh.setMatrixAt(s.i, m4);
  };
  for (const s of slot.values()) place(s, 0);
  for (const m of [whiteKeys, blackKeys]) {
    m.userData.noShadow = m.userData.noContact = true; // bewegen sich: nicht in gebackene Schatten
    group.add(m);
  }
  // gedrückte Tasten federn sanft nach (Winkel folgt dem Zustand)
  const pressed = new Map(); // midi → { s, a, down }
  const press = (midi, down) => {
    const s = slot.get(midi);
    if (!s) return;
    const p = pressed.get(midi) || { s, a: 0, down };
    p.down = down;
    pressed.set(midi, p);
  };
  updaters.push((dt) => {
    if (!pressed.size) return;
    const touched = new Set();
    for (const [midi, p] of pressed) {
      const target = p.down ? KEY.travel : 0;
      p.a += (target - p.a) * Math.min(1, dt * (p.down ? 60 : 22));
      if (!p.down && p.a < 0.002) { p.a = 0; pressed.delete(midi); }
      place(p.s, p.a);
      touched.add(p.s.mesh);
    }
    for (const m of touched) m.instanceMatrix.needsUpdate = true;
  });

  // Notenpult mit aufgeschlagenem Heft
  wood(0.95, 0.02, 0.07, 0, 0.87, 0.345, woodDarkMat);
  box(0.95, 0.025, 0.006, woodDarkMat, 0, 0.887, 0.378);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.21), new THREE.MeshStandardMaterial({
    map: T.toTexture(sheetMusicCanvas()), roughness: 0.85, side: THREE.DoubleSide,
  }));
  {
    // Seiten wölben sich leicht vom Bund weg
    const p = sheet.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.05 - (p.getX(i) / 0.3) ** 2 * 0.012);
    sheet.geometry.computeVertexNormals();
  }
  sheet.position.set(0, 0.99, 0.352);
  sheet.rotation.x = -0.2;
  group.add(sheet);

  // Kerzenarme links und rechts an der Oberfüllung
  const candles = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(sx * (PW / 2 - 0.1), 1.0, 0.3);
    box(0.06, 0.1, 0.012, brassMat, 0, 0, 0.006, arm);
    const rod = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.01), new THREE.Vector3(sx * 0.03, -0.03, 0.06), new THREE.Vector3(sx * 0.05, -0.02, 0.12),
    ]), 12, 0.006, 6), brassMat);
    arm.add(rod);
    const c = candlestick(brassMat, candleMat, 0.025, 0.15, sx + 11);
    c.group.position.set(sx * 0.05, -0.03, 0.12);
    arm.add(c.group);
    candles.push(c);
    group.add(arm);
  }

  // Adventskranz auf dem Deckel: Kerzen brennen nach dem Datum
  const wreath = new THREE.Group();
  wreath.position.set(0.32, 1.37, 0.16);
  group.add(wreath);
  const ring = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    ring.push(new THREE.Vector3(Math.cos(a) * 0.13, 0.025, Math.sin(a) * 0.11));
  }
  wreath.add(greenery(ring, { count: 360, radius: 0.06, seed: 23, scale: 0.6 }));
  const adventMat = new THREE.MeshStandardMaterial({ color: 0x8a1018, roughness: 0.55, emissive: 0x2a0404, emissiveIntensity: 0.4 });
  const lit = adventCandles();
  for (let k = 0; k < 4; k++) {
    // brennende Kerzen sind kürzer heruntergebrannt, die erste am meisten
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const burnt = k < lit ? (lit - k) * 0.012 : 0;
    const h = 0.11 - burnt;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, h, 16), adventMat);
    c.position.set(Math.cos(a) * 0.13, 0.03 + h / 2, Math.sin(a) * 0.11);
    wreath.add(c);
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.01, 4), new THREE.MeshBasicMaterial({ color: 0x111111 }));
    wick.position.set(c.position.x, 0.03 + h + 0.005, c.position.z);
    wreath.add(wick);
    if (k < lit) {
      const flame = createCandleFlame(1, k + 31);
      flame.position.set(c.position.x, 0.03 + h + 0.004, c.position.z);
      wreath.add(flame);
    }
  }
  // Notenstapel links auf dem Deckel
  const paper = new THREE.MeshStandardMaterial({ color: 0xe6dcc2, roughness: 0.9 });
  const rnd = mulberry32(3);
  for (let k = 0; k < 4; k++) {
    const b = box(0.24, 0.006, 0.31, k === 3 ? new THREE.MeshStandardMaterial({ color: 0x4a1e14, roughness: 0.8 }) : paper, -0.42 + (rnd() - 0.5) * 0.02, 1.373 + k * 0.006, 0.16);
    b.rotation.y = (rnd() - 0.5) * 0.12;
  }

  // Pedale
  for (const sx of [-1, 1]) {
    const p = box(0.035, 0.012, 0.09, brassMat, sx * 0.06, 0.07, 0.33);
    p.rotation.x = 0.12;
  }

  // ---------------------------------------------------------------- Klavierbank
  const bench = new THREE.Group();
  bench.position.set(0, 0, PIANO.benchZ);
  group.add(bench);
  const seatGeo = new THREE.BoxGeometry(0.8, 0.06, 0.36, 8, 1, 4);
  {
    // Polster leicht gewölbt
    const p = seatGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) <= 0) continue;
      const fx = 1 - (p.getX(i) / 0.4) ** 2, fz = 1 - (p.getZ(i) / 0.18) ** 2;
      p.setY(i, p.getY(i) + 0.012 * Math.max(0, fx) * Math.max(0, fz));
    }
    seatGeo.computeVertexNormals();
  }
  const seat = new THREE.Mesh(seatGeo, velvetMat);
  seat.position.y = PIANO.benchH - 0.03;
  bench.add(seat);
  wood(0.78, 0.07, 0.34, 0, PIANO.benchH - 0.085, 0, woodMat, bench);
  for (const [x, z] of [[-0.36, -0.15], [0.36, -0.15], [-0.36, 0.15], [0.36, 0.15]]) {
    const leg = new THREE.Mesh(new THREE.LatheGeometry(V2([
      [0, 0], [0.018, 0], [0.024, 0.04], [0.018, 0.1], [0.026, 0.22], [0.016, 0.34], [0.022, 0.39], [0.022, 0.4], [0, 0.4],
    ]), 14), woodMat);
    leg.position.set(x, 0.0, z);
    bench.add(leg);
  }

  return {
    group, updaters, candles, press, bench,
    // Sitzplatz und Blickziel in lokalen Koordinaten
    seatEye: new THREE.Vector3(0, 1.24, PIANO.benchZ + 0.16),
    lookAt: new THREE.Vector3(0, 0.9, 0.4),
  };
}

// Goldene Leiste rund um eine Füllung
function frameBars(parent, w, h, t, mat, center) {
  for (const [bw, bh, x, y] of [[w + 2 * t, t, 0, h / 2 + t / 2], [w + 2 * t, t, 0, -h / 2 - t / 2], [t, h, -w / 2 - t / 2, 0], [t, h, w / 2 + t / 2, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.012), mat);
    m.position.set(center.x + x, center.y + y, center.z);
    parent.add(m);
  }
}
