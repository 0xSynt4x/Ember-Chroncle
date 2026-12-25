/** Optional, deterministic three-charge subsystem. The caller owns the 0.25s clock. */
export const CHARGE_TYPES = Object.freeze(['frenzy', 'power', 'endurance']);
export const CHARGE_TICK_SECONDS = 0.25;
export const CHARGE_CAP = 3;
export const CHARGE_DURATION = 4;
const SAVE_VERSION = 8;
const DIRECT_SOURCES = [...CHARGE_TYPES, 'warcry', 'powerChargeOnManaSpent'];
const CHARGE_EVENTS = ['Kill','Crit','Block','BlockAttack','BlockSpell'];
const CHANCE_KEYS = [
  ...CHARGE_TYPES.flatMap(type => CHARGE_EVENTS.map(event => `${type}ChargeOn${event}`)),
  'enduranceChargeOnHit', 'enduranceChargeOnHitBleedingEnemy', 'powerChargeOnKillFrozenEnemy',
  'powerChargeOnStun', 'powerChargeOnMeleeStun', 'frenzyChargeOnAttackIgnite', 'enduranceChargeOnAttackFreeze',
  'powerChargeOnNonCritClawDagger', 'powerChargeOnShockChilled', 'enduranceChargePerSecondIfHitRecently',
  // Cluster notables: Enduring Focus / Liquid Inspiration.
  'enduranceChargeChancePerSecondWhileChannelling', 'powerChargeChanceOnManaFlask',
];
// warcryChargeChancePerPower (Mob Mentality) is rolled in warcries.mjs;
// it registers here so the charge system stays enabled for that source.
const RANDOM_CHANCE_KEYS = ['randomChargeOnKillChance','randomChargeOnBlockChance','warcryChargeChancePerPower'];
const ALL_CHANCE_KEYS = [...CHANCE_KEYS, ...RANDOM_CHANCE_KEYS];
const SOURCE_KEYS = [...DIRECT_SOURCES, ...ALL_CHANCE_KEYS, 'minFrenzyCharges', 'minPowerCharges', 'minEnduranceCharges'];
const STAT_KEYS = ['generated', 'consumed', 'hits', 'kills', 'bossTicks', 'bossCoveredTicks'];
const capKeys = {frenzy: 'maxFrenzyCharges', power: 'maxPowerCharges', endurance: 'maxEnduranceCharges'};
const minimumKeys = {frenzy: 'minFrenzyCharges', power: 'minPowerCharges', endurance: 'minEnduranceCharges'};
const byType = value => Object.fromEntries(CHARGE_TYPES.map(type => [type, value(type)]));
const available = (sources, type) => sources[type] || (type === 'power' && sources.powerChargeOnManaSpent) ||
  (type === 'endurance' && sources.warcry) ||
  sources[minimumKeys[type]] > 0 ||
  RANDOM_CHANCE_KEYS.some(key => sources[key] > 0) || CHANCE_KEYS.some(key => key.startsWith(type) && sources[key] > 0);

function chances(stats) {
  return Object.fromEntries(ALL_CHANCE_KEYS.map(key => [key, Math.max(0, Math.min(1, stats[key] ?? 0))]));
}

/** Keep conditional rolls distinct from the guaranteed grants of gems and warcries. */
export function chargeSources(s, stats, fromGem) {
  const sources = byType(type => fromGem('orb', type) || !!stats.chargeSource);
  sources.warcry = s.warcries.id === 'enduring' && !stats.callToArms;
  sources.powerChargeOnManaSpent = !!stats.powerChargeOnManaSpent;
  Object.assign(sources, chances(stats));
  for (const key of Object.values(minimumKeys)) sources[key] = Math.max(0, Math.floor(stats[key] ?? 0));
  return sources;
}

function sourceSettings(sources) {
  const direct = Object.fromEntries(DIRECT_SOURCES.map(key => [key, !!sources[key]]));
  Object.assign(direct, chances(sources));
  for (const key of Object.values(minimumKeys)) direct[key] = Math.max(0, Math.floor(sources[key] ?? 0));
  return direct;
}

