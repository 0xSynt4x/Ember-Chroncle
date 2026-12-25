import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform,advanceGame,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {grantMechanicGem} from './mechanic-sources.mjs';

function opening(){
  const s=createGame('witch',91);grantMechanicGem(s,'rune','mine');assert.equal(s.runes.mode,'mine');s.running=true;
  advanceGame(s,.25);s.enemy.hp=s.enemy.maxHp=1e5;s.enemy.interval=10;
  advanceGame(s,1.25);assert.equal(s.enemy.rune.remaining,3);return s;
}
test.skip('reject impossible rune stock, timers and overlapping phases',()=>{
  const s=opening();assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  for(const patch of [{stock:4},{stock:3,regen:.5},{regen:.1},{chains:-1}]){
    const bad=structuredClone(s);Object.assign(bad.runes,patch);assert.throws(()=>deserializeGame(serializeGame(bad)),/符阵/);
  }
  const forgedMode=structuredClone(s);forgedMode.runes.mode='trap';
  assert.equal(deserializeGame(serializeGame(forgedMode)).runes.mode,'mine');
  const unknownCache=structuredClone(s);unknownCache.runes.mode='unknown';
  assert.equal(deserializeGame(serializeGame(unknownCache)).runes.mode,'mine');
  for(const patch of [{remaining:4},{placed:1},{timer:.25}]){
    const bad=structuredClone(s);Object.assign(bad.enemy.rune,patch);assert.throws(()=>deserializeGame(serializeGame(bad)),/符阵/);
  }
});
test.skip('changing area while charged discards the sequence without refunding stock',()=>{
  const s=opening();s.highestZone=1;assert.ok(perform(s,'zone',{zoneId:1}).ok);
  assert.equal(s.runes.stock,0);advanceGame(s,.25);assert.equal(s.enemy.rune.remaining,0);assert.equal(s.runes.hits,0);
});
