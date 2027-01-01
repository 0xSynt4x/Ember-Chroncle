import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, perform, wearRequirementStats,
  serializeGame, deserializeGame, estimateOffline, advanceGame}
  from '../src/core/engine.mjs';
import {CharacterStore, characterSummary} from '../src/core/character-store.mjs';
import {createBagLayout, settleItem} from '../src/items/grid-layout.mjs';
import {parseLootFilter, filterDecision} from '../src/items/loot-filter.mjs';
import {pickDropBase} from '../src/items/item-bases.mjs';
import {pobUniquesForSlot} from '../src/items/pob-uniques.mjs';
import {pickUniqueByTier} from '../src/items/unique-tiers.mjs';

test('panel cache: repeated getStats identical, in-place mutations invalidate', () => {
  const s = createGame('witch', 4242);
  const first = getStats(s);
  assert.equal(getStats(s), first, 'unchanged state reuses the panel');
  s.level += 5;
  const leveled = getStats(s);
  assert.notEqual(leveled, first);
  assert.ok(leveled.maxHp > first.maxHp);
  // In-place equipment mutation must not serve a stale panel.
  const weapon = s.equipment.weapon;
  weapon.quality = 20;
  assert.notEqual(getStats(s), leveled);
  // Mine detonate threshold is part of the fingerprint.
  const before = getStats(s);
  s.mineDetonateThreshold = (s.mineDetonateThreshold || 1) + 1;
  assert.notEqual(getStats(s), before);
});

test('panel cache: perform invalidates, advance cache/no-cache agree', () => {
  const a = createGame('duelist', 99), b = structuredClone(a);
  a.running = b.running = true;
  advanceGame(a, 30);
  advanceGame(b, 30, {statsCache: false});
  assert.equal(a.kills, b.kills);
  assert.equal(a.seed, b.seed);
  assert.deepEqual(a.inventory.map(i => i.id), b.inventory.map(i => i.id));
  const s = createGame('ranger', 7);
  const stats = getStats(s);
  const item = generateItem(s, 1, 'rare', 'boots');
  s.inventory.push(item);
  assert.equal(perform(s, 'equip', {id: item.id}).ok, true);
  assert.notEqual(getStats(s), stats);
});

test('requirement panel cache: stable per slot, follows attribute changes', () => {
  const s = createGame('duelist', 31);
  s.level = 40;
  const weapon = wearRequirementStats(s, 'weapon', false);
  assert.equal(wearRequirementStats(s, 'weapon', false), weapon);
  assert.notEqual(wearRequirementStats(s, 'body', false), weapon);
  s.level = 41;
  assert.notEqual(wearRequirementStats(s, 'weapon', false), weapon);
});

test('bag and stash moves preserve verified panel and requirement caches', () => {
  const s=createGame('witch',32);
  const item=generateItem(s,1,'normal','boots');
  s.inventory.push(item);settleItem(s,'bag',item);
  const panel=getStats(s),requirement=wearRequirementStats(s,'boots');
  for(const [type,payload] of [
    ['stash-put',{id:item.id}],
    ['stash-take',{id:item.id}],
    ['grid-move',{id:item.id,container:'stash',page:1,x:0,y:0}],
  ]){
    const result=perform(s,type,payload);assert.ok(result.ok,result.message);
    assert.equal(getStats(s),panel,type+' keeps the character panel');
    assert.equal(wearRequirementStats(s,'boots'),requirement,
      type+' keeps the emptied-slot requirement panel');
  }
  // Holding/placing gear mutates its table in place; a verified cache
  // must still observe the content change after an inventory action.
  s.equipment.weapon.quality=20;
  assert.notEqual(getStats(s),panel);
});

