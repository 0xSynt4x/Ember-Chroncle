// 剧情奖励纯数据（PoE 3.19 口径）：盗贼三选一、万神殿、升华试炼、抗性惩罚。
// 只导出数据与纯函数，供引擎接线；不读存档、不改状态。
//
// 数值口径与仓库一致：百分比用小数分数（15% = .15），抗性惩罚用整数百分点
// （-30 表示 -30% 抗性），stats 里的抗性惩罚则同样用小数分数（-.3）。
// 条件型效果（附近敌人、静止、近期受击等）不折算成常驻数值：stats 键名带
// 条件后缀，condition 字段写明触发条件，lines 为中文原文，引擎按条件结算。
//
// 万神殿效果为 3.19 版（含 3.20 才改的瑞斯拉萨：低血药剂回复在升级里、
// 不在基础里）。升级 boss/地图分配随异界图池每赛季轮换，此处用 PoE Wiki
// 万神殿表的一套完整分配（boss 与地图均 ≤3.19 已存在），未锁定 3.19 当季
// 分配；引擎接线时如需当季口径再逐个核。boss/地图中文名未核实的保留英文，
// 与 campaign-data.mjs 同口径，不编造译名。

const freeze = value => {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
};

// ---- 盗贼三选一（第二章，帮一位或全杀） ----
export const BANDIT_REWARDS = freeze([
  {
    id: 'alira', name: '帮助阿莉亚', en: 'Help Alira', act: 2, area: '西部密林',
    passivePoints: 0,
    lines: ['+15% 全部元素抗性', '每秒回复 5 点魔力', '+20% 暴击倍率'],
    stats: { elementalResistance: .15, manaRegenFlat: 5, critMulti: .20 },
  },
  {
    id: 'kraityn', name: '帮助克雷顿', en: 'Help Kraityn', act: 2, area: '河畔断桥',
    passivePoints: 0,
    lines: ['6% 移动速度提高', '6% 攻击和施法速度提高', '3% 攻击与法术闪避几率'],
    stats: {
      movementSpeed: .06, attackSpeed: .06, castSpeed: .06,
      attackDodgeChance: .03, spellDodgeChance: .03,
    },
  },
  {
    id: 'oak', name: '帮助欧克', en: 'Help Oak', act: 2, area: '湿地',
    passivePoints: 0,
    lines: ['每秒回复 1% 生命', '2% 物理伤害减免', '20% 全域物理伤害提高'],
    stats: { lifeRegenPct: .01, physicalDamageReduction: .02, physicalPct: .20 },
  },
  {
    id: 'killAll', name: '杀死全部盗贼', en: 'Kill all bandits', act: 2, area: null,
    passivePoints: 1,
    lines: ['+1 天赋点'],
    stats: {},
  },
]);

export const banditReward = id => BANDIT_REWARDS.find(entry => entry.id === id) ?? null;

