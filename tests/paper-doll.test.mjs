import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {paperDollHtml} from '../src/ui/paper-doll.mjs';
import {SLOTS} from '../src/core/data.mjs';

// Bag page and skill page share one paper-doll component/layout
// (2026-12-29 user定版: 技能界面纸娃娃直接复用行囊).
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

test('wardrobe and gem loadout both render through paperDollHtml', () => {
  const wardrobe = readFileSync(new URL('../src/items/wardrobe.mjs', import.meta.url), 'utf8');
  const loadout = readFileSync(new URL('../src/ui/gem-loadout-view.mjs', import.meta.url), 'utf8');
  assert.match(wardrobe, /import \{paperDollHtml\} from '\.\.\/ui\/paper-doll\.mjs'/);
  assert.match(wardrobe, /return paperDollHtml\(SLOTS,/);
  assert.match(loadout, /import \{paperDollHtml\} from '\.\/paper-doll\.mjs'/);
  assert.match(loadout, /paperDollHtml\(SLOTS, \(\{id\}\) => renderDollSlot\(state, id, icon\)/);
  // Neither page hand-rolls doll-slot markup any more.
  assert.doesNotMatch(wardrobe, /class="doll-slot/);
  assert.doesNotMatch(loadout, /class="doll-slot/);
});
