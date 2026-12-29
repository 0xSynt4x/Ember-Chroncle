// 简化赛季遭遇（纯数据 + 纯函数，不读存档、不改状态，供引擎接线）。
//
// 口径说明：这是挂机抽象下的简化版，不是原版完整机制——精华囚笼、军团
// 巨石、祭祀祭坛、终局试炼、苦痛之灵都被压成「区域内按几率出现一场
// 强化战斗，胜利后结算一包奖励」。奖励只用仓库已能真结算的通货/碎片
// id（精华材料本身尚未进通货系统，按 currency-data 的约定不放占位
// 条目，精华遭遇改掉现有制作通货）。
//
// 几率口径（2026-12-30 拍板先调低）：遭遇几率减半，之后实机调。
// 随机口径：rng 注入，rng() 必须返回 [0,1)。rollEncounter 先用 1 次
// rng 做「是否出现 + 出现哪种」（按目录顺序累积几率），再逐条掷奖励：
// chance>=1 的条目不消耗 rng，chance<1 的消耗 1 次判定，命中且
// min<max 时再消耗 1 次掷数量。同一种子序列结果完全确定。

const freeze = value => {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
};

// rewards[]: {kind:'currency', id 通货 id, label 中文名, chance 掉落几率,
//             min/max 数量区间, scaleWithLevel 高等级额外 +1（见 levelBonus）}
// modifiers: 供引擎套到本场战斗的倍率/加成，1 = 无变化，0 = 无加成。
export const LEAGUE_ENCOUNTERS = freeze([
  {
    id: 'essence', name: '精华囚笼', label: '精华',
    description: '被精华囚禁的怪物挣脱束缚，生命与伤害提高，击败后掉落精华。',
    chance: .04, minLevel: 1, mapOnly: false,
    modifiers: { enemyHpMultiplier: 1.35, enemyDamageMultiplier: 1.15, quantityBonus: 0, rarityBonus: .20, extraPacks: 0 },
    rewards: [
      { kind: 'currency', id: 'essence', label: '精华', chance: 1, min: 1, max: 2, scaleWithLevel: true },
      { kind: 'currency', id: 'regal', label: '富豪石', chance: .35, min: 1, max: 1, scaleWithLevel: false },
      { kind: 'currency', id: 'chance', label: '机会石', chance: .25, min: 1, max: 2, scaleWithLevel: false },
    ],
  },
  {
    id: 'legion', name: '军团巨石', label: '军团',
    description: '唤醒沉睡的军团，成群敌人涌出，击败后掉落徽章与孵化器。',
    chance: .03, minLevel: 60, mapOnly: true,
    modifiers: { enemyHpMultiplier: 1.10, enemyDamageMultiplier: 1.10, quantityBonus: .25, rarityBonus: .10, extraPacks: 2 },
    rewards: [
      { kind: 'currency', id: 'legion-emblem', label: '军团徽章', chance: 1, min: 3, max: 6, scaleWithLevel: true },
      { kind: 'currency', id: 'incubator', label: '孵化器', chance: .60, min: 2, max: 4, scaleWithLevel: false },
      { kind: 'currency', id: 'horizon', label: '地平石', chance: .20, min: 1, max: 1, scaleWithLevel: false },
      { kind: 'currency', id: 'ancient', label: '远古石', chance: .005, min: 1, max: 1, scaleWithLevel: false },
    ],
  },
  {
    id: 'ritual', name: '祭祀祭坛', label: '祭祀',
    description: '在祭坛范围内击败敌人积攒贡品，完成后兑换通货奖励。',
    chance: .035, minLevel: 60, mapOnly: true,
    modifiers: { enemyHpMultiplier: 1.20, enemyDamageMultiplier: 1.15, quantityBonus: .15, rarityBonus: .15, extraPacks: 1 },
    rewards: [
      { kind: 'currency', id: 'chaos', label: '混沌石', chance: 1, min: 1, max: 2, scaleWithLevel: true },
      { kind: 'currency', id: 'alteration', label: '改造石', chance: .70, min: 2, max: 5, scaleWithLevel: false },
      { kind: 'currency', id: 'annul-shard', label: '剥离石碎片', chance: .15, min: 1, max: 2, scaleWithLevel: false },
      { kind: 'currency', id: 'exalt-shard', label: '崇高石碎片', chance: .03, min: 1, max: 1, scaleWithLevel: false },
    ],
  },
  {
    id: 'ultimatum', name: '终局试炼', label: '终局试炼',
    description: '接受试炼的层层加码，敌人显著强化，撑到最后拿走催化剂奖励。',
    chance: .025, minLevel: 65, mapOnly: true,
    modifiers: { enemyHpMultiplier: 1.25, enemyDamageMultiplier: 1.30, quantityBonus: .20, rarityBonus: .20, extraPacks: 1 },
    rewards: [
      { kind: 'currency', id: 'catalyst', label: '催化剂', chance: 1, min: 1, max: 2, scaleWithLevel: true },
      { kind: 'currency', id: 'chaos', label: '混沌石', chance: .60, min: 1, max: 3, scaleWithLevel: false },
      { kind: 'currency', id: 'divine', label: '神圣石', chance: .002, min: 1, max: 1, scaleWithLevel: false },
    ],
  },
  {
    id: 'torment', name: '苦痛之灵', label: '苦痛',
    description: '苦痛之灵附身怪物，使其更危险也更富有，击败后掉落额外通货。',
    chance: .045, minLevel: 10, mapOnly: false,
    modifiers: { enemyHpMultiplier: 1.20, enemyDamageMultiplier: 1.10, quantityBonus: .15, rarityBonus: .35, extraPacks: 0 },
    rewards: [
      { kind: 'currency', id: 'alteration', label: '改造石', chance: 1, min: 2, max: 4, scaleWithLevel: true },
      { kind: 'currency', id: 'chance', label: '机会石', chance: .40, min: 1, max: 1, scaleWithLevel: false },
      { kind: 'currency', id: 'regal-shard', label: '富豪石碎片', chance: .30, min: 2, max: 3, scaleWithLevel: false },
    ],
  },
]);

