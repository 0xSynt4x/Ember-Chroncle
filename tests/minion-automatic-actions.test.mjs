import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance,gemDefinition,isGemAvailable} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {automaticMinionActionCanUse,castAutomaticMinionAction} from '../src/combat/allies.mjs';
import {strike} from '../src/combat/defense.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const STEP=.25;
const HIGH_ENEMY_HP=1e9;

function character(skillId,seed){
  const state=createGame('scion',seed);
  state.level=100;equipGemAttributes(state);
  const skill=SKILLS.find(candidate=>candidate.id===skillId);
  assert.ok(skill,'missing skill '+skillId);
  if(!skill.weapons.includes(state.equipment.weapon?.weaponType)){
    const weapon=generateItem(state,1,'normal','weapon',skill.weapons[0]);
    state.inventory.push(weapon);
    assert.ok(perform(state,'equip',{id:weapon.id,slot:'weapon'}).ok);
  }
  socketSkill(state,skillId,0);
  state.playerHp=getStats(state).maxHp;state.mana=getStats(state).manaCap;
  return state;
}

function startCombat(state){
  state.running=true;state.autoFlask=false;
  advanceGame(state,STEP);
  assert.ok(state.enemy);
  state.enemy.damage=0;state.enemy.interval=100;
  Object.assign(state.enemy,{hp:HIGH_ENEMY_HP,maxHp:HIGH_ENEMY_HP});
}

function ensureWeaponSockets(state,count){
  const item=state.equipment.weapon;
  if(item.sockets?.colors?.length>=count)return;
  const existing=[...(item.sockets?.gemIds||[])];
  item.sockets=createSocketLayout(Array(count).fill('白'),[
    Array.from({length:count},(_,index)=>index),
  ]);
  for(let index=0;index<existing.length;index++)if(existing[index]!==null){
    const result=perform(state,'gem-socket',{slot:'weapon',index,id:existing[index]});
    assert.ok(result.ok,result.message);
  }
}

function socketSkill(state,skillId,index=0,quality=0){
  ensureWeaponSockets(state,index+1);
  const instance=createGemInstance(state,skillId,{level:GEM_LEVEL_DATA[skillId].naturalMaxLevel,quality});
  const result=perform(state,'gem-socket',{slot:'weapon',index,id:instance.id});
  assert.ok(result.ok,skillId+': '+result.message);
  if(SKILLS.find(skill=>skill.id===skillId)?.effects?.minion){
    state.allies.mode='minion';
    state.allies.sourceSkillId=skillId;
    state.allies.targetAt=state.enemy?.startedAt??null;
    state.allies.ready=state.elapsed;
    state.allies.castReadyAt=state.elapsed;
  }
  return instance;
}

function selectSkill(state,skillId,index=0,quality=0){
  return socketSkill(state,skillId,index,quality);
}

function pauseGem(state,index){
  const instanceId=state.equipment.weapon.sockets.gemIds[index];
  gemRuntimeFor(state,instanceId).cooldownRemaining=10000;
}

function preparePack(state){
  selectSkill(state,'summon');
  state.running=true;
  advanceGame(state,1);
  state.running=false;
  assert.equal(state.allies.mode,'minion');
  assert.ok(state.allies.units.length>=2);
}

function produceCorpse(state){
  const produced=state.allies.corpsesProduced;
  if(!state.enemy)advanceGame(state,STEP);
  Object.assign(state.enemy,{hp:1,maxHp:1,damage:0,interval:100});
  const deadline=state.elapsed+10;
  while(state.allies.corpsesProduced===produced&&state.elapsed<deadline)advanceGame(state,STEP);
  assert.ok(state.allies.corpsesProduced>produced,'idle combat should produce a corpse from its kill');
  if(!state.enemy)advanceGame(state,STEP);
  if(state.enemy)Object.assign(state.enemy,{hp:HIGH_ENEMY_HP,maxHp:HIGH_ENEMY_HP,damage:0,interval:100});
}

function assertManaPayment(state,skillId,beforeMana,afterMana,manaRegen){
  const expected=GEM_LEVEL_DATA[skillId].manaCosts[19];
  assert.equal(state.allies.lastAutoAction.manaCost,expected);
  const actualLoss=beforeMana-afterMana;
  assert.ok(actualLoss<=expected+.02&&actualLoss>=expected-manaRegen*STEP-.02,
    "the automatic cast tick should deduct the level 20 PoB mana cost with mana regeneration accounted for");
}

