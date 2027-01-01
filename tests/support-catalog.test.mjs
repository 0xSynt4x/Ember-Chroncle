// Support gems must match the original per-level tables. These assertions are
// the contract for "挨个核对": every number below is the original row.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,getStats,generateItem,advanceGame,perform,claimOffline,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {SUPPORTS,SKILLS} from '../src/core/data.mjs';
import {canSupport} from '../src/skills/skill-data.mjs';
import {gemTrainingCap,grantGemXp,supportBonuses,minionReservation} from '../src/core/systems.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {POB_SUPPORT_GEMS} from '../src/data/pob-support-gem-catalog.mjs';
import {supportEffectLine} from '../src/skills/support-effects.mjs';
import {linkSupports,setGemInstanceProgress,compatibleSkillFor} from './support-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {applyBase,basesFor} from '../src/items/item-bases.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {isGemAvailable,isGemAcquireable} from '../src/skills/gem-instances.mjs';
import {isWiredGemId,RETALIATION_DISCARDED_IDS,DEFERRED_EFFECTS} from '../src/skills/gem-scope.mjs';
import {enemyDefense} from '../src/combat/defense.mjs';

const gem=id=>SUPPORTS.find(g=>g.id===id);
const skill=id=>SKILLS.find(k=>k.id===id);
const coverage=JSON.parse(readFileSync(new URL('../work/skill-gem-coverage-baseline.json',import.meta.url),'utf8'));
const deferredSupportIds=new Set(coverage.rows
  .filter(row=>row.roles.includes('support')&&['deferred','user-deferred'].includes(row.phaseStatus))
  .map(row=>row.id));
// Trap/mine/banner supports wired 2026-12-27: the frozen baseline
// still marks them deferred, availability follows the wired scope.
for (const id of [...deferredSupportIds]) if (isWiredGemId(id)) deferredSupportIds.delete(id);
// Link/Pact, Automation/Autoexertion and blessing supports wired 2026-12-26
// (WIRED_PHASE_OVERRIDES in gem-instances); the frozen baseline still marks
// them deferred while availability follows the wired scope.
for (const id of ['pob-support-frigid-bond','pob-support-divine-blessing','pob-support-eternal-blessing']) deferredSupportIds.delete(id);
// Retaliation supports discarded 2026-12-26 (user decision); the baseline
// still marks them in-scope while availability is closed in gem-instances.
for (const id of RETALIATION_DISCARDED_IDS) deferredSupportIds.add(id);
// Explicitly deferred mechanics override the frozen newer-source phase.
for(const row of coverage.rows)if(row.roles.includes('support')&&DEFERRED_EFFECTS.has(row.effect))deferredSupportIds.add(row.id);
// A level-100 character with only the given support linked, at the given gem level.
function linked(id,level=20,quality=0,skillId='cleave'){
  const s=createGame('scion',5);s.level=100;
  const selectedSkill=compatibleSkillFor([id],skillId);
  const weapon=generateItem(s,1,'normal','weapon',skill(selectedSkill).weapons[0]);
  weapon.sockets=socketLayoutWithMainLink(['白','白']);
  s.inventory.push(weapon);assert.ok(perform(s,'equip',{id:weapon.id}).ok);
  equipGemAttributes(s);
  // Pure curses and reservations do not become the primary attack. Give the
  // shared socket fixture its host explicitly, then select the real link.
  s.skillId=selectedSkill;
  linkSupports(s,[id]);
  const selected=perform(s,'skill',{skillId:selectedSkill});assert.ok(selected.ok,selected.message);
  setGemInstanceProgress(s,id,{level,xp:0,quality});return s;
}
const rel=(a,b)=>+(a/b-1).toFixed(4);
const CRIT_DMG_ROWS=[100,102,104,106,108,110,112,114,116,118,120,122,124,126,128,130,132,134,136,138];

test('no support description contains a numeric range; numbers come from the live effect line',()=>{
  for(const g of SUPPORTS)assert.doesNotMatch(g.description,/\d+\s*[–-]\s*\d+\s*%/,`${g.name} still shows a range`);
  for(const g of SUPPORTS){
    const deferred=deferredSupportIds.has(g.id);
    assert.equal(isGemAvailable(g.id),!deferred,g.id+' availability must match the planned phase');
    if(deferred)continue;
    // Voidstorm only supports Blink/Mirror Arrow clones; movement gems are
    // discarded, so it currently has no available host skill to link into.
    if(!isGemAvailable(compatibleSkillFor([g.id],'cleave'))){
      assert.equal(g.id,'pob-support-voidstorm',g.id+' has no available host skill');
      continue;
    }
    const line=supportEffectLine(linked(g.id,Math.min(20,gemTrainingCap(g.id))),g);
    assert.doesNotMatch(line,/\d+\s*[–-]\s*\d+\s*%/,`${g.name} effect line shows a range: ${line}`);
  }
});
test('a support effect line reflects its real gem level, not a fixed range',()=>{
  const low=supportEffectLine(linked('melee-physical',1),gem('melee-physical')),high=supportEffectLine(linked('melee-physical',20),gem('melee-physical'));
  assert.match(low,/\+30%/);assert.match(high,/\+49%/);assert.notEqual(low,high);
});

