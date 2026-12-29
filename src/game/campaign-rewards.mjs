// 剧情奖励纯数据（PoE 3.19 口径）：盗贼三选一、万神殿、升华试炼、抗性惩罚。
// 只导出数据与纯函数，供引擎接线；不读存档、不改状态。
//
// 数值口径与仓库一致：百分比用小数分数（15% = .15），抗性惩罚用整数百分点
// （-30 表示 -30% 抗性），stats 里的抗性惩罚则同样用小数分数（-.3）。
// 条件型效果（附近敌人、静止、近期受击等）不折算成常驻数值：stats 键名带
// 条件后缀，condition 字段写明触发条件，lines 为中文原文，引擎按条件结算。
//
// 万神殿效果为 3.19 版（含 3.20 才改的瑞斯拉萨：低血药剂回复在升级里、
// 不在基础里）。升级 boss/地图分配已锁定 3.19 当季（Lake of Kalandra）：
// 依据 GGG 2022-08-16 官方过滤器帖的 11 槽改名名单 + PoE Wiki 数据模块
// Module:Pantheon/pantheon souls 2022-12-02 当季修订逐槽核对；Wiki 万神殿
// 主表当时滞后未更新（旧分配），不可用。boss/map 为简中名（PoEDB cn /
// 踩蘑菇核实），bossEn/mapEn 为英文键，解锁按 mapEn 稳定匹配。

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
    unlock: { act: 8, area: '港湾大桥', boss: '月影女神', areaEn: "The Harbour Bridge" },
    base: [
      { text: '附近每个敌人使你获得 1% 额外物理伤害减免，最多 8%', condition: 'nearbyEnemies',
        stats: { physicalDamageReductionPerNearbyEnemy: .01, physicalDamageReductionCap: .08 } },
      { text: '附近每个敌人使你移动速度提高 1%，最多 8%', condition: 'nearbyEnemies',
        stats: { movementSpeedPerNearbyEnemy: .01, movementSpeedCap: .08 } },
    ],
    upgrades: [
      { id: 'lunaris-1', boss: '新月之纪瑟伯特', bossEn: "Sebbert, Crescent's Point", map: '月影神殿', mapEn: 'Moon Temple',
        effects: [{ text: '10% 几率闪避投射物', stats: { avoidProjectilesChance: .10 } }] },
      { id: 'lunaris-2', boss: '骨法师伯托克', bossEn: 'Burtok', map: '魔影墓场', mapEn: 'Necropolis',
        effects: [{ text: '近期受击时，承受的元素伤害降低 6%', condition: 'hitRecently',
          stats: { elementalDamageTakenPct: -.06 } }] },
      { id: 'lunaris-3', boss: '丛林巨石', bossEn: 'Titan of the Grove', map: '干潮林地', mapEn: 'Peninsula',
        effects: [{ text: '闪避已连锁的投射物', stats: { avoidChainedProjectiles: true } }] },
    ],
  },
  {
    id: 'arakaali', name: '阿拉卡力之魂', en: 'Soul of Arakaali', tier: 'major',
    unlock: { act: 7, area: '坠欲之殿2层', boss: '暗影织网者阿拉卡力', areaEn: "The Temple of Decay Level 2" },
    base: [
      { text: '承受的持续伤害降低 10%', stats: { dotDamageTakenPct: -.10 } },
    ],
    upgrades: [
      { id: 'arakaali-1', boss: '巨猿原祖', bossEn: 'The Primal One', map: '惊惧树丛', mapEn: 'Thicket',
        effects: [{ text: '近期停止承受持续伤害时，生命与能量护盾回复速度提高 20%',
          condition: 'stoppedTakingDotRecently', stats: { recoveryRatePct: .20 } }] },
      { id: 'arakaali-2', boss: '丛林皇蛛', bossEn: 'Queen of the Great Tangle', map: '剧毒林谷', mapEn: 'Jungle Valley',
        effects: [{ text: '你身上的减益效果消退速度加快 20%', stats: { debuffExpireFasterPct: .20 } }] },
      { id: 'arakaali-3', boss: '虚空之异', bossEn: 'Void Anomaly', map: '幽暗地穴', mapEn: 'Grotto',
        effects: [{ text: '+40% 混沌抗性（仅对持续伤害）', stats: { chaosResistanceAgainstDot: .40 } }] },
    ],
  },
  {
    id: 'solaris', name: '日耀女神之魂', en: 'Soul of Solaris', tier: 'major',
    unlock: { act: 8, area: '港湾大桥', boss: '日耀女神', areaEn: "The Harbour Bridge" },
    base: [
      { text: '附近只有一个敌人时，获得 6% 额外物理伤害减免', condition: 'singleNearbyEnemy',
        stats: { physicalDamageReduction: .06 } },
      { text: '20% 几率少承受 50% 范围击中伤害',
        stats: { areaHitDamageTakenLessChance: .20, areaHitDamageTakenLessPct: .50 } },
    ],
    upgrades: [
      { id: 'solaris-1', boss: '炎灵密卡拉', bossEn: 'Megaera', map: '陨坑', mapEn: 'Crater',
        effects: [{ text: '近期未受击时，承受的元素伤害降低 8%', condition: 'notHitRecently',
          stats: { elementalDamageTakenPct: -.08 } }] },
      { id: 'solaris-2', boss: '炽怒之灵', bossEn: 'Fire and Fury', map: '熔岩之殿', mapEn: 'Lava Chamber',
        effects: [{ text: '近期承受过暴击时，暴击不对你造成额外伤害', condition: 'takenCritRecently',
          stats: { noExtraDamageFromCrits: true } }] },
      { id: 'solaris-3', boss: '毁灭者奇塔弗', bossEn: 'Kitava, The Destroyer', map: '熔岩之湖', mapEn: 'Lava Lake',
        effects: [{ text: '50% 几率避免暴击造成的异常状态', stats: { avoidAilmentsFromCritChance: .50 } }] },
    ],
  },
  {
    id: 'brineKing', name: '惊海之王之魂', en: 'Soul of the Brine King', tier: 'major',
    unlock: { act: 6, area: '惊海之王的海礁', boss: '惊海之王索亚格斯', areaEn: "The Brine King's Reef" },
    base: [
      { text: '过去 2 秒内被眩晕或格挡了眩晕击中时，你不会被眩晕', condition: 'stunnedOrBlockedStunRecently',
        stats: { stunImmuneAfterStunOrBlockSeconds: 2 } },
    ],
    upgrades: [
      { id: 'brineKing-1', boss: '被诅咒的克莱奔船长', bossEn: 'Captain Clayborne', map: '冻结之舱', mapEn: 'Frozen Cabins',
        effects: [{ text: '30% 眩晕与格挡回复提高', stats: { stunAndBlockRecoveryPct: .30 } }] },
      { id: 'brineKing-2', boss: '光明姐妹娥拉', bossEn: 'Ara, Sister of Light', map: '寒霜之河', mapEn: 'Cold River',
        effects: [{ text: '不会被冰冻', stats: { cannotBeFrozen: true } }] },
      { id: 'brineKing-3', boss: '复生者莫薇儿', bossEn: 'Merveil, the Returned', map: '滨海幽穴', mapEn: 'Underground Sea',
        effects: [{ text: '冰缓对你的效果降低 50%', stats: { chillEffectTakenPct: -.50 } }] },
    ],
  },
]);

