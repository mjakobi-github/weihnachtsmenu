// Viktorianische Sitzmöbel: Ohrensessel mit Knopfheftung und Ballonlehnstuhl.
// Lokale Koordinaten: Sitzfläche zeigt nach +z, Boden bei y = 0.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function velvetMaterial(color = 0x5a0e14) {
  return new THREE.MeshPhysicalMaterial({
    color, roughness: 0.82, sheen: 1, sheenRoughness: 0.38, sheenColor: new THREE.Color(0xc0505c),
  });
}

// Oberseite einer Geometrie leicht wölben (Polster)
function crown(geo, amount, hx, hz, minY = 0) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y <= minY) continue;
    const fx = Math.max(0, 1 - Math.pow(p.getX(i) / hx, 2));
    const fz = Math.max(0, 1 - Math.pow(p.getZ(i) / hz, 2));
    p.setY(i, y + amount * fx * fz);
  }
  geo.computeVertexNormals();
  return geo;
}

function turnedLeg(profile, mat, segs = 20) {
  return new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs), mat);
}

// Messing-Ziernägel entlang einer Strecke
function nailRow(points, spacing, brass, radius = 0.0045) {
  const curve = new THREE.CatmullRomCurve3(points);
  const n = Math.max(2, Math.floor(curve.getLength() / spacing));
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(radius, 8, 6), brass, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    m.makeTranslation(curve.getPointAt((i + 0.5) / n));
    mesh.setMatrixAt(i, m);
  }
  return mesh;
}

// Rechteck mit runden Ecken als Kurve in der xz-Ebene (für Kordeln/Nagelreihen)
function roundedRectPoints(w, d, r, y, seg = 6) {
  const pts = [];
  const cs = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, Math.PI / 2], [-w / 2 + r, -d / 2 + r, Math.PI], [w / 2 - r, -d / 2 + r, Math.PI * 1.5]];
  for (const [cx, cz, a0] of cs) {
    for (let k = 0; k <= seg; k++) {
      const a = a0 + (k / seg) * Math.PI / 2;
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r));
    }
  }
  return pts;
}

// Getuftete Fläche (Chesterfield-Rautenheftung) mit Knöpfen
function tuftedPanel(w, h, velvet, { cols = 4, rows = 5, bulge = 0.045, depth = 0.028 } = {}) {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(w, h, 72, 84);
  const dx = w / cols, dy = h / rows;
  const sigma = 0.02;
  const buttons = [];
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const ex = 1 - Math.pow(Math.abs(2 * x / w), 6), ey = 1 - Math.pow(Math.abs(2 * y / h), 6);
    let z = bulge * Math.max(0, ex) * Math.max(0, ey);
    // Rauten-Koordinaten: Knöpfe dort, wo a und b ganzzahlig sind
    const a = x / dx + y / dy, b = x / dx - y / dy;
    const da = Math.abs(a - Math.round(a)), db = Math.abs(b - Math.round(b));
    const ia = Math.round(a), ib = Math.round(b);
    const onButton = (ia + ib) % 2 === 0;
    const crease = Math.exp(-Math.pow(da * dx * 0.7 / 0.008, 2)) + Math.exp(-Math.pow(db * dx * 0.7 / 0.008, 2));
    z -= 0.007 * Math.min(1, crease) * ex * ey;
    // Knopfvertiefung
    const bx = (ia + ib) / 2 * dx, by = (ia - ib) / 2 * dy;
    if (onButton) {
      const d2 = (x - bx) ** 2 + (y - by) ** 2;
      z -= depth * Math.exp(-d2 / (2 * sigma * sigma)) * Math.max(0, ex) * Math.max(0, ey);
    }
    p.setZ(i, z);
  }
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, velvet));
  // Knöpfe
  for (let ia = -cols * 2; ia <= cols * 2; ia++) {
    for (let ib = -cols * 2; ib <= cols * 2; ib++) {
      if ((ia + ib) % 2 !== 0) continue;
      const bx = (ia + ib) / 2 * dx, by = (ia - ib) / 2 * dy;
      if (Math.abs(bx) > w / 2 - dx * 0.45 || Math.abs(by) > h / 2 - dy * 0.45) continue;
      buttons.push([bx, by]);
    }
  }
  const bm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0085, 10, 8), velvet, buttons.length);
  const m = new THREE.Matrix4();
  buttons.forEach(([bx, by], i) => {
    const ex = 1 - Math.pow(Math.abs(2 * bx / w), 6), ey = 1 - Math.pow(Math.abs(2 * by / h), 6);
    m.makeScale(1, 1, 0.6);
    m.setPosition(bx, by, bulge * ex * ey - depth + 0.004);
    bm.setMatrixAt(i, m);
  });
  g.add(bm);
  return g;
}

