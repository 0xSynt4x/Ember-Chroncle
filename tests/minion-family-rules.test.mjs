import test from 'node:test';
import assert from 'node:assert/strict';
import {MINION_GEM_DATA} from '../src/data/minion-gem-data.mjs';
import {MINION_ACTION_DATA} from '../src/data/minion-action-data.mjs';
import {minionFamilyRulesFor} from '../src/skills/minion-family-rules.mjs';

test('family rules resolve all 55 imported PoB minion gems and freeze their output', () => {
  assert.equal(MINION_GEM_DATA.length, 55);
  for (const gem of MINION_GEM_DATA) {
    const rules = minionFamilyRulesFor(gem.id);
    assert.equal(rules.sourceId, gem.id);
    assert.equal(rules.sourceFamily, gem.sourceFamily);
    assert.ok(Object.isFrozen(rules));
    assert.ok(Object.isFrozen(rules.actorRules));
  }
  assert.equal(minionFamilyRulesFor('not-a-pob-minion'), null);
  assert.equal(minionFamilyRulesFor('SummonRagingSpirit').sourceId, 'summon-raging-spirit');
});

test('family actions report PoB attack modes and source-backed conversion', () => {
  const enormity = minionFamilyRulesFor('summon-raging-spirit-enormity', {level: 20});
  const spirit = enormity.actorRules.SummonedRagingSpirit;
  assert.equal(spirit.attackMode, 'melee');
  assert.deepEqual(spirit.damageParts, {physical: 0, fire: 1, cold: 0, lightning: 0, chaos: 0});
  assert.equal(spirit.guaranteedCrit, true);
  assert.equal(enormity.special.ragingSpirit.convertsPhysicalToFirePct, 100);
  assert.equal(enormity.special.ragingSpirit.attackSpeedMore, 1.4);
  assert.deepEqual(enormity.special.ragingSpirit.addedPhysicalDamage, {min: 4, max: 5});

  const ordinarySpirit = minionFamilyRulesFor('summon-raging-spirit');
  assert.equal(ordinarySpirit.actorRules.SummonedRagingSpirit.guaranteedCrit, false);
  assert.deepEqual(minionFamilyRulesFor('absolution').damageConversion, {physical: {lightning: 50}});
  assert.deepEqual(minionFamilyRulesFor('holy-strike').damageParts, {physical: 0.5, fire: 0, cold: 0, lightning: 0.5, chaos: 0});

  const archer = minionFamilyRulesFor('summon-skeletons-archers').actorRules.RaisedSkeletonArcher;
  assert.equal(archer.attackMode, 'ranged');
  assert.equal(archer.profile.attackRange, 60);
  assert.equal(minionFamilyRulesFor('summon-skeletons-mages').actorRules.RaisedSkeletonCaster.attackMode, 'spell');
});

test('falling zombies and meteor golems expose summon-triggered actions with imported action data', () => {
  const falling = minionFamilyRulesFor('summon-zombie-falling');
  assert.equal(falling.actorRules.RaisedZombie.attackMode, 'none');
  assert.equal(falling.actorRules.RaisedZombie.primaryAction, 'GAZombieCorpseGroundImpact');
  assert.equal(falling.special.noCorpseRequired, true);
  assert.deepEqual(falling.special.onSummon, {skillId: 'GAZombieCorpseGroundImpact', selfDestructsAfterUse: true});
  const fallAction = falling.actorRules.RaisedZombie.actions[0];
  assert.equal(fallAction.trigger, 'on-summon');
  assert.equal(fallAction.baseMultiplier, 2.5);
  assert.equal(fallAction.alwaysHits, true);

  const meteor = minionFamilyRulesFor('summon-flame-golem-meteor', {level: 20});
  const meteorActor = meteor.actorRules.SummonedFlameGolem;
  const meteorAction = meteorActor.actions.find(action => action.id === 'FireElementalMeteorSummoned');
  assert.equal(meteorActor.attackMode, 'ranged');
  assert.equal(meteorActor.primaryAction, 'FireElementalMeteorSummoned');
  assert.equal(meteorAction.trigger, 'on-summon');
  assert.deepEqual(meteorAction.damageConversion, {physical: {fire: 100}});
  assert.equal(meteorAction.sourceStats.base_fire_damage_to_deal_per_minute, 374326);
  assert.equal(meteorAction.baseMultiplier, 6.8);
  assert.equal(meteorAction.leavesBurningGround, true);
  assert.ok(MINION_ACTION_DATA.FireElementalMeteorSummoned);

  const prismatic = minionFamilyRulesFor('blink-arrow-prismatic-clones', {level:20});
  const elementalShot = prismatic.actorRules.ArrowCloneEle.actions.find(action =>
    action.id === 'ElementalHitCloneShot');
  assert.deepEqual(elementalShot.damageTypes, ['fire', 'cold', 'lightning']);
  assert.equal(elementalShot.choosesDifferentElementNextUse, true);
  assert.equal(elementalShot.damageParts, undefined,
    'the runtime should choose one of the source-declared elements per use');
});

