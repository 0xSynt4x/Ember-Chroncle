import test from 'node:test';
import assert from 'node:assert/strict';
import {SPECTRE_CATALOG} from '../src/data/spectre-catalog.mjs';

const allActions = new Map(SPECTRE_CATALOG.flatMap(profile =>
  profile.actions.map(action => [action.id, action]),
));
const allUnsupported = new Map(SPECTRE_CATALOG.flatMap(profile =>
  profile.unsupportedActions.map(action => [action.id, action]),
));

test('PoB spectre catalog reports every listed action as imported or explicitly unresolved', () => {
  const actionIds = new Set(SPECTRE_CATALOG.flatMap(profile => profile.skillList));
  assert.equal(SPECTRE_CATALOG.length, 244);
  assert.equal(actionIds.size, 566);
  for (const id of actionIds) {
    assert.ok(allActions.has(id) || allUnsupported.has(id), `unclassified PoB spectre action ${id}`);
  }
  assert.equal(allActions.size, 354);
  assert.equal(allUnsupported.size, 212);
  assert.equal(allUnsupported.get('GoatmanLeapSlam').category, 'movement-attack-unresolved');
  assert.equal(allUnsupported.get('EASAncestralHealAlly').category, 'support-or-defense');
  assert.equal(allUnsupported.get('AxisCasterSpark').category, 'damage-source-unavailable');
  assert.equal(allUnsupported.get('BloodChieftainSummonMonkeys').category, 'secondary-summon');
  assert.equal(allUnsupported.get('TriggeredMonkeyBomb').category, 'triggered-explosion');
  assert.equal(allUnsupported.get('SkeletonProjectileCold').category, 'multi-target-or-projectile');
  assert.equal(allUnsupported.get('DoLiterallyNothing').category, 'no-damage-action');
});

test('PoB action data imports default melee, damage multipliers, and source-backed conversion', () => {
  const melee = allActions.get('Melee');
  assert.equal(melee.sourceFile, 'other.lua');
  assert.equal(melee.actionMode, 'melee');
  assert.ok(!melee.runtimeLimitations?.some(item => item.id === 'projectile-geometry'));

  const doubleStrike = allActions.get('AxisDoubleStrikeTrigger');
  assert.equal(doubleStrike.baseMultiplier, 2);
  assert.deepEqual(doubleStrike.damageParts, {physical: 1});

  const blastRain = allActions.get('BanditChampionBlastRainSpectre');
  assert.equal(blastRain.baseMultiplier, 1.25);
  assert.equal(blastRain.additionalProjectiles, 4);
  assert.deepEqual(blastRain.damageConversion, {physical: {fire: 50}});
  assert.deepEqual(blastRain.damageParts, {physical: 0.5, fire: 0.5});
  assert.ok(blastRain.runtimeLimitations.some(item => item.id === 'area-targeting'));
  assert.ok(blastRain.runtimeLimitations.some(item => item.id === 'projectile-geometry'));
});

test('PoB-defined effects outside single-target direct hits report their runtime boundary', () => {
  const marionette = allActions.get('DarkMarionetteExplode');
  assert.equal(marionette.trigger, 'on-death');
  assert.equal(marionette.actionMode, 'area');
  assert.deepEqual(marionette.lifeScaledDamage, {physical:.05,fire:.05,lightning:.05});
  assert.ok(!marionette.runtimeLimitations.some(item => item.id === 'on-death-trigger'));
  assert.ok(!marionette.runtimeLimitations.some(item => item.id === 'life-scaled-explosion'));
  assert.ok(marionette.runtimeLimitations.some(item => item.id === 'area-targeting'));

  const bladeVortex = allActions.get('DemonModularBladeVortexSpectre');
  assert.ok(bladeVortex.runtimeLimitations.some(item => item.id === 'persistent-damage'));
  assert.ok(bladeVortex.runtimeLimitations.some(item => item.id === 'area-targeting'));

  const leapSlam = allActions.get('MonsterLeapSlam');
  assert.equal(leapSlam.actionMode, 'melee');
  assert.ok(leapSlam.runtimeLimitations.some(item => item.id === 'movement-path'));

  const teleport = allUnsupported.get('SecretDesecrateMonsterTeleport');
  assert.equal(teleport.category, 'movement');
  assert.ok(teleport.reason);
});

