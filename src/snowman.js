import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './util.js';

// Schneemann im Garten vor dem Fenster. Wie alles draußen bleibt er unberührt von den Lampen im Raum:
// ein eigenes Material schattiert ihn mit kühlem Himmelslicht, dem Mond von hinten (der Lichtsaum oben und
// an den Rändern) und dem warmen Schein der Fenster, der seine dem Haus zugewandte Seite trifft.
const vert = /* glsl */`
  #include <fog_pars_vertex>
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vPosL;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vPosW = w.xyz;
    vPosL = position;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 mvPosition = viewMatrix * w;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
const frag = /* glsl */`
  #include <fog_pars_fragment>
  uniform vec3 color;
  uniform vec3 moonDir;
  uniform vec3 moonCol;
  uniform vec3 skyCol;
  uniform vec3 groundCol;
  uniform vec3 warmDir;
  uniform vec3 warmCol;
  uniform float sparkle;
  uniform float grain;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vPosL;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  void main() {
    vec3 n = normalize(vNormalW);
    float sky = 0.5 + 0.5 * n.y;
    vec3 light = mix(groundCol, skyCol, sky);
    light += moonCol * max(dot(n, moonDir), 0.0);
    light += warmCol * max(dot(n, warmDir), 0.0);
    // körniger Schnee: leichte Helligkeitsschwankung, vereinzelt glitzernde Kristalle
    vec3 cell = floor(vPosL * 90.0);
    float g = hash(cell);
    vec3 c = color * (1.0 - grain + grain * 2.0 * hash(floor(vPosL * 34.0)));
    vec3 V = normalize(cameraPosition - vPosW);
    float glint = step(0.985, g) * pow(max(dot(reflect(-moonDir, n), V), 0.0), 3.0) + step(0.993, g) * 0.35;
    gl_FragColor = vec4(c * light + sparkle * glint * vec3(0.75, 0.8, 1.0), 1.0);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function outdoorMaterial({ color, moonDir, sparkle = 0, grain = 0 }) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      color: { value: new THREE.Color(color) },
      moonDir: { value: moonDir.clone().normalize() },
      moonCol: { value: new THREE.Color(0.42, 0.47, 0.6) },
      skyCol: { value: new THREE.Color(0.13, 0.16, 0.24) },
      groundCol: { value: new THREE.Color(0.06, 0.07, 0.1) },
      warmDir: { value: new THREE.Vector3(-1, 0.15, 0).normalize() },
      warmCol: { value: new THREE.Color(0.34, 0.2, 0.09) },
      sparkle: { value: sparkle },
      grain: { value: grain },
    }]),
    vertexShader: vert,
    fragmentShader: frag,
    fog: true,
  });
}

// Schneekugel mit unregelmäßiger, gerollter Oberfläche; unten abgeflacht, wo sie aufliegt.
// surface(d) liefert den Punkt der Oberfläche in Richtung d (Einheitsvektor), damit Kohle, Nase und
// Knöpfe genau auf dem Schnee sitzen statt in den Beulen zu versinken.
function snowBall(r, seed, flatBottom = 0.2) {
  const rnd = mulberry32(seed);
  const ph = [0, 1, 2, 3, 4, 5].map(() => rnd() * 6.28);
  const floor = -r * (1 - flatBottom);
  const surface = (d, out = new THREE.Vector3()) => {
    const bump = 0.035 * Math.sin(d.x * 4.1 + ph[0]) * Math.sin(d.y * 3.7 + ph[1]) * Math.sin(d.z * 4.4 + ph[2])
      + 0.018 * Math.sin(d.x * 9.3 + d.z * 3.1 + ph[3]) * Math.sin(d.y * 8.7 + ph[4])
      + 0.01 * Math.sin((d.x + d.y + d.z) * 15 + ph[5]);
    out.copy(d).multiplyScalar(r * (1 + bump));
    if (out.y < floor) out.y = floor + (out.y - floor) * 0.15;
    return out;
  };
  const geo = new THREE.SphereGeometry(r, 40, 28);
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    surface(v.fromBufferAttribute(p, i).normalize(), v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return { geo, surface };
}

// Ast als schlanke, leicht knorrige Röhre mit einer Gabel nahe der Spitze
function stickArm(mat, len, seed) {
  const rnd = mulberry32(seed);
  const pts = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    pts.push(new THREE.Vector3(t * len, Math.sin(t * 3 + seed) * 0.025 + t * t * 0.08, (rnd() - 0.5) * 0.03));
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 5), mat));
  for (const [t, a, l] of [[0.68, 0.7, 0.16], [0.82, -0.55, 0.12]]) {
    const o = new THREE.Vector3(t * len, Math.sin(t * 3 + seed) * 0.025 + t * t * 0.08, 0);
    const twig = [o, o.clone().add(new THREE.Vector3(Math.cos(a) * l * 0.5, Math.sin(a) * l * 0.5, 0.01)),
      o.clone().add(new THREE.Vector3(Math.cos(a * 0.8) * l, Math.sin(a * 0.8) * l, 0.02))];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(twig), 6, 0.006, 4), mat));
  }
  return g;
}

