// Viktorianisches Silberbesteck („Fiddle“-Muster): Gabel, Messer mit Elfenbeingriff, Löffel.
// Alle Teile liegen flach auf dem Tisch, Griff zum Gast (+z), Spitze vom Gast weg (-z).
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// Breite des Griffs (Fiddle-Form mit Schultern am Hals). y: 0 = Griffende.
function handleWidth(y, len) {
  const k = len / 0.12; // Griffe unterschiedlich lang
  const yy = y / k;
  if (yy < 0.012) return 0.024 * Math.sqrt(Math.max(0, 1 - Math.pow((0.012 - yy) / 0.012, 2))) * 0.92 + 0.002;
  if (yy < 0.04) return lerp(0.024, 0.02, (yy - 0.012) / 0.028);
  if (yy < 0.1) return lerp(0.02, 0.0085, smooth(0.04, 0.1, yy));
  if (yy < 0.112) return 0.0085 + Math.sin(((yy - 0.1) / 0.012) * Math.PI) * 0.0045; // Schultern
  return 0.0075;
}

// Umriss aus einer rechten Kontur, gespiegelt
function outlineFromRight(right, topPts = []) {
  const shape = new THREE.Shape();
  shape.moveTo(0, right[0][1]);
  for (const [x, y] of right) shape.lineTo(x, y);
  for (const [x, y] of topPts) shape.lineTo(x, y);
  for (let i = right.length - 1; i >= 0; i--) shape.lineTo(-right[i][0], right[i][1]);
  shape.closePath();
  return shape;
}

function extrudeFlat(shape, thick, bend) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thick, bevelEnabled: true, bevelThickness: thick * 0.35, bevelSize: Math.min(0.0009, thick * 0.4), bevelSegments: 4, curveSegments: 10,
  });
  g.rotateX(-Math.PI / 2); // Länge → -z, Dicke → +y
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const s = -p.getZ(i);
    p.setY(i, p.getY(i) + thick * 0.35 + bend(s));
  }
  // Weiche Normalen über Fase und Kontur, nur echte Kanten (> 50°) bleiben hart
  const out = toCreasedNormals(g, THREE.MathUtils.degToRad(50));
  g.dispose();
  return out;
}

function handleRight(len, step = 0.0015) {
  const pts = [];
  for (let y = 0.0005; y <= len + 1e-6; y += step) pts.push([handleWidth(y, len) / 2, y]);
  return pts;
}

export function forkGeometry() {
  const H = 0.12, L = 0.19;
  const right = handleRight(H);
  // Hals weitet sich zum Kopf
  for (let y = H + 0.003; y <= 0.15; y += 0.003) right.push([lerp(0.0075, 0.025, smooth(H, 0.146, y)) / 2, y]);
  // Zinken (4) von rechts nach links
  const top = [];
  const n = 4, slot = 0.0026, half = 0.0125;
  const tw = (half * 2 - slot * (n - 1)) / n;
  let x = half;
  for (let i = 0; i < n; i++) {
    const x0 = x, x1 = x - tw;
    top.push([x0, 0.17], [x0 - tw * 0.2, 0.186], [x0 - tw * 0.45, L], [x1 + tw * 0.35, L - 0.001], [x1 + tw * 0.05, 0.178]);
    if (i < n - 1) top.push([x1, 0.156], [x1 - slot / 2, 0.1545], [x1 - slot, 0.156]);
    x = x1 - slot;
  }
  const shape = outlineFromRight(right, top);
  // Griffende und Zinken leicht angehoben, Hals liegt auf
  return extrudeFlat(shape, 0.0022, (s) => 0.005 * (1 - smooth(0.0, 0.06, s)) + 0.004 * smooth(0.14, 0.19, s));
}

