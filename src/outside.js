import * as THREE from 'three';

// Der Nachthimmel ist ein quadratisches Bild, das sich zu den Seiten gespiegelt fortsetzt (MirroredRepeat).
// Der Mond liegt bei u = moonU; seine Spiegelbilder bei -moonU, 2 - moonU, 2 + moonU …
// foldSkyU lässt u im mittleren Abschnitt unverändert und faltet es außerhalb in mondfreie Streifen zurück,
// sodass ein beliebig langer Himmel nur den einen Mond zeigt. Die Faltung ist stetig (Spiegelnaht).
export function foldSkyU(u, moonU, glow) {
  const lo = -(moonU - glow), hi = 2 - moonU - glow; // äußerste Stellen ohne gespiegelten Mondschein
  const pingpong = (v, a, b) => {
    const w = b - a;
    const t = (((v - a) % (2 * w)) + 2 * w) % (2 * w);
    return a + (t < w ? t : 2 * w - t);
  };
  if (u > hi) return pingpong(u, 1 + (1 - hi), hi); // Streifen um u = 1: [2 - hi, hi]
  if (u < lo) return pingpong(u, lo, -lo); // Streifen um u = 0: [lo, -lo]
  return u;
}

// Himmelskulisse in Draufsicht wie ein U: ein gerades Stück parallel zur Ostwand (x = x), dessen Enden in
// Viertelkreisen bis an die Wandflucht (x = wallX) zurückbiegen. Jeder Blick durch ein Fenster der Ostwand
// trifft so auf Himmel, auch ganz schräg vom Fensterrand aus.
// u läuft mit der Bogenlänge (Bildbreite `size` m), u = 0.5 bei z = centerZ.
export function nightBackdrop({ map, x, wallX, z0, z1, centerZ, cy, size, moonU, glow = 0.22, step = 0.25 }) {
  const R = x - wallX;
  const pts = []; // [px, pz, s] mit s = Bogenlänge ab z0 (negativ auf dem linken Bogen)
  const arcN = Math.ceil((R * Math.PI) / 2 / step);
  for (let i = arcN; i > 0; i--) {
    const a = ((i / arcN) * Math.PI) / 2;
    pts.push([wallX + R * Math.cos(a), z0 - R * Math.sin(a), -R * a]);
  }
  const lineN = Math.ceil((z1 - z0) / step);
  for (let i = 0; i <= lineN; i++) {
    const z = z0 + ((z1 - z0) * i) / lineN;
    pts.push([x, z, z - z0]);
  }
  for (let i = 1; i <= arcN; i++) {
    const a = ((i / arcN) * Math.PI) / 2;
    pts.push([wallX + R * Math.cos(a), z1 + R * Math.sin(a), z1 - z0 + R * a]);
  }
  const pos = [], uv = [], idx = [];
  const y0 = cy - size / 2, y1 = cy + size / 2;
  pts.forEach(([px, pz, s], i) => {
    const u = foldSkyU(0.5 + (z0 + s - centerZ) / size, moonU, glow);
    pos.push(px, y0, pz, px, y1, pz);
    uv.push(u, 0, u, 1);
    if (i > 0) {
      const a = (i - 1) * 2, b = i * 2;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  map.wrapS = THREE.MirroredRepeatWrapping;
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, fog: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  return mesh;
}

// Mondschein durch ein Fenster der Ostwand: Jedes Fragment der Empfangsflächen schaut entlang des Strahls
// zum Mond und liest in der Glasebene (x = glassX) ab, wo es das Fensterbild trifft. So stimmt die
// Projektion auf Boden und Wand genau, auch über Ecken hinweg. Die Flächen sind schlichte Rechtecke, die
// den Lichtfleck umschließen; was außerhalb des Fensters liegt, bleibt schwarz (additiv: unsichtbar).
const moonVert = /* glsl */`
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const moonFrag = /* glsl */`
  uniform sampler2D map;
  uniform vec3 color;
  uniform vec3 moon;
  uniform float glassX;
  uniform vec4 win; // z0, z1, y0, y1
  varying vec3 vWorld;
  void main() {
    vec3 d = vWorld - moon;
    vec3 h = moon + d * ((glassX - moon.x) / d.x);
    vec2 uv = vec2((h.z - win.x) / (win.y - win.x), (h.y - win.z) / (win.w - win.z));
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) discard;
    gl_FragColor = vec4(texture2D(map, uv).rgb * color, 1.0);
    #include <colorspace_fragment>
  }
`;

export function moonLight({ map, moon, glassX, W, color, surfaces }) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map },
      color: { value: color },
      moon: { value: moon.clone() },
      glassX: { value: glassX },
      win: { value: new THREE.Vector4(W.z0, W.z1, W.y0, W.y1) },
    },
    vertexShader: moonVert,
    fragmentShader: moonFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const group = new THREE.Group();
  for (const s of surfaces) {
    const m = new THREE.Mesh(s, mat);
    m.renderOrder = 1;
    m.userData.noShadow = m.userData.noContact = m.userData.noCast = true;
    group.add(m);
  }
  return group;
}

// Schnittpunkt des Strahls Mond → Fensterpunkt (glassX, y, z) mit einer Ebene: axis 'y' (Boden, Höhe v)
// oder 'z' (Wand bei z = v). Liefert [x, y, z].
export function moonHit(moon, glassX, y, z, axis, v) {
  const d = [glassX - moon.x, y - moon.y, z - moon.z];
  const t = axis === 'y' ? (v - moon.y) / d[1] : (v - moon.z) / d[2];
  return [moon.x + d[0] * t, moon.y + d[1] * t, moon.z + d[2] * t];
}
