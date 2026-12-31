// 赛季直掉（league-drops）与赛季遭遇（league-encounters）共用的
// 上下文框架：两边识别的 context 字段、校验与条目资格判定完全一致，
// 只在 isMap 缺省语义上不同（见 parseLeagueContext），故收口到此处
// 单一实现，避免两份复制漂移。纯函数，不读存档、不改状态。
import {drawUnit as draw} from '../core/util.mjs';

export function checkRng(rng) {
  if (typeof rng !== 'function') throw TypeError('rng 必须是函数。');
  return rng;
}

// context 缺省/为 null 时按空对象；非对象（含数组）直接抛错，
// 不静默当空上下文 skew 几率。
export function leagueContextObject(context) {
  if (context === null || context === undefined) return {};
  if (typeof context !== 'object' || Array.isArray(context))
    throw TypeError('context 必须是对象。');
  return context;
}

// context 可传状态或普通对象，识别字段：
//   level / areaLevel / zoneLevel / mapLevel / playerLevel（缺省不设等级门槛）
//   activeMap（{level} 或 {tier}，tier 按 67+tier 折算等级，并视为地图内）
//   isMap / inMap：三态——true 地图内、false 明确不在地图、null 未知
//     （缺省且无 activeMap）。直掉把 null 按剧情区处理（mapOnly 不掉、
//     几率折算），遭遇把 null 按不排除处理（mapOnly 照常入池）；
//     两边缺省语义不同是既有口径，调用方各自转换，解析只此一份。
//   mapTier（缺省时地图内按等级折算：68 级=T1 … 83 级=T16）
//   only: 只允许这些 id；exclude / disabled: 排除这些 id
//   chanceMultiplier: 全部几率倍率
//   chances: {id: 几率} 单项覆盖（[0,1]，语义由调用方决定）
export function parseLeagueContext(context) {
  context = leagueContextObject(context);
  let level = context.level ?? context.areaLevel ?? context.zoneLevel
    ?? context.mapLevel ?? context.playerLevel
    ?? context.activeMap?.level
    ?? (Number.isFinite(context.activeMap?.tier) ? 67 + context.activeMap.tier : null);
  if (level !== null) {
    if (!Number.isFinite(level) || level < 0) throw RangeError('context.level 必须是非负有限数。');
    level = Math.floor(level);
  }
  const rawIsMap = context.isMap ?? context.inMap
    ?? (context.activeMap ? true : null);
  const isMap = rawIsMap === null ? null : Boolean(rawIsMap);
  let mapTier = context.mapTier ?? context.activeMap?.tier ?? null;
  if (mapTier !== null) {
    if (!Number.isFinite(mapTier) || mapTier < 0) throw RangeError('context.mapTier 必须是非负有限数。');
    mapTier = Math.floor(mapTier);
  } else if (isMap && level !== null && level >= 68) {
    mapTier = Math.min(16, level - 67);
  }
  const multiplier = context.chanceMultiplier ?? 1;
  if (!Number.isFinite(multiplier) || multiplier < 0)
    throw RangeError('context.chanceMultiplier 必须是非负有限数。');
  const only = context.only ? new Set(context.only) : null;
  const excluded = new Set([...(context.exclude ?? []), ...(context.disabled ?? [])]);
  const overrides = context.chances ?? {};
  for (const [id, chance] of Object.entries(overrides)) {
    if (!Number.isFinite(chance) || chance < 0 || chance > 1)
      throw RangeError(`context.chances.${id} 必须是 [0,1] 的有限数。`);
  }
  return { level, isMap, mapTier, multiplier, only, excluded, overrides };
}

// 条目资格：确定性条目不参与几率掷骰；only/exclude、等级门槛、
// mapOnly 且明确不在地图（isMap === false）时不合格。isMap 为 null
// （未知）不排除——直掉调用方先把 null 转 false 再判定。
export const leagueEntryEligible = (entry, ctx) =>
  !entry.deterministic
  && (!ctx.only || ctx.only.has(entry.id))
  && !ctx.excluded.has(entry.id)
  && (ctx.level === null || ctx.level >= entry.minLevel)
  && !(entry.mapOnly && ctx.isMap === false);

// 命中后数量：min<max 时消耗 1 次 rng 在 [min,max] 均匀取整，
// 否则不消耗 rng（同一种子序列结果确定，口径与两边原实现一致）。
export function rollLeagueCount(entry, rng) {
  let count = entry.min;
  if (entry.max > entry.min)
    count += Math.floor(draw(rng) * (entry.max - entry.min + 1));
  return count;
}

export const leagueCatalogById = (catalog, id) =>
  catalog.find(entry => entry.id === id) ?? null;
