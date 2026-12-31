// Pure planning functions. A caller pays once per use and passes each result
// through the ordinary hit/ailment pipeline, including repeats and returns.
const count = value => Math.max(0, Math.trunc(value ?? 0));

export function pobSupportCooldown(bonuses, source = {}) {
  const rate = (1 + (bonuses.cooldownRecoveryPct ?? 0) + (source.recoveryPct ?? 0)
    + (source.trap ? bonuses.trap?.cooldownRecoveryPct ?? 0 : 0)) * (bonuses.cooldownRecoveryMore ?? 1);
  const seconds = Math.max(source.cooldown ?? 0, bonuses.cooldownSeconds ?? 0);
  return {
    cooldownMs: seconds ? Math.round(seconds * 1000 / Math.max(rate, 0.01)) : 0,
    storedUses: (source.storedUses ?? bonuses.storedUses ?? 1) + (source.instant ? 0 : bonuses.extraCooldownUses ?? 0),
    windowMs: Math.round((source.windowMs ?? 0) * (1 + (bonuses.retaliationWindowPct ?? 0))),
  };
}

export function pobSupportedGemProgress(bonuses, {level, quality, cap, xp}) {
  return {
    level: Math.min(cap, level + (bonuses.activeGemLevel ?? 0)),
    quality: quality + (bonuses.activeGemQuality ?? 0),
    // The multiplier belongs to the support being trained, never the active.
    supportXp: Math.floor(xp * (1 + (bonuses.localGemXpPct ?? 0))),
  };
}

export function pobSupportDeployment(bonuses, kind, source = {}) {
  const deploy = bonuses[kind] ?? {};
  const totem = kind === 'totem';
  const mine = kind === 'mine';
  const extra = bonuses.assembly;
  let additional = deploy.additional ?? 0;
  if (extra && !totem) {
    const roll = source.assemblyRoll;
    if (!Number.isFinite(roll)) throw new TypeError('Swift Assembly requires a seeded roll.');
    if (roll < extra.three) additional += 3;
    else if (roll < extra.three + extra.two) additional += 2;
    else if (roll < extra.three + extra.two + extra.one) additional++;
  }
  const ballista = deploy.ballista || source.ballista;
  const limit = (source.limit ?? 1) + (deploy.extraLimit ?? 0) + (ballista ? deploy.extraBallistas ?? 0 : 0);
  const durationMs = (deploy.durationMs ?? source.durationMs ?? 0) * (1 + (deploy.durationPct ?? 0)) * (bonuses.duration ?? 1);
  const speed = totem ? 1 + (deploy.placementSpeedPct ?? 0) : (1 + (deploy.throwSpeedPct ?? 0)) * (deploy.throwSpeedMore ?? 1);
  const throwTime = 1 + (bonuses.projectiles?.throwTimePerProjectile ?? 0) * count(source.projectiles);
  const distanceOK = !mine || !deploy.minimumDistance || (source.distance ?? deploy.minimumDistance) >= deploy.minimumDistance;
  const ownerReady = !deploy.requiresOwnerAttack || Boolean(source.ownerAttacked);
  return {
    kind, count: Math.min(limit, (deploy.double ? 2 : 1) + additional), limit,
    durationMs: Math.round(durationMs), detonationMs: deploy.detonationMs ?? source.detonationMs,
    placementMs: Math.round((source.placementMs ?? 0) * throwTime / speed),
    useIntervalMs: Math.round((source.useIntervalMs ?? 0) / (deploy.attackSpeedMore ?? deploy.castSpeedMore ?? 1)),
    damageMore: (deploy.damageMore ?? 1) * (bonuses.deploymentDamageMore ?? 1)
      * (1 + (deploy.damagePerDetonation ?? 0) * count(source.priorDetonations)),
    damagePct: deploy.damagePct ?? 0, lifePct: deploy.lifePct ?? 0, level: deploy.level ?? source.level,
    doubleDamageChance: Math.min(1, (deploy.doubleDamagePerMine ?? 0) * count(source.activeMines)),
    ready: distanceOK && ownerReady && (durationMs === 0 || (source.ageMs ?? 0) < durationMs),
  };
}

