import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS} from '../src/core/data.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equipmentSlotOrder} from '../src/skills/gem-loadout.mjs';
import {gemLoadoutView} from '../src/ui/gem-loadout-view.mjs';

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
  assert.match(html, /3连/);
  assert.equal((html.match(/gem-link-bar/g) ?? []).length, 2);
  assert.match(html, /title="火球术 Lv\.7 · 品质 12%（点击卸下）"/);
  assert.match(html, /title="快速施放辅助 Lv\.4 · 品质 3%（点击卸下）"/);
  assert.match(html, /title="迅捷 Lv\.9 · 品质 20%（点击卸下）"/);
  assert.match(html, /仓库 · 1/);
  assert.match(html, /暴风之盾/);
  assert.match(html, /data-action="gem-unsocket" data-id="gem-1"/);
  assert.match(html, /data-slot="weapon" data-index="3" data-color="红" data-action="gem-pick-socket"/);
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
  assert.ok(html.includes('&lt;script&gt;alert(&quot;socket&quot;)&lt;/script&gt;'));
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
