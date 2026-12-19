// Freies Umhergehen im Raum: begehbare Fläche, Hindernisse und Bewegung mit Gleiten an Kanten.
// Bewusst ohne three.js, damit es sich mit `node --test` prüfen lässt.

// Raum (Innenmaße, siehe room.js): x −4…4, z −5…5
export const WALK = {
  radius: 0.28, // „Körper“ des Gastes
  bounds: { x0: -4, x1: 4, z0: -5, z1: 5 },
  speed: 1.35, // m/s
  eye: 1.62, // Augenhöhe im Stehen
};

// Kreise: { x, z, r }   Rechtecke: { x0, x1, z0, z1 }
export const OBSTACLES = [
  { x: 0, z: 0.9, r: 0.86, h: 0.8 }, // Tisch samt Tischdecke
  { x: -1.12, z: 1.0, r: 0.34, h: 1.05 }, // Stuhl links
  { x: 1.12, z: 1.0, r: 0.34, h: 1.05 }, // Stuhl rechts
  { x: 0, z: 2.15, r: 0.32, h: 1.05 }, // Stuhl des Gastes vor dem Gedeck
  { x: -2.65, z: -3.25, r: 1.12, h: 2.7 }, // Weihnachtsbaum mit Geschenken
  { x0: -4, x1: -2.65, z0: -5, z1: -3.25, h: 2.7 }, // Ecke hinter dem Baum
  { x: 1.85, z: -3.3, r: 0.52, h: 1.2 }, // Ohrensessel
  { x: 0.57, z: -3.44, r: 0.3, h: 1.1 }, // Beistelltisch mit Lampe (SIDE_TABLE in room.js)
  { x0: -1.25, x1: 1.25, z0: -5, z1: -3.95, h: 1.35 }, // Kamin mit Herdplatte und Kamingitter
  { x0: -4, x1: -3.44, z0: 1.73, z1: 3.47, h: 1.0 }, // Anrichte an der Westwand
  { x0: 1.43, x1: 2.97, z0: 4.3, z1: 5, h: 1.4 }, // Pianino an der Rückwand
  { x0: 1.8, x1: 2.6, z0: 3.79, z1: 4.15, h: 0.52 }, // Klavierbank
];

// Stehplatz neben dem Stuhl des Gastes: hierhin beim Aufstehen, von hier aus Hinsetzen
export const STAND = { x: 0.6, z: 2.5 };
// Stehplatz hinter der Klavierbank: hierhin beim Aufstehen vom Klavier, von hier aus Hinsetzen
export const PIANO_STAND = { x: 2.2, z: 3.45 };
// Stehplatz vor dem Ohrensessel: hierhin beim Aufstehen, von hier aus Hinsetzen
export const ARMCHAIR_STAND = { x: 1.2, z: -2.7 };

// Schiebt einen Punkt aus allen Hindernissen und Wänden heraus (mehrere Durchgänge,
// damit sich Hindernisse nicht gegenseitig wieder hineinschieben).
export function resolve(x, z, radius = WALK.radius, obstacles = OBSTACLES, bounds = WALK.bounds) {
  const p = push(x, z, radius, obstacles, bounds);
  if (!overlaps(p.x, p.z, radius, obstacles, bounds)) return p;
  // eingeklemmt zwischen Hindernissen: nächsten freien Punkt ringförmig suchen
  for (let r = 0.05; r < 4; r += 0.05) {
    const n = Math.ceil((2 * Math.PI * r) / 0.05);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      const qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r;
      if (!overlaps(qx, qz, radius, obstacles, bounds)) return { x: qx, z: qz };
    }
  }
  return p;
}

function overlaps(x, z, radius, obstacles, bounds) {
  const e = 1e-7;
  if (x < bounds.x0 + radius - e || x > bounds.x1 - radius + e || z < bounds.z0 + radius - e || z > bounds.z1 - radius + e) return true;
  for (const o of obstacles) {
    if ('r' in o) {
      if (Math.hypot(x - o.x, z - o.z) < o.r + radius - e) return true;
    } else {
      const cx = Math.min(Math.max(x, o.x0), o.x1), cz = Math.min(Math.max(z, o.z0), o.z1);
      if (Math.hypot(x - cx, z - cz) < radius - e) return true;
    }
  }
  return false;
}

