import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QualityGovernor, guessTier, forcedTier, bloomSize } from '../src/quality.js';

// n Sekunden lang Bilder mit fester Dauer einspeisen; liefert alle Stufenwechsel
function run(g, seconds, dt) {
  const changes = [];
  for (let t = 0; t < seconds; t += dt) {
    const r = g.sample(dt);
    if (r) changes.push(r);
  }
  return changes;
}

test('Startstufe: schwache Grafik und kleine Handys starten niedrig', () => {
  assert.equal(guessTier({ mobile: true, gpu: 'Mali-G52 MC2' }), 'low');
  assert.equal(guessTier({ mobile: true, memory: 2, cores: 8 }), 'low');
  assert.equal(guessTier({ mobile: true, memory: 8, cores: 8, gpu: 'Adreno (TM) 740' }), 'mid');
  assert.equal(guessTier({ mobile: true, gpu: 'Apple GPU' }), 'mid');
  assert.equal(guessTier({ mobile: false, cores: 4, gpu: 'NVIDIA GeForce RTX 3060' }), 'high');
  assert.equal(guessTier({ mobile: false, gpu: 'SwiftShader' }), 'low');
});

test('Stufe aus dem Link', () => {
  assert.equal(forcedTier('?q=low'), 'low');
  assert.equal(forcedTier('?gast=Anna&q=high'), 'high');
  assert.equal(forcedTier('?q=ultra'), null);
  assert.equal(forcedTier(''), null);
});

test('während der Wartezeit wird nicht gemessen', () => {
  const g = new QualityGovernor('high');
  assert.deepEqual(run(g, 1.4, 0.2), []);
  assert.equal(g.tier, 'high');
});

test('dauerhaft langsam: Abstieg Stufe für Stufe bis ganz unten', () => {
  const g = new QualityGovernor('high');
  assert.deepEqual(run(g, 20, 1 / 20), ['mid', 'low']);
  assert.equal(g.tier, 'low');
});

test('flüssig: Aufstieg erst nach mehreren guten Fenstern', () => {
  const g = new QualityGovernor('low');
  assert.deepEqual(run(g, 5, 1 / 60), []);
  assert.deepEqual(run(g, 10, 1 / 60), ['mid', 'high']);
});

test('kein Pendeln: Stufe, die nach Aufstieg zu langsam war, bleibt gesperrt', () => {
  const g = new QualityGovernor('mid');
  assert.deepEqual(run(g, 10, 1 / 60), ['high']);
  assert.deepEqual(run(g, 4, 1 / 30), ['mid']);
  assert.deepEqual(run(g, 30, 1 / 60), []);
  assert.equal(g.tier, 'mid');
});

test('einzelner Aussetzer führt nicht zum Abstieg', () => {
  const g = new QualityGovernor('high');
  run(g, 2, 1 / 60);
  assert.equal(g.sample(2.5), null);
  assert.deepEqual(run(g, 6, 1 / 60), []);
  assert.equal(g.tier, 'high');
});

test('hold() verwirft angefangene Messung', () => {
  const g = new QualityGovernor('high');
  run(g, 2.5, 1 / 60);
  run(g, 1.5, 1 / 25);
  g.hold(1);
  assert.deepEqual(run(g, 6, 1 / 60), []);
  assert.equal(g.tier, 'high');
});

test('Leuchten rechnet unabhängig von der Auflösungsstufe immer gleich groß', () => {
  // der Composer meldet Puffergröße = CSS-Größe × pixelRatio
  for (const pr of [1, 1.5, 2]) {
    assert.deepEqual(bloomSize(400 * pr, 860 * pr, pr), [800, 1720]);
  }
});
