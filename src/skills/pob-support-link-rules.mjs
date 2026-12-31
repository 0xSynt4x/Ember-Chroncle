// Second support effects referenced by Gems.lua. The primary catalog contains
// the source half only. Values below follow the 40 rows in Skills/sup_*.lua,
// except Hextouch / Cast while Channelling, which are pinned to their 3.19
// forms (the locked snapshot carries the later reworks): Hextouch curses
// have (50-12)% less Duration at levels 1-20 with no less-effect constant
// and quality grants increased Curse Effect; Cast while Channelling
// triggered spells deal 30% less Damage and quality grants increased
// Effect of Non-Damaging Ailments.
const spellTrigger = {
  requireSkillTypes: ['Spell', 'Triggerable', 'AND'],
  excludeSkillTypes: ['Trapped', 'RemoteMined', 'SummonsTotem', 'HasReservation', 'InbuiltTrigger', 'DisallowTriggerSupports'],
  addSkillTypes: ['Triggered', 'Cooldown'],
  ignoreMinionTypes: true,
  isTrigger: true,
  cooldown: 0.15,
  storedUses: 1,
  manaMultiplier: 20,
};

export const POB_SUPPORT_SECONDARY = {
  SupportCastOnCriticalStrike: {
    ...spellTrigger,
    effectId: 'SupportCastOnCritTriggered',
    stat: 'support_cast_on_crit_spell_damage_+%_final',
    values: [-19,-19,-18,-18,-17,-17,-16,-16,-15,-15,-14,-14,-13,-13,-12,-12,-11,-11,-10,-10,
      -9,-9,-8,-8,-7,-7,-6,-6,-5,-5,-5,-4,-4,-4,-4,-3,-3,-3,-3,-2],
    qualityStats: {'spell_critical_strike_chance_+%': 1},
    flags: ['spell_uncastable_if_triggerable', 'cast_spell_on_linked_attack_crit'],
  },
  SupportCastOnMeleeKill: {
    ...spellTrigger,
    effectId: 'SupportCastOnMeleeKillTriggered',
    stat: 'support_cast_on_melee_kill_spell_damage_+%_final',
    values: [20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,
      40,41,42,43,44,45,46,47,48,49,49,50,50,51,51,52,52,53,53,54],
    qualityStats: {'spell_damage_+%': 0.5},
    flags: ['spell_uncastable_if_triggerable', 'cast_spell_on_linked_melee_kill'],
  },
  SupportHextouch: {
    effectId: 'SupportCurseOnHitCurse',
    requireSkillTypes: ['AppliesCurse', 'Hex', 'AND', 'Triggerable', 'AND'],
    excludeSkillTypes: ['Trapped', 'RemoteMined', 'SummonsTotem', 'AuraAffectsEnemies', 'InbuiltTrigger', 'DisallowTriggerSupports'],
    addSkillTypes: ['Triggered'],
    ignoreMinionTypes: true,
    isTrigger: true,
    // 3.19: (50-12)% reduced curse duration by level, quality grants
    // increased curse effect; the 35% less effect penalty is 3.20+.
    stat: 'hextouch_support_curse_duration_+%_final',
    // 3.19: -50% at level 1 rising 2 points per level to -12% at 20,
    // reaching no penalty at 26 and never turning into a bonus.
    values: [-50,-48,-46,-44,-42,-40,-38,-36,-34,-32,-30,-28,-26,-24,-22,-20,-18,-16,-14,-12,
      -10,-8,-6,-4,-2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    qualityStats: {'curse_effect_+%': 0.5},
    flags: ['cannot_cast_curses', 'curse_triggered_by_hextouch'],
  },
  SupportCastWhileChannelling: {
    effectId: 'SupportCastWhileChannellingTriggered',
    requireSkillTypes: ['Spell', 'Triggerable', 'AND'],
    excludeSkillTypes: ['SummonsTotem', 'InbuiltTrigger', 'DisallowTriggerSupports'],
    addSkillTypes: ['Triggered'],
    isTrigger: true,
    manaMultiplier: 20,
    qualityStats: {'non_damaging_ailment_effect_+%': 0.5},
    constantStats: {'support_cast_while_channelling_triggered_skill_damage_+%_final': -30},
    flags: ['spell_uncastable_if_triggerable', 'cast_spell_while_linked_skill_channelling'],
  },
  SupportGuardiansBlessing: {
    effectId: 'SupportGuardiansBlessingMinion',
    requireSkillTypes: ['CreatesMinion'],
    excludeSkillTypes: ['MinionsAreUndamagable', 'Triggered'],
    addSkillTypes: [],
    manaMultiplier: 100,
    stat: 'support_guardians_blessing_minion_physical_damage_%_of_maximum_life_and_ES_taken_per_minute',
    values: [480,500,520,540,560,580,600,620,640,660,680,700,720,740,760,780,800,820,840,860,
      880,900,920,940,960,980,1000,1020,1040,1060,1070,1080,1090,1100,1110,1120,1130,1140,1150,1160],
    flags: ['support_guardians_blessing_summoned_minions_are_guardians_blessing_minions'],
  },
};

// Additional grantedEffect properties from the locked support declarations.
// Greater/Lesser Multiple Projectiles and Greater Volley/Volley are not
// listed: in 3.19 both halves of each pair can support the same skill and
// stack (projectiles add, less-damage multipliers multiply).
export const POB_SUPPORT_SUPERSEDES = {
  SupportGreaterSpellCascade: 'SupportSpellCascade',
  SupportGreaterSpellEcho: 'SupportSpellEcho',
  SupportCullTheWeak: 'SupportCullingStrike',
  SupportGreaterAncestralCall: 'SupportAncestralCall',
  SupportHextoad: 'SupportCursedGround',
  SupportGreaterFork: 'SupportFork',
  SupportGreaterChain: 'SupportChain',
  SupportGreaterKineticInstability: 'SupportKineticInstability',
  SupportVoidShockwave: 'SupportShockwave',
  SupportEldritchBlasphemy: 'SupportBlasphemy',
  SupportGreaterMultistrike: 'SupportMultistrike',
  SupportFrostmage: 'SupportArchmage',
  SupportGreaterDevour: 'SupportDevour',
  SupportGreaterUnleash: 'SupportUnleash',
  SupportUnholyTrinity: 'SupportTrinity',
};

export const POB_SUPPORT_WEAPONS = {
  SupportBallistaTotem: ['Bow', 'Wand'],
  SupportCloseCombat: ['One Handed Axe', 'One Handed Sword', 'Thrusting One Handed Sword', 'Two Handed Axe', 'Two Handed Sword'],
  SupportShockwave: ['One Handed Mace', 'Sceptre', 'Staff', 'Two Handed Mace'],
  SupportNightblade: ['Claw', 'Dagger'],
  SupportArrowNova: ['Bow'],
  SupportBarrage: ['Bow', 'Wand'],
  SupportManaforgedArrows: ['Bow'],
  SupportTrauma: ['One Handed Axe', 'One Handed Mace', 'Sceptre', 'Staff', 'Two Handed Axe', 'Two Handed Mace'],
  SupportSacredWisps: ['Wand'],
  SupportGreaterKineticInstability: ['Wand'],
  SupportVoidstorm: ['Bow', 'Wand'],
  SupportVoidShockwave: ['One Handed Axe', 'One Handed Mace', 'Sceptre', 'Staff', 'Two Handed Axe', 'Two Handed Mace'],
  SupportCrystalfall: ['Claw', 'Dagger', 'Fishing Rod', 'None', 'One Handed Axe', 'One Handed Mace', 'One Handed Sword', 'Sceptre', 'Staff', 'Thrusting One Handed Sword', 'Two Handed Axe', 'Two Handed Mace', 'Two Handed Sword'],
  SupportKineticInstability: ['Wand'],
};

export const POB_SUPPORT_GEM_ONLY = new Set(['SupportEmpower', 'SupportEnhance', 'SupportEnlighten', 'SupportEclipse']);
export const POB_SUPPORT_TRIGGERS = new Set([
  'SupportCastOnDeath', 'SupportCastWhenDamageTaken', 'SupportCastWhenStunned',
  'SupportMarkOnHit', 'SupportManaforgedArrows', 'SupportCastOnWardBreak',
]);
