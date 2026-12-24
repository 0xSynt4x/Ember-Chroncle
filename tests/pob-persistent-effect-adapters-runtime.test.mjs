import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout, resizeSocketLayout} from '../src/items/socket-layout.mjs';
import {applyAuras} from '../src/skills/auras.mjs';
import {inflictPlayerAilment, newPlayerAilments} from '../src/combat/player-ailments.mjs';
import {
  POB_PERSISTENT_AURA_GEMS, POB_PERSISTENT_EFFECT_GEMS,
  readPobPersistentSourceValue, resolvePobPersistentAuraGem, resolvePersistentDeployment,
} from '../src/skills/pob-persistent-effect-rules.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {incoming, outgoing} from '../src/combat/defense.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {loseResources, paySkillCost, paymentPool, takeHit, tickDelayedLifeLoss, tickRecovery} from '../src/combat/survival.mjs';

const addedIds = [
  'pob-tempest-shield', 'pob-mana-infused-staff', 'pob-icicle-mine',
  'pob-icicle-mine-alt-x', 'pob-icicle-mine-alt-y', 'pob-arctic-armour',
  'pob-smoke-mine', 'pob-pyroclast-mine', 'pob-pyroclast-mine-alt-x',
  'pob-blood-and-sand', 'pob-flesh-and-stone', 'pob-pride',
  'pob-stormblast-mine', 'pob-spellslinger', 'pob-petrified-blood',
  'pob-automation', 'pob-autoexertion',
];
const excludedIds = ['pob-war-banner', 'pob-dread-banner', 'pob-defiance-banner', 'pob-temporal-rift'];

const near = (actual, expected, label) => assert.ok(
  Number.isFinite(actual) && Math.abs(actual - expected) < 1e-8,
  label + ': expected ' + expected + ', got ' + actual,
);

function prepared({staff = false, shield = false} = {}) {
  const state = createGame('witch', 6814);
  state.level = 100;
  equipGemAttributes(state);
  if (staff) {
    const weapon = generateItem(state, 100, 'normal', 'weapon', 'staff');
    weapon.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
    state.equipment.weapon = weapon;
  }
  if (shield) state.equipment.offhand = generateItem(state, 100, 'normal', 'offhand');
  return state;
}

function socketPersistent(state, id, {quality = 0, index = 1} = {}) {
  const level = Math.min(20, GEM_LEVEL_DATA[id].naturalMaxLevel ?? 20);
  const instance = createGemInstance(state, id, {level, quality});
  const weapon = state.equipment.weapon;
  if (weapon.sockets.colors.length <= index) resizeSocketLayout(weapon, index + 1);
  weapon.sockets.linkGroups = [weapon.sockets.colors.map((_, socketIndex) => socketIndex)];
  const result = perform(state, 'gem-socket', {slot:'weapon', index, id:instance.id});
  assert.equal(result.ok, true, result.message);
  return {instance, index};
}

function removePersistent(state, socket) {
  const result = perform(state, 'gem-unsocket', {slot:'weapon', index:socket.index});
  assert.equal(result.ok, true, result.message);
}

function sourceEffect(id, targetStatsField, level) {
  const gem = POB_PERSISTENT_EFFECT_GEMS.find(entry => entry.id === id);
  const rule = gem.supportedEffectRules.find(entry => entry.targetStatsField === targetStatsField);
  assert.ok(rule, id + ' has a supported ' + targetStatsField + ' rule');
  return readPobPersistentSourceValue(id, rule.sourcePath, level) * rule.scale;
}

function manaBudget(id, level, stats) {
  const reservation = resolvePobPersistentAuraGem(id, level).reservation;
  const raw = reservation.manaFlat ?? stats.maxMana * reservation.manaPct;
  const efficiency = reservation.manaPctUnmodifiable ? 1 : 1 + (stats.manaReservationEfficiency || 0);
  return Math.max(0, Math.ceil(raw / efficiency - 1e-9));
}

