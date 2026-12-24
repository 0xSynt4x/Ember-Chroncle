const supportBonusIds = [
  'added-fire', 'haste', 'projectiles', 'added-cold', 'added-lightning', 'precision', 'crit-damage',
  'added-chaos', 'melee-physical', 'faster-casting', 'minion-damage', 'more-duration', 'cold-to-fire',
  'combustion', 'minion-speed', 'minion-life', 'guard', 'culling', 'leech', 'multistrike', 'echo',
  'burning-damage', 'elemental-army', 'less-duration', 'phys-to-light', 'fortify', 'hypothermia',
  'void-manip', 'controlled', 'swift-affliction', 'elemental-focus', 'bleed-support', 'poison-support',
  'deadly-ailments', 'vile-toxins', 'unbound-ailments', 'brutality', 'force', 'summon-phantasm',
  'feeding-frenzy', 'predator', 'meat-shield', 'infernal-legion', 'fresh-meat', 'divine-sentinel',
];

import {POB_SUPPORT_GEMS} from '../data/pob-support-gem-catalog.mjs';
import {POB_SUPPORT_EFFECT_PROFILES} from './pob-support-effect-rules.mjs';
import {POB_SUPPORT_SECONDARY} from './pob-support-link-rules.mjs';

const supportBonusProfile = {
  runtimeConsumer: {path: 'src/core/systems.mjs', export: 'supportBonuses'},
  qualificationConsumer: {path: 'src/skills/skill-data.mjs', export: 'canSupport'},
  behaviorTests: [{
    path: 'tests/support-fidelity.test.mjs',
    testName: 'each mapped PoB support reaches the live linked-support consumer',
    assertionType: 'live bonus output differs from the same compatible skill with no linked support',
  }],
};

const explicitSupportProfiles = {
  ...Object.fromEntries(supportBonusIds.map(id => [id, {profile: 'linked-support-bonus', ...supportBonusProfile}])),
  'mechanic-rune-trap': {
    profile: 'trap-rune',
    runtimeConsumer: {path: 'src/skills/runes.mjs', export: 'tickRunes'},
    qualificationConsumer: {path: 'src/skills/skill-data.mjs', export: 'canSupport'},
    behaviorTests: [{
      path: 'tests/rune-combat.test.mjs',
      testName: '陷阱和地雷伤害各自生效，连爆中途读档后按每段伤害结算',
      assertionType: 'support activation, trap damage, save/load, and repeated rune hits',
    }],
  },
  'mechanic-rune-mine': {
    profile: 'mine-rune',
    runtimeConsumer: {path: 'src/skills/runes.mjs', export: 'tickRunes'},
    qualificationConsumer: {path: 'src/skills/skill-data.mjs', export: 'canSupport'},
    behaviorTests: [{
      path: 'tests/rune-combat.test.mjs',
      testName: 'a deployed mine chain keeps its mine mode after the source disappears and does not start another chain',
      assertionType: 'support activation, multi-stage mine damage, persistence, and offline parity',
    }],
  },
};

