// Second support effects referenced by Gems.lua. The primary catalog contains
// the source half only. Values below follow the 40 rows in Skills/sup_*.lua.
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
    stat: 'hextouch_support_curse_duration_+%_final',
    values: [-35,-35,-34,-34,-33,-33,-32,-32,-31,-31,-30,-30,-29,-29,-28,-28,-27,-27,-26,-26,
      -25,-25,-24,-24,-23,-23,-22,-22,-21,-21,-21,-20,-20,-20,-20,-19,-19,-19,-19,-18],
    qualityStats: {'base_curse_duration_+%': 0.5},
    constantStats: {'support_hextouch_curse_effect_+%_final': -35},
    flags: ['cannot_cast_curses', 'curse_triggered_by_hextouch'],
  },
  SupportCastWhileChannelling: {
    effectId: 'SupportCastWhileChannellingTriggered',
    requireSkillTypes: ['Spell', 'Triggerable', 'AND'],
    excludeSkillTypes: ['SummonsTotem', 'InbuiltTrigger', 'DisallowTriggerSupports'],
    addSkillTypes: ['Triggered'],
    isTrigger: true,
    manaMultiplier: 20,
    qualityStats: {'triggered_skill_damage_+%': 0.5},
    constantStats: {'support_cast_while_channelling_triggered_skill_damage_+%_final': -20},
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
export const POB_SUPPORT_SUPERSEDES = {
  SupportGreaterMultipleProjectiles: 'SupportLesserMultipleProjectiles',
  SupportGreaterVolley: 'SupportVolley',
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
