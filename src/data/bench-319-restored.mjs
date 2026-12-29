// 3.19 及以前存在、后版本整行消失的工艺/隐匿配方补回（用户定版
// 2026-12-28「3.19 以上内容一概不要」）。数据源 pob-mod-data.mjs 为
// 新版 PoB 生成表，这些行已不在表内，故手工维护于此，行格式与
// POB_BENCH_ROWS / POB_VEILED_ROWS 完全一致：
// [sourceId, sideIndex, name, lines, level, group, weightIndex,
//  multiplierIndex, modTags, addsTags, statOrder, types, restrictionFlags]
// bench sourceId 从 733 起连续编号（现有表 1–732；揭露解锁按序号
// 扫描 bench id，中间不能断号）。weightIndex/multiplierIndex 取 1
// （空表）：工艺池按 types 判定部位，不看权重。
//
// 来源（PoE Wiki，2026-12-28 查证）：
// - 药剂充能腰带前缀：3.21.0 起 Elder/Hunter/隐匿/工艺版均不再
//   出现。工艺 Rank1 需求等级 1、(5-6)%；Rank2 需求等级 75、
//   (7-8)%（Modifier:JunMasterChanceToNotConsumeFlaskCharges1/2_）；
//   隐匿版 (9-10)% 仍在生成表内。费用 Rank1 3 玻璃弹珠、
//   Rank2 3 混沌石（crafting-bench EXACT_COSTS）。
// - Gravicius 旧招牌（胸甲前缀）：3.19.0 改为物理转火+电，
//   工艺版 (3-4)%/(5-6)%（等级 72/81），隐匿版 (8-9)%；
//   3.25.0 招牌改为旗帜光环效果（bench:651/652 已剔除）。
// - Korell 旧招牌（头盔前缀）：物理转火，工艺版等级 72 (5-6)%、
//   81 (7-8)%（等级 60 的 (3-4)% 档 3.14.0 已退役，3.19 不存在，
//   不补）；3.25.0 招牌改为战吼增益效果（bench:654/655 已剔除）。
// - 专注时异常持续（头盔后缀）：3.19.0 数值下调后工艺版
//   (41-50)/(51-60)/(61-70)%（等级 60/72/81，旧工艺台表）、
//   隐匿版 (81-90)%；3.22.0 再下调为工艺 (16-20)/(21-25)/(26-30)%、
//   隐匿 (36-40)%（bench:599-601 与旧隐匿行已剔除，隐匿版在此
//   补回 3.19 值）。statOrder 与新版行错开，避免已打造存档词缀的
//   阶级序号被新行挤动。专注类词缀目前整体未结算（与 bench:576
//   起的专注组一致），配方列出但不可打造，标注未结算。
// - 药剂期间魔耗降低（药剂前缀）：3.24.0 起隐匿/工艺版均不再
//   出现；隐匿版 (20-25)% 仍在生成表内，工艺版同值等级 60。
//   本作药剂不走工艺台（药剂词缀独立系统），且无「药剂期间魔耗」
//   结算通道，未结算标注。
// - 活化守卫死亡掉落（胸甲前缀）：3.26.0 移除该工艺选项；
//   需求等级 20（StrMasterItemDropsOnGuardianDeathCrafted）。
//   本作守卫装备无死亡掉落系统，未结算标注，费用 1 混沌石。
export const RESTORED_319_BENCH_ROWS = [
  ['733', 0, 'Upgraded', ['(5-6)% chance for Flasks you use to not consume Charges'], 1,
    'FlaskChanceToNotConsumeCharges', 1, 1, ['flask', 'unveiled_mod'], [], [4270], ['Belt'], []],
  ['734', 0, 'Upgraded', ['(7-8)% chance for Flasks you use to not consume Charges'], 75,
    'FlaskChanceToNotConsumeCharges', 1, 1, ['flask', 'unveiled_mod'], [], [4270], ['Belt'], []],
  ['735', 0, 'Upgraded', ['(3-4)% of Physical Damage from Hits taken as Fire Damage',
    '(3-4)% of Physical Damage from Hits taken as Lightning Damage'], 72,
    'PhysicalDamageTakenAsFireAndLightningPercent', 1, 1,
    ['unveiled_mod', 'physical', 'elemental', 'fire', 'lightning'], [], [2476, 2478], ['Body Armour'], []],
  ['736', 0, 'Upgraded', ['(5-6)% of Physical Damage from Hits taken as Fire Damage',
    '(5-6)% of Physical Damage from Hits taken as Lightning Damage'], 81,
    'PhysicalDamageTakenAsFireAndLightningPercent', 1, 1,
    ['unveiled_mod', 'physical', 'elemental', 'fire', 'lightning'], [], [2476, 2478], ['Body Armour'], []],
  ['737', 0, 'Upgraded', ['(5-6)% of Physical Damage from Hits taken as Fire Damage'], 72,
    'PhysicalDamageTakenAsFirePercent', 1, 1,
    ['unveiled_mod', 'physical', 'elemental', 'fire'], [], [2476], ['Helmet'], []],
  ['738', 0, 'Upgraded', ['(7-8)% of Physical Damage from Hits taken as Fire Damage'], 81,
    'PhysicalDamageTakenAsFirePercent', 1, 1,
    ['unveiled_mod', 'physical', 'elemental', 'fire'], [], [2476], ['Helmet'], []],
  ['739', 1, 'of Craft', ['(41-50)% increased Duration of Ailments you inflict while Focused'], 60,
    'StatusAilmentsYouInflictDurationWhileFocused', 1, 1, ['unveiled_mod', 'ailment'], [], [103840], ['Helmet'], []],
  ['740', 1, 'of Craft', ['(51-60)% increased Duration of Ailments you inflict while Focused'], 72,
    'StatusAilmentsYouInflictDurationWhileFocused', 1, 1, ['unveiled_mod', 'ailment'], [], [103840], ['Helmet'], []],
  ['741', 1, 'of Craft', ['(61-70)% increased Duration of Ailments you inflict while Focused'], 81,
    'StatusAilmentsYouInflictDurationWhileFocused', 1, 1, ['unveiled_mod', 'ailment'], [], [103840], ['Helmet'], []],
  ['742', 0, 'Upgraded', ['(20-25)% reduced Mana Cost of Skills during Effect'], 60,
    'LocalFlaskSkillManaCostDuringFlaskEffect', 1, 1,
    ['flask', 'resource', 'unveiled_mod', 'mana'], [], [1027], ['Flask'], []],
  ['743', 0, 'Eternal', ['Item drops on Death if Equipped by an Animated Guardian'], 20,
    'ItemDropsOnGuardianDeath', 1, 1, [], [], [0], ['Body Armour'], []],
];

