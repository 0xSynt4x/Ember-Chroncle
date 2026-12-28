import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {paperDollHtml} from '../src/ui/paper-doll.mjs';
import {SLOTS} from '../src/core/data.mjs';

// Bag, skill and craft pages share one paper-doll component/layout
// and one socket renderer (2026-12-29 user定版: 三个页面都有纸娃娃，
// 应该复用一套代码).
test('paperDollHtml renders every slot once with shared slot classes', () => {
  const html = paperDollHtml(SLOTS, ({id}) => ({inner: `<i>${id}</i>`}));
  assert.match(html, /^<div class="paper-doll" aria-label="装备">/);
  assert.equal((html.match(/class="doll-slot slot-/g) ?? []).length, SLOTS.length);
  for (const {id} of SLOTS) assert.match(html, new RegExp(`doll-slot slot-${id}"`));
});

test('paperDollHtml carries per-slot class, attrs and doll class/label', () => {
  const html = paperDollHtml([{id: 'weapon', name: '武器'}],
    () => ({inner: 'x', className: 'gem-doll-slot', attrs: 'data-equipment-slot="weapon"'}),
    {className: 'gem-paper-doll', label: '装备插槽'});
  assert.match(html, /<div class="paper-doll gem-paper-doll" aria-label="装备插槽">/);
  assert.match(html, /<div class="doll-slot slot-weapon gem-doll-slot" data-equipment-slot="weapon">x<\/div>/);
  // Plain-string slot content works too.
  assert.match(paperDollHtml([{id: 'belt', name: '腰带'}], () => 'y'),
    /<div class="doll-slot slot-belt">y<\/div>/);
});

test('bag, skill and craft pages share one paper doll + socket renderer', () => {
  const wardrobe = readFileSync(new URL('../src/items/wardrobe.mjs', import.meta.url), 'utf8');
  const loadout = readFileSync(new URL('../src/ui/gem-loadout-view.mjs', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/app.mjs', import.meta.url), 'utf8');
  // Bag doll (wardrobe, also the craft page left column) and skill doll
  // both go through equipmentPaperDollHtml; craft centre cell reuses
  // equipmentItemCellHtml from the same component.
  assert.match(wardrobe, /equipmentPaperDollHtml\(s,\{slots:SLOTS,[^}]*mode:'bag'/);
  assert.match(loadout, /equipmentPaperDollHtml\(state, \{slots: SLOTS, icon, mode: 'skill'/);
  assert.match(app, /equipmentItemCellHtml\(state,item,\{esc,className:'grid-item craft-center-item'/);
  assert.match(app, /const left=wardrobe\(state,bagFilters\(\),filteredInventoryItems\(\),\{[^}]*hideStash:true\}\)/);
  // No page hand-rolls doll slots or socket markup any more: socket
  // boards/discs/links live only in socket-board.mjs.
  for (const src of [wardrobe, loadout, app]) {
    assert.doesNotMatch(src, /class="doll-slot/);
    assert.doesNotMatch(src, /gem-socket-|gem-link-bar|gem-disc-/);
  }
  assert.doesNotMatch(wardrobe, /function socketOverlayHtml/);
});

test('socket buttons stay square: global button min-height cannot stretch them', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.gem-socket\{[^}]*min-width:0;min-height:0;aspect-ratio:1/);
  // Board size derives from --sockfit/cqw, never from --cell (inside a
  // doll-item container a --cell formula collapses to its floor).
  assert.match(css, /\.gem-board\{--sock:min\(34px,calc\(var\(--sockfit,46\)\*1cqw\)\)/);
  assert.doesNotMatch(css, /\.gem-board\{--sock:min\(34px,calc\(var\(--cell\)/);
});
