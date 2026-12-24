// 面向当前单体自动战斗的 PoB 主动技能适配切片。
// 这里只记录能由现有单目标动作表达的来源语义；未支持效果逐项列出，
// PoB 的等级行和常量不会在此复制成运行时伤害数值。
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';

const allWeaponTypes = Object.freeze(['axe', 'mace', 'sword', 'bow', 'wand', 'staff', 'sceptre', 'dagger', 'claw']);
const importedLevels = id => ({
  source: 'GEM_LEVEL_DATA（由 PoB 等级行导入）',
  id,
  metadataId: GEM_LEVEL_DATA[id]?.metadataId ?? null,
  status: GEM_LEVEL_DATA[id] ? 'runtime-imported' : 'source-audited',
});

function ensureImportedDamageRows(id, damageType) {
  const source = GEM_LEVEL_DATA[id];
  if (!source) return;
  const needsHitRows = !(source.min && source.max);
  const needsAddedDamageEffectiveness = !source.addedDamageEffectiveness;
  if (!needsHitRows && !needsAddedDamageEffectiveness) return;
  const minimumStat = `spell_minimum_base_${damageType}_damage`;
  const maximumStat = `spell_maximum_base_${damageType}_damage`;
  const rows = source.levelRows;
  if (!Array.isArray(rows) || rows.length !== source.cap) {
    throw new Error(`PoB 主动宝石缺少完整伤害等级行：${id}`);
  }
  if (needsHitRows) {
    const minimum = rows.map(row => row.statValues?.[minimumStat]);
    const maximum = rows.map(row => row.statValues?.[maximumStat]);
    if ([...minimum, ...maximum].some(value => !Number.isFinite(value))) {
      throw new Error(`PoB 主动宝石伤害类型与等级行不匹配：${id}`);
    }
    source.min = minimum;
    source.max = maximum;
  }

  if (needsAddedDamageEffectiveness) {
    const sourceRows = source.sourceLevelRows;
    if (!Array.isArray(sourceRows) || sourceRows.length !== source.cap) {
      throw new Error(`PoB 主动宝石缺少完整附加伤害效能等级行：${id}`);
    }
    const effectiveness = sourceRows.map(row => row.sourceFields?.damageEffectiveness);
    if (effectiveness.some(value => !Number.isFinite(value))) {
      throw new Error(`PoB 主动宝石缺少逐级附加伤害效能：${id}`);
    }
    source.addedDamageEffectiveness = effectiveness;
  }
}

