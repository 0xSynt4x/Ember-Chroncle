// 赛季直接掉落（纯数据 + 纯函数，不读存档、不改状态，供引擎接线）。
//
// 口径：这些是「击杀直接掉」的赛季材料/物品，每次结算（引擎按击杀或
// 按场调用）对每个合格条目独立掷一次。几率是本地每杀近似值，不是
// GGG 公布表；通货类条目的基础几率与 src/data/currency-data.mjs 的
// rate 对齐，接线时同一 id 只走一处掉落判定，避免双重掉落。
//
// Replica（仿品）传奇不单独掷：它已在普通传奇池内（见
// REPLICA_DROP_POLICY），本模块只掷普通池之外的赛季直掉，避免仿品
// 被普通池与直掉各掷一次。裂隙传奇分普通/强化两档直掉，强化档
// 几率只有普通档的 1/4 且等级门槛更高。古灵邀请图不是几率掉落：
// 3.19 原版为 T14+ 影响地图首领计数里程碑（第 14/28 张），见
// eldritchInvitationDrop，与 src/game/eldritch-atlas.mjs 同口径。
//
// 几率口径（2026-12-30 拍板先调低）：直掉基础几率减半，之后实机调。
// 随机口径：rng 注入，rng() 必须返回 [0,1)。rollLeagueDrops 按目录
// 顺序逐条掷：不合格（等级/地图门槛、only/exclude、确定性条目）
// 不消耗 rng；合格条目消耗 1 次判定，命中且数量区间 min<max 时再
// 消耗 1 次掷数量，枯疫油命中后再消耗 1 次按权重掷油种。同一种子
// 序列结果完全确定。


// 仿品传奇掉落口径：只在普通传奇池，不设单独直掉条目。
import {freezeDeep as freeze, drawUnit as draw} from '../core/util.mjs';
export const REPLICA_DROP_POLICY = freeze({
  pool: 'normal-unique',
  separateRoll: false,
  note: '仿品（Replica）传奇已在普通传奇池内按档位掉落，本模块不单独掷仿品，避免双重掉落。',
});

// 枯疫油 13 种（与涂油面板 OILS 一致，含靛蓝油）：低等级只掉低阶油，
// 入账走 league 单库存（grantLeagueMaterial），不再是通货。
export const BLIGHT_OILS = freeze([
  { id: 'clear-oil', label: '清澈油', minLevel: 20, weight: 1000 },
  { id: 'sepia-oil', label: '深褐油', minLevel: 30, weight: 800 },
  { id: 'amber-oil', label: '琥珀油', minLevel: 40, weight: 600 },
  { id: 'verdant-oil', label: '翠绿油', minLevel: 50, weight: 400 },
  { id: 'teal-oil', label: '青蓝油', minLevel: 60, weight: 250 },
  { id: 'azure-oil', label: '蔚蓝油', minLevel: 68, weight: 150 },
  { id: 'indigo-oil', label: '靛蓝油', minLevel: 68, weight: 110 },
  { id: 'violet-oil', label: '紫罗兰油', minLevel: 68, weight: 80 },
  { id: 'crimson-oil', label: '绯红油', minLevel: 75, weight: 40 },
  { id: 'black-oil', label: '漆黑油', minLevel: 80, weight: 20 },
  { id: 'opal-oil', label: '蛋白石之油', minLevel: 80, weight: 10 },
  { id: 'silver-oil', label: '白银油', minLevel: 83, weight: 5 },
  { id: 'golden-oil', label: '黄金油', minLevel: 83, weight: 2 },
]);

// 条目字段：
//   kind: 'currency'（currencyId 为通货 id）| 'abyss-jewel' 深渊珠宝
//         | 'veiled-item' 隐匿装备 | 'temple-item' 神庙装备（保证
//           Guatelitzi 生命前缀）| 'breach-unique' 裂隙传奇（tier
//           区分 normal/upgraded，引擎从对应池抽具体传奇）
//         | 'invitation' 古灵邀请图（deterministic，不掷几率）
//   baseChance: 地图内基础每杀几率；剧情区按 CAMPAIGN_FACTOR 折算，
//               mapOnly 条目剧情区不掉。等级/T14+ 地图另有倍率，
//               见 leagueDropChance。
//   min/max: 命中后数量区间。
export const CAMPAIGN_FACTOR = .5;

