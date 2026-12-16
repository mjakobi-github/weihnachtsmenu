// Shader-Effekte: Kaminfeuer, Glut-Funken, Kerzenflammen, Lichterketten, Schnee, Staub.
import * as THREE from 'three';
import { mulberry32 } from './util.js';

const NOISE_GLSL = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
    return v;
  }
`;

// Gemeinsame Zeit für alle Shader
export const shaderTime = { value: 0 };

// ============================================================================ Kaminfeuer
export function createFire({ width = 0.9, height = 0.75 } = {}) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(width, height, 1, 1);
  geo.translate(0, height / 2, 0);
  const planes = 3;
  for (let i = 0; i < planes; i++) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: shaderTime, uSeed: { value: i * 3.7 + 1.3 }, uIntensity: { value: 1.0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uSeed; uniform float uIntensity;
        varying vec2 vUv;
        ${NOISE_GLSL}
        void main() {
          vec2 uv = vUv;
          float t = uTime;
          // Verzerrung nach oben, Flammenzungen
          float n1 = fbm(vec2(uv.x * 3.2 + uSeed, uv.y * 2.4 - t * 1.9));
          float n2 = fbm(vec2(uv.x * 6.0 - uSeed, uv.y * 4.0 - t * 3.1));
          float x = (uv.x - 0.5) * 2.0 + (n1 - 0.5) * 0.55 * uv.y;
          // mehrere Flammenkörper nebeneinander
          float tongues = 0.55 + 0.45 * sin(x * 7.0 + uSeed * 2.0 + n2 * 3.0);
          float width = mix(0.95, 0.12, pow(uv.y, 0.8));
          float body = 1.0 - smoothstep(width * 0.55, width, abs(x));
          float heat = body * (1.25 - uv.y * 1.35) + (n1 - 0.5) * 0.9 + (n2 - 0.5) * 0.45;
          heat *= mix(0.75, 1.15, tongues);
          heat *= smoothstep(0.0, 0.07, uv.y);
          heat = clamp(heat, 0.0, 1.5);
          vec3 c1 = vec3(0.55, 0.06, 0.0);
          vec3 c2 = vec3(1.0, 0.36, 0.04);
          vec3 c3 = vec3(1.0, 0.6, 0.2);
          vec3 c4 = vec3(1.0, 0.84, 0.55);
          vec3 col = mix(c1, c2, smoothstep(0.15, 0.45, heat));
          col = mix(col, c3, smoothstep(0.45, 0.8, heat));
          col = mix(col, c4, smoothstep(1.0, 1.45, heat) * 0.7);
          float a = smoothstep(0.12, 0.38, heat);
          a *= smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x) * smoothstep(1.0, 0.75, vUv.y);
          gl_FragColor = vec4(col * a * 0.5 * uIntensity, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.y = (i / planes) * Math.PI * 0.3 - Math.PI * 0.15;
    m.scale.setScalar(1 - i * 0.12);
    m.renderOrder = 5;
    group.add(m);
  }
  return group;
}

// ============================================================================ Rauch (zieht in den Abzug)
export function createSmoke({ width = 0.95, height = 0.72 } = {}) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(width, height, 1, 1);
  geo.translate(0, height / 2, 0);
  for (let i = 0; i < 2; i++) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: shaderTime, uSeed: { value: i * 5.1 + 2.0 }, uOpacity: { value: 0.55 - i * 0.12 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uSeed; uniform float uOpacity;
        varying vec2 vUv;
        ${NOISE_GLSL}
        void main() {
          vec2 uv = vUv;
          float t = uTime;
          // Schwaden steigen auf, werden nach oben breiter und verwirbeln
          vec2 q = vec2(uv.x * 2.2 + uSeed, uv.y * 1.6 - t * 0.32);
          vec2 warp = vec2(fbm(q + vec2(0.0, t * 0.05)), fbm(q + vec2(5.2, 1.3))) - 0.5;
          float n = fbm(q * 1.4 + warp * (1.2 + uv.y * 1.6) + vec2(-t * 0.04, -t * 0.22));
          float wisps = smoothstep(0.42, 0.78, n);
          float x = abs(uv.x - 0.5) * 2.0;
          float cone = 1.0 - smoothstep(mix(0.35, 0.95, uv.y), mix(0.55, 1.05, uv.y), x);
          float a = wisps * cone;
          a *= smoothstep(0.0, 0.35, uv.y) * smoothstep(1.0, 0.8, uv.y);
          // von unten vom Feuer angestrahlt, oben rußgrau
          vec3 lit = vec3(0.3, 0.14, 0.065);
          vec3 soot = vec3(0.055, 0.05, 0.048);
          vec3 col = mix(lit, soot, smoothstep(0.1, 0.75, uv.y)) * (0.75 + 0.5 * n);
          gl_FragColor = vec4(col, a * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.z = -i * 0.08;
    m.rotation.y = (i - 0.5) * 0.25;
    m.renderOrder = 4; // hinter den Flammen
    group.add(m);
  }
  return group;
}

// ============================================================================ Funken
export function createEmbers({ count = 60, origin = new THREE.Vector3(), spread = 0.5, height = 1.4 } = {}) {
  const rnd = mulberry32(77);
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rnd() - 0.5) * spread;
    pos[i * 3 + 1] = 0;
    pos[i * 3 + 2] = (rnd() - 0.5) * spread * 0.4;
    seed[i * 4] = rnd(); seed[i * 4 + 1] = 0.25 + rnd() * 0.5; seed[i * 4 + 2] = rnd() * 6.28; seed[i * 4 + 3] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: shaderTime, uHeight: { value: height }, uPixelRatio: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime; uniform float uHeight; uniform float uPixelRatio;
      varying float vLife;
      void main() {
        float life = fract(uTime * aSeed.y * 0.5 + aSeed.x);
        vLife = life;
        vec3 p = position;
        p.y += life * uHeight;
        p.x += sin(life * 6.0 + aSeed.z) * 0.08 * life;
        p.z += cos(life * 5.0 + aSeed.z) * 0.05 * life;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (3.0 + aSeed.w * 3.0) * uPixelRatio * (2.5 / -mv.z) * (1.0 - life * 0.6);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLife;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * (1.0 - vLife) * smoothstep(0.0, 0.08, vLife);
        vec3 col = mix(vec3(1.0, 0.75, 0.3), vec3(1.0, 0.25, 0.02), vLife);
        gl_FragColor = vec4(col * a * 3.0, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.position.copy(origin);
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  return pts;
}

// ============================================================================ Kerzenflamme (Billboard)
let flameMaterial = null;
export function createCandleFlame(scale = 1, seed = 0) {
  if (!flameMaterial) {
    flameMaterial = new THREE.ShaderMaterial({
      uniforms: { uTime: shaderTime },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        varying vec2 vUv; varying float vSeed;
        uniform float uTime;
        void main() {
          vUv = uv; vSeed = aSeed;
          // zur Kamera ausrichten (zylindrisch)
          vec3 center = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec3 toCam = normalize(cameraPosition - center);
          vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
          float sx = length(modelMatrix[0].xyz);
          float sy = length(modelMatrix[1].xyz);
          float sway = sin(uTime * 7.0 + aSeed * 10.0) * 0.06 + sin(uTime * 13.0 + aSeed) * 0.03;
          vec3 world = center + right * (position.x + sway * position.y) * sx + vec3(0.0, 1.0, 0.0) * position.y * sy;
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying float vSeed; uniform float uTime;
        void main() {
          vec2 p = vUv - vec2(0.5, 0.0);
          float flick = 0.92 + 0.08 * sin(uTime * 23.0 + vSeed * 5.0);
          float h = vUv.y;
          float w = 0.32 * sin(clamp(h, 0.0, 1.0) * 3.14159 * 0.92 + 0.15) * (1.0 - h * 0.35);
          float d = abs(p.x) / max(w, 0.001);
          float body = smoothstep(1.0, 0.55, d) * smoothstep(0.0, 0.12, h) * smoothstep(1.0, 0.7, h / flick);
          float core = smoothstep(0.6, 0.0, d) * smoothstep(0.55, 0.1, h);
          vec3 col = mix(vec3(1.0, 0.45, 0.08), vec3(1.0, 0.85, 0.5), smoothstep(0.1, 0.7, body));
          col = mix(col, vec3(0.35, 0.45, 1.0), core * smoothstep(0.25, 0.05, h) * 0.6);
          col += vec3(1.0, 0.95, 0.85) * core * 0.6;
          gl_FragColor = vec4(col * body * 4.0, body);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  const geo = new THREE.PlaneGeometry(0.022, 0.06, 1, 4);
  geo.translate(0, 0.03, 0);
  geo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(seed), 1));
  const m = new THREE.Mesh(geo, flameMaterial);
  m.scale.setScalar(scale);
  m.renderOrder = 7;
  m.frustumCulled = false;
  return m;
}

// ============================================================================ Lichterketten
// Bunte Palette (klassische Glühbirnen-Farben)
export const FAIRY_COLORS = [
  new THREE.Color(1.0, 0.12, 0.1),   // rot
  new THREE.Color(0.15, 0.85, 0.25), // grün
  new THREE.Color(0.2, 0.4, 1.0),    // blau
  new THREE.Color(1.0, 0.68, 0.15),  // gold
  new THREE.Color(0.85, 0.2, 0.9),   // magenta
  new THREE.Color(1.0, 0.4, 0.08),   // orange
];
export const fairyColor = (i) => FAIRY_COLORS[((i % FAIRY_COLORS.length) + FAIRY_COLORS.length) % FAIRY_COLORS.length];
// Warmweiße Palette für die Ketten im Raum (Glühlampen um 2700 K, vereinzelt goldener)
export const WARM_COLORS = [
  new THREE.Color(1.0, 0.7, 0.36),
  new THREE.Color(1.0, 0.76, 0.44),
  new THREE.Color(0.95, 0.64, 0.3),
  new THREE.Color(1.0, 0.72, 0.4),
  new THREE.Color(1.0, 0.58, 0.2),
];
export const warmColor = (i) => WARM_COLORS[((i % WARM_COLORS.length) + WARM_COLORS.length) % WARM_COLORS.length];
// points: [{p: Vector3, color: Color, size}]
export function createFairyLights(points, { size = 1, pixelRatio = 1 } = {}) {
  const n = points.length;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const seed = new Float32Array(n * 2);
  const rnd = mulberry32(n * 13 + 5);
  points.forEach((pt, i) => {
    pos.set([pt.p.x, pt.p.y, pt.p.z], i * 3);
    col.set([pt.color.r, pt.color.g, pt.color.b], i * 3);
    seed[i * 2] = rnd() * 6.28;
    seed[i * 2 + 1] = pt.size ?? 1;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: shaderTime, uSize: { value: size }, uPixelRatio: { value: pixelRatio } },
    vertexShader: /* glsl */ `
      attribute vec3 aColor; attribute vec2 aSeed;
      uniform float uTime; uniform float uSize; uniform float uPixelRatio;
      varying vec3 vColor; varying float vI;
      void main() {
        vColor = aColor;
        float sp = 0.6 + fract(aSeed.x * 3.7) * 1.4;
        vI = 0.72 + 0.28 * sin(uTime * sp + aSeed.x) + 0.12 * sin(uTime * sp * 2.7 + aSeed.x * 2.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uSize * aSeed.y * uPixelRatio * 50.0 / -mv.z, 3.0, 110.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor; varying float vI;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = smoothstep(0.34, 0.0, d);
        float hot = smoothstep(0.14, 0.0, d);
        float halo = exp(-d * d * 4.0) * 0.6;
        float a = (core + halo) * vI;
        // farbiger Kern mit hellem Glühfaden, farbiger Hof
        vec3 c = vColor * (core * 3.0 + halo * 1.2) + vec3(1.0, 0.9, 0.75) * hot * 0.45;
        gl_FragColor = vec4(c * vI, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 8;
  return pts;
}

// Hängende Lichterkette: Kettenlinie zwischen Punkten
export function garlandCurve(a, b, sag, segments = 40) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= sag * 4 * t * (1 - t);
    pts.push(p);
  }
  return pts;
}