// Fransenborte (Bullion-Fransen) entlang einer Strecke
function fringe(points, mat, { len = 0.07, spacing = 0.009, radius = 0.0035 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points);
  const n = Math.floor(curve.getLength() / spacing);
  const geo = new THREE.CylinderGeometry(radius, radius * 0.8, len, 5);
  geo.translate(0, -len / 2, 0);
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const pt = curve.getPointAt((i + 0.5) / n);
    m.makeRotationFromEuler(new THREE.Euler(Math.sin(i * 2.3) * 0.08, 0, Math.cos(i * 1.7) * 0.08));
    m.setPosition(pt);
    mesh.setMatrixAt(i, m);
  }
  return mesh;
}

export function wingChair(velvet, wood, brass) {
  const g = new THREE.Group();
  const darkVelvet = velvet.clone();
  darkVelvet.color.multiplyScalar(0.7);
  const fringeMat = new THREE.MeshStandardMaterial({ color: 0x8a5a2a, metalness: 0.35, roughness: 0.55 });

  const BASE_Y = 0.17, SEAT_Y = 0.4;
  // Beine: kurze gedrechselte Beine mit Messingrollen
  const legProf = [[0, 0.025], [0.018, 0.025], [0.026, 0.04], [0.034, 0.065], [0.03, 0.09], [0.022, 0.11], [0.027, 0.13], [0.034, 0.15], [0.036, BASE_Y], [0, BASE_Y]];
  for (const [x, z] of [[-0.35, 0.31], [0.35, 0.31], [-0.35, -0.31], [0.35, -0.31]]) {
    const leg = turnedLeg(legProf, wood);
    leg.position.set(x, 0, z);
    g.add(leg);
    const caster = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), brass);
    caster.position.set(x, 0.018, z);
    g.add(caster);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.017, 0.012, 14), brass);
    cup.position.set(x, 0.03, z);
    g.add(cup);
  }
  // Sockel (gepolstert), Sichtholzleiste unten
  const base = new THREE.Mesh(new RoundedBoxGeometry(0.84, SEAT_Y - BASE_Y, 0.78, 4, 0.04), velvet);
  base.position.y = (BASE_Y + SEAT_Y) / 2;
  g.add(base);
  const railPts = roundedRectPoints(0.86, 0.8, 0.05, BASE_Y + 0.012);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts, true), 120, 0.014, 8, true), wood));
  // Fransen rundum
  const fr = roundedRectPoints(0.87, 0.81, 0.05, BASE_Y + 0.004);
  g.add(fringe(fr, fringeMat));
  // Ziernägel an der Oberkante des Sockels
  g.add(nailRow(roundedRectPoints(0.85, 0.79, 0.04, SEAT_Y - 0.02), 0.02, brass));

  // Sitzkissen mit Wölbung und Paspel
  const cushGeo = crown(new RoundedBoxGeometry(0.62, 0.12, 0.64, 5, 0.05), 0.022, 0.31, 0.32, 0.0);
  const cushion = new THREE.Mesh(cushGeo, velvet);
  cushion.position.set(0, SEAT_Y + 0.06, 0.06);
  g.add(cushion);
  const pip = roundedRectPoints(0.6, 0.62, 0.05, 0);
  for (const py of [SEAT_Y + 0.115, SEAT_Y + 0.008]) {
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pip, true), 120, 0.006, 6, true), darkVelvet);
    t.position.set(0, py, 0.06);
    g.add(t);
  }

  // Rückenlehne: geschwungene Schale mit Kamelbuckel
  const backShape = new THREE.Shape();
  backShape.moveTo(-0.42, 0);
  backShape.lineTo(-0.42, 0.66);
  backShape.bezierCurveTo(-0.42, 0.8, -0.3, 0.84, -0.2, 0.86);
  backShape.bezierCurveTo(-0.1, 0.88, -0.06, 0.95, 0, 0.95);
  backShape.bezierCurveTo(0.06, 0.95, 0.1, 0.88, 0.2, 0.86);
  backShape.bezierCurveTo(0.3, 0.84, 0.42, 0.8, 0.42, 0.66);
  backShape.lineTo(0.42, 0);
  backShape.closePath();
  const backGeo = new THREE.ExtrudeGeometry(backShape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 5, curveSegments: 24 });
  const back = new THREE.Group();
  back.position.set(0, SEAT_Y - 0.02, -0.39);
  back.rotation.x = -0.12;
  g.add(back);
  back.add(new THREE.Mesh(backGeo, velvet));
  // Paspel entlang der Kontur der Rückenlehne
  const outline = backShape.getSpacedPoints(160).map((v) => new THREE.Vector3(v.x * 1.04, v.y + (v.y > 0.01 ? 0.03 : 0), 0.15));
  const outlineCurve = new THREE.CatmullRomCurve3(outline.filter((v) => v.y > 0.02), false);
  back.add(new THREE.Mesh(new THREE.TubeGeometry(outlineCurve, 200, 0.007, 6, false), darkVelvet));
  // Knopfgeheftetes Innenpolster
  const tuft = tuftedPanel(0.6, 0.66, velvet, { cols: 4, rows: 5 });
  tuft.position.set(0, 0.47, 0.135);
  back.add(tuft);

  // Armlehnen: Seitenteil + Rolle mit Schneckenfront
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.3, 0.7, 4, 0.035), velvet);
    side.position.set(sx * 0.37, SEAT_Y + 0.13, 0.02);
    g.add(side);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.72, 28, 1), velvet);
    roll.rotation.x = Math.PI / 2;
    roll.position.set(sx * 0.395, SEAT_Y + 0.3, 0.02);
    g.add(roll);
    // Schneckenfront: Paspel-Ring, gedrechselte Holzrosette, Messingknopf
    const front = new THREE.Group();
    front.position.set(sx * 0.395, SEAT_Y + 0.3, 0.38);
    g.add(front);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.007, 8, 40), darkVelvet);
    front.add(ring);
    const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.012, 10, 32, Math.PI * 1.6), velvet);
    scroll.position.z = 0.002;
    scroll.rotation.z = sx * 0.6;
    front.add(scroll);
    const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.014, 24), wood);
    rosette.rotation.x = Math.PI / 2;
    rosette.position.z = 0.008;
    front.add(rosette);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), brass);
    knob.position.z = 0.016;
    front.add(knob);
    // Sichtholz-Konsole unter der Rolle
    const knuckle = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.24, 0.03, 3, 0.012), wood);
    knuckle.position.set(sx * 0.39, SEAT_Y + 0.11, 0.37);
    g.add(knuckle);
    // Ohren (Wangen): geschwungene Kontur, nach außen geneigt
    const ws = new THREE.Shape();
    ws.moveTo(0, 0);
    ws.lineTo(0.28, 0);
    ws.bezierCurveTo(0.36, 0.04, 0.34, 0.16, 0.3, 0.24);
    ws.bezierCurveTo(0.26, 0.34, 0.2, 0.44, 0.1, 0.5);
    ws.bezierCurveTo(0.05, 0.53, 0.0, 0.54, 0.0, 0.54);
    ws.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(ws, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 4, curveSegments: 20 });
    wingGeo.translate(0, 0, -0.03);
    wingGeo.rotateY(-Math.PI / 2); // Kontur-x → nach vorn (+z)
    const wing = new THREE.Mesh(wingGeo, velvet);
    const wg = new THREE.Group();
    wg.position.set(sx * 0.385, SEAT_Y + 0.35, -0.36);
    wg.rotation.y = sx * 0.14;
    wg.rotation.z = -sx * 0.06;
    wg.add(wing);
    g.add(wg);
  }
  return g;
}

