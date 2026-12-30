import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {expectedIncoming,incoming} from '../src/combat/defense.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,`${actual} ≠ ${expected}`);
const blockedStats={
  reduction:.25,fireResistance:.2,coldResistance:0,lightningResistance:0,chaosResistance:0,chaosImmune:false,
  physicalTakenAsFire:0,physicalTakenAsCold:0,physicalTakenAsLightning:0,physicalTakenAsChaos:0,
  blockEffect:.1,block:.5,spellBlock:.25,suppression:0,
};

// Attack/spell split: physical portion is the attack hit, elemental
// portions are spell hits. Flameweaver enemy: attack 75 physical
// (reduction 25% → 56.25), spell 112.5 fire (resistance 20% → 90).
test('BlockEffect scales only the blocked attack or spell portion after mitigation',()=>{
  const state={zoneId:0,enemy:{isBoss:false,monsterMods:['flameweaver'],ailments:[]}};
  near(incoming(state,blockedStats,100,false,false),146.25);
  near(incoming(state,blockedStats,100,true,false),95.625);
  near(incoming(state,blockedStats,100,false,true),65.25);
  near(incoming(state,blockedStats,100,true,true),14.625);
  near(incoming(state,{...blockedStats,blockEffect:0},100,true,true),0);
  near(incoming(state,blockedStats,100,true,true,true),10.125);
});

test('survival estimates include the chance of taking the residual blocked-hit damage',()=>{
  const state={zoneId:0,enemy:{isBoss:false,monsterMods:['flameweaver'],ailments:[]}};
  near(expectedIncoming(state,blockedStats,1),1.006875);
  near(expectedIncoming(state,{...blockedStats,blockEffect:0},1),.95625);
  near(expectedIncoming(state,{...blockedStats,blockEffect:0,suppression:.3},1),.855);
  near(expectedIncoming(state,{...blockedStats,suppression:.3},1),.90225);
});

test('all three PoB gauntlet bases supply their blocked-hit damage modifier through equipment',()=>{
  for(const [english,block] of [
    ['Preserving Gauntlets',.03],['Guarding Gauntlets',.04],['Thwarting Gauntlets',.05],
  ]){
    const state=createGame('scion',684);state.level=100;equipGemAttributes(state);
    const base=ITEM_BASES.find(candidate=>candidate.english===english);assert.ok(base,english);
    const gloves=applyBase(generateItem(state,100,'normal','gloves'),base,()=>0);
    state.inventory.push(gloves);
    assert.equal(perform(state,'equip',{id:gloves.id}).ok,true,english);
    const stats=getStats(state);
    near(stats.block,block);near(stats.blockEffect,.1);
    const restored=deserializeGame(serializeGame(state));
    near(getStats(restored).blockEffect,.1);
  }
});
