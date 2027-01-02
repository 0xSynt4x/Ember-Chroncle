// Shared leaf helpers (循环优化第 1 批抽公用): formatting, escaping and
// tiny numeric/object helpers that were copy-pasted across engine, UI
// views and game modules. No game state, no data imports, so every
// layer can depend on this file without import cycles.

// HTML escaping for text and double-quoted attributes. Null/undefined
// render as empty (several views previously crashed or printed
// "undefined" for missing values).
export const escHtml = value => String(value ?? '')
  .replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;',
    '"': '&quot;', "'": '&#39;'}[c]));

export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

// Round to 3 decimals (combat/display values); distinct from the 1e8
// rounding in pob-uniques, which stays local there.
export const round3 = n => Math.round(n * 1000) / 1000;

// Fraction -> percent text with at most one decimal: 0.123 -> "12.3%".
export const percentText = n => `${+(n * 100).toFixed(1)}%`;

// Percent number -> fraction: "12" / 12 -> 0.12 (affix line parsers).
export const pctValue = v => Number(v) / 100;

export const capitalize = type => type[0].toUpperCase() + type.slice(1);

export const isRecord = value =>
  !!value && typeof value === 'object' && !Array.isArray(value);

// Deep-freeze a plain data tree and return it (catalogue constants,
// cached profiles). Freezing before recursing plus the isFrozen guard
// makes shared/cyclic references terminate; an already-frozen subtree
// is assumed deep-frozen and left as is.
export function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
export const freezeDeep = deepFreeze;

// Index a list of records by their id (definition/catalogue lookups).
export const indexById = list => new Map(list.map(item => [item.id, item]));

// Weighted selection in pool order. Draw before reading weights, consume
// exactly one rng() call, and keep the last entry on float residue.
export function weightedPick(rng, list, weightOf = item => item.weight) {
  let roll = rng() * list.reduce((sum, item) => sum + weightOf(item), 0);
  return list.find(item => (roll -= weightOf(item)) < 0) || list.at(-1);
}

// Draw one unit random, rejecting out-of-contract rng results so a
// broken injected rng cannot silently skew drop/encounter rolls.
export function drawUnit(rng) {
  const value = rng();
  if (!Number.isFinite(value) || value < 0 || value >= 1)
    throw RangeError('rng() 必须返回 [0,1) 的有限数。');
  return value;
}

// Standard rejected-action result shape.
export const failResult = message => ({ok: false, message});

// zh-CN number text, at most 2 decimals. One shared formatter instead
// of constructing Intl.NumberFormat on every call (talent/aura views).
const numberFormat2 = new Intl.NumberFormat('zh-CN',
  {maximumFractionDigits: 2});
export const formatNumber2 = value => numberFormat2.format(value);

// Large-count display (循环优化第4批): 万/亿 above 1e4, one decimal
// trimmed. Display only — exact values stay in hover/aria/cost text.
export function formatCompactZh(value) {
  const n = Number(value) || 0, abs = Math.abs(n);
  if (abs < 10000) return formatNumber2(n);
  const [scaled, unit] = abs >= 1e8 ? [n / 1e8, '亿'] : [n / 1e4, '万'];
  return `${+scaled.toFixed(1)}${unit}`;
}

export const RARITY_NAMES = Object.freeze(
  {normal: '普通', magic: '魔法', rare: '稀有', unique: '传奇'});

export const DAMAGE_TYPE_NAMES = Object.freeze(
  {physical: '物理', fire: '火焰', cold: '冰霜',
   lightning: '闪电', chaos: '混沌'});

// Affix label from a prefix/suffix definition table (flasks/tinctures
// each keep their own tables; only the lookup was duplicated).
export function affixLabelFrom(defs, affix) {
  const def = defs.find(d => d.id === affix.id);
  return def ? def.label(affix.value) : affix.stat;
}

// Damage modifiers, original rules: increased/additive stats sum into
// one pool; more/less (moreDamagePct) multiply per source. The stored
// moreDamagePct value is product(1+v_i)-1, so consumers keep using
// (1+moreDamagePct). Per-stack lines pass their already-linear total
// as one source.
const MULTIPLICATIVE_MORE_KEYS = new Set(['moreDamagePct',
  'physicalMorePct', 'fireMorePct', 'coldMorePct', 'lightningMorePct',
  'chaosMorePct', 'elementalMorePct', 'chaosAttackMorePct',
  'physicalDotMorePct', 'attackSpeedMorePct', 'movementSpeedMorePct']);
export function mergeStatValue(target, key, value) {
  if (typeof value !== 'number') { target[key] = value; return; }
  target[key] = MULTIPLICATIVE_MORE_KEYS.has(key)
    ? Math.round(((1 + (target[key] || 0)) * (1 + value) - 1) * 1e12) / 1e12
    : (target[key] || 0) + value;
}
export function mergeStatValues(target, stats, scale = 1) {
  for (const [key, value] of Object.entries(stats || {}))
    if (typeof value === 'number')
      mergeStatValue(target, key, value * scale);
}
