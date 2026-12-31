import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {activeSource, chosenElement, damageGems, damageOrigin, hitEffects, nativeDotRule, sourceConversions, sourceTiming} from './pob-active-source.mjs';
import {buildHit, resolvedHit} from './pob-active-hit.mjs';
import {projectileRules, channelLimit, emitSegments} from './pob-active-segments.mjs';
import {emitDots} from './pob-active-dot.mjs';

export {pobActiveExposure} from './pob-active-hit.mjs';
export {applyPobActiveDot, advancePobActiveDots} from './pob-active-dot.mjs';

const byId = new Map(damageGems.map(gem => [gem.id, gem]));
const actions = {
  shield:'副手盾牌基础值与每十五点指定防御的附加值', weapon:'武器基础伤害、独立附加伤害效能与武器攻击间隔',
  unarmed:'徒手攻击与已消耗药剂的附加伤害', spell:'逐级法术伤害上下限', secondary:'陷阱二次物理伤害',
  corpse:'普通怪物生命值的尸爆比例', dot:'独立持续伤害率与有效时间', reflect:'护盾实际吸收量返还的火焰伤害',
  'on-death':'死亡时按敌方生命上限结算的火焰爆炸',
};

// Only fields used for damage, topology or scheduling belong in this evidence.
// Keep PoB stat names intact so matrix consumers can locate the exact column.
const groups = [
  ['pob-active-hit.mjs#buildHit', '逐类命中基础与伤害效能', /^(?:(?:spell|attack|secondary)_(?:minimum|maximum)_(?:base|added)_|off_hand_(?:local_)?(?:minimum|maximum)_added_|skill_base_chaos_damage_|spell_base_fire_damage_|mana_void_gain_|added_(?:fire|physical)_damage_to_attacks_equal_to_|attack_skills_have_added_lightning_damage_equal_to_|flask_throw_(?:minimum|maximum|added_chaos)|skill_lightning_damage_%_to_convert_to_chaos|physical_damage_%_to_add_as_cold|groundslam_damage_to_close_targets_|frenzy_skill_attack_damage_|active_skill_merged_damage_|dual_strike_damage_|elemental_hit_damage_|active_skill_main_hand_weapon_damage_|trauma_strike_damage_|sigil_attached_target_hit_damage_|blood_scythe_damage_|hexblast_hit_damage_|flame_whip_damage_|disintegrate_damage_|ice_crash_(?:second|third)_hit_damage_|energy_release_damage_|galvanic_field_damage_|dark_pact_chaos_damage_|gain_%_of_base_dagger_damage_|frostblink_damage_|active_skill_attack_damage_|blood_spears_damage_|viper_strike_dual_wield_damage_|voltaxic_burst_hit_and_ailment_damage_)/],
  ['pob-active-source.mjs#sourceConversions', '按原始物理伤害分配转换份额', /^(?:skill_physical_damage_%_to_convert_to_|elemental_strike_physical_damage_%_to_convert|skill_convert_%_physical_damage_to_random_element)/],
  ['pob-active-source.mjs#sourceTiming', '实际动作间隔', /^(?:additional_weapon_base_attack_time_ms|base_cast_speed_\+%|active_skill_cast_speed_\+%_final|double_strike_attack_speed_|cyclone_attack_speed_|frenzy_skill_attack_speed_|base_attack_speed_\+%_per_frenzy_charge)/],
  ['pob-active-source.mjs#hitEffects', '分段暴击与命中效果', /^(?:global_always_hit|always_freeze|global_bleed_on_hit|glacial_hammer_third_hit_|base_chance_to_(?:freeze|shock|ignite)_%$|base_chance_to_poison_on_hit_%|chance_to_freeze_shock_ignite_%|bleed_on_hit_with_attacks_%|attacks_impale_on_hit_%_chance|impale_on_hit_%_chance|chance_to_deal_double_damage_|gain_x_rage_on_attack_hit|active_skill_(?:poison|bleeding|ignite)_damage_|kill_enemy_on_hit_if_under_10%_life)/],
  ['pob-active-segments.mjs#projectileRules', '投射、分裂、弹跳与重复数量', /^(?:base_number_of_(?:arrows|projectiles|projectiles_in_spiral_nova)|number_of_(?:additional_projectiles|projectiles_override|chains)|additional_beam_only_chains|projectile_number_to_split|spectral_spiral_weapon_base_number_of_bounces|base_skill_number_of_additional_hits|base_(?:spell|attack|melee_attack)_repeat_count|rain_of_arrows_additional_sequences|ice_nova_number_of_repeats|vaal_volcanic_fissure_crack_repeat_count|projectile_base_number_of_targets_to_pierce|arrow_base_number_of_targets_to_pierce|always_pierce|modifiers_to_number_of_projectiles_instead_apply_to_(?:chaining|splitting)|modifiers_to_projectile_count_do_not_apply|primary_projectile_chains_\+|cluster_burst_spawn_amount|eye_of_winter_base_explosion_shards)$/],
  ['pob-active-dot.mjs#emitDots', '持续效果每秒伤害、叠层与时长', /^(?:(?:secondary_)?base_(?:physical|chaos|fire|cold|lightning)_damage_to_deal_per_minute|base_righteous_fire_|vaal_righteous_fire_life_and_es_|base_nonlethal_fire_damage_|corrosive_shroud_|display_max_(?:blight|fire_beam)_stacks|fire_beam_additional_stack_damage_|winter_brand_max_number_of_stages|immolation_brand_burn_damage_|firestorm_drop_burning_ground_duration_ms|dark_ritual_damage_|dark_ritual_skill_effect_duration_|(?:spell|projectile)_damage_modifiers_apply_to_skill_dot)/],
  ['pob-active-segments.mjs#emitSegments', '来源部件、延迟、引导和条件阶段', /^(?:corpse_explosion_monster_life_permillage_fire|volatile_dead_base_number_of_corpses_to_consume|cremation_base_fires_projectile_every_x_ms|infernal_cry_%_max_life_as_fire_on_death|molten_shell_%_of_absorbed_damage_|molten_shell_damage_absorb_limit_|molten_shell_max_damage_absorbed|arc_damage_|cobra_lash_hit_and_ailment_damage_|active_skill_hit_ailment_damage_with_projectile_|projectile_spiral_nova_time_ms|ice_spear_second_form_critical_|tornado_shot_num_of_secondary_projectiles|vaal_lightning_arrow_number_of_redirects|static_strike_base_zap_frequency_ms|storm_rain_pulse_count|base_weapon_trap_total_rotation_%|quake_slam_fully_charged_explosion_damage_|spike_slam_num_spikes|sunder_wave_max_steps|holy_sweep_number_of_holy_bolts_to_create|holy_hammers_maximum_number_of_hammerslam_cascades|blood_spears_base_number_of_spears|virulent_arrow_number_of_pod_projectiles|swordstorm_num_hits|explosive_arrow_stack_limit|infernal_blow_explosion_damage_|fire_storm_fireball_delay_ms|vaal_firestorm_number_of_meteors|vaal_storm_call_base_delay_ms|upheaval_number_of_spikes|bladefall_number_of_volleys|divine_retribution_num_waves|base_blackhole_tick_rate_ms|tornado_base_damage_interval_ms|shrapnel_trap_number_of_secondary_explosions|purge_expose_resist_|blood_tendrils_beam_count|soulfeast_number_of_secondary_projectiles|flameblast_maximum_stages|charged_blast_spell_damage_|display_max_charged_attack_stats|charged_attack_damage_per_stack_|divine_tempest_hit_damage_|charged_dash_damage_|expanding_fire_cone_maximum_number_of_stages|flamethrower_damage_|display_storm_burst_jump_time_ms|snipe_max_stacks|rune_paint_max_rune_level|frost_fury_base_fire_interval_ms|lightning_tendrils_channelled_larger_pulse_|vaal_venom_gyre_capture_x_projectiles_per_second|maximum_number_of_snapping_adder_projectiles|base_smite_number_of_targets|kinetic_wand_base_number_of_zig_zags|discus_slam_orb_activate_base_rate_ms|base_blade_vortex_hit_rate_ms|vaal_earthquake_maximum_aftershocks)/],
];

