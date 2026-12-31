// Human-readable "current effect" for a support gem at its real level/quality.
// Numbers come straight from the engine's bonus table (supportBonuses), so the
// text can never drift from what combat actually does. No stat table lives here.
import {supportBonuses, effectiveGemLevel, gemEquipmentStats} from '../core/systems.mjs';
import {canSupport, skillFor, SUPPORT_LIMIT} from './skill-data.mjs';
import {gemRequirementReason} from './gem-levels.mjs';
import {socketInfo} from '../items/sockets.mjs';
import {percentText as pct} from '../core/util.mjs';

const signed=n=>`${n>0?'+':'−'}${pct(Math.abs(n))}`;
const rel=(a,b)=>signed(a/b-1);
const points=n=>`${n>0?'+':'−'}${+Math.abs(n).toFixed(1)}%`;

export function supportReasonFor(s,gem,skill=skillFor(s),stats){
  if(s.level<gem.unlockLevel)return '等级'+gem.unlockLevel+' 解锁';
  if(!canSupport(gem,skill))return '不支持当前主技能';
  const requirement=gemRequirementReason(s,gem.id,stats);
  if(requirement)return requirement;
  return !s.supports.includes(gem.id)&&s.supports.length>=SUPPORT_LIMIT?'已连接'+SUPPORT_LIMIT+'/'+SUPPORT_LIMIT+'，请先卸下一枚':'';
}


// Exclude the winning support itself, including any item grant of the same
// name. Removing a manual gem would shift sockets or leave an affix active.
function diff(s,gem,stats){
  const linked=s.supports.includes(gem.id)?s:{...s,supports:[...s.supports,gem.id]};
  const trialStats={...stats,gemLayout:socketInfo(linked,stats)};
  return {b:supportBonuses(linked,trialStats,gem.id),w:supportBonuses(linked,trialStats),linked,stats:trialStats};
}