// Der Schneemann steht mit dem Fußpunkt bei y = 0 und blickt in Richtung -x (zum Haus).
// moonDir zeigt vom Schneemann zum Mond (Weltrichtung).
export function snowman({ moonDir, seed = 3 } = {}) {
  const snowMat = outdoorMaterial({ color: 0xf2f4fa, moonDir, sparkle: 0.9, grain: 0.05 });
  const coalMat = outdoorMaterial({ color: 0x0b0b0d, moonDir, sparkle: 0.4 });
  const woodMat = outdoorMaterial({ color: 0x2a1c12, moonDir });
  const carrotMat = outdoorMaterial({ color: 0xd8641c, moonDir });
  const scarfMat = outdoorMaterial({ color: 0xa3161f, moonDir, grain: 0.12 });
  const hatMat = outdoorMaterial({ color: 0x141416, moonDir });
  const bandMat = outdoorMaterial({ color: 0x1f5a32, moonDir });

  const g = new THREE.Group();
  // Unterste Kugel unten breit abgeflacht: steht im Schnee, statt auf einem Punkt zu balancieren
  const balls = [[0.42, 0.36, 0.3], [0.31, 0.92, 0.12], [0.22, 1.34, 0.08]].map(([r, y, flat], i) => {
    const b = snowBall(r, seed * 7 + i, flat);
    const center = new THREE.Vector3(0, y, (i - 1) * 0.012);
    const mesh = new THREE.Mesh(b.geo, snowMat);
    mesh.position.copy(center);
    g.add(mesh);
    return { r, center, surface: b.surface };
  });
  // Kohlestück auf der Oberfläche einer Kugel, zu etwa einem Drittel eingedrückt
  const dir = new THREE.Vector3();
  const onBall = (ball, d, lift) => ball.surface(d).add(ball.center).addScaledVector(d, lift);
  const head = balls[2];
  const headDir = (lat, lon) => {
    const a = THREE.MathUtils.degToRad(lon), e = THREE.MathUtils.degToRad(lat);
    return dir.set(-Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
  };
  const coal = (r, d, ball, flatX = 1) => {
    const c = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), coalMat);
    c.position.copy(onBall(ball, d, r * 0.35));
    c.lookAt(c.position.clone().add(d));
    c.scale.z = flatX; // flach in Blickrichtung der Oberfläche
    g.add(c);
  };
  // Augen
  for (const s of [-1, 1]) coal(0.026, headDir(22, s * 24), head);
  // Mund: ein Bogen aus kleinen Kohlestücken
  for (let k = 0; k < 5; k++) {
    coal(0.014 + (k % 2) * 0.003, headDir(-10 - Math.cos(((k - 2) / 2) * 1.2) * 7, (k - 2) * 13), head);
  }
  // Karottennase, leicht schief und nach unten geneigt; die Wurzel steckt im Kopf
  const noseGeo = new THREE.ConeGeometry(0.03, 0.2, 10, 4);
  {
    const p = noseGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const ring = Math.sin(y * 90) * 0.0018; // Rillen der Karotte
      const s = 1 + ring / 0.03;
      p.setXYZ(i, p.getX(i) * s, y, p.getZ(i) * s);
    }
    noseGeo.computeVertexNormals();
  }
  const nose = new THREE.Mesh(noseGeo, carrotMat);
  nose.rotation.z = Math.PI / 2 + 0.12;
  nose.rotation.x = 0.08;
  const noseRoot = onBall(head, headDir(2, 4), -0.02);
  nose.position.copy(noseRoot).add(new THREE.Vector3(-0.1, -0.012, 0)); // Kegelmitte vor der Wurzel
  g.add(nose);
  // Knöpfe: Richtung vom Kugelmittelpunkt zur gewünschten Höhe vorne
  for (const [y, z] of [[0.95, 0.0], [0.82, 0.01], [0.48, -0.01], [0.3, 0.0]]) {
    const ball = y > 0.6 ? balls[1] : balls[0];
    const dy = y - ball.center.y, dz = z - ball.center.z;
    const d = new THREE.Vector3(-Math.sqrt(Math.max(ball.r * ball.r - dy * dy - dz * dz, 0)), dy, dz).normalize();
    coal(0.03, d, ball, 0.6);
  }
  // Arme aus Ästen, in den mittleren Körper gesteckt
  for (const s of [-1, 1]) {
    const arm = stickArm(woodMat, 0.6, seed + (s > 0 ? 11 : 13));
    arm.position.set(0, 0.98, s * 0.26);
    arm.rotation.y = -s * (Math.PI / 2 + 0.25); // von der Seite nach außen, leicht nach vorn
    arm.rotation.z = s > 0 ? 0.45 : 0.2;
    g.add(arm);
  }
  // Roter Strickschal um den Hals mit einem herabhängenden Ende
  const neckY = (balls[1].center.y + balls[1].r + head.center.y - head.r) / 2 + 0.02;
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 10, 32), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.scale.set(1, 1, 0.75);
  scarf.position.y = neckY;
  g.add(scarf);
  const tailPts = [
    new THREE.Vector3(-0.12, neckY, 0.11), new THREE.Vector3(-0.2, neckY - 0.1, 0.14),
    new THREE.Vector3(-0.26, neckY - 0.25, 0.13), new THREE.Vector3(-0.27, neckY - 0.38, 0.1),
  ];
  const tail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tailPts), 12, 0.04, 8), scarfMat);
  g.add(tail);
  const end = tailPts[3];
  for (let k = 0; k < 5; k++) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.06, 4), scarfMat);
    f.position.set(end.x + (k - 2) * 0.004, end.y - 0.045, end.z + (k - 2) * 0.014);
    g.add(f);
  }
  // Alter Zylinder, ein wenig schräg aufgesetzt, mit Schneehäubchen
  const hat = new THREE.Group();
  hat.position.set(0.02, head.center.y + head.r * 0.8, 0);
  hat.rotation.set(0.12, 0, -0.14);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.018, 28), hatMat);
  hat.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.125, 0.24, 28), hatMat);
  crown.position.y = 0.12;
  hat.add(crown);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.04, 28), bandMat);
  band.position.y = 0.035;
  hat.add(band);
  const cap = new THREE.Mesh(snowBall(0.14, seed + 21, 0.75).geo, snowMat);
  cap.scale.y = 0.28;
  cap.position.y = 0.245;
  hat.add(cap);
  g.add(hat);

  // Alle Teile je Material zu einem Mesh zusammenfassen: wenige Zeichenaufrufe
  g.updateMatrixWorld(true);
  const byMat = new Map();
  g.traverse((o) => {
    if (!o.isMesh) return;
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(o.geometry.clone().applyMatrix4(o.matrixWorld));
  });
  const out = new THREE.Group();
  for (const [mat, geos] of byMat) {
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.userData.noShadow = m.userData.noContact = m.userData.noCast = true;
    out.add(m);
  }
  return out;
}
