import test from 'node:test';
import assert from 'node:assert/strict';
import {readTree, buildTree} from '../tools/import-pob-tree.mjs';
import {POB_GROUPS, POB_NODES} from '../src/data/pob-tree-data.mjs';
import {TREE_NODES, CLASS_START_NODES, searchTalentNodes, rankedTalentSearch} from '../src/core/talent-tree.mjs';
import {createGame, perform, serializeGame, deserializeGame, getStats} from '../src/core/engine.mjs';
import {existsSync} from 'node:fs';

// Local PoB source snapshot is not in the repo; source-comparison tests skip
// without it instead of crashing the whole file at import time.
const tree = existsSync(new URL('../../vendor/PathOfBuilding-v2.67.2/src/TreeData/3_19/tree.lua', import.meta.url))
  ? readTree() : null;
const needsTree = t => { if (!tree) { t.skip('local PoB source snapshot not present'); return true; } return false; };
const byPob = new Map(TREE_NODES.map(node => [node.pobId, node]));
const byId = new Map(TREE_NODES.map(node => [node.id, node]));

test('标准主树快照可从本地 PoB 3.19 导出重建', t => {
  if (needsTree(t)) return;
  const {nodes, groups} = buildTree(tree);
  assert.equal(nodes.length, POB_NODES.length);
  assert.equal(groups.length, POB_GROUPS.length);
  for (const [i, node] of nodes.entries()) assert.deepEqual(POB_NODES[i], node, String(node.pobId));
  for (const [i, group] of groups.entries()) assert.deepEqual(POB_GROUPS[i], group, String(group.id));
});

test('可分配节点与源文件中全部标准主树天赋、珠宝孔及双向连接一致', t => {
  if (needsTree(t)) return;
  const main = Object.values(tree.nodes).filter(node => node.skill && node.group &&
    !node.ascendancyName && !node.isMastery && !node.isProxy && !tree.groups[node.group].isProxy);
  const blighted = main.filter(node => node.isBlighted);
  assert.equal(blighted.length, 11);
  assert.ok(blighted.every(node => !byPob.has(node.skill) && node.recipe.length > 0));
  assert.equal(byPob.size, main.length - blighted.length);
  for (const source of main.filter(node => !node.isBlighted)) {
    const node = byPob.get(source.skill);
    assert.ok(node, source.name);
    assert.equal(node.pobName, source.name);
    assert.equal(node.group, source.group);
    assert.equal(node.orbit, source.orbit);
    assert.equal(node.orbitIndex, source.orbitIndex);
    assert.equal(!!node.isJewelSocket, !!source.isJewelSocket);
    assert.equal(node.adapted,undefined);
    assert.equal(node.kind === 'keystone', !!source.isKeystone);
    assert.equal(node.kind === 'notable' && !node.isJewelSocket, !!source.isNotable);
    const expected = new Set([...source.in, ...source.out].map(Number).filter(id => byPob.has(id)));
    assert.equal(node.connections.length, expected.size, node.id);
    for (const id of node.connections) {
      const next = byId.get(id);
      assert.ok(expected.has(next.pobId) && next.connections.includes(node.id), node.id);
    }
  }
});

test('PoB 魔像与 Grave Intentions 属性按 3.19 tree.lua 导入', t => {
  if (needsTree(t)) return;
  const sourceStats = id => tree.nodes[id]?.stats;
  const imported = id => byPob.get(id);

  for (const id of [15167, 24872]) {
    assert.deepEqual(sourceStats(id), [
      '20% increased Effect of Buffs granted by your Golems',
      'Golems have 15% increased Maximum Life',
    ], `tree.lua #${id}`);
    assert.deepEqual(imported(id).stats, {golemBuffEffectPct:.2, minionGolemLifePct:.15}, `#${id}`);
    assert.equal(imported(id).unsupported, undefined, `#${id}`);
  }

  assert.deepEqual(sourceStats(34506), [
    '40% increased Effect of Buffs granted by your Golems',
    '+1 to maximum number of Summoned Golems',
  ], 'tree.lua #34506');
  assert.deepEqual(imported(34506).stats, {golemBuffEffectPct:.4, minionGolemLimit:1});
  assert.equal(imported(34506).unsupported, undefined);

  assert.deepEqual(sourceStats(61982), [
    'Minions have +27% to Chaos Resistance',
    'Minions gain 20% of Maximum Life as Extra Maximum Energy Shield',
  ], 'tree.lua #61982');
  assert.deepEqual(imported(61982).stats, {minionChaosResistance:.27, minionLifeAsExtraES:.2});
  assert.equal(imported(61982).unsupported, undefined);
});

