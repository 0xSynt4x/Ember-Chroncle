import { POB_ACTIVE_GEMS } from '../data/pob-active-gem-catalog.mjs';
import { GEM_LEVEL_DATA } from '../data/gem-level-data.mjs';
import {pobDamageEffectiveness} from './gem-source.mjs';

const rowPath = statId => 'levelRows[level - 1].statValues[' + JSON.stringify(statId) + ']';
const constantPath = statId => 'constantStats[' + JSON.stringify(statId) + ']';
const sourceSkillStatPath = statId => 'sourceSkillDefinition.stats[' + JSON.stringify(statId) + ']';
const reservationPath = field => 'levelRows[level - 1].' + field;
const percent = (statId, targetStatsField) => ({ statId, sourcePath: rowPath(statId), unit: 'percentage-points', scale: 0.01, targetStatsField });
const flat = (statId, targetStatsField, unit = 'flat') => ({ statId, sourcePath: rowPath(statId), unit, scale: 1, targetStatsField });
const sourceFlag = (statId, targetStatsField) => ({ statId, sourcePath: sourceSkillStatPath(statId), unit: 'boolean-source-flag', scale: 1, targetStatsField });
const unsupported = (statId, reason, sourcePath = rowPath(statId)) => ({ statId, sourcePath, reason });
const unsupportedConstant = (statId, reason) => unsupported(statId, reason, constantPath(statId));
const sourceMissing = (mechanicId, reason, sourcePath = 'source mechanic not represented in GEM_LEVEL_DATA') => ({ mechanicId, sourceStatus: 'sourceMissing', sourcePath, reason });
const reservationRule = (statId, sourcePath, unit, scale = 1, behavior = null) => ({
  statId, sourcePath, unit, scale, ...(behavior ? {behavior} : {}),
});
const radius = unsupported('active_skill_base_radius_+', '光环距离和范围覆盖不进入单体模型；不推断远距离目标是否受影响。');
const noHitMarker = unsupported('base_deal_no_damage', '这是技能不造成命中的源标记，不是可写入角色 stats 的增益值。', 'source skill marker (no numeric level row)');

const reservationEffectRules = [
  reservationRule('manaReservationPercent', reservationPath('manaReservationPercent'), 'percentage-points', 0.01),
  reservationRule('lifeReservationPercent', reservationPath('lifeReservationPercent'), 'percentage-points', 0.01),
  reservationRule('manaReservationFlat', reservationPath('manaReservationFlat'), 'flat-mana'),
  reservationRule('lifeReservationFlat', reservationPath('lifeReservationFlat'), 'flat-life'),
];

const mineDuration = {
  statId:'base_mine_duration', sourcePath:constantPath('base_mine_duration'),
  unit:'milliseconds', scale:.001, targetStatsField:'mineDuration',
};
const detonationDelay = {
  statId:'base_mine_detonation_time_ms', sourcePath:constantPath('base_mine_detonation_time_ms'),
  unit:'milliseconds', scale:.001, targetStatsField:'detonationDelay',
};
const mineProjectile = 'base_number_of_projectiles';
const mineCrit = 'cold_projectile_mine_enemy_critical_strike_chance_+%_against_self';
const mineFireExposure = 'pyroclast_mine_aura_fire_exposure_%_to_apply';
const mineDamageTaken = 'lightning_explosion_mine_aura_damage_taken_+%';
const qualityPath = statId => 'qualityStats[' + JSON.stringify(statId) + ']';