// ---- 万神殿（大神 4 + 小神 8；同时只能激活一大一小） ----
// base/upgrades[].effects: {text 中文原文, condition? 触发条件键, stats? 机器可读数值}
// upgrades 为神圣之瓶（Divine Vessel）捕获对应地图 boss 灵魂后解锁，
// 大神各 3 个、小神各 1 个，解锁后与基础效果同时生效。
export const PANTHEON_MAJOR = freeze([
  {
    id: 'lunaris', name: '月影女神之魂', en: 'Soul of Lunaris', tier: 'major',
    unlock: { act: 8, area: '港湾大桥', boss: '月影女神' },
    base: [
      { text: '附近每个敌人使你获得 1% 额外物理伤害减免，最多 8%', condition: 'nearbyEnemies',
        stats: { physicalDamageReductionPerNearbyEnemy: .01, physicalDamageReductionCap: .08 } },
      { text: '附近每个敌人使你移动速度提高 1%，最多 8%', condition: 'nearbyEnemies',
        stats: { movementSpeedPerNearbyEnemy: .01, movementSpeedCap: .08 } },
    ],
    upgrades: [
      { id: 'lunaris-1', boss: "Sebbert, Crescent's Point", map: 'Moon Temple Map',
        effects: [{ text: '10% 几率闪避投射物', stats: { avoidProjectilesChance: .10 } }] },
      { id: 'lunaris-2', boss: 'The Winged Death', map: 'Channel Map',
        effects: [{ text: '近期受击时，承受的元素伤害降低 6%', condition: 'hitRecently',
          stats: { elementalDamageTakenPct: -.06 } }] },
      { id: 'lunaris-3', boss: 'Ormud, Fiend of the Flood', map: 'Forking River Map',
        effects: [{ text: '闪避已连锁的投射物', stats: { avoidChainedProjectiles: true } }] },
    ],
  },
  {
    id: 'arakaali', name: '阿拉卡力之魂', en: 'Soul of Arakaali', tier: 'major',
    unlock: { act: 7, area: '坠欲之殿2层', boss: '暗影织网者阿拉卡力' },
    base: [
      { text: '承受的持续伤害降低 10%', stats: { dotDamageTakenPct: -.10 } },
    ],
    upgrades: [
      { id: 'arakaali-1', boss: 'Maligaro the Mutilator', map: 'Overgrown Shrine Map',
        effects: [{ text: '近期停止承受持续伤害时，生命与能量护盾回复速度提高 20%',
          condition: 'stoppedTakingDotRecently', stats: { recoveryRatePct: .20 } }] },
      { id: 'arakaali-2', boss: 'Enticer of Rot', map: 'Spider Forest Map',
        effects: [{ text: '你身上的减益效果消退速度加快 20%', stats: { debuffExpireFasterPct: .20 } }] },
      { id: 'arakaali-3', boss: 'Hybrid Widow', map: 'Arachnid Tomb Map',
        effects: [{ text: '+40% 混沌抗性（仅对持续伤害）', stats: { chaosResistanceAgainstDot: .40 } }] },
    ],
  },
  {
    id: 'solaris', name: '日耀女神之魂', en: 'Soul of Solaris', tier: 'major',
    unlock: { act: 8, area: '港湾大桥', boss: '日耀女神' },
    base: [
      { text: '附近只有一个敌人时，获得 6% 额外物理伤害减免', condition: 'singleNearbyEnemy',
        stats: { physicalDamageReduction: .06 } },
      { text: '20% 几率少承受 50% 范围击中伤害',
        stats: { areaHitDamageTakenLessChance: .20, areaHitDamageTakenLessPct: .50 } },
    ],
    upgrades: [
      { id: 'solaris-1', boss: 'Fire and Fury', map: 'Lava Chamber Map',
        effects: [{ text: '近期未受击时，承受的元素伤害降低 8%', condition: 'notHitRecently',
          stats: { elementalDamageTakenPct: -.08 } }] },
      { id: 'solaris-2', boss: 'Kitava, The Destroyer', map: 'Lava Lake Map',
        effects: [{ text: '近期承受过暴击时，暴击不对你造成额外伤害', condition: 'takenCritRecently',
          stats: { noExtraDamageFromCrits: true } }] },
      { id: 'solaris-3', boss: "Jorus, Sky's Edge", map: 'Temple Map',
        effects: [{ text: '50% 几率避免暴击造成的异常状态', stats: { avoidAilmentsFromCritChance: .50 } }] },
    ],
  },
  {
    id: 'brineKing', name: '惊海之王之魂', en: 'Soul of the Brine King', tier: 'major',
    unlock: { act: 6, area: '惊海之王的海礁', boss: '惊海之王索亚格斯' },
    base: [
      { text: '过去 2 秒内被眩晕或格挡了眩晕击中时，你不会被眩晕', condition: 'stunnedOrBlockedStunRecently',
        stats: { stunImmuneAfterStunOrBlockSeconds: 2 } },
    ],
    upgrades: [
      { id: 'brineKing-1', boss: 'Puruna, the Challenger', map: 'Atoll Map',
        effects: [{ text: '30% 眩晕与格挡回复提高', stats: { stunAndBlockRecoveryPct: .30 } }] },
      { id: 'brineKing-2', boss: 'Merveil, the Returned', map: 'Underground Sea Map',
        effects: [{ text: '100% 几率避免被冰冻', stats: { avoidFreezeChance: 1 } }] },
      { id: 'brineKing-3', boss: 'Glace', map: 'Beach Map',
        effects: [{ text: '冰缓对你的效果降低 50%', stats: { chillEffectTakenPct: -.50 } }] },
    ],
  },
]);

