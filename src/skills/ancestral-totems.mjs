// Ancestral Warchief / Ancestral Protector, restored from 3.19 data
// (user decision 2026-12-28). Both gems were removed from the game
// after 3.19, so they are absent from the vendored PoB snapshot and
// from every generated catalog; this module is their single source of
// truth (level table, buff values, deployment identity) and the
// runtime, shop/drop pools and coverage matrix all read it.
//
// 3.19 endpoints (PoE Wiki history pages, supplied with the task):
// - Ancestral Warchief: requires level 28, mana 8-11, 90% base attack
//   speed, attack damage 110-166% of base, totem lasts 12s, 50%
//   increased totem placement speed, buff grants (8-18)% more melee
//   damage while the totem is active (18% at gem level 20). The totem
//   attacks with an area slam using the player's weapon.
// - Ancestral Protector: requires level 4, mana 6-10, attack damage
//   90-180% of base, totem lasts 12s, 50% increased placement speed,
//   buff grants (10-20)% more attack speed while active (20% at 20).
//   The totem strikes with the player's weapon.
// Intermediate levels interpolate linearly between the endpoints (the
// same interpolation the original level rows use); character-level and
// strength requirements follow the universal pure-strength gem tables
// for the 4- and 28-requirement tiers already present in the imported
// level data. Buffs do not stack with themselves: several totems of
// one kind grant the strongest single buff.

const REQUIREMENTS_4 = {
  level: [4, 6, 9, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 55, 58, 61, 64, 67, 70],
  strength: [16, 20, 27, 33, 41, 50, 58, 67, 75, 83, 92, 100, 109, 117, 123, 130, 136, 142, 148, 155],
};
const REQUIREMENTS_28 = {
  level: [28, 31, 34, 37, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64, 66, 68, 70],
  strength: [67, 73, 79, 85, 92, 96, 100, 104, 109, 113, 117, 121, 125, 130, 134, 138, 142, 146, 151, 155],
};

const lerp = (from, to, level) => from + (to - from) * (level - 1) / 19;

function levelTable({requirements, mana, damagePct, buffPct}) {
  return Array.from({length: 20}, (_, index) => {
    const level = index + 1;
    return {
      level,
      levelRequirement: requirements.level[index],
      strength: requirements.strength[index],
      manaCost: Math.round(lerp(mana[0], mana[1], level)),
      damagePct: Math.round(lerp(damagePct[0], damagePct[1], level)),
      buffPct: Math.round(lerp(buffPct[0], buffPct[1], level)),
    };
  });
}

const MELEE_WEAPONS = ['axe', 'mace', 'sword', 'staff', 'sceptre', 'claw', 'dagger'];

export const ANCESTRAL_TOTEMS = {
  'pob-ancestral-warchief': {
    id: 'pob-ancestral-warchief',
    name: '先祖卫士',
    englishName: 'Ancestral Warchief',
    effectId: 'AncestralWarchief',
    metadataId: 'Metadata/Items/Gems/SkillGemAncestralWarchief',
    description: '召唤先祖卫士图腾，以你的武器进行范围重击；图腾存活时，你与附近友军的近战伤害更多。',
    unlockLevel: 28,
    tags: ['攻击', '近战', '范围', '图腾', '持续', '猛击'],
    gemTags: ['totem', 'strength', 'grants_active_skill', 'attack', 'melee', 'area', 'duration'],
    skillTypes: ['Attack', 'Melee', 'Area', 'SummonsTotem', 'Duration', 'Multicastable'],
    weapons: MELEE_WEAPONS,
    attackSpeedFactor: .9,
    duration: 12,
    placementSpeedPct: .5,
    buffKind: 'meleeMore',
    levels: levelTable({
      requirements: REQUIREMENTS_28, mana: [8, 11], damagePct: [110, 166], buffPct: [8, 18],
    }),
  },
  'pob-ancestral-protector': {
    id: 'pob-ancestral-protector',
    name: '先祖保护者',
    englishName: 'Ancestral Protector',
    effectId: 'AncestralProtector',
    metadataId: 'Metadata/Items/Gems/SkillGemAncestralProtector',
    description: '召唤先祖保护者图腾，以你的武器打击敌人；图腾存活时，你与附近友军的攻击速度更多。',
    unlockLevel: 4,
    tags: ['攻击', '近战', '图腾', '持续', '打击'],
    gemTags: ['totem', 'strength', 'grants_active_skill', 'attack', 'melee', 'duration'],
    skillTypes: ['Attack', 'Melee', 'MeleeSingleTarget', 'Strike', 'SummonsTotem', 'Duration', 'Multicastable'],
    weapons: MELEE_WEAPONS,
    attackSpeedFactor: 1,
    duration: 12,
    placementSpeedPct: .5,
    buffKind: 'attackSpeedMore',
    levels: levelTable({
      requirements: REQUIREMENTS_4, mana: [6, 10], damagePct: [90, 180], buffPct: [10, 20],
    }),
  },
};

export const isAncestorTotemId = id => Object.hasOwn(ANCESTRAL_TOTEMS, id);

/** Level row for a gem level; damage/buff extrapolate past 20 like the
 *  original interpolation, requirements and mana stay at the 20 row. */
export function ancestorTotemLevel(id, level = 1) {
  const totem = ANCESTRAL_TOTEMS[id];
  if (!totem) return null;
  const clamped = Math.max(1, Math.trunc(level) || 1);
  const row = totem.levels[Math.min(20, clamped) - 1];
  if (clamped <= 20) return row;
  const first = totem.levels[0], last = totem.levels[19];
  const extra = clamped - 20;
  return {
    ...row,
    level: clamped,
    damagePct: Math.round(last.damagePct + (last.damagePct - first.damagePct) / 19 * extra),
    buffPct: Math.round(last.buffPct + (last.buffPct - first.buffPct) / 19 * extra),
  };
}

/**
 * Buffs from live ancestor totems, strongest of each kind (no
 * self-stacking), scaled by increased buff effect (Tukohama, War's
 * Herald: 100% increased effect). Activation range has no distance
 * model in the pack abstraction, so a live totem always counts as
 * active; the range line itself stays labelled not-effective.
 */
export function ancestorTotemBuffs(s, buffEffectPct = 0) {
  let meleeMorePct = 0, attackSpeedMorePct = 0;
  for (const deployment of s?.deployments?.instances ?? []) {
    if (deployment.kind !== 'totem' || deployment.status !== 'active') continue;
    const instance = s.gemInstances?.[deployment.sourceId];
    const totem = instance && ANCESTRAL_TOTEMS[instance.definitionId];
    if (!totem) continue;
    const buff = ancestorTotemLevel(totem.id, instance.level).buffPct / 100
      * (1 + (buffEffectPct || 0));
    if (totem.buffKind === 'meleeMore') meleeMorePct = Math.max(meleeMorePct, buff);
    else attackSpeedMorePct = Math.max(attackSpeedMorePct, buff);
  }
  return {meleeMorePct, attackSpeedMorePct};
}