function damagingMine(id, name, damageType, auraStat, auraField) {
  const data = GEM_LEVEL_DATA[id];
  const aura = {...percent(auraStat, auraField), sourcePath:constantPath(auraStat)};
  // Fire exposure settles as a positive magnitude; the alt source
  // constant is stored negative (-25) unlike the fixed 3.19 value.
  if (auraField === 'fireExposure'
      && Number.isFinite(data.constantStats?.[auraStat])
      && data.constantStats[auraStat] < 0) aura.scale = -0.01;
  if (data.qualityStats?.[auraStat]) aura.qualityPath = qualityPath(auraStat);
  const deploymentEffectRules = [mineDuration, detonationDelay];
  const unsupportedMechanics = [];
  if (Number.isFinite(data.constantStats?.[auraStat])) deploymentEffectRules.push(aura);
  // Ordinary Pyroclast has no exposure constant in 3.19; its aura is
  // the per-mine added-fire-taken level rows handled below.
  const isCold = damageType === 'cold';
  const isFire = damageType === 'fire';
  if (isCold || isFire) {
    // 3.19 mines list additional projectiles (total = 1 + additional);
    // transfigured variants kept from newer data list the total directly.
    const projectileStat = Number.isFinite(data.constantStats?.[mineProjectile])
      ? mineProjectile : 'number_of_additional_projectiles';
    const projectiles = {...flat(projectileStat, 'projectiles'), sourcePath:constantPath(projectileStat),
      ...(projectileStat === mineProjectile ? {} : {offset:1})};
    if (data.qualityStats?.[projectileStat]) projectiles.qualityPath = qualityPath(projectileStat);
    deploymentEffectRules.push(projectiles);
  }
  if (isCold) {
    unsupportedMechanics.push(
      unsupportedConstant('projectile_speed_variation_+%', '单遭遇将所有投射物分段分配给当前敌人，省略飞行距离差异。'),
      unsupportedConstant('skill_visual_scale_+%', '视觉缩放只影响外观。'),
    );
    if (data.qualityStats?.['aura_effect_+%']) {
      const path = qualityPath('aura_effect_+%');
      deploymentEffectRules.push({...percent('aura_effect_+%', 'mineAuraEffect'), sourcePath:path, qualityPath:path, qualityOnly:true});
    }
  }
  if (damageType === 'lightning') {
    unsupportedMechanics.push(radius);
    if (data.levelRows?.[0]?.statValues?.['lightning_ailment_effect_+%'] !== undefined)
      unsupportedMechanics.push(unsupported('lightning_ailment_effect_+%','风暴爆破地雷光环的闪电异常效果没有按地雷数结算的通道，未结算。'));
    if (data.constantStats?.['base_chance_to_shock_%'] !== undefined)
      unsupportedMechanics.push(unsupportedConstant('base_chance_to_shock_%','地雷命中感电几率没有接入地雷命中结算，未结算。'));
  }
  // Pyroclast Mine aura (3.19): enemies take added fire damage per
  // armed mine, capped. Settled through the added-fire-taken
  // channel (2026-12-31 decision), not fire exposure.
  for (const [statId, field] of [
    ['mortar_barrage_mine_minimum_added_fire_damage_taken', 'addedFireTakenMin'],
    ['mortar_barrage_mine_maximum_added_fire_damage_taken', 'addedFireTakenMax'],
    ['mortar_barrage_mine_minimum_added_fire_damage_taken_limit', 'addedFireTakenLimitMin'],
    ['mortar_barrage_mine_maximum_added_fire_damage_taken_limit', 'addedFireTakenLimitMax']]) {
    if (data.levelRows?.[0]?.statValues?.[statId] !== undefined)
      deploymentEffectRules.push(flat(statId, field));
  }
  const sequenceFlag = data.sourceSkillDefinition.stats.find(stat => /^display_additional_projectile_per_\d+_mines_in_detonation_sequence$/.test(stat));
  const priorMinesPerProjectile = sequenceFlag ? Number(sequenceFlag.split('_')[4]) : null;
  const description = {
    cold:'每枚地雷提高敌人被暴击的几率，引爆后按投射物数量逐段命中。',
    fire:id === 'pob-pyroclast-mine'
      ? '每枚地雷使敌人承受附加火焰伤害（有上限），引爆后先造成范围伤害，再逐枚结算火焰投射物。'
      : '地雷使敌人受到火焰暴露，引爆后先造成范围伤害，再逐枚结算火焰投射物。',
    lightning:'每枚地雷提高敌人承受的伤害，引爆时造成闪电伤害。',
  }[damageType];
  return {
    id, name, description, supportedEffectRules:[], deploymentEffectRules, unsupportedMechanics,
    mine:Object.freeze({damageType, initialExplosion:isFire, sequenceFlag, priorMinesPerProjectile}),
    hitEffectRules:['minimum', 'maximum'].map(bound => flat('spell_' + bound + '_base_' + damageType + '_damage', bound)),
  };
}

const persistentQualityFields = {
  // Purity quality is aura area in the source data, not resistance.
  'pob-blood-and-sand':{'base_cooldown_speed_+%':'stanceCooldownRecovery'},
  'pob-flesh-and-stone':{'base_cooldown_speed_+%':'stanceCooldownRecovery'},
  'pob-arctic-armour':{'skill_effect_duration_+%':'arcticDurationPct'},
  'pob-petrified-blood':{'petrified_blood_%_prevented_life_loss_to_lose_over_time':'delayedLifeLossPct'},
  // Herald quality is increased damage of its element (0.75%/point),
  // not aura area; it joins the increased pool for that element.
  'pob-herald-of-ash':{'herald_of_ash_fire_damage_+%':'firePct'},
  'pob-herald-of-ice':{'herald_of_ice_cold_damage_+%':'coldPct'},
  'pob-herald-of-thunder':{'herald_of_thunder_lightning_damage_+%':'lightningPct'},
  // Tempest Shield quality is shock chance for the block-triggered
  // bolt (1%/point), settled on the trigger hit in the engine.
  'pob-tempest-shield':{'base_chance_to_shock_%':'tempestShockChance'},
};

const constantPercent = (statId, field) => ({...percent(statId, field), sourcePath:constantPath(statId)});
const durationSeconds = (statId, field, sourcePath = rowPath(statId)) => ({
  statId, sourcePath, targetStatsField:field, unit:'milliseconds', scale:.001,
});
const stanceRecovery = percent('base_cooldown_speed_+%', 'stanceCooldownRecovery');

