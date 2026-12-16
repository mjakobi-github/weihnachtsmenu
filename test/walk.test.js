import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WALK, STAND, PIANO_STAND, ARMCHAIR_STAND, OBSTACLES, resolve, isFree, move, stepToward, pickFloor, findPath, clearLine } from '../src/walk.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test('freier Punkt bleibt unverändert', () => {
  assert.ok(isFree(0, 3));
  const p = resolve(0, 3);
  assert.ok(near(p.x, 0) && near(p.z, 3));
});

test('Punkt im Tisch wird an den Rand geschoben', () => {
  const p = resolve(0, 1.2);
  const d = Math.hypot(p.x - 0, p.z - 0.9);
  assert.ok(d >= 0.86 + WALK.radius - 1e-6, `Abstand ${d}`);
  assert.ok(isFree(p.x, p.z));
});

test('Wände halten den Gast im Raum', () => {
  const p = resolve(10, -10);
  assert.ok(p.x <= 4 - WALK.radius + 1e-9 && p.z >= -5 + WALK.radius - 1e-9);
});

test('Kamin (Rechteck) ist nicht begehbar, auch nicht von innen', () => {
  assert.ok(!isFree(0, -4.5));
  const p = resolve(0, -4.2);
  assert.ok(p.z >= -3.95 + WALK.radius - 1e-6);
});

test('alle aufgelösten Punkte sind frei', () => {
  for (let x = -4; x <= 4; x += 0.37) {
    for (let z = -5; z <= 5; z += 0.41) {
      const p = resolve(x, z);
      assert.ok(isFree(p.x, p.z), `(${x.toFixed(2)}, ${z.toFixed(2)}) → (${p.x}, ${p.z})`);
    }
  }
});

test('Bewegung tunnelt nicht durch den Tisch', () => {
  const p = move(0, 2.4, 0, -3.5);
  assert.ok(p.z > 0.9, `landet bei z=${p.z}`);
});

test('Hingehen erreicht ein freies Ziel', () => {
  let s = { x: 0, z: 2.5, done: false };
  for (let i = 0; i < 400 && !s.done; i++) s = stepToward(s.x, s.z, 2.5, 3.5, WALK.speed / 60);
  assert.ok(near(s.x, 2.5, 0.03) && near(s.z, 3.5, 0.03));
});

test('Hingehen gleitet um den Tisch und bleibt nicht ewig hängen', () => {
  let s = { ...STAND, done: false };
  let i = 0;
  for (; i < 2000 && !s.done; i++) s = stepToward(s.x, s.z, -0.2, -1.0, WALK.speed / 60);
  assert.ok(s.done, 'muss enden');
  assert.ok(isFree(s.x, s.z));
});

test('Startpunkt nach dem Aufstehen ist frei', () => {
  assert.ok(isFree(STAND.x, STAND.z));
  assert.ok(OBSTACLES.length > 0);
});

test('Tipp auf die hintere Tischhälfte führt vor den Tisch, nicht dahinter', () => {
  // vom Stehplatz schräg nach unten auf die Tischplatte
  const o = { x: 0, y: 1.62, z: 2.55 };
  const d = { x: 0, y: -0.86 / Math.hypot(0.86, 1.95), z: -1.95 / Math.hypot(0.86, 1.95) };
  const p = pickFloor(o, d);
  assert.ok(p.obstacle);
  assert.ok(p.z >= 0.9 + 0.86 - 0.05, `Kante zum Gast hin, z=${p.z}`);
  const r = resolve(p.x, p.z);
  assert.ok(r.z > 0.9 + 0.86, `Ziel vor dem Tisch, z=${r.z}`);
});

test('Tipp auf freien Boden trifft den Boden', () => {
  const p = pickFloor({ x: 0, y: 1.62, z: 2.55 }, { x: 0.6, y: -0.8, z: 0 });
  assert.ok(!p.obstacle);
  assert.ok(Math.abs(p.x - 1.215) < 1e-6 && Math.abs(p.z - 2.55) < 1e-6);
});

test('Tipp über den Horizont ergibt kein Ziel', () => {
  assert.equal(pickFloor({ x: 0, y: 1.62, z: 2 }, { x: 0, y: 0.1, z: -1 }), null);
});

test('Weg führt um Stuhl und Tisch herum zum Kamin', () => {
  const start = resolve(-0.41, 1.96);
  const path = findPath(start.x, start.z, -1.0, -2.0);
  assert.ok(path.length >= 2, `Wegpunkte: ${path.length}`);
  const end = path[path.length - 1];
  assert.ok(near(end.x, -1.0, 1e-6) && near(end.z, -2.0, 1e-6));
  let a = start;
  for (const p of path) { assert.ok(clearLine(a, p), `Strecke blockiert bis (${p.x}, ${p.z})`); a = p; }
});

test('Weg von hinter dem Tisch zurück vor den Tisch', () => {
  const path = findPath(0, -0.8, STAND.x, STAND.z);
  assert.ok(path.length >= 2);
  let a = { x: 0, z: -0.8 };
  for (const p of path) { assert.ok(clearLine(a, p)); a = p; }
});

test('freie Sicht ergibt direkten Weg', () => {
  const path = findPath(0, 2.6, 2, 3.5);
  assert.equal(path.length, 1);
});

test('Stehplatz am Pianino ist frei und vom eigenen Platz aus erreichbar', () => {
  assert.ok(isFree(PIANO_STAND.x, PIANO_STAND.z));
  const path = findPath(STAND.x, STAND.z, PIANO_STAND.x, PIANO_STAND.z);
  assert.ok(path.length > 0);
  const end = path[path.length - 1];
  assert.ok(Math.hypot(end.x - PIANO_STAND.x, end.z - PIANO_STAND.z) < 1e-6);
});

test('Stehplatz am Ohrensessel ist frei und vom eigenen Platz aus erreichbar', () => {
  assert.ok(isFree(ARMCHAIR_STAND.x, ARMCHAIR_STAND.z));
  const path = findPath(STAND.x, STAND.z, ARMCHAIR_STAND.x, ARMCHAIR_STAND.z);
  assert.ok(path.length > 0);
  const end = path[path.length - 1];
  assert.ok(Math.hypot(end.x - ARMCHAIR_STAND.x, end.z - ARMCHAIR_STAND.z) < 1e-6);
});

test('Pianino, Bank und Anrichte sind nicht begehbar', () => {
  assert.ok(!isFree(2.2, 4.6)); // Pianino
  assert.ok(!isFree(2.2, 3.97)); // Bank
  assert.ok(!isFree(-3.7, 2.6)); // Anrichte
});
