import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {advanceGame,claimOffline,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {enemyDefense,outgoing} from '../src/combat/defense.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {SUPPORTS} from '../src/skills/skill-data.mjs';
import {supportEffectLine} from '../src/skills/support-effects.mjs';
import {gemTileTip} from '../src/ui/skill-tiles.mjs';
import {linkSupports,prepareSupportSockets,setGemInstanceProgress} from './support-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const near = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const reload = state => deserializeGame(serializeGame(state));
const gem = SUPPORTS.find(support=>support.id==='combustion');

function activeMember(state) {
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'an active gem instance is required');
  return active;
}

function arena(supports=['combustion'],skillId='fireball') {
  const state = createGame('witch',9721);
  state.level=100;
  equipGemAttributes(state);
  linkSupports(state,supports);
  const current=activeMember(state);
  if (current.instance.definitionId!==skillId) {
    const instance=createGemInstance(state,skillId,{level:20});
    const result=perform(state,'gem-socket',{
      slot:current.equipmentSlot,index:current.socketIndex,id:instance.id,
    });
    assert.ok(result.ok,result.message);
  }
  setGemInstanceProgress(state,skillId,{level:20,xp:0});
  for (const id of supports) setGemInstanceProgress(state,id,{level:20,xp:0});
  state.playerHp=getStats(state).maxHp;
  state.mana=getStats(state).manaCap;
  assert.ok(perform(state,'toggle').ok);
  advanceGame(state,.25);
  state.enemy.hp=state.enemy.maxHp=1e7;
  state.enemy.damage=0;
  state.enemy.interval=10;
  return state;
}

function strike(state) {
  gemRuntimeFor(state,activeMember(state).instance.id).actionTimer=getStats(state).interval;
  advanceGame(state,.25);
}

function ignite(state=arena()) {
  for (let attempt=0;attempt<30;attempt++) {
    strike(state);
    const applied=state.enemy.ailments.find(ailment=>ailment.combustionFireResist<0);
    if (applied) return {state,applied};
  }
  assert.fail('PoB Combustion did not ignite in the deterministic sample');
}

test('Combustion fixed ignite chance and fire resistance debuff are imported from PoB',t=>{
  const data=GEM_LEVEL_DATA.combustion;
  assert.equal(data.effect,'SupportCombustion');
  assert.equal(data.source,'Skills/sup_int.lua');
  assert.deepEqual(data.constantStats,{'base_chance_to_ignite_%':25,'ignites_apply_fire_resistance_+':-10});
  let source=null;
  try{
    source=readFileSync(new URL(`../PathOfBuilding-dev/src/Data/${data.source}`,import.meta.url),'utf8');
  }catch(error){
    if(error.code!=='ENOENT')throw error;
  }
  if(source===null){
    t.skip('local PoB source snapshot not present');
    return;
  }else{
    const start=source.indexOf('skills["SupportCombustion"]');
    const block=source.slice(start,source.indexOf('\n}',start));
    assert.ok(block.includes('{ "base_chance_to_ignite_%", 25 }'));
    assert.ok(block.includes('{ "ignites_apply_fire_resistance_+", -10 }'));
  }
  const state=arena();
  for (const level of [1,20]) {
    const instance=equippedGemGroups(state).flatMap(group=>group.supports)
      .find(member=>member.definition?.id==='combustion')?.instance;
    assert.ok(instance,'combustion must be socketed in the active group');
    instance.level=level;
    for (const quality of [0,20]) {
      setGemInstanceProgress(state,'combustion',{level,quality});
      const bonus=supportBonuses(state,getStats(state));
      assert.equal(bonus.igniteChance,.25);
      assert.equal(bonus.combustionFireResist,-.1);
    }
  }
});

test('a supported real ignite starts the debuff after its hit and improves later fire hits and burning damage',()=>{
  const {state,applied}=ignite();
  assert.equal(applied.kind,'ignite');
  assert.equal(applied.combustionFireResist,-.1);
  near(state.lastHit.amount/state.lastHit.raw,1);
  const stats=getStats(state),enemy=state.enemy;
  const plain=structuredClone(enemy);
  for (const ailment of plain.ailments) delete ailment.combustionFireResist;
  near(enemyDefense(state,enemy,stats).resistance.fire,enemyDefense(state,plain,stats).resistance.fire-.1);
  near(outgoing(state,enemy,100,{fire:1},undefined,stats),110);
  near(outgoing(state,enemy,100,null,'ignite',stats),110);
  near(outgoing(state,enemy,100,null,'burn',stats),110);
  for (const type of ['physical','cold','lightning','chaos']) {
    near(outgoing(state,enemy,100,{[type]:1},undefined,stats),outgoing(state,plain,100,{[type]:1},undefined,stats));
  }
  strike(state);
  near(state.lastHit.amount/state.lastHit.raw,1.1);
});

test('multiple supported ignites do not stack the debuff and a stronger unrelated ignite does not suppress it',()=>{
  const {state,applied}=ignite();
  const stats=getStats(state);
  state.enemy.ailments=[
    {...applied,remaining:1},
    {...applied,rate:applied.rate*.5,remaining:2},
    {kind:'ignite',rate:applied.rate*10,remaining:4},
  ];
  near(enemyDefense(state,state.enemy,stats).resistance.fire,-.1);
  state.enemy.ailments[0].remaining=0;
  near(enemyDefense(state,state.enemy,stats).resistance.fire,-.1);
  state.enemy.ailments[1].remaining=0;
  near(enemyDefense(state,state.enemy,stats).resistance.fire,0);
});