// ============================================================================ Schnee
export function createSnow({ count = 700, box = new THREE.Box3(), pixelRatio = 1 } = {}) {
  const rnd = mulberry32(99);
  const size = box.getSize(new THREE.Vector3());
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = rnd() * size.x;
    pos[i * 3 + 1] = rnd() * size.y;
    pos[i * 3 + 2] = rnd() * size.z;
    seed[i * 2] = rnd(); seed[i * 2 + 1] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: shaderTime, uHeight: { value: size.y }, uPixelRatio: { value: pixelRatio } },
    vertexShader: /* glsl */ `
      attribute vec2 aSeed; uniform float uTime; uniform float uHeight; uniform float uPixelRatio;
      varying float vA;
      void main() {
        vec3 p = position;
        float speed = 0.18 + aSeed.x * 0.22;
        p.y = mod(p.y - uTime * speed, uHeight);
        p.x += sin(uTime * 0.6 + aSeed.y * 20.0) * 0.12;
        p.z += cos(uTime * 0.45 + aSeed.x * 17.0) * 0.12;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (2.0 + aSeed.y * 3.0) * uPixelRatio * (3.0 / -mv.z);
        vA = 0.5 + aSeed.y * 0.5;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, d) * vA;
        gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * 0.9, a);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.position.copy(box.min);
  pts.frustumCulled = false;
  return pts;
}

// ============================================================================ Schwebender Staub im Feuerschein
export function createDust({ count = 160, box, pixelRatio = 1 }) {
  const rnd = mulberry32(5);
  const size = box.getSize(new THREE.Vector3());
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([box.min.x + rnd() * size.x, box.min.y + rnd() * size.y, box.min.z + rnd() * size.z], i * 3);
    seed[i] = rnd() * 100;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: shaderTime, uPixelRatio: { value: pixelRatio } },
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform float uTime; uniform float uPixelRatio; varying float vA;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.07 + aSeed) * 0.25;
        p.y += sin(uTime * 0.05 + aSeed * 1.3) * 0.2;
        p.z += cos(uTime * 0.06 + aSeed * 0.7) * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = 1.6 * uPixelRatio * (2.0 / -mv.z) + 1.0;
        vA = (0.5 + 0.5 * sin(uTime * 0.8 + aSeed * 3.0)) * 0.35;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vec3(1.0, 0.8, 0.55), smoothstep(0.5, 0.0, d) * vA);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

// ============================================================================ Nachbearbeitung: Vignette, Körnung, warme Farbgebung
export const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: shaderTime,
    uVignette: { value: 1.0 },
    uFade: { value: 1.0 },
    uHazeRect: { value: new THREE.Vector4(0, 0, 0, 0) }, // Bildbereich über dem Feuer (uv min/max)
    uHaze: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVignette; uniform float uFade;
    uniform vec4 uHazeRect; uniform float uHaze;
    varying vec2 vUv;
    float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(rand(i), rand(i + vec2(1.0, 0.0)), f.x), mix(rand(i + vec2(0.0, 1.0)), rand(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      vec2 uv = vUv;
      // Hitzeflimmern: aufsteigende Luftschlieren über dem Feuer
      if (uHaze > 0.0) {
        vec2 size = uHazeRect.zw - uHazeRect.xy;
        vec2 h = (vUv - uHazeRect.xy) / size; // 0..1 im Feuerbereich
        vec2 e = (h - vec2(0.5, 0.45)) / vec2(0.62, 0.62);
        float m = smoothstep(1.0, 0.35, length(e)) * smoothstep(-0.05, 0.3, h.y);
        if (m > 0.0) {
          vec2 p = h * vec2(9.0, 6.0);
          float n1 = vnoise(p + vec2(0.0, -uTime * 2.6));
          float n2 = vnoise(p * 1.9 + vec2(3.1, -uTime * 3.7));
          vec2 off = vec2(n1 - 0.5, (n2 - 0.5) * 0.6) * size.y * 0.022 * m * uHaze;
          // dunkle Dinge vor dem Kamin flimmern kaum mit
          float l = dot(texture2D(tDiffuse, vUv).rgb, vec3(0.299, 0.587, 0.114));
          uv += off * smoothstep(0.03, 0.25, l);
        }
      }
      vec4 c = texture2D(tDiffuse, uv);
      vec3 col = c.rgb;
      // Farbabstimmung: Lichter warm wie Kerzenschein, tiefe Schatten mit einem Hauch Blaugrün (Tiefe),
      // Schwarz leicht angehoben, sanfte S-Kurve für satte Mitteltöne
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      float hi = smoothstep(0.04, 0.55, l);
      col *= mix(vec3(0.94, 1.0, 1.07), vec3(1.05, 0.98, 0.9), hi);
      col = clamp(col, 0.0, 1.0);
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
      col = col * 0.985 + vec3(0.010, 0.012, 0.016);
      // Schatten leicht entsättigt, damit dunkles Rot und Holz ruhig statt grell wirken
      float l2 = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l2), col, 0.92 + 0.08 * hi);
      // Vignette
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(d * vec2(1.0, 1.1)));
      col *= mix(1.0, v, 0.75 * uVignette);
      // Filmkorn
      float g = rand(vUv * 1000.0 + fract(uTime * 7.0)) - 0.5;
      col += g * 0.025;
      gl_FragColor = vec4(col * uFade, 1.0);
    }
  `,
};
