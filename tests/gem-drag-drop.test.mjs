import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, perform} from '../src/core/engine.mjs';
import {createGemInstance, gemInventory} from '../src/skills/gem-instances.mjs';
import {
  gemWarehouseView,gemDollView, pickGemSocket, clearGemSocketSelection,
  focusGem, openGemPicker, closeGemPicker, resolveGemDrop,
} from '../src/ui/gem-loadout-view.mjs';
const gemLoadoutView=(state,opts={})=>gemDollView(state,opts)+(opts.flaskRow||'')+gemWarehouseView(state);

function reset() {
  clearGemSocketSelection();
  closeGemPicker();
  focusGem(null);
}

test('单颗技能：点仓库砖展开悬浮面板，面板里那颗可选可装', () => {
  reset();
  const state = createGame('ranger', 20261227);
  const gem = gemInventory(state)[0];
  const emptyIndex = state.equipment.weapon.sockets.gemIds.indexOf(null);
  assert.ok(emptyIndex >= 0);
  // 仓库砖是展开入口（单颗与多颗一致），且可拖。
  assert.match(gemLoadoutView(state), new RegExp(
    `data-drag-gem="${gem.id}" data-gem-from="warehouse" data-action="gem-group"`));
  openGemPicker(gem.definitionId);
  const html = gemLoadoutView(state);
  assert.match(html, /gem-picker gem-picker-float/);
  assert.match(html, new RegExp(
    `class="gem-picker-cell" data-instance-id="${gem.id}" data-drag-gem="${gem.id}"`));
  // 未选孔：点面板那颗选中；选孔后：点面板那颗直接装入。
  assert.match(html, new RegExp(`data-action="gem-focus" data-id="${gem.id}"`));
  pickGemSocket('weapon', emptyIndex);
  assert.match(gemLoadoutView(state), new RegExp(
    `data-action="gem-socket" data-slot="weapon" data-index="${emptyIndex}" data-id="${gem.id}"`));
  reset();
});

test('多颗展开面板悬浮于仓库列表上方，不遮挡插槽（孔仍可达）', () => {
  reset();
  const state = createGame('ranger', 20261227);
  const first = gemInventory(state)[0];
  createGemInstance(state, first.definitionId, {level: first.level + 5});
  openGemPicker(first.definitionId);
  const html = gemLoadoutView(state);
  assert.doesNotMatch(html, /gem-picker-backdrop|aria-modal/);
  // 面板悬浮在仓库区内（absolute，不挤开列表）、纸娃娃之后；插槽按钮与面板格子同时存在。
  const dollAt = html.indexOf('gem-paper-doll');
  const warehouseAt = html.indexOf('data-drop="gem-warehouse"');
  const pickerAt = html.indexOf('gem-picker-float');
  assert.ok(dollAt >= 0 && warehouseAt > dollAt && pickerAt > warehouseAt);
  assert.match(html, /data-drop="gem-socket"/);
  assert.equal((html.match(/gem-picker-cell/g) ?? []).length, 6);
  reset();
});

test('拖放判定：仓库→孔装入、已装→仓库/空白卸下、原地/界外取消', () => {
  const fromWarehouse = {from: 'warehouse', instanceId: 'g1'};
  const fromSocket = {from: 'socket', instanceId: 'g1', slot: 'weapon', index: 0};
  assert.deepEqual(
    resolveGemDrop(fromWarehouse, {type: 'socket', slot: 'weapon', index: 1, occupiedBy: null}),
    {kind: 'socket', slot: 'weapon', itemId: undefined, index: 1, instanceId: 'g1'});
  // 拖到已装孔 = 替换/交换（引擎处理被顶下的那颗）。
  assert.equal(
    resolveGemDrop(fromWarehouse, {type: 'socket', slot: 'weapon', index: 1, occupiedBy: 'g2'}).kind,
    'socket');
  assert.deepEqual(resolveGemDrop(fromSocket, {type: 'warehouse'}),
    {kind: 'unsocket', slot: 'weapon', itemId: undefined, index: 0, instanceId: 'g1'});
  assert.deepEqual(resolveGemDrop(fromSocket, {type: 'blank'}),
    {kind: 'unsocket', slot: 'weapon', itemId: undefined, index: 0, instanceId: 'g1'});
  // 已装拖到另一个孔 = 移动/交换；拖回原孔取消。
  assert.equal(
    resolveGemDrop(fromSocket, {type: 'socket', slot: 'weapon', index: 1, occupiedBy: 'g2'}).kind,
    'socket');
  assert.equal(
    resolveGemDrop(fromSocket, {type: 'socket', slot: 'weapon', index: 0, occupiedBy: 'g1'}).kind,
    'cancel');
  assert.equal(resolveGemDrop(fromWarehouse, {type: 'warehouse'}).kind, 'cancel');
  assert.equal(resolveGemDrop(fromWarehouse, {type: 'blank'}).kind, 'cancel');
  assert.equal(resolveGemDrop(fromSocket, {type: 'outside'}).kind, 'cancel');
  assert.equal(resolveGemDrop(fromSocket, null).kind, 'cancel');
});

test('拖拽装入与拖出卸下走引擎结算（判定结果直接喂 perform）', () => {
  reset();
  const state = createGame('ranger', 20261227);
  const gem = gemInventory(state)[0];
  const emptyIndex = state.equipment.weapon.sockets.gemIds.indexOf(null);
  const drop = resolveGemDrop(
    {from: 'warehouse', instanceId: gem.id},
    {type: 'socket', slot: 'weapon', index: emptyIndex, occupiedBy: null});
  const socketed = perform(state, 'gem-socket',
    {slot: drop.slot, index: drop.index, id: drop.instanceId});
  assert.equal(socketed.ok, true, socketed.message);
  assert.equal(state.equipment.weapon.sockets.gemIds[emptyIndex], gem.id);
  // 已装宝石可拖（渲染带拖拽标记），拖到仓库卸下。
  assert.match(gemLoadoutView(state), new RegExp(
    `data-drag-gem="${gem.id}" data-gem-from="socket"`));
  const out = resolveGemDrop(
    {from: 'socket', instanceId: gem.id, slot: 'weapon', index: emptyIndex},
    {type: 'warehouse'});
  const removed = perform(state, 'gem-unsocket', {slot: out.slot, index: out.index});
  assert.equal(removed.ok, true, removed.message);
  assert.equal(state.equipment.weapon.sockets.gemIds[emptyIndex], null);
  assert.ok(gemInventory(state).some(instance => instance.id === gem.id));
  reset();
});

test('app 拖拽接线：pointer 拖宝石、纯点击拿上光标', () => {
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /closest\?\.\('\[data-drag-gem\]'\)/);
  assert.match(app, /gemEl&&state\)\{/);
  assert.doesNotMatch(app, /qualityMode/);
  assert.match(app, /resolveGemDrop\(d,descriptor\)/);
  assert.match(app, /d\.from==='socket'\|\|d\.el\.dataset\.action==='gem-focus'/);
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\[data-drag-gem\]\{touch-action:none/);
  assert.doesNotMatch(css, /gem-picker-backdrop/);
});
