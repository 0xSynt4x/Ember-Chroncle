// 限定范围词条（用户定版 2026-12-28）：咒术/诅咒光环/战吼/捷/烙印
// 附着（含召回与未附着爬升）/图腾放置/近战溅射范围与近战打击范围
// 共 13 个通道，与普通范围同口径折入 areaOfEffectPct（怪群倍率权重
// .5、封顶 2.5），仅对应技能类型使用时生效。固定打击范围 +1 折
// +10% 范围等效。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, perform}
  from '../src/core/engine.mjs';
import {packMultiplier} from '../src/core/loot-tuning.mjs';
import {passiveLineEffect} from '../src/game/passive-line-effects.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {SOCKETS, clusterNodeList} from '../src/game/jewels.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

function state(skillId = 'cleave', weaponType = 'axe') {
  const s = createGame('witch', 8841);
  s.level = 100;
  equipGemAttributes(s);
  s.equipment.weapon = generateItem(s, 1, 'normal', 'weapon', weaponType);
  s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(
    Array(6).fill('白'), [[0, 1, 2, 3, 4, 5]]);
  s.place = (index, id) => {
    const instance = createGemInstance(s, id, {level: 20});
    const result = perform(s, 'gem-socket', {slot: 'body', index, id: instance.id});
    assert.ok(result.ok, result.message);
  };
  s.place(0, skillId);
  return s;
}
const allocate = (s, ...pobIds) => {
  s.allocated = [...s.allocated, ...pobIds.map(id => 'pob-' + id)];
};
function withNotables(names, skillId = 'fireball', weaponType = 'wand') {
  const s = state(skillId, weaponType);
  const socket = SOCKETS.find(x => x.region === 'witch' && x.acceptsClusterJewel);
  assert.ok(perform(s, 'allocate-path', {nodeId: socket.nodeId}).ok);
  const jewel = {id: 'mega', kind: 'cluster', size: 'medium', nodes: 4,
    sockets: 0, enchant: 'nothingness', level: 80, rarity: 'unique',
    unique: 'megalomaniac', name: 'Megalomaniac',
    affixes: names.map(name => ({id: `notable:${name}`, side: 'prefixes', values: []}))};
  s.jewelBag = [jewel];
  assert.ok(perform(s, 'jewel', {branch: socket.branch, id: 'mega'}).ok);
  const nodes = clusterNodeList(jewel);
  const order = [nodes[0].index];
  for (let i = 0; i < order.length; i++)
    for (const link of nodes.find(n => n.index === order[i]).links)
      if (!order.includes(link)) order.push(link);
  for (const index of order)
    assert.ok(perform(s, 'cluster', {branch: socket.branch, index}).ok);
  return s;
}

test('标注文案去掉未拍板/暂无实际效果，数值通道不变', () => {
  const lines = [
    '10% increased Area of Effect of Hex Skills',
    '10% increased Brand Attachment range',
    'Herald Skills have 10% increased Area of Effect',
    'Warcry Skills have 10% increased Area of Effect',
    '+1 to Melee Strike Range',
    '+1 to Melee Strike Range with Swords',
    '+2 to Melee Strike Range while Holding a Shield',
    '+4 to Melee Strike Range while at least 5 Enemies are Nearby',
    '15% increased Melee Splash Area of Effect',
    '10% increased Area of Effect of Curse Aura Skills',
    'Brand Recall grants 20% increased Brand Attachment range to recalled Brands',
    'Unattached Brands gain 20% increased Brand Attachment Range per second, up to 100%',
    '25% increased Totem Placement range',
  ];
  for (const line of lines) {
    const effect = passiveLineEffect(line);
    assert.ok(effect?.stats, line);
    assert.doesNotMatch(effect.text, /未拍板|暂无实际效果/, line);
  }
});

test('近战打击范围与溅射范围：近战主技能折入，非近战不折', () => {
  const s = state('cleave');
  allocate(s, 18009, 25175); // +1 打击范围，溅射范围 +15%
  const stats = getStats(s);
  near(stats.scopedAreaPct, .1 + .15);
  near(stats.areaOfEffectPct, stats.scopedAreaPct);
  // 同口径进怪群倍率：1 + .25*.5
  near(packMultiplier(stats, {}), 1.125);
  const ranged = state('fireball', 'wand');
  allocate(ranged, 18009, 25175);
  near(getStats(ranged).scopedAreaPct, 0);
});

