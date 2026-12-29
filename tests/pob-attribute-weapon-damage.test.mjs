import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, getStats} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {makePobMod, pobMod, pobModStats, pobModText, validatePobMod} from '../src/items/pob-mods.mjs';
import {generateItem} from '../src/core/engine.mjs';

const low = () => 0;
const high = () => .999999;
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);

const expectedModifiers = new Map([
  ['AddedFireDamagePerStrengthInfluence1', {attribute:'Strength',element:'Fire',ranges:[[1,2],[3,4]]}],
  ['AddedFireDamagePerStrengthUber1', {attribute:'Strength',element:'Fire',ranges:[[1,2],[3,4]]}],
  ['AddedFireDamagePerStrengthTwoHandInfluence1', {attribute:'Strength',element:'Fire',ranges:[[2,3],[4,5]]}],
  ['AddedFireDamagePerStrengthTwoHandedUber1', {attribute:'Strength',element:'Fire',ranges:[[2,3],[4,5]]}],
  ['AddedColdDamagePerDexterityInfluence1', {attribute:'Dexterity',element:'Cold',ranges:[[1,2],[3,4]]}],
  ['AddedColdDamagePerDexterityUber1', {attribute:'Dexterity',element:'Cold',ranges:[[1,2],[3,4]]}],
  ['AddedColdDamagePerDexterityTwoHandInfluence1', {attribute:'Dexterity',element:'Cold',ranges:[[2,3],[4,5]]}],
  ['AddedColdDamagePerDexterityTwoHandedUber1', {attribute:'Dexterity',element:'Cold',ranges:[[2,3],[4,5]]}],
  ['AddedLightningDamagePerIntelligenceInfluence1', {attribute:'Intelligence',element:'Lightning',ranges:[[1,1],[5,6]]}],
  ['AddedLightningDamagePerIntelligenceUber1', {attribute:'Intelligence',element:'Lightning',ranges:[[1,1],[5,6]]}],
  ['AddedLightningDamagePerIntelligenceTwoHandInfluence1', {attribute:'Intelligence',element:'Lightning',ranges:[[1,1],[7,8]]}],
  ['AddedLightningDamagePerIntelligenceTwoHandedUber1', {attribute:'Intelligence',element:'Lightning',ranges:[[1,1],[7,8]]}],
]);

function makeWeapon(state, baseName, influence, modifierId, rng = low, preserveSockets = false) {
  const base = ITEM_BASES.find(entry => entry.english === baseName);
  assert.ok(base, `missing weapon base ${baseName}`);
  const item = generateItem(state, 100, 'normal', 'weapon', base.weaponType);
  applyBase(item, base, low);
  // Keep the starting weapon's socketed main skill: replacing the weapon
  // outright leaves only an aura context, so attack stats never settle.
  if (preserveSockets && state.equipment.weapon?.sockets)
    item.sockets = structuredClone(state.equipment.weapon.sockets);
  item.rarity = 'rare';
  item.influences = [influence];
  if (modifierId) {
    const modifier = makePobMod(item, modifierId, rng);
    assert.ok(modifier, `${baseName} cannot roll ${modifierId}`);
    const side = pobMod(modifierId).side;
    validatePobMod(item, side, modifier);
    item[side].push(modifier);
  }
  return item;
}

test('the 12 PoB weapon-per-attribute modifiers keep their exact local ranges', () => {
  assert.equal(expectedModifiers.size, 12);
  for (const [id, expected] of expectedModifiers) {
    const definition = pobMod(id);
    assert.ok(definition, id);
    assert.equal(definition.mapped, true, id);
    assert.equal(definition.effects.length, 1, id);
    assert.equal(definition.effects[0].scope, 'local', id);
    assert.equal(definition.effects[0].pair, true, id);
    assert.match(definition.lines[0], new RegExp(`Attacks with this Weapon per 10 ${expected.attribute}$`), id);
    assert.deepEqual(definition.ranges.map(({min,max}) => [min,max]), expected.ranges, id);

    const values = expected.ranges.map(([min]) => min);
    const stats = pobModStats({id,values});
    assert.deepEqual(stats.global, {}, id);
    assert.deepEqual(stats.local, {
      [`attack${expected.element}MinPer${expected.attribute}`]:values[0],
      [`attack${expected.element}MaxPer${expected.attribute}`]:values[1],
    }, id);
    assert.match(pobModText({id,values}), /每 10 点/);
  }
});

