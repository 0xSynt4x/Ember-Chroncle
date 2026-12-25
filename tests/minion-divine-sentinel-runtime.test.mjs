import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {tickAllies} from '../src/combat/allies.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {prepareSupportSockets} from './support-fixtures.mjs';

const step=.25;
const enemyLife=1e9;

function character(seed,withSentinel=true){
  const state=createGame('scion',seed);
  state.level=100;
  equipGemAttributes(state);
  createGemInstance(state,'summon-zombie',{level:20});
  const selected=perform(state,'skill',{skillId:'summon-zombie'});
  assert.ok(selected.ok,selected.message);
  if(withSentinel){
    createGemInstance(state,'divine-sentinel',{level:3});
    prepareSupportSockets(state,1);
    const linked=perform(state,'support',{id:'divine-sentinel'});
    assert.ok(linked.ok,linked.message);
  }
  const stats=getStats(state);
  state.playerHp=stats.maxHp;
  state.mana=stats.manaCap;
  state.running=true;
  state.autoFlask=false;
  advanceGame(state,step);
  assert.ok(state.enemy);
  Object.assign(state.enemy,{hp:enemyLife,maxHp:enemyLife,damage:0,interval:10,rarity:'normal'});
  delete state.enemy.foe;
  const deadline=state.elapsed+8;
  while(!state.allies.units.length&&state.elapsed<deadline)advanceGame(state,step);
  assert.ok(state.allies.units.length,'the ordinary summon path should create a zombie');
  return state;
}

test('Divine Sentinel assigns each PoB aura to newly spawned minions and persists its source ID',()=>{
  const expectedBySeed=new Map([
    [14,'physical-as-fire'],[2,'physical-as-lightning'],[7,'life-regen'],
    [3,'mana-regen'],[17,'chaos-resistance'],[1,'reduced-curse-effect'], // seed->aura shifted by starter gems/flasks
  ]);
  for(const [seed,expectedAura] of expectedBySeed){
    const state=character(seed);
    for(const unit of state.allies.units)assert.equal(unit.divineSentinelAura,expectedAura);
    const loaded=deserializeGame(serializeGame(state));
    assert.deepEqual(loaded.allies.units.map(unit=>unit.divineSentinelAura),
      state.allies.units.map(unit=>unit.divineSentinelAura));
  }
});

test('Divine Sentinel fire gain increases a real automatic zombie hit',()=>{
  const baseline=character(14,false);
  const supported=character(14,true);
  assert.equal(supported.allies.units[0].divineSentinelAura,'physical-as-fire');
  const hitOnce=state=>{
    const unit=state.allies.units[0];
    unit.travel=0;
    unit.targetAt=state.enemy.startedAt;
    unit.timer=unit.interval;
    const before=state.enemy.hp;
    tickAllies(state,getStats(state),()=>{});
    return before-state.enemy.hp;
  };
  assert.ok(hitOnce(supported)>hitOnce(baseline));
});

test('Divine Sentinel life regeneration affects zombie recovery and chaos resistance is retained',()=>{
  const lifeState=character(7);
  const lifeUnit=lifeState.allies.units[0];
  assert.equal(lifeUnit.divineSentinelAura,'life-regen');
  const before=lifeUnit.hp=Math.floor(lifeUnit.maxHp/2);
  lifeUnit.travel=.5;
  tickAllies(lifeState,getStats(lifeState),()=>{});
  assert.ok(lifeUnit.hp-before>=lifeUnit.maxHp*.015*step-1);

  const chaosUnit=character(17).allies.units[0];
  assert.equal(chaosUnit.divineSentinelAura,'chaos-resistance');
  assert.ok(Math.abs(chaosUnit.resistances.chaos-.43)<1e-12);
});

test('unsupported Divine Sentinel mana and curse effects do not create minion resources or player effects',()=>{
  const manaUnit=character(3).allies.units[0];
  assert.equal(manaUnit.divineSentinelAura,'mana-regen');
  assert.equal(manaUnit.mana,undefined);
  assert.equal(manaUnit.manaRegen,undefined);
  const curseState=character(1);
  const curseUnit=curseState.allies.units[0];
  assert.equal(curseUnit.divineSentinelAura,'reduced-curse-effect');
  assert.equal(curseUnit.curseEffectIncPct,undefined);
  assert.equal(curseState.curseUntil,undefined);
});

test('restoreAllies rejects Divine Sentinel IDs outside the imported PoB aura pool',()=>{
  const state=character(1);
  state.allies.units[0].divineSentinelAura='invented-aura';
  assert.throws(()=>deserializeGame(serializeGame(state)),/随从或图腾记录无效/);
});
