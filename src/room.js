// Der viktorianische Salon: Wände, Boden, Kamin, Fenster, Tür, Flur, Tisch, Sessel, Anrichte und Pianino.
import * as THREE from 'three';
import * as T from './textures.js';
import { addRoomAO } from './lighting.js';
import {
  createFire, createSmoke, createEmbers, createCandleFlame, createFairyLights, warmColor, garlandCurve, createSnow, createDust,
} from './effects.js';
import { mulberry32 } from './util.js';
import { sprigGeometry, sprigMaterial, orientSprig, snowyFir } from './foliage.js';
import { cutlerySet, silverMaterial } from './tableware.js';
import { stocking } from './stocking.js';
import { wingChair, balloonChair, velvetMaterial } from './furniture.js';
import { buildSideTableDecor } from './sidetable.js';
import { buildSideboard, SIDEBOARD } from './sideboard.js';
import { buildPiano } from './piano.js';
import { doorWreath, mistletoe } from './doordecor.js';
import { nightBackdrop, moonLight, moonHit } from './outside.js';
import { snowman } from './snowman.js';

export const ROOM = { w: 8, d: 10, h: 3.2 };
export const DOOR = { x: 0, z: 5, w: 1.1, h: 2.3, transomTop: 2.72 };
export const TABLE = { x: 0, z: 0.9, r: 0.78, h: 0.76 };
export const FIREPLACE = { z: -5 };
// Pianino mit dem Rücken an der Südwand rechts neben der Tür (Mitte der Gehäusebreite), Anrichte an der Westwand
export const PIANO_AT = { x: 2.2, z: 4.94 };
// Ohrensessel rechts vom Kamin, zum Raum gedreht (yaw: Drehung um y, Sitzfläche zeigt nach (sin, cos))
export const ARMCHAIR = { x: 1.85, z: -3.3, yaw: -0.85 };
// Beistelltisch vorn links neben dem Sessel (vom Sitzenden aus), vom Sitzplatz aus im Blick;
// gedreht, damit die Bücher zum Sessel liegen und die Lampe dahinter steht
export const SIDE_TABLE = { x: 1.24, z: -2.1, yaw: 2.18 };
export const SIDEBOARD_AT = { z: 2.6 };


