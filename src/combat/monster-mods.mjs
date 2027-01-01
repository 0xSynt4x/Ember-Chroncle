// Magic / rare monster modifiers (PoE monster affixes).
//
// Rarity: non-boss encounters roll rare ~12% / magic ~30% / normal ~58%
// (user decision 2026-12-27, simulating PoE pack counts: a 40-encounter
// map has ~5 rare packs, ~12 magic packs, 1 boss). Bosses stay unique. Magic monsters carry 1-2 modifiers,
// rare monsters 3-4 (user rule 2026-12-26; PoE magic = 1 mod pre-3.18 /
// Archnemesis-era magic can roll up to 2, rare 3-4).
//
// The approved 14-mod core is audited against the pinned PoE 3.19
// game export in monster-mods-319.mjs. This is not the whole Archnemesis
// pool. Scripted/space mechanics not yet modelled are exposed by
// monsterModifierDetails rather than claimed as implemented.
// Inherent rarity scaling and rewards follow PoE monster rarity: magic and
// rare monsters have more life/damage, grant more experience and have
// greatly increased item quantity/rarity versus normal monsters.
import {LOOT_TUNING} from '../core/loot-tuning.mjs';
import {RARITY_LAYERS,rarityLevelLifePct} from '../data/monster-data.mjs';
import {MONSTER_MOD_319_DATA,MONSTER_MOD_319_SOURCE} from '../data/monster-mods-319.mjs';

const sourceStat=(id,stat,variant=0)=>MONSTER_MOD_319_DATA[id][variant].stats.find(line=>line.id===stat)?.min||0;

// Quantity/rarity inherent bonuses live only in LOOT_TUNING.inherent
// (single source; do not duplicate a second track here).
export const MONSTER_RARITY = {
  normal: {id:'normal', name:'普通', color:'#c8c8c8', life:1, damage:1, xp:1,  flaskCharges:1},
  magic: {id:'magic', name:'魔法', color:'#8888ff', life:2.48, damage:1.04, xp:3.5,  flaskCharges:3.5},
  rare: {id:'rare', name:'稀有', color:'#ffd21f', life:4.9, damage:1.005, xp:8.5,  flaskCharges:6},
  unique: {id:'unique', name:'传奇', color:'#ff5c1f', life:7.98, damage:1.139, xp:5.5,  flaskCharges:4},
};

export const MONSTER_MODS = [
  // 3.19 Archnemesis modifiers (core values; reward conversion and
  // minion-aura parts not modelled in the pack abstraction).
  {id:'steel-infused', name:'钢铁灌注', desc:'压倒 10% 物理减伤，物理减伤 +30%，物理伤害提高 40%，眩晕门槛提高 250%', physicalReduction:.3, physicalDamagePct:.4, overwhelm:.1, stunThresholdPct:2.5},
  {id:'flameweaver', name:'火焰编织者', desc:'25% 物理转火焰，50% 物理附加火焰，抗火 +50%', convert:{fire:.25}, extraAs:{fire:.5}, elementDamagePct:{fire:.5}, resist:{fire:.5}},
  {id:'frostweaver', name:'冰霜编织者', desc:'25% 物理转冰霜，50% 物理附加冰霜，抗冰 +50%', convert:{cold:.25}, extraAs:{cold:.5}, elementDamagePct:{cold:.5}, resist:{cold:.5}},
  {id:'stormweaver', name:'风暴编织者', desc:'25% 物理转闪电，50% 物理附加闪电，抗电 +50%', convert:{lightning:.25}, extraAs:{lightning:.5}, elementDamagePct:{lightning:.5}, resist:{lightning:.5}},
  {id:'chaosweaver', name:'混沌编织者', desc:'25% 物理转混沌，15% 非混沌附加混沌，混沌抗 +40%', convert:{chaos:.25}, nonChaosAsChaos:.15, resist:{chaos:.4}},
  {id:'gargantuan', name:'庞然大物', desc:'生命提高 40%，伤害提高 20%', lifePct:.4, damagePct:.2},
  {id:'hasted', name:'迅捷', desc:'攻速提高 30%，闪避值提高 100%', speedPct:.3, evasionPct:1},
  {id:'juggernaut', name:'主宰', desc:'无法被眩晕，行动速度无法降至基础以下，近期被击中时每秒获得 2 个耐力球', stunImmune:true, slowImmune:true, endurancePerSecond:2},
  {id:'vampiric', name:'吸血', desc:'伤害的 100% 偷取生命，偷取时伤害提高 25%，偷取每秒总恢复量提高 200%，满血时偷取不中止，无法被偷取生命与能盾', leech:1, damageWhileLeeching:.25, leechRecoveryPct:2, cannotBeLifeLeeched:true, cannotBeEsLeeched:true},
  {id:'berserker', name:'狂战士', desc:'随失血提高伤害与攻施速度、降低承伤，免疫终结', berserk:true},
  {id:'assassin', name:'刺客', desc:'所有命中都是暴击，击中致盲，致盲效果提高 100%，受到的暴击额外伤害降低 50%', alwaysCrit:true, blindOnHit:true, blindEffectPct:1, critDamageTakenReduced:.5},
  {id:'deadeye', name:'锐眼', desc:'命中值提高 100%，暴击率提高 100%，伤害提高 20%（魔法怪物 30%）', critIncrease:1, accuracyPct:1, damagePct:.2, magicDamagePct:.3},
  {id:'rejuvenating', name:'回春', desc:'生命提高 20%，快速回复生命', lifePct:.2, regenPct:.02},
  {id:'empowered-elements', name:'元素强化', desc:'每 4 秒依次轮换火焰、冰霜、闪电、物理、混沌亲和', empoweredElements:true},
];