/** A fork replaces a projectile with two (or three) branches. Each branch
 * pierces, forks, chains, then returns at most once in the single encounter. */
export function pobSupportActionPlan(bonuses, source = {}) {
  const projectile = bonuses.projectiles ?? {};
  const shots = Math.max(1, Math.floor(((source.projectiles ?? 1) + (bonuses.additionalProjectiles ?? 0)) * (projectile.countMore ?? 1)));
  // Kineticism: projectiles cannot pierce, fork or chain.
  const noTopology = Boolean(source.noPierceForkChain);
  const chains = noTopology ? 0
    : Math.floor(((source.chains ?? 0) + (projectile.chains ?? 0)) * (projectile.chainMore ?? 1));
  const pierces = noTopology ? 0 : count(source.pierces) + count(projectile.pierce);
  const forks = noTopology ? 0 : (projectile.fork ? 1 : 0) + count(projectile.additionalForks);
  const repeats = bonuses.repeatMultipliers ?? [1];
  const seals = Math.min(count(source.seals), count(bonuses.seals?.limit));
  const cascades = count(bonuses.cascade?.perSide) * (bonuses.cascade?.sideways ? 4 : 2);
  const segments = [];
  const fist = bonuses.fist && (source.fistReady ?? true);
  const isRuthless = bonuses.ruthlessPeriod && source.actionNumber > 0 && source.actionNumber % bonuses.ruthlessPeriod === 0;
  const areaPct = (bonuses.areaOfEffectPct ?? 0) + (fist ? bonuses.fist.areaPct : 0);
  function emit(kind, action, multiplier = 1) {
    const areaMore = (bonuses.areaOfEffectMore ?? 1) * (kind === 'splash' ? bonuses.splash.areaMore : 1);
    const hitMore = action.damageMore * multiplier * (isRuthless ? 1 + bonuses.ruthless : 1);
    const ailmentMore = action.damageMore * multiplier * (isRuthless ? 1 + bonuses.ruthlessAilment : 1);
    segments.push({kind, repeat: action.repeat, seal: action.seal, hitMore, ailmentMore,
      areaFactor: (1 + areaPct + action.areaPct) * areaMore});
  }
  function branch(action, depth) {
    emit(depth ? 'fork' : 'initial', action);
    if (!depth) for (let i = 0; i < pierces; i++) emit('pierce', action);
    if (depth < forks) {
      const chance = projectile.extraForkChance ?? 0;
      if (chance > 0 && chance < 1 && !source.random) throw new TypeError('Greater Fork requires a seeded random function.');
      const extra = chance >= 1 || (chance > 0 && source.random() < chance);
      for (let i = 0; i < (extra ? 3 : 2); i++) branch(action, depth + 1);
      return;
    }
    for (let i = 0; i < chains; i++) emit('chain', action);
    if (projectile.returning) emit('return', action, projectile.returnMore);
  }
  for (let repeat = 0; repeat < repeats.length; repeat++) {
    for (let seal = 0; seal <= seals; seal++) {
      const action = {repeat, seal, areaPct: (bonuses.repeats?.areaPerRepeat ?? 0) * repeat,
        damageMore: repeats[repeat] * (seal ? bonuses.seals.damageMore : 1) * (fist ? bonuses.fist.damageMore : 1)};
      for (let i = 0; i < shots; i++) branch(action, 0);
      for (let i = 0; i < cascades; i++) emit('cascade', action);
      for (let i = 0; i < count(bonuses.spiritStrikes); i++) emit('strike', action);
      if (bonuses.splash?.enabled) emit('splash', action, bonuses.splash.damageMore);
    }
  }
  return {shots, chains, segments, sealsSpent: seals,
    attackTimeFactor: 1 + (projectile.attackTimePerProjectile ?? 0) * shots,
    projectileSpeedFactor: (1 + (bonuses.projectileSpeedPct ?? 0)) * (projectile.speedMore ?? 1),
    stunMs: isRuthless ? bonuses.ruthlessStunMs : source.stunMs,
  };
}

/** Only the additional damage edges. Pass these to resolveConversions.gained
 * alongside physicalToFire. The original channels still supply conversions. */