export const PANTHEON_MINOR = freeze([
  {
    id: 'yugul', name: '尤古尔之魂', en: 'Soul of Yugul', tier: 'minor',
    unlock: { act: 8, area: '贵族花园', boss: '尤古尔' },
    base: [
      { text: '你和你的召唤物承受的反伤降低 50%', stats: { reflectedDamageTakenPct: -.50 } },
      { text: '50% 几率反射诅咒', stats: { reflectHexChance: .50 } },
    ],
    upgrades: [
      { id: 'yugul-1', boss: "Oriath's Vigil", map: 'Courtyard Map',
        effects: [{ text: '诅咒对你的效果降低 30%', stats: { curseEffectTakenPct: -.30 } }] },
    ],
  },
  {
    id: 'ralakesh', name: '拉克斯之魂', en: 'Soul of Ralakesh', tier: 'minor',
    unlock: { act: 7, area: '灰原', boss: '拉克斯' },
    base: [
      { text: '移动时承受的物理持续伤害降低 25%', condition: 'moving',
        stats: { physicalDotDamageTakenPct: -.25 } },
      { text: '流血时移动不会使你承受额外伤害', stats: { movingWhileBleedingNoExtraDamage: true } },
    ],
    upgrades: [
      { id: 'ralakesh-1', boss: 'Leif, the Swift-Handed', map: 'Castle Ruins Map',
        effects: [{ text: '身上有至少 5 层腐化之血时，不会被施加腐化之血',
          stats: { corruptedBloodImmuneAtStacks: 5 } }] },
    ],
  },
  {
    id: 'shakari', name: '沙卡丽之魂', en: 'Soul of Shakari', tier: 'minor',
    unlock: { act: 9, area: '绿洲', boss: '沙卡丽' },
    base: [
      { text: '你身上的中毒持续时间缩短 50%', stats: { poisonDurationTakenLessPct: .50 } },
      { text: '身上有至少 3 层中毒时，你不会中毒', stats: { poisonImmuneAtStacks: 3 } },
    ],
    upgrades: [
      { id: 'shakari-1', boss: 'Terror of the Infinite Drifts', map: 'Desert Spring Map',
        effects: [
          { text: '承受的混沌伤害降低 5%', stats: { chaosDamageTakenPct: -.05 } },
          { text: '站在腐蚀地面上时，承受的混沌持续伤害降低 25%', condition: 'onCausticGround',
            stats: { chaosDotDamageTakenPct: -.25 } },
        ] },
    ],
  },
  {
    id: 'abberath', name: '艾贝拉斯之魂', en: 'Soul of Abberath', tier: 'minor',
    unlock: { act: 6, area: '监狱大门', boss: '艾贝拉斯' },
    base: [
      { text: '你身上的点燃持续时间缩短 60%', stats: { igniteDurationTakenLessPct: .60 } },
    ],
    upgrades: [
      { id: 'abberath-1', boss: 'Mephod, the Earth Scorcher', map: 'Summit Map',
        effects: [
          { text: '不受燃烧地面影响', stats: { unaffectedByBurningGround: true } },
          { text: '在燃烧地面上时移动速度提高 10%', condition: 'onBurningGround',
            stats: { movementSpeed: .10 } },
        ] },
    ],
  },
  {
    id: 'tukohama', name: '图克哈玛之魂', en: 'Soul of Tukohama', tier: 'minor',
    unlock: { act: 6, area: '卡鲁要塞', boss: '图克哈玛' },
    base: [
      { text: '静止时每秒获得 3% 额外物理伤害减免，最多 9%', condition: 'stationary',
        stats: { physicalDamageReductionPerSecondStationary: .03, physicalDamageReductionCap: .09 } },
    ],
    upgrades: [
      { id: 'tukohama-1', boss: 'Sumter the Twisted', map: 'Estuary Map',
        effects: [{ text: '静止时每秒回复 2% 生命', condition: 'stationary',
          stats: { lifeRegenPct: .02 } }] },
    ],
  },
  {
    id: 'ryslatha', name: '瑞斯拉萨之魂', en: 'Soul of Ryslatha', tier: 'minor',
    unlock: { act: 6, area: '湿地', boss: '瑞斯拉萨' },
    base: [
      { text: '近期未使用生命药剂时，生命药剂每 3 秒获得 3 点充能', condition: 'notUsedLifeFlaskRecently',
        stats: { lifeFlaskChargesPer3Seconds: 3 } },
    ],
    upgrades: [
      { id: 'ryslatha-1', boss: 'Gorulis, Will-Thief', map: 'Infested Valley Map',
        effects: [{ text: '低血时使用药剂的生命回复提高 60%', condition: 'lowLife',
          stats: { lifeRecoveryFromFlasksPct: .60 } }] },
    ],
  },
  {
    id: 'garukhan', name: '加鲁汗之魂', en: 'Soul of Garukhan', tier: 'minor',
    unlock: { act: 9, area: '采石场', boss: '加鲁汗' },
    base: [
      { text: '感电对你的效果降低 60%', stats: { shockEffectTakenPct: -.60 } },
    ],
    upgrades: [
      { id: 'garukhan-1', boss: 'Preethi, Eye-Pecker', map: 'Desert Map',
        effects: [
          { text: '不会被致盲', stats: { cannotBeBlinded: true } },
          { text: '不会被阻碍', stats: { cannotBeMaimed: true } },
        ] },
    ],
  },
  {
    id: 'gruthkul', name: '格鲁斯库尔之魂', en: 'Soul of Gruthkul', tier: 'minor',
    unlock: { act: 7, area: '惊魂树洞', boss: '格鲁斯库尔' },
    base: [
      { text: '近期每承受一次击中，获得 1% 额外物理伤害减免，最多 5%', condition: 'hitsTakenRecently',
        stats: { physicalDamageReductionPerHitTakenRecently: .01, physicalDamageReductionCap: .05 } },
    ],
    upgrades: [
      { id: 'gruthkul-1', boss: "Erebix, Light's Bane", map: 'Cemetery Map',
        effects: [{ text: '近期用攻击击中你的敌人攻击速度降低 8%', condition: 'enemyHitYouRecently',
          stats: { enemyAttackSpeedReducedPct: .08 } }] },
    ],
  },
]);

