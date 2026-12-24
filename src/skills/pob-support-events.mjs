import {pobSupportCooldown} from './pob-support-actions.mjs';

// State belongs to one active instance in one socket group. Event times are
// simulation milliseconds. Callers provide their seeded random stream.
function succeeds(chance, random) {
  if (!chance || chance <= 0) return false;
  if (chance >= 1) return true;
  if (!random) throw new TypeError('A probabilistic support event requires a seeded random function.');
  return random() < chance;
}

const grantEvents = {
  SupportShockwave: ['meleeHit', 'shockwave'],
  SupportVoidShockwave: ['meleeHit', 'shockwave'],
  SupportImpendingDoom: ['hexEnd', 'onHexEnd'],
  SupportPrismaticBurst: ['attackHit', 'prismaticBurst'],
  SupportFlamewood: ['totemHitTaken', 'onTotemHit'],
  SupportSacredWisps: ['attackHit', 'wisps'],
  SupportPyre: ['ignitedMeleeHit', 'pyre'],
  SupportBonespire: ['warcry', 'bonespire'],
  SupportFoulgrasp: ['brandRecall', 'foulgrasp'],
  SupportHiveborn: ['offering', 'hiveborn'],
  SupportFissure: ['slamImpact', 'fissure'],
  SupportGreaterKineticInstability: ['attackCrit', 'instabilityCrit'],
  SupportVoidstorm: ['rainImpact', 'onRainImpact'],
  SupportCrystalfall: ['slamImpact', 'crystalfall'],
  SupportKineticInstability: ['attackKill', 'instabilityKill'],
  SupportLivingLightning: ['lightningHit', 'onLightningHit'],
};

function eventMatches(kind, event) {
  switch (kind) {
    case 'attackHit': return event.type === 'hit' && event.attack;
    case 'meleeHit': return event.type === 'hit' && event.melee;
    case 'attackCrit': return event.type === 'hit' && event.attack && event.critical;
    case 'attackKill': return event.type === 'kill' && event.attack;
    case 'ignitedMeleeHit': return event.type === 'hit' && event.melee && event.ignited;
    case 'lightningHit': return event.type === 'hit' && event.lightningDamage > 0;
    default: return kind === event.type;
  }
}

function grantedTriggers(bonuses, state, event, result, random) {
  const trigger = bonuses.trigger ?? {};
  for (const grant of bonuses.grantedEffects ?? []) {
    const rule = grantEvents[grant.supportEffectId];
    if (rule && eventMatches(rule[0], event) && succeeds(trigger[rule[1]], random)) {
      result.granted.push({...grant});
    }
    if (grant.supportEffectId === 'SupportHextoad' && trigger.hextoadIntervalMs) {
      if (event.type === 'hexStart') {
        state.hexEnd = event.now + bonuses.curse.groundDurationMs;
        state.nextToad = event.now + trigger.hextoadIntervalMs;
      }
      while (state.nextToad <= event.now && state.nextToad <= state.hexEnd) {
        result.granted.push({...grant, at: state.nextToad});
        state.nextToad += trigger.hextoadIntervalMs;
      }
      if (event.type === 'hexEnd' || state.nextToad > state.hexEnd) delete state.nextToad;
    }
    if (grant.supportEffectId === 'SupportWindburst') {
      if (event.type === 'move') state.metres = (state.metres ?? 0) + event.metres;
      if (eventMatches('attackHit', event) && state.metres >= trigger.windburstMetres) {
        state.metres = 0;
        result.granted.push({...grant});
      }
    }
  }
}

