import {loseResources} from '../combat/survival.mjs';

// Ground buffs, single-target equivalent (no positioning in this game).
// Original values (PoE): Consecrated Ground lasts 4s by default, players on
// it regenerate 6% of maximum Life per second and have 50% reduced effect
// of Curses on them. Profane Ground: enemies on it take 10% increased
// Damage. Refreshing extends the remaining time; effects never stack and
// are not tracked separately (user decision 2026-12-26).
export const CONSECRATED_DURATION = 4;
export const CONSECRATED_LIFE_REGEN_PCT = .06;
export const CONSECRATED_CURSE_REDUCTION = .5;
export const PROFANE_DAMAGE_TAKEN_PCT = .1;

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

// Apply active ground effects into a stats object being built by getStats.
// Stationary consecrated ground (Inquisitor Sanctuary) is permanent while
// stationary; this idle game has no movement, so it counts as active.
export function applyGroundStats(s, result) {
  const consecrated = groundActive(s, 'consecrated') || !!result.stationaryConsecrated;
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
  // Profane ground body: created ground, or Rational Doctrine's
  // intelligence-highest profane condition, which is permanent under
  // the 2026-12-31 ground decision (never double-counted).
  if (groundActive(s, 'profane') || result.profaneGroundPermanent) {
    result.enemyDamageTakenPct = (result.enemyDamageTakenPct || 0) + PROFANE_DAMAGE_TAKEN_PCT;
    result.onProfaneGround = 1;
  }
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
