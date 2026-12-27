import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, perform, getStats,
  serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {SOCKETS, rollJewel, rollUniqueClusterJewel, jewelStats,
  jewelLines, validateJewels, UNIQUE_CLUSTER_KEYSTONES} from '../src/game/jewels.mjs';
import {rollUniqueJewel, rollWatchersEye, unresolvedUniqueJewelLines,
  UNIQUE_JEWEL_POOL_EXCLUSIONS, activeAuraGemIds} from '../src/game/unique-jewels.mjs';
import {UNIQUE_JEWEL_DEFS, WATCHER_EYE_MODS} from '../src/data/unique-jewel-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {POB_UNIQUES} from '../src/items/pob-uniques.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const rngFrom = seed => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
function game(seed = 11) {
  const s = createGame('witch', seed);
  s.level = 90;
  equipGemAttributes(s);
  return s;
}
function unlockSocket(s, branch = 'witch') {
  const socket = SOCKETS.find(x => x.branch === branch);
  assert.ok(perform(s, 'allocate-path', {nodeId: socket.nodeId}).ok);
  return socket;
}
const fixed = (unique, values, extra = {}) => {
  const def = UNIQUE_JEWEL_DEFS.find(d => d.id === unique);
  return {id: `uj-${unique}-${Math.random()}`, kind: def.kind, base: def.base,
    level: 80, rarity: 'unique', unique, affixes: [], name: def.name,
    values, ...extra};
};

test('传奇珠宝数据：214 定义（含半径/门槛/永恒/Historic），守望池 96 条/16 光环，陷阱件不在数据里', () => {
  assert.equal(UNIQUE_JEWEL_DEFS.length, 214);
  assert.equal(UNIQUE_JEWEL_DEFS.filter(d => d.kind === 'abyss').length, 9);
  assert.equal(UNIQUE_JEWEL_DEFS.filter(d => d.radius).length, 116);
  assert.equal(UNIQUE_JEWEL_DEFS.filter(d => d.faction).length, 11);
  assert.equal(WATCHER_EYE_MODS.length, 96);
  assert.equal(new Set(WATCHER_EYE_MODS.map(m => m.aura)).size, 16);
  const names = new Set(UNIQUE_JEWEL_DEFS.map(d => d.name));
  for (const absent of ['Cheap Construction', 'Hair Trigger', 'Unstable Payload',
    'Coated Shrapnel'])
    assert.ok(!names.has(absent), `${absent} 不应存在`);
  for (const present of ['Festering Vengeance', 'Reclaimed Malevolence',
    'Thread of Hope', 'Glorious Vanity', 'First Snow', 'Intuitive Leap'])
    assert.ok(names.has(present), `${present} 应存在`);
});

test('掉落传奇档：普通/深渊判定内约 2% 出传奇，排除名单永不掉', () => {
  const rng = rngFrom(42);
  let uniques = 0;
  for (let i = 0; i < 4000; i++) {
    const jewel = rollJewel(rng, {kind: i % 2 ? 'abyss' : 'normal', level: 85});
    if (jewel.rarity === 'unique') {
      uniques++;
      assert.ok(!UNIQUE_JEWEL_POOL_EXCLUSIONS[jewel.unique],
        `${jewel.unique} 在排除名单却掉了`);
      assert.doesNotThrow(() => validateJewels(
        {allocated: [], jewelBag: [jewel], jewels: {}, clusterAlloc: {}}));
    }
  }
  assert.ok(uniques > 40 && uniques < 140, `传奇数 ${uniques}/4000 应约 2%`);
});

test('传奇珠宝镶嵌真生效、取下失效、存档往返', () => {
  const s = game();
  unlockSocket(s);
  const jewel = fixed('emperors-might', [5]); // 5% 力量 + 10% 伤害
  s.jewelBag = [jewel];
  const before = getStats(s);
  assert.ok(perform(s, 'jewel', {branch: 'witch', id: jewel.id}).ok);
  const after = getStats(s);
  assert.ok(after.damagePct > before.damagePct, '10% 伤害生效');
  assert.ok(after.strength > before.strength, '力量提高生效');
  assert.ok(jewelLines(jewel).some(line => line.includes('increased Damage')));
  assert.ok(perform(s, 'jewel', {branch: 'witch', id: null}).ok);
  assert.equal(getStats(s).damagePct, before.damagePct);
  s.jewelBag = [jewel];
  assert.ok(perform(s, 'jewel', {branch: 'witch', id: jewel.id}).ok);
  assert.doesNotThrow(() => deserializeGame(serializeGame(s)));
});

