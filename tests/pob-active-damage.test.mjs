import test from 'node:test';
import assert from 'node:assert/strict';
import {DAMAGE_BASE, DAMAGE_INCREMENT, GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {effectiveGemPhaseStatus} from '../src/skills/gem-scope.mjs';
import {POB_ACTIVE_DAMAGE_REGISTRY, POB_ACTIVE_DAMAGE_TESTS, pobActiveEncounter, pobActiveDamageProfile,
  pobActiveExposure, applyPobActiveDot, advancePobActiveDots, pobRuntimeSkill} from '../src/skills/pob-runtime-skills.mjs';

const candidates = POB_ACTIVE_GEMS.filter(gem => gem.category === 'active' && effectiveGemPhaseStatus(gem) === 'in-scope'
  && !gem.skillTypes.some(type => ['Minion', 'CreatesMinion', 'Offering'].includes(type))
  && (gem.skillTypes.some(type => ['Attack', 'Damage', 'DamageOverTime'].includes(type))
    || ['MoltenShell', 'VaalMoltenShell', 'PlagueBearer'].includes(gem.effectId)));
const byEffect = new Map(candidates.map(gem => [gem.effectId, gem.id]));
const weapon = {physical:{min:80, max:120}};
const fixture = {
  weapon, weaponIntervalSeconds:1, shield:{armour:150, evasion:75}, corpseLife:1000, maxLife:1000,
  maxEnergyShield:200, maxMana:800, unreservedMana:800, mana:100, charges:{power:1, frenzy:1, endurance:1},
  shockPct:20, stormArrows:1, lingeringBlades:2, attached:true, steelAmmo:4,
};
const run = (effect, options = {}) => pobActiveEncounter(byEffect.get(effect), {...fixture, ...options});
const close = (actual, expected, label = '') => assert.ok(Number.isFinite(actual)
  && Math.abs(actual - expected) < 1e-7 * Math.max(1, Math.abs(expected)), label + ' expected ' + expected + ', got ' + actual);

// Independent oracle using the original positional columns, including repeated names.
// All interpolated damage columns in this active snapshot use mode 3 (CalcTools.lua).
function rawStats(gem, level, quality) {
  const data = GEM_LEVEL_DATA[gem.id];
  const row = data.sourceLevelRows[level - 1];
  const definition = data.sourceSkillDefinition;
  const stats = {...definition.constantStats.value};
  const steps = row.levelRequirement - 1;
  const scale = (DAMAGE_BASE + steps * DAMAGE_INCREMENT) * (definition.baseEffectiveness.value ?? 1)
    * (1 + (definition.incrementalEffectiveness.value ?? 0)) ** steps;
  for (const [index, key] of definition.stats.entries()) {
    const value = row.values[index] ?? 1; // CalcTools.lua: level[index] or 1
    const mode = row.statInterpolation?.[index] ?? 1;
    assert.ok(mode === 1 || mode === 3, key);
    stats[key] = (stats[key] ?? 0) + (mode === 3 ? Math.floor(value * scale + 0.5) : value);
  }
  for (const [key, value] of Object.entries(definition.qualityStats.value ?? {})) {
    stats[key] = (stats[key] ?? 0) + Math.trunc(quality * value);
  }
  return stats;
}

function damageCase(effectId, level, quality) {
  const options = {level, quality};
  switch (effectId) {
    case 'MoltenShell': case 'VaalMoltenShell': Object.assign(options, {armour:1000, absorbedDamage:50, expired:true}); break;
    case 'InfernalCry': Object.assign(options, {enemyMaxLife:2000, enemyDied:true}); break;
    case 'CorruptingFever': options.onHit = true; break;
    case 'PlagueBearer': Object.assign(options, {inflictedPoison:1000, infect:true}); break;
    case 'VaalVenomGyre': options.releaseCaught = 3; break;
    case 'PenanceBrand': options.state = {energy:19}; break;
    case 'PenanceBrandAltY': Object.assign(options, {state:{energy:3}, detached:true}); break;
    case 'Conflagration': case 'SomaticShell': case 'ExplosiveArrow': case 'InfernalBlow': case 'InfernalBlowAltX': options.detonate = true; break;
    case 'Earthshatter': case 'EarthshatterAltY': options.shatter = true; break;
  }
  const action = run(effectId, options);
  if (!action.channel || action.segments.length || action.dots.length) return action;
  return run(effectId, {...options, release:true, state:action.state});
}

function expectedHit(gem, stats, fields) {
  const {effectId} = gem;
  if (effectId === 'InfernalCry') return 2000 * stats['infernal_cry_%_max_life_as_fire_on_death'] / 100;
  if (effectId.includes('MoltenShell')) return 50 * stats['molten_shell_%_of_absorbed_damage_dealt_as_reflected_fire'] / 100;
  if (effectId === 'DetonateDeadAltX') return stats.corpse_explosion_monster_life_permillage_fire;
  if (Object.hasOwn(fields, 'attackTime')) {
    const minKeys = Object.keys(stats).filter(key => key.startsWith('off_hand_') && key.includes('minimum_added'));
    assert.ok(minKeys.length >= 2);
    let total = 0;
    for (const key of minKeys) {
      const average = (stats[key] + stats[key.replace('minimum', 'maximum')]) / 2;
      const factor = key.endsWith('_armour') ? 10 : key.endsWith('_evasion') ? 5 : key.endsWith('_evasion_rating') ? 15 : 1;
      total += factor * average;
    }
    return total;
  }
  const isAttack = gem.skillTypes.includes('Attack');
  const hasWeapon = isAttack && !effectId.includes('Concoction') && !effectId.startsWith('ElementalHit');
  const mainHand = 1 + (stats['active_skill_main_hand_weapon_damage_+%_final'] ?? 0) / 100;
  let total = hasWeapon ? 100 * (fields.baseMultiplier ?? 1) * mainHand : 0;
  total *= 1 + (stats['physical_damage_%_to_add_as_cold'] ?? 0) / 100;
  for (const [key, min] of Object.entries(stats)) {
    if (!/^(spell|attack|secondary)_minimum_(base|added)_/.test(key)) continue;
    if (effectId === 'ElementalHit' && !key.includes('_fire_')) continue;
    const mean = (min + stats[key.replace('minimum', 'maximum')]) / 2;
    total += mean * (key.includes('_added_') ? fields.damageEffectiveness ?? 1 : 1);
  }
  total += 10 * (stats['spell_base_fire_damage_%_maximum_life'] ?? 0);
  total += 10 * (stats['skill_base_chaos_damage_%_maximum_life'] ?? 0);
  total += 2 * (stats['skill_base_chaos_damage_%_maximum_energy_shield'] ?? 0);
  total += 7 * (stats['mana_void_gain_%_missing_unreserved_mana_as_base_lightning_damage'] ?? 0);
  total += 10 * (stats['added_fire_damage_to_attacks_equal_to_%_maximum_life'] ?? 0);
  total += 8 * (stats['added_physical_damage_to_attacks_equal_to_%_maximum_mana'] ?? 0);
  total += 8 * (stats['attack_skills_have_added_lightning_damage_equal_to_%_of_maximum_mana'] ?? 0) * (fields.damageEffectiveness ?? 1);
  // Skill-granted flat added damage (Smite/Vaal Smite lightning level row).
  for (const type of ['physical', 'fire', 'cold', 'lightning', 'chaos']) {
    const minimum = stats['minimum_added_' + type + '_damage_from_skill'];
    if (minimum !== undefined) {
      total += (minimum + stats['maximum_added_' + type + '_damage_from_skill']) / 2 * (fields.damageEffectiveness ?? 1);
    }
  }
  return total;
}

function verifyDots(gem, result, stats) {
  const sourceRates = Object.keys(stats).filter(key => key.endsWith('_damage_to_deal_per_minute'));
  for (const key of sourceRates) assert.ok(result.dots.some(dot => dot.levelStat === key), key);
  for (const dot of result.dots) {
    let rate = stats[dot.levelStat] / 60;
    if (gem.effectId === 'RighteousFire') rate = (1000 * stats[dot.levelStat] + 200 * stats['base_righteous_fire_%_of_max_energy_shield_to_deal_to_nearby_per_minute']) / 6000;
    if (gem.effectId === 'RighteousFireAltX') rate = 800 * stats[dot.levelStat] / 6000;
    if (gem.effectId === 'VaalRighteousFire') rate = 1200 * stats['vaal_righteous_fire_life_and_es_%_to_lose_on_use'] * stats[dot.levelStat] / 10000;
    if (gem.effectId === 'PlagueBearer') rate = stats['corrosive_shroud_gains_%_of_damage_from_inflicted_poisons'] * 10 * stats[dot.levelStat] / 100;
    if (gem.effectId === 'WintertideBrand') rate *= 1 + stats['immolation_brand_burn_damage_+%_final_per_stage'] / 100;
    close(dot.rate, rate, dot.levelStat);
    if (dot.durationStat) close(dot.duration, stats[dot.durationStat] / 1000 * (1 + (stats['skill_effect_duration_+%'] ?? 0) / 100));
    const effects = [];
    applyPobActiveDot(effects, dot, 'equipped');
    const seconds = Math.min(0.25, dot.duration ?? 1);
    close(advancePobActiveDots(effects, seconds)[dot.type], rate * seconds, 'typed tick');
    if (dot.duration != null) {
      close(advancePobActiveDots(effects, dot.duration + 1)[dot.type], rate * (dot.duration - seconds));
      assert.equal(effects.length, 0);
    }
  }
}

function verifyTopology(gem, result, stats) {
  const parts = result.segments;
  const count = name => parts.filter(s => s.part === name).length;
  if (stats.base_number_of_projectiles_in_spiral_nova) {
    assert.equal(count('projectile'), stats.base_number_of_projectiles_in_spiral_nova + (stats.base_number_of_projectiles ?? 0));
    assert.ok(parts.some(s => s.delay > 0));
  } else if (stats.base_number_of_arrows) {
    assert.equal(count('projectile'), stats.base_number_of_arrows * (1 + (stats.rain_of_arrows_additional_sequences ?? 0)));
  } else if (stats.base_number_of_projectiles > 0 && !['VaalLightningStrike', 'WildStrike', 'WildStrikeAltX', 'WinterOrb', 'LancingSteel'].includes(gem.effectId)) {
    const launches = parts.filter(s => s.projectile && s.hop === 0 && s.part !== 'final-volley');
    assert.ok(launches.length >= stats.base_number_of_projectiles, 'source projectiles');
    assert.equal(launches.length % stats.base_number_of_projectiles, 0);
  }
  if (stats.number_of_chains && !gem.effectId.startsWith('StaticStrike')) {
    assert.equal(count('chain') + count('bounce'), stats.number_of_chains * result.topology.projectiles);
  }
  if (stats.projectile_number_to_split) assert.equal(count('split'), stats.projectile_number_to_split);
  if (stats.spectral_spiral_weapon_base_number_of_bounces) assert.equal(count('bounce'), stats.spectral_spiral_weapon_base_number_of_bounces);
  if (stats.base_skill_number_of_additional_hits) assert.equal(parts.length, 1 + stats.base_skill_number_of_additional_hits);
  if (stats.upheaval_number_of_spikes) assert.equal(count('spike'), stats.upheaval_number_of_spikes);
  if (stats.bladefall_number_of_volleys) assert.equal(count('volley'), stats.bladefall_number_of_volleys);
  if (stats.shrapnel_trap_number_of_secondary_explosions) assert.equal(count('secondary-explosion'), stats.shrapnel_trap_number_of_secondary_explosions);
  if (stats.swordstorm_num_hits) assert.equal(count('strike'), stats.swordstorm_num_hits);
  if (stats.vaal_firestorm_number_of_meteors) assert.equal(count('meteor'), stats.vaal_firestorm_number_of_meteors);
  if (stats.storm_rain_pulse_count) assert.equal(count('beam'), stats.storm_rain_pulse_count);
  for (const [index, part] of parts.entries()) {
    assert.equal(part.index, index);
    assert.ok(part.hit > 0 && part.hitMore > 0 && part.ailmentMore > 0);
    close(part.hit, Object.values(part.hitParts).reduce((sum, value) => sum + value, 0));
    assert.ok(Number.isFinite(part.delay) && part.delay >= 0);
    if (part.origin === 'corpse') close(part.hit, stats.corpse_explosion_monster_life_permillage_fire);
  }
}

test('active damage registry covers the 369 current damage sources and their 34 Vaal uses exactly once', () => {
  assert.equal(candidates.length, 369);
  assert.deepEqual(Object.keys(POB_ACTIVE_DAMAGE_REGISTRY).sort(), candidates.map(gem => gem.id).sort());
  assert.equal(candidates.filter(gem => gem.skillTypes.includes('Vaal')).length, 34);
  assert.equal(new Set(POB_ACTIVE_DAMAGE_TESTS.map(entry => entry.testName)).size, candidates.length);
  for (const gem of POB_ACTIVE_GEMS.filter(gem => !byEffect.has(gem.effectId))) assert.equal(pobActiveEncounter(gem.id), null, gem.id);
  assert.equal(pobActiveEncounter('no-such-gem'), null);
});

for (const gem of candidates) {
  const entry = POB_ACTIVE_DAMAGE_REGISTRY[gem.id];
  const title = 'PoB active damage ' + gem.id + ' · ' + gem.effectId + ' · ' + entry.origin;
  test(title, () => {
    const data = GEM_LEVEL_DATA[gem.id];
    assert.equal(entry.behaviorTests[0].caseId, gem.id);
    assert.equal(entry.behaviorTests[0].testName, title);
    assert.equal(entry.sourceIdentity.metadataId, gem.metadataId);
    assert.ok(entry.sourceFieldConsumers.length > 0);
    assert.equal(pobRuntimeSkill(gem.id).effects.activeDamageId, gem.id);
    for (const [level, quality] of [[1, 0], [20, 20]]) {
      const fields = data.sourceLevelRows[level - 1].sourceFields;
      const stats = rawStats(gem, level, quality);
      const result = damageCase(gem.effectId, level, quality);
      assert.equal(result.effectId, gem.effectId);
      assert.equal(result.level, level);
      assert.equal(result.quality, quality);
      assert.deepEqual(result.needs, []);
      assert.deepEqual(result.costs, fields.cost ?? null);
      assert.ok(result.segments.length || result.dots.length, 'source must produce actual damage');
      if (entry.vaal) {
        assert.equal(result.vaal.soulCost, fields.cost.Soul);
        assert.equal(result.vaal.storedUseCapacity, fields.vaalStoredUses);
        const scaled = data.sourceSkillDefinition.stats.includes('modifiers_to_skill_effect_duration_also_affect_soul_prevention_duration');
        const prevention = fields.soulPreventionDuration * (scaled ? 1 + (stats['skill_effect_duration_+%'] ?? 0) / 100 : 1);
        close(result.vaal.soulPreventionDuration, prevention);
      } else assert.equal(result.vaal, null);
      if (entry.origin === 'dot') assert.equal(result.segments.length, 0);
      else {
        const primary = result.segments.find(segment => segment.origin === entry.origin);
        assert.ok(primary, 'missing primary source');
        close(primary.hit, expectedHit(gem, stats, fields), gem.effectId + ' level ' + level);
        assert.equal(primary.attack, gem.skillTypes.includes('Attack'));
        if (entry.origin === 'shield') close(result.intervalSeconds, fields.attackTime / 1000);
        if (entry.origin === 'weapon') {
          const normal = entry.resolve({...fixture, level, quality});
          const slower = entry.resolve({...fixture, level, quality, weaponIntervalSeconds:2});
          assert.ok(slower.intervalSeconds > normal.intervalSeconds);
        }
        if (fields.damageEffectiveness != null && entry.origin !== 'corpse') close(result.addedEffectiveness, fields.damageEffectiveness);
      }
      verifyDots(gem, result, stats);
      verifyTopology(gem, result, stats);
    }
  });
}

test('positional duplicates round before summing in Exsanguinate, Vortex and Essence Drain variants', () => {
  for (const effectId of ['ExsanguinateAltX', 'VortexAltX', 'EssenceDrainAltX']) {
    const id = byEffect.get(effectId);
    const gem = candidates.find(g => g.id === id);
    const stats = rawStats(gem, 20, 20);
    const profile = pobActiveDamageProfile(id, {level:20, quality:20});
    const keys = GEM_LEVEL_DATA[id].sourceSkillDefinition.stats;
    const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);
    assert.ok(duplicates.length);
    for (const key of duplicates) {
      assert.ok(profile.resolvedStats[key] > 0);
      assert.equal(profile.resolvedStats[key], stats[key]);
    }
  }
});