// Exact numerical destinations exercised by the named examples. Only these
// targets receive example evidence; secondary/event checks are separate.
const testedTargets = {
  SupportAddedFireDamage: ['physicalToFire', 'increased.fire'],
  SupportFasterAttacks: ['attackSpeed'],
  SupportGreaterMultipleProjectiles: ['additionalProjectiles', 'projectileMore', 'increased.projectile'],
  SupportLesserMultipleProjectiles: ['additionalProjectiles', 'projectileMore', 'increased.projectile'],
  SupportFasterProjectiles: ['projectileSpeedPct', 'increased.projectile'],
  SupportAddedColdDamage: ['addedCold.min', 'addedCold.max', 'increased.cold'],
  SupportAdditionalAccuracy: ['accuracy', 'accuracyPct'],
  SupportIncreasedAreaOfEffect: ['areaOfEffectPct', 'increased.area'],
  SupportAddedLightningDamage: ['addedLightning.min', 'addedLightning.max', 'increased.lightning'],
  SupportInspiration: ['cost.manaMore', 'more.elemental', 'inspiration.threshold', 'crit', 'inspiration.chance'],
  SupportIncreasedCriticalStrikes: ['baseCritChance', 'crit'],
  SupportIncreasedCriticalDamage: ['multi'],
  SupportKnockback: ['knockback.chance', 'knockback.distancePct'],
  SupportLifeLeech: ['lifeLeech', 'increased.all'],
  SupportManaLeech: ['manaLeech', 'increased.all'],
  SupportAddedChaosDamage: ['addedChaos.min', 'addedChaos.max', 'increased.chaos'],
  SupportStun: ['stun.thresholdReduction', 'stun.doubleDurationChance'],
  SupportPierce: ['projectiles.pierce', 'projectileMore', 'increased.projectile'],
  SupportTrap: [
    'trap.durationMs',
    'trap.damageMore',
    'trap.throwSpeedPct',
    'trap.enabled',
    'requiresRangedAttack',
    'trap.damagePct',
  ],
  SupportMeleePhysicalDamage: [
    'bleedPhysicalMore',
    'speed',
    'more.physical',
    'increased.physical',
    'poisonPhysicalMore',
    'meleePhysicalIncreased',
  ],
  SupportItemQuantity: ['drops.quantity'],
  SupportItemRarity: ['drops.rarity'],
  SupportFasterCasting: ['castSpeed'],
  SupportConcentratedEffect: ['areaDamageMore', 'areaOfEffectMore', 'increased.area'],
  SupportMinionDamage: ['minionSupport.damageMore', 'minionSupport.lifeMore', 'minionSupport.damagePct'],
  SupportMoreDuration: ['duration'],
  SupportColdToFire: ['extraColdFire', 'coldToFire', 'increased.cold'],
  SupportCombustion: ['igniteChance', 'combustionFireResist', 'more.fire', 'increased.fire'],
  SupportMinionSpeed: ['minionSupport.movementSpeed', 'minionSupport.attackSpeed', 'minionSupport.castSpeed'],
  SupportMinionLife: ['minionSupport.lifeMore', 'minionSupport.lifePct'],
  SupportElementalDamageWithAttacks: ['more.elemental', 'increased.elemental'],
  SupportBloodlust: ['more.physical', 'cannotBleed', 'increased.melee'],
  SupportLifeGainOnHit: ['lifeOnHit'],
  SupportElementalProliferation: [
    'proliferation.elementalRadius',
    'shockChance',
    'elementalAilmentDurationPct',
    'freezeChance',
    'igniteChance',
  ],
  SupportArrogance: ['aura.effectPct', 'cost.reserveLife'],
  SupportCullingStrike: ['culling', 'cullRecovery', 'increased.all'],
  SupportPointBlank: ['projectileMore', 'increased.projectile', 'projectiles.pointBlank'],
  SupportIronGrip: ['increased.physical', 'increased.projectile', 'projectiles.ironGrip'],
  SupportIronWill: ['increased.spell', 'ironWill'],
  SupportDamageOnFullLife: ['fullLifeMore', 'increased.all'],
  SupportSpellTotem: [
    'totem.damageMore',
    'totem.castSpeedMore',
    'totem.level',
    'totem.enabled',
    'totem.placementSpeedPct',
    'totem.durationMs',
  ],
  SupportBlastchainMine: [
    'mine.damageMore',
    'mine.detonationMs',
    'mine.enabled',
    'requiresRangedAttack',
    'cost.mineReservation',
    'mine.damagePct',
    'mine.durationMs',
    'mine.damagePerDetonation',
  ],
  SupportChanceToFlee: ['fleeChance'],
  SupportBlind: ['blind.chance', 'blind.effectPct', 'blind.durationPct'],
  SupportBallistaTotem: [
    'totem.extraBallistas',
    'totem.attackSpeedMore',
    'totem.damageMore',
    'totem.level',
    'totem.enabled',
    'requiresRangedAttack',
    'totem.ballista',
    'totem.placementSpeedPct',
    'totem.durationMs',
  ],
  SupportFirePenetration: ['penetration.fire', 'increased.fire'],
  SupportColdPenetration: ['penetration.cold', 'increased.cold'],
  SupportLightningPenetration: ['penetration.lightning', 'increased.lightning'],
  SupportElementalPenetration: ['penetration.fire', 'penetration.cold', 'penetration.lightning', 'increased.elemental'],
  SupportChain: ['projectiles.chains', 'hitMore', 'projectiles.chainRangePct'],
  SupportFork: ['projectiles.fork', 'projectileMore', 'increased.projectile'],
  SupportReturningProjectiles: [
    'projectiles.returnMore',
    'projectiles.returnPierces',
    'projectiles.returning',
    'projectileSpeedPct',
  ],
  SupportMultistrike: [
    'repeat',
    'repeatMultipliers.2',
    'speed',
    'repeats.damageMore',
    'increased.melee',
    'repeats.count',
    'repeats.first',
    'repeats.second',
  ],
  SupportSpellEcho: ['repeat', 'speed', 'increased.spell', 'repeats.count', 'repeats.damageMore'],
  SupportMeleeSplash: ['splash.damageMore', 'areaOfEffectPct', 'splash.areaMore', 'splash.enabled'],
  SupportPowerChargeOnCritical: ['charges.onCritPower', 'damage'],
  SupportBurningDamage: ['igniteMore', 'increased.burning'],
  SupportElementalArmy: [
    'minionSupport.maximumElementalResistance',
    'minionSupport.exposureOnHitChance',
    'minionSupport.elementalResistance',
    'minionSupport.elementalDamageMore',
  ],
  SupportHextouch: ['trigger.hexOnHit'],
  SupportCastOnCriticalStrike: ['trigger.spellOnAttackCrit', 'crit'],
  SupportCastOnMeleeKill: ['trigger.spellOnMeleeKill', 'increased.attack'],
  SupportMultipleTraps: ['trap.additional', 'trap.damageMore', 'trap.radiusPct', 'trap.extraLimit', 'deploymentFlags'],
  SupportEmpower: ['activeGemLevel', 'localGemXpPct'],
  SupportEnduranceChargeOnMeleeStun: [
    'damage',
    'charges.onMeleeStunEndurance',
    'stun.thresholdReduction',
    'stun.durationPct',
  ],
  SupportSlowerProjectiles: ['projectiles.speedMore', 'projectileMore', 'increased.projectile'],
  SupportLessDuration: ['duration', 'damage'],
  SupportCastOnDeath: ['trigger.onDeath', 'cost.free', 'damage', 'trigger.only', 'trigger.deathOnly', 'areaOfEffectPct'],
  SupportCastWhenDamageTaken: [
    'trigger.damageThreshold',
    'trigger.thresholdPct',
    'damage',
    'trigger.maxLevelRequirement',
    'cooldownSeconds',
    'storedUses',
    'trigger.only',
    'trigger.onDamageTaken',
  ],
  SupportCastWhenStunned: ['trigger.onStun', 'cooldownSeconds', 'storedUses', 'trigger.only'],
  SupportEnhance: ['activeGemQuality', 'localGemXpPct'],
  SupportViciousProjectiles: ['dotTyped.chaos', 'speed', 'more.physical', 'dotTyped.physical', 'increased.physical'],
  SupportEnlighten: ['cost.multiplier', 'localGemXpPct'],
  SupportBlockChanceReduction: [
    'block.attackReduction',
    'block.spellReduction',
    'block.overpoweredMs',
    'block.overpoweredReduction',
  ],
  SupportGenerosity: ['aura.alliesOnly', 'aura.nonCurseEffectPct', 'aura.areaPct'],
  SupportPhysicalToLightning: ['extraPhysLightning', 'physicalToLightning', 'increased.physical'],
  SupportBlasphemy: [
    'cost.manaReservationPercent',
    'curse.effectMore',
    'curse.areaPct',
    'cooldownSeconds',
    'storedUses',
    'curse.aura',
    'instant',
  ],
  SupportFortify: ['fortify', 'fortifyDuration', 'more.melee', 'meleeAilmentMore'],
  SupportIceBite: ['addedCold.min', 'addedCold.max', 'charges.onFrozenKillFrenzy', 'increased.all', 'freezeChance'],
  SupportHypothermia: ['freezeChance', 'dotTyped.cold', 'chilledMore'],
  SupportInnervate: [
    'innervate.durationMs',
    'addedLightning.max',
    'addedLightning.min',
    'innervate.onShockedKill',
    'shockChance',
  ],
  SupportTrapAndMineDamage: ['deploymentDamageMore', 'mine.throwSpeedMore', 'increased.all', 'trap.throwSpeedMore'],
  SupportCriticalStrikeAffliction: ['criticalAilmentDotMultiplier'],
  SupportVoidManipulation: ['more.chaos', 'voidManip', 'noElementalDamage', 'increased.chaos'],
  SupportControlledDestruction: ['more.spell', 'critMore', 'increased.spell'],
  SupportSwiftAffliction: ['dotMore', 'ailmentDuration', 'increased.dot', 'duration'],
  SupportClusterTraps: ['trap.extraLimit', 'trap.damageMore', 'trap.radiusPct', 'trap.additional', 'deploymentFlags'],
  SupportElementalFocus: ['more.elemental', 'elementalFocus', 'increased.elemental'],
  SupportMinefield: ['mine.additional', 'mine.throwSpeedMore', 'mine.throwSpeedPct', 'mine.extraLimit', 'deploymentFlags'],
  SupportAdvancedTraps: ['trap.cooldownRecoveryPct', 'trap.throwSpeedPct', 'trap.damagePct', 'deploymentFlags'],
  SupportCastWhileChannelling: ['trigger.channelIntervalMs', 'increased.channel'],
  SupportIgniteProliferation: ['proliferation.igniteRadius', 'igniteMore', 'increased.fire'],
  SupportChanceToBleed: ['bleedChance', 'bleedMore', 'increased.bleed'],
  SupportChanceToPoison: ['poisonChance', 'addedChaos.max', 'addedChaos.min', 'increased.poison'],
  SupportDeadlyAilments: ['hitMore', 'ailmentMore', 'increased.dot'],
  SupportDecay: ['decayDps', 'increased.chaos'],
  SupportEfficacy: ['dotMore', 'duration', 'increased.dot'],
  SupportVileToxins: ['poisonHitStackLimit', 'poisonHitMorePerStack', 'poisonMore', 'increased.poison'],
  SupportMaim: ['maim.chance', 'maim.physicalTakenPct', 'more.physical', 'maim.effectPct'],
  SupportImmolate: ['addedFire.min', 'addedFire.max', 'increased.fire'],
  SupportUnboundAilments: ['ailmentDuration', 'nonDamagingAilmentEffect', 'ailmentMore'],
  SupportBrutality: ['brutality', 'more.physical', 'noElementalDamage', 'increased.physical', 'ailmentPhysicalMore'],
  SupportRuthless: ['ruthlessPeriod', 'ruthless', 'ruthlessAilment', 'increased.attack', 'ruthlessStunMs'],
  SupportMomentum: [
    'attackSpeed',
    'momentum.durationMs',
    'momentum.limit',
    'momentum.intervalMs',
    'momentum.perAttack',
    'momentum.movementPerStack',
  ],
  SupportArcaneSurge: [
    'more.spell',
    'arcaneSurge.threshold',
    'increased.spell',
    'arcaneSurge.durationMs',
    'castSpeed',
    'manaRegenPct',
  ],
  SupportInfusedChannelling: ['damage', 'hitTakenMore'],
  SupportVolley: ['additionalProjectiles', 'projectileMore', 'increased.projectile'],
  SupportSpellCascade: ['cascade.perSide', 'damage', 'areaOfEffectMore', 'areaOfEffectPct'],
  SupportAncestralCall: ['spiritStrikes', 'damage', 'extraTargetRangePct'],
  SupportSummonPhantasm: [
    'minionSupport.phantasm.killChance',
    'minionSupport.phantasm.limit',
    'minionSupport.phantasm.physicalDamageMinPerActive',
    'minionSupport.phantasm.physicalDamageMaxPerActive',
    'minionSupport.phantasm.ownsGhosts',
    'minionSupport.phantasm.durationMs',
    'minionSupport.phantasm.rareUniqueHitChance',
  ],
  SupportMirageArcher: [
    'mirage.damageMore',
    'mirage.attackSpeedMore',
    'mirage.enabled',
    'mirage.onHit',
    'requiresBow',
    'increased.attack',
    'mirage.durationMs',
  ],
  SupportChargedTraps: ['trap.throwSpeedPct', 'multi', 'charges.onTrapPower', 'charges.onTrapFrenzy', 'trap.damagePct'],
  SupportChargedMines: ['mine.throwSpeedPct', 'crit', 'charges.onMineFrenzy', 'charges.onMinePower', 'mine.damagePct'],
  SupportWitheringTouch: ['extraPhysChaos', 'wither.chance', 'increased.chaos', 'wither.durationMs'],
  SupportBonechill: ['chillEffectPct', 'more.cold', 'bonechill.hits', 'bonechill.areas', 'increased.cold'],
  SupportMultipleTotems: ['totem.double', 'totem.extraLimit', 'totem.damageMore', 'totem.placementSpeedPct'],
  SupportEnergyLeech: ['energyShieldLeech', 'damage', 'increased.all'],
  SupportIntensify: ['areaDamageMore', 'areaOfEffectMore', 'areaOfEffectPct', 'increased.area'],
  SupportUnleash: ['seals.intervalMs', 'seals.limit', 'seals.damageMore', 'increased.spell'],
  SupportCloseCombat: [
    'more.melee',
    'combatRush.travelSpeedMore',
    'combatRush.enabled',
    'increased.melee',
    'combatRush.durationMs',
  ],
  SupportShockwave: ['trigger.shockwave', 'increased.melee'],
  SupportImpale: ['impale.effectPct', 'impale.chance'],
  SupportPulverise: ['areaDamageMore', 'speed', 'areaOfEffectPct'],
  SupportRage: ['rageOnHit', 'attackSpeed', 'increased.attack'],
  SupportFeedingFrenzy: [
    'minionSupport.feedingFrenzy.chanceOnHit',
    'minionSupport.feedingFrenzy.durationMs',
    'minionSupport.feedingFrenzy.largerAggroRadius',
    'minionSupport.movementSpeed',
  ],
  SupportPredator: [
    'minionSupport.predator.focusedTargetDamageMore',
    'minionSupport.damageMore',
    'minionSupport.predator.focusCurrentTarget',
    'minionSupport.damagePct',
  ],
  SupportNightblade: ['baseCritChance', 'multi', 'elusive.effectPct', 'elusive.nightblade', 'crit', 'elusive.onCritChance'],
  SupportMeatShield: [
    'minionSupport.meatShield.damageTakenMore',
    'minionSupport.meatShield.tauntChance',
    'minionSupport.meatShield.nearbyDamageMore',
    'minionSupport.movementSpeed',
    'minionSupport.meatShield.defensive',
  ],
  SupportHighImpactMine: [
    'mine.doubleDamagePerMine',
    'mine.durationMs',
    'mine.damageMore',
    'mine.enabled',
    'requiresRangedAttack',
    'cost.mineReservation',
    'mine.damagePct',
    'mine.detonationMs',
  ],
  SupportInfernalLegion: [
    'minionSupport.infernalLegion.areaFireDamagePerSecond',
    'minionSupport.infernalLegion.selfBurnLifePerSecond',
    'minionSupport.infernalLegion.burningRadiusBonus',
    'minionSupport.damagePct',
  ],
  SupportSwiftAssembly: [
    'assembly.one',
    'assembly.two',
    'assembly.three',
    'mine.throwSpeedPct',
    'trap.throwSpeedPct',
    'deploymentFlags',
  ],
  SupportArrowNova: [
    'projectiles.nova',
    'additionalProjectiles',
    'projectileMore',
    'projectiles.rain',
    'increased.projectile',
  ],
  SupportBarrage: [
    'projectiles.attackTimePerProjectile',
    'additionalProjectiles',
    'damage',
    'projectiles.barrage',
    'increased.projectile',
    'projectiles.throwTimePerProjectile',
  ],
  SupportGreaterVolley: ['increased.projectile', 'projectileMore', 'additionalProjectiles'],
  SupportArchmage: ['addedLightning.min', 'cost.unreservedManaPct', 'increased.spell', 'addedLightning.max'],
  SupportSecondWind: ['cooldownRecoveryPct', 'extraCooldownUses'],
  SupportFistofWar: ['fist.damageMore', 'fist.intervalMs', 'fist.areaPct', 'areaOfEffectPct', 'fist.limit'],
  SupportSwiftbrand: ['brand.activationMore', 'brand.attachedDurationMore', 'brand.detachedDurationMore'],
  SupportUrgentOrders: ['warcry.speedPct'],
  SupportImpendingDoom: ['trigger.onHexEnd'],
  SupportPinpoint: ['additionalProjectiles', 'projectileMore', 'projectiles.minimumOne', 'increased.projectile'],
  SupportTrinity: [
    'penetration.fire',
    'more.elemental',
    'trinity',
    'increased.elemental',
    'penetration.cold',
    'penetration.lightning',
  ],
  SupportBloodthirst: ['addedPhysical.max', 'increased.all', 'damage', 'addedPhysical.min'],
  SupportCruelty: ['cruelty.durationMs', 'hitMore', 'cruelty.effectPct', 'cruelty.onHit', 'cruelty.enabled'],
  SupportLifetap: ['lifetap.durationMs', 'cost.payLife', 'damage', 'lifetap.threshold'],
  SupportEarthbreaker: [
    'totem.durationMs',
    'totem.attackSpeedMore',
    'totem.level',
    'totem.damageMore',
    'totem.enabled',
    'totem.ignoreDistance',
    'totem.ancestor',
    'totem.damagePct',
    'totem.placementSpeedPct',
  ],
  SupportFocusedBallista: [
    'totem.requiresOwnerAttack',
    'totem.attackSpeedMore',
    'totem.damageMore',
    'totem.placementSpeedPct',
    'totem.damagePct',
  ],
  SupportBehead: ['damage', 'behead.stolenDurationMs', 'meleeRange', 'increased.all', 'behead.refreshChance'],
  SupportDivineBlessing: [
    'aura.durationMs',
    'cost.flatAfterMultiplier',
    'aura.effectPct',
    'aura.blessing',
    'cannotCancel',
    'castTimeMs',
  ],
  SupportMarkOnHit: ['curse.markEffectPct', 'cooldownSeconds', 'storedUses', 'trigger.onRareAttackHit'],
  SupportEternalBlessing: ['cost.noReservation', 'aura.disablesOtherManaReservations', 'aura.effectPct', 'aura.blessing'],
  SupportOvercharge: ['shockDamageMore', 'damage', 'shockDurationPct', 'shockChance'],
  SupportCursedGround: ['curse.groundDurationMs', 'curse.areaPct'],
  SupportHexBloom: ['curse.transferCount', 'curse.transferRangePct'],
  SupportManaforgedArrows: [
    'trigger.manaThresholdFactor',
    'damage',
    'cooldownSeconds',
    'storedUses',
    'cooldownRecoveryPct',
    'trigger.manaforged',
  ],
  SupportPrismaticBurst: ['trigger.prismaticBurst'],
  SupportTrauma: [
    'trauma.selfDamagePerStack',
    'addedPhysical.max',
    'addedPhysical.min',
    'stun.durationPct',
    'trauma.durationMs',
    'stun.thresholdReduction',
  ],
  SupportSpellblade: ['spellblade', 'addedPhysical.min', 'increased.spell'],
  SupportDevour: ['devour.life', 'devour.mana', 'increased.all'],
  SupportFreshMeat: [
    'minionSupport.freshMeat.criticalStrikeChancePctPoints',
    'minionSupport.freshMeat.maxDurationMs',
    'minionSupport.freshMeat.criticalStrikeMultiplierPct',
    'minionSupport.criticalStrikeChancePct',
    'minionSupport.freshMeat.durationPctOfSummonDuration',
  ],
  SupportFlamewood: ['trigger.onTotemHit', 'totem.lifePct'],
  SupportCorruptingCry: [
    'corruptingCry.warcryStacks',
    'corruptingCry.dps',
    'corruptingCry.exertedStacks',
    'cost.payLife',
    'areaOfEffectPct',
    'corruptingCry.durationMs',
  ],
  SupportGuardiansBlessing: ['aura.requiresGuardian', 'aura.effectPct', 'aura.blessing', 'cost.noReservation'],
  SupportSacrifice: ['cost.sacrificeLifePct', 'sacrificeAsChaos', 'increased.chaos'],
  SupportFrigidBond: ['frigidBond.durationMs', 'frigidBond.dps', 'frigidBond.enabled', 'frigidBond.spellScaling'],
  SupportLocusMine: [
    'mine.additional',
    'projectiles.countMore',
    'mine.damageMore',
    'mine.arc',
    'mine.targetsOwner',
    'mine.enabled',
    'requiresRangedAttack',
    'cost.mineReservation',
    'projectiles.minimumOne',
    'mine.throwSpeedPct',
    'mine.durationMs',
    'mine.minimumDistance',
    'mine.detonationMs',
  ],
  SupportSadism: ['ailmentRate', 'ailmentDuration', 'increased.dot'],
  SupportControlledBlaze: [
    'igniteMore',
    'damage',
    'blaze.ignitePerStack',
    'blaze.damagePerStack',
    'blaze.maximum',
    'blaze.minimum',
    'igniteChance',
  ],
  SupportVolatility: ['minimumAttackMore', 'maximumAttackMore', 'increased.all'],
  SupportSacredWisps: ['wispDamageMore', 'trigger.wisps', 'increased.attack'],
  SupportOverexertion: ['damage', 'increased.attack'],
  SupportExpertRetaliation: ['cooldownRecoveryMore', 'retaliationWindowPct'],
  SupportRupture: ['rupture.damageTakenMore', 'rupture.timeMore', 'rupture.onCritBleed', 'crit'],
  SupportGreaterSpellCascade: ['cascade.sideways', 'damage', 'areaOfEffectMore', 'areaOfEffectPct', 'cascade.perSide'],
  SupportEclipse: ['activeGemLevel', 'activeGemQuality', 'localGemXpPct'],
  SupportInvertTheRules: ['invertResistanceChance', 'increased.elemental'],
  SupportCastOnWardBreak: [
    'more.spell',
    'cooldownRecoveryPct',
    'cooldownSeconds',
    'storedUses',
    'trigger.only',
    'increased.spell',
    'trigger.onWardBreak',
  ],
  SupportVaalSacrifice: ['repeat', 'cost.sacrificeAllButOne', 'speed', 'increased.spell', 'repeats.count'],
  SupportGreaterSpellEcho: [
    'repeat',
    'repeatMultipliers.2',
    'repeats.spellDamagePerRepeat',
    'repeats.areaPerRepeat',
    'speed',
    'increased.spell',
    'repeats.count',
  ],
  SupportVaalTemptation: ['vaalPhysicalDps', 'increased.all'],
  SupportMachinations: ['extraPhysChaos', 'cost.increased', 'increased.chaos'],
  SupportPyre: ['trigger.pyre'],
  SupportBonespire: ['trigger.bonespire'],
  SupportFoulgrasp: ['trigger.foulgrasp', 'sigilLimit'],
  SupportHiveborn: ['trigger.hiveborn'],
  SupportScornfulHerald: ['baseCritChance', 'aura.noHeraldBuff', 'multi'],
  SupportCullTheWeak: ['commonCull', 'cullRecovery'],
  SupportGreaterAncestralCall: ['spiritStrikes', 'extraTargetRangePct', 'increased.melee'],
  SupportFissure: ['trigger.fissure'],
  SupportHextoad: ['trigger.hextoadIntervalMs', 'curse.groundDurationMs', 'curse.areaPct'],
  SupportHexpass: ['curse.ignoreHexproofChance', 'curse.disablesCrit', 'curse.areaPct', 'curse.durationPct'],
  SupportGreaterFork: [
    'projectiles.additionalForks',
    'projectiles.extraForkChance',
    'projectiles.fork',
    'increased.projectile',
  ],
  SupportGreaterChain: ['projectiles.chains', 'projectiles.chainMore', 'projectiles.chainRangePct'],
  SupportLethalDose: ['poisonMore', 'extraPoisons', 'increased.poison'],
  SupportCompanionship: ['minionSupport.damageRedirect', 'minionSupport.damageTakenMore', 'minionSupport.lifePct'],
  SupportDivineSentinel: [
    'minionSupport.divineSentinel.areaOfEffectPct',
    'minionSupport.divineSentinel.auraPool.length',
    'minionSupport.divineSentinel.randomAura',
    'minionSupport.lifePct',
  ],
  SupportAnnhilation: ['explosionChance'],
  SupportInvention: ['deploymentDamageMore', 'areaOfEffectPct', 'trap.durationPct', 'mine.durationPct'],
  SupportGreaterKineticInstability: ['trigger.instabilityCrit', 'increased.attack'],
  SupportCooldownRecovery: ['cooldownRecoveryPct'],
  SupportVoidstorm: ['trigger.onRainImpact', 'increased.area'],
  SupportVoidShockwave: ['trigger.shockwave', 'increased.melee'],
  SupportEldritchBlasphemy: [
    'curse.madnessSeconds',
    'cost.manaReservationPercent',
    'curse.areaPct',
    'cooldownSeconds',
    'storedUses',
    'curse.aura',
    'instant',
    'curse.effectMore',
  ],
  SupportGluttony: [
    'additionalProjectiles',
    'wildshards.threshold',
    'increased.projectile',
    'wildshards.perCast',
    'wildshards.durationMs',
  ],
  SupportOverheat: ['ailmentMore', 'ailmentDuration'],
  SupportGreaterMultistrike: [
    'repeat',
    'repeatMultipliers.3',
    'speed',
    'increased.melee',
    'repeats.count',
    'repeats.first',
    'repeats.second',
    'repeats.third',
    'repeats.damageMore',
  ],
  SupportCongregation: ['minionSupport.countMore', 'minionSupport.movementSpeed'],
  SupportFrostmage: ['addedCold.max', 'cost.reservedManaPct', 'increased.spell', 'addedCold.min'],
  SupportGreaterDevour: ['devour.life', 'devour.soulChancePerPower', 'devour.mana'],
  SupportGreaterUnleash: ['seals.intervalMs', 'seals.limit', 'seals.damageMore', 'increased.spell'],
  SupportPacifism: ['cannotKillWithHits', 'fleeChance'],
  SupportBloodsoakedBanner: [
    'banner.dpsPerValour',
    'banner.intervalMs',
    'cost.payLife',
    'areaOfEffectPct',
    'banner.durationMs',
  ],
  SupportMinionPact: ['addedPhysical.min', 'addedPhysical.max', 'increased.spell'],
  SupportUnholyTrinity: [
    'damage',
    'ignorePhysicalReductionChance',
    'ignoreLightningChaosResistanceChance',
    'unholyTrinity',
    'increased.all',
  ],
  SupportOverloadedIntensity: ['baseCritChance', 'multi', 'increased.spell', 'overloadDurationMs'],
  SupportTransfusion: ['transfusionThreshold', 'cost.lifeIncreased', 'cost.payLife'],
  SupportCrustaceousGrasp: ['shockFromChill', 'chillFromShock', 'chillEffectPct', 'shockEffectPct', 'ailmentDuration'],
  SupportCrystalfall: ['trigger.crystalfall', 'increased.melee'],
  SupportFocusedChannelling: ['damage', 'cost.more', 'castSpeed'],
  SupportWindburst: ['trigger.windburstMetres', 'increased.projectile'],
  SupportKineticInstability: ['trigger.instabilityKill', 'increased.attack'],
  SupportLivingLightning: ['trigger.onLightningHit'],
  SupportExcommunicate: ['extraPhysLightning', 'physicalToFire', 'increased.physical', 'excommunicateMs'],
  SupportExemplar: ['minionSupport.criticalStrikeChancePct', 'minionSupport.criticalStrikeMultiplier'],
  SupportBlessedCall: ['warcry.consecratedGroundMs', 'cooldownRecoveryPct', 'areaOfEffectMore', 'warcry.speedPct'],
  SupportHallow: ['hallow.durationMs', 'hallow.magnitudePct', 'hallow.onMeleeHit'],
};