function linkedTriggers(bonuses, state, event, result, random) {
  const trigger = bonuses.trigger;
  if (!trigger) return;
  function send(effect, chance) {
    const ids = bonuses.partners?.[effect];
    if (!ids?.length || !succeeds(chance, random)) return;
    if (effect === 'SupportHextouch') result.linked.push(...ids);
    else {
      const cursor = state[effect] ?? 0;
      result.linked.push(ids[cursor % ids.length]);
      state[effect] = (cursor + 1) % ids.length;
    }
  }
  if (event.type === 'hit') {
    send('SupportHextouch', trigger.hexOnHit);
    if (event.attack && event.critical) send('SupportCastOnCriticalStrike', trigger.spellOnAttackCrit);
  }
  if (event.type === 'kill' && event.melee && event.attack) send('SupportCastOnMeleeKill', trigger.spellOnMeleeKill);
  if (event.type === 'channel' && trigger.channelIntervalMs) {
    const elapsed = (state.channelRemainder ?? 0) + event.elapsedMs;
    for (let t = trigger.channelIntervalMs; t <= elapsed; t += trigger.channelIntervalMs) send('SupportCastWhileChannelling', 1);
    state.channelRemainder = elapsed % trigger.channelIntervalMs;
  }
  if (event.type === 'channelEnd') state.channelRemainder = 0;
  if (event.now < (state.readyAt ?? 0)) return;
  let chance;
  switch (event.type) {
    case 'death': chance = trigger.onDeath; break;
    case 'stun': chance = trigger.onStun; break;
    case 'wardBreak': chance = trigger.onWardBreak; break;
    case 'hit':
      if (event.attack && event.rareOrUnique) chance = trigger.onRareAttackHit;
      break;
    case 'attackHit':
      if (event.rareOrUnique) chance = trigger.onRareAttackHit;
      break;
    case 'damageTaken': {
      if (!trigger.onDamageTaken || event.dot) break;
      const threshold = Math.floor(trigger.damageThreshold * (1 + (trigger.thresholdPct ?? 0)));
      state.damageTaken = (state.damageTaken ?? 0) + event.damage;
      if (state.damageTaken >= threshold) {
        state.damageTaken = 0;
        chance = trigger.onDamageTaken;
      }
      break;
    }
    case 'otherBowCost': {
      if (!trigger.manaforged || event.sameSkill) break;
      state.bowMana = (state.bowMana ?? 0) + event.mana;
      if (state.bowMana > 0 && state.bowMana >= event.manaCost * trigger.manaThresholdFactor) {
        state.bowMana = 0;
        chance = trigger.manaforged;
      }
      break;
    }
    case 'linkedTrigger':
      if (trigger.requiresAttackCrit || trigger.requiresMeleeKill || trigger.requiresChannel || trigger.only && bonuses.cost?.free && !trigger.onDeath) chance = 1;
      break;
  }
  if (succeeds(chance, random)) {
    result.triggered = true;
    state.readyAt = event.now + (event.cooldownMs ?? pobSupportCooldown(bonuses).cooldownMs);
  }
}

function paid(bonuses, state, event, result, random) {
  const mana = event.mana ?? 0;
  const life = event.life ?? 0;
  if (mana > 0 && bonuses.inspiration) {
    const rule = bonuses.inspiration;
    state.manaSpent = (state.manaSpent ?? 0) + mana;
    if (succeeds(rule.chance, random)) state.inspirationCharges = Math.min(event.inspirationLimit ?? 5, (state.inspirationCharges ?? 0) + 1);
    if (state.manaSpent >= rule.threshold) {
      state.inspirationCharges = 0;
      state.manaSpent = 0;
    }
  }
  if (bonuses.transfusionThreshold && life > 0) {
    const spent = (state.transfusionLife ?? 0) + life;
    state.transfusionLife = spent % bonuses.transfusionThreshold;
    result.minionSouls = Math.floor(spent / bonuses.transfusionThreshold);
  }
  for (const [name, amount] of [['arcaneSurge', mana], ['lifetap', life]]) {
    const rule = bonuses[name];
    if (!rule || !amount || event.minion) continue;
    const spent = (state[name + 'Spent'] ?? 0) + amount;
    state[name + 'Spent'] = spent % rule.threshold;
    if (spent >= rule.threshold) state[name + 'Until'] = event.now + rule.durationMs;
  }
}

function chargeEvents(bonuses, event, result, random) {
  const gains = bonuses.charges;
  if (!gains) return;
  const gain = (type, chance) => {
    if (succeeds(chance, random)) result.charges.push(type);
  };
  if (event.type === 'hit' && event.critical) gain('power', gains.onCritPower);
  if (event.type === 'hit' && event.melee && event.stunned) gain('endurance', gains.onMeleeStunEndurance);
  if (event.type === 'kill' && event.frozen) gain('frenzy', gains.onFrozenKillFrenzy);
  if (event.type === 'trapTrigger' && event.byEnemy) {
    gain('power', gains.onTrapPower);
    gain('frenzy', gains.onTrapFrenzy);
  }
  if (event.type === 'mineDetonation' && event.targetedEnemy) {
    gain('power', gains.onMinePower);
    gain('frenzy', gains.onMineFrenzy);
  }
}

