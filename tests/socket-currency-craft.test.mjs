import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES} from '../src/core/data.mjs';
import {createGame,generateItem,perform,serializeGame,deserializeGame,craftPreflight} from '../src/core/engine.mjs';
import {createTestGame} from './helpers.mjs';

function game(seed=777){
  const s=createTestGame('ranger',seed);s.level=100;
  for(const c of CURRENCIES)s.currency[c.id]=100;
  return s;
}
const reload=s=>deserializeGame(serializeGame(s));

test('jeweller/fusing/chromatic work on crafting-page gear like the original',()=>{
  const s=game();
  const item=generateItem(s,85,'rare','body');s.inventory=[item];
  for(const id of ['jeweller','fusing','chromatic']){
    assert.equal(craftPreflight(s,item,id),null,id);
    const result=perform(s,'craft',{id:item.id,currency:id});
    assert.ok(result.ok,`${id}: ${result.message}`);
    assert.equal(s.currency[id],99,id);
    assert.ok(item.sockets.colors.length>=1&&item.sockets.colors.length<=6);
    assert.deepEqual(item.sockets.linkGroups.flat().sort((a,b)=>a-b),
      item.sockets.colors.map((_,i)=>i));
    assert.ok(item.sockets.colors.every(c=>['红','绿','蓝'].includes(c)),'plain chromatic never makes white');
    reload(s);
  }
});

test('socket orbs reject corrupted, mirrored and socketless gear atomically',()=>{
  const s=game();
  const item=generateItem(s,85,'rare','body');s.inventory=[item];
  item.corrupted=true;
  for(const id of ['jeweller','fusing','chromatic']){
    const before=structuredClone(s);
    assert.equal(perform(s,'craft',{id:item.id,currency:id}).ok,false,id);
    assert.deepEqual(s,before,id);
  }
  item.corrupted=false;item.mirrored=true;
  assert.equal(perform(s,'craft',{id:item.id,currency:'jeweller'}).ok,false);
  const ring=generateItem(s,85,'rare','ring1');s.inventory=[ring];
  assert.match(craftPreflight(s,ring,'jeweller'),/没有插槽/);
});

test('jeweller respects item-level socket cap and works on uniques',()=>{
  const s=game();
  const low=generateItem(s,10,'rare','body');s.inventory=[low];
  for(let i=0;i<20;i++){
    assert.ok(perform(s,'craft',{id:low.id,currency:'jeweller'}).ok);
    assert.ok(low.sockets.colors.length<=3,'ilvl 10 caps at 3 sockets');
  }
  let unique;
  for(let i=0;i<50&&!unique;i++){
    const candidate=generateItem(s,85,'unique','body');
    if(candidate.sockets?.colors.length)unique=candidate;
  }
  assert.ok(unique);
  s.inventory=[unique];
  const result=perform(s,'craft',{id:unique.id,currency:'chromatic'});
  assert.ok(result.ok,result.message);
  reload(s);
});
