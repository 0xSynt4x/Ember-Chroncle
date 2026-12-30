import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem} from '../src/core/engine.mjs';
import {CharacterStore, CHARACTER_KEY} from '../src/core/character-store.mjs';
import {ZONES, prevMainlineZone} from '../src/core/data.mjs';

function fakeStorage() {
  const map = new Map();
  return {getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)), map};
}

test('structural save validation rejects corrupt item, charges and currency', () => {
  const storage = fakeStorage();
  const store = new CharacterStore(storage);
  const s = createGame('witch', 11);
  const id = store.create(s, '结构校验');
  const before = storage.map.get(CHARACTER_KEY);

  const badItem = generateItem(s, 30, 'rare');
  badItem.level = 999;
  s.inventory.push(badItem);
  assert.throws(() => store.save(id, s), /装备数据无效/);
  s.inventory.pop();

  s.charges.stacks.frenzy = [10];
  assert.throws(() => store.save(id, s), /三色球记录无效/);
  s.charges.stacks.frenzy = [];

  s.currency.chaos = NaN;
  assert.throws(() => store.save(id, s), /通货/);
  s.currency.chaos = 0;

  assert.equal(storage.map.get(CHARACTER_KEY), before,
    'failed saves never replace the readable roster');
  // Side areas sit after their mainline predecessor: zoneId can be
  // greater than highestZone and must still save.
  const side = ZONES.find(z => z.optional);
  s.zoneId = side.id;
  s.highestZone = prevMainlineZone(side.id);
  store.save(id, s);
});

test('unchanged items skip revalidation, mutated items are fully rechecked', () => {
  const storage = fakeStorage();
  const store = new CharacterStore(storage);
  const s = createGame('ranger', 12);
  const id = store.create(s, '指纹');
  const item = generateItem(s, 40, 'rare');
  s.inventory.push(item);
  store.save(id, s);
  store.save(id, s); // fingerprint cache hit path
  const affix = item.prefixes[0] || item.suffixes[0];
  assert.ok(affix, 'rare item has an affix to mutate');
  const original = affix.values[0];
  affix.values[0] = 999999;
  assert.throws(() => store.save(id, s), /词缀/);
  affix.values[0] = original;
  store.save(id, s);
});

test('roster fragment assembly preserves other characters and shared half', () => {
  const storage = fakeStorage();
  const store = new CharacterStore(storage);
  const a = createGame('witch', 21), b = createGame('ranger', 22);
  const idA = store.create(a, '甲');
  const idB = store.create(b, '乙');
  a.stash.push(generateItem(a, 30, 'rare'));
  a.currency.chaos = 5;
  store.save(idA, a);
  const rosterAfterA = JSON.parse(storage.map.get(CHARACTER_KEY));
  const bSave = rosterAfterA.characters.find(c => c.id === idB).save;

  b.level = 10;
  const loadedB = store.load(idB);
  loadedB.level = 10;
  store.save(idB, loadedB);
  const rosterAfterB = JSON.parse(storage.map.get(CHARACTER_KEY));
  assert.equal(rosterAfterB.sharedStash.length, 1);
  assert.equal(rosterAfterB.sharedCurrency.chaos, 5);
  assert.notEqual(rosterAfterB.characters.find(c => c.id === idB).save, bSave);

  // Live mutations after a save must not leak into the cached shared
  // fragments: a rename commits the fragments as saved, not live state.
  loadedB.currency.chaos = 999;
  loadedB.stash.push(generateItem(loadedB, 30, 'rare'));
  store.rename(idB, '乙改名');
  const reloaded = new CharacterStore(storage).load(idA);
  assert.equal(reloaded.currency.chaos, 5);
  assert.equal(reloaded.stash.length, 1);

  store.remove(idB);
  const afterRemove = JSON.parse(storage.map.get(CHARACTER_KEY));
  assert.equal(afterRemove.characters.length, 1);
  assert.equal(afterRemove.sharedStash.length, 1, 'shared stash survives deletion');
});