test('persistent effect catalog contains the 19 aura entries and 17 additional current effects', () => {
  assert.equal(POB_PERSISTENT_AURA_GEMS.length, 19);
  assert.deepEqual(POB_PERSISTENT_EFFECT_GEMS.slice(-addedIds.length).map(gem => gem.id), addedIds);
  assert.equal(POB_PERSISTENT_EFFECT_GEMS.length, 36);
  assert.equal(new Set(POB_PERSISTENT_EFFECT_GEMS.map(gem => gem.id)).size, 36);
  for (const id of excludedIds) assert.equal(POB_PERSISTENT_EFFECT_GEMS.some(gem => gem.id === id), false, id);
});

test('new adapters classify PoB sources and resolve level-scaled effects and reservations', () => {
  for (const id of addedIds) {
    const gem = POB_PERSISTENT_EFFECT_GEMS.find(entry => entry.id === id);
    const catalog = POB_ACTIVE_GEMS.find(entry => entry.id === id);
    const data = GEM_LEVEL_DATA[id];
    assert.ok(gem && catalog && data, id + ' has source data');
    assert.equal(catalog.category, 'persistent');
    assert.equal(gem.effectId, catalog.effectId);
    assert.equal(gem.source, catalog.source);
    assert.ok(gem.unsupportedMechanics.every(item => item.reason && item.sourcePath), id + ' explains each excluded source stat');

    const classified = new Set([
      ...gem.supportedEffectRules.map(rule => rule.statId),
      ...gem.deploymentEffectRules.map(rule => rule.statId),
      ...gem.hitEffectRules.map(rule => rule.statId),
      ...gem.reservationEffectRules.map(rule => rule.statId),
      ...gem.unsupportedMechanics.map(rule => rule.statId),
    ]);
    for (const statId of gem.sourceStatIds) assert.ok(classified.has(statId), id + ' classifies ' + statId);
    for (const rule of [...gem.supportedEffectRules, ...gem.deploymentEffectRules, ...gem.hitEffectRules, ...gem.reservationEffectRules, ...gem.unsupportedMechanics]) {
      if (!gem.sourceStatIds.includes(rule.statId)) continue;
      for (const level of [1, 20]) {
        assert.ok(Number.isFinite(readPobPersistentSourceValue(id, rule.sourcePath, level)), id + ' reads ' + rule.statId);
      }
    }

    const qualityClassified = new Set([
      ...gem.qualityEffectRules.map(rule => rule.statId),
      ...gem.deploymentEffectRules.filter(rule => rule.qualityPath).map(rule => rule.statId),
      ...gem.unsupportedQualityMechanics.map(rule => rule.statId),
    ]);
    for (const statId of Object.keys(data.qualityStats ?? {})) assert.ok(qualityClassified.has(statId), id + ' classifies quality ' + statId);
    const resolved = resolvePobPersistentAuraGem(id, 20, 20);
    near(resolved.reservation.manaPct, data.levelRows[19].manaReservationPercent / 100, id + ' mana reservation');
    near(resolved.reservation.lifePct, data.levelRows[19].lifeReservationPercent / 100, id + ' life reservation');
  }

  assert.equal(resolvePobPersistentAuraGem('pob-herald-of-ash', 20).stats.extraPhysFire, .2);
  const heraldOfIce = resolvePobPersistentAuraGem('pob-herald-of-ice', 20).stats;
  near(heraldOfIce.attackColdMin ?? heraldOfIce.spellColdMin, .2, 'Herald of Ice attack or spell minimum damage');
  near(heraldOfIce.spellColdMin ?? heraldOfIce.attackColdMin, .2, 'Herald of Ice spell or attack minimum damage');
  const heraldOfThunder = resolvePobPersistentAuraGem('pob-herald-of-thunder', 20).stats;
  near(heraldOfThunder.attackLightningMax ?? heraldOfThunder.spellLightningMax, .4, 'Herald of Thunder attack or spell maximum damage');
  near(heraldOfThunder.spellLightningMax ?? heraldOfThunder.attackLightningMax, .4, 'Herald of Thunder spell or attack maximum damage');
  assert.equal(resolvePobPersistentAuraGem('pob-tempest-shield', 20).stats.spellBlock, .25);
  const staff = resolvePobPersistentAuraGem('pob-mana-infused-staff', 20);
  assert.equal(staff.stats.block, .24);
  assert.equal(staff.stats.lightningDamageFromMaxManaPct, .73);
  assert.equal(staff.reservation.manaPctUnmodifiable, true);
  const smokeMine = POB_PERSISTENT_EFFECT_GEMS.find(gem => gem.id === 'pob-smoke-mine');
  assert.deepEqual(smokeMine.sourceMissingMechanics, []);
  assert.equal(resolvePobPersistentAuraGem(smokeMine.id, 20).stats.movementSpeed, undefined);
  const smoke = resolvePersistentDeployment(smokeMine.id, 20, 20);
  const data = GEM_LEVEL_DATA[smokeMine.id];
  const velocity = 'base_movement_velocity_+%';
  near(smoke.movementSpeed, (data.levelRows[19].statValues[velocity] + 20 * data.qualityStats[velocity]) / 100, 'Smoke Mine detonation speed');
  assert.equal(smoke.mineDuration, 8);
  assert.equal(smoke.buffDuration, 1);
  assert.equal(smoke.smokeDuration, data.levelRows[19].statValues.base_skill_effect_duration / 1000);
  assert.deepEqual(POB_PERSISTENT_EFFECT_GEMS.find(gem => gem.id === 'pob-arctic-armour').sourceMissingMechanics, []);
});

