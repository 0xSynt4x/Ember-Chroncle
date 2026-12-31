// Magic / rare monster modifiers (PoE monster affixes).
//
// Rarity: non-boss encounters roll rare ~12% / magic ~30% / normal ~58%
// (user decision 2026-12-27, simulating PoE pack counts: a 40-encounter
// map has ~5 rare packs, ~12 magic packs, 1 boss). Bosses stay unique. Magic monsters carry 1-2 modifiers,
// rare monsters 3-4 (user rule 2026-12-26; PoE magic = 1 mod pre-3.18 /
// Archnemesis-era magic can roll up to 2, rare 3-4).
//
// Modifier magnitudes follow PoE Archnemesis monster-mod values as listed
// on poewiki (e.g. Hasted 40% action speed, Extra Life 50% more life,
// Empowered Elements +30% elemental resistances, Vampiric life leech,
// Deadly critical strikes, Sentinel block, Multiple Projectiles +2).
// Inherent rarity scaling and rewards follow PoE monster rarity: magic and
// rare monsters have more life/damage, grant more experience and have
// greatly increased item quantity/rarity versus normal monsters.
import {LOOT_TUNING} from '../core/loot-tuning.mjs';
import {RARITY_LAYERS,rarityLevelLifePct} from '../data/monster-data.mjs';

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
  {id:'steel-infused', name:'钢铁灌注', desc:'压倒 10% 物理减伤，物理减伤 +30%，物理伤害提高 40%', physicalReduction:.3, damagePct:.4, overwhelm:.1},
  {id:'flameweaver', name:'火焰编织者', desc:'25% 物理转火焰，50% 物理附加火焰，抗火 +50%', convert:{fire:.25}, extraAs:{fire:.5}, elementDamagePct:{fire:.5}, resist:{fire:.5}},
  {id:'frostweaver', name:'冰霜编织者', desc:'25% 物理转冰霜，50% 物理附加冰霜，抗冰 +50%', convert:{cold:.25}, extraAs:{cold:.5}, elementDamagePct:{cold:.5}, resist:{cold:.5}},
  {id:'stormweaver', name:'风暴编织者', desc:'25% 物理转闪电，50% 物理附加闪电，抗电 +50%', convert:{lightning:.25}, extraAs:{lightning:.5}, elementDamagePct:{lightning:.5}, resist:{lightning:.5}},
  {id:'chaosweaver', name:'混沌编织者', desc:'25% 物理转混沌，15% 非混沌附加混沌，混沌抗 +40%', convert:{chaos:.25}, extraAs:{chaos:.15}, resist:{chaos:.4}},
  {id:'gargantuan', name:'庞然大物', desc:'生命提高 40%，伤害提高 20%', lifePct:.4, damagePct:.2},
  {id:'hasted', name:'迅捷', desc:'攻速提高 30%，闪避值提高 100%', speedPct:.3, evasionPct:1},
  {id:'juggernaut', name:'主宰', desc:'无法被眩晕与减速，伤害提高 20%', stunImmune:true, slowImmune:true, damagePct:.2},
  {id:'vampiric', name:'吸血', desc:'击中偷取生命，偷取时伤害提高', leech:1, damagePct:.25},
  {id:'berserker', name:'狂战士', desc:'失血越多伤害越高（最高 +40%）', berserk:true},
  {id:'assassin', name:'刺客', desc:'所有命中都是暴击，击中致盲', alwaysCrit:true, blindOnHit:true, critDamageTakenReduced:.5},
  {id:'deadeye', name:'锐眼', desc:'暴击率提高 100%', critIncrease:1},
  {id:'rejuvenating', name:'回春', desc:'生命提高 20%，快速回复生命', lifePct:.2, regenPct:.02},
  {id:'empowered-elements', name:'元素强化', desc:'全元素抗性 +30%，100% 物理附加随机元素', resist:{fire:.3,cold:.3,lightning:.3}, extraRandomElement:1},
];

const modById = new Map(MONSTER_MODS.map(mod => [mod.id, mod]));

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

// Roll rarity + modifiers for a non-boss encounter. `roll` is a () => [0,1)
// seeded random source so online/offline simulations stay identical.
export function rollMonsterRarity(roll, {isBoss=false, quantity=0,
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
  const pool = [...MONSTER_MODS];
  const mods = [];
  while (mods.length < count && pool.length) {
    mods.push(pool.splice(Math.floor(roll() * pool.length), 1)[0].id);
  }
  return {rarity, mods};
}

// Aggregate modifier effects for an enemy carrying monsterMods ids.
export function monsterModEffects(enemy) {
  const out = {lifeMore:0, lifePct:0, damagePct:0, speedPct:0, regenPct:0, leech:0, critChance:0,
    critIncrease:0, alwaysCrit:false, blindOnHit:false, critDamageTakenReduced:0,
    block:0, reflect:0, curseAura:0, physicalReduction:0, evasionPct:0, impaleChance:0,
    overwhelm:0, armourPct:0, extraRandomElement:0,
    convert:{}, extraAs:{}, elementDamagePct:{},
    resist:{fire:0,cold:0,lightning:0,chaos:0}, ailments:[], stunImmune:false,
    slowImmune:false, berserk:false, projectiles:0, hexproof:false};
  for (const id of enemy?.monsterMods || []) {
    const mod = modById.get(id);
    if (!mod) continue;
    for (const key of ['lifeMore','lifePct','damagePct','speedPct','regenPct','leech','critChance',
      'critIncrease','critDamageTakenReduced','overwhelm','armourPct','extraRandomElement',
      'block','reflect','curseAura','physicalReduction','evasionPct','projectiles','impaleChance'])
      if (mod[key]) out[key] += mod[key];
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
  }
  return out;
}

// Empowered Elements extra damage element: chosen once per encounter
// (stable for the whole fight, not always fire). Deterministic from the
// enemy identity so online/offline and save/reload agree without extra
// state; different encounters roll different elements.
export function empoweredElement(enemy) {
  const seed = `${enemy?.name || ''}|${enemy?.startedAt ?? ''}|${(enemy?.monsterMods || []).join(',')}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ['fire', 'cold', 'lightning'][(hash >>> 0) % 3];
}

// Apply rarity + modifiers to freshly spawned enemy stats (mutates stats).
export function applyMonsterRarity(stats, rolled, level=1) {
  const tier = MONSTER_RARITY[rolled.rarity] || MONSTER_RARITY.normal;
  const layer = RARITY_LAYERS[rolled.rarity] || RARITY_LAYERS.normal;
  const effects = monsterModEffects({monsterMods: rolled.mods});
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