const loadoutConsumer = {path: 'src/skills/pob-support-runtime.mjs', export: 'resolvePobSupportLoadout'};
const sourceReducer = {path: 'src/skills/pob-support-runtime.mjs', export: 'applyPobSupportSourceEffects'};
const costConsumer = {path: 'src/skills/pob-support-cost.mjs', export: 'pobSupportCostInfo'};
const groupConsumer = {path: 'src/skills/pob-support-eligibility.mjs', export: 'resolvePobSupportGroup'};
const sourceProfiles = new Map(POB_SUPPORT_EFFECT_PROFILES.map(profile => [profile.sourceEffectId, profile]));

const actionConsumer = name => ({path: 'src/skills/pob-support-actions.mjs', export: name});
const eventConsumer = {path: 'src/skills/pob-support-events.mjs', export: 'advancePobSupportEvent'};
const reservationConsumer = {path: 'src/skills/pob-support-cost.mjs', export: 'pobSupportReservation'};
const secondaryTests = {
  SupportHextouch: 'Hextouch triggers a free hex with its own duration and effect penalties',
  SupportCastOnCriticalStrike: 'Cast on Critical Strike pays separately for the attack and spell, with a 150ms target cooldown',
  SupportCastOnMeleeKill: 'Cast on Melee Kill requires an actual attack kill and boosts only the triggered spell',
  SupportCastWhileChannelling: 'Cast while Channelling preserves remainder and triggered spell penalty through JSON state',
  SupportGuardiansBlessing: 'Guardian’s Blessing requires a living guardian and drains its life and ES pool at the second effect rate',
};

