import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, advanceGame, getStats, ascTree} from '../src/core/engine.mjs';
import {makeSandbox} from '../src/core/sandbox.mjs';
import {CLASSES, TREE_NODES} from '../src/core/data.mjs';
import {rollJewel, rollClusterJewel, rollUniqueClusterJewel,
  jewelName, jewelLineDetails, clusterNodeList} from '../src/game/jewels.mjs';
import {ASC_NODE_NAMES_ZH, TREE_NODE_NAMES_ZH} from '../src/data/display-names-zh.mjs';
import {ascLineZh} from '../src/data/asc-lines-zh.mjs';
import {formatCompactZh} from '../src/core/util.mjs';

const english = text => /[A-Za-z]{3,}/.test(text || '');
const rngFrom = seed => {
  let value = seed >>> 0;
  return () => ((value = (value * 1664525 + 1013904223) >>> 0) / 4294967296);
};

test('loop4: cached advance matches cache-off same seed', () => {
  for (const classId of ['witch', 'ranger']) {
    const cached = makeSandbox(createGame(classId, 931), true);
    cached.running = true;
    advanceGame(cached, 600);
    const plain = makeSandbox(createGame(classId, 931), true);
    plain.running = true;
    advanceGame(plain, 600, {statsCache: false});
    const strip = s => JSON.stringify({...s, lastSaved: 0});
    assert.equal(strip(cached), strip(plain), `${classId} 缓存/无缓存状态不一致`);
    assert.equal(getStats(cached).dps, getStats(plain).dps);
  }
});

test('loop4: jewel and cluster display text is Chinese', () => {
  const rng = rngFrom(4242);
  for (let i = 0; i < 600; i++) {
    const jewel = i % 3 === 0
      ? rollClusterJewel(rng, {level: 85})
      : rollJewel(rng, {kind: i % 3 === 1 ? 'abyss' : 'normal', level: 85});
    assert.ok(!english(jewelName(jewel)), `珠宝名英文: ${jewelName(jewel)}`);
    for (const line of jewelLineDetails(jewel))
      assert.ok(!english(line.text), `珠宝词条英文: ${line.text}`);
    if (jewel.kind === 'cluster')
      for (const node of clusterNodeList(jewel)) {
        assert.ok(!english(node.displayName), `星团节点名英文: ${node.displayName}`);
        for (const line of node.displayLines)
          assert.ok(!english(line), `星团节点词条英文: ${line}`);
      }
  }
  for (let i = 0; i < 200; i++) {
    const jewel = rollUniqueClusterJewel(rng, {level: 85});
    if (!jewel) continue;
    assert.ok(!english(jewelName(jewel)), `传奇星团名英文: ${jewelName(jewel)}`);
    for (const line of jewelLineDetails(jewel))
      assert.ok(!english(line.text), `传奇星团词条英文: ${line.text}`);
  }
});

test('loop4: talent and ascendancy display text is Chinese', () => {
  for (const node of TREE_NODES) {
    assert.ok(!english(TREE_NODE_NAMES_ZH[node.name] || node.name),
      `天赋名英文: ${node.name}`);
    assert.ok(!english(node.description), `天赋说明英文: ${node.description}`);
    for (const line of node.unsupported || [])
      assert.ok(!english(ascLineZh(line)), `天赋未生效行英文: ${line}`);
  }
  for (const cls of CLASSES)
    for (const asc of cls.ascendancies || [])
      for (const node of ascTree({ascendancy: asc.id})) {
        assert.ok(!english(ASC_NODE_NAMES_ZH[node.name] || node.name),
          `升华名英文: ${node.name}`);
        assert.ok(!english(ascLineZh(node.description || '')),
          `升华说明英文: ${node.description}`);
        for (const line of node.unsupported || [])
          assert.ok(!english(ascLineZh(line)), `升华行英文: ${line}`);
      }
});

test('loop4: compact large numbers use 万/亿', () => {
  assert.equal(formatCompactZh(9999), '9,999');
  assert.equal(formatCompactZh(10000), '1万');
  assert.equal(formatCompactZh(123456), '12.3万');
  assert.equal(formatCompactZh(123456789), '1.2亿');
  assert.equal(formatCompactZh(-25000), '-2.5万');
});