function onHit(bonuses, state, event, result, random) {
  if (event.attack && bonuses.rageOnHit) result.rage = bonuses.rageOnHit;
  if (event.rareOrUnique && event.hasStolenModifier && succeeds(bonuses.behead?.refreshChance, random)) {
    result.refreshStolenModifierMs = bonuses.behead.stolenDurationMs;
  }
  if (event.melee && bonuses.hallow?.onMeleeHit) {
    result.hallow = {durationMs: bonuses.hallow.durationMs, extraPhysFire: Math.floor(25 * (1 + bonuses.hallow.magnitudePct)) / 100};
  }
  if (event.melee && bonuses.excommunicateMs) result.excommunicateMs = bonuses.excommunicateMs;
  if (event.melee && bonuses.combatRush) result.combatRush = {...bonuses.combatRush};
  if (event.critical && succeeds(bonuses.elusive?.onCritChance, random)) result.gainElusive = true;
  if (bonuses.decayDps) result.decay = {dps: bonuses.decayDps, durationMs: 10000};
  if (bonuses.mirage?.onHit) result.mirage = {...bonuses.mirage};
  if (bonuses.cruelty?.onHit) result.cruelty = {...bonuses.cruelty};
  if (event.attack && succeeds(bonuses.impale?.chance, random)) {
    result.impale = {damage: (event.physicalDamage ?? 0) * 0.1 * (1 + bonuses.impale.effectPct), hits: 5};
  }
  for (const name of ['knockback', 'maim', 'blind', 'wither']) {
    if (succeeds(bonuses[name]?.chance, random)) result[name] = {...bonuses[name]};
  }
  if (succeeds(bonuses.fleeChance, random)) result.flee = true;
  if (bonuses.trauma && event.firstHit && event.melee) {
    state.traumaEnds = (state.traumaEnds ?? []).filter(end => end > event.now);
    state.traumaEnds.push(event.now + bonuses.trauma.durationMs);
    result.selfPhysicalDamage = bonuses.trauma.selfDamagePerStack * state.traumaEnds.length;
  }
  if (bonuses.trinity || bonuses.unholyTrinity) {
    const types = bonuses.trinity ? ['fire', 'cold', 'lightning'] : ['physical', 'lightning', 'chaos'];
    if (types.includes(event.highestDamageType)) {
      result.resonance = {types: types.filter(type => type !== event.highestDamageType), durationMs: 2000, limit: 50};
    }
  }
}

function onKill(bonuses, state, event, result, random) {
  if (bonuses.innervate?.onShockedKill && event.shocked) state.innervatedUntil = event.now + bonuses.innervate.durationMs;
  if (bonuses.drops) result.drops = {...bonuses.drops};
  if (bonuses.behead && event.rarity === 'rare') result.stealModifierMs = bonuses.behead.stolenDurationMs;
  if (bonuses.curse?.transferCount && event.hexed) result.transferHexes = bonuses.curse.transferCount;
  if (bonuses.devour) {
    result.consumedCorpse = true;
    result.life = bonuses.devour.life;
    result.mana = bonuses.devour.mana;
    if (succeeds(bonuses.devour.soulChancePerPower * (event.power ?? 0), random)) result.gainSoul = true;
  }
  if (succeeds(bonuses.explosionChance, random)) {
    if (!random) throw new TypeError('Annihilation requires a seeded random function.');
    result.explosion = {damage: event.maxLife * 0.1, type: ['fire', 'cold', 'lightning'][Math.floor(random() * 3)]};
  }
}