export function balloonChair(wood, velvet, brass) {
  const g = new THREE.Group();
  const SEAT = 0.45;
  // Vorderbeine: gedrechselt mit Ringen
  const front = [[0, 0], [0.013, 0], [0.016, 0.012], [0.012, 0.03], [0.014, 0.12], [0.019, 0.2], [0.016, 0.24], [0.022, 0.26], [0.016, 0.28], [0.02, 0.33], [0.024, 0.37], [0.02, 0.39], [0.022, SEAT - 0.04], [0, SEAT - 0.04]];
  for (const sx of [-1, 1]) {
    const leg = turnedLeg(front, wood, 16);
    leg.position.set(sx * 0.19, 0, 0.17);
    g.add(leg);
  }
  // Hinterbeine gehen in die Rückenstreben über (ausgestellt, geschwungen)
  const r = 0.015;
  for (const sx of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.17, 0, -0.3),
      new THREE.Vector3(sx * 0.165, 0.2, -0.22),
      new THREE.Vector3(sx * 0.165, SEAT - 0.03, -0.18),
      new THREE.Vector3(sx * 0.15, SEAT + 0.08, -0.2),
      new THREE.Vector3(sx * 0.11, SEAT + 0.15, -0.22),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 40, r, 8, false), wood));
  }
  // Ballonrahmen: Taille unten, oben weit gerundet
  const bal = [];
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const t = i / N; // 0 links Taille → über oben → rechts Taille
    const a = Math.PI * (1.15 - 1.3 * t) ;
    const x = Math.cos(a) * 0.19;
    const y = SEAT + 0.36 + Math.sin(a) * 0.2;
    bal.push(new THREE.Vector3(x, y, -0.25 - Math.sin(a) * 0.03));
  }
  bal.unshift(new THREE.Vector3(-0.11, SEAT + 0.15, -0.22));
  bal.push(new THREE.Vector3(0.11, SEAT + 0.15, -0.22));
  const balCurve = new THREE.CatmullRomCurve3(bal);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(balCurve, 120, r, 8, false), wood));
  // Geschnitzte Mittelstrebe
  const mid = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.155, SEAT + 0.26, -0.23), new THREE.Vector3(-0.07, SEAT + 0.24, -0.22),
    new THREE.Vector3(0, SEAT + 0.27, -0.215), new THREE.Vector3(0.07, SEAT + 0.24, -0.22), new THREE.Vector3(0.155, SEAT + 0.26, -0.23),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(mid, 40, 0.011, 8, false), wood));
  const carve = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), wood);
  carve.scale.set(1.4, 1, 0.6);
  carve.position.set(0, SEAT + 0.27, -0.215);
  g.add(carve);
  // Sitz: vorne breiter, gerundet, gepolstert, mit Holzzarge und Ziernägeln
  const seatShape = new THREE.Shape();
  seatShape.moveTo(-0.17, -0.2);
  seatShape.lineTo(0.17, -0.2);
  seatShape.quadraticCurveTo(0.23, 0.0, 0.22, 0.14);
  seatShape.quadraticCurveTo(0.2, 0.22, 0.0, 0.225);
  seatShape.quadraticCurveTo(-0.2, 0.22, -0.22, 0.14);
  seatShape.quadraticCurveTo(-0.23, 0.0, -0.17, -0.2);
  const rail = new THREE.ExtrudeGeometry(seatShape, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 16 });
  rail.rotateX(Math.PI / 2);
  rail.translate(0, SEAT - 0.005, 0);
  g.add(new THREE.Mesh(rail, wood));
  const pad = new THREE.ExtrudeGeometry(seatShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.012, bevelSegments: 5, curveSegments: 16 });
  pad.rotateX(Math.PI / 2);
  pad.translate(0, SEAT + 0.032, 0);
  crown(pad, 0.018, 0.22, 0.22, SEAT + 0.02);
  g.add(new THREE.Mesh(pad, velvet));
  const edge = seatShape.getSpacedPoints(60).map((v) => new THREE.Vector3(v.x * 1.01, SEAT + 0.002, v.y * 1.01));
  g.add(nailRow(edge, 0.018, brass, 0.004));
  return g;
}
