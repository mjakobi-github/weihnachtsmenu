// Realistischere Beleuchtung: Feuerschatten, vorberechnete Kontaktschatten,
// Raumecken-Verschattung und eine echte Raum-Umgebung für Spiegelungen.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js';

// ---------------------------------------------------------------- Schatten des Kaminfeuers
// Schattenkarte wird nicht jedes Bild neu gerechnet: einmal statisch, beim Flackern ~20×/s.
export function setupFireShadows(renderer, scene, fireLight) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  fireLight.castShadow = true;
  fireLight.shadow.mapSize.set(512, 512);
  fireLight.shadow.camera.near = 0.08;
  fireLight.shadow.camera.far = 14;
  fireLight.shadow.bias = -0.002;
  fireLight.shadow.normalBias = 0.025;
  fireLight.shadow.radius = 5;

  scene.traverse((o) => {
    if (o.userData.noShadow) { o.traverse((c) => (c.userData.noShadowTree = true)); }
  });
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const lit = m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial;
    if (lit) o.receiveShadow = true;
    const solid = lit && !m.transparent && m.blending === THREE.NormalBlending;
    o.castShadow = solid && !o.userData.noCast && !o.userData.noShadowTree;
  });
}

// Günstigeres Abtasten des Punktlicht-Schattens: three.js nimmt fünf Proben, deren Muster je
// Bildpunkt per Rauschen gedreht wird (zehn Winkelfunktionen je Bildpunkt). Feste Versätze sehen
// bei diesem weichen Feuerschatten gleich aus (die Grafikkarte filtert jede Probe ohnehin über
// 2 × 2 Texel) und sparen auf schwachen Geräten einige Prozent der Bildzeit. Muss vor dem
// Übersetzen der ersten Shader laufen; gilt dann für alle.
export function pointShadowTaps(taps = 4) {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const from = /float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;\s*shadow = 0\.0;\s*for \( int i = 0; i < 5; i \+\+ \) \{\s*vec2 offset = vogelDiskSample\( i, 5, phi \);/;
  if (!from.test(chunk)) { console.warn('[Schatten] Abtastmuster von three.js nicht gefunden, bleibt unverändert'); return false; }
  const offs = Array.from({ length: taps }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / taps), t = i * 2.399963229728653 + 0.4;
    return `vec2( ${(Math.cos(t) * r).toFixed(5)}, ${(Math.sin(t) * r).toFixed(5)} )`;
  });
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk
    .replace(from, `const vec2 pcfTaps[ ${taps} ] = vec2[]( ${offs.join(', ')} );\n\t\t\tshadow = 0.0;\n\t\t\tfor ( int i = 0; i < ${taps}; i ++ ) {\n\t\t\t\tvec2 offset = pcfTaps[ i ];`)
    .replace(/(for \( int i = 0; i < \d+; i \+\+ \) \{\s*vec2 offset = pcfTaps\[ i \];[\s\S]*?\}\s*)shadow \*= 0\.2;/, `$1shadow *= ${(1 / taps).toFixed(6)};`);
  return true;
}