/** Read state without advancing the simulation or consuming randomness. */
export function pobSupportContext(state, now) {
  return {
    seals: state.seals ?? 0, inspirationCharges: state.inspirationCharges ?? 0, momentum: state.momentum ?? 0,
    trauma: (state.traumaEnds ?? []).filter(end => end > now).length,
    arcaneSurge: state.arcaneSurgeUntil > now, lifetap: state.lifetapUntil > now,
    innervated: state.innervatedUntil > now, disgorge: state.disgorgeUntil > now,
    overloadedIntensity: (state.overloadEnds ?? []).filter(end => end > now).length,
    fistReady: now >= (state.fistReadyAt ?? 0),
  };
}

/** Mutates only the supplied active instance's serialisable support state.
 * Call with a committed event, after successful payment or actual hit/kill. */
export function advancePobSupportEvent(bonuses, state, event, random) {
  if (!Number.isFinite(event.now)) throw new TypeError('Support event requires simulation time in ms.');
  const result = {triggered: false, linked: [], granted: [], charges: []};
  const next = {...state};
  linkedTriggers(bonuses, next, event, result, random);
  grantedTriggers(bonuses, next, event, result, random);
  chargeEvents(bonuses, event, result, random);
  if (event.type === 'paid') paid(bonuses, next, event, result, random);
  if (event.type === 'hit') onHit(bonuses, next, event, result, random);
  if (event.type === 'kill') onKill(bonuses, next, event, result, random);
  if (bonuses.seals) {
    const rule = bonuses.seals;
    const last = next.sealTime ?? event.now;
    const accumulated = event.now - last + (next.sealRemainder ?? 0);
    next.seals = Math.min(rule.limit, (next.seals ?? 0) + Math.floor(accumulated / rule.intervalMs));
    next.sealRemainder = next.seals === rule.limit ? 0 : accumulated % rule.intervalMs;
    next.sealTime = event.now;
    if (event.type === 'cast') {
      result.sealsSpent = next.seals;
      next.seals = 0;
    }
  }
  if (event.type === 'cast' && bonuses.wildshards && !(next.disgorgeUntil > event.now)) {
    next.wildshards = (next.wildshards ?? 0) + bonuses.wildshards.perCast;
    if (next.wildshards >= bonuses.wildshards.threshold) {
      next.wildshards = 0;
      next.disgorgeUntil = event.now + bonuses.wildshards.durationMs;
    }
  }
  if (event.type === 'intensityLost' && bonuses.overloadDurationMs) {
    const lost = (next.intensityLost ?? 0) + event.count;
    next.intensityLost = lost % 6;
    next.overloadEnds = (next.overloadEnds ?? []).filter(end => end > event.now);
    for (let n = 6; n <= lost; n += 6) next.overloadEnds.push(event.now + bonuses.overloadDurationMs);
  }
  if (event.type === 'attack' && bonuses.fist && event.now >= (next.fistReadyAt ?? 0)) {
    next.fistReadyAt = event.now + bonuses.fist.intervalMs;
    result.ancestralBoost = true;
  }
  if (bonuses.momentum) {
    const rule = bonuses.momentum;
    if (event.type === 'move') next.momentum = 0;
    if (event.type === 'attack' && !event.channel) next.momentum = (next.momentum ?? 0) + rule.perAttack;
    if (event.type === 'channel') {
      const elapsed = (next.momentumRemainder ?? 0) + event.elapsedMs;
      next.momentumRemainder = elapsed % rule.intervalMs;
      next.momentum = (next.momentum ?? 0) + Math.floor(elapsed / rule.intervalMs);
    }
    if (event.type === 'channelEnd') next.momentumRemainder = 0;
    if (next.momentum >= rule.limit) {
      next.momentum %= rule.limit;
      result.swiftness = {durationMs: rule.durationMs, movementPct: rule.limit * rule.movementPerStack};
    }
  }
  if (event.type === 'warcry' && bonuses.warcry?.consecratedGroundMs) result.consecratedGroundMs = bonuses.warcry.consecratedGroundMs;
  if (bonuses.corruptingCry && (event.type === 'warcry' || event.type === 'exertedFirstHit')) {
    const rule = bonuses.corruptingCry;
    result.corruptedBlood = {durationMs: rule.durationMs, dps: rule.dps, limit: 10,
      stacks: event.type === 'warcry' ? rule.warcryStacks : rule.exertedStacks};
  }
  for (const key of Object.keys(state)) if (!Object.hasOwn(next, key)) delete state[key];
  Object.assign(state, next);
  return result;
}