const definitions = [
  { id: 'pob-haste', name: '迅捷', description: '攻击速度、施法速度与移动速度提高。', supportedEffectRules: [percent('attack_speed_+%_granted_from_skill', 'attackSpeed'), percent('cast_speed_+%_granted_from_skill', 'castSpeed'), percent('base_movement_velocity_+%', 'movementSpeed')], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-purity-of-elements', name: '元素净化', description: '提高全元素抗性。免疫异常状态不在本规则内。', supportedEffectRules: [percent('base_resist_all_elements_%', 'resistance')], unsupportedMechanics: [radius, noHitMarker, unsupported('immune_to_status_ailments', '免疫异常状态是二元防护机制，本作当前 stats/战斗结算没有对应字段。', 'source skill property (binary; no numeric level row)')] },
  { id: 'pob-vitality', name: '活力', description: '增加每秒固定生命回复。', supportedEffectRules: [{ statId: 'base_life_regeneration_rate_per_minute', sourcePath: rowPath('base_life_regeneration_rate_per_minute'), unit: 'life-per-minute', scale: 1 / 60, targetStatsField: 'regen' }], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-discipline', name: '纪律', description: '增加最大能量护盾和能量护盾充能速度（友军份额未结算）。', supportedEffectRules: [flat('base_maximum_energy_shield', 'energyShield'), { statId: 'energy_shield_recharge_rate_+%', sourcePath: constantPath('energy_shield_recharge_rate_+%'), unit: 'percentage-points', scale: 0.01, targetStatsField: 'energyShieldRechargePct' }], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-grace', name: '优雅', description: '增加闪避值，闪避值总增。', supportedEffectRules: [percent('grace_aura_evasion_rating_+%_final', 'evasionMorePct'), flat('base_evasion_rating', 'evasionRating')], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-determination', name: '坚定', description: '你和附近友军获得固定护甲，护甲总增。', supportedEffectRules: [percent('determination_aura_armour_+%_final', 'armorMorePct'), flat('base_physical_damage_reduction_rating', 'armor')], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-anger', name: '愤怒', description: '增加攻击和法术附加火焰伤害；源数据攻击与法术数值相同，合并写入共享火焰附加伤害字段一次。', supportedEffectRules: [
    { ...flat('attack_minimum_added_fire_damage', 'fireMin', 'added-fire-damage'), mergeMode: 'equal-source-coalesce' },
    { ...flat('attack_maximum_added_fire_damage', 'fireMax', 'added-fire-damage'), mergeMode: 'equal-source-coalesce' },
    { ...flat('spell_minimum_added_fire_damage', 'fireMin', 'added-fire-damage'), mergeMode: 'equal-source-coalesce' },
    { ...flat('spell_maximum_added_fire_damage', 'fireMax', 'added-fire-damage'), mergeMode: 'equal-source-coalesce' },
  ], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-herald-of-ash', name: '灰烬之捷', description: '攻击获得物理伤害额外火焰伤害；击杀后的溢出燃烧不在单目标遭遇中传播。', supportedEffectRules: [constantPercent('physical_damage_%_to_add_as_fire', 'extraPhysFire'), percent('herald_of_ash_spell_fire_damage_+%_final', 'spellFireMorePct')], unsupportedMechanics: [ unsupported('herald_of_ash_burning_damage_+%_final', '溢出燃烧只在敌人被击败后作用于其他敌人；单目标遭遇没有后续目标。'), unsupportedConstant('base_skill_effect_duration', '溢出燃烧的持续时间没有单目标持续效果时间轴。'), unsupportedConstant('herald_of_ash_burning_%_overkill_damage_per_minute', '溢出燃烧只在击杀后作用于其他目标；单目标遭遇没有可分配的后续目标。'), radius, noHitMarker] },
  { id: 'pob-herald-of-ice', name: '冰霜之捷', description: '按技能类型增加攻击和法术的冰霜附加伤害；击杀碎裂的范围爆炸不在单目标遭遇中传播。', supportedEffectRules: [
    flat('attack_minimum_added_cold_damage', 'attackColdMin', 'added-cold-damage'),
    flat('attack_maximum_added_cold_damage', 'attackColdMax', 'added-cold-damage'),
    flat('spell_minimum_added_cold_damage', 'spellColdMin', 'added-cold-damage'),
    flat('spell_maximum_added_cold_damage', 'spellColdMax', 'added-cold-damage'),
  ], unsupportedMechanics: [unsupported('secondary_minimum_base_cold_damage', '击杀碎裂产生的次级范围命中需要另一目标；单目标遭遇没有可分配的次级目标。'), unsupported('secondary_maximum_base_cold_damage', '击杀碎裂产生的次级范围命中需要另一目标；单目标遭遇没有可分配的次级目标。'), unsupportedConstant('skill_override_pvp_scaling_time_ms', '这是 PvP 伤害缩放时间常量，当前单遭遇引擎没有 PvP 时间轴。'), unsupportedConstant('active_skill_base_area_of_effect_radius', '冰霜碎裂的范围半径需要空间目标判断，当前单目标模型不维护距离。'), radius, noHitMarker] },
  { id: 'pob-herald-of-thunder', name: '雷霆之捷', description: '按技能类型增加攻击和法术的闪电附加伤害；击杀后的风暴攻击没有其他目标。', supportedEffectRules: [
    flat('attack_minimum_added_lightning_damage', 'attackLightningMin', 'added-lightning-damage'),
    flat('attack_maximum_added_lightning_damage', 'attackLightningMax', 'added-lightning-damage'),
    flat('spell_minimum_added_lightning_damage', 'spellLightningMin', 'added-lightning-damage'),
    flat('spell_maximum_added_lightning_damage', 'spellLightningMax', 'added-lightning-damage'),
  ], unsupportedMechanics: [unsupported('secondary_minimum_base_lightning_damage', '击杀后风暴的次级范围命中需要另一目标；单目标遭遇没有后续目标。'), unsupported('secondary_maximum_base_lightning_damage', '击杀后风暴的次级范围命中需要另一目标；单目标遭遇没有后续目标。'), unsupportedConstant('base_skill_effect_duration', '击杀后的风暴持续时间没有单目标持续效果时间轴。'), unsupportedConstant('herald_of_thunder_bolt_base_frequency', '击杀后的风暴攻击频率需要额外目标和触发调度。'), radius, noHitMarker] },
  { id: 'pob-hatred', name: '憎恨', description: '根据物理伤害额外获得冰霜伤害，冰霜伤害总增；这是额外获得，不会移除物理伤害。', supportedEffectRules: [percent('physical_damage_%_to_add_as_cold', 'extraPhysCold'), percent('hatred_aura_cold_damage_+%_final', 'coldMorePct')], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-wrath', name: '雷霆', description: '攻击附加闪电伤害，法术闪电伤害总增。', supportedEffectRules: [flat('attack_minimum_added_lightning_damage', 'attackLightningMin', 'added-lightning-damage'), flat('attack_maximum_added_lightning_damage', 'attackLightningMax', 'added-lightning-damage'), percent('wrath_aura_spell_lightning_damage_+%_final', 'spellLightningMorePct')], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-clarity', name: '清晰', description: '增加每秒固定魔力回复（友军无魔力模型，友军份额未结算）。', supportedEffectRules: [{ statId: 'base_mana_regeneration_rate_per_minute', sourcePath: rowPath('base_mana_regeneration_rate_per_minute'), unit: 'mana-per-minute', scale: 1 / 60, targetStatsField: 'bonusManaRegen' }], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-purity-of-fire', name: '火焰净化', description: '提高火焰抗性与最大火焰抗性。', supportedEffectRules: [percent('base_fire_damage_resistance_%', 'fireResistance'), percent('base_maximum_fire_damage_resistance_%', 'maxFireResistance')], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-purity-of-ice', name: '冰霜净化', description: '提高冰霜抗性与最大冰霜抗性。', supportedEffectRules: [percent('base_cold_damage_resistance_%', 'coldResistance'), percent('base_maximum_cold_damage_resistance_%', 'maxColdResistance')], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-purity-of-lightning', name: '闪电净化', description: '提高闪电抗性与最大闪电抗性。', supportedEffectRules: [percent('base_lightning_damage_resistance_%', 'lightningResistance'), percent('base_maximum_lightning_damage_resistance_%', 'maxLightningResistance')], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-precision', name: '精准', description: '增加命中值和暴击几率提高。', supportedEffectRules: [flat('accuracy_rating', 'accuracy'), percent('critical_strike_chance_+%', 'critChancePct')], unsupportedMechanics: [radius, noHitMarker] },
  { id: 'pob-malevolence', name: '恶意', description: '持续伤害总增，提高技能效果持续时间（友军持续时间份额未结算）；光环覆盖范围仍受单目标模型限制。', supportedEffectRules: [percent('delirium_aura_damage_over_time_+%_final', 'dotMorePct'), percent('delirium_skill_effect_duration_+%', 'skillDurationPct')], unsupportedMechanics: [unsupported('delirium_skill_effect_duration_+%', '此字段已接入现有技能持续时间结算；部署实体、地面效果和状态切换仍需要独立生命周期时间轴，当前运行层未建模。'), radius, noHitMarker] },
  { id: 'pob-zealotry', name: '热情', description: '法术伤害总增，提高法术暴击几率；命中稀有或传奇敌人时有 10% 几率生成奉献地面（玩家回血，慷慨辅助时不作用于玩家）。', supportedEffectRules: [percent('spell_damage_aura_spell_damage_+%_final', 'spellMorePct'), percent('spell_critical_strike_chance_+%', 'spellCritChancePct')], hitEffectRules: [constantPercent('create_consecrated_ground_on_hit_%_vs_rare_or_unique_enemy', 'zealotryConsecratedChance')], unsupportedMechanics: [radius, noHitMarker] },

  { id: 'pob-tempest-shield', name: '暴风之盾', description: '装备盾牌时提高法术格挡并免疫感电；格挡时对攻击者触发闪电法术并连锁一次。', supportedEffectRules: [
    percent('shield_spell_block_%', 'spellBlock'),
    sourceFlag('skill_display_buff_grants_shock_immunity', 'shockImmune'),
  ], hitEffectRules: [
    // Block-triggered bolt (engine tempestShieldTrigger): base
    // lightning by gem level row, +1 chain into the pack.
    flat('spell_minimum_base_lightning_damage', 'minimum'),
    flat('spell_maximum_base_lightning_damage', 'maximum'),
    {...flat('number_of_chains', 'chains'), sourcePath:constantPath('number_of_chains')},
  ], unsupportedMechanics: [
    unsupportedConstant('skill_override_pvp_scaling_time_ms', '这是 PvP 伤害缩放时间常量，当前单遭遇引擎没有 PvP 时间轴。'),
  ], sourceMissingMechanics: [], equipmentRequirement: 'shield' },
  { id: 'pob-mana-infused-staff', name: '魔力灌注长杖', description: '装备长杖时提高格挡，并按最大魔力附加闪电伤害；其 30% 保留不受保留效率影响。', supportedEffectRules: [percent('active_skill_buff_block_chance_+%_final_to_grant', 'block'), percent('skill_has_added_lightning_damage_equal_to_%_of_maximum_mana', 'lightningDamageFromMaxManaPct')], unsupportedMechanics: [
    unsupportedConstant('active_skill_always_reserves_unmodifiable_X%_of_mana', '该常量由 reservationEffectRules 消费为不可修改的百分比保留，不作为角色 stats 直接相加。'),
    unsupportedConstant('active_skill_buff_mana_cost_+%_final_to_grant', '这是技能自身 buff 费用修正，当前持续技能保留层没有独立的 buff 费用结算。'),
    unsupportedConstant('mana_infused_staff_base_trigger_interval_ms', '长杖 buff 的触发间隔属于独立调度，当前单遭遇引擎没有该触发器。'),
    unsupportedConstant('base_skill_effect_duration', 'buff 持续时间没有通用持续效果时间轴，不能写入角色 stats。'),
  ], sourceMissingMechanics: [sourceMissing('mana_infused_staff_trigger_schedule', 'PoB 提供触发间隔常量，但当前运行层没有长杖 buff 的触发和持续状态调度。')], reservationEffectRules: [
    reservationRule('active_skill_always_reserves_unmodifiable_X%_of_mana', constantPath('active_skill_always_reserves_unmodifiable_X%_of_mana'), 'percentage-points', 0.01, 'manaPctUnmodifiable'),
  ], equipmentRequirement: 'staff' },
  damagingMine('pob-icicle-mine', '冰锥地雷', 'cold', mineCrit, 'enemyCritChancePct'),
  damagingMine('pob-icicle-mine-alt-x', '扇射之冰锥地雷', 'cold', mineCrit, 'enemyCritChancePct'),
  damagingMine('pob-icicle-mine-alt-y', '破坏之冰锥地雷', 'cold', mineCrit, 'enemyCritChancePct'),
  { id: 'pob-arctic-armour', name: '极地装甲', description: '免疫冰冻，静止时减少物理和火焰击中伤害，受击时冰缓攻击者；冰缓地面常驻，敌人恒受 10% 冰缓（地面常驻拍板）。', supportedEffectRules: [
    sourceFlag('base_immune_to_freeze', 'freezeAvoidance'),
    percent('new_arctic_armour_physical_damage_taken_when_hit_+%_final', 'arcticPhysicalHitTaken'),
    percent('new_arctic_armour_fire_damage_taken_when_hit_+%_final', 'arcticFireHitTaken'),
    durationSeconds('base_skill_effect_duration', 'arcticGroundDuration'),
    durationSeconds('arctic_armour_chill_when_hit_duration', 'arcticChillDuration', constantPath('arctic_armour_chill_when_hit_duration')),
  ], unsupportedMechanics: [unsupportedConstant('ground_ice_art_variation', '冰缓地面的外观变体只影响视觉。')] },
  damagingMine('pob-pyroclast-mine', '火山地雷', 'fire', mineFireExposure, 'fireExposure'),
  damagingMine('pob-pyroclast-mine-alt-x', '破坏之火山地雷', 'fire', mineFireExposure, 'fireExposure'),
  { id: 'pob-blood-and-sand', name: '血与沙', stance:true, description: '血姿态增强近战范围伤害并缩小范围，沙姿态扩大近战范围并降低范围伤害。', supportedEffectRules: [
    stanceRecovery,
    percent('blood_sand_stance_melee_skills_area_damage_+%_final_in_blood_stance', 'bloodMeleeAreaDamage'),
    percent('blood_sand_stance_melee_skills_area_of_effect_+%_final_in_sand_stance', 'sandMeleeAreaSize'),
    constantPercent('blood_sand_stance_melee_skills_area_of_effect_+%_final_in_blood_stance', 'bloodMeleeAreaSize'),
    constantPercent('blood_sand_stance_melee_skills_area_damage_+%_final_in_sand_stance', 'sandMeleeAreaDamage'),
  ], unsupportedMechanics: [noHitMarker] },
  { id: 'pob-flesh-and-stone', name: '血肉与岩石', stance:true, description: '血姿态残废附近敌人并使其承受更多物理击中伤害；沙姿态致盲附近敌人，且承受非附近敌人攻击伤害总减（怪群近远成员同时结算，地面常驻拍板）。', supportedEffectRules: [
    stanceRecovery,
    percent('support_maimed_enemies_physical_damage_taken_+%', 'bloodPhysicalHitTaken'),
    percent('attack_damage_taken_+%_final_from_enemies_unaffected_by_sand_armour', 'sandAttackHitTaken'),
  ], unsupportedMechanics: [
    unsupportedConstant('active_skill_base_area_of_effect_radius', '单遭遇按近身范围结算，省略按距离衰减。'),
    unsupportedConstant('active_skill_area_of_effect_description_mode', '范围描述模式只影响说明。'),
    unsupportedConstant('blind_art_variation', '致盲外观变体只影响视觉；沙姿态致盲本身已结算。'),
  ] },
  { id: 'pob-pride', name: '骄傲', description: '保留魔力并使敌人承受的物理伤害随遭遇时间递增。', supportedEffectRules: [
    percent('physical_damage_aura_nearby_enemies_physical_damage_taken_+%', 'enemyPhysicalDamageTakenPct'),
    percent('physical_damage_aura_nearby_enemies_physical_damage_taken_+%_max', 'enemyPhysicalDamageTakenMaxPct'),
  ], unsupportedMechanics: [
    unsupported('active_skill_base_radius_+', '骄傲的覆盖半径需要敌方 aura 空间判断，当前单目标模型不维护距离。'),
  ] },
  damagingMine('pob-stormblast-mine', '风暴爆破地雷', 'lightning', mineDamageTaken, 'enemyDamageTakenPct'),
  { id: 'pob-spellslinger', name: '法术投射', description: '每个连接法术保留 20% 魔力，法杖攻击触发，独立 0.6 秒冷却，伤害降低。', supportedEffectRules: [], unsupportedMechanics: [noHitMarker], sourceMissingMechanics: [] },
  { id: 'pob-petrified-blood', name: '石化之血', description: '半血以下的部分击中生命损失延后 4 秒分摊。非药剂回复上限为半血，高于半血时技能额外消耗生命。', supportedEffectRules: [
    percent('petrified_blood_%_prevented_life_loss_to_lose_over_time', 'delayedLifeLossPct'),
    constantPercent('petrified_blood_%_life_loss_below_half_from_hit_to_prevent', 'preventedBelowHalf'),
    constantPercent('skill_grants_life_cost_%_mana_cost_while_not_on_low_life', 'manaCostAsLifeCost'),
    sourceFlag('cannot_recover_above_low_life_except_flasks', 'petrifiedLifeCap'),
  ], unsupportedMechanics: [] },
  { id: 'pob-automation', name: '自动化', description: '连接的瞬发法术冷却结束自动触发，消耗 150% 倍率，冷却回复降低。', supportedEffectRules: [], unsupportedMechanics: [noHitMarker], sourceMissingMechanics: [] },
  { id: 'pob-autoexertion', name: '自动威吓', description: '每个连接战吼保留 20% 魔力，冷却结束自动触发，只增幅不给增益与充能。', supportedEffectRules: [], unsupportedMechanics: [noHitMarker], sourceMissingMechanics: [] },
];

const catalogById = new Map(POB_ACTIVE_GEMS.map(gem => [gem.id, gem]));
const persistentDefinitions = definitions.map(definition => {
  const gem = catalogById.get(definition.id);
  const levelData = GEM_LEVEL_DATA[definition.id];
  if (!gem || gem.category !== 'persistent' || !levelData) throw new Error('Missing persistent PoB data for ' + definition.id);
  return Object.freeze({
    ...definition,
    effectId: gem.effectId,
    source: gem.source,
    levelDataId: definition.id,
    sourceStatIds: Object.freeze([...new Set([
      ...levelData.levelRows.flatMap(row => Object.keys(row.statValues ?? {})),
      ...Object.keys(levelData.constantStats ?? {}),
      ...definition.supportedEffectRules.filter(rule => rule.sourcePath.startsWith('sourceSkillDefinition.stats[')).map(rule => rule.statId),
    ])]),
    supportedEffectRules: Object.freeze(definition.supportedEffectRules.map(rule => Object.freeze(rule))),
    unsupportedMechanics: Object.freeze(definition.unsupportedMechanics.map(item => Object.freeze(item))),
    deploymentEffectRules: Object.freeze((definition.deploymentEffectRules ?? []).map(rule => Object.freeze(rule))),
    hitEffectRules: Object.freeze((definition.hitEffectRules ?? []).map(rule => Object.freeze(rule))),
    sourceMissingMechanics: Object.freeze((definition.sourceMissingMechanics ?? []).map(item => Object.freeze(item))),
    qualityEffectRules: Object.freeze(Object.entries(levelData.qualityStats ?? {}).flatMap(([statId, rawPerQuality]) => {
      const targetStatsField = persistentQualityFields[definition.id]?.[statId];
      return targetStatsField ? [Object.freeze({statId,sourcePath:'qualityStats[' + JSON.stringify(statId) + ']',rawPerQuality,scale:0.01,targetStatsField})] : [];
    })),
    unsupportedQualityMechanics: Object.freeze(Object.entries(levelData.qualityStats ?? {}).filter(([statId]) =>
      !definition.deploymentEffectRules?.some(rule => rule.statId === statId && rule.qualityPath) &&
      !persistentQualityFields[definition.id]?.[statId]).map(([statId]) => Object.freeze({
        statId, sourcePath:qualityPath(statId), reason:'品质修正光环覆盖范围，单遭遇按当前目标结算。',
      }))),
    reservationEffectRules: Object.freeze([...reservationEffectRules, ...(definition.reservationEffectRules ?? [])].map(rule => Object.freeze(rule))),
    reservationSource: Object.freeze({
      mana: Object.freeze({ sourcePath: 'levelRows[level - 1].manaReservationPercent', unit: 'percentage-points; zero selects flat reservation when the source has one', scale: 0.01 }),
      life: Object.freeze({ sourcePath: 'levelRows[level - 1].lifeReservationPercent', unit: 'percentage-points', scale: 0.01 }),
      manaFlat: Object.freeze({ sourcePath: 'levelRows[level - 1].manaReservationFlat', unit: 'flat-mana', scale: 1 }),
      lifeFlat: Object.freeze({ sourcePath: 'levelRows[level - 1].lifeReservationFlat', unit: 'flat-life', scale: 1 }),
    }),
  });
});

export const POB_PERSISTENT_EFFECT_GEMS = Object.freeze(persistentDefinitions);
// Aura skills are the gems carrying the aura tag (Pride and Flesh and
// Stone included, heralds and Blood and Sand excluded). Mine auras are
// deployment effects, not aura skills, despite the tag.
export const POB_PERSISTENT_AURA_GEMS = Object.freeze(POB_PERSISTENT_EFFECT_GEMS.filter(gem =>
  !gem.mine && (GEM_LEVEL_DATA[gem.id]?.tags ?? []).includes('aura')));

const persistentById = new Map(POB_PERSISTENT_EFFECT_GEMS.map(gem => [gem.id, gem]));

export function persistentGemDefinition(id) {
  return persistentById.get(id);
}

export function readPobPersistentSourceValue(id, sourcePath, level = 1) {
  const data = GEM_LEVEL_DATA[id];
  if (!persistentById.has(id) || !data) throw new RangeError('Unknown persistent effect gem: ' + id);
  if (!Number.isInteger(level) || level < 1 || level > data.levelRows.length) throw new RangeError('Invalid gem level ' + level + ' for ' + id);
  const rowMatch = /^levelRows\[level - 1\]\.statValues\[(".*")\]$/.exec(sourcePath);
  if (rowMatch) return data.levelRows[level - 1].statValues[JSON.parse(rowMatch[1])];
  const rowFieldMatch = /^levelRows\[level - 1\]\.(manaReservationPercent|lifeReservationPercent|manaReservationFlat|lifeReservationFlat)$/.exec(sourcePath);
  if (rowFieldMatch) return data.levelRows[level - 1][rowFieldMatch[1]] ?? 0;
  const sourceSkillStatMatch = /^sourceSkillDefinition\.stats\[(".*")\]$/.exec(sourcePath);
  if (sourceSkillStatMatch) {
    const statId = JSON.parse(sourceSkillStatMatch[1]);
    return data.sourceSkillDefinition?.stats?.includes(statId) ? 1 : undefined;
  }
  const qualityMatch = /^qualityStats\[(".*")\]$/.exec(sourcePath);
  if (qualityMatch) return data.qualityStats?.[JSON.parse(qualityMatch[1])];
  const constantMatch = /^constantStats\[(".*")\]$/.exec(sourcePath);
  if (constantMatch) return data.constantStats?.[JSON.parse(constantMatch[1])];
  throw new TypeError('Unsupported PoB source path: ' + sourcePath);
}

export function resolvePersistentDeployment(id, level = 1, quality = 0) {
  const rules = persistentById.get(id)?.deploymentEffectRules;
  if (!rules?.length) return null;
  if (!Number.isInteger(quality) || quality < 0 || quality > 30) throw new RangeError('Invalid effective gem quality ' + quality);
  const effects = {};
  for (const rule of rules) {
    const base = rule.qualityOnly ? 0 : readPobPersistentSourceValue(id, rule.sourcePath, level);
    const extra = rule.qualityPath ? Math.trunc(quality * readPobPersistentSourceValue(id, rule.qualityPath, level)) : 0;
    if (!Number.isFinite(base + extra)) throw new TypeError('Invalid deployment source ' + id + ':' + rule.statId);
    effects[rule.targetStatsField] = (base + extra + (rule.offset ?? 0)) * rule.scale;
  }
  const mine = persistentById.get(id).mine;
  return mine ? {...effects, ...mine} : effects;
}

export function resolvePobPersistentAuraGem(id, level = 1, quality = 0) {
  const gem = persistentById.get(id);
  const data = GEM_LEVEL_DATA[id];
  if (!gem || !data) throw new RangeError('Unknown persistent aura gem: ' + id);
  if (!Number.isInteger(level) || level < 1 || level > data.levelRows.length) throw new RangeError('Invalid gem level ' + level + ' for ' + id);
  const stats = {};
  const rawByField = new Map();
  for (const rule of gem.supportedEffectRules) {
    let raw = readPobPersistentSourceValue(id, rule.sourcePath, level);
    if (!Number.isFinite(raw)) throw new TypeError('Missing numeric source value ' + id + ':' + rule.statId + '@' + level);
    // Type-3 stats are damage coefficients (Anger 0.35-0.5 at lv20), not
    // flat values: scale by the PoB effectiveness formula at the gem's
    // level requirement and round, e.g. Anger 109-155, Wrath 16-248,
    // Herald of Ice 38-56, Herald of Thunder 19-76 at level 20.
    const statIndex = (data.sourceSkillDefinition?.stats ?? []).indexOf(rule.statId);
    if (data.levelRows[level - 1]?.statInterpolation?.[statIndex] === 3) {
      const baseEffectiveness = data.sourceSkillDefinition?.baseEffectiveness?.value;
      const incremental = data.sourceSkillDefinition?.incrementalEffectiveness?.value ?? 0;
      const requirement = data.levelRows[level - 1]?.levelRequirement ?? 1;
      if (!Number.isFinite(baseEffectiveness)) throw new TypeError('Missing effectiveness for ' + id + ':' + rule.statId);
      const scale = pobDamageEffectiveness(requirement - 1, baseEffectiveness, incremental);
      raw = Math.round(raw * scale);
    }
    if (rawByField.has(rule.targetStatsField)) {
      if (rule.mergeMode !== 'equal-source-coalesce' || rawByField.get(rule.targetStatsField) !== raw) throw new Error('Conflicting source values for ' + id + ':' + rule.targetStatsField);
      continue;
    }
    rawByField.set(rule.targetStatsField, raw);
    stats[rule.targetStatsField] = raw * rule.scale;
  }
  const reservationBehavior = {};
  for (const rule of gem.reservationEffectRules) {
    if (!rule.behavior) continue;
    const raw = readPobPersistentSourceValue(id, rule.sourcePath, level);
    if (!Number.isFinite(raw)) throw new TypeError('Missing numeric reservation source ' + id + ':' + rule.statId + '@' + level);
    if (rule.behavior === 'manaPctUnmodifiable') reservationBehavior.manaPctUnmodifiable = raw > 0;
  }
  if(!Number.isInteger(quality)||quality<0||quality>30)throw new RangeError('Invalid gem quality ' + quality + ' for ' + id);
  for(const rule of gem.qualityEffectRules){
    const raw=readPobPersistentSourceValue(id,rule.sourcePath,level);
    if(!Number.isFinite(raw))throw new TypeError('Missing numeric quality source ' + id + ':' + rule.statId);
    stats[rule.targetStatsField]=(stats[rule.targetStatsField]||0)+Math.trunc(raw*quality)*rule.scale;
  }
  const row = data.levelRows[level - 1];
  return Object.freeze({
    id, level, stats: Object.freeze(stats),
    reservation: Object.freeze({
      manaPct: row.manaReservationPercent * 0.01,
      manaPercentPresent: row.manaReservationPercent !== 0,
      lifePct: row.lifeReservationPercent * 0.01,
      lifePercentPresent: row.lifeReservationPercent !== 0,
      manaFlat: row.manaReservationFlat ?? null,
      lifeFlat: row.lifeReservationFlat ?? null,
      manaPctUnmodifiable: reservationBehavior.manaPctUnmodifiable === true,
    }),
    unsupportedMechanics: gem.unsupportedMechanics,
    sourceMissingMechanics: gem.sourceMissingMechanics,
    unsupportedQualityMechanics: gem.unsupportedQualityMechanics,
  });
}
