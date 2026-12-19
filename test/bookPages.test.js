import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_COUNT, pageHTML, firstOfView, step, tapTurn, swipeTurn } from '../src/bookPages.js';

test('Titelblatt und vier Gedichtseiten', () => {
  assert.equal(PAGE_COUNT, 5);
  assert.match(pageHTML(0), /Gedichte/);
  assert.match(pageHTML(3), /drauß’/);
  // jede Verszeile ein eigenes Element (hängender Einzug, wenn sie umbricht)
  assert.equal(pageHTML(3).match(/<span class="ln">/g).length, 34);
  for (let i = 0; i < PAGE_COUNT; i++) assert.doesNotMatch(pageHTML(i), /undefined|null/);
});

test('Doppelseiten: Titelblatt rechts allein, dann [1,2] und [3,4]', () => {
  assert.equal(firstOfView(0, 2), -1);
  assert.equal(firstOfView(1, 2), 1);
  assert.equal(firstOfView(2, 2), 1);
  assert.equal(firstOfView(4, 2), 3);
  assert.equal(firstOfView(3, 1), 3);
});

test('Blättern bleibt an den Rändern stehen', () => {
  assert.equal(step(-1, 1, 2), 1);
  assert.equal(step(1, 1, 2), 3);
  assert.equal(step(3, 1, 2), 3);
  assert.equal(step(-1, -1, 2), -1);
  assert.equal(step(3, -1, 2), 1);
  assert.equal(step(4, 1, 1), 4);
  assert.equal(step(0, -1, 1), 0);
  assert.equal(step(0, 1, 1), 1);
});

test('Tipp blättert nur am äußeren Rand der angetippten Seite', () => {
  // u: Lage des Tipps innerhalb der angetippten Seite (0 = links, 1 = rechts)
  assert.equal(tapTurn(0.1, 'left'), -1);
  assert.equal(tapTurn(0.5, 'left'), 0);
  assert.equal(tapTurn(0.9, 'left'), 0); // Falz, nicht Rand
  assert.equal(tapTurn(0.1, 'right'), 0);
  assert.equal(tapTurn(0.9, 'right'), 1);
  assert.equal(tapTurn(0.1, 'single'), -1);
  assert.equal(tapTurn(0.5, 'single'), 0);
  assert.equal(tapTurn(0.9, 'single'), 1);
});

test('Wischen blättert mit Finger oder Stift, Ziehen mit der Maus markiert nur Text', () => {
  assert.equal(swipeTurn(-80, 5, 'touch'), 1);
  assert.equal(swipeTurn(80, 5, 'pen'), -1);
  assert.equal(swipeTurn(-80, 5, 'mouse'), 0);
  assert.equal(swipeTurn(-30, 0, 'touch'), 0);
  assert.equal(swipeTurn(-60, 80, 'touch'), 0); // eher senkrecht: scrollen
});