function waitForPaidAutomaticAction(state,skillId){
  const previous=state.allies.lastAutoAction?.at??-1,deadline=state.elapsed+12;
  let beforeMana,afterMana,manaRegen;
  while((state.allies.lastAutoAction?.at??-1)===previous&&state.elapsed<deadline){
    beforeMana=state.mana;manaRegen=getStats(state).manaRegen;advanceGame(state,STEP);afterMana=state.mana;
  }
  assert.ok(state.allies.lastAutoAction&&state.allies.lastAutoAction.at>previous,
    skillId+' should cast from the idle player action loop');
  assertManaPayment(state,skillId,beforeMana,afterMana,manaRegen);
}

test('Offerings auto-use through the normal action clock, consume a corpse and save temporary PoB buffs',()=>{
  for(const [skillId,fields] of [
    ['flesh-offering',['attackSpeedPct','castSpeedPct','movementSpeedPct']],
    ['bone-offering',['blockChancePct','spellBlockChancePct']],
    ['spirit-offering',['criticalStrikeChancePct','criticalStrikeMultiplier']],
  ]){
    const state=character('summon',7301+fields.length);
    preparePack(state);pauseGem(state,0);startCombat(state);
    socketSkill(state,'pob-desecrate',2);pauseGem(state,2);produceCorpse(state);
    selectSkill(state,skillId,1,20);
    const beforeStats=getStats(state),corpseCount=state.allies.corpses;
    state.mana=beforeStats.manaCap*.5;
    waitForPaidAutomaticAction(state,skillId);
    assert.ok(state.allies.lastAutoAction?.skillId===skillId,'no manual cast is needed');
    assert.equal(state.allies.corpses,5,'Desecrate floor replenishes');
    assert.equal(state.allies.lastAutoAction.corpsesConsumed,corpseCount);
    assert.ok(state.allies.corpsesConsumed>=corpseCount);
    const duration=(GEM_LEVEL_DATA[skillId].constantStats.base_skill_effect_duration+
      GEM_LEVEL_DATA[skillId].constantStats.offering_skill_effect_duration_per_corpse*corpseCount)/1000;
    assert.equal(state.allies.offering.expiresAt-state.allies.offering.startedAt,duration,
      'the no-spatial-position adaptation consumes all available corpses and applies the PoB duration per corpse');
    const table=GEM_LEVEL_DATA[skillId],row=table.actionData.statValuesByLevel[19];
    const effect=1+(table.qualityStats?.['offering_spells_effect_+%']||0)*20/100;
    for(const key of fields){
      const pobStat={attackSpeedPct:'attack_speed_+%_granted_from_skill',
        castSpeedPct:'cast_speed_+%_granted_from_skill',movementSpeedPct:'base_movement_velocity_+%',
        blockChancePct:'monster_base_block_%',spellBlockChancePct:'base_spell_block_%',
        criticalStrikeChancePct:'spirit_offering_critical_strike_chance_+%',
        criticalStrikeMultiplier:'spirit_offering_critical_strike_multiplier_+'}[key];
      assert.equal(state.allies.offering[key],row[pobStat]*effect);
    }
    const afterStats=getStats(state),statFields={attackSpeedPct:'minionAttackSpeed',castSpeedPct:'minionCastSpeed',
      movementSpeedPct:'minionMovementSpeed',blockChancePct:'minionBlock',spellBlockChancePct:'minionSpellBlock',
      criticalStrikeChancePct:'minionCritChancePct',criticalStrikeMultiplier:'minionCritMulti'};
    for(const key of fields){
      const stat=statFields[key];
      assert.ok(Math.abs(afterStats[stat]-(beforeStats[stat]||0)-state.allies.offering[key]/100)<1e-9,
        skillId+' should apply its temporary '+stat+' buff through combat stats');
    }
    assert.equal(afterStats.minionOfferingUntil,state.allies.offering.expiresAt);
    state.enemy.interval=1.9;
    const saved=deserializeGame(serializeGame(state));
    assert.equal(saved.allies.offering.skillId,skillId);
    assert.equal(saved.allies.corpsesConsumed,state.allies.corpsesConsumed);
    assert.equal(saved.allies.corpsesProduced,state.allies.corpsesProduced);
    assert.ok(fields.every(key=>Number.isFinite(saved.allies.offering[key])));
    assert.equal(getStats(saved).minionOfferingUntil,saved.allies.offering.expiresAt);
  }
});

