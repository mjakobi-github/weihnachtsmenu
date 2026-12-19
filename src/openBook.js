// Das aufschlagbare Gegenstück zum Gedichtband vom Beistelltisch. Es teilt Maße, Leder und
// Schnitt mit dem liegenden Band (userData.book aus sidetable.js) und hat dasselbe lokale
// System: Rücken bei -x, Länge entlang z (Kopf bei -z), Deckel oben. setOpen(k) klappt die
// obere Hälfte um die Rückenachse nach links; bei k = 1 liegt das Buch flach aufgeschlagen.
// Gebaut wird es erst beim ersten Lesen.
import * as THREE from 'three';
import * as T from './textures.js';
import { mulberry32 } from './util.js';

// Papier mit angedeuteten Zeilen (zum Lesen dient die HTML-Seite). left: linke Seite, deren
// Falz rechts liegt; ihre Fläche läuft vom Falz nach außen (u gespiegelt), daher gespiegelt gemalt.
function pageCanvas(left, seed) {
  const W = 256, H = 352;
  const c = T.canvas(W, H), ctx = c.getContext('2d');
  if (left) { ctx.translate(W, 0); ctx.scale(-1, 1); }
  ctx.fillStyle = '#efe4c8'; ctx.fillRect(0, 0, W, H);
  const gx = left ? W : 0;
  const shade = ctx.createLinearGradient(gx, 0, W - gx, 0);
  shade.addColorStop(0, 'rgba(90,60,30,0.38)'); shade.addColorStop(0.18, 'rgba(90,60,30,0.06)'); shade.addColorStop(1, 'rgba(90,60,30,0)');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
  const rnd = mulberry32(seed);
  ctx.fillStyle = 'rgba(70,50,35,0.35)';
  ctx.fillRect(W * 0.34, 46, W * 0.32, 5);
  let y = 78;
  while (y < H - 40) {
    for (let k = 0; k < 4 && y < H - 40; k++, y += 11) ctx.fillRect(W * 0.2, y, W * (0.38 + rnd() * 0.24), 2);
    y += 12;
  }
  return c;
}

export function buildOpenBook(closed) {
  const { w, l, h, t, cover, plain, edge, paper, ribbonColor } = closed.userData.book;
  const group = new THREE.Group();
  const half = h / 2 - t; // Höhe eines Seitenblocks
  const pw = w - 0.004, pl = l - 0.007;
  const hingeX = -w / 2, hingeY = h / 2;

  const pageMat = (left, seed) => new THREE.MeshStandardMaterial({ map: T.toTexture(pageCanvas(left, seed)), roughness: 0.92 });
  // Seitenoberfläche, die sich beim Aufschlagen wölbt: vom Falz hoch, am Vorderschnitt flach
  const pageSurface = (mat) => {
    const geo = new THREE.PlaneGeometry(pw, pl, 18, 1);
    geo.rotateX(-Math.PI / 2);
    geo.translate(pw / 2, 0, 0);
    const base = Float32Array.from(geo.attributes.position.array);
    const m = new THREE.Mesh(geo, mat);
    return { mesh: m, base };
  };

  // rechte Hälfte: Unterdeckel und untere Lagen, bleibt liegen
  const right = new THREE.Group();
  const rCover = new THREE.Mesh(new THREE.BoxGeometry(w, t, l), [plain, plain, plain, cover, plain, plain]);
  rCover.position.set(0, t / 2, 0);
  const rBlock = new THREE.Mesh(new THREE.BoxGeometry(pw, half, pl), [edge, edge, paper, paper, edge, edge]);
  rBlock.position.set(hingeX + pw / 2 + 0.002, t + half / 2, 0);
  const rPage = pageSurface(pageMat(false, 5));
  rPage.mesh.position.set(hingeX + 0.002, hingeY + 0.0004, 0);
  right.add(rCover, rBlock, rPage.mesh);
  group.add(right);

  // linke Hälfte: dreht sich um die Rückenachse
  const hinge = new THREE.Group();
  hinge.position.set(hingeX, hingeY, 0);
  const lCover = new THREE.Mesh(new THREE.BoxGeometry(w, t, l), [plain, plain, cover, plain, plain, plain]);
  lCover.position.set(w / 2, h / 2 - t / 2, 0);
  const lBlock = new THREE.Mesh(new THREE.BoxGeometry(pw, half, pl), [edge, edge, paper, paper, edge, edge]);
  lBlock.position.set(pw / 2 + 0.002, half / 2, 0);
  // Seitenfläche der linken Hälfte zeigt im geschlossenen Buch nach unten
  const lPage = pageSurface(pageMat(true, 9));
  lPage.mesh.rotation.z = Math.PI;
  lPage.mesh.scale.x = -1;
  lPage.mesh.position.set(0.002, -0.0004, 0);
  hinge.add(lCover, lBlock, lPage.mesh);
  group.add(hinge);

  // Lesebändchen über der rechten Seite, vom Kopf bis über den Fuß hinaus
  let ribbon = null;
  if (ribbonColor != null) {
    ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.0064, l + 0.03), new THREE.MeshStandardMaterial({ color: ribbonColor, roughness: 0.45, side: THREE.DoubleSide }));
    ribbon.rotation.x = -Math.PI / 2;
    group.add(ribbon);
  }

  // Wölbung: y-Versatz je nach Abstand d vom Falz (0 … pw), am Falz leicht eingezogen
  const bend = (surf, k) => {
    const pos = surf.mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const d = surf.base[i * 3] / pw;
      const lift = k * (0.009 * Math.sin(Math.PI * Math.pow(d, 0.6)) - 0.004 * Math.pow(1 - d, 6));
      pos.setY(i, surf.base[i * 3 + 1] + lift);
    }
    pos.needsUpdate = true;
    surf.mesh.geometry.computeVertexNormals();
  };

  const setOpen = (k) => {
    hinge.rotation.z = k * Math.PI;
    bend(rPage, k);
    bend(lPage, k); // die linke Fläche ist gespiegelt eingesetzt: ihr +y zeigt aufgeschlagen nach oben
    if (ribbon) {
      ribbon.visible = k > 0.6;
      ribbon.position.set(hingeX + pw * 0.35, hingeY + 0.0015 + 0.009 * k, 0);
    }
  };
  setOpen(0);
  group.traverse((o) => { o.userData.dynamic = true; });

  return {
    group, setOpen,
    // Doppelseite in Metern und ihre Mitte (Falz) im lokalen System
    pageRect: { w: 2 * w, h: l },
    center: new THREE.Vector3(hingeX, hingeY, 0),
  };
}
