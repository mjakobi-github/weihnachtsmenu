import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_COUNT, pageHTML, firstOfView, step } from '../src/bookPages.js';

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
