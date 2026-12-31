import {calculateAilmentRates, hitConversionModifiers, scaleHitPackets, allowsDamage, dotMultiplier} from '../combat/conversion.mjs';
import {activeSource, damageGems, sourceTiming} from './pob-active-source.mjs';
import {pobActiveEncounter, applyPobActiveDot} from './pob-active-damage.mjs';
import {baneLinkedHexes,highestDoomHex,sniperSplitCount} from './curse-gems.mjs';
import {capitalize as startsWithUppercase} from '../core/util.mjs';
import {effectiveGemQuality} from '../core/systems.mjs';

const gems = new Map(damageGems.map(gem => [gem.id, gem]));
const types = ['physical', 'fire', 'cold', 'lightning', 'chaos'];
const count = value => Math.max(0, Math.trunc(value || 0));

export function attackWeaponParts(hand) {
  if (!hand) return;
  const base = hand.damage || 0;
  const spread = Math.min(base, Math.max(0, hand.physicalSpread || 0));
  const parts = {physical:{min:base - spread, max:base + spread}};
  for (const type of types.slice(1)) {
    const key = 'attack' + startsWithUppercase(type);
    if (hand[key + 'Max']) parts[type] = {min:hand[key + 'Min'] || 0, max:hand[key + 'Max']};
  }
  return parts;
}

export function attackAddedParts(stats, support = {}, attack = true, bow = false) {
  const parts = {};
  for (const type of types) {
    const suffix = type === 'physical' ? '' : startsWithUppercase(type);
    const channel = (attack ? 'attack' : 'spell') + suffix;
    const range = {};
    for (const end of ['Min', 'Max']) {
      const flat = type === 'physical' ? Number(attack) * ((stats.attackDamage || 0) + (bow ? stats['bowAttack' + end] || 0 : 0))
        : (stats[type + end] || 0);
      // equipmentStats includes a hand average in attack elemental totals.
      // Weapon bases enter buildHit independently from global additions.
      const local = attack && suffix ? (stats.weaponHands || []).reduce((sum, hand) => sum + (hand[channel + end] || 0) / stats.weaponHands.length, 0) : 0;
      const key = end.toLowerCase();
      range[key] = Math.max(0, flat + (stats[channel + end] || 0) - local + (support['added' + startsWithUppercase(type)]?.[key] || 0));
    }
    if (range.min || range.max) parts[type] = {min:Math.min(range.min, range.max), max:Math.max(range.min, range.max)};
  }
  return parts;
}

export function combatSource(state, skill, stats) {
  const gem = gems.get(skill.id);
  if (!gem) return null;
  return activeSource(gem, {level:stats.gemLevel, quality:effectiveGemQuality(state, skill.id, stats, stats?.gemLayout), actorLevel:state.actorLevel});
}

export function combatInterval(source, stats, speedMultiplier, instanceState) {
  const interval = sourceTiming(source, {weaponIntervalSeconds:1 / (stats.weaponRate || 1),
    speedMultiplier, offHand:stats.weaponHands[1], charges:stats.chargeCounts, state:instanceState,
    channelSeconds:(instanceState?.tick || 0) * .25});
  return Math.max(.001, interval || .25);
}

