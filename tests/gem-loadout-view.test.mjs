import test from 'node:test';
import assert from 'node:assert/strict';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equipmentSlotOrder} from '../src/skills/gem-loadout.mjs';
import {gemWarehouseView,gemDollView,gemInstanceTip} from '../src/ui/gem-loadout-view.mjs';
const gemLoadoutView=(state,opts={})=>gemDollView(state,opts)+(opts.flaskRow||'')+gemWarehouseView(state);

function newState() {
  return {
    sequence: 0,
    gemInstances: {},
    equipment: Object.fromEntries(equipmentSlotOrder.map(slot => [slot, null])),
    inventory: [],
  };
}

test('renders every equipment slot and linked sockets in stable equipment and socket order', () => {
  const state = newState();
  const active = createGemInstance(state, 'fireball', {level: 7, quality: 12});
  const support = createGemInstance(state, 'faster-casting', {level: 4, quality: 3});
  const persistent = createGemInstance(state, 'pob-haste', {level: 9, quality: 20});
  createGemInstance(state, 'pob-tempest-shield', {level: 5, quality: 8});
  state.equipment.weapon = {
    id: 'item-weapon',
    name: 'Ashen Staff',
    sockets: createSocketLayout(['蓝', '绿', '白', '红'], [[0, 1, 2], [3]]),
  };
  state.equipment.weapon.sockets.gemIds = [active.id, support.id, persistent.id, null];
  state.equipment.ring2 = {
    id: 'item-ring',
    name: 'Empty Ring',
    sockets: createSocketLayout(['蓝']),
  };

  const html = gemLoadoutView(state);
  const slotPositions = equipmentSlotOrder.map(slot => html.indexOf('data-equipment-slot="' + slot + '"'));
  assert.deepEqual(slotPositions, [...slotPositions].sort((left, right) => left - right));
  assert.equal((html.match(/data-equipment-slot=/g) ?? []).length, equipmentSlotOrder.length);
  assert.match(html, /data-color="蓝"/);
  assert.match(html, /data-color="绿"/);
  assert.doesNotMatch(html, /3连|无插槽/);
  assert.equal((html.match(/gem-link-bar/g) ?? []).length, 2);
  assert.ok(!html.includes('title='), 'no native title fighting the custom hover card');
  assert.ok(html.includes(`data-gem-instance="${active.id}"`));
  assert.doesNotMatch(html, /点击拿起|拖到仓库卸下|点击展开选择|点击选中或拖到孔上/);
  const fireballTip = gemInstanceTip(state, active.id, () => '');
  assert.match(fireballTip, /火球术[\s\S]*?等级7 · 品质 12%[\s\S]*?耗魔 11/);
  assert.match(gemInstanceTip(state, support.id), /快速施放辅助[\s\S]*?等级4 · 品质 3%[\s\S]*?魔力倍率 110%/);
  assert.match(gemInstanceTip(state, persistent.id), /迅捷[\s\S]*?等级9 · 品质 20%[\s\S]*?保留 50% 魔力/);
  assert.match(html, /仓库 · 1/);
  assert.match(html, /暴风之盾/);
  assert.ok(html.includes(`data-action="gem-unsocket" data-id="${active.id}"`));
  assert.match(html, /data-slot="weapon" data-item-id="[^"]*" data-index="3" data-color="红" data-drop="gem-socket" data-occupied-by="" data-action="gem-pick-socket"/);
  assert.doesNotMatch(html, /装入 /);
});

test('escapes dynamic item names and instance IDs in text and action attributes', () => {
  const state = newState();
  const maliciousName = '<script>alert("socket")</script>';
  const maliciousId = 'gem-" data-injected="yes';
  state.equipment.body = {
    id: 'item-body',
    name: maliciousName,
    sockets: createSocketLayout(['白']),
  };
  state.gemInstances[maliciousId] = {
    id: maliciousId,
    definitionId: 'fireball',
    level: 1,
    xp: 0,
    quality: 0,
  };

  const html = gemLoadoutView(state);
  // Equipment name is no longer rendered as a text tip on the skill
  // doll (hover shows the equipment card instead); it must not leak
  // unescaped anywhere either.
  assert.ok(!html.includes(maliciousName));
  assert.ok(html.includes('data-hover-item data-id="item-body"'));
  assert.ok(html.includes('data-id="gem-&quot; data-injected=&quot;yes"'));
  assert.doesNotMatch(html, /<script>alert\("socket"\)<\/script>/);
  assert.doesNotMatch(html, /data-injected="yes"/);
});

