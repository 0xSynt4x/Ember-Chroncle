import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, perform} from '../src/core/engine.mjs';
import {
  createGemInstance, gemInventory, gemWarehouseCount, gemWarehouseFull,
  GEM_WAREHOUSE_CAP,
} from '../src/skills/gem-instances.mjs';
import {buyGem, shopEntry} from '../src/items/shop.mjs';
import {gemWarehouseView,gemDollView, openGemPicker, closeGemPicker} from '../src/ui/gem-loadout-view.mjs';
const gemLoadoutView=(state,opts={})=>gemDollView(state,opts)+(opts.flaskRow||'')+gemWarehouseView(state);

function fillWarehouse(state, definitionId, count) {
  const have = gemWarehouseCount(state, definitionId);
  for (let i = have; i < count; i++) createGemInstance(state, definitionId);
}

test('小仓库上限 6 颗：满 6 颗判定满，5 颗未满', () => {
  const state = createGame('witch', 7);
  assert.equal(GEM_WAREHOUSE_CAP, 6);
  fillWarehouse(state, 'fireball', 5);
  assert.equal(gemWarehouseCount(state, 'fireball'), 5);
  assert.equal(gemWarehouseFull(state, 'fireball'), false);
  fillWarehouse(state, 'fireball', 6);
  assert.equal(gemWarehouseFull(state, 'fireball'), true);
  // 其他技能不受影响。
  assert.equal(gemWarehouseFull(state, 'faster-casting'), false);
});

test('商店：仓库已有 6 颗拒售且不扣钱，5 颗正常买入', () => {
  const state = createGame('witch', 7);
  const entry = shopEntry('fireball');
  assert.ok(entry);
  state.currency[entry.price.currency] = 99;
  fillWarehouse(state, 'fireball', 5);
  const bought = buyGem(state, 'fireball');
  assert.equal(bought.ok, true);
  assert.equal(gemWarehouseCount(state, 'fireball'), 6);
  const balance = state.currency[entry.price.currency];
  const refused = buyGem(state, 'fireball');
  assert.equal(refused.ok, false);
  assert.match(refused.message, /仓库已有 6 颗/);
  assert.equal(state.currency[entry.price.currency], balance, '拒售不扣钱');
  assert.equal(gemWarehouseCount(state, 'fireball'), 6);
});

test('装上 1 颗后仓库变 5 颗，可再捡/再买（已装不占小仓库格）', () => {
  const state = createGame('witch', 7);
  fillWarehouse(state, 'fireball', 6);
  assert.equal(gemWarehouseFull(state, 'fireball'), true);
  const gem = gemInventory(state).find(instance => instance.definitionId === 'fireball');
  const emptyIndex = state.equipment.weapon.sockets.gemIds.indexOf(null);
  assert.ok(emptyIndex >= 0);
  const result = perform(state, 'gem-socket', {slot: 'weapon', index: emptyIndex, id: gem.id});
  assert.equal(result.ok, true);
  assert.equal(gemWarehouseCount(state, 'fireball'), 5);
  assert.equal(gemWarehouseFull(state, 'fireball'), false);
});

test('掉落池剔除仓库已满的技能（自动不捡、不占名额）', () => {
  const engine = readFileSync(new URL('../src/core/engine.mjs', import.meta.url), 'utf8');
  assert.match(engine, /\(warehouseCounts\.get\(g\.id\)\|\|0\)<GEM_WAREHOUSE_CAP/);
});

test('旧存档超 6 颗不删：面板翻页仍能看全', () => {
  const state = createGame('witch', 7);
  fillWarehouse(state, 'fireball', 8);
  openGemPicker('fireball');
  const html = gemLoadoutView(state);
  closeGemPicker();
  assert.match(html, /gem-picker-pager/);
  assert.doesNotMatch(html, /1 \/ 2/); // 翻页只有极小箭头，无页码文字
  assert.equal(gemWarehouseCount(state, 'fireball'), 8);
});

test('小仓库悬浮在仓库列表上方：absolute 浮层、只在仓库区内、孔在浮层外', () => {
  const state = createGame('witch', 7);
  const gem = gemInventory(state)[0];
  openGemPicker(gem.definitionId);
  const html = gemLoadoutView(state);
  closeGemPicker();
  assert.match(html, /gem-picker gem-picker-float/);
  assert.doesNotMatch(html, /gem-picker-backdrop|aria-modal/);
  // 浮层在右侧仓库区内（纸娃娃之后），插槽按钮仍同时存在可达。
  const dollAt = html.indexOf('gem-paper-doll');
  const warehouseAt = html.indexOf('data-drop="gem-warehouse"');
  const pickerAt = html.indexOf('gem-picker-float');
  assert.ok(dollAt >= 0 && warehouseAt > dollAt && pickerAt > warehouseAt);
  assert.match(html, /data-drop="gem-socket"/);
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.gem-inventory\{position:relative/);
  assert.match(css, /\.gem-picker-float\{position:absolute;[^}]*z-index:/);
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /gemPickerOpen\(\)&&!event\.target\.closest\('\.gem-picker'\)/);
});