export function encounterOptions(state, stats, skill, support, corpseLife, rng) {
  const source = combatSource(state, skill, stats);
  const {effectId, level, quality, actorLevel} = source;
  const instanceId = state.activeGemInstanceId;
  const enemy = state.enemy;
  const previous = state.pobActiveSkillState[instanceId] || {};
  const attack = source.skillTypes.includes('Attack');
  const bow = attack && stats.activeEquipment.weapon?.weaponType === 'bow';
  const shield = stats.equippedShield;
  const ignites = enemy.ailments.filter(effect => effect.kind === 'ignite' && effect.remaining > 0);
  const charges = Object.fromEntries(Object.entries(state.charges.stacks).map(([type, stacks]) =>
    [type, Math.max(0, stacks.length - (effectId.startsWith('Discharge') ? state.charges.minimum[type] : 0))]));
  const weapon = attackWeaponParts(stats.weaponHands[0]);
  const options = {
    level, quality, actorLevel, includePackets:true, state:{...previous},
    useIndex:state.gemRuntime[instanceId].castCount + 1,
    weapon, offHand:attackWeaponParts(stats.weaponHands[1]), hand:state.weaponSwingIndex ? 'off' : 'main',
    dagger:stats.activeEquipment.weapon?.weaponType === 'dagger' ? weapon : undefined,
    shield:shield ? {armour:shield.armor || 0, evasion:shield.evasionRating || 0} : undefined,
    unarmed:{physical:{min:2, max:8}}, added:(()=>{const parts=attackAddedParts(stats, support, attack, bow);
      const wall=state.flameWallAddedFire;
      if(wall?.until>state.elapsed&&skill.tags.includes('投射物')){
        parts.fire={min:(parts.fire?.min||0)+wall.minimum,max:(parts.fire?.max||0)+wall.maximum};
      } return parts;})(),
    ...hitConversionModifiers(support, stats, attack), extraElementChaos:stats.extraElementChaos || 0,
    weaponIntervalSeconds:1 / (stats.weaponRate || 1), speedMultiplier:stats.sourceSpeed,
    durationMultiplier:Math.max(.01, support.duration * (1 + stats.skillDurationPct) * (stats.socketedDurationFactor ?? 1) * (stats.skillDurationFactor ?? 1)),
    trapSpeed:Math.max(.01,1+(stats.trapThrowSpeedPct||0)+(support.trap?.throwSpeedPct||0)),
    // External additional projectiles (supports/affixes/tree) spread
    // to the pack through packMultiplier's share; they must not become
    // extra leader-hit segments (GMP shotgun). Skills that convert
    // projectile count into splits/chains/clusters/shards keep them.
    additionalProjectiles:(source.flags?.some(flag =>
      flag.includes('modifiers_to_number_of_projectiles_instead_apply_to')
      || flag.includes('kinetic_blast_modifiers_to_number_of_projectiles'))
      || source.stats?.eye_of_winter_base_explosion_shards)
      ? count(stats.additionalProjectiles + (bow ? stats.additionalArrows : 0)) : 0,
    additionalChains:stats.projectilesCannotPierceForkChain
      || stats.spellProjectilesCannotChain ? 0
      : count((stats.additionalChains || 0) + (support.additionalChains || 0)),
    noPierceForkChain:Boolean(stats.projectilesCannotPierceForkChain),
    intensity:Math.min(state.intensityStacks || 0, 3 + (stats.maxIntensityBonus || 0)),
    armour:stats.armor, maxLife:stats.fullLife, maxMana:stats.maxMana, maxEnergyShield:stats.barrierMax,
    life:state.playerHp, mana:state.mana, unreservedMana:stats.manaCap, intelligence:stats.intelligence,
    charges, corpseLife, rage:state.rage.value, bloodCharges:previous.bloodCharges || 0,
    stance:state.stance, stanceChanged:state.stanceReadyAt > state.elapsed,
    fullLifeEnemy:enemy.hp === enemy.maxHp, attached:source.skillTypes.includes('Brand'),
    bleeding:enemy.ailments.some(effect => effect.kind === 'bleed'),
    burning:ignites.length > 0 || enemy.ailments.some(effect => effect.damageType === 'fire' || effect.kind === 'burn'),
    igniteRate:Math.max(0, ...ignites.map(effect => effect.rate)), stunned:enemy.stun > 0,
    elementalAilments:[enemy.chillTime > 0, enemy.shockTime > 0, enemy.frozen > 0, ignites.length > 0].filter(Boolean).length,
    shockPct:enemy.shockTime > 0 ? enemy.shock * 100 : 0, chillPct:enemy.chillTime > 0 ? enemy.chill * 100 : 0,
    sphereShocked:enemy.shockTime > 0, sphereFrozen:enemy.frozen > 0,
    hexed:Boolean(enemy.activeHexes?.length || Object.values(enemy.curseGems || {}).some(entry => entry.until > state.elapsed)),
    // Hexblast (3.19) consumes the highest-Doom hex and scales per
    // 5 Doom on it; Sniper's Mark splits projectiles hitting the
    // marked enemy toward additional targets (pack members).
    hexDoom:highestDoomHex(state, enemy)?.doom || 0,
    splits:skill.tags.includes('投射物') ? sniperSplitCount(state, enemy) : 0,
    cursesApplied:effectId === 'Bane' ? baneLinkedHexes(state, stats).length : 0,
    nearbyAllies:state.allies.units.length, closeRange:skill.tags.includes('近战'), secondForm:effectId === 'IceSpear',
    pendingBursts:enemy.activeQueue?.filter(cast => cast.instanceId === instanceId).length || 0,
    channelSeconds:(previous.tick || 0) * .25, manaSpentPerRune:stats.manaCost,
    lingeringBlades:enemy.lingeringBlades || 0, frostbolts:enemy.frostbolts || 0,
    castOnFrostbolt:enemy.frostbolts > 0, shatter:previous.spikes > 0,
    // Contexts the segment layer reads but encounterOptions never supplied:
    // steel skills start each encounter with a full shard load (the idle
    // abstraction has no Call of Steel action), Storm Rain has its own
    // arrows in the ground, Vaal Earthquake steps through the pack, and
    // Shield Crush reaches maximum range on a pack/boss approach.
    steelAmmo:previous.steelAmmo ?? 12, stormArrows:previous.stormArrows ?? 2,
    steps:enemy.pack?.size || 1, maxRange:true,
    detonate:['Conflagration', 'SomaticShell'].includes(effectId),
    infect:Boolean(previous.plagueFull),
    // Plague Bearer incubates 40% of inflicted poison damage; the pack's
    // live poison stacks (rate x remaining) are that inflicted total.
    inflictedPoison:enemy.ailments.filter(effect => effect.kind === 'poison' && effect.remaining > 0)
      .reduce((sum, effect) => sum + effect.rate * effect.remaining, 0),
    plagueBearerMaxPct:stats.plagueBearerMaxPct || 0,
    flasks:{lifeRecovery:Math.max(0, state.flaskHealing * state.flaskHealingRate)},
  };
  for (const [key, name] of Object.entries({extraCorpseRoll:'detonate_dead_%_chance_to_detonate_additional_corpse',
    preserveChargeRoll:'discharge_chance_not_to_consume_charges_%',
    onCastRoll:'storm_call_chance_to_strike_on_cast_%', ruinRoll:'dark_pact_chance_to_gain_an_additional_ruin_%'})) {
    if (source.stats[name] > 0) options[key] = rng();
  }
  return options;
}

