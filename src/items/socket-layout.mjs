const SOCKET_COLORS = ['白', '红', '绿', '蓝'];
const SOCKET_COLOR_SET = new Set(SOCKET_COLORS);

// Any physically socketed gem (active, support or persistent) makes the
// host unsellable until the gem is removed (2026-12-30). Granted socketed
// lines and abyss jewels are not gemIds and do not count here.
export const hasSocketedGems = item =>
  Array.isArray(item?.sockets?.gemIds) && item.sockets.gemIds.some(Boolean);

function fail(message) {
  throw new Error(`插槽布局无效：${message}`);
}

function isPositiveId(value) {
  return typeof value === 'string' && value.length > 0;
}

function validateLimit(limit) {
  if (!Number.isInteger(limit) || limit < 0) fail('插槽上限必须是非负整数。');
}

function validateIndexes(indexes, count, seen) {
  if (!Array.isArray(indexes) || indexes.length === 0) fail('连组必须是非空数组。');
  let previous = -1;
  for (const index of indexes) {
    if (!Number.isInteger(index) || index < 0 || index >= count) {
      fail('连组引用了无效孔位。');
    }
    if (index <= previous) fail('连组内孔位必须严格递增。');
    if (index !== previous + 1 && previous >= 0) fail('连组内孔位必须连续。');
    if (seen.has(index)) fail('孔位不能重复出现在多个连组中。');
    seen.add(index);
    previous = index;
  }
}

/**
 * Create the first-phase socket contract. `gemIds` uses null for an empty
 * socket, while `linkGroups` always covers every socket index exactly once.
 */
export function createSocketLayout(colors, linkGroups) {
  if (!Array.isArray(colors)) fail('孔色必须是数组。');
  const copiedColors = [...colors];
  const groups = linkGroups == null
    ? copiedColors.map((_, index) => [index])
    : Array.isArray(linkGroups)
      ? linkGroups.map(indexes => Array.isArray(indexes) ? [...indexes] : indexes)
      : linkGroups;
  const layout = {
    colors: copiedColors,
    gemIds: Array(copiedColors.length).fill(null),
    linkGroups: groups,
  };
  validateSocketLayout(layout, copiedColors.length);
  return layout;
}

/**
 * Validate the complete layout and return true for a valid value.
 */
export function validateSocketLayout(layout, limit) {
  validateLimit(limit);
  if (!layout || typeof layout !== 'object' || Array.isArray(layout)) {
    fail('布局必须是对象。');
  }
  const {colors, gemIds, linkGroups} = layout;
  if (!Array.isArray(colors) || !Array.isArray(gemIds) || !Array.isArray(linkGroups)) {
    fail('colors、gemIds、linkGroups 都必须是数组。');
  }
  if (colors.length !== gemIds.length || colors.length !== linkGroups.flat().length) {
    fail('三个数组必须描述同样数量的孔位。');
  }
  if (colors.length > limit) fail('孔位数量超过装备上限。');

  for (const color of colors) {
    if (!SOCKET_COLOR_SET.has(color)) fail('孔色不合法。');
  }
  for (const gemId of gemIds) {
    if (gemId !== null && !isPositiveId(gemId)) fail('宝石实例引用必须是非空字符串或 null。');
  }

  const seen = new Set();
  let previousStart = -1;
  for (const indexes of linkGroups) {
    validateIndexes(indexes, colors.length, seen);
    if (indexes[0] <= previousStart) fail('连组必须按起始孔递增。');
    previousStart = indexes[0];
  }
  if (seen.size !== colors.length) fail('连组必须完整覆盖每个孔位。');
  return true;
}

/**
 * Build a stable group key from an item id and its ordered socket indexes.
 */
export function socketGroupId(itemId, indexes) {
  if (!isPositiveId(itemId)) throw new TypeError('装备 ID 必须是非空字符串。');
  if (!Array.isArray(indexes) || indexes.length === 0 ||
      indexes.some(index => !Number.isInteger(index) || index < 0)) {
    throw new TypeError('连组孔位必须是非空整数数组。');
  }
  return `${itemId}:${indexes[0]}`;
}

function itemLayout(item) {
  if (!item || typeof item !== 'object' || !isPositiveId(item.id)) {
    throw new TypeError('装备必须包含非空字符串 ID。');
  }
  const layout = item.sockets;
  if (!layout || typeof layout !== 'object') throw new TypeError('装备缺少插槽布局。');
  validateSocketLayout(layout, layout.colors?.length ?? -1);
  return layout;
}

/**
 * Return the independent linked groups of an item with their instance refs.
 */
export function socketGroups(item) {
  const layout = itemLayout(item);
  return layout.linkGroups.map(indexes => ({
    id: socketGroupId(item.id, indexes),
    indexes: [...indexes],
    start: indexes[0],
    gemIds: indexes.map(index => layout.gemIds[index]),
  }));
}

/**
 * Resize the tail of an item's layout. New sockets are white and empty.
 * All removed instance references are returned in their original socket order.
 */
export function resizeSocketLayout(item, count) {
  const layout = itemLayout(item);
  if (!Number.isInteger(count) || count < 0) throw new TypeError('孔位数量必须是非负整数。');

  const previousCount = layout.colors.length;
  const removedGemIds = count < previousCount
    ? layout.gemIds.slice(count).filter(gemId => gemId !== null)
    : [];

  if (count > previousCount) {
    layout.colors.push(...Array(count - previousCount).fill('红')); // placeholder; callers set real colours, white only from Vaal/fixed uniques
    layout.gemIds.push(...Array(count - previousCount).fill(null));
    for (let index = previousCount; index < count; index++) layout.linkGroups.push([index]);
  } else if (count < previousCount) {
    layout.colors.length = count;
    layout.gemIds.length = count;
    layout.linkGroups = layout.linkGroups
      .map(indexes => indexes.filter(index => index < count))
      .filter(indexes => indexes.length > 0);
  }

  validateSocketLayout(layout, count);
  return removedGemIds;
}

/**
 * Return the maximum naturally generated socket count for an item level.
 */
export function naturalSocketLimit(level) {
  if (!Number.isFinite(level)) throw new TypeError('物品等级必须是有限数字。');
  const itemLevel = Math.floor(level);
  if (itemLevel < 1) return 0;
  if (itemLevel >= 50) return 6;
  if (itemLevel >= 35) return 5;
  if (itemLevel >= 25) return 4;
  if (itemLevel >= 2) return 3;
  return 2;
}

/**
 * Return the 10% quality bonus for a matching non-white socket color.
 */
export function socketColorQuality(colors, index, gemColors) {
  if (!Array.isArray(colors) || !Number.isInteger(index) || index < 0 || index >= colors.length) return 0;
  const socketColor = colors[index];
  if (socketColor === '白') return 0;
  const colorsToMatch = Array.isArray(gemColors) ? gemColors : [gemColors];
  return colorsToMatch.includes(socketColor) ? 10 : 0;
}

export {SOCKET_COLORS};
