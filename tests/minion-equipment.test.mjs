import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, generateItem} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';
import {makePobMod, pobModsForItem} from '../src/items/pob-mods.mjs';
import {minionEquipmentFor} from '../src/skills/minion-equipment.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10,
  actual + ' differs from ' + expected);

function itemFor(state, english) {
  state.level = 100;
  const base = ITEM_BASES.find(item => item.english === english);
  assert.ok(base, english);
  const slot = base.slot === 'ring' ? 'ring1' : base.slot;
  return applyBase(generateItem(state, 100, 'normal', slot, base.weaponType), base, () => 0);
}

function addMod(item, side, scope, stat) {
  const definition = pobModsForItem(item, side).find(mod =>
    mod.effects.some(effect => effect.scope === scope && effect.stats?.includes(stat)));
  assert.ok(definition, 'No ' + scope + ' ' + stat + ' modifier for ' + item.baseName);
  const affix = makePobMod(item, definition.id, () => .999999);
  assert.ok(affix, definition.id);
  item[side].push(affix);
}

const animatedWeapon = (variant = 'base', maxItemRequirement = 100) => ({
  family: 'animate-weapon', variant,
  sourceStats: {animate_item_maximum_level_requirement: maxItemRequirement},
});
const animatedGuardian = (maxItemRequirement = 100) => ({
  family: 'animate-guardian',
  sourceStats: {animate_item_maximum_level_requirement: maxItemRequirement},
});

test('幻化武器快照包含主手武器的物理、元素、攻速、暴击和命中词缀', () => {
  const state = createGame('scion', 8261);
  state.equipment.weapon = itemFor(state, 'Copper Sword');
  const plain = minionEquipmentFor(state, animatedWeapon());
  const item = state.equipment.weapon;
  addMod(item, 'prefixes', 'local', 'attackFireMin');
  addMod(item, 'suffixes', 'local', 'localAttackSpeed');
  addMod(item, 'suffixes', 'local', 'localCritChancePct');
  addMod(item, 'suffixes', 'local', 'accuracy');
  const actual = minionEquipmentFor(state, animatedWeapon());
  const expected = gearStats(item, state, true);
  assert.ok(actual.damage > plain.damage);
  assert.ok(actual.damageParts.fire > 0);
  near(Object.values(actual.damageParts).reduce((sum, value) => sum + value, 0), 1);
  near(actual.interval, 1 / expected.speed);
  assert.ok(actual.interval < plain.interval);
  near(actual.critChance, expected.crit);
  assert.ok(actual.critChance > plain.critChance);
  near(actual.accuracy, expected.weapon.accuracy);
  assert.ok(actual.accuracy > plain.accuracy);
  assert.deepEqual(actual.items, [{slot: 'weapon', id: item.id, baseId: item.baseId, baseName: '铜锻军刀', weaponType: 'sword'}]);
});

test('幻化武器保留混沌与宝石附加物理伤害，并应用物品等级需求上限', () => {
  const state = createGame('scion', 8262);
  state.equipment.weapon = itemFor(state, 'Copper Sword');
  const spec = animatedWeapon();
  spec.sourceStats.attack_minimum_added_physical_damage = 5;
  spec.sourceStats.attack_maximum_added_physical_damage = 9;
  const withoutChaos = minionEquipmentFor(state, spec);
  addMod(state.equipment.weapon, 'prefixes', 'local', 'attackChaosMin');
  const withChaos = minionEquipmentFor(state, spec);
  assert.ok(withChaos.damageParts.chaos > 0);
  assert.ok(withChaos.damage > withoutChaos.damage);
  assert.equal(minionEquipmentFor(state, animatedWeapon('base', 0)), null);
  state.equipment.weapon.sockets = socketLayoutWithMainLink(['红', '红', '绿', '绿', '蓝', '蓝']);
  assert.equal(minionEquipmentFor(state, animatedWeapon(), {inactiveEquipment: {}}), null);
});

test('未满足角色装备需求的主手物品不会成为幻化武器来源', () => {
  const state = createGame('scion', 8267);
  state.level = 100;
  const wand = itemFor(state, 'Quartz Wand');
  state.equipment.weapon = wand;
  assert.equal(minionEquipmentFor(state, animatedWeapon('ranged-arms')), null);
});

test('调用方传入的装备有效性统计排除失效物品', () => {
  const state = createGame('scion', 8268);
  state.equipment.weapon = itemFor(state, 'Copper Sword');
  const stats = {inactiveEquipment: {weapon: {itemId: state.equipment.weapon.id}}};
  assert.equal(minionEquipmentFor(state, animatedWeapon(), stats), null);
  assert.ok(minionEquipmentFor(state, animatedWeapon(), {inactiveEquipment: {}}));
});

