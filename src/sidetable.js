// Beistelltisch-Deko neben dem Ohrensessel: zwei gebundene Bücher und eine viktorianische Petroleumlampe.
import * as THREE from 'three';
import * as T from './textures.js';
import { mulberry32, fbm } from './util.js';

const V2 = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));

// ---------------------------------------------------------------- Texturen
function leatherCanvas(base, seed, { gilt = true, boards = null } = {}) {
  const W = 256, H = 352;
  const c = T.canvas(W, H), ctx = c.getContext('2d');
  // Narbung: feines Rauschen + dunklere Flecken
  const img = ctx.createImageData(W, H);
  const [r0, g0, b0] = base;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = fbm(x / 22, y / 22, { octaves: 4, seed: seed }) * 0.5 + fbm(x / 3, y / 3, { octaves: 2, seed: seed + 3 }) * 0.22;
    const k = 0.72 + n * 0.55;
    const i = (y * W + x) * 4;
    img.data[i] = r0 * k; img.data[i + 1] = g0 * k; img.data[i + 2] = b0 * k; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  if (boards) {
    // Halbleder: marmorierte Deckel, Lederecken an der Vorderkante
    const rnd = mulberry32(seed);
    ctx.save();
    ctx.beginPath(); ctx.rect(34, 0, W - 34, H); ctx.clip();
    ctx.fillStyle = boards[0]; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * W, y = rnd() * H, r = 3 + rnd() * 16;
      ctx.fillStyle = boards[1 + Math.floor(rnd() * (boards.length - 1))];
      ctx.globalAlpha = 0.55 + rnd() * 0.4;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.6 + rnd() * 0.5), rnd() * 3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(20,12,8,0.5)'; ctx.lineWidth = 0.8; ctx.stroke();
    }
    // Kammzug-Adern
    ctx.globalAlpha = 0.35; ctx.strokeStyle = '#e9dcc0'; ctx.lineWidth = 0.7;
    for (let y = 4; y < H; y += 7) {
      ctx.beginPath();
      for (let x = 34; x < W; x += 4) ctx.lineTo(x, y + Math.sin(x * 0.09 + y * 0.3) * 4);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    // Lederecken (aus der Narbung oben neu zeichnen: einfach dunkler Lederton mit Rauschen)
    ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
    for (const yy of [0, H]) {
      ctx.beginPath(); ctx.moveTo(W, yy); ctx.lineTo(W - 58, yy); ctx.lineTo(W, yy + (yy ? -58 : 58)); ctx.fill();
    }
    ctx.fillRect(0, 0, 40, H);
    ctx.strokeStyle = 'rgba(214,174,90,0.9)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(40, H); ctx.stroke();
  }
  if (gilt) {
    // Goldfileten, Blindprägung und Eckfleurons
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, W - 28, H - 28);
    ctx.strokeStyle = '#d6b060'; ctx.lineWidth = 1.6;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    ctx.lineWidth = 0.9; ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.fillStyle = '#d6b060';
    for (const [x, y] of [[20, 20], [W - 20, 20], [20, H - 20], [W - 20, H - 20]]) {
      ctx.save(); ctx.translate(x, y);
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath(); ctx.ellipse(0, 7, 2.2, 6, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    // Mittelornament: Raute mit Rankenkreis
    ctx.save(); ctx.translate(W / 2, H / 2);
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
    for (let k = 0; k < 8; k++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath(); ctx.ellipse(0, 16, 3, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 36, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Abrieb an den Kanten
  const grd = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
  grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(255,230,200,0.13)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H);
  return c;
}

// Buchrücken: u läuft um den Rücken, v entlang der Buchlänge
function spineCanvas(base, title, seed) {
  const W = 128, H = 352;
  const c = T.canvas(W, H), ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = 0.7 + fbm(x / 14, y / 14, { octaves: 4, seed: seed }) * 0.5;
    const i = (y * W + x) * 4;
    img.data[i] = base[0] * k; img.data[i + 1] = base[1] * k; img.data[i + 2] = base[2] * k; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.fillStyle = '#d6b060'; ctx.strokeStyle = '#d6b060';
  // Felder zwischen den Bünden (Bünde bei v = 0.2, 0.4, 0.6, 0.8)
  for (const v of [0.2, 0.4, 0.6, 0.8]) {
    ctx.fillRect(14, v * H - 7, W - 28, 1.5);
    ctx.fillRect(14, v * H + 6, W - 28, 1.5);
  }
  for (const v of [0.5, 0.7, 0.9]) {
    ctx.save(); ctx.translate(W / 2, v * H);
    for (let k = 0; k < 4; k++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.ellipse(0, 6, 2, 5, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  // Titelschild (dunkler) im zweiten Feld
  ctx.fillStyle = 'rgba(15,8,5,0.55)'; ctx.fillRect(16, 0.22 * H + 4, W - 32, 0.16 * H - 8);
  ctx.fillStyle = '#e0bd6c';
  ctx.save(); ctx.translate(W / 2, 0.3 * H); ctx.rotate(Math.PI / 2);
  ctx.font = `600 17px ${T.FONTS.fellSC}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // Längere Titel kleiner setzen, damit sie im Schild bleiben
  const room = 0.16 * H - 10, wide = ctx.measureText(title).width;
  if (wide > room) ctx.font = `600 ${Math.floor(17 * room / wide)}px ${T.FONTS.fellSC}`;
  ctx.fillText(title, 0, 0);
  ctx.restore();
  return c;
}

// Schnitt: feine Blattlinien, optional vergoldet
function edgeCanvas(gilt) {
  const W = 64, H = 128;
  const c = T.canvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = gilt ? '#c9a04e' : '#e4d6b4'; ctx.fillRect(0, 0, W, H);
  const rnd = mulberry32(gilt ? 11 : 12);
  for (let y = 0; y < H; y += 1) {
    const a = 0.05 + rnd() * 0.16;
    ctx.fillStyle = gilt ? `rgba(90,60,20,${a})` : `rgba(120,95,60,${a})`;
    ctx.fillRect(0, y, W, 1);
  }
  return c;
}

// ---------------------------------------------------------------- Buch
// Lokales System: Breite entlang x (Rücken bei -x), Länge entlang z, liegt auf y = 0.
function book({ w, l, h, leather, title, seed, boards = null, gilt = false, ribbon = null }) {
  const g = new THREE.Group();
  const leatherTex = T.toTexture(leatherCanvas(leather, seed, { gilt: !boards, boards }));
  const plain = new THREE.MeshStandardMaterial({ color: new THREE.Color(`rgb(${leather.join(',')})`).multiplyScalar(0.9), roughness: 0.62 });
  const cover = new THREE.MeshStandardMaterial({ map: leatherTex, roughness: 0.58, bumpMap: leatherTex, bumpScale: 0.6 });
  const edgeTex = T.toTexture(edgeCanvas(gilt));
  const edge = new THREE.MeshStandardMaterial({ map: edgeTex, roughness: gilt ? 0.35 : 0.85, metalness: gilt ? 0.6 : 0, bumpMap: edgeTex, bumpScale: 0.3 });
  const paper = new THREE.MeshStandardMaterial({ color: 0xe8dcbe, roughness: 0.9 });

  const t = 0.0035; // Deckelstärke
  const over = 0.0035; // Deckelüberstand
  const r = h / 2; // Rückenradius
  // Buchblock: Vorderschnitt leicht eingewölbt (gerundeter Rücken drückt die Lagen nach vorn)
  const blockGeo = new THREE.BoxGeometry(w - over - 0.004, h - 2 * t, l - 2 * over, 6, 4, 1);
  const bp = blockGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), y = bp.getY(i);
    const yn = y / ((h - 2 * t) / 2);
    if (x > 0) bp.setX(i, x - (1 - yn * yn) * 0.003 * (x / ((w - over) / 2)));
  }
  blockGeo.computeVertexNormals();
  const block = new THREE.Mesh(blockGeo, [edge, plain, paper, paper, edge, edge]);
  block.position.set(-over / 2 + 0.002, h / 2, 0);
  g.add(block);
  // Deckel: Kanten leicht gefast (zweite, etwas kleinere Box darüber wäre teurer – Bevel genügt über Normalen)
  const coverGeo = new THREE.BoxGeometry(w, t, l);
  const top = new THREE.Mesh(coverGeo, [plain, plain, cover, plain, plain, plain]);
  top.position.set(0, h - t / 2, 0);
  const bottom = new THREE.Mesh(coverGeo, [plain, plain, plain, cover, plain, plain]);
  bottom.position.set(0, t / 2, 0);
  g.add(top, bottom);
  // Runder Rücken (halber Zylinder auf der -x-Seite)
  const spineTex = T.toTexture(spineCanvas(leather, title, seed + 5));
  const spineMat = new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.55, bumpMap: spineTex, bumpScale: 0.5 });
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 20, 1, true, Math.PI, Math.PI), spineMat);
  spine.rotation.x = Math.PI / 2;
  spine.scale.set(0.55, 1, 1); // flacher gewölbt
  spine.position.set(-w / 2, h / 2, 0);
  g.add(spine);
  // Bünde: erhabene Querrippen über dem Rücken
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a050, metalness: 0.85, roughness: 0.35 });
  for (const v of [0.2, 0.4, 0.6, 0.8]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0018, 5, 16, Math.PI), plain);
    band.rotation.set(0, 0, Math.PI / 2);
    band.scale.set(1, 0.55, 1);
    band.position.set(-w / 2, h / 2, (v - 0.5) * l);
    g.add(band);
    const line = new THREE.Mesh(new THREE.TorusGeometry(r + 0.0012, 0.0005, 3, 16, Math.PI), gold);
    line.rotation.copy(band.rotation); line.scale.copy(band.scale); line.position.copy(band.position);
    g.add(line);
  }
  // Kapitalbänder: zweifarbige Wülste oben und unten am Buchblock
  const capMat = new THREE.MeshStandardMaterial({ color: 0x8a1a20, roughness: 0.7 });
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, h - 2 * t - 0.002, 6), capMat);
    cap.position.set(-w / 2 + 0.006, h / 2, s * (l / 2 - over - 0.001));
    g.add(cap);
  }
  // Lesebändchen: läuft aus dem Kopfschnitt heraus und fällt auf den Tisch
  if (ribbon) {
    const pts = [
      new THREE.Vector3(-w * 0.1, h - t - 0.003, -l / 2 + over + 0.004),
      new THREE.Vector3(-w * 0.08, h - t - 0.001, -l / 2 - 0.004),
      new THREE.Vector3(-w * 0.04, h * 0.55, -l / 2 - 0.012),
      new THREE.Vector3(0.0, 0.0012 - ribbon.drop, -l / 2 - 0.03),
      new THREE.Vector3(w * 0.05, 0.0012 - ribbon.drop, -l / 2 - 0.07),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const N = 30, half = 0.0032;
    const pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const p = curve.getPoint(i / N);
      pos.push(p.x - half, p.y, p.z, p.x + half, p.y, p.z);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    // Schwalbenschwanz am Ende
    const last = curve.getPoint(1), dir = curve.getTangent(1);
    pos.push(last.x, last.y, last.z - dir.z * 0.006);
    const tip = (N + 1) * 2;
    idx.push(N * 2, N * 2 + 1, tip);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    rg.setIndex(idx);
    rg.computeVertexNormals();
    const rm = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: ribbon.color, roughness: 0.45, side: THREE.DoubleSide }));
    g.add(rm);
  }
  // Maße und Materialien für das aufgeschlagene Buch (src/openBook.js)
  g.userData.book = { w, l, h, t, cover, plain, edge, paper, capMat, ribbonColor: ribbon?.color ?? null };
  return g;
}

// ---------------------------------------------------------------- Glas (wie am Tisch: Fresnel-Rand)
function glassMat(opacity, edge, tint, extra = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: 0x1a1a1e, roughness: 0.05, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.6, opacity, ...extra,
  });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
      gl_FragColor.a = clamp(gl_FragColor.a + fres * ${edge.toFixed(2)}, 0.0, 0.95);
      gl_FragColor.rgb += fres * vec3(${tint});`);
  };
  m.customProgramCacheKey = () => 'lampglass' + edge + opacity;
  return m;
}

// Mattiertes Glas mit geätztem Rankenmuster (u um den Kolben, v von unten nach oben)
function etchedCanvas() {
  const W = 512, H = 256;
  const c = T.canvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = '#d6ab78'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#fff2d8'; ctx.fillStyle = '#fff2d8'; ctx.lineWidth = 3;
  // Klar geätzte (hellere) Ranken: Wellenlinie + Blätter, 6 Wiederholungen
  const rep = 6;
  for (let k = 0; k < rep; k++) {
    const x0 = (k / rep) * W, cw = W / rep;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const x = x0 + (i / 40) * cw;
      const y = H * 0.55 + Math.sin((i / 40) * Math.PI * 2) * 22;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    for (const [f, s] of [[0.25, -1], [0.75, 1]]) {
      const x = x0 + f * cw, y = H * 0.55 + s * -22;
      ctx.beginPath(); ctx.ellipse(x, y + s * 16, 6, 14, s * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 12, y + s * 28, 4, 0, Math.PI * 2); ctx.fill();
    }
    // Blüte
    ctx.save(); ctx.translate(x0 + cw / 2, H * 0.3);
    for (let p = 0; p < 6; p++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.ellipse(0, 9, 4, 9, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  // Bordüren
  ctx.fillRect(0, H * 0.86, W, 4); ctx.fillRect(0, H * 0.12, W, 4);
  for (let x = 0; x < W; x += 16) { ctx.beginPath(); ctx.arc(x + 8, H * 0.92, 4, 0, Math.PI * 2); ctx.fill(); }
  return c;
}

// ---------------------------------------------------------------- Petroleumlampe
// Messingfuß mit Säule, rubinrotes Glasbassin, Brenner mit Galerie und Dochtrad,
// gebauchter Zylinder und geätzter Kugelschirm mit gewelltem Rand. Ursprung: Fußunterkante.
function oilLamp({ brassMat, glowTex }) {
  const g = new THREE.Group();
  const lathe = (pts, mat, seg = 40) => { const m = new THREE.Mesh(new THREE.LatheGeometry(V2(pts), seg), mat); g.add(m); return m; };
  const brassDark = new THREE.MeshStandardMaterial({ color: 0x8a6a30, metalness: 1, roughness: 0.42 });

  // Fuß + Säule (gedrechselt, mit Perlringen)
  lathe([
    [0, 0], [0.072, 0], [0.074, 0.004], [0.072, 0.008], [0.066, 0.01], [0.064, 0.016], [0.056, 0.02], [0.05, 0.03],
    [0.042, 0.034], [0.032, 0.036], [0.028, 0.042], [0.022, 0.046], [0.016, 0.052], [0.013, 0.06], [0.012, 0.09],
    [0.016, 0.096], [0.02, 0.1], [0.016, 0.104], [0.012, 0.108], [0.011, 0.13], [0.018, 0.136], [0.03, 0.142],
    [0.034, 0.148], [0.0, 0.148],
  ], brassMat, 48);
  for (const [y, rr] of [[0.012, 0.064], [0.038, 0.03], [0.1, 0.021]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.0028, 6, 40), brassDark);
    ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring);
  }
  // Bassin: rubinrotes Glas mit Petroleum
  const font = [[0.03, 0.148], [0.05, 0.152], [0.064, 0.164], [0.07, 0.18], [0.068, 0.198], [0.058, 0.212], [0.04, 0.222], [0.024, 0.226]];
  lathe(font, new THREE.MeshStandardMaterial({ color: 0x6a0812, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.86, emissive: 0x3a0406, emissiveIntensity: 0.6, envMapIntensity: 1.8, side: THREE.DoubleSide }), 48);
  // Messingkragen und Brenner
  lathe([[0.024, 0.224], [0.026, 0.226], [0.026, 0.236], [0.022, 0.238], [0.02, 0.246], [0.024, 0.25], [0.024, 0.256], [0, 0.256]], brassMat, 32);
  // Galerie: durchbrochener Ring aus kleinen Streben, der Zylinder und Schirm trägt
  const gal = new THREE.Group(); gal.position.y = 0.256; g.add(gal);
  const galRing = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0022, 6, 40), brassMat);
  galRing.rotation.x = Math.PI / 2; galRing.position.y = 0.022; gal.add(galRing);
  const galRing0 = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.002, 6, 40), brassMat);
  galRing0.rotation.x = Math.PI / 2; gal.add(galRing0);
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, 0.025, 4), brassMat);
    s.position.set(Math.cos(a) * 0.03, 0.011, Math.sin(a) * 0.03);
    s.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3);
    gal.add(s);
  }
  // Brennerkorb (gelocht wirkt durch dunkle Fläche) und Dochtrad seitlich
  lathe([[0.012, 0.256], [0.016, 0.262], [0.017, 0.276], [0.011, 0.284], [0.006, 0.288], [0, 0.288]], brassDark, 24);
  const knobAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.05, 6), brassMat);
  knobAxle.rotation.z = Math.PI / 2; knobAxle.position.set(0.03, 0.262, 0); g.add(knobAxle);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.005, 18), brassMat);
  knob.rotation.z = Math.PI / 2; knob.position.set(0.057, 0.262, 0); g.add(knob);
  const knurl = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0012, 4, 18), brassDark);
  knurl.rotation.y = Math.PI / 2; knurl.position.set(0.057, 0.262, 0); g.add(knurl);

  // Flamme: flaches, nach oben spitzes Leuchtblatt + Glühen
  const flameGeo = new THREE.LatheGeometry(V2([[0, 0], [0.006, 0.004], [0.007, 0.012], [0.004, 0.022], [0, 0.032]]), 16);
  const flame = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.scale.set(1.5, 1, 0.45);
  flame.position.y = 0.29;
  g.add(flame);
  const core = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0x5a7aff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  core.scale.set(1.1, 0.3, 0.35);
  core.position.y = 0.289;
  g.add(core);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa850, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.22 }));
  glow.scale.setScalar(0.12);
  glow.position.y = 0.31;
  g.add(glow);

  // Glaszylinder mit Bauch
  const chim = V2([[0.019, 0.26], [0.02, 0.27], [0.026, 0.29], [0.028, 0.305], [0.024, 0.325], [0.015, 0.35], [0.014, 0.42], [0.0145, 0.43]]);
  const chimGeo = new THREE.LatheGeometry(chim, 32);
  const cb = new THREE.Mesh(chimGeo, glassMat(0.14, 0.3, '0.06, 0.05, 0.04', { side: THREE.BackSide }));
  const cf = new THREE.Mesh(chimGeo, glassMat(0.18, 0.55, '0.18, 0.15, 0.12'));
  cb.renderOrder = 2; cf.renderOrder = 4;
  g.add(cb, cf);

  // Kugelschirm: mattiert, geätzt, von innen beleuchtet; Rand oben gewellt
  const shadePts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const a = -Math.PI * 0.42 + t * Math.PI * 0.8;
    shadePts.push(new THREE.Vector2(Math.cos(a) * 0.088, 0.355 + Math.sin(a) * 0.088));
  }
  shadePts.unshift(new THREE.Vector2(0.034, 0.27), new THREE.Vector2(0.034, 0.276));
  const shadeGeo = new THREE.LatheGeometry(shadePts, 64);
  // gewellter Rand: oberste Ringe radial modulieren
  const sp = shadeGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
    const k = THREE.MathUtils.smoothstep(y, 0.39, 0.43);
    if (k > 0) {
      const a = Math.atan2(z, x);
      const f = 1 + Math.sin(a * 12) * 0.07 * k;
      sp.setX(i, x * f); sp.setZ(i, z * f);
      sp.setY(i, y + Math.cos(a * 12) * 0.004 * k);
    }
  }
  shadeGeo.computeVertexNormals();
  // Helligkeit über die Höhe: auf Flammenhöhe am hellsten, zum Fuß und zum Wellenrand hin satter und dunkler
  const shadeCol = new Float32Array(sp.count * 3);
  for (let i = 0; i < sp.count; i++) {
    const y = sp.getY(i);
    const k = 0.5 + 0.5 * Math.exp(-(((y - 0.335) / 0.045) ** 2));
    shadeCol.set([k, k * (0.82 + 0.18 * k), k * (0.6 + 0.4 * k)], i * 3);
  }
  shadeGeo.setAttribute('color', new THREE.BufferAttribute(shadeCol, 3));
  const etch = T.toTexture(etchedCanvas());
  // Selbstleuchtend statt beleuchtet: das Punktlicht sitzt im Kolben und würde ihn sonst überstrahlen
  const shadeBase = new THREE.Color(1.5, 0.92, 0.48);
  const shadeMat = new THREE.MeshBasicMaterial({ color: shadeBase.clone(), map: etch, vertexColors: true, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false });
  shadeMat.userData.base = shadeBase;
  const shade = new THREE.Mesh(shadeGeo, shadeMat);
  shade.renderOrder = 3;
  g.add(shade);
  // Schirmhalterring
  const holder = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.0025, 6, 40), brassMat);
  holder.rotation.x = Math.PI / 2; holder.position.y = 0.276; g.add(holder);

  const flicker = (t) => 1 + Math.sin(t * 7.3) * 0.025 + Math.sin(t * 13.1 + 1.7) * 0.02 + Math.sin(t * 23.7) * 0.012;
  return { group: g, flame, glow, shadeMat, flicker };
}

