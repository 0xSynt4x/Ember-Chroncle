import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,generateItem,getStats,perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {applyCurseGems,curseResistReduction,curseDamageTakenMultiplier,
  curseEnemyDamageLess,curseActionSpeedLess,curseCritBonus,equippedCurseGems,enemyMarked,enemyCursed} from '../src/skills/curse-gems.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function setup(gemIds, supportIds = []) {
  const s = createGame('witch', 99);
  s.level = 100; equipGemAttributes(s); s.zoneId = s.highestZone = 6;
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(
    Array(6).fill('白'), [[0,1,2,3,4,5]]);
  s.socketSlot = 'body';
  let index = 0;
  const place = id => {
    const instance = createGemInstance(s, id, {level:20});
    const result = perform(s, 'gem-socket', {slot:'body', index:index++, id:instance.id});
    assert.ok(result.ok, result.message);
  };
  place('fireball');
  gemIds.forEach(place);
  supportIds.forEach(place);
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e7, maxHp:1e7, interval:10, monsterMods:[]});
  s.mana = getStats(s).manaCap;
  return s;
}

test('socketed hex auto-casts and lowers elemental resistance by the level row', () => {
  const s = setup(['mechanic-curse-frailty']);
  delete s.enemy.curseGems;
  const applied = applyCurseGems(s, getStats(s), 'tick');
  assert.deepEqual(applied, ['mechanic-curse-frailty']);
  // Level 20 Elemental Weakness (3.19): -39% all elemental resistances.
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'fire') - .39) < 1e-9);
  assert.equal(curseResistReduction(s, s.enemy, 'chaos'), 0);
});

test('hex limit is one without additional curse; mark coexists', () => {
  const s = setup(['mechanic-curse-frailty', 'pob-vulnerability', 'pob-assassins-mark']);
  applyCurseGems(s, getStats(s), 'tick');
  assert.ok(s.enemy.curseGems['mechanic-curse-frailty']);
  assert.equal(s.enemy.curseGems['pob-vulnerability'], undefined);
  assert.ok(s.enemy.curseGems['pob-assassins-mark']);
  const crit = curseCritBonus(s, s.enemy);
  assert.ok(Math.abs(crit.chance - .015) < 1e-9);
  assert.ok(Math.abs(crit.multi - .49) < 1e-9);
});

test('additionalCurse raises the hex limit', () => {
  const s = setup(['mechanic-curse-frailty', 'pob-vulnerability']);
  const stats = {...getStats(s), additionalCurse:1};
  applyCurseGems(s, stats, 'tick');
  assert.ok(s.enemy.curseGems['pob-vulnerability']);
  const mult = curseDamageTakenMultiplier(s, s.enemy, {parts:{physical:100}});
  assert.ok(Math.abs(mult - 1.39) < 1e-9);
});

test('boss halves hex effect; enfeeble and temporal chains use rare/unique rows', () => {
  const s = setup(['pob-enfeeble']);
  s.enemy.isBoss = true; delete s.enemy.curseGems;
  applyCurseGems(s, getStats(s), 'tick');
  // Level 20 vs rare/unique -15% (3.19), halved on boss.
  assert.ok(Math.abs(curseEnemyDamageLess(s, s.enemy) - .075) < 1e-9);
  const s2 = setup(['mechanic-curse-chains']);
  applyCurseGems(s2, getStats(s2), 'tick');
  assert.ok(Math.abs(curseActionSpeedLess(s2, s2.enemy) - .29) < 1e-9);
});

test('blasphemy mode applies at 25% less effect; hextouch applies on hit only', () => {
  const s = setup(['mechanic-curse-abyss'], ['pob-support-blasphemy']);
  assert.equal(equippedCurseGems(s, getStats(s))[0].mode, 'blasphemy');
  applyCurseGems(s, getStats(s), 'tick');
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'chaos') - .29 * .75) < 1e-9);
  const s2 = setup(['pob-flammability'], ['pob-support-hextouch']);
  applyCurseGems(s2, getStats(s2), 'tick');
  assert.equal(s2.enemy.curseGems?.['pob-flammability'], undefined);
  applyCurseGems(s2, getStats(s2), 'hit');
  assert.ok(Math.abs(curseResistReduction(s2, s2.enemy, 'fire') - .44) < 1e-9);
});

test('curse gem is not the main skill and combat runs with it socketed', () => {
  const s = setup(['pob-vulnerability', 'pob-poachers-mark']);
  advanceGame(s, 30);
  assert.ok(s.kills > 0 || s.enemy.hp < 1e7);
});

test('specific curse effect and mark effect scale only their own curse', () => {
  const s = setup(['mechanic-curse-frailty', 'pob-assassins-mark']);
  delete s.enemy.curseGems;
  const stats = {...getStats(s), frailtyCurseEffectPct:.5, markEffectPct:.2,
    chainsCurseEffectPct:.9, abyssCurseEffectPct:.9};
  applyCurseGems(s, stats, 'tick');
  // Elemental Weakness -39% at level 20 (3.19), scaled by its own +50% only.
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'fire') - .585) < 1e-9);
  // Assassin's Mark crit bonus scaled by mark effect +20%.
  const crit = curseCritBonus(s, s.enemy);
  assert.ok(Math.abs(crit.chance - .015 * 1.2) < 1e-9);
  assert.ok(Math.abs(crit.multi - .49 * 1.2) < 1e-9);
  assert.equal(enemyMarked(s, s.enemy), true);
  assert.equal(enemyCursed(s, s.enemy), true);
});

test('Hex Master makes hexes last indefinitely at 20% less effect', () => {
  const s = setup(['mechanic-curse-frailty']);
  delete s.enemy.curseGems;
  const stats = {...getStats(s), hexMaster:true};
  applyCurseGems(s, stats, 'tick');
  assert.equal(s.enemy.curseGems['mechanic-curse-frailty'].until, Infinity);
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'fire') - .39 * .8) < 1e-9);
  s.elapsed += 3600;
  assert.ok(Math.abs(curseResistReduction(s, s.enemy, 'fire') - .39 * .8) < 1e-9);
});
