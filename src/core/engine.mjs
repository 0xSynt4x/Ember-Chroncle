import {baseDefinition,basesFor,applyBase,rollImplicits,setImplicits,validateBase,pickDropBase,ITEM_BASES_ALL} from '../items/item-bases.mjs';
import {itemMetadata,extraCraftError,applyExtraCraft,validateItemMetadata,INFLUENCE_EXALTS} from '../items/currency-crafting.mjs';
import {rollRareAffixCount,rollMagicAffixCount,monsterItemLevel} from '../items/generation-shape.mjs';
import {reforgeUnlockedAffixes} from '../items/affix-reforge.mjs';
import {applyBenchCraft,removeCraftedMods,lockedSide,craftedLimit} from '../items/crafting-bench.mjs';
import {banditReward,pantheonEffects,pantheonRuntimeStats,PANTHEON_GODS,resistancePenalty,ascendancyPointsFor,LABYRINTH_TIERS} from '../game/campaign-rewards.mjs';
import {monsterBaseLife,monsterBaseDamage,monsterBaseArmour,monsterBaseEvasion,monsterBaseAccuracy,hitChanceVsEvasion,mapLifePct,mapDamagePct,mapBossLifePct,rarityLevelLifePct,MONSTER_BASE_CRIT_CHANCE,MONSTER_BASE_CRIT_EXTRA} from '../data/monster-data.mjs';
import {MAP_CATALOG} from '../data/map-data.mjs';
import {CLASSES,SKILLS,SLOTS,ZONES,FINAL_ZONE,ACT_FINAL_ZONES,nextMainlineZone,prevMainlineZone,zoneUnlocked,TREE_NODES,TREE_NODE_BY_ID,CURRENCIES,BASES,VERSION,SUPPORTS} from './data.mjs';
import {applyAuras,armedMineSignature,persistentSkillRuntime,tickBlessings} from '../skills/auras.mjs';
import {spellslingerCooldownRecoveryPct,spellslingerLessDamagePct,automationCooldownRecoveryPct,autoexertionCooldownRecoveryPct,AUTOMATION_COST_MULTIPLIER,AUTOEXERTION_BASE_COST} from '../skills/reservation-links.mjs';
import {isVaalBuffGem,castVaalBuff,applyVaalBuffStats,vaalBuffSignature,vaalHitMultiplier,validateVaalBuffs} from '../skills/vaal-buffs.mjs';
import {vaalBaseSkillId} from '../skills/vaal-base.mjs';
import {isActiveEffectGem, castActiveEffect, canCastActiveEffect, resolveActiveEffect, guardOnCooldown, applyActiveEffectStats, activeEffectSignature, guardAbsorb, expireActiveEffects, validateActiveEffects, ACTIVE_EFFECT_DEFINITIONS, recordWarcryEvent, recentWarcryCount, liveActiveEffects} from '../skills/active-effects.mjs';
import {convertHit,calculateAilmentRates,dotMultiplier,perfectAgonyDotBonus,igniteBaseDuration,allowsDamage,ailmentDamageTypes,ailmentEligibleAmount,rollRandomElementParts} from '../combat/conversion.mjs';
import {uniqueConversionStats,uniqueConversionSignature} from '../combat/unique-conversion-ailments.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {gemAddedDamageEffectiveness,gemRequirementReason,gemSupportManaMultiplier,gemMemberEffectLevel} from '../skills/gem-levels.mjs';
import {gemLevelRow} from '../skills/gem-source.mjs';
import {passiveStats,passiveCombatCondition} from '../data/pob-passive-effects.mjs';
import {dummyMeter,enemyDefense,expectedIncoming,regionElement} from '../combat/defense.mjs';
import {mitigateDamage as measureHit} from '../combat/mitigation.mjs';
import {commonHitFactor,socketedHitFactor,conditionHitFactor,panelConditionFactor as sharedPanelConditionFactor} from '../combat/hit-factors.mjs';
import {affixes,usedAffixGroups,rollAffix,influenceOptions,rareSourceOptions} from '../items/source-mods.mjs';
import {pobMod, pobModsForItem, pobSpecialModsForItem, makePobMod, rollPobMod, rerollPobMod, validatePobMod, applyPobModConditions, isPobRestrictionAffix} from '../items/pob-mods.mjs';
import {pobUniqueDefinition,pobUniquesForSlot,applyPobUnique,rerollPobUnique,applyUniqueAttributes,applyUniqueDefences,applyUniqueLifeConditions,pobOnslaughtSources,hasConditionalOnslaught,uniqueConditionSignature} from '../items/pob-uniques.mjs';
import {canDualWield,equipmentStats,gearStats} from '../items/equipment-stats.mjs';
import {CLASS_ATTRIBUTES,equipmentRequirements,resolveEquipment,setEquipmentStatsResolver} from '../items/equipment-requirements.mjs';
import {unveil} from '../items/unveil.mjs';
import {doubleCorrupt,validateCorruption} from '../items/corruption.mjs';
import {vendorValue,sellItems,gainsText} from '../items/vendor.mjs';
import {currencyBalance,spendCurrency,grantCurrency,totalCurrency} from '../items/currency-wallet.mjs';
import {sellBlockReason,sellBlockMessage} from '../items/sell-eligibility.mjs';
import {ensureGridLayout,settleItem,createBagLayout,moveItem as moveGridItem,bagItemLimit,effectiveBagLimit,syncInventoryLimit,locateItem,findItem,equippedSlotOf} from '../items/grid-layout.mjs';
import {buyGem,sellPreview} from '../items/shop.mjs';
import {executeVendorRecipe,executeStagedSale} from '../items/vendor-recipes.mjs';
import {hasEldritch,hasEldritchLifeLeech,rerollEldritchValues,applyEldritchAttributes} from '../items/pob-eldritch.mjs';
import {affixesHaveGroupConflict} from '../items/affix-groups.mjs';
import {modNameZh} from '../items/equipment-text.mjs';
import {strike as outgoing,incomingParts,shiftPhysicalDamage,enemyHitChannels,enemyHitTypedParts} from '../combat/defense.mjs';
import {classifyEnemySource,enemySource} from '../combat/enemy-source.mjs';
import {MONSTER_RARITY,rollMonsterRarity,applyMonsterRarity,monsterModEffects,monsterDisplayName} from '../combat/monster-mods.mjs';
import {monsterAilmentEffectAdjustment,monsterAilmentMagnitude,monsterShockMagnitude,applyMonsterFreeze,monsterFreezeActionFactor,validateMonsterAilmentState} from '../combat/monster-ailments-319.mjs';
import {monsterLeechOnHit,tickMonsterModifierState,validateMonsterModifierState} from '../combat/monster-mod-mechanics.mjs';
import {monsterBerserkerEffects,monsterCullingImmune} from '../combat/monster-dynamic-319.mjs';
import {impaleHit,ageImpaleWither,validateImpaleWither,applyPlayerWither,inflictPlayerImpale,consumePlayerImpales,agePlayerImpales} from '../skills/marks.mjs';
import {CURSE_GEMS,applyCurseGems,applyBlasphemyReservations,curseManaCost,curseActionSpeedLess,curseEnemyDamageLess,curseEnemyAccuracyReduced,curseCritBonus,curseOnHitGains,curseOnKillGains,curseAilmentChance,curseAilmentFaster,curseExpirySlow,extendEnemyEffectTimers,equippedCurseGems,punishmentDebilitateSeconds,punishmentOverkillReflect,highestDoomHex,doomAt,isCurseGem,alchemistGround,doomBlastBase,enemyCursed,enemyMarked} from '../skills/curse-gems.mjs';
import {applyLinkGems,linkBuffs,activeLinkCount} from '../skills/link-gems.mjs';
import {newStrategy,validStrategy,restoreStrategy,decide} from '../game/strategy.mjs';
import {restorePlans,forecastMeter} from './idle-plans.mjs';
import {socketInfo,validateSockets,SOCKET_CAP,socketColorMatches,supportEffectKey} from '../items/sockets.mjs';
import {createSocketLayout, hasSocketedGems} from '../items/socket-layout.mjs';
import {rollGeneratedSockets,rollSocketColours} from '../items/socket-generation.mjs';
import {createGemInstance,isGemAcquireable,gemDefinition,gemInventory,GEM_WAREHOUSE_CAP,socketGemInstance,unsocketGemInstance,validateGemInstances} from '../skills/gem-instances.mjs';
import {advanceVaalSoulPrevention,canPayVaalSkill,gainVaalSouls,gemRuntimeFor,payVaalSkill,validateGemRuntime,vaalSoulCost,TRAP_CHARGE_CAP} from '../skills/gem-runtime.mjs';
import {advanceDeployments,deploy as addDeployment,detonateDeployment,newDeployments,removeDeployment,setDeploymentTarget,validateDeployments} from '../combat/deployment-runtime.mjs';
import {BASE_WEIGHTS,DEFENSIVE_WEIGHT_MULTIPLIER,addDamageThreat,applyTaunt,chooseEnemyTarget,clearTaunt,decayThreat,validateThreat} from '../combat/threat.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';
import {itemSocketedLines} from '../skills/unique-socketed.mjs';
import {resolvePobSupportCandidates} from '../skills/pob-support-eligibility.mjs';
import {pobGemDeploymentProfile} from '../skills/pob-deployment-profile.mjs';
import {TRIGGER_SUPPORTS,TOTEM_SUPPORTS,MULTIPLE_TOTEMS_ID,FOCUSED_BALLISTA_ID,EARTHBREAKER_ID,TOTEM_DURATION,totemDamagePct,totemDamageMultiplier,multipleTotemsDamageMore,totemMaxLife,focusedBallistaMods,totemLimitFor,earthbreakerOwnerMeleeAreaPct,highImpactExpectedFactor} from '../skills/trigger-totem-rules.mjs';
import {newAllies,allyMode,dismiss,allyAction,tickAllies,woundAlly,restoreAllies,syncAllies,validateAllyLimits,
  minionConfigFor,minionArmyConfigFor,supportsMinionRuntime,minionMainCastAction,minionUsesBasicAttack,minionCanCast,castMinion,onMinionSkillHit,onMinionEnemyKill,
  isAutomaticMinionAction,automaticMinionActionCanUse,castAutomaticMinionAction,
  applyMinionGolemBuffsToStats,applyHolyRelicBuffsToStats,applyMinionOfferingBuffsToStats,minionDamageTakenShare,selectSpectre,explodeLowLifeMinions,spawnUniqueSummon,grantAllyFrenzyCharges,inflictAllyAilment,minionPanelEstimate} from '../combat/allies.mjs';
import {CHARGE_TYPES,chargeSources,rollChargeEvent,rollBleedingHitCharge,createCharges,restoreOrbs,chargeEvent,tickCharges,frenzyDamageMultiplier,syncCharges,validateChargeSources,fillCharges} from '../combat/charges.mjs';
import {newRage,applyRageStats,syncRage,fillRage,rageEvent,tickRage,tickBerserkRage,validateRage,scheduleRageRegen,clearRageRegen} from '../combat/rage.mjs';
import {newManaFlask,syncManaFlask,chargeManaFlask,drinkManaFlask,validateManaFlask} from '../combat/mana-flask.mjs';
import {generateFlask, flaskBase, FLASK_BASES, flaskChargesMax, flaskChargesUse, flaskDuration, activeFlaskStats, anyFlaskEffectActive, newFlaskSlots, craftFlask, FLASK_MODES, flaskModeName, defaultFlaskConfig, flaskShouldDrink, flaskRecovery, flaskSelfMods} from '../items/flasks.mjs';
import {UNIQUE_FLASK_CHANCE, rollUniqueFlask, flaskRequiresLevel, activeUniqueFlaskStats, divinationStats, uniqueTinctureStats, flaskImplicitOnUse, uniqueFlaskOnUse, tickUniqueFlasks, uniqueFlaskOnHit, uniqueFlaskOnKill, uniqueFlaskOnSkillUse, gainFlaskSlotCharges, gainAllFlaskCharges, uniqueFlaskSignature} from '../items/unique-flasks.mjs';
import {isTincture, tinctureWeaponStats, tinctureBurnRate, tinctureCooldown, craftTincture} from '../items/tinctures.mjs';
import {MIRAGE_ARCHER_ID,mirageDamageMultiplier,mirageDuration,mirageLimit,MIRAGE_INTERVAL_SCALE} from '../skills/mirage-archer.mjs';
import {ASCENDANCY_TREES} from '../data/ascendancy-data.mjs';
import {ascNodeExtraStats} from '../game/ascendancy-effects.mjs';
import {createGround,applyGroundStats,tickHostileGround,hostileGroundActive,groundActive,groundChillMagnitude,CONSECRATED_DURATION} from '../game/ground-buffs.mjs';
import {newAscSys,ascSystemStats,tickAscSystems,ascOnSkillUse,ascOnHit,ascOnPlayerHit,hallowingFlameExtra,inflictHallowingFlame} from '../game/ascendancy-systems.mjs';
import {clamp, round3 as round, mergeStatValue, mergeStatValues} from './util.mjs';
import {allocateEntityId,ensureEntityNamespace,repairEntityIds,randomUuid,isGlobalEntityId} from './entity-ids.mjs';
export const ASC_POB_NAME={juggernaut:'Juggernaut',berserker:'Berserker',chieftain:'Chieftain',deadeye:'Deadeye',raider:'Raider',pathfinder:'Pathfinder',elementalist:'Elementalist',occultist:'Occultist',necromancer:'Necromancer',slayer:'Slayer',gladiator:'Gladiator',champion:'Champion',inquisitor:'Inquisitor',hierophant:'Hierophant',guardian:'Guardian',assassin:'Assassin',saboteur:'Saboteur',trickster:'Trickster',ascendant:'Ascendant',wanderer:'Ascendant',fateweaver:'Ascendant'};
export const ascPoints=s=>ascendancyPointsFor(s.labyrinths||[]);
export const ascTree=s=>ASCENDANCY_TREES[ASC_POB_NAME[s.ascendancy]]||[];
import {mapModDef,mapModOptions,rollMapModValues} from '../game/map-risk.mjs';
import {newPlayerAilments,enemyCritMultiplier,inflictPlayerAilment,inflictPlayerBleeding,tickPlayerAilments,validatePlayerAilments,playerAilmentEffect} from '../combat/player-ailments.mjs';
import {newRecoup,tickRecoup,validateRecoup,lifeRecoveryLimit} from '../combat/recoup.mjs';
import {applyWarcryStats,warcryDamageTaken,exertWarcry,applyWarcryUseEffects,clearWarcryEffects,generalsWarriorCount,generalsDamageMultiplier} from '../skills/warcries.mjs';
import {addCorpses,consumeCorpses,hasDesecrateGem,syncCorpsePool} from '../combat/corpses.mjs';
import {WARD_DELAY,survivalStats,paymentPool,paySkillCost,takeHit,drainHit,tickRecovery,tickFlaskCharges,tickFlaskRecovery,recoverLifeOnIgnite,tickDelayedLifeLoss,validateDelayedLifeLoss} from '../combat/survival.mjs';
import {createLeechState,validateLeechState} from '../combat/leech.mjs';
import {CLASS_RULES,WEAPON_TYPES} from './class-rules.mjs';
import {CLASS_START_NODES, shortestTalentRoute, isOtherClassStart} from './talent-tree.mjs';
import {specialize,validateMasteries,masteryStats,masterySpent,pruneMasteries,selectedMasteryEffects,masteryResourceConditions} from './mastery.mjs';
import {jewelStats,setJewel,pruneJewels,validateJewels,rollJewel,craftJewel,jewelName,toggleClusterNode,clusterSpent,uniqueJewelPostAuraStats} from '../game/jewels.mjs';
import {rollForbiddenJewel} from '../game/forbidden-jewels.mjs';
import {setAbyssJewel,spiritChargeState,gainSpiritCharge,loseSpiritCharges,clampSpiritCharges,SPIRIT_BURST,SHADE_FORM,DEATH_WALK} from '../game/abyss.mjs';
import {uniqueSkillStats, uniqueSkillSignature, grantedPersistentEntries, fireUniqueSkillEvent, tickUniqueSkills, castUniqueSkill, validateUniqueSkillState} from '../combat/unique-skills.mjs';
import {uniqueStatesStats,uniqueStatesSignature,tickUniqueStates,uniqueStatesOnKill,uniqueStatesOnHit,uniqueStatesOnIgnite,uniqueStatesOnBlock,uniqueStatesOnSuppress,uniqueStatesOnHitTaken,uniqueStatesOnSkillUse,uniqueStatesOnFlaskUse,uniqueStatesOnStun,uniqueStatesOnGainElusive,uniqueStatesOnGainFortification,validateUniqueStates,uniqueStates} from '../combat/unique-states.mjs';
import {uniqueSystemsStats, uniqueSystemsLateStats, uniqueSystemsFinalStats, uniqueSystemsSignature, playerCurseValue, uniqueSystemsOnKill, uniqueSystemsOnHit, uniqueSystemsOnBlock, uniqueSystemsOnHitTaken, uniqueSystemsOnSkillUse, uniqueSystemsOnTotemDeath, uniqueSystemsOnEnemySpawn, uniqueSystemsTick, validateUniqueSystems, magebloodSlots} from '../combat/unique-systems.mjs';
import {elderShaperStats,elderShaperSignature,tickElderShaper,noteSkillUsed,noteManaSpent,gainSiphoningCharge,consumeVoidCharge,voidShotHit,tentacleWhipHit,volatileAnomalyHit,voidforgeHitParts,validateElderShaperState,TENTACLE_WHIP,VOLATILE_ANOMALY} from '../combat/elder-shaper.mjs';
import {campaignQuestPointsForZone, totalPassiveBudget, pathOriginStartIds} from './passive-points.mjs';
import {TREE_VERSION} from './tree-version.mjs';
import {radiusNodeEffects,leapNodeIds,connectedWithLeap} from '../game/radius-jewels.mjs';
import {claimLegend} from '../items/legends.mjs';
import {LOOT_TUNING,quantityMultiplier,rarityMultiplier,rollCount,packMultiplier,barragePackShare,rarityShares,packLeadSeconds,mapDropTier} from './loot-tuning.mjs';
import {ANCESTRAL_TOTEMS,isAncestorTotemId,ancestorTotemLevel,ancestorTotemBuffs} from '../skills/ancestral-totems.mjs';
import {pickUniqueByTier} from '../items/unique-tiers.mjs';
import {parseLootFilter,autoSellDecision,overflowProtectedDecision} from '../items/loot-filter.mjs';
import {LOOT_FILTER_PRESETS,lootFilterPreset,LOOT_FILTER_PRESET_SOURCE} from '../data/loot-filter-presets.mjs';
import {LEAGUE_SHARED_FIELDS} from './shared-fields.mjs';
import {newHunt,huntFor,targetBoss,startHunt,claimHunt,huntReward,restoreHunt} from '../game/hunts.mjs';
import {skillWeaponReason, canSupport, skillFor, skillForId, supportsConflict} from '../skills/skill-data.mjs';

import {random, newGems, gemDamageMultiplier, effectiveGemLevel, effectiveGemQuality, pointBlankMore, supportConditionSignature, nativeSkillDamage, gemXpForLevel, gemTrainingCap, supportBonuses, gemCostInfo, minionReservation, activeSupportIds, generateMap, addMapMod, rollMap, mapBonuses, mapLevel, experienceSafeRange, experienceRewards, currentArea, storeMap, unlockMaps, rollCurrencyDrops, validateSystems, GEM_IDS} from './systems.mjs';
import {newSupportState, noteInspirationMana, noteResonanceHit, validateSupportState} from '../skills/support-state.mjs';
export {pointBlankMore} from './systems.mjs';
import {POB_PERSISTENT_EFFECT_GEMS,resolvePersistentDeployment} from '../skills/pob-persistent-effect-rules.mjs';
import {POB_ACTIVE_DAMAGE_REGISTRY, pobActiveExposure, pobActiveSkillEffects} from '../skills/pob-active-damage.mjs';
import {activeHitStats,combatSource,combatInterval,encounterOptions,inflictActiveDot,resolveActiveUse} from '../skills/pob-active-combat.mjs';
import {sourceIncreasedDamage} from '../skills/pob-active-source.mjs';
import {scheduleActiveUse,takeReadySegments,clearUnequippedActions,resetEncounterActions,validateActiveClock,storeActiveState,activeTimerSpec} from '../skills/pob-active-clock.mjs';
import {consumeCharges,grantSkillCharge,loseOneCharge} from '../combat/charges.mjs';
import {TRAP_TRIGGER_DELAY,VALOUR_MAX,DETONATE_MINES_ID,isBannerId,mergeTrapMineBannerStats,
  trapLimitOf,mineLimitOf,mineThresholdOptions,clampMineThreshold,valourGainForEncounter,
  bannerAura,placedBannerEffect,placedBannersOf,placedBannersEffect,bannerLimitOf,maxValourOf,effectiveDeploymentTags,
  recentMineDetonationCount} from '../skills/trap-mine-banner.mjs';
import {ensureExpedition,expeditionAction,expeditionKill,expeditionDeath} from '../game/expedition.mjs';
import {createLeagueState,leagueAction,grantLeagueMaterial,normalizeLeagueState,QUALITY_ENCHANTS,EXPEDITION_LOGBOOK_REWARDS} from '../game/league-panels.mjs';
const QUALITY_ENCHANT_IDS=QUALITY_ENCHANTS.map(e=>e.id);
import {rollEncounter} from '../game/league-encounters.mjs';
import {rollLeagueDrops,leagueDropRates,LEAGUE_DROPS,BLIGHT_OILS} from '../game/league-drops.mjs';
import {createEldritchAtlas,toggleInfluence,rollAltar,createAltarRun,chooseAltar,recordMapBossKill,recordBossKill,canEnterBoss,consumeInvitation,altarEffects,normalizeEldritchAtlas,ELDRITCH_BOSSES} from '../game/eldritch-atlas.mjs';
export {random} from './systems.mjs';

const nodeMap=TREE_NODE_BY_ID;
const supportIdsByEffect=new Map(SUPPORTS.flatMap(support=>GEM_LEVEL_DATA[support.id]?.effect?[[GEM_LEVEL_DATA[support.id].effect,support.id]]:[]));
const runtimeSupportId=definitionId=>supportIdsByEffect.get(GEM_LEVEL_DATA[definitionId]?.effect) ??
  (SUPPORTS.some(support=>support.id===definitionId)?definitionId:null);
const panelSegmentCache=new Map();
function panelSegmentHits(skill,result,support,context){
  const durationMultiplier=Math.max(.01,(support.duration||1)
    *(1+(result.skillDurationPct||0))*(result.socketedDurationFactor??1)
    *(result.skillDurationFactor??1));
  const trapSpeed=Math.max(.01,1+(result.trapThrowSpeedPct||0)
    +(support.trap?.throwSpeedPct||0));
  const level=result.gemLevel??context?.instance?.level??20;
  const quality=(context?.instance?.quality||0)+(context?.qualityBonus||0);
  const key=[skill.id,level,quality,durationMultiplier.toFixed(3),
    trapSpeed.toFixed(3)].join(':');
  if(panelSegmentCache.has(key))return panelSegmentCache.get(key);
  let hits=null;
  try{
    const fx=pobActiveSkillEffects(skill.id,{level,quality,
      durationMultiplier,trapSpeed,additionalProjectiles:0});
    if(Number.isFinite(fx?.panelRepeat))hits=fx.panelRepeat;
  }catch{/* static panelRepeat fallback */}
  if(panelSegmentCache.size>512)panelSegmentCache.clear();
  panelSegmentCache.set(key,hits);
  return hits;
}
const chargePassives=new Set(TREE_NODES.filter(node=>node.conditions?.some(mod=>mod.perCharge)).map(node=>node.id));
const resourceCombatConditions=new Set(['playerFullLife','playerLowLife','playerFullEnergyShield']);
const recentKeys=new Set(['movement','stunEnemy','lifeFlask','minionSkill','crit','nonCrit','block','blockAttack','blockSpell',
  'retaliation','hitTaken','hitEnemy','shockEnemy','igniteEnemy','freezeEnemy','kill','cull','manaFlask','markCast','uninterruptedCast',
  'totemSummon','curseEnemy','cursedKill','minionDeath','heraldCrit',
  'mainHandHit','offHandHit','savageHit','castSpell','chillEnemy','spentLife',
  'consumeCorpse','guardLost','playerignite','playerfreeze','playershock','playerchill',
  'fireSkill','vaalSkill','stanceChange','weaponCrit','uniqueHit','mineDetonate','warcry',
  // Slot drinks record 'flask_'+base.id for every flask base (life/mana/
  // hybrid tiers included); derive from the base table so a new base
  // cannot outrun this whitelist and break save loading. The kind keys
  // stay for conditional lines that ask by flask kind.
  'flask_life','flask_mana','flask_hybrid',
  ...FLASK_BASES.map(base=>'flask_'+base.id)]);
const recentPassives=new Map(TREE_NODES.flatMap(node=>{
  const conditions=node.conditions?.filter(mod=>mod.recent);
  return conditions?.length?[[node.id,conditions]]:[];
}));
function recently(s,key,seconds){
  // Warcry recency reads the independent cast event log (4s sliding
  // window by casts), unified for every consumer.
  if(key==='warcry')return recentWarcryCount(s,seconds)>0;
  const age=s.elapsed-s.recent[key];
  return age>=0&&age<seconds;
}

// Campaign rewards (bandit + pantheon) fold into the panel before damage,
// regen and mana derivations, so every channel settles for real. Dynamic
// pantheon conditions read live combat state; pantheonSignature below
// invalidates the stats cache when any condition flips.
function pantheonContext(s,result){
  const fullLife=result?.fullLife||Math.round((result?.maxHp||s.playerHp||1)*(1+(result?.hpPct||0)));
  return {
    nearbyEnemies:s.enemy?.hp>0?(s.enemy.pack?.alive??s.enemy.packSize??1):0,
    hitRecently:recently(s,'hitTaken',4),
    takenCritRecently:s.elapsed-(s.recentCritTakenAt??-99)<4,
    stoppedTakingDotRecently:!s.takingDot&&s.elapsed-(s.dotStoppedAt??-99)<4,
    stationarySeconds:s.enemy?.hp>0?Math.max(0,s.elapsed-(s.enemy.startedAt??s.elapsed)):0,
    hitsTakenRecently:(s.recentHitTakenAts||[]).filter(at=>s.elapsed-at<4).length,
    // Ground-condition bonuses are permanent (2026-12-31): pantheon
    // hostile-ground conditions hold with no hostile ground present;
    // hostile ground damage itself still ticks only from real ground.
    onBurningGround:true,
    onCausticGround:true,
    lifeFlaskUsedRecently:recently(s,'lifeFlask',4),
    lowLife:fullLife>0&&s.playerHp<=fullLife*.5,
    inCombat:s.enemy?.hp>0,
    stunnedOrBlockedStunRecently:s.elapsed-(s.recentStunAt??-99)<2
      ||s.elapsed-(s.blockedStunningHitAt??-99)<2,
  };
}
function pantheonSignature(s,stats){
  if(!s.pantheonMajor&&!s.pantheonMinor)return '';
  const c=pantheonContext(s,stats);
  return [s.pantheonMajor,s.pantheonMinor,(s.pantheonUpgrades||[]).join('+'),
    Math.min(8,c.nearbyEnemies),c.hitRecently?1:0,c.takenCritRecently?1:0,
    c.stoppedTakingDotRecently?1:0,Math.min(3,Math.floor(c.stationarySeconds)),
    Math.min(5,c.hitsTakenRecently),c.onBurningGround?1:0,
    c.onCausticGround?1:0,c.lifeFlaskUsedRecently?1:0,c.lowLife?1:0,
    c.inCombat?1:0,c.stunnedOrBlockedStunRecently?1:0].join(',');
}
function applyCampaignRewards(s,result){
  const bandit=banditReward(s.bandit);
  if(bandit){const b=bandit.stats;
    if(b.elementalResistance)result.resistance+=b.elementalResistance;
    if(b.critMulti)result.critMulti+=b.critMulti;
    if(b.movementSpeed)result.movementSpeed+=b.movementSpeed;
    if(b.attackSpeed)result.attackSpeed+=b.attackSpeed;
    if(b.castSpeed)result.castSpeed+=b.castSpeed;
    if(b.lifeRegenPct)result.lifeRegenPct=(result.lifeRegenPct||0)+b.lifeRegenPct;
    if(b.physicalPct)result.physicalPct=(result.physicalPct||0)+b.physicalPct;
    if(b.manaRegenFlat)result.bonusManaRegen=(result.bonusManaRegen||0)+b.manaRegenFlat;
    if(b.attackDodgeChance)result.attackDodgeChance=Math.min(.75,(result.attackDodgeChance||0)+b.attackDodgeChance);
    if(b.spellDodgeChance)result.banditSpellDodgeChance=b.spellDodgeChance;
    if(b.physicalDamageReduction)result.physicalReduction=(result.physicalReduction||0)+b.physicalDamageReduction;
  }
  // No silent swallow: an invalid pantheon selection is a state bug and
  // must surface, not quietly zero the pantheon stats.
  const pan=pantheonEffects(s.pantheonMajor,s.pantheonMinor,s.pantheonUpgrades||[]);
  result.pantheonLines=pan.lines;result.pantheonStats=pan.stats;
  const runtime=pantheonRuntimeStats(s.pantheonMajor,s.pantheonMinor,
    s.pantheonUpgrades||[],pantheonContext(s,result));
  for(const [key,value] of Object.entries(runtime)){
    if(typeof value==='number'&&value!==1)result[key]=(result[key]||0)+value;
    else result[key]=value;
  }
}
function targetOffenseConditions(s){
  const enemy=s.enemy,ailments=enemy?.ailments||[];
  const activeAilment=kind=>ailments.some(ailment=>ailment.kind===kind&&ailment.remaining>0&&
    (ailment.rate>0||ailment.stacks>0||ailment.strength>0));
  const targetAlive=!!enemy&&enemy.hp>0;
  return {
    burning:targetAlive&&(activeAilment('burn')||activeAilment('ignite')),
    ignited:targetAlive&&activeAilment('ignite'),
    chilled:targetAlive&&enemy.chillTime>0,
    frozen:targetAlive&&enemy.frozen>0,
    shocked:targetAlive&&enemy.shockTime>0,
    poisoned:targetAlive&&activeAilment('poison'),
    blinded:targetAlive&&enemy.blindUntil>s.elapsed,
  };
}
function targetOffenseSignature(s){
  return Object.values(targetOffenseConditions(s)).map(Boolean).join('');
}
// Cluster misc/keystone state gates (maim/hinder, max charges, elusive,
// unholy might, vines, guard buff, corpse consumption, recent events):
// one signature invalidates cached stats when any gate flips.
export function guardBuffActive(s){
  return (s.activeEffects||[]).some(effect=>effect.until>s.elapsed
    &&ACTIVE_EFFECT_DEFINITIONS[effect.definitionId]?.kind==='guard');
}
export function elusiveEffect(s){
  if(!(s.elusiveUntil>s.elapsed))return 0;
  return Math.max(0,(s.elusivePeak||1)-.2*(s.elapsed-(s.elusiveAt||s.elapsed)));
}
export function gainElusive(s,stats){
  if(s.elusiveUntil>s.elapsed)return false; // Elusive cannot be refreshed
  const peak=1+(stats?.elusiveEffectPct||0);
  s.elusivePeak=peak;s.elusiveAt=s.elapsed;
  s.elusiveUntil=s.elapsed+peak/.2;
  uniqueStatesOnGainElusive(s,{rng:()=>random(s)});
  return true;
}
function clusterMiscSignature(s,stats){
  const e=s.enemy;
  const recentKeys=['kill','movement','mainHandHit','offHandHit','savageHit','castSpell','curseEnemy','chillEnemy','spentLife','consumeCorpse','guardLost','hitTaken'];
  return [
    ...recentKeys.map(key=>recently(s,key,4)?1:0),
    e?.hp>0&&e.maimUntil>s.elapsed?1:0,
    e?.hp>0&&e.hinderedUntil>s.elapsed?1:0,
    e?.hp>0&&e.isBoss?1:0,
    (s.recentKills||[]).filter(at=>s.elapsed-at<4).length>=5?1:0,
    s.charges?.enabled&&s.charges.stacks.power.length>=s.charges.cap.power?1:0,
    s.charges?.enabled&&s.charges.stacks.endurance.length>=s.charges.cap.endurance?1:0,
    s.charges?.enabled?s.charges.stacks.power.length:0,
    s.unholyMightUntil>s.elapsed?1:0,
    s.arcaneSurgeUntil>s.elapsed?1:0,
    (s.crueltyUntil||0)>s.elapsed?Math.round((s.crueltyMorePct||0)*20):0,
    e?.hp>0&&e.tauntUntil>s.elapsed?1:0,
    anyFlaskEffectActive(s)?1:0,uniqueFlaskSignature(s),
    s.flaskHealing>0?1:0,
    s.alchemistGeniusUntil>s.elapsed?1:0,
    (s.channelSeconds||0)>=1?1:0,
    (s.channelSeconds||0)>=2?1:0,
    (s.infusionUntil||0)>s.elapsed?1:0,
    s.intensityStacks||0,
    e?.hp>0?1:0,
    s.smokeCloudUntil>s.elapsed?1:0,
    s.trapThrowMoveSpeedUntil>s.elapsed?1:0,
    Math.floor(elusiveEffect(s)*20),
    s.graspingVines||0,
    guardBuffActive(s)?1:0,
    s.playerAilments?.ignite>0?1:0,
    s.leech?.energyShield?.some(i=>i.remaining>1e-9&&i.rate>1e-9&&i.time>1e-9)?1:0,
    // Enemy age only feeds areaPerStationarySecondPct; without that
    // stat the per-second age flip would invalidate stats every second.
    e&&stats?.areaPerStationarySecondPct?Math.min(10,Math.floor(Math.max(0,s.elapsed-(e.startedAt??s.elapsed)))):0,
    s.stance||'',s.barrier>0?1:0,
    stats?.barrierMax>0&&s.barrier>stats.barrierMax*.5?1:0,
    (s.fortifyStacks||0)>=20?1:0,
    stats?.bowDistanceCritPct?Math.floor(clamp(((e?.distance??5)-5)/35,0,1)*20):0,
    s.esRechargeStartedAt!==undefined&&s.elapsed-s.esRechargeStartedAt<4?1:0,
    activeLinkCount(s),
  ].join(',');
}
// The unique-system signatures flip on ordinary combat state (recent
// kills, enemy ailments, time phases) even when no unique item, jewel
// or flask is equipped and nothing they gate can apply. Stamp relevance
// at calculate time and only pay/check those signatures when a unique
// source (or its residual state after unequipping) is present.
const uniqueSourceCache=new WeakMap();
function hasUniqueSource(s){
  const systems0=s.uniqueSystems,states0=s.uniqueStates;
  const residual=[systems0?.stolen?.some(entry=>entry.until>s.elapsed),
    Object.keys(systems0?.playerCurses||{}).length,systems0?.fragileStacks,
    systems0?.saneRegenUntil>s.elapsed,systems0?.curseImmuneUntil>s.elapsed,
    systems0?.nextAttackCritUntil>s.elapsed,states0?.souls,
    states0?.rampageKills,states0?.webs?.length,states0?.poisons?.length,
    states0?.crab,states0?.aspectKind,
    states0?Object.entries(states0).some(([key,value])=>key.endsWith('Until')&&value>s.elapsed):false].join(',');
  const key=[Object.values(s.equipment||{}).map(item=>item?item.id+':'+item.rarity+(item.abyssJewels?':'+item.abyssJewels.join('+'):''):'').join('|'),
    (s.flasks||[]).map(slot=>slot.flask?slot.flask.id+':'+slot.flask.rarity:'').join('|'),
    Object.values(s.jewels||{}).join('|'),(s.jewelBag||[]).length,residual].join('#');
  const hit=uniqueSourceCache.get(s);
  if(hit&&hit.key===key)return hit.value;
  const value=computeUniqueSource(s);
  uniqueSourceCache.set(s,{key,value});
  return value;
}
function computeUniqueSource(s){
  if(Object.values(s.equipment||{}).some(item=>item?.rarity==='unique'))return true;
  if((s.flasks||[]).some(slot=>slot.flask?.rarity==='unique'))return true;
  const socketed=new Set(Object.values(s.jewels||{}));
  for(const item of Object.values(s.equipment||{}))
    for(const id of item?.abyssJewels||[])if(id)socketed.add(id);
  if(socketed.size&&(s.jewelBag||[]).some(jewel=>socketed.has(jewel.id)&&jewel.rarity==='unique'))return true;
  const systems=s.uniqueSystems;
  if(systems&&(systems.stolen?.some(entry=>entry.until>s.elapsed)
    ||Object.keys(systems.playerCurses||{}).length||systems.fragileStacks
    ||systems.saneRegenUntil>s.elapsed||systems.curseImmuneUntil>s.elapsed
    ||systems.nextAttackCritUntil>s.elapsed))return true;
  const states=s.uniqueStates;
  if(states&&(states.souls||states.rampageKills||states.webs?.length
    ||states.poisons?.length||states.crab||states.aspectKind
    ||Object.entries(states).some(([key,value])=>key.endsWith('Until')&&value>s.elapsed)))return true;
  return false;
}
// Special-rules batch state that changes panel stats between refreshes:
// Dawnbreaker recent fire bucket, Xoph
// pierce count (enemy burning / pack size).
function specialRulesSignature(s,stats){
  if(!stats?.dawnbreakerBlockLossPct&&!stats?.xophPierceFireMin)return '';
  const recentFire=stats.dawnbreakerBlockLossPct
    ?Math.floor((s.recentFireHitDamage||[])
      .filter(entry=>s.elapsed-entry.at<4)
      .reduce((sum,entry)=>sum+entry.amount,0)
      /(stats.dawnbreakerFirePerBlockPoint||200)):0;
  const burning=s.enemy?.ailments?.some(a=>a.kind==='ignite'&&a.remaining>0);
  return [recentFire,burning?1:0,s.enemy?.packSize||0].join(',');
}
// Unattached-brand attachment range ramp (Seeker Runes): only a brand
// that is actually detached ramps, by its accumulated detached time,
// whole seconds, capped. Stamped on the panel for needsRefresh.
function brandAttachmentRampPct(s,stats){
  const per=stats.brandAttachmentRangePerSecondPct||0;
  if(!per)return 0;
  const seconds=Math.max(0,...(s.deployments?.instances||[])
    .filter(d=>d.kind==='brand'&&d.status==='active'&&!d.attached)
    .map(d=>Math.floor(d.detachedElapsed||0)));
  return Math.min(stats.brandAttachmentRangeCapPct||Infinity,per*seconds);
}
function brandHalfActiveOf(s){
  return (s.deployments?.instances||[]).some(d=>d.kind==='brand'
    &&d.status==='active'&&d.attached&&d.attachedDuration>0
    &&d.attachedDuration-d.attachedRemaining>=d.attachedDuration/2);
}
// At least 5 enemies nearby, in pack terms: 5+ pack members alive.
function packNearbyActive(s){
  return s.enemy?.hp>0
    &&(s.enemy.pack?.alive??s.enemy.packSize??0)>=5;
}
// Deployment identity for panel refresh: kind/count/status plus the
// source gem and its level (ancestor-totem buffs read both).
function deploymentSignatureOf(s){
  return (s.deployments?.instances||[]).map(d=>{
    const instance=s.gemInstances?.[d.sourceId];
    return `${d.kind}:${d.count}:${d.status}:${d.definitionId??instance?.definitionId??''}:${d.level??instance?.level??''}:${d.attached??''}:${d.ownerAreaPct||0}`;
  }).join(',');
}
// Same max-over-active-offerings the stamp in allies.mjs computes.
function minionOfferingUntilOf(s,stats){
  if(stats.offeringEachType&&s.allies?.offerings)
    return Math.max(0,...Object.values(s.allies.offerings)
      .filter(o=>o&&o.expiresAt>s.elapsed).map(o=>o.expiresAt));
  return s.allies?.offering?.expiresAt>s.elapsed?s.allies.offering.expiresAt:0;
}
function needsRefresh(s,stats){
  if(stats.monsterPanelSignature!==monsterPanelSignature(s))return true;
  if(stats.specialRulesSignature!==undefined
    &&stats.specialRulesSignature!==specialRulesSignature(s,stats))return true;
  if(stats.pantheonSignature!==undefined
    &&stats.pantheonSignature!==pantheonSignature(s,stats))return true;
  if(stats.elderShaperSignature!==undefined&&stats.elderShaperSignature!==elderShaperSignature(s,stats))return true;
  if(stats.uniqueSignaturesRelevant===false&&hasUniqueSource(s))return true;
  if(stats.uniqueSignaturesRelevant!==false){
    if(stats.uniqueStatesSignature!==undefined&&stats.uniqueStatesSignature!==uniqueStatesSignature(s))return true;
    if(stats.uniqueSystemsSignature!==undefined&&stats.uniqueSystemsSignature!==uniqueSystemsSignature(s))return true;
    if(stats.uniqueConversionSignature!==undefined&&stats.uniqueConversionSignature!==uniqueConversionSignature(s))return true;
    if(stats.uniqueSkillSignature!==undefined&&stats.uniqueSkillSignature!==uniqueSkillSignature(s))return true;
    if(stats.uniqueCondSignature!==undefined&&stats.uniqueCondSignature!==uniqueConditionSignature(s,stats))return true;
  }
  if(stats.clusterMiscSignature!==undefined&&stats.clusterMiscSignature!==clusterMiscSignature(s,stats))return true;
  if (stats.vaalBuffSignature !== undefined && stats.vaalBuffSignature !== vaalBuffSignature(s)) return true;
  if (stats.activeEffectSignature !== undefined && stats.activeEffectSignature !== activeEffectSignature(s)) return true;
  if (stats.armedMineSignature !== armedMineSignature(s)) return true;
  if (stats.bannerSignature !== undefined && stats.bannerSignature !== bannerSignature(s)) return true;
  if (stats.recentMineDetonations !== undefined
    && stats.recentMineDetonations !== recentMineDetonationCount(s)) return true;
  if (stats.blessingActive !== undefined && stats.blessingActive !== (s.blessingUntil > s.elapsed)) return true;
  if(stats.holyRelicBoonActive!==undefined&&stats.holyRelicBoonActive!==(s.allies.holyRelicBoonUntil>s.elapsed))return true;
  if(stats.golemBuffSourceIds?.join(',')!==s.allies.units.filter(unit=>unit.kind==='golem'&&unit.hp>0).map(unit=>unit.id).join(','))return true;
  if(stats.minionOfferingUntil!==undefined&&stats.minionOfferingUntil!==minionOfferingUntilOf(s,stats))return true;
  if(stats.onslaughtActive !== undefined && stats.onslaughtActive !== Boolean(stats.onslaughtFlask>0 || s.onslaughtUntil>s.elapsed || pobOnslaughtSources(s).permanent || hasConditionalOnslaught(s,'lowLife')&&s.playerHp<=stats.fullLife*.5 || hasConditionalOnslaught(s,'lowMana')&&s.mana<=stats.manaCap*.5 || hasConditionalOnslaught(s,'notLowMana')&&s.mana>stats.manaCap*.5 || hasConditionalOnslaught(s,'maxEndurance')&&s.charges?.enabled&&s.charges.stacks.endurance.length===s.charges.cap.endurance || hasConditionalOnslaught(s,'fortify')&&s.fortifyTimer>0 || stats.onslaughtIfTotemSummoned&&recently(s,'totemSummon',4))) return true;
  if(stats.anyFlaskActive!==undefined&&stats.anyFlaskActive!==anyFlaskEffectActive(s))return true;
  const life=stats.uniqueLifeChecks;
  if(life&&(life.low!==(Boolean(stats.countAsLowLife)||(!stats.chaosImmune&&s.playerHp<=stats.fullLife*.5))||life.full!==(s.playerHp>=stats.maxHp||Boolean(stats.countAsFullLife))))return true;
  if(stats.rage!==s.rage.value)return true;
  if(stats.rareOrUniqueEnemyNearby!==undefined&&stats.rareOrUniqueEnemyNearby!==Boolean(s.enemy?.isBoss&&s.enemy.hp>0))return true;
  const blindReduction=s.enemy?.hp>0&&s.enemy.blindUntil>s.elapsed?clamp(s.enemy.blindEvasionReduction||0,0,1):0;
  if(stats.enemyBlindEvasionReduction!==blindReduction)return true;
  const playerBlindEffect=(s.playerBlindUntil||0)>s.elapsed&&!stats.blindImmune
    ?Math.min(1,Math.max(.2,s.playerBlindEffect||0)):0;
  if(stats.playerBlindEffect!==undefined&&stats.playerBlindEffect!==playerBlindEffect)return true;
  if(stats.panelFullLifeActive!==undefined&&stats.panelFullLifeActive!==Boolean(s.playerHp>=stats.maxHp||stats.countAsFullLife))return true;
  if(stats.panelChilledActive!==undefined&&stats.panelChilledActive!==Boolean(s.enemy?.chillTime>0))return true;
  if(stats.targetOffenseConditionSignature!==undefined&&stats.targetOffenseConditionSignature!==targetOffenseSignature(s))return true;
  if(stats.recentChecks?.some(({key,seconds,active})=>active!==recently(s,key,seconds)))return true;
  if(stats.enemyCursedActive!==undefined&&stats.enemyCursedActive!==enemyCursed(s,s.enemy))return true;
  if(stats.enemyAccuracyReduced!==undefined
    &&Math.abs(stats.enemyAccuracyReduced-curseEnemyAccuracyReduced(s,s.enemy))>1e-9)return true;
  if(stats.curseAilmentFaster!==undefined
    &&Math.abs(stats.curseAilmentFaster-curseAilmentFaster(s,s.enemy))>1e-9)return true;
  if(stats.deploymentSignature!==undefined&&stats.deploymentSignature!==deploymentSignatureOf(s))return true;
  if(stats.brandHalfActive!==undefined&&stats.brandHalfActive!==brandHalfActiveOf(s))return true;
  if(stats.brandAttachmentRampPct!==undefined&&stats.brandAttachmentRampPct!==brandAttachmentRampPct(s,stats))return true;
  if(stats.packNearbyActive!==undefined&&stats.packNearbyActive!==packNearbyActive(s))return true;
  if(stats.passiveCombatChecks?.some(({condition,active})=>active!==passiveCombatCondition(condition,s,stats)))return true;
  if(stats.eldritchPresence!==undefined&&stats.eldritchPresence!==bossPresence(s))return true;
  if(stats.chargeCounts && CHARGE_TYPES.some(id=>stats.chargeCounts[id]!==s.charges.stacks[id].length))return true;
  if(stats.elementalOverloadActive!==undefined&&stats.elementalOverloadActive!==((s.elementalOverloadUntil?.[s.skillId]||0)>s.elapsed))return true;
  if(stats.windDancer&&stats.windDancerRecent!==(s.elapsed-(s.lastAttackHitAt??-10)<4))return true;
  if(stats.arrowDancing&&stats.arrowDancingProjectile!==((s.enemy?.distance??30)>10))return true;
  if(stats.lightRadiusFromEs&&stats.lightRadiusEsBucket!==Math.round(clamp(stats.barrierMax>0?(s.barrier||0)/stats.barrierMax:0,0,1)*10)-Math.round(clamp(stats.fullLife>0?s.playerHp/stats.fullLife:1,0,1)*10))return true;
  return stats.painAttunement && !stats.chaosImmune && stats.onLowLife!==(s.playerHp<=stats.fullLife*.5||Boolean(stats.countAsLowLife));
}
function monsterPanelSignature(s){
  const fx=monsterModEffects(s.enemy);
  return [fx.accuracyPct,fx.evasionPct,fx.critDamageTakenReduced,
    monsterAilmentEffectAdjustment(s.enemy,'scorch')].join(',');
}
// Placed banner identity + placed/lingering phase: aura stats depend
// on it (Bannerman keeps the buff for a few seconds after expiry).
function bannerSignature(s){
  return placedBannersOf(s).map(placed=>{
    const phase=placed.until>s.elapsed?'placed'
      :(placed.lingerUntil||0)>s.elapsed?'linger':'';
    return phase?`${placed.id}:${placed.valour}:${placed.level}:${phase}`:'';
  }).filter(Boolean).join('|');
}
function equippedBannerIds(s){
  return [...new Set(equippedGemGroups(s).flatMap(group =>
    group.active.map(active => active.definition?.id))
    .filter(id => isBannerId(id)))];
}
function gainBannerStages(s, stats, amount){
  if(!(amount>0))return;
  // Banners are permanent (2026-12-31 decision): stages keep
  // accumulating while the aura is up and the placed banner's
  // valour follows the current stages; nothing is consumed.
  const equipped=equippedBannerIds(s);
  s.bannerStages??={};
  if(equipped.length){
    for(const id of equipped)
      s.bannerStages[id]=Math.min(maxValourOf(stats),
        (s.bannerStages[id]||0)+amount);
  }else{
    s.valour=Math.min(maxValourOf(stats),(s.valour||0)+amount);
  }
  for(const banner of placedBannersOf(s))
    if(s.bannerStages[banner.id]!==undefined)
      banner.valour=s.bannerStages[banner.id];
  s.valour=Math.max(s.valour||0,
    ...Object.values(s.bannerStages),0);
  if(s.ascSys)s.ascSys.valour=s.valour;
}
function syncPlacedBanners(s){
  s.placedBanners=placedBannersOf(s);
  s.placedBanner=s.placedBanners.at(-1)||null;
  if(s.ascSys){
    const active=s.placedBanners.filter(b=>b.until>s.elapsed);
    s.ascSys.bannerValour=active.reduce((sum,b)=>sum+(b.valour||0),0);
    s.ascSys.bannerUntil=Math.max(0,...active.map(b=>b.until));
  }
}
function bossPresence(s){
  if(!s.enemy?.isBoss)return 0;
  return s.activeMap?.item?.tier===16||s.riftTier===30?2:1;
}
const pick=(s,list)=>list[Math.floor(random(s)*list.length)];
function uid(s,prefix){return allocateEntityId(s,prefix);}
function addLog(s,type,text){s.log.push({id:uid(s,'log'),at:s.elapsed,type,text});if(s.log.length>80)s.log.splice(0,s.log.length-80);}
function triggerUniqueOnslaught(s,event,stats,options={}){
  const charges=s.charges?.enabled?s.charges.stacks.endurance.length:0;
  let duration=pobOnslaughtSources(s).procs.filter(proc=>proc.event===event&&(proc.chance>=1||random(s)<proc.chance)).reduce((longest,proc)=>Math.max(longest,proc.duration*(proc.perEndurance?charges:1)),0);
  if(event==='kill'&&stats?.onslaughtOnKillChance>0&&random(s)<stats.onslaughtOnKillChance)duration=Math.max(duration,4);
  // Onslaught Support: killing blow with the supported skill (hit
  // kills only, DoT does not trigger), and hits on unique enemies.
  const onslaughtSupport=stats?.onslaughtSupport;
  if(onslaughtSupport&&event==='kill'&&options.playerHitKill
      &&random(s)<onslaughtSupport.killChance)
    duration=Math.max(duration,onslaughtSupport.killDuration);
  if(onslaughtSupport&&event==='hitEnemy'&&options.uniqueHit
      &&random(s)<onslaughtSupport.uniqueHitChance)
    duration=Math.max(duration,onslaughtSupport.uniqueHitDuration);
  if(duration)s.onslaughtUntil=Math.max(s.onslaughtUntil||0,s.elapsed+duration);
}
function clearPlayerAilments(s){s.playerAilments=newPlayerAilments();}
function mergeStats(target,stats){mergeStatValues(target,stats);}
export function xpForLevel(level){return Math.round(45*Math.pow(level,1.65)*Math.exp(.055*Math.max(0,level-20)+.055*Math.max(0,level-60)));}
const passivePointSpend=s=>s.allocated.length-1+clusterSpent(s)+masterySpent(s);
export function passivePoints(s){return Math.max(0,totalPassiveBudget(s)-passivePointSpend(s));}
export const refundCost = s=>s.allocated.length-1;
export const canRefundNode = (s,id)=>id!==CLASS_START_NODES[s.classId]&&s.allocated.includes(id)&&connectedWithLeap(s,s.allocated.filter(n=>n!==id));
function grantsTalent(node,effect){return node?.effect===effect||node?.passiveEffects?.includes(effect);}
function hasAllocatedTalent(s,effect){return s.allocated.some(id=>grantsTalent(nodeMap.get(id),effect));}
function mechanicAccess(s,stats){
  const orbs=chargeSources(s,stats,()=>false);
  return {
    orbs,orb:Object.values(orbs).some(Boolean),
    allies:{pack:s.skillId==='summon'&&!stats.ancestralBond,minion:supportsMinionRuntime(s),
      totem:Boolean(stats.ancestralBond)},
  };
}
function hasLeechSource(s,stats,pool){
  if(pool==='energyShield')return stats.energyShieldLeech>0||stats.spellEnergyShieldLeech>0||
    stats.fireEnergyShieldLeech>0||stats.coldEnergyShieldLeech>0||stats.lightningEnergyShieldLeech>0||stats.chaosEnergyShieldLeech>0;
  if(pool==='life')return stats.lifeLeech>0||stats.lifeLeechOnCrit>0||stats.physicalLifeLeech>0||stats.fireLifeLeech>0||
    stats.coldLifeLeech>0||stats.lightningLifeLeech>0||stats.chaosLifeLeech>0||hasEldritchLifeLeech(s);
  return stats.manaLeech>0||stats.physicalManaLeech>0;
}
function reconcileMechanics(s){
  const stats=getStats(s),access=stats.mechanicAccess;
  // Desecrate-gated corpse pool: 0 without the gem socketed.
  if(s.allies)syncCorpsePool(s,stats.additionalCorpses||0);
  if(!stats.wickedWard||s.barrier>=stats.barrierMax)delete s.rechargeStartedAt;
  if(s.enemy?.equilibrium&&!stats.elementalEquilibrium)delete s.enemy.equilibrium;
  if(access.orb){
    s.charges.enabled=true;
    syncCharges(s.charges,access.orbs,stats);
  }else s.charges=createCharges();
  syncRage(s,stats);
  syncManaFlask(s,stats);
  const minionContext=activeGemContexts(s).find(context=>context.skill.effects?.minion);
  const desiredAllyMode=stats.ancestralBond?'totem':minionContext||stats.minionSpec||access.allies.minion?'minion':access.allies.totem?'totem':access.allies.pack?'pack':'off';
  if(s.allies&&s.allies.mode!==desiredAllyMode){s.allies.mode=desiredAllyMode;dismiss(s,stats);}
  if(s.allies?.mode==='minion'&&!s.allies.sourceSkillId&&minionContext){
    s.allies.sourceSkillId=minionContext.skill.id;
    s.allies.targetAt=s.enemy?.startedAt??null;
  }
  syncAllies(s,getStats(s));
  for(const pool of ['life','mana','energyShield']){
    if(s.leech[pool].length&&!hasLeechSource(s,stats,pool))s.leech[pool]=[];
  }
}
function weighted(s,entries){let roll=random(s)*entries.reduce((n,e)=>n+e.weight,0);return entries.find(e=>(roll-=e.weight)<0)||entries.at(-1);}
function fillAffixes(s,item,prefixCount,suffixCount,reserved=[],preserveRestrictions=true) {
  const retained=a=>a.fractured||preserveRestrictions&&isPobRestrictionAffix(a);
  item.prefixes=item.prefixes.filter(retained);
  item.suffixes=item.suffixes.filter(retained);
  for(const def of reserved) {
    const affix=def.affix??makePobMod(item,def.id,()=>random(s));
    if(!affix)return false;
    item[def.side].push(affix);
  }
  for(const [side,limit] of [['prefixes',prefixCount],['suffixes',suffixCount]]) {
    while(item[side].length<limit) {
      const affix=rollPobMod(item,side,()=>random(s),usedAffixGroups(affixes(item)));
      if(!affix)break;
      item[side].push(affix);
    }
  }
  nameItem(item);
  return true;
}
function addInfluence(s,item,influence) {
  const options=influenceOptions(item,influence);
  item.influences=[influence];
  const mod=rollAffix(s,item,options);
  if(!mod)throw Error('当前基底无法添加这个势力的词缀。');
  item[pobMod(mod.id).side].push(mod);
}
function rollRare(s,item,reservedSource,retained=[]){
  const options=rareSourceOptions(item,reservedSource);
  if(!options.length)return false;
  const sources=options.length===1?options[0]:pick(s,options);
  for(const affix of retained)sources.push({side:pobMod(affix.id).side,affix});
  const count=rollRareAffixCount(()=>random(s));
  const protectedAffix=a=>a.fractured||isPobRestrictionAffix(a);
  const reservedPre=item.prefixes.filter(protectedAffix).length+sources.filter(d=>d.side==='prefixes').length;
  const reservedSuffix=item.suffixes.filter(protectedAffix).length+sources.filter(d=>d.side==='suffixes').length;
  const plannedPre=count===4?2:count===6?3:random(s)<.5?2:3;
  const prefixCount=clamp(plannedPre,Math.max(reservedPre,count-3),Math.min(3,count-reservedSuffix));
  return fillAffixes(s,item,prefixCount,count-prefixCount,sources);
}
// 魔法生成形状：1-2 条、最多 1 前 1 后（原版）；第二条几率复用
// 既有蜕变/改造 60%（精确分布未公布，登记等拍板，见边界）。
function rollMagic(s,item){
  fillAffixes(s,item,0,0);
  const target=rollMagicAffixCount(()=>random(s));
  while(item.prefixes.length+item.suffixes.length<target){
    const used=usedAffixGroups(affixes(item));
    const canPre=item.prefixes.length<1&&pobModsForItem(item,'prefixes',used).length>0;
    const canSuf=item.suffixes.length<1&&pobModsForItem(item,'suffixes',used).length>0;
    if(!canPre&&!canSuf)break;
    const pre=canPre&&(!canSuf||random(s)<.5);
    const affix=rollPobMod(item,pre?'prefixes':'suffixes',()=>random(s),used);
    if(!affix)break;
    item[pre?'prefixes':'suffixes'].push(affix);
  }
  nameItem(item);
  return true;
}
function nameItem(item){if(item.rarity==='unique')return;const hash=[...item.id].reduce((v,c)=>(v*31+c.charCodeAt(0))>>>0,7);item.name=item.rarity==='rare'?`${['余烬','暮光','裂风','苍穹','星尘','寂夜'][hash%6]}${['之誓','回响','守望','之握'][Math.floor(hash/6)%4]} · ${item.baseName}`:item.rarity==='magic'?`${item.prefixes[0]?modNameZh(item.prefixes[0].name):''}${item.baseName}${item.suffixes[0]?` · ${modNameZh(item.suffixes[0].name)}`:''}`:item.baseName;}
const uniqueDropPools=new Map();
function uniqueDropPool(level,weaponType){
  const key=level+'|'+(weaponType||'');
  let pool=uniqueDropPools.get(key);
  if(!pool){
    const seen=new Set();pool=[];
    for(const d of SLOTS)for(const def of pobUniquesForSlot(d.id,level,weaponType))
      if(!seen.has(def)){seen.add(def);pool.push(def);}
    Object.freeze(pool);uniqueDropPools.set(key,pool);
  }
  return pool;
}
export function generateItem(s,level=1,rarity='rare',slot,weaponType,uniqueId,mapInfluence){
  level=clamp(Math.floor(level),1,100);
  let unique;
  if(rarity==='unique'){
    if(uniqueId!==undefined){
      unique=pobUniqueDefinition(uniqueId);
      if(!unique||level<unique.dropLevel)throw Error('无效的传奇编号或物等。');
      slot??=unique.slot==='ring'?'ring1':unique.slot;
    }else{
      // 档位权重抽取（plan 第 6 节）：全局合格池先抽档再抽件；
      // 指定部位/武器类型时在限定池内归一化。
      const pool=slot?pobUniquesForSlot(slot,level,weaponType)
        :uniqueDropPool(level,weaponType);
      if(pool.length){
        unique=pickUniqueByTier(pool,()=>random(s));
        slot??=unique.slot==='ring'?(random(s)<.5?'ring1':'ring2'):unique.slot;
      }else rarity='rare';
    }
    if(unique&&weaponType&&unique.weaponType!==weaponType)throw Error('传奇武器类型不符。');
    weaponType??=unique?.weaponType;
  }
  slot??=pick(s,SLOTS).id;
  if(!Object.hasOwn(BASES,slot))throw Error('无效装备部位');
  if(weaponType&&(!WEAPON_TYPES[weaponType]||slot!=='weapon'))throw Error('无效武器类型');
  const def=unique?baseDefinition(unique):pickDropBase(slot,weaponType,level,()=>random(s));
  const item={id:uid(s,'item'),name:'',baseName:def.name,slot,level,rarity,prefixes:[],suffixes:[],quality:0};
  if(slot==='weapon')item.weaponType=def.weaponType;
  applyBase(item,def,()=>random(s));
  itemMetadata(item);
  if(unique)applyPobUnique(item,unique,()=>random(s));
  else if(rarity==='rare'){
    // Reserve a legal, weighted mod before filling the remaining prefix/suffix slots.
    let reserved;
    if(mapInfluence){
      const pool=influenceOptions(item,mapInfluence);
      if(pool.length){
        item.influences=[mapInfluence];
        reserved=rollAffix(s,item,pool);
      }
    }
    rollRare(s,item,undefined,reserved?[reserved]:[]);
  }
  else if(rarity==='magic')rollMagic(s,item);
  else {item.rarity='normal';nameItem(item);}
  rollGeneratedSockets(item,()=>random(s));
  return item;
}
// Fresh item on a named base (merchant exchange results).
export function makeBaseItem(s,english,level=1,rarity='normal'){
  const def=Object.values(ITEM_BASES_ALL).flat().find(b=>b.english===english);
  if(!def)throw Error('未知基底：'+english);
  level=clamp(Math.floor(level)||1,1,100);
  const slot=def.slot==='ring'?'ring1':def.slot;
  const item={id:uid(s,'item'),name:'',baseName:def.name,slot,level,
    rarity,prefixes:[],suffixes:[],quality:0};
  if(slot==='weapon')item.weaponType=def.weaponType;
  applyBase(item,def,()=>random(s));itemMetadata(item);
  if(rarity==='rare')rollRare(s,item,undefined,[]);
  else if(rarity==='magic')rollMagic(s,item);
  else{item.rarity='normal';nameItem(item);}
  rollGeneratedSockets(item,()=>random(s));
  return item;
}
export function createGame(classId='ranger',seed=Number(Date.now())>>>0){
  if(!CLASS_RULES[classId])throw Error('请选择有效职业。');
  const rule=CLASS_RULES[classId];
  const s={version:VERSION,classId,ascendancy:null,ascAllocated:[],level:1,xp:0,currency:Object.fromEntries(CURRENCIES.map(c=>[c.id,0])),inventory:[],stash:[],equipment:Object.fromEntries(SLOTS.map(({id})=>[id,null])),gemInstances:{},gemRuntime:{},pobActiveSkillState:{},deployments:newDeployments(),allocated:[CLASS_START_NODES[classId]],skillId:rule.skill,zoneId:0,highestZone:0,throneRedeemed:0,bandit:null,pantheonMajor:null,pantheonMinor:null,pantheonUpgrades:[],labyrinths:[],offerings:0,league:createLeagueState(),eldritch:createEldritchAtlas(),leagueUi:{},running:false,autoAdvance:false,damageFloatMode:'independent',filterProtect:true,filterProtectTier:LOOT_TUNING.filterProtectTier,lootFilter:{enabled:false,text:'',preset:null,copyOf:null,customId:null,name:null,parsed:null},lootFilterLibrary:[],enemy:null,playerHp:1,log:[],kills:0,deaths:0,elapsed:0,bossKills:0,seed:seed||1,lastSaved:Date.now(),sequence:0,entityNamespace:randomUuid(),zoneKills:Array(ZONES.length).fill(0),bosses:Array(ZONES.length).fill(0),attackTimer:0,enemyTimer:0,recovery:0,inventoryLimit:192,timeRemainder:0,riftTier:0,barrier:0,fortifyTimer:0,fortifyStacks:0,onslaughtUntil:0,ghostCooldown:0,ghostShrouds:0,flaskHealing:0,flaskHealingRate:0,lastDamageAt:-10,lastAttackHitAt:-10,actionCount:0,weaponSwingIndex:0,stunTimer:0,combatTelemetry:[],lootStats:{drops:0,retained:0,salvaged:0,replacements:0,protected:0,uniques:0}};
  Object.assign(s,{flasks:newFlaskSlots(),flaskBag:[],gemQuality:Object.fromEntries(GEM_IDS.map(id=>[id,0])),gems:newGems(),flaskQuality:0,flaskThreshold:.4,flaskEffect:0,supports:[],flaskCharges:30,flaskCooldown:0,fieldMedicineReadyAt:0,autoFlask:true,maps:[],activeMap:null,mapGiftClaimed:false,mapCompletions:Array(16).fill(false),mapCompletionLayouts:[],benchUnlocks:[],jewelBag:[],jewels:{},clusterAlloc:{},mapHunt:'',autoMaps:false});
  syncInventoryLimit(s);
  ensureExpedition(s);s.retreat=null;s.failedEncounter=false;
  s.passiveRebuild=false;
  s.passiveTreeVersion=TREE_VERSION;
  // Crafting bench recipe groups unlocked by unveiling (see unveil.mjs).
  s.benchUnlocks=[];
  s.vaalBuffs=[];
  s.activeEffects=[];
  s.stance = 'blood';
  s.stanceReadyAt = 0;
  s.vaalBuffs = [];
  s.activeEffects = [];
  s.warcryExerts = [];
  s.warcryEvents = [];
  s.delayedLifeLoss = [];
  s.leech=createLeechState();
  s.charges=createCharges();
  s.manaFlask=newManaFlask(s.level);
  s.playerAilments=newPlayerAilments();
  s.rage=newRage();
  // Trap/mine/banner state (2026-12-27): detonation threshold in mines,
  // Valour pool and the placed banner aura.
  s.mineDetonateThreshold=5;
  s.mineDetonationLog=[];
  s.valour=0;
  s.placedBanner=null;
  s.placedBanners=[];
  s.bannerStageGainLog=[];
  s.bannerStages={};
  s.dreadFortifyBonus=0;
  s.dreadFortifyUntil=0;
  s.recoup=newRecoup();
  s.recent={};
  s.supportState=newSupportState();
  s.wardBrokenUntil=0;
  s.clearProgress=0;
  if(s.leagueUi?.ultimatum){s.leagueUi.ultimatum=null;s.leagueUi.ultimatumForce=0;
    addLog(s,'boss','终局试炼失败：累积奖励全失。');}
  s.socketSlot='weapon';
  s.allies=newAllies();
  s.hunt=newHunt();
  s.strategy=newStrategy();
  s.idlePlans=[];
  s.equipment.weapon=generateItem(s,1,'normal','weapon',rule.weapon);
  applyBase(s.equipment.weapon,basesFor('weapon',rule.weapon).find(b=>b.name===rule.base),()=>.5);
  s.equipment.weapon.name=rule.base;
  s.equipment.weapon.sockets=createSocketLayout(rollSocketColours(2,baseDefinition(s.equipment.weapon)?.requirements,()=>random(s)),[[0,1]]);
  s.equipment.weapon.sockets.gemIds[0]=createGemInstance(s,rule.skill).id;
  for(const [i,baseId] of [[0,'life-small'],[1,'mana-small']]){
    const f=generateFlask(()=>random(s),1,uid(s,'flask'));f.baseId=baseId;f.name=flaskBase(baseId).name;f.rarity='normal';f.affixes=[];
    s.flasks[i].flask=f;s.flasks[i].charges=flaskChargesMax(f);Object.assign(s.flasks[i],defaultFlaskConfig(f));
  }
  // 开局职业宝石（2026-12-31 用户纠正）：只给职业对应属性颜色、
  // 需求等级 1 的可获取 3.19 宝石各 1 颗 1 级，不是全部宝石。
  // 纯职业一色、混合职业两色、贵族三色；职业初始技能已镶嵌在
  // 起始武器上，仓库里另有一颗同名 1 级。
  const starterColors={warrior:['red'],ranger:['green'],witch:['blue'],duelist:['red','green'],templar:['red','blue'],shadow:['green','blue'],scion:['red','green','blue']}[classId]||[];
  const starterPool=[...SKILLS,...SUPPORTS].filter(g=>g.unlockLevel===1&&isGemAcquireable(g.id)&&(gemDefinition(g.id)?.attributeColors||[]).some(color=>starterColors.includes(color)));
  for(const gem of starterPool)createGemInstance(s,gem.id);
  // Sync the skill/quality projection so a matching starter socket colour
  // shows its +10 quality bonus from the first frame, not after an action.
  syncSkillProjection(s);
  s.playerHp=getStats(s).maxHp;
  s.mana=getStats(s).maxMana;
  addLog(s,'system','你在余烬海岸醒来。微弱的火光，仍在掌心跳动。');
  addLog(s,'system',`你选择了${CLASSES.find(c=>c.id===classId).name}。出身无法更改；随身只有${rule.base}和一瓶生命药剂。`);
  return s;
}
function supportInstancesFor(s, group, skill) {
  const active = group.active.find(member => member.definition?.id === skill.id);
  const activeSource = GEM_LEVEL_DATA[skill.id]?.sourceSkillDefinition;
  const skillTypes = activeSource?.skillTypes ?? active?.definition?.skillTypes ?? skill.pob?.skillTypes ?? [];
  // Virtual members (unique/corruption/affix injected supports) ride
  // group.supports from gem-loadout; same-name supports keep only the
  // highest level, ties keep the manually socketed gem and its quality.
  const candidates = group.supports.flatMap(member => member.instance && member.definition ? [{
    definitionId:member.definition.id,
    instanceId:member.instance.id,
    effectiveLevel:member.instance.level + (member.levelBonus || 0),
    order:[member.socketIndex],
    member,
  }] : []);
  const pobCandidates = candidates.filter(candidate =>
    GEM_LEVEL_DATA[candidate.definitionId]?.sourceSkillDefinition?.support,
  );
  const resolved = [
    ...resolvePobSupportCandidates(skillTypes, pobCandidates, activeSource),
    ...candidates.filter(candidate => {
      const support = SUPPORTS.find(entry => entry.id === candidate.definitionId);
      const hasPobSupportDefinition = Boolean(
        GEM_LEVEL_DATA[candidate.definitionId]?.sourceSkillDefinition?.support,
      );
      return Boolean(support && !hasPobSupportDefinition && canSupport(support, skill));
    }),
  ];
  const bestById = new Map();
  for (const candidate of resolved) {
    if (!candidate.member) continue;
    const support = SUPPORTS.find(entry => entry.id === runtimeSupportId(candidate.definitionId))
      ?? candidate.member.definition;
    if (!support) continue;
    const entry = {...candidate.member, support};
    const previous = bestById.get(support.id);
    const levelOf = member => member.instance.level + (member.levelBonus || 0);
    if (!previous || levelOf(entry) > levelOf(previous) ||
        (levelOf(entry) === levelOf(previous) && previous.sourceKind && !entry.sourceKind)) {
      bestById.set(support.id, entry);
    }
  }
  return [...bestById.values()].sort((left, right) => left.socketIndex - right.socketIndex);
}

function activeGemContexts(s) {
  const contexts = equippedGemGroups(s).flatMap(group => group.active.flatMap(active => {
    const skill = skillForId(active.definition?.id);
    if (!skill || !active.instance || isCurseGem(active.definition.id)) return [];
    // Equipped reservations act through applyAuras. Only mines and minions
    // also have an independent action on the encounter clock.
    if (active.definition.category === 'persistent' && !skill.effects?.minion &&
        !active.definition.deploymentEffectRules?.length &&
        !isBannerId(active.definition.id)) return [];
    return [{...active, group, item:s.equipment[group.equipmentSlot], equipmentSlot:group.equipmentSlot, skill,
      supportInstances:supportInstancesFor(s, group, skill)}];
  }));
  const slotOrder = new Map(SLOTS.map((slot, index) => [slot.id, index]));
  return contexts.sort((left, right) =>
    slotOrder.get(left.equipmentSlot) - slotOrder.get(right.equipmentSlot) ||
    left.socketIndex - right.socketIndex || left.group.start - right.group.start);
}

function syncSkillProjection(s) {
  const contexts = activeGemContexts(s);
  const active = contexts[0];
  // No fallback skill (2026-12-30): only a physically socketed active
  // gem on equipped gear drives auto-cast. No such gem means no skill.
  s.skillId = active?.definition.id ?? null;
  // Legacy socketSlot consumers follow the primary gem's item; the
  // main link itself is derived from all equipment in socketInfo.
  s.socketSlot = active?.equipmentSlot ?? null;
  s.supports = active?.supportInstances.filter(member => !member.sourceKind).map(member => member.definition.id) ?? [];
  // Reuse the projection objects: rebuilding the full gem catalogue
  // on every kill was pure allocation churn in long simulations.
  s.gems ??= newGems();
  s.gemQuality ??= Object.fromEntries(GEM_IDS.map(id => [id, 0]));
  for (const id of GEM_IDS) {
    const entry=s.gems[id]??={level:1,xp:0};
    entry.level=1;entry.xp=0;s.gemQuality[id]=0;
  }
  const seen = new Set();
  for (const group of equippedGemGroups(s)) {
    for (const member of group.members) {
      if (!member.instance || seen.has(member.definition.id)) continue;
      seen.add(member.definition.id);
      if (Object.hasOwn(s.gems, member.definition.id)) {
        s.gems[member.definition.id].level = member.instance.level + (member.levelBonus || 0);
        s.gems[member.definition.id].xp = member.instance.xp;
        s.gemQuality[member.definition.id] = member.instance.quality + member.qualityBonus;
      }
    }
  }
}

function socketedSkillInstance(s, skillId) {
  const owned = Object.values(s.gemInstances).find(gem => gem.definitionId === skillId);
  // 3.20+ and transfigured gems are sealed: no new copies from any
  // entrance; an already-owned copy may still be socketed.
  if (!owned && !isGemAcquireable(skillId))
    return {ok:false, message:'该技能石已封存（3.20+ / 异变版）。'};
  const instance = owned ?? createGemInstance(s, skillId);
  const groups = equippedGemGroups(s);
  // Already socketed: keep its place, the main link follows the gem.
  const existing = groups.flatMap(group => group.members)
    .find(member => member.instance?.id === instance.id);
  if (existing) {
    syncSkillProjection(s);
    return {ok:true, instance};
  }
  // Otherwise replace the current primary gem in its own group, or
  // use the first socketed item when no primary exists yet.
  const layout = socketInfo(s);
  const primaryGroup = groups.find(group =>
    group.itemId === layout.mainItemId &&
    group.indexes.includes(layout.mainSocketIndex));
  const slot = primaryGroup?.equipmentSlot ??
    Object.keys(s.equipment).find(candidate => s.equipment[candidate]?.sockets?.gemIds?.length);
  if (!slot) return {ok:false, message:'没有可用的技能石插槽。'};
  const item = s.equipment[slot];
  const socketIndex = primaryGroup ? layout.mainSocketIndex : 0;
  const result = socketGemInstance(s, {itemId:item.id, socketIndex, instanceId:instance.id});
  if (!result.ok) return result;
  syncSkillProjection(s);
  return {ok:true, instance};
}

function toggleSocketedSupport(s, supportId) {
  const groups = equippedGemGroups(s);
  const layout = socketInfo(s);
  const group = groups.find(candidate => candidate.itemId === layout.mainItemId &&
      candidate.indexes.includes(layout.mainSocketIndex)) ??
    groups.find(candidate => candidate.active.length);
  if (!group) return {ok:false, message:'请先装配主动技能石。'};
  const support = SUPPORTS.find(candidate => candidate.id === supportId);
  const skill = group.active[0]?.definition;
  if (!support || !skill || !canSupport(support, skill)) {
    return {ok:false, message:'该辅助不支持当前主技能。'};
  }
  // Equipment-granted supports are not socketed gems: toggling the
  // manual gem must not unsocket the host's first socket.
  const existing = group.supports.find(member => member.definition?.id === supportId && !member.sourceKind);
  if (existing) {
    const result = unsocketGemInstance(s, {itemId:group.itemId, socketIndex:existing.socketIndex});
    if (!result.ok) return result;
  } else {
    const index = group.indexes.find(socketIndex => s.equipment[group.equipmentSlot].sockets.gemIds[socketIndex] === null);
    if (index === undefined) return {ok:false, message:'辅助插槽已满，请先卸下一枚。'};
    const ownedSupport = Object.values(s.gemInstances).find(gem => gem.definitionId === supportId);
    if (!ownedSupport && !isGemAcquireable(supportId))
      return {ok:false, message:'该辅助宝石已封存（3.20+）。'};
    const instance = ownedSupport ?? createGemInstance(s, supportId);
    const result = socketGemInstance(s, {itemId:group.itemId, socketIndex:index, instanceId:instance.id});
    if (!result.ok) return result;
  }
  syncSkillProjection(s);
  return {ok:true};
}

function awardGemInstanceXp(s, context, instance, xp, factor, stats) {
  if (!instance || !Object.hasOwn(s.gemInstances, instance.id)) return;
  const gained = Math.floor(xp * factor);
  if (gained <= 0) return;
  const definitionId = instance.definitionId;
  const cap = gemTrainingCap(definitionId);
  if (instance.level >= cap) {
    instance.xp = 0;
    return;
  }
  instance.xp += gained;
  let leveled = false;
  while (instance.level < cap && instance.xp >= gemXpForLevel(instance.level)) {
    const nextLevel = instance.level + 1;
    let requirementContext = context;
    if (context && instance.id !== context.instance.id) {
      const support = SUPPORTS.find(candidate => candidate.id === runtimeSupportId(definitionId));
      const member = context.group.supports.find(candidate => candidate.instance?.id === instance.id);
      const selected = context.supportInstances.filter(candidate => candidate.support.id !== definitionId);
      if (support && member) selected.push({...member, instance, support});
      requirementContext = {...context, supportInstances:selected};
    }
    const reason = requirementContext
      ? withGemContext(s, requirementContext, () =>
        gemRequirementReason(s, definitionId, stats, nextLevel))
      : gemRequirementReason(s, definitionId, stats, nextLevel);
    if (reason) {
      instance.xp = gemXpForLevel(instance.level);
      break;
    }
    instance.xp -= gemXpForLevel(instance.level);
    instance.level = nextLevel;
    leveled = true;
  }
  if (instance.level === cap) instance.xp = 0;
  if (leveled) {
    const name = gemDefinition(definitionId)?.name ?? definitionId;
    addLog(s, 'level', `${name} 升至 ${instance.level} 级。`);
  }
}

// The Hungry Loop consumes socketed uncorrupted supports at maximum
// level (up to 4); consumed supports then support socketed gems at
// that level through the injection channel.
function consumeHungryLoopSupports(s) {
  for (const slot of ['ring1', 'ring2']) {
    const item = s.equipment?.[slot];
    if (!item?.sockets || !itemSocketedLines(item)?.hungryLoop) continue;
    item.consumedSupports ??= [];
    if (item.consumedSupports.length >= 4) continue;
    for (const group of equippedGemGroups(s).filter(g => g.itemId === item.id)) {
      for (const member of group.supports) {
        if (member.sourceKind || !member.instance || !member.definition) continue;
        if (member.instance.level < gemTrainingCap(member.definition.id)) continue;
        if (item.consumedSupports.length >= 4) break;
        item.consumedSupports.push({id:member.definition.id, level:member.instance.level});
        item.sockets.gemIds[member.socketIndex] = null;
        delete s.gemInstances[member.instance.id];
        addLog(s, 'level', `饥饿之环吞噬了${member.definition.name ?? member.definition.id}。`);
      }
    }
  }
}
function grantEquippedGemXp(s, xp, stats) {
  // Ashes of the Stars style lines: gem experience only, never character.
  xp = Math.floor(xp * (1 + Math.max(0, (stats ?? getStats(s)).gemExperiencePct || 0)));
  const awards = new Map();
  const previousLevels = new Map(Object.entries(s.gemInstances).map(([id, instance]) => [id, instance.level]));
  const contexts = activeGemContexts(s);
  const contextByGroup = new Map();
  for (const context of contexts) {
    if (!contextByGroup.has(context.group.id)) contextByGroup.set(context.group.id, context);
    const {stats, support} = statsForGemContext(s, context);
    if (!stats.gemLayout.mainActive) continue;
    awards.set(context.instance.id, {context, instance:context.instance, factor:(context.xpFactor || 1), stats});
    const group = context.group;
    for (const member of group.supports) {
      if (member.sourceKind) continue; // injected supports gain no XP
      if (member.instance && member.instance.id !== context.instance.id && !awards.has(member.instance.id)) {
        awards.set(member.instance.id, {context, instance:member.instance, factor:(member.xpFactor || 1), stats});
      }
    }
  }
  const fallbackContext = contexts[0] ?? null;
  const fallbackStats = fallbackContext ? null : getStats(s);
  for (const group of equippedGemGroups(s)) {
    const context = contextByGroup.get(group.id) ?? fallbackContext;
    const stats = context ? statsForGemContext(s, context).stats : fallbackStats;
    for (const member of group.persistent) {
      if (!member.instance || !member.definition || awards.has(member.instance.id)) continue;
      awards.set(member.instance.id, {context, instance:member.instance, factor:(member.xpFactor || 1), stats});
    }
  }
  for (const {context, instance, factor, stats} of awards.values()) {
    awardGemInstanceXp(s, context, instance, xp, factor, stats);
  }
  consumeHungryLoopSupports(s);
  syncSkillProjection(s);
  return [...awards.keys()].some(id => s.gemInstances[id].level !== previousLevels.get(id));
}

// Vaal soul gating (2026-12-31 user decision): no souls -> cast the
// normal version granted by the Vaal gem (same level/quality/supports),
// souls full -> cast the Vaal version. Minion Vaal gems keep the ally
// base-fallback path; persistent-aura bases reserve through auras.mjs.
function vaalBaseContext(s, context) {
  const baseId = vaalBaseSkillId(context.instance.definitionId);
  if (!baseId) return null;
  const baseSkill = skillForId(baseId);
  if (!baseSkill || baseSkill.effects?.minion) return null;
  const baseDefinition = gemDefinition(baseId);
  if (baseDefinition && POB_PERSISTENT_EFFECT_GEMS.some(gem => gem.id === baseId)) return null;
  return {...context, skill:baseSkill,
    // Clone the instance under the base id so instance-keyed Vaal
    // branches (vaal buffs, ancestral totem limits) never fire for
    // the normal cast; runtime stays keyed by the same instance id.
    instance:{...context.instance, definitionId:baseId},
    definition:baseDefinition ? {...baseDefinition} : {...context.definition, id:baseId},
    supportInstances:supportInstancesFor(s, context.group, baseSkill),
    vaalFallback:true, vaalDefinitionId:context.instance.definitionId};
}
function vaalFallbackContext(s, context) {
  if (vaalSoulCost(s, context.instance.id) === null) return null;
  if (canPayVaalSkill(s, context.instance.id)) return null;
  return vaalBaseContext(s, context);
}
// A deployment keeps the skill version it was cast as: a normal-version
// trap/totem thrown while souls were short still pulses as the normal
// version after souls fill, and vice versa.
function deploymentContext(s, contexts, deployment) {
  const context = contexts.find(candidate => candidate.instance.id === deployment.sourceId);
  if (!context || !deployment.skillId || deployment.skillId === context.skill.id
      || deployment.skillId === context.instance.definitionId) return context;
  return vaalBaseContext(s, context) ?? context;
}
function syncAllySoulProjection(s) {
  const primary=activeGemContexts(s)[0];
  if(primary&&vaalSoulCost(s,primary.instance.id)!==null){
    const cost=vaalSoulCost(s,primary.instance.id),runtime=gemRuntimeFor(s,primary.instance.id);
    s.allies.soulCharges=runtime.storedUses*cost+runtime.vaalSouls;
    s.allies.soulReadyAt=s.elapsed+(runtime.soulPreventionRemaining||0);
  }
}
// Souls per pack member (2026-12-31 user decision): hooked into the
// per-member loot settlement point, which fires exactly once per
// member (leader/boss included), so souls arrive as members die and
// never double-count. Boss members pay the boss amount; every other
// member pays 1 (minion Vaal gems no longer get a flat 6 per pack).
function grantVaalSoulsForMember(s, kind, isBoss=false) {
  for (const context of activeGemContexts(s)) {
    if (vaalSoulCost(s, context.instance.id) === null) continue;
    const {stats} = statsForGemContext(s, context);
    if (stats.gemLayout.mainActive) {
      gainVaalSouls(s, context.instance.id, isBoss ? 12 : 1);
    }
  }
  syncAllySoulProjection(s);
}

const gemCalculationContexts = new WeakMap();
function withGemContext(s, context, callback) {
  const previousContext = gemCalculationContexts.get(s);
  const previous = {skillId:s.skillId, supports:s.supports, gems:s.gems, gemQuality:s.gemQuality, socketSlot:s.socketSlot, activeGemInstanceId:s.activeGemInstanceId};
  // These catalogues contain every skill, but a context overrides only
  // its own gem and linked supports. Copying both entire catalogues on
  // every panel/hit dominated the browser tick with several active gems.
  // Save just the touched keys; finally also restores nested contexts.
  const gems = s.gems;
  const quality = s.gemQuality;
  const overridden = new Map();
  const project = (id, member) => {
    if (!overridden.has(id)) overridden.set(id, {
      gemOwn:Object.hasOwn(gems, id), gem:gems[id],
      qualityOwn:Object.hasOwn(quality, id), quality:quality[id],
    });
    gems[id] = {level:member.instance.level + (member.levelBonus || 0), xp:member.instance.xp};
    quality[id] = member.instance.quality + member.qualityBonus;
  };
  for (const member of [...context.supportInstances, context]) {
    project(member.definition.id, member);
    if (member.support?.id) project(member.support.id, member);
  }
  s.skillId = context.skill.id;
  s.socketSlot = context.equipmentSlot;
  s.supports = context.supportInstances.filter(member => !member.sourceKind).map(member => member.support.id);
  s.gems = gems;
  s.gemQuality = quality;
  s.activeGemInstanceId = context.instance.id;
  gemCalculationContexts.set(s, context);
  try {
    return callback();
  } finally {
    for (const [id, entry] of overridden) {
      if (entry.gemOwn) gems[id] = entry.gem; else delete gems[id];
      if (entry.qualityOwn) quality[id] = entry.quality; else delete quality[id];
    }
    s.skillId = previous.skillId;
    s.supports = previous.supports;
    s.gems = previous.gems;
    s.gemQuality = previous.gemQuality;
    s.socketSlot = previous.socketSlot;
    if(previous.activeGemInstanceId===undefined)delete s.activeGemInstanceId;
    else s.activeGemInstanceId=previous.activeGemInstanceId;
    if (previousContext) gemCalculationContexts.set(s, previousContext);
    else gemCalculationContexts.delete(s);
  }
}

function statsForGemContext(s, context) {
  return withGemContext(s, context, () => {
    const stats = getStats(s, context);
    return {stats, support:supportBonuses(s, stats)};
  });
}
// Tempest Shield (3.19): a reservation buff, not an action skill, so
// it never enters activeGemContexts; its block-triggered bolt still
// settles as a spell in its own gem context (linked supports,
// Battlemage, spell increased/more, penetration and crit all read the
// same calculateStats pipeline as any triggered spell). Returns null
// unless the buff is actually up (shield equipped, reservation paid).
export function tempestShieldContext(s) {
  for (const group of equippedGemGroups(s)) {
    const member = group.persistent.find(entry =>
      entry.definition?.id === 'pob-tempest-shield' && entry.instance);
    if (!member) continue;
    const skill = skillForId(member.definition.id);
    if (!skill) return null;
    return {...member, group, item:s.equipment[group.equipmentSlot],
      equipmentSlot:group.equipmentSlot, skill,
      supportInstances:supportInstancesFor(s, group, skill)};
  }
  return null;
}
export function tempestShieldStats(s) {
  const context = tempestShieldContext(s);
  if (!context) return null;
  const {stats, support} = statsForGemContext(s, context);
  if (!stats.persistentSkillStatus?.[context.instance.id]?.active) return null;
  return {context, stats, support};
}
// Expected bolt DPS for panel/offline: average mitigated bolt hit
// (crit expectation inside averageHit) x blocks per second against
// the panel ordinary monster -- enemy base interval 1/1.2s, evaded or
// dodged hits never reach the block roll, attack/spell channels roll
// independently and one blocked hit triggers one bolt. Chain into
// the pack is clear speed only and stays out of the single-target
// panel number, matching the pack-multiplier abstraction.
export function tempestShieldExpectedDps(s, mainStats) {
  const tempest = tempestShieldStats(s);
  if (!tempest) return null;
  const channels = enemyHitChannels(s, mainStats);
  const attackBlock = channels.attack
    ? Math.max(mainStats.block || 0, mainStats.projectileBlockChance || 0) : 0;
  const spellBlock = channels.spell ? (mainStats.spellBlock || 0) : 0;
  const blockChance = 1 - (1 - attackBlock) * (1 - spellBlock);
  const reachBlock = (1 - clamp(mainStats.evasion || 0, 0, .95))
    * (1 - clamp(mainStats.attackDodgeChance || 0, 0, 1));
  const blocksPerSecond = 1.2 * reachBlock * blockChance;
  return {hit: tempest.stats.averageHit || 0, blocksPerSecond,
    dps: (tempest.stats.averageHit || 0) * blocksPerSecond};
}
// Player action cadence for one gem context; totem placement speed
// (Focused Ballista) shortens placement without touching the totem's
// own attack interval.
const actionIntervalOf = stats =>
  stats.interval / (1 + (stats.totemPlacementSpeedPct || 0));

const deploymentKindOrder = ['trap', 'mine', 'totem', 'brand'];

// Every totem placement feeds the "summoned a Totem Recently" gates;
// Snaring Spirits hinders the enemy (30% reduced movement/action speed
// for the standard 4s hinder duration) and Ancestral Inspiration
// grants Arcane Surge (4s base buff duration).
function noteTotemSummon(s, stats) {
  s.recent.totemSummon = s.elapsed;
  if (stats?.hinderOnTotemSummon && s.enemy) {
    s.enemy.hinderedUntil = s.elapsed + 4; s.enemy.hinderSlowPct = .3;
  }
  if (stats?.totemSummonTauntSeconds && s.enemy?.hp > 0)
    applyTaunt(s.enemy, {kind:'totem', id:'mastery'}, s.elapsed,
      stats.totemSummonTauntSeconds);
  if (stats?.arcaneSurgeOnTotemSummon)
    s.arcaneSurgeUntil = Math.max(s.arcaneSurgeUntil || 0, s.elapsed + 4);
}

// "Remove Bleeding when you use a Guard Skill" mastery. (The Corrupted
// Blood twin has no player-side corrupted-blood state to remove.)
function noteGuardUse(s, stats, definitionId) {
  if (ACTIVE_EFFECT_DEFINITIONS[definitionId]?.kind !== 'guard') return;
  if (stats?.guardRemovesBleeding && s.playerAilments) s.playerAilments.bleeds = [];
  if (stats?.guardUseManaRecoverPct)
    s.manaRecoverOverTime = {until:s.elapsed + 1,
      rate:(stats.maxMana || 0) * stats.guardUseManaRecoverPct};
}

// Remove oldest deployments of a kind until the armed total fits.
function trimDeployments(s, kind, limit) {
  if (!Number.isFinite(limit)) return;
  let total = s.deployments.instances.reduce((sum, d) =>
    d.kind === kind && d.status === 'active' ? sum + d.count : sum, 0);
  for (const d of [...s.deployments.instances]) {
    if (total <= limit) break;
    if (d.kind !== kind || d.status !== 'active') continue;
    const cut = Math.min(d.count, total - limit);
    total -= cut;
    if (cut >= d.count) removeDeployment(s.deployments, d.id);
    else d.count -= cut;
  }
}

// Trap trigger/throw event hooks (legendary contract): charge chances,
// life/ES recovery and phasing driven by stats keys, plus the Charged
// Traps support chances folded into supportBonuses.
function trapEventHooks(s, stats, event, support) {
  const roll = chance => chance > 0 && random(s) < Math.min(1, chance);
  if (s.charges?.enabled) {
    const chances = event === 'trigger' ? {
      power:stats.powerChargeOnTrapTriggerChance || 0,
      frenzy:stats.frenzyChargeOnTrapTriggerChance || 0,
      endurance:stats.enduranceChargeOnTrapTriggerChance || 0,
    } : {
      power:stats.powerChargeOnTrapThrowChance || 0,
      frenzy:stats.frenzyChargeOnTrapThrowChance || 0,
      endurance:stats.enduranceChargeOnTrapThrowChance || 0,
    };
    for (const [type, chance] of Object.entries(chances))
      if (roll(chance)) grantSkillCharge(s.charges, type);
    // Slavedriver's Hand: one random charge type on trap trigger.
    if (event === 'trigger' && roll(stats.randomChargeOnTrapTriggerChance || 0))
      grantSkillCharge(s.charges,
        ['endurance', 'frenzy', 'power'][Math.floor(random(s) * 3)]);
  }
  if (event === 'throw' && stats.movementSpeedOnTrapThrowPct) {
    // Deerstalker: movement speed window on throwing a trap.
    s.trapThrowMoveSpeedUntil = Math.max(s.trapThrowMoveSpeedUntil || 0,
      s.elapsed + (stats.movementSpeedOnTrapThrowSeconds || 0));
  }
  if (event === 'trigger') {
    if (stats.lifeOnTrapTriggerPct)
      s.playerHp = Math.min(lifeRecoveryLimit(s, stats),
        s.playerHp + stats.fullLife * stats.lifeOnTrapTriggerPct);
    if (stats.energyShieldOnTrapTriggerPct)
      s.barrier = Math.min(stats.barrierMax,
        s.barrier + stats.barrierMax * stats.energyShieldOnTrapTriggerPct);
    // Tinkerskin flat recovery on trap trigger.
    if (stats.lifeOnTrapTriggerFlat)
      s.playerHp = Math.min(lifeRecoveryLimit(s, stats),
        s.playerHp + stats.lifeOnTrapTriggerFlat);
    if (stats.energyShieldOnTrapTriggerFlat)
      s.barrier = Math.min(stats.barrierMax,
        s.barrier + stats.energyShieldOnTrapTriggerFlat);
    if (stats.phasingOnTrapTriggerSeconds
        && roll(stats.phasingOnTrapTriggerChance ?? 1))
      s.phasingUntil = Math.max(s.phasingUntil || 0,
        s.elapsed + stats.phasingOnTrapTriggerSeconds);
    if (stats.arcaneSurgeOnTrapTrigger)
      s.arcaneSurgeUntil = Math.max(s.arcaneSurgeUntil || 0, s.elapsed + 4);
    // Kongming's Stratagem: Fog of War on trap trigger.
    fireUniqueSkillEvent(s, 'trapTrigger', stats, {});
  }
}

// --- Brand / totem deployment identity (3.19) ---
// Brands: at most 3 exist (additionalBrands raises the total, never the
// per-cast count); one attaches to an enemy by default (Runebinder and
// Wintertide raise the attached cap). Attached and detached brands run
// independent duration clocks; only attached brands activate, on the
// gem's inherent activation interval, not the cast interval.
// Totems: every totem counts against one global applicable limit;
// at the limit placement stops (no pay, no replace, no phase reset).
const ARCANE_BRAND_ID = 'pob-brand-support';
const BRAND_RECALL_ID = 'pob-brand-recall';
const TOOL_TOTEM_IDS = new Set([
  'pob-rejuvenation-totem', 'pob-vaal-rejuvenation-totem',
  'pob-decoy-totem', 'pob-devouring-totem',
]);
const activeDeployments = (s, kind) => (s.deployments?.instances || [])
  .filter(d => d.kind === kind && d.status === 'active');
const deploymentTotal = (s, kind) => activeDeployments(s, kind)
  .reduce((sum, d) => sum + d.count, 0);
// Panel stats carry non-enumerable fields (weaponHands etc.); a plain
// spread clone would drop them and break combat settlement.
function cloneStats(stats, overrides) {
  const clone = Object.create(Object.getPrototypeOf(stats),
    Object.getOwnPropertyDescriptors(stats));
  for (const [key, value] of Object.entries(overrides))
    Object.defineProperty(clone, key,
      {value, writable: true, enumerable: true, configurable: true});
  return clone;
}
const memberQuality = member => member.instance.quality + (member.qualityBonus || 0);
// A support only counts when the eligibility layer selected it for this
// context; group membership alone would let an ineligible link convert
// a native totem/brand or grant Multiple Totems to the wrong skill.
function contextSupportMember(context, ids) {
  if (!context) return null;
  if (context.supportInstances)
    return context.supportInstances.find(member => ids.includes(member.definition?.id)) ?? null;
  return groupSupportMember(context.group ?? {supports:[]}, ids);
}
function brandTotalLimit(stats) {
  return Math.max(0, 3 + Math.trunc(stats.additionalBrands || 0));
}
function brandAttachedLimit(definitionId, stats) {
  const constants = GEM_LEVEL_DATA[definitionId]?.constantStats ?? {};
  return Math.max(0, (constants.base_number_of_sigils_allowed_per_target ?? 1)
    + (constants['active_skill_brands_allowed_on_enemy_+'] || 0)
    + (stats.runebinder ? 1 : 0));
}
const attachedBrandCount = s => activeDeployments(s, 'brand')
  .filter(d => d.attached).length;
function setBrandAttached(s, deployment, attached) {
  deployment.attached = attached;
  const remaining = attached
    ? deployment.attachedRemaining : deployment.detachedRemaining;
  deployment.expiresAt = remaining === null ? null : s.elapsed + remaining;
}
function promoteDetachedBrands(s, stats) {
  const brands = activeDeployments(s, 'brand')
    .sort((a, b) => a.startedAt - b.startedAt || a.id - b.id);
  for (const deployment of brands) {
    if (deployment.attached) continue;
    const definitionId = deployment.definitionId
      ?? s.gemInstances?.[deployment.sourceId]?.definitionId;
    if (attachedBrandCount(s) < brandAttachedLimit(definitionId, stats))
      setBrandAttached(s, deployment, true);
  }
}
// Creating past the total cap replaces an old brand: detached brands go
// first (oldest first), then attached brands (oldest first).
function makeRoomForBrands(s, stats, incoming) {
  let excess = activeDeployments(s, 'brand').length + incoming
    - brandTotalLimit(stats);
  while (excess > 0) {
    const brands = activeDeployments(s, 'brand')
      .sort((a, b) => a.startedAt - b.startedAt || a.id - b.id);
    const victim = brands.find(d => !d.attached) ?? brands[0];
    if (!victim) break;
    removeDeployment(s.deployments, victim.id);
    excess--;
  }
  promoteDetachedBrands(s, stats);
}
function nativeTotemExtraLimit(definitionId) {
  return ANCESTRAL_TOTEMS[definitionId]?.additionalTotemLimit
    || GEM_LEVEL_DATA[definitionId]?.constantStats
      ?.number_of_additional_totems_allowed || 0;
}
function totemLimitForContext(context, stats) {
  const info = totemInfoForContext(context, stats);
  if (info) return info.limit;
  const multiple = contextSupportMember(context, [MULTIPLE_TOTEMS_ID]);
  return totemLimitFor(stats, {multiple: !!multiple,
    extraLimit: nativeTotemExtraLimit(context?.instance?.definitionId)});
}
const totemPlaceAllowance = (s, limit, placeCount) => Math.max(0,
  Math.min(placeCount, limit - deploymentTotal(s, 'totem')));
// One increased-duration pool (specific + generic), then every
// more/less duration source multiplies: skillDurationFactor, linked
// support duration (More/Less Duration, Swiftbrand is separate below)
// and socketed duration factor.
function deploymentDurationFactor(stats, support, specificPct) {
  return Math.max(.01, 1 + (specificPct || 0) + (stats.skillDurationPct || 0))
    * (stats.skillDurationFactor ?? 1) * (support?.duration ?? 1)
    * (stats.socketedDurationFactor ?? 1);
}
function brandActivationInterval(context, stats, support) {
  const definitionId = context.instance.definitionId;
  const constants = GEM_LEVEL_DATA[definitionId]?.constantStats ?? {};
  const base = (constants.base_sigil_repeat_frequency_ms ?? 1000) / 1000;
  const quality = memberQuality(context);
  const qualityFrequency = Math.trunc(
    (GEM_LEVEL_DATA[definitionId]?.qualityStats?.['sigil_repeat_frequency_+%'] || 0)
    * quality) / 100;
  // Increased activation frequency is one pool (passive/unique channel
  // brandFrequencyPct, Swiftbrand quality); Swiftbrand's more and
  // Arcanist Brand's cast-speed scaling multiply separately.
  let factor = Math.max(.01, 1 + (stats.brandFrequencyPct || 0)
      + (support.brand?.frequencyPct || 0) + qualityFrequency)
    * (support.brand?.activationMore ?? 1);
  if (definitionId === ARCANE_BRAND_ID)
    factor *= Math.max(.01, 1 + (stats.castSpeed || 0)) * (support.speed || 1);
  return base / Math.max(.01, factor);
}
// Pre-checkable deployment plan: attackEnemy asks before paying, so a
// full totem limit (or a non-deployment skill) never spends mana and a
// deployment cast never also lands a direct hit.
function deploymentPlanForAction(s, stats, support) {
  const context = gemCalculationContexts.get(s);
  if (!context?.instance || !s.enemy || s.deployments.targetAt === null) return null;
  const effectiveId = context.vaalFallback ? context.definition.id : context.instance.definitionId;
  const profile = pobGemDeploymentProfile(effectiveId, {
    level:stats.gemLevel ?? context.instance.level,
  });
  // Ancestral totems restored from 3.19 deploy like native totems;
  // their data lives in ancestral-totems.mjs, not the PoB profile.
  const ancestral = ANCESTRAL_TOTEMS[effectiveId] ?? null;
  // Support-converted trap/mine (Trap / Blastchain / High-Impact
  // supports): the host skill has no native deployment evidence, the
  // support supplies the deployment kind.
  const convertedKind = stats.trapMode && stats.trapSupport?.enabled ? 'trap'
    : stats.mineMode && stats.mineSupport?.enabled ? 'mine' : null;
  if (!ancestral && profile?.runtimeProfileStatus.status !== 'present'
      && !convertedKind) return null;
  const evidence = profile ? deploymentKindOrder.flatMap(kind =>
    profile.deploymentEvidence.filter(entry =>
      entry.kind === kind && entry.relationship === 'direct'))[0] : null;
  if (!evidence && !convertedKind && !ancestral) return null;
  const kind = ancestral ? 'totem' : evidence?.kind ?? convertedKind;
  const sourceCounts = (profile?.countCapacity.sourceStats ?? [])
    .filter(entry => entry.status === 'present'
      && /(?:to_throw|to_place|to_summon|per_cast)/i.test(entry.stat))
    .reduce((total, entry) => total + Math.max(0, Math.floor(entry.value)), 0);
  const multiple = kind === 'totem'
    ? contextSupportMember(context, [MULTIPLE_TOTEMS_ID]) : null;
  const limit = kind === 'totem'
    ? totemLimitFor(stats, {multiple: !!multiple,
        extraLimit: nativeTotemExtraLimit(context.instance.definitionId)})
    : kind === 'brand' ? brandTotalLimit(stats) : Infinity;
  const basePlaceCount = kind === 'brand' ? 1
    : kind === 'totem' ? Math.max(1, sourceCounts) + (multiple ? 1 : 0)
    : kind === 'trap' ? Math.max(1, sourceCounts)
        + Math.trunc(stats.additionalTraps || 0)
        + Math.trunc(stats.trapSupport?.additional || 0)
    : Math.max(1, sourceCounts) + Math.trunc(stats.additionalMines || 0)
        + Math.trunc(stats.mineSupport?.additional || 0);
  const placeCount = kind === 'totem'
    ? totemPlaceAllowance(s, limit, basePlaceCount) : basePlaceCount;
  return {context, profile, ancestral, convertedKind, kind, sourceCounts,
    multiple, limit, basePlaceCount, placeCount,
    canPlace: kind !== 'totem' || placeCount > 0,
    support: support ?? supportBonuses(s, stats)};
}

function deploymentForAction(s, stats, support) {
  const plan = deploymentPlanForAction(s, stats, support);
  if (!plan || !plan.canPlace) return null;
  const {context, profile, ancestral, kind} = plan;
  support = plan.support;
  const definitionId = context.vaalFallback
    ? context.definition.id : context.instance.definitionId;
  const level = stats.gemLevel ?? context.instance.level;
  const quality = memberQuality(context);
  const effects = profile
    ? resolvePersistentDeployment(profile.id, profile.level, quality) : null;
  const constants = GEM_LEVEL_DATA[definitionId]?.constantStats ?? {};
  const specificPct = kind === 'brand' ? stats.brandDurationPct || 0
    : kind === 'totem' ? stats.totemDurationPct || 0
    : kind === 'mine' ? stats.mineDurationPct || 0
    : stats.trapDurationPct || 0;
  const durationFactor = deploymentDurationFactor(stats, support, specificPct);
  const supportDurationMs = kind === 'trap' ? stats.trapSupport?.durationMs
    : kind === 'mine' ? stats.mineSupport?.durationMs : null;
  const baseDuration = ancestral ? ancestral.duration
    : effects?.mineDuration
    ?? (supportDurationMs ? supportDurationMs / 1000 : null)
    ?? (constants['base_' + kind + '_duration']
        ? constants['base_' + kind + '_duration'] / 1000 : null)
    ?? profile?.duration.valuesSeconds['base_' + kind + '_duration']
    ?? (kind === 'trap' ? 4 : kind === 'mine' ? 5 : null);
  const cooldown = profile?.cooldown.status === 'present'
    ? profile.cooldown.value : stats.cooldown;
  const castCost = Math.max(0, stats.manaCost || 0);

  if (kind === 'brand') {
    const attachedBase = (constants.base_skill_effect_duration ?? 5000) / 1000;
    const detachedBase = (constants.base_secondary_skill_effect_duration ?? 6000) / 1000;
    const attachedDuration = attachedBase * durationFactor
      * (support.brand?.attachedDurationMore ?? 1);
    const detachedDuration = detachedBase * durationFactor
      * (support.brand?.detachedDurationMore ?? 1);
    const interval = brandActivationInterval(context, stats, support);
    const incoming = 1 + (stats.additionalBrandChance
      && random(s) < stats.additionalBrandChance ? 1 : 0);
    makeRoomForBrands(s, stats, incoming);
    let first = null;
    for (let index = 0; index < incoming; index++) {
      const attached = attachedBrandCount(s)
        < brandAttachedLimit(definitionId, stats);
      const created = addDeployment(s.deployments, {
        kind, sourceId: context.instance.id, definitionId, level, count: 1,
        duration: attachedDuration, attached, attachedDuration, detachedDuration,
        interval, cooldown, hp: null, maxHp: null, castCost,
      });
      first ??= s.deployments.instances.find(d => d.id === created.id);
    }
    return first;
  }

  if (kind === 'totem') {
    const desired = plan.basePlaceCount + (stats.doubleTotemChance
      && random(s) < stats.doubleTotemChance ? 1 : 0);
    const allowance = totemPlaceAllowance(s, plan.limit, desired);
    if (allowance <= 0) return null;
    const duration = Number.isFinite(baseDuration) && baseDuration > 0
      ? baseDuration * durationFactor : null;
    const focused = focusedBallistaInfo(context, stats);
    const interval = TOOL_TOTEM_IDS.has(definitionId) ? null
      : stats.interval / (focused?.attackSpeedMore ?? 1)
        / (ancestral?.attackSpeedFactor ?? 1);
    const totemLife = totemMaxLife({
      definitionId, level, quality, fullLife: stats.fullLife,
      playerLevel: s.level, increasedPct: stats.totemLifePct || 0,
    });
    let first = null;
    for (let index = 0; index < allowance; index++) {
      const created = addDeployment(s.deployments, {
        kind, sourceId: context.instance.id, definitionId, level, count: 1,
        duration, interval, cooldown, hp: totemLife, maxHp: totemLife,
        // Totems first act ~0.25s after placement, not after a full
        // attack interval (user boundary 2026-12-30).
        pulseElapsed: interval ? Math.max(0, interval - .25) : 0,
        castCost,
      });
      const live = s.deployments.instances.find(d => d.id === created.id);
      first ??= live;
      if (definitionId === 'pob-decoy-totem' && s.enemy)
        applyTaunt(s.enemy, {kind: 'totem', id: live.id}, s.elapsed);
    }
    noteTotemSummon(s, stats);
    return first;
  }

  // Trap / mine: one aggregate deployment per throw, as before.
  const assemblyExtra = stats.assemblySupport
    ? (random(s) < (stats.assemblySupport.three || 0) ? 3
      : random(s) < (stats.assemblySupport.two || 0) ? 2
      : random(s) < (stats.assemblySupport.one || 0) ? 1 : 0) : 0;
  const chanceExtra = kind === 'trap' && stats.additionalTrapsChance
      && random(s) < stats.additionalTrapsChance
    ? 1 + Math.floor(random(s) * Math.max(1, stats.additionalTrapsMax || 1))
    : kind === 'mine' && stats.additionalMinesChance
      && random(s) < stats.additionalMinesChance
    ? 1 + Math.floor(random(s) * Math.max(1, stats.additionalMinesMax || 1)) : 0;
  const count = plan.basePlaceCount + assemblyExtra + chanceExtra;
  if (count <= 0) return null;
  const duration = Number.isFinite(baseDuration) && baseDuration > 0
    ? baseDuration * durationFactor : null;
  const deployment = addDeployment(s.deployments, {
    kind, sourceId: context.instance.id, definitionId, level, count,
    duration: duration === null ? null
      : duration + (kind === 'trap' && stats.trapsCannotBeTriggeredByEnemies
          ? TRAP_TRIGGER_DELAY : 0),
    interval: kind === 'trap' ? (stats.trapsCannotBeTriggeredByEnemies
        ? Math.max(TRAP_TRIGGER_DELAY, duration || TRAP_TRIGGER_DELAY)
        : TRAP_TRIGGER_DELAY)
      : (effects?.detonationDelay
          ?? (stats.mineSupport?.detonationMs
            ? stats.mineSupport.detonationMs / 1000 : .25)),
    cooldown, hp: null, maxHp: null, castCost,
  });
  if (kind === 'trap') trimDeployments(s, 'trap', stats.trapLimitTotal);
  if (kind === 'mine') trimDeployments(s, 'mine', stats.mineLimitTotal);
  if (kind === 'trap') trapEventHooks(s, stats, 'throw');
  return s.deployments.instances.find(d => d.id === deployment.id) ?? deployment;
}

function mineHitCount(mine, additionalProjectiles, priorMines) {
  if (!mine.projectiles) return 1;
  const bonus = mine.priorMinesPerProjectile ? Math.floor(priorMines / mine.priorMinesPerProjectile) : 0;
  return Number(mine.initialExplosion) + Math.max(1, mine.projectiles + Math.trunc(additionalProjectiles || 0) + bonus);
}

function canPlaceMine(s, stats) {
  const status = stats.persistentSkillStatus[s.activeGemInstanceId];
  if (!status?.active) return false;
  const armed = s.deployments.instances.reduce((total, instance) =>
    instance.kind === 'mine' && instance.detonation === 'armed' ? total + instance.count : total, 0);
  // Data/Misc.lua, characterConstants.base_number_of_remote_mines_allowed.
  if (armed >= (stats.mineLimitTotal ?? 15 + (stats.mineLimit || 0))) return false;
  if (status.pool === 'life') {
    return !stats.chaosImmune && stats.lifeReservedPct + status.costPerMine / stats.fullLife <= .900001;
  }
  return status.costPerMine <= stats.manaCap;
}

// Chain-detonate every armed mine in placement order (one sequence).
// Blastchain Mine scales each mine by the mines detonated before it in
// the sequence; High-Impact Mine rolls double damage per active mine;
// Charged Mines grants charges per detonation. Returns true when the
// encounter ended mid-sequence.
function detonateArmedMines(s, contexts, recordDamage) {
  const armedTotal = s.deployments.instances.reduce((sum, d) =>
    d.kind === 'mine' && d.status === 'active' ? sum + d.count : sum, 0);
  if (armedTotal > 0) s.recent.mineDetonate = s.elapsed;
  // Successive Detonations: arcane surge when a mine detonates on an enemy.
  if (armedTotal > 0 && s.enemy?.hp > 0 && contexts.some(c => statsForGemContext(s, c).stats.arcaneSurgeOnMineDetonate))
    s.arcaneSurgeUntil = Math.max(s.arcaneSurgeUntil || 0, s.elapsed + 4);
  // Tremor Rod: mines can be detonated an additional time. The second
  // sequence runs immediately in the idle model (blastchain prior-mine
  // count resets per sequence, as a fresh detonation would).
  let rounds = 1;
  for (const deployment of s.deployments.instances) {
    if (deployment.kind !== 'mine' || deployment.status !== 'active') continue;
    const context = deploymentContext(s, contexts, deployment);
    if (!context) continue;
    const {stats} = statsForGemContext(s, context);
    rounds = Math.max(rounds,
      1 + Math.trunc(stats.mineDetonateAdditionalTimes || 0));
  }
  for (let round = 0; round < rounds; round++) {
  let priorMines = 0;
  for (const deployment of [...s.deployments.instances]) {
    if (deployment.kind !== 'mine' || deployment.status !== 'active') continue;
    const context = deploymentContext(s, contexts, deployment);
    if (!context) continue;
    let {stats, support} = statsForGemContext(s, context);
    const status = stats.persistentSkillStatus[deployment.sourceId];
    const mine = status?.mine ?? {projectiles:0};
    const perDetonation = support.mine?.damagePerDetonation || 0;
    const doublePerMine = support.mine?.doubleDamagePerMine || 0;
    const totalMines = deployment.count;
    for (let index = 0; index < totalMines; index++) {
      // Aura/reservation follow the mines still armed (this one
      // included); refresh per mine as the sequence consumes them.
      if (index > 0) ({stats, support} = statsForGemContext(s, context));
      // Efficient Explosives: each mine may detonate an additional
      // time; the extra detonation can roll again (capped so a
      // stacked 100%+ chance cannot loop forever).
      let detonations = 1;
      while (detonations <= 10 && stats.mineAdditionalDetonationChance
          && random(s) < Math.min(1, stats.mineAdditionalDetonationChance))
        detonations++;
      for (let detonation = 0; detonation < detonations; detonation++) {
        let pulseSupport = support;
        const scale = (1 + perDetonation * priorMines)
          * (doublePerMine && random(s) < highImpactDoubleDamageChance(
            doublePerMine, armedTotal - priorMines) ? 2 : 1);
        if (scale !== 1)
          pulseSupport = {...support, hitMore:(support.hitMore || 1) * scale,
            deploymentDamageScale:(support.deploymentDamageScale || 1) * scale};
        if (s.charges?.enabled && s.enemy?.hp > 0) {
          if (stats.frenzyChargeOnMineDetonateChance
              && random(s) < stats.frenzyChargeOnMineDetonateChance)
            grantSkillCharge(s.charges, 'frenzy');
          if (stats.powerChargeOnMineDetonateChance
              && random(s) < stats.powerChargeOnMineDetonateChance)
            grantSkillCharge(s.charges, 'power');
        }
        const pulse = {mine, priorMines};
        withGemContext(s, context, () => attackEnemy(s, stats, pulseSupport, null, recordDamage, pulse));
        priorMines++;
        if (detonation === detonations - 1)
          deployment.count = Math.max(0, deployment.count - 1);
        // Record every detonation for Blast Waves / Successive
        // Detonations (Recently = 4 seconds, pruned on write).
        s.mineDetonationLog = [...(s.mineDetonationLog || [])
          .filter(at => s.elapsed - at < 4), s.elapsed];
        if (!s.enemy || s.enemy.hp <= 0) {
          deployment.count = totalMines;
          detonateDeployment(s.deployments, deployment.id);
          return true;
        }
      }
    }
    deployment.count = totalMines;
    if (round === rounds - 1) detonateDeployment(s.deployments, deployment.id);
  }
  }
  return false;
}

function advanceDeployedActions(s, contexts, dt, recordDamage) {
  // Mines: chain-detonate once the armed count reaches the player's
  // threshold (or Detonate Mines forces the sequence). The detonation
  // delay of the oldest armed mine must also have elapsed.
  const armedMines = s.deployments.instances.filter(d =>
    d.kind === 'mine' && d.status === 'active');
  if (armedMines.length && s.enemy?.hp > 0) {
    const armedTotal = armedMines.reduce((sum, d) => sum + d.count, 0);
    const oldest = armedMines[0];
    const context = deploymentContext(s, contexts, oldest);
    if (context) {
      const {stats} = statsForGemContext(s, context);
      const delay = (oldest.interval ?? .25)
        / Math.max(.01, 1 + (stats.mineDetonationSpeed || 0));
      const ready = s.elapsed - oldest.startedAt + 1e-9 >= delay;
      if (ready && (s.forceDetonateMines || armedTotal >= stats.mineDetonateThreshold)) {
        s.forceDetonateMines = false;
        if (detonateArmedMines(s, contexts, recordDamage)) return true;
      }
    }
  }
  const triggeredTraps = new Set();
  const triggerTrap = (deployment, context) => {
    const {stats, support} = statsForGemContext(s, context);
    if (!stats.gemLayout.mainActive) return false;
    triggeredTraps.add(deployment.id);
    for (let index = 0; index < deployment.count; index++) {
      // Clever Construction: each trap may trigger an additional
      // time; the extra trigger can roll again (capped so a
      // stacked 100%+ chance cannot loop forever).
      let triggers = 1;
      while (triggers <= 10 && stats.trapAdditionalTriggerChance
          && random(s) < Math.min(1, stats.trapAdditionalTriggerChance))
        triggers++;
      for (let trigger = 0; trigger < triggers; trigger++) {
        trapEventHooks(s, stats, 'trigger', support);
        withGemContext(s, context, () =>
          attackEnemy(s, stats, support, null, recordDamage, {trap:true}));
        if (!s.enemy || s.enemy.hp <= 0) {
          detonateDeployment(s.deployments, deployment.id);
          return true;
        }
      }
    }
    detonateDeployment(s.deployments, deployment.id);
    return false;
  };
  for (const deployment of [...s.deployments.instances]) {
    if (deployment.status !== 'active' || !Number.isFinite(deployment.interval)) continue;
    if (deployment.kind === 'mine') continue;
    if (triggeredTraps.has(deployment.id)) continue;
    const context = contexts.find(candidate => candidate.instance.id === deployment.sourceId);
    if (!context) continue;
    const elapsed = s.elapsed - deployment.startedAt;
    if (deployment.kind === 'trap') {
      // A thrown trap triggers on the pack in front of it after the
      // trigger delay; each trap in the throw triggers once.
      if (elapsed + 1e-9 < deployment.interval) continue;
      const {stats} = statsForGemContext(s, context);
      if (!stats.gemLayout.mainActive) continue;
      if (triggerTrap(deployment, context)) return true;
      // Chain Reaction: when your traps trigger, your nearby traps
      // also trigger — every other active trap deployment fires
      // now, each with its own context stats.
      if (stats.trapChainTrigger) {
        for (const other of [...s.deployments.instances]) {
          if (other.kind !== 'trap' || other.status !== 'active'
              || triggeredTraps.has(other.id)) continue;
          const otherContext = deploymentContext(s, contexts, other);
          if (!otherContext) continue;
          if (triggerTrap(other, otherContext)) return true;
        }
      }
      continue;
    }
    const {stats, support} = statsForGemContext(s, context);
    if (!stats.gemLayout.mainActive) continue;
    // Tool totems (Rejuvenation / Decoy / Devouring) never deal damage:
    // their work runs through regen / taunt / corpse channels.
    const definitionId = deployment.definitionId ?? context.instance.definitionId;
    if (deployment.kind === 'totem' && TOOL_TOTEM_IDS.has(definitionId)) continue;
    // Only attached brands activate; detached brands just run their
    // detached clock (advanceDeployments already withheld pulse time).
    if (deployment.kind === 'brand' && !deployment.attached) continue;
    // Ancestral Protector's attack-speed buff speeds ancestor totems
    // dynamically (including itself once placed); the stored interval
    // is the unbuffed weapon interval.
    const period = isAncestorTotemId(context.skill.id)
      ? deployment.interval / (1 + (stats.ancestorAttackSpeedMorePct || 0))
      : deployment.interval;
    // Sign of Purpose: brands activate more frequently once 75% of the
    // attached duration has expired. advanceDeployments credited this
    // tick's real time to pulseElapsed; add the late-rate surplus for
    // the part of the tick past the boundary so phase stays continuous.
    if (deployment.kind === 'brand' && stats.brandLateFrequencyMorePct
        && deployment.attachedDuration > 0) {
      const boundary = deployment.attachedDuration * .75;
      const attachedAfter = deployment.attachedDuration
        - deployment.attachedRemaining;
      const attachedBefore = Math.max(0, attachedAfter - dt);
      const rate = 1 + stats.brandLateFrequencyMorePct;
      const effective = t => t <= boundary ? t : boundary + rate * (t - boundary);
      deployment.pulseElapsed += Math.max(0,
        effective(attachedAfter) - effective(attachedBefore) - dt);
    }
    let pulses = Math.floor((deployment.pulseElapsed + 1e-9) / period);
    if (pulses <= 0) continue;
    deployment.pulseElapsed = Math.max(0, deployment.pulseElapsed - pulses * period);
    const pulseRecord = deployment.kind === 'totem'
      ? (enemy, kind, amount, sourceUnitId) => {
          // Tukohama: 2% of damage dealt by your totems is leeched to
          // you as life, settled on the totem's own damage.
          if (stats.totemDamageLeechPct > 0 && amount > 0)
            s.playerHp = Math.min(stats.maxHp,
              s.playerHp + amount * stats.totemDamageLeechPct);
          recordDamage(enemy, kind, amount, sourceUnitId, {kind:'totem', id:deployment.id});
        }
      : recordDamage;
    for (let pulse = 0; pulse < pulses; pulse++)
      for (let index = 0; index < deployment.count; index++) {
        if (deployment.kind === 'brand'
            && definitionId === ARCANE_BRAND_ID) {
          activateArcaneBrand(s, deployment, contexts, recordDamage);
        } else {
          withGemContext(s, context, () => attackEnemy(s, stats, support, null, pulseRecord, deployment.kind === 'mirage' ? 'mirage' : true));
        }
        if (s.enemy?.hp <= 0) return true;
      }
  }
  return false;
}

function gemContextActionable(s, stats) {
  const reserved = stats.persistentSkillStatus?.[s.activeGemInstanceId];
  // A Vaal gem's normal-aura reservation pausing (budget/disabled)
  // must not block casting the Vaal version itself.
  if (reserved && !reserved.active && !reserved.vaalBase) return false;
  const triggerKind = stats.minionSpec?.trigger || 'cast';
  return !stats.minionSpec || minionMainCastAction(s,stats) || minionUsesBasicAttack(s,stats) ||
    ['attack-hit', 'debuffed-enemy-kill'].includes(triggerKind);
}

function runtimeGemLayout(s, context, stats, inactiveEquipment) {
  // Instance-level reporting for every link group comes from
  // socketInfo; the context item is injected because calculateStats
  // trials run on the active-equipment subset. The runtime support
  // selection (PoB eligibility + same-effect dedupe) stays
  // authoritative for which supports actually apply.
  const layout = socketInfo(s, {...stats, inactiveEquipment}, {
    mainInstanceId: context.instance.id,
    equipment: {...s.equipment, [context.equipmentSlot]: context.item},
  });
  const supports = [];
  if (layout.mainActive) {
    for (const member of context.supportInstances) {
      // Item-injected supports (unique/corruption lines) have no
      // attribute or level requirements in the original.
      if (member.sourceKind === 'unique' ||
          !gemRequirementReason(s, member.support.id, stats, member.instance.level)) {
        supports.push(member);
      }
    }
  }
  const runtimeKeys = new Set(supports.map(member => supportEffectKey(member.support.id)));
  const runtimeInstanceIds = new Set(supports.map(member => member.instance.id));
  // SocketInfo dedupes by effective level (including socketed level
  // bonuses the runtime selection does not see); keep its winner when
  // the runtime picked the same effect through another source, and
  // only drop winners the runtime excluded as ineligible/paused.
  for (const entry of layout.instances) {
    if (!entry.isMainGroup || entry.role !== 'support' || entry.status !== 'active') continue;
    const runtimePicked = entry.sourceKind === 'grant'
      ? runtimeKeys.has(supportEffectKey(entry.definitionId))
      : runtimeInstanceIds.has(entry.instanceId) ||
        runtimeKeys.has(supportEffectKey(entry.definitionId));
    if (!runtimePicked) {
      entry.status = 'inactive';
      entry.reason = entry.reason || '同名辅助未生效（去重或不兼容）';
    }
  }
  // Conversely, a support the runtime selection picked (e.g. through
  // a type-adding chain socketInfo could not see) is really active;
  // report it as such instead of leaving a stale paused reason.
  for (const entry of layout.instances) {
    if (!entry.isMainGroup || entry.role !== 'support' ||
        entry.status !== 'inactive' || entry.sourceKind === 'grant') continue;
    if (runtimeInstanceIds.has(entry.instanceId) &&
        entry.reason.startsWith('不支持')) {
      entry.status = 'active';
      entry.reason = '';
    }
  }
  const manualWinnerEntries = layout.instances.filter(entry =>
    entry.isMainGroup && entry.role === 'support' && entry.status === 'active' &&
    entry.sourceKind !== 'grant');
  layout.active = manualWinnerEntries.map(entry => entry.definitionId);
  layout.activeSocketIndexes = manualWinnerEntries.map(entry => entry.socketIndex);
  const colorOf = entry => s.equipment[entry.equipmentSlot]?.sockets?.colors?.[entry.socketIndex]
    ?? (entry.equipmentSlot === context.equipmentSlot
      ? context.item.sockets?.colors?.[entry.socketIndex] : undefined);
  layout.matched = (socketColorMatches(
      context.item.sockets?.colors?.[context.socketIndex], context.definition) ? 1 : 0)
    + manualWinnerEntries.filter(entry =>
      socketColorMatches(colorOf(entry), gemDefinition(entry.definitionId))).length;
  for (const grant of layout.grants) {
    if (!grant.appliesToMain || grant.reason) continue;
    const entry = layout.instances.find(candidate =>
      candidate.isMainGroup && candidate.sourceKind === 'grant' &&
      candidate.definitionId === grant.id);
    if (entry && entry.status !== 'active')
      grant.reason = entry.reason || '同名辅助未生效（去重或不兼容）';
  }
  const inactiveInstances = layout.instances.filter(entry =>
    entry.role === 'support' && entry.status === 'inactive');
  layout.inactive = [...new Set(inactiveInstances.map(entry => entry.definitionId))];
  layout.inactiveReasons = {};
  for (const entry of inactiveInstances)
    layout.inactiveReasons[entry.definitionId] ??= entry.reason;
  return layout;
}

function applyRejuvenationTotemStats(s, result) {
  result.totemDamageRedirectPct = 0;
  for (const deployment of s.deployments?.instances ?? []) {
    if (deployment.kind !== 'totem' || deployment.status !== 'active') continue;
    const definitionId = deployment.definitionId
      ?? s.gemInstances?.[deployment.sourceId]?.definitionId;
    if (definitionId !== 'pob-rejuvenation-totem' && definitionId !== 'pob-vaal-rejuvenation-totem') continue;
    const level = deployment.level
      ?? s.gemInstances?.[deployment.sourceId]?.level ?? 1;
    const rows = GEM_LEVEL_DATA[definitionId]?.levelRows ?? [];
    const row = rows[Math.max(0, Math.min(rows.length - 1, level - 1))];
    const regenPerMinute = row?.statValues?.['base_life_regeneration_rate_per_minute'];
    // Per-minute row: /60 per second (was /6000, 100x too small).
    // Same-name aura does not stack: strongest totem only.
    if (Number.isFinite(regenPerMinute))
      result._rejuvenationRegen = Math.max(result._rejuvenationRegen || 0,
        regenPerMinute / 60);
    const redirect = GEM_LEVEL_DATA[definitionId]?.constantStats?.['vaal_rejuvenation_totem_%_damage_taken_applied_to_totem_instead'];
    if (Number.isFinite(redirect)) result.totemDamageRedirectPct = Math.max(result.totemDamageRedirectPct, redirect / 100);
  }
  if (result._rejuvenationRegen) {
    result.regen += result._rejuvenationRegen;
    delete result._rejuvenationRegen;
  }
  return result;
}

// Panel cache for advanceGame: calculateStats (through resolveEquipment's
// per-item trials) dominates long simulations, and helpers inside a tick
// call getStats repeatedly. While advancing, a cached panel is reused only
// when the static fingerprint below is unchanged and needsRefresh (the
// dynamic signatures calculateStats stamps on the panel) sees no flip.
// UI calls reuse the same cache: outside advanceGame the static part
// is content-fingerprinted on every call (no reference shortcut), the
// dynamic signatures still gate reuse, and perform() drops the entry
// before and after mutating. advanceGame(s, seconds,
// {statsCache:false}) disables it for same-seed equivalence checks.
const advancingStates=new WeakSet();
const uncachedStates=new WeakSet();
const statsCache=new WeakMap();
// Static fingerprint part (equipment/tree/jewels/...): stringifying the
// whole equipment set on every getStats call cost ~25us x 11k calls in a
// 600s simulation. Within one advanceGame these structures only change
// by replacement (pantheon capture, map entry), never in place -- the
// one in-place exception, Hungry Loop consuming a socketed support,
// flips the dynamic socketed-gems part below. The cache is dropped when
// advanceGame returns, so perform() mutations between advances (craft,
// allocate, equip) are always re-fingerprinted.
const staticFingerprintCache=new WeakMap();
function staticFingerprint(s){
  const refs=[s.ascAllocated,s.allocated,s.clusterAlloc,s.equipment,
    s.jewels,s.pantheonUpgrades,s.labyrinths,s.activeMap?.item];
  // The reference shortcut is only sound inside advanceGame (see above).
  // UI calls can mutate equipment/tree/jewels in place between panels,
  // so outside advance they must fingerprint the actual contents.
  const advancing=advancingStates.has(s);
  const hit=advancing?staticFingerprintCache.get(s):null;
  if(hit&&hit.refs.every((ref,index)=>ref===refs[index]))return hit.text;
  const socketedJewels=new Set(Object.values(s.jewels||{}));
  const text=JSON.stringify([s.ascAllocated,s.allocated,s.clusterAlloc,
    s.equipment,s.jewels,
    (s.jewelBag||[]).filter(jewel=>socketedJewels.has(jewel.id)),
    s.pantheonUpgrades,s.labyrinths,
    s.activeMap?.item?.tier,s.activeMap?.item?.mods?.map(mod=>mod.id)]);
  if(advancing)staticFingerprintCache.set(s,{refs,text});
  return text;
}
function statsFingerprint(s,context){
  return staticFingerprint(s)+'|'+JSON.stringify([
    s.level,s.classId,s.ascendancy,
    // s.gems/s.gemQuality are projections of gemInstances + context
    // (below); stringifying both full catalogues cost more than it saved.
    s.skillId,s.supports,s.socketSlot,
    s.flaskQuality,s.flaskEffect,s.stance,s.zoneId,s.riftTier,s.mineDetonateThreshold,
    s.bandit,s.pantheonMajor,s.pantheonMinor,s.bosses,
    // Only socketed instances feed the panel; the bag of dropped
    // instances grows all run and must not inflate the fingerprint.
    Object.values(s.equipment||{}).flatMap(item=>item?.sockets?.gemIds||[])
      .filter(Boolean).map(id=>{const gem=s.gemInstances?.[id]||s.sharedGemInstances?.[id];
        return gem?[gem.id,gem.definitionId,gem.level,gem.quality]:id;}),
    (s.flasks||[]).map(slot=>[slot.flask,slot.mode,slot.threshold,
      slot.activeUntil>s.elapsed,Boolean(slot.tinctureActive),
      slot.lifeRateUntil>s.elapsed,slot.manaRateUntil>s.elapsed]),
    [activeEffectSignature(s),
      s.warcryArmourBuff?.until>s.elapsed?s.warcryArmourBuff.pct:0],
    s.allies?.mode,(s.allies?.units||[]).map(unit=>[unit.kind,unit.id,unit.hp>0]),
    [s.fortifyStacks,s.fortifyTimer>0,s.ghostShrouds,s.barrier>0,
      s.blessingUntil>s.elapsed,s.phasingUntil>s.elapsed,
      s.wardUntil>s.elapsed,s.flareUntil>s.elapsed,s.secretsOfSuffering],
    [s.playerAilments?.ignite>0,s.playerAilments?.chill>0,
      s.playerAilments?.shock>0,s.playerAilments?.freeze>0,
      s.playerAilments?.bleeds?.length],
    // Timed ground bodies flip panel values on create/expire.
    [groundActive(s,'consecrated'),groundActive(s,'profane'),
      groundActive(s,'fungal'),groundActive(s,'chilled'),
      groundActive(s,'shocked'),groundActive(s,'desecrated'),
      groundActive(s,'tar')],
    s.charges?.enabled,s.charges?.cap,
    s.charges?.stacks?Object.values(s.charges.stacks).map(stack=>stack.length):null,
    // Enemy: only what the panel reads directly. Ailment booleans are
    // covered by needsRefresh signatures stamped on the panel
    // (targetOffense, passiveCombatChecks, unique/cluster/special-rules
    // signatures); listing every ailment here flipped the fingerprint
    // on bleed/decay expiry that no panel field consumes. Poison count
    // stays: per-poison ascendancy lines and the >=5 line read it.
    s.enemy?[s.enemy.isBoss,s.enemy.rarity,s.enemy.hp>0,monsterPanelSignature(s),
      Math.min(20,(s.enemy.ailments||[])
        .filter(ailment=>ailment.kind==='poison'&&ailment.remaining>0)
        .length)]:null,
    s.channelSkillId,Math.floor(s.channelSeconds||0),
    // No linked support can consume these gates in a bare active
    // context. Enemy life/distance changes otherwise rebuilt every
    // bare skill's complete equipment panel for no numerical change.
    context?.supportInstances.length===0?'':supportConditionSignature(s),
    s.ascSys?[s.ascSys.gale,s.ascSys.bark,s.ascSys.fanatic,
      s.ascSys.fanaticUntil>s.elapsed,s.ascSys.unboundFury,
      s.ascSys.unboundUntil>s.elapsed,s.ascSys.shrine?.id,
      s.ascSys.shrineUntil>s.elapsed,s.ascSys.valour,s.ascSys.bannerValour,
      s.ascSys.bannerUntil>s.elapsed,s.ascSys.hallow,
      s.ascSys.hallowBuffUntil>s.elapsed,s.ascSys.mirageUntil>s.elapsed,
      s.ascSys.sentinelSummoned,s.ascSys.defiance,
      s.ascSys.defianceUntil>s.elapsed,s.ascSys.tinctureUntil>s.elapsed,
      s.ascSys.boneArmourUntil>s.elapsed]:null,
    context?[context.instance.id,context.skill.id,
      context.supportInstances.map(member=>[member.instance.id,member.instance.level,member.levelBonus||0])]:null,
  ]);
}

// Map curses are permanent while inside the map: fold the curse gem's
// level values (10 mid-tier / 15 top-tier) with the same channels and
// curse-effect reduction as a curse applied to the player.
function applyMapCurses(s,result,curses){
  if(result.curseImmune)return;
  const scale=Math.max(0,(1-Math.min(1,result.reducedCurseEffectOnPlayerPct||0))
    *(1+(result.curseEffectOnPlayerPct||0)));
  if(!scale)return;
  for(const [id,level] of Object.entries(curses)){
    if(id==='pob-enfeeble'){
      const less=Math.min(.9,-playerCurseValue(id,'enfeeble_damage_+%_final',level)*scale/100);
      result.damagePct=(result.damagePct||0)-less;
      result.playerEnfeebled=Math.max(result.playerEnfeebled||0,less);
      result.accuracyPct=(1+(result.accuracyPct||0))*
        (1+playerCurseValue(id,'accuracy_rating_+%_final',level)*scale/100)-1;
    }else if(id==='mechanic-curse-chains'){
      const less=Math.min(.75,-playerCurseValue(id,'temporal_chains_action_speed_+%_final',level)*scale/100);
      result.actionSpeedPct=(result.actionSpeedPct||0)-less;
    }else if(id==='pob-vulnerability'){
      result.physicalDamageTakenPct=(result.physicalDamageTakenPct||0)
        +playerCurseValue(id,'physical_damage_taken_+%',level)*scale/100;
    }else if(id==='pob-elemental-weakness'){
      const down=playerCurseValue(id,'base_resist_all_elements_%',level)*scale/100;
      result.fireResistance=(result.fireResistance||0)+down;
      result.coldResistance=(result.coldResistance||0)+down;
      result.lightningResistance=(result.lightningResistance||0)+down;
    }
  }
}
export function getStats(s, context){
  context ??= gemCalculationContexts.get(s);
  if (!context) {
    const primary = activeGemContexts(s)[0];
    if (primary) return withGemContext(s, primary, () => getStats(s, primary));
  }
  if(uncachedStates.has(s))
    return resolveEquipment(s,(state,inactiveEquipment)=>calculateStats(state,inactiveEquipment,context));
  const key=context?context.instance.id:'none';
  const fingerprint=statsFingerprint(s,context);
  const hit=statsCache.get(s)?.get(key);
  if (hit&&hit.fingerprint===fingerprint&&!needsRefresh(s,hit.stats))
    return hit.stats;
  const stats=resolveEquipment(s,(state,inactiveEquipment)=>calculateStats(state,inactiveEquipment,context));
  let byContext=statsCache.get(s);
  if (!byContext){byContext=new Map();statsCache.set(s,byContext);}
  byContext.set(key,{fingerprint,stats});
  return stats;
}
function calculateStats(s,inactiveEquipment={},context){
  syncCorpsePool(s,1000);
  // A support-converted trap/mine skill counts as a trap/mine skill
  // for tag-scoped conditions (passive crit/penetration/area nodes,
  // jewel conditions) even though its own tags lack 陷阱/地雷.
  const baseSkill=skillFor(s);
  const linkedSupportIds=context
    ?context.supportInstances.map(member=>member.support.id)
    :(s.supports||[]);
  const skill={...baseSkill,
    tags:effectiveDeploymentTags(baseSkill.tags,linkedSupportIds)};
  const isAttack=skill.tags.includes('攻击'),
    isMinion=skill.tags.includes('召唤')&&!skill.effects?.automaticUse;
  const weapon=baseDefinition(s.equipment.weapon||{});
  const result={fireMin:0,fireMax:0,spellBlock:0,projectileBlock:0,castSpeed:0,strength:0,dexterity:0,intelligence:0,allAttributes:0,accuracy:100+s.level*2,accuracyPct:0,energyShield:0,evasionRating:0,block:0,movementSpeed:0,stunRecovery:0,stunDuration:0,stunThresholdReduction:0,lifeOnHit:0,lifeOnHitChance:0,lifeOnHitAmount:0,critChancePct:0,intimidateChance:0,blindChance:0,blindDurationPct:0,blindEffectPct:0,spellDamagePct:0,elementalDamagePct:0,attackDamage:0,attackMin:0,attackMax:0,bowAttackMin:0,bowAttackMax:0,fireLightningRes:0,fireResistance:0,coldResistance:0,lightningResistance:0,damage:0,damagePct:0,maxHp:38+s.level*12,hpPct:0,armor:0,evasion:.025,critChance:isAttack&&weapon?weapon.properties.critical_strike_chance/10000:.05,critMulti:1.5,attackSpeed:0,resistance:0,regen:1.3+s.level*.12};
  result.monsterPanelSignature=monsterPanelSignature(s);
  Object.assign(result,{bonusManaHit:0,manaDiscount:0,bonusManaRegen:0,attackPct:0,damageWithHitsPct:0,meleePct:0,projectilePct:0,minionPct:0,firePct:0,dotPct:0,bleedPct:0,poisonPct:0,ignitePct:0,flaskPct:0,damagePctPerBlockChance:0,auraDamagePct:0});
  Object.assign(result,{chillAttackersOnBlockChance:0,fortifyOnMeleeStunChance:0});
  Object.assign(result,{
    hitDamageAgainstChilledEnemiesPct:0,hitAndAilmentDamageAgainstBlindedEnemiesPct:0,
    critChanceAgainstShockedEnemiesPct:0,critChanceAgainstPoisonedEnemiesPct:0,critChanceAgainstBlindedEnemiesPct:0,
    fireMinAgainstBurningEnemies:0,fireMaxAgainstBurningEnemies:0,
    fireMinAgainstIgnitedEnemies:0,fireMaxAgainstIgnitedEnemies:0,
    coldMinAgainstChilledOrFrozenEnemies:0,coldMaxAgainstChilledOrFrozenEnemies:0,
    lightningMinAgainstShockedEnemies:0,lightningMaxAgainstShockedEnemies:0,
  });
  Object.assign(result,{accuracyLessPct:0,attackLightningPer200AccuracyMin:0,attackLightningPer200AccuracyMax:0});
  Object.assign(result,{minionPoisonChance:0,minionWitherChance:0,minionLifeOnPoisonedKillPct:0});
    Object.assign(result,{physToFire:0,physToCold:0,physToLightning:0,lightningToCold:0,coldToFire:0,elementToChaos:0,extraPhysFire:0,extraPhysCold:0,extraPhysLightning:0,extraPhysChaos:0,extraElementChaos:0});
  Object.assign(result,{
    armorPct:0,evasionRatingPct:0,energyShieldPct:0,armorMorePct:0,evasionMorePct:0,spellMorePct:0,spellLightningMorePct:0,spellFireMorePct:0,dotMorePct:0,coldMorePct:0,bonusMana:0,manaPct:0,manaRegenPct:0,lifeRegenPct:0,manaCostEfficiency:0,
    physicalPct:0,coldPct:0,lightningPct:0,chaosPct:0,areaPct:0,chaosResistance:0,suppression:0,elementalAttackPct:0,
    bleedChance:0,poisonChance:0,igniteChance:0,skillDurationPct:0,bleedDurationPct:0,poisonDurationPct:0,igniteDurationPct:0,
    lifeOnKill:0,manaOnKill:0,esOnKill:0,lifeOnKillPct:0,manaOnKillPct:0,esOnKillPct:0,
    lifeOnCursedKillPct:0,manaOnCursedKillPct:0,
    lifeOnBlock:0,manaOnBlock:0,esOnBlockPerArmour:0,lifeAsExtraES:0,manaCostFlat:0,manaCostRefundChance:0,
    lifeOnBlockPct:0,manaOnBlockPct:0,esOnBlockPct:0,spellLifeOnHit:0,esOnSpellBlock:0,
    meleePhysicalReflect:0,meleeFireReflect:0,meleeColdReflect:0,meleeLightningReflect:0,meleeChaosReflect:0,
    reflectOnBlockPhysicalDamage:0,reflectOnBlockFireDamage:0,reflectOnBlockColdDamage:0,
    reflectOnBlockLightningDamage:0,reflectOnBlockChaosDamage:0,totemReflectFireLifePct:0,
    flatPhysicalReduction:0,experiencePct:0,gemExperiencePct:0,ailmentDurationTakenPct:0,
    reducedCurseEffectOnPlayerPct:0,bleedDamageTakenAsChaos:0,fungalGroundStationary:0,
    chaosMin:0,chaosMax:0,spellFireMin:0,spellFireMax:0,spellChaosMin:0,spellChaosMax:0,
    explodeOnAnyKillFireLifePct:0,explodeOnFungalKillChaosLifePct:0,
    explodeOnShockedKillLightningLifePct:0,explodeOnBleedingKillPhysicalLifePct:0,
    explodeOnZombieKillFireLifePct:0,
    lifeRecoveryRatePct:0,energyShieldRecoveryRatePct:0,flaskDurationPct:0,flaskLifeRecoveryRatePct:0,flaskRecoveryRatePct:0,
    flaskManaRecoveryPct:0,flaskManaRecoveryRatePct:0,manaRecoveryDuringManaFlaskPct:0,
    lifeFlaskChargesPer3s:0,manaFlaskChargesPer3s:0,lightRadiusPct:0,chillEffectPct:0,
    elementalAilmentAvoidance:0,reducedExtraCritDamageTaken:0,globalCooldownRecovery:0,guardCooldownRecovery:0,guardDurationPct:0,
    chillEffectTakenPct:0,shockEffectTakenPct:0,
    igniteAvoidance:0,freezeAvoidance:0,shockAvoidance:0,chillAvoidance:0,
    bleedImmune:0,bleedOnAttackHitChance:0,bleedAvoidance:0,poisonAvoidance:0,
    stunThresholdPct:0,shockEffectPct:0,coldAilmentDurationPct:0,lightningAilmentDurationPct:0,elementalAilmentDurationPct:0,
    esOnSuppress:0,lifeFlaskChargesOnSuppress:0,lifeFlaskChargeOnHit:0,suppressedDamagePrevented:0,
    doubleDamageChance:0,spellDoubleDamageChance:0,manaRecoveryRatePct:0,
    physicalTakenAsFire:0,physicalTakenAsCold:0,physicalTakenAsLightning:0,physicalTakenAsChaos:0,
    fireTakenAsPhysical:0,fireTakenAsCold:0,fireTakenAsLightning:0,fireTakenAsChaos:0,
    coldTakenAsPhysical:0,coldTakenAsFire:0,coldTakenAsLightning:0,coldTakenAsChaos:0,
    lightningTakenAsPhysical:0,lightningTakenAsFire:0,lightningTakenAsCold:0,lightningTakenAsChaos:0,
    chaosTakenAsPhysical:0,chaosTakenAsFire:0,chaosTakenAsCold:0,chaosTakenAsLightning:0,
    frenzyChargeOnKill:0,powerChargeOnKill:0,enduranceChargeOnKill:0,randomChargeOnKillChance:0,randomChargeOnBlockChance:0,frenzyChargeOnCrit:0,powerChargeOnCrit:0,enduranceChargeOnCrit:0,enduranceChargeOnHit:0,
    frenzyChargeOnBlock:0,powerChargeOnBlock:0,enduranceChargeOnBlock:0,
    frenzyChargeOnBlockAttack:0,powerChargeOnBlockAttack:0,enduranceChargeOnBlockAttack:0,
    frenzyChargeOnBlockSpell:0,powerChargeOnBlockSpell:0,enduranceChargeOnBlockSpell:0,
    ignorePhysicalReductionChance:0,totemPlacementSpeed:0,curseDurationPct:0,totemCritChancePct:0,totemCritMulti:0,
    markedHitAilmentDamagePct:0,markedDamageTakenPct:0,markedAccuracyReduction:0,markedFlaskChargeGainPct:0,markedCullingStrike:0,
    areaOfEffectPct:0,projectileSpeedPct:0,additionalArrows:0,additionalProjectiles:0,convocationLevel:0,
    frozenItemRarity:0,shockedItemRarity:0,
    localAttackSpeed:0,localCritChancePct:0,mainHandAttackPct:0,offHandAttackSpeed:0,
    ward:0,wardPct:0,itemRarity:0,itemQuantity:0,maxSpellBlock:0,shieldEnergyShieldPct:0,
    physicalReduction:0,fasterESRecharge:0,manaRegenFraction:0,
    actionSpeedPct:0,lessDamageTaken:0,damageTakenFromDotPct:0,ailmentDurationPct:0,nonDamagingAilmentEffect:0,
    igniteFaster:0,poisonFaster:0,bleedFaster:0,
    energyShieldRechargePct:0,maxFireResistance:0,maxColdResistance:0,maxLightningResistance:0,maxChaosResistance:0,
    attackCritFlat:0,spellCritFlat:0,strengthPct:0,dexterityPct:0,intelligencePct:0,maxBlock:0,attackManaOnHit:0,
    damagePer100Strength:0,damagePer100Dexterity:0,damagePer100Intelligence:0,
    flaskChargeGainPct:0,flaskChargeUsePct:0,flaskChargeOnCrit:0,stunAvoidance:0,freezeChance:0,shockChance:0,
    physicalAttackPct:0,elementalPenetration:0,lifeLeech:0,lifeLeechOnCrit:0,manaLeech:0,physicalLifeLeech:0,physicalManaLeech:0,
    fireEnergyShieldLeech:0,coldEnergyShieldLeech:0,lightningEnergyShieldLeech:0,chaosEnergyShieldLeech:0,
    fireLifeLeech:0,coldLifeLeech:0,lightningLifeLeech:0,chaosLifeLeech:0,
    lifeRecoup:0,manaRecoup:0,esRecoup:0,
    manaReservationEfficiency:0,auraEffectPct:0,curseEffectPct:0,
    totemAttackSpeed:0,totemCastSpeed:0,minionMovementSpeed:0,minionOnslaughtOnKillChance:0,shieldDefencesPct:0,flaskEffectPct:0,
    lifeLeechSpeedPct:0,manaLeechSpeedPct:0,lifeLeechCapPct:0,manaLeechCapPct:0,
    energyShieldLeech:0,spellEnergyShieldLeech:0,energyShieldLeechSpeedPct:0,energyShieldLeechCapPct:0
  });
  Object.assign(result,{lifeOnIgnite:0,lifeOnIgnitePct:0,blockEffect:0});
  Object.defineProperty(result,'activeEquipment',{value:s.equipment});
  result.inactiveEquipment=inactiveEquipment;
  mergeStats(result,CLASS_ATTRIBUTES[s.classId]);
  const cls=CLASSES.find(c=>c.id===s.classId)||CLASSES[1];mergeStats(result,cls.bonus);
  for(const nodeId of s.ascAllocated||[]){
    const node=ascTree(s).find(n=>n.id===nodeId);
    if(node){mergeStats(result,node.stats);mergeStats(result,ascNodeExtraStats(node).stats);}
  }
  mergeStats(result,ascSystemStats(s,result));
  // Ancestor-totem buffs while a totem lives (strongest of each kind,
  // Tukohama doubles the effect); consumed by condMore / interval.
  {
    const buffs=ancestorTotemBuffs(s,result.ancestorTotemBuffEffectPct||0);
    result.ancestorMeleeMorePct=buffs.meleeMorePct;
    result.ancestorAttackSpeedMorePct=buffs.attackSpeedMorePct;
  }
  // Far Shot no-spread only while a barrage skill is in use: the
  // Barrage gem itself or a skill linked with Barrage Support.
  result.barrageNoSpreadActive=Boolean(result.barrageNoSpread
    && (skill.id==='pob-barrage'||skill.id==='pob-barrage-alt-x'
      ||linkedSupportIds.includes('pob-support-barrage')));
  // Trickster equipment conversion (original): helmet ES -> evasion, chest evasion -> ES.
  if(result.tricksterHelmetEvasion&&s.equipment.helmet)result.evasionRating+=4*(s.equipment.helmet.stats?.energyShield||0);
  if(result.tricksterChestEs&&s.equipment.chest)result.energyShield+=Math.floor((s.equipment.chest.stats?.evasionRating||0)/8);
  const nodeFx=radiusNodeEffects(s,result);
  const resourcePassives=[];
  const transferShield=s.allocated.some(id=>!nodeFx.get(id)?.suppressEffects&&nodeMap.get(id)?.effect==='necromanticAegis');
  const shieldDefences=equipmentStats(s,result,isAttack,transferShield);
  // 3.2 six (Voidforge/Disintegrator/Voidfletcher/Indigon/Marks):
  // charge, mana-spent and ring-condition folds land before the
  // damage and cost aggregation below consumes them.
  elderShaperStats(s,skill,result);
  uniqueStatesStats(s,skill,result);
  uniqueSystemsStats(s,skill,result);
  { // Map modifiers (3.19 pool): player-side channels that must land
    // before auras/costs aggregate. Monster-side channels settle in
    // spawnEnemy/defense; the full aggregate rides on result.mapMods.
    const map=mapBonuses(s);result.mapMods=map;
    result.auraEffectPct=(result.auraEffectPct||0)+map.auraEffectAdd;
    result.curseEffectLessPct=(result.curseEffectLessPct||0)+map.curseEffectLess;
    result.flaskChargeGainPct=(result.flaskChargeGainPct||0)+map.flaskChargesAdd;
    result.suppressedDamagePrevented=(result.suppressedDamagePrevented||0)+map.suppressedPreventAdd;
    for(const key of ['maxFireResistance','maxColdResistance','maxLightningResistance','maxChaosResistance'])
      result[key]=(result[key]||0)+map.maxResistAdd;
    result.globalCooldownRecovery=(1+(result.globalCooldownRecovery||0))*(1+map.cooldownFinal)-1;
    result.accuracyPct=(1+(result.accuracyPct||0))*(1+map.accuracyFinal)-1;
    result.chargeDurationPct=(1+(result.chargeDurationPct||0))/(1+map.buffExpireFaster)-1;
    result.actionSpeedPct=(result.actionSpeedPct||0)-map.ground.chilledMagnitude;
    result.damageTakenPct=(result.damageTakenPct||0)+map.ground.shockedMagnitude;
    if(map.cannotExpose)result.cannotExpose=1;
    if(map.hexproof)result.mapHexproof=1;
    result.mapReflectPhysical=map.reflectPhysical;
    result.mapReflectElemental=map.reflectElemental;
    result.mapSpellSuppression=map.spellSuppression;
    result.mapAvoidElementalAilments=map.avoidElementalAilments;
    result.mapAvoidPoisonBleedImpale=map.avoidPoisonBleedImpale;
    result.mapCannotStun=map.cannotStun?1:0;
    result.mapCannotLeech=map.cannotLeech?1:0;
    if(!isMinion&&Object.keys(map.curses).length)
      applyMapCurses(s,result,map.curses);
  }
  uniqueSkillStats(s,skill,result);
  uniqueConversionStats(s,skill,result);
  // Socketed-gem lines scoped to the main skill's item (Sire of
  // Shards projectiles, Doomsower melee area, The Vertex mana cost,
  // Malachai's Artifice keystones) plus Doomsower's Vaal Pact gate.
  {
    const mainItem = context?.item ?? null;
    const lines = mainItem ? itemSocketedLines(mainItem) : null;
    if (lines) {
      result.socketedExtraProjectiles = lines.extraProjectiles || 0;
      if (lines.meleeAreaPct && skill.tags.includes('近战'))
        result.areaPct = (result.areaPct || 0) + lines.meleeAreaPct;
      if (lines.manaCostLess) result.socketedManaCostLess = lines.manaCostLess;
      if (lines.elementalEquilibrium) result.elementalEquilibrium = 1;
      if (lines.secretsOfSuffering) result.secretsOfSuffering = 1;
      // Crest of Desire / Black Zenith socketed-scope lines. Black
      // Zenith only scopes projectile spells.
      if (lines.doubleDamage) result.socketedDoubleDamage = 1;
      if (skill.tags.includes('投射物') && skill.tags.includes('法术')) {
        if (lines.projectileSpellHitMorePct)
          result.socketedHitMorePct = (result.socketedHitMorePct || 0)
            + lines.projectileSpellHitMorePct;
        if (lines.projectileSpellCooldownFlat)
          result.socketedCooldownFlat = (result.socketedCooldownFlat || 0)
            + lines.projectileSpellCooldownFlat;
        if (lines.projectileSpellExtraProjectiles)
          result.socketedExtraProjectiles = (result.socketedExtraProjectiles || 0)
            + lines.projectileSpellExtraProjectiles;
        if (lines.projectileSpellDurationLessPct)
          result.socketedDurationFactor = (result.socketedDurationFactor ?? 1)
            * (1 - lines.projectileSpellDurationLessPct);
        // Black Zenith: socketed projectile spells fire in a circle;
        // the ring covers the pack around you (.4 pack extra, the
        // +4 projectiles at .1 each in all directions).
        if (lines.projectileSpellCircle || lines.circleProjectiles)
          result.packExtraMultiplier = (result.packExtraMultiplier || 0) + .4;
      }
    }
    for (const item of Object.values(s.equipment)) {
      if (!item || !itemSocketedLines(item)?.vaalPactAllRed) continue;
      const socketed = equippedGemGroups(s)
        .filter(group => group.itemId === item.id)
        .flatMap(group => group.members)
        .filter(member => member.instance && member.definition);
      if (socketed.length && socketed.every(member =>
          (member.definition.attributeColors ?? []).includes('red'))) {
        result.vaalPact = 1;
      }
    }
  }
  const nativeBase=nativeSkillDamage(s,skill,result,context?.damagePart);
  // PoB: attack base damage is weapon + added damage only; the level
  // fallback base applies to spells without a gem damage table.
  result.damage+=nativeBase?.hit??(isAttack?0:(11+s.level*1.9));
  if(result.hasEldritch){
    result.eldritchPresence=bossPresence(s);
    if(s.charges.enabled)result.chargeCounts=Object.fromEntries(CHARGE_TYPES.map(key=>[key,s.charges.stacks[key].length]));
  }
  // Hollow Palm Technique: unencumbered = no weapon, shield or gloves.
  // Pre-scan cluster stats so tree dual-wield conditions also count it.
  result.hollowPalmUnencumbered=Boolean(s.jewels&&jewelStats(s,skill,result).hollowPalm
    &&!s.equipment.weapon&&!s.equipment.offhand&&!s.equipment.gloves);
  for(const id of s.allocated){
    const node=nodeMap.get(id),fx=nodeFx.get(id);
    if(fx?.replaceStats)mergeStats(result,fx.replaceStats);
    else{
      let nodeStats=passiveStats(fx?.nodeOverride||node,s,skill,result);
      for(const transform of fx?.transforms||[])nodeStats=transform(nodeStats);
      if(fx&&fx.scale!==1)nodeStats=Object.fromEntries(Object.entries(nodeStats).map(([k,v])=>[k,typeof v==='number'?v*fx.scale:v]));
      mergeStats(result,nodeStats);
    }
    if(fx?.extraStats)mergeStats(result,Object.fromEntries(Object.entries(fx.extraStats).map(([k,v])=>[k,v*(fx.scale||1)])));
    if(fx?.suppressEffects)continue;
    const resourceConditions=node?.conditions?.filter(modifier=>resourceCombatConditions.has(modifier.combat));
    if(resourceConditions?.length)resourcePassives.push({stats:{},conditions:resourceConditions});
    for(const modifier of node?.conditions??[]){
      if(!modifier.combat)continue;
      result.passiveCombatChecks??=[];
      result.passiveCombatChecks.push({condition:modifier.combat,active:passiveCombatCondition(modifier.combat,s)});
    }
    if(recentPassives.has(id)){
      result.recentChecks??=[];
      for(const {recent:key,recentSeconds:seconds=4} of recentPassives.get(id)){
        result.recentChecks.push({key,seconds,active:recently(s,key,seconds)});
      }
    }
    if(node?.effect)result[node.effect]=1;
    for(const effect of node?.passiveEffects||[])result[effect]=1;
    if(s.charges.enabled&&chargePassives.has(id)){
      result.chargeCounts??=Object.fromEntries(CHARGE_TYPES.map(key=>[key,s.charges.stacks[key].length]));
    }
  }
  mergeStats(result,masteryStats(s,skill,result));
  {
    const resourceConditions=masteryResourceConditions(s);
    if(resourceConditions.length)resourcePassives.push({stats:{},conditions:resourceConditions});
    for(const effect of selectedMasteryEffects(s)){
      for(const modifier of effect.conditions??[]){
        if(modifier.combat&&!resourceCombatConditions.has(modifier.combat)){
          result.passiveCombatChecks??=[];
          result.passiveCombatChecks.push({condition:modifier.combat,
            active:passiveCombatCondition(modifier.combat,s,result)});
        }
        if(modifier.recent){
          result.recentChecks??=[];
          result.recentChecks.push({key:modifier.recent,seconds:modifier.recentSeconds??4,
            active:recently(s,modifier.recent,modifier.recentSeconds??4)});
        }
        if((modifier.perCharge||modifier.maxCharge)&&s.charges.enabled)
          result.chargeCounts??=Object.fromEntries(CHARGE_TYPES.map(key=>[key,s.charges.stacks[key].length]));
      }
    }
    // Mastery early folds (before attribute/defence percentage scaling).
    const spent=masterySpent(s);
    if(result.strengthPerMastery)result.strength+=result.strengthPerMastery*spent;
    if(result.dexterityPerMastery)result.dexterity+=result.dexterityPerMastery*spent;
    if(result.intelligencePerMastery)result.intelligence+=result.intelligencePerMastery*spent;
    const pieceGlobal=slot=>s.equipment[slot]
      ?gearStats(s.equipment[slot],s,isAttack).global:{};
    if(result.helmetEsToArmour)
      result.armor+=(pieceGlobal('helmet').energyShield||0)*result.helmetEsToArmour;
    if(result.glovesArmourToEvasion)
      result.evasionRating+=(pieceGlobal('gloves').armor||0)*result.glovesArmourToEvasion;
    if(result.bootsEvasionToEs)
      result.energyShield+=Math.floor((pieceGlobal('boots').evasionRating||0)/8)
        *result.bootsEvasionToEs;
    if(result.shieldArmourPct&&shieldDefences)
      result.armor+=shieldDefences.armor*result.shieldArmourPct;
    if(result.bodyArmourEvasionPct)
      result.evasionRating+=(result.bodyArmourEvasion||0)*result.bodyArmourEvasionPct;
    if(result.blockPerShieldBlock&&shieldDefences)
      result.block+=Math.floor(shieldDefences.block*100/5)*.01*result.blockPerShieldBlock;
    if(result.suppressionEvasionGearPct){
      const evasionPiece=slot=>(pieceGlobal(slot).evasionRating||0)>0;
      if(evasionPiece('boots')&&evasionPiece('helmet')&&evasionPiece('gloves'))
        result.suppression+=result.suppressionEvasionGearPct;
    }
    if(result.suppressionPerDagger){
      const daggers=[s.equipment.weapon,s.equipment.offhand]
        .filter(item=>item?.weaponType==='dagger').length;
      result.suppression+=result.suppressionPerDagger*daggers;
    }
    if(result.mainHandSocketDefences&&s.equipment.weapon?.sockets?.colors){
      const colors=s.equipment.weapon.sockets.colors;
      result.armorPct+=.1*colors.filter(color=>color==='红').length;
      result.evasionRatingPct+=.1*colors.filter(color=>color==='绿').length;
    }
    if(result.bowGreenSocketAccuracy&&s.equipment.weapon?.weaponType==='bow')
      result.accuracy+=result.bowGreenSocketAccuracy
        *(s.equipment.weapon.sockets?.colors?.filter(color=>color==='绿').length||0);
    if(result.dualWieldNoInherentBlock&&result.dualWielding)result.block-=.15;
    if(result.castingChillFreezeImmune&&skill.tags.includes('法术')){
      result.chillImmune=1;result.freezeImmune=1;
    }
    if(result.freezeImmuneAfterEsRecharge&&s.esRechargeStartedAt!==undefined
      &&s.elapsed-s.esRechargeStartedAt<4)result.freezeImmune=1;
    if(result.lifeRegenWhileMovingPct&&s.enemy?.hp>0)
      result.lifeRegenPct+=result.lifeRegenWhileMovingPct;
    if(result.manaRegenArcaneSurge&&s.arcaneSurgeUntil>s.elapsed)
      result.manaRegen+=result.manaRegenArcaneSurge;
    if(result.skillDurationMorePct||result.skillDurationLessPct)
      result.skillDurationFactor=(result.skillDurationFactor??1)
        *(1+(result.skillDurationMorePct||0))*(1-(result.skillDurationLessPct||0));
    if(result.projectileSpeedMorePct||result.projectileSpeedLessPct)
      result.projectileSpeedPct=(1+result.projectileSpeedPct)
        *(1+(result.projectileSpeedMorePct||0))*(1-(result.projectileSpeedLessPct||0))-1;
    if((result.strikeAdditionalTargets||0)>0&&skill.tags.includes('近战'))
      result.packExtraMultiplier=(result.packExtraMultiplier||0)
        +result.strikeAdditionalTargets*LOOT_TUNING.spreadShare
          *(1+(result.strikeAdditionalTargetRangePct||0));
    if(result.brandAttachNewTarget&&skill.tags.includes('烙印'))
      result.packExtraMultiplier=(result.packExtraMultiplier||0)+LOOT_TUNING.spreadShare;
    if(result.minionAreaPct)
      result.packExtraMultiplier=(result.packExtraMultiplier||0)+result.minionAreaPct*LOOT_TUNING.minionAreaWeight;
    if(result.shockSpread)
      result.packExtraMultiplier=(result.packExtraMultiplier||0)+LOOT_TUNING.spreadShare;
    // Limited-scope area folds into pack coverage at the same rate as
    // generic area (areaOfEffectPct weight .5), capped by packMultiplier.
    const limitedArea=skill.tags.includes('连锁')?result.chainRangePct||0:0;
    if(limitedArea)
      result.packExtraMultiplier=(result.packExtraMultiplier||0)+limitedArea*LOOT_TUNING.packMultiplierWeights.areaOfEffectPct;
    if(result.meleeSplash&&skill.tags.includes('近战'))
      result.packExtraMultiplier=(result.packExtraMultiplier||0)+LOOT_TUNING.spreadShare;
    if(result.igniteSpreadRadius||result.freezeSpreadRadius)
      result.packExtraMultiplier=(result.packExtraMultiplier||0)+LOOT_TUNING.spreadShare;
    if(skill.tags.includes('投射物')&&(result.additionalPierce||0)>0)
      result.packExtraMultiplier=(result.packExtraMultiplier||0)
        +Math.min(LOOT_TUNING.pierceShareCap,result.additionalPierce)*LOOT_TUNING.pierceShare;
    if(skill.tags.includes('投射物')&&result.forkAdditionalProjectileChance)
      result.packExtraMultiplier=(result.packExtraMultiplier||0)
        +result.forkAdditionalProjectileChance*LOOT_TUNING.spreadShare;
    if(s.equipment.weapon?.weaponType==='bow'&&isAttack){
      const far=Math.min(1,Math.max(0,((s.enemy?.distance??30)-5)/35));
      if(result.projectileFarCritPct)
        result.critChancePct=(result.critChancePct||0)
          +result.projectileFarCritPct*far;
      if(result.projectileFarDamagePct)
        result.attackPct=(result.attackPct||0)
          +result.projectileFarDamagePct*far;
    }
    if(result.damagePerLinkedTargetPct)
      result.damagePct+=result.damagePerLinkedTargetPct*activeLinkCount(s);
    if(result.linkRedirectElementalAilments&&activeLinkCount(s)>0)
      result.signSinEaterRedirect=1;
    if(result.linkedTargetNearbyExposure&&activeLinkCount(s)>0){
      result.nearbyFireExposure=1;result.nearbyColdExposure=1;result.nearbyLightningExposure=1;
    }
    const armedMines=(s.deployments?.instances||[])
      .filter(d=>d.kind==='mine'&&d.detonation==='armed')
      .reduce((n,d)=>n+d.count,0);
    if(result.mineEnemyDamageTakenPerMine&&armedMines)
      result.enemyDamageTakenPct=(result.enemyDamageTakenPct||0)
        +Math.min(.1,result.mineEnemyDamageTakenPerMine*armedMines);
    if(result.mineEnemyDamageDealtPerMine&&armedMines)
      result.damageTakenPct=(result.damageTakenPct||0)
        -Math.min(.1,result.mineEnemyDamageDealtPerMine*armedMines);
  }
  mergeStats(result,jewelStats(s,skill,result));
  // Alchemist's Genius (Spiked Concoction): fixed game buff, 20%
  // increased flask charges gained and 10% increased flask effect.
  if(s.alchemistGeniusUntil>s.elapsed){
    result.alchemistGeniusActive=1;
    result.flaskChargeGainPct=(result.flaskChargeGainPct||0)+.2;
    result.flaskEffectPct=(result.flaskEffectPct||0)+.1;
  }
  {const flaskStats=activeFlaskStats(s,result);
  if(result.flasksApplyToMinionsOnly){
    // Umbilicus Immortalis: flasks do not apply to you; zombies and
    // spectres get the offensive share instead.
    result.minionPct=(result.minionPct||0)+(flaskStats.damagePct||0);
    result.minionAttackSpeed=(result.minionAttackSpeed||0)+(flaskStats.attackSpeed||0);
    result.minionCastSpeed=(result.minionCastSpeed||0)+(flaskStats.castSpeed||0);
  }else{
    mergeStats(result,flaskStats);
    if(result.flasksApplyToMinions){
      result.minionPct=(result.minionPct||0)+(flaskStats.damagePct||0);
      result.minionAttackSpeed=(result.minionAttackSpeed||0)+(flaskStats.attackSpeed||0);
      result.minionCastSpeed=(result.minionCastSpeed||0)+(flaskStats.castSpeed||0);
    }
  }}
  mergeStats(result,activeUniqueFlaskStats(s,result));
  mergeStats(result,divinationStats(s));
  if(result.vaalFlaskCritPct&&skill.id.includes('vaal'))result.critChancePct+=result.vaalFlaskCritPct;
  if(result.vaalFlaskDamagePct&&skill.id.includes('vaal'))result.damagePct+=result.vaalFlaskDamagePct;
  // Fasting: movement speed while under no flask effects.
  result.anyFlaskEffectActive=anyFlaskEffectActive(s)?1:0;
  if(result.movementSpeedNoFlaskEffectPct&&!result.anyFlaskEffectActive)
    result.movementSpeed+=result.movementSpeedNoFlaskEffectPct;
  // Numbing Elixir: reduced non-damaging ailment effect during a life
  // flask (chill/shock magnitude, freeze duration).
  if(result.reducedNonDamagingAilmentEffectDuringLifeFlaskPct&&s.flaskHealing>0){
    const less=result.reducedNonDamagingAilmentEffectDuringLifeFlaskPct;
    result.chillEffectTakenPct=(result.chillEffectTakenPct||0)-less;
    result.shockEffectTakenPct=(result.shockEffectTakenPct||0)-less;
    result.freezeDurationTakenPct=(result.freezeDurationTakenPct||0)-less;
  }
  // Darting Movements: no movement model; "while moving" is judged as
  // in combat (user decision, annotated in the passive text).
  if(result.suppressionWhileMovingPct&&s.enemy?.hp>0)
    result.suppression+=result.suppressionWhileMovingPct;
  // Corruption implicits with the same while-moving judgement.
  if(result.evasionRatingWhileMoving&&s.enemy?.hp>0)
    result.evasionRating+=result.evasionRatingWhileMoving;
  if(result.lifeRegenWhileMovingFlat&&s.enemy?.hp>0)
    result.regen=(result.regen||0)+result.lifeRegenWhileMovingFlat;
  // Precise Focus: crit multiplier after channelling long enough.
  if(result.critMultiIfChannellingPct&&skill.tags.includes('引导')
    &&s.channelSkillId===skill.id
    &&(s.channelSeconds||0)>=(result.critMultiChannellingSeconds||1))
    result.critMulti+=result.critMultiIfChannellingPct;
  mergeStats(result,activeTinctureStats(s,skill,result));
  applyGroundStats(s,result);
  applyCampaignRewards(s,result);
  result.linkBuffs=linkBuffs(s,result);
  if(result.linkBuffs.allyCritMultiBonus){
    result.minionCritMulti=(result.minionCritMulti||0)+result.linkBuffs.allyCritMultiBonus/100;
    result.totemCritMulti=(result.totemCritMulti||0)+result.linkBuffs.allyCritMultiBonus/100;
  }
  // Link-count passives (Potent Connections), phasing passives,
  // fortification regen, brand-attached damage taken, and minion
  // increases applying to you (Spiritual Aid / Spiritual Command).
  const linkedTargets=activeLinkCount(s);
  if(linkedTargets>=4&&result.linkDefencesPct){
    result.armorPct+=result.linkDefencesPct;
    result.evasionRatingPct+=result.linkDefencesPct;
    result.energyShieldPct+=result.linkDefencesPct;
  }
  if(linkedTargets>=2&&result.linkMovementSpeedPct)result.movementSpeed+=result.linkMovementSpeedPct;
  if((s.phasingUntil||0)>s.elapsed||result.phasing){
    result.movementSpeed+=result.phasingMovementSpeedPct||0;
    result.evasionRatingPct+=result.phasingEvasionPct||0;
    result.phasingActive=1;
  }
  if(result.lifeRegenPerFortificationPct&&s.fortifyTimer>0)
    result.lifeRegenPct+=result.lifeRegenPerFortificationPct*s.fortifyStacks;
  if(result.enemyDamageTakenPerBrandPct){
    const brands=(s.deployments?.instances||[])
      .filter(d=>d.kind==='brand'&&d.status==='active'&&d.attached).length;
    if(brands)result.enemyDamageTakenPct=(result.enemyDamageTakenPct||0)
      +result.enemyDamageTakenPerBrandPct*brands;
  }
  if(result.minionDamageAffectsYou)result.damagePct+=result.minionPct||0;
  if(result.heraldCount){
    result.attackSpeed+=result.attackCastSpeedWhileHeraldPct||0;
    result.castSpeed+=result.attackCastSpeedWhileHeraldPct||0;
    result.minionAttackSpeed=(result.minionAttackSpeed||0)
      +(result.minionAttackCastSpeedWhileHeraldPct||0);
    result.minionCastSpeed=(result.minionCastSpeed||0)
      +(result.minionAttackCastSpeedWhileHeraldPct||0);
  }
  if(result.minionAttackSpeedAffectsYou){
    result.attackSpeed+=result.minionAttackSpeed||0;
    result.castSpeed+=result.minionCastSpeed||0;
  }
  // Slivertongue: increased crit chance with forking arrows, only
  // when the main projectile skill can fork (support fork, gear fork
  // chance, native fork skills).
  if(result.forkCritChancePct&&skill.tags.includes('投射物')
    &&!result.projectilesCannotPierceForkChain
    &&!(isSpell&&result.spellProjectilesCannotFork)
    &&((support.projectiles?.fork||0)>0
      ||(support.projectiles?.additionalForks||0)>0
      ||(result.forkAdditionalProjectileChance||0)>0
      ||skill.tags.includes('分裂')))
    result.critChancePct+=result.forkCritChancePct;
  if(result.pierceArrowDamagePct&&isAttack&&weapon?.weaponType==='bow'
    &&skill.tags.includes('投射物')
    &&((result.pierce||0)+(result.additionalPierce||0)
      +(support.projectiles?.pierce||0))>=1)
    result.damagePct+=result.pierceArrowDamagePct;
  if(isAttack&&weapon?.weaponType==='bow'){
    result.attackPct+=result.bowPct||0;
    result.critChancePct+=result.bowCritChancePct||0;
    result.critMulti+=result.bowCritMulti||0;
  }
  if(skill.tags.includes('法术')&&!isMinion)result.critChancePct+=result.spellCritChancePct||0;
  if(isAttack){
    for(const type of ['Fire','Cold','Lightning','Chaos']){
      const key=type.toLowerCase()+'Penetration';
      result[key]=(result[key]||0)+(result['attack'+type+'Penetration']||0);
    }
  }
  // Conduit shares endurance, frenzy and power charges with nearby allies
  // (minions): frenzy grants damage and speed, power critical chance,
  // endurance physical reduction and resistances (see woundAlly).
  if((result.conduit||result.chargeShareEndurance)&&s.charges?.enabled){
    // Ambu's Charge / Replica: only endurance charges are shared.
    const frenzy=result.conduit?s.charges.stacks.frenzy.length:0;
    const power=result.conduit?s.charges.stacks.power.length:0;
    result.conduitCharges={frenzy,power,endurance:s.charges.stacks.endurance.length};
    result.minionAttackSpeed=(result.minionAttackSpeed||0)+frenzy*.04;
    result.minionCastSpeed=(result.minionCastSpeed||0)+frenzy*.04;
    result.minionCritChancePct=(result.minionCritChancePct||0)+power*.4;
    result.chargeCounts??=Object.fromEntries(CHARGE_TYPES.map(key=>[key,s.charges.stacks[key].length]));
  }
  if(result.runebinder)result.totemLimit=(result.totemLimit||0)-1;
  applyWarcryStats(s,result);
  for(const attr of ['strength','dexterity','intelligence']){
    result[attr]=Math.floor((result[attr]+result.allAttributes)*(1+result[attr+'Pct'])+1e-9);
  }
  applyEldritchAttributes(result);
  const targetConditions=targetOffenseConditions(s);
  // These target gates feed only the conditional affixes below. A bare
  // skill must not rebuild every equipment trial when an unrelated
  // ignite starts/expires; supports and other systems have their own gates.
  if(!isMinion&&[
    'hitDamageAgainstChilledEnemiesPct','hitAndAilmentDamageAgainstBlindedEnemiesPct',
    'critChanceAgainstShockedEnemiesPct','critChanceAgainstPoisonedEnemiesPct','critChanceAgainstBlindedEnemiesPct',
    'fireMinAgainstBurningEnemies','fireMaxAgainstBurningEnemies',
    'fireMinAgainstIgnitedEnemies','fireMaxAgainstIgnitedEnemies',
    'coldMinAgainstChilledOrFrozenEnemies','coldMaxAgainstChilledOrFrozenEnemies',
    'lightningMinAgainstShockedEnemies','lightningMaxAgainstShockedEnemies',
  ].some(key=>result[key]))
    result.targetOffenseConditionSignature=Object.values(targetConditions).map(Boolean).join('');
  if(!isMinion){
    if(targetConditions.blinded)result.damagePct+=result.hitAndAilmentDamageAgainstBlindedEnemiesPct;
    if(targetConditions.shocked)result.critChancePct+=result.critChanceAgainstShockedEnemiesPct;
    if(targetConditions.poisoned)result.critChancePct+=result.critChanceAgainstPoisonedEnemiesPct;
    if(targetConditions.blinded)result.critChancePct+=result.critChanceAgainstBlindedEnemiesPct;
    if(targetConditions.burning){
      result.fireMin+=result.fireMinAgainstBurningEnemies;
      result.fireMax+=result.fireMaxAgainstBurningEnemies;
    }
    if(targetConditions.ignited){
      result.fireMin+=result.fireMinAgainstIgnitedEnemies;
      result.fireMax+=result.fireMaxAgainstIgnitedEnemies;
    }
    if(targetConditions.chilled||targetConditions.frozen){
      result.coldMin=(result.coldMin||0)+result.coldMinAgainstChilledOrFrozenEnemies;
      result.coldMax=(result.coldMax||0)+result.coldMaxAgainstChilledOrFrozenEnemies;
    }
    if(targetConditions.shocked){
      result.lightningMin=(result.lightningMin||0)+result.lightningMinAgainstShockedEnemies;
      result.lightningMax=(result.lightningMax||0)+result.lightningMaxAgainstShockedEnemies;
    }
  }
  if(!skill.tags.includes('法术')||isMinion)result.spellEnergyShieldLeech=0;
  if(isMinion){
    result.energyShieldLeech=0;
    result.fireEnergyShieldLeech=0;result.coldEnergyShieldLeech=0;result.lightningEnergyShieldLeech=0;result.chaosEnergyShieldLeech=0;
  }
  uniqueSystemsLateStats(s,skill,result,'early');
  result.ward=Math.max(0,Math.floor(result.ward*(1+result.wardPct)*(1-(result.wardLessPct||0))));
  applyUniqueAttributes(result,s,shieldDefences);
  const layout=context?runtimeGemLayout(s,context,result,inactiveEquipment):socketInfo(s,result);
  Object.defineProperty(result,'gemLayout',{value:layout});
  applyPobModConditions(s,result,skill);
  const addedEffectiveness=nativeBase?.addedEffectiveness ??
    gemAddedDamageEffectiveness(skill.id,effectiveGemLevel(s,skill.id,result,layout));
  // Weapon attack skills: the gem's power table equals its
  // baseMultiplier, so multiplying both the power ratio and
  // weaponMultiplier double-counts +gem levels, and pre-scaling added
  // flat damage by damageEffectiveness then multiplying the whole hit
  // by weaponMultiplier squares the added share. Keep every base
  // (weapon, granted flat, gear/support added) unscaled here and let
  // skillMultiplier carry weaponMultiplier exactly once (panel, real
  // hit, ailments and triggerBase all read it). Spells keep added
  // damage scaled by effectiveness against their level-row hit.
  const weaponSkill=isAttack&&!isMinion&&nativeBase?.weaponMultiplier!=null;
  result.weaponMultiplier=weaponSkill?nativeBase.weaponMultiplier:1;
  // Panel bases are pre-weaponMultiplier (skillMultiplier carries it once),
  // so added damage enters at effectiveness/weaponMultiplier: the panel hit
  // then settles weapon x multiplier + added x effectiveness, matching the
  // segment path instead of added x weaponMultiplier.
  const addedScale=weaponSkill?addedEffectiveness/Math.max(.01,result.weaponMultiplier):addedEffectiveness;
  result.sourceSkillIncreasedDamage=sourceIncreasedDamage({stats:nativeBase?.resolvedStats||{}});
  result.sourceFireDotMultiplier=(nativeBase?.resolvedStats?.['fire_dot_multiplier_+']||0)/100;
  result.sourceColdDotMultiplier=(nativeBase?.resolvedStats?.['cold_dot_multiplier_+']||0)/100;
  result.sourceAreaOfEffectPct=(nativeBase?.resolvedStats?.['base_skill_area_of_effect_+%']||0)/100;
  result.sourceProjectileSpeedPct=(nativeBase?.resolvedStats?.['base_projectile_speed_+%']||0)/100;
  // Inherent skill stun lines (PoB v2.21.1 constant/quality stats,
  // merged in resolvedStats): Ground Slam / Heavy Strike / Vaal Ground
  // Slam carry 25% reduced enemy stun threshold, Vaal Ground Slam
  // +200% stun duration, quality stun duration on several slams.
  // Earthquake itself has no such line in 3.19 (its stun comes from
  // the aftershock hit size plus Seismic Cry / Stun support / gear,
  // all settled in the same stun roll); do not invent one here.
  result.skillStunThresholdReduction=
    (nativeBase?.resolvedStats?.['base_stun_threshold_reduction_+%']||0)/100;
  result.skillStunDurationPct=
    (nativeBase?.resolvedStats?.['base_stun_duration_+%']||0)/100;
  Object.defineProperty(result,'mechanicAccess',{value:mechanicAccess(s,result),configurable:true});
  if(s.charges.enabled&&(result.usesChargeMods||result.usesChargeScaling)){
    result.chargeCounts??=Object.fromEntries(CHARGE_TYPES.map(key=>[key,s.charges.stacks[key].length]));
  }
  if(isAttack&&result.dualWielding)result.attackPct+=result.mainHandAttackPct/2;
  // Battlemage (Inquisitor Instruments of Virtue / Cadigan's Crown and
  // kin, 3.19): gain added spell damage equal to the main-hand
  // weapon's damage -- local physical (quality/local increased already
  // inside gearStats) plus local elemental/chaos, including the
  // per-10-attribute weapon lines at the same floor(attr/10) scale the
  // attack path settles in applyPobModConditions. It enters as added
  // spell damage, so the skill's added-damage effectiveness scales it
  // in addedElement/spellPhysicalBase below; panel, live hit, ailment
  // base and triggered spells all read the same typedDamage. Off-hand
  // weapon damage and global "added damage to attacks" never count.
  if(result.battlemage&&result.mainHandDamage&&skill.tags.includes('法术')&&!isMinion){
    const main=result.mainHandDamage;
    result.spellMin=(result.spellMin||0)+main.damage-main.physicalSpread;
    result.spellMax=(result.spellMax||0)+main.damage+main.physicalSpread;
    for(const type of ['Fire','Cold','Lightning','Chaos']){
      for(const end of ['Min','Max']){
        const key=`spell${type}${end}`;
        result[key]=(result[key]||0)+(main[`attack${type}${end}`]||0);
      }
    }
    for(const [type,attribute] of [['Fire','Strength'],['Cold','Dexterity'],['Lightning','Intelligence']]){
      const scale=Math.floor((result[attribute.toLowerCase()]||0)/10);
      if(!scale)continue;
      for(const end of ['Min','Max']){
        const key=`spell${type}${end}`;
        result[key]=(result[key]||0)+scale*(main[`attack${type}${end}Per${attribute}`]||0);
      }
    }
    result.battlemageActive=1;
  }
  result.maxHp+=Math.floor(result.strength/2);
  const addedElement=(type,attackType)=>{
    if(isMinion)return 0;
    const mean=key=>((result[key+'Min']||0)+(result[key+'Max']||0))/2;
    return (mean(type)+(isAttack?mean(attackType):mean(attackType.replace('attack','spell'))))*addedScale;
  };
  result.maxMana=Math.round((34+s.level*6+Math.floor(result.intelligence/2)+result.bonusMana)*(1+result.manaPct));
  if(result.spellDamagePer100ManaPct)result.spellDamagePct+=Math.min(
    result.spellDamagePer100ManaCapPct||Infinity,
    Math.floor(result.maxMana/100)*result.spellDamagePer100ManaPct);
  result.manaCap=result.maxMana;
  if(result.aspectReservationPct&&!result.noReservationSkills?.includes('Aspect of the Cat'))result.manaCap=Math.max(0,result.maxMana-Math.ceil(result.maxMana*result.aspectReservationPct/(1+(result.manaReservationEfficiency||0))-1e-9));
  result.manaRecoveryMod=Math.max(0,1+result.manaRecoveryRatePct);
  result.manaRegen=(5+result.maxMana*(.022+result.manaRegenFraction)+result.bonusManaRegen)*(1+result.manaRegenPct)*result.manaRecoveryMod;
  result.gemLevel=effectiveGemLevel(s,skill.id,result,layout);
  const source = combatSource(s, skill, result);
  const costs = gemCostInfo(s, result, layout);
  const activeState = s.pobActiveSkillState?.[context?.instance.id];
  const costScale = costs.multiplier * (1 + (activeState?.bloodCharges || 0) * (source?.stats['blood_scythe_cost_+%_final_per_charge'] || 0) / 100);
  const resourceCost = source?.costs || {};
  const percentCost = result.maxMana * (resourceCost.ManaPercent || 0) / 100;
  const gemCost = costs.cost + Math.floor(percentCost * costScale);
  result.skillLifeCost = Math.floor((resourceCost.Life || 0) * costScale);
  result.skillShieldCost = Math.floor((resourceCost.ES || 0) * costScale);
  result.linkedBaseManaCost = gemCost;
  const gemLevelIndex=result.gemLevel-1;
  const mine = context?.definition.mine;
  // Persistent triggered spells (Tempest Shield bolt, 6% base crit)
  // are not in the active damage-gem map combatSource reads, so fall
  // back to the same PoB level-row sourceFields for base crit.
  const sourceCritChance = source?.fields.critChance
    ?? GEM_LEVEL_DATA[skill.id]?.sourceLevelRows?.[gemLevelIndex]?.sourceFields?.critChance;
  if (sourceCritChance !== undefined && !isAttack) result.critChance = sourceCritChance / 100;
  if (mine) result.critChance = GEM_LEVEL_DATA[skill.id].sourceLevelRows[gemLevelIndex].sourceFields.critChance / 100;
  if (result.sandstormWeaponCrit && !isAttack) result.critChance = result.sandstormWeaponCrit;
  result.cooldown=(GEM_LEVEL_DATA[skill.id]?.cooldowns?.[gemLevelIndex]||0)/
    Math.max(.01,1+result.globalCooldownRecovery)+(result.cooldownFlat||0);
  // The documented custom socket discount joins increased/reduced cost. PoB
  // rounds reductions up, increases down, then efficiency and total flat cost.
  const manaReduction=result.manaDiscount+layout.matched*.03;
  // Indigon increased cost joins the increased/reduced pool.
  const scaledManaCost=gemCost*(1-manaReduction+(result.indigonCostIncrease||0))*(1-(result.socketedManaCostLess||0));
  const reducedManaCost=Math.max(0,manaReduction>0?Math.ceil(scaledManaCost):Math.floor(scaledManaCost));
  result.manaCost=Math.max(0,Math.round(reducedManaCost/(1+result.manaCostEfficiency))+result.manaCostFlat);
  if(result.flaskManaCostPct)result.manaCost=Math.round(result.manaCost*(1+result.flaskManaCostPct));
  if(result.flaskFreeSkills)result.manaCost=0;
  result.gemManaCost = result.manaCost;
  result.manaPerHit=(isAttack?1+result.attackManaOnHit:0)+result.bonusManaHit;
  applyAuras(s,result,
    {...minionReservation(s,result,layout),available:layout.mainActive},[...persistentSkillRuntime(s,result),...grantedPersistentEntries(s)]);
  // The layout is derived before persistent statuses exist, so a
  // persistent main skill paused there (disabled, reservation budget,
  // requirement) still looked active with no reason. Fold the real
  // pause back into the layout every surface reads.
  {
    const mainStatus=layout.mainInstanceId
      ?result.persistentSkillStatus?.[layout.mainInstanceId]:null;
    if(layout.mainActive&&mainStatus&&!mainStatus.active&&!mainStatus.vaalBase){
      layout.mainActive=false;
      layout.mainReason=mainStatus.pauseReason||'已停用';
      for(const entry of layout.instances){
        if(entry.instanceId===layout.mainInstanceId&&entry.isMainGroup){
          entry.status='inactive';entry.reason=layout.mainReason;
        }else if(entry.isMainGroup&&entry.role==='support'&&entry.status==='active'){
          entry.status='inactive';entry.reason='主技能暂停：'+layout.mainReason;
        }
      }
      for(const grant of layout.grants){
        if(grant.appliesToMain&&!grant.reason)grant.reason='主技能暂停：'+layout.mainReason;
      }
      layout.active=[];layout.activeSocketIndexes=[];
      const inactiveInstances=layout.instances.filter(entry=>
        entry.role==='support'&&entry.status==='inactive');
      layout.inactive=[...new Set(inactiveInstances.map(entry=>entry.definitionId))];
      layout.inactiveReasons={};
      for(const entry of inactiveInstances)
        layout.inactiveReasons[entry.definitionId]??=entry.reason;
    }
  }
  // Watcher's Eye / Clear Mind / Melding / Mantra settle against the
  // auras that actually affect the player (post-applyAuras status).
  {
    const post=uniqueJewelPostAuraStats(s,skill,result);
    if(post.manaPct||post.bonusMana){
      const oldMaxMana=result.maxMana;
      mergeStats(result,post);
      result.maxMana=Math.round((34+s.level*6+Math.floor(result.intelligence/2)+result.bonusMana)*(1+result.manaPct));
      result.manaCap+=result.maxMana-oldMaxMana;
    }else mergeStats(result,post);
  }
  uniqueSystemsLateStats(s,skill,result,'late');
  if(result.damagePerHeraldPct&&result.heraldCount)
    result.damagePct+=result.damagePerHeraldPct*result.heraldCount;
  // Cluster-notable state gates (herald/curse/minion/totem/brand): fold
  // the conditional stats into their base channels against live state.
  // recentChecks/deploymentSignature/enemyCursedActive let needsRefresh
  // invalidate the cached stats when the gate flips.
  {
    const recentCheck=(key,seconds=4)=>{
      result.recentChecks??=[];
      if(!result.recentChecks.some(check=>check.key===key&&check.seconds===seconds))
        result.recentChecks.push({key,seconds,active:recently(s,key,seconds)});
      return recently(s,key,seconds);
    };
    result.enemyCursedActive=enemyCursed(s,s.enemy);
    result.deploymentSignature=deploymentSignatureOf(s);
    const heralds=result.heraldCount||0;
    if(heralds){
      result.damagePct+=result.damageWhileHeraldPct||0;
      result.minionPct+=result.minionDamageWhileHeraldPct||0;
      result.elementalDamagePct+=result.elementalDamageWhileHeraldPct||0;
      result.dotPct+=result.dotWhileHeraldPct||0;
      const ailmentChance=result.ailmentChanceWhileHerald||0;
      result.igniteChance+=ailmentChance;
      result.freezeChance+=ailmentChance;
      result.shockChance+=ailmentChance;
      result.minionMovementSpeed=(result.minionMovementSpeed||0)
        +(result.minionMovementSpeedPerHeraldPct||0)*heralds;
    }
    if(result.critMultiIfHeraldCritPct&&recentCheck('heraldCrit'))
      result.critMulti+=result.critMultiIfHeraldCritPct;
    if(result.maxElementalResistanceIfCursedKillPct&&recentCheck('cursedKill')){
      result.maxFireResistance+=result.maxElementalResistanceIfCursedKillPct;
      result.maxColdResistance+=result.maxElementalResistanceIfCursedKillPct;
      result.maxLightningResistance+=result.maxElementalResistanceIfCursedKillPct;
    }
    if(result.lifeRegenIfMinionDiedPct&&recentCheck('minionDeath'))
      result.lifeRegenPct+=result.lifeRegenIfMinionDiedPct;
    const golems=(s.allies?.units||[]).filter(unit=>unit.kind==='golem'&&unit.hp>0).length;
    if(result.damagePerGolemPct&&golems)result.damagePct+=result.damagePerGolemPct*golems;
    const totemSummonedRecently=recentCheck('totemSummon');
    if(result.attackCastSpeedIfTotemSummonedPct&&totemSummonedRecently){
      result.attackSpeed+=result.attackCastSpeedIfTotemSummonedPct;
      result.castSpeed+=result.attackCastSpeedIfTotemSummonedPct;
    }
    if(result.totemDamageIfNotSummonedPct
      &&!recentCheck('totemSummon',result.totemDamageIfNotSummonedSeconds||2))
      result.totemPct=(result.totemPct||0)+result.totemDamageIfNotSummonedPct;
    const totemCount=(s.deployments?.instances||[])
      .filter(d=>d.kind==='totem'&&d.status==='active')
      .reduce((n,d)=>n+d.count,0)
      +(s.allies?.units||[]).filter(unit=>unit.kind==='totem'&&unit.hp>0).length;
    if(result.movementSpeedPerTotemPct&&totemCount)
      result.movementSpeed+=result.movementSpeedPerTotemPct*totemCount;
    // Totem damage applies to skills cast by totems: native totem gems
    // (图腾 tag) and totem-supported skills. The pack-totem ally path
    // reads triggerBase, so it must not add totemPct a second time.
    // Vaal Ancestral Warchief quality: 1% increased totem damage per
    // quality point, joining the increased totem damage pool.
    if(ANCESTRAL_TOTEMS[skill.id]?.qualityTotemDamagePct)
      result.totemPct=(result.totemPct||0)
        +ANCESTRAL_TOTEMS[skill.id].qualityTotemDamagePct
        *effectiveGemQuality(s,skill.id,result,layout);
    const totemContext=skill.tags.includes('图腾')
      ||(context?Boolean(totemInfoForContext(context,result)):false);
    result.totemDamageFolded=totemContext?1:0;
    if(totemContext){
      result.damagePct+=result.totemPct||0;
      result.areaOfEffectPct+=result.totemAreaPct||0;
      if(skill.tags.includes('法术'))result.damagePct+=result.totemSpellDamagePct||0;
    }
    result.brandHalfActive=brandHalfActiveOf(s);
    if(result.brandAreaAfterHalfPct&&result.brandHalfActive)
      result.areaOfEffectPct+=result.brandAreaAfterHalfPct;
    if(skill.tags.includes('近战')){
      const ownerArea=Math.max(0,...(s.deployments?.instances||[])
        .filter(d=>d.kind==='totem'&&d.status==='active')
        .map(d=>d.ownerAreaPct||0));
      if(ownerArea)result.areaOfEffectPct+=ownerArea;
    }
    // Scoped-range lines (user decision 2026-12-28): hex / curse-aura /
    // warcry / herald / brand attachment (+recall, +unattached ramp) /
    // totem placement / melee splash area and flat melee strike range
    // fold into the ordinary areaOfEffectPct channel at the same rate,
    // only while the matching skill type is in use (main skill, equipped
    // auxiliary gem, active herald/deployment, socketed warcry).
    // packMultiplier then applies the usual .5 weight and 2.5 cap.
    // Flat strike range converts at +1 = +10% area equivalent, the
    // weapon-range precedent's magnitude; sword/shield/nearby variants
    // keep their own conditions. Brand Recall's grant is folded while
    // brands are in use (no recalled-state channel in the pack model).
    result.scopedAreaPct=0;
    if(result.hexAreaPct||result.hexAreaLessPct||result.curseAuraAreaPct||result.warcryAreaPct
        ||result.heraldAreaPct||result.brandAttachmentRangePct
        ||result.brandRecallAttachmentRangePct
        ||result.brandAttachmentRangePerSecondPct
        ||result.totemPlacementRangePct||result.meleeSplashAreaPct
        ||result.meleeStrikeRange||result.meleeStrikeRangeSword
        ||result.meleeStrikeRangeShield||result.meleeStrikeRangeNearby){
      const groups=equippedGemGroups(s);
      const equippedActive=groups.flatMap(group=>
        group.active.filter(member=>member.instance));
      const hexInUse=CURSE_GEMS[skill.id]?.kind==='hex'
        ||skill.tags.includes('咒术')
        ||equippedActive.some(member=>
          CURSE_GEMS[member.definition?.id]?.kind==='hex');
      const curseAuraInUse=groups.some(group=>
          group.active.some(member=>member.instance
            &&CURSE_GEMS[member.definition?.id]?.kind==='hex')
          &&group.supports.some(member=>member.instance
            &&member.definition?.id?.includes('blasphemy')))
        ||(s.flasks||[]).some(slot=>slot.curseAura
          &&slot.activeUntil>s.elapsed);
      const warcryInUse=skill.tags.includes('战吼')
        ||equippedActive.some(member=>
          ACTIVE_EFFECT_DEFINITIONS[member.definition?.id]?.kind==='warcry');
      // Native totem/brand gems carry no 图腾/烙印 tag on every runtime
      // skill, so direct deployment evidence is the type check.
      const directDeployment=(id,kind)=>
        pobGemDeploymentProfile(id)?.deploymentEvidence?.some(entry=>
          entry.kind===kind&&entry.relationship==='direct');
      const brandInUse=skill.tags.includes('烙印')
        ||skill.id==='pob-brand-recall'
        ||directDeployment(skill.id,'brand')
        ||equippedActive.some(member=>
          directDeployment(member.definition?.id,'brand'))
        ||(s.deployments?.instances||[]).some(d=>
          d.kind==='brand'&&d.status==='active');
      const heraldInUse=skill.tags.includes('捷')||heralds>0;
      const totemInUse=totemContext||totemCount>0
        ||directDeployment(skill.id,'totem')
        ||equippedActive.some(member=>
          directDeployment(member.definition?.id,'totem'));
      let scoped=0;
      // Coiling Whisper reduced hex area joins the same increased/
      // reduced pool (packMultiplier weight/cap unchanged).
      if(hexInUse)scoped+=(result.hexAreaPct||0)-(result.hexAreaLessPct||0);
      if(curseAuraInUse)scoped+=result.curseAuraAreaPct||0;
      if(warcryInUse)scoped+=result.warcryAreaPct||0;
      if(heraldInUse)scoped+=result.heraldAreaPct||0;
      if(brandInUse){
        result.brandAttachmentRampPct=brandAttachmentRampPct(s,result);
        scoped+=(result.brandAttachmentRangePct||0)
          +(result.brandRecallAttachmentRangePct||0)
          +result.brandAttachmentRampPct;
      }
      if(totemInUse)scoped+=result.totemPlacementRangePct||0;
      if(skill.tags.includes('近战')){
        scoped+=result.meleeSplashAreaPct||0;
        let strike=result.meleeStrikeRange||0;
        if([s.equipment.weapon,s.equipment.offhand].some(item=>
            item&&baseDefinition(item)?.weaponType==='sword'))
          strike+=result.meleeStrikeRangeSword||0;
        if(s.equipment.offhand
            &&baseDefinition(s.equipment.offhand)?.type==='Shield')
          strike+=result.meleeStrikeRangeShield||0;
        if(result.meleeStrikeRangeNearby){
          result.packNearbyActive=packNearbyActive(s);
          if(result.packNearbyActive)
            strike+=result.meleeStrikeRangeNearby;
        }
        scoped+=strike*.1;
      }
      result.scopedAreaPct=scoped;
      result.areaOfEffectPct+=scoped;
    }
    if(result.esRegenIfCursedRecentlyPct)recentCheck('curseEnemy');
    // Primal Spirit: attack hits gain mana only within 10s of a mana
    // flask use; recentCheck registers the gate so cached stats refresh
    // when the window opens/closes.
    if(result.manaOnHitIfManaFlaskRecent&&recentCheck('manaFlask',10)&&isAttack)
      result.manaPerHit+=result.manaOnHitIfManaFlaskRecent;
  }
  // Cluster misc/keystone folds against live state (see signature above).
  {
    result.clusterMiscSignature=clusterMiscSignature(s,result);
    if(result.attackDamagePer16Strength)
      result.attackPct+=Math.floor(result.strength/16)*result.attackDamagePer16Strength;
    if(result.spellDamagePer16Intelligence)
      result.spellDamagePct+=Math.floor(result.intelligence/16)*result.spellDamagePer16Intelligence;
    if(result.fireDamagePer20Strength)
      result.firePct=(result.firePct||0)+Math.floor(result.strength/20)*result.fireDamagePer20Strength;
    if(result.projectileDamagePer16Dexterity)
      result.projectilePct+=Math.floor(result.dexterity/16)*result.projectileDamagePer16Dexterity;
    if(result.damagePer5LowestAttribute)
      result.damagePct+=Math.floor(Math.min(result.strength,result.dexterity,result.intelligence)/5)
        *result.damagePer5LowestAttribute;
    if(result.chaosDotMultiplierPerChaosRes){
      const chaosRes=result.chaosResistance+result.resistance*.5+result.intelligence*.001;
      result.chaosDotMultiplier=(result.chaosDotMultiplier||0)
        +Math.floor(Math.max(0,chaosRes)*100/4)*result.chaosDotMultiplierPerChaosRes;
    }
    if(result.manaPctToShockEffect)
      result.shockEffectPct+=result.manaPct*result.manaPctToShockEffect;
    if(result.guardArmourFlat&&guardBuffActive(s))
      result.armor+=result.guardArmourFlat/(1+result.armorPct);
    if(result.damagePerAuraHeraldPct&&result.auraHeraldCount)
      result.damagePct+=result.damagePerAuraHeraldPct*result.auraHeraldCount;
    if(result.nightbladeElusiveEffectPct
      &&linkedSupportIds.includes('pob-support-nightblade'))
      result.elusiveEffectPct=(result.elusiveEffectPct||0)+result.nightbladeElusiveEffectPct;
    if(result.nightbladeElusiveCritMulti
      &&linkedSupportIds.includes('pob-support-nightblade'))
      result.critMulti+=result.nightbladeElusiveCritMulti*elusiveEffect(s);
    if(result.bowDistanceCritPct&&isAttack&&s.equipment.weapon?.weaponType==='bow')
      result.critChancePct+=result.bowDistanceCritPct
        *clamp(((s.enemy?.distance??5)-5)/35,0,1);
    if(result.spellDamageToWandAttacks&&isAttack
      &&s.equipment.weapon?.weaponType==='wand')
      result.attackPct+=result.spellDamagePct;
    if(result.physicalDamageLifeCostSkillPct
      &&(result.skillLifeCost>0||result.bloodMagic))
      result.physicalPct=(result.physicalPct||0)+result.physicalDamageLifeCostSkillPct;
    if(result.fortify20DotTakenReducedPct&&(s.fortifyStacks||0)>=20)
      result.damageTakenFromDotPct-=result.fortify20DotTakenReducedPct;
    if(result.projectileSpeedToBowDamage&&isAttack
      &&s.equipment.weapon?.weaponType==='bow')
      result.attackPct+=result.projectileSpeedPct;
    if(shieldDefences){
      if(result.attackPctPerShieldDefence)
        result.attackPct+=Math.floor((shieldDefences.armor+shieldDefences.evasionRating)/75)
          *result.attackPctPerShieldDefence;
      if(result.critMultiPerShieldEs)
        result.critMulti+=Math.floor(shieldDefences.energyShield/10)*result.critMultiPerShieldEs;
    }
    if(result.coldPctPer25Dexterity)result.coldPct+=Math.floor(result.dexterity/25)*result.coldPctPer25Dexterity;
    if(result.coldPctPer25Intelligence)result.coldPct+=Math.floor(result.intelligence/25)*result.coldPctPer25Intelligence;
    if(result.coldPctPer25Strength)result.coldPct+=Math.floor(result.strength/25)*result.coldPctPer25Strength;
    if(result.chaosPctPer100Mana)result.chaosPct+=Math.min(result.chaosPctPer100ManaCap||Infinity,
      Math.floor(result.maxMana/100)*result.chaosPctPer100Mana);
    if(result.armorPer10UnreservedMana)
      result.armor+=Math.floor(Math.max(0,result.manaCap)/10)*result.armorPer10UnreservedMana;
    if(result.attackSpeedIfStrength&&result.strength>=(result.attackSpeedStrengthThreshold||600))
      result.attackSpeed+=result.attackSpeedIfStrength;
    if(result.areaPerStationarySecondPct&&s.enemy)
      result.areaOfEffectPct+=Math.min(result.areaPerStationaryCapPct||Infinity,
        result.areaPerStationarySecondPct*Math.floor(Math.max(0,s.elapsed-(s.enemy.startedAt??s.elapsed))));
    // Unholy Might: 100% of physical damage converted to chaos.
    if(result.unholyMightPermanent||s.unholyMightUntil>s.elapsed){result.physToChaos=(result.physToChaos||0)+1;result.unholyMightActive=1;}
    // Arcane Surge base buff: 10% more spell damage, 10% increased cast
    // speed, 30% increased mana regeneration, scaled by effect.
    // Arcane Adept grants it while channelling past its threshold.
    if(s.arcaneSurgeUntil>s.elapsed
      ||(result.arcaneSurgeAfterChannellingSeconds&&skill.tags.includes('引导')
        &&s.channelSkillId===skill.id
        &&(s.channelSeconds||0)>=result.arcaneSurgeAfterChannellingSeconds)){
      const surge=1+(result.arcaneSurgeEffectPct||0)+
        (s.arcaneSurgeEffectUntil>s.elapsed?s.arcaneSurgeEffectBonus||0:0);
      result.arcaneSurgeActive=1;
      // 秘术增强辅助的卡面值（总增/施速/回蓝）由 supportBonuses
      // 条件通道结算，不与通用涌动重复叠加。
      if(!linkedSupportIds.includes('pob-support-arcane-surge')){
        result.castSpeed+=.1*surge;
        result.manaRegen*=1+.3*surge;
        if(skill.tags.includes('法术')&&!isMinion)
          result.arcaneSurgeSpellMore=.1*surge;
      }
    }
    // Elusive: avoid all damage from hits + movement speed, decaying.
    const elusive=elusiveEffect(s);
    if(elusive>0){
      result.elusiveAvoidChance=Math.floor(15*elusive)/100;
      result.movementSpeed+=Math.floor(30*elusive)/100;
    }
    // Nature's Patience vines (cap 10).
    if(result.doubleDamageChancePerVine&&s.graspingVines)
      result.doubleDamageChance+=result.doubleDamageChancePerVine*s.graspingVines;
    // Veteran's Awareness guard gates.
    if(guardBuffActive(s)){
      result.guardBuffActive=1;
      if(result.guardResistances){
        result.fireResistance+=result.guardResistances;
        result.coldResistance+=result.guardResistances;
        result.lightningResistance+=result.guardResistances;
        result.maxFireResistance+=result.guardResistances;
        result.maxColdResistance+=result.guardResistances;
        result.maxLightningResistance+=result.guardResistances;
      }
      if(result.guardPhysicalReduction)result.physicalReduction+=result.guardPhysicalReduction;
    }
    // More damage taken: Disciple of Kitava (no corpse consumed recently)
    // and Veteran's Awareness (guard buff lost recently). Multiplicative.
    let takenMore=1;
    if(result.damageTakenMoreIfNoCorpseConsumed&&!recently(s,'consumeCorpse',4))
      takenMore*=1+result.damageTakenMoreIfNoCorpseConsumed;
    if(result.damageTakenMoreIfGuardLost&&recently(s,'guardLost',4))
      takenMore*=1+result.damageTakenMoreIfGuardLost;
    if(result.lessDamageTakenPerVine&&s.graspingVines)
      takenMore*=Math.pow(1-result.lessDamageTakenPerVine,s.graspingVines);
    result.clusterDamageTakenMoreFactor=takenMore;
    // Hollow Palm inherent dual-wield bonuses + added physical damage.
    if(result.hollowPalmUnencumbered){
      result.dualWielding=1;
      result.block+=.15;
      const steps=Math.floor(result.dexterity/10);
      result.attackMin+=(result.hollowPalmPhysMinPer10Dex||0)*steps;
      result.attackMax+=(result.hollowPalmPhysMaxPer10Dex||0)*steps;
    }
    if(result.manaRegenPctOfMax)result.manaRegen+=result.maxMana*result.manaRegenPctOfMax;
  }
  applyBlasphemyReservations(s,result);
  if(result.bloodMagic){result.maxMana=0;result.manaCap=0;result.manaRegen=0;}
  // Shavronne's Revelation right ring slot: cannot Regenerate Mana.
  if(result.cannotRegenerateMana)result.manaRegen=0;
  applyVaalBuffStats(s,result);
  applyActiveEffectStats(s,result);
  // Battlemage's Cry: increases to spell damage apply to attack
  // damage at the buff's value (attack contexts only).
  if(isAttack&&result.battlemageSpellApplyPct)
    result.damagePct+=result.spellDamagePct*Math.min(1.5,result.battlemageSpellApplyPct);
  applyRejuvenationTotemStats(s,result);
  if(shieldDefences&&result.shieldDefencesPct){
    for(const key of ['armor','evasionRating','energyShield'])result[key]+=shieldDefences[key]*result.shieldDefencesPct;
  }
  if(shieldDefences)result.energyShield+=shieldDefences.energyShield*result.shieldEnergyShieldPct;
  result.warlordMarkEquipped=equippedCurseGems(s,result)
    .some(gem=>gem.id==='pob-warlords-mark');
  applyRageStats(s,result,skill);
  applyMinionGolemBuffsToStats(s,result);
  applyHolyRelicBuffsToStats(s,result);
  applyMinionOfferingBuffsToStats(s,result);
  result.armor*=1+result.armorPct;
  if(result.armorMorePct)result.armor*=1+result.armorMorePct;
  result.armor*=1+(result.mapMods?.armourFinal||0);
  result.energyShield*=1+(result.solipsism?0:result.intelligence*.002)+result.energyShieldPct;
  const support=supportBonuses(s,result),map=result.mapMods||mapBonuses(s);
  // Supports that make the skill cost life instead of mana
  // (Corrupting Cry, Lifetap): move the computed cost to life.
  if(support.cost?.payLife&&result.manaCost>0){
    result.skillLifeCost=(result.skillLifeCost||0)+result.manaCost;
    result.manaCost=0;result.gemManaCost=0;
  }
  if(support.manaRegenPct)result.manaRegen*=1+support.manaRegenPct;
  if(map.noRegen)result.manaRegen=0;
  // Onslaught Support (3.19) procs read from stats at kill/hit time;
  // its quality speed is global attack + cast speed.
  if(support.onslaughtSupport){
    result.onslaughtSupport=support.onslaughtSupport;
    result.attackSpeed+=support.onslaughtSupport.qualitySpeed||0;
    result.castSpeed+=support.onslaughtSupport.qualitySpeed||0;
  }
  // Support penetration (Fire/Cold/Lightning/Elemental/Trinity) folds
  // into the same channels equipment penetration uses in outgoing().
  if(support.penetration)for(const type of ['fire','cold','lightning','chaos'])
    if(support.penetration[type])result[type+'Penetration']=(result[type+'Penetration']||0)+support.penetration[type];
  if(support.nonDamagingAilmentEffect)
    result.nonDamagingAilmentEffect+=support.nonDamagingAilmentEffect;
  if(support.chill?.durationPct)
    result.chillDurationPct=(result.chillDurationPct||0)+support.chill.durationPct;
  if(support.freezeChance)result.freezeChance+=support.freezeChance;
  if(support.projectileSpeedPct)
    result.projectileSpeedPct=(result.projectileSpeedPct||0)+support.projectileSpeedPct;
  // Flat support channels fold into the stats fields the hit/ailment/
  // defense paths already read (Impale/Maim/Blind/Withering Touch/
  // Overcharge/Bonechill/Block Chance Reduction/Critical Strike
  // Affliction/Swiftbrand/Earthbreaker quality). Without this fold
  // those supports only existed in the bonuses object.
  for(const key of ['impaleChance','impaleEffect','maimChance',
    'maimPhysicalTakenPct','blindChance','blindDurationPct',
    'blindEffectPct','witherChance','witherDurationPct','shockChance',
    'shockDurationPct','chillEffectPct','ailmentDotMultiplierFromCrit',
    'enemyBlockReductionPct','enemySpellBlockReductionPct',
    'enemyBlockOverpoweredReductionPct','brandActivationFrequencyPct'])
    if(support[key])result[key]=(result[key]||0)+support[key];
  if(support.overpoweredDurationMs)
    result.overpoweredDurationMs=Math.max(result.overpoweredDurationMs||0,
      support.overpoweredDurationMs);
  if(support.shockEffectMore)
    result.shockAsThoughMorePct=(1+(result.shockAsThoughMorePct||0))
      *support.shockEffectMore-1;
  if(support.bitterFrost)result.bitterFrost=1;
  if(support.brandActivationMore)
    result.brandActivationMore=(result.brandActivationMore||1)*support.brandActivationMore;
  if(support.brandAttachedDurationMore)
    result.brandAttachedDurationMore=(result.brandAttachedDurationMore||1)
      *support.brandAttachedDurationMore;
  if(support.brandDetachedDurationMore)
    result.brandDetachedDurationMore=(result.brandDetachedDurationMore||1)
      *support.brandDetachedDurationMore;
  // Totem increased damage from support quality (Earthbreaker/Focused
  // Ballista) joins the increased pool for the totem-cast skill.
  if(support.totemDamageIncreasedPct)
    result.damagePct+=support.totemDamageIncreasedPct;
  // Earthbreaker owner area: only while its totem is active, and only
  // for the owner's melee skills.
  if(skill.tags.includes('近战'))
    result.areaOfEffectPct+=earthbreakerOwnerMeleeAreaPct(s);
  // Cruelty buff (player only): while active, the supported skill's
  // damage over time deals more damage by the granted magnitude.
  if(support.crueltyOnHit&&(s.crueltyUntil||0)>s.elapsed)
    result.crueltyMore=1+(s.crueltyMorePct||0);
  // Lifetap: the supported skill's cost is paid in life instead of mana.
  if(support.cost?.payLife)result.lifetapCost=1;
  // Event channels the kill/hit paths settle (Innervate buff on
  // shocked kill, Ice Bite frenzy on frozen kill, Behead stolen mod,
  // Ancestral Call spirit strikes as extra pack targets at the same
  // .25-per-target rate as strikeAdditionalTargets, Shockwave area).
  if(support.innervate?.onShockedKill){
    result.innervateOnShockedKill=1;
    result.innervateDurationMs=support.innervate.durationMs||8000;
  }
  if(support.charges?.onFrozenKillFrenzy)
    result.iceBiteFrenzyChance=support.charges.onFrozenKillFrenzy;
  if(support.beheadStolenDurationMs||support.behead?.stolenDurationMs){
    result.beheadStolenDurationMs=support.beheadStolenDurationMs
      ||support.behead.stolenDurationMs;
    result.beheadRefreshChance=support.beheadRefreshChance
      ||support.behead.refreshChance||0;
  }
  if(support.spiritStrikes&&skill.tags.includes('近战'))
    result.packExtraMultiplier=(result.packExtraMultiplier||0)
      +support.spiritStrikes*LOOT_TUNING.spreadShare; // extra-target range only finds targets, never scales damage
  if(support.trigger?.shockwave&&skill.tags.includes('近战'))
    result.packExtraMultiplier=(result.packExtraMultiplier||0)+LOOT_TUNING.spreadShare;
  // Item Quantity/Rarity supports are not sealed (2026-12-31
  // decision): their killed-monster drop bonuses join the same
  // player IIQ/IIR pools equipment uses, online and offline.
  if(support.drops?.quantity)
    result.itemQuantity=(result.itemQuantity||0)+support.drops.quantity;
  if(support.drops?.rarity)
    result.itemRarity=(result.itemRarity||0)+support.drops.rarity;
  // Proliferation radius has no coordinates in the pack model: the
  // ailment already rides the shared pack ailment set, so radius
  // grants the same .25 pack-coverage share other spread sources
  // use (ignite/freeze spread), never a new damage coefficient.
  if(support.elementalAilmentDurationPct)
    result.elementalAilmentDurationPct+=support.elementalAilmentDurationPct;
  {
    const aoeScale=Math.sqrt(Math.max(0,1+(result.areaOfEffectPct||0)));
    const elementalShare=support.proliferation?.elementalRadius
      ?LOOT_TUNING.spreadShare*support.proliferation.elementalRadius/15*aoeScale:0;
    const igniteShare=support.proliferation?.igniteRadius
      ?LOOT_TUNING.spreadShare*support.proliferation.igniteRadius/20*aoeScale:0;
    if(support.proliferation?.elementalRadius)
      result.elementalProliferationRadius=support.proliferation.elementalRadius;
    if(support.proliferation?.igniteRadius)
      result.igniteProliferationRadius=support.proliferation.igniteRadius;
    // Same ailment spread sources overlap: take the larger coverage,
    // never stack elemental+ignite proliferation into double share.
    result.packExtraMultiplier=(result.packExtraMultiplier||0)
      +Math.min(LOOT_TUNING.proliferationShareCap,Math.max(elementalShare,igniteShare));
  }
  // Infused Channelling: bonuses fold the 10% Infusion more into
  // support.damage unconditionally; gate it on the real threshold
  // state (continuous channelling or the 6s Infusion window).
  result.infusionDamageFactor=1;
  if(support.infused?.thresholdMs){
    const threshold=support.infused.thresholdMs/1000;
    const active=(s.channelSeconds||0)>=threshold
      ||(s.infusionUntil||0)>s.elapsed;
    result.infusionActive=active?1:0;
    result.infusionThresholdSeconds=threshold;
    if(active){
      result.infusionDamageFactor=(1+.1*(1+(result.infusionEffectPct||0)))/1.1;
      s.infusionUntil=s.elapsed+(support.infused.durationMs||6000)/1000;
      if(result.movementSpeedWithInfusionPct)
        result.movementSpeed=(result.movementSpeed||0)
          +result.movementSpeedWithInfusionPct;
    }else result.infusionDamageFactor=1/(1+.1*(1+(result.infusionEffectPct||0)));
    if((s.channelSeconds||0)>0&&support.hitTakenMore)
      result.infusionHitTakenMore=support.hitTakenMore;
  }
  if(support.knockback?.chance){
    result.knockbackChance=(result.knockbackChance||0)
      +support.knockback.chance;
    result.knockbackDistancePct=(result.knockbackDistancePct||0)
      +(support.knockback.distancePct||0);
  }
  // Fist of War: while the exert-like interval is ready the slam's
  // area pool carries the big-hit area; the hit path consumes it.
  if(support.fist){
    const fistShare=1/Math.max(1,Math.ceil(
      (support.fist.intervalMs||1800)/1000/Math.max(.01,result.interval||1)));
    result.fistPanelShare=fistShare;
    result.areaOfEffectPct+=(support.fist.areaPct||0)*fistShare;
  }
  // Archmage (3.19): mana cost equals 5% of unreserved mana (quality
  // less-cost applies), and the skill gains added lightning equal to
  // 75% of that cost. The bonuses object's flat added-lightning rows
  // for Archmage are interpolation placeholders, not a flat grant:
  // subtract exactly those source fields before adding the real one,
  // so other added-lightning supports keep their contribution.
  if(support.cost?.unreservedManaPct){
    const unreserved=Math.max(0,result.manaCap||0);
    const cost=Math.ceil(unreserved*support.cost.unreservedManaPct
      *(support.cost.manaMore||1));
    result.manaCost=cost;result.gemManaCost=cost;
    result.archmageCost=cost;
    const pct=support.archmage?.addedLightningPctOfCost||0;
    if(pct&&support.addedLightning){
      let subMin=0,subMax=0;
      for(const effect of support.sourceEffects||[]){
        if(effect.effectId!=='SupportArchmage')continue;
        for(const field of effect.fields||[]){
          if(field.stat==='global_minimum_added_lightning_damage')subMin+=field.value||0;
          if(field.stat==='global_maximum_added_lightning_damage')subMax+=field.value||0;
        }
      }
      const added=cost*pct;
      support.addedLightning={
        min:Math.max(0,(support.addedLightning.min||0)-subMin)+added,
        max:Math.max(0,(support.addedLightning.max||0)-subMax)+added};
      result.archmageAddedLightning=added;
    }
  }
  // Cluster folds that read linked-support fields (repeat count, extra
  // chains) run here, after supportBonuses resolves them.
  if(result.finalRepeatAreaPct&&(support.repeat||1)>1)
    result.areaOfEffectPct+=result.finalRepeatAreaPct/(support.repeat||1);
  if(result.nonProjectileLightningChainBonus&&skill.tags.includes('闪电')
    &&!skill.tags.includes('投射物')
    &&((support.additionalChains||0)>0||skill.tags.includes('连锁')))
    result.packExtraMultiplier=(result.packExtraMultiplier||0)+.2;
  // Trap/mine/banner contract keys (legendary batch produces these):
  // default + fold legacy alias channels, resolve deployment modes and
  // the placed-banner aura into the shared stat pools.
  mergeTrapMineBannerStats(result);
  // Charged Traps/Mines support charge chances fold into the contract
  // keys so the charge system enables for trap/mine builds and the
  // event hooks read one channel.
  if(support.charges){
    result.powerChargeOnTrapTriggerChance+=support.charges.onTrapPower||0;
    result.frenzyChargeOnTrapTriggerChance+=support.charges.onTrapFrenzy||0;
    result.powerChargeOnMineDetonateChance+=support.charges.onMinePower||0;
    result.frenzyChargeOnMineDetonateChance+=support.charges.onMineFrenzy||0;
  }
  Object.defineProperty(result,'mechanicAccess',{value:mechanicAccess(s,result),configurable:true});
  result.trapMode=Boolean(support.trapMode);
  result.mineMode=Boolean(support.mineMode);
  result.trapSupport=support.trap||null;
  result.mineSupport=support.mine||null;
  // Herald of Purity player buff: more physical damage by gem level
  // (main or reserved); sentinels use their own minion more instead.
  for(const instance of Object.values(s.gemInstances??{})){
    if(instance.definitionId!=='herald-of-purity')continue;
    const status=result.persistentSkillStatus?.[instance.id];
    if(skill.id!=='herald-of-purity'&&status&&!status.active)continue;
    const row=GEM_LEVEL_DATA['herald-of-purity']?.levelRows?.[instance.level-1]?.statValues;
    result.heraldPurityPhysicalMore=
      (row?.['herald_of_purity_physical_damage_+%_final']||0)/100
      *(1+(result.heraldEffectPct||0));
  }

  // Support-converted mines reserve mana per armed mine (equal to the
  // skill's mana cost, reservation efficiency applies), released on
  // detonation -- same rule native mines get through applyAuras.
  if(support.mine?.enabled&&!mine){
    const armed=s.deployments.instances.reduce((total,instance)=>
      instance.kind==='mine'&&instance.detonation==='armed'
        &&instance.sourceId===context?.instance?.id?total+instance.count:total,0);
    const efficiency=1+(result.manaReservationEfficiency||0)
      +(result.mineReservationEfficiency||0);
    const costPerMine=Math.ceil(result.manaCost/efficiency-1e-9);
    result.convertedMineReservation={costPerMine,armed};
    if(armed>0){
      if(result.bloodMagic)result.lifeReservedPct=(result.lifeReservedPct||0)
        +costPerMine*armed/Math.max(1,result.maxHp);
      else result.manaCap=Math.max(0,result.manaCap-costPerMine*armed);
    }
  }
  result.assemblySupport=support.assembly||null;
  result.trapLimitTotal=trapLimitOf(result,support);
  result.mineLimitTotal=mineLimitOf(result,support);
  result.minePerThrow=1+Math.trunc(result.additionalMines||0)
    +Math.trunc(support.mine?.additional||0);
  result.mineThresholdOptions=mineThresholdOptions(result.mineLimitTotal,result.minePerThrow);
  result.mineDetonateThreshold=clampMineThreshold(
    s.mineDetonateThreshold??5,result.mineLimitTotal,result.minePerThrow);
  result.maxValour=maxValourOf(result);
  // Blast Waves / Successive Detonations: fold the mines detonated
  // Recently (4s) into area, area damage and crit pools. Stamped for
  // needsRefresh only when a consuming stat is present.
  if(result.mineAreaIfDetonatedPct||result.mineAreaDamageIfDetonatedPct
      ||result.critChancePerMineDetonatedPct
      ||result.critMultiPerMineDetonatedPct){
    const detonated=recentMineDetonationCount(s);
    result.recentMineDetonations=detonated;
    if(detonated>0){
      if(result.mineMode){
        result.areaOfEffectPct+=result.mineAreaIfDetonatedPct;
        result.areaPct+=result.mineAreaDamageIfDetonatedPct;
      }
      result.critChancePct+=Math.min(
        result.critChancePerMineDetonatedCapPct||Infinity,
        result.critChancePerMineDetonatedPct*detonated);
      result.critMulti+=Math.min(
        result.critMultiPerMineDetonatedCapPct||Infinity,
        result.critMultiPerMineDetonatedPct*detonated);
    }
  }
  result.bannerSignature=bannerSignature(s);
  // Bannerman: the banner buff lingers a few seconds after the placed
  // banner expires (leaving its area in the pack abstraction).
  result.placedBanner=placedBannersEffect(s,result);
  result.placedBanners=result.placedBanner?.banners||[];
  result.bannerLimit=bannerLimitOf(result);
  if((s.dreadFortifyUntil||0)>s.elapsed)
    result.fortifyMaxBonus=(result.fortifyMaxBonus||0)
      +(s.dreadFortifyBonus||0);
  if(result.placedBanner){
    const aura=result.placedBanner;
    result.accuracyPct+=aura.accuracyPct;
    result.lifeOnBlock+=aura.lifeOnBlock;
    result.suppression+=aura.suppressionPct;
    result.movementSpeed+=aura.movementSpeedPct;
    // Rallying Icon elemental resistances (capped with the rest).
    result.fireResistance+=aura.elementalResistancePct||0;
    result.coldResistance=(result.coldResistance||0)
      +(aura.elementalResistancePct||0);
    result.lightningResistance=(result.lightningResistance||0)
      +(aura.elementalResistancePct||0);
    result.suppressedDamageTakenFlat=(result.suppressedDamageTakenFlat||0)
      +aura.suppressedDamageTakenFlat;
    result.areaOfEffectPct+=aura.areaOfEffectPct;
    result.attackPct+=aura.attackPct||0;
    // War Banner: more melee physical damage (final). Folded as a
    // more-multiplier on the physical share via meleePhysicalMorePct,
    // consumed where typed damage is assembled.
    result.meleePhysicalMorePct=(result.meleePhysicalMorePct||0)
      +aura.meleePhysicalMorePct/100;
    // 3.19 banner auras: War physical taken, Dread impale, Defiance
    // armour/evasion and enemy crit less.
    result.bannerPhysicalTakenPct=(result.bannerPhysicalTakenPct||0)
      +(aura.physicalTakenPct||0);
    result.impaleChance=(result.impaleChance||0)+(aura.impaleChancePct||0);
    result.impaleEffect=(result.impaleEffect||0)+(aura.impaleEffectPct||0);
    result.armorPct+=aura.armourEvasionPct||0;
    result.evasionRatingPct+=aura.armourEvasionPct||0;
    result.bannerEnemyCritLessPct=(result.bannerEnemyCritLessPct||0)
      +(aura.enemyCritLessPct||0);
    result.bannerEnemyAccuracyLessPct=(result.bannerEnemyAccuracyLessPct||0)
      +(aura.enemyAccuracyLessPct||0);
  }
  result.additionalProjectiles += support.additionalProjectiles || 0;
  result.additionalProjectiles += result.socketedExtraProjectiles || 0;
  result.areaOfEffectPct += support.areaOfEffectPct || 0;
  result.areaOfEffectPct += result.sourceAreaOfEffectPct || 0;
  result.projectileSpeedPct += result.sourceProjectileSpeedPct || 0;
  // Slavedriver's Hand: trap-used skills gain area.
  if (result.trapMode) result.areaOfEffectPct += result.trapAreaOfEffectPct || 0;
  // Deerstalker: movement speed window after throwing a trap.
  if (s.trapThrowMoveSpeedUntil > s.elapsed)
    result.movementSpeed += result.movementSpeedOnTrapThrowPct || 0;
  const meleeArea = skill.tags.includes('近战') && skill.tags.includes('范围');
  if (meleeArea) {
    const size = result.stance === 'sand' ? result.sandMeleeAreaSize : result.bloodMeleeAreaSize;
    if (size) result.areaOfEffectPct = (1 + result.areaOfEffectPct) * (1 + size) - 1;
  }
  result.areaOfEffectPct=(1+result.areaOfEffectPct)*(1+map.aoeFinal)-1;
  result.minionSpec=minionConfigFor(s,result);
  result.minionArmySpec=minionArmyConfigFor(s,result);
  result.minionSkillActive=layout.mainActive;
  result.minionSupport=support.minionSupport;
  result.minionActionSupport=support;
  result.enemyCritChance=(map.enemyCritChance??MONSTER_BASE_CRIT_CHANCE)*(1-Math.min(.9,result.bannerEnemyCritLessPct||0));
  result.enemyCritExtra=map.enemyCritExtra??MONSTER_BASE_CRIT_EXTRA;
  result.enemyAilmentChance=map.ailmentChance||0;
  result.enemyExtraAs=map.enemyExtraAs||null;
  { // 古灵祭坛已选效果消费（本图内）。
    const fx=altarFx(s),boss=!!s.enemy?.isBoss;
    if(Object.keys(fx).length){
      const extra={...(result.enemyExtraAs||{})};
      const addExtra=(type,pct)=>{if(pct)extra[type]=(extra[type]||0)+pct/100;};
      if(boss){addExtra('fire',fx.bossExtraFirePct);addExtra('cold',fx.bossExtraColdPct);
        result.enemyFireResistance=(result.enemyFireResistance||0)+(fx.bossFireChaosResistPct||0)/100;
        result.enemyChaosResistance=(result.enemyChaosResistance||0)+(fx.bossFireChaosResistPct||0)/100;
        result.enemyColdResistance=(result.enemyColdResistance||0)+(fx.bossColdLightningResistPct||0)/100;
        result.enemyLightningResistance=(result.enemyLightningResistance||0)+(fx.bossColdLightningResistPct||0)/100;
      }else{addExtra('fire',fx.minionExtraFirePct);addExtra('cold',fx.minionExtraColdPct);
        result.enemyAilmentChance+=((fx.minionIgniteChancePct||0)
          +(fx.minionChillShockChancePct||0))/100;}
      result.enemyExtraAs=extra;
      result.altarEffects=fx;
    }
  }
  result.mapMonsterResist=map.monsterResist||0;
  result.mapMonsterChaosResist=map.monsterChaosResist||0;
  result.mapMonsterPhysicalReduction=map.monsterPhysicalReduction||0;
  result.supportRepeats=support.repeat;
  result.fullLife=Math.round(result.maxHp*(1+result.hpPct)*support.hp*(result.bloodMagic?1.1:1));
  result.lifeBeforeChaosInoculation=result.fullLife;
  // Ghostwrithe / Presence of Chayula: part of maximum life is converted
  // to energy shield (life pool shrinks, ES gains the converted amount
  // with the usual ES multipliers below).
  result.convertedLifeToES=result.lifeConvertedToES
    ?Math.floor(result.fullLife*Math.min(1,result.lifeConvertedToES)):0;
  if(result.convertedLifeToES)result.fullLife-=result.convertedLifeToES;
  result.maxHp=Math.max(1,Math.floor(result.fullLife*(1-result.lifeReservedPct)+1e-8));
  const onslaught=pobOnslaughtSources(s);
  result.onslaughtActive=Boolean(onslaught.permanent||result.onslaughtFlask>0||s.onslaughtUntil>s.elapsed||hasConditionalOnslaught(s,'lowLife')&&s.playerHp<=result.fullLife*.5||hasConditionalOnslaught(s,'lowMana')&&s.mana<=result.manaCap*.5||hasConditionalOnslaught(s,'notLowMana')&&s.mana>result.manaCap*.5||hasConditionalOnslaught(s,'maxEndurance')&&s.charges?.enabled&&s.charges.stacks.endurance.length===s.charges.cap.endurance||hasConditionalOnslaught(s,'fortify')&&s.fortifyTimer>0||result.onslaughtIfTotemSummoned&&recently(s,'totemSummon',4));
  if(result.onslaughtActive){
    const speed=.2*(1+(result.onslaughtEffectPct||0));
    result.attackSpeed+=speed;result.castSpeed+=speed;result.movementSpeed+=speed;
    // Armour has already received its increased modifier. Add this source to
    // that same sum before applying the final unique defence multipliers.
    const armour=result.onslaughtArmourPct||0;
    result.armor*=1+armour/(1+result.armorPct);
    result.armorPct+=armour;
  }
  result.energyShield+=result.fullLife*result.lifeAsExtraES*(1+(result.solipsism?0:result.intelligence*.002)+result.energyShieldPct);
  if(result.convertedLifeToES)result.energyShield+=result.convertedLifeToES*(1+(result.solipsism?0:result.intelligence*.002)+result.energyShieldPct);
  if(result.manaAsExtraES)result.energyShield+=result.maxMana*result.manaAsExtraES
    *(1+(result.solipsism?0:result.intelligence*.002)+result.energyShieldPct);
  result.barrierMax=Math.floor(result.energyShield);
  if(result.lifeAsExtraArmour)result.armor+=result.fullLife*result.lifeAsExtraArmour*(1+result.armorPct);
  survivalStats(result);if(result.manaBeforeLifeBonus)result.manaBeforeLife=Math.min(1,(result.manaBeforeLife||0)+result.manaBeforeLifeBonus);
  // These conditions need final resource limits, including reservation and
  // survival effects, before their offensive and recovery bonuses can apply.
  for(const node of resourcePassives)mergeStats(result,passiveStats(node,s,skill,result));
  for(const check of result.passiveCombatChecks??[])check.active=passiveCombatCondition(check.condition,s,result);
  result.onLowLife=!result.chaosImmune&&(s.playerHp<=result.fullLife*.5||!!result.countAsLowLife);
  applyUniqueLifeConditions(result,s);
  // Final-phase lines can add mines per throw (Curtain Call attribute
  // thresholds): refresh the derived throw count / threshold options.
  result.minePerThrow=1+Math.trunc(result.additionalMines||0)
    +Math.trunc(support.mine?.additional||0);
  result.mineThresholdOptions=mineThresholdOptions(result.mineLimitTotal,result.minePerThrow);
  result.mineDetonateThreshold=clampMineThreshold(
    s.mineDetonateThreshold??5,result.mineLimitTotal,result.minePerThrow);
  result.accuracy=(result.accuracy
    +result.dexterity*(result.dexterityAccuracyPerDex||2)
    +(result.wandIntelligenceToAccuracy&&s.equipment.weapon?.weaponType==='wand'
      ?result.intelligence:0))*(1+result.accuracyPct);
  if(result.offHandAccuracyEqualsMainSword&&result.dualWielding
    &&s.equipment.weapon?.weaponType==='sword'&&result.weaponHands?.length===2)
    result.accuracy+=Math.max(0,(result.weaponHands[0].accuracy||0)
      -(result.weaponHands[1].accuracy||0))/2;
  const nativeParts=nativeBase?.hitParts??{};
  const virtualCorpsePerMille=skill.effects.virtualCorpseFirePerMilleStat
    ? nativeBase?.resolvedStats?.[skill.effects.virtualCorpseFirePerMilleStat] : undefined;
  const virtualCorpseFire=Number.isFinite(virtualCorpsePerMille)
    ? monsterStats(currentArea(s),false,s.activeMap?0:s.riftTier).maxHp*virtualCorpsePerMille/1000 : 0;
  // Local weapon elemental damage is weapon base (x weaponMultiplier via
  // skillMultiplier), not added damage: undo the addedScale it rode in on.
  const localElemental=type=>{
    if(!weaponSkill)return 0;
    const hand=result.weaponHands?.[0]; if(!hand)return 0;
    const key='attack'+type[0].toUpperCase()+type.slice(1);
    return ((hand[key+'Min']||0)+(hand[key+'Max']||0))/2*(1-addedScale);
  };
  const chaosBase=addedElement('chaos','attackChaos')+localElemental('chaos')+(nativeParts.chaos||0),spellPhysicalBase=isAttack||isMinion?0:((result.spellMin||0)+(result.spellMax||0))/2*addedEffectiveness;
  const fireBase=addedElement('fire','attackFire')+localElemental('fire')+(nativeParts.fire||0)+virtualCorpseFire;
  const coldBase=addedElement('cold','attackCold')+localElemental('cold')+(nativeParts.cold||0);
  if(result.magebane)result.suppression+=Math.floor(result.dexterity/15)*.01;
  if(result.onslaughtActive){
    result.evasionRatingPct+=(result.onslaughtEvasionPct||0);
    result.chillAvoidance+=onslaught.chillAvoidance;
  }
  result.evasionRating*=1+(result.magebane||result.ironReflexes?0:result.dexterity*.002)+result.evasionRatingPct;
  if(result.evasionMorePct)result.evasionRating*=1+result.evasionMorePct;
  applyUniqueDefences(result,s);
  if(result.ironReflexes){
    // Converted evasion gains both increased evasion (already in the rating)
    // and increased armour, as in PoB CalcDefence.
    result.armor+=result.evasionRating*(1+result.armorPct);
    result.evasionRating=0;
  }
  if(result.evasionAsArmourPct&&result.evasionRating>0)
    result.armor+=result.evasionRating*result.evasionAsArmourPct;
  // Energy shield recovery caps: Divine Shield (armour), Ghost Dance
  // (evasion rating), The Agnostic (no energy shield at all).
  if(result.divineShield)result.barrierMax=Math.min(result.barrierMax,Math.floor(result.armor));
  if(result.ghostDance)result.barrierMax=Math.min(result.barrierMax,Math.floor(result.evasionRating));
  if(result.theAgnostic)result.barrierMax=0;
  // Incandescent Heart: Light Radius is based on Energy Shield instead
  // of Life. Light radius scales with the pool fraction (full pool =
  // full radius, empty = half), so the ES fraction replaces the life
  // fraction: +-50% light radius across the swing.
  if(result.lightRadiusFromEs){
    const esFrac=result.barrierMax>0?clamp((s.barrier||0)/result.barrierMax,0,1):0;
    const lifeFrac=result.fullLife>0?clamp(s.playerHp/result.fullLife,0,1):1;
    result.lightRadiusPct=(result.lightRadiusPct||0)+(esFrac-lifeFrac)*.5;
    result.lightRadiusEsBucket=Math.round(esFrac*10)-Math.round(lifeFrac*10);
  }
  if(result.esRegenIfCursedRecentlyPct&&recently(s,'curseEnemy',4))
    result.energyShieldRegenPerSecond=(result.energyShieldRegenPerSecond||0)
      +result.barrierMax*result.esRegenIfCursedRecentlyPct;
  if(result.esRegenPct)
    result.energyShieldRegenPerSecond=(result.energyShieldRegenPerSecond||0)
      +result.barrierMax*result.esRegenPct;
  if(result.esRegenFlat)
    result.energyShieldRegenPerSecond=(result.energyShieldRegenPerSecond||0)
      +result.esRegenFlat;
  // Glancing Blows doubles block chance and blocked hits deal 65% damage;
  // Versatile Combatant lowers both block caps and converts overcapped
  // attack block into spell block at 2:1.
  const maxBlockCap=Math.min(.9,.75+result.maxBlock-(result.versatileCombatant?.25:0));
  const maxSpellBlockCap=Math.min(.9,.75+result.maxSpellBlock-(result.versatileCombatant?.25:0));
  // Dawnbreaker: -1% chance to block attack damage per 200 fire damage
  // taken from hits recently (4s window, mitigated fire portion).
  if(result.dawnbreakerBlockLossPct&&result.dawnbreakerFirePerBlockPoint){
    const recentFire=(s.recentFireHitDamage||[])
      .filter(entry=>s.elapsed-entry.at<4)
      .reduce((sum,entry)=>sum+entry.amount,0);
    result.block-=Math.floor(recentFire/result.dawnbreakerFirePerBlockPoint)
      *result.dawnbreakerBlockLossPct;
  }
  if(result.placedBanner?.blockPct)result.block+=result.placedBanner.blockPct;
  result.block*=1-(result.mapMods?.blockReduced||0);
  result.spellBlock*=1-(result.mapMods?.blockReduced||0);
  const attackBlockRaw=result.block*(result.glancingBlows?2:1);
  const overcappedBlock=Math.max(0,attackBlockRaw-maxBlockCap);
  result.block=clamp(attackBlockRaw,0,maxBlockCap);
  result.spellBlock=clamp(result.spellBlock*(result.glancingBlows?2:1)+(result.versatileCombatant?overcappedBlock*2:0),0,maxSpellBlockCap);
  if(result.glancingBlows)result.blockEffect=Math.max(result.blockEffect||0,.65);
  if(result.manaRegenPerSpellBlockPct)
    result.manaRegen*=1+result.manaRegenPerSpellBlockPct*result.spellBlock*100;
  // Convert the capped block ratio to percentage points for the PoB coefficient.
  if(!isMinion)result.damagePct+=result.block*100*result.damagePctPerBlockChance;
  if(result.spellDamagePer5SpellBlock)
    result.spellDamagePct+=Math.floor(result.spellBlock*100/5)*result.spellDamagePer5SpellBlock;
  if(result.attackDamagePer5AttackBlock)
    result.attackPct+=Math.floor(result.block*100/5)*result.attackDamagePer5AttackBlock;
  // Hallowing Flame cluster sources merge after ascSystemStats: top the
  // extra-fire fraction up to the full magnitude, including Fiery Aegis
  // magnitude per attack block chance (capped block, percentage points).
  if(result.hallowingFlame||result.warcryHallowingFlame){
    const magnitude=(result.hallowMagnitudePct||0)
      +result.block*100*(result.hallowMagnitudePerBlockPct||0);
    result.extraPhysFire+=hallowingFlameExtra(s,magnitude)
      -(result.hallowExtraPhysFireApplied||0);
  }
  result.accuracy*=Math.max(0,1-result.accuracyLessPct);
  result.arrowDancingProjectile=(s.enemy?.distance??30)>10;
  result.playerBlindEffect=(s.playerBlindUntil||0)>s.elapsed&&!result.blindImmune
    ?Math.min(1,Math.max(.2,s.playerBlindEffect||0)):0;
  result.evasionRating*=1-result.playerBlindEffect;
  const evasionRatingForChance=result.evasionRating*(result.arrowDancing?(result.arrowDancingProjectile?2:.75):1);
  result.enemyAccuracyReduced=curseEnemyAccuracyReduced(s,s.enemy);
  result.curseAilmentFaster=curseAilmentFaster(s,s.enemy);
  result.evasion+=1-hitChanceVsEvasion(
    monsterBaseAccuracy(currentArea(s).level)*(1+monsterModEffects(s.enemy).accuracyPct)*(result.sandBlind?.8:1)*(1-result.enemyAccuracyReduced),
    evasionRatingForChance);
  result.windDancerRecent=s.elapsed-(s.lastAttackHitAt??-10)<4;
  if(result.windDancer&&result.windDancerRecent)result.evasion*=1.1;
  if(isAttack&&!isMinion){
    // PoB's PerStat tag grants one full step for each completed 200 Accuracy.
    const accuracySteps=Math.floor(result.accuracy/200);
    result.attackLightningMin=(result.attackLightningMin||0)+accuracySteps*result.attackLightningPer200AccuracyMin;
    result.attackLightningMax=(result.attackLightningMax||0)+accuracySteps*result.attackLightningPer200AccuracyMax;
  }
  const lightningBase=addedElement('lightning','attackLightning')+localElemental('lightning')+(nativeParts.lightning||0);
  if(isAttack){
    result.damage+=(result.attackDamage+(result.attackMin+result.attackMax)/2)*addedScale;
    if(s.equipment.weapon?.weaponType==='bow')result.damage+=(result.bowAttackMin+result.bowAttackMax)/2*addedScale;
  }
  const baseDamagePct=result.damagePct;
  result.baseDamagePct = baseDamagePct;
  if(isAttack)result.damagePct+=result.attackPct;
  if(skill.tags.includes('近战'))result.damagePct+=result.meleePct;
  if(skill.tags.includes('投射物'))result.damagePct+=result.projectilePct;
  // Close Combat / point blank style: projectile hit damage vs nearby
  // enemies (pack distance model, same threshold as unique-states).
  if(skill.tags.includes('投射物')&&result.projectileCloseDamagePct&&(s.enemy?.distance??30)<=20)
    result.damagePct+=result.projectileCloseDamagePct;
  if(skill.tags.includes('范围'))result.damagePct+=result.areaPct;
  if(result.trapMode)result.damagePct+=result.trapDamagePct||0;
  if(skill.tags.includes('烙印'))result.damagePct+=result.brandPct||0;
  if(result.mineMode)result.damagePct+=result.mineDamagePct||0;
  // Machina Mitts: mine damage leeched as life (real leech pipeline;
  // this skill context's hits are the mine detonations).
  if(result.mineMode)result.lifeLeech+=result.mineDamageLifeLeechPct||0;
  if(skill.tags.includes('反击'))result.damagePct+=result.retaliationDamagePct||0;
  if(isMinion)result.damagePct+=result.minionPct;
  const isSpell=skill.tags.includes('法术'),isMelee=skill.tags.includes('近战');
  const spellDamageApplies=isSpell&&!isMinion;
  if(result.ironWill)result.spellDamagePct+=result.strength*.002;
  // Strength: 1% increased melee physical damage per 5 strength. It is
  // physical-only, so it rides strengthPhysicalPct into scaleHitPackets
  // (path must visit physical) instead of the global damagePct pool.
  if(isAttack&&!isMinion&&(isMelee||(result.ironGrip||support.projectiles?.ironGrip)&&skill.tags.includes('投射物')))
    result.strengthPhysicalPct=(result.strengthPhysicalPct||0)+result.strength*.002;
  if(spellDamageApplies)result.damagePct+=result.spellDamagePct;
  // Inner Conviction (Voll's Protector): 3% more Spell Damage per Power
  // Charge; frenzy cap is zeroed in charges settings.
  if(spellDamageApplies&&result.innerConviction)
    mergeStatValue(result,'moreDamagePct',.03*(s.charges?.stacks.power.length||0));
  const generalDamagePct=result.damagePct;
  if(skill.tags.some(t=>['火焰','冰霜','闪电'].includes(t)))result.damagePct+=result.elementalDamagePct;
  // Per-skill extras live on the skill itself (visible in its description).
  // mergeStats already adds every numeric bonus once.
  mergeStats(result,skill.bonuses||{});
  // Increased Critical Strikes is "increased" crit chance, not flat points.
  result.critChancePct+=support.crit + result.mineCritChancePct;result.critMulti+=support.multi;
  const physicalBase=Math.max(0,result.damage-(nativeBase?.hit??0)+(nativeParts.physical||0));
  const conditionalChilledHitIncrease=!isMinion&&targetConditions.chilled?result.hitDamageAgainstChilledEnemiesPct:0;
  // Chained-projectile gain (Gloomfang), PoB口径: NonChaosDamageGain
  // AsChaos with StatThreshold Chain>=1 — the gain settles per
  // conversion stage through extraNonChaosChaos (conversion.mjs),
  // for panel convertHit and the PoB segment path alike (both read
  // result.extraNonChaosChaos). Chain sources: gear/tree extraChain,
  // support chains, native chain skills; cannot-chain overrides win.
  if(result.chainedExtraNonChaosChaos&&skill.tags.includes('投射物')
    &&!result.projectilesCannotPierceForkChain
    &&!(isSpell&&result.spellProjectilesCannotChain)){
    const chainCount=(result.extraChain||0)+(result.additionalChains||0)
      +(support.additionalChains||0)+(support.projectiles?.chains||0)
      +(skill.tags.includes('连锁')?1:0);
    if(chainCount>=1){
      result.extraNonChaosChaos=(result.extraNonChaosChaos||0)
        +result.chainedExtraNonChaosChaos;
      result.chainedGainActive=1;
    }
  }
  const sourceInc=result.sourceSkillIncreasedDamage||{};
  const globalIncrease=1+generalDamagePct+conditionalChilledHitIncrease+(isMinion?0:result.damageWithHitsPct)+(support.increased?.all||0)+(support.increased?.spell||0)*(isSpell?1:0)+(support.increased?.melee||0)*(isMelee?1:0)+(support.increased?.projectile||0)*(skill.tags.includes('投射物')?1:0)
    +(support.increased?.attack||0)*(isAttack?1:0)
    +(support.increased?.area||0)*(skill.tags.includes('范围')?1:0)
    +(support.increased?.brand||0)*(skill.tags.includes('烙印')?1:0)
    +(sourceInc.all||0)+(isAttack?sourceInc.attack||0:0)+(isSpell?sourceInc.spell||0:0)
    +(isMelee?sourceInc.melee||0:0)+(skill.tags.includes('投射物')?sourceInc.projectile||0:0)
    +(skill.tags.includes('范围')?sourceInc.area||0:0);
  result.globalIncrease=globalIncrease;
  const mergedIncreased={...support.increased};
  for(const [key,value] of Object.entries(sourceInc))mergedIncreased[key]=(mergedIncreased[key]||0)+(value||0);
  const panelSupport={...support,increased:mergedIncreased};
  // Support added flat damage belongs to the minion's own hit packets
  // (minionActionDamagePackets); folding it into the summon cast's
  // typedDamage/triggerBase as well counted it twice.
  const hitSupport={...panelSupport,...Object.fromEntries(['addedPhysical','addedFire','addedCold','addedLightning','addedChaos'].map(key=>[key,isMinion?{min:0,max:0}:{min:(support[key]?.min||0)*addedScale,max:(support[key]?.max||0)*addedScale}]))};
  const spread=key=>((result[key+'Max']||0)-(result[key+'Min']||0))/2;
  const lightningSpread=isMinion?0:(spread('lightning')+spread(isAttack?'attackLightning':'spellLightning'))*addedScale;
  const physicalSpread=(nativeBase?.spread||0)+(result.physicalSpread||0)+
    (isAttack?spread('attack')+(weapon?.weaponType==='bow'?spread('bowAttack'):0):spread('spell'))*addedScale;
  // Ryslatha's Coil: more maximum / less minimum physical attack damage
  // reshape the physical range before conversion; the hit-time roll uses
  // the reshaped range for the physical share.
  let physicalBaseFinal=physicalBase,physicalSpreadFinal=physicalSpread;
  if(isAttack&&(result.physicalAttackMaxMorePct||result.physicalAttackMinLessPct)){
    const min=Math.max(0,physicalBase-physicalSpread)
      *(1-(result.physicalAttackMinLessPct||0));
    const max=(physicalBase+physicalSpread)
      *(1+(result.physicalAttackMaxMorePct||0));
    physicalBaseFinal=(min+max)/2;
    physicalSpreadFinal=(max-min)/2;
    result.physicalAttackMin=min;result.physicalAttackMax=max;
    result.physicalRollMinFactor=physicalBaseFinal>0?min/physicalBaseFinal:.9;
    result.physicalRollMaxFactor=physicalBaseFinal>0?max/physicalBaseFinal:1.1;
  }
  // Herald of Purity buff: more physical damage for the player (the
  // sentinels carry their own minion physical more in sourceStats).
  const purityMore=result.heraldPurityPhysicalMore||0;
  if(purityMore)physicalBaseFinal*=1+purityMore;
  const {parts,packets,basePackets}=convertHit({physicalBase:physicalBaseFinal,fireBase,coldBase,lightningBase,chaosBase,spellPhysicalBase,skill,support:hitSupport,result,globalIncrease,lightningSpread,physicalSpread:physicalSpreadFinal});
  if(result.roilingTempest&&parts.lightning){
    result.lightningRollMin=packets.reduce((sum,p)=>sum+p.minimum,0)/parts.lightning;
  }
  result.hitPaths=packets;
  // Voidforge full-element values for the hit-time random roll: the
  // panel packets carry one third in each element.
  if(result.voidforgeWeaponPhysical>0){
    result.voidforgeExtraParts={fire:0,cold:0,lightning:0};
    result.voidforgeFinalTypes={};
    for(const packet of packets)
      if(packet.source==='voidforge'){
        const option=packet.randomOption||packet.path.at(-1);
        result.voidforgeExtraParts[option]+=packet.amount*3;
        result.voidforgeFinalTypes[option]=packet.path.at(-1);
      }
    result.voidforgePanelTotal=packets
      .reduce((sum,packet)=>sum+packet.amount,0);
  }
  result.damageParts=Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,round(Math.max(0,v))]));
  // Elemental Overload: a skill that crit in the past 8 seconds deals 40%
  // more elemental damage with hits and ailments.
  result.elementalOverloadActive=Boolean(result.elementalOverload&&(s.elementalOverloadUntil?.[skill.id]||0)>s.elapsed);
  if(result.elementalOverloadActive)for(const type of ['fire','cold','lightning'])
    result.damageParts[type]=round((result.damageParts[type]||0)*1.4);
  if(result.elementalMoreFactor)for(const type of ['fire','cold','lightning'])
    result.damageParts[type]=round((result.damageParts[type]||0)*result.elementalMoreFactor);
  if(result.meleePhysicalMorePct&&skill.tags.includes('近战')&&result.damageParts.physical)
    result.damageParts.physical*=1+result.meleePhysicalMorePct;
  const typedTotal=Object.values(result.damageParts).reduce((a,v)=>a+v,0);
  // Conditional ascendancy effects, evaluated against live state (original rules).
  let condFactor=1; const condMore=v=>{condFactor*=1+v;};
  if(result.moreDamageIfKilledRecentlyPct&&s.elapsed-(s.recent?.kill??-99)<=4)condMore(result.moreDamageIfKilledRecentlyPct);
  if(result.moreDamageVsLowLifePct&&s.enemy&&s.enemy.hp<=s.enemy.maxHp*.5)condMore(result.moreDamageVsLowLifePct);
  if(result.moreDamageVsPoisoned5Pct&&s.enemy
    &&(s.enemy.ailments?.filter(a=>a.kind==='poison'&&a.remaining>0&&a.rate>0).length||0)>=5)
    condMore(result.moreDamageVsPoisoned5Pct);
  if(result.finalRepeatMorePct&&(support.repeat||1)>1)condMore(result.finalRepeatMorePct/(support.repeat||1));
  if(result.projectileReturnChance&&skill.tags.includes('投射物'))condMore(result.projectileReturnChance);
  if(result.arcaneSurgeMoreSpellPct&&skill.tags.includes('法术')&&(s.arcaneSurgeUntil||0)>s.elapsed)condMore(result.arcaneSurgeMoreSpellPct*(1+(result.arcaneSurgeEffectPct||0)));
  if(result.arcaneSurgeSpellMore)condMore(result.arcaneSurgeSpellMore);
  if(result.farShotMorePct&&skill.tags.includes('投射物')&&s.enemy)condMore(result.farShotMorePct); // user decision 2026-12-25: flat 30% more, balance later
  if(result.ancestorMeleeMorePct&&skill.tags.includes('近战'))condMore(result.ancestorMeleeMorePct);
  if(result.moreMeleeProximityPct&&skill.tags.includes('近战')&&s.enemy)condMore(result.moreMeleeProximityPct*Math.max(0,1-((s.enemy.distance??5)-5)/35));
  if(result.pointBlank&&isAttack&&skill.tags.includes('投射物'))condMore(pointBlankMore(s.enemy?.distance??30));
  // Ascendant Deadeye: projectiles gain up to 50% increased damage
  // as they travel farther. Distance runs 5 (melee) to 40 (boss
  // spawn); the increased share folds into condMore exactly via
  // the increased pool (same fold as exerted attacks).
  if(result.projectileFartherDamagePct&&skill.tags.includes('投射物')&&s.enemy)
    condMore(result.projectileFartherDamagePct
      *Math.max(0,Math.min(1,((s.enemy.distance??30)-5)/35))
      /Math.max(.01,result.globalIncrease||1));
  result.conditionalMorePct=condFactor-1;
  // Perfect Agony (3.19): 30% less Damage with Hits. Ailment bases come
  // from basePackets/damageParts and are not reduced; minion panel damage
  // is not the player's hit damage.
  // enemyDamageTakenPct settles once in outgoing() for hits and DoTs
  // alike; folding it into typedDamage as well applied it twice to
  // direct hits (panel once, real hit squared). Panel DPS re-adds it
  // explicitly below so the displayed number is unchanged.
  result.typedDamage=round(typedTotal*(1+(result.moreDamagePct||0))*condFactor*(result.perfectAgony&&!isMinion?.7:1));result.damage=result.typedDamage;
  // Weapon skills carry weaponMultiplier once (see addedScale above);
  // the power ratio is the same number and must not multiply again.
  // Spells with level-row hits scale through the row itself; other
  // skills keep the equipment +gem-level power ratio.
  result.skillMultiplier=(weaponSkill?result.weaponMultiplier
    :nativeBase?.hit!=null?1:gemDamageMultiplier(s,s.skillId,result))
    *support.damage*result.infusionDamageFactor*(1-map.lessDamage);
  // Pyroclast added fire taken: level rows are normalized to the
  // skill's base hit (avg 1.0), so scale by the native base hit to
  // reach game damage magnitude. Live combat reads this through
  // outgoing(); the panel sequence average overwrites the raw
  // armed count before the panel block below.
  result.mineAddedFireTaken=(result.mineAddedFireTakenRaw||0)
    *(nativeBase?.hit||0);
  // Generic more damage and Frenzy more damage are damage multipliers,
  // not hit-only: they scale ailments and native DoTs exactly as they
  // scale the hit (typedDamage already carries moreDamagePct; the
  // panel DPS and real hit add the Frenzy factor explicitly).
  result.frenzyMoreFactor=isMinion?1:frenzyDamageMultiplier(s.charges);
  const genericMoreFactor=(1+(result.moreDamagePct||0))*result.frenzyMoreFactor;
  // Ancestral totems hit for their level row's % of weapon damage
  // (110-166% Warchief / 90-180% Protector), replacing the generic
  // trained-gem growth factor.
  if(isAncestorTotemId(skill.id)){
    result.skillMultiplier=result.skillMultiplier
      /Math.max(.01,gemDamageMultiplier(s,s.skillId,result))
      *ancestorTotemLevel(skill.id,result.gemLevel).damagePct/100;
  }
  if(Number.isFinite(skill.effects?.moreDamageMultiplier))result.skillMultiplier*=skill.effects.moreDamageMultiplier;
  if (meleeArea) {
    const more = result.stance === 'sand' ? result.sandMeleeAreaDamage : result.bloodMeleeAreaDamage;
    result.skillMultiplier *= 1 + (more || 0);
  }
  const ailmentScale=result.skillMultiplier*skill.power*genericMoreFactor;
  result.ailmentRates=calculateAilmentRates({packets:basePackets,skill,support:panelSupport,
    result:Object.assign(Object.create(result),{
      poisonDotMultiplier:(result.poisonDotMultiplier||0)+((nativeBase?.resolvedStats?.['poison_dot_multiplier_+']||0)/100),
      fireDotMultiplier:(result.fireDotMultiplier||0)+(result.sourceFireDotMultiplier||0),
      coldDotMultiplier:(result.coldDotMultiplier||0)+(result.sourceColdDotMultiplier||0)}),
    genericIncrease:baseDamagePct+(sourceInc.all||0)+(isSpell?sourceInc.spell||0:0)
      +(isAttack?sourceInc.attack||0:0)+(skill.tags.includes('投射物')?sourceInc.projectile||0:0)
      +(skill.tags.includes('范围')?sourceInc.area||0:0)+(sourceInc.burn||0)});
  for(const kind of Object.keys(result.ailmentRates))result.ailmentRates[kind]*=ailmentScale;
  if(result.elementalOverloadActive)result.ailmentRates.ignite*=1.4;
  if(result.elementalMoreFactor)result.ailmentRates.ignite*=result.elementalMoreFactor;
  if(result.ailmentMoreFactor)for(const kind of Object.keys(result.ailmentRates))
    result.ailmentRates[kind]*=result.ailmentMoreFactor;
  if(result.moreDamageVsLowLifeAilmentPct&&s.enemy&&s.enemy.hp<=s.enemy.maxHp*.5)
    for(const kind of Object.keys(result.ailmentRates))
      result.ailmentRates[kind]*=1+result.moreDamageVsLowLifeAilmentPct;
  if(result.moreDamageVsPoisoned5Pct&&s.enemy
    &&(s.enemy.ailments?.filter(a=>a.kind==='poison'&&a.remaining>0&&a.rate>0).length||0)>=5)
    for(const kind of Object.keys(result.ailmentRates))
      result.ailmentRates[kind]*=1+result.moreDamageVsPoisoned5Pct;
  result.sourceSkillStats=nativeBase?.resolvedStats;
  const nativeDot=skill.effects.nativeDot;
  result.nativeDotRate=0;result.nativeDotDuration=0;
  if(nativeDot){
    const type=nativeDot.type||'chaos',isElement=['fire','cold','lightning'].includes(type);
    const increased=baseDamagePct+(result[`${type}Pct`]||0)+(result[`${type}DotPct`]||0)+(skill.tags.includes('范围')?result.areaPct:0)+(nativeDot.spellDamage&&!isMinion?result.spellDamagePct:0)+(nativeDot.projectileDamage?result.projectilePct:0)+(isElement?result.elementalDamagePct:0)+result.dotPct+
      (support.increased?.all||0)+(support.increased?.[type]||0)+(support.increased?.dot||0)
      +(support.increased?.attack||0)*(isAttack?1:0)
      +(support.increased?.area||0)*(skill.tags.includes('范围')?1:0)
      +(support.increased?.brand||0)*(skill.tags.includes('烙印')?1:0)+(nativeDot.spellDamage&&!isMinion?(support.increased?.spell||0):0)+(nativeDot.projectileDamage?(support.increased?.projectile||0):0)+(isElement?(support.increased?.elemental||0):0)
      +(sourceInc.all||0)+(sourceInc[type]||0)+(sourceInc.dot||0)+(type==='fire'?sourceInc.burn||0:0)
      +(skill.tags.includes('范围')?sourceInc.area||0:0)+(nativeDot.spellDamage?sourceInc.spell||0:0)
      +(nativeDot.projectileDamage?sourceInc.projectile||0:0)+(isElement?sourceInc.elemental||0:0);
    let more=support.damage*result.infusionDamageFactor*(1-map.lessDamage)*(support.dotMore||1)*(support.more?.[type]||1)*(support.moreTyped?.[type]||1)*(support.dotTyped?.[type]||1);
    more*=(1+(result[`${type}MorePct`]||0))*(isElement?1+(result.elementalMorePct||0):1)*(type==='physical'?1+(result.physicalDotMorePct||0):1);
    // Malevolence dot final-more and aura spell final-more channels.
    more*=1+(result.dotMorePct||0);
    if(nativeDot.spellDamage&&!isMinion){
      more*=1+(result.spellMorePct||0);
      if(type==='lightning')more*=1+(result.spellLightningMorePct||0);
      if(type==='fire')more*=1+(result.spellFireMorePct||0);
    }
    if(isElement)more*=support.more?.elemental||1;
    if(nativeDot.spellDamage&&!isMinion)more*=support.more?.spell||1;
    if(nativeDot.projectileDamage)more*=support.projectileMore||1;
    if(type==='fire')more*=support.igniteMore||1;
    const suppressed=!allowsDamage(result,type)||(support.brutality&&type!=='physical')||(support.voidManip&&isElement);
    let nativeDotBase=nativeBase?.dot||0;
    const srcStats=nativeBase?.resolvedStats||{};
    if(skill.id==='pob-righteous-fire')
      nativeDotBase=(result.fullLife*(srcStats['base_righteous_fire_%_of_max_life_to_deal_to_nearby_per_minute']||0)
        +result.barrierMax*(srcStats['base_righteous_fire_%_of_max_energy_shield_to_deal_to_nearby_per_minute']||0))/6000;
    else if(skill.id==='pob-vaal-righteous-fire')
      nativeDotBase=(result.fullLife+result.barrierMax)
        *((srcStats['vaal_righteous_fire_life_and_es_%_to_lose_on_use']||0)/100)
        *((srcStats['vaal_righteous_fire_life_and_es_%_as_damage_per_second']||0)/100);
    else if(skill.id==='pob-flame-wall')
      nativeDotBase=(srcStats.secondary_base_fire_damage_to_deal_per_minute||0)/60;
    else if(skill.id==='pob-plague-bearer') nativeDotBase=0;
    // Stage factor is panel-only: live combat multiplies the base
    // rate by the current stage, so folding full stages into
    // nativeDotRate double-counted Scorching Ray. Wintertide panel
    // reads the full brand cycle average (2026-12-31 decision):
    // stages ramp 1..20 over the first 20 activations and hold for
    // the rest of the 6s attach at 0.25s activation.
    result.nativeDotPanelStageFactor=1;
    if(nativeDot.stageCountStat&&srcStats[nativeDot.stageCountStat]>1)
      result.nativeDotPanelStageFactor=1+(srcStats[nativeDot.stageCountStat]-1)
        *(1+(srcStats[nativeDot.stageDamageStat]||0)/100);
    if(skill.id==='pob-wintertide-brand'){
      const maxStages=srcStats.winter_brand_max_number_of_stages||20;
      const activations=24;
      let sum=0;
      for(let i=1;i<=activations;i++)sum+=1+.2*Math.min(i,maxStages);
      result.nativeDotPanelStageFactor=sum/activations;
    }
    result.nativeDotRate=suppressed?0:Math.max(0,nativeDotBase*skill.power*(1+increased)*more*genericMoreFactor
      *dotMultiplier(Object.assign(Object.create(result),{
        fireDotMultiplier:(result.fireDotMultiplier||0)+(result.sourceFireDotMultiplier||0),
        coldDotMultiplier:(result.coldDotMultiplier||0)+(result.sourceColdDotMultiplier||0)}),type)
      *(result.elementalOverloadActive&&isElement?1.4:1));
    const skillQuality=effectiveGemQuality(s,skill.id,result,layout);
    const baseDuration=nativeDot.durationStat?(result.sourceSkillStats?.[nativeDot.durationStat]??0)/1000:nativeDot.duration||0;
    result.nativeDotDuration=Math.max(0,(baseDuration+(nativeDot.qualityDuration||0)*skillQuality)*support.duration*(1+result.skillDurationPct)*(result.socketedDurationFactor??1)*(result.skillDurationFactor??1));
  }
  // Decay support: base chaos DoT scaled like a native chaos DoT
  // (increased damage/chaos/DoT pool, more damage/chaos/DoT sources).
  // Panel and the on-hit application read this one rate.
  result.decayRate=0;
  if(support.decayDps>0&&!isMinion&&!support.brutality){
    const increased=baseDamagePct+(result.chaosPct||0)+result.dotPct
      +(skill.tags.includes('范围')?result.areaPct:0)
      +(skill.tags.includes('投射物')?(result.projectilePct||0)+(support.increased?.projectile||0):0)
      +(support.increased?.all||0)+(support.increased?.chaos||0)+(support.increased?.dot||0)
      +(support.increased?.attack||0)*(isAttack?1:0)
      +(support.increased?.area||0)*(skill.tags.includes('范围')?1:0);
    const more=support.damage*result.infusionDamageFactor*(1-map.lessDamage)*(support.dotMore||1)
      *(support.more?.chaos||1)*(support.moreTyped?.chaos||1)
      *(support.dotTyped?.chaos||1)*(1+(result.moreDamagePct||0))
      *result.frenzyMoreFactor*(1+(result.chaosMorePct||0))*(1+(result.dotMorePct||0));
    result.decayRate=Math.max(0,support.decayDps*skill.power
      *Math.max(0,1+increased)*more*dotMultiplier(result,'chaos'));
  }
  result.damage=round(result.damage);
  result.regen=(result.regen+result.fullLife*result.lifeRegenPct)*(1+(result.lifeRegenRatePct||0))*(1-map.lessRegen)*(result.eternalYouth?.5:1);
  if(map.noRegen)result.regen=0;
  result.regen+=result.fullLife*map.ground.consecratedRegenPct;
  if(result.altarEffects?.reducedRecoveryPct){
    result.lifeRecoveryRatePct-=result.altarEffects.reducedRecoveryPct/100;
    result.energyShieldRecoveryRatePct-=result.altarEffects.reducedRecoveryPct/100;
  }
  result.lifeRecoveryMod=Math.max(0,(1+result.lifeRecoveryRatePct)*(1+map.recoveryFinal));
  result.esRecoveryMod=Math.max(0,(1+result.energyShieldRecoveryRatePct)*(1+map.recoveryFinal));
  result.regen*=result.zealotsOath?result.esRecoveryMod:result.lifeRecoveryMod;
  if(isAttack)result.critChance+=result.attackCritFlat;
  else if(isSpell&&!isMinion)result.critChance+=result.spellCritFlat;
  // Support base crit (Increased Critical Strikes +2%, Nightblade...)
  // joins the base before increased crit chance multiplies it.
  result.critChance+=support.baseCritChance||0;
  result.baseCritChance = result.critChance;
  // Original charge effects (3.19): Frenzy +4% attack/cast speed and
  // 4% more damage (hit multiplier) per charge; Power 40% increased
  // crit chance per charge; Endurance +4% elemental resistances and
  // 4% additional physical reduction per charge (resistance/reduction
  // folds below). No full-stack auto-consume.
  const chargeCounts=s.charges?.enabled?Object.fromEntries(CHARGE_TYPES.map(k=>[k,s.charges.stacks[k].length])):{frenzy:0,power:0,endurance:0};
  result.chargeCounts=chargeCounts;
  result.attackSpeed+=.04*chargeCounts.frenzy;
  result.castSpeed+=.04*chargeCounts.frenzy;
  result.critChancePct+=.4*chargeCounts.power;
  result.critChance=clamp(result.critChance*(1+result.critChancePct)*support.critMore,0,1);
  // Crit multiplier floor is 100% (base 150% + additions/reductions).
  result.critMulti=1+(Math.max(1,result.critMulti)-1)*Math.max(0,1-map.critExtraTakenReduced-monsterModEffects(s.enemy).critDamageTakenReduced);
  if(result.critLucky)result.critChance=1-Math.pow(1-result.critChance,2);
  // Kineticism removes chain entirely, including the single-target
  // extraChain-as-extra-projectile fold.
  result.additionalProjectiles=(result.additionalProjectiles||0)
    +(result.projectilesCannotPierceForkChain?0:(result.extraChain||0));
  if(result.projectilesCannotPierceForkChain){
    result.additionalChains=0;
    result.additionalPierce=0;
    result.forkAdditionalProjectileChance=0;
  }
  // Snakepit: spell projectiles cannot Chain (left) / cannot Fork
  // (right), including support-granted topology.
  if(skill.tags.includes('法术')&&result.spellProjectilesCannotChain){
    result.additionalChains=0;
    if(support.projectiles)support.projectiles={...support.projectiles,chains:0};
    support.additionalChains=0;
  }
  if(skill.tags.includes('法术')&&result.spellProjectilesCannotFork){
    result.forkAdditionalProjectileChance=0;
    if(support.projectiles)support.projectiles={...support.projectiles,fork:0,additionalForks:0};
  }
  result.noCrit=result.noCrit||result.preciseTechnique||result.resoluteTechnique?1:0;
  if(result.noCrit)result.critChance=0;
  if(result.unwaveringStance||result.ironReflexes)result.evasion=0;
  if(result.noLifeRegen&&!result.zealotsOath)result.regen=0;
  if(result.painAttunement&&result.onLowLife&&spellDamageApplies){
    result.skillMultiplier*=1.3;
    if(nativeDot?.spellDamage)result.nativeDotRate*=1.3;
  }
  if(result.preciseTechnique&&isAttack&&result.accuracy>result.fullLife)result.skillMultiplier*=1.4;
  result.suppression=clamp(result.suppression,0,1);
  if(result.critChanceFromSuppression&&!result.noCrit)
    result.critChance=clamp(result.critChance*(1+result.suppression),0,1);
  result.spellDodge=0;
  if(result.acrobatics){result.spellDodge=Math.min(.75,result.suppression*.5);result.suppression=0;}
  if(result.banditSpellDodgeChance)result.spellDodge=Math.min(.75,result.spellDodge+result.banditSpellDodgeChance);
  if(result.attackSpeedOnRareKillPct&&(s.ascRareKillUntil||0)>s.elapsed)result.attackSpeed+=result.attackSpeedOnRareKillPct;
  if(skill.tags.includes('反击'))result.attackSpeed+=result.retaliationSpeed||0;
  // Faster Attacks / Faster Casting are increased speed: they join
  // the same pool as gear/tree/frenzy, not a separate multiplier.
  if(isAttack)result.attackSpeed+=support.attackSpeed||0;
  if(skill.tags.includes('法术'))result.castSpeed+=support.castSpeed||0;
  // No increased attack-speed cap (the old 150% clamp is gone);
  // reduced speed may take the pool negative, denominators guard .01.
  result.evasion=clamp(result.evasion,0,.95);
  result.resistance+=.04*chargeCounts.endurance;
  {const completedAct=[10,5].find(act=>s.bosses?.[ACT_FINAL_ZONES[act-1]]>0)||0;
   result.resistancePenalty=resistancePenalty(completedAct)/100;
   result.resistance+=result.resistancePenalty;}
  result.uncappedResistances={fire:result.resistance+result.fireLightningRes+result.fireResistance,cold:result.resistance+result.coldResistance,lightning:result.resistance+result.fireLightningRes+result.lightningResistance,chaos:result.chaosResistance+(result.resistance-(result.resistancePenalty||0))*.5+(result.resistancePenalty||0)+result.intelligence*.001};
  const resistCapLimit=result.imbalancedGuard?.5:Infinity;
  result.fireResistance=clamp(result.resistance+result.fireLightningRes+result.fireResistance,-Infinity,Math.min(resistCapLimit,result.resistCap+result.maxFireResistance));
  result.coldResistance=clamp(result.resistance+result.coldResistance,-Infinity,Math.min(resistCapLimit,result.resistCap+result.maxColdResistance));
  result.lightningResistance=clamp(result.resistance+result.fireLightningRes+result.lightningResistance,-Infinity,Math.min(resistCapLimit,result.resistCap+result.maxLightningResistance));
  result.chaosResistance=result.chaosImmune?1:clamp(result.chaosResistance+(result.resistance-(result.resistancePenalty||0))*.5+(result.resistancePenalty||0)+result.intelligence*.001,-Infinity,Math.min(resistCapLimit,.75+result.maxChaosResistance));
  if(result.altarEffects){
    const fx=result.altarEffects,capCut=(fx.reducedMaxResistPct||0)/100;
    if(capCut){result.fireResistance=Math.min(result.fireResistance,result.resistCap-capCut);
      result.coldResistance=Math.min(result.coldResistance,result.resistCap-capCut);
      result.lightningResistance=Math.min(result.lightningResistance,result.resistCap-capCut);}
    const fc=(fx.monsterFireChaosPenetrationPct||0)/100,
      cl=(fx.monsterColdLightningPenetrationPct||0)/100;
    result.fireResistance-=fc;result.chaosResistance-=fc;
    result.coldResistance-=cl;result.lightningResistance-=cl;
  }
  result.enemyBlindEvasionReduction=Math.max(
    s.enemy?.hp>0&&s.enemy.blindUntil>s.elapsed?clamp(s.enemy.blindEvasionReduction||0,0,1):0,
    result.sandBlind?.2:0);
  const enemyEvasion=monsterBaseEvasion(currentArea(s).level)*(1-result.enemyBlindEvasionReduction)*(1+monsterModEffects(s.enemy).evasionPct);
  const rechargeFraction=result.void ? .35 : .2;
  result.chargeRate=result.barrierMax*rechargeFraction
    *(1+result.energyShieldRechargePct
      +(result.armourPctToEsRechargeRate?result.armorPct*result.armourPctToEsRechargeRate:0))
    *result.esRecoveryMod;
  // Shavronne's Revelation left ring slot: cannot Recharge or
  // Regenerate Energy Shield (recovery channels still apply).
  if(map.noRegen)result.chargeRate=0;
  if(result.cannotRechargeOrRegenerateEs){
    result.chargeRate=0;result.energyShieldRegenPerSecond=0;
  }
  if(result.wickedWard)result.chargeRate*=.6;
  if(result.eldritchBattery)result.chargeRate*=.5;
  if(result.ghostReaver)result.chargeRate=0;
  for(const kind of ['ignite','bleed','poison'])result.ailmentRates[kind]*=1+result[kind+'Faster'];
  if(result.crueltyMore){
    for(const kind of Object.keys(result.ailmentRates))
      result.ailmentRates[kind]*=result.crueltyMore;
    result.nativeDotRate*=result.crueltyMore;
    result.decayRate*=result.crueltyMore;
  }
  result.activeAilmentScale = ailmentScale;
  result.activeDotScale = skill.power * support.damage * result.infusionDamageFactor * (1 - map.lessDamage)
    * genericMoreFactor;
  if(isAttack&&!isMinion)result.skillMultiplier*=1+result.rageAttackMore;
  if(isAttack&&!isMinion&&result.berserkAttackMorePct)
    result.skillMultiplier*=1+result.berserkAttackMorePct;
  result.plaguePoisonMore=s.plagueIncubatingUntil>s.elapsed?(s.plaguePoisonMore||1):1;
  const rfSpellMore=(s.righteousFire?.spellMore||1)
    *(s.vaalRighteousFireUntil>s.elapsed?(s.vaalRighteousFireSpellMore||1):1);
  if(rfSpellMore!==1&&skill.tags.includes('法术')&&!isMinion){
    result.skillMultiplier*=rfSpellMore;
    if(nativeDot?.spellDamage)result.nativeDotRate*=rfSpellMore;
    result.castSpeed=(1+result.castSpeed)*(s.righteousFire?.castSpeedMore||1)-1;
  }
  result.triggerBase=result.damage*result.skillMultiplier*skill.power;
  if(isMinion){
    // The minion action multiplier already carries support.damage
    // (e.g. Less Duration more); triggerBase must not carry it again.
    if(support.damage)result.triggerBase/=support.damage;
    if(purityMore)result.triggerBase/=1+purityMore;
  }
  uniqueSystemsFinalStats(s,skill,result);
  result.resistance=(result.fireResistance+result.coldResistance+result.lightningResistance)/3;
  // Blind on the player (reflected blind): 20% less accuracy rating.
  if(result.playerBlindEffect)result.accuracy*=1-result.playerBlindEffect;
  result.hitChance=isAttack?hitChanceVsEvasion(result.accuracy,enemyEvasion):1;
  if(isAttack&&result.hitsCantBeEvaded)result.hitChance+=(1-result.hitChance)*Math.min(1,result.hitsCantBeEvaded);
  if(isAttack&&result.hitChanceBonus)result.hitChance=clamp(result.hitChance+result.hitChanceBonus,.05,1);
  if(isAttack&&result.resoluteTechnique)result.hitChance=1;
  // Crit confirmation: an attack crit must pass a second accuracy
  // roll or it downgrades to a normal hit, so the crit share of
  // landed hits is critChance x hitChance. Spells never confirm
  // (hitChance 1). Panel DPS/DoT/display use the effective value;
  // the real roll keeps raw critChance then confirms.
  result.effectiveCritChance=result.noCrit?0
    :result.critChance*(isAttack?result.hitChance:1);
  const weaponRate=result.weaponRate||1;
  // More attack speed (Blitz/Challenger) multiplies after the
  // increased pool; movement more folds into packLead below.
  const attackSpeedMore=isAttack?1+(result.attackSpeedMorePct||0):1;
  const minionCast=skill.effects?.minion&&minionMainCastAction(s,result);
  const baseInterval=minionUsesBasicAttack(s,result)?1:minionCast&&Number.isFinite(result.minionSpec?.castInterval)?result.minionSpec.castInterval:skill.interval;
  result.skillTags=skill.tags;
  result.skillId=skill.id;
  result.interval=baseInterval/(weaponRate*Math.max(.01,1+(isAttack?result.attackSpeed:0)+(isSpell?result.castSpeed:0))*support.speed*(1+result.actionSpeedPct)*attackSpeedMore);
  if(isAttack&&result.ancestorAttackSpeedMorePct&&!isAncestorTotemId(skill.id))
    result.interval/=1+result.ancestorAttackSpeedMorePct;
  if (source) {
    result.sourceSpeed = Math.max(.01, (1 + (isAttack ? result.attackSpeed : result.castSpeed)) * support.speed * (1 + result.actionSpeedPct) * attackSpeedMore);
    result.interval = combatInterval(source, result, result.sourceSpeed, activeState);
    if (source.cooldownSeconds != null) result.cooldown = source.cooldownSeconds / Math.max(.01, 1 + result.globalCooldownRecovery + (skill.tags.includes('反击') ? result.retaliationCooldownRecovery || 0 : 0) + (source.stats['base_cooldown_speed_+%'] || 0) / 100);
  }
  // Barrage Support: attack time +10% per projectile fired.
  if(support.projectiles?.attackTimePerProjectile)
    result.interval*=1+support.projectiles.attackTimePerProjectile
      *(1+Math.max(0,result.additionalProjectiles||0)
        +(weapon?.weaponType==='bow'?Math.max(0,result.additionalArrows||0):0));
  if(isAttack&&result.dualWielding&&result.offHandAttackSpeed){
    const offHandSpeed=result.attackSpeed+result.offHandAttackSpeed;
    result.interval*=1-result.offHandTimeShare+result.offHandTimeShare*Math.max(.01,1+result.attackSpeed)/Math.max(.01,1+offHandSpeed);
  }
  // Black Zenith: +4 seconds to Cooldown (flat, after recovery scaling;
  // a projectile spell with no cooldown gains one).
  if (result.socketedCooldownFlat)
    result.cooldown = (result.cooldown || 0) + result.socketedCooldownFlat;
  // Brand Recall cooldown recovery (flat passive + per-brand, capped).
  // Stored cooldown uses (Second Wind): capacity for this context.
  result.cooldownUses=1+Math.max(0,Math.trunc(support.extraCooldownUses||0));
  if(skill.tags.includes('战吼')){
    const rowSpeed=(GEM_LEVEL_DATA[skill.id]?.levelRows?.[result.gemLevel-1]
      ?.statValues?.['warcry_speed_+%']||0)/100;
    result.interval=result.callToArms?.25
      :result.interval/(1+(result.warcrySpeed||0)+rowSpeed
        +(support.warcry?.speedPct||0));
    // Echoes of Creation: +1 cooldown use only for warcries socketed
    // in the helmet carrying it, separate from extra exerts.
    if(context?.equipmentSlot==='helmet'&&result.warcryCooldownUse)
      result.cooldownUses+=Math.trunc(result.warcryCooldownUse);
    if(result.warcryIgnoreCooldown)result.cooldown=0;
    else if(result.warcryCooldownSet!==undefined)
      // 定值后恢复是否作用 is a pending user decision: current
      // behaviour (recovery does not apply to the set value) kept.
      result.cooldown=result.warcryCooldownSet;
    else{
      // One additive recovery pool: global + warcry + eldritch
      // skill-specific + gem quality (this instance, not the
      // projection) + linked-support recovery, divided once.
      const instanceQuality=context?.instance
        ?context.instance.quality+(context.qualityBonus||0)
        :(s.gemQuality?.[skill.id]||0);
      const qualityRecovery=(GEM_LEVEL_DATA[skill.id]?.qualityStats?.['base_cooldown_speed_+%']||0)
        *instanceQuality/100;
      const recovery=(result.globalCooldownRecovery||0)
        +(result.warcryCooldownRecovery||0)
        +(result['warcryCooldownRecovery:'+skill.id]||0)
        +qualityRecovery+(support.cooldownRecoveryPct||0);
      const baseCooldown=GEM_LEVEL_DATA[skill.id]?.cooldowns?.[result.gemLevel-1]||0;
      result.cooldown=baseCooldown/Math.max(.01,1+recovery)
        +(result.cooldownFlat||0)+(result.socketedCooldownFlat||0);
      // Exposed so Autoexertion can add its host recovery into the
      // same additive pool instead of dividing a second time.
      result.warcryCooldownBase=baseCooldown;
      result.warcryCooldownRecoveryPool=recovery;
      // Urgent Orders: supported warcries have -2 seconds to cooldown
      // (flat, after recovery scaling, never below zero).
      if(support.cooldownModifierMs)
        result.cooldown=Math.max(0,result.cooldown
          -support.cooldownModifierMs/1000);
    }
  }
  if(skill.id==='pob-brand-recall'){
    const brands=(s.deployments?.instances||[])
      .filter(d=>d.kind==='brand'&&d.status==='active')
      .reduce((n,d)=>n+d.count,0);
    // One additive recovery pool: global + gem level CDR + passive +
    // per-brand (capped) + linked support, divided once.
    const gemRecovery=(GEM_LEVEL_DATA[skill.id]?.levelRows?.[result.gemLevel-1]
      ?.statValues?.['base_cooldown_speed_+%']||0)/100;
    const recovery=(result.globalCooldownRecovery||0)+gemRecovery
      +(result.brandRecallCooldownRecoveryPct||0)+Math.min(
        result.brandRecallCooldownRecoveryCapPct||0,
        (result.brandRecallCooldownRecoveryPerBrandPct||0)*brands)
      +(support.cooldownRecoveryPct||0);
    const baseCooldown=GEM_LEVEL_DATA[skill.id]?.cooldowns?.[result.gemLevel-1]||0;
    result.cooldown=baseCooldown/Math.max(.01,1+recovery)
      +(result.cooldownFlat||0)+(result.socketedCooldownFlat||0);
  }
  if(skill.tags.includes('守卫')){
    const qualityRecovery=(GEM_LEVEL_DATA[skill.id]
      ?.qualityStats?.['base_cooldown_speed_+%']||0)
      *((context?.instance
        ?context.instance.quality+(context.qualityBonus||0)
        :s.gemQuality?.[skill.id]||0))/100;
    const recovery=(result.globalCooldownRecovery||0)
      +(result.guardCooldownRecovery||0)
      +(support.cooldownRecoveryPct||0)+qualityRecovery;
    const baseCooldown=GEM_LEVEL_DATA[skill.id]?.cooldowns?.[result.gemLevel-1]||0;
    result.cooldown=baseCooldown/Math.max(.01,1+recovery)
      +(result.cooldownFlat||0)+(result.socketedCooldownFlat||0);
  }
  // Totems' action speed cannot be modified below base value: strip a
  // negative action-speed modifier from the totem skill's interval.
  if(result.totemActionSpeedFloor&&result.totemDamageFolded&&result.actionSpeedPct<0)
    result.interval*=1+result.actionSpeedPct;
  if (mine) {
    // PoB CalcSetup.lua defines a separate 0.3 second mine throw clock.
    result.interval = .3 * (1 + .1 * Math.max(0, (result.minePerThrow || 1) - 1 + (support.assembly ? 3*(support.assembly.three||0)+2*(support.assembly.two||0)+(support.assembly.one||0) : 0))) / Math.max(.01, (1 + (result.mineThrowSpeedPct || 0)
      + (support.mine?.throwSpeedPct || 0)) * (support.mine?.throwSpeedMore ?? 1)
      * (1 + result.actionSpeedPct));
    result.mine = result.persistentSkillStatus[context.instance.id]?.mine;
  } else if (result.mineMode) {
    // Support-converted mine (Blastchain/High-Impact): same throw clock.
    result.interval = .3 * (1 + .1 * Math.max(0, (result.minePerThrow || 1) - 1 + (support.assembly ? 3*(support.assembly.three||0)+2*(support.assembly.two||0)+(support.assembly.one||0) : 0))) / Math.max(.01, (1 + (result.mineThrowSpeedPct || 0)
      + (support.mine?.throwSpeedPct || 0)) * (support.mine?.throwSpeedMore ?? 1)
      * (1 + result.actionSpeedPct));
  } else if (result.trapMode) {
    // Trap throw time is 1 second, scaled by trap throwing speed.
    // Architect's/Slavedriver's Hand: cast speed modifiers also apply.
    result.interval = 1 / Math.max(.01, (1 + (result.trapThrowSpeedPct || 0)
      + (support.trap?.throwSpeedPct || 0)
      + (result.castSpeedAppliesToTrapThrowingSpeed
        ? result.castSpeed || 0 : 0)) * (support.trap?.throwSpeedMore ?? 1) * (1 + result.actionSpeedPct));
  }
  if (skill.id === DETONATE_MINES_ID)
    result.interval = .25 / Math.max(.01, 1 + result.actionSpeedPct);
  if (result.trapMode && result.cooldown > 0) {
    // Trap cooldown recovery (Advanced Traps + stats) stacks with the
    // global recovery already divided into result.cooldown.
    const recovery = (result.trapCooldownRecoveryPct || 0)
      + (support.trap?.cooldownRecoveryPct || 0);
    if (recovery) {
      const baseCooldown = GEM_LEVEL_DATA[skill.id]?.cooldowns?.[result.gemLevel - 1];
      if (baseCooldown > 0) result.cooldown = baseCooldown / Math.max(.01,
        1 + (result.globalCooldownRecovery || 0) + recovery)
        + (result.socketedCooldownFlat || 0);
      else result.cooldown /= 1 + recovery;
    }
  }
  // Totem placement speed (Focused Ballista summon cast speed and kin)
  // shortens the placement action only; the totem's own attack interval
  // keeps using result.interval. The action clock divides by this.
  {
    const placingTotem = isAncestorTotemId(skill.id)
      || skill.tags.includes('图腾')
      || pobGemDeploymentProfile(skill.id)?.deploymentEvidence
        ?.some(entry => entry.kind === 'totem' && entry.relationship === 'direct')
      || (context && (totemInfoForContext(context, result)
          || focusedBallistaInfo(context,result)));
    result.totemPlacementSpeedPct = placingTotem
      ? (ANCESTRAL_TOTEMS[skill.id]?.placementSpeedPct || 0)
        + (result.totemPlacementSpeed || 0)
        + (support.totem?.placementSpeedPct || 0)
      : 0;
  }
  // Unstoppable: movement speed cannot be modified below base.
  if(result.movementSpeedFloor)result.movementSpeed=Math.max(0,result.movementSpeed);
  // A pack is represented by one encounter. Convert coverage into earlier engagement.
  const projectile=skill.tags.includes('投射物')
    ||skill.id==='pob-rain-of-arrows';
  const arrows=projectile&&isAttack&&weapon?.weaponType==='bow'?result.additionalArrows:0;
  const coverage=(projectile?result.projectileSpeedPct:0)+(skill.tags.includes('范围')?result.areaOfEffectPct:0);
  const extra=arrows+(projectile?result.additionalProjectiles:0);
  const effectiveMovementSpeed=(1+result.movementSpeed)
    *(1+(result.movementSpeedMorePct||0))-1;
  result.effectiveMovementSpeed=effectiveMovementSpeed;
  result.packLead=packLeadSeconds({movementSpeed:effectiveMovementSpeed,
    lightRadiusPct:result.lightRadiusPct,coverage,extraProjectiles:extra,
    interval:result.interval});
  // Long-run direct damage over the 3- and 5-action cycles. HP, target
  // ailments and temporary effects are reported separately in telemetry.
  if(skill.effects?.distinctSegments)
    result.packExtraMultiplier=(result.packExtraMultiplier||0)+skill.effects.distinctSegments*LOOT_TUNING.spreadShare;
  // Trap/mine panel segments follow the live duration and trap
  // throwing speed (wave frequency), not the static probe: Seismic
  // cascades, Lightning Spire beams and Flamethrower ticks all scale.
  const dynamicHits=(result.trapMode||result.mineMode)
    ?panelSegmentHits(skill,result,support,context):null;
  let sourceHits;
  if(result.mine){
    // Sequence average: prior mines grant extra projectiles, and the
    // mine aura (Icicle crit / Stormblast taken / Pyroclast exposure)
    // averages over the armed mines remaining in the sequence.
    const perThrow=Math.max(1,result.minePerThrow||1);
    const sequence=Math.max(1,Math.min(result.mineLimitTotal||Infinity,
      Math.ceil((result.mineDetonateThreshold||perThrow)/perThrow)*perThrow));
    let hitTotal=0;
    for(let prior=0;prior<sequence;prior++)
      hitTotal+=mineHitCount(result.mine,result.additionalProjectiles,prior);
    sourceHits=hitTotal/sequence;
    const status=result.persistentSkillStatus?.[context?.instance?.id];
    const armedNow=status?.mineCount||0;
    const avgArmed=(sequence+1)/2;
    const auraEffect=1+(result.auraEffectPct||0)
      +(result.mine.mineAuraEffect||0)+(result.mineAuraEffectPct||0);
    if(result.mine.enemyCritChancePct){
      const delta=Math.min(5,result.mine.enemyCritChancePct*auraEffect*avgArmed)
        -Math.min(5,result.mine.enemyCritChancePct*auraEffect*armedNow);
      if(delta&&result.critChance>0){
        const scale=(1+(result.critChancePct||0)+delta)
          /Math.max(.01,1+(result.critChancePct||0));
        result.critChance=Math.min(1,result.critChance*scale);
        result.effectiveCritChance=result.noCrit?0
          :result.critChance*(isAttack?result.hitChance:1);
        result.mineCritChancePct=(result.mineCritChancePct||0)+delta;
      }
    }
    if(result.mine.enemyDamageTakenPct)
      result.mineDamageTakenPct=Math.min(1.5,
        result.mine.enemyDamageTakenPct*auraEffect*avgArmed);
    if(result.mine.fireExposure)
      result.mineFireExposure=-result.mine.fireExposure*auraEffect;
    if(result.mine.addedFireTakenMax){
      const perMine=(result.mine.addedFireTakenMin
        +result.mine.addedFireTakenMax)/2;
      const cap=(result.mine.addedFireTakenLimitMin
        +result.mine.addedFireTakenLimitMax)/2;
      result.mineAddedFireTakenRaw=Math.min(cap,perMine*auraEffect*avgArmed);
      result.mineAddedFireTaken=result.mineAddedFireTakenRaw
        *(nativeBase?.hit||0);
    }
    result.minePanelSequence=sequence;
  }else{
    sourceHits=dynamicHits??Math.max(0,skill.effects?.panelRepeat
      ?? Math.max(1,skill.effects?.repeat||1));
  }
  const repeats=(support.repeatMultipliers||Array(support.repeat).fill(1)).reduce((sum,value)=>sum+value,0)*sourceHits
    +(isAttack?(result.attackRepeatBonus||0):0);
  const critMultiForDps=result.elementalOverload?1:result.critMulti;
  let repeatScale=0;
  for(let n=1;n<=15;n++){
    const third=n%(support.ruthlessPeriod||3)===0;
    // Plume of Pursuit: only the final repeat crits (and always does).
    const crit=result.noCrit?0:(result.plumeFinalRepeatCrit&&skill.tags.includes('法术')
      ?1/Math.max(1,support.repeat||1):result.effectiveCritChance);
    let weight=repeats;
    if(third)weight*=1+(support.ruthless||0);
    repeatScale+=weight*(1+crit*(critMultiForDps-1))/15;
  }
  result.hitDoubleChance=clamp((skill.effects?.doubleDamage||0)+result.doubleDamageChance+
    (skill.tags.includes('法术')?result.spellDoubleDamageChance:0),0,1);
  repeatScale*=1+result.hitDoubleChance;
  if(result.hollowPalmUnencumbered&&skill.tags.includes('近战'))
    result.interval/= (1+(result.hollowPalmMeleeSpeedMore||0))*1.1;
  // Deployment panel expectation (面板口径第7批): trap/mine/totem
  // panel DPS carries the same count, cooldown rate and deployment
  // damage multipliers the real deployments settle with — per-throw
  // count (additional traps/mines, Swift Assembly and chance-extra
  // expectations, native per-throw source count), trap stored-use
  // cooldown as the sustained throw rate, totem limit x totem less,
  // and the Blastchain sequence average over the detonation
  // threshold (1 + per-mine more x (sequence-1)/2). Ancestral Bond
  // zeroes the player's own damage, not the totems'.
  let deployCount=1,deployDamageFactor=1,deployInterval=result.interval,totemPanel=false;
  {
    const assembly=support.assembly;
    const assemblyExpected=assembly
      ?3*(assembly.three||0)+2*(assembly.two||0)+(assembly.one||0):0;
    const extraTriggerExpected=chance=>{
      const c=clamp(chance||0,0,1);let total=0,term=1;
      for(let i=0;i<=10;i++){total+=term;term*=c;}
      return total;
    };
    if(result.trapMode||result.mineMode){
      const nativeKind=skill.tags.includes('陷阱')?'trap'
        :skill.tags.includes('地雷')?'mine':null;
      let baseCount=1;
      if(nativeKind){
        const profile=pobGemDeploymentProfile(skill.id,
          {level:result.gemLevel??context?.instance.level});
        baseCount=Math.max(1,(profile?.countCapacity.sourceStats??[])
          .filter(entry=>entry.status==='present'
            &&/(?:to_throw|to_place|to_summon|per_cast)/i.test(entry.stat))
          .reduce((total,entry)=>total+Math.max(0,Math.floor(entry.value)),0));
      }
      if(result.trapMode){
        const chanceExtra=result.additionalTrapsChance
          ?result.additionalTrapsChance
            *(Math.max(1,result.additionalTrapsMax||1)+1)/2:0;
        deployCount=(baseCount+Math.trunc(result.additionalTraps||0)
          +Math.trunc(support.trap?.additional||0)
          +assemblyExpected+chanceExtra)
          *extraTriggerExpected(result.trapAdditionalTriggerChance);
        // Stored uses refill one per cooldown; sustained throw rate
        // is the slower of throw time and cooldown recovery.
        if(result.cooldown>0)deployInterval=Math.max(deployInterval,result.cooldown);
      }else{
        const chanceExtra=result.additionalMinesChance
          ?result.additionalMinesChance
            *(Math.max(1,result.additionalMinesMax||1)+1)/2:0;
        deployCount=(baseCount-1+result.minePerThrow
          +assemblyExpected+chanceExtra)
          *extraTriggerExpected(result.mineAdditionalDetonationChance);
        const perDetonation=support.mine?.damagePerDetonation||0;
        const doublePerMine=support.mine?.doubleDamagePerMine||0;
        if(perDetonation||doublePerMine){
          const perThrow=Math.max(1,result.minePerThrow);
          const sequence=Math.min(result.mineLimitTotal||Infinity,
            Math.ceil((result.mineDetonateThreshold||perThrow)/perThrow)*perThrow);
          deployDamageFactor*=(1+perDetonation*(sequence-1)/2)
            *highImpactExpectedFactor(doublePerMine,sequence);
        }
      }
    }else{
      const totemInfo=context?totemInfoForContext(context,result):null;
      if(totemInfo){
        totemPanel=true;
        deployCount=Math.max(0,totemInfo.limit);
        deployDamageFactor=totemInfo.damageMultiplier;
        deployInterval=result.interval*totemInfo.intervalScale;
      }else if(isAncestorTotemId(skill.id)){
        totemPanel=true;
        const multiple=context
          ?contextSupportMember(context,[MULTIPLE_TOTEMS_ID]):null;
        deployCount=totemLimitFor(result,{multiple:!!multiple,
          extraLimit:ANCESTRAL_TOTEMS[skill.id].additionalTotemLimit||0});
        deployDamageFactor=multipleTotemsDamageMore(
          multiple ? gemMemberEffectLevel(multiple,result) : 0);
        deployInterval=result.interval
          /(ANCESTRAL_TOTEMS[skill.id].attackSpeedFactor??1)
          /(1+(result.ancestorAttackSpeedMorePct||0));
      }else if(skill.tags.includes('烙印')){
        deployCount=1+Math.floor(result.additionalBrands||0)+(result.runebinder?1:0);
        deployInterval=Math.max(.01,(result.sourceSkillStats?.base_sigil_repeat_frequency_ms??500)/1000
          /(1+(result.brandActivationFrequencyPct||0))/(result.brandActivationMore||1));
      }else if(skill.tags.includes('图腾')
        ||pobGemDeploymentProfile(skill.id)?.deploymentEvidence
          ?.some(entry=>entry.kind==='totem'&&entry.relationship==='direct')){
        totemPanel=true;
        const multiple=context
          ?contextSupportMember(context,[MULTIPLE_TOTEMS_ID]):null;
        deployCount=totemLimitFor(result,{multiple:!!multiple,
          extraLimit:nativeTotemExtraLimit(skill.id)});
        deployDamageFactor=multipleTotemsDamageMore(
          multiple ? gemMemberEffectLevel(multiple,result) : 0);
        const focused=context?focusedBallistaInfo(context,result):null;
        if(focused){
          deployDamageFactor*=focused.damageMore;
          deployInterval=result.interval/focused.attackSpeedMore;
        }
      }else if(context&&pobGemDeploymentProfile(skill.id)?.deploymentEvidence
          ?.some(entry=>entry.kind==='brand'&&entry.relationship==='direct')){
        // Panel counts attached brands activating on the inherent
        // interval; Arcanist Brand's own hit is zero (linked spells
        // settle through the trigger path).
        deployCount=brandAttachedLimit(skill.id,result);
        deployInterval=brandActivationInterval(context,result,support);
      }
    }
  }
  result.deploymentCount=deployCount;
  result.deploymentDamageFactor=deployDamageFactor;
  result.panelInterval=deployInterval;
  // Panel DPS goes through enemy mitigation (面板口径第7批), PoB
  // style: the average hit (crit expectation included, deployment
  // damage factor included, count excluded) settles against the
  // current area's ordinary monster — armour at the real hit size,
  // resistances capped at 75% before penetration, exposure and
  // overwhelm on the same channels outgoing() uses. Conditional
  // taken multipliers (shock, curses on the live enemy) stay out.
  const panelArea=currentArea(s);
  const panelEnemy={isBoss:false,armour:monsterBaseArmour(panelArea.level),
    level:panelArea.level,act:panelArea.act||10,inMap:!!s.activeMap,
    hp:1,maxHp:1,ailments:[]};
  const critExpect=1+(result.elementalOverload||result.noCrit?0
    :result.effectiveCritChance)*(critMultiForDps-1);
  // Panel conditions: Damage on Full Life counts while life is full
  // (or counted as full), Hypothermia while the live enemy is chilled,
  // Fist of War at its steady-state boosted share of attacks.
  const panelConditionFactor=sharedPanelConditionFactor(support,{
    fullLife:s.playerHp>=result.maxHp||result.countAsFullLife,
    chilled:s.enemy?.chillTime>0,
    fistShare:result.fistPanelShare,repeats});
  result.panelConditionFactor=panelConditionFactor;
  if(support.fullLifeMore!==1)
    result.panelFullLifeActive=Boolean(s.playerHp>=result.maxHp||result.countAsFullLife);
  if(support.chilledMore&&support.chilledMore!==1)
    result.panelChilledActive=Boolean(s.enemy?.chillTime>0);
  const avgHitRaw=result.typedDamage*result.skillMultiplier*skill.power
    *panelConditionFactor*commonHitFactor(result,support)
    *deployDamageFactor*critExpect*(1+result.hitDoubleChance);
  const partsTotal=Object.values(result.damageParts)
    .reduce((sum,value)=>sum+Math.max(0,value||0),0);
  const panelHitParts=Object.fromEntries(Object.entries(result.damageParts)
    .map(([type,value])=>[type,partsTotal>0
      ?avgHitRaw*Math.max(0,value||0)/partsTotal:0]));
  const panelPenetration={
    fire:result.ignoreFireResistance?0:(result.elementalPenetration||0)+(result.firePenetration||0),
    cold:result.ignoreColdResistance?0:(result.elementalPenetration||0)+(result.coldPenetration||0),
    lightning:result.ignoreLightningResistance?0:(result.elementalPenetration||0)+(result.lightningPenetration||0),
    chaos:result.ignoreChaosResistance?0:(result.chaosPenetration||0)};
  const panelMitigated=measureHit({damageParts:panelHitParts,
    defenses:enemyDefense(s,panelEnemy,result,0,true),
    penetration:panelPenetration});
  result.enemyMitigationFactor=avgHitRaw>0?panelMitigated.total/avgHitRaw:1;
  result.averageHit=round(panelMitigated.total*(1+(result.enemyDamageTakenPct||0)));
  result.panelHitRaw=avgHitRaw;
  result.panelHitParts=panelHitParts;
  const dotDefenses=enemyDefense(s,panelEnemy,result,0,false);
  result.dotMitigation=Object.fromEntries(
    ['physical','fire','cold','lightning','chaos'].map(type=>[type,
      measureHit({damageParts:{[type]:1},defenses:dotDefenses,mode:'dot'}).total]));
  // Pyroclast added fire taken settles per hit through fire
  // resistance and increased-taken, same as outgoing().
  const mineFlatPanel=(result.mineAddedFireTaken||0)
    *result.dotMitigation.fire*(1+(result.enemyDamageTakenPct||0));
  if(mineFlatPanel>0)result.averageHit=round(result.averageHit+mineFlatPanel);
  const panelActive=layout.mainActive
    &&(s.equipment.weapon||result.hollowPalmUnencumbered)
    &&(!result.ancestralBond||totemPanel);
  // Panel DPS is the Vaal version's number; label it soul-gated so
  // surfaces never present it as permanent DPS (2026-12-31 decision).
  const vaalBaseId=vaalBaseSkillId(skill.id);
  result.vaalSoulGate=vaalBaseId&&context?.instance?{
    baseId:vaalBaseId,baseName:skillForId(vaalBaseId)?.name||vaalBaseId,
    soulCost:vaalSoulCost(s,context.instance.id)}:null;
  // Shockwave panel expectation: sustained triggers refill once per
  // second, so the triggered hit's share of hit DPS is its base-
  // damage ratio times min(1, 1/hitsPerSecond) at 100% chance.
  let shockwavePanelFactor=1;
  if(support.trigger?.shockwave&&skill.tags.includes('近战')){
    const grant=(support.grantedEffects||[])
      .find(entry=>['SupportShockwave','SupportVoidShockwave'].includes(entry.supportEffectId));
    const level=Math.max(1,grant?.level||20);
    const ratio=(1.6+(level-1)/19)/Math.max(.01,result.weaponMultiplier||1);
    const hitsPerSecond=repeats*deployCount/Math.max(.001,deployInterval);
    shockwavePanelFactor=1+ratio*Math.min(
      Math.min(1,support.trigger.shockwave),
      1/Math.max(.001,hitsPerSecond*Math.max(.001,result.hitChance)));
    result.shockwavePanelFactor=shockwavePanelFactor;
  }
  result.dps=panelActive?round(result.typedDamage*panelConditionFactor*(1+(result.enemyDamageTakenPct||0))*result.skillMultiplier*skill.power*repeatScale*commonHitFactor(result,support)*deployCount*deployDamageFactor*result.enemyMitigationFactor/Math.max(.001,deployInterval)*result.hitChance*shockwavePanelFactor):0;
  // Panel assumptions follow the original PoB config caliber
  // (2026-12-31 decision) and are labelled, never silent:
  // conditional skills read as condition-satisfied, Herald of
  // Agony at maximum Virulence, channelling as cycle average.
  result.panelAssumptions=[
    ...(skill.id==='pob-discharge'?['三色球按默认上限 3/3/3'] : []),
    ...(['pob-lightning-conduit','pob-galvanic-field'].includes(skill.id)
      ?['敌人感电 20%'] : []),
    ...(skill.id==='pob-hexblast'?['敌人带咒术'] : []),
    ...(skill.id==='herald-of-agony'?['满毒性'] : []),
    ...(skill.effects?.panelCycleTicks?['引导循环平均'] : []),
  ];
  if(panelActive&&mineFlatPanel>0&&!isMinion)
    result.dps=round(result.dps+mineFlatPanel*repeats*deployCount
      /Math.max(.001,deployInterval)*result.hitChance);
  if(panelActive&&skill.id==='pob-vaal-double-strike'){
    // Phantom expectation under the soul-gated panel assumption:
    // one phantom per cast, 6s duration, cap 8, attacking at the
    // skill interval for the average hit.
    const phantoms=Math.min(8,6/Math.max(.1,deployInterval));
    result.dps=round(result.dps+phantoms*result.averageHit
      /Math.max(.1,result.interval||.5)*result.hitChance);
    result.phantomPanelCount=phantoms;
  }
  // Corpse-explosion panel DPS (Desecrate-gated corpses): the corpse
  // segment's fixed fire hit is a fraction of an ordinary monster's
  // life at the current area, scaled by fire/area/generic/elemental
  // increased and support more, settled through fire mitigation at
  // the cast rate. Offline reads result.dps, so panel/live/offline
  // share the gated-corpse number. Cremation's geyser cadence is
  // priced as one explosion per cast (its projectile DPS rides the
  // hit line above).
  {
    const permillage=result.sourceSkillStats
      ?.corpse_explosion_monster_life_permillage_fire;
    if(panelActive&&permillage>0&&hasDesecrateGem(s)){
      const corpseLife=monsterStats(panelArea,false,
        s.activeMap?0:s.riftTier).maxHp*(1+(result.corpseLifePct||0));
      const corpsesPerCast=result.sourceSkillStats
        ?.volatile_dead_base_number_of_corpses_to_consume??1;
      const extraChance=(result.sourceSkillStats
        ?.['detonate_dead_%_chance_to_detonate_additional_corpse']??0)/100;
      const explosion=corpseLife*permillage/1000
        *(corpsesPerCast+extraChance)
        *(1+(result.damagePct||0)+(result.firePct||0)
          +(result.areaPct||0)+(result.elementalDamagePct||0))
        *support.hitMore*deployCount*deployDamageFactor
        *(result.dotMitigation?.fire??1)
        *(1+(result.enemyDamageTakenPct||0));
      result.corpseExplosionDps=round(
        explosion/Math.max(.001,deployInterval));
      result.dps+=result.corpseExplosionDps;
    }
  }
  if(isMinion&&result.minionSpec){
    // Summon panel DPS is the minion army's own DPS at full capacity
    // (same spawn/action/damage formulas as live combat), settled
    // against the panel enemy with minion penetration isolation --
    // not the player's cast hit. Offline reads result.dps, so panel,
    // live and offline share this number.
    const estimate=minionPanelEstimate(s,result,panelEnemy);
    if(estimate){
      const minionPanelStats={...result,overwhelmPct:result.minionOverwhelmPct||0,
        elementalPenetration:0,firePenetration:0,coldPenetration:0,
        lightningPenetration:0,chaosPenetration:0,
        ignoreFireResistance:0,ignoreColdResistance:0,
        ignoreLightningResistance:0,ignoreChaosResistance:0};
      const mitigated=measureHit({damageParts:estimate.hitParts,
        defenses:enemyDefense(s,panelEnemy,minionPanelStats,0,true),
        penetration:{fire:0,cold:0,lightning:0,chaos:0}});
      const factor=estimate.averageHit>0?mitigated.total/estimate.averageHit:1;
      result.minionPanel=estimate;
      result.enemyMitigationFactor=factor;
      result.averageHit=round(mitigated.total*(1+(result.enemyDamageTakenPct||0)));
      result.panelHitRaw=estimate.averageHit;
      result.panelHitParts=estimate.hitParts;
      result.deploymentCount=estimate.unitCount;
      // Summon panel multiplies the same condition factor as the
      // ordinary panel (2026-12-31 decision).
      result.dps=panelActive?round(estimate.dps*factor
        *(result.panelConditionFactor??1)
        *(1+(result.enemyDamageTakenPct||0))):0;
    }
  }
  // PoB Total DoT DPS / Combined DPS (CalcOffence): expected steady-state
  // damage over time from every source the main skill applies — poison
  // (single rate x stacks, stacks = hitChance x chance x duration x hit
  // rate), bleed/ignite (same stacks capped at the active limit), the
  // skill's native DoT (Essence Drain, caustic ground, ...; stacking
  // policies scale by uptime stacks), and Decay support. Rates/chances/
  // durations are the same fields applyHitEffects settles with; crit
  // ailments carry the 1.5x base expected over crit chance. Panel only:
  // result.dps keeps its hit-only meaning for offline/forecast callers.
  {
    const fx=skill.effects||{},active=result.dps>0||panelActive;
    // Deployment count and cooldown rate scale ailment application
    // exactly as they scale hits; the deployment damage factor
    // (totem less, Blastchain average) scales the rates, and each
    // DoT type settles through enemy resistance like outgoing().
    const hitsPerSecond=repeats*deployCount/Math.max(.001,deployInterval||1);
    // Cruelty steady state: after the first hit the buff is up, so
    // panel DoT carries the expected magnitude from the panel hit
    // against an ordinary monster of the area (combat formula),
    // unless the live buff already multiplied ailmentRates above.
    const hitsPerSecondForDot=repeats*deployCount/Math.max(.001,deployInterval||1);
    let panelCrueltyMore=1;
    if(support.crueltyOnHit&&!result.crueltyMore){
      const maxAilmentScale=Math.max(1,support.fullLifeMore||1,
        1+(support.ruthless||0),support.fist?.damageMore||1);
      const magnitude=Math.min(.4,5/6*Math.pow(
        Math.max(0,(result.triggerBase||0)*maxAilmentScale)
        /Math.max(1,monsterStats(panelArea,false,
          s.activeMap?0:s.riftTier,!!s.activeMap).maxHp),.2)
        *(1+(support.crueltyEffectPct||0)));
      const uptime=Math.min(1,(support.crueltyDurationMs||4000)/1000
        *hitsPerSecondForDot*Math.max(0,result.hitChance));
      panelCrueltyMore=1+magnitude*uptime;
    }
    result.panelCrueltyMore=panelCrueltyMore;
    const ruthlessPeriod=support.ruthlessPeriod||0;
    const ruthlessDotFactor=ruthlessPeriod
      ?1+(support.ruthless||0)/ruthlessPeriod:1;
    const ruthlessBleedFactor=ruthlessPeriod
      ?1+((1+(support.ruthless||0))*(1+(support.ruthlessAilment||0))-1)
        /ruthlessPeriod:1;
    result.ruthlessDotFactor=ruthlessDotFactor;
    result.ruthlessBleedFactor=ruthlessBleedFactor;
    const fistDotFactor=support.fist?.damageMore>1
      ?1+(support.fist.damageMore-1)*(result.fistPanelShare||1):1;
    result.fistDotFactor=fistDotFactor;
    const fistPanelFactor=support.fist?.damageMore>1
      ?1+(support.fist.damageMore-1)*(result.fistPanelShare||1)
        /Math.max(1,repeats):1;
    const dotScale=deployDamageFactor*(panelConditionFactor/fistPanelFactor)*(1+(result.enemyDamageTakenPct||0))*panelCrueltyMore;
    const critEff=result.elementalOverload||result.noCrit?0:result.effectiveCritChance;
    const critScale=1+.5*critEff;
    const ailDur=support.ailmentDuration||1;
    const stacks=(chance,duration)=>result.hitChance*clamp(chance,0,1)*Math.max(0,duration)*hitsPerSecond;
    const parts={poison:0,bleed:0,ignite:0,native:0,decay:0,ground:0};
    // Permanent desecrated ground: flat chaos rate scaled by global
    // increased damage (damage/chaos/DoT pools), mitigated like other
    // chaos DoTs. Independent of the active skill, so it settles even
    // when the panel skill itself deals no damage.
    if(result.desecratedGroundDotBase>0){
      result.desecratedGroundDotPerSecond=result.desecratedGroundDotBase
        *(1+(result.baseDamagePct||0)+(result.chaosPct||0)+(result.dotPct||0));
      parts.ground=result.desecratedGroundDotPerSecond*dotScale
        *(result.dotMitigation.chaos??1);
      result.groundDotDps=parts.ground;
    }
    if(active&&!isMinion){
      if(!support.brutality&&result.ailmentRates.poison>0
        &&ailmentEligibleAmount(result,'poison',result.damageParts)>0){
        // PoB CalcOffence poison model: chance splits into on-hit
        // and on-crit (dagger crits always poison), weighted by
        // effective crit chance; the crit portion also carries the
        // 1.5x ailment-from-crit rate. Stacks = hitChance * chance *
        // additional * duration * hitSpeed (stacks()).
        const chanceOnHit=clamp((fx.poisonChance||0)+(support.poisonChance||0)
          +result.poisonChance,0,1);
        const daggerCrit=result.daggerCritPoison&&isAttack
          &&['dagger','rune_dagger'].includes(weapon?.weaponType);
        const chanceOnCrit=daggerCrit?1:chanceOnHit;
        const duration=(fx.poisonDuration??2)*ailDur
          *(1+result.poisonDurationPct+(result.ailmentDurationPct||0))
          *(1-(result.poisonDurationLessPct||0))/(1+result.poisonFaster)
          /(1+(result.curseAilmentFaster||0));
        const additional=1+Math.floor(result.additionalPoisons||0)
          +clamp(result.additionalPoisonChance||0,0,1);
        const weightedChance=chanceOnHit*(1-critEff)+chanceOnCrit*critEff;
        let count=stacks(weightedChance,duration)*additional;
        // PoB stack cap: ceil(limit/additional)*additional (a hit
        // that crosses the limit still applies its full stack group).
        if(result.cannotPoisonAtStacks)
          count=Math.min(count,
            Math.ceil(result.cannotPoisonAtStacks/additional)*additional);
        const critRateShare=weightedChance>0
          ?(chanceOnHit*(1-critEff)+chanceOnCrit*critEff*1.5)/weightedChance:1;
        parts.poison=result.ailmentRates.poison*(1+(result.curseAilmentFaster||0))*critRateShare*count*dotScale*result.dotMitigation.chaos;
      }
      if(isAttack&&result.ailmentRates.bleed>0){
        const chance=(fx.bleedChance||0)+(support.bleedChance||0)+result.bleedChance
          +(result.bleedChanceOnCrit||0)*critEff;
        const duration=(fx.bleedDuration??5)*ailDur
          *(1+result.bleedDurationPct+(result.ailmentDurationPct||0))
          *(1-(result.bleedDurationLessPct||0))/(1+result.bleedFaster)
          /(1+(result.curseAilmentFaster||0));
        parts.bleed=result.ailmentRates.bleed*(1+(result.curseAilmentFaster||0))*critScale*(result.crimsonDance?.5:1)
          *Math.min(stacks(chance,duration),result.crimsonDance?8:1)
          *dotScale*result.dotMitigation.physical;
      }
      if(!support.elementalFocus&&!support.brutality&&!support.voidManip
        &&!result.secretsOfSuffering&&result.ailmentRates.ignite>0
        &&ailmentEligibleAmount(result,'ignite',result.damageParts)>0){
        const nativeIgnite=(result.sourceSkillStats?.['base_chance_to_ignite_%']??0)/100;
        const roll=clamp((fx.igniteChance??nativeIgnite)+(support.igniteChance||0)+result.igniteChance,0,1);
        const chance=1-(1-critEff)*(1-roll);
        const duration=igniteBaseDuration(result)*ailDur
          *(1+result.igniteDurationPct+result.elementalAilmentDurationPct+(result.ailmentDurationPct||0))
          *(1-(result.igniteDurationLessPct||0))/(1+result.igniteFaster)
          /(1+(result.curseAilmentFaster||0));
        const cap=(result.voraciousFlame?2:1)+(result.additionalIgnites||0);
        const igniteCritScale=chance>0
          ?(roll*(1-critEff)+critEff*1.5)/chance:1;
        parts.ignite=result.ailmentRates.ignite*(1+(result.curseAilmentFaster||0))*igniteCritScale
          *Math.min(stacks(chance,duration),cap)
          *dotScale*result.dotMitigation.fire;
      }
      if(result.nativeDotRate>0){
        const native=fx.nativeDot;
        parts.native=(native?.repeatPolicy==='stacking'
          ?result.nativeDotRate*Math.min(native.maxStacks||Infinity,
            hitsPerSecond*Math.max(0,result.nativeDotDuration))
          :result.nativeDotRate*(result.nativeDotPanelStageFactor||1))*dotScale
          *(result.dotMitigation[native?.type||'chaos']??1);
      }
      if(result.decayRate>0)parts.decay=result.decayRate*dotScale*result.dotMitigation.chaos;
    }
    parts.poison*=ruthlessDotFactor*fistDotFactor;
    parts.bleed*=ruthlessBleedFactor*fistDotFactor;
    parts.ignite*=ruthlessDotFactor*fistDotFactor;
    result.dotDpsParts=Object.fromEntries(Object.entries(parts)
      .map(([k,v])=>[k,round(Math.max(0,v))]));
    result.dotDps=round(Object.values(result.dotDpsParts).reduce((a,v)=>a+v,0));
    result.combinedDps=round(result.dps+result.dotDps);
  }
  // Tempest Shield block-trigger expectation joins combined DPS (and
  // the offline model reads triggerDps beside dps), so panel, live
  // block procs and offline share one caliber. Skipped inside the
  // Tempest context itself to avoid recursion.
  result.triggerDps=0;
  if(skill.id!=='pob-tempest-shield'){
    const expected=tempestShieldExpectedDps(s,result);
    if(expected&&expected.dps>0){
      result.tempestShieldHit=round(expected.hit);
      result.tempestShieldBlocksPerSecond=expected.blocksPerSecond;
      result.triggerDps=round(expected.dps);
      result.combinedDps=round(result.combinedDps+result.triggerDps);
    }
  }
  const armourForReduction=result.armor*(result.imbalancedGuard?2:1)
    *(result.defendArmour120NotLowEs&&result.barrierMax>0&&s.barrier>result.barrierMax*.5?1.2:1);
  result.armourForReduction=armourForReduction;
  result.additionalPhysicalReduction=result.physicalReduction+.04*chargeCounts.endurance;
  // Panel estimate against a same-level monster hit; real hits use
  // Armour/(Armour+5*hit) per hit in mitigation.
  const typicalHit=Math.max(1,monsterBaseDamage(s.level));
  result.reduction=clamp(armourForReduction/(armourForReduction+5*typicalHit)
    +result.additionalPhysicalReduction,0,result.imbalancedGuard?.5:.9);
  // Stamp last: the signature reads final panel values (low/full life
  // and mana, uncapped resistances), so stamping mid-calculation made
  // it mismatch forever and needsRefresh recomputed stats every check.
  result.specialRulesSignature=specialRulesSignature(s,result);
  result.pantheonSignature=pantheonSignature(s,result);
  // Same reason: clusterMiscSignature reads barrierMax/area/bow fields
  // that are only final here; the mid-calculation stamp at the cluster
  // fold mismatched forever (barrier>half), disabling the stats cache.
  result.clusterMiscSignature=clusterMiscSignature(s,result);
  // uniqueLifeChecks is stamped mid-calculation (first life-gated
  // unique line) before countAsLowLife/countAsFullLife and final
  // maxHp settle; re-stamp with final values so needsRefresh compares
  // like with like instead of refreshing forever. Line gating above
  // already used the mid-calculation stamp, panel unchanged.
  if(result.uniqueLifeChecks)result.uniqueLifeChecks={
    low:Boolean(result.onLowLife)||Boolean(result.countAsLowLife),
    full:s.playerHp>=result.maxHp||Boolean(result.countAsFullLife)};
  result.uniqueSignaturesRelevant=hasUniqueSource(s);
  result.uniqueCondSignature=result.uniqueSignaturesRelevant
    ?uniqueConditionSignature(s,result):'';
  return result;
}
setEquipmentStatsResolver(getStats);
// PoE 3.19: base table by monster level; map layer (and additive map
// boss life layer) only inside maps. Rarity layer applied separately
// in applyMonsterRarity. Rift/expedition keep their own scaling on top.
export function monsterStats(zone,isBoss=false,riftTier=0,inMap=false){
  const l=zone.level;
  const rift=zone.id===FINAL_ZONE&&!inMap?clamp(riftTier,0,30):0;
  const lifePct=inMap?mapLifePct(l)+(isBoss?mapBossLifePct(l):0):0;
  const dmgPct=inMap?mapDamagePct(l):0;
  return {maxHp:Math.round(monsterBaseLife(l)*(1+lifePct/100)*Math.pow(1.075,rift)),
    damage:round(monsterBaseDamage(l)*(1+dmgPct/100)*Math.pow(1.035,rift)),
    armour:monsterBaseArmour(l),evasion:monsterBaseEvasion(l),
    accuracy:monsterBaseAccuracy(l),level:l,act:zone.act||10,inMap:!!inMap,
    interval:1/1.2};
}
// 迷宫/古灵「打得过」判定（用户定版：选迷宫、打得过给奖励，不点选
// 领奖；阈值 2026-12-30 拍板按中间值先做，之后按手感调）：
// 击杀耗时 <= 180 秒、单次击中 < 90% 最大生命、持续承伤不超过
// 回复+血池/耗时（sustain 本身，不再放宽 1.5 倍）。
export const LABYRINTH_READY_LIMITS={killSeconds:180,hitFraction:.9,sustainFactor:1};
// Panel DPS settles against an ordinary monster; a boss carries
// higher base resistances, so boss-facing estimates (offline boss
// leg, labyrinth readiness) scale it by the boss/normal mitigation
// ratio of the same average hit.
export function panelBossMitigationRatio(s,stats,zone=currentArea(s),inMap=!!s.activeMap){
  if(!stats?.panelHitParts||!(stats.panelHitRaw>0)
    ||!(stats.enemyMitigationFactor>0))return 1;
  const boss={isBoss:true,armour:monsterBaseArmour(zone.level),
    level:zone.level,act:zone.act||10,inMap,hp:1,maxHp:1,ailments:[]};
  const penetration={
    fire:stats.ignoreFireResistance?0:(stats.elementalPenetration||0)+(stats.firePenetration||0),
    cold:stats.ignoreColdResistance?0:(stats.elementalPenetration||0)+(stats.coldPenetration||0),
    lightning:stats.ignoreLightningResistance?0:(stats.elementalPenetration||0)+(stats.lightningPenetration||0),
    chaos:stats.ignoreChaosResistance?0:(stats.chaosPenetration||0)};
  const mitigated=measureHit({damageParts:stats.panelHitParts,
    defenses:enemyDefense(s,boss,stats,0,true),penetration});
  return clamp((mitigated.total/stats.panelHitRaw)
    /stats.enemyMitigationFactor,0,2);
}
export function labyrinthReady(s,tier){
  const stats=getStats(s);
  const boss=monsterStats({level:tier.areaLevel,act:10},true);
  const bossHp=boss.maxHp;
  const dps=Math.max(1,(stats.dps||0)
    *panelBossMitigationRatio(s,stats,{level:tier.areaLevel,act:10},false));
  const killSeconds=bossHp/dps;
  const hit=boss.damage*(1-(stats.reduction||0))*(1-(stats.evasion||0)*.5);
  const incomingDps=hit/boss.interval;
  const sustain=(stats.regen||0)+stats.maxHp/Math.max(1,killSeconds)+stats.maxHp/3;
  return {ready:killSeconds<=LABYRINTH_READY_LIMITS.killSeconds&&hit<stats.maxHp*LABYRINTH_READY_LIMITS.hitFraction&&incomingDps<=sustain*LABYRINTH_READY_LIMITS.sustainFactor,
    killSeconds:Math.round(killSeconds),bossHp,hit:Math.round(hit)};
}
function spawnEnemy(s,player){
  const zone=currentArea(s),run=s.expedition?.run;
  const bossEvery=LOOT_TUNING.bossEvery;
  const isBoss=run?run.kills===bossEvery.expedition-1:s.activeMap?s.activeMap.kills===bossEvery.map-1:(s.zoneKills[s.zoneId]+1)%(s.riftTier>0?bossEvery.rift:bossEvery.campaign)===0;
  const stats=monsterStats(zone,isBoss,s.activeMap?0:s.riftTier,!!s.activeMap),mods=mapBonuses(s);
  // Map channels: monster life is "more", damage/speed increased;
  // boss lines multiply on top for the boss only. Buffered adds an
  // energy-shield pool worth a share of life (pack-pool abstraction).
  stats.maxHp=Math.round(stats.maxHp*mods.hp*(isBoss?mods.bossHp:1)*(1+mods.esFromLife));
  stats.damage*=mods.damage*(isBoss?mods.bossDamage:1);
  stats.interval/=(1+mods.speed+(isBoss?mods.bossSpeed:0))*(1+mods.moveSpeed*.5);
  if(isBoss&&mods.twinned)stats.interval/=2;
  let rolled=rollMonsterRarity(()=>random(s),{isBoss,quantity:mods.quantity,level:zone.level,
    magicMore:mods.magicPacksMore,rareIncreased:mods.rarePacksIncreased,
    bloodlines:mods.bloodlines,nemesis:mods.nemesis});
  // Anarchic: two rogue exiles per map, spread through the run as
  // rare encounters (original: extra exiles spawn in the area).
  const exileAt=s.activeMap&&mods.rogueExiles>0&&!isBoss
    &&[13,26].slice(0,mods.rogueExiles).includes(s.activeMap.kills);
  if(exileAt&&rolled.rarity!=='rare')
    rolled={rarity:'rare',mods:rolled.mods.length?rolled.mods:[]};
  if(isBoss&&mods.possessedBoss){
    // Enthralled: reuse the torment possession modifiers already in
    // the league system (hp/damage/quantity/rarity).
    stats.maxHp=Math.round(stats.maxHp*1.2);stats.damage*=1.1;
  }
  const scalePack=n=>{const exact=n*(1+mods.packSize);
    return Math.floor(exact)+(random(s)<exact%1?1:0);};
  const baseHp=stats.maxHp,baseDamage=stats.damage;
  applyMonsterRarity(stats,rolled,zone.level);
  // 怪群抽象：普通/魔法整群一个血量池；稀有=主怪（先打）+随从池；
  // 首领单体。成员血量=单怪基础×memberHpFactor（魔法再乘生命倍率）。
  const packContext=run?'expedition':s.activeMap?'map':s.riftTier>0?'rift':'campaign';
  let pack,hp,maxHp;
  if(isBoss){
    const twins=mods.twinned?2:1;
    pack={size:twins,alive:twins,memberHp:stats.maxHp,minionHp:0,minionMaxHp:0,leaderAlive:true,
      phase:'leader',looted:0,summary:{equip:0,currency:0}};
    hp=maxHp=stats.maxHp*twins;
  }else if(rolled.rarity==='rare'){
    const [lo,hi]=LOOT_TUNING.packSize[packContext].rare;
    const minions=scalePack(lo+Math.floor(random(s)*(hi-lo+1)));
    const memberHp=Math.max(1,Math.round(baseHp*LOOT_TUNING.memberHpFactor));
    pack={size:minions+1,alive:minions+1,memberHp,minionHp:memberHp*minions,
      minionMaxHp:memberHp*minions,leaderAlive:true,phase:'leader',looted:0,
      summary:{equip:0,currency:0}};
    hp=maxHp=stats.maxHp;
  }else{
    const [lo,hi]=LOOT_TUNING.packSize[packContext][rolled.rarity];
    const size=Math.max(1,scalePack(lo+Math.floor(random(s)*(hi-lo+1))));
    const memberHp=Math.max(1,Math.round(stats.maxHp*LOOT_TUNING.memberHpFactor));
    pack={size,alive:size,memberHp,minionHp:0,minionMaxHp:0,leaderAlive:false,
      phase:'pool',looted:0,summary:{equip:0,currency:0}};
    hp=maxHp=memberHp*size;
  }
  pack.lastHp=hp;
  const enemyName=isBoss?(zone.boss||`${zone.name}首领`):exileAt?'流亡者':pick(s,zone.monsters);
  const sourceTag=classifyEnemySource(enemyName);
  s.enemy={...stats,name:enemyName,sourceKind:sourceTag.kind,sourceProjectileShare:sourceTag.projectileShare,hp,maxHp,isBoss,rarity:rolled.rarity,monsterMods:rolled.mods,actions:0,ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0,intimidateUntil:(s.intimidateNextUntil>s.elapsed?s.intimidateNextUntil:0),onslaughtUntil:(s.enemyOnslaughtNextUntil>s.elapsed?s.enemyOnslaughtNextUntil:0),chaoticMightUntil:(s.enemyChaoticMightNextUntil>s.elapsed?s.enemyChaoticMightNextUntil:0),blindUntil:0,blindEvasionReduction:0,startedAt:s.elapsed,distance:isBoss?40:30,pack,packSize:pack.alive,rareCount:isBoss||rolled.rarity==='rare'?1:0,mapCharges:{frenzy:0,power:0,endurance:0},mapChargeGain:{...mods.enemyChargeGain},inhabited:mods.inhabited||null,totemPack:!!mods.totemPacks,possessedBoss:!!(isBoss&&mods.possessedBoss),cannotTaunt:!!mods.cannotTaunt,rogueExile:!!exileAt,directDamage:0,dotDamage:0,cullDamage:0};s.attackTimer=0;s.enemyTimer=.4;
  if(mods.inhabited==='ghost'||mods.inhabited==='undead')s.enemy.sourceKind='ghost';
  else if(mods.inhabited==='animal')s.enemy.sourceKind='animal';
  else if(mods.inhabited==='ranged')s.enemy.sourceProjectileShare=1;
  if(s.enemy.possessedBoss)s.enemy.leagueModifiers=
    {quantityBonus:.15,rarityBonus:.35};
  if(exileAt)s.enemy.leagueModifiers={quantityBonus:.5,rarityBonus:.5};
  if(rolled.rarity==='rare')addLog(s,'boss',`稀有敌人 ${monsterDisplayName(s.enemy)} 出现了。`);
  resetEncounterActions(s);
  uniqueSystemsOnEnemySpawn(s,player);
  setDeploymentTarget(s.deployments,s.enemy.startedAt);
  if(!isBoss&&player.packLead>0){
    // Carry fractional ticks across packs, so even small speed rolls matter.
    s.clearProgress+=player.packLead;
    s.attackTimer=Math.floor(s.clearProgress*4)/4;
    s.clearProgress-=s.attackTimer;
  }
  if(s.smokeCloudUntil>s.elapsed)s.enemy.blindUntil=Math.max(s.enemy.blindUntil||0,s.smokeCloudUntil);
  // Infernal Cry ash covers the pack while the cry buff lives (the
  // fire-taken line already applies globally through stats), so a
  // fresh pack inside the buff window explodes on death and triggers
  // Combust like the pack present at cast time.
  for(const effect of liveActiveEffects(s)){
    if(effect.definitionId!=='pob-infernal-cry')continue;
    const resolved=resolveActiveEffect(effect.definitionId,effect.level,
      effect.quality,{power:effect.power??(isBoss?20:10)});
    s.enemy.ashUntil=Math.max(s.enemy.ashUntil||0,effect.until);
    s.enemy.infernalAshUntil=effect.until;
    s.enemy.ashFireTakenPct=resolved?.stats.enemyAshFireTakenPct??0;
  }
  // Permanent chilled ground: every new pack starts chilled.
  if(player.enemyChilledGround){
    s.enemy.chill=Math.max(s.enemy.chill||0,groundChillMagnitude(player,s.enemy));
    s.enemy.chillTime=Math.max(s.enemy.chillTime||0,1);
  }
  // Focal Point mark transfer settles on the next enemy.
  if(s.pendingMarkTransfer){
    const {id,entry}=s.pendingMarkTransfer;
    s.pendingMarkTransfer=null;
    if(entry.until>s.elapsed){
      s.enemy.curseGems??={};
      s.enemy.curseGems[id]=entry;
    }
  }
  if(!isBoss&&s.flaskIgniteSpreadRate>0){addAilment(s.enemy,'ignite',s.flaskIgniteSpreadRate,4);s.flaskIgniteSpreadRate=0;}
  if(!isBoss&&s.flaskShockSpread){
    const {origin,shockTime}=s.flaskShockSpread;
    s.enemy.shock=monsterShockMagnitude(s.enemy,origin.base,origin.increased,origin.cap,origin.more);
    s.enemy.shockTime=Math.max(s.enemy.shockTime||0,shockTime);s.flaskShockSpread=null;
  }
  if(!isBoss&&(s.pendingExplosion||s.pendingExplosions?.length)){
    // Explosions from the killed enemy settle on the enemy now facing the
    // player (single-target model), each in its own damage channel.
    const pendings=[s.pendingExplosion,...(s.pendingExplosions||[])].filter(Boolean);
    s.pendingExplosion=null;s.pendingExplosions=[];
    for(const pending of pendings){
      if(s.enemy.hp<=0)break;
      const dealt=Math.min(s.enemy.hp,outgoing(s,s.enemy,pending.amount,{[pending.type]:1},undefined,player));
      s.enemy.hp=Math.max(0,s.enemy.hp-dealt);
      recordEnemyDamage(s.enemy,'direct',dealt,undefined,s.elapsed,undefined,s);
    }
  }else if(isBoss){s.pendingExplosion=null;s.pendingExplosions=[];}
  if(!isBoss&&s.pendingMarkHits?.length){
    // Mark ring triggers from the kill settle on the next enemy; the
    // Volatile Anomaly's Vortex then ticks as a cold native DoT on
    // chilled ground for its 4s secondary duration.
    const pendings=s.pendingMarkHits;s.pendingMarkHits=[];
    for(const pending of pendings){
      if(s.enemy.hp<=0)break;
      const dealt=Math.min(s.enemy.hp,
        outgoing(s,s.enemy,pending.amount,pending.parts,undefined,player));
      s.enemy.hp=Math.max(0,s.enemy.hp-dealt);
      recordEnemyDamage(s.enemy,'direct',dealt,undefined,s.elapsed,undefined,s);
      if(pending.dotRate>0&&s.enemy.hp>0){
        addAilment(s.enemy,'native-dot',pending.dotRate,pending.dotDuration||4,{
          damageType:'cold',repeatPolicy:'stacking',
          sourceActionId:'volatile-anomaly',maxStacks:10});
        const chill=monsterAilmentMagnitude(s.enemy,'chill',pending.chill||.1,
          (player.nonDamagingAilmentEffect||0)+(player.chillEffectPct||0),.3);
        s.enemy.chill=Math.max(s.enemy.chill||0,chill);
        s.enemy.chillTime=Math.max(s.enemy.chillTime||0,pending.dotDuration||4);
      }
    }
  }else if(isBoss){s.pendingMarkHits=[];}
  { // B6 ailment spread from the kill settles on the next pack.
    const u=s.uniqueStates;
    if(u&&s.enemy.hp>0){
      if(u.pendingIgniteRate>0){addAilment(s.enemy,'ignite',u.pendingIgniteRate,4);u.pendingIgniteRate=0;}
      if(u.pendingBurnRate>0){addAilment(s.enemy,'burn',u.pendingBurnRate,4);u.pendingBurnRate=0;}
      if(u.pendingPoisonRate>0){addAilment(s.enemy,'poison',u.pendingPoisonRate,2);u.pendingPoisonRate=0;}
      if(u.pendingShock){s.enemy.shockTime=Math.max(s.enemy.shockTime||0,2);
        s.enemy.shock=monsterShockMagnitude(s.enemy,.2);u.pendingShock=0;}
    }
  }
  const hunt=isBoss&&targetBoss(s);
  if(hunt){const e=s.enemy;e.huntId=hunt.id;e.name=hunt.boss;e.hp=e.maxHp=Math.round(e.maxHp*1.5);e.damage*=1.15;if(e.pack)e.pack.lastHp=e.hp;}
  startLeagueEncounter(s,s.enemy,zone);
  if(isBoss)addLog(s,'boss',`${s.enemy.name} 出现了。灰雾中的最后一道阻碍。`);
}
// Wearable frequency is shared online/offline; fast farming must not fill a bag in minutes.
export const DROP_RULES={equipment:LOOT_TUNING.memberEquipmentRate,bossEquipment:LOOT_TUNING.bossEquipmentRate,
  rare:LOOT_TUNING.rareShareBase,magic:LOOT_TUNING.magicShareBase,bossRare:LOOT_TUNING.bossRareShare,
  unique:LOOT_TUNING.uniqueShareBase,exalt:.00002,divine:.00001,flask:.01};
// 每成员期望装备件数（判定次数×单次概率），供面板展示与测试。
export function equipmentDropChance(isBoss,quantity=0){
  const rate=isBoss?DROP_RULES.bossEquipment:DROP_RULES.equipment;
  return rate*Math.max(0,1+quantity);
}
export const isRingSlot=slot=>slot==='ring1'||slot==='ring2';
export const equipmentTarget=(s,item,slot)=>slot||(isRingSlot(item.slot)?['ring1','ring2'].find(id=>!s.equipment[id])||item.slot:item.slot);
export function compatibleHands(main,offhand){
  if(!offhand)return true;
  if(offhand.slot==='weapon')return canDualWield(main,offhand);
  if(baseDefinition(offhand)?.type==='Quiver')return main?.weaponType==='bow';
  return !baseDefinition(main)?.twoHanded;
}
// Requirement panel for a destination slot emptied. It depends only on
// the slot (and whether the offhand must drop for a two-handed weapon),
// never on the candidate item, so grid renders cache it per slot instead
// of running a full getStats for every bag/stash cell.
const requirementStatsCache=new WeakMap();
export function wearRequirementStats(s,slot,dropOffhand=false){
  const equipment={...s.equipment,[slot]:null};
  if(dropOffhand)equipment.offhand=null;
  const trial={...s,equipment};
  // Bag/stash renders ask for the same emptied-slot panel on every
  // pickup/drop/search keystroke. Cache it on the real state, gated by
  // the same content fingerprint + dynamic signatures as getStats, so
  // a buff/charge/equipment change can never serve stale attributes.
  const fingerprint=statsFingerprint(trial,null);
  const key=slot+'|'+(dropOffhand?1:0);
  const hit=requirementStatsCache.get(s)?.get(key);
  if(hit&&hit.fingerprint===fingerprint&&!needsRefresh(trial,hit.stats))
    return hit.stats;
  const stats=getStats(trial);
  let bySlot=requirementStatsCache.get(s);
  if(!bySlot){bySlot=new Map();requirementStatsCache.set(s,bySlot);}
  bySlot.set(key,{fingerprint,stats});
  return stats;
}
export function wearRequirements(s,item,slot=equipmentTarget(s,item),stats){
  const dropOffhand=slot==='weapon'&&!compatibleHands(item,s.equipment.offhand);
  return equipmentRequirements(s,item,stats??wearRequirementStats(s,slot,dropOffhand));
}
// Overflow only rotates generated drops; worn, crafted, protected and legacy items stay safe.
export function itemPotential(item){
  const quality=affixes(item).reduce((sum,a)=>{
    const ranges=pobMod(a.id)?.ranges || [];
    const rolls=ranges.map(({min,max},index)=>max===min?1:(a.values[index]-min)/(max-min));
    const roll=rolls.length?rolls.reduce((n,x)=>n+x,0)/rolls.length:1;
    return sum+(0.8+roll*.2)/Math.max(1,a.tier);
  },0);
  return item.level/100+({unique:5,rare:2,magic:1,normal:0}[item.rarity])+quality;
}
const lootValues=new WeakMap();
function lootValue(item){if(!lootValues.has(item))lootValues.set(item,itemPotential(item));return lootValues.get(item);}
const EMPTY_LOOT_STATS=()=>({drops:0,retained:0,salvaged:0,replacements:0,protected:0,uniques:0});
function recordLoot(s,key,amount=1){s.lootStats??=EMPTY_LOOT_STATS();s.lootStats[key]=(s.lootStats[key]||0)+amount;}
function hasCrafting(item,ignoreQuality=false){return item.drop===false||item.crafted===true||item.mirrored===true||(!ignoreQuality&&item.quality>0)||item.enchant>0||!!item.corrupted||!!item.influences?.length||!!Object.keys(item.eldritch||{}).length||[...item.prefixes,...item.suffixes].some(a=>a.crafted===true||a.fractured===true);}
// 存量装备的过滤器判定口径与补卖一致：按物品等级近似掉落区域，
// 不拿当前区域重判旧装备，避免换区后 Show 装备被溢出卖掉。
function storedItemFilterCtx(item){
  return {areaLevel:item.level||1,
    mapTier:item.level>=68?Math.min(16,item.level-67):0};
}
function replacementEligible(item,slot,s=null){
  return item.drop===true&&item.rarity!=='unique'&&item.slot===slot
    &&!sellBlockReason(item)&&!hasCrafting(item)
    &&!(s&&overflowProtectedDecision(s,item,storedItemFilterCtx(item)));
}
export function lootReplacementTarget(inventory,item,s=null){
  let target=-1,lowest=Infinity;
  for(let index=0;index<inventory.length;index++){
    const candidate=inventory[index];if(!replacementEligible(candidate,item.slot,s))continue;
    const value=lootValue(candidate);if(value<lowest){target=index;lowest=value;}
  }
  return target>=0&&(item.rarity==='unique'||lootValue(item)>lowest)?target:-1;
}
function bulkSelectorMatches(item,rarity,slot){return (rarity==='all'||item.rarity===rarity)&&(slot==='all'||item.slot===slot);}
function bulkExclusion(s,item){
  // 批量出售按选中稀有度卖全部（2026-12-30 用户拍板）：选中魔法卖
  // 全部魔法，传奇/打造件选中对应稀有度也可卖（确认清单兜底）；
  // 只有锁定、镶宝石、已装备不卖。
  const equipped=Object.values(s.equipment||{}).some(e=>e?.id===item.id);
  return sellBlockReason(item,{equipped});
}
export function bulkSalvagePlan(s,{rarity='all',slot='all',ids}={}){
  const plan={ids:[],count:0,protected:0,equipped:0,socketed:0,gains:{},recipes:[],gainsText:''};
  const requested=Array.isArray(ids)?new Set(ids):null;
  const bag=[...s.inventory,...(s.flaskBag||[])];
  for(const item of bag){
    if(requested&&!requested.has(item.id)||!bulkSelectorMatches(item,rarity,slot))continue;
    const excluded=bulkExclusion(s,item);if(excluded){plan[excluded]++;continue;}
    plan.ids.push(item.id);plan.count++;
  }
  if(requested)for(const item of Object.values(s.equipment||{}))if(item&&requested.has(item.id))plan.equipped++;
  const value=vendorValue(bag.filter(item=>plan.ids.includes(item.id)));
  plan.gains=value.gains;plan.recipes=value.recipes;plan.gainsText=gainsText(value.gains);
  return plan;
}
// 启用过滤器（预设/导入/启用）时补卖行囊存量：过滤器只影响新掉落，
// 已有蓝装不清会让玩家以为很严格还在捡。只卖未动过的掉落
// （drop===true）、未锁定、autoSellDecision 命中的。
// 玩家过滤器库（2026-12-30）：导入/粘贴/内置改副本都命名存条目，
// 下拉选择启用；当前 lootFilter 是选用快照（customId 指回条目），
// 内置选用 preset 非空、customId 为空，内置原文永不被覆盖。
function lootFilterLibraryOf(s){
  if(!Array.isArray(s.lootFilterLibrary))s.lootFilterLibrary=[];
  return s.lootFilterLibrary;
}
function cleanLootFilterName(value){
  const name=String(value??'').trim().replace(/\s+/g,' ');
  return name&&name.length<=40&&!/[\u0000-\u001f\u007f]/.test(name)?name:null;
}
function uniqueLootFilterName(s,base){
  const taken=new Set(lootFilterLibraryOf(s).map(entry=>entry.name));
  if(!taken.has(base))return base;
  for(let i=2;;i++){const name=`${base} ${i}`;if(!taken.has(name))return name;}
}
function sweepAutoSellFilter(s){
  // 存量掉落区域未知，按物品等级近似掉落区域等级，避免在低等级区
  // 启用过滤器时练级 Show 规则把高物等蓝装全保留。MapTier 同口径
  // 按物等推导（地图等级=67+阶级，68=T1…83=T16），不用当前所在
  // 地图阶级——存量不是在当前图掉的，拿当前图判定会误卖/漏卖。
  const sold=s.inventory.filter(item=>item.drop===true
    &&autoSellDecision(s,item,{areaLevel:item.level||currentArea(s).level,
      mapTier:item.level>=68?Math.min(16,item.level-67):0}));
  if(!sold.length)return 0;
  const soldSet=new Set(sold);
  s.inventory=s.inventory.filter(item=>!soldSet.has(item));
  recordLoot(s,'salvaged',sold.length);
  // 逐件出售不凑套：整批 sellItems 会触发整套稀有配方（混沌/富豪），
  // 与掉落时逐件自动出售口径不一致（storeDrop 从不批量卖）。
  for(const item of sold)sellItems(s,[item]);
  addLog(s,'loot',`按掉落过滤器自动出售补卖行囊中 ${sold.length} 件。`);
  return sold.length;
}
// Offline batch context: everything storeDrop would recompute per
// drop (area/map tier, bag limit, layout occupancy, protected count
// per slot, replacement eligibility) is computed once. Per-item
// order, RNG, selling (never batched: the rare-set recipe must not
// trigger), lootStats accounting and logs are unchanged.
export function createLootBatch(s){
  const protectedBySlot=new Map();
  for(const i of s.inventory)
    if(i.drop===true&&i.protected===true&&!hasCrafting(i))
      protectedBySlot.set(i.slot,(protectedBySlot.get(i.slot)||0)+1);
  return {ctx:{areaLevel:currentArea(s).level,mapTier:s.activeMap?.item.tier||0},
    bagLimit:effectiveBagLimit(s),layout:createBagLayout(s),
    protectedBySlot,eligible:new WeakMap()};
}
function batchReplacementTarget(s,batch,inventory,item){
  let target=-1,lowest=Infinity;
  for(let index=0;index<inventory.length;index++){
    const candidate=inventory[index];
    if(candidate.slot!==item.slot)continue;
    let eligible=batch.eligible.get(candidate);
    if(eligible===undefined){
      eligible=replacementEligible(candidate,item.slot,s);
      batch.eligible.set(candidate,eligible);
    }
    if(!eligible)continue;
    const value=lootValue(candidate);
    if(value<lowest){target=index;lowest=value;}
  }
  return target>=0&&(item.rarity==='unique'||lootValue(item)>lowest)?target:-1;
}
export function storeDrop(s,item,quiet=false,batch=null){
  item.drop=true;recordLoot(s,'drops');if(item.rarity==='unique')recordLoot(s,'uniques');
  const ctx=batch?batch.ctx:{areaLevel:currentArea(s).level,mapTier:s.activeMap?.item.tier||0};
  // 自动出售全走过滤器：autoSellDecision 唯一判定，启用 Hide 才卖。
  if(autoSellDecision(s,item,ctx)){recordLoot(s,'salvaged');sellItems(s,[item]);
    if(item.rarity==='unique'&&!quiet)addLog(s,'loot',`自动出售传奇 ${item.name}。`);return 'sold';}
  if(s.inventory.length<(batch?batch.bagLimit:effectiveBagLimit(s))){
    s.inventory.push(item);
    if(batch)batch.layout.settle(item);else settleItem(s,'bag',item);
    recordLoot(s,'retained');
    // 掉率上调后只报传奇拾取，普通/魔法/稀有靠 lootStats 汇总计数，日志不刷屏。
    if(item.rarity==='unique')addLog(s,'loot',`拾取传奇 ${item.name}。`);return 'retained';}
  const blocked=batch?(batch.protectedBySlot.get(item.slot)||0)
    :s.inventory.filter(i=>i.drop===true&&i.slot===item.slot&&i.protected===true&&!hasCrafting(i)).length;
  if(blocked)recordLoot(s,'protected',blocked);
  const index=batch?batchReplacementTarget(s,batch,s.inventory,item)
    :lootReplacementTarget(s.inventory,item,s);
  if(index>=0){
    // Both recent loot and the bag read the newest arrivals from the end.
    const [old]=s.inventory.splice(index,1);s.inventory.push(item);
    if(batch){batch.layout.release(old);batch.layout.settle(item);}
    else settleItem(s,'bag',item);
    recordLoot(s,'salvaged');recordLoot(s,'replacements');recordLoot(s,'retained');sellItems(s,[old]);
    if(item.rarity==='unique')addLog(s,'loot',`拾取传奇 ${item.name}，替换了 ${old.name}。`);
    return 'replaced';
  }
  // 满包溢出保护（2026-12-31 用户拍板）：Show / T2 保护新掉落
  // 无合格替换位时宁可不进包，也不自动出售（不给出售收益）。
  if(overflowProtectedDecision(s,item,ctx)){
    recordLoot(s,'protected');
    if(item.rarity==='unique')addLog(s,'loot',`行囊已满，没有可替换的同部位装备。传奇 ${item.name} 未拾取，未出售。`);
    return 'discarded';
  }
  recordLoot(s,'salvaged');sellItems(s,[item]);
  if(item.rarity==='unique')addLog(s,'loot',`行囊已满，没有可替换的同部位装备。传奇 ${item.name} 已出售。`);
  return 'sold';
}
function openMapAltar(s){
  s.leagueUi??={};s.leagueUi.altar=null;s.leagueUi.altarRun=null;
  if(s.activeMap)s.activeMap.eldritchInfluence=s.eldritch?.influence||null;
  if(s.eldritch?.influence){
    s.leagueUi.altarRun=createAltarRun(s.eldritch);
    try{s.leagueUi.altar=rollAltar(s.eldritch,()=>random(s));
      addLog(s,'boss','异能祭坛出现：在世界页二选一。');}catch{/* 无可用类别 */}
  }
}
function finishMap(s){
  const active=s.activeMap,map=active.item;
  if(map.rarity==='rare'&&!s.mapCompletions[map.tier-1]){s.mapCompletions[map.tier-1]=true;addLog(s,'level',`首次完成 T${map.tier} 稀有地图。`);}
  // Atlas completion bonus (3.19): each distinct layout completed
  // under its tier-band condition adds +1% map tier upgrade chance.
  const bonusEligible=map.tier<=5?map.rarity!=='normal'
    :map.tier<=10?map.rarity==='rare'
    :map.rarity==='rare'&&map.corrupted;
  s.mapCompletionLayouts??=[];
  if(bonusEligible&&!s.mapCompletionLayouts.includes(map.layout)){
    s.mapCompletionLayouts.push(map.layout);
    addLog(s,'level',`地图完成奖励 +1%（累计 ${s.mapCompletionLayouts.length}% 掉图升阶几率）。`);
  }
  // No completion refund: sustain comes from map drops during the
  // map (original), not a guaranteed same-tier return.
  addLog(s,'boss',`完成 T${map.tier} ${map.name}。`);
  s.activeMap=null;s.riftTier=0;clearPlayerAilments(s);soulRipperLoseCharges(s);if(s.leagueUi){s.leagueUi.altar=null;s.leagueUi.altarRun=null;}
  if(s.autoMaps){const next=s.maps.filter(m=>m.tier<=map.tier).sort((a,b)=>b.tier-a.tier||a.mods.length-b.mods.length)[0];if(next){s.maps.splice(s.maps.indexOf(next),1);s.activeMap={item:next,kills:0,portals:6,entryLevel:mapLevel(s,next)};openMapAltar(s);addLog(s,'travel',`自动开启 T${next.tier} ${next.name}。`);}}
}
const enemyDamageFrames=new WeakMap();
function dotFloatCategory(kind,damageType){
  if(kind==='poison')return 'poison';
  if(kind==='ignite'||kind==='burn')return 'fire';
  if(kind==='bleed'||kind==='corrupted-blood')return 'bleed';
  if(kind==='caustic'||kind==='decay')return 'chaos';
  if(['chaos','fire','cold','lightning','physical'].includes(damageType))return damageType;
  return 'chaos';
}
function recordEnemyDamage(enemy,kind,amount,sourceUnitId,frameTime,threatTarget,state,dotCategory){
  addDamageThreat(enemy, threatTarget ?? (Number.isSafeInteger(sourceUnitId) && sourceUnitId > 0 ? {kind:'minion', id:sourceUnitId} : {kind:'player'}), amount);
  if(!Number.isFinite(amount)||amount<=0)return;
  const key=kind==='cull'?'cullDamage':kind==='dot'?'dotDamage':'directDamage';enemy[key]=(enemy[key]||0)+amount;
  // Floating damage numbers aggregate every actual HP loss in the tick:
  // repeats, impale/cull, triggers, pack spread and DoT all land in the
  // same 0.25s frame, so showing only the last hit never matched the bar.
  let floatEvent=null;
  if(state&&Number.isFinite(frameTime)){
    if(!state.damageFloat||state.damageFloat.at!==frameTime)
      state.damageFloat={at:frameTime,direct:0,dot:0,dotParts:{},ally:0,critDirect:0};
    const f=state.damageFloat;
    // 每次伤害独立一条飘字事件（2026-12-30 用户拍板）：舞台逐条
    // 生成独立数字上飘 1.66s；聚合 damageFloat 保留给战斗反馈行。
    // 事件瞬态不进存档，上限防离线/高频堆积。
    const ally=Number.isSafeInteger(sourceUnitId)&&sourceUnitId>0;
    floatEvent={seq:(state.damageFloatSeq=(state.damageFloatSeq||0)+1),at:frameTime,
      amount,kind:ally?'ally':kind==='dot'?'dot':'direct',
      category:kind==='dot'?(dotCategory||'chaos'):null,crit:false};
    const events=state.damageFloatEvents||(state.damageFloatEvents=[]);
    events.push(floatEvent);
    while(events.length&&(events[0].at<frameTime-2||events.length>160))events.shift();
    if(ally)f.ally+=amount;
    else if(kind==='dot'){f.dot+=amount;const category=dotCategory||'chaos';f.dotParts[category]=(f.dotParts[category]||0)+amount;}
    else f.direct+=amount;
  }
  let frame;
  if(Number.isFinite(frameTime)){
    frame=enemyDamageFrames.get(enemy);
    if(!frame||frame.at!==frameTime){frame={at:frameTime,sources:[]};enemyDamageFrames.set(enemy,frame);}
    frame.sources.push({kind,sourceUnitId});
  }
  if(enemy.hp<=0){
    const sources=frame?.sources||[{kind,sourceUnitId}],first=sources[0];
    const singleSource=sources.length>0&&sources.every(source=>source.kind===first.kind&&source.sourceUnitId===first.sourceUnitId);
    enemy.killCredit=singleSource?first.sourceUnitId:null;
  }
  return floatEvent;
}
// B6 unique-states event context: engine-side helpers the module uses.
function uniqueStatesCtx(s,stats,extra={}){
  return {rng:()=>random(s),
    healPct:pct=>{s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+stats.fullLife*pct);},
    healFlat:amount=>{s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+amount);},
    grantVaalSoul:amount=>{for(const id of Object.keys(s.gemInstances||{})){
      try{gainVaalSouls(s,id,amount);}catch{/* not a Vaal gem */}}},
    grantShrine:duration=>{const u=uniqueStates(s);
      u.pendingShrineUntil=s.elapsed+duration;},
    startEsRecharge:()=>{uniqueStates(s).esRechargeStartedAt=s.elapsed;
      if(stats.wickedWard)s.rechargeStartedAt=s.elapsed;},
    blindEnemy:duration=>{if(s.enemy){s.enemy.blindUntil=s.elapsed+duration;
      s.enemy.blindEvasionReduction=Math.max(s.enemy.blindEvasionReduction||0,.2);}},
    chillEnemy:(magnitude,duration)=>{if(s.enemy){
      s.enemy.chill=Math.max(s.enemy.chill||0,monsterAilmentMagnitude(s.enemy,'chill',magnitude,0,.3));
      s.enemy.chillTime=Math.max(s.enemy.chillTime||0,duration);}},
    scorchEnemy:(magnitude,duration)=>{if(s.enemy){
      s.enemy.scorchValue=monsterAilmentMagnitude(s.enemy,'scorch',magnitude,
        (stats.nonDamagingAilmentEffect||0)+(stats.scorchEffectPct||0),.3);
      s.enemy.scorchUntil=s.elapsed+duration;}},
    debilitateEnemy:duration=>{if(s.enemy)s.enemy.debilitateUntil=s.elapsed+duration;},
    createGround:(kind,duration)=>createGround(s,kind,duration,stats),
    hallowingFlame:()=>inflictHallowingFlame(s,stats),
    selfDamage:amount=>{s.playerHp=Math.max(1,s.playerHp-amount);},
    gainUtilityFlaskCharges:amount=>{
      s.flaskCharges=Math.min(30,round(s.flaskCharges+amount));},
    ...extra};
}
function uniqueFlaskCtx(s,stats){
  return {rng:()=>random(s),stats,
    grantCharge:type=>{if(s.charges?.enabled)grantSkillCharge(s.charges,type,()=>random(s));},
    createGround:(kind,dur)=>createGround(s,kind,dur,stats),
    smoke:dur=>{s.smokeCloudUntil=Math.max(s.smokeCloudUntil||0,s.elapsed+dur);},
    restoreWard:()=>{s.wardBrokenUntil=0;},
    taunt:()=>{if(s.enemy?.hp>0)applyTaunt(s.enemy,{kind:'player'},s.elapsed,4);},
    chilledGround:dur=>{if(s.enemy?.hp>0){s.enemy.chill=Math.max(s.enemy.chill||0,monsterAilmentMagnitude(s.enemy,'chill',.1,stats.nonDamagingAilmentEffect+stats.chillEffectPct,.3));s.enemy.chillTime=Math.max(s.enemy.chillTime||0,dur);}},
    startEsRecharge:()=>{uniqueStates(s).esRechargeStartedAt=s.elapsed;s.lastDamageAt=s.elapsed-10;},
    gainSouls:amount=>{
      const contexts=activeGemContexts(s).filter(c=>vaalSoulCost(s,c.instance.id)!==null);
      let remaining=amount;
      for(const c of contexts){if(remaining<=0)break;
        const runtime=gemRuntimeFor(s,c.instance.id),cost=vaalSoulCost(s,c.instance.id);
        const room=Math.max(0,cost*2-(runtime.storedUses*cost+runtime.vaalSouls));
        const give=Math.min(room,Math.ceil(remaining/Math.max(1,contexts.length)));
        if(give>0){gainVaalSouls(s,c.instance.id,give);remaining-=give;}}
      for(const c of contexts){if(remaining<=0)break;gainVaalSouls(s,c.instance.id,remaining);remaining=0;}
    },
    log:text=>addLog(s,'loot',text)};
}
function soulRipperLoseCharges(s){
  for(const slot of s.flasks||[])
    if(slot.flask?.unique==='soul-ripper')slot.charges=0;
}

export function packDamageFactor(e){
  const pack=e?.pack;
  if(!pack||pack.size<=1)return 1;
  // 满员 20% → 最后一只 100%，按剩余成员数线性（2026-12-30 拍板）。
  const alive=Math.max(1,Math.min(pack.size,pack.alive));
  const t=(alive-1)/(pack.size-1);
  return LOOT_TUNING.packDamageLast
    +(LOOT_TUNING.packDamageFull-LOOT_TUNING.packDamageLast)*t;
}

// ---- 赛季材料单库存 / 遭遇 / 古灵祭坛接线 ----
// 材料只进 state.league（grantLeagueMaterial），通货只进 state.currency，
// 两套账不再并行。遭遇在 spawn 时掷、modifiers 套到本场敌人、击杀结算；
// 仪式贡品与致命贪婪波次由玩家在赛季面板点选（leagueUi 待选状态）。
function leagueStock(s){s.league??=createLeagueState();return s.league;}
function grantDrop(s,id,count=1,level=currentArea(s).level){
  const label=grantLeagueMaterial(leagueStock(s),id,count,()=>random(s),level,prefix=>uid(s,prefix));
  if(label)return label;
  if(id in s.currency){grantCurrency(s,id,count);
    return CURRENCIES.find(c=>c.id===id)?.name||id;}
  return null;
}
function grantRewardList(s,rewards,level){
  const labels=[];
  for(const r of rewards||[]){
    const label=grantDrop(s,r.id,r.count||1,level);
    if(label)labels.push(`${label} ×${r.count||1}`);
  }
  return labels;
}
const altarFx=s=>s.activeMap&&s.leagueUi?.altarRun
  ?altarEffects(s.leagueUi.altarRun):{};
function rollRitualOffers(s,level){
  const pool=[
    {id:'chaos',label:'混沌石',count:2,cost:60},{id:'regal',label:'富豪石',count:2,cost:50},
    {id:'essence',label:'精华',count:1,cost:45},{id:'catalyst',label:'催化剂',count:1,cost:55},
    {id:'alteration',label:'改造石',count:6,cost:35},{id:'vaal',label:'瓦尔宝珠',count:1,cost:80},
    {id:'exalt-shard',label:'崇高石碎片',count:1,cost:90},
    {id:'beast',label:'野兽',count:1,cost:50},
    {id:'expedition-logbook',label:'探险日志',count:1,cost:100},
  ];
  const offers=[];
  while(offers.length<3){
    const pick=pool[Math.floor(random(s)*pool.length)];
    if(!offers.some(o=>o.id===pick.id))offers.push({...pick});
  }
  return offers;
}
function startLeagueEncounter(s,e,zone){
  if(e.isBoss||s.expedition?.run)return;
  s.leagueUi??={};
  // 致命贪婪下一波：强制续上同一遭遇，波次倍率叠加。
  const forced=s.leagueUi.ultimatumForce;
  let enc=null;
  if(forced){
    s.leagueUi.ultimatumForce=0;
    enc={id:'ultimatum',encounterId:'ultimatum',name:'终局试炼',
      modifiers:{enemyHpMultiplier:1.25+.15*forced,enemyDamageMultiplier:1.3+.12*forced,
        quantityBonus:.2,rarityBonus:.2,extraPacks:1},rewards:[]};
  }else{
    enc=rollEncounter({level:zone.level,isMap:!!s.activeMap,
      disabled:leagueStock(s).disabledEncounters||[]},()=>random(s));
  }
  if(!enc)return;
  const m=enc.modifiers||{};
  e.leagueEncounter=enc.id;e.leagueModifiers=m;
  e.hp=e.maxHp=Math.round(e.maxHp*(m.enemyHpMultiplier||1));
  e.damage*=(m.enemyDamageMultiplier||1);
  if(m.extraPacks&&e.pack&&e.pack.phase==='pool'){
    const memberHp=e.pack.memberHp;
    e.pack.size+=m.extraPacks;e.pack.alive+=m.extraPacks;
    e.hp=e.maxHp=e.hp+memberHp*m.extraPacks;e.packSize=e.pack.alive;
  }
  if(e.pack)e.pack.lastHp=e.hp;
  e.leagueRewards=enc.rewards||[];
  addLog(s,'boss',`赛季遭遇：${enc.name}。`);
  if(enc.id==='ritual'&&!s.leagueUi.ritual)
    s.leagueUi.ritual={tribute:0,offers:rollRitualOffers(s,zone.level)};
  if(enc.id==='ultimatum'&&!s.leagueUi.ultimatum)
    s.leagueUi.ultimatum={wave:1,pending:false,rewards:[]};
}
function settleLeagueEncounter(s,e,zone){
  if(!e.leagueEncounter)return;
  const id=e.leagueEncounter;
  if(id==='ritual'){
    s.leagueUi??={};
    s.leagueUi.ritual??={tribute:0,offers:rollRitualOffers(s,zone.level)};
    const gain=40+Math.floor(zone.level/2);
    s.leagueUi.ritual.tribute+=gain;
    addLog(s,'loot',`祭祀祭坛：贡品 +${gain}（持有 ${s.leagueUi.ritual.tribute}），在赛季面板兑换。`);
    return;
  }
  if(id==='ultimatum'){
    s.leagueUi??={};
    const u=s.leagueUi.ultimatum??={wave:1,pending:false,rewards:[]};
    u.rewards.push({id:u.wave>=3?'catalyst':'chaos',count:u.wave>=3?1:u.wave});
    u.pending=true;
    addLog(s,'loot',`终局试炼第 ${u.wave} 波完成：在赛季面板选择拿走奖励或继续下一波。`);
    return;
  }
  const labels=grantRewardList(s,e.leagueRewards,zone.level);
  if(labels.length)addLog(s,'loot',`赛季遭遇奖励：${labels.join('、')}。`);
}
// 非通货直掉生成真物品：深渊珠宝/隐匿装备/神庙装备/裂隙普通与强化传奇。
const BREACH_UNIQUES={
  normal:['pob/unique/amulet/The Halcyon','pob/unique/body/The Snowblind Grace',
    "pob/unique/amulet/Xoph's Heart",'pob/unique/helmet/The Formless Flame',
    "pob/unique/shield/Esh's Mirror",'pob/unique/amulet/Voice of the Storm',
    "pob/unique/axe/Uul-Netol's Kiss",'pob/unique/shield/The Surrender',
    'pob/unique/body/Skin of the Loyal'],
  upgraded:['pob/unique/amulet/The Pandemonius',"pob/unique/amulet/Xoph's Blood",
    'pob/unique/helmet/The Formless Inferno',"pob/unique/shield/Esh's Visage",
    'pob/unique/amulet/Choir of the Storm',"pob/unique/axe/Uul-Netol's Embrace",
    'pob/unique/boots/The Red Trail','pob/unique/claw/Hand of Wisdom and Action',
    'pob/unique/amulet/Presence of Chayula'],
};
export function storeLeagueItemDrop(s,drop,zone){
  const level=clamp(zone.level,1,100);
  if(drop.kind==='abyss-jewel'){
    const jewel=rollJewel(()=>random(s),{kind:'abyss',level,id:uid(s,'jewel')});
    s.jewelBag??=[];s.jewelBag.push(jewel);
    addLog(s,'loot',`深渊珠宝掉落：${jewelName(jewel)}，已放入珠宝仓库。`);
    return true;
  }
  if(drop.kind==='veiled-item'){
    const item=generateItem(s,level,'rare');
    const side=item.prefixes.length<3?'prefixes':item.suffixes.length<3?'suffixes':null;
    if(side){
      const pool=pobSpecialModsForItem(item,'veiled',side,usedAffixGroups(affixes(item)));
      if(pool.length){
        const def=pool[Math.floor(random(s)*pool.length)];
        const mod=makePobMod(item,def.id,()=>random(s));
        if(mod){mod.unveilSeed=Math.floor(random(s)*0x100000000)>>>0;item[side].push(mod);}
      }
    }
    const outcome=storeDrop(s,item,true);
    // 被过滤器 Hide/满包溢出卖掉或满包保护未拾取时不在行囊，
    // 日志不能报成已拾取，也不能把未出售报成已自动出售。
    addLog(s,'loot',s.inventory.includes(item)
      ?`隐匿装备掉落：${item.name}，在铸造页揭露。`
      :outcome==='discarded'
        ?`隐匿装备掉落：${item.name}，行囊已满未拾取，未出售。`
        :`隐匿装备掉落：${item.name}，已自动出售。`);
    return true;
  }
  if(drop.kind==='temple-item'){
    // 神庙招牌装备（Guatelitzi 生命前缀，2026-12-31 用户拍板补）：
    // 魔法稀有度，前缀固定为现行物等 50 版神庙生命，后缀照常
    // 生成；胸甲与首饰（戒指/项链/腰带）两型，普通池洗不出。
    const forms=[['body','temple:IncreasedLifeEnhancedLevel50BodyMod'],
      ['ring1','temple:IncreasedLifeEnhancedLevel50Mod_'],
      ['amulet','temple:IncreasedLifeEnhancedLevel50Mod_'],
      ['belt','temple:IncreasedLifeEnhancedLevel50Mod_']];
    const [slot,modId]=forms[Math.floor(random(s)*forms.length)];
    const item=generateItem(s,Math.max(level,50),'magic',slot);
    const mod=makePobMod(item,modId,()=>random(s));
    if(!mod)return false;
    item.prefixes=[mod];nameItem(item);
    const outcome=storeDrop(s,item,true);
    addLog(s,'loot',s.inventory.includes(item)
      ?`神庙装备掉落：${item.name}，带瓜特利茨生命词缀。`
      :outcome==='discarded'
        ?`神庙装备掉落：${item.name}，行囊已满未拾取，未出售。`
        :`神庙装备掉落：${item.name}，已自动出售。`);
    return true;
  }
  if(drop.kind==='breach-unique'){
    const names=BREACH_UNIQUES[drop.tier]||BREACH_UNIQUES.normal;
    for(let tries=0;tries<names.length;tries++){
      const name=names[Math.floor(random(s)*names.length)];
      try{
        const item=generateItem(s,Math.max(level,68),'unique',undefined,undefined,name);
        if(drop.tier==='upgraded')item.breachUpgraded=true;
        const outcome=storeDrop(s,item,true);
        addLog(s,'loot',`裂隙传奇${drop.tier==='upgraded'?'（强化）':''}掉落：${item.name}${s.inventory.includes(item)?'':outcome==='discarded'?'，行囊已满未拾取，未出售':'，已自动出售'}。`);
        return true;
      }catch{/* 该件不在池/物等不足，换一件 */}
    }
    return false;
  }
  return false;
}
function rollLeagueDirectDrops(s,zone,active){
  for(const d of rollLeagueDrops({level:zone.level,isMap:!!active,
      mapTier:active?.item.tier},()=>random(s))){
    if(d.kind==='currency'){
      const label=grantDrop(s,d.currencyId,d.count||1,zone.level);
      // 多件时 label 已逐件枚举（野兽/催化剂/生命力含数量），再缀
      // ×count 会把数量报重；单名 label（油/材料）才需要 ×count。
      if(label)addLog(s,'loot',label.includes('、')
        ?`赛季直掉：${label}。`:`赛季直掉：${label} ×${d.count||1}。`);
    }else storeLeagueItemDrop(s,d,zone);
  }
}

// ---- 怪群成员掉落（plan 第 4/5 节）----
// 每成员独立判定装备与通货；数量倍率换算判定次数，稀有倍率乘份额。
// Gifts from Above: rarity bonus only for members killed by a critical
// strike. critKill is a real per-member killing-blow mark (see
// notePlayerHitDamage / attributeMemberDeaths), never an encounter-wide
// expectation; offline loot passes no mark and gets no bonus.
export function memberMultipliers(s,stats,kind,critKill=false){
  const mods=mapBonuses(s),inherent=LOOT_TUNING.inherent[kind]||LOOT_TUNING.inherent.normal;
  const e=s.enemy;
  const frozenBonus=e?.frozen>0?(stats.frozenItemRarity||0):0;
  const shockedBonus=e?.shockTime>0?(stats.shockedItemRarity||0):0;
  const fx=altarFx(s),enc=e?.leagueModifiers||{};
  return {
    // Bisco's Collar: quantity from normal enemies, rarity from magic.
    quantity:quantityMultiplier({playerIIQ:(stats.itemQuantity||0)
      +(kind==='normal'?(stats.biscoNormalQuantity||0):0),
      monsterQuantity:inherent.quantity,
      mapQuantity:mods.quantity+(enc.quantityBonus||0)
        +(fx.quantityPct||0)/100+(kind==='unique'?(fx.bossQuantityPct||0)/100:0)}),
    rarity:rarityMultiplier({playerIIR:(stats.itemRarity||0)+frozenBonus+shockedBonus
      +(critKill?(stats.rarityCritKillPct||0):0)
      +(kind==='magic'?(stats.biscoMagicRarity||0):0),
      monsterRarity:inherent.rarity,
      mapRarity:mods.rarity+(enc.rarityBonus||0)
        +(fx.rarityPct||0)/100}),
    mods,
  };
}
// 药剂充能按成员给（2026-12-30 用户拍板，取代按场封顶）：
// 普通成员 1、魔法成员 3.5、稀有主怪 6、首领 4，稀有随从按
// 普通成员 1。成员掉落结算点 rollMemberLoot 每成员恰好调用一次，
// 充能挂同一结算点即时给、整场补齐剩余，天然不重不漏；稀有
// 主怪先死转随从池时 rollMemberLoot('rare') 当场给 6，不再降成
// 普通 1。生命旧充能、五药剂槽、魔力药剂三路同额，充能获取
// 提高/less/标记与元素异常击杀额外获取照旧作用于基础值。
function flaskChargeExtraGain(s,stats){
  const e=s.enemy;
  if(!e)return 0;
  const markedGain=enemyMarked(s,e)?(stats.markedFlaskChargeGainPct||0):0;
  // Veteran Bowyer: enemies affected by elemental ailments grant
  // increased flask charges (pack shares one ailment set).
  const elementalAilmentKill=stats.flaskChargeGainElementalAilmentKillPct
    &&(e.chillTime>0||e.shockTime>0||e.frozen>0
      ||(e.ailments||[]).some(ailment=>ailment.remaining>0
        &&['ignite','scorch','brittle','sap'].includes(ailment.kind))
      ||e.scorchedUntil>s.elapsed||e.brittleUntil>s.elapsed||e.sappedUntil>s.elapsed)
    ?stats.flaskChargeGainElementalAilmentKillPct:0;
  return markedGain+elementalAilmentKill;
}
function grantFlaskChargeAmount(s,stats,base,extraGain){
  if(!(base>0))return;
  const extra=extraGain??flaskChargeExtraGain(s,stats);
  const flaskGain=base*(1+(stats.flaskChargeGainPct||0)+extra);
  s.flaskCharges=Math.min(30,round((s.flaskCharges||0)+flaskGain));
  gainAllFlaskCharges(s,base*(1-Math.min(1,stats.flaskChargesOnKillLessPct||0)),stats,{extraGainPct:extra});
  if(s.manaFlask)chargeManaFlask(s,stats,base,extra);
}
function grantMemberFlaskCharges(s,stats,kind,isBoss=false,count=1){
  const tier=MONSTER_RARITY[isBoss?'unique':kind]||MONSTER_RARITY.normal;
  grantFlaskChargeAmount(s,stats,tier.flaskCharges*count);
}
function rollMemberLoot(s,stats,kind,isBoss=false,critKill=false){
  grantMemberFlaskCharges(s,stats,kind,isBoss);
  grantVaalSoulsForMember(s,kind,isBoss);
  const e=s.enemy,zone=currentArea(s),active=s.activeMap;
  const {quantity,rarity}=memberMultipliers(s,stats,kind,critKill);
  const rolls=rollCount(quantity,()=>random(s));
  const rate=isBoss?LOOT_TUNING.bossEquipmentRate:LOOT_TUNING.memberEquipmentRate;
  for(let i=0;i<rolls;i++){
    if(random(s)>=rate)continue;
    const itemRarity=equipmentRarity(s,isBoss,rarity);
    const level=monsterItemLevel(zone.level,kind,isBoss,!active&&zone.id===FINAL_ZONE?(s.riftTier||0)*2:0);
    const influenceRoll=active&&itemRarity==='rare'?random(s):1;
    const influence=influenceRoll<.05?'shaper':influenceRoll<.1?'elder':undefined;
    const item=generateItem(s,level,itemRarity,undefined,undefined,undefined,influence);
    if(e?.pack)e.pack.summary.equip++;
    storeDrop(s,item,true);
  }
  const found=rollCurrencyDrops(s,zone.level,{multiplier:quantity,
    memberFactor:isBoss?1:LOOT_TUNING.currencyMemberFactor});
  if(e?.pack)e.pack.summary.currency+=found.length;
  // 赛季直掉：每成员按直掉表几率掷（通货类经 currencyId 入单库存，
  // 非通货生成真物品）；通货池已无材料条目，不会双掉。
  rollLeagueDirectDrops(s,zone,active);
  // 祭坛通货几率：异能爪牙额外掉异能/基础通货，复制几率复制本成员通货。
  {const fx=altarFx(s);
   if(fx.eldritchCurrencyChancePct&&random(s)<fx.eldritchCurrencyChancePct/100){
     const side=s.eldritch?.influence==='eater'?'ichor':'ember';
     const rank=active.item.tier>=14?'grand':active.item.tier>=8?'greater':'lesser';
     grantDrop(s,`${rank}-${side}`,1,zone.level);
   }
   if(fx.basicCurrencyChancePct&&random(s)<fx.basicCurrencyChancePct/100)
     grantDrop(s,['transmute','alteration','augment','chance'][Math.floor(random(s)*4)],1,zone.level);
   if(fx.currencyDuplicateChancePct&&found.length&&random(s)<fx.currencyDuplicateChancePct/100)
     grantDrop(s,found[Math.floor(random(s)*found.length)],1,zone.level);
  }
  for(const id of found)
    if(CURRENCIES.find(c=>c.id===id).rate<=.0003)
      addLog(s,'loot',`珍贵掉落：${CURRENCIES.find(c=>c.id===id).name}！`);
  if(e?.pack)e.pack.looted++;
}
// Per-member crit-kill attribution for Gifts from Above. Direct player
// hits (including triggered skills, excluding trap/mine/totem/mirage
// pulses and summon/DoT damage) append to the pack ledger in hit order;
// reconcilePack walks the ledger against member-HP thresholds so each
// spread-killed member is marked by the hit that actually crossed its
// threshold. Damage not in the ledger (DoT, allies, impale, explosions)
// is residual and applied last, so a member is only marked crit-killed
// when crit-hit damage itself crosses the threshold. The final/leader/boss killing blow is stamped on the enemy.
function notePlayerHitDamage(e,amount,crit){
  if(!(amount>0)||!e)return;
  const pack=e.pack;
  if(pack&&pack.size>1)(pack.critLedger??=[]).push({amount,crit:!!crit});
  if(e.hp<=0)e.critKillMark=!!crit;
}
export function attributeMemberDeaths(pack,dealt,scale,progress,deadNow,extraResidual=0){
  const ledger=pack.critLedger||[];pack.critLedger=[];
  const ledgerTotal=ledger.reduce((n,x)=>n+x.amount,0);
  const residual=Math.max(0,dealt-ledgerTotal);
  const segments=[...ledger.map(x=>({...x,scale})),
    {amount:residual,crit:false,scale},
    ...(extraResidual>0?[{amount:extraResidual,crit:false,scale:1}]:[])];
  const flags=[];let cum=progress;
  for(const seg of segments){
    let remaining=seg.amount*seg.scale;
    while(remaining>0&&flags.length<deadNow){
      const need=pack.memberHp-cum;
      if(remaining>=need){flags.push(seg.crit);cum=0;remaining-=need;}
      else{cum+=remaining;remaining=0;}
    }
    if(flags.length>=deadNow)break;
  }
  while(flags.length<deadNow)flags.push(false);
  return flags;
}
// 群结算：按血量变化推成员死亡，范围倍率额外伤害打随从/整群。
// 成员死亡即结算掉落与药剂充能（按成员）；其余击杀触发整场结束
// killEnemy 统一结算（每场封顶口径）。
function reconcilePack(s,stats){
  const e=s.enemy,pack=e?.pack;
  if(!pack||pack.size<=1)return;
  const aliveBefore=pack.alive;
  const mult=Math.min(2.5,packMultiplier(stats,supportBonuses(s,stats))
    +(s.pendingExertPackExtra||0));
  s.pendingExertPackExtra=0;
  const dealt=Math.max(0,(pack.lastHp??e.hp)-e.hp);
  // Far Shot barrage no-spread: the extra-projectile share that would
  // have spread to the pack lands on the current target as extra hits
  // (the leader while it lives); packMultiplier already excludes it
  // from the spread above. Bosses are single-target and never reach
  // here (pack size 1), their arrows already all hit.
  const barrageShare=barragePackShare(stats);
  let barrageExtra=0;
  if(dealt>0&&barrageShare>0&&e.hp>0){
    const extra=Math.min(e.hp,dealt*barrageShare);
    barrageExtra=extra;
    e.hp=Math.max(0,e.hp-extra);
    recordEnemyDamage(e,'direct',extra,undefined,s.elapsed,undefined,s);
  }
  if(pack.phase==='leader'){
    if(dealt>0&&mult>1&&pack.minionHp>0){
      const minionsTotal=pack.size-1;
      const progress=(minionsTotal*pack.memberHp-pack.minionHp)%pack.memberHp;
      const spread=Math.min(pack.minionHp,dealt*(mult-1));
      pack.minionHp=Math.max(0,pack.minionHp-spread);
      recordEnemyDamage(e,'direct',spread,undefined,s.elapsed,undefined,s);
      const minionsAlive=pack.minionHp>0?Math.min(minionsTotal,Math.ceil(pack.minionHp/pack.memberHp)):0;
      const deadNow=(minionsTotal-minionsAlive)-(pack.minionsLooted||0);
      const flags=attributeMemberDeaths(pack,dealt,mult-1,progress,Math.max(0,deadNow));
      for(let i=0;i<deadNow;i++)rollMemberLoot(s,stats,'normal',false,flags[i]);
      pack.minionsLooted=(pack.minionsLooted||0)+Math.max(0,deadNow);
    }else if(dealt>0)pack.critLedger=[];
    pack.alive=Math.min(pack.size,(pack.leaderAlive?1:0)+(pack.minionHp>0?Math.ceil(pack.minionHp/pack.memberHp):0));
  }else{
    const progress=pack.lastHp!=null
      ?(pack.size*pack.memberHp-pack.lastHp)%pack.memberHp:0;
    if(dealt>0&&mult>1&&e.hp>0){
      const spread=Math.min(e.hp,dealt*(mult-1));
      e.hp=Math.max(0,e.hp-spread);
      recordEnemyDamage(e,'direct',spread,undefined,s.elapsed,undefined,s);
    }
    const alive=e.hp>0?Math.min(pack.size,Math.ceil(e.hp/pack.memberHp)):0;
    const deadNow=(pack.size-alive)-pack.looted;
    const kind=e.rarity==='magic'?'magic':'normal';
    const flags=dealt>0||barrageExtra>0
      ?attributeMemberDeaths(pack,dealt,mult,progress,Math.max(0,deadNow),barrageExtra)
      :(pack.critLedger=[],[]);
    for(let i=0;i<deadNow;i++)rollMemberLoot(s,stats,kind,false,flags[i]);
    pack.alive=alive;
  }
  e.packSize=Math.max(1,pack.alive);
  pack.lastHp=e.hp;
  // Master Toxicist: killing a poisoned enemy during any flask
  // effect poisons nearby enemies. The pack shares one life pool
  // and one poison stack set, so the spread refreshes the poison
  // duration on the surviving members to full.
  // Contagion: an infected member dying spreads Contagion and Essence
  // Drain to nearby enemies. The pack shares one ailment set, so the
  // spread refreshes both debuffs on the survivors to full duration.
  if(pack.alive<aliveBefore&&e.hp>0){
    const ailments=e.ailments||[];
    if(ailments.some(a=>a.kind==='native-dot'&&a.sourceActionId==='pob-contagion'&&a.remaining>0))
      for(const ailment of ailments)
        if(ailment.kind==='native-dot'&&ailment.remaining>0
            &&(ailment.sourceActionId==='pob-contagion'||ailment.sourceActionId==='pob-essence-drain'))
          ailment.remaining=Math.max(ailment.remaining,ailment.fullDuration||ailment.remaining);
  }
  if(pack.alive<aliveBefore&&e.hp>0&&stats.poisonProlifOnFlaskKill
      &&anyFlaskEffectActive(s)){
    const full=2*(1+(stats.poisonDurationPct||0)+(stats.ailmentDurationPct||0))
      *(1-(stats.poisonDurationLessPct||0))/(1+(stats.poisonFaster||0));
    for(const ailment of e.ailments||[])
      if(ailment.kind==='poison'&&ailment.remaining>0)
        ailment.remaining=Math.max(ailment.remaining,full);
  }
}
// 整场结束时补齐未结算成员的掉落（主怪/首领/最后成员），保证每成员恰好判定一次。
function settleRemainingMembers(s,stats,critKill=false){
  const e=s.enemy,pack=e?.pack;
  if(!pack){rollMemberLoot(s,stats,e.isBoss?'unique':e.rarity,e.isBoss,critKill);return;}
  if(e.isBoss){if(!pack.looted)rollMemberLoot(s,stats,'unique',true,critKill);return;}
  if(pack.phase==='leader'&&pack.leaderAlive){
    rollMemberLoot(s,stats,'rare',false,critKill);
    pack.leaderAlive=false;
  }
  const minionsTotal=pack.size-(pack.phase==='leader'||pack.wasRare?1:0);
  if(pack.phase==='leader'){
    const left=minionsTotal-(pack.minionsLooted||0);
    for(let i=0;i<left;i++)rollMemberLoot(s,stats,'normal');
    pack.minionsLooted=minionsTotal;
  }else{
    const kind=e.rarity==='magic'?'magic':'normal';
    while(pack.looted<pack.size)rollMemberLoot(s,stats,kind,false,critKill);
  }
  const {equip,currency}=pack.summary;
  if(equip||currency)addLog(s,'loot',`本群掉落：装备 ×${equip}，通货 ×${currency}。`);
}
// Enemy hits on allies can inflict elemental ailments (empowered-map
// ailment chance). Sign of the Sin Eater: enemies inflict elemental
// ailments on you instead of nearby allies.
function inflictAllyOrRedirectedAilment(s,stats,unit,raw,recordDamage){
  if(stats.signSinEaterRedirect){
    const kind=inflictAllyAilment(s,stats,unit,raw,random,{dryRun:true});
    if(kind)inflictPlayerAilment(s,stats,raw,false,random,{forceChance:true});
    return;
  }
  inflictAllyAilment(s,stats,unit,raw,random);
}
// Encounter drops shared by online killEnemy and the offline fast
// model: gem/flask/jewel/map probabilities and generation are one
// implementation, never a second offline copy.
function rollEncounterDrops(s,stats,zone,{isBoss=false,rarity='normal',active=null,run=null}={}){
// 每场类掉落（宝石/珠宝/地图）吃数量倍率封顶 100%；药剂/酊剂沿用用户定版 1% 不吃。
const encounterQuantity=memberMultipliers(s,stats,isBoss?'unique':rarity).quantity;
if(random(s)<Math.min(1,(isBoss?.4:zone.level<30?.06:.03)*encounterQuantity)){
  const bracket=zone.level;
  // Transfigured gems removed from drops 2026-12-26 (definitions retained).
  // 仓库已有 6 颗的技能自动不捡：从掉落池剔除，不占掉落名额。
  const warehouseCounts=new Map();
  for(const instance of gemInventory(s))warehouseCounts.set(instance.definitionId,(warehouseCounts.get(instance.definitionId)||0)+1);
  const pool=[...SKILLS,...SUPPORTS].filter(g=>isGemAcquireable(g.id)&&(warehouseCounts.get(g.id)||0)<GEM_WAREHOUSE_CAP).filter(g=>{
    const special=(g.tags||[]).some(t=>['awakened','exceptional'].includes(t));
    if(special)return bracket>=68;
    return (g.unlockLevel||1)<=bracket+8;
  });
  if(pool.length){
    const specialPool=pool.filter(g=>(g.tags||[]).some(t=>['awakened','exceptional'].includes(t)));
    const gem=(specialPool.length&&random(s)<.08)?pick(s,specialPool):pick(s,pool);
    const quality=random(s)<.15?1+Math.floor(random(s)*10):0;
    createGemInstance(s,gem.id,{quality});
    addLog(s,'loot',`宝石掉落：${gem.name}${quality?`（品质 ${quality}%）`:''}，已放入技能石仓库。`);
  }
}
// Flask/tincture drops: 1% for normal monsters and bosses alike
// (user decision 2026-12-26); inside that roll, 2% are unique
// (same unique tier as jewels).
if(random(s)<DROP_RULES.flask){
  const flask=random(s)<UNIQUE_FLASK_CHANCE
    ?rollUniqueFlask(()=>random(s),{level:zone.level,id:uid(s,'flask')})
    :generateFlask(()=>random(s),zone.level,uid(s,'flask'));
  s.flaskBag??=[];s.flaskBag.push(flask);settleItem(s,'bag',flask);
  addLog(s,'loot',`药剂掉落：${flask.name}（物等 ${flask.level}），已放入行囊。`);
}
// 酊剂整类 3.23 才有（用户定版只到 3.19）：掉落入口封死，系统代码
// 与已有存档的酊剂保留可用。
if(random(s)<Math.min(1,(isBoss?.25:.015)*encounterQuantity)){
  const kind=zone.level>=43&&random(s)<.25?'cluster':zone.level>=30&&random(s)<.3?'abyss':'normal';
  const jewel=rollJewel(()=>random(s),{kind,level:zone.level,id:uid(s,'jewel')});
  s.jewelBag??=[];s.jewelBag.push(jewel);
  addLog(s,'loot',`珠宝掉落：${jewelName(jewel)}（物等 ${jewel.level}），已放入珠宝仓库。`);
}
if(!run&&s.mapGiftClaimed&&random(s)<Math.min(1,(active?LOOT_TUNING.mapDrop.inMapRate:LOOT_TUNING.mapDrop.campaignRate)*encounterQuantity)){
  const tier=active?mapDropTier({tier:active.item.tier,rarity:rarity,
    isBoss:!!isBoss,
    voidstones:Object.values(s.eldritch?.voidstones||{}).filter(Boolean).length,
    completions:(s.mapCompletionLayouts||[]).length,roll:()=>random(s)}):1;
  if(storeMap(s,generateMap(s,tier)))addLog(s,'loot',`地图掉落：T${tier} 地图。`);
}
}
function advanceIncubator(s,zone,count=1){
  const mats=leagueStock(s).materials;
  if(!(mats.incubator>0)||count<=0)return;
  s.leagueUi??={};
  let kills=(s.leagueUi.incubatorKills||0)+count;
  while(mats.incubator>0&&kills>=25){
    kills-=25;mats.incubator--;
    const label=grantDrop(s,['chaos','regal','essence','catalyst'][Math.floor(random(s)*4)],1,zone.level);
    addLog(s,'loot',`孵化器孵化完成：${label}。`);
  }
  s.leagueUi.incubatorKills=mats.incubator>0?kills%25:0;
}
function killEnemy(s,stats,context){
  const e=s.enemy;if(!e||e.killProcessed)return false;
  // 先打主怪（用户拍板）：主怪死而随从尚存时结算主怪掉落，转入随从池继续战斗。
  if(e.pack?.phase==='leader'&&e.pack.leaderAlive&&!e.isBoss&&e.pack.minionHp>0){
    reconcilePack(s,stats);
    rollMemberLoot(s,stats,'rare',false,
      !!e.critKillMark&&!e.allyKill&&context?.dotKill!==true);
    e.critKillMark=false;
    e.pack.leaderAlive=false;e.pack.wasRare=true;e.pack.phase='pool';
    e.hp=e.pack.minionHp;e.maxHp=e.pack.minionMaxHp;e.pack.lastHp=e.hp;
    e.rarity='normal';e.monsterMods=[];e.rareCount=0;
    e.pack.alive=Math.min(e.pack.size,Math.ceil(e.hp/e.pack.memberHp));e.packSize=Math.max(1,e.pack.alive);
    addLog(s,'combat',`主怪倒下，剩余 ${e.pack.alive} 只随从。`);
    return false;
  }
  e.killProcessed=true;
  // Valour settles per cleared encounter. Banners are permanent, so
  // stages accumulate whether or not the banner is already up.
  {
    const gain=valourGainForEncounter(
      {...e,rarity:e.pack?.wasRare?'rare':e.rarity})
      *(1+(stats.valourGainPct||0));
    if(gain>0)gainBannerStages(s,stats,gain);
  }
  const {playerKill=!e.allyKill,frozen=e.frozen>0}=context||{};
  // Call of the Void: enemies chilled by your hits shatter as though frozen.
  const shattered=frozen||(playerKill&&context?.dotKill!==true
    &&stats.callOfVoidShatterChilled&&e.chillTime>0);
  if(shattered&&!frozen){e.shattered=true;e.destroyed=true;}
  const cursed=enemyCursed(s,e);
  if(cursed)s.recent.cursedKill=s.elapsed;
  {const gains=curseOnKillGains(s,e);
   if(gains.life)s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+gains.life);
   if(gains.mana)s.mana=Math.min(stats.manaCap,(s.mana||0)+gains.mana);
   if(s.charges.enabled){
     const roll=chance=>chance>=1||(chance>0&&random(s)<chance)?1:0;
     const grant={power:roll(gains.powerChargeChance),
       frenzy:roll(gains.frenzyChargeChance),
       endurance:roll(gains.enduranceChargeChance)};
     if(grant.power||grant.frenzy||grant.endurance)
       chargeEvent(s.charges,'kill',grant);
   }}
  s.recent.kill=s.elapsed;
  s.recentKills=[...(s.recentKills||[]).filter(at=>s.elapsed-at<4),s.elapsed];
  if(e.shockTime>0)s.recentShockedKills=[...(s.recentShockedKills||[]).filter(at=>s.elapsed-at<4),s.elapsed];
  // Herald of Thunder: killing a shocked enemy creates a storm (6s).
  if(e.shockTime>0&&stats.heraldThunderStorm)s.heraldStormUntil=s.elapsed+6;
  // Innervate: killing a shocked enemy grants Innervation (the added
  // lightning channel reads s.innervatedUntil in supportBonuses).
  if(playerKill&&e.shockTime>0&&stats.innervateOnShockedKill)
    s.innervatedUntil=Math.max(s.innervatedUntil||0,
      s.elapsed+(stats.innervateDurationMs||8000)/1000);
  // Ice Bite: chance to gain a Frenzy Charge on killing a frozen enemy.
  if(playerKill&&shattered&&stats.iceBiteFrenzyChance&&s.charges?.enabled
      &&random(s)<Math.min(1,stats.iceBiteFrenzyChance))
    grantSkillCharge(s.charges,'frenzy');
  // Behead: killing a rare enemy steals one of its modifiers for 20s
  // into the same stolen-mod pool Headhunter uses (uniqueSystems).
  if(playerKill&&(e.rarity==='rare'||e.pack?.wasRare)
      &&stats.beheadStolenDurationMs&&e.monsterMods?.length){
    s.uniqueSystems??={stolen:[]};
    s.uniqueSystems.stolen??=[];
    const mod=e.monsterMods[Math.floor(random(s)*e.monsterMods.length)];
    s.uniqueSystems.stolen.push({mods:[mod],
      until:s.elapsed+stats.beheadStolenDurationMs/1000});
    if(s.uniqueSystems.stolen.length>40)
      s.uniqueSystems.stolen.splice(0,s.uniqueSystems.stolen.length-40);
  }
  // Cluster misc on-kill channels.
  {
    const skill=skillFor(s);
    const hitKill=playerKill&&context?.dotKill!==true;
    const ignited=e.ailments?.some(a=>a.kind==='ignite'&&a.remaining>0&&a.rate>0);
    if(stats.destroyOnKill||(stats.destroyIgnitedOnHitKill&&hitKill&&ignited)
      ||(stats.destroyCursedOnKill&&cursed)
      ||(stats.destroyOnHitKill&&hitKill))e.destroyed=true;
    if(playerKill&&stats.frenzyPowerChargeOnKillChance&&s.charges?.enabled
        &&random(s)<stats.frenzyPowerChargeOnKillChance){
      grantSkillCharge(s.charges,'frenzy');grantSkillCharge(s.charges,'power');
    }
    if(playerKill&&stats.lifeRecoverOnPoisonedKillPct
        &&e.ailments?.some(a=>a.kind==='poison'&&a.remaining>0))
      s.playerHp=Math.min(lifeRecoveryLimit(s,stats),
        s.playerHp+stats.fullLife*stats.lifeRecoverOnPoisonedKillPct);
    if(playerKill&&shattered&&stats.frenzyChargeOnShatterChance&&s.charges?.enabled
        &&random(s)<stats.frenzyChargeOnShatterChance)
      grantSkillCharge(s.charges,'frenzy');
    const explode=(chance,lifePct,type)=>{
      if(chance>0&&lifePct>0&&random(s)<chance){
        const amount=e.maxHp*lifePct;
        if(s.pendingExplosion&&s.pendingExplosion.type===type)s.pendingExplosion.amount+=amount;
        else if(!s.pendingExplosion)s.pendingExplosion={amount,type};
        else{
          s.pendingExplosions??=[];
          const existing=s.pendingExplosions.find(pending=>pending.type===type);
          if(existing)existing.amount+=amount;
          else s.pendingExplosions.push({amount,type});
        }
      }
    };
    if(hitKill&&s.equipment.weapon?.weaponType==='wand')
      explode(stats.explodeOnWandKillChance||0,stats.explodeOnWandKillLifePct||0,'chaos');
    if(hitKill&&skill.tags.includes('攻击'))
      explode(stats.explodeOnAttackKillChance||0,stats.explodeOnAttackKillLifePct||0,'physical');
    if(playerKill)explode(stats.explodeOnKillChance||0,stats.explodeOnKillLifePct||0,'chaos');
    // Awe and Terror: enemies killed near your placed banner may
    // explode (pack abstraction: the encounter is at the banner
    // while it is placed; the linger window does not count).
    if(placedBannersOf(s).some(banner=>banner.until>s.elapsed))
      explode(stats.bannerExplodeChance||0,stats.bannerExplodeLifePct||0,'physical');
    // Profane Bloom: cursed enemies you or your minions kill have
    // a 40% chance to explode for a quarter of their maximum life
    // as chaos. Per-member life in a pool pack, leader life in the
    // leader phase; settles on the next enemy like other explosions.
    if(cursed&&stats.profaneBloomChance
        &&(playerKill||e.allyKill||context?.dotKillSourceUnitId)
        &&random(s)<stats.profaneBloomChance){
      const life=e.pack&&e.pack.phase!=='leader'?e.pack.memberHp:e.maxHp;
      const amount=life*(stats.profaneBloomLifePct||.25);
      if(s.pendingExplosion&&s.pendingExplosion.type==='chaos')
        s.pendingExplosion.amount+=amount;
      else if(!s.pendingExplosion)s.pendingExplosion={amount,type:'chaos'};
      else{
        s.pendingExplosions??=[];
        const existing=s.pendingExplosions.find(pending=>pending.type==='chaos');
        if(existing)existing.amount+=amount;
        else s.pendingExplosions.push({amount,type:'chaos'});
      }
    }
    // Beacon of Madness: kills under Glorious Madness may explode for a
    // quarter of the enemy's life as chaos.
    if(playerKill&&stats.gloriousMadness)
      explode(stats.beaconMadnessExplodeChance||0,
        stats.beaconMadnessExplodeLifePct||0,'chaos');
    // Extractor Mentis: chance to grant Onslaught / Chaotic Might to
    // nearby enemies on kill (next spawn in the pack model).
    if(playerKill&&stats.grantEnemyOnslaughtOnKillChance
        &&random(s)<stats.grantEnemyOnslaughtOnKillChance)
      s.enemyOnslaughtNextUntil=s.elapsed+4;
    if(playerKill&&stats.grantEnemyChaoticMightOnKillChance
        &&random(s)<stats.grantEnemyChaoticMightOnKillChance)
      s.enemyChaoticMightNextUntil=s.elapsed+10;
    if(playerKill&&e.tauntUntil>s.elapsed)explode(1,stats.explodeOnTauntedKillChaosLifePct||0,'chaos');
    // Unique explode lines, each with its own kill condition and channel.
    // Great Old One's Tentacles: impales on the killed enemy reflect
    // their remaining stored damage to surrounding enemies (next pack).
    if(stats.impaleReflectChance&&e.impales?.length&&
        random(s)<stats.impaleReflectChance){
      const stored=e.impales.reduce((sum,layer)=>
        sum+(layer.damage||0)*(layer.hits||0),0);
      if(stored>0)explode(1,stored/Math.max(1,e.maxHp),'physical');
    }
    explode(1,stats.explodeOnAnyKillFireLifePct||0,'fire');
    // Infernal Cry: ash-covered enemies explode on death for 8% of
    // maximum life as fire (per-member life in a pool pack).
    if(e.infernalAshUntil>s.elapsed){
      const life=e.pack&&e.pack.phase!=='leader'?e.pack.memberHp:e.maxHp;
      const fraction=(GEM_LEVEL_DATA['pob-infernal-cry']?.constantStats
        ?.['infernal_cry_%_max_life_as_fire_on_death']??8)/100;
      // Secondary fire damage: fire/area/generic/elemental increased
      // applies (not spell), same channel as Death Walk above.
      const amount=life*fraction
        *(1+(stats.damagePct||0)+(stats.firePct||0)+(stats.areaPct||0)
          +(stats.elementalDamagePct||0));
      if(s.pendingExplosion&&s.pendingExplosion.type==='fire')
        s.pendingExplosion.amount+=amount;
      else if(!s.pendingExplosion)s.pendingExplosion={amount,type:'fire'};
      else{
        s.pendingExplosions??=[];
        const existing=s.pendingExplosions.find(pending=>pending.type==='fire');
        if(existing)existing.amount+=amount;
        else s.pendingExplosions.push({amount,type:'fire'});
      }
    }
    if(playerKill&&stats.fungalGroundStationary)
      explode(1,stats.explodeOnFungalKillChaosLifePct||0,'chaos');
    if(playerKill&&e.shockTime>0)
      explode(1,stats.explodeOnShockedKillLightningLifePct||0,'lightning');
    if(playerKill&&e.ailments?.some(ailment=>ailment.kind==='bleed'&&ailment.remaining>0))
      explode(1,stats.explodeOnBleedingKillPhysicalLifePct||0,'physical');
    if(context?.dotKill!==true){
      const killerUnit=Number.isSafeInteger(e.killCredit)?s.allies.units.find(unit=>unit.id===e.killCredit):
        e.killCredit&&typeof e.killCredit==='object'&&s.allies.units.includes(e.killCredit)?e.killCredit:null;
      if(killerUnit&&/zombie/.test(killerUnit.family||killerUnit.kind||''))
        explode(1,stats.explodeOnZombieKillFireLifePct||0,'fire');
    }
    if(playerKill&&stats.smokeCloudOnKillChance&&random(s)<stats.smokeCloudOnKillChance)
      s.smokeCloudUntil=s.elapsed+4;
    if(playerKill&&stats.elusiveOnKillChance&&random(s)<stats.elusiveOnKillChance)
      gainElusive(s,stats);
    if(playerKill&&stats.lifeOnIgnitedKill&&e.ailments?.some(a=>a.kind==='ignite'&&a.remaining>0))
      s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+stats.lifeOnIgnitedKill);
    if(playerKill&&stats.lifeOnChilledKillPct&&e.chillTime>0&&e.chill>0)
      s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+stats.fullLife*stats.lifeOnChilledKillPct);
  }
  if((e.isBoss||e.rarity==='rare')&&stats.attackSpeedOnRareKillPct)s.ascRareKillUntil=s.elapsed+20;
  // Abyss uniques: Lightpoacher gains a Spirit Charge on kill; Bubonic
  // Trail's Death Walk explodes the corpse for 5% of its life as fire
  // damage (not affected by spell damage modifiers; fire/area/generic
  // increased damage applies), settled on the next pack like the other
  // corpse-explosion channels.
  if(playerKill&&stats.spiritChargeOnKill)
    gainSpiritCharge(s,stats.spiritChargeCap||0);
  if(stats.deathWalk&&!e.destroyed){
    e.destroyed=true;
    const amount=e.maxHp*DEATH_WALK.corpseLifePct
      *(1+(stats.damagePct||0)+(stats.firePct||0)+(stats.areaPct||0)
        +(stats.elementalDamagePct||0));
    if(s.pendingExplosion&&s.pendingExplosion.type==='fire')s.pendingExplosion.amount+=amount;
    else if(!s.pendingExplosion)s.pendingExplosion={amount,type:'fire'};
    else s.pendingExplosion.amount+=amount;
  }
  // Mark of the Elder / Mark of the Shaper: 20% chance on kill to
  // trigger level 20 Tentacle Whip / Summon Volatile Anomaly, each
  // with its 2s cooldown. The killed enemy is gone, so the hit (and
  // the anomaly's Vortex) settles on the next pack, like the
  // corpse-explosion channels above.
  if(playerKill&&stats.tentacleWhipTrigger
    &&s.elapsed>=(s.tentacleWhipReadyAt||0)&&random(s)<TENTACLE_WHIP.chance){
    s.tentacleWhipReadyAt=s.elapsed+TENTACLE_WHIP.cooldown;
    const hit=tentacleWhipHit(stats,()=>random(s));
    if(hit.amount>0)(s.pendingMarkHits??=[]).push({amount:hit.amount,parts:hit.parts});
  }
  if(playerKill&&stats.volatileAnomalyTrigger
    &&s.elapsed>=(s.volatileAnomalyReadyAt||0)&&random(s)<VOLATILE_ANOMALY.chance){
    s.volatileAnomalyReadyAt=s.elapsed+VOLATILE_ANOMALY.cooldown;
    const hit=volatileAnomalyHit(stats,()=>random(s));
    if(hit.amount>0)(s.pendingMarkHits??=[]).push({
      amount:hit.amount,parts:hit.parts,dotRate:hit.dotRate,
      dotDuration:hit.dotDuration,chill:hit.chill});
  }
  triggerUniqueOnslaught(s,'kill',stats,
    {playerHitKill:playerKill&&context?.dotKill!==true});
  if(playerKill)fireUniqueSkillEvent(s,'kill',stats,
    uniqueSkillHelpers(s,stats,(enemy,kind,amount)=>recordEnemyDamage(enemy,kind,amount,null,s.elapsed,undefined,s)),
    {killedMaxHp:e.maxHp});
  const killer=Number.isSafeInteger(e.killCredit)?s.allies.units.find(unit=>unit.id===e.killCredit):
    e.killCredit&&typeof e.killCredit==='object'&&s.allies.units.includes(e.killCredit)?e.killCredit:null;
  const poisonedAtKill=typeof context?.poisonedAtKill==='boolean'?context.poisonedAtKill:
    e.ailments?.some(ailment=>ailment.kind==='poison'&&ailment.remaining>0);
  const dotKillOwned=context?.dotKill!==true||Number.isSafeInteger(context.dotKillSourceUnitId)&&context.dotKillSourceUnitId===killer?.id;
  // Noxious Strike: recover 0.5% of life per poison affecting
  // enemies you kill.
  if(playerKill&&stats.recoverLifePerPoisonOnKillPct){
    const poisons=(e.ailments||[])
      .filter(ailment=>ailment.kind==='poison'&&ailment.remaining>0).length;
    if(poisons>0)s.playerHp=Math.min(lifeRecoveryLimit(s,stats),
      s.playerHp+stats.fullLife*stats.recoverLifePerPoisonOnKillPct*poisons);
  }
  // Focal Point: your mark transfers to another enemy when the
  // marked enemy dies (next spawn in the pack model), keeping its
  // remaining duration.
  if(stats.markTransferOnDeath&&e.curseGems){
    for(const [id,entry] of Object.entries(e.curseGems))
      if(id.includes('mark')&&entry.until>s.elapsed)
        s.pendingMarkTransfer={id,entry:{...entry}};
  }
  if(killer&&poisonedAtKill&&dotKillOwned&&stats.minionLifeOnPoisonedKillPct>0){
    killer.hp=Math.min(killer.maxHp,killer.hp+killer.maxHp*stats.minionLifeOnPoisonedKillPct);
  }
  const minionOnslaughtChance=clamp(stats.minionOnslaughtOnKillChance||0,0,1);
  if(killer&&minionOnslaughtChance>0&&random(s)<minionOnslaughtChance)killer.onslaughtUntil=s.elapsed+4;
  if(playerKill&&stats.phasingOnKillChance&&random(s)<stats.phasingOnKillChance)
    s.phasingUntil=s.elapsed+(stats.phasingOnKillDuration||4);
  if(playerKill&&stats.arcaneSurgeOnKillChance&&random(s)<stats.arcaneSurgeOnKillChance)
    s.arcaneSurgeUntil=s.elapsed+4; // Arcane Surge buff base duration
  if(playerKill&&stats.consecratedOnMeleeKillChance&&skillFor(s).tags.includes('近战')
    &&random(s)<stats.consecratedOnMeleeKillChance)
    createGround(s,'consecrated',stats.consecratedOnMeleeKillDuration||4,stats);
  // Fearsome Warrior: intimidate nearby enemies on melee kill. In the
  // single-target pack model the nearby enemies are the next spawn.
  if(playerKill&&stats.intimidateOnMeleeKillChance&&skillFor(s).tags.includes('近战')
    &&random(s)<stats.intimidateOnMeleeKillChance)
    s.intimidateNextUntil=s.elapsed+(stats.intimidateOnMeleeKillDuration||4);
  if(playerKill)uniqueStatesOnKill(s,stats,uniqueStatesCtx(s,stats,{enemy:e,
    shocked:e.shockTime>0,frozen:shattered,
    ignited:e.ailments?.some(a=>a.kind==='ignite'&&a.remaining>0),
    igniteRate:e.ailments?.find(a=>a.kind==='ignite')?.rate||0,
    scorched:e.ailments?.some(a=>a.kind==='scorch'&&a.remaining>0),
    poisoned:poisonedAtKill,
    poisonRate:(e.ailments||[]).filter(a=>a.kind==='poison')
      .reduce((sum,a)=>sum+a.rate,0),
    enemyPoisonCount:(e.ailments||[]).filter(a=>a.kind==='poison').length}));
  if(s.charges.enabled){
    chargeEvent(s.charges,e.isBoss?'boss-kill':'kill',{power:1,endurance:1},()=>random(s));
    rollChargeEvent(s.charges,'kill',stats,()=>random(s));
    if(playerKill&&shattered)rollChargeEvent(s.charges,'killFrozenEnemy',stats,()=>random(s));
  if(playerKill&&shattered&&stats.consecratedOnShatter)createGround(s,'consecrated',CONSECRATED_DURATION,stats);
  }
  uniqueSystemsOnKill(s,stats,e,uniqueStatesCtx(s,stats,{skill:skillFor(s)}));
  if(playerKill)uniqueFlaskOnKill(s,stats,{rng:()=>random(s),enemy:e,
    explode:(chance,lifePct,type)=>{if(chance>0&&random(s)<chance){
      const amount=e.maxHp*lifePct;
      if(s.pendingExplosion&&s.pendingExplosion.type===type)s.pendingExplosion.amount+=amount;
      else if(!s.pendingExplosion)s.pendingExplosion={amount,type};
      else{s.pendingExplosions??=[];const ex=s.pendingExplosions.find(x=>x.type===type);
        if(ex)ex.amount+=amount;else s.pendingExplosions.push({amount,type});}}},
    monsterMods:monsterModEffects(e),
    soulEater:()=>{uniqueStates(s).soulEaterUntil=s.elapsed+20;}});
  onMinionEnemyKill(s,stats,supportBonuses(s,stats));
  const zone=currentArea(s),active=s.activeMap,mods=mapBonuses(s),seconds=Math.max(.25,s.elapsed-(e.startedAt??Math.max(0,s.elapsed-.25))),direct=e.directDamage||0,dot=e.dotDamage||0,cull=e.cullDamage||0,total=direct+dot+cull;
  s.combatTelemetry??=[];s.combatTelemetry.push({name:e.name,seconds:round(seconds),direct:round(direct),dot:round(dot),cull:round(cull),total:round(total),dps:round(total/seconds),at:s.elapsed,isBoss:!!e.isBoss});if(s.combatTelemetry.length>8)s.combatTelemetry.splice(0,s.combatTelemetry.length-8);
  const run=s.expedition?.run,campaign=!active&&!run;
  const meter=s[forecastMeter];
  if(meter&&e.isBoss&&e.startedAt>=meter.start){meter.bosses++;meter.time+=seconds;}
  s.kills++;
  if(campaign){s.zoneKills[s.zoneId]++;s.failedEncounter=false;}

  const rewards=experienceRewards(s);
  const tier=MONSTER_RARITY[e.rarity]||MONSTER_RARITY.normal;
  const xp=Math.round((e.isBoss?rewards.boss:rewards.normal)*(e.isBoss?1:tier.xp)
    *Math.max(0,1+(stats.experiencePct||0)));
  s.xp+=xp;
  const gemLevelChanged=grantEquippedGemXp(s,xp,stats);
  addLog(s,e.isBoss||e.rarity==='rare'?'boss':'combat',`击败 ${monsterDisplayName(e)}，获得 ${xp} 经验。`);
  if(e.isBoss){
    s.bossKills++;
    if(active){const up=PANTHEON_GODS.flatMap(g=>g.upgrades).find(u=>u.mapEn===MAP_CATALOG[active.item.layout]?.en);
      if(up&&!(s.pantheonUpgrades||[]).includes(up.id)){s.pantheonUpgrades=[...(s.pantheonUpgrades||[]),up.id];addLog(s,'loot','神圣之瓶捕获灵魂，万神殿升级解锁。');}}
    if(active&&s.mapHunt){
      const h=huntFor(s.mapHunt),seals=s.hunt.seals;
      seals[h.id]=(seals[h.id]||0)+1;
      addLog(s,'loot',`地图追猎 · ${h.name}印记 +1，持有 ${seals[h.id]} 枚。`);
    }
    if(campaign){
      if(e.huntId)addLog(s,'loot',huntReward(s,huntFor(e.huntId),random(s),generateItem,zone.level,storeDrop));
      if(++s.bosses[s.zoneId]===1){
        const questPoints=campaignQuestPointsForZone(s.zoneId);
        if(questPoints)addLog(s,'loot','获得 '+questPoints+' 点剧情天赋。');
        addLog(s,'loot',`首通${zone.name}！`);
      }
      if(!zone.optional)s.highestZone=Math.max(s.highestZone,nextMainlineZone(s.zoneId)??FINAL_ZONE);
      if(unlockMaps(s))addLog(s,'system','获得 3 张 T1 地图。异界地图、星烬远征与余烬裂隙已解锁。');
    }
  }
  settleLeagueEncounter(s,e,zone);
  if(e.isBoss&&active){
    // 古灵：T14+ 影响地图首领计数，14/28 张掉邀请图。
    if(s.eldritch?.influence){
      const r=recordMapBossKill(s.eldritch,{tier:active.item.tier,
        influence:active.eldritchInfluence||s.eldritch.influence});
      s.eldritch=r.state;
      if(r.counted)addLog(s,'loot',`古灵进度 ${r.progress.current}/28${r.invitation?`，获得${r.invitation.nameZh}！`:''}`);
    }
    // 万神殿升级捕获目标在奖励区标注（见 app godChip），此处真捕获已在上方。
  }
  // 装备与通货按成员判定（成员死亡时已逐个结算，此处补齐剩余成员）。
  reconcilePack(s,stats);
  settleRemainingMembers(s,stats,
    playerKill&&context?.dotKill!==true&&!!e.critKillMark);
  rollEncounterDrops(s,stats,zone,{isBoss:e.isBoss,rarity:e.rarity,active,run});
  const previousLevel=s.level;
  while(s.xp>=xpForLevel(s.level)&&s.level<100){s.xp-=xpForLevel(s.level);s.level++;s.playerHp=getStats(s).maxHp;addLog(s,'level',`升至 ${s.level} 级，获得 1 点天赋。${s.level===20?'升华职业已解锁！':''}`);}
  advanceIncubator(s,zone,1);
  const finished=active&&++active.kills>=LOOT_TUNING.bossEvery.map;
  if(active&&!finished&&s.eldritch?.influence&&active.kills%10===0
      &&!s.leagueUi?.altar&&s.leagueUi?.altarRun){
    try{s.leagueUi.altar=rollAltar(s.eldritch,()=>random(s),
      {activeDownsideIds:s.leagueUi.altarRun.choices.map(c=>c.downside.id)});
      addLog(s,'boss','异能祭坛出现：在世界页二选一。');}catch{/* 负面已取完 */}
  }
  if(finished)finishMap(s);
  const travel=e.isBoss&&campaign&&s.autoAdvance&&nextMainlineZone(s.zoneId)!==null&&s.level>=advanceLevel(s);
  if(travel){
    s.zoneId=nextMainlineZone(s.zoneId);s.retreat=null;soulRipperLoseCharges(s);
    addLog(s,'travel',`自动推进至${ZONES[s.zoneId].name}。`);
  }
  const changed=s.level!==previousLevel||gemLevelChanged||finished||travel;
  if(changed){stats=getStats(s);s.mana=Math.min(s.mana,stats.manaCap);syncManaFlask(s,stats);}
  if(s.level===100)s.xp=Math.min(s.xp,xpForLevel(100));
  const lifeFraction=stats.lifeOnKillPct+(cursed?stats.lifeOnCursedKillPct:0);
  const tinctureActive=(s.flasks||[]).some(slot=>isTincture(slot.flask)&&slot.tinctureActive);
  const manaFraction=stats.manaOnKillPct+(cursed?stats.manaOnCursedKillPct:0)+
    (tinctureActive?stats.tinctureManaOnKill||0:0);
  const recovery=stats.lifeOnKill+stats.fullLife*lifeFraction+stats.maxHp*(.035+supportBonuses(s,stats).leech);
  s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+recovery);
  s.mana=Math.min(stats.manaCap,s.mana+stats.manaOnKill+stats.maxMana*manaFraction);
  s.barrier=Math.min(stats.barrierMax,s.barrier+stats.esOnKill+stats.barrierMax*(stats.esOnKillPct+(cursed?stats.esOnCursedKillPct||0:0)));
  s.enemy=null;setDeploymentTarget(s.deployments,null);
  if(run){const text=expeditionKill(s,e.isBoss);if(text)addLog(s,'boss',text);}
  return changed;
}
function equipmentRarity(s,boss,multiplier){
  const shares=rarityShares(multiplier,boss);
  if(random(s)<shares.unique)return 'unique';
  const chance=random(s);
  if(boss)return chance<shares.rare?'rare':'magic';
  if(chance<shares.rare)return 'rare';
  return chance<shares.rare+shares.magic?'magic':'normal';
}
// Boss victories unlock immediately. Only automatic travel waits for the XP band.
export function advanceLevel(s){
  const nextId=nextMainlineZone(s.zoneId);const next=nextId===null?null:ZONES[nextId];if(!next)return Infinity;
  let level=next.level;
  while(level>1&&level-1+experienceSafeRange(level-1)>=next.level)level--;
  return Math.max(level,s.retreat?.retryAt||0);
}
function lifeLog(s){return s.lifeLog??={seconds:0,active:0,flasks:0,lifeLeech:0,manaLeech:0,igniteRecovery:0,death:null};}
function checkLifeLog(s){
  const m=s.lifeLog;if(m===undefined)return;
  const valid=n=>Number.isFinite(n)&&n>=0&&n<=1e18;
  const d=m?.death;
  if(!m||!['seconds','active','flasks','lifeLeech','manaLeech','igniteRecovery'].every(k=>valid(m[k]))||m.active>m.seconds||!Number.isSafeInteger(m.flasks)||
    (d!==null&&(!d||!['at','hp','raw','mitigated','absorbed','diverted'].every(k=>valid(d[k]))||typeof d.heavy!=='boolean'||!['enemy','area'].every(k=>typeof d[k]==='string'&&d[k].length<=160))))throw Error('生存记录无效。');
}
export function survivalReport(s,r=getStats(s)){
  const m=s.lifeLog||lifeLog({});
  const manaThreshold=r.maxHp*r.manaBeforeLife/(1-r.manaBeforeLife);
  const manaPool=r.manaCap+(r.eldritchBattery?r.barrierMax:0);
  const manaBuffer=Math.min(manaPool,manaThreshold);
  const shieldPool=r.eldritchBattery?0:r.barrierMax;
  const pool=r.maxHp+shieldPool+manaBuffer;
  const resistance={fire:r.fireResistance,cold:r.coldResistance,lightning:r.lightningResistance,chaos:r.chaosImmune?1:r.chaosResistance};
  const defenses={physicalReduction:r.additionalPhysicalReduction??r.physicalReduction,armor:r.armourForReduction??r.armor,physicalReductionCap:r.imbalancedGuard?.5:.9,resistance};
  // Armour reduction depends on the real hit size
  // (Armour/(Armour+5xhit)); pricing it at a 1-point hit read as
  // near-100% reduction and inflated physical max-hit/EHP. Price
  // both at the current area monster's base hit (map damage mods
  // included), the same hit expectedIncoming settles in combat.
  const zone=currentArea(s);
  const typicalHit=Math.max(1,monsterStats(zone,false,
    s.activeMap?0:s.riftTier,!!s.activeMap).damage*mapBonuses(s).damage);
  const {parts}=measureHit({damageParts:{physical:typicalHit,fire:typicalHit,
    cold:typicalHit,lightning:typicalHit,chaos:typicalHit},defenses});
  parts.physical=measureHit({damageParts:shiftPhysicalDamage(
    {physical:typicalHit},r),defenses}).total;
  const limits=Object.fromEntries(Object.entries(parts)
    .map(([k,x])=>[k,pool/(x/typicalHit)]));
  const area={zoneId:s.zoneId,activeMap:s.activeMap,enemy:null};
  const expected=expectedIncoming(area,r,typicalHit)/typicalHit*(1-r.evasion);
  return {...m,death:m.death&&{...m.death},coverage:m.seconds?m.active/m.seconds:0,ehp:pool/expected,limits,typicalHit,evasion:r.evasion,block:r.block,spellBlock:r.spellBlock,regen:r.zealotsOath||r.vaalPact?0:r.regen};
}
function defeat(s){
  if (s.enemy) fireTrigger(s, 'death', (enemy,kind,amount,sourceUnitId,threatTarget)=>recordEnemyDamage(enemy,kind,amount,sourceUnitId,s.elapsed,threatTarget,s));
  delete s.rechargeStartedAt;
  s.manaFlask.remaining=s.manaFlask.rate=0;
  s.flaskHealingRate=0;
  s.recent={};
  s.rage=newRage();
  s.recoup=newRecoup();
  s.delayedLifeLoss = [];
  s.vaalBuffs = [];
  s.activeEffects = [];
  s.wardBrokenUntil=0;
  s.wardUntil=0;s.flareUntil=0;clearPlayerAilments(s);
  s.clearProgress=0;
  // Shackles of the Wretched: grant Frenzy Charges to allies on Death.
  // Allies are dismissed and respawn takes 8s while charges last 4s, so
  // the grant is recorded and delivered when allies are resummoned
  // after respawn, with the charge timer starting at delivery.
  const deathStats=getStats(s);
  const deathFrenzy=deathStats.frenzyToAlliesOnDeath||0;
  s.pendingAllyFrenzy=deathFrenzy>0?Math.round(deathFrenzy):0;
  // Maligaro's Lens: nearby allies Recover 1% of your Maximum Life
  // when you Die. Allies are dismissed on death, so like the Shackles
  // frenzy grant the recovery is recorded and delivered to allies
  // resummoned after respawn (no allies = forfeited).
  s.pendingAllyRecover=deathStats.allyRecoverOnDeathPct>0
    ?deathStats.fullLife*deathStats.allyRecoverOnDeathPct:0;
  const minionSource=s.allies.mode==='minion'&&skillFor(s)?.effects?.minion?s.skillId:null;
  dismiss(s);
  if(minionSource)s.allies.sourceSkillId=minionSource;
  clearWarcryEffects(s);
  s.charges.stacks=createCharges().stacks;
  s.leech=createLeechState();
  s.ghostShrouds=0;delete s.elementalOverloadUntil;delete s.divineShieldPrevented;delete s.letheDotSince;
  s.deaths++;s.recovery=8;s.enemy=null;setDeploymentTarget(s.deployments,null);s.attackTimer=s.enemyTimer=s.barrier=s.fortifyTimer=s.fortifyStacks=s.flaskHealing=s.stunTimer=0;
  let message='8 秒后在原地复苏。';
  if(s.expedition?.run){
    message=expeditionDeath(s);s.recovery=0;s.playerHp=getStats(s).maxHp;
  }else if(s.activeMap){
    if(--s.activeMap.portals===0){s.activeMap=null;message='传送门已耗尽，地图关闭，8 秒后返回饲槽。';}
    else message=`剩余 ${s.activeMap.portals} 道传送门，8 秒后复苏。`;
  }else if(s.riftTier>0&&s.failedEncounter){
    // A rift is a manually chosen challenge. Never turn it into an unattended
    // lower campaign farm, or charge for endless attempts on the same enemy.
    s.running=false;s.timeRemainder=0;s.recovery=0;s.failedEncounter=false;s.playerHp=getStats(s).maxHp;
    message=`裂隙 ${s.riftTier} 层连续失利，已在营火复苏并暂停。可调整构筑重试，或在区域选择中降低层数。`;
  }else if(!s.riftTier){
    // Campaign death always retreats one mainline zone (user decision
    // 2026-12-30); only Act 1's first area has nowhere to retreat to
    // and stops. Map portals / rift / expedition keep their own rules.
    if(s.zoneId>0){
      s.riftTier=0;s.zoneId=prevMainlineZone(s.zoneId);s.failedEncounter=false;
      s.retreat={retryAt:Math.min(101,s.level+2)};
      message=`退守${ZONES[s.zoneId].name}，8 秒后复苏。可随时手动再战。`;
    }else{
      s.running=false;s.timeRemainder=0;s.recovery=0;s.playerHp=getStats(s).maxHp;
      message='已在第一章第一节无处退守，营火复苏并暂停，请调整装备或技能再出发。';
    }
  }else s.failedEncounter=true; // rift first loss: one retry, second stops above
  addLog(s,'system',`倒下了。${message}`);
}
export const flaskFraction=(s,stats=getStats(s))=>.3*(1+s.flaskQuality/100)*(1+s.flaskEffect+stats.flaskEffectPct)*(1+stats.flaskPct);
export const flaskCost=(s,stats=getStats(s))=>Math.max(1,round((s.flaskEffect>0?15:10)*(1-stats.flaskChargeUsePct)));
export function lifeFlaskRecovery(s,stats=getStats(s)){
  // Original life flasks recover over their duration: duration modifiers
  // increase both the total and the time, recovery speed compresses the
  // same total into less time.
  const fraction=flaskFraction(s,stats);
  const durationMod=Math.max(0,1+stats.flaskDurationPct);
  const speed=Math.max(.1,(1+stats.flaskLifeRecoveryRatePct)*(1+stats.flaskRecoveryRatePct));
  return {duration:3*durationMod/speed,fraction:fraction*durationMod*stats.lifeRecoveryMod,rate:stats.maxHp*fraction*speed/3};
}
// Cluster flask on-use hooks, shared by life/mana/utility flask use:
// Spiked Concoction (Alchemist's Genius), Mender's Wellspring (remove
// bleeding on life flask), Liquid Inspiration (power charge on mana
// flask).
function onFlaskUse(s,stats,kind){
  uniqueStatesOnFlaskUse(s);
  if(stats.flaskCleanse&&s.playerAilments){
    const ailments=s.playerAilments;
    if(ailments.ignite>0)ailments.ignite=0;
    else if(ailments.chill>0)ailments.chill=0;
    else if(ailments.shock>0)ailments.shock=0;
    else if(ailments.freeze>0)ailments.freeze=0;
    else if(ailments.bleeds?.length)ailments.bleeds=[];
  }
  if(stats.alchemistGeniusOnFlaskUse)
    s.alchemistGeniusUntil=Math.max(s.alchemistGeniusUntil||0,s.elapsed+4);
  if((kind==='life'||kind==='hybrid')&&stats.removeBleedingOnLifeFlask&&s.playerAilments)
    s.playerAilments.bleeds=[];
  if((kind==='mana'||kind==='hybrid')&&stats.powerChargeChanceOnManaFlask&&s.charges?.enabled
    &&random(s)<Math.min(1,stats.powerChargeChanceOnManaFlask))
    grantSkillCharge(s.charges,'power');
  // Indigon: recover a percentage of life when you use a Mana Flask.
  if(kind==='mana'&&stats.indigonManaFlaskLifeRecoverPct)
    s.playerHp=Math.min(lifeRecoveryLimit(s,stats),
      s.playerHp+stats.fullLife*stats.indigonManaFlaskLifeRecoverPct);
  if((kind==='life'||kind==='hybrid')&&stats.lifeFlaskLowLifeRecoverPct
      &&s.playerHp<=stats.fullLife*.5)
    s.playerHp=Math.min(lifeRecoveryLimit(s,stats),
      s.playerHp+stats.fullLife*stats.lifeFlaskLowLifeRecoverPct);
  if((kind==='mana'||kind==='hybrid')&&stats.manaFlaskRemoveElementalAilment
      &&s.playerAilments){
    const pa=s.playerAilments,active=[];
    if(pa.ignite>0)active.push('ignite');
    if(pa.freeze>0)active.push('freeze');
    if(pa.chill>0)active.push('chill');
    if(pa.shock>0)active.push('shock');
    if(active.length){
      const pick=active[Math.floor(random(s)*active.length)];
      if(pick==='ignite'){pa.ignite=0;pa.rate=0;}
      else if(pick==='chill'){pa.chill=0;pa.chillEffect=0;}
      else pa[pick]=0;
    }
  }
  if((kind==='life'||kind==='hybrid')&&stats.lifeFlaskRemoveNonElementalAilment
      &&s.playerAilments?.bleeds?.length)
    s.playerAilments.bleeds.shift();
}
function drinkFlask(s,stats){
  const cost=flaskCost(s,stats);
  // A slot life recovery already settling also blocks the legacy flask:
  // tickFlaskRecovery would discard it instead of stacking.
  const slotLifeActive=(s.flasks||[]).some(slot=>slot.flask&&slot.flask.kind!=='tincture'&&slot.lifeRateUntil>s.elapsed);
  // 通用规则：满血也能喝生命药剂，判定层不因满血拒绝（自动策略仍按阈值）。
  if(stats.cantUseLifeFlasks||s.recovery>0||s.playerHp<=0||s.flaskCharges<cost||s.flaskCooldown>0||s.flaskHealing>0||slotLifeActive)return false;
  // 不消耗充能几率（腰带工艺/升华）与槽位药剂同口径。
  if(!(stats.flaskNoConsumeChance&&random(s)<stats.flaskNoConsumeChance))
    s.flaskCharges=round(s.flaskCharges-cost);
  s.flaskCooldown=8;
  s.recent.lifeFlask=s.elapsed;
  lifeLog(s).flasks++;
  const healing=lifeFlaskRecovery(s,stats);
  s.flaskHealing=healing.duration;
  s.flaskHealingRate=healing.rate*(1-(stats.flaskLifeRecoveryLessPct||0))*(stats.supremeDecadence?.7:1);
  onFlaskUse(s,stats,'life');
  return true;
}
function addAilment(enemy,kind,rate,remaining,metadata={}){
  if(rate<=0||remaining<=0)return;
  const ailment={kind,rate,remaining};
  enemy.ailments??=[];
  if(kind==='native-dot'){
    const repeatPolicy=metadata.repeatPolicy??'strongest';
    Object.assign(ailment,{damageType:metadata.damageType,repeatPolicy,sourceActionId:metadata.sourceActionId,
      fullDuration:remaining,
      ...(metadata.maxStacks?{maxStacks:metadata.maxStacks}:{})});
    const sameSource=enemy.ailments.filter(effect=>effect.kind==='native-dot'&&effect.damageType===metadata.damageType&&effect.sourceActionId===metadata.sourceActionId);
    if(repeatPolicy==='strongest'){
      enemy.ailments=enemy.ailments.filter(effect=>!sameSource.includes(effect));
    }else if(repeatPolicy==='stacking'&&sameSource.length>=metadata.maxStacks){
      const oldest=sameSource.reduce((current,effect)=>effect.remaining<current.remaining?effect:current);
      enemy.ailments.splice(enemy.ailments.indexOf(oldest),1);
    }
  }
  enemy.ailments.push(ailment);
  return ailment;
}
function applyAttackHitDebuffs(s,e,stats,skill){
  const intimidateChance=clamp(stats.intimidateChance||0,0,1);
  if(intimidateChance>0&&random(s)<intimidateChance)e.intimidateUntil=s.elapsed+4;
  // Shrieking Bolts: chance to taunt on projectile hit.
  const tauntChance=clamp(stats.tauntOnProjectileHitChance||0,0,1);
  if(tauntChance>0&&skill?.tags.includes('投射物')&&random(s)<tauntChance)
    applyTaunt(e,{kind:'player'},s.elapsed,3*(1+(stats.tauntDurationPct||0)));
  const blindChance=clamp(stats.blindChance||0,0,1);
  if(blindChance>0&&random(s)<blindChance){
    const duration=Math.max(0,4*(1+(stats.blindDurationPct||0)));
    if(duration>0){
      e.blindUntil=s.elapsed+duration;
      e.blindEvasionReduction=clamp(.2*(1+(stats.blindEffectPct||0)),0,1);
      // Retaliation Charm: blind you inflict is reflected to you.
      if(stats.blindReflect&&!stats.blindImmune){
        s.playerBlindEffect=Math.max(s.playerBlindUntil>s.elapsed?s.playerBlindEffect||.2:0,e.blindEvasionReduction);
        s.playerBlindUntil=Math.max(s.playerBlindUntil||0,s.elapsed+duration);
      }
    }
  }
}
function grantFortification(s,stats={},duration=6){
  const gain=1+Math.floor((stats.fortifyGainPct||0)
    +(s.enemy?.isBoss?stats.fortifyGainVsUniquePct||0:0));
  s.fortifyStacks=Math.min(20+Math.floor(stats.fortifyMaxBonus||0),s.fortifyStacks+gain);
  s.fortifyTimer=duration*(1+(stats.fortifyDurationPct||0));
  uniqueStatesOnGainFortification(s,{rng:()=>random(s)});
}
// hitContext: {enemyFullLife, stunned} captured by settleCombatHit before
// this hit's damage/stun roll landed (crush-on-full-life, ignite from a
// stunning melee hit).
function applyHitEffects(s,stats,support,skill,crit,damageRoll=1,repeatScale=1,fullLife=false,actionCount=s.actionCount,hitContext={}){
  const e=s.enemy,fx=skill.effects,isAttack=skill.tags.includes('攻击');
  // Flasks adjacent to an active Tincture gain charges when you Hit an
  // Enemy with a Melee Weapon, no more than once every second.
  if(stats.tinctureAdjacentFlaskCharges&&skill.tags.includes('近战')&&
      s.elapsed-(s.tinctureAdjacentAt??-99)>=1){
    const slots=s.flasks||[];let granted=false;
    slots.forEach((slot,i)=>{
      if(!isTincture(slot.flask)||!slot.tinctureActive)return;
      for(const j of [i-1,i+1]){
        const neighbour=slots[j];
        if(neighbour?.flask&&!isTincture(neighbour.flask)){
          neighbour.charges=Math.min(flaskChargesMax(neighbour.flask),
            (neighbour.charges||0)+stats.tinctureAdjacentFlaskCharges);
          granted=true;
        }
      }
    });
    if(granted)s.tinctureAdjacentAt=s.elapsed;
  }
  // Decay support inflicts on hit: 8 seconds, one instance, strongest
  // refreshes (duration modifiers do not apply to Decay).
  if(stats.decayRate>0&&e.hp>0){
    const rate=stats.decayRate*damageRoll*repeatScale
      *(support.deploymentDamageScale||1)
      *conditionHitFactor(support,{fullLife});
    const existing=(e.ailments||[]).find(a=>a.kind==='decay'&&a.decaySupport);
    if(existing){existing.rate=Math.max(existing.rate,rate);existing.remaining=8;}
    else{const applied=addAilment(e,'decay',rate,8);if(applied)applied.decaySupport=1;}
  }
  // Trinity / Unholy Trinity resonance from this hit's highest type.
  if((support.trinity||support.unholyTrinity)&&e.hp>0){
    const parts=stats.damageParts||{};
    const max=Math.max(0,...Object.values(parts));
    if(max>0){
      const highest=Object.keys(parts).filter(type=>parts[type]>=max*(1-1e-9));
      if(support.trinity)noteResonanceHit(s,'resonance',highest);
      if(support.unholyTrinity)noteResonanceHit(s,'unholyResonance',highest);
    }
  }
  const alchemist=alchemistGround(s,e);
  if(alchemist?.flaskCharges&&s.elapsed-(e.alchemistFlaskAt??-99)>=3){
    e.alchemistFlaskAt=s.elapsed;
    s.flaskCharges=Math.min(30,(s.flaskCharges||0)+alchemist.flaskCharges);
    for(const slot of s.flasks||[])if(slot.flask)slot.charges=Math.min(flaskChargesMax(slot.flask),slot.charges+alchemist.flaskCharges);
  }
  // Deployment damage multipliers (totem less, Blastchain per-detonation
  // more, mirage/spellslinger/trigger less-more) are damage multipliers,
  // not hit-only: ailments from those hits scale with them too.
  const ailmentScale=damageRoll*repeatScale*(support.deploymentDamageScale||1)*
    conditionHitFactor(support,{fullLife})*
    (support.ruthless&&actionCount%(support.ruthlessPeriod||3)===0?1+support.ruthless:1);
  // Cruelty: hits grant the player Cruelty for 4 seconds; its more
  // Damage over Time is (5/6)*(hit/enemy max life)^0.2 scaled by
  // increased Cruelty effect, capped at 40% (3.19). Minions cannot
  // gain Cruelty, so this only runs on the player's own hits.
  if(support.crueltyOnHit&&e.hp>0&&e.maxHp>0){
    const hitDamage=(stats.triggerBase||0)*ailmentScale;
    const magnitude=Math.min(.4,5/6*Math.pow(hitDamage/e.maxHp,.2)
      *(1+(support.crueltyEffectPct||0)));
    s.crueltyMorePct=(s.crueltyUntil||0)>s.elapsed
      ?Math.max(s.crueltyMorePct||0,magnitude):magnitude;
    s.crueltyUntil=s.elapsed+(support.crueltyDurationMs||4000)/1000;
  }
  // Elemental Overload: ailments never count as being from critical strikes.
  // Perfect Agony (3.19) does not restrict ailment application: crit
  // ailments gain the DoT-multiplier bonus below, non-crit ailments apply
  // normally, and crits still deal extra hit damage (hit damage is -30%).
  const ailmentCrit=crit&&!stats.elementalOverload;
  if(ailmentCrit&&(stats.critColdAilmentsFlask||stats.critLightningAilmentsFlask)){
    // Stormblood: all damage from critical strikes can apply the
    // element's ailments; chill/shock land on crit, freeze keeps its
    // normal chance roll below.
    if(stats.critColdAilmentsFlask&&e.hp>0){
      e.chill=monsterAilmentMagnitude(e,'chill',.1,stats.nonDamagingAilmentEffect+(stats.chillEffectPct||0),stats.chillMaxEffect||.3);
      e.chillTime=Math.max(e.chillTime||0,2*(1+stats.ailmentDurationPct+stats.elementalAilmentDurationPct+stats.coldAilmentDurationPct));
      s.recent.chillEnemy=s.elapsed;
    }
    if(stats.critLightningAilmentsFlask&&e.hp>0){
      e.shock=monsterShockMagnitude(e,.1,stats.nonDamagingAilmentEffect+(stats.shockEffectPct||0),.5+(stats.maxShockEffectPct||0),1+(stats.shockAsThoughMorePct||0));
      e.shockTime=Math.max(e.shockTime||0,2*(1+stats.ailmentDurationPct+stats.elementalAilmentDurationPct+stats.lightningAilmentDurationPct));
      s.recent.shockEnemy=s.elapsed;
      if(stats.heraldThunderStormOnShock&&stats.heraldThunderStorm)
        s.heraldStormUntil=s.elapsed+6;
    }
  }
  const canAilment=true;
  const baseCritScale=ailmentCrit?1.5:1;
  const agonyDot=ailmentCrit?perfectAgonyDotBonus(stats):0;
  const duration=support.ailmentDuration||1;
  // "Critical Strikes with Daggers Poison the Enemy" passive.
  const daggerCritPoison=stats.daggerCritPoison&&ailmentCrit&&isAttack
    &&(s.equipment.weapon?.weaponType==='dagger'||stats.countsAsAllOneHandedMelee);
  const poisonChance=daggerCritPoison?1:stats.poisonAllDamageVsVined&&
    e.vineUntil>s.elapsed&&(e.vineStacks||0)>=3?1:
    Math.min(1,(fx.poisonChance||0)+(support.poisonChance||0)+stats.poisonChance)*(1-(stats.mapAvoidPoisonBleedImpale||0));
  const wasPoisoned=e.ailments?.some(a=>a.kind==='poison'&&a.remaining>0&&a.rate>0);
  const wasBleeding=e.ailments?.some(a=>a.kind==='bleed'&&a.remaining>0&&a.rate>0);
  const wasChilled=e.chillTime>0&&e.chill>0;
  // B7 ailment eligibility / restrictions. Non-crit hits with
  // nonCritNoDamage (The Winds of Fate) deal no damage, so their
  // damaging ailments have no base either.
  const damagingBlocked=stats.nonCritNoDamage&&!crit;
  const poisonStacksNow=(e.ailments||[]).filter(a=>a.kind==='poison'&&a.remaining>0).length;
  const triggeredPoison=stats.triggeredSpellHit&&stats.triggeredSpellsCanPoison;
  const vinedPoison=stats.poisonAllDamageVsVined&&
    e.vineUntil>s.elapsed&&(e.vineStacks||0)>=3;
  const poisonEligible=ailmentEligibleAmount(stats,'poison',stats.damageParts)>0
    ||triggeredPoison||vinedPoison;
  if(canAilment&&!damagingBlocked&&poisonEligible&&poisonChance>0&&!support.brutality
      &&!(stats.cannotPoisonAtStacks&&poisonStacksNow>=stats.cannotPoisonAtStacks)
      &&random(s)<poisonChance){
    const seconds=(fx.poisonDuration ?? 2)*duration
      *(1+stats.poisonDurationPct+(stats.ailmentDurationPct||0))
      *(1-(stats.poisonDurationLessPct||0))/(1+stats.poisonFaster);
    let poisonRate=stats.ailmentRates.poison*ailmentScale*baseCritScale;
    if(support.fist?.ailmentDamageMore&&s.fistBoostedUntil===s.elapsed)poisonRate*=support.fist.ailmentDamageMore;
    if((triggeredPoison||vinedPoison)&&
        !ailmentEligibleAmount(stats,'poison',stats.damageParts)){
      // Panel rate only counts native poison types; a triggered spell
      // poisons with its whole hit.
      const native=(stats.damageParts.physical||0)+(stats.damageParts.chaos||0);
      const total=Object.values(stats.damageParts).reduce((a,v)=>a+v,0);
      if(native>0)poisonRate*=total/native;
    }
    // Low Tolerance / Steady Torment: increased-pool and DoT-multiplier
    // additions scale the rate by the ratio of the new pool to the old.
    if(!wasPoisoned&&stats.poisonDamageVsNonPoisonedPct){
      const pool=1+(stats.baseDamagePct||0)+(stats.poisonPct||0)+(stats.chaosPct||0)+(stats.dotPct||0);
      poisonRate*=(pool+stats.poisonDamageVsNonPoisonedPct)/pool;
    }
    // DoT multiplier for poison/ailments from critical strikes: the
    // generic ailment line and the poison-specific line add together.
    const poisonCritDot=ailmentCrit
      ?(stats.poisonDotMultiplierFromCrit||0)+(stats.ailmentDotMultiplierFromCrit||0)+agonyDot:0;
    if(poisonCritDot){
      const before=dotMultiplier(stats,'chaos','poison');
      poisonRate*=(before+poisonCritDot)/before;
    }
    if(wasBleeding&&stats.poisonDotMultiplierVsBleeding){
      const before=dotMultiplier(stats,'chaos','poison');
      poisonRate*=(before+stats.poisonDotMultiplierVsBleeding)/before;
    }
    // Toxic Delivery: poison inflicted with critical strikes deals
    // 25% more damage (on top of the generic crit ailment base).
    if(ailmentCrit&&stats.poisonCritMorePct)
      poisonRate*=1+stats.poisonCritMorePct;
    // Darkscorn: chance for the poison to deal more damage.
    const poisonMore=stats.poisonMoreChance&&random(s)<stats.poisonMoreChance
      ?1+(stats.poisonMorePct||0):1;
    // Fleshrender / Betrayal's Sting: additional poisons per infliction.
    // "Cannot Poison enemies with at least X stacks": below the
    // limit the hit applies its full stack group (PoB cap model
    // ceil(limit/additional)*additional), never truncated mid-group.
    const poisonCount=1+Math.floor(stats.additionalPoisons||0)
      +(stats.additionalPoisonChance&&random(s)<stats.additionalPoisonChance?1:0);
    for(let i=0;i<poisonCount;i++)
      addAilment(e,'poison',poisonRate*poisonMore,seconds);
    if(stats.goldenRuleReflectPoison&&!stats.poisonImmune&&uniqueStates(s).poisons.length<100
      &&!(stats.poisonImmuneAtStacks&&uniqueStates(s).poisons.length>=stats.poisonImmuneAtStacks))
      uniqueStates(s).poisons.push({rate:poisonRate*poisonMore,
        remaining:seconds*Math.max(0,1-(stats.poisonDurationTakenLessPct||0))});
    if(alchemist?.causticPct)addAilment(e,'caustic',poisonRate*alchemist.causticPct/100,alchemist.duration*(1+(stats.skillDurationPct||0)));
  }
  const kineticismBleed=stats.kineticism&&isAttack&&skill.tags.includes('投射物');
  const curseChance=curseAilmentChance(s,e);
  const bleedChance=support.cannotBleed?0:skill.tags.includes('攻击')?Math.min(1,(fx.bleedChance||0)+support.bleedChance+stats.bleedChance+curseChance.bleed+(kineticismBleed?1:0)
    +(crit?stats.bleedChanceOnCrit||0:0)):0;
  let inflictedBleed=false;
  if(canAilment&&!damagingBlocked&&bleedChance>0&&stats.ailmentRates.bleed>0&&random(s)<bleedChance*(1-(stats.mapAvoidPoisonBleedImpale||0))){
    const seconds=(fx.bleedDuration ?? 5)*duration
      *(1+stats.bleedDurationPct+(stats.ailmentDurationPct||0))
      *(1-(stats.bleedDurationLessPct||0))/(1+stats.bleedFaster);
    let bleedRate=stats.ailmentRates.bleed*ailmentScale*baseCritScale*(stats.crimsonDance?.5:1);
    // Ruthless: bleeding inflicted by the Ruthless hit deals more damage.
    if(support.ruthlessAilment&&actionCount%(support.ruthlessPeriod||3)===0)
      bleedRate*=1+support.ruthlessAilment;
    if(support.fist?.ailmentDamageMore&&s.fistBoostedUntil===s.elapsed)
      bleedRate*=support.fist.ailmentDamageMore;
    if(e.maimUntil>s.elapsed&&stats.bleedDamageVsMaimedPct){
      const pool=1+(stats.baseDamagePct||0)+(stats.bleedPct||0)+(stats.physicalPct||0)+(stats.dotPct||0);
      bleedRate*=(pool+stats.bleedDamageVsMaimedPct)/pool;
    }
    if(wasPoisoned&&stats.bleedDotMultiplierVsPoisoned){
      const before=dotMultiplier(stats,'physical','bleed');
      bleedRate*=(before+stats.bleedDotMultiplierVsPoisoned)/before;
    }
    if(ailmentCrit&&(stats.ailmentDotMultiplierFromCrit||agonyDot)){
      const before=dotMultiplier(stats,'physical','bleed');
      bleedRate*=(before+(stats.ailmentDotMultiplierFromCrit||0)+agonyDot)/before;
    }
    inflictedBleed=Boolean(addAilment(e,'bleed',bleedRate,seconds));
    // Rupturing: critical strikes which inflict bleeding also
    // inflict Rupture (3.19: 3s, up to 3 stacks; each stack makes
    // the target take 25% more bleeding damage and bleeding expire
    // 25% faster — settled in the DoT tick).
    if(inflictedBleed&&ailmentCrit&&stats.ruptureOnCritBleed)
      e.ruptures=[...(e.ruptures||[]).filter(remaining=>remaining>0),3].slice(-3);
    if(inflictedBleed&&stats.goldenRuleReflectBleed&&s.playerAilments){
      s.playerAilments.bleeds??=[];
      s.playerAilments.bleeds.push({rate:bleedRate,remaining:seconds});
    }
    // Venopuncture: non-chilled enemies you bleed are chilled.
    if(inflictedBleed&&stats.chillOnBleedInflict&&!(e.chillTime>0)){
      e.chill=monsterAilmentMagnitude(e,'chill',.1,stats.nonDamagingAilmentEffect+(stats.chillEffectPct||0),stats.chillMaxEffect||.3);
      e.chillTime=2*(1+stats.ailmentDurationPct+stats.elementalAilmentDurationPct
        +stats.coldAilmentDurationPct+(stats.chillDurationPct||0));
      s.recent.chillEnemy=s.elapsed;
    }
  }
  if(!support.elementalFocus){
    // Leper's Alms / Shared Suffering: all damage from hits causes the
    // elemental ailments you are suffering (100% chance, every damage
    // type counts); ailments you inflict this way are removed from you.
    const suffering=stats.ailmentSpread&&s.playerAilments?{
      ignite:s.playerAilments.ignite>0,chill:s.playerAilments.chill>0,
      freeze:s.playerAilments.freeze>0,shock:s.playerAilments.shock>0}:{};
    const sufferingInflicted={};
    const nativeIgnite=(stats.sourceSkillStats?.['base_chance_to_ignite_%']??0)/100;
    const igniteChance=Math.min(1,(fx.igniteChance??nativeIgnite)+support.igniteChance+stats.igniteChance+curseAilmentChance(s,e).ignite)*(1-(stats.mapAvoidElementalAilments||0)),ignites=!stats.secretsOfSuffering&&canAilment&&!damagingBlocked&&!support.brutality
      &&((stats.ailmentRates.ignite>0
      &&ailmentEligibleAmount(stats,'ignite',stats.damageParts)>0
      &&(ailmentCrit||igniteChance>0&&random(s)<igniteChance))||suffering.ignite);
    if(ignites){
      const seconds=igniteBaseDuration(stats)*duration
        *(1+stats.igniteDurationPct+stats.elementalAilmentDurationPct+(stats.ailmentDurationPct||0))
        *(1-(stats.igniteDurationLessPct||0))/(1+stats.igniteFaster);
      const alreadyIgnited=e.ailments?.some(ailment=>ailment.kind==='ignite'&&ailment.rate>0&&ailment.remaining>0);
      let igniteRate=stats.ailmentRates.ignite*ailmentScale*baseCritScale;
    if(support.fist?.ailmentDamageMore&&s.fistBoostedUntil===s.elapsed)igniteRate*=support.fist.ailmentDamageMore;
      if(suffering.ignite&&!(igniteRate>0)){
        // All damage counts toward the ignite base under Shared Suffering.
        const totalParts=Object.values(stats.damageParts).reduce((a,v)=>a+v,0);
        igniteRate=totalParts*(stats.skillMultiplier||1)*skill.power*.9
          *ailmentScale*baseCritScale;
      }
      const igniteCritDot=ailmentCrit
        ?(stats.igniteDotMultiplierFromCrit||0)+(stats.ailmentDotMultiplierFromCrit||0)+agonyDot:0;
      if(igniteCritDot){
        const before=dotMultiplier(stats,'fire','ignite');
        igniteRate*=(before+igniteCritDot)/before;
      }
      // "Ignites from Stunning Melee Hits deal X% more Damage" passive.
      if(hitContext.stunned&&skill.tags.includes('近战')&&stats.igniteFromStunningHitMorePct)
        igniteRate*=1+stats.igniteFromStunningHitMorePct;
      // Dyadus: increased ignite damage when inflicted on a chilled enemy.
      if(wasChilled&&stats.igniteDamageVsChilledPct){
        const pool=1+(stats.baseDamagePct||0)+(stats.ignitePct||0)
          +(stats.firePct||0)+(stats.elementalDamagePct||0)+(stats.dotPct||0);
        igniteRate*=(pool+stats.igniteDamageVsChilledPct)/pool;
      }
      const ignite=addAilment(e,'ignite',igniteRate,seconds);
      if(ignite){sufferingInflicted.ignite=true;
        s.recent.igniteEnemy=s.elapsed;
        if(isAttack)rollChargeEvent(s.charges,'attackIgnite',stats,()=>random(s));
        if(support.combustionFireResist)ignite.combustionFireResist=support.combustionFireResist;
        if(alchemist?.burningPct)addAilment(e,'burn',ignite.rate*alchemist.burningPct/100,alchemist.duration*(1+(stats.skillDurationPct||0)));
        recoverLifeOnIgnite(s,stats,alreadyIgnited);
        uniqueStatesOnIgnite(s,uniqueStatesCtx(s,stats));
        // Eye of Innocence / Skysunder / The Fulcrum.
        if(stats.selfFireDamageOnIgnite)
          s.playerHp=Math.max(1,s.playerHp-stats.selfFireDamageOnIgnite*(1-(stats.fireResistance||0)));
        if((stats.igniteReflect||stats.ailmentReflect)&&s.playerAilments
            &&!(stats.igniteImmune||stats.igniteAvoidance>=1)){
          if(ignite.rate>=(s.playerAilments.rate||0))s.playerAilments.rate=ignite.rate;
          s.playerAilments.ignite=Math.max(s.playerAilments.ignite||0,seconds*Math.max(0,1+(stats.igniteDurationTakenPct||0)));
        }
      }
    }
    const effect=1+stats.nonDamagingAilmentEffect+(ailmentCrit?stats.nonDamagingAilmentEffectFromCrit||0:0),expiry=1+stats.ailmentDurationPct+stats.elementalAilmentDurationPct;
    const coldDuration=expiry+stats.coldAilmentDurationPct;
    const chill=Math.max(fx.chill||0,support.chill||0),shock=Math.max(fx.shock||0,support.shock||0);
    const inherentNonDamaging=ailmentCrit&&!stats.critNoInherentNonDamaging;
    // Chill: cold hits chill by chance in this model; a widened
    // eligibility ("Your Physical Damage can Chill", Soul Taker) chills
    // on hit, as cold damage does past its threshold in the original.
    const chillTypes=ailmentDamageTypes(stats,'chill');
    const chillEligible=ailmentEligibleAmount(stats,'chill',stats.damageParts)>0;
    const chillWidened=chillTypes.some(type=>type!=='cold'
      &&(stats.damageParts[type]||0)>0);
    if(!stats.secretsOfSuffering&&canAilment&&!(stats.mapAvoidElementalAilments&&random(s)<stats.mapAvoidElementalAilments)&&(suffering.chill||chillEligible
        &&(chill||chillWidened||(stats.chillChance>0&&random(s)<stats.chillChance)))){
      sufferingInflicted.chill=true;
      e.chill=monsterAilmentMagnitude(e,'chill',chill||.1,effect-1+stats.chillEffectPct,stats.chillMaxEffect||.3);
      e.chillTime=2*(coldDuration+(stats.chillDurationPct||0));
      s.recent.chillEnemy=s.elapsed;
      if(stats.ailmentReflect&&s.playerAilments&&!stats.chillImmune)
        s.playerAilments.chill=Math.max(s.playerAilments.chill||0,e.chillTime);
    }
    const guaranteedShock=shock>0&&skill.id!=='smite';
    // Shock eligibility by damage type: lightning natively, widened by
    // "Your X Damage can Shock" lines (Starforge, Echoforge, Voidforge /
    // Yoke of Suffering elemental, The Three Dragons fire). Critical
    // strikes with eligible damage shock inherently.
    const shockEligible=ailmentEligibleAmount(stats,'shock',stats.damageParts)>0;
    const shockChance=(shockEligible ? stats.shockChance+curseAilmentChance(s,e).shock : 0)+(shock>0 ? .1 : 0)
      +(inherentNonDamaging&&shockEligible ? 1 : 0);
    if(!stats.secretsOfSuffering&&canAilment&&!(stats.mapAvoidElementalAilments&&random(s)<stats.mapAvoidElementalAilments)&&(suffering.shock||guaranteedShock||(shockChance>0&&random(s)<shockChance))){
      sufferingInflicted.shock=true;
      if(!(e.shockTime>0))s.recentShockNonShocked=[...(s.recentShockNonShocked||[]).filter(at=>s.elapsed-at<4),s.elapsed];
      // Brain Rattler / Story of the Vaal: shock as though dealing more
      // damage scales the magnitude.
      e.shock=monsterShockMagnitude(e,shock||.1,effect-1+stats.shockEffectPct,
        .5+(stats.maxShockEffectPct||0),1+(stats.shockAsThoughMorePct||0));
      e.shockTime=2*(expiry+stats.lightningAilmentDurationPct+(stats.shockDurationPct||0));
      s.recent.shockEnemy=s.elapsed;
      // Storm Secret: Herald of Thunder also creates a storm when
      // you Shock an Enemy (6s, same as the kill-triggered storm).
      if(stats.heraldThunderStormOnShock&&stats.heraldThunderStorm)
        s.heraldStormUntil=s.elapsed+6;
      if((stats.shockReflect||stats.ailmentReflect)&&s.playerAilments&&!stats.shockImmune)
        s.playerAilments.shock=Math.max(s.playerAilments.shock||0,e.shockTime);
      if(wasChilled&&stats.powerChargeOnShockChilled&&s.charges.enabled
        &&random(s)<stats.powerChargeOnShockChilled)grantSkillCharge(s.charges,'power');
    }
    // Freeze: chance sources plus inherent freeze on critical strikes
    // with eligible damage (cold natively; Replica Soul Taker physical,
    // Wing of the Wyvern chaos, Expedition's End all damage, The Three
    // Dragons lightning). Touch of Anguish / Painseeker remove the
    // inherent part.
    const freezeEligible=ailmentEligibleAmount(stats,'freeze',stats.damageParts)>0;
    const freezeChance=(fx.freeze||0)+(freezeEligible?stats.freezeChance+curseAilmentChance(s,e).freeze:0)
      +(inherentNonDamaging&&!stats.critNoInherentFreeze&&freezeEligible?1:0)
      +(suffering.freeze?1:0);
    let froze=false;
    if(!stats.secretsOfSuffering&&canAilment&&freezeChance&&random(s)<freezeChance){
      const freezeDuration=Math.max(0,coldDuration+(stats.freezeDurationPct||0))
        *(fx.freezeAsThough ?? 1)
        *(wasChilled?1+(stats.freezeAsThoughMoreVsChilledPct||0):1);
      if(freezeDuration>0){
        froze=true;sufferingInflicted.freeze=true;
        applyMonsterFreeze(e,freezeDuration,effect-1+(stats.freezeEffectPct||0));
        s.recent.freezeEnemy=s.elapsed;
        if(isAttack)rollChargeEvent(s.charges,'attackFreeze',stats,()=>random(s));
        if(stats.ailmentReflect&&s.playerAilments&&!stats.freezeImmune)
          s.playerAilments.freeze=Math.max(s.playerAilments.freeze||0,freezeDuration);
        // Nuro's Harp: chance to create chilled ground on freeze.
        if(stats.chilledGroundOnFreezeChance
            &&random(s)<stats.chilledGroundOnFreezeChance){
          e.chill=Math.max(e.chill||0,monsterAilmentMagnitude(e,'chill',.1,
            stats.nonDamagingAilmentEffect+(stats.chillEffectPct||0)
              +(stats.chilledGroundEffectPct||0),.3));
          e.chillTime=Math.max(e.chillTime||0,4*(coldDuration+(stats.chillDurationPct||0)));
          s.recent.chillEnemy=s.elapsed;
        }
      }
    }
    // Wing of the Wyvern: the weapon freezes its target on a cooldown.
    if(!froze&&stats.freezeTargetCooldown&&canAilment
        &&s.elapsed>=(s.freezeTargetReadyAt??0)){
      s.freezeTargetReadyAt=s.elapsed+stats.freezeTargetCooldown;
      const freezeDuration=Math.max(0,coldDuration+(stats.freezeDurationPct||0));
      applyMonsterFreeze(e,freezeDuration,effect-1+(stats.freezeEffectPct||0));
      s.recent.freezeEnemy=s.elapsed;
    }
    // Alternative elemental ailments from chance lines (Flamesight /
    // Galesight / Thundersight, Leadership's Price conflux). Magnitudes
    // are the PoB defaults scaled by ailment effect, as Secrets of
    // Suffering below.
    const altRoll=(chance,eligible)=>canAilment&&eligible&&chance>0&&random(s)<chance;
    const altUntil=s.elapsed+4*expiry;
    if(altRoll(stats.scorchChance,ailmentEligibleAmount(stats,'scorch',stats.damageParts)>0)
        ||(stats.confluxAltAilments&&canAilment)){
      e.scorchUntil=altUntil;
      e.scorchValue=monsterAilmentMagnitude(e,'scorch',.1,effect-1+(stats.scorchEffectPct||0),.3);
    }
    if(altRoll(stats.brittleChance,ailmentEligibleAmount(stats,'brittle',stats.damageParts)>0)
        ||(stats.confluxAltAilments&&canAilment)){
      e.brittleUntil=altUntil;e.brittleValue=monsterAilmentMagnitude(e,'brittle',.02,effect-1,.06);
    }
    if(altRoll(stats.sapChance,ailmentEligibleAmount(stats,'sap',stats.damageParts)>0)
        ||(stats.confluxAltAilments&&canAilment)){
      e.sappedUntil=altUntil;e.sappedValue=monsterAilmentMagnitude(e,'sap',.06,effect-1,.2);
    }
    // Shared Suffering: elemental ailments you inflict are removed from you.
    if(stats.ailmentSpread&&s.playerAilments){
      if(sufferingInflicted.ignite){s.playerAilments.ignite=0;s.playerAilments.rate=0;}
      if(sufferingInflicted.chill){s.playerAilments.chill=0;s.playerAilments.chillEffect=0;}
      if(sufferingInflicted.freeze)s.playerAilments.freeze=0;
      if(sufferingInflicted.shock)s.playerAilments.shock=0;
    }
  }
  // Perfidy: melee hits grant 1 stage to banners, max 5/sec.
  if(stats.meleeHitBannerStage&&isAttack&&skill.tags.includes('近战')){
    s.bannerStageGainLog=(s.bannerStageGainLog||[])
      .filter(at=>s.elapsed-at<1);
    if(s.bannerStageGainLog.length<5){
      s.bannerStageGainLog.push(s.elapsed);
      gainBannerStages(s,stats,1);
    }
  }
  if(fx.heal)s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+stats.maxHp*fx.heal);
  if(support.fortify&&isAttack&&skill.tags.includes('近战'))grantFortification(s,stats,6*(support.fortifyDuration||1));
  // Cluster misc on-hit debuffs. Maim/Hinder: 30% reduced movement speed
  // for 4 seconds; Exposure: -10% resistance for 4 seconds; Ash: 20%
  // increased fire damage taken and 20% less movement speed for 4 seconds.
  const debuffDuration=4*(1+(stats.ailmentDurationPct||0));
  const maimChance=Math.min(1,(stats.maimChance||0)
    +(crit&&isAttack?stats.maimOnAttackCritChance||0:0)+(kineticismBleed?1:0));
  if(maimChance>0&&random(s)<maimChance)e.maimUntil=s.elapsed+debuffDuration;
  if(stats.hinderChance>0&&random(s)<Math.min(1,stats.hinderChance)){
    e.hinderedUntil=s.elapsed+debuffDuration*(1+(stats.hinderDurationPct||0));
    e.hinderSlowPct=.3;
  }
  if(stats.crushOnHitSeconds)
    e.crushedUntil=Math.max(e.crushedUntil||0,s.elapsed+stats.crushOnHitSeconds);
  if(stats.unnerveOnHitSeconds)
    e.unnerveUntil=Math.max(e.unnerveUntil||0,s.elapsed+stats.unnerveOnHitSeconds);
  if(stats.counterattackDebilitateChance&&skill.tags.includes('反击')
      &&random(s)<stats.counterattackDebilitateChance)
    e.debilitateUntil=Math.max(e.debilitateUntil||0,s.elapsed+1);
  if(stats.meleeHitFortify&&isAttack&&skill.tags.includes('近战'))
    grantFortification(s,stats);
  // "Crush Enemies for X seconds when you Hit them while they are on
  // Full Life" passive; Crushed settles in combat/defense.mjs.
  if(stats.crushOnFullLifeSeconds&&hitContext.enemyFullLife)
    e.crushedUntil=s.elapsed+stats.crushOnFullLifeSeconds;
  for(const type of ['fire','cold','lightning']){
    const chance=stats[type+'ExposureChance']||0;
    if(chance>0&&random(s)<chance){
      e.clusterExposure??={};
      e.clusterExposure[type]=s.elapsed+4;
    }
  }
  if(stats.ashOnHitWhileBurningChance&&s.playerAilments?.ignite>0
    &&random(s)<stats.ashOnHitWhileBurningChance)e.ashUntil=s.elapsed+4;
  if(stats.tauntOnHit>0&&random(s)<Math.min(1,stats.tauntOnHit))
    applyTaunt(e,{kind:'player'},s.elapsed,3*(1+(stats.tauntDurationPct||0)));
  // Withered: Eternal Suffering (only at <=5 stacks), generic chance
  // sources, and Unholy Might's ability to inflict it with chaos hits.
  const witherStacks=e.playerWither?.remaining>0?e.playerWither.stacks:0;
  if(stats.witherOnHitChance&&witherStacks<=(stats.witherOnHitMaxStacks??5)
    &&random(s)<stats.witherOnHitChance)applyPlayerWither(e,2,stats);
  else if(stats.witherChance>0&&random(s)<Math.min(1,stats.witherChance))applyPlayerWither(e,2,stats);
  else if(stats.unholyMightActive&&stats.damageParts.chaos>0)applyPlayerWither(e,2,stats);
  // Secrets of Suffering: crits inflict Scorch/Brittle/Sapped at the PoB
  // default magnitudes, scaled by non-damaging ailment effect.
  if(crit&&stats.critInflictsAltAilments){
    const altEffect=1+stats.nonDamagingAilmentEffect+(stats.nonDamagingAilmentEffectFromCrit||0);
    const until=s.elapsed+4*(1+(stats.ailmentDurationPct||0)+(stats.elementalAilmentDurationPct||0));
    e.scorchUntil=until;e.scorchValue=monsterAilmentMagnitude(e,'scorch',.1,altEffect-1,.3);
    e.brittleUntil=until;e.brittleValue=monsterAilmentMagnitude(e,'brittle',.02,altEffect-1,.06);
    e.sappedUntil=until;e.sappedValue=monsterAilmentMagnitude(e,'sap',.06,altEffect-1,.2);
  }
  if(kineticismBleed)e.distance=Math.min(40,(e.distance??30)+5);
  return inflictedBleed;
}
// Intensity: spells that gain Intensity (Intensify/Pinpoint support or
// Crackling Lance) gain a stack per cast, base cap 3 plus the Intensity
// cluster notable's bonus. The player never moves in combat, so stacks
// persist while the same skill keeps casting.
function noteCastIntensity(s,stats,support,skill){
  const gains=skill.id==='pob-crackling-lance'
    ||(support.sourceEffects||[]).some(effect=>['SupportIntensify','SupportPinpoint'].includes(effect.effectId));
  if(!gains)return; // other casts do not drop Intensity; only moving does
  if(s.intensitySkillId!==skill.id){s.intensitySkillId=skill.id;s.intensityStacks=0;}
  s.intensityStacks=Math.min(3+(stats.maxIntensityBonus||0),(s.intensityStacks||0)+1);
}
// Tawhoa, Forest's Strength: trigger level 20 Tawhoa's Chosen when
// you attack with a non-Vaal slam near an enemy (all monsters count
// as nearby, user decision 2026-12-30).
function maybeTawhoa(s,stats,support,skill,recordDamage,deploymentPulse){
  const e=s.enemy;
  if(deploymentPulse||!stats.tawhoaChosen||!(e?.hp>0)
      ||!s.ascSys
      ||s.elapsed<(s.ascSys.tawhoaReadyAt||0))return;
  const types=skill.pob?.skillTypes
    ||GEM_LEVEL_DATA[skill.id]?.sourceSkillDefinition?.skillTypes||[];
  if(!types.includes('Slam')||types.includes('Vaal'))return;
  s.ascSys.tawhoaReadyAt=s.elapsed
    +1/Math.max(.01,1+(stats.globalCooldownRecovery||0));
  attackEnemy(s,stats,support,null,recordDamage,'triggered');
}
// One warcry cast pipeline for manual casts and Autoexertion.
// Power is counted at cast time (boss 20 / other 10 base is the
// current pack-abstraction reading, pending user decision) and
// snapshotted on the buff, the exert pool entry and the recent
// event. Autoexerted cries exert only: no buffs or charges to you
// or allies (Enduring Cry charges, cluster grants and War Bringer
// rage stay manual), everything else - power modifiers, duration,
// extra exerts, taunt, recent log, life cost, enemy-side cluster
// effects - matches the manual path.
function warcryPowerFor(s,stats){
  return Math.max(stats.warcryMinimumPower||0,stats.warcryInfinitePower?30
    :Math.floor((s.enemy?.isBoss?20:10)*(1+(stats.warcryPower||0))));
}
function applyCorruptedBlood(s,stats,rule,stacks){
  const e=s.enemy;
  if(!e||e.hp<=0||!rule||!(stacks>0))return;
  e.ailments??=[];
  const scale=1+(stats.damagePct||0)+(stats.physicalPct||0)+(stats.dotPct||0);
  for(let i=0;i<stacks;i++){
    const existing=e.ailments.filter(a=>a.kind==='corrupted-blood');
    if(existing.length>=10){
      const oldest=existing.reduce((a,b)=>a.remaining<b.remaining?a:b);
      e.ailments.splice(e.ailments.indexOf(oldest),1);
    }
    e.ailments.push({kind:'corrupted-blood',damageType:'physical',
      rate:rule.dps*scale,remaining:rule.durationMs/1000});
  }
}
// Duration/cooldown channels for timed active effects: increased
// skill effect duration plus the scoped pool (guard/warcry), the
// more/less factor, and linked-support duration; cooldown recovery
// is one additive pool (global + guard + support; gem quality CDR
// is added inside castActiveEffect).
function activeEffectContext(s,stats,support,definitionId,extra={}){
  const kind=ACTIVE_EFFECT_DEFINITIONS[definitionId]?.kind;
  return {boss:Boolean(s.enemy?.isBoss),mana:s.mana,
    armour:stats.armor||0,armourPct:stats.armorPct||0,
    durationFactor:(1+(stats.skillDurationPct||0)
      +(kind==='guard'?(stats.guardDurationPct||0):0)
      +(kind==='warcry'?(stats.warcryDuration||0):0))
      *(stats.skillDurationFactor??1)*(support?.duration??1),
    cooldownRecovery:(stats.globalCooldownRecovery||0)
      +(kind==='guard'?(stats.guardCooldownRecovery||0):0)
      +(support?.cooldownRecoveryPct||0),
    ...extra};
}
function processGuardExplosions(s,stats,recordDamage){
  const queue=s.pendingGuardExplosions||[];
  if(!queue.length)return;
  s.pendingGuardExplosions=[];
  for(const explosion of queue){
    if(!s.enemy||s.enemy.hp<=0||!(explosion.amount>0))continue;
    const amount=Math.min(s.enemy.hp,
      outgoing(s,s.enemy,explosion.amount,{fire:1},undefined,stats));
    if(amount>0){s.enemy.hp=Math.max(0,s.enemy.hp-amount);
      recordDamage(s.enemy,'direct',amount);}
  }
}
// Frost Shield: drains energy shield for the first second (or until
// it runs out), gaining a stage every 0.3s while draining; each new
// stage adds its life to the absorb pool. Enemies in the area are
// chilled (pack abstraction: the current enemy).
function tickFrostShield(s,stats,dt){
  for(const effect of s.activeEffects||[]){
    if(!ACTIVE_EFFECT_DEFINITIONS[effect.definitionId]?.frost)continue;
    if(s.enemy?.hp>0){
      const chill=monsterAilmentMagnitude(s.enemy,'chill',.3,(stats.nonDamagingAilmentEffect||0)
        +(stats.chillEffectPct||0),.3);
      if(chill>(s.enemy.chill||0))s.enemy.chill=chill;
      s.enemy.chillTime=Math.max(s.enemy.chillTime||0,dt+.01);
    }
    if(s.elapsed>=(effect.drainUntil||0)||!(s.barrier>0))continue;
    const drain=Math.min(s.barrier,(effect.drainRate||0)*dt);
    if(drain<=0)continue;
    s.barrier-=drain;
    const stage=Math.min(effect.maxStages||4,
      1+Math.floor(Math.max(0,s.elapsed-effect.at)/.3));
    if(stage>(effect.stage||1)){
      effect.absorbLeft=(effect.absorbLeft||0)
        +(stage-effect.stage)*(effect.stageHealth||0);
      effect.absorbCapacity=(effect.absorbCapacity||0)
        +(stage-effect.stage)*(effect.stageHealth||0);
      effect.stage=stage;
    }
  }
}
function castWarcry(s,stats,instance,level,quality,{autoexerted=false,support=null}={}){
  const e=s.enemy;
  const power=warcryPowerFor(s,stats);
  const main=stats.mainHandDamage||{};
  const weaponDamage={
    physical:[Math.max(0,(main.damage||0)-(main.physicalSpread||0)),
      (main.damage||0)+(main.physicalSpread||0)],
    fire:[main.attackFireMin||0,main.attackFireMax||0],
    cold:[main.attackColdMin||0,main.attackColdMax||0],
    lightning:[main.attackLightningMin||0,main.attackLightningMax||0],
    chaos:[main.attackChaosMin||0,main.attackChaosMax||0],
  };
  const corrupting=support?.corruptingCry?{
    dps:support.corruptingCry.dps,
    durationMs:support.corruptingCry.durationMs,
    warcryStacks:support.corruptingCry.warcryStacks,
    exertedStacks:support.corruptingCry.exertedStacks,
  }:null;
  const effect=castActiveEffect(s,instance,level,quality,
    activeEffectContext(s,stats,support,instance.definitionId,
      {power,autoexerted,extraExerts:stats.extraExerts||0,
        buffEffect:stats.warcryBuffEffect||0,weaponDamage,
        corruptingCry:corrupting}));
  if(!effect)return null;
  if(effect.manaConsumed){s.mana=Math.max(0,s.mana-effect.manaConsumed);noteManaSpent(s,effect.manaConsumed);}
  const duration=Math.max(0,effect.until-s.elapsed);
  // Taunt is its own 3s debuff scaled by taunt duration, not the
  // buff duration.
  const tauntDuration=3*(1+(stats.tauntDurationPct||0));
  if(e?.hp>0){
    applyTaunt(e,{kind:'player'},s.elapsed,tauntDuration);
    e.warcryTauntUntil=s.elapsed+tauntDuration;
    if(stats.warcryTauntIntimidates
      ||instance.definitionId==='pob-intimidating-cry')
      e.intimidateUntil=Math.max(e.intimidateUntil||0,s.elapsed+tauntDuration);
  }
  // Infernal Cry covers enemies in ash for the buff duration.
  if(instance.definitionId==='pob-infernal-cry'&&e?.hp>0){
    const resolved=resolveActiveEffect(instance.definitionId,level,quality,{power});
    e.ashUntil=Math.max(e.ashUntil||0,effect.until);
    e.infernalAshUntil=effect.until;
    e.ashFireTakenPct=resolved?.stats.enemyAshFireTakenPct??0;
  }
  // General's Cry: Mirage Warriors rise from Desecrate corpses (not
  // consumed; none without the gem socketed) and use each linked
  // melee attack skill once, at the gem's less-damage line, counting
  // as exerted. Power counts the enemy pack plus 1 per corpse.
  if(instance.definitionId==='pob-generals-cry'&&e?.hp>0){
    const corpses=syncCorpsePool(s,stats.additionalCorpses||0);
    const warriors=generalsWarriorCount(power+corpses,corpses);
    effect.warriors=warriors;
    const group=equippedGemGroups(s).find(entry=>entry.active.some(
      member=>member.instance?.id===instance.id));
    const contexts=activeGemContexts(s);
    for(const member of group?.active??[]){
      if(!member.instance||member.instance.id===instance.id)continue;
      const context=contexts.find(entry=>entry.instance.id===member.instance.id);
      if(!context||!context.skill.tags.includes('攻击')
        ||!context.skill.tags.includes('近战'))continue;
      const {stats:warriorStats,support:warriorSupport}=
        statsForGemContext(s,context);
      for(let warrior=0;warrior<warriors&&s.enemy?.hp>0;warrior++)
        withGemContext(s,context,()=>attackEnemy(s,warriorStats,
          warriorSupport,null,undefined,{generalsCryLevel:level}));
    }
  }
  if(corrupting)applyCorruptedBlood(s,stats,corrupting,corrupting.warcryStacks);
  if(!autoexerted&&instance.definitionId==='pob-enduring-cry'&&s.charges?.enabled){
    const perCharge=GEM_LEVEL_DATA[instance.definitionId]?.constantStats
      ?.endurance_charge_granted_per_X_monster_power_during_endurance_warcry||10;
    const gain=Math.min(s.charges.cap.endurance-s.charges.stacks.endurance.length,
      Math.floor(power/perCharge));
    for(let i=0;i<gain;i++)grantSkillCharge(s.charges,'endurance');
  }
  applyWarcryUseEffects(s,stats,power,tauntDuration,()=>random(s),{autoexerted});
  if(stats.warcryLifeCostPct)
    s.playerHp=Math.max(1,s.playerHp-stats.fullLife*stats.warcryLifeCostPct);
  // War Bringer settles per cast event (first cast included):
  // below 25 rage gain 10 per 5 power, at 25+ sacrifice 10 and the
  // exerted attacks inside the recent window deal 50% more.
  let sacrificed=false;
  if(!autoexerted&&(stats.warcryRageGrant||stats.warcryRageSacrifice)&&s.rage){
    if(stats.warcryRageGrant&&s.rage.value<25)
      s.rage.value=Math.min(stats.rageCap||50,
        s.rage.value+Math.floor(power/5)*10);
    else if(stats.warcryRageSacrifice&&s.rage.value>=25){
      s.rage.value-=10;sacrificed=true;
    }
  }
  recordWarcryEvent(s,{definitionId:instance.definitionId,power,
    ...(autoexerted?{autoexerted:true}:{}),
    ...(sacrificed?{sacrificed:true}:{})});
  if(!autoexerted)triggerUniqueOnslaught(s,'warcry');
  return effect;
}
function attackEnemy(s,stats,support,pool,recordDamage=(enemy,kind,amount,sourceUnitId,threatTarget)=>recordEnemyDamage(enemy,kind,amount,sourceUnitId,s.elapsed,threatTarget,s),deploymentPulse=false){
  const skill=skillFor(s),e=s.enemy,isAttack=skill.tags.includes('攻击'),isSpell=skill.tags.includes('法术');
  // Shield-origin skills are disabled without a shield (no mana spent),
  // like weapon-incompatible skills.
  if (POB_ACTIVE_DAMAGE_REGISTRY[skill.id]?.origin === 'shield'
      && s.equipment?.offhand?.base?.type !== 'Shield'
      && !baseDefinition(s.equipment?.offhand)?.type?.includes('Shield')) return false;
  const totemContext = gemCalculationContexts.get(s);
  const totemInfo = totemContext ? totemInfoForContext(totemContext, stats) : null;
  if (totemInfo && !deploymentPulse) {
    // Global totem limit full: stop placing. No pay, no replacement,
    // no pulse-phase reset (user boundary 2026-12-30).
    if (totemPlaceAllowance(s, totemInfo.limit, totemInfo.placeCount) <= 0)
      return true;
    if (!paySkillCost(s, stats, pool, {mainSkill:!deploymentPulse})) return false;
    noteBowManaSpent(s, skill, stats, pool);
    if (!placeSupportTotem(s, totemContext, stats, support)) return false;
    s.actionCount++; e.actions = (e.actions || 0) + 1;
    flushManaforged(s, recordDamage);
    return true;
  }
  if (totemInfo && deploymentPulse === true) {
    support = {...support, hitMore:(support.hitMore || 1) * totemInfo.damageMultiplier,
      deploymentDamageScale:(support.deploymentDamageScale || 1) * totemInfo.damageMultiplier};
  }
  if (!totemInfo && deploymentPulse === true && totemContext) {
    // Native / ancestor totem pulse: Multiple Totems less and Focused
    // Ballista damage multiply here (the support-totem path folds both
    // into totemInfo.damageMultiplier instead).
    let factor = 1;
    const multiple = contextSupportMember(totemContext, [MULTIPLE_TOTEMS_ID]);
    if (multiple && (isAncestorTotemId(skill.id) || skill.tags.includes('图腾')
        || pobGemDeploymentProfile(skill.id)?.deploymentEvidence
          ?.some(entry => entry.kind === 'totem' && entry.relationship === 'direct')))
      factor *= multipleTotemsDamageMore(gemMemberEffectLevel(multiple,stats));
    const focused = focusedBallistaInfo(totemContext,stats);
    if (focused) factor *= focused.damageMore;
    if (factor !== 1) support = {...support,
      hitMore:(support.hitMore || 1) * factor,
      deploymentDamageScale:(support.deploymentDamageScale || 1) * factor};
  }
  if (deploymentPulse?.generalsCryLevel) {
    const factor = generalsDamageMultiplier(deploymentPulse.generalsCryLevel);
    support = {...support,
      hitMore:(support.hitMore || 1) * factor,
      deploymentDamageScale:(support.deploymentDamageScale || 1) * factor};
  }
  if (deploymentPulse === 'mirage') {
    const member = groupSupportMember(gemCalculationContexts.get(s)?.group ?? {supports:[]}, [MIRAGE_ARCHER_ID]);
    if (member) support = {...support,
      hitMore:(support.hitMore || 1) * mirageDamageMultiplier(member.instance.level),
      deploymentDamageScale:(support.deploymentDamageScale || 1)
        * mirageDamageMultiplier(member.instance.level)};
  }
  // Ancestral totem placement: pay and deploy; the totem itself
  // attacks on its deployment pulses, the player does not hit.
  if (!deploymentPulse && isAncestorTotemId(skill.id)) {
    const limit = totemLimitForContext(totemContext, stats);
    const multiple = contextSupportMember(totemContext, [MULTIPLE_TOTEMS_ID]);
    if (totemPlaceAllowance(s, limit, multiple ? 2 : 1) <= 0) return true;
    if (!paySkillCost(s, stats, pool, {mainSkill:true})) return false;
    if (!deploymentForAction(s, stats, support)) return false;
    s.actionCount++; e.actions = (e.actions || 0) + 1;
    return true;
  }
  if (!deploymentPulse && skill.id === BRAND_RECALL_ID) {
    return castBrandRecall(s, stats, support, recordDamage);
  }
  // Warcries without an active-effect definition cannot cast and
  // pay nothing.
  if (!deploymentPulse && (skill.tags.includes('战吼')
)
      && !isActiveEffectGem(gemCalculationContexts.get(s)?.instance?.definitionId))
    return false;
  if (!deploymentPulse && isActiveEffectGem(gemCalculationContexts.get(s)?.instance?.definitionId)) {
    const context = gemCalculationContexts.get(s);
    if (!context?.instance) return false;
    // Shared guard cooldown blocks before any cost is paid.
    if (guardOnCooldown(s, skill.id)) return false;
    if (ACTIVE_EFFECT_DEFINITIONS[skill.id]?.kind === 'totem'
        && totemPlaceAllowance(s, totemLimitForContext(context, stats), 1) <= 0)
      return true;
    // Failed casts pay nothing: preflight before mana/charges.
    if (!canCastActiveEffect(s, context.instance,
      stats.gemLevel ?? context.instance.level,
      context.instance.quality + context.qualityBonus,
      {boss: Boolean(e?.isBoss), power: e?.isBoss ? 20 : 10})) return false;
    if (!paySkillCost(s, stats, pool, {mainSkill:!deploymentPulse})) return false;
    const endurance = skill.id === 'pob-immortal-call' && s.charges?.enabled
      ? s.charges.stacks.endurance.length : 0;
    if (ACTIVE_EFFECT_DEFINITIONS[skill.id]?.kind === 'warcry') {
      const effect = castWarcry(s, stats, {...context.instance, definitionId:skill.id},
        stats.gemLevel ?? context.instance.level,
        context.instance.quality + context.qualityBonus, {support});
      if (!effect) return false;
      s.actionCount++;
      if (e) e.actions = (e.actions || 0) + 1;
      return true;
    }
    const effect = castActiveEffect(s, {...context.instance, definitionId:skill.id}, stats.gemLevel ?? context.instance.level,
      context.instance.quality + context.qualityBonus,
      activeEffectContext(s, stats, support, skill.id,
        {power: e?.isBoss ? 20 : 10, enduranceCharges: endurance}));
    if (!effect) return false;
    if (endurance) consumeCharges(s.charges, 'endurance', endurance);
    if (effect.manaConsumed) { s.mana = Math.max(0, s.mana - effect.manaConsumed); noteManaSpent(s, effect.manaConsumed); }
    noteGuardUse(s, stats, skill.id);
    if (ACTIVE_EFFECT_DEFINITIONS[skill.id]?.kind === 'totem'
        && !deploymentForAction(s, stats, support)) return false;
    s.actionCount++;
    if (e) e.actions = (e.actions || 0) + 1;
    return true;
  }
  if (!deploymentPulse && isVaalBuffGem(skill.id)) {
    const context = gemCalculationContexts.get(s);
    if (!context?.instance) return false;
    if (!paySkillCost(s, stats, pool, {mainSkill:!deploymentPulse})) return false;
    let endurance = 0;
    if (skill.id === 'pob-vaal-immortal-call' && s.charges?.enabled) {
      endurance = s.charges.stacks.endurance.length;
      if (endurance) consumeCharges(s.charges, 'endurance', endurance);
    }
    const buff = castVaalBuff(s, context.instance, stats.gemLevel ?? context.instance.level,
      context.instance.quality + context.qualityBonus, endurance, stats);
    if (!buff) return false;
    s.actionCount++;
    e.actions = (e.actions || 0) + 1;
    return true;
  }
  if (!deploymentPulse && stats.mine) {
    if (!stats.persistentSkillStatus[s.activeGemInstanceId]?.active) return false;
    if (stats.mine && !canPlaceMine(s, stats)) return false;
    if (!paySkillCost(s, stats, pool, {mainSkill:!deploymentPulse})) return false;
    const deployment = deploymentForAction(s, stats);
    if (!deployment) throw Error('地雷缺少部署来源：' + skill.id);
    if (stats.mine) {
      const after = getStats(s);
      s.mana = Math.min(s.mana, after.manaCap);
      s.playerHp = Math.min(s.playerHp, after.maxHp);
    }
    s.actionCount++;
    e.actions = (e.actions || 0) + 1;
    return true;
  }
  // Banners are permanent (2026-12-31 decision): socketed banner
  // aura stays up, stages accumulate without being consumed, and
  // the aura never expires. Re-casting an already-up banner only
  // syncs its stage count (no repeated cost).
  if (!deploymentPulse && isBannerId(skill.id)) {
    const context = gemCalculationContexts.get(s);
    if (!context?.instance) return false;
    if (stats.bannerReservations?.[skill.id]
        && !stats.bannerReservations[skill.id].active) return false;
    const existing = placedBannersOf(s)
      .filter(banner => banner.until > s.elapsed
        || (banner.lingerUntil || 0) > s.elapsed);
    const level = stats.gemLevel ?? context.instance.level;
    const quality = context.instance.quality + context.qualityBonus;
    const maxValour = maxValourOf(stats);
    const ownStages = s.bannerStages?.[skill.id] ?? (s.valour || 0);
    const sameIndex = existing.findIndex(banner => banner.id === skill.id);
    if (sameIndex >= 0) {
      existing[sameIndex].valour = Math.max(0,
        Math.min(maxValour, ownStages));
      existing[sameIndex].level = level;
      existing[sameIndex].quality = quality;
      existing[sameIndex].until = s.elapsed + 1e9;
      existing[sameIndex].lingerUntil = s.elapsed + 1e9;
      s.placedBanners = existing;
      syncPlacedBanners(s);
      return true;
    }
    // Inspirational: a created banner gains 40% of placed stages.
    const inherited = stats.bannerCreateGainPlacedPct
      ? Math.floor(Math.max(0, ...existing
          .filter(banner => banner.until > s.elapsed)
          .map(banner => banner.valour || 0))
        * stats.bannerCreateGainPlacedPct) : 0;
    if (!paySkillCost(s, stats, pool, {mainSkill:!deploymentPulse})) return false;
    const placed = {id:skill.id, level, quality,
      valour:Math.max(0, Math.min(maxValour, ownStages + inherited)),
      until:s.elapsed + 1e9,
      lingerUntil:s.elapsed + 1e9};
    if (existing.filter(banner => banner.until > s.elapsed).length
        < bannerLimitOf(stats)) existing.push(placed);
    else existing[0] = placed;
    s.placedBanners = existing;
    s.bannerStages ??= {};
    if (inherited > 0)
      s.bannerStages[skill.id] = placed.valour;
    s.valour = Math.max(0, ...Object.values(s.bannerStages), 0);
    syncPlacedBanners(s);
    if (s.ascSys) s.ascSys.valour = s.valour;
    // 3.19 placement buffs: War grants Adrenaline 0.05s/stage
    // (Perfidy mod increases duration), Defiance taunts 0.05s/stage
    // (Perfidy mod increases taunt duration), Dread's Perfidy mod
    // raises maximum Fortification while placed (stats fold).
    if (skill.id === 'pob-war-banner' && placed.valour > 0) {
      s.uniqueStates ??= {};
      const adrenalineUntil = s.elapsed + .05 * placed.valour
        * (1 + (stats.warBannerAdrenalineDurationPct || 0));
      s.uniqueStates.adrenalineUntil = Math.max(
        s.uniqueStates.adrenalineUntil || 0, adrenalineUntil);
    }
    if (skill.id === 'pob-defiance-banner' && placed.valour > 0 && e)
      applyTaunt(e, {kind:'player'}, s.elapsed,
        .15 * placed.valour * (1 + (stats.tauntDurationPct || 0)
          + (stats.defianceBannerTauntDurationPct || 0)));
    if (skill.id === 'pob-dread-banner' && placed.valour > 0) {
      s.dreadFortifyBonus = 10 + (stats.dreadBannerFortifyMaxBonus || 0);
      s.dreadFortifyUntil = s.elapsed + .05 * placed.valour;
    }
    // Defiant Stand: placing at maximum Valour grants charges.
    if (placed.valour >= maxValour && s.charges?.enabled) {
      for (let i = 0; i < (stats.enduranceChargeOnFullValourBanner || 0); i++)
        grantSkillCharge(s.charges, 'endurance');
      for (let i = 0; i < (stats.frenzyChargeOnFullValourBanner || 0); i++)
        grantSkillCharge(s.charges, 'frenzy');
    }
    addLog(s, 'combat', `插下${skill.name}，英勇 ${placed.valour}。`);
    return true;
  }
  // Detonate Mines: force the armed sequence on the next tick.
  if (!deploymentPulse && skill.id === DETONATE_MINES_ID) {
    if (!paySkillCost(s, stats, pool, {mainSkill:!deploymentPulse})) return false;
    s.forceDetonateMines = true;
    s.actionCount++;
    if (e) e.actions = (e.actions || 0) + 1;
    return true;
  }
  // Trap throw / support-mine placement: pay once, deploy, no direct
  // hit. Native mines keep their reservation branch above.
  if (!deploymentPulse && (stats.trapMode || stats.mineMode)) {
    if (stats.mineMode && stats.convertedMineReservation) {
      const armed = s.deployments.instances.reduce((total, instance) =>
        instance.kind === 'mine' && instance.detonation === 'armed'
          ? total + instance.count : total, 0);
      if (armed >= (stats.mineLimitTotal ?? 15)) return false;
      // The new mines must fit the unreserved mana budget.
      if (!stats.bloodMagic
        && stats.convertedMineReservation.costPerMine
          * Math.max(1, stats.minePerThrow || 1) > stats.manaCap) return false;
    }
    if (!paySkillCost(s, stats, pool, {mainSkill:!deploymentPulse})) return false;
    noteBowManaSpent(s, skill, stats, pool);
    const deployment = deploymentForAction(s, stats, support);
    if (!deployment) return false;
    if (stats.mineMode && stats.convertedMineReservation) {
      const after = getStats(s);
      s.mana = Math.min(s.mana, after.manaCap);
    }
    s.actionCount++;
    if (e) e.actions = (e.actions || 0) + 1;
    flushManaforged(s, recordDamage);
    return true;
  }
  // Non-direct trap pulses.
  if (deploymentPulse?.trap && e?.hp > 0) {
    const row = GEM_LEVEL_DATA[skill.id]?.sourceLevelRows[
      Math.max(0, (stats.gemLevel ?? 1) - 1)]?.statValues ?? {};
    if (skill.id === 'pob-conversion-trap') {
      // Converted pack members stop attacking and turn on the pack;
      // bosses/uniques are immune (original). No direct damage.
      if (!e.isBoss) {
        const seconds = (row.base_skill_effect_duration ?? 5300) / 1000
          * (1 + (stats.skillDurationPct || 0)) * (stats.skillDurationFactor ?? 1);
        e.convertedUntil = Math.max(e.convertedUntil || 0, s.elapsed + seconds);
      }
      return true;
    }
    if (skill.id === 'pob-bear-trap') {
      const constants = GEM_LEVEL_DATA[skill.id]?.constantStats ?? {};
      const seconds = (constants.base_skill_effect_duration ?? 3000) / 1000
        * (1 + (stats.skillDurationPct || 0)) * (stats.skillDurationFactor ?? 1);
      e.bearTrapUntil = Math.max(e.bearTrapUntil || 0, s.elapsed + seconds);
      e.bearTrapTakenPct = (constants['bear_trap_damage_taken_+%_from_traps_and_mines'] ?? 25) / 100;
      e.bearTrapSlowPct = Math.abs(constants['bear_trap_movement_speed_+%_final'] ?? -80) / 100;
    }
    if (skill.id === 'pob-siphoning-trap') {
      const constants = GEM_LEVEL_DATA[skill.id]?.constantStats ?? {};
      const seconds = (constants.base_skill_effect_duration ?? 3000) / 1000
        * (1 + (stats.skillDurationPct || 0)) * (stats.skillDurationFactor ?? 1);
      const members = Math.min(constants.ice_siphon_trap_max_beam_targets ?? 10,
        Math.max(1, e.pack?.size || 1));
      s.siphoningTrap = {until:s.elapsed + seconds,
        lifeRegen:((row.skill_life_regeneration_per_minute_per_affected_enemy ?? 0) * members
          + (row.skill_life_regeneration_per_minute_with_at_least_1_affected_enemy ?? 0)) / 60,
        manaRegen:((row.skill_mana_regeneration_per_minute_per_affected_enemy ?? 0) * members
          + (row.skill_mana_regeneration_per_minute_with_at_least_1_affected_enemy ?? 0)) / 60};
    }
  }
  // Bear Trap: enemies take increased damage from traps and mines.
  if ((deploymentPulse?.trap || deploymentPulse?.mine)
      && e?.bearTrapUntil > s.elapsed && e.bearTrapTakenPct)
    support = {...support, hitMore:(support.hitMore || 1) * (1 + e.bearTrapTakenPct)};
  const placedDeployment=null;
  if(!deploymentPulse){
    const plan=deploymentPlanForAction(s,stats,support);
    if(plan){
      if(!plan.canPlace)return true;
      if(!paySkillCost(s,stats,pool,{mainSkill:true}))return false;
      noteBowManaSpent(s,skill,stats,pool);
      if(!deploymentForAction(s,stats,support))return false;
      s.actionCount++;e.actions=(e.actions||0)+1;
      flushManaforged(s,recordDamage);
      return true;
    }
  }
  if(isAutomaticMinionAction(s)){
    castAutomaticMinionAction(s,stats,(enemy,kind,amount,sourceUnitId)=>recordDamage(enemy,kind,amount,sourceUnitId));
    return true;
  }
  if(minionMainCastAction(s,stats)){
    if(!castMinion(s,stats,support))return false;
    paySkillCost(s,stats,pool,{mainSkill:!deploymentPulse});
    s.actionCount++;e.actions=(e.actions||0)+1;
    return true;
  }
  if(minionUsesBasicAttack(s,stats)){
    // Reservations and attack-triggered minions accompany an automatic weapon
    // attack so their source conditions can be reached in idle combat.
    const raw=Math.max(1,stats.mainHandDamage?.damage||s.equipment.weapon?.base?.damage||1)*(1+(stats.attackPct||0));
    const amount=Math.min(e.hp,outgoing(s,e,raw,{physical:1},undefined,stats));
    if(amount>0)rollBleedingHitCharge(s.charges,e,stats,()=>random(s));
    e.hp=Math.max(0,e.hp-amount);recordDamage(e,'direct',amount);
    s.actionCount++;e.actions=(e.actions||0)+1;
    onMinionSkillHit(s,stats,support,{isAttack:true,amount});
    return true;
  }
  delete s.recent.uninterruptedCast;
  if (!deploymentPulse && !paySkillCost(s,stats,pool,{mainSkill:!deploymentPulse})) return false;
  if (!deploymentPulse) noteBowManaSpent(s, skill, stats, pool);
  // Unleash seals: gain one every interval (Seal Mender shortens it via
  // supportBonuses), up to the seal limit; casting spends all seals to
  // repeat the spell at the seal damage multiplier.
  if (!deploymentPulse && support.seals) {
    const interval=support.seals.intervalMs/1000;
    const last=s.unleashSealAt??s.elapsed;
    let acc=(s.unleashSealAcc||0)+Math.max(0,s.elapsed-last);
    const sealLimit=support.seals.limit+(stats.unleashMaxSealsBonus||0);
    let seals=Math.min(sealLimit,(s.unleashSeals||0)+Math.floor(acc/interval));
    acc=seals>=sealLimit?0:acc%interval;
    s.unleashSealAt=s.elapsed;s.unleashSealAcc=acc;s.unleashSeals=0;
    if(seals>0){
      support={...support,repeat:(support.repeat||1)+seals,
        repeatMultipliers:[...(support.repeatMultipliers||[1]),...Array(seals).fill(support.seals.damageMore)]};
    }
  }
  const exert=exertWarcry(s,stats,skill,support,()=>random(s));
  if (!deploymentPulse?.mine) {
    s.actionCount++;
    e.actions = (e.actions || 0) + 1;
  }
  if(skill.tags.includes('召唤'))s.recent.minionSkill=s.elapsed;
  if(skill.tags.includes('火焰'))s.recent.fireSkill=s.elapsed;
  if(skill.id.includes('vaal'))s.recent.vaalSkill=s.elapsed;
  if(skill.tags.includes('旅行')||skill.tags.includes('位移'))s.recent.movement=s.elapsed;
  const mine = deploymentPulse?.mine;
  if (POB_ACTIVE_DAMAGE_REGISTRY[skill.id] && s.activeGemInstanceId) {
    const corpseLife = monsterStats(currentArea(s), false, s.activeMap ? 0 : s.riftTier).maxHp*(1+(stats.corpseLifePct||0));
    const options = encounterOptions(s, stats, skill, support, corpseLife, () => random(s));
    if (deploymentPulse) options.activation = true;
    // Delayed hit settlement needs only the source category, not the
    // live mine/trap object (which belongs to the deployment system).
    options.deploymentPulse = typeof deploymentPulse === 'object' ? true : deploymentPulse;
    const action = resolveActiveUse(skill.id, options);
    if (action.needs.length) { if (action.needs.every(n => n === 'shield' || n === 'weapon')) return false; throw Error('主动技能缺少结算数据：' + skill.id + ' ' + action.needs.join(', ')); }
    const repeats = Array.from({length:Math.max(1, support.repeat)}, (_, index) => support.repeatMultipliers?.[index] ?? 1);
    // Lioneye's Glare: attacks you use yourself repeat an additional time.
    if(isAttack&&!deploymentPulse&&stats.attackRepeatBonus)
      for(let i=0;i<stats.attackRepeatBonus;i++)repeats.push(1);
    if (isAttack && stats.dualWielding) s.weaponSwingIndex = 1 - s.weaponSwingIndex;
    // Brand cast only attaches; activation pulses settle.
    if (placedDeployment?.kind !== 'brand')
      executeActiveUse(s, stats, support, action, options, repeats, exert, pool, recordDamage);
    if (skill.id === 'pob-bane') { applyCurseGems(s, stats, 'bane'); resolveDoomBlasts(s, stats, recordDamage); }
    if (!deploymentPulse) {
      if (isAttack && s.recent.crit === s.elapsed) fireTrigger(s, 'crit', recordDamage);
      if (isAttack && skill.tags.includes('近战') && e.hp <= 0) fireTrigger(s, 'meleeKill', recordDamage);
      if (skill.tags.includes('引导')) fireTrigger(s, 'channel', recordDamage);
    }
    if (isAttack && !deploymentPulse) { spellslingerCast(s, recordDamage); battlemageTriggerCast(s, recordDamage, exert); summonMirageArcher(s, stats); }
    if (!deploymentPulse) flushManaforged(s, recordDamage);
    if (!deploymentPulse) noteCastIntensity(s,stats,support,skill);
    maybeTawhoa(s,stats,support,skill,recordDamage,deploymentPulse);
    return true;
  }
  const skillRepeats = mine ? mineHitCount(mine, stats.additionalProjectiles, deploymentPulse.priorMines)
    : Math.max(1,skill.effects?.repeat||1);
  // Additional projectiles do not repeat-hit the leader: one hit lands
  // on the current target and the extra projectiles spread to the pack
  // through packMultiplier's share (Far Shot barrage no-spread converts
  // that share back into leader hits in reconcilePack). Counting them
  // as full repeats made GMP/Volley/Arrow Nova shotgun the leader.
  const repeats = Math.max(support.repeat,1) * skillRepeats
    +(isAttack&&!deploymentPulse?(stats.attackRepeatBonus||0):0);
  const nativeDot=skill.effects.nativeDot;
  let critical=false;
  for(let hit=0;hit<repeats;hit++){
    if (mine?.initialExplosion && skill.id === 'pob-pyroclast-mine-alt-x' && hit < 2) {
      const context = gemCalculationContexts.get(s);
      stats = getStats(s, hit === 0 ? {...context, damagePart:'mine-initial'} : context);
    } else if(needsRefresh(s,stats)){stats=getStats(s);support=supportBonuses(s,stats);}
    let weaponHand=0;
    if(isAttack&&(stats.dualWielding||stats.weaponCullBleedingByHand?.length===2)){
      weaponHand=s.weaponSwingIndex;
      s.weaponSwingIndex=1-weaponHand;
    }
    const fullLife=s.playerHp>=stats.maxHp;
    if(nativeDot){
      const kind=nativeDot.kind||'decay';
      const maxStages=stats.sourceSkillStats?.[nativeDot.stageCountStat];
      const previous=maxStages>1?e.ailments?.find(effect=>effect.kind===kind&&effect.sourceActionId===skill.id):null;
      const stage=maxStages>1?Math.min(maxStages,(previous?.stage??0)+1):null;
      const stageMultiplier=stage===null?1:1+(stage-1)*(1+(stats.sourceSkillStats[nativeDot.stageDamageStat]??0)/100);
      const effect=addAilment(e,kind,stats.nativeDotRate*stageMultiplier*conditionHitFactor(support,{fullLife}),stats.nativeDotDuration,kind==='native-dot'?{
        damageType:nativeDot.type,repeatPolicy:nativeDot.repeatPolicy??'strongest',sourceActionId:skill.id,maxStacks:nativeDot.maxStacks,
      }:undefined);
      if(effect&&stage!==null){
        effect.stage=stage;
        if(stage===maxStages)effect.fireExposure=Math.max(0,-(stats.sourceSkillStats['base_fire_damage_resistance_%']??0)/100);
      }
    }
    if(nativeDot?.hitless)continue;
    const repeatScale = support.repeatMultipliers?.[Math.floor(hit / skillRepeats)] ?? 1;
    const result = settleCombatHit(s, stats, support, skill, recordDamage, {hit, weaponHand, repeatScale, exert, pool, mine, actionCount:s.actionCount, triggered:deploymentPulse==='triggered',deploymentPulse,
      repeatIndex:Math.min(Math.max(1,support.repeat)-1,Math.floor(hit/Math.max(1,skillRepeats))),
      repeatTotal:Math.max(1,support.repeat)});
    critical ||= result?.crit;
    if (e.hp <= 0) break;
  }
  if (!deploymentPulse) {
    if (isAttack && critical) fireTrigger(s, 'crit', recordDamage);
    if (deploymentPulse !== 'triggered') {
      const helpers=uniqueSkillHelpers(s,stats,recordDamage);
      fireUniqueSkillEvent(s,'hit',stats,helpers);
      if (isAttack) {
        fireUniqueSkillEvent(s,'weaponHit',stats,helpers);
        if (skill.tags.includes('近战')) fireUniqueSkillEvent(s,'meleeHit',stats,helpers);
        if (s.enemy?.ailments?.some(a=>a.kind==='bleed'&&a.remaining>0))
          fireUniqueSkillEvent(s,'hitBleeding',stats,helpers);
        if ((s.enemy?.frozen||0)>0) fireUniqueSkillEvent(s,'hitFrozen',stats,helpers);
        if (s.enemy&&enemyCursed(s,s.enemy)) fireUniqueSkillEvent(s,'hitCursed',stats,helpers);
      }
      if (critical) {
        fireUniqueSkillEvent(s,'crit',stats,helpers);
        if (isAttack) {
          fireUniqueSkillEvent(s,'weaponCrit',stats,helpers);
          if (skill.tags.includes('近战')) fireUniqueSkillEvent(s,'meleeCrit',stats,helpers);
        }
      }
    }
    if (isAttack && skill.tags.includes('近战') && e.hp <= 0) fireTrigger(s, 'meleeKill', recordDamage);
    if (skill.tags.includes('引导')) fireTrigger(s, 'channel', recordDamage);
  }
  if (isAttack && !deploymentPulse) { spellslingerCast(s, recordDamage); battlemageTriggerCast(s, recordDamage, exert); summonMirageArcher(s, stats); }
  if (!deploymentPulse) flushManaforged(s, recordDamage);
  if (!deploymentPulse) noteCastIntensity(s,stats,support,skill);
  maybeTawhoa(s,stats,support,skill,recordDamage,deploymentPulse);
  return true;
}

// Enemy stun (3.19): chance = 200% x hit / effective stun threshold,
// threshold = max life reduced by the additive reduced-threshold pool
// (gear/tree/Seismic Cry buff in stats, inherent skill line, linked
// Stun-family supports); hits under a 20% chance never stun. Base
// duration 0.35s scaled by the increased-duration pool. The existing
// 90% reduction floor on the threshold factor is kept.
export function enemyStunChance(damage, enemyMaxHp, thresholdReduction) {
  if (!(damage > 0) || !(enemyMaxHp > 0)) return 0;
  return 2 * damage / (enemyMaxHp * Math.max(.1, 1 - (thresholdReduction || 0)));
}
export function enemyStunDuration(stats, support, crit) {
  return .35 * (1 + (stats.stunDuration || 0)
      + (stats.skillStunDurationPct || 0)
      + (support?.stun?.durationPct || 0))
    * (crit ? 1 + (stats.critStunDurationPct || 0) : 1)
    * (1 + (stats.twoHandStunDurationMorePct || 0));
}
function settleCombatHit(s, stats, support, skill, recordDamage, {hit, weaponHand, repeatScale, exert, pool, mine, actionCount, activeSegment, triggered, deploymentPulse=false, repeatIndex=0, repeatTotal=1}) {
  const e = s.enemy;
  const isAttack = skill.tags.includes('攻击');
  const isSpell = skill.tags.includes('法术');
  const fullLife = s.playerHp >= stats.maxHp;
  const enemyFullLife = e.hp >= e.maxHp;
  // The Fledgling: projectiles cannot collide with enemies in close
  // range (distance<=10). Against a pack they hit far members (pack
  // pool); against a single enemy (boss) the hit passes through.
  if(stats.projectileCloseRangeNoCollide&&skill.tags.includes('投射物')&&
      (e.distance??30)<=10&&(e.pack?.alive??1)<=1)return null;
  if(isAttack&&!activeSegment?.effects.alwaysHit&&random(s)>=stats.hitChance)return null;
  const bleedingAtHit=(e.ailments||[]).some(ailment=>ailment.kind==='bleed'&&ailment.rate>0&&ailment.remaining>0);
  const weaponCull=Math.max(isAttack&&bleedingAtHit?stats.weaponCullBleedingByHand?.[weaponHand]||0:0,stats.cullingStrike||0,enemyCursed(s,e)?stats.cullingStrikeAgainstCursed||0:0,
    // The Eternal Struggle: Exarch-dominant hits kill at 15% life or lower.
    stats.dominantSearingExarch?(stats.eternalExarchCullPct||0):0);
  const brittleCrit=e.brittleUntil>s.elapsed?(e.brittleValue||0):0;
  const isOffHand=weaponHand===1||weaponHand==='offHand';
  const offHandCrit=isOffHand?(stats.offHandCritChancePct||0):0;
  const rolledCrit=stats.nextAttackAlwaysCrit&&isAttack&&!skill.tags.includes('引导')||random(s)<Math.min(1,stats.critChance*(1+offHandCrit)+(isOffHand?stats.offHandCritFlat||0:0)+brittleCrit+curseCritBonus(s,e).chance+(enemyCursed(s,e)?(stats.baseCritChance||0)*(stats.critChanceAgainstCursedPct||0):0));
  let crit=rolledCrit || Boolean(activeSegment?.effects.guaranteedCrit) || Boolean(stats.alwaysCritFlask);
  // Crit confirmation (attacks only): a second accuracy roll; on
  // failure the crit downgrades to a normal hit. Guaranteed crits
  // confirm too; always-hit segments and 100% hit chance pass.
  if(crit&&isAttack&&!activeSegment?.effects.alwaysHit
    &&stats.hitChance<1&&random(s)>=stats.hitChance)crit=false;
  // Plume of Pursuit: spell skills always crit on the final repeat and
  // cannot crit except on the final repeat.
  if(isSpell&&stats.plumeFinalRepeatCrit)
    crit=repeatIndex>=repeatTotal-1?true:(stats.plumeNonFinalNoCrit?false:crit);
  if(stats.noCrit)crit=false;
  const nativeDamage=activeSegment ? null : nativeSkillDamage(s,skill,stats);
  // weaponMultiplier already rides skillMultiplier exactly once
  // (panel口径第7批); multiplying it again here double-counted it
  // against the power ratio and squared the added-damage share.
  const base=stats.damage*stats.skillMultiplier*skill.power*
    (activeSegment?.hitMore??1)*(repeatScale);
  let multiplier=base>0?frenzyDamageMultiplier(s.charges):1;
  // Heavy Strike: a chance to deal double damage.
  if(exert.doubleDamage||stats.hitDoubleChance>0&&random(s)<stats.hitDoubleChance)multiplier*=2;
  // Crest of Desire double damage / Black Zenith more hit damage:
  // hit-only multipliers (ailments keep their own base), shared with
  // panel/Tempest through hit-factors.
  multiplier*=socketedHitFactor(stats);
  if(crit&&stats.critDoubleDamageChance>0&&random(s)<stats.critDoubleDamageChance)multiplier*=2;
  if(stats.tripleDamageChance>0&&random(s)<stats.tripleDamageChance)multiplier*=3;
  if(exert.increased)multiplier*=1+exert.increased/stats.globalIncrease;
  if(exert.moreDamage&&exert.moreDamage!==1)multiplier*=exert.moreDamage;
  if(exert.packExtra&&hit===0)
    s.pendingExertPackExtra=(s.pendingExertPackExtra||0)+exert.packExtra;
  multiplier*=1+warcryDamageTaken(s,e,stats,isAttack);
  // Fist of War: the first slam hit after the interval is boosted
  // (damage + ailment more, area already in the stats pool); using it
  // restarts the interval. Repeats of the same use are not boosted.
  let fistBoosted=false;
  if(support.fist?.damageMore&&skill.tags.includes('近战')
      &&s.elapsed>=(s.fistReadyAt||0)){
    fistBoosted=true;
    multiplier*=support.fist.damageMore;
    s.fistReadyAt=s.elapsed+(support.fist.intervalMs||1800)/1000;
    s.fistBoostedUntil=s.elapsed;
  }
  // Ruthless: every third use of the skill hits much harder.
  if(support.ruthless&&actionCount%(support.ruthlessPeriod||3)===0){
    multiplier*=1+support.ruthless;
    if(stats.ruthlessIntimidateSeconds)
      e.intimidateUntil=Math.max(e.intimidateUntil||0,
        s.elapsed+stats.ruthlessIntimidateSeconds);
  }
  if(isAttack&&stats.doubleDamageChanceSlowAttack&&(stats.weaponRate||1)<1
      &&random(s)<stats.doubleDamageChanceSlowAttack)multiplier*=2;
  // Damage on Full Life / Hypothermia: shared condition factor with
  // the panel expectation (hit-factors).
  multiplier*=conditionHitFactor(support,{fullLife,chilled:e.chillTime>0});
  if(stats.ebbTide)multiplier*=s.mana<=stats.manaCap*.5?1.55:.85;
  if(stats.soloChoir)multiplier*=.8;
  if(s.flareUntil>=s.elapsed)multiplier*=1.6;
  if(e.exposedUntil>=s.elapsed)multiplier*=1.35;
  if(skill.id==='split'&&e.isBoss)multiplier*=1.25;
  if(skill.id==='reave'){
    multiplier*=1+(e.reaveStacks||0)*.12;
    e.reaveStacks=Math.min(4,(e.reaveStacks||0)+1);
  }
  // Elemental Overload: critical strikes deal no extra damage.
  const critFactor=stats.elementalOverload||stats.critNoExtraDamage?1:
Math.max(1,stats.critMulti+(isOffHand?(stats.offHandCritMulti||0):0)+curseCritBonus(s,e).multi);
  const poisonStacks=e.ailments?.filter(a=>a.kind==='poison').length||0;
  const poisonHitMore=1+(support.poisonHitMorePerStack||0)*Math.min(poisonStacks,support.poisonHitStackLimit||0);
  const rollMin=stats.lightningRollMin??.9;
  let damageRoll=rollMin+random(s)*2*(1-rollMin);
  if(stats.hitLuckyFlask)damageRoll=Math.max(damageRoll,rollMin+random(s)*2*(1-rollMin));
  // Voidforge: this hit's extra damage is one random element at its
  // full scaled value, replacing the panel's expected split.
  const voidforgeScale=activeSegment&&stats.voidforgePanelTotal>0
    ?Object.values(stats.damageParts).reduce((sum,value)=>sum+value,0)
      /stats.voidforgePanelTotal:1;
  const voidforgeRoll=stats.voidforgeExtraParts
    ?voidforgeHitParts(stats,()=>random(s),voidforgeScale):null;
  // Random-element gain/conversion (Moonbender's Wing, Starcaller,
  // Story/Fate of the Vaal, The Fulcrum): panel parts carry expected
  // shares; this hit rolls one element per group at full value.
  const randomElementRoll=rollRandomElementParts(
    voidforgeRoll?{...stats,damageParts:voidforgeRoll.parts}:stats,()=>random(s));
  const hitParts=randomElementRoll?.parts??voidforgeRoll?.parts??stats.damageParts;
  let rolledAmount=base>0?Math.max(1,Math.round(base*(voidforgeRoll?.factor??1)*(randomElementRoll?.factor??1)*multiplier*(support.hitMore||1)*poisonHitMore*damageRoll*(crit?critFactor:1))):0;
  if(stats.meleePhysicalMoreFlaskPct&&skill.tags.includes('近战')){
    const totalParts=Object.values(stats.damageParts).reduce((a,v)=>a+v,0);
    const share=totalParts>0?(stats.damageParts.physical||0)/totalParts:0;
    rolledAmount=Math.round(rolledAmount*(1+stats.meleePhysicalMoreFlaskPct*share));
  }
  if(rolledAmount>0){
    const totalParts=Object.values(hitParts).reduce((a,v)=>a+v,0);
    const physicalShare=totalParts>0?(hitParts.physical||0)/totalParts:0;
    // Dagger maximum physical / random-element extra settle at expected
    // value (labelled as such in the mastery text), not per-hit rolls.
    if(stats.daggerMaxPhysicalMorePct)
      rolledAmount=Math.round(rolledAmount*
        (1+stats.daggerMaxPhysicalMorePct*.5*physicalShare));
    if(stats.randomElementExtraPct)
      rolledAmount=Math.round(rolledAmount*
        (1+stats.randomElementExtraPct*physicalShare));
    if(skill.tags.includes('投射物')&&stats.projectileDamagePerPiercePct){
      const pierces=Math.min(5,(stats.pierce||0)+(stats.additionalPierce||0)
        +(support.projectiles?.pierce||0));
      const chains=Math.min(5,(stats.additionalChains||0)
        +(support.additionalChains||0));
      if(pierces+chains>0)
        rolledAmount=Math.round(rolledAmount*
          (1+stats.projectileDamagePerPiercePct)**(pierces+chains));
    }
  }
  // The Winds of Fate: non-critical strikes deal no damage.
  if(stats.nonCritNoDamage&&!crit)rolledAmount=0;
  // The Fulcrum: elemental damage with hits is Lucky while shocked —
  // the elemental share of the damage roll is rolled twice, higher taken.
  if(stats.elementalHitLucky&&rolledAmount>0){
    const totalParts=Object.values(hitParts).reduce((a,v)=>a+v,0);
    const share=totalParts>0?((hitParts.fire||0)+(hitParts.cold||0)
      +(hitParts.lightning||0))/totalParts:0;
    if(share>0){
      const second=rollMin+random(s)*2*(1-rollMin);
      rolledAmount=Math.max(1,Math.round(rolledAmount*((1-share)
        +share*Math.max(damageRoll,second)/damageRoll)));
    }
  }
  // Ryslatha's Coil: the physical share rolls inside the reshaped
  // minimum/maximum range instead of the generic band.
  if(stats.physicalRollMinFactor!==undefined&&rolledAmount>0){
    const totalParts=Object.values(hitParts).reduce((a,v)=>a+v,0);
    const share=totalParts>0?(hitParts.physical||0)/totalParts:0;
    if(share>0){
      const lo=stats.physicalRollMinFactor,hi=stats.physicalRollMaxFactor;
      const second=lo+random(s)*Math.max(0,hi-lo);
      rolledAmount=Math.max(1,Math.round(rolledAmount*((1-share)
        +share*second/damageRoll)));
    }
  }
  // Supercharge: lightning damage with non-critical strikes is Lucky
  // (rolled twice, higher taken) for the lightning share of the hit.
  if(!crit&&stats.lightningLuckyNonCrit&&rolledAmount>0){
    const totalParts=Object.values(stats.damageParts).reduce((a,v)=>a+v,0);
    const share=totalParts>0?(stats.damageParts.lightning||0)/totalParts:0;
    if(share>0){
      const second=rollMin+random(s)*2*(1-rollMin);
      rolledAmount=Math.max(1,Math.round(rolledAmount*((1-share)+share*Math.max(damageRoll,second)/damageRoll)));
    }
  }
  const breakdown=activeSegment?.effects.exposure||stats.physicalLifeLeech||stats.physicalManaLeech||stats.fireLifeLeech||
    stats.coldLifeLeech||stats.lightningLifeLeech||stats.chaosLifeLeech||stats.fireEnergyShieldLeech||
    stats.coldEnergyShieldLeech||stats.lightningEnergyShieldLeech||stats.chaosEnergyShieldLeech||stats.lightningManaLeech?{}:undefined;
  const ignoreArmour=stats.ignorePhysicalReductionChance>0&&stats.damageParts.physical>0&&rolledAmount>0&&
    random(s)<stats.ignorePhysicalReductionChance;
  // Inevitable Judgement: critical strikes ignore enemy elemental
  // resistances; non-critical strikes penetrate 10% of them.
  const hitStats=crit&&(stats.critPenetrationPct||stats.critIgnoreElementalResistances)
    ?{...stats,
      elementalPenetration:(stats.elementalPenetration||0)+(stats.critPenetrationPct||0),
      ...(stats.critIgnoreElementalResistances
        ?{ignoreFireResistance:1,ignoreColdResistance:1,ignoreLightningResistance:1}:{})}
    :!crit&&stats.nonCritElementalPenetration
      ?{...stats,elementalPenetration:(stats.elementalPenetration||0)
        +stats.nonCritElementalPenetration}
      :stats;
  const hpBeforeHit=e.hp;
  const mitigated=outgoing(s,e,rolledAmount,hitParts,undefined,hitStats,breakdown,ignoreArmour,0,undefined,isAttack,crit);let actualDamage=Math.min(e.hp,mitigated);
  if(isAttack)applyAttackHitDebuffs(s,e,stats,skill);
  if(!actualDamage){
    // Non-critical strikes that deal no damage (The Winds of Fate) still
    // hit: non-damaging ailments and debuffs apply.
    if(stats.nonCritNoDamage&&!crit&&base>0)
      applyHitEffects(s,Object.assign(Object.create(stats),{damageParts:hitParts}),
        support,skill,crit,damageRoll,repeatScale,fullLife,actionCount,{enemyFullLife});
    return null;
  }
  if(crit&&stats.elementalOverload){s.elementalOverloadUntil??={};s.elementalOverloadUntil[skill.id]=s.elapsed+8;}
  if(crit&&stats.flaskChargeOnCrit)s.flaskCharges=Math.min(30,round(s.flaskCharges+1));
  if(stats.lifeFlaskChargeOnHit&&s.elapsed>=s.fieldMedicineReadyAt){
    s.fieldMedicineReadyAt=s.elapsed+1;
    s.flaskCharges=Math.min(30,round(s.flaskCharges+1));
  }
  rollBleedingHitCharge(s.charges,e,stats,()=>random(s));
  if(stats.frenzyChargeOnHitWhileBleeding&&s.playerAilments?.bleeds?.length)grantSkillCharge(s.charges,'frenzy');
  s.recent.hitEnemy=s.elapsed;
  ascOnSkillUse(s,stats);ascOnHit(s,stats,e);
  if(e&&(e.isBoss||e.rareCount>0)){
    const zealotry=Object.values(stats.persistentSkillStatus||{}).some(st=>st.id==='pob-zealotry'&&st.active&&!st.generosity);
    if(zealotry&&random(s)<.1)createGround(s,'consecrated',CONSECRATED_DURATION,stats);
    if(stats.consecratedOnHitChance&&random(s)<stats.consecratedOnHitChance)
      createGround(s,'consecrated',stats.consecratedOnHitDuration||8,stats);
  }
  triggerUniqueOnslaught(s,'hitEnemy',stats,{uniqueHit:Boolean(e.isBoss)});
  rageEvent(s,stats,'hit');
  s.recent[crit?'crit':'nonCrit']=s.elapsed;
  if(crit&&isAttack)s.recent.weaponCrit=s.elapsed;
  if(isAttack)s.recent[stats.dualWielding&&s.weaponSwingIndex?'offHandHit':'mainHandHit']=s.elapsed;
  if(isSpell)s.recent.castSpell=s.elapsed;
  if(crit&&(stats.unholyMightOnCritChance>0&&random(s)<stats.unholyMightOnCritChance||stats.unholyMightOnCrit))
    s.unholyMightUntil=s.elapsed+(stats.unholyMightDuration||4);
  if(crit&&stats.elusiveOnCrit)gainElusive(s,stats);
  if(!crit&&isAttack&&stats.powerChargeOnNonCritClawDagger&&s.charges.enabled
    &&(['claw','dagger'].includes(s.equipment.weapon?.weaponType)
      ||stats.countsAsAllOneHandedMelee)
    &&random(s)<stats.powerChargeOnNonCritClawDagger)grantSkillCharge(s.charges,'power');
  if(e.isBoss&&stats.arcaneSurgeOnUniqueHitChance&&random(s)<stats.arcaneSurgeOnUniqueHitChance)
    s.arcaneSurgeUntil=Math.max(s.arcaneSurgeUntil||0,s.elapsed+4);
  if(crit&&stats.arcaneSurgeOnCrit)s.arcaneSurgeUntil=Math.max(s.arcaneSurgeUntil||0,s.elapsed+4);
  if(stats.arcaneSurgeOnHit)s.arcaneSurgeUntil=Math.max(s.arcaneSurgeUntil||0,s.elapsed+4);
  // Command of the Pit with a Hypnotic Eye Jewel socketed.
  if(isSpell&&stats.arcaneSurgeOnSpellHit)s.arcaneSurgeUntil=Math.max(s.arcaneSurgeUntil||0,s.elapsed+4);
  if(crit&&stats.blindOnCritChance&&random(s)<stats.blindOnCritChance){
    e.blindUntil=Math.max(e.blindUntil||0,s.elapsed+4);
    e.blindEvasionReduction=Math.max(e.blindEvasionReduction||0,
      clamp(.2*(1+(stats.blindEffectPct||0)),0,1));
  }
  if(isAttack&&!isOffHand&&stats.mainHandMaimChance
      &&random(s)<stats.mainHandMaimChance)
    e.maimUntil=Math.max(e.maimUntil||0,s.elapsed+4);
  if(isAttack&&isOffHand&&stats.offHandBlindChance
      &&random(s)<stats.offHandBlindChance){
    e.blindUntil=Math.max(e.blindUntil||0,s.elapsed+4);
    e.blindEvasionReduction=Math.max(e.blindEvasionReduction||0,.2);
  }
  if(stats.frenzyChargeOnMarkedHitChance&&enemyMarked(s,e)&&s.charges?.enabled
      &&random(s)<stats.frenzyChargeOnMarkedHitChance)
    grantSkillCharge(s.charges,'frenzy');
  if(stats.lifeFlaskChargeOnMarkedHit&&enemyMarked(s,e)
      &&s.elapsed>=(s.markedFlaskChargeAt||0)){
    s.markedFlaskChargeAt=s.elapsed+.5;
    s.flaskCharges=Math.min(30,round(s.flaskCharges+1));
  }
  if(stats.frenzyChargeOnUniqueHitChance&&e.isBoss&&s.charges?.enabled
      &&random(s)<stats.frenzyChargeOnUniqueHitChance)
    grantSkillCharge(s.charges,'frenzy');
  // Power Charge on Critical / Endurance Charge on Melee Stun support
  // channels (stun grant settles in the stun block below).
  if(crit&&support.charges?.onCritPower&&s.charges?.enabled
      &&random(s)<Math.min(1,support.charges.onCritPower))
    grantSkillCharge(s.charges,'power');
  // Behead: hitting a rare/unique enemy may refresh stolen modifiers.
  if(stats.beheadRefreshChance&&(e.isBoss||e.rarity==='rare')
      &&s.uniqueSystems?.stolen?.length
      &&random(s)<Math.min(1,stats.beheadRefreshChance)){
    const until=s.elapsed+(stats.beheadStolenDurationMs||20000)/1000;
    for(const entry of s.uniqueSystems.stolen)
      if(entry.until>s.elapsed)entry.until=Math.max(entry.until,until);
  }
  if(crit&&stats.powerChargeOnWandCritChance&&s.charges?.enabled
      &&s.equipment.weapon?.weaponType==='wand'
      &&random(s)<stats.powerChargeOnWandCritChance)
    grantSkillCharge(s.charges,'power');
  if(isAttack&&skill.tags.includes('近战')&&stats.fortifyOnMeleeHitMaceSceptreStaff
    &&(['mace','sceptre','staff'].includes(s.equipment.weapon?.weaponType)
      ||stats.countsAsAllOneHandedMelee))
    grantFortification(s,stats,stats.fortifyOnMeleeHitMaceSceptreStaff);
  if(hit===0&&stats.blindOnElementalSkillChance
    &&skill.tags.some(tag=>['火焰','冰霜','闪电'].includes(tag))
    &&random(s)<stats.blindOnElementalSkillChance){
    e.blindUntil=s.elapsed+4;
    e.blindEvasionReduction=clamp(.2*(1+(stats.blindEffectPct||0)),0,1);
  }

  if(crit&&e[dummyMeter])e[dummyMeter].crit+=actualDamage;
  if(s.charges.enabled)chargeEvent(s.charges,e.isBoss?'boss-hit':'hit',{frenzy:1,power:crit||e.isBoss?1:0},()=>random(s));
  if(crit&&s.charges.enabled)rollChargeEvent(s.charges,'crit',stats,()=>random(s));
  uniqueStatesOnHit(s,stats,uniqueStatesCtx(s,stats,{enemy:e,crit,
    melee:skill.tags.includes('近战'),frozen:e.frozen>0,
    stunned:false,playerBlinded:(s.playerBlindUntil||0)>s.elapsed,
    playerBleeding:(s.playerAilments?.bleeds||[]).length>0,
    onConsecratedGround:!!stats.onConsecratedGround}));
  if(crit)triggerUniqueOnslaught(s,'crit');
  applyCurseGems(s,stats,'hit',{attack:isAttack});
  uniqueSystemsOnHit(s,stats,{critical:crit},uniqueStatesCtx(s,stats,{
    applySocketedCurses:()=>applyCurseGems(s,stats,'hit',{attack:isAttack}),
    dominantEater:stats.dominantEaterOfWorlds,
    sacrificeMinion:()=>{const unit=s.allies.units.find(u=>u.hp>0&&u.kind!=='totem');if(unit)unit.hp=0;}}));
  // Mark on-hit gains: Poacher's life/mana and Warlord's leech only
  // on attack hits (leech feeds the real leech channel in drainHit
  // below, with its caps/instance rules, not instant healing);
  // quality charge chances trigger on any hit.
  let markLeech=null;
  {const gains=curseOnHitGains(s,e);
    if(isAttack){
      if(gains.life)s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+gains.life);
      if(gains.mana)s.mana=Math.min(stats.manaCap,(s.mana||0)+gains.mana);
      if(gains.lifeLeech||gains.manaLeech)
        markLeech={lifeLeech:gains.lifeLeech,manaLeech:gains.manaLeech};
    }
    if(s.charges.enabled){
      if(gains.frenzyChargeChance&&random(s)<gains.frenzyChargeChance)grantSkillCharge(s.charges,'frenzy');
      if(gains.enduranceChargeChance&&random(s)<gains.enduranceChargeChance)grantSkillCharge(s.charges,'endurance');
      if(gains.powerChargeChance&&random(s)<gains.powerChargeChance)grantSkillCharge(s.charges,'power');
    }}
  // Southbound: your hits can only kill frozen enemies.
  if(stats.hitsOnlyKillFrozen&&!(e.frozen>0)&&actualDamage>=e.hp)
    actualDamage=Math.max(0,e.hp-1);
  e.hp=Math.max(0,e.hp-actualDamage);const hitFloatEvent=recordDamage(e,'direct',actualDamage);if(crit&&hitFloatEvent)hitFloatEvent.crit=true;
  // Corrupting Cry support: first exerted attack hit applies
  // corrupted blood stacks.
  if(hit===0&&exert.corruptingCry)
    applyCorruptedBlood(s,stats,exert.corruptingCry,exert.corruptingCry.exertedStacks);
  // Infernal Cry: exerted attacks trigger Combust on ash-covered
  // enemies - a triggered melee hit at the cry level's base
  // multiplier (158% effectiveness at level 20), 60% of physical
  // damage converted to fire.
  if(hit===0&&exert.combustLevel&&e.hp>0&&e.infernalAshUntil>s.elapsed){
    const combustLevel=Math.min(40,exert.combustLevel);
    const combustMultiplier=combustLevel<=9?1+.0375*(combustLevel-1)
      :combustLevel<=30?1.3+.025*(combustLevel-9)
      :1.55+.0125*(combustLevel-30);
    const totalParts=Object.values(hitParts).reduce((a,v)=>a+v,0)||1;
    const combustParts={...hitParts,
      physical:(hitParts.physical||0)*.4,
      fire:(hitParts.fire||0)+(hitParts.physical||0)*.6};
    const combustRaw=stats.damage*combustMultiplier*damageRoll
      *(crit?critFactor:1)*(support.hitMore||1);
    const combustDealt=Math.min(e.hp,
      outgoing(s,e,combustRaw,combustParts,undefined,hitStats,undefined,false,0,undefined,true,crit));
    if(combustDealt>0){
      e.hp=Math.max(0,e.hp-combustDealt);
      recordDamage(e,'direct',combustDealt);
      actualDamage+=combustDealt;
    }
  }
  let hitDealt=actualDamage;
  if(!monsterCullingImmune(e)&&e.hp>0&&(e.hp<=e.maxHp*weaponCull||crit&&stats.critCullingStrike&&e.hp<=e.maxHp*stats.critCullingStrike)){
    s.recent.cull=s.elapsed;
    triggerUniqueOnslaught(s,'cull');
    const cullDamage=e.hp;e.hp=0;hitDealt+=cullDamage;recordDamage(e,'cull',cullDamage);
  }
  // Gifts from Above killing-blow mark: direct player hits and triggered
  // skills count; trap/mine/totem/mirage pulses do not.
  if(!deploymentPulse||deploymentPulse==='triggered')
    notePlayerHitDamage(e,hitDealt,crit);
  onMinionSkillHit(s,stats,support,{isAttack,amount:actualDamage});
  let stunnedThisHit=false;
  if(isAttack){
    let lifeOnHit=stats.lifeOnHit+(support.lifeOnHit||0);
    const lifeOnHitChance=Math.min(1,Math.max(0,stats.lifeOnHitChance||0));
    if(lifeOnHitChance>0&&random(s)<lifeOnHitChance)lifeOnHit+=Math.max(0,stats.lifeOnHitAmount||0);
    s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+lifeOnHit);
    if(stats.energyShieldOnHit)s.barrier=Math.min(stats.barrierMax,s.barrier+stats.energyShieldOnHit);
    if(e.hp>0){
      // Reduced-threshold pool: gear/tree/Seismic Cry buff (stats) +
      // inherent skill line (Ground Slam 25% etc.) + linked supports
      // (Stun / Endurance Charge on Melee Stun / Trauma). Earthquake
      // aftershock segments settle through this same roll.
      const thresholdReduction=(stats.stunThresholdReduction||0)
        +(stats.skillStunThresholdReduction||0)
        +(support.stun?.thresholdReduction||0);
      const stunChance=stats.mapCannotStun?0:enemyStunChance(actualDamage,e.maxHp*(1+monsterModEffects(e).stunThresholdPct),thresholdReduction);
      const ruthlessStun=support.ruthlessStunMs&&actionCount%(support.ruthlessPeriod||3)===0;
      if(!stats.mapCannotStun&&(ruthlessStun||stunChance>=.2&&random(s)<stunChance)){
        let duration=ruthlessStun?support.ruthlessStunMs/1000:enemyStunDuration(stats,support,crit);
        const doubleChance=(stats.doubleStunDurationChance||0)
          +(support.stun?.doubleDurationChance||0);
        if(doubleChance>0&&random(s)<Math.min(1,doubleChance))duration*=2;
        {const gains=curseOnHitGains(s,e);
         if(gains.doubleStunChance&&random(s)<Math.min(1,gains.doubleStunChance))duration*=2;
         if(gains.rageRegenOnStun)scheduleRageRegen(s,gains.rageRegenOnStun);}
        if(duration>0){
          stunnedThisHit=true;
          e.stun=Math.max(e.stun||0,duration);
          s.recent.stunEnemy=s.elapsed;
          rollChargeEvent(s.charges,'stun',stats,()=>random(s));
          uniqueStatesOnStun(s,stats,uniqueStatesCtx(s,stats));
          if(skill.tags.includes('近战')){
            rollChargeEvent(s.charges,'meleeStun',stats,()=>random(s));
            if(stats.fortifyOnMeleeStunChance>0&&random(s)<Math.min(1,stats.fortifyOnMeleeStunChance))grantFortification(s,stats);
            if(stats.enduranceChargeOnMeleeStunChance>0&&s.charges?.enabled&&random(s)<Math.min(1,stats.enduranceChargeOnMeleeStunChance))grantSkillCharge(s.charges,'endurance');
            if(support.charges?.onMeleeStunEndurance&&s.charges?.enabled
                &&random(s)<Math.min(1,support.charges.onMeleeStunEndurance))
              grantSkillCharge(s.charges,'endurance');
          }
        }
      }
    }
  }else if(isSpell&&!skill.tags.includes('召唤')&&stats.spellLifeOnHit){
    s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+stats.spellLifeOnHit);
  }
  if(!stats.cannotGainManaFlask)s.mana=Math.min(stats.manaCap,s.mana+stats.manaPerHit);
  if(crit&&s.damageFloat?.at===s.elapsed)s.damageFloat.critDirect+=actualDamage;
  s.lastHit={raw:rolledAmount,mitigated,amount:actualDamage,crit,at:s.elapsed,
    ...(activeSegment?{activeSourceId:s.activeGemInstanceId,activeSegmentPart:activeSegment.part, segment:activeSegment.index + 1, activeDamageParts:stats.damageParts}: {})};
  if (activeSegment) {
    e.activeHits = (e.activeHits || 0) + 1;
    onActiveHit(s, stats, activeSegment, breakdown, crit);
  }
  if (mine) {
    e.mineHits = (e.mineHits || 0) + 1;
    s.lastHit.mineSourceId = s.activeGemInstanceId;
    s.lastHit.segment = hit + 1;
  }
  const inflictedBleed=applyHitEffects(s,(voidforgeRoll||randomElementRoll||triggered)
    ?Object.assign(Object.create(stats),{damageParts:hitParts,
      ...(triggered&&isSpell?{triggeredSpellHit:1}:{})}):stats,
    support,skill,crit,damageRoll,repeatScale,fullLife,actionCount,
    {enemyFullLife,stunned:stunnedThisHit});
  drainHit(s,exert.warcries?.length||markLeech?{...stats,
    ...(exert.warcries?.length?{exertedHit:1}:{}),
    ...(markLeech?{lifeLeech:(stats.lifeLeech||0)+markLeech.lifeLeech,
      manaLeech:(stats.manaLeech||0)+markLeech.manaLeech}:{})}:stats,
    actualDamage,breakdown?.physicalShare,breakdown,crit,skill.tags.includes('近战'));
  // Endless Hunger: 20% of overkill damage is leeched as life
  // (normal leech over time, life only).
  // Punishment: overkill damage reflected to nearby allies (next pack
  // in the single-target model) as physical damage.
  if(mitigated>hpBeforeHit&&e.hp<=0){
    const reflect=punishmentOverkillReflect(s,e);
    if(reflect>0){
      const amount=(mitigated-hpBeforeHit)*reflect;
      if(s.pendingExplosion&&s.pendingExplosion.type==='physical')
        s.pendingExplosion.amount+=amount;
      else if(!s.pendingExplosion)s.pendingExplosion={amount,type:'physical'};
      else (s.pendingExplosions??=[]).push({amount,type:'physical'});
    }
  }
  if(stats.overkillLeechPct&&mitigated>hpBeforeHit&&e.hp<=0)
    drainHit(s,{...stats,lifeLeech:stats.overkillLeechPct,physicalLifeLeech:0,
      lifeLeechOnCrit:0,fireLifeLeech:0,coldLifeLeech:0,lightningLifeLeech:0,
      chaosLifeLeech:0,manaLeech:0,physicalManaLeech:0,energyShieldLeech:0,
      spellEnergyShieldLeech:0,fireEnergyShieldLeech:0,coldEnergyShieldLeech:0,
      lightningEnergyShieldLeech:0},mitigated-hpBeforeHit);
  uniqueFlaskOnHit(s,stats,{rng:()=>random(s),crit,melee:skill.tags.includes('近战'),
    damage:actualDamage,lightningShare:breakdown?.lightningShare||0,
    fullLifeBefore:enemyFullLife,hexproof:monsterModEffects(e).hexproof,
    grantCharge:type=>{if(s.charges?.enabled)grantSkillCharge(s.charges,type,()=>random(s));},
    applyWither:(enemy,dur)=>applyPlayerWither(enemy,dur,stats)});
  // Cinderswallow crafted: leech 1.5% of expected ignite damage on ignite.
  if(stats.cinderswallowIgniteLeech&&e.ailments?.some(a=>a.kind==='ignite'&&a.remaining>0)){
    const rate=Math.max(...e.ailments.filter(a=>a.kind==='ignite').map(a=>a.rate),0);
    s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+rate*4*.015);
  }
  const impaleStatsForHit=inflictedBleed&&stats.impaleEffectIfBleedingHit
    ?{...stats,impaleEffect:(stats.impaleEffect||0)+stats.impaleEffectIfBleedingHit}:stats;
  const stored=impaleHit(s,rolledAmount,impaleStatsForHit,()=>random(s),{melee:isAttack&&skill.tags.includes('近战')});
  if(stored>0&&e.hp>0){
    const damage=Math.min(e.hp,outgoing(s,e,stored,{physical:1},undefined,stats.impaleOverwhelmPct?{...stats,impaleOverwhelmActive:1}:stats));
    e.hp-=damage;
    if(e.hp<=0)e.critKillMark=false;
    recordDamage(e,'direct',damage);
  }
  const cull=Math.max(activeSegment?.effects.cull || 0,support.culling||0,stats.cullingStrike||0,enemyMarked(s,e)?stats.markedCullingStrike:0,enemyCursed(s,e)?stats.cullingStrikeAgainstCursed||0:0,
    stunnedThisHit&&stats.stunHitCullingStrike?.1:0);
  if(!monsterCullingImmune(e)&&e.hp>0&&e.hp<=e.maxHp*cull){
    s.recent.cull=s.elapsed;
    triggerUniqueOnslaught(s,'cull');
    if(support.cullRecovery&&e.hp<=e.maxHp*support.culling)s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+stats.maxHp*support.cullRecovery);
    const cullDamage=e.hp;e.hp=0;e.critKillMark=false;recordDamage(e,'cull',cullDamage);
  }
  // Knockback Support: chance on hit pushes the enemy back in the
  // distance model (base 5 units, scaled by increased knockback
  // distance); the enemy then spends time closing again, which is
  // the spatial effect in this abstraction. Bosses resist by the
  // same distance cap every push source uses.
  if(stats.knockbackChance&&e.hp>0
      &&random(s)<Math.min(1,stats.knockbackChance))
    e.distance=Math.min(40,(e.distance??30)
      +5*(1+(stats.knockbackDistancePct||0)));
  // Shockwave Support: melee hits trigger Shockwave (stored uses by
  // support level, 1s refill) dealing (160-260)% of base attack
  // damage in an area around the enemy; pack coverage rides
  // packExtraMultiplier, the leader takes the triggered hit itself.
  if(support.trigger?.shockwave&&isAttack&&skill.tags.includes('近战')
      &&e.hp>0&&random(s)<Math.min(1,support.trigger.shockwave)){
    const grant=(support.grantedEffects||[])
      .find(entry=>['SupportShockwave','SupportVoidShockwave'].includes(entry.supportEffectId));
    const level=Math.max(1,grant?.level||20);
    const cap=1+Math.floor((level-1)/5);
    const refill=Math.max(0,Math.floor(
      (s.elapsed-(s.shockwaveRefillAt??s.elapsed))));
    s.shockwaveUses=Math.min(cap,(s.shockwaveUses??cap)+refill);
    if(refill)s.shockwaveRefillAt=s.elapsed;
    if(s.shockwaveUses>0){
      s.shockwaveUses--;
      if(s.shockwaveUses===cap-1)s.shockwaveRefillAt=s.elapsed;
      const basePct=1.6+(level-1)*(1/19);
      const ratio=basePct/Math.max(.01,stats.weaponMultiplier||1);
      const waveRaw=Math.max(1,Math.round(actualDamage*ratio));
      const wave=Math.min(e.hp,waveRaw); // actualDamage already mitigated; do not mitigate twice
      if(wave>0){e.hp=Math.max(0,e.hp-wave);recordDamage(e,'direct',wave);}
    }
  }
  return {crit, actualDamage};
}

function onActiveHit(s, stats, segment, breakdown, crit) {
  const e = s.enemy;
  const fx = segment.effects;
  if (fx.blindChance > 0 && random(s) < fx.blindChance) {
    e.blindUntil = Math.max(e.blindUntil, s.elapsed + 4);
    e.blindEvasionReduction = clamp(.2 * (1 + stats.blindEffectPct), 0, 1);
  }
  if (fx.exposure && breakdown) {
    const exposure = pobActiveExposure(segment, {cold:breakdown.coldShare, fire:breakdown.fireShare, lightning:breakdown.lightningShare});
    if (exposure) e.activeExposure = {...exposure, until:s.elapsed + exposure.duration};
  }
  if (segment.origin === 'corpse') {
    e.virtualCorpsesConsumed = (e.virtualCorpsesConsumed || 0) + 1;
    e.corpseCount = Math.max(0, (e.corpseCount || 0) - 1);
  }
  if (fx.frenzyChance && random(s) < fx.frenzyChance) grantSkillCharge(s.charges, 'frenzy');
  if (crit && fx.powerOnCritChance && random(s) < fx.powerOnCritChance) grantSkillCharge(s.charges, 'power');
  if (e.isBoss && fx.powerOnRareHitChance && random(s) < fx.powerOnRareHitChance) grantSkillCharge(s.charges, 'power');
}

function settleActiveEntries(s, stats, support, cast, entries, recordDamage) {
  let critical = false;
  const skill = skillFor(s);
  for (let repeatIndex=0;repeatIndex<cast.repeats.length;repeatIndex++) {
    const repeatScale=cast.repeats[repeatIndex];
    for (const {segment, dots} of entries) {
      if (s.enemy.hp <= 0) return;
      if (needsRefresh(s, stats)) {
        stats = getStats(s);
        support = supportBonuses(s, stats);
      }
      let result;
      // Distinct-target segments cannot shotgun the leader; they feed pack
      // coverage through packExtraMultiplier in getStats instead.
      if (segment && segment.targetScope !== 'distinct') {
        const hit = activeHitStats(stats, support, skill, segment);
        result = settleCombatHit(s, hit.stats, support, hit.skill, recordDamage, {
          hit:segment.index, weaponHand:Number(cast.options.hand === 'off'), repeatScale,
          repeatIndex, repeatTotal:cast.repeats.length,
          exert:cast.exert, pool:cast.pool, actionCount:cast.actionCount, activeSegment:segment,
          deploymentPulse:cast.options?.deploymentPulse ?? false,
          triggered:cast.options?.deploymentPulse === 'triggered',
        });
        if (result?.crit) critical = true;
      }
      for (const dot of dots) {
        if (segment?.targetScope === 'distinct' && dot.requiresHit) continue;
        if (!dot.requiresHit || result) inflictActiveDot(s, stats, skill, support, dot, repeatScale);
      }
      if (result && s.corruptingFever?.until > s.elapsed
          && skill.id !== 'pob-corrupting-fever' && s.corruptingFever.dot) {
        inflictActiveDot(s, stats, skill, support, s.corruptingFever.dot, 1,
          s.corruptingFever.instanceId);
      }
    }
  }
}

function activeTimerFor(s, event, action, options, repeats, exert, pool) {
  const spec = activeTimerSpec(event, action);
  if (!spec) return;
  const {duration, interval} = spec;
  const enemy = s.enemy;
  enemy.activeTimers ??= [];
  const instanceId = s.activeGemInstanceId;
  enemy.activeTimers.push({instanceId,id:action.id,kind:event.kind,at:s.elapsed,
    nextAt:s.elapsed+interval,until:duration === null ? null : s.elapsed+duration,interval,
    remaining:spec.remaining,options:{...options},repeats:[...repeats],
    exert:{...exert},pool,actionCount:s.actionCount});
}

function applyActiveEvents(s, stats, action, options, repeats, exert, pool) {
  const enemy = s.enemy;
  const instanceId = s.activeGemInstanceId;
  const state = s.pobActiveSkillState[instanceId];
  for (const event of action.events) {
    switch (event.kind) {
      case 'create-corpses':
        if (hasDesecrateGem(s)) {
          enemy.corpseCount = Math.min(event.limit ?? 10, (enemy.corpseCount ?? 0) + Math.max(0, Math.trunc(event.count || 0)));
          enemy.corpseLevel = event.level;
          addCorpses(s, Math.max(0, Math.trunc(event.count || 0)),
            stats.additionalCorpses || 0);
        } else syncCorpsePool(s, stats.additionalCorpses || 0);
        break;
      case 'consume-charges':
        for (const type of ['frenzy','power','endurance']) consumeCharges(s.charges,type,Math.max(0,Math.trunc(event[type] || 0)));
        break;
      case 'consume-hex': {
        const consumed = highestDoomHex(s, enemy);
        if (consumed) {
          if (consumed.entry.doomSupport)
            (s.doomBlastQueue ??= []).push({curseId:consumed.id,
              ...consumed.entry.doomSupport, doom:consumed.doom});
          delete enemy.curseGems[consumed.id];
        }
        break;
      }
      case 'consume-shock':
        enemy.shock = 0;
        enemy.shockTime = 0;
        break;
      case 'consecrated-ground':
        enemy.consecratedGroundUntil = Math.max(enemy.consecratedGroundUntil || 0,s.elapsed+event.duration);
        break;
      case 'exposure': {
        const values = ['fire','cold','lightning'].map((type,index)=>({type,value:stats.damageParts[type]||0,index}));
        const highest = Math.max(...values.map(value=>value.value));
        enemy.activeExposure = {types:values.filter(value=>value.value===highest&&highest>0).map(value=>value.type),
          resistancePct:event.resistancePct,duration:event.duration,until:s.elapsed+event.duration};
        break;
      }
      case 'blind':
        if (event.chance >= 1 || random(s) < event.chance) {
          enemy.blindUntil = Math.max(enemy.blindUntil || 0,s.elapsed+4);
          enemy.blindEvasionReduction = clamp(.2*(1+(stats.blindEffectPct||0)),0,1);
        }
        break;
      case 'life-sacrifice':
        s.playerHp = Math.max(1,s.playerHp-stats.fullLife*event.fraction);
        break;
      case 'life-and-es-sacrifice': {
        const total = stats.fullLife + stats.barrierMax;
        const cost = total*event.fraction;
        const shield = Math.min(s.barrier,cost);
        s.barrier -= shield;
        s.playerHp = Math.max(1,s.playerHp-(cost-shield));
        if (event.spellMore) {
          s.vaalRighteousFireUntil = s.elapsed + (event.duration || 4);
          s.vaalRighteousFireSpellMore = event.spellMore;
        }
        break;
      }
      case 'self-damage':
        if (event.amount > 0) takeHit(s,stats,event.amount);
        break;
      case 'trauma':
        state.trauma = action.state.trauma;
        state.traumaUntil = s.elapsed+event.duration;
        if (event.selfDamage > 0) takeHit(s,stats,event.selfDamage);
        break;
      case 'blood-charge':
        state.bloodCharges = Math.min(event.limit,state.bloodCharges || 0) + event.onSurvive;
        break;
      case 'blood-charges':
        state.bloodCharges = Math.min(9,(state.bloodCharges || 0)+event.additional);
        state.bloodChargesUntil = s.elapsed+event.duration;
        break;
      case 'fuses':
      case 'infernal-debuff':
      case 'spikes':
        enemy.activeEvents ??= [];
        enemy.activeEvents.push({instanceId,id:action.id,...event,until:s.elapsed+(event.duration||0)});
        break;
      case 'guard':
        s.activeSkillGuard = {instanceId,id:action.id,capacity:event.capacity,remaining:event.capacity,
          fraction:event.fraction,until:s.elapsed+event.duration};
        break;
      case 'self-burn':
        s.righteousFire = {instanceId, rate:event.rate, spellMore:event.spellMore,
          castSpeedMore:event.castSpeedMore};
        break;
      case 'on-hit-buff':
        s.corruptingFever = {instanceId, until:s.elapsed + (event.duration || 6),
          refreshLifeSpent:event.refreshLifeSpent,
          dot:action.dots?.find(dot => dot.levelStat?.includes('blood_surge')) || action.dots?.[0]};
        break;
      case 'projectile-added-fire':
        s.flameWallAddedFire = {minimum:event.minimum, maximum:event.maximum,
          until:s.elapsed + (event.duration || 0)};
        break;
      case 'incubating':
        s.plagueIncubatingUntil = s.elapsed + 2;
        s.plaguePoisonMore = event.poisonMore || 1;
        break;
      case 'death-debuff':
      case 'rune':
      case 'capture-projectiles':
      case 'mirages':
      case 'lightning-orb':
      case 'orb':
      case 'replace-blade-timer':
      case 'repeat-while-deployed':
      case 'ragestorm':
      case 'wait-for-shock':
      case 'requires-weapon-interval':
      case 'sum-wounds':
      case 'channel':
      case 'shard':
      case 'shield':
      case 'thorn':
      case 'volley':
      case 'beam':
      case 'bolt':
      case 'tendril':
      case 'final-volley':
        activeTimerFor(s,event,action,options,repeats,exert,pool);
        enemy.activeEvents ??= [];
        enemy.activeEvents.push({instanceId,id:action.id,...event,until:Number.isFinite(event.duration)?s.elapsed+event.duration:null});
        break;
      case 'trigger':
        enemy.triggeredSkills ??= [];
        enemy.triggeredSkills.push({id:event.id,at:s.elapsed,instanceId});
        break;
      default:
        enemy.activeEvents ??= [];
        enemy.activeEvents.push({instanceId,id:action.id,...event,until:Number.isFinite(event.duration)?s.elapsed+event.duration:null});
    }
  }
}

function noteActiveStateLinks(s, action) {
  const enemy = s.enemy;
  if (!enemy) return;
  if (action.id === 'pob-frost-bolt')
    enemy.frostbolts = Math.min(10, (enemy.frostbolts || 0)
      + Math.max(1, action.segments.length));
  if (action.id === 'pob-ice-nova' || action.id === 'pob-vortex')
    enemy.frostbolts = 0;
  if (action.id === 'pob-ethereal-knives' || action.id === 'pob-bladefall')
    enemy.lingeringBlades = Math.min(50, (enemy.lingeringBlades || 0)
      + Math.max(1, action.segments.length));
  if (action.id === 'pob-blade-blast') enemy.lingeringBlades = 0;
}

function advanceActiveTimers(s, byInstance, recordDamage) {
  const enemy=s.enemy;
  if (!enemy?.activeTimers?.length) return;
  const keep=[];
  for (const timer of enemy.activeTimers) {
    if (timer.until !== null && timer.until <= s.elapsed || timer.remaining <= 0) continue;
    const context=byInstance.get(timer.instanceId);
    if (!context || timer.nextAt > s.elapsed+1e-9) { keep.push(timer); continue; }
    const sourceState=s.pobActiveSkillState[timer.instanceId] || {};
    const options={...timer.options,state:{...sourceState},activation:true,detached:true};
    const action=resolveActiveUse(timer.id,options);
    if (action?.segments.length) {
      const cast={instanceId:timer.instanceId,id:timer.id,at:s.elapsed,actionCount:timer.actionCount,
        options,repeats:timer.repeats,exert:timer.exert,pool:timer.pool,next:0};
      const entries=action.segments.filter(segment=>segment.delay===0).map(segment=>({segment,dots:[]}));
      withGemContext(s,context,()=>settleActiveEntries(s,getStats(s,context),supportBonuses(s,getStats(s,context)),cast,entries,recordDamage));
      storeActiveState(s,timer.instanceId,action,options);
    }
    timer.remaining--;
    timer.nextAt += timer.interval;
    if (timer.remaining>0 && (timer.until===null || timer.nextAt<=timer.until+1e-9)) keep.push(timer);
  }
  enemy.activeTimers=keep;
  if (enemy.activeEvents) enemy.activeEvents=enemy.activeEvents.filter(event=>event.until===null||event.until>s.elapsed);
}

// Impending Doom: hex ending queues a Doom Blast (chaos spell hit on the
// current enemy, single-target model). 0.15s cooldown, 3 stored uses.
function resolveDoomBlasts(s, stats, recordDamage) {
  const queue = s.doomBlastQueue;
  if (!queue?.length || !s.enemy || s.enemy.hp <= 0) return;
  s.doomBlastState ??= {uses:3, nextAt:0};
  const state = s.doomBlastState;
  while (queue.length) {
    if (state.uses <= 0) {
      if (s.elapsed < state.nextAt) return;
      state.uses = 3;
    }
    const blast = queue.shift();
    const base = doomBlastBase(blast.level);
    state.uses--;
    if (state.uses === 0) state.nextAt = s.elapsed + base.cooldown
      / (1 + (stats.globalCooldownRecovery ?? 0));
    const avg = (base.min + base.max) / 2;
    const increased = 1 + (stats.damagePct || 0) + (stats.spellDamagePct || 0)
      + (stats.chaosPct || 0) + (stats.areaPct || 0);
    const crit = random(s) < base.critChance + (stats.spellCritFlat || 0)
      + base.critChance * .4 * s.charges.stacks.power.length;
    const raw = avg * increased * (1 + base.morePer5Doom / 100 * (blast.doom || 0) / 5)
      * (crit ? (stats.critMulti || 1.5) : 1);
    const amount = Math.min(s.enemy.hp,
      outgoing(s, s.enemy, raw, {chaos:1}, undefined, stats));
    if (amount > 0) {
      s.enemy.hp = Math.max(0, s.enemy.hp - amount);
      recordDamage(s.enemy, 'direct', amount);
    }
    if (s.enemy.hp <= 0) return;
  }
}

// Tempest Shield (3.19): when you block a hit, deal lightning damage
// to the attacker and chain +1 times. One bolt per blocked hit (attack
// and/or spell portion), no mana cost, no trigger cooldown in the
// original. The bolt settles in its own gem context, so linked
// supports, Battlemage, penetration, crit (6% base), quality shock
// chance and culling all apply; chain hits land on other pack members
// (pool damage), never re-hit a single boss.
export function tempestShieldTrigger(s, recordDamage) {
  const e = s.enemy;
  if (!e || e.hp <= 0) return 0;
  const tempest = tempestShieldStats(s);
  if (!tempest) return 0;
  const {stats: ts, support} = tempest;
  const crit = !ts.noCrit && random(s) < (ts.effectiveCritChance ?? ts.critChance ?? 0);
  if (crit) {
    s.recent.crit = s.elapsed;
    if (ts.elementalOverload) {
      s.elementalOverloadUntil ??= {};
      s.elementalOverloadUntil['pob-tempest-shield'] = s.elapsed + 8;
    }
    if (s.charges?.enabled) rollChargeEvent(s.charges, 'crit', ts, () => random(s));
  }
  // Lightning's wide native range (896-2688 at lv20) rolls inside the
  // hit; added damage rides the same factor, average unchanged.
  const baseMin = ts.sourceSkillStats?.spell_minimum_base_lightning_damage || 0;
  const baseMax = ts.sourceSkillStats?.spell_maximum_base_lightning_damage || 0;
  const roll = baseMax > baseMin && baseMin > 0
    ? (baseMin + random(s) * (baseMax - baseMin)) / ((baseMin + baseMax) / 2)
    : .9 + random(s) * .2;
  const double = random(s) < (ts.hitDoubleChance || 0) ? 2 : 1;
  const base = ts.typedDamage * ts.skillMultiplier
    * commonHitFactor(ts, support);
  const raw = base * roll * double
    * (crit && !ts.elementalOverload ? Math.max(1, ts.critMulti || 1.5) : 1);
  if (!(raw > 0)) return 0;
  const breakdown = {};
  let dealt = Math.min(e.hp,
    outgoing(s, e, raw, ts.damageParts, undefined, ts, breakdown,
      false, 0, undefined, false, crit));
  if (!(dealt > 0)) return 0;
  const primaryDealt = dealt;
  e.hp = Math.max(0, e.hp - dealt);
  const event = recordDamage(e, 'direct', dealt);
  if (crit && event) event.crit = true;
  notePlayerHitDamage(e, dealt, crit);
  drainHit(s, ts, dealt, breakdown.physicalShare || 0, breakdown, crit, false);
  if (ts.spellLifeOnHit)
    s.playerHp = Math.min(lifeRecoveryLimit(s, ts), s.playerHp + ts.spellLifeOnHit);
  // Shock: quality chance (tempestShockChance from the aura resolve)
  // plus inherent crit shock and global shock chance, magnitude on
  // the shared non-damaging model.
  const shockChance = (ts.tempestShockChance || 0) + (ts.shockChance || 0)
    + (crit && !ts.critNoInherentNonDamaging ? 1 : 0);
  if (e.hp > 0 && !ts.secretsOfSuffering && shockChance > 0
      && random(s) < Math.min(1, shockChance)) {
    const effect = 1 + (ts.nonDamagingAilmentEffect || 0) + (ts.shockEffectPct || 0);
    e.shock = monsterShockMagnitude(e,.1,effect-1,.5+(ts.maxShockEffectPct||0));
    e.shockTime = Math.max(e.shockTime || 0,
      2 * (1 + (ts.ailmentDurationPct || 0)
        + (ts.elementalAilmentDurationPct || 0)
        + (ts.lightningAilmentDurationPct || 0) + (ts.shockDurationPct || 0)));
    s.recent.shockEnemy = s.elapsed;
  }
  // Spell hits stun on the same threshold formula as attack hits.
  if (e.hp > 0) {
    const thresholdReduction = (ts.stunThresholdReduction || 0)
      + (ts.skillStunThresholdReduction || 0)
      + (support.stun?.thresholdReduction || 0);
    const stunChance = ts.mapCannotStun?0:enemyStunChance(dealt, e.maxHp*(1+monsterModEffects(e).stunThresholdPct), thresholdReduction);
    if (stunChance >= .2 && random(s) < stunChance) {
      let duration = enemyStunDuration(ts, support, crit);
      const doubleChance = (ts.doubleStunDurationChance || 0)
        + (support.stun?.doubleDurationChance || 0);
      if (doubleChance > 0 && random(s) < Math.min(1, doubleChance)) duration *= 2;
      if (duration > 0) {
        e.stun = Math.max(e.stun || 0, duration);
        s.recent.stunEnemy = s.elapsed;
        if (s.charges?.enabled) rollChargeEvent(s.charges, 'stun', ts, () => random(s));
      }
    }
  }
  const cull = Math.max(support.culling || 0, ts.cullingStrike || 0);
  if (!monsterCullingImmune(e) && e.hp > 0 && cull > 0 && e.hp <= e.maxHp * cull) {
    s.recent.cull = s.elapsed;
    dealt += e.hp;
    recordDamage(e, 'cull', e.hp);
    e.hp = 0;
    e.critKillMark = false;
  }
  // Chain +1 native, plus additional chains; each chain hit lands on
  // another living pack member at the same mitigated size.
  const chains = 1 + Math.max(0, Math.floor((ts.additionalChains || 0)
    + (support.additionalChains || 0)));
  const alive = e.pack?.alive ?? 1;
  const chainHits = e.hp > 0 ? Math.min(chains, Math.max(0, alive - 1)) : 0;
  for (let i = 0; i < chainHits && e.hp > 0; i++) {
    const chained = Math.min(e.hp, primaryDealt);
    e.hp = Math.max(0, e.hp - chained);
    recordDamage(e, 'direct', chained);
    dealt += chained;
  }
  return dealt;
}

// Spellslinger: wand attacks trigger linked spells in its socket group,
// each on its own 0.6s cooldown scaled by cooldown recovery (gem level
// grants 0-38% increased). Reservation is charged in applyAuras (20% per
// linked spell); triggered spells pay no mana and deal (30-20)% less
// damage with hits and ailments by gem level (reservation-links.mjs).
function spellslingerCast(s, recordDamage) {
  if (!s.enemy || s.enemy.hp <= 0) return;
  // Original: triggers on wand attacks only.
  if (s.equipment.weapon?.weaponType !== 'wand') return;
  const groups = equippedGemGroups(s).filter(group =>
    group.persistent.some(member => member.definition?.id === 'pob-spellslinger'
      && member.instance));
  if (!groups.length) return;
  s.spellslingerReadyAt ??= {};
  const contexts = activeGemContexts(s);
  for (const group of groups) {
    const slinger = group.persistent.find(member =>
      member.definition?.id === 'pob-spellslinger' && member.instance);
    // Reservation must actually be up (budget/enabled) to trigger.
    const status = getStats(s).persistentSkillStatus?.[slinger.instance.id];
    if (!status?.active) continue;
    const slingerLevel = slinger.instance.level;
    for (const member of group.active) {
      if (member.definition?.id === 'pob-spellslinger' || !member.instance) continue;
      const context = contexts.find(entry => entry.instance.id === member.instance.id);
      if (!context || !context.skill.tags.includes('法术')) continue;
      if (!POB_ACTIVE_DAMAGE_REGISTRY[context.skill.id]) continue;
      if ((s.spellslingerReadyAt[member.instance.id] ?? 0) > s.elapsed) continue;
      const {stats, support} = statsForGemContext(s, context);
      const recovery = (stats.globalCooldownRecovery ?? 0)
        + spellslingerCooldownRecoveryPct(slingerLevel) / 100
        + (slinger.instance.quality + (slinger.qualityBonus || 0)) / 100;
      const cooldown = .6 / Math.max(.01, 1 + recovery);
      s.spellslingerReadyAt[member.instance.id] = s.elapsed + cooldown;
      // 3.19 Spellslinger grants no wand-damage gain (3.24 rework);
      // triggered spells only take the less damage multiplier.
      const scaled = {...support,
        hitMore:(support.hitMore || 1) * (1 - spellslingerLessDamagePct(slingerLevel) / 100),
        deploymentDamageScale:(support.deploymentDamageScale || 1)
          * (1 - spellslingerLessDamagePct(slingerLevel) / 100)};
      withGemContext(s, context, () => {
        const corpseLife = monsterStats(currentArea(s), false, s.activeMap ? 0 : s.riftTier).maxHp*(1+(stats.corpseLifePct||0));
        const options = encounterOptions(s, stats, context.skill, scaled, corpseLife, () => random(s));
        options.deploymentPulse = 'triggered';
        const action = resolveActiveUse(context.skill.id, options);
        if (!action.needs.length) {
          executeActiveUse(s, stats, scaled, action, options, [1], exertWarcry(s, stats, context.skill, scaled, ()=>random(s)), null, recordDamage);
        }
      });
      if (s.enemy.hp <= 0) return;
    }
  }
}

// Battlemage's Cry: exerted attacks trigger a supported spell linked
// to the cry (no mana cost, once per exerted attack).
function battlemageTriggerCast(s, recordDamage, exert) {
  if (!exert?.warcries?.includes('pob-battlemages-cry')) return;
  if (!s.enemy || s.enemy.hp <= 0) return;
  const groups = equippedGemGroups(s).filter(group =>
    group.active.some(member => member.definition?.id === 'pob-battlemages-cry'
      && member.instance));
  const contexts = activeGemContexts(s);
  for (const group of groups) {
    for (const member of group.active) {
      if (member.definition?.id === 'pob-battlemages-cry' || !member.instance) continue;
      const context = contexts.find(entry => entry.instance.id === member.instance.id);
      if (!context || !context.skill.tags.includes('法术')) continue;
      if (!POB_ACTIVE_DAMAGE_REGISTRY[context.skill.id]) continue;
      const {stats, support} = statsForGemContext(s, context);
      withGemContext(s, context, () => {
        const corpseLife = monsterStats(currentArea(s), false, s.activeMap ? 0 : s.riftTier).maxHp*(1+(stats.corpseLifePct||0));
        const options = encounterOptions(s, stats, context.skill, support, corpseLife, () => random(s));
        options.deploymentPulse = 'triggered';
        const action = resolveActiveUse(context.skill.id, options);
        if (!action.needs.length) {
          executeActiveUse(s, stats, support, action, options, [1],
            {doubleDamage:false,increased:0,moreDamage:1,warcries:[],packExtra:0,combustLevel:0,corruptingCry:null},
            null, recordDamage);
        }
      });
      if (s.enemy.hp <= 0) return;
    }
  }
}

// Automation / Autoexertion: linked instant spells (Automation, no
// reservation, 150% cost multiplier, reduced cooldown recovery) and
// linked warcries (Autoexertion, 20% reservation per warcry charged in
// applyAuras, base cost overwritten to 10, exert only - no buffs or
// charges) trigger automatically when their cooldown is over.
function automationCast(s, stats) {
  if (!s.enemy || s.enemy.hp <= 0) return;
  const groups = equippedGemGroups(s).filter(group =>
    group.persistent.some(member => member.instance
      && ['pob-automation', 'pob-autoexertion'].includes(member.definition?.id)));
  if (!groups.length) return;
  s.automationReadyAt ??= {};
  s.automationState ??= {};
  for (const group of groups) {
    for (const host of group.persistent) {
      const hostId = host.definition?.id;
      if (!host.instance || !['pob-automation', 'pob-autoexertion'].includes(hostId)) continue;
      const status = stats.persistentSkillStatus?.[host.instance.id];
      if (hostId === 'pob-autoexertion' && !status?.active) continue;
      if (hostId === 'pob-automation' && status && !status.active && status.pauseReason) continue;
      const hostLevel = host.instance.level;
      const quality = host.instance.quality + (host.qualityBonus || 0);
      for (const member of group.active) {
        if (!member.instance || member.definition?.id === hostId) continue;
        const definition = ACTIVE_EFFECT_DEFINITIONS[member.definition?.id];
        if (!definition) continue;
        const isWarcry = definition.kind === 'warcry';
        if (hostId === 'pob-autoexertion'
          && member.definition?.id === 'pob-generals-cry') continue;
        if (hostId === 'pob-autoexertion' ? !isWarcry
          : !['guard', 'buff', 'brand'].includes(definition.kind)) continue;
        if (guardOnCooldown(s, member.definition.id)) continue;
        // The member's own gem context panel: level/quality bonuses,
        // warcry power/duration mods, the additive cooldown pool and
        // stored-use capacity all match the manual pipeline.
        const context = activeGemContexts(s)
          .find(entry => entry.instance.id === member.instance.id);
        const memberContext = context ? statsForGemContext(s, context) : null;
        const memberStats = memberContext ? memberContext.stats : stats;
        const memberSupport = memberContext ? memberContext.support : null;
        const level = memberStats.gemLevel ?? member.instance.level;
        const hostRecovery = (hostId === 'pob-automation'
          ? automationCooldownRecoveryPct(hostLevel) + quality * .25
          : autoexertionCooldownRecoveryPct(hostLevel) + quality * .5) / 100;
        let period;
        if (isWarcry && memberStats.warcryCooldownBase !== undefined) {
          period = memberStats.warcryCooldownBase
            / Math.max(.01, 1 + memberStats.warcryCooldownRecoveryPool + hostRecovery)
            + (memberStats.cooldownFlat || 0)
            + (memberStats.socketedCooldownFlat || 0);
          if (memberStats.warcryIgnoreCooldown) period = 0;
          else if (memberStats.warcryCooldownSet !== undefined)
            period = memberStats.warcryCooldownSet;
        } else {
          const baseCooldown = GEM_LEVEL_DATA[member.definition.id]?.cooldowns?.[level - 1] || 0;
          period = baseCooldown / Math.max(.01,
            1 + (stats.globalCooldownRecovery ?? 0) + hostRecovery
              + (definition.kind === 'guard'
                ? (memberStats.guardCooldownRecovery || 0) : 0));
          // Guard cooldown starts after the buff ends.
          if (definition.kind === 'guard') {
            const resolved = resolveActiveEffect(member.definition.id, level,
              member.instance.quality + (member.qualityBonus || 0));
            if (resolved) period += resolved.duration
              * activeEffectContext(s, memberStats, memberSupport,
                member.definition.id).durationFactor;
          }
        }
        period = Math.max(.6, period);
        // Stored cooldown uses for autoexerted warcries (Second Wind /
        // Echoes): charges refill one per period, same as manual.
        let chargeState = null;
        if (hostId === 'pob-autoexertion') {
          const capacity = Math.max(1, memberStats.cooldownUses || 1);
          chargeState = s.automationState[member.instance.id] ??=
            {charges: 1, seen: 1, nextRefillAt: 0, period};
          if (capacity > chargeState.seen) {
            chargeState.charges += capacity - chargeState.seen;
            chargeState.seen = capacity;
          } else if (capacity < chargeState.seen) {
            chargeState.charges = Math.min(chargeState.charges, capacity);
            chargeState.seen = capacity;
          }
          chargeState.period = period;
          while (chargeState.charges < capacity
              && chargeState.nextRefillAt > 0
              && chargeState.nextRefillAt <= s.elapsed) {
            chargeState.charges++;
            chargeState.nextRefillAt += period;
          }
          if (chargeState.charges >= capacity) chargeState.nextRefillAt = 0;
          if (chargeState.charges <= 0) continue;
        } else if ((s.automationReadyAt[member.instance.id] ?? 0) > s.elapsed) continue;
        const supportCosts = group.supports
          .filter(m => m.instance && canSupport(m.definition, member.definition))
          .map(m => ({id:m.definition.id, level:m.instance.level}));
        let cost = curseManaCost({id:member.definition.id, level, supportCosts}, stats);
        if (hostId === 'pob-automation') cost = Math.floor(cost * AUTOMATION_COST_MULTIPLIER);
        else {
          let multiplier = 1;
          for (const support of supportCosts) {
            multiplier *= gemSupportManaMultiplier(support.id, support.level);
          }
          cost = Math.floor(AUTOEXERTION_BASE_COST * multiplier);
        }
        const costStats = {...stats, manaCost: cost};
        const pool = paymentPool(s, costStats, false);
        if (!pool) continue;
        if (!canCastActiveEffect(s, member.instance, level,
          member.instance.quality + (member.qualityBonus || 0),
          {boss: Boolean(s.enemy?.isBoss),
            power: s.enemy?.isBoss ? 20 : 10})) continue;
        const endurance = member.definition.id === 'pob-immortal-call'
          && s.charges?.enabled ? s.charges.stacks.endurance.length : 0;
        const effect = isWarcry
          ? castWarcry(s, memberStats, member.instance, level,
              member.instance.quality + (member.qualityBonus || 0),
              {autoexerted: true, support: memberSupport})
          : castActiveEffect(s, member.instance, level,
              member.instance.quality + (member.qualityBonus || 0),
              activeEffectContext(s, memberStats, memberSupport,
                member.definition.id,
                {power: s.enemy?.isBoss ? 20 : 10,
                  cooldownRecovery: (stats.globalCooldownRecovery || 0)
                    + hostRecovery
                    + (definition.kind === 'guard'
                      ? (memberStats.guardCooldownRecovery || 0) : 0),
                  enduranceCharges: endurance}));
        if (!effect) continue;
        paySkillCost(s, costStats, pool);
        if (endurance) consumeCharges(s.charges, 'endurance', endurance);
        if (!isWarcry && effect.manaConsumed) { s.mana = Math.max(0, s.mana - effect.manaConsumed); noteManaSpent(s, effect.manaConsumed); }
        noteGuardUse(s, stats, member.definition.id);
        if (chargeState) {
          chargeState.charges--;
          if (!chargeState.nextRefillAt)
            chargeState.nextRefillAt = s.elapsed + period;
        } else {
          s.automationReadyAt[member.instance.id] = s.elapsed + period;
        }
      }
    }
  }
}


// --- Original trigger / totem supports ---
function groupSupportMember(group, ids) {
  return group.supports.find(member => member.instance && ids.includes(member.definition?.id));
}
function triggerInfoForGroup(group) {
  const member = groupSupportMember(group, Object.keys(TRIGGER_SUPPORTS));
  if (!member) return null;
  const rule = TRIGGER_SUPPORTS[member.definition.id];
  const actives = group.active.map(m => ({member:m, skill:skillForId(m.definition?.id)})).filter(x => x.skill);
  const partnerOk = !rule.partner || actives.some(({skill}) =>
    rule.partner === 'attack' ? skill.tags.includes('攻击')
    : rule.partner === 'melee' ? skill.tags.includes('攻击') && skill.tags.includes('近战')
    : skill.tags.includes('引导'));
  if (!partnerOk) return null;
  // Manaforged Arrows triggers bow attacks; the other trigger supports
  // trigger spells. Cast when Damage Taken additionally caps the
  // supported spell's level requirement by its level row.
  const spells = actives.filter(({member:target, skill}) => {
    if (rule.target === 'bow') {
      return skill.tags.includes('攻击') && skill.weapons?.includes('bow')
        && canSupport(member.definition, target.definition);
    }
    if (!skill.tags.includes('法术') || skill.tags.includes('引导')) return false;
    return true;
  });
  return spells.length ? {member, rule, spells} : null;
}
function arcaneBrandEligibleSpell(skill) {
  return skill.tags.includes('法术')
    && !['引导','瓦尔','烙印','图腾','陷阱','地雷','守卫','保留','光环','捷','触发','战吼','咒术']
      .some(tag => skill.tags.includes(tag));
}
function isTriggeredSpellContext(context) {
  // Arcanist Brand triggers its linked spells; they cannot be cast by
  // hand while the brand gem is in the same link group.
  if (context.instance.definitionId !== ARCANE_BRAND_ID
      && context.group.active.some(member => member.instance
        && member.definition?.id === ARCANE_BRAND_ID)
      && arcaneBrandEligibleSpell(context.skill)) return true;
  // A spell supported by a trigger support is uncastable by hand even when
  // the partner skill is missing (original spell_uncastable_if_triggerable).
  if (context.skill.tags.includes('引导')) return false;
  // Spellslinger/Automation/Autoexertion linked skills are likewise
  // uncastable by hand (spell_uncastable_if_triggerable).
  if (context.group.persistent.some(member => member.instance
    && ['pob-spellslinger', 'pob-automation', 'pob-autoexertion'].includes(member.definition?.id))) {
    return true;
  }
  const member = groupSupportMember(context.group, Object.keys(TRIGGER_SUPPORTS));
  if (!member) return false;
  const rule = TRIGGER_SUPPORTS[member.definition.id];
  if (rule.target === 'bow') {
    return context.skill.tags.includes('攻击') && context.skill.weapons?.includes('bow')
      && canSupport(member.definition, context.definition);
  }
  return context.skill.tags.includes('法术');
}
// Focused Ballista applies to ballista totems from Ballista Totem Support
// and to native ballista skills (Siege/Artillery Ballista) alike; the
// eligibility layer already requires the SummonsTotem type, which the
// Ballista Totem support adds to a bow skill in the same group.
function focusedBallistaInfo(context,stats) {
  const member = contextSupportMember(context, [FOCUSED_BALLISTA_ID]);
  if (!member) return null;
  const totemMember = contextSupportMember(context, Object.keys(TOTEM_SUPPORTS));
  const ballistaSupport = totemMember
    && TOTEM_SUPPORTS[totemMember.definition.id].kind === 'ballista';
  if (!ballistaSupport && !canSupport(member.definition, context.definition)) return null;
  return focusedBallistaMods(gemMemberEffectLevel(member,stats), memberQuality(member));
}
function totemInfoForContext(context, stats, support) {
  const member = contextSupportMember(context, Object.keys(TOTEM_SUPPORTS));
  if (!member) return null;
  // Qualification: Earthbreaker only converts slams, Spell/Ballista
  // Totem only their eligible hosts (unique crab totem is item-granted
  // and already gated by its socket).
  if (member.definition.id !== 'unique-crab-totem'
      && !canSupport(member.definition, context.definition)) return null;
  const skill = context.skill;
  if (isAncestorTotemId(skill.id) || skill.tags.includes('图腾')
      || skill.tags.includes('烙印') || skill.tags.includes('陷阱')
      || skill.tags.includes('地雷')) return null;
  const rule = TOTEM_SUPPORTS[member.definition.id];
  if (rule.kind === 'earthbreaker'
      && !(skill.tags.includes('攻击') && skill.tags.includes('近战')
        && (skill.tags.includes('猛击')
          || skill.pob?.skillTypes?.includes('Slam')))) return null;
  if (rule.kind === 'spell' && !skill.tags.includes('法术')) return null;
  if (rule.kind === 'ballista'
      && !(skill.tags.includes('攻击') && skill.weapons?.includes('bow')))
    return null;
  const multiple = contextSupportMember(context, [MULTIPLE_TOTEMS_ID]);
  const focused = rule.kind === 'ballista' ? focusedBallistaInfo(context,stats) : null;
  // Earthbreaker owner area / quality damage read straight from the
  // support gem rows, so panel and scheduler probes (which have no
  // supportBonuses for this context) agree with placement.
  const earthbreakerRow = rule.kind === 'earthbreaker'
    ? gemLevelRow(member.definition.id,gemMemberEffectLevel(member,stats)) : null;
  const ownerAreaPct = rule.kind === 'earthbreaker'
    ? (support?.totem?.ownerAreaPct
        ?? (earthbreakerRow?.statValues
          ?.['ancestor_totem_grants_owner_area_of_effect_+%_with_melee_skills'] || 0) / 100)
    : 0;
  const qualityDamagePct = rule.kind === 'earthbreaker'
    ? (support?.totem?.damagePct
        ?? Math.trunc(.5 * memberQuality(member)) / 100) : 0;
  // Support less x Multiple Totems less x Focused more, each its own
  // multiplier; Earthbreaker quality totem damage is increased, so it
  // joins as a (1 + increased) factor, never added to a final less.
  const damageMultiplier = totemDamageMultiplier(member.definition.id,
      gemMemberEffectLevel(member,stats), multiple ? gemMemberEffectLevel(multiple,stats) : 0)
    * (focused?.damageMore ?? 1)
    * (1 + qualityDamagePct);
  return {member, multiple, rule, focused,
    // Base 1 + support extra + Multiple Totems + Ancestral Bond +
    // stats.totemLimit (already net of Runebinder's -1).
    limit: totemLimitFor(stats, {extraLimit: rule.extraLimit,
      multiple: !!multiple}),
    placeCount: multiple ? 2 : 1,
    damageMultiplier,
    duration: rule.duration ?? TOTEM_DURATION,
    ownerAreaPct,
    intervalScale: 1 / (1 + rule.speedFinal / 100) / (focused?.attackSpeedMore ?? 1)};
}
function placeSupportTotem(s, context, stats, support) {
  const info = totemInfoForContext(context, stats, support);
  if (!info || info.limit <= 0 || !s.enemy || s.deployments.targetAt === null)
    return false;
  const allowance = totemPlaceAllowance(s, info.limit, info.placeCount);
  if (allowance <= 0) return false;
  support ??= supportBonuses(s, stats);
  const duration = info.duration
    * deploymentDurationFactor(stats, support, stats.totemDurationPct || 0);
  const interval = stats.interval * info.intervalScale;
  const totemLife = totemMaxLife({
    definitionId: context.vaalFallback ? context.definition.id : context.instance.definitionId,
    level: stats.gemLevel ?? context.instance.level,
    quality: memberQuality(context),
    supportId: info.member.definition.id,
    supportLevel: gemMemberEffectLevel(info.member,stats),
    fullLife: stats.fullLife,
    playerLevel: s.level,
    increasedPct: stats.totemLifePct || 0,
  });
  for (let index = 0; index < allowance; index++) {
    addDeployment(s.deployments, {
      kind: 'totem', sourceId: context.instance.id,
      definitionId: context.instance.definitionId,
      level: stats.gemLevel ?? context.instance.level, count: 1,
      duration, interval, cooldown: 0, hp: totemLife, maxHp: totemLife,
      pulseElapsed: Math.max(0, interval - .25),
      castCost: Math.max(0, stats.manaCost || 0),
      ownerAreaPct: info.ownerAreaPct,
    });
  }
  noteTotemSummon(s, stats);
  return true;
}

// --- Arcanist Brand (秘术烙印) linked-spell triggering ---
// 3.19 values: triggered spells deal (69-63)% less damage, hits against
// the branded enemy deal (40-59)% more, 40% less area of effect, 40%
// reduced chain range. The less applies to hits and ailments/DoT; the
// more is hit-only. No extra mana: the brand cast cost is the cost.
function arcaneBrandFactors(level) {
  const steps = Math.max(0, level - 1) / 19;
  return {
    less: 1 - (69 - 6 * steps) / 100,
    hitMore: 1 + (40 + 19 * steps) / 100,
  };
}
function activateArcaneBrand(s, deployment, contexts, recordDamage) {
  const brandContext = contexts.find(candidate =>
    candidate.instance.id === deployment.sourceId);
  if (!brandContext || !s.enemy || s.enemy.hp <= 0) return false;
  const {less, hitMore} = arcaneBrandFactors(deployment.level ?? 1);
  let fired = false;
  for (const context of contexts) {
    if (context.instance.id === deployment.sourceId) continue;
    if (context.group.id !== brandContext.group.id) continue;
    if (!arcaneBrandEligibleSpell(context.skill)) continue;
    const {stats, support} = statsForGemContext(s, context);
    if (!stats.gemLayout.mainActive) continue;
    s.triggerReadyAt ??= {};
    if ((s.triggerReadyAt[context.instance.id] || 0) > s.elapsed) continue;
    if (stats.cooldown > 0)
      s.triggerReadyAt[context.instance.id] = s.elapsed + stats.cooldown;
    const scaledStats = cloneStats(stats, {
      areaOfEffectPct: (1 + (stats.areaOfEffectPct || 0)) * .6 - 1,
      chainRangePct: (stats.chainRangePct || 0) - .4});
    const scaledSupport = {...support,
      hitMore: (support.hitMore || 1) * less * hitMore,
      deploymentDamageScale: (support.deploymentDamageScale || 1) * less};
    withGemContext(s, context, () =>
      attackEnemy(s, scaledStats, scaledSupport, null, recordDamage, true));
    fired = true;
    if (!s.enemy || s.enemy.hp <= 0) break;
  }
  return fired;
}
function activateBrandDeployment(s, deployment, contexts, recordDamage) {
  const definitionId = deployment.definitionId
    ?? s.gemInstances?.[deployment.sourceId]?.definitionId;
  if (definitionId === ARCANE_BRAND_ID)
    return activateArcaneBrand(s, deployment, contexts, recordDamage);
  const context = contexts.find(candidate =>
    candidate.instance.id === deployment.sourceId);
  if (!context) return false;
  const {stats, support} = statsForGemContext(s, context);
  if (!stats.gemLayout.mainActive) return false;
  const pulseRecord = (enemy, kind, amount, sourceUnitId) =>
    recordDamage(enemy, kind, amount, sourceUnitId);
  withGemContext(s, context, () =>
    attackEnemy(s, stats, support, null, pulseRecord, true));
  return true;
}
// Brand Recall: recall every brand, activate each once, then re-attach
// up to the attached cap. Durations are not refreshed. Extra cost is
// 20% of each recalled brand's cast cost, on top of the recall cost;
// the total is pre-checked through the same payment pool, so an
// unaffordable recall spends nothing.
function castBrandRecall(s, stats, support, recordDamage) {
  const brands = activeDeployments(s, 'brand')
    .sort((a, b) => a.startedAt - b.startedAt || a.id - b.id);
  if (!brands.length || !s.enemy) return false;
  const extra = Math.round(brands.reduce((sum, d) => sum + (d.castCost || 0), 0) * .2);
  const costStats = cloneStats(stats, {manaCost: (stats.manaCost || 0) + extra});
  const pool = paymentPool(s, costStats, false);
  if (!pool || !paySkillCost(s, costStats, pool, {mainSkill: true}))
    return false;
  noteBowManaSpent(s, skillFor(s), costStats, pool);
  const contexts = activeGemContexts(s);
  for (const deployment of brands) setBrandAttached(s, deployment, false);
  for (const deployment of brands) {
    activateBrandDeployment(s, deployment, contexts, recordDamage);
    if (!s.enemy || s.enemy.hp <= 0) break;
  }
  // Re-attach in creation order under each brand's attached cap; the
  // rest stay detached on their detached clock.
  for (const deployment of brands) {
    if (!s.deployments.instances.includes(deployment)) continue;
    const definitionId = deployment.definitionId
      ?? s.gemInstances?.[deployment.sourceId]?.definitionId;
    if (attachedBrandCount(s) < brandAttachedLimit(definitionId, stats))
      setBrandAttached(s, deployment, true);
  }
  s.actionCount++;
  if (s.enemy) s.enemy.actions = (s.enemy.actions || 0) + 1;
  flushManaforged(s, recordDamage);
  return true;
}

// Mirage Archer support: summon on bow attack hit, original limit 1
// (+2 Occupying Force), duration 4s scaled by duration mods, attacks at
// -60% final attack speed with the level-row damage multiplier.
function summonMirageArcher(s, stats) {
  const context = gemCalculationContexts.get(s);
  if (!context || !s.enemy || s.deployments.targetAt === null) return;
  if (s.equipment.weapon?.weaponType !== 'bow') return;
  const member = groupSupportMember(context.group, [MIRAGE_ARCHER_ID]);
  if (!member) return;
  const mine = s.deployments.instances.filter(d =>
    d.kind === 'mirage' && d.sourceId === context.instance.id && d.status === 'active');
  if (stats.mirageNoSummonNear && mine.length) return;
  const limit = mirageLimit(stats);
  let excess = mine.reduce((sum, d) => sum + d.count, 0) + 1 - limit;
  for (const old of mine) {
    if (excess <= 0) break;
    const cut = Math.min(old.count, excess);
    old.count -= cut; excess -= cut;
  }
  s.deployments.instances = s.deployments.instances.filter(d => d.count > 0);
  const mirageInterval = stats.interval * MIRAGE_INTERVAL_SCALE;
  addDeployment(s.deployments, {
    kind:'mirage', sourceId:context.instance.id,
    definitionId:context.instance.definitionId, skillId:context.skill.id,
    level:stats.gemLevel ?? context.instance.level, count:1,
    duration:mirageDuration(stats), interval:mirageInterval,
    cooldown:0, hp:null, maxHp:null,
    pulseElapsed:Math.max(0, mirageInterval - .25),
  });
}
// Tinctures occupy flask slots (slot.flask with kind 'tincture'). Slot
// runtime fields: tinctureActive, manaBurn (stacks), cooldownUntil,
// lingerUntil. Auto strategy: activate off cooldown while fighting,
// deactivate at the stack threshold (slot.tinctureThreshold, default 12)
// or when Mana runs out, then cooldown.
function activeTinctureStats(s, skill, stats = {}) {
  const out = {};
  const melee = skill?.tags?.includes('近战');
  for (const slot of s.flasks || []) {
    if (!isTincture(slot.flask)) continue;
    const active = slot.tinctureActive || (slot.lingerUntil || 0) > s.elapsed;
    if (!active) continue;
    // Original: tincture mods apply to melee weapons; Seasoned Hunter
    // extends them to ranged weapons.
    const ranged = s.equipment.weapon?.weaponType === 'bow' ||
      s.equipment.weapon?.weaponType === 'wand';
    if (!melee && !(ranged && slot.tinctureRanged)) {
      for (const [k, v] of Object.entries(uniqueTinctureStats(slot, stats, false)))
        out[k] = (out[k] || 0) + v;
      continue;
    }
    for (const [k, v] of Object.entries(tinctureWeaponStats(slot.flask, stats)))
      out[k] = (out[k] || 0) + v;
    for (const [k, v] of Object.entries(uniqueTinctureStats(slot, stats, melee)))
      out[k] = (out[k] || 0) + v;
  }
  return out;
}
function tickTinctures(s, stats, dt) {
  let changed = false;
  // Bloodsoaked Blade: tinctures apply Bloodsoaked Wound instead of
  // Mana Burn; every Mana Burn effect (rate, avoid chance, threshold,
  // linger) applies to the wound stacks the same way, except each
  // stack drains 1% of maximum Life per second instead of Mana and
  // deactivation keys off Life instead of Mana.
  const bloodsoaked = Boolean(stats.bloodsoakedBlade);
  const limit = 1 + Math.max(0, Math.trunc(stats.tinctureLimit || 0));
  let activeCount = (s.flasks || []).filter(x => isTincture(x.flask) && x.tinctureActive).length;
  for (const slot of s.flasks || []) {
    if (!isTincture(slot.flask)) continue;
    slot.manaBurn ??= 0;
    if (slot.tinctureActive) {
      const before = slot.manaBurn;
      slot.manaBurn += tinctureBurnRate(slot.flask, stats) * dt;
      // Chance to avoid applying Mana Burn (Bloodsoaked Wound under
      // Bloodsoaked Blade): rolled per whole stack gained.
      const avoid = Math.min(1, stats.tinctureAvoidBurn || 0);
      if (avoid > 0)
        for (let stack = Math.floor(before) + 1; stack <= Math.floor(slot.manaBurn); stack++)
          if (random(s) < avoid) slot.manaBurn = Math.max(0, slot.manaBurn - 1);
      // Each stack drains 1% of maximum Mana (Life under Bloodsoaked
      // Blade) per second.
      if (bloodsoaked)
        s.playerHp = Math.max(0, s.playerHp - stats.maxHp * .01 * slot.manaBurn * dt);
      else
        s.mana = Math.max(0, (s.mana || 0) - stats.maxMana * .01 * slot.manaBurn * dt);
      const threshold = slot.tinctureThreshold ?? 12;
      if ((bloodsoaked ? s.playerHp <= 0 : s.mana <= 0) || slot.manaBurn >= threshold) {
        slot.tinctureActive = false;
        activeCount--;
        slot.cooldownUntil = s.elapsed + tinctureCooldown(slot.flask, stats);
        if (stats.tinctureLingerPerBurn)
          slot.lingerUntil = s.elapsed + Math.min(stats.tinctureLingerMax || 6,
            stats.tinctureLingerPerBurn * slot.manaBurn);
        slot.manaBurn = 0;
        changed = true;
      }
    } else if (s.enemy && s.enemy.hp > 0 && activeCount < limit &&
        (slot.cooldownUntil || 0) <= s.elapsed &&
        (bloodsoaked ? s.playerHp > 0 : (s.mana || 0) > 0)) {
      slot.tinctureActive = true;
      // Recover % of maximum Mana when you activate a Tincture.
      if (stats.tinctureManaOnUse)
        s.mana = Math.min(stats.manaCap,
          (s.mana || 0) + stats.maxMana * stats.tinctureManaOnUse);
      slot.tinctureRanged = Boolean(stats.tinctureRanged);
      slot.manaBurn = 0;
      slot.lingerUntil = 0;
      activeCount++;
      changed = true;
    }
  }
  return changed;
}

// amount carries the event magnitude: hit damage taken for Cast when
// Damage Taken, mana spent for Manaforged Arrows (spenderId excludes the
// bow skill that paid, which never triggers itself).
function fireTrigger(s, event, recordDamage, amount = 0, spenderId = null) {
  if (!s.enemy) return;
  s.triggerReadyAt ??= {};
  s.triggerAccum ??= {};
  const contexts = activeGemContexts(s);
  for (const group of equippedGemGroups(s)) {
    const info = triggerInfoForGroup(group);
    if (!info || info.rule.event !== event) continue;
    const firstContext=contexts.find(context=>
      info.spells.some(({member})=>member.instance.id===context.instance.id));
    if(!firstContext)continue;
    const firstStats=statsForGemContext(s,firstContext);
    const level = gemMemberEffectLevel(info.member,firstStats.stats);
    const spells=info.spells.filter(({member})=>{
      if(!info.rule.maxSpellLevelRequirement)return true;
      const requirement=gemLevelRow(member.definition.id,member.instance.level)?.levelRequirement;
      return !Number.isFinite(requirement)||requirement<=info.rule.maxSpellLevelRequirement(level);
    });
    if(!spells.length)continue;
    const quality = info.member.instance.quality + (info.member.qualityBonus || 0);
    if (event === 'damageTaken') {
      // Cumulative hit damage taken; reaching the threshold fires every
      // linked spell and resets the counter (excess does not carry).
      const key = info.member.instance.id;
      s.triggerAccum[key] = (s.triggerAccum[key] ?? 0) + amount;
      if (s.triggerAccum[key] < info.rule.threshold(level, quality)) continue;
      s.triggerAccum[key] = 0;
    }
    for (const {member} of spells) {
      if (!member.instance || member.instance.id === spenderId) continue;
      const context = contexts.find(entry => entry.instance.id === member.instance.id);
      if (!context) continue;
      const period = info.rule.period ? info.rule.period(level, quality)
        : typeof info.rule.cooldown === 'function' ? info.rule.cooldown(level, quality) : info.rule.cooldown;
      if ((s.triggerReadyAt[member.instance.id] ?? 0) > s.elapsed) continue;
      const {stats, support} = context===firstContext?firstStats:statsForGemContext(s, context);
      if (!stats.gemLayout.mainActive) continue;
      if (event === 'manaforged') {
        // Per-skill counter: fires once mana spent on other bow skills
        // reaches 300% of this skill's mana cost, then resets.
        const key = member.instance.id;
        s.triggerAccum[key] = (s.triggerAccum[key] ?? 0) + amount;
        if (s.triggerAccum[key] < stats.manaCost * info.rule.manaThresholdFactor) continue;
        s.triggerAccum[key] = 0;
      }
      if (event === 'stun' && random(s) >= info.rule.chance(level, quality)) continue;
      // stats.manaCost already includes the trigger support's own mana
      // multiplier from GEM_LEVEL_DATA (CoC 120%, Cast on Death 0%,
      // Cast on Ward Break 200%, CWDT 250%, Cast when Stunned 0%,
      // Manaforged Arrows 200%); do not multiply again. Pay through the
      // normal pool so Blood Magic / Eldritch Battery apply.
      const pool = paymentPool(s, stats, false);
      if (!pool || !paySkillCost(s, stats, pool)) continue;
      s.triggerReadyAt[member.instance.id] = s.elapsed + period / (1 + (stats.globalCooldownRecovery ?? 0));
      // Manaforged Arrows constant: +1% final damage per point of the
      // triggered skill's mana cost (PoB PerStat ManaCost).
      const manaMore = event === 'manaforged' ? 1 + stats.manaCost / 100 : 1;
      const scaled = {...support, hitMore:(support.hitMore || 1)
        * (1 + info.rule.damagePct(level) / 100) * manaMore,
        deploymentDamageScale:(support.deploymentDamageScale || 1)
          * (1 + info.rule.damagePct(level) / 100) * manaMore};
      withGemContext(s, context, () => attackEnemy(s, stats, scaled, null, recordDamage, 'triggered'));
      if (!s.enemy || s.enemy.hp <= 0) return;
    }
  }
}

// Unique granted/triggered skill helpers (B5): socketed-skill triggers
// fire the item's own socketed spells/bow skills/warcries/curses with
// no mana cost (item triggers never pay), summons ride the granted
// minion channel, and one-off granted effects land on their real
// state channels.
function uniqueSkillHelpers(s,stats,recordDamage){
  return {
    recordDamage,
    triggerSocketed(descriptor,triggerStats,record,scale=1){
      const contexts=activeGemContexts(s);
      let fired=false;
      for(const group of equippedGemGroups(s)){
        if(group.itemId!==descriptor.item.id)continue;
        for(const member of group.members){
          if(!member.instance||!member.definition?.skillId)continue;
          const skill=skillForId(member.definition.skillId);
          if(!skill)continue;
          const kind=descriptor.socketKind||'';
          const tags=skill.tags||[];
          // Mjölner scopes to Lightning Spells, not every spell.
          const matches=(kind.includes('spell')?tags.includes('法术')
            :kind.includes('bow')?skill.weapons?.includes('bow')
            :kind.includes('warcry')?tags.includes('战吼')
            :kind.includes('curse')?tags.includes('诅咒')
            :kind.includes('minion')?tags.includes('召唤')
            :kind.includes('attack')?tags.includes('攻击')
            :true)
            &&(!kind.includes('lightning')||tags.includes('闪电'))
            &&(!kind.includes('fire')||tags.includes('火焰'))
            &&(!kind.includes('cold')||tags.includes('冰霜'));
          if(!matches)continue;
          // Assailum: socketed triggered Bow Skills gain a 0.05s
          // cooldown (per skill, scaled by cooldown recovery).
          const bowCooldown=itemSocketedLines(descriptor.item)
            ?.triggeredBowCooldown;
          if(bowCooldown&&skill.weapons?.includes('bow')){
            if((s.triggerReadyAt[member.instance.id]??0)>s.elapsed)continue;
            s.triggerReadyAt[member.instance.id]=s.elapsed+bowCooldown
              /(1+(triggerStats.globalCooldownRecovery||0));
          }
          const context=contexts.find(entry=>
            entry.instance.id===member.instance.id);
          if(!context)continue;
          const {stats:castStats,support}=statsForGemContext(s,context);
          if(!castStats.gemLayout.mainActive)continue;
          // Item triggers pay no cost (Mjölner: socketed Lightning
          // Spells have no Cost if Triggered) -- pool is null.
          const scaledSupport=scale!==1
            ?{...support,hitMore:(support.hitMore||1)*scale,
              deploymentDamageScale:(support.deploymentDamageScale||1)*scale}:support;
          withGemContext(s,context,()=>
            attackEnemy(s,castStats,scaledSupport,null,record,'triggered'));
          fired=true;
          if(!s.enemy||s.enemy.hp<=0)return fired;
        }
      }
      return fired;
    },
    summonAlly(spec){
      spawnUniqueSummon(s,stats,{...spec,
        undamagable:spec.kind==='harbinger'||spec.kind==='doedreEffigy'});
    },
    gainCharge(type){
      if(s.charges?.enabled)grantSkillCharge(s.charges,type,()=>random(s));
    },
    enduringCry(){
      if(s.charges?.enabled)grantSkillCharge(s.charges,'endurance',
        ()=>random(s));
    },
    penanceMark(){
      spawnUniqueSummon(s,stats,{kind:'phantasm',cap:10,duration:10,
        level:20,name:'Penance Mark'});
    },
    affliction(){
      const unit=s.allies.units.find(u=>u.hp>0);
      if(unit){
        unit.hp=Math.max(1,unit.hp-unit.maxHp*.08);
        s.playerHp=Math.min(stats.maxHp,s.playerHp+unit.maxHp*.08*.2);
      }
    },
    grantedCurse(){
      if(s.enemy?.hp>0){
        s.enemy.curses??={};
        s.enemy.curses.frostbite={until:s.elapsed+10,level:20};
      }
    },
    queensDemand(){
      // Alternates Flames/Storm of Judgement on each demand.
      s.uniqueSkillState??={};
      const flip=s.uniqueSkillState.queensFlip=!s.uniqueSkillState.queensFlip;
      castUniqueSkill(s,stats,flip?'Flames of Judgement'
        :'Storm of Judgement',20,uniqueSkillHelpers(s,stats,recordDamage));
    },
    deathWish(){
      const unit=s.allies.units.find(u=>u.hp>0);
      if(unit)unit.hp=Math.max(1,unit.hp-unit.maxHp*.19);
    },
    feastOfFlesh(){
      // Consumes corpses to recover life/ES/mana (item line values
      // fold through the corpse channel; flat 5s cadence here).
      // No socketed Desecrate, no corpses to feast on.
      if(!consumeCorpses(s,1,stats.additionalCorpses||0))return;
      s.recent.consumeCorpse=s.elapsed;
      s.playerHp=Math.min(stats.maxHp,s.playerHp+stats.fullLife*.05);
      s.mana=Math.min(stats.manaCap,(s.mana||0)+stats.maxMana*.05);
    },
    offeringCycle(){
      if(!hasDesecrateGem(s))return;
      const kinds=['flesh','bone','spirit'];
      s.uniqueSkillState??={};
      const index=(s.uniqueSkillState.offeringIndex=
        ((s.uniqueSkillState.offeringIndex||0)+1)%3);
      s.allies.offering={kind:kinds[index],expiresAt:s.elapsed+5,
        effect:1};
    },
    gainShrine(){
      s.shrineUntil=s.elapsed+10;
    },
  };
}

// Abyss unique triggers on skill use. Spirit Burst (Lightpoacher):
// using a skill while you have a Spirit Charge consumes one charge and
// fires a nova of physical projectiles (one hits the single target).
// Shade Form (Shroud of the Lightless): 20% chance when using a skill
// socketed in the Shroud; 3s physical immunity, 40s cooldown that does
// not recover during the buff. Triggered skills never retrigger these.
function abyssSkillUseTriggers(s,stats,context,recordDamage){
  if(stats.spiritBurstTrigger){
    clampSpiritCharges(s,stats.spiritChargeCap||0);
    if(spiritChargeState(s).count>0){
      loseSpiritCharges(s,1);
      const e=s.enemy;
      if(e&&e.hp>0){
        const roll=SPIRIT_BURST.min+random(s)*(SPIRIT_BURST.max-SPIRIT_BURST.min);
        const added=stats.attackDamage||0;
        const increased=1+(stats.damagePct||0)+(stats.spellDamagePct||0)
          +(stats.physicalPct||0)+(stats.projectilePct||0);
        const crit=random(s)<SPIRIT_BURST.critChance+(stats.spellCritFlat||0)
          +SPIRIT_BURST.critChance*.4*(s.charges?.stacks.power.length||0);
        const raw=(roll+added*SPIRIT_BURST.addedEffectiveness)*increased
          *(1+(stats.moreDamagePct||0))*(crit?(stats.critMulti||1.5):1);
        const amount=Math.min(e.hp,outgoing(s,e,raw,{physical:1},undefined,stats));
        if(amount>0){e.hp=Math.max(0,e.hp-amount);recordDamage(e,'direct',amount);}
      }
    }
  }
  if(stats.shadeFormTrigger&&context?.item===s.equipment.body
    &&s.elapsed>=(s.shadeFormReadyAt||0)&&random(s)<SHADE_FORM.chance){
    s.shadeFormUntil=s.elapsed+SHADE_FORM.duration;
    s.shadeFormReadyAt=s.shadeFormUntil+SHADE_FORM.cooldown;
  }
}

// 3.2 six on skill use. Disintegrator: 25% chance to gain a
// Siphoning Charge when you use a Skill. Voidfletcher: firing arrows
// with a non-triggered skill consumes a Void Charge to trigger level
// 20 Void Shot. Only the main action loop reaches here, so triggered
// skills never retrigger these. Every use also stamps the
// "used a Skill Recently" gate for the Disintegrator self-damage.
function elderShaperSkillUse(s,stats,skill,recordDamage){
  noteSkillUsed(s);
  if(stats.siphoningGainChance&&random(s)<stats.siphoningGainChance)
    gainSiphoningCharge(s,stats.siphoningChargeCap||0);
  if(stats.voidShotTrigger&&skill.tags.includes('攻击')
    &&skill.tags.includes('投射物')&&s.equipment.weapon?.weaponType==='bow'
    &&consumeVoidCharge(s)){
    const e=s.enemy;
    if(e&&e.hp>0){
      const hit=voidShotHit(stats,()=>random(s));
      const amount=Math.min(e.hp,outgoing(s,e,hit.amount,hit.parts,undefined,stats));
      if(amount>0){e.hp=Math.max(0,e.hp-amount);recordDamage(e,'direct',amount);}
    }
  }
}

// Mana spent on a bow attack feeds Manaforged Arrows counters. Only mana
// actually paid from the mana pool counts (life/ES payment does not).
// The trigger resolves after the spending skill finishes, so a triggered
// kill cannot leave the spender settling against a dead enemy.
function noteBowManaSpent(s, skill, stats, pool) {
  if (pool !== 'mana' || !(stats.manaCost > 0)) return;
  if (!skill.tags.includes('攻击') || !skill.weapons?.includes('bow')) return;
  (s.manaforgedPending ??= []).push(
    {amount:stats.manaCost, spenderId:s.activeGemInstanceId});
}
function flushManaforged(s, recordDamage) {
  const pending = s.manaforgedPending;
  if (!pending?.length) return;
  s.manaforgedPending = [];
  for (const {amount, spenderId} of pending) {
    fireTrigger(s, 'manaforged', recordDamage, amount, spenderId);
    if (!s.enemy || s.enemy.hp <= 0) return;
  }
}

// Intuitive Link: when the linked ally hits, spells linked with it trigger.
function fireIntuitiveLink(s, recordDamage) {
  if (!s.enemy || s.enemy.hp <= 0) return;
  const contexts = activeGemContexts(s);
  for (const group of equippedGemGroups(s)) {
    if (!group.active.some(m => m.definition?.id === 'pob-intuitive-link' && m.instance)) continue;
    for (const member of group.active) {
      if (!member.instance || member.definition?.id === 'pob-intuitive-link') continue;
      if (!member.definition?.tags?.includes('法术')) continue;
      const context = contexts.find(entry => entry.instance.id === member.instance.id);
      if (!context) continue;
      const {stats, support} = statsForGemContext(s, context);
      if (!stats.gemLayout.mainActive) continue;
      const pool = paymentPool(s, stats, false);
      if (!pool || !paySkillCost(s, stats, pool)) continue;
      withGemContext(s, context, () => attackEnemy(s, stats, support, null, recordDamage, 'triggered'));
      if (!s.enemy || s.enemy.hp <= 0) return;
    }
  }
}

function executeActiveUse(s, stats, support, action, options, repeats, exert, pool, recordDamage) {
  const instanceId = s.activeGemInstanceId;
  // Vaal Double Strike summons a phantom double (max 8, 6s) that
  // attacks with the player's weapon for the skill's hit damage.
  if (stats.skillId === 'pob-vaal-double-strike') {
    s.doublePhantoms = (s.doublePhantoms ?? [])
      .filter(phantom => phantom.until > s.elapsed);
    if (s.doublePhantoms.length < 8)
      s.doublePhantoms.push({until: s.elapsed + 6 * (support.duration ?? 1),
        nextAt: s.elapsed + Math.max(.1, stats.interval || .5)});
  }
  storeActiveState(s,instanceId,action,options);
  // Corpse skills consume at the original cadence (Detonate Dead 1,
  // Volatile Dead 3, Cremation 1 per geyser/explosion segment, Vaal
  // Detonate Dead up to 22): distinct corpse segments count once per
  // repeat. Without a socketed Desecrate there are no corpses, so
  // corpse-origin segments settle nothing.
  if (!hasDesecrateGem(s) && action.segments.some(
      segment => segment.origin === 'corpse')) {
    action = {...action, segments: action.segments.filter(
      segment => segment.origin !== 'corpse')};
    // Persist the same source-input gate the delayed timeline used. Rebuilding
    // from the original options would add removed corpse segments on load.
    options.excludeCorpseSegments = true;
    syncCorpsePool(s, stats.additionalCorpses || 0);
  }
  const corpseSegments = new Set(action.segments
    .filter(segment => segment.origin === 'corpse')
    .map(segment => segment.corpseIndex ?? segment.index)).size;
  if (corpseSegments > 0) {
    consumeCorpses(s,
      corpseSegments * Math.max(1, repeats.length),
      stats.additionalCorpses || 0);
    s.recent.consumeCorpse = s.elapsed;
  }
  const {cast, entries} = scheduleActiveUse(s, action, options, repeats, exert, pool);
  settleActiveEntries(s, stats, support, cast, entries, recordDamage);
  applyActiveEvents(s, stats, action, options, repeats, exert, pool);
  // Event handlers can add blood-charge/trauma fields after resolution.
  storeActiveState(s,instanceId,{...action,state:s.pobActiveSkillState[instanceId]},options);
  noteActiveStateLinks(s, action);
}

function advanceActiveActions(s, contexts, recordDamage) {
  if (!s.enemy.activeQueue?.length && !s.enemy.activeTimers?.length) return;
  const byInstance = new Map(contexts.map(context => [context.instance.id, context]));
  const cache = new Map();
  for (const {cast, entry} of takeReadySegments(s)) {
    const context = byInstance.get(cast.instanceId);
    if (!context) continue;
    if (!cache.has(context)) cache.set(context, statsForGemContext(s, context));
    const {stats, support} = cache.get(context);
    if (stats.gemLayout.mainActive) withGemContext(s, context, () => settleActiveEntries(s, stats, support, cast, [entry], recordDamage));
    if (s.enemy.hp <= 0) return;
  }
  advanceActiveTimers(s, byInstance, recordDamage);
}
// Absolute combat-clock deadlines keep pause, offline and live ticks identical.
export const TACTICS={
  flare:{name:'燃烬',duration:4,delay:18,description:'直击伤害提高 60%'},
  ward:{name:'护幕',duration:3,delay:12,description:'减伤 80%；重击前 1 秒内施放，额外造成 3 秒破绽' }
};
export function tacticState(s){
  const left=key=>Math.max(0,(s[key]??0)-s.elapsed);
  const read=id=>({remaining:left(id+'Until'),cooldown:left(id+'ReadyAt')});
  const e=s.enemy;
  let impactIn=0;
  if(e){
    const stun=Math.ceil((e.stun||0)*4)/4,delay=Math.max(0,e.interval-s.enemyTimer);
    const slowed=Math.max(0,Math.ceil((e.chillTime||0)*4)/4-stun);
    impactIn=stun+Math.ceil(4*(delay+Math.min(slowed,delay/Math.max(.01,1-e.chill))*e.chill)-1e-8)/4;
    if(e.frozen>0&&Number.isFinite(delay)){
      // Freeze can now be a partial action-speed reduction, independent
      // of Stun. Integrate its remaining window so the warning agrees
      // with the combat clock after reduced Freeze effect is applied.
      const freeze=Math.ceil(e.frozen*4)/4,chill=Math.ceil((e.chillTime||0)*4)/4;
      const boundaries=[...new Set([0,stun,freeze,chill])].sort((a,b)=>a-b);
      let remaining=delay,time=0;
      for(let index=1;index<boundaries.length&&remaining>0;index++){
        const from=boundaries[index-1],duration=boundaries[index]-from;
        const speed=from<stun&&!monsterModEffects(e).stunImmune?0:
          Math.max(monsterModEffects(e).slowImmune?1:0,
            (from<freeze?monsterFreezeActionFactor(e):1)*(from<chill?1-e.chill:1));
        const used=speed>0?Math.min(duration,remaining/speed):duration;
        remaining=Math.max(0,remaining-used*speed);time+=used;
      }
      impactIn=Math.ceil(4*(time+remaining)-1e-8)/4;
    }
  }
  const heavy=!!e?.isBoss&&(e.swings||0)%3===2;
  return {flare:read('flare'),ward:read('ward'),danger:!!(s.running&&e?.isBoss&&impactIn<=1),impactIn,heavy,
    exposed:Math.max(0,(e?.exposedUntil||0)-s.elapsed)};
}
// All ongoing effects use the same fixed quarter-second clock online and offline.
export function runDummy(source,{seconds,boss,full}){
  if(![10,30,60].includes(seconds)||typeof boss!=='boolean'||typeof full!=='boolean')throw Error('木桩设置无效。');
  if(!source.equipment.weapon)throw Error('请先装备主手再测试。');
  const s=structuredClone(source);
  delete s.rechargeStartedAt;
  s.deployments=newDeployments();
  s.pobActiveSkillState={};
  s.stanceReadyAt = 0;
  s.delayedLifeLoss = [];
  if(s.strategy)s.strategy.ready={};
  Object.assign(s,{running:true,elapsed:0,timeRemainder:0,recovery:0,attackTimer:0,enemyTimer:0,actionCount:0,stunTimer:0,
    ghostShrouds:full?3:0,ghostCooldown:0,lastAttackHitAt:-10,recent:{},flareUntil:0,wardUntil:0,wardBrokenUntil:0,clearProgress:0,flaskHealing:0,flaskCooldown:0,flaskCharges:30,fieldMedicineReadyAt:0,fortifyTimer:0,lastDamageAt:-10,
    manaFlask:newManaFlask(s.level),playerAilments:newPlayerAilments(),rage:newRage(),recoup:newRecoup(),leech:createLeechState(),charges:createCharges(s.charges),
    allies:{...newAllies(),mode:s.allies.mode,sourceSkillId:s.allies.sourceSkillId,
      selectedSpectreId:s.allies.selectedSpectreId}});
  clearWarcryEffects(s);
  reconcileMechanics(s);
  if(full){fillCharges(s.charges);fillRage(s,getStats(s));}
  const meter={seconds,boss,full,starved:0,crit:0,parts:{physical:0,fire:0,cold:0,lightning:0,chaos:0}};
  // Unkillable target: no on-kill procs or rewards. Damage counters avoid large-HP subtraction rounding.
  const e=s.enemy={...monsterStats(currentArea(s),boss,s.activeMap?0:s.riftTier),isBoss:boss,actions:0,ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0,intimidateUntil:0,blindUntil:0,blindEvasionReduction:0,startedAt:0,directDamage:0,dotDamage:0,cullDamage:0,hp:1e30,maxHp:1e30,interval:Infinity,[dummyMeter]:meter};
  setDeploymentTarget(s.deployments,e.startedAt);
  const stats=getStats(s);s.playerHp=stats.maxHp;s.barrier=stats.barrierMax;s.mana=stats.manaCap;
  advanceGame(s,seconds);
  const total=e.directDamage+e.dotDamage;
  return {...meter,total,dps:total/seconds,direct:e.directDamage,dot:e.dotDamage};
}

function chillAttacker(enemy, stats, duration) {
  const effect = monsterAilmentMagnitude(enemy,'chill',.1,stats.nonDamagingAilmentEffect+stats.chillEffectPct,.3);
  enemy.chill = Math.max(enemy.chillTime > 0 ? enemy.chill : 0, effect);
  enemy.chillTime = Math.max(enemy.chillTime || 0, duration);
}


// Taunt sources share one slot on the enemy (combat/threat.mjs):
// Decoy Totem refreshes while alive, gem warcries taunt at cast time,
// Meat Shield minions taunt on hit in allies.mjs.
function refreshTaunts(s, stats) {
  const e = s.enemy;
  if (!e) return;
  for (const deployment of s.deployments.instances) {
    if (deployment.kind !== 'totem' || deployment.status !== 'active') continue;
    if (s.gemInstances?.[deployment.sourceId]?.definitionId !== 'pob-decoy-totem') continue;
    applyTaunt(e, {kind:'totem', id:deployment.id}, s.elapsed);
  }
}

function selectEnemyTarget(s, stats) {
  const e = s.enemy;
  const defensive = stats.minionSupport?.meatShield?.defensive;
  // Nearest first for tie-breaking: melee minions, totems, other
  // minions, then the player.
  const candidates = [];
  for (const unit of s.allies.units) {
    if (!(unit.hp > 0) || unit.conditions?.invulnerable || unit.attackMode !== 'melee') continue;
    candidates.push({kind:'minion', id:unit.id, unit,
      baseWeight:BASE_WEIGHTS.minionMelee * (defensive ? DEFENSIVE_WEIGHT_MULTIPLIER : 1)});
  }
  for (const deployment of s.deployments.instances) {
    if (deployment.kind !== 'totem' || deployment.status !== 'active' || !(deployment.hp > 0)) continue;
    candidates.push({kind:'totem', id:deployment.id, deployment, baseWeight:BASE_WEIGHTS.totem});
  }
  for (const unit of s.allies.units) {
    if (!(unit.hp > 0) || unit.conditions?.invulnerable || unit.attackMode === 'melee') continue;
    candidates.push({kind:'minion', id:unit.id, unit,
      baseWeight:BASE_WEIGHTS.minion * (defensive ? DEFENSIVE_WEIGHT_MULTIPLIER : 1)});
  }
  candidates.push({kind:'player', id:null, baseWeight:BASE_WEIGHTS.player});
  // Legacy saves/tests set enemy.tauntUntil without a taunt source:
  // that was the Meat Shield minion taunt, so bind it to the first
  // eligible minion instead of dropping it.
  if (e.tauntUntil > s.elapsed && !e.threat?.taunt) {
    const minion = candidates.find(candidate => candidate.kind === 'minion');
    if (minion) applyTaunt(e, minion, s.elapsed, e.tauntUntil - s.elapsed);
  }
  return chooseEnemyTarget(e, candidates, s.elapsed);
}

// Totems take the hit on their own life pool. Mitigation follows the
// ally-totem model in woundAlly: the enemy swing is part physical,
// part elemental; totem resistance/physical reduction stats apply.
// Decoy Totems cannot evade, and no totem uses the player's evasion
// or block. Returns damage dealt; a dead totem is removed and its
// taunt ends with it.
function woundTotem(s, stats, deployment, raw) {
  const physicalReduction = Math.min(.9, stats.totemPhysicalReduction || 0);
  const resistance = Math.min(.75, stats.totemResistance || 0);
  const chaosResistance = Math.min(.75, stats.totemChaosResistance || 0);
  const lb = linkBuffs(s, stats);
  // Same attack/spell split as player/minion incoming: physical is
  // the attack portion, elemental/chaos from monster modifiers is
  // the spell portion (totem resistances mitigate it; the placed
  // banner's suppression aura covers totems as allies, expected
  // factor like other ally avoidance).
  const typedHit = enemyHitTypedParts(s, stats, raw);
  const suppressionChance = Math.min(1, stats.placedBanner?.suppressionPct || 0);
  const suppressionFactor = 1 - suppressionChance * .5;
  const spellDealt = Math.max(0,
    ((typedHit.fire || 0) + (typedHit.cold || 0) + (typedHit.lightning || 0))
      * (1 - resistance) * suppressionFactor
    + (typedHit.chaos || 0) * (1 - chaosResistance) * suppressionFactor
    - suppressionChance
      * Math.max(0, -(stats.placedBanner?.suppressedDamageTakenFlat || 0)));
  let dealt = ((typedHit.physical || 0) * (1 - physicalReduction) + spellDealt) *
    (1 - Math.min(.9, lb.allyDamageTakenLessPct / 100));
  if (lb.esAbsorbHitPct > 0 && (s.barrier || 0) > 0) {
    const absorb = Math.min(s.barrier, dealt * lb.esAbsorbHitPct / 100);
    s.barrier -= absorb; dealt -= absorb;
  }
  deployment.hp -= dealt;
  if (deployment.hp <= 0) {
    deployment.hp = 1e-9; // keep the record valid for removeDeployment
    removeDeployment(s.deployments, deployment.id);
    uniqueSystemsOnTotemDeath(s, stats, uniqueStatesCtx(s, stats));
    if (s.enemy) clearTaunt(s.enemy, {kind:'totem', id:deployment.id});
    s.activeEffects = (s.activeEffects ?? []).filter(effect =>
      !(effect.instanceId === deployment.sourceId &&
        ACTIVE_EFFECT_DEFINITIONS[effect.definitionId]?.kind === 'totem'));
  } else {
    const perTotem = deployment.maxHp / deployment.count;
    deployment.count = Math.max(1, Math.ceil(deployment.hp / perTotem - 1e-9));
    deployment.maxHp = perTotem * deployment.count;
  }
  return dealt;
}

export function advanceGame(s,seconds,options){
  if(options?.statsCache===false&&!advancingStates.has(s)){
    uncachedStates.add(s);statsCache.delete(s);
    try{return advanceGameLoop(s,seconds);}
    finally{uncachedStates.delete(s);statsCache.delete(s);}
  }
  if(advancingStates.has(s))return advanceGameLoop(s,seconds);
  advancingStates.add(s);
  try{return advanceGameLoop(s,seconds);}
  finally{advancingStates.delete(s);staticFingerprintCache.delete(s);}
}
function advanceGameLoop(s,seconds){
  if(!Number.isFinite(seconds)||seconds<=0||!s.running)return;
  reconcileMechanics(s);
  let stats=getStats(s),support=supportBonuses(s,stats);
  if(!s.equipment.weapon&&!stats.hollowPalmUnencumbered)return;
  s.timeRemainder=(s.timeRemainder||0)+Math.min(seconds,28800);
  while(s.running&&s.timeRemainder>=.25-1e-9){
    const dt=.25;s.timeRemainder=Math.max(0,s.timeRemainder-dt);s.elapsed+=dt;
    for(const event of advanceDeployments(s.deployments,dt)){
      if(event.type==='expired'&&event.kind==='brand'
          &&stats.brandExpireManaRecoverPct&&s.enemy?.hp>0)
        s.mana=Math.min(stats.manaCap,(s.mana||0)
          +stats.maxMana*stats.brandExpireManaRecoverPct*(event.count||1));
    }
    if(s.manaRecoverOverTime&&s.manaRecoverOverTime.until>s.elapsed)
      s.mana=Math.min(stats.manaCap,(s.mana||0)+s.manaRecoverOverTime.rate*dt);
    for(const deployment of s.deployments.instances){
      if(deployment.kind==='totem'&&deployment.igniteUntil>s.elapsed
          &&deployment.igniteRate>0&&deployment.hp>0)
        deployment.hp-=deployment.igniteRate*dt*.6;
    }
    if(stats.totemRegenPct)for(const deployment of s.deployments.instances){
      if(deployment.kind==='totem'&&deployment.status==='active'&&deployment.hp>0)
        deployment.hp=Math.min(deployment.maxHp,
          deployment.hp+deployment.maxHp*stats.totemRegenPct*dt);
    }
    const recordDamage=(enemy,kind,amount,sourceUnitId,threatTarget,dotCategory)=>recordEnemyDamage(enemy,kind,amount,sourceUnitId,s.elapsed,threatTarget,s,dotCategory);
    expireActiveEffects(s);
    tickFrostShield(s,stats,dt);
    processGuardExplosions(s,stats,recordDamage);
    if(s.doublePhantoms?.length){s.doublePhantoms=s.doublePhantoms.filter(phantom=>phantom.until>s.elapsed);
      for(const phantom of s.doublePhantoms){while(phantom.nextAt<=s.elapsed&&s.enemy?.hp>0){
        phantom.nextAt+=Math.max(.1,stats.interval||.5);
        // Phantom attacks with the player's weapon hit: raw panel
        // hit composition through outgoing() mitigation/taken, no
        // arbitrary multiplier (2026-12-31 decision).
        const dealt=Math.min(s.enemy.hp,outgoing(s,s.enemy,
          stats.panelHitRaw||stats.averageHit||0,
          stats.panelHitParts||stats.damageParts,null,stats));
        if(dealt>0){s.enemy.hp-=dealt;recordDamage(s.enemy,'direct',dealt);}}}}
    const playerFrozen=s.playerAilments.freeze>0,playerChilled=s.playerAilments.chill>0||stats.selfChilled>0,playerShocked=s.playerAilments.shock>0;
    if(s.rage?.regenRate>0&&!(s.enemy?.hp>0
        &&s.enemy.curseGems?.['pob-warlords-mark']?.until>s.elapsed))
      clearRageRegen(s);
    tickRage(s,stats);
    tickBerserkRage(s,dt);
    tickAscSystems(s,stats,dt,random);
    if(s.enemy){const slow=(s.enemy.maimUntil>s.elapsed?.7:1)*(s.enemy.hinderedUntil>s.elapsed?1-(s.enemy.hinderSlowPct??.3):1)
      *(s.enemy.ashUntil>s.elapsed?.8:1)*Math.max(0,1-(stats.enemySlowPct||0));
      const vineSlow=s.enemy.vineUntil>s.elapsed?Math.max(.1,1-.08*(s.enemy.vineStacks||0)):1;
      if(s.enemy.fleeUntil>s.elapsed)s.enemy.distance=Math.min(40,(s.enemy.distance??30)+dt*10*vineSlow);
      else s.enemy.distance=Math.max(5,(s.enemy.distance??30)-dt*10*slow*vineSlow);
      if(s.enemy.chillTime>0)s.enemy.chillSeconds=(s.enemy.chillSeconds||0)+dt;}
    // Focus (Hyperboreus): instant buff, 4s duration, 8s cooldown that
    // does not recover during the buff; auto-cast when ready (idle).
    if(stats.hasFocusSkill&&s.enemy?.hp>0&&s.recovery<=0&&
        s.elapsed>=(s.focusReadyAt??0)){
      s.focusedUntil=s.elapsed+4;
      s.focusReadyAt=s.focusedUntil+8/(1+(stats.focusCooldownRecoveryPct||0));
      if(stats.focusChillNearby){
        s.enemy.chill=Math.max(s.enemy.chill||0,monsterAilmentMagnitude(s.enemy,'chill',.3,0,.3));
        s.enemy.chillTime=Math.max(s.enemy.chillTime||0,2);
        s.recent.chillEnemy=s.elapsed;
      }
    }
    // Inextricable Fate: nearby stationary enemies gain a Grasping
    // Vine every 0.5s (all monsters nearby; stationary = in melee
    // range or frozen/stunned; cap 10, each 8% slow via vineSlow).
    if(stats.vineNearbyStationary&&s.enemy?.hp>0){
      s.vineAcc=(s.vineAcc||0)+dt;
      while(s.vineAcc>=.5){s.vineAcc-=.5;
        const e=s.enemy;
        if(((e.distance??30)<=5||e.frozen>0||e.stun>0)){
          e.vineStacks=Math.min(10,(e.vineStacks||0)+1);
          e.vineUntil=s.elapsed+2;
        }else if(!(e.vineUntil>s.elapsed))e.vineStacks=0;
      }
    }
    // Algor Mortis: chance to Sap enemies in chilling areas, rolled
    // once per second while the enemy is chilled (chilling-area
    // abstraction); Sap magnitude follows the alt-ailment channel.
    if(stats.sapInChillingAreaChance&&s.enemy?.hp>0&&s.enemy.chillTime>0){
      s.sapAcc=(s.sapAcc||0)+dt;
      while(s.sapAcc>=1){s.sapAcc-=1;
        if(random(s)<stats.sapInChillingAreaChance){
          s.enemy.sappedUntil=s.elapsed+4;
          s.enemy.sappedValue=Math.max(s.enemy.sappedValue||0,
            monsterAilmentMagnitude(s.enemy,'sap',.06,stats.nonDamagingAilmentEffect||0,.2));
        }
      }
    }
    if(needsRefresh(s,stats))stats=getStats(s);
    if(!stats.cannotGainManaFlask)s.mana=Math.min(stats.manaCap,s.mana+stats.manaRegen*dt);
    if(s.recovery>0){s.recovery=Math.max(0,s.recovery-dt);if(s.recovery>0)continue;s.playerHp=stats.maxHp;s.mana=stats.manaCap;if(stats.chaosImmune)s.barrier=stats.barrierMax;}
    tickFlaskCharges(s,stats);
    const meter=lifeLog(s);meter.seconds+=dt;
    s.flaskCooldown=Math.max(0,s.flaskCooldown-dt);
    s.fortifyTimer=Math.max(0,s.fortifyTimer-dt);
    if(s.fortifyTimer===0)s.fortifyStacks=0;
    s.ghostCooldown=Math.max(0,s.ghostCooldown-dt);
    if(stats.ghostDance&&s.ghostCooldown===0&&(s.ghostShrouds||0)<3){s.ghostShrouds=(s.ghostShrouds||0)+1;s.ghostCooldown=2;}
    // 装了生命/混合药剂时由该瓶自己的喝药设置管；没装才走全局自动生命药剂。
    const hasLifeFlask=(s.flasks||[]).some(slot=>slot.flask&&!isTincture(slot.flask)&&['life','hybrid'].includes(flaskBase(slot.flask.baseId)?.kind));
    if(!hasLifeFlask&&s.autoFlask&&s.playerHp<stats.maxHp*(s.flaskThreshold||.4))drinkFlask(s,stats);
    for(const slot of s.flasks||[]){
      if(!slot.flask||isTincture(slot.flask))continue;
      const base=flaskBase(slot.flask.baseId);
      // Unknown baseId (corrupt/legacy slot data): the flask can never
      // drink, but it must not crash the whole game loop reading
      // base.kind/charges/recovery off undefined.
      if(!base)continue;
      if(stats.flaskChargesPerSecond)gainFlaskSlotCharges(s,slot,stats.flaskChargesPerSecond*dt,stats);
      // Recovery effects queue rather than stack: a life/mana slot does
      // not drink while that resource's recovery (slot or legacy global)
      // is already settling. flaskHealing mirrors slot life recovery.
      const lifeRecoveryActive=s.flaskHealing>0||(s.flasks||[]).some(other=>other.lifeRateUntil>s.elapsed);
      const manaRecoveryActive=s.manaFlask?.remaining>0||(s.flasks||[]).some(other=>other.manaRateUntil>s.elapsed);
      const active=slot.activeUntil>s.elapsed
        ||(base.kind==='life'&&lifeRecoveryActive)
        ||(base.kind==='mana'&&manaRecoveryActive)
        ||(base.kind==='hybrid'&&(lifeRecoveryActive||manaRecoveryActive));
      const magebloodSlot=magebloodSlots(s).includes(slot);
      const shouldDrink=!magebloodSlot
        &&!(stats.cantUseLifeFlasks&&['life','hybrid'].includes(base.kind))
        &&!(stats.cantUseManaFlasks&&['mana','hybrid'].includes(base.kind))
        &&flaskShouldDrink(slot,{
        hpPct:stats.maxHp?s.playerHp/stats.maxHp:1,
        manaPct:stats.manaCap?(s.mana||0)/stats.manaCap:1,active},stats);
      if(shouldDrink){
        const use=flaskChargesUse(slot.flask,stats);
        slot.chargesConsumed=use;
        if(!(stats.flaskNoConsumeChance&&random(s)<stats.flaskNoConsumeChance))slot.charges-=use;
        onFlaskUse(s,stats,base.kind);
        s.recent['flask_'+base.id]=s.elapsed;
        const recovery=flaskRecovery(slot.flask,stats);
        const duration=base.kind==='utility'?flaskDuration(slot.flask,stats)
          :Math.max(recovery.lifeDuration,recovery.manaDuration);
        slot.activeUntil=s.elapsed+duration;
        slot.lifeRate=0;slot.manaRate=0;slot.lifeRateUntil=0;slot.manaRateUntil=0;
        if(recovery.instant){
          if(recovery.lifeTotal>0){
            s.playerHp=Math.min(stats.maxHp,s.playerHp+recovery.lifeTotal*stats.lifeRecoveryMod);
            if(stats.lifeRecoveryFlaskToEs||stats.supremeDecadence)s.barrier=Math.min(stats.barrierMax,(s.barrier||0)+recovery.lifeTotal);
          }
          if(recovery.manaTotal>0&&!stats.cannotGainManaFlask)
            s.mana=Math.min(stats.manaCap,(s.mana||0)+recovery.manaTotal);
        }else{
          if(recovery.lifeTotal>0){slot.lifeRate=recovery.lifeRate*(1-(stats.flaskLifeRecoveryLessPct||0));slot.lifeRateUntil=s.elapsed+recovery.lifeDuration;}
          if(recovery.manaTotal>0){slot.manaRate=recovery.manaRate;slot.manaRateUntil=s.elapsed+recovery.manaDuration;}
        }
        if(base.kind==='life'||base.kind==='hybrid'){s.recent.lifeFlask=s.elapsed;lifeLog(s).flasks++;}
        if(base.kind==='mana'||base.kind==='hybrid')s.recent.manaFlask=s.elapsed;
        flaskImplicitOnUse(s,slot,duration,uniqueFlaskCtx(s,stats));
        uniqueFlaskOnUse(s,slot,duration,uniqueFlaskCtx(s,stats));
        stats=getStats(s);support=supportBonuses(s,stats);
      }
    }
    // Single flask-recovery settlement (slot flat recovery wins over
    // the legacy global flasks; see tickFlaskRecovery in survival.mjs).
    tickFlaskRecovery(s,stats,dt,meter);
    if(tickUniqueFlasks(s,stats,dt,{...uniqueFlaskCtx(s,stats),
      hexproof:s.enemy?monsterModEffects(s.enemy).hexproof:false}))stats=getStats(s);
    if(tickTinctures(s,stats,dt))stats=getStats(s);
    const hadLifeLeech=s.leech.life.length>0,lifeBeforeLeechTick=s.playerHp;
    tickRecovery(s,stats,dt);
    // The Agnostic: while not on full life, sacrifice 20% of mana per second
    // to recover that much life.
    if(stats.theAgnostic&&s.playerHp<stats.maxHp&&s.mana>0){
      const sacrifice=Math.min(s.mana,stats.maxMana*.2*dt);
      s.mana-=sacrifice;
      s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+sacrifice*stats.lifeRecoveryMod);
    }
    if(stats.bloodRageDegenPctPerSecond)s.playerHp=Math.max(1,s.playerHp-stats.fullLife*stats.bloodRageDegenPctPerSecond*dt);
    if(stats.selfDamagePerSecond)s.playerHp=Math.max(1,s.playerHp-stats.selfDamagePerSecond*dt);
    if(stats.lifeLossPctPerSecond)s.playerHp=Math.max(1,s.playerHp-stats.fullLife*stats.lifeLossPctPerSecond*dt);
    if(stats.manaLossPctPerSecond)s.mana=Math.max(0,(s.mana||0)-stats.maxMana*stats.manaLossPctPerSecond*dt);
    // Void Charges gain one per second; Disintegrator takes 150
    // physical damage per second per Siphoning Charge while a skill
    // was used recently (can kill, handled by the death check below).
    const siphoningDamage=tickElderShaper(s,stats,dt);
    { const u=uniqueStates(s);
      if(u.pendingShrineUntil>s.elapsed){
        s.ascSys??=newAscSys();
        const shrineStats={...stats,shrine:1};
        s.ascSys.shrineTimer=10;
        tickAscSystems(s,shrineStats,0,random);
        if(s.ascSys.shrine)s.ascSys.shrineUntil=Math.max(s.ascSys.shrineUntil,u.pendingShrineUntil);
        u.pendingShrineUntil=0;
      }
      const stateDamage=tickUniqueStates(s,stats,dt,uniqueStatesCtx(s,stats));
      uniqueSystemsTick(s,stats,dt,uniqueStatesCtx(s,stats,{
        selfDamageFire:amount=>{s.playerHp=Math.max(1,s.playerHp-amount*(1-stats.fireResistance));},
        eatSouls:count=>{const u=uniqueStates(s);u.souls=(u.souls||0)+count;}}));
      if(stateDamage>0)s.playerHp=Math.max(1,s.playerHp-stateDamage);
    }
    tickUniqueSkills(s,stats,dt,uniqueSkillHelpers(s,stats,recordDamage));
    if(siphoningDamage>0)
      s.lastWound={at:s.elapsed,raw:siphoningDamage,mitigated:siphoningDamage,amount:siphoningDamage};
    if(stats.warcryRagePerSecond&&s.rage)s.rage.value=Math.min(50+(stats.maxRageBonus||0),s.rage.value+stats.warcryRagePerSecond*dt);
    if(hadLifeLeech&&s.leech.life.length===0&&lifeBeforeLeechTick<stats.maxHp&&s.playerHp>=stats.maxHp)triggerUniqueOnslaught(s,'leechFilled');
    const hpBeforeAilments=s.playerHp;
    tickDelayedLifeLoss(s);
    if (s.playerHp > 0) tickPlayerAilments(s,stats,dt);
    if (s.playerHp > 0) tickHostileGround(s,stats,dt);
    { // Arakaali upgrade: record the moment damage over time stops.
      const takingDot=(s.playerAilments?.ignite>0||s.playerAilments?.bleeds?.length>0
        ||uniqueStates(s).poisons.length>0
        ||hostileGroundActive(s,'burning')||hostileGroundActive(s,'desecrated'));
      if(s.takingDot&&!takingDot)s.dotStoppedAt=s.elapsed;
      s.takingDot=takingDot;
    }
    agePlayerImpales(s,dt);
    if(!s.playerHp){
      const wound=s.lastWound;
      meter.death={enemy:s.enemy?.name||'未知敌人',area:currentArea(s).name,at:s.elapsed,heavy:false,raw:wound.raw,mitigated:wound.mitigated,hp:hpBeforeAilments,absorbed:wound.absorbed,diverted:wound.diverted};
      defeat(s);stats=getStats(s);support=supportBonuses(s,stats);continue;
    }
    tickRecoup(s,stats,dt);
    if(!s.enemy)spawnEnemy(s,stats);
    const e=s.enemy;
    if(e.isBoss&&(e.swings||0)%3===2&&!(s.wardReadyAt>s.elapsed)&&tacticState(s).danger){
      perform(s,'ward');
    }
    if(s.strategy?.enabled&&s.strategy.rules.length)decide(s,stats,perform);
    if(s.charges.enabled)tickCharges(s.charges,{boss:e.isBoss});
    // Cluster per-second channels: Disciple of Kitava corpse consumption,
    // Nature's Patience vines, Enduring Composure, guard-buff loss.
    {
      const guardNow=guardBuffActive(s);
      if(s.guardWasActive&&!guardNow)s.recent.guardLost=s.elapsed;
      s.guardWasActive=guardNow;
      s.clusterSecondAcc=(s.clusterSecondAcc||0)+dt;
      while(s.clusterSecondAcc>=1){
        s.clusterSecondAcc-=1;
        if(stats.discipleOfKitava&&consumeCorpses(s,1,stats.additionalCorpses||0)){
          s.recent.consumeCorpse=s.elapsed;
          s.playerHp=Math.min(lifeRecoveryLimit(s,stats),
            s.playerHp+stats.fullLife*(stats.corpseConsumeRecoverPct||.05));
          s.mana=Math.min(stats.manaCap,(s.mana||0)+stats.maxMana*(stats.corpseConsumeRecoverPct||.05));
        }
        // Devouring Totem: each live totem consumes a Desecrate corpse
        // per second while life or mana is missing, leeching the
        // level-row life/mana (recovery-rate scaled, capped at the
        // missing pool; idle abstraction settles the leech at once).
        for(const deployment of s.deployments?.instances??[]){
          if(deployment.kind!=='totem'||deployment.status!=='active')continue;
          const definitionId=deployment.definitionId
            ??s.gemInstances?.[deployment.sourceId]?.definitionId;
          if(definitionId!=='pob-devouring-totem')continue;
          if(s.playerHp>=lifeRecoveryLimit(s,stats)
            &&s.mana>=stats.manaCap)continue;
          const rows=GEM_LEVEL_DATA[definitionId]?.levelRows??[];
          const row=rows[Math.max(0,Math.min(rows.length-1,
            (deployment.level??20)-1))];
          const life=row?.statValues?.corpse_consumption_life_to_gain;
          const mana=row?.statValues?.corpse_consumption_mana_to_gain;
          if(!Number.isFinite(life)||!Number.isFinite(mana))continue;
          if(!consumeCorpses(s,1,stats.additionalCorpses||0))continue;
          s.recent.consumeCorpse=s.elapsed;
          s.playerHp=Math.min(lifeRecoveryLimit(s,stats),
            s.playerHp+life*(stats.lifeRecoveryMod??1));
          s.mana=Math.min(stats.manaCap,
            (s.mana||0)+mana*(stats.manaRecoveryMod??1));
        }
        if(stats.graspingVinesPerSecond)
          s.graspingVines=Math.min(10,(s.graspingVines||0)+stats.graspingVinesPerSecond);
        if(stats.enduranceChargePerSecondIfHitRecently&&s.charges.enabled&&recently(s,'hitTaken',4))
          grantSkillCharge(s.charges,'endurance');
        // Hale Negator: gain a Spirit Charge every second.
        if(stats.spiritChargePerSecond)
          gainSpiritCharge(s,stats.spiritChargeCap||0);
        // Machina Mitts: lose a Power Charge each second without a
        // recent mine detonation (Recently = 4s).
        if(stats.losePowerChargePerSecondNoDetonate&&s.charges.enabled
          &&!recently(s,'mineDetonate',4))
          loseOneCharge(s.charges,'power');
      }
      if(stats.nearbyChilled&&e.hp>0){
        e.chill=Math.max(e.chill||0,monsterAilmentMagnitude(e,'chill',.1,stats.nonDamagingAilmentEffect+stats.chillEffectPct,.3));
        e.chillTime=Math.max(e.chillTime||0,1);
      }
      // Permanent chilled ground keeps the pack chilled (Arctic
      // Armour and friends); stronger timed chill still wins by max.
      if(stats.enemyChilledGround&&e.hp>0){
        e.chill=Math.max(e.chill||0,groundChillMagnitude(stats,e));
        e.chillTime=Math.max(e.chillTime||0,1);
      }
      // Permanent desecrated ground (Lightbane): flat chaos DoT,
      // settled through outgoing() resistance/increased-taken once.
      if(stats.desecratedGroundDotPerSecond>0&&e.hp>0){
        const dealt=Math.min(e.hp,outgoing(s,e,
          stats.desecratedGroundDotPerSecond,{chaos:1},'caustic',stats,
          undefined,false,0,'chaos'));
        e.hp=Math.max(0,e.hp-dealt);
        recordEnemyDamage(e,'dot',dealt,'chaos',s.elapsed,undefined,s);
      }
      if(s.smokeCloudUntil>s.elapsed&&e.hp>0)
        e.blindUntil=Math.max(e.blindUntil||0,s.smokeCloudUntil);
    }
    if(needsRefresh(s,stats))stats=getStats(s);
    reconcilePack(s,stats);
    if(e.hp<=0){if(killEnemy(s,stats,{frozen:e.frozen>dt})){stats=getStats(s);support=supportBonuses(s,stats);}continue;}
    decayThreat(e,dt);
    refreshTaunts(s,stats);
    const petrified=Boolean(stats.petrifiedFlask)&&!stats.actionSpeedFloor;
    // Unstoppable / One Step Ahead: action speed cannot go below
    // the floor, so freeze does not stop your actions either.
    const busy=petrified||(stats.ancestralBond&&!stats.minionSpec)
      ||(playerFrozen&&!(stats.actionSpeedFloor>=1))
      ||(s.blessingCastUntil||0)>s.elapsed;
    // Continuous channelling time for the channelling cluster notables
    // (Enduring/Precise Focus, Hex Breaker, Arcane Adept): the primary
    // skill is a channelling skill and the player is free to channel it
    // at a live enemy. Switching skill or stopping resets the clock.
    {
      const channelSkill=skillFor(s);
      if(!busy&&e.hp>0&&channelSkill.tags.includes('引导')){
        if(s.channelSkillId!==channelSkill.id){
          s.channelSkillId=channelSkill.id;s.channelSeconds=0;s.channelSecondAcc=0;
        }
        const before=s.channelSeconds||0;
        s.channelSeconds=before+dt;
        s.channelSecondAcc=(s.channelSecondAcc||0)+dt;
        while(s.channelSecondAcc>=1){
          s.channelSecondAcc-=1;
          if(stats.enduranceChargeChancePerSecondWhileChannelling&&s.charges.enabled
            &&random(s)<Math.min(1,stats.enduranceChargeChancePerSecondWhileChannelling))
            grantSkillCharge(s.charges,'endurance');
        }
        // Hex Breaker: remove a curse every threshold seconds of
        // continuous channelling. The player's curse source in this
        // game is the hexer curse aura, so the removal suppresses that
        // enemy's aura for the rest of the encounter.
        const hexSeconds=stats.removeCurseAfterChannellingSeconds;
        if(hexSeconds&&Math.floor(s.channelSeconds/hexSeconds)>Math.floor(before/hexSeconds))
          s.curseRemovedEnemyStartedAt=e.startedAt;
      }else{
        s.channelSkillId=null;s.channelSeconds=0;s.channelSecondAcc=0;
      }
      if(needsRefresh(s,stats))stats=getStats(s);
    }
    const gemContexts=activeGemContexts(s);
    if(advanceDeployedActions(s,gemContexts,dt,recordDamage)&&s.enemy?.hp<=0){
      killEnemy(s,getStats(s),{playerKill:true});
      stats=getStats(s);support=supportBonuses(s,stats);
      continue;
    }
    if (needsRefresh(s, stats)) stats = getStats(s);
    const primaryGem=gemContexts[0];
    if(allyMode(s)!=='off'||stats.minionSupport?.phantasm?.limit>0){
      let kill;
      const tick=()=>tickAllies(s,stats,(enemy,kind,amount,sourceUnitId,credit)=>{recordDamage(enemy,kind,amount,sourceUnitId);if(credit)kill=credit;});
      if(primaryGem)withGemContext(s,primaryGem,tick);
      else tick();
      if(stats.minionInstability)explodeLowLifeMinions(s,stats,recordDamage);
      if(s.pendingAllyFrenzy>0&&s.recovery<=0){
        if(grantAllyFrenzyCharges(s,s.pendingAllyFrenzy)>0)s.pendingAllyFrenzy=0;
        else if(allyMode(s)==='off')s.pendingAllyFrenzy=0;
      }
      if(s.pendingAllyRecover>0&&s.recovery<=0){
        const allies=s.allies.units.filter(unit=>unit.hp>0&&unit.kind!=='totem');
        if(allies.length){
          for(const unit of allies)
            unit.hp=Math.min(unit.maxHp,unit.hp+s.pendingAllyRecover);
          s.pendingAllyRecover=0;
        }else if(allyMode(s)==='off')s.pendingAllyRecover=0;
      }
      if(e.hp<=0){if(killEnemy(s,stats,kill)){stats=getStats(s);support=supportBonuses(s,stats);}continue;}
    }
    if (s.lastWound?.warded > 0 && s.lastWound.at === s.elapsed && s.triggerWardAt !== s.elapsed) {
      s.triggerWardAt = s.elapsed;
      fireTrigger(s, 'wardBreak', recordDamage);
    }
    advanceActiveActions(s,gemContexts,recordDamage);
    if(e.hp<=0){if(killEnemy(s,getStats(s),{playerKill:true})){stats=getStats(s);support=supportBonuses(s,stats);}continue;}
    if (s.righteousFire?.rate > 0 && s.playerHp > 1) {
      const burn = s.righteousFire.rate * dt
        * Math.max(0, 1 - (stats.resistance?.fire ?? .75));
      const absorbed = Math.min(s.barrier, burn);
      s.barrier -= absorbed;
      s.playerHp = Math.max(1, s.playerHp - (burn - absorbed));
    }
    const effects=e.ailments||[];
    // Temporal Chains: other effects on the enemy expire slower
    // (expiryRate < 1). Vulnerability: damaging ailments tick and
    // expire faster while it is active (ageRate carries both).
    const expiryRate=1-curseExpirySlow(s,e);
    const ailmentFaster=curseAilmentFaster(s,e);
    const ruptureExpire=1+.25*(e.ruptures||[])
      .filter(remaining=>remaining>0).length;
    const damagingAilment=kind=>['bleed','poison','ignite'].includes(kind);
    const ageRateOf=kind=>expiryRate*(kind==='bleed'?ruptureExpire:1)
      *(damagingAilment(kind)?1+ailmentFaster:1);
    let dotKill;
    const dotDamage=(rate,seconds,kind,offset=0,damageType,sourceUnitId)=>{
      const end=offset+seconds;
      const expiries=effects.filter(a=>(a.combustionFireResist<0||a.fireExposure>0)&&a.remaining/ageRateOf(a.kind)>offset&&a.remaining/ageRateOf(a.kind)<end).map(a=>a.remaining/ageRateOf(a.kind));
      const times=[...new Set([offset,end,...expiries])].sort((a,b)=>a-b);
      let mitigated=0;
      for(let i=1;i<times.length;i++){
        const start=times[i-1],duration=times[i]-start;
        const damage=outgoing(s,e,rate*duration,null,kind,stats,undefined,false,start,damageType);
        if(e.hp>mitigated&&mitigated+damage>=e.hp){
          // Keep the existing DoT kill effects; source ownership is tracked separately.
          // A freeze expiring within this tick must still cover the lethal instant.
          const killedAt=start+duration*(e.hp-mitigated)/damage;
          dotKill={playerKill:true,frozen:(e.frozen||0)>killedAt,dotKill:true,
            dotKillSourceUnitId:Number.isSafeInteger(sourceUnitId)&&sourceUnitId>0?sourceUnitId:null,
            poisonedAtKill:effects.some(ailment=>ailment.kind==='poison'&&ailment.remaining>killedAt)};
        }
        mitigated+=damage;
      }
      const raw=rate*seconds,lost=Math.min(e.hp,mitigated);
      if(lost>0)s.lastDot={raw,mitigated,amount:lost,at:s.elapsed};
      e.hp=Math.max(0,e.hp-lost);recordDamage(e,'dot',lost,sourceUnitId,undefined,dotFloatCategory(kind,damageType));
    };
    const dotGroup=a=>a.kind==='native-dot'?`${a.kind}:${a.damageType}:${a.sourceActionId||''}:${a.levelStat||''}:${a.repeatPolicy||''}`:a.kind;
    for(const group of new Set(effects.map(dotGroup))){
      const same=effects.filter(a=>dotGroup(a)===group).sort((a,b)=>b.rate-a.rate);
      const {kind,damageType}=same[0];
      const limit=kind==='corrupted-blood'?10:kind==='poison'?Infinity:kind==='bleed'&&stats.crimsonDance?8:kind==='ignite'?(stats.voraciousFlame?2:1)+(stats.additionalIgnites||0):kind==='native-dot'&&same[0].repeatPolicy==='stacking'?same[0].maxStacks:1;
      const ageRate=ageRateOf(kind);
      const times=[...new Set([0,dt,...same.filter(a=>a.remaining>0&&a.remaining/ageRate<dt).map(a=>a.remaining/ageRate)])].sort((a,b)=>a-b);
      for(let i=1;i<times.length;i++){
        const active=same.filter(a=>a.remaining===null||a.remaining>ageRate*times[i-1]).slice(0,limit);
        const rate=active.reduce((sum,a)=>sum+a.rate,0);
        const minionOwned=active.length>0&&active.every(a=>Number.isSafeInteger(a.sourceUnitId)&&a.sourceUnitId>0);
        const sourceUnitId=minionOwned&&active.every(a=>a.sourceUnitId===active[0].sourceUnitId)?active[0].sourceUnitId:
          minionOwned?null:undefined;
        const moving=kind==='bleed'&&e.moving&&!stats.crimsonDance?3:1;
        // Rupture: 25% more bleeding damage taken per stack.
        const ruptureStacks=kind==='bleed'
          ?(e.ruptures||[]).filter(remaining=>remaining>0).length:0;
        const bleedScale=kind==='bleed'
          ?moving*(1+.25*ruptureStacks):1;
        const chilled=support.chilledMore&&e.chillTime>0&&['poison','bleed','ignite'].includes(kind)?support.chilledMore:1;
        if(kind==='corrupted-blood'){
          for(const stack of active){
            if(e.hp<=0)break;
            dotDamage(stack.rate,times[i]-times[i-1],kind,times[i-1],damageType,stack.sourceUnitId);
          }
        }else dotDamage(rate*bleedScale*chilled
          *(damagingAilment(kind)?1+ailmentFaster:1),
          times[i]-times[i-1],kind,times[i-1],damageType,sourceUnitId);
      }
    }
    const drainTime=Math.min(dt,Math.max(0,...effects.filter(a=>a.kind==='decay'&&a.damageType===undefined).map(a=>a.remaining)));
    if(drainTime)s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+stats.maxHp*(skillFor(s).effects.drain||0)*drainTime*stats.lifeRecoveryMod);
    for(const effect of effects)
      if(effect.remaining!==null)effect.remaining=Math.max(0,effect.remaining
        -dt*ageRateOf(effect.kind));
    if(e.ruptures?.length)
      e.ruptures=e.ruptures.map(remaining=>remaining-dt*expiryRate)
        .filter(remaining=>remaining>0);
    ageImpaleWither(e,dt*expiryRate,stats);
    extendEnemyEffectTimers(s,e,dt);
    e.ailments=(e.ailments||[]).filter(a=>a.remaining===null||a.remaining>0);
    if(e.hp<=0){if(killEnemy(s,stats,dotKill)){stats=getStats(s);support=supportBonuses(s,stats);}continue;}
    const frozenAction=monsterFreezeActionFactor(e);
    const stunned=(e.stun||0)>0&&!monsterModEffects(e).stunImmune,chilled=(e.chillTime||0)>0;
    e.stun=Math.max(0,(e.stun||0)-dt*expiryRate);e.chillTime=Math.max(0,(e.chillTime||0)-dt*expiryRate);e.shockTime=Math.max(0,(e.shockTime||0)-dt*expiryRate);
    {const fx=monsterModEffects(e);
     tickMonsterModifierState(e,s.elapsed,dt);
     const poisoned=e.ailments?.some(a=>a.kind==='poison'&&a.remaining>0&&a.rate>0);
     // "Enemies Cursed by you have X% reduced Life Regeneration Rate":
     // the rate is stamped on the enemy when the curse is applied
     // (skills/curse-gems.mjs) and only bites while a curse is active.
     const curseRegenLess=enemyCursed(s,e)?Math.min(1,e.curseRegenLessPct||0):0;
     // Void Beacon: nearby enemies have 100% reduced life
     // regeneration rate.
     const regenLess=Math.min(1,curseRegenLess+(stats.enemyRegenReducedPct||0));
     if(fx.regenPct&&e.hp>0&&!(poisoned&&stats.poisonedEnemyNoRegen))
       e.hp=Math.min(e.maxHp,e.hp+e.maxHp*fx.regenPct*(1-regenLess)*dt);
     if(fx.stunImmune)e.stun=0;
     if(s.pendingThorns>0&&s.playerHp>0){const thorns=s.pendingThorns;s.pendingThorns=0;takeHit(s,stats,thorns*(1-stats.reduction)*(1-Math.min(1,stats.reducedReflectedDamageTakenPct||0)));}}
    if(e.frozen>0){
      e.frozen=Math.max(0,e.frozen-dt*expiryRate);
      // "Enemies Become Chilled as they Unfreeze, causing X% reduced
      // Action Speed": the chill lands at the stated magnitude for the
      // standard chill duration when the freeze timer runs out.
      if(e.frozen===0&&stats.chillOnUnfreezeActionLessPct&&e.hp>0
        &&!monsterModEffects(e).slowImmune){
        e.chill=Math.max(e.chill||0,monsterAilmentMagnitude(e,'chill',stats.chillOnUnfreezeActionLessPct,0,.3));
        e.chillTime=Math.max(e.chillTime||0,2*(1+(stats.ailmentDurationPct||0)
          +(stats.elementalAilmentDurationPct||0)+(stats.coldAilmentDurationPct||0)
          +(stats.chillDurationPct||0)));
        s.recent.chillEnemy=s.elapsed;
      }
    }
    for(const rawContext of gemContexts){
      // No souls: the normal version granted by the Vaal gem is what
      // will cast, so its interval drives the action timer.
      const context=vaalFallbackContext(s,rawContext)??rawContext;
      const {stats:actionStats}=statsForGemContext(s,context);
      const runtime=gemRuntimeFor(s,context.instance.id);
      if(vaalSoulCost(s,context.instance.id)!==null){
        advanceVaalSoulPrevention(s,context.instance.id,dt);
      }
      if(!actionStats.gemLayout.mainActive)continue;
      // Berserk's cooldown does not recover during its Rage-gated
      // buff, including the tick that consumes the last Rage.
      const berserking=context.instance.definitionId==='pob-berserk'
        &&s.activeEffects.some(effect=>effect.definitionId==='pob-berserk'
          &&effect.until>=s.elapsed);
      if(!berserking)runtime.cooldownRemaining=Math.max(0,runtime.cooldownRemaining-dt);
      if(runtime.vaalBaseCooldownRemaining)
        runtime.vaalBaseCooldownRemaining=Math.max(0,runtime.vaalBaseCooldownRemaining-dt);
      // Stored cooldown uses (Second Wind / Echoes of Creation):
      // capacity from this context's panel, charges refill one per
      // cooldown period; gaining capacity grants the new charge once.
      {
        const capacity=Math.max(1,actionStats.cooldownUses||1);
        if(capacity>runtime.cooldownCapacitySeen){
          runtime.cooldownCharges+=capacity-runtime.cooldownCapacitySeen;
          runtime.cooldownCapacitySeen=capacity;
        }else if(capacity<runtime.cooldownCapacitySeen){
          runtime.cooldownCharges=Math.min(runtime.cooldownCharges,capacity);
          runtime.cooldownCapacitySeen=capacity;
        }
        if(!berserking&&capacity>1&&actionStats.cooldown>0
            &&runtime.cooldownCharges<capacity){
          runtime.cooldownChargeTimer+=dt;
          while(runtime.cooldownCharges<capacity
              &&runtime.cooldownChargeTimer>=actionStats.cooldown){
            runtime.cooldownCharges++;
            runtime.cooldownChargeTimer-=actionStats.cooldown;
          }
          if(runtime.cooldownCharges>=capacity)runtime.cooldownChargeTimer=0;
        }
      }
      // Cooldown traps: 3 stored uses, refilled one at a time over the
      // (recovery-scaled) cooldown; throwing speed gates the throw rate.
      if(actionStats.trapMode&&actionStats.cooldown>0){
        if(runtime.trapCharges===undefined){runtime.trapCharges=TRAP_CHARGE_CAP;runtime.trapChargeTimer=0;}
        if(runtime.trapCharges<TRAP_CHARGE_CAP){
          runtime.trapChargeTimer+=dt;
          while(runtime.trapCharges<TRAP_CHARGE_CAP&&runtime.trapChargeTimer>=actionStats.cooldown){
            runtime.trapCharges++;runtime.trapChargeTimer-=actionStats.cooldown;
          }
          if(runtime.trapCharges>=TRAP_CHARGE_CAP)runtime.trapChargeTimer=0;
        }
      }
      // Action speed floor: net action speed is
      // (1+actionSpeedPct)*(1-chill); the timer factor is floored
      // so the net never drops below the floor (interval already
      // carries the 1+actionSpeedPct divisor).
      const chillFactor=1-(playerChilled
        ?playerAilmentEffect(actionStats,'chill',s.playerAilments):0);
      const actionFactor=actionStats.actionSpeedFloor
        ?Math.max(actionStats.actionSpeedFloor,
            (1+(actionStats.actionSpeedPct||0))*chillFactor)
          /Math.max(.01,1+(actionStats.actionSpeedPct||0))
        :chillFactor;
      if(!busy&&withGemContext(s,context,()=>gemContextActionable(s,actionStats)))runtime.actionTimer=Math.min(
        runtime.actionTimer+dt*actionFactor,
        // Bank at most one action interval plus this tick's elapsed
        // action time. A sub-0.25s interval can therefore be due more
        // than once in a tick, without banking a burst while blocked.
        actionIntervalOf(actionStats)+dt*actionFactor,
      );
    }
    if(primaryGem&&statsForGemContext(s,primaryGem).stats.gemLayout.mainActive)s.attackTimer=gemRuntimeFor(s,primaryGem.instance.id).actionTimer;
    applyCurseGems(s,stats,'tick');
    // Herald of Thunder storm bolts: every 0.25s (Storm Secret
    // increased frequency) while the storm lasts; each bolt that hits
    // also deals Storm Secret's 250 lightning damage to you.
    if(stats.heraldThunderStorm&&(s.heraldStormUntil||0)>s.elapsed&&e.hp>0){
      s.heraldStormAcc=(s.heraldStormAcc||0)+dt
        *(1+(stats.heraldThunderStormFrequencyPct||0));
      while(s.heraldStormAcc>=.25&&e.hp>0){
        s.heraldStormAcc-=.25;
        const storm=stats.heraldThunderStorm;
        const base=(storm.min+storm.max)/2
          *(1+(stats.lightningPct||0)+(stats.spellDamagePct||0)
            +(stats.areaPct||0)+(stats.damagePct||0)
            +(stats.heraldSkillDamagePct||0));
        const dealt=Math.min(e.hp,outgoing(s,e,base,{lightning:1},
          undefined,stats));
        if(dealt>0){
          e.hp=Math.max(0,e.hp-dealt);
          recordDamage(e,'direct',dealt);
          if(stats.stormSecretDamage)
            takeHit(s,stats,stats.stormSecretDamage
              *(1-(stats.lightningResistance||0)));
        }
      }
      if(e.hp<=0&&killEnemy(s,stats,{})){stats=getStats(s);support=supportBonuses(s,stats);continue;}
    }
    tickUniqueFlasks(s,stats,0,{...uniqueFlaskCtx(s,stats),hexproof:monsterModEffects(e).hexproof});
    applyLinkGems(s,stats);resolveDoomBlasts(s,stats,recordDamage);
    { const lb=linkBuffs(s, stats);
      if(lb.frigidBondColdDotPerMinute>0&&e.hp>0){
        const amount=Math.min(e.hp,lb.frigidBondColdDotPerMinute/60*dt);
        e.hp-=amount;recordDamage(e,'dot',amount,undefined,undefined,'cold');
        if(e.hp<=0){if(killEnemy(s,stats,dotKill)){stats=getStats(s);support=supportBonuses(s,stats);}continue;}
      }
      if(lb.intuitiveTrigger&&s.linkIntuitivePending){s.linkIntuitivePending=0;fireIntuitiveLink(s,recordDamage);}
    }
    if(tickBlessings(s,stats))stats=getStats(s);
    automationCast(s,stats);
    if(!stunned&&!(e.fleeUntil>s.elapsed)&&!stats.enemyPetrified&&!(e.convertedUntil>s.elapsed)){
      const actionSpeed=(1+.04*(e.mapCharges?.frenzy||0))*(e.onslaughtUntil>s.elapsed?1.2:1)*(chilled?1-e.chill:1)*(1-curseActionSpeedLess(s,e))*(e.hinderedUntil>s.elapsed?1-(e.hinderSlowPct??.3):1)*(e.bearTrapUntil>s.elapsed?Math.max(.05,1-(e.bearTrapSlowPct||.8)):1)*(e.vineUntil>s.elapsed?Math.max(.1,1-.08*(e.vineStacks||0)):1)*Math.max(.1,1+(stats.enemyActionSpeedPct||0))*(e.gruthkulSlowUntil>s.elapsed?1-(stats.enemyAttackSpeedReducedPct||0):1);
      const baseSpeed=1+monsterModEffects(e).speedPct;
      const berserkerSpeed=(baseSpeed+monsterBerserkerEffects(e).attackSpeedPct)/baseSpeed;
      s.enemyTimer+=dt*berserkerSpeed*Math.max(monsterModEffects(e).slowImmune?1:0,actionSpeed*frozenAction);
    }
    // Siphoning Trap regen while its beams hold the pack.
    if(s.siphoningTrap&&s.siphoningTrap.until>s.elapsed){
      if(!stats.vaalPact)s.playerHp=Math.min(lifeRecoveryLimit(s,stats),
        s.playerHp+s.siphoningTrap.lifeRegen*dt);
      s.mana=Math.min(stats.manaCap,(s.mana||0)+s.siphoningTrap.manaRegen*dt);
    }
    // Converted pack members turn on the pack (pack abstraction: their
    // share of pack damage lands on the shared pool each second).
    if(e.convertedUntil>s.elapsed&&e.hp>0&&!e.isBoss){
      const amount=e.damage*packDamageFactor(e)*dt;
      e.hp=Math.max(0,e.hp-amount);
      recordEnemyDamage(e,'direct',amount,undefined,s.elapsed,undefined,s);
      reconcilePack(s,stats);
    }
    s.stunTimer=Math.max(0,(s.stunTimer||0)-dt);
    if(!s.stunTimer)delete s.recent.uninterruptedCast;
    if(needsRefresh(s,stats))stats=getStats(s);
    let playerKilledEnemy=false;
    if(!busy){
      // The simulation tick is 0.25s, but an action interval can be
      // shorter. Re-run the full action gate in rounds until no context
      // acts: every repeat rechecks payment, cooldown/stored uses,
      // Vaal souls, totem/brand caps and enemy death, and fires its own
      // skill-use triggers. Slot order is preserved within each round.
      let repeatActionRound=true;
      const actionsThisTick=new Map();
      const starvedThisTick=new Set();
      while(repeatActionRound&&!playerKilledEnemy){
      repeatActionRound=false;
      for(const rawContext of gemContexts){
        if((actionsThisTick.get(rawContext.instance.id)||0)>=10000)continue;
        // A non-positive/non-finite interval is a data error, not an
        // infinite action rate: allow it at most once per tick.
        if(actionsThisTick.has(rawContext.instance.id)){
          const {stats:repeatStats}=statsForGemContext(s,rawContext);
          const repeatInterval=actionIntervalOf(repeatStats);
          if(!(repeatInterval>0&&Number.isFinite(repeatInterval)))continue;
        }
        // Vaal soul gating: souls full (or Hateforge rage ready)
        // casts the Vaal version; otherwise the normal version the
        // gem grants casts instead (same level/quality/supports).
        let context=rawContext;
        let {stats:actionStats,support:actionSupport}=statsForGemContext(s,context);
        const rawVaalCost=vaalSoulCost(s,rawContext.instance.id);
        const hateforgeReady=rawVaalCost!==null&&actionStats.vaalAttackRageCost
          &&rawContext.skill.tags.includes('攻击')&&!rawContext.skill.tags.includes('召唤')
          &&!rawContext.skill.tags.includes('图腾')
          &&(s.rage?.value||0)>=Math.ceil(rawVaalCost/(1+(actionStats.rageCostEfficiencyPct||0)));
        const fallback=hateforgeReady?null:vaalFallbackContext(s,rawContext);
        if(fallback){
          context=fallback;
          ({stats:actionStats,support:actionSupport}=statsForGemContext(s,context));
        }
        const runtime=gemRuntimeFor(s,context.instance.id);
        const skill=context.skill;
        const vaalCost=fallback?null:rawVaalCost;
        // Hateforge: Vaal Attack Skills you use yourself cost Rage
        // instead of Souls; cost = souls / (1 + Rage Cost Efficiency),
        // rounded up. Summon/totem Vaal skills are not attacks you use.
        const hateforgeRageCost=vaalCost!==null&&actionStats.vaalAttackRageCost
          &&skill.tags.includes('攻击')&&!skill.tags.includes('召唤')
          &&!skill.tags.includes('图腾')
          ?Math.ceil(vaalCost/(1+(actionStats.rageCostEfficiencyPct||0)))
          :null;
        const vaalReady=vaalCost===null||(hateforgeRageCost!==null
          ?(s.rage?.value||0)>=hateforgeRageCost
          :canPayVaalSkill(s,context.instance.id));
        const canAct=withGemContext(s,context,()=>gemContextActionable(s,actionStats)&&
          (!minionMainCastAction(s,actionStats)||minionCanCast(s,actionStats))&&
          (!isAutomaticMinionAction(s)||automaticMinionActionCanUse(s,actionStats)));
        const minionFallback=!vaalReady&&vaalCost!==null&&withGemContext(s,context,()=>{
          const spec=minionConfigFor(s,actionStats);
          return Boolean(spec?.trigger==='vaal-cast'&&(minionMainCastAction(s,actionStats)||minionUsesBasicAttack(s,actionStats)));
        });
        if(isTriggeredSpellContext(context))continue;
        // Global totem limit full: do not recast (and do not repay or
        // reset pulse phase); expiry/death frees a slot next tick.
        // Covers ancestor, support/earthbreaker and native totems.
        {
          const totemLimitInfo=totemInfoForContext(context,actionStats,actionSupport);
          const nativeTotem=isAncestorTotemId(context.instance.definitionId)
            ||context.skill.tags.includes('图腾')
            ||pobGemDeploymentProfile(context.instance.definitionId)
              ?.deploymentEvidence?.some(entry=>entry.kind==='totem'
                &&entry.relationship==='direct');
          if(totemLimitInfo||nativeTotem){
            const limit=totemLimitInfo?.limit
              ??totemLimitForContext(context,actionStats);
            if(totemPlaceAllowance(s,limit,1)<=0)continue;
          }
        }
        // Brands: recasting at the total cap only replaces an old
        // brand, so the scheduler waits until a slot frees, the
        // attached cap is unfilled, or a brand is about to expire.
        if(pobGemDeploymentProfile(context.instance.definitionId)
            ?.deploymentEvidence?.some(entry=>entry.kind==='brand'
              &&entry.relationship==='direct')){
          const brands=activeDeployments(s,'brand');
          if(brands.length>=brandTotalLimit(actionStats)
              &&attachedBrandCount(s)>=brandAttachedLimit(
                context.instance.definitionId,actionStats)
              &&brands.every(d=>d.expiresAt===null
                ||d.expiresAt-s.elapsed>actionIntervalOf(actionStats)+.25))
            continue;
        }
        if(context.instance.definitionId===BRAND_RECALL_ID
            &&!activeDeployments(s,'brand').length)continue;
        if(!actionStats.gemLayout.mainActive||!canAct||
            vaalCost!==null&&!vaalReady&&!minionFallback||
            runtime.actionTimer<actionIntervalOf(actionStats)||(actionStats.trapMode&&actionStats.cooldown>0?(runtime.trapCharges??TRAP_CHARGE_CAP)<=0:(actionStats.cooldownUses||1)>1&&actionStats.cooldown>0?runtime.cooldownCharges<=0:(context.vaalFallback?(runtime.vaalBaseCooldownRemaining||0)>0:runtime.cooldownRemaining>0))||
            s.stunTimer&&!(s.recent.uninterruptedCast!==undefined&&skill.tags.includes('法术')&&!skill.tags.includes('召唤')))continue;
        const pool=paymentPool(s,actionStats,skill.tags.includes('攻击'));
        if(pool&&actionStats.manaOnHitIfManaFlaskRecent&&skill.tags.includes('攻击')
          &&!skill.tags.includes('召唤')&&!skill.tags.includes('图腾')
          &&!recently(s,'manaFlask',10)){
          const slotManaActive=(s.flasks||[]).some(slot=>slot.flask&&slot.flask.kind!=='tincture'&&slot.manaRateUntil>s.elapsed);
          if(!slotManaActive&&drinkManaFlask(s,actionStats,()=>random(s)))onFlaskUse(s,actionStats,'mana');
        }
        if(!pool){
          const slotManaActive=(s.flasks||[]).some(slot=>slot.flask&&slot.flask.kind!=='tincture'&&slot.manaRateUntil>s.elapsed);
          if(!slotManaActive&&drinkManaFlask(s,actionStats,()=>random(s)))onFlaskUse(s,actionStats,'mana');
          if(e[dummyMeter]&&!starvedThisTick.has(context.instance.id)){
            starvedThisTick.add(context.instance.id);
            e[dummyMeter].starved+=dt;
          }
          continue;
        }
        const useVaal=vaalCost!==null&&vaalReady;
        const previousVaalState=!useVaal?null:{
          storedUses:runtime.storedUses,
          vaalSouls:runtime.vaalSouls,
          soulPreventionRemaining:runtime.soulPreventionRemaining,
          rageValue:s.rage?.value,
        };
        if(useVaal&&!payVaalSkill(s,context.instance.id,{
          preventionFactor:1-(actionStats.soulGainPreventionReducedPct||0),
          rageCost:hateforgeRageCost}))continue;
        if(useVaal&&actionStats.vaalSoulRegainChance&&random(s)<actionStats.vaalSoulRegainChance){
          const cost=vaalSoulCost(s,context.instance.id);
          if(cost)try{gainVaalSouls(s,context.instance.id,cost,{bypassPrevention:true});}catch{}
        }
        const previousVaalCast=s.vaalCastInstanceId;
        if(useVaal)s.vaalCastInstanceId=context.instance.id;
        // Vaal Caress: Onslaught for 20 seconds on using a Vaal Skill.
        if(useVaal&&actionStats.onslaughtOnVaalSeconds)
          s.onslaughtUntil=Math.max(s.onslaughtUntil||0,
            s.elapsed+actionStats.onslaughtOnVaalSeconds);
        const actionCountBefore=s.actionCount||0;
        let acted;
        try{acted=withGemContext(s,context,()=>attackEnemy(s,actionStats,actionSupport,pool,recordDamage));}
        finally{
          if(previousVaalCast===undefined)delete s.vaalCastInstanceId;
          else s.vaalCastInstanceId=previousVaalCast;
        }
        if(!acted){
          if(previousVaalState){
            const {rageValue,...vaalState}=previousVaalState;
            Object.assign(runtime,vaalState);
            if(rageValue!==undefined&&s.rage)s.rage.value=rageValue;
          }
          continue;
        }
        // Animation follows a real player use, not its damage settlements.
        // Misses still act; DoT, triggers and deployed pulses use other paths.
        // Some capped deployments return true without acting, so require the
        // action counter to advance as well as a successful scheduler result.
        if(s.actionCount>actionCountBefore)s.lastPlayerAction={
          seq:(s.lastPlayerAction?.seq||0)+1,at:s.elapsed,
          skillId:skill.id,instanceId:context.instance.id,tags:[...skill.tags],
          interval:actionIntervalOf(actionStats),
        };
        if(pool==='mana'&&actionStats.manaCost>0&&actionSupport.inspiration?.threshold
            &&random(s)<Math.min(1,actionSupport.inspiration.chance??1))
          noteInspirationMana(s,actionSupport.inspiration,actionStats.manaCost);
        // Lifetap: spending life on the supported skill accumulates
        // toward the threshold that grants the Lifetap buff.
        if(pool==='playerHp'&&actionStats.manaCost>0&&actionSupport.lifetap?.threshold){
          const total=(s.lifetapSpent||0)+actionStats.manaCost;
          s.lifetapSpent=total%actionSupport.lifetap.threshold;
          if(total>=actionSupport.lifetap.threshold)
            s.lifetapUntil=Math.max(s.lifetapUntil||0,
              s.elapsed+(actionSupport.lifetap.durationMs||4000)/1000);
        }
        if(pool==='mana'&&actionStats.manaCost>0&&actionSupport.arcaneSurge?.threshold){
          const spentBy=s.arcaneSurgeSpentByInstance??(s.arcaneSurgeSpentByInstance={});
          const total=(spentBy[context.instance.id]||0)+actionStats.manaCost;
          spentBy[context.instance.id]=total%actionSupport.arcaneSurge.threshold;
          if(total>=actionSupport.arcaneSurge.threshold)
            s.arcaneSurgeUntil=Math.max(s.arcaneSurgeUntil||0,
              s.elapsed+(actionSupport.arcaneSurge.durationMs||4000)/1000);
        }
        runtime.actionTimer=Math.max(0,runtime.actionTimer-actionIntervalOf(actionStats));
        abyssSkillUseTriggers(s,actionStats,context,recordDamage);
        elderShaperSkillUse(s,actionStats,skill,recordDamage);
        uniqueStatesOnSkillUse(s,actionStats,uniqueStatesCtx(s,actionStats,{
          isAttack:skill.tags.includes('攻击'),isSpell:skill.tags.includes('法术'),
          isCurse:skill.tags.includes('诅咒'),isVaal:useVaal}));
        uniqueSystemsOnSkillUse(s,actionStats,skill,uniqueStatesCtx(s,actionStats));
        if(actionStats.clarityManaRecoverChance&&random(s)<actionStats.clarityManaRecoverChance)
          s.mana=Math.min(actionStats.manaCap,(s.mana||0)+actionStats.maxMana*actionStats.clarityManaRecoverPct);
        uniqueFlaskOnSkillUse(s,actionStats,{manaCost:actionStats.manaCost,vaal:useVaal,
          runtime,rng:()=>random(s),
          refundSouls:()=>{if(previousVaalState){
            const {rageValue,...vaalState}=previousVaalState;
            Object.assign(runtime,vaalState);
            if(rageValue!==undefined&&s.rage)s.rage.value=rageValue;
          }}});
        {
          const helpers=uniqueSkillHelpers(s,actionStats,recordDamage);
          fireUniqueSkillEvent(s,'skillUse',actionStats,helpers);
          if(skill.tags.includes('攻击'))fireUniqueSkillEvent(s,'attackUse',actionStats,helpers);
          if(skill.tags.includes('法术'))fireUniqueSkillEvent(s,'spellUse',actionStats,helpers);
          if(skill.tags.includes('诅咒'))fireUniqueSkillEvent(s,'curseUse',actionStats,helpers);
          if(skill.tags.includes('猛击')||skill.tags.includes('打击'))fireUniqueSkillEvent(s,'slamStrike',actionStats,helpers);
          if(actionStats.manaCost>0)fireUniqueSkillEvent(s,'spendMana',actionStats,helpers,{amount:actionStats.manaCost});
        }
        runtime.castCount++;
        actionsThisTick.set(rawContext.instance.id,
          (actionsThisTick.get(rawContext.instance.id)||0)+1);
        repeatActionRound=true;
        if(skill.tags.includes('反击'))s.recent.retaliation=s.elapsed;
        if(actionStats.trapMode&&actionStats.cooldown>0){
          if(runtime.trapCharges===undefined){runtime.trapCharges=TRAP_CHARGE_CAP;runtime.trapChargeTimer=0;}
          if(runtime.trapCharges>=TRAP_CHARGE_CAP)runtime.trapChargeTimer=0;
          runtime.trapCharges=Math.max(0,runtime.trapCharges-1);
        }else if(context.vaalFallback){
          // Normal and Vaal versions keep separate cooldowns (original).
          runtime.vaalBaseCooldownRemaining=Math.max(0,actionStats.cooldown||0);
          if((actionStats.cooldownUses||1)>1&&actionStats.cooldown>0){
            if(runtime.cooldownCharges>=(actionStats.cooldownUses||1))
              runtime.cooldownChargeTimer=0;
            runtime.cooldownCharges=Math.max(0,runtime.cooldownCharges-1);
          }
        }else{
          runtime.cooldownRemaining=Math.max(0,actionStats.cooldown||0);
          if((actionStats.cooldownUses||1)>1&&actionStats.cooldown>0){
            if(runtime.cooldownCharges>=(actionStats.cooldownUses||1))
              runtime.cooldownChargeTimer=0;
            runtime.cooldownCharges=Math.max(0,runtime.cooldownCharges-1);
          }
        }
        // Call to Arms: warcries are instant and share a cooldown;
        // the cast still occupies its 0.25s action beat
        // (2026-12-29 decision: 占).
        if(actionStats.callToArms&&skill.tags.includes('战吼')){
          for(const other of gemContexts){
            if(other.instance.id===context.instance.id)continue;
            if(!other.skill.tags.includes('战吼'))continue;
            const otherRuntime=gemRuntimeFor(s,other.instance.id);
            otherRuntime.cooldownRemaining=Math.max(
              otherRuntime.cooldownRemaining||0,runtime.cooldownRemaining);
            otherRuntime.cooldownCharges=0;
            otherRuntime.cooldownChargeTimer=0;
          }
        }
        if(s.enemy.hp<=0){
          killEnemy(s,actionStats,{playerKill:true});
          stats=getStats(s);support=supportBonuses(s,stats);
          playerKilledEnemy=true;
          break;
        }
      }
      }
    }
    if(primaryGem&&statsForGemContext(s,primaryGem).stats.gemLayout.mainActive)s.attackTimer=gemRuntimeFor(s,primaryGem.instance.id).actionTimer;
    if(playerKilledEnemy)continue;
    // An attack already due this tick resolves simultaneously; new stun affects the next wind-up.
    if(s.enemy&&s.enemyTimer>=s.enemy.interval&&!stunned
        &&(frozenAction>0||monsterModEffects(e).slowImmune)){
      if(needsRefresh(s,stats))stats=getStats(s);
      s.enemyTimer-=s.enemy.interval;
      // A two-light, one-heavy rhythm preserves the mean raw damage.
      e.swings=(e.swings||0)+1;
      // Retain the source enemy identity so its animation cannot be applied
      // to the next encounter. This event is transient, like damage floats.
      s.lastEnemyAction={seq:(s.lastEnemyAction?.seq||0)+1,
        at:s.elapsed,enemy:e};
      const heavy=e.isBoss&&e.swings%3===0;
      const parried=e.parry===true;e.parry=false;
      if(heavy&&s.wardUntil>=s.elapsed&&parried){
        e.exposedUntil=s.elapsed+3;
        if(!(s.flareReadyAt>s.elapsed))perform(s,'flare');
        addLog(s,'boss','精准护幕！首领破绽持续 3 秒，直击伤害提高 35%。');
      }
      const markedMiss=enemyMarked(s,e)?stats.markedAccuracyReduction:0;
      const enemyTarget=selectEnemyTarget(s,stats);
      const minionTarget=enemyTarget.kind==='minion'?enemyTarget.unit:null;
      const totemTarget=enemyTarget.kind==='totem'?enemyTarget.deployment:null;
      if(totemTarget){
        const baseRaw=s.enemy.damage*packDamageFactor(s.enemy)*(e.sappedUntil>s.elapsed?1-(e.sappedValue||0):1)*(1-curseEnemyDamageLess(s,e))*(.8+random(s)*.4);
        const crit=!stats.enemyCritImmune&&!(stats.poisonedEnemyNoCrit&&e.ailments?.some(a=>a.kind==='poison'&&a.remaining>0))&&(stats.enemyAlwaysCrit||monsterModEffects(e).alwaysCrit||random(s)<(stats.enemyCritChance||.05)*(1+monsterModEffects(e).critIncrease+.4*(e.mapCharges?.power||0)));
        const raw=baseRaw*(crit?enemyCritMultiplier(stats):1);
        const totemMaxLife=totemTarget.maxHp/Math.max(1,totemTarget.count);
        const damage=woundTotem(s,stats,totemTarget,raw);
        monsterLeechOnHit(e,damage,s.elapsed);
        inflictAllyOrRedirectedAilment(s,stats,totemTarget,raw,recordDamage);
        // Torchoak Step: totems reflect a share of their maximum life as
        // fire damage to the attacker when hit.
        if(stats.totemReflectFireLifePct>0&&e.hp>0){
          const reflected=Math.min(e.hp,outgoing(s,e,
            totemMaxLife*stats.totemReflectFireLifePct,{fire:1},undefined,stats));
          e.hp-=reflected;recordDamage(e,'direct',reflected);
        }
        s.lastWound={at:s.elapsed,raw,mitigated:damage,amount:damage,crit,totemTarget:totemTarget.id};
      }else if(minionTarget){
        const baseRaw=s.enemy.damage*packDamageFactor(s.enemy)*(e.sappedUntil>s.elapsed?1-(e.sappedValue||0):1)*(1-curseEnemyDamageLess(s,e))*(.8+random(s)*.4);
        const crit=!stats.enemyCritImmune&&!(stats.poisonedEnemyNoCrit&&e.ailments?.some(a=>a.kind==='poison'&&a.remaining>0))&&(stats.enemyAlwaysCrit||monsterModEffects(e).alwaysCrit||random(s)<(stats.enemyCritChance||.05)*(1+monsterModEffects(e).critIncrease+.4*(e.mapCharges?.power||0)));
        const raw=baseRaw*(crit?enemyCritMultiplier(stats):1);
        const beforeHp=minionTarget.hp,beforeEnergyShield=minionTarget.energyShield||0;
        woundAlly(s,stats,raw,minionTarget,recordDamage);
        inflictAllyOrRedirectedAilment(s,stats,minionTarget,raw,recordDamage);
        if(stats.minionInstability)explodeLowLifeMinions(s,stats,recordDamage);
        const damage=Math.max(0,beforeHp-Math.max(minionTarget.hp,0))+
          Math.max(0,beforeEnergyShield-(minionTarget.energyShield||0));
        monsterLeechOnHit(e,damage,s.elapsed);
        s.lastWound={at:s.elapsed,raw,mitigated:raw,amount:damage,crit,minionTarget:minionTarget.id};
      }else if(random(s)>=stats.evasion+(1-stats.evasion)*markedMiss
        &&!(stats.attackDodgeChance&&random(s)<stats.attackDodgeChance)
        &&!(stats.elusiveAvoidChance&&random(s)<stats.elusiveAvoidChance)){
        // The shared action clock represents the funded automatic spell wind-up.
        const casting=!busy&&(!s.stunTimer||s.recent.uninterruptedCast!==undefined)&&gemContexts.some(context=>{
          const {stats:actionStats}=statsForGemContext(s,context);
          const runtime=gemRuntimeFor(s,context.instance.id);
          return actionStats.gemLayout.mainActive&&runtime.actionTimer>0&&runtime.actionTimer<actionStats.interval&&
            context.skill.tags.includes('法术')&&!context.skill.tags.includes('召唤')&&
            paymentPool(s,actionStats,false)!==null;
        });
        // Attack/spell split: physical portion is an attack hit,
        // elemental/chaos portions are spell hits. Block rolls only
        // happen for channels the hit actually carries.
        const hitChannels=enemyHitChannels(s,stats);
        const physicalBlock=hitChannels.attack&&random(s)<stats.block;
        // Projectile-attack block is additional chance on the projectile
        // share only; conditional on the plain attack block failing so
        // the total projectile block chance equals projectileBlockChance.
        const projectileShare=enemySource(e).projectileShare;
        const projectileBlock=!physicalBlock&&hitChannels.attack&&projectileShare>0
          &&(stats.projectileBlockChance||0)>(stats.block||0)
          &&random(s)<((stats.projectileBlockChance-stats.block)
            /Math.max(.01,1-stats.block));
        const spellBlock=hitChannels.spell&&random(s)<stats.spellBlock;
        s.recent.hitTaken=s.elapsed;
        s.recentHitTakenAts=[...(s.recentHitTakenAts||[]).filter(at=>s.elapsed-at<4),s.elapsed];
        if(stats.enemyAttackSpeedReducedPct)e.gruthkulSlowUntil=s.elapsed+4;
        if(s.charges.enabled)rollChargeEvent(s.charges,'hitTaken',stats,()=>random(s));
        triggerUniqueOnslaught(s,'hitTaken');
        rageEvent(s,stats,'taken');
        if(physicalBlock||projectileBlock||spellBlock){
          // Both portions belong to the same swing, so recover only once.
          s.recent.block=s.elapsed;
          fireUniqueSkillEvent(s,'block',stats,uniqueSkillHelpers(s,stats,recordDamage));
          if(physicalBlock||projectileBlock)s.recent.blockAttack=s.elapsed;
          if(spellBlock)s.recent.blockSpell=s.elapsed;
          s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+stats.lifeOnBlock+stats.fullLife*stats.lifeOnBlockPct);
          s.mana=Math.min(stats.manaCap,s.mana+stats.manaOnBlock+stats.maxMana*stats.manaOnBlockPct);
          s.barrier=Math.min(stats.barrierMax,s.barrier+Math.floor(stats.armor*stats.esOnBlockPerArmour)+stats.barrierMax*stats.esOnBlockPct);
          if(spellBlock)s.barrier=Math.min(stats.barrierMax,s.barrier+stats.esOnSpellBlock);
          if(stats.intimidateOnBlockSeconds)
            e.intimidateUntil=Math.max(e.intimidateUntil||0,
              s.elapsed+stats.intimidateOnBlockSeconds);
          if(spellBlock&&stats.esRecoverOnSpellBlockPct)
            s.barrier=Math.min(stats.barrierMax,
              s.barrier+stats.barrierMax*stats.esRecoverOnSpellBlockPct);
          if((physicalBlock||projectileBlock)&&stats.lifeRecoverOnAttackBlockPct)
            s.playerHp=Math.min(lifeRecoveryLimit(s,stats),
              s.playerHp+stats.fullLife*stats.lifeRecoverOnAttackBlockPct);
          if(stats.unholyMightOnBlockSeconds)
            s.unholyMightUntil=Math.max(s.unholyMightUntil||0,
              s.elapsed+stats.unholyMightOnBlockSeconds);
          if(stats.elusiveOnBlockChance&&random(s)<stats.elusiveOnBlockChance)
            gainElusive(s,stats);
          if(stats.lifeOnBlockFlat)
            s.playerHp=Math.min(lifeRecoveryLimit(s,stats),
              s.playerHp+stats.lifeOnBlockFlat);
          if(stats.manaOnBlockFlat)
            s.mana=Math.min(stats.manaCap,(s.mana||0)+stats.manaOnBlockFlat);
          if(s.charges.enabled){
            const blockEvents=[];
            if(physicalBlock||projectileBlock)blockEvents.push('blockAttack');
            if(spellBlock)blockEvents.push('blockSpell');
            rollChargeEvent(s.charges,blockEvents,stats,()=>random(s));
          }
          uniqueStatesOnBlock(s,stats,uniqueStatesCtx(s,stats));
          uniqueSystemsOnBlock(s,stats,{melee:physicalBlock,spell:spellBlock,projectile:projectileBlock||(physicalBlock&&projectileShare>0)},uniqueStatesCtx(s,stats));
          if(stats.chillAttackersOnBlockChance>0&&random(s)<Math.min(1,stats.chillAttackersOnBlockChance)){
            e.chill=monsterAilmentMagnitude(e,'chill',.1,stats.nonDamagingAilmentEffect+stats.chillEffectPct,stats.chillMaxEffect||.3);
            e.chillTime=4;
          }
          // Replica Ungil's Gauche: shock attackers on block.
          if(stats.shockAttackersOnBlockDuration){
            e.shock=monsterShockMagnitude(e,.1,
              stats.nonDamagingAilmentEffect+(stats.shockEffectPct||0),.5);
            e.shockTime=Math.max(e.shockTime||0,stats.shockAttackersOnBlockDuration);
            s.recent.shockEnemy=s.elapsed;
          }
          // Tempest Shield: one lightning bolt per blocked hit.
          tempestShieldTrigger(s,recordDamage);
        }
        // Punishment: cursed enemy is debilitated for 2s when it hits you.
        if(e.curseGems?.['pob-punishment']?.until>s.elapsed)
          e.debilitateUntil=Math.max(e.debilitateUntil||0,s.elapsed+2);
        const enemyRoll=stats.enemyHitUnluckyFlask?Math.min(.8+random(s)*.4,.8+random(s)*.4):stats.enemyHitLucky?Math.max(.8+random(s)*.4,.8+random(s)*.4):.8+random(s)*.4;
        const baseRaw=s.enemy.damage*packDamageFactor(s.enemy)*Math.pow(1.04,e.mapCharges?.frenzy||0)*(e.sappedUntil>s.elapsed?1-(e.sappedValue||0):1)*(1-curseEnemyDamageLess(s,e))*(1-(stats.enemyDamageLessPct||0))*enemyRoll;
        const crit=!stats.enemyCritImmune&&!(stats.poisonedEnemyNoCrit&&e.ailments?.some(a=>a.kind==='poison'&&a.remaining>0))&&(stats.enemyAlwaysCrit||monsterModEffects(e).alwaysCrit||random(s)<(stats.enemyCritChance||.05)*(1+monsterModEffects(e).critIncrease+.4*(e.mapCharges?.power||0)));
        if(crit)s.recentCritTakenAt=s.elapsed;
        const suppressed=hitChannels.spell&&stats.suppression>0&&(!spellBlock||stats.blockEffect>0)&&random(s)<stats.suppression;
        const raw=crit&&suppressed&&stats.suppressedCritExtraDamageReducedPct
          ?baseRaw*(1+(enemyCritMultiplier(stats)-1)
            *(1-stats.suppressedCritExtraDamageReducedPct))
          :baseRaw*(crit?enemyCritMultiplier(stats):1);
        if(suppressed){
          if(stats.debilitateOnSuppressSeconds)
            e.debilitateUntil=Math.max(e.debilitateUntil||0,
              s.elapsed+stats.debilitateOnSuppressSeconds);
          uniqueStatesOnSuppress(s,stats,uniqueStatesCtx(s,stats));
          s.barrier=Math.min(stats.barrierMax,s.barrier+stats.esOnSuppress);
          const gain=stats.lifeFlaskChargesOnSuppress*(1+stats.flaskChargeGainPct);
          s.flaskCharges=Math.min(30,round(s.flaskCharges+gain));
        }
        const damageShareTarget=s.allies.units.find(unit=>unit.special?.damageTakenSharePct>0&&unit.hp>0);
        const damageShare=damageShareTarget&&!physicalBlock&&!spellBlock?minionDamageTakenShare(s):0;
        const redirected=raw*damageShare;
        if(redirected>0)woundAlly(s,stats,redirected,damageShareTarget,recordDamage);
        const redirectTotem = stats.totemDamageRedirectPct && !physicalBlock && !spellBlock
          ? s.deployments.instances.find(d => d.kind === 'totem' && d.status === 'active' &&
              (d.skillId ?? s.gemInstances?.[d.sourceId]?.definitionId) === 'pob-vaal-rejuvenation-totem')
          : null;
        const totemRedirect = redirectTotem ? raw * stats.totemDamageRedirectPct : 0;
        if (totemRedirect > 0) woundTotem(s, stats, redirectTotem, totemRedirect);
        const masteryTotem = stats.damageToTotemPct && !physicalBlock && !spellBlock
          ? s.deployments.instances.find(d => d.kind === 'totem' && d.status === 'active')
          : null;
        const masteryTotemShare = masteryTotem ? raw * stats.damageToTotemPct : 0;
        if (masteryTotemShare > 0) woundTotem(s, stats, masteryTotem, masteryTotemShare);
        // Defiance Banner: suppressed hits take flat less damage.
        const hitRaw=Math.max(0,raw-redirected-totemRedirect-masteryTotemShare
          +(suppressed?(stats.suppressedDamageTakenFlat||0):0));
        // Punishment: the cursed enemy is debilitated when it hits.
        if(hitRaw>0){const seconds=punishmentDebilitateSeconds(s,e);
          if(seconds)e.debilitateUntil=Math.max(e.debilitateUntil||0,
            s.elapsed+seconds);}
        let partsStats=stats;
        if(stats.defendDoubleArmourChance&&random(s)<stats.defendDoubleArmourChance){
          const doubled=(stats.armourForReduction||0)*2;
          partsStats={...stats,armourForReduction:doubled};
        }
        const parts=incomingParts(s,partsStats,hitRaw,physicalBlock,spellBlock,suppressed,projectileBlock);
        if(stats.infusionHitTakenMore){parts.attack*=stats.infusionHitTakenMore;parts.spell*=stats.infusionHitTakenMore;}
        // Perquil's Toe: lightning damage of enemies hitting you is Lucky
        // (the spell portion carries the area element in this model).
        if(stats.enemyLightningLucky&&regionElement(s)==='lightning'&&parts.spell>0){
          const lucky=Math.max(enemyRoll,.8+random(s)*.4);
          parts.spell*=lucky/enemyRoll;
        }
        // Chaotic Might on the enemy (Extractor Mentis): gain 30% of
        // physical damage as extra chaos.
        if(e.chaoticMightUntil>s.elapsed&&!physicalBlock)
          parts.spell+=hitRaw*.3*(1-(stats.chaosResistance||0));
        // Dawnbreaker tracks mitigated fire hit damage taken recently.
        if(stats.dawnbreakerBlockLossPct&&regionElement(s)==='fire'
            &&!spellBlock&&parts.spell>0){
          s.recentFireHitDamage=[...(s.recentFireHitDamage||[])
            .filter(entry=>s.elapsed-entry.at<4),
            {at:s.elapsed,amount:parts.spell}];
        }
        // Greatwolf enchant: chance to freeze enemies when they hit you.
        if(stats.freezeAttackerOnHitChance&&(parts.attack+parts.spell)>0
            &&random(s)<stats.freezeAttackerOnHitChance)
          applyMonsterFreeze(e,1,(stats.nonDamagingAilmentEffect||0)+(stats.freezeEffectPct||0));
        // Shade Form: immune to physical damage (the attack portion).
        if(s.shadeFormUntil>s.elapsed||stats.physImmune)parts.attack=0;
        if(stats.avoidAllHitChance&&random(s)<stats.avoidAllHitChance){parts.attack=0;parts.spell=0;}
        if(stats.avoidAllDamageChance&&random(s)<stats.avoidAllDamageChance){parts.attack=0;parts.spell=0;}
        if(stats.avoidPhysicalHitChance&&random(s)<stats.avoidPhysicalHitChance)parts.attack=0;
        if(stats.avoidElementalHitChance&&random(s)<stats.avoidElementalHitChance)parts.spell=0;
        if(stats.elementalHitTakenLessPct)parts.spell*=Math.max(0,1-stats.elementalHitTakenLessPct);
        // Kongming's Stratagem: reduced spell damage from blinded enemies.
        if(stats.spellDamageTakenLessFromBlindedPct&&e.blindUntil>s.elapsed)
          parts.spell*=Math.max(0,1-stats.spellDamageTakenLessFromBlindedPct);
        // Acrobatics spell dodge avoids the spell portion entirely.
        if(stats.spellDodge&&random(s)<stats.spellDodge)parts.spell=0;
        // Impale on the player: stored layers add to this physical hit,
        // then the enemy may impale again (Readiness avoidance rolls in
        // inflictPlayerImpale).
        if(!physicalBlock){
          parts.attack+=consumePlayerImpales(s);
          const impaleChance=monsterModEffects(e).impaleChance+(stats.mapMods?.enemyImpaleChance||0);
          if(impaleChance>0)
            inflictPlayerImpale(s,stats,hitRaw,impaleChance,()=>random(s));
        }
        // Divine Shield tracks physical damage prevented from hits.
        if(stats.divineShield){
          const prevented=Math.max(0,hitRaw-parts.attack);
          if(prevented>0){s.divineShieldPrevented??=[];s.divineShieldPrevented.push({at:s.elapsed,amount:prevented});}
        }
        // Untiring tracks the same prevented physical damage over
        // a 10-second window (regen settles in tickRecovery).
        if(stats.untiringRegenPct){
          const prevented=Math.max(0,hitRaw-parts.attack);
          if(prevented>0){s.untiringPrevented??=[];s.untiringPrevented.push({at:s.elapsed,amount:prevented});}
        }
        // Wind Dancer keys off the previous attack hit, then this hit counts.
        if(stats.windDancer)parts.attack*=s.elapsed-(s.lastAttackHitAt??-10)<4?1.2:.8;
        s.lastAttackHitAt=s.elapsed;
        // Ghost Dance: lose a shroud when hit, recover energy shield.
        if(stats.ghostDance&&(s.ghostShrouds||0)>0){
          s.ghostShrouds--;
          s.barrier=Math.min(stats.barrierMax,s.barrier+stats.evasionRating*.03);
        }
        if(stats.physicalDamageTakenPct)parts.attack*=Math.max(0,1+stats.physicalDamageTakenPct);
        if(stats.elementalDamageTakenPct&&regionElement(s)!=='chaos')
          parts.spell*=Math.max(0,1+stats.elementalDamageTakenPct);
        let damage=parts.attack+parts.spell;
        damage = guardAbsorb(s, damage);
        processGuardExplosions(s,stats,recordDamage);
        // Bone Armour: the buff takes 70% of hit damage up to its
        // remaining pool.
        if(s.ascSys?.boneArmourUntil>s.elapsed&&s.ascSys.boneArmourLeft>0&&damage>0){
          const absorb=Math.min(s.ascSys.boneArmourLeft,damage*.7);
          s.ascSys.boneArmourLeft-=absorb;damage-=absorb;
        }
        if (stats.vaalPreventAllDamage) damage = 0;
        else if (damage > 0 && stats.vaalHitDamageTakenPct !== undefined) damage *= vaalHitMultiplier(s);
        if(playerShocked)damage*=1+playerAilmentEffect(stats,'shock');
        if(s.fortifyTimer>0&&!stats.fortifyNoInherentLess)damage*=1-s.fortifyStacks*.01;
        if(stats.saneLessPhysChaosPct)damage*=1-stats.saneLessPhysChaosPct*Math.min(1,(parts.attack+(stats.chaosShareOfSpell||0)*parts.spell)/Math.max(1,parts.attack+parts.spell));
        if(stats.playerPunished&&s.playerHp<=stats.fullLife*.5)damage*=1+stats.playerPunished;
        if(s.wardUntil>=s.elapsed)damage*=.2;
        damage*=Math.max(0,1-stats.lessDamageTaken)*(1+(stats.damageTakenPct||0))
          *(stats.clusterDamageTakenMoreFactor||1)
          *(1+(stats.curseImmune||s.curseRemovedEnemyStartedAt===e.startedAt?0:monsterModEffects(e).curseAura)*Math.max(0,1-Math.min(1,
            (stats.reducedCurseEffectOnPlayerPct||0)
            +(s.manaFlask?.remaining>0?stats.reducedCurseEffectOnPlayerDuringManaFlaskPct||0:0))));
        if(stats.sentinelShare&&s.ascSys?.sentinelHp>0){const share=Math.min(s.ascSys.sentinelHp,damage*stats.sentinelShare);s.ascSys.sentinelHp-=share;damage-=share;}
        // Mercenary's Lot: 8% of hit damage is taken from the Marked
        // Target's Life before you.
        if(stats.markedTargetDamageSharePct&&enemyMarked(s,e)&&e.hp>0){
          const share=Math.min(e.hp,damage*stats.markedTargetDamageSharePct);
          e.hp-=share;damage-=share;recordDamage(e,'direct',share);
        }
        // Fleeing monsters deal reduced damage (user-approved mapping;
        // the flee window also pauses their attack timer).
        if(e.fleeUntil>s.elapsed)damage*=.5;
        ascOnPlayerHit(s,stats,spellBlock||raw>0&&e.spell);
        if(stats.lessFromBlindedPct&&e.blindUntil>s.elapsed)damage*=1-stats.lessFromBlindedPct;
        if(stats.lessFromChilledPct&&e.chillTime>s.elapsed)damage*=1-stats.lessFromChilledPct;
        if(stats.lessDamageTakenTwoRarePct&&(e.rareCount||0)>=2)damage*=1-stats.lessDamageTakenTwoRarePct;
        if(stats.lessFromUnmarkedPct&&(e.packSize||1)>1)damage*=1-stats.lessFromUnmarkedPct*((e.packSize-1)/e.packSize);
        // Wise Oak: less damage taken of the lowest-resistance element
        // (spell portion carries the area element in this model).
        const wiseLess={fire:stats.wiseOakLessFire,cold:stats.wiseOakLessCold,lightning:stats.wiseOakLessLightning}[regionElement(s)]||0;
        if(wiseLess&&parts.spell>0)damage*=1-wiseLess*(parts.spell/Math.max(1,parts.attack+parts.spell));
        if(stats.fireDamageTakenFlatPerBurn&&regionElement(s)==='fire')
          damage=Math.max(0,damage-stats.fireDamageTakenFlatPerBurn);
        if(s.divinationBuff?.id==='lonely-warrior'&&s.divinationBuff.until>s.elapsed)
          s.playerHp=Math.min(stats.maxHp,s.playerHp+(stats.maxHp-s.playerHp)*.5);
        const mitigated=damage,hp=s.playerHp;
        s.lastHitBlocked=physicalBlock||spellBlock;s.lastHitSuppressed=suppressed;
        damage=takeHit(s,stats,damage);
        // Lioneye's Vision: enemy projectiles Pierce you and hit the
        // ally behind you with the same raw hit (ally mitigation).
        if(stats.enemyProjectilesPierceYou&&enemySource(e).projectileShare>0){
          const behind=s.allies.units.find(unit=>unit.hp>0&&unit.kind!=='totem');
          if(behind)woundAlly(s,stats,raw*enemySource(e).projectileShare,behind,recordDamage);
        }
        if(stats.progenesisFlask&&hp>s.playerHp&&s.playerHp>0){
          const deferred=(hp-s.playerHp)*.25;
          s.playerHp+=deferred;
          s.delayedLifeLoss??=[];
          const existing=s.delayedLifeLoss.find(x=>x.ticks===16);
          if(existing)existing.perTick+=deferred/16;
          else s.delayedLifeLoss.push({ticks:16,perTick:deferred/16});
          s.delayedLifeLoss.sort((a,b)=>a.ticks-b.ticks);
        }
        if(stats.wardNoBreakFlask)s.wardBrokenUntil=0;
        for(const slot of s.flasks||[]){
          if(!slot.flask||isTincture(slot.flask))continue;
          const onHit=flaskSelfMods(slot.flask).chargeOnHit;
          if(onHit>0)gainFlaskSlotCharges(s,slot,onHit,stats);
        }
        uniqueStatesOnHitTaken(s,stats,uniqueStatesCtx(s,stats,{crit,raw,
          physicalDamage:physicalBlock?0:parts.attack}));
        uniqueSystemsOnHitTaken(s,stats,{critical:crit,damage,elementalDamage:parts.spell},uniqueStatesCtx(s,stats));
        if(hp-s.playerHp>=stats.fullLife*.15){
          s.recent.savageHit=s.elapsed;
          // Hale Negator: lose all Spirit Charges on a Savage Hit,
          // recovering life/ES per charge lost.
          if(stats.loseSpiritChargesOnSavageHit&&s.playerHp>0){
            const lost=loseSpiritCharges(s);
            if(lost>0){
              s.playerHp=Math.min(lifeRecoveryLimit(s,stats),
                s.playerHp+stats.fullLife*(stats.spiritChargeLoseLifeRecoverPct||0)*lost);
              s.barrier=Math.min(stats.barrierMax,
                s.barrier+stats.barrierMax*(stats.spiritChargeLoseEsRecoverPct||0)*lost);
            }
          }
        }
        if (stats.arcticChillDuration && mitigated > 0) chillAttacker(e, stats, stats.arcticChillDuration);
        if(s.playerHp>0&&raw>0){
          // "Reflects X <type> Damage to Melee Attackers" fires on an
          // unblocked attack hit; "to Attackers on Block" on attack block.
          // Amounts are the rolled flat values, mitigated by the enemy's
          // own defences in that channel.
          let reflectedTotal=0;
          for(const type of ['physical','fire','cold','lightning','chaos']){
            const cap=type[0].toUpperCase()+type.slice(1);
            const amount=(physicalBlock?stats['reflectOnBlock'+cap+'Damage']:stats['melee'+cap+'Reflect'])||0;
            if(amount<=0||e.hp<=0)continue;
            const reflected=Math.min(e.hp,outgoing(s,e,amount,{[type]:1},undefined,stats));
            e.hp-=reflected;reflectedTotal+=reflected;
            recordDamage(e,'direct',reflected);
          }
          if(reflectedTotal)s.lastWound.reflected=reflectedTotal;
        }
        Object.assign(s.lastWound,{raw,mitigated,crit,physicalBlock,spellBlock});
        if(s.playerHp>0&&!physicalBlock&&mitigated>0)inflictPlayerBleeding(s,stats,raw,random);
        if(s.playerHp>0&&!spellBlock&&mitigated>0&&!(stats.cursedEnemyAilmentImmune&&enemyCursed(s,e)))inflictPlayerAilment(s,stats,raw,suppressed,random,{crit});
        if(monsterModEffects(e).blindOnHit&&mitigated>0&&s.playerHp>0&&!stats.blindImmune){
          const blindEffect=.2*(1+monsterModEffects(e).blindEffectPct);
          s.playerBlindEffect=Math.max(s.playerBlindUntil>s.elapsed?s.playerBlindEffect||.2:0,blindEffect);
          s.playerBlindUntil=Math.max(s.playerBlindUntil||0,s.elapsed+4);
        }
        { // Map-mod on-hit lines (3.19 pool): blind / poison / always
          // ignite / charge gain / charge stealing settle here.
          const mm=stats.mapMods;
          if(mm&&mitigated>0&&s.playerHp>0){
            if(mm.enemyBlind&&!physicalBlock&&!stats.blindImmune){
              s.playerBlindEffect=Math.max(s.playerBlindUntil>s.elapsed?s.playerBlindEffect||.2:0,.2);
              s.playerBlindUntil=Math.max(s.playerBlindUntil||0,s.elapsed+4);
            }
            if(mm.enemyPoison&&!stats.poisonImmune){
              const u=uniqueStates(s);
              if(!(stats.poisonImmuneAtStacks&&u.poisons.length>=stats.poisonImmuneAtStacks))
                u.poisons.push({rate:raw*.3*(1-(stats.chaosResistance||0)),
                  remaining:2*Math.max(0,1-(stats.poisonDurationTakenLessPct||0))});
            }
            if(mm.enemyAlwaysIgnite&&s.playerAilments&&!stats.igniteImmune){
              const rate=raw*.25*.9*(1-(stats.fireResistance||0));
              if(rate>=(s.playerAilments.rate||0))s.playerAilments.rate=rate;
              s.playerAilments.ignite=Math.max(s.playerAilments.ignite||0,
                4*Math.max(0,1+(stats.igniteDurationTakenPct||0)));
            }
            if(e.mapChargeGain)for(const kind of ['frenzy','power','endurance'])
              if(e.mapChargeGain[kind])
                e.mapCharges[kind]=Math.min(3,(e.mapCharges[kind]||0)+1);
            if(mm.stealCharges&&s.charges?.enabled)
              for(const kind of ['frenzy','power','endurance'])
                if(s.charges.stacks[kind]?.length)s.charges.stacks[kind].pop();
          }
        }
        // B7 hit-taken ailment lines: Brine Crown chilled ground, Xoph's
        // Blood ash, Mokou's Embrace / Call of the Void self-ailments,
        // Replica Red Trail poison from spell hits.
        if(mitigated>0&&e.hp>0){
          if(stats.chilledGroundOnHitTakenChance&&!physicalBlock
              &&random(s)<stats.chilledGroundOnHitTakenChance){
            e.chill=Math.max(e.chill||0,monsterAilmentMagnitude(e,'chill',.1,stats.nonDamagingAilmentEffect
              +(stats.chillEffectPct||0)+(stats.chilledGroundEffectPct||0),.3));
            e.chillTime=Math.max(e.chillTime||0,4);
            s.recent.chillEnemy=s.elapsed;
          }
          if(stats.ashOnHitTaken)e.ashUntil=s.elapsed+4;
          if(stats.ashOnHitTakenChance&&random(s)<stats.ashOnHitTakenChance)
            e.ashUntil=s.elapsed+4;
          if(stats.selfIgniteOnHitTaken&&s.playerAilments&&!stats.igniteImmune){
            const rate=raw*.25*.9;
            if(rate>=(s.playerAilments.rate||0))s.playerAilments.rate=rate;
            s.playerAilments.ignite=Math.max(s.playerAilments.ignite||0,4*Math.max(0,1+(stats.igniteDurationTakenPct||0)));
            if(s.recent)s.recent.playerignite=s.elapsed;
          }
          if(stats.selfChillOnHitTaken&&s.playerAilments&&!stats.chillImmune){
            s.playerAilments.chill=Math.max(s.playerAilments.chill||0,2);
            if(s.recent)s.recent.playerchill=s.elapsed;
          }
          if(stats.poisonSelfOnSpellHitChance&&!spellBlock&&!stats.poisonImmune
              &&random(s)<stats.poisonSelfOnSpellHitChance){
            const u=uniqueStates(s);
            if(!(stats.poisonImmuneAtStacks&&u.poisons.length>=stats.poisonImmuneAtStacks))
              u.poisons.push({rate:raw*.3,
                remaining:2*Math.max(0,1-(stats.poisonDurationTakenLessPct||0))});
          }
        }
        {const fx=monsterModEffects(e);
         // Sin Trek: enemies cannot leech life from you.
         // "Enemies Cannot Leech Life From you" passive.
         if(fx.leech&&mitigated>0&&e.hp>0&&!stats.lifeLeechProtect&&!stats.enemiesCannotLeechYou)
           monsterLeechOnHit(e,mitigated,s.elapsed);}
        if(!s.playerHp){
          meter.death={enemy:e.name||'未知敌人',area:currentArea(s).name,at:s.elapsed,heavy,raw,mitigated,hp,absorbed:s.lastWound.absorbed,diverted:s.lastWound.diverted};
        }
        // Mark of the Elder/Shaper: cannot be stunned by attacks /
        // spells with the matching influence on the opposite ring.
        // Only the non-immune portion of the hit can stun.
        // Spellbreaker: 50% chance for energy shield recharge to
        // start when you suppress spell damage.
        if(suppressed&&stats.suppressEsRechargeChance
            &&random(s)<stats.suppressEsRechargeChance)
          s.lastDamageAt=s.elapsed-(stats.chargeDelay||0);
        const stunShare=(parts.attack+parts.spell)>0
          ?((stats.cannotBeStunnedByAttacks?0:parts.attack)
            +(stats.cannotBeStunnedBySpells?0:parts.spell))/(parts.attack+parts.spell)
          :1;
        // Painforged: hits you block cannot stun you. Blocked
        // portions already deal no damage unless blockEffect lets
        // part through (Glancing Blows); that part cannot stun.
        const stunBase=stats.stunThresholdFromEs&&stats.barrierMax>0?stats.barrierMax*.5:stats.maxHp;
        const blockedStunShare=stats.blockedHitNoStun&&(parts.attack+parts.spell)>0
          ?((physicalBlock?0:parts.attack)+(spellBlock?0:parts.spell))
            /(parts.attack+parts.spell):1;
        const stunChance=suppressed&&stats.suppressNoStun?0:2*damage*stunShare*blockedStunShare/(stunBase*Math.max(.1,1+stats.stunThresholdPct));
        const castingAvoidance=casting?Math.min(1,stats.castingStunAvoidance||0):0;
        if((physicalBlock||spellBlock)
          &&2*hitRaw/(stunBase*Math.max(.1,1+stats.stunThresholdPct))>=.2)
          s.blockedStunningHitAt=s.elapsed;
        if(!stats.unwaveringStance&&!stats.cannotBeStunned&&!stats.stunImmune&&!stats.pantheonStunImmune&&!(s.corundumStunImmuneUntil>s.elapsed)&&stunChance>=.2&&random(s)<Math.min(1,stunChance)*(1-stats.stunAvoidance)){
          s.stunTimer=.35/(1+stats.stunRecovery);s.recentStunAt=s.elapsed;
          if(stats.corundumStunImmuneAfterStun)s.corundumStunImmuneUntil=Math.max(s.corundumStunImmuneUntil||0,s.elapsed+4);
          if(stats.bloodnotchRecoverPct)s.playerHp=Math.min(lifeRecoveryLimit(s,stats),s.playerHp+damage*stats.bloodnotchRecoverPct);
          if(castingAvoidance>0&&random(s)<castingAvoidance)s.recent.uninterruptedCast=s.elapsed;
          else delete s.recent.uninterruptedCast;
          // Cast when Stunned rolls per linked spell on being stunned.
          if(s.playerHp>0)fireTrigger(s,'stun',recordDamage);
        }
        // Cast when Damage Taken accumulates hit damage actually taken
        // (after mitigation/block); damage over time never counts.
        if(s.playerHp>0&&damage>0)fireTrigger(s,'damageTaken',recordDamage,damage);
        if(s.playerHp>0&&damage>0)fireUniqueSkillEvent(s,'hitTaken',stats,uniqueSkillHelpers(s,stats,recordDamage),{amount:damage});
      }
      if(s.playerHp<=0){defeat(s);stats=getStats(s);}
      else if(e.hp<=0&&killEnemy(s,stats)){stats=getStats(s);support=supportBonuses(s,stats);}
    }
  }
}
function outcome(ok,message){return {ok,message};}
// Gear/gem changes drive the skill projection (2026-12-30): removing
// the gem's gear cancels auto-cast, gear carrying another gem replaces
// the skill. There is no fallback skill to announce instead.
function skillChangeNote(s,previousSkillId,goneText='原技能随装备卸下，自动释放已取消。'){
  if(previousSkillId===s.skillId)return '';
  if(!s.skillId)return ' '+goneText;
  return previousSkillId?` 主技能已替换为${skillFor(s).name}。`
    :` 主技能已切换为${skillFor(s).name}。`;
}
// Read-only equip checks shared by the real action and hover preview.
// Keep their rejection order and messages identical.
function equipmentSwapPlan(s,id,preferredSlot){
  const found=locateItem(s,id,{containers:['bag']});
  if(!found||found.source!=='inventory')return outcome(false,'找不到这件装备。');
  const {index,item}=found;
  try{validateSockets(item);validateGemInstances(s);}catch(error){return outcome(false,error.message);}
  const slot=equipmentTarget(s,item,preferredSlot);
  const alternate=slot==='offhand'&&item.slot==='weapon'||isRingSlot(slot)&&isRingSlot(item.slot);
  if(!SLOTS.some(s=>s.id===slot)||slot!==item.slot&&!alternate)return outcome(false,'这件装备不能放入该槽位。');
  if(slot==='offhand'&&!compatibleHands(s.equipment.weapon,item))return outcome(false,
    baseDefinition(s.equipment.weapon)?.twoHanded&&baseDefinition(item)?.type==='Shield'
      ?`当前主手是双手武器（${s.equipment.weapon.baseName}），不能配盾牌；换单手武器或空手才能装备盾牌。`
      :'箭袋需要弓，盾牌需要空手或单手武器。双持需要两把单手武器，法杖只能与法杖搭配。');
  const removeOffhand=slot==='weapon'&&!compatibleHands(item,s.equipment.offhand);
  if(removeOffhand&&s.equipment.weapon&&s.inventory.length>=effectiveBagLimit({
    gridPages:s.gridPages,inventoryLimit:s.inventoryLimit,
  }))return outcome(false,'更换主手需要同时卸下副手，请先腾出一个位置。');
  const requirements=wearRequirements(s,item,slot);
  if(!requirements.ok)return outcome(false,requirements.message);
  return {ok:true,index,item,slot,removeOffhand};
}
// Swap preview for hover/detail warnings only: whether the equip works,
// which skill it leaves active, and which supports fall off. It does not
// settle resources or mechanics. Only the emptied-slot requirement
// panel is needed; a warmed grid already cached that panel.
// Hover preview must not deep-clone the whole state (full bag+stash
// made every hover cost >100ms). Equip only mutates the inventory
// array, equipment table, candidate/old/offhand items and the skill
// projection, plus the small combat runtime used by full-stat previews.
function previewClone(s,item,slot){
  const cloneItem=i=>i?{...i,pos:i.pos?{...i.pos}:i.pos}:i;
  const candidate=cloneItem(item);
  const equipment={...s.equipment};
  const target=slot||equipmentTarget(s,item);
  for(const key of Object.keys(equipment))
    if(equipment[key]&&(key===target||key==='offhand'))
      equipment[key]=cloneItem(equipment[key]);
  const inventory=s.inventory.map(i=>i.id===item?.id?candidate:i);
  // syncSkillProjection rewrites the gems/gemQuality projection in
  // place; sharing it would leak the preview skill into the real state.
  const gems=s.gems?Object.fromEntries(Object.entries(s.gems)
    .map(([id,entry])=>[id,{...entry}])):s.gems;
  const runtime={};
  for(const key of ['allies','enemy','charges','rage','manaFlask','leech',
    'gemRuntime','uniqueSystems','pobActiveSkillState','deployments'])runtime[key]=structuredClone(s[key]);
  return {...s,...runtime,inventory,equipment,supports:[...(s.supports||[])],
    gems,gemQuality:s.gemQuality?{...s.gemQuality}:s.gemQuality,
    log:[...(s.log||[])]};
}
export function previewSwap(s,item,slot){
  const plan=equipmentSwapPlan(s,item?.id,slot);
  if(!plan.ok)return {ok:false,reason:plan.message,skillId:s.skillId,removed:[]};
  const equipment={...s.equipment,[plan.slot]:plan.item};
  if(plan.removeOffhand)equipment.offhand=null;
  const active=activeGemContexts({...s,equipment})[0];
  const supports=active?.supportInstances.filter(member=>!member.sourceKind)
    .map(member=>member.definition.id)||[];
  return {ok:true,reason:'',skillId:active?.definition.id??null,
    removed:s.supports.filter(id=>!supports.includes(id))};
}
// Explicit full-stat preview for callers that really need the numbers.
export function previewEquipment(s,item,slot){
  const preview=previewClone(s,item,slot);
  const result=perform(preview,'equip',{id:item?.id,slot});
  return result.ok?getStats(preview):null;
}
// One crafting-transaction finish: touched item leaves filter
// sweep-sell scope and its cached loot value is dropped. Every
// crafting entrance (currency/bench/unveil/double-corrupt/league)
// finishes through here so none can forget either half.
function finishCraft(s,item,result,{rename=false}={}){
  if(result?.ok&&item){item.drop=false;lootValues.delete(item);
    if(rename)nameItem(item);
    addLog(s,'craft',`${item.name}：${result.message}`);}
  return result;
}
export function craftPreflight(s,item,id,isMap=false,donorId){
  const currency=CURRENCIES.find(c=>c.id===id);
  if(!currency)return '未知通货。';
  if(!currency.targets.includes(isMap?'map':'gear'))return '该通货不能用于此目标。';
  if(item.mirrored)return '镜像副本无法加工。';
  if(id==='blessed'&&!hasEldritch(item)&&!(item.uniqueId?pobUniqueDefinition(item).lines.some(l=>l.implicit&&l.ranges.length):item.implicits?.length))return '此基底没有可重随机的隐式词缀。';
  if(item.corrupted&&!id.startsWith('tainted-'))return '腐化物品只能使用相符的污秽通货。';
  if(!isMap&&item.rarity==='unique'&&!['ancient','divine','blessed','whetstone','armourer','vaal','sacred','tainted-whetstone','tainted-armourer','jeweller','fusing','chromatic','tainted-jeweller','tainted-fusing','tainted-chromatic'].includes(id))return '该通货不能用于传奇装备。';
  const extraError=extraCraftError(s,item,id,isMap,donorId);if(extraError)return extraError;
  if(!isMap&&lockedSide(item)&&id==='dominance')return '已有前缀/后缀无法变更的工艺锁定，先移除工艺词缀再使用。';
  const count=()=>isMap?item.mods.length:item.uniqueId?pobUniqueDefinition(item).lines.filter(l=>!l.implicit&&l.ranges.length).length:affixes(item).length;
  if(isMap&&['blessed','whetstone','armourer'].includes(id)||!isMap&&id==='chisel')return '该通货不能用于此类物品。';
  if(['transmute','alchemy'].includes(id)&&item.rarity!=='normal')return '蜕变石和点金石只能用于普通物品。';
  if(['alteration','augment','regal'].includes(id)&&item.rarity!=='magic')return '该通货需要魔法物品。';
  if(['chaos','exalt'].includes(id)&&item.rarity!=='rare')return '该通货需要稀有物品。';
  if(id==='augment'&&count()>=2||id==='exalt'&&count()>=6)return '词缀已满。';
  if(isMap&&['augment','exalt','regal'].includes(id)
      &&!mapModOptions(item,id==='regal'?{prefix:3,suffix:3}:undefined).length)
    return '没有符合前后缀上限与互斥条件的可用地图词缀。';
  if(!isMap&&['augment','exalt','regal'].includes(id)){
    const used=usedAffixGroups([...item.prefixes,...item.suffixes]),locked=lockedSide(item);
    const available=['prefixes','suffixes'].some(side=>side!==locked&&item[side].length<(id==='augment'?1:3)&&pobModsForItem(item,side,used).length);
    if(!available)return '没有符合部位、物等和互斥条件的可用词缀。';
  }
  if(!isMap&&id==='annul'&&lockedSide(item)){
    const other=item[lockedSide(item)==='prefixes'?'suffixes':'prefixes'];
    if(!other.some(a=>!a.fractured))return '未锁定的一侧没有可移除词缀。';
  }
  if(['annul','divine'].includes(id)&&count()===0||id==='scour'&&item.rarity==='normal')return '没有可加工的额外词缀。';
  if(id==='whetstone'&&item.slot!=='weapon'||id==='armourer'&&!['armor','evasionRating','energyShield','ward'].some(key=>item.base[key]>0))return '磨刀石用于武器，护甲片用于具有护甲、闪避值、能量护盾或结界的防具。';
  if(INFLUENCE_EXALTS.includes(id)){
    const candidate=influenceOptions(item,id).length;
    if(!candidate)return '当前部位、物等和现有词缀没有可添加的势力词缀。';
  }
  if(['whetstone','armourer','chisel'].includes(id)&&(item.quality||0)>=20)return '品质已经达到 20%。';
  if(!isMap&&!item.uniqueId&&['annul','divine'].includes(id)&&![...item.prefixes,...item.suffixes].some(a=>!a.fractured))return '没有可改变的词缀。';
  if(['blessed','whetstone','armourer'].includes(id)&&isMap)return '该通货不能用于地图。';
  if(!(currencyBalance(s,id)>0))return '通货不足。通货由击杀掉落，远征也可补充。';
  return null;
}
function craftItem(s,item,id,isMap,donorId){
  const currency=CURRENCIES.find(c=>c.id===id),preflight=craftPreflight(s,item,id,isMap,donorId);
  if(preflight)return outcome(false,preflight);
  spendCurrency(s,id,1);item.drop=false;lootValues.delete(item);
  // Meta lock: the locked side cannot gain, lose or reroll affixes; the lock
  // affix itself sits on the other side and is consumed by rerolls.
  const locked=isMap?null:lockedSide(item);
  const add=()=>{
    if(isMap){addMapMod(s,item);return;}
    const cap=item.rarity==='magic'?1:3;
    if(item.prefixes.length>=cap&&item.suffixes.length>=cap)return;
    const used=usedAffixGroups([...item.prefixes,...item.suffixes]);
    const canAddPrefix=locked!=='prefixes'&&item.prefixes.length<cap&&pobModsForItem(item,'prefixes',used).length>0;
    const canAddSuffix=locked!=='suffixes'&&item.suffixes.length<cap&&pobModsForItem(item,'suffixes',used).length>0;
    if(!canAddPrefix&&!canAddSuffix)return;
    const pre=canAddPrefix&&(!canAddSuffix||random(s)<.5);
    const affix=rollPobMod(item,pre?'prefixes':'suffixes',()=>random(s),used);
    if(affix)(pre?item.prefixes:item.suffixes).push(affix);
  };
  const rerollUnlocked=(rarity)=>{
    reforgeUnlockedAffixes(s,item,locked,rarity);
    nameItem(item);
  };
  if(['transmute','alteration'].includes(id)){
    if(isMap)rollMap(s,item,'magic');
    else if(locked)rerollUnlocked('magic');
    else{item.rarity='magic';rollMagic(s,item);}
  }
  if(['alchemy','chaos'].includes(id)){if(isMap)rollMap(s,item,'rare');else if(locked)rerollUnlocked('rare');else{item.rarity='rare';rollRare(s,item);}}
  if(['augment','exalt'].includes(id))add();
  if(id==='regal'){item.rarity='rare';add();}
  if(id==='scour'){
    if(isMap)rollMap(s,item,'normal');
    else if(locked){const other=locked==='prefixes'?'suffixes':'prefixes';
      item[other]=item[other].filter(a=>a.fractured);
      item.rarity=affixes(item).length>1||item[locked].length>1?'rare':affixes(item).length?'magic':'normal';nameItem(item);}
    else{item.rarity='normal';fillAffixes(s,item,0,0,[],false);if(item.prefixes.length||item.suffixes.length)item.rarity='magic';}
  }
  if(id==='annul'){
    if(isMap)item.mods.splice(Math.floor(random(s)*item.mods.length),1);
    else{const pool=locked?item[locked==='prefixes'?'suffixes':'prefixes']:affixes(item);
      const options=pool.filter(a=>!a.fractured),a=pick(s,options),list=item.prefixes.includes(a)?item.prefixes:item.suffixes;list.splice(list.indexOf(a),1);}
  }
  if(id==='divine'){
    if(isMap)for(const m of item.mods)m.values=rollMapModValues(mapModDef(m.id),()=>random(s));
    else if(item.uniqueId)rerollPobUnique(item,()=>random(s));
    else for(const a of affixes(item))if(!a.fractured)Object.assign(a,rerollPobMod(item,a,()=>random(s)));
  }
  if(id==='blessed'){
    if(hasEldritch(item))rerollEldritchValues(item,()=>random(s));
    else if(item.uniqueId)rerollPobUnique(item,()=>random(s),true);
    else setImplicits(item,rollImplicits(baseDefinition(item),()=>random(s)));
  }
  if(['whetstone','armourer','chisel'].includes(id))item.quality=Math.min(20,(item.quality||0)+(item.rarity==='normal'?5:item.rarity==='magic'?2:1));
  const specialMessage=applyExtraCraft(s,item,id,isMap,{rollRare,rollMagic,fillAffixes,rollAffix,add,addInfluence,rollMap,addMapMod,generateItem,zones:ZONES,donorId});
  if(!isMap)nameItem(item);
  addLog(s,'craft',`${currency.name}加工了${item.name}。${specialMessage||''}`);
  return outcome(true,specialMessage||`${currency.name}生效。${id==='divine'?'词缀种类与阶级保留，数值可能变好或变差。':id==='annul'?'已随机移除一条词缀。':'品质与基底身份保留。'}`);
}
const inventoryOnlyActions=new Set(['grid-move','stash-put','stash-take']);
export function perform(s,type,p={}){
  // Actions may mutate panel inputs in place. Build changes drop the
  // resulting panels before the next render; unrelated actions keep
  // the conservative before/after invalidation.
  // Equipped content is fingerprinted even when callers mutate it in
  // place (held items do this). Equip/unequip can reuse the verified
  // before panel and requirement panels; only their result is dropped.
  const inventoryOnly=inventoryOnlyActions.has(type);
  if(!inventoryOnly&&type!=='equip'&&type!=='unequip'){
    statsCache.delete(s);requirementStatsCache.delete(s);
  }
  try{return performAction(s,type,p);}
  finally{if(!inventoryOnly){statsCache.delete(s);requirementStatsCache.delete(s);}}
}
function performAction(s,type,p={}){
  if(type==='strategy'){
    if(!validStrategy(p))return outcome(false,'策略无效：最多 8 条，资源 1–100%，阶段 1–3。');
    s.strategy.enabled=p.enabled;s.strategy.rules=structuredClone(p.rules);
    return outcome(true,p.enabled?'自动策略已启用。':'规则已保存，自动策略关闭。');
  }
  if(Object.hasOwn(TACTICS,type)){
    if(!s.running||s.recovery||!s.equipment.weapon)return outcome(false,'探索中才能使用战术。');
    const tactic=TACTICS[type];
    if(s[type+'ReadyAt']>s.elapsed)return outcome(false,`${tactic.name}尚未冷却。`);
    const stats=getStats(s);
    const duration=tactic.duration*(1+(type==='ward'?(stats.guardDurationPct||0):0));
    const skillRecovery=type==='ward'?(stats.guardCooldownRecovery||0):0;
    const delay=tactic.delay/(1+(stats.globalCooldownRecovery||0)+skillRecovery);
    const cast={at:s.elapsed,duration,delay};
    if(type==='ward')s.guardCast=cast;else s.flareCast=cast;
    s[type+'ReadyAt']=s.elapsed+delay;
    s[type+'Until']=s.elapsed+duration;
    // Judge the input against the warning the player actually saw. A later
    // stun or chill must not invalidate a correct response to this swing.
    if(type==='ward'&&s.enemy){const intent=tacticState(s);s.enemy.parry=intent.heavy&&intent.danger;}
    return outcome(true,`${tactic.name} · ${tactic.description}，持续 ${round(duration)} 秒。`);
  }
  if(s.expedition?.run){
    if(['map-start','rift','zone'].includes(type))return outcome(false,'请先结束当前远征。');
    if(s.expedition.run.camp&&type==='toggle')return outcome(false,'已抵达营地，请选择下一站，或撤回领取战利品。');
  }
  // Moving bag/stash contents never consumes a character panel.
  const beforeStats=inventoryOnlyActions.has(type)?null:getStats(s);
  const beforeHp=beforeStats?.maxHp;
  let res;
  switch(type){
    case 'rune':{
      return outcome(false,'符阵由当前有效来源自动运行。');
    }
    case 'ally':{
      if(p.id==='spectre')return selectSpectre(s,p.spectreId,beforeStats);
      if(p.id==='recall')return allyAction(s,p.id,beforeStats);
      return outcome(false,'召唤物与图腾由当前有效来源自动部署。');
    }
    case 'gem-socket':case 'gem-unsocket':{
      // One socket logic everywhere (PoE-style): target by itemId so
      // equipped, bag and stash equipment all socket/unsocket the
      // same; slot remains for the skill-tab paper doll.
      const item=p.itemId
        ?[...Object.values(s.equipment||{}),...(s.inventory||[]),...(s.stash||[])]
          .find(candidate=>candidate?.id===p.itemId)
        :s.equipment?.[p.slot];
      if(!item)return outcome(false,p.itemId?'找不到这件装备。':'该部位没有装备。');
      if(!Number.isSafeInteger(p.index)||p.index<0||p.index>=item.sockets?.colors?.length)return outcome(false,'插槽位置无效。');
      const previousSkillId=s.skillId;
      const result=type==='gem-socket'
        ?socketGemInstance(s,{itemId:item.id,socketIndex:p.index,instanceId:p.id})
        :unsocketGemInstance(s,{itemId:item.id,socketIndex:p.index});
      if(!result.ok)return outcome(false,result.message);
      item.drop=false; // 镶/卸宝石算动过，补卖不再碰（卸下后尤其）
      syncSkillProjection(s);
      // Socketing a gem whose requirement is not met yet (e.g. Fire Trap
      // at character level 9) pauses the main skill — say so immediately
      // instead of leaving the player wondering why nothing is thrown.
      let pauseNote=skillChangeNote(s,previousSkillId,
        '原技能石已卸下，自动释放已取消。');
      if(type==='gem-socket'){
        const context=activeGemContexts(s).find(entry=>entry.instance.id===p.id);
        const layout=context?statsForGemContext(s,context).stats.gemLayout:null;
        if(layout&&!layout.mainActive&&layout.mainReason)
          pauseNote=` 该技能暂停：${layout.mainReason}，满足前不施放。`;
      }
      res=outcome(true,result.message+pauseNote);break;
    }
    case 'gem-stance':{
      const status = beforeStats.persistentSkillStatus[p.instanceId];
      if (!status?.active || !status.stanceCooldown) return outcome(false, '需要已生效的姿态技能石。');
      if (s.stanceReadyAt > s.elapsed) return outcome(false, '姿态切换冷却中。');
      s.stance = s.stance === 'blood' ? 'sand' : 'blood';
      s.recent.stanceChange = s.elapsed;
      s.stanceReadyAt = s.elapsed + status.stanceCooldown;
      res = outcome(true, s.stance === 'blood' ? '已进入血姿态。' : '已进入沙姿态。');
      break;
    }
    case 'gem-reservation':{
      if(!['mana','life','none'].includes(p.pool))return outcome(false,'持续技能石保留方式无效。');
      const member=equippedGemGroups(s).flatMap(group=>group.persistent)
        .find(entry=>entry.instance?.id===p.instanceId&&
          POB_PERSISTENT_EFFECT_GEMS.some(gem=>gem.id===entry.definition?.id));
      if(!member)return outcome(false,'找不到已装备的持续技能石实例。');
      const runtime=gemRuntimeFor(s,member.instance.id);
      runtime.reservationPool=p.pool;
      if (p.pool === 'none') {
        s.deployments.instances = s.deployments.instances.filter(instance => instance.sourceId !== p.instanceId);
      }
      const status=getStats(s).persistentSkillStatus[member.instance.id];
      const poolName=p.pool==='mana'?'魔力':'生命';
      const message=p.pool === 'none' ? member.definition.name + ' 已停用。' : member.definition.name+' 改为'+poolName+'保留'+
        (status?.pauseReason?' · '+status.pauseReason:status?.active?' · 正在生效':' · 正在尝试保留');
      res=outcome(true,message);
      break;
    }
    case 'legend':res=claimLegend(s,p,generateItem);break;
    case 'hunt':return startHunt(s,p.id);
    case 'hunt-claim':return claimHunt(s,p.id,generateItem,ZONES[huntFor(p.id)?.zone]?.level);
    case 'jewel':res=setJewel(s,p.branch,p.id);if(!res.ok)return res;break;
    case 'abyss-jewel':res=setAbyssJewel(s,p.id,p.index,p.jewelId??null,()=>random(s));if(!res.ok)return res;
      {const item=[...Object.values(s.equipment||{}),...(s.inventory||[]),...(s.stash||[])]
        .find(candidate=>candidate?.id===p.id);if(item)item.drop=false;}break;
    case 'cluster':res=toggleClusterNode(s,p.branch,p.index,passivePoints(s));if(!res.ok)return res;break;
    case 'jewel-craft':{
      const cost=['transmute','alteration','augment','regal','alchemy','chaos','exalt','annul','scour','divine','vaal'].includes(p.currency)?p.currency:null;
      if(!cost||currencyBalance(s,cost)<1)return outcome(false,'通货不足。');
      res=craftJewel(s,p.id,p.currency,()=>random(s));if(!res.ok)return res;spendCurrency(s,cost,1);break;
    }
    case 'expedition':res=expeditionAction(s,p);if(res.ok){s.retreat=null;s.failedEncounter=false;soulRipperLoseCharges(s);}break;
    case 'toggle':if(!s.running&&!s.equipment.weapon)return outcome(false,'请先装备武器，再踏入荒野。');s.running=!s.running;res=outcome(true,s.running?'自动战斗已开启。':s.enemy?'战斗暂停，当前遭遇和冷却保留。':'战斗已暂停。');break;
    case 'autoAdvance':s.autoAdvance=!s.autoAdvance;return outcome(true,s.autoAdvance?'进入下一区域的全额经验等级后，击败首领自动推进。':'将留在当前区域挂机。');
    case 'damageFloatMode':{const mode=['independent','merged','hidden'].includes(p.mode)?p.mode:null;if(!mode)return outcome(false,'伤害数字模式无效。');s.damageFloatMode=mode;return outcome(true,{independent:'伤害数字独立显示：每次伤害各飘一个数字。',merged:'伤害数字合并简化：同拍伤害合成一个数字。',hidden:'伤害数字已隐藏。'}[mode]);}
    case 'lootFilter':{
      if(p.action==='import'){
        const text=String(p.text||'');
        if(text.length>2000000)return outcome(false,'过滤器文本过大。');
        const parsed=parseLootFilter(text);
        if(!parsed.blocks.length)return outcome(false,'未解析到任何 Show/Hide 规则，未启用。');
        // 应用编辑框：与某档内置原文一字不差=内置原版（只存 id）；
        // 改过/自定义=命名存入玩家过滤器库并启用（弹窗输名走 name，
        // 未给名时按来源自动命名），内置原文永不覆盖。
        const exact=LOOT_FILTER_PRESETS.find(entry=>entry.text===text);
        const r=parsed.report;
        if(exact){
          s.lootFilter={enabled:true,text:'',preset:exact.id,copyOf:null,
            customId:null,name:null,parsed,report:r};
          const swept=sweepAutoSellFilter(s);
          return outcome(true,`已启用内置过滤器 ${LOOT_FILTER_PRESET_SOURCE.name} v${LOOT_FILTER_PRESET_SOURCE.version}（${LOOT_FILTER_PRESET_SOURCE.gameVersion}）${exact.label}：${r.blocks} 条规则（Show ${r.show} / Hide ${r.hide}）${swept?`，已补卖行囊中 ${swept} 件`:''}，`+
            (r.unsupported.length?`不支持的条件 ${r.unsupported.map(u=>u.name).join('、')} 所在 ${r.unsupportedBlocks} 个块按不命中处理。`:'全部条件支持。'));
        }
        const origin=p.copyOf!==undefined?p.copyOf
          :(s.lootFilter?.preset||s.lootFilter?.copyOf||null);
        const copyOf=origin&&lootFilterPreset(origin)?origin:null;
        const library=lootFilterLibraryOf(s);
        const editing=p.customId?library.find(entry=>entry.id===p.customId):null;
        if(p.customId&&!editing)return outcome(false,'要编辑的玩家过滤器不存在。');
        let name;
        if(p.name!==undefined){
          name=cleanLootFilterName(p.name);
          if(!name)return outcome(false,'过滤器名字不能为空（最多 40 字）。');
          if(library.some(entry=>entry.name===name&&entry.id!==editing?.id))
            return outcome(false,`已有同名过滤器「${name}」，换个名字。`);
        }else{
          name=editing?.name||uniqueLootFilterName(s,copyOf
            ?`${lootFilterPreset(copyOf).label}副本`:'导入过滤器');
        }
        let entry=editing;
        if(entry){entry.name=name;entry.text=text;entry.copyOf=copyOf;}
        else{
          if(library.length>=50)return outcome(false,'玩家过滤器已存满 50 个，先删除不用的。');
          entry={id:allocateEntityId(s,'filter'),name,text,copyOf};
          library.push(entry);
        }
        s.lootFilter={enabled:true,text,preset:null,copyOf,
          customId:entry.id,name:entry.name,parsed,report:r};
        const swept=sweepAutoSellFilter(s);
        const label=copyOf?`已保存为「${entry.name}」并启用（源自内置 ${lootFilterPreset(copyOf).label}，内置未覆盖）`
          :`已保存为「${entry.name}」并启用`;
        return outcome(true,`${label}：${r.blocks} 条规则（Show ${r.show} / Hide ${r.hide}）${swept?`，已补卖行囊中 ${swept} 件`:''}，`+
          (r.unsupported.length?`不支持的条件 ${r.unsupported.map(u=>u.name).join('、')} 所在 ${r.unsupportedBlocks} 个块按不命中处理。`:'全部条件支持。'));
      }
      if(p.action==='preset'){
        const preset=lootFilterPreset(p.preset);
        if(!preset)return outcome(false,'无效的内置过滤器预设。');
        const parsed=parseLootFilter(preset.text);
        s.lootFilter={enabled:true,text:'',preset:preset.id,copyOf:null,
          customId:null,name:null,parsed,report:parsed.report};
        const r=parsed.report,swept=sweepAutoSellFilter(s);
        return outcome(true,`已启用内置过滤器 ${LOOT_FILTER_PRESET_SOURCE.name} v${LOOT_FILTER_PRESET_SOURCE.version}（${LOOT_FILTER_PRESET_SOURCE.gameVersion}）${preset.label}：${r.blocks} 条规则（Show ${r.show} / Hide ${r.hide}）${swept?`，已补卖行囊中 ${swept} 件`:''}。`);
      }
      if(p.action==='select-custom'){
        const entry=lootFilterLibraryOf(s).find(item=>item.id===p.id);
        if(!entry)return outcome(false,'玩家过滤器不存在。');
        const parsed=parseLootFilter(entry.text);
        if(!parsed.blocks.length)return outcome(false,'该过滤器没有可用规则。');
        s.lootFilter={enabled:true,text:entry.text,preset:null,
          copyOf:entry.copyOf||null,customId:entry.id,name:entry.name,
          parsed,report:parsed.report};
        const r=parsed.report,swept=sweepAutoSellFilter(s);
        return outcome(true,`已启用玩家过滤器「${entry.name}」：${r.blocks} 条规则（Show ${r.show} / Hide ${r.hide}）${swept?`，已补卖行囊中 ${swept} 件`:''}。`);
      }
      if(p.action==='delete-custom'){
        const library=lootFilterLibraryOf(s);
        const index=library.findIndex(item=>item.id===p.id);
        if(index<0)return outcome(false,'玩家过滤器不存在。');
        const [entry]=library.splice(index,1);
        if(s.lootFilter?.customId===entry.id)
          s.lootFilter={enabled:false,text:'',preset:null,copyOf:null,
            customId:null,name:null,parsed:null,report:undefined};
        return outcome(true,`已删除玩家过滤器「${entry.name}」。`);
      }
      if(p.action==='toggle'){
        if(!s.lootFilter?.parsed)return outcome(false,'尚未导入过滤器。');
        s.lootFilter.enabled=p.enabled!==undefined?!!p.enabled:!s.lootFilter.enabled;
        const swept=s.lootFilter.enabled?sweepAutoSellFilter(s):0;
        return outcome(true,s.lootFilter.enabled?`过滤器自动出售已启用${swept?`，已补卖行囊中 ${swept} 件`:''}。`:'过滤器自动出售已停用，掉落全保留。');
      }
      if(p.action==='protect'){
        s.filterProtect=p.enabled!==undefined?!!p.enabled:!s.filterProtect;
        // 关保护时补卖存量：此前被 T2 保护拦下的 Hide 传奇与启用
        // 过滤器同口径清掉，不等下一件掉落才卖。开保护不补卖。
        const swept=!s.filterProtect?sweepAutoSellFilter(s):0;
        return outcome(true,s.filterProtect?`已开启保护：T${s.filterProtectTier} 以上传奇不自动卖。`
          :`已关闭传奇保护，过滤器可卖任意档位${swept?`，已补卖行囊中 ${swept} 件`:''}。`);
      }
      return outcome(false,'无效的过滤器操作。');
    }
    case 'equip':{
      const plan=equipmentSwapPlan(s,p.id,p.slot);
      if(!plan.ok)return plan;
      const {index,item,slot,removeOffhand}=plan;
      const previousSkillId=s.skillId,previousSupports=[...s.supports];
      const old=s.equipment[slot];s.inventory.splice(index,1);if(old){s.inventory.push(old);settleItem(s,'bag',old);}item.drop=false;s.equipment[slot]=item;
      let note='';
      if(removeOffhand){
        s.inventory.push(s.equipment.offhand);settleItem(s,'bag',s.equipment.offhand);
        s.equipment.offhand=null;
        note=' 不兼容的副手已放回行囊。';
      }
      syncSkillProjection(s);
      note+=skillChangeNote(s,previousSkillId);
      const removedSupports=previousSupports.filter(id=>!s.supports.includes(id));
      if(removedSupports.length)
        note+=` 原辅助不再生效：${removedSupports.map(id=>SUPPORTS.find(g=>g.id===id)?.name||id).join('、')}。`;
      if(slot==='weapon'||previousSkillId!==s.skillId){
        s.weaponSwingIndex=0;s.attackTimer=0;s.actionCount=0;
      }
      if(slot==='offhand'&&item.slot==='weapon')s.weaponSwingIndex=0;
      const weaponReason=s.skillId?skillWeaponReason(skillFor(s),s.equipment):'';
      if(weaponReason)note+=' 当前主技能暂停：'+weaponReason+'。';
      res=outcome(true,`已装备 ${item.name}。${note}`);break;
    }
    case 'unequip':{
      const slot=equippedSlotOf(s,p.id);
      if(!slot)return outcome(false,'这件物品尚未装备。');
      const removeOffhand=slot==='weapon'&&!compatibleHands(null,s.equipment.offhand);
      if(s.inventory.length+1+Number(removeOffhand)>effectiveBagLimit(s))return outcome(false,removeOffhand?'卸下主手和副手需要两个行囊位置。':'行囊已满，请先腾出一个位置。');
      const previousSkillId=s.skillId;
      if(removeOffhand){s.inventory.push(s.equipment.offhand);settleItem(s,'bag',s.equipment.offhand);s.equipment.offhand=null;}
      const item=s.equipment[slot];s.equipment[slot]=null;item.drop=false;s.inventory.push(item);settleItem(s,'bag',item);
      syncSkillProjection(s);
      if(slot==='weapon'){s.running=false;s.attackTimer=0;s.actionCount=0;s.weaponSwingIndex=0;}
      else if(previousSkillId!==s.skillId){s.attackTimer=0;s.actionCount=0;}
      if(slot==='offhand'&&item.slot==='weapon')s.weaponSwingIndex=0;
      res=outcome(true,`已卸下 ${item.name}。${skillChangeNote(s,previousSkillId)}${slot==='weapon'?'战斗已暂停，装备武器后可继续。':''}`);break;
    }
    case 'asc-allocate':{
      if(!s.ascendancy)return outcome(false,'尚未选择升华。');
      s.ascAllocated??=[];
      const tree=ascTree(s);const node=tree.find(n=>n.id===p.id);
      if(!node||node.start)return outcome(false,'无效升华节点。');
      if(s.ascAllocated.includes(p.id)){
        // refund only leaves
        const others=s.ascAllocated.filter(id=>id!==p.id);
        const start=tree.find(n=>n.start);
        const seen=new Set([start.id]);const queue=[start.id];
        while(queue.length){const curId=queue.pop();const cur=tree.find(n=>n.id===curId);
          for(const c of cur?.connections||[])if(others.includes(c)&&!seen.has(c)){seen.add(c);queue.push(c);}}
        if(others.some(id=>!seen.has(id)))return outcome(false,'先退掉后面的节点。');
        // Refunding a Path of X notable must not strand passives that
        // were allocated from that class's starting point.
        if(!connectedWithLeap({...s,ascAllocated:others},s.allocated))
          return outcome(false,'先返还靠该职业起点点亮的天赋，再退回这个升华节点。');
        // PoE: refunding an ascendancy point costs 5 Orbs of Regret.
        if(currencyBalance(s,'regret')<5)return outcome(false,'退回1点升华需要5颗后悔石。');
        spendCurrency(s,'regret',5);
        s.ascAllocated=others;return outcome(true,'消耗5颗后悔石，已退回升华点。');
      }
      if(s.ascAllocated.length>=ascPoints(s))return outcome(false,'升华点不足（20/40/60/80 级各 +2）。');
      const start=tree.find(n=>n.start);
      const reachable=node.connections.some(c=>c===start.id||s.ascAllocated.includes(c));
      if(!reachable)return outcome(false,'需要先点相连的节点。');
      s.ascAllocated.push(p.id);
      return outcome(true,`已点亮${node.pobName}。`);
    }
    case 'flask-equip':{
      s.flasks??=newFlaskSlots();s.flaskBag??=[];
      const slot=s.flasks[p.slot??s.flasks.findIndex(x=>!x.flask)];
      if(!slot)return outcome(false,'药剂位已满。');
      // 已装备药剂可在药剂格间移动：空位直接移过去，占用位被换下
      // 的药剂回行囊（界面再拿回光标）。充能与喝药设置随瓶走，
      // 不因换格回满或重置；原格清空，避免一瓶同时占两格。
      const from=locateItem(s,p.id,{containers:['flask']})?.slot??-1;
      if(from>=0){
        if(s.flasks[from]===slot)return outcome(true,`已装配${slot.flask.name}。`);
        const moving={...s.flasks[from]};
        const reqLevel=flaskRequiresLevel(moving.flask);
        if(s.level<reqLevel)return outcome(false,`需要 ${reqLevel} 级才能装配${moving.flask.name}。`);
        if(slot.flask){s.flaskBag.push(slot.flask);settleItem(s,'bag',slot.flask);}
        Object.assign(s.flasks[from],{flask:null,charges:0,activeUntil:0,tinctureActive:false,manaBurn:0,cooldownUntil:0,lingerUntil:0,manaRate:0,lifeRate:0,lifeRateUntil:0,manaRateUntil:0,endEffect:null,curseAura:null});
        Object.assign(slot,moving);
        return outcome(true,`已装配${slot.flask.name}。`);
      }
      const foundFlask=locateItem(s,p.id,{containers:['bag']});
      if(!foundFlask||foundFlask.source!=='flaskBag')return outcome(false,'这瓶药剂不在行囊中。');
      const i=foundFlask.index,candidate=foundFlask.item;
      const reqLevel=flaskRequiresLevel(candidate);
      if(s.level<reqLevel)return outcome(false,`需要 ${reqLevel} 级才能装配${candidate.name}。`);
      if(slot.flask){s.flaskBag.push(slot.flask);settleItem(s,'bag',slot.flask);}
      slot.flask=s.flaskBag.splice(i,1)[0];slot.charges=isTincture(slot.flask)?0:flaskChargesMax(slot.flask);slot.activeUntil=0;slot.tinctureActive=false;slot.manaBurn=0;slot.cooldownUntil=0;slot.lingerUntil=0;slot.manaRate=0;slot.lifeRate=0;slot.lifeRateUntil=0;slot.manaRateUntil=0;slot.endEffect=null;slot.curseAura=null;
      if(!isTincture(slot.flask))Object.assign(slot,defaultFlaskConfig(slot.flask));
      return outcome(true,`已装配${slot.flask.name}。`);
    }
    case 'flask-unequip':{
      const slot=s.flasks?.[p.slot];if(!slot?.flask)return outcome(false,'该位置没有药剂。');
      s.flaskBag??=[];s.flaskBag.push(slot.flask);settleItem(s,'bag',slot.flask);slot.flask=null;slot.charges=0;slot.activeUntil=0;slot.tinctureActive=false;slot.manaBurn=0;slot.lifeRate=0;slot.manaRate=0;slot.lifeRateUntil=0;slot.manaRateUntil=0;slot.endEffect=null;slot.curseAura=null;
      return outcome(true,'药剂已卸下。');
    }
    case 'flask-craft':{
      const foundFlask=locateItem(s,p.id);
      const flask=foundFlask?.kind==='flask'?foundFlask.item:null;
      if(!flask)return outcome(false,'找不到这瓶药剂。');
      if(!(currencyBalance(s,p.currency)>0))return outcome(false,'通货不足。');
      const error=isTincture(flask)?craftTincture(flask,p.currency,()=>random(s)):craftFlask(flask,p.currency,()=>random(s));
      if(error)return outcome(false,error);
      spendCurrency(s,p.currency,1);
      const slot=foundFlask.container==='flask'?s.flasks[foundFlask.slot]:null;
      if(slot&&!isTincture(flask))slot.charges=Math.min(slot.charges,flaskChargesMax(flask));
      return outcome(true,`${flask.name}。`);
    }
    case 'flask-mode':{
      const slot=s.flasks?.[p.slot];if(!slot)return outcome(false,'无效药剂位。');
      if(isTincture(slot.flask)){
        const steps=[6,12,20,999];
        const next=steps[(steps.indexOf(slot.tinctureThreshold??12)+1)%steps.length];
        slot.tinctureThreshold=next;
        return outcome(true,next>=999?'酊剂：魔力耗尽才关闭。':`酊剂：魔力燃烧达到 ${next} 层自动关闭。`);
      }
      const ids=FLASK_MODES.map(m=>m.id);
      slot.mode=ids[(ids.indexOf(slot.mode)+1)%ids.length];
      return outcome(true,flaskModeName(slot.mode,slot.threshold??40)+'。');
    }
    case 'flask-config':{
      const slot=s.flasks?.[p.slot];if(!slot?.flask)return outcome(false,'该位置没有药剂。');
      if(isTincture(slot.flask)){
        const steps=[6,12,20,999];
        if(!steps.includes(p.threshold))return outcome(false,'无效的魔力燃烧层数。');
        slot.tinctureThreshold=p.threshold;
        return outcome(true,p.threshold>=999?'酊剂：魔力耗尽才关闭。':`酊剂：魔力燃烧达到 ${p.threshold} 层自动关闭。`);
      }
      if(p.mode!==undefined){
        if(!FLASK_MODES.some(m=>m.id===p.mode))return outcome(false,'无效的喝药逻辑。');
        slot.mode=p.mode;
      }
      if(p.threshold!==undefined){
        if(!Number.isFinite(p.threshold))return outcome(false,'无效的阈值。');
        slot.threshold=Math.min(95,Math.max(5,Math.round(p.threshold)));
      }
      return outcome(true,flaskModeName(slot.mode,slot.threshold??40)+'。');
    }
    case 'grid-move':{
      // Manual placement: {id, container:'bag'|'stash', x, y, page?}.
      // Dropping onto one item swaps positions; see grid-layout.mjs.
      const moved=moveGridItem(s,p.id,p.container,{x:p.x,y:p.y,page:p.page});
      if(moved.ok){const item=findItem(s,p.id);if(item)item.drop=false;}
      res=outcome(moved.ok,moved.message);break;
    }
    case 'stash-put':{
      const found=locateItem(s,p.id,{containers:['bag']});
      if(!found||found.source!=='inventory')return outcome(false,'这件装备不在行囊中。');
      const i=found.index;
      s.stash??=[];
      if(p.x!==undefined){
        const moved=moveGridItem(s,p.id,'stash',{x:p.x,y:p.y,page:p.page});
        if(moved.ok)found.item.drop=false;
        res=outcome(moved.ok,moved.ok?`已存入仓库：${found.item.name}。`:moved.message);break;
      }
      if(s.stash.length>=288*4)return outcome(false,'仓库已满。');
      const [item]=s.inventory.splice(i,1);item.drop=false;s.stash.push(item);settleItem(s,'stash',item);
      res=outcome(true,`已存入仓库：${item.name}。`);break;
    }
    case 'stash-take':{
      s.stash??=[];
      const found=locateItem(s,p.id,{containers:['stash']});
      if(!found)return outcome(false,'这件装备不在仓库中。');
      const i=found.index;
      if(p.x!==undefined){
        const moved=moveGridItem(s,p.id,'bag',{x:p.x,y:p.y,page:p.page});
        if(moved.ok)found.item.drop=false;
        res=outcome(moved.ok,moved.ok?`已取出：${found.item.name}。`:moved.message);break;
      }
      if(s.inventory.length>=effectiveBagLimit(s))return outcome(false,'行囊已满，请先腾出一个位置。');
      const [item]=s.stash.splice(i,1);item.drop=false;s.inventory.push(item);settleItem(s,'bag',item);
      res=outcome(true,`已取出：${item.name}。`);break;
    }
    case 'protect':{
      const item=findItem(s,p.id);
      if(!item)return outcome(false,'找不到这件物品。');
      item.protected=item.protected!==true;
      item.drop=false; // 锁定/解锁算动过，解锁后补卖不再碰
      return outcome(true,item.protected?`${item.name}已锁定，不会进入批量出售、自动出售或溢出出售。`:`${item.name}已解锁。`);
    }
    case 'salvage':{
      const found=locateItem(s,p.id,{containers:['bag']});
      if(!found)return outcome(false,'已装备或已装配的物品无法直接出售。');
      const list=found.list,i=found.index;
      const item=found.item,reason=sellBlockReason(item);
      if(reason)return outcome(false,sellBlockMessage(item,reason));
      list.splice(i,1);recordLoot(s,'salvaged');
      const sold=sellItems(s,[item]);
      return outcome(true,`已出售 ${item.name}，获得 ${sold.text||'无'}。`);
    }
    case 'shop-buy':{
      const bought=buyGem(s,p.id);
      return outcome(bought.ok,bought.message);
    }
    case 'shop-sell':{
      // Single-piece drag sale runs the same staged-sale execution
      // the preview quoted (stagedOffer), so recipe gains previewed
      // are exactly what executes.
      const preview=sellPreview(s,p.id);
      if(!preview.ok)return outcome(false,preview.message);
      const result=executeStagedSale(s,
        preview.source==='flaskBag'?[]:[p.id],
        preview.source==='flaskBag'?[p.id]:[],{
        generateItem,makeBaseItem,generateMap,storeMap,
        rng:()=>random(s),uid:prefix=>uid(s,prefix),
        uniqueDropLevel:id=>pobUniqueDefinition(id)?.dropLevel||1});
      if(result.ok)recordLoot(s,'salvaged');
      return outcome(result.ok,result.ok?`已出售 ${preview.item.name}。${result.message}`:result.message);
    }
    case 'shop-sell-staged':{
      // Official sell window: everything staged sells at once, recipes
      // auto-match against the window contents only.
      const result=executeStagedSale(s,p.itemIds||[],p.flaskIds||[],{
        generateItem,makeBaseItem,generateMap,storeMap,
        rng:()=>random(s),uid:prefix=>uid(s,prefix),
        uniqueDropLevel:id=>pobUniqueDefinition(id)?.dropLevel||1});
      if(result.ok)recordLoot(s,'salvaged');
      return outcome(result.ok,result.message);
    }
    case 'shop-exchange':{
      const result=executeVendorRecipe(s,p.id,{
        generateItem,makeBaseItem,generateMap,storeMap,
        rng:()=>random(s),uid:prefix=>uid(s,prefix),
        uniqueDropLevel:id=>pobUniqueDefinition(id)?.dropLevel||1});
      return outcome(result.ok,result.message);
    }
    case 'salvage-bulk':{
      const rarity=p.rarity??'all',slot=p.slot??'all';
      // Legacy callers may omit ids; UI confirmation passes the preview snapshot explicitly.
      const ids=p.ids??bulkSalvagePlan(s,{rarity,slot}).ids;
      if(!Array.isArray(ids)||!ids.length)return outcome(false,'没有可确认的出售清单，请先预览并选择装备。');
      if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)return outcome(false,'出售清单无效，请重新预览。');
      const plan=bulkSalvagePlan(s,{rarity,slot,ids});
      if(plan.ids.length!==ids.length){
        for(const id of ids){
          const located=locateItem(s,id),item=located?.container==='bag'?located.item:null,equipped=located?.container==='equip';
          if(!item){if(equipped)return outcome(false,'确认失败：清单中的装备已穿戴，无法批量出售。');return outcome(false,'确认失败：出售清单已变化，请重新预览。');}
          const reason=bulkExclusion(s,item);
          if(reason==='socketed')return outcome(false,'确认失败：所选装备镶有宝石，先卸下宝石才能出售，请重新预览。');
          if(reason==='protected')return outcome(false,'确认失败：所选物品已锁定，请重新预览。');
          if(!bulkSelectorMatches(item,rarity,slot))return outcome(false,'确认失败：物品与出售筛选条件不符，请重新预览。');
        }
        return outcome(false,'确认失败：出售清单已变化，请重新预览。');
      }
      const selected=new Set(plan.ids),skipped=bulkSalvagePlan(s,{rarity,slot});
      const items=[...s.inventory,...(s.flaskBag||[])].filter(item=>selected.has(item.id));
      s.inventory=s.inventory.filter(item=>!selected.has(item.id));
      if(s.flaskBag)s.flaskBag=s.flaskBag.filter(item=>!selected.has(item.id));
      recordLoot(s,'salvaged',plan.count);
      const sold=sellItems(s,items);
      return outcome(true,`批量出售 ${plan.count} 件物品，获得 ${sold.text||'无'}。${skipped.protected?`另有 ${skipped.protected} 件锁定物品未处理。`:''}${skipped.socketed?`另有 ${skipped.socketed} 件镶宝石装备未处理。`:''}`);
    }
    case 'double-corrupt':{
      const item=locateItem(s,p.id,{containers:['bag']})?.item;
      // Brick outcome: same base, rare, six affixes; unique identity,
      // influences and eldritch implicits are gone, quality/enchant and
      // sockets stay. Restriction (metamod) affixes are kept by
      // fillAffixes, matching the altar respecting metamods.
      const brickRare=(state,gear)=>{
        delete gear.uniqueId;delete gear.uniqueValues;
        delete gear.huntId;delete gear.uniqueTemplate;
        delete gear.consumedSupports;
        gear.influences=[];gear.eldritch={};gear.rarity='rare';
        fillAffixes(state,gear,3,3);
      };
      const result=doubleCorrupt(s,item,p.confirm,brickRare);
      return finishCraft(s,item,result);
    }
    case 'unveil':{
      const item=findItem(s,p.id,{containers:['bag','equip']});
      res=unveil(s,item,p.mod);if(!res.ok)return res;
      finishCraft(s,item,res);break;
    }
    case 'craft':{
      const item=findItem(s,p.id,{containers:['bag','equip']});
      if(!item)return outcome(false,'请先选择一件装备。');
      res=craftItem(s,item,p.currency,false,p.donorId);if(!res.ok)return res;break;
    }
    case 'map-craft':{
      const item=s.maps.find(m=>m.id===p.id);if(!item)return outcome(false,'请选择仓库中的地图，已开启的地图不能加工。');
      return craftItem(s,item,p.currency,true);
    }
    case 'bench':{
      const item=findItem(s,p.id,{containers:['bag','equip']});
      if(!item)return outcome(false,'请先选择一件装备。');
      res=p.mod==='remove'?removeCraftedMods(s,item):applyBenchCraft(s,item,p.mod);
      if(!res.ok)return res;
      finishCraft(s,item,res,{rename:true});break;
    }
    case 'currency-use':{
      const c=CURRENCIES.find(c=>c.id===p.currency);if(!c||!c.targets.some(t=>['gem','flask','account'].includes(t)))return outcome(false,'请选择正确的通货目标。');
      if(currencyBalance(s,c.id)<=0)return outcome(false,'通货不足。');
      if(c.id==='gemcutter'){
        const instance=p.instanceId?s.gemInstances?.[p.instanceId]
          :Object.values(s.gemInstances).find(gem=>gem.definitionId===p.id);
        if(p.instanceId&&!instance)return outcome(false,'没有这颗技能石实例。');
        if(!p.instanceId&&!GEM_IDS.includes(p.id))return outcome(false,'请选择技能。');
        if(!instance)return outcome(false,'没有这颗技能石实例。');
        if(instance.quality>=20)return outcome(false,'宝石品质已满。');
        instance.quality++;syncSkillProjection(s);
      }
      // Flask currency is spent on one bottle in the flask detail panel
      // (flask-craft), never as a global account effect.
      if(c.targets.includes('flask'))return outcome(false,'请在药剂详情中对单瓶药剂使用。');
      if(c.id==='regret')return perform(s,'refund-node',{nodeId:p.nodeId});
      spendCurrency(s,c.id,1);res=outcome(true,`${c.name}已生效。`);break;
    }
    case 'support':{
      const support=SUPPORTS.find(g=>g.id===p.id);if(!support||s.level<support.unlockLevel)return outcome(false,'该辅助尚未解锁。');
      const supportGroup=equippedGemGroups(s).find(group=>group.active.length);
      const supportAlreadySocketed=supportGroup?.supports.some(member=>member.definition?.id===p.id);
      if(!supportAlreadySocketed&&supportGroup&&supportsConflict([
        ...supportGroup.supports.map(member=>member.definition?.id),p.id,
      ]))return outcome(false,'残虐辅助不能与附加元素伤害辅助同时连接。');
      const toggled=toggleSocketedSupport(s,p.id);
      if(!toggled.ok)return outcome(false,toggled.message);
      const layout=socketInfo(s,getStats(s));
      const pausedSupports=new Set((layout.instances??[]).filter(entry=>entry.role==='support'&&entry.status==='inactive').map(entry=>entry.instanceId??entry.definitionId+':'+entry.equipmentSlot)).size;
      res=outcome(true,!layout.mainActive?'主技能暂停：'+layout.mainReason+'。辅助配置已保存。':pausedSupports?'已保存配置，'+pausedSupports+' 项辅助暂停。请查看仓库技能页签。':'辅助连接已更新，成长经验分别保留。');break;
    }
    case 'mine-threshold':{
      const stats=getStats(s);
      const value=clampMineThreshold(Number(p.value),
        stats.mineLimitTotal,stats.minePerThrow);
      s.mineDetonateThreshold=value;
      return outcome(true,`地雷攒满 ${value} 颗连锁引爆。`);
    }
    case 'autoFlask':s.autoFlask=!s.autoFlask;return outcome(true,s.autoFlask?`低于 ${Math.round(s.flaskThreshold*100)}% 生命时自动喝药。`:'自动生命药剂已关闭。');
    case 'autoMaps':s.autoMaps=!s.autoMaps;return outcome(true,s.autoMaps?'完成后自动开启同阶或更低地图。':'完成后返回饲槽。');
    case 'map-start':{
      if(!s.equipment.weapon)return outcome(false,'请先装备武器。');
      if(s.bosses[FINAL_ZONE]<1)return outcome(false,'击败奇塔弗后解锁地图仪。');
      if(s.activeMap)return outcome(false,'请先完成或放弃当前地图。');
      if(s.recovery>0)return outcome(false,'复苏结束后才能开启地图。');
      const i=s.maps.findIndex(m=>m.id===p.id);if(i<0)return outcome(false,'地图不在仓库中。');
      const map=s.maps.splice(i,1)[0];s.retreat=null;s.failedEncounter=false;clearPlayerAilments(s);soulRipperLoseCharges(s);s.activeMap={item:map,kills:0,portals:6,entryLevel:mapLevel(s,map)};openMapAltar(s);s.zoneId=FINAL_ZONE;s.riftTier=0;s.enemy=null;setDeploymentTarget(s.deployments,null);s.attackTimer=0;s.enemyTimer=0;s.running=true;return outcome(true,`消耗地图，开启 T${map.tier} ${map.name}。`);
    }
    case 'map-abandon':{
      if(!s.activeMap)return outcome(false,'没有进行中的地图。');
      if(p.id!==undefined&&p.id!==s.activeMap.item.id)return outcome(false,'上一张地图已结束，当前地图未被放弃。');
      s.activeMap=null;clearPlayerAilments(s);s.enemy=null;if(s.leagueUi){s.leagueUi.altar=null;s.leagueUi.altarRun=null;}setDeploymentTarget(s.deployments,null);s.attackTimer=0;s.enemyTimer=0;return outcome(true,'当前地图已关闭，返回饲槽。');
    }
    case 'map-buy':if(s.bosses[FINAL_ZONE]<1)return outcome(false,'尚未解锁地图仪。');if(s.maps.length>=48)return outcome(false,'地图仓库已满。');if(currencyBalance(s,'chaos')<3)return outcome(false,'一张 T1 地图需要 3 枚混沌石。');spendCurrency(s,'chaos',3);storeMap(s,generateMap(s,1));return outcome(true,'获得一张普通 T1 地图。');
    case 'map-hunt':{
      if(s.activeMap||!s.bosses[FINAL_ZONE]||p.id!==''&&!huntFor(p.id))return outcome(false,'请在地图外选择有效追猎目标。');
      s.mapHunt=p.id;return outcome(true,p.id?`地图追猎：${huntFor(p.id).name}`:'已取消地图追猎。');
    }
    case 'allocate-path':{
      const node=nodeMap.get(p.nodeId);
      if(!node||s.allocated.includes(node.id))return outcome(false,'该节点已点亮或不存在。');
      if(isOtherClassStart(node,s.classId))
        return outcome(false,'不能点亮或穿行其他职业的起点。贵族「Path of X」可从该起点开始点亮相邻天赋。');
      const origins=pathOriginStartIds(s);
      const route=p.nodeIds===undefined
        ?shortestTalentRoute(s.allocated,s.classId,node.id,origins):p.nodeIds;
      if(!Array.isArray(route)||!route.length||route.at(-1)!==node.id||new Set(route).size!==route.length)return outcome(false,'天赋路线无效，请重新预览。');
      if(route.some(id=>isOtherClassStart(nodeMap.get(id),s.classId)))
        return outcome(false,'不能花 1 点穿行其他职业的起点，请绕行。');
      if(route.length>passivePoints(s))return outcome(false,`这条路线需要${route.length}点天赋，当前只有${passivePoints(s)}点。`);
      const connected=new Set([...s.allocated,...origins]);
      const leap=leapNodeIds(s);
      for(const id of route){const next=nodeMap.get(id);if(!next||connected.has(id)||!(leap.has(id)||next.connections.some(n=>connected.has(n))))return outcome(false,'天赋路线未连续连接到已点节点。');connected.add(id);}
      const addsVoid=route.some(id=>grantsTalent(nodeMap.get(id),'chaosInoculation')||grantsTalent(nodeMap.get(id),'void'));
      const addsBlood=route.some(id=>grantsTalent(nodeMap.get(id),'bloodMagic'));
      if(addsVoid&&(hasAllocatedTalent(s,'bloodMagic')||beforeStats.lifeReservedPct>0)||addsBlood&&hasAllocatedTalent(s,'chaosInoculation'))return outcome(false,'空壳不能与血魔法天赋或生命保留并用。');
      s.allocated.push(...route);res=outcome(true,`投入${route.length}点天赋，已连接至${node.name}。`);break;
    }
    case 'allocate':{
      const node=nodeMap.get(p.nodeId);if(!node||s.allocated.includes(node.id))return outcome(false,'该节点已点亮或不存在。');
      if(isOtherClassStart(node,s.classId))
        return outcome(false,'不能点亮或穿行其他职业的起点。贵族「Path of X」可从该起点开始点亮相邻天赋。');
      if(passivePoints(s)<=0)return outcome(false,'天赋点不足，升级可获得天赋点。');
      const origins=pathOriginStartIds(s);
      if(!node.connections.some(id=>s.allocated.includes(id)||origins.includes(id))&&!leapNodeIds(s).has(node.id))return outcome(false,'请先点亮一个相邻节点。');
      const addsVoid=grantsTalent(node,'chaosInoculation')||grantsTalent(node,'void');
      const addsBlood=grantsTalent(node,'bloodMagic');
      if(addsVoid&&(hasAllocatedTalent(s,'bloodMagic')||beforeStats.lifeReservedPct>0)||addsBlood&&hasAllocatedTalent(s,'chaosInoculation'))return outcome(false,'空壳不能与血魔法天赋或生命保留并用。');
      s.allocated.push(node.id);res=outcome(true,`已点亮：${node.name}。`);break;
    }
    case 'mastery':{
      res=specialize(s,p.group,p.effect,passivePoints(s));if(!res.ok)return res;break;
    }
    case 'refund-node':{
      const id=p.nodeId||[...s.allocated].reverse().find(n=>canRefundNode(s,n));
      if(!id||!canRefundNode(s,id))return outcome(false,'不能返还起点或断开其他已点天赋的连接。');
      if(currencyBalance(s,'regret')<1)return outcome(false,'返还1点天赋需要1颗后悔石。');
      spendCurrency(s,'regret',1);s.allocated=s.allocated.filter(n=>n!==id);res=outcome(true,`消耗1颗后悔石，返还${nodeMap.get(id).name}。`);break;
    }
    case 'refund':{
      if(!refundCost(s))return outcome(false,'没有需要返还的天赋。');
      const cost=s.passiveRebuild?0:refundCost(s);
      if(currencyBalance(s,'regret')<cost)return outcome(false,`全部重置需要${cost}颗后悔石。`);
      s.passiveRebuild=false;spendCurrency(s,'regret',cost);s.allocated=[CLASS_START_NODES[s.classId]];res=outcome(true,cost?`消耗${cost}颗后悔石，全部天赋已返还。`:'已使用天赋改版免费重置，全部天赋已返还。');break;
    }
    case 'class':return outcome(false,'职业在创建角色时永久确定，无法更改。');
    case 'ascend':{
      if(s.level<20)return outcome(false,'角色 20 级后可以升华。');
      const asc=CLASSES.find(c=>c.id===s.classId).ascendancies.find(a=>a.id===p.id);if(!asc)return outcome(false,'这不是当前职业的升华。');
      if(s.ascendancy===asc.id)return outcome(false,'已经是该升华分支。');
      // PoE: ascendancy can be changed after refunding every ascendancy
      // point (5 Orbs of Regret per point, see 'asc-allocate'); the lab
      // rerun has no counterpart here, so refunding all points suffices.
      if(s.ascendancy&&(s.ascAllocated||[]).length)
        return outcome(false,`更换升华前先退光全部升华点（每点 5 颗后悔石，还剩 ${(s.ascAllocated||[]).length} 点）。`);
      const changed=!!s.ascendancy;
      s.ascendancy=asc.id;s.ascAllocated=[];
      res=outcome(true,changed?`已更换升华为${asc.name}，升华点已清空，可重新分配。`:`已升华为${asc.name}。退光升华点后可更换分支。`);break;
    }
    case 'skill':{
      const skill=skillForId(p.skillId);if(!skill||skill.unlockLevel>s.level)return outcome(false,'该技能尚未解锁。');
      const weaponReason=skillWeaponReason(skill,{weapon:s.equipment.weapon});
      if(weaponReason)return outcome(false,weaponReason+'。');
      const socketed=socketedSkillInstance(s,skill.id);
      if(!socketed.ok)return outcome(false,socketed.message);
      const previousSkillId=s.skillId,previousMinion=skillFor(s)?.effects?.minion;
      const previousArmySource=s.allies.mode==='minion'
        ? previousMinion?previousSkillId:isAutomaticMinionAction(s)?s.allies.sourceSkillId:null
        : null;
      s.skillId=skill.id;s.attackTimer=0;s.actionCount=0;
      if(skill.effects?.minion){
        const preserve=s.allies.mode==='minion'&&previousMinion?.family===skill.effects.minion.family;
        s.allies.mode='minion';if(!preserve)dismiss(s);s.allies.mode='minion';
        s.allies.sourceSkillId=skill.id;s.allies.targetAt=s.enemy?.startedAt??null;
      }
      else if(skill.effects?.automaticUse){
        if(s.allies.mode==='minion'&&previousArmySource){
          s.allies.sourceSkillId=previousArmySource;
          s.allies.targetAt=s.enemy?.startedAt??null;
        }else if(s.allies.mode==='pack'&&s.allies.sourceSkillId==='summon'){
          s.allies.targetAt=s.enemy?.startedAt??null;
        }else if(s.allies.mode==='minion'||s.allies.mode==='pack'){
          s.allies.mode='off';dismiss(s);
        }
      }
      else if(s.allies.mode==='pack'&&s.allies.sourceSkillId==='summon'){s.allies.mode='off';dismiss(s);}
      else if(s.allies.mode==='minion'){s.allies.mode='off';dismiss(s);}
      const previous=s.supports.length;s.supports=activeSupportIds(s);
      const layout=socketInfo(s,getStats(s));
      const pause=layout.mainActive?'':' 当前主技能暂停：'+layout.mainReason+'。';
      const removed=previous>s.supports.length?' 原辅助不再生效，经验保留。':'';
      res=outcome(true,'主技能已切换为'+skill.name+'。'+pause+removed);break;
    }
    case 'flask':return drinkFlask(s,getStats(s))?outcome(true,'饮用生命药剂。'):outcome(false,'充能不足或药剂仍在冷却中。');
    case 'bandit':{
      if(!(s.bosses?.[ACT_FINAL_ZONES[1]]>0))return outcome(false,'打通第二章后选择盗贼奖励。');
      if(!banditReward(p.id))return outcome(false,'盗贼选择无效。');
      if(s.bandit==='killAll'&&p.id!=='killAll'&&passivePoints(s)<1)
        return outcome(false,'天赋点已用满：先返还 1 点再改选盗贼奖励。');
      s.bandit=p.id;return outcome(true,`盗贼奖励：${banditReward(p.id).name}。`);}
    case 'pantheon':{
      const {tier,id}=p;if(!['major','minor'].includes(tier))return outcome(false,'万神殿选择无效。');
      try{pantheonEffects(tier==='major'?id:s.pantheonMajor,tier==='minor'?id:s.pantheonMinor,s.pantheonUpgrades||[]);}
      catch{return outcome(false,'万神殿选择无效。');}
      const god=PANTHEON_GODS.find(g=>g.id===id);
      const unlockZone=ZONES.findIndex(z=>z.act===god.unlock.act&&z.en===god.unlock.areaEn);
      if(!(unlockZone>=0&&s.bosses?.[unlockZone]>0))
        return outcome(false,`击败${god.unlock.boss}后解锁${god.name}。`);
      if(tier==='major')s.pantheonMajor=id;else s.pantheonMinor=id;
      return outcome(true,'万神殿已切换。');}
    case 'labyrinth':{
      const tier=LABYRINTH_TIERS.find(t=>t.id===p.id);
      if(!tier)return outcome(false,'试炼无效。');
      if((s.labyrinths||[]).includes(p.id))return outcome(false,'该试炼已完成。');
      const order=LABYRINTH_TIERS.findIndex(t=>t.id===p.id);
      if(order>0&&!(s.labyrinths||[]).includes(LABYRINTH_TIERS[order-1].id))
        return outcome(false,`先完成${LABYRINTH_TIERS[order-1].name}。`);
      const need={normal:3,cruel:7,merciless:10,eternal:10}[p.id];
      if(!(s.bosses?.[ACT_FINAL_ZONES[need-1]]>0))return outcome(false,`打通第${need}章后开启试炼。`);
      // 女神祭品已去掉（2026-12-30）：地图上选迷宫，打得过给奖励；
      // 打不过不给（不是点选领奖），提示差距。
      const ready=labyrinthReady(s,tier);
      if(!ready.ready)return outcome(false,
        `${tier.name}还打不过：预计击杀 ${ready.killSeconds} 秒、首领单次击中约 ${ready.hit}。提升装备/等级再来。`);
      s.labyrinths=[...(s.labyrinths||[]),p.id];
      return outcome(true,`打通${tier.name}，升华点 +2。`);}
    case 'league':{
      leagueStock(s);s.eldritch??=createEldritchAtlas();s.leagueUi??={};
      const ui=p.uiAction,id=p.id;
      const sel={ 'league-panel':'panel','league-essence':'selectedEssence','league-essence-filter':'essenceFilter','league-oil':'selectedOil','league-anoint-recipe':'selectedRecipe','league-lifeforce':'selectedLifeforce','league-harvest-craft':'selectedCraft','league-harvest-tag':'selectedTag','league-harvest-quality':'selectedQualityType','league-beast-craft':'selectedBeastCraft','league-merchant':'selectedMerchant','league-catalyst':'selectedCatalyst','league-metamorph-part':'selectedPart','league-item':'selectedItemId'};
      if(sel[ui]){s.leagueUi[sel[ui]]=id;return outcome(true,'已选择。');}
      if(ui==='league-section'){s.leagueUi.section=id;return outcome(true,'已选择。');}
      if(ui==='league-encounter-toggle'){
        const list=leagueStock(s).disabledEncounters??=[];
        const i=list.indexOf(id);
        if(i>=0)list.splice(i,1);else list.push(id);
        leagueStock(s).disabledEncounters=list;
        return outcome(true,i>=0?'遭遇已开启。':'遭遇已关闭。');}
      if(ui==='league-influence'){
        if(s.activeMap)return outcome(false,'地图进行中不能切换古灵影响，下一张图生效。');
        s.eldritch=toggleInfluence(s.eldritch,id);
        return outcome(true,s.eldritch.influence?'古灵影响已开启，下一张图出现祭坛。':'古灵影响已关闭。');}
      if(ui==='league-altar-choice'){
        if(!s.leagueUi.altar)return outcome(false,'当前没有祭坛。');
        if(!s.activeMap)return outcome(false,'祭坛只在地图内生效。');
        const r=chooseAltar(s.leagueUi.altarRun||createAltarRun(s.eldritch),
          s.leagueUi.altar,Number(id));
        if(!r.ok)return outcome(false,'祭坛选择无效（负面效果已取得或影响不符）。');
        s.leagueUi.altarRun=r.run;s.leagueUi.altar=null;
        return outcome(true,'祭坛选择已生效（本图）。');}
      if(ui==='league-boss'){
        const boss=ELDRITCH_BOSSES[id];
        if(!boss)return outcome(false,'古灵首领无效。');
        if(!canEnterBoss(s.eldritch,id))return outcome(false,'没有对应邀请图。');
        // 打得过判定同迷宫口径：打不过不消耗邀请图。
        const ready=labyrinthReady(s,{areaLevel:boss.level});
        if(!ready.ready)return outcome(false,
          `${boss.nameZh}还打不过：预计击杀 ${ready.killSeconds} 秒、单次击中约 ${ready.hit}。邀请图未消耗。`);
        const consumed=consumeInvitation(s.eldritch,id);
        if(!consumed.ok)return outcome(false,'没有对应邀请图。');
        s.eldritch=consumed.state;
        const r=recordBossKill(s.eldritch,id,()=>random(s));
        s.eldritch=r.state;
        const labels=[];
        for(const d of r.rewards||[]){
          if(d.kind==='unique'){
            // 按英文名逐部位试传奇 id 生成真装备，池外退化为随机传奇。
            let made=null;
            for(const slot of SLOTS.map(x=>x.id)){
              try{made=generateItem(s,Math.max(68,boss.level),'unique',slot,undefined,
                `pob/unique/${slot}/${d.nameEn}`);break;}catch{/* 部位不符 */}
            }
            if(!made)made=generateItem(s,Math.max(68,boss.level),'unique');
            const dropOutcome=storeDrop(s,made,true);
            labels.push(d.nameZh+(s.inventory.includes(made)?''
              :dropOutcome==='discarded'?'（行囊已满未拾取，未出售）':'（已自动出售）'));
          }else if(d.kind==='jewel'){
            const jewel=rollForbiddenJewel(()=>random(s),d.id,{level:boss.level,id:uid(s,'jewel')});
            s.jewelBag??=[];s.jewelBag.push(jewel);labels.push(d.nameZh);
          }else if(d.kind==='voidstone'){labels.push(d.nameZh);}
          else{const label=grantDrop(s,d.id,d.count||1,boss.level);if(label)labels.push(label);}
        }
        return outcome(true,`击败${boss.nameZh}！获得：${labels.join('、')}。`);}
      if(ui==='league-ritual-buy'){
        const ritual=s.leagueUi.ritual;
        const offer=ritual?.offers?.[Number(id)];
        if(!offer)return outcome(false,'没有可兑换的祭祀奖励。');
        if(ritual.tribute<offer.cost)return outcome(false,`贡品不足（需 ${offer.cost}，持有 ${ritual.tribute}）。`);
        ritual.tribute-=offer.cost;
        const label=grantDrop(s,offer.id,offer.count,currentArea(s).level);
        ritual.offers=rollRitualOffers(s,currentArea(s).level);
        return outcome(true,`祭祀兑换：${label} ×${offer.count}，剩余贡品 ${ritual.tribute}。`);}
      if(ui==='league-ritual-reroll'){
        const ritual=s.leagueUi.ritual;
        if(!ritual)return outcome(false,'还没有祭祀贡品。');
        if(ritual.tribute<20)return outcome(false,'刷新奖励需要 20 贡品。');
        ritual.tribute-=20;ritual.offers=rollRitualOffers(s,currentArea(s).level);
        return outcome(true,'祭祀奖励已刷新。');}
      if(ui==='league-ultimatum-take'){
        const u=s.leagueUi.ultimatum;
        if(!u?.pending)return outcome(false,'没有可拿走的试炼奖励。');
        const labels=grantRewardList(s,u.rewards,currentArea(s).level);
        s.leagueUi.ultimatum=null;
        return outcome(true,`拿走试炼奖励：${labels.join('、')}。`);}
      if(ui==='league-ultimatum-next'){
        const u=s.leagueUi.ultimatum;
        if(!u?.pending)return outcome(false,'当前不在试炼抉择点。');
        u.wave++;u.pending=false;s.leagueUi.ultimatumForce=u.wave;
        return outcome(true,`继续终局试炼第 ${u.wave} 波：下一场敌人显著强化，死亡奖励全失。`);}
      if(ui==='league-material-use'){
        const mats=leagueStock(s).materials;
        if(!(mats[id]>0))return outcome(false,'材料不足。');
        if(id==='delirium-orb'){
          const map=s.maps.find(m=>m.id===p.itemId)||s.maps[0];
          if(!map)return outcome(false,'地图仓库里没有可上谵妄的地图。');
          if(map.delirium>=5)return outcome(false,'该地图谵妄已满（5 层）。');
          mats[id]--;map.delirium=(map.delirium||0)+1;
          return outcome(true,`谵妄宝珠已上图：T${map.tier} ${map.name} 谵妄 ${map.delirium} 层（数量/稀有提高，怪物强化）。`);
        }
        if(id==='timeless-map'){
          if(s.activeMap)return outcome(false,'先完成当前地图。');
          mats[id]--;
          const jewel=rollJewel(()=>random(s),{kind:'normal',level:80,rarity:'rare',id:uid(s,'jewel')});
          jewel.timeless=true;jewel.name=`永恒珠宝 · ${jewel.name}`;
          s.jewelBag??=[];s.jewelBag.push(jewel);
          const label=grantDrop(s,'chaos',3,80);
          return outcome(true,`开启永恒地图：获得永恒珠宝（${jewelName(jewel)}）与${label} ×3。`);
        }
        if(id==='expedition-logbook'){
          mats[id]--;
          // 文物全档产出（四商人各低阶4/高阶2/宏伟2/卓越1）+商人币+混沌，
          // 文物无其他来源，日志必须覆盖全部 16 种商人货物才买得起。
          grantRewardList(s,EXPEDITION_LOGBOOK_REWARDS,80);
          return outcome(true,'开启探险日志：四商人文物（各低阶×4、高阶×2、宏伟×2、卓越×1）、商人币各×2、混沌石×2。探险商人处消费。');
        }
        if(id==='legion-emblem'){
          if((mats[id]||0)<4)return outcome(false,'军团徽章需要 4 枚开启军团冲突。');
          mats[id]-=4;
          const labels=grantRewardList(s,[{id:'incubator',count:2},
            {id:'chaos',count:4},{id:'essence',count:1}],80);
          return outcome(true,`军团冲突完成：${labels.join('、')}。`);
        }
        if(id==='incubator')return outcome(false,'孵化器击杀自动孵化（每 25 场一个），无需手动使用。');
        return outcome(false,'该材料不能直接使用。');
      }
      if(ui==='league-corrupt-confirm'){
        // 只切换确认状态，不直接执行；执行走 league-apply double-corrupt。
        s.leagueUi.corruptConfirmed=s.leagueUi.corruptConfirmed!==true;
        return outcome(true,s.leagueUi.corruptConfirmed
          ?'已确认损毁风险，再点执行双重腐化。':'已取消确认。');}
      if(ui==='league-expedition-offer'){
        s.leagueUi.selectedOffer=id;
        return perform(s,'league',{uiAction:'league-apply',id:'expedition-buy',itemId:p.itemId});}
      if(ui==='league-restore-imprint'){
        return perform(s,'league',{uiAction:'league-apply',id:'restore-imprint',
          itemId:p.itemId,imprintId:id});}
      if(ui==='league-apply'){
        const action=id;
        if(action==='double-corrupt'&&s.leagueUi.corruptConfirmed!==true)
          return outcome(false,'先确认损毁风险再执行双重腐化。');
        // 与铸造页同一套双重腐化实现（items/corruption.mjs）。
        if(action==='double-corrupt'){
          const itemId=p.itemId||s.leagueUi.selectedItemId;
          const r=perform(s,'double-corrupt',{id:itemId,confirm:true});
          if(r.ok)s.leagueUi.corruptConfirmed=false;
          return r;
        }
        s.league.currency=s.currency;s.league.inventory=s.inventory;
        s.league.inventoryCapacity=effectiveBagLimit(s);
        const targetId=p.itemId||s.leagueUi.selectedItemId;
        const targetItem=findItem(s,targetId,{containers:['bag','equip']});
        const r=leagueAction(s.league,action,{...s.leagueUi,
          item:targetItem,itemId:targetId,
          essenceId:s.leagueUi.selectedEssence,
          recipeId:s.leagueUi.selectedRecipe,oilId:s.leagueUi.selectedOil,
          craftId:action==='beast'?s.leagueUi.selectedBeastCraft:s.leagueUi.selectedCraft,
          tag:s.leagueUi.selectedTag,qualityType:s.leagueUi.selectedQualityType,
          merchantId:s.leagueUi.selectedMerchant,offerId:s.leagueUi.selectedOffer,
          catalystId:s.leagueUi.selectedCatalyst,
          imprintId:p.imprintId,confirm:true,rng:()=>random(s),uid:prefix=>uid(s,prefix)});
        if(r.ok&&action==='expedition-buy'&&r.item){
          // 商人装备模板补全为真装备（基底/词缀/插槽）。
          const idx=s.inventory.indexOf(r.item);
          if(idx>=0){const made=generateItem(s,r.item.level||80,'rare',r.item.slot);
            s.inventory[idx]=made;settleItem(s,'bag',made);}
        }
        if(r.ok&&action!=='expedition-buy'&&targetItem)
          finishCraft(s,targetItem,{ok:true,message:r.message});
        return outcome(r.ok,r.message);}
      return outcome(false,'未知的赛季操作。');}
    case 'zone':{
      if(s.activeMap)return outcome(false,'先完成或放弃当前地图。');const id=Number(p.zoneId);if(!Number.isInteger(id)||id<0||id>FINAL_ZONE||!zoneUnlocked(s.highestZone,id))return outcome(false,'先击败前一区域的首领解锁。');if(id===s.zoneId&&!s.riftTier)return outcome(true,'你已经在这个区域。');s.riftTier=0;s.retreat=null;s.failedEncounter=false;s.zoneId=id;soulRipperLoseCharges(s);s.enemy=null;setDeploymentTarget(s.deployments,null);s.attackTimer=0;s.enemyTimer=0;return outcome(true,`已前往${ZONES[id].name}。`);
    }
    case 'rift':{
      if(s.activeMap)return outcome(false,'先完成或放弃当前地图。');const tier=Number(p.tier);if(!Number.isInteger(tier)||tier<0||tier>30)return outcome(false,'裂隙层级为 0–30。');
      if(s.bosses[FINAL_ZONE]<1)return outcome(false,'击败奇塔弗后解锁终局裂隙。');
      if(s.zoneId===FINAL_ZONE&&s.riftTier===tier)return outcome(true,tier?'已经在这一层，当前遭遇保留。':'已经在饲槽。');
      s.retreat=null;s.failedEncounter=false;s.riftTier=tier;s.zoneId=FINAL_ZONE;soulRipperLoseCharges(s);s.enemy=null;setDeploymentTarget(s.deployments,null);s.attackTimer=0;s.enemyTimer=0;
      return outcome(true,tier?`已进入余烬裂隙 ${tier} 层。`:'已离开裂隙，返回饲槽。');
    }
    case 'heal':if(s.running||s.enemy||s.expedition?.run&&!s.expedition.run.camp)return outcome(false,'请在遭遇之外的营火休整，战斗中可饮用药剂。');if(s.recovery>0)return outcome(false,'复苏中，请等待营火恢复。');if(s.playerHp>=beforeHp)return outcome(false,'生命已满。');s.playerHp=beforeHp;return outcome(true,'营火恢复了你的全部生命。');
    default:return outcome(false,'未知操作。');
  }
  if(s.masteries&&(type==='refund'||type==='refund-node'))pruneMasteries(s);
  if(s.jewels&&(type==='refund'||type==='refund-node'))pruneJewels(s);
  if (['gem-socket','gem-unsocket','equip','unequip','skill'].includes(type)) {
    // Gear/socket branches already synchronized before composing their
    // change message. The skill branch also sets its requested id, so
    // still restore the actual first equipped context for that branch.
    if(type==='skill')syncSkillProjection(s);
    const equipped = new Set(activeGemContexts(s).map(context => context.instance.id));
    clearUnequippedActions(s, equipped);
    s.deployments.instances = s.deployments.instances.filter(instance => equipped.has(instance.sourceId));
  }
  // Changing a build preserves health ratio and cannot refill its shield.
  if(['gem-socket','gem-unsocket','gem-reservation','gem-stance','equip','unequip','craft','unveil','bench','support','currency-use','allocate','allocate-path','refund','refund-node','ascend','skill','mastery','jewel','cluster'].includes(type)){
    reconcileMechanics(s);
    const after=getStats(s);
    const gainedChaosInoculation=!beforeStats.chaosInoculation&&after.chaosInoculation;
    s.playerHp=gainedChaosInoculation?after.maxHp:clamp(type==='aura'?s.playerHp:s.playerHp/beforeHp*after.maxHp,0,after.maxHp);
    s.barrier=Math.min(s.barrier,after.barrierMax);
    s.mana=Math.min(s.mana,after.manaCap);
  }
  if(res?.ok&&s.allies.mode==='off'&&s.skillId!=='summon'&&s.allies.units.length)dismiss(s);
  if(res?.ok&&type!=='allocate')addLog(s,'system',res.message);
  return res;
}
// leagueUi 只保留已知键（别名清理）：面板选择/祭坛/仪式/试炼待选状态。
// 形状不对直接拒绝存档，不静默吞掉玩家进度。
function validateLeagueUi(raw){
  if(raw===undefined)return {};
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('赛季界面状态无效。');
  const out={};
  const strKeys=['panel','section','selectedEssence','essenceFilter','selectedOil',
    'selectedRecipe','selectedLifeforce','selectedCraft','selectedTag',
    'selectedQualityType','selectedBeastCraft','selectedMerchant',
    'selectedOffer','selectedCatalyst','selectedPart','selectedItemId'];
  for(const key of strKeys){
    if(raw[key]===undefined)continue;
    if(typeof raw[key]!=='string'||raw[key].length>80)throw Error('赛季界面状态无效。');
    out[key]=raw[key];
  }
  if(raw.corruptConfirmed!==undefined){
    if(typeof raw.corruptConfirmed!=='boolean')throw Error('赛季界面状态无效。');
    out.corruptConfirmed=raw.corruptConfirmed;
  }
  if(raw.incubatorKills!==undefined){
    if(!Number.isInteger(raw.incubatorKills)||raw.incubatorKills<0||raw.incubatorKills>=25)
      throw Error('孵化器进度无效。');
    out.incubatorKills=raw.incubatorKills;
  }
  const altarChoice=c=>c&&typeof c==='object'
    &&['player','minions','boss'].includes(c.category)
    &&c.upside&&typeof c.upside.id==='string'&&c.downside&&typeof c.downside.id==='string';
  if(raw.altar!==undefined&&raw.altar!==null){
    const a=raw.altar;
    if(!a||!['exarch','eater'].includes(a.influence)||!Array.isArray(a.choices)
      ||a.choices.length!==2||!a.choices.every(altarChoice))
      throw Error('异能祭坛状态无效。');
    out.altar=structuredClone(a);
  }
  if(raw.altarRun!==undefined&&raw.altarRun!==null){
    const r=raw.altarRun;
    if(!r||!['exarch','eater'].includes(r.influence)||!Array.isArray(r.choices)
      ||r.choices.length>8||!r.choices.every(altarChoice))
      throw Error('异能祭坛状态无效。');
    out.altarRun=structuredClone(r);
  }
  if(raw.ritual!==undefined&&raw.ritual!==null){
    const r=raw.ritual;
    if(!r||!Number.isSafeInteger(r.tribute)||r.tribute<0||!Array.isArray(r.offers)
      ||r.offers.length>3||r.offers.some(o=>!o||typeof o.id!=='string'
        ||!Number.isSafeInteger(o.count)||!Number.isSafeInteger(o.cost)))
      throw Error('祭祀状态无效。');
    out.ritual=structuredClone(r);
  }
  if(raw.ultimatum!==undefined&&raw.ultimatum!==null){
    const u=raw.ultimatum;
    if(!u||!Number.isInteger(u.wave)||u.wave<1||u.wave>10
      ||typeof u.pending!=='boolean'||!Array.isArray(u.rewards)
      ||u.rewards.some(r=>!r||typeof r.id!=='string'||!Number.isSafeInteger(r.count)))
      throw Error('终局试炼状态无效。');
    out.ultimatum=structuredClone(u);
  }
  if(raw.ultimatumForce!==undefined){
    if(!Number.isInteger(raw.ultimatumForce)||raw.ultimatumForce<0||raw.ultimatumForce>10)
      throw Error('终局试炼状态无效。');
    out.ultimatumForce=raw.ultimatumForce;
  }
  return out;
}
// One equipment-item validator for character saves and the shared
// stash: the roster copy of the stash is validated through the same
// loop instead of round-tripping a full save that embeds it again.
// Autosave revalidates hundreds of unchanged live items every 10s;
// cache the full validation per item object keyed by every field the
// validator reads. New or mutated items still get the full check.
const validatedItemFingerprints=new WeakMap();
function itemValidationFingerprint(item,version){
  return JSON.stringify([version,item.id,item.slot,item.rarity,item.level,
    item.baseId,item.baseName,item.name,item.weaponType,item.quality,
    item.corrupted,item.mirrored,item.influences,item.eldritch,
    item.defenseRoll,item.enchant,item.uniqueId,item.uniqueValues,
    item.huntId,item.uniqueTemplate,item.catalyst,item.anointment,
    item.qualityEnchant,item.corruptionMods,item.base,item.implicit,
    item.implicits,item.prefixes,item.suffixes,item.sockets,item.drop,
    item.protected]);
}
function validateEquipmentItems(items,ids=new Set(),version=VERSION){
  const finite=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
for(const item of items){
  if(!item||typeof item!=='object'||typeof item.id!=='string'||ids.has(item.id))throw Error('装备数据无效。');ids.add(item.id);
  const fingerprint=itemValidationFingerprint(item,version);
  if(validatedItemFingerprints.get(item)===fingerprint)continue;
  if(!SLOTS.some(slot=>slot.id===item.slot)||!['normal','magic','rare','unique'].includes(item.rarity)||!Number.isInteger(item.level)||item.level<1||item.level>100)throw Error('装备数据无效。');
  if(item.slot==='weapon'&&(!WEAPON_TYPES[item.weaponType]||baseDefinition(item)?.weaponType!==item.weaponType))throw Error('武器类型或基底无效。');
  if(item.catalyst!==undefined&&(!item.catalyst||typeof item.catalyst.id!=='string'||typeof item.catalyst.tag!=='string'||!Number.isInteger(item.catalyst.quality)||item.catalyst.quality<0||item.catalyst.quality>20))throw Error('催化品质无效。');
  if(item.anointment!==undefined&&(!item.anointment||typeof item.anointment.recipeId!=='string'||typeof item.anointment.notable!=='string'||!item.anointment.stats||typeof item.anointment.stats!=='object'||Object.values(item.anointment.stats).some(v=>!Number.isFinite(v))))throw Error('涂油无效。');
  if(item.qualityEnchant!==undefined&&(!item.qualityEnchant||!QUALITY_ENCHANT_IDS.includes(item.qualityEnchant.type)))throw Error('品质附魔无效。');
  validateCorruption(item);
  const elevatedInfluences=new Set();
  if(typeof item.name!=='string'||item.name.length>150||typeof item.baseName!=='string'||item.baseName.length>60)throw Error('装备名称无效。');

  for(const side of ['prefixes','suffixes']){
    const list=item[side];
    if(!Array.isArray(list)||list.length>3)throw Error('词缀数量或分组无效。');
    for(const a of list){
      validatePobMod(item,side,a);
      if(a.zone!==undefined||a.unveiled!==undefined&&(a.unveiled!==true||a.artisan!=='veiled'))throw Error('词缀来源无效。');
      if(a.unveilSeed!==undefined&&(a.artisan!=='veiled'||a.unveiled===true||
        !Number.isInteger(a.unveilSeed)||a.unveilSeed<0||a.unveilSeed>0xffffffff))throw Error('隐匿词缀揭露种子无效。');
      if(a.elevated!==undefined){
        if(elevatedInfluences.has(a.influence)||a.elevated!==true||!a.influence||a.tier!==1||a.fractured)throw Error('势力升华无效。');
        elevatedInfluences.add(a.influence);
      }
    }
  }
  if(item.rarity==='normal'&&(item.prefixes.length||item.suffixes.length)||item.rarity==='magic'&&(item.prefixes.length>1||item.suffixes.length>1))throw Error('品质与词缀不符。');
  if(!item.base||typeof item.base!=='object')throw Error('基底数值无效。');
  validateBase(item,finite);
  if(version===VERSION&&affixesHaveGroupConflict(affixes(item),a=>pobMod(a.id)))throw Error('词缀组跨前后缀重复。');
  // Quality caps at 20 from currency, but the beast corrupt recipe
  // stamps 30 on weapons/armour, so saves must accept up to 30.
  if(!Number.isInteger(item.quality)||!finite(item.quality,0,30)||([...item.prefixes,...item.suffixes].filter(a=>a.crafted).length>craftedLimit(item)))throw Error('品质或工艺词缀无效。');
  validateItemMetadata(item,finite);
  validateSockets(item);
  if(item.drop!==undefined&&typeof item.drop!=='boolean')throw Error('战利品标记无效。');
  if(item.protected!==undefined&&typeof item.protected!=='boolean')throw Error('装备保护标记无效。');
  validatedItemFingerprints.set(item,fingerprint);
}
  return ids;
}
// Structural validation for autosave: the live state was produced by
// the engine (or by deserializeGame on import/load, which keeps the
// full validation), so saving only re-checks the shape that must
// never persist broken — identity fields, finite vitals, equipment
// (full per-item check, fingerprint-cached above), gem instances and
// charge stacks. It deliberately does not round-trip deserializeGame:
// that rebuilt the panel several times per save.
export function validateCharacterState(s){
  const finite=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
  const plain=value=>value&&typeof value==='object'&&!Array.isArray(value);
  if(!plain(s)||s.sandbox!==undefined||s.version!==VERSION
    ||s.passiveTreeVersion!==TREE_VERSION
    ||s.treeMigration319!==undefined||s.warcries!==undefined
    ||!CLASSES.some(c=>c.id===s.classId)
    ||!Number.isInteger(s.level)||s.level<1||s.level>100
    ||!finite(s.xp,0,1e12)||!finite(s.elapsed,0,1e12)
    ||!Number.isInteger(s.zoneId)||s.zoneId<0||s.zoneId>=ZONES.length
    ||!Number.isInteger(s.highestZone)||s.highestZone<0||s.highestZone>=ZONES.length
    ||ZONES[s.highestZone]?.optional||!zoneUnlocked(s.highestZone,s.zoneId)
    ||!finite(s.playerHp,0,1e12)||!finite(s.mana,0,1e12)
    ||!finite(s.seed,-1e12,1e12)||!Number.isSafeInteger(s.sequence)||s.sequence<0)
    throw Error('角色数据无效。');
  if(!Array.isArray(s.inventory)||s.inventory.length>bagItemLimit(s)
    ||!plain(s.equipment)||Object.keys(s.equipment).length!==SLOTS.length
    ||SLOTS.some(slot=>!Object.hasOwn(s.equipment,slot.id))
    ||!plain(s.gemInstances)||!plain(s.gemRuntime)
    ||!plain(s.pobActiveSkillState)
    ||Object.keys(s.pobActiveSkillState).some(id=>!Object.hasOwn(s.gemInstances,id))
    ||!plain(s.deployments)||!Array.isArray(s.allocated)
    ||s.allocated.some(id=>typeof id!=='string')
    ||!Array.isArray(s.ascAllocated)
    ||s.ascAllocated.some(id=>typeof id!=='string'))
    throw Error('行囊、宝石实例、运行状态或部署数据无效。');
  const ids=validateEquipmentItems(
    [...s.inventory,...Object.values(s.equipment).filter(Boolean)]);
  validateGemInstances(s);
  // Autosave and import use the same live-action contract. A new
  // delayed-cast field cannot silently save a character it cannot load.
  validateActiveClock(s,activeGemContexts(s));
  validateActiveEffects({elapsed:s.elapsed,gemInstances:s.gemInstances,
    warcryExerts:s.warcryExerts,...persistedActiveFields(s)});
  try{restoreOrbs(s.charges);}catch{throw Error('三色球记录无效。');}
  return ids;
}
// Validate the shared half of a state (stash/currency/league stock/
// shared gems) without serializing it into the character save.
// Character fields are validated by validateCharacterState; ids
// already used by the character are passed in so a stash item can
// never collide with a bag/equipped item.
export function validateSharedState(s,characterIds=new Set()){
  validateSharedStock(s,characterIds);
  validateGemInstances(s);
  return true;
}
function validateSharedStock(s,characterIds){
  if(!Array.isArray(s.stash))throw Error('共享仓库无效。');
  validateEquipmentItems(s.stash,new Set(characterIds));
  if(!s.currency||typeof s.currency!=='object'||Array.isArray(s.currency)
    ||Object.entries(s.currency).some(([id,count])=>
      !CURRENCIES.some(c=>c.id===id)||!Number.isInteger(count)
      ||count<0||count>1e9))
    throw Error('共享通货无效。');
  normalizeLeagueState(s.league??createLeagueState());
}
// One save-validation entry: character + shared halves, id collision
// across both. Autosave and any future caller use this, never the
// two halves separately with hand-passed id sets.
export function validateSaveState(s){
  const ids=validateCharacterState(s);
  // Character validation already checks both gem tables and references.
  validateSharedStock(s,ids);
  return true;
}
function persistedActiveFields(s){
  if(s.activeEffects!==undefined&&!Array.isArray(s.activeEffects))
    throw Error('主动效果状态无效。');
  if(s.warcryEvents!==undefined&&!Array.isArray(s.warcryEvents))
    throw Error('战吼事件日志无效。');
  return {activeEffects:(s.activeEffects||[]).filter(effect=>effect?.until>s.elapsed),
    warcryEvents:(s.warcryEvents||[]).filter(entry=>entry&&s.elapsed-entry.at<4)};
}
export function serializeGame(s,options={}){
  if(s.sandbox!==undefined)throw Error('沙盒副本不能保存为正式角色。');
  repairEntityIds(s);
  // Persist a valid manual-placement layout for every bag/stash item,
  // including ones that entered through paths that do not settle them.
  ensureGridLayout(s);
  const save={...s,lastSaved:Date.now(),...persistedActiveFields(s)};
  delete save.pendingExertWarcries;delete save.pendingGuardExplosions;
  delete save.damageFloatEvents;delete save.damageFloatSeq;
  delete save.lastPlayerAction;delete save.lastEnemyAction;
  // league 的 currency/inventory 是运行时引用（单库存接线），不进存档，
  // 否则通货与行囊会在存档里复制一份。
  if(save.league){save.league={...save.league};
    delete save.league.currency;delete save.league.inventory;
    delete save.league.inventoryCapacity;}
  // Roster saves omit the shared half (stash/currency/league stock/
  // shared gems): the roster stores it once at its own level, and
  // embedding it in every character save duplicated megabytes and
  // could push localStorage past quota. Exported saves stay full.
  // Currency is written sparse (non-zero only); deserialize refills.
  if(save.currency)save.currency=Object.fromEntries(
    Object.entries(save.currency).filter(([,count])=>count));
  if(options.omitShared){
    delete save.stash;delete save.currency;delete save.sharedGemInstances;
    if(save.league)for(const field of LEAGUE_SHARED_FIELDS)
      delete save.league[field];
  }
  delete save.skillId;delete save.supports;delete save.gems;delete save.gemQuality;
  // 过滤器只存文本与开关，解析结果读档时重算，避免存档翻倍。
  save.lootFilterLibrary=(Array.isArray(save.lootFilterLibrary)?save.lootFilterLibrary:[]).map(entry=>({id:entry.id,name:entry.name,text:entry.text,copyOf:entry.copyOf||null}));
  if(save.lootFilter){
    // A selected library filter's text already lives in the library
    // entry; writing it again in lootFilter doubled a 137-174 KB
    // preset copy in every save. Deserialize refills from the entry.
    const inLibrary=save.lootFilter.customId&&save.lootFilterLibrary
      .some(entry=>entry.id===save.lootFilter.customId
        &&entry.text===save.lootFilter.text);
    save.lootFilter={enabled:!!save.lootFilter.enabled,
      text:inLibrary?'':save.lootFilter.text||'',
      preset:save.lootFilter.preset||null,copyOf:save.lootFilter.copyOf||null,
      customId:save.lootFilter.customId||null,name:save.lootFilter.name||null};
  }
  return JSON.stringify(save);
}
export function deserializeGame(text){
  return restoreGameState(parseGameSave(text));
}
// A roster stores shared stock once. Parse its character snapshot, merge
// that stock, then run this same restore pipeline once instead of fully
// loading an incomplete character and serializing/loading it again.
export function parseGameSave(text){
  let raw;
  try{raw=JSON.parse(text);}catch{throw Error('存档不是有效的 JSON 文件。');}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))
    throw Error('存档版本或角色数据无效。');
  return raw;
}
export function restoreGameState(raw){
  if(raw?.sandbox!==undefined)throw Error('沙盒副本不能导入为正式角色。');
  if(!raw||raw.version!==VERSION||!CLASSES.some(c=>c.id===raw.classId)||!Number.isInteger(raw.level)||raw.level<1||raw.level>100)throw Error('存档版本或角色数据无效。');
  if(['skillId','supports','gems','gemQuality'].some(key=>Object.hasOwn(raw,key)))throw Error('存档包含由宝石实例派生的字段。');
  if(raw.passiveTreeVersion!==TREE_VERSION||raw.treeMigration319!==undefined)
    throw Error('天赋数据版本不符，请使用当前版本新建角色。');
  if(raw.warcries!==undefined)throw Error('旧战吼存档字段已删除。');
  checkLifeLog(raw);
  validateImpaleWither(raw);
  restoreStrategy(raw);
  restoreAllies(raw);
  restoreHunt(raw);
  if(raw.offerings===undefined)raw.offerings=0;
  if(!Number.isInteger(raw.offerings)||raw.offerings<0||raw.offerings>1e6)throw Error('女神的祭品数量无效。');
  // 出售设置已去掉（全走过滤器）：旧字段读档删除，不再判定。
  delete raw.autoSalvage;delete raw.autoSellTier;
  if(raw.filterProtect===undefined)raw.filterProtect=true;
  if(typeof raw.filterProtect!=='boolean')throw Error('过滤器保护设置无效。');
  if(raw.filterProtectTier===undefined)raw.filterProtectTier=LOOT_TUNING.filterProtectTier;
  if(!Number.isInteger(raw.filterProtectTier)||raw.filterProtectTier<0||raw.filterProtectTier>5)throw Error('过滤器保护档位无效。');
  if(raw.lootFilterLibrary===undefined)raw.lootFilterLibrary=[];
  if(!Array.isArray(raw.lootFilterLibrary)||raw.lootFilterLibrary.length>50
    ||raw.lootFilterLibrary.some(entry=>!entry||typeof entry!=='object'
      ||typeof entry.id!=='string'||!entry.id||entry.id.length>160
      ||cleanLootFilterName(entry.name)!==entry.name
      ||typeof entry.text!=='string'||!entry.text||entry.text.length>2000000
      ||(entry.copyOf!=null&&!lootFilterPreset(entry.copyOf))
      ||!parseLootFilter(entry.text).blocks.length)
    ||new Set(raw.lootFilterLibrary.map(entry=>entry.id)).size!==raw.lootFilterLibrary.length
    ||new Set(raw.lootFilterLibrary.map(entry=>entry.name)).size!==raw.lootFilterLibrary.length)
    throw Error('玩家过滤器库无效。');
  raw.lootFilterLibrary=raw.lootFilterLibrary.map(entry=>({id:entry.id,
    name:entry.name,text:entry.text,copyOf:entry.copyOf||null}));
  if(raw.lootFilter===undefined)raw.lootFilter={enabled:false,text:'',preset:null,copyOf:null,customId:null,name:null,parsed:null};
  if(!raw.lootFilter||typeof raw.lootFilter.enabled!=='boolean'||typeof raw.lootFilter.text!=='string'
    ||raw.lootFilter.text.length>2000000
    ||(raw.lootFilter.preset!=null&&!lootFilterPreset(raw.lootFilter.preset))
    ||(raw.lootFilter.copyOf!=null&&!lootFilterPreset(raw.lootFilter.copyOf))
    ||(raw.lootFilter.preset&&raw.lootFilter.text)
    ||(raw.lootFilter.preset&&raw.lootFilter.copyOf)
    ||(raw.lootFilter.copyOf&&!raw.lootFilter.text&&!raw.lootFilter.customId)
    ||(raw.lootFilter.customId!=null&&typeof raw.lootFilter.customId!=='string')
    ||(raw.lootFilter.name!=null&&cleanLootFilterName(raw.lootFilter.name)!==raw.lootFilter.name)
    ||(raw.lootFilter.preset&&(raw.lootFilter.customId||raw.lootFilter.name))
    ||(!raw.lootFilter.text&&!raw.lootFilter.customId&&raw.lootFilter.name))
    throw Error('过滤器设置无效。');
  raw.lootFilter.preset=raw.lootFilter.preset||null;
  raw.lootFilter.copyOf=raw.lootFilter.copyOf||null;
  raw.lootFilter.customId=raw.lootFilter.customId||null;
  raw.lootFilter.name=raw.lootFilter.name||null;
  if(raw.lootFilter.text&&!raw.lootFilter.customId)throw Error('过滤器缺少玩家库引用。');
  if(raw.lootFilter.customId){
    const entry=raw.lootFilterLibrary.find(item=>item.id===raw.lootFilter.customId);
    if(!entry||(raw.lootFilter.text&&entry.text!==raw.lootFilter.text)
      ||entry.name!==raw.lootFilter.name
      ||(entry.copyOf||null)!==raw.lootFilter.copyOf)
      throw Error('过滤器设置无效。');
    raw.lootFilter.text=entry.text;
  }
  raw.lootFilter.parsed=raw.lootFilter.preset
    ?parseLootFilter(lootFilterPreset(raw.lootFilter.preset).text)
    :raw.lootFilter.text?parseLootFilter(raw.lootFilter.text):null;
  raw.lootFilter.report=raw.lootFilter.parsed?.report;
  // Skill fallback deleted 2026-12-30; old fallback fields are invalid,
  // not migrated (no old-save compatibility).
  if(raw.savedLink!==undefined||raw.sandboxSavedGem!==undefined)
    throw Error('技能回退字段已删除。');
  if(raw.socketSlot===undefined)raw.socketSlot=null;
  if(raw.socketSlot!==null&&(typeof raw.socketSlot!=='string'||!Object.hasOwn(SOCKET_CAP,raw.socketSlot)))throw Error('插槽部位无效。');
  if(!Array.isArray(raw.inventory)||raw.inventory.length>bagItemLimit(raw)||!raw.equipment||!raw.gemInstances||typeof raw.gemInstances!=='object'||Array.isArray(raw.gemInstances))throw Error('行囊、装备或宝石实例数据无效。');
  repairEntityIds(raw);
  try{validateGemInstances(raw);}catch(error){throw Error(`宝石实例或孔位引用无效：${error.message}`);}
  syncSkillProjection(raw);
  try{raw.charges=restoreOrbs(raw.charges);}catch{throw Error('三色球记录无效。');}
  if(raw.leech===undefined)raw.leech=createLeechState();
  try{raw.leech=validateLeechState(raw.leech);}catch{throw Error('偷取状态无效。');}
  if(['life','mana'].some(k=>raw.leech[k].some(x=>x.time>3)))throw Error('偷取记录时长无效。');
  const finite=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
  if(!raw.recent||typeof raw.recent!=='object'||Array.isArray(raw.recent)||
    Object.entries(raw.recent).some(([key,time])=>!recentKeys.has(key)||!finite(time,0,raw.elapsed)))throw Error('近期战斗事件无效。');
  for(const key of ['elusiveUntil','elusiveAt','unholyMightUntil','smokeCloudUntil','arcaneSurgeUntil','intimidateNextUntil','alchemistGeniusUntil','trapThrowMoveSpeedUntil']){
    if(raw[key]===undefined)raw[key]=0;
    if(!finite(raw[key],0,raw.elapsed+120))throw Error('增益计时无效。');
  }
  if(raw.arcaneSurgeSpentByInstance===undefined)raw.arcaneSurgeSpentByInstance={};
  if(!raw.arcaneSurgeSpentByInstance||typeof raw.arcaneSurgeSpentByInstance!=='object'
    ||Array.isArray(raw.arcaneSurgeSpentByInstance)
    ||Object.entries(raw.arcaneSurgeSpentByInstance).some(([id,v])=>!Object.hasOwn(raw.gemInstances,id)||!finite(v,0,1e6)))
    throw Error('秘术增强累计无效。');
  validateSupportState(raw, raw.elapsed, finite);
  if(raw.channelSkillId===undefined)raw.channelSkillId=null;
  if(raw.channelSkillId!==null&&typeof raw.channelSkillId!=='string')throw Error('引导状态无效。');
  for(const key of ['channelSeconds','channelSecondAcc']){
    if(raw[key]===undefined)raw[key]=0;
    if(!finite(raw[key],0,1e6))throw Error('引导计时无效。');
  }
  if(raw.curseRemovedEnemyStartedAt===undefined)raw.curseRemovedEnemyStartedAt=null;
  if(raw.curseRemovedEnemyStartedAt!==null&&!finite(raw.curseRemovedEnemyStartedAt,0,raw.elapsed))throw Error('移除诅咒记录无效。');
  if(raw.intensitySkillId===undefined)raw.intensitySkillId=null;
  if(raw.intensitySkillId!==null&&typeof raw.intensitySkillId!=='string')throw Error('强度状态无效。');
  if(raw.intensityStacks===undefined)raw.intensityStacks=0;
  if(!Number.isInteger(raw.intensityStacks)||raw.intensityStacks<0||raw.intensityStacks>20)throw Error('强度层数无效。');
  // Trap/mine/banner state defaults + validation (2026-12-27).
  if(raw.mineDetonateThreshold===undefined)raw.mineDetonateThreshold=5;
  if(!Number.isInteger(raw.mineDetonateThreshold)
    ||raw.mineDetonateThreshold<1||raw.mineDetonateThreshold>200)
    throw Error('地雷引爆阈值无效。');
  // Valour cap is build-dependent (VALOUR_MAX + maxValourBonus, tree
  // alone adds 55); validation only bounds it generously.
  if(raw.valour===undefined)raw.valour=0;
  if(!finite(raw.valour,0,VALOUR_MAX+1000))throw Error('英勇值无效。');
  if(raw.mineDetonationLog===undefined)raw.mineDetonationLog=[];
  if(!Array.isArray(raw.mineDetonationLog)||raw.mineDetonationLog.length>10000
    ||raw.mineDetonationLog.some(at=>!finite(at,0,raw.elapsed)))
    throw Error('地雷引爆记录无效。');
  if(raw.placedBanner===undefined)raw.placedBanner=null;
  if(raw.placedBanners===undefined
    ||(Array.isArray(raw.placedBanners)&&!raw.placedBanners.length
      &&raw.placedBanner))
    raw.placedBanners=raw.placedBanner?[raw.placedBanner]:[];
  if(!Array.isArray(raw.placedBanners)||raw.placedBanners.length>2
    ||new Set(raw.placedBanners.map(banner=>banner?.id)).size
      !==raw.placedBanners.length)
    throw Error('已插旗帜状态无效。');
  for(const banner of raw.placedBanners){
    if(!banner||!isBannerId(banner.id)
      ||!Number.isInteger(banner.level)||banner.level<1||banner.level>40
      ||!Number.isInteger(banner.quality)||banner.quality<0||banner.quality>40
      ||!finite(banner.valour,0,VALOUR_MAX+1000)
      ||!finite(banner.until,0,raw.elapsed+1e9+3600)
      ||(banner.lingerUntil!==undefined
        &&!finite(banner.lingerUntil,0,raw.elapsed+1e9+3600)))
      throw Error('已插旗帜状态无效。');
  }
  raw.placedBanner=raw.placedBanners.at(-1)||null;
  if(raw.bannerStages===undefined)raw.bannerStages={};
  if(!raw.bannerStages||typeof raw.bannerStages!=='object'
    ||Array.isArray(raw.bannerStages)
    ||Object.entries(raw.bannerStages).some(([id,value])=>
      !isBannerId(id)||!finite(value,0,VALOUR_MAX+1000)))
    throw Error('旗帜阶段无效。');
  if(raw.dreadFortifyBonus===undefined)raw.dreadFortifyBonus=0;
  if(raw.dreadFortifyUntil===undefined)raw.dreadFortifyUntil=0;
  if(!finite(raw.dreadFortifyBonus,0,100)
    ||!finite(raw.dreadFortifyUntil,0,raw.elapsed+3600))
    throw Error('恐惧旗帜护体状态无效。');
  if(raw.bannerStageGainLog===undefined)raw.bannerStageGainLog=[];
  if(!Array.isArray(raw.bannerStageGainLog)
    ||raw.bannerStageGainLog.length>5
    ||raw.bannerStageGainLog.some(at=>!finite(at,0,raw.elapsed)))
    throw Error('旗帜阶段记录无效。');
  if(raw.forceDetonateMines!==undefined
    &&typeof raw.forceDetonateMines!=='boolean')
    throw Error('地雷引爆标记无效。');
  if(raw.siphoningTrap!==undefined&&raw.siphoningTrap!==null){
    const siphon=raw.siphoningTrap;
    if(!siphon||!finite(siphon.until,0,raw.elapsed+120)
      ||!finite(siphon.lifeRegen,0,1e9)||!finite(siphon.manaRegen,0,1e9))
      throw Error('虹吸陷阱状态无效。');
  }
  if(raw.unleashSeals===undefined)raw.unleashSeals=0;
  if(!Number.isInteger(raw.unleashSeals)||raw.unleashSeals<0||raw.unleashSeals>10)throw Error('解放印记无效。');
  for(const key of ['unleashSealAcc','unleashSealAt']){
    if(raw[key]===undefined)raw[key]=0;
    if(!finite(raw[key],0,raw.elapsed+10))throw Error('解放印记计时无效。');
  }
  if(raw.playerImpales===undefined)raw.playerImpales=[];
  if(!Array.isArray(raw.playerImpales)||raw.playerImpales.length>100
    ||raw.playerImpales.some(layer=>!layer||!finite(layer.damage,0,1e12)
      ||!Number.isInteger(layer.hits)||layer.hits<0||layer.hits>5
      ||!finite(layer.remaining,0,8)))throw Error('玩家穿刺无效。');
  if(raw.elusivePeak===undefined)raw.elusivePeak=0;
  if(!finite(raw.elusivePeak,0,10))throw Error('灵巧效果无效。');
  if(raw.graspingVines===undefined)raw.graspingVines=0;
  if(!Number.isInteger(raw.graspingVines)||raw.graspingVines<0||raw.graspingVines>10)throw Error('缠绕藤蔓无效。');
  if(raw.recentKills===undefined)raw.recentKills=[];
  if(!Array.isArray(raw.recentKills)||raw.recentKills.length>1000
    ||raw.recentKills.some(at=>!finite(at,0,raw.elapsed)))throw Error('近期击杀记录无效。');
  for(const key of ['recentShockedKills','recentShockNonShocked']){
    if(raw[key]===undefined)raw[key]=[];
    if(!Array.isArray(raw[key])||raw[key].length>1000
      ||raw[key].some(at=>!finite(at,0,raw.elapsed)))throw Error('近期感电记录无效。');
  }
  if(raw.pendingExplosion===undefined)raw.pendingExplosion=null;
  if(raw.pendingExplosion!==null&&(!raw.pendingExplosion
    ||!finite(raw.pendingExplosion.amount,0,1e12)
    ||!['physical','fire','cold','lightning','chaos'].includes(raw.pendingExplosion.type)))throw Error('待结算爆炸无效。');
  if(raw.pendingExplosions===undefined)raw.pendingExplosions=[];
  if(!Array.isArray(raw.pendingExplosions)||raw.pendingExplosions.length>5
    ||raw.pendingExplosions.some(pending=>!pending||!finite(pending.amount,0,1e12)
    ||!['physical','fire','cold','lightning','chaos'].includes(pending.type)))throw Error('待结算爆炸无效。');
  if(raw.guardWasActive===undefined)raw.guardWasActive=false;
  if(typeof raw.guardWasActive!=='boolean')throw Error('守卫状态无效。');
  if(raw.clusterSecondAcc===undefined)raw.clusterSecondAcc=0;
  if(!finite(raw.clusterSecondAcc,0,1))throw Error('星团计时无效。');
  if(!finite(raw.wardBrokenUntil,0,raw.elapsed+WARD_DELAY))throw Error('结界恢复时间无效。');
  if(!finite(raw.clearProgress,0,.25)||raw.clearProgress>=.25)throw Error('清群进度无效。');
  for(const [id,{duration,delay}] of Object.entries(TACTICS)){
    const until=raw[id+'Until']??0,ready=raw[id+'ReadyAt']??0;
    const cast=raw[id==='ward'?'guardCast':'flareCast'];
    const maxDuration=id==='ward'?duration*4:duration;
    // Cooldown and duration are locked at cast time, including after a passive refund or gear change.
    if(cast){
      if(!finite(cast.at,0,raw.elapsed)||!finite(cast.duration,duration,maxDuration)||!finite(cast.delay,0,delay)||
        !finite(ready,0,raw.elapsed+delay)||!finite(until,0,raw.elapsed+maxDuration)||
        Math.abs(ready-(cast.at+cast.delay))>1e-7||until!==0&&Math.abs(until-(cast.at+cast.duration))>1e-7)throw Error('战术计时无效。');
    }else if(!finite(until,0,raw.elapsed+maxDuration)||!finite(ready,0,raw.elapsed+delay))throw Error('战术计时无效。');
  }
  delete raw.gold;
  delete raw.historyJewel; // self-made history jewel removed (B11); no migration
  for(const [key,max]of [['xp',1e12],['elapsed',1e12],['kills',1e10],['deaths',1e10],['bossKills',1e10],['playerHp',1e9],['lastSaved',Date.now()+86400000],['seed',4294967295],['sequence',1e12],['recovery',8],['attackTimer',10],['enemyTimer',10]])if(!finite(raw[key],0,max))throw Error(`存档字段 ${key} 无效。`);
  if(!Number.isInteger(raw.zoneId)||!Number.isInteger(raw.highestZone)||raw.zoneId<0||raw.highestZone<0||raw.highestZone>FINAL_ZONE||ZONES[raw.highestZone]?.optional||!zoneUnlocked(raw.highestZone,raw.zoneId))throw Error('区域进度无效。');
  if(!Array.isArray(raw.allocated)||!raw.allocated.includes(CLASS_START_NODES[raw.classId])||new Set(raw.allocated).size!==raw.allocated.length||raw.allocated.some(id=>!nodeMap.has(id)||isOtherClassStart(nodeMap.get(id),raw.classId)))throw Error('天赋数据无效。');
  if(!connectedWithLeap(raw,raw.allocated))throw Error('天赋节点未连接到职业起点。');
  if(typeof raw.passiveRebuild!=='boolean')throw Error('天赋重置记录无效。');
  validateMasteries(raw);
  // skillId is derived from equipped gems by syncSkillProjection above:
  // null (no active gem) is valid, and an incompatible/unmet gem stays
  // socketed but paused instead of invalidating the save.
  const savedSkill=skillForId(raw.skillId);
  if(raw.skillId!==null&&!savedSkill)throw Error('技能无效。');
  if(raw.ascendancy!==null&&(!CLASSES.find(c=>c.id===raw.classId).ascendancies.some(a=>a.id===raw.ascendancy)||raw.level<20))throw Error('升华数据无效。');
  {
    const tree=ascTree(raw),byId=new Map(tree.map(n=>[n.id,n]));
    const start=tree.find(n=>n.start);
    if(!Array.isArray(raw.ascAllocated)
      ||new Set(raw.ascAllocated).size!==raw.ascAllocated.length
      ||raw.ascAllocated.length>ascPoints(raw)
      ||raw.ascAllocated.some(id=>!byId.has(id)||byId.get(id).start))
      throw Error('升华天赋数据无效。');
    const seen=new Set(start?[start.id]:[]),queue=[...seen];
    const kept=new Set(raw.ascAllocated);
    for(let i=0;i<queue.length;i++)
      for(const next of byId.get(queue[i])?.connections||[])
        if(kept.has(next)&&!seen.has(next)){seen.add(next);queue.push(next);}
    if(raw.ascAllocated.some(id=>!seen.has(id)))
      throw Error('升华天赋未连接到升华起点。');
  }
  // Removed currencies (e.g. Orb of Unmaking with the atlas tree) are
  // dropped from legacy saves instead of rejecting them.
  if(raw.currency===undefined)raw.currency={};
  if(raw.currency)for(const id of Object.keys(raw.currency))if(!CURRENCIES.some(c=>c.id===id))delete raw.currency[id];
  if(raw.currency)for(const c of CURRENCIES)if(raw.currency[c.id]===undefined)raw.currency[c.id]=0;
  if(!raw.currency||Object.keys(raw.currency).length!==CURRENCIES.length)throw Error('通货目录无效。');
  for(const c of CURRENCIES)if(!finite(raw.currency?.[c.id],0,1e9)||!Number.isInteger(raw.currency[c.id]))throw Error('通货数据无效。');
  if(raw.benchUnlocks===undefined)raw.benchUnlocks=[];
  if(!Array.isArray(raw.benchUnlocks)||raw.benchUnlocks.length>732||new Set(raw.benchUnlocks).size!==raw.benchUnlocks.length||raw.benchUnlocks.some(id=>pobMod(id)?.source!=='bench'))throw Error('工艺台配方解锁数据无效。');
  for(const key of ['zoneKills','bosses'])if(!Array.isArray(raw[key])||raw[key].length!==ZONES.length||raw[key].some(v=>!finite(v,0,1e10)||!Number.isInteger(v)))throw Error('区域计数无效。');
  if(raw.bosses.some((clears,zone)=>clears>0&&!zoneUnlocked(raw.highestZone,zone)))throw Error('首领记录超出已解锁区域。');
  validateJewels(raw);
  if(passivePointSpend(raw)>totalPassiveBudget(raw))throw Error('天赋数据无效。');
  if(!Array.isArray(raw.inventory)||raw.inventory.length>bagItemLimit(raw)||!raw.equipment||!raw.gemInstances||typeof raw.gemInstances!=='object'||Array.isArray(raw.gemInstances)||!raw.gemRuntime||typeof raw.gemRuntime!=='object'||Array.isArray(raw.gemRuntime)||!raw.pobActiveSkillState||typeof raw.pobActiveSkillState!=='object'||Array.isArray(raw.pobActiveSkillState)||Object.keys(raw.pobActiveSkillState).some(id=>!Object.hasOwn(raw.gemInstances,id))||!raw.deployments)throw Error('行囊、宝石实例、运行状态或部署数据无效。');
  if(raw.stunTimer===undefined)raw.stunTimer=0;if(!finite(raw.stunTimer,0,.35))throw Error('晕眩状态无效。');
  if(raw.playerAilments&&raw.playerAilments.chillEffect===undefined)
    raw.playerAilments.chillEffect=0;
  if(raw.riftTier===undefined)raw.riftTier=0;if(raw.timeRemainder===undefined)raw.timeRemainder=0;
  if(!Number.isInteger(raw.riftTier)||raw.riftTier<0||raw.riftTier>30||(raw.riftTier>0&&raw.bosses[FINAL_ZONE]<1)||!finite(raw.timeRemainder,0,.25))throw Error('裂隙层级或模拟时钟无效。');
  if(Object.keys(raw.equipment).length!==SLOTS.length)throw Error('装备栏数量无效。');
  if(!Array.isArray(raw.stash))raw.stash=[];
  validateEquipmentItems([...raw.inventory,...raw.stash,
    ...Object.values(raw.equipment).filter(Boolean)],new Set(),raw.version);
  for(const {id} of SLOTS){
    const item=raw.equipment[id];
    if(item===null||item?.slot===id||isRingSlot(id)&&isRingSlot(item?.slot))continue;
    if(id==='offhand'&&item?.slot==='weapon')continue;
    throw Error('装备栏无效。');
  }
  for(const runtime of Object.values(raw.gemRuntime)){
    if(runtime&&typeof runtime==='object'){
      if(runtime.trapCharges===undefined)runtime.trapCharges=TRAP_CHARGE_CAP;
      if(runtime.trapChargeTimer===undefined)runtime.trapChargeTimer=0;
      if(runtime.soulPreventionRemaining!==undefined
        &&runtime.vaalBaseCooldownRemaining===undefined)
        runtime.vaalBaseCooldownRemaining=0;
    }
  }
  try{validateGemRuntime(raw);}catch(error){throw Error('宝石运行状态无效：'+error.message);}
  const restoredGemContexts=activeGemContexts(raw);
  validateActiveClock(raw, restoredGemContexts);
  if(!validateDeployments(raw.deployments)||raw.deployments.elapsed!==raw.elapsed||
      raw.deployments.instances.some(instance=>!Object.hasOwn(raw.gemInstances,instance.sourceId))||
      (raw.enemy?raw.deployments.targetAt!==raw.enemy.startedAt:raw.deployments.targetAt!==null))throw Error('部署状态无效。');
  for (const deployment of raw.deployments.instances) {
    const definitionId = raw.gemInstances[deployment.sourceId].definitionId;
    const mine = POB_PERSISTENT_EFFECT_GEMS.find(gem => gem.id === definitionId)?.mine;
    if (mine) {
      const source = resolvePersistentDeployment(definitionId);
      // Count/duration scale with Minefield, additional mines and
      // mine duration modifiers since the threshold system landed.
      if (deployment.kind !== 'mine' || deployment.interval !== source.detonationDelay ||
          !(deployment.duration >= source.mineDuration * .5) || deployment.count < 1 ||
          deployment.cooldown !== 0 ||
          !restoredGemContexts.some(context => context.instance.id === deployment.sourceId)) throw Error('地雷部署状态无效。');
    } else if (deployment.kind === 'mine'
        && !(Number.isFinite(deployment.interval) && deployment.interval > 0
          && deployment.interval <= 2 && deployment.count >= 1))
      throw Error('地雷部署来源无效。');
  }
  if (!['blood','sand'].includes(raw.stance) || !finite(raw.stanceReadyAt, 0, raw.elapsed + 200)) throw Error('姿态或切换冷却无效。');
  if(!compatibleHands(raw.equipment.weapon,raw.equipment.offhand))throw Error('主副手搭配无效。');

  if(raw.lootStats!==undefined){
    if(!raw.lootStats||typeof raw.lootStats!=='object'||Array.isArray(raw.lootStats))throw Error('掉落统计无效。');
    for(const key of ['drops','retained','salvaged','replacements','protected'])if(!finite(raw.lootStats[key],0,1e12)||!Number.isInteger(raw.lootStats[key]))throw Error('掉落统计无效。');
    if(raw.lootStats.uniques===undefined)raw.lootStats.uniques=0;
    if(!finite(raw.lootStats.uniques,0,1e12)||!Number.isInteger(raw.lootStats.uniques))throw Error('掉落统计无效。');
    if(raw.lootStats.dry!==undefined&&!finite(raw.lootStats.dry,0,2.5))throw Error('掉落进度无效。');
  }
  for(const k of ['running','autoAdvance'])if(typeof raw[k]!=='boolean')throw Error('设置无效。');
  if(raw.damageFloatMode===undefined)raw.damageFloatMode=raw.damageFloatMerged?'merged':'independent';
  delete raw.damageFloatMerged;
  if(!['independent','merged','hidden'].includes(raw.damageFloatMode))throw Error('设置无效。');
  delete raw.damageFloatEvents;delete raw.damageFloatSeq;
  delete raw.lastPlayerAction;delete raw.lastEnemyAction;
  if(raw.enemy&&!validateThreat(raw.enemy.threat))throw Error('敌人仇恨状态无效。');
  if(raw.enemy){const e=raw.enemy;if(typeof e.name!=='string'||e.name.length>80||!finite(e.hp,0,1e9)||!finite(e.maxHp,1,1e9)||e.hp>e.maxHp||!finite(e.damage,0,1e7)||!finite(e.interval,.25,10)||typeof e.isBoss!=='boolean')throw Error('敌人数据无效。');
    if(e.pack!==undefined){const pk=e.pack;
      if(!pk||!Number.isInteger(pk.size)||pk.size<1||pk.size>30||!Number.isInteger(pk.alive)||pk.alive<0||pk.alive>pk.size
        ||!finite(pk.memberHp,0,1e9)||!finite(pk.minionHp,0,1e9)||!finite(pk.minionMaxHp,0,1e9)||!finite(pk.lastHp,0,1e9)
        ||typeof pk.leaderAlive!=='boolean'||!['leader','pool'].includes(pk.phase)
        ||!Number.isInteger(pk.looted)||pk.looted<0||pk.looted>pk.size+1)throw Error('怪群数据无效。');
      pk.summary??={equip:0,currency:0};}for(const key of ['startedAt','directDamage','dotDamage','cullDamage'])if(e[key]!==undefined&&!finite(e[key],0,key==='startedAt'?raw.elapsed:1e12))throw Error('敌人战斗统计无效。');}
  if(raw.combatTelemetry!==undefined){if(!Array.isArray(raw.combatTelemetry)||raw.combatTelemetry.length>8)throw Error('战斗记录无效。');for(const entry of raw.combatTelemetry)if(!entry||typeof entry.name!=='string'||entry.name.length>80||typeof entry.isBoss!=='boolean'||!finite(entry.seconds,.25,1e9)||!finite(entry.direct,0,1e12)||!finite(entry.dot,0,1e12)||!finite(entry.cull,0,1e12)||!finite(entry.total,0,1e12)||!finite(entry.dps,0,1e12)||!finite(entry.at,0,raw.elapsed)||Math.abs(entry.total-entry.direct-entry.dot-entry.cull)>.03||Math.abs(entry.dps-entry.total/entry.seconds)>.03)throw Error('战斗记录无效。');}
  for(const [key,max] of [['barrier',1e9],['fortifyTimer',30],['fortifyStacks',40],['ghostCooldown',2],['flaskHealing',30],['flaskHealingRate',1e9],['actionCount',1e12]])if(!finite(raw[key],0,max))throw Error('战斗机制状态无效。');
  if(!Number.isInteger(raw.fortifyStacks)||(raw.fortifyStacks>0&&raw.fortifyTimer<=0)||(raw.fortifyStacks===0&&raw.fortifyTimer>0))throw Error('护体层数无效。');
  if(!finite(raw.onslaughtUntil,0,raw.elapsed+3600))throw Error('猛攻持续时间无效。');
  if(!finite(raw.fieldMedicineReadyAt,0,raw.elapsed+1))throw Error('战地医术药剂充能时间无效。');
  if(raw.ghostShrouds!==undefined&&(!Number.isInteger(raw.ghostShrouds)||raw.ghostShrouds<0||raw.ghostShrouds>3))throw Error('鬼魅帷幕无效。');
  if(raw.lastAttackHitAt!==undefined&&!finite(raw.lastAttackHitAt,-10,raw.elapsed))throw Error('攻击命中记录无效。');
  if(raw.elementalOverloadUntil!==undefined){
    if(!raw.elementalOverloadUntil||typeof raw.elementalOverloadUntil!=='object'||Array.isArray(raw.elementalOverloadUntil)||Object.keys(raw.elementalOverloadUntil).length>64)throw Error('元素超载记录无效。');
    for(const [k,v] of Object.entries(raw.elementalOverloadUntil))if(k.length>80||!finite(v,0,raw.elapsed+8))throw Error('元素超载记录无效。');
  }
  if(raw.divineShieldPrevented!==undefined){
    if(!Array.isArray(raw.divineShieldPrevented)||raw.divineShieldPrevented.length>512)throw Error('神圣护盾记录无效。');
    for(const entry of raw.divineShieldPrevented)if(!entry||!finite(entry.at,0,raw.elapsed)||!finite(entry.amount,0,1e9))throw Error('神圣护盾记录无效。');
  }
  if(raw.untiringPrevented!==undefined){
    if(!Array.isArray(raw.untiringPrevented)||raw.untiringPrevented.length>512)throw Error('勇士再生记录无效。');
    for(const entry of raw.untiringPrevented)if(!entry||!finite(entry.at,0,raw.elapsed)||!finite(entry.amount,0,1e9))throw Error('勇士再生记录无效。');
  }
  if(raw.pendingMarkTransfer===undefined)raw.pendingMarkTransfer=null;
  if(raw.pendingMarkTransfer!==null&&(!raw.pendingMarkTransfer
    ||typeof raw.pendingMarkTransfer.id!=='string'
    ||raw.pendingMarkTransfer.id.length>80
    ||!raw.pendingMarkTransfer.entry
    ||!finite(raw.pendingMarkTransfer.entry.until,0,raw.elapsed+3600)))
    throw Error('印记转移记录无效。');
  if(raw.enemy?.ruptures!==undefined
    &&(!Array.isArray(raw.enemy.ruptures)||raw.enemy.ruptures.length>3
      ||raw.enemy.ruptures.some(remaining=>!finite(remaining,0,3))))
    throw Error('撕裂记录无效。');
  if(raw.letheDotSince!==undefined&&!finite(raw.letheDotSince,0,raw.elapsed))throw Error('遗忘之影记录无效。');
  if(raw.enemy?.chillSeconds!==undefined&&!finite(raw.enemy.chillSeconds,0,1e9))throw Error('冰缓累计无效。');
  if(raw.enemy){
    const e=raw.enemy;
    for(const key of ['maimUntil','hinderedUntil','ashUntil','infernalAshUntil','warcryTauntUntil','intimidateUntil','scorchUntil','brittleUntil','sappedUntil','crushedUntil','unnerveUntil','debilitateUntil'])
      if(e[key]!==undefined&&!finite(e[key],0,raw.elapsed+120))throw Error('敌人减益计时无效。');
    if(e.curseRegenLessPct!==undefined&&!finite(e.curseRegenLessPct,0,1))throw Error('敌人诅咒回复削减无效。');
    if(e.hinderSlowPct!==undefined&&!finite(e.hinderSlowPct,0,1))throw Error('敌人阻碍减速无效。');
    if(e.curseGems!==undefined){
      if(!e.curseGems||typeof e.curseGems!=='object'||Array.isArray(e.curseGems))
        throw Error('敌人诅咒状态无效。');
      for(const entry of Object.values(e.curseGems)){
        if(!entry||typeof entry!=='object')throw Error('敌人诅咒条目无效。');
        if(entry.curseInc!==undefined&&!finite(entry.curseInc,-10,10))throw Error('诅咒效果增幅无效。');
        if(entry.afterHalfPct!==undefined&&!finite(entry.afterHalfPct,0,10))throw Error('诅咒后半效果无效。');
      }
    }
    for(const key of ['scorchValue','brittleValue','sappedValue','ashFireTakenPct'])
      if(e[key]!==undefined&&!finite(e[key],0,1))throw Error('敌人减益数值无效。');
    if(e.destroyed!==undefined&&typeof e.destroyed!=='boolean')throw Error('敌人摧毁标记无效。');
    if(e.clusterExposure!==undefined&&(!e.clusterExposure||typeof e.clusterExposure!=='object'
      ||Object.entries(e.clusterExposure).some(([type,until])=>
        !['fire','cold','lightning'].includes(type)||!finite(until,0,raw.elapsed+120))))
      throw Error('敌人曝露记录无效。');
  }
  if(!finite(raw.lastDamageAt,-10,raw.elapsed)||!Number.isInteger(raw.actionCount)||
    !Number.isInteger(raw.weaponSwingIndex)||raw.weaponSwingIndex<0||raw.weaponSwingIndex>1)throw Error('战斗计数无效。');
  if(raw.rechargeStartedAt!==undefined&&!finite(raw.rechargeStartedAt,0,raw.elapsed))throw Error('护盾充能时间无效。');
  if(raw.esRechargeStartedAt!==undefined&&!finite(raw.esRechargeStartedAt,0,raw.elapsed))throw Error('护盾充能开始时间无效。');
  if(raw.markedFlaskChargeAt!==undefined&&!finite(raw.markedFlaskChargeAt,0,raw.elapsed+1))throw Error('印记药剂充能时间无效。');
  if(raw.spellPayCount!==undefined&&(!Number.isSafeInteger(raw.spellPayCount)||raw.spellPayCount<0))throw Error('法术支付计数无效。');
  if(raw.manaRecoverOverTime!==undefined&&raw.manaRecoverOverTime!==null){
    const recover=raw.manaRecoverOverTime;
    if(!recover||!finite(recover.until,0,raw.elapsed+10)||!finite(recover.rate,0,1e9))
      throw Error('魔力持续回复状态无效。');
  }
  if(raw.enemy){
    const e=raw.enemy;
    if(e.minionExposedUntil!==undefined&&(!finite(e.minionExposedUntil,0,raw.elapsed+4)||
      !['fire','cold','lightning'].includes(e.minionExposureType)))throw Error('召唤物曝露记录无效。');
    if(e.equilibrium!==undefined){
      const {until,mask}=e.equilibrium||{};
      if(!finite(until,0,raw.elapsed+4)||!Number.isInteger(mask)||mask<0||mask>6)throw Error('元素之相记录无效。');
    }
    if(e.parry!==undefined&&(typeof e.parry!=='boolean'||(e.parry&&(!e.isBoss||e.swings%3!==2))))throw Error('护幕反击状态无效。');
    if(!Number.isSafeInteger(e.swings??0)||(e.swings??0)<0||!finite(e.exposedUntil??0,0,raw.elapsed+3)||!Number.isInteger(e.reaveStacks??0)||!finite(e.reaveStacks??0,0,4))throw Error('交锋进度无效。');
    if (e.mineHits !== undefined && (!Number.isSafeInteger(e.mineHits) || e.mineHits < 0)) throw Error('地雷命中计数无效。');
    if(!Number.isInteger(e.actions)||!finite(e.actions,0,1e12)||!Array.isArray(e.ailments)||e.ailments.length>4096)throw Error('敌人状态无效。');
    for(const a of e.ailments){
      if(!['poison','bleed','ignite','burn','decay','caustic','native-dot','corrupted-blood'].includes(a.kind)||!finite(a.rate,0,1e9)||!(finite(a.remaining,0,20)||(a.remaining===null&&a.kind==='native-dot'&&a.sourceActionId==='pob-righteous-fire')))throw Error('持续伤害无效。');
      if(a.sourceUnitId!==undefined&&(!Number.isSafeInteger(a.sourceUnitId)||a.sourceUnitId<1))throw Error('持续伤害来源无效。');
      if(a.damageType!==undefined&&!['physical','fire','cold','lightning','chaos'].includes(a.damageType)||
        a.kind==='native-dot'&&(!['physical','fire','cold','lightning','chaos'].includes(a.damageType)||
          !['strongest','stacking'].includes(a.repeatPolicy)||typeof a.sourceActionId!=='string'||!a.sourceActionId||
          a.instanceId===undefined&&a.repeatPolicy==='stacking'&&(!Number.isSafeInteger(a.maxStacks)||a.maxStacks<2||a.maxStacks>10))||
        a.kind==='corrupted-blood'&&(a.damageType!=='physical'||a.rate<=0||a.remaining<=0||
          typeof a.sourceActionId!=='string'||!a.sourceActionId||!Number.isSafeInteger(a.sourceUnitId)||a.sourceUnitId<1))throw Error('持续伤害类型无效。');
      // Instance-bound source stages/stacks are checked against their real
      // active gem data by validateActiveClock, not this legacy void list.
      if(a.instanceId===undefined&&(a.stage!==undefined||a.fireExposure!==undefined)){
        const maxStages=GEM_LEVEL_DATA.void.constantStats.display_max_fire_beam_stacks;
        const wintertide=a.sourceActionId==='pob-wintertide-brand'&&a.kind==='native-dot'
          &&a.damageType==='cold'&&a.repeatPolicy==='strongest'
          &&Number.isInteger(a.stage)&&finite(a.stage,1,a.maxStages||20)
          &&a.fireExposure===undefined;
        if(!wintertide&&(a.kind!=='native-dot'||a.sourceActionId!=='void'||a.damageType!=='fire'||a.repeatPolicy!=='strongest'||
          !Number.isInteger(a.stage)||!finite(a.stage,1,maxStages)||
          (a.stage===maxStages?!finite(a.fireExposure,0,1):a.fireExposure!==undefined)))throw Error('灼热光线阶段无效。');
      }
      if(a.combustionFireResist!==undefined&&(a.kind!=='ignite'||a.rate<=0||a.remaining<=0||a.combustionFireResist!==GEM_LEVEL_DATA.combustion.constantStats['ignites_apply_fire_resistance_+']/100))throw Error('燃烧辅助减抗记录无效。');
    }
    if(e.ailments.filter(a=>a.kind==='corrupted-blood').length>10)throw Error('腐化之血层数无效。');
    for(const [key,max] of [['chill',.8],['chillTime',1e7],['shock',1],['shockTime',1e7],['stun',1e7]])if(!finite(e[key],0,max))throw Error('敌人异常状态无效。');
    for(const [key,max] of [['intimidateUntil',raw.elapsed+4],['blindUntil',raw.elapsed+6]])if(e[key]!==undefined&&!finite(e[key],0,max))throw Error('敌人临时效果时间无效。');
    if(e.blindEvasionReduction!==undefined&&!finite(e.blindEvasionReduction,0,1))throw Error('敌人致盲效果无效。');
    validateMonsterModifierState(e,raw.elapsed);
    if(e.frozen!==undefined&&!finite(e.frozen,0,1e7))throw Error('敌人冰冻时间无效。');
  }
  { // campaign-reward / throne save validation
    const banditIds=['alira','kraityn','oak','killAll'];
    if(raw.bandit!==null&&raw.bandit!==undefined&&!banditIds.includes(raw.bandit))throw Error('盗贼选择无效。');
    if(raw.bandit&&!(raw.bosses?.[ACT_FINAL_ZONES[1]]>0))throw Error('盗贼选择超出进度。');
    raw.pantheonUpgrades??=[];raw.labyrinths??=[];raw.offerings??=0;raw.throneRedeemed??=0;
    raw.league=normalizeLeagueState(raw.league??createLeagueState());
    raw.eldritch=normalizeEldritchAtlas(raw.eldritch??{});
    raw.leagueUi=validateLeagueUi(raw.leagueUi);
    for(const c of CURRENCIES)raw.currency[c.id]??=0;
    const godById=new Map(PANTHEON_GODS.map(g=>[g.id,g]));
    for(const [field,tier] of [['pantheonMajor','major'],['pantheonMinor','minor']]){
      const id=raw[field];if(id===null||id===undefined)continue;
      const god=godById.get(id);if(!god||god.tier!==tier)throw Error('万神殿选择无效。');
      const uz=ZONES.findIndex(z=>z.act===god.unlock.act&&z.en===god.unlock.areaEn);
      if(!(uz>=0&&raw.bosses?.[uz]>0))throw Error('万神殿选择未解锁。');
    }
    const upIds=new Set(PANTHEON_GODS.flatMap(g=>g.upgrades.map(u=>u.id)));
    if(!Array.isArray(raw.pantheonUpgrades)||new Set(raw.pantheonUpgrades).size!==raw.pantheonUpgrades.length||raw.pantheonUpgrades.some(id=>!upIds.has(id)))throw Error('万神殿升级无效。');
    const labIds=LABYRINTH_TIERS.map(x=>x.id);
    if(!Array.isArray(raw.labyrinths)||raw.labyrinths.some((id,i)=>labIds[i]!==id))throw Error('升华试炼进度无效。');
    if(!Number.isInteger(raw.offerings)||raw.offerings<0)throw Error('女神的祭品无效。');
    if(!Number.isInteger(raw.throneRedeemed)||raw.throneRedeemed<0||raw.throneRedeemed*48>(raw.bosses?.[FINAL_ZONE]||0))throw Error('王座兑换记录无效。');
    if(raw.ascAllocated?.length>ascPoints(raw))throw Error('升华点超出试炼进度。');
  }
  validateSystems(raw,finite);
  validatePlayerAilments(raw);
  validateMonsterAilmentState(raw);
  if(raw.playerBlindEffect!==undefined&&!finite(raw.playerBlindEffect,0,1))throw Error('角色致盲效果无效。');
  validateElderShaperState(raw);
  validateUniqueStates(raw);
  validateUniqueSystems(raw);
  if(!validateUniqueSkillState(raw))throw Error('uniqueSkillState 损坏。');
  restorePlans(raw);
  if(raw.mapHunt===undefined)raw.mapHunt='';
  if(raw.mapHunt!==''&&(!raw.bosses[FINAL_ZONE]||!huntFor(raw.mapHunt)))throw Error('地图追猎目标无效。');
  delete raw.bounties;ensureExpedition(raw);
  if(raw.retreat===undefined)raw.retreat=null;
  if(raw.failedEncounter===undefined)raw.failedEncounter=false;
  if(typeof raw.failedEncounter!=='boolean'||(raw.retreat!==null&&(!Number.isInteger(raw.retreat?.retryAt)||!finite(raw.retreat.retryAt,1,101))))throw Error('退守进度无效。');
  // Keep useful recent history across sessions. Logs from earlier versions
  // are optional and cosmetic; bad entries must not invalidate a character.
  raw.log=(Array.isArray(raw.log)?raw.log.slice(-79):[]).filter(entry=>
    entry&&finite(entry.at,0,raw.elapsed)&&typeof entry.text==='string'&&entry.text.length<=512&&
    ['combat','system','level','loot','travel','boss'].includes(entry.type)
  ).map(({id,at,type,text})=>({id:isGlobalEntityId(id)?id:uid(raw,'log'),at,type,text}));
  if(raw.warcryArmourBuff!==undefined&&
    !(raw.warcryArmourBuff?.pct>0&&raw.warcryArmourBuff.pct<=5&&
      finite(raw.warcryArmourBuff.until,0,raw.elapsed+60)))
    delete raw.warcryArmourBuff;
  const sourceStats=getStats(raw),access=sourceStats.mechanicAccess;
  validateChargeSources(raw.charges,access.orbs,sourceStats);
  if(access.orb){
    raw.charges.enabled=true;
    syncCharges(raw.charges,access.orbs,sourceStats);
  }else raw.charges=createCharges();
  let restored=getStats(raw);
  validateManaFlask(raw,restored);
  validateRage(raw,restored);
  validateRecoup(raw);
  validateDelayedLifeLoss(raw);
  raw.vaalBuffs ??= [];
  validateVaalBuffs(raw);
  raw.activeEffects = (raw.activeEffects ?? [])
    .filter(effect => effect?.until > raw.elapsed);
  raw.warcryExerts ??= [];
  raw.warcryEvents = (raw.warcryEvents ?? [])
    .filter(entry => entry && raw.elapsed - entry.at < 4);
  delete raw.pendingExertWarcries;delete raw.pendingGuardExplosions;
  validateActiveEffects(raw);
  validateChargeSources(raw.charges,access.orbs,restored);
  if(raw.enemy?.equilibrium&&!restored.elementalEquilibrium)throw Error('元素曝露缺少对应天赋。');
  if(raw.rechargeStartedAt!==undefined&&!restored.wickedWard)throw Error('护盾充能记录缺少天赋。');
  for(const pool of ['life','mana','energyShield']){
    if(raw.leech[pool].length&&!hasLeechSource(raw,restored,pool))throw Error('偷取记录与当前构筑不符。');
  }
  const desiredAllyMode=restored.ancestralBond?'totem':restored.minionSpec||access.allies.minion?'minion':access.allies.totem?'totem':access.allies.pack?'pack':'off';
  if(raw.allies.mode!==desiredAllyMode){raw.allies.mode=desiredAllyMode;dismiss(raw,restored);}
  restored=getStats(raw);
  syncAllies(raw,restored);
  validateAllyLimits(raw,restored);
  // Desecrate-gated corpse pool on load: 0 without the gem socketed.
  syncCorpsePool(raw,restored.additionalCorpses||0);
  raw.barrier=Math.min(raw.barrier,restored.barrierMax);
  syncInventoryLimit(raw);if(!Array.isArray(raw.stash))raw.stash=[];if(!Array.isArray(raw.flasks))raw.flasks=newFlaskSlots();if(!Array.isArray(raw.flaskBag))raw.flaskBag=[];ensureGridLayout(raw);if(!Array.isArray(raw.ascAllocated))raw.ascAllocated=[];raw.playerHp=Math.min(raw.playerHp,restored.maxHp);
  if(!finite(raw.mana,0,1e9))throw Error('存档魔力无效。');
  raw.mana=Math.min(raw.mana,getStats(raw).manaCap);
  if(!raw.equipment.weapon)raw.running=false;
  addLog(raw,'system','旅途已从存档中恢复。');return raw;
}
// Away longer than this settles offline (fast model) instead of
// synchronously re-simulating every tick on return, which froze the
// tab for a time proportional to the absence (user decision
// 2026-12-30: settle offline early). The real-simulation sample is
// capped at the same bound, so return cost no longer grows with
// absence length.
export const OFFLINE_SETTLEMENT_THRESHOLD_SECONDS=10;
export function estimateOffline(s,seconds){
  const duration=Math.min(28800,Math.max(0,Number(seconds)||0));
  const canFight=Boolean(s.equipment.weapon)||getStats(s).hollowPalmUnencumbered;
  if(!s.running||duration<=OFFLINE_SETTLEMENT_THRESHOLD_SECONDS||!canFight)
    return claimOffline(s,duration);
  // Real-simulate a capped sample (captures deaths, auto-advance,
  // pack/magic/rare mix, mitigation), then extrapolate the remainder
  // with the fast model from the post-sample state. Calibration
  // (user decision 2026-12-30): scale the model's effective duration
  // by the sample's actual kill rate versus the model's expectation
  // for the same window, so kills/xp/currency/drops all settle at
  // the online rate instead of the theoretical-DPS rate (which ran
  // ~2.5x hot for a new character). The ratio is shrunk halfway to
  // 1: a 10s sample is noisy (one rare pack or a death swings it),
  // and progression during the absence (levels/gear/zone advance)
  // makes the opening rate a floor, not the average. Partial credit
  // for the enemy left standing keeps a slow first pack from
  // reading as zero rate; a truly zero sample (no skill, cannot
  // kill) calibrates to zero rewards.
  const sampleSeconds=OFFLINE_SETTLEMENT_THRESHOLD_SECONDS;
  // One opening model prices both the expected sample kills and the
  // expected xp per kill (rarity xp mix as in estimateOfflineModel).
  const openingModel=offlineEncounterModel(s);
  const expectedSampleKills=sampleSeconds
    /Math.max(1,openingModel.cycleTime)*openingModel.every;
  const openingRewards=experienceRewards(s);
  const openingXpFactor=(1-openingModel.rareChance-openingModel.magicChance)*MONSTER_RARITY.normal.xp
    +openingModel.magicChance*MONSTER_RARITY.magic.xp
    +openingModel.rareChance*MONSTER_RARITY.rare.xp;
  const expectedXpPerKill=((openingModel.every-1)*openingRewards.normal*openingXpFactor
    +openingRewards.boss)/openingModel.every;
  const sample=claimOffline(s,sampleSeconds);
  const progress=s.enemy&&s.enemy.maxHp>0
    ?clamp(1-s.enemy.hp/s.enemy.maxHp,0,1):0;
  const observed=sample.kills+progress;
  const rawRatio=expectedSampleKills>0?observed/expectedSampleKills:1;
  const calibration=observed<=.01?0:clamp((rawRatio+1)/2,.25,2);
  // XP per kill calibrates the same way: the rarity-mix model
  // overstates it when the sample's actual mix/penalty differs.
  const xpCalibration=sample.kills>0&&expectedXpPerKill>0
    ?clamp(((sample.xp/sample.kills)/expectedXpPerKill+1)/2,.25,2):1;
  const restSeconds=duration-sampleSeconds;
  const rest=estimateOfflineModel(s,restSeconds*calibration,restSeconds,xpCalibration);
  const sum=k=>(sample[k]||0)+(rest[k]||0);
  return {seconds:duration,kills:sum('kills'),xp:sum('xp'),items:sum('items'),
    drops:sum('drops'),uniques:sum('uniques'),retained:sum('retained'),
    salvaged:sum('salvaged'),replacements:sum('replacements'),
    protected:sum('protected'),currency:sum('currency')};
}
// Encounter-time model shared by the calibration expectation and the
// fast settlement, so both sides price an encounter identically.
// Encounter life is the pack pool / leader life the real simulation
// chews through (member factor x pack size, rarity life multiplier
// and level layer, boss unique multiplier, map life layers) — the
// old model priced a whole encounter at one normal monster's base
// life, which is where most of the offline overrate came from.
// Pool damage runs at dps x pack multiplier (reconcilePack), leader
// and boss at plain dps; spawn overhead per encounter as before.
function offlineEncounterModel(s,stats=getStats(s)){
  const zone=currentArea(s),mods=mapBonuses(s);
  const base=monsterStats(zone,false,s.activeMap?0:s.riftTier,!!s.activeMap);
  const bossBase=monsterStats(zone,true,s.activeMap?0:s.riftTier,!!s.activeMap);
  const baseHp=base.maxHp*mods.hp*(1+mods.esFromLife);
  const bossHp=bossBase.maxHp*mods.hp*mods.bossHp*(1+mods.esFromLife)
    *(mods.twinned?2:1)*(mods.possessedBoss?1.2:1)*MONSTER_RARITY.unique.life;
  // Combined DPS is the single panel/live/offline number: hit +
  // DoT (incl. permanent ground, already inside dotDpsParts.ground)
  // + trigger expectation. Adding groundDotDps/triggerDps beside
  // dps missed every ailment/native DoT and double-counted ground.
  const dps=Math.max(1,stats.combinedDps
    ??((stats.dps||0)+(stats.dotDps||0)+(stats.triggerDps||0)));
  const packMult=Math.max(1,packMultiplier(stats,supportBonuses(s,stats)));
  const context=s.expedition?.run?'expedition':s.activeMap?'map':s.riftTier>0?'rift':'campaign';
  const sizes=LOOT_TUNING.packSize[context];
  const avgSize=range=>(range[0]+range[1])/2*(1+mods.packSize);
  const member=LOOT_TUNING.memberHpFactor;
  const rarityHp=rarity=>baseHp*MONSTER_RARITY[rarity].life
    *(1+rarityLevelLifePct(rarity,zone.level)/100);
  const normalTime=baseHp*member*avgSize(sizes.normal)/(dps*packMult);
  const magicTime=rarityHp('magic')*member*avgSize(sizes.magic)/(dps*packMult);
  const leaderHp=rarityHp('rare');
  const minionPool=baseHp*member*avgSize(sizes.rare);
  const rareTime=leaderHp/dps
    +Math.max(0,minionPool-leaderHp*(packMult-1))/(dps*packMult);
  // stats.dps already settles through ordinary-monster mitigation
  // (面板口径第7批); the boss leg additionally prices boss base
  // resistances, so elemental builds no longer clear the boss leg
  // at paper DPS in the offline model.
  const bossDps=Math.max(1,dps*panelBossMitigationRatio(s,stats,zone,!!s.activeMap));
  const bossTime=bossHp/bossDps;
  const mapQuantity=mods.quantity;
  const rareChance=Math.min(1,LOOT_TUNING.monsterRarityChance.rare*(1+Math.max(0,mapQuantity)+mods.rarePacksIncreased));
  const magicChance=Math.min(1-rareChance,LOOT_TUNING.monsterRarityChance.magic*(1+Math.max(0,mapQuantity)*.5)*(1+mods.magicPacksMore));
  const normalChance=Math.max(0,1-rareChance-magicChance);
  const nonBossTime=normalChance*normalTime+magicChance*magicTime+rareChance*rareTime;
  const every=s.activeMap?LOOT_TUNING.bossEvery.map:s.expedition?.run?LOOT_TUNING.bossEvery.expedition:s.riftTier>0?LOOT_TUNING.bossEvery.rift:LOOT_TUNING.bossEvery.campaign;
  const cycleTime=(every-1)*(nonBossTime+.45)+(bossTime+.45);
  const avgPack=normalChance*avgSize(sizes.normal)+magicChance*avgSize(sizes.magic)
    +rareChance*(avgSize(sizes.rare)+1);
  // 药剂充能按成员期望（2026-12-30）：普通成员 1、魔法成员 3.5、
  // 稀有主怪 6+随从每只 1；首领在 estimateOfflineModel 按 4/周期。
  const avgFlaskCharges=normalChance*avgSize(sizes.normal)*MONSTER_RARITY.normal.flaskCharges
    +magicChance*avgSize(sizes.magic)*MONSTER_RARITY.magic.flaskCharges
    +rareChance*(MONSTER_RARITY.rare.flaskCharges
      +avgSize(sizes.rare)*MONSTER_RARITY.normal.flaskCharges);
  return {zone,every,cycleTime,avgPack,rareChance,magicChance,avgFlaskCharges};
}
export function offlineModelExpectedKills(s,seconds){
  const stats=getStats(s);
  if(!s.running||(!s.equipment.weapon&&!stats.hollowPalmUnencumbered))return 0;
  const model=offlineEncounterModel(s,stats);
  return seconds/Math.max(1,model.cycleTime)*model.every;
}
// `seconds` is the calibrated effective duration that prices rewards;
// `elapsedSeconds` is the real absence the clock advances by. They
// differ exactly by the calibration factor.

// Offline expectation helpers: same online primitives, priced by
// expected counts instead of a second settlement implementation.
const stochasticRound=(s,value)=>Math.floor(value)
  +(random(s)<value-Math.floor(value)?1:0);
function settleOfflineLeagueDrops(s,zone,members){
  const rates=leagueDropRates({level:zone.level,isMap:!!s.activeMap,
    mapTier:s.activeMap?.item.tier});
  for(const rate of rates){
    if(!(rate.chance>0))continue;
    const entry=LEAGUE_DROPS.find(e=>e.id===rate.id);
    const avgCount=((entry.min??1)+(entry.max??1))/2;
    const count=Math.min(400,stochasticRound(s,members*rate.chance*avgCount));
    if(count<=0)continue;
    if(entry.kind==='currency'){
      if(entry.id==='oil'){
        const pool=BLIGHT_OILS.filter(o=>zone.level>=o.minLevel);
        const total=pool.reduce((sum,o)=>sum+o.weight,0);
        for(let i=0;i<count;i++){
          let roll=random(s)*total,oil=pool.at(-1);
          for(const candidate of pool){roll-=candidate.weight;
            if(roll<0){oil=candidate;break;}}
          grantDrop(s,oil.id,1,zone.level);
        }
      }else grantDrop(s,entry.currencyId,count,zone.level);
    }else{
      for(let i=0;i<count;i++)
        storeLeagueItemDrop(s,{kind:entry.kind,tier:entry.tier,count:1},zone);
    }
  }
}
function settleOfflineEncounterDrops(s,stats,zone,model,kills,cycles){
  const nonBoss=Math.max(0,kills-Math.round(cycles));
  const bossCount=Math.min(kills,Math.round(cycles));
  for(let i=0;i<nonBoss;i++){
    const roll=random(s);
    const rarity=roll<model.rareChance?'rare'
      :roll<model.rareChance+model.magicChance?'magic':'normal';
    rollEncounterDrops(s,stats,zone,{rarity,active:s.activeMap,
      run:s.expedition?.run});
  }
  for(let i=0;i<bossCount;i++)
    rollEncounterDrops(s,stats,zone,{isBoss:true,rarity:'unique',
      active:s.activeMap,run:s.expedition?.run});
}
function settleOfflineMapProgress(s,kills,cycles){
  s.bossKills=(s.bossKills||0)+Math.round(cycles);
  if(!s.activeMap){
    if(!s.expedition?.run&&cycles>=1){
      s.bosses[s.zoneId]=(s.bosses[s.zoneId]||0)+Math.round(cycles);
      unlockMaps(s);
    }
    return;
  }
  let remaining=kills;
  while(s.activeMap&&remaining>0){
    const active=s.activeMap;
    const need=LOOT_TUNING.bossEvery.map-active.kills;
    if(remaining<need){active.kills+=remaining;remaining=0;break;}
    remaining-=need;active.kills=LOOT_TUNING.bossEvery.map;
    // Boss-guarantee rewards at the online caliber: pantheon capture,
    // hunt seal and eldritch boss counting, then map completion
    // (finishMap handles completion bonus and autoMaps chaining).
    const up=PANTHEON_GODS.flatMap(g=>g.upgrades)
      .find(u=>u.mapEn===MAP_CATALOG[active.item.layout]?.en);
    if(up&&!(s.pantheonUpgrades||[]).includes(up.id))
      s.pantheonUpgrades=[...(s.pantheonUpgrades||[]),up.id];
    if(s.mapHunt){
      const h=huntFor(s.mapHunt);
      if(h)s.hunt.seals[h.id]=(s.hunt.seals[h.id]||0)+1;
    }
    if(s.eldritch?.influence){
      const r=recordMapBossKill(s.eldritch,{tier:active.item.tier,
        influence:active.eldritchInfluence||s.eldritch.influence});
      s.eldritch=r.state;
      if(r.counted&&r.invitation)
        addLog(s,'loot',`古灵进度 ${r.progress.current}/28，获得${r.invitation.nameZh}！`);
    }
    finishMap(s);
  }
}
function estimateOfflineModel(s,seconds,elapsedSeconds=seconds,xpCalibration=1){
  const duration=Math.min(28800,Math.max(0,Number(seconds)||0));
  const elapsed=Math.min(28800,Math.max(0,Number(elapsedSeconds)||0));
  const report={seconds:elapsed,kills:0,xp:0,items:0,drops:0,uniques:0,retained:0,salvaged:0,replacements:0,protected:0,currency:0};
  if(!s.running||elapsed<=0)return report;
  const stats=getStats(s);
  if(!s.equipment.weapon&&!stats.hollowPalmUnencumbered)return report;
  const model=offlineEncounterModel(s,stats),zone=model.zone,every=model.every;
  const cycles=duration/Math.max(1,model.cycleTime);
  const kills=Math.floor(cycles*every);
  if(kills<=0){
    // Calibrated to (near) zero: time still passes, no rewards.
    s.elapsed+=elapsed;s.enemy=null;s.attackTimer=0;s.enemyTimer=.4;
    if(s.deployments){s.deployments.elapsed=s.elapsed;s.deployments.targetAt=null;s.deployments.instances=[];}
    return report;
  }
  const beforeItems=s.inventory.length,beforeLoot={...(s.lootStats||{})};
  const beforeCurrency=totalCurrency(s);
  s.kills+=kills;
  if(!s.activeMap&&!s.expedition?.run)s.zoneKills[s.zoneId]+=kills;
  // XP at the online caliber: non-boss encounters pay the rarity xp
  // multiplier (magic 3.5x / rare 8.5x, killEnemy), boss pays the
  // boss reward. Settled in chunks so level-ups during the absence
  // feed the experience penalty curve instead of pricing the whole
  // absence at the opening level.
  const xpFactor=(1-model.rareChance-model.magicChance)*MONSTER_RARITY.normal.xp
    +model.magicChance*MONSTER_RARITY.magic.xp
    +model.rareChance*MONSTER_RARITY.rare.xp;
  let xp=0;
  const chunks=Math.min(50,Math.max(1,Math.ceil(cycles)));
  for(let i=0;i<chunks;i++){
    const rewards=experienceRewards(s);
    const chunkXp=Math.round(cycles/chunks
      *((every-1)*rewards.normal*xpFactor+rewards.boss)
      *Math.max(0,1+(stats.experiencePct||0))*xpCalibration);
    xp+=chunkXp;s.xp+=chunkXp;
    while(s.xp>=xpForLevel(s.level)&&s.level<100){s.xp-=xpForLevel(s.level);s.level++;}
  }
  grantEquippedGemXp(s,xp,stats);
  // 药剂充能离线同在线按成员（2026-12-30）：快速模型按遭遇构成
  // 期望补（非首领平均充能×场数+首领 4×周期），真模拟样本段
  // 已按成员实给、此处只补模型段不重复；条件型额外获取不估。
  grantFlaskChargeAmount(s,stats,
    (kills/every)*((every-1)*model.avgFlaskCharges
      +MONSTER_RARITY.unique.flaskCharges),0);
  s.playerHp=getStats(s).maxHp;
  // Currency drops settle offline too (user report 2026-12-28: offline
  // time granted equipment but no currency, so crafting stock stayed
  // empty). Members = encounters x average pack size; quantity uses
  // the same multiplier model as online member loot.
  const avgPack=model.avgPack;
  const members=Math.max(0,(kills-cycles)*avgPack+cycles);
  // Vaal souls offline at the online per-member caliber (2026-12-31):
  // 1 per member, boss members 12 (the +11 over their member count);
  // prevention time passes with the absence, capacity caps the rest.
  for(const context of activeGemContexts(s)){
    if(vaalSoulCost(s,context.instance.id)===null)continue;
    advanceVaalSoulPrevention(s,context.instance.id,elapsed);
    gainVaalSouls(s,context.instance.id,Math.round(members+cycles*11));
  }
  syncAllySoulProjection(s);
  const quantity=quantityMultiplier({playerIIQ:stats.itemQuantity||0,
    monsterQuantity:.3,mapQuantity:mapBonuses(s).quantity});
  rollCurrencyDrops(s,zone.level,
    {multiplier:members*quantity,memberFactor:LOOT_TUNING.currencyMemberFactor,
      collect:false});
  // Expected equipment drops at the member rate, generated for real so
  // salvage/retention rules still apply; capped to keep it instant.
  // Cap 400 (was 200): at the calibrated rate a 10-minute absence
  // already expects ~250 drops online, and the old cap silently
  // truncated offline equipment/uniques below the online rate.
  const expectedDrops=Math.min(400,Math.round(members*quantity*LOOT_TUNING.memberEquipmentRate));
  // Equipment rarity rolls at the online caliber (user decision
  // 2026-12-28: offline uniques same as online). Each generated drop
  // first picks its source member kind weighted by that kind's
  // expected equipment contribution (members x quantity multiplier x
  // equipment rate, encounter mix from rollMonsterRarity), then rolls
  // rarity through equipmentRarity with the kind's rarity multiplier,
  // so unique share, tier weights (generateItem) and auto-sell/filter
  // (storeDrop) all match online member loot.
  const rareChance=model.rareChance,magicChance=model.magicChance;
  const nonBoss=Math.max(0,kills-cycles);
  const segments=[
    ['normal',nonBoss*((1-rareChance-magicChance)*avgPack+rareChance*(avgPack-1)),LOOT_TUNING.memberEquipmentRate],
    ['magic',nonBoss*magicChance*avgPack,LOOT_TUNING.memberEquipmentRate],
    ['rare',nonBoss*rareChance,LOOT_TUNING.memberEquipmentRate],
    ['unique',cycles,LOOT_TUNING.bossEquipmentRate],
  ].map(([kind,count,rate])=>{
    const mult=memberMultipliers(s,stats,kind);
    return {kind,weight:count*mult.quantity*rate,rarity:mult.rarity};
  }).filter(seg=>seg.weight>0);
  const segmentTotal=segments.reduce((sum,seg)=>sum+seg.weight,0);
  const lootBatch=createLootBatch(s);
  for(let i=0;i<expectedDrops;i++){
    let pickRoll=random(s)*segmentTotal,seg=segments.at(-1);
    for(const candidate of segments){pickRoll-=candidate.weight;if(pickRoll<0){seg=candidate;break;}}
    const isBoss=seg.kind==='unique';
    const rarity=equipmentRarity(s,isBoss,seg.rarity);
    const level=monsterItemLevel(zone.level,seg.kind,isBoss,!s.activeMap&&zone.id===FINAL_ZONE?(s.riftTier||0)*2:0);
    const influenceRoll=s.activeMap&&rarity==='rare'?random(s):1;
    const influence=influenceRoll<.05?'shaper':influenceRoll<.1?'elder':undefined;
    storeDrop(s,generateItem(s,level,rarity,undefined,undefined,undefined,influence),true,lootBatch);
  }
  // Same online settlement for the parts the fast model used to
  // skip: league direct drops per member, encounter gem/flask/
  // jewel/map drops, incubator progress and map/boss progress.
  settleOfflineLeagueDrops(s,zone,members);
  settleOfflineEncounterDrops(s,stats,zone,model,kills,cycles);
  advanceIncubator(s,zone,kills);
  settleOfflineMapProgress(s,kills,cycles);
  s.elapsed+=elapsed;s.enemy=null;s.attackTimer=0;s.enemyTimer=.4;
  if(s.deployments){s.deployments.elapsed=s.elapsed;s.deployments.targetAt=null;s.deployments.instances=[];}
  const statDelta=key=>Math.max(0,(s.lootStats?.[key]||0)-(beforeLoot[key]||0));
  // Report the actual stock increment (drops + auto-sell shards, after
  // 20-shard conversion) so the number matches the crafting page delta.
  return {...report,kills,xp,currency:totalCurrency(s)-beforeCurrency,items:s.inventory.length-beforeItems,
    drops:statDelta('drops'),uniques:statDelta('uniques'),retained:statDelta('retained'),salvaged:statDelta('salvaged'),
    replacements:statDelta('replacements'),protected:statDelta('protected')};
}
export function claimOffline(s,seconds){
  const duration=Math.min(28800,Math.max(0,Number(seconds)||0));
  const clock=s.elapsed+(s.timeRemainder||0);
  const before={kills:s.kills,items:s.inventory.length,level:s.level,xp:s.xp,lootStats:{...(s.lootStats||{})},itemIds:new Set(s.inventory.map(item=>item.id)),currency:totalCurrency(s)};
  if(s.running&&duration>0)advanceGame(s,duration);
  let xp=s.xp-before.xp;for(let l=before.level;l<s.level;l++)xp+=xpForLevel(l);
  const statDelta=key=>Math.max(0,(s.lootStats?.[key]||0)-(before.lootStats[key]||0));
  const retained=s.inventory.filter(item=>item.drop===true&&!before.itemIds.has(item.id)).length;
  return {seconds:s.running?duration:Math.max(0,Math.min(duration,s.elapsed-clock)),kills:s.kills-before.kills,xp,currency:totalCurrency(s)-before.currency,items:s.inventory.length-before.items,drops:statDelta('drops'),uniques:statDelta('uniques'),retained,salvaged:statDelta('salvaged'),replacements:statDelta('replacements'),protected:statDelta('protected')};
}