export function buildRoom(ctx) {
  const { scene, pixelRatio, guestName = '', lowDetail = false } = ctx;
  const updaters = [];
  const glowTex = T.toTexture(T.glowCanvas(), { srgb: false });

  // --------------------------------------------------------------- Materialien
  // Farbtexturen plus passende Relief- (bumpMap) und Glanzkarten (roughnessMap)
  const lin = { srgb: false };
  const wallCanvas = T.wallpaperTexture();
  const wallRep = [1 / 0.42, 1 / 0.42];
  const wallMat = new THREE.MeshStandardMaterial({
    map: T.toTexture(wallCanvas, { repeat: wallRep }), side: THREE.DoubleSide,
    // Damast-Muster leicht erhaben und seidig glänzend, Grund matt
    bumpMap: T.toTexture(T.grayFrom(wallCanvas, { blur: 1 }), { ...lin, repeat: wallRep }), bumpScale: 0.9,
    roughness: 1, roughnessMap: T.toTexture(T.grayFrom(wallCanvas, { invert: true, lo: 0.5, hi: 0.92 }), { ...lin, repeat: wallRep }),
  });
  const mahoganyCanvas = T.mahoganyTexture();
  const woodTex = T.toTexture(mahoganyCanvas, { repeat: [1, 1] });
  const woodBump = T.toTexture(T.grayFrom(mahoganyCanvas, { gamma: 0.8 }), { ...lin, repeat: [1, 1] });
  const woodRough = T.toTexture(T.grayFrom(mahoganyCanvas, { invert: true, lo: 0.3, hi: 0.6 }), { ...lin, repeat: [1, 1] });
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodBump, bumpScale: 0.35, roughness: 1, roughnessMap: woodRough, metalness: 0.0 });
  const woodDarkMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x7a5a50, bumpMap: woodBump, bumpScale: 0.35, roughness: 1.15, roughnessMap: woodRough });
  const floorCanvas = T.woodFloorTexture();
  const floorRep = [ROOM.w / 2, ROOM.d / 2];
  const floorMat = new THREE.MeshStandardMaterial({
    map: T.toTexture(floorCanvas, { repeat: floorRep }),
    // Fugen vertieft, Maserung fühlbar; gewachst mit stumpferen Stellen
    bumpMap: T.toTexture(T.grayFrom(floorCanvas, { gamma: 0.6 }), { ...lin, repeat: floorRep }), bumpScale: 0.7,
    roughness: 1, roughnessMap: T.toTexture(T.grayFrom(floorCanvas, { invert: true, lo: 0.28, hi: 0.75, blur: 2 }), { ...lin, repeat: floorRep }),
  });
  const marbleCanvas = T.marbleTexture();
  const marbleTex = T.toTexture(marbleCanvas, { repeat: [1, 1] });
  const marbleMat = new THREE.MeshStandardMaterial({
    map: marbleTex, metalness: 0.05,
    // poliert, Adern minimal stumpfer, leichte Wischspuren
    roughness: 1, roughnessMap: T.toTexture(T.noiseCanvas(256, { freq: 5, seed: 8, lo: 0.06, hi: 0.32 }), lin),
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a050, metalness: 1.0, roughness: 0.28 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4ae5a, metalness: 1.0, roughness: 0.32 });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.95, bumpMap: T.toTexture(T.noiseCanvas(256, { freq: 10, seed: 4 }), { srgb: false, repeat: [4, 5] }), bumpScale: 0.6 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x151210, roughness: 0.6, metalness: 0.6 });
  const velvetMat = velvetMaterial(0x5a0e14);
  const candleMat = new THREE.MeshStandardMaterial({ color: 0xf2e6cc, roughness: 0.6, emissive: 0x3a2008, emissiveIntensity: 0.4 });

  const box = (w, h, d, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  // Holz-UVs in Metern: Maserung (Textur-v) läuft entlang der längeren Kante jeder Fläche
  const woodUV = (m, across = 0.45, along = 1.4) => {
    const g = m.geometry, p = g.attributes.position, uv = g.attributes.uv;
    for (let f = 0; f < 6; f++) {
      const axis = [0, 0, 1, 1, 2, 2][f]; // Flächennormale x,x,y,y,z,z
      const [a, b] = [0, 1, 2].filter((k) => k !== axis);
      const ext = (k) => [g.parameters.width, g.parameters.height, g.parameters.depth][k];
      const [L, S] = ext(a) >= ext(b) ? [a, b] : [b, a];
      for (let i = f * 4; i < f * 4 + 4; i++) {
        const v = [p.getX(i), p.getY(i), p.getZ(i)];
        uv.setXY(i, v[S] / across + f * 0.37, v[L] / along + f * 0.21);
      }
    }
    uv.needsUpdate = true;
    return m;
  };

  // --------------------------------------------------------------- Boden & Decke
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.userData.noCast = floor.userData.noContact = true;
  scene.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = ROOM.h;
  ceiling.userData.noCast = true;
  scene.add(ceiling);

  // Teppich unter dem Tisch
  const rugTex = T.toTexture(T.rugCanvas());
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.34), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 }));
  rug.rotation.x = -Math.PI / 2;
  rug.rotation.z = Math.PI / 2;
  rug.position.set(TABLE.x, 0.006, TABLE.z - 0.2);
  rug.userData.noCast = rug.userData.noContact = true;
  scene.add(rug);

  // --------------------------------------------------------------- Wände (mit Aussparungen)
  const wallWithHoles = (len, holes) => {
    const s = new THREE.Shape();
    s.moveTo(-len / 2, 0); s.lineTo(len / 2, 0); s.lineTo(len / 2, ROOM.h); s.lineTo(-len / 2, ROOM.h); s.closePath();
    for (const h of holes) {
      const p = new THREE.Path();
      p.moveTo(h.x0, h.y0); p.lineTo(h.x0, h.y1); p.lineTo(h.x1, h.y1); p.lineTo(h.x1, h.y0); p.closePath();
      s.holes.push(p);
    }
    return new THREE.ShapeGeometry(s);
  };
  const WIN = { z0: -2.75, z1: -1.15, y0: 1.0, y1: 2.65 };
  // zweites Fenster gegenüber der Anrichte, zwischen Scherenschnitt und Klavier
  const WIN2 = { ...WIN, z0: 2.3, z1: 3.9 };

  const north = new THREE.Mesh(wallWithHoles(ROOM.w, []), wallMat);
  north.position.set(0, 0, -ROOM.d / 2);
  scene.add(north);
  const south = new THREE.Mesh(wallWithHoles(ROOM.w, [{ x0: -DOOR.w / 2, x1: DOOR.w / 2, y0: 0, y1: DOOR.transomTop }]), wallMat);
  south.position.set(0, 0, ROOM.d / 2);
  south.rotation.y = Math.PI;
  scene.add(south);
  const west = new THREE.Mesh(wallWithHoles(ROOM.d, []), wallMat);
  west.position.set(-ROOM.w / 2, 0, 0);
  west.rotation.y = Math.PI / 2;
  scene.add(west);
  // Ostwand: lokales x läuft nach +z (rotation.y = -PI/2)
  const east = new THREE.Mesh(wallWithHoles(ROOM.d, [WIN, WIN2].map((w) => ({ x0: w.z0, x1: w.z1, y0: w.y0, y1: w.y1 }))), wallMat);
  east.position.set(ROOM.w / 2, 0, 0);
  east.rotation.y = -Math.PI / 2;
  scene.add(east);
  for (const w of [north, south, west, east]) w.userData.noCast = true;
  // weiche Verschattung in Raumecken und an Decke/Boden-Kanten
  for (const m of [wallMat, ceilingMat, woodDarkMat, floorMat]) addRoomAO(m, ROOM);

  // Holzvertäfelung unten, Stuhlleiste, Stuckleiste oben
  const wainscot = (x0, x1, along, fixed, inward) => {
    // along: 'x' oder 'z'; fixed: Wandkoordinate; inward: Richtung in den Raum (+1/-1)
    const len = x1 - x0, mid = (x0 + x1) / 2;
    const place = (w, h, d, y, off) => {
      const m = along === 'x'
        ? box(w, h, d, woodDarkMat, mid, y, fixed + inward * off)
        : box(d, h, w, woodDarkMat, fixed + inward * off, y, mid);
      return m;
    };
    place(len, 0.95, 0.02, 0.475, 0.01);
    place(len, 0.05, 0.05, 0.97, 0.025); // Stuhlleiste
    place(len, 0.14, 0.03, 0.07, 0.03); // Fußleiste
    place(len, 0.16, 0.08, ROOM.h - 0.08, 0.04); // Stuck
    // Kassetten
    const n = Math.max(1, Math.round(len / 0.9));
    const pw = len / n;
    for (let i = 0; i < n; i++) {
      const c = x0 + pw * (i + 0.5);
      const m = along === 'x'
        ? box(pw - 0.2, 0.55, 0.015, woodMat, c, 0.5, fixed + inward * 0.026)
        : box(0.015, 0.55, pw - 0.2, woodMat, fixed + inward * 0.026, 0.5, c);
      m.material = woodMat;
    }
  };
  wainscot(-ROOM.w / 2, ROOM.w / 2, 'x', -ROOM.d / 2, 1);
  wainscot(-ROOM.w / 2, -DOOR.w / 2 - 0.12, 'x', ROOM.d / 2, -1);
  wainscot(DOOR.w / 2 + 0.12, ROOM.w / 2, 'x', ROOM.d / 2, -1);
  wainscot(-ROOM.d / 2, ROOM.d / 2, 'z', -ROOM.w / 2, 1);
  wainscot(-ROOM.d / 2, ROOM.d / 2, 'z', ROOM.w / 2, -1);

  // --------------------------------------------------------------- Kamin
  const fp = new THREE.Group();
  fp.position.set(0, 0, FIREPLACE.z);
  scene.add(fp);
  // Kaminvorsprung mit Öffnung für den Feuerraum
  box(0.56, 1.0, 0.4, wallMat, -0.92, 0.5, 0.2, fp);
  box(0.56, 1.0, 0.4, wallMat, 0.92, 0.5, 0.2, fp);
  box(2.4, ROOM.h - 1.0, 0.4, wallMat, 0, 1.0 + (ROOM.h - 1.0) / 2, 0.2, fp);
  // Marmor-Umrandung
  box(0.28, 1.12, 0.26, marbleMat, -0.78, 0.56, 0.5, fp);
  box(0.28, 1.12, 0.26, marbleMat, 0.78, 0.56, 0.5, fp);
  box(1.84, 0.22, 0.24, marbleMat, 0, 1.12, 0.5, fp);
  box(2.2, 0.07, 0.42, marbleMat, 0, 1.265, 0.5, fp); // Sims
  box(2.1, 0.03, 0.38, goldMat, 0, 1.22, 0.5, fp);
  box(2.3, 0.05, 0.62, marbleMat, 0, 0.025, 0.72, fp); // Herdplatte
  // Kapitelle
  for (const sx of [-1, 1]) {
    box(0.34, 0.06, 0.3, marbleMat, sx * 0.78, 1.0, 0.5, fp);
    box(0.32, 0.04, 0.28, marbleMat, sx * 0.78, 0.07, 0.5, fp);
  }
  // Feuerraum
  const brickCanvas = T.brickTexture();
  const brickMat = new THREE.MeshStandardMaterial({
    map: T.toTexture(brickCanvas), roughness: 0.95, color: 0x9a7a6a,
    bumpMap: T.toTexture(T.grayFrom(brickCanvas, { gamma: 0.5, blur: 1 }), { srgb: false }), bumpScale: 2.5,
  });
  brickMat.userData.keepStandard = true; // bleibt auch in der niedrigen Stufe (src/cheapMaterials.js)
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 1.0), brickMat);
  back.position.set(0, 0.5, 0.06);
  fp.add(back);
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 1.0), brickMat);
    side.position.set(sx * 0.62, 0.5, 0.33);
    side.rotation.y = -sx * (Math.PI / 2 - 0.25);
    fp.add(side);
  }
  const fbTop = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.6), new THREE.MeshStandardMaterial({ color: 0x0a0806, roughness: 1 }));
  fbTop.rotation.x = Math.PI / 2;
  fbTop.position.set(0, 1.0, 0.34);
  fp.add(fbTop);
  const fbFloor = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.6), new THREE.MeshStandardMaterial({ color: 0x140d09, roughness: 1 }));
  fbFloor.rotation.x = -Math.PI / 2;
  fbFloor.position.set(0, 0.052, 0.34);
  fp.add(fbFloor);
  // Gusseiserner Rost
  for (let i = 0; i < 6; i++) box(0.012, 0.012, 0.34, ironMat, -0.3 + i * 0.12, 0.12, 0.36, fp);
  box(0.66, 0.02, 0.02, ironMat, 0, 0.12, 0.54, fp);
  for (const sx of [-1, 1]) {
    box(0.03, 0.22, 0.03, ironMat, sx * 0.32, 0.11, 0.54, fp);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), brassMat);
    knob.position.set(sx * 0.32, 0.24, 0.54);
    fp.add(knob);
  }
  // Holzscheite mit Glut
  const barkTex = T.toTexture(T.barkCanvas());
  const emberTex = T.toTexture(T.emberCanvas());
  const logMat = new THREE.MeshStandardMaterial({ map: barkTex, emissiveMap: emberTex, emissive: 0xff7a30, emissiveIntensity: 2.2, roughness: 0.9 });
  const logs = [
    [0, 0.17, 0.36, 0.62, 0.06, 0.15, 0.0],
    [-0.08, 0.24, 0.3, 0.55, 0.05, -0.35, 0.15],
    [0.1, 0.24, 0.42, 0.5, 0.05, 0.45, -0.1],
  ];
  for (const [x, y, z, l, r, ry, rz] of logs) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, l, 10, 1), logMat);
    m.rotation.set(0, ry, Math.PI / 2 + rz);
    m.position.set(x, y, z);
    fp.add(m);
  }
  const fire = createFire({ width: 0.82, height: 0.72 });
  fire.position.set(0, 0.16, 0.36);
  fp.add(fire);
  const smoke = createSmoke();
  smoke.position.set(0, 0.38, 0.24);
  fp.add(smoke);
  const embers = createEmbers({ count: 50, origin: new THREE.Vector3(0, 0.25, 0.36), spread: 0.5, height: 0.9 });
  embers.material.uniforms.uPixelRatio.value = pixelRatio;
  fp.add(embers);
  // Glühen am Boden des Feuers
  const fireGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a3a, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35 }));
  fireGlow.scale.set(1.6, 1.0, 1);
  fireGlow.position.set(0, 0.35, 0.45);
  fp.add(fireGlow);
  // Messing-Kaminschutz
  const fenderRail = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.9, 8), brassMat);
  fenderRail.rotation.z = Math.PI / 2;
  fenderRail.position.set(0, 0.16, 0.98);
  fp.add(fenderRail);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 8), brassMat);
    post.position.set(sx * 0.95, 0.08, 0.98);
    fp.add(post);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), brassMat);
    ball.position.set(sx * 0.95, 0.18, 0.98);
    fp.add(ball);
  }

  // Feuerlicht
  const fireLight = new THREE.PointLight(0xff8a3c, 19, 0, 1.6);
  fireLight.position.set(0, 0.6, FIREPLACE.z + 0.9);
  scene.add(fireLight);
  const fireFill = new THREE.PointLight(0xff6a20, 6, 0, 2);
  fireFill.position.set(0, 0.35, FIREPLACE.z + 0.45);
  scene.add(fireFill);
  let flickerT = 0;
  updaters.push((dt, t) => {
    flickerT += dt;
    const f = 0.82 + 0.1 * Math.sin(t * 9.1) * Math.sin(t * 3.3 + 1.2) + 0.08 * Math.sin(t * 23.7 + Math.sin(t * 5.1));
    // ohne Glutlicht (niedrige Stufe) trägt das Feuerlicht dessen Anteil mit
    fireLight.intensity = (fireFill.visible ? 19 : 22) * f;
    fireFill.intensity = 4.5 * f;
    logMat.emissiveIntensity = 1.3 + 0.45 * Math.sin(t * 1.7) * Math.sin(t * 0.9 + 2.0) + 0.2 * f;
    fireGlow.material.opacity = 0.2 + 0.08 * f;
  });

  // Gemälde über dem Kamin mit Goldrahmen
  // Die Bildleuchte wirft ihren Schein als Lichtkarte aufs Bild: oben hell, nach unten weich auslaufend
  const pictureLight = T.toTexture(T.pictureLightCanvas());
  const paint = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.79), new THREE.MeshStandardMaterial({
    map: T.toTexture(T.paintingCanvas()), roughness: 0.4, lightMap: pictureLight, lightMapIntensity: 2.2,
  }));
  paint.position.set(0, 2.08, 0.42);
  fp.add(paint);
  frame(fp, 1.1, 0.79, 0.09, goldMat, new THREE.Vector3(0, 2.08, 0.42));
  // Bildleuchte (Messing) mit warm glimmendem Leuchtstab an der Unterseite
  box(0.5, 0.03, 0.05, brassMat, 0, 2.6, 0.48, fp);
  box(0.44, 0.006, 0.022, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.9) }), 0, 2.584, 0.48, fp);

  // Kaminuhr
  const clock = new THREE.Group();
  clock.position.set(0, 1.3, 0.52);
  fp.add(clock);
  box(0.3, 0.22, 0.12, woodMat, 0, 0.11, 0, clock);
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 24, 1, false, 0, Math.PI), woodMat);
  dome.rotation.z = Math.PI / 2; dome.rotation.y = Math.PI / 2;
  dome.position.y = 0.22;
  clock.add(dome);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.075, 32), new THREE.MeshStandardMaterial({ map: T.toTexture(T.clockFaceCanvas()), roughness: 0.3 }));
  face.position.set(0, 0.2, 0.062);
  clock.add(face);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.008, 8, 32), brassMat);
  bezel.position.set(0, 0.2, 0.063);
  clock.add(bezel);
  box(0.34, 0.02, 0.14, brassMat, 0, 0.01, 0, clock);
  // Zeiger nach der Ortszeit des Betrachters, Drehpunkt in der Mitte des Zifferblatts
  const handMat = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.5, metalness: 0.3 });
  const clockHand = (len, w, z) => {
    const g = new THREE.BoxGeometry(w, len + 0.012, 0.002);
    g.translate(0, len / 2 - 0.006, 0);
    const m = new THREE.Mesh(g, handMat);
    m.position.set(0, 0.2, z);
    m.userData.noShadow = m.userData.noContact = true; // bewegt sich: nicht in gebackene Schatten
    clock.add(m);
    return m;
  };
  const hourHand = clockHand(0.038, 0.0055, 0.065);
  const minuteHand = clockHand(0.058, 0.0035, 0.068);
  hourHand.userData.dynamic = minuteHand.userData.dynamic = true; // drehen sich (nicht zusammenfassen)
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 12), brassMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(0, 0.2, 0.07);
  clock.add(hub);
  let shownSecond = -1;
  updaters.push(() => {
    const now = new Date();
    const sec = now.getSeconds();
    if (sec === shownSecond) return;
    shownSecond = sec;
    const min = now.getMinutes() + sec / 60;
    const hour = (now.getHours() % 12) + min / 60;
    minuteHand.rotation.z = -(min / 60) * Math.PI * 2;
    hourHand.rotation.z = -(hour / 12) * Math.PI * 2;
  });

  // Kerzenleuchter auf dem Sims
  const candles = [];
  for (const sx of [-1, 1]) {
    const c = candlestick(brassMat, candleMat, 0.26);
    c.group.position.set(sx * 0.85, 1.3, 0.5);
    fp.add(c.group);
    candles.push(c);
  }

  // Gestrickte Strümpfe an Haken unter der Vorderkante des Simses
  [[-0.78, '#7a1016', '#eadfc8', 1], [0.78, '#1f3d2a', '#b8232c', -1]].forEach(([x, base, accent, side], i) => {
    const g = stocking({ base, accent, side, seed: i + 3 });
    g.position.set(x, 1.19, 0.77);
    g.rotation.z = side * 0.03;
    fp.add(g);
  });

  // Tannengirlande: liegt an den Enden auf dem Sims und hängt in Bögen vor seiner Vorderkante
  // Sims (lokal): Oberkante y 1.30, Vorderkante z 0.71, halbe Breite 1.10
  const garlandPts = [];
  const swagCount = 3, swagSag = 0.14, garlandY = 1.34, garlandZ = 0.69;
  for (let i = 0; i < swagCount; i++) {
    for (let k = i === 0 ? 0 : 1; k <= 24; k++) {
      const t = k / 24, bow = 4 * t * (1 - t);
      const x = -1.06 + (2.12 * (i + t)) / swagCount;
      garlandPts.push(new THREE.Vector3(x, garlandY - swagSag * bow, FIREPLACE.z + garlandZ + 0.11 * Math.sqrt(bow)));
    }
  }
  const garland = greenery(garlandPts, { count: 520, radius: 0.07, seed: 3 });
  scene.add(garland);
  // Enden links/rechts seitlich am Sims vorbei herabhängend
  for (const sx of [-1, 1]) {
    const pts = [new THREE.Vector3(sx * 1.06, garlandY, FIREPLACE.z + garlandZ)];
    for (let i = 0; i <= 12; i++) pts.push(new THREE.Vector3(sx * (1.17 + Math.sin(i * 0.3) * 0.015), garlandY - 0.02 - i * 0.045, FIREPLACE.z + 0.72));
    scene.add(greenery(pts, { count: 90, radius: 0.06, seed: sx + 5 }));
  }

  // --------------------------------------------------------------- Fenster (Ostwand) mit Schnee
  // Zwei gleich gebaute Fenster; beide schauen auf dieselbe Nachtlandschaft
  const curtainMat = new THREE.MeshPhysicalMaterial({
    color: 0x4e0b12, roughness: 0.75, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xb0404c), side: THREE.DoubleSide,
  });
  const winLights = [];
  const eastWindow = (W) => {
    const cz0 = (W.z0 + W.z1) / 2, cy0 = (W.y0 + W.y1) / 2;
    const w = W.z1 - W.z0, h = W.y1 - W.y0;
    // Laibung
    woodUV(box(0.3, 0.06, w + 0.06, woodMat, ROOM.w / 2 - 0.05, W.y0 - 0.02, cz0)); // Fensterbank
    box(0.22, h, 0.04, woodDarkMat, ROOM.w / 2 + 0.11, cy0, W.z0 - 0.02);
    box(0.22, h, 0.04, woodDarkMat, ROOM.w / 2 + 0.11, cy0, W.z1 + 0.02);
    box(0.22, 0.04, w + 0.08, woodDarkMat, ROOM.w / 2 + 0.11, W.y1 + 0.02, cz0);
    box(0.22, 0.04, w + 0.08, woodDarkMat, ROOM.w / 2 + 0.11, W.y0 - 0.02, cz0); // untere Laibung bis zum Schneesims
    // Sprossen
    const muntinX = ROOM.w / 2 + 0.16;
    woodUV(box(0.04, h, 0.035, woodMat, muntinX, cy0, cz0));
    for (let k = 1; k < 3; k++) woodUV(box(0.04, 0.035, w, woodMat, muntinX, W.y0 + (h * k) / 3, cz0));
    woodUV(box(0.05, 0.06, w, woodMat, muntinX, W.y0 + 0.03, cz0));
    // Glas
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ color: 0x8090a8, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.9, depthWrite: false }));
    glass.rotation.y = -Math.PI / 2;
    glass.position.set(muntinX + 0.01, cy0, cz0);
    glass.renderOrder = 3;
    scene.add(glass);
    // Schnee auf dem äußeren Sims
    const snowLedge = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, w), new THREE.MeshStandardMaterial({ color: 0xc8d4ea, roughness: 1, emissive: 0x2a3550, emissiveIntensity: 0.6 }));
    snowLedge.position.set(ROOM.w / 2 + 0.32, W.y0 + 0.02, cz0);
    scene.add(snowLedge);
    // Samtvorhänge: oben breit, auf Höhe des Raffhalters zu einem Bündel gerafft und zur Seite gezogen
    const CUR = { top: ROOM.h - 0.2, bottom: 0.04, tie: 1.15, wTop: 0.64, wTie: 0.15, wBot: 0.46, shift: 0.13, cloth: 1.0, folds: 7 };
    const curtainShape = (y) => {
      if (y >= CUR.tie) {
        const t = (y - CUR.tie) / (CUR.top - CUR.tie);
        const e = 1 - Math.pow(1 - t, 1.6);
        return { w: CUR.wTie + (CUR.wTop - CUR.wTie) * e, shift: CUR.shift * (1 - e) };
      }
      const t = (CUR.tie - y) / (CUR.tie - CUR.bottom);
      const e = Math.pow(t, 0.6);
      return { w: CUR.wTie + (CUR.wBot - CUR.wTie) * e, shift: CUR.shift * (1 - 0.6 * e) };
    };
    // Faltentiefe aus erhaltener Stofflänge: je schmaler, desto tiefer die Falten
    const foldAmp = (w) => {
      const half = CUR.cloth / (CUR.folds * 2), proj = w / (CUR.folds * 2);
      return 0.5 * Math.sqrt(Math.max(0, half * half - proj * proj)) + 0.006;
    };
    for (const side of [-1, 1]) {
      const zc = side < 0 ? W.z0 - 0.32 : W.z1 + 0.32; // Mitte oben
      const g = new THREE.PlaneGeometry(1, 1, 84, 70);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i); // -0.5..0.5 quer
        const y = CUR.bottom + (p.getY(i) + 0.5) * (CUR.top - CUR.bottom);
        const { w, shift } = curtainShape(y);
        const amp = foldAmp(w);
        const ph = (u + 0.5) * CUR.folds * Math.PI * 2;
        const depth = Math.sin(ph) * amp + Math.sin(ph * 0.5 + 1.3) * amp * 0.25;
        // u * w quer (Welt-z), side zeigt nach außen (weg vom Fenster)
        p.setXYZ(i, ROOM.w / 2 - 0.1 - depth - amp * 0.3, y, zc + side * shift + u * w);
        // Saum am Boden leicht wellig
        if (y < CUR.bottom + 0.01) p.setY(i, y + Math.sin(ph) * 0.012);
      }
      g.computeVertexNormals();
      const c = new THREE.Mesh(g, curtainMat);
      scene.add(c);
      // Raffhalter: goldene Kordel als Ellipse um das Bündel, mit Quaste
      const tw = curtainShape(CUR.tie).w, ta = foldAmp(tw);
      const cx = ROOM.w / 2 - 0.1 - ta * 0.3, cz = zc + side * CUR.shift;
      const ring = [];
      for (let k = 0; k <= 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        ring.push(new THREE.Vector3(cx + Math.cos(a) * (ta * 1.25 + 0.016), CUR.tie + Math.sin(a * 2) * 0.004, cz + Math.sin(a) * (tw / 2 + 0.018)));
      }
      const cordCurve = new THREE.CatmullRomCurve3(ring, true);
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 96, 0.011, 8, true), goldMat));
      // zweite, leicht versetzte Kordel (gedreht wirkend)
      const ring2 = ring.map((v, k) => v.clone().add(new THREE.Vector3(0, Math.sin(k * 1.9) * 0.006 - 0.012, 0)));
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring2, true), 96, 0.008, 8, true), goldMat));
      // Quaste an der Außenseite
      const tz = cz + side * (tw / 2 + 0.02);
      const tassel = new THREE.Group();
      tassel.position.set(cx - 0.02, CUR.tie - 0.02, tz);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), goldMat);
      knob.scale.y = 1.2;
      knob.position.y = -0.03;
      tassel.add(knob);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.025, 12), goldMat);
      neck.position.y = -0.062;
      tassel.add(neck);
      const fringeMat = new THREE.MeshStandardMaterial({ color: 0xc7a050, metalness: 0.6, roughness: 0.5 });
      const fringe = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.12, 4), fringeMat, 28);
      const fm = new THREE.Matrix4();
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2, rr = 0.012 + (k % 3) * 0.004;
        fm.makeRotationFromEuler(new THREE.Euler(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18));
        fm.setPosition(Math.cos(a) * rr, -0.135, Math.sin(a) * rr);
        fringe.setMatrixAt(k, fm);
      }
      tassel.add(fringe);
      scene.add(tassel);
      // Messing-Rosette an der Wand, an der die Kordel eingehängt ist
      const ros = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.012, 24), brassMat);
      ros.rotation.z = Math.PI / 2;
      ros.position.set(ROOM.w / 2 - 0.006, CUR.tie, cz + side * (tw / 2 + 0.025));
      scene.add(ros);
      // Ringe an der Stange
      for (let k = 0; k <= CUR.folds; k++) {
        const u = k / CUR.folds - 0.5;
        const rg = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 18), brassMat);
        rg.position.set(ROOM.w / 2 - 0.12, CUR.top + 0.022, zc + u * CUR.wTop);
        scene.add(rg);
      }
    }
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, w + 1.5, 10), brassMat);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(ROOM.w / 2 - 0.12, CUR.top + 0.03, cz0);
    scene.add(rod);
    for (const s2 of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), brassMat);
      fin.position.set(ROOM.w / 2 - 0.12, CUR.top + 0.03, cz0 + s2 * ((w + 1.5) / 2 + 0.03));
      scene.add(fin);
    }
    // Lichterkette im Fenster
    const wl = garlandCurve(new THREE.Vector3(ROOM.w / 2 - 0.08, W.y1 + 0.05, W.z0 - 0.1), new THREE.Vector3(ROOM.w / 2 - 0.08, W.y1 + 0.05, W.z1 + 0.1), 0.22, 22);
    wl.forEach((p, i) => winLights.push({ p, color: warmColor(i), size: 1.0 }));
  };
  eastWindow(WIN);
  eastWindow(WIN2);
  const winCenterZ = (WIN.z0 + WIN.z1) / 2, winCenterY = (WIN.y0 + WIN.y1) / 2;
  const winH = WIN.y1 - WIN.y0;
  // Nachtlandschaft draußen: in Draufsicht ein U, dessen Enden bis an die Wandflucht zurückbiegen, damit auch
  // ganz schräge Blicke vom Fensterrand aus auf Himmel treffen. Das gerade Stück reicht weit über die
  // Rückwand hinaus, damit der Schlitten seine ganze Bahn davor fliegt. Das quadratische Bild (9 m) zeigt
  // den Mond nur einmal; zu den Seiten setzt es sich in mondfreien Streifen gespiegelt fort.
  const NIGHT = { size: 9, x: ROOM.w / 2 + 4.5, cy: winCenterY + 0.8, z0: winCenterZ - 8, z1: 12 };
  const night = nightBackdrop({
    map: T.toTexture(T.nightCanvas()), x: NIGHT.x, wallX: ROOM.w / 2 - 0.1, z0: NIGHT.z0, z1: NIGHT.z1,
    centerZ: winCenterZ, cy: NIGHT.cy, size: NIGHT.size, moonU: T.NIGHT_MOON.u,
  });
  scene.add(night);
  // Echte Tannen vor dem Fenster (verschieben sich beim Umsehen gegen den Hintergrund).
  // Sie rahmen den Ausblick seitlich ein; über der Mitte bleibt der Himmel frei. Die Tanne zwischen
  // den Fenstern steht für beide am Rand, zwei weitere gehören zum Fenster an der Rückseite.
  for (const [x, z, h, r, seed] of [
    [5.5, -4.1, 4.3, 1.25, 1], [5.3, 0.15, 4.6, 1.35, 2], [7.6, -3.3, 2.7, 0.85, 3], [7.7, -0.3, 3.1, 0.95, 4],
    [5.6, 5.4, 4.4, 1.3, 5], [7.9, 3.6, 2.9, 0.9, 6],
  ]) {
    const f = snowyFir({ height: h, radius: r, seed });
    f.position.set(x, -0.6, z);
    f.rotation.y = seed;
    scene.add(f);
  }
  // Schneemann im Garten, im Ausblick des ersten Fensters zwischen den Tannen; er schaut zum Haus.
  // Der Mond steht hinter ihm und säumt ihn oben mit Licht, vorne trifft ihn der Schein der Fenster.
  {
    const pos = new THREE.Vector3(6.9, 0.19, -1.6);
    const moonAt = new THREE.Vector3(NIGHT.x, NIGHT.cy + (T.NIGHT_MOON.v - 0.5) * NIGHT.size, winCenterZ + (T.NIGHT_MOON.u - 0.5) * NIGHT.size);
    const sm = snowman({ moonDir: moonAt.sub(pos) });
    sm.position.copy(pos);
    sm.rotation.y = 0.23;
    scene.add(sm);
  }
  // Rentierschlitten: fliegt einmal langsam vor dem Nachthimmel vorbei (gestartet von main.js),
  // hinter sich eine feine goldene Funkenspur
  // Die Textur hält einen Galoppsprung in T.SLEIGH_FRAMES Bildern untereinander; gezeigt wird je eines
  const sleighW = 2.3;
  const sleighTex = T.toTexture(T.sleighCanvas({ scale: lowDetail ? 0.5 : 1 }));
  sleighTex.repeat.set(1, 1 / T.SLEIGH_FRAMES);
  const GALLOP = 1.7; // Sprünge pro Sekunde
  const sleigh = new THREE.Mesh(new THREE.PlaneGeometry(sleighW, sleighW / 4),
    new THREE.MeshBasicMaterial({ map: sleighTex, transparent: true, depthWrite: false, fog: false }));
  sleigh.rotation.y = -Math.PI / 2;
  sleigh.visible = false;
  const SPARKS = 90, sparkLife = 2.6;
  const sparkPos = new Float32Array(SPARKS * 3), sparkCol = new Float32Array(SPARKS * 3);
  const sparkVel = new Float32Array(SPARKS * 3), sparkAge = new Float32Array(SPARKS).fill(sparkLife);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
    map: glowTex, size: 0.09, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  sparks.frustumCulled = false;
  sparks.visible = false;
  for (const o of [sleigh, sparks]) { o.userData.noShadow = true; o.userData.noContact = true; scene.add(o); }
  const SKY_X = ROOM.w / 2 + 4.25; // knapp vor dem Nachtbild
  // Bis weit hinter das zweite Fenster; auf den letzten Metern verliert sich das Gespann im Dunst
  const SKY_END = NIGHT.z1 - sleighW / 2 - 0.3, SKY_FADE = 2.5;
  const flight = { on: false, z: 0, z0: 0, y0: 0, slope: 0, speed: 0, emit: 0, next: 0, alive: 0 };
  const sparkRnd = mulberry32(7);
  updaters.push((dt, t) => {
    if (!flight.on && !flight.alive) return;
    if (flight.on) {
      flight.z += flight.speed * dt;
      if (flight.z >= SKY_END) { flight.on = false; sleigh.visible = false; }
    }
    if (flight.on) {
      flight.age += dt;
      sleigh.material.opacity = Math.min(1, flight.age / 2.5, (SKY_END - flight.z) / SKY_FADE);
      const y = Math.min(flight.y0 + flight.slope * (flight.z - flight.z0), 5.6);
      sleigh.position.set(SKY_X, y + Math.sin(t * 1.4) * 0.04, flight.z);
      sleigh.rotation.x = Math.sin(t * 1.4 + 0.8) * 0.03;
      const frame = Math.floor(flight.age * GALLOP * T.SLEIGH_FRAMES) % T.SLEIGH_FRAMES;
      sleighTex.offset.y = 1 - (frame + 1) / T.SLEIGH_FRAMES;
      // Funken an der Schlittenkufe ausstoßen
      for (flight.emit += dt * 30; flight.emit >= 1; flight.emit--) {
        const i = flight.next; flight.next = (i + 1) % SPARKS;
        sparkAge[i] = 0;
        sparkPos[i * 3] = SKY_X - 0.02;
        sparkPos[i * 3 + 1] = sleigh.position.y - sleighW * 0.055 + (sparkRnd() - 0.5) * 0.05;
        sparkPos[i * 3 + 2] = sleigh.position.z - sleighW * 0.41 + (sparkRnd() - 0.5) * 0.08; // hinter den Kufen
        sparkVel[i * 3 + 1] = -0.05 - sparkRnd() * 0.08;
        sparkVel[i * 3 + 2] = (sparkRnd() - 0.5) * 0.08;
      }
    }
    let alive = 0;
    for (let i = 0; i < SPARKS; i++) {
      if (sparkAge[i] >= sparkLife) { sparkCol[i * 3] = sparkCol[i * 3 + 1] = sparkCol[i * 3 + 2] = 0; continue; }
      alive++;
      sparkAge[i] += dt;
      sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
      sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
      const f = Math.max(0, 1 - sparkAge[i] / sparkLife) * (0.6 + 0.4 * Math.sin(t * 23 + i * 2.1));
      sparkCol[i * 3] = f; sparkCol[i * 3 + 1] = f * 0.78; sparkCol[i * 3 + 2] = f * 0.45;
    }
    flight.alive = alive;
    sparks.visible = alive > 0;
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.color.needsUpdate = true;
  });
  // Flugbahn so legen, dass das Gespann vom Blickpunkt aus quer durch das obere Fensterdrittel zieht
  const flyFrom = (eye) => {
    const toSky = (y, z) => {
      const s = (SKY_X - eye.x) / (ROOM.w / 2 - eye.x);
      return { y: eye.y + (y - eye.y) * s, z: eye.z + (z - eye.z) * s };
    };
    const a = toSky(WIN.y0 + winH * 0.72, WIN.z0), b = toSky(WIN.y0 + winH * 0.82, WIN.z1);
    const band = Math.max(b.z - a.z, 0.5);
    const y0 = Math.min(Math.max(a.y, 2.4), 4.6), y1 = Math.min(Math.max(b.y, 2.6), 4.8);
    // Die Rentiere tauchen ein Stück im Fenster aus dem Dunkel auf (der linke Rand liegt vom Platz aus
    // hinter Vorhang und Tanne); etwa 22 s für die Fensterbreite, leicht steigend
    flight.z0 = flight.z = a.z + band * 0.38 - sleighW * 0.3;
    flight.age = 0;
    flight.y0 = y0;
    flight.slope = Math.min(Math.max((y1 - y0) / band, 0), 0.25);
    flight.speed = Math.max(band / 22, 0.15);
    flight.on = true;
    sleigh.visible = true;
    sparks.visible = true;
    return (b.z - flight.z0 + sleighW * 0.5) / flight.speed; // Sekunden, bis das Gespann das Fenster durchquert hat
  };
  // Schneefall vor beiden Fenstern
  const snow = createSnow({
    count: 1600,
    box: new THREE.Box3(new THREE.Vector3(ROOM.w / 2 + 0.25, 0.2, WIN.z0 - 2.2), new THREE.Vector3(ROOM.w / 2 + 3.5, 4.2, WIN2.z1 + 2.2)),
    pixelRatio,
  });
  scene.add(snow);
  // Mondlicht: das Fensterbild fällt kühl und weich in den Raum (nur Flächen, kein echtes Licht). Die Richtung
  // kommt vom Mond im Nachthimmel. Durchs erste Fenster landet es auf dem Boden, durchs zweite fällt es
  // schräg nach hinten, auf den Boden und an die Südwand (dort teils hinter dem Klavier, das ihm im Weg steht).
  {
    const moon = new THREE.Vector3(NIGHT.x, NIGHT.cy + (T.NIGHT_MOON.v - 0.5) * NIGHT.size, winCenterZ + (T.NIGHT_MOON.u - 0.5) * NIGHT.size);
    const glassX = ROOM.w / 2 + 0.16;
    const map = T.toTexture(T.moonPatchCanvas(), { aniso: false });
    const color = new THREE.Color(0.07, 0.1, 0.16);
    const corners = (W) => [[W.y0, W.z0], [W.y0, W.z1], [W.y1, W.z1], [W.y1, W.z0]];
    // Rechteck in der Ebene (axis, v), das die Projektion der Fensterecken umschließt; clamp begrenzt es auf die Fläche
    const cover = (W, axis, v, clamp) => {
      const hits = corners(W).map(([y, z]) => moonHit(moon, glassX, y, z, axis, v));
      const ax = axis === 'y' ? [0, 2] : [0, 1];
      const lo = ax.map((k) => Math.min(...hits.map((h) => h[k])) - 0.05);
      const hi = ax.map((k) => Math.max(...hits.map((h) => h[k])) + 0.05);
      const [l0, l1, h0, h1] = clamp(lo[0], lo[1], hi[0], hi[1]);
      if (l0 >= h0 || l1 >= h1) return null;
      const g = new THREE.PlaneGeometry(h0 - l0, h1 - l1);
      if (axis === 'y') g.rotateX(-Math.PI / 2).translate((l0 + h0) / 2, v, (l1 + h1) / 2);
      else g.rotateY(Math.PI).translate((l0 + h0) / 2, (l1 + h1) / 2, v);
      return g;
    };
    const xIn = (x) => Math.min(Math.max(x, -ROOM.w / 2), ROOM.w / 2);
    const floorY = 0.009, southZ = ROOM.d / 2;
    const floor = (W) => cover(W, 'y', floorY, (x0, z0, x1, z1) => [xIn(x0), Math.max(z0, -ROOM.d / 2), xIn(x1), Math.min(z1, southZ)]);
    // Südwand: unter der Stuhlleiste vor der Vertäfelung, darüber dicht an der Wand
    const south = (W, zOff, yA, yB) => cover(W, 'z', southZ - zOff, (x0, y0, x1, y1) => [xIn(x0), Math.max(y0, yA), xIn(x1), Math.min(y1, yB)]);
    for (const W of [WIN, WIN2]) {
      const surfaces = [floor(W), south(W, 0.052, 0, 1.0), south(W, 0.004, 1.0, ROOM.h)].filter(Boolean);
      scene.add(moonLight({ map, moon, glassX, W, color, surfaces }));
    }
  }
  // Silhouetten-Porträts
  const silMat = (v) => new THREE.MeshStandardMaterial({ map: T.toTexture(T.silhouetteCanvas(v)), roughness: 0.6 });
  const oval = (v, pos, rotY) => {
    const g = new THREE.Group();
    g.position.copy(pos); g.rotation.y = rotY;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), silMat(v));
    m.scale.y = 1.3;
    g.add(m);
    const f = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.018, 8, 40), goldMat);
    f.scale.y = 1.3;
    g.add(f);
    scene.add(g);
  };
  oval(0, new THREE.Vector3(-ROOM.w / 2 + 0.03, 1.75, -0.4), Math.PI / 2);
  oval(1, new THREE.Vector3(-ROOM.w / 2 + 0.03, 1.75, 0.6), Math.PI / 2);
  oval(1, new THREE.Vector3(ROOM.w / 2 - 0.03, 1.8, 1.2), -Math.PI / 2);

  // Großes Gemälde an der Westwand
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.86), new THREE.MeshStandardMaterial({ map: T.toTexture(T.paintingCanvas(1)), roughness: 0.45 }));
  p2.rotation.y = Math.PI / 2;
  p2.position.set(-ROOM.w / 2 + 0.03, 1.85, 2.6);
  scene.add(p2);
  const fg = new THREE.Group();
  fg.rotation.y = Math.PI / 2;
  fg.position.set(-ROOM.w / 2 + 0.03, 0, 2.6);
  scene.add(fg);
  frame(fg, 1.2, 0.86, 0.09, goldMat, new THREE.Vector3(0, 1.85, 0));

  // --------------------------------------------------------------- Anrichte unter dem Gemälde, Pianino an der Rückwand
  const ribbonMat = velvetMaterial(0x8a1420);
  const sideboard = buildSideboard({ woodMat, woodDarkMat, marbleMat, brassMat, goldMat, candleMat, woodUV, candlestick, greenery });
  sideboard.group.rotation.y = Math.PI / 2; // Front zum Raum (+x)
  sideboard.group.position.set(-ROOM.w / 2 + 0.06 + SIDEBOARD.d / 2, 0, SIDEBOARD_AT.z);
  scene.add(sideboard.group);
  const piano = buildPiano({ woodMat, woodDarkMat, brassMat, goldMat, candleMat, velvetMat, woodUV, candlestick, greenery });
  piano.group.rotation.y = Math.PI; // Klaviatur zum Raum (−z)
  piano.group.position.set(PIANO_AT.x, 0, PIANO_AT.z);
  scene.add(piano.group);
  updaters.push(...piano.updaters);
  // Kerzenschein an Anrichte und Pianino: schwache Lichter mit kurzer Reichweite, damit die Rückseite
  // des Raums nicht im Dunkeln liegt (in der mittleren und niedrigen Qualitätsstufe vorberechnet, src/bakedLights.js)
  const backLight = (color, x, y, z, base, seed) => {
    const l = new THREE.PointLight(color, base, 4.2, 2);
    l.position.set(x, y, z);
    scene.add(l);
    updaters.push((dt, t) => {
      l.intensity = base * (0.9 + 0.06 * Math.sin(t * (11 + seed)) * Math.sin(t * (4.1 + seed)) + 0.04 * Math.sin(t * 27 + seed));
    });
    return l;
  };
  const sideboardLight = backLight(0xffa048, -3.0, 1.6, SIDEBOARD_AT.z, 1.8, 0.7);
  const pianoLight = backLight(0xffa048, PIANO_AT.x - 0.5, 1.75, PIANO_AT.z - 1.15, 1.3, 1.9);

  // --------------------------------------------------------------- Ohrensessel rechts vom Kamin
  const chair = wingChair(velvetMat, woodMat, brassMat);
  chair.position.set(ARMCHAIR.x, 0, ARMCHAIR.z);
  chair.rotation.y = ARMCHAIR.yaw;
  scene.add(chair);
  // Beistelltisch mit Buch und Lampe
  const side = new THREE.Group();
  side.position.set(SIDE_TABLE.x, 0, SIDE_TABLE.z);
  side.rotation.y = SIDE_TABLE.yaw;
  scene.add(side);
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 28), woodMat);
  st.position.y = 0.62; side.add(st);
  const stl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.6, 10), woodMat);
  stl.position.y = 0.31; side.add(stl);
  const stb = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.04, 18), woodMat);
  stb.position.y = 0.02; side.add(stb);
  // Bücherstapel und Petroleumlampe (src/sidetable.js); Licht sitzt in der Schirmmitte
  const lampLight = new THREE.PointLight(0xffb060, 1.6, 0, 2);
  lampLight.position.set(-0.08, 0.99, -0.06).applyAxisAngle(new THREE.Vector3(0, 1, 0), SIDE_TABLE.yaw).add(new THREE.Vector3(SIDE_TABLE.x, 0, SIDE_TABLE.z));
  scene.add(lampLight);
  const decor = buildSideTableDecor({ brassMat, glowTex, light: lampLight });
  decor.group.position.y = 0.635;
  side.add(decor.group);
  updaters.push(decor.update);

  // --------------------------------------------------------------- Tür, Oberlicht und Flur
  const door = buildDoor({ woodMat, woodDarkMat, brassMat });
  door.group.userData.noShadow = true; // bewegt sich: nicht in die (selten erneuerte) Schattenkarte
  scene.add(door.group);
  // Tannenkranz an einem Samtband auf der Raumseite des Türblatts
  const wreath = doorWreath({ greenery, velvetMat: ribbonMat, goldMat });
  wreath.rotation.y = Math.PI;
  wreath.position.set(0, 1.74, -0.05);
  door.leaf.add(wreath);
  const wreathBand = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.4, 0.003), ribbonMat);
  wreathBand.position.set(0, 2.11, -0.028);
  door.leaf.add(wreathBand);
  // Mistelzweig vor dem Türsturz, über Kopfhöhe
  const mistle = mistletoe({ velvetMat: ribbonMat, drop: 0.55 });
  mistle.position.set(DOOR.x, ROOM.h, DOOR.z - 0.45);
  scene.add(mistle);
  const hall = buildHallway({ wallMat, floorMat, woodDarkMat, brassMat, candleMat, glowTex });
  scene.add(hall.group);
  updaters.push(...hall.updaters);

  // --------------------------------------------------------------- Tisch
  const table = buildTable({ woodMat, brassMat, goldMat, candleMat, glowTex, guestName });
  scene.add(table.group);
  scene.add(table.lights);
  updaters.push(...table.updaters);

  // Stühle seitlich am Tisch
  for (const sx of [-1, 1]) {
    const c = balloonChair(woodMat, velvetMat, brassMat);
    c.position.set(TABLE.x + sx * 1.12, 0, TABLE.z + 0.1);
    c.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(c);
  }
  // Stuhl des Gastes vor dem Gedeck, Sitzfläche zum Tisch
  const guestChair = balloonChair(woodMat, velvetMat, brassMat);
  guestChair.position.set(TABLE.x, 0, TABLE.z + 1.25);
  guestChair.rotation.y = Math.PI;
  scene.add(guestChair);

  // --------------------------------------------------------------- Lichterketten (Sims, Fenster, Decke)
  const lightPts = [];
  let ci = 0;
  garlandPts.forEach((p, i) => {
    if (i % 2) return;
    lightPts.push({ p: p.clone().add(new THREE.Vector3(0, 0.03, 0.06)), color: warmColor(ci++), size: 1.1 });
  });
  lightPts.push(...winLights);
  const wireMat = new THREE.LineBasicMaterial({ color: 0x0b0a08 });
  const strand = (a, b, sag, n, size = 1.2, every = 2) => {
    const pts = garlandCurve(a, b, sag, n);
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    pts.forEach((p, i) => { if (i % every === 0) lightPts.push({ p: p.clone().add(new THREE.Vector3(0, -0.015, 0)), color: warmColor(ci++), size }); });
  };
  // Girlanden quer unter der Decke (diagonal, zwei Richtungen)
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  [
    [V(-3.9, 2.95, -4.9), V(3.9, 2.95, -1.0), 0.45],
    [V(-3.9, 2.95, -1.0), V(3.9, 2.95, 2.5), 0.5],
    [V(-3.9, 2.95, 2.4), V(3.9, 2.95, 4.9), 0.42],
    [V(3.9, 3.0, -4.9), V(-3.9, 3.0, -1.6), 0.38],
    [V(3.9, 3.0, -0.6), V(-3.9, 3.0, 2.0), 0.4],
    [V(-3.9, 3.05, -2.9), V(3.9, 3.05, -3.1), 0.55],
    [V(-3.9, 3.05, 0.8), V(3.9, 3.05, 0.6), 0.55],
  ].forEach(([a, b, sag]) => strand(a, b, sag, 64));
  // Bögen rundum entlang der Wände unter der Decke
  const hy = 2.92, sw = 0.95;
  const swagRun = (a, b) => {
    const len = a.distanceTo(b), k = Math.max(1, Math.round(len / sw));
    for (let j = 0; j < k; j++) strand(a.clone().lerp(b, j / k), a.clone().lerp(b, (j + 1) / k), 0.16, 12, 1.0, 2);
  };
  const ix = ROOM.w / 2 - 0.05, iz = ROOM.d / 2 - 0.05;
  swagRun(V(-ix, hy, -iz), V(ix, hy, -iz));
  swagRun(V(ix, hy, -iz), V(ix, hy, iz));
  swagRun(V(ix, hy, iz), V(-ix, hy, iz));
  swagRun(V(-ix, hy, iz), V(-ix, hy, -iz));
  const lights = createFairyLights(lightPts, { size: 1, pixelRatio });
  scene.add(lights);

  // Staub im Feuerschein
  const dust = createDust({ count: 140, box: new THREE.Box3(new THREE.Vector3(-1.6, 0.3, -4.3), new THREE.Vector3(1.6, 2.4, 1.2)), pixelRatio });
  scene.add(dust);

  // Grundlicht
  const hemi = new THREE.HemisphereLight(0x6a4a3a, 0x120a06, 0.35);
  scene.add(hemi);

  return {
    updaters,
    door,
    table,
    piano,
    armchair: chair,
    poemBook: decor.poemBook,
    candles,
    pixelRatioTargets: [embers.material, snow.material, lights.material, dust.material, table.lights.material],
    glowTex,
    fireLight,
    hallLight: hall.hallLight,
    // Nebenlichter, die in der mittleren und niedrigen Qualitätsstufe abgeschaltet werden (ihr Glühen
    // bleibt); das Flurlicht vertritt dann das Baumlicht (main.js)
    optionalLights: [fireFill, lampLight, hall.doorGlow, sideboardLight, pianoLight, hall.hallLight],
    // ohne die echten Nebenlichter: ihr Licht vorberechnet (src/bakedLights.js); das Flurlicht nicht,
    // es wird drinnen zum Handlicht und vor der Tür vom Baumlicht vertreten
    bakeLights: { fire: [fireFill], side: [lampLight, hall.doorGlow, sideboardLight, pianoLight] },
    tableTopY: TABLE.h + 0.0015,
    // Fenstermitte (für den Blicktest) und der Start des Schlittenflugs
    windowCenter: new THREE.Vector3(ROOM.w / 2, winCenterY, winCenterZ),
    flySleigh: flyFrom,
    // bis zum Flug unsichtbar und damit beim Vorübersetzen übergangen: main.js lädt sie vorab hoch
    sleighTexture: sleighTex,
  };
}

