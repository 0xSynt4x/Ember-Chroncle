import {nativeDotRule} from './pob-active-source.mjs';

const groundEffects = new Set(['CausticArrow', 'VaalCausticArrow', 'ColdSnap', 'VaalColdSnap', 'FireTrap',
  'CreepingFrost', 'CreepingFrostAltX', 'Desecrate', 'FlameDash', 'FlameDashAltY', 'StormCallAltX',
  'Vortex', 'VortexAltX', 'FrostBladesAltX', 'BlastRainAltX', 'ToxicRain', 'ToxicRainAltY',
  'VaalFirestorm', 'VaalReap', 'Conflagration']);
const more = (pct = 0, stacks = 1) => 1 + pct * stacks / 100;
// These skills already emit their real DoT from resourceDots below. Their
// native per-minute row is a PoB display placeholder (Righteous Fire's has
// no duration at all), so it must never reach the generic loop.
const resourceDotEffects = new Set(['RighteousFire', 'RighteousFireAltX', 'VaalRighteousFire', 'PlagueBearer']);

function resourceDots(action) {
  const {source, context, events, state, duration, dots} = action;
  const {effectId, stats} = source;
  const life = context.maxLife ?? 0;
  const es = context.maxEnergyShield ?? 0;
  const mana = context.maxMana ?? 0;
  if (effectId === 'PlagueBearer') {
    const cap = stats.corrosive_shroud_maximum_stored_poison_damage
      * (1 + (context.plagueBearerMaxPct ?? 0));
    // context.inflictedPoison is a cumulative inflicted-poison total, not a
    // per-cast amount: only the rise above the counted watermark is new
    // poison. A drop means the total reset (new cycle), so the current
    // total counts from zero. Omitting the field leaves the watermark alone.
    const counted = Number.isFinite(state.plagueCountedPoison) ? Math.max(0, state.plagueCountedPoison) : 0;
    const hasInflicted = Number.isFinite(context.inflictedPoison);
    const inflicted = hasInflicted ? Math.max(0, context.inflictedPoison) : counted;
    const delta = !hasInflicted ? 0 : inflicted >= counted ? inflicted - counted : inflicted;
    state.plagueCountedPoison = inflicted;
    const stored = Math.min(cap, (state.plague ?? 0)
      + delta * stats['corrosive_shroud_gains_%_of_damage_from_inflicted_poisons'] / 100);
    state.plague = stored;
    // Release only on an explicit infect request or once fully stored;
    // merely having some plague stored must not auto-open the shroud.
    if (stored > 0 && (context.infect || (cap > 0 && stored >= cap))) {
      const rate = stored * stats['corrosive_shroud_%_of_stored_poison_damage_to_deal_per_second'] / 100;
      if (rate > 0) dots.push({type:'chaos', rate, duration:stored / rate, hitless:true, repeatPolicy:'strongest',
        levelStat:'corrosive_shroud_%_of_stored_poison_damage_to_deal_per_second', fixed:true, stored, cap});
      state.plague = 0;
    } else events.push({kind:'incubating', stored, cap, countedPoison:inflicted,
      poisonMore:more(stats['corrosive_shroud_poison_damage_+%_final_while_accumulating_poison'])});
  }
  if (effectId === 'VaalRighteousFire') {
    const fraction = stats['vaal_righteous_fire_life_and_es_%_to_lose_on_use'] / 100;
    const levelStat = 'vaal_righteous_fire_life_and_es_%_as_damage_per_second';
    const rate = (life + es) * fraction * stats[levelStat] / 100;
    events.push({kind:'life-and-es-sacrifice', fraction, spellMore:more(stats['vaal_righteous_fire_spell_damage_+%_final']), duration});
    if (rate > 0) dots.push({type:'fire', rate, duration, hitless:true, repeatPolicy:'strongest', levelStat});
  }
  if (effectId === 'RighteousFire' || effectId === 'RighteousFireAltX') {
    const manaBased = effectId === 'RighteousFireAltX';
    const levelStat = manaBased ? 'base_righteous_fire_%_of_max_mana_to_deal_to_nearby_per_minute'
      : 'base_righteous_fire_%_of_max_life_to_deal_to_nearby_per_minute';
    const rate = ((manaBased ? mana : life) * stats[levelStat]
      + es * (stats['base_righteous_fire_%_of_max_energy_shield_to_deal_to_nearby_per_minute'] ?? 0)) / 6000;
    const selfRate = (life * (stats['base_nonlethal_fire_damage_%_of_maximum_life_taken_per_minute'] ?? 0)
      + es * (stats['base_nonlethal_fire_damage_%_of_maximum_energy_shield_taken_per_minute'] ?? 0)
      + mana * (stats['base_nonlethal_fire_damage_%_of_maximum_mana_taken_per_minute'] ?? 0)) / 6000;
    if (rate > 0 && context.life !== 1) {
      events.push({kind:'self-burn', rate:selfRate, stopAtLife:1, spellMore:more(stats['righteous_fire_spell_damage_+%_final']),
        castSpeedMore:more(stats['righteous_fire_cast_speed_+%_final'])});
      dots.push({type:'fire', rate, duration:null, until:'self-burn-ends', hitless:true, repeatPolicy:'strongest', levelStat});
    }
  }
  if (context.igniteRate > 0 && effectId.startsWith('FlameSurge')) {
    const levelStat = effectId === 'FlameSurge' ? 'flame_surge_ignite_damage_as_burning_ground_damage_%' : 'flame_surge_burning_ground_on_ignite_damage_%';
    if (effectId === 'FlameSurge' || context.ignitedByHit) {
      dots.push({type:'fire', rate:context.igniteRate * stats[levelStat] / 100, duration, ground:true, fixed:true,
        repeatPolicy:'strongest', levelStat, cooldownSeconds:(stats.flame_surge_burning_ground_creation_cooldown_ms ?? 0) / 1000});
    }
  }
}

