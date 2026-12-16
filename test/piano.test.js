import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isBlack, keyLayout, noteForCode, shiftBase, KEY_CODES, BASE_MIN, BASE_MAX, noteName } from '../src/pianoKeys.js';
import { adventCandles } from '../src/advent.js';

test('Klaviatur hat 52 weiße und 36 schwarze Tasten', () => {
  const { keys, whites } = keyLayout();
  assert.equal(keys.length, 88);
  assert.equal(whites, 52);
  assert.equal(keys.filter((k) => k.black).length, 36);
});

test('schwarze Tasten liegen auf der Fuge zwischen ihren Nachbarn', () => {
  const { keys } = keyLayout();
  const at = (m) => keys.find((k) => k.midi === m);
  assert.ok(isBlack(61) && !isBlack(60) && !isBlack(64) && !isBlack(65));
  assert.equal(at(61).x, at(60).x + 0.5);
  assert.equal(at(62).x - at(60).x, 1);
  // zwischen E und F liegt keine schwarze Taste
  assert.equal(at(65).x - at(64).x, 1);
});

test('Computertasten: A ist der Grundton, W der Halbton darüber, Ä die Quarte der nächsten Oktave', () => {
  assert.equal(noteForCode('KeyA', 60), 60);
  assert.equal(noteForCode('KeyW', 60), 61);
  assert.equal(noteForCode('KeyK', 60), 72);
  assert.equal(noteForCode('Quote', 60), 77);
  assert.equal(noteForCode('KeyQ', 60), null);
  // jeder Ton höchstens einmal belegt
  assert.equal(new Set(KEY_CODES.map(([, o]) => o)).size, KEY_CODES.length);
});

test('Oktave verschieben bleibt im Tonumfang', () => {
  assert.equal(shiftBase(60, 1), 72);
  assert.equal(shiftBase(BASE_MAX, 1), BASE_MAX);
  assert.equal(shiftBase(BASE_MIN, -1), BASE_MIN);
  assert.equal(noteName(60), 'C4');
  assert.equal(noteName(70), 'Ais4');
});

test('Adventskranz: Kerzen nach den Adventssonntagen', () => {
  // 2026: 1. Advent am 29. November, 4. Advent am 20. Dezember
  assert.equal(adventCandles(new Date(2026, 10, 28)), 4); // vor dem Advent: festlich alle
  assert.equal(adventCandles(new Date(2026, 10, 29)), 1);
  assert.equal(adventCandles(new Date(2026, 11, 5)), 1);
  assert.equal(adventCandles(new Date(2026, 11, 6)), 2);
  assert.equal(adventCandles(new Date(2026, 11, 17)), 3);
  assert.equal(adventCandles(new Date(2026, 11, 20)), 4);
  assert.equal(adventCandles(new Date(2026, 11, 26)), 4);
  // Heiligabend an einem Sonntag ist selbst der vierte Advent (2023)
  assert.equal(adventCandles(new Date(2023, 11, 3)), 1);
  assert.equal(adventCandles(new Date(2023, 11, 24)), 4);
  assert.equal(adventCandles(new Date(2023, 11, 23)), 3);
});
