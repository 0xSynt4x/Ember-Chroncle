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
  assert.equal((html.match(/class="gem-equipment-slot"/g) ?? []).length, SLOTS.length);
  assert.match(html, /data-color="蓝"/);
  assert.match(html, /data-color="绿"/);
  assert.match(html, /第 1 连组 · 3 孔/);
  assert.match(html, /第 4 连组 · 1 孔/);
  assert.match(html, /火球术[\s\S]*Lv\.7 · 品质 12% · 孔色 \+10%[\s\S]*主动/);
  assert.match(html, /快速施放辅助[\s\S]*辅助[\s\S]*同组兼容技能：火球术/);
  assert.equal(html.match(/class="muted gem-support-targets">([^<]*)<\/div>/)?.[1], '同组兼容技能：火球术');
  assert.match(html, /迅捷[\s\S]*Lv\.9 · 品质 20%[\s\S]*持续/);
  assert.match(html, /技能石仓库 · 1 颗/);
  assert.match(html, /暴风之盾/);
  assert.match(html, /<article class="gem-inventory-instance"[\s\S]*<strong>暴风之盾<\/strong>[\s\S]*gem-role-主动[\s\S]*gem-role-持续/);
  assert.match(html, /data-action="gem-socket" data-slot="weapon" data-index="0" data-id="gem-4"/);
  assert.match(html, /data-action="gem-unsocket" data-slot="weapon" data-index="0" data-id="gem-1"/);
  assert.match(html, /data-action="gem-socket" data-slot="ring2" data-index="0" data-id="gem-4"/);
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
