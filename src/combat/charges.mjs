/** Optional, deterministic three-charge subsystem. The caller owns the 0.25s clock. */
export const CHARGE_TYPES = Object.freeze(['frenzy', 'power', 'endurance']);
export const CHARGE_TICK_SECONDS = 0.25;
export const CHARGE_CAP = 3;
export const CHARGE_DURATION = 10; // PoE original: 10s, gaining refreshes whole type
const SAVE_VERSION = 9;
const DIRECT_SOURCES = [...CHARGE_TYPES, 'warcry', 'powerChargeOnManaSpent'];
const CHARGE_EVENTS = ['Kill','Crit','Block','BlockAttack','BlockSpell'];
const CHANCE_KEYS = [
  ...CHARGE_TYPES.flatMap(type => CHARGE_EVENTS.map(event => `${type}ChargeOn${event}`)),
  'enduranceChargeOnHit', 'enduranceChargeOnHitBleedingEnemy', 'powerChargeOnKillFrozenEnemy',
  'powerChargeOnStun', 'powerChargeOnMeleeStun', 'frenzyChargeOnAttackIgnite', 'enduranceChargeOnAttackFreeze',
  'powerChargeOnNonCritClawDagger', 'powerChargeOnShockChilled', 'enduranceChargePerSecondIfHitRecently',
  // Cluster notables: Enduring Focus / Liquid Inspiration.
  'enduranceChargeChancePerSecondWhileChannelling', 'powerChargeChanceOnManaFlask',
  'frenzyChargeOnHitWhileBleeding',
  // Trap/mine uniques and Charged Traps/Mines supports (folded into
  // stats by the engine): registering them keeps the charge system
  // enabled for trap/mine builds.
  'powerChargeOnTrapTriggerChance', 'frenzyChargeOnTrapTriggerChance',
  'enduranceChargeOnTrapTriggerChance',
  'powerChargeOnTrapThrowChance', 'frenzyChargeOnTrapThrowChance',
  'enduranceChargeOnTrapThrowChance',
  'powerChargeOnMineDetonateChance', 'frenzyChargeOnMineDetonateChance',
  // Defiant Stand: guaranteed charges on placing a banner at maximum
  // Valour (counts, clamped to 1 in sources; the engine grants the
  // full stat count). Registering keeps charges enabled for it.
  'enduranceChargeOnFullValourBanner', 'frenzyChargeOnFullValourBanner',
  // Ascendancy / mastery / passive / corruption grant chances. Every
  // stat key that can grant a charge must register here (or in
  // RANDOM_CHANCE_KEYS / FLAG_KEYS) or the charge system stays
  // disabled and the grant silently does nothing.
  'frenzyChargeOnRareHitChance', 'powerChargeOnNonCritChance',
  'enduranceChargePerSecondWarcry', 'enduranceChargeOnStunChance',
  'frenzyChargeOnKillMainHandChance', 'enduranceChargeOnKillOffHandChance',
  'enduranceChargeOnMeleeStunChance', 'frenzyPowerChargeOnKillChance',
  'frenzyChargeOnShatterChance', 'frenzyChargeOnMarkedHitChance',
  'frenzyChargeOnUniqueHitChance', 'powerChargeOnWandCritChance',
  'enduranceChargeMaxChance', 'frenzyToAlliesOnDeath',
];
// warcryChargeChancePerPower (Mob Mentality) is rolled in warcries.mjs;
// it registers here so the charge system stays enabled for that source.
const RANDOM_CHANCE_KEYS = ['randomChargeOnKillChance','randomChargeOnBlockChance','warcryChargeChancePerPower',
  'randomChargeOnTrapTriggerChance', 'randomChargeOnHitChance'];