export const POB_ACTIVE_ADAPTERS = Object.freeze({
  'pob-vaal-fireball': {
    id: 'pob-vaal-fireball',
    name: '瓦尔火球',
    description: '消耗灵魂充能后，螺旋发射火球，按每颗投射物的发射时间结算火焰命中。',
    pob: { effectId: 'VaalFireball', source: 'Skills/act_int.lua', skillTypes: ['Projectile', 'ProjectilesFromUser', 'ProjectileSpiral', 'Spell', 'Damage', 'Area', 'Trappable', 'Totemable', 'Mineable', 'Vaal', 'Fire', 'AreaSpell', 'Multicastable'] },
    tags: ['投射物', '法术', '范围', '瓦尔', '火焰'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.75, source: 'PoB castTime' },
    levelData: importedLevels('pob-vaal-fireball'),
    supportedSourceEffects: ['PoB 火焰基础伤害等级行与逐级伤害效能。', '按来源螺旋投射数与发射时长逐段结算，灵魂消耗、储存次数与防止期由宝石实例结算。'],
    mechanics: { action: 'direct-hit', hit: { damageType: 'fire', damageSource: 'gem-level-data', targetHitsPerCast: 1 } },
    unsupportedMechanics: ['螺旋投射物的空间轨迹、范围覆盖和对其他目标的命中不模拟。'],
  },
  'pob-ice-nova': {
    id: 'pob-ice-nova',
    name: '冰霜新星',
    description: '按来源等级数据对当前目标结算一次冰霜法术命中。',
    pob: { effectId: 'IceNova', source: 'Skills/act_int.lua', skillTypes: ['Spell', 'Damage', 'Area', 'Trappable', 'Totemable', 'Mineable', 'Multicastable', 'Triggerable', 'Cold', 'CanRapidFire', 'AreaSpell', 'Nova'] },
    tags: ['法术', '范围', '冰霜', '新星'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.7, source: 'PoB castTime' },
    levelData: importedLevels('pob-ice-nova'),
    supportedSourceEffects: ['PoB 冰霜基础伤害等级行与伤害效能。', 'PoB base_chance_to_freeze_% 的基础冻结几率。'],
    mechanics: {
      action: 'direct-hit',
      hit: { damageType: 'cold', damageSource: 'gem-level-data', targetHitsPerCast: 1 },
      ailments: [{ type: 'freeze', chancePct: 25, source: 'PoB constantStats.base_chance_to_freeze_%' }],
    },
    unsupportedMechanics: ['新星半径、空间覆盖及对其他目标的命中不模拟。'],
  },
  'pob-ethereal-knives': {
    id: 'pob-ethereal-knives',
    name: '以太之刃',
    description: '按来源等级发射飞刃，每枚分别对当前目标结算物理命中。',
    pob: { effectId: 'EtherealKnives', source: 'Skills/act_dex.lua', skillTypes: ['Spell', 'Damage', 'Projectile', 'ProjectilesFromUser', 'Totemable', 'Trappable', 'Mineable', 'Multicastable', 'Triggerable', 'CanRapidFire', 'Physical'] },
    tags: ['法术', '投射物', '物理'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.6, source: 'PoB castTime' },
    levelData: importedLevels('pob-ethereal-knives'),
    supportedSourceEffects: ['PoB 物理基础伤害等级行与伤害效能。', '按 base_number_of_projectiles 逐枚产生独立命中。'],
    mechanics: {
      action: 'direct-hit',
      hit: { damageType: 'physical', damageSource: 'gem-level-data', targetHitsPerCast: 1 },
    },
    unsupportedMechanics: ['扇形飞刃的空间覆盖不模拟。', '投射物速度、飞行时间与碰撞几何不模拟。'],
  },
  'pob-exsanguinate': {
    id: 'pob-exsanguinate',
    name: '放血术',
    description: '逐束结算物理命中，施加最多三层物理持续伤害。',
    pob: { effectId: 'Exsanguinate', source: 'Skills/act_str.lua', skillTypes: ['Spell', 'Damage', 'Trappable', 'Totemable', 'Mineable', 'Chains', 'Multicastable', 'Triggerable', 'Physical', 'CanRapidFire', 'DamageOverTime', 'Duration'] },
    tags: ['法术', '连锁', '物理', '持续'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.8, source: 'PoB castTime' },
    levelData: importedLevels('pob-exsanguinate'),
    supportedSourceEffects: ['PoB 物理直击等级行。', 'PoB base_physical_damage_to_deal_per_minute 持续伤害等级行、法术伤害加成与最多三层规则。'],
    mechanics: {
      action: 'hit-and-ailment',
      hit: { damageType: 'physical', damageSource: 'gem-level-data', targetHitsPerCast: 1 },
      ailment: { type: 'native-dot', damageType: 'physical', repeatPolicy: 'stacking', maxStacks: 3, baseDurationSeconds: 1, qualityDurationSecondsPerPercent: 0.075, spellDamage: true, damageSource: 'gem-level-data.damageOverTimeStats' },
    },
    unsupportedMechanics: ['向其他敌人的连锁命中不模拟。'],
  },
  'pob-essence-drain': {
    id: 'pob-essence-drain',
    name: '灵魂吸取',
    description: '对当前目标结算一次混沌投射物直击，并施加来源等级数据定义的混沌持续伤害。',
    pob: { effectId: 'EssenceDrain', source: 'Skills/act_int.lua', skillTypes: ['Spell', 'Projectile', 'ProjectilesFromUser', 'Duration', 'Totemable', 'Multicastable', 'DamageOverTime', 'Chaos', 'Damage', 'Triggerable', 'CanRapidFire', 'Area', 'AreaSpell', 'Trappable', 'Mineable'] },
    tags: ['法术', '投射物', '持续', '混沌', '范围'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.7, source: 'PoB castTime' },
    levelData: importedLevels('pob-essence-drain'),
    supportedSourceEffects: ['PoB 混沌直击等级行。', 'PoB base_chaos_damage_to_deal_per_minute 持续伤害等级行与法术伤害加成。'],
    mechanics: {
      action: 'hit-and-ailment',
      hit: { damageType: 'chaos', damageSource: 'gem-level-data', targetHitsPerCast: 1 },
      ailment: { type: 'native-dot', damageType: 'chaos', durationSeconds: 3.8, spellDamage: true, damageSource: 'gem-level-data.damageOverTimeStats' },
    },
    unsupportedMechanics: ['持续伤害带来的生命回复不模拟。', '敌人死亡后的蔓延不模拟。', '投射物飞行时间与碰撞几何不模拟。'],
  },
  'pob-frost-bolt': {
    id: 'pob-frost-bolt',
    name: '冰霜弹',
    description: '对当前目标结算一次冰霜投射物直击，并按来源数据施加基础冻结几率。',
    pob: { effectId: 'FrostBolt', source: 'Skills/act_int.lua', skillTypes: ['Spell', 'Projectile', 'ProjectilesFromUser', 'Damage', 'Trappable', 'Totemable', 'Mineable', 'Multicastable', 'Cold', 'Triggerable', 'CanRapidFire'] },
    tags: ['法术', '投射物', '冰霜'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.75, source: 'PoB castTime' },
    levelData: importedLevels('pob-frost-bolt'),
    supportedSourceEffects: ['PoB 冰霜基础伤害等级行与伤害效能。', 'PoB base_chance_to_freeze_% 的基础冻结几率。'],
    mechanics: {
      action: 'direct-hit',
      hit: { damageType: 'cold', damageSource: 'gem-level-data', targetHitsPerCast: 1 },
      ailments: [{ type: 'freeze', chancePct: 25, source: 'PoB constantStats.base_chance_to_freeze_%' }],
    },
    unsupportedMechanics: ['投射物飞行时间与碰撞几何不模拟。', '穿透后的条件增伤不模拟。', '命中穿透路径上的额外敌人不模拟。'],
  },
  'pob-rolling-magma': {
    id: 'pob-rolling-magma',
    name: '熔岩之球',
    description: '每次落地对当前目标造成火焰命中，弹跳次数随宝石等级与品质变化。',
    pob: { effectId: 'RollingMagma', source: 'Skills/act_int.lua', skillTypes: ['Spell', 'Damage', 'Area', 'Trappable', 'Mineable', 'Totemable', 'Triggerable', 'Fire', 'Projectile', 'ProjectilesFromUser', 'Multicastable', 'Chains', 'CanRapidFire', 'AreaSpell'] },
    tags: ['法术', '范围', '火焰', '投射物', '连锁'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.7, source: 'PoB castTime' },
    levelData: importedLevels('pob-rolling-magma'),
    supportedSourceEffects: ['PoB 火焰基础伤害等级行与伤害效能。', '按 number_of_chains 追加弹跳，首次落地与每次弹跳分别命中。'],
    mechanics: {
      action: 'direct-hit',
      hit: { damageType: 'fire', damageSource: 'gem-level-data', targetHitsPerCast: 1 },
    },
    unsupportedMechanics: ['投射物落点、爆炸半径与碰撞几何按覆盖当前目标处理。'],
  },
  'pob-spark': {
    id: 'pob-spark',
    name: '电球',
    description: '按宝石等级与品质发射电球，每枚对当前目标独立结算闪电命中。',
    pob: { effectId: 'Spark', source: 'Skills/act_int.lua', skillTypes: ['Spell', 'Projectile', 'ProjectilesFromUser', 'Damage', 'Duration', 'Trappable', 'Totemable', 'Mineable', 'Multicastable', 'Triggerable', 'Lightning', 'CanRapidFire'] },
    tags: ['法术', '投射物', '持续', '闪电'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.6, source: 'PoB castTime' },
    levelData: importedLevels('pob-spark'),
    supportedSourceEffects: ['PoB 闪电基础伤害等级行与伤害效能。', '按来源投射物数量逐段结算闪电命中。'],
    mechanics: {
      action: 'direct-hit',
      hit: { damageType: 'lightning', damageSource: 'gem-level-data', targetHitsPerCast: 1 },
    },
    unsupportedMechanics: ['投射物飞行、转向与碰撞几何不模拟。', 'PoB 投射物数量及弹道空间覆盖不模拟。', 'PoB 持续时间与同一目标的重复命中不模拟，每次施放只结算一次直击。'],
  },
  'pob-fire-trap': {
    id: 'pob-fire-trap', name: '火焰陷阱',
    description: '投掷并引爆陷阱，对当前目标结算火焰命中与来源等级燃烧伤害。',
    pob: {effectId: 'FireTrap', source: 'Skills/act_dex.lua', skillTypes: ['Spell','Duration','Damage','Mineable','Area','CausesBurning','Trapped','DamageOverTime','Fire','AreaSpell']},
    tags: ['陷阱','法术','持续','范围','火焰'], allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: {seconds: 1, source: 'PoB castTime'}, levelData: importedLevels('pob-fire-trap'),
    supportedSourceEffects: ['PoB 火焰直击等级行、每分钟基础燃烧伤害及陷阱生命周期。'],
    mechanics: {action:'hit-and-ailment',hit:{damageType:'fire',damageSource:'gem-level-data',targetHitsPerCast:1},ailment:{type:'native-dot',damageType:'fire',durationSeconds:1.75,spellDamage:true,damageSource:'gem-level-data.damageOverTimeStats'}},
    unsupportedMechanics: ['陷阱投掷空间位置和范围覆盖不模拟。'],
  },
  'pob-arc-alt-x': {
    id: 'pob-arc-alt-x',
    name: '奔涌电弧',
    description: '电弧击中当前目标后分裂，逐束结算闪电命中。',
    pob: { effectId: 'ArcAltX', source: 'Skills/act_int.lua', skillTypes: ['Spell', 'Damage', 'Trappable', 'Totemable', 'Mineable', 'Multicastable', 'Triggerable', 'Lightning', 'CanRapidFire', 'ThresholdJewelChaining'] },
    tags: ['法术', '闪电', '分裂'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.6, source: 'PoB castTime' },
    levelData: importedLevels('pob-arc-alt-x'),
    supportedSourceEffects: ['PoB 闪电基础伤害等级行与逐级伤害效能。', '按 projectile_number_to_split 结算初击与后续分裂。'],
    mechanics: { action: 'direct-hit', hit: { damageType: 'lightning', damageSource: 'gem-level-data', targetHitsPerCast: 1 } },
    unsupportedMechanics: ['分裂路径按覆盖当前目标处理。'],
  },
  'pob-ice-spear': {
    id: 'pob-ice-spear',
    name: '冰矛',
    description: '按宝石等级发射冰矛，每枚独立结算冰霜命中。',
    pob: { effectId: 'IceSpear', source: 'Skills/act_int.lua', skillTypes: ['Spell', 'Projectile', 'ProjectilesFromUser', 'Damage', 'Trappable', 'Totemable', 'Mineable', 'Multicastable', 'Triggerable', 'Cold', 'CanRapidFire'] },
    tags: ['法术', '投射物', '冰霜'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.7, source: 'PoB castTime' },
    levelData: importedLevels('pob-ice-spear'),
    supportedSourceEffects: ['PoB 冰霜基础伤害等级行与逐级伤害效能。', '按来源数量逐枚结算冰矛命中，第二形态单独计算暴击加成。'],
    mechanics: {
      action: 'direct-hit',
      hit: { damageType: 'cold', damageSource: 'gem-level-data', targetHitsPerCast: 1 },
    },
    unsupportedMechanics: ['PoB 每次施放的两个投射物数量、散射方向、飞行时间与穿透不模拟，每次施放只结算一次命中。', 'PoB 基础 7.5% 暴击几率、第二形态的 +600% 暴击几率、逐级暴击伤害加成与每点品质 +2% 暴击伤害不模拟。', '第二形态的 +300% 投射物速度不模拟。'],
  },
  'pob-unearth': {
    id: 'pob-unearth',
    name: '亵渎之矛',
    description: '按来源等级数据，对当前目标结算一次物理投射物直击。',
    pob: { effectId: 'Unearth', source: 'Skills/act_dex.lua', skillTypes: ['Spell', 'Projectile', 'ProjectilesFromUser', 'Totemable', 'Mineable', 'Trappable', 'Triggerable', 'Damage', 'Multicastable', 'CanRapidFire', 'Area', 'AreaSpell', 'Physical', 'CreatesCorpse'] },
    tags: ['法术', '投射物', '范围', '物理'],
    // PoB does not declare weaponTypes or a required-weapon skill type here.
    // Class weapon permissions remain enforced by the normal equipment path.
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.3, source: 'PoB castTime' },
    levelData: importedLevels('pob-unearth'),
    supportedSourceEffects: ['PoB 物理基础伤害等级行与伤害效能。', '每次施放对当前目标的一次投射物直击。'],
    mechanics: {
      action: 'direct-hit',
      hit: { damageType: 'physical', damageSource: 'gem-level-data', targetHitsPerCast: 1 },
    },
    unsupportedMechanics: ['PoB 穿透投射物后续命中的其他敌人不模拟。', 'PoB 创建尸体与尸体等级不进入当前单目标伤害结算。', '投射物飞行时间、落点与碰撞几何不模拟。'],
  },
  'pob-vaal-ice-nova': {
    id: 'pob-vaal-ice-nova',
    name: '瓦尔冰霜新星',
    description: '消耗宝石实例的灵魂充能后，对当前目标结算一次来源等级冰霜命中。',
    pob: { effectId: 'VaalIceNova', source: 'Skills/act_int.lua', skillTypes: ['Spell', 'Damage', 'Area', 'Trappable', 'Totemable', 'Mineable', 'Vaal', 'Cold', 'AreaSpell', 'Nova', 'Multicastable'] },
    tags: ['法术', '范围', '瓦尔', '冰霜', '新星'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.7, source: 'PoB castTime' },
    levelData: importedLevels('pob-vaal-ice-nova'),
    supportedSourceEffects: ['PoB 冰霜基础伤害等级行与伤害效能。', '灵魂费用、储存次数与防止期由 Vaal runtime 逐宝石实例结算。'],
    mechanics: { action: 'direct-hit', hit: { damageType: 'cold', damageSource: 'gem-level-data', targetHitsPerCast: 1 } },
    unsupportedMechanics: ['新星空间覆盖及对其他目标的命中不模拟。'],
  },
  'pob-ice-nova-alt-x': {
    id: 'pob-ice-nova-alt-x',
    name: '冰霜弹之冰霜新星',
    description: '冰霜新星命中当前目标，借冰霜弹施放时按来源条件提高伤害。',
    pob: { effectId: 'IceNovaAltX', source: 'Skills/act_int.lua', skillTypes: ['Spell', 'Damage', 'Area', 'Trappable', 'Totemable', 'Mineable', 'Multicastable', 'Triggerable', 'Cold', 'CanRapidFire', 'AreaSpell', 'Nova'] },
    tags: ['法术', '范围', '冰霜', '新星', '投射物联动'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.7, source: 'PoB castTime' },
    levelData: importedLevels('pob-ice-nova-alt-x'),
    supportedSourceEffects: ['PoB 冰霜伤害等级行与逐级伤害效能。', '单目标假设冰霜弹已命中，应用来源 50% more 条件伤害。'],
    mechanics: { action: 'direct-hit', hit: { damageType: 'cold', damageSource: 'gem-level-data', targetHitsPerCast: 1, moreMultiplier: 1.5 }, ailments: [{ type: 'freeze', chancePct: 25, source: 'PoB constantStats.base_chance_to_freeze_%' }] },
    unsupportedMechanics: ['冰霜弹部署与空间覆盖不模拟；单遭遇目标固定按处于冰霜弹上处理。'],
  },
  'pob-ice-nova-alt-y': {
    id: 'pob-ice-nova-alt-y',
    name: '深冻冰霜新星',
    description: '按来源等级数据对当前目标结算一次冰霜法术命中。',
    pob: { effectId: 'IceNovaAltY', source: 'Skills/act_int.lua', skillTypes: ['Spell', 'Damage', 'Area', 'Trappable', 'Totemable', 'Mineable', 'Multicastable', 'Triggerable', 'Cold', 'CanRapidFire', 'AreaSpell', 'Nova'] },
    tags: ['法术', '范围', '冰霜', '新星'],
    allowedWeaponTypes: [...allWeaponTypes],
    actionInterval: { seconds: 0.7, source: 'PoB castTime' },
    levelData: importedLevels('pob-ice-nova-alt-y'),
    supportedSourceEffects: ['PoB 冰霜基础伤害等级行与伤害效能。', '当前目标每次施放一次直击。'],
    mechanics: {
      action: 'direct-hit',
      hit: { damageType: 'cold', damageSource: 'gem-level-data', targetHitsPerCast: 1 },
    },
    unsupportedMechanics: ['新星的空间覆盖及对其他目标的命中不模拟。', 'PoB 冻结阈值强化（ice_nova_freeze_as_though_damage_+%_final）不模拟。'],
  },
});

