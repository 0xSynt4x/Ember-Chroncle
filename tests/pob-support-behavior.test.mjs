import test from 'node:test';
import assert from 'node:assert/strict';
import {POB_SUPPORT_GEMS} from '../src/data/pob-support-gem-catalog.mjs';
import {DAMAGE_BASE, DAMAGE_INCREMENT, GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {pobLinkedSupportBonuses, pobSupportRuntimeEffect} from '../src/skills/pob-support-runtime.mjs';
import {POB_SUPPORT_RUNTIME_PROFILES} from '../src/skills/pob-support-runtime-profiles.mjs';
import {pobSupportCostInfo} from '../src/skills/pob-support-cost.mjs';
import {isWiredGemId} from '../src/skills/gem-scope.mjs';

const context = {
  inspirationCharges: 2, leechingLife: true, leechingMana: true, bleeding: true, powerCharges: 2,
  enduranceCharges: 2, dead: true, frenzyCharges: 2, chilled: true, innervated: true, burning: true,
  momentum: 2, arcaneSurge: true, channelling: true, fullEnergyShield: true, leechingEnergyShield: true,
  intensity: 1, elusive: true, unreservedMana: 100, lowestResonance: 25, lowLife: true, maxLife: 1000,
  lifetap: true, enemyLowLife: true, manaCost: 5, trauma: 2, consumedCorpseRecently: true,
  exertingWarcries: 2, ward: 200, keystones: 2, minionCount: 1, placedMs: 2000, disgorge: true,
  fortificationConsumed: 6, reservedMana: 100, permanentMinions: 2, lowestUnholyResonance: 30,
  overloadedIntensity: 1, channelMs: 2000, recentAttackCrits: 2, strength: 100, recentIgnites: 2,
  rage: 10, pointBlankMore: 1.3, oneHandMeleeDamage: {physical: {min: 100, max: 200}},
};

// Independent expected output values at Q20. The chosen level is explicit so
// that Empower, Enhance and Enlighten exercise a nonzero native modifier.
const examples = {
  SupportAddedFireDamage: [1, {'physicalToFire': 0.25, 'increased.fire': 0.1}],
  SupportFasterAttacks: [1, {'attackSpeed': .35}],
  SupportGreaterMultipleProjectiles: [1, {'additionalProjectiles': 4, 'projectileMore': 0.65, 'increased.projectile': 0.1}],
  SupportLesserMultipleProjectiles: [1, {'additionalProjectiles': 2, 'projectileMore': 0.85, 'increased.projectile': 0.1}],
  SupportFasterProjectiles: [1, {'projectileSpeedPct': 0.6, 'increased.projectile': 0.2}],
  SupportAddedColdDamage: [1, {'addedCold.min': 4, 'addedCold.max': 6, 'increased.cold': 0.1}],
  SupportAdditionalAccuracy: [1, {'accuracy': 74, 'accuracyPct': 0.2}],
  SupportIncreasedAreaOfEffect: [1, {'areaOfEffectPct': 0.3, 'increased.area': 0.1}],
  SupportAddedLightningDamage: [1, {'addedLightning.min': 0, 'addedLightning.max': 8, 'increased.lightning': 0.1}],
  SupportInspiration: [1, {'cost.manaMore': 0.75, 'more.elemental': 1.06, 'inspiration.threshold': 122, 'crit': 0.12, 'inspiration.chance': 1}],
  SupportIncreasedCriticalStrikes: [1, {'baseCritChance': 0.02, 'crit': 0.8}],
  SupportIncreasedCriticalDamage: [1, {'multi': 1.1}],
  SupportKnockback: [1, {'knockback.chance': 0.35, 'knockback.distancePct': 0.5}],
  SupportLifeLeech: [1, {'lifeLeech': 0.02, 'increased.all': 0.1}],
  SupportManaLeech: [1, {'manaLeech': 0.02, 'increased.all': 0.1}],
  SupportAddedChaosDamage: [1, {'addedChaos.min': 18, 'addedChaos.max': 26, 'increased.chaos': 0.1}],
  SupportStun: [1, {'stun.thresholdReduction': 0.3, 'stun.durationPct': 0.3}],
  SupportPierce: [1, {'projectiles.pierce': 2, 'projectileMore': 1, 'increased.projectile': 0.1}],
  SupportTrap: [1, {'trap.durationMs': 4000, 'trap.damageMore': 0.8, 'trap.throwSpeedPct': 0.1, 'trap.enabled': 1, 'requiresRangedAttack': 1}],
  SupportMeleePhysicalDamage: [1, {'bleedPhysicalMore': 1.3, 'speed': 0.9, 'more.physical': 1.3, 'increased.physical': 0.1, 'poisonPhysicalMore': 1.3, 'meleePhysicalIncreased': 0.1}],
  SupportItemQuantity: [1, {'drops.quantity': 0.24}],
  SupportItemRarity: [1, {'drops.rarity': 0.5}],
  SupportFasterCasting: [1, {'castSpeed': .3}],
  SupportConcentratedEffect: [1, {'areaDamageMore': 1.25, 'areaOfEffectMore': 0.7, 'increased.area': 0.1}],
  SupportMinionDamage: [1, {'minionSupport.damageMore': 1.25, 'minionSupport.lifeMore': 0.75, 'minionSupport.damagePct': 0.1}],
  SupportMoreDuration: [1, {'durationIncreased': 0.55}],
  SupportColdToFire: [1, {'extraColdFire': 0.1, 'coldToFire': 0.5, 'increased.cold': 0.1}],
  SupportCombustion: [1, {'igniteChance': 0.25, 'combustionFireResist': -0.1, 'more.fire': 1.1, 'increased.fire': 0.1}],
  SupportMinionSpeed: [1, {'minionSupport.movementSpeed': 0.35, 'minionSupport.attackSpeed': 0.25, 'minionSupport.castSpeed': 0.25}],
  SupportMinionLife: [1, {'minionSupport.lifeMore': 1.3, 'minionSupport.lifePct': 0.15}],
  SupportElementalDamageWithAttacks: [1, {'more.elemental': 1.2, 'increased.elemental': 0.1}],
  SupportBloodlust: [1, {'more.physical': 1.25, 'cannotBleed': 1, 'increased.melee': 0.1}],
  SupportLifeGainOnHit: [1, {'lifeOnHit': 16}],
  SupportElementalProliferation: [1, {'proliferation.elementalRadius': 12, 'shockChance': 0.2, 'elementalAilmentDurationPct': 0.1, 'freezeChance': 0.2, 'igniteChance': 0.2}],
  SupportArrogance: [1, {'aura.effectPct': 0.15, 'cost.reserveLife': 1}],
  SupportCullingStrike: [1, {'culling': 0.1, 'increased.all': 0.1}],
  SupportPointBlank: [1, {'projectileMore': 1.3, 'increased.projectile': 0.1, 'projectiles.pointBlank': 1}],
  SupportIronGrip: [1, {'increased.physical': 0.2, 'increased.projectile': 0.1, 'projectiles.ironGrip': 1}],
  SupportIronWill: [1, {'increased.spell': 0.3, 'ironWill': 1}],
  SupportDamageOnFullLife: [1, {'fullLifeMore': 1.2, 'increased.all': 0.1}],
  SupportSpellTotem: [1, {'totem.damageMore': 0.51, 'totem.castSpeedMore': 0.6, 'totem.level': 8, 'totem.enabled': 1, 'totem.placementSpeedPct': 0.2, 'totem.durationMs': 8000}],
  SupportBlastchainMine: [1, {'mine.damageMore': 0.41, 'mine.detonationMs': 250, 'mine.enabled': 1, 'requiresRangedAttack': 1, 'cost.mineReservation': 1, 'mine.durationMs': 5000, 'mine.damagePerDetonation': 0.05}],
  SupportChanceToFlee: [1, {'fleeChance': 0.45}],
  SupportBlind: [1, {'blind.chance': 0.1, 'blind.durationPct': 0.2}],
  SupportBallistaTotem: [1, {'totem.extraBallistas': 2, 'totem.attackSpeedMore': 0.5, 'totem.damageMore': 0.68, 'totem.level': 8, 'totem.enabled': 1, 'requiresRangedAttack': 1, 'totem.ballista': 1, 'totem.placementSpeedPct': 0.2, 'totem.durationMs': 8000}],
  SupportFirePenetration: [1, {'penetration.fire': 0.2, 'increased.fire': 0.1}],
  SupportColdPenetration: [1, {'penetration.cold': 0.2, 'increased.cold': 0.1}],
  SupportLightningPenetration: [1, {'penetration.lightning': 0.2, 'increased.lightning': 0.1}],
  SupportElementalPenetration: [1, {'penetration.fire': 0.14, 'penetration.cold': 0.14, 'penetration.lightning': 0.14, 'increased.elemental': 0.1}],
  SupportChain: [1, {'projectiles.chains': 2, 'hitMore': 0.7, 'projectiles.chainRangePct': 0.1}],
  SupportFork: [1, {'projectiles.fork': 1, 'projectileMore': 0.9, 'increased.projectile': 0.1}],
  SupportReturningProjectiles: [1, {'projectiles.returnMore': 0.3, 'projectiles.returnPierces': 1, 'projectiles.returning': 1, 'projectileSpeedPct': 0.1}],
  SupportMultistrike: [1, {'repeat': 3, 'repeatMultipliers.2': 1.008, 'speed': 1.35, 'repeats.damageMore': 0.7, 'increased.physical': 0.1, 'repeats.count': 2, 'repeats.first': 0.22, 'repeats.second': 0.44}],
  SupportSpellEcho: [1, {'repeat': 2, 'speed': 1.4, 'increased.spell': 0.1, 'repeats.count': 1, 'repeats.damageMore': 0.9}],
  SupportMeleeSplash: [1, {'splash.damageMore': 0.5, 'areaOfEffectPct': 0.1, 'splash.areaMore': 1, 'splash.enabled': 1}],
  SupportPowerChargeOnCritical: [1, {'charges.onCritPower': 0.35, 'damage': 1.08}],
  SupportBurningDamage: [1, {'igniteMore': 1.2, 'increased.ignite': 0.1}],
  SupportElementalArmy: [1, {'minionSupport.maximumElementalResistance': 0.02, 'minionSupport.exposureOnHitChance': 1, 'minionSupport.elementalResistance': 0.19, 'minionSupport.elementalDamageMore': 1.1}],
  SupportHextouch: [1, {'trigger.hexOnHit': 1}],
  SupportCastOnCriticalStrike: [1, {'trigger.spellOnAttackCrit': 1, 'crit': 0.2}],
  SupportCastOnMeleeKill: [1, {'trigger.spellOnMeleeKill': 1, 'increased.attack': 0.1}],
  SupportMultipleTraps: [1, {'trap.additional': 2, 'trap.damageMore': 0.42, 'trap.radiusPct': 0.2, 'trap.extraLimit': 3, 'deploymentFlags': 2}],
  SupportEmpower: [3, {'activeGemLevel': 2, 'localGemXpPct': 1}],
  SupportEnduranceChargeOnMeleeStun: [1, {'damage': 1.08, 'charges.onMeleeStunEndurance': 1, 'stun.thresholdReduction': 0, 'stun.durationPct': 0.2}],
  SupportSlowerProjectiles: [1, {'projectiles.speedMore': 0.8, 'projectileMore': 1.1, 'increased.projectile': 0.1}],
  SupportLessDuration: [1, {'durationMore': 0.5, 'damage': 1.1}],
  SupportCastOnDeath: [1, {'trigger.onDeath': 1, 'cost.free': 1, 'damage': 1, 'trigger.only': 1, 'trigger.deathOnly': 1, 'areaOfEffectPct': 0.6}],
  SupportCastWhenDamageTaken: [1, {'trigger.damageThreshold': 528, 'damage': 0.35, 'trigger.maxLevelRequirement': 38, 'cooldownSeconds': 0.25, 'trigger.only': 1, 'trigger.onDamageTaken': 1}],
  SupportCastWhenStunned: [1, {'trigger.onStun': 0.5, 'cooldownSeconds': 0.25, 'trigger.only': 1}],
  SupportEnhance: [3, {'activeGemQuality': 16, 'localGemXpPct': 1}],
  SupportViciousProjectiles: [1, {'dotTyped.chaos': 1.3, 'speed': 0.9, 'more.physical': 1.3, 'dotTyped.physical': 1.3, 'increased.physical': 0.1}],
  SupportEnlighten: [3, {'cost.multiplier': 0.92, 'localGemXpPct': 1}],
  SupportBlockChanceReduction: [1, {'block.attackReduction': 0.15, 'block.spellReduction': 0.1, 'block.overpoweredMs': 4000, 'block.overpoweredReduction': 0.05}],
  SupportGenerosity: [1, {'aura.alliesOnly': 1, 'aura.nonCurseEffectPct': 0.2, 'aura.areaPct': 0.4}],
  SupportPhysicalToLightning: [1, {'extraPhysLightning': 0.1, 'physicalToLightning': 0.5, 'increased.physical': 0.1}],
  SupportBlasphemy: [1, {'cost.manaReservationPercent': 35, 'curse.effectPct': 0.1, 'curse.areaPct': 0, 'cooldownSeconds': 1.2, 'curse.aura': 1, 'instant': 1}],
  SupportFortify: [1, {'fortify': 1, 'increased.attack': 0.1, 'more.melee': 1.1, 'meleeAilmentMore': 1.1}],
  SupportIceBite: [1, {'addedCold.min': 12, 'addedCold.max': 18, 'charges.onFrozenKillFrenzy': 0.5, 'increased.vsFrozen': 0.2, 'freezeChance': 0.15}],
  SupportHypothermia: [1, {'freezeChance': 0.2, 'dotTyped.cold': 1.2, 'chilledMore': 1.2}],
  SupportInnervate: [1, {'innervate.durationMs': 8000, 'addedLightning.max': 46, 'addedLightning.min': 3, 'innervate.onShockedKill': 1, 'shockChance': 0.2}],
  SupportTrapAndMineDamage: [1, {'deploymentDamageMore': 1.3, 'mine.throwSpeedMore': 0.9, 'increased.all': 0.1, 'trap.throwSpeedMore': 0.9}],
  SupportCriticalStrikeAffliction: [1, {'criticalAilmentDotMultiplier': 0.8}],
  SupportVoidManipulation: [1, {'more.chaos': 1.2, 'voidManip': 1, 'noElementalDamage': 1, 'increased.chaos': 0.1}],
  SupportControlledDestruction: [1, {'more.spell': 1.25, 'critMore': 0.2, 'increased.spell': 0.1}],
  SupportSwiftAffliction: [1, {'dotMore': 1.25, 'ailmentDurationMore': 0.75, 'increased.dot': 0.1, 'durationMore': 0.75}],
  SupportClusterTraps: [1, {'trap.extraLimit': 5, 'trap.damageMore': 0.39, 'trap.damagePct': 0.1, 'trap.additional': 2, 'deploymentFlags': 1}],
  SupportElementalFocus: [1, {'more.elemental': 1.2, 'elementalFocus': 1, 'increased.elemental': 0.1}],
  SupportMinefield: [1, {'mine.additional': 4, 'mine.throwSpeedMore': 0.45, 'mine.throwSpeedPct': 0.1, 'mine.extraLimit': 3, 'deploymentFlags': 8}],
  SupportAdvancedTraps: [1, {'trap.cooldownRecoveryPct': 0.5, 'trap.throwSpeedPct': 0.15, 'trap.damagePct': 0.1, 'deploymentFlags': 16}],
  SupportCastWhileChannelling: [1, {'trigger.channelIntervalMs': 450, 'increased.channel': 0.1}],
  SupportIgniteProliferation: [1, {'proliferation.igniteRadius': 14, 'igniteMore': 1.15, 'increased.fire': 0.1}],
  SupportChanceToBleed: [1, {'bleedChance': 0.25, 'bleedMore': 1, 'increased.bleed': 0.1}],
  SupportChanceToPoison: [1, {'poisonChance': 0.4, 'addedChaos.max': 2, 'addedChaos.min': 1, 'increased.poison': 0.1}],
  SupportDeadlyAilments: [1, {'hitMore': 0.2, 'ailmentMore': 1.3, 'increased.dot': 0.1}],
  SupportDecay: [1, {'decayDps': 120, 'increased.chaos': 0.1}],
  SupportEfficacy: [1, {'dotMore': 1.15, 'durationIncreased': 0.15, 'increased.dot': 0.1}],
  SupportVileToxins: [1, {'poisonHitStackLimit': 5, 'poisonHitMorePerStack': 0.05, 'poisonMore': 1.1, 'increased.poison': 0.2}],
  SupportMaim: [1, {'maim.chance': 0.3, 'maim.physicalTakenPct': 0.1, 'more.physical': 1.1}],
  SupportImmolate: [1, {'addedFire.min': 42, 'addedFire.max': 63, 'increased.fire': 0.1}],
  SupportUnboundAilments: [1, {'ailmentDurationIncreased': 0.45, 'nonDamagingAilmentEffect': 0.35, 'ailmentMore': 1.1}],
  SupportBrutality: [1, {'brutality': 1, 'more.physical': 1.25, 'noElementalDamage': 1, 'increased.physical': 0.1, 'ailmentPhysicalMore': 1.25}],
  SupportRuthless: [1, {'ruthlessPeriod': 3, 'ruthless': 0.7, 'ruthlessAilment': 0.7, 'increased.attack': 0.1, 'ruthlessStunMs': 800}],
  SupportMomentum: [1, {'attackSpeed': .3, 'momentum.durationMs': 2000, 'momentum.limit': 3, 'momentum.intervalMs': 700, 'momentum.perAttack': 1, 'momentum.movementPerStack': 0.15}],
  SupportArcaneSurge: [1, {'more.spell': 1.21, 'arcaneSurge.threshold': 15, 'increased.spell': 0.1, 'arcaneSurge.durationMs': 4000, 'manaRegenPct': 0.3}],
  SupportInfusedChannelling: [1, {'damage': 1.265, 'hitTakenMore': 0.92}],
  SupportVolley: [1, {'additionalProjectiles': 2, 'projectileMore': 0.88, 'increased.projectile': 0.2}],
  SupportSpellCascade: [1, {'cascade.perSide': 1, 'damage': 0.6, 'areaOfEffectMore': 0.75, 'areaOfEffectPct': 0.425}], // (1+.1+.8)*.75-1
  SupportAncestralCall: [1, {'spiritStrikes': 2, 'damage': 0.81, 'increased.melee': 0.1}],
  SupportSummonPhantasm: [1, {'minionSupport.phantasm.killChance': 0.6, 'minionSupport.phantasm.limit': 5, 'minionSupport.phantasm.physicalDamageMinPerActive': 2, 'minionSupport.phantasm.physicalDamageMaxPerActive': 3, 'minionSupport.phantasm.ownsGhosts': 1, 'minionSupport.phantasm.durationMs': 15000, 'minionSupport.phantasm.rareUniqueHitChance': 0.2}],
  SupportMirageArcher: [1, {'mirage.damageMore': 0.6, 'mirage.attackSpeedMore': 0.4, 'mirage.enabled': 1, 'mirage.onHit': 1, 'requiresBow': 1, 'increased.attack': 0.1, 'mirage.durationMs': 4000}],
  SupportChargedTraps: [1, {'trap.throwSpeedPct': 0.2, 'multi': 0.3, 'charges.onTrapPower': 0.2, 'charges.onTrapFrenzy': 0.2, 'trap.damagePct': 0.1}],
  SupportChargedMines: [1, {'mine.throwSpeedPct': 0.2, 'crit': 0.5, 'charges.onMineFrenzy': 0.2, 'charges.onMinePower': 0.2, 'mine.damagePct': 0.1}],
  SupportWitheringTouch: [1, {'extraPhysChaos': 0.1, 'wither.chance': 0.25, 'increased.chaos': 0.1, 'wither.durationMs': 2000}],
  SupportBonechill: [1, {'chillEffectPct': 0.25, 'more.cold': 1.05, 'bonechill.hits': 1, 'bonechill.areas': 1, 'chill.durationPct': 0.2}],
  SupportMultipleTotems: [1, {'totem.double': 1, 'totem.extraLimit': 2, 'totem.damageMore': 0.6, 'totem.placementSpeedPct': 0.2}],
  SupportEnergyLeech: [1, {'energyShieldLeech': 0.015, 'damage': 1.265, 'increased.all': 0.1}],
  SupportIntensify: [1, {'areaDamageMore': 1.1, 'areaOfEffectMore': 0.85, 'areaOfEffectPct': 0.105, 'increased.area': 0.1}],
  SupportUnleash: [1, {'seals.intervalMs': 900, 'seals.limit': 3, 'seals.damageMore': 0.5, 'increased.spell': 0.1}],
  SupportCloseCombat: [1, {'more.melee': 1.25, 'combatRush.travelSpeedMore': 1.2, 'combatRush.enabled': 1, 'increased.melee': 0.1, 'combatRush.durationMs': 2000}],
  SupportShockwave: [1, {'trigger.shockwave': 1, 'increased.melee': 0.1}],
  SupportImpale: [1, {'impale.effectPct': 0.1, 'impale.chance': 0.6}],
  SupportPulverise: [1, {'areaDamageMore': 1.35, 'speed': 0.85, 'areaOfEffectPct': 0.25}],
  SupportRage: [1, {'rageOnHit': 1, 'rageOnHitCooldownMs': 400, 'increased.attack': 0.1}],
  SupportFeedingFrenzy: [1, {'minionSupport.feedingFrenzy.chanceOnHit': 0.25, 'minionSupport.feedingFrenzy.durationMs': 5000, 'minionSupport.feedingFrenzy.largerAggroRadius': 1, 'minionSupport.feedingFrenzy.movementSpeed': 0.1}],
  SupportPredator: [1, {'minionSupport.predator.focusedTargetDamageMore': 1.15, 'minionSupport.damageMore': 1.06, 'minionSupport.predator.focusCurrentTarget': 1, 'minionSupport.damagePct': 0.1}],
  SupportNightblade: [1, {'baseCritChance': 0.007, 'multi': 1, 'elusive.effectPct': 0, 'elusive.nightblade': 1, 'crit': 0.2, 'elusive.onCritChance': 1}],
  SupportMeatShield: [1, {'minionSupport.meatShield.damageTakenMore': 0.85, 'minionSupport.meatShield.tauntChance': 0.2, 'minionSupport.meatShield.nearbyDamageMore': 1.2, 'minionSupport.movementSpeed': 0.1, 'minionSupport.meatShield.defensive': 1}],
  SupportHighImpactMine: [1, {'mine.doubleDamagePerMine': 0.02, 'mine.durationMs': 5000, 'mine.damageMore': 0.44, 'mine.enabled': 1, 'requiresRangedAttack': 1, 'cost.mineReservation': 1, 'mine.detonationMs': 250}],
  SupportInfernalLegion: [1, {'minionSupport.infernalLegion.areaFireDamagePerSecond': 15.45, 'minionSupport.infernalLegion.selfBurnLifePerSecond': 0.4, 'minionSupport.infernalLegion.burningRadiusBonus': 0, 'minionSupport.infernalLegion.fireDamageTakenPct': -0.2}],
  SupportSwiftAssembly: [1, {'assembly.one': 0.09, 'assembly.two': 0.06, 'assembly.three': 0.03, 'mine.throwSpeedPct': 0.1, 'trap.throwSpeedPct': 0.1, 'deploymentFlags': 4}],
  SupportArrowNova: [1, {'projectiles.nova': 1, 'additionalProjectiles': 4, 'projectileMore': 0.7, 'projectiles.rain': 1, 'increased.projectile': 0.1}],
  SupportBarrage: [1, {'projectiles.attackTimePerProjectile': 0.05, 'additionalProjectiles': 3, 'damage': 0.32, 'projectiles.barrage': 1, 'increased.projectile': 0.1, 'projectiles.throwTimePerProjectile': 0.05}],
  SupportGreaterVolley: [1, {'increased.projectile': 0.2, 'projectileMore': 0.7, 'additionalProjectiles': 4}],
  SupportArchmage: [1, {'addedLightning.min': 1, 'cost.unreservedManaPct': 0.05, 'cost.manaMore': 0.9, 'addedLightning.max': 15}],
  SupportSecondWind: [1, {'cooldownRecoveryPct': -0.19, 'extraCooldownUses': 1}],
  SupportFistofWar: [1, {'fist.damageMore': 1.7, 'fist.intervalMs': 2500, 'fist.areaPct': 0.4, 'areaOfEffectPct': 0.1, 'fist.limit': 1}],
  SupportSwiftbrand: [1, {'brand.activationMore': 1.3, 'brand.attachedDurationMore': 0.35, 'brand.detachedDurationMore': 0.35, 'brand.frequencyPct': 0.05}],
  SupportUrgentOrders: [1, {'warcry.speedPct': 0.6}],
  SupportImpendingDoom: [1, {'trigger.onHexEnd': 1}],
  SupportPinpoint: [1, {'additionalProjectiles': 2, 'projectileMore': 0.9, 'increased.projectile': 0.1}],
  SupportTrinity: [1, {'penetration.fire': 0.07, 'more.elemental': 1.15, 'trinity': 1, 'increased.elemental': 0.1, 'penetration.cold': 0.07, 'penetration.lightning': 0.07}],
  SupportBloodthirst: [1, {'addedPhysical.max': 20, 'increased.all': 0.2, 'damage': 1, 'addedPhysical.min': 20}],
  SupportCruelty: [1, {'cruelty.durationMs': 4000, 'hitMore': 1.15, 'cruelty.effectPct': 0.05, 'cruelty.onHit': 1, 'cruelty.enabled': 1}],
  SupportLifetap: [1, {'lifetap.durationMs': 4000, 'cost.payLife': 1, 'damage': 1.1, 'lifetap.threshold': 23}],
  SupportEarthbreaker: [1, {'totem.durationMs': 12000, 'totem.attackSpeedMore': 0.7, 'totem.level': 8, 'totem.damageMore': 0.81, 'totem.enabled': 1, 'totem.ignoreDistance': 1, 'totem.ancestor': 1, 'totem.damagePct': 0.1, 'totem.placementSpeedPct': 0.5, 'totem.ownerAreaPct': 0.1}],
  SupportFocusedBallista: [1, {'totem.requiresOwnerAttack': 1, 'totem.attackSpeedMore': 1.25, 'totem.damageMore': 1, 'totem.placementSpeedPct': 0.4, 'totem.damagePct': 0.1}],
  SupportBehead: [1, {'damage': 1.3, 'behead.stolenDurationMs': 20000, 'meleeRange': 4, 'behead.refreshChance': 0.2}],
  SupportDivineBlessing: [1, {'aura.durationMs': 9000, 'cost.flatAfterMultiplier': 90, 'aura.effectPct': 0.15, 'aura.blessing': 1, 'castTimeMs': 500}],
  SupportMarkOnHit: [1, {'curse.markEffectPct': -0.25, 'cooldownSeconds': 4, 'trigger.onRareAttackHit': 1}],
  SupportEternalBlessing: [1, {'cost.noReservation': 1, 'aura.disablesOtherManaReservations': 1, 'aura.effectPct': 0.05, 'aura.blessing': 1}],
  SupportOvercharge: [1, {'shockDamageMore': 6, 'damage': 0.75, 'shockDurationPct': 0.3, 'shockChance': 0.5}],
  SupportCursedGround: [1, {'curse.groundDurationMs': 15000, 'curse.areaPct': 0.1}],
  SupportHexBloom: [1, {'curse.transferCount': 1, 'curse.transferRangePct': 0.04}],
  SupportManaforgedArrows: [1, {'trigger.manaThresholdFactor': 3, 'damage': 0.63, 'cooldownSeconds': 0.5, 'storedUses': 1, 'cooldownRecoveryPct': 0.1, 'trigger.manaforged': 1}],
  SupportPrismaticBurst: [1, {'trigger.prismaticBurst': 1}],
  SupportTrauma: [1, {'trauma.selfDamagePerStack': 13, 'addedPhysical.max': 6, 'addedPhysical.min': 4, 'stun.durationPct': 0.1, 'trauma.durationMs': 5000, 'stun.thresholdReduction': 0.1}],
  SupportSpellblade: [1, {'spellblade': 0.4, 'addedPhysical.min': 40, 'increased.spell': 0.1}],
  SupportDevour: [1, {'devour.life': 24, 'devour.mana': 10, 'increased.all': 0.8}],
  SupportFreshMeat: [1, {'minionSupport.freshMeat.criticalStrikeChancePctPoints': 2, 'minionSupport.freshMeat.maxDurationMs': 10000, 'minionSupport.freshMeat.criticalStrikeMultiplierPct': 50, 'minionSupport.criticalStrikeChancePct': 0.2, 'minionSupport.freshMeat.durationPctOfSummonDuration': 0.1}],
  SupportFlamewood: [1, {'trigger.onTotemHit': 1, 'totem.lifePct': 0.1}],
  SupportCorruptingCry: [1, {'corruptingCry.warcryStacks': 4, 'corruptingCry.dps': 52.733333333333334, 'corruptingCry.exertedStacks': 1, 'cost.payLife': 1, 'areaOfEffectPct': -0.1, 'corruptingCry.durationMs': 2000}],
  SupportGuardiansBlessing: [1, {'aura.requiresGuardian': 1, 'aura.effectPct': -0.25, 'aura.blessing': 1, 'cost.noReservation': 1}],
  SupportSacrifice: [1, {'cost.sacrificeLifePct': 0.2, 'sacrificeAsChaos': 0.35, 'increased.chaos': 0.1}],
  SupportLocusMine: [1, {'mine.additional': 2, 'projectiles.countMore': 0.7, 'mine.damageMore': 0.7, 'mine.arc': 1, 'mine.targetsOwner': 1, 'mine.enabled': 1, 'requiresRangedAttack': 1, 'cost.mineReservation': 1, 'projectiles.minimumOne': 1, 'mine.throwSpeedPct': 0.1, 'mine.durationMs': 5000, 'mine.minimumDistance': 30, 'mine.detonationMs': 250}],
  SupportSadism: [1, {'ailmentRate': 1.6, 'ailmentDurationMore': 0.3, 'increased.dot': 0.1}],
  SupportControlledBlaze: [1, {'igniteMore': 1.2, 'damage': 0.94, 'blaze.ignitePerStack': 0.1, 'blaze.damagePerStack': -0.03, 'blaze.maximum': 2.3, 'blaze.minimum': -0.69, 'igniteChance': 0.2}],
  SupportVolatility: [1, {'minimumAttackMore': 0.5, 'maximumAttackMore': 1.3, 'increased.all': 0.1}],
  SupportSacredWisps: [1, {'wispDamageMore': 0.4, 'trigger.wisps': 1, 'increased.attack': 0.1}],
  SupportOverexertion: [1, {'damage': 1.254, 'increased.attack': 0.2}],
  SupportRupture: [1, {'rupture.damageTakenMore': 1.2, 'rupture.timeMore': 1.25, 'rupture.onCritBleed': 1, 'crit': 0.2}],
  SupportGreaterSpellCascade: [1, {'cascade.sideways': 1, 'damage': 0.7, 'areaOfEffectMore': 0.7, 'areaOfEffectPct': 0.89, 'cascade.perSide': 1}], // (1+.1+1.6)*.7-1
  SupportEclipse: [1, {'activeGemLevel': 1, 'activeGemQuality': 4, 'localGemXpPct': 1}],
  SupportInvertTheRules: [1, {'invertResistanceChance': 0.35, 'increased.elemental': 0.1}],
  SupportCastOnWardBreak: [1, {'more.spell': 0.7, 'cooldownRecoveryPct': 0.1, 'cooldownSeconds': 1, 'storedUses': 1, 'trigger.only': 1, 'increased.spell': 0.1, 'trigger.onWardBreak': 1}],
  SupportGreaterSpellEcho: [1, {'repeat': 3, 'repeatMultipliers.2': 1.2, 'repeats.spellDamagePerRepeat': 0.1, 'repeats.areaPerRepeat': 0.2, 'speed': 1.56, 'increased.spell': 0.1, 'repeats.count': 2}],
  SupportMachinations: [1, {'extraPhysChaos': 0.12, 'cost.increased': 0.2, 'increased.chaos': 0.1}],
  SupportPyre: [1, {'trigger.pyre': 0.5}],
  SupportBonespire: [1, {'trigger.bonespire': 1}],
  SupportFoulgrasp: [1, {'trigger.foulgrasp': 1, 'sigilLimit': 2}],
  SupportHiveborn: [1, {'trigger.hiveborn': 1}],
  SupportScornfulHerald: [1, {'baseCritChance': 0.08, 'aura.noHeraldBuff': 1, 'multi': 0.1}],
  SupportCullTheWeak: [1, {'commonCull': 0.3, 'cullRecovery': 0.02}],
  SupportGreaterAncestralCall: [1, {'spiritStrikes': 3, 'extraTargetRangePct': 0.2, 'increased.melee': 0.1}],
  SupportFissure: [1, {'trigger.fissure': 1}],
  SupportHextoad: [1, {'trigger.hextoadIntervalMs': 1000, 'curse.groundDurationMs': 10000, 'curse.areaPct': 0.1}],
  SupportHexpass: [1, {'curse.ignoreHexproofChance': 1, 'curse.disablesCrit': 1, 'curse.areaPct': -0.3, 'curse.durationPct': 0.1}],
  SupportGreaterFork: [1, {'projectiles.additionalForks': 1, 'projectiles.extraForkChance': 0.3, 'projectiles.fork': 1, 'increased.projectile': 0.1}],
  SupportGreaterChain: [1, {'projectiles.chains': 1, 'projectiles.chainMore': 1.5, 'projectiles.chainRangePct': 0.1}],
  SupportLethalDose: [1, {'poisonMore': 0.6, 'extraPoisons': 2, 'increased.poison': 0.1}],
  SupportCompanionship: [1, {'minionSupport.damageRedirect': 0.15, 'minionSupport.damageTakenMore': 0.76, 'minionSupport.lifePct': 0.2}],
  SupportDivineSentinel: [1, {'minionSupport.divineSentinel.areaOfEffectPct': 30, 'minionSupport.divineSentinel.auraPool.length': 6, 'minionSupport.divineSentinel.randomAura': 1, 'minionSupport.lifePct': 0.1}],
  SupportAnnhilation: [1, {'explosionChance': 0.3}],
  SupportInvention: [1, {'deploymentDamageMore': 1.28, 'areaOfEffectPct': 0.28, 'trap.durationPct': 0.2, 'mine.durationPct': 0.2}],
  SupportGreaterKineticInstability: [1, {'trigger.instabilityCrit': 1, 'increased.attack': 0.1}],
  SupportCooldownRecovery: [1, {'cooldownRecoveryPct': 0.35}],
  SupportVoidShockwave: [1, {'trigger.shockwave': 1, 'increased.melee': 0.1}],
  SupportEldritchBlasphemy: [1, {'curse.madnessSeconds': 5, 'cost.manaReservationPercent': 35, 'curse.areaPct': 1, 'cooldownSeconds': 1.2, 'storedUses': 1, 'curse.aura': 1, 'instant': 1, 'curse.effectMore': 0.75}],
  SupportGluttony: [1, {'additionalProjectiles': 5, 'wildshards.threshold': 10, 'increased.projectile': 0.1, 'wildshards.perCast': 1, 'wildshards.durationMs': 4000}],
  SupportOverheat: [1, {'ailmentMore': 1.12, 'ailmentDurationIncreased': 0.1}],
  SupportGreaterMultistrike: [1, {'repeat': 4, 'repeatMultipliers.3': 1.328, 'speed': 1.4, 'increased.melee': 0.1, 'repeats.count': 3, 'repeats.first': 0.22, 'repeats.second': 0.44, 'repeats.third': 0.66, 'repeats.damageMore': 0.8}],
  SupportCongregation: [1, {'minionSupport.countMore': 1.3, 'minionSupport.movementSpeed': 0.1}],
  SupportFrostmage: [1, {'addedCold.max': 22, 'cost.reservedManaPct': 0.05, 'increased.spell': 0.1, 'addedCold.min': 22}],
  SupportGreaterDevour: [1, {'devour.life': 400, 'devour.soulChancePerPower': 0.03, 'devour.mana': 40}],
  SupportGreaterUnleash: [1, {'seals.intervalMs': 700, 'seals.limit': 4, 'seals.damageMore': 0.75, 'increased.spell': 0.1}],
  SupportPacifism: [1, {'cannotKillWithHits': 1, 'fleeChance': 0.2}],
  SupportBloodsoakedBanner: [1, {'banner.dpsPerValour': 20.916666666666668, 'banner.intervalMs': 1000, 'cost.payLife': 1, 'areaOfEffectPct': 0.1, 'banner.durationMs': 8000}],
  SupportMinionPact: [1, {'addedPhysical.min': 34, 'addedPhysical.max': 50, 'increased.spell': 0.1}],
  SupportUnholyTrinity: [1, {'damage': 1.18, 'ignorePhysicalReductionChance': 0.5, 'ignoreLightningChaosResistanceChance': 0.5, 'unholyTrinity': 1, 'increased.all': 0.1}],
  SupportOverloadedIntensity: [1, {'baseCritChance': 0.01, 'multi': 0.4, 'increased.spell': 0.1, 'overloadDurationMs': 10000}],
  SupportTransfusion: [1, {'transfusionThreshold': 200, 'cost.lifeIncreased': 0.1, 'cost.payLife': 1}],
  SupportCrustaceousGrasp: [1, {'shockFromChill': 1, 'chillFromShock': 1, 'chillEffectPct': 0.2, 'shockEffectPct': 0.2, 'ailmentDurationIncreased': 0.1}],
  SupportCrystalfall: [1, {'trigger.crystalfall': 1, 'increased.melee': 0.1}],
  SupportFocusedChannelling: [1, {'damage': 1.18, 'cost.more': 1.4, 'castSpeed': .1}],
  SupportWindburst: [1, {'trigger.windburstMetres': 10, 'increased.projectile': 0.1}],
  SupportKineticInstability: [1, {'trigger.instabilityKill': 1, 'increased.attack': 0.1}],
  SupportLivingLightning: [1, {'trigger.onLightningHit': 1}],
  SupportExcommunicate: [1, {'extraPhysLightning': 0.08, 'physicalToFire': 0.07, 'increased.physical': 0.1, 'excommunicateMs': 3000}],
  SupportExemplar: [1, {'minionSupport.criticalStrikeChancePct': 0.6, 'minionSupport.criticalStrikeMultiplier': 0.16}],
  SupportBlessedCall: [1, {'warcry.consecratedGroundMs': 4100, 'cooldownRecoveryPct': -0.2, 'areaOfEffectMore': 0.51, 'warcry.speedPct': 0.1}],
  SupportHallow: [1, {'hallow.durationMs': 6000, 'hallow.magnitudePct': 0.1, 'hallow.onMeleeHit': 1}],
  SupportFrigidBond: [1, {'frigidBond.durationMs': 5000, 'frigidBond.dps': 414.7333333333333, 'frigidBond.enabled': 1, 'frigidBond.spellScaling': 1}],
};

// Effective scope: trap/mine/banner supports wired 2026-12-27 still carry
// the old deferred phaseStatus in the generated catalog.
const current = POB_SUPPORT_GEMS.filter(row =>
  row.phaseStatus === 'in-scope' || isWiredGemId(row.id));

test('every current support has a named numerical example and deferred supports have no runtime', () => {
  // Retained source inventory: 38 awakened rows plus four explicitly
  // deferred/discarded mechanics. This is not the 3.19 acquisition count.
  const deferredMechanics=new Set(['SupportExpertRetaliation','SupportVaalSacrifice',
    'SupportVaalTemptation','SupportVoidstorm']);
  const awakened=POB_SUPPORT_GEMS.filter(row=>row.effectId.startsWith('SupportAwakened'));
  assert.equal(awakened.length,38);
  assert.equal(current.length,221);
  assert.equal(POB_SUPPORT_GEMS.length,263);
  for(const row of POB_SUPPORT_GEMS){
    const deferred=row.effectId.startsWith('SupportAwakened')||deferredMechanics.has(row.effectId);
    assert.equal(current.includes(row),!deferred,row.effectId+' runtime scope');
    if(deferredMechanics.has(row.effectId))assert.equal(row.phaseReason,
      row.effectId==='SupportExpertRetaliation'?'retaliation-discarded':'user-deferred-mechanic');
  }
  assert.deepEqual(Object.keys(examples).sort(), current.map(row => row.effectId).sort());
  const retaliation=POB_SUPPORT_GEMS.find(row=>row.effectId==='SupportExpertRetaliation');
  assert.ok(retaliation?.sourceFields.skill.levels.length,'discarded source rows remain available for audit');
  assert.equal(pobSupportRuntimeEffect(retaliation.id),null,'discarded retaliation has no runtime consumer');
  for (const row of POB_SUPPORT_GEMS.filter(row => row.phaseStatus === 'deferred' && !isWiredGemId(row.id))) {
    assert.equal(pobSupportRuntimeEffect(row.id), null);
    assert.equal(POB_SUPPORT_RUNTIME_PROFILES[row.id], undefined);
  }
});

for (const row of current) {
  const name = row.effectId + ' applies linked modifiers, level costs and quality';
  test(name, () => {
    const [level, expected] = examples[row.effectId];
    const id = row.projectSupportId ?? row.id;
    const data = GEM_LEVEL_DATA[id];
    const result = pobLinkedSupportBonuses([{definitionId: id, effectiveLevel: level, quality: 20}], context);
    for (const [path, value] of Object.entries(expected)) {
      const actual = path.split('.').reduce((object, key) => object?.[key], result);
      assert.ok(Math.abs(actual - value) < 1e-9, path + ' expected ' + value + ', got ' + actual);
    }
    const profile = POB_SUPPORT_RUNTIME_PROFILES[id];
    const numericalTest = profile.behaviorTests.find(entry => entry.testName === name);
    assert.deepEqual(numericalTest.targets, Object.keys(expected));
    const canonical = data.sourceGem.id;
    assert.equal(POB_SUPPORT_RUNTIME_PROFILES[canonical], profile);
    for (const source of data.sourceLevelRows) {
      const runtime = pobSupportRuntimeEffect(canonical, source.level, 13);
      const scaled = pobLinkedSupportBonuses([{definitionId: id, effectiveLevel: source.level, quality: 13}], context);
      const fields = scaled.sourceEffects[0].fields;
      const definition = data.sourceSkillDefinition;
      const steps = source.levelRequirement - 1;
      const effect = (DAMAGE_BASE + DAMAGE_INCREMENT * steps) * (definition.baseEffectiveness.value ?? 1)
        * (1 + (definition.incrementalEffectiveness.value ?? 0)) ** steps;
      for (const [stat, raw] of Object.entries(source.statValues)) {
        const interpolation = source.statInterpolation?.[definition.stats.indexOf(stat)];
        assert.equal(runtime.values[stat], interpolation === 3 ? Math.round(raw * effect) : raw, stat);
      }
      for (const [stat, perPoint] of Object.entries(definition.qualityStats.value ?? {})) {
        const field = fields.find(entry => entry.stat === stat && entry.sourceKind === 'quality');
        assert.equal(field.value, Math.trunc(perPoint * 13), stat);
      }
      const rawMultiplier = source.sourceFields.manaMultiplier;
      assert.equal(runtime.manaMultiplier, rawMultiplier ?? null);
      const multiplier = rawMultiplier === undefined ? 1 : (100 + rawMultiplier) / 100;
      assert.equal(pobSupportCostInfo(100, scaled, context).multiplier, multiplier);
      assert.ok(fields.every(field => field.status !== 'retained' || ['pvp', 'spatial', 'display'].includes(field.reason)));
    }
  });
}