export function emitDots(action) {
  const {source, context, events, segments, state, duration, topology, dots} = action;
  const {stats, effectId} = source;
  if (context.release && source.skillTypes.includes('Channel')) return;
  resourceDots(action);
  if (effectId === 'CorruptingFever' && !context.onHit) {
    // The buff itself applies nothing until a hit lands, but the encounter
    // must still be able to apply one layer when the engine has not (yet)
    // reported a hit; the engine should pass onHit for each real hit so
    // further layers and the life-spent refresh stay hit-driven.
    events.push({kind:'on-hit-buff', duration, refreshLifeSpent:stats.blood_surge_refresh_on_total_life_spent});
  }
  if (effectId === 'Conflagration' && !context.detonate) return;
  if (effectId === 'Desecrate') events.push({kind:'create-corpses', count:stats.desecrate_number_of_corpses_to_create,
    level:stats.desecrate_corpse_level, limit:stats.desecrate_maximum_number_of_corpses});
  let projectileAddedFire;
  if (effectId === 'FlameWall') {
    // Only the secondary debuff is emitted below; the wall's own DoT would
    // double-dip on the same enemy. Projectiles passing through the wall
    // still gain its added fire, carried as an event and on the debuff.
    projectileAddedFire = {minimum:stats.flame_wall_minimum_added_fire_damage ?? 0,
      maximum:stats.flame_wall_maximum_added_fire_damage ?? 0,
      duration:stats.base_skill_effect_duration / 1000 * action.durationMultiplier};
    events.push({kind:'projectile-added-fire', ...projectileAddedFire});
  }
  let wintertideStage;
  if (effectId === 'WintertideBrand') {
    const maxStages = stats.winter_brand_max_number_of_stages;
    const previous = Math.min(maxStages, Math.max(0, Math.trunc(state.stage ?? 0) || 0));
    if (context.detached) {
      // Detaching ends the debuff at its accumulated stage and loses all
      // stages; with no stage accumulated there is nothing to apply.
      wintertideStage = previous;
      state.stage = 0;
      events.push({kind:'brand-detached', lostStages:previous,
        duration:stats.base_tertiary_skill_effect_duration / 1000 * action.durationMultiplier});
      if (!previous) return;
    } else {
      wintertideStage = Math.min(maxStages, previous + 1);
      state.stage = wintertideStage;
    }
  }
  for (const dot of source.damageOverTime) {
    if (resourceDotEffects.has(effectId) && dot.stat.endsWith('_damage_to_deal_per_minute')) continue;
    if (effectId === 'FlameWall' && !dot.stat.startsWith('secondary_')) continue;
    const rule = nativeDotRule(source, dot);
    const stage = effectId === 'WintertideBrand' ? wintertideStage : state.stage ?? 0;
    if (effectId === 'WintertideBrand' && context.detached) rule.durationStat = 'base_tertiary_skill_effect_duration';
    let seconds = stats[rule.durationStat] / 1000 * action.durationMultiplier;
    let rate = dot.damagePerSecond;
    if (stats.display_max_fire_beam_stacks) {
      rate *= 1 + Math.max(0, stage - 1) * more(stats['fire_beam_additional_stack_damage_+%_final']);
      if (stage === stats.display_max_fire_beam_stacks && stats['base_fire_damage_resistance_%']) {
        events.push({kind:'exposure', types:['fire'], resistancePct:stats['base_fire_damage_resistance_%'], duration:seconds});
      }
    }
    rate *= more(stats['immolation_brand_burn_damage_+%_final_per_stage'], stage)
      * more(stats['dark_ritual_damage_+%_final_per_curse_applied'], context.cursesApplied ?? 0)
      * more(stats['blood_scythe_damage_+%_final_per_charge'], context.bloodCharges ?? 0);
    if (context.castOnFrostbolt) rate *= more(stats['active_skill_if_used_through_frostbolt_damage_+%_final']);
    if (context.detonate) rate *= more(stats['searing_bond_totems_detonation_damage_over_time_+%_final_per_active_totem'], context.activeTotems ?? 0);
    seconds *= more(stats['dark_ritual_skill_effect_duration_+%_per_curse_applied'], context.cursesApplied ?? 0);
    if (!Number.isFinite(seconds) || seconds <= 0 || !Number.isFinite(rate) || rate < 0) {
      throw new Error('Invalid PoB DoT source ' + source.id + ' ' + dot.stat + ' / ' + rule.durationStat);
    }
    const applications = effectId === 'VaalBlight' ? 3 : effectId.startsWith('ToxicRain') ? topology.projectiles
      : effectId === 'VaalFirestorm' || effectId.startsWith('Exsanguinate') ? segments.length : 1;
    for (let index = 0; index < applications; index++) {
      const target = segments[index];
      dots.push({...rule, rate, duration:seconds, stage, delay:target?.delay ?? 0, ground:groundEffects.has(effectId),
        requiresHit:effectId.startsWith('Exsanguinate') || effectId === 'FrostBladesAltX',
        ...(effectId === 'CorruptingFever' ? {onHitApplication:Boolean(context.onHit)} : {}),
        ...(projectileAddedFire ? {projectileAddedFire} : {}),
        ...(effectId === 'WintertideBrand' ? {maxStages:stats.winter_brand_max_number_of_stages} : {}),
        sourceSegment:target?.index, application:index});
    }
  }
}

