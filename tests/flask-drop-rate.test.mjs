import test from 'node:test';
import assert from 'node:assert/strict';
import {DROP_RULES} from '../src/core/engine.mjs';

test('flask and tincture drop chance is 1% for normal monsters and bosses', () => {
  assert.equal(DROP_RULES.flask, .01);
  assert.equal(DROP_RULES.tincture, .01);
});
