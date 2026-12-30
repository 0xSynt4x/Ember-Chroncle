// 共享仓库白袍宝石重复引用（2026-12-30 用户实机报）：宝石实例 id
// 按角色 sequence 分配跨角色撞号，共享装备孔中宝石须随装备共享、
// 任何角色可卸下转入自己仓库，显示真实定义，保存不报重复引用。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, perform} from '../src/core/engine.mjs';
import {CharacterStore, CHARACTER_KEY} from '../src/core/character-store.mjs';
import {gemInstance, gemInventory} from '../src/skills/gem-instances.mjs';
import {socketOverlayHtml} from '../src/ui/socket-board.mjs';

const storage = () => {
  const values = new Map();
  return {values, getItem: k => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v)};
};
const robe = (state, id) => ({...structuredClone(state.equipment.weapon),
  id, name: '无尽之衣 · 简易之袍',
  pos: {page: 0, x: 0, y: 0},
  sockets: {colors: ['白', '白'], gemIds: [null, null], linkGroups: [[0, 1]]}});

test('存量撞号救援：白袍 gem-2 与新角色武器 gem-2 不再重复引用', () => {
  const mem = storage();
  const store = new CharacterStore(mem);
  const a = createGame('shadow', 11);
  const idA = store.create(a, '甲');
  // 甲把武器上的毒蛇打击练到 5 级镶进共享白袍；编号改回旧版
  // 按角色计数的 gem-2，模拟存量撞号名册。
  const aGem = gemInstance(a, a.equipment.weapon.sockets.gemIds[0]);
  assert.match(aGem.id, /^gem-[0-9a-f-]{36}-\d+$/, '新宝石全局唯一编号');
  delete a.gemInstances[aGem.id];
  aGem.id = 'gem-2';
  a.gemInstances['gem-2'] = aGem;
  a.equipment.weapon.sockets.gemIds[0] = 'gem-2';
  aGem.level = 5; aGem.quality = 7;
  assert.ok(perform(a, 'gem-unsocket',
    {itemId: a.equipment.weapon.id, index: 0}).ok);
  a.stash.push(robe(a, 'item-robe'));
  assert.ok(perform(a, 'gem-socket',
    {itemId: 'item-robe', index: 0, id: 'gem-2'}).ok);
  store.save(idA, a);
  // 模拟旧名册：无共享宝石表，实例只留在甲的存档副本里（旧版
  // 角色存档内嵌共享表；新版瘦身后不再内嵌，救援读的是旧存档）。
  const roster = JSON.parse(mem.values.get(CHARACTER_KEY));
  const legacySave = JSON.parse(roster.characters[0].save);
  legacySave.sharedGemInstances = roster.sharedGemInstances;
  roster.characters[0].save = JSON.stringify(legacySave);
  delete roster.sharedGemInstances;
  mem.values.set(CHARACTER_KEY, JSON.stringify(roster));

  const fresh = new CharacterStore(mem);
  const b = createGame('shadow', 22);
  const idB = fresh.create(b, '乙');
  assert.notEqual(b.equipment.weapon.sockets.gemIds[0], 'gem-2',
    '乙武器起始宝石已是全局编号，不再与甲的旧 gem-2 撞号');
  const stashRobe = b.stash.find(item => item.id === 'item-robe');
  const robeGemId = stashRobe.sockets.gemIds[0];
  assert.notEqual(robeGemId, b.equipment.weapon.sockets.gemIds[0], '白袍宝石与乙起始宝石不串');
  const robeGem = gemInstance(b, robeGemId);
  assert.equal(robeGem.definitionId, 'viper');
  assert.equal(robeGem.level, 5, '显示甲宝石的真实等级，不串成乙的 1 级');
  assert.match(socketOverlayHtml(b, stashRobe),
    new RegExp(`data-gem-instance="${robeGemId}"`));
  // 乙能把白袍宝石卸下转入自己仓库，不丢失。
  const result = perform(b, 'gem-unsocket', {itemId: 'item-robe', index: 0});
  assert.ok(result.ok, result.message);
  assert.equal(stashRobe.sockets.gemIds[0], null);
  assert.ok(gemInventory(b).some(instance =>
    instance.level === 5 && instance.quality === 7));
  fresh.save(idB, b); // 不再报重复引用未保存
  const reloaded = new CharacterStore(mem).load(idB);
  assert.ok(gemInventory(reloaded).some(instance => instance.level === 5));
});

