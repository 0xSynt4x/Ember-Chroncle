import {conversionPlan} from '../combat/conversion.mjs';
import {explosionHit, fixedHit, resolvedHit} from './pob-active-hit.mjs';

const more = (value = 0, stacks = 1) => 1 + value * stacks / 100;
const count = value => Math.max(0, Math.trunc(value ?? 0));
const strikes = (duration, interval) => interval > 0 ? Math.floor(duration / interval + 1e-9) : 0;
const meleeProjectiles = new Set(['LightningStrike', 'LightningStrikeAltX', 'VaalLightningStrike',
  'MoltenStrike', 'MoltenStrikeAltX', 'VaalMoltenStrike', 'FrostBlades', 'VolcanicFissure', 'VaalVolcanicFissure']);
const returns = new Set(['SpectralThrow', 'SpectralThrowAltX', 'SpectralThrowAltY', 'VaalSpectralThrow', 'VenomGyre']);
// Segment targetScope metadata for the engine's pack allocation:
//   leader   - aimed at / may repeatedly hit the pack leader;
//   distinct - needs a different enemy than the earlier segments of this
//              use (extra projectiles, chain hops, splits, shards);
//   pack     - an area hit over the pack as a whole (leader included),
//              not an extra aimed hit on the leader.
// Native multi-projectile/chain/split segments are first=leader, rest=distinct
// unless the skill is explicitly able to hit the same target repeatedly.
const repeatableVolleys = new Set(['Barrage', 'LancingSteel', 'KineticFusillade',
  'MoltenStrike', 'MoltenStrikeAltX', 'VaalMoltenStrike', 'VolcanicFissure', 'VaalVolcanicFissure']);
const packParts = new Set(['ring', 'nova', 'wave', 'shockwave', 'aftershock', 'cone', 'explosion',
  'secondary-explosion', 'corpse-explosion', 'detonation', 'meteor', 'volley', 'spike', 'blast',
  'cascade', 'initial', 'implosion', 'hammer', 'orb-explosion', 'rune-blast', 'lightning-area',
  'death-explosion', 'debuff-explosion', 'fuse-explosion', 'departure', 'arrival', 'final-bolt']);
const twoParts = new Map([
  ['Lacerate', ['slash', 'slash']], ['LacerateAltX', ['slash', 'slash']], ['LacerateAltY', ['slash', 'slash']],
  ['Eviscerate', ['wave', 'wave']], ['ShieldCrush', ['wave', 'wave']], ['ShieldCrushAltX', ['wave', 'wave']],
  ['LightningWarp', ['departure', 'arrival']], ['VaalLightningWarpInstant', ['departure', 'arrival']],
  ['Frostblink', ['departure', 'arrival']], ['FrostblinkAltX', ['departure', 'arrival']],
  ['ShockNova', ['ring', 'nova']], ['ShockNovaAltX', ['ring', 'nova']],
]);

export function projectileRules(source, context) {
  const {stats, flags, effectId, skillTypes} = source;
  const projectile = skillTypes.includes('Projectile') || skillTypes.includes('ProjectileNumber')
    || stats.base_number_of_projectiles !== undefined || stats.base_number_of_arrows !== undefined
    || stats.base_number_of_additional_arrows !== undefined;
  const spiral = stats.base_number_of_projectiles_in_spiral_nova;
  const override = stats.number_of_projectiles_override;
  // Vaal Spark has a spiral base and a separate quality-only projectile stat.
  // Native additional arrows are on top of the one base arrow (Split Arrow
  // 1+8, Rain of Arrows 1+21, Blast Rain 1+5, Toxic Rain 1+4, ...). They are
  // part of the base count, so projectile-count modifiers being fixed does
  // not remove them; only external additional projectiles are gated below.
  const additionalArrows = count(stats.base_number_of_additional_arrows);
  let base = (stats.base_number_of_arrows ?? stats.base_number_of_projectiles ?? 1) + additionalArrows;
  if (spiral !== undefined) base = spiral + count(stats.base_number_of_projectiles) + additionalArrows;
  const fixed = flags.includes('modifiers_to_projectile_count_do_not_apply') || override !== undefined;
  const additional = projectile && !fixed ? count(context.additionalProjectiles) : 0;
  let extra = additional + count(stats.number_of_additional_projectiles);
  let chains = count(stats.number_of_chains) + count(stats['primary_projectile_chains_+']);
  if (projectile || skillTypes.includes('Chains') || flags.includes('active_skill_beam_splits_instead_of_chaining')) {
    chains += count(context.additionalChains);
  }
  let splits = count(stats.projectile_number_to_split);
  if (flags.includes('active_skill_beam_splits_instead_of_chaining')) {
    splits += chains;
    chains = 0;
  }
  if (flags.includes('modifiers_to_number_of_projectiles_instead_apply_to_splitting')) {
    splits += extra;
    extra = 0;
  }
  if (flags.includes('modifiers_to_number_of_projectiles_instead_apply_to_chaining')) {
    chains += extra;
    extra = 0;
  }
  const fifth = stats.molten_strike_every_5th_attack_fire_X_additional_projectiles && (context.useIndex ?? 1) % 5 === 0;
  if (fifth) extra += stats.molten_strike_every_5th_attack_fire_X_additional_projectiles;
  const cluster = flags.includes('kinetic_blast_modifiers_to_number_of_projectiles_instead_apply_to_number_of_clusters');
  const shield = source.origin === 'shield' && projectile;
  const shards = stats.eye_of_winter_base_explosion_shards;
  const ammo = Math.min(count(context.steelAmmo), stats.steel_ammo_consumed_per_use ?? stats.steel_ammo_consumed_per_use_by_totem ?? 0);
  let projectiles = override ?? (base + extra);
  if (cluster || shield || shards) projectiles = 1;
  if (stats['number_of_projectiles_to_fire_+%_final_per_steel_ammo_consumed']) {
    projectiles = Math.floor(projectiles * more(stats['number_of_projectiles_to_fire_+%_final_per_steel_ammo_consumed'], ammo));
  }
  if (flags.includes('fires_1_projectile_if_no_steel_ammo') && !ammo) projectiles = 1;
  if (effectId === 'GalvanicArrowAltX') projectiles = 0;
  if (effectId === 'VaalVenomGyre') projectiles = Math.min(count(context.releaseCaught), stats.snapping_adder_maximum_projectiles_released);
  const bounces = count(stats.spectral_spiral_weapon_base_number_of_bounces);
  let groundChain = flags.includes('molten_strike_projectiles_chain_when_impacting_ground')
    || Boolean(stats.display_projectiles_chain_when_impacting_ground);
  let pierces = flags.includes('always_pierce') || flags.includes('base_arrows_always_pierce')
    ? 'all' : count(stats.projectile_base_number_of_targets_to_pierce ?? stats.arrow_base_number_of_targets_to_pierce);
  // Kineticism: projectiles cannot pierce, fork (split) or chain.
  // Bounces/returns are not pierce/fork/chain and stay.
  if (context.noPierceForkChain) {
    chains = 0;
    splits = 0;
    pierces = 0;
    groundChain = false;
  }
  // Sniper's Mark: projectiles hitting the marked enemy split toward
  // additional targets (context.splits from curse-gems).
  if (projectile && !context.noPierceForkChain)
    splits += count(context.splits);
  return {
    projectile, projectiles:count(projectiles), additionalArrows, chains, splits, bounces, pierces, groundChain, fifth, ammo,
    shards:shield ? 1 + extra : shards ? shards + extra : 0,
    clusters:count(stats.cluster_burst_spawn_amount) + (cluster ? extra : 0),
    repeats:1 + count(stats.base_skill_number_of_additional_hits) + count(stats.base_spell_repeat_count)
      + count(stats.base_melee_attack_repeat_count) + count(stats.base_attack_repeat_count)
      + count(stats.ice_nova_number_of_repeats) + count(stats.rain_of_arrows_additional_sequences)
      + count(stats.vaal_volcanic_fissure_crack_repeat_count),
  };
}

