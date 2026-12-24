import test from 'node:test';
import assert from 'node:assert/strict';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {POB_ACTIVE_ADAPTERS} from '../src/skills/pob-active-adapters.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {pobGemRuntimeProfile} from '../src/skills/pob-gem-runtime-profile.mjs';
import {advanceGame,createGame,getStats,perform} from '../src/core/engine.mjs';
import {nativeSkillDamage} from '../src/core/systems.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const id='pob-spark';

function sourceMeanHit(level) {
  const profile=pobGemRuntimeProfile(id,{level,quality:0});
  return profile.damage.hitRanges.reduce((total,range)=>
    total+(range.status==='present'?(range.minimum+range.maximum)/2:0),0);
}

test('PoB Spark uses complete source damage and timing in selectable auto-combat',()=>{
  const adapter=POB_ACTIVE_ADAPTERS[id];
  const source=GEM_LEVEL_DATA[id];
  const catalogGem=POB_ACTIVE_GEMS.find(gem=>gem.id===id);
  const skill=SKILLS.find(entry=>entry.id===id);

  assert.ok(adapter,'Spark has a PoB direct-hit adapter');
  assert.ok(source,'Spark has imported PoB gem data');
  assert.ok(catalogGem,'Spark is present in the selectable PoB active-gem catalogue');
  assert.ok(skill,'Spark is present in the live skill list');
  assert.deepEqual(adapter.pob.skillTypes,source.sourceSkillDefinition.skillTypes);
  assert.deepEqual(adapter.pob.skillTypes,catalogGem.skillTypes);
  assert.equal(source.source,'Skills/act_int.lua');
  assert.equal(source.levelRows.length,source.cap);
  assert.equal(source.sourceLevelRows.length,source.cap);
  assert.equal(source.min.length,source.cap);
  assert.equal(source.max.length,source.cap);
  assert.equal(source.addedDamageEffectiveness.length,source.cap);
  assert.equal(source.sourceSkillDefinition.timing.topLevel.castTime,0.6);
  assert.equal(adapter.actionInterval.seconds,source.sourceSkillDefinition.timing.topLevel.castTime);
  assert.equal(skill.interval,source.sourceSkillDefinition.timing.topLevel.castTime);
  assert.deepEqual(adapter.unsupportedMechanics,[
    '投射物飞行、转向与碰撞几何不模拟。',
    'PoB 投射物数量及弹道空间覆盖不模拟。',
    'PoB 持续时间与同一目标的重复命中不模拟，每次施放只结算一次直击。',
  ]);

  const state=createGame('witch',946);
  state.level=100;
  equipGemAttributes(state);
  for(const member of equippedGemGroups(state).flatMap(group=>group.active)) {
    if(member.instance) {
      const removed=perform(state,'gem-unsocket',{slot:member.equipmentSlot,index:member.socketIndex});
      assert.equal(removed.ok,true,removed.message);
    }
  }
  state.equipment.weapon.sockets=createSocketLayout(['白'],[[0]]);
  const instance=createGemInstance(state,id,{level:1});
  const installed=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.equal(installed.ok,true,installed.message);

  const levelOneStats=getStats(state);
  const levelOneDamage=nativeSkillDamage(state,skill,levelOneStats);
  assert.equal(levelOneDamage.hit,sourceMeanHit(1));
  assert.ok(levelOneStats.damageParts.lightning>0,'level 1 PoB hit contributes lightning damage');

  instance.level=20;
  const trained=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.equal(trained.ok,true,trained.message);
  const levelTwentyStats=getStats(state);
  const levelTwentyDamage=nativeSkillDamage(state,skill,levelTwentyStats);
  assert.equal(levelTwentyDamage.hit,sourceMeanHit(20));
  assert.ok(levelTwentyStats.damageParts.lightning>levelOneStats.damageParts.lightning,
    'level 20 PoB rows raise actual lightning hit damage');

  const killsBefore=state.kills;
  state.running=true;
  advanceGame(state,2);
  assert.ok(state.kills>killsBefore,'Spark can kill an enemy through normal auto-combat');
  assert.ok(gemRuntimeFor(state,instance.id).castCount>0,'equipped Spark advances its normal gem runtime');
});
