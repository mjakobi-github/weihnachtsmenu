// Gestrickter Weihnachtsstrumpf: weicher, runder Körper entlang einer Kurve,
// Strickmuster mit Norweger-Bordüre, Ferse und Spitze in Creme, flauschige Stulpe.
import * as THREE from 'three';
import * as T from './textures.js';
import { mulberry32, fbm } from './util.js';

const cache = {};
function knitCanvas(base, accent) {
  const key = base + accent;
  if (cache[key]) return cache[key];
  const W = 256, H = 512;
  const c = T.canvas(W, H), ctx = c.getContext('2d');
  const bump = T.canvas(W, H), bx = bump.getContext('2d');
  ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
  bx.fillStyle = '#000'; bx.fillRect(0, 0, W, H);
  // Bereiche: v (y) läuft von oben (Stulpe) bis zur Spitze; u (x) rund um den Strumpf, Ferse bei u≈0/1
  const cols = 14, rows = 46;
  const cw = W / cols, rh = H / rows;
  const colorAt = (u, v, r) => {
    if (v > 0.86) return accent; // Spitze
    if (v > 0.56 && v < 0.72 && (u < 0.17 || u > 0.83)) return accent; // Ferse
    // Bordüre: Streifen + kleines Rautenmuster
    if (r === 3 || r === 11) return accent;
    if (r >= 5 && r <= 9) {
      const cx = Math.floor(u * cols) % 7, ry = r - 7;
      if (Math.abs(cx - 3) + Math.abs(ry) === 2 || (cx === 3 && ry === 0)) return accent;
    }
    if (r === 14) return accent;
    return null;
  };
  const rnd = mulberry32(5);
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const u = (k + 0.5) / cols, v = (r + 0.5) / rows;
      const col = colorAt(u, v, r) || base;
      const x = k * cw, y = r * rh;
      // V-Masche: zwei schräge, abgerundete Schlaufen
      for (const side of [-1, 1]) {
        ctx.fillStyle = col;
        ctx.save();
        ctx.translate(x + cw / 2 + side * cw * 0.22, y + rh * 0.55);
        ctx.rotate(side * -0.55);
        ctx.beginPath();
        ctx.ellipse(0, 0, cw * 0.26, rh * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
        // Schattierung der Masche
        const sh = ctx.createRadialGradient(0, -rh * 0.2, 0, 0, 0, rh * 0.8);
        sh.addColorStop(0, 'rgba(255,255,255,0.06)');
        sh.addColorStop(1, 'rgba(0,0,0,0.3)');
        ctx.fillStyle = sh; ctx.fill();
        ctx.restore();
        bx.save();
        bx.translate(x + cw / 2 + side * cw * 0.22, y + rh * 0.55);
        bx.rotate(side * -0.55);
        const bg = bx.createRadialGradient(0, 0, 0, 0, 0, rh * 0.8);
        bg.addColorStop(0, '#fff'); bg.addColorStop(1, '#000');
        bx.fillStyle = bg;
        bx.beginPath(); bx.ellipse(0, 0, cw * 0.26, rh * 0.78, 0, 0, Math.PI * 2); bx.fill();
        bx.restore();
      }
    }
  }
  // feine Wollfusseln
  ctx.globalAlpha = 0.08;
  for (let i = 0; i < 1600; i++) {
    ctx.strokeStyle = rnd() > 0.5 ? '#fff' : '#000';
    const x = rnd() * W, y = rnd() * H, a = rnd() * Math.PI;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  cache[key] = { map: T.toTexture(c), bump: T.toTexture(bump, { srgb: false }) };
  for (const t of Object.values(cache[key])) t.wrapS = THREE.RepeatWrapping;
  return cache[key];
}

let furTex = null;
function furCanvas() {
  if (furTex) return furTex;
  const c = T.canvas(256, 128), ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
    const n = fbm(x / 8, y / 8, { octaves: 4, seed: 3, period: 32 });
    const v = 175 + n * 80;
    const i = (y * 256 + x) * 4;
    img.data[i] = v; img.data[i + 1] = v * 0.96; img.data[i + 2] = v * 0.88; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  furTex = T.toTexture(c);
  return furTex;
}