// ---- the seven former stand-ins now use original mechanics ---------------------
test('强击 = Ruthless: every third melee hit gains the original More',()=>{
  const RUTHLESS=[70,71,73,74,76,77,79,80,82,83,85,86,88,89,91,92,94,95,97,98];
  for(let l=1;l<=20;l++)assert.equal(Math.round(supportBonuses(linked('force',l)).ruthless*100),RUTHLESS[l-1],`L${l}`);
  assert.equal(canSupport(gem('force'),skill('fireball')),false);assert.equal(canSupport(gem('force'),skill('cyclone')),false,'channelling is excluded');
});
test('迅捷 = Faster Attacks: attack speed only, original rows',()=>{
  const FAST=[25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44]; // 3.19 Faster Attacks rows
  for(let l=1;l<=20;l++)assert.equal(supportBonuses(linked('haste',l)).attackSpeed,FAST[l-1]/100,`L${l}`);
  assert.equal(supportBonuses(linked('haste',20)).damage,1,'Faster Attacks costs no damage');
  assert.equal(canSupport(gem('haste'),skill('fireball')),false,'attack only');
});
test('精准 = Increased Critical Strikes: +2% base crit, +60%..117% increased crit, +1% per quality',()=>{
  assert.equal(supportBonuses(linked('precision',1)).crit,0.6);assert.equal(supportBonuses(linked('precision',20)).crit,1.17);
  assert.equal(supportBonuses(linked('precision',1)).baseCritChance,0.02);
  assert.equal(supportBonuses(linked('precision',1,20)).increased.all,0,'no generic increased damage');
  assert.equal(Math.round(supportBonuses(linked('precision',1,20)).crit*100),80);
  assert.equal(gem('precision').unlockLevel,8);
});
test('坚守 = Life Gain on Hit: flat life per hit, 6..44',()=>{
  assert.equal(supportBonuses(linked('guard',1)).lifeOnHit,6);assert.equal(supportBonuses(linked('guard',20)).lifeOnHit,44);
  assert.equal(supportBonuses(linked('guard',1,20)).lifeOnHit,16);
  assert.equal(canSupport(gem('guard'),skill('fireball')),false,'attack only');
});
test('汲取 = Damage on Full Life: More damage while at full life',()=>{
  assert.equal(supportBonuses(linked('leech',1)).fullLifeMore,1.2);assert.equal(supportBonuses(linked('leech',20)).fullLifeMore,1.34);
  assert.equal(canSupport(gem('leech'),skill('fireball')),false,'attack only');
});
test('投射增幅 = Faster Projectiles: increased projectile damage and speed',()=>{
  assert.equal(Math.round(supportBonuses(linked('projectiles',1,0,'split')).increased.projectile*100),20);assert.equal(Math.round(supportBonuses(linked('projectiles',20,0,'split')).increased.projectile*100),29);
  assert.equal(Math.round(supportBonuses(linked('projectiles',20,0,'split')).projectileSpeedPct*100),69);
  assert.equal(canSupport(gem('projectiles'),skill('cleave')),false);
});
test('启迪已随 28 个自创机制辅助一并删除',()=>{
  assert.equal(gem('insight'),undefined);
});

