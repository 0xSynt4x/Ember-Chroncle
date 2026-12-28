// Equipment sockets, PoE-style (user feedback 2026-12-28): the hover
// card carries attribute text only, no socket board; sockets and links
// overlay the item icon while its cell is hovered (CSS :hover), hidden
// otherwise. The click detail modal keeps the graphical board (colours,
// link bars, socketed gems, no socket-count text). Unique cards carry
// no duplicate English-name line and no drop-level card; legend
// catalogue hover follows the same rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, perform} from '../src/core/engine.mjs';
import {itemDetail, gridCell, bagCard, wardrobe} from '../src/items/wardrobe.mjs';
import {legendChoices} from '../src/items/legends.mjs';
import {legendDetails} from '../src/ui/hunt-view.mjs';

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

test('hover card has no socket board; detail modal keeps it, no socket-count text', () => {
  const s = createGame('ranger', 3);
  const bow = s.equipment.weapon;
  assert.deepEqual(bow.sockets.linkGroups, [[0, 1]]);
  for (const opts of [{}, {advanced: true}]) {
    const html = itemDetail(s, bow, null, esc, opts).html;
    assert.ok(!html.includes('gem-board'), 'hover card: no socket board');
    assert.ok(!html.includes('gem-socket'), 'hover card: no sockets');
    assert.ok(!html.includes('gem-link-bar'), 'hover card: no link bars');
    assert.ok(!/\d+\s*孔/.test(html), 'no socket-count text');
    assert.ok(!html.includes('绿—红') && !html.includes('绿—绿'), 'no colour-chain text');
    assert.ok(!html.includes('插槽 0/'), 'no empty-socket text');
  }
  const detail = itemDetail(s, bow, null, esc, {detail: true}).html;
  assert.ok(detail.includes('gem-board socket-board-hover'), 'detail modal: socket board drawn');
  assert.equal((detail.match(/gem-socket gem-socket-/g) ?? []).length, 2, 'two socket discs');
  assert.ok(detail.includes('gem-link-bar gem-link-h'), 'link bar drawn');
  assert.ok(detail.includes('gem-disc'), 'socketed gem drawn');
  assert.ok(!detail.includes('title='), 'detail board has no native title');
  assert.match(detail, /aria-label="插槽：分裂箭 等级\d+、/, 'socketed gem named in board label');
});

test('bag/stash cell, equipped doll and loot card overlay sockets on the icon', () => {
  const s = createGame('ranger', 3);
  const bow = s.equipment.weapon;
  const cell = gridCell(s, bow, esc, undefined, {x: 0, y: 0, page: 0});
  const overlay = cell.slice(cell.indexOf('socket-overlay'), cell.indexOf('</button>'));
  assert.ok(cell.includes('class="socket-overlay"'), 'grid cell carries overlay');
  assert.equal((overlay.match(/gem-socket gem-socket-/g) ?? []).length, 2, 'two socket discs');
  assert.ok(overlay.includes('gem-link-bar gem-link-h'), 'link bar drawn');
  assert.ok(overlay.includes('gem-disc'), 'socketed gem recognisable');
  assert.ok(!overlay.includes('title='), 'overlay has no native title to fight the tooltip');
  const doll = wardrobe(s, {slot: 'all', rarity: 'all', query: ''}, [],
    {esc, icon: () => '', slotIcon: () => '', hideStash: true});
  assert.ok(doll.includes('doll-item') && doll.includes('socket-overlay'),
    'equipped doll item carries overlay');
  assert.ok(bagCard(s, bow, esc).includes('socket-overlay'), 'loot card carries overlay');
  const socketless = {...bow, sockets: {colors: [], linkGroups: [], gemIds: []}};
  assert.ok(!gridCell(s, socketless, esc, undefined, {x: 0, y: 0, page: 0})
    .includes('socket-overlay'), 'no sockets, no overlay');
});

test('overlay is hidden until the cell is hovered or focused', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.socket-overlay\{[^}]*opacity:0/, 'hidden by default');
  assert.match(css, /:is\(\.grid-item,\.doll-item,\.item-card\.loot\):is\(:hover,:focus-visible\) \.socket-overlay\{opacity:1\}/,
    'shown on hover/focus only');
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
