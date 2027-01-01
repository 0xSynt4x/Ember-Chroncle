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

test('缺失共享实例保留未知孔，不从其他角色快照猜回宝石', () => {
  const mem = storage();
  const store = new CharacterStore(mem);
  const a = createGame('shadow', 11);
  const idA = store.create(a, '甲');
  const gem = gemInventory(a)[0];
  gem.level = 5; gem.quality = 7;
  a.stash.push(robe(a, 'item-orphan-shared'));
  assert.ok(perform(a, 'gem-socket',
    {itemId: 'item-orphan-shared', index: 0, id: gem.id}).ok);
  store.save(idA, a);
  const b = createGame('witch', 22);
  const idB = store.create(b, '乙');
  const roster = JSON.parse(mem.values.get(CHARACTER_KEY));
  const saveA = JSON.parse(roster.characters[0].save);
  saveA.unrelatedCopy = {nested: [{gemBackup: roster.sharedGemInstances[gem.id]}]};
  roster.characters[0].save = JSON.stringify(saveA);
  delete roster.sharedGemInstances[gem.id];
  const corruptText = JSON.stringify(roster);
  mem.values.set(CHARACTER_KEY, corruptText);

  const fresh = new CharacterStore(mem);
  const loaded = fresh.load(idB);
  const item = loaded.stash.find(item => item.id === 'item-orphan-shared');
  assert.equal(item.sockets.gemIds[0], gem.id, '不静默删除未知孔');
  assert.equal(gemInstance(loaded, gem.id), null, '不扫描其他角色猜实例');
  assert.match(socketOverlayHtml(loaded, item), /data-orphan-gem=/);
  assert.equal(mem.values.get(CHARACTER_KEY), corruptText, '读档不改写原始记录');
  const result = perform(loaded, 'gem-unsocket', {itemId: item.id, index: 0});
  assert.ok(result.ok, result.message);
  assert.equal(item.sockets.gemIds[0], null, '手动操作只清失效引用');
  fresh.save(idB, loaded);
  assert.equal(new CharacterStore(mem).load(idB).stash[0].sockets.gemIds[0], null);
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

test('共享实例损坏拒绝加载，不以其他角色深层副本覆盖', () => {
  const mem = storage();
  const store = new CharacterStore(mem);
  const a = createGame('shadow', 66);
  const idA = store.create(a, '甲');
  const gem = gemInventory(a)[0];
  gem.level = 9;
  a.stash.push(robe(a, 'item-corrupt-shared'));
  assert.ok(perform(a, 'gem-socket',
    {itemId: 'item-corrupt-shared', index: 0, id: gem.id}).ok);
  store.save(idA, a);
  const roster = JSON.parse(mem.values.get(CHARACTER_KEY));
  const saveA = JSON.parse(roster.characters[0].save);
  saveA.unrelatedCopy = {nested: [{gemBackup: structuredClone(roster.sharedGemInstances[gem.id])}]};
  roster.characters[0].save = JSON.stringify(saveA);
  roster.sharedGemInstances[gem.id].level = 0;
  const corruptText = JSON.stringify(roster);
  mem.values.set(CHARACTER_KEY, corruptText);
  assert.throws(() => new CharacterStore(mem).load(idA), /宝石实例/);
  assert.equal(mem.values.get(CHARACTER_KEY), corruptText, '加载失败保留原始记录');
});