test('equipped instances apply supported effects and reserve the source-level mana cost', () => {
  const cases = [
    {id:'pob-arctic-armour'}, {id:'pob-smoke-mine'},
    {id:'pob-herald-of-ash', field:'extraPhysFire'},
    {id:'pob-herald-of-ice', damageType:'cold'},
    {id:'pob-herald-of-thunder', damageType:'lightning'},
    {id:'pob-blood-and-sand'}, {id:'pob-flesh-and-stone'}, {id:'pob-pride'}, {id:'pob-petrified-blood'},
    {id:'pob-tempest-shield', field:'spellBlock', shield:true},
    {id:'pob-mana-infused-staff', damageType:'lightning', staff:true},
  ];
  for (const entry of cases) {
    const state = prepared({staff:entry.staff, shield:entry.shield});
    const baseline = getStats(state);
    const socket = socketPersistent(state, entry.id);
    const active = getStats(state);
    const status = active.persistentSkillStatus[socket.instance.id];
    assert.equal(status.active, true, entry.id + ' activates from an equipped instance');
    if (entry.id === 'pob-smoke-mine') assert.equal(active.movementSpeed, baseline.movementSpeed);
    assert.equal(active.manaCap, baseline.manaCap - manaBudget(entry.id, socket.instance.level, active));
    assert.deepEqual(status.unsupportedMechanics, POB_PERSISTENT_EFFECT_GEMS.find(gem => gem.id === entry.id).unsupportedMechanics);
    if (entry.field) near(active[entry.field] - baseline[entry.field], sourceEffect(entry.id, entry.field, socket.instance.level), entry.id + ' effect');
    if (entry.damageType) assert.ok(active.damageParts[entry.damageType] > baseline.damageParts[entry.damageType], entry.id + ' adds damage of its mapped type');
    if (entry.id === 'pob-blood-and-sand') {
      assert.equal(status.stance, 'blood');
    }
    removePersistent(state, socket);
    const removed = getStats(state);
    assert.equal(removed.manaCap, baseline.manaCap, entry.id + ' releases reservation on removal');
    if (entry.field) near(removed[entry.field], baseline[entry.field], entry.id + ' removes its effect');
    if (entry.damageType) near(removed.damageParts[entry.damageType], baseline.damageParts[entry.damageType], entry.id + ' removes its damage');
  }
});

