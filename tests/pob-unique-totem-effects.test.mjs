import test from 'node:test';
import assert from 'node:assert/strict';
import {applyBase, baseDefinition} from '../src/items/item-bases.mjs';
import {applyPobUnique, pobUniqueStats, POB_UNIQUES} from '../src/items/pob-uniques.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

function make(english, roll = 1) {
  const definition = POB_UNIQUES.find(item => item.english === english);
  assert.ok(definition, `missing unique ${english}`);
  const item = {
    slot:definition.slot, level:definition.dropLevel, weaponType:definition.weaponType,
    prefixes:[], suffixes:[],
  };
  applyBase(item, baseDefinition(definition));
  return applyPobUnique(item, definition.id, () => roll);
}

test('传奇图腾生命、放置速度、伤害和数量词缀映射到现有运行属性', () => {
  const bow = make('Iron Commander');
  const bowStats = pobUniqueStats(bow, undefined, true).global;
  near(bowStats.totemLifePct, .2);
  near(bowStats.totemPlacementSpeed, .2);

  const sceptre = make("Cadigan's Authority");
  const sceptreStats = pobUniqueStats(sceptre, undefined, true).global;
  near(sceptreStats.totemLimit, 5);
  near(sceptreStats.totemPlacementSpeed, .7);

  const shield = make("Tukohama's Fortress");
  const shieldStats = pobUniqueStats(shield).global;
  near(shieldStats.totemPct, .4);
  near(shieldStats.totemLimit, 1);
});
