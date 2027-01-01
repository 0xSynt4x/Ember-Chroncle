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
  assert.match(detail, /aria-label="插槽：燃烧箭矢 等级\d+、/, 'socketed gem named in board label');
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
  assert.match(css, /:is\(\.grid-item,\.doll-item,\.item-card\.loot\):is\(:hover,:focus-visible,\.sockets-revealed\) \.socket-overlay\{opacity:1\}/,
    'shown on hover/focus only');
});

// PoE-style nested hover (user定版 2026-12-29, repeated): bag/craft
// hovering a socketed gem shows the gem card, skill page hovering the
// equipment shows the equipment card; one paper doll + one hover logic
// for all three pages, card never pinned, leaving hides immediately.
test('socketed gem in overlay is the gem-card hover trigger', () => {
  const s = createGame('ranger', 3);
  const bow = s.equipment.weapon;
  const cell = gridCell(s, bow, esc, undefined, {x: 0, y: 0, page: 0});
  const overlay = cell.slice(cell.indexOf('socket-overlay'), cell.indexOf('</button>'));
  assert.match(overlay, /data-gem-tile="[^"]+" data-gem-instance="[^"]+"/,
    'filled overlay socket carries gem hover attrs');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /:is\(:hover,:focus-visible,\.sockets-revealed\) \.socket-overlay \.gem-socket\{pointer-events:auto\}/,
    'overlay sockets take pointer while shown (filled pick up, empty drop target)');
  // Detail board stays read-only: no nested gem trigger inside a card.
  const detail = itemDetail(s, bow, null, esc, {detail: true}).html;
  assert.ok(!detail.includes('data-gem-tile'), 'detail board has no gem hover trigger');
});

test('skill doll equipment carries equipment hover, no shadowing text tip', async () => {
  const {equipmentPaperDollHtml} = await import('../src/ui/paper-doll.mjs');
  const {SLOTS} = await import('../src/core/data.mjs');
  const s = createGame('ranger', 3);
  const html = equipmentPaperDollHtml(s, {slots: SLOTS, icon: () => '', mode: 'skill'});
  assert.match(html, /gem-doll-item" data-drag-id="[^"]+" data-hover-item data-id="[^"]+"/,
    'skill equipment is equipment-card trigger');
  assert.match(html, /data-action="gem-unsocket"[^>]*data-gem-tile="[^"]+" data-gem-instance="[^"]+"/,
    'socketed gem button is gem-card trigger');
  assert.ok(!/data-equipment-slot="weapon" data-tip/.test(html),
    'equipped slot has no text tip shadowing the cards');
  const hover = readFileSync(new URL('../src/ui/equipment-hover.mjs', import.meta.url), 'utf8');
  assert.match(hover, /trigger&&trigger!==current\)show\(trigger,false\)/,
    'nested trigger change swaps card');
  assert.match(hover, /relatedTarget\?\.closest\?\.\(selector\)\)return;/,
    'pointerout into another trigger does not hide');
});

