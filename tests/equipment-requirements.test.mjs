import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, deserializeGame, generateItem, getStats, perform, serializeGame, wearRequirements} from '../src/core/engine.mjs';
import {CLASS_ATTRIBUTES, equipmentRequirements} from '../src/items/equipment-requirements.mjs';
import {ITEM_BASES, applyBase, baseDefinition} from '../src/items/item-bases.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {POB_UNIQUES, applyPobUnique} from '../src/items/pob-uniques.mjs';

function candidate(s, english, level = 90) {
  const base = ITEM_BASES.find(entry => entry.english === english);
  const item = generateItem(s, level, 'normal', base.slot, base.weaponType);
  applyBase(item, base);
  s.inventory.push(item);
  return item;
}

function addIntelligence(item) {
  const suffix = makePobMod(item, 'Intelligence9', () => 0);
  assert.ok(suffix);
  item.rarity = 'magic';
  item.suffixes.push(suffix);
}

test('七职业初始属性与 PoB 3.29 相符，初始装备满足穿戴要求', () => {
  const expected = {
    scion:[20,20,20], warrior:[32,14,14], ranger:[14,32,14], witch:[14,14,32],
    duelist:[23,23,14], templar:[23,14,23], shadow:[14,23,23],
  };
  for (const [id, values] of Object.entries(expected)) {
    const s = createGame(id, 33);
    const {strength, dexterity, intelligence} = getStats(s);
    assert.deepEqual([strength, dexterity, intelligence], values, id);
    assert.deepEqual(CLASS_ATTRIBUTES[id], {strength, dexterity, intelligence});
    for (const [slot, item] of Object.entries(s.equipment)) {
      if (item) assert.equal(wearRequirements(s, item, slot).ok, true, `${id} ${slot}`);
    }
    assert.equal(deserializeGame(serializeGame(s)).classId, id);
  }
});

test('石英法杖同时提示等级和智慧缺口，穿戴失败保留原装备与背包', () => {
  const s = createGame('witch', 33);
  s.level = 10;
  const item = candidate(s, 'Quartz Wand', 18);
  const original = s.equipment.weapon;
  const result = wearRequirements(s, item);
  assert.deepEqual(result.required, {level:18, strength:0, dexterity:0, intelligence:65});
  assert.deepEqual(result.missing, {level:8, strength:0, dexterity:0, intelligence:33});
  assert.match(result.message, /等级.*18.*8.*智慧.*65.*33/);
  assert.deepEqual(perform(s, 'equip', {id:item.id}), {ok:false, message:result.message});
  assert.equal(s.equipment.weapon, original);
  assert.ok(s.inventory.includes(item));
  s.level = 18;
  assert.equal(wearRequirements(s, item).missing.level, 0);
  assert.equal(perform(s, 'equip', {id:item.id}).ok, false);
  const stats = {...getStats(s), intelligence:65};
  assert.equal(equipmentRequirements(s, item, stats).ok, true);
});

test('物等不提高基底需求，82 级词缀将穿戴等级提高至 65 级', () => {
  const s = createGame('witch', 33);
  const item = candidate(s, 'Driftwood Wand');
  assert.equal(wearRequirements(s, item).required.level, 1);
  addIntelligence(item);
  s.level = 64;
  assert.equal(wearRequirements(s, item).required.level, 65);
  assert.equal(perform(s, 'equip', {id:item.id}).ok, false);
  s.level = 65;
  assert.equal(perform(s, 'equip', {id:item.id}).ok, true);
  assert.equal(deserializeGame(serializeGame(s)).equipment.weapon.id, item.id);
});

test('新旧装备的智慧词缀均不能支撑所替换槽位的属性需求', () => {
  const s = createGame('witch', 33);
  s.level = 90;
  const old = candidate(s, 'Driftwood Wand');
  addIntelligence(old);
  assert.ok(perform(s, 'equip', {id:old.id}).ok);
  assert.equal(getStats(s).intelligence, 83);
  const item = candidate(s, 'Quartz Wand');
  addIntelligence(item);
  const check = wearRequirements(s, item);
  assert.equal(check.available.intelligence, 32);
  assert.equal(check.missing.intelligence, 33);
  assert.equal(perform(s, 'equip', {id:item.id}).ok, false);
  assert.equal(s.equipment.weapon, old);
});

test('双手装备会卸下的副手不能提供穿戴属性，兼容的单手装备可以', () => {
  const s = createGame('witch', 33);
  s.level = 90;
  const offhand = candidate(s, 'Driftwood Wand');
  addIntelligence(offhand);
  assert.ok(perform(s, 'equip', {id:offhand.id, slot:'offhand'}).ok);
  const staff = candidate(s, 'Long Staff');
  const wand = candidate(s, 'Quartz Wand');
  assert.equal(wearRequirements(s, staff).available.intelligence, 32);
  assert.equal(wearRequirements(s, wand).available.intelligence, 83);
  assert.ok(perform(s, 'equip', {id:wand.id}).ok);
  const restored = deserializeGame(serializeGame(s));
  assert.equal(restored.equipment.weapon.id, wand.id);
  assert.equal(restored.equipment.offhand.id, offhand.id);
});

test('传奇装备采用 PoB 指定等级，力敏需求取自其基底', () => {
  const s = createGame('duelist', 33);
  const unique = POB_UNIQUES.find(entry => entry.english === 'Shiversting');
  const base = baseDefinition(unique);
  const item = candidate(s, base.english);
  assert.equal(base.requirements.level, 12);
  applyPobUnique(item, unique);
  const {required, missing} = wearRequirements(s, item);
  assert.deepEqual(required, {level:14, strength:21, dexterity:30, intelligence:0});
  assert.deepEqual(missing, {level:13, strength:0, dexterity:7, intelligence:0});
});