export const LEAGUE_DROPS = freeze([
  { id: 'harbinger', label: '先驱石', kind: 'currency', currencyId: 'harbinger',
    baseChance: 0.00015, minLevel: 68, mapOnly: false, min: 1, max: 1 },
  { id: 'abyss-jewel', label: '深渊珠宝', kind: 'abyss-jewel',
    baseChance: 0.0002, minLevel: 40, mapOnly: false, min: 1, max: 1 },
  { id: 'veiled-item', label: '隐匿装备', kind: 'veiled-item',
    baseChance: 0.00015, minLevel: 65, mapOnly: true, min: 1, max: 1 },
  // 神庙招牌装备：原版三级房宝箱/Omnitect 掉魔法装备带建筑师
  // 词缀；本作只接 Guatelitzi 生命前缀（2026-12-31 用户拍板补），
  // 物等 50 现行版，地图内直掉抽象。
  { id: 'temple-item', label: '神庙装备', kind: 'temple-item',
    baseChance: 0.0001, minLevel: 50, mapOnly: true, min: 1, max: 1 },
  { id: 'delirium-orb', label: '谵妄宝珠', kind: 'currency', currencyId: 'delirium-orb',
    baseChance: 0.0001, minLevel: 68, mapOnly: true, min: 1, max: 1 },
  // 枯疫油总几率 = 各油种 rate 之和，命中后再按权重掷具体油种。
  { id: 'oil', label: '枯疫油', kind: 'currency', currencyId: null,
    baseChance: 0.0016785, minLevel: 20, mapOnly: false, min: 1, max: 2 },
  { id: 'harvest-seed', label: '丰收种子', kind: 'currency', currencyId: 'harvest-seed',
    baseChance: 0.0004, minLevel: 50, mapOnly: false, min: 1, max: 3 },
  { id: 'expedition-logbook', label: '探险日志', kind: 'currency', currencyId: 'expedition-logbook',
    baseChance: 5e-05, minLevel: 68, mapOnly: true, min: 1, max: 1 },
  { id: 'beast', label: '野兽兽材', kind: 'currency', currencyId: 'beast',
    baseChance: 0.0003, minLevel: 30, mapOnly: false, min: 1, max: 2 },
  { id: 'metamorph-organ', label: '化身器官', kind: 'currency', currencyId: 'metamorph-organ',
    baseChance: 0.0002, minLevel: 68, mapOnly: true, min: 1, max: 1 },
  { id: 'catalyst', label: '催化剂', kind: 'currency', currencyId: 'catalyst',
    baseChance: 0.0001, minLevel: 68, mapOnly: true, min: 1, max: 2 },
  // 永恒地图本身在地图里直掉，开启专门地图后才出永恒珠宝（引擎结算）。
  { id: 'timeless-map', label: '永恒地图', kind: 'currency', currencyId: 'timeless-map',
    baseChance: 2.5e-05, minLevel: 68, mapOnly: true, min: 1, max: 1 },
  { id: 'breach-unique-normal', label: '裂隙传奇（普通）', kind: 'breach-unique', tier: 'normal',
    baseChance: 0.0001, minLevel: 68, mapOnly: true, min: 1, max: 1 },
  // 强化裂隙传奇几率只有普通档 1/4，等级门槛更高。
  { id: 'breach-unique-upgraded', label: '裂隙传奇（强化）', kind: 'breach-unique', tier: 'upgraded',
    baseChance: 2.5e-05, minLevel: 75, mapOnly: true, min: 1, max: 1 },
  // 古灵邀请图为计数里程碑确定性掉落，不参与几率掷骰（见下）。
  { id: 'eldritch-invitation', label: '古灵邀请图', kind: 'invitation', deterministic: true,
    baseChance: 0, minLevel: 81, mapOnly: true, min: 1, max: 1 },
]);

export const LEAGUE_DROP_CATALOG = LEAGUE_DROPS;

export const leagueDropById = id =>
  LEAGUE_DROPS.find(entry => entry.id === id) ?? null;

// 古灵邀请图里程碑（与 eldritch-atlas 的 ELDRITCH_INVITATIONS 同 id/
// 同名）：T14+ 影响地图首领计数每 28 张一轮，第 14 张掉副首领请柬，
// 第 28 张掉巅峰首领请柬。
export const ELDRITCH_INVITATION_DROPS = freeze([
  { id: 'polaric', label: '极地请柬', influence: 'exarch', bossId: 'black-star', dropsAt: 14 },
  { id: 'incandescent', label: '炽热请柬', influence: 'exarch', bossId: 'searing-exarch', dropsAt: 28 },
  { id: 'writhing', label: '蠕动请柬', influence: 'eater', bossId: 'infinite-hunger', dropsAt: 14 },
  { id: 'screaming', label: '尖啸请柬', influence: 'eater', bossId: 'eater-of-worlds', dropsAt: 28 },
]);