test('unique hover card has no English-name line and no drop-level card', () => {
  const s = createGame('witch', 7291);
  s.level = 84;
  s.highestZone = 11;
  s.bosses[s.bosses.length-1] = 48;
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

test('socket layout follows item footprint: 1-wide stacks vertically', async () => {
  const {socketPositions, socketBoardHtml} = await import('../src/ui/socket-board.mjs');
  const item = (baseId, count) => ({baseId, sockets: {
    colors: Array(count).fill('红'), gemIds: Array(count).fill(null),
    linkGroups: [Array.from({length: count}, (_, i) => i)]}});
  const dagger = 'Metadata/Items/Weapons/OneHandWeapons/Daggers/Dagger1';
  const wand = 'Metadata/Items/Weapons/OneHandWeapons/Wands/Wand1';
  const body = 'pob/body/Plate Vest';
  const helmet = 'Metadata/Items/Armours/Helmets/HelmetStr1';
  const bow = 'Metadata/Items/Weapons/TwoHandWeapons/Bows/Bow1';
  // 1x3 dagger/wand: three sockets in one vertical column.
  assert.deepEqual(socketPositions(item(dagger, 3), 3), [[0, 0], [0, 1], [0, 2]]);
  assert.deepEqual(socketPositions(item(wand, 3), 3), [[0, 0], [0, 1], [0, 2]]);
  assert.deepEqual(socketPositions(item(dagger, 2), 2), [[0, 0], [0, 1]]);
  // 2x3 body / 2x3 bow: six sockets, two-column snake.
  const six = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 2], [1, 2]];
  assert.deepEqual(socketPositions(item(body, 6), 6), six);
  assert.deepEqual(socketPositions(item(bow, 6), 6), six);
  // 2x2 helmet: four sockets.
  assert.deepEqual(socketPositions(item(helmet, 4), 4), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  // Board html: dagger board is 1 col x 3 rows, links vertical only.
  const s = createGame('ranger', 3);
  const html = socketBoardHtml(s, item(dagger, 3));
  assert.match(html, /--rows:3;--cols:1;/);
  assert.equal((html.match(/gem-link-v/g) ?? []).length, 2, 'vertical link bars');
  assert.ok(!html.includes('gem-link-h'), 'no horizontal link bars on 1-wide item');
  const bodyHtml = socketBoardHtml(s, item(body, 6));
  assert.match(bodyHtml, /--rows:3;--cols:2;/);
});

// PoE-style socket visibility (user定版 2026-12-29): sockets/gems hidden
// normally on all three paper dolls, hover reveals, Alt shows all.
test('sockets hidden normally, hover reveals, Alt shows all equipment', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  assert.match(css, /\.gem-doll-item \.socket-board-interactive\{opacity:0;pointer-events:none/,
    'skill board hidden and inert by default');
  assert.match(css, /\.gem-doll-item:is\(:hover,:focus-within,\.sockets-revealed\) \.socket-board-interactive,body\.show-sockets \.gem-doll-item \.socket-board-interactive,body\.gem-dragging \.gem-doll-item \.socket-board-interactive\{opacity:1;pointer-events:auto\}/,
    'skill board shown on hover/focus, touch reveal, Alt or gem drag');
  assert.match(css, /body\.show-sockets \.socket-overlay\{opacity:1\}/,
    'Alt shows bag/craft/grid overlays');
  assert.match(css, /body\.show-sockets \.socket-overlay \.gem-socket\{pointer-events:auto;visibility:visible\}/,
    'Alt-shown gems still hoverable');
  assert.match(app, /event\.key!=='Alt'\)return;[\s\S]{0,300}event\.preventDefault\(\);syncDragMarks\(\);document\.body\.classList\.add\('show-sockets'\)/,
    'Alt keydown shows sockets');
  assert.match(app, /closest\?\.\('input,select,textarea,\[contenteditable\]'\)\|\|\$\('#modal'\)\.open/,
    'Alt guarded in inputs and modal');
  assert.match(app, /keyup[\s\S]{0,120}classList\.remove\('show-sockets'\)/,
    'Alt keyup hides sockets');
  assert.match(app, /addEventListener\('blur',\(\)=>document\.body\.classList\.remove\('show-sockets'\)\)/,
    'window blur hides sockets');
});

// PoE vendor shortcut (user定版 2026-12-29 + audit UI group): Ctrl+click
// sells directly, but only on release over the same cell, only while
// the shop is visible on the inventory page; drag-away/Esc cancels and
// failure reports once (shop panel, no toast on top).
test('shop Ctrl+click sells on release, inventory-page shop only', () => {
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /const shopVisible=\(\)=>view==='shop'&&!!document\.querySelector\('\.shop-page'\)/,
    'shop visible means shop page + panel in DOM');
  assert.match(app, /const ctrlSell=shopVisible\(\)&&shopTab==='sell'&&\(e\.ctrlKey\|\|e\.metaKey\)/,
    'press only arms the sale');
  assert.match(app, /if\(view!=='shop'\)resetShop\(\);/,
    'leaving shop clears shop residual');
  assert.match(app, /d\.ctrlSell=false; \/\/ dragged away: sale cancelled/,
    'dragging away cancels into a normal drag');
  assert.match(app, /e\.key==='Escape'&&\(heldState\|\|dragState\?\.active\|\|dragState\?\.ctrlSell\|\|dragState\?\.ctrlTransfer\)\)\{[\s\S]{0,160}cancelHeld\(\);/,
    'Esc cancels the armed sale');
  const release = app.slice(app.indexOf('if(d.ctrlSell||d.ctrlTransfer){'));
  assert.match(release, /onCell&&\(e\.ctrlKey\|\|e\.metaKey\)&&d\.ctrlSell&&shopVisible\(\)/,
    'release on the same cell with modifier held sells');
  assert.match(release, /toggleStage\(d\.id,d\.kind\)/,
    'release stages into the sell window (accept sells, cancel returns)');
  assert.ok(!/shiftKey[\s\S]{0,80}shop-sell/.test(app), 'Shift does not sell');
});