test('shattering ice golem low-life action output retains PoB cold nova details', () => {
  const rules = minionFamilyRulesFor('summon-ice-golem-shattering', {level: 20});
  assert.deepEqual(rules.special.lowLifeActions.map(action => action.id), [
    'IceElementalSpearSummonedDeathNova', 'DeathExplodeIceElementalSummoned',
  ]);
  const nova = rules.special.lowLifeActions[0];
  assert.equal(nova.trigger, 'low-life');
  assert.equal(nova.damageParts.cold, 1);
  assert.equal(nova.additionalProjectiles, 13);
  assert.equal(nova.damageEffectiveness, 1.5);
  assert.equal(rules.special.lowLifeActions[1].baseEffectiveness, MINION_ACTION_DATA.DeathExplodeIceElementalSummoned.baseEffectiveness);
});

test('golem buff values use the selected PoB level row and quality scaling', () => {
  const levelOne = minionFamilyRulesFor('summon-chaos-golem', {level: 1});
  const levelTwenty = minionFamilyRulesFor('summon-chaos-golem', {level: 20, quality: 20});
  assert.equal(levelOne.special.golemBuffs.damageOverTimeMultiplier, 10);
  assert.equal(levelOne.special.golemBuffs.chaosResistancePct, 17);
  assert.equal(levelTwenty.special.golemBuffs.effectMultiplier, 1.2);
  assert.equal(levelTwenty.special.golemBuffs.damageOverTimeMultiplier, 19.2);
  assert.equal(levelTwenty.special.golemBuffs.chaosResistancePct, 20.4);

  const hordes = minionFamilyRulesFor('summon-chaos-golem-hordes');
  assert.equal(hordes.special.golemBuffs, undefined);
  const safeguarding = minionFamilyRulesFor('summon-stone-golem-safeguarding', {quality: 20});
  assert.equal(safeguarding.special.damageTakenSharePct, 18);
  const carrion = minionFamilyRulesFor('summon-carrion-golem', {level: 1, quality: 20});
  assert.equal(carrion.levelStats.bone_golem_grants_minion_minimum_added_physical_damage, 7);
  assert.equal(carrion.levelStats.bone_golem_grants_minion_maximum_added_physical_damage, 11);
  assert.equal(carrion.special.golemBuffs.addedPhysicalDamageMin, 8.4);
  assert.equal(carrion.special.golemBuffs.addedPhysicalDamageMax, 13.2);
  assert.equal(carrion.special.carrion.maximumNearbyMinionDamagePct, 50);
  assert.equal(minionFamilyRulesFor('summon-carrion-golem-scavenging').special.carrion.consumesCorpse, true);
});

test('holy relic and reaper special actions retain cooldowns, triggers, and transfigured behavior', () => {
  const relic = minionFamilyRulesFor('summon-holy-relic', {level: 1, quality: 20});
  assert.equal(relic.special.holyRelic.attackHitTriggerChancePct, 100);
  assert.equal(relic.special.holyRelic.cooldown, 0.3);
  assert.equal(relic.special.holyRelic.damageEffectiveness, 2.5);
  assert.equal(relic.special.holyRelic.playerLifeRegenerationPerMinute, 314);
  assert.equal(relic.special.holyRelic.minionLifeRegenerationPerSecond, 9);
  assert.equal(relic.actorRules.HolyLivingRelic.primaryAction, 'RelicTriggeredNova');

  const reaper = minionFamilyRulesFor('summon-reaper-eviscerating', {level: 20, quality: 20});
  assert.equal(reaper.actorRules.SummonedReaper.attackMode, 'none');
  assert.equal(reaper.special.reaper.nonReaperMinionDamagePct, -29);
  assert.equal(reaper.special.reaper.nonReaperMinionLifePct, -29);
  assert.equal(reaper.special.reaper.bleedDamagePct, 87);
  // 3.19 quality: +1% bleed chance per quality, no aggravate.
  assert.equal(reaper.special.reaper.bleedChancePct, 70);
  assert.equal(reaper.special.reaper.aggravateBleedChancePct, undefined);
  assert.equal(reaper.special.reaper.recastAction, 'SummonedReaperUltimate');
  assert.equal(reaper.special.reaper.consumeBuff.cooldown, 25);
});

test('Skitterbot chill, shock, and trap/mine modifiers use PoB gem-level values', () => {
  const levelOne = minionFamilyRulesFor('summon-skitterbots', {level: 1});
  const levelTwenty = minionFamilyRulesFor('summon-skitterbots', {level: 20});
  assert.deepEqual(levelTwenty.special.skitterbots.actors, ['SkitterbotCold', 'SkitterbotLightning']);
  assert.equal(levelTwenty.special.skitterbots.chillEffectIncPct, 19);
  assert.equal(levelTwenty.special.skitterbots.shockEffectIncPct, 19);
  assert.equal(levelTwenty.special.skitterbots.trapAndMineDamageMorePct, 10);
  assert.equal(levelTwenty.special.skitterbots.appliesChill, true);
  assert.equal(levelTwenty.special.skitterbots.appliesShock, true);
  assert.equal(levelOne.special.skitterbots.chillEffectIncPct, 0);
  assert.equal(levelOne.special.skitterbots.shockEffectIncPct, 0);
});
