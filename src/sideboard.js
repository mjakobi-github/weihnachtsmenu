// Viktorianische Anrichte unter dem Gemälde an der Westwand: Mahagoni mit Marmorplatte,
// darauf Punschschale mit Silberkelle, Etagere mit Plätzchen, angeschnittener Stollen und zwei Leuchter.
// Lokale Koordinaten: Rückwand bei z = −0.25, Front zeigt nach +z, Boden bei y = 0.
import * as THREE from 'three';
import * as T from './textures.js';
import { mulberry32, fbm } from './util.js';
import { silverMaterial } from './tableware.js';

const V2 = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));

export const SIDEBOARD = { w: 1.74, d: 0.5, h: 0.895 };

// ---------------------------------------------------------------- Texturen
// Anschnitt des Stollens: Krume mit Rosinen, Zitronat und Marzipankern, Kruste mit Zuckerschicht.
// Die Fläche ist ein Halboval: u −1…1 quer, v 0 (Boden) … 1 (Scheitel).
function stollenCrumbCanvas() {
  const W = 256, H = 128;
  const c = T.canvas(W, H), ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = fbm(x / 6, y / 6, { octaves: 3, seed: 21 }) * 0.6 + fbm(x / 1.6, y / 1.6, { octaves: 2, seed: 4 }) * 0.4;
    const k = 0.82 + n * 0.3;
    const i = (y * W + x) * 4;
    img.data[i] = 232 * k; img.data[i + 1] = 196 * k; img.data[i + 2] = 132 * k; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const rnd = mulberry32(31);
  const inside = (x, y) => ((x - W / 2) / (W / 2 - 10)) ** 2 + ((y - H) / (H - 10)) ** 2 < 1;
  // Rosinen, Zitronat und Orangeat
  for (let i = 0; i < 140; i++) {
    const x = rnd() * W, y = rnd() * H;
    if (!inside(x, y)) continue;
    const kind = rnd();
    ctx.fillStyle = kind < 0.62 ? `rgb(${60 + rnd() * 30},${24 + rnd() * 14},${30 + rnd() * 20})` : kind < 0.82 ? '#c9701c' : '#8a9a2a';
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + rnd() * 3.5, 1.5 + rnd() * 2.5, rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Marzipanstrang in der Mitte
  ctx.fillStyle = '#f0dc9a';
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.58, W * 0.11, H * 0.17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(160,120,60,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  // Kruste und Puderzucker am Rand des Halbovals (Canvas-y wächst nach unten: Boden liegt unten)
  ctx.save();
  ctx.translate(W / 2, H);
  ctx.scale(W / 2, H);
  ctx.lineWidth = 0.09;
  ctx.strokeStyle = '#7a4a1e';
  ctx.beginPath(); ctx.arc(0, 0, 0.98, Math.PI, 2 * Math.PI); ctx.stroke();
  ctx.lineWidth = 0.06;
  ctx.strokeStyle = '#f4efe6';
  ctx.beginPath(); ctx.arc(0, 0, 1.0, Math.PI, 2 * Math.PI); ctx.stroke();
  ctx.restore();
  // Boden: dunklere Backkante
  ctx.fillStyle = 'rgba(110,62,24,0.9)';
  ctx.fillRect(0, H - 4, W, 4);
  return c;
}

// Orangenscheibe in Aufsicht
function orangeSliceCanvas() {
  const S = 128;
  const c = T.canvas(S, S), ctx = c.getContext('2d');
  ctx.translate(S / 2, S / 2);
  ctx.fillStyle = '#d8781c'; ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f3d9a0'; ctx.beginPath(); ctx.arc(0, 0, 55, 0, Math.PI * 2); ctx.fill();
  for (let k = 0; k < 10; k++) {
    const a0 = (k / 10) * Math.PI * 2 + 0.04, a1 = ((k + 1) / 10) * Math.PI * 2 - 0.04;
    ctx.fillStyle = k % 2 ? '#eb8a26' : '#f09a32';
    ctx.beginPath(); ctx.moveTo(Math.cos((a0 + a1) / 2) * 6, Math.sin((a0 + a1) / 2) * 6);
    ctx.arc(0, 0, 50, a0, a1); ctx.closePath(); ctx.fill();
  }
  return c;
}

// Kristall: Innen- und Außenseite getrennt, an streifenden Kanten dichter und heller
function crystal() {
  const base = { color: 0x1a1a1e, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.6 };
  const fresnel = (mat, edge, tint) => {
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
        float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
        gl_FragColor.a = clamp(gl_FragColor.a + fres * ${edge.toFixed(2)}, 0.0, 0.95);
        gl_FragColor.rgb += fres * vec3(${tint});`);
    };
    mat.customProgramCacheKey = () => 'glass' + edge;
    return mat;
  };
  return {
    back: fresnel(new THREE.MeshStandardMaterial({ ...base, opacity: 0.2, side: THREE.BackSide }), 0.35, '0.05, 0.045, 0.04'),
    front: fresnel(new THREE.MeshStandardMaterial({ ...base, opacity: 0.3, side: THREE.FrontSide }), 0.6, '0.16, 0.14, 0.12'),
  };
}

// Glasgefäß aus Profil: Rückseite, Inhalt, Vorderseite in fester Reihenfolge
function glassVessel(geo, glass) {
  const g = new THREE.Group();
  for (const [mat, order] of [[glass.back, 4], [glass.front, 6]]) {
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = order;
    m.userData.noContact = true;
    g.add(m);
  }
  return g;
}

// ---------------------------------------------------------------- Anrichte
export function buildSideboard({ woodMat, woodDarkMat, marbleMat, brassMat, goldMat, candleMat, woodUV, candlestick, greenery }) {
  const group = new THREE.Group();
  const { w: W, d: D } = SIDEBOARD;
  const box = (w, h, d, mat, x, y, z, parent = group) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const wood = (w, h, d, x, y, z, mat = woodMat) => woodUV(box(w, h, d, mat, x, y, z), 0.3, 0.9);

  // Korpus auf zurückgesetztem Sockel
  wood(W - 0.1, 0.07, D - 0.08, 0, 0.035, -0.02, woodDarkMat);
  wood(W - 0.04, 0.03, D - 0.02, 0, 0.085, 0);
  wood(W - 0.08, 0.72, D - 0.06, 0, 0.46, -0.01);
  wood(W - 0.03, 0.03, D - 0.02, 0, 0.835, 0); // Gesims unter der Platte
  // Marmorplatte
  const TOP_Y = SIDEBOARD.h;
  const top = box(W, 0.035, D, marbleMat, 0, TOP_Y - 0.0175, 0);
  top.userData.noContact = true;
  // Ecklisenen
  for (const sx of [-1, 1]) wood(0.06, 0.72, 0.03, sx * (W / 2 - 0.07), 0.46, D / 2 - 0.035, woodDarkMat);
  // drei Schubladen oben, darunter zwei Türen mit Füllung
  const FZ = D / 2 - 0.03;
  const pullGeo = new THREE.TorusGeometry(0.018, 0.0035, 6, 18, Math.PI);
  const pull = (x, y) => {
    const p = new THREE.Mesh(pullGeo, brassMat);
    p.rotation.z = Math.PI;
    p.position.set(x, y + 0.004, FZ + 0.022);
    group.add(p);
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 12), brassMat);
      r.rotation.x = Math.PI / 2;
      r.position.set(x + s * 0.018, y + 0.004, FZ + 0.014);
      group.add(r);
    }
  };
  const inner = W - 0.2;
  for (let k = 0; k < 3; k++) {
    const x = -inner / 2 + inner * (k + 0.5) / 3;
    wood(inner / 3 - 0.02, 0.12, 0.02, x, 0.745, FZ);
    pull(x, 0.745);
  }
  wood(inner, 0.015, 0.02, 0, 0.675, FZ, woodDarkMat);
  for (const sx of [-1, 1]) {
    const x = sx * inner / 4;
    wood(inner / 2 - 0.02, 0.52, 0.02, x, 0.4, FZ);
    wood(inner / 2 - 0.13, 0.38, 0.012, x, 0.4, FZ + 0.014, woodDarkMat); // Füllungsrahmen
    wood(inner / 2 - 0.16, 0.35, 0.014, x, 0.4, FZ + 0.018); // erhabene Füllung
    // Schlüsselschild an der Mittelkante
    const esc = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 16), brassMat);
    esc.rotation.x = Math.PI / 2;
    esc.scale.set(0.8, 1, 1.4);
    esc.position.set(sx * 0.03, 0.47, FZ + 0.012);
    group.add(esc);
  }

  // ---------------------------------------------------------------- Auf der Platte
  const glass = crystal();
  const porcelain = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.25 });
  const silver = silverMaterial();

  // Punschschale aus Kristall auf Fuß, mit Orangenscheiben, Zimtstangen und Silberkelle
  const punch = new THREE.Group();
  punch.position.set(0, TOP_Y, 0.01);
  group.add(punch);
  const bowlGeo = new THREE.LatheGeometry(V2([
    [0, 0.001], [0.075, 0.001], [0.078, 0.006], [0.055, 0.013], [0.026, 0.022], [0.021, 0.05], [0.03, 0.062],
    [0.09, 0.076], [0.145, 0.106], [0.172, 0.15], [0.18, 0.19], [0.184, 0.192],
  ]), 48);
  punch.add(glassVessel(bowlGeo, glass));
  const LIQ_Y = 0.15;
  const punchMat = new THREE.MeshStandardMaterial({ color: 0x6a140c, roughness: 0.05, transparent: true, opacity: 0.92, depthWrite: false });
  const liquid = new THREE.Mesh(new THREE.LatheGeometry(V2([[0, 0.078], [0.085, 0.081], [0.14, 0.108], [0.164, LIQ_Y], [0, LIQ_Y]]), 40), punchMat);
  liquid.renderOrder = 5;
  punch.add(liquid);
  const sliceMat = new THREE.MeshStandardMaterial({ map: T.toTexture(orangeSliceCanvas()), roughness: 0.4 });
  const rnd = mulberry32(12);
  for (const [x, z] of [[-0.07, 0.05], [0.04, -0.08], [-0.02, -0.03]]) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.004, 24), [sliceMat, sliceMat, sliceMat]);
    s.position.set(x, LIQ_Y + 0.0005, z);
    s.rotation.set((rnd() - 0.5) * 0.15, rnd() * 3, (rnd() - 0.5) * 0.15);
    s.renderOrder = 5;
    punch.add(s);
  }
  const cinnamonMat = new THREE.MeshStandardMaterial({ color: 0x6a3a1c, roughness: 0.85 });
  for (const [x, z, a] of [[0.06, 0.06, 0.6], [-0.08, -0.05, 2.1]]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.075, 8), cinnamonMat);
    c.rotation.set(Math.PI / 2, 0, a);
    c.position.set(x, LIQ_Y + 0.002, z);
    c.renderOrder = 5;
    punch.add(c);
  }
  // Kelle: Schöpfteil halb eingetaucht, Stiel über den Rand nach vorn rechts
  const ladle = new THREE.Group();
  ladle.position.set(0.05, 0, 0.04);
  ladle.rotation.y = -0.6;
  const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.034, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), silver);
  scoop.position.y = LIQ_Y + 0.012;
  ladle.add(scoop);
  const handle = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.03, LIQ_Y + 0.012, 0), new THREE.Vector3(0.09, LIQ_Y + 0.07, 0),
    new THREE.Vector3(0.15, LIQ_Y + 0.085, 0), new THREE.Vector3(0.2, LIQ_Y + 0.095, 0),
  ]);
  ladle.add(new THREE.Mesh(new THREE.TubeGeometry(handle, 24, 0.0042, 6), silver));
  punch.add(ladle);
  // zwei Punschgläser mit Henkel vor der Schale, eines gefüllt
  const cupGeo = new THREE.LatheGeometry(V2([[0, 0.001], [0.024, 0.001], [0.027, 0.004], [0.026, 0.02], [0.029, 0.062], [0.03, 0.064]]), 28);
  const cupFill = new THREE.LatheGeometry(V2([[0, 0.006], [0.024, 0.006], [0.025, 0.02], [0.027, 0.046], [0, 0.046]]), 24);
  for (const [x, z, filled] of [[0.25, 0.13, true], [-0.24, 0.14, false]]) {
    const cup = new THREE.Group();
    cup.position.set(x, TOP_Y, z);
    cup.rotation.y = x > 0 ? 0.4 : 2.6;
    cup.add(glassVessel(cupGeo, glass));
    if (filled) {
      const f = new THREE.Mesh(cupFill, punchMat);
      f.renderOrder = 5;
      cup.add(f);
    }
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0035, 6, 16, Math.PI), glass.front);
    h.rotation.z = -Math.PI / 2;
    h.position.set(0.03, 0.035, 0);
    h.renderOrder = 6;
    cup.add(h);
    group.add(cup);
  }

  // Etagere: zwei Porzellanteller mit Goldrand an einer Messingstange, darauf Plätzchen
  const stand = new THREE.Group();
  stand.position.set(-0.5, TOP_Y, 0.02);
  group.add(stand);
  const plateGeo = (r) => new THREE.LatheGeometry(V2([
    [0, 0.001], [r * 0.55, 0.001], [r * 0.58, 0], [r * 0.6, 0.004], [r * 0.85, 0.012], [r, 0.02], [r * 0.97, 0.022], [r * 0.82, 0.015], [r * 0.6, 0.009], [0, 0.009],
  ]), 48);
  const tiers = [{ y: 0.03, r: 0.145 }, { y: 0.2, r: 0.1 }];
  for (const t of tiers) {
    const p = new THREE.Mesh(plateGeo(t.r), porcelain);
    p.position.y = t.y;
    stand.add(p);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(t.r * 0.985, 0.0022, 4, 48), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = t.y + 0.02;
    stand.add(rim);
  }
  const foot = new THREE.Mesh(new THREE.LatheGeometry(V2([[0, 0], [0.05, 0], [0.052, 0.006], [0.03, 0.014], [0.012, 0.03], [0, 0.03]]), 24), porcelain);
  stand.add(foot);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.31, 10), brassMat);
  rod.position.y = 0.19;
  stand.add(rod);
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 8, 24), brassMat);
  loop.position.y = 0.365;
  stand.add(loop);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 8), brassMat);
  knob.position.y = 0.34;
  stand.add(knob);
  // Plätzchen: Zimtsterne, runde Butterplätzchen (halb in Schokolade), Vanillekipferl
  const star = new THREE.Shape();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + Math.PI / 2, r = k % 2 ? 0.009 : 0.021;
    k ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const starGeo = new THREE.ExtrudeGeometry(star, { depth: 0.007, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 1 });
  starGeo.rotateX(-Math.PI / 2);
  const roundGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.007, 20);
  roundGeo.translate(0, 0.0035, 0);
  const crescentGeo = new THREE.TorusGeometry(0.014, 0.0055, 8, 16, Math.PI * 1.1);
  crescentGeo.rotateX(-Math.PI / 2);
  crescentGeo.translate(0, 0.005, 0);
  const cookieMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const kinds = [
    { geo: starGeo, colors: [0xf2ece0, 0xeee6d6] }, // Zimtsterne mit Eiweißglasur
    { geo: roundGeo, colors: [0xc98a4a, 0x4a2414, 0xd09650] }, // Butterplätzchen, eines mit Schokolade
    { geo: crescentGeo, colors: [0xf4ead6] }, // Vanillekipferl im Puderzucker
  ];
  const cr = mulberry32(44);
  const spots = [];
  // auf jedem Teller in Ringen verteilt, leicht übereinander geschichtet
  for (const [ti, rings] of [[0, [[0.04, 5], [0.095, 10]]], [1, [[0.03, 4], [0.065, 7]]]]) {
    for (const [r, n] of rings) {
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + cr() * 0.3;
        spots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: tiers[ti].y + 0.009 + (r < 0.05 ? 0.006 : 0), tilt: r < 0.05 ? 0.05 : 0.18 });
      }
    }
  }
  const per = kinds.map(() => []);
  spots.forEach((s, i) => per[i % 3].push(s));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
  const col = new THREE.Color();
  kinds.forEach((k, ki) => {
    const mesh = new THREE.InstancedMesh(k.geo, cookieMat, per[ki].length);
    per[ki].forEach((s, i) => {
      // zur Tellermitte hin geneigt, als lägen sie am Rand aufeinander
      const a = Math.atan2(s.z, s.x);
      e.set(Math.sin(a) * s.tilt, cr() * Math.PI * 2, -Math.cos(a) * s.tilt);
      q.setFromEuler(e);
      m4.compose(pv.set(s.x, s.y, s.z), q, one);
      mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, col.setHex(k.colors[i % k.colors.length]));
    });
    stand.add(mesh);
  });

  // Stollen auf dem Brett, vorn angeschnitten, zwei Scheiben davor
  const stollen = new THREE.Group();
  stollen.position.set(0.5, TOP_Y, 0.0);
  stollen.rotation.y = 0.12;
  group.add(stollen);
  const board = wood(0.38, 0.016, 0.2, 0, 0.008, 0);
  stollen.add(board);
  const sugarMat = new THREE.MeshStandardMaterial({
    color: 0xf3eee4, roughness: 1,
    bumpMap: T.toTexture(T.noiseCanvas(128, { freq: 18, seed: 9 }), { srgb: false }), bumpScale: 1.2,
  });
  const LOAF = { rx: 0.16, ry: 0.055, rz: 0.07, cut: 0.1 };
  const loafGeo = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  {
    const p = loafGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) * LOAF.rx, y = p.getY(i) * LOAF.ry, z = p.getZ(i) * LOAF.rz;
      // typischer Wulst längs über dem Rücken, leicht außermittig
      y += 0.018 * Math.exp(-(((z + 0.012) / 0.022) ** 2)) * Math.sqrt(Math.max(0, y / LOAF.ry));
      x = Math.min(x, LOAF.cut);
      p.setXYZ(i, x, y, z);
    }
    loafGeo.computeVertexNormals();
  }
  const loaf = new THREE.Mesh(loafGeo, sugarMat);
  loaf.position.set(-0.05, 0.016, 0);
  stollen.add(loaf);
  // Schnittfläche: Halboval der Breite und Höhe des Laibs an der Schnittstelle
  const crumbTex = T.toTexture(stollenCrumbCanvas());
  crumbTex.repeat.set(0.5, 1); crumbTex.offset.set(0.5, 0);
  const crumbMat = new THREE.MeshStandardMaterial({ map: crumbTex, roughness: 0.95 });
  const k = Math.sqrt(1 - (LOAF.cut / LOAF.rx) ** 2);
  const halfOval = new THREE.Shape();
  halfOval.moveTo(-1, 0);
  for (let i = 0; i <= 24; i++) { const a = Math.PI - (i / 24) * Math.PI; halfOval.lineTo(Math.cos(a), Math.sin(a)); }
  halfOval.closePath();
  const face = new THREE.Mesh(new THREE.ShapeGeometry(halfOval, 24), crumbMat);
  face.rotation.y = Math.PI / 2;
  face.scale.set(LOAF.rz * k, LOAF.ry * k + 0.012, 1);
  face.position.set(-0.05 + LOAF.cut + 0.0008, 0.016, 0);
  stollen.add(face);
  const sliceGeo = new THREE.ExtrudeGeometry(halfOval, { depth: 0.24, bevelEnabled: false, curveSegments: 24 });
  for (const [x, z, ry, rz] of [[0.125, 0.07, 0.3, 0.0], [0.155, 0.1, 0.55, 0.0]]) {
    const s = new THREE.Mesh(sliceGeo, [crumbMat, sugarMat]);
    // auf die Seite gelegt: Schnittfläche nach oben
    s.scale.set(LOAF.rz * k * 0.95, LOAF.ry * k + 0.01, 0.05);
    s.rotation.set(-Math.PI / 2, 0, ry);
    s.position.set(x - 0.05, 0.017 + (x > 0.14 ? 0.012 : 0), z - 0.06 + rz);
    stollen.add(s);
  }
  // Messer neben dem Brett
  const knife = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.002, 0.022), silver);
  blade.position.x = 0.08;
  knife.add(blade);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.018), new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.5 }));
  grip.position.x = -0.05;
  knife.add(grip);
  knife.position.set(0.02, 0.022, 0.12);
  knife.rotation.y = -0.15;
  stollen.add(knife);

  // Leuchter an beiden Enden
  const candles = [];
  for (const sx of [-1, 1]) {
    const c = candlestick(brassMat, candleMat, 0.3, 0.18, sx + 7);
    c.group.position.set(sx * (W / 2 - 0.1), TOP_Y, -0.08);
    group.add(c.group);
    candles.push(c);
  }
  // Tannenzweige längs der Rückkante
  const pts = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    pts.push(new THREE.Vector3(-W / 2 + 0.2 + t * (W - 0.4), TOP_Y + 0.02 + Math.sin(t * 9) * 0.006, -0.18 + Math.sin(t * 5.3) * 0.015));
  }
  group.add(greenery(pts, { count: 300, radius: 0.05, seed: 17, scale: 0.6 }));

  return { group, candles };
}