function volleys(action, options = {}) {
  const {source, topology:t, context, emit} = action;
  const {stats, effectId} = source;
  const flags = source.flags ?? [];
  const repeatable = options.repeatable ?? (repeatableVolleys.has(effectId) || flags.includes('projectiles_can_shotgun'));
  const n = options.count ?? t.projectiles;
  const chains = options.chains ?? t.chains;
  const bounces = options.bounces ?? t.bounces;
  const splits = options.splits ?? t.splits;
  const perChain = stats['arc_damage_+%_final_for_each_remaining_chain'] ?? stats['cobra_lash_hit_and_ailment_damage_+%_final_for_each_remaining_chain'];
  const spiralSeconds = (stats.projectile_spiral_nova_time_ms ?? 0) / 1000;
  const spacing = options.spacing ?? (spiralSeconds ? spiralSeconds / n : (stats.blast_rain_arrow_delay_ms ?? 0) / 1000);
  for (let i = 0; i < n; i++) {
    const offset = (options.delay ?? 0) + spacing * i;
    const projectileScale = (options.scale ?? 1) * (i ? more(stats['lancing_steel_damage_+%_final_after_first_hit_on_target']) : 1);
    const kind = options.kind ?? (t.projectile ? 'projectile' : 'hit');
    const data = {delay:offset, projectileIndex:i, projectile:options.projectile ?? t.projectile, pierces:t.pierces};
    for (let hop = 0; hop <= chains + bounces; hop++) {
      const remaining = Math.max(0, chains - hop);
      const scale = projectileScale * more(perChain, remaining) * more(stats['skill_damage_+%_final_per_chain_from_skill_specific_stat'], hop);
      const part = hop === 0 ? kind : hop > chains || t.groundChain ? 'bounce' : 'chain';
      const effects = {};
      if (effectId === 'IceSpear' && context.secondForm) {
        effects.criticalChanceIncrease = stats['ice_spear_second_form_critical_strike_chance_+%'] / 100;
        effects.criticalMultiplierBonus = stats['ice_spear_second_form_critical_strike_multiplier_+'] / 100;
      }
      const targetScope = hop === 0 ? options.scope ?? (repeatable || i === 0 ? 'leader' : 'distinct')
        : repeatable && t.groundChain ? 'leader' : 'distinct';
      emit(part, {...data, hop, remainingChains:remaining, scale, effects, targetScope});
    }
    for (let split = 0; split < splits; split++) {
      emit('split', {...data, split, scale:projectileScale, delay:offset + (stats.arc_additional_delay_ms ?? 0) / 1000,
        targetScope:'distinct', pierces:effectId === 'IceSpearAltX' ? 'all' : t.pierces});
    }
    if (returns.has(effectId)) {
      // A returning projectile passes back through the same target.
      emit('return', {...data, targetScope:'leader', scale:projectileScale * more(stats['active_skill_returning_projectile_damage_+%_final'])
        * more(stats['projectile_damage_+%_final_if_pierced_enemy']), pierces:'all'});
    }
    for (let j = 0; j < t.clusters; j++) {
      emit('explosion', {...data, area:true, cluster:j, targetScope:'pack', scale:more(stats['active_skill_area_damage_+%_final'])});
    }
    for (let j = 0; j < count(stats.tornado_shot_num_of_secondary_projectiles ?? stats.kinetic_wand_base_number_of_zig_zags); j++) {
      // Tornado Shot secondaries can shotgun the leader; other secondaries
      // (and secondaries of extra primaries) spread to distinct enemies.
      emit('secondary-projectile', {...data, secondaryIndex:j,
        targetScope:effectId.startsWith('TornadoShot') && i === 0 ? 'leader' : 'distinct'});
    }
    for (let j = 0; j < count(stats.vaal_lightning_arrow_number_of_redirects); j++) emit('redirect', {...data, redirect:j + 1, targetScope:'distinct'});
    for (let j = 0; j < count(stats.lightning_arrow_alt_additional_strikes); j++) {
      emit('lightning-strike', {...data, targetScope:'pack', delay:offset + (j + 1) * stats.lightning_arrow_alt_strike_frequency_ms / 1000});
    }
    if (stats.storm_rain_pulse_count && (effectId === 'StormRainAltX' || n + count(context.stormArrows) >= 2)) {
      for (let pulse = 1; pulse <= stats.storm_rain_pulse_count; pulse++) {
        emit('beam', {...data, pulse, targetScope:'leader', delay:offset + pulse * stats.prismatic_rain_beam_base_frequency_ms / 1000});
      }
    }
    if (effectId.startsWith('ToxicRain')) emit('pod-burst', {...data, area:true, targetScope:'pack', delay:offset + action.duration});
    if (effectId === 'Conflagration' && context.detonate) emit('detonation', {...data, area:true, targetScope:'pack', scale:more(stats['napalm_arrow_detonation_hit_damage_+%_final'])});
  }
}

function periodic(action, part, interval, multiplicity = 1, options = {}) {
  const {emit, duration} = action;
  const total = strikes(options.duration ?? duration, interval);
  for (let tick = 1; tick <= total; tick++) {
    for (let index = 0; index < multiplicity; index++) {
      // Ticks over time may re-hit the leader; simultaneous multiplicity
      // (extra balls/beams) needs distinct enemies.
      emit(part, {tick, index, delay:interval * tick, scale:options.scale, projectile:options.projectile,
        targetScope:options.scope ?? (index === 0 ? 'leader' : 'distinct')});
    }
  }
}