test('Limited to 按原版限制镶嵌、掉落不限；等级需求拦截', () => {
  const s = game();
  unlockSocket(s, 'witch');
  const other = SOCKETS.find(x => x.branch !== 'witch');
  assert.ok(perform(s, 'allocate-path', {nodeId: other.nodeId}).ok);
  const a = fixed('clear-mind', [25, 50]);
  const b = fixed('clear-mind', [25, 50]);
  s.jewelBag = [a, b];
  assert.ok(perform(s, 'jewel', {branch: 'witch', id: a.id}).ok);
  const rejected = perform(s, 'jewel', {branch: other.branch, id: b.id});
  assert.equal(rejected.ok, false);
  assert.match(rejected.message, /限制最多镶嵌 1 颗/);
  // Forged save with both socketed is rejected on load.
  const forged = structuredClone(s);
  forged.jewels[other.branch] = b.id;
  assert.throws(() => deserializeGame(serializeGame(forged)), /超过镶嵌限制/);
  const low = game(12);
  low.level = 10;
  unlockSocket(low);
  const apex = fixed('apex-mode', [22]);
  low.jewelBag = [apex];
  const levelRejected = perform(low, 'jewel', {branch: 'witch', id: apex.id});
  assert.equal(levelRejected.ok, false);
  assert.match(levelRejected.message, /需要等级 20/);
});

test('Grand Spectrum 按已镶同名件数缩放，限 3 件', () => {
  const s = game();
  unlockSocket(s, 'witch');
  const branches = ['witch'];
  for (const socket of SOCKETS) {
    if (branches.length >= 3) break;
    if (socket.branch === 'witch') continue;
    if (perform(s, 'allocate-path', {nodeId: socket.nodeId}).ok)
      branches.push(socket.branch);
  }
  assert.equal(branches.length, 3);
  const jewels = branches.map(() => fixed('grand-spectrum-elemental-damage', []));
  s.jewelBag = jewels;
  jewels.forEach((jewel, i) =>
    assert.ok(perform(s, 'jewel', {branch: branches[i], id: jewel.id}).ok));
  // Each grants 15% per Grand Spectrum x3 socketed = 45% each, 135% total.
  assert.ok(Math.abs(jewelStats(s).elementalDamagePct - 1.35) < 1e-9);
});

test('Split Personality 按距起点已点节点数放大', () => {
  const s = game();
  const socket = unlockSocket(s, 'witch');
  const jewel = fixed('split-personality-life', [], {corrupted: true});
  s.jewelBag = [jewel];
  assert.ok(perform(s, 'jewel', {branch: 'witch', id: jewel.id}).ok);
  const stats = jewelStats(s);
  assert.ok(stats.maxHp > 5, `+5 生命应被距离放大，实际 ${stats.maxHp}`);
  assert.ok(socket.nodeId);
});

test('The Adorned 放大天赋孔内腐化魔法珠宝', () => {
  const s = game();
  unlockSocket(s, 'witch');
  const other = SOCKETS.find(x => x.branch !== 'witch');
  assert.ok(perform(s, 'allocate-path', {nodeId: other.nodeId}).ok);
  const magic = {id: 'cm1', kind: 'normal', base: 'cobalt', level: 50,
    rarity: 'magic', corrupted: true,
    affixes: [{id: 'PercentIncreasedLifeJewel', side: 'prefixes', values: [7]}],
    name: '腐化魔法珠宝'};
  const adorned = fixed('the-adorned', [100]);
  s.jewelBag = [magic, adorned];
  assert.ok(perform(s, 'jewel', {branch: 'witch', id: magic.id}).ok);
  assert.ok(Math.abs(jewelStats(s).hpPct - .07) < 1e-9);
  assert.ok(perform(s, 'jewel', {branch: other.branch, id: adorned.id}).ok);
  assert.ok(Math.abs(jewelStats(s).hpPct - .14) < 1e-9, '100% 提高效果后翻倍');
});

test('深渊眼珠传奇：天赋孔与装备深渊孔都生效，泡泡鞋保留效率条靠它激活', () => {
  const s = game();
  const def = POB_UNIQUES.find(d => d.english === 'Bubonic Trail');
  const boots = generateItem(s, 100, 'unique', undefined, undefined, def.id);
  s.equipment.boots = boots;
  const gaze = fixed('tecrods-gaze', [15]);
  s.jewelBag = [gaze];
  const before = getStats(s);
  assert.equal(before.manaReservationEfficiency || 0, 0);
  assert.ok(perform(s, 'abyss-jewel',
    {id: boots.id, index: 0, jewelId: gaze.id}).ok);
  const after = getStats(s);
  assert.ok(after.manaReservationEfficiency > 0, '传奇深渊珠宝激活保留效率');
  assert.ok(after.strength > before.strength, '+15 力量生效');
  assert.ok(after.critChancePct > (before.critChancePct || 0),
    '每颗凶残眼暴击率生效');
  assert.doesNotThrow(() => deserializeGame(serializeGame(s)));
});

