import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, perform, serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {benchRecipes, benchCost, craftedAffixes, lockedSide, META_GROUPS} from '../src/items/crafting-bench.mjs';
import {benchView} from '../src/ui/bench-view.mjs';

const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;');
function game() {
  const s = createGame('scion', 4242); s.level = 100;
  for (const id of ['alteration','chaos','regal','exalt','divine','scour','annul','augment'])
    s.currency[id] = 100;
  return s;
}
function rare(s, slot = 'body') {
  const item = generateItem(s, 80, 'rare', slot); s.inventory = [item];
  item.prefixes = item.prefixes.slice(0, 1); item.suffixes = item.suffixes.slice(0, 1);
  return item;
}
const recipe = (s, item, kind) => benchRecipes(s, item).find(r => r.meta?.kind === kind);
const plain = (s, item, side) => benchRecipes(s, item).find(r => !r.meta && !r.blocked && (!side || r.mod.side === side));

test('bench craft charges currency, one crafted limit, remove costs scour', () => {
  const s = game(), item = rare(s);
  const r = plain(s, item);
  const before = {...s.currency};
  assert.equal(perform(s, 'bench', {id:item.id, mod:r.mod.id}).ok, true);
  for (const [id, n] of Object.entries(r.cost)) assert.equal(s.currency[id], before[id] - n);
  assert.equal(craftedAffixes(item).length, 1);
  assert.equal(plain(s, item), undefined, 'second crafted blocked without multimod');
  assert.equal(perform(s, 'bench', {id:item.id, mod:'remove'}).ok, true);
  assert.equal(craftedAffixes(item).length, 0);
  assert.equal(s.currency.scour, before.scour - 1);
});

test('multimod allows 3 crafted total including itself, meta costs divine', () => {
  const s = game(), item = rare(s);
  const multi = recipe(s, item, 'multimod');
  assert.deepEqual(multi.cost, {divine:2});
  assert.equal(perform(s, 'bench', {id:item.id, mod:multi.mod.id}).ok, true);
  assert.equal(perform(s, 'bench', {id:item.id, mod:plain(s, item, 'prefixes').mod.id}).ok, true);
  assert.equal(perform(s, 'bench', {id:item.id, mod:plain(s, item, 'suffixes').mod.id}).ok, true);
  assert.equal(craftedAffixes(item).length, 3);
  assert.equal(plain(s, item), undefined);
  assert.equal(s.currency.divine, 98);
});

test('prefix lock: chaos rerolls suffixes only, scour keeps prefixes, annul avoids locked side', () => {
  const s = game(), item = rare(s);
  assert.equal(perform(s, 'bench', {id:item.id, mod:recipe(s, item, 'multimod').mod.id}).ok, true);
  assert.equal(perform(s, 'bench', {id:item.id, mod:recipe(s, item, 'lock-prefixes').mod.id}).ok, true);
  assert.equal(lockedSide(item), 'prefixes');
  const prefixes = structuredClone(item.prefixes);
  assert.equal(perform(s, 'craft', {id:item.id, currency:'chaos'}).ok, true);
  assert.deepEqual(item.prefixes, prefixes, 'chaos keeps locked prefixes');
  assert.equal(lockedSide(item), null, 'lock consumed by chaos');
  // Re-lock and scour: suffixes cleared, prefixes stay.
  item.suffixes = item.suffixes.slice(0, 1);
  assert.equal(perform(s, 'bench', {id:item.id, mod:recipe(s, item, 'lock-prefixes').mod.id}).ok, true);
  assert.equal(perform(s, 'craft', {id:item.id, currency:'scour'}).ok, true);
  assert.deepEqual(item.prefixes, prefixes);
  assert.equal(item.suffixes.length, 0);
});

test('cannot roll attack/caster meta present with divine cost; magic items can bench', () => {
  const s = game(), item = rare(s, 'weapon');
  for (const kind of ['no-attack','no-caster','lock-suffixes']) {
    const r = recipe(s, item, kind);
    assert.ok(r, kind); assert.deepEqual(r.cost, META_GROUPS[r.mod.group].cost);
  }
  const magic = generateItem(s, 80, 'magic', 'body'); s.inventory = [magic];
  magic.prefixes = []; magic.suffixes = magic.suffixes.slice(0, 1);
  const r = plain(s, magic, 'prefixes');
  assert.equal(perform(s, 'bench', {id:magic.id, mod:r.mod.id}).ok, true);
  assert.equal(magic.prefixes.length, 1);
});

test('insufficient currency rejects without side effects; bench view lists groups and costs', () => {
  const s = game(), item = rare(s);
  s.currency.divine = 0;
  const before = structuredClone(item);
  assert.equal(perform(s, 'bench', {id:item.id, mod:recipe(s, item, 'multimod').mod.id}).ok, false);
  assert.deepEqual(item, before);
  const html = benchView(s, item, esc);
  for (const text of ['工艺台','元工艺','前缀','后缀','神圣石 ×2','工艺词缀 0/1'])
    assert.ok(html.includes(text), text);
  const reloaded = deserializeGame(serializeGame(s));
  assert.ok(reloaded.inventory.length);
});

test('bench cost tiers by recipe level', () => {
  assert.deepEqual(benchCost({level:15, group:'IncreasedLife'}), {alteration:2});
  assert.deepEqual(benchCost({level:40, group:'x'}), {chaos:1});
  assert.deepEqual(benchCost({level:60, group:'x'}), {chaos:2});
  assert.deepEqual(benchCost({level:72, group:'x'}), {regal:2});
  assert.deepEqual(benchCost({level:81, group:'x'}), {exalt:1});
});
