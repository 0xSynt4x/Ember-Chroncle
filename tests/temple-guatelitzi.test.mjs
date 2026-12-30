// Temple Guatelitzi life prefix source (user decision 2026-12-31):
// current item-level-50 forms only, granted by the temple-item league
// direct drop as a magic item; never in the ordinary explicit pool.
import assert from 'node:assert/strict';
import test from 'node:test';
import {ITEM_BASES} from '../src/data/item-base-data.mjs';
import {MOD_319_PENDING} from '../src/data/mod-319-overrides.mjs';
import {makePobMod, pobMod, pobModLines, pobModsForItem, pobModStats,
  pobSpecialModsForItem, rerollPobMod, validatePobMod}
  from '../src/items/pob-mods.mjs';
import {createGame, deserializeGame, getStats, perform, serializeGame,
  storeLeagueItemDrop} from '../src/core/engine.mjs';
import {leagueDropById, leagueDropChance} from '../src/game/league-drops.mjs';

const BODY_ID = 'temple:IncreasedLifeEnhancedLevel50BodyMod';
const JEWELLERY_ID = 'temple:IncreasedLifeEnhancedLevel50Mod_';
const low = () => 0;
function item(english, level = 83) {
  const base = ITEM_BASES.find(row => row.english === english);
  assert.ok(base, english);
  return {baseId: base.id, level,
    slot: base.slot === 'ring' ? 'ring1' : base.slot,
    prefixes: [], suffixes: []};
}

test('temple pool is exactly the current life forms on body/jewellery', () => {
  for (const [english, id, lines] of [
    ['Plate Vest', BODY_ID,
      ['+(110-119) to maximum Life', '(8-10)% increased maximum Life']],
    ['Iron Ring', JEWELLERY_ID,
      ['+(70-79) to maximum Life', '2% increased maximum Life']],
    ['Amber Amulet', JEWELLERY_ID,
      ['+(70-79) to maximum Life', '2% increased maximum Life']],
    ['Leather Belt', JEWELLERY_ID,
      ['+(70-79) to maximum Life', '2% increased maximum Life']],
  ]) {
    const pool = pobSpecialModsForItem(item(english), 'temple');
    assert.deepEqual(pool.map(def => def.id), [id], english);
    assert.deepEqual(pool[0].lines, lines, english);
    assert.equal(pool[0].level, 50, english);
    assert.equal(pool[0].artisan, 'temple', english);
  }
  // No other slot, and nothing below item level 50.
  for (const english of ['Iron Gauntlets', 'Iron Hat', 'Iron Greaves',
    'Rusted Sword', 'Splintered Tower Shield'])
    assert.deepEqual(pobSpecialModsForItem(item(english), 'temple'), [], english);
  assert.deepEqual(pobSpecialModsForItem(item('Iron Ring', 49), 'temple'), []);
  // Legacy level-1 forms are not sourced.
  assert.equal(pobMod('temple:IncreasedLifeEnhancedMod'), undefined);
  assert.equal(pobMod('temple:IncreasedLifeEnhancedBodyMod___'), undefined);
  // Ordinary explicit pool never rolls it (weight 0 stays).
  for (const english of ['Plate Vest', 'Iron Ring', 'Amber Amulet', 'Leather Belt'])
    assert.ok(!pobModsForItem(item(english), 'prefixes')
      .some(def => def.name === "Guatelitzi's"), english);
  assert.ok(!MOD_319_PENDING.includes('guatelitzi-no-source'));
});

test('temple life settles flat + percent and validates/rerolls', () => {
  const body = item('Plate Vest');
  const bodyAffix = makePobMod(body, BODY_ID, low);
  assert.deepEqual(bodyAffix.values, [110, 8]);
  assert.equal(validatePobMod(body, 'prefixes', bodyAffix), true);
  assert.deepEqual(pobModStats(bodyAffix).global, {maxHp: 110, hpPct: .08});
  assert.deepEqual(pobModLines(bodyAffix),
    ['最大生命 +110', '最大生命提高 8%']);
  const rerolled = rerollPobMod(body, bodyAffix, () => .999);
  assert.deepEqual(rerolled.values, [119, 10]);
  assert.equal(validatePobMod(body, 'prefixes', rerolled), true);

  const ring = item('Iron Ring');
  const ringAffix = makePobMod(ring, JEWELLERY_ID, () => .999);
  assert.deepEqual(ringAffix.values, [79, 2]);
  assert.deepEqual(pobModStats(ringAffix).global, {maxHp: 79, hpPct: .02});
  // Wrong slot cannot instantiate or validate.
  assert.equal(makePobMod(item('Iron Gauntlets'), JEWELLERY_ID, low), null);
  assert.throws(() => validatePobMod(item('Plate Vest'), 'prefixes', ringAffix));
});

test('temple-item direct drop grants a magic item with the prefix', () => {
  const entry = leagueDropById('temple-item');
  assert.equal(entry.kind, 'temple-item');
  assert.equal(entry.minLevel, 50);
  assert.equal(leagueDropChance('temple-item', {level: 49, isMap: true}), 0);
  assert.equal(leagueDropChance('temple-item', {level: 83, isMap: false}), 0);
  assert.ok(leagueDropChance('temple-item', {level: 83, isMap: true}) > 0);

  const slots = new Set();
  for (let seed = 1; seed <= 24; seed++) {
    const s = createGame('ranger', seed);
    assert.equal(storeLeagueItemDrop(s, {kind: 'temple-item'}, {level: 83}), true);
    assert.equal(s.inventory.length, 1);
    const dropped = s.inventory[0];
    slots.add(dropped.slot);
    assert.equal(dropped.rarity, 'magic');
    assert.ok(dropped.level >= 50);
    assert.equal(dropped.prefixes.length, 1);
    assert.ok(dropped.suffixes.length <= 1);
    const affix = dropped.prefixes[0];
    assert.equal(affix.artisan, 'temple');
    if (dropped.slot === 'body') {
      assert.equal(affix.id, BODY_ID);
      assert.ok(affix.values[0] >= 110 && affix.values[0] <= 119);
      assert.ok(affix.values[1] >= 8 && affix.values[1] <= 10);
    } else {
      assert.ok(['ring1', 'amulet', 'belt'].includes(dropped.slot), dropped.slot);
      assert.equal(affix.id, JEWELLERY_ID);
      assert.ok(affix.values[0] >= 70 && affix.values[0] <= 79);
      assert.equal(affix.values[1], 2);
    }
    assert.match(s.log.at(-1).text, /神庙装备掉落：.*瓜特利茨生命词缀/);
    // Save round-trip keeps the temple affix valid.
    const restored = deserializeGame(serializeGame(s));
    assert.deepEqual(restored.inventory[0].prefixes, dropped.prefixes);
  }
  assert.ok(slots.has('body'), 'body form drops');
  assert.ok([...slots].some(slot => slot !== 'body'), 'jewellery form drops');
});

test('equipping a temple item raises maximum life by flat and percent', () => {
  const s = createGame('ranger', 1);
  s.level = 100;
  storeLeagueItemDrop(s, {kind: 'temple-item'}, {level: 83});
  const dropped = s.inventory[0];
  const before = getStats(s).fullLife;
  assert.ok(perform(s, 'equip', {id: dropped.id, slot: dropped.slot}).ok);
  const after = getStats(s).fullLife;
  assert.ok(after > before, `${before} -> ${after}`);
});