const modById = new Map(MONSTER_MODS.map(mod => [mod.id, mod]));
// Keep the small runtime core tied to the pinned game export. Scripted
// skills/buffs are separately reported rather than invented from these stats.
const checkedFields={
  'steel-infused':{physicalReduction:['base_additional_physical_damage_reduction_%',100],physicalDamagePct:['physical_damage_+%',100],overwhelm:['enemy_phys_reduction_%_penalty_vs_hit',100],stunThresholdPct:['stun_threshold_+%',100]},
  deadeye:{accuracyPct:['accuracy_rating_+%',100],critIncrease:['critical_strike_chance_+%',100],damagePct:['damage_+%',100]},
  vampiric:{leech:['life_leech_from_any_damage_permyriad',10000],damageWhileLeeching:['damage_+%_while_life_leeching',100],leechRecoveryPct:['life_leech_speed_+%',100]},
  assassin:{critDamageTakenReduced:['base_self_critical_strike_multiplier_-%',100],blindEffectPct:['blind_effect_+%',100]},
  chaosweaver:{witherDurationPct:['self_wither_duration_+%',100]},
};
for(const [id,fields] of Object.entries(checkedFields))for(const [field,[stat,divisor]] of Object.entries(fields))
  modById.get(id)[field]=sourceStat(id,stat)/divisor;
modById.get('deadeye').magicDamagePct=sourceStat('deadeye','damage_+%',1)/100;
const effectsCache=new WeakMap();

// 3.19 hex rarity penalty: 33% less curse effect against Rare
// enemies, 66% less against Unique enemies (bosses/pinnacle included).
// Marks are unaffected. Shared by curse gems, item curses and flask
// curse auras so every channel applies the same two tiers.
export function hexRarityFactor(enemy) {
  if (!enemy) return 1;
  if (enemy.isBoss || enemy.isPinnacle || enemy.rarity === 'unique') return 0.34;
  if (enemy.rarity === 'rare') return 0.67;
  return 1;
}
export const isRareOrUnique = enemy =>
  Boolean(enemy && (enemy.isBoss || enemy.isPinnacle
    || enemy.rarity === 'rare' || enemy.rarity === 'unique'));
export const monsterMod = id => modById.get(id);