test('rejects a pre-contract socket shape without reading legacy links', () => {
  const state = newState();
  state.equipment.weapon = {
    id: 'old-item',
    name: 'Legacy layout',
    sockets: {colors: ['红'], links: 1},
  };

  assert.throws(() => gemLoadoutView(state), /colors、gemIds、linkGroups/);
});

import {groupWarehouseGems, openGemPicker, closeGemPicker, pickGemSocket, clearGemSocketSelection} from '../src/ui/gem-loadout-view.mjs';

test('warehouse groups copies by skill, sorted by color then requirement level', () => {
  const state = newState();
  createGemInstance(state, 'fireball', {level: 3});          // blue, req 1
  createGemInstance(state, 'fireball', {level: 12});         // same skill, second copy
  createGemInstance(state, 'faster-casting', {level: 2});    // blue support, req 18
  createGemInstance(state, 'pob-haste', {level: 1});         // green, req 24
  const groups = groupWarehouseGems(Object.values(state.gemInstances));
  assert.deepEqual(groups.map(g => g.definitionId), ['pob-haste', 'fireball', 'faster-casting']);
  assert.equal(groups[1].copies.length, 2);
  assert.equal(groups[1].copies[0].level, 12);

  const html = gemLoadoutView(state);
  assert.match(html, /仓库 · 4/);
  assert.equal((html.match(/gem-warehouse-tile/g) ?? []).length, 3);
  assert.match(html, /×2/);
  assert.match(html, /data-action="gem-group" data-definition-id="fireball"/);
  // Left column: paper doll on top, warehouse below in the bag's place.
  assert.ok(html.indexOf('skilllayout-doll') < html.indexOf('skilllayout-warehouse'));
  assert.ok(html.indexOf('gem-paper-doll') < html.indexOf('gem-inventory'));
  assert.doesNotMatch(html, /skilllayout-catalog/);
  assert.match(html, /slot-weapon/);
  assert.match(html, /slot-belt/);
});

test('picker lists every copy level and sockets the chosen one', () => {
  const state = newState();
  const low = createGemInstance(state, 'fireball', {level: 3, quality: 5});
  const high = createGemInstance(state, 'fireball', {level: 12});
  state.equipment.weapon = {
    id: 'item-weapon', name: 'Staff',
    sockets: createSocketLayout(['蓝', '蓝'], [[0, 1]]),
  };
  pickGemSocket('weapon', 0);
  openGemPicker('fireball');
  const html = gemLoadoutView(state);
  assert.match(html, /gem-picker/);
  assert.doesNotMatch(html, /颗 ·/); // 弹框无标题说明文字
  const picker = html.slice(html.indexOf('gem-picker-grid'));
  assert.ok(picker.indexOf('等级12') < picker.indexOf('等级3'));
  assert.match(html, new RegExp(`data-action="gem-socket" data-slot="weapon" data-index="0" data-id="${high.id}"`));
  assert.match(html, new RegExp(`data-action="gem-socket" data-slot="weapon" data-index="0" data-id="${low.id}"`));
  assert.ok(!html.includes('title='));
  assert.match(gemInstanceTip(state, high.id), /需求：<span class="[^"]*">等级 \d+<\/span>/);
  // 弹窗固定 2 行 × 3 列 = 6 格：2 颗 + 4 个空位
  assert.equal((html.match(/gem-picker-cell/g) ?? []).length, 6);
  assert.equal((html.match(/gem-picker-cell empty/g) ?? []).length, 4);
  closeGemPicker();
  clearGemSocketSelection();
  assert.doesNotMatch(gemLoadoutView(state), /gem-picker-backdrop/);
});

