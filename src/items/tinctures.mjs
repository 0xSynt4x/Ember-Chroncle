// Tincture system (original PoE mechanics). Bases, implicits, Mana Burn
// rates and cooldowns are from PoB v2.67.2 vendor Data/Bases/tincture.lua;
// affix groups/ranges from Data/ModTincture.lua (tier ranges collapsed to
// the full span, gated by item level at roll time in generateTincture).
// A tincture occupies a flask slot. While active it applies its implicit
// and suffix mods to melee weapon attacks (ranged too with the Raider
// Seasoned Hunter node) and inflicts Mana Burn: stacks accumulate at the
// base rate per second and each stack drains 1% of maximum Mana per
// second (PoB CalcSetup.lua ManaDegenPercentTincture BASE 1 per stack).
// It deactivates when Mana reaches 0 (or at the player's stack
// threshold), then goes on cooldown; Mana Burn stacks clear on
// deactivation. Only one tincture can be active at a time unless a node
// grants an additional one.
export const TINCTURE_BASES = [
  {id:'prismatic', name:'棱彩酊剂', color:'#d48ab0', manaBurn:.7, cooldown:8,
    implicit:[{stat:'elementalDamagePct', min:.70, max:1.00, label:v=>`近战武器元素伤害提高 ${Math.round(v*100)}%`}]},
  {id:'rosethorn', name:'玫瑰刺酊剂', color:'#e0527a', manaBurn:.7, cooldown:8,
    implicit:[{stat:'critChancePct', min:1.00, max:1.50, label:v=>`近战武器暴击率提高 ${Math.round(v*100)}%`}]},
  {id:'ironwood', name:'铁木酊剂', color:'#8a6a4a', manaBurn:.9, cooldown:10,
    implicit:[{stat:'stunThresholdReduction', min:.40, max:.40, label:()=>'近战武器使敌人眩晕门槛降低 40%'},
      {stat:'stunDuration', min:.15, max:.25, label:v=>`近战武器眩晕持续时间提高 ${Math.round(v*100)}%`}]},
  {id:'ashbark', name:'灰皮酊剂', color:'#e87a3a', manaBurn:.6, cooldown:7,
    implicit:[{stat:'igniteChance', min:.25, max:.25, label:()=>'近战武器击中有 25% 几率点燃'},
      {stat:'ignitePct', min:.60, max:.90, label:v=>`近战武器点燃伤害提高 ${Math.round(v*100)}%`}]},
  {id:'borealwood', name:'极地木酊剂', color:'#5fd4e8', manaBurn:.6, cooldown:7,
    implicit:[{stat:'freezeChance', min:.25, max:.25, label:()=>'近战武器击中有 25% 几率冻结'},
      {stat:'chillEffectPct', min:.25, max:.35, label:v=>`近战武器冰缓效果提高 ${Math.round(v*100)}%`}]},
  {id:'fulgurite', name:'雷击石酊剂', color:'#e8c84a', manaBurn:.6, cooldown:7,
    implicit:[{stat:'shockChance', min:.25, max:.25, label:()=>'近战武器击中有 25% 几率感电'},
      {stat:'shockEffectPct', min:.25, max:.35, label:v=>`近战武器感电效果提高 ${Math.round(v*100)}%`}]},
  {id:'poisonberry', name:'毒莓酊剂', color:'#4caf6d', manaBurn:.7, cooldown:6,
    implicit:[{stat:'poisonChance', min:.20, max:.20, label:()=>'近战武器击中有 20% 几率中毒'},
      {stat:'poisonPct', min:.60, max:.90, label:v=>`近战武器中毒伤害提高 ${Math.round(v*100)}%`}]},
  {id:'bloodsap', name:'血汁酊剂', color:'#c03a3a', manaBurn:.7, cooldown:6,
    implicit:[{stat:'bleedChance', min:.20, max:.20, label:()=>'近战武器击中有 20% 几率流血'},
      {stat:'bleedPct', min:.60, max:.90, label:v=>`近战武器流血伤害提高 ${Math.round(v*100)}%`}]},
  {id:'oakbranch', name:'橡枝酊剂', color:'#a8b05a', manaBurn:.5, cooldown:8,
    implicit:[{stat:'rageOnMeleeHit', min:3, max:3, label:()=>'近战武器击中时获得 3 点怒气'}]},
  {id:'sporebloom', name:'孢花酊剂', color:'#f0f0f0', manaBurn:.9, cooldown:8,
    implicit:[{stat:'blindChance', min:.25, max:.25, label:()=>'近战武器击中有 25% 几率致盲敌人'},
      {stat:'blindEffectPct', min:.25, max:.35, label:v=>`近战武器致盲效果提高 ${Math.round(v*100)}%`}]},
];
export const tinctureBase = id => TINCTURE_BASES.find(b => b.id === id);
export const isTincture = item => item?.kind === 'tincture';