ensureImportedDamageRows('pob-vaal-fireball', POB_ACTIVE_ADAPTERS['pob-vaal-fireball'].mechanics.hit.damageType);
ensureImportedDamageRows('pob-unearth', POB_ACTIVE_ADAPTERS['pob-unearth'].mechanics.hit.damageType);
ensureImportedDamageRows('pob-ice-nova-alt-y', POB_ACTIVE_ADAPTERS['pob-ice-nova-alt-y'].mechanics.hit.damageType);
ensureImportedDamageRows('pob-ice-nova-alt-x', POB_ACTIVE_ADAPTERS['pob-ice-nova-alt-x'].mechanics.hit.damageType);
ensureImportedDamageRows('pob-vaal-ice-nova', POB_ACTIVE_ADAPTERS['pob-vaal-ice-nova'].mechanics.hit.damageType);
ensureImportedDamageRows('pob-spark', POB_ACTIVE_ADAPTERS['pob-spark'].mechanics.hit.damageType);
ensureImportedDamageRows('pob-arc-alt-x', POB_ACTIVE_ADAPTERS['pob-arc-alt-x'].mechanics.hit.damageType);
ensureImportedDamageRows('pob-ice-spear', POB_ACTIVE_ADAPTERS['pob-ice-spear'].mechanics.hit.damageType);

// The catalogue cards describe one base hit. The encounter registry resolves
// projectile counts, repetitions, DoT and conditional stages at the equipped level.
export {POB_ACTIVE_DAMAGE_REGISTRY, pobActiveEncounter} from './pob-active-damage.mjs';

ensureImportedDamageRows('pob-fire-trap', POB_ACTIVE_ADAPTERS['pob-fire-trap'].mechanics.hit.damageType);