function corpseSegments(action) {
  const {source, context, emit, topology, duration} = action;
  const {effectId, stats} = source;
  const fraction = stats.corpse_explosion_monster_life_permillage_fire / 1000;
  const countByDescription = {DetonateDeadAltY:8, VaalDetonateDead:22};
  let corpses = stats.volatile_dead_base_number_of_corpses_to_consume ?? countByDescription[effectId] ?? 1;
  if (context.extraCorpseRoll < (stats['detonate_dead_%_chance_to_detonate_additional_corpse'] ?? 0) / 100) corpses++;
  const corpse = index => emit('corpse-explosion', {origin:'corpse', area:true, targetScope:'pack', corpseIndex:index, spell:false,
    corpseLifeFraction:fraction, damage:fixedHit('fire', (context.corpseLife ?? 0) * fraction)});
  if (stats.cremation_base_fires_projectile_every_x_ms) {
    const interval = stats.cremation_base_fires_projectile_every_x_ms / 1000 / more(stats['cremation_fires_projectiles_faster_+%_final']);
    if (fraction) corpse(0);
    for (let tick = 1; tick <= strikes(duration, interval); tick++) {
      volleys(action, {delay:tick * interval, count:topology.projectiles});
      if (stats.cremation_chance_to_explode_nearby_corpse_when_firing_projectiles === 100) {
        emit('corpse-explosion', {origin:'corpse', spell:false, targetScope:'pack', corpseIndex:tick, delay:tick * interval,
          corpseLifeFraction:fraction, damage:fixedHit('fire', (context.corpseLife ?? 0) * fraction)});
      }
    }
    return;
  }
  for (let index = 0; index < corpses; index++) {
    // Volatile Dead orbs seek and repeatedly explode on the same target;
    // other corpse spells are area hits over the pack.
    if (source.ranges.length) emit('spell', {corpseIndex:index, delay:effectId === 'VolatileDeadAltX' ? duration : 0,
      targetScope:effectId.startsWith('VolatileDead') ? 'leader' : 'pack'});
    corpse(index);
  }
}

