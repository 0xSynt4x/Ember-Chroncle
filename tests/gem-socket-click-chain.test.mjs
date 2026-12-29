import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, perform} from '../src/core/engine.mjs';
import {createGemInstance, gemInventory} from '../src/skills/gem-instances.mjs';
import {
  gemWarehouseView,gemDollView, pickGemSocket, clearGemSocketSelection,
  focusGem, openGemPicker, closeGemPicker,
} from '../src/ui/gem-loadout-view.mjs';
const gemLoadoutView=(state,opts={})=>gemDollView(state,opts)+(opts.flaskRow||'')+gemWarehouseView(state);

function reset() {
  clearGemSocketSelection();
  closeGemPicker();
  focusGem(null);
}

test('选孔 → 点仓库技能 → 装入成功 → 卸下', () => {
  reset();
  const state = createGame('ranger', 20261227);
  const emptyIndex = state.equipment.weapon.sockets.gemIds.indexOf(null);
  assert.ok(emptyIndex >= 0);
  const gem = gemInventory(state)[0];
  pickGemSocket('weapon', emptyIndex);
  // 单颗也先展开内嵌面板，再点面板里那颗装入选中的孔。
  assert.match(gemLoadoutView(state), new RegExp(
    `data-action="gem-group" data-definition-id="${gem.definitionId}"`));
  openGemPicker(gem.definitionId);
  const html = gemLoadoutView(state);
  assert.match(html, new RegExp(
    `data-action="gem-socket" data-slot="weapon" data-index="${emptyIndex}" data-id="${gem.id}"`));
  const socketed = perform(state, 'gem-socket', {slot: 'weapon', index: emptyIndex, id: gem.id});
  assert.equal(socketed.ok, true, socketed.message);
  assert.equal(state.equipment.weapon.sockets.gemIds[emptyIndex], gem.id);
  assert.match(gemLoadoutView(state), new RegExp(`data-action="gem-unsocket" data-id="${gem.id}"`));
  const removed = perform(state, 'gem-unsocket', {slot: 'weapon', index: emptyIndex});
  assert.equal(removed.ok, true, removed.message);
  assert.equal(state.equipment.weapon.sockets.gemIds[emptyIndex], null);
  assert.ok(gemInventory(state).some(instance => instance.id === gem.id));
  reset();
});

test('先点仓库技能选中 → 点空孔装入（反序也能装）', () => {
  reset();
  const state = createGame('ranger', 20261227);
  const emptyIndex = state.equipment.weapon.sockets.gemIds.indexOf(null);
  const gem = gemInventory(state)[0];
  // 未选孔时点仓库单颗展开内嵌面板，面板里那颗是 gem-focus（选中待装入）。
  assert.match(gemLoadoutView(state), new RegExp(
    `data-action="gem-group" data-definition-id="${gem.definitionId}"`));
  openGemPicker(gem.definitionId);
  assert.match(gemLoadoutView(state), new RegExp(`data-action="gem-focus" data-id="${gem.id}"`));
  focusGem(gem.id);
  const html = gemLoadoutView(state);
  assert.match(html, /gem-detail-bar/); // 选中条只留名称/等级徽章，操作说明在悬停里
  assert.match(html, new RegExp(
    `data-slot="weapon" data-index="${emptyIndex}" data-color="[^"]*" data-drop="gem-socket" data-occupied-by="" data-action="gem-socket" data-id="${gem.id}"`));
  const socketed = perform(state, 'gem-socket', {slot: 'weapon', index: emptyIndex, id: gem.id});
  assert.equal(socketed.ok, true, socketed.message);
  assert.equal(state.equipment.weapon.sockets.gemIds[emptyIndex], gem.id);
  reset();
});

test('多颗同技能：展开面板选等级 → 点空孔装入选中的那颗', () => {
  reset();
  const state = createGame('ranger', 20261227);
  const emptyIndex = state.equipment.weapon.sockets.gemIds.indexOf(null);
  const first = gemInventory(state)[0];
  const second = createGemInstance(state, first.definitionId, {level: first.level + 5});
  assert.match(gemLoadoutView(state),
    new RegExp(`data-action="gem-group" data-definition-id="${first.definitionId}"`));
  openGemPicker(first.definitionId);
  const pickerHtml = gemLoadoutView(state);
  // 弹框只有 2x3 六格：无标题、无说明文字、无关闭按钮、无翻页。
  const picker = pickerHtml.slice(pickerHtml.indexOf('gem-picker-float'));
  assert.doesNotMatch(picker, /<header|选好等级|颗 ·|gem-picker-close|gem-picker-pager/);
  assert.equal((picker.match(/gem-picker-cell/g) ?? []).length, 6);
  assert.match(pickerHtml, new RegExp(`data-action="gem-focus" data-id="${second.id}"`));
  focusGem(second.id);
  closeGemPicker();
  const html = gemLoadoutView(state);
  assert.match(html, new RegExp(
    `data-slot="weapon" data-index="${emptyIndex}" data-color="[^"]*" data-drop="gem-socket" data-occupied-by="" data-action="gem-socket" data-id="${second.id}"`));
  const socketed = perform(state, 'gem-socket', {slot: 'weapon', index: emptyIndex, id: second.id});
  assert.equal(socketed.ok, true, socketed.message);
  assert.equal(state.equipment.weapon.sockets.gemIds[emptyIndex], second.id);
  reset();
});

test('触摸详情拦截只管技能墙，不吞镶嵌页装入/展开/卸下点击', () => {
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  const line = app.split('\n').find(text => text.includes("a==='gem-preview'"));
  assert.ok(line, '详情拦截应存在');
  assert.match(line, /a==='gem-preview'/);
  assert.match(line, /a==='support'/);
  assert.doesNotMatch(line, /gem-socket|gem-group|gem-unsocket|gem-focus/);
});
