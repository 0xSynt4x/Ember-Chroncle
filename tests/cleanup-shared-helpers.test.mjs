// Regression coverage for the shared-helper cleanup (task B): flask
// and tincture magic-item machinery, socket layout helpers, grid
// capacity constants now each have
// one source. These tests pin the pre-cleanup behaviour.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pickWeighted, MAGIC_CRAFT_CURRENCIES} from '../src/items/item-common.mjs';
import {generateFlask, craftFlask, flaskDuration, flaskRecovery,
  FLASK_CRAFT_CURRENCIES} from '../src/items/flasks.mjs';
import {generateTincture, craftTincture} from '../src/items/tinctures.mjs';
import {SOCKET_MIN_ITEM_LEVELS, RGB_SOCKET_COLORS, naturalSocketLimit,
  hasExactSocketLayoutFields, fullLinkGroups, socketCount}
  from '../src/items/socket-layout.mjs';
import {STASH_ITEM_LIMIT, isStashFull, DEFAULT_BAG_ITEM_LIMIT, itemSize}
  from '../src/items/grid-layout.mjs';

const seeded = seed => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

test('pickWeighted consumes one roll and respects entry weights', () => {
  assert.equal(pickWeighted(() => 0, [['a', 1], ['b', 3]]), 'a');
  assert.equal(pickWeighted(() => .24, [['a', 1], ['b', 3]]), 'a');
  assert.equal(pickWeighted(() => .26, [['a', 1], ['b', 3]]), 'b');
  assert.equal(pickWeighted(() => .999, [['a', 1], ['b', 3]]), 'b');
});

test('flask and tincture crafting share rules, labels differ', () => {
  assert.deepEqual(FLASK_CRAFT_CURRENCIES, MAGIC_CRAFT_CURRENCIES);
  const cases = [
    [{baseId: 'life-small', rarity: 'normal', affixes: [], quality: 0, name: ''},
      craftFlask, '药剂'],
    [{baseId: 'prismatic', kind: 'tincture', rarity: 'normal', affixes: [],
      quality: 0, name: ''}, craftTincture, '酊剂'],
  ];
  for (const [item, craft, label] of cases) {
    const random = seeded(7);
    assert.equal(craft(item, 'alteration', random), `改造石只能用于魔法${label}。`);
    assert.equal(craft(item, 'transmute', random), null);
    assert.equal(item.rarity, 'magic');
    assert.ok(item.affixes.length >= 1 && item.affixes.length <= 2);
    assert.ok(item.name.length > 0);
    assert.equal(craft(item, 'transmute', random), `蜕变石只能用于普通${label}。`);
    assert.equal(craft(item, 'chaos', random), `这种通货不能用于${label}。`);
    assert.equal(craft(item, 'scour', random), null);
    assert.equal(item.rarity, 'normal');
    assert.deepEqual(item.affixes, []);
    assert.equal(craft(item, 'scour', random), `这瓶${label}已经是普通的了。`);
    item.quality = 20;
    assert.equal(craft(item, 'bauble', random), `${label}品质已满。`);
    item.rarity = 'unique';
    assert.equal(craft(item, 'scour', random),
      `传奇${label}只能用玻璃弹珠提高品质。`);
  }
});

test('flask/tincture generation is deterministic per seed', () => {
  assert.deepEqual(generateFlask(seeded(42), 30, 'f1'),
    generateFlask(seeded(42), 30, 'f1'));
  assert.deepEqual(generateTincture(seeded(42), 30, 't1'),
    generateTincture(seeded(42), 30, 't1'));
});

test('flask duration and recovery window scale identically', () => {
  const flask = generateFlask(seeded(3), 30, 'f2');
  const stats = {flaskDurationPct: .25};
  assert.equal(flaskDuration(flask, stats), flaskRecovery(flask, stats).duration);
});

test('naturalSocketLimit follows the shared minimum-level table', () => {
  assert.deepEqual(SOCKET_MIN_ITEM_LEVELS, [1, 1, 2, 25, 35, 50]);
  assert.deepEqual(RGB_SOCKET_COLORS, ['红', '绿', '蓝']);
  const expected = [[0, 0], [1, 2], [2, 3], [24, 3], [25, 4], [34, 4],
    [35, 5], [49, 5], [50, 6], [100, 6]];
  for (const [level, limit] of expected)
    assert.equal(naturalSocketLimit(level), limit, `level ${level}`);
});

test('socket layout field contract and helpers', () => {
  assert.equal(hasExactSocketLayoutFields(
    {colors: [], gemIds: [], linkGroups: []}), true);
  assert.equal(hasExactSocketLayoutFields(
    {colors: [], gemIds: [], linkGroups: [], extra: 1}), false);
  assert.equal(hasExactSocketLayoutFields({colors: [], gemIds: []}), false);
  assert.equal(hasExactSocketLayoutFields(null), false);
  assert.equal(hasExactSocketLayoutFields([]), false);
  assert.deepEqual(fullLinkGroups(3), [[0, 1, 2]]);
  assert.deepEqual(fullLinkGroups(0), [[]]);
  assert.equal(socketCount({sockets: {colors: ['红', '蓝']}}), 2);
  assert.equal(socketCount({}), 0);
  assert.equal(socketCount(null), 0);
});

test('grid capacity constants keep their legacy values', () => {
  assert.equal(STASH_ITEM_LIMIT, 1152);
  assert.equal(isStashFull({stash: Array(1151)}), false);
  assert.equal(isStashFull({stash: Array(1152)}), true);
  assert.equal(DEFAULT_BAG_ITEM_LIMIT, 192);
});

test('itemSize fallbacks derive from the type table', () => {
  assert.deepEqual(itemSize({slot: 'ring1'}), {w: 1, h: 1});
  assert.deepEqual(itemSize({slot: 'ring2'}), {w: 1, h: 1});
  assert.deepEqual(itemSize({slot: 'belt'}), {w: 2, h: 1});
  assert.deepEqual(itemSize({slot: 'body'}), {w: 2, h: 3});
  assert.deepEqual(itemSize({slot: 'weapon', weaponType: 'claw'}), {w: 2, h: 2});
  assert.deepEqual(itemSize({slot: 'weapon', weaponType: 'dagger'}), {w: 1, h: 3});
  assert.deepEqual(itemSize({slot: 'weapon', weaponType: 'bow'}), {w: 2, h: 4});
  assert.deepEqual(itemSize({slot: 'offhand'}), {w: 2, h: 2});
});