// The hover card reads the same pinned stats as the audit. Missing
// mechanics are shown explicitly; their original values are not
// silently replaced by the runtime core's legacy approximations.
const sourceLineText={
  'enemy_phys_reduction_%_penalty_vs_hit':v=>`击中压倒 ${v}% 物理伤害减免`,
  'physical_damage_+%':v=>`物理伤害提高 ${v}%`,
  'base_additional_physical_damage_reduction_%':v=>`额外物理伤害减免 +${v}%`,
  'stun_threshold_+%':v=>`眩晕门槛提高 ${v}%`,
  'blood_and_armour_type_override_robot':()=>null,
  'base_inflict_fire_exposure_on_hit_%_chance':v=>`${v}% 几率击中施加火焰曝露`,
  'base_inflict_cold_exposure_on_hit_%_chance':v=>`${v}% 几率击中施加冰霜曝露`,
  'base_inflict_lightning_exposure_on_hit_%_chance':v=>`${v}% 几率击中施加闪电曝露`,
  'base_physical_damage_%_to_convert_to_fire':v=>`${v}% 物理伤害转化为火焰伤害`,
  'base_physical_damage_%_to_convert_to_cold':v=>`${v}% 物理伤害转化为冰霜伤害`,
  'base_physical_damage_%_to_convert_to_lightning':v=>`${v}% 物理伤害转化为闪电伤害`,
  'base_physical_damage_%_to_convert_to_chaos':v=>`${v}% 物理伤害转化为混沌伤害`,
  'fire_damage_+%':v=>`火焰伤害提高 ${v}%`,
  'cold_damage_+%':v=>`冰霜伤害提高 ${v}%`,
  'lightning_damage_+%':v=>`闪电伤害提高 ${v}%`,
  'physical_damage_%_to_add_as_fire':v=>`获得物理伤害 ${v}% 的额外火焰伤害`,
  'physical_damage_%_to_add_as_cold':v=>`获得物理伤害 ${v}% 的额外冰霜伤害`,
  'physical_damage_%_to_add_as_lightning':v=>`获得物理伤害 ${v}% 的额外闪电伤害`,
  'non_chaos_damage_to_add_as_chaos_damage_%':v=>`获得非混沌伤害 ${v}% 的额外混沌伤害`,
  'base_fire_damage_resistance_%':v=>`火焰抗性 +${v}%`,
  'base_cold_damage_resistance_%':v=>`冰霜抗性 +${v}%`,
  'base_lightning_damage_resistance_%':v=>`闪电抗性 +${v}%`,
  'base_chaos_damage_resistance_%':v=>`混沌抗性 +${v}%`,
  'scorch_ailment_effect_on_self_+%':v=>`受到的灼热效果降低 ${-v}%`,
  'cold_ailment_effect_on_self_+%':v=>`受到的冰冷异常效果降低 ${-v}%`,
  'lightning_ailment_effect_on_self_+%':v=>`受到的闪电异常效果降低 ${-v}%`,
  'self_wither_duration_+%':v=>`受到的枯萎持续时间缩短 ${-v}%`,
  'damage_+%':v=>`伤害提高 ${v}%`,
  'base_actor_scale_+%':v=>`体型增大 ${v}%`,
  'base_skill_area_of_effect_+%':v=>`效果范围扩大 ${v}%`,
  'maximum_life_+%':v=>`最大生命提高 ${v}%`,
  'attack_speed_+%':v=>`攻击速度提高 ${v}%`,
  'base_cast_speed_+%':v=>`施法速度提高 ${v}%`,
  'base_movement_velocity_+%':v=>`移动速度提高 ${v}%`,
  'evasion_rating_+%':v=>`闪避值提高 ${v}%`,
  'add_frenzy_charge_on_skill_hit_%':v=>v?`${v}% 几率技能击中获得狂怒球`:null,
  'base_cannot_be_stunned':()=>`无法被眩晕`,
  'action_speed_cannot_be_reduced_below_base':()=>`行动速度无法降至基础以下`,
  'movement_speed_cannot_be_reduced_below_base':()=>`移动速度无法降至基础以下`,
  'gain_endurance_charge_per_second_if_have_been_hit_recently':v=>`近期被击中时每秒获得 ${v} 个耐力球`,
  'life_leech_from_any_damage_permyriad':v=>`伤害的 ${v/100}% 偷取生命`,
  'life_leech_does_not_stop_at_full_life':()=>`满血时生命偷取不中止`,
  'damage_+%_while_life_leeching':v=>`生命偷取期间伤害提高 ${v}%`,
  'cannot_have_life_leeched_from':()=>`无法被偷取生命`,
  'cannot_have_energy_shield_leeched_from':()=>`无法被偷取能量护盾`,
  'life_leech_speed_+%':v=>`生命偷取每秒总恢复量提高 ${v}%`,
  'always_crit':()=>`所有命中都是暴击`,
  'base_self_critical_strike_multiplier_-%':v=>`受到的暴击额外伤害降低 ${v}%`,
  'global_chance_to_blind_on_hit_%':v=>`${v}% 几率击中致盲`,
  'blind_effect_+%':v=>`致盲效果提高 ${v}%`,
  'accuracy_rating_+%':v=>`命中值提高 ${v}%`,
  'critical_strike_chance_+%':v=>`暴击率提高 ${v}%`,
  'life_regeneration_rate_per_minute_%':v=>`每秒回复 ${v/60}% 最大生命`,
  'base_damage_taken_+%':v=>`受到的伤害降低 ${-v}%`,
  'dropped_items_are_fractured':()=>`掉落物转化为分裂物品`,
};
const missingSourceStats=new Set([
  'base_actor_scale_+%','base_skill_area_of_effect_+%','base_movement_velocity_+%',
  'movement_speed_cannot_be_reduced_below_base',
  'base_inflict_fire_exposure_on_hit_%_chance','base_inflict_cold_exposure_on_hit_%_chance',
  'base_inflict_lightning_exposure_on_hit_%_chance',
  'dropped_items_are_fractured',
]);
const extraMissingLines={
  rejuvenating:['治疗新星与恢复抑制'],
};
const berserkerLineText={
  'damage_+%':v=>`伤害随失血提高，最高 ${v}%`,
  'attack_speed_+%':v=>`攻击速度随失血提高，最高 ${v}%`,
  'base_cast_speed_+%':v=>`施法速度随失血提高，最高 ${v}%`,
  'base_damage_taken_+%':v=>`受到的伤害随失血降低，最高 ${-v}%`,
  'base_actor_scale_+%':v=>`体型随失血增大，最高 ${v}%`,
  'base_movement_velocity_+%':v=>`移动速度随失血提高，最高 ${v}%`,
};
export function monsterModifierDetails(enemy){
  return (enemy?.monsterMods||[]).map(id=>{
    const mod=modById.get(id);if(!mod)return {id,name:'未知词缀',lines:[{text:'该词缀尚未核实',status:'unimplemented'}],source:null};
    const source=MONSTER_MOD_319_DATA[id][enemy.rarity==='magic'&&MONSTER_MOD_319_DATA[id].length>1?1:0];
    const lines=source.stats.flatMap(stat=>{
      const text=(id==='berserker'?berserkerLineText[stat.id]:sourceLineText[stat.id])?.(stat.min);if(!text)return [];
      return [{text,status:missingSourceStats.has(stat.id)?'unimplemented':'active'}];
    });
    if(id==='berserker')lines.push({text:'免疫终结',status:'active'});
    if(id==='empowered-elements')for(const text of [
      '每 4 秒依次轮换火焰、冰霜、闪电、物理、混沌亲和',
      '亲和属性承伤提高 50%，其他属性承伤降低 90%',
      '元素亲和：获得物理伤害 100% 的对应额外元素伤害',
      '物理亲和：物理伤害提高 60%；混沌亲和：物理伤害附加 30% 混沌伤害',
    ])lines.push({text,status:'active'});
    for(const text of extraMissingLines[id]||[])lines.push({text,status:'unimplemented'});
    return {id,name:mod.name,lines,source:{...MONSTER_MOD_319_SOURCE,modId:source.modId}};
  });
}

