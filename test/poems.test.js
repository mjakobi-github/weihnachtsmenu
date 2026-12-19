import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POEMS } from '../src/poems.js';

const lines = (p) => p.stanzas.flat();

test('vier Gedichte in der Reihenfolge des Bandes', () => {
  assert.deepEqual(POEMS.map((p) => p.author), ['Rainer Maria Rilke', 'Christian Morgenstern', 'Theodor Storm', 'Joseph von Eichendorff']);
  assert.deepEqual(POEMS.map((p) => p.title), ['Advent', 'Die drei Spatzen', 'Knecht Ruprecht', 'Weihnachten']);
});

test('Anfangszeilen wortgetreu nach der Ausgabe', () => {
  assert.deepEqual(POEMS.map((p) => lines(p)[0]), [
    'Es treibt der Wind im Winterwalde',
    'In einem leeren Haselstrauch',
    'Von drauß’ vom Walde komm ich her;',
    'Markt und Straßen stehn verlassen,',
  ]);
});

test('Rilke in der Fassung von 1913, Eichendorff in vier Strophen zu vier Zeilen', () => {
  assert.equal(lines(POEMS[0])[1], 'die Flockenherde wie ein Hirt,');
  assert.equal(lines(POEMS[0]).length, 8);
  assert.deepEqual(POEMS[3].stanzas.map((s) => s.length), [4, 4, 4, 4]);
});

test('Storm vollständig mit Schlussstrophe', () => {
  assert.deepEqual(POEMS[2].stanzas.map((s) => s.length), [30, 4]);
  assert.equal(lines(POEMS[2]).at(-1), 'Sind’s gute Kind’, sind’s böse Kind’?');
});

test('kein Wiki-Markup, keine leeren Zeilen, jede Ausgabe genannt', () => {
  for (const p of POEMS) {
    assert.ok(p.source.length > 5);
    for (const l of lines(p)) {
      assert.ok(l.trim().length > 0 && l === l.trim(), `Zeile „${l}“`);
      assert.doesNotMatch(l, /[<{[]|'''/);
    }
  }
});
