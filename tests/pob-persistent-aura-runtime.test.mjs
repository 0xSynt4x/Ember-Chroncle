import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, createGame, deserializeGame, getStats, monsterStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {resizeSocketLayout} from '../src/items/socket-layout.mjs';
import {
  POB_PERSISTENT_AURA_GEMS, readPobPersistentSourceValue, resolvePobPersistentAuraGem,
} from '../src/skills/pob-persistent-effect-rules.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const EXPECTED_IDS = [
  'pob-haste', 'pob-purity-of-elements', 'pob-vitality', 'pob-discipline', 'pob-grace',
  'pob-determination', 'pob-anger', 'pob-herald-of-ash', 'pob-herald-of-ice',
  'pob-herald-of-thunder', 'pob-hatred', 'pob-wrath', 'pob-clarity',
  'pob-purity-of-fire', 'pob-purity-of-ice', 'pob-purity-of-lightning', 'pob-precision',
  'pob-malevolence', 'pob-zealotry',
];

const near = (actual, expected, label) => assert.ok(
  Number.isFinite(actual) && Math.abs(actual - expected) < 1e-8,
  label + ': expected ' + expected + ', got ' + actual,
);

function prepared(classId = 'ranger', {attributes = true} = {}) {
  const state = createGame(classId, 9303);
  state.level = 100;
  if (attributes) equipGemAttributes(state);
  return state;
}

function prepareWeaponSockets(state, count) {
  const weapon = state.equipment.weapon;
  if (weapon.sockets.colors.length < count) resizeSocketLayout(weapon, count);
  weapon.sockets.linkGroups = [weapon.sockets.colors.map((_, index) => index)];
  return weapon;
}

function createPersistentInstance(state, id, {level = 20, quality = 0} = {}) {
  return createGemInstance(state, id, {level, quality});
}

function socketInstance(state, instance, index) {
  const weapon = prepareWeaponSockets(state, index + 1);
  const result = perform(state, 'gem-socket', {slot: 'weapon', index, id: instance.id});
  assert.equal(result.ok, true, result.message);
  assert.equal(weapon.sockets.gemIds[index], instance.id, instance.definitionId + ' socket reference');
  const runtime = gemRuntimeFor(state, instance.id);
  assert.equal(runtime.reservationPool, 'mana', instance.definitionId + ' defaults to the mana pool');
  return {weapon, index};
}

function equipPersistent(state, id, options = {}) {
  const instance = createPersistentInstance(state, id, options);
  const socket = socketInstance(state, instance, options.index ?? 1);
  return {instance, ...socket};
}

function unsocketPersistent(state, socket) {
  const result = perform(state, 'gem-unsocket', {slot: 'weapon', index: socket.index});
  assert.equal(result.ok, true, result.message);
  return result;
}

function effectRule(id, targetStatsField) {
  const gem = POB_PERSISTENT_AURA_GEMS.find(entry => entry.id === id);
  assert.ok(gem, 'missing persistent aura definition ' + id);
  const rule = gem.supportedEffectRules.find(entry => entry.targetStatsField === targetStatsField);
  assert.ok(rule, 'missing supported ' + targetStatsField + ' rule on ' + id);
  return rule;
}

function sourceEffect(id, field, level) {
  const rule = effectRule(id, field);
  return readPobPersistentSourceValue(id, rule.sourcePath, level) * rule.scale;
}

function manaBudget(instance, stats) {
  const {reservation} = resolvePobPersistentAuraGem(instance.definitionId, instance.level, instance.quality);
  const base = reservation.manaFlat ?? stats.maxMana * reservation.manaPct;
  return Math.max(0, Math.ceil(base / (1 + (stats.manaReservationEfficiency || 0)) - 1e-9));
}

test('19 PoB persistent gems activate from equipped instances and reserve their source-level mana', () => {
  assert.deepEqual(POB_PERSISTENT_AURA_GEMS.map(gem => gem.id), EXPECTED_IDS);
  assert.equal(new Set(POB_PERSISTENT_AURA_GEMS.map(gem => gem.id)).size, 19);

  for (const id of EXPECTED_IDS) {
    const state = prepared();
    const baseline = getStats(state);
    const {instance, index} = equipPersistent(state, id);
    const active = getStats(state);
    assert.equal(instance.level, 20, id + ' keeps its trained instance level');
    assert.equal(active.maxMana, baseline.maxMana, id + ' does not change the maximum mana source');
    assert.equal(
      baseline.manaCap - active.manaCap, manaBudget(instance, active),
      id + ' reserves the exact PoB level-table mana budget when equipped',
    );

    unsocketPersistent(state, {index});
    assert.equal(getStats(state).manaCap, baseline.manaCap, id + ' releases its reservation when unequipped');
  }
});