function attackSegments(action) {
  const {source, context, topology:t, emit, hit, duration, intervalSeconds, state, events} = action;
  const {stats, effectId} = source;
  if (meleeProjectiles.has(effectId)) {
    if (effectId !== 'VaalLightningStrike' || !context.activation) {
      emit(effectId.includes('Fissure') ? 'fissure' : 'melee', {melee:true, projectile:false});
    }
    if (effectId === 'VaalLightningStrike' && !context.activation) {
      events.push({kind:'lightning-orb', duration, projectiles:t.projectiles});
      return;
    }
    const scale = more(stats['active_skill_hit_ailment_damage_with_projectile_+%_final'])
      * (t.fifth ? more(stats['molten_strike_every_5th_attack_projectiles_damage_+%_final']) : 1);
    // Lightning Strike / Frost Blades projectiles travel past the melee
    // target; Molten Strike balls and Volcanic Fissure projectiles erupt
    // around it and may repeatedly hit it (repeatableVolleys). Vaal
    // Lightning Strike's orb pulses also damage the attached enemy (3.19
    // act_dex.lua description): the first projectile hits the leader,
    // while extra projectiles still go to distinct pack members.
    const pastMelee = effectId.startsWith('LightningStrike') || effectId.startsWith('FrostBlades')
      || effectId === 'VaalLightningStrike' && !context.activation;
    volleys(action, {scale, projectile:true, ...(pastMelee ? {scope:'distinct'} : {})});
    return;
  }
  if (stats['thrown_shield_secondary_projectile_damage_+%_final'] !== undefined) {
    volleys(action, {kind:'shield'});
    let delay = 0;
    const size = stats.stationary_shield_throw_projectiles_per_interval;
    for (let i = 0; i < t.shards; i++) {
      if (size && i % size === 0) delay += stats.stationary_shield_throw_firing_interval_ms / 1000
        / more(stats['stationary_shield_throw_interval_acceleration_%_per_interval'], i / size);
      emit('shard', {projectile:true, projectileIndex:i, delay, targetScope:'distinct', scale:more(stats['thrown_shield_secondary_projectile_damage_+%_final'])});
    }
    return;
  }
  if (effectId.startsWith('WildStrike')) {
    emit('melee', {melee:true});
    if (action.element === 'fire') emit('explosion', {area:true});
    if (action.element === 'cold') volleys(action, {kind:'icy-wave', projectile:true, chains:0, scope:'distinct'});
    if (action.element === 'lightning') volleys(action, {kind:'beam', count:1, chains:stats.additional_beam_only_chains + t.chains, projectile:false, scope:'distinct'});
    return;
  }
  if (effectId.startsWith('IceShot') || effectId === 'VaalIceShot') {
    volleys(action);
    const damage = resolvedHit(hit, {conversions:conversionPlan({skill:{cold:1}, supports:context.conversions})});
    const cones = effectId === 'IceShotAltX' ? 2 : 1;
    for (let i = 0; i < t.projectiles * cones; i++) emit('cone', {area:true, damage, convert:{cold:1}});
    if (stats.maximum_number_of_vaal_ice_shot_mirages) events.push({kind:'mirages', count:stats.maximum_number_of_vaal_ice_shot_mirages, duration});
    return;
  }
  if (effectId.includes('Earthquake')) {
    const aftershocks = Math.min(1 + count(context.steps), stats.vaal_earthquake_maximum_aftershocks ?? 1);
    const steps = Math.floor(duration * 10 + 1e-9);
    const scale = more(stats['quake_slam_fully_charged_explosion_damage_+%_final']);
    for (let i = 0; i < aftershocks; i++) {
      if (i && i * duration >= stats.base_secondary_skill_effect_duration / 1000) break;
      emit('impact', {delay:i * duration, targetScope:'pack'});
      emit('aftershock', {delay:(i + 1) * duration, targetScope:'pack',
        scale:scale * more(stats['earthquake_skill_aftershock_hit_damage_+%_final_per_100ms_duration'], steps),
        ailmentScale:scale * more(stats['earthquake_skill_aftershock_ailment_damage_+%_final_per_100ms_duration'], steps)});
    }
    return;
  }
  if (stats.spike_slam_num_spikes) {
    emit('impact');
    const spikes = Math.min(stats.spike_slam_max_spikes, (state.spikes ?? 0) + stats.spike_slam_num_spikes);
    if (!context.shatter && effectId !== 'EarthshatterAltX') {
      state.spikes = spikes;
      events.push({kind:'spikes', count:spikes, duration});
      return;
    }
    state.spikes = 0;
    for (let i = 0; i < spikes; i++) emit('spike', {delay:context.shatter ? 0 : duration, targetScope:'pack', scale:more(stats['spike_slam_explosion_damage_+%_final'])});
    return;
  }
  if (stats.sunder_wave_max_steps) {
    const delay = stats.base_sunder_wave_delay_ms * more(stats['sunder_wave_delay_+%']) / 1000;
    const waves = Math.min(stats.sunder_wave_max_steps, count(context.waveSteps ?? stats.sunder_wave_max_steps));
    for (let i = 0; i < waves; i++) {
      emit('wave', {delay:i * delay});
      if (stats.sunder_shockwave_limit_per_cascade) emit('shockwave', {delay:i * delay, scale:more(stats['shockwave_slam_explosion_damage_+%_final'])});
    }
    return;
  }
  if (stats.holy_sweep_number_of_holy_bolts_to_create) {
    emit('melee', {melee:true});
    const interval = stats.holy_sweep_hammerfall_rate_ms / 1000;
    const rounds = interval > 0 ? strikes(duration, interval) : 1;
    for (let wave = 0; wave < rounds; wave++) {
      for (let i = 0; i < stats.holy_sweep_number_of_holy_bolts_to_create; i++) {
        emit('hammer', {delay:interval > 0 ? (wave + 1) * interval : 0, scale:more(stats['holy_sweep_hammerfall_damage_+%_final'])});
      }
    }
    return;
  }
  if (stats.holy_hammers_maximum_number_of_hammerslam_cascades) {
    const consumed = Math.min(count(context.charges?.power), effectId === 'HolyHammers' ? 1 : Infinity);
    const extra = consumed * (stats.holy_hammers_num_additional_hammerslams_if_consuming_power_charge
      ?? stats.holy_hammers_num_additional_hammerslams_per_consumed_power_charge);
    const scale = more(stats['holy_hammers_damage_+%_final_if_consuming_power_charge'] ?? stats['holy_hammers_damage_+%_final_per_power_charge_consumed'], consumed);
    emit('slam', {scale});
    for (let i = 0; i < stats.holy_hammers_maximum_number_of_hammerslam_cascades + extra; i++) {
      emit('hammer', {scale:scale * (i ? 1 : more(stats['holy_hammers_damage_+%_final_for_initial_hammer_in_cascade']))});
    }
    if (consumed) events.push({kind:'consume-charges', power:consumed});
    return;
  }
  if (stats['infernal_blow_explosion_damage_%_of_total_per_stack']) {
    if (!context.expired) emit('melee', {melee:true});
    const stacks = Math.min(6, (state.infernalStacks ?? 0) + (context.expired ? 0 : 1));
    state.infernalStacks = stacks;
    if (!stacks) return;
    if (stacks === 6 || context.detonate || context.expired) {
      emit('debuff-explosion', {scale:stats['infernal_blow_explosion_damage_%_of_total_per_stack'] * stacks / 100});
      state.infernalStacks = 0;
    } else events.push({kind:'infernal-debuff', stacks, duration});
    return;
  }
  if (stats.explosive_arrow_stack_limit) {
    if (!context.expired) volleys(action);
    const stacks = Math.min(stats.explosive_arrow_stack_limit, (state.fuses ?? 0) + (context.expired ? 0 : t.projectiles));
    state.fuses = stacks;
    if (!stacks) return;
    if (stacks === stats.explosive_arrow_stack_limit || context.detonate || context.expired) {
      const damage = explosionHit(hit, more(stats['explosive_arrow_explosion_base_damage_+permyriad'] / 100),
        {min:stats.explosive_arrow_explosion_minimum_added_fire_damage, max:stats.explosive_arrow_explosion_maximum_added_fire_damage});
      emit('fuse-explosion', {damage, scale:stacks * more(stats['explosive_arrow_hit_damage_+%_final_per_stack'], stacks),
        ailmentScale:stacks * more(stats['explosive_arrow_ailment_damage_+%_final_per_stack'], stacks)});
      state.fuses = 0;
    } else events.push({kind:'fuses', stacks, duration});
    return;
  }
  if (stats.static_strike_number_of_beam_targets) {
    emit('melee', {melee:true});
    if (stats.static_strike_base_zap_frequency_ms) {
      const interval = stats.static_strike_base_zap_frequency_ms / 1000 / more(stats['static_strike_zap_speed_+%']);
      for (let i = 1; i <= strikes(duration, interval); i++) {
        volleys(action, {kind:'beam', count:stats.static_strike_number_of_beam_targets, delay:i * interval, scale:more(stats['static_strike_beam_damage_+%_final'])});
      }
    } else {
      const stacks = count(state.gatheringLightning);
      if (stacks) volleys(action, {kind:'beam', count:1, chains:stacks + t.chains, scale:more(stats['hit_and_ailment_damage_+%_final_per_gathering_lightning'], stacks)});
      state.gatheringLightning = Math.min(stats.static_strike_maximum_gathering_lightning_stacks, stacks + stats.static_strike_number_gathering_lightning_to_gain_on_hit);
    }
    return;
  }
  if (stats.blood_spears_base_number_of_spears) {
    const total = stats.blood_spears_base_number_of_spears + (context.stanceChanged ? count(stats.blood_spears_additional_number_of_spears_if_changed_stance_recently) : 0);
    for (let i = 0; i < total; i++) emit('spear', {index:i, targetScope:i === 0 ? 'leader' : 'distinct'});
    return;
  }
  if (stats.virulent_arrow_number_of_pod_projectiles) {
    const stages = action.stage ?? 0;
    const scale = more(stats['virulent_arrow_damage_+%_final_per_stage'], stages);
    volleys(action, {scale});
    const pods = stats.scourge_arrow_X_pods_per_projectile ? t.projectiles * stats.scourge_arrow_X_pods_per_projectile : stages;
    volleys(action, {kind:'thorn', count:pods * stats.virulent_arrow_number_of_pod_projectiles,
      scale:scale * more(stats['virulent_arrow_pod_projectile_damage_+%_final'])});
    return;
  }
  if (stats.swordstorm_num_hits) {
    for (let i = 0; i < stats.swordstorm_num_hits; i++) emit('strike', {index:i});
    return;
  }
  if (effectId.startsWith('BladeTrap')) {
    const rotations = stats['base_weapon_trap_total_rotation_%'];
    const extra = context.offHand ? stats['weapon_trap_total_rotation_%_if_dual_wielding'] ?? 0 : 0;
    const hits = rotations ? Math.floor((rotations + extra) / 50) : 2;
    for (let i = 0; i < hits; i++) emit('blade', {blade:i % 2, rotation:Math.floor(i / 2)});
    if (!rotations) events.push({kind:'repeat-while-deployed', duration, unit:'rotation'});
    return;
  }
  if (effectId === 'VaalCyclone') {
    if (intervalSeconds) periodic(action, 'spin', intervalSeconds, 1, {scope:'pack'});
    else events.push({kind:'requires-weapon-interval', duration});
    return;
  }
  if (effectId.startsWith('DivineBlast')) {
    emit('implosion');
    if (stats.discus_slam_orb_activate_base_rate_ms) periodic(action, 'explosion', stats.discus_slam_orb_activate_base_rate_ms / 1000 / (context.speedMultiplier ?? 1));
    else emit('explosion', {delay:duration, scale:more(stats['discus_slam_damage_+%_final_for_shockwave'])});
    return;
  }
  if (stats.base_smite_number_of_targets) {
    emit('melee', {melee:true});
    for (let i = 0; i < stats.base_smite_number_of_targets; i++) emit('lightning-area', {area:true, scale:more(stats['active_skill_area_damage_+%_final'])});
    return;
  }
  if (stats.kinetic_fusillade_maximum_floating_projectiles) {
    const shots = Math.min(stats.kinetic_fusillade_maximum_floating_projectiles, t.projectiles + count(context.floating));
    volleys(action, {count:shots, delay:duration, spacing:stats.kinetic_fusillade_base_delay_between_projectiles_ms / 1000,
      scale:more(stats['kinetic_fusillade_damage_+%_final_per_projectile_fired'], shots)});
    return;
  }
  if (effectId === 'VaalVenomGyre' && !t.projectiles) {
    events.push({kind:'capture-projectiles', count:stats.maximum_number_of_snapping_adder_projectiles,
      perSecond:stats.vaal_venom_gyre_capture_x_projectiles_per_second, duration, trigger:'WhirlingBlades'});
    return;
  }
  if (effectId === 'VaalFlickerStrike') {
    emit('wound', {deferredDamage:true, delay:(intervalSeconds ?? 0) * action.repeatIndex});
    return;
  }
  if (effectId === 'ShieldOfLight') {
    const waves = 1 + Math.min(count(context.nearbyAllies), stats.maximum_number_of_additional_shields_of_light);
    for (let i = 0; i < waves; i++) emit('wave', {wave:i});
    return;
  }
  if (effectId === 'ShieldCharge') {
    for (let i = 0; i < count(context.travelHits); i++) emit('travel', {targetScope:'leader'});
    emit('impact', {targetScope:'leader', scale:context.maxRange ? more(stats['shield_charge_damage_+%_maximum']) : 1});
    return;
  }
  if (effectId === 'TectonicSlamAltX' && context.enduranceSpent) events.push({kind:'consume-charges', endurance:context.enduranceSpent});
  if (effectId === 'VolcanicFissureAltX') return emit('fissure');
  if (effectId === 'FrostBladesAltX') return emit('melee', {melee:true});
  if (effectId === 'GalvanicArrowAltX') return emit('cone', {area:true});
  volleys(action);
  if (effectId === 'GalvanicArrow') emit('cone', {area:true});
  if (effectId === 'GalvanicArrowAltY') {
    for (let i = 0; i < t.projectiles; i++) emit('cone', {area:true, projectileIndex:i});
  }
  if (stats.barrage_final_volley_fires_x_additional_projectiles_simultaneously) {
    volleys(action, {kind:'final-volley', scope:'distinct', count:stats.barrage_final_volley_fires_x_additional_projectiles_simultaneously});
  }
  if (stats.bladestorm_maximum_number_of_storms_allowed && intervalSeconds) {
    periodic(action, 'bladestorm', intervalSeconds, 1, {scope:'pack', scale:more(stats['bladestorm_storm_damage_+%_final'])});
  }
  if (stats.rage_slash_maximum_vortices && context.rage >= 10 && intervalSeconds) {
    const rage = Math.floor(context.rage * (stats['rage_slash_sacrifice_rage_%'] ?? 0) / 100);
    const interval = intervalSeconds / more(stats['rage_slash_vortex_attack_speed_+%_final']);
    const scale = more(stats['rage_slash_damage_+%_final_per_amount_of_rage_sacrificed'], Math.floor(rage / (stats.rage_slash_rage_sacrifice_per_damage_bonus ?? 1)));
    if (duration) periodic(action, 'ragestorm', interval, 1, {scope:'pack', scale});
    events.push({kind:'ragestorm', rage, interval, duration, lossPerSecond:stats.rage_storm_scaling_rage_hundred_times_base_cost / 100 || undefined});
  }
  if (stats.windstorm_storm_maximum_stages && context.detonate) {
    const maxAt = stats.windstorm_storm_maximum_stages * stats.base_windstorm_storm_stage_gained_per_X_ms / 1000;
    const time = context.stormSeconds ?? 0;
    const perfect = time >= maxAt && time <= maxAt + stats.windstorm_storm_perfect_timing_window_escape_time_ms / 1000;
    if (perfect) emit('detonation', {scale:more(stats['windstorm_storm_hit_damage_+%_final_on_detonation'])});
  }
  if (effectId === 'SomaticShell' && context.detonate) emit('explosion', {area:true, scale:more(stats['active_skill_area_damage_+%_final'])});
}