const ALL_CHANCE_KEYS = [...CHANCE_KEYS, ...RANDOM_CHANCE_KEYS];
const SOURCE_KEYS = [...DIRECT_SOURCES, ...ALL_CHANCE_KEYS, 'minFrenzyCharges', 'minPowerCharges', 'minEnduranceCharges'];
// B6: alternative / special charges. Brutal replaces Endurance, Affliction
// replaces Frenzy, Absorption replaces Power (Maven belts); Brine is gained
// instead of Endurance with a chance (Tidebreaker). Alt stacks live beside
// the three basic stacks, share the replaced type's cap/duration, and take
// the replaced type's minimum. Effects are folded in unique-states.mjs.
export const ALT_CHARGE_TYPES = Object.freeze(['brutal', 'affliction', 'absorption', 'brine']);
const ALT_OF = {endurance: 'brutal', frenzy: 'affliction', power: 'absorption'};
const BASE_OF_ALT = {brutal: 'endurance', affliction: 'frenzy', absorption: 'power', brine: 'endurance'};
// Boolean behaviour flags carried in sources (from unique line stats).
const FLAG_KEYS = ['brutalChargeReplace', 'afflictionChargeReplace', 'absorptionChargeReplace',
  'loseFrenzyOnMax', 'losePowerOnMax', 'loseEnduranceOnMax', 'gainFrenzyOnMaxPower',
  'losePowerOnBlock', 'loseEnduranceOnHitTaken', 'losePowerOnCrit',
  'gainEnduranceOnLosePower', 'maxFrenzyEqualsPower', 'maxEnduranceEqualsFrenzy',
  'maxChargesZero', 'countAsMaxPower', 'countAsMaxFrenzy', 'countAsMaxEndurance',
  'innerConviction',
  // Source-only flags: equipped unique grant lines and grant gems
  // (Frenzy / Power Charge on Critical / Endurance Charge on Melee
  // Stun / Charged Traps+Mines) register their colour here.
  'chargeGrantSourceFrenzy', 'chargeGrantSourcePower',
  'chargeGrantSourceEndurance'];
// Unified grant-source registry: every source key that can grant a
// charge, mapped to the colour(s) it grants. available() and
// anySource() read only this table (plus minimums), so a grant path
// whose key is missing here cannot enable/keep its colour -- the
// orb-sources test iterates this table and scans the source tree
// for unregistered grant keys.
const typedChance = key => key.startsWith('frenzyPower')
  ? ['frenzy', 'power']
  : CHARGE_TYPES.filter(type => key.startsWith(type));
export const CHARGE_GRANT_SOURCES = Object.freeze(Object.fromEntries([
  ...CHARGE_TYPES.map(type => [type, Object.freeze([type])]),
  ['warcry', Object.freeze(['endurance'])],
  ['powerChargeOnManaSpent', Object.freeze(['power'])],
  ...CHANCE_KEYS.map(key => [key, Object.freeze(typedChance(key))]),
  ...RANDOM_CHANCE_KEYS.map(key => [key, Object.freeze([...CHARGE_TYPES])]),
  ['gainFrenzyOnMaxPower', Object.freeze(['frenzy'])],
  ['gainEnduranceOnLosePower', Object.freeze(['endurance'])],
  ['brutalChargeReplace', Object.freeze(['endurance'])],
  ['afflictionChargeReplace', Object.freeze(['frenzy'])],
  ['absorptionChargeReplace', Object.freeze(['power'])],
  ['brineChargeChance', Object.freeze(['endurance'])],
  ['chargeGrantSourceFrenzy', Object.freeze(['frenzy'])],
  ['chargeGrantSourcePower', Object.freeze(['power'])],
  ['chargeGrantSourceEndurance', Object.freeze(['endurance'])],
]));
export const chargeTypeAvailable = (sources, type) =>
  sources[minimumKeys[type]] > 0 ||
  Object.entries(CHARGE_GRANT_SOURCES).some(([key, types]) =>
    types.includes(type) && sources[key] > 0);
const STAT_KEYS = ['generated', 'consumed', 'hits', 'kills', 'bossTicks', 'bossCoveredTicks'];
const capKeys = {frenzy: 'maxFrenzyCharges', power: 'maxPowerCharges', endurance: 'maxEnduranceCharges'};
const minimumKeys = {frenzy: 'minFrenzyCharges', power: 'minPowerCharges', endurance: 'minEnduranceCharges'};
const byType = value => Object.fromEntries(CHARGE_TYPES.map(type => [type, value(type)]));
const available = chargeTypeAvailable;

function chances(stats) {
  return Object.fromEntries(ALL_CHANCE_KEYS.map(key => [key, Math.max(0, Math.min(1, stats[key] ?? 0))]));
}