// Each instance owns its list. Strongest sources can become active again when
// a shorter, stronger application expires. Different levelStats coexist.
export function applyPobActiveDot(effects, dot, instanceId) {
  if (!instanceId || !(dot.rate > 0) || (dot.duration !== null && !(dot.duration > 0))) return;
  const key = instanceId + ':' + dot.levelStat;
  const previous = effects.filter(effect => effect.key === key);
  if (dot.stageCountStat || dot.stage > 0 && dot.repeatPolicy === 'strongest') {
    for (const effect of previous) effects.splice(effects.indexOf(effect), 1);
  } else if (dot.repeatPolicy === 'stacking' && previous.length >= dot.maxStacks) {
    effects.splice(effects.indexOf(previous[0]), 1);
  } else if (dot.repeatPolicy === 'strongest') {
    for (const effect of previous) {
      if (dot.rate >= effect.rate && (dot.duration === null || dot.duration >= effect.remaining)) effects.splice(effects.indexOf(effect), 1);
    }
  }
  effects.push({...dot, key, instanceId, remaining:dot.duration, fullDuration:dot.duration});
}

export function advancePobActiveDots(effects, seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Expected non-negative elapsed seconds');
  const parts = {physical:0, fire:0, cold:0, lightning:0, chaos:0};
  if (seconds === 0) {
    for (let index = effects.length - 1; index >= 0; index--) {
      if (effects[index].remaining !== null && effects[index].remaining <= 1e-9) effects.splice(index, 1);
    }
    return parts;
  }
  let remaining = seconds;
  while (remaining > 0 && effects.length) {
    const strongest = new Map();
    let step = remaining;
    for (const effect of effects) {
      if (effect.remaining !== null) step = Math.min(step, effect.remaining);
      if (effect.repeatPolicy !== 'stacking' && effect.rate > (strongest.get(effect.key)?.rate ?? 0)) strongest.set(effect.key, effect);
    }
    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i];
      if (effect.repeatPolicy === 'stacking' || strongest.get(effect.key) === effect) parts[effect.type] += step * effect.rate;
      if (effect.remaining !== null) {
        effect.remaining -= step;
        if (effect.remaining <= 1e-9) effects.splice(i, 1);
      }
    }
    remaining -= step;
  }
  return parts;
}