test('weapon base, gem flat damage, added damage and independent conversion shares enter once', () => {
  const bones = run('Boneshatter', {added:{physical:20}});
  const stat = GEM_LEVEL_DATA[byEffect.get('Boneshatter')].sourceLevelRows[0].sourceFields;
  close(bones.segments[0].hit, 100 * stat.baseMultiplier + (14 + 20) * stat.damageEffectiveness);
  close(bones.segments[0].hitSpreads.physical, 20 * stat.baseMultiplier + 3 * stat.damageEffectiveness);
  const wave = run('WaveOfConviction').segments[0];
  close(wave.hitParts.physical, 0.5 * wave.hit);
  close(wave.hitParts.lightning, 0.25 * wave.hit);
  close(wave.hitParts.fire, 0.25 * wave.hit);
  assert.deepEqual(pobActiveExposure(wave, {fire:10, lightning:20}).types, ['lightning']);
  assert.deepEqual(pobActiveExposure(wave, {fire:20, lightning:20}).types, ['fire', 'lightning']);
  const converted = run('VoltaxicBurst').segments[0];
  close(converted.hitParts.chaos, converted.hit * 0.6);
  close(converted.hitParts.lightning, converted.hit * 0.4);
  const mixed = run('PurifyingFlame', {conversions:[{from:'physical', to:'lightning', amount:0.5}]}).segments[0];
  close(mixed.hitParts.fire, mixed.hit / 2);
  close(mixed.hitParts.physical, mixed.hit / 4);
  close(mixed.hitParts.lightning, mixed.hit / 4);
});