test('Arctic Armour source freeze immunity reaches the live player-ailment consumer', () => {
  const state = prepared();
  state.activeMap = {item:{layout:1, mods:[{id:'empowered'}]}};
  state.playerAilments = newPlayerAilments();
  const baseline = getStats(state);
  const {instance} = socketPersistent(state, 'pob-arctic-armour');
  const active = getStats(state);
  const rule = POB_PERSISTENT_EFFECT_GEMS.find(gem => gem.id === 'pob-arctic-armour')
    .supportedEffectRules.find(entry => entry.targetStatsField === 'freezeAvoidance');

  assert.equal(rule.statId, 'base_immune_to_freeze');
  assert.equal(GEM_LEVEL_DATA['pob-arctic-armour'].sourceSkillDefinition.stats.includes(rule.statId), true);
  near(active.freezeAvoidance - baseline.freezeAvoidance, 1, 'PoB Arctic Armour freeze immunity');
  assert.equal(active.persistentSkillStatus[instance.id].active, true);

  inflictPlayerAilment(state, {...active, enemyAilmentChance:1}, 100, false, () => 0);
  assert.equal(state.playerAilments.freeze, 0, 'Arctic Armour prevents the source cold freeze');
  assert.equal(state.playerAilments.chill, 2, 'freeze immunity does not suppress the separate chill effect');
});

test('Blood and Sand changes only melee area damage and coverage and shares its switch with Flesh and Stone', () => {
  const state = createGame('duelist', 6801);
  state.level = 100;
  equipGemAttributes(state);
  assert.ok(perform(state, 'skill', {skillId:'cleave'}).ok);
  const baseline = getStats(state);
  const blood = socketPersistent(state, 'pob-blood-and-sand', {quality:20});
  const flesh = socketPersistent(state, 'pob-flesh-and-stone', {index:2});
  const active = getStats(state);
  const status = active.persistentSkillStatus[blood.instance.id];
  const data = GEM_LEVEL_DATA['pob-blood-and-sand'];
  const row = data.levelRows[status.level - 1];
  const damage = row.statValues['blood_sand_stance_melee_skills_area_damage_+%_final_in_blood_stance'];
  const area = row.statValues['blood_sand_stance_melee_skills_area_of_effect_+%_final_in_sand_stance'];
  assert.equal(active.stance, 'blood');
  near(active.skillMultiplier, baseline.skillMultiplier * (1 + damage / 100), 'blood damage');
  near(active.areaOfEffectPct, (1 + baseline.areaOfEffectPct) * .95 - 1, 'blood coverage');
  const member = equippedGemGroups(state).flatMap(group => group.members).find(entry => entry.instance === blood.instance);
  const recovery = row.statValues['base_cooldown_speed_+%'] + Math.trunc(data.qualityStats['base_cooldown_speed_+%'] * (20 + member.qualityBonus));
  assert.ok(perform(state, 'gem-stance', {instanceId:blood.instance.id}).ok);
  near(state.stanceReadyAt, row.cooldown / (1 + recovery / 100 + active.globalCooldownRecovery), 'stance recovery');
  const sand = getStats(state);
  assert.equal(sand.persistentSkillStatus[flesh.instance.id].stance, 'sand');
  near(sand.skillMultiplier, baseline.skillMultiplier * .95, 'sand damage');
  near(sand.areaOfEffectPct, (1 + baseline.areaOfEffectPct) * (1 + area / 100) - 1, 'sand coverage');
  assert.equal(perform(state, 'gem-stance', {instanceId:flesh.instance.id}).ok, false);
  const restored = deserializeGame(serializeGame(state));
  assert.equal(restored.stance, 'sand');
  assert.equal(restored.stanceReadyAt, state.stanceReadyAt);
  restored.running = true;
  claimOffline(restored, 3);
  assert.ok(perform(restored, 'gem-stance', {instanceId:flesh.instance.id}).ok);
  assert.equal(getStats(restored).stance, 'blood');
  for (const gem of [blood, flesh]) assert.equal(restored.gemRuntime[gem.instance.id].castCount, 0);
  const forged = structuredClone(state);
  forged.stance = 'unknown';
  assert.throws(() => deserializeGame(serializeGame(forged)), /姿态/);
  const witch = prepared();
  const spell = getStats(witch);
  socketPersistent(witch, 'pob-blood-and-sand');
  assert.equal(getStats(witch).skillMultiplier, spell.skillMultiplier);
});

