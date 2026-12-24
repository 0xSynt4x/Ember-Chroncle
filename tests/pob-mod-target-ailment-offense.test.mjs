import assert from 'node:assert/strict';
import test from 'node:test';
import {POB_MOD_ROWS} from '../src/data/pob-mod-data.mjs';
import {pobMod, pobModStats} from '../src/items/pob-mods.mjs';

const numericPattern = /-?\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)|-?\d+(?:\.\d+)?/g;
const normalize = line => line.replace(numericPattern, '#');
const expectedByPattern = new Map([
  ['#% increased Damage with Hits against Chilled Enemies', {
    stats:['hitDamageAgainstChilledEnemiesPct'], condition:'chilled', damageChannel:'hits', scale:100,
  }],
  ['#% increased Damage with Hits and Ailments against Blinded Enemies', {
    stats:['hitAndAilmentDamageAgainstBlindedEnemiesPct'], condition:'blinded', damageChannel:'hitsAndAilments', scale:100,
  }],
  ['#% increased Critical Strike Chance against Shocked Enemies', {
    stats:['critChanceAgainstShockedEnemiesPct'], condition:'shocked', damageChannel:'conditionalCritical', scale:100,
  }],
  ['#% increased Critical Strike Chance against Poisoned Enemies', {
    stats:['critChanceAgainstPoisonedEnemiesPct'], condition:'poisoned', damageChannel:'conditionalCritical', scale:100,
  }],
  ['#% increased Critical Strike Chance against Blinded Enemies', {
    stats:['critChanceAgainstBlindedEnemiesPct'], condition:'blinded', damageChannel:'conditionalCritical', scale:100,
  }],
  ['Adds # to # Fire Damage against Burning Enemies', {
    stats:['fireMinAgainstBurningEnemies','fireMaxAgainstBurningEnemies'], condition:'burning', damageChannel:'allHits', scale:1, pair:true,
  }],
  ['# to # added Fire Damage against Burning Enemies', {
    stats:['fireMinAgainstBurningEnemies','fireMaxAgainstBurningEnemies'], condition:'burning', damageChannel:'allHits', scale:1, pair:true,
  }],
  ['Adds # to # Fire Damage against Ignited Enemies', {
    stats:['fireMinAgainstIgnitedEnemies','fireMaxAgainstIgnitedEnemies'], condition:'ignited', damageChannel:'allHits', scale:1, pair:true,
  }],
  ['Adds # to # Cold Damage against Chilled or Frozen Enemies', {
    stats:['coldMinAgainstChilledOrFrozenEnemies','coldMaxAgainstChilledOrFrozenEnemies'],
    conditions:['chilled','frozen'], conditionMode:'any', damageChannel:'allHits', scale:1, pair:true,
  }],
  ['Adds # to # Lightning Damage against Shocked Enemies', {
    stats:['lightningMinAgainstShockedEnemies','lightningMaxAgainstShockedEnemies'], condition:'shocked', damageChannel:'allHits', scale:1, pair:true,
  }],
]);
const targetLines = /(?:against (?:Burning|Ignited|Chilled|Chilled or Frozen|Shocked|Poisoned|Blinded) Enemies)$/i;

test('ordinary PoB target-ailment offense lines retain condition and damage-channel metadata', () => {
  let mappedLines = 0;
  for (const row of POB_MOD_ROWS) {
    const definition = pobMod(row[0]);
    assert.ok(definition, row[0]);
    for (const [index, line] of row[3].entries()) {
      if (!targetLines.test(line)) continue;
      const expected = expectedByPattern.get(normalize(line));
      assert.ok(expected, `${row[0]}: ${line}`);
      const effect = definition.effects[index];
      assert.deepEqual(effect.stats, expected.stats, row[0]);
      assert.equal(effect.scope, 'global', row[0]);
      assert.equal(effect.condition, expected.condition, row[0]);
      assert.deepEqual(effect.conditions, expected.conditions, row[0]);
      assert.equal(effect.conditionMode, expected.conditionMode, row[0]);
      assert.equal(effect.damageChannel, expected.damageChannel, row[0]);
      assert.equal(effect.scale, expected.scale, row[0]);
      assert.equal(effect.pair, expected.pair, row[0]);

      const values = definition.ranges.map(bounds => bounds.min);
      const stats = pobModStats({id:row[0], values}).global;
      for (const [fieldIndex, stat] of expected.stats.entries()) {
        const valueIndex = effect.offset + (expected.pair ? fieldIndex : 0);
        assert.equal(stats[stat], values[valueIndex] / expected.scale, `${row[0]} ${stat}`);
      }
      mappedLines++;
    }
  }
  assert.ok(mappedLines >= 20, `Expected all current source tiers to map, got ${mappedLines}`);
});

test('weapon-local culling against bleeding maps separately from the global physical damage line', () => {
  const definition = pobMod('CullingStrikeOnBleedingEnemiesUber1');
  assert.equal(definition.mapped, true);
  assert.equal(definition.partial, false);
  assert.deepEqual(definition.effects[0].stats, ['physicalPct']);
  assert.equal(definition.lines[1], 'Hits with this Weapon have Culling Strike against Bleeding Enemies');
  assert.deepEqual(definition.effects[1].stats, ['weaponCullBleeding']);
  assert.equal(definition.effects[1].scope, 'local');
  assert.equal(definition.effects[1].constant, .1);

  const values = definition.ranges.map(bounds => bounds.min);
  const stats = pobModStats({id:definition.id, values});
  assert.equal(stats.global.cullingStrike, undefined);
  assert.equal(stats.local.weaponCullBleeding, .1);
  assert.equal(stats.local.physicalPct, .3);
  assert.equal(stats.global.physicalPct, undefined);
});