test('星团基石传奇 7 件补齐：可滚出、镶嵌点亮基石', () => {
  assert.equal(UNIQUE_CLUSTER_KEYSTONES.length, 7);
  const rng = rngFrom(99);
  const seen = new Set();
  for (let i = 0; i < 500; i++) {
    const jewel = rollUniqueClusterJewel(rng, {level: 85});
    seen.add(jewel.unique);
    assert.doesNotThrow(() => validateJewels(
      {allocated: [], jewelBag: [jewel], jewels: {}, clusterAlloc: {}}));
  }
  for (const [id] of UNIQUE_CLUSTER_KEYSTONES)
    assert.ok(seen.has(id), `${id} 应能滚出`);
  assert.ok(seen.has('voices') && seen.has('megalomaniac'));
  const s = game();
  const outer = SOCKETS.find(x => x.region === 'witch' && x.acceptsClusterJewel);
  unlockSocket(s, outer.branch);
  const jewel = {id: 'own1', kind: 'cluster', size: 'small', nodes: 2, sockets: 0,
    enchant: 'nothingness', level: 80, rarity: 'unique',
    unique: 'one-with-nothing', name: 'One With Nothing',
    affixes: [{id: 'keystone:Hollow Palm Technique', side: 'prefixes', values: []}]};
  s.jewelBag = [jewel];
  assert.ok(perform(s, 'jewel', {branch: outer.branch, id: 'own1'}).ok);
  assert.ok(perform(s, 'cluster', {branch: outer.branch, index: 0}).ok);
  assert.ok(perform(s, 'cluster', {branch: outer.branch, index: 4}).ok);
  assert.equal(jewelStats(s)['clusterKeystone:Hollow Palm Technique'], 1);
  assert.doesNotThrow(() => deserializeGame(serializeGame(s)));
});

function watcherWithHasteMod() {
  return {id: 'we1', kind: 'normal', base: 'prismatic', level: 80,
    rarity: 'unique', unique: 'watchers-eye', affixes: [],
    name: "守望之眼 Watcher's Eye",
    watcher: {base: 'life', baseValue: 6,
      mods: [{id: 'GraceIncreasedMovementSpeed', values: [15]}]}};
}
test("守望之眼：基础条常驻，光环词条只在对应光环开启时生效", () => {
  const s = game();
  unlockSocket(s);
  s.inventory.push(s.equipment.weapon);
  const weaponType = s.equipment.weapon.weaponType;
  const weapon = generateItem(s, 100, 'normal', 'weapon', weaponType);
  const base = ITEM_BASES.find(item => item.slot === 'weapon'
    && item.weaponType === weaponType && item.socketLimit >= 3);
  applyBase(weapon, base, () => .5);
  weapon.sockets = createSocketLayout(['白', '白', '白'], [[0], [1], [2]]);
  s.equipment.weapon = weapon;
  const watcher = watcherWithHasteMod();
  s.jewelBag = [watcher];
  assert.ok(perform(s, 'jewel', {branch: 'witch', id: 'we1'}).ok);
  const noAura = getStats(s);
  assert.ok(noAura.hpPct >= .06, '基础 6% 生命常驻');
  const haste = createGemInstance(s, 'pob-grace', {level: 20, quality: 0});
  assert.ok(perform(s, 'gem-socket', {slot: 'weapon', index: 1, id: haste.id}).ok);
  const withAura = getStats(s);
  assert.ok(withAura.movementSpeed > noAura.movementSpeed + .1,
    '优雅开启后 +15% 移速词条生效');
  assert.ok(perform(s, 'gem-unsocket', {slot: 'weapon', index: 1}).ok);
  assert.ok(Math.abs(getStats(s).movementSpeed - noAura.movementSpeed) < 1e-9,
    '关掉光环后词条失效');
  assert.doesNotThrow(() => deserializeGame(serializeGame(s)));
});

test('守望之眼生成：1-3 条不同光环词条真掷值，Generosity 光环不算受影响', () => {
  const rng = rngFrom(1234);
  for (let i = 0; i < 200; i++) {
    const jewel = rollWatchersEye(rng, {level: 80});
    assert.ok(jewel.watcher.mods.length >= 1 && jewel.watcher.mods.length <= 3);
    assert.equal(new Set(jewel.watcher.mods.map(m => m.id)).size,
      jewel.watcher.mods.length);
    assert.doesNotThrow(() => validateJewels(
      {allocated: [], jewelBag: [jewel], jewels: {}, clusterAlloc: {}}));
  }
  const result = {persistentSkillStatus: {
    a: {id: 'pob-haste', active: true},
    b: {id: 'pob-anger', active: true, generosity: {nonCurseEffectPct: .3}},
    c: {id: 'pob-wrath', active: false},
  }};
  assert.deepEqual([...activeAuraGemIds(result)], ['pob-haste']);
});

test('词条覆盖：掉落池内每件传奇至少一条真生效，未解决行有清单', () => {
  const unresolved = unresolvedUniqueJewelLines();
  const unresolvedDefs = new Set(unresolved.map(line => line.split(' :: ')[0]));
  for (const def of UNIQUE_JEWEL_DEFS) {
    if (UNIQUE_JEWEL_POOL_EXCLUSIONS[def.id]) continue;
    const lines = def.lines.length;
    const bad = unresolved.filter(line => line.startsWith(`${def.id} ::`)).length;
    assert.ok(bad < lines, `${def.id} 全部词条未解决却在掉落池`);
  }
  assert.ok(unresolvedDefs.size > 0);
  // Watcher mods: at most the three known channel-less mods unresolved.
  const watcherBad = unresolved.filter(line => line.startsWith('watcher:'));
  assert.ok(watcherBad.length <= 3, watcherBad.join('\n'));
});
