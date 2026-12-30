// 过滤器下拉与命名保存（2026-12-30）：内置下拉、修改内置弹窗
// 输名另存玩家库、玩家下拉选择、编辑/删除/读档同口径。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, perform, serializeGame, deserializeGame}
  from '../src/core/engine.mjs';
import {lootFilterPreset} from '../src/data/loot-filter-presets.mjs';

const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');

test('界面接线：双下拉、命名保存弹窗、删除确认，无并列预设按钮', () => {
  assert.match(app, /id="loot-filter-preset-select"/);
  assert.match(app, /id="loot-filter-custom-select"/);
  assert.doesNotMatch(app, /data-action="loot-filter-preset"/);
  assert.match(app, /showLootFilterSave/);
  assert.match(app, /id="loot-filter-save-name"/);
  assert.match(app, /data-action="loot-filter-save-cancel"/);
  assert.match(app, /data-action="loot-filter-save-confirm"/);
  assert.match(app, /data-action="loot-filter-delete"/);
  assert.match(app, /action:'select-custom'/);
  assert.match(app, /action:'delete-custom'/);
  // 取消保存带草稿回编辑框，不丢修改
  assert.match(app, /if\(draft\)showLootFilter\(draft\)/);
});

test('修改内置命名保存进玩家库，切换/编辑/读档/删除全通', () => {
  const s = createGame('ranger', 71);
  const preset = lootFilterPreset('very-strict');
  const before = preset.text;
  perform(s, 'lootFilter', {action: 'preset', preset: 'very-strict'});
  const edited = 'Hide\n\tRarity Magic\n' + preset.text;
  const saved = perform(s, 'lootFilter', {action: 'import', text: edited,
    copyOf: 'very-strict', name: '我的很严格'});
  assert.equal(saved.ok, true);
  assert.match(saved.message, /已保存为「我的很严格」/);
  assert.equal(lootFilterPreset('very-strict').text, before, '内置不覆盖');
  assert.equal(s.lootFilterLibrary.length, 1);
  assert.equal(s.lootFilter.name, '我的很严格');
  assert.equal(s.lootFilter.customId, s.lootFilterLibrary[0].id);
  assert.equal(s.lootFilter.copyOf, 'very-strict');
  const id = s.lootFilter.customId;

  // 切内置再从玩家下拉切回
  perform(s, 'lootFilter', {action: 'preset', preset: 'soft'});
  assert.equal(s.lootFilter.customId, null);
  assert.equal(perform(s, 'lootFilter',
    {action: 'select-custom', id}).ok, true);
  assert.equal(s.lootFilter.name, '我的很严格');
  assert.equal(s.lootFilter.text, edited);
  assert.equal(s.lootFilter.enabled, true);

  // 编辑同一条目可改名改文，不新增条目
  const edited2 = edited + '\nShow\n';
  assert.equal(perform(s, 'lootFilter', {action: 'import', text: edited2,
    copyOf: 'very-strict', customId: id, name: '我的很严格二版'}).ok, true);
  assert.equal(s.lootFilterLibrary.length, 1);
  assert.equal(s.lootFilterLibrary[0].name, '我的很严格二版');
  assert.equal(s.lootFilterLibrary[0].text, edited2);

  // 空名/重名拒绝，条目不变
  assert.equal(perform(s, 'lootFilter', {action: 'import',
    text: 'Hide\n', copyOf: null, name: '  '}).ok, false);
  assert.equal(perform(s, 'lootFilter', {action: 'import',
    text: 'Hide\n', copyOf: null, name: '我的很严格二版'}).ok, false);
  assert.equal(s.lootFilterLibrary.length, 1);

  // 读档库与选用保留
  const reopened = deserializeGame(serializeGame(s));
  assert.equal(reopened.lootFilterLibrary.length, 1);
  assert.equal(reopened.lootFilterLibrary[0].name, '我的很严格二版');
  assert.equal(reopened.lootFilter.customId, id);
  assert.equal(reopened.lootFilter.enabled, true);

  // 删当前选用：停用不误卖，库清空
  assert.equal(perform(reopened, 'lootFilter',
    {action: 'delete-custom', id}).ok, true);
  assert.equal(reopened.lootFilterLibrary.length, 0);
  assert.equal(reopened.lootFilter.enabled, false);
  assert.equal(reopened.lootFilter.parsed, null);
  assert.equal(perform(reopened, 'lootFilter',
    {action: 'delete-custom', id}).ok, false);
  assert.equal(perform(reopened, 'lootFilter',
    {action: 'select-custom', id}).ok, false);
});

test('导入未给名自动命名进库；旧存档当前自定义收进库', () => {
  const s = createGame('witch', 72);
  perform(s, 'lootFilter', {action: 'import',
    text: 'Hide\n\tRarity Normal\n', copyOf: null});
  perform(s, 'lootFilter', {action: 'import',
    text: 'Hide\n\tRarity Magic\n', copyOf: null});
  assert.deepEqual(s.lootFilterLibrary.map(e => e.name),
    ['导入过滤器', '导入过滤器 2']);

  const raw = JSON.parse(serializeGame(s));
  delete raw.lootFilterLibrary;
  raw.lootFilter = {enabled: true, text: 'Hide\n\tRarity Rare\n',
    preset: null, copyOf: null};
  const loaded = deserializeGame(JSON.stringify(raw));
  assert.equal(loaded.lootFilterLibrary.length, 1);
  assert.equal(loaded.lootFilter.name, '导入过滤器');
  assert.equal(loaded.lootFilter.customId, loaded.lootFilterLibrary[0].id);
});

test('读档校验：库条目重名/选用指向不存在条目拒绝', () => {
  const s = createGame('duelist', 73);
  perform(s, 'lootFilter', {action: 'import', text: 'Hide\n',
    copyOf: null, name: '甲'});
  const raw = JSON.parse(serializeGame(s));
  raw.lootFilterLibrary.push({...raw.lootFilterLibrary[0],
    id: 'filter-other'});
  assert.throws(() => deserializeGame(JSON.stringify(raw)),
    /玩家过滤器库无效/);
  const raw2 = JSON.parse(serializeGame(s));
  raw2.lootFilter.customId = 'filter-missing';
  assert.throws(() => deserializeGame(JSON.stringify(raw2)),
    /过滤器设置无效/);
});
