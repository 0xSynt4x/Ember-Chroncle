// 通货/赛季页移入共享仓库（2026-12-30 拍板）：只有仓库页全角色
// 通用，商店/配方扣共享账，旧存档不迁移，铸造页无通货/赛季页签。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, perform} from '../src/core/engine.mjs';
import {CharacterStore, CHARACTER_KEY} from '../src/core/character-store.mjs';
import {buyGem, shopCatalog} from '../src/items/shop.mjs';
import {craftPanelTabs} from '../src/ui/craft-stage-view.mjs';

const storage = () => {
  const values = new Map();
  return {values, getItem: k => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v)};
};

test('通货+赛季库存全角色通用：A 存入 B 看得到，B 花掉 A 同步', () => {
  const store = new CharacterStore(storage());
  const a = createGame('ranger', 11);
  const idA = store.create(a, '甲');
  a.currency.chaos = 50;
  a.league.essences['hatred-7'] = 3;
  a.league.oils.golden = 2;
  a.league.materials['expedition-logbook'] = 1;
  a.league.disabledEncounters = ['essence'];
  store.save(idA, a);

  const b = createGame('witch', 22);
  const idB = store.create(b, '乙');
  assert.equal(b.currency.chaos, 50, '新建角色看到共享通货');
  assert.equal(b.league.essences['hatred-7'], 3, '新建角色看到共享精华');
  assert.deepEqual(b.league.disabledEncounters, [], '遭遇开关不共享');

  const bLoaded = store.load(idB);
  bLoaded.currency.chaos -= 20;
  bLoaded.league.oils.golden = 0;
  store.save(idB, bLoaded);
  const aLoaded = store.load(idA);
  assert.equal(aLoaded.currency.chaos, 30, '同一份通货账，不是副本');
  assert.equal(aLoaded.league.oils.golden ?? 0, 0, '空库存按稀疏结构保存');
  assert.deepEqual(aLoaded.league.disabledEncounters, ['essence'],
    '角色偏好保留在本角色');
});

test('商店买技能与商人配方扣共享通货', () => {
  const store = new CharacterStore(storage());
  const a = createGame('ranger', 33);
  const idA = store.create(a, '甲');
  const entry = shopCatalog()[0];
  a.currency[entry.price.currency] = 5;
  a.currency.regret = 1;
  store.save(idA, a);

  const b = createGame('witch', 44);
  const idB = store.create(b, '乙');
  const bought = buyGem(b, entry.id);
  assert.ok(bought.ok, bought.message);
  assert.ok(perform(b, 'shop-exchange', {id: 'cur-alchemy'}).ok);
  store.save(idB, b);

  const aLoaded = store.load(idA);
  assert.equal(aLoaded.currency[entry.price.currency],
    entry.price.currency === 'alchemy' ? 5 : 4, '商店扣的是共享账');
  assert.equal(aLoaded.currency.regret, 0, '配方扣的是共享账');
  assert.equal(aLoaded.currency.alchemy,
    entry.price.currency === 'alchemy' ? 5 : 1, '配方产出进共享账');
});

test('旧存档不迁移：名册无共享字段时通货/赛季从空开始', () => {
  const mem = storage();
  const store = new CharacterStore(mem);
  const a = createGame('ranger', 55);
  const idA = store.create(a, '甲');
  a.currency.chaos = 99;
  a.league.essences['hatred-7'] = 9;
  store.save(idA, a);
  // 模拟旧名册：删掉共享字段，角色存档里仍有副本。
  const roster = JSON.parse(mem.values.get(CHARACTER_KEY));
  delete roster.sharedStash;
  delete roster.sharedCurrency;
  delete roster.sharedLeague;
  mem.values.set(CHARACTER_KEY, JSON.stringify(roster));

  const fresh = new CharacterStore(mem);
  const loaded = fresh.load(idA);
  assert.equal(loaded.currency.chaos, 0, '不从角色存档迁移通货');
  assert.deepEqual(loaded.league.essences, {}, '不从角色存档迁移赛季库存');
  assert.deepEqual(loaded.stash, [], '不从角色存档迁移装备仓库');
});

test('界面：仓库三页签，铸造页只留工艺台/揭露/腐化', () => {
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /data-action="stash-tab"/);
  for (const label of ['装备', '通货', '赛季工艺'])
    assert.ok(app.includes(`'${label}'`), label);
  assert.match(app, /stashTab==='currency'\?currencyWorkbench\(item\)/);
  assert.match(app, /mode:'craft',\s*league:state\.league/);
  const renderCraft = app.slice(app.indexOf('function renderCraft()'),
    app.indexOf('function mapRiskList'));
  assert.doesNotMatch(renderCraft, /currencyWorkbench|leagueViewHtml/);
  const tabs = craftPanelTabs('bench');
  for (const label of ['工艺台', '揭露', '腐化']) assert.ok(tabs.includes(label));
  assert.doesNotMatch(tabs, /通货台|赛季工艺/);
});