// ---------------------------------------------------------------- Kontaktschatten (einmal gebacken)
// Orthografische Kamera schaut von der Fläche nach oben; alles in `height` darüber wird
// je nach Nähe abgedunkelt und weichgezeichnet. Danach kostet es nur eine Textur.
export function bakeContactShadow(renderer, scene, {
  center, width, depth, height = 0.5, res = 512, blur = 2.5, darkness = 1.0, opacity = 0.85, circle = false, filter = () => true,
}) {
  const rx = res, ry = Math.round(res * depth / width);
  const rt = new THREE.WebGLRenderTarget(rx, ry, { type: THREE.HalfFloatType });
  const rtBlur = new THREE.WebGLRenderTarget(rx, ry, { type: THREE.HalfFloatType });
  rt.texture.generateMipmaps = rtBlur.texture.generateMipmaps = false;

  const cam = new THREE.OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 0, height);
  cam.rotation.x = Math.PI / 2; // nach oben schauen
  cam.position.copy(center);
  cam.updateMatrixWorld();

  const depthMat = new THREE.MeshDepthMaterial();
  depthMat.userData.darkness = { value: darkness };
  depthMat.onBeforeCompile = (s) => {
    s.uniforms.darkness = depthMat.userData.darkness;
    s.fragmentShader = 'uniform float darkness;\n' + s.fragmentShader.replace(
      'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
      'float k = 1.0 - fragCoordZ; gl_FragColor = vec4( vec3( 0.0 ), k * k * darkness );'
    );
  };
  depthMat.depthTest = depthMat.depthWrite = true;

  // nur feste, beleuchtete Körper zeichnen
  const hidden = [];
  scene.traverse((o) => {
    if (!o.visible) return;
    if (o.isScene || o.isGroup || (o.isObject3D && !o.isMesh && !o.isPoints && !o.isLine && !o.isSprite)) return;
    const m = o.material && (Array.isArray(o.material) ? o.material[0] : o.material);
    const ok = o.isMesh && m && !m.transparent && !(m.alphaTest > 0) && m.blending === THREE.NormalBlending
      && !o.userData.noContact && filter(o);
    if (!ok) { o.visible = false; hidden.push(o); }
  });
  const bg = scene.background, fog = scene.fog;
  scene.background = null; scene.fog = null;
  scene.overrideMaterial = depthMat;
  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  const prevShadow = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(scene, cam);
  scene.overrideMaterial = null;
  scene.background = bg; scene.fog = fog;
  for (const o of hidden) o.visible = true;

  // zweimal horizontal + vertikal weichzeichnen
  const hb = new THREE.ShaderMaterial(HorizontalBlurShader);
  const vb = new THREE.ShaderMaterial(VerticalBlurShader);
  hb.depthTest = vb.depthTest = false;
  const quad = new FullScreenQuad(hb);
  for (const amt of [blur, blur * 0.5]) {
    quad.material = hb;
    hb.uniforms.tDiffuse.value = rt.texture;
    hb.uniforms.h.value = amt / rx;
    renderer.setRenderTarget(rtBlur); renderer.clear(); quad.render(renderer);
    quad.material = vb;
    vb.uniforms.tDiffuse.value = rtBlur.texture;
    vb.uniforms.v.value = amt / ry;
    renderer.setRenderTarget(rt); renderer.clear(); quad.render(renderer);
  }
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevClear, prevAlpha);
  renderer.shadowMap.enabled = prevShadow;
  quad.dispose(); hb.dispose(); vb.dispose(); depthMat.dispose(); rtBlur.dispose();

  // Fläche, auf die der Schatten gelegt wird (Orientierung wie three.js-Beispiel „contact shadows“)
  const geo = circle ? new THREE.CircleGeometry(width / 2, 96) : new THREE.PlaneGeometry(width, depth);
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: rt.texture, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  mesh.scale.y = -1;
  mesh.position.copy(center);
  mesh.renderOrder = 1;
  mesh.userData.noContact = true;
  scene.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------- Raumecken verschatten
// Analytische Umgebungsverdeckung für einen Quader-Raum: Kanten zwischen Wand, Boden und
// Decke werden weich dunkler. Die Fläche, auf der ein Pixel liegt, zählt nicht mit.
export function addRoomAO(material, room, { strength = 0.55, reach = 0.75 } = {}) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    if (prev) prev(s, r);
    s.uniforms.uRoom = { value: new THREE.Vector3(room.w / 2, room.h, room.d / 2) };
    s.uniforms.uAO = { value: new THREE.Vector2(strength, reach) };
    s.vertexShader = 'varying vec3 vRoomPos;\nvarying vec3 vRoomN;\n' + s.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvRoomPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvRoomN = normalize(mat3(modelMatrix) * objectNormal);'
    );
    s.fragmentShader = 'uniform vec3 uRoom;\nuniform vec2 uAO;\nvarying vec3 vRoomPos;\nvarying vec3 vRoomN;\n' + s.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      {
        vec3 p = vRoomPos; vec3 n = abs(normalize(vRoomN));
        float inside = step(-0.06, min(uRoom.x - abs(p.x), uRoom.z - abs(p.z)));
        float dx = uRoom.x - abs(p.x), dz = uRoom.z - abs(p.z), dyF = p.y, dyC = uRoom.y - p.y;
        float ao = 1.0;
        ao *= mix(1.0, mix(1.0 - uAO.x, 1.0, smoothstep(0.0, uAO.y, max(dx, 0.0))), 1.0 - n.x);
        ao *= mix(1.0, mix(1.0 - uAO.x, 1.0, smoothstep(0.0, uAO.y, max(dz, 0.0))), 1.0 - n.z);
        ao *= mix(1.0, mix(1.0 - uAO.x, 1.0, smoothstep(0.0, uAO.y, max(dyF, 0.0))), 1.0 - n.y);
        ao *= mix(1.0, mix(1.0 - uAO.x * 0.8, 1.0, smoothstep(0.0, uAO.y, max(dyC, 0.0))), 1.0 - n.y);
        ao = mix(1.0, ao, inside);
        reflectedLight.indirectDiffuse *= ao;
        reflectedLight.indirectSpecular *= ao;
        reflectedLight.directDiffuse *= mix(1.0, ao, 0.65);
      }`
    );
  };
  material.customProgramCacheKey = () => 'roomAO';
  material.needsUpdate = true;
}

// ---------------------------------------------------------------- Raum als Spiegelungs-Umgebung
export function captureRoomEnvironment(renderer, scene, position, { size = 256, intensity = 0.9 } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0, 0.05, 30, { size, position });
  pmrem.dispose();
  const old = scene.environment;
  scene.environment = env.texture;
  scene.environmentIntensity = intensity;
  if (old && old.dispose) old.dispose();
  return env;
}
