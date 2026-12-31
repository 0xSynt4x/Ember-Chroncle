import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, deserializeGame, generateItem, getStats, perform, previewSwap,
  previewEquipment, serializeGame, wearRequirements,
} from '../src/core/engine.mjs';
import {CLASS_ATTRIBUTES} from '../src/items/equipment-requirements.mjs';
import {ITEM_BASES, applyBase, baseDefinition} from '../src/items/item-bases.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance, socketGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';

const reload = s => deserializeGame(serializeGame(s));

function addItem(s, english, level = 4) {
  const base = ITEM_BASES.find(b => b.english === english);
  assert.ok(base, english);
  const item = generateItem(s, level, 'normal', base.slot, base.weaponType);
  applyBase(item, base);
  s.inventory.push(item);
  return item;
}

function socketGemOnItem(s,item,definitionId){
  item.sockets=createSocketLayout(['白'],[[0]]);
  const instance=createGemInstance(s,definitionId);
  const result=socketGemInstance(s,{itemId:item.id,socketIndex:0,instanceId:instance.id});
  assert.ok(result.ok,result.message);
  return instance;
}

function activeDefinitionIds(s,slot='weapon'){
  return equippedGemGroups(s).filter(group=>group.equipmentSlot===slot)
    .flatMap(group=>group.active.map(member=>member.definition.id));
}

function swap(s, item, slot = item.slot, rejection) {
  const before = structuredClone(s);
  const preview = previewSwap(s, item, slot), after = previewEquipment(s, item, slot);
  assert.deepEqual(s, before);
  const result = perform(s, 'equip', {id:item.id, slot});
  if (rejection) {
    assert.equal(result.ok, false);
    assert.match(result.message, rejection);
    assert.equal(after, null);
    assert.deepEqual(preview, {ok:false, reason:result.message, skillId:before.skillId, removed:[]});
    assert.deepEqual(s, before);
    return;
  }
  assert.ok(result.ok, result.message);
  assert.equal(s.equipment[slot], item);
  assert.deepEqual(after, getStats(s));
  assert.deepEqual(preview, {
    ok:true, reason:'', skillId:s.skillId,
    removed:before.supports.filter(id => !s.supports.includes(id)),
  });
  return after;
}

test('七职业的初始主手都可凭裸装属性重新装备并存读档', () => {
  const starters = {
    warrior:'Rusted Hatchet', ranger:'Crude Bow', witch:'Driftwood Wand',
    duelist:'Rusted Sword', templar:'Driftwood Sceptre', shadow:'Glass Shank', scion:'Rusted Spike',
  };
  for (const [classId, english] of Object.entries(starters)) {
    const s = createGame(classId, 81);
    const weapon = s.equipment.weapon;
    assert.equal(baseDefinition(weapon).english, english);
    assert.equal(s.equipment.offhand, null);
    assert.ok(perform(s, 'unequip', {id:weapon.id}).ok);
    const check = wearRequirements(s, weapon);
    assert.deepEqual(check.available, {level:1, ...CLASS_ATTRIBUTES[classId]});
    assert.ok(check.ok, `${classId} ${check.message}`);
    const stats = swap(s, weapon);
    assert.deepEqual(getStats(reload(s)), stats);
  }
});

test('副手石英法杖不能用自身智慧满足需求，主手提供的智慧可用', () => {
  const s = createGame('witch', 12);
  s.level = 90;
  const quartz = addItem(s, 'Quartz Wand', 90);
  const driftwood = addItem(s, 'Driftwood Wand', 90);
  for (const item of [quartz, driftwood]) {
    item.rarity = 'magic';
    item.suffixes.push(makePobMod(item, 'Intelligence9', () => 0));
  }
  const check = wearRequirements(s, quartz, 'offhand');
  assert.equal(check.required.intelligence, 65);
  assert.equal(check.available.intelligence, 32);
  swap(s, quartz, 'offhand', /智慧 65.*33/);
  assert.equal(swap(s, driftwood).intelligence, 83);
  const dual = swap(s, quartz, 'offhand');
  assert.equal(dual.intelligence, 134);
  assert.equal(dual.dualWielding, true);
  assert.equal(reload(s).equipment.offhand.id, quartz.id);
});

test('双持异种单手武器交替计算攻速与暴击，并在换盾时移除双持格挡', () => {
  const s = createGame('scion', 29);
  const axe = addItem(s, 'Rusted Hatchet');
  const before = getStats(s);
  const dual = swap(s, axe, 'offhand');
  assert.equal(dual.dualWielding, true);
  assert.equal(dual.block, before.block + .15);
  assert.ok(Math.abs(dual.weaponRate - 2 * 1.1 / (1 / 1.55 + 1 / 1.5)) < 1e-10);
  assert.ok(Math.abs(dual.critChance - (.055 + .05) / 2) < 1e-10);
  assert.deepEqual(getStats(reload(s)), dual);
  const shield = addItem(s, 'Splintered Tower Shield');
  const defended = swap(s, shield);
  assert.equal(defended.dualWielding, false);
  assert.equal(defended.block, before.block + shield.base.block);
  assert.equal(defended.weaponRate, before.weaponRate);
  assert.ok(s.inventory.includes(axe));
  assert.ok(perform(s, 'unequip', {id:s.equipment.weapon.id}).ok);
  assert.equal(reload(s).equipment.offhand.id, shield.id);
  swap(s, axe, 'offhand', /双持/);
});