// Roll rarity + modifiers for a non-boss encounter. `roll` is a () => [0,1)
// seeded random source so online/offline simulations stay identical.
export function rollMonsterRarity(roll, {isBoss=false, quantity=0,level=100,
    magicMore=0, rareIncreased=0, bloodlines=false, nemesis=false} = {}) {
  if (isBoss) return {rarity:'unique', mods:[]};
  const base = LOOT_TUNING.monsterRarityChance;
  // Map mods: magic packs are "more" (multiplicative), rare packs
  // "increased" (additive with the quantity scaling).
  const rareChance = base.rare * (1 + Math.max(0, quantity) + rareIncreased);
  const magicChance = base.magic * (1 + Math.max(0, quantity) * .5) * (1 + magicMore);
  const value = roll();
  const rarity = value < rareChance ? 'rare' : value < rareChance + magicChance ? 'magic' : 'normal';
  if (rarity === 'normal') return {rarity, mods:[]};
  const count = (rarity === 'magic' ? 1 + Math.floor(roll() * 2) : 3 + Math.floor(roll() * 2))
    + (rarity === 'magic' && bloodlines ? 1 : 0)
    + (rarity === 'rare' && nemesis ? 1 : 0);
  const pool = MONSTER_MODS.flatMap(mod=>{
    const variants=MONSTER_MOD_319_DATA[mod.id];
    const source=variants[rarity==='magic'&&variants.length>1?1:0];
    if(source.requiredLevel>level)return [];
    const weight=source.spawnWeights.find(entry=>entry.tag===rarity||entry.tag==='default')?.weight||0;
    return weight>0?[{id:mod.id,weight}]:[];
  });
  const mods = [];
  while (mods.length < count && pool.length) {
    let selected=roll()*pool.reduce((sum,mod)=>sum+mod.weight,0);
    const index=pool.findIndex(mod=>(selected-=mod.weight)<0);
    mods.push(pool.splice(index<0?pool.length-1:index,1)[0].id);
  }
  return {rarity, mods};
}

