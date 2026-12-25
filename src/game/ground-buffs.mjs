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
  const linger = kind === 'consecrated' ? (stats.consecratedLingerSeconds || 0) : 0;
  ground[key] = Math.max(ground[key] || 0, s.elapsed + duration + linger);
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
  if (groundActive(s, 'profane')) {
    result.enemyDamageTakenPct = (result.enemyDamageTakenPct || 0) + PROFANE_DAMAGE_TAKEN_PCT;
    result.onProfaneGround = 1;
  }
  return result;
}