test('装入共享装备的宝石随装备共享，他人可卸', () => {
  const mem = storage();
  const store = new CharacterStore(mem);
  const a = createGame('ranger', 33);
  const idA = store.create(a, '甲');
  a.stash.push(robe(a, 'item-robe2'));
  const gem = gemInventory(a)[0];
  gem.level = 3;
  assert.ok(perform(a, 'gem-socket',
    {itemId: 'item-robe2', index: 1, id: gem.id}).ok);
  assert.ok(!gemInventory(a).some(instance => instance.id === gem.id),
    '镶在共享装备上不占本角色仓库格');
  store.save(idA, a);

  const b = createGame('witch', 44);
  const idB = store.create(b, '乙');
  const stashRobe = b.stash.find(item => item.id === 'item-robe2');
  const seen = gemInstance(b, stashRobe.sockets.gemIds[1]);
  assert.equal(seen.definitionId, gem.definitionId);
  assert.equal(seen.level, 3);
  assert.ok(perform(b, 'gem-unsocket', {itemId: 'item-robe2', index: 1}).ok);
  assert.ok(gemInventory(b).some(instance => instance.level === 3));
  store.save(idB, b);
});

test('无来源孤儿引用可卸下清孔，装备不丢，压孔装入同口径', () => {
  const state = createGame('shadow', 55);
  const orphan = robe(state, 'item-orphan');
  orphan.sockets.gemIds[0] = 'gem-3813';
  state.stash.push(orphan);
  assert.match(socketOverlayHtml(state, orphan), /data-orphan-gem="gem-3813"/,
    '孤儿孔显示未知占位可点，不装空孔');
  const result = perform(state, 'gem-unsocket',
    {itemId: 'item-orphan', index: 0});
  assert.ok(result.ok, result.message);
  assert.equal(orphan.sockets.gemIds[0], null, '失效引用清除孔空出');
  assert.ok(state.stash.some(item => item.id === 'item-orphan'), '装备不丢');
  // 压孤儿孔装入真宝石：失效引用被替换，不移到来源孔。
  orphan.sockets.gemIds[1] = 'gem-3814';
  const gem = gemInventory(state)[0];
  const socketed = perform(state, 'gem-socket',
    {itemId: 'item-orphan', index: 1, id: gem.id});
  assert.ok(socketed.ok, socketed.message);
  assert.equal(orphan.sockets.gemIds[1], gem.id);
});

test('深层救援：实例嵌在其他角色存档任意层也能找回', () => {
  const mem = storage();
  const store = new CharacterStore(mem);
  const a = createGame('shadow', 66);
  const idA = store.create(a, '甲');
  const gem = gemInventory(a)[0];
  gem.level = 9;
  a.stash.push(robe(a, 'item-deep'));
  assert.ok(perform(a, 'gem-socket',
    {itemId: 'item-deep', index: 0, id: gem.id}).ok);
  store.save(idA, a);
  // 模拟旧名册：无共享表，实例只嵌在甲存档的深层副本里。
  const roster = JSON.parse(mem.values.get(CHARACTER_KEY));
  const saveA = JSON.parse(roster.characters[0].save);
  const instance = roster.sharedGemInstances[gem.id];
  delete roster.sharedGemInstances;
  saveA.sandboxCopy = {nested: [{gemBackup: instance}]};
  roster.characters[0].save = JSON.stringify(saveA);
  mem.values.set(CHARACTER_KEY, JSON.stringify(roster));
  const b = createGame('witch', 77);
  new CharacterStore(mem).create(b, '乙');
  const deep = b.stash.find(item => item.id === 'item-deep');
  const found = gemInstance(b, deep.sockets.gemIds[0]);
  assert.equal(found.level, 9, '深层嵌套实例被救援');
});