function fieldConsumers(gem) {
  const data = GEM_LEVEL_DATA[gem.id];
  const definition = data.sourceSkillDefinition;
  const fields = [];
  function record(sourceField, sourceKind, target, consumer) {
    fields.push({sourceField, sourceKind, target, consumer:'src/skills/' + consumer, sourcePath:gem.source + '#' + gem.effectId + '.' + sourceKind});
  }
  for (const [kind, names] of [['stats', definition.stats], ['constantStats', Object.keys(definition.constantStats.value ?? {})],
    ['qualityStats', Object.keys(definition.qualityStats.value ?? {})]]) {
    for (const name of new Set(names)) {
      const group = groups.find(([, , pattern]) => pattern.test(name));
      if (group) record(name, kind, group[1], group[0]);
      if (name === 'base_skill_effect_duration' || name === 'skill_effect_duration_+%') {
        record(name, kind, '持续时间与延迟', 'pob-active-damage.mjs#pobActiveEncounter');
      }
    }
  }
  const level = data.sourceLevelRows[0].sourceFields;
  for (const key of ['baseMultiplier', 'damageEffectiveness', 'attackSpeedMultiplier', 'attackTime', 'critChance', 'vaalStoredUses', 'soulPreventionDuration', 'cost', 'cooldown']) {
    if (!Object.hasOwn(level, key)) continue;
    if (key === 'baseMultiplier' || key === 'damageEffectiveness') record(key, 'levels', '基础或附加伤害倍率', 'pob-active-hit.mjs#buildHit');
    else if (key === 'attackTime' || key === 'attackSpeedMultiplier') record(key, 'levels', '攻击间隔', 'pob-active-source.mjs#sourceTiming');
    else record(key, 'levels', '暴击、费用或冷却调度', 'pob-active-damage.mjs#pobActiveEncounter');
  }
  if (!gem.skillTypes.includes('Attack') && definition.timing.topLevel.castTime !== undefined) {
    record('castTime', 'timing', '施法间隔', 'pob-active-source.mjs#sourceTiming');
  }
  if (damageOrigin(gem) === 'weapon') record('Attack', 'skillTypes', '取装备当前武器伤害', 'pob-active-hit.mjs#buildHit');
  return fields;
}

