// Gems present in PoE 3.19 but absent from the vendored newer PoB
// snapshot, restored from PoB v2.21.1 (the last 3.19 PoB) as text.
// Onslaught Support was replaced by Momentum in 3.21; the two are
// different mechanics, so Momentum's runtime is never reused here.
//
// Onslaught Support (SupportOnslaught, sup_dex.lua v2.21.1):
// - Supports any skill that hits enemies; 110% cost multiplier.
// - Killing blow: (20-39)% chance at gem level 1-20 (54% at 40) to
//   grant Onslaught for (3.0-6.8)s (9.8s at 40).
// - Hitting a unique enemy: 10% chance to grant Onslaught for 3s.
// - Quality: 0.5% increased attack and cast speed per quality point.
// - Gem tags dexterity/support, requirement weights Str 40 / Dex 60;
//   level requirements and attribute rows match the universal table
//   for those weights (identical rows to the Momentum successor).
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';

export const ONSLAUGHT_SUPPORT_ID = 'pob-support-onslaught';

const LEVEL_REQUIREMENTS = [
  1, 2, 4, 7, 11, 16, 20, 24, 28, 32,
  36, 40, 44, 48, 52, 56, 60, 64, 67, 70,
  72, 74, 76, 78, 80, 82, 84, 86, 88, 90,
  91, 92, 93, 94, 95, 96, 97, 98, 99, 100,
];
const STRENGTH_REQUIREMENTS = [
  0, 0, 0, 0, 0, 0, 16, 18, 21, 23,
  26, 29, 31, 34, 37, 39, 42, 44, 46, 48,
  50, 51, 52, 54, 55, 56, 58, 59, 60, 62,
  62, 63, 64, 64, 65, 66, 66, 67, 68, 68,
];
const DEXTERITY_REQUIREMENTS = [
  0, 0, 0, 0, 14, 19, 22, 26, 30, 34,
  38, 41, 45, 49, 53, 57, 60, 64, 67, 70,
  72, 74, 75, 77, 79, 81, 83, 85, 87, 89,
  90, 91, 92, 93, 93, 94, 95, 96, 97, 98,
];
// Killing-blow chance % and Onslaught duration ms by gem level 1-40.
const KILL_CHANCE = [
  20, 21, 22, 23, 24, 25, 26, 27, 28, 29,
  30, 31, 32, 33, 34, 35, 36, 37, 38, 39,
  40, 41, 42, 43, 44, 45, 46, 47, 48, 49,
  49, 50, 50, 51, 51, 52, 52, 53, 53, 54,
];
const KILL_DURATION_MS = [
  3000, 3200, 3400, 3600, 3800, 4000, 4200, 4400, 4600, 4800,
  5000, 5200, 5400, 5600, 5800, 6000, 6200, 6400, 6600, 6800,
  7000, 7200, 7400, 7600, 7800, 8000, 8200, 8400, 8600, 8800,
  8900, 9000, 9100, 9200, 9300, 9400, 9500, 9600, 9700, 9800,
];

export function onslaughtSupportLevel(level = 1) {
  const index = Math.max(0, Math.min(39, Math.trunc(level) - 1 || 0));
  return {
    level: index + 1,
    levelRequirement: LEVEL_REQUIREMENTS[index],
    strength: STRENGTH_REQUIREMENTS[index],
    dexterity: DEXTERITY_REQUIREMENTS[index],
    killChance: KILL_CHANCE[index] / 100,
    killDuration: KILL_DURATION_MS[index] / 1000,
    uniqueHitChance: .1,
    uniqueHitDuration: 3,
    manaMultiplier: 1.1,
  };
}

export const ONSLAUGHT_SUPPORT_DEFINITION = Object.freeze({
  id: ONSLAUGHT_SUPPORT_ID,
  name: '猛攻辅助',
  englishName: 'Onslaught Support',
  description: '辅助任何能击中敌人的技能：击杀时有几率获得猛攻，命中传奇敌人时也有几率获得猛攻。',
  unlockLevel: 1,
  tags: [],
  color: '#7dd4df',
  icon: 'wind',
  attributeColors: ['green'],
  phaseStatus: 'in-scope',
  pob: Object.freeze({
    effect: 'SupportOnslaught',
    metadataId: 'Metadata/Items/Gems/SupportGemOnslaught',
    name: 'Onslaught',
    gemTags: ['dexterity', 'support'],
    skillTypes: ['Support'],
    phaseStatus: 'in-scope',
    source: '3.19 (PoB v2.21.1 sup_dex.lua)',
    restored319: true,
  }),
});

// Synthetic level-data row (same pattern as the Crab Totem support in
// unique-socketed.mjs) so cost, requirements, gem-level bonuses,
// granted-support affixes and the display generator consume the gem
// through the generic paths. Settlement itself is hand-wired in
// systems.supportBonuses + engine onslaught triggers.
if (!GEM_LEVEL_DATA[ONSLAUGHT_SUPPORT_ID]) {
  const levelRows = LEVEL_REQUIREMENTS.map((levelRequirement, index) => ({
    level: index + 1,
    levelRequirement,
    attributes: {
      strength: STRENGTH_REQUIREMENTS[index],
      dexterity: DEXTERITY_REQUIREMENTS[index],
      intelligence: 0,
    },
    values: [KILL_CHANCE[index], KILL_DURATION_MS[index]],
    statValues: {
      'support_scion_onslaught_on_killing_blow_%_chance': KILL_CHANCE[index],
      support_scion_onslaught_on_killing_blow_duration_ms: KILL_DURATION_MS[index],
    },
    statInterpolation: [1, 1],
    cost: {},
    manaCost: 0,
    manaMultiplier: 10,
    manaReservationPercent: 0,
    lifeReservationPercent: 0,
    cooldown: 0,
    duration: 0,
    vaalStoredUses: 0,
  }));
  GEM_LEVEL_DATA[ONSLAUGHT_SUPPORT_ID] = {
    effect: 'SupportOnslaught',
    source: 'Skills/sup_dex.lua (PoB v2.21.1, 3.19)',
    tags: ['dexterity', 'support'],
    cap: 40,
    naturalMaxLevel: 20,
    requirements: [...LEVEL_REQUIREMENTS],
    skillTypes: ['Support'],
    // PoB v2.21.1 requireSkillTypes = {Damage, Attack} (postfix OR:
    // either type qualifies, i.e. any skill that hits enemies).
    requireSkillTypes: ['Damage', 'Attack'],
    excludeSkillTypes: [],
    addSkillTypes: [],
    sourceGem: {phaseStatus: 'in-scope'},
    levelRows,
    sourceLevelRows: levelRows.map(row => ({
      ...row,
      sourceFields: {manaMultiplier: 10},
    })),
    qualityStats: {'attack_and_cast_speed_+%': .5},
    constantStats: {
      'support_scion_onslaught_for_3_seconds_on_hitting_unique_enemy_%_chance': 10,
    },
    sourceSkillDefinition: {
      support: true,
      skillTypes: ['Support'],
      stats: [
        'support_scion_onslaught_on_killing_blow_%_chance',
        'support_scion_onslaught_on_killing_blow_duration_ms',
      ],
    },
  };
}
