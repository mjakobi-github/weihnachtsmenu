// Günstigere Materialien für schwache Grafikkarten.
// Dort begrenzt die Beleuchtungsrechnung je Bildpunkt die Bildrate. Matte, nichtmetallische
// Flächen (Stoffe, Teppich, Papier, Putz) zeigen kaum Glanz, rechnen mit MeshLambertMaterial
// aber nur einen Bruchteil davon. Die übrigen MeshPhysicalMaterial verlieren Samtschimmer und
// Klarlack und werden zu MeshStandardMaterial. Glänzendes (Messing, Gold, Glas, Porzellan) bleibt.
import * as THREE from 'three';

export const MATTE_ROUGHNESS = 0.7;
export const MATTE_METALNESS = 0.3;

// Ersatz für ein Material oder null, wenn es bleibt, wie es ist
export function cheapVariant(m) {
  if (!m || !m.isMeshStandardMaterial) return null;
  // Mit Rauheits- oder Metall-Textur zeichnet erst der Glanz das Muster (Tapete, Maserung): bleibt
  // userData.keepStandard: Flächen direkt im starken Feuerschein (Ziegel im Feuerraum); die gleichmäßige
  // Aufhellung (MATTE_SHEEN) bliche ihr dunkles Rot dort sichtbar aus
  const matte = m.roughness >= MATTE_ROUGHNESS && m.metalness < MATTE_METALNESS && !m.roughnessMap && !m.metalnessMap
    && !m.userData.keepStandard;
  if (matte) return toLambert(m);
  if (m.isMeshPhysicalMaterial) return toStandard(m);
  return null;
}

// Auch matte Standard-Flächen werfen einen schwachen, farblosen Glanz zurück (einige Prozent des
// einfallenden Lichts, unabhängig von ihrer Farbe). Bei den dunklen Wänden und Hölzern dieses
// Raums ist das ein großer Teil ihrer Helligkeit; Lambert kennt ihn nicht. Er wird hier als
// gleichmäßige Aufhellung der Grundfarbe nachgebildet.
export const MATTE_SHEEN = { value: 0.045 };

function toLambert(m) {
  const l = new THREE.MeshLambertMaterial();
  THREE.Material.prototype.copy.call(l, m);
  l.normalScale.copy(m.normalScale);
  for (const k of ['lightMap', 'lightMapIntensity', 'aoMap', 'aoMapIntensity',
    'bumpMap', 'bumpScale', 'normalMap', 'normalMapType', 'displacementMap', 'displacementScale', 'displacementBias',
    'alphaMap', 'wireframe', 'flatShading', 'fog']) l[k] = m[k];
  keepShaderPatch(l, m);
  l.onBeforeCompile = (s, r) => {
    m.onBeforeCompile.call(m, s, r);
    s.uniforms.uMatteSheen = MATTE_SHEEN;
    s.fragmentShader = 'uniform float uMatteSheen;\n' + s.fragmentShader.replace('#include <lights_lambert_fragment>',
      'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), uMatteSheen);\n#include <lights_lambert_fragment>');
  };
  l.customProgramCacheKey = () => `${m.customProgramCacheKey()}|matteSheen`;
  return l;
}

function toStandard(m) {
  const s = new THREE.MeshStandardMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(s, m);
  return keepShaderPatch(s, m);
}

// Was zur Laufzeit verändert wird (Glut, flackernder Lampenschirm, Ein- und Ausblenden),
// liest die Variante vom Original: Farben als dasselbe Objekt, Zahlen über Zugriffsfunktionen.
// So wirkt jede Änderung, gleich ob sie am Original oder an mesh.material vorgenommen wird.
const LIVE = ['opacity', 'visible', 'emissiveIntensity', 'envMapIntensity', 'roughness', 'metalness', 'map', 'emissiveMap'];

// Eigene Shader-Ergänzungen (Saum, Raumecken) gelten für beide Varianten
function keepShaderPatch(next, m) {
  next.color = m.color;
  next.emissive = m.emissive;
  for (const k of LIVE) {
    if (!(k in next)) continue;
    Object.defineProperty(next, k, { get: () => m[k], set: (v) => { m[k] = v; }, configurable: true });
  }
  next.onBeforeCompile = m.onBeforeCompile;
  next.customProgramCacheKey = m.customProgramCacheKey;
  next.name = m.name;
  next.userData = m.userData;
  return next;
}

// Umschalter für alle Meshes einer Szene: set(true) setzt die günstigen Varianten ein,
// set(false) die ursprünglichen. Jedes Material wird nur einmal ersetzt, auch wenn viele
// Meshes es teilen. Was erst später in die Szene kommt, erfasst add(root); es bekommt sofort
// die Variante der aktuellen Stufe, bei geteilten Materialien dieselbe wie früher Erfasstes.
export function materialSwitch(scene) {
  const variants = new Map();
  const meshes = new Map(); // Mesh → ursprüngliches Material
  let cheap = false;
  const capture = (root) => {
    root.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material) || meshes.has(o)) return;
      if (!variants.has(o.material)) variants.set(o.material, cheapVariant(o.material));
      if (!variants.get(o.material)) return;
      meshes.set(o, o.material);
      if (cheap) o.material = variants.get(o.material);
    });
  };
  capture(scene);
  return {
    get count() { return meshes.size; },
    get cheap() { return cheap; },
    set(on) {
      if (on === cheap) return;
      cheap = on;
      for (const [o, orig] of meshes) o.material = on ? variants.get(orig) : orig;
    },
    add: capture,
  };
}
