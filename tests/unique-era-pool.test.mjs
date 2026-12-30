import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem} from '../src/core/engine.mjs';
import {legendChoices} from '../src/items/legends.mjs';
import {
  POB_UNIQUES, pobUniqueDefinition, pobUniquesFor, pobUniquesForSlot,
  uniqueInDropPool, validatePobUnique,
} from '../src/items/pob-uniques.mjs';
import {
  PRE_ELDER_UNLOCKED_UNIQUE_IDS, isPreElderUnlockedUnique,
} from '../src/data/unique-era-data.mjs';

const tabula = pobUniqueDefinition('pob/unique/body/Tabula Rasa');

test('年代解锁名单内传奇（Tabula Rasa）进常规掉落池，restrictions 保留作来源说明', () => {
  assert.ok(PRE_ELDER_UNLOCKED_UNIQUE_IDS.includes(tabula.id));
  assert.ok(isPreElderUnlockedUnique(tabula.id) && isPreElderUnlockedUnique(tabula));
  // 数据文件未重跑：restricted 仍为 true，入池靠名单而非改数据。
  assert.equal(tabula.restricted, true);
  assert.ok(tabula.restrictions.length > 0);
  assert.ok(uniqueInDropPool(tabula));
  assert.ok(pobUniquesForSlot('body').includes(tabula));
  assert.ok(pobUniquesFor(tabula.baseId).includes(tabula));
  // 物等门槛仍生效。
  assert.ok(!pobUniquesForSlot('body', tabula.dropLevel - 1).includes(tabula));
});

test('名单内传奇可生成且通过传奇校验', () => {
  const s = createGame('witch', 20261226);
  const item = generateItem(s, 80, 'unique', 'body', undefined, tabula.id);
  assert.equal(item.uniqueId, tabula.id);
  assert.equal(item.slot, 'body');
  assert.ok(validatePobUnique(item));
});

test('传奇全部接入：除不做系统相关件与 3.20+ 新增外全进掉落池（只到 3.19）', () => {
  for (const def of POB_UNIQUES) {
    assert.equal(pobUniquesForSlot(def.slot).includes(def), uniqueInDropPool(def), def.english);
    assert.equal(pobUniquesFor(def.baseId).includes(def), uniqueInDropPool(def), def.english);
  }
  // 1075 件中 13 件含位移词条整件不掉落（陷阱/地雷/旗帜 2026-12-27
  // 已实施恢复 13 件），149 件为 3.20+ 新增（掉落只到 3.19 定版，
  // 与位移排除重叠 2 件），池内 917 件。
  assert.equal(POB_UNIQUES.filter(uniqueInDropPool).length, 917);
});

test('王座兑换（legendChoices）含名单内传奇', () => {
  assert.ok(legendChoices('body').includes(tabula));
  assert.ok(legendChoices('body', 80).includes(tabula));
});