function spellSegments(action) {
  const {source, context, topology:t, emit, duration, intervalSeconds, state, events} = action;
  const {stats, effectId} = source;
  if (stats.corpse_explosion_monster_life_permillage_fire || stats.cremation_base_fires_projectile_every_x_ms) {
    return corpseSegments(action);
  }
  if (effectId === 'VaalFlameblast') {
    // One explosion after charging to full stages, scaled by the stage
    // count (200% more spell damage / 110% more ailment damage per stage in
    // the 3.19 gem data) -- not a series of explosions at 3/6/9/12/15.
    // The gem data carries no maximum-stage stat; 15 is the full-charge
    // stage count the previous segmenting already used as its endpoint.
    const stage = 15;
    emit('explosion', {stage, delay:intervalSeconds * stage, targetScope:'pack',
      scale:more(stats['charged_blast_spell_damage_+%_final_per_stack'], stage),
      ailmentScale:more(stats['flameblast_ailment_damage_+%_final_per_stack'], stage)});
    return;
  }
  if (stats.fire_storm_fireball_delay_ms) {
    const delay = stats.fire_storm_fireball_delay_ms / 1000;
    const impacts = stats.vaal_firestorm_number_of_meteors ?? Math.ceil(duration / delay);
    for (let i = 0; i < impacts; i++) {
      // The initial impact is the aimed, empowered meteor (325% more in
      // 3.19 data); the following meteors rain over the pack area.
      emit('meteor', {delay:i * delay, targetScope:i ? 'pack' : 'leader',
        scale:i ? 1 : more(stats['firestorm_initial_impact_damage_+%_final'])});
    }
    return;
  }
  if (stats.vaal_storm_call_base_delay_ms) {
    const interval = stats.vaal_storm_call_base_delay_ms / 1000 * (context.durationMultiplier ?? 1);
    periodic(action, 'strike', interval);
    emit('final-bolt', {delay:duration});
    return;
  }
  if (effectId.startsWith('StormCall') || effectId.startsWith('FrostBomb') || effectId === 'VoltaxicBurst') {
    if (context.onCastRoll < (stats['storm_call_chance_to_strike_on_cast_%'] ?? 0) / 100) emit('instant-strike');
    // Frost Bomb's stat is frost_bomb_damage_+%_final_per_100ms_duration
    // (4% more damage per 100ms); Storm Call uses the active_skill_* pair.
    // The single Frost Bomb stat covers hit and ailment damage alike.
    const per100 = stats['frost_bomb_damage_+%_final_per_100ms_duration'];
    emit('detonation', {delay:duration, targetScope:'pack',
      scale:more(per100 ?? stats['active_skill_hit_damage_+%_final_per_100ms_duration'], Math.floor(duration * 10)),
      ailmentScale:more(per100 ?? stats['active_skill_ailment_damage_+%_final_per_100ms_duration'], Math.floor(duration * 10))});
    return;
  }
  if (stats.upheaval_number_of_spikes || stats.bladefall_number_of_volleys) {
    const total = stats.upheaval_number_of_spikes ?? stats.bladefall_number_of_volleys;
    for (let i = 0; i < total; i++) {
      const final = i === total - 1;
      const scale = more(stats['bladefall_damage_per_stage_+%_final'], i) * (final ? more(stats['glacial_cascade_final_spike_damage_+%_final']) : 1);
      emit(stats.upheaval_number_of_spikes ? 'spike' : 'volley', {index:i, final, scale,
        effects:{criticalChanceIncrease:(stats['bladefall_critical_strike_chance_+%_per_stage'] ?? 0) * i / 100}});
    }
    return;
  }
  if (stats.bladefall_base_volley_frequency_ms) {
    emit('volley');
    events.push({kind:'volley', interval:stats.bladefall_base_volley_frequency_ms / 1000
      / more(stats['bladefall_volley_frequency_+%_per_100_maximum_mana'], Math.floor((context.maxMana ?? 0) / 100)),
      blades:stats.bladefall_create_X_lingering_blades_per_volley});
    return;
  }
  if (stats.divine_retribution_num_waves) {
    for (let wave = 0; wave < stats.divine_retribution_num_waves; wave++) {
      for (let i = 0; i < stats.divine_retribution_blasts_per_wave; i++) emit('blast', {wave, index:i});
    }
    return;
  }
  if (effectId.startsWith('BallLightning')) {
    // act_int.lua's all-bolts part uses a 2 second lifetime and 0.15 second strikes.
    const interval = 0.15 / more(stats['ball_lightning_projectile_speed_and_hit_frequency_+%_final']);
    periodic(action, 'bolt', interval, t.projectiles, {duration:2, projectile:true});
    return;
  }
  if (stats.base_blackhole_tick_rate_ms) return periodic(action, 'pulse', stats.base_blackhole_tick_rate_ms / 1000, 1, {scope:'pack'});
  if (stats.tornado_base_damage_interval_ms) {
    const interval = stats.tornado_base_damage_interval_ms / 1000;
    periodic(action, 'tornado', interval, 1, {scope:'pack'});
    const secondary = (stats.base_secondary_skill_effect_duration ?? 0) / 1000 * (context.durationMultiplier ?? 1);
    const absorbed = (context.absorbedProjectiles ?? []).slice(0, stats.tornado_maximum_number_of_hits).reduce((sum, amount) => sum + amount, 0);
    for (let tick = 1; tick <= strikes(secondary, interval); tick++) {
      const delay = duration + tick * interval;
      emit('pursuit', {delay});
      if (absorbed) emit('reflection', {delay, origin:'reflect', spell:false, damage:fixedHit('physical', absorbed * stats['tornado_damage_absorbed_%'] / 100)});
    }
    return;
  }
  if (stats.maximum_number_of_spinning_blades || stats.base_blade_vortex_hit_rate_ms) {
    const blades = stats.maximum_number_of_spinning_blades ? Math.min(stats.maximum_number_of_spinning_blades, (state.blades ?? 0) + 1) : 10;
    state.blades = blades;
    const interval = (stats.base_blade_vortex_hit_rate_ms ?? 600) / 1000 / more(stats['blade_vortex_hit_rate_+%_per_blade'], blades);
    periodic(action, 'blade', interval, 1, {scale:more(stats['blade_vortex_damage_+%_per_blade_final'], blades)});
    return;
  }
  if (stats.eye_of_winter_base_explosion_shards) {
    const scale = context.longRange ? more(stats['freezing_pulse_damage_+%_final_at_long_range']) : 1;
    // The main projectile itself hits the leader; the explosion shards
    // spiral out to distinct enemies and cannot shotgun the leader.
    emit('projectile', {projectile:true, projectileIndex:0, hop:0, pierces:t.pierces, scale, targetScope:'leader'});
    return volleys(action, {kind:'shard', count:t.shards, scale, scope:'distinct'});
  }
  if (stats.shrapnel_trap_number_of_secondary_explosions) {
    emit('explosion');
    for (let i = 0; i < stats.shrapnel_trap_number_of_secondary_explosions; i++) emit('secondary-explosion', {index:i});
    return;
  }
  if (stats.lightning_tower_trap_base_interval_duration_ms || stats.phys_cascade_trap_base_interval_duration_ms) {
    const interval = (stats.lightning_tower_trap_base_interval_duration_ms ?? stats.phys_cascade_trap_base_interval_duration_ms) / 1000 / (context.trapSpeed ?? 1);
    return periodic(action, 'trap-wave', interval, stats.lightning_tower_trap_number_of_beams ?? stats.phys_cascade_trap_number_of_cascades);
  }
  if (stats.phys_cascade_trap_number_of_cascades) {
    for (let i = 0; i < stats.phys_cascade_trap_number_of_cascades; i++) emit('cascade', {index:i});
    return;
  }
  if (stats.flamethrower_tower_trap_number_of_flamethrowers) {
    // act_int.lua selects a 0.1s hitTimeOverride for a target in the flames.
    return periodic(action, 'flame', 0.1, 1, {scope:'pack'});
  }
  if (effectId.startsWith('PurifyingFlame')) {
    // A target already caught in the initial area cannot be hit again by the wave.
    if (context.waveOnly) {
      if (context.consecratedGround) emit('shockwave', {scale:more(stats['sanctify_wave_damage_+%_final'])});
    } else {
      emit('initial');
      events.push({kind:'consecrated-ground', duration});
    }
    return;
  }
  if (effectId === 'WaveOfConviction') {
    emit('wave', {effects:{exposure:{resistancePct:stats['purge_expose_resist_%_matching_highest_element_damage'],
      duration:stats.base_secondary_skill_effect_duration / 1000 * (context.durationMultiplier ?? 1)}}});
    return;
  }
  if (effectId === 'WaveOfConvictionAltY') {
    emit('wave');
    emit('return', {delay:duration, targetScope:'pack'});
    return;
  }
  if (effectId === 'Hydrosphere') {
    emit('cast');
    if (context.sphereFrozen || context.sphereShocked) {
      periodic(action, 'pulse', stats.hydro_sphere_base_pulse_frequency_ms / 1000 / more(stats['hydro_sphere_pulse_frequency_+%']), 1, {scope:'pack'});
    }
    return;
  }
  if (effectId.startsWith('GalvanicField')) {
    if (context.shockPct > 0) periodic(action, 'beam', stats.galvanic_field_retargeting_delay_ms / 1000);
    else events.push({kind:'wait-for-shock', duration, chance:stats['base_chance_to_shock_%_from_skill'] / 100});
    return;
  }
  if (effectId === 'LightningConduit' && !(context.shockPct > 0)) return;
  if (effectId === 'LightningConduit') events.push({kind:'consume-shock'});
  if (effectId.startsWith('OrbOfStorms')) {
    const uses = count(state.orbHits);
    if (uses < stats.orb_of_storms_maximum_number_of_hits) {
      volleys(action, {kind:'bolt'});
      state.orbHits = uses + 1;
    }
    events.push({kind:'orb', remaining:stats.orb_of_storms_maximum_number_of_hits - state.orbHits,
      interval:context.channelLightning ? stats.orb_of_storms_base_channelling_bolt_frequency_ms / 1000
        : stats.orb_of_storms_base_bolt_frequency_ms ? stats.orb_of_storms_base_bolt_frequency_ms / 1000 / (context.speedMultiplier ?? 1) : null});
    return;
  }
  if (source.skillTypes.includes('Brand')) {
    // Deployment owns the timer. This call represents one activation only.
    if (effectId.startsWith('PenanceBrand')) {
      state.energy = Math.min(20, (state.energy ?? 0) + (context.detached ? 0 : 1));
      if (effectId === 'PenanceBrand' && state.energy < 20) return;
      if (effectId === 'PenanceBrandAltY' && !context.detached) return;
      emit('brand', {scale:more(stats['magma_brand_hit_damage_+%_final_per_additional_pustule'], state.energy - 1),
        ailmentScale:more(stats['magma_brand_ailment_damage_+%_final_per_additional_pustule'], state.energy - 1)});
      if (effectId !== 'PenanceBrandAltX') state.energy = 0;
    } else {
      for (let i = 0; i < (stats.conduit_sigil_number_of_beam_targets ?? 1); i++) {
        emit('brand', {index:i, targetScope:i === 0 ? 'leader' : 'distinct'});
      }
    }
    return;
  }
  if (effectId === 'BladeBlast' || effectId === 'BladeBlastAltX') {
    const blades = count(context.lingeringBlades);
    if (effectId === 'BladeBlast') emit('initial', {targetScope:'pack'});
    for (let i = 0; i < blades; i++) emit('detonated-blade', {index:i, targetScope:'pack', scale:more(stats['blade_vortex_damage_+%_per_blade_final'], blades)});
    return;
  }
  if (effectId.startsWith('Discharge')) {
    if (action.damage.hit > 0) {
      emit('discharge', {targetScope:'pack'});
      if (!(context.preserveChargeRoll < stats['discharge_chance_not_to_consume_charges_%'] / 100)) events.push({kind:'consume-charges', ...context.charges});
    }
    return;
  }
  if (stats.blood_tendrils_beam_count) return volleys(action, {kind:'tendril', count:stats.blood_tendrils_beam_count});
  if (stats.soulfeast_number_of_secondary_projectiles) {
    volleys(action);
    volleys(action, {kind:'secondary-projectile', scope:'distinct', count:stats.soulfeast_number_of_secondary_projectiles});
    const amount = ((context.maxLife ?? 0) * (stats['soulfeast_take_%_maximum_life_as_chaos_damage'] ?? 0)
      + (context.maxEnergyShield ?? 0) * stats['soulfeast_take_%_maximum_energy_shield_as_chaos_damage']) / 100;
    events.push({kind:'self-damage', type:'chaos', amount});
    return;
  }
  if (context.castOnFrostbolt && (stats.ice_nova_number_of_frost_bolts_to_cast_on || stats.frost_bolt_nova_number_of_frost_bolts_to_detonate)) {
    const limit = stats.ice_nova_number_of_frost_bolts_to_cast_on ?? stats.frost_bolt_nova_number_of_frost_bolts_to_detonate;
    for (let i = 0; i < Math.min(count(context.frostbolts ?? 1), limit); i++) emit('frostbolt-nova', {index:i, targetScope:'pack'});
    return;
  }
  if (effectId === 'DarkPactAltX' && context.atMaxRuin) events.push({kind:'life-sacrifice', fraction:stats['dark_pact_sacrifice_%_life_from_max_ruin'] / 100});
  if (effectId.startsWith('Hexblast') && context.hexed) {
    events.push({kind:'consume-hex'});
  }
  if (effectId === 'FrostBolt' && context.pierced) return volleys(action, {scale:more(stats['projectile_damage_+%_final_if_pierced_enemy'])});
  if (effectId === 'Unearth') events.push({kind:'create-corpses', level:stats.unearth_base_corpse_level, count:t.projectiles, limit:stats.desecrate_maximum_number_of_corpses});
  volleys(action);
}