/** Keep conditional rolls distinct from the guaranteed grants of gems and warcries. */
const GRANT_GEMS = {
  'pob-frenzy': 'chargeGrantSourceFrenzy',
  'pob-frenzy-alt-x': 'chargeGrantSourceFrenzy',
  'pob-support-power-charge-on-critical': 'chargeGrantSourcePower',
  'pob-support-endurance-charge-on-melee-stun': 'chargeGrantSourceEndurance',
};
export function chargeSources(s, stats, fromGem) {
  const sources = byType(type => fromGem('orb', type));
  sources.warcry = Object.values(s.equipment || {}).some(item =>
    (item?.sockets?.gemIds || []).some(id =>
      s.gemInstances?.[id]?.definitionId === 'pob-enduring-cry'));
  sources.powerChargeOnManaSpent = !!stats.powerChargeOnManaSpent;
  Object.assign(sources, chances(stats));
  for (const key of Object.values(minimumKeys)) sources[key] = Math.max(0, Math.floor(stats[key] ?? 0));
  for (const key of FLAG_KEYS) sources[key] = !!(stats[key] > 0);
  sources.brineChargeChance = Math.max(0, Math.min(1, stats.brineChargeChance ?? 0));
  sources.inyaEpiphanyChance = Math.max(0, Math.min(1, stats.inyaEpiphanyChance ?? 0));
  sources.loseChargeSelfDamage = Math.max(0, stats.loseChargeSelfDamage ?? 0);
  sources.shockSelfOnMaxPower = !!(stats.shockSelfOnMaxPower > 0);
  sources.gluttonousTide = !!(stats.gluttonousTide > 0);
  // Grant gems socketed in equipped items register their colour;
  // Charged Traps/Mines grant a random colour on trigger/detonate.
  for (const item of Object.values(s.equipment || {}))
    for (const id of item?.sockets?.gemIds || []) {
      const definitionId = s.gemInstances?.[id]?.definitionId;
      if (GRANT_GEMS[definitionId]) sources[GRANT_GEMS[definitionId]] = true;
      if (definitionId === 'pob-support-charged-traps'
          || definitionId === 'pob-support-charged-mines')
        for (const type of CHARGE_TYPES)
          sources['chargeGrantSource' + type[0].toUpperCase()
            + type.slice(1)] = true;
    }
  return sources;
}

function sourceSettings(sources) {
  const direct = Object.fromEntries(DIRECT_SOURCES.map(key => [key, !!sources[key]]));
  Object.assign(direct, chances(sources));
  for (const key of Object.values(minimumKeys)) direct[key] = Math.max(0, Math.floor(sources[key] ?? 0));
  for (const key of FLAG_KEYS) direct[key] = !!sources[key];
  direct.brineChargeChance = Math.max(0, Math.min(1, sources.brineChargeChance ?? 0));
  direct.inyaEpiphanyChance = Math.max(0, Math.min(1, sources.inyaEpiphanyChance ?? 0));
  direct.loseChargeSelfDamage = Math.max(0, sources.loseChargeSelfDamage ?? 0);
  direct.shockSelfOnMaxPower = !!sources.shockSelfOnMaxPower;
  direct.gluttonousTide = !!sources.gluttonousTide;
  return direct;
}
const anySource = sources => SOURCE_KEYS.some(key => sources[key]) ||
  FLAG_KEYS.some(key => sources[key]) ||
  Object.keys(CHARGE_GRANT_SOURCES).some(key => sources[key] > 0);

function settings(sources, stats = {}) {
  const minimum = byType(type => Math.max(0, Math.min(20, Math.floor(stats[minimumKeys[type]] ?? 0))));
  let cap = byType(type => Math.max(minimum[type], Math.max(1, Math.min(20, CHARGE_CAP + (stats[capKeys[type]] ?? 0)))));
  // Badge of the Brotherhood / Replica: maximum equals the other type's.
  if (sources.maxFrenzyEqualsPower) cap.frenzy = cap.power;
  if (sources.maxEnduranceEqualsFrenzy) cap.endurance = cap.frenzy;
  if (sources.maxChargesZero) { cap = byType(() => 0); for (const type of CHARGE_TYPES) minimum[type] = 0; }
  // Inner Conviction: cannot gain Frenzy Charges.
  if (sources.innerConviction) { cap.frenzy = 0; minimum.frenzy = 0; }
  const duration = byType(type => {
    const seconds = CHARGE_DURATION * (1 + (stats[`${type}ChargeDurationPct`] ?? 0)
      + (stats.chargeDurationPct ?? 0));
    // Expiration is observed on the first simulation tick at or after the deadline.
    return Math.max(1, Math.ceil(seconds / CHARGE_TICK_SECONDS - 1e-9)) * CHARGE_TICK_SECONDS;
  });
  return {sources: sourceSettings({...sources, ...Object.fromEntries(CHARGE_TYPES.map(type => [minimumKeys[type], minimum[type]]))}), cap, duration, minimum};
}