// Röhre entlang der Kurve mit wechselndem Radius; Querschnitt elliptisch (flach zur Wand hin).
function sweep(curve, radius, { seg = 72, ring = 32, flat = 0.4, uOff = 0 } = {}) {
  const pos = [], uv = [], idx = [];
  const P = new THREE.Vector3(), Tn = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    curve.getPointAt(t, P);
    curve.getTangentAt(t, Tn);
    N.set(-Tn.y, Tn.x, 0).normalize();
    const r = radius(t);
    for (let j = 0; j <= ring; j++) {
      const phi = (j / ring) * Math.PI * 2;
      pos.push(P.x + N.x * Math.cos(phi) * r, P.y + N.y * Math.cos(phi) * r, P.z + Math.sin(phi) * r * flat);
      uv.push(j / ring + uOff, 1 - t);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < ring; j++) {
    const a = i * (ring + 1) + j, b = a + ring + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// side = 1: Spitze zeigt nach links (-x), side = -1: nach rechts
export function stocking({ base = '#7a1016', accent = '#eadfc8', side = 1, seed = 1 } = {}) {
  const group = new THREE.Group();
  const s = side;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(0.002 * s, -0.16, 0),
    new THREE.Vector3(0.004 * s, -0.28, 0),
    new THREE.Vector3(-0.025 * s, -0.365, 0),
    new THREE.Vector3(-0.1 * s, -0.4, 0),
    new THREE.Vector3(-0.175 * s, -0.393, 0),
  ], false, 'centripetal');
  const radius = (t) => {
    let r = 0.068 - 0.005 * Math.sin(t * Math.PI * 1.1);
    r += 0.006 * Math.exp(-Math.pow((t - 0.62) / 0.07, 2)); // Ferse
    if (t > 0.86) r *= Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.86) / 0.14, 2)));
    return Math.max(r, 0.0005);
  };
  const tex = knitCanvas(base, accent);
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex.map, bumpMap: tex.bump, bumpScale: 0.5, roughness: 0.95,
    sheen: 0.35, sheenRoughness: 0.7, sheenColor: new THREE.Color(base).multiplyScalar(1.6),
    side: THREE.DoubleSide,
  });
  const body = new THREE.Mesh(sweep(curve, radius, { uOff: s > 0 ? 0 : 0.5 }), mat);
  group.add(body);

  // Stulpe: flauschiger Ring, etwas weiter als der Strumpf
  const prof = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    prof.push(new THREE.Vector2(0.074 + Math.sin(a) * 0.016, 0.045 - Math.cos(a) * 0.045));
  }
  const cuffGeo = new THREE.LatheGeometry(prof, 48);
  const rnd = mulberry32(seed);
  const p = cuffGeo.attributes.position;
  const ph1 = rnd() * 6, ph2 = rnd() * 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const k = 1 + 0.06 * Math.sin(a * 7 + ph1 + y * 40) + 0.04 * Math.sin(a * 13 + ph2);
    p.setXYZ(i, x * k, y, z * k * 0.5);
  }
  cuffGeo.computeVertexNormals();
  const fur = new THREE.MeshPhysicalMaterial({
    color: 0xb8ad9c, map: furCanvas(), bumpMap: furCanvas(), bumpScale: 3, roughness: 1,
    sheen: 1, sheenRoughness: 0.85, sheenColor: new THREE.Color(1, 0.97, 0.9),
  });
  const cuff = new THREE.Mesh(cuffGeo, fur);
  cuff.position.y = -0.07;
  group.add(cuff);
  // Deckel der Stulpe (dunkles Inneres)
  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.07, 32), new THREE.MeshStandardMaterial({ color: 0x1a0606, roughness: 1 }));
  inner.rotation.x = -Math.PI / 2;
  inner.scale.y = 0.5;
  inner.position.y = 0.012;
  group.add(inner);
  // Aufhänger: Schlaufe aus Kordel zum Haken am Sims
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 20, Math.PI * 1.3), new THREE.MeshStandardMaterial({ color: 0xc9a050, metalness: 0.6, roughness: 0.4 }));
  loop.rotation.z = Math.PI * -0.15;
  loop.position.set(0.04 * s, 0.03, -0.02);
  group.add(loop);
  return group;
}
