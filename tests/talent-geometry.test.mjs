import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TREE_NODES, TREE_GROUPS, TREE_BOUNDS, CLASS_START_NODES,
  shortestTalentRoute, talentRoad, treeConnected
} from '../src/core/talent-tree.mjs';

const byId = new Map(TREE_NODES.map(node => [node.id, node]));
const groups = new Map(TREE_GROUPS.map(group => [group.id, group]));
const displayFrame = {start:34, keystone:29, notable:20, travel:11, small:8};
const edges = TREE_NODES.flatMap(node => node.connections
  .filter(id => id > node.id).map(id => [node, byId.get(id)]));

test('PoB 主树各组的画布坐标、轨道半径及节点显示框均有效', () => {
  assert.equal(TREE_GROUPS.length, 546); // 3.19
  assert.equal(groups.size, TREE_GROUPS.length);
  assert.equal(TREE_NODES.length, 1748); // 3.19
  assert.equal(byId.size, TREE_NODES.length);
  for (const node of TREE_NODES) {
    const center = groups.get(node.group);
    const distance = Math.hypot(node.x - center.x, node.y - center.y);
    assert.ok(Math.abs(distance - node.orbitRadius) < .002, node.id);
    assert.ok(center.radius >= node.orbitRadius, node.id);
    const frame = displayFrame[node.kind];
    assert.ok(node.x - frame >= TREE_BOUNDS.minX && node.x + frame <= TREE_BOUNDS.maxX, node.id);
    assert.ok(node.y - frame >= TREE_BOUNDS.minY && node.y + frame <= TREE_BOUNDS.maxY, node.id);
  }
  const ordered = TREE_NODES.toSorted((a,b) => a.x - b.x);
  const margin = 6.8;
  const reach = 2 * Math.max(...Object.values(displayFrame)) + margin;
  for (const [i, a] of ordered.entries()) {
    for (let j = i + 1; j < ordered.length && ordered[j].x - a.x < reach; j++) {
      const b = ordered[j];
      const gap = Math.hypot(a.x - b.x, a.y - b.y) - displayFrame[a.kind] - displayFrame[b.kind];
      assert.ok(gap >= margin, `${a.id} / ${b.id} 间距 ${gap}`);
    }
  }
});

test('同轨连线沿圆心取短弧，反向绘制翻转圆弧方向，其余连线走直线', () => {
  let arcs = 0;
  for (const [a,b] of edges) {
    const d = talentRoad(a,b);
    if (a.group !== b.group || a.orbit !== b.orbit) {
      assert.equal(d, `M${a.x} ${a.y} L${b.x} ${b.y}`);
      continue;
    }
    arcs++;
    const center = groups.get(a.group);
    const angle = node => Math.atan2(node.y - center.y, node.x - center.x);
    const delta = (angle(b) - angle(a) + 2*Math.PI) % (2*Math.PI);
    const arc = `A${a.orbitRadius} ${a.orbitRadius} 0 0`;
    if (Math.abs(delta - Math.PI) < 1e-9) {
      // Diametrically opposite: either semicircle is the short arc, but
      // the reverse road must draw the same semicircle (sweep flips).
      const sweep = Number(d.match(/ 0 0 ([01]) /)[1]);
      assert.equal(talentRoad(b,a), `M${b.x} ${b.y} ${arc} ${1-sweep} ${a.x} ${a.y}`);
      continue;
    }
    const sweep = Number(delta < Math.PI);
    assert.equal(d, `M${a.x} ${a.y} ${arc} ${sweep} ${b.x} ${b.y}`);
    assert.equal(talentRoad(b,a), `M${b.x} ${b.y} ${arc} ${1-sweep} ${a.x} ${a.y}`);
  }
  assert.equal(edges.length, 2045); // 3.19
  assert.equal(arcs, 1202); // 3.19
});

function roadDistance(a, b) {
  const arc = talentRoad(a,b).match(/ A\S+ \S+ 0 0 ([01]) /);
  if (!arc) {
    const dx = b.x - a.x, dy = b.y - a.y;
    return node => {
      const projection = ((node.x - a.x)*dx + (node.y - a.y)*dy) / (dx*dx + dy*dy);
      const t = Math.max(0, Math.min(1, projection));
      return Math.hypot(node.x - a.x - t*dx, node.y - a.y - t*dy);
    };
  }
  const center = groups.get(a.group);
  const angle = node => Math.atan2(node.y - center.y, node.x - center.x);
  const start = angle(a), direction = arc[1] === '1' ? 1 : -1;
  const turn = node => (direction * (angle(node) - start) + 2*Math.PI) % (2*Math.PI);
  const arcLength = turn(b);
  return node => {
    if (turn(node) <= arcLength) {
      return Math.abs(Math.hypot(node.x - center.x, node.y - center.y) - a.orbitRadius);
    }
    return Math.min(Math.hypot(node.x - a.x, node.y - a.y), Math.hypot(node.x - b.x, node.y - b.y));
  };
}

test('圆弧和直线均与无关节点的显示框保持间距', () => {
  for (const [a, b] of edges) {
    const distance = roadDistance(a, b);
    for (const node of TREE_NODES) {
      if (node === a || node === b) continue;
      const gap = distance(node) - displayFrame[node.kind];
      if (gap < 4) assert.fail(`${a.id} → ${b.id} 与 ${node.id} 间距 ${gap}`);
    }
  }
});

test('七个职业均可抵达全盘，最远节点和本区珠宝孔可按最短路线分配', () => {
  assert.equal(Object.keys(CLASS_START_NODES).length, 7);
  for (const [branch, start] of Object.entries(CLASS_START_NODES)) {
    const costs = new Map([[start, 0]]);
    for (const [id, cost] of costs) {
      for (const next of byId.get(id).connections) {
        if (!costs.has(next)) costs.set(next, cost + 1);
      }
    }
    assert.equal(costs.size, TREE_NODES.length, branch);
    const anchor = `${branch}-1-5`;
    assert.ok(byId.get(anchor).isJewelSocket);
    assert.equal(costs.get(anchor), branch === 'scion' ? 4 : 8);
    const farthest = [...costs.keys()].at(-1);
    for (const target of [anchor, farthest]) {
      const path = shortestTalentRoute([start], branch, target);
      assert.equal(path.length, costs.get(target));
      assert.ok(path.length <= 99);
      assert.equal(path.at(-1), target);
      assert.ok(treeConnected([start, ...path], branch));
    }
  }
});
