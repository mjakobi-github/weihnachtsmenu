import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeMenu, decodeMenu, normalizeMenu, resolveMenu, STORE_KEY } from '../src/menuSource.js';

const SAMPLE = {
  title: 'Weihnachtsmenü',
  date: '„zum Heiligen Abend“',
  courses: [
    { label: 'Vorspeise', dish: 'Forelle & Rote Bete', desc: 'mit Meerrettich <schaum>', wine: 'Riesling' },
    { label: 'Dessert', dish: 'Parfait 🎄', tag: 'vegetarisch' },
  ],
  footer: 'Frohe Weihnachten',
  monogramm: 'MJ',
  gast: 'Jürgen',
};

function memStore(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m };
}
const throwingStore = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
const FILE = { beispiel: false, title: 'Aus der Datei', courses: [{ label: 'A', dish: 'B' }] };
const EXAMPLE = { beispiel: true, title: 'Beispiel', courses: [{ label: 'A', dish: 'B' }] };
const NOW = 1_800_000_000_000;

test('Rundreise erhält Umlaute, Emoji und Sonderzeichen exakt', async () => {
  const s = await encodeMenu(SAMPLE);
  assert.match(s, /^1\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(await decodeMenu(s), SAMPLE);
});

test('jede Kürzung des Links wird erkannt', async () => {
  const s = await encodeMenu(SAMPLE);
  for (let n = 0; n < s.length; n++) {
    await assert.rejects(decodeMenu(s.slice(0, n)), `Kürzung auf ${n} Zeichen nicht erkannt`);
  }
});

test('normalizeMenu repariert fehlerhafte Felder', () => {
  const r = normalizeMenu({ title: 42, courses: [{ label: 'X', dish: null }, 'kaputt'], monogramm: 'ABCDE' });
  assert.equal(r.menu.title, '42');
  assert.equal(r.menu.courses.length, 1);
  assert.equal(r.menu.courses[0].dish, '');
  assert.equal(r.monogram, 'AB');
  assert.deepEqual(normalizeMenu(null).menu.courses, []);
});

test('Link hat Vorrang und wird gespeichert', async () => {
  const store = memStore();
  const hash = '#m=' + (await encodeMenu(SAMPLE));
  const r = await resolveMenu({ hash, loadFile: async () => FILE, storage: store, now: NOW });
  assert.equal(r.source, 'link');
  assert.equal(r.menu.title, 'Weihnachtsmenü');
  assert.equal(r.guest, 'Jürgen');
  assert.ok(store.getItem(STORE_KEY));
});

test('neu laden ohne Hash zeigt das gespeicherte Link-Menü statt des Beispiels', async () => {
  const store = memStore();
  await resolveMenu({ hash: '#m=' + (await encodeMenu(SAMPLE)), loadFile: async () => EXAMPLE, storage: store, now: NOW });
  const r = await resolveMenu({ hash: '', loadFile: async () => EXAMPLE, storage: store, now: NOW + 3600e3 });
  assert.equal(r.source, 'stored');
  assert.equal(r.menu.title, 'Weihnachtsmenü');
});

test('ein echtes Menü aus der Datei schlägt das gespeicherte Link-Menü', async () => {
  const store = memStore();
  await resolveMenu({ hash: '#m=' + (await encodeMenu(SAMPLE)), loadFile: async () => FILE, storage: store, now: NOW });
  const r = await resolveMenu({ hash: '', loadFile: async () => FILE, storage: store, now: NOW + 60e3 });
  assert.equal(r.source, 'file');
  assert.equal(r.menu.title, 'Aus der Datei');
});

test('gespeichertes Menü verfällt nach 48 Stunden', async () => {
  const store = memStore();
  await resolveMenu({ hash: '#m=' + (await encodeMenu(SAMPLE)), loadFile: async () => FILE, storage: store, now: NOW });
  const r = await resolveMenu({ hash: '', loadFile: async () => EXAMPLE, storage: store, now: NOW + 49 * 3600e3 });
  assert.equal(r.source, 'example');
});

test('gesperrter Speicher führt nicht zum Absturz', async () => {
  const r1 = await resolveMenu({ hash: '#m=' + (await encodeMenu(SAMPLE)), loadFile: async () => FILE, storage: throwingStore, now: NOW });
  assert.equal(r1.source, 'link');
  const r2 = await resolveMenu({ hash: '', loadFile: async () => FILE, storage: throwingStore, now: NOW });
  assert.equal(r2.source, 'file');
});

test('kaputter Link liefert Fehler statt eines Menüs', async () => {
  const s = await encodeMenu(SAMPLE);
  const r = await resolveMenu({ hash: '#m=' + s.slice(0, -7), loadFile: async () => FILE, storage: memStore(), now: NOW });
  assert.equal(r.error, 'broken');
  assert.equal(r.menu, null);
});

test('Datei mit beispiel-Flag wird als Beispiel markiert', async () => {
  const r = await resolveMenu({ hash: '', loadFile: async () => EXAMPLE, storage: memStore(), now: NOW });
  assert.equal(r.source, 'example');
});

test('fehlende Datei fällt auf das eingebaute Beispiel zurück', async () => {
  const r = await resolveMenu({ hash: '', loadFile: async () => { throw new Error('404'); }, storage: memStore(), now: NOW, fallback: EXAMPLE });
  assert.equal(r.source, 'example');
  assert.equal(r.menu.title, 'Beispiel');
});
