import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cheapVariant, materialSwitch } from '../src/cheapMaterials.js';

test('matte, nichtmetallische Flächen werden Lambert, Glänzendes bleibt', () => {
  const wall = new THREE.MeshStandardMaterial({ color: 0x804020, roughness: 0.9 });
  const brass = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.9 });
  const china = new THREE.MeshStandardMaterial({ roughness: 0.3 });
  assert.ok(cheapVariant(wall).isMeshLambertMaterial);
  assert.equal(cheapVariant(brass), null);
  assert.equal(cheapVariant(china), null);
  assert.equal(cheapVariant(new THREE.MeshBasicMaterial()), null);
  const wallpaper = new THREE.MeshStandardMaterial({ roughness: 1, roughnessMap: new THREE.Texture() });
  assert.equal(cheapVariant(wallpaper), null, 'Muster aus Glanz bleibt');
});

test('keepStandard: matte Fläche im starken Licht bleibt Standard', () => {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  m.userData.keepStandard = true;
  assert.equal(cheapVariant(m), null);
});

test('glänzendes Physical-Material wird Standard ohne Klarlack', () => {
  const seal = new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.5 });
  const v = cheapVariant(seal);
  assert.ok(v.isMeshStandardMaterial && !v.isMeshPhysicalMaterial);
  assert.equal(v.roughness, 0.4);
  const velvet = new THREE.MeshPhysicalMaterial({ roughness: 0.82, sheen: 1 });
  assert.ok(cheapVariant(velvet).isMeshLambertMaterial);
});

test('Laufzeitänderungen am Original wirken auch in der Variante und umgekehrt', () => {
  const tex = new THREE.Texture();
  const m = new THREE.MeshStandardMaterial({ roughness: 1, map: tex, transparent: true, side: THREE.DoubleSide });
  let patched = 0;
  m.onBeforeCompile = () => { patched++; };
  m.customProgramCacheKey = () => 'patch';
  const v = cheapVariant(m);
  assert.equal(v.map, tex);
  assert.equal(v.side, THREE.DoubleSide);
  const shader = { uniforms: {}, fragmentShader: '#include <lights_lambert_fragment>' };
  v.onBeforeCompile(shader);
  assert.equal(patched, 1, 'eigene Shader-Ergänzung läuft mit');
  assert.ok(shader.uniforms.uMatteSheen && shader.fragmentShader.includes('uMatteSheen'));
  assert.match(v.customProgramCacheKey(), /^patch\|/);
  m.emissiveIntensity = 2.5;
  m.color.setRGB(0.1, 0.2, 0.3);
  assert.equal(v.emissiveIntensity, 2.5);
  assert.equal(v.color.g, 0.2);
  v.opacity = 0.4;
  assert.equal(m.opacity, 0.4);
});

test('Umschalter tauscht geteilte Materialien einmal und stellt sie wieder her', () => {
  const scene = new THREE.Scene();
  const cloth = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 1 });
  const g = new THREE.BoxGeometry();
  const a = new THREE.Mesh(g, cloth), b = new THREE.Mesh(g, cloth), c = new THREE.Mesh(g, gold);
  scene.add(a, b, c);
  const sw = materialSwitch(scene);
  assert.equal(sw.count, 2);
  sw.set(true);
  assert.ok(a.material.isMeshLambertMaterial);
  assert.equal(a.material, b.material);
  assert.equal(c.material, gold);
  sw.set(false);
  assert.equal(a.material, cloth);
  assert.equal(b.material, cloth);
});

test('nachträglich erfasste Meshes bekommen sofort die Variante und teilen sie', () => {
  const scene = new THREE.Scene();
  const paper = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const g = new THREE.BoxGeometry();
  const early = new THREE.Mesh(g, paper);
  scene.add(early);
  const sw = materialSwitch(scene);
  sw.set(true);
  const book = new THREE.Group();
  const late = new THREE.Mesh(g, paper);
  const own = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.95 }));
  book.add(late, own);
  sw.add(book);
  assert.ok(late.material.isMeshLambertMaterial, 'gleich in der günstigen Variante');
  assert.equal(late.material, early.material, 'dieselbe Variante wie das früh erfasste Mesh');
  assert.ok(own.material.isMeshLambertMaterial);
  assert.equal(sw.count, 3);
  sw.set(false);
  assert.equal(late.material, paper, 'set() schaltet auch nachträglich Erfasstes um');
  assert.ok(own.material.isMeshStandardMaterial);
  sw.add(book);
  assert.equal(sw.count, 3, 'doppelt Hinzugefügtes zählt nur einmal');
});