export function spoonGeometries(scale = 1) {
  const H = 0.125;
  const right = handleRight(H);
  right.push([0.0075 / 2, H + 0.004]);
  const shape = outlineFromRight(right);
  // Seitenprofil: Griffende leicht angehoben, dann ein gleichmäßiger Bogen,
  // der immer steiler zur Laffe hin ansteigt (kein Knick am Hals)
  const handle = extrudeFlat(shape, 0.0022, (s) => {
    const t = Math.min(1, Math.max(0, (s - 0.018) / (H + 0.004 - 0.018)));
    return 0.0035 * (1 - smooth(0, 0.04, s)) + 0.0082 * t * t;
  });
  // Laffe: halbe Ellipsoid-Schale, Öffnung nach oben
  const bowl = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  bowl.scale(0.021, 0.0085, 0.036);
  bowl.translate(0, 0.0105, -(H + 0.036));
  const rim = new THREE.TorusGeometry(1, 0.06, 6, 40);
  rim.rotateX(Math.PI / 2);
  rim.scale(0.021, 0.02, 0.036);
  rim.translate(0, 0.0105, -(H + 0.036));
  for (const g of [handle, bowl, rim]) g.scale(scale, scale, scale);
  return [handle, bowl, rim];
}

export function knifeGeometries() {
  // Griff (Elfenbein): leicht gebauchter Pistolengriff
  const right = [];
  for (let y = 0.0005; y <= 0.092; y += 0.003) {
    const w = y < 0.01 ? 0.017 * Math.sqrt(y / 0.01) + 0.002 : lerp(0.019, 0.0135, smooth(0.01, 0.092, y));
    right.push([w / 2, y]);
  }
  const handle = extrudeFlat(outlineFromRight(right), 0.007, (s) => 0.002 * (1 - smooth(0, 0.05, s)));
  // Zwinge (Silber)
  const bol = new THREE.CylinderGeometry(0.0072, 0.0068, 0.012, 16);
  bol.rotateX(Math.PI / 2);
  bol.scale(1, 0.62, 1);
  bol.translate(0, 0.0048, -0.098);
  // Klinge: gerader Rücken (außen, +x), Schneide mit Bauch zum Teller (-x), runde Spitze
  const blade = new THREE.Shape();
  const y0 = 0.103, y1 = 0.222;
  blade.moveTo(0.0045, y0);
  blade.lineTo(0.0075, y0 + 0.006);
  blade.lineTo(0.0075, y1 - 0.02);
  blade.quadraticCurveTo(0.0074, y1, -0.002, y1);
  blade.quadraticCurveTo(-0.0105, y1 - 0.006, -0.011, y1 - 0.03);
  blade.lineTo(-0.0102, y0 + 0.012);
  blade.quadraticCurveTo(-0.0085, y0 + 0.002, -0.0045, y0);
  blade.closePath();
  const bladeGeo = extrudeFlat(blade, 0.0012, () => 0.0028);
  return { handle, silver: [bol, bladeGeo] };
}

export function silverMaterial() {
  return new THREE.MeshStandardMaterial({ color: 0xe4e4ea, metalness: 1, roughness: 0.26, side: THREE.DoubleSide });
}

// Komplettes Besteck für ein Gedeck (links Gabel, rechts Messer und Löffel, oben Dessertlöffel)
export function cutlerySet(silver, ivory) {
  const g = new THREE.Group();
  const fork = new THREE.Mesh(forkGeometry(), silver);
  fork.position.set(-0.205, 0, 0.1);
  g.add(fork);
  const kn = knifeGeometries();
  const knife = new THREE.Group();
  knife.add(new THREE.Mesh(kn.handle, ivory));
  for (const k of kn.silver) knife.add(new THREE.Mesh(k, silver));
  knife.position.set(0.2, 0, 0.11);
  g.add(knife);
  const spoon = new THREE.Group();
  for (const s of spoonGeometries()) spoon.add(new THREE.Mesh(s, silver));
  spoon.position.set(0.24, 0, 0.11);
  g.add(spoon);
  const dessert = new THREE.Group();
  for (const s of spoonGeometries(0.78)) dessert.add(new THREE.Mesh(s, silver));
  dessert.rotation.y = Math.PI / 2; // Laffe nach links, Griff nach rechts
  dessert.position.set(0.078, 0, -0.205);
  g.add(dessert);
  return g;
}