test('all imported native per-minute field families carry type and finite-duration status', () => {
  const find = (profileId, actionId) => {
    const profile = SPECTRE_CATALOG.find(entry => entry.id === profileId);
    assert.ok(profile, `missing profile ${profileId}`);
    const action = profile.actions.find(entry => entry.id === actionId);
    assert.ok(action, `missing action ${actionId}`);
    return action;
  };
  const coldSlam = find('Metadata/Monsters/Bandit/DockworkerChampion_', 'GroundEffectsSlamDockworkerChampion');
  assert.equal(coldSlam.sourceStats.base_cold_damage_to_deal_per_minute, 58.333334637185);
  assert.equal(coldSlam.sourceStats.base_skill_effect_duration, 4000);
  assert.equal(coldSlam.skipDirectHit, false);
  assert.ok(coldSlam.runtimeLimitations.some(item => item.id === 'area-targeting'));
  assert.match(coldSlam.runtimeLimitations.find(item => item.id === 'persistent-damage').reason, /native DoT.*alongside any direct hit/);

  const coldSnap = find('Metadata/Monsters/LeagueAzmeri/SpecialCorpses/VaalOversoulLow', 'AzmeriOversoulColdSnapTriggered');
  assert.equal(coldSnap.sourceStats.base_skill_effect_duration, 7000);
  assert.equal(coldSnap.sourceStats.base_cold_damage_to_deal_per_minute, 40.000002483527);
  assert.equal(coldSnap.skipDirectHit, true, 'PoB source hit values are explicitly zero');
  assert.equal(coldSnap.damageParts, undefined);

  const quicksand = find('Metadata/Monsters/LeagueSynthesis/SynthesisSoulstealer4Spectre', 'SynthesisSoulstealerQuicksand');
  assert.equal(quicksand.actionMode, 'spell');
  assert.equal(quicksand.skipDirectHit, true);
  assert.equal(quicksand.sourceStats.base_skill_effect_duration, 6000);
  assert.equal(quicksand.sourceStats.base_physical_damage_to_deal_per_minute, 16.666667039196);

  const cyclone = find('Metadata/Monsters/LeagueAzmeri/SpecialCorpses/VikingLow', 'AzmeriVikingCyclone');
  assert.equal(cyclone.sourceStats.cyclone_places_ground_fire_damage_per_minute, 41.666667597989);
  assert.equal(cyclone.sourceStats.base_skill_effect_duration, 5000);
  assert.ok(cyclone.runtimeLimitations.some(item => item.id === 'area-targeting'));
  assert.ok(cyclone.runtimeLimitations.some(item => item.id === 'movement-path'));

  const indefinite = find('Metadata/Monsters/LeagueAzmeri/SpecialCorpses/CycloneDemonLow',
    'AzmeriCycloneDemonDesecratedGroundCyclone');
  assert.match(indefinite.runtimeLimitations.find(item => item.id === 'persistent-damage').reason, /without a finite skill-effect duration/);
  assert.ok(indefinite.runtimeLimitations.some(item => item.id === 'movement-path'));

  const blood = find('Metadata/Monsters/LeagueAzmeri/SpecialCorpses/CycloneDemonLow', 'AzmeriCycloneDemonCleave');
  assert.equal(blood.sourceStats['corrupted_blood_on_hit_%_average_damage_to_deal_per_minute_per_stack'], 100);
  assert.equal(blood.sourceStats.corrupted_blood_on_hit_duration, 4000);
  assert.equal(blood.sourceStats.corrupted_blood_on_hit_num_stacks, 2);
  assert.equal(blood.runtimeLimitations.some(item => item.id === 'corrupted-blood'), false);
});