test('Flesh and Stone changes incoming hits in Sand and physical hits only in Blood', () => {
  const state = prepared();
  const baseline = getStats(state);
  const {instance} = socketPersistent(state, 'pob-flesh-and-stone');
  const active = getStats(state);
  const row = GEM_LEVEL_DATA[instance.definitionId].levelRows[instance.level - 1];
  const blood = row.statValues['flesh_stone_blood_stance_enemies_physical_damage_taken_when_hit_+%_final_from_player_distance'];
  const sand = row.statValues['flesh_stone_sand_stance_damage_taken_+%_final_from_distance_from_enemy_hits'];
  const enemy = {hp:1000, ailments:[], startedAt:0};
  near(outgoing(state, enemy, 100, {physical:100}, undefined, active), 100 + blood, 'blood physical hit');
  near(outgoing(state, enemy, 100, {fire:100}, undefined, active), 100, 'elemental');
  near(outgoing(state, enemy, 100, null, 'bleed', active), 100, 'bleed');
  near(incoming(state, active, 100), incoming(state, baseline, 100), 'blood defence');
  assert.ok(perform(state, 'gem-stance', {instanceId:instance.id}).ok);
  const switched = getStats(state);
  near(outgoing(state, enemy, 100, {physical:100}, undefined, switched), 100, 'sand physical hit');
  near(incoming(state, switched, 100), incoming(state, baseline, 100) * (1 + sand / 100), 'sand defence');
  assert.ok(perform(state, 'gem-reservation', {instanceId:instance.id, pool:'none'}).ok);
  assert.equal(getStats(state).manaCap, baseline.manaCap);
  assert.equal(getStats(state).persistentSkillStatus[instance.id].enabled, false);
  const loaded = deserializeGame(serializeGame(state));
  assert.equal(loaded.gemRuntime[instance.id].reservationPool, 'none');
  near(incoming(loaded, getStats(loaded), 100), incoming(state, baseline, 100), 'disabled defence');
  assert.ok(perform(loaded, 'gem-reservation', {instanceId:instance.id, pool:'mana'}).ok);
  assert.equal(getStats(loaded).stance, 'sand');
});

test('Pride keeps its ramping enemy physical-damage-taken effect off player damage stats', () => {
  const state = prepared();
  const baseline = getStats(state);
  const {instance} = socketPersistent(state, 'pob-pride');
  const active = getStats(state);
  const row = GEM_LEVEL_DATA['pob-pride'].levelRows[instance.level - 1];
  const status = active.persistentSkillStatus[instance.id];

  assert.equal(row.statValues['physical_damage_aura_nearby_enemies_physical_damage_taken_+%'], 19);
  assert.equal(row.statValues['physical_damage_aura_nearby_enemies_physical_damage_taken_+%_max'], 39);
  assert.equal(active.damagePct, baseline.damagePct);
  assert.equal(active.physicalPct, baseline.physicalPct);
  assert.equal(status.enemyPhysicalDamageTakenPct, .19);
  assert.equal(status.enemyPhysicalDamageTakenMaxPct, .39);
  assert.equal(status.sourceMissingMechanics.some(item => item.mechanicId === 'pride_enemy_aura_application'), false);
  const enemy = {hp:100000,maxHp:100000,startedAt:9,actions:0,ailments:[]};
  const combat = {elapsed:9,zoneId:0};
  for (const seconds of [0, 2, 4, 8]) {
    combat.elapsed = enemy.startedAt + seconds;
    enemy.actions = 100 - seconds;
    const expected = 119 + 20 * Math.min(1, seconds / 4);
    near(outgoing(combat, enemy, 100, {physical:100}, undefined, active), expected, 'Pride hit');
    near(outgoing(combat, enemy, 100, null, 'bleed', active), expected, 'Pride bleeding');
    near(outgoing(combat, enemy, 100, {fire:100}, undefined, active), 100, 'Pride elemental');
  }
});

