import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,`${actual} ≠ ${expected}`);

function gameWithBoot(english,rng=()=>.999999){
  const state=createGame('scion',916);state.level=100;equipGemAttributes(state);
  const base=ITEM_BASES.find(candidate=>candidate.english===english);assert.ok(base,english);
  const boots=applyBase(generateItem(state,100,'normal','boots'),base,rng);
  state.inventory.push(boots);
  const result=perform(state,'equip',{id:boots.id});assert.equal(result.ok,true,result.message);
  return {state,boots};
}

test('PoB accuracy boots scale attack lightning damage by completed 200-point accuracy steps',()=>{
  for(const english of ['Cloudwhisper Boots','Windbreak Boots','Stormrider Boots']){
    const state=createGame('scion',916);state.level=100;equipGemAttributes(state);
    const before=getStats(state);
    const {state:equipped}=gameWithBoot(english);
    const after=getStats(equipped);
    const steps=Math.floor(after.accuracy/200);
    assert.ok(steps>0,english);
    near(after.accuracy,before.accuracy*.75);
    near(after.accuracyLessPct,.25);
    near(after.attackLightningMin-before.attackLightningMin,steps);
    near(after.attackLightningMax-before.attackLightningMax,steps*6);
    assert.ok(after.hitChance<before.hitChance,english);
    assert.ok(after.damageParts.lightning>before.damageParts.lightning,english);
  }
});

test('accuracy-scaled attack damage does not add lightning damage to spells and survives a save',()=>{
  const state=createGame('witch',916);state.level=100;equipGemAttributes(state);
  if(state.skillId!=='fireball')assert.equal(perform(state,'skill',{skillId:'fireball'}).ok,true);
  const before=getStats(state);
  const base=ITEM_BASES.find(candidate=>candidate.english==='Cloudwhisper Boots');assert.ok(base);
  const boots=applyBase(generateItem(state,100,'normal','boots'),base,()=>.999999);
  state.inventory.push(boots);assert.equal(perform(state,'equip',{id:boots.id}).ok,true);
  const after=getStats(state);
  near(after.damage,before.damage);
  assert.equal(after.hitChance,1);
  const restored=deserializeGame(serializeGame(state));
  near(getStats(restored).accuracy,getStats(state).accuracy);
  near(getStats(restored).damage,getStats(state).damage);
});
