import test from 'node:test';
import assert from 'node:assert/strict';
import {TREE_NODES, TREE_GROUPS} from '../src/core/talent-tree.mjs';
import {MASTERY_TYPES, MASTERY_CLUSTERS} from '../src/data/pob-mastery-data.mjs';
import {masteryClusters, clusterForGroup} from '../src/core/mastery.mjs';
import {CLUSTER_SIZES, CLUSTER_NOTABLES, CLUSTER_KEYSTONES, CLUSTER_MODS}
  from '../src/data/cluster-jewel-data.mjs';

// 天赋回退 3.19 专项：主树/基石/专精/星团数据口径（2026-12-28 定版）。
test('3.19 主树节点数与构成', () => {
  assert.equal(TREE_NODES.length, 1748);
  assert.equal(TREE_GROUPS.length, 546);
  const kinds = {};
  for (const node of TREE_NODES) kinds[node.kind] = (kinds[node.kind] || 0) + 1;
  assert.deepEqual(kinds, {start:7, small:1083, notable:413, travel:202, keystone:43});
  assert.equal(TREE_NODES.filter(node => node.isJewelSocket).length, 21);
  assert.equal(TREE_NODES.filter(node => node.pobName === 'Large Jewel Socket').length, 6);
  const edges = TREE_NODES.reduce((sum, node) => sum + node.connections.length, 0) / 2;
  assert.equal(edges, 2045);
});

test('3.19 基石清单：43 个，3.20+ 新基石不在树上', () => {
  const keystones = TREE_NODES.filter(node => node.kind === 'keystone');
  assert.equal(keystones.length, 43);
  const names = new Set(keystones.map(node => node.pobName));
  for (const post319 of ['Arsenal of Vengeance', 'Bitter Frost', 'Bloodsoaked Blade',
    'Roiling Tempest', 'Voracious Flame', 'Hex Master'])
    assert.ok(!names.has(post319), post319);
  assert.ok(!TREE_NODES.some(node => node.pobName === 'Glacial Cage'));
  // Doomsday 是 3.19 的 43988，无引擎结算通道，如实标注未结算。
  const doomsday = keystones.find(node => node.pobId === 43988);
  assert.equal(doomsday.pobName, 'Doomsday');
  assert.equal(doomsday.effect, undefined);
  assert.ok(doomsday.unsupported?.length);
  assert.match(doomsday.description, /未结算/);
  // 其余基石全部有引擎 effect 接线。
  for (const node of keystones)
    if (node.pobId !== 43988) assert.ok(node.effect, node.pobName);
  // 3.19 文案口径（与 3.29 不同处）。
  const byPob = new Map(keystones.map(node => [node.pobId, node]));
  assert.match(byPob.get(10808).description, /偷取每秒生命回复上限翻倍/); // Vaal Pact
  assert.match(byPob.get(23407).description, /50% 的数值/); // Perfect Agony
  assert.match(byPob.get(50679).description, /-25%/); // Versatile Combatant
  assert.match(byPob.get(23090).description, /瞬发/); // Call to Arms
});