function registryEntry(gem) {
  const origin = damageOrigin(gem);
  const fields = fieldConsumers(gem);
  const mechanism = actions[origin];
  const testName = 'PoB active damage ' + gem.id + ' · ' + gem.effectId + ' · ' + origin;
  const behaviorTests = [{path:'tests/pob-active-damage.test.mjs', testName, caseId:gem.id,
    assertionType:'逐级验证' + mechanism + '、独立命中段或持续效果的实际结算'}];
  const targets = [...new Set(fields.filter(field => field.sourceKind !== 'levels').map(field => field.target))];
  return Object.freeze({
    id:gem.id, effectId:gem.effectId, origin, vaal:gem.skillTypes.includes('Vaal'), channel:gem.skillTypes.includes('Channel'),
    sourceIdentity:{projectId:gem.id, effectId:gem.effectId, metadataId:gem.metadataId},
    sourceFieldConsumers:fields, behaviorTests,
    singleEncounterAdaptation:{
      ruleSource:gem.source + '#' + gem.effectId,
      projectSettlement:gem.name + ' 按' + mechanism + '结算。' + targets.join('、'),
      observableResult:[testName, ...fields.filter(field => field.sourceKind === 'constantStats' || field.sourceKind === 'stats').map(field => field.sourceField)],
      differencesFromPoe:['范围与弹道按覆盖当前遭遇目标处理。各段保留各自的命中、伤害与触发顺序。'],
    },
    resolve:options => pobActiveEncounter(gem.id, options),
  });
}

export const POB_ACTIVE_DAMAGE_REGISTRY = Object.freeze(Object.fromEntries(damageGems.map(gem => [gem.id, registryEntry(gem)])));
export const POB_ACTIVE_DAMAGE_TESTS = Object.freeze(Object.values(POB_ACTIVE_DAMAGE_REGISTRY).flatMap(entry => entry.behaviorTests));

