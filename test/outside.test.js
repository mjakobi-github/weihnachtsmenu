import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foldSkyU } from '../src/outside.js';

const MOON = 0.4, GLOW = 0.22;
// Abstand eines gefalteten u zum nächsten Mond im gespiegelt wiederholten Bild
const moonDist = (u) => {
  const t = ((u % 2) + 2) % 2;
  const shown = t <= 1 ? t : 2 - t;
  return Math.abs(shown - MOON);
};

test('mittlerer Abschnitt bleibt unverändert', () => {
  for (const u of [-0.15, 0, 0.4, 1, 1.35]) assert.equal(foldSkyU(u, MOON, GLOW), u);
});

test('außerhalb nie ein gespiegelter Mond', () => {
  for (let u = -12; u <= 12; u += 0.01) {
    if (u > -0.18 && u < 1.38) continue;
    const f = foldSkyU(u, MOON, GLOW);
    assert.ok(moonDist(f) >= GLOW - 1e-9, `u=${u.toFixed(2)} → ${f}`);
  }
});

test('Faltung ist stetig', () => {
  let prev = foldSkyU(-12, MOON, GLOW);
  for (let u = -12; u <= 12; u += 0.001) {
    const f = foldSkyU(u, MOON, GLOW);
    assert.ok(Math.abs(f - prev) < 0.0011, `Sprung bei u=${u.toFixed(3)}`);
    prev = f;
  }
});