// A runnable consumer is distinct from proof that the shared engine invoked it.
// Each group lists the exact source effects using that settlement interface.
const hooks = [
  [actionConsumer('pobSupportActionPlan'), [
    'GreaterMultipleProjectiles', 'LesserMultipleProjectiles', 'Pierce', 'Chain', 'Fork', 'ReturningProjectiles',
    'Multistrike', 'SpellEcho', 'MeleeSplash', 'Ruthless', 'SlowerProjectiles', 'Volley', 'SpellCascade',
    'AncestralCall', 'Unleash', 'ArrowNova', 'Barrage', 'GreaterVolley', 'FistofWar', 'Pinpoint', 'LocusMine',
    'GreaterSpellCascade', 'VaalSacrifice', 'GreaterSpellEcho', 'GreaterAncestralCall', 'GreaterFork', 'GreaterChain',
    'Gluttony', 'GreaterMultistrike', 'GreaterUnleash', 'FasterProjectiles',
  ]],
  [actionConsumer('pobSupportCooldown'), [
    'SecondWind', 'ExpertRetaliation', 'CooldownRecovery', 'AdvancedTraps', 'CastWhenDamageTaken', 'CastWhenStunned',
    'CastOnWardBreak', 'MarkOnHit', 'ManaforgedArrows', 'CastOnCriticalStrike', 'CastOnMeleeKill', 'BlessedCall',
  ]],
  [actionConsumer('pobSupportDeployment'), [
    'Trap', 'BlastchainMine', 'SpellTotem', 'BallistaTotem', 'MultipleTraps', 'TrapAndMineDamage', 'ClusterTraps',
    'Minefield', 'AdvancedTraps', 'ChargedTraps', 'ChargedMines', 'MultipleTotems', 'HighImpactMine', 'SwiftAssembly',
    'Earthbreaker', 'FocusedBallista', 'LocusMine', 'Invention', 'Flamewood', 'Barrage',
  ]],
  [actionConsumer('pobSupportedGemProgress'), ['Empower', 'Enhance', 'Enlighten', 'Eclipse']],
  [actionConsumer('pobSupportGainEdges'), ['PhysicalToLightning', 'ColdToFire', 'WitheringTouch', 'Machinations', 'Excommunicate']],
  [actionConsumer('pobSupportDefences'), [
    'FirePenetration', 'ColdPenetration', 'LightningPenetration', 'ElementalPenetration', 'Trinity', 'UnholyTrinity',
    'InvertTheRules', 'BlockChanceReduction', 'Stun', 'EnduranceChargeOnMeleeStun', 'Trauma',
  ]],
  [actionConsumer('pobSupportMinion'), ['GuardiansBlessing', 'Companionship', 'Congregation', 'Exemplar', 'SacredWisps']],
  [actionConsumer('pobSupportAura'), [
    'Arrogance', 'Blasphemy', 'EldritchBlasphemy', 'Hextouch', 'Hextoad', 'Hexpass', 'Generosity', 'GuardiansBlessing',
    'EternalBlessing', 'DivineBlessing', 'ScornfulHerald', 'CursedGround', 'MarkOnHit',
  ]],
  [actionConsumer('pobSupportStatAdjustments'), [
    'IncreasedAreaOfEffect', 'ConcentratedEffect', 'AdditionalAccuracy', 'FasterProjectiles', 'IncreasedCriticalStrikes',
    'InfusedChannelling', 'Intensify', 'Pulverise', 'Volatility', 'Bloodthirst', 'Immolate', 'Swiftbrand', 'UrgentOrders',
    'BlessedCall', 'ArcaneSurge', 'Spellblade', 'MinionPact', 'Trauma', 'Nightblade', 'OverloadedIntensity', 'ScornfulHerald',
  ]],
  [actionConsumer('pobSupportHitResult'), [
    'LifeGainOnHit', 'CullingStrike', 'CullTheWeak', 'Pacifism', 'LifeLeech', 'ManaLeech', 'EnergyLeech', 'Bloodlust',
    'LethalDose', 'CrustaceousGrasp', 'ElementalFocus',
  ]],
  [actionConsumer('pobSupportAilment'), ['Sadism', 'Rupture', 'CriticalStrikeAffliction', 'UnboundAilments', 'SwiftAffliction']],
  [actionConsumer('pobSupportDamageOverTime'), ['BurningDamage', 'ViciousProjectiles', 'Hypothermia', 'VaalTemptation', 'BloodsoakedBanner', 'FrigidBond']],
  [eventConsumer, [
    'Hextouch', 'CastOnCriticalStrike', 'CastOnMeleeKill', 'CastWhileChannelling', 'CastOnDeath', 'CastWhenDamageTaken',
    'CastWhenStunned', 'MarkOnHit', 'ManaforgedArrows', 'CastOnWardBreak', 'Inspiration', 'Lifetap', 'ArcaneSurge',
    'Transfusion', 'Unleash', 'GreaterUnleash', 'Trauma', 'Gluttony', 'OverloadedIntensity', 'Momentum',
    'FistofWar', 'CorruptingCry', 'BlessedCall', 'Blind', 'Maim', 'ChanceToFlee', 'Knockback', 'Impale', 'WitheringTouch',
    'Excommunicate', 'Hallow', 'Rage', 'Behead', 'ItemRarity', 'ItemQuantity', 'Devour', 'GreaterDevour', 'Annhilation',
    'HexBloom', 'Innervate', 'Trinity', 'UnholyTrinity', 'Cruelty', 'MirageArcher', 'CloseCombat', 'Nightblade', 'Decay',
    'IceBite', 'PowerChargeOnCritical', 'EnduranceChargeOnMeleeStun', 'ChargedTraps', 'ChargedMines',
  ]],
];

