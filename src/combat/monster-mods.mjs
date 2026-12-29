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

export const MONSTER_RARITY = {
  normal: {id:'normal', name:'普通', color:'#c8c8c8', life:1, damage:1, xp:1, quantity:0, rarityBonus:0, flaskCharges:1},
  magic: {id:'magic', name:'魔法', color:'#8888ff', life:2.48, damage:1.04, xp:3.5, quantity:6, rarityBonus:2, flaskCharges:3.5},
  rare: {id:'rare', name:'稀有', color:'#ffd21f', life:4.9, damage:1.005, xp:8.5, quantity:14, rarityBonus:10, flaskCharges:6},
  unique: {id:'unique', name:'传奇', color:'#ff5c1f', life:7.98, damage:1.139, xp:5.5, quantity:28.5, rarityBonus:10, flaskCharges:11},
};

export const MONSTER_MODS = [
  {id:'extra-life', name:'额外生命', desc:'生命更多，回复生命', lifeMore:.5, regenPct:.01},
  {id:'hasted', name:'迅捷', desc:'行动速度更快', speedPct:.4, damagePct:.1},
  {id:'empowered-elements', name:'元素强化', desc:'元素抗性 +30%', resist:{fire:.3,cold:.3,lightning:.3}},
  {id:'flame-touched', name:'火焰附体', desc:'附加火焰伤害，抗火', damagePct:.25, resist:{fire:.3}},
  {id:'frost-touched', name:'冰霜附体', desc:'附加冰霜伤害，抗冰', damagePct:.25, resist:{cold:.3}},
  {id:'storm-touched', name:'风暴附体', desc:'附加闪电伤害，抗电', damagePct:.25, resist:{lightning:.3}},
  {id:'corrupter', name:'腐蚀者', desc:'附加混沌伤害，混沌抗性 +30%', damagePct:.25, resist:{chaos:.3}},
  {id:'vampiric', name:'吸血', desc:'击中偷取生命', leech:.2, regenPct:.005},
  {id:'deadly', name:'致命', desc:'暴击几率大幅提高', critChance:.3},
  {id:'sentinel', name:'哨兵', desc:'有几率格挡击中', block:.25},
  {id:'thorns', name:'荆棘', desc:'反弹受到的伤害', reflect:.08},
  {id:'multiple-projectiles', name:'多重投射物', desc:'额外投射物', damagePct:.4, projectiles:2},
  {id:'hexer', name:'咒术师', desc:'诅咒光环：你承伤提高', curseAura:.15},
  {id:'hexproof', name:'咒术免疫', desc:'免疫咒术（印记不受影响）', hexproof:true},
  {id:'steel-infused', name:'钢铁灌注', desc:'物理减伤提高', physicalReduction:.25},
  {id:'evasive', name:'闪避', desc:'闪避值提高', evasionPct:.5},
  {id:'juggernaut', name:'主宰', desc:'无法被眩晕与减速，护甲提高', stunImmune:true, slowImmune:true, physicalReduction:.15, lifeMore:.2},
  {id:'berserker', name:'狂战士', desc:'低血时伤害与速度提高', berserk:true},
  {id:'rejuvenating', name:'回春', desc:'快速回复生命', regenPct:.02},
  {id:'toxic', name:'剧毒', desc:'附加混沌伤害，混沌抗性 +30%', damagePct:.2, resist:{chaos:.3}},
  {id:'overwhelming', name:'压倒', desc:'伤害大幅提高', damagePct:.35},
];

const modById = new Map(MONSTER_MODS.map(mod => [mod.id, mod]));
export const monsterMod = id => modById.get(id);

// Roll rarity + modifiers for a non-boss encounter. `roll` is a () => [0,1)
// seeded random source so online/offline simulations stay identical.
export function rollMonsterRarity(roll, {isBoss=false, quantity=0} = {}) {
  if (isBoss) return {rarity:'unique', mods:[]};
  const base = LOOT_TUNING.monsterRarityChance;
  const rareChance = base.rare * (1 + Math.max(0, quantity));
  const magicChance = base.magic * (1 + Math.max(0, quantity) * .5);
  const value = roll();
  const rarity = value < rareChance ? 'rare' : value < rareChance + magicChance ? 'magic' : 'normal';
  if (rarity === 'normal') return {rarity, mods:[]};
  const count = rarity === 'magic' ? 1 + Math.floor(roll() * 2) : 3 + Math.floor(roll() * 2);
  const pool = [...MONSTER_MODS];
  const mods = [];
  while (mods.length < count && pool.length) {
    mods.push(pool.splice(Math.floor(roll() * pool.length), 1)[0].id);
  }
  return {rarity, mods};
}

// Aggregate modifier effects for an enemy carrying monsterMods ids.
export function monsterModEffects(enemy) {
  const out = {lifeMore:0, damagePct:0, speedPct:0, regenPct:0, leech:0, critChance:0,
    block:0, reflect:0, curseAura:0, physicalReduction:0, evasionPct:0, impaleChance:0,
    resist:{fire:0,cold:0,lightning:0,chaos:0}, ailments:[], stunImmune:false,
    slowImmune:false, berserk:false, projectiles:0, hexproof:false};
  for (const id of enemy?.monsterMods || []) {
    const mod = modById.get(id);
    if (!mod) continue;
    for (const key of ['lifeMore','damagePct','speedPct','regenPct','leech','critChance',
      'block','reflect','curseAura','physicalReduction','evasionPct','projectiles','impaleChance'])
      if (mod[key]) out[key] += mod[key];
    if (mod.resist) for (const type in mod.resist) out.resist[type] += mod.resist[type];
    if (mod.ailment) out.ailments.push(mod.ailment);
    if (mod.stunImmune) out.stunImmune = true;
    if (mod.slowImmune) out.slowImmune = true;
    if (mod.berserk) out.berserk = true;
    if (mod.hexproof) out.hexproof = true;
  }
  return out;
}

// Apply rarity + modifiers to freshly spawned enemy stats (mutates stats).
export function applyMonsterRarity(stats, rolled, level=1) {
  const tier = MONSTER_RARITY[rolled.rarity] || MONSTER_RARITY.normal;
  const layer = RARITY_LAYERS[rolled.rarity] || RARITY_LAYERS.normal;
  const effects = monsterModEffects({monsterMods: rolled.mods});
  stats.maxHp = Math.round(stats.maxHp * tier.life *
    (1 + rarityLevelLifePct(rolled.rarity, level) / 100) * (1 + effects.lifeMore));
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
