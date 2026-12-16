// Tannenzweige als gekreuzte, transparente Karten mit gemalten Nadeln.
// Wird für den Weihnachtsbaum, die Girlanden, das Gesteck und die Tannen vor dem Fenster benutzt.
import * as THREE from 'three';
import * as T from './textures.js';
import { mulberry32 } from './util.js';

const texCache = {};
function sprigTexture(snowy) {
  const k = snowy ? 's' : 'g';
  if (!texCache[k]) texCache[k] = T.toTexture(T.sprigCanvas(snowy));
  return texCache[k];
}

// Zweig entlang +Y, Basis im Ursprung. Zwei Karten über Kreuz, leicht gewölbt.
export function sprigGeometry(len = 0.26, width = 0.13) {
  const a = new THREE.PlaneGeometry(width, len, 1, 4);
  const b = new THREE.PlaneGeometry(width * 0.65, len, 1, 4);
  b.rotateY(Math.PI / 2);
  for (const g of [a, b]) {
    g.translate(0, len / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / len;
      // Wölbung: Mitte etwas höher als die Ränder, Spitze hängt leicht
      p.setZ(i, p.getZ(i) - y * y * len * 0.12);
      if (g === a) p.setZ(i, p.getZ(i) - Math.abs(p.getX(i)) * 0.35);
    }
    g.computeVertexNormals();
  }
  const merged = mergeTwo(a, b);
  a.dispose(); b.dispose();
  return merged;
}

function mergeTwo(a, b) {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const A = a.attributes[name], B = b.attributes[name];
    const arr = new Float32Array(A.array.length + B.array.length);
    arr.set(A.array); arr.set(B.array, A.array.length);
    g.setAttribute(name, new THREE.BufferAttribute(arr, A.itemSize));
  }
  const ia = a.index.array, ib = b.index.array, off = a.attributes.position.count;
  const idx = new Uint16Array(ia.length + ib.length);
  idx.set(ia);
  for (let i = 0; i < ib.length; i++) idx[ia.length + i] = ib[i] + off;
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// Zweig zeigt entlang dir, flache Seite möglichst nach oben (Spitze hängt dann nach unten).
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
const WORLD_UP = new THREE.Vector3(0, 1, 0);
export function orientSprig(q, dir, roll = 0) {
  _y.copy(dir).normalize();
  _z.copy(WORLD_UP).addScaledVector(_y, -WORLD_UP.dot(_y));
  if (_z.lengthSq() < 1e-4) _z.set(1, 0, 0).addScaledVector(_y, -_y.x);
  _z.normalize();
  _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z);
  q.setFromRotationMatrix(_m);
  if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll));
  return q;
}

export function sprigMaterial({ snowy = false, emissive = 0x000000, emissiveIntensity = 0, unlit = false, color = 0xffffff } = {}) {
  if (unlit) {
    // draußen: nur Mondlicht-Farbton, unbeeinflusst von den warmen Lampen im Raum
    return new THREE.MeshBasicMaterial({ map: sprigTexture(snowy), color, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true });
  }
  return new THREE.MeshStandardMaterial({
    map: sprigTexture(snowy),
    color: 0xffffff,
    roughness: 0.8,
    side: THREE.DoubleSide,
    alphaTest: 0.42,
    alphaToCoverage: true,
    emissive, emissiveIntensity,
  });
}

// Verschneite Tanne für draußen
export function snowyFir({ height = 3, radius = 1.1, count = 900, seed = 1 } = {}) {
  const rnd = mulberry32(seed * 977 + 3);
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, height * 0.3, 8), new THREE.MeshBasicMaterial({ color: 0x07090d }));
  trunk.position.y = height * 0.15;
  g.add(trunk);
  const core = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.7, height * 0.85, 12, 1),
    new THREE.MeshBasicMaterial({ color: 0x05080b }));
  core.position.y = height * 0.15 + height * 0.85 / 2;
  g.add(core);
  const geo = sprigGeometry(0.5, 0.26);
  const mesh = new THREE.InstancedMesh(geo, sprigMaterial({ snowy: true, unlit: true, color: 0x7f8fae }), count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const dir = new THREE.Vector3(), col = new THREE.Color();
  const h0 = height * 0.18;
  for (let i = 0; i < count; i++) {
    const h = h0 + Math.pow(rnd(), 1.2) * (height - h0);
    const R = radius * Math.pow(1 - (h - h0) / (height - h0), 0.95) + 0.05;
    const a = rnd() * Math.PI * 2;
    const rr = R * (0.4 + 0.6 * Math.sqrt(rnd()));
    p.set(Math.cos(a) * rr, h, Math.sin(a) * rr);
    dir.set(Math.cos(a), -0.35 - rnd() * 0.3, Math.sin(a)).normalize();
    orientSprig(q, dir, (rnd() - 0.5) * 0.6);
    const sc = (0.6 + rnd() * 0.5) * (0.5 + R / radius);
    s.set(sc, sc, sc);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
    col.setScalar(0.5 + rnd() * 0.5);
    mesh.setColorAt(i, col);
  }
  g.add(mesh);
  return g;
}