test('Petrified Blood defers only hit life below half and pays the quality-adjusted loss over four seconds', () => {
  const state = prepared();
  const {instance} = socketPersistent(state, 'pob-petrified-blood', {quality:20});
  const stats = getStats(state);
  const source = GEM_LEVEL_DATA[instance.definitionId];
  const member = equippedGemGroups(state).flatMap(group => group.members).find(entry => entry.instance === instance);
  const field = 'petrified_blood_%_prevented_life_loss_to_lose_over_time';
  const delayed = (source.levelRows[19].statValues[field] + Math.trunc((20 + member.qualityBonus) * source.qualityStats[field])) / 100;
  near(stats.delayedLifeLossPct, delayed, 'quality-adjusted fraction');
  const half = stats.fullLife / 2;
  state.barrier = 10;
  state.playerHp = half + 20;
  near(takeHit(state, stats, 130), 80, 'shield first, 20 above half and 60 below half');
  near(state.playerHp, half - 60, 'immediate life');
  near(state.lastWound.prevented, 40, 'prevented portion');
  assert.equal(state.delayedLifeLoss.length, 1);
  const pending = structuredClone(state.delayedLifeLoss);
  near(loseResources(state, stats, 10), 10, 'damage over time');
  assert.deepEqual(state.delayedLifeLoss, pending);
  const restored = deserializeGame(serializeGame(state));
  assert.deepEqual(restored.delayedLifeLoss, pending);
  const forged = structuredClone(state);
  forged.delayedLifeLoss[0].ticks = 17;
  assert.throws(() => deserializeGame(serializeGame(forged)), /石化之血/);
  const initial = restored.playerHp;
  for (let tick = 1; tick <= 16; tick++) {
    tickDelayedLifeLoss(restored);
    near(restored.playerHp, initial - 40 * delayed * tick / 16, 'deferred loss ' + tick);
  }
  assert.deepEqual(restored.delayedLifeLoss, []);
  state.running = true;
  state.autoFlask = false;
  const offline = structuredClone(state);
  for (let tick = 0; tick < 16; tick++) advanceGame(state, .25);
  claimOffline(offline, 4);
  assert.ok(offline.delayedLifeLoss.length > 0, 'later enemy hits create their own installments');
  assert.ok(offline.delayedLifeLoss.every(entry => entry.perTick !== pending[0].perTick));
  for (const field of ['delayedLifeLoss','playerHp','mana','gemRuntime','gemInstances','enemy','elapsed','seed','kills','xp','allies','deployments']) {
    assert.deepEqual(offline[field], state[field], field);
  }
});

test('Petrified Blood caps non-flask recovery and charges extra life only above half', () => {
  const state = prepared();
  socketPersistent(state, 'pob-petrified-blood');
  const stats = getStats(state);
  const half = stats.fullLife / 2;
  state.playerHp = half - 1;
  state.mana = stats.manaCap;
  tickRecovery(state, {...stats, regen:200}, .25);
  assert.equal(state.playerHp, half);
  const payment = {...stats, manaCost:12};
  assert.ok(paySkillCost(state, payment, paymentPool(state, payment, false)));
  assert.equal(state.playerHp, half);
  const above = half + 100;
  state.playerHp = above;
  tickRecovery(state, {...stats, regen:200}, .25);
  assert.equal(state.playerHp, above);
  assert.ok(paySkillCost(state, payment, paymentPool(state, payment, false)));
  assert.equal(state.playerHp, above - Math.round(12 * .4));
  assert.equal(state.mana, stats.manaCap - 24);
  const beforeFailure = state.playerHp;
  state.mana = 0;
  assert.equal(paySkillCost(state, payment, 'mana'), false);
  assert.equal(state.playerHp, beforeFailure);
  state.playerHp = half;
  state.running = true;
  state.flaskHealing = 1;
  state.flaskHealingRate = 100;
  advanceGame(state, .25);
  assert.ok(state.playerHp > half, 'flask recovery can cross the low-life threshold');
});