export const PANTHEON_MINOR = freeze([
  {
    id: 'yugul', name: '尤古尔之魂', en: 'Soul of Yugul', tier: 'minor',
    unlock: { act: 8, area: '贵族花园', boss: '尤古尔', areaEn: "The High Gardens" },
    base: [
      { text: '你和你的召唤物承受的反伤降低 50%', stats: { reflectedDamageTakenPct: -.50 } },
      { text: '50% 几率反射诅咒', stats: { reflectHexChance: .50 } },
    ],
    upgrades: [
      { id: 'yugul-1', boss: '苦痛主教', bossEn: 'Pagan Bishop of Agony', map: '咒怨陵墓', mapEn: 'Cursed Crypt',
        effects: [{ text: '诅咒对你的效果降低 30%', stats: { curseEffectTakenPct: -.30 } }] },
    ],
  },
  {
    id: 'ralakesh', name: '拉克斯之魂', en: 'Soul of Ralakesh', tier: 'minor',
    unlock: { act: 7, area: '灰原', boss: '拉克斯', areaEn: "The Ashen Fields" },
    base: [
      { text: '移动时承受的物理持续伤害降低 25%', condition: 'moving',
        stats: { physicalDotDamageTakenPct: -.25 } },
      { text: '流血时移动不会使你承受额外伤害', stats: { movingWhileBleedingNoExtraDamage: true } },
    ],
    upgrades: [
      { id: 'ralakesh-1', boss: '玫红女妖', bossEn: 'The Sanguine Siren', map: '玫红神殿', mapEn: 'Crimson Temple',
        effects: [{ text: '身上有至少 5 层腐化之血时，不会被施加腐化之血',
          stats: { corruptedBloodImmuneAtStacks: 5 } }] },
    ],
  },
  {
    id: 'shakari', name: '沙卡丽之魂', en: 'Soul of Shakari', tier: 'minor',
    unlock: { act: 9, area: '绿洲', boss: '沙卡丽', areaEn: "The Oasis" },
    base: [
      { text: '你身上的中毒持续时间缩短 50%', stats: { poisonDurationTakenLessPct: .50 } },
      { text: '身上有至少 3 层中毒时，你不会中毒', stats: { poisonImmuneAtStacks: 3 } },
    ],
    upgrades: [
      { id: 'shakari-1', boss: '不息之影', bossEn: 'The Restless Shade', map: '荒坟凹地', mapEn: 'Grave Trough',
        effects: [
          { text: '承受的混沌伤害降低 5%', stats: { chaosDamageTakenPct: -.05 } },
          { text: '站在腐蚀地面上时，承受的混沌持续伤害降低 25%', condition: 'onCausticGround',
            stats: { chaosDotDamageTakenPct: -.25 } },
        ] },
    ],
  },
  {
    id: 'abberath', name: '艾贝拉斯之魂', en: 'Soul of Abberath', tier: 'minor',
    unlock: { act: 6, area: '监狱大门', boss: '艾贝拉斯', areaEn: "Prisoner's Gate" },
    base: [
      { text: '你身上的点燃持续时间缩短 60%', stats: { igniteDurationTakenLessPct: .60 } },
    ],
    upgrades: [
      { id: 'abberath-1', boss: '撼地者米福德', bossEn: 'Mephod, the Earth Scorcher', map: '寒顶之巅', mapEn: 'Summit',
        effects: [
          { text: '不受燃烧地面影响', stats: { unaffectedByBurningGround: true } },
          { text: '在燃烧地面上时移动速度提高 10%', condition: 'onBurningGround',
            stats: { movementSpeed: .10 } },
        ] },
    ],
  },
  {
    id: 'tukohama', name: '图克哈玛之魂', en: 'Soul of Tukohama', tier: 'minor',
    unlock: { act: 6, area: '卡鲁要塞', boss: '图克哈玛', areaEn: "The Karui Fortress" },
    base: [
      { text: '静止时每秒获得 3% 额外物理伤害减免，最多 9%', condition: 'stationary',
        stats: { physicalDamageReductionPerSecondStationary: .03, physicalDamageReductionCap: .09 } },
    ],
    upgrades: [
      { id: 'tukohama-1', boss: '诅咒之王', bossEn: 'The Cursed King', map: '夜语幽林', mapEn: 'Dark Forest',
        effects: [{ text: '静止时每秒回复 2% 生命', condition: 'stationary',
          stats: { lifeRegenPct: .02 } }] },
    ],
  },
  {
    id: 'ryslatha', name: '瑞斯拉萨之魂', en: 'Soul of Ryslatha', tier: 'minor',
    unlock: { act: 6, area: '湿地', boss: '瑞斯拉萨', areaEn: "The Wetlands" },
    base: [
      { text: '近期未使用生命药剂时，生命药剂每 3 秒获得 3 点充能', condition: 'notUsedLifeFlaskRecently',
        stats: { lifeFlaskChargesPer3Seconds: 3 } },
    ],
    upgrades: [
      { id: 'ryslatha-1', boss: '利希斯啸夜', bossEn: 'Lycius', map: '巢穴', mapEn: 'Lair',
        effects: [{ text: '低血时使用药剂的生命回复提高 60%', condition: 'lowLife',
          stats: { lifeRecoveryFromFlasksPct: .60 } }] },
    ],
  },
  {
    id: 'garukhan', name: '加鲁汗之魂', en: 'Soul of Garukhan', tier: 'minor',
    unlock: { act: 9, area: '采石场', boss: '加鲁汗', areaEn: "The Quarry" },
    base: [
      { text: '感电对你的效果降低 60%', stats: { shockEffectTakenPct: -.60 } },
    ],
    upgrades: [
      { id: 'garukhan-1', boss: '瓦瑟瑞斯', bossEn: 'Visceris', map: '长草遗迹', mapEn: 'Overgrown Ruin',
        effects: [
          { text: '不会被致盲', stats: { cannotBeBlinded: true } },
          { text: '不会被阻碍', stats: { cannotBeMaimed: true } },
        ] },
    ],
  },
  {
    id: 'gruthkul', name: '格鲁斯库尔之魂', en: 'Soul of Gruthkul', tier: 'minor',
    unlock: { act: 7, area: '惊魂树洞', boss: '格鲁斯库尔', areaEn: "The Dread Thicket" },
    base: [
      { text: '近期每承受一次击中，获得 1% 额外物理伤害减免，最多 5%', condition: 'hitsTakenRecently',
        stats: { physicalDamageReductionPerHitTakenRecently: .01, physicalDamageReductionCap: .05 } },
    ],
    upgrades: [
      { id: 'gruthkul-1', boss: '光明克星阿尔碧斯', bossEn: "Erebix, Light's Bane", map: '晨曦墓地', mapEn: 'Cemetery',
        effects: [{ text: '近期用攻击击中你的敌人攻击速度降低 8%', condition: 'enemyHitYouRecently',
          stats: { enemyAttackSpeedReducedPct: .08 } }] },
    ],
  },
]);

