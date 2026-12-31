// Resident normal-monster corpses (user decision 2026-12-31): corpse
// skills always have normal corpses available, so no corpse skill ever
// idles waiting for a kill or a Desecrate cast. The pool is the same
// allies.corpses counter every consumer already reads (offerings,
// Raise Zombie/Spectre, ascendancy/unique per-corpse lines, Disciple
// of Kitava, Devour support...), with two original bounds:
// - floor: RESIDENT_CORPSES normal corpses are always present (one
//   Desecrate cast creates 5, desecrate_number_of_corpses_to_create);
//   consumption replenishes back to the floor instead of emptying.
// - cap: at most MAX_CORPSES corpses exist (Desecrate/Unearth maximum
//   10, desecrate_maximum_number_of_corpses) plus additionalCorpses
//   from passives, so kill-fed growth and per-corpse scaling stay at
//   original magnitudes instead of accumulating without bound.
// Consumption still counts in full (corpsesConsumed / recent-consume
// channels) even when the resident supply covers part of it: a
// Volatile Dead cast consumes its 3 corpses, a Vaal Detonate Dead its
// 22, at the original cadence; the floor only guarantees supply.
export const RESIDENT_CORPSES = 5;
export const MAX_CORPSES = 10;

export function corpseCap(additional = 0) {
  return MAX_CORPSES + Math.max(0, Math.trunc(additional || 0));
}

/** Clamp the pool into [resident floor, cap]; returns the live count. */
export function ensureResidentCorpses(army, additional = 0) {
  if (!army) return RESIDENT_CORPSES;
  const cap = corpseCap(additional);
  const current = Number.isFinite(army.corpses) ? Math.trunc(army.corpses) : 0;
  army.corpses = Math.min(cap, Math.max(RESIDENT_CORPSES, current));
  return army.corpses;
}

/** Add corpses (kills, Desecrate/Unearth), capped; returns added. */
export function addCorpses(army, count, additional = 0) {
  if (!army || !(count > 0)) return 0;
  ensureResidentCorpses(army, additional);
  const before = army.corpses;
  army.corpses = Math.min(corpseCap(additional),
    army.corpses + Math.trunc(count));
  army.corpsesProduced = Math.min(1e9,
    (army.corpsesProduced || 0) + Math.trunc(count));
  return army.corpses - before;
}

/**
 * Consume `count` corpses at the original cadence. The resident floor
 * replenishes supply, so the full count always settles; the pool
 * itself never drops below the floor. Returns the count consumed.
 */
export function consumeResidentCorpses(army, count, additional = 0) {
  const wanted = Math.max(0, Math.trunc(count || 0));
  if (!army || !wanted) return 0;
  ensureResidentCorpses(army, additional);
  army.corpses = Math.max(RESIDENT_CORPSES, army.corpses - wanted);
  army.corpsesConsumed = Math.min(1e9,
    (army.corpsesConsumed || 0) + wanted);
  return wanted;
}
