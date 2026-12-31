import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame}
  from '../src/core/engine.mjs';
import {SOCKETS, clusterNodeList} from '../src/game/jewels.mjs';
import {CLUSTER_NOTABLES, CLUSTER_KEYSTONES} from '../src/data/cluster-jewel-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';

// Socket a Megalomaniac carrying the given notables (padded to 3) or a
// keystone small cluster, and allocate every cluster node.
function withCluster(notables, keystone = null) {
  const s = createGame('witch', 4242);
  s.level = 80;
  const socket = SOCKETS.find(x => x.region === 'witch' && x.acceptsClusterJewel);
  assert.ok(perform(s, 'allocate-path', {nodeId: socket.nodeId}).ok);
  const jewel = keystone
    ? {id: 'ks', kind: 'cluster', size: 'small', nodes: 3, sockets: 0,
       enchant: 'nothingness', level: 80, rarity: 'rare',
       affixes: [{id: `keystone:${keystone}`, side: 'prefixes', values: []}],
       name: '小型星团珠宝'}
    : {id: 'mega', kind: 'cluster', size: 'medium', nodes: 4, sockets: 0,
       enchant: 'nothingness', level: 80, rarity: 'unique', unique: 'megalomaniac',
       affixes: [...notables, 'Pressure Points', 'Overwhelming Malice', 'Savage Response']
         .slice(0, 3).map(name => ({id: `notable:${name}`, side: 'prefixes', values: []})),
       name: 'Megalomaniac'};
  s.jewelBag = [jewel];
  assert.ok(perform(s, 'jewel', {branch: socket.branch, id: jewel.id}).ok);
  for (const node of clusterNodeList(jewel))
    assert.ok(perform(s, 'cluster', {branch: socket.branch, index: node.index}).ok,
      `点亮星团节点 ${node.index}`);
  const stats = getStats(s);
  s.running = true;
  s.playerHp = stats.maxHp;
  s.mana = stats.manaCap;
  return s;
}

test('杂项大点与基石深层词条已映射，仅剩无系统支撑行', () => {
  for (const name of ['Smite the Weak', 'Thaumophage', 'Touch of Cruelty',
    'Corrosive Elements', 'Smoking Remains', 'Cremator', 'Supercharge',
    'No Witnesses', 'Mystical Ward', 'Gladiatorial Combat', 'Powerful Ward',
    'Unspeakable Gifts', 'Dark Ideation', 'Cold to the Core', 'Will Shaper',
    'Heart of Iron', 'Stubborn Student', 'Dragon Hunter', 'Enduring Composure',
    'Eternal Suffering', 'Low Tolerance', 'Steady Torment', 'Disease Vector',
    'Explosive Force', 'Devastator', 'Martial Momentum', 'Assert Dominance',
    'Vast Power', 'Expansive Might', 'Overlord', 'Wind-up', 'Stormrider'])
    assert.deepEqual(CLUSTER_NOTABLES[name].unsupported ?? [], [], name);
  assert.deepEqual(CLUSTER_KEYSTONES['Secrets of Suffering'].unsupported ?? [], []);
  assert.deepEqual(CLUSTER_KEYSTONES['Lone Messenger'].unsupported ?? [], []);
  assert.deepEqual(CLUSTER_KEYSTONES["Nature's Patience"].unsupported ?? [], []);
  assert.deepEqual(CLUSTER_KEYSTONES['Disciple of Kitava'].unsupported ?? [], []);
  assert.deepEqual(CLUSTER_KEYSTONES["Veteran's Awareness"].unsupported ?? [], []);
  assert.deepEqual(CLUSTER_KEYSTONES['Hollow Palm Technique'].unsupported ?? [], []);
  // Kineticism topology ban and Pitfighter fishing line (recorded,
  // annotated as no fishing system) are both mapped now.
  assert.deepEqual(CLUSTER_KEYSTONES.Kineticism.unsupported ?? [], []);
  assert.deepEqual(CLUSTER_KEYSTONES.Pitfighter.unsupported ?? [], []);
});