function push(x, z, radius, obstacles, bounds) {
  for (let pass = 0; pass < 8; pass++) {
    let moved = false;
    const bx = Math.min(Math.max(x, bounds.x0 + radius), bounds.x1 - radius);
    const bz = Math.min(Math.max(z, bounds.z0 + radius), bounds.z1 - radius);
    if (bx !== x || bz !== z) { x = bx; z = bz; moved = true; }
    for (const o of obstacles) {
      if ('r' in o) {
        const dx = x - o.x, dz = z - o.z;
        const min = o.r + radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min) {
          const d = Math.sqrt(d2) || 1e-6;
          const nx = d2 ? dx / d : 0, nz = d2 ? dz / d : 1;
          x = o.x + nx * min; z = o.z + nz * min;
          moved = true;
        }
      } else {
        // nächster Punkt des Rechtecks; liegt der Mittelpunkt innen, zur nächsten Kante hinaus
        const cx = Math.min(Math.max(x, o.x0), o.x1), cz = Math.min(Math.max(z, o.z0), o.z1);
        const dx = x - cx, dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 === 0) {
          // nur Richtungen, die nicht in eine Wand führen
          const all = [[o.x0 - radius - x, 0], [o.x1 + radius - x, 0], [0, o.z0 - radius - z], [0, o.z1 + radius - z]];
          let out = all.filter(([ox, oz]) => x + ox >= bounds.x0 + radius && x + ox <= bounds.x1 - radius &&
              z + oz >= bounds.z0 + radius && z + oz <= bounds.z1 - radius);
          if (!out.length) out = all;
          out.sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
          x += out[0][0]; z += out[0][1];
          moved = true;
        } else if (d2 < radius * radius) {
          const d = Math.sqrt(d2);
          x = cx + (dx / d) * radius; z = cz + (dz / d) * radius;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  return { x, z };
}

export function isFree(x, z, radius = WALK.radius) {
  return !overlaps(x, z, radius, OBSTACLES, WALK.bounds);
}

// Ein Bewegungsschritt um (dx, dz) mit Gleiten an Hindernissen; lange Schritte werden
// unterteilt, damit man nicht durch dünne Hindernisse „tunnelt“.
export function move(x, z, dx, dz, radius = WALK.radius) {
  const len = Math.hypot(dx, dz);
  const n = Math.max(1, Math.ceil(len / 0.08));
  for (let i = 0; i < n; i++) {
    const p = resolve(x + dx / n, z + dz / n, radius);
    x = p.x; z = p.z;
  }
  return { x, z };
}

// Ein Frame „Hingehen“ zu einem Ziel: gibt die neue Position und ob das Ziel erreicht
// ist (oder man festhängt und nicht mehr vorankommt) zurück.
export function stepToward(x, z, tx, tz, maxStep, radius = WALK.radius) {
  const dx = tx - x, dz = tz - z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.02) return { x: tx, z: tz, done: true };
  const k = Math.min(1, maxStep / dist);
  const p = move(x, z, dx * k, dz * k, radius);
  const progress = dist - Math.hypot(tx - p.x, tz - p.z);
  return { x: p.x, z: p.z, done: progress < maxStep * 0.15 };
}

// Wohin führt ein Tipp? Strahl (Ursprung o, Richtung d, jeweils {x,y,z}) wird abgelaufen, bis er
// den Boden oder ein Möbelstück trifft; getroffen wird dessen Fußpunkt (vor dem Möbel bleibt man
// dann stehen). null, wenn der Strahl nicht nach unten zeigt.
export function pickFloor(o, d, maxDist = 12, obstacles = OBSTACLES) {
  if (d.y > -0.02) return null;
  const tFloor = -o.y / d.y;
  const tEnd = Math.min(tFloor, maxDist);
  for (let t = 0; t < tEnd; t += 0.03) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    for (const ob of obstacles) {
      if (y > ob.h || !inFootprint(ob, x, z)) continue;
      // zurück bis zur zugewandten Kante, damit man vor dem Möbel stehen bleibt, nicht dahinter
      let tb = t;
      while (tb > 0 && inFootprint(ob, o.x + d.x * tb, o.z + d.z * tb)) tb -= 0.02;
      return { x: o.x + d.x * tb, z: o.z + d.z * tb, obstacle: true };
    }
  }
  return { x: o.x + d.x * tEnd, z: o.z + d.z * tEnd, obstacle: false };
}

function inFootprint(ob, x, z) {
  return 'r' in ob ? Math.hypot(x - ob.x, z - ob.z) < ob.r : x > ob.x0 && x < ob.x1 && z > ob.z0 && z < ob.z1;
}

