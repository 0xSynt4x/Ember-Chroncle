// 仓库全角色通用 + NeverSink 很严格仍捡蓝装修复：
// 特殊基底权重压稀有、启用过滤器补卖行囊存量、共享仓库跨角色。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, perform} from '../src/core/engine.mjs';
import {CharacterStore, CHARACTER_KEY} from '../src/core/character-store.mjs';
import {lootFilterPreset} from '../src/data/loot-filter-presets.mjs';
import {parseLootFilter, filterDecision} from '../src/items/loot-filter.mjs';
import {SPECIAL_BASE_ENGLISH, baseDefinition} from '../src/items/item-bases.mjs';

const storage = () => {
  const values = new Map();
  return {values, getItem: k => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v)};
};

test('仓库全角色通用：A 存入，B 新建/载入都看得到，删 A 不丢', () => {
  const store = new CharacterStore(storage());
  const a = createGame('ranger', 11);
  const idA = store.create(a, '甲');
  const item = generateItem(a, 30, 'rare');
  a.stash.push(item);
  store.save(idA, a);

  const b = createGame('witch', 22);
  const idB = store.create(b, '乙');
  assert.deepEqual(b.stash.map(i => i.id), [item.id], '新建角色看到共享仓库');
  assert.deepEqual(store.load(idB).stash.map(i => i.id), [item.id]);

  // B 取出后保存，A 再载入仓库已空（同一份仓库，不是副本）。
  const bLoaded = store.load(idB);
  bLoaded.stash = [];
  store.save(idB, bLoaded);
  assert.deepEqual(store.load(idA).stash, []);

  const c = createGame('duelist', 33);
  const idC = store.create(c, '丙');
  const item2 = generateItem(c, 30, 'rare');
  c.stash.push(item2);
  store.save(idC, c);
  store.remove(idC);
  assert.deepEqual(store.load(idA).stash.map(i => i.id), [item2.id],
    '删角色不删共享仓库');
});

test('旧存档无共享仓库：各角色仓库合并去重不丢件', () => {
  const mem = storage();
  const store = new CharacterStore(mem);
  const a = createGame('ranger', 44);
  const idA = store.create(a, '甲');
  const itemA = generateItem(a, 30, 'rare');
  a.stash.push(itemA);
  store.save(idA, a);
  const b = createGame('witch', 55);
  const idB = store.create(b, '乙');
  // 模拟旧版名册：去掉 sharedStash，乙的存档里另有一件仓库物品。
  const roster = JSON.parse(mem.values.get(CHARACTER_KEY));
  delete roster.sharedStash;
  const bSave = JSON.parse(roster.characters.find(c => c.id === idB).save);
  const itemB = generateItem(b, 30, 'rare');
  bSave.stash = [itemB];
  roster.characters.find(c => c.id === idB).save = JSON.stringify(bSave);
  mem.values.set(CHARACTER_KEY, JSON.stringify(roster));

  const fresh = new CharacterStore(mem);
  const stash = fresh.load(idA).stash;
  assert.equal(stash.length, 2, '两角色仓库合并，撞号不丢件');
  assert.equal(new Set(stash.map(i => i.id)).size, 2, '合并后 id 不重复');
});

test('很严格：高等级蓝装基本全 Hide，特殊基底掉落稀有', () => {
  const parsed = parseLootFilter(lootFilterPreset('very-strict').text);
  for (const lvl of [68, 83]) {
    const s = createGame('ranger', 999 + lvl);
    let keep = 0, special = 0;
    for (let i = 0; i < 400; i++) {
      const it = generateItem(s, lvl, 'magic');
      if (SPECIAL_BASE_ENGLISH.has(baseDefinition(it)?.english)) special++;
      if (filterDecision(parsed, it, {areaLevel: lvl}) === 'keep') keep++;
    }
    assert.ok(keep <= 4, `${lvl} 级蓝装保留 ${keep}/400，应基本全卖`);
    assert.ok(special <= 4, `${lvl} 级特殊基底 ${special}/400，应稀有`);
  }
});

test('启用很严格预设补卖行囊存量蓝装，锁定/动过的不碰', () => {
  const s = createGame('ranger', 7);
  for (let i = 0; i < 20; i++) {
    const it = generateItem(s, 68, 'magic');
    it.drop = true;
    s.inventory.push(it);
  }
  const locked = generateItem(s, 68, 'magic');
  locked.drop = true; locked.protected = true;
  s.inventory.push(locked);
  const moved = generateItem(s, 68, 'magic');
  moved.drop = false;
  s.inventory.push(moved);

  const result = perform(s, 'lootFilter',
    {action: 'preset', preset: 'very-strict'});
  assert.equal(result.ok, true);
  assert.match(result.message, /补卖行囊中 \d+ 件/);
  const ids = s.inventory.map(i => i.id);
  assert.ok(ids.includes(locked.id), '锁定留下');
  assert.ok(ids.includes(moved.id), '动过的留下');
  assert.ok(s.inventory.length <= 4,
    `存量蓝装应基本补卖完，剩 ${s.inventory.length} 件`);
});
