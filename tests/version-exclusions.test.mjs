// 掉落只到 3.19（用户定版 2026-12-27）：3.20+ 新增传奇装备/珠宝/
// 药剂/酊剂/技能石不进获取入口；已有存档物品与系统代码保留。
import test from 'node:test';
import assert from 'node:assert/strict';
import {POB_UNIQUES, uniqueInDropPool, uniqueExclusionReason}
  from '../src/items/pob-uniques.mjs';
import {post319UniqueVersion, post319GemVersion, POST_319_GEMS}
  from '../src/data/version-exclusions.mjs';
import {UNIQUE_JEWEL_DEFS} from '../src/data/unique-jewel-data.mjs';
import {uniqueJewelInDropPool, rollUniqueJewel}
  from '../src/game/unique-jewels.mjs';
import {UNIQUE_FLASK_DEFS} from '../src/data/unique-flask-data.mjs';
import {rollUniqueFlask, rollUniqueTincture}
  from '../src/items/unique-flasks.mjs';
import {shopCatalog} from '../src/items/shop.mjs';

test('传奇装备池剔除 3.20+：915 件，Defiance of Destiny 等不在池', () => {
  const pool = POB_UNIQUES.filter(uniqueInDropPool);
  assert.equal(pool.length, 915);
  assert.ok(pool.every(d => !post319UniqueVersion(d.english)));
  for (const name of ['Defiance of Destiny', "Rakiata's Dance",
    "Jiquani's Potential", 'Svalinn', 'Original Sin']) {
    const def = POB_UNIQUES.find(d => d.english === name);
    if (def) {
      assert.equal(uniqueInDropPool(def), false, name);
      assert.match(uniqueExclusionReason(def), /只到 3\.19/);
    }
  }
  // 3.19 及以前的名件仍在池；Cane of Kulemak 引入 3.14 不剔
  for (const name of ['Headhunter', 'Mageblood', 'Tabula Rasa',
    'Cane of Kulemak', "Kalandra's Touch"]) {
    const def = POB_UNIQUES.find(d => d.english === name);
    assert.ok(def && uniqueInDropPool(def), name);
  }
});

test('传奇珠宝/药剂剔除 3.20+，酊剂随机池封死', () => {
  assert.ok(UNIQUE_JEWEL_DEFS.filter(uniqueJewelInDropPool)
    .every(d => !post319UniqueVersion(d.name)));
  for (const name of ['Bloodnotch', 'Immutable Force', 'The Adorned']) {
    const def = UNIQUE_JEWEL_DEFS.find(d => d.name === name);
    assert.ok(def && !uniqueJewelInDropPool(def), name);
  }
  for (let i = 0; i < 200; i++) {
    const jewel = rollUniqueJewel(() => ((i * 37) % 100) / 100,
      {kind: 'normal', level: 80});
    assert.ok(!post319UniqueVersion(
      UNIQUE_JEWEL_DEFS.find(d => d.id === jewel.unique)?.name || ''),
      jewel.unique);
    const flask = rollUniqueFlask(() => ((i * 53) % 100) / 100, {});
    assert.ok(!post319UniqueVersion(flask.name), flask.name);
  }
  assert.ok(UNIQUE_FLASK_DEFS.some(d => post319UniqueVersion(d.name)),
    '数据保留 3.20+ 药剂定义');
  assert.equal(rollUniqueTincture(() => .5, {}), null);
  // defId 直给保留系统可用（已有存档/测试）
  assert.ok(rollUniqueTincture(() => .5, {defId: 'sap-of-the-seasons'}));
});

test('技能石商店不卖 3.20+，名单 id 真实存在于目录口径', () => {
  const catalog = shopCatalog();
  assert.ok(catalog.every(g => !post319GemVersion(g.id)));
  assert.ok(POST_319_GEMS.length >= 90);
  assert.equal(post319GemVersion('pob-volcanic-fissure'), '3.20.0');
  assert.equal(post319GemVersion('pob-support-trauma'), '3.22.0');
  assert.equal(post319GemVersion('pob-arc'), null);
});
