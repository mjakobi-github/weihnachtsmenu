// Vorberechnetes Licht für die Nebenlichter (Fülllicht des Feuers, Lampe, Türschein, Kerzenschein
// an Anrichte und Pianino). Jedes echte Punktlicht kostet in jedem Bildpunkt jedes beleuchteten
// Materials; auf schwachen Grafikkarten ist das der größte Posten. Diese Lichter stehen fest und
// ändern nur ihre Helligkeit. Ihr diffuses Licht wird deshalb einmal je Eckpunkt der festen
// Geometrie berechnet und im Shader nur noch addiert, geregelt über zwei gemeinsame Faktoren
// (Feuer und übrige), die dem Flackern der echten Lichter folgen. Glanzlichter entfallen.
// Die Geometrie bleibt, wie sie ist: Diese Lichter sind schwach und weich genug, dass auch große
// Flächen mit wenigen Eckpunkten kaum anders aussehen; feiner unterteilte Wände und Böden kosteten
// auf schwachen Kachel-Grafikkarten in jedem Bild mehr, als die echten Lichter dort sparen.
import * as THREE from 'three';

// Faktoren für alle Materialien gemeinsam; 0, solange die echten Lichter brennen
export const bakedUniforms = {
  uBakeFire: { value: 0 },
  uBakeSide: { value: 0 },
};

const ATTRS = ['bakedFire', 'bakedSide'];

const isLit = (m) => !!m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);

// Beleuchtungsstärke eines Punktlichts wie in three.js (getDistanceAttenuation, RE_Direct):
// Farbe × Stärke × Abstandsabfall × max(N·L, 0). Licht = { position, color, intensity, distance, decay }
export function irradiance(out, p, n, lights) {
  out.set(0, 0, 0);
  for (const l of lights) {
    const dx = l.position.x - p.x, dy = l.position.y - p.y, dz = l.position.z - p.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < 1e-12) continue;
    const ndl = n.x * dx + n.y * dy + n.z * dz;
    if (ndl <= 0) continue;
    const d = Math.sqrt(d2);
    let f = 1 / Math.max(l.decay === 2 ? d2 : Math.pow(d, l.decay), 0.01);
    f /= d; // N·L mit normiertem L
    if (l.distance > 0) {
      const q = Math.min(Math.max(1 - Math.pow(d / l.distance, 4), 0), 1);
      f *= q * q;
    }
    const k = l.intensity * f * ndl; // ndl hier noch nicht durch d geteilt, siehe f
    out.x += l.color.r * k; out.y += l.color.g * k; out.z += l.color.b * k;
  }
  return out;
}