test('Arctic Armour reduces stationary fire and physical hits and chills after movement and incoming hits', () => {
  const state = prepared();
  const baseline = getStats(state);
  const {instance} = socketPersistent(state, 'pob-arctic-armour', {quality:20});
  const active = getStats(state);
  const row = GEM_LEVEL_DATA[instance.definitionId].levelRows[19];
  near(incoming(state, active, 100, false, true), incoming(state, baseline, 100, false, true) * .79, 'physical');
  near(incoming(state, active, 100, true, false), incoming(state, baseline, 100, true, false) * .8, 'fire');
  state.zoneId = 1;
  near(incoming(state, active, 100, true, false), incoming(state, baseline, 100, true, false), 'cold');
  state.zoneId = 0;
  state.recent.movement = state.elapsed;
  near(incoming(state, active, 100), incoming(state, baseline, 100), 'movement');
  assert.ok(perform(state, 'skill', {skillId:'pob-flame-dash'}).ok);
  state.running = true;
  state.mana = active.manaCap;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e8, maxHp:1e8, damage:1, interval:10});
  state.gemRuntime[state.equipment.weapon.sockets.gemIds[0]].actionTimer = 1;
  advanceGame(state, .25);
  assert.equal(state.recent.movement, state.elapsed);
  near(state.enemy.chillTime, row.statValues.base_skill_effect_duration / 1000 * (1 + active.arcticDurationPct), 'chilled ground');
  state.enemy.chillTime = 0;
  for (let i = 0; i < 3 && !state.enemy.chillTime; i++) {
    state.enemyTimer = 10;
    advanceGame(state, .25);
  }
  assert.equal(state.enemy.chillTime, .5);
});

test('shield and staff requirements suspend reservation until matching equipment is worn', () => {
  for (const [id, requirement] of [['pob-tempest-shield', 'shield'], ['pob-mana-infused-staff', 'staff']]) {
    const state = prepared();
    const baseline = getStats(state);
    const {instance} = socketPersistent(state, id);
    const paused = getStats(state);
    assert.equal(paused.persistentSkillStatus[instance.id].active, false);
    assert.match(paused.persistentSkillStatus[instance.id].pauseReason, /盾牌|长杖/u);
    assert.equal(paused.manaCap, baseline.manaCap);
    if (requirement === 'shield') state.equipment.offhand = generateItem(state, 100, 'normal', 'offhand');
    else {
      const weapon = generateItem(state, 100, 'normal', 'weapon', 'staff');
      weapon.sockets = state.equipment.weapon.sockets;
      state.equipment.weapon = weapon;
    }
    assert.equal(getStats(state).persistentSkillStatus[instance.id].active, true);
  }
});

test('Mana-Infused Staff unmodifiable reservation bypasses mana efficiency', () => {
  const resolved = resolvePobPersistentAuraGem('pob-mana-infused-staff', 20);
  const stats = {
    intelligence:0, maxMana:1000, manaCap:1000, maxHp:1000,
    manaReservationEfficiency:.5, auraEffectPct:0,
  };
  applyAuras({}, stats, null, [{
    ...resolved, instanceId:'mana-staff-instance', pool:'mana', enabled:true,
  }]);
  assert.equal(stats.manaCap, 700);
  assert.equal(stats.persistentSkillStatus['mana-staff-instance'].reservation.cost, 300);
});