export function channelLimit(source) {
  const {stats, effectId} = source;
  if (effectId.startsWith('DivineIre')) return 10;
  if (effectId.startsWith('ChargedDash')) return 15;
  // Blade Flurry (and its Vaal version) cap at 6 stages; the 3.19 gem data
  // only carries display_max_charged_attack_stats on the transfigured alt.
  if (effectId === 'BladeFlurry' || effectId === 'VaalBladeFlurry') return 6;
  return stats.flameblast_maximum_stages ?? stats.display_max_charged_attack_stats
    ?? stats.expanding_fire_cone_maximum_number_of_stages ?? stats.virulent_arrow_maximum_number_of_stacks
    ?? stats.snipe_max_stacks ?? stats.display_max_fire_beam_stacks ?? stats.display_max_blight_stacks
    ?? stats.frost_fury_max_number_of_stages ?? stats.cyclone_max_number_of_stages;
}

function channelSegments(action) {
  const {source, context, emit, state, events, duration, intervalSeconds} = action;
  const {effectId, stats} = source;
  const release = context.release === true;
  const previous = count(state.stage);
  const cap = channelLimit(source);
  const stage = Math.min(cap ?? Infinity, previous + (release ? 0 : 1));
  const tick = count(state.tick) + (release ? 0 : 1);
  state.stage = release ? 0 : stage;
  state.tick = release ? 0 : tick;
  action.stage = stage;
  if (release && !stage) return;
  if (stats.flameblast_maximum_stages) {
    if (release || effectId === 'FlameblastAltX' && stage === cap) {
      emit('release', {stage, targetScope:'pack', scale:more(stats['charged_blast_spell_damage_+%_final_per_stack'], stage),
        ailmentScale:more(stats['flameblast_ailment_damage_+%_final_per_stack'], stage)});
      state.stage = 0;
      state.tick = 0;
    }
    return;
  }
  if (effectId.startsWith('DivineIre')) {
    if (release) emit('release', {stage, targetScope:'leader', scale:more(stats['divine_tempest_hit_damage_+%_final_per_stage'], stage - 1),
      ailmentScale:more(stats['divine_tempest_ailment_damage_+%_final_per_stage'], stage - 1)});
    else if (stats.divine_tempest_base_number_of_nearby_enemies_to_zap) emit('zap', {stage, targetScope:'pack', scale:more(stats['divine_tempest_damage_+%_final_while_channelling'])});
    return;
  }
  if (effectId.startsWith('ChargedDash')) {
    if (release) emit('release', {stage, targetScope:'leader', scale:more(stats['charged_dash_damage_+%_final'] + stage * stats['charged_dash_damage_+%_final_per_stack'])});
    else if (tick % 2 === 0) emit('wave', {stage, targetScope:'pack', scale:stage === cap ? more(stats['charged_dash_channelling_damage_at_full_stacks_+%_final']) : 1});
    return;
  }
  if (stats.display_max_charged_attack_stats || effectId === 'BladeFlurry' || effectId === 'VaalBladeFlurry') {
    if (effectId === 'VaalBladeFlurry' && !release) {
      events.push({kind:'blind', chance:stats['global_chance_to_blind_on_hit_%'] / 100, stage});
      return;
    }
    const scale = more(stats['charged_attack_damage_per_stack_+%_final'], stage)
      * (stage === cap ? more(stats['blade_flurry_damage_+%_final_while_at_max_stages']) : 1);
    // Release hits once per stage (Vaal version releases a single hit);
    // channel and release hits may all land on the leader.
    const hits = release && effectId !== 'VaalBladeFlurry' ? stage : 1;
    for (let i = 0; i < hits; i++) emit(release ? 'release' : 'channel', {stage, scale, targetScope:'leader',
      effects:{criticalChanceMore:more(stats['blade_flurry_critical_strike_chance_per_stage_+%_final'], stage)}});
    return;
  }
  if (stats.expanding_fire_cone_maximum_number_of_stages) {
    if (release && !stats['expanding_fire_cone_release_hit_damage_+%_final']) return;
    const scale = more(stats['flamethrower_damage_+%_per_stage_final'], stage);
    emit(release ? 'release' : 'channel', {stage, targetScope:'pack', scale:release ? scale * more(stats['expanding_fire_cone_release_hit_damage_+%_final']) : scale,
      effects:release ? {igniteChance:1, igniteMore:more(stats['grant_expanding_fire_cone_release_ignite_damage_+%_final'])} : {}});
    return;
  }
  if (stats.display_storm_burst_jump_time_ms) {
    const period = stats.display_storm_burst_jump_time_ms / 1000;
    const ages = [];
    for (const age of state.orbAges ?? []) {
      if (release) {
        const remaining = strikes(duration - age, period);
        emit('orb-explosion', {targetScope:'pack', scale:more(stats['storm_burst_new_damage_+%_final_per_remaining_teleport_zap'], remaining)});
      } else {
        const next = age + intervalSeconds;
        for (let i = strikes(age, period); i < strikes(Math.min(next, duration), period); i++) emit('orb-jump', {targetScope:'pack'});
        if (next < duration - 1e-9) ages.push(next);
      }
    }
    if (!release) {
      ages.push(0);
      emit('orb', {targetScope:'pack'});
    }
    state.orbAges = ages;
    return;
  }
  if (effectId === 'ScourgeArrow') {
    if (release) attackSegments(action);
    return;
  }
  if (effectId === 'Snipe') {
    if (release && context.triggerSkills?.length) {
      for (let i = 0; i < stage; i++) events.push({kind:'trigger', id:context.triggerSkills[i % context.triggerSkills.length],
        hitMore:more(stats['snipe_triggered_skill_hit_damage_+%_final_per_stage'], stage),
        ailmentMore:more(stats['snipe_triggered_skill_ailment_damage_+%_final_per_stage'], stage)});
    } else if (release) volleys(action);
    return;
  }
  if (stats.rune_paint_max_rune_level) {
    if (!release) events.push({kind:'rune', duration});
    else {
      const level = Math.min(stats.rune_paint_max_rune_level, Math.floor((context.manaSpentPerRune ?? 0) / stats.rune_paint_mana_spend_per_rune_upgrade));
      for (let i = 0; i < stage; i++) emit('rune-blast', {index:i, targetScope:'pack', scale:more(stats['rune_paint_damage_+%_final_per_rune_level'], level)});
    }
    return;
  }
  if (stats.frost_fury_base_fire_interval_ms) {
    const rate = more(stats['frost_fury_fire_speed_+%_per_stage'], stage) * (release ? 1 : more(stats['frost_fury_fire_speed_+%_final_while_channelling']));
    const interval = stats.frost_fury_base_fire_interval_ms / 1000 / rate;
    const elapsed = (state.fireTime ?? 0) + (release ? duration * more(stats['frost_fury_duration_+%_per_stage'], stage) : intervalSeconds);
    for (let i = 1; i <= strikes(elapsed, interval); i++) volleys(action, {delay:release ? i * interval - (state.fireTime ?? 0) : 0});
    state.fireTime = release ? 0 : elapsed % interval;
    return;
  }
  if (release || source.origin === 'dot') return;
  if (effectId.startsWith('LightningTendrils')) {
    const strong = Boolean(stats.lightning_tendrils_channelled_larger_pulse_interval && tick % stats.lightning_tendrils_channelled_larger_pulse_interval === 0);
    emit(strong ? 'strong-pulse' : 'pulse', {tick, targetScope:'pack', scale:strong ? more(stats['lightning_tendrils_channelled_larger_pulse_damage_+%_final']) : 1,
      effects:{guaranteedCrit:strong && source.flags.includes('lightning_tendrils_channelled_larger_pulse_always_crit')}});
    return;
  }
  volleys(action, {kind:'channel'});
}