export const PANTHEON_GODS = freeze([...PANTHEON_MAJOR, ...PANTHEON_MINOR]);

export const PANTHEON_UNMODELED_TEXTS=freeze(['闪避已连锁的投射物','20% 几率少承受 50% 范围击中伤害','流血时移动不会使你承受额外伤害','身上有至少 5 层腐化之血时，不会被施加腐化之血']);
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
      lines.push(PANTHEON_UNMODELED_TEXTS.includes(effect.text)?effect.text+'（未生效）':effect.text);
      mergeStats(stats, effect.stats);
      if (effect.condition)
        for (const key of Object.keys(effect.stats ?? {})) conditions[key] = effect.condition;
    }
  }
  return { lines, stats, conditions };
}

// ---- 万神殿运行时结算 ----
// 把条件型效果按当前战斗状态折成引擎已有 stat 通道。context 由引擎
// 提供：nearbyEnemies 附近存活敌人数、hitRecently/takenCritRecently/
// stoppedTakingDotRecently/lifeFlaskUsedRecently 近期（4 秒）标记、
// stationarySeconds 本场静止秒数、hitsTakenRecently 近期受击次数、
// onBurningGround/onCausticGround 敌对地面、lowLife 低血、inCombat
// 战斗中（「移动时」按用户拍板以战斗中判定，与 Darting Movements
// 同口径）、stunnedOrBlockedStunRecently 过去 2 秒被眩晕或格挡了
// 眩晕击中。无对应模型的条件（连锁投射物、范围击中份额、玩家
// 腐化之血来源）不在此处近似，stats 原样保留在 pantheonEffects
// 里并在计划文件列拍板。
export function pantheonRuntimeStats(majorId = null, minorId = null,
    upgradedIds = [], context = {}) {
  const {stats} = pantheonEffects(majorId, minorId, upgradedIds);
  const out = {};
  const add = (key, value) => { if (value) out[key] = (out[key] || 0) + value; };
  const nearby = Math.max(0, Math.floor(context.nearbyEnemies || 0));
  // 月影：附近每敌 1% 额外物理减免/移速，各封顶 8%。
  if (stats.physicalDamageReductionPerNearbyEnemy)
    add('physicalReduction', Math.min(.08,
      stats.physicalDamageReductionPerNearbyEnemy * nearby));
  if (stats.movementSpeedPerNearbyEnemy)
    add('movementSpeed', Math.min(.08,
      stats.movementSpeedPerNearbyEnemy * nearby));
  if (stats.avoidProjectilesChance)
    add('avoidProjectilesChance', stats.avoidProjectilesChance);
  // 日耀：附近只有一个敌人时 6% 额外物理减免。
  if (majorId === 'solaris' && nearby === 1)
    add('physicalReduction', .06);
  // 元素承伤降低：月影升级（近期受击）与日耀升级（近期未受击）
  // 二选一激活，条件不满足不生效。
  if (stats.elementalDamageTakenPct) {
    const active = majorId === 'lunaris' ? context.hitRecently
      : majorId === 'solaris' ? !context.hitRecently : false;
    if (active) { add('elementalDamageTakenLessPct', -stats.elementalDamageTakenPct);
      add('elementalDotDamageTakenLessPct', -stats.elementalDamageTakenPct); }
  }
  if (stats.noExtraDamageFromCrits && context.takenCritRecently)
    out.noExtraCritDamageTaken = 1;
  if (stats.avoidAilmentsFromCritChance)
    add('avoidAilmentsFromCritChance', stats.avoidAilmentsFromCritChance);
  // 阿拉卡力：持续伤害承伤、回复速度、减益消退、混沌抗性对持续伤害。
  if (stats.dotDamageTakenPct) add('damageTakenFromDotPct', stats.dotDamageTakenPct);
  if (stats.recoveryRatePct && context.stoppedTakingDotRecently) {
    add('lifeRecoveryRatePct', stats.recoveryRatePct);
    add('energyShieldRecoveryRatePct', stats.recoveryRatePct);
  }
  if (stats.debuffExpireFasterPct)
    add('debuffExpireFasterPct', stats.debuffExpireFasterPct);
  if (stats.chaosResistanceAgainstDot)
    add('chaosResistanceAgainstDotPct', stats.chaosResistanceAgainstDot);
  // 惊海之王：眩晕免疫窗、眩晕/格挡回复、冰冻避免、冰缓效果。
  if (stats.stunImmuneAfterStunOrBlockSeconds
      && context.stunnedOrBlockedStunRecently)
    out.pantheonStunImmune = 1;
  if (stats.stunAndBlockRecoveryPct) {
    add('stunRecovery', stats.stunAndBlockRecoveryPct);
    add('blockRecoveryPct', stats.stunAndBlockRecoveryPct);
  }
  if (stats.avoidFreezeChance) add('freezeAvoidance', stats.avoidFreezeChance);
  if (stats.cannotBeFrozen) out.freezeImmune = 1;
  if (stats.chillEffectTakenPct) add('chillEffectTakenPct', stats.chillEffectTakenPct);
  // 尤古尔：反伤降低、反射诅咒、诅咒效果降低。
  if (stats.reflectedDamageTakenPct) {
    add('reducedReflectedDamageTakenPct', -stats.reflectedDamageTakenPct);
    add('reducedReflectedPhysicalDamageTakenPct', -stats.reflectedDamageTakenPct);
    add('reducedReflectedElementalDamageTakenPct', -stats.reflectedDamageTakenPct);
  }
  if (stats.reflectHexChance) add('reflectHexChance', stats.reflectHexChance);
  if (stats.curseEffectTakenPct)
    add('reducedCurseEffectOnPlayerPct', -stats.curseEffectTakenPct);
  // 拉克斯：移动（战斗中判定）时物理持续伤害降低。
  if (stats.physicalDotDamageTakenPct && context.inCombat)
    add('physicalDotDamageTakenLessPct', -stats.physicalDotDamageTakenPct);
  if (stats.corruptedBloodImmuneAtStacks)
    out.corruptedBloodImmuneAtStacks = stats.corruptedBloodImmuneAtStacks;
  // 沙卡丽：中毒持续时间/层数免疫、混沌承伤、腐蚀地面混沌持续承伤。
  if (stats.poisonDurationTakenLessPct)
    add('poisonDurationTakenLessPct', stats.poisonDurationTakenLessPct);
  if (stats.poisonImmuneAtStacks)
    out.poisonImmuneAtStacks = stats.poisonImmuneAtStacks;
  if (stats.chaosDamageTakenPct) {
    add('chaosDamageTakenLessPct', -stats.chaosDamageTakenPct);
    add('chaosDotTakenReducedPct', -stats.chaosDamageTakenPct);
  }
  if (stats.chaosDotDamageTakenPct && context.onCausticGround)
    add('chaosDotTakenReducedPct', -stats.chaosDotDamageTakenPct);
  // 艾贝拉斯：点燃持续时间、燃烧地面免疫与移速。
  if (stats.igniteDurationTakenLessPct)
    add('igniteDurationTakenPct', -stats.igniteDurationTakenLessPct);
  if (stats.unaffectedByBurningGround) out.unaffectedByBurningGround = 1;
  if (minorId === 'abberath' && upgradedIds.includes('abberath-1')
      && context.onBurningGround)
    add('movementSpeed', .10);
  // 图克哈玛：静止每秒 3% 额外物理减免封顶 9%，升级静止回血。
  if (stats.physicalDamageReductionPerSecondStationary)
    add('physicalReduction', Math.min(.09,
      stats.physicalDamageReductionPerSecondStationary
        * Math.floor(Math.max(0, context.stationarySeconds || 0))));
  if (minorId === 'tukohama' && upgradedIds.includes('tukohama-1')
      && context.inCombat)
    add('lifeRegenPct', .02);
  // 瑞斯拉萨：近期未用生命药剂时充能，低血药剂回复。
  if (stats.lifeFlaskChargesPer3Seconds && !context.lifeFlaskUsedRecently)
    add('lifeFlaskChargesPer3s', stats.lifeFlaskChargesPer3Seconds);
  if (stats.lifeRecoveryFromFlasksPct && context.lowLife)
    add('flaskLifeRecoveryPct', stats.lifeRecoveryFromFlasksPct);
  // 加鲁汗：感电效果、致盲/阻碍免疫。
  if (stats.shockEffectTakenPct) add('shockEffectTakenPct', stats.shockEffectTakenPct);
  if (stats.cannotBeBlinded) out.blindImmune = 1;
  if (stats.cannotBeMaimed) out.maimImmune = 1;
  // 格鲁斯库尔：近期每受击 1% 额外物理减免封顶 5%，攻击者减攻速。
  if (stats.physicalDamageReductionPerHitTakenRecently)
    add('physicalReduction', Math.min(.05,
      stats.physicalDamageReductionPerHitTakenRecently
        * Math.max(0, Math.floor(context.hitsTakenRecently || 0))));
  if (stats.enemyAttackSpeedReducedPct)
    add('enemyAttackSpeedReducedPct', stats.enemyAttackSpeedReducedPct);
  return out;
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
    enchant: ['手套', '鞋子', '头盔'], requiresOffering: false,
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

// ---- 剧情天赋点（原版 23 点逐任务对位，通节点当时结算） ----
// 单一真相源：引擎发放、预算与路线图弹窗文案共用此表，禁止另抄一份。
// 2026-12-30 用户拍板：通了哪个节点就当时结算，不章末统一发放。
// areaEn 为任务所在区域（本作节点），首通该节点即结算；盗贼全杀 +1
// 单独走 bandit，不在此表。每章点数 [2,2,2,1,2,3,3,3,2,3] 共 23。
export const CAMPAIGN_PASSIVE_QUESTS = freeze([
  { act: 1, areaEn: 'The Flooded Depths', quest: '深渊异客', points: 1 },
  { act: 1, areaEn: 'The Ship Graveyard', quest: '船难水手', points: 1 },
  { act: 2, areaEn: 'The Crypt Level 2', quest: '神圣之基', points: 1 },
  { act: 2, areaEn: 'The Western Forest', quest: '前进之路', points: 1 },
  { act: 3, areaEn: 'The Sewers', quest: '维多里奥的秘密', points: 1 },
  { act: 3, areaEn: 'The Lunaris Temple Level 2', quest: '派蒂的宠物', points: 1 },
  { act: 4, areaEn: 'The Mines Level 2', quest: '不屈之魂', points: 1 },
  { act: 5, areaEn: 'The Control Blocks', quest: '为科学服务', points: 1 },
  { act: 5, areaEn: 'The Reliquary', quest: '奇塔弗的折磨', points: 1 },
  { act: 6, areaEn: 'The Karui Fortress', quest: '战争之父', points: 1 },
  { act: 6, areaEn: "Prisoner's Gate", quest: '裂蹄者', points: 1 },
  { act: 6, areaEn: 'The Wetlands', quest: '傀儡女王', points: 1 },
  { act: 7, areaEn: 'The Ashen Fields', quest: '千面之主', points: 1 },
  { act: 7, areaEn: 'The Dread Thicket', quest: '绝望女王', points: 1 },
  { act: 7, areaEn: 'The Causeway', quest: '奇沙拉之星', points: 1 },
  { act: 8, areaEn: 'The High Gardens', quest: '恐怖倒影', points: 1 },
  { act: 8, areaEn: 'The Quay', quest: '爱已死', points: 1 },
  { act: 8, areaEn: 'The Grain Gate', quest: '宝石军团', points: 1 },
  { act: 9, areaEn: 'The Oasis', quest: '沙漠女王', points: 1 },
  { act: 9, areaEn: 'The Quarry', quest: '统治者', points: 1 },
  { act: 10, areaEn: 'The Control Blocks', quest: '薇伦塔的复仇', points: 1 },
  { act: 10, areaEn: 'The Feeding Trough', quest: '终结饥饿', points: 2 },
]);

// 每章剧情天赋点合计（由上表推导，禁止另抄）。
export const CAMPAIGN_QUEST_PASSIVE_REWARDS = freeze(
  Array.from({ length: 10 }, (_, i) => CAMPAIGN_PASSIVE_QUESTS
    .filter(q => q.act === i + 1).reduce((sum, q) => sum + q.points, 0)));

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