test('主手复制类召唤不受物品等级和六孔限制', () => {
  const state = createGame('scion', 8269);
  const sockets = socketLayoutWithMainLink(['红', '红', '绿', '绿', '蓝', '蓝']);
  for (const family of ['blink-arrow', 'mirror-arrow', 'holy-strike']) {
    state.equipment.weapon = itemFor(state, family === 'holy-strike' ? 'Driftwood Club' : 'Crude Bow');
    state.equipment.weapon.sockets = sockets;
    const spec = {family, sourceStats: {animate_item_maximum_level_requirement: 0}};
    assert.ok(minionEquipmentFor(state, spec, {inactiveEquipment: {}}), family);
  }
  state.equipment.weapon = itemFor(state, 'Copper Sword');
  state.equipment.weapon.sockets = sockets;
  assert.ok(minionEquipmentFor(state, animatedWeapon('self-reflection', 0), {inactiveEquipment: {}}));
  assert.equal(minionEquipmentFor(state, animatedWeapon('base', 100), {inactiveEquipment: {}}), null);
});

test('PoB守卫的武器栏允许爪类近战武器', () => {
  const state = createGame('scion', 8270);
  state.equipment.weapon = itemFor(state, 'Nailed Fist');
  const result = minionEquipmentFor(state, animatedGuardian());
  assert.ok(result);
  assert.equal(result.items[0].weaponType, 'claw');
  assert.ok(result.damage > 0);
});

test('幻化守卫只汇总PoB允许栏位并继承生命、防御、抗性、抗性上限与格挡', () => {
  const state = createGame('scion', 8263);
  const helmet = itemFor(state, 'Iron Hat');
  const body = itemFor(state, 'Simple Robe');
  const boots = itemFor(state, 'Rawhide Boots');
  const shield = itemFor(state, 'Splintered Tower Shield');
  const ring = itemFor(state, 'Iron Ring');
  state.equipment.weapon = null;
  Object.assign(state.equipment, {helmet, body, boots, offhand: shield, ring1: ring});
  const plain = minionEquipmentFor(state, animatedGuardian());
  assert.ok(plain);
  addMod(helmet, 'prefixes', 'local', 'armor');
  addMod(helmet, 'suffixes', 'global', 'fireResistance');
  addMod(body, 'prefixes', 'global', 'maxHp');
  shield.corrupted = true;
  shield.corruptionMods = [{id: 'V2MaximumResistanceCorrupted', values: [1]}];
  const actual = minionEquipmentFor(state, animatedGuardian());
  assert.ok(actual.life > plain.life);
  assert.ok(actual.armor > plain.armor);
  assert.ok(actual.energyShield > 0);
  assert.ok(actual.resistances.fire > plain.resistances.fire);
  assert.ok(actual.maximumResistances.fire > plain.maximumResistances.fire);
  near(actual.block, plain.block);
  assert.ok(!actual.items.some(item => item.slot === 'ring1'));
  assert.deepEqual(actual.items.map(item => item.slot), ['offhand', 'helmet', 'body', 'boots']);
});

test('幻化守卫将双持速度与格挡合并，排除双手武器上的副手', () => {
  const state = createGame('scion', 8264);
  state.equipment.weapon = itemFor(state, 'Rusted Sword');
  state.equipment.offhand = itemFor(state, 'Copper Sword');
  const dual = minionEquipmentFor(state, animatedGuardian());
  const main = gearStats(state.equipment.weapon, state, true);
  const offhand = gearStats(state.equipment.offhand, state, true);
  near(dual.interval, 1 / ((2 / (1 / main.speed + 1 / offhand.speed)) * 1.1));
  near(dual.block, .15);

  state.equipment.weapon = itemFor(state, 'Corroded Blade');
  state.equipment.offhand = itemFor(state, 'Splintered Tower Shield');
  const twoHanded = minionEquipmentFor(state, animatedGuardian());
  assert.deepEqual(twoHanded.items.map(item => item.slot), ['weapon']);
  state.equipment.weapon = itemFor(state, 'Crude Bow');
  state.equipment.offhand = null;
  assert.equal(minionEquipmentFor(state, animatedGuardian()), null);
});

test('远程武器版本仅接受弓与法杖，普通版本仅接受近战武器', () => {
  const state = createGame('scion', 8265);
  state.equipment.weapon = itemFor(state, 'Crude Bow');
  assert.equal(minionEquipmentFor(state, animatedWeapon()), null);
  assert.ok(minionEquipmentFor(state, animatedWeapon('ranged-arms')));
  state.equipment.weapon = itemFor(state, 'Copper Sword');
  assert.ok(minionEquipmentFor(state, animatedWeapon()));
  assert.equal(minionEquipmentFor(state, animatedWeapon('ranged-arms')), null);
});

test('防具也足以召唤徒手守卫且快照不修改原装备', () => {
  const state = createGame('scion', 8266);
  state.equipment.weapon = null;
  state.equipment.helmet = itemFor(state, 'Iron Hat');
  const before = JSON.stringify(state.equipment);
  const snapshot = minionEquipmentFor(state, animatedGuardian());
  assert.ok(snapshot);
  assert.equal(snapshot.damage, 4);
  assert.equal(JSON.stringify(state.equipment), before);
  const savedSnapshot = JSON.parse(JSON.stringify(snapshot));
  state.equipment.helmet.quality = 20;
  assert.deepEqual(snapshot, savedSnapshot);
  assert.ok(minionEquipmentFor(state, animatedGuardian()).armor > snapshot.armor);
  state.equipment.helmet = null;
  state.equipment.ring1 = itemFor(state, 'Iron Ring');
  assert.equal(minionEquipmentFor(state, animatedGuardian()), null);
});