test('Haste reads its effective PoB speed rows and unequipping removes its effect', () => {
  const state = prepared();
  const baseline = getStats(state);
  const {instance, index} = equipPersistent(state, 'pob-haste');
  const active = getStats(state);
  const level = instance.level;

  near(active.attackSpeed - baseline.attackSpeed, sourceEffect('pob-haste', 'attackSpeed', level), 'Haste attack speed');
  near(active.castSpeed - baseline.castSpeed, sourceEffect('pob-haste', 'castSpeed', level), 'Haste cast speed');
  near(active.movementSpeed - baseline.movementSpeed, sourceEffect('pob-haste', 'movementSpeed', level), 'Haste movement speed');
  assert.ok(active.interval < baseline.interval, 'the speed bonus changes the combat interval');

  unsocketPersistent(state, {index});
  const unequipped = getStats(state);
  near(unequipped.attackSpeed, baseline.attackSpeed, 'unequipped Haste attack speed');
  near(unequipped.interval, baseline.interval, 'unequipped Haste combat interval');
});

test('Purity of Elements reads its PoB resistance source into defensive combat stats', () => {
  const state = prepared();
  const baseline = getStats(state);
  const {instance} = equipPersistent(state, 'pob-purity-of-elements');
  const active = getStats(state);

  near(
    active.resistance - baseline.resistance,
    sourceEffect('pob-purity-of-elements', 'resistance', instance.level),
    'PoB elemental resistance bonus',
  );
  assert.ok(active.fireResistance > baseline.fireResistance);
  assert.ok(active.coldResistance > baseline.coldResistance);
  assert.ok(active.lightningResistance > baseline.lightningResistance);
});

test('Vitality reads PoB life regeneration and heals the character during combat ticks', () => {
  const state = prepared();
  const baseline = getStats(state);
  const {instance} = equipPersistent(state, 'pob-vitality');
  const active = getStats(state);
  near(active.regen - baseline.regen, sourceEffect('pob-vitality', 'regen', instance.level), 'PoB life regeneration');

  const foe = {
    ...monsterStats({id:0, level:1}),
    name:'持续回复回归木桩', isBoss:false, actions:0, ailments:[], chill:0, chillTime:0,
    shock:0, shockTime:0, stun:0, intimidateUntil:0, blindUntil:0, blindEvasionReduction:0,
    startedAt:state.elapsed, directDamage:0, dotDamage:0, cullDamage:0, hp:1e30, maxHp:1e30, interval:Infinity,
  };
  state.enemy = foe;
  state.running = true;
  state.playerHp = active.maxHp / 2;
  const hpBefore = state.playerHp;
  advanceGame(state, .25);
  near(state.playerHp - hpBefore, active.regen * .25, 'Vitality recovery applied by the combat tick');
});

test('Discipline applies PoB energy shield and recharge values to an equipped instance', () => {
  const state = prepared('witch');
  const baseline = getStats(state);
  const {instance, index} = equipPersistent(state, 'pob-discipline');
  const active = getStats(state);

  near(
    active.energyShield - baseline.energyShield,
    sourceEffect('pob-discipline', 'energyShield', instance.level) *
      (1 + active.intelligence * .002 + active.energyShieldPct),
    'Discipline maximum energy shield after player scaling',
  );
  near(
    active.energyShieldRechargePct - baseline.energyShieldRechargePct,
    sourceEffect('pob-discipline', 'energyShieldRechargePct', instance.level),
    'Discipline energy shield recharge increase from PoB',
  );
  assert.ok(active.chargeRate > baseline.chargeRate, 'Discipline increases the engine energy shield recharge rate');

  state.enemy = {
    ...monsterStats({id:0, level:1}),
    name:'纪律充能回归木桩', isBoss:false, actions:0, ailments:[], chill:0, chillTime:0,
    shock:0, shockTime:0, stun:0, intimidateUntil:0, blindUntil:0, blindEvasionReduction:0,
    startedAt:state.elapsed, directDamage:0, dotDamage:0, cullDamage:0, hp:1e30, maxHp:1e30, interval:Infinity,
  };
  state.barrier = 0;
  state.lastDamageAt = state.elapsed - active.chargeDelay;
  state.running = true;
  advanceGame(state, .25);
  near(state.barrier, active.chargeRate * .25, 'Discipline recharge applied during the combat tick');

  unsocketPersistent(state, {index});
  const unequipped = getStats(state);
  near(unequipped.energyShield, baseline.energyShield, 'unequipped Discipline maximum energy shield');
  near(unequipped.energyShieldRechargePct, baseline.energyShieldRechargePct, 'unequipped Discipline recharge increase');
  near(unequipped.chargeRate, baseline.chargeRate, 'unequipped Discipline recharge rate');
});

