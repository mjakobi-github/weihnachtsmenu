// Unbewegliche Teile mit gleichem Material zu einem Objekt zusammenfassen.
// Der Raum besteht aus über 800 Einzelteilen; jedes kostet pro Bild einen Zeichenaufruf,
// und auf schwächeren Geräten ist schon das Abschicken dieser Aufrufe zu langsam.
// Zusammengefasst wird je Bereich (ein direktes Kind der Szene, z. B. ein Möbelstück),
// damit weiter ausgeblendet wird, was außerhalb des Blickfelds liegt, und das Antippen
// eines Möbels (Strahl gegen dessen Gruppe) weiter funktioniert.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Was sich bewegt oder umschaltet, bleibt einzeln: Teile mit userData.dynamic (auch an einem
// Vorfahren) und alles, was `moved` meldet. Transparentes bleibt einzeln, weil es nach
// Entfernung sortiert gezeichnet wird; eigene Shader (ShaderMaterial) rechnen oft mit
// Objektkoordinaten und bleiben deshalb ebenfalls einzeln.
// Ein Bereich ist { root, shallow, cell }: shallow nimmt nur die direkten Kinder (die Szene
// selbst, an der Wände und Balken einzeln hängen), cell teilt zusätzlich in ein Raster dieser
// Kantenlänge, damit ein zusammengefasstes Objekt nicht quer durch den ganzen Raum reicht.
export function batchStatic(regions, { moved = () => false } = {}) {
  let before = 0, after = 0;
  const dropped = new Set();
  const center = new THREE.Vector3();
  for (const { root: region, shallow = false, cell = 0 } of regions) {
    region.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(region.matrixWorld).invert();
    const buckets = new Map();
    const visit = (o) => {
      if (o === region || !mergeable(o, region, moved)) return;
      let key = bucketKey(o);
      if (cell) {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        center.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld);
        key += `|${Math.floor(center.x / cell)},${Math.floor(center.y / cell)},${Math.floor(center.z / cell)}`;
      }
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(o);
    };
    if (shallow) [...region.children].forEach(visit);
    else region.traverse(visit);
    for (const meshes of buckets.values()) {
      if (meshes.length < 2) continue;
      const geos = meshes.map((m) => bakedGeometry(m, inv));
      const geo = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!geo) continue;
      const first = meshes[0];
      const merged = new THREE.Mesh(geo, first.material);
      merged.castShadow = first.castShadow;
      merged.receiveShadow = first.receiveShadow;
      merged.renderOrder = first.renderOrder;
      merged.frustumCulled = first.frustumCulled;
      merged.name = 'batch';
      region.add(merged);
      for (const m of meshes) { m.removeFromParent(); dropped.add(m.geometry); }
      before += meshes.length;
      after++;
    }
  }
  return { before, after, dropped };
}

// Geometrien freigeben, die nach dem Zusammenfassen niemand mehr benutzt
export function disposeUnused(scene, geometries) {
  const used = new Set();
  scene.traverse((o) => { if (o.geometry) used.add(o.geometry); });
  for (const g of geometries) if (!used.has(g)) g.dispose();
}

function mergeable(o, region, moved) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.name === 'batch') return false;
  const m = o.material;
  if (!m || Array.isArray(m) || m.transparent || m.isShaderMaterial) return false;
  const g = o.geometry;
  // Gruppen der Geometrie (Box, Zylinder …) zählen bei nur einem Material nicht und fallen weg
  if (!g || !g.attributes.position || Object.keys(g.morphAttributes).length) return false;
  if (o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || o.layers.mask !== 1) return false;
  for (let p = o; p; p = p === region ? null : p.parent) {
    if (!p.visible || p.userData.dynamic || moved(p)) return false;
  }
  return true;
}

function bucketKey(o) {
  const g = o.geometry;
  const attrs = Object.keys(g.attributes).sort()
    .map((n) => { const a = g.attributes[n]; return `${n}${a.itemSize}${a.normalized ? 'n' : ''}${a.array.constructor.name}${a.isInterleavedBufferAttribute ? 'i' : ''}`; })
    .join(',');
  return [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, o.frustumCulled, attrs].join('|');
}

// Kopie der Geometrie im Koordinatensystem des Bereichs; immer mit Index, damit sich alles
// zusammenfügen lässt. Gespiegelte Teile (negative Skalierung) bekommen die umgekehrte
// Dreiecksreihenfolge, sonst zeigten ihre Vorderseiten nach innen.
function bakedGeometry(mesh, inv) {
  const g = mesh.geometry.clone();
  g.clearGroups();
  for (const n of Object.keys(g.attributes)) {
    if (g.attributes[n].isInterleavedBufferAttribute) g.setAttribute(n, g.attributes[n].clone());
  }
  if (!g.index) {
    const n = g.attributes.position.count;
    g.setIndex(Array.from({ length: n }, (_, i) => i));
  }
  const m = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
  g.applyMatrix4(m);
  if (m.determinant() < 0) {
    const idx = g.index.array;
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  }
  // Index-Typen angleichen (Uint16 und Uint32 lassen sich nicht zusammenfügen)
  if (!(g.index.array instanceof Uint32Array)) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.index.array), 1));
  return g;
}