test('weapon timing, dual-wield merge, shield thresholds and flask damage follow equipped sources', () => {
  close(run('Lacerate', {weaponIntervalSeconds:0.8}).intervalSeconds, 4 / 3);
  close(run('Cleave', {offHand:{physical:50}}).segments[0].hit, run('Cleave').segments[0].hit * 1.5 * 0.6);
  const shield = armour => run('ShieldCrush', {shield:{armour}}).segments[0].hit;
  close(shield(14), 5);
  close(shield(15), 9);
  close(shield(29), 9);
  const flask = run('ExplosiveConcoction', {flasks:{sapphire:true, topaz:true}}).segments[0];
  assert.ok(flask.hitParts.cold > 0 && flask.hitParts.lightning > 0);
  assert.equal(flask.hitParts.physical, 0);
  assert.equal(run('ExplosiveConcoction').segments[0].hitParts.cold, 0);
  assert.deepEqual(pobActiveEncounter('pob-frenzy').needs, ['weapon', 'weaponIntervalSeconds']);
});

test('projectiles and chains retain individual hops, remaining chain damage and split overrides', () => {
  const arc = run('Arc', {additionalChains:2});
  assert.deepEqual(arc.segments.map(s => s.remainingChains), [6, 5, 4, 3, 2, 1, 0]);
  arc.segments.forEach((s, i) => close(s.hitMore, 1 + (6 - i) * 0.15));
  const magma = run('RollingMagma', {additionalProjectiles:2, additionalChains:1});
  assert.equal(magma.segments.length, 12);
  assert.equal(magma.segments.filter(s => s.part === 'bounce').length, 9);
  assert.equal(run('ArcAltX', {additionalChains:3}).segments.filter(s => s.part === 'split').length, 9);
  assert.equal(run('PoisonousConcoctionAltX', {additionalProjectiles:2}).segments.length, 5);
  assert.equal(run('SplitArrowAltX', {additionalProjectiles:2}).segments.length, 6);
  assert.equal(run('KineticBlastAltX', {additionalProjectiles:2}).segments.length, 6);
  assert.equal(run('FrostBolt', {additionalProjectiles:1}).segments[1].pierces, 'all');
  assert.equal(run('IceSpear', {secondForm:true, quality:20}).segments[0].effects.criticalMultiplierBonus, 0.7);
  assert.equal(run('IceSpear').segments.length, 2);
  assert.equal(run('VaalSpark').segments.length, 100);
  assert.equal(run('VaalSpark', {quality:20}).segments.length, 102);
});

