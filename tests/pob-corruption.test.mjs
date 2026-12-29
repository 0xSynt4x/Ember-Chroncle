import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {ITEM_BASES, UNIQUE_BASES, ITEM_BASE_SOURCE} from '../src/items/item-bases.mjs';
import {POB_BASE_TAG_IDS, POB_UNIQUE_BASE_TAG_IDS, POB_BASE_TAGS} from '../src/data/pob-mod-data.mjs';
import {random} from '../src/core/systems.mjs';
import {corruptionView} from '../src/ui/corruption-view.mjs';
import {gemLevelLabel, gemLevelStat} from '../src/skills/gem-levels.mjs';
import {
  CORRUPT_MODS, POB_CORRUPTION_SOURCE, corruptionLines, corruptionPool, corruptionRange, grantCorruption, validateCorruption,
} from '../src/items/corruption.mjs';

function item(english, level = 100) {
  const base = ITEM_BASES.find(def => def.english === english);
  return {baseId:base.id, baseName:base.name, level, slot:base.slot, rarity:'rare', prefixes:[], suffixes:[]};
}

test('ModCorrupted.lua 快照可重建，普通与传奇专属基底的正权重词缀按标签顺序和物等筛选', (t) => {
  // Rebuilding needs the local PoB source; the snapshot assertions below
  // run from the committed data either way.
  if (existsSync(new URL('../PathOfBuilding-dev/src/Data/ModCorrupted.lua', import.meta.url))) {
    const importer = fileURLToPath(new URL('../tools/import-pob-corruption.mjs', import.meta.url));
    execFileSync(process.execPath, [importer, '--check'], {windowsHide:true});
  } else t.diagnostic('local PoB source snapshot not present; rebuild check skipped');
  assert.equal(POB_CORRUPTION_SOURCE.modCount, 371);
  assert.equal(ITEM_BASES.length, ITEM_BASE_SOURCE.baseCount);
  assert.equal(UNIQUE_BASES.length, ITEM_BASE_SOURCE.uniqueBaseCount);
  const reachable = new Map();
  const tagIds = [...POB_BASE_TAG_IDS, ...POB_UNIQUE_BASE_TAG_IDS];
  for (const [index, base] of [...ITEM_BASES, ...UNIQUE_BASES].entries()) {
    const tags = POB_BASE_TAGS[tagIds[index]].tags;
    const gear = {baseId:base.id, level:100};
    const pool = corruptionPool(gear);
    const expected = new Map();
    for (const def of CORRUPT_MODS) {
      const weight = def.weights.find(([tag]) => tags.includes(tag))?.[1];
      if (weight > 0) expected.set(def.id, weight);
    }
    assert.deepEqual(new Map(pool.map(def => [def.id, def.weight])), expected, base.english);
    const low = corruptionPool({...gear, level:1});
    assert.ok(new Set(low.map(def => def.group)).size >= 2);
    assert.ok(low.every(def => def.level === 1));
    for (const def of pool) reachable.set(def.id, {def, gear});
  }
  assert.equal(reachable.size, 234);
  for (const {def, gear} of reachable.values()) {
    assert.ok(!corruptionPool({...gear, level:def.level - 1}).some(entry => entry.id === def.id));
    for (const bound of ['min', 'max']) {
      const values = def.ranges.map(range => range[bound]);
      const rolled = {...gear, level:def.level, corrupted:true, corruptionMods:[{id:def.id, values}]};
      validateCorruption(rolled);
      const lines = corruptionLines(rolled);
      assert.equal(lines.filter(line => line.text).length, def.lines.length, def.id);
      for (const line of lines) {
        if (line.stat) assert.ok(Number.isFinite(line.value) && line.min <= line.value && line.value <= line.max, def.id);
        // Settled outside the stat sum (socketed support / curse on
        // hit / aura grant) must not be labelled 未结算, and anything
        // else without a stat must be.
        else if (def.mapped) assert.doesNotMatch(line.text, /未结算/, def.id);
        else assert.match(line.text, /未结算/, def.id);
        assert.doesNotMatch(line.text, /undefined|NaN/);
      }
    }
  }
});

test('法杖的零权重覆盖单手武器规则，稀有高阶和低阶词缀共用同一组', () => {
  const wand = corruptionPool(item('Driftwood Wand'));
  assert.ok(wand.some(def => def.id === 'V2LocalIncreasedAttackSpeedWandCorrupted_'));
  assert.ok(!wand.some(def => def.id === 'V2LocalIncreasedAttackSpeed1hCorrupted'));
  const ring = item('Iron Ring');
  const cold = corruptionPool(ring).filter(def => def.group === 'AddedColdDamageToSpellsAndAttacks');
  assert.deepEqual(cold.map(def => [def.level, def.weight]), [[1, 1000], [31, 1000], [81, 250]]);
  assert.deepEqual(cold[2].ranges, [{min:12, max:16, step:1}, {min:24, max:28, step:1}]);
  assert.equal(corruptionPool({...ring, level:80}).some(def => def.id === cold[2].id), false);
});

