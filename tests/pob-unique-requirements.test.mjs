import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {createGame, deserializeGame, generateItem, getStats, perform, serializeGame, wearRequirements} from '../src/core/engine.mjs';
import {gemRequirements, gemRequirementReason} from '../src/skills/gem-levels.mjs';
import {POB_UNIQUES, applyPobUnique} from '../src/items/pob-uniques.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';

const unique = name => POB_UNIQUES.find(def => def.english === name);

function makeUnique(game, name) {
  const def = unique(name);
  const slot = def.slot === 'ring' ? 'ring1' : def.slot;
  const item = generateItem(game, Math.max(game.level, def.dropLevel), 'unique', slot, def.weaponType, def.id);
  return applyPobUnique(item, def.id, () => 0);
}

function makeBody(game, baseName) {
  const base = ITEM_BASES.find(item => item.english === baseName);
  const item = generateItem(game, Math.max(game.level, base.dropLevel), 'normal', 'body');
  return applyBase(item, base);
}

function fireballGame(classId = 'witch') {
  const game = createGame(classId, 716);
  game.level = 100;
  // Requirements read the socketed copy's body level, not the derived
  // game.gems projection (which may include equipment level bonuses).
  const fireball = Object.values(game.gemInstances)
    .find(instance => instance.definitionId === 'fireball');
  assert.ok(fireball, 'fixture has a real starter Fireball');
  fireball.level = 20;
  game.skillId = 'fireball';
  return game;
}

test('Atziri’s Foible scales item and gem requirements with PoB flooring, without changing level gates', () => {
  const game = fireballGame();
  const foible = makeUnique(game, "Atziri's Foible");
  game.equipment.amulet = foible;
  const stats = getStats(game);

  assert.equal(gemRequirements('fireball', 20, stats).intelligence, 116);
  assert.equal(gemRequirementReason(game, 'fireball', stats), '智慧 116，当前 32');
  assert.equal(gemRequirementReason(game, 'fireball', {...stats, intelligence:115}), '智慧 116，当前 115');
  game.level = 69;
  assert.equal(gemRequirementReason(game, 'fireball', stats), '角色等级70，当前等级69');

  game.level = 100;
  const body = makeBody(game, 'Astral Plate');
  const wear = wearRequirements(game, body, 'body');
  assert.equal(wear.required.strength, 135);
});

test('Rashkaldor and Zerphi increase gem requirements by their exact fractions', () => {
  for (const [name, expected] of [["Rashkaldor's Patience", 170], ["Zerphi's Heart", 232]]) {
    const game = fireballGame();
    game.equipment.amulet = makeUnique(game, name);
    const stats = getStats(game);
    assert.equal(gemRequirements('fireball', 20, stats).intelligence, expected, name);
    assert.equal(gemRequirementReason(game, 'fireball', {...stats, intelligence:expected - 1}), `智慧 ${expected}，当前 ${expected - 1}`, name);
  }
});

test('Dialla removes only its own item attribute requirements while keeping gem requirements', () => {
  const game = fireballGame();
  const dialla = makeUnique(game, "Dialla's Malefaction");
  const wear = wearRequirements(game, dialla, 'body');
  assert.equal(wear.required.strength, 0);
  assert.equal(wear.required.dexterity, 0);
  assert.equal(wear.required.intelligence, 0);

  game.equipment.body = dialla;
  const stats = getStats(game);
  assert.equal(gemRequirements('fireball', 20, stats).intelligence, 155);
  assert.equal(gemRequirementReason(game, 'fireball', {...stats, intelligence:154}), '智慧 155，当前 154');

  const wreath = makeUnique(game, 'Wreath of Phrecia');
  assert.ok(ITEM_BASES.find(item => item.english === 'Iron Circlet').requirements.int > 0);
  assert.equal(wearRequirements(game, wreath, 'helmet').required.intelligence, 0);
});

test('an unequipped unique cannot provide its global requirement reduction before equip', () => {
  const game = createGame('witch', 717);
  game.level = 100;
  const foible = makeUnique(game, "Atziri's Foible");
  const result = wearRequirements(game, foible, 'amulet');
  assert.equal(result.required.strength, 0);
  assert.equal(result.required.dexterity, 0);
  assert.equal(result.required.intelligence, 0);

  const plate = makeBody(game, 'Astral Plate');
  assert.equal(wearRequirements(game, plate, 'body').required.strength, 180);
  game.equipment.amulet = foible;
  assert.equal(wearRequirements(game, plate, 'body').required.strength, 135);
});

test('PoB 特殊传奇衣服移除基础能盾与基础智慧需求，正常装备和读档保持一致', () => {
  for (const name of ['Tabula Rasa','Skin of the Loyal','The Apostate']) {
    const game = createGame('warrior', 718);
    game.level = 100;
    const item = makeUnique(game, name);
    const base = ITEM_BASES.find(entry => entry.id === item.baseId);
    assert.ok(base.requirements.int > 0, name);
    assert.ok(item.base.energyShield > 0, name);
    assert.deepEqual(unique(name).baseOverrides, {energyShield:0});
    assert.deepEqual(unique(name).attributeRequirementOverrides, {intelligence:0});
    const required = wearRequirements(game, item);
    assert.equal(required.required.intelligence, 0, name);
    assert.equal(required.ok, true, name);
    game.inventory.push(item);
    const equipped = perform(game, 'equip', {id:item.id});
    assert.ok(equipped.ok, equipped.message);
    assert.equal(gearStats(item, game, false).global.energyShield ?? 0, 0, name);
    assert.equal(getStats(game).energyShield, 0, name);
    const loaded = deserializeGame(serializeGame(game));
    assert.equal(getStats(loaded).energyShield, 0, name);
    assert.equal(wearRequirements(loaded, loaded.equipment.body).required.intelligence, 0, name);
    assert.equal(perform(loaded, 'unequip', {id:item.id}).ok, true, name);
    assert.equal(perform(loaded, 'equip', {id:item.id}).ok, true, name);
  }
});