// Prefixes modify the tincture itself (effect / Mana Burn rate / cooldown
// recovery); suffixes are weapon mods applied while active. Ranges span
// the ModTincture tiers.
const PREFIXES = [
  {id:'tincture-effect', name:'草药的', stat:'tinctureEffectPct', min:.11, max:.22,
    label:v=>`酊剂效果提高 ${Math.round(v*100)}%`},
  {id:'tincture-sustained', name:'持久的', stat:'tinctureBurnRatePct', min:-.26, max:-.15,
    label:v=>`魔力燃烧速率降低 ${Math.round(-v*100)}%`},
  {id:'tincture-lucid', name:'清醒的', stat:'tinctureCooldownRecoveryPct', min:.13, max:.32,
    label:v=>`酊剂冷却恢复速度提高 ${Math.round(v*100)}%`},
  {id:'tincture-potent', name:'强效的', stat:'tinctureEffectPct', min:.35, max:.35, extra:{stat:'tinctureBurnRatePct', min:.37, max:.51},
    label:()=>'酊剂效果提高 35%，魔力燃烧速率提高'},
  {id:'tincture-thin', name:'稀释的', stat:'tinctureEffectPct', min:-.35, max:-.21, extra:{stat:'tinctureBurnRatePct', min:-.50, max:-.50},
    label:v=>`酊剂效果降低 ${Math.round(-v*100)}%，魔力燃烧速率降低 50%`},
];
const SUFFIXES = [
  {id:'tincture-ailment-duration', name:'野性', stat:'elementalAilmentDurationPct', min:.25, max:.65,
    label:v=>`近战武器元素异常持续时间提高 ${Math.round(v*100)}%`},
  {id:'tincture-dot-multi', name:'辛辣', stat:'dotPct', min:.09, max:.33,
    label:v=>`近战武器持续伤害倍率 +${Math.round(v*100)}%`},
  {id:'tincture-penetration', name:'催化', stat:'elementalPenetration', min:.05, max:.19,
    label:v=>`近战武器伤害穿透 ${Math.round(v*100)}% 元素抗性`},
  {id:'tincture-crit-multi', name:'愤怒', stat:'critMulti', min:.09, max:.33,
    label:v=>`近战武器暴击伤害倍率 +${Math.round(v*100)}%`},
  {id:'tincture-attack-speed', name:'技巧', stat:'attackSpeed', min:.15, max:.29,
    label:v=>`近战武器攻击速度提高 ${Math.round(v*100)}%`},
  {id:'tincture-low-life', name:'处决', stat:'damageVsLowLifePct', min:.40, max:.79,
    label:v=>`近战武器对低血敌人伤害提高 ${Math.round(v*100)}%`},
  {id:'tincture-life-on-kill', name:'成功', stat:'lifeOnKill', min:11, max:30,
    label:v=>`近战武器击杀敌人时回复 ${Math.round(v)} 生命`},
  {id:'tincture-mana-on-kill', name:'吸收', stat:'manaOnKill', min:2, max:11,
    label:v=>`近战武器击杀敌人时回复 ${Math.round(v)} 魔力`},
  {id:'tincture-life-on-hit', name:'复苏', stat:'lifeOnHit', min:2, max:7,
    label:v=>`近战武器击中敌人时回复 ${Math.round(v)} 生命`},
  {id:'tincture-mana-on-hit', name:'笼罩', stat:'manaOnHit', min:1, max:3,
    label:v=>`近战武器击中敌人时回复 ${Math.round(v)} 魔力`},
  {id:'tincture-flask-charges', name:'补给', stat:'flaskChargeGainPct', min:.11, max:.30,
    label:v=>`近战武器击杀获得的药剂充能提高 ${Math.round(v*100)}%`},
  {id:'tincture-ignore-phys', name:'重击', stat:'ignorePhysicalReductionChance', min:.30, max:.60,
    label:v=>`近战武器击中有 ${Math.round(v*100)}% 几率无视敌人物理减伤`},
];
export const TINCTURE_PREFIXES = PREFIXES;
export const TINCTURE_SUFFIXES = SUFFIXES;

