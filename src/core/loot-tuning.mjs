// 掉落/怪群参数表（plan/怪群抽象与掉落同步计划.md 第 9 节）。
// 所有可调数值集中在此，调参只改这里。用户拍板口径见 plan 第 10 节。
export const LOOT_TUNING = {
  // 怪群构成：[最小, 最大] 成员数（稀有为随从数，主怪另算；首领单体）
  packSize: {
    campaign: {normal: [6, 10], magic: [6, 10], rare: [6, 10]},
    map: {normal: [8, 12], magic: [6, 10], rare: [6, 10]},
    expedition: {normal: [6, 10], magic: [6, 10], rare: [6, 10]},
    rift: {normal: [8, 12], magic: [6, 10], rare: [6, 10]},
  },
  memberHpFactor: 1,           // 成员血量 = 单怪基础血量 × 此系数（2026-12-30 恢复原版 1，不乘 0.2）
  // 首领节奏（用户定版 2026-12-27）：剧情每 20 场、地图每 40 场一个首领；
  // 远征每站 10 场、裂隙每 10 场保持不变（与剧情共用 zoneKills 计数，
  // 靠 riftTier 区分）。
  bossEvery: {campaign: 20, map: 40, rift: 10, expedition: 10},
  // 非首领遭遇基础几率（用户定版 2026-12-27，模拟原版数量）：金怪约
  // 12%、魔法约 30%、普通约 58%；地图数量加成公式保留（见
  // monster-mods rollMonsterRarity）。掉落变快先不管，不下压掉率。
  monsterRarityChance: {rare: .12, magic: .30},
  // 群伤害按剩余成员线性（2026-12-30 用户拍板）：满员 20%，
  // 最后一只 100%，中间按存活数线性插值。首领单体恒 100%。
  packDamageFull: .2,
  packDamageLast: 1,
  // 范围倍率：1 + Σ(字段值 × 系数)，封顶 packMultiplierCap。
  // 额外部分打随从群；首领单体不吃。
  packMultiplierCap: 2.5,
  packMultiplierWeights: {
    areaOfEffectPct: .5,       // 范围效果 +100% → +0.5（仅范围技能）
    // areaPct（范围伤害提高）已进击中伤害，不再计入怪群覆盖防双吃
    additionalProjectiles: .25,// 每额外投射物 +0.25（仅投射物技能）
    additionalArrows: .25,
    // 空间/位置传奇词条的怪群抽象通道（2026-12-27 用户拍板）：溅射/
    // 穿透/连锁/分裂/扩散等按份额折算后直接累加，权重 1。
    packExtraMultiplier: 1,
  },
  // 辅助宝石侧的连锁/分裂/溅射（supportBonuses 字段，实施时核对）
  packSupportWeights: {chains: .2, fork: .2, additionalForks: .2}, // support.projectiles.*
  // 扩散份额（怪群抽象系数，2026-12-31 登记）：额外目标/烙印转移/
  // 感电扩散/近战溅射/点燃冰冻扩散/冲击波/分段异目标各 +0.25；
  // 穿透每层 +0.2 封顶 5 层；召唤范围按 0.5 折；扩散半径按
  // 0.25×半径/15（元素）或 /20（点燃）×√(1+范围效果)，封顶 0.5。
  spreadShare: .25,
  pierceShare: .2,
  pierceShareCap: 5,
  minionAreaWeight: .5,
  proliferationShareCap: .5,
  // packLead 抢先量系数（2026-12-31 登记）：移速×0.5 + 照明×0.25
  // + 覆盖（投射物速度/范围效果）×0.35 + 额外投射物/箭矢×0.1，
  // 封顶 min(0.5 秒, 技能间隔一半)，首领/木桩不吃，零头累计。
  packLead: {movement: .5, lightRadius: .25, coverage: .35,
    extraProjectile: .1, capSeconds: .5, intervalFraction: .5},
  // 地图掉落（续航靠掉落，不再完成必返还）：每场基础几率×数量倍率；
  // 基础阶同阶、30% 降一阶；首领额外 18% 升一阶（原完成额外
  // 高阶几率移到首领掉落）；阶上限普通同阶/魔法稀有 +1/首领 +2。
  // 虚空石每颗 +25% 升阶几率、地图完成奖励每张版图 +1%，
  // 合计超 100% 溢出升二阶，封顶 T16（3.19 原版口径）。
  mapDrop: {inMapRate: .035, campaignRate: .004, tierDownChance: .3,
    bossTierUpChance: .18, voidstoneUpgradeChance: .25,
    completionUpgradeChance: .01},
  // 装备判定
  // 普通装备掉率上调（用户定版 2026-12-27）：.02→.08，刷图约 17 件/分钟；
  // 传奇连带变快先不管，不下压份额。
  memberEquipmentRate: .08,    // 每成员每次判定掉装备概率
  bossEquipmentRate: .04,      // 首领每次判定
  uniqueShareBase: .028,        // 传奇占装备份额基数（再乘稀有倍率）
  rareShareBase: .16,
  magicShareBase: .52,
  bossRareShare: .65,
  shareCaps: {unique: .10, rare: .60, magic: .90},
  // 怪物固有数量/稀有唯一真相源（monster-mods 不再复制第二轨）
  inherent: {
    normal: {quantity: 0, rarity: 0},
    magic: {quantity: .6, rarity: .6},
    rare: {quantity: 2.2, rarity: 1.8},
    unique: {quantity: 4, rarity: 3},   // 首领
  },
  mapRarityFactor: .5,         // 地图稀有 = 地图数量 × 此系数
  diminishingDivisor: 2,       // 有效玩家加成 = x / (1 + x/2)
  // 怪物经验系数（用户定版 2026-12-28）：掉率太高、升级太快，
  // 剧情隐藏 IIR 已去掉，怪物经验降到 1/5。
  monsterXpFactor: .2,
  // 通货掉率上调（用户定版 2026-12-27）：.2→.9，混沌约 1-2 分钟一颗，
  // 洗图可持续；通货相对稀有度不变。
  currencyMemberFactor: .9,    // 通货每成员基础率系数
  // 传奇档位份额（社区 RegularValue 分布，用户定版不压缩）
  tierShares: {5: .543, 4: .340, 3: .109, 2: .008, 1: .00036, 0: .00005},
  defaultTier: 3,              // 未对上社区表的传奇默认档
  // 自动出售
  filterProtectTier: 2,        // 过滤器默认不许卖 T2 以上
  // 击杀触发每场封顶登记表：成员死亡结算掉落与药剂充能（按成员，
  // 2026-12-30），其余击杀触发统一在 killEnemy 按场结算一次
  // （充能球/回血回蓝/灵魂等），不按成员放大。
  onKillCaps: {
    charges: 1,          // 充能球事件
    lifeOnKill: 3,
    manaOnKill: 3,
    explosion: 3,
    onslaught: 1,
    vaalSouls: 1,
    curseGain: 1,
  },
};