import {setGemPickerPage, GEM_PICKER_CELLS} from '../src/ui/gem-loadout-view.mjs';
test('picker shows 6 cells per page and pages through extra copies', () => {
  assert.equal(GEM_PICKER_CELLS, 6);
  const state = newState();
  for (let level = 1; level <= 8; level++) createGemInstance(state, 'fireball', {level});
  openGemPicker('fireball');
  let html = gemLoadoutView(state);
  assert.equal((html.match(/gem-picker-cell/g) ?? []).length, 6);
  assert.doesNotMatch(html, /1 \/ 2/); // 翻页只有极小箭头，无页码文字
  assert.match(html, /data-action="gem-picker-page" data-id="1"/);
  setGemPickerPage(1);
  html = gemLoadoutView(state);
  assert.equal((html.match(/gem-picker-cell/g) ?? []).length, 6);
  assert.equal((html.match(/gem-picker-cell empty/g) ?? []).length, 4);
  assert.doesNotMatch(html, /2 \/ 2/);
  closeGemPicker();
});

test('warehouse tiles and picker cells show icon only; picker holds only the clicked skill', () => {
  const state = newState();
  createGemInstance(state, 'fireball', {level: 3});
  createGemInstance(state, 'fireball', {level: 12});
  createGemInstance(state, 'faster-casting', {level: 2});
  createGemInstance(state, 'pob-haste', {level: 1});
  openGemPicker('fireball');
  const html = gemLoadoutView(state);
  closeGemPicker();
  // 仓库砖：只有图标盘 + 颗数角标，没有名称/说明文字行。
  assert.doesNotMatch(html, /gem-inventory-name|gem-inventory-meta|gem-picker-level/);
  assert.match(html, /gem-count-badge[^>]*>×2</);
  // 2×3 小仓库只装被点的火球术：格子里全是 fireball，别的技能一颗不进。
  const picker = html.slice(html.indexOf('gem-picker-float'), html.indexOf('gem-inventory-list'));
  const cellTiles = [...picker.matchAll(/gem-picker-cell[^>]*data-gem-tile="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(cellTiles, ['fireball', 'fireball']);
  assert.equal((picker.match(/gem-picker-cell empty/g) ?? []).length, 4);
  assert.doesNotMatch(picker, /faster-casting|pob-haste/);
});

import {readFileSync} from 'node:fs';
test('技能页已删：技能仓库并入仓库技能页签（目录已删），左纸娃娃孔位模式', () => {
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /renderSkills|技能典籍|data-view="skills"/);
  assert.match(app, /\['skills','技能'\]/);
  assert.match(app, /stash-skill-panel">\$\{gemWarehouseView\(state\)\}<\/div>/);
  assert.doesNotMatch(app, /renderSkillTiles|gem-preview|codex-search|codex-category/);
  assert.match(app, /dollMode:stashTab==='skills'\?'skill':'bag'/);
  assert.doesNotMatch(app, /gem-quality-bar|qualityMode|quality-mode|supportManaNames/);
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.stash-tabs\{grid-template-columns:repeat\(4,1fr\)\}/);
  assert.match(css, /\.stash-skill-panel\{[^}]*overflow-y:auto/);
  assert.doesNotMatch(css, /skilllayout-page|gem-quality-bar|gem-socket-layout|gem-doll-column/);
});

test('skill doll reuses bag doll visuals: rarity border, slot glyph, flask row, no text labels', () => {
  const state = newState();
  state.equipment.body = {id: 'b', name: '胸甲', rarity: 'rare', sockets: createSocketLayout([])};
  const html = gemLoadoutView(state, {flaskRow: '<section class="flask-panel">FLASKS</section>', icon: name => `<svg data-icon="${name}"></svg>`});
  assert.match(html, /class="doll-item rare gem-doll-item"/);
  assert.match(html, /class="doll-empty"[^>]*><svg data-icon="sword">/);
  assert.match(html, /FLASKS/);
  assert.doesNotMatch(html, /无插槽|gem-doll-nosocket|gem-doll-link|gem-doll-empty/);
});