function normalizeContext(options) {
  const context = {...options};
  for (const key of ['additionalProjectiles', 'additionalChains', 'travelHits', 'lingeringBlades', 'steps', 'frostbolts', 'waveSteps', 'floating']) {
    if (context[key] !== undefined && (!Number.isSafeInteger(context[key]) || context[key] < 0)) throw new RangeError('Invalid ' + key);
  }
  for (const key of ['speedMultiplier', 'durationMultiplier', 'trapSpeed', 'weaponIntervalSeconds']) {
    if (context[key] !== undefined && (!Number.isFinite(context[key]) || context[key] <= 0)) throw new RangeError('Invalid ' + key);
  }
  if (context.charges) {
    context.charges = Object.fromEntries(Object.entries(context.charges.stacks ?? context.charges)
      .map(([type, amount]) => [type, Array.isArray(amount) ? amount.length : amount]));
  }
  context.trauma ??= context.state?.trauma;
  return context;
}

/** Resolve one paid use, one deployment activation, one channel tick or its separate release.
 * Supply unscaled typed weapon/added parts and the character's weaponIntervalSeconds.
 * The engine owns timing, payment, mitigation, hit rolls, events and per-instance state.
 * Each segment's hitParts already includes skill conversion and supplied conversion edges.
 * Multiply by hitMore once after increases. The separate ailmentMore applies to ailments.
 */
export function pobActiveEncounter(id, options = {}) {
  const gem = byId.get(id);
  if (!gem) return null;
  const context = normalizeContext(options);
  const source = activeSource(gem, context);
  const {stats, origin, effectId} = source;
  const topology = projectileRules(source, context);
  const state = {...context.state};
  if (effectId === 'DarkPactAltX') {
    const ruin = (state.ruin ?? 0) + 1 + Number(context.ruinRoll < stats['dark_pact_chance_to_gain_an_additional_ruin_%'] / 100);
    context.atMaxRuin ??= ruin >= 7;
    state.ruin = context.atMaxRuin ? 0 : ruin;
  }
  if (effectId === 'TectonicSlamAltX') context.enduranceSpent ??= context.charges?.endurance ?? 0;
  const element = chosenElement(source, context);
  if (element) state.lastElement = element;
  const intervalSeconds = sourceTiming(source, context);
  const durationMultiplier = (context.durationMultiplier ?? 1) * (1 + (stats['skill_effect_duration_+%'] ?? 0) / 100);
  const duration = stats.base_skill_effect_duration === undefined ? null : stats.base_skill_effect_duration / 1000 * durationMultiplier;
  const hit = buildHit(source, context, element);
  const damage = resolvedHit(hit);
  const segments = [];
  const dots = [];
  const events = [];
  const isAttack = gem.skillTypes.includes('Attack');
  const channel = gem.skillTypes.includes('Channel');
  const action = {source, context, element, topology, state, intervalSeconds, durationMultiplier, duration, hit, damage, segments, dots, events, emit};
  function emit(part, details = {}) {
    const {scale = 1, ailmentScale = scale, damage:base = damage, effects, ...extra} = details;
    const segment = {
      origin, part, repeatIndex:action.repeatIndex ?? 0, delay:0, attack:isAttack, spell:origin === 'spell',
      area:gem.skillTypes.includes('Area'), melee:gem.skillTypes.includes('Melee'), projectile:false,
      ...extra, index:segments.length, hit:base.hit, hitParts:{...base.hitParts}, hitSpreads:{...base.hitSpreads},
      ...(base.packets ? {packets:base.packets} : {}),
      hitMore:hit.hitMore * scale, ailmentMore:hit.ailmentMore * ailmentScale,
      effects:{...hit.effects, ...effects},
    };
    if (segment.projectile) segment.melee = false;
    if (!Number.isFinite(segment.hit) || !Number.isFinite(segment.hitMore) || !Number.isFinite(segment.ailmentMore)
        || !Number.isFinite(segment.delay) || segment.delay < 0) throw new Error('Invalid segment for ' + id + ' / ' + part);
    segments.push(segment);
  }
  emitSegments(action);
  emitDots(action);
  const vaal = source.vaal ? {...source.vaal} : null;
  if (vaal && source.flags.includes('modifiers_to_skill_effect_duration_also_affect_soul_prevention_duration')) vaal.soulPreventionDuration *= durationMultiplier;
  const costMultiplier = 1 + (context.bloodCharges ?? 0) * (stats['blood_scythe_cost_+%_final_per_charge'] ?? 0) / 100;
  const release = channel && context.release === true;
  const cooldownSeconds = source.cooldownSeconds == null ? null : source.cooldownSeconds / (1 + (stats['base_cooldown_speed_+%'] ?? 0) / 100);
  const needs = [];
  if (origin === 'weapon' && !context.weapon) needs.push('weapon');
  if (origin === 'shield' && !context.shield) needs.push('shield');
  if (isAttack && intervalSeconds === null) needs.push('weaponIntervalSeconds');
  if (stats.corpse_explosion_monster_life_permillage_fire && !(context.corpseLife > 0)) needs.push('corpseLife');
  return {
    id, effectId, origin, level:source.level, quality:source.quality, actorLevel:source.actorLevel,
    intervalSeconds, cooldownSeconds, duration, storedUses:source.storedUses, vaal,
    costs:source.costs ? {...source.costs} : null, costMultiplier,
    pay:!release && !(channel && vaal && context.state?.stage > 0) && !context.activation && !context.expired
      && !context.detached && !context.enemyDied && !context.onHit && !context.releaseCaught && context.absorbedDamage == null,
    weaponMultiplier:hit.weaponMultiplier, addedEffectiveness:hit.addedEffectiveness,
    weaponRequirements:source.weaponRequirements, critChance:source.fields.critChance === undefined ? null : source.fields.critChance / 100,
    topology, element, convert:hit.convert, conversions:hit.conversions, gained:hit.gained,
    channel:channel ? {stage:action.stage, limit:channelLimit(source) ?? null, release, tick:state.tick} : null,
    needs, segments, dots, events, state,
  };
}