// ---------------------------------------------------------------- Zusammenbau
export function buildSideTableDecor({ brassMat, glowTex, light }) {
  const group = new THREE.Group();
  // Bücherstapel: unten Halbleder mit marmorierten Deckeln, oben der Gedichtband in Ganzleder
  // mit Goldschnitt; ihn nimmt man im Sessel zum Lesen in die Hand (bleibt deshalb beweglich)
  const b1 = book({ w: 0.15, l: 0.21, h: 0.034, leather: [52, 70, 44], title: 'DICKENS', seed: 21, boards: ['#3b4a6a', '#a8743c', '#6c2a22', '#d8c49a', '#24304a'] });
  b1.position.set(0.035, 0, 0.07);
  b1.rotation.y = 0.18;
  const b2 = book({ w: 0.12, l: 0.17, h: 0.026, leather: [92, 26, 20], title: 'GEDICHTE', seed: 33, gilt: true, ribbon: { color: 0x7a1018, drop: 0.034 } });
  b2.position.set(0.045, 0.034, 0.075);
  b2.rotation.y = 0.42;
  b2.userData.dynamic = b2.userData.noShadow = b2.userData.noContact = true; // nicht in gebackene Schatten
  group.add(b1, b2);

  const lamp = oilLamp({ brassMat, glowTex });
  lamp.group.position.set(-0.08, 0, -0.06);
  lamp.group.rotation.y = 0.6;
  group.add(lamp.group);

  const base = light.intensity;
  const update = (dt, t) => {
    const f = lamp.flicker(t);
    lamp.flame.scale.set(1.5 * (2 - f), f, 0.45);
    lamp.glow.material.opacity = 0.22 * f;
    lamp.shadeMat.color.copy(lamp.shadeMat.userData.base).multiplyScalar(f);
    light.intensity = base * f;
  };
  return { group, update, poemBook: b2 };
}