function checkRng(rng) {
  if (typeof rng !== 'function') throw TypeError('rng 必须是函数。');
  return rng;
}

// context 可传状态或普通对象，识别字段：
//   level / areaLevel / zoneLevel / mapLevel / playerLevel（缺省不设等级门槛）
//   activeMap（{level} 或 {tier}，tier 按 67+tier 折算等级，并视为地图内）
//   isMap / inMap（缺省为剧情区；mapOnly 条目只在地图内掉）
//   mapTier（缺省时地图内按等级折算：68 级=T1 … 83 级=T16）
//   only: 只允许这些 id；exclude / disabled: 排除这些 id
//   chanceMultiplier: 全部几率倍率
//   chances: {id: 几率} 单项覆盖（覆盖后不再叠等级/地图倍率，仍乘
//            chanceMultiplier，上限 1）
function parseContext(context) {
  if (context === null || context === undefined) context = {};
  if (typeof context !== 'object' || Array.isArray(context))
    throw TypeError('context 必须是对象。');
  let level = context.level ?? context.areaLevel ?? context.zoneLevel
    ?? context.mapLevel ?? context.playerLevel
    ?? context.activeMap?.level
    ?? (Number.isFinite(context.activeMap?.tier) ? 67 + context.activeMap.tier : null);
  if (level !== null) {
    if (!Number.isFinite(level) || level < 0) throw RangeError('context.level 必须是非负有限数。');
    level = Math.floor(level);
  }
  const isMap = context.isMap ?? context.inMap ?? (context.activeMap ? true : false);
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
  return { level, isMap: Boolean(isMap), mapTier, multiplier, only, excluded, overrides };
}

const eligible = (entry, ctx) =>
  !entry.deterministic
  && (!ctx.only || ctx.only.has(entry.id))
  && !ctx.excluded.has(entry.id)
  && (ctx.level === null || ctx.level >= entry.minLevel)
  && !(entry.mapOnly && !ctx.isMap);

// 等级倍率：68+ 级 ×1.1，75+ 级 ×1.25，83+ 级 ×1.5；未知等级 ×1。
export const leagueDropLevelFactor = level =>
  level === null || level === undefined ? 1
    : level >= 83 ? 1.5 : level >= 75 ? 1.25 : level >= 68 ? 1.1 : 1;

function effectiveChance(entry, ctx) {
  if (!eligible(entry, ctx)) return 0;
  const override = ctx.overrides[entry.id];
  if (override !== undefined) return Math.min(1, override * ctx.multiplier);
  let chance = entry.baseChance * leagueDropLevelFactor(ctx.level);
  if (!ctx.isMap) chance *= CAMPAIGN_FACTOR;
  else if (ctx.mapTier !== null && ctx.mapTier >= 14) chance *= 1.25;
  return Math.min(1, chance * ctx.multiplier);
}

// 单条目在给定 context 下的实际掉落几率（不合格/确定性条目为 0）。
export function leagueDropChance(idOrEntry, context = {}) {
  const entry = typeof idOrEntry === 'string' ? leagueDropById(idOrEntry) : idOrEntry;
  if (!entry || !LEAGUE_DROPS.includes(entry))
    throw RangeError(`未知的赛季直掉条目：${idOrEntry}。`);
  return effectiveChance(entry, parseContext(context));
}

// 全部条目的几率表（供界面/汇报展示，不消耗 rng）。
export function leagueDropRates(context = {}) {
  const ctx = parseContext(context);
  return LEAGUE_DROPS.map(entry => ({
    id: entry.id, label: entry.label, kind: entry.kind,
    tier: entry.tier ?? null,
    deterministic: Boolean(entry.deterministic),
    eligible: eligible(entry, ctx),
    chance: effectiveChance(entry, ctx),
  }));
}

function rollOilVariant(level, rng) {
  const pool = BLIGHT_OILS.filter(oil => level === null || level >= oil.minLevel);
  const total = pool.reduce((sum, oil) => sum + oil.weight, 0);
  let roll = draw(rng) * total;
  for (const oil of pool) {
    roll -= oil.weight;
    if (roll < 0) return oil;
  }
  return pool[pool.length - 1];
}

