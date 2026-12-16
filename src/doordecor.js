// Schmuck an der Tür: Tannenkranz mit Samtschleife auf der Innenseite des Türblatts
// und ein Mistelzweig, der an einem Samtband vor dem Türsturz von der Decke hängt.
import * as THREE from 'three';
import { mulberry32 } from './util.js';

// Samtschleife: zwei Schlaufen, Knoten und zwei Bänder. Liegt in der xy-Ebene, Vorderseite +z.
export function velvetBow(mat, size = 1) {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.011, 8, 20), mat);
    loop.scale.set(1.25, 0.75, 0.55);
    loop.position.set(sx * 0.04, 0.004, 0);
    loop.rotation.z = sx * 0.25;
    g.add(loop);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.1, 0.006), mat);
    tail.position.set(sx * 0.022, -0.055, 0.004);
    tail.rotation.z = sx * 0.32;
    g.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 8), mat);
  knot.scale.set(1, 1.1, 0.7);
  knot.position.z = 0.006;
  g.add(knot);
  g.scale.setScalar(size);
  return g;
}

// Kranz für die Tür: Mittelpunkt im Ursprung, hängt in der xy-Ebene, Schauseite +z
export function doorWreath({ greenery, velvetMat, goldMat, radius = 0.19 }) {
  const g = new THREE.Group();
  const ring = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ring.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0.035));
  }
  g.add(greenery(ring, { count: 520, radius: 0.075, seed: 41, scale: 0.75, forward: true }));
  // kleine Goldkugeln zwischen dem Grün
  const rnd = mulberry32(19);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + rnd() * 0.4;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.016, 14, 10), goldMat);
    b.position.set(Math.cos(a) * radius * (0.92 + rnd() * 0.16), Math.sin(a) * radius * (0.92 + rnd() * 0.16), 0.06);
    g.add(b);
  }
  const bow = velvetBow(velvetMat, 1.3);
  bow.position.set(0, radius + 0.01, 0.075);
  g.add(bow);
  return g;
}

// Mistelzweig: gegabelte Zweige mit paarigen, länglichen Blättern und weißen Beeren.
// Ursprung am oberen Ende des Bandes; der Busch hängt um `drop` darunter.
export function mistletoe({ velvetMat, drop = 0.55 }) {
  const g = new THREE.Group();
  const rnd = mulberry32(27);
  // Band von der Decke
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.022, drop, 0.004), velvetMat);
  ribbon.position.y = -drop / 2;
  g.add(ribbon);
  const bunch = new THREE.Group();
  bunch.position.y = -drop - 0.07;
  g.add(bunch);
  const bow = velvetBow(velvetMat, 0.9);
  bow.position.set(0, -drop + 0.01, 0.01);
  g.add(bow);
  const bow2 = bow.clone();
  bow2.rotation.y = Math.PI;
  bow2.position.z = -0.01;
  g.add(bow2);

  // Blatt: länglich, zum Stiel hin schmal, leicht gewölbt
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.012, 0.012, 0.016, 0.04, 0.008, 0.058);
  leafShape.bezierCurveTo(0.004, 0.064, -0.004, 0.064, -0.008, 0.058);
  leafShape.bezierCurveTo(-0.016, 0.04, -0.012, 0.012, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 6);
  {
    const p = leafGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, -((p.getX(i) / 0.016) ** 2) * 0.004 + (p.getY(i) / 0.06) ** 2 * 0.006);
    leafGeo.computeVertexNormals();
  }
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x8c9a46, roughness: 0.55, side: THREE.DoubleSide });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x7c8a3e, roughness: 0.7 });
  const berryMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e4, roughness: 0.25, emissive: 0x2a2a22, emissiveIntensity: 0.5 });
  const leaves = [], berries = [], stems = [];
  const up = new THREE.Vector3(0, 1, 0);
  // Zweige gabeln sich zweimal; an den Enden je zwei Blätter und ein paar Beeren
  const grow = (from, dir, len, depth) => {
    const to = from.clone().addScaledVector(dir, len);
    stems.push([from, to]);
    if (depth < 2) {
      const side = new THREE.Vector3().crossVectors(dir, up).normalize();
      if (side.lengthSq() < 0.01) side.set(1, 0, 0);
      for (const s of [-1, 1]) {
        const d = dir.clone().applyAxisAngle(side, s * (0.5 + rnd() * 0.25)).applyAxisAngle(dir, rnd() * 1.2).normalize();
        grow(to, d, len * 0.8, depth + 1);
      }
    } else {
      for (const s of [-1, 1]) leaves.push({ at: to, dir, roll: s, spread: 0.5 + rnd() * 0.3 });
      for (let k = 0; k < 2 + Math.floor(rnd() * 2); k++) berries.push(to.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.014, (rnd() - 0.5) * 0.01, (rnd() - 0.5) * 0.014)));
    }
  };
  const N = 11;
  for (let k = 0; k < N; k++) {
    // nach allen Seiten und überwiegend nach unten, damit eine hängende Kugel entsteht
    const a = (k / N) * Math.PI * 2 + rnd() * 0.3;
    const y = k < 3 ? 0.4 : -0.2 - rnd() * 0.8;
    grow(new THREE.Vector3(), new THREE.Vector3(Math.cos(a), y, Math.sin(a)).normalize(), 0.045, 0);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1);
  const stemMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0022, 0.0028, 1, 5), stemMat, stems.length);
  stems.forEach(([a, b], i) => {
    const d = b.clone().sub(a);
    q.setFromUnitVectors(up, d.clone().normalize());
    m4.compose(a.clone().lerp(b, 0.5), q, new THREE.Vector3(1, d.length(), 1));
    stemMesh.setMatrixAt(i, m4);
  });
  bunch.add(stemMesh);
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, leaves.length);
  leaves.forEach((l, i) => {
    // Blatt in Zweigrichtung, um den Zweig gedreht und seitlich abgespreizt
    const base = new THREE.Quaternion().setFromUnitVectors(up, l.dir);
    const spread = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), l.roll * l.spread);
    q.copy(base).multiply(spread);
    const sc = 0.85 + rnd() * 0.35;
    m4.compose(l.at, q, s1.clone().setScalar(sc));
    leafMesh.setMatrixAt(i, m4);
  });
  bunch.add(leafMesh);
  const berryMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0055, 10, 8), berryMat, berries.length);
  berries.forEach((b, i) => { m4.makeTranslation(b.x, b.y, b.z); berryMesh.setMatrixAt(i, m4); });
  bunch.add(berryMesh);
  return g;
}