export function pobSupportGainEdges(bonuses) {
  const edges = [];
  for (const [key, from, to] of [
    ['extraPhysLightning', 'physical', 'lightning'], ['extraPhysChaos', 'physical', 'chaos'], ['extraColdFire', 'cold', 'fire'],
  ]) {
    if (bonuses[key]) edges.push({from, to, amount: bonuses[key], source: 'support:' + key});
  }
  return edges;
}

export function pobSupportHitResult(bonuses, hit) {
  const common = hit.rarity === 'normal' || hit.rarity === 'magic';
  const cull = Math.max(bonuses.culling ?? 0, common ? bonuses.commonCull ?? 0 : 0);
  const damage = Math.max(0, hit.damage);
  const remaining = Math.max(0, hit.life - damage);
  const culled = !bonuses.cannotKillWithHits && damage > 0 && remaining > 0 && remaining <= cull * hit.maxLife;
  const life = bonuses.cannotKillWithHits && hit.life > 0 ? Math.max(1, remaining) : culled ? 0 : remaining;
  const inflicted = Math.min(damage, hit.life - life);
  return {
    life, culled, lifeGained: damage > 0 ? (bonuses.lifeOnHit ?? 0) + (culled ? Math.floor((hit.playerMaxLife ?? 0) * (bonuses.cullRecovery ?? 0)) : 0) : 0,
    lifeLeeched: inflicted * (bonuses.lifeLeech ?? 0), manaLeeched: hit.attack ? inflicted * (bonuses.manaLeech ?? 0) : 0,
    energyShieldLeeched: inflicted * (bonuses.energyShieldLeech ?? 0),
    canBleed: !bonuses.cannotBleed, poisons: hit.poisoned ? 1 + (bonuses.extraPoisons ?? 0) : 0,
    chill: bonuses.elementalFocus ? 0 : Math.max(hit.chill ?? 0, bonuses.chillFromShock ? hit.shock ?? 0 : 0),
    shock: bonuses.elementalFocus ? 0 : Math.max(hit.shock ?? 0, bonuses.shockFromChill ? hit.chill ?? 0 : 0),
    chillEffectFactor: 1 + (bonuses.chillEffectPct ?? 0) + (bonuses.nonDamagingAilmentEffect ?? 0),
    shockEffectFactor: 1 + (bonuses.shockEffectPct ?? 0) + (bonuses.nonDamagingAilmentEffect ?? 0),
    shockDamage: (hit.lightningDamage ?? 0) * (bonuses.shockDamageMore ?? 1),
    coldTakenPct: bonuses.bonechill?.hits && !bonuses.elementalFocus ? hit.chill ?? 0 : 0,
  };
}

export function pobSupportAilment(bonuses, {kind, dps, durationMs, critical = false, ruptureStacks = 0}) {
  const bleed = kind === 'bleed';
  const rupture = bleed && bonuses.rupture ? Math.min(3, ruptureStacks) : 0;
  const speed = bonuses.ailmentRate ?? 1;
  const elemental = ['ignite', 'freeze', 'chill', 'shock'].includes(kind);
  const extraDuration = (elemental ? bonuses.elementalAilmentDurationPct ?? 0 : 0)
    + (kind === 'shock' ? bonuses.shockDurationPct ?? 0 : 0);
  const duration = durationMs * ((bonuses.ailmentDuration ?? 1) + extraDuration) / speed;
  const taken = 1 + rupture * ((bonuses.rupture?.damageTakenMore ?? 1) - 1);
  const time = 1 + rupture * ((bonuses.rupture?.timeMore ?? 1) - 1);
  return {
    dps: dps * speed * taken * (critical ? 1 + (bonuses.criticalAilmentDotMultiplier ?? 0) : 1),
    durationMs: Math.round(duration / time),
    ruptureStacks: bleed && critical && bonuses.rupture?.onCritBleed ? Math.min(3, rupture + 1) : rupture,
  };
}

/** Extra modifiers for the shared stat pass, before conversion. Only the
 * increases missing from the existing all/spell/melee/projectile pass enter
 * increasedDamage here. The caller uses addedFire and addedPhysical as gem
 * damage, with the active skill's added-damage effectiveness. */
