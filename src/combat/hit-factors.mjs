// Shared hit multipliers: panel average hit, panel DPS, Tempest
// Shield trigger and live combat all assemble the same common factors
// here, so a factor added to one surface cannot silently miss another
// (2026-12-31 duplicate-code audit). Hit-only factors stay out of the
// ailment base: callers multiply these into the hit, never into the
// ailment packet.

// Crest of Desire double damage / Black Zenith more hit damage.
export const socketedHitFactor = stats =>
  (stats.socketedDoubleDamage ? 2 : 1) * (1 + (stats.socketedHitMorePct || 0));

// Support hit-more x socketed factor x Frenzy more. Panel and Tempest
// read frenzyMoreFactor off the calculated stats; live combat passes
// its freshly rolled charge factor through the same shape.
export const commonHitFactor = (stats, support) =>
  (support?.hitMore || 1) * socketedHitFactor(stats)
  * (stats.frenzyMoreFactor || 1);

// Conditional support mores shared by panel expectation and live hits:
// Damage on Full Life while full, Hypothermia while chilled. The
// panel passes its condition snapshot, live combat the real state.
export const conditionHitFactor = (support, {fullLife = false, chilled = false} = {}) =>
  (support?.fullLifeMore > 1 && fullLife ? support.fullLifeMore : 1)
  * (support?.chilledMore > 1 && chilled ? support.chilledMore : 1);

// Panel condition factor: the shared conditions plus Fist of War at
// its steady-state boosted share of attacks (live combat boosts the
// actual first slam after the interval instead).
export const panelConditionFactor = (support, conditions = {}) =>
  conditionHitFactor(support, conditions)
  * (support?.fist?.damageMore > 1
    ? 1 + (support.fist.damageMore - 1) * (conditions.fistShare || 1)
      / Math.max(1, conditions.repeats || 1)
    : 1);