function rollFrom(random, pool, excludeIds) {
  const options = pool.filter(d => !excludeIds.includes(d.id));
  const def = options[Math.floor(random() * options.length)];
  const affix = {id:def.id, name:def.name, stat:def.stat,
    value:def.min + random() * (def.max - def.min)};
  if (def.extra) affix.extra = {stat:def.extra.stat,
    value:def.extra.min + random() * (def.extra.max - def.extra.min)};
  return affix;
}
function rollMagicAffixes(random) {
  const affixes = [];
  const firstPrefix = random() < .5;
  affixes.push(rollFrom(random, firstPrefix ? PREFIXES : SUFFIXES, []));
  if (random() < .7) affixes.push(rollFrom(random, firstPrefix ? SUFFIXES : PREFIXES, []));
  return affixes;
}
export function tinctureName(item) {
  if (item.rarity === 'unique' && item.name) return item.name;
  const base = tinctureBase(item.baseId);
  const pre = item.affixes.find(a => PREFIXES.some(d => d.id === a.id));
  const suf = item.affixes.find(a => SUFFIXES.some(d => d.id === a.id));
  return (pre ? pre.name : '') + base.name + (suf ? ' · ' + suf.name : '');
}
export function generateTincture(random, level, id) {
  const base = TINCTURE_BASES[Math.floor(random() * TINCTURE_BASES.length)];
  const rarity = random() < .45 ? 'magic' : 'normal';
  const affixes = rarity === 'magic' ? rollMagicAffixes(random) : [];
  const implicit = base.implicit.map(def => ({
    stat:def.stat, value:def.min + random() * (def.max - def.min)}));
  const item = {id:id || 'tincture-' + Math.floor(random() * 1e9), kind:'tincture',
    baseId:base.id, name:'', level, rarity, quality:0, affixes, implicit};
  item.name = tinctureName(item);
  return item;
}
export function tinctureAffixLabel(affix) {
  const def = [...PREFIXES, ...SUFFIXES].find(d => d.id === affix.id);
  return def ? def.label(affix.value) : affix.stat;
}
export function tinctureImplicitLabels(item) {
  const base = tinctureBase(item.baseId);
  return (item.implicit || []).map((imp, i) => base.implicit[i]?.label(imp.value) ?? imp.stat);
}
// Self-modifying prefix totals (unique tincture self modifiers ride
// along in item.uniqueMods, parsed at roll time in unique-flasks.mjs).
export function tinctureSelfMods(item) {
  const out = {effectPct:0, burnRatePct:0, cooldownRecoveryPct:0};
  const unique = item.uniqueMods || {};
  out.burnRatePct += unique.burnRatePct || 0;
  out.cooldownRecoveryPct += unique.cooldownRecoveryPct || 0;
  for (const a of item.affixes) {
    for (const part of [a, a.extra].filter(Boolean)) {
      if (part.stat === 'tinctureEffectPct') out.effectPct += part.value;
      if (part.stat === 'tinctureBurnRatePct') out.burnRatePct += part.value;
      if (part.stat === 'tinctureCooldownRecoveryPct') out.cooldownRecoveryPct += part.value;
    }
  }
  out.effectPct += (item.quality || 0) / 100;
  return out;
}
// Weapon stats granted while the tincture is active (or lingering),
// scaled by increased tincture effect: the item's own prefixes/quality
// plus passive tinctureEffectPct (increased pool, additive).
export function tinctureWeaponStats(item, stats = {}) {
  const scale = 1 + tinctureSelfMods(item).effectPct +
    (stats.tinctureEffectPct || 0);
  const out = {};
  const add = (stat, value) => { out[stat] = (out[stat] || 0) + value * scale; };
  for (const imp of item.implicit || []) add(imp.stat, imp.value);
  for (const a of item.affixes) {
    if (SUFFIXES.some(d => d.id === a.id)) add(a.stat, a.value);
  }
  return out;
}
export function tinctureBurnRate(item, stats = {}) {
  if (item.uniqueMods?.noBurnOverTime) return 0;
  const base = tinctureBase(item.baseId);
  const self = tinctureSelfMods(item);
  // Passive reduced Mana Burn rate (tinctureBurnReduction) pools
  // additively with the item's increased/reduced rate; the ascendancy
  // "less" multiplier applies separately.
  return base.manaBurn *
    Math.max(0, 1 + self.burnRatePct - (stats.tinctureBurnReduction || 0)) *
    (1 - (stats.tinctureManaBurnLess || 0));
}
export function tinctureCooldown(item, stats = {}) {
  const base = tinctureBase(item.baseId);
  // Passive cooldown recovery pools with the item prefix.
  return base.cooldown / (1 + tinctureSelfMods(item).cooldownRecoveryPct +
    (stats.tinctureCooldownRecovery || 0));
}
// Same currency crafting as flasks (original: tinctures are magic items
// occupying a flask slot; glassblower's bauble raises quality).
export function craftTincture(item, currencyId, random) {
  if (item.rarity === 'unique' && currencyId !== 'bauble')
    return '传奇酊剂只能用玻璃弹珠提高品质。';
  if (currencyId === 'transmute') {
    if (item.rarity !== 'normal') return '蜕变石只能用于普通酊剂。';
    item.rarity = 'magic'; item.affixes = rollMagicAffixes(random);
  } else if (currencyId === 'alteration') {
    if (item.rarity !== 'magic') return '改造石只能用于魔法酊剂。';
    item.affixes = rollMagicAffixes(random);
  } else if (currencyId === 'augment') {
    if (item.rarity !== 'magic') return '增幅石只能用于魔法酊剂。';
    if (item.affixes.length >= 2) return '这瓶酊剂已有两条词缀。';
    const hasPrefix = item.affixes.some(a => PREFIXES.some(d => d.id === a.id));
    item.affixes.push(rollFrom(random, hasPrefix ? SUFFIXES : PREFIXES, item.affixes.map(a => a.id)));
  } else if (currencyId === 'scour') {
    if (item.rarity === 'normal') return '这瓶酊剂已经是普通的了。';
    item.rarity = 'normal'; item.affixes = [];
  } else if (currencyId === 'bauble') {
    if (item.quality >= 20) return '酊剂品质已满。';
    item.quality++;
  } else return '这种通货不能用于酊剂。';
  item.name = tinctureName(item);
  return null;
}