test('one-handed and two-handed weapons scale their own attack damage by final Strength', () => {
  for (const [baseName, modifierId, influence] of [
    ['Rusted Hatchet','AddedFireDamagePerStrengthInfluence1','hunter'],
    ['Stone Axe','AddedFireDamagePerStrengthTwoHandInfluence1','hunter'],
  ]) {
    const state = createGame('duelist', 1201);
    state.level = 100;
    const item = makeWeapon(state, baseName, influence, modifierId, high, true);
    state.equipment.weapon = item;
    const baseline = structuredClone(state);
    baseline.equipment.weapon.prefixes = [];

    const before = getStats(baseline);
    const after = getStats(state);
    const modifier = item.prefixes[0];
    const strengthSteps = Math.floor(after.strength / 10);

    assert.ok(strengthSteps > 0);
    near(after.attackFireMin - (before.attackFireMin || 0), strengthSteps * modifier.values[0]);
    near(after.attackFireMax - (before.attackFireMax || 0), strengthSteps * modifier.values[1]);
    assert.ok(after.damageParts.fire > (before.damageParts.fire || 0));
    assert.equal(after.damageParts.physical, before.damageParts.physical);
  }
});

test('Dexterity and Intelligence scale the local cold and lightning rolls respectively', () => {
  for (const {baseName,modifierId,influence,attribute,element} of [
    {baseName:'Rusted Hatchet',modifierId:'AddedColdDamagePerDexterityInfluence1',
      influence:'hunter',attribute:'dexterity',element:'Cold'},
    {baseName:'Driftwood Sceptre',modifierId:'AddedLightningDamagePerIntelligenceInfluence1',
      influence:'hunter',attribute:'intelligence',element:'Lightning'},
  ]) {
    const state = createGame('ranger', 1204);
    state.level = 100;
    state.equipment.weapon = makeWeapon(state, baseName, influence, modifierId, high, true);
    const baseline = structuredClone(state);
    baseline.equipment.weapon.prefixes = [];

    const before = getStats(baseline);
    const after = getStats(state);
    const modifier = state.equipment.weapon.prefixes[0];
    const steps = Math.floor(after[attribute] / 10);

    assert.ok(steps > 0);
    near(after[`attack${element}Min`] - (before[`attack${element}Min`] || 0),
      steps * modifier.values[0]);
    near(after[`attack${element}Max`] - (before[`attack${element}Max`] || 0),
      steps * modifier.values[1]);
    assert.ok(after.damageParts[element.toLowerCase()] >
      (before.damageParts[element.toLowerCase()] || 0));
  }
});

test('dual wield weights attribute damage by the modded weapon only and spells do not gain it', () => {
  const state = createGame('duelist', 1202);
  state.level = 100;
  const mainHand = makeWeapon(state, 'Rusted Hatchet', 'hunter',
    'AddedFireDamagePerStrengthInfluence1', high, true);
  const offHand = makeWeapon(state, 'Rusted Hatchet', 'hunter', null);
  state.equipment.weapon = mainHand;
  state.equipment.offhand = offHand;
  const baseline = structuredClone(state);
  baseline.equipment.weapon.prefixes = [];

  const before = getStats(baseline);
  const after = getStats(state);
  const modifier = mainHand.prefixes[0];
  const strengthSteps = Math.floor(after.strength / 10);

  assert.equal(after.dualWielding, true);
  near(after.attackFireMin - (before.attackFireMin || 0), strengthSteps * modifier.values[0] / 2);
  near(after.attackFireMax - (before.attackFireMax || 0), strengthSteps * modifier.values[1] / 2);
  assert.ok(after.damageParts.fire > (before.damageParts.fire || 0));

  const spellState = createGame('witch', 1203);
  spellState.level = 100;
  spellState.equipment.weapon = makeWeapon(spellState, 'Rusted Hatchet', 'hunter',
    'AddedFireDamagePerStrengthInfluence1', high, true);
  const spellBaseline = structuredClone(spellState);
  spellBaseline.equipment.weapon.prefixes = [];
  const spellBefore = getStats(spellBaseline);
  const spellAfter = getStats(spellState);
  assert.equal(spellAfter.attackFireMin, spellBefore.attackFireMin);
  assert.equal(spellAfter.attackFireMax, spellBefore.attackFireMax);
  assert.equal(spellAfter.damageParts.fire, spellBefore.damageParts.fire);
});