test('melee, projectiles, chained magma balls and explicit second parts keep separate multipliers', () => {
  const strike = run('LightningStrike').segments;
  assert.equal(strike.length, 4);
  assert.ok(strike[0].melee && !strike[0].projectile);
  assert.ok(strike.slice(1).every(s => s.projectile && !s.melee && s.hitMore === 0.5 && s.ailmentMore === 0.5));
  assert.equal(run('VaalMoltenStrike').segments.length, 1 + 9 * 9);
  assert.equal(run('MoltenStrikeAltX', {useIndex:5}).segments.length - run('MoltenStrikeAltX').segments.length, 5);
  assert.equal(run('ShockNova').segments[0].effects.shockChance, 1);
  assert.deepEqual(run('ShockNovaAltX').segments.map(s => s.part), ['ring', 'nova', 'ring', 'nova', 'ring', 'nova']);
  assert.equal(run('PurifyingFlame', {waveOnly:true}).segments.length, 0);
  assert.equal(run('PurifyingFlame', {waveOnly:true, consecratedGround:true}).segments[0].hitMore, 0.75);
  const cascade = run('GlacialCascade', {quality:20}).segments;
  assert.deepEqual(cascade.map(s => s.hitMore), [1, 1, 1, 3.5]);
  assert.equal(run('IceCrash', {wave:3}).segments[0].hitMore, 0.7);
  assert.deepEqual(run('IceShot').segments.map(s => Math.round(s.hitParts.cold / s.hit * 100)), [60, 100]);
});