// ---- fourteen added supports --------------------------------------------------
test('added supports exist with original unlock levels',()=>{
  const expected={'phys-to-light':18,'cold-to-fire':18,'void-manip':8,'added-chaos':31,'burning-damage':31,'deadly-ailments':18,'unbound-ailments':8,'vile-toxins':38,'crit-damage':18,'faster-casting':18,'hypothermia':31,'combustion':8,'more-duration':31,'less-duration':31};
  for(const [id,lvl] of Object.entries(expected)){assert.ok(gem(id),id);assert.equal(gem(id).unlockLevel,lvl,id);}
  const removedAuraDefinitions=['mechanic-aura-prism','mechanic-aura-fort','mechanic-aura-mist','mechanic-aura-spring','mechanic-aura-aim','mechanic-aura-pure','mechanic-aura-wither'];
  for(const id of removedAuraDefinitions)assert.equal(gem(id),undefined,`${id} is replaced by PoE reservation gem rules`);
  const supportRows=coverage.rows.filter(row=>row.roles.includes('support'));
  assert.equal(supportRows.length,263,'coverage profile retains all source support records');
  // This frozen newer-source inventory is not the PoE 3.19 denominator.
  assert.equal(supportRows.filter(row=>row.phaseStatus==='in-scope').length,225,'frozen source phase inventory');
  assert.equal(POB_SUPPORT_GEMS.length,263);
  for(const row of supportRows){
    const imported=POB_SUPPORT_GEMS.find(gem=>gem.metadataId===row.metadataId);
    assert.ok(imported,row.name+' source metadata is retained');
    assert.equal(imported.effectId,row.effect,row.name+' source effect is retained');
  }
});
test('PoB minion supports use isolated minion fields, original rows and summon-only links',()=>{
  const expectedUnlock={'minion-damage':8,'minion-life':18,'minion-speed':18,'elemental-army':31,'summon-phantasm':4,'feeding-frenzy':31,predator:18,'meat-shield':31,'infernal-legion':8,'fresh-meat':18};
  for(const [id,unlock] of Object.entries(expectedUnlock)){
    assert.equal(gem(id).unlockLevel,unlock,id);
    assert.equal(canSupport(gem(id),skill('summon')),true,id);
  }
  for(const id of Object.keys(expectedUnlock).filter(id=>id!=='summon-phantasm'))assert.equal(canSupport(gem(id),skill('dominating-blow')),true,`${id} supports a PoB CreatesMinion skill`);
  for(const id of Object.keys(expectedUnlock))assert.equal(canSupport(gem(id),skill('vaal-domination')),true,`${id} supports the retained CreatesSentinelMinion runtime`);
  assert.equal(isGemAcquireable('vaal-domination'),false,'the post-3.19 gem remains sealed from acquisition');
  for(const id of Object.keys(expectedUnlock).filter(id=>id!=='summon-phantasm'))assert.equal(canSupport(gem(id),skill('fireball')),false,`${id} -> fireball`);
  assert.equal(canSupport(gem('summon-phantasm'),skill('fireball')),true,'Phantasm can support a skill that hits');
  assert.equal(canSupport(gem('summon-phantasm'),skill('cleave')),true,'Phantasm can support attacks that hit');
  const damage=linked('minion-damage',20,20,'summon');
  const damageBonus=supportBonuses(damage);
  assert.ok(Math.abs(damageBonus.minionSupport.damageMore-1.39)<1e-12);
  assert.equal(damageBonus.minionSupport.lifeMore,.75);
  assert.equal(damageBonus.minionSupport.damagePct,.1);
  assert.equal(damageBonus.damage,1);
  assert.equal(damageBonus.hp,1);
  const lifeState=linked('minion-life',20,20,'summon'),life=supportBonuses(lifeState);
  assert.equal(life.minionSupport.lifeMore,1.49);
  assert.equal(life.minionSupport.lifePct,.15); // 3.19 quality 0.75%/quality
  const speed=supportBonuses(linked('minion-speed',20,20,'summon'));
  assert.equal(speed.minionSupport.movementSpeed,.54);
  assert.equal(speed.minionSupport.attackSpeed,.34);
  assert.equal(speed.minionSupport.castSpeed,.34);
  assert.match(supportEffectLine(damage,gem('minion-damage')),/伤害 总增/);
  assert.match(supportEffectLine(lifeState,gem('minion-life')),/最大生命 总增/);
  assert.match(supportEffectLine(linked('minion-speed',20,0,'summon'),gem('minion-speed')),/攻击速度/);
  const elemental=linked('elemental-army',20,20,'summon'),elementalBonus=supportBonuses(elemental);
  assert.equal(elementalBonus.minionSupport.elementalResistance,.29);assert.equal(elementalBonus.minionSupport.maximumElementalResistance,.04);
  assert.equal(elementalBonus.minionSupport.elementalDamageMore,1.19);assert.equal(elementalBonus.minionSupport.exposureOnHitChance,1);
  assert.match(supportEffectLine(elemental,gem('elemental-army')),/抗性上限/);
  const phantasm=linked('summon-phantasm',20,20,'summon'),phantasmBonus=supportBonuses(phantasm).minionSupport.phantasm;
  assert.ok(Math.abs(phantasmBonus.killChance-.79)<1e-12);assert.equal(phantasmBonus.rareUniqueHitChance,.2);assert.equal(phantasmBonus.limit,10);
  assert.equal(phantasmBonus.physicalDamageMinPerActive,42);assert.equal(phantasmBonus.physicalDamageMaxPerActive,65);assert.equal(phantasmBonus.durationMs,15000);
  assert.match(supportEffectLine(phantasm,gem('summon-phantasm')),/每个幻灵物理法术伤害/);
  const frenzy=linked('feeding-frenzy',20,20,'summon'),frenzyStats=supportBonuses(frenzy).minionSupport;
  const frenzyBonus=frenzyStats.feedingFrenzy;
  assert.equal(frenzyBonus.chanceOnHit,.44);assert.equal(frenzyBonus.durationMs,6900,'quality adds 50ms per point');assert.equal(frenzyBonus.damageMore,1.1);
  assert.equal(frenzyStats.movementSpeed,0,'quality extends duration, not unconditional movement speed');
  assert.equal(frenzyBonus.movementSpeed,.1,'the temporary Frenzy buff retains its base 10% movement speed');
  assert.equal(frenzyBonus.attackSpeed,.1);assert.equal(frenzyBonus.castSpeed,.1);
  const unqualifiedFrenzy=supportBonuses(linked('feeding-frenzy',20,0,'summon')).minionSupport;
  assert.equal(unqualifiedFrenzy.movementSpeed,0,'0% quality grants no unconditional movement speed');
  assert.equal(unqualifiedFrenzy.feedingFrenzy.movementSpeed,.1,'the temporary buff remains 10% at 0% quality');
  const frenzyLine=supportEffectLine(frenzy,gem('feeding-frenzy'));
  assert.doesNotMatch(frenzyLine,/常驻移动速度/);assert.match(frenzyLine,/持续 6\.9 秒/);
  assert.match(frenzyLine,/狂暴期间伤害 总增/);
  const predator=linked('predator',20,20,'summon'),predatorBonus=supportBonuses(predator).minionSupport;
  assert.equal(predatorBonus.damageMore,1.12);assert.equal(predatorBonus.damagePct,.1);assert.equal(predatorBonus.predator.focusedTargetDamageMore,1.24);
  assert.match(supportEffectLine(predator,gem('predator')),/当前目标专注伤害 总增/);
  const shield=linked('meat-shield',20,20,'summon'),shieldBonus=supportBonuses(shield).minionSupport;
  assert.equal(shieldBonus.meatShield.damageTakenMore,.76);assert.equal(shieldBonus.meatShield.physicalReductionPct,.05); // 3.19 rows + qualityassert.equal(shieldBonus.meatShield.nearbyDamageMore,1.3);
  assert.equal(shieldBonus.movementSpeed,.29);assert.equal(shieldBonus.meatShield.tauntChance,.2);
  assert.match(supportEffectLine(shield,gem('meat-shield')),/近身伤害 总增/);
  const infernal=linked('infernal-legion',20,20,'summon'),infernalBonus=supportBonuses(infernal).minionSupport.infernalLegion;
  assert.equal(infernalBonus.selfBurnLifePerSecond,.4);assert.equal(infernalBonus.areaFireDamagePerSecond,2092.55,'effectiveness-scaled at requirement level 70');
  assert.equal(infernalBonus.burningRadiusBonus,5);assert.equal(infernalBonus.fireDamageTakenPct,-.2,'quality: minions take 20% less fire damage');
  assert.equal(supportBonuses(infernal).minionSupport.damagePct,0);
  assert.match(supportEffectLine(infernal,gem('infernal-legion')),/火焰持续伤害/);
  const fresh=linked('fresh-meat',20,20,'summon'),freshBonus=supportBonuses(fresh).minionSupport;
  assert.equal(freshBonus.freshMeat.durationPctOfSummonDuration,.1);assert.equal(freshBonus.freshMeat.maxDurationMs,10000);
  assert.equal(freshBonus.freshMeat.criticalStrikeChancePctPoints,3.9);assert.equal(freshBonus.freshMeat.criticalStrikeMultiplierPct,69);
  assert.equal(freshBonus.freshMeat.adrenalineDamage,1);assert.equal(freshBonus.freshMeat.adrenalineSpeed,.25);assert.equal(freshBonus.freshMeat.adrenalinePhysicalDamageReduction,.1);
  assert.equal(freshBonus.criticalStrikeChancePct,.2);assert.match(supportEffectLine(fresh,gem('fresh-meat')),/Wakened|暴击几率/);
  for(const state of [elemental,phantasm,frenzy,predator,shield,infernal,fresh]){const bonus=supportBonuses(state);assert.equal(bonus.damage,1);assert.equal(bonus.hp,1);assert.equal(bonus.speed,1);}
});
test('Divine Sentinel uses PoB levels, its six aura options, and minion skill compatibility',()=>{
  const source=GEM_LEVEL_DATA['divine-sentinel'];
  assert.equal(gem('divine-sentinel').unlockLevel,72);
  assert.equal(source.cap,15);
  assert.equal(source.naturalMaxLevel,3);
  assert.equal(gemTrainingCap('divine-sentinel'),3);
  assert.deepEqual(source.divineSentinelAuras,[
    {id:'physical-as-fire',physicalDamageGainAsFire:.15},
    {id:'physical-as-lightning',physicalDamageGainAsLightning:.15},
    {id:'life-regen',lifeRegenerationPct:1.5},
    {id:'mana-regen',manaRegenerationPct:30},
    {id:'chaos-resistance',chaosResistance:23},
    {id:'reduced-curse-effect',curseEffectIncPct:-50},
  ]);
  assert.equal(canSupport(gem('divine-sentinel'),skill('summon')),true);
  assert.equal(canSupport(gem('divine-sentinel'),skill('vaal-domination')),true,
    'PoB allows support of a skill with CreatesSentinelMinion');
  assert.equal(canSupport(gem('divine-sentinel'),skill('fireball')),false);

  const state=linked('divine-sentinel',3,20,'summon');
  const support=supportBonuses(state).minionSupport;
  assert.equal(support.divineSentinel.areaOfEffectPct,46);
  assert.equal(support.lifePct,.1);
  assert.deepEqual(support.divineSentinel.auraPool,source.divineSentinelAuras);
  assert.match(supportEffectLine(state,gem('divine-sentinel')),/六种圣堂光环之一/);
  const sentinel=setGemInstanceProgress(state,'divine-sentinel',{level:2,xp:0});
  grantGemXp(state,1_000_000);
  assert.deepEqual({level:sentinel.level,xp:sentinel.xp},{level:3,xp:0});
});
test('召唤技能按 PoB 同时核对宝石本体和召唤生物输出类型',()=>{
  const skeleton=skill('summon');
  const archer=skill('summon-skeletons-archers');
  const mage=skill('summon-skeletons-mages');
  assert.ok(skeleton&&archer&&mage);
  assert.equal(canSupport(gem('melee-physical'),skeleton),true);
  assert.equal(canSupport(gem('melee-physical'),archer),false);
  assert.equal(canSupport(gem('faster-casting'),skeleton),true,'Summon Skeletons is itself a Spell');
  assert.equal(canSupport(gem('faster-casting'),mage),true);
  assert.equal(canSupport(gem('projectiles'),skeleton),false);
  assert.equal(canSupport(gem('projectiles'),archer),true);
  assert.equal(canSupport(gem('projectiles'),mage),true);
  assert.equal(canSupport(gem('minion-damage'),skill('vaal-domination')),true,'CreatesSentinelMinion qualifies as a minion source');
  assert.equal(isGemAcquireable('vaal-domination'),false);
});
test('召唤主技能保留资源按 PoB 等级表和已连接辅助倍率计算',()=>{
  const skitterbots=linked('minion-damage',20,0,'summon-skitterbots');
  assert.deepEqual(minionReservation(skitterbots),{manaPercent:49,lifePercent:0,aura:true});
  const agony=createGame('scion',5);agony.skillId='herald-of-agony';
  assert.deepEqual(minionReservation(agony),{manaPercent:25,lifePercent:0,aura:false});
  const strike=createGame('scion',5);strike.skillId='cleave';
  assert.deepEqual(minionReservation(strike),{manaPercent:0,lifePercent:0});
});
test('conversion, added chaos and damage supports use original rows at level 1 and 20',()=>{
  // Level row is gain-as-extra; conversion is a constant 50%.
  assert.equal(supportBonuses(linked('phys-to-light',1)).extraPhysLightning,.10);assert.equal(supportBonuses(linked('phys-to-light',20)).extraPhysLightning,.29);
  assert.equal(supportBonuses(linked('phys-to-light',20)).physicalToLightning,.5);
  assert.equal(supportBonuses(linked('cold-to-fire',1)).extraColdFire,.10);assert.equal(supportBonuses(linked('cold-to-fire',20)).extraColdFire,.29);
  assert.equal(supportBonuses(linked('cold-to-fire',20)).coldToFire,.5);
  assert.equal(supportBonuses(linked('void-manip',1)).more.chaos,1.20);assert.equal(supportBonuses(linked('void-manip',20)).more.chaos,1.34);
  assert.ok(supportBonuses(linked('added-chaos',1)).addedChaos.max>0);assert.equal(gem('added-chaos').unlockLevel,31);
  for(let l=1;l<=20;l++)assert.equal(Math.round(supportBonuses(linked('crit-damage',l)).multi*100),CRIT_DMG_ROWS[l-1],`L${l}`);
  assert.equal(supportBonuses(linked('crit-damage',1)).multi,1.0);assert.equal(supportBonuses(linked('crit-damage',20)).multi,1.38);
  assert.equal(Math.round(supportBonuses(linked('faster-casting',1,0,'fireball')).castSpeed*100),20);assert.equal(Math.round(supportBonuses(linked('faster-casting',20,0,'fireball')).castSpeed*100),39);
});
test('ailment supports use original rows',()=>{
  assert.equal(supportBonuses(linked('burning-damage',1)).igniteMore,1.20);assert.equal(supportBonuses(linked('burning-damage',20)).igniteMore,1.34);
  assert.equal(supportBonuses(linked('deadly-ailments',1)).ailmentMore,1.30);assert.equal(supportBonuses(linked('deadly-ailments',20)).ailmentMore,1.44);
  const ua=supportBonuses(linked('unbound-ailments',1));assert.equal(ua.ailmentMore,1.10);assert.equal(ua.ailmentDuration,1.35);
  const ua20=supportBonuses(linked('unbound-ailments',20));assert.equal(ua20.ailmentMore,1.19);assert.equal(ua20.ailmentDuration,1.54);
  const VT=[10,10,11,11,12,12,13,13,14,14,15,15,16,16,17,17,18,18,19,19];
  for(let l=1;l<=20;l++){const vt=supportBonuses(linked('vile-toxins',l));assert.equal(vt.poisonMore,1+VT[l-1]/100,`L${l}`);}
  assert.equal(supportBonuses(linked('vile-toxins',1)).poisonHitStackLimit,5);assert.equal(supportBonuses(linked('vile-toxins',20)).poisonHitStackLimit,8);
  assert.equal(supportBonuses(linked('hypothermia',1)).chilledMore,1.20);assert.equal(supportBonuses(linked('hypothermia',20)).chilledMore,1.29);
  assert.equal(supportBonuses(linked('combustion',1)).igniteChance,.25);
});
test('duration supports use original rows',()=>{
  // Soulrend's decay is a duration effect; Cleave has none.
  const dur=(id,l,skillId)=>+supportBonuses(linked(id,l,0,skillId)).duration.toFixed(2);
  assert.equal(dur('more-duration',1,'soul-drain'),1.45);assert.equal(dur('more-duration',20,'soul-drain'),1.64); // 3.19 Increased Duration
  assert.equal(getStats(arena('more-duration',{level:1,skillId:'cleave'})).nativeDotDuration,0,'a support does not create a duration effect on a skill without one');
  assert.equal(dur('less-duration',1,'soul-drain'),.6);assert.equal(+supportBonuses(linked('less-duration',1,0,'soul-drain')).damage.toFixed(2),1.10);
  assert.equal(dur('less-duration',20,'soul-drain'),.51);
});
test('restrictions follow the original skill types',()=>{
  assert.equal(canSupport(gem('void-manip'),skill('fireball')),true);assert.equal(canSupport(gem('faster-casting'),skill('cyclone')),false,'channelling excluded');
  assert.equal(canSupport(gem('hypothermia'),skill('cleave')),true);assert.equal(canSupport(gem('burning-damage'),skill('fireball')),true);
  assert.equal(canSupport(gem('crit-damage'),skill('summon')),true,'Skeletons have the Attack minion skill type');
  assert.equal(canSupport(gem('crit-damage'),skill('void')),false,'Scorching Ray has neither Damage nor Attack');
});