test('持剑/持盾/附近 5 敌的打击范围各自带条件', () => {
  const axe = state('cleave', 'axe');
  allocate(axe, 9262); // 持剑 +1
  near(getStats(axe).scopedAreaPct, 0);
  const sword = state('cleave', 'sword');
  allocate(sword, 9262);
  near(getStats(sword).scopedAreaPct, .1);

  const shield = withNotables(['Strike Leader'], 'cleave', 'axe'); // 持盾 +2
  near(getStats(shield).scopedAreaPct, 0);
  shield.equipment.offhand = generateItem(shield, 1, 'normal', 'offhand');
  near(getStats(shield).scopedAreaPct, .2);

  const nearby = state('cleave');
  allocate(nearby, 19730); // 附近至少 5 敌 +4
  near(getStats(nearby).scopedAreaPct, 0);
  nearby.enemy = {hp: 100, maxHp: 100, pack: {alive: 6, size: 6},
    packSize: 6, ailments: [], startedAt: 0};
  near(getStats(nearby).scopedAreaPct, .4);
  nearby.enemy.pack.alive = 4;
  near(getStats(nearby).scopedAreaPct, 0);
});

test('战吼/咒术/捷范围：对应技能使用时才折入', () => {
  const warcry = state('cleave');
  allocate(warcry, 64181); // 战吼范围 +20%
  near(getStats(warcry).scopedAreaPct, 0);
  warcry.place(1, 'pob-rallying-cry');
  near(getStats(warcry).scopedAreaPct, .2);

  const hex = state('fireball', 'wand');
  allocate(hex, 39986); // Hex Master 咒术范围 +50%
  near(getStats(hex).scopedAreaPct, 0);
  hex.place(1, 'pob-flammability');
  near(getStats(hex).scopedAreaPct, .5);

  const herald = state('fireball', 'wand');
  allocate(herald, 38246); // Presage 捷范围 +25%
  near(getStats(herald).scopedAreaPct, 0);
  herald.place(1, 'pob-herald-of-ash');
  near(getStats(herald).scopedAreaPct, .25);
});

test('诅咒光环范围：亵渎连接时才折入', () => {
  const s = withNotables(['Forbidden Words']); // 诅咒光环范围 +25%
  near(getStats(s).scopedAreaPct, 0);
  s.place(1, 'pob-flammability');
  near(getStats(s).scopedAreaPct, 0);
  s.place(2, 'pob-support-blasphemy');
  near(getStats(s).scopedAreaPct, .25);
});

test('烙印附着/召回/未附着爬升：烙印使用时折入，爬升封顶', () => {
  const main = state('pob-armageddon-brand', 'wand');
  allocate(main, 29861); // 附着范围 +30%
  near(getStats(main).scopedAreaPct, .3);

  const s = withNotables(['Chip Away', 'Seeker Runes']);
  near(getStats(s).scopedAreaPct, 0);
  const detached = {kind: 'brand', status: 'active', count: 1,
    attached: false, detachedElapsed: 0, startedAt: s.elapsed, duration: 30};
  s.deployments.instances.push(detached);
  near(getStats(s).scopedAreaPct, .2); // 召回 +20%，爬升 0 秒
  detached.detachedElapsed = 3;
  near(getStats(s).scopedAreaPct, .2 + .6); // 未附着每秒 +20% × 3
  detached.detachedElapsed = 13;
  near(getStats(s).scopedAreaPct, .2 + 1); // 上限 +100%
  detached.attached = true;
  near(getStats(s).scopedAreaPct, .2); // 附着后不再爬升
});

test('图腾放置范围：图腾技能使用时折入', () => {
  const plain = withNotables(['Ancestral Reach']); // 放置范围 +25%
  near(getStats(plain).scopedAreaPct, 0);
  const totem = withNotables(['Ancestral Reach'], 'pob-holy-flame-totem');
  near(getStats(totem).scopedAreaPct, .25);
});

test('限定范围与普通范围叠加后怪群倍率封顶 2.5', () => {
  const s = state('cleave');
  allocate(s, 34009, 64077, 19730); // 打击 +3、+2、附近 +4
  s.enemy = {hp: 100, maxHp: 100, pack: {alive: 8, size: 8},
    packSize: 8, ailments: [], startedAt: 0};
  const stats = getStats(s);
  near(stats.scopedAreaPct, .9);
  near(packMultiplier({...stats, areaOfEffectPct: stats.areaOfEffectPct + 10}, {}), 2.5);
});
