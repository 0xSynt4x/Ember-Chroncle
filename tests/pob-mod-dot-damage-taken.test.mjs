import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {incoming} from '../src/combat/defense.mjs';
import {newPlayerAilments,tickPlayerAilments} from '../src/combat/player-ailments.mjs';
import {makePobMod,pobMod,pobModStats,pobModText} from '../src/items/pob-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} ≠ ${expected}`);
const reload=state=>deserializeGame(serializeGame(state));
const tiers=[
  {id:'DegenDamageTakenInfluence1_',min:4,max:6,source:'(4-6)% reduced Damage taken from Damage Over Time'},
  {id:'DegenDamageTakenInfluence2',min:7,max:10,source:'(7-10)% reduced Damage taken from Damage Over Time'},
];

function equipModifier(id,roll){
  const state=createGame('scion',701);state.level=100;equipGemAttributes(state);
  const base=ITEM_BASES.find(candidate=>candidate.english==='Alder Spiked Shield');assert.ok(base);
  const shield=applyBase(generateItem(state,100,'normal','offhand'),base,()=>.5);
  shield.rarity='rare';shield.influences=['hunter'];shield.prefixes=[];shield.suffixes=[];
  const modifier=makePobMod(shield,id,()=>roll);assert.ok(modifier,id);
  shield.suffixes.push(modifier);state.inventory.push(shield);
  const equipped=perform(state,'equip',{id:shield.id});assert.equal(equipped.ok,true,equipped.message);
  return {state,shield,modifier};
}

function dotDamage(state,kind){
  const stats=getStats(state);state.playerHp=stats.maxHp;state.mana=0;state.barrier=0;
  state.playerAilments=newPlayerAilments();
  if(kind==='ignite'){state.playerAilments.ignite=.25;state.playerAilments.rate=100;}
  else state.playerAilments.bleeds=[{rate:100,remaining:.25}];
  tickPlayerAilments(state,stats,.25);
  return state.lastWound.mitigated;
}

test('the two PoB influence tiers map their original reduced DoT ranges into the INC taken bucket',()=>{
  for(const tier of tiers){
    const definition=pobMod(tier.id);assert.ok(definition,tier.id);
    assert.equal(definition.mapped,true,tier.id);
    assert.equal(definition.lines[0],tier.source);
    const low=equipModifier(tier.id,0),high=equipModifier(tier.id,1);
    near(getStats(low.state).damageTakenFromDotPct,-tier.min/100);
    near(getStats(high.state).damageTakenFromDotPct,-tier.max/100);
    assert.match(pobModText(low.modifier),/持续伤害承受/);
    assert.deepEqual(pobModStats(low.modifier).global,{damageTakenFromDotPct:-tier.min/100});
  }
});

test('DoT taken reduction scales both ignite and bleed after resistance or physical mitigation, then combines with less taken',()=>{
  const baseline=createGame('scion',702);baseline.level=100;equipGemAttributes(baseline);
  const withModifier=equipModifier('DegenDamageTakenInfluence1_',0).state;
  for(const kind of ['ignite','bleed']){
    const plain=structuredClone(baseline),reduced=structuredClone(withModifier);
    const plainDamage=dotDamage(plain,kind),reducedDamage=dotDamage(reduced,kind);
    near(reducedDamage,plainDamage*.96);
  }
  const combined={...getStats(withModifier),lessDamageTaken:.2};
  withModifier.playerAilments=newPlayerAilments();
  withModifier.playerAilments.ignite=.25;withModifier.playerAilments.rate=100;
  withModifier.playerHp=combined.maxHp;withModifier.mana=0;withModifier.barrier=0;
  tickPlayerAilments(withModifier,combined,.25);
  near(withModifier.lastWound.mitigated,25*(1-combined.fireResistance)*.96*.8);
});

test('DoT taken reduction leaves direct hits unchanged, disappears on unequip, and returns after save restore',()=>{
  const {state,shield}=equipModifier('DegenDamageTakenInfluence2',1);
  const stats=getStats(state),plain={...stats,damageTakenFromDotPct:0};
  const target={zoneId:0,enemy:{isBoss:false}};
  near(incoming(target,stats,100,false,false),incoming(target,plain,100,false,false));
  const saved=reload(state);near(getStats(saved).damageTakenFromDotPct,-.1);
  assert.equal(perform(state,'unequip',{id:shield.id}).ok,true);
  near(getStats(state).damageTakenFromDotPct,0);
  near(dotDamage(saved,'bleed'),dotDamage(reload(saved),'bleed'));
});
