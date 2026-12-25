// Early hand-authored skills must read conversion shares, ailment chances
// and repeats from the PoB gem rows (constantStats + per-level statValues),
// growing with gem level/quality instead of frozen hand-written numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../src/core/engine.mjs';
import {nativeSkillDamage} from '../src/core/systems.mjs';
import {SKILLS,sourceSkillEffects} from '../src/skills/skill-data.mjs';
import {pobActiveEncounter} from '../src/skills/pob-active-damage.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';

const EARLY=['split','poison','tornado','ice-shot','cleave','double','reave','heavy','viper','smite',
  'fireball','frost','lightning','summon','meteor','divine','void','soul-drain'];
const skill=id=>SKILLS.find(entry=>entry.id===id);
const near=(actual,expected,label)=>assert.ok(Math.abs(actual-expected)<1e-9,`${label}: ${actual} != ${expected}`);

test('no early skill keeps hand-written bonuses',()=>{
  for(const id of EARLY)assert.deepEqual(skill(id).bonuses,{},id+' bonuses must be empty');
});

test('conversion shares come from skill_physical_damage_%_to_convert_to_* constants',()=>{
  assert.deepEqual(sourceSkillEffects('poison',1).convert,{chaos:.6});
  assert.deepEqual(sourceSkillEffects('viper',20).convert,{chaos:.6});
  // Hand-written 50% was wrong: Ice Shot converts 60% in the source rows.
  assert.deepEqual(sourceSkillEffects('ice-shot',1).convert,{cold:.6});
  assert.deepEqual(sourceSkillEffects('ice-shot',20).convert,{cold:.6});
  assert.deepEqual(sourceSkillEffects('smite',1).convert,{lightning:.5});
  assert.deepEqual(sourceSkillEffects('divine',20).convert,{lightning:.5});
  for(const id of EARLY.filter(entry=>entry!=='summon')){
    const constant=GEM_LEVEL_DATA[id].constantStats||{};
    for(const [type,share] of Object.entries(sourceSkillEffects(id,1).convert||{})){
      near(share,constant['skill_physical_damage_%_to_convert_to_'+type]/100,id+' convert '+type);
    }
  }
});

test('ailment chances come from source stats and grow where the rows grow',()=>{
  // Viper Strike: constant 60% poison, 4s poison from base_skill_effect_duration.
  assert.equal(sourceSkillEffects('viper',1).poisonChance,.6);
  assert.equal(sourceSkillEffects('viper',20).poisonChance,.6);
  assert.equal(sourceSkillEffects('viper',1).poisonDuration,4);
  // Fireball: constant 25% ignite. Double Strike: constant 25% bleed.
  assert.equal(sourceSkillEffects('fireball',1).igniteChance,.25);
  assert.equal(sourceSkillEffects('double',1).bleedChance,.25);
  // Smite shock chance is the per-level base_chance_to_shock_%_from_skill row.
  assert.equal(sourceSkillEffects('smite',1).shockChance,.1);
  assert.equal(sourceSkillEffects('smite',20).shockChance,.19);
  const action=pobActiveEncounter('smite',{level:20,weapon:{physical:{min:10,max:10}},weaponIntervalSeconds:1});
  assert.ok(action.segments.every(segment=>segment.effects.shockChance===.19),'segment shock chance follows gem level');
});

test('Heavy Strike double-damage chance follows the level row and quality',()=>{
  assert.equal(sourceSkillEffects('heavy',1).doubleDamage,.2);
  assert.equal(sourceSkillEffects('heavy',20).doubleDamage,.39);
  assert.equal(sourceSkillEffects('heavy',1,20).doubleDamage,.4);
});