// ---------------------------------------------------------------- Wegfindung
// A* auf einem 10-cm-Raster der begehbaren Fläche, danach geglättet (nur Eckpunkte,
// zwischen denen man frei geradeaus gehen kann).
const CELL = 0.1;
let grid = null;

function buildGrid() {
  const { x0, x1, z0, z1 } = WALK.bounds;
  const nx = Math.round((x1 - x0) / CELL), nz = Math.round((z1 - z0) / CELL);
  const free = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) free[j * nx + i] = isFree(x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL) ? 1 : 0;
  }
  return { nx, nz, free };
}

// Raster vorab berechnen (z. B. beim Aufstehen), damit der erste Tipp nicht ruckelt
export function prepareWalk() {
  grid ||= buildGrid();
}

const cellOf = (x, z) => {
  const { x0, z0 } = WALK.bounds;
  return [Math.floor((x - x0) / CELL), Math.floor((z - z0) / CELL)];
};
const centerOf = (i, j) => ({ x: WALK.bounds.x0 + (i + 0.5) * CELL, z: WALK.bounds.z0 + (j + 0.5) * CELL });

// freie Sicht: die gerade Strecke a→b berührt kein Hindernis
export function clearLine(a, b) {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(len / 0.04));
  for (let k = 0; k <= n; k++) {
    if (!isFree(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n)) return false;
  }
  return true;
}

// nächste freie Rasterzelle (Start oder Ziel liegen evtl. knapp in einem Hindernis)
function nearestFreeCell(g, i, j) {
  for (let r = 0; r < 30; r++) {
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const a = i + di, b = j + dj;
        if (a >= 0 && b >= 0 && a < g.nx && b < g.nz && g.free[b * g.nx + a]) return [a, b];
      }
    }
  }
  return null;
}

// Weg von (sx,sz) nach (tx,tz): Liste von Wegpunkten ohne den Start, endet am (freien) Ziel.
// Leere Liste, wenn kein Weg existiert.
export function findPath(sx, sz, tx, tz) {
  const goal = resolve(tx, tz);
  const start = resolve(sx, sz); // gerundete Positionen können minimal im Hindernis liegen
  if (clearLine(start, goal)) return [goal];
  grid ||= buildGrid();
  const g = grid;
  const s = nearestFreeCell(g, ...cellOf(sx, sz));
  const t = nearestFreeCell(g, ...cellOf(goal.x, goal.z));
  if (!s || !t) return [];
  const N = g.nx * g.nz;
  const cost = new Float32Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const si = s[1] * g.nx + s[0], ti = t[1] * g.nx + t[0];
  const h = (i) => {
    const dx = Math.abs((i % g.nx) - t[0]), dz = Math.abs(Math.floor(i / g.nx) - t[1]);
    return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
  };
  // kleiner Binär-Heap nach f = Kosten + Schätzung
  const heap = [];
  const push = (f, i) => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top;
  };
  cost[si] = 0;
  push(h(si), si);
  const steps = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  while (heap.length) {
    const [, cur] = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === ti) break;
    const ci = cur % g.nx, cj = Math.floor(cur / g.nx);
    for (const [di, dj, c] of steps) {
      const a = ci + di, b = cj + dj;
      if (a < 0 || b < 0 || a >= g.nx || b >= g.nz) continue;
      const n = b * g.nx + a;
      if (!g.free[n] || closed[n]) continue;
      // diagonal nicht an Ecken vorbei schneiden
      if (di && dj && (!g.free[cj * g.nx + a] || !g.free[b * g.nx + ci])) continue;
      const nc = cost[cur] + c;
      if (nc < cost[n]) { cost[n] = nc; from[n] = cur; push(nc + h(n), n); }
    }
  }
  if (from[ti] === -1 && ti !== si) return [];
  const cells = [];
  for (let k = ti; k !== -1; k = from[k]) cells.push(centerOf(k % g.nx, Math.floor(k / g.nx)));
  cells.reverse();
  cells[cells.length - 1] = goal;
  // glätten: von jedem Punkt aus zum weitesten noch frei sichtbaren springen
  const out = [];
  let a = start, k = 0;
  while (k < cells.length) {
    let far = k;
    for (let m = cells.length - 1; m > k; m--) { if (clearLine(a, cells[m])) { far = m; break; } }
    out.push(cells[far]);
    a = cells[far];
    k = far + 1;
  }
  return out;
}
