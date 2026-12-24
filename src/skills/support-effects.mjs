// Human-readable "current effect" for a support gem at its real level/quality.
// Numbers come straight from the engine's bonus table (supportBonuses), so the
// text can never drift from what combat actually does. No stat table lives here.
import {supportBonuses, supportSource, effectiveGemLevel, gemEquipmentStats} from '../core/systems.mjs';
import {canSupport, skillFor, SUPPORTS, SUPPORT_LIMIT} from './skill-data.mjs';
import {curseGemText} from './curses.mjs';
import {runeGemInfo} from './runes.mjs';
import {gemRequirementReason} from './gem-levels.mjs';
import {socketInfo} from '../items/sockets.mjs';

const pct=n=>`${+(n*100).toFixed(1)}%`;
const signed=n=>`${n>0?'+':'−'}${pct(Math.abs(n))}`;
const rel=(a,b)=>signed(a/b-1);
const points=n=>`${n>0?'+':'−'}${+Math.abs(n).toFixed(1)}%`;

export function supportReasonFor(s,gem,skill=skillFor(s),stats){
  if(s.level<gem.unlockLevel)return 'Lv.'+gem.unlockLevel+' 解锁';
  if(!canSupport(gem,skill))return '不支持当前主技能';
  const requirement=gemRequirementReason(s,gem.id,stats);
  if(requirement)return requirement;
  return !s.supports.includes(gem.id)&&s.supports.length>=SUPPORT_LIMIT?'已连接'+SUPPORT_LIMIT+'/'+SUPPORT_LIMIT+'，请先卸下一枚':'';
}