test('repeats follow projectile/chain/additional-hit rows',()=>{
  assert.equal(sourceSkillEffects('split',1).repeat,5);
  assert.equal(sourceSkillEffects('split',20).repeat,9);
  assert.equal(sourceSkillEffects('frost',1).repeat,1);
  assert.equal(sourceSkillEffects('frost',20).repeat,5);
  assert.equal(sourceSkillEffects('lightning',1).repeat,5);
  assert.equal(sourceSkillEffects('lightning',20).repeat,8);
  // Double Strike: 1 + base_skill_number_of_additional_hits (constant 1).
  assert.equal(sourceSkillEffects('double',1).repeat,2);
  assert.equal(sourceSkillEffects('double',20).repeat,2);
  // Tornado Shot: topology repeat is 1; the 3 secondary projectiles are
  // separate segments (tornado_shot_num_of_secondary_projectiles constant).
  assert.equal(sourceSkillEffects('tornado',1).repeat,1);
  const tornado=pobActiveEncounter('tornado',{level:1,weapon:{physical:{min:10,max:10}},weaponIntervalSeconds:1});
  assert.equal(tornado.segments.length,1+GEM_LEVEL_DATA.tornado.constantStats.tornado_shot_num_of_secondary_projectiles);
});

test('Smite flat added lightning is the level row, scaled by added effectiveness',()=>{
  const action=pobActiveEncounter('smite',{level:20,weapon:{physical:{min:10,max:10}},weaponIntervalSeconds:1});
  const melee=action.segments[0].hitParts;
  // Weapon 10 x baseMultiplier 4.886, half converted to lightning, plus
  // added (12..220) x damageEffectiveness 4.886.
  near(melee.physical,10*4.886*.5,'smite physical');
  near(melee.lightning,10*4.886*.5+(12+220)/2*4.886,'smite lightning');
  assert.equal(sourceSkillEffects('smite',1).addedLightning,undefined,'hand addedLightning flag is gone');
});

test('native DoTs read duration/level stats from the source rows',()=>{
  const caustic=sourceSkillEffects('poison',1).nativeDot;
  assert.equal(caustic.kind,'caustic');
  assert.equal(caustic.levelStat,'base_chaos_damage_to_deal_per_minute');
  assert.equal(caustic.durationStat,'base_skill_effect_duration');
  assert.equal(caustic.projectileDamage,true);
  const decay=sourceSkillEffects('soul-drain',1).nativeDot;
  assert.equal(decay.kind,'decay');
  assert.equal(decay.durationStat,'base_skill_effect_duration');
  assert.equal(decay.spellDamage,true);
  assert.equal(decay.qualityDuration,undefined,'quality already folds into the merged duration stat');
  const beam=sourceSkillEffects('void',1).nativeDot;
  assert.equal(beam.hitless,true);
  assert.equal(beam.stageCountStat,'display_max_fire_beam_stacks');
  assert.equal(beam.stageDamageStat,'fire_beam_additional_stack_damage_+%_final');
});

test('mechanics with no source stat are removed and annotated, not invented',()=>{
  assert.equal(sourceSkillEffects('ice-shot',1).chill,undefined);
  assert.equal(sourceSkillEffects('frost',1).freeze,undefined);
  assert.equal(sourceSkillEffects('lightning',1).shock,undefined);
  assert.equal(sourceSkillEffects('divine',1).shock,undefined);
  assert.equal(sourceSkillEffects('smite',1).heal,undefined);
  assert.equal(sourceSkillEffects('soul-drain',1).drain,undefined);
  for(const id of ['ice-shot','frost','lightning','divine','smite','soul-drain','reave']){
    assert.ok(skill(id).pob.unsupportedMechanics.length>0,id+' annotates its unimplemented mechanic');
  }
});

test('Summon Skeletons count/limit stay source-stat driven',()=>{
  const minion=skill('summon').effects.minion;
  assert.equal(minion.countStat,'number_of_melee_skeletons_to_summon');
  assert.equal(minion.limitStat,'base_number_of_skeletons_allowed');
});

test('stat passes refresh shared effects to the equipped gem level',()=>{
  const s=createGame('scion',7);
  s.skillId='heavy';
  s.gems.heavy={level:20,xp:0};
  nativeSkillDamage(s,skill('heavy'));
  assert.equal(skill('heavy').effects.doubleDamage,.39,'level 20 double-damage chance');
  s.gems.heavy={level:1,xp:0};
  nativeSkillDamage(s,skill('heavy'));
  assert.equal(skill('heavy').effects.doubleDamage,.2,'back to level 1');
});
