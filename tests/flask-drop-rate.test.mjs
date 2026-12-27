import test from 'node:test';
import assert from 'node:assert/strict';
import {DROP_RULES} from '../src/core/engine.mjs';

test('flask drop chance is 1%; tincture sealed (3.23, drops only to 3.19)', () => {
  assert.equal(DROP_RULES.flask, .01);
  assert.equal(DROP_RULES.tincture, undefined);
});