// ---- real combat, not just the bonus table -------------------------------------
function arena(id,{skillId='cleave',level=20,quality=0,extra=[]}={}){
  const s=createGame('scion',77);s.level=100;equipGemAttributes(s);
  const weaponType=SKILLS.find(k=>k.id===skillId).weapons[0];
  const weapon=generateItem(s,1,'normal','weapon',weaponType);
  weapon.sockets=socketLayoutWithMainLink(['白','白']);
  s.inventory.push(weapon);assert.ok(perform(s,'equip',{id:weapon.id}).ok);
  const selected=perform(s,'skill',{skillId});assert.ok(selected.ok,selected.message);
  const linked=[id,...extra].filter(x=>x!=='__none__');linkSupports(s,linked);s.running=true;s.autoFlask=false;
  for(const g of linked)setGemInstanceProgress(s,g,{level:g===id?level:20,xp:0});
  if(id!=='__none__')setGemInstanceProgress(s,id,{quality});
  const base=basesFor('weapon',weaponType)
    .sort((a,b)=>Object.values(a.requirements||{}).reduce((sum,value)=>sum+value,0)-Object.values(b.requirements||{}).reduce((sum,value)=>sum+value,0))[0];
  applyBase(weapon,base,()=>0);
  s.playerHp=getStats(s).maxHp;
  s.enemy={name:'靶',hp:1e9,maxHp:1e9,damage:0,interval:1e6,isBoss:false,actions:0,ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0};
  return s;
}
const strike=s=>{const main=Object.values(s.gemInstances).find(gem=>gem.definitionId===s.skillId);gemRuntimeFor(s,main.id).actionTimer=getStats(s).interval;s.mana=getStats(s).manaCap;advanceGame(s,.25);return s.lastHit.amount;};
// Two identical arenas with the same seed: the only difference is the support(s).
const pair=(id,opts)=>{const a=arena(id,opts),b=arena('__none__',opts);a.seed=b.seed=101;return [a,b];};
test('Ruthless really lands on every third swing',()=>{
  const [a,b]=pair('force',{skillId:'heavy'});
  for(let i=0;i<6;i++){const r=strike(a)/strike(b);if((i+1)%3===0)assert.ok(r>1.7&&r<2.2,`swing ${i+1}: ${r}`);else assert.ok(Math.abs(r-1)<.05,`swing ${i+1}: ${r}`);}
});
test('Life Gain on Hit restores life per landed hit',()=>{
  const s=arena('guard',{level:20});s.playerHp=100;const before=s.playerHp;strike(s);
  assert.ok(s.playerHp>before+20,`hp ${before} -> ${s.playerHp}`);
});
test('Damage on Full Life only applies at full life',()=>{
  const [full,hurt]=pair('leech',{level:20});full.playerHp=getStats(full).maxHp;hurt.playerHp=getStats(hurt).maxHp*.5;
  const f=strike(full),h=strike(hurt);assert.ok(f>h*1.25&&f<h*1.45,`full ${f} vs hurt ${h}`);
});
test('Faster Attacks shortens the real swing interval; Faster Casting the real cast interval',()=>{
  // Increased speed joins the pool: interval ratio is
  // (1+pool+.44)/(1+pool), not a separate x1.44 multiplier.
  const fast=arena('haste',{level:20}),plain=arena('__none__');
  const pool=getStats(plain).attackSpeed;
  assert.ok(Math.abs(getStats(fast).attackSpeed-pool-.44)<1e-9);
  assert.ok(Math.abs(getStats(plain).interval/getStats(fast).interval-(1+pool+.44)/(1+pool))<1e-9);
  const spell=id=>{const s=arena(id,{skillId:'fireball'});return getStats(s);};
  const castPool=spell('__none__').castSpeed;
  assert.ok(Math.abs(spell('faster-casting').castSpeed-castPool-.39)<1e-9);
  assert.ok(Math.abs(spell('__none__').interval/spell('faster-casting').interval-(1+castPool+.39)/(1+castPool))<1e-9);
  assert.equal(spell('haste').interval,spell('__none__').interval,'attack-only support does not speed up spells');
});
test('Increased Critical Strikes / Critical Damage change the real crit chance and multiplier',()=>{
  const base=arena('__none__');const crit=arena('precision'),multi=arena('crit-damage');
  // +2% base crit joins the base, then +117% increased multiplies it.
  assert.ok(Math.abs(getStats(crit).critChance-(getStats(base).critChance+.02)*(1+1.17))<1e-9);
  assert.ok(Math.abs(getStats(multi).critMulti-getStats(base).critMulti-1.38)<1e-9);
});
test('Combustion ignites; Burning Damage raises a real ignite rate',()=>{
  const hits=extra=>{
    const s=arena('__none__',{skillId:'cleave',extra});for(const g of extra)setGemInstanceProgress(s,g,{level:20,xp:0});
    const ring=generateItem(s,100,'normal','ring1');
    ring.rarity='magic';
    ring.prefixes.push(makePobMod(ring,'AddedFireDamage7',()=>.99999));
    s.equipment.ring1=ring;
    assert.ok(getStats(s).damageParts.fire>0);
    s.seed=9;
    let ignited=false;for(let i=0;i<60;i++){s.enemy.ailments=[];strike(s);if(!s.lastHit.crit)ignited ||= s.enemy.ailments.some(a=>a.kind==='ignite');}
    return ignited;
  };
  assert.equal(hits([]),false);assert.equal(hits(['combustion']),true,'combustion ignites');
  const rate=extra=>{
    const s=arena('__none__',{skillId:'fireball',extra});
    s.seed=5;
    strike(s);
    const ignite=s.enemy.ailments.find(a=>a.kind==='ignite');
    assert.ok(ignite?.rate>0,'the Fireball hit applies an ignite');
    return ignite.rate;
  };
  const plain=rate([]),boosted=rate(['burning-damage']);
  assert.ok(Math.abs(boosted/plain-1.34)<.001,`${plain} -> ${boosted}`);
});
test('Hypothermia hits chilled enemies harder',()=>{
  const [s,b]=pair('hypothermia',{skillId:'cleave'});const normal=strike(s),plain=strike(b);
  assert.ok(Math.abs(normal/plain-1)<.05,'no chill: same damage');
  s.enemy.chillTime=2;s.enemy.chill=.15;b.enemy.chillTime=2;b.enemy.chill=.15;
  const chilled=strike(s),plainChilled=strike(b);
  assert.ok(chilled/plainChilled>1.24&&chilled/plainChilled<1.34,`chilled ratio ${chilled/plainChilled}`);
});
test('Unbound Ailments lengthens a real ailment duration',()=>{
  const dur=extra=>{const s=arena('__none__',{skillId:'fireball',extra});for(const g of extra)setGemInstanceProgress(s,g,{level:20,xp:0});s.seed=3;strike(s);return s.enemy.ailments.find(a=>a.kind==='ignite')?.remaining;};
  assert.ok(Math.abs(dur(['unbound-ailments'])/dur([])-1.54)<.001);
});
test('Vile Toxins scales poisoned hits without capping poison; duration supports change real durations',()=>{
  // Use a fixed dagger so integer hit rounding stays within the multiplier tolerance.
  const dagger=basesFor('weapon','dagger').find(b=>b.english==='Gutting Knife');
  const poisonedHit=(stacks,extra=[])=>{
    const s=arena('__none__',{skillId:'viper',extra:['poison-support',...extra]});
    applyBase(s.equipment.weapon,dagger);
    s.seed=6;s.enemy.ailments=Array.from({length:stacks},()=>({kind:'poison',rate:1,remaining:2}));
    strike(s);return {hit:s.lastHit.amount,poisons:s.enemy.ailments.filter(a=>a.kind==='poison').length};
  };
  const unpoisoned=poisonedHit(0),one=poisonedHit(1,['vile-toxins']),eight=poisonedHit(8,['vile-toxins']),twelve=poisonedHit(12,['vile-toxins']);
  assert.ok(Math.abs(one.hit/unpoisoned.hit-1.05)<.002);
  // Integer hit rounding alone moves this ratio by ~.002 (650 vs 651).
  assert.ok(Math.abs(eight.hit/unpoisoned.hit-1.4)<.005);
  assert.ok(Math.abs(twelve.hit/unpoisoned.hit-1.4)<.005,'only Vile Toxins hit More is capped at eight stacks');
  assert.equal(twelve.poisons,13,'poison instances themselves remain uncapped');
  const dur=extra=>{const s=arena('__none__',{skillId:'soul-drain',extra});for(const g of extra)setGemInstanceProgress(s,g,{level:20,xp:0});return getStats(s).nativeDotDuration;};
  assert.ok(Math.abs(dur(['more-duration'])/dur([])-1.64)<.001);
  assert.ok(Math.abs(dur(['less-duration'])/dur([])-.51)<.001);
});
test('Cold to Fire converts a cold skill into fire; Added Chaos adds chaos to the real hit',()=>{
  const parts=extra=>{const s=arena('__none__',{skillId:'frost',extra});for(const g of extra)setGemInstanceProgress(s,g,{level:20,xp:0});return getStats(s).damageParts;};
  const plain=parts([]),conv=parts(['cold-to-fire']),chaos=parts(['added-chaos']);
  assert.ok(plain.cold>0&&conv.fire>0&&conv.cold<plain.cold*.6,'half the cold converts to fire, plus extra fire on top');
  assert.equal(chaos.chaos>0,true,'added chaos lands on the hit');
});
test('Physical to Lightning converts half and gains extra lightning on top',()=>{
  const [c,b]=pair('phys-to-light',{skillId:'heavy'});const plain=getStats(b).damageParts,conv=getStats(c).damageParts;
  assert.ok(conv.lightning>0);assert.ok(conv.physical<plain.physical*.6,'50% of physical converts away');
  // Gain-as-extra rides extraPhysLightning (asserted in the bonus rows
  // above); the legacy conversion path reads the 50% conversion here.
});
test('Void Manipulation removes elemental output and boosts chaos',()=>{
  const s=arena('void-manip',{skillId:'fireball',extra:['added-chaos']});
  const p=arena('__none__',{skillId:'fireball',extra:['added-chaos']});
  const w=getStats(s).damageParts,plain=getStats(p).damageParts;
  assert.ok(plain.fire>0&&plain.chaos>0,'the baseline hit deals both fire and chaos damage');
  assert.equal(w.fire+w.cold+w.lightning,0);
  assert.ok(Math.abs(w.chaos/plain.chaos-1.34)<.001,`chaos damage: ${plain.chaos} -> ${w.chaos}`);
});
test('Deadly Ailments raises a real ailment rate',()=>{
  const rate=extra=>{const s=arena('__none__',{skillId:'fireball',extra});for(const g of extra)setGemInstanceProgress(s,g,{level:20,xp:0});s.seed=5;strike(s);return s.enemy.ailments.find(a=>a.kind==='ignite')?.rate;};
  const plain=rate([]),boosted=rate(['deadly-ailments']);assert.ok(plain>0&&boosted>0);assert.ok(Math.abs(boosted/plain-1.44)<.001,`${plain} -> ${boosted}`);
});