/** A compact native base for systems that add equipment and convert in a later pass. */
export function pobActiveDamageProfile(id, options = {}) {
  const gem = byId.get(id);
  if (!gem) return null;
  const context = normalizeContext(options);
  const source = activeSource(gem, context);
  const element = chosenElement(source, context);
  const hit = buildHit(source, context, element);
  const base = resolvedHit({...hit, gained:[], conversions:[]});
  return {
    ...base, hit:source.origin === 'weapon' && !options.weapon && !source.ranges.length ? null : base.hit,
    spread:base.hitSpreads.physical, weaponMultiplier:hit.weaponMultiplier, addedEffectiveness:source.origin === 'dot' ? 0 : hit.addedEffectiveness,
    dot:source.damageOverTime.reduce((sum, dot) => sum + dot.damagePerSecond, 0),
    resolvedStats:{...source.stats}, origin:source.origin, convert:hit.convert,
    damageOverTime:source.damageOverTime.map(dot => ({...dot, ...nativeDotRule(source, dot)})),
    ranges:source.ranges.map(range => ({...range})),
  };
}

export function pobActiveSkillEffects(id, options = {}) {
  const gem = byId.get(id);
  if (!gem) return null;
  const source = activeSource(gem, options);
  const topology = projectileRules(source, options);
  const fx = hitEffects(source, options);
  const effects = {activeDamageId:id, convert:sourceConversions(source, options, null),
    weaponDamage:source.origin === 'weapon', weaponDamageMultiplier:source.fields.baseMultiplier ?? 1,
    repeat:Math.max(1, topology.repeats * topology.projectiles * (1 + topology.chains + topology.bounces + topology.splits))};
  // Panel/offline repeat from the real segment list: leader+pack segments
  // can hit the single panel target (weighted by their hitMore), distinct
  // segments need other enemies and only feed pack coverage. Duration
  // ticks, meteors, corpse explosions and brand activations are segments
  // already, so this replaces the topology-only estimate for the panel.
  try {
    // Penance Brand only explodes on the 20th activation (energy 19 -> 20,
    // then resets), so the steady-state panel expectation per activation
    // is the full-energy explosion divided by 20. Probing at energy 0
    // yields no segment and the panel fell back to one full hit per
    // activation, overstating DPS by an order of magnitude.
    const penance = source.effectId === 'PenanceBrand';
    // Panel conditions follow the original (PoB config) caliber
    // (2026-12-31 decision): conditions are read as satisfied --
    // charges at the default cap, enemy shocked and hexed -- unless
    // the caller passes live values. The engine labels these
    // assumptions on the panel instead of presenting them as
    // permanent DPS.
    const probeOptions = {...options,
      weapon:{physical:{min:100, max:100}}, shield:{armour:150, evasion:75},
      corpseLife:1000, steelAmmo:12, stormArrows:2, steps:5, maxRange:true,
      maxLife:1000, maxEnergyShield:200, maxMana:800, life:1000, mana:800,
      charges:options.charges ?? {frenzy:3, power:3, endurance:3},
      attached:source.skillTypes.includes('Brand'),
      shockPct:options.shockPct ?? 20, hexed:options.hexed ?? true};
    const probe = pobActiveEncounter(id, {...probeOptions,
      state:penance ? {energy:19} : {stage:0, tick:0}});
    const leaderWeight = segments => segments
      .filter(segment => segment.targetScope !== 'distinct')
      .reduce((sum, segment) => sum + Math.max(0, segment.hitMore || 0), 0);
    if (probe.channel) {
      // Channelling panel = full channel/release cycle average
      // (2026-12-31 decision), not the full-stage reading: simulate
      // every tick up to the stage cap plus the release, and divide
      // by the ticks spent channelling. Skills with no stage cap
      // (Lightning Tendrils pulses, Storm Burst orbs) average over
      // a long steady window instead.
      const limit = probe.channel.limit
        ?? (source.effectId.startsWith('Stormbind') ? 3 : null);
      const ticks = limit ?? 30;
      let state = {stage:0, tick:0};
      let total = 0, distinctTotal = 0, segmentsTotal = 0;
      for (let tick = 0; tick < ticks; tick++) {
        const step = pobActiveEncounter(id, {...probeOptions, state});
        state = step.state;
        total += leaderWeight(step.segments);
        distinctTotal += step.segments
          .filter(segment => segment.targetScope === 'distinct').length;
        segmentsTotal += step.segments.length;
      }
      if (limit) {
        const release = pobActiveEncounter(id,
          {...probeOptions, state, release:true});
        total += leaderWeight(release.segments);
        distinctTotal += release.segments
          .filter(segment => segment.targetScope === 'distinct').length;
        segmentsTotal += release.segments.length;
      }
      effects.panelRepeat = Math.max(0, total / ticks);
      effects.distinctSegments = distinctTotal / ticks;
      effects.segmentCount = segmentsTotal;
      effects.panelCycleTicks = ticks;
    } else if (probe.segments.length) {
      effects.panelRepeat = Math.max(0, leaderWeight(probe.segments))
        / (penance ? 20 : 1);
      effects.distinctSegments = probe.segments
        .filter(segment => segment.targetScope === 'distinct').length;
      effects.segmentCount = probe.segments.length;
    }
  } catch { /* panel falls back to topology repeat */ }
  for (const key of ['freeze', 'igniteChance', 'shockChance', 'poisonChance', 'bleedChance', 'doubleDamage']) {
    if (fx[key] > 0) effects[key] = fx[key];
  }
  if (fx.poisonDuration > 0) effects.poisonDuration = fx.poisonDuration;
  if (fx.bleedDuration > 0) effects.bleedDuration = fx.bleedDuration;
  if (fx.freezeAsThough > 1) effects.freezeAsThough = fx.freezeAsThough;
  if (source.damageOverTime.length === 1) effects.nativeDot = nativeDotRule(source, source.damageOverTime[0]);
  else if (source.damageOverTime.length > 1) {
    // Flame Wall: only the secondary debuff settles on the enemy.
    const secondary = source.damageOverTime.find(dot => dot.stat.startsWith('secondary_'));
    if (secondary) effects.nativeDot = nativeDotRule(source, secondary);
  }
  if (['RighteousFire','RighteousFireAltX','VaalRighteousFire','PlagueBearer'].includes(source.effectId)) {
    effects.nativeDot = {kind:'native-dot', type:source.effectId === 'PlagueBearer' ? 'chaos' : 'fire',
      levelStat:source.damageOverTime[0]?.stat, durationStat:'base_skill_effect_duration',
      hitless:true, repeatPolicy:'strongest', spellDamage:source.effectId !== 'PlagueBearer',
      projectileDamage:false, resource:true};
  }
  return effects;
}
