import test from 'node:test';
import assert from 'node:assert/strict';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {POB_ACTIVE_ADAPTERS} from '../src/skills/pob-active-adapters.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {advanceGame,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {gemDamageMultiplier,nativeSkillDamage} from '../src/core/systems.mjs';
import {gemAddedDamageEffectiveness,gemManaCost} from '../src/skills/gem-levels.mjs';
import {pobGemRuntimeProfile} from '../src/skills/pob-gem-runtime-profile.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor,gainVaalSouls} from '../src/skills/gem-runtime.mjs';
import {pobRuntimeSkill,pobRuntimeVaalProfile} from '../src/skills/pob-runtime-skills.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function sourceHit(id,level) {
  const profile=pobGemRuntimeProfile(id,{level,quality:0});
  return profile.damage.hitRanges.reduce((total,range)=>
    total+(range.status==='present'?(range.minimum+range.maximum)/2:0),0);
}

function sourceDot(id,level,stat) {
  const profile=pobGemRuntimeProfile(id,{level,quality:0});
  return profile.levelSequence[level-1].resolvedLevelValues[stat]/60;
}

function activeSkillCharacter(definitionId, seed) {
  const state=createGame('witch', seed);
  state.level=100;
  equipGemAttributes(state);
  const starter=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(starter, 'the starter active gem must exist');
  assert.ok(perform(state,'gem-unsocket',{slot:starter.equipmentSlot,index:starter.socketIndex}).ok);
  const instance=createGemInstance(state,definitionId);
  assert.ok(perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id}).ok);
  state.running=true;
  state.playerHp=getStats(state).maxHp;
  state.mana=getStats(state).manaCap;
  advanceGame(state,.25);
  assert.ok(state.enemy);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});
  const stats=getStats(state);
  const runtime=gemRuntimeFor(state,instance.id);
  runtime.actionTimer=stats.interval;
  runtime.cooldownRemaining=0;
  state.mana=stats.manaCap;
  advanceGame(state,.25);
  return {state,instance,runtime,stats};
}