// ============================================================================ Bausteine

function frame(parent, w, h, t, mat, center) {
  const g = new THREE.Group();
  g.position.copy(center);
  const mk = (bw, bh, x, y) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.05), mat);
    m.position.set(x, y, 0.02);
    g.add(m);
  };
  mk(w + 2 * t, t, 0, h / 2 + t / 2);
  mk(w + 2 * t, t, 0, -h / 2 - t / 2);
  mk(t, h, -w / 2 - t / 2, 0);
  mk(t, h, w / 2 + t / 2, 0);
  // innere Zierleiste
  const lip = (bw, bh, x, y) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.02), mat);
    m.position.set(x, y, 0.05);
    g.add(m);
  };
  const l = 0.015;
  lip(w + 2 * l, l, 0, h / 2 + l / 2); lip(w + 2 * l, l, 0, -h / 2 - l / 2);
  lip(l, h, -w / 2 - l / 2, 0); lip(l, h, w / 2 + l / 2, 0);
  parent.add(g);
  return g;
}

export function candlestick(brassMat, candleMat, height = 0.24, candleH = 0.16, seed = Math.random()) {
  const group = new THREE.Group();
  const profile = [
    [0, 0], [0.055, 0], [0.058, 0.01], [0.045, 0.02], [0.02, 0.04], [0.016, 0.08], [0.028, 0.1], [0.014, 0.12],
    [0.012, height - 0.04], [0.03, height - 0.02], [0.034, height - 0.01], [0.02, height], [0, height],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const stick = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), brassMat);
  group.add(stick);
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, candleH, 14), candleMat);
  candle.position.y = height + candleH / 2;
  group.add(candle);
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.012, 4), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  wick.position.y = height + candleH + 0.005;
  group.add(wick);
  const flame = createCandleFlame(1, seed * 10);
  flame.position.y = height + candleH + 0.004;
  group.add(flame);
  return { group, flameY: height + candleH + 0.03 };
}