export function createCharges(options = {}) {
  const enabled = options.enabled === true;
  const sources = options.sources ?? byType(() => enabled);
  const {cap, duration} = options;
  return assertState({
    version: SAVE_VERSION, enabled, manaSpent:0,
    sources: sourceSettings(enabled ? sources : {}),
    duration: byType(type => duration?.[type] ?? duration ?? CHARGE_DURATION),
    cap: byType(type => cap?.[type] ?? cap ?? CHARGE_CAP),
    minimum: byType(() => 0),
    stacks: byType(() => []),
    alt: Object.fromEntries(ALT_CHARGE_TYPES.map(type => [type, []])),
    sinceGain: byType(() => 99), sinceLoss: byType(() => 99),
    lost: byType(() => 0), pendingSelfDamage: 0, pendingShockSelf: 0, gluttonArrows: 0,
    stats: { generated: 0, consumed: 0, hits: 0, kills: 0, bossTicks: 0, bossCoveredTicks: 0 },
  });
}

/** A build change may remove charges, but cannot refresh a running timer. */
export function syncCharges(state, sources, stats) {
  if (!state.enabled) return state;
  const next = settings(sources, stats);
  if (!anySource(next.sources)) return Object.assign(state, createCharges());
  if (state.sources.powerChargeOnManaSpent && !next.sources.powerChargeOnManaSpent) state.manaSpent=0;
  Object.assign(state, next);
  for (const type of CHARGE_TYPES) {
    const list = state.stacks[type];
    // Alternative charges replace the basic type outright: basic stacks
    // (including minimums, which move to the alternative) are cleared.
    const replaced = state.sources[ALT_OF[type] + 'ChargeReplace'];
    const timers = !replaced && available(state.sources, type) ? list.filter(time => time > 0).slice(0, state.cap[type] - state.minimum[type]) : [];
    const nextStacks = replaced ? [] :
      [...Array(state.minimum[type]).fill(0), ...timers.map(time => Math.min(time, state.duration[type]))];
    list.splice(0, list.length, ...nextStacks);
  }
  for (const alt of ALT_CHARGE_TYPES) {
    const base = BASE_OF_ALT[alt];
    const replaced = alt === 'brine' ? state.sources.brineChargeChance > 0
      : state.sources[alt + 'ChargeReplace'];
    const list = state.alt[alt];
    const timers = replaced ? list.filter(time => time > 0).slice(0, state.cap[base] - state.minimum[base]) : [];
    list.splice(0, list.length, ...(replaced ? [...Array(state.minimum[base]).fill(0), ...timers] : []));
  }
  return state;
}

/** Validate derived limits only after the engine has restored the build. */
export function validateChargeSources(state, sources, stats) {
  const expected = state.enabled ? settings(sources, stats) : settings({});
  if (state.legacySources) {
    // Adopt recomputed values for keys registered after the save.
    for (const key of LEGACY_SOURCE_KEYS)
      state.sources[key] = expected.sources[key];
    delete state.legacySources;
  }
  if (state.enabled && !anySource(expected.sources) ||
      SOURCE_KEYS.some(key => state.sources[key] !== expected.sources[key]) ||
      FLAG_KEYS.some(key => !!state.sources[key] !== !!expected.sources[key]) ||
      state.sources.brineChargeChance !== expected.sources.brineChargeChance ||
      state.sources.inyaEpiphanyChance !== expected.sources.inyaEpiphanyChance ||
      state.sources.loseChargeSelfDamage !== expected.sources.loseChargeSelfDamage ||
      !!state.sources.shockSelfOnMaxPower !== !!expected.sources.shockSelfOnMaxPower ||
      !!state.sources.gluttonousTide !== !!expected.sources.gluttonousTide ||
      CHARGE_TYPES.some(type => state.minimum[type] !== expected.minimum[type] || state.cap[type] !== expected.cap[type] || state.duration[type] !== expected.duration[type])) {
    throw Error('三色球来源或天赋与构筑不符。');
  }
  return state;
}

export function fillCharges(state) {
  if (!state.enabled) return state;
  for (const type of CHARGE_TYPES) {
    if (available(state.sources, type)) grantStacks(state, type, state.cap[type]);
  }
  for (const alt of ALT_CHARGE_TYPES) {
    const base = BASE_OF_ALT[alt];
    if (state.sources[alt + 'ChargeReplace'] || (alt === 'brine' && state.sources.brineChargeChance > 0))
      pushStacks(state, state.alt[alt], base, state.cap[base]);
  }
  return state;
}