function settings(sources, stats = {}) {
  const minimum = byType(type => Math.max(0, Math.min(20, Math.floor(stats[minimumKeys[type]] ?? 0))));
  const cap = byType(type => Math.max(minimum[type], Math.max(1, Math.min(20, CHARGE_CAP + (stats[capKeys[type]] ?? 0)))));
  const duration = byType(type => {
    const seconds = CHARGE_DURATION * (1 + (stats[`${type}ChargeDurationPct`] ?? 0));
    // Expiration is observed on the first simulation tick at or after the deadline.
    return Math.max(1, Math.ceil(seconds / CHARGE_TICK_SECONDS - 1e-9)) * CHARGE_TICK_SECONDS;
  });
  return {sources: sourceSettings({...sources, ...Object.fromEntries(CHARGE_TYPES.map(type => [minimumKeys[type], minimum[type]]))}), cap, duration, minimum};
}

export function createCharges(options = {}) {
  const strategy = options.strategy ?? 'clear';
  if (!['clear', 'retain'].includes(strategy)) throw new TypeError('Invalid encounter strategy');
  const enabled = options.enabled === true;
  const sources = options.sources ?? byType(() => enabled);
  const {cap, duration} = options;
  return assertState({
    version: SAVE_VERSION, enabled, strategy, manaSpent:0,
    sources: sourceSettings(enabled ? sources : {}),
    duration: byType(type => duration?.[type] ?? duration ?? CHARGE_DURATION),
    cap: byType(type => cap?.[type] ?? cap ?? CHARGE_CAP),
    minimum: byType(() => 0),
    stacks: byType(() => []),
    stats: { generated: 0, consumed: 0, hits: 0, kills: 0, bossTicks: 0, bossCoveredTicks: 0 },
  });
}

/** A build change may remove charges, but cannot refresh a running timer. */
export function syncCharges(state, sources, stats) {
  if (!state.enabled) return state;
  const next = settings(sources, stats);
  if (!SOURCE_KEYS.some(key => next.sources[key])) return Object.assign(state, createCharges());
  if (state.sources.powerChargeOnManaSpent && !next.sources.powerChargeOnManaSpent) state.manaSpent=0;
  Object.assign(state, next);
  for (const type of CHARGE_TYPES) {
    const list = state.stacks[type];
    const timers = available(state.sources, type) ? list.filter(time => time > 0).slice(0, state.cap[type] - state.minimum[type]) : [];
    const nextStacks = [...Array(state.minimum[type]).fill(0), ...timers.map(time => Math.min(time, state.duration[type]))];
    list.splice(0, list.length, ...nextStacks);
  }
  return state;
}