// ---- main skills: the original mechanics ----------------------------------------
test('Viper Strike converts 60% physical to chaos and keeps 40% physical',()=>{
  const state=arena('__none__',{skillId:'viper'}),plain=getStats(state).damageParts;
  assert.equal(GEM_LEVEL_DATA.viper.constantStats['skill_physical_damage_%_to_convert_to_chaos'],60);
  // The gem also adds flat chaos. Compare only the increase from physical
  // damage, so the result does not depend on a particular dagger's base roll.
  state.equipment.ring1.prefixes.push(makePobMod(state.equipment.ring1,'AddedPhysicalDamage1',()=>.99999));
  const added=getStats(state).damageParts;
  const physical=added.physical-plain.physical,chaos=added.chaos-plain.chaos;
  assert.ok(physical>0&&chaos>0);
  assert.ok(Math.abs(chaos/physical-1.5)<.02,JSON.stringify({plain,added}));
  assert.ok(plain.chaos>plain.physical*1.5,'source-level flat chaos is added after physical conversion');
});
test('Viper Strike poisons on a 60% roll, not always',()=>{
  const rolls=()=>{const s=arena('__none__',{skillId:'viper'});s.seed=21;let on=0;for(let i=0;i<40;i++){s.enemy.ailments=[];strike(s);if(s.enemy.ailments.some(a=>a.kind==='poison'))on++;}return on;};
  const n=rolls();assert.ok(n>14&&n<34,`poisoned ${n}/40 swings (expect ~24)`);
});
test('Caustic Arrow converts 60% to chaos and leaves caustic ground',()=>{
  const s=arena('__none__',{skillId:'poison'});strike(s);const p=getStats(s).damageParts;
  assert.ok(p.chaos>0&&p.physical>0);assert.ok(s.enemy.ailments.some(a=>a.kind==='caustic'),'caustic ground on the target');
});
test('Heavy Strike has a 20% chance to deal double damage; Double Strike strikes twice',()=>{
  // Heavy Strike: one swing, sometimes double. Double Strike: two hits per swing.
  const s=arena('__none__',{skillId:'heavy'});s.seed=5;const amounts=[];for(let i=0;i<40;i++)amounts.push(strike(s));
  assert.equal(getStats(s).hitDoubleChance,.2,'Heavy Strike keeps its 20% double-damage chance');
  const sorted=[...amounts].sort((a,b)=>a-b),lo=sorted[sorted.length>>2],hi=sorted[(sorted.length*3)>>2];
  assert.ok(hi>lo*1.4&&sorted.at(-1)>lo*2,`double damage appears (q1 ${lo}, q3 ${hi}, max ${sorted.at(-1)})`);
  const d=arena('__none__',{skillId:'double'});const before=d.enemy.hp;strike(d);const lost=before-d.enemy.hp;
  assert.ok(lost>d.lastHit.amount*1.6,`two hits landed: lost ${lost}, last hit ${d.lastHit.amount}`);
});
test('Ice Shot converts 60% physical to cold; Smite adds lightning on top of physical',()=>{
  const ice=getStats(arena('__none__',{skillId:'ice-shot'})).damageParts;assert.ok(Math.abs(ice.cold/(ice.cold+ice.physical)-.656)<.01,'60% conversion plus flat added cold');
  const sm=getStats(arena('__none__',{skillId:'smite'})).damageParts;assert.ok(sm.physical>0&&sm.lightning>0,'smite keeps physical and adds lightning');
});
test('Fireball has a 25% native chance to ignite on a non-critical hit',()=>{
  const s=arena('__none__',{skillId:'fireball'});
  s.seed=21;
  let criticalHits=0,nonCriticalIgnites=0,nonCriticalHits=0;
  for(let i=0;i<80;i++){
    s.enemy.ailments=[];
    strike(s);
    const ignited=s.enemy.ailments.some(a=>a.kind==='ignite');
    if(s.lastHit.crit){
      criticalHits++;
      assert.ok(ignited,'a fire critical strike guarantees ignite');
    }else{
      nonCriticalHits++;
      if(ignited)nonCriticalIgnites++;
    }
  }
  assert.ok(criticalHits>0,'the deterministic sequence includes critical strikes');
  assert.ok(nonCriticalHits>=60,'the deterministic sequence includes at least 60 non-critical hits');
  const rate=nonCriticalIgnites/nonCriticalHits;
  assert.ok(rate>=.10&&rate<=.40,
    `non-critical Fireball has 25% native ignite chance: ${nonCriticalIgnites}/${nonCriticalHits} ignited`);
});
test('Scorching Ray inflicts native fire damage over time without a hit or ignite',()=>{
  const s=arena('__none__',{skillId:'void'});
  const main=Object.values(s.gemInstances).find(gem=>gem.definitionId==='void');
  const runtime=gemRuntimeFor(s,main.id);
  const stats=getStats(s);
  runtime.actionTimer=0;
  assert.ok(stats.interval>.125&&stats.interval<=.25,'fixture casts one channel step per quarter-second');
  s.mana=stats.manaCap;
  advanceGame(s,.25);
  assert.equal(runtime.castCount,1,'Scorching Ray casts');
  assert.equal(s.lastHit,undefined);
  assert.equal(s.enemy.ailments.some(a=>a.kind==='ignite'),false);
  assert.ok(s.enemy.ailments.some(a=>a.kind==='native-dot'&&a.damageType==='fire'&&a.rate>0),
    'the cast applies native fire damage over time');
});
test('Scorching Ray grows to eight stages, preserves Exposure across saves and expires without recasting',()=>{
  const s=arena('__none__',{skillId:'void'});
  s.enemy=null;
  advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});
  s.enemy.ailments=[];
  setGemInstanceProgress(s,'void',{quality:20});
  const main=Object.values(s.gemInstances).find(gem=>gem.definitionId==='void');
  // The respawn tick already cast stage 1; reset the channel state so the
  // loop below observes stages 1-8 from a fresh channel.
  delete s.pobActiveSkillState[main.id];
  const runtime=gemRuntimeFor(s,main.id);
  const stats=getStats(s);
  const exposureEffect=state=>state.enemy.ailments.find(a=>a.sourceActionId==='void');
  const baseResistance=enemyDefense(s,s.enemy,stats).resistance.fire;

  for(let stage=1;stage<=8;stage++){
    runtime.actionTimer=0;
    s.mana=stats.manaCap;
    advanceGame(s,.25);
    const effect=exposureEffect(s);
    assert.equal(effect.stage,stage);
    assert.ok(Math.abs(effect.rate-stats.nativeDotRate*(1+(stage-1)*.6))<1e-9); // 3.19: -40% final per additional stack
    assert.equal(effect.fireExposure,stage===8?.25:undefined); // 3.19 base_fire_damage_resistance_% -25
    assert.equal(enemyDefense(s,s.enemy,stats).resistance.fire,baseResistance-(stage===8?.25:0));
  }

  const restored=deserializeGame(serializeGame(s));
  assert.deepEqual(exposureEffect(restored),exposureEffect(s));
  const online=structuredClone(restored),offline=structuredClone(restored);
  advanceGame(online,3);
  claimOffline(offline,3);
  for(const field of ['enemy','mana','playerHp','gemRuntime','gemInstances','kills','xp','seed']){
    assert.deepEqual(offline[field],online[field],field);
  }

  const resocketed=perform(restored,'gem-unsocket',{slot:'weapon',index:0});
  assert.ok(resocketed.ok,resocketed.message);
  advanceGame(restored,1.5);
  assert.equal(exposureEffect(restored),undefined);
  assert.equal(enemyDefense(restored,restored.enemy,stats).resistance.fire,baseResistance);
});
test('custom per-skill bonuses are gone: skill definitions grant no flat stats',()=>{
  // skill-data.mjs zeroes every skill's bonuses (custom bonuses removed in
  // favour of source definitions), so cleave grants no armour and fireball
  // no crit multiplier over their peers.
  const armor=id=>getStats(arena('__none__',{skillId:id})).armor,critMulti=id=>getStats(arena('__none__',{skillId:id})).critMulti;
  assert.equal(armor('cleave')-armor('heavy'),0,'cleave: no custom +20 armour');
  assert.ok(Math.abs(critMulti('fireball')-critMulti('frost'))<1e-9,'fireball: no custom +15% crit multi');
});
test('Life gained on hit follows gem level and quality',()=>{
  assert.equal(supportBonuses(linked('guard',20)).lifeOnHit,44);assert.equal(supportBonuses(linked('guard',20,20)).lifeOnHit,54);
});