// 玩家 IIQ/IIR 递减（本作口径，plan 5.2）：x/(1+x/2)
export function diminishedBonus(x) {
  const v = Math.max(0, Number(x) || 0);
  return v / (1 + v / LOOT_TUNING.diminishingDivisor);
}

// 分组叠加：玩家递减后与怪物固有+地图乘算
export function quantityMultiplier({playerIIQ = 0, monsterQuantity = 0, mapQuantity = 0} = {}) {
  return (1 + diminishedBonus(playerIIQ)) * (1 + Math.max(0, monsterQuantity) + Math.max(0, mapQuantity));
}
export function rarityMultiplier({playerIIR = 0, monsterRarity = 0, mapRarity = 0} = {}) {
  return (1 + diminishedBonus(playerIIR)) * (1 + Math.max(0, monsterRarity) + Math.max(0, mapRarity));
}

// 数量倍率换算判定次数：整数必给，小数按概率多给一次。roll: ()=>[0,1)
export function rollCount(multiplier, roll) {
  const m = Math.max(0, Number(multiplier) || 0);
  const whole = Math.floor(m);
  return whole + (roll() < m - whole ? 1 : 0);
}

// Far Shot barrage no-spread (3.19, user decision 2026-12-28): the
// pack-spread share extra projectiles would have contributed. With
// no spread it leaves the pack multiplier and lands on the leader as
// extra hits instead (engine reconcilePack).
export function barragePackShare(stats = {}) {
  if (!stats.barrageNoSpreadActive) return 0;
  const weights = LOOT_TUNING.packMultiplierWeights;
  return Math.max(0, Number(stats.additionalProjectiles) || 0) * weights.additionalProjectiles
    + Math.max(0, Number(stats.additionalArrows) || 0) * weights.additionalArrows;
}

