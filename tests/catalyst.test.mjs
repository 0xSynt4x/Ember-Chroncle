import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES} from '../src/core/data.mjs';
import {createGame,generateItem,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {createTestGame as createGameFixture} from './helpers.mjs';

// Catalysts, the invented essence, the invented veiled stone and the
// placeholder jewel currency were removed outright: deferred mechanisms
// keep no placeholder currency, entry or save field.
test('removed invented currencies have no entry and reject atomically',()=>{
  for(const id of ['jewel','essence','veiled','tempering','tailoring','instilling','enkindling'])
    assert.equal(CURRENCIES.some(c=>c.id===id),false,id);
  const s=createGameFixture('scion',834651);s.level=100;
  const item=generateItem(s,100,'rare','ring1');s.inventory=[item];
  for(const action of [{type:'catalyze',p:{id:item.id,tag:'life'}},
    {type:'craft',p:{id:item.id,currency:'essence'}},
    {type:'craft',p:{id:item.id,currency:'veiled'}},
    {type:'currency-use',p:{currency:'enkindling'}},
    {type:'currency-use',p:{currency:'bauble'}}]){
    const before=structuredClone(s);
    assert.equal(perform(s,action.type,action.p).ok,false,action.type);
    assert.deepEqual(s,before,action.type);
  }
});
test('forged catalyst fields invalidate a save',()=>{
  const s=createGameFixture('scion',834652);s.level=100;
  const item=generateItem(s,100,'rare','ring1');s.inventory=[item];
  assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  item.catalyst={tag:'life',quality:5};
  assert.throws(()=>deserializeGame(serializeGame(s)));
});