export function emitSegments(action) {
  const {source, context, topology, events, state} = action;
  const {effectId, flags, stats, origin} = source;
  // Every segment carries targetScope (see packParts above). Explicit
  // scopes from volleys/periodic/specific branches win; the default is an
  // area/pack hit for area parts and an aimed leader hit otherwise.
  const rawEmit = action.emit;
  action.emit = (part, details = {}) => rawEmit(part, {...details,
    targetScope:details.targetScope ?? (details.area || packParts.has(part) ? 'pack' : 'leader')});
  const emit = action.emit;
  if (source.skillTypes.includes('Channel')) return channelSegments(action);
  if (origin === 'dot') return;
  if (origin === 'reflect') {
    const capacity = Math.min(stats.molten_shell_max_damage_absorbed, (context.armour ?? 0) * stats['molten_shell_damage_absorb_limit_%_of_armour'] / 100);
    if (context.absorbedDamage == null) events.push({kind:'guard', capacity, duration:action.duration, fraction:stats['molten_shell_damage_absorbed_%'] / 100});
    else if (context.expired || effectId === 'VaalMoltenShell') {
      const reflected = Math.min(context.absorbedDamage, capacity) * stats['molten_shell_%_of_absorbed_damage_dealt_as_reflected_fire'] / 100;
      if (reflected > 0) emit('reflection', {targetScope:'pack', damage:fixedHit('fire', reflected), spell:false});
    }
    return;
  }
  if (origin === 'on-death') {
    const fraction = stats['infernal_cry_%_max_life_as_fire_on_death'] / 100;
    if (context.enemyDied && context.enemyMaxLife > 0) emit('death-explosion', {targetScope:'pack', damage:fixedHit('fire', context.enemyMaxLife * fraction), spell:false});
    else events.push({kind:'death-debuff', fraction, duration:action.duration});
    return;
  }
  const parts = twoParts.get(effectId);
  for (let i = 0; i < topology.repeats; i++) {
    action.repeatIndex = i;
    if (parts) {
      for (const kind of parts) emit(kind, {effects:kind === 'ring' && stats['shock_nova_ring_chance_to_shock_+%']
        ? {shockChance:stats['shock_nova_ring_chance_to_shock_+%'] / 100} : {}});
    } else if (source.skillTypes.includes('Attack')) attackSegments(action);
    else spellSegments(action);
  }
  if (effectId === 'VaalFlickerStrike') events.push({kind:'sum-wounds', count:topology.repeats});
  if (stats.trauma_strike_self_damage_per_trauma) {
    state.trauma = (context.trauma ?? 0) + 1;
    events.push({kind:'trauma', duration:stats.trauma_base_duration_ms / 1000,
      selfDamage:state.trauma * stats.trauma_strike_self_damage_per_trauma});
    if (state.trauma >= stats.lose_all_trauma_at_X_trauma) state.trauma = 0;
  }
  if (flags.includes('lose_blood_scythe_charge_on_kill')) events.push({kind:'blood-charge', onSurvive:1, onKill:-1, limit:5});
  if (stats.vaal_reap_additional_maximum_blood_charges) events.push({kind:'blood-charges', additional:stats.vaal_reap_additional_maximum_blood_charges,
    duration:stats.base_secondary_skill_effect_duration / 1000, fill:true});
}
