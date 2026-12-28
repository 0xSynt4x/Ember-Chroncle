import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CURRENCIES} from '../src/core/data.mjs';
import {
  STASH_GRID, STASH_TOP, STASH_LEFT, STASH_RIGHT, STASH_EXTENSION,
  ORIGINAL_SLOT_IDS, EXTENSION_IDS,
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

test('通货页整页版式：3.19 原版格位逐行对位，70 格固定', () => {
  // 上部 3 行 9 列：品质行（卷轴位空）/主通货行/碎片行
  assert.equal(STASH_TOP.length, 3);
  for (const row of STASH_TOP) assert.equal(row.length, 9);
  assert.deepEqual(STASH_TOP[0].slice(5), ['whetstone', 'armourer', 'bauble', 'gemcutter']);
  assert.deepEqual(STASH_TOP[1],
    ['transmute', 'alteration', 'augment', 'regal', 'alchemy', 'chaos', 'exalt', 'divine', 'chance']);
  assert.deepEqual(STASH_TOP[2],
    ['transmute-shard', 'alteration-shard', 'alchemy-shard', 'regal-shard', 'chaos-shard', 'mirror', 'exalt-shard', 'annul-shard', 'mirror-shard']);
  // 中部两侧：左插槽/重铸/地图，右六势力崇高
  assert.deepEqual(STASH_LEFT[0], [null, 'jeweller', 'fusing', 'chromatic']);
  assert.deepEqual(STASH_LEFT[1], ['scour', 'blessed', 'regret', 'vaal']);
  assert.deepEqual(STASH_LEFT[2], ['annul', 'ancient', 'chisel', 'binding']);
  assert.deepEqual(STASH_LEFT[3].slice(0, 2), ['horizon', 'harbinger']);
  assert.deepEqual(STASH_RIGHT[0], ['shaper', 'elder', 'crusader']);
  assert.deepEqual(STASH_RIGHT[1], ['redeemer', 'hunter', 'warlord']);
  // 扩展区：异能/污秽全在下部，原版位与扩展区不重不漏
  assert.equal(STASH_EXTENSION.length, 3);
  for (const row of STASH_EXTENSION) assert.equal(row.length, 9);
  assert.equal(ORIGINAL_SLOT_IDS.length, 41);
  assert.equal(EXTENSION_IDS.length, 29);
  assert.deepEqual([...ORIGINAL_SLOT_IDS, ...EXTENSION_IDS].sort(),
    CURRENCIES.map(c => c.id).sort());
  for (const id of ['eldritch-chaos', 'tainted-mythic', 'awakener', 'dominance', 'veiled-exalt', 'fracture', 'sacred'])
    assert.ok(EXTENSION_IDS.includes(id), id);
  assert.equal(STASH_GRID.flat().filter(Boolean).length, 70);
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
  assert.equal((html.match(/craft-cell-empty/g) || []).length, 12 + 70 - mapIds.length);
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

test('通货页 DOM：上部行→左列→装备槽居中→右列→扩展区，70 格全渲染', () => {
  const html = craftStageView({
    centerHtml: '<div>CENTER</div>',
    renderOrb: id => `<button data-orb="${id}"></button>`,
  });
  const order = ['craft-stash-top', 'craft-stash-left', 'CENTER', 'craft-stash-right', 'craft-stash-extension']
    .map(token => html.indexOf(token));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.equal((html.match(/data-orb=/g) || []).length, 70);
  // DOM 顺序即格位顺序：品质行在主通货行前，扩展区最后
  const orbOrder = [...html.matchAll(/data-orb="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(orbOrder, allStageCurrencyIds());
  assert.ok(orbOrder.indexOf('whetstone') < orbOrder.indexOf('transmute'));
  assert.ok(orbOrder.indexOf('chaos') < orbOrder.indexOf('jeweller'));
  assert.ok(orbOrder.indexOf('warlord') < orbOrder.indexOf('eldritch-chaos'));
  assert.match(html, /aria-label="铸造通货页"/);
  assert.match(html, /craft-stash-page/);
});

test('面板页签：通货台/工艺台/揭露/腐化，未选装备也可点', () => {
  const html = craftPanelTabs('bench');
  for (const label of ['通货台', '工艺台', '揭露', '腐化']) assert.ok(html.includes(label));
  assert.doesNotMatch(html, /disabled/);
});

test('铸造右栏顺序照样板：通货台→页签→面板，点页签把面板滚进视口', () => {
  // 页签在通货台上方时，工艺台/揭露/腐化面板被约 690px 高的通货台
  // 隔到首屏外，点了看不见内容。顺序必须与样板一致且相邻。
  const renderCraft = app.slice(app.indexOf('function renderCraft()'), app.indexOf('function mapRiskList'));
  const order = ['currencyWorkbench(item)', 'craftPanelTabs(craftPanelTab)', '${panel}']
    .map(token => renderCraft.indexOf(token));
  assert.ok(order.every(i => i >= 0), JSON.stringify(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(app, /case 'craft-panel-tab':\{[\s\S]{0,300}?scrollIntoView/);
  // 三页签内容仍接现有面板
  assert.match(renderCraft, /craftPanelTab==='bench'\?benchView\(state,item,esc\)/);
  assert.match(renderCraft, /craftPanelTab==='unveil'\?unveilView\(state,item,esc\)/);
  assert.match(renderCraft, /corruptionView\(state,item,esc\)/);
});

test('app 接线：单圆钮单击使用、无旧两段式、贵重确认与 Shift 连用整组一次', () => {
  assert.match(app, /data-action="craft-orb"/);
  assert.doesNotMatch(app, /currency-grid|currency-action/);
  assert.match(app, /aria-disabled="\$\{!!operation\.blocked\}"/);
  assert.match(app, /CONFIRM_CURRENCIES\.includes\(currency\)/);
  assert.match(app, /连用中/);
  assert.match(app, /event\.shiftKey&&armed/);
  assert.match(app, /case 'craft-panel-tab'/);
  assert.match(app, /cell\.zone==='craft-stage'/);
  assert.match(stageView, /data-drop="craft-stage"/);
  assert.match(app, /roll-added|applyCraftDiff/);
});

test('样式：通货仓库页 9 列网格、装备槽居中、移动端不流动无横滚、行囊自适应无滚动条', () => {
  assert.match(css, /\.craft-stash-top,\.craft-stash-extension\{display:grid;grid-template-columns:repeat\(9,minmax\(0,1fr\)\)/);
  assert.match(css, /\.craft-stash-middle\{display:grid;grid-template-columns:minmax\(0,4fr\) auto minmax\(0,3fr\);/);
  // 中段三列格子同宽同高：左右 4fr/3fr 每列等宽，行高统一 --orb-h，
  // 工匠石左边原版空位与通货格同尺寸（旧版通货锁 42px、空位正方形撑高）
  assert.match(css, /\.craft-stage\{--cell:[^;]+;--orb-h:clamp\(44px,7vw,56px\)/);
  assert.match(css, /\.craft-stash-side\{[^}]*grid-template-rows:repeat\(4,var\(--orb-h\)\)/);
  assert.match(css, /\.craft-cell-empty\{inline-size:100%;block-size:var\(--orb-h\)/);
  assert.match(css, /\.craft-orb\{inline-size:100%;block-size:var\(--orb-h\)/);
  assert.doesNotMatch(css, /\.craft-cell-empty\{[^}]*aspect-ratio/);
  // 中央装备位与胸甲同为 2×3 格、只显示图标，属性悬停看不展开
  assert.match(css, /\.craft-center-slot\{[^}]*inline-size:calc\(2\*var\(--cell\) \+ 2px\);block-size:calc\(3\*var\(--cell\) \+ 4px\)/);
  const centerFn = app.slice(app.indexOf('function craftCenterHtml'), app.indexOf('function mapCenterHtml'));
  assert.match(centerFn, /data-craft-center="1"/);
  assert.match(centerFn, /data-drag-id=/);
  assert.match(centerFn, /data-hover-item/);
  assert.match(centerFn, /equipmentItemCellHtml\(state,item,/); // 中央位与纸娃娃同一格子组件（图标+孔位覆盖）
  assert.doesNotMatch(centerFn, /equipmentAffixes|class="plate|craft-sockets/);
  // 中央装备可点击拿起/拖回行囊：单击不走选中分支
  assert.match(app, /view==='craft'&&d\.kind==='item'&&!d\.center/);
  assert.match(app, /center:!!itemEl\.dataset\.craftCenter/);
  // 中央装备拖回行囊即下台（清 craftId），拖到行囊区非格子处也算放回
  assert.match(app, /if\(d\.center&&craftId===d\.id\)\{craftId=null/);
  assert.match(app, /zone:'bag-return'/);
  assert.match(css, /\.craft-stash-left\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)\}/);
  assert.match(css, /\.craft-stash-right\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}/);
  assert.match(css, /@media\(max-width:700px\)\{[\s\S]*?\.craft-stash-middle\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.doesNotMatch(css, /\.craft-stash-(top|extension|side)[^}]*overflow-x:auto/);
  assert.doesNotMatch(css, /\.craft-stage-center \.explicit[^}]*overflow:auto/);
  assert.match(css, /\.bag-grid\{grid-template-rows:repeat\(8,var\(--cell\)\)\}/);
  assert.doesNotMatch(css, /\.bag-grid\{[^}]*overflow-x:auto/);
  assert.doesNotMatch(css, /\.stash-grid\{[^}]*overflow-x:auto/);
  assert.match(css, /\.poe-grid\{[^}]*overflow:hidden/);
  assert.match(app, /craft-orb-name/);
});