test('Dark Pact uses active skeleton life and follows PoB chains against one idle target',()=>{
  const state=character('summon',7310);preparePack(state);pauseGem(state,0);
  selectSkill(state,'dark-pact',1);startCombat(state);
  const before=state.allies.units.reduce((sum,unit)=>sum+unit.hp,0);
  waitForPaidAutomaticAction(state,'dark-pact');
  assert.equal(state.allies.lastAutoAction.target,'skeleton-chain');
  assert.ok(state.allies.damage>0);
  assert.ok(state.allies.units.reduce((sum,unit)=>sum+unit.hp,0)<before,
    'each PoB chain consumes 12% of an active skeleton life pool');
  assert.ok(state.allies.lastAutoAction.damage>0,
    'the PoB two-chain limit is adapted to repeat chaos hits on the single current target');
});

test('Dark Pact uses the PoB self-sacrifice fallback when no skeleton is alive',()=>{
  const state=character('dark-pact',7311);startCombat(state);
  const beforeHp=state.playerHp;
  waitForPaidAutomaticAction(state,'dark-pact');
  assert.equal(state.allies.lastAutoAction.fallback,'player-life');
  assert.ok(state.playerHp<beforeHp);
  assert.ok(state.allies.lastAutoAction.damage>0);
});

function woundedZombie(seed){
  const state=character('summon-zombie',seed);
  socketSkill(state,'pob-desecrate',2);pauseGem(state,2);
  startCombat(state);
  advanceGame(state,1);
  pauseGem(state,0);
  state.enemy.interval=10;
  assert.equal(state.allies.units.length,1);
  const unit=state.allies.units[0];
  unit.hp=unit.maxHp/2;
  return state;
}

test('Bodyswap of Sacrifice pays once, destroys a damageable minion and adds its life explosion',{skip:'Bodyswap of Sacrifice 2026-12-25 defer'},()=>{
  const id='bodyswap-sacrifice';
  const state=woundedZombie(7312);
  const zombie=state.allies.units[0];
  const gem=socketSkill(state,id,1,20);
  const before=state.allies.hits;
  state.mana=getStats(state).manaCap;
  waitForPaidAutomaticAction(state,id);
  const action=state.allies.lastAutoAction;
  assert.equal(action.target,'minion');
  assert.equal(action.consumedUnitId,zombie.id);
  assert.equal(state.allies.sacrifices,1);
  assert.equal(state.allies.deaths,1);
  assert.equal(state.allies.units.length,0);
  assert.equal(state.allies.hits-before,3);
  assert.equal(state.enemy.directDamage,action.damage);
  assert.ok(action.damage>0);
  assert.equal(gemRuntimeFor(state,gem.id).castCount,1);
  const restored=deserializeGame(serializeGame(state));
  assert.deepEqual(restored.allies.lastAutoAction,action);
  assert.equal(restored.allies.units.length,0);
  const hits=restored.allies.hits;
  waitForPaidAutomaticAction(restored,id);
  assert.equal(restored.allies.lastAutoAction.fallback,'enemy-target');
  assert.equal(restored.allies.hits-hits,2);
  assert.equal(restored.allies.sacrifices,1);
});

test('Bodyswap of Sacrifice scales only the spell hits with spell damage and halves ailment damage',{skip:'Bodyswap of Sacrifice 2026-12-25 defer'},()=>{
  const id='bodyswap-sacrifice';
  const state=woundedZombie(7313);
  socketSkill(state,id,1,20);
  assert.ok(perform(state,'skill',{skillId:id}).ok);
  const stats={...getStats(state),noCrit:true,igniteChance:1,spellDamagePct:1,globalIncrease:2,
    areaPct:0,damageWithHitsPct:0,firePct:0,elementalDamagePct:0};
  const source=GEM_LEVEL_DATA[id];
  const index=stats.gemLevel-1;
  const spell=source.power[index]+stats.fullLife*source.constantStats['spell_base_fire_damage_%_maximum_life']/100;
  const explosion=state.allies.units[0].maxHp*(source.levelRows[index].statValues['skill_minion_explosion_life_%']+
    20*source.qualityStats['skill_minion_explosion_life_%'])/100;
  const hit=value=>strike(state,structuredClone(state.enemy),value,{fire:1},undefined,stats);
  const expected=[hit(spell*2),hit(spell*2),hit(explosion)];
  const hits=[];
  assert.equal(castAutomaticMinionAction(state,stats,(enemy,kind,amount)=>hits.push(amount)),true);
  assert.deepEqual(hits,expected);
  assert.equal(state.enemy.ailments.length,3);
  for(const [index,base] of [spell,spell,explosion].entries()){
    const ignite=state.enemy.ailments[index];
    assert.equal(ignite.kind,'ignite');
    assert.ok(Math.abs(ignite.rate-base*.9*.5)<1e-8);
  }
});