export const PANTHEON_GODS = freeze([...PANTHEON_MAJOR, ...PANTHEON_MINOR]);

export const pantheonGod = id => PANTHEON_GODS.find(god => god.id === id) ?? null;

const mergeStats = (into, stats) => {
  for (const [key, value] of Object.entries(stats ?? {})) {
    if (typeof value === 'number') into[key] = (into[key] ?? 0) + value;
    else if (value === true) into[key] = true;
  }
  return into;
};

// 激活一位大神 + 一位小神（任一可为 null），upgradedIds 为已用神圣之瓶
// 解锁的升级 id 列表；只统计当前激活神的升级。返回中文行与合并数值，
// 条件型数值原样保留在 stats 里（键名/condition 见各效果定义），不折算。
export function pantheonEffects(majorId = null, minorId = null, upgradedIds = []) {
  const lines = [], stats = {}, conditions = {};
  const upgraded = new Set(upgradedIds);
  for (const [id, tier] of [[majorId, 'major'], [minorId, 'minor']]) {
    if (id == null) continue;
    const god = pantheonGod(id);
    if (!god || god.tier !== tier) throw Error(`万神殿${tier === 'major' ? '大神' : '小神'}无效：${id}`);
    const effects = [...god.base,
      ...god.upgrades.filter(upgrade => upgraded.has(upgrade.id)).flatMap(upgrade => upgrade.effects)];
    for (const effect of effects) {
      lines.push(effect.text);
      mergeStats(stats, effect.stats);
      if (effect.condition)
        for (const key of Object.keys(effect.stats ?? {})) conditions[key] = effect.condition;
    }
  }
  return { lines, stats, conditions };
}

