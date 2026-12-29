import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES} from '../src/core/data.mjs';
import {isLeagueMaterialId} from '../src/game/league-panels.mjs';
import {
  LEAGUE_ENCOUNTERS, LEAGUE_ENCOUNTER_CATALOG, leagueEncounterById,
  rollEncounter, rollLeagueEncounter, resolveEncounter, resolve,
} from '../src/game/league-encounters.mjs';

// Deterministic rng over a fixed sequence; throws if over-consumed so
// tests pin exactly how many draws each path takes.
function seq(...values){
  let i=0;
  const rng=()=>{ if(i>=values.length) throw Error(`rng exhausted at ${i}`); return values[i++]; };
  rng.used=()=>i;
  return rng;
}

test('catalog is data-driven: five zh-labelled encounters, sane chances, real currency/material ids',()=>{
  assert.equal(LEAGUE_ENCOUNTER_CATALOG,LEAGUE_ENCOUNTERS);
  assert.deepEqual(LEAGUE_ENCOUNTERS.map(e=>e.id),
    ['essence','legion','ritual','ultimatum','torment']);
  assert.deepEqual(LEAGUE_ENCOUNTERS.map(e=>e.label),
    ['精华','军团','祭祀','终局试炼','苦痛']);
  const currencyIds=new Set(CURRENCIES.map(c=>c.id));
  let total=0;
  for(const entry of LEAGUE_ENCOUNTERS){
    assert.match(entry.name,/[\u4e00-\u9fff]/);
    assert.match(entry.description,/[\u4e00-\u9fff]/);
    assert.ok(entry.chance>0&&entry.chance<1);
    total+=entry.chance;
    assert.ok(Number.isInteger(entry.minLevel)&&entry.minLevel>=1);
    assert.ok(entry.rewards.length>=2);
    assert.ok(entry.rewards.some(r=>r.chance===1),'every encounter guarantees a reward');
    for(const reward of entry.rewards){
      assert.equal(reward.kind,'currency');
      assert.ok(currencyIds.has(reward.id)||isLeagueMaterialId(reward.id),`unknown reward id ${reward.id}`);
      assert.match(reward.label,/[\u4e00-\u9fff]/);
      assert.ok(reward.chance>0&&reward.chance<=1);
      assert.ok(Number.isInteger(reward.min)&&reward.min>=1&&reward.max>=reward.min);
    }
    for(const key of ['enemyHpMultiplier','enemyDamageMultiplier'])
      assert.ok(entry.modifiers[key]>=1);
    assert.equal(leagueEncounterById(entry.id),entry);
  }
  assert.ok(total<1,`total chance ${total} leaves room for no encounter`);
  assert.equal(leagueEncounterById('nope'),null);
  assert.ok(Object.isFrozen(LEAGUE_ENCOUNTERS));
  assert.ok(Object.isFrozen(LEAGUE_ENCOUNTERS[0].rewards));
  assert.throws(()=>{LEAGUE_ENCOUNTERS[0].chance=.5;},TypeError);
});

test('one selection draw walks cumulative chances in catalog order; miss returns null',()=>{
  // Cumulative (2026-12-30 几率减半): essence .04, legion .07, ritual .105, ultimatum .13, torment .175.
  const cases=[[.0,'essence'],[.039,'essence'],[.04,'legion'],[.069,'legion'],
    [.07,'ritual'],[.105,'ultimatum'],[.129,'ultimatum'],[.13,'torment'],[.174,'torment']];
  for(const [roll,id] of cases){
    const encounter=rollEncounter({level:83,isMap:true},seq(roll,...Array(10).fill(0)));
    assert.equal(encounter.id,id,`roll ${roll}`);
    assert.equal(encounter.encounterId,id);
    assert.equal(encounter.label,leagueEncounterById(id).label);
    assert.ok(encounter.rewards.length>=1);
  }
  assert.equal(rollEncounter({level:83,isMap:true},seq(.175)),null);
  assert.equal(rollEncounter({level:83,isMap:true},seq(.999)),null);
  assert.equal(rollLeagueEncounter,rollEncounter);
});

test('rewards are deterministic: guaranteed entries skip the chance draw, counts roll in range',()=>{
  // essence: selection .01; alchemy guaranteed 1-2 (count draw .99 -> 2, +2 level bonus at 83);
  // regal chance .35 (draw .1 hit, fixed count); chance-orb .25 (draw .9 miss).
  const rng=seq(.01,.99,.1,.9);
  const encounter=rollEncounter({level:83,isMap:true},rng);
  assert.equal(rng.used(),4);
  assert.deepEqual(encounter.rewards,[
    {kind:'currency',id:'essence',label:'精华',count:4},
    {kind:'currency',id:'regal',label:'富豪石',count:1},
  ]);
  assert.equal(encounter.level,83);
  assert.deepEqual(encounter.modifiers,leagueEncounterById('essence').modifiers);
  // Same sequence, same result.
  assert.deepEqual(rollEncounter({level:83,isMap:true},seq(.01,.99,.1,.9)),encounter);
  // Level bonus tiers: none below 68, +1 at 68, +2 at 83 (only on scaleWithLevel).
  const at=level=>rollEncounter({level,isMap:true,only:['essence']},seq(0,0,.99,.99)).rewards[0].count;
  assert.equal(at(1),1);assert.equal(at(67),1);assert.equal(at(68),2);assert.equal(at(83),3);
  // Count draw floor: min at 0, max just below 1.
  const torment=rollEncounter({only:['torment']},seq(0,.999,.99,.99));
  assert.deepEqual(torment.rewards,[{kind:'currency',id:'alteration',label:'改造石',count:4}]);
});