test('Anger coalesces equal attack and spell source values into one added-fire combat packet', () => {
  const state = prepared();
  const baseline = getStats(state);
  const {instance, index} = equipPersistent(state, 'pob-anger');
  const active = getStats(state);

  near(active.fireMin - baseline.fireMin, sourceEffect('pob-anger', 'fireMin', instance.level), 'Anger minimum added fire');
  near(active.fireMax - baseline.fireMax, sourceEffect('pob-anger', 'fireMax', instance.level), 'Anger maximum added fire');
  assert.ok(active.damageParts.fire > baseline.damageParts.fire, 'the hit contains more fire damage');
  assert.ok(active.hitPaths.some(packet => packet.path.includes('fire')), 'the combat hit records a fire packet');

  unsocketPersistent(state, {index});
  assert.equal(getStats(state).damageParts.fire, baseline.damageParts.fire, 'unequipped Anger removes its added-fire packet');
});

test('Zealotry spell critical chance reaches the final spell crit calculation', () => {
  const state = prepared('witch');
  const baseline = getStats(state);
  const {instance} = equipPersistent(state, 'pob-zealotry');
  const active = getStats(state);

  near((active.spellCritChancePct || 0) - (baseline.spellCritChancePct || 0), sourceEffect('pob-zealotry', 'spellCritChancePct', instance.level), 'PoB spell critical increase');
  assert.ok(active.critChance > baseline.critChance, 'final spell critical chance includes Zealotry');
});

test('flat reservation gems use the PoB fixed mana values at level one', () => {
  for (const [id, expected] of [['pob-vitality', 28], ['pob-clarity', 34], ['pob-precision', 22]]) {
    const state = prepared();
    const baseline = getStats(state);
    const {instance} = equipPersistent(state, id, {level:1});
    const stats = getStats(state);
    const source = resolvePobPersistentAuraGem(id, instance.level).reservation;
    assert.equal(source.manaFlat, expected, id + ' level 1 PoB source value');
    assert.equal(baseline.manaCap - stats.manaCap, expected, id + ' level 1 actual flat reservation');
  }
});

test('PoB percentage reservation is reduced by allocated mana reservation efficiency', () => {
  const state = prepared();
  state.allocated = ['pob-6799'];
  const baseline = getStats(state);
  assert.equal(baseline.manaReservationEfficiency, .16, 'Charisma grants its PoB reservation efficiency');

  const {instance} = equipPersistent(state, 'pob-haste');
  const active = getStats(state);
  assert.equal(baseline.manaCap - active.manaCap, manaBudget(instance, active));
  assert.ok(active.manaCap > baseline.manaCap - Math.ceil(active.maxMana * .5), 'the efficiency discount lowers Haste reservation');
});

test('quality adds only source-supported elemental resistance and extra physical as cold', () => {
  const qualityState = prepared();
  const {instance:qualityGem} = equipPersistent(qualityState, 'pob-purity-of-elements', {quality:20});
  const qualityStats = getStats(qualityState);
  assert.ok(qualityStats.resistance > sourceEffect('pob-purity-of-elements', 'resistance', qualityGem.level));
  const reloadedQuality = deserializeGame(serializeGame(qualityState));
  assert.equal(reloadedQuality.gemInstances[qualityGem.id].quality, 20, 'supported quality survives save/load');
  assert.deepEqual(getStats(reloadedQuality), qualityStats, 'quality-scaled persistent effect survives save/load');

  const hatredState = prepared('warrior');
  const before = getStats(hatredState);
  const {instance:hatredGem} = equipPersistent(hatredState, 'pob-hatred');
  const after = getStats(hatredState);
  assert.ok(after.damageParts.cold > before.damageParts.cold, 'Hatred adds cold damage from physical damage');
  assert.ok(after.damageParts.physical > 0, 'gain as extra cold keeps the physical damage');
  near(after.extraPhysCold, sourceEffect('pob-hatred', 'extraPhysCold', hatredGem.level), 'PoB gain as extra cold ratio');
});

