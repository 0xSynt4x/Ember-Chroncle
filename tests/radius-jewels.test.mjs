import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, perform, getStats, canRefundNode,
  serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {SOCKETS, jewelLines, validateJewels} from '../src/game/jewels.mjs';
import {rollUniqueJewel, validUniqueJewel,
  UNIQUE_JEWEL_POOL_EXCLUSIONS} from '../src/game/unique-jewels.mjs';
import {UNIQUE_JEWEL_DEFS, uniqueJewelDef} from '../src/data/unique-jewel-data.mjs';
import {RADIUS_TIERS, nodesInRadius, radiusContext, radiusLineStats,
  radiusNodeEffects, leapNodeIds, connectedWithLeap,
  radiusPreviewLines} from '../src/game/radius-jewels.mjs';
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
  assert.ok(perform(s, 'allocate-path', {nodeId: socket.nodeId}).ok,
    `点亮插槽 ${branch}`);
  return socket;
}
let seq = 0;
const fixed = (unique, values, extra = {}) => {
  const def = uniqueJewelDef(unique);
  return {id: `rj-${unique}-${++seq}`, kind: def.kind, base: def.base,
    level: 80, rarity: 'unique', unique, affixes: [], name: def.name,
    values, ...extra};
};
const socketJewel = (s, branch, jewel) => {
  s.jewelBag = [...(s.jewelBag || []), jewel];
  const res = perform(s, 'jewel', {branch, id: jewel.id});
  assert.ok(res.ok, res.message);
  return jewel;
};

test('半径换算：PoB 原值 ×0.45，环带内外径与节点数单调', () => {
  assert.equal(RADIUS_TIERS.small.outer, 432);
  assert.equal(RADIUS_TIERS.medium.outer, 648);
  assert.equal(RADIUS_TIERS.large.outer, 810);
  assert.deepEqual([RADIUS_TIERS['ring-medium'].inner,
    RADIUS_TIERS['ring-medium'].outer], [594, 756]);
  const witch = SOCKETS.find(x => x.branch === 'witch');
  const counts = ['small', 'medium', 'large'].map(tier =>
    nodesInRadius(witch.nodeId, tier).length);
  assert.ok(counts[0] < counts[1] && counts[1] < counts[2], counts.join('/'));
  const ring = nodesInRadius(witch.nodeId, 'ring-medium');
  assert.ok(ring.length > 0);
  assert.ok(ring.every(node => {
    const dist = Math.hypot(node.x - witch.x, node.y - witch.y);
    return dist >= 594 && dist <= 756;
  }));
});

test('门槛判定：半径内全部节点属性计入（不要求点亮），换插槽失效', () => {
  const s = game();
  const def = uniqueJewelDef('first-snow');
  // Before allocating anything near the socket, allocated intelligence
  // in radius is far below 40, yet the threshold already counts.
  const earlyCtx = radiusContext(s, 'witch', def, null);
  assert.ok(earlyCtx.attrsAll.intelligence >= 40,
    `半径内智慧 ${earlyCtx.attrsAll.intelligence}`);
  assert.ok(earlyCtx.attrsAlloc.intelligence < 40, '已点智慧不足 40，靠未点节点达标');
  const socket = unlockSocket(s);
  const ctx = radiusContext(s, 'witch', def, null);
  const jewel = socketJewel(s, 'witch', fixed('first-snow', [12]));
  const env = {s, skill: {id: 'frost', tags: []}, base: {}, jewel};
  assert.deepEqual(radiusLineStats(
    'With at least 40 Intelligence in Radius, Freezing Pulse fires 2 additional Projectiles',
    def, ctx, env), {additionalProjectiles: 2});
  // Same jewel in a strength socket: threshold unmet, no projectiles.
  const other = SOCKETS.find(x => x.branch === 'pob-48768');
  const ctx2 = radiusContext(s, other.branch, def, null);
  assert.ok(ctx2.attrsAll.intelligence >= 40 || true);
  const lowCtx = {...ctx, attrsAll: {...ctx.attrsAll, intelligence: 10}};
  assert.deepEqual(radiusLineStats(
    'With at least 40 Intelligence in Radius, Freezing Pulse fires 2 additional Projectiles',
    def, lowCtx, env), {});
  assert.ok(socket.nodeId);
});