const LEGACY_SOURCE_KEYS = [
  'frenzyChargeOnRareHitChance', 'powerChargeOnNonCritChance',
  'enduranceChargePerSecondWarcry', 'enduranceChargeOnStunChance',
  'frenzyChargeOnKillMainHandChance', 'enduranceChargeOnKillOffHandChance',
  'enduranceChargeOnMeleeStunChance', 'frenzyPowerChargeOnKillChance',
  'frenzyChargeOnShatterChance', 'frenzyChargeOnMarkedHitChance',
  'frenzyChargeOnUniqueHitChance', 'powerChargeOnWandCritChance',
  'enduranceChargeMaxChance', 'frenzyToAlliesOnDeath',
  'randomChargeOnHitChance',
  'chargeGrantSourceFrenzy', 'chargeGrantSourcePower',
  'chargeGrantSourceEndurance',
];
function assertState(state) {
  if (state && typeof state === 'object' && state.sources
      && LEGACY_SOURCE_KEYS.every(key => state.sources[key] === undefined)) {
    for (const key of LEGACY_SOURCE_KEYS)
      state.sources[key] ??= key.startsWith('chargeGrantSource') ? false : 0;
    state.legacySources = true;
  }
  if (state && typeof state === 'object') {
    state.alt ??= Object.fromEntries(ALT_CHARGE_TYPES.map(type => [type, []]));
    state.sinceGain ??= byType(() => 99); state.sinceLoss ??= byType(() => 99);
    state.lost ??= byType(() => 0);
    state.pendingSelfDamage ??= 0; state.pendingShockSelf ??= 0; state.gluttonArrows ??= 0;
    // Sources are never defaulted here: a save missing a source field is
    // forged/corrupt, not an old save to migrate (project policy), and
    // filling 0/false would let a removed zero-valued field slip past the
    // recomputed-source comparison in validateChargeSources. Exception:
    // keys registered after the save was written (LEGACY_SOURCE_KEYS)
    // fill 0/false and flag the state so validateChargeSources lets
    // syncCharges adopt the recomputed values for those keys only.
  }
  if (!state || state.version !== SAVE_VERSION || typeof state.enabled !== 'boolean') throw new TypeError('Invalid charges save');
  if (!Number.isSafeInteger(state.manaSpent) || state.manaSpent < 0 || state.manaSpent >= 200 ||
      (!state.sources?.powerChargeOnManaSpent && state.manaSpent !== 0)) throw new TypeError('Invalid Mana spent progress');
  if (!state.stacks || !state.stats || DIRECT_SOURCES.some(key => typeof state.sources?.[key] !== 'boolean')) throw new TypeError('Invalid charges save');
  if (!state.minimum || CHARGE_TYPES.some(type => !Number.isInteger(state.minimum[type]) || state.minimum[type] < 0 || state.minimum[type] > 20)) throw new TypeError('Invalid charge minimum');
  for (const key of ALL_CHANCE_KEYS) {
    const chance = state.sources[key];
    if (!Number.isFinite(chance) || chance < 0 || chance > 1) throw new TypeError('Invalid charge chance');
  }
  for (const key of [...FLAG_KEYS, 'shockSelfOnMaxPower', 'gluttonousTide']) {
    if (typeof state.sources[key] !== 'boolean') throw new TypeError('Invalid charge source flag');
  }
  for (const key of ['brineChargeChance', 'inyaEpiphanyChance']) {
    const chance = state.sources[key];
    if (!Number.isFinite(chance) || chance < 0 || chance > 1) throw new TypeError('Invalid charge chance');
  }
  if (!Number.isFinite(state.sources.loseChargeSelfDamage) || state.sources.loseChargeSelfDamage < 0)
    throw new TypeError('Invalid charge self damage');
  let timedTotal = 0;
  for (const type of CHARGE_TYPES) {
    const cap = state.cap?.[type], duration = state.duration?.[type];
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isInteger(cap) || cap < 0 || cap > 20) throw new TypeError('Invalid charge settings');
    const list = state.stacks[type];
    const minimum = state.sources[ALT_OF[type] + 'ChargeReplace']
      ? 0 : state.minimum[type];
    const limit = state.enabled && available(state.sources, type) ? cap : 0;
    if (!Array.isArray(list) || minimum > cap || list.length < minimum || list.length > limit ||
        list.slice(0, minimum).some(time => time !== 0) ||
        list.slice(minimum).some(time => !Number.isFinite(time) || time <= 0 || time > duration)) throw new TypeError(`Invalid ${type} stacks`);
    timedTotal += list.length - minimum;
  }
  for (const alt of ALT_CHARGE_TYPES) {
    const list = state.alt?.[alt], base = BASE_OF_ALT[alt];
    if (!Array.isArray(list) || list.length > state.cap[base] ||
        list.some(time => !Number.isFinite(time) || time < 0 || time > state.duration[base]))
      throw new TypeError(`Invalid ${alt} stacks`);
  }
  for (const type of CHARGE_TYPES) {
    if (!Number.isFinite(state.sinceGain[type]) || state.sinceGain[type] < 0 ||
        !Number.isFinite(state.sinceLoss[type]) || state.sinceLoss[type] < 0 ||
        !Number.isSafeInteger(state.lost[type]) || state.lost[type] < 0)
      throw new TypeError('Invalid charge timers');
  }
  const stats = state.stats;
  for (const key of STAT_KEYS) if (!Number.isSafeInteger(stats[key]) || stats[key] < 0) throw new TypeError(`Invalid charges statistic: ${key}`);
  if (stats.bossCoveredTicks > stats.bossTicks || stats.consumed + timedTotal > stats.generated) throw new TypeError('Invalid charges totals');
  return state;
}