export function supportGrantText(s, grant, stats, layout) {
  const gem = SUPPORTS.find(entry => entry.id === grant.id);
  const label = `${gem.name} Lv.${grant.level}`;
  if (grant.reason) return `${label} · ${grant.reason}`;
  const winner = supportSource(s, grant.id, stats, layout);
  if (winner.grant === grant) return `${label} · 生效`;
  const source = {builtin:'部位内置', manual:'手动宝石', affix:'另一词缀'}[winner.kind];
  return `${label} · 采用${source} Lv.${winner.level}`;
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
  if(gem.mechanic?.type==='curse')return curseGemText(linked,gem.mechanic.id,stats);
  if(gem.mechanic?.type==='rune'){
    const info=runeGemInfo(linked,gem.mechanic.id,stats);
    if(info)return `符阵伤害为 1 级的 ${+(info.multiplier*100).toFixed(2)}%${info.throwSpeed?` · 投掷速度 ${signed(info.throwSpeed)}`:''}`;
  }
  const L={
    force:()=>`每第3次近战攻击伤害 More +${Math.round(w.ruthless*100)}%`,
    haste:()=>`攻击速度 ${signed((w.attackSpeed||1)/(b.attackSpeed||1)-1)}`,
    precision:()=>`暴击率 ${signed(w.crit-b.crit)}${w.multi>b.multi?` · 倍率 ${signed(w.multi-b.multi)}`:''}`,
    guard:()=>`击中回复生命 ${w.lifeOnHit-b.lifeOnHit}`,
    leech:()=>`满血时伤害 More ${signed(w.fullLifeMore-1)}`,
    insight:()=>`主技能经验 ${signed(w.insightXp-1)}`,
    projectiles:()=>`投射物伤害 ${signed(w.projectileMore-1)}`,
    'melee-physical':()=>`近战物理 More ${rel(w.more.physical,b.more.physical)} · 攻速 ${rel(w.speed,b.speed)}`,
    controlled:()=>`法术伤害 More ${rel(w.more.spell,b.more.spell)} · 暴击几率 ×${w.critMore}`,
    brutality:()=>`物理伤害 More ${rel(w.more.physical,b.more.physical)} · 不造成元素与混沌伤害`,
    'elemental-focus':()=>`元素伤害 More ${rel(w.more.elemental,b.more.elemental)} · 无法施加元素异常`,
    'added-fire':()=>`物理伤害的 ${pct(w.physicalToFire)} 额外为火焰`,
    'added-cold':()=>`附加冰霜伤害 ${w.addedCold.min}–${w.addedCold.max}`,
    'added-lightning':()=>`附加闪电伤害 ${w.addedLightning.min}–${w.addedLightning.max}`,
    'added-chaos':()=>`附加混沌伤害 ${w.addedChaos.min-b.addedChaos.min}–${w.addedChaos.max-b.addedChaos.max}`,
    'poison-support':()=>`${pct(w.poisonChance-b.poisonChance)} 几率中毒 · 附加混沌 ${w.addedChaos.min-b.addedChaos.min}–${w.addedChaos.max-b.addedChaos.max}`,
    'bleed-support':()=>`${pct(w.bleedChance)} 几率流血 · 流血伤害 More ${rel(w.bleedMore,b.bleedMore)}`,
    'swift-affliction':()=>`持续伤害 More ${rel(w.dotMore,b.dotMore)} · 持续时间 ${rel(w.duration,b.duration)}`,
    echo:()=>`法术重复 1 次 · 施法速度 More ${rel(w.speed,b.speed)}`,
    multistrike:()=>`近战重复 2 次 · 攻速 More ${rel(w.speed,b.speed)} · 重复伤害 ${w.repeatMultipliers.slice(1).map(v=>signed(v-1)).join(' / ')}`,
    culling:()=>`生命低于 ${pct(w.culling)} 的敌人被击中即死 · 伤害提高 ${signed(w.increased.all-b.increased.all)}`.replace('−0%','0%'),
    fortify:()=>`近战伤害 More ${rel(w.more.melee,b.more.melee)} · 命中赋予护体`,
    'phys-to-light':()=>`物理伤害的 ${pct(w.physicalToLightning)} 转化为闪电`,
    'cold-to-fire':()=>`冰霜伤害的 ${pct(w.coldToFire)} 转化为火焰`,
    'void-manip':()=>`混沌伤害 More ${rel(w.more.chaos,b.more.chaos)} · 不造成元素伤害`,
    'burning-damage':()=>`点燃伤害 More ${rel(w.igniteMore,b.igniteMore)}`,
    'deadly-ailments':()=>`异常伤害 More ${rel(w.ailmentMore,b.ailmentMore)} · 击中伤害 Less ${rel(w.hitMore,b.hitMore)}`,
    'unbound-ailments':()=>`异常伤害 More ${rel(w.ailmentMore,b.ailmentMore)} · 异常持续 ${rel(w.ailmentDuration,b.ailmentDuration)}`,
    'vile-toxins':()=>`中毒伤害 More ${rel(w.poisonMore,b.poisonMore)} · 每层中毒令击中伤害 More ${pct(w.poisonHitMorePerStack)}，最多 ${w.poisonHitStackLimit} 层`,
    'crit-damage':()=>`暴击倍率 ${signed(w.multi-b.multi)}`,
    'faster-casting':()=>`施法速度 ${signed((w.castSpeed||1)/(b.castSpeed||1)-1)}`,
    'minion-damage':()=>`召唤生物伤害 More ${rel(w.minionSupport.damageMore,b.minionSupport.damageMore)} · 最大生命 ${rel(w.minionSupport.lifeMore,b.minionSupport.lifeMore)} · 伤害提高 ${signed(w.minionSupport.damagePct-b.minionSupport.damagePct)}`,
    'minion-life':()=>`召唤生物最大生命 More ${rel(w.minionSupport.lifeMore,b.minionSupport.lifeMore)} · 生命提高 ${signed(w.minionSupport.lifePct-b.minionSupport.lifePct)}`,
    'minion-speed':()=>`移动速度 ${signed(w.minionSupport.movementSpeed-b.minionSupport.movementSpeed)} · 攻击速度 ${signed(w.minionSupport.attackSpeed-b.minionSupport.attackSpeed)} · 施法速度 ${signed(w.minionSupport.castSpeed-b.minionSupport.castSpeed)}`,
    'elemental-army':()=>`元素抗性 ${signed(w.minionSupport.elementalResistance-b.minionSupport.elementalResistance)} · 元素抗性上限 ${signed(w.minionSupport.maximumElementalResistance-b.minionSupport.maximumElementalResistance)} · 元素伤害 More ${rel(w.minionSupport.elementalDamageMore,b.minionSupport.elementalDamageMore)} · 命中曝露几率 ${pct(w.minionSupport.exposureOnHitChance-b.minionSupport.exposureOnHitChance)}`,
    'summon-phantasm':()=>`击杀召唤几率 ${pct(w.minionSupport.phantasm.killChance-b.minionSupport.phantasm.killChance)} · 命中稀有或传奇敌人几率 ${pct(w.minionSupport.phantasm.rareUniqueHitChance-b.minionSupport.phantasm.rareUniqueHitChance)} · 上限 ${w.minionSupport.phantasm.limit} 个，持续 ${(w.minionSupport.phantasm.durationMs/1000).toFixed(1)} 秒 · 每个幻灵物理法术伤害 ${w.minionSupport.phantasm.physicalDamageMinPerActive}–${w.minionSupport.phantasm.physicalDamageMaxPerActive}`,
    'feeding-frenzy':()=>`常驻移动速度 ${signed(w.minionSupport.movementSpeed-b.minionSupport.movementSpeed)} · 召唤生物命中时有 ${pct(w.minionSupport.feedingFrenzy.chanceOnHit-b.minionSupport.feedingFrenzy.chanceOnHit)} 几率触发狂暴，持续 ${(w.minionSupport.feedingFrenzy.durationMs/1000).toFixed(1)} 秒 · 狂暴期间伤害 More ${rel(w.minionSupport.feedingFrenzy.damageMore,b.minionSupport.feedingFrenzy.damageMore)}，移速/攻速/施法速度 ${signed(w.minionSupport.feedingFrenzy.movementSpeed-b.minionSupport.feedingFrenzy.movementSpeed)} / ${signed(w.minionSupport.feedingFrenzy.attackSpeed-b.minionSupport.feedingFrenzy.attackSpeed)} / ${signed(w.minionSupport.feedingFrenzy.castSpeed-b.minionSupport.feedingFrenzy.castSpeed)}`,
    predator:()=>`召唤生物伤害 More ${rel(w.minionSupport.damageMore,b.minionSupport.damageMore)} · 当前目标专注伤害 More ${rel(w.minionSupport.predator.focusedTargetDamageMore,b.minionSupport.predator.focusedTargetDamageMore)} · 伤害提高 ${signed(w.minionSupport.damagePct-b.minionSupport.damagePct)}`,
    'meat-shield':()=>`召唤生物承受伤害 More ${rel(w.minionSupport.meatShield.damageTakenMore,b.minionSupport.meatShield.damageTakenMore)} · 近身伤害 More ${rel(w.minionSupport.meatShield.nearbyDamageMore,b.minionSupport.meatShield.nearbyDamageMore)} · 移速 ${signed(w.minionSupport.movementSpeed-b.minionSupport.movementSpeed)} · 命中嘲讽几率 ${pct(w.minionSupport.meatShield.tauntChance-b.minionSupport.meatShield.tauntChance)}`,
    'infernal-legion':()=>`每秒承受最大生命 ${pct(w.minionSupport.infernalLegion.selfBurnLifePerSecond)} 的火焰持续伤害 · 每秒对附近敌人造成 ${w.minionSupport.infernalLegion.areaFireDamagePerSecond.toFixed(2)} 基础火焰伤害 · 燃烧范围半径 +${w.minionSupport.infernalLegion.burningRadiusBonus} · 召唤生物伤害提高 ${signed(w.minionSupport.damagePct-b.minionSupport.damagePct)}`,
    'fresh-meat':()=>`新召唤生物获得效果，持续召唤持续时间的 ${pct(w.minionSupport.freshMeat.durationPctOfSummonDuration)}（最多 ${(w.minionSupport.freshMeat.maxDurationMs/1000).toFixed(0)} 秒） · 狂怒：伤害 +100%，攻速/施法/移速 +25%，物理减伤 +10% · 暴击几率 ${points(w.minionSupport.freshMeat.criticalStrikeChancePctPoints-b.minionSupport.freshMeat.criticalStrikeChancePctPoints)}，暴击加成 ${points(w.minionSupport.freshMeat.criticalStrikeMultiplierPct-b.minionSupport.freshMeat.criticalStrikeMultiplierPct)}，暴击率提高 ${signed(w.minionSupport.criticalStrikeChancePct-b.minionSupport.criticalStrikeChancePct)}`,
    hypothermia:()=>`对冰缓敌人伤害 More ${rel(w.chilledMore,b.chilledMore)}`,
    combustion:()=>`${pct(w.igniteChance)} 几率点燃 · 火焰伤害 More ${rel(w.more.fire,b.more.fire)} · 此辅助施加的点燃使敌人火焰抗性 ${signed(w.combustionFireResist)}`,
    'more-duration':()=>`技能效果持续 ${rel(w.duration,b.duration)}`,
    'less-duration':()=>`技能效果持续 ${rel(w.duration,b.duration)} · 伤害 More ${rel(w.damage,b.damage)}`,
  }[gem.id];
  return L?L():`Lv.${lv}`;
}