test('charge consumption gates Discharge, Frenzy speed and damage, third-hit and rotating elements', () => {
  assert.equal(run('Discharge', {charges:{}}).segments.length, 0);
  const discharge = run('Discharge', {charges:{power:2}});
  assert.equal(discharge.segments[0].hit, 316);
  assert.equal(discharge.segments[0].hitParts.lightning, 316);
  assert.equal(discharge.events[0].power, 2);
  const frenzy = run('Frenzy', {charges:{stacks:{frenzy:[1, 2, 3]}}});
  close(frenzy.intervalSeconds, 1 / 1.15);
  close(frenzy.segments[0].hitMore, 1.15);
  assert.equal(frenzy.segments[0].effects.frenzyChance, 1);
  assert.equal(run('GlacialHammerAltX', {useIndex:3}).segments[0].effects.guaranteedCrit, true);
  assert.equal(run('GlacialHammer', {useIndex:3, quality:20}).segments[0].effects.freezeAsThough, 4);
  let state = {};
  for (const type of ['fire', 'cold', 'lightning']) {
    const action = run('ElementalHit', {state});
    assert.equal(action.element, type);
    assert.equal(action.segments[0].hitParts[type], action.segments[0].hit);
    state = action.state;
  }
});


function channel(effect, ticks, extra = {}) {
  let state = {};
  const actions = [];
  for (let i = 0; i < ticks; i++) {
    const action = run(effect, {...extra, state});
    actions.push(action);
    state = JSON.parse(JSON.stringify(action.state));
  }
  return {actions, release:run(effect, {...extra, state, release:true})};
}

