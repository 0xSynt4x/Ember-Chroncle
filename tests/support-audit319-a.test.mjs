// 3.19 hand-authored support audit (batch A): the twelve gems whose
// hand-written rows drifted from the PoB v2.21.1 definitions, plus the
// conditional-state cache signature. Expected numbers are the original
// level/quality rows, not the implementation's own arithmetic.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform} from '../src/core/engine.mjs';
import {SKILLS,SUPPORTS} from '../src/core/data.mjs';
import {supportBonuses,supportConditionContext,supportConditionSignature} from '../src/core/systems.mjs';
import {supportEffectLine} from '../src/skills/support-effects.mjs';
import {linkSupports,setGemInstanceProgress} from './support-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';

const skill=id=>SKILLS.find(g=>g.id===id);
const gem=id=>SUPPORTS.find(g=>g.id===id);
function state(skillId,supports,{level=20,quality=0}={}){
  const s=createGame('scion',991);s.level=100;
  const weapon=generateItem(s,1,'normal','weapon',skill(skillId).weapons[0]);
  weapon.sockets=socketLayoutWithMainLink(['白','白']);
  s.inventory.push(weapon);assert.ok(perform(s,'equip',{id:weapon.id}).ok);
  equipGemAttributes(s);
  const main=Object.values(s.gemInstances).find(i=>i.definitionId===skillId)
    ??createGemInstance(s,skillId);
  assert.ok(perform(s,'gem-socket',{slot:'weapon',index:0,id:main.id}).ok);
  linkSupports(s,supports);
  for(const id of supports)setGemInstanceProgress(s,id,{level,xp:0,quality});
  return s;
}
const bonus=(skillId,id,opts)=>supportBonuses(state(skillId,[id],opts));

test('infernal legion: effectiveness-scaled burn, quality is fire damage taken',()=>{
  const l1=bonus('summon','infernal-legion',{level:1,quality:20}).minionSupport;
  assert.equal(l1.infernalLegion.areaFireDamagePerSecond,15.45);
  assert.equal(l1.infernalLegion.fireDamageTakenPct,-.2);
  assert.equal(l1.damagePct,0,'quality no longer grants minion damage');
  const l20=bonus('summon','infernal-legion',{level:20,quality:20}).minionSupport.infernalLegion;
  assert.equal(l20.areaFireDamagePerSecond,2092.55);
  assert.equal(l20.selfBurnLifePerSecond,.4);assert.equal(l20.burningRadiusBonus,5);
  assert.match(supportEffectLine(state('summon',['infernal-legion'],{quality:20}),gem('infernal-legion')),/承受的火焰伤害 −20%/);
});

test('physical to lightning / cold to fire: extra plus 50% conversion, dual quality',()=>{
  for(const [skillId,id,extra,convert,incA,incB] of [
    ['cleave','phys-to-light','extraPhysLightning','physicalToLightning','physical','lightning'],
    ['frost','cold-to-fire','extraColdFire','coldToFire','cold','fire'],
  ]){
    const l1=bonus(skillId,id,{level:1,quality:20});
    assert.equal(l1[extra],.1,id);assert.equal(l1[convert],.5,id);
    assert.equal(l1.increased[incA],.1,id);assert.equal(l1.increased[incB],.1,id);
    const l20=bonus(skillId,id,{level:20});
    assert.equal(l20[extra],.29,id);assert.equal(l20[convert],.5,id);
    assert.match(supportEffectLine(state(skillId,[id],{quality:20}),gem(id)),/额外为.*转化为/);
  }
});

test('spell echo repeats at 10% less damage',()=>{
  const b=bonus('fireball','echo',{quality:20});
  // 10% less is global (damage channel); repeat itself is spell-only.
  assert.equal(b.repeat,2);assert.deepEqual(b.repeatMultipliers,[1,1]);
  assert.equal(b.damage,.9);assert.equal(b.repeatKind,'spell');
  assert.equal(b.speed,1.54);assert.equal(b.increased.spell,.1);
});

test('increased critical strikes: +2% base crit, no generic damage',()=>{
  const b=bonus('cleave','precision',{level:1,quality:20});
  assert.equal(b.baseCritChance,.02);assert.equal(b.crit,.8);
  assert.equal(b.increased.all,0);
  assert.match(supportEffectLine(state('cleave',['precision'],{level:1,quality:20}),gem('precision')),/基础暴击率 \+2%/);
});