/** Validate derived limits only after the engine has restored the build. */
export function validateChargeSources(state, sources, stats) {
  const expected = state.enabled ? settings(sources, stats) : settings({});
  if (state.enabled && !SOURCE_KEYS.some(key => expected.sources[key]) ||
      SOURCE_KEYS.some(key => state.sources[key] !== expected.sources[key]) ||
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
  return state;
}

function assertState(state) {
  if (!state || state.version !== SAVE_VERSION || typeof state.enabled !== 'boolean' || !['clear', 'retain'].includes(state.strategy)) throw new TypeError('Invalid charges save');
  if (!Number.isSafeInteger(state.manaSpent) || state.manaSpent < 0 || state.manaSpent >= 200 ||
      (!state.sources?.powerChargeOnManaSpent && state.manaSpent !== 0)) throw new TypeError('Invalid Mana spent progress');
  if (!state.stacks || !state.stats || DIRECT_SOURCES.some(key => typeof state.sources?.[key] !== 'boolean')) throw new TypeError('Invalid charges save');
  if (!state.minimum || CHARGE_TYPES.some(type => !Number.isInteger(state.minimum[type]) || state.minimum[type] < 0 || state.minimum[type] > 20)) throw new TypeError('Invalid charge minimum');
  for (const key of ALL_CHANCE_KEYS) {
    const chance = state.sources[key];
    if (!Number.isFinite(chance) || chance < 0 || chance > 1) throw new TypeError('Invalid charge chance');
  }
  let timedTotal = 0;
  for (const type of CHARGE_TYPES) {
    const cap = state.cap?.[type], duration = state.duration?.[type];
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isInteger(cap) || cap < 1 || cap > 20) throw new TypeError('Invalid charge settings');
    const list = state.stacks[type];
    const minimum = state.minimum[type];
    const limit = state.enabled && available(state.sources, type) ? cap : 0;
    if (!Array.isArray(list) || minimum > cap || list.length < minimum || list.length > limit ||
        list.slice(0, minimum).some(time => time !== 0) ||
        list.slice(minimum).some(time => !Number.isFinite(time) || time <= 0 || time > duration)) throw new TypeError(`Invalid ${type} stacks`);
    timedTotal += list.length - minimum;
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

function grantStacks(state, type, amount) {
  const list = state.stacks[type];
  const added = Math.min(amount, state.cap[type] - list.length);
  for (let i = 0; i < added; i++) list.push(state.duration[type]);
  state.stats.generated += added;
}

export function grantSkillCharge(state, type) {
  if (state.enabled && CHARGE_TYPES.includes(type)) grantStacks(state, type, 1);
}

/** Apply an explicit event grant; hit/kill events are counted for coverage analytics. */
export function chargeEvent(state, event, grant = {}) {
  if (!['hit', 'kill', 'boss-hit', 'boss-kill', 'warcry'].includes(event)) throw new TypeError('Unknown charge event');
  if (!state.enabled) return false;
  for (const type of CHARGE_TYPES) {
    const amount = grant[type] ?? 0;
    if (!Number.isInteger(amount) || amount < 0 || amount > 20) throw new TypeError('Grant must be a non-negative integer');
  }
  if (event === 'warcry') {
    if (!state.sources.warcry) return false;
    grantStacks(state, 'endurance', grant.endurance ?? 0);
    return true;
  }
  if (event.includes('hit')) state.stats.hits++;
  if (event.includes('kill')) state.stats.kills++;
  for (const type of CHARGE_TYPES) {
    if (state.sources[type] && grant[type]) grantStacks(state, type, grant[type]);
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
    if (chance >= 1 || (chance > 0 && rng() < chance)) grantStacks(state, type, 1);
  }
  const randomChanceKey = event === 'kill' ? 'randomChargeOnKillChance' :
    isBlockEvent(event) ? 'randomChargeOnBlockChance' : null;
  if (randomChanceKey && state.sources[randomChanceKey] > 0) {
    const chance = Math.max(0, Math.min(1, stats[randomChanceKey] ?? 0));
    if (chance >= 1 || (chance > 0 && rng() < chance)) {
      const index = Math.min(CHARGE_TYPES.length - 1, Math.floor(rng() * CHARGE_TYPES.length));
      const type = CHARGE_TYPES[index];
      if (state.stacks[type].length < state.cap[type]) grantStacks(state, type, 1);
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
  return spent;
}

/** Encounter boundary: clear by default; retain keeps unexpired charges. */
export function endChargeEncounter(state) {
  if (state.strategy === 'clear') for (const type of CHARGE_TYPES) state.stacks[type] = Array(state.minimum[type]).fill(0);
  return state;
}

export function chargeSnapshot(state) {
  assertState(state);
  const { bossTicks, bossCoveredTicks } = state.stats;
  return { enabled: state.enabled, manaSpent:state.manaSpent, stacks: byType(type => state.stacks[type].length), minimum: {...state.minimum}, bossCoverage: bossTicks ? bossCoveredTicks / bossTicks : 0, stats: { ...state.stats } };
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
export function orbStrike(c,crit){
  const green=c.stacks.frenzy.length,blue=c.stacks.power.length;
  const surge=green===c.cap.frenzy,focus=crit&&blue===c.cap.power;
  if(surge)consumeCharges(c,'frenzy',green);
  if(focus)consumeCharges(c,'power',blue);
  return (surge?1.25:1+green*.04)*(focus?1.25:1);
}
export function orbGuard(c,amount){
  if(!amount||!c.enabled)return amount;
  const red = c.stacks.endurance.length;
  const full = red === c.cap.endurance;
  if (full) consumeCharges(c, 'endurance', red);
  if (c.sources.endurance) grantStacks(c, 'endurance', 1);
  return amount * (full ? .7 : 1 - red * .04);
}