test('Flameblast, Divine Ire and Blade Flurry advance per paid tick and release exactly once', () => {
  const flame = channel('Flameblast', 3);
  assert.ok(flame.actions.every(action => !action.segments.length && action.pay));
  close(flame.release.segments[0].hitMore, 5.95);
  close(flame.release.segments[0].ailmentMore, 2.8);
  assert.equal(flame.release.pay, false);
  assert.equal(run('Flameblast', {release:true, state:flame.release.state}).segments.length, 0);
  assert.equal(channel('FlameblastAltX', 3).actions[2].segments[0].part, 'release');
  const beam = channel('DivineIre', 3);
  assert.ok(beam.actions.every(action => action.segments[0].part === 'zap'));
  close(beam.release.segments[0].hitMore, 6);
  close(beam.release.segments[0].ailmentMore, 3.1);
  assert.equal(channel('DivineIreAltY', 2).actions[1].segments.length, 0);
  const blades = channel('BladeFlurry', 8);
  assert.equal(blades.release.segments.length, 6);
  assert.ok(blades.release.segments.every(segment => segment.hitMore === 2.5));
  const vaal = channel('VaalBladeFlurry', 3, {quality:20});
  assert.deepEqual(vaal.actions.map(a => a.pay), [true, false, false]);
  assert.ok(vaal.actions.every(a => a.events[0].kind === 'blind' && !a.segments.length));
  close(vaal.release.segments[0].hitMore, 1.15);
  assert.equal(vaal.release.pay, false);
});

