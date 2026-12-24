import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {woundAlly} from '../src/combat/allies.mjs';
import {SPECTRE_CATALOG} from '../src/data/spectre-catalog.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';

const DARK_MARIONETTE='Metadata/Monsters/LeagueAzmeri/SpecialCorpses/Mannequin/MannequinMid';
const PERFECT_DARK_MARIONETTE='Metadata/Monsters/LeagueAzmeri/SpecialCorpses/Mannequin/MannequinHigh_';

function encounter(spectreId,seed){
  const state=createGame('scion',seed);
  state.level=100;
  equipGemAttributes(state);
  createGemInstance(state,'raise-spectre',{level:20});
  assert.ok(perform(state,'skill',{skillId:'raise-spectre'}).ok);
  assert.ok(perform(state,'ally',{id:'spectre',spectreId}).ok);
  state.running=true;
  state.autoFlask=false;
  state.playerHp=getStats(state).maxHp;
  state.mana=getStats(state).manaCap;
  advanceGame(state,.25);
  assert.ok(state.enemy);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});
  let unit=state.allies.units.find(candidate=>candidate.actor===spectreId);
  for(let step=0;!unit&&step<16;step++){
    advanceGame(state,.25);
    unit=state.allies.units.find(candidate=>candidate.actor===spectreId);
  }
  assert.ok(unit,`expected summoned actor ${spectreId}`);
  return {state,unit};
}

function actionFor(spectreId){
  const profile=SPECTRE_CATALOG.find(entry=>entry.id===spectreId);
  assert.ok(profile,`missing spectre ${spectreId}`);
  return profile.actions.find(action=>action.trigger==='on-death');
}

test('PoB imports both Dark Marionette Life-scaled explosions and the perfect Scorch chance',()=>{
  for(const [spectreId,actionId] of [[DARK_MARIONETTE,'DarkMarionetteExplode'],
    [PERFECT_DARK_MARIONETTE,'DarkMarionetteExplodePerfect']]){
    const action=actionFor(spectreId);
    assert.ok(action,`missing ${actionId}`);
    assert.equal(action.id,actionId);
    assert.equal(action.actionMode,'area');
    assert.deepEqual(action.lifeScaledDamage,{physical:.05,fire:.05,lightning:.05});
    assert.ok(!action.runtimeLimitations.some(entry=>entry.id==='on-death-trigger'));
    assert.ok(!action.runtimeLimitations.some(entry=>entry.id==='life-scaled-explosion'));
    assert.ok(action.runtimeLimitations.some(entry=>entry.id==='area-targeting'));
  }
  const perfect=actionFor(PERFECT_DARK_MARIONETTE);
  assert.equal(perfect.scorchChancePct,100);
  assert.ok(perfect.runtimeLimitations.some(entry=>entry.id==='scorch-magnitude'));
  const profile=SPECTRE_CATALOG.find(entry=>entry.id===DARK_MARIONETTE);
  assert.equal(profile.reviveAfterKilledByEnemiesMs,4000);
});

test('an enemy-killed Dark Marionette explodes once, records the damage, and returns after the PoB delay',()=>{
  const {state,unit}=encounter(DARK_MARIONETTE,98147);
  const life=unit.maxHp;
  const damageBefore=state.allies.damage;
  const hitsBefore=state.allies.hits;
  const records=[];
  woundAlly(state,getStats(state),1e9,unit,(enemy,kind,amount,sourceUnitId)=>{
    records.push({enemy,kind,amount,sourceUnitId});
  });
  const explosion=state.allies.lastAllyHit;
  assert.equal(state.allies.deaths,1);
  assert.equal(state.allies.hits,hitsBefore+1);
  assert.ok(state.allies.damage>damageBefore);
  assert.equal(explosion.event,'death');
  assert.equal(explosion.actionId,'DarkMarionetteExplode');
  assert.equal(explosion.id,unit.id);
  assert.ok(Math.abs(explosion.damage-(state.allies.damage-damageBefore))<1e-9);
  assert.equal(records.length,1);
  assert.equal(records[0].kind,'direct');
  assert.equal(records[0].sourceUnitId,unit.id);
  assert.ok(records[0].amount>0&&records[0].amount<=life);
  assert.ok(!state.allies.units.includes(unit));

  const restored=deserializeGame(serializeGame(state));
  assert.ok(restored.allies.castReadyAt>=restored.elapsed+3.99);
  advanceGame(restored,3.75);
  assert.ok(!restored.allies.units.some(candidate=>candidate.actor===DARK_MARIONETTE));
  advanceGame(restored,.75);
  assert.ok(restored.allies.units.some(candidate=>candidate.actor===DARK_MARIONETTE));
});

test('Perfect Dark Marionette explodes, while duration expiry does not trigger the death action',()=>{
  const perfect=encounter(PERFECT_DARK_MARIONETTE,98148);
  const unit=perfect.unit;
  const records=[];
  woundAlly(perfect.state,getStats(perfect.state),1e9,unit,(enemy,kind,amount,sourceUnitId)=>
    records.push({kind,amount,sourceUnitId}));
  assert.equal(perfect.state.allies.lastAllyHit.actionId,'DarkMarionetteExplodePerfect');
  assert.ok(records.some(record=>record.kind==='direct'&&record.amount>0&&record.sourceUnitId===unit.id));

  const expiring=encounter(DARK_MARIONETTE,98149);
  const expiringUnit=expiring.unit;
  expiringUnit.actionRules=[];
  expiringUnit.attackMode='none';
  expiringUnit.travel=10;
  expiringUnit.ttl=.25;
  const hitsBefore=expiring.state.allies.hits;
  advanceGame(expiring.state,.25);
  assert.ok(!expiring.state.allies.units.includes(expiringUnit));
  assert.equal(expiring.state.allies.hits,hitsBefore);
  assert.notEqual(expiring.state.allies.lastAllyHit?.actionId,'DarkMarionetteExplode');
});