// 范围对群倍率（封顶）
export function packMultiplier(stats = {}, support = {}) {
  // Coverage stats only spread when the skill can use them: area of
  // effect needs an area skill, extra projectiles / chain / fork need a
  // projectile skill. stats.skillTags is set by the engine for the main
  // skill; absent tags (unit-level callers) keep the ungated reading.
  const tags = stats.skillTags;
  const areaEligible = !tags || tags.includes('范围')
    || (stats.scopedAreaPct || 0) > 0;
  // Rain of Arrows has no projectile tag, but additional arrows /
  // projectiles add arrows that spread over the pack (never extra
  // leader hits), so it reads the projectile coverage weights.
  const projectileEligible = !tags || tags.includes('投射物')
    || stats.skillId === 'pob-rain-of-arrows';
  let extra = 0;
  for (const [field, weight] of Object.entries(LOOT_TUNING.packMultiplierWeights)) {
    // No-spread barrage: extra projectiles hit the leader, not the pack.
    if (stats.barrageNoSpreadActive
      && (field === 'additionalProjectiles' || field === 'additionalArrows')) continue;
    if (field === 'areaOfEffectPct' && !areaEligible) continue;
    if ((field === 'additionalProjectiles' || field === 'additionalArrows')
      && !projectileEligible) continue;
    const v = Number(stats[field]) || 0;
    if (v > 0) extra += v * weight;
  }
  if (projectileEligible)
    for (const [field, weight] of Object.entries(LOOT_TUNING.packSupportWeights)) {
      const v = Number(support.projectiles?.[field] ?? support[field]) || 0;
      if (v > 0) extra += v * weight;
    }
  return Math.min(LOOT_TUNING.packMultiplierCap, 1 + extra);
}

// 装备稀有度份额（乘稀有倍率后封顶）
export function rarityShares(multiplier, isBoss = false) {
  const m = Math.max(0, multiplier);
  return {
    unique: Math.min(LOOT_TUNING.shareCaps.unique, LOOT_TUNING.uniqueShareBase * m),
    rare: Math.min(LOOT_TUNING.shareCaps.rare,
      (isBoss ? LOOT_TUNING.bossRareShare : LOOT_TUNING.rareShareBase) * m),
    magic: Math.min(LOOT_TUNING.shareCaps.magic, LOOT_TUNING.magicShareBase * m),
  };
}

// packLead single source: engine passes the folded stats, this owns
// every coefficient (registered in docs/边界.md).
export function packLeadSeconds({movementSpeed = 0, lightRadiusPct = 0,
  coverage = 0, extraProjectiles = 0, interval = 1} = {}) {
  const w = LOOT_TUNING.packLead;
  const raw = w.movement * movementSpeed + w.lightRadius * lightRadiusPct
    + w.coverage * coverage + w.extraProjectile * extraProjectiles;
  return Math.max(0, Math.min(raw, w.capSeconds,
    interval * w.intervalFraction));
}

// Map drop tier (3.19): base same tier (30% one lower), boss extra
// upgrade chance, then voidstone/completion upgrade chance stacks
// additively and overflow upgrades a second tier. Hard caps by
// monster rarity: normal same tier, magic/rare +1, boss +2, max 16.
export function mapDropTier({tier = 1, rarity = 'normal', isBoss = false,
  voidstones = 0, completions = 0, roll = Math.random} = {}) {
  const d = LOOT_TUNING.mapDrop;
  let result = Math.max(1, tier - (roll() < d.tierDownChance ? 1 : 0));
  if (isBoss && roll() < d.bossTierUpChance) result += 1;
  let upgrade = voidstones * d.voidstoneUpgradeChance
    + completions * d.completionUpgradeChance;
  while (upgrade > 0) {
    if (roll() < Math.min(1, upgrade)) result += 1;
    upgrade -= 1;
  }
  const cap = Math.min(16, tier + (isBoss ? 2
    : rarity === 'magic' || rarity === 'rare' ? 1 : 0));
  return Math.max(1, Math.min(cap, result));
}