// 隐匿池补回行：权重表索引指向生成表的 [[helmet,1000],[default,0]]
// 同款行——此处 weightIndex 必须与生成表一致，注册时由 pob-mods
// 按 weights 字段直给（见 RESTORED_319_VEILED_WEIGHTS）。
export const RESTORED_319_VEILED_ROWS = [
  ['JunMasterVeiledStatusAilmentsYouInflictDurationWhileFocused319', 1, 'of the Order',
    ['(81-90)% increased Duration of Ailments you inflict while Focused'], 60,
    'StatusAilmentsYouInflictDurationWhileFocused', 1, 1, ['unveiled_mod', 'ailment'], [], [103841], null, []],
];
export const RESTORED_319_VEILED_WEIGHTS = {
  JunMasterVeiledStatusAilmentsYouInflictDurationWhileFocused319: [['helmet', 1000], ['default', 0]],
  // 3.21.0 腰带隐匿「药剂不耗充能」被移除、生成表权重清零；
  // 3.19 可揭露，权重按隐匿行常规 1000 补回（工艺版已在上方
  // RESTORED_319_BENCH_ROWS 补回，Elder/Hunter 版旧权重未核到
  // 暂不恢复，见 docs/边界.md 不确定清单）。
  JunMasterVeiledChanceToNotConsumeFlaskCharges: [['belt', 1000], ['default', 0]],
  // 3.29.0 效率版替换后旧「降低魔耗」行权重清零，按新行同
  // 权重 ring/amulet 600 补回。
  JunMasterVeiledManaAndManaCostPercent: [['ring', 600], ['amulet', 600], ['default', 0]],
};