export function pobSupportStatAdjustments(bonuses, source = {}) {
  const increased = bonuses.increased ?? {};
  const area = Boolean(source.area);
  const attack = Boolean(source.attack);
  const extraDamage = (area ? increased.area ?? 0 : 0) + (attack ? increased.attack ?? 0 : 0)
    + (source.channel ? increased.channel ?? 0 : 0);
  const accuracy = ((source.accuracy ?? 0) + (bonuses.accuracy ?? 0))
    * (1 + (source.accuracyPct ?? 0) + (bonuses.accuracyPct ?? 0));
  const areaFactor = (1 + (source.areaPct ?? 0) + (bonuses.areaOfEffectPct ?? 0)) * (bonuses.areaOfEffectMore ?? 1);
  const projectileSpeed = (1 + (source.projectileSpeedPct ?? 0) + (bonuses.projectileSpeedPct ?? 0))
    * (bonuses.projectiles?.speedMore ?? 1);
  const attackMin = (source.attackMin ?? 0) * (bonuses.minimumAttackMore ?? 1);
  const attackMax = (source.attackMax ?? 0) * (bonuses.maximumAttackMore ?? 1);
  return {
    accuracy, areaFactor, projectileSpeed, attackMin, attackMax,
    lifeLeech: bonuses.lifeLeech ?? 0, manaLeech: attack ? bonuses.manaLeech ?? 0 : 0,
    energyShieldLeech: bonuses.energyShieldLeech ?? 0,
    increasedDamage: extraDamage, damageMore: area ? bonuses.areaDamageMore ?? 1 : 1,
    baseCritChance: (source.baseCritChance ?? 0) + (bonuses.baseCritChance ?? 0),
    addedPhysical: bonuses.addedPhysical, addedFire: bonuses.addedFire,
    hitTakenMore: bonuses.hitTakenMore ?? 1, manaRegenPct: bonuses.manaRegenPct ?? 0,
    warcryTimeMs: Math.round((source.warcryTimeMs ?? 0) / (1 + (bonuses.warcry?.speedPct ?? 0))),
    brandIntervalMs: Math.round((source.brandIntervalMs ?? 0) / (bonuses.brand?.activationMore ?? 1)),
    attachedMs: Math.round((source.attachedMs ?? 0) * (bonuses.brand?.attachedDurationMore ?? 1)),
    detachedMs: Math.round((source.detachedMs ?? 0) * (bonuses.brand?.detachedDurationMore ?? 1)),
  };
}

/** Resistances and block are fractions. The caller supplies a seeded roll for
 * each probabilistic defence bypass, shared by the components of one hit. */
export function pobSupportDefences(bonuses, enemy, rolls = {}) {
  const block = bonuses.block ?? {};
  const overpowered = enemy.overpowered ? block.overpoweredReduction ?? 0 : 0;
  const resistance = {};
  const invert = rolls.invert < (bonuses.invertResistanceChance ?? 0);
  const ignore = rolls.ignore < (bonuses.ignoreLightningChaosResistanceChance ?? 0);
  for (const type of ['fire', 'cold', 'lightning', 'chaos']) {
    const current = enemy.resistance?.[type] ?? 0;
    const hitResistance = type !== 'chaos' && invert ? -current : current;
    resistance[type] = ignore && (type === 'lightning' || type === 'chaos') ? 0
      : hitResistance - (bonuses.penetration?.[type] ?? 0);
  }
  return {
    resistance,
    physicalReduction: rolls.physical < (bonuses.ignorePhysicalReductionChance ?? 0) ? 0 : enemy.physicalReduction ?? 0,
    attackBlock: Math.max(0, (enemy.attackBlock ?? 0) - (block.attackReduction ?? 0) - overpowered),
    spellBlock: Math.max(0, (enemy.spellBlock ?? 0) - (block.spellReduction ?? 0) - overpowered),
    overpoweredMs: enemy.blocked ? block.overpoweredMs ?? 0 : 0,
    stunThreshold: (enemy.stunThreshold ?? 0) * Math.max(0, 1 - (bonuses.stun?.thresholdReduction ?? 0)),
    stunMs: (enemy.stunMs ?? 0) * (1 + (bonuses.stun?.durationPct ?? 0))
      * (rolls.doubleStun < (bonuses.stun?.doubleDurationChance ?? 0) ? 2 : 1),
  };
}

