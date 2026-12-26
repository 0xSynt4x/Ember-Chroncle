import {baseDefinition} from './item-bases.mjs';
import {POB_UNIQUES} from '../data/pob-unique-data.mjs';
import {createSocketLayout, resizeSocketLayout, validateSocketLayout} from './socket-layout.mjs';

const definitions = new Map(POB_UNIQUES.filter(def => def.socketRules).map(def => [def.id, def.socketRules]));

// Item.lua sums explicit and implicit socket counts. A successful corruption
// replaces the implicit even if another modifier on the item grants sockets.
export function socketRules(item) {
  const baseLimit = baseDefinition(item)?.socketLimit ?? 0;
  const rule = definitions.get(item?.uniqueId);
  if (!rule) return {limit:baseLimit};
  const implicit = !item.corruptionMods?.length;
  const count = (rule.count ?? 0) + (implicit ? rule.implicitCount ?? 0 : 0);
  const abyssal = (rule.abyssal ?? 0) + (implicit ? rule.implicitAbyssal ?? 0 : 0);
  const fixed = count || (rule.implicitCount ? 0 : rule.colors?.length) || 0;
  const limit = rule.none ? 0 : fixed || Math.max(0, baseLimit - abyssal);
  return {limit, fixed:!!fixed || rule.locked, abyssal, locked:rule.locked, white:rule.white, colors:rule.colors};
}

// Abyssal sockets hold references (jewel ids) into the jewel bag, exactly
// like tree jewel sockets: the jewel itself always lives in s.jewelBag.
// Socketing/unsocketing only moves the reference, so selling, salvaging or
// destroying the item can never destroy the jewel, and a hole lost to
// corruption (implicit replaced) simply returns its jewel to the bag.
// item.abyssJewels exists only while the item has abyssal sockets and its
// length always equals the abyssal socket count (implicit included).
// Explicit sockets come first and the implicit socket last, so losing the
// implicit to corruption truncates exactly that hole.
export function abyssSocketCount(item) {
  return socketRules(item).abyssal ?? 0;
}

export function syncAbyssJewels(item) {
  const count = abyssSocketCount(item);
  if (!count) {
    delete item.abyssJewels;
    delete item.subsumedModifiers;
    return;
  }
  const previous = Array.isArray(item.abyssJewels) ? item.abyssJewels : [];
  item.abyssJewels = Array.from({length: count}, (_, i) =>
    typeof previous[i] === 'string' ? previous[i] : null);
  if (Array.isArray(item.subsumedModifiers)) {
    item.subsumedModifiers = Array.from({length: count}, (_, i) =>
      item.subsumedModifiers[i] ?? null);
    if (item.subsumedModifiers.every(mod => !mod)) delete item.subsumedModifiers;
  }
}

export function syncUniqueSockets(item) {
  if (!item.uniqueId) return;
  const rule = socketRules(item);
  syncAbyssJewels(item);
  const previous = item.sockets;
  if (previous !== undefined) {
    const fields=previous&&typeof previous==='object'&&!Array.isArray(previous)?Object.keys(previous).sort():[];
    if(fields.length!==3||fields[0]!=='colors'||fields[1]!=='gemIds'||fields[2]!=='linkGroups')throw Error('插槽或连接无效。');
    const previousLimit=Array.isArray(previous?.colors)?previous.colors.length:-1;
    validateSocketLayout(previous,previousLimit);
  }
  if (!rule.limit) {
    if (previous) resizeSocketLayout(item,0);
    delete item.sockets;
    return;
  }
  if (!rule.fixed && (!previous || previous.colors.length < 1)) {
    delete item.sockets;
    return;
  }
  const count = rule.fixed ? rule.limit : Math.min(previous.colors.length, rule.limit);
  const {str, dex, int} = baseDefinition(item).requirements;
  const highest = Math.max(str, dex, int);
  const color = highest === dex ? '绿' : highest === int ? '蓝' : '红';
  // Fixed colours win over any previous layout (e.g. an Ancient Orb turning
  // a red-socketed robe into Tabula Rasa must yield six white sockets).
  const colors = Array.from({length:count}, (_, i) => rule.white ? '白' :
    rule.colors?.[i] ?? previous?.colors[i] ?? color);
  const hadSockets=Boolean(previous?.colors.length);
  if (previous&&previous.colors.length!==count) resizeSocketLayout(item,count);
  if (!previous) {
    const fullyLinked=rule.locked||!hadSockets;
    const linkGroups=fullyLinked?[Array.from({length:count},(_,index)=>index)]:undefined;
    item.sockets=createSocketLayout(colors,linkGroups);
  } else {
    item.sockets.colors=colors;
    if (rule.locked||!hadSockets) {
      item.sockets.linkGroups=[Array.from({length:count},(_,index)=>index)];
    }
  }
  validateSocketLayout(item.sockets,rule.limit);
}