test('channel pulses, runes, orbs, thorns and bow triggers preserve partial progress across JSON', () => {
  const tendrils = channel('LightningTendrils', 6);
  assert.deepEqual(tendrils.actions.map(a => a.segments[0].effects.guaranteedCrit), [false, false, true, false, false, true]);
  assert.equal(channel('LightningTendrilsAltX', 5).actions[4].segments[0].hitMore, 6);
  assert.equal(channel('Stormbind', 3, {manaSpentPerRune:1000}).release.segments.length, 3);
  const burst = channel('StormBurst', 3);
  assert.deepEqual(burst.actions.map(a => a.segments.length), [1, 1, 2]);
  assert.equal(burst.release.segments.length, 3);
  assert.deepEqual(burst.release.state.orbAges, []);
  assert.equal(channel('IncinerateAltY', 3).release.segments.length, 0);
  assert.equal(channel('Incinerate', 3).release.segments[0].hitMore, 10.5);
  assert.equal(channel('ScourgeArrow', 3).release.segments.length, 28);
  const snipe = channel('Snipe', 3, {triggerSkills:['split', 'tornado']}).release;
  assert.equal(snipe.segments.length, 0);
  assert.deepEqual(snipe.events.map(event => event.id), ['split', 'tornado', 'split']);
  assert.equal(channel('Snipe', 2).release.segments.length, 1);
});

test('DoT duration, cap, strongest replacement and expiration agree for split and whole time steps', () => {
  const effects = [];
  const ex = run('Exsanguinate');
  for (const dot of ex.dots) applyPobActiveDot(effects, dot, 'A');
  assert.equal(effects.length, 3);
  const base = ex.dots[0].rate;
  close(advancePobActiveDots(effects, 0.5).physical, 1.5 * base);
  const short = run('EssenceDrain').dots[0];
  applyPobActiveDot(effects, {...short, duration:2}, 'B');
  applyPobActiveDot(effects, {...short, duration:1, rate:2 * short.rate}, 'B');
  const snapshot = JSON.parse(JSON.stringify(effects));
  const whole = advancePobActiveDots(effects, 3);
  const split = [0.25, 0.75, 1, 1].map(dt => advancePobActiveDots(snapshot, dt));
  close(whole.physical, 1.5 * base);
  close(whole.chaos, 3 * short.rate);
  for (const type of ['physical', 'chaos']) close(split.reduce((sum, parts) => sum + parts[type], 0), whole[type]);
  assert.deepEqual(snapshot, []);
  assert.deepEqual(effects, []);
  const wall = run('FlameWall').dots;
  assert.equal(wall.length, 2);
  for (const dot of wall) applyPobActiveDot(effects, dot, 'C');
  close(advancePobActiveDots(effects, 1).fire, wall[0].rate + wall[1].rate);
  assert.equal(run('VaalBlight').dots.length, 3);
  assert.equal(run('ToxicRain').dots.length, 5);
  assert.equal(run('FlameWall').dots[0].duration, 3); // FireTrap discarded with trap/mine class
  assert.equal(run('Blight', {quality:20}).dots[0].duration, 2.8);
});

test('zero-time DoT advancement expires effects already due without dealing extra damage', () => {
  const effects = [];
  const dot = {...run('FlameWall').dots[0], duration:0};
  effects.push({...dot, key:'trap', instanceId:'trap', remaining:0});
  assert.deepEqual(advancePobActiveDots(effects, 0), {physical:0, fire:0, cold:0, lightning:0, chaos:0});
  assert.deepEqual(effects, []);
});

test('Scorching Ray stages, Bane curses and Reap charges modify the correct damage and cost', () => {
  const ray = channel('ScorchingRay', 9);
  const rate = ray.actions[0].dots[0].rate;
  close(ray.actions[7].dots[0].rate, rate * (1 + 7 * 0.8));
  close(ray.actions[8].dots[0].rate, ray.actions[7].dots[0].rate);
  assert.equal(ray.actions[7].events[0].resistancePct, -25);
  assert.equal(ray.release.dots.length, 0);
  const bane = run('Bane', {cursesApplied:2});
  assert.equal(bane.dots[0].duration, 6);
  assert.ok(bane.dots[0].rate > run('Bane').dots[0].rate);
  const reap = run('Reap', {bloodCharges:2});
  close(reap.costMultiplier, 1.4);
  close(reap.dots[0].rate, run('Reap').dots[0].rate * reap.segments[0].hitMore);
  assert.equal(reap.events[0].limit, 5);
});

