import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, perform} from '../src/core/engine.mjs';
import {gemInventory} from '../src/skills/gem-instances.mjs';
import {socketOverlayHtml} from '../src/ui/socket-board.mjs';
import {resolveGemDrop} from '../src/ui/gem-loadout-view.mjs';

test('覆盖层孔位可交互：已镶可拿起、空孔可落（行囊/纸娃娃/仓库同口径）', () => {
  const state = createGame('ranger', 20261230);
  const weapon = state.equipment.weapon;
  const html = socketOverlayHtml(state, weapon);
  const filled = weapon.sockets.gemIds.findIndex(Boolean);
  const empty = weapon.sockets.gemIds.indexOf(null);
  assert.ok(filled >= 0 && empty >= 0);
  assert.match(html, new RegExp(
    `data-drop="gem-socket" data-item-id="${weapon.id}" data-index="${filled}" data-occupied-by="${weapon.sockets.gemIds[filled]}" data-drag-gem="${weapon.sockets.gemIds[filled]}" data-gem-from="socket"`));
  assert.match(html, new RegExp(
    `data-drop="gem-socket" data-item-id="${weapon.id}" data-index="${empty}" data-occupied-by=""`));
});

test('按 itemId 装卸行囊与仓库装备的孔', () => {
  const state = createGame('ranger', 20261230);
  const bagItem = {...state.equipment.weapon, id: 'bag-weapon',
    sockets: {colors: ['白'], gemIds: [null], linkGroups: [[0]]}};
  state.inventory.push(bagItem);
  const gem = gemInventory(state)[0];
  let result = perform(state, 'gem-socket', {itemId: 'bag-weapon', index: 0, id: gem.id});
  assert.equal(result.ok, true, result.message);
  assert.equal(bagItem.sockets.gemIds[0], gem.id);
  result = perform(state, 'gem-unsocket', {itemId: 'bag-weapon', index: 0});
  assert.equal(result.ok, true, result.message);
  assert.equal(bagItem.sockets.gemIds[0], null);
  assert.ok(gemInventory(state).some(instance => instance.id === gem.id));

  const stashItem = {...bagItem, id: 'stash-weapon',
    sockets: {colors: ['白'], gemIds: [null], linkGroups: [[0]]}};
  state.stash.push(stashItem);
  result = perform(state, 'gem-socket', {itemId: 'stash-weapon', index: 0, id: gem.id});
  assert.equal(result.ok, true, result.message);
  result = perform(state, 'gem-unsocket', {itemId: 'stash-weapon', index: 0});
  assert.equal(result.ok, true, result.message);
  assert.equal(stashItem.sockets.gemIds[0], null);
});

test('拖放判定按 itemId 认原孔，孔间互换不双份', () => {
  const source = {from: 'socket', instanceId: 'g1', itemId: 'item-a', index: 1};
  assert.equal(resolveGemDrop(source,
    {type: 'socket', itemId: 'item-a', index: 1}).kind, 'cancel');
  assert.deepEqual(resolveGemDrop(source,
    {type: 'socket', itemId: 'item-b', index: 1, occupiedBy: 'g2'}),
    {kind: 'socket', slot: undefined, itemId: 'item-b', index: 1, instanceId: 'g1'});
  assert.equal(resolveGemDrop(source, {type: 'warehouse'}).kind, 'unsocket');
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  // 孔来源互换光标清空：swapPickup 只给仓库来源
  assert.match(app, /d\.from!=='socket'&&verdict\.occupiedBy/);
  // 点击已镶宝石拿上光标，不直卸
  assert.match(app, /d\.from==='socket'\|\|d\.el\.dataset\.action==='gem-focus'/);
});

test('显隐指针一套规则：拖宝石全显、空孔可落', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /body\.gem-dragging \.socket-overlay\{opacity:1\}/);
  assert.match(css, /body\.gem-dragging \.socket-overlay \.gem-socket\{pointer-events:auto/);
  assert.doesNotMatch(css, /\.socket-overlay \.gem-socket\.filled\{pointer-events:auto\}/);
});
