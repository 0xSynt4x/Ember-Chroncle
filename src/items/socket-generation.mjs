import {baseDefinition} from './item-bases.mjs';
import {createSocketLayout} from './socket-layout.mjs';
import {socketRules} from './unique-sockets.mjs';

// PoE socket-count weights (PoE Wiki "Item socket"): rows are socket counts
// 1..6 with minimum item levels 1/1/2/25/35/50. Items capped at 4 sockets
// (helmet/gloves/boots) use the 4S column; 3S and 6S items use the other.
const MIN_ILVL = [1, 1, 2, 25, 35, 50];
const WEIGHTS_6S_3S = [50, 120, 100, 30, 5, 1];
const WEIGHTS_4S = [100, 90, 80, 30];

function weightsFor(cap) {
  return cap === 4 ? WEIGHTS_4S : WEIGHTS_6S_3S;
}

function pickWeighted(rng, entries) {
  let roll = rng() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of entries) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return entries.at(-1)[0];
}

/**
 * Roll how many sockets a dropped item gets: capped by the base type
 * (body/two-handed 6, helmet/gloves/boots 4, one-handed/shield 3,
 * jewellery/quiver 0) and by the item-level thresholds, weighted as PoE.
 */
export function rollSocketCount(cap, itemLevel, rng) {
  if (!cap || cap < 1) return 0;
  const weights = weightsFor(cap);
  const entries = [];
  for (let count = 1; count <= Math.min(cap, weights.length); count++) {
    if (itemLevel >= MIN_ILVL[count - 1]) entries.push([count, weights[count - 1]]);
  }
  return entries.length ? pickWeighted(rng, entries) : 1;
}

/**
 * Conditional red/green/blue probabilities from attribute requirements,
 * using Siveran's community-fitted model (GGG does not publish the exact
 * formula): mono-attribute bases cap on-colour at 90%, dual-attribute
 * bases give the off-colour 10%, tri-attribute bases are proportional.
 */
export function socketColourChances(requirements = {}) {
  const attrs = [requirements.str || 0, requirements.dex || 0, requirements.int || 0];
  const total = attrs.reduce((sum, value) => sum + value, 0);
  if (!total) return [1 / 3, 1 / 3, 1 / 3];
  const present = attrs.filter(value => value > 0).length;
  if (present === 3) return attrs.map(value => value / total);
  if (present === 2) return attrs.map(value => value > 0 ? 0.9 * value / total : 0.1);
  return attrs.map(value => value > 0
    ? 0.9 * (value + 10) / (total + 20)
    : 0.05 + 0.9 * 5 / (total + 20));
}

/**
 * 3.29 rules: sockets are white by default; each socket has a chance to
 * roll coloured instead, growing with item level (and quality). The
 * coloured chance below follows the community reverse-engineered rate of
 * +0.375 percentage points per item level past 14.
 */
export function colouredSocketChance(itemLevel, quality = 0) {
  const chance = 0.00375 * Math.max(itemLevel - 14, 1) *
    (1 + Math.min(Math.max(quality, 0), 30) / 100);
  return Math.min(chance, 1);
}

export function rollSocketColours(count, requirements, itemLevel, quality, rng, forceColoured = false) {
  const chances = socketColourChances(requirements);
  const coloured = forceColoured ? 1 : colouredSocketChance(itemLevel, quality);
  const names = ['红', '绿', '蓝'];
  return Array.from({length: count}, () => {
    if (rng() >= coloured) return '白';
    return pickWeighted(rng, names.map((name, index) => [name, chances[index]]));
  });
}

/**
 * Roll link groups sequentially: each group size is drawn from the same
 * PoE weight table (truncated to the sockets remaining), so a natural
 * 6-link on a 6-socket item is 1/306 before the 6-socket roll itself.
 */
export function rollLinkGroups(count, cap, rng) {
  const weights = weightsFor(cap);
  const groups = [];
  let start = 0;
  while (start < count) {
    const remaining = count - start;
    const entries = [];
    for (let size = 1; size <= Math.min(remaining, weights.length); size++) {
      entries.push([size, weights[size - 1]]);
    }
    const size = pickWeighted(rng, entries);
    groups.push(Array.from({length: size}, (_, index) => start + index));
    start += size;
  }
  return groups;
}

/**
 * Give a freshly generated item its natural sockets. Unique items with
 * fixed socket rules (fixed count/colours/white/locked) keep the layout
 * syncUniqueSockets already produced, except that an unfixed link pattern
 * is re-rolled; other uniques roll like normal items within their limit
 * (abyssal sockets already subtracted by socketRules).
 */
export function rollGeneratedSockets(item, rng) {
  const base = baseDefinition(item);
  const rule = item.uniqueId ? socketRules(item) : null;
  const cap = rule ? rule.limit : base?.socketLimit ?? 0;
  if (!cap) {
    delete item.sockets;
    return item;
  }
  if (rule?.fixed) {
    if (!item.sockets) return item;
    if (rule.locked && !rule.colors && !rule.white) {
      // Skin of the Loyal/Lords: six linked sockets, randomly coloured.
      item.sockets.colors = rollSocketColours(
        item.sockets.colors.length, base?.requirements, item.level, item.quality, rng, true);
    } else if (!rule.locked && !rule.colors) {
      item.sockets.linkGroups = rollLinkGroups(item.sockets.colors.length, cap, rng);
      if (!rule.white) {
        item.sockets.colors = rollSocketColours(
          item.sockets.colors.length, base?.requirements, item.level, item.quality, rng);
      }
    }
    return item;
  }
  const count = rollSocketCount(cap, item.level, rng);
  const colours = rule?.white
    ? Array(count).fill('白')
    : rollSocketColours(count, base?.requirements, item.level, item.quality, rng);
  item.sockets = createSocketLayout(colours, rollLinkGroups(count, cap, rng));
  return item;
}

export function socketSummary(item) {
  const layout = item?.sockets;
  if (!layout?.colors?.length) return '';
  const groups = layout.linkGroups
    .map(indexes => indexes.map(index => layout.colors[index]).join('—'))
    .join(' · ');
  return `${layout.colors.length} 孔 ${groups}`;
}