export const LEAGUE_ENCOUNTER_CATALOG = LEAGUE_ENCOUNTERS;

export const leagueEncounterById = id =>
  LEAGUE_ENCOUNTERS.find(entry => entry.id === id) ?? null;

function draw(rng) {
  const value = rng();
  if (!Number.isFinite(value) || value < 0 || value >= 1)
    throw RangeError('rng() 必须返回 [0,1) 的有限数。');
  return value;
}

function checkRng(rng) {
  if (typeof rng !== 'function') throw TypeError('rng 必须是函数。');
  return rng;
}

// context 可传状态或普通对象，识别字段：
//   level / areaLevel / zoneLevel / mapLevel / playerLevel（缺省不设等级门槛）
//   activeMap（{level} 或 {tier}，tier 按 67+tier 折算等级）
//   isMap / inMap（明确为 false 时排除 mapOnly 遭遇；缺省不排除）
//   only: 只允许这些 id；exclude / disabled: 排除这些 id
//   chanceMultiplier: 全部几率倍率；chances: {id: 几率} 单项覆盖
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
  const isMap = context.isMap ?? context.inMap ?? (context.activeMap ? true : null);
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
  return { level, isMap, multiplier, only, excluded, overrides };
}

const eligible = (entry, ctx) =>
  (!ctx.only || ctx.only.has(entry.id))
  && !ctx.excluded.has(entry.id)
  && (ctx.level === null || ctx.level >= entry.minLevel)
  && !(entry.mapOnly && ctx.isMap === false);

const effectiveChance = (entry, ctx) =>
  (ctx.overrides[entry.id] ?? entry.chance) * ctx.multiplier;

// 高等级奖励加成：68+ 级 +1，83+ 级再 +1（只作用于 scaleWithLevel 条目）。
const levelBonus = level => (level === null ? 0 : level >= 83 ? 2 : level >= 68 ? 1 : 0);

