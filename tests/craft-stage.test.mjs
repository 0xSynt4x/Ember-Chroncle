import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CURRENCIES} from '../src/core/data.mjs';
import {
  STAGE_LEFT, STAGE_RIGHT, STAGE_TOP, STAGE_BOTTOM_TABS,
  PRECIOUS_CURRENCIES, CONFIRM_CURRENCIES,
  allStageCurrencyIds, stageSides, diffRolls, craftStageView, craftPanelTabs,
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

test('固定方位：左基础/右品质插槽/顶特殊/底势力异能污秽碎片', () => {
  for (const id of ['transmute', 'alteration', 'augment', 'regal', 'alchemy', 'chaos', 'scour', 'blessed', 'chance', 'binding'])
    assert.ok(STAGE_LEFT.includes(id), `${id} 应在左栏`);
  for (const id of ['whetstone', 'armourer', 'bauble', 'gemcutter', 'jeweller', 'fusing', 'chromatic', 'chisel'])
    assert.ok(STAGE_RIGHT.includes(id), `${id} 应在右栏`);
  for (const id of ['exalt', 'divine', 'annul', 'vaal', 'ancient', 'mirror', 'fracture'])
    assert.ok(STAGE_TOP.includes(id), `${id} 应在顶栏`);
  const tabs = Object.fromEntries(STAGE_BOTTOM_TABS.map(t => [t.id, t.currencies]));
  assert.ok(tabs.influence.includes('awakener') && tabs.influence.includes('dominance'));
  assert.ok(tabs.eldritch.includes('eldritch-chaos') && tabs.eldritch.includes('exceptional-ichor'));
  assert.ok(tabs.tainted.includes('tainted-mythic'));
  assert.ok(tabs.shards.includes('mirror-shard'));
});

test('贵重清单与用户拍板一致，确认集合含既有污秽神话石', () => {
  assert.deepEqual([...PRECIOUS_CURRENCIES].sort(),
    ['ancient', 'annul', 'awakener', 'divine', 'dominance', 'exalt', 'fracture', 'mirror', 'vaal']);
  for (const id of PRECIOUS_CURRENCIES) assert.ok(CONFIRM_CURRENCIES.includes(id));
  assert.ok(CONFIRM_CURRENCIES.includes('tainted-mythic'));
});

test('地图舞台简化版：只留地图通货、底栏隐藏', () => {
  const mapIds = CURRENCIES.filter(c => c.targets.includes('map')).map(c => c.id);
  const sides = stageSides(true, mapIds);
  const shown = [...sides.left, ...sides.right, ...sides.top];
  assert.deepEqual([...shown].sort(), [...mapIds].sort());
  assert.equal(sides.bottomTabs.length, 0);
  assert.ok(sides.right.includes('chisel'));
  assert.ok(!shown.includes('mirror') && !shown.includes('mirror-shard'));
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

test('舞台 DOM 顺序左→顶→右→底→中央，底栏页签只渲染当前组', () => {
  const html = craftStageView({
    centerHtml: '<div>CENTER</div>',
    renderOrb: id => `<button data-orb="${id}"></button>`,
    bottomTab: 'eldritch',
  });
  const at = marker => html.indexOf(marker);
  assert.ok(at('craft-rail-left') < at('craft-rail-top'));
  assert.ok(at('craft-rail-top') < at('craft-rail-right'));
  assert.ok(at('craft-rail-right') < at('craft-rail-bottom'));
  assert.ok(at('craft-rail-bottom') < at('CENTER'));
  assert.ok(html.includes('data-orb="eldritch-chaos"'));
  assert.ok(!html.includes('data-orb="tainted-chaos"'), '非当前底栏组不渲染');
  assert.match(html, /data-action="craft-stage-tab" data-id="eldritch" aria-selected="true"/);
  assert.match(html, /aria-label="铸造舞台"/);
  const mapHtml = craftStageView({
    isMap: true, centerHtml: '<div>MAP</div>',
    renderOrb: id => `<button data-orb="${id}"></button>`,
    mapCurrencyIds: CURRENCIES.filter(c => c.targets.includes('map')).map(c => c.id),
  });
  assert.ok(!mapHtml.includes('craft-rail-bottom'));
  assert.ok(mapHtml.includes('data-orb="chisel"') && !mapHtml.includes('data-orb="mirror"'));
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
  assert.match(app, /case 'craft-stage-tab'/);
  assert.match(app, /case 'craft-panel-tab'/);
  assert.match(app, /cell\.zone==='craft-stage'/);
  assert.match(stageView, /data-drop="craft-stage"/);
  assert.match(app, /roll-added|applyCraftDiff/);
});

test('样式：四边 grid-area、移动端横向滚动条与触控尺寸', () => {
  assert.match(css, /grid-template-areas:"\. top \." "left center right" "\. bottom \."/);
  assert.match(css, /\.craft-orb\{inline-size:48px;block-size:48px/);
  const mobile = css.slice(css.indexOf('@media(max-width:700px){\n  .craft-stage'));
  assert.match(mobile, /grid-template-areas:"center" "top" "left" "right" "bottom"/);
  assert.match(mobile, /overflow-x:auto/);
  assert.match(mobile, /\.craft-orb\{inline-size:46px;block-size:46px\}/);
});
