import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,getStats,perform,deserializeGame,serializeGame,advanceGame,claimOffline,generateItem} from '../src/core/engine.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {damageView} from '../src/ui/damage-view.mjs';

test('a connected build converts elemental hits to chaos and retains distinct gains after reload',()=>{
  const s=createGame('witch',77);s.level=100;
  assert.ok(perform(s,'allocate-path',{nodeId:'pob-885'}).ok);
  function equip(item){
    s.inventory.push(item);
    const result=perform(s,'equip',{id:item.id,slot:item.slot});
    assert.ok(result.ok,result.message);
  }
  for(const slot of ['ring2','amulet']){
    const jewellery=generateItem(s,100,'normal',slot);
    jewellery.rarity='rare';
    jewellery.suffixes=['Strength9','Intelligence9'].map(id=>makePobMod(jewellery,id,()=>.999999));
    equip(jewellery);
  }
  equip(generateItem(s,100,'unique','body',undefined,'pob/unique/body/Incandescent Heart'));
  const extra=getStats(s).damageParts.chaos;
  assert.ok(extra>0);
  equip(generateItem(s,100,'unique','ring1',undefined,'pob/unique/ring/Original Sin'));
  const stats=getStats(s);assert.ok(stats.damageParts.chaos>0);
  assert.equal(stats.damageParts.fire,0);
  assert.ok(stats.damageParts.chaos>extra);
  const chaos=stats.hitPaths.filter(p=>p.path.at(-1)==='chaos');
  assert.ok(chaos.some(p=>p.gain));assert.ok(chaos.some(p=>!p.gain));
  assert.match(damageView(stats),/额外获得 · 火焰 → 混沌/);
  assert.deepEqual(getStats(deserializeGame(serializeGame(s))).hitPaths,stats.hitPaths);
  s.running=true;const other=structuredClone(s);claimOffline(other,20);
  for(let i=0;i<80;i++)advanceGame(s,.25);
  assert.equal(s.kills,other.kills);assert.ok(s.kills);assert.equal(s.seed,other.seed);
});
test('a native elemental spell cannot use the physical gain, but a physical attack can',()=>{
  for(const id of ['warrior','witch']){
    const s=createGame(id,19);s.level=50;
    assert.ok(perform(s,'allocate-path',{nodeId:'pob-25168'}).ok);
    assert.equal(getStats(s).hitPaths.some(p=>p.gain&&p.path[0]==='physical'),id==='warrior');
  }
});
