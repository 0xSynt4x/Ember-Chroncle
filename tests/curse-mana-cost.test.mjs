import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,generateItem,getStats,perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {applyCurseGems,curseManaCost,equippedCurseGems} from '../src/skills/curse-gems.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function setup(gemIds) {
  const s = createGame('witch', 99);
  s.level = 100; equipGemAttributes(s); s.zoneId = s.highestZone = 6;
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(
    Array(6).fill('白'), [[0,1,2,3,4,5]]);
  let index = 0;
  for (const id of gemIds) {
    const instance = createGemInstance(s, id, {level:20});
    const result = perform(s, 'gem-socket', {slot:'body', index:index++, id:instance.id});
    assert.ok(result.ok, result.message);
  }
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e7, maxHp:1e7, interval:10});
  delete s.enemy.curseGems;
  return s;
}

test('self-cast hex pays base cost times support multiplier', () => {
  // Vulnerability lv20 base 33, Impending Doom multiplier 130% -> 42.
  const s = setup(['pob-vulnerability', 'pob-support-impending-doom']);
  const stats = getStats(s);
  const gem = equippedCurseGems(s, stats)[0];
  assert.equal(curseManaCost(gem, stats), 42);
  s.mana = 100;
  assert.deepEqual(applyCurseGems(s, stats, 'tick'), ['pob-vulnerability']);
  assert.equal(s.mana, 58);
});

test('insufficient mana: no cast, no refresh, impending doom explodes', () => {
  const s = setup(['pob-vulnerability', 'pob-support-impending-doom']);
  const stats = getStats(s);
  s.mana = 41; // one short of the 42 cost
  assert.deepEqual(applyCurseGems(s, stats, 'tick'), []);
  assert.equal(s.mana, 41);
  assert.equal(s.enemy.curseGems?.['pob-vulnerability'], undefined);
  // Cast once with enough mana, expire it, then starve the refresh:
  // the hex ends instead of refreshing and Doom Blast fires.
  s.mana = 100;
  applyCurseGems(s, stats, 'tick');
  assert.ok(s.enemy.curseGems['pob-vulnerability']?.doomSupport);
  s.enemy.curseGems['pob-vulnerability'].until = s.elapsed - .01;
  s.mana = 0;
  const hpBefore = s.enemy.hp;
  advanceGame(s, .5);
  assert.equal(s.enemy.curseGems['pob-vulnerability'], undefined);
  assert.ok(hpBefore - s.enemy.hp > 500, `delta ${hpBefore - s.enemy.hp}`);
});

test('self-cast mark pays its mana cost once per enemy', () => {
  const s = setup(['pob-poachers-mark']);
  const stats = getStats(s);
  const gem = equippedCurseGems(s, stats)[0];
  const cost = curseManaCost(gem, stats);
  assert.ok(cost > 0);
  s.mana = cost;
  assert.deepEqual(applyCurseGems(s, stats, 'tick'), ['pob-poachers-mark']);
  assert.equal(s.mana, 0);
  // Already active: no repeated charge while it persists.
  s.mana = cost;
  assert.deepEqual(applyCurseGems(s, stats, 'tick'), []);
  assert.equal(s.mana, cost);
});

test('bane-linked hex pays nothing itself; only bane cast is charged', () => {
  const s = setup(['pob-bane', 'mechanic-curse-abyss', 'pob-support-impending-doom']);
  const stats = getStats(s);
  s.mana = 0;
  // Applying via Bane does not check or deduct the hex's own cost;
  // Bane's cast cost is paid in the main skill path before this runs,
  // so insufficient mana stops Bane (and the refresh) there.
  assert.deepEqual(applyCurseGems(s, stats, 'bane'), ['mechanic-curse-abyss']);
  assert.equal(s.mana, 0);
});