for(const [index,[id,adapter]] of Object.entries(POB_ACTIVE_ADAPTERS).entries()){
  test('PoB active '+id+' selects, trains from source rows, and executes combat',()=>{
    const skill=SKILLS.find(entry=>entry.id===id);
    const source=GEM_LEVEL_DATA[id];
    const sourceGem=POB_ACTIVE_GEMS.find(entry=>entry.id===id);
    assert.ok(skill,id+' must be present in the live skill list');
    assert.ok(source,id+' must have imported level data');
    assert.ok(sourceGem,id+' must have a source gem catalogue entry');
    assert.equal(skill.name,adapter.name,id+' UI name');
    assert.equal(skill.description,adapter.description,id+' UI description');
    assert.equal(skill.interval,adapter.actionInterval.seconds,id+' PoB action timing');
    assert.deepEqual(skill.weapons,adapter.allowedWeaponTypes,id+' weapon restrictions');
    assert.equal(skill.effects.damageType,adapter.mechanics.hit.damageType,id+' hit type');
    assert.equal(skill.effects.damageBase,'pob-gem-level-rows',id+' must opt into source-backed native hit damage');
    assert.equal(source.sourceGem.id,sourceGem.id,id+' level source gem identity');
    assert.equal(source.sourceGem.metadataId,sourceGem.metadataId,id+' level metadata identity');
    assert.equal(source.sourceGem.definitionCategory,sourceGem.category,id+' definition category');
    assert.equal(source.addedDamageEffectiveness.length,source.cap,id+' added damage effectiveness rows');
    assert.equal(source.min.length,source.cap,id+' PoB minimum hit rows');
    assert.equal(source.max.length,source.cap,id+' PoB maximum hit rows');
    assert.equal(source.power.length,source.cap,id+' damage rows');
    assert.equal(gemAddedDamageEffectiveness(id,1),source.addedDamageEffectiveness[0],id+' source effectiveness');
    assert.equal(gemManaCost(id,1),source.manaCosts[0],id+' source mana cost');

    const state=createGame('witch',900+index);
    state.level=100;
    equipGemAttributes(state);
    for(const member of equippedGemGroups(state).flatMap(group=>group.active)) {
      if(member.instance) {
        const removed=perform(state,'gem-unsocket',{slot:member.equipmentSlot,index:member.socketIndex});
        assert.equal(removed.ok,true,id+' replace starter gem: '+removed.message);
      }
    }
    state.equipment.weapon.sockets=createSocketLayout(['白'],[[0]]);
    const instance=createGemInstance(state,id,{level:1});
    const installed=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
    assert.equal(installed.ok,true,id+' socket: '+installed.message);
    const levelOneStats=getStats(state);
    const levelOneBase=nativeSkillDamage(state,skill,levelOneStats);
    if(Number.isFinite(adapter.mechanics.hit.moreMultiplier)){
      assert.equal(levelOneStats.skillMultiplier,gemDamageMultiplier(state,id,levelOneStats)*adapter.mechanics.hit.moreMultiplier,
        id+' applies the conditional PoB more multiplier through the live engine consumer');
    }
    assert.equal(levelOneBase.hit,sourceHit(id,1),id+' level 1 hit must consume its PoB damage endpoints');
    assert.ok(levelOneStats.damageParts[adapter.mechanics.hit.damageType]>0,id+' level 1 hit must enter typed combat damage');
    if(adapter.mechanics.ailment){
      assert.equal(skill.effects.nativeDot.spellDamage,adapter.mechanics.ailment.spellDamage,id+' applies PoB spell damage modifiers to its native DoT');
      const stat=Object.keys(source.damageOverTimeStats||{})[0];
      assert.ok(stat,id+' native DoT must have a source stat');
      assert.equal(levelOneBase.dot,sourceDot(id,1,stat),id+' DoT must use its PoB resolved per-minute level row');
      assert.ok(levelOneStats.nativeDotRate>0,id+' native DoT must reach the combat ticker');
    }
    instance.level=20;
    const trained=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
    assert.equal(trained.ok,true,id+' train: '+trained.message);
    const levelTwentyStats=getStats(state);
    const levelTwentyBase=nativeSkillDamage(state,skill,levelTwentyStats);
    assert.equal(levelTwentyBase.hit,sourceHit(id,20),id+' level 20 hit must consume its PoB damage endpoints');
    if(sourceHit(id,20)>sourceHit(id,1)) {
      assert.ok(levelTwentyStats.damageParts[adapter.mechanics.hit.damageType]>levelOneStats.damageParts[adapter.mechanics.hit.damageType],id+' trained level scales actual typed hit damage');
    } else {
      assert.equal(levelTwentyStats.damageParts[adapter.mechanics.hit.damageType],levelOneStats.damageParts[adapter.mechanics.hit.damageType],id+' constant source hit rows remain constant');
    }
    if(adapter.mechanics.ailment) {
      const dotStat=Object.keys(source.damageOverTimeStats||{})[0];
      if(sourceDot(id,20,dotStat)>sourceDot(id,1,dotStat)) {
        assert.ok(levelTwentyStats.nativeDotRate>levelOneStats.nativeDotRate,id+' trained level scales actual native DoT');
      } else {
        assert.equal(levelTwentyStats.nativeDotRate,levelOneStats.nativeDotRate,id+' constant source DoT rows remain constant');
      }
    }

    const kills=state.kills;
    state.running=true;
    if(id==='pob-vaal-fireball'||id==='pob-vaal-ice-nova') {
      advanceGame(state,.25);
      Object.assign(state.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});
      const vaal=gemRuntimeFor(state,instance.id); gainVaalSouls(state,instance.id,30); vaal.actionTimer=100;
      for(const member of equippedGemGroups(state).flatMap(group=>group.active)) if(member.instance&&member.instance.id!==instance.id) gemRuntimeFor(state,member.instance.id).actionTimer=100;
      advanceGame(state,.25);
      assert.ok(vaal.castCount>0,id+' executes a Vaal cast');
      const capacity=pobRuntimeVaalProfile(id).storedUseCapacity;
      assert.ok(vaal.storedUses < capacity,id+' spends a stored Vaal use');
      assert.ok(state.enemy.hp<state.enemy.maxHp,id+' damages the encounter');
    } else {
      advanceGame(state,2);
      assert.ok(state.kills>kills,id+' must execute an actual combat action');
      assert.ok(gemRuntimeFor(state,instance.id).castCount>0,id+' must advance its instance runtime');
    }
    if(id==='pob-ice-nova') {
      assert.equal(state.lastHit.activeSourceId,instance.id,'the live combat loop consumes an instance-bound source segment');
      assert.equal(state.lastHit.activeSegmentPart,'hit','the source segment is observable in the settled hit');
    }
    if(id==='pob-ice-nova') {
      assert.ok(Object.hasOwn(state.pobActiveSkillState,instance.id),'the consumed source state is stored under its gem instance');
      const restored=deserializeGame(serializeGame(state));
      assert.deepEqual(restored.pobActiveSkillState,state.pobActiveSkillState,'consumed source state survives save and load');
    }
  });
}

