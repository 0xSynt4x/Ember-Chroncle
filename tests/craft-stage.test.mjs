import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CURRENCIES} from '../src/core/data.mjs';
import {
  STASH_GRID, STASH_LARGE, STASH_SMALL,
  PRECIOUS_CURRENCIES, CONFIRM_CURRENCIES,
  allStageCurrencyIds, diffRolls, craftStageView, craftPanelTabs,
} from '../src/ui/craft-stage-view.mjs';

const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const stageView = readFileSync(new URL('../src/ui/craft-stage-view.mjs', import.meta.url), 'utf8');

test('分组表与 CURRENCIES 一一对应：70 种无遗漏无重复', () => {
  const ids = allStageCurrencyIds();
  assert.equal(CURRENCIES.length, 70);
  assert.equal(ids.length, 70);
  assert.equal(new Set(ids).size, 70, '分组表有重复');
  assert.deepEqual([...ids].sort(), CURRENCIES.map(c => c.id).sort());
});

test('通货页整页版式：大槽主通货/小槽分区，70 格固定', () => {
  assert.equal(STASH_LARGE.length, 3);
  for (const row of STASH_LARGE) assert.equal(row.length, 6);
  assert.deepEqual(STASH_LARGE[0],
    ['transmute','alteration','augment','regal','alchemy','chaos']);
  assert.deepEqual(STASH_LARGE[1],
    ['exalt','divine','annul','scour','blessed','chance']);
  assert.equal(STASH_SMALL.length, 4);
  for (const row of STASH_SMALL) assert.equal(row.length, 13);
  assert.ok(STASH_SMALL[0].includes('chisel') && STASH_SMALL[0].includes('jeweller'));
  assert.ok(STASH_SMALL[1].includes('awakener') && STASH_SMALL[1].includes('dominance'));
  assert.ok(STASH_SMALL.flat().includes('tainted-mythic'));
  assert.ok(STASH_SMALL[3].includes('mirror-shard'));
  assert.equal(STASH_GRID.flat().length, 70);
});

test('贵重清单与用户拍板一致，确认集合含既有污秽神话石', () => {
  assert.deepEqual([...PRECIOUS_CURRENCIES].sort(),
    ['ancient', 'annul', 'awakener', 'divine', 'dominance', 'exalt', 'fracture', 'mirror', 'vaal']);
  for (const id of PRECIOUS_CURRENCIES) assert.ok(CONFIRM_CURRENCIES.includes(id));
  assert.ok(CONFIRM_CURRENCIES.includes('tainted-mythic'));
});

test('地图舞台：同一格位，非地图通货留空占位', () => {
  const mapIds = CURRENCIES.filter(c => c.targets.includes('map')).map(c => c.id);
  const html = craftStageView({
    isMap: true, centerHtml: '<div>MAP</div>',
    renderOrb: id => `<button data-orb="${id}"></button>`,
    mapCurrencyIds: mapIds,
  });
  for (const id of mapIds) assert.ok(html.includes(`data-orb="${id}"`), id);
  assert.ok(!html.includes('data-orb="mirror"'));
  assert.equal((html.match(/craft-cell-empty/g) || []).length, 70 - mapIds.length);
});

test('词缀比对：新增/移除/数值变化/未变分开', () => {
  const before = [
    {label: '前 T2', text: '生命 +80'},
    {label: '后 T1', text: '火焰抗性 +40%'},
    {label: '隐式', text: '混沌伤害提高 20%'},
  ];
  const after = [
    {label: '前 T2', text: '生命 +95'},
    {label: '隐式', text: '混沌伤害提高 20%'},
    {label: '后 T3', text: '移动速度提高 20%'},
  ];
  const diff = diffRolls(before, after);
  assert.deepEqual(diff.changed, [{label: '前 T2', text: '生命 +95'}]);
  assert.deepEqual(diff.added, [{label: '后 T3', text: '移动速度提高 20%'}]);
  assert.deepEqual(diff.removed, [{label: '后 T1', text: '火焰抗性 +40%'}]);
  assert.deepEqual(diffRolls(before, before), {added: [], removed: [], changed: []});
});

test('通货页 DOM：大槽在上、装备槽居中、小槽在下，70 格全渲染', () => {
  const html = craftStageView({
    centerHtml: '<div>CENTER</div>',
    renderOrb: id => `<button data-orb="${id}"></button>`,
  });
  assert.ok(html.indexOf('craft-stash-large') < html.indexOf('CENTER'));
  assert.ok(html.indexOf('CENTER') < html.indexOf('craft-stash-small'));
  assert.equal((html.match(/data-orb=/g) || []).length, 70);
  assert.match(html, /aria-label="铸造通货页"/);
  assert.match(html, /craft-stash-page/);
});

test('面板页签：通货台/工艺台/揭露/腐化，未选装备时后三者禁用', () => {
  const html = craftPanelTabs('bench', {disabled: true});
  for (const label of ['通货台', '工艺台', '揭露', '腐化']) assert.ok(html.includes(label));
  assert.match(html, /data-id="bench" aria-selected="true"\s+disabled/);
  assert.doesNotMatch(html, /data-id="currency" aria-selected="false"\s+disabled/);
});

test('app 接线：单圆钮单击使用、无旧两段式、贵重确认与 Shift 连用整组一次', () => {
  assert.match(app, /data-action="craft-orb"/);
  assert.doesNotMatch(app, /currency-grid|currency-action/);
  assert.match(app, /aria-disabled="\$\{!!operation\.blocked\}"/);
  assert.match(app, /CONFIRM_CURRENCIES\.includes\(currency\)/);
  assert.match(app, /整组连用只确认这一次/);
  assert.match(app, /event\.shiftKey&&armed/);
  assert.match(app, /case 'craft-panel-tab'/);
  assert.match(app, /cell\.zone==='craft-stage'/);
  assert.match(stageView, /data-drop="craft-stage"/);
  assert.match(app, /roll-added|applyCraftDiff/);
});

test('样式：通货仓库页网格、行囊自适应无滚动条', () => {
  assert.match(css, /\.craft-stash-large\{display:grid;grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
  assert.match(css, /\.craft-stash-small\{display:grid;grid-template-columns:repeat\(13,minmax\(0,1fr\)\)/);
  assert.match(css, /\.bag-grid\{grid-template-rows:repeat\(8,minmax\(0,1fr\)\);aspect-ratio:12\/8\}/);
  assert.doesNotMatch(css, /\.bag-grid\{[^}]*overflow-x:auto/);
  assert.doesNotMatch(css, /\.stash-grid\{[^}]*overflow-x:auto/);
  assert.match(css, /\.poe-grid\{[^}]*overflow:hidden/);
  assert.match(app, /craft-orb-name/);
});