test('Bodyswap of Sacrifice skips invulnerable Skitterbots and waits for mana and attributes',{skip:'Bodyswap of Sacrifice 2026-12-25 defer'},()=>{
  const id='bodyswap-sacrifice';
  const state=character('summon-skitterbots',7314);
  startCombat(state);
  advanceGame(state,1);
  const bots=state.allies.units.map(unit=>unit.id);
  assert.equal(bots.length,2);
  socketSkill(state,id,1);
  assert.ok(perform(state,'skill',{skillId:id}).ok);
  const stats=getStats(state);
  assert.equal(automaticMinionActionCanUse(state,{...stats,intelligence:0}),false);
  state.mana=0;
  assert.equal(castAutomaticMinionAction(state,stats,()=>assert.fail('unpaid hit')),false);
  assert.equal(state.allies.lastAutoAction,null);
  state.mana=stats.manaCap;
  assert.ok(castAutomaticMinionAction(state,stats,()=>{}));
  assert.equal(state.allies.lastAutoAction.fallback,'enemy-target');
  assert.deepEqual(state.allies.units.map(unit=>unit.id),bots);
  assert.equal(state.allies.sacrifices,0);
});

test('Convocation is deferred in the current gem phase and cannot be socketed',()=>{
  // 2026-12-25 decision: Convocation is user-deferred
  // (src/skills/gem-scope.mjs DEFERRED_EFFECTS), so its automatic recall
  // runtime stays dormant until the gem is reopened.
  const id='pob-convocation';
  const state=woundedZombie(7315);
  const unit=state.allies.units[0];
  unit.travel=.5;
  const definition=gemDefinition(id);
  assert.ok(definition);
  assert.equal(definition.phaseStatus,'deferred');
  assert.equal(definition.phaseReason,'user-deferred-mechanic');
  assert.equal(definition.completionStatus,'deferred');
  assert.equal(isGemAvailable(id),false);
  assert.throws(()=>socketSkill(state,id,1,20),/暂不开放/);
  advanceGame(state,STEP);
  assert.equal(state.allies.lastAutoAction,null);
  assert.equal(unit.convocationUntil,undefined);
});

test('Dark Pact checks quality and life payment before sacrificing the player',()=>{
  const state=character('dark-pact',7316);
  socketSkill(state,'dark-pact',0,20);
  startCombat(state);
  const stats={...getStats(state),bloodMagic:true};
  const cost=stats.manaCost;
  state.playerHp=stats.fullLife*.14+cost-.5;
  const before=state.playerHp;
  assert.equal(castAutomaticMinionAction(state,stats,()=>assert.fail('unsafe sacrifice')),false);
  assert.equal(state.playerHp,before);
  state.playerHp=stats.fullLife;
  assert.ok(castAutomaticMinionAction(state,stats,()=>{}));
  // Base 12% life sacrificed +0.1% per effective quality point (instance
  // quality plus the matching socket-colour bonus in gemQuality).
  const fraction=(12+Math.trunc(.1*(state.gemQuality['dark-pact']||0)))/100;
  assert.ok(Math.abs(state.playerHp-(stats.fullLife*(1-fraction)-cost))<1e-8,
    'playerHp='+state.playerHp+' fraction='+fraction);
});

for(const id of ['flesh-offering','bone-offering','spirit-offering']){
  test(id+' uses Desecrate corpses when empty and renews on its own clock',()=>{
    const state=woundedZombie(7317);
    const before=state.allies.corpsesConsumed;
    state.allies.corpses=0;
    const gem=socketSkill(state,id,1,20);
    state.mana=getStats(state).manaCap;
    waitForPaidAutomaticAction(state,id);
    // Desecrate-gated corpses (2026-12-31): the offering consumes the
    // 5 Desecrate corpses and the pool replenishes to the floor.
    assert.equal(state.allies.offering.corpseCount,5);
    assert.equal(state.allies.corpses,5);
    assert.equal(state.allies.corpsesConsumed,before+5);
    const duration=(GEM_LEVEL_DATA[id].constantStats.base_skill_effect_duration+
      GEM_LEVEL_DATA[id].constantStats.offering_skill_effect_duration_per_corpse*5)/1000;
    assert.equal(state.allies.offering.expiresAt,state.elapsed+duration);
    const restored=deserializeGame(serializeGame(state));
    advanceGame(restored,duration+1);
    assert.equal(gemRuntimeFor(restored,gem.id).castCount,2);
    assert.equal(restored.allies.corpsesConsumed,before+10);
    assert.ok(getStats(restored).minionOfferingUntil>restored.elapsed);
  });
}