/** Count one successful Mana-funded skill payment and grant once per 200 Mana. */
export function chargeForManaSpent(state, amount) {
  if (!state?.enabled || !state.sources?.powerChargeOnManaSpent || !Number.isFinite(amount) || amount <= 0) return 0;
  const total=state.manaSpent+amount;
  const thresholds=Math.floor((total+1e-9)/200);
  state.manaSpent=Math.max(0,total-thresholds*200);
  if (thresholds) grantStacks(state,'power',thresholds);
  return thresholds;
}

function pushStacks(state, list, baseType, amount) {
  // Original: gaining a charge refreshes duration of all charges of
  // that type, including when already at cap (added may be 0).
  for (let i = 0; i < list.length; i++) if (list[i] > 0) list[i] = state.duration[baseType];
  const added = Math.min(amount, state.cap[baseType] - list.length);
  for (let i = 0; i < added; i++) list.push(state.duration[baseType]);
  state.stats.generated += added;
  if (added > 0) state.sinceGain[baseType] = 0;
  return added;
}
// Lose every timed stack of a type (minimum charges stay). Records the
// loss for Kingsguard / Voll's Devotion style consumers.
export function loseAllCharges(state, type) {
  if (!state.enabled) return 0;
  const list = state.stacks[type];
  const lost = Math.max(0, list.length - state.minimum[type]);
  if (lost > 0) {
    list.length = state.minimum[type];
    state.lost[type] += lost; state.sinceLoss[type] = 0;
    if (type === 'power' && state.sources.gainEnduranceOnLosePower)
      grantStacks(state, 'endurance', lost);
  }
  return lost;
}
export function loseOneCharge(state, type) {
  if (!state.enabled) return 0;
  const list = state.stacks[type];
  if (list.length <= state.minimum[type]) return 0;
  list.pop();
  state.lost[type] += 1; state.sinceLoss[type] = 0;
  if (type === 'power' && state.sources.gainEnduranceOnLosePower)
    grantStacks(state, 'endurance', 1);
  return 1;
}
function onReachMax(state, type) {
  const loseKey = 'lose' + type[0].toUpperCase() + type.slice(1) + 'OnMax';
  if (state.stacks[type].length < state.cap[type] || state.cap[type] === 0) return;
  if (type === 'power' && state.sources.shockSelfOnMaxPower) state.pendingShockSelf = 1;
  if (type === 'power' && state.sources.loseChargeSelfDamage > 0)
    state.pendingSelfDamage += state.sources.loseChargeSelfDamage;
  if (type === 'frenzy' && state.sources.gluttonousTide)
    state.gluttonArrows = state.stacks.frenzy.length;
  if (state.sources[loseKey]) loseAllCharges(state, type);
  if (type === 'power' && state.sources.gainFrenzyOnMaxPower)
    grantStacks(state, 'frenzy', 1);
}
function grantStacks(state, type, amount, rng) {
  if (!state.enabled || amount <= 0) return 0;
  // Alternative charges replace the basic type outright.
  const alt = ALT_OF[type];
  if (alt && state.sources[alt + 'ChargeReplace'])
    return pushStacks(state, state.alt[alt], type, amount);
  // Brine: each Endurance Charge gained may become a Brine Charge instead.
  if (type === 'endurance' && state.sources.brineChargeChance > 0) {
    let added = 0;
    for (let i = 0; i < amount; i++) {
      if (rng && rng() < state.sources.brineChargeChance)
        added += pushStacks(state, state.alt.brine, 'endurance', 1);
      else added += pushStacks(state, state.stacks.endurance, 'endurance', 1);
    }
    onReachMax(state, type);
    return added;
  }
  // Inya's Epiphany: gaining Power Charges may fill to maximum instead.
  if (type === 'power' && state.sources.inyaEpiphanyChance > 0 && rng &&
      rng() < state.sources.inyaEpiphanyChance)
    amount = Math.max(amount, state.cap.power - state.stacks.power.length);
  const added = pushStacks(state, state.stacks[type], type, amount);
  onReachMax(state, type);
  return added;
}
export function altChargeCount(state, alt) {
  return state?.enabled ? (state.alt?.[alt]?.length ?? 0) : 0;
}
// Effective count for per-charge scaling: alternative charges do not count
// as the basic type; "count as maximum" does.