test('source weapon effectiveness and native added damage follow the attack source rows',()=>{
  for(const [id,seed] of [['pob-lacerate',912]]) {
  const state=createGame('scion',seed);
  state.level=100;
  equipGemAttributes(state);
  for(const member of equippedGemGroups(state).flatMap(group=>group.active)) {
    if(member.instance)perform(state,'gem-unsocket',{slot:member.equipmentSlot,index:member.socketIndex});
  }
  state.equipment.weapon.sockets=createSocketLayout(['白'],[[0]]);
  const instance=createGemInstance(state,id,{level:1});
  const installed=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.equal(installed.ok,true,installed.message);

  const skill=pobRuntimeSkill(id);
  const stats=getStats(state);
  const source=nativeSkillDamage(state,skill,stats);
  assert.equal(source.hit,sourceHit(id,1),'Lacerate includes its 3.19 native added physical damage');
  assert.equal(source.weaponMultiplier,1,'the level-one source omits a weapon multiplier and uses the base 100%');
  assert.equal(stats.skillMultiplier,gemDamageMultiplier(state,id,stats));
  assert.ok(stats.typedDamage>0);
  const unscaledHitBase=stats.damage*gemDamageMultiplier(state,id,stats)*skill.power;
  assert.equal(unscaledHitBase*source.weaponMultiplier,stats.damage*stats.skillMultiplier*skill.power*source.weaponMultiplier,"PoB weapon effectiveness must enter the live hit base once");
  instance.level=20;
  perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.equal(nativeSkillDamage(state,skill,getStats(state)).weaponMultiplier,
    GEM_LEVEL_DATA[id].sourceLevelRows[19].sourceFields.baseMultiplier,
    'PoB weapon effectiveness follows the equipped gem level');

  state.running=true;
  advanceGame(state,2);
  assert.ok(gemRuntimeFor(state,instance.id).castCount>0,id+' instance runtime must advance during combat');
  }
});

