import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../src/core/engine.mjs';
import {huntView} from '../src/ui/hunt-view.mjs';
test('hunt view lists hunts without bounty system',()=>{
  const s=createGame('witch',42);
  assert.equal('bounties' in s,false);
  assert.match(huntView(s),/追猎/);
});
