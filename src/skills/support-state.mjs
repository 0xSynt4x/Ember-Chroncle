// Real combat state for conditional supports (batch 5): Inspiration
// charges and Trinity/Unholy resonance. State lives on the game state
// (s.supportState) so it serialises with the save; reads are lazy and
// pure (derived from timestamps), writes materialise on the event.
//
// Inspiration (3.19): spending mana on a supported skill grants an
// Inspiration Charge (max 5, 10s, gaining refreshes; quality extends
// duration). Spending a cumulative threshold of mana loses all charges
// and resets the counter.
// Trinity (3.19): a hit whose highest damage type is elemental gains
// 25 Resonance/second for 2 seconds of the other two elements; each
// element not being gained loses 5/second. Cap 50 per element.
// Unholy Trinity mirrors this for physical/lightning/chaos.
export const RESONANCE_TYPES = {
  resonance: ['fire', 'cold', 'lightning'],
  unholyResonance: ['physical', 'lightning', 'chaos'],
};

export function newSupportState() {
  const pool = types => ({
    values: Object.fromEntries(types.map(type => [type, 0])),
    gainUntil: Object.fromEntries(types.map(type => [type, 0])),
    updatedAt: 0,
  });
  return {
    inspirationCharges: 0,
    inspirationManaSpent: 0,
    inspirationUntil: 0,
    resonance: pool(RESONANCE_TYPES.resonance),
    unholyResonance: pool(RESONANCE_TYPES.unholyResonance),
  };
}

export function ensureSupportState(s) {
  if (!s.supportState || typeof s.supportState !== 'object')
    s.supportState = newSupportState();
  const state = s.supportState;
  for (const [key, types] of Object.entries(RESONANCE_TYPES)) {
    if (!state[key] || typeof state[key] !== 'object')
      state[key] = newSupportState()[key];
    state[key].values ??= {};
    state[key].gainUntil ??= {};
    for (const type of types) {
      if (!Number.isFinite(state[key].values[type])) state[key].values[type] = 0;
      if (!Number.isFinite(state[key].gainUntil[type])) state[key].gainUntil[type] = 0;
    }
    if (!Number.isFinite(state[key].updatedAt)) state[key].updatedAt = 0;
  }
  for (const key of ['inspirationCharges', 'inspirationManaSpent', 'inspirationUntil'])
    if (!Number.isFinite(state[key])) state[key] = 0;
  return state;
}

// Current resonance per type at `elapsed`, without mutating state.
// Gain windows and the -5/s decay of non-gaining types are integrated
// piecewise from the last materialisation.
export function currentResonance(s, kind = 'resonance') {
  const types = RESONANCE_TYPES[kind];
  const pool = s.supportState?.[kind];
  const out = Object.fromEntries(types.map(type => [type, 0]));
  if (!pool) return out;
  const now = s.elapsed || 0;
  const from = Math.min(pool.updatedAt || 0, now);
  for (const type of types) {
    let value = pool.values?.[type] || 0;
    const gainUntil = pool.gainUntil?.[type] || 0;
    if (now > from) {
      const gaining = Math.max(0, Math.min(now, gainUntil) - from);
      const decaying = Math.max(0, now - Math.max(from, gainUntil));
      value = value + 25 * gaining - 5 * decaying;
    }
    out[type] = Math.max(0, Math.min(50, value));
  }
  return out;
}

export function lowestResonance(s, kind = 'resonance') {
  return Math.min(...Object.values(currentResonance(s, kind)));
}

// A hit landed: materialise current values, then start/refresh the
// 2-second gain window for every type except the highest damage type.
// Ties for highest: only the remaining type gains. If the highest type
// is outside the pool (physical/chaos for Trinity), nothing gains.
export function noteResonanceHit(s, kind, highestTypes) {
  const types = RESONANCE_TYPES[kind];
  const highest = (Array.isArray(highestTypes) ? highestTypes : [highestTypes])
    .filter(type => types.includes(type));
  if (!highest.length || highest.length >= types.length) return false;
  const state = ensureSupportState(s);
  const pool = state[kind];
  pool.values = currentResonance(s, kind);
  pool.updatedAt = s.elapsed || 0;
  for (const type of types)
    if (!highest.includes(type)) pool.gainUntil[type] = (s.elapsed || 0) + 2;
  return true;
}

export function inspirationChargesAt(s) {
  const state = s.supportState;
  if (!state || !(state.inspirationUntil > (s.elapsed || 0))) return 0;
  return Math.max(0, Math.min(5, Math.trunc(state.inspirationCharges || 0)));
}

// Mana was actually spent on a skill linked with Inspiration Support.
// `rule` is supportBonuses().inspiration {threshold, chance, durationPct}.
export function noteInspirationMana(s, rule, manaSpent) {
  if (!rule?.threshold || !(manaSpent > 0)) return;
  const state = ensureSupportState(s);
  if (!(state.inspirationUntil > (s.elapsed || 0))) {
    state.inspirationCharges = 0;
    state.inspirationManaSpent = 0;
  }
  state.inspirationManaSpent += manaSpent;
  state.inspirationCharges = Math.min(5, (state.inspirationCharges || 0) + 1);
  state.inspirationUntil = (s.elapsed || 0) + 10 * (1 + (rule.durationPct || 0));
  if (state.inspirationManaSpent >= rule.threshold) {
    state.inspirationCharges = 0;
    state.inspirationManaSpent = 0;
    state.inspirationUntil = 0;
  }
}

export function validateSupportState(raw, elapsed, finite) {
  if (raw.supportState === undefined) raw.supportState = newSupportState();
  const state = raw.supportState;
  if (!state || typeof state !== 'object' || Array.isArray(state))
    throw Error('辅助状态无效。');
  if (!Number.isInteger(state.inspirationCharges)
    || state.inspirationCharges < 0 || state.inspirationCharges > 5
    || !finite(state.inspirationManaSpent, 0, 1e9)
    || !finite(state.inspirationUntil, 0, elapsed + 60))
    throw Error('灵感充能状态无效。');
  for (const [key, types] of Object.entries(RESONANCE_TYPES)) {
    const pool = state[key];
    if (!pool || typeof pool !== 'object' || Array.isArray(pool)
      || !finite(pool.updatedAt, 0, elapsed + 60))
      throw Error('共鸣状态无效。');
    for (const type of types) {
      if (!finite(pool.values?.[type], 0, 50)
        || !finite(pool.gainUntil?.[type], 0, elapsed + 60))
        throw Error('共鸣状态无效。');
    }
  }
  return state;
}
