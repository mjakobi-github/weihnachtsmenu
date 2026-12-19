import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { pointShadowTaps } from '../src/lighting.js';

test('Punktlicht-Schatten: feste Versätze statt gedrehtem Muster, 2D-Schatten unverändert', () => {
  const before = THREE.ShaderChunk.shadowmap_pars_fragment;
  assert.equal(pointShadowTaps(4), true);
  const after = THREE.ShaderChunk.shadowmap_pars_fragment;
  const point = after.slice(after.indexOf('float getPointShadow'));
  assert.match(point, /const vec2 pcfTaps\[ 4 \]/);
  assert.match(point, /shadow \*= 0\.250000;/);
  assert.doesNotMatch(point.slice(0, point.indexOf('#elif')), /interleavedGradientNoise/);
  // die Schatten anderer Lichtarten behalten ihr Muster
  const count = (s) => s.split('vogelDiskSample( 0, 5, phi )').length;
  assert.equal(count(after), count(before));
  // ein zweiter Aufruf findet das Muster nicht mehr und ändert nichts
  assert.equal(pointShadowTaps(4), false);
  assert.equal(THREE.ShaderChunk.shadowmap_pars_fragment, after);
});