// Aggregate modifier effects for an enemy carrying monsterMods ids.
export function monsterModEffects(enemy) {
  const signature=(enemy?.rarity||'rare')+'|'+(enemy?.monsterMods||[]).join(',');
  const cached=enemy&&effectsCache.get(enemy);
  if(cached?.signature===signature)return cached.effects;
  const out = {lifeMore:0, lifePct:0, damagePct:0, speedPct:0, regenPct:0, leech:0, critChance:0,
    critIncrease:0, alwaysCrit:false, blindOnHit:false, critDamageTakenReduced:0,
    block:0, reflect:0, curseAura:0, physicalReduction:0, evasionPct:0, impaleChance:0,
    overwhelm:0, armourPct:0, extraRandomElement:0,nonChaosAsChaos:0,physicalDamagePct:0,accuracyPct:0,
    stunThresholdPct:0,blindEffectPct:0,damageWhileLeeching:0,leechRecoveryPct:0,endurancePerSecond:0,witherDurationPct:0,
    convert:{}, extraAs:{}, elementDamagePct:{},
    resist:{fire:0,cold:0,lightning:0,chaos:0}, ailments:[], stunImmune:false,
    slowImmune:false, berserk:false, projectiles:0, hexproof:false,cannotBeLifeLeeched:false,cannotBeEsLeeched:false};
  for (const id of enemy?.monsterMods || []) {
    const mod = modById.get(id);
    if (!mod) continue;
    for (const key of ['lifeMore','lifePct','damagePct','speedPct','regenPct','leech','critChance',
      'critIncrease','critDamageTakenReduced','overwhelm','armourPct','extraRandomElement',
      'nonChaosAsChaos','physicalDamagePct','accuracyPct','stunThresholdPct','blindEffectPct','damageWhileLeeching','leechRecoveryPct','endurancePerSecond','witherDurationPct',
      'block','reflect','curseAura','physicalReduction','evasionPct','projectiles','impaleChance'])
      if (mod[key]) out[key] += mod[key];
    if(enemy?.rarity==='magic'&&mod.magicDamagePct!==undefined)
      out.damagePct+=mod.magicDamagePct-(mod.damagePct||0);
    if (mod.alwaysCrit) out.alwaysCrit = true;
    if (mod.blindOnHit) out.blindOnHit = true;
    for (const field of ['convert','extraAs','elementDamagePct'])
      if (mod[field]) for (const type in mod[field])
        out[field][type] = (out[field][type] || 0) + mod[field][type];
    if (mod.resist) for (const type in mod.resist) out.resist[type] += mod.resist[type];
    if (mod.ailment) out.ailments.push(mod.ailment);
    if (mod.stunImmune) out.stunImmune = true;
    if (mod.slowImmune) out.slowImmune = true;
    if (mod.berserk) out.berserk = true;
    if (mod.hexproof) out.hexproof = true;
    if (mod.cannotBeLifeLeeched) out.cannotBeLifeLeeched = true;
    if (mod.cannotBeEsLeeched) out.cannotBeEsLeeched = true;
  }
  if(enemy&&typeof enemy==='object')effectsCache.set(enemy,{signature,effects:out});
  return out;
}

// Apply rarity + modifiers to freshly spawned enemy stats (mutates stats).
export function applyMonsterRarity(stats, rolled, level=1) {
  const tier = MONSTER_RARITY[rolled.rarity] || MONSTER_RARITY.normal;
  const layer = RARITY_LAYERS[rolled.rarity] || RARITY_LAYERS.normal;
  const effects = monsterModEffects({monsterMods: rolled.mods,rarity:rolled.rarity});
  stats.maxHp = Math.round(stats.maxHp * tier.life *
    (1 + rarityLevelLifePct(rolled.rarity, level) / 100) * (1 + effects.lifeMore) * (1 + effects.lifePct));
  stats.damage *= tier.damage * (1 + effects.damagePct);
  stats.interval /= (1 + layer.speedMore) * (1 + effects.speedPct);
  return effects;
}

export function monsterDisplayName(enemy) {
  const mods = (enemy?.monsterMods || []).map(id => modById.get(id)?.name).filter(Boolean);
  return mods.length ? `${mods.join(' · ')}的${enemy.name}` : enemy?.name;
}
export const monsterRarityColor = enemy =>
  (MONSTER_RARITY[enemy?.rarity] || MONSTER_RARITY.normal).color;
