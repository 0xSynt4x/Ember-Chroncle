// 内置过滤器编辑副本：选定填编辑框、改完应用另存副本不覆盖内置、
// 下次打开自动用副本、改回原文恢复内置、文件自定义不冒充副本。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, perform, serializeGame, deserializeGame}
  from '../src/core/engine.mjs';
import {lootFilterPreset} from '../src/data/loot-filter-presets.mjs';

const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');

test('界面接线：编辑框填所选内置规则，应用带草稿来源，文件载入清来源', () => {
  assert.match(app, /editorText=f\.preset\?lootFilterPreset\(f\.preset\)\?\.text/);
  assert.match(app, /\$\{esc\(editorText\)\}<\/textarea>/);
  assert.match(app, /copyOf:lootFilterDraftOrigin/);
  assert.match(app, /lootFilterDraftOrigin=null;\}toast\('已载入文件，点「应用」确认。'\)/);
  assert.match(app, /副本 · 源自/);
  assert.match(app, /data-action="loot-filter-import">应用</);
});

test('改完应用另存副本：内置原文不变，存档重开自动用副本', () => {
  const s = createGame('ranger', 41);
  const preset = lootFilterPreset('very-strict');
  const before = preset.text;
  assert.equal(perform(s, 'lootFilter',
    {action: 'preset', preset: 'very-strict'}).ok, true);
  assert.equal(s.lootFilter.preset, 'very-strict');
  assert.equal(s.lootFilter.text, '', '未改内置只存 id');

  // 编辑框里在最前面加一条 Hide，应用后应成副本。
  const edited = 'Hide\n\tRarity Magic\n' + preset.text;
  const result = perform(s, 'lootFilter',
    {action: 'import', text: edited, copyOf: 'very-strict'});
  assert.equal(result.ok, true);
  assert.match(result.message, /另存为副本/);
  assert.equal(s.lootFilter.preset, null);
  assert.equal(s.lootFilter.copyOf, 'very-strict');
  assert.equal(s.lootFilter.text, edited);
  assert.equal(s.lootFilter.enabled, true);
  assert.equal(lootFilterPreset('very-strict').text, before,
    '内置原文不被覆盖');

  // 下次打开（序列化→读档）：副本自动启用，解析的是副本规则。
  const reopened = deserializeGame(serializeGame(s));
  assert.equal(reopened.lootFilter.enabled, true);
  assert.equal(reopened.lootFilter.copyOf, 'very-strict');
  assert.equal(reopened.lootFilter.text, edited);
  assert.equal(reopened.lootFilter.parsed.blocks[0].action, 'hide');
  assert.equal(reopened.lootFilter.report.blocks,
    s.lootFilter.report.blocks);

  // 副本再编辑仍是同一来源副本。
  const edited2 = edited + '\nShow\n';
  assert.equal(perform(reopened, 'lootFilter',
    {action: 'import', text: edited2}).ok, true);
  assert.equal(reopened.lootFilter.copyOf, 'very-strict');
  assert.equal(reopened.lootFilter.text, edited2);
});

test('未改应用是内置原版；副本改回原文恢复内置只存 id', () => {
  const s = createGame('witch', 42);
  const preset = lootFilterPreset('strict');
  perform(s, 'lootFilter', {action: 'preset', preset: 'strict'});
  const same = perform(s, 'lootFilter',
    {action: 'import', text: preset.text, copyOf: 'strict'});
  assert.equal(same.ok, true);
  assert.match(same.message, /已启用内置过滤器/);
  assert.equal(s.lootFilter.preset, 'strict');
  assert.equal(s.lootFilter.copyOf, null);
  assert.equal(s.lootFilter.text, '');

  perform(s, 'lootFilter',
    {action: 'import', text: preset.text + '\nShow\n', copyOf: 'strict'});
  assert.equal(s.lootFilter.copyOf, 'strict');
  perform(s, 'lootFilter',
    {action: 'import', text: preset.text, copyOf: 'strict'});
  assert.equal(s.lootFilter.preset, 'strict', '改回原文恢复内置');
  assert.equal(s.lootFilter.text, '');
});

test('文件/粘贴自定义不冒充副本；停用后副本保留重开不强开', () => {
  const s = createGame('duelist', 43);
  perform(s, 'lootFilter', {action: 'preset', preset: 'regular'});
  const custom = 'Hide\n\tRarity Normal\nShow\n';
  assert.equal(perform(s, 'lootFilter',
    {action: 'import', text: custom, copyOf: null}).ok, true);
  assert.equal(s.lootFilter.copyOf, null);
  assert.equal(s.lootFilter.preset, null);
  assert.equal(s.lootFilter.text, custom);

  const preset = lootFilterPreset('regular');
  perform(s, 'lootFilter',
    {action: 'import', text: preset.text + '\nShow\n', copyOf: 'regular'});
  assert.equal(s.lootFilter.copyOf, 'regular');
  perform(s, 'lootFilter', {action: 'toggle'});
  assert.equal(s.lootFilter.enabled, false);
  const reopened = deserializeGame(serializeGame(s));
  assert.equal(reopened.lootFilter.enabled, false, '停用状态保留');
  assert.equal(reopened.lootFilter.copyOf, 'regular', '副本保留');
  perform(reopened, 'lootFilter', {action: 'toggle'});
  assert.equal(reopened.lootFilter.enabled, true);
  assert.equal(reopened.lootFilter.copyOf, 'regular');
});

test('读档校验：副本来源无效或与预设并存拒绝', () => {
  const s = createGame('ranger', 44);
  perform(s, 'lootFilter', {action: 'preset', preset: 'soft'});
  const raw = JSON.parse(serializeGame(s));
  raw.lootFilter = {enabled: true, text: 'Show\n', preset: null,
    copyOf: 'nope'};
  assert.throws(() => deserializeGame(JSON.stringify(raw)), /过滤器设置无效/);
  raw.lootFilter = {enabled: true, text: 'Show\n', preset: 'soft',
    copyOf: 'soft'};
  assert.throws(() => deserializeGame(JSON.stringify(raw)), /过滤器设置无效/);
  raw.lootFilter = {enabled: true, text: '', preset: null, copyOf: 'soft'};
  assert.throws(() => deserializeGame(JSON.stringify(raw)), /过滤器设置无效/);
});