test('context gates: level, mapOnly, only/exclude, state-shaped context',()=>{
  // Level 1 campaign: only essence is eligible (torment needs 10).
  assert.equal(rollEncounter({level:1,isMap:false},seq(.03,0,.99,.99)).id,'essence');
  assert.equal(rollEncounter({level:1,isMap:false},seq(.04)),null);
  // Unknown level / map state does not gate anything out.
  assert.equal(rollEncounter({},seq(.15,0,.99,.99)).id,'torment');
  assert.equal(rollEncounter(null,seq(.05,0,.99,.99,.99)).id,'legion');
  // Explicit non-map excludes mapOnly even at high level:
  // pool is essence .04 + torment .045, so .05 lands in torment.
  assert.equal(rollEncounter({level:83,isMap:false},seq(.05,0,.99,.99)).id,'torment');
  assert.equal(rollEncounter({level:83,isMap:false},seq(.085)),null);
  // State-shaped context: activeMap tier folds to level 67+tier and implies map.
  const fromState=rollEncounter({activeMap:{tier:16}},seq(.11,0,.99,.99));
  assert.equal(fromState.id,'ultimatum');assert.equal(fromState.level,83);
  assert.equal(rollEncounter({activeMap:{level:70}},seq(.11,0,.99,.99)).level,70);
  // only / exclude / disabled reshape the pool.
  assert.equal(rollEncounter({only:['ritual']},seq(.03,0,.99,.99,.99)).id,'ritual');
  assert.equal(rollEncounter({only:['ritual']},seq(.035)),null);
  assert.equal(rollEncounter({exclude:['essence','legion','ritual','ultimatum']},seq(.04,0,.99,.99)).id,'torment');
  assert.equal(rollEncounter({disabled:['essence']},seq(0,0,.99,.99,.99)).id,'legion');
  assert.equal(rollEncounter({only:[]},seq()),null);
});

test('chanceMultiplier and per-id overrides scale the pool; total over 1 compresses',()=>{
  assert.equal(rollEncounter({chanceMultiplier:0},seq()),null);
  assert.equal(rollEncounter({chances:{essence:0,legion:0,ritual:0,ultimatum:0,torment:0}},seq()),null);
  // Doubled: essence spans [0,.08).
  assert.equal(rollEncounter({chanceMultiplier:2},seq(.07,0,.99,.99)).id,'essence');
  // Override torment to .5: cumulative end .13+.5=.63.
  assert.equal(rollEncounter({chances:{torment:.5}},seq(.6,0,.99,.99)).id,'torment');
  assert.equal(rollEncounter({chances:{torment:.5}},seq(.63)),null);
  // Multiplier 10 => raw total 1.75, compressed proportionally; .99 still hits torment.
  const squeezed=rollEncounter({chanceMultiplier:10},seq(.99,0,.99,.99));
  assert.equal(squeezed.id,'torment');
  assert.ok(Math.abs(squeezed.chance-.045*10/1.75)<1e-12);
});

test('resolve aggregates an instance without consuming rng and never mutates inputs',()=>{
  const context={level:83,isMap:true};
  const encounter=rollEncounter(context,seq(.075,0,.1,.5,.99,.99));
  assert.equal(encounter.id,'ritual');
  const before=structuredClone(encounter);
  const result=resolveEncounter(encounter,context,seq());
  assert.equal(result.ok,true);
  assert.equal(result.id,'ritual');assert.equal(result.label,'祭祀');
  assert.deepEqual(result.rewards,encounter.rewards);
  assert.notEqual(result.rewards,encounter.rewards);
  const expected={};
  for(const r of encounter.rewards)expected[r.id]=(expected[r.id]||0)+r.count;
  assert.deepEqual(result.currency,expected);
  assert.match(result.message,/祭祀祭坛已结算/);
  assert.deepEqual(encounter,before);
  assert.deepEqual(context,{level:83,isMap:true});
  assert.equal(resolve,resolveEncounter);
});

test('resolve by id rolls rewards fresh; unknown or malformed input fails cleanly',()=>{
  // ultimatum: vaal guaranteed 1-2 (count 0 -> 1, +1 at level 68), chaos .6 hit 1-3 (0 -> 1), divine miss.
  const rng=seq(0,.1,0,.99);
  const result=resolveEncounter('ultimatum',{level:68},rng);
  assert.equal(rng.used(),4);
  assert.equal(result.ok,true);
  assert.deepEqual(result.currency,{catalyst:2,chaos:1});
  assert.match(result.message,/终局试炼已结算/);
  for(const bad of [null,undefined,'','nope',42,{id:'nope',rewards:[]},{id:'essence'},{id:'essence',rewards:[{id:'chaos',count:0}]}]){
    const failed=resolveEncounter(bad,{},seq());
    assert.equal(failed.ok,false,JSON.stringify(bad));
    assert.deepEqual(failed.rewards,[]);assert.deepEqual(failed.currency,{});
    assert.match(failed.message,/赛季遭遇/);
  }
});

test('invalid rng and context values throw instead of silently skewing odds',()=>{
  assert.throws(()=>rollEncounter({},null),TypeError);
  assert.throws(()=>rollEncounter({},'rng'),TypeError);
  assert.throws(()=>rollEncounter({},()=>1),RangeError);
  assert.throws(()=>rollEncounter({},()=>-.1),RangeError);
  assert.throws(()=>rollEncounter({},()=>NaN),RangeError);
  assert.throws(()=>rollEncounter(42,seq(0)),TypeError);
  assert.throws(()=>rollEncounter({level:-1},seq(0)),RangeError);
  assert.throws(()=>rollEncounter({chanceMultiplier:-1},seq(0)),RangeError);
  assert.throws(()=>rollEncounter({chances:{essence:1.5}},seq(0)),RangeError);
  assert.throws(()=>resolveEncounter('essence',{},null),TypeError);
});
