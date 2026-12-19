import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QualityGovernor, FramePacer, guessTier, forcedTier, bloomSize, pixelRatioFor, tierSettings, TIERS, LEAN_TIERS } from '../src/quality.js';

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

// Gerät mit fester Renderzeit simulieren: im halben Takt dauert ein Bild mindestens 1/30 s
function runDevice(g, seconds, work) {
  const changes = [];
  for (let t = 0; t < seconds;) {
    const dt = g.halved ? Math.max(work, 1 / 30) : Math.max(work, 1 / 60);
    const r = g.sample(dt);
    if (r) changes.push(r);
    t += dt;
  }
  return changes;
}

test('halber Takt: Handy mit 40 fps behält die Stufe und rendert gleichmäßig mit 30', () => {
  const g = new QualityGovernor('mid', { halfRate: true });
  assert.deepEqual(runDevice(g, 20, 1 / 40), []);
  assert.equal(g.tier, 'mid');
  assert.equal(g.halved, true);
});

test('halber Takt: ohne halfRate (Desktop) bleibt es bei der vollen Rate', () => {
  const g = new QualityGovernor('mid');
  assert.deepEqual(runDevice(g, 20, 1 / 45), []);
  assert.equal(g.halved, false);
});

test('halber Takt: hält auch 30 fps nicht, geht es eine Stufe hinunter', () => {
  const g = new QualityGovernor('mid', { halfRate: true });
  assert.deepEqual(runDevice(g, 10, 1 / 22), ['low']);
});

test('halber Takt: Probe findet zurück zur vollen Rate, wenn das Gerät wieder schnell ist', () => {
  const g = new QualityGovernor('high', { halfRate: true, probeEvery: 10 });
  runDevice(g, 10, 1 / 40);
  assert.equal(g.halved, true);
  assert.deepEqual(runDevice(g, 20, 1 / 70), []);
  assert.equal(g.halved, false);
  assert.equal(g.tier, 'high');
});

test('halber Takt: gescheiterte Probe kehrt zum halben Takt zurück, ohne Stufenwechsel', () => {
  const g = new QualityGovernor('mid', { halfRate: true, probeEvery: 6 });
  let halvedTime = 0, total = 0;
  for (let i = 0; i < 30; i++) {
    const before = g.halved;
    assert.deepEqual(runDevice(g, 2, 1 / 40), []);
    total += 2;
    if (before) halvedTime += 2;
  }
  assert.equal(g.tier, 'mid');
  // Probefenster sind kurz: die meiste Zeit läuft der halbe Takt
  assert.ok(halvedTime / total > 0.6, String(halvedTime / total));
});

test('halber Takt: knapp über 30 fps bleibt es bei der vollen Rate (sonst oft nur 20–25 fps)', () => {
  const g = new QualityGovernor('low', { halfRate: true });
  assert.deepEqual(runDevice(g, 20, 1 / 33), []);
  assert.equal(g.halved, false);
});

test('halber Takt: hält die unterste Stufe ihn nicht, wird wieder voll gerendert', () => {
  const g = new QualityGovernor('low', { halfRate: true });
  runDevice(g, 6, 1 / 40);
  assert.equal(g.halved, true);
  // das Gerät wird langsamer (andere Ansicht, Wärme)
  runDevice(g, 6, 1 / 24);
  assert.equal(g.halved, false);
  assert.equal(g.tier, 'low');
});

test('halber Takt: fitsHalfRate meldet, ob ein Bild sicher unter 1/30 s bleibt', () => {
  const g = new QualityGovernor('low', { halfRate: true });
  assert.equal(g.fitsHalfRate, true);
  runDevice(g, 6, 1 / 33);
  assert.equal(g.fitsHalfRate, false);
  runDevice(g, 6, 1 / 45);
  assert.equal(g.fitsHalfRate, true);
});

test('gebremste Bilder: nie ein Stufenwechsel, aber fitsHalfRate fällt, wenn 30 fps nicht halten', () => {
  const g = new QualityGovernor('high', { halfRate: true });
  const changes = [];
  for (let t = 0; t < 10; t += 1 / 24) { const r = g.sample(1 / 24, true); if (r) changes.push(r); }
  assert.deepEqual(changes, []);
  assert.equal(g.tier, 'high');
  assert.equal(g.fitsHalfRate, false);
});

test('halber Takt: Aufstieg nur aus der vollen Rate', () => {
  const g = new QualityGovernor('low', { halfRate: true });
  assert.deepEqual(runDevice(g, 15, 1 / 60), ['mid', 'high']);
  assert.equal(g.halved, false);
});

