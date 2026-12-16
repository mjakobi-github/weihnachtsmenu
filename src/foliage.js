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

// Verschneite Tanne für draußen: Etagen aus hängenden Astkränzen um einen dunklen Stamm.
// Jede Etage ist ein gewellter Schirm (ein Buckel je Ast, Astspitzen hängen tiefer),
// oben mit Schnee, von unten gesehen dunkle Nadeln. Alle Etagen in einem Mesh.
let firTierTex = null;
export function snowyFir({ height = 3, radius = 1.1, seed = 1, tint = 0x8b9bbb } = {}) {
  const rnd = mulberry32(seed * 977 + 3);
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, height * 0.5, 8), new THREE.MeshBasicMaterial({ color: 0x07090d }));
  trunk.position.y = height * 0.25;
  g.add(trunk);
  const pos = [], uv = [], idx = [];
  const NS = 40, NR = 6;
  const h0 = height * 0.14;
  const tiers = Math.round(height / 0.24);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1); // 0 unten, 1 Spitze
    const yTop = h0 + Math.pow(t, 0.92) * (height - h0) * 0.93 + (rnd() - 0.5) * 0.04;
    const R = radius * Math.pow(1 - t, 0.85) * (0.9 + rnd() * 0.2) + 0.1;
    const nb = Math.max(4, Math.round(5 + (1 - t) * 3 + rnd()));
    const phase = rnd() * Math.PI * 2;
    const droop = 0.42 + (1 - t) * 0.3;
    const wob = [rnd() * 6, rnd() * 6];
    const base = pos.length / 3;
    for (let j = 0; j <= NR; j++) {
      const s = 0.06 + 0.94 * (j / NR);
      for (let k = 0; k <= NS; k++) {
        const a = phase + (k / NS) * Math.PI * 2;
        const bump = Math.pow(0.5 + 0.5 * Math.cos(nb * (a - phase)), 1.6); // 1 über dem Ast, 0 dazwischen
        const irregular = 0.9 + 0.1 * Math.sin(a * 3 + wob[0]) + 0.06 * Math.sin(a * 5 + wob[1]);
        const rr = R * s * (0.74 + 0.26 * bump) * irregular;
        const y = yTop - R * (0.18 * s + droop * s * s * (0.55 + 0.45 * bump));
        pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
        uv.push(((a - phase) / (Math.PI * 2)) * nb + 0.5, 1 - s);
      }
    }
    for (let j = 0; j < NR; j++) {
      for (let k = 0; k < NS; k++) {
        const a = base + j * (NS + 1) + k, b = a + NS + 1;
        // Vorderseite zeigt nach oben/außen
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  if (!firTierTex) {
    firTierTex = T.toTexture(T.firTierCanvas());
    firTierTex.wrapS = THREE.RepeatWrapping;
  }
  // nur Mondlicht-Farbton; Unterseiten zeigen die dunklen Nadeln statt Schnee
  const mat = new THREE.MeshBasicMaterial({ map: firTierTex, color: tint, side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true });
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.045, 0.07, 0.06) * (0.6 + 0.4 * vMapUv.y);');
  };
  const crown = new THREE.Mesh(geo, mat);
  g.add(crown);
  // Spitze
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, height * 0.09, 6), new THREE.MeshBasicMaterial({ color: 0x0b140f }));
  tip.position.y = height * 0.985;
  g.add(tip);
  return g;
}
