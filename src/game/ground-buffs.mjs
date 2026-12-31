import {loseResources} from '../combat/survival.mjs';

// Ground buffs, single-target equivalent (no positioning in this game).
// Ground bodies and standing-on-ground conditions are permanent whenever
// the player has a source for that ground (user decision 2026-12-31:
// 地面效果常驻, superseding the earlier condition-only permanence);
// magnitudes, stacking and durations otherwise follow PoE 3.19:
// - Consecrated Ground: players on it regenerate 6% of maximum Life per
//   second and have 50% reduced effect of Curses on them (4s base).
// - Profane Ground: enemies on it have -10% to all Resistances and hits
//   against them have 100% increased Critical Strike Chance.
// - Fungal Ground: allies on it gain 10% of Non-Chaos Damage as extra
//   Chaos Damage; enemies on it deal 10% less Damage.
// - Chilled Ground: 10% chill. Shocked Ground: 15% increased Damage
//   taken. Same-type grounds never stack with themselves.
// - Desecrated Ground (Lightbane Raiment): 250 Chaos Damage per second.
// Timed creation (createGround) still works for sources with no standing
// flag; refreshing extends the remaining time and never stacks.
export const CONSECRATED_DURATION = 4;
export const CONSECRATED_LIFE_REGEN_PCT = .06;
export const CONSECRATED_CURSE_REDUCTION = .5;
export const PROFANE_RESISTANCE_PCT = -.1;
export const PROFANE_CRIT_CHANCE_PCT = 1;
export const FUNGAL_EXTRA_CHAOS_PCT = .1;
export const FUNGAL_ENEMY_LESS_DAMAGE_PCT = .1;
export const CHILLED_GROUND_CHILL = .1;
export const SHOCKED_GROUND_DAMAGE_TAKEN_PCT = .15;
export const DESECRATED_GROUND_CHAOS_PER_SECOND = 250;

export function groundState(s) {
  return s.groundBuffs ??= {consecratedUntil: 0, profaneUntil: 0};
}

// Create/refresh a ground buff. `stats.profaneInstead` (unique) converts
// consecrated ground creation into profane ground, as in the original.
export function createGround(s, kind, duration, stats = {}) {
  const ground = groundState(s);
  if (kind === 'consecrated' && stats.profaneInstead) kind = 'profane';
  const key = kind + 'Until';
  const linger = kind === 'consecrated' ? (stats.consecratedLingerSeconds || 0)
    : kind === 'profane' ? (stats.profaneLingerSeconds || 0) : 0;
  ground[key] = Math.max(ground[key] || 0,
    s.elapsed + duration * (stats.skillDurationFactor ?? 1) + linger);
  if (kind === 'consecrated' && stats.arcaneSurgeOnConsecratedGround)
    s.arcaneSurgeUntil = Math.max(s.arcaneSurgeUntil || 0, s.elapsed + 4);
  return kind;
}

export function groundActive(s, kind) {
  return (s.groundBuffs?.[kind + 'Until'] || 0) > s.elapsed;
}

// Chilled-ground chill magnitude from final stats (support chill
// effect merges after applyGroundStats, so consumption recomputes).
export function groundChillMagnitude(stats) {
  if (!stats?.enemyChilledGround) return 0;
  return Math.min(stats.chillMaxEffect || .3,
    CHILLED_GROUND_CHILL * (1 + (stats.nonDamagingAilmentEffect || 0)
      + (stats.chillEffectPct || 0)
      + (stats.chilledGroundEffectPct || 0)));
}

