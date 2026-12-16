// Briefumschlag mit Wachssiegel, aufklappbarer Lasche und Menükarte.
import * as THREE from 'three';
import * as T from './textures.js';
import { mulberry32 } from './util.js';

export const ENV = { w: 0.16, h: 0.23, flapDepth: 0.125, notch: 0.095 };
export const CARD = { w: 0.149, h: 0.2136 };

export function buildEnvelope({ guestName, monogram, menu }) {
  const { w: W, h: H, flapDepth: FD, notch: ND } = ENV;
  const root = new THREE.Group();
  root.name = 'envelope';

  const paperColor = 0xffffff;
  const addressTex = T.toTexture(T.envelopeAddressCanvas(guestName));
  const liningTex = T.toTexture(T.liningCanvas(), { repeat: [3, 4] });
  const pocketTex = T.toTexture(T.pocketCanvas(1 - (H - ND) / H));
  const flapPaper = T.toTexture(T.paperCanvas(256, 256, { color: '#e9d9b8', seed: 61, edge: 0.05 }));
  const cardTex = T.toTexture(T.menuCanvas(menu, guestName));
  const cardBack = T.toTexture(T.paperCanvas(256, 360, { color: '#efe3c8', seed: 71, edge: 0.15 }));

  const matPaper = (map, extra = {}) => new THREE.MeshStandardMaterial({ map, color: paperColor, roughness: 0.82, ...extra });

  // UV einer ShapeGeometry auf 0..1 bezogen auf den Umschlag umrechnen
  const remapUV = (geo, x0, y0, w, h) => {
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / w, (p.getY(i) - y0) / h);
    uv.needsUpdate = true;
  };

  // Rückseite (Adresse, zeigt nach -z) und Futter innen (zeigt nach +z)
  const address = new THREE.Mesh(new THREE.PlaneGeometry(W, H), matPaper(addressTex));
  address.rotation.y = Math.PI;
  address.position.z = -0.0006;
  root.add(address);
  const lining = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: liningTex, roughness: 0.7 }));
  root.add(lining);

  // Karte
  const card = new THREE.Group();
  card.name = 'card';
  const cardFront = new THREE.Mesh(new THREE.PlaneGeometry(CARD.w, CARD.h), new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.75 }));
  const cardRear = new THREE.Mesh(new THREE.PlaneGeometry(CARD.w, CARD.h), matPaper(cardBack));
  cardRear.rotation.y = Math.PI;
  cardRear.position.z = -0.0003;
  card.add(cardFront, cardRear);
  card.position.set(0, -0.004, 0.0012);
  root.add(card);

  // Tasche mit V-Ausschnitt oben
  const pocketShape = new THREE.Shape();
  pocketShape.moveTo(-W / 2, -H / 2);
  pocketShape.lineTo(W / 2, -H / 2);
  pocketShape.lineTo(W / 2, H / 2);
  pocketShape.quadraticCurveTo(W * 0.12, H / 2 - ND * 0.8, 0, H / 2 - ND);
  pocketShape.quadraticCurveTo(-W * 0.12, H / 2 - ND * 0.8, -W / 2, H / 2);
  pocketShape.closePath();
  const pocketGeo = new THREE.ShapeGeometry(pocketShape, 16);
  remapUV(pocketGeo, -W / 2, -H / 2, W, H);
  const pocket = new THREE.Mesh(pocketGeo, matPaper(pocketTex));
  pocket.position.z = 0.0024;
  root.add(pocket);

  // Lasche (Scharnier an der Oberkante)
  const hinge = new THREE.Group();
  hinge.position.set(0, H / 2, 0.0032);
  root.add(hinge);
  const flapShape = new THREE.Shape();
  flapShape.moveTo(-W / 2, 0);
  flapShape.lineTo(W / 2, 0);
  flapShape.lineTo(W * 0.09, -FD + 0.014);
  flapShape.quadraticCurveTo(0, -FD - 0.004, -W * 0.09, -FD + 0.014);
  flapShape.closePath();
  const flapGeo = new THREE.ShapeGeometry(flapShape, 12);
  remapUV(flapGeo, -W / 2, -FD, W, FD);
  const flapOuter = new THREE.Mesh(flapGeo, matPaper(flapPaper));
  flapOuter.position.z = 0.0004;
  hinge.add(flapOuter);
  const flapInnerGeo = flapGeo.clone();
  remapUV(flapInnerGeo, -W / 2, -FD, W / 2, FD / 2);
  const flapInner = new THREE.Mesh(flapInnerGeo, new THREE.MeshStandardMaterial({ map: liningTex, roughness: 0.7, side: THREE.BackSide }));
  hinge.add(flapInner);
  // feiner Schatten unter der Lasche auf der Tasche
  const flapShadow = new THREE.Mesh(flapGeo, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }));
  flapShadow.position.set(0.0015, H / 2 - 0.003, 0.0026);
  flapShadow.scale.set(1.01, 1.03, 1);
  root.add(flapShadow);

  // Wachssiegel: zwei Hälften (oben bleibt an der Lasche, unten an der Tasche)
  const sealR = 0.022, sealH = 0.0045;
  const sealBump = T.toTexture(T.sealBumpCanvas(monogram), { srgb: false, aniso: false });
  const sealMat = new THREE.MeshPhysicalMaterial({
    color: 0x7c0a12, roughness: 0.42, metalness: 0.0, clearcoat: 0.55, clearcoatRoughness: 0.35,
    bumpMap: sealBump, bumpScale: 3.0, sheen: 0.3, sheenColor: new THREE.Color(0xff6060),
  });
  const makeHalf = (thetaStart) => {
    const g = new THREE.CylinderGeometry(sealR, sealR, sealH, 40, 1, false, thetaStart, Math.PI);
    const p = g.attributes.position;
    const rnd = mulberry32(12);
    const wobble = Array.from({ length: 41 }, () => rnd());
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const r = Math.hypot(x, z);
      if (r < 1e-5) continue;
      const a = Math.atan2(x, z);
      const k = Math.floor(((a / (Math.PI * 2)) + 1) * 40) % 40;
      const edge = r / sealR;
      const s = 1 + (wobble[k] - 0.5) * 0.12 * edge + Math.sin(a * 5) * 0.04 * edge;
      p.setX(i, x * s);
      p.setZ(i, z * s);
      if (y > 0) p.setY(i, y + (1 - edge * edge) * 0.0012);
    }
    g.computeVertexNormals();
    // Achse nach +z drehen
    g.rotateX(Math.PI / 2);
    // Halbiert sind die Schnittflächen offen – Deckel durch flache Box andeuten
    return g;
  };
  const sealTopGeo = makeHalf(Math.PI / 2);
  const sealBotGeo = makeHalf(-Math.PI / 2);
  const sealY = -FD + 0.03;
  const sealTop = new THREE.Mesh(sealTopGeo, sealMat);
  sealTop.position.set(0, sealY, 0.0025);
  hinge.add(sealTop);
  const sealBot = new THREE.Mesh(sealBotGeo, sealMat);
  // In Umschlag-Koordinaten (Lasche geschlossen = gleiche Position)
  sealBot.position.set(0, H / 2 + sealY, 0.0032 + 0.0025);
  root.add(sealBot);
  // Wachs-Auslauf unter dem Siegel (flacher Rand)
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(sealR * 1.18, 32), new THREE.MeshPhysicalMaterial({ color: 0x6a0810, roughness: 0.5, clearcoat: 0.4 }));
  puddle.position.set(0, sealY, 0.0008);
  {
    const p = puddle.geometry.attributes.position;
    const rnd = mulberry32(4);
    for (let i = 1; i < p.count; i++) {
      const s = 1 + (rnd() - 0.5) * 0.18;
      p.setX(i, p.getX(i) * s); p.setY(i, p.getY(i) * s);
    }
  }
  hinge.add(puddle);

  // Wachssplitter
  const crumbCount = 26;
  const crumbs = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.0028), sealMat, crumbCount);
  crumbs.frustumCulled = false;
  crumbs.visible = false;
  const crumbState = [];

  return {
    root, card, hinge, sealTop, sealBot, crumbs, flapShadow, cardTex,
    setFlap(k) {
      hinge.rotation.x = -k * (Math.PI + 0.14);
      // nach dem Aufklappen hinter die Karte rücken, damit sie davor herausgleitet
      hinge.position.z = k > 0.5 ? 0.0005 : 0.0032;
      flapShadow.material.opacity = 0.18 * (1 - Math.min(1, k * 3));
    },
    // Siegel brechen: Splitter in Weltkoordinaten starten
    breakSeal(scene) {
      const world = new THREE.Vector3();
      sealBot.getWorldPosition(world);
      const q = new THREE.Quaternion();
      root.getWorldQuaternion(q);
      const rnd = mulberry32(Date.now() & 0xffff);
      crumbState.length = 0;
      for (let i = 0; i < crumbCount; i++) {
        const dir = new THREE.Vector3((rnd() - 0.5) * 1.6, (rnd() - 0.3) * 1.2, 0.4 + rnd() * 0.8).applyQuaternion(q);
        crumbState.push({
          p: world.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.02, 0, 0).applyQuaternion(q)),
          v: dir.multiplyScalar(0.12 + rnd() * 0.22),
          r: new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6),
          w: new THREE.Vector3(rnd() * 10, rnd() * 10, rnd() * 10),
          s: 0.6 + rnd() * 1.1,
          life: 1.4 + rnd() * 0.6,
        });
      }
      scene.add(crumbs);
      crumbs.visible = true;
      // Untere Hälfte springt leicht, obere hebt sich mit der Lasche
      sealBot.rotation.z = 0.04;
      sealBot.position.y -= 0.0015;
      sealTop.rotation.z = -0.05;
    },
    update(dt) {
      if (!crumbs.visible) return;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      let alive = 0;
      crumbState.forEach((c, i) => {
        c.life -= dt;
        c.v.y -= 1.6 * dt;
        c.p.addScaledVector(c.v, dt);
        c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
        const k = Math.max(0, Math.min(1, c.life / 0.4));
        if (c.life > 0) alive++;
        q.setFromEuler(c.r);
        s.setScalar(c.s * k);
        m.compose(c.p, q, s);
        crumbs.setMatrixAt(i, m);
      });
      crumbs.instanceMatrix.needsUpdate = true;
      if (!alive) crumbs.visible = false;
    },
  };
}