test('chance to bleed adds flat physical damage with weapons',()=>{
  const l1=bonus('cleave','bleed-support',{level:1});
  assert.deepEqual(l1.addedPhysical,{min:1,max:2});
  assert.equal(l1.bleedChance,.25);assert.equal(l1.bleedMore,1);
  const l20=bonus('cleave','bleed-support',{level:20,quality:20});
  assert.deepEqual(l20.addedPhysical,{min:44,max:66});
  assert.equal(l20.bleedMore,1.19);assert.equal(l20.increased.bleed,.1);
});

test('ruthless: bleeding more, period and stun fields, quality attack damage',()=>{
  const b=bonus('heavy','force',{level:20,quality:20});
  assert.equal(b.ruthless,.98);assert.equal(b.ruthlessAilment,.98);
  assert.equal(b.ruthlessPeriod,3);assert.equal(b.ruthlessStunMs,800);
  assert.equal(b.increased.attack,.1);assert.equal(b.increased.all,0);
});

test('feeding frenzy quality extends the buff duration',()=>{
  const b=bonus('summon','feeding-frenzy',{level:20,quality:20}).minionSupport;
  assert.equal(b.feedingFrenzy.durationMs,6900); // 5900 + 20*50ms
  assert.equal(b.movementSpeed,0,'no unconditional movement speed from quality');
  assert.equal(b.feedingFrenzy.movementSpeed,.1);
  assert.doesNotMatch(supportEffectLine(state('summon',['feeding-frenzy'],{quality:20}),gem('feeding-frenzy')),/常驻移动速度/);
});

test('culling strike quality is increased damage, not life recovery',()=>{
  const b=bonus('cleave','culling',{level:20,quality:20});
  assert.equal(b.culling,.1);assert.equal(b.increased.all,.48); // 38 + 10
  assert.equal(b.cullRecovery,0);
  assert.equal(bonus('cleave','culling',{level:1,quality:20}).increased.all,.1);
});

test('fortify quality is attack damage, not duration',()=>{
  const b=bonus('cleave','fortify',{level:20,quality:20});
  assert.equal(b.more.melee,1.19);assert.equal(b.meleeAilmentMore,1.19);
  assert.equal(b.increased.attack,.1);assert.equal(b.fortifyDuration,1);
});

test('vile toxins quality is 1% poison damage per point',()=>{
  const b=bonus('viper','vile-toxins',{level:20,quality:20});
  assert.equal(b.poisonMore,1.19);assert.equal(b.increased.poison,.2);
  assert.equal(b.poisonHitMorePerStack,.05);assert.equal(b.poisonHitStackLimit,8);
});

test('multistrike quality is melee physical damage',()=>{
  const b=bonus('cleave','multistrike',{level:20,quality:20});
  assert.equal(b.increased.physical,.1);assert.equal(b.meleePhysicalIncreased,.1);
  assert.equal(b.increased.melee,0);
  assert.deepEqual(b.repeatMultipliers,[.8,.8*1.22,.8*1.44]);
});

test('added lightning accumulates with other added-lightning sources',()=>{
  const alone=bonus('fireball','added-lightning');
  const innervate=state('fireball',['pob-support-innervate']);
  innervate.innervatedUntil=999;
  const other=supportBonuses(innervate).addedLightning;
  assert.ok(other.max>0,'innervate contributes while innervated');
  const both=state('fireball',['pob-support-innervate','added-lightning']);
  both.innervatedUntil=999;
  const combined=supportBonuses(both).addedLightning;
  assert.equal(combined.min,alone.addedLightning.min+other.min);
  assert.equal(combined.max,alone.addedLightning.max+other.max);
});

test('condition signature tracks charges, intensity, buffs, distance, channelling; dead is false',()=>{
  const s=createGame('scion',991);
  s.enemy={hp:10,maxHp:10,distance:40,ailments:[],chillTime:0};
  assert.equal(supportConditionContext(s).dead,false);
  const base=supportConditionSignature(s);
  const changed=mutate=>{
    const copy=structuredClone(s);mutate(copy);
    assert.notEqual(supportConditionSignature(copy),base);
  };
  changed(c=>{c.charges.stacks.frenzy=[1];});
  changed(c=>{c.charges.stacks.power=[1,2];});
  changed(c=>{c.charges.stacks.endurance=[1];});
  changed(c=>{c.intensityStacks=2;});
  changed(c=>{c.arcaneSurgeUntil=(c.elapsed||0)+10;});
  changed(c=>{c.lifetapUntil=(c.elapsed||0)+10;});
  changed(c=>{c.innervatedUntil=(c.elapsed||0)+10;});
  changed(c=>{c.enemy.distance=5;});
  changed(c=>{c.channelSkillId='cyclone';c.channelSeconds=1;});
});