test('batch bag layout settles identically to settleItem, incl. release', () => {
  const make = () => {
    const s = createGame('ranger', 123);
    for (let i = 0; i < 30; i++) {
      const item = generateItem(s, 20, 'rare');
      s.inventory.push(item); settleItem(s, 'bag', item);
    }
    return s;
  };
  const a = make(), b = structuredClone(a);
  // Same generated drops into both bags.
  const dropsA = [], dropsB = [];
  for (let i = 0; i < 40; i++) {
    const item = generateItem(a, 20, 'rare');
    dropsA.push(item); dropsB.push(structuredClone(item));
  }
  const layout = createBagLayout(b);
  for (let i = 0; i < dropsA.length; i++) {
    a.inventory.push(dropsA[i]); settleItem(a, 'bag', dropsA[i]);
    b.inventory.push(dropsB[i]); layout.settle(dropsB[i]);
    assert.deepEqual(dropsB[i].pos, dropsA[i].pos, `drop ${i} position`);
  }
  // Replacement: release a middle item, settle a new one in both.
  const oldA = a.inventory[5], oldB = b.inventory[5];
  a.inventory.splice(5, 1); b.inventory.splice(5, 1);
  const newA = generateItem(a, 20, 'rare'), newB = structuredClone(newA);
  a.inventory.push(newA); settleItem(a, 'bag', newA);
  b.inventory.push(newB); layout.release(oldB); layout.settle(newB);
  assert.deepEqual(newB.pos, newA.pos);
  assert.ok(oldA.pos);
  // A valid existing position is kept (settleItem caliber), settling
  // twice does not count the item against itself, and a repeated
  // release cannot free another item's cells.
  const empty = createGame('ranger', 321);
  const emptyLayout = createBagLayout(empty);
  const kept = generateItem(empty, 20, 'rare', 'ring1');
  kept.pos = {page: 3, x: 5, y: 4};
  empty.inventory.push(kept);
  assert.deepEqual(emptyLayout.settle(kept), kept.pos);
  assert.deepEqual(emptyLayout.settle(kept), kept.pos);
  emptyLayout.release(kept); emptyLayout.release(kept);
  const refill = generateItem(empty, 20, 'rare', 'ring1');
  refill.pos = {...kept.pos};
  empty.inventory.push(refill);
  assert.deepEqual(emptyLayout.settle(refill), kept.pos);
});

test('generation caches preserve pools and picks', () => {
  const pool = pobUniquesForSlot('body', 100);
  assert.equal(pobUniquesForSlot('body', 100), pool);
  assert.ok(Object.isFrozen(pool));
  const rolls = [0.1, 0.5, 0.9, 0.01, 0.99];
  for (const r of rolls) {
    let calls = 0;
    const picked = pickUniqueByTier(pool, () => rolls[calls++ % rolls.length]);
    assert.ok(pool.includes(picked));
  }
  const seq = () => { let i = 0; return () => [0.2, 0.7, 0.4][i++ % 3]; };
  assert.equal(pickDropBase('weapon', 'sword', 60, seq()),
    pickDropBase('weapon', 'sword', 60, seq()));
  assert.equal(pickDropBase('ring1', undefined, 10, seq()),
    pickDropBase('ring1', undefined, 10, seq()));
});

test('filter parse cache and compiled decision keep semantics', () => {
  const text = 'Hide\n Rarity <= Magic\n Class "Belts"\nShow\n Rarity Unique\n';
  const parsed = parseLootFilter(text);
  assert.equal(parseLootFilter(text), parsed, 'same text parses once');
  const s = createGame('witch', 5);
  const belt = generateItem(s, 10, 'magic', 'belt');
  assert.equal(filterDecision(parsed, belt, {areaLevel: 10}), 'sell');
  const body = generateItem(s, 10, 'rare', 'body');
  assert.equal(filterDecision(parsed, body, {areaLevel: 10}), null);
});

function fakeStorage() {
  const map = new Map();
  return {getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)), map};
}