export function pobSupportAura(bonuses, source = {}) {
  const aura = bonuses.aura ?? {};
  const curse = bonuses.curse ?? {};
  const enabled = (!aura.requiresGuardian || source.guardianAlive) && (!source.hexproof || curse.ignoreHexproofChance >= 1);
  const effect = 1 + (aura.effectPct ?? 0) + (source.curse ? 0 : aura.nonCurseEffectPct ?? 0);
  const self = enabled && !aura.alliesOnly && !(source.herald && aura.noHeraldBuff);
  const duration = aura.durationMs ?? curse.groundDurationMs ?? source.durationMs ?? 0;
  // Increased curse effect (e.g. Hextouch/Blasphemy quality in 3.19)
  // joins the pool; marks use their own reduced/increased term.
  const curseEffect = (1 + (source.mark ? curse.markEffectPct ?? 0
    : curse.effectPct ?? 0)) * (curse.effectMore ?? 1);
  return {
    enabled: Boolean(enabled), selfEffect: self ? effect : 0, allyEffect: enabled ? effect : 0,
    durationMs: Math.round(duration * (bonuses.duration ?? 1) * (1 + (curse.durationPct ?? 0)) * (curse.durationMore ?? 1)),
    curseEffect: enabled ? curseEffect : 0, curseAura: Boolean(curse.aura),
    curseAreaFactor: 1 + (curse.areaPct ?? 0), auraAreaFactor: 1 + (aura.areaPct ?? 0),
    disablesCrit: Boolean(enabled && curse.disablesCrit),
    malignantMadness: Boolean(enabled && curse.madnessSeconds && source.elapsedMs >= curse.madnessSeconds * 1000),
    disablesOtherManaReservations: Boolean(enabled && aura.disablesOtherManaReservations),
    blessing: Boolean(aura.blessing), castTimeMs: bonuses.instant ? 0 : bonuses.castTimeMs ?? source.castTimeMs,
  };
}

export function pobSupportMinion(bonuses, source) {
  const minion = bonuses.minionSupport ?? {};
  const pool = (source.maxLife ?? 0) + (source.maxEnergyShield ?? 0);
  return {
    limit: Math.floor(source.limit * (minion.countMore ?? 1)),
    incoming: (source.incoming ?? 0) * (minion.damageTakenMore ?? 1),
    redirected: (source.ownerIncoming ?? 0) * (minion.damageRedirect ?? 0),
    guardianPhysicalDps: pool * (minion.guardianDrain ?? 0),
    critMultiplier: (source.critMultiplier ?? 0) + (minion.criticalStrikeMultiplier ?? 0),
    wispDamage: (source.wispDamage ?? 0) * (bonuses.wispDamageMore ?? 1),
  };
}

export function pobSupportDamageOverTime(bonuses, source) {
  const burning = source.type === 'fire';
  const dotMore = bonuses.dotTyped?.[source.type] ?? 1;
  const rate = source.dps * dotMore * (1 + (burning ? bonuses.increased?.burning ?? 0 : 0));
  const bond = bonuses.frigidBond;
  const banner = bonuses.banner;
  const bannerStacks = banner ? Math.floor((source.elapsedMs ?? 0) / banner.intervalMs)
    - Math.max(0, Math.floor(((source.elapsedMs ?? 0) - banner.durationMs) / banner.intervalMs)) : 0;
  return {
    dps: rate,
    beamColdDps: bond?.enabled && source.inBeam ? bond.dps * (1 + (source.spellDamagePct ?? 0)) : 0,
    beamDurationMs: bond?.durationMs ?? 0,
    corruptedBloodDps: banner ? Math.min(10, bannerStacks) * banner.dpsPerValour * (source.valour ?? 0) : 0,
    soulGainPreventionMs: bonuses.vaalPhysicalDps ? 0 : source.preventionMs ?? 0,
    selfPhysicalDamage: (bonuses.vaalPhysicalDps ?? 0) * (source.preventionMs ?? 0) / 1000,
  };
}