test('法杖与近战武器双向互斥，双手武器不能占用副手或搭配盾牌', () => {
  const s = createGame('scion', 16);
  const wand = addItem(s, 'Driftwood Wand');
  const axe = addItem(s, 'Rusted Hatchet');
  const staff = addItem(s, 'Gnarled Branch');
  const shield = addItem(s, 'Splintered Tower Shield');
  swap(s, wand, 'offhand', /法杖/);
  swap(s, staff, 'offhand', /单手/);
  swap(s, axe, 'offhand');
  swap(s, wand);
  assert.equal(s.equipment.offhand, null);
  assert.ok(s.inventory.includes(axe));
  swap(s, axe, 'offhand', /法杖/);
  swap(s, shield);
  swap(s, staff);
  assert.equal(s.equipment.offhand, null);
  assert.ok(s.inventory.includes(shield));
  swap(s, shield, 'offhand', /盾牌/);
  swap(s, axe, 'offhand', /单手/);
});

test('弓与箭袋配套，预览和换装同步切换技能、卸下不兼容副手并恢复原技能', () => {
  const s = createGame('ranger', 40);
  s.level = 4;
  const bow = s.equipment.weapon;
  const bowGemId=bow.sockets.gemIds.find(Boolean);
  assert.equal(s.gemInstances[bowGemId].definitionId,'pob-burning-arrow');
  const quiver = addItem(s, 'Serrated Arrow Quiver');
  const shield = addItem(s, 'Goathide Buckler');
  const dagger = addItem(s, 'Glass Shank');
  const daggerGem=socketGemOnItem(s,dagger,'viper');
  swap(s, shield, 'offhand', /盾牌/);
  swap(s, quiver);
  assert.equal(reload(s).equipment.offhand.id, quiver.id);
  swap(s, dagger);
  assert.deepEqual(activeDefinitionIds(s),['viper']);
  assert.equal(s.equipment.weapon.sockets.gemIds[0],daggerGem.id);
  assert.equal(s.equipment.offhand, null);
  assert.ok(s.inventory.includes(quiver));
  swap(s, quiver, 'offhand', /箭袋/);
  swap(s, shield);
  swap(s, bow);
  assert.deepEqual(activeDefinitionIds(s),['pob-burning-arrow']);
  assert.equal(s.equipment.weapon.sockets.gemIds[0],bowGemId);
  assert.equal(s.equipment.offhand, null);
  assert.ok(s.inventory.includes(shield));
});

test('满包换装只允许原位交换，腾出一格可同时收回主副手', () => {
  const s = createGame('duelist', 30);
  const axe = addItem(s, 'Rusted Hatchet');
  const sword = addItem(s, 'Rusted Sword');
  const bow = addItem(s, 'Crude Bow');
  const bowGem=socketGemOnItem(s,bow,'split');
  swap(s, axe, 'offhand');
  while (s.inventory.length < s.inventoryLimit) s.inventory.push(generateItem(s, 1, 'normal', 'boots'));
  swap(s, bow, 'weapon', /腾出一个位置/);
  swap(s, sword);
  assert.equal(s.inventory.length, s.inventoryLimit);
  assert.equal(s.equipment.offhand, axe);
  s.inventory.pop();
  swap(s, bow);
  assert.equal(s.inventory.length, s.inventoryLimit);
  assert.equal(s.equipment.offhand, null);
  assert.ok(s.inventory.includes(sword) && s.inventory.includes(axe));
  assert.deepEqual(activeDefinitionIds(s),['split']);
  assert.equal(s.equipment.weapon.sockets.gemIds[0],bowGem.id);
  assert.equal(reload(s).equipment.weapon.id, bow.id);
});

test('卸弓需为箭袋另留空间，位置不足时完整保留战斗和背包状态', () => {
  const s = createGame('ranger', 34);
  s.level = 4;
  const bow = s.equipment.weapon;
  const quiver = addItem(s, 'Serrated Arrow Quiver');
  swap(s, quiver);
  s.running = true;
  while (s.inventory.length < s.inventoryLimit) s.inventory.push(generateItem(s, 1, 'normal', 'boots'));
  for (const free of [0, 1]) {
    assert.equal(s.inventoryLimit - s.inventory.length, free);
    const before = structuredClone(s);
    const result = perform(s, 'unequip', {id:bow.id});
    assert.equal(result.ok, false);
    assert.match(result.message, /两个行囊位置/);
    assert.deepEqual(s, before);
    s.inventory.pop();
  }
  assert.ok(perform(s, 'unequip', {id:bow.id}).ok);
  assert.equal(s.running, false);
  assert.equal(s.inventory.length, s.inventoryLimit);
  assert.equal(s.equipment.weapon, null);
  assert.equal(s.equipment.offhand, null);
  assert.ok(s.inventory.includes(bow) && s.inventory.includes(quiver));
  assert.equal(reload(s).running, false);
});

test('读档拒绝双手配盾、无弓箭袋、混搭法杖及孤立副手；武器无职业需求', () => {
  for (const [classId, english, unarmed = false] of [
    ['ranger', 'Goathide Buckler'], ['duelist', 'Serrated Arrow Quiver'],
    ['witch', 'Glass Shank'], ['shadow', 'Driftwood Wand'],
    ['duelist', 'Rusted Hatchet', true], ['ranger', 'Serrated Arrow Quiver', true],
  ]) {
    const s = createGame(classId, 62);
    s.level = 4;
    if (unarmed) assert.ok(perform(s, 'unequip', {id:s.equipment.weapon.id}).ok);
    addItem(s, english);
    s.equipment.offhand = s.inventory.pop();
    assert.throws(() => reload(s), /主副手搭配无效/, `${classId} ${english}`);
  }
  // 武器没有职业需求(2026-12-28 定版):决斗者副手匕首合法且可读档。
  const s = createGame('duelist', 62);
  const dagger = addItem(s, 'Glass Shank');
  swap(s, dagger, 'offhand');
  assert.equal(reload(s).equipment.offhand.baseId, dagger.baseId);
});