test('virtual corpses keep independent spell and secondary fire packets and obey detonation limits', () => {
  const small = run('DetonateDead', {corpseLife:500});
  const large = run('DetonateDead', {corpseLife:1000});
  assert.deepEqual(small.segments.map(s => s.part), ['spell', 'corpse-explosion']);
  assert.equal(small.segments[0].hit, large.segments[0].hit);
  close(small.segments[1].hit * 2, large.segments[1].hit);
  assert.equal(large.segments[1].spell, false);
  assert.equal(run('DetonateDeadAltY').segments.length, 16);
  assert.equal(run('VaalDetonateDead').segments.length, 44);
  assert.equal(run('VolatileDead').segments.length, 6);
  assert.equal(run('DetonateDeadAltX').segments[0].origin, 'corpse');
  assert.deepEqual(pobActiveEncounter('pob-detonate-dead').needs, ['corpseLife']);
});

test('Vaal timed attacks, wounds, storm sequences and conditional projectiles retain event boundaries', () => {
  assert.equal(run('VaalRainOfArrows').segments.length, 28 * 5);
  assert.deepEqual(run('VaalFlameblast').segments.map(s => s.stage), [3, 6, 9, 12, 15]);
  const storm = run('VaalFirestorm');
  assert.equal(storm.segments.length, 16);
  assert.equal(storm.segments.at(-1).delay, 7.5);
  assert.equal(storm.dots.at(-1).delay, 7.5);
  assert.equal(storm.dots.at(-1).duration, 6);
  const call = run('VaalStormCall', {durationMultiplier:2});
  assert.equal(call.segments.length, 31);
  assert.equal(call.segments.at(-1).delay, 12);
  assert.equal(run('VaalVenomGyre').segments.length, 0);
  assert.equal(run('VaalVenomGyre', {releaseCaught:100}).segments.length, 30);
  assert.equal(run('VaalLightningStrike').events[0].kind, 'lightning-orb');
  assert.equal(run('VaalLightningStrike', {activation:true}).segments.length, 2);
  assert.equal(run('VaalLightningStrike', {activation:true, level:20, quality:20}).segments.length, 9);
});

test('conditional damage waits for the source event and expires without a second attack or payment', () => {
  const first = run('ExplosiveArrow');
  assert.equal(first.segments.length, 1);
  const explode = run('ExplosiveArrow', {expired:true, state:first.state});
  assert.equal(explode.pay, false);
  assert.equal(explode.state.fuses, 0);
  assert.deepEqual(explode.segments.map(s => s.part), ['fuse-explosion']);
  assert.equal(run('ExplosiveArrow', {expired:true, state:explode.state}).segments.length, 0);
  assert.equal(run('LightningConduit', {shockPct:0}).segments.length, 0);
  assert.equal(run('LightningConduit').events[0].kind, 'consume-shock');
  assert.equal(run('CorruptingFever').dots.length, 0);
  assert.equal(run('CorruptingFever', {onHit:true}).dots[0].maxStacks, 10);
  assert.equal(run('PenanceBrand', {state:{energy:18}}).segments.length, 0);
  assert.equal(run('PenanceBrand', {state:{energy:19}}).state.energy, 0);
  assert.equal(run('MoltenShell').segments.length, 0);
  assert.equal(run('InfernalCry').segments.length, 0);
  assert.equal(run('DarkPactAltX', {state:{ruin:6}}).state.ruin, 0);
  assert.equal(run('RighteousFire', {life:1}).dots.length, 0);
  assert.equal(run('PlagueBearer', {inflictedPoison:1000}).state.plague, 400);
});

test('level and quality changes update live runtime effects without contaminating another equipped copy', () => {
  const trained = pobRuntimeSkill('pob-spark', {level:20, quality:20});
  const fresh = pobRuntimeSkill('pob-spark');
  assert.equal(trained.effects.repeat, 10);
  assert.equal(fresh.effects.repeat, 4);
  assert.deepEqual(pobRuntimeSkill('pob-wave-of-conviction').effects.convert, {fire:0.25, lightning:0.25});
  assert.equal(pobRuntimeSkill('pob-blight').effects.nativeDot.hitless, true);
  assert.throws(() => run('Arc', {level:0}), RangeError);
  assert.throws(() => run('Arc', {quality:-1}), RangeError);
  assert.throws(() => run('Arc', {additionalChains:-1}), RangeError);
  assert.throws(() => run('Lacerate', {weaponIntervalSeconds:0}), RangeError);
});
