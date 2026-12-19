import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { irradiance, bakeLights, ensureBakedAttributes, bakedUniforms } from '../src/bakedLights.js';

const light = (x, y, z, intensity = 1, distance = 0) => {
  const l = new THREE.PointLight(0xffffff, intensity, distance, 2);
  l.position.set(x, y, z);
  return l;
};

test('Beleuchtungsstärke wie three.js: Abstand², Einfallswinkel, Rückseite dunkel', () => {
  const e = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  irradiance(e, new THREE.Vector3(0, 0, 0), up, [{ position: new THREE.Vector3(0, 2, 0), color: new THREE.Color(1, 1, 1), intensity: 4, distance: 0, decay: 2 }]);
  assert.ok(Math.abs(e.x - 1) < 1e-9, String(e.x));
  // 45°: um cos 45° schwächer, Abstand √2·√2 = 2 → 4 / 2 · 0,707
  irradiance(e, new THREE.Vector3(0, 0, 0), up, [{ position: new THREE.Vector3(1, 1, 0), color: new THREE.Color(1, 1, 1), intensity: 4, distance: 0, decay: 2 }]);
  assert.ok(Math.abs(e.x - 2 * Math.SQRT1_2) < 1e-9, String(e.x));
  irradiance(e, new THREE.Vector3(0, 0, 0), up, [{ position: new THREE.Vector3(0, -1, 0), color: new THREE.Color(1, 1, 1), intensity: 4, distance: 0, decay: 2 }]);
  assert.equal(e.x, 0);
  // Reichweite: dahinter nichts
  irradiance(e, new THREE.Vector3(0, 0, 0), up, [{ position: new THREE.Vector3(0, 3, 0), color: new THREE.Color(1, 1, 1), intensity: 4, distance: 2.5, decay: 2 }]);
  assert.equal(e.x, 0);
});

function scene() {
  const s = new THREE.Scene();
  const lit = new THREE.MeshStandardMaterial();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), lit);
  floor.rotation.x = -Math.PI / 2;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.1), lit);
  door.userData.dynamic = true;
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
  const fire = light(0, 1, 0, 6), lamp = light(1, 1, 1, 2);
  s.add(floor, door, glow, fire, lamp);
  return { s, floor, door, glow, fire, lamp, lit };
}

test('Backen: feste Teile bekommen Licht, bewegliche Nullen, Geometrie bleibt gleich groß', () => {
  const { s, floor, door, glow, fire, lamp } = scene();
  const n = floor.geometry.attributes.position.count;
  bakeLights(s, { fire: [fire], side: [lamp] }, { isStatic: (o) => !o.userData.dynamic });
  const f = floor.geometry.attributes;
  assert.ok(f.bakedFire && f.bakedSide);
  assert.equal(f.position.count, n);
  // Ecken (±2, 0, ±2), Feuer 1 m über der Mitte: 6 / 3² · cos = 6 / 9 · 1/3 ≈ 0,22
  assert.ok(Math.abs(Math.max(...f.bakedFire.array) - 6 / 27) < 1e-4, 'Feuer hellt den Boden auf');
  assert.ok(door.geometry.attributes.bakedFire.array.every((v) => v === 0));
  assert.equal(glow.geometry.attributes.bakedFire, undefined);
});

test('Backen: geteilte Geometrie wird je festem Teil kopiert, der letzte behält das Original', () => {
  const s = new THREE.Scene();
  const geo = new THREE.BoxGeometry();
  const m = new THREE.MeshStandardMaterial();
  const a = new THREE.Mesh(geo, m), b = new THREE.Mesh(geo, m);
  a.position.x = -2; b.position.x = 2;
  s.add(a, b, light(-2, 1, 0, 3));
  bakeLights(s, { fire: [s.children[2]], side: [] }, { isStatic: () => true });
  assert.notEqual(a.geometry, b.geometry);
  assert.ok(a.geometry === geo || b.geometry === geo);
  // das Licht steht links: a ist heller als b
  const sum = (g) => g.attributes.bakedFire.array.reduce((x, y) => x + y, 0);
  assert.ok(sum(a.geometry) > sum(b.geometry) * 2);
});

test('Faktoren folgen dem Flackern und sind 0, solange die echten Lichter brennen', () => {
  const { s, fire, lamp } = scene();
  const update = bakeLights(s, { fire: [fire], side: [lamp] }, { isStatic: () => true });
  update(true);
  assert.equal(bakedUniforms.uBakeFire.value, 1);
  fire.intensity = 3;
  update(true);
  assert.equal(bakedUniforms.uBakeFire.value, 0.5);
  update(false);
  assert.equal(bakedUniforms.uBakeFire.value, 0);
  assert.equal(bakedUniforms.uBakeSide.value, 0);
});

test('Shader-Ergänzung: Schlüssel bleibt je Original verschieden, Attribute auch für Späteres', () => {
  const { s, fire, lamp, lit } = scene();
  const other = new THREE.MeshStandardMaterial();
  other.onBeforeCompile = (sh) => { sh.fragmentShader += '\n// andere Ergänzung'; };
  const extra = new THREE.Mesh(new THREE.BoxGeometry(), other);
  s.add(extra);
  bakeLights(s, { fire: [fire], side: [lamp] }, { isStatic: () => true });
  assert.notEqual(lit.customProgramCacheKey(), other.customProgramCacheKey());
  assert.ok(other.customProgramCacheKey().includes('andere Ergänzung'));
  const sh = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <lights_fragment_end>' };
  lit.onBeforeCompile(sh);
  assert.ok(sh.vertexShader.includes('vBaked = bakedFire'));
  assert.ok(sh.fragmentShader.includes('BRDF_Lambert( material.diffuseColor )'));
  // später hinzugefügt, gleiches Material
  const late = new THREE.Mesh(new THREE.SphereGeometry(), lit);
  s.add(late);
  ensureBakedAttributes(s);
  assert.ok(late.geometry.attributes.bakedSide.array.every((v) => v === 0));
});