// One line per gem. `w` = bonuses including the gem, `b` = without.
export function supportEffectLine(s,gem,stats=gemEquipmentStats(s)){
  const trial=diff(s,gem,stats),{w,b,linked}=trial;
  stats=trial.stats;
  const lv=effectiveGemLevel(linked,gem.id,stats);
  if(gem.id==='divine-sentinel')return `召唤生物范围效果 +${w.minionSupport.divineSentinel.areaOfEffectPct}% · 最大生命提高 ${signed(w.minionSupport.lifePct-b.minionSupport.lifePct)} · 生成哨兵时随机获得六种圣堂光环之一`;
  const L={
    force:()=>`每第${w.ruthlessPeriod}次近战攻击伤害 总增 +${Math.round(w.ruthless*100)}% · 该次流血伤害 总增 +${Math.round(w.ruthlessAilment*100)}% · 晕眩持续 ${w.ruthlessStunMs/1000} 秒 · 攻击伤害提高 ${signed(w.increased.attack-b.increased.attack)}`,
    haste:()=>`攻击速度 ${signed((w.attackSpeed||0)-(b.attackSpeed||0))}`,
    precision:()=>`基础暴击率 ${points((w.baseCritChance-b.baseCritChance)*100)} · 暴击率提高 ${signed(w.crit-b.crit)}${w.multi>b.multi?` · 倍率 ${signed(w.multi-b.multi)}`:''}`,
    guard:()=>`击中回复生命 ${w.lifeOnHit-b.lifeOnHit}`,
    leech:()=>`满血时伤害 总增 ${signed(w.fullLifeMore-1)}`,
    projectiles:()=>`投射物伤害提高 ${signed(w.increased.projectile-b.increased.projectile)} · 投射物速度提高 ${signed((w.projectileSpeedPct||0)-(b.projectileSpeedPct||0))}`,
    'melee-physical':()=>`近战物理 总增 ${rel(w.more.physical,b.more.physical)} · 攻速 ${rel(w.speed,b.speed)}`,
    controlled:()=>`法术伤害 总增 ${rel(w.more.spell,b.more.spell)} · 暴击几率 ×${w.critMore}`,
    brutality:()=>`物理伤害 总增 ${rel(w.more.physical,b.more.physical)} · 不造成元素与混沌伤害`,
    'elemental-focus':()=>`元素伤害 总增 ${rel(w.more.elemental,b.more.elemental)} · 无法施加元素异常`,
    'added-fire':()=>`物理伤害的 ${pct(w.physicalToFire)} 额外为火焰`,
    'added-cold':()=>`附加冰霜伤害 ${w.addedCold.min}–${w.addedCold.max}`,
    'added-lightning':()=>`附加闪电伤害 ${w.addedLightning.min-b.addedLightning.min}–${w.addedLightning.max-b.addedLightning.max} · 闪电伤害提高 ${signed(w.increased.lightning-b.increased.lightning)}`,
    'added-chaos':()=>`附加混沌伤害 ${w.addedChaos.min-b.addedChaos.min}–${w.addedChaos.max-b.addedChaos.max}`,
    'poison-support':()=>`${pct(w.poisonChance-b.poisonChance)} 几率中毒 · 附加混沌 ${w.addedChaos.min-b.addedChaos.min}–${w.addedChaos.max-b.addedChaos.max}`,
    'bleed-support':()=>`${pct(w.bleedChance-b.bleedChance)} 几率流血 · 附加物理伤害 ${w.addedPhysical.min-b.addedPhysical.min}–${w.addedPhysical.max-b.addedPhysical.max} · 流血伤害 总增 ${rel(w.bleedMore,b.bleedMore)} · 流血伤害提高 ${signed(w.increased.bleed-b.increased.bleed)}`,
    'swift-affliction':()=>`持续伤害 总增 ${rel(w.dotMore,b.dotMore)} · 持续时间 ${rel(w.duration,b.duration)}`,
    echo:()=>`法术重复 1 次 · 伤害 总降 ${signed(w.repeatMultipliers[0]-1)} · 施法速度 总增 ${rel(w.speed,b.speed)} · 法术伤害提高 ${signed(w.increased.spell-b.increased.spell)}`,
    multistrike:()=>`近战重复 2 次 · 攻速 总增 ${rel(w.speed,b.speed)} · 重复伤害 ${w.repeatMultipliers.slice(1).map(v=>signed(v-1)).join(' / ')} · 近战物理伤害提高 ${signed(w.meleePhysicalIncreased-b.meleePhysicalIncreased)}`,
    culling:()=>`生命低于 ${pct(w.culling)} 的敌人被击中即死 · 伤害提高 ${signed(w.increased.all-b.increased.all)}`.replace('−0%','0%'),
    fortify:()=>`近战伤害 总增 ${rel(w.more.melee,b.more.melee)} · 命中赋予护体 · 攻击伤害提高 ${signed(w.increased.attack-b.increased.attack)}`,
    'phys-to-light':()=>`物理伤害的 ${pct(w.extraPhysLightning-b.extraPhysLightning)} 额外为闪电 · 物理伤害的 ${pct(w.physicalToLightning-b.physicalToLightning)} 转化为闪电 · 物理伤害提高 ${signed(w.increased.physical-b.increased.physical)} · 闪电伤害提高 ${signed(w.increased.lightning-b.increased.lightning)}`,
    'cold-to-fire':()=>`冰霜伤害的 ${pct(w.extraColdFire-b.extraColdFire)} 额外为火焰 · 冰霜伤害的 ${pct(w.coldToFire-b.coldToFire)} 转化为火焰 · 冰霜伤害提高 ${signed(w.increased.cold-b.increased.cold)} · 火焰伤害提高 ${signed(w.increased.fire-b.increased.fire)}`,
    'void-manip':()=>`混沌伤害 总增 ${rel(w.more.chaos,b.more.chaos)} · 不造成元素伤害`,
    'burning-damage':()=>`点燃伤害 总增 ${rel(w.igniteMore,b.igniteMore)}${w.increased.ignite>b.increased.ignite?` · 燃烧伤害提高 ${signed(w.increased.ignite-b.increased.ignite)}`:''}`,
    'deadly-ailments':()=>`异常伤害 总增 ${rel(w.ailmentMore,b.ailmentMore)} · 击中伤害 总降 ${rel(w.hitMore,b.hitMore)}`,
    'unbound-ailments':()=>`异常伤害 总增 ${rel(w.ailmentMore,b.ailmentMore)} · 异常持续 ${rel(w.ailmentDuration,b.ailmentDuration)}`,
    'vile-toxins':()=>`中毒伤害 总增 ${rel(w.poisonMore,b.poisonMore)} · 中毒伤害提高 ${signed(w.increased.poison-b.increased.poison)} · 每层中毒令击中伤害 总增 ${pct(w.poisonHitMorePerStack)}，最多 ${w.poisonHitStackLimit} 层`,
    'crit-damage':()=>`暴击倍率 ${signed(w.multi-b.multi)}`,
    'faster-casting':()=>`施法速度 ${signed((w.castSpeed||0)-(b.castSpeed||0))}`,
    'minion-damage':()=>`召唤生物伤害 总增 ${rel(w.minionSupport.damageMore,b.minionSupport.damageMore)} · 最大生命 ${rel(w.minionSupport.lifeMore,b.minionSupport.lifeMore)} · 伤害提高 ${signed(w.minionSupport.damagePct-b.minionSupport.damagePct)}`,
    'minion-life':()=>`召唤生物最大生命 总增 ${rel(w.minionSupport.lifeMore,b.minionSupport.lifeMore)} · 生命提高 ${signed(w.minionSupport.lifePct-b.minionSupport.lifePct)}`,
    'minion-speed':()=>`移动速度 ${signed(w.minionSupport.movementSpeed-b.minionSupport.movementSpeed)} · 攻击速度 ${signed(w.minionSupport.attackSpeed-b.minionSupport.attackSpeed)} · 施法速度 ${signed(w.minionSupport.castSpeed-b.minionSupport.castSpeed)}`,
    'elemental-army':()=>`元素抗性 ${signed(w.minionSupport.elementalResistance-b.minionSupport.elementalResistance)} · 元素抗性上限 ${signed(w.minionSupport.maximumElementalResistance-b.minionSupport.maximumElementalResistance)} · 元素伤害 总增 ${rel(w.minionSupport.elementalDamageMore,b.minionSupport.elementalDamageMore)} · 命中曝露几率 ${pct(w.minionSupport.exposureOnHitChance-b.minionSupport.exposureOnHitChance)}`,
    'summon-phantasm':()=>`击杀召唤几率 ${pct(w.minionSupport.phantasm.killChance-b.minionSupport.phantasm.killChance)} · 命中稀有或传奇敌人几率 ${pct(w.minionSupport.phantasm.rareUniqueHitChance-b.minionSupport.phantasm.rareUniqueHitChance)} · 上限 ${w.minionSupport.phantasm.limit} 个，持续 ${(w.minionSupport.phantasm.durationMs/1000).toFixed(1)} 秒 · 每个幻灵物理法术伤害 ${w.minionSupport.phantasm.physicalDamageMinPerActive}–${w.minionSupport.phantasm.physicalDamageMaxPerActive}`,
    'feeding-frenzy':()=>`召唤生物命中时有 ${pct(w.minionSupport.feedingFrenzy.chanceOnHit-b.minionSupport.feedingFrenzy.chanceOnHit)} 几率触发狂暴，持续 ${(w.minionSupport.feedingFrenzy.durationMs/1000).toFixed(1)} 秒 · 狂暴期间伤害 总增 ${rel(w.minionSupport.feedingFrenzy.damageMore,b.minionSupport.feedingFrenzy.damageMore)}，移速/攻速/施法速度 ${signed(w.minionSupport.feedingFrenzy.movementSpeed-b.minionSupport.feedingFrenzy.movementSpeed)} / ${signed(w.minionSupport.feedingFrenzy.attackSpeed-b.minionSupport.feedingFrenzy.attackSpeed)} / ${signed(w.minionSupport.feedingFrenzy.castSpeed-b.minionSupport.feedingFrenzy.castSpeed)}`,
    predator:()=>`召唤生物伤害 总增 ${rel(w.minionSupport.damageMore,b.minionSupport.damageMore)} · 当前目标专注伤害 总增 ${rel(w.minionSupport.predator.focusedTargetDamageMore,b.minionSupport.predator.focusedTargetDamageMore)} · 伤害提高 ${signed(w.minionSupport.damagePct-b.minionSupport.damagePct)}`,
    'meat-shield':()=>`召唤生物承受伤害 总增 ${rel(w.minionSupport.meatShield.damageTakenMore,b.minionSupport.meatShield.damageTakenMore)} · 近身伤害 总增 ${rel(w.minionSupport.meatShield.nearbyDamageMore,b.minionSupport.meatShield.nearbyDamageMore)} · 移速 ${signed(w.minionSupport.movementSpeed-b.minionSupport.movementSpeed)} · 命中嘲讽几率 ${pct(w.minionSupport.meatShield.tauntChance-b.minionSupport.meatShield.tauntChance)}`,
    'infernal-legion':()=>`每秒承受最大生命 ${pct(w.minionSupport.infernalLegion.selfBurnLifePerSecond)} 的火焰持续伤害 · 每秒对附近敌人造成 ${(w.minionSupport.infernalLegion.areaFireDamagePerSecond-b.minionSupport.infernalLegion.areaFireDamagePerSecond).toFixed(2)} 基础火焰伤害 · 燃烧范围半径 +${w.minionSupport.infernalLegion.burningRadiusBonus} · 召唤生物承受的火焰伤害 ${signed(w.minionSupport.infernalLegion.fireDamageTakenPct-b.minionSupport.infernalLegion.fireDamageTakenPct)}`,
    'fresh-meat':()=>`新召唤生物获得效果，持续召唤持续时间的 ${pct(w.minionSupport.freshMeat.durationPctOfSummonDuration)}（最多 ${(w.minionSupport.freshMeat.maxDurationMs/1000).toFixed(0)} 秒） · 狂怒：伤害 +100%，攻速/施法/移速 +25%，物理减伤 +10% · 暴击几率 ${points(w.minionSupport.freshMeat.criticalStrikeChancePctPoints-b.minionSupport.freshMeat.criticalStrikeChancePctPoints)}，暴击加成 ${points(w.minionSupport.freshMeat.criticalStrikeMultiplierPct-b.minionSupport.freshMeat.criticalStrikeMultiplierPct)}，暴击率提高 ${signed(w.minionSupport.criticalStrikeChancePct-b.minionSupport.criticalStrikeChancePct)}`,
    hypothermia:()=>`对冰缓敌人伤害 总增 ${rel(w.chilledMore,b.chilledMore)} · 冰冷持续伤害 总增 ${rel(w.dotTyped?.cold||1,b.dotTyped?.cold||1)}`,
    combustion:()=>`${pct(w.igniteChance)} 几率点燃 · 火焰伤害 总增 ${rel(w.more.fire,b.more.fire)} · 此辅助施加的点燃使敌人火焰抗性 ${signed(w.combustionFireResist)}`,
    'pob-support-onslaught':()=>`击杀时 ${pct(w.onslaughtSupport.killChance)} 几率获得猛攻 ${w.onslaughtSupport.killDuration} 秒 · 命中传奇敌人 ${pct(w.onslaughtSupport.uniqueHitChance)} 几率获得猛攻 ${w.onslaughtSupport.uniqueHitDuration} 秒`,
    'more-duration':()=>`技能效果持续 ${rel(w.duration,b.duration)}`,
    'less-duration':()=>`技能效果持续 ${rel(w.duration,b.duration)} · 伤害 总增 ${rel(w.damage,b.damage)}`,
  }[gem.id];
  return L?L():`等级${lv}`;
}