test('a Combustion ignite expiring partway through a tick stops reducing resistance for the remaining burn',()=>{
  const {state,applied}=ignite();
  state.enemy.ailments=[
    {...applied,rate:10,remaining:.1},
    {kind:'ignite',rate:20,remaining:2},
  ];
  gemRuntimeFor(state,activeMember(state).instance.id).actionTimer=0;
  const before=state.enemy.dotDamage;
  advanceGame(state,.25);
  near(state.enemy.dotDamage-before,5.2);
  assert.equal(state.enemy.ailments.some(ailment=>ailment.combustionFireResist<0),false);
});

test('the originating ignite keeps its debuff after unlinking, survives saving and pause, then expires',()=>{
  const {state,applied}=ignite();
  assert.ok(perform(state,'support',{id:'combustion'}).ok);
  assert.equal(supportBonuses(state,getStats(state)).combustionFireResist,0);
  near(enemyDefense(state,state.enemy,getStats(state)).resistance.fire,-.1);
  assert.equal(reload(state).enemy.ailments.find(ailment=>ailment.combustionFireResist<0).remaining,applied.remaining);
  assert.ok(perform(state,'toggle').ok);
  const paused=structuredClone(state.enemy);
  advanceGame(state,60);
  assert.equal(claimOffline(state,60).seconds,0);
  assert.deepEqual(state.enemy,paused);
  assert.ok(perform(state,'toggle').ok);
  advanceGame(state,applied.remaining+.25);
  assert.equal(state.enemy.ailments.some(ailment=>ailment.combustionFireResist<0),false);
  near(enemyDefense(state,state.enemy,getStats(state)).resistance.fire,0);
});

test('the debuff requires an active support and a hit that can actually ignite',()=>{
  for (const state of [arena(['combustion','elemental-focus']),arena(['combustion'],'frost')]) {
    advanceGame(state,20);
    assert.ok(state.actionCount>0);
    assert.equal(state.enemy.ailments.some(ailment=>ailment.combustionFireResist<0),false);
    near(enemyDefense(state,state.enemy,getStats(state)).resistance.fire,0);
  }
  // Combustion is source-backed eligible for summon skills (the minions
  // attack and hit), so the inactive case uses the hitless Scorching Ray.
  const inactive=arena(['combustion'],'void');
  const inactiveSupport=equippedGemGroups(inactive).flatMap(group=>group.supports)
    .find(member=>member.instance?.definitionId==='combustion');
  assert.ok(inactiveSupport,'combustion remains socketed as an instance');
  assert.equal(getStats(inactive).gemLayout.active.includes('combustion'),false);
  assert.equal(supportBonuses(inactive,getStats(inactive)).combustionFireResist,0);
  advanceGame(inactive,20);
  assert.equal(inactive.enemy.ailments.some(ailment=>ailment.combustionFireResist<0),false);
});

test('saved Combustion data rejects forged magnitude, non-ignite records and expired or zero-damage sources',()=>{
  const {state,applied}=ignite();
  const source=JSON.parse(serializeGame(state));
  source.enemy.ailments=[structuredClone(applied)];
  assert.equal(deserializeGame(serializeGame(source)).enemy.ailments[0].combustionFireResist,-.1);
  for (const value of [null,false,'-0.1',0,.1,-.11,-10]) {
    const forged=structuredClone(source);
    forged.enemy.ailments[0].combustionFireResist=value;
    assert.throws(()=>deserializeGame(serializeGame(forged)),/燃烧辅助减抗记录/);
  }
  for (const change of [{kind:'poison'},{rate:0},{remaining:0}]) {
    const forged=structuredClone(source);
    Object.assign(forged.enemy.ailments[0],change);
    assert.throws(()=>deserializeGame(serializeGame(forged)),/燃烧辅助减抗记录/);
  }
});

test('normal saved and offline combat preserve identical Combustion applications and damage',()=>{
  const {state}=ignite(arena(['combustion','echo']));
  const offline=reload(state);
  claimOffline(offline,60);
  for (let tick=0;tick<240;tick++) advanceGame(state,.25);
  for (const key of ['actionCount','mana','kills','seed','playerHp','elapsed']) assert.equal(offline[key],state[key],key);
  for (const key of ['hp','directDamage','dotDamage']) assert.equal(offline.enemy[key],state.enemy[key],key);
  assert.deepEqual(offline.enemy.ailments,state.enemy.ailments);
  assert.deepEqual(offline.lastHit,state.lastHit);
});

test('support effect and skill tooltip disclose the imported ignite chance and fire resistance debuff',()=>{
  const state=arena();
  const stats=getStats(state);
  assert.match(supportEffectLine(state,gem,stats),/25%.*几率点燃/);
  assert.match(supportEffectLine(state,gem,stats),/火焰抗性 −10%/);
  const tip=gemTileTip(state,gem,'support',()=>'',stats);
  assert.match(tip,/25% 点燃几率/);
  assert.match(tip,/火焰抗性 -10%/);
});