// ---- 升华试炼 / 迷宫（普通/残酷/无情/永恒，各 +2 升华点，共 8 点） ----
// trials 为解锁该层迷宫须先完成的升华试炼所在区域（永恒为地图试炼，
// 另每次进入消耗女神的祭品）；enchant 为通关可附魔部位。
export const LABYRINTH_TIERS = freeze([
  {
    id: 'normal', name: '普通迷宫', en: 'The Labyrinth', areaLevel: 33, ascendancyPoints: 2,
    trials: [
      { act: 1, area: '禁灵之狱下层' }, { act: 2, area: '寂静陵墓1层' },
      { act: 2, area: '罪孽之殿2层' }, { act: 3, area: '火葬场' },
      { act: 3, area: '黑石陵墓' }, { act: 3, area: '皇家花园' },
    ],
    enchant: ['手套'], requiresOffering: false,
  },
  {
    id: 'cruel', name: '残酷迷宫', en: 'The Cruel Labyrinth', areaLevel: 55, ascendancyPoints: 2,
    trials: [
      { act: 6, area: '禁灵之狱下层' }, { act: 7, area: '寂静陵墓' },
      { act: 7, area: '罪孽之殿2层' },
    ],
    enchant: ['手套', '鞋子'], requiresOffering: false,
  },
  {
    id: 'merciless', name: '无情迷宫', en: 'The Merciless Labyrinth', areaLevel: 68, ascendancyPoints: 2,
    trials: [
      { act: 8, area: '大浴堂' }, { act: 9, area: '隧道' }, { act: 10, area: '藏古堂' },
    ],
    enchant: ['手套', '鞋子', '头盔'], requiresOffering: false,
  },
  {
    id: 'eternal', name: '永恒迷宫', en: 'The Eternal Labyrinth', areaLevel: 75, ascendancyPoints: 2,
    trials: [
      { act: null, area: '刺穿真相试炼', en: 'Trial of Piercing Truth' },
      { act: null, area: '旋涡恐惧试炼', en: 'Trial of Swirling Fear' },
      { act: null, area: '残废悲痛试炼', en: 'Trial of Crippling Grief' },
      { act: null, area: '燃烧怒火试炼', en: 'Trial of Burning Rage' },
      { act: null, area: '滞留痛苦试炼', en: 'Trial of Lingering Pain' },
      { act: null, area: '刺痛疑虑试炼', en: 'Trial of Stinging Doubt' },
    ],
    enchant: ['手套', '鞋子', '头盔'], requiresOffering: true,
  },
]);

export const labyrinthTier = id => LABYRINTH_TIERS.find(tier => tier.id === id) ?? null;

// 已通关迷宫 id 列表 -> 累计升华点（须按顺序通关由引擎保证，此处只求和）。
export function ascendancyPointsFor(completedIds = []) {
  let points = 0;
  for (const id of completedIds) {
    const tier = labyrinthTier(id);
    if (!tier) throw Error(`迷宫层级无效：${id}`);
    points += tier.ascendancyPoints;
  }
  return points;
}

// ---- 抗性惩罚（第五章奇塔弗后 -30，第十章奇塔弗后共 -60，含混沌抗性） ----
export const RESISTANCE_PENALTIES = freeze([
  { afterAct: 5, total: -30 },
  { afterAct: 10, total: -60 },
]);

// completedAct 为已通关的最高章节（0 = 未通关任何章）；返回整数百分点。
export function resistancePenalty(completedAct = 0) {
  let total = 0;
  for (const penalty of RESISTANCE_PENALTIES)
    if (completedAct >= penalty.afterAct) total = penalty.total;
  return total;
}

export function resistancePenaltyStats(completedAct = 0) {
  const value = resistancePenalty(completedAct) / 100;
  return {
    fireResistance: value, coldResistance: value,
    lightningResistance: value, chaosResistance: value,
  };
}

// ---- 汇总（引擎接线入口） ----
// 输入当前选择，输出合并数值、中文行、天赋/升华点；条件型数值不折算，
// conditions 标明每个条件型 stats 键的触发条件。
export function campaignRewardStats({
  bandit = null, majorGod = null, minorGod = null, pantheonUpgrades = [],
  completedLabyrinths = [], completedAct = 0,
} = {}) {
  const stats = {}, lines = [];
  let passivePoints = 0;
  if (bandit != null) {
    const reward = banditReward(bandit);
    if (!reward) throw Error(`盗贼选择无效：${bandit}`);
    mergeStats(stats, reward.stats);
    lines.push(...reward.lines);
    passivePoints += reward.passivePoints;
  }
  const pantheon = pantheonEffects(majorGod, minorGod, pantheonUpgrades);
  mergeStats(stats, pantheon.stats);
  lines.push(...pantheon.lines);
  mergeStats(stats, resistancePenaltyStats(completedAct));
  const penalty = resistancePenalty(completedAct);
  if (penalty) lines.push(`${penalty}% 全部抗性（剧情抗性惩罚）`);
  return {
    stats, lines, conditions: pantheon.conditions,
    passivePoints, ascendancyPoints: ascendancyPointsFor(completedLabyrinths),
    resistancePenalty: penalty,
  };
}
