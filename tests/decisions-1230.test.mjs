import test from 'node:test';
import assert from 'node:assert/strict';
import {ANOINT_RECIPES, QUALITY_ENCHANTS, createLeagueState,
  harvestCraft, anoint} from '../src/game/league-panels.mjs';
import {LEAGUE_ENCOUNTERS} from '../src/game/league-encounters.mjs';
import {LEAGUE_DROPS} from '../src/game/league-drops.mjs';
import {rollForbiddenJewel, forbiddenPairStats, FORBIDDEN_POOL,
  validForbiddenJewel} from '../src/game/forbidden-jewels.mjs';
import {LABYRINTH_READY_LIMITS} from '../src/core/engine.mjs';

test('涂油全配方 392 条且费用真扣', () => {
  assert.equal(ANOINT_RECIPES.length, 392);
  const recipe = ANOINT_RECIPES.find(r => r.pobName === 'Divine Judgement');
  assert.deepEqual(recipe.oils, ['sepia', 'teal', 'black']);
  const state = createLeagueState({oils:{sepia:1, teal:1, black:1},
    inventory:[{id:'a1', slot:'amulet', rarity:'rare', prefixes:[], suffixes:[]}]});
  const r = anoint(state, {recipeId:recipe.id, itemId:'a1'});
  assert.equal(r.ok, true);
  assert.deepEqual(state.oils, {sepia:0, teal:0, black:0});
  assert.equal(state.inventory[0].anointment.notable, recipe.notable);
});

test('品质附魔原版 14 种、费用与部位', () => {
  assert.equal(QUALITY_ENCHANTS.length, 14);
  const state = createLeagueState({lifeforce:{wild:0, vivid:5000, primal:0},
    inventory:[{id:'w1', slot:'weapon', rarity:'rare', prefixes:[], suffixes:[], quality:20},
      {id:'b1', slot:'body', rarity:'rare', prefixes:[], suffixes:[], quality:20}]});
  const ok = harvestCraft(state, {craftId:'quality-enchant',
    qualityType:'attack-speed', itemId:'w1'});
  assert.equal(ok.ok, true);
  assert.equal(state.lifeforce.vivid, 0);
  const wrong = harvestCraft(state, {craftId:'quality-enchant',
    qualityType:'life', itemId:'w1'});
  assert.equal(wrong.ok, false);
});

test('禁忌珠宝配对同节点才分配', () => {
  assert.ok(FORBIDDEN_POOL.length > 100);
  const rng = () => 0;
  const flame = rollForbiddenJewel(rng, 'forbidden-flame', {id:'f1'});
  const flesh = rollForbiddenJewel(rng, 'forbidden-flesh', {id:'f2'});
  assert.equal(validForbiddenJewel(flame), true);
  const s = {classId:flame.forbidden.classId, ascAllocated:[]};
  const stats = {};
  const node = forbiddenPairStats(s, [flame, flesh], stats);
  assert.ok(node);
  assert.ok(Object.keys(stats).length > 0);
  const lone = {};
  assert.equal(forbiddenPairStats(s, [flame], lone), null);
  const wrongClass = {classId:'scion', ascAllocated:[]};
  assert.equal(forbiddenPairStats(wrongClass, [flame, flesh], {}), null);
});

test('赛季几率已调低、阈值中间值', () => {
  assert.ok(Math.max(...LEAGUE_ENCOUNTERS.map(e => e.chance)) <= .045);
  assert.ok(LEAGUE_DROPS.find(d => d.id === 'oil').baseChance < .002);
  assert.deepEqual(LABYRINTH_READY_LIMITS,
    {killSeconds:180, hitFraction:.9, sustainFactor:1});
});