// Tannengrün aus vielen kleinen Kegeln entlang einer Kurve
// forward: Zweige wachsen nur nach +z (für Grün, das flach auf einer Fläche aufliegt)
export function greenery(points, { count = 300, radius = 0.08, seed = 1, berries = true, scale = 1, forward = false } = {}) {
  const rnd = mulberry32(seed * 101 + 7);
  const geo = sprigGeometry(0.15 * scale, 0.08 * scale);
  const mesh = new THREE.InstancedMesh(geo, sprigMaterial(), count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  const group = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const t = rnd() * (points.length - 1);
    const i0 = Math.floor(t), f = t - i0;
    const a = points[i0], b = points[Math.min(i0 + 1, points.length - 1)];
    p.lerpVectors(a, b, f);
    const dir = new THREE.Vector3(rnd() - 0.5, rnd() - 0.4, rnd() - 0.5);
    if (forward) dir.z = Math.abs(dir.z) * 0.7;
    dir.normalize();
    p.addScaledVector(dir, radius * 0.4 * rnd());
    orientSprig(q, dir, (rnd() - 0.5) * 1.2);
    const sc = 0.7 + rnd() * 0.6;
    s.set(sc, sc, sc);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
    col.setHSL(0.3 + rnd() * 0.06, 0.25 + rnd() * 0.2, 0.3 + rnd() * 0.3);
    mesh.setColorAt(i, col);
  }
  group.add(mesh);
  if (berries) {
    const bc = Math.floor(count / 12);
    const bMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.011 * Math.max(scale, 0.8), 8, 6), new THREE.MeshStandardMaterial({ color: 0x9a0d12, roughness: 0.3 }), bc);
    for (let i = 0; i < bc; i++) {
      const t = rnd() * (points.length - 1);
      const i0 = Math.floor(t);
      p.lerpVectors(points[i0], points[Math.min(i0 + 1, points.length - 1)], t - i0);
      p.add(new THREE.Vector3((rnd() - 0.5) * radius, (rnd() - 0.2) * radius, (rnd() - 0.5) * radius + radius * 0.3));
      m.makeTranslation(p.x, p.y, p.z);
      bMesh.setMatrixAt(i, m);
    }
    group.add(bMesh);
  }
  return group;
}