test('Stufen auf Handys und Tablets: weniger MSAA, Mittelstufe mit günstigen Materialien', () => {
  assert.equal(tierSettings('high', { mobile: true }).msaa, 2);
  assert.equal(tierSettings('mid', { mobile: true }).msaa, 0);
  assert.equal(tierSettings('mid', { mobile: true }).cheapMaterials, true);
  assert.equal(tierSettings('high', { mobile: true }).cheapMaterials, false);
  assert.equal(tierSettings('mid', { mobile: false }), TIERS.mid);
});

test('Leuchten rechnet unabhängig von der Auflösungsstufe immer gleich groß', () => {
  // der Composer meldet Puffergröße = CSS-Größe × pixelRatio
  for (const pr of [1, 1.5, 2]) {
    assert.deepEqual(bloomSize(400 * pr, 860 * pr, pr), [800, 1720]);
  }
});

test('Leuchten in der niedrigen Stufe halb so groß', () => {
  assert.deepEqual(bloomSize(1000, 600, 1, 1), [1000, 600]);
  assert.deepEqual(bloomSize(800, 480, 0.8, 1), [1000, 600]);
});

test('Auflösung: Handys und Tablets höchstens 1,5×, Desktop bis 2×', () => {
  assert.equal(pixelRatioFor('high', { dpr: 3, width: 412, height: 915, mobile: true }), 1.5);
  assert.equal(pixelRatioFor('high', { dpr: 3, width: 412, height: 915, mobile: false }), 2);
  assert.equal(pixelRatioFor('mid', { dpr: 1, width: 1920, height: 1080 }), 1);
});

test('Auflösung: niedrige Stufe begrenzt die Bildpunkte großer Tablets', () => {
  // Tablet quer: 1138×543 CSS-Pixel (Tab S5e mit Browserleisten)
  const pr = pixelRatioFor('low', { dpr: 2.25, width: 1138, height: 543, mobile: true });
  assert.ok(pr < 1 && pr > 0.75, String(pr));
  assert.ok(1138 * 543 * pr * pr <= 400_000);
  // Handy im Hochformat bleibt bei 1×
  assert.equal(pixelRatioFor('low', { dpr: 2.6, width: 412, height: 915, mobile: true }), 1);
});

// Bildschirm mit hz Hertz für n Sekunden simulieren; liefert die gerenderten Bilder pro Sekunde
// (gemessen in der letzten Sekunde, nach der Einschwingzeit)
function pace(p, hz, seconds, minInterval = 0, t0 = 1000) {
  const step = 1000 / hz;
  let rendered = 0;
  const total = Math.round(hz * seconds);
  for (let i = 0; i < total; i++) {
    const ts = t0 + i * step;
    if (p.tick(ts, minInterval) && i >= total - hz) rendered++;
  }
  return rendered;
}

test('Bildtakt: 120 Hz wird auf 60 Bilder/s halbiert', () => {
  assert.equal(pace(new FramePacer(), 120, 3), 60);
});

test('Bildtakt: 60 Hz und 90 Hz bleiben unverändert (gleichmäßig, kein Ruckeln)', () => {
  assert.equal(pace(new FramePacer(), 60, 3), 60);
  assert.equal(pace(new FramePacer(), 90, 3), 90);
});

test('Bildtakt: 144 Hz ergibt 72 Bilder/s, nie unter 60', () => {
  assert.equal(pace(new FramePacer(), 144, 3), 72);
});

test('Bildtakt mit roundUp (Handys): nie mehr als 60 Bilder/s, gleichmäßig', () => {
  assert.equal(pace(new FramePacer({ roundUp: true }), 144, 3), 48);
  assert.equal(pace(new FramePacer({ roundUp: true }), 120, 3), 60);
  assert.equal(pace(new FramePacer({ roundUp: true }), 90, 3), 45);
  assert.equal(pace(new FramePacer({ roundUp: true }), 60, 3), 60);
  assert.equal(pace(new FramePacer({ roundUp: true }), 30, 3), 30);
  const p = new FramePacer({ roundUp: true });
  assert.equal(p.interval, 1000 / 60);
  pace(p, 144, 3);
  assert.ok(Math.abs(p.interval - 3000 / 144) < 0.01);
});

test('halber Takt: ein Handy, das 48 Bilder/s auf 144 Hz hält, bleibt bei voller Rate', () => {
  const g = new QualityGovernor('high', { halfRate: true });
  g.setFrameBudget(3 / 144);
  assert.deepEqual(runDevice(g, 20, 3 / 144), []);
  assert.equal(g.halved, false);
  // schafft es den Takt nicht (38 fps), rendert es gleichmäßig mit halbem Takt
  assert.deepEqual(runDevice(g, 20, 1 / 38), []);
  assert.equal(g.halved, true);
});