test('所有主树坐标符合 PoB 轨道角度表和组中心', t => {
  if (needsTree(t)) return;
  const angles = {
    16: [0,30,45,60,90,120,135,150,180,210,225,240,270,300,315,330],
    40: [0,10,20,30,40,45,50,60,70,80,90,100,110,120,130,135,140,150,160,170,
      180,190,200,210,220,225,230,240,250,260,270,280,290,300,310,315,320,330,340,350],
  };
  for (const node of TREE_NODES) {
    const {group, orbit, orbitIndex} = tree.nodes[node.pobId];
    const size = tree.constants.skillsPerOrbit[orbit];
    const radius = tree.constants.orbitRadii[orbit];
    const degrees = angles[size]?.[orbitIndex] ?? 360 * orbitIndex / size;
    const angle = degrees * Math.PI / 180;
    const x = tree.groups[group].x + Math.sin(angle) * radius;
    const y = tree.groups[group].y - Math.cos(angle) * radius;
    assert.ok(Math.abs(node.x - (500 + x * .45)) < .001, node.id);
    assert.ok(Math.abs(node.y - (500 + y * .45)) < .001, node.id);
  }
});

test('PoB 编号和英文名可查到同一节点，珠宝插槽与大天赋分别搜索', () => {
  assert.deepEqual(searchTalentNodes('23407'), [byPob.get(23407)]);
  assert.deepEqual(searchTalentNodes('#23407 "Perfect Agony"'), [byPob.get(23407)]);
  assert.deepEqual(searchTalentNodes('完美苦痛'), [byPob.get(23407)]);
  assert.equal(searchTalentNodes('珠宝插槽').length, 21);
  const notables = searchTalentNodes('大天赋');
  assert.equal(notables.length, 392);
  assert.ok(notables.every(node => node.kind === 'notable' && !node.isJewelSocket));
  assert.equal(TREE_NODES.filter(node => node.adapted).length, 0);
  assert.equal(TREE_NODES.filter(node => node.kind === 'keystone').length, 43);
  assert.equal(byPob.get(50288).effect, 'ironWill');
  assert.equal(byPob.get(12926).effect, 'ironGrip');
  assert.equal(byPob.get(31703).effect, 'painAttunement');
  assert.equal(byPob.get(63620).effect, 'preciseTechnique');
  assert.equal(byPob.get(40907).effect, 'unwaveringStance');
});

test('七职业按源编号查找目标后，实际花费、效果与读档一致', t => {
  if (needsTree(t)) return;
  const order = ['scion','warrior','ranger','witch','duelist','templar','shadow'];
  for (const [classId, start] of Object.entries(CLASS_START_NODES)) {
    const s = createGame(classId, 29);
    assert.equal(tree.nodes[byId.get(start).pobId].classStartIndex, order.indexOf(classId));
    assert.deepEqual(s.allocated, [start]);
    s.level = 100;
    const [match] = rankedTalentSearch('#23407', s.allocated);
    assert.ok(perform(s, 'allocate-path', {nodeId:match.id}).ok, classId);
    assert.equal(s.allocated.length - 1, match.cost);
    const restored = deserializeGame(serializeGame(s));
    assert.deepEqual(restored.allocated, s.allocated);
    assert.equal(getStats(restored).perfectAgony, 1);
  }
});

test('35737、31137 与 47471 导入为可叠加的随机三色球击杀几率', t => {
  if (needsTree(t)) return;
  const expected = new Map([[35737,.02],[31137,.02],[47471,.08]]);
  for (const [id,chance] of expected) {
    assert.deepEqual(tree.nodes[id].stats, [`${chance * 100}% chance to gain a Power, Frenzy or Endurance Charge on Kill`]);
    assert.deepEqual(byPob.get(id).stats, {randomChargeOnKillChance:chance});
    assert.equal(byPob.get(id).unsupported, undefined);
  }
  assert.equal([...expected.keys()].reduce((total,id)=>total+byPob.get(id).stats.randomChargeOnKillChance,0),.12);
});