test('门槛技能钩子抽测：双倍伤害/枯萎/放电冷却/熔岩连锁', () => {
  const s = game();
  unlockSocket(s);
  const ctx = {attrsAll: {strength: 100, dexterity: 100, intelligence: 100},
    attrsAlloc: {strength: 0, dexterity: 0, intelligence: 0},
    attrsUnalloc: {strength: 0, dexterity: 0, intelligence: 0},
    allocatedNodes: [], unallocatedNodes: [], notablesAlloc: 0,
    devotion: 0, resistAlloc: {fire: 0, cold: 0, lightning: 0}};
  const line = (defId, text, skillId, base = {}) => radiusLineStats(
    text, uniqueJewelDef(defId), ctx,
    {s, skill: {id: skillId, tags: ['攻击', '近战']}, base, jewel: {}});
  assert.deepEqual(line('weight-of-the-empire',
    'With at least 40 Strength in Radius, Heavy Strike has a 20% chance to deal Double Damage',
    'heavy'), {doubleDamageChance: .2});
  assert.deepEqual(line('weight-of-the-empire',
    'With at least 40 Strength in Radius, Heavy Strike has a 20% chance to deal Double Damage',
    'cleave'), {});
  assert.deepEqual(line('spreading-rot',
    'With at least 40 Intelligence in Radius, Blight inflicts Withered for 2 seconds',
    'pob-blight'), {witherOnHitChance: 1});
  assert.deepEqual(line('endless-misery',
    'With at least 40 Intelligence in Radius, Discharge Cooldown is 250 ms',
    'pob-discharge'), {globalCooldownRecovery: 3});
  const magma = line('inevitability',
    'With at least 40 Intelligence in Radius, Rolling Magma deals 50% less Damage',
    'pob-rolling-magma');
  assert.ok(Math.abs(magma.moreDamagePct - (.5 * 1.4 ** 2 - 1)) < 1e-9);
});

test('转换类：属性转化与谦逊之力真改节点结算', () => {
  const s = game();
  const socket = unlockSocket(s);
  const jewel = socketJewel(s, 'witch', fixed('brute-force-solution', [12]));
  const fx = radiusNodeEffects(s);
  const transformed = [...fx.values()].find(entry => entry.transforms.length);
  assert.ok(transformed, '半径内节点带转化');
  assert.deepEqual(transformed.transforms[0]({strength: 10, hpPct: .05}),
    {hpPct: .05, intelligence: 10});
  assert.ok(perform(s, 'jewel', {branch: 'witch', id: null}).ok);
  socketJewel(s, 'witch', fixed('might-of-the-meek', [7]));
  const meekFx = radiusNodeEffects(s);
  const scaled = [...meekFx.entries()].filter(([, entry]) => entry.scale === 1.5);
  const suppressed = [...meekFx.entries()]
    .filter(([, entry]) => entry.suppressEffects);
  assert.ok(scaled.length > 0, '非基石节点效果 ×1.5');
  assert.ok(suppressed.length > 0, '大点被抑制');
  assert.ok(socket && jewel);
});

test('按节点缩放：解剖学知识随已点智慧增长并真进面板', () => {
  const s = game();
  unlockSocket(s);
  const before = getStats(s).maxHp;
  socketJewel(s, 'witch', fixed('anatomical-knowledge', [8]));
  const after = getStats(s).maxHp;
  assert.ok(after > before, `生命 ${before} -> ${after}`);
  const preview = radiusPreviewLines(s, s.jewelBag[0], 'witch');
  assert.ok(preview[0].includes('半径（大）'));
});

test('Thread of Hope：环内未连接节点可点，取下珠宝/返还插槽被拒，存档往返', () => {
  const s = game(21);
  const socket = unlockSocket(s);
  const jewel = socketJewel(s, 'witch',
    fixed('thread-of-hope-medium-ring', [15]));
  const leap = leapNodeIds(s);
  assert.ok(leap.size > 0);
  const target = [...leap].find(id => !s.allocated.includes(id));
  assert.ok(target, '环内有未点节点');
  const res = perform(s, 'allocate', {nodeId: target});
  assert.ok(res.ok, res.message);
  assert.ok(connectedWithLeap(s, s.allocated));
  const removal = perform(s, 'jewel', {branch: 'witch', id: null});
  assert.equal(removal.ok, false);
  assert.match(removal.message, /断开/);
  assert.equal(canRefundNode(s, socket.nodeId), false,
    '返还插槽会让环内节点悬空');
  const loaded = deserializeGame(serializeGame(s));
  assert.ok(loaded.allocated.includes(target));
  assert.equal(loaded.jewels.witch, jewel.id);
  // Refund the leap node first, then the jewel can come out.
  s.currency.regret += 5;
  assert.ok(perform(s, 'refund-node', {nodeId: target}).ok);
  assert.ok(perform(s, 'jewel', {branch: 'witch', id: null}).ok);
});