test('save slimming: roster stores shared once, load restores everything', () => {
  const storage = fakeStorage();
  const store = new CharacterStore(storage);
  const s = createGame('witch', 2024);
  const id = store.create(s, '瘦身');
  for (let i = 0; i < 24; i++) s.stash.push(generateItem(s, 30, 'rare'));
  s.inventory.push(generateItem(s, 30, 'rare'));
  s.currency.chaos = 7;
  store.save(id, s);
  const roster = JSON.parse(storage.map.get('ember-chronicle-characters-v2'));
  const characterSave = JSON.parse(roster.characters[0].save);
  assert.equal(characterSave.stash, undefined, 'no stash copy in character save');
  assert.equal(characterSave.currency, undefined);
  assert.equal(characterSave.sharedGemInstances, undefined);
  assert.equal(roster.sharedStash.length, 24);
  assert.equal(roster.sharedCurrency.chaos, 7);
  assert.ok(characterSummary(roster.characters[0]), 'summary cached');
  const loaded = new CharacterStore(storage).load(id);
  assert.equal(loaded.stash.length, 24);
  assert.equal(loaded.currency.chaos, 7);
  assert.equal(loaded.inventory.length, s.inventory.length);
  // Exported save stays full.
  const exported = JSON.parse(serializeGame(loaded));
  assert.equal(exported.stash.length, 24);
  assert.deepEqual(exported.currency, {chaos: 7}, 'currency written sparse');
  const roundTrip = deserializeGame(serializeGame(loaded));
  assert.equal(roundTrip.currency.chaos, 7);
  assert.equal(roundTrip.currency.exalt, 0, 'sparse currency refills zeros');
});

test('save slimming: corrupt shared stash is rejected, not whitewashed', () => {
  const storage = fakeStorage();
  const store = new CharacterStore(storage);
  const s = createGame('ranger', 88);
  const id = store.create(s, '校验');
  const bad = generateItem(s, 30, 'rare');
  bad.level = 999;
  s.stash.push(bad);
  assert.throws(() => store.save(id, s));
  // Collision between bag and stash ids is rejected too.
  const storage2 = fakeStorage();
  const store2 = new CharacterStore(storage2);
  const s2 = createGame('ranger', 89);
  const id2 = store2.create(s2, '撞号');
  const item = generateItem(s2, 30, 'rare');
  s2.inventory.push(item);
  s2.stash.push(structuredClone(item));
  store2.save(id2, s2);
  assert.notEqual(s2.stash[0].id, s2.inventory[0].id,
    'collision repaired to a unique id before persisting');
});

test('filter text stored once when selected from the library', () => {
  const s = createGame('witch', 66);
  const text = 'Hide\n Rarity Normal\n'.repeat(50);
  s.lootFilterLibrary = [{id: 'f1', name: '我的', text, copyOf: null}];
  s.lootFilter = {enabled: true, text, preset: null, copyOf: null,
    customId: 'f1', name: '我的', parsed: parseLootFilter(text)};
  const save = serializeGame(s);
  assert.equal(save.split('Rarity Normal').length - 1, 50,
    'library copy only, not doubled');
  const loaded = deserializeGame(save);
  assert.equal(loaded.lootFilter.text, text);
  assert.equal(loaded.lootFilter.enabled, true);
});

test('offline settlement deterministic with batch loot path', () => {
  const make = () => {
    const s = createGame('witch', 777);
    s.running = true; s.level = 25; s.zoneId = 4;
    // Nearly full bag exercises replacement/protected accounting.
    for (let i = 0; i < 190; i++) {
      const item = generateItem(s, 20, 'rare');
      item.drop = true;
      s.inventory.push(item); settleItem(s, 'bag', item);
    }
    s.inventory[0].protected = true;
    return s;
  };
  const a = make(), b = structuredClone(a);
  const ra = estimateOffline(a, 3600);
  const rb = estimateOffline(b, 3600);
  assert.deepEqual(ra, rb);
  assert.deepEqual(a.inventory.map(i => [i.id, i.pos]),
    b.inventory.map(i => [i.id, i.pos]));
  assert.deepEqual(a.currency, b.currency);
  assert.deepEqual(a.lootStats, b.lootStats);
  assert.equal(a.seed, b.seed);
  assert.equal(a.sequence, b.sequence);
});
