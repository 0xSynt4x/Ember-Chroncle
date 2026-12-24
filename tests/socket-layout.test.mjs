import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SOCKET_COLORS,
  createSocketLayout,
  naturalSocketLimit,
  resizeSocketLayout,
  socketColorQuality,
  socketGroupId,
  socketGroups,
  validateSocketLayout,
} from '../src/items/socket-layout.mjs';

test('createSocketLayout creates empty gem refs and singleton groups by default', () => {
  assert.deepEqual(createSocketLayout(['红', '白', '蓝']), {
    colors: ['红', '白', '蓝'],
    gemIds: [null, null, null],
    linkGroups: [[0], [1], [2]],
  });

  assert.deepEqual(createSocketLayout(['红', '白', '蓝'], [[0, 1], [2]]), {
    colors: ['红', '白', '蓝'],
    gemIds: [null, null, null],
    linkGroups: [[0, 1], [2]],
  });
  assert.deepEqual(SOCKET_COLORS, ['白', '红', '绿', '蓝']);
});

test('validateSocketLayout enforces colors, refs, lengths, coverage, order, continuity and limits', () => {
  const layout = createSocketLayout(['红', '绿', '蓝'], [[0, 1], [2]]);
  layout.gemIds[0] = 'gem-a';
  assert.equal(validateSocketLayout(layout, 3), true);

  const invalidLayouts = [
    {...layout, colors: ['金', '绿', '蓝']},
    {...layout, gemIds: ['gem-a', 2, null]},
    {...layout, gemIds: ['gem-a', undefined, null]},
    {...layout, gemIds: ['gem-a', '', null]},
    {...layout, colors: ['红'], gemIds: [null], linkGroups: [[0], [1], [2]]},
    {...layout, linkGroups: [[0], [0, 1], [2]]},
    {...layout, linkGroups: [[1, 0], [2]]},
    {...layout, linkGroups: [[0, 2], [1]]},
    {...layout, linkGroups: [[2], [0, 1]]},
    {...layout, linkGroups: [[0, 1]]},
  ];
  for (const invalid of invalidLayouts) assert.throws(() => validateSocketLayout(invalid, 3), /插槽布局无效/);
  assert.throws(() => validateSocketLayout(layout, 2), /上限/);
  assert.throws(() => validateSocketLayout({...layout, linkGroups: []}, 3), /覆盖|同样数量/);
  assert.throws(() => createSocketLayout(['红'], '0'), /插槽布局无效/);
  assert.throws(() => createSocketLayout(['红'], [[0], null]), /插槽布局无效/);
});

test('socketGroupId and socketGroups expose stable independent group records', () => {
  const item = {
    id: 'item-7',
    sockets: createSocketLayout(['红', '白', '蓝'], [[0, 1], [2]]),
  };
  item.sockets.gemIds[0] = 'gem-a';
  item.sockets.gemIds[2] = 'gem-c';

  assert.equal(socketGroupId('item-7', [0, 1]), 'item-7:0');
  assert.deepEqual(socketGroups(item), [
    {id: 'item-7:0', indexes: [0, 1], start: 0, gemIds: ['gem-a', null]},
    {id: 'item-7:2', indexes: [2], start: 2, gemIds: ['gem-c']},
  ]);
});

test('resizeSocketLayout preserves refs and group links while adding white sockets', () => {
  const item = {id: 'item-8', sockets: createSocketLayout(['红', '绿', '蓝'], [[0, 1], [2]])};
  item.sockets.gemIds = ['gem-a', null, 'gem-c'];

  assert.deepEqual(resizeSocketLayout(item, 5), []);
  assert.deepEqual(item.sockets, {
    colors: ['红', '绿', '蓝', '白', '白'],
    gemIds: ['gem-a', null, 'gem-c', null, null],
    linkGroups: [[0, 1], [2], [3], [4]],
  });

  assert.deepEqual(resizeSocketLayout(item, 2), ['gem-c']);
  assert.deepEqual(item.sockets, {
    colors: ['红', '绿'],
    gemIds: ['gem-a', null],
    linkGroups: [[0, 1]],
  });
});

test('shrinking a linked group keeps the remaining contiguous connection', () => {
  const item = {id: 'item-9', sockets: createSocketLayout(['红', '绿', '蓝', '白'], [[0, 1, 2, 3]])};
  item.sockets.gemIds[3] = 'gem-d';
  assert.deepEqual(resizeSocketLayout(item, 3), ['gem-d']);
  assert.deepEqual(item.sockets.linkGroups, [[0, 1, 2]]);
  assert.equal(validateSocketLayout(item.sockets, 3), true);
});

test('natural socket limits follow the item-level thresholds', () => {
  const cases = [[0, 0], [1, 2], [1.9, 2], [2, 3], [24, 3], [25, 4], [34, 4], [35, 5], [49, 5], [50, 6], [100, 6]];
  for (const [level, expected] of cases) assert.equal(naturalSocketLimit(level), expected, `ilvl ${level}`);
  assert.throws(() => naturalSocketLimit(Number.NaN), /物品等级/);
});

test('matching colored sockets grant ten quality and white sockets grant none', () => {
  const colors = ['红', '绿', '白', '蓝'];
  assert.equal(socketColorQuality(colors, 0, ['红']), 10);
  assert.equal(socketColorQuality(colors, 1, '红'), 0);
  assert.equal(socketColorQuality(colors, 2, ['白']), 0);
  assert.equal(socketColorQuality(colors, 3, ['红', '蓝']), 10);
  assert.equal(socketColorQuality(colors, 8, ['蓝']), 0);
});