function buildDoor({ woodMat, woodDarkMat, brassMat }) {
  const group = new THREE.Group();
  group.position.set(DOOR.x, 0, DOOR.z);
  // Türrahmen / Verkleidung beidseitig
  const trim = (w, h, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodDarkMat);
    m.position.set(x, y, z);
    group.add(m);
  };
  for (const side of [-1, 1]) {
    const z = side * 0.06;
    trim(0.14, DOOR.transomTop + 0.1, 0.04, -DOOR.w / 2 - 0.07, (DOOR.transomTop + 0.1) / 2, z);
    trim(0.14, DOOR.transomTop + 0.1, 0.04, DOOR.w / 2 + 0.07, (DOOR.transomTop + 0.1) / 2, z);
    trim(DOOR.w + 0.4, 0.16, 0.06, 0, DOOR.transomTop + 0.1, z);
    trim(DOOR.w + 0.5, 0.04, 0.1, 0, DOOR.transomTop + 0.19, z);
  }
  // Kämpfer zwischen Tür und Oberlicht
  trim(DOOR.w, 0.07, 0.12, 0, DOOR.h + 0.035, 0);
  // Laibungen
  trim(0.02, DOOR.transomTop, 0.12, -DOOR.w / 2 - 0.01, DOOR.transomTop / 2, 0);
  trim(0.02, DOOR.transomTop, 0.12, DOOR.w / 2 + 0.01, DOOR.transomTop / 2, 0);
  // Oberlicht (warm leuchtend, vom Flur aus)
  const tH = DOOR.transomTop - DOOR.h - 0.07;
  const transomTex = T.toTexture(T.transomCanvas());
  const transomOut = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w, tH),
    new THREE.MeshBasicMaterial({ map: transomTex, color: new THREE.Color(1.4, 1.15, 0.9) }));
  transomOut.position.set(0, DOOR.h + 0.07 + tH / 2, 0.01);
  group.add(transomOut);
  const transomIn = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w, tH),
    new THREE.MeshStandardMaterial({ map: transomTex, color: 0x221812, roughness: 0.2 }));
  transomIn.rotation.y = Math.PI;
  transomIn.position.set(0, DOOR.h + 0.07 + tH / 2, -0.01);
  group.add(transomIn);

  // Türblatt mit Scharnier links
  const hinge = new THREE.Group();
  hinge.position.set(-DOOR.w / 2, 0, 0);
  group.add(hinge);
  const leaf = new THREE.Group();
  leaf.position.set(DOOR.w / 2, 0, 0);
  hinge.add(leaf);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(DOOR.w - 0.01, DOOR.h - 0.01, 0.05), woodMat);
  slab.position.y = DOOR.h / 2;
  leaf.add(slab);
  // Kassetten (vier Felder) auf beiden Seiten
  const panels = [
    [-0.24, 1.72, 0.34, 0.82], [0.24, 1.72, 0.34, 0.82],
    [-0.24, 0.62, 0.34, 0.78], [0.24, 0.62, 0.34, 0.78],
  ];
  for (const side of [-1, 1]) {
    for (const [x, y, w, h] of panels) {
      const raised = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), woodMat);
      raised.position.set(x, y, side * 0.03);
      leaf.add(raised);
      const mould = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, h + 0.05, 0.008), woodDarkMat);
      mould.position.set(x, y, side * 0.027);
      leaf.add(mould);
    }
    // Messingknauf + Schlüsselschild auf dem Rahmenfries rechts neben den Kassetten (Leisten enden bei x 0.435)
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), brassMat);
    knob.position.set(0.49, 1.0, side * 0.08);
    leaf.add(knob);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.05, 10), brassMat);
    neck.rotation.x = Math.PI / 2;
    neck.position.set(0.49, 1.0, side * 0.05);
    leaf.add(neck);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.006), brassMat);
    plate.position.set(0.49, 0.96, side * 0.028);
    leaf.add(plate);
  }
  // Schlüsselloch leuchtet auf der Flurseite
  const keyhole = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.03), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.8, 0.8) }));
  keyhole.position.set(0.49, 0.92, 0.0325);
  leaf.add(keyhole);
  // Lichtspalt unter der Tür (Flurseite)
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w - 0.04, 0.012), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.9) }));
  gap.position.set(0, 0.006, 0.03);
  group.add(gap);
  // Lichtschein auf dem Flurboden
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.5), new THREE.MeshBasicMaterial({
    map: T.toTexture(T.glowCanvas(), { srgb: false }), color: 0xff9a4a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(0, 0.004, 0.2);
  group.add(spill);

  // Türblatt schwingt, Lichtspalt und Schein ändern sich: nicht zusammenfassen
  for (const o of [hinge, gap, spill, keyhole]) o.userData.dynamic = true;
  return {
    group, hinge, leaf, gap, spill, keyhole,
    setOpen(k) {
      hinge.rotation.y = k * 1.7;
      gap.material.opacity = 1 - k;
      gap.visible = k < 0.05;
      keyhole.visible = k < 0.05;
      spill.scale.set(1 + k * 0.5, 1 + k * 4, 1);
      spill.position.z = 0.2 + k * 0.9;
      spill.material.opacity = 0.35 + k * 0.25;
    },
  };
}

function buildHallway({ wallMat, floorMat, woodDarkMat, brassMat, candleMat }) {
  const group = new THREE.Group();
  const updaters = [];
  const z0 = DOOR.z, z1 = DOOR.z + 5.2, hw = 1.05, h = 3.0;
  const len = z1 - z0, cz = (z0 + z1) / 2;
  const darkWall = wallMat.clone();
  darkWall.color = new THREE.Color(0.65, 0.6, 0.55);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, len), floorMat);
  fl.rotation.x = -Math.PI / 2;
  fl.position.set(0, 0, cz);
  group.add(fl);
  const ce = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, len), new THREE.MeshStandardMaterial({ color: 0x1c1510, roughness: 1 }));
  ce.rotation.x = Math.PI / 2;
  ce.position.set(0, h, cz);
  group.add(ce);
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(len, h), darkWall);
    w.rotation.y = -sx * Math.PI / 2;
    w.position.set(sx * hw, h / 2, cz);
    group.add(w);
    const wain = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.95, len), woodDarkMat);
    wain.position.set(sx * (hw - 0.015), 0.475, cz);
    group.add(wain);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, len), woodDarkMat);
    rail.position.set(sx * (hw - 0.025), 0.97, cz);
    group.add(rail);
  }
  const end = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, h), darkWall);
  end.rotation.y = Math.PI;
  end.position.set(0, h / 2, z1);
  group.add(end);
  // Läufer
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(0.9, len - 0.4), new THREE.MeshStandardMaterial({ color: 0x4a1015, roughness: 1 }));
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0, 0.005, cz + 0.1);
  group.add(runner);
  const runnerEdge = new THREE.Mesh(new THREE.PlaneGeometry(0.98, len - 0.32), new THREE.MeshStandardMaterial({ color: 0x8a6a2c, roughness: 1 }));
  runnerEdge.rotation.x = -Math.PI / 2;
  runnerEdge.position.set(0, 0.004, cz + 0.1);
  group.add(runnerEdge);
  // Wandleuchter mit Kerzen links und rechts
  for (const sx of [-1, 1]) {
    const sconce = new THREE.Group();
    sconce.position.set(sx * (hw - 0.02), 1.7, z0 + 1.0);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.1), brassMat);
    sconce.add(plate);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), brassMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(-sx * 0.07, -0.04, 0);
    sconce.add(arm);
    const cs = candlestick(brassMat, candleMat, 0.03, 0.12, sx + 3);
    cs.group.position.set(-sx * 0.14, -0.06, 0);
    sconce.add(cs.group);
    group.add(sconce);
  }
  const hallLight = new THREE.PointLight(0xffa458, 2.2, 0, 2);
  hallLight.position.set(0, 1.95, z0 + 1.0);
  group.add(hallLight);
  updaters.push((dt, t) => {
    if (hallLight.parent !== group) return; // dient drinnen als Handlicht (main.js)
    hallLight.intensity = 2.2 * (0.92 + 0.08 * Math.sin(t * 11.0) * Math.sin(t * 4.3));
  });
  // Licht aus dem Raum, das durch Oberlicht und Spalt fällt
  const doorGlow = new THREE.PointLight(0xff9040, 0.9, 0, 2);
  doorGlow.position.set(0, 2.5, z0 + 0.4);
  group.add(doorGlow);
  return { group, updaters, doorGlow, hallLight };
}