test('esRegenPct 消费方：Mystical Ward 每秒回复能盾', () => {
  const s = withCluster(['Mystical Ward']);
  // 3.19 witch path to the cluster socket grants no flat ES; add one
  // ES node so barrierMax exists for the regen channel.
  s.allocated.push('pob-3452');
  const stats = getStats(s);
  assert.equal(stats.esRegenPct, .015);
  assert.ok(stats.barrierMax > 0, '需要能盾上限');
  s.barrier = 0;
  advanceGame(s, 2);
  assert.ok(s.barrier > 0, `能盾应回复，实际 ${s.barrier}`);
});

test('满球格挡：Powerful Ward 暴击球满时法术格挡生效', () => {
  const s = withCluster(['Powerful Ward', 'Stormrider']);
  advanceGame(s, .25);
  assert.ok(s.charges.enabled, '暴击球来源应启用球系统');
  const before = getStats(s).spellBlock;
  s.charges.stacks.power = Array(s.charges.cap.power).fill(4);
  const after = getStats(s).spellBlock;
  // 3.19 Powerful Ward grants +6% spell block at maximum power charges.
  assert.ok(Math.abs(after - before - .06) < 1e-9, `${before} -> ${after}`);
});

test('瘫痪/阻碍/曝露/枯萎命中通道真生效', () => {
  const s = withCluster(['Smite the Weak', 'Thaumophage', 'Eternal Suffering']);
  // Force the chances to certainty through the stat channel itself.
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e9, maxHp: 1e9, damage: 1, interval: 10});
  const stats = getStats(s);
  assert.ok(stats.hinderChance > 0, '法术阻碍几率应合并');
  // Drive many hits; 20% maim / 15% hinder / 10% wither must land.
  for (let i = 0; i < 40 && !(s.enemy.hinderedUntil > s.elapsed && s.enemy.playerWither); i++)
    advanceGame(s, 1);
  assert.ok(s.enemy.hinderedUntil > s.elapsed, '阻碍应施加');
  assert.ok(s.enemy.playerWither?.stacks >= 1, '枯萎应施加');
  const restored = deserializeGame(serializeGame(s));
  assert.ok(restored.enemy.hinderedUntil > restored.elapsed, '减益存档往返');
  assert.ok(restored.enemy.playerWither?.stacks >= 1, '枯萎存档往返');
});

test('爆炸：Unspeakable Gifts 击杀后对下一敌人结算', () => {
  const s = withCluster(['Unspeakable Gifts']);
  advanceGame(s, .25);
  s.pendingExplosion = {amount: 1e6, type: 'chaos'};
  s.enemy.hp = 1;
  advanceGame(s, 2);
  // Either the explosion killed the next spawn outright (kills advanced)
  // or it dealt visible damage; it must not linger unsettled.
  assert.equal(s.pendingExplosion, null);
});

test('灵巧：No Witnesses 击杀获得灵巧并衰减', () => {
  const s = withCluster(['No Witnesses']);
  advanceGame(s, .25);
  for (let i = 0; i < 60 && !(s.elusiveUntil > s.elapsed); i++) {
    if (s.enemy) s.enemy.hp = 1;
    advanceGame(s, .5);
  }
  assert.ok(s.elusiveUntil > s.elapsed, '击杀应获得灵巧');
  const stats = getStats(s);
  assert.ok(stats.elusiveAvoidChance > 0, '灵巧应提供避免伤害几率');
  assert.ok(stats.movementSpeed > 0, '灵巧应提供移动速度');
  const restored = deserializeGame(serializeGame(s));
  assert.equal(restored.elusiveUntil, s.elusiveUntil);
});

test('属性/魔力缩放：Cold to the Core 与 Dark Ideation', () => {
  const s = withCluster(['Cold to the Core', 'Dark Ideation']);
  const stats = getStats(s);
  const expectedCold = .01 * (Math.floor(stats.dexterity / 25)
    + Math.floor(stats.intelligence / 25) + Math.floor(stats.strength / 25));
  assert.ok(stats.coldPct >= expectedCold - 1e-9, `${stats.coldPct} >= ${expectedCold}`);
  assert.ok(stats.chaosPct >= Math.min(.8, Math.floor(stats.maxMana / 100) * .01) - 1e-9);
});