// Licht in die festen Teile backen. lights: { fire: [PointLight], side: [PointLight] }.
// isStatic(mesh): bewegt sich das Teil nie? Bewegliche bekommen Nullen (sonst wanderte das
// gebackene Licht mit ihnen). Liefert eine Funktion, die die Faktoren je Bild nachführt.
export function bakeLights(scene, lights, { isStatic }) {
  scene.updateMatrixWorld(true);
  const snap = (ls) => ls.map((l) => ({
    light: l,
    position: l.getWorldPosition(new THREE.Vector3()),
    color: l.color.clone(), intensity: l.intensity, distance: l.distance, decay: l.decay,
  }));
  const groups = { bakedFire: snap(lights.fire), bakedSide: snap(lights.side) };
  const stats = { meshes: 0, vertices: 0 };

  // Wie oft wird jede Geometrie benutzt? Geteilte werden vor dem Backen kopiert.
  const users = new Map();
  scene.traverse((o) => { if (o.isMesh && o.geometry) users.set(o.geometry, (users.get(o.geometry) || 0) + 1); });

  const materials = new Set();
  const p = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes.position) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    if (!ms.some(isLit)) return;
    ms.filter(isLit).forEach((m) => materials.add(m));
    const bake = isStatic(o) && !o.isInstancedMesh && !o.isSkinnedMesh && !!o.geometry.attributes.normal;
    if (!bake) { zeroAttributes(o.geometry); return; }
    let geo = o.geometry;
    if (users.get(geo) > 1) { users.set(geo, users.get(geo) - 1); geo = o.geometry = geo.clone(); }
    nm.getNormalMatrix(o.matrixWorld);
    stats.meshes++; stats.vertices += geo.attributes.position.count;
    const pos = geo.attributes.position, nor = geo.attributes.normal, count = pos.count;
    const fire = new Float32Array(count * 3), side = new Float32Array(count * 3);
    const m = o.matrixWorld.elements, q = nm.elements;
    for (let i = 0; i < count; i++) {
      // Lage und Normale in Weltkoordinaten (wie applyMatrix4 / applyMatrix3)
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const w = 1 / (m[3] * x + m[7] * y + m[11] * z + m[15]);
      p.set((m[0] * x + m[4] * y + m[8] * z + m[12]) * w, (m[1] * x + m[5] * y + m[9] * z + m[13]) * w, (m[2] * x + m[6] * y + m[10] * z + m[14]) * w);
      const a = nor.getX(i), b = nor.getY(i), c = nor.getZ(i);
      n.set(q[0] * a + q[3] * b + q[6] * c, q[1] * a + q[4] * b + q[7] * c, q[2] * a + q[5] * b + q[8] * c).normalize();
      irradiance(e, p, n, groups.bakedFire);
      fire[i * 3] = e.x; fire[i * 3 + 1] = e.y; fire[i * 3 + 2] = e.z;
      irradiance(e, p, n, groups.bakedSide);
      side[i * 3] = e.x; side[i * 3 + 1] = e.y; side[i * 3 + 2] = e.z;
    }
    geo.setAttribute('bakedFire', new THREE.BufferAttribute(fire, 3));
    geo.setAttribute('bakedSide', new THREE.BufferAttribute(side, 3));
  });
  for (const m of materials) patchMaterial(m);

  const ratio = (g) => g.reduce((sum, s) => sum + (s.intensity > 0 ? s.light.intensity / s.intensity : 0), 0) / Math.max(1, g.length);
  // je Bild: on = gebackenes Licht statt der echten Lichter
  const update = (on) => {
    bakedUniforms.uBakeFire.value = on ? ratio(groups.bakedFire) : 0;
    bakedUniforms.uBakeSide.value = on ? ratio(groups.bakedSide) : 0;
  };
  update.stats = stats;
  return update;
}

// Teile, deren Material gebackenes Licht liest, brauchen die Attribute auch ohne Licht darin
// (fehlt ein Attribut, liest WebGL einen zufällig zuletzt gesetzten Festwert)
export function ensureBakedAttributes(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes.position) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    if (ms.some((m) => m?.userData.bakedLight)) zeroAttributes(o.geometry);
  });
}

function zeroAttributes(geo) {
  for (const name of ATTRS) {
    if (!geo.attributes[name]) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
  }
}

// Shader-Ergänzung: Eckpunktwerte × Faktor als zusätzliches diffuses Licht
export function patchMaterial(m) {
  if (m.userData.bakedLight) return;
  m.userData.bakedLight = true;
  const prev = m.onBeforeCompile;
  // Der übliche Schlüssel ist der Quelltext von onBeforeCompile; er muss vom Original kommen,
  // sonst teilten sich verschieden ergänzte Materialien ein Programm
  const prevKey = m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey
    ? ((k) => () => k)(prev.toString())
    : m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r);
    Object.assign(s.uniforms, bakedUniforms);
    s.vertexShader = 'attribute vec3 bakedFire;\nattribute vec3 bakedSide;\nuniform float uBakeFire;\nuniform float uBakeSide;\nvarying vec3 vBaked;\n'
      + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBaked = bakedFire * uBakeFire + bakedSide * uBakeSide;');
    s.fragmentShader = 'varying vec3 vBaked;\n' + s.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.directDiffuse += vBaked * BRDF_Lambert( material.diffuseColor );');
  };
  m.customProgramCacheKey = () => `${prevKey.call(m)}|baked`;
  m.needsUpdate = true;
}