function buildTable({ woodMat, brassMat, goldMat, candleMat, glowTex, guestName }) {
  const group = new THREE.Group();
  const updaters = [];
  group.position.set(TABLE.x, 0, TABLE.z);
  // Säulenfuß
  const pedestal = new THREE.Mesh(new THREE.LatheGeometry([
    [0, 0.0], [0.34, 0.0], [0.36, 0.03], [0.2, 0.08], [0.1, 0.14], [0.08, 0.3], [0.11, 0.42], [0.07, 0.55], [0.12, 0.66], [0.14, 0.72], [0, 0.72],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 28), woodMat);
  group.add(pedestal);
  // Tischplatte
  const top = new THREE.Mesh(new THREE.CylinderGeometry(TABLE.r, TABLE.r, 0.04, 48), woodMat);
  top.position.y = TABLE.h - 0.02;
  group.add(top);
  // Tischdecke: liegt auf, rundet sich über die Tischkante und fällt in Falten bis knapp über den Boden
  const clothCanvas = T.tableclothTexture();
  const weave = T.weaveCanvas();
  const clothSheen = T.grayFrom(clothCanvas, { invert: true, lo: 0.55, hi: 0.95, blur: 1 });
  const linen = (rep, weaveRep) => ({
    map: T.toTexture(clothCanvas, { repeat: rep }),
    roughness: 1, roughnessMap: T.toTexture(clothSheen, { srgb: false, repeat: rep }),
    bumpMap: T.toTexture(weave, { srgb: false, repeat: weaveRep }), bumpScale: 0.25,
    sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xfff6e4),
  });
  const clothMat = new THREE.MeshPhysicalMaterial({ ...linen([8, 2.2], [420, 60]), side: THREE.DoubleSide });
  const CLOTH_Y = TABLE.h + 0.0015;
  const clothTop = new THREE.Mesh(new THREE.CircleGeometry(TABLE.r, 96), new THREE.MeshPhysicalMaterial(linen([3, 3], [130, 130])));
  clothTop.userData.noContact = true;
  clothTop.rotation.x = -Math.PI / 2;
  clothTop.position.y = CLOTH_Y;
  group.add(clothTop);
  {
    const R = TABLE.r, h = CLOTH_Y, bottom = 0.07;
    const prof = [[R, h], [R + 0.01, h - 0.0015], [R + 0.018, h - 0.006], [R + 0.023, h - 0.014], [R + 0.025, h - 0.026], [R + 0.026, h - 0.04]];
    const N = 18;
    for (let k = 1; k <= N; k++) {
      const t = k / N;
      prof.push([R + 0.026 + 0.065 * Math.pow(t, 1.5), h - 0.04 - (h - 0.04 - bottom) * t]);
    }
    const skirtGeo = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 220);
    const fold = (a) => {
      // unregelmäßige Bahnen: breite Wellen, darin schmalere Kniffe
      const f = 0.55 * Math.sin(a * 13 + 0.4 + 0.6 * Math.sin(a * 3 + 1.0)) + 0.3 * Math.sin(a * 21 + 2.1) + 0.2 * Math.sin(a * 7 + 1.1) + 0.12 * Math.sin(a * 34 + 0.7);
      return Math.sign(f) * Math.pow(Math.abs(f), 0.7);
    };
    const p = skirtGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(z, x);
      // Falten setzen erst unterhalb der Kante ein und werden nach unten tiefer
      const k = Math.min(1, Math.max(0, (h - 0.03 - y) / (h - 0.03 - bottom)));
      const r = Math.hypot(x, z) + fold(a) * 0.042 * Math.pow(k, 0.65);
      p.setX(i, Math.cos(a) * r);
      p.setZ(i, Math.sin(a) * r);
      if (y < bottom + 0.001) p.setY(i, y + fold(a + 0.3) * 0.016);
    }
    skirtGeo.computeVertexNormals();
    // Saum: umgeschlagene Kante mit zwei feinen Ziernähten knapp über dem unteren Rand
    clothMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vHem;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvHem = uv.y;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vHem;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          float hemW = fwidth(vHem);
          float hemEdge = smoothstep(0.925, 0.93, vHem);
          float seam = 1.0 - (1.0 - smoothstep(0.0, hemW * 1.5, abs(vHem - 0.93))) * 0.35
                     - (1.0 - smoothstep(0.0, hemW * 1.5, abs(vHem - 0.975))) * 0.25;
          diffuseColor.rgb *= seam * (1.0 - 0.06 * hemEdge);`);
    };
    clothMat.customProgramCacheKey = () => 'clothHem';
    group.add(new THREE.Mesh(skirtGeo, clothMat));
  }
  // Tischläufer aus Samt mit Goldborte (quer), endet mit Spitzen innerhalb der Tischplatte
  {
    const RZ = -0.25, halfW = 0.17;
    const chord = Math.sqrt(TABLE.r * TABLE.r - (Math.abs(RZ) + halfW) ** 2);
    const tipX = chord - 0.03, shoulder = tipX - 0.13;
    const runnerShape = (inset) => {
      const w = halfW - inset, sx = shoulder - inset * 0.4, tx = tipX - inset * 2.2;
      const sh = new THREE.Shape();
      sh.moveTo(-tx, 0); sh.lineTo(-sx, -w); sh.lineTo(sx, -w); sh.lineTo(tx, 0); sh.lineTo(sx, w); sh.lineTo(-sx, w); sh.closePath();
      return sh;
    };
    const flat = (shape, depth) => {
      const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.0015, bevelSegments: 1 });
      g.rotateX(Math.PI / 2);
      return g;
    };
    const border = new THREE.Mesh(flat(runnerShape(0), 0.002), goldMat);
    border.position.set(0, TABLE.h + 0.006, RZ);
    border.userData.noContact = true;
    group.add(border);
    const velvet = new THREE.Mesh(flat(runnerShape(0.014), 0.002), new THREE.MeshPhysicalMaterial({
      color: 0x5a0d14, roughness: 0.7, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xc04050),
    }));
    velvet.position.set(0, TABLE.h + 0.0068, RZ);
    velvet.userData.noContact = true;
    group.add(velvet);
    // Quasten an den Spitzen
    const tasselMat = new THREE.MeshStandardMaterial({ color: 0xc9a050, metalness: 0.55, roughness: 0.45 });
    for (const sx of [-1, 1]) {
      const t = new THREE.Group();
      t.position.set(sx * (tipX + 0.004), TABLE.h + 0.006, RZ);
      t.rotation.y = sx > 0 ? 0 : Math.PI;
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 8), tasselMat);
      knob.scale.set(1, 0.55, 1);
      knob.position.set(0.008, 0.002, 0);
      t.add(knob);
      const fringe = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.04, 12, 1, true), tasselMat);
      fringe.rotation.z = Math.PI / 2;
      fringe.scale.set(1, 1, 0.45);
      fringe.position.set(0.03, 0.0015, 0);
      t.add(fringe);
      group.add(t);
    }
  }

  // Gedecke
  const porcelain = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.25 });
  const plateProfile = [[0, 0.001], [0.1, 0.001], [0.103, 0], [0.106, 0.004], [0.12, 0.012], [0.155, 0.018], [0.16, 0.02], [0.155, 0.022], [0.12, 0.015], [0.1, 0.009], [0, 0.009]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const plateGeo = new THREE.LatheGeometry(plateProfile, 64);
  const goldRim = new THREE.TorusGeometry(0.152, 0.0025, 4, 64);
  const silver = silverMaterial();
  const ivory = new THREE.MeshStandardMaterial({ color: 0xe8dfc8, roughness: 0.35 });
  // Glas: Innen- und Außenseite getrennt zeichnen, damit sich nichts flackernd überlagert
  // Glas hat kaum Eigenfarbe: fast nur Spiegelungen und Glanzlichter
  // Fresnel: an den Rändern (streifender Blick) wird Glas dichter und heller – so liest man die Form
  const glassProps = { color: 0x1a1a1e, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.6 };
  const withFresnel = (mat, edge, tint) => {
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
        float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
        gl_FragColor.a = clamp(gl_FragColor.a + fres * ${edge.toFixed(2)}, 0.0, 0.95);
        gl_FragColor.rgb += fres * vec3(${tint});`);
    };
    mat.customProgramCacheKey = () => 'glass' + edge;
    return mat;
  };
  const glassBack = withFresnel(new THREE.MeshStandardMaterial({ ...glassProps, opacity: 0.2, side: THREE.BackSide }), 0.35, '0.05, 0.045, 0.04');
  const glassFront = withFresnel(new THREE.MeshStandardMaterial({ ...glassProps, opacity: 0.3, side: THREE.FrontSide }), 0.6, '0.16, 0.14, 0.12');
  const glassGeo = new THREE.LatheGeometry([
    [0.0, 0.0012], [0.03, 0.0012], [0.035, 0.0], [0.036, 0.003], [0.03, 0.005], [0.008, 0.009], [0.0045, 0.014], [0.0038, 0.07], [0.0045, 0.085],
    [0.008, 0.095], [0.022, 0.104], [0.032, 0.118], [0.037, 0.14], [0.037, 0.165], [0.033, 0.2],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 40);
  // Wein: Oberfläche und Körper innerhalb des Kelchs
  const wineGeo = new THREE.LatheGeometry([[0, 0.097], [0.008, 0.098], [0.02, 0.105], [0.03, 0.118], [0.0345, 0.135], [0, 0.135]].map(([x, y]) => new THREE.Vector2(x, y)), 32);
  const wineMat = new THREE.MeshStandardMaterial({ color: 0x5a0614, roughness: 0.06, transparent: true, opacity: 0.93, depthWrite: false });
  const PLACE_Y = CLOTH_Y + 0.0015;
  // Stoffserviette in Weinrot, längs gefaltet und von einem Messingring in der Mitte gerafft
  const napkinMat = new THREE.MeshPhysicalMaterial({
    color: 0x6e1420, roughness: 0.85, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xd07080),
    bumpMap: T.toTexture(weave, { srgb: false, repeat: [24, 40] }), bumpScale: 0.2,
  });
  const NAP = { w: 0.085, h: 0.014, l: 0.16 };
  const napkinGeo = new THREE.BoxGeometry(NAP.w, NAP.h, NAP.l, 8, 2, 16);
  {
    const np = napkinGeo.attributes.position;
    for (let i = 0; i < np.count; i++) {
      const x = np.getX(i), y = np.getY(i), z = np.getZ(i);
      const pinch = Math.exp(-((z / 0.03) ** 2)); // im Ring schmaler und höher zusammengerafft
      const round = 1 - (2 * x / NAP.w) ** 2; // Stoff wölbt sich zur Mitte
      np.setX(i, x * (1 - 0.34 * pinch));
      np.setY(i, (y + NAP.h / 2) * (1 + 0.45 * pinch) * (0.55 + 0.45 * round));
    }
    napkinGeo.computeVertexNormals();
  }
  const napkinRingGeo = new THREE.TorusGeometry(0.032, 0.0035, 8, 40);
  const napkin = () => {
    const n = new THREE.Group();
    n.add(new THREE.Mesh(napkinGeo, napkinMat));
    const ring = new THREE.Mesh(napkinRingGeo, brassMat);
    ring.scale.set(1, 0.32, 1);
    ring.position.y = 0.0115;
    n.add(ring);
    return n;
  };
  const place = (x, z, rot, withWine) => {
    const g = new THREE.Group();
    g.position.set(x, PLACE_Y, z);
    g.rotation.y = rot;
    const plate = new THREE.Mesh(plateGeo, porcelain);
    g.add(plate);
    const rim = new THREE.Mesh(goldRim, goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.0185;
    g.add(rim);
    g.add(cutlerySet(silver, ivory));
    if (withWine) {
      const w = new THREE.Mesh(wineGeo, wineMat);
      w.position.set(0.17, 0, -0.21);
      w.renderOrder = 5;
      g.add(w);
    }
    for (const [mat, order] of [[glassBack, 4], [glassFront, 6]]) {
      const gl = new THREE.Mesh(glassGeo, mat);
      gl.position.set(0.17, 0, -0.21);
      gl.renderOrder = order;
      g.add(gl);
    }
    group.add(g);
    return g;
  };
  const myPlace = place(0, 0.38, 0, false);
  // Seitliche Gedecke neben (nicht auf) dem Tischläufer
  // Gast links schaut nach +x (zur Tischmitte), Gast rechts nach -x: das Gedeck ist so gedreht,
  // dass seine Vorderkante (lokal +z) zum Gast zeigt, Glas und Dessertlöffel zur Tischmitte
  // Ihre Servietten liegen schräg auf dem Teller, die des Gastes links neben der Gabel
  for (const sx of [-1, 1]) {
    const pl = place(sx * 0.5, 0.16, sx * Math.PI / 2, true);
    const n = napkin();
    n.position.y = 0.0095;
    n.rotation.y = 0.55 * sx;
    pl.add(n);
  }
  const myNapkin = napkin();
  myNapkin.position.set(-0.3, 0, 0.1);
  myPlace.add(myNapkin);
  // Tischkarte mit dem Namen des Gastes, als Zelt gefaltet, oberhalb des Tellers
  {
    const card = new THREE.Group();
    const CW = 0.092, CH = 0.051, lean = 0.46, foot = Math.sin(lean) * CH;
    const panel = new THREE.PlaneGeometry(CW, CH);
    panel.translate(0, CH / 2, 0);
    // Die Kerzen stehen hinter der Karte: ein wenig Eigenleuchten ersetzt das durchscheinende Gegenlicht
    const cardTex = T.toTexture(T.placeCardCanvas(guestName));
    const front = new THREE.Mesh(panel, new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.8, emissive: 0xffd9a8, emissiveMap: cardTex, emissiveIntensity: 0.22 }));
    front.position.z = foot;
    front.rotation.x = -lean;
    const back = new THREE.Mesh(panel, new THREE.MeshStandardMaterial({ color: 0xe6dac0, roughness: 0.85 }));
    back.position.z = -foot;
    back.rotation.set(lean, Math.PI, 0);
    card.add(front, back);
    card.position.set(-0.085, 0.0005, -0.2);
    card.rotation.y = 0.12;
    myPlace.add(card);
  }

  // Kerzenleuchter und Gesteck auf dem Tisch
  const tableCandles = [];
  for (const [x, z, h] of [[-0.36, -0.36, 0.22], [0.36, -0.36, 0.22]]) {
    const c = candlestick(brassMat, candleMat, h, 0.17, x + z);
    c.group.position.set(x, TABLE.h + 0.004, z);
    group.add(c.group);
    tableCandles.push(c);
  }
  const centerPts = [];
  for (let i = 0; i <= 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    centerPts.push(new THREE.Vector3(Math.cos(a) * 0.15, TABLE.h + 0.02, -0.36 + Math.sin(a) * 0.08));
  }
  const center = greenery(centerPts, { count: 420, radius: 0.06, seed: 9, scale: 0.55 });
  group.add(center);
  // Tannenzapfen + goldene Kugeln im Gesteck
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.9 });
  for (const [x, z] of [[-0.12, -0.3], [0.13, -0.42], [0.05, -0.29]]) {
    const pc = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), coneMat);
    pc.scale.set(1, 1.4, 1);
    pc.position.set(x, TABLE.h + 0.03, z);
    pc.rotation.z = 1.2;
    group.add(pc);
  }
  for (const [x, z] of [[0.16, -0.32], [-0.14, -0.43], [0.0, -0.27]]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), goldMat);
    b.position.set(x, TABLE.h + 0.035, z);
    group.add(b);
  }
  // Kerzenlicht über dem Tisch
  const candleLight = new THREE.PointLight(0xffa04a, 1.1, 0, 2);
  candleLight.position.set(0, TABLE.h + 0.75, -0.2);
  group.add(candleLight);
  updaters.push((dt, t) => {
    const f = 0.9 + 0.06 * Math.sin(t * 13.0) * Math.sin(t * 5.7) + 0.04 * Math.sin(t * 29.0);
    candleLight.intensity = 1.1 * f;
  });
  // Lichterkette im Gesteck
  const fl = centerPts.filter((_, i) => i % 2 === 0).map((p, i) => ({ p: p.clone().add(new THREE.Vector3(0, 0.03, 0)).applyMatrix4(new THREE.Matrix4().makeTranslation(TABLE.x, 0, TABLE.z)), color: warmColor(i), size: 0.75 }));
  const lights = createFairyLights(fl, { size: 1 });

  return { group, updaters, myPlace, lights, platePos: new THREE.Vector3(TABLE.x, TABLE.h + 0.023, TABLE.z + 0.38) };
}