// 掷一次全部赛季直掉：返回命中条目数组（可能为空，也可能多条同时
// 命中，各条目独立判定）。每条含 id/label/kind/count/chance，通货类
// 另含 currencyId（枯疫油为具体油种 id 并带 variantLabel），裂隙
// 传奇另含 tier。
export function rollLeagueDrops(context = {}, rng = Math.random) {
  checkRng(rng);
  const ctx = parseContext(context);
  const drops = [];
  for (const entry of LEAGUE_DROPS) {
    const chance = effectiveChance(entry, ctx);
    if (chance <= 0) continue;
    if (draw(rng) >= chance) continue;
    let count = entry.min;
    if (entry.max > entry.min)
      count += Math.floor(draw(rng) * (entry.max - entry.min + 1));
    const drop = { id: entry.id, label: entry.label, kind: entry.kind, count, chance };
    if (entry.kind === 'currency') {
      if (entry.id === 'oil') {
        const oil = rollOilVariant(ctx.level, rng);
        drop.currencyId = oil.id;
        drop.variantLabel = oil.label;
      } else {
        drop.currencyId = entry.currencyId;
      }
    }
    if (entry.tier) drop.tier = entry.tier;
    drops.push(drop);
  }
  return drops;
}

export const rollDirectDrops = rollLeagueDrops;

// 汇总一次直掉结果：currency 为 {通货id: 总数} 供引擎入账，items 为
// 非通货条目（深渊珠宝/隐匿装备/神庙装备/裂隙传奇，引擎再生成具体物品）。
// 纯函数不改输入；数据无效返回 {ok:false}。
export function summarizeLeagueDrops(drops) {
  const fail = message => ({ ok: false, message, currency: {}, items: [], total: 0 });
  if (!Array.isArray(drops)) return fail('赛季直掉数据无效。');
  const currency = {};
  const items = [];
  let total = 0;
  for (const drop of drops) {
    if (!drop || typeof drop.id !== 'string' || !leagueDropById(drop.id)
      || !Number.isSafeInteger(drop.count) || drop.count <= 0)
      return fail('赛季直掉数据无效。');
    total += drop.count;
    if (drop.kind === 'currency') {
      if (typeof drop.currencyId !== 'string' || !drop.currencyId)
        return fail('赛季直掉数据无效。');
      currency[drop.currencyId] = (currency[drop.currencyId] ?? 0) + drop.count;
    } else {
      items.push({ ...drop });
    }
  }
  const parts = drops.map(d =>
    `${d.variantLabel ?? d.label} ×${d.count}`).join('、');
  return {
    ok: true, currency, items, total,
    message: drops.length ? `赛季直掉：${parts}。` : '本次没有赛季直掉。',
  };
}

export const resolveLeagueDrops = summarizeLeagueDrops;

// 古灵邀请图里程碑判定（确定性，不消耗 rng）：
//   context.influence: 'exarch'|'red'|'焚界者' 或 'eater'|'blue'|'灭界者'
//   context.progress / mapBossKills / bossKills / count:
//     该影响下已击杀的 T14+ 地图首领数（本轮或累计均可，按 28 取模）
//   context.mapTier / activeMap.tier: 给出且 <14 时不计数、不掉图；
//     isMap 明确为 false 时同样不掉。
// 命中里程碑返回请柬条目 {kind:'invitation', id, label, influence,
// bossId, dropsAt, count:1}，否则 null。未知 influence 抛 RangeError。
export function eldritchInvitationDrop(context = {}) {
  if (context === null || context === undefined) context = {};
  if (typeof context !== 'object' || Array.isArray(context))
    throw TypeError('context 必须是对象。');
  const aliases = {
    exarch: 'exarch', red: 'exarch', '焚界者': 'exarch',
    eater: 'eater', blue: 'eater', '灭界者': 'eater',
  };
  const influence = aliases[context.influence];
  if (!influence) throw RangeError(`未知的古灵影响：${context.influence}。`);
  const progress = context.progress ?? context.mapBossKills
    ?? context.bossKills ?? context.count ?? 0;
  if (!Number.isFinite(progress) || progress < 0)
    throw RangeError('context.progress 必须是非负有限数。');
  const mapTier = context.mapTier ?? context.activeMap?.tier ?? null;
  if (mapTier !== null && (!Number.isFinite(mapTier) || mapTier < 14)) return null;
  if ((context.isMap ?? context.inMap) === false) return null;
  const kills = Math.floor(progress);
  if (kills <= 0) return null;
  const inCycle = kills % 28;
  const dropsAt = inCycle === 14 ? 14 : inCycle === 0 ? 28 : null;
  if (dropsAt === null) return null;
  const invitation = ELDRITCH_INVITATION_DROPS
    .find(entry => entry.influence === influence && entry.dropsAt === dropsAt);
  return { kind: 'invitation', ...invitation, count: 1 };
}