function behaviorEvidence(row) {
  const tests = [];
  if (secondaryTests[row.effectId]) {
    tests.push({path: 'tests/pob-support-links.test.mjs', testName: secondaryTests[row.effectId],
      assertionType: 'paired link settlement and second support effect', role: 'secondary'});
    tests.push({path: 'tests/pob-support-links.test.mjs', testName: row.effectId + ' uses its locked second support effect at every level',
      assertionType: 'locked Lua source, type expressions, quality table, all 40 secondary rows', role: 'secondary-source'});
  } else if (row.sourceFields.secondaryEffectId) {
    const predator = row.effectId === 'SupportPredator';
    tests.push({path: 'tests/pob-support-settlement.test.mjs', testName: predator
      ? 'SupportPredator focuses the current target and grants Signal Prey for active integration'
      : row.effectId + ' emits its granted effect only on the source event',
    assertionType: 'support-side event to granted active effect ID', role: 'support-grant'});
  }
  return tests;
}

function runtimeProfile(row) {
  const id = row.projectSupportId ?? row.id;
  const source = sourceProfiles.get(row.effectId);
  const existing = explicitSupportProfiles[id];
  const targets = testedTargets[row.effectId];
  const example = {
    path: 'tests/pob-support-behavior.test.mjs',
    testName: row.effectId + ' applies linked modifiers, level costs and quality',
    assertionType: 'Q20 linked numerical outputs at ' + targets.join(', ') + ', per-level source interpolation, Q13 truncation and multiplier',
    targets, role: 'support',
  };
  const additionalTests = behaviorEvidence(row);
  const settlementConsumers = hooks.filter(([, effects]) => effects.includes(row.effectId.slice(7))).map(([consumer]) => consumer);
  if (additionalTests.some(entry => entry.role === 'support-grant') && row.effectId !== 'SupportPredator') settlementConsumers.push(eventConsumer);
  const consumers = source.fields.map(field => {
    const mapping = field.disposition;
    const targetsForField = mapping.targets ?? [mapping.target?.replace('supportBonuses.', '')];
    const cost = field.sourceKind === 'manaMultiplier';
    const tested = !field.role && (cost || targetsForField.some(target => targets.includes(target)));
    const behaviorTests = tested && mapping.status === 'mapped' ? [example] : [];
    if (field.role === 'secondary') behaviorTests.push(...additionalTests.filter(test => test.role === 'secondary-source'));
    if (mapping.target === 'eligible weapon family') behaviorTests.push({
      path: 'tests/pob-support-links.test.mjs', testName: 'weapon-restricted supports reject an incompatible equipped family',
      assertionType: 'source-compatible and incompatible weapon families give opposite eligibility results',
    });
    return {
      sourceKind: field.sourceKind, sourceField: field.statId, sourcePath: field.sourcePath,
      sourceEffectId: field.sourceEffectId ?? row.effectId, role: field.role ?? 'primary',
      target: mapping.target, status: mapping.status, enginePath: mapping.enginePath,
      condition: mapping.condition, notApplicable: mapping.notApplicable, reason: mapping.reason,
      behaviorTests,
    };
  });
  const boundaries = consumers.filter(item => item.notApplicable).map(item => item.sourceField);
  return {
    profile: existing?.profile ?? 'source-backed-support-reducer', runtimeSupportId: id,
    sourceEffectId: row.effectId, sourcePath: row.source, metadataId: row.metadataId,
    secondarySupportId: POB_SUPPORT_SECONDARY[row.effectId]?.effectId ?? null,
    grantedActiveId: source.phaseStatus === 'in-scope' && !POB_SUPPORT_SECONDARY[row.effectId]
      ? row.sourceFields.secondaryEffectId ?? null : null,
    runtimeConsumer: existing?.runtimeConsumer ?? supportBonusProfile.runtimeConsumer,
    requiresGroupResolution: Boolean(POB_SUPPORT_SECONDARY[row.effectId]),
    evidenceScope: 'support-side settlement; shared engine and persistence require separate evidence',
    qualificationConsumer: supportBonusProfile.qualificationConsumer,
    sourceReducer, loadoutConsumer, costConsumer, reservationConsumer, groupConsumer, settlementConsumers, consumers,
    behaviorTests: [example, ...additionalTests, ...(existing?.behaviorTests ?? [])],
    adaptation: {
      sourceRule: row.sourceFields.skill.description,
      settlement: 'Apply eligible source modifiers once to each active instance. ' + targets.join(', '),
      observable: targets,
      difference: row.effectId === 'SupportBloodsoakedBanner'
        ? 'All three Banner hosts are user-deferred. The support pulse can be resolved only with an explicit banner context.'
        : boundaries.length ? 'Single monster encounter omits ' + boundaries.join(', ')
        : 'Target selection uses the current encounter enemy. Each hit keeps its own resolution.',
    },
  };
}

const profiles = {};
const consumersByEffect = {};
for (const row of POB_SUPPORT_GEMS) {
  if (row.phaseStatus !== 'in-scope') continue;
  const profile = runtimeProfile(row);
  consumersByEffect[row.effectId] = profile;
  const canonical = sourceProfiles.get(row.effectId).id;
  for (const id of [row.id, profile.runtimeSupportId, canonical]) profiles[id] = profile;
}
export const POB_SUPPORT_RUNTIME_PROFILES = Object.freeze(profiles);

// One entry per in-scope source effect, independent of project ID aliases.
export const POB_SUPPORT_CONSUMERS = Object.freeze(consumersByEffect);