test('Bildtakt: vor der ersten Messung wird jedes Bild gerendert', () => {
  const p = new FramePacer();
  for (let i = 0; i < 10; i++) assert.equal(p.tick(1000 + i * 1000 / 120), true);
});

test('Bildtakt: langsames Gerät wird nicht zusätzlich gebremst', () => {
  // schafft nur 30 Bilder/s auf 120 Hz: Rückrufe kommen dann nur alle ~33 ms
  assert.equal(pace(new FramePacer(), 30, 3), 30);
});

test('Drosselung beim Menü: etwa 15 Bilder/s, unabhängig von der Bildwiederholrate', () => {
  for (const hz of [60, 90, 120]) {
    const n = pace(new FramePacer(), hz, 3, 1000 / 15);
    assert.ok(n >= 14 && n <= 16, `${hz} Hz → ${n}`);
  }
});

// Bildzeit je Stufe wie gemessen auf einem Rechner mit Intel HD Graphics 620
function laptop(g) {
  if (g.tier === 'high') return 0.080;
  if (g.tier === 'mid') return g.lean ? 0.024 : 0.059;
  return 0.017;
}
function runLaptop(g, seconds, work = laptop) {
  const changes = [];
  for (let t = 0; t < seconds;) {
    const w = work(g);
    const dt = g.halved ? Math.max(w, 1 / 30) : Math.max(w, 1 / 60);
    const r = g.sample(dt);
    if (r) changes.push(r);
    t += dt;
  }
  return changes;
}

test('Sparmodus: schwacher Rechner bleibt in der mittleren Stufe und rendert gleichmäßig mit halbem Takt', () => {
  const g = new QualityGovernor('high', { lean: true });
  assert.deepEqual(runLaptop(g, 60), ['mid', 'mid']);
  assert.equal(g.tier, 'mid');
  assert.equal(g.lean, true);
  assert.equal(g.halved, true);
});

test('Sparmodus: hält auch er den halben Takt nicht, geht es in die niedrige Stufe', () => {
  const g = new QualityGovernor('mid', { lean: true });
  // ein Aufstiegsversuch, danach ist die mittlere Stufe gesperrt
  assert.deepEqual(runLaptop(g, 60, (x) => (x.tier === 'low' ? 0.017 : 0.045)), ['mid', 'low', 'mid', 'low']);
  assert.equal(g.tier, 'low');
  assert.equal(g.lean, true);
});

test('Sparmodus: ohne die Option steigt der Rechner wie bisher ab', () => {
  const g = new QualityGovernor('high');
  assert.deepEqual(runLaptop(g, 60), ['mid', 'low', 'mid', 'low']);
  assert.equal(g.tier, 'low');
  assert.equal(g.lean, false);
});

test('Sparmodus: Einstellungen wie auf Handys, mittlere Stufe mit begrenzter Bildpunktzahl', () => {
  const mid = tierSettings('mid', { lean: true });
  assert.equal(mid.msaa, 0);
  assert.equal(mid.cheapMaterials, true);
  assert.equal(mid.fireShadow, true);
  assert.equal(mid.maxPixels, LEAN_TIERS.mid.maxPixels);
  assert.equal(tierSettings('high', { lean: true }).msaa, 2);
  assert.equal(tierSettings('mid'), TIERS.mid);
  // Vollbild 1920 × 1080: Auflösung so weit gesenkt, dass höchstens die Obergrenze gerendert wird,
  // noch schärfer als in der niedrigen Stufe
  const pr = pixelRatioFor('mid', { dpr: 1, width: 1920, height: 1080, settings: mid });
  assert.ok(1920 * 1080 * pr * pr <= LEAN_TIERS.mid.maxPixels);
  assert.ok(pr > pixelRatioFor('low', { dpr: 1, width: 1920, height: 1080 }));
  assert.equal(pixelRatioFor('mid', { dpr: 1, width: 1580, height: 790, settings: mid }), 0.74);
  assert.equal(pixelRatioFor('mid', { dpr: 1, width: 1920, height: 1080 }), 1);
});

test('Bildtakt: dauert ein Bild länger als ein Bildwechsel, wird der verspätete Rückruf gerendert', () => {
  const p = new FramePacer({ roundUp: true });
  pace(p, 90, 2);
  // 90 Hz, jedes zweite Bild; jedes gerenderte Bild verzögert den folgenden Rückruf auf 22,2 ms
  let ts = 5000, rendered = 0;
  for (let i = 0; i < 90; i++) {
    const r = p.tick(ts);
    if (r) rendered++;
    ts += r ? 2000 / 90 : 1000 / 90;
  }
  const seconds = (ts - 5000) / 1000;
  assert.ok(rendered / seconds > 44, `${(rendered / seconds).toFixed(1)} Bilder/s`);
});