function rollRewards(entry, level, rng) {
  const rewards = [];
  for (const reward of entry.rewards) {
    if (reward.chance < 1 && draw(rng) >= reward.chance) continue;
    let count = reward.min;
    if (reward.max > reward.min)
      count += Math.floor(draw(rng) * (reward.max - reward.min + 1));
    if (reward.scaleWithLevel) count += levelBonus(level);
    rewards.push({ kind: reward.kind, id: reward.id, label: reward.label, count });
  }
  return rewards;
}

function instantiate(entry, chance, level, rng) {
  return {
    id: entry.id,
    encounterId: entry.id,
    name: entry.name,
    label: entry.label,
    description: entry.description,
    chance,
    level,
    modifiers: { ...entry.modifiers },
    rewards: rollRewards(entry, level, rng),
  };
}

// 掷一次遭遇：返回 null（未出现）或遭遇实例（含已掷好的 rewards）。
export function rollEncounter(context = {}, rng = Math.random) {
  checkRng(rng);
  const ctx = parseContext(context);
  const pool = LEAGUE_ENCOUNTERS.filter(entry => eligible(entry, ctx));
  const total = pool.reduce((sum, entry) => sum + effectiveChance(entry, ctx), 0);
  if (total <= 0) return null;
  // 总几率超过 1 时按比例压缩，保证单次 rng 判定语义不变。
  const scale = total > 1 ? 1 / total : 1;
  const roll = draw(rng);
  let threshold = 0;
  for (const entry of pool) {
    const chance = effectiveChance(entry, ctx) * scale;
    threshold += chance;
    // Epsilon keeps exact decimal boundaries (roll == cumulative chance)
    // in the next band despite binary floating-point summation.
    if (roll < threshold - 1e-12) return instantiate(entry, chance, ctx.level, rng);
  }
  return null;
}

export const rollLeagueEncounter = rollEncounter;

// 结算遭遇：传 id 字符串则现掷奖励（用 rng），传 rollEncounter 的实例
// 则直接汇总其 rewards（不消耗 rng）。纯函数，不改状态；currency 为
// {通货id: 总数}，引擎据此入账。未知 id / 空输入返回 {ok:false}。
export function resolveEncounter(encounter, context = {}, rng = Math.random) {
  const fail = message => ({ ok: false, message, rewards: [], currency: {} });
  if (!encounter) return fail('没有可结算的赛季遭遇。');
  let instance = encounter;
  if (typeof encounter === 'string') {
    const entry = leagueEncounterById(encounter);
    if (!entry) return fail(`未知的赛季遭遇：${encounter}。`);
    checkRng(rng);
    const ctx = parseContext(context);
    instance = instantiate(entry, effectiveChance(entry, ctx), ctx.level, rng);
  } else if (typeof encounter === 'object') {
    const entry = leagueEncounterById(encounter.encounterId ?? encounter.id);
    if (!entry) return fail('未知的赛季遭遇。');
    if (!Array.isArray(encounter.rewards)) return fail('赛季遭遇缺少奖励数据。');
    instance = { ...encounter, id: entry.id, encounterId: entry.id,
      name: entry.name, label: entry.label, modifiers: { ...entry.modifiers } };
  } else {
    return fail('未知的赛季遭遇。');
  }
  const currency = {};
  for (const reward of instance.rewards) {
    if (!reward || typeof reward.id !== 'string'
      || !Number.isSafeInteger(reward.count) || reward.count <= 0)
      return fail('赛季遭遇奖励数据无效。');
    currency[reward.id] = (currency[reward.id] ?? 0) + reward.count;
  }
  const loot = instance.rewards.map(r => `${r.label} ×${r.count}`).join('、');
  return {
    ok: true,
    id: instance.id,
    encounterId: instance.encounterId,
    name: instance.name,
    label: instance.label,
    modifiers: instance.modifiers,
    rewards: instance.rewards.map(r => ({ ...r })),
    currency,
    message: `${instance.name}已结算，获得${loot}。`,
  };
}

export const resolve = resolveEncounter;