export function grantSkillCharge(state, type, rng) {
  if (state.enabled && CHARGE_TYPES.includes(type)) grantStacks(state, type, 1, rng);
}
export function grantChargesToMax(state, type, rng) {
  if (!state.enabled) return 0;
  return grantStacks(state, type, state.cap[type], rng);
}
// +N seconds to remaining duration of timed stacks (Goblinedge culling).

/** Apply an explicit event grant; hit/kill events are counted for coverage analytics. */
export function chargeEvent(state, event, grant = {}, rng) {
  if (!['hit', 'kill', 'boss-hit', 'boss-kill'].includes(event)) throw new TypeError('Unknown charge event');
  if (!state.enabled) return false;
  for (const type of CHARGE_TYPES) {
    const amount = grant[type] ?? 0;
    if (!Number.isInteger(amount) || amount < 0 || amount > 20) throw new TypeError('Grant must be a non-negative integer');
  }
  if (event.includes('hit')) state.stats.hits++;
  if (event.includes('kill')) state.stats.kills++;
  for (const type of CHARGE_TYPES) {
    if (state.sources[type] && grant[type]) grantStacks(state, type, grant[type], rng);
  }
  return true;
}

/** The corresponding hit or kill has already been counted by chargeEvent. */
export function rollChargeEvent(state, event, stats, rng) {
  const suffixes = chargeRollSuffixes(event);
  if (!state.enabled) return;
  for (const type of CHARGE_TYPES) {
    const keys = suffixes.map(suffix => type + suffix).filter(key => state.sources[key]);
    if (!keys.length || state.stacks[type].length >= state.cap[type]) continue;
    const chance = Math.min(1, keys.reduce((total,key) => total + (stats[key] ?? 0), 0));
    if (chance >= 1 || (chance > 0 && rng() < chance)) grantStacks(state, type, 1, rng);
  }
  const randomChanceKey = event === 'kill' ? 'randomChargeOnKillChance' :
    isBlockEvent(event) ? 'randomChargeOnBlockChance' : null;
  if (randomChanceKey && state.sources[randomChanceKey] > 0) {
    const chance = Math.max(0, Math.min(1, stats[randomChanceKey] ?? 0));
    if (chance >= 1 || (chance > 0 && rng() < chance)) {
      const index = Math.min(CHARGE_TYPES.length - 1, Math.floor(rng() * CHARGE_TYPES.length));
      const type = CHARGE_TYPES[index];
      if (state.stacks[type].length < state.cap[type]) grantStacks(state, type, 1, rng);
      else for (let i = state.minimum[type]; i < state.stacks[type].length; i++) state.stacks[type][i] = state.duration[type];
    }
  }
}

function isBlockEvent(event) {
  const events = Array.isArray(event) ? event : [event];
  return events.some(type => ['block','blockAttack','blockSpell'].includes(type));
}

function chargeRollSuffixes(event) {
  if (event === 'hitTaken') return ['ChargeOnHit'];
  if (event === 'kill') return ['ChargeOnKill'];
  if (event === 'crit') return ['ChargeOnCrit'];
  if (event === 'hitBleedingEnemy') return ['ChargeOnHitBleedingEnemy'];
  if (event === 'killFrozenEnemy') return ['ChargeOnKillFrozenEnemy'];
  if (event === 'stun') return ['ChargeOnStun'];
  if (event === 'meleeStun') return ['ChargeOnMeleeStun'];
  if (event === 'attackIgnite') return ['ChargeOnAttackIgnite'];
  if (event === 'attackFreeze') return ['ChargeOnAttackFreeze'];
  const blockTypes = Array.isArray(event) ? event : [event];
  if (!blockTypes.length || blockTypes.some(type => !['block','blockAttack','blockSpell'].includes(type))) {
    throw new TypeError('Unknown charge roll');
  }
  const suffixes = ['ChargeOnBlock'];
  if (blockTypes.includes('blockAttack')) suffixes.push('ChargeOnBlockAttack');
  if (blockTypes.includes('blockSpell')) suffixes.push('ChargeOnBlockSpell');
  return suffixes;
}