// A channel tick pays once. Release is a phase of that use and shares its budget.
export function resolveActiveUse(id, options) {
  const action = pobActiveEncounter(id, options);
  const channel = action.channel;
  if (!channel || !action.state.stage || channel.release || action.origin === 'dot') return action;
  const releaseAt = channel.limit ?? (action.effectId.startsWith('Stormbind') ? 3 : action.effectId === 'VaalBladeFlurry' ? 6 : null);
  if (releaseAt && channel.stage >= releaseAt && action.effectId !== 'CycloneAltX') {
    const release = pobActiveEncounter(id, {...options, state:action.state, release:true});
    const first = action.segments.length;
    for (const segment of release.segments) action.segments.push({...segment, index:first + segment.index});
    action.events.push(...release.events);
    action.state = release.state;
  }
  return action;
}

function typedSkill(skill, segment) {
  const tags = skill.tags.filter(tag => !['攻击','法术','近战','投射物','范围'].includes(tag));
  if (segment.attack) tags.push('攻击');
  if (segment.spell) tags.push('法术');
  if (segment.melee) tags.push('近战');
  if (segment.projectile) tags.push('投射物');
  if (segment.area) tags.push('范围');
  return {...skill, tags, effects:{...skill.effects, ...segment.effects}};
}

export function activeHitStats(stats, support, skill, segment) {
  const action = typedSkill(skill, segment);
  const effects = segment.effects;
  const packets = segment.packets ?? Object.entries(segment.hitParts).filter(([, amount]) => amount > 0)
    .map(([type, amount]) => ({path:[type], amount, minimum:amount, maximum:amount}));
  const resolved = {steps:[], packets:stats.roilingTempest ? packets.map(packet => {
    if (packet.path.at(-1) !== 'lightning') return packet;
    const minimum = packet.minimum * .5, maximum = packet.maximum * 1.25;
    return {...packet, minimum, maximum, amount:(minimum + maximum) / 2};
  }) : packets};
  // The gem's own generic increased damage (quality/level rows) joins the
  // same increased pool as support.increased. Typed/elemental/dot keys ride
  // the merged support copy into scaleHitPackets/calculateAilmentRates;
  // all/spell/melee/projectile/area/attack keys are added to the global
  // increase here (scaleHitPackets does not read those support keys).
  const sourceInc = effects.sourceIncreasedDamage || {};
  const mergedIncreased = {...support.increased};
  for (const [key, value] of Object.entries(sourceInc))
    mergedIncreased[key] = (mergedIncreased[key] || 0) + (value || 0);
  const hitSupport = {...support, increased:mergedIncreased};
  let increase = stats.globalIncrease + (sourceInc.all || 0)
    + (action.tags.includes('攻击') ? sourceInc.attack || 0 : 0)
    + (action.tags.includes('法术') ? sourceInc.spell || 0 : 0)
    + (action.tags.includes('近战') ? sourceInc.melee || 0 : 0)
    + (action.tags.includes('投射物') ? sourceInc.projectile || 0 : 0)
    + (action.tags.includes('范围') ? sourceInc.area || 0 : 0);
  for (const [tag, key, value] of [['法术','spell',stats.spellDamagePct], ['近战','melee',stats.meleePct],
    ['投射物','projectile',stats.projectilePct], ['范围','area',stats.areaPct]]) {
    const change = Number(action.tags.includes(tag)) - Number(skill.tags.includes(tag));
    increase += change * ((value || 0) + (support.increased[key] || 0));
  }
  // Molten Strike balls: the gem's projectile-only more (-50%) applies to
  // projectile segments only, never to the melee part.
  const projectileMore = segment.projectile ? (effects.projectileDamageMore ?? 1) : 1;
  const hit = scaleHitPackets(resolved, action, hitSupport, stats, increase);
  const damage = Object.values(hit.parts).reduce((sum, value) => sum + value, 0) * projectileMore;
  if (projectileMore !== 1) for (const type of Object.keys(hit.parts)) hit.parts[type] *= projectileMore;
  // Ailment bases already carry weaponMultiplier/addedEffectiveness from
  // buildHit; activeAilmentScale also carries weaponMultiplier (panel
  // convention), so divide it back out for weapon-origin segments or the
  // ailment eats the weapon multiplier twice. Same for skillMultiplier
  // below: segment packets are pre-scaled, settleCombatHit must not
  // multiply weaponMultiplier again.
  const weaponOrigin = segment.origin === 'weapon' || segment.origin === 'unarmed';
  const weaponDivisor = weaponOrigin && stats.weaponMultiplier > 0 ? stats.weaponMultiplier : 1;
  const ailmentResult = Object.assign(Object.create(stats), {
    poisonDotMultiplier:(stats.poisonDotMultiplier || 0) + (effects.poisonDotMultiplier || 0),
    fireDotMultiplier:(stats.fireDotMultiplier || 0) + (effects.fireDotMultiplier || 0),
    coldDotMultiplier:(stats.coldDotMultiplier || 0) + (effects.coldDotMultiplier || 0),
  });
  const ailmentRates = calculateAilmentRates({packets:hit.basePackets, skill:action, support:hitSupport,
    result:ailmentResult, genericIncrease:stats.baseDamagePct + (sourceInc.all || 0)
      + (action.tags.includes('法术') ? sourceInc.spell || 0 : 0)
      + (action.tags.includes('攻击') ? sourceInc.attack || 0 : 0)
      + (action.tags.includes('投射物') ? sourceInc.projectile || 0 : 0)
      + (action.tags.includes('范围') ? sourceInc.area || 0 : 0)
      + (sourceInc.burn || 0)});
  for (const kind of Object.keys(ailmentRates)) {
    ailmentRates[kind] *= stats.activeAilmentScale / weaponDivisor * segment.ailmentMore
      * (effects[kind + 'More'] ?? 1)
      * (1 + (stats[kind + 'Faster'] || 0) + (kind === 'bleed' ? effects.bleedFaster || 0 : 0))
      * (segment.projectile ? (effects.projectileDotDamageMore ?? 1) : 1)
      * (kind === 'poison' ? (stats.plaguePoisonMore || 1) : 1);
  }
  // Non-enumerable layout, equipment and mechanic access remain available to hit consumers.
  const result = Object.assign(Object.create(stats), {
    damage, damageParts:hit.parts, ailmentRates, globalIncrease:increase,
    skillMultiplier:stats.skillMultiplier / weaponDivisor,
    ailmentDurationPct:(stats.ailmentDurationPct || 0) + (effects.ailmentDurationIncreased || 0),
    elementalAilmentDurationPct:(stats.elementalAilmentDurationPct || 0)
      + (effects.elementalAilmentDurationIncreased || 0),
    coldAilmentDurationPct:(stats.coldAilmentDurationPct || 0) + (effects.coldAilmentDurationIncreased || 0),
    lightningAilmentDurationPct:(stats.lightningAilmentDurationPct || 0)
      + (effects.lightningAilmentDurationIncreased || 0),
    poisonDurationPct:(stats.poisonDurationPct || 0) + (effects.poisonDurationIncreased || 0),
    poisonDurationMore:effects.poisonDurationMore ?? 1,
    shockDurationPct:(stats.shockDurationPct || 0) + (effects.shockDurationIncreased || 0),
    nonDamagingAilmentEffect:(stats.nonDamagingAilmentEffect || 0)
      + (effects.nonDamagingAilmentEffectIncreased || 0),
    chillEffectPct:(stats.chillEffectPct || 0) + (effects.chillEffectIncreased || 0)
      + (effects.coldAilmentEffectIncreased || 0),
    shockEffectPct:(stats.shockEffectPct || 0) + (effects.shockEffectIncreased || 0)
      + (effects.lightningAilmentEffectIncreased || 0),
    shockMaxMagnitudeBonus:effects.shockMaxMagnitudeBonus || 0,
    chillAsThough:effects.chillAsThough ?? 1, shockAsThough:effects.shockAsThough ?? 1,
    criticalPoisonDotMultiplier:effects.criticalPoisonDotMultiplier || 0,
    lightningRollMin:damage > 0 ? hit.packets.reduce((sum, p) => sum + p.minimum, 0) / damage : 1,
    critChance:(stats.critChance + (effects.criticalBaseChanceBonus || 0)
      + (stats.baseCritChance + (effects.criticalBaseChanceBonus || 0))
        * ((effects.criticalChanceIncrease || 0) === (effects.sourceCriticalChanceIncrease || 0)
          ? (effects.sourceCriticalChanceIncrease || 0)
          : (effects.criticalChanceIncrease || 0) + (effects.sourceCriticalChanceIncrease || 0)))
      * (effects.criticalChanceMore ?? 1),
    critMulti:stats.critMulti + ((effects.criticalMultiplierBonus || 0)
      === (effects.sourceCriticalMultiplierBonus || 0)
      ? (effects.sourceCriticalMultiplierBonus || 0)
      : (effects.criticalMultiplierBonus || 0) + (effects.sourceCriticalMultiplierBonus || 0)),
    hitDoubleChance:Math.max(0, stats.hitDoubleChance - (skill.effects.doubleDamage || 0) + effects.doubleDamage),
    impaleChance:(stats.impaleChance || 0) + effects.impaleChance, shockChance:stats.shockChance + effects.shockChance,
    elementalPenetration:stats.elementalPenetration + effects.elementalPenetration,
    firePenetration:(stats.firePenetration || 0) + effects.firePenetration,
    rageEnabled:stats.rageEnabled || effects.rage > 0, rageOnHit:stats.rageOnHit + effects.rage,
  });
  return {stats:result, skill:action};
}