// Audit UI group: touch skill board, empty-socket/empty-slot text tips,
// keyboard focus parity, Esc same-cell suppression, drag visibility.
test('touch reveal, keyboard focus and no empty text tips on skill doll', async () => {
  const {equipmentPaperDollHtml} = await import('../src/ui/paper-doll.mjs');
  const {socketBoardHtml} = await import('../src/ui/socket-board.mjs');
  const {SLOTS} = await import('../src/core/data.mjs');
  const s = createGame('ranger', 3);
  const html = equipmentPaperDollHtml(s, {slots: SLOTS, icon: () => '', mode: 'skill', revealedSlot: 'weapon'});
  assert.match(html, /gem-doll-item sockets-revealed" data-drag-id="[^"]+" data-hover-item[^>]*tabindex="0"/,
    'skill equipment focusable and touch-revealed board class');
  assert.ok(!html.includes('data-tip'), 'no text tip anywhere on skill doll (empty slots included)');
  assert.match(html, /role="img" aria-label="[^"]+ · 未装备"/, 'empty slot labelled, not tipped');
  const bow = {...s.equipment.weapon, sockets: {colors: ['红'], gemIds: [null], linkGroups: [[0]]}};
  const board = socketBoardHtml(s, bow, {mode: 'interactive', slot: 'weapon', slotName: '武器', focusedGemId: 'gem-x'});
  assert.match(board, /data-action="gem-socket" data-id="gem-x" aria-label=/,
    'selected-gem empty socket keeps its action');
  assert.ok(!board.includes('data-tip'), 'selected-gem empty socket: equipment card, no text tip');
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /view!=='inventory'\|\|stashTab!=='skills'\)return;/, 'skill doll touch toggle scoped to stash skill tab');
  assert.match(app, /touchSocketSlot=touchSocketSlot===slot\?null:slot;/, 'tap equipment toggles board');
  assert.match(app, /revealedSlot:touchSocketSlot/, 'revealed board survives re-render');
  const hover = readFileSync(new URL('../src/ui/equipment-hover.mjs', import.meta.url), 'utf8');
  assert.match(hover, /closest\?\.\('\.gem-socket\.empty'\)[\s\S]{0,200}show\(equipment,true\)/,
    'empty socket focus shows equipment card');
  assert.match(hover, /suppressed=current;suppressedKey=triggerKey\(current\);return hide\(\);/,
    'Esc suppresses same-cell re-pop');
  assert.match(hover, /altBlocked/, 'Alt advanced view guarded in inputs/modal');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /body\.item-dragging:not\(\.gem-dragging\) \.gem-doll-item \.socket-board-interactive\{opacity:0;pointer-events:none\}/,
    'item drag hides skill board like the overlay');
  assert.match(css, /body\.item-dragging[\s\S]{0,220}\.socket-overlay \.gem-socket,[\s\S]{0,160}pointer-events:none\}/,
    'invisible overlay gem takes no pointer while dragging');
  const docs = readFileSync(new URL('../docs/边界.md', import.meta.url), 'utf8');
  assert.match(docs, /嵌套悬停定版/, 'nested hover定版 recorded');
  assert.match(docs, /旧存档兼容不做.*2026-12-29 用户拍板/, 'old-save compatibility decision recorded');
});

