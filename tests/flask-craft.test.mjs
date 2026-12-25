import test from 'node:test';
import assert from 'node:assert/strict';
import {generateFlask,craftFlask,flaskChargesUse,flaskBase} from '../src/items/flasks.mjs';
import {createGame,perform} from '../src/core/engine.mjs';
let seed=5;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648};
test('flask currency crafting follows original rules',()=>{
  const f=generateFlask(rnd,30,'t1');f.rarity='normal';f.affixes=[];f.name=flaskBase(f.baseId).name;
  assert.equal(craftFlask(f,'alteration',rnd),'改造石只能用于魔法药剂。');
  assert.equal(craftFlask(f,'transmute',rnd),null);
  assert.equal(f.rarity,'magic');assert.ok(f.affixes.length>=1&&f.affixes.length<=2);
  if(f.affixes.length===1){assert.equal(craftFlask(f,'augment',rnd),null);assert.equal(f.affixes.length,2);}
  assert.ok(craftFlask(f,'augment',rnd));
  assert.equal(craftFlask(f,'alteration',rnd),null);
  assert.equal(craftFlask(f,'bauble',rnd),null);assert.equal(f.quality,1);
  assert.equal(craftFlask(f,'scour',rnd),null);
  assert.equal(f.rarity,'normal');assert.equal(f.affixes.length,0);
});
test('flask-craft action spends currency',()=>{
  const s=createGame('shadow',3);
  const f=generateFlask(rnd,30,'t2');f.rarity='normal';f.affixes=[];
  s.flaskBag=[f];s.currency.transmute=1;
  assert.equal(perform(s,'flask-craft',{id:'t2',currency:'transmute'}).ok,true);
  assert.equal(s.currency.transmute,0);
  assert.equal(perform(s,'flask-craft',{id:'t2',currency:'alteration'}).ok,false);
});
test('reduced charges use prefix lowers consumption',()=>{
  const f=generateFlask(rnd,30,'t3');
  f.affixes=[{id:'masons',name:'石匠的',stat:'chargesUsePct',value:-.3}];
  assert.ok(flaskChargesUse(f)<flaskBase(f.baseId).chargesUse);
});