export function activeDotMultiplier(stats, skill, support, dot) {
  if (dot.fixed) return 1;
  const type = dot.type;
  const elemental = ['fire','cold','lightning'].includes(type);
  if (!allowsDamage(stats, type) || support.brutality && type !== 'physical' || support.voidManip && elemental) return 0;
  const increased = support.increased;
  const sourceInc = stats.sourceSkillIncreasedDamage || {};
  let scale = 1 + stats.baseDamagePct + stats.dotPct + (stats[type + 'Pct'] || 0) + (stats[type + 'DotPct'] || 0)
    + (increased.all || 0) + (increased.dot || 0) + (increased[type] || 0)
    + (sourceInc.all || 0) + (sourceInc.dot || 0) + (sourceInc[type] || 0)
    + (type === 'fire' ? sourceInc.burn || 0 : 0);
  // Combat must match the panel native-DoT multiplier: dotTyped support
  // more, Elemental Overload, and typed/elemental/physical-DoT more all
  // settle here exactly as in getStats' nativeDotRate.
  let more = stats.activeDotScale * (support.dotMore ?? 1) * (support.more[type] ?? 1)
    * (support.moreTyped[type] ?? 1) * (support.dotTyped?.[type] ?? 1)
    * (1 + (stats[type + 'MorePct'] || 0))
    * (stats.elementalOverloadActive && elemental ? 1.4 : 1);
  if (skill.tags.includes('范围')) scale += stats.areaPct + (sourceInc.area || 0);
  if (elemental) {
    scale += stats.elementalDamagePct + (increased.elemental || 0) + (sourceInc.elemental || 0);
    more *= (support.more.elemental ?? 1) * (1 + (stats.elementalMorePct || 0));
  }
  if (type === 'physical') more *= 1 + (stats.physicalDotMorePct || 0);
  if (dot.spellDamage) {
    scale += stats.spellDamagePct + (increased.spell || 0) + (sourceInc.spell || 0);
    more *= (support.more.spell ?? 1) * (stats.painAttunement && stats.onLowLife ? 1.3 : 1);
  }
  if (dot.projectileDamage) {
    scale += stats.projectilePct + (increased.projectile || 0) + (sourceInc.projectile || 0);
    more *= support.projectileMore;
  }
  if (type === 'fire') more *= support.igniteMore;
  const dotResult = Object.assign(Object.create(stats), {
    fireDotMultiplier:(stats.fireDotMultiplier || 0) + (stats.sourceFireDotMultiplier || 0),
    coldDotMultiplier:(stats.coldDotMultiplier || 0) + (stats.sourceColdDotMultiplier || 0),
  });
  return Math.max(0, scale * more * dotMultiplier(dotResult, type));
}

export function inflictActiveDot(state, stats, skill, support, dot, repeatScale, instanceId) {
  const rate = dot.rate * activeDotMultiplier(stats, skill, support, dot) * repeatScale *
    (state.playerHp >= stats.maxHp ? support.fullLifeMore : 1);
  const native = skill.effects.nativeDot;
  const kind = native?.kind ?? 'native-dot';
  const data = {kind, type:dot.type, rate, duration:dot.duration, repeatPolicy:dot.repeatPolicy,
    levelStat:dot.levelStat, ground:Boolean(dot.ground), sourceActionId:skill.id,
    ...(dot.stage > 0 ? {stage:dot.stage} : {}),
    ...(dot.maxStages ? {maxStages:dot.maxStages} : {})};
  if (kind === 'native-dot') data.damageType = dot.type;
  if (dot.maxStacks) data.maxStacks = dot.maxStacks;
  if (dot.stageCountStat) {
    data.stage = dot.stage;
    if (dot.stage === stats.sourceSkillStats[dot.stageCountStat]) data.fireExposure = Math.max(0, -stats.sourceSkillStats['base_fire_damage_resistance_%'] / 100);
  }
  applyPobActiveDot(state.enemy.ailments, data, instanceId || state.activeGemInstanceId);
}