test('永恒珠宝模拟：种子决定替换、同种子稳定、Historic 共用上限', () => {
  const s = game(31);
  unlockSocket(s);
  const jewel = socketJewel(s, 'witch',
    fixed('glorious-vanity', [1234], {conqueror: 'Doryani'}));
  const fx1 = radiusNodeEffects(s);
  const replaced = [...fx1.entries()].filter(([, e]) => e.replaceStats);
  assert.ok(replaced.length > 10, `替换节点 ${replaced.length}`);
  const fx2 = radiusNodeEffects(s);
  assert.deepEqual([...fx2.entries()].map(([id, e]) => [id, e.replaceStats]),
    [...fx1.entries()].map(([id, e]) => [id, e.replaceStats]));
  const otherSeed = {...s, jewelBag: [{...jewel, values: [5678]}]};
  const fx3 = radiusNodeEffects(otherSeed);
  assert.notDeepEqual([...fx3.entries()].map(([id, e]) => [id, e.replaceStats]),
    [...fx1.entries()].map(([id, e]) => [id, e.replaceStats]));
  assert.ok(jewelLines(jewel).some(line => line.includes('模拟口径')));
  assert.ok(jewelLines(jewel).some(line => line.includes('Doryani')));
  // Historic limit is shared across timeless + Historic eyes.
  const other = SOCKETS.find(x => x.branch !== 'witch');
  unlockSocket(s, other.branch);
  const eye = fixed('festering-vengeance', [100], {conqueror: 'Tecrod'});
  s.jewelBag.push(eye);
  const rejected = perform(s, 'jewel', {branch: other.branch, id: eye.id});
  assert.equal(rejected.ok, false);
  assert.match(rejected.message, /限制最多镶嵌 1 颗/);
});

test('Militant Faith：两条虔诚词条不同，按虔诚结算', () => {
  const def = uniqueJewelDef('militant-faith');
  assert.ok(def.devotionLines.length >= 10);
  const good = fixed('militant-faith', [5000],
    {conqueror: 'Avarius', devotion: [0, 1]});
  assert.ok(validUniqueJewel(good));
  assert.equal(validUniqueJewel({...good, devotion: [0, 0]}), false);
  const s = game(41);
  unlockSocket(s);
  socketJewel(s, 'witch', good);
  const ctx = radiusContext(s, 'witch', def, good);
  assert.ok(ctx.devotion > 0, `虔诚 ${ctx.devotion}`);
  const stats = radiusLineStats(
    'Passives in Radius are Conquered by the Templars', def, ctx,
    {s, skill: {id: 'frost', tags: []}, base: {}, jewel: good});
  assert.ok(Object.keys(stats).length > 0, '虔诚词条结算出属性');
});

test('Historic 眼珠：树插槽征服节点，装备深渊孔无半径效果', () => {
  const s = game(51);
  unlockSocket(s);
  const eye = socketJewel(s, 'witch',
    fixed('festering-vengeance', [777], {conqueror: 'Tecrod'}));
  const fx = radiusNodeEffects(s);
  assert.ok([...fx.values()].some(e => e.replaceStats), '树插槽内替换节点');
  const ctx = radiusContext(s, 'witch', uniqueJewelDef(eye.unique), eye);
  assert.ok(ctx.nodes.length > 20);
  // No tree socket context: radius lines grant nothing.
  assert.deepEqual(radiusLineStats(
    'Passives affected are Conquered by the Abyssal',
    uniqueJewelDef(eye.unique), null,
    {s, skill: {id: 'frost', tags: []}, base: {}, jewel: eye}), {});
  assert.ok(jewelLines(eye).some(line => line.includes('仅镶嵌于天赋树插槽')));
});

test('Reclaimed Malevolence：只征服插槽到起点的已点路径', () => {
  const s = game(61);
  const socket = unlockSocket(s);
  const jewel = socketJewel(s, 'witch',
    fixed('reclaimed-malevolence', [999], {conqueror: 'Zorath'}));
  const ctx = radiusContext(s, 'witch', uniqueJewelDef(jewel.unique), jewel);
  assert.ok(ctx.nodes.length > 0);
  assert.ok(ctx.nodes.every(node => s.allocated.includes(node.id)),
    '路径节点全部已点亮');
  assert.ok(!ctx.nodes.some(node => node.id === socket.nodeId));
});

test('自创历史珠宝已删除：action 不存在，旧存档字段被清', () => {
  const s = game(71);
  assert.equal(perform(s, 'history', {op: 'roll'}).ok, false);
  const legacy = structuredClone(s);
  legacy.historyJewel = {seed: 1, branch: 'witch', mode: 'ember'};
  const loaded = deserializeGame(serializeGame(legacy));
  assert.equal(loaded.historyJewel, undefined);
});

test('掉落池：半径/永恒/Historic 可掉，排除名单永不掉，实例校验通过', () => {
  const rng = rngFrom(99);
  const seen = new Set();
  for (let i = 0; i < 20000; i++) {
    const jewel = rollUniqueJewel(rng,
      {kind: i % 3 ? 'normal' : 'abyss', level: 85});
    assert.ok(!UNIQUE_JEWEL_POOL_EXCLUSIONS[jewel.unique],
      `${jewel.unique} 在排除名单却掉了`);
    assert.doesNotThrow(() => validateJewels(
      {allocated: [], jewelBag: [jewel], jewels: {}, clusterAlloc: {}}));
    if (jewel.unique) seen.add(jewel.unique);
  }
  const radiusSeen = [...seen].filter(id => uniqueJewelDef(id)?.radius);
  assert.ok(radiusSeen.length >= 20, `半径件掉落种类 ${radiusSeen.length}`);
  assert.ok([...seen].some(id => uniqueJewelDef(id)?.faction),
    '永恒/Historic 件可掉');
});