// Apply active ground effects into a stats object being built by getStats.
// A ground body is permanent while any source for it is present (aura,
// chance-on-hit/kill/block lines, an active flask effect, a granted
// ground skill); it no longer waits for the creation trigger or for
// standing in the patch. Sources with no standing flag still settle
// through the timed createGround channel. Panel and offline both read
// getStats, so both inherit these bodies.
export function applyGroundStats(s, result) {
  const persistentActive = id => Object.values(result.persistentSkillStatus || {})
    .some(st => st.id === id && st.active && !st.generosity);
  const consecratedSource = !!result.stationaryConsecrated
    || persistentActive('pob-zealotry')
    || result.consecratedOnHitChance > 0
    || result.consecratedOnMeleeKillChance > 0
    || !!result.consecratedOnShatter
    || !!result.consecratedOnBlock
    || !!result.consecratedFlaskGround;
  const consecrated = !result.profaneInstead
    && (groundActive(s, 'consecrated') || consecratedSource);
  if (consecrated) {
    // Increased effect of consecrated ground scales both of its effects.
    const effect = 1 + (result.consecratedEffectPct || 0);
    result.lifeRegenPct = (result.lifeRegenPct || 0) + CONSECRATED_LIFE_REGEN_PCT * effect;
    result.reducedCurseEffectOnPlayerPct = Math.min(1,
      (result.reducedCurseEffectOnPlayerPct || 0) + CONSECRATED_CURSE_REDUCTION * effect);
    if (result.consecratedAccuracyPct)
      result.accuracyPct = (result.accuracyPct || 0) + result.consecratedAccuracyPct;
    // Pious Path: life regeneration also recovers energy shield. Modelled
    // as ES regen equal to the consecrated life regen rate.
    if (result.consecratedEsRegen) result.esRegenPct = (result.esRegenPct || 0) + CONSECRATED_LIFE_REGEN_PCT * effect;
    // Sanctuary: consecrated ground applies 15% increased damage taken.
    if (result.consecratedDamageTakenPct) {
      result.enemyDamageTakenPct = (result.enemyDamageTakenPct || 0) + result.consecratedDamageTakenPct;
    }
    result.onConsecratedGround = 1;
  }
  // Profane ground body (3.19): -10% to all enemy resistances and
  // 100% increased critical strike chance against enemies on it.
  // Sources: created ground, Rational Doctrine's intelligence-highest
  // condition, or Broken Faith converting every consecrated source.
  if (groundActive(s, 'profane') || result.profaneGroundPermanent
      || (result.profaneInstead
        && (consecratedSource || groundActive(s, 'consecrated')))) {
    result.enemyElementalResistance =
      (result.enemyElementalResistance || 0) + PROFANE_RESISTANCE_PCT;
    result.enemyChaosResistance =
      (result.enemyChaosResistance || 0) + PROFANE_RESISTANCE_PCT;
    result.critChancePct = (result.critChancePct || 0) + PROFANE_CRIT_CHANCE_PCT;
    result.onProfaneGround = 1;
  }
  // Fungal ground body (3.19): allies gain 10% of non-chaos damage as
  // extra chaos (per conversion stage, like other gain-as-chaos), and
  // enemies on it deal 10% less damage (settled in defense.mjs).
  if (result.fungalGroundStationary || result.fungalGround
      || groundActive(s, 'fungal')) {
    result.extraNonChaosChaos =
      (result.extraNonChaosChaos || 0) + FUNGAL_EXTRA_CHAOS_PCT;
    result.enemyDamageDealtLessPct =
      (result.enemyDamageDealtLessPct || 0) + FUNGAL_ENEMY_LESS_DAMAGE_PCT;
    result.onFungalGround = 1;
  }
  // Chilled ground body: permanent 10% chill on the enemy while a
  // source is up (Arctic Armour, chance-on-freeze/hit-taken lines, an
  // active aquamarine flask). The magnitude scales with chill effect
  // at consumption time (engine tick), capped like other chill.
  if (result.arcticGroundDuration > 0
      || result.chilledGroundOnFreezeChance > 0
      || result.chilledGroundOnHitTakenChance > 0
      || result.chilledFlaskGround
      || groundActive(s, 'chilled')) {
    result.enemyChilledGround = 1;
    result.groundChillMagnitude = Math.min(result.chillMaxEffect || .3,
      CHILLED_GROUND_CHILL * (1 + (result.nonDamagingAilmentEffect || 0)
        + (result.chillEffectPct || 0)
        + (result.chilledGroundEffectPct || 0)));
  }
  // Shocked ground body: 15% increased damage taken, additive in the
  // increased-taken pool with shock itself (original stacking).
  if (result.enemyShockedGround || groundActive(s, 'shocked')) {
    result.enemyDamageTakenPct =
      (result.enemyDamageTakenPct || 0) + SHOCKED_GROUND_DAMAGE_TAKEN_PCT;
    result.onShockedGround = 1;
  }
  // Desecrated ground body (Lightbane Raiment): flat chaos DoT. The
  // rate is finalised in calculateStats once global increased damage
  // is known; combat ticks it per second, panel/offline read the
  // mitigated groundDotDps.
  if (result.desecratedOnBlock || groundActive(s, 'desecrated')) {
    result.desecratedGroundDotBase = DESECRATED_GROUND_CHAOS_PER_SECOND;
    result.onDesecratedGround = 1;
  }
  // Tarred ground only reduces movement speed (50%) and never action
  // speed; the pack model has no enemy movement, so it is flagged for
  // display/audit but deliberately not folded into enemy speed.
  if (result.tarOnBlock || groundActive(s, 'tar'))
    result.enemyTarredGround = 1;
  // Ground-condition bonuses are permanent (2026-12-31 user decision):
  // Steppan Eard's hostile-ground bonuses apply with no hostile ground
  // present. Hostile ground damage/ailments themselves still only tick
  // from real hostile ground (tickHostileGround below).
  if (result.movementSpeedOnShockedGroundPct)
    result.movementSpeed = (result.movementSpeed || 0)
      + result.movementSpeedOnShockedGroundPct;
  if (result.damageOnBurningGroundPct)
    result.damagePct = (result.damagePct || 0)
      + result.damageOnBurningGroundPct;
  if (result.lifeRegenOnChilledGroundPct)
    result.lifeRegenPct = (result.lifeRegenPct || 0)
      + result.lifeRegenOnChilledGroundPct;
  return result;
}

