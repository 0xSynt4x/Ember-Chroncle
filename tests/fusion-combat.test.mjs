import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,generateItem,perform,serializeGame,deserializeGame,getStats} from '../src/core/engine.mjs';
import {fusionOffer} from '../src/items/fusion.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';

test('equipped fusion keeps health ratio, catalyst, RNG and offline parity',()=>{
  const s=createGame('witch',931);s.level=100;s.gold=1e6;s.currency.chaos=6;
  const [item,donor]=s.inventory=[generateItem(s,95,'rare','ring1'),generateItem(s,68,'rare','ring2')];
  item.prefixes=[];item.suffixes=[makePobMod(item,'FireResist1',()=>0)];item.catalyst={tag:'life',quality:20};
  donor.prefixes=[makePobMod(donor,'IncreasedLife7',()=>0)];donor.suffixes=[];
  assert.ok(perform(s,'equip',{id:item.id}).ok);s.playerHp=getStats(s).maxHp*.4;
  const seed=s.seed,choice=fusionOffer(s,item,donor).choices[0],before=getStats(s).maxHp;
  assert.ok(perform(s,'fuse',{id:item.id,donorId:donor.id,mod:choice.id}).ok);
  assert.deepEqual(item.prefixes,[choice]);assert.equal(item.catalyst.quality,20);assert.equal(s.seed,seed);
  assert.ok(getStats(s).maxHp>before);
  assert.ok(Math.abs(s.playerHp/getStats(s).maxHp-.4)<1e-8);
  s.running=true;const save=serializeGame(s),a=deserializeGame(save),b=deserializeGame(save);
  advanceGame(a,3600);claimOffline(b,3600);assert.ok(a.kills>0);
  for(const k of ['kills','seed','gold','equipment','inventory','playerHp'])assert.deepEqual(a[k],b[k],k);
});
