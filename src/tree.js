// Geschmückter Weihnachtsbaum mit Kugeln, Perlengirlande, Lichterkette, Stern und Geschenken.
import * as THREE from 'three';
import * as T from './textures.js';
import { createFairyLights, fairyColor } from './effects.js';
import { mulberry32 } from './util.js';
import { sprigGeometry, sprigMaterial, orientSprig } from './foliage.js';

export function buildTree({ scene, pixelRatio, glowTex, position = new THREE.Vector3(-2.65, 0, -3.25) }) {
  const group = new THREE.Group();
  group.position.copy(position);
  scene.add(group);
  const rnd = mulberry32(2026);
  const updaters = [];

  const H0 = 0.32, H1 = 2.55, R0 = 1.0;
  const radiusAt = (h) => Math.max(0.03, R0 * Math.pow(1 - (h - H0) / (H1 - H0), 0.92));

  // Stamm + Baumdecke
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0x3a2416, roughness: 0.9 }));
  trunk.position.y = 0.25;
  group.add(trunk);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.85, 0.08, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0x5a0d14, roughness: 0.75, side: THREE.DoubleSide }));
  skirt.position.y = 0.04;
  group.add(skirt);
  const skirtTrim = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.012, 6, 64), new THREE.MeshStandardMaterial({ color: 0xc9a050, metalness: 1, roughness: 0.35 }));
  skirtTrim.rotation.x = Math.PI / 2;
  skirtTrim.position.y = 0.005;
  group.add(skirtTrim);

  // Dunkler Kern (schmal, damit die Lücken zwischen den Etagen Tiefe haben)
  const core = new THREE.Mesh(new THREE.ConeGeometry(R0 * 0.42, H1 - H0, 20, 1), new THREE.MeshStandardMaterial({ color: 0x061109, roughness: 1 }));
  core.position.y = H0 + (H1 - H0) / 2 - 0.05;
  group.add(core);

  // Äste in Etagen (Quirle): jeder Ast trägt einen Mitteltrieb und paarige Seitentriebe.
  // Zwischen den Etagen bleiben Lücken, in denen Kugeln, Schleifen und Lichter sichtbar hängen.
  const LEVELS = 13;
  const levelH = (l) => H0 + 0.06 + (l / (LEVELS - 1)) * (H1 - H0 - 0.22);
  const sprigs = [];
  const tips = []; // Astspitzen: Plätze für Schmuck und Lichter
  const branchMat = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 1 });
  const branchSegs = [];
  for (let l = 0; l < LEVELS; l++) {
    const hl = levelH(l);
    const R = radiusAt(hl) * 1.02;
    const nb = Math.max(4, Math.round(5 + 9 * R / R0));
    const off = rnd() * Math.PI * 2;
    for (let j = 0; j < nb; j++) {
      const a = off + (j / nb) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
      const len = R * (0.82 + rnd() * 0.22);
      const rise = 0.12 + rnd() * 0.1; // Ast steigt erst leicht an, Spitze hängt
      const pointAt = (t) => new THREE.Vector3(
        Math.cos(a) * (0.04 + t * len), hl + (rise * t - 0.32 * t * t) * len * 0.5 + (rnd() - 0.5) * 0.01, Math.sin(a) * (0.04 + t * len),
      );
      branchSegs.push([pointAt(0), pointAt(0.75)]);
      const steps = Math.max(2, Math.round(len / 0.1));
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const p0 = pointAt(t);
        const sc = 0.55 + 0.35 * (1 - t) + rnd() * 0.15;
        const droop = -0.15 - 0.35 * t;
        // Mitteltrieb nach außen
        sprigs.push({ p: pointAt(t - 0.5 / steps), dir: new THREE.Vector3(Math.cos(a), droop + (l === LEVELS - 1 ? 0.6 : 0), Math.sin(a)), sc: sc * (k === steps ? 1.05 : 0.8), outer: t });
        // Seitentriebe links und rechts
        if (k < steps || len > 0.2) {
          for (const sd of [-1, 1]) {
            const aa = a + sd * (0.9 + rnd() * 0.3);
            sprigs.push({ p: p0.clone(), dir: new THREE.Vector3(Math.cos(aa), droop - 0.1, Math.sin(aa)), sc: sc * 0.75, outer: t });
          }
        }
      }
      tips.push({ p: pointAt(1), a, h: hl, R });
    }
  }
  // Spitze: ein paar aufrechte Triebe
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    sprigs.push({ p: new THREE.Vector3(0, H1 - 0.12, 0), dir: new THREE.Vector3(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35), sc: 0.55, outer: 1 });
  }
  const tuftGeo = sprigGeometry(0.26, 0.15);
  const tufts = new THREE.InstancedMesh(tuftGeo, sprigMaterial(), sprigs.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const col = new THREE.Color();
  sprigs.forEach((sp, i) => {
    sp.dir.x += (rnd() - 0.5) * 0.25; sp.dir.z += (rnd() - 0.5) * 0.25;
    sp.dir.normalize();
    orientSprig(q, sp.dir, (rnd() - 0.5) * 0.6);
    s.set(sp.sc, sp.sc * (0.9 + rnd() * 0.25), sp.sc);
    m.compose(sp.p, q, s);
    tufts.setMatrixAt(i, m);
    // innen dunkler, an den Spitzen frischer; kühles Grün gegen das warme Licht
    col.setHSL(0.37 + rnd() * 0.05, 0.3 + rnd() * 0.15, 0.12 + sp.outer * 0.13 + rnd() * 0.06);
    tufts.setColorAt(i, col);
  });
  group.add(tufts);
  // sichtbare Astansätze in den Lücken
  const bGeo = new THREE.CylinderGeometry(0.006, 0.014, 1, 5, 1);
  bGeo.translate(0, 0.5, 0);
  const branches = new THREE.InstancedMesh(bGeo, branchMat, branchSegs.length);
  const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  branchSegs.forEach(([p0, p1], i) => {
    d.subVectors(p1, p0);
    const L = d.length();
    q.setFromUnitVectors(up, d.normalize());
    m.compose(p0, q, s.set(1, L, 1));
    branches.setMatrixAt(i, m);
  });
  group.add(branches);

  const surface = (h, a, k = 1) => new THREE.Vector3(Math.cos(a) * radiusAt(h) * k, h, Math.sin(a) * radiusAt(h) * k);

  // Schmuck hängt jeweils unter einer Astspitze, etwas innerhalb der Spitze
  const tipOrder = tips.map((t, i) => i).sort(() => rnd() - 0.5);
  let tipCursor = 0;
  const nextTip = (minH = 0, maxH = 99) => {
    for (let n = 0; n < tips.length; n++) {
      const t = tips[tipOrder[tipCursor++ % tips.length]];
      if (t.h >= minH && t.h <= maxH && !t.used) { t.used = true; return t; }
    }
    return tips[tipOrder[tipCursor++ % tips.length]];
  };
  const hangPos = (t, inset, drop) => new THREE.Vector3(Math.cos(t.a) * (t.R * inset), t.p.y - drop, Math.sin(t.a) * (t.R * inset));

  // Kugeln
  const ballCount = 80;
  const ballGeo = new THREE.SphereGeometry(1, 20, 14);
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.75, roughness: 0.22 });
  const balls = new THREE.InstancedMesh(ballGeo, ballMat, ballCount);
  const palette = [0x9a0f18, 0xc89a40, 0x7a0c12, 0xe0c27a, 0x1f4a32, 0xb8b0a0];
  const capGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.35, 8);
  const caps = new THREE.InstancedMesh(capGeo, new THREE.MeshStandardMaterial({ color: 0xc9a050, metalness: 1, roughness: 0.3 }), ballCount);
  const hookGeo = new THREE.CylinderGeometry(0.0012, 0.0012, 1, 3);
  hookGeo.translate(0, 0.5, 0);
  const hooks = new THREE.InstancedMesh(hookGeo, new THREE.MeshStandardMaterial({ color: 0xc9a050, metalness: 1, roughness: 0.4 }), ballCount);
  for (let i = 0; i < ballCount; i++) {
    const t = nextTip(H0, H1 - 0.25);
    const r = 0.032 + rnd() * 0.026 * (t.R / R0 + 0.5);
    const drop = 0.05 + r + rnd() * 0.03;
    const pos = hangPos(t, 0.82 + rnd() * 0.1, drop);
    m.compose(pos, q.identity(), s.set(r, r, r));
    balls.setMatrixAt(i, m);
    balls.setColorAt(i, col.set(palette[Math.floor(rnd() * palette.length)]));
    m.compose(pos.clone().add(new THREE.Vector3(0, r, 0)), q.identity(), s.set(r, r, r));
    caps.setMatrixAt(i, m);
    const hookLen = drop - r;
    m.compose(pos.clone().add(new THREE.Vector3(0, r * 1.1, 0)), q.identity(), s.set(1, hookLen, 1));
    hooks.setMatrixAt(i, m);
  }
  group.add(balls, caps, hooks);

  // Rote Samtschleifen
  const bowMat = new THREE.MeshStandardMaterial({ color: 0x8a0f16, roughness: 0.6 });
  const loopGeo = new THREE.TorusGeometry(0.04, 0.014, 6, 14);
  for (let i = 0; i < 14; i++) {
    const t = nextTip(H0 + 0.2, H1 - 0.4);
    const pos = hangPos(t, 0.92, 0.03);
    const bow = new THREE.Group();
    bow.position.copy(pos);
    bow.lookAt(pos.clone().multiplyScalar(2).setY(pos.y));
    for (const sx of [-1, 1]) {
      const l = new THREE.Mesh(loopGeo, bowMat);
      l.position.x = sx * 0.04;
      l.scale.set(1, 0.65, 0.6);
      bow.add(l);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.08, 0.006), bowMat);
      tail.position.set(sx * 0.02, -0.05, 0);
      tail.rotation.z = sx * 0.4;
      bow.add(tail);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), bowMat);
    bow.add(knot);
    group.add(bow);
  }

  // Goldene Perlengirlande (spiralförmig, durchhängend)
  const beadCount = 700;
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.009, 6, 4), new THREE.MeshStandardMaterial({ color: 0xe0c070, metalness: 1, roughness: 0.25 }), beadCount);
  const turns = 5.5;
  for (let i = 0; i < beadCount; i++) {
    const t = i / beadCount;
    const h = H0 + 0.08 + t * (H1 - H0 - 0.3);
    const a = t * turns * Math.PI * 2 + 0.8;
    const sag = Math.abs(Math.sin(t * turns * Math.PI * 2 * 2)) * 0.07;
    const pos = surface(h + 0.05 - sag, a, 0.94);
    m.makeTranslation(pos.x, pos.y, pos.z);
    beads.setMatrixAt(i, m);
  }
  group.add(beads);

  // Lichterkette: Lämpchen sitzen auf den Ästen nahe der Spitzen
  const bulbs = [];
  let bi = 0;
  for (const t of tips) {
    const per = t.R > 0.5 ? 4 : t.R > 0.25 ? 3 : 2;
    for (let k = 0; k < per; k++) {
      const pos = hangPos(t, 0.6 + 0.4 * (k + rnd() * 0.6) / per, -0.035).add(position);
      bulbs.push({ p: pos, color: fairyColor(bi++ + Math.floor(rnd() * 2)), size: 1.25 });
    }
  }
  const treeLights = createFairyLights(bulbs, { size: 1, pixelRatio });
  scene.add(treeLights);

  // Stern auf der Spitze
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.045 : 0.11;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  starShape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.012, bevelSegments: 2 });
  starGeo.center();
  const starMat = new THREE.MeshStandardMaterial({ color: 0xf0cf80, metalness: 1, roughness: 0.2, emissive: 0xffb84a, emissiveIntensity: 0.8 });
  const star = new THREE.Mesh(starGeo, starMat);
  star.position.y = H1 + 0.1;
  group.add(star);
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc070, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 }));
  starGlow.scale.set(0.7, 0.7, 1);
  starGlow.position.y = H1 + 0.1;
  group.add(starGlow);

  // Wärmeres Licht aus dem Baum heraus
  const treeLight = new THREE.PointLight(0xffa450, 2.4, 0, 2);
  treeLight.position.set(0.7, 1.3, 0.7);
  group.add(treeLight);

  updaters.push((dt, t) => {
    star.rotation.y = Math.sin(t * 0.4) * 0.5 + 0.6;
    starGlow.material.opacity = 0.55 + 0.15 * Math.sin(t * 1.3);
    starMat.emissiveIntensity = 0.7 + 0.25 * Math.sin(t * 1.3);
  });

  // Geschenke
  const kinds = ['red', 'green', 'cream', 'navy'];
  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xd4ae5a, metalness: 0.7, roughness: 0.35 });
  const ribbonRed = new THREE.MeshStandardMaterial({ color: 0x8a0f16, roughness: 0.5 });
  const gifts = [
    [0.55, 0.45, 0.28, 0.22, 0.3, 0.4, 'red'],
    [0.85, 0.05, 0.22, 0.32, 0.22, -0.3, 'cream'],
    [0.35, 0.82, 0.34, 0.18, 0.26, 0.2, 'green'],
    [0.95, 0.6, 0.18, 0.16, 0.18, 0.9, 'navy'],
    [0.55, 0.45, 0.16, 0.14, 0.16, 0.6, 'cream', 0.22],
    [1.1, -0.35, 0.26, 0.2, 0.3, 0.1, 'green'],
  ];
  for (const [x, z, w, h, d, ry, kind, y0 = 0] of gifts) {
    const g = new THREE.Group();
    g.position.set(x, y0, z);
    g.rotation.y = ry;
    const tex = T.toTexture(T.giftPaperCanvas(kind), { repeat: [w * 4, h * 4] });
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    boxMesh.position.y = h / 2;
    g.add(boxMesh);
    const rm = kind === 'cream' ? ribbonRed : ribbonMat;
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, h + 0.004, 0.025), rm);
    r1.position.y = h / 2;
    g.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.025, h + 0.004, d + 0.004), rm);
    r2.position.y = h / 2;
    g.add(r2);
    for (const sx of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 6, 14), rm);
      loop.position.set(sx * 0.03, h + 0.025, 0);
      loop.rotation.y = sx * 0.5;
      loop.scale.set(1, 0.8, 0.7);
      g.add(loop);
    }
    group.add(g);
  }

  return { group, updaters, light: treeLight, pixelRatioTargets: [treeLights.material] };
}
