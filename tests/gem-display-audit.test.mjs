import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createGame} from '../src/core/engine.mjs';
import {SKILLS, SUPPORTS} from '../src/core/data.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {POB_PERSISTENT_EFFECT_GEMS} from '../src/skills/pob-persistent-effect-rules.mjs';
import {pobGemDisplayName} from '../src/skills/skill-data.mjs';
import {gemDisplayModel, gemDisplayText} from '../src/ui/gem-display.mjs';
import {gemTileTip} from '../src/ui/skill-tiles.mjs';
import {shopView,shopGemTip} from '../src/ui/shop-view.mjs';
import {shopEntry} from '../src/items/shop.mjs';

// Display completeness audit for the 526 in-scope gems (coverage-matrix
// denominator, including the two restored ancestral totems): every gem
// card must carry level, requirements, cost/reservation/multiplier,
// effectiveness, stat lines (constant stats included) and quality
// effect, in Chinese, with numbers matching the source level tables.
const matrix = JSON.parse(readFileSync(new URL('../work/skill-gem-coverage-matrix.json', import.meta.url), 'utf8'));
const inScope = matrix.rows.filter(row => row.completionStatus === 'in-scope');
const local = new Map([...SKILLS, ...SUPPORTS, ...POB_PERSISTENT_EFFECT_GEMS].map(gem => [gem.id, gem]));
const english = text => text.match(/[A-Za-z][A-Za-z']*/g);

function modelFor(id, level, quality = 0) {
  const data = GEM_LEVEL_DATA[id];
  const role = data?.sourceGem?.roles?.includes('support') ? 'support' : 'active';
  const gem = local.get(id);
  return gemDisplayModel(id, {
    level, quality,
    name: gem?.name || pobGemDisplayName(id, role),
    description: gem?.description,
    tags: gem?.tags,
  });
}

test('all 526 in-scope gems render a complete Chinese card at levels 1 and 20', () => {
  assert.equal(inScope.length, 526);
  for (const row of inScope) {
    const data = GEM_LEVEL_DATA[row.projectId];
    for (const level of [1, 20]) {
      const model = modelFor(row.projectId, level);
      assert.ok(model, `${row.projectId} 缺显示模型`);
      assert.equal(english(model.name), null, `${row.projectId} 名称有英文：${model.name}`);
      assert.ok(model.requirements.level > 0, `${row.projectId} 缺需求等级`);
      const text = gemDisplayText(row.projectId, {
        level, name: model.name, description: model.description, tags: model.tags,
      });
      assert.equal(english(text), null, `${row.projectId} 等级${level} 有英文残留：${english(text)}`);
      assert.ok(text.includes(`等级${level}`), `${row.projectId} 缺等级行`);
      assert.ok(text.includes('需求：等级'), `${row.projectId} 缺需求行`);
      assert.ok(model.statLines.length || model.description,
        `${row.projectId} 等级${level} 既无词条行也无机制说明`);
      if (!data) continue; // ancestral totems carry their own table
      const sourceRow = data.levelRows[Math.min(level, data.levelRows.length) - 1];
      if (Object.keys(sourceRow.cost || {}).length || sourceRow.manaCost) {
        assert.match(model.metaLines.join(' '), /耗魔|消耗/, `${row.projectId} 缺消耗行`);
      }
      if (sourceRow.manaMultiplier) {
        assert.ok(model.metaLines.includes(`魔力倍率 ${100 + sourceRow.manaMultiplier}%`),
          `${row.projectId} 魔力倍率与源数据不一致`);
      }
      if (sourceRow.manaReservationPercent || sourceRow.lifeReservationPercent
        || sourceRow.manaReservationFlat || sourceRow.lifeReservationFlat) {
        assert.match(model.metaLines.join(' '), /保留/, `${row.projectId} 缺保留行`);
      }
      const addedEff = data.addedDamageEffectiveness?.[Math.min(level, data.addedDamageEffectiveness.length) - 1];
      if (Number.isFinite(addedEff)) {
        assert.ok(model.metaLines.some(line => line.startsWith('附加伤害效用')),
          `${row.projectId} 缺附加伤害效用行`);
      }
      if (Object.keys(data.qualityStats || {}).length) {
        assert.ok(model.qualityLines.length, `${row.projectId} 缺品质效果行`);
        assert.equal(english(model.qualityLines.join(' ')), null, `${row.projectId} 品质行有英文`);
      }
      // Constant stats (additional projectiles, ignite chance, ...) must
      // surface as lines, not stay buried in the level table.
      const projectiles = data.constantStats?.number_of_additional_projectiles;
      if (projectiles) {
        assert.ok(model.statLines.some(line => line.includes(`发射 ${projectiles} 额外 投射物`)),
          `${row.projectId} 缺 +${projectiles} 投射物行：${model.statLines.join('；')}`);
      }
    }
  }
});

test('projectile supports show how many extra projectiles they add', () => {
  const cases = [
    ['pob-support-lesser-multiple-projectiles', 2],
    ['pob-support-greater-multiple-projectiles', 4],
    ['pob-support-awakened-greater-multiple-projectiles', 5],
    ['pob-support-volley', 2],
    ['pob-support-greater-volley', 4],
    ['pob-support-barrage', 4],
    ['pob-support-arrow-nova', 4],
  ];
  for (const [id, count] of cases) {
    const model = modelFor(id, 20);
    assert.ok(model.statLines.some(line => line.includes(`发射 ${count} 额外 投射物`)),
      `${id} 应显示发射 ${count} 额外投射物，实际：${model.statLines.join('；')}`);
  }
  // Barrage (active) shows additional projectiles from constant stats (3.19).
  assert.ok(modelFor('pob-barrage', 20).statLines.some(line => line.includes('发射 4 额外 投射物')));
  assert.ok(modelFor('split', 20).statLines.some(line => line.includes('基础数量额外箭矢 +8')));
});

test('display numbers match the source level tables', () => {
  const fireball = modelFor('fireball', 20);
  assert.ok(fireball.metaLines.includes('耗魔 25')); // 3.19
  assert.ok(fireball.metaLines.includes('附加伤害效用 370%')); // 3.19
  // Base damage is scaled by the PoB effectiveness formula, not the raw
  // 0.8-1.2 level-row values.
  assert.ok(fireball.statLines.some(line => /造成 \d{3,} 至 \d{3,} 火焰伤害/.test(line)),
    fireball.statLines.join('；'));
  const haste = modelFor('pob-haste', 20);
  assert.ok(haste.metaLines.includes('保留 50% 魔力'));
  assert.ok(haste.statLines.some(line => line.includes('24% 提高攻击速度')));
  const gmp = modelFor('pob-support-greater-multiple-projectiles', 1);
  assert.ok(gmp.metaLines.includes('魔力倍率 150%'));
  assert.ok(gmp.statLines.some(line => line.includes('-35% 总增 投射物伤害'))); // L1 row; L20 is -26%
  const warchief = modelFor('pob-ancestral-warchief', 20);
  assert.ok(warchief.metaLines.includes('耗魔 11'));
  assert.ok(warchief.statLines.some(line => line.includes('166% 基础攻击伤害')));
  assert.ok(warchief.statLines.some(line => line.includes('近战伤害总增 +18%')));
  // Quality contribution folds into the stat line at the shown quality.
  const quality = modelFor('pob-support-greater-multiple-projectiles', 20, 20);
  assert.ok(quality.statLines.some(line => line.includes('10% 提高 投射物伤害')),
    quality.statLines.join('；'));
});

test('hover card uses effective level and survives persistent gems', () => {
  const s = createGame('shadow', 5);
  const haste = POB_PERSISTENT_EFFECT_GEMS.find(gem => gem.id === 'pob-haste');
  const html = gemTileTip(s, haste, 'support', () => '');
  assert.ok(html.includes('迅捷'));
  assert.ok(html.includes('保留 50% 魔力'), html);
  assert.equal(english(html.replace(/<[^>]+>/g, ' ')), null);
  const gmp = SUPPORTS.find(gem => gem.id === 'pob-support-greater-multiple-projectiles');
  const tip = gemTileTip(s, gmp, 'support', () => '');
  assert.ok(tip.includes('发射 4 额外 投射物'), tip);
  assert.ok(tip.includes('魔力倍率 150%'), tip);
  assert.ok(tip.includes('品质效果'), tip);
});

test('shop tiles are icon-only and hover carries the full gem card', () => {
  const s = createGame('shadow', 5);
  const html = shopView(s, {attr: 'all', kind: 'support', query: '多重投射物'}, null, '');
  assert.ok(html.includes('data-shop-gem='), '商店格走统一悬停');
  assert.ok(!html.includes('title='), '商店格不用原生 title 说明书');
  const entry = shopEntry('pob-support-lesser-multiple-projectiles');
  const tip = shopGemTip(s, entry);
  assert.ok(tip.includes('发射 2 额外 投射物'), '商店悬停应写明多重投射物加几根');
  assert.ok(tip.includes('魔力倍率 130%'));
});