test('an equipped gem pauses below its PoB attribute requirement and resumes after attributes are equipped', () => {
  const id = 'pob-determination';
  const state = prepared('witch', {attributes:false});
  const baseline = getStats(state);
  const requiredStrength = GEM_LEVEL_DATA[id].attributeRequirements[19].strength;
  assert.ok(baseline.strength < requiredStrength, 'the fixture starts below the level-20 strength requirement');

  const {instance, index} = equipPersistent(state, id);
  const paused = getStats(state);
  near(paused.armorPct, baseline.armorPct, 'paused Determination armour bonus');
  assert.equal(paused.manaCap, baseline.manaCap, 'a gem paused by attributes does not reserve mana');

  equipGemAttributes(state);
  const unreservedCopy = structuredClone(state);
  unsocketPersistent(unreservedCopy, {index});
  const eligibleBaseline = getStats(unreservedCopy);
  const resumed = getStats(state);
  assert.ok(resumed.strength >= requiredStrength, 'the equipped attributes meet the PoB requirement');
  near(
    resumed.armorPct - eligibleBaseline.armorPct,
    sourceEffect(id, 'armorPct', instance.level),
    'resumed Determination armour bonus',
  );
  assert.equal(eligibleBaseline.manaCap - resumed.manaCap, manaBudget(instance, resumed));
});

test('mana-budget suspension follows socket order and resumes after an earlier reservation is removed', () => {
  const state = prepared();
  prepareWeaponSockets(state, 4);
  const baseline = getStats(state);
  const fire = createPersistentInstance(state, 'pob-purity-of-fire');
  const ice = createPersistentInstance(state, 'pob-purity-of-ice');
  const discipline = createPersistentInstance(state, 'pob-discipline');
  const disciplineSocket = socketInstance(state, discipline, 1);
  socketInstance(state, ice, 2);
  socketInstance(state, fire, 3);
  const crowded = getStats(state);
  const costs = [discipline, ice, fire].map(instance => manaBudget(instance, baseline));

  assert.ok(costs[0] + costs[1] <= baseline.manaCap, 'the first two socket-order reservations fit');
  assert.ok(costs.reduce((sum, cost) => sum + cost, 0) > baseline.manaCap, 'all three source reservations exceed the mana budget');
  assert.ok(crowded.energyShield > baseline.energyShield, 'the first socketed persistent instance remains active');
  assert.ok(crowded.coldResistance > baseline.coldResistance, 'the second socketed persistent instance remains active');
  assert.equal(crowded.fireResistance, baseline.fireResistance, 'the last socketed instance pauses when the budget is full');
  assert.equal(baseline.manaCap - crowded.manaCap, costs[0] + costs[1], 'active instances reserve their source costs');

  unsocketPersistent(state, disciplineSocket);
  const recovered = getStats(state);
  assert.ok(recovered.coldResistance > baseline.coldResistance, 'the second socketed persistent instance remains active');
  assert.ok(recovered.fireResistance > baseline.fireResistance, 'the budget-paused instance resumes automatically');
  assert.equal(baseline.manaCap - recovered.manaCap, costs[1] + costs[2], 'remaining instances reserve exact source budgets');
  assert.equal(state.equipment.weapon.sockets.gemIds[3], fire.id, 'the resumed gem keeps its socket instance reference');
});

test('equipped persistent instances, reservation pools and combat stats round-trip through save/load', () => {
  const state = prepared();
  const haste = equipPersistent(state, 'pob-haste');
  const vitality = equipPersistent(state, 'pob-vitality', {index:2});
  const active = getStats(state);

  const loaded = deserializeGame(serializeGame(state));
  assert.deepEqual(loaded.gemInstances, state.gemInstances);
  assert.deepEqual(loaded.gemRuntime, state.gemRuntime);
  assert.deepEqual(loaded.equipment.weapon.sockets, state.equipment.weapon.sockets);
  assert.equal(gemRuntimeFor(loaded, haste.instance.id).reservationPool, 'mana');
  assert.equal(gemRuntimeFor(loaded, vitality.instance.id).reservationPool, 'mana');
  assert.deepEqual(getStats(loaded), active);
});