/** Player hits only; call once before the hit can inflict or replace ailments. */
export function rollBleedingHitCharge(state, enemy, stats, rng, elapsed = 0) {
  if (enemy.ailments?.some(a => a.kind === 'bleed' && a.remaining > elapsed && a.rate > 0)) {
    rollChargeEvent(state, 'hitBleedingEnemy', stats, rng);
  }
}

/** Advance exactly one simulation tick and account for boss-time coverage. */
export function tickCharges(state, { boss = false } = {}) {
  if (!state.enabled) return state;
  if (boss) state.stats.bossTicks++;
  let covered = false;
  for (const type of CHARGE_TYPES) {
    const list = state.stacks[type];
    const minimum = state.minimum[type];
    let active = minimum;
    for (let i = minimum; i < list.length; i++) {
      const time = list[i];
      if (time > CHARGE_TICK_SECONDS) list[active++] = time - CHARGE_TICK_SECONDS;
    }
    list.length = active;
    if (active) covered = true;
    state.sinceGain[type] += CHARGE_TICK_SECONDS;
    state.sinceLoss[type] += CHARGE_TICK_SECONDS;
  }
  for (const alt of ALT_CHARGE_TYPES) {
    const base = BASE_OF_ALT[alt], list = state.alt[alt];
    const replaced = alt === 'brine' ? state.sources.brineChargeChance > 0
      : state.sources[alt + 'ChargeReplace'];
    const minimum = replaced && alt !== 'brine' ? state.minimum[base] : 0;
    let active = minimum;
    for (let i = minimum; i < list.length; i++)
      if (list[i] > CHARGE_TICK_SECONDS) list[active++] = list[i] - CHARGE_TICK_SECONDS;
    if (list.length > active) state.sinceLoss[base] = 0;
    list.length = active;
  }
  if (boss && covered) state.stats.bossCoveredTicks++;
  return state;
}

/** Consume up to count stacks of one type and return the number actually spent. */
export function consumeCharges(state, type, count = 1) {
  if (!CHARGE_TYPES.includes(type) || !Number.isInteger(count) || count < 0) throw new TypeError('Invalid charge consumption');
  if (!state.enabled) return 0;
  const minimum = state.minimum[type];
  const spent = Math.min(count, state.stacks[type].length - minimum);
  state.stacks[type].splice(minimum, spent);
  state.stats.consumed += spent;
  if (spent > 0) { state.lost[type] += spent; state.sinceLoss[type] = 0;
    if (type === 'power' && state.sources.gainEnduranceOnLosePower)
      grantStacks(state, 'endurance', spent); }
  return spent;
}

export function chargeSnapshot(state) {
  assertState(state);
  const { bossTicks, bossCoveredTicks } = state.stats;
  return { enabled: state.enabled, manaSpent:state.manaSpent, stacks: byType(type => state.stacks[type].length), alt: Object.fromEntries(ALT_CHARGE_TYPES.map(type => [type, state.alt[type].length])), minimum: {...state.minimum}, bossCoverage: bossTicks ? bossCoveredTicks / bossTicks : 0, stats: { ...state.stats } };
}

export function serializeCharges(state) {
  assertState(state);
  return JSON.stringify(state);
}

export function deserializeCharges(serialized) {
  const state = typeof serialized === 'string' ? JSON.parse(serialized) : structuredClone(serialized);
  return assertState(state);
}

export function restoreOrbs(value){
  if(value===undefined)return createCharges();
  const c=deserializeCharges(value);
  if (CHARGE_TYPES.some(type => c.stacks[type].some(t => !Number.isInteger(t / CHARGE_TICK_SECONDS)))) throw Error('三色球计时无效。');
  return c;
}
// Original Frenzy effect: 4% more Damage per charge (speed/crit/resistance
// folds live in getStats). Per-charge more is linear in PoB
// (1 + 0.04 x charges, one more source), not compounded per charge.
// Charges are never auto-consumed at full stacks.
export function frenzyDamageMultiplier(c){
  return c?.enabled ? 1 + .04 * c.stacks.frenzy.length : 1;
}
