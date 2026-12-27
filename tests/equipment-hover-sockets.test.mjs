// Equipment hover card (user feedback 2026-12-28): sockets drawn
// graphically (colours, link bars, socketed gems) with no socket-count
// text; unique cards carry no duplicate English-name line and no
// drop-level card. Legend catalogue hover follows the same rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, perform} from '../src/core/engine.mjs';
import {itemDetail} from '../src/items/wardrobe.mjs';
import {legendChoices} from '../src/items/legends.mjs';
import {legendDetails} from '../src/ui/hunt-view.mjs';

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

test('hover card draws sockets and links graphically, no socket-count text', () => {
  const s = createGame('ranger', 3);
  const bow = s.equipment.weapon;
  assert.deepEqual(bow.sockets.linkGroups, [[0, 1]]);
  const html = itemDetail(s, bow, null, esc).html;
  assert.ok(html.includes('gem-board socket-board-hover'), 'socket board drawn');
  assert.equal((html.match(/gem-socket gem-socket-/g) ?? []).length, 2, 'two socket discs');
  assert.ok(html.includes('gem-link-bar gem-link-h'), 'link bar drawn');
  assert.ok(html.includes('gem-disc'), 'socketed gem drawn');
  assert.ok(html.includes('title="分裂箭 Lv.1"'), 'socketed gem named on its disc');
  assert.ok(!/\d+\s*孔/.test(html), 'no socket-count text');
  assert.ok(!html.includes('绿—红') && !html.includes('绿—绿'), 'no colour-chain text');
  assert.ok(!html.includes('插槽 0/'), 'no empty-socket text');
});

test('unique hover card has no English-name line and no drop-level card', () => {
  const s = createGame('witch', 7291);
  s.level = 84;
  s.highestZone = 11;
  s.bosses[11] = 48;
  s.bossKills = 48;
  s.kills = 480;
  s.zoneKills[11] = 480;
  s.currency.ancient = 1;
  const def = legendChoices('helmet', 80).find(choice => choice.english === 'Goldrim');
  assert.ok(def);
  const result = perform(s, 'legend', {slot: 'helmet', uniqueId: def.id});
  assert.ok(result.ok, result.message);
  const html = itemDetail(s, result.item, 'helmet', esc).html;
  assert.ok(html.includes(def.name), 'Chinese unique name shown');
  assert.ok(!html.includes('Goldrim'), 'no duplicate English name');
  assert.ok(!html.includes('掉落物等'), 'no drop-level card');
  assert.ok(!html.includes('常规掉落'), 'no drop-pool card text');
  assert.ok(!html.includes('legend-rule'), 'drop card removed entirely');
  // Legend catalogue hover follows the same rule.
  const tip = legendDetails(def);
  assert.ok(!tip.includes('Goldrim'), 'catalogue hover: no English name');
  assert.ok(!tip.includes('掉落物等'), 'catalogue hover: no drop level');
});