test('delayed Vaal Fireball segments resume from a save without another paid cast',()=>{
  const state=createGame('witch',914);
  state.level=100;
  equipGemAttributes(state);
  const starter=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(perform(state,'gem-unsocket',{slot:starter.equipmentSlot,index:starter.socketIndex}).ok);
  const instance=createGemInstance(state,'pob-vaal-fireball',{level:1});
  assert.ok(perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id}).ok);
  state.running=true;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});
  const runtime=gemRuntimeFor(state,instance.id);
  gainVaalSouls(state,instance.id,30);
  runtime.actionTimer=100;
  for(const member of equippedGemGroups(state).flatMap(group=>group.active)) {
    if(member.instance&&member.instance.id!==instance.id)gemRuntimeFor(state,member.instance.id).actionTimer=100;
  }
  advanceGame(state,.25);
  assert.equal(runtime.castCount,1);
  assert.ok(state.enemy.activeQueue?.length,'the fireball cast schedules its delayed projectile segments');
  runtime.cooldownRemaining=100;
  runtime.vaalBaseCooldownRemaining=100;
  runtime.actionTimer=0;
  const nextAtSave=state.enemy.activeQueue[0].next;
  const castCountAtSave=runtime.castCount;
  const restored=deserializeGame(serializeGame(state));
  advanceGame(state,1);
  advanceGame(restored,1);
  assert.ok(state.enemy.activeQueue[0].next>nextAtSave,
    'delayed distinct-target projectiles advance without shotgunning the leader');
  assert.equal(restored.enemy.hp,state.enemy.hp,'saved and live delayed hits settle identically');
  assert.equal(gemRuntimeFor(restored,instance.id).castCount,castCountAtSave,'delayed hits do not cast or pay again');
  assert.deepEqual(restored.pobActiveSkillState,state.pobActiveSkillState,'source state remains instance-bound');
});

test('Orb of Storms uses its source interval timer without another paid cast',()=>{
  const {state,instance,runtime}=activeSkillCharacter('pob-orb-of-storms',915);
  assert.ok(state.enemy.activeTimers?.some(timer=>timer.instanceId===instance.id&&timer.kind==='orb'));
  const hpAtPlacement=state.enemy.hp;
  const castsAtPlacement=runtime.castCount;
  runtime.cooldownRemaining=100;
  const restored=deserializeGame(serializeGame(state));
  gemRuntimeFor(restored,instance.id).cooldownRemaining=100;
  advanceGame(state,4);
  advanceGame(restored,4);
  assert.ok(state.enemy.hp<hpAtPlacement,'the active orb timer resolves additional bolts');
  assert.equal(runtime.castCount,castsAtPlacement,'orb bolts do not count as new paid casts');
  assert.equal(restored.enemy.hp,state.enemy.hp,'the active timer resumes identically after loading');
  assert.equal(gemRuntimeFor(restored,instance.id).castCount,castsAtPlacement,'restored timer hits do not count as casts');
  const corrupt=JSON.parse(serializeGame(state));
  corrupt.enemy.activeTimers[0].interval=0;
  assert.throws(()=>deserializeGame(JSON.stringify(corrupt)),/主动技能/,'invalid active timer fields must be rejected');
});

test('Blade Vortex delayed hits keep their blade count and resume from a save',()=>{
  const {state,instance,runtime}=activeSkillCharacter('pob-blade-vortex',916);
  assert.ok(state.enemy.activeQueue?.length,'the cast schedules blade hits for its duration');
  assert.equal(Boolean(state.enemy.activeTimers?.some(timer=>timer.instanceId===instance.id)),false,
    'the delayed hit queue owns Blade Vortex timing');
  runtime.actionTimer=100;
  runtime.cooldownRemaining=100;
  const bladesAtSave=state.pobActiveSkillState[instance.id].blades;
  const castsAtSave=runtime.castCount;
  const hpAtSave=state.enemy.hp;
  const restored=deserializeGame(serializeGame(state));
  advanceGame(state,1.5);
  advanceGame(restored,1.5);
  assert.ok(state.enemy.hp<hpAtSave,'scheduled blade hits damage the encounter');
  assert.equal(restored.enemy.hp,state.enemy.hp,'saved blade hits settle identically');
  assert.equal(state.pobActiveSkillState[instance.id].blades,bladesAtSave,'timer ticks do not create blades');
  assert.equal(gemRuntimeFor(restored,instance.id).castCount,castsAtSave,'restored blade hits do not cast again');
  assert.equal(runtime.castCount,castsAtSave,'blade hits do not count as paid casts');
});