// --- Hostile ground under the player ---
// Sources supply their own magnitude (burning/desecrated damage per
// second); this channel only owns duration, ticking and immunity.
// Unaffected-by-ground passives (Fire Attunement / Hibernator /
// Capacitor) and the unique groundImmune stat zero the effect here, so
// every present and future player ground-damage source respects them.
export const HOSTILE_GROUND_KINDS = ['burning', 'chilled', 'shocked', 'desecrated'];
const groundImmunityStat = {
  burning: 'unaffectedByBurningGround',
  chilled: 'unaffectedByChilledGround',
  shocked: 'unaffectedByShockedGround',
  desecrated: 'unaffectedByDesecratedGround',
};
export function groundImmuneTo(stats, kind) {
  return Boolean(stats?.groundImmune || stats?.[groundImmunityStat[kind]]);
}
export function applyHostileGround(s, kind, duration, rate = 0) {
  if (!HOSTILE_GROUND_KINDS.includes(kind)) throw Error('敌对地面类型无效：' + kind);
  const ground = groundState(s);
  ground[kind + 'GroundUntil'] = Math.max(ground[kind + 'GroundUntil'] || 0, s.elapsed + duration);
  if (rate > 0) ground[kind + 'GroundRate'] = Math.max(ground[kind + 'GroundRate'] || 0, rate);
  return kind;
}
export function hostileGroundActive(s, kind) {
  return (s.groundBuffs?.[kind + 'GroundUntil'] || 0) > s.elapsed;
}
// Chaos resistance against damage over time (Exposure Therapy) stacks
// with ordinary chaos resistance for DoT only, capped like other resists.
export function chaosDotResistance(stats) {
  if (stats.chaosImmune) return 1;
  return Math.min(.75 + (stats.maxChaosResistance || 0),
    (stats.chaosResistance || 0) + (stats.chaosResistanceAgainstDotPct || 0));
}
export function tickHostileGround(s, stats, dt) {
  if (!(dt > 0) || s.playerHp <= 0 || s.recovery > 0) return 0;
  const ground = s.groundBuffs;
  if (!ground) return 0;
  let dealt = 0;
  const dotFactor = Math.max(0, 1 + (stats.damageTakenFromDotPct || 0))
    * (stats.clusterDamageTakenMoreFactor || 1)
    * Math.max(0, 1 - (stats.lessDamageTaken || 0))
    * Math.max(0, 1 - (stats.damageTakenFromDotLessPct || 0));
  for (const [kind, resistance] of [['burning', stats.fireResistance || 0],
      ['desecrated', chaosDotResistance(stats)]]) {
    if (!hostileGroundActive(s, kind) || groundImmuneTo(stats, kind)) continue;
    const rate = ground[kind + 'GroundRate'] || 0;
    if (!(rate > 0)) continue;
    // Solaris Lorica: reduced chaos damage taken over time.
    const chaosDotFactor = kind === 'desecrated'
      ? Math.max(0, 1 - (stats.chaosDotTakenReducedPct || 0)) : 1;
    const mitigated = rate * dt * Math.max(0, 1 - resistance) * dotFactor
      * chaosDotFactor;
    if (mitigated > 0) {
      loseResources(s, stats, mitigated);
      Object.assign(s.lastWound, {kind: kind + 'Ground', raw: rate * dt, mitigated});
      dealt += mitigated;
    }
  }
  // Map ground mods (3.19 pool) are permanent ground in the map:
  // burning/desecrated rates settle through the same resistance and
  // damage-taken channels (no positioning model, see docs/边界.md).
  const mapGround=stats.mapMods?.ground;
  if(mapGround)for(const [kind,resistance,rate] of [
      ['burning',stats.fireResistance||0,mapGround.burningRate],
      ['desecrated',chaosDotResistance(stats),mapGround.desecratedRate]]){
    if(!(rate>0)||groundImmuneTo(stats,kind))continue;
    const chaosDotFactor=kind==='desecrated'
      ?Math.max(0,1-(stats.chaosDotTakenReducedPct||0)):1;
    const mitigated=rate*dt*Math.max(0,1-resistance)*dotFactor*chaosDotFactor;
    if(mitigated>0){loseResources(s,stats,mitigated);dealt+=mitigated;}
  }
  // Chilled/shocked ground keeps the corresponding player ailment up
  // while it lasts; magnitude follows the player-ailment channels.
  if (s.playerAilments) {
    if (hostileGroundActive(s, 'chilled') && !groundImmuneTo(stats, 'chilled'))
      s.playerAilments.chill = Math.max(s.playerAilments.chill, dt);
    if (hostileGroundActive(s, 'shocked') && !groundImmuneTo(stats, 'shocked'))
      s.playerAilments.shock = Math.max(s.playerAilments.shock, dt);
  }
  return dealt;
}