test('双隐式按权重随机，第一组的所有阶级从第二次抽取中移除', () => {
  const ring = {...item('Iron Ring'), corrupted:true};
  const pool = corruptionPool(ring);
  const first = new Set();
  const stream = {seed:42};
  for (let i = 0; i < 3000; i++) {
    const reference = {...stream};
    grantCorruption(stream, ring, 2);
    first.add(ring.corruptionMods[0].id);
    let available = pool;
    for (const mod of ring.corruptionMods) {
      const weight = available.reduce((sum, def) => sum + def.weight, 0);
      const target = random(reference) * weight;
      let cumulative = 0;
      const selected = available.find(def => (cumulative += def.weight) > target);
      assert.equal(mod.id, selected.id);
      for (const range of selected.ranges) if (range.min !== range.max) random(reference);
      available = available.filter(def => def.group !== selected.group);
    }
    assert.equal(stream.seed, reference.seed);
    validateCorruption(ring);
  }
  assert.equal(first.size, pool.length);
});

test('物等、零权重、双位小数与额外掷值在存档中严格校验', () => {
  const gloves = {...item('Iron Gauntlets', 60), corrupted:true};
  const id = 'V2IncreasedAtackCriticalStrikeCorruption';
  gloves.corruptionMods = [{id, values:[.59]}];
  validateCorruption(gloves);
  assert.equal(corruptionLines(gloves)[0].value, .59 / 100);
  assert.throws(() => validateCorruption({...gloves, level:59}));
  for (const values of [[.591], [.49], [.81], [0], [.59, .61]]) {
    assert.throws(() => validateCorruption({...gloves, corruptionMods:[{id, values}]}));
  }
  const wand = {...item('Driftwood Wand'), corrupted:true};
  wand.corruptionMods = [{id:'V2LocalIncreasedAttackSpeed1hCorrupted', values:[6]}];
  assert.throws(() => validateCorruption(wand));
});

test('腐化宝石等级按共用标签解析，保留装备限制、整数等级与中文说明', () => {
  const gems = CORRUPT_MODS.filter(def => def.weights.some(([, weight]) => weight > 0) && def.lines[0].includes('to Level of '));
  assert.equal(gems.length, 19);
  const wand = corruptionPool(item('Driftwood Wand'));
  const gloves = corruptionPool(item('Iron Gauntlets'));
  assert.ok(wand.some(def => def.id === 'V2GlobalIncreaseFireSpellSkillGemLevelCorrupted'));
  assert.ok(!gloves.some(def => def.id === 'V2GlobalIncreaseFireSpellSkillGemLevelCorrupted'));
  assert.ok(gloves.some(def => def.id === 'V2GemLevelCorrupted'));
  assert.ok(!wand.some(def => def.id === 'V2GemLevelCorrupted'));
  for (const def of gems) {
    const stat = gemLevelStat(def.lines[0]);
    const values = def.ranges.map(range => range.max);
    const [line] = corruptionLines({corruptionMods:[{id:def.id, values}]});
    if (!stat) {
      assert.equal(line.stat, undefined);
      assert.match(line.text, /未结算/);
      continue;
    }
    assert.equal(line.stat, stat, def.id);
    assert.equal(line.scope, 'global');
    assert.equal(line.value, values[0]);
    assert.ok(Number.isInteger(line.value));
    assert.equal(line.text, `${gemLevelLabel(stat)} +${line.value}`);
    assert.equal(corruptionRange(def), line.text);
  }
});

test('工坊列出所选部位词池、范围、权重和未结算效果，说明祭坛四结果费用 2 神圣', () => {
  const ring = item('Iron Ring', 31);
  const s = {inventory:[ring], currency:{vaal:0, divine:2}};
  const view = corruptionView(s, ring, String);
  for (const def of corruptionPool(ring)) {
    assert.ok(view.includes(corruptionRange(def)), def.id);
    assert.ok(view.includes(`权重 ${def.weight} · ${def.group}`), def.id);
  }
  assert.match(view, /四结果各 25%：<strong class="red">销毁<\/strong> · 双腐化隐式 · 全白孔 · 重铸稀有 6 词缀/);
  assert.match(view, /执行 · 神圣石 ×2/);
  // 未结算效果如实标注;该戒指词池现已全部结算则无此字样。
  if (corruptionPool(ring).some(def => !def.mapped)) assert.match(view, /未结算/);
  assert.doesNotMatch(view, /局部攻击速度|全域附加冰霜伤害 12–16| disabled|瓦尔宝珠/);
});

test('腐化池结算计数：371 条中 341 完全结算，可达池 227/234，其余如实标注', () => {
  assert.equal(CORRUPT_MODS.length, 371);
  assert.equal(CORRUPT_MODS.filter(def => def.mapped).length, 341);
  assert.equal(CORRUPT_MODS.filter(def => def.partial).length, 1);
  const reachable = new Set();
  for (const base of [...ITEM_BASES, ...UNIQUE_BASES])
    for (const def of corruptionPool({baseId:base.id, level:100})) reachable.add(def.id);
  const pool = CORRUPT_MODS.filter(def => reachable.has(def.id));
  assert.equal(pool.length, 234);
  assert.equal(pool.filter(def => def.mapped).length, 227);
  // Every unsettled effect is labelled; none masquerades as settled.
  for (const def of CORRUPT_MODS.filter(def => !def.mapped)) {
    const lines = corruptionLines({corruptionMods:[{id:def.id,
      values:def.ranges.map(range => range.max)}]});
    assert.ok(lines.some(line => /未结算/.test(line.text)), def.id);
  }
});