test('empty-state card class never collides with empty sockets', async () => {
  const {socketBoardHtml} = await import('../src/ui/socket-board.mjs');
  // Regression (2026-12-30 user report): a bare `.empty{...padding...}`
  // empty-state card rule matched `.gem-socket.empty`, inflating empty
  // sockets into dashed rectangles and hiding the coloured rings.
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.ok(!/(^|[},])\s*\.empty\s*[{,]/.test(css), 'no bare .empty selector');
  assert.ok(!/\.muted,\.empty\{/.test(css), 'muted colour not paired with bare .empty');
  assert.match(css, /\.empty-state\{border:1px dashed/, 'empty-state card keeps its style');
  const s = createGame('ranger', 3);
  const bow = {...s.equipment.weapon,
    sockets: {colors: ['绿', '红', '蓝'], gemIds: [null, null, null], linkGroups: [[0, 1, 2]]}};
  const board = socketBoardHtml(s, bow, {mode: 'overlay'});
  assert.equal((board.match(/gem-socket gem-socket-\w+ empty/g) ?? []).length, 3,
    'empty sockets keep the empty state class');
  assert.equal((board.match(/gem-link-bar/g) ?? []).length, 2, 'link bars between sockets');
});

// Regression (2026-12-31 user screenshot): a 2x2 circlet showed only
// the two link bars and the empty red socket; the three filled
// sockets were gone. The only per-socket hiding rule is
// .gem-socket.drag-source, keyed by data-drag-gem — duplicates of
// one instance id across sockets all hide together while that gem
// is held. Rendering must dedupe: first socket filled, later
// duplicates visible orphan placeholders that clear on click.
test('duplicate gem reference renders once filled, rest visible and clearable', async () => {
  const {socketBoardHtml} = await import('../src/ui/socket-board.mjs');
  const {unsocketGemInstance} = await import('../src/skills/gem-instances.mjs');
  const s = createGame('ranger', 3);
  const gemId = Object.keys(s.gemInstances)[0];
  assert.ok(gemId, 'starting gem instance exists');
  const helmet = {
    id: 'dup-helmet', baseId: 'pob/helmet/Steel Circlet', slot: 'helmet',
    rarity: 'rare', name: '钢制之冠',
    sockets: {
      colors: ['蓝', '蓝', '蓝', '红'],
      gemIds: [gemId, gemId, gemId, null],
      linkGroups: [[0, 1], [2, 3]],
    },
  };
  s.inventory.push(helmet);
  const board = socketBoardHtml(s, helmet, {mode: 'overlay'});
  assert.equal((board.match(/data-drag-gem=/g) ?? []).length, 1,
    'only the first duplicate socket is a drag source');
  assert.equal((board.match(/gem-socket-orphan/g) ?? []).length, 2,
    'later duplicates render as visible orphan placeholders');
  assert.match(board, /同一宝石被多个插槽重复引用/,
    'duplicate placeholder explains itself');
  assert.equal((board.match(/gem-link-bar/g) ?? []).length, 2,
    'link bars intact');
  assert.match(board, /gem-socket-red empty/, 'empty red socket intact');
  // Clearing a duplicate socket works despite instance validation
  // rejecting duplicates, and keeps the gem in the first socket.
  const cleared = unsocketGemInstance(s, {itemId: 'dup-helmet', socketIndex: 2});
  assert.equal(cleared.ok, true, cleared.message);
  assert.equal(cleared.duplicateCleared, true);
  assert.deepEqual(helmet.sockets.gemIds, [gemId, gemId, null, null]);
  const cleared2 = unsocketGemInstance(s, {itemId: 'dup-helmet', socketIndex: 1});
  assert.equal(cleared2.ok, true, cleared2.message);
  assert.deepEqual(helmet.sockets.gemIds, [gemId, null, null, null]);
  // The ring scales with the board instead of eating the gem's area
  // at small cell sizes; the ring keeps its share of a grid cell.
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.gem-socket\{[^}]*border:calc\(var\(--sock\)\/24\) solid/,
    'socket ring shares the board scale');
});

// Regression (2026-12-31 user report, dropped gear + Alt, hand
// empty): two yellow link bars showed with their sockets gone.
// Link bars must never float without rings: picking a gem up hides
// only the gem disc, the socket ring stays as an empty socket.
test('drag source hides gem disc only, socket ring and bars stay', async () => {
  const {socketBoardHtml} = await import('../src/ui/socket-board.mjs');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.ok(!/\.gem-socket\.drag-source\{visibility:hidden\}/.test(css),
    'socket ring itself is never visibility:hidden');
  assert.match(css, /\.gem-socket\.drag-source \.gem-disc\{visibility:hidden\}/,
    'only the gem disc hides while held');
  const s = createGame('ranger', 3);
  const helmet = {
    id: 'bars-helmet', slot: 'helmet', rarity: 'rare', name: '钢制之冠',
    sockets: {
      colors: ['蓝', '绿', '蓝', '红'],
      gemIds: [null, null, null, null],
      linkGroups: [[0, 1], [2, 3]],
    },
  };
  const board = socketBoardHtml(s, helmet, {mode: 'overlay'});
  assert.equal((board.match(/gem-socket gem-socket-/g) ?? []).length, 4,
    'all four socket rings render under Alt');
  assert.equal((board.match(/gem-link-bar/g) ?? []).length, 2,
    'exactly the two 2+2 link bars render');
});

// Regression (2026-12-31 user report, Alt only, hand empty, dropped
// gear): filled socket rings vanished under Alt leaving link bars
// and the empty socket. Alt itself only toggles the overlay; the
// per-socket hiding came from residual drag marks. With no active
// drag, renders and Alt presses must clear stale .drag-source /
// dragging classes / stray clones, and Alt must force rings visible.
test('stale drag marks cleared when hand empty, Alt forces rings visible', async () => {
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(app, /function syncDragMarks\(\)\{[\s\S]*?if\(dragState\?\.active\)\{markDragSource\(dragState\);return;\}[\s\S]*?querySelectorAll\('\.drag-source'\)[\s\S]*?classList\.remove\('item-dragging','gem-dragging','item-held'\)/,
    'no active drag clears residual drag marks');
  assert.match(app, /syncDragMarks\(\);document\.body\.classList\.add\('show-sockets'\)/,
    'Alt press re-syncs drag marks before revealing sockets');
  assert.ok((app.match(/syncDragMarks\(\);/g) ?? []).length >= 4,
    'renders re-sync drag marks');
  assert.match(css, /body\.show-sockets \.socket-overlay \.gem-socket\{pointer-events:auto;visibility:visible\}/,
    'Alt forces socket rings visible');
});