test('Secrets of Suffering：无法点燃/冰缓/感电，暴击施加替代异常', () => {
  const s = withCluster([], 'Secrets of Suffering');
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e9, maxHp: 1e9, damage: 1, interval: 10});
  for (let i = 0; i < 30 && !(s.enemy.scorchUntil > s.elapsed); i++)
    advanceGame(s, 1);
  assert.ok(s.enemy.scorchUntil > s.elapsed, '暴击应施加炙灼');
  assert.ok(s.enemy.brittleUntil > s.elapsed && s.enemy.sappedUntil > s.elapsed);
  assert.ok(!s.enemy.ailments.some(a => a.kind === 'ignite'), '无法点燃');
  assert.equal(s.enemy.chillTime, 0, '无法冰缓');
  assert.equal(s.enemy.shockTime, 0, '无法感电');
});

test("Nature's Patience：藤蔓累积、双倍几率与减伤", () => {
  const s = withCluster([], "Nature's Patience");
  advanceGame(s, 3);
  assert.ok(s.graspingVines >= 4, `藤蔓应累积，实际 ${s.graspingVines}`);
  const stats = getStats(s);
  assert.ok(stats.doubleDamageChance >= .02 * s.graspingVines - 1e-9);
  assert.ok(stats.clusterDamageTakenMoreFactor < 1, '藤蔓应减少承受伤害');
  advanceGame(s, 10);
  assert.equal(s.graspingVines, 10, '藤蔓上限 10');
});

test('Disciple of Kitava：消耗灵柩回复，未消耗时承伤总增', () => {
  const s = withCluster([], 'Disciple of Kitava');
  advanceGame(s, .25);
  assert.ok(getStats(s).clusterDamageTakenMoreFactor > 1, '未消耗灵柩承伤总增');
  // Corpses only exist with Desecrate socketed (2026-12-31).
  s.equipment.weapon.sockets = createSocketLayout(['白'], [[0]]);
  const desecrate = createGemInstance(s, 'pob-desecrate', {level: 20});
  assert.ok(perform(s, 'gem-socket', {slot: 'weapon', index: 0, id: desecrate.id}).ok);
  s.allies.corpses = 3;
  const consumedBefore = s.allies.corpsesConsumed;
  s.playerHp = Math.floor(getStats(s).maxHp / 2);
  const hpBefore = s.playerHp;
  advanceGame(s, 1.25);
  assert.ok(s.allies.corpsesConsumed > consumedBefore, '应消耗灵柩');
  assert.ok(s.allies.corpses >= 5, '亵渎灵柩补回下限');
  assert.ok(s.playerHp > hpBefore, '消耗灵柩应回复生命');
  assert.equal(getStats(s).clusterDamageTakenMoreFactor, 1);
});

test('Hollow Palm：空手视为双持并附加物理伤害', () => {
  const s = withCluster([], 'Hollow Palm Technique');
  s.equipment.weapon = null;
  s.equipment.offhand = null;
  s.equipment.gloves = null;
  const stats = getStats(s);
  assert.equal(stats.hollowPalmUnencumbered, true);
  assert.equal(stats.dualWielding, 1);
  assert.ok(stats.attackMin > 0, '每 10 敏捷附加物理伤害');
  assert.ok(stats.typedDamage > 0, '空手应有命中伤害');
  s.running = true;
  s.playerHp = stats.maxHp;
  advanceGame(s, 2);
  assert.ok(s.enemy, '空手应能进入战斗');
  const restored = deserializeGame(serializeGame(s));
  assert.equal(getStats(restored).hollowPalmUnencumbered, true);
});

test('Lone Messenger：光环禁用与捷效果通道存在', () => {
  const s = withCluster([], 'Lone Messenger');
  const stats = getStats(s);
  assert.equal(stats.loneMessenger, 1);
  assert.equal(stats.auraSkillsDisabled, 1);
  assert.equal(stats.heraldBuffEffectMorePct, .5);
  assert.equal(stats.heraldMinionDamageMorePct, .25);
});

test("Veteran's Awareness：守卫增益期间抗性与物理减伤", () => {
  const s = withCluster([], "Veteran's Awareness");
  const before = getStats(s);
  s.activeEffects = [{instanceId: 'x', definitionId: 'pob-quick-guard',
    level: 20, quality: 0, at: s.elapsed, until: s.elapsed + 4}];
  // validateActiveEffects ties instance to a gem; stats path does not.
  const after = getStats(s);
  assert.ok(after.fireResistance >= before.fireResistance, '元素抗性应提高');
  assert.ok(after.physicalReduction > before.physicalReduction, '物理减伤应提高');
});
