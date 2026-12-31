// Corpse supply is gated by a socketed Desecrate gem (user decision
// 2026-12-31, replacing the same-day resident-corpse rule): corpses
// are NOT resident. Only with Desecrate socketed on equipped gear
// does the pool exist -- floor 5 (one Desecrate cast creates 5,
// desecrate_number_of_corpses_to_create), cap 10
// (desecrate_maximum_number_of_corpses) plus additionalCorpses from
// passives, consumption replenishing back to the floor. Without
// Desecrate the pool is 0 and corpse consumers settle nothing.
// The pool is the allies.corpses counter every consumer already
// reads (offerings, Raise Zombie/Spectre, ascendancy/unique
// per-corpse lines, Disciple of Kitava, Devour support...).
// Consumption still counts in full (corpsesConsumed / recent-consume
// channels) while Desecrate is socketed: a Volatile Dead cast
// consumes its 3 corpses, a Vaal Detonate Dead its 22, at the
// original cadence; the floor only guarantees supply.
export const DESECRATE_CORPSES = 5;
export const MAX_CORPSES = 10;
export const DESECRATE_GEM_ID = 'pob-desecrate';

export function corpseCap(additional = 0) {
  return MAX_CORPSES + Math.max(0, Math.trunc(additional || 0));
}

/** True when a Desecrate gem is socketed on equipped gear. */
export function hasDesecrateGem(state) {
  for (const item of Object.values(state?.equipment ?? {})) {
    for (const gemId of item?.sockets?.gemIds ?? []) {
      if (gemId && state.gemInstances?.[gemId]?.definitionId === DESECRATE_GEM_ID)
        return true;
    }
  }
  return false;
}

/**
 * Sync the pool to the Desecrate gate: 0 without the gem, otherwise
 * clamped into [floor, cap]. Returns the live count.
 */
export function syncCorpsePool(state, additional = 0) {
  const army = state?.allies;
  if (!hasDesecrateGem(state)) {
    if (army) army.corpses = 0;
    if (state?.enemy) state.enemy.corpseCount = 0;
    return 0;
  }
  if (!army) return DESECRATE_CORPSES;
  const cap = corpseCap(additional);
  const current = Number.isFinite(army.corpses) ? Math.trunc(army.corpses) : 0;
  army.corpses = Math.min(cap, Math.max(DESECRATE_CORPSES, current));
  return army.corpses;
}

/** Add corpses (kills, Desecrate/Unearth), capped; 0 without Desecrate. */
export function addCorpses(state, count, additional = 0) {
  if (!state?.allies || !(count > 0) || !hasDesecrateGem(state)) {
    syncCorpsePool(state, additional);
    return 0;
  }
  syncCorpsePool(state, additional);
  const army = state.allies;
  const before = army.corpses;
  army.corpses = Math.min(corpseCap(additional),
    army.corpses + Math.trunc(count));
  army.corpsesProduced = Math.min(1e9,
    (army.corpsesProduced || 0) + Math.trunc(count));
  return army.corpses - before;
}

/**
 * Consume `count` corpses at the original cadence. Without a
 * socketed Desecrate nothing is consumed and 0 is returned; with it
 * the full count settles and the pool replenishes to the floor.
 */
export function consumeCorpses(state, count, additional = 0) {
  const wanted = Math.max(0, Math.trunc(count || 0));
  if (!state?.allies || !wanted || !hasDesecrateGem(state)) {
    syncCorpsePool(state, additional);
    return 0;
  }
  syncCorpsePool(state, additional);
  const army = state.allies;
  army.corpses = Math.max(DESECRATE_CORPSES, army.corpses - wanted);
  army.corpsesConsumed = Math.min(1e9,
    (army.corpsesConsumed || 0) + wanted);
  return wanted;
}