test('3.19 专精：55 类 302 效果 257 簇，簇→类型为原版映射', () => {
  assert.equal(Object.keys(MASTERY_TYPES).length, 55);
  const effects = Object.values(MASTERY_TYPES).flatMap(type => type.effects);
  assert.equal(effects.length, 302);
  assert.equal(new Set(effects.map(effect => effect.effect)).size, 302);
  const selectable = effects.filter(effect => effect.stats);
  // 86 selectable: 3.19 wording rules additionally settle axe rage,
  // claw life/mana on hit, reduced mana cost and totem action-speed floor;
  // scoped-range lines (brand attachment, melee strike range, sword
  // strike range, totem placement range) settled 2026-12-28; overwhelm,
  // impale overwhelm and bow far-crit channels are consumed by the engine,
  // so their stale no-effect annotations dropped on regeneration.
  assert.equal(selectable.length, 86);
  // 可选效果必须全行结算：无 unsupported、无 conditions、文案不带未结算。
  for (const effect of selectable) {
    assert.ok(!effect.unsupported?.length, String(effect.effect));
    assert.ok(!effect.conditions?.length, String(effect.effect));
    assert.ok(!effect.text.includes('未结算'), effect.text);
  }
  for (const effect of effects.filter(e => !e.stats))
    assert.match(effect.text, /未结算/, String(effect.effect));
  // 限定范围已定版：烙印附着范围专精可选且带 stats。
  const brandRange = effects.find(effect => effect.effect === 46672);
  assert.deepEqual(brandRange.stats, {brandAttachmentRangePct:.4});
  assert.doesNotMatch(brandRange.text, /未拍板|未结算/);
  // 257 个专精簇，每簇类型与原版专精节点一致且簇内有大天赋。
  assert.equal(MASTERY_CLUSTERS.length, 257);
  assert.equal(masteryClusters().length, 257);
  for (const cluster of masteryClusters()) {
    assert.ok(cluster.mastery, String(cluster.group));
    assert.ok(cluster.notables.length > 0, String(cluster.group));
    assert.equal(clusterForGroup(cluster.group), cluster);
  }
  // 抽查原版映射：生命专精簇的效果含 +50 最大生命（47642）。
  const life = MASTERY_TYPES.life;
  assert.equal(life.pobName, 'Life Mastery');
  assert.deepEqual(life.effects.find(e => e.effect === 47642).stats, {maxHp:50});
  // 3.20+ 才有的专精类型不在 3.19。
  for (const post319 of ['Banner Mastery', 'Retaliation Mastery', 'Tincture Mastery',
    'Recovery Mastery', 'Protection Mastery'])
    assert.ok(!Object.values(MASTERY_TYPES).some(type => type.pobName === post319), post319);
});

test('3.19 星团池：299 大天赋，无 3.20+ 大天赋，附魔为 3.19 值', () => {
  assert.equal(Object.keys(CLUSTER_NOTABLES).length, 299);
  for (const post319 of ['Holy Word', 'Fiery Aegis', 'Unrestrained Focus'])
    assert.ok(!CLUSTER_NOTABLES[post319], post319);
  assert.ok(CLUSTER_NOTABLES['Rapid Infusion']);
  assert.ok(CLUSTER_NOTABLES['Inevitable Doom']);
  assert.equal(Object.keys(CLUSTER_KEYSTONES).length, 8);
  // 每个大天赋都有词缀可滚出，且词缀不授予池外大天赋。
  const granted = new Set();
  for (const mod of CLUSTER_MODS) {
    const name = mod.lines[0]?.match(/^1 Added Passive Skill is (.+)$/)?.[1];
    if (name) granted.add(name);
  }
  assert.deepEqual([...granted].sort(), Object.keys(CLUSTER_NOTABLES).sort());
  assert.equal(CLUSTER_MODS.length, 555);
  // 附魔：中型 21（含非伤害异常、光环、诅咒，均可滚），数值 3.19。
  assert.equal(CLUSTER_SIZES.small.enchants.length, 17);
  assert.equal(CLUSTER_SIZES.medium.enchants.length, 21);
  assert.equal(CLUSTER_SIZES.large.enchants.length, 17);
  const enchant = (size, id) => CLUSTER_SIZES[size].enchants.find(e => e.id === id);
  assert.deepEqual(enchant('medium', 'affliction_aura_effect').stats, {auraEffectPct:.03});
  assert.equal(enchant('medium', 'affliction_aura_effect').tag, 'affliction_aura_effect');
  assert.deepEqual(enchant('medium', 'affliction_curse_effect').stats, {curseEffectPct:.03});
  assert.deepEqual(enchant('small', 'affliction_curse_effect_small').stats, {curseEffectPct:.03});
  assert.deepEqual(enchant('small', 'affliction_chance_to_block_attack_damage').stats, {block:.01});
  assert.deepEqual(enchant('small', 'affliction_chance_to_dodge_attacks').stats, {suppression:.02});
  assert.ok(enchant('medium', 'affliction_effect_of_non-damaging_ailments'));
  for (const size of Object.values(CLUSTER_SIZES))
    for (const e of size.enchants) assert.ok(!e.tag.startsWith('old_do_not_use'), e.id);
});
